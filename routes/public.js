'use strict';
const express = require('express');
const { db, getSetting, setSetting, P } = require('../lib/db');
const U = require('../lib/util');
const content = require('../lib/content');
const R = require('../lib/render');
const B = require('../lib/booking');
const { notifyMessage } = require('../lib/notify');
const { isAdminReq, parseCookies } = require('../lib/auth');
const cfg = require('../lib/config');

const router = express.Router();
const json = express.json({ limit: '200kb' });
const ipOf = (req) => req.ip || '';

async function turnstileOK(req, tokenVal) {
  if (!(cfg.TURNSTILE.site && cfg.TURNSTILE.secret)) return true;
  if (!tokenVal) return false;
  try {
    const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: new URLSearchParams({ secret: cfg.TURNSTILE.secret, response: String(tokenVal), remoteip: ipOf(req) }), signal: AbortSignal.timeout(8000) });
    return !!(await r.json()).success;
  } catch { return false; }
}

// ------------------------------------------------------------------ API pública
router.get('/api/public/availability', (req, res) => {
  if (!U.rateLimit('av:' + ipOf(req), 240, 60e3)) return res.status(429).json({ error: 'rate' });
  const { mode, zone, month } = req.query;
  const s = B.settings();
  if (!['video', 'presencial'].includes(mode) || !/^\d{4}-\d{2}$/.test(month || '')) return res.status(400).json({ error: 'bad_request' });
  if (mode === 'presencial' && !s.zones.some((z) => z.id === zone)) return res.status(400).json({ error: 'bad_zone' });
  res.set('Cache-Control', 'no-store').json(B.calendar(mode, mode === 'presencial' ? zone : null, month));
});
router.get('/api/public/slots', (req, res) => {
  if (!U.rateLimit('sl:' + ipOf(req), 240, 60e3)) return res.status(429).json({ error: 'rate' });
  const { mode, zone, date } = req.query; const s = B.settings();
  if (!['video', 'presencial'].includes(mode) || !U.validDate(date)) return res.status(400).json({ error: 'bad_request' });
  if (mode === 'presencial' && !s.zones.some((z) => z.id === zone)) return res.status(400).json({ error: 'bad_zone' });
  res.set('Cache-Control', 'no-store').json({ date, mode, duration: s.duration, slots: B.slots(mode, mode === 'presencial' ? zone : null, date) });
});
router.post('/api/public/appointments', json, async (req, res) => {
  const b = req.body || {};
  if (b.company_website) return res.json({ ok: true, ref: 'GA-0000-0000', token: 'x', appointment: {}, whatsapp_url: '#' }); // honeypot: descarta bots sin pistas
  if (!U.rateLimit('bk:' + ipOf(req), 6, 3600e3)) return res.status(429).json({ error: 'rate' });
  if (!(await turnstileOK(req, b.turnstile))) return res.status(400).json({ error: 'captcha' });
  const r = B.createRequest(b, { ip: ipOf(req) });
  if (r.error === 'slot_taken' || r.error === 'duplicate_free') return res.status(409).json(r);
  if (r.error) return res.status(400).json(r);
  res.status(201).json(r);
});
router.get('/api/public/appointments/:ref', (req, res) => {
  if (!U.rateLimit('rq:' + ipOf(req), 60, 60e3)) return res.status(429).json({ error: 'rate' });
  const a = B.getByRef(String(req.params.ref).toUpperCase());
  if (!a || !req.query.t || U.sha256(a.public_token) !== U.sha256(String(req.query.t))) return res.status(404).json({ error: 'not_found' });
  res.set('Cache-Control', 'no-store').json({ ok: true, appointment: B.publicView(a), whatsapp_url: B.waUrl(a, a.lang) });
});
router.post('/api/public/contact', json, async (req, res) => {
  const b = req.body || {};
  if (b.company_website) return res.json({ ok: true });
  if (!U.rateLimit('ct:' + ipOf(req), 5, 3600e3)) return res.status(429).json({ error: 'rate' });
  if (Date.now() - Number(b.ts || 0) < 2000) return res.json({ ok: true }); // enviado demasiado rápido: bot
  const errors = {}; const name = U.clip(b.name, 120), email = U.clip(b.email, 200).toLowerCase(), message = U.clip(b.message, 4000);
  if (name.length < 2) errors.name = 1; if (!U.isEmail(email)) errors.email = 1; if (message.length < 5) errors.message = 1; if (b.consent !== true && b.consent !== 'on') errors.consent = 1;
  if (Object.keys(errors).length) return res.status(400).json({ error: 'validation', errors });
  if (!(await turnstileOK(req, b['cf-turnstile-response']))) return res.status(400).json({ error: 'captcha' });
  const info = db.prepare("INSERT INTO messages(name,email,phone,subject,message,lang,ip_hash,consent_at) VALUES(?,?,?,?,?,?,?,datetime('now'))").run(name, email, U.clip(b.phone, 40), U.clip(b.subject, 160), message, b.lang === 'en' ? 'en' : 'es', U.sha256(ipOf(req) + cfg.SECRET).slice(0, 16));
  B.upsertLead({ name, company: '', email, phone: U.clip(b.phone, 40), brief: { needs: message }, source: 'contact' });
  notifyMessage({ id: info.lastInsertRowid, name, email, phone: U.clip(b.phone, 40), subject: U.clip(b.subject, 160), message }).catch((e) => console.error('notify', e.message));
  res.status(201).json({ ok: true });
});
const BOT = /bot|crawl|spider|slurp|headless|lighthouse|preview|curl|wget/i;
router.post('/api/public/track', express.json({ limit: '4kb', type: () => true }), (req, res) => {
  res.status(204).end();
  if (!U.rateLimit('tk:' + ipOf(req), 200, 60e3)) return;
  const ua = String(req.headers['user-agent'] || ''); if (BOT.test(ua) || isAdminReq(req)) return;
  const b = req.body || {}; const day = U.todayLocal();
  if (b.type === 'view') {
    const p = U.clip(b.path, 200); if (!p.startsWith('/') || p.startsWith('/admin') || p.startsWith('/api')) return;
    let ref = ''; try { ref = b.ref ? new URL(b.ref).hostname : ''; } catch {}
    const visitor = U.sha256(`${ipOf(req)}|${ua}|${day.slice(0, 7)}|${cfg.SECRET}`).slice(0, 16);
    db.prepare('INSERT INTO pageviews(day,path,lang,visitor,referrer) VALUES(?,?,?,?,?)').run(day, p, b.lang === 'en' ? 'en' : 'es', visitor, ref.slice(0, 100));
  } else if (['click', 'form', 'download'].includes(b.type)) db.prepare('INSERT INTO events(day,type,label) VALUES(?,?,?)').run(day, b.type, U.clip(b.label, 60));
});

// ------------------------------------------------------------------ páginas
const langOfPath = (p) => (p === '/en' || p.startsWith('/en/') ? 'en' : 'es');
function send(req, res, key, lang, param) {
  const preview = req.query.preview === '1' && isAdminReq(req);
  const ctx = R.makeCtx(req, lang, preview);
  let html = R.pages[key](ctx, param);
  let status = 200;
  if (!html) { html = R.pages.notfound(ctx); status = 404; }
  res.status(status).set({ 'Cache-Control': preview ? 'no-store' : 'no-cache', 'Content-Language': lang }).type('html').send(html);
}
const STATIC_KEYS = Object.keys(R.ROUTES).filter((k) => k !== 'home');
router.get(['/', '/en', '/en/'], (req, res) => {
  const lang = langOfPath(req.path);
  if (lang === 'es' && req.path === '/' && parseCookies(req).ga_lang === 'en' && !req.query.preview && req.query.lang !== 'es') return res.redirect(302, '/en/');
  send(req, res, 'home', lang);
});
for (const k of STATIC_KEYS) for (const lang of ['es', 'en']) router.get(R.ROUTES[k][lang === 'en' ? 1 : 0], (req, res) => send(req, res, k, lang));
for (const [k, pk] of [['portfolio', 'project'], ['services', 'service'], ['blog', 'post']]) for (const lang of ['es', 'en']) router.get(`${R.ROUTES[k][lang === 'en' ? 1 : 0]}/:slug`, (req, res) => send(req, res, pk, lang, req.params.slug));

// ------------------------------------------------------------------ robots / sitemap
router.get('/robots.txt', (req, res) => {
  const on = getSetting('indexing_enabled', false);
  res.type('text/plain').send(on ? `User-agent: *\nAllow: /\nDisallow: /admin/\nDisallow: /api/\n\nSitemap: ${cfg.BASE_URL}/sitemap.xml\n` : 'User-agent: *\nDisallow: /\n# Indexación desactivada hasta que la propietaria la active desde el panel.\n');
});
router.get('/sitemap.xml', (req, res) => {
  const base = cfg.BASE_URL; const urls = []; const site = content.get('site');
  const add = (es, en, mod) => urls.push({ es, en, mod });
  const skip = new Set(['request']);
  if (!site.sections.blog) skip.add('blog'); if (!site.sections.resources) skip.add('resources'); if (!site.sections.mediakit) skip.add('mediakit');
  if (!site.sections.testimonials || !content.get('testimonials').items.some((x) => x.visible !== false)) skip.add('testimonials');
  for (const [k, [es, en]] of Object.entries(R.ROUTES)) if (!skip.has(k)) add(es, en);
  for (const s of content.get('services').items.filter((x) => x.visible !== false)) add(R.href('services', 'es', s.slug), R.href('services', 'en', s.slug));
  for (const p of R.getProjects(false)) add(R.href('portfolio', 'es', p.slug), R.href('portfolio', 'en', p.slug), p.updated_at);
  if (site.sections.blog) for (const p of R.getPosts(false)) add(R.href('blog', 'es', p.slug), R.href('blog', 'en', p.slug), p.updated_at);
  const alt = (u) => `<xhtml:link rel="alternate" hreflang="es" href="${base}${u.es}"/><xhtml:link rel="alternate" hreflang="en" href="${base}${u.en}"/><xhtml:link rel="alternate" hreflang="x-default" href="${base}${u.es}"/>`;
  const x = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.flatMap((u) => ['es', 'en'].map((l) => `<url><loc>${base}${u[l]}</loc>${u.mod ? `<lastmod>${String(u.mod).slice(0, 10)}</lastmod>` : ''}${alt(u)}</url>`)).join('\n')}\n</urlset>`;
  res.type('application/xml').send(x);
});

module.exports = { router, send };
