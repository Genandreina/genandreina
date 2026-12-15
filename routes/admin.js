'use strict';
const express = require('express');
const fs = require('fs');
const path = require('path');
const QR = require('qrcode');
const { db, J, P, getSetting, setSetting, log } = require('../lib/db');
const U = require('../lib/util');
const A = require('../lib/auth');
const content = require('../lib/content');
const media = require('../lib/media');
const B = require('../lib/booking');
const AV = require('../lib/availability');
const N = require('../lib/notify');
const backup = require('../lib/backup');
const cfg = require('../lib/config');
const { seedHolidays } = require('../lib/holidays');

const router = express.Router();
const json = express.json({ limit: '3mb' });
router.use(json);
router.use((req, res, next) => { res.set({ 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' }); next(); });
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const bad = (res, msg, code = 400) => res.status(code).json({ error: msg });

// =============================================================== AUTENTICACIÓN
router.get('/session', (req, res) => {
  const s = A.getSession(req); const o = A.getOwner();
  if (!s) return res.json({ authenticated: false, owner_exists: !!o, indexing: undefined });
  if (s.stage !== 'full') return res.json({ authenticated: false, stage: s.stage, needs_2fa_setup: !!o && !o.totp_enabled, owner_exists: true });
  res.json({ authenticated: true, csrf: s.csrf, owner: { email: o.email, totp_enabled: !!o.totp_enabled, must_change: !!o.must_change, recovery_left: P(o.recovery, []).length }, smtp: N.smtpOK() });
});
router.post('/login', wrap(async (req, res) => {
  const { email, password } = req.body || {}; const o = A.getOwner();
  if (!U.rateLimit('login:' + req.ip, 20, 15 * 60e3)) return bad(res, 'Demasiados intentos. Espera unos minutos.', 429);
  if (A.lockedOut(req, email)) return bad(res, 'Acceso bloqueado temporalmente por intentos fallidos. Inténtalo en 15 minutos.', 429);
  const ok = o && String(email || '').trim().toLowerCase() === o.email && A.verifyPassword(String(password || ''), o.pass_hash);
  if (!ok) { A.logLogin(req, email, false, 'credenciales'); await new Promise((r) => setTimeout(r, 600)); return bad(res, 'Correo o contraseña incorrectos.', 401); }
  A.logLogin(req, email, true, 'contraseña correcta');
  A.startSession(req, res, 'pwd');
  res.json({ ok: true, next: o.totp_enabled ? '2fa' : 'setup2fa' });
}));
router.post('/login/2fa', (req, res) => {
  const s = A.getSession(req); const o = A.getOwner();
  if (!s || s.stage !== 'pwd' || !o || !o.totp_enabled) return bad(res, 'Sesión caducada. Vuelve a empezar.', 401);
  if (A.lockedOut(req, o.email)) return bad(res, 'Acceso bloqueado temporalmente.', 429);
  const code = String(req.body.code || '').trim();
  const good = /^\d{6}$/.test(code.replace(/\s/g, '')) ? A.verifyTotp(A.dec(o.totp_secret), code) : A.useRecovery(code);
  if (!good) { A.logLogin(req, o.email, false, '2fa'); return bad(res, 'Código incorrecto.', 401); }
  A.logLogin(req, o.email, true, 'acceso completo');
  const csrf = A.promote(req, res, s);
  res.json({ ok: true, csrf });
});
router.post('/2fa/setup', wrap(async (req, res) => {
  const s = A.getSession(req); const o = A.getOwner();
  if (!s || !o || (s.stage !== 'pwd' && s.stage !== 'full')) return bad(res, 'auth', 401);
  if (o.totp_enabled && s.stage === 'pwd') return bad(res, 'Ya está activada.');
  if (s.stage === 'full' && !A.verifyPassword(String(req.body.password || ''), o.pass_hash)) return bad(res, 'Contraseña incorrecta.', 401);
  const secret = A.newTotpSecret();
  db.prepare("INSERT INTO settings(key,value) VALUES('totp_pending',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(J(A.enc(secret)));
  const uri = A.otpauth(secret, o.email);
  res.json({ secret, uri, qr: await QR.toDataURL(uri, { margin: 1, width: 220 }) });
}));
router.post('/2fa/enable', (req, res) => {
  const s = A.getSession(req); const o = A.getOwner();
  if (!s || !o || (s.stage !== 'pwd' && s.stage !== 'full')) return bad(res, 'auth', 401);
  if (s.stage === 'full' && req.get('x-csrf-token') !== s.csrf) return bad(res, 'csrf', 403);
  const pend = getSetting('totp_pending', null); if (!pend) return bad(res, 'Primero genera el código QR.');
  if (!A.verifyTotp(A.dec(pend), req.body.code)) return bad(res, 'Código incorrecto. Revisa la hora de tu móvil.', 401);
  const rc = A.newRecoveryCodes();
  db.prepare('UPDATE owner SET totp_secret=?, totp_enabled=1, recovery=? WHERE id=1').run(pend, J(rc.hashes));
  db.prepare("DELETE FROM settings WHERE key='totp_pending'").run(); log('2fa.enabled');
  const csrf = s.stage === 'pwd' ? A.promote(req, res, s) : s.csrf;
  res.json({ ok: true, csrf, recovery_codes: rc.codes });
});
router.post('/2fa/disable', A.requireAdmin, (req, res) => {
  const o = A.getOwner();
  if (cfg.REQUIRE_2FA) return bad(res, 'La verificación en dos pasos es obligatoria en esta instalación (REQUIRE_2FA).', 403);
  if (!A.verifyPassword(String(req.body.password || ''), o.pass_hash) || !A.verifyTotp(A.dec(o.totp_secret), req.body.code)) return bad(res, 'Contraseña o código incorrectos.', 401);
  db.prepare("UPDATE owner SET totp_enabled=0, totp_secret=NULL, recovery='[]' WHERE id=1").run(); log('2fa.disabled'); res.json({ ok: true });
});
router.post('/recovery/regenerate', A.requireAdmin, (req, res) => {
  const o = A.getOwner(); if (!A.verifyPassword(String(req.body.password || ''), o.pass_hash)) return bad(res, 'Contraseña incorrecta.', 401);
  const rc = A.newRecoveryCodes(); db.prepare('UPDATE owner SET recovery=? WHERE id=1').run(J(rc.hashes)); log('recovery.regenerated'); res.json({ ok: true, recovery_codes: rc.codes });
});
router.post('/logout', (req, res) => { A.endSession(req, res); res.json({ ok: true }); });
router.post('/forgot', wrap(async (req, res) => {
  if (!U.rateLimit('forgot:' + req.ip, 5, 3600e3)) return bad(res, 'Demasiadas solicitudes.', 429);
  const o = A.getOwner(); const email = String(req.body.email || '').trim().toLowerCase();
  if (o && email === o.email && N.smtpOK()) {
    const tk = U.token(32);
    db.prepare("INSERT INTO reset_tokens(token_hash,expires_at) VALUES(?,datetime('now','+1 hour'))").run(U.sha256(tk));
    const link = `${cfg.BASE_URL}/admin/#/reset?token=${tk}`;
    await N.sendEmail({ to: o.email, subject: 'Restablecer contraseña — GENANDREINA', text: `Para elegir una nueva contraseña abre este enlace (caduca en 1 hora):\n${link}\n\nSi no lo has pedido, ignora este mensaje. Tu verificación en dos pasos seguirá activa.`, type: 'password_reset' });
  }
  res.json({ ok: true, email_configured: N.smtpOK() }); // respuesta idéntica exista o no la cuenta
}));
router.post('/reset', (req, res) => {
  const { token, password } = req.body || {}; const o = A.getOwner();
  const row = token && db.prepare("SELECT * FROM reset_tokens WHERE token_hash=? AND used=0 AND expires_at>datetime('now')").get(U.sha256(String(token)));
  if (!row || !o) return bad(res, 'Enlace no válido o caducado.', 400);
  const issue = A.passwordIssue(password); if (issue) return bad(res, issue);
  db.prepare('UPDATE owner SET pass_hash=?, must_change=0 WHERE id=1').run(A.hashPassword(password));
  db.prepare('UPDATE reset_tokens SET used=1 WHERE token_hash=?').run(row.token_hash);
  db.prepare('DELETE FROM sessions').run(); log('password.reset'); res.json({ ok: true });
});

// A partir de aquí, todo exige sesión completa + CSRF
router.use((req, res, next) => (req.path === '/password' ? A.requireAdmin(req, res, next) : A.requireAdmin(req, res, () => { if (A.getOwner().must_change) return res.status(403).json({ error: 'must_change' }); next(); })));

router.post('/password', (req, res) => {
  const o = A.getOwner(); const { current, password } = req.body || {};
  if (!A.verifyPassword(String(current || ''), o.pass_hash)) return bad(res, 'La contraseña actual no es correcta.', 401);
  const issue = A.passwordIssue(password); if (issue) return bad(res, issue);
  db.prepare('UPDATE owner SET pass_hash=?, must_change=0 WHERE id=1').run(A.hashPassword(password));
  db.prepare('DELETE FROM sessions WHERE id<>?').run(req.session.id); log('password.changed'); res.json({ ok: true });
});
router.get('/sessions', (req, res) => res.json(db.prepare('SELECT id,created_at,last_seen,expires_at,ip,ua FROM sessions WHERE stage=? ORDER BY last_seen DESC').all('full').map((s) => ({ ...s, current: s.id === req.session.id }))));
router.delete('/sessions/:id', (req, res) => { db.prepare('DELETE FROM sessions WHERE id=? AND id<>?').run(req.params.id, req.session.id); res.json({ ok: true }); });
router.post('/sessions/revoke-others', (req, res) => { db.prepare('DELETE FROM sessions WHERE id<>?').run(req.session.id); res.json({ ok: true }); });
router.get('/logins', (req, res) => res.json(db.prepare('SELECT * FROM login_log ORDER BY id DESC LIMIT 100').all()));

// =============================================================== CONTENIDOS (Mi web)
router.get('/content', (req, res) => res.json(content.KEYS.map((k) => ({ key: k, title: content.TITLES[k], ...content.info(k) }))));
router.get('/content/:key', (req, res) => {
  const k = req.params.key; if (!content.DEFAULTS[k]) return bad(res, 'not_found', 404);
  res.json({ key: k, title: content.TITLES[k], schema: content.SCHEMAS[k], draft: content.get(k, { draft: true }), published: content.get(k), info: content.info(k), versions: content.versions(k) });
});
router.put('/content/:key', (req, res) => {
  const k = req.params.key; if (!content.DEFAULTS[k]) return bad(res, 'not_found', 404);
  if (!req.body || typeof req.body.data !== 'object') return bad(res, 'Datos no válidos.');
  content.saveDraft(k, U.scrub(req.body.data)); res.json({ ok: true, info: content.info(k) });
});
router.post('/content/:key/publish', (req, res) => { const k = req.params.key; if (!content.DEFAULTS[k]) return bad(res, 'not_found', 404); content.publish(k, U.clip(req.body.label, 80)); log('content.published', k); res.json({ ok: true, info: content.info(k), versions: content.versions(k) }); });
router.post('/content/:key/discard', (req, res) => { content.discard(req.params.key); res.json({ ok: true, draft: content.get(req.params.key, { draft: true }) }); });
router.post('/content/:key/restore', (req, res) => { if (!content.restore(req.params.key, Number(req.body.id))) return bad(res, 'Versión no encontrada.', 404); res.json({ ok: true, draft: content.get(req.params.key, { draft: true }) }); });

// =============================================================== MEDIOS
router.get('/media', (req, res) => res.json(media.list(req.query)));
router.post('/media', (req, res, next) => media.upload.array('files', 30)(req, res, (err) => (err ? bad(res, err.code === 'LIMIT_FILE_SIZE' ? `El archivo supera ${cfg.MAX_UPLOAD_MB} MB.` : err.message) : next())), wrap(async (req, res) => {
  if (!req.files || !req.files.length) return bad(res, 'No se recibió ningún archivo válido (formatos permitidos: imágenes, vídeo mp4/webm/mov, pdf, documentos).');
  const out = []; const vis = req.body.visibility === 'private' ? 'private' : 'public';
  for (const f of req.files) { try { out.push(await media.ingest(f, { visibility: vis })); } catch (e) { out.push({ error: e.message, original: f.originalname }); } }
  res.status(201).json(out);
}));
router.patch('/media/:id', (req, res) => { db.prepare('UPDATE media SET alt_es=?, alt_en=? WHERE id=?').run(U.clip(req.body.alt_es, 250), U.clip(req.body.alt_en, 250), req.params.id); res.json(media.get(req.params.id)); });
router.delete('/media/:id', (req, res) => res.json({ ok: media.remove(Number(req.params.id)) }));
router.get('/media/:id/file', (req, res) => { const m = media.get(Number(req.params.id)); if (!m) return res.status(404).end(); const p = path.join(m.visibility === 'private' ? media.PRIV : media.UP, m.file); res.download(p, m.original); });

// =============================================================== PROYECTOS y ARTÍCULOS
function uniqueSlug(table, base, id) {
  let s = U.slugify(base) || 'item', n = 1, cand = s;
  while (db.prepare(`SELECT id FROM ${table} WHERE slug=? AND id<>?`).get(cand, id || 0)) cand = `${s}-${++n}`;
  return cand;
}
const proj = (r) => ({ id: r.id, slug: r.slug, status: r.status, featured: !!r.featured, sort: r.sort, sample: !!r.sample, data: P(r.data, {}), updated_at: r.updated_at });
router.get('/projects', (req, res) => res.json(db.prepare('SELECT * FROM projects ORDER BY sort ASC, id DESC').all().map(proj)));
router.get('/projects/:id', (req, res) => { const r = db.prepare('SELECT * FROM projects WHERE id=?').get(req.params.id); r ? res.json(proj(r)) : bad(res, 'not_found', 404); });
function saveProject(req, res, id) {
  const b = req.body || {}; const data = U.scrub(b.data || {}); const title = U.tr(data.title, 'es') || U.tr(data.title, 'en');
  if (!title) return bad(res, 'El proyecto necesita un título.');
  const status = ['draft', 'published', 'hidden'].includes(b.status) ? b.status : 'draft';
  if (id) {
    db.prepare("UPDATE projects SET slug=?, status=?, featured=?, sample=?, data=?, updated_at=datetime('now') WHERE id=?").run(uniqueSlug('projects', b.slug || title, id), status, b.featured ? 1 : 0, b.sample ? 1 : 0, J(data), id);
  } else {
    const max = db.prepare('SELECT COALESCE(MAX(sort),0)+1 n FROM projects').get().n;
    id = db.prepare('INSERT INTO projects(slug,status,featured,sort,sample,data) VALUES(?,?,?,?,?,?)').run(uniqueSlug('projects', b.slug || title), status, b.featured ? 1 : 0, max, b.sample ? 1 : 0, J(data)).lastInsertRowid;
  }
  log('project.saved', id); res.json(proj(db.prepare('SELECT * FROM projects WHERE id=?').get(id)));
}
router.post('/projects', (req, res) => saveProject(req, res, null));
router.put('/projects/:id', (req, res) => saveProject(req, res, Number(req.params.id)));
router.delete('/projects/:id', (req, res) => { db.prepare('DELETE FROM projects WHERE id=?').run(req.params.id); res.json({ ok: true }); });
router.post('/projects-reorder', (req, res) => { const st = db.prepare('UPDATE projects SET sort=? WHERE id=?'); db.transaction(() => (req.body.ids || []).forEach((id, i) => st.run(i + 1, id)))(); res.json({ ok: true }); });

const post = (r) => ({ id: r.id, slug: r.slug, status: r.status, publish_at: r.publish_at, data: P(r.data, {}), updated_at: r.updated_at });
router.get('/posts', (req, res) => res.json(db.prepare('SELECT * FROM posts ORDER BY COALESCE(publish_at,created_at) DESC').all().map(post)));
router.get('/posts/:id', (req, res) => { const r = db.prepare('SELECT * FROM posts WHERE id=?').get(req.params.id); r ? res.json(post(r)) : bad(res, 'not_found', 404); });
function savePost(req, res, id) {
  const b = req.body || {}; const data = U.scrub(b.data || {}); const title = U.tr(data.title, 'es') || U.tr(data.title, 'en');
  if (!title) return bad(res, 'El artículo necesita un título.');
  const status = ['draft', 'published', 'scheduled', 'withdrawn'].includes(b.status) ? b.status : 'draft';
  let pub = b.publish_at ? new Date(b.publish_at).toISOString() : null;
  if (status === 'published' && !pub) pub = new Date().toISOString();
  if (status === 'scheduled' && !pub) return bad(res, 'Indica la fecha y hora de publicación.');
  if (id) db.prepare("UPDATE posts SET slug=?, status=?, publish_at=?, data=?, updated_at=datetime('now') WHERE id=?").run(uniqueSlug('posts', b.slug || title, id), status, pub, J(data), id);
  else id = db.prepare('INSERT INTO posts(slug,status,publish_at,data) VALUES(?,?,?,?)').run(uniqueSlug('posts', b.slug || title), status, pub, J(data)).lastInsertRowid;
  res.json(post(db.prepare('SELECT * FROM posts WHERE id=?').get(id)));
}
router.post('/posts', (req, res) => savePost(req, res, null));
router.put('/posts/:id', (req, res) => savePost(req, res, Number(req.params.id)));
router.delete('/posts/:id', (req, res) => { db.prepare('DELETE FROM posts WHERE id=?').run(req.params.id); res.json({ ok: true }); });

// =============================================================== AGENDA
const apt = (r) => ({ ...r, briefing: P(r.briefing, {}), history: P(r.history, []), public_token: undefined });
function pushHistory(id, event, extra = {}) {
  const r = db.prepare('SELECT history FROM appointments WHERE id=?').get(id); const h = P(r.history, []); h.push({ at: new Date().toISOString(), event, ...extra });
  db.prepare("UPDATE appointments SET history=?, updated_at=datetime('now') WHERE id=?").run(J(h.slice(-100)), id);
}
router.get('/appointments', (req, res) => {
  const w = [], a = []; const q = req.query;
  if (q.status) { w.push('status=?'); a.push(q.status); } if (q.mode) { w.push('mode=?'); a.push(q.mode); } if (q.from) { w.push('date>=?'); a.push(q.from); } if (q.to) { w.push('date<=?'); a.push(q.to); }
  if (q.q) { w.push('(name LIKE ? OR company LIKE ? OR email LIKE ? OR ref LIKE ? OR phone_digits LIKE ?)'); const l = `%${q.q}%`; a.push(l, l, l, l, l); }
  const rows = db.prepare(`SELECT * FROM appointments ${w.length ? 'WHERE ' + w.join(' AND ') : ''} ORDER BY date DESC, start DESC LIMIT 500`).all(...a);
  res.json(rows.map(apt));
});
router.get('/appointments/:id', (req, res) => { const a = B.getById(Number(req.params.id)); if (!a) return bad(res, 'not_found', 404); delete a.public_token; res.json(a); });

const EDITABLE = ['venue_name', 'venue_address', 'venue_url', 'video_url', 'notes', 'paid', 'followup_url', 'included_in_plan', 'kind', 'company', 'name'];
router.patch('/appointments/:id', (req, res) => {
  const id = Number(req.params.id); const a = B.getById(id); if (!a) return bad(res, 'not_found', 404); const b = req.body || {};
  if (b.status && !B.STATUSES.includes(b.status)) return bad(res, 'Estado no válido.');
  const sets = [], vals = [];
  for (const k of EDITABLE) if (k in b) { sets.push(`${k}=?`); vals.push(U.clip(b[k], 1500)); }
  if ('price' in b) { sets.push('price=?'); vals.push(b.price === '' || b.price == null ? null : Number(b.price)); }
  if (b.status && b.status !== a.status) { sets.push('status=?'); vals.push(b.status); }
  if (sets.length) db.prepare(`UPDATE appointments SET ${sets.join(',')}, updated_at=datetime('now') WHERE id=?`).run(...vals, id);
  if (b.status && b.status !== a.status) { pushHistory(id, 'status', { from: a.status, to: b.status }); log('appointment.status', `${a.ref} ${a.status}→${b.status}`);
    if (b.status === 'completed' && a.lead_id) db.prepare("UPDATE leads SET history=?, updated_at=datetime('now') WHERE id=?").run(J([...P(db.prepare('SELECT history FROM leads WHERE id=?').get(a.lead_id).history, []), { at: new Date().toISOString(), event: `Reunión ${a.ref} completada` }]), a.lead_id); }
  if (b.allow_free_repeat != null && a.lead_id) db.prepare('UPDATE leads SET allow_free_repeat=? WHERE id=?').run(b.allow_free_repeat ? 1 : 0, a.lead_id);
  const out = B.getById(id); delete out.public_token; res.json(out);
});
// huecos para reprogramar/crear manualmente: la propietaria puede salirse de las reglas (con avisos)
router.get('/slots', (req, res) => {
  const { mode, zone, date, exclude } = req.query; if (!['video', 'presencial'].includes(mode) || !U.validDate(date)) return bad(res, 'bad_request');
  const s = B.settings(); const data = AV.loadData(db, date, date);
  if (exclude) data.appts.set(date, (data.appts.get(date) || []).filter((x) => String(x.id) !== String(exclude)));
  const today = U.todayLocal(); const info = AV.dayInfo(date, mode, zone || null, data, s, today);
  const warnings = ['weekend', 'holiday', 'blocked', 'mode_unavailable', 'too_soon', 'past', 'today', 'too_far'].includes(info.status) ? [info.status] : [];
  res.json({ slots: AV.slotsFor(date, mode, mode === 'presencial' ? zone : null, data, s).slots, warnings, label: info.label || '' });
});
router.post('/appointments/:id/reschedule', (req, res) => {
  const id = Number(req.params.id); const a = B.getById(id); if (!a) return bad(res, 'not_found', 404);
  const { date, time, mode, zone } = req.body || {}; const s = B.settings();
  if (!U.validDate(date) || !U.validTime(time) || !['video', 'presencial'].includes(mode)) return bad(res, 'Datos no válidos.');
  const z = mode === 'presencial' ? zone : null; if (mode === 'presencial' && !s.zones.some((x) => x.id === z)) return bad(res, 'Elige una zona.');
  const r = db.transaction(() => {
    const data = AV.loadData(db, date, date); data.appts.set(date, (data.appts.get(date) || []).filter((x) => x.id !== id));
    if (!AV.slotsFor(date, mode, z, data, s).slots.includes(time) && !req.body.force) return false;
    db.prepare("UPDATE appointments SET date=?, start=?, end=?, mode=?, zone=?, status='rescheduled', updated_at=datetime('now') WHERE id=?").run(date, time, U.hhmm(U.mins(time) + s.duration), mode, z, id); return true;
  }).immediate();
  if (!r) return bad(res, 'Ese hueco choca con otra cita o con los márgenes. Marca "forzar" si estás segura.', 409);
  pushHistory(id, 'rescheduled', { from: `${a.date} ${a.start}`, to: `${date} ${time}` }); log('appointment.rescheduled', a.ref);
  const out = B.getById(id); delete out.public_token; res.json(out);
});
router.post('/appointments', (req, res) => { // cita creada manualmente
  const b = req.body || {}; const s = B.settings();
  if (!U.clip(b.name, 120) || !U.validDate(b.date) || !U.validTime(b.time) || !['video', 'presencial'].includes(b.mode)) return bad(res, 'Faltan datos obligatorios (nombre, fecha, hora, modalidad).');
  const z = b.mode === 'presencial' ? b.zone : null; if (b.mode === 'presencial' && !s.zones.some((x) => x.id === z)) return bad(res, 'Elige una zona.');
  const dur = Math.max(10, Math.min(240, Number(b.duration) || s.duration));
  const out = db.transaction(() => {
    const data = AV.loadData(db, b.date, b.date); const cand = { s: U.mins(b.time), e: U.mins(b.time) + dur, mode: b.mode, zone: z };
    const clash = AV.slotsFor(b.date, b.mode, z, data, { ...s, duration: dur, step: 5 }).slots.includes(b.time);
    if (!clash && !b.force) return { conflict: true };
    const ref = (function () { for (;;) { const r = 'GA-' + b.date.slice(2, 4) + b.date.slice(5, 7) + '-' + U.token(2).toUpperCase(); if (!db.prepare('SELECT 1 FROM appointments WHERE ref=?').get(r)) return r; } })();
    const email = U.clip(b.email, 200).toLowerCase(); const lead = email ? B.upsertLead({ name: U.clip(b.name, 120), company: U.clip(b.company, 120), email, phone: U.clip(b.phone, 40), brief: {}, source: 'manual' }) : null;
    const id = db.prepare(`INSERT INTO appointments(ref,status,kind,mode,date,start,end,zone,name,company,email,email_norm,phone_prefix,phone,phone_digits,country,lang,price,paid,included_in_plan,lead_id,notes,public_token,history,briefing)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(ref, b.status === 'pending' ? 'pending' : 'confirmed', ['first_free', 'followup', 'paid', 'plan'].includes(b.kind) ? b.kind : 'followup', b.mode, b.date, b.time, U.hhmm(cand.e), z, U.clip(b.name, 120), U.clip(b.company, 120), U.clip(b.email, 200), email, '', U.clip(b.phone, 40), U.digits(b.phone), '', 'es', b.price === '' || b.price == null ? null : Number(b.price), b.paid || 'n/a', U.clip(b.included_in_plan, 100), lead, U.clip(b.notes, 1500), U.token(8), J([{ at: new Date().toISOString(), event: 'created_manually' }]), '{}').lastInsertRowid;
    return { id };
  }).immediate();
  if (out.conflict) return bad(res, 'Ese hueco choca con otra cita, un bloqueo o los márgenes de desplazamiento. Marca "forzar" si estás segura.', 409);
  const a = B.getById(out.id); delete a.public_token; log('appointment.manual', a.ref); res.status(201).json(a);
});
// ---- calendario (.ics) ----
const icsEsc = (s) => String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
const dt = (d, t) => d.replace(/-/g, '') + 'T' + t.replace(':', '') + '00';
function vevent(a) {
  const loc = a.mode === 'presencial' ? [a.venue_name, a.venue_address].filter(Boolean).join(', ') || `Zona: ${a.zone}` : a.video_url || 'Videollamada';
  return ['BEGIN:VEVENT', `UID:${a.ref}@genandreina`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`, `DTSTART;TZID=Atlantic/Canary:${dt(a.date, a.start)}`, `DTEND;TZID=Atlantic/Canary:${dt(a.date, a.end)}`,
    `SUMMARY:${icsEsc(`GENANDREINA · ${a.name}${a.company ? ' (' + a.company + ')' : ''}`)}`, `LOCATION:${icsEsc(loc)}`, `DESCRIPTION:${icsEsc(`Ref ${a.ref} · ${a.mode} · Tel +${a.phone_prefix || ''} ${a.phone || ''} · ${a.email || ''}`)}`, `STATUS:${a.status === 'confirmed' ? 'CONFIRMED' : 'TENTATIVE'}`, 'END:VEVENT'].join('\r\n');
}
const VTZ = 'BEGIN:VTIMEZONE\r\nTZID:Atlantic/Canary\r\nBEGIN:STANDARD\r\nDTSTART:19701025T020000\r\nRRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU\r\nTZOFFSETFROM:+0100\r\nTZOFFSETTO:+0000\r\nTZNAME:WET\r\nEND:STANDARD\r\nBEGIN:DAYLIGHT\r\nDTSTART:19700329T010000\r\nRRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU\r\nTZOFFSETFROM:+0000\r\nTZOFFSETTO:+0100\r\nTZNAME:WEST\r\nEND:DAYLIGHT\r\nEND:VTIMEZONE';
const ics = (evs) => `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//GENANDREINA//Agenda//ES\r\nCALSCALE:GREGORIAN\r\n${VTZ}\r\n${evs.join('\r\n')}\r\nEND:VCALENDAR\r\n`;
router.get('/calendar.ics', (req, res) => { const rows = db.prepare("SELECT * FROM appointments WHERE status IN ('pending','confirmed','rescheduled') AND date>=? ORDER BY date,start").all(U.addDays(U.todayLocal(), -30)); res.type('text/calendar').set('Content-Disposition', 'attachment; filename="genandreina-agenda.ics"').send(ics(rows.map(vevent))); });
router.get('/appointments/:id/ics', (req, res) => { const a = db.prepare('SELECT * FROM appointments WHERE id=?').get(req.params.id); if (!a) return res.status(404).end(); res.type('text/calendar').set('Content-Disposition', `attachment; filename="${a.ref}.ics"`).send(ics([vevent(a)])); });
router.post('/appointments/:id/email', wrap(async (req, res) => {
  const a = B.getById(Number(req.params.id)); if (!a || !a.email) return bad(res, 'La cita no tiene correo.');
  const r = await N.sendEmail({ to: a.email, subject: U.clip(req.body.subject, 200) || `Tu cita ${a.ref}`, text: U.clip(req.body.body, 5000), type: 'client_email', ref: a.ref });
  if (r.ok) pushHistory(a.id, 'email_sent', { subject: req.body.subject });
  res.status(r.ok ? 200 : 502).json(r.ok ? { ok: true } : { error: r.reason === 'not_configured' ? 'El correo (SMTP) no está configurado. Usa el botón de WhatsApp o tu correo habitual.' : `No se pudo enviar: ${r.reason}` });
}));

// bloqueos, reglas por día, festivos
router.get('/calendar', (req, res) => {
  const { from, to } = req.query; if (!U.validDate(from) || !U.validDate(to)) return bad(res, 'bad_request');
  const data = AV.loadData(db, from, to);
  res.json({ holidays: db.prepare('SELECT * FROM holidays WHERE date BETWEEN ? AND ?').all(from, to), rules: db.prepare('SELECT * FROM day_rules WHERE date BETWEEN ? AND ?').all(from, to), blocks: db.prepare('SELECT * FROM blocks WHERE date BETWEEN ? AND ?').all(from, to), appointments: db.prepare("SELECT id,ref,status,mode,zone,date,start,end,name,company FROM appointments WHERE date BETWEEN ? AND ? AND status NOT IN ('rejected','cancelled')").all(from, to), today: U.todayLocal(), min_date: AV.minBookableDate(U.todayLocal(), data.holidays, B.settings().notice_business_days) });
});
router.post('/blocks', (req, res) => {
  const b = req.body || {}; const from = b.date, to = b.date_to || b.date; if (!U.validDate(from) || !U.validDate(to) || to < from) return bad(res, 'Fechas no válidas.');
  const ins = db.prepare('INSERT INTO blocks(date,start,end,reason) VALUES(?,?,?,?)'); const created = [];
  db.transaction(() => { for (let d = from; d <= to && created.length < 400; d = U.addDays(d, 1)) { if (b.start && b.end && (!U.validTime(b.start) || !U.validTime(b.end))) throw new Error('Horas no válidas'); created.push(ins.run(d, b.start || null, b.end || null, U.clip(b.reason, 200)).lastInsertRowid); } })();
  res.status(201).json({ ok: true, ids: created });
});
router.delete('/blocks/:id', (req, res) => { db.prepare('DELETE FROM blocks WHERE id=?').run(req.params.id); res.json({ ok: true }); });
router.put('/day-rules/:date', (req, res) => {
  const d = req.params.date; if (!U.validDate(d)) return bad(res, 'Fecha no válida.'); const b = req.body || {};
  if (!['both', 'video', 'presencial', 'closed'].includes(b.mode)) return bad(res, 'Modo no válido.');
  const t = (x) => (U.validTime(x) ? x : null);
  if (b.mode === 'both' && !t(b.video_start) && !t(b.video_end) && !t(b.pres_start) && !t(b.pres_end) && !b.note) { db.prepare('DELETE FROM day_rules WHERE date=?').run(d); return res.json({ ok: true, removed: true }); }
  db.prepare('INSERT INTO day_rules(date,mode,video_start,video_end,pres_start,pres_end,note) VALUES(?,?,?,?,?,?,?) ON CONFLICT(date) DO UPDATE SET mode=excluded.mode,video_start=excluded.video_start,video_end=excluded.video_end,pres_start=excluded.pres_start,pres_end=excluded.pres_end,note=excluded.note').run(d, b.mode, t(b.video_start), t(b.video_end), t(b.pres_start), t(b.pres_end), U.clip(b.note, 200));
  res.json({ ok: true });
});
router.get('/holidays', (req, res) => res.json(db.prepare('SELECT * FROM holidays ORDER BY date').all()));
router.post('/holidays', (req, res) => { const b = req.body || {}; if (!U.validDate(b.date) || !U.clip(b.name, 120)) return bad(res, 'Fecha y nombre obligatorios.'); db.prepare("INSERT INTO holidays(date,name,scope,source) VALUES(?,?,?,'manual') ON CONFLICT(date) DO UPDATE SET name=excluded.name, scope=excluded.scope, source='manual'").run(b.date, U.clip(b.name, 120), U.clip(b.scope, 20) || 'custom'); res.json({ ok: true }); });
router.delete('/holidays/:date', (req, res) => { db.prepare('DELETE FROM holidays WHERE date=?').run(req.params.date); res.json({ ok: true }); });
router.post('/holidays/seed', (req, res) => { const y = Number(req.body.year); if (!(y >= 2024 && y <= 2100)) return bad(res, 'Año no válido.'); setSetting('holidays_seeded', getSetting('holidays_seeded', []).filter((x) => x !== y)); seedHolidays(y, 1); res.json({ ok: true }); });

// =============================================================== MENSAJES, NOTIFICACIONES, LEADS
router.get('/messages', (req, res) => res.json(db.prepare('SELECT * FROM messages ORDER BY id DESC LIMIT 500').all()));
router.patch('/messages/:id', (req, res) => { if (!['new', 'read', 'archived'].includes(req.body.status)) return bad(res, 'Estado no válido.'); db.prepare('UPDATE messages SET status=? WHERE id=?').run(req.body.status, req.params.id); res.json({ ok: true }); });
router.delete('/messages/:id', (req, res) => { db.prepare('DELETE FROM messages WHERE id=?').run(req.params.id); res.json({ ok: true }); });
router.get('/notifications', (req, res) => res.json({ items: db.prepare('SELECT * FROM notifications ORDER BY id DESC LIMIT 200').all(), integrations: N.status() }));
router.post('/notifications/seen', (req, res) => { db.prepare('UPDATE notifications SET seen=1').run(); res.json({ ok: true }); });
router.post('/notifications/test-email', wrap(async (req, res) => { const r = await N.sendEmail({ to: content.get('site').contact.email, subject: 'Prueba de GENANDREINA', text: 'Si lees esto, el envío de correo funciona.', type: 'test' }); res.status(r.ok ? 200 : 502).json(r.ok ? { ok: true } : { error: r.reason === 'not_configured' ? 'SMTP no configurado.' : r.reason }); }));
router.post('/notifications/test-whatsapp', wrap(async (req, res) => { const r = await N.sendWhatsApp({ type: 'test', text: 'Prueba de GENANDREINA: la integración de WhatsApp funciona.', params: ['Prueba', '—', 'Hoy', 'Prueba', '—', 'GA-TEST', cfg.BASE_URL + '/admin/'] }); res.status(r.ok ? 200 : 502).json(r.ok ? { ok: true } : { error: r.reason === 'not_configured' ? 'WhatsApp Business Cloud API no configurada.' : String(r.reason) }); }));

const LEAD_STAGES = ['new', 'first_assessment', 'proposal_pending', 'proposal_sent', 'negotiation', 'client', 'not_interested', 'finished'];
const lead = (r) => ({ ...r, history: P(r.history, []), allow_free_repeat: !!r.allow_free_repeat });
router.get('/leads', (req, res) => res.json(db.prepare('SELECT * FROM leads ORDER BY updated_at DESC LIMIT 1000').all().map(lead)));
router.post('/leads', (req, res) => {
  const b = req.body || {}; if (!U.clip(b.name, 120)) return bad(res, 'Nombre obligatorio.'); const email = U.clip(b.email, 200).toLowerCase();
  const id = db.prepare('INSERT INTO leads(name,company,email,email_norm,phone,stage,source,socials,needs,services,budget,notes,next_followup) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)').run(U.clip(b.name, 120), U.clip(b.company, 120), email, email, U.clip(b.phone, 40), LEAD_STAGES.includes(b.stage) ? b.stage : 'new', 'manual', U.clip(b.socials, 500), U.clip(b.needs, 1500), U.clip(b.services, 300), U.clip(b.budget, 100), U.clip(b.notes, 4000), b.next_followup || null).lastInsertRowid;
  res.status(201).json(lead(db.prepare('SELECT * FROM leads WHERE id=?').get(id)));
});
router.put('/leads/:id', (req, res) => {
  const b = req.body || {}; const cur = db.prepare('SELECT * FROM leads WHERE id=?').get(req.params.id); if (!cur) return bad(res, 'not_found', 404);
  const h = P(cur.history, []); if (b.stage && b.stage !== cur.stage && LEAD_STAGES.includes(b.stage)) h.push({ at: new Date().toISOString(), event: `Etapa: ${cur.stage} → ${b.stage}` });
  const f = (k, n) => (k in b ? U.clip(b[k], n) : cur[k]);
  db.prepare("UPDATE leads SET name=?,company=?,email=?,email_norm=?,phone=?,stage=?,socials=?,needs=?,services=?,budget=?,notes=?,next_followup=?,allow_free_repeat=?,history=?,updated_at=datetime('now') WHERE id=?").run(f('name', 120), f('company', 120), f('email', 200), f('email', 200).toLowerCase(), f('phone', 40), LEAD_STAGES.includes(b.stage) ? b.stage : cur.stage, f('socials', 500), f('needs', 1500), f('services', 300), f('budget', 100), f('notes', 4000), 'next_followup' in b ? b.next_followup || null : cur.next_followup, 'allow_free_repeat' in b ? (b.allow_free_repeat ? 1 : 0) : cur.allow_free_repeat, J(h), req.params.id);
  res.json(lead(db.prepare('SELECT * FROM leads WHERE id=?').get(req.params.id)));
});
router.delete('/leads/:id', (req, res) => { db.prepare('DELETE FROM leads WHERE id=?').run(req.params.id); res.json({ ok: true }); });
const csv = (rows, cols) => '\ufeff' + [cols.join(','), ...rows.map((r) => cols.map((c) => `"${String(r[c] ?? '').replace(/"/g, '""').replace(/^([=+@-])/, "'$1")}"`).join(','))].join('\r\n');
router.get('/leads.csv', (req, res) => res.type('text/csv').set('Content-Disposition', 'attachment; filename="clientes-potenciales.csv"').send(csv(db.prepare('SELECT * FROM leads ORDER BY id').all(), ['id', 'name', 'company', 'email', 'phone', 'stage', 'source', 'socials', 'needs', 'services', 'budget', 'next_followup', 'notes', 'created_at'])));
router.get('/appointments.csv', (req, res) => res.type('text/csv').set('Content-Disposition', 'attachment; filename="citas.csv"').send(csv(db.prepare('SELECT * FROM appointments ORDER BY date,start').all(), ['ref', 'status', 'kind', 'mode', 'zone', 'date', 'start', 'end', 'name', 'company', 'email', 'phone', 'country', 'price', 'paid', 'created_at'])));

// módulos internos genéricos (presupuestos, documentos, producción, finanzas…)
const MODULES = ['budgets', 'proposals', 'contracts', 'documents', 'templates', 'onboarding', 'production', 'tasks', 'collaborators', 'brand', 'income', 'expenses', 'renewals', 'reports', 'communications'];
router.use('/records/:module', (req, res, next) => (MODULES.includes(req.params.module) ? next() : bad(res, 'Módulo desconocido.', 404)));
router.get('/records/:module', (req, res) => res.json(db.prepare('SELECT * FROM records WHERE module=? ORDER BY id DESC LIMIT 1000').all(req.params.module).map((r) => ({ id: r.id, created_at: r.created_at, updated_at: r.updated_at, ...P(r.data, {}) }))));
router.post('/records/:module', (req, res) => { const id = db.prepare('INSERT INTO records(module,data) VALUES(?,?)').run(req.params.module, J(U.scrub(req.body))).lastInsertRowid; res.status(201).json({ id, ...req.body }); });
router.put('/records/:module/:id', (req, res) => { db.prepare("UPDATE records SET data=?, updated_at=datetime('now') WHERE id=? AND module=?").run(J(U.scrub(req.body)), req.params.id, req.params.module); res.json({ ok: true }); });
router.delete('/records/:module/:id', (req, res) => { db.prepare('DELETE FROM records WHERE id=? AND module=?').run(req.params.id, req.params.module); res.json({ ok: true }); });

// =============================================================== AJUSTES, INTEGRACIONES, PANEL, ESTADÍSTICAS, COPIAS
const DEFAULT_MODULES = { budgets: false, proposals: false, contracts: false, documents: false, templates: false, onboarding: false, production: false, tasks: false, collaborators: false, brand: false, income: false, expenses: false, renewals: false, reports: false, communications: false };
const cancelDefault = { es: 'Avisa con la mayor antelación posible. Consulta la política de cancelación publicada en la web.', en: 'Please give as much notice as possible. See the cancellation policy published on the website.' };
router.get('/settings', (req, res) => res.json({ booking: B.settings(), modules: { ...DEFAULT_MODULES, ...getSetting('modules', {}) }, indexing_enabled: getSetting('indexing_enabled', false), stats_require_consent: true, cancellation_note: getSetting('cancellation_note', cancelDefault), env: { base_url: cfg.BASE_URL, require_2fa: cfg.REQUIRE_2FA, tz: cfg.TZ }, owner_email: A.getOwner().email }));
router.put('/settings', (req, res) => {
  const b = req.body || {};
  if (b.booking) {
    const cur = B.settings(); const n = (v, d, lo, hi) => Math.max(lo, Math.min(hi, Number(v) || d)); const nb = b.booking;
    const hm = (v, d) => (U.validTime(v) ? v : d);
    setSetting('booking', { ...cur, duration: n(nb.duration, cur.duration, 10, 240), step: n(nb.step, cur.step, 5, 60), notice_business_days: n(nb.notice_business_days, cur.notice_business_days, 0, 30), horizon_days: n(nb.horizon_days, cur.horizon_days, 14, 365),
      video: { start: hm(nb.video?.start, cur.video.start), end: hm(nb.video?.end, cur.video.end), gap: n(nb.video?.gap, cur.video.gap, 0, 240) },
      presencial: { start: hm(nb.presencial?.start, cur.presencial.start), end: hm(nb.presencial?.end, cur.presencial.end), travel_gap: n(nb.presencial?.travel_gap, cur.presencial.travel_gap, 0, 480), same_zone_gap: n(nb.presencial?.same_zone_gap, cur.presencial.same_zone_gap, 0, 240) },
      zones: Array.isArray(nb.zones) && nb.zones.length ? nb.zones.map((z) => ({ id: U.slugify(z.id || z.name), name: U.clip(z.name, 60) })).filter((z) => z.id && z.name) : cur.zones });
  }
  if (b.modules) setSetting('modules', Object.fromEntries(Object.keys(DEFAULT_MODULES).map((k) => [k, !!b.modules[k]])));
  if ('indexing_enabled' in b) setSetting('indexing_enabled', !!b.indexing_enabled);
  if (b.cancellation_note) setSetting('cancellation_note', U.scrub(b.cancellation_note));
  log('settings.saved'); res.json({ ok: true });
});
router.get('/integrations', (req, res) => {
  const s = N.status(); const site = content.get('site');
  res.json([
    { id: 'whatsapp_normal', name: 'WhatsApp normal (botón wa.me)', state: 'active', detail: `El cliente pulsa «Enviar solicitud por WhatsApp» y se abre tu chat (${site.contact.whatsapp}). La solicitud ya queda guardada aunque no lo envíe.` },
    { id: 'whatsapp_business', name: 'WhatsApp Business Cloud API (avisos automáticos)', state: s.whatsapp_cloud ? (s.whatsapp_template ? 'active' : 'partial') : 'needs_setup', detail: s.whatsapp_cloud ? (s.whatsapp_template ? 'Configurada: se intenta enviar un aviso a tu WhatsApp con cada solicitud.' : 'Falta WA_TEMPLATE_NAME (plantilla aprobada por Meta). Sin plantilla solo llegan avisos dentro de la ventana de 24 h.') : 'Necesita cuenta de Meta Business, número de teléfono de la API, token y plantilla aprobada. Ver docs/WHATSAPP_Y_CORREO.md' },
    { id: 'email', name: 'Correo electrónico (SMTP)', state: s.smtp ? 'active' : 'needs_setup', detail: s.smtp ? 'Configurado: avisos y recuperación de contraseña por correo.' : 'Define SMTP_HOST, SMTP_USER y SMTP_PASS (por ejemplo un correo de Gmail con contraseña de aplicación).' },
    { id: 'gcal', name: 'Google Calendar / Meet', state: 'partial', detail: 'Exportación .ics y enlace «Añadir a Google Calendar» por cita disponibles. La sincronización automática (OAuth) está preparada en el diseño pero no activada.' },
    { id: 'gsc', name: 'Google Search Console', state: site.gsc_verification ? 'active' : 'needs_setup', detail: site.gsc_verification ? 'Código de verificación publicado. Envía /sitemap.xml en Search Console cuando actives la indexación.' : 'Pega el código de verificación en Mi web → Datos generales.' },
    { id: 'analytics', name: 'Analítica propia (sin cookies de terceros)', state: 'active', detail: 'Solo cuenta visitas de quien acepta las estadísticas en el aviso de cookies.' },
    { id: 'socials', name: 'Redes sociales (enlaces)', state: Object.values(site.socials).some(Boolean) ? 'active' : 'needs_setup', detail: 'Enlaces configurables en Mi web → Datos generales. No se piden contraseñas.' },
    { id: 'turnstile', name: 'Antispam Cloudflare Turnstile (opcional)', state: s.turnstile ? 'active' : 'optional', detail: 'Gratuito. Ya hay protección por trampa anti-bots y límite de peticiones sin él.' },
  ]);
});
router.get('/dashboard', (req, res) => {
  const today = U.todayLocal(); const c = (sql, ...a) => db.prepare(sql).get(...a).c;
  const mods = { ...DEFAULT_MODULES, ...getSetting('modules', {}) };
  res.json({ today, upcoming: db.prepare("SELECT id,ref,status,mode,zone,date,start,name,company FROM appointments WHERE date>=? AND status IN ('pending','confirmed','rescheduled') ORDER BY date,start LIMIT 8").all(today),
    pending: c("SELECT COUNT(*) c FROM appointments WHERE status='pending'"), new_messages: c("SELECT COUNT(*) c FROM messages WHERE status='new'"), unseen_notifications: c('SELECT COUNT(*) c FROM notifications WHERE seen=0'),
    failed_notifications: c("SELECT COUNT(*) c FROM notifications WHERE status='failed' AND seen=0"), leads_open: c("SELECT COUNT(*) c FROM leads WHERE stage NOT IN ('client','not_interested','finished')"),
    tasks_open: mods.tasks ? db.prepare("SELECT data FROM records WHERE module='tasks'").all().filter((r) => !P(r.data, {}).done).length : null,
    followups: db.prepare("SELECT id,name,company,next_followup FROM leads WHERE next_followup IS NOT NULL AND next_followup<=? AND stage NOT IN ('not_interested','finished') ORDER BY next_followup LIMIT 6").all(U.addDays(today, 7)),
    activity: db.prepare('SELECT * FROM activity ORDER BY id DESC LIMIT 12').all(), integrations: N.status(), indexing: getSetting('indexing_enabled', false), owner_must_set_legal: !content.get('site').legal.nif || !content.get('site').legal.address,
    legal_unreviewed: content.LEGAL_KEYS.filter((k) => !content.get('legal_' + k).reviewed).length, last_backup: getSetting('last_backup', null),
    counts: { projects: c('SELECT COUNT(*) c FROM projects'), published_projects: c("SELECT COUNT(*) c FROM projects WHERE status='published'"), posts: c('SELECT COUNT(*) c FROM posts'), media: c('SELECT COUNT(*) c FROM media') },
    drafts: content.KEYS.filter((k) => content.info(k).hasDraft) });
});
router.get('/stats', (req, res) => {
  const to = U.validDate(req.query.to) ? req.query.to : U.todayLocal(); const from = U.validDate(req.query.from) ? req.query.from : U.addDays(to, -29);
  const prevTo = U.addDays(from, -1); const span = Math.round((U.toUTC(to) - U.toUTC(from)) / 864e5) + 1; const prevFrom = U.addDays(prevTo, -(span - 1));
  const one = (sql, ...a) => db.prepare(sql).get(...a); const rng = (f, t) => {
    const views = one('SELECT COUNT(*) v, COUNT(DISTINCT visitor) u FROM pageviews WHERE day BETWEEN ? AND ?', f, t);
    const apps = (st) => one(`SELECT COUNT(*) c FROM appointments WHERE date(created_at) BETWEEN ? AND ? ${st}`, f, t).c;
    const requested = apps(''), confirmed = one("SELECT COUNT(*) c FROM appointments WHERE date(created_at) BETWEEN ? AND ? AND status IN ('confirmed','completed','rescheduled')", f, t).c, cancelled = one("SELECT COUNT(*) c FROM appointments WHERE date(created_at) BETWEEN ? AND ? AND status IN ('cancelled','rejected')", f, t).c;
    return { views: views.v, unique: views.u, wa_clicks: one("SELECT COUNT(*) c FROM events WHERE type='click' AND label='whatsapp' AND day BETWEEN ? AND ?", f, t).c, forms: one('SELECT COUNT(*) c FROM messages WHERE date(created_at) BETWEEN ? AND ?', f, t).c, requested, confirmed, cancelled, leads: one('SELECT COUNT(*) c FROM leads WHERE date(created_at) BETWEEN ? AND ?', f, t).c, conversion: views.u ? Math.round((requested / views.u) * 1000) / 10 : null };
  };
  const cur = rng(from, to), prev = rng(prevFrom, prevTo);
  const months = []; for (let i = 11; i >= 0; i--) { const d = new Date(U.toUTC(U.todayLocal())); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - i); months.push(d.toISOString().slice(0, 7)); }
  const evo = months.map((m) => ({ month: m, views: one("SELECT COUNT(*) c FROM pageviews WHERE substr(day,1,7)=?", m).c, unique: one("SELECT COUNT(DISTINCT visitor) c FROM pageviews WHERE substr(day,1,7)=?", m).c, appointments: one("SELECT COUNT(*) c FROM appointments WHERE substr(created_at,1,7)=?", m).c, messages: one("SELECT COUNT(*) c FROM messages WHERE substr(created_at,1,7)=?", m).c }));
  const svcViews = db.prepare("SELECT path, COUNT(*) c FROM pageviews WHERE day BETWEEN ? AND ? AND (path LIKE '/servicios/%' OR path LIKE '/en/services/%') GROUP BY path ORDER BY c DESC LIMIT 10").all(from, to);
  const svcReq = db.prepare("SELECT briefing FROM appointments WHERE date(created_at) BETWEEN ? AND ?").all(from, to).map((r) => P(r.briefing, {}).service).filter(Boolean).reduce((m, s) => ((m[s] = (m[s] || 0) + 1), m), {});
  res.json({ from, to, prev: { from: prevFrom, to: prevTo }, cur, prevStats: prev, evolution: evo, top_pages: db.prepare('SELECT path, COUNT(*) c FROM pageviews WHERE day BETWEEN ? AND ? GROUP BY path ORDER BY c DESC LIMIT 10').all(from, to), service_views: svcViews, service_requests: Object.entries(svcReq).map(([service, c]) => ({ service, c })).sort((a, b) => b.c - a.c), referrers: db.prepare("SELECT referrer, COUNT(*) c FROM pageviews WHERE day BETWEEN ? AND ? AND referrer<>'' GROUP BY referrer ORDER BY c DESC LIMIT 8").all(from, to),
    note: 'Las visitas solo incluyen a quienes aceptan las estadísticas en el aviso de cookies; citas, mensajes y clientes potenciales se cuentan siempre desde la base de datos.' });
});
router.get('/stats.csv', (req, res) => { const rows = db.prepare('SELECT day,path,lang,referrer FROM pageviews ORDER BY id DESC LIMIT 50000').all(); res.type('text/csv').set('Content-Disposition', 'attachment; filename="estadisticas.csv"').send(csv(rows, ['day', 'path', 'lang', 'referrer'])); });
router.get('/backups', (req, res) => res.json({ items: backup.list(), last: getSetting('last_backup', null), keep: cfg.BACKUP_KEEP }));
router.post('/backups', wrap(async (req, res) => res.status(201).json({ file: await backup.create('manual') })));
router.get('/backups/:file', (req, res) => { const p = backup.filePath(req.params.file); p ? res.download(p) : res.status(404).end(); });
router.delete('/backups/:file', (req, res) => res.json({ ok: backup.remove(req.params.file) }));
router.get('/export.json', (req, res) => res.type('application/json').set('Content-Disposition', 'attachment; filename="genandreina-datos.json"').send(JSON.stringify(backup.exportJSON(), null, 2)));
router.get('/search', (req, res) => {
  const q = `%${String(req.query.q || '').trim()}%`; if (q.length < 4) return res.json([]); const out = [];
  for (const r of db.prepare('SELECT id,ref,name,company,date FROM appointments WHERE name LIKE ? OR company LIKE ? OR ref LIKE ? OR email LIKE ? LIMIT 8').all(q, q, q, q)) out.push({ type: 'Cita', label: `${r.ref} · ${r.name}${r.company ? ' (' + r.company + ')' : ''} · ${r.date}`, link: `#/agenda/${r.id}` });
  for (const r of db.prepare('SELECT id,name,email,subject FROM messages WHERE name LIKE ? OR email LIKE ? OR message LIKE ? LIMIT 6').all(q, q, q)) out.push({ type: 'Mensaje', label: `${r.name} · ${r.subject || r.email}`, link: '#/mensajes' });
  for (const r of db.prepare('SELECT id,name,company FROM leads WHERE name LIKE ? OR company LIKE ? OR email LIKE ? LIMIT 6').all(q, q, q)) out.push({ type: 'Cliente potencial', label: `${r.name}${r.company ? ' · ' + r.company : ''}`, link: '#/crm' });
  for (const r of db.prepare('SELECT id,data FROM projects WHERE data LIKE ? LIMIT 5').all(q)) out.push({ type: 'Proyecto', label: U.tr(P(r.data, {}).title, 'es'), link: `#/portafolio/${r.id}` });
  res.json(out);
});

router.use((err, req, res, next) => { console.error('[admin]', err.message); res.status(500).json({ error: 'Error interno.' }); });
module.exports = { router, MODULES, LEAD_STAGES };
