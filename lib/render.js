'use strict';
const { esc, tr } = require('./util');
const { db, getSetting, P } = require('./db');
const content = require('./content');
const { t, clientDict } = require('./ui');
const md = require('./md');
const cfg = require('./config');

const LEGAL_KEYS = content.LEGAL_KEYS;
const ROUTES = {
  home: ['/', '/en/'], about: ['/sobre-mi', '/en/about'], portfolio: ['/portafolio', '/en/portfolio'], services: ['/servicios', '/en/services'],
  plans: ['/planes', '/en/plans'], booking: ['/agenda', '/en/booking'], request: ['/agenda/solicitud', '/en/booking/request'], contact: ['/contacto', '/en/contact'],
  blog: ['/blog', '/en/blog'], resources: ['/recursos', '/en/resources'], faq: ['/preguntas-frecuentes', '/en/faq'], testimonials: ['/testimonios', '/en/testimonials'], mediakit: ['/media-kit', '/en/media-kit'],
};
for (const k of LEGAL_KEYS) ROUTES['legal_' + k] = ['/' + content.LEGAL[k].slug[0], '/en/' + content.LEGAL[k].slug[1]];
const href = (key, lang, slug) => { const b = ROUTES[key][lang === 'en' ? 1 : 0]; return slug ? `${b === '/' ? '' : b}/${slug}`.replace(/^\/en\/\//, '/en/') : b; };
const L = (lang) => (lang === 'en' ? 'en' : 'es');
const jsonScript = (o) => JSON.stringify(o).replace(/</g, '\\u003c').replace(/\u2028|\u2029/g, (c) => '\\u' + c.charCodeAt(0).toString(16));

// ------------------------------------------------------------ componentes
const MONO = `<svg class="mono" viewBox="0 0 64 64" aria-hidden="true" focusable="false"><circle cx="32" cy="32" r="30" fill="none" stroke="currentColor" stroke-width="1"/><text x="32" y="41" text-anchor="middle" font-family="Cormorant Garamond, serif" font-size="28" font-style="italic" fill="currentColor">GG</text></svg>`;
const STAR = `<svg class="star" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 1l1.9 8.1L22 12l-8.1 2.9L12 23l-1.9-8.1L2 12l8.1-2.9z" fill="currentColor"/></svg>`;
const ICONS = {
  instagram: '<path d="M7 3h10a4 4 0 014 4v10a4 4 0 01-4 4H7a4 4 0 01-4-4V7a4 4 0 014-4zm5 5a4 4 0 100 8 4 4 0 000-8zm5.5-1.5a1 1 0 100 2 1 1 0 000-2z"/>',
  tiktok: '<path d="M14 3v11.5a3.5 3.5 0 11-3.5-3.5M14 3c.4 2.6 2 4.2 5 4.5"/>',
  linkedin: '<path d="M4 9v11M4 4.5v.01M9 20v-6a3 3 0 016 0v6M9 9v11M15 9a5 5 0 015 5v6"/>',
  behance: '<path d="M3 6h6a3 3 0 010 6H3zM3 12h7a3 3 0 010 6H3zM14 9h7M14 15a3 3 0 006 0 3 3 0 00-6 0h6"/>',
  whatsapp: '<path d="M3 21l1.6-4.7A8.5 8.5 0 1112 20.5a8.4 8.4 0 01-4.2-1.1L3 21zm5.7-12.2c.2 2.7 3.3 5.9 6.4 6.2l1.2-1.3-2-1-1 .7c-.9-.3-2-1.4-2.3-2.3l.7-1-1-2z"/>',
  mail: '<path d="M3 6h18v12H3zM3 7l9 6 9-6"/>',
};
const icon = (n) => `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICONS[n]}</svg>`;

function mediaRow(url) {
  if (!url || typeof url !== 'string' || !url.startsWith('/media/')) return null;
  return db.prepare('SELECT * FROM media WHERE file=?').get(url.slice(7)) || null;
}
function img(url, lang, { cls = '', sizes = '100vw', alt, eager = false } = {}) {
  if (!url) return '';
  const m = mediaRow(url);
  const a = alt != null ? alt : m ? (lang === 'en' ? m.alt_en || m.alt_es : m.alt_es || m.alt_en) : '';
  let srcset = '';
  if (m) { const v = P(m.variants, []); if (v.length) srcset = ` srcset="${v.map((x) => `/media/${esc(x.file)} ${x.w}w`).join(', ')}, ${esc(url)} ${m.width || 2000}w"`; }
  const dim = m && m.width ? ` width="${m.width}" height="${m.height}"` : '';
  return `<img class="${cls}" src="${esc(url)}"${srcset} sizes="${sizes}" alt="${esc(a)}"${dim} ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">`;
}
function frame(url, lang, shape = 'arch', opts = {}) {
  return `<figure class="frame frame-${shape}">${url ? img(url, lang, { sizes: '(min-width:900px) 40vw, 90vw', ...opts }) : `<div class="frame-ph" role="img" aria-label="GENANDREINA">${MONO}<span class="ph-cap">GG</span></div>`}</figure>`;
}
function video(src, lang, title = '') {
  if (!src) return '';
  if (src.startsWith('/media/')) return `<div class="video"><video controls preload="metadata" playsinline aria-label="${esc(title)}"><source src="${esc(src)}"></video></div>`;
  let embed = '';
  let m = src.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([\w-]{6,})/);
  if (m) embed = `https://www.youtube-nocookie.com/embed/${m[1]}?autoplay=1&rel=0`;
  else if ((m = src.match(/vimeo\.com\/(?:video\/)?(\d+)/))) embed = `https://player.vimeo.com/video/${m[1]}?autoplay=1&dnt=1`;
  else if (/^https:\/\//.test(src)) embed = '';
  if (!embed) return /^https:\/\//.test(src) ? `<p><a class="btn btn-ghost" href="${esc(src)}" target="_blank" rel="noopener">${esc(title || t('play', lang))}</a></p>` : '';
  return `<div class="video video-embed"><button type="button" class="video-play" data-embed="${esc(embed)}" aria-label="${esc(t('play', lang))}: ${esc(title)}"><span class="play-ico" aria-hidden="true"></span><span>${esc(t('play', lang))}</span></button><p class="video-note">${esc(t('video_note', lang))}</p></div>`;
}
const waUrl = (site, text) => `https://wa.me/${String(site.contact.whatsapp).replace(/\D/g, '')}${text ? '?text=' + encodeURIComponent(text) : ''}`;
const btn = (h, label, cls = 'btn-primary', extra = '') => `<a class="btn ${cls}" href="${esc(h)}"${extra}>${esc(label)}</a>`;

// ------------------------------------------------------------ datos
function getProjects(preview) {
  return db.prepare(`SELECT * FROM projects ${preview ? '' : "WHERE status='published'"} ORDER BY sort ASC, id DESC`).all().map((r) => ({ ...r, data: P(r.data, {}) }));
}
function getPosts(preview) {
  const now = new Date().toISOString();
  return db.prepare(`SELECT * FROM posts WHERE ${preview ? '1=1' : "(status='published' OR (status='scheduled' AND publish_at<=?))"} ORDER BY COALESCE(publish_at,created_at) DESC`).all(...(preview ? [] : [now])).map((r) => ({ ...r, data: P(r.data, {}) }));
}

// ------------------------------------------------------------ plantilla base
function layout(ctx, { key, title, desc, body, og, ld, noindex, alt, bodyClass = '', extraScripts = '' }) {
  const { lang, site, base } = ctx;
  const seoIdx = getSetting('indexing_enabled', false);
  const robots = noindex || !seoIdx ? 'noindex,nofollow' : 'index,follow,max-image-preview:large';
  const path = alt ? alt[lang === 'en' ? 1 : 0] : href(key, lang);
  const altEs = alt ? alt[0] : href(key, 'es'), altEn = alt ? alt[1] : href(key, 'en');
  const brand = `${site.brand} — ${tr(site.brand_sub, lang)}`;
  const fullTitle = title ? (title.includes('GENANDREINA') ? title : `${title} · GENANDREINA`) : brand;
  const sections = site.sections;
  const nav = ['home', 'about', 'portfolio', 'services', 'plans', 'booking', 'contact'];
  const cur = key === 'project' ? 'portfolio' : key === 'service' ? 'services' : key === 'request' ? 'booking' : key;
  const soc = Object.entries(site.socials).filter(([, v]) => v);
  const ogimg = og || content.get('seo').og_image;
  const hasT = ctx.hasTestimonials;
  const extras = [['blog', sections.blog], ['resources', sections.resources], ['faq', true], ['testimonials', sections.testimonials && hasT], ['mediakit', sections.mediakit]].filter((x) => x[1]).map((x) => x[0]);
  const otherLang = lang === 'en' ? 'es' : 'en';
  const gsc = site.gsc_verification ? `<meta name="google-site-verification" content="${esc(site.gsc_verification)}">` : '';
  const logo = site.logo ? `<img class="logo-img" src="${esc(site.logo)}" alt="${esc(site.brand)}">` : MONO;
  return `<!doctype html>
<html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(fullTitle)}</title><meta name="description" content="${esc(desc || tr(site.tagline, lang))}">
<meta name="robots" content="${robots}"><link rel="canonical" href="${esc(base + path)}">
<link rel="alternate" hreflang="es" href="${esc(base + altEs)}"><link rel="alternate" hreflang="en" href="${esc(base + altEn)}"><link rel="alternate" hreflang="x-default" href="${esc(base + altEs)}">
<meta property="og:type" content="website"><meta property="og:site_name" content="GENANDREINA"><meta property="og:title" content="${esc(fullTitle)}"><meta property="og:description" content="${esc(desc || '')}"><meta property="og:url" content="${esc(base + path)}"><meta property="og:locale" content="${lang === 'en' ? 'en_GB' : 'es_ES'}">${ogimg ? `<meta property="og:image" content="${esc(base + ogimg)}">` : ''}<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#211C1E">${gsc}
<link rel="icon" href="${esc(site.favicon || '/favicon.svg')}"><link rel="preload" href="/fonts/cormorant-garamond-latin-500-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/css/site.css?v=${cfg.BUILD || 1}">
${ld ? `<script type="application/ld+json">${jsonScript(ld)}</script>` : ''}
</head><body class="${bodyClass}" data-lang="${lang}" data-page="${key}">
<a class="skip" href="#main">${esc(t('skip', lang))}</a>
${ctx.preview ? `<div class="preview-bar" role="status">${esc(t('draft_banner', lang))}</div>` : ''}
<header class="site-header"><div class="wrap bar">
 <a class="brand" href="${href('home', lang)}" aria-label="${esc(site.brand)}">${logo}<span class="brand-txt"><b>${esc(site.brand)}</b><small>${esc(tr(site.brand_sub, lang))}</small></span></a>
 <button class="burger" type="button" aria-expanded="false" aria-controls="nav" aria-label="${esc(t('nav.menu', lang))}"><span></span><span></span><span></span></button>
 <nav id="nav" class="nav" aria-label="${esc(t('nav.main', lang))}"><ul>${nav.map((k) => `<li><a href="${href(k, lang)}"${k === cur ? ' aria-current="page"' : ''}${k === 'booking' ? ' class="nav-cta"' : ''}>${esc(t('nav.' + k, lang))}</a></li>`).join('')}</ul>
  <a class="lang" href="${altEs === altEn ? '#' : lang === 'en' ? altEs : altEn}" hreflang="${otherLang}" lang="${otherLang}" data-setlang="${otherLang}" aria-label="${esc(t('lang', lang))}: ${esc(t('lang.switch', lang))}">${lang === 'en' ? 'ES' : 'EN'}</a></nav>
</div></header>
<main id="main" tabindex="-1">${body}</main>
<footer class="site-footer"><div class="wrap">
 <div class="foot-top"><div class="foot-brand">${MONO}<p class="serif-i">${esc(tr(site.tagline, lang))}</p>
  ${soc.length ? `<ul class="soc">${soc.map(([n, u]) => `<li><a href="${esc(u)}" rel="noopener me" target="_blank" aria-label="${esc(n)}">${icon(n)}</a></li>`).join('')}</ul>` : ''}</div>
  <div><h2 class="foot-h">${esc(t('foot.explore', lang))}</h2><ul>${extras.map((k) => `<li><a href="${href(k, lang)}">${esc(t('nav.' + k, lang))}</a></li>`).join('')}</ul></div>
  <div><h2 class="foot-h">${esc(t('foot.legal', lang))}</h2><ul>${LEGAL_KEYS.map((k) => `<li><a href="${href('legal_' + k, lang)}">${esc(t('legal.' + k, lang))}</a></li>`).join('')}<li><button type="button" class="linklike" data-cookie-open>${esc(t('cookie_settings', lang))}</button></li></ul></div>
  <div><h2 class="foot-h">${esc(t('foot.contact', lang))}</h2><ul><li><a href="${esc(waUrl(site))}" data-track="whatsapp" rel="noopener">WhatsApp ${esc(site.contact.phone_display)}</a></li><li><a href="mailto:${esc(site.contact.email)}">${esc(site.contact.email)}</a></li><li>${esc(tr(site.contact.location, lang))}</li></ul></div></div>
 <div class="foot-bot"><span>© ${new Date().getFullYear()} ${esc(site.brand)} · ${esc(t('rights', lang))}</span><a href="/admin/" rel="nofollow" class="owner-link">${esc(t('owner_access', lang))}</a></div>
</div></footer>
${site.floating_whatsapp ? `<a class="wa-float" href="${esc(waUrl(site, tr(site.whatsapp_message, lang)))}" data-track="whatsapp" target="_blank" rel="noopener" aria-label="${esc(t('wa_float', lang))}">${icon('whatsapp')}</a>` : ''}
<div id="cookie-root" data-policy="${href('legal_cookies', lang)}"></div>
<script type="application/json" id="i18n">${jsonScript(clientDict(lang))}</script>
<script src="/js/site.js?v=${cfg.BUILD || 1}" defer></script>
${extraScripts}
</body></html>`;
}

// ------------------------------------------------------------ secciones reutilizables
const sectionHead = (eyebrow, title, lead) => `<header class="sec-head">${eyebrow ? `<p class="eyebrow">${STAR}${esc(eyebrow)}</p>` : ''}<h2 class="h2">${esc(title)}</h2>${lead ? `<p class="lead">${esc(lead)}</p>` : ''}</header>`;
const serviceCards = (ctx, items) => `<div class="cards">${items.map((s, i) => `<article class="card"><span class="card-n">${String(i + 1).padStart(2, '0')}</span><h3 class="h3"><a href="${href('services', ctx.lang, s.slug)}">${esc(tr(s.title, ctx.lang))}</a></h3><p>${esc(tr(s.summary, ctx.lang))}</p><a class="more" href="${href('services', ctx.lang, s.slug)}">${esc(t('more', ctx.lang))} →</a></article>`).join('')}</div>`;
const processList = (ctx, p) => `<ol class="steps">${p.steps.map((s, i) => `<li><span class="step-n">${String(i + 1).padStart(2, '0')}</span><div><h3>${esc(tr(s.title, ctx.lang))}</h3><p>${esc(tr(s.text, ctx.lang))}</p></div></li>`).join('')}</ol>`;
const faqList = (ctx, items, n) => `<div class="faq">${items.slice(0, n || 999).map((f) => `<details><summary>${esc(tr(f.q, ctx.lang))}</summary><div class="faq-a"><p>${esc(tr(f.a, ctx.lang))}</p></div></details>`).join('')}</div>`;
function projectCard(ctx, p) {
  const d = p.data, lang = ctx.lang, cats = d.category || [];
  return `<article class="pcard" data-cats="${esc(cats.join(' '))}"><a href="${href('portfolio', lang, p.slug)}" class="pcard-media">${d.cover ? img(d.cover, lang, { sizes: '(min-width:900px) 33vw, 90vw' }) : `<div class="frame-ph">${MONO}</div>`}</a>
  <div class="pcard-body">${p.sample ? `<span class="tag">${esc(t('sample', lang))}</span>` : ''}${p.status !== 'published' ? `<span class="tag tag-draft">${esc(p.status)}</span>` : ''}<h3 class="h3"><a href="${href('portfolio', lang, p.slug)}">${esc(tr(d.title, lang))}</a></h3><p>${esc(tr(d.summary, lang))}</p></div></article>`;
}
const finalCta = (ctx, h) => `<section class="section cta-band"><div class="wrap narrow center">${STAR}<h2 class="h2">${esc(tr(h.final_title, ctx.lang))}</h2><p class="lead">${esc(tr(h.final_text, ctx.lang))}</p><p class="btn-row">${btn(href('booking', ctx.lang), t('book_free', ctx.lang), 'btn-primary')}${btn(waUrl(ctx.site, tr(ctx.site.whatsapp_message, ctx.lang)), t('wa_btn', ctx.lang), 'btn-ghost-light', ' data-track="whatsapp" target="_blank" rel="noopener"')}</p></div></section>`;
function pageHero(eyebrow, title, lead) { return `<section class="page-hero"><div class="wrap narrow">${eyebrow ? `<p class="eyebrow">${STAR}${esc(eyebrow)}</p>` : ''}<h1 class="display">${esc(title)}</h1>${lead ? `<p class="lead">${esc(lead)}</p>` : ''}</div></section>`; }

// ------------------------------------------------------------ páginas
const pages = {};
const seoFor = (ctx, k) => { const s = content.get('seo', ctx.cOpts).pages[k] || {}; return { title: tr(s.title, ctx.lang), desc: tr(s.desc, ctx.lang) }; };

pages.home = (ctx) => {
  const { lang, site } = ctx, h = content.get('home', ctx.cOpts), sv = content.get('services', ctx.cOpts), pr = content.get('process', ctx.cOpts), fq = content.get('faq', ctx.cOpts), ts = content.get('testimonials', ctx.cOpts);
  const featured = h.show_featured_projects ? getProjects(ctx.preview).filter((p) => p.featured && (ctx.preview || p.status === 'published')).slice(0, 3) : [];
  const tsl = ts.items.filter((x) => x.visible !== false);
  const services = sv.items.filter((s) => s.visible !== false).slice(0, 4);
  const body = `
<section class="hero"><div class="wrap hero-grid">
 <div class="hero-copy"><p class="eyebrow">${STAR}${esc(tr(h.eyebrow, lang))}</p><h1 class="display">${esc(tr(h.title, lang))}</h1><p class="lead">${esc(tr(h.lead, lang))}</p>
 <p class="btn-row">${btn(href('booking', lang), tr(h.cta_primary, lang))}${btn(href('services', lang), tr(h.cta_secondary, lang), 'btn-ghost')}</p>
 <p class="micro">${esc(t('free_30', lang))} · ${esc(t('bk.tz', lang))}</p></div>
 <div class="hero-art">${frame(h.hero_image || site.owner_photo, lang, 'arch', { eager: true })}<span class="deco deco-star">${STAR}</span><span class="deco deco-line"></span><p class="hero-quote serif-i">“${esc(tr(site.tagline, lang))}”</p></div>
</div></section>
<section class="section"><div class="wrap">${sectionHead('', tr(h.values_title, lang))}<div class="values">${h.values.map((v, i) => `<div class="value"><span class="value-n serif-i">${i + 1}</span><h3 class="h3">${esc(tr(v.title, lang))}</h3><p>${esc(tr(v.text, lang))}</p></div>`).join('')}</div></div></section>
${h.video ? `<section class="section section-dark"><div class="wrap narrow">${sectionHead('', tr(h.video_title, lang))}${video(h.video, lang, tr(h.video_title, lang))}</div></section>` : ''}
<section class="section"><div class="wrap">${sectionHead(t('nav.services', lang), t('home.services', lang), tr(sv.intro, lang))}${serviceCards(ctx, services)}<p class="center mt">${btn(href('services', lang), t('see_all', lang), 'btn-ghost')}</p></div></section>
${featured.length ? `<section class="section section-paper"><div class="wrap">${sectionHead(t('nav.portfolio', lang), t('home.projects', lang))}<div class="pgrid">${featured.map((p) => projectCard(ctx, p)).join('')}</div><p class="center mt">${btn(href('portfolio', lang), t('see_all', lang), 'btn-ghost')}</p></div></section>` : ''}
${h.show_process ? `<section class="section section-paper"><div class="wrap">${sectionHead(t('home.process', lang), tr(pr.title, lang), tr(pr.intro, lang))}${processList(ctx, pr)}</div></section>` : ''}
${site.sections.testimonials && tsl.length ? `<section class="section"><div class="wrap">${sectionHead(t('home.testimonials', lang), tr(ts.title, lang))}${testimonialGrid(ctx, tsl.slice(0, 3))}</div></section>` : ''}
${h.show_faq ? `<section class="section"><div class="wrap narrow">${sectionHead('', t('home.faq', lang))}${faqList(ctx, fq.items, 5)}<p class="center mt">${btn(href('faq', lang), t('see_all', lang), 'btn-ghost')}</p></div></section>` : ''}
${socialStrip(ctx)}${finalCta(ctx, h)}`;
  const s = seoFor(ctx, 'home');
  const ld = [{ '@context': 'https://schema.org', '@type': 'ProfessionalService', name: 'GENANDREINA — Creative & Social Media Studio', url: ctx.base + '/', description: s.desc, email: site.contact.email, telephone: '+' + site.contact.whatsapp, areaServed: ['Tenerife', 'España', 'Worldwide'], address: { '@type': 'PostalAddress', addressRegion: 'Santa Cruz de Tenerife', addressCountry: 'ES' }, founder: { '@type': 'Person', name: 'Génesis González' }, sameAs: Object.values(site.socials).filter(Boolean) }];
  return layout(ctx, { key: 'home', ...s, body, ld });
};
function socialStrip(ctx) {
  const soc = Object.entries(ctx.site.socials).filter(([, v]) => v); if (!soc.length) return '';
  return `<section class="section slim"><div class="wrap center"><p class="eyebrow">${STAR}${esc(t('home.follow', ctx.lang))}</p><ul class="soc soc-lg">${soc.map(([n, u]) => `<li><a href="${esc(u)}" target="_blank" rel="noopener me" aria-label="${esc(n)}">${icon(n)}<span>${esc(n)}</span></a></li>`).join('')}</ul></div></section>`;
}
function testimonialGrid(ctx, items) {
  return `<div class="tgrid">${items.map((x) => `<figure class="tcard"><blockquote>“${esc(tr(x.text, ctx.lang))}”</blockquote><figcaption>${x.photo ? img(x.photo, ctx.lang, { cls: 'tavatar', sizes: '56px', alt: x.name }) : ''}<span><b>${esc(x.name)}</b>${x.company ? ', ' + esc(x.company) : ''}${tr(x.service, ctx.lang) ? `<br><small>${esc(tr(x.service, ctx.lang))}</small>` : ''}</span></figcaption></figure>`).join('')}</div>`;
}

pages.about = (ctx) => {
  const { lang, site } = ctx, a = content.get('about', ctx.cOpts);
  const list = (title, items, fn) => (items && items.length ? `<section class="about-block"><h2 class="h3">${esc(title)}</h2>${fn(items)}</section>` : '');
  const tl = (items) => `<ul class="timeline">${items.map((i) => `<li><span class="tl-year">${esc(i.year || '')}</span><div><b>${esc(tr(i.title, lang))}</b>${tr(i.place, lang) ? ` · ${esc(tr(i.place, lang))}` : ''}${tr(i.text, lang) ? `<p>${esc(tr(i.text, lang))}</p>` : ''}</div></li>`).join('')}</ul>`;
  const chips = (items) => `<ul class="chips">${items.map((i) => `<li>${esc(tr(i.text || i.name, lang))}</li>`).join('')}</ul>`;
  const body = `<section class="page-hero"><div class="wrap about-grid"><div>${`<p class="eyebrow">${STAR}${esc(t('nav.about', lang))}</p>`}<h1 class="display">${esc(tr(a.title, lang))}</h1><p class="lead serif-i">${esc(tr(a.subtitle, lang))}</p><div class="prose">${md.render(tr(a.bio, lang))}</div>
  <p class="btn-row">${btn(href('booking', lang), t('book_free', lang))}${btn(href('contact', lang), t('nav.contact', lang), 'btn-ghost')}</p></div>${frame(a.photo || site.owner_photo, lang, 'oval')}</div></section>
  <section class="section"><div class="wrap about-cols">
  ${list(t('about.education', lang), a.education, tl)}${list(t('about.career', lang), a.career, tl)}${list(t('about.experience', lang), a.experience, tl)}
  ${list(t('about.skills', lang), a.skills, chips)}${list(t('about.specialties', lang), a.specialties, chips)}${list(t('about.tools', lang), a.tools, chips)}</div></section>
  ${a.values.length ? `<section class="section section-paper"><div class="wrap">${sectionHead('', t('about.values', lang))}<div class="values">${a.values.map((v, i) => `<div class="value"><span class="value-n serif-i">${i + 1}</span><h3 class="h3">${esc(tr(v.title, lang))}</h3><p>${esc(tr(v.text, lang))}</p></div>`).join('')}</div></div></section>` : ''}
  ${tr(a.philosophy, lang) ? `<section class="section"><div class="wrap narrow center">${STAR}<h2 class="h3">${esc(t('about.philosophy', lang))}</h2><p class="quote serif-i">${esc(tr(a.philosophy, lang))}</p></div></section>` : ''}
  ${a.video ? `<section class="section section-dark"><div class="wrap narrow">${video(a.video, lang, tr(a.title, lang))}</div></section>` : ''}
  ${socialStrip(ctx)}`;
  const s = seoFor(ctx, 'about');
  const ld = { '@context': 'https://schema.org', '@type': 'Person', name: 'Génesis González', jobTitle: lang === 'en' ? 'Journalist and digital strategist' : 'Periodista y estratega digital', url: ctx.base + href('about', lang), sameAs: Object.values(site.socials).filter(Boolean), workLocation: 'Tenerife' };
  return layout(ctx, { key: 'about', ...s, body, ld });
};

pages.portfolio = (ctx) => {
  const { lang, site } = ctx; const ps = getProjects(ctx.preview);
  const used = new Set(ps.flatMap((p) => p.data.category || []));
  const cats = site.categories.filter((c) => used.has(c.id));
  const body = `${pageHero(t('nav.portfolio', lang), t('nav.portfolio', lang))}<section class="section slim"><div class="wrap">
  ${ps.length ? `${cats.length ? `<div class="filters" role="group" aria-label="${esc(t('nav.portfolio', lang))}"><button type="button" class="chip is-on" data-filter="*" aria-pressed="true">${esc(t('port.all', lang))}</button>${cats.map((c) => `<button type="button" class="chip" data-filter="${esc(c.id)}" aria-pressed="false">${esc(tr(c.name, lang))}</button>`).join('')}</div>` : ''}<div class="pgrid" id="pgrid">${ps.map((p) => projectCard(ctx, p)).join('')}</div>` : `<div class="empty"><p class="lead">${esc(t('port.empty', lang))}</p><p>${btn(href('booking', lang), t('book_free', lang))}</p></div>`}
  </div></section>`;
  return layout(ctx, { key: 'portfolio', ...seoFor(ctx, 'portfolio'), body });
};
pages.project = (ctx, slug) => {
  const { lang, site } = ctx; const p = getProjects(ctx.preview).find((x) => x.slug === slug); if (!p) return null;
  const d = p.data; const catNames = (d.category || []).map((id) => site.categories.find((c) => c.id === id)).filter(Boolean).map((c) => tr(c.name, lang));
  const blk = (title, val) => (tr(val, lang) ? `<section class="proj-block"><h2 class="h3">${esc(title)}</h2><div class="prose">${md.render(tr(val, lang))}</div></section>` : '');
  const body = `<section class="page-hero"><div class="wrap narrow"><p class="eyebrow">${STAR}${esc(catNames.join(' · '))}</p><h1 class="display">${esc(tr(d.title, lang))}</h1><p class="lead">${esc(tr(d.summary, lang))}</p>${p.sample ? `<p class="notice">${esc(t('proj.sample_note', lang))}</p>` : ''}</div></section>
  <section class="section slim"><div class="wrap">${d.cover ? `<div class="proj-cover">${img(d.cover, lang, { sizes: '(min-width:1100px) 1100px, 100vw', eager: true })}</div>` : ''}
  <div class="proj-cols"><div>${blk('', d.description)}${blk(t('proj.goals', lang), d.goals)}${blk(t('proj.process', lang), d.process)}${blk(t('proj.results', lang), d.results)}</div>
  <aside class="proj-side">${d.client ? `<p><b>${esc(d.client)}</b>${d.year ? ' · ' + esc(d.year) : ''}</p>` : ''}${(d.tools || []).length ? `<h2 class="h4">${esc(t('proj.tools', lang))}</h2><ul class="chips">${d.tools.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
  ${(d.links || []).filter((l) => l.url).length || d.behance || d.original_url ? `<h2 class="h4">${esc(t('proj.links', lang))}</h2><ul class="links">${d.behance ? `<li><a href="${esc(d.behance)}" target="_blank" rel="noopener">Behance</a></li>` : ''}${d.original_url ? `<li><a href="${esc(d.original_url)}" target="_blank" rel="noopener">${esc(t('proj.view_original', lang))}</a></li>` : ''}${(d.links || []).filter((l) => l.url).map((l) => `<li><a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.label || l.url)}</a></li>`).join('')}</ul>` : ''}</aside></div>
  ${d.video ? `<div class="proj-video">${video(d.video, lang, tr(d.title, lang))}</div>` : ''}
  ${(d.gallery || []).length ? `<h2 class="h3 mt">${esc(t('proj.gallery', lang))}</h2><div class="gallery">${d.gallery.map((g) => `<figure>${img(g.src, lang, { sizes: '(min-width:900px) 33vw, 90vw', alt: tr(g.caption, lang) })}${tr(g.caption, lang) ? `<figcaption>${esc(tr(g.caption, lang))}</figcaption>` : ''}</figure>`).join('')}</div>` : ''}
  <p class="mt"><a class="more" href="${href('portfolio', lang)}">← ${esc(t('proj.back', lang))}</a></p></div></section>${finalCta(ctx, content.get('home', ctx.cOpts))}`;
  return layout(ctx, { key: 'project', title: tr(d.title, lang), desc: tr(d.summary, lang), body, og: typeof d.cover === 'string' ? d.cover : '', alt: [href('portfolio', 'es', slug), href('portfolio', 'en', slug)], noindex: p.status !== 'published' });
};

pages.services = (ctx) => {
  const { lang } = ctx; const sv = content.get('services', ctx.cOpts);
  const body = `${pageHero(t('nav.services', lang), t('nav.services', lang), tr(sv.intro, lang))}<section class="section slim"><div class="wrap">${serviceCards(ctx, sv.items.filter((s) => s.visible !== false))}</div></section>${finalCta(ctx, content.get('home', ctx.cOpts))}`;
  return layout(ctx, { key: 'services', ...seoFor(ctx, 'services'), body });
};
pages.service = (ctx, slug) => {
  const { lang } = ctx; const s = content.get('services', ctx.cOpts).items.find((x) => x.slug === slug && x.visible !== false); if (!s) return null;
  const body = `<section class="page-hero"><div class="wrap narrow"><p class="eyebrow">${STAR}${esc(t('nav.services', lang))}</p><h1 class="display">${esc(tr(s.title, lang))}</h1><p class="lead">${esc(tr(s.summary, lang))}</p>
  <p class="btn-row">${btn(href('booking', lang) + '?service=' + encodeURIComponent(s.slug), t('book_free', lang))}${btn(href('contact', lang) + '?service=' + encodeURIComponent(s.slug), t('req_info', lang), 'btn-ghost')}</p></div></section>
  <section class="section slim"><div class="wrap svc-cols"><div class="svc-incl"><h2 class="h3">${esc(t('includes', lang))}</h2><ul class="ticks">${s.includes.map((i) => `<li>${esc(tr(i.text, lang))}</li>`).join('')}</ul></div>
  <div class="svc-text"><h2 class="h3">${esc(t('audience', lang))}</h2><p>${esc(tr(s.audience, lang))}</p><h2 class="h3">${esc(t('how', lang))}</h2><p>${esc(tr(s.how, lang))}</p><h2 class="h3">${esc(t('solves', lang))}</h2><p>${esc(tr(s.solves, lang))}</p></div></div></section>${finalCta(ctx, content.get('home', ctx.cOpts))}`;
  const ld = { '@context': 'https://schema.org', '@type': 'Service', name: tr(s.title, lang), description: tr(s.summary, lang), provider: { '@type': 'ProfessionalService', name: 'GENANDREINA' }, areaServed: ['Tenerife', 'España'] };
  return layout(ctx, { key: 'service', title: tr(s.title, lang), desc: tr(s.summary, lang), body, ld, alt: [href('services', 'es', slug), href('services', 'en', slug)] });
};

pages.plans = (ctx) => {
  const { lang } = ctx; const pl = content.get('plans', ctx.cOpts); const plans = pl.plans.filter((p) => p.visible !== false);
  const rows = []; const seen = new Set();
  for (const p of plans) for (const f of p.features) { const k = f.label.es; if (!seen.has(k)) { seen.add(k); rows.push(f.label); } }
  const val = (p, l) => { const f = p.features.find((x) => x.label.es === l.es); const v = f ? tr(f.value, lang) : '—'; return v === '✓' ? `<span class="yes" aria-label="${lang === 'en' ? 'included' : 'incluido'}">✓</span>` : v === '—' || v === '' ? `<span class="no" aria-label="${lang === 'en' ? 'not included' : 'no incluido'}">—</span>` : esc(v); };
  const price = (p) => (p.show_price && p.price ? `<p class="price">${esc(p.price)}</p>` : `<p class="price price-na">${esc(t('plans.price_agree', lang))}</p>`);
  const body = `${pageHero(t('nav.plans', lang), t('nav.plans', lang), tr(pl.intro, lang))}
  <section class="section slim"><div class="wrap"><div class="plans">${plans.map((p) => `<article class="plan${p.highlight ? ' plan-hi' : ''}">${p.highlight ? `<span class="badge">${esc(t('plans.popular', lang))}</span>` : ''}<h2 class="h2">${esc(tr(p.name, lang))}</h2><p class="plan-tag">${esc(tr(p.tagline, lang))}</p>${price(p)}${tr(p.promo, lang) ? `<p class="promo"><b>${esc(t('plans.promo', lang))}:</b> ${esc(tr(p.promo, lang))}</p>` : ''}
   <ul class="ticks">${p.features.filter((f) => !['—', ''].includes(tr(f.value, lang))).map((f) => `<li>${tr(f.value, lang) === '✓' ? esc(tr(f.label, lang)) : `${esc(tr(f.label, lang))}: <b>${esc(tr(f.value, lang))}</b>`}</li>`).join('')}</ul>
   <p>${btn(href('booking', lang) + '?plan=' + encodeURIComponent(p.id), tr(pl.cta_text, lang) || t('req_info', lang), p.highlight ? 'btn-primary' : 'btn-ghost')}</p></article>`).join('')}</div>
  <h2 class="h2 mt">${esc(t('plans.compare', lang))}</h2><div class="tablewrap" tabindex="0" role="region" aria-label="${esc(t('plans.compare', lang))}"><table class="compare"><thead><tr><th scope="col">${esc(t('plans.concept', lang))}</th>${plans.map((p) => `<th scope="col"${p.highlight ? ' class="hi"' : ''}>${esc(tr(p.name, lang))}</th>`).join('')}</tr></thead>
  <tbody>${rows.map((l) => `<tr><th scope="row">${esc(tr(l, lang))}</th>${plans.map((p) => `<td${p.highlight ? ' class="hi"' : ''}>${val(p, l)}</td>`).join('')}</tr>`).join('')}${plans.some((p) => p.show_price && p.price) ? `<tr><th scope="row">${lang === 'en' ? 'Price' : 'Precio'}</th>${plans.map((p) => `<td>${p.show_price && p.price ? esc(p.price) : '—'}</td>`).join('')}</tr>` : ''}</tbody></table></div>
  <aside class="notice mt"><b>${esc(tr(pl.note_title, lang))}.</b> ${esc(tr(pl.note, lang))}</aside>
  ${pl.addons.length ? `<h2 class="h2 mt">${esc(tr(pl.addons_title, lang))}</h2><div class="cards">${pl.addons.map((a) => `<article class="card"><h3 class="h3">${esc(tr(a.title, lang))}</h3><p>${esc(tr(a.text, lang))}</p>${a.show_price && a.price ? `<p class="price-s">${esc(a.price)}</p>` : ''}</article>`).join('')}</div>` : ''}
  </div></section>${finalCta(ctx, content.get('home', ctx.cOpts))}`;
  const ld = { '@context': 'https://schema.org', '@type': 'ItemList', itemListElement: plans.map((p, i) => ({ '@type': 'ListItem', position: i + 1, name: tr(p.name, lang), description: tr(p.tagline, lang) })) };
  return layout(ctx, { key: 'plans', ...seoFor(ctx, 'plans'), body, ld });
};

pages.contact = (ctx) => {
  const { lang, site } = ctx; const c = site.contact; const soc = Object.entries(site.socials).filter(([, v]) => v);
  const tk = process.env.TURNSTILE_SITE_KEY || '';
  const body = `${pageHero(t('nav.contact', lang), t('contact.title', lang), t('contact.lead', lang))}<section class="section slim"><div class="wrap two-col">
  <form id="contact-form" class="form" novalidate data-endpoint="/api/public/contact"><h2 class="h3">${esc(t('contact.form', lang))}</h2>
   <div class="field"><label for="c-name">${esc(t('name', lang))} *</label><input id="c-name" name="name" autocomplete="name" required maxlength="120"><p class="err" hidden></p></div>
   <div class="field"><label for="c-email">${esc(t('email', lang))} *</label><input id="c-email" name="email" type="email" autocomplete="email" required maxlength="200"><p class="err" hidden></p></div>
   <div class="field"><label for="c-phone">${esc(t('phone', lang))} (${esc(t('optional', lang))})</label><input id="c-phone" name="phone" type="tel" autocomplete="tel" maxlength="40"></div>
   <div class="field"><label for="c-subject">${esc(t('subject', lang))}</label><input id="c-subject" name="subject" maxlength="160"></div>
   <div class="field"><label for="c-msg">${esc(t('message', lang))} *</label><textarea id="c-msg" name="message" rows="6" required maxlength="4000"></textarea><p class="err" hidden></p></div>
   <div class="field hp" aria-hidden="true"><label>Web <input name="company_website" tabindex="-1" autocomplete="off"></label></div><input type="hidden" name="ts" value="${Date.now()}">
   <div class="field check"><label><input type="checkbox" name="consent" required> <span>${t('accept_privacy', lang, { p: href('legal_privacidad', lang) })} *</span></label><p class="err" hidden></p></div>
   ${tk ? `<div class="cf-turnstile" data-sitekey="${esc(tk)}"></div>` : ''}
   <button class="btn btn-primary" type="submit">${esc(t('send', lang))}</button><p class="form-status" role="status" aria-live="polite"></p></form>
  <aside class="contact-side"><h2 class="h3">${esc(t('contact.direct', lang))}</h2><ul class="clist"><li>${icon('whatsapp')}<a href="${esc(waUrl(site, tr(site.whatsapp_message, lang)))}" data-track="whatsapp" target="_blank" rel="noopener">WhatsApp · ${esc(c.phone_display)}</a></li><li>${icon('mail')}<a href="mailto:${esc(c.email)}">${esc(c.email)}</a></li>
   ${soc.map(([n, u]) => `<li>${icon(n)}<a href="${esc(u)}" target="_blank" rel="noopener me">${esc(n)}</a></li>`).join('')}</ul>
   <h2 class="h3 mt">${esc(t('contact.hours', lang))}</h2><p>${esc(tr(c.hours, lang))}</p><p>${esc(tr(c.location, lang))}</p><p class="mt">${btn(href('booking', lang), t('book_free', lang))}</p></aside></div></section>`;
  return layout(ctx, { key: 'contact', ...seoFor(ctx, 'contact'), body, extraScripts: `<script src="/js/forms.js" defer></script>${tk ? '<script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script>' : ''}` });
};

pages.booking = (ctx) => {
  const { lang, site } = ctx; const bk = require('./availability').mergeBooking(getSetting('booking', {}));
  const sv = content.get('services', ctx.cOpts).items.filter((s) => s.visible !== false).map((s) => ({ id: s.slug, name: tr(s.title, lang) }));
  const pl = content.get('plans', ctx.cOpts).plans.filter((p) => p.visible !== false).map((p) => ({ id: p.id, name: tr(p.name, lang) }));
  const cfgj = { lang, zones: bk.zones, services: sv, plans: pl, duration: bk.duration, urls: { privacy: href('legal_privacidad', lang), terms: href('legal_terminos', lang), booking_terms: href('legal_reservas', lang), request: href('request', lang), contact: href('contact', lang) }, turnstile: process.env.TURNSTILE_SITE_KEY || '', wa: String(site.contact.whatsapp) };
  const body = `${pageHero(t('nav.booking', lang), t('bk.title', lang), t('bk.lead', lang))}<section class="section slim"><div class="wrap narrow-wide"><noscript><p class="notice">${lang === 'en' ? 'JavaScript is required to book. You can write to me on WhatsApp instead.' : 'Se necesita JavaScript para reservar. Puedes escribirme por WhatsApp.'}</p></noscript><div id="booking-app" aria-live="polite"></div></div></section>`;
  return layout(ctx, { key: 'booking', ...seoFor(ctx, 'booking'), body, extraScripts: `<script type="application/json" id="bk-config">${jsonScript(cfgj)}</script><script src="/js/countries.js" defer></script><script src="/js/booking.js" defer></script>${cfgj.turnstile ? '<script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script>' : ''}` });
};
pages.request = (ctx) => {
  const { lang } = ctx;
  const body = `${pageHero(t('nav.booking', lang), t('bk.ok_title', lang))}<section class="section slim"><div class="wrap narrow"><div id="request-view" data-endpoint="/api/public/appointments/"><p>${esc(t('bk.loading', lang))}</p></div></div></section>`;
  return layout(ctx, { key: 'request', title: t('bk.ok_title', lang), body, noindex: true, extraScripts: '<script src="/js/booking.js" defer></script>' });
};

pages.faq = (ctx) => {
  const { lang } = ctx; const f = content.get('faq', ctx.cOpts);
  const groups = [...new Set(f.items.map((i) => i.group || ''))];
  const body = `${pageHero(t('nav.faq', lang), tr(f.title, lang))}<section class="section slim"><div class="wrap narrow">${groups.map((g) => `${g ? `<h2 class="h3 mt">${esc(g)}</h2>` : ''}${faqList(ctx, f.items.filter((i) => (i.group || '') === g))}`).join('')}<p class="center mt">${btn(href('contact', lang), t('nav.contact', lang), 'btn-ghost')}</p></div></section>`;
  const ld = { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: f.items.map((i) => ({ '@type': 'Question', name: tr(i.q, lang), acceptedAnswer: { '@type': 'Answer', text: tr(i.a, lang) } })) };
  return layout(ctx, { key: 'faq', ...seoFor(ctx, 'faq'), body, ld });
};
pages.testimonials = (ctx) => {
  const { lang } = ctx; const ts = content.get('testimonials', ctx.cOpts); const items = ts.items.filter((x) => x.visible !== false);
  if (!ctx.site.sections.testimonials || !items.length) return null;
  const body = `${pageHero(t('nav.testimonials', lang), tr(ts.title, lang), tr(ts.intro, lang))}<section class="section slim"><div class="wrap">${testimonialGrid(ctx, items)}</div></section>`;
  return layout(ctx, { key: 'testimonials', ...seoFor(ctx, 'testimonials'), body });
};
pages.resources = (ctx) => {
  const { lang } = ctx; const r = content.get('resources', ctx.cOpts); const items = r.items.filter((x) => x.visible !== false && x.file);
  if (!ctx.site.sections.resources) return null;
  const body = `${pageHero(t('nav.resources', lang), tr(r.title, lang), tr(r.intro, lang))}<section class="section slim"><div class="wrap">${items.length ? `<div class="cards">${items.map((i) => `<article class="card">${i.cover ? img(i.cover, lang, { cls: 'card-img', sizes: '400px' }) : ''}<h3 class="h3">${esc(tr(i.title, lang))}</h3><p>${esc(tr(i.text, lang))}</p><a class="btn btn-ghost" href="${esc(i.file)}" download data-track="download">${esc(t('download', lang))}</a></article>`).join('')}</div>` : `<div class="empty"><p class="lead">${esc(t('res.empty', lang))}</p></div>`}</div></section>`;
  return layout(ctx, { key: 'resources', ...seoFor(ctx, 'resources'), body });
};
pages.mediakit = (ctx) => {
  const { lang, site } = ctx; const m = content.get('mediakit', ctx.cOpts);
  if (!site.sections.mediakit) return null;
  const body = `${pageHero(t('nav.mediakit', lang), tr(m.title, lang), tr(m.intro, lang))}<section class="section slim"><div class="wrap two-col"><div class="prose">${md.render(tr(m.about, lang))}${m.offer.length ? `<h2 class="h3">${esc(t('mk.offer', lang))}</h2><ul class="ticks">${m.offer.map((o) => `<li>${esc(tr(o.text, lang))}</li>`).join('')}</ul>` : ''}</div>
  <aside class="contact-side">${m.facts.length ? `<dl class="facts">${m.facts.map((f) => `<dt>${esc(tr(f.label, lang))}</dt><dd>${esc(tr(f.value, lang))}</dd>`).join('')}</dl>` : ''}${m.file ? `<p><a class="btn btn-primary" href="${esc(m.file)}" download data-track="download">${esc(tr(m.file_label, lang))}</a></p>` : `<p class="muted">${esc(t('mk.empty', lang))}</p>`}<p><a href="mailto:${esc(site.contact.email)}">${esc(site.contact.email)}</a></p></aside></div></section>`;
  return layout(ctx, { key: 'mediakit', ...seoFor(ctx, 'mediakit'), body });
};
pages.blog = (ctx) => {
  const { lang } = ctx; if (!ctx.site.sections.blog) return null; const ps = getPosts(ctx.preview);
  const body = `${pageHero(t('nav.blog', lang), t('nav.blog', lang))}<section class="section slim"><div class="wrap">${ps.length ? `<div class="pgrid">${ps.map((p) => `<article class="pcard"><a class="pcard-media" href="${href('blog', lang, p.slug)}">${p.data.cover ? img(p.data.cover, lang, { sizes: '(min-width:900px) 33vw, 90vw' }) : `<div class="frame-ph">${MONO}</div>`}</a><div class="pcard-body">${p.status !== 'published' ? `<span class="tag tag-draft">${esc(p.status)}</span>` : ''}<p class="micro">${esc(tr(p.data.category, lang))}</p><h2 class="h3"><a href="${href('blog', lang, p.slug)}">${esc(tr(p.data.title, lang))}</a></h2><p>${esc(tr(p.data.excerpt, lang))}</p></div></article>`).join('')}</div>` : `<div class="empty"><p class="lead">${esc(t('blog.empty', lang))}</p></div>`}</div></section>`;
  return layout(ctx, { key: 'blog', ...seoFor(ctx, 'blog'), body });
};
pages.post = (ctx, slug) => {
  const { lang } = ctx; const p = getPosts(ctx.preview).find((x) => x.slug === slug); if (!p) return null; const d = p.data;
  const title = tr(d.seo?.title, lang) || tr(d.title, lang), desc = tr(d.seo?.desc, lang) || tr(d.excerpt, lang);
  const body = `<article><section class="page-hero"><div class="wrap narrow"><p class="eyebrow">${STAR}${esc(tr(d.category, lang))}</p><h1 class="display">${esc(tr(d.title, lang))}</h1><p class="lead">${esc(tr(d.excerpt, lang))}</p><p class="micro">${esc((p.publish_at || p.created_at || '').slice(0, 10))}</p></div></section>
  <section class="section slim"><div class="wrap narrow">${d.cover ? `<div class="proj-cover">${img(d.cover, lang, { sizes: '(min-width:900px) 800px, 100vw', eager: true })}</div>` : ''}${d.video ? video(d.video, lang, tr(d.title, lang)) : ''}<div class="prose">${md.render(tr(d.body, lang))}</div>
  ${(d.tags || []).length ? `<ul class="chips mt">${d.tags.map((x) => `<li>#${esc(x)}</li>`).join('')}</ul>` : ''}<p class="mt"><a class="more" href="${href('blog', lang)}">← ${esc(t('blog.back', lang))}</a></p></div></section></article>${finalCta(ctx, content.get('home', ctx.cOpts))}`;
  const ld = { '@context': 'https://schema.org', '@type': 'BlogPosting', headline: tr(d.title, lang), description: desc, datePublished: (p.publish_at || p.created_at || '').slice(0, 10), author: { '@type': 'Person', name: 'Génesis González' }, image: d.cover ? ctx.base + d.cover : undefined };
  return layout(ctx, { key: 'post', title, desc, body, ld, og: d.cover, alt: [href('blog', 'es', slug), href('blog', 'en', slug)], noindex: p.status !== 'published' });
};

// textos legales con datos rellenados
function legalVars(site, base) {
  const l = site.legal || {};
  return { owner_name: l.owner_name, nif: l.nif, address: l.address, registry: l.registry, phone: l.phone || site.contact.phone_display, email: site.contact.email, site_url: base };
}
function fillLegal(text, site, base, lang) {
  const vars = legalVars(site, base); const pend = `⁣[${t('legal_pending', lang)}]⁣`;
  return String(text).replace(/\{\{(\w+)\}\}/g, (m, k) => (vars[k] ? vars[k] : pend));
}
for (const k of LEGAL_KEYS) {
  pages['legal_' + k] = (ctx) => {
    const { lang, site } = ctx; const d = content.get('legal_' + k, ctx.cOpts);
    let html = md.render(fillLegal(tr(d.body, lang), site, ctx.base, lang));
    html = html.replace(/⁣\[([^\]]+)\]⁣/g, '<mark class="pending">[$1]</mark>');
    const body = `${pageHero(t('foot.legal', lang), tr(d.title, lang))}<section class="section slim"><div class="wrap narrow">${d.reviewed ? '' : `<p class="notice notice-warn">${esc(t('legal_notice', lang))}</p>`}<div class="prose legal">${html}</div></div></section>`;
    return layout(ctx, { key: 'legal_' + k, title: tr(d.title, lang), desc: '', body });
  };
}
pages.notfound = (ctx) => layout(ctx, { key: 'home', title: t('notfound.t', ctx.lang), body: `${pageHero('404', t('notfound.t', ctx.lang), t('notfound.p', ctx.lang))}<section class="section slim"><div class="wrap narrow center"><p>${btn(href('home', ctx.lang), t('nav.home', ctx.lang))}</p></div></section>`, noindex: true, alt: [href('home', 'es'), href('home', 'en')] });

function makeCtx(req, lang, preview) {
  const cOpts = { draft: !!preview };
  const site = content.get('site', cOpts);
  const ts = content.get('testimonials', cOpts);
  return { lang: L(lang), preview: !!preview, cOpts, site, base: cfg.BASE_URL, hasTestimonials: ts.items.some((x) => x.visible !== false) };
}

module.exports = { pages, ROUTES, href, makeCtx, waUrl, getProjects, getPosts, jsonScript, fillLegal };
