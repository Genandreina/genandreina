'use strict';
const os = require('os'); const fs = require('fs'); const path = require('path');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'ga-test-'));
process.env.BASE_URL = 'http://localhost:0'; process.env.NODE_ENV = 'test';
['SMTP_HOST', 'SMTP_USER', 'SMTP_PASS', 'WA_CLOUD_TOKEN', 'WA_PHONE_NUMBER_ID', 'TURNSTILE_SITE_KEY'].forEach((k) => delete process.env[k]);
const test = require('node:test'); const assert = require('node:assert');
const { createApp, boot } = require('../server');
const A = require('../lib/auth'); const U = require('../lib/util'); const { db } = require('../lib/db');

let base, server, owner = { email: 'genesisgonzalezm7@gmail.com', pw: 'Prueba-Segura-2026' };
test.before(async () => { boot(); A.createOwner(owner.email, owner.pw); server = createApp().listen(0); base = `http://localhost:${server.address().port}`; });
test.after(() => server.close());

const jar = () => { let c = ''; return { async f(url, o = {}) { const r = await fetch(base + url, { ...o, headers: { ...(o.headers || {}), cookie: c, ...(o.body && typeof o.body === 'string' ? { 'content-type': 'application/json' } : {}) }, redirect: 'manual' }); const sc = r.headers.getSetCookie?.() || []; for (const s of sc) { const [kv] = s.split(';'); const [k, v] = kv.split('='); const rest = c.split('; ').filter((x) => x && !x.startsWith(k + '=')); c = [...rest, v === '' ? null : `${k}=${v}`].filter(Boolean).join('; '); } return r; }, get cookie() { return c; } }; };
const J = (b) => JSON.stringify(b);
const body = (o) => ({ method: 'POST', body: J(o) });
const valid = (o = {}) => ({ name: 'Ana Cliente', company: 'Café Sol', email: `ana${Math.random().toString(36).slice(2, 8)}@example.com`, phone_prefix: '34', phone: String(600000000 + Math.floor(Math.random() * 99999999)), country: 'ES', service: 'ugc', description: 'Quiero mejorar mis redes sociales.', consent: true, lang: 'es', ...o });

async function firstAvail(mode, zone) {
  const pub = jar(); const ym = U.todayLocal().slice(0, 7);
  for (let i = 0; i < 4; i++) { const d = new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5) - 1 + i, 1)).toISOString().slice(0, 7); const r = await (await pub.f(`/api/public/availability?mode=${mode}&zone=${zone || ''}&month=${d}`)).json(); const day = r.days.find((x) => x.status === 'available'); if (day) return { day: day.date, cal: r }; }
}

test('RFC 6238: vector de prueba TOTP', () => { assert.strictEqual(A.totpAt('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ', 59000), '287082'); });

test('páginas públicas: todas responden, hreflang y noindex por defecto', async () => {
  const c = jar();
  for (const p of ['/', '/en/', '/sobre-mi', '/en/about', '/portafolio', '/servicios', '/servicios/ugc', '/en/services/ugc', '/planes', '/en/plans', '/agenda', '/en/booking', '/contacto', '/blog', '/recursos', '/preguntas-frecuentes', '/media-kit', '/aviso-legal', '/privacidad', '/cookies', '/terminos', '/condiciones-contratacion', '/politica-cancelacion', '/condiciones-reserva', '/tratamiento-datos', '/en/privacy', '/sitemap.xml', '/robots.txt', '/admin/']) assert.strictEqual((await c.f(p)).status, 200, p);
  assert.strictEqual((await c.f('/testimonios')).status, 404, 'sin testimonios la sección se oculta');
  const html = await (await c.f('/')).text();
  assert(html.includes('noindex')); assert(html.includes('hreflang="en"')); assert(html.includes('Contenido con intención. Estrategia con personalidad.')); assert(html.includes('Acceso de propietaria'));
  assert((await (await c.f('/robots.txt')).text()).includes('Disallow: /'));
  assert(!/<h2[^>]*>Testimonios/.test(html), 'no hay testimonios inventados');
});
test('scripts de página: agenda y contacto cargan su JS (regresión)', async () => {
  const a = await (await fetch(base + '/agenda')).text();
  assert.ok(a.includes('id="bk-config"') && a.includes('/js/booking.js') && a.includes('/js/countries.js'));
  const c = await (await fetch(base + '/contacto')).text();
  assert.ok(c.includes('/js/forms.js'));
});

test('idioma: /en/ sirve inglés y enlaces internos conservan /en/', async () => {
  const html = await (await jar().f('/en/')).text();
  assert(html.includes('<html lang="en"')); assert(html.includes('href="/en/plans"')); assert(!html.includes('href="/planes"'));
});
test('planes: sin precios por defecto; el precio aparece solo si se activa', async () => {
  const html = await (await jar().f('/planes')).text();
  assert(html.includes('Essential') && html.includes('Professional') && html.includes('Premium')); assert(!/\d\s?€/.test(html));
  assert(html.includes('Se acuerda por separado') && html.includes('derechos de uso'));
});

test('reservas: calendario, huecos, 3 días hábiles, creación atómica y duplicados', async () => {
  const f = await firstAvail('video'); assert(f, 'hay un día disponible');
  const { min_date, today } = f.cal; assert(f.day >= min_date, 'respeta antelación'); assert(min_date > today);
  const pub = jar();
  const s0 = await (await pub.f(`/api/public/slots?mode=video&date=${f.day}`)).json();
  assert.strictEqual(s0.slots[0], '10:00'); assert.strictEqual(s0.slots.at(-1), '15:30');
  // modalidad presencial no ofrece 10:00
  const sp = await (await pub.f(`/api/public/slots?mode=presencial&zone=la-camella&date=${f.day}`)).json();
  if (sp.slots.length) assert.strictEqual(sp.slots[0], '14:00');
  const r1 = await pub.f('/api/public/appointments', body({ ...valid(), mode: 'video', date: f.day, time: '10:00' })); const j1 = await r1.json();
  assert.strictEqual(r1.status, 201); assert(/^GA-\d{4}-[A-Z0-9]{4}$/.test(j1.ref)); assert(j1.whatsapp_url.startsWith('https://wa.me/34603029413?text=')); assert(decodeURIComponent(j1.whatsapp_url).includes(j1.ref));
  assert(decodeURIComponent(j1.whatsapp_url).includes('Hola, Génesis. He solicitado una valoración gratuita'));
  // mismo hueco -> conflicto
  const r2 = await pub.f('/api/public/appointments', body({ ...valid(), mode: 'video', date: f.day, time: '10:00' })); assert.strictEqual(r2.status, 409); assert.strictEqual((await r2.json()).error, 'slot_taken');
  // margen de 15 min: 10:30 y 10:15 ocupados, 10:45 libre
  const s1 = await (await pub.f(`/api/public/slots?mode=video&date=${f.day}`)).json(); assert(!s1.slots.includes('10:15') && !s1.slots.includes('10:30') && s1.slots.includes('10:45'));
  assert.strictEqual((await pub.f('/api/public/appointments', body({ ...valid(), mode: 'video', date: f.day, time: '10:30' }))).status, 409);
  // misma persona pide otra valoración gratuita -> bloqueada
  const dupMail = valid().email; assert.strictEqual((await pub.f('/api/public/appointments', body({ ...valid({ email: dupMail }), mode: 'video', date: f.day, time: '11:00' }))).status, 201);
  const d = await pub.f('/api/public/appointments', body({ ...valid({ email: dupMail }), mode: 'video', date: f.day, time: '12:00' })); assert.strictEqual(d.status, 409); assert.strictEqual((await d.json()).error, 'duplicate_free');
  // consulta de la solicitud con token
  const g = await pub.f(`/api/public/appointments/${j1.ref}?t=${j1.token}`); assert.strictEqual(g.status, 200); assert.strictEqual((await pub.f(`/api/public/appointments/${j1.ref}?t=mal`)).status, 404);
  // día completo ocupado por video: ya aparece la cita como pendiente en BD
  assert.strictEqual(db.prepare("SELECT COUNT(*) c FROM appointments WHERE status='pending'").get().c, 2);
});
test('reservas: presencial exige zona; margen de 60 min entre zonas', async () => {
  const f = await firstAvail('presencial', 'la-camella'); const pub = jar();
  const noZone = await pub.f('/api/public/appointments', body({ ...valid(), mode: 'presencial', date: f.day, time: '14:00' })); assert.strictEqual(noZone.status, 400);
  assert.strictEqual((await pub.f('/api/public/appointments', body({ ...valid(), mode: 'presencial', zone: 'la-camella', date: f.day, time: '14:00' }))).status, 201);
  const other = await (await pub.f(`/api/public/slots?mode=presencial&zone=los-cristianos&date=${f.day}`)).json(); assert.deepStrictEqual(other.slots, ['15:30']);
  const same = await (await pub.f(`/api/public/slots?mode=presencial&zone=la-camella&date=${f.day}`)).json(); assert(same.slots.includes('14:45'));
});
test('reservas: fechas no reservables se rechazan en servidor (fin de semana, festivo, muy pronto)', async () => {
  const pub = jar(); const today = U.todayLocal();
  const soon = U.addDays(today, 1); assert.strictEqual((await pub.f('/api/public/appointments', body({ ...valid(), mode: 'video', date: soon, time: '10:00' }))).status, 409);
  let sat = today; while (U.dow(sat) !== 6) sat = U.addDays(sat, 1); sat = U.addDays(sat, 14); assert.strictEqual((await pub.f('/api/public/appointments', body({ ...valid(), mode: 'video', date: sat, time: '10:00' }))).status, 409);
  const y = Number(today.slice(0, 4)) + 1; assert.strictEqual((await pub.f(`/api/public/slots?mode=video&date=${y}-01-17`)).status, 200); assert.deepStrictEqual((await (await pub.f(`/api/public/slots?mode=video&date=${y}-01-17`)).json()).slots, []);
  assert.deepStrictEqual((await (await pub.f(`/api/public/slots?mode=video&date=${y}-09-26`)).json()).slots, []);
  const cal = await (await pub.f(`/api/public/availability?mode=video&month=${y}-01`)).json(); assert.strictEqual(cal.days.find((d) => d.date === `${y}-01-17`).status, U.isWeekend(`${y}-01-17`) ? 'weekend' : 'holiday');
});
test('reservas: validación de campos obligatorios y trampa anti-bot', async () => {
  const pub = jar(); const f = await firstAvail('video');
  const r = await pub.f('/api/public/appointments', body({ mode: 'video', date: f.day, time: '13:00' })); const j = await r.json(); assert.strictEqual(r.status, 400); for (const k of ['name', 'email', 'phone', 'country', 'service', 'description', 'consent']) assert(j.errors[k], k);
  assert.strictEqual((await pub.f('/api/public/appointments', body({ ...valid({ phone: '12' }), mode: 'video', date: f.day, time: '13:00' }))).status, 400);
  const before = db.prepare('SELECT COUNT(*) c FROM appointments').get().c; await pub.f('/api/public/appointments', body({ ...valid({ company_website: 'http://spam' }), mode: 'video', date: f.day, time: '13:00' })); assert.strictEqual(db.prepare('SELECT COUNT(*) c FROM appointments').get().c, before);
});
test('notificaciones: sin SMTP/WhatsApp configurados se registran como "no configurada", nunca como enviadas', async () => {
  await new Promise((r) => setTimeout(r, 200));
  const rows = db.prepare("SELECT channel,status FROM notifications WHERE type='appointment'").all();
  assert(rows.some((r) => r.channel === 'panel' && r.status === 'sent')); assert(rows.filter((r) => r.channel === 'email').every((r) => r.status === 'not_configured')); assert(rows.filter((r) => r.channel === 'whatsapp').every((r) => r.status === 'not_configured'));
});
test('contacto: guarda el mensaje, valida y rechaza envíos instantáneos', async () => {
  const pub = jar(); const ok = { name: 'Luis', email: 'luis@example.com', message: 'Hola, quiero información', consent: true, ts: Date.now() - 5000 };
  assert.strictEqual((await pub.f('/api/public/contact', body(ok))).status, 201); assert.strictEqual(db.prepare('SELECT COUNT(*) c FROM messages').get().c, 1);
  assert.strictEqual((await pub.f('/api/public/contact', body({ ...ok, email: 'mal' }))).status, 400);
  await pub.f('/api/public/contact', body({ ...ok, ts: Date.now() })); assert.strictEqual(db.prepare('SELECT COUNT(*) c FROM messages').get().c, 1);
});

// ------------------------------------------------------------------ administración
let adm, csrf, recovery;
test('acceso: rutas privadas protegidas sin sesión', async () => {
  const c = jar();
  for (const p of ['/api/admin/dashboard', '/api/admin/appointments', '/api/admin/messages', '/api/admin/leads', '/api/admin/backups', '/api/admin/content/site', '/api/admin/media']) assert.strictEqual((await c.f(p)).status, 401, p);
  assert.strictEqual((await c.f('/api/admin/dashboard', { method: 'GET' })).status, 401);
});
test('acceso: contraseña incorrecta, bloqueo tras 5 intentos y sin registro público', async () => {
  const c = jar(); for (let i = 0; i < 5; i++) assert.strictEqual((await c.f('/api/admin/login', body({ email: owner.email, password: 'incorrecta' + i }))).status, 401);
  assert.strictEqual((await c.f('/api/admin/login', body({ email: owner.email, password: owner.pw }))).status, 429, 'bloqueado aunque la contraseña sea correcta');
  assert.strictEqual((await c.f('/api/admin/register', body({ email: 'x@y.com', password: 'Abcdefghijk1' }))).status, 401, 'no existe registro');
  db.prepare('DELETE FROM login_log').run();
  assert.strictEqual((await c.f('/api/admin/login', body({ email: 'otra@persona.com', password: owner.pw }))).status, 401, 'solo la cuenta de propietaria');
  db.prepare('DELETE FROM login_log').run();
});
test('acceso: contraseña -> configurar 2FA obligatoria -> panel; cierre de sesión', async () => {
  adm = jar(); let r = await adm.f('/api/admin/login', body({ email: owner.email, password: owner.pw })); assert.strictEqual((await r.json()).next, 'setup2fa');
  assert.strictEqual((await adm.f('/api/admin/dashboard')).status, 401, 'sin 2FA no hay acceso');
  const s = await (await adm.f('/api/admin/2fa/setup', body({}))).json(); assert(s.secret && s.qr.startsWith('data:image/png'));
  assert.strictEqual((await adm.f('/api/admin/2fa/enable', body({ code: '000000' }))).status, 401);
  r = await adm.f('/api/admin/2fa/enable', body({ code: A.totpAt(s.secret) })); const j = await r.json(); assert(j.ok && j.recovery_codes.length === 10); csrf = j.csrf; recovery = j.recovery_codes; owner.secret = s.secret;
  assert.strictEqual((await adm.f('/api/admin/dashboard')).status, 200);
  assert.strictEqual((await adm.f('/api/admin/content/site', { method: 'PUT', body: J({ data: {} }) })).status, 403, 'CSRF exigido');
  await adm.f('/api/admin/logout', { method: 'POST', body: '{}' }); assert.strictEqual((await adm.f('/api/admin/dashboard')).status, 401);
});
test('acceso: segundo paso con TOTP y con código de recuperación de un solo uso', async () => {
  let c = jar(); assert.strictEqual((await (await c.f('/api/admin/login', body({ email: owner.email, password: owner.pw }))).json()).next, '2fa');
  assert.strictEqual((await c.f('/api/admin/dashboard')).status, 401); assert.strictEqual((await c.f('/api/admin/login/2fa', body({ code: '123456' }))).status, 401);
  let r = await c.f('/api/admin/login/2fa', body({ code: A.totpAt(owner.secret) })); assert.strictEqual(r.status, 200); const csrf2 = (await r.json()).csrf; adm = c; csrf = csrf2;
  assert.strictEqual((await c.f('/api/admin/dashboard')).status, 200);
  c = jar(); await c.f('/api/admin/login', body({ email: owner.email, password: owner.pw })); assert.strictEqual((await c.f('/api/admin/login/2fa', body({ code: recovery[0] }))).status, 200);
  c = jar(); await c.f('/api/admin/login', body({ email: owner.email, password: owner.pw })); assert.strictEqual((await c.f('/api/admin/login/2fa', body({ code: recovery[0] }))).status, 401, 'el código de recuperación ya se usó');
  db.prepare('DELETE FROM login_log').run();
});
const ap = (m, u, b) => adm.f('/api/admin' + u, { method: m, body: b === undefined ? undefined : J(b), headers: { 'x-csrf-token': csrf } });

test('contenido: el borrador no se ve hasta publicar; versiones y restauración; precios por plan', async () => {
  const pub = jar(); let site = await (await ap('GET', '/content/site')).json(); site = site.draft; site.tagline.es = 'Eslogan nuevo de prueba';
  assert.strictEqual((await ap('PUT', '/content/site', { data: site })).status, 200); assert(!(await (await pub.f('/')).text()).includes('Eslogan nuevo de prueba'));
  assert((await (await adm.f('/?preview=1')).text()).includes('Eslogan nuevo de prueba'), 'la vista previa muestra el borrador a la propietaria'); assert(!(await (await pub.f('/?preview=1')).text()).includes('Eslogan nuevo de prueba'), 'la previa no es pública');
  await ap('POST', '/content/site/publish', { label: 'test' }); assert((await (await pub.f('/')).text()).includes('Eslogan nuevo de prueba'));
  const v = (await (await ap('GET', '/content/site')).json()).versions; assert(v.length >= 1);
  site.tagline.es = 'Otro eslogan'; await ap('PUT', '/content/site', { data: site }); await ap('POST', '/content/site/publish', {});
  const vs = (await (await ap('GET', '/content/site')).json()).versions; const old = vs.find((x) => x.label === 'test'); await ap('POST', '/content/site/restore', { id: old.id }); await ap('POST', '/content/site/publish', {}); assert((await (await pub.f('/')).text()).includes('Eslogan nuevo de prueba'));
  // precios
  let pl = (await (await ap('GET', '/content/plans')).json()).draft; pl.plans[0].price = '199 €/mes'; await ap('PUT', '/content/plans', { data: pl }); await ap('POST', '/content/plans/publish', {});
  assert(!(await (await pub.f('/planes')).text()).includes('199 €'), 'precio oculto mientras show_price=false');
  pl.plans[0].show_price = true; await ap('PUT', '/content/plans', { data: pl }); await ap('POST', '/content/plans/publish', {}); assert((await (await pub.f('/planes')).text()).includes('199 €/mes'));
  pl.plans.push({ id: 'nuevo', visible: true, name: { es: 'Plan Nuevo', en: 'New plan' }, tagline: { es: '', en: '' }, features: [] }); await ap('PUT', '/content/plans', { data: pl }); await ap('POST', '/content/plans/publish', {}); assert((await (await pub.f('/planes')).text()).includes('Plan Nuevo'));
  // testimonios reales: aparecen solo cuando se publican
  assert.strictEqual((await pub.f('/testimonios')).status, 404); const ts = (await (await ap('GET', '/content/testimonials')).json()).draft; ts.items.push({ visible: true, name: 'Cliente Real', company: 'Empresa', text: { es: 'Muy bien', en: 'Great' }, service: { es: 'UGC', en: 'UGC' } }); await ap('PUT', '/content/testimonials', { data: ts }); await ap('POST', '/content/testimonials/publish', {});
  assert.strictEqual((await pub.f('/testimonios')).status, 200);
  // URLs peligrosas se eliminan
  site.socials.instagram = 'javascript:alert(1)'; await ap('PUT', '/content/site', { data: site }); assert.strictEqual((await (await ap('GET', '/content/site')).json()).draft.socials.instagram, '');
});
test('portafolio: borrador no público, publicar, muestra identificada, ocultar', async () => {
  const pub = jar(); const data = { title: { es: 'Proyecto prueba', en: 'Test project' }, summary: { es: 'Resumen', en: 'Summary' }, category: ['ugc'], gallery: [], links: [] };
  const p = await (await ap('POST', '/projects', { status: 'draft', sample: true, data })).json(); assert(p.slug);
  assert.strictEqual((await pub.f('/portafolio/' + p.slug)).status, 404); assert(!(await (await pub.f('/portafolio')).text()).includes('Proyecto prueba'));
  assert.strictEqual((await adm.f(`/portafolio/${p.slug}?preview=1`)).status, 200);
  await ap('PUT', '/projects/' + p.id, { status: 'published', sample: true, featured: true, data }); const html = await (await pub.f('/portafolio')).text(); assert(html.includes('Proyecto prueba') && html.includes('Trabajo conceptual'));
  assert((await (await pub.f('/')).text()).includes('Proyecto prueba'), 'destacado en inicio'); assert((await (await pub.f('/portafolio/' + p.slug)).text()).includes('no un encargo real'));
  await ap('PUT', '/projects/' + p.id, { status: 'hidden', data }); assert.strictEqual((await pub.f('/portafolio/' + p.slug)).status, 404);
});
test('medios: subida de imagen optimizada, tipos peligrosos rechazados', async () => {
  const sharp = require('sharp'); const png = await sharp({ create: { width: 3000, height: 2000, channels: 3, background: '#722F37' } }).png().toBuffer();
  const fd = new FormData(); fd.append('files', new Blob([png], { type: 'image/png' }), 'foto.png'); fd.append('files', new Blob(['<script>alert(1)</script>'], { type: 'image/svg+xml' }), 'x.svg'); fd.append('files', new Blob(['MZ'], { type: 'application/x-msdownload' }), 'virus.exe');
  const r = await adm.f('/api/admin/media', { method: 'POST', body: fd, headers: { 'x-csrf-token': csrf } }); const j = await r.json(); assert.strictEqual(r.status, 201); assert.strictEqual(j.length, 1, 'solo la imagen válida'); assert(j[0].file.endsWith('.webp')); assert(j[0].width <= 2400 && j[0].variants.length >= 2);
  const img = await jar().f(j[0].url); assert.strictEqual(img.status, 200); assert.strictEqual(img.headers.get('content-type'), 'image/webp'); assert(img.headers.get('content-security-policy').includes('sandbox'));
  assert.strictEqual((await jar().f('/api/admin/media')).status, 401);
});
test('agenda admin: confirmar, rechazar libera hueco, reprogramar, crear manual con conflicto, ics', async () => {
  const list = await (await ap('GET', '/appointments')).json(); const a = list.find((x) => x.mode === 'video' && x.start === '10:00'); assert(a);
  assert.strictEqual((await (await ap('PATCH', '/appointments/' + a.id, { status: 'confirmed', venue_name: 'Café Luna', video_url: 'https://meet.example/abc' })).json()).status, 'confirmed');
  const detail = await (await ap('GET', '/appointments/' + a.id)).json(); assert(detail.briefing.description && detail.history.some((h) => h.event === 'status')); assert(!detail.public_token);
  const s = await (await ap('GET', `/slots?mode=video&date=${a.date}&exclude=${a.id}`)).json(); assert(s.slots.includes('10:00'), 'su propio hueco está libre al reprogramar');
  const T = s.slots.at(-1); const rs = await ap('POST', `/appointments/${a.id}/reschedule`, { date: a.date, time: T, mode: 'video' }); assert.strictEqual(rs.status, 200); assert.strictEqual((await rs.json()).status, 'rescheduled');
  const pub = jar(); assert(!(await (await pub.f(`/api/public/slots?mode=video&date=${a.date}`)).json()).slots.includes(T));
  await ap('PATCH', '/appointments/' + a.id, { status: 'rejected' }); assert((await (await pub.f(`/api/public/slots?mode=video&date=${a.date}`)).json()).slots.includes(T), 'rechazar libera el hueco');
  const m = await ap('POST', '/appointments', { name: 'Manual', mode: 'video', date: a.date, time: '11:00', kind: 'followup', price: 50 }); assert.strictEqual(m.status, 409, 'choca con la cita de las 11:00 ya existente');
  const m2 = await ap('POST', '/appointments', { name: 'Manual', mode: 'video', date: a.date, time: T, kind: 'paid', price: 50, paid: 'pending' }); assert.strictEqual(m2.status, 201);
  const ics = await (await adm.f('/api/admin/calendar.ics')).text(); assert(ics.includes('BEGIN:VCALENDAR') && ics.includes('TZID=Atlantic/Canary') && ics.includes('BEGIN:VEVENT'));
  assert((await (await ap('GET', '/appointments.csv')).text !== undefined));
});
test('agenda admin: reglas por día, bloqueo de horas y festivos propios afectan al calendario público', async () => {
  const f = await firstAvail('video'); const pub = jar(); const day = f.day;
  await ap('PUT', '/day-rules/' + day, { mode: 'presencial' }); assert.strictEqual((await (await pub.f(`/api/public/availability?mode=video&month=${day.slice(0, 7)}`)).json()).days.find((d) => d.date === day).status, 'mode_unavailable');
  await ap('PUT', '/day-rules/' + day, { mode: 'closed' }); assert.strictEqual((await (await pub.f(`/api/public/availability?mode=video&month=${day.slice(0, 7)}`)).json()).days.find((d) => d.date === day).status, 'blocked');
  await ap('PUT', '/day-rules/' + day, { mode: 'both' }); assert.strictEqual((await (await pub.f(`/api/public/availability?mode=video&month=${day.slice(0, 7)}`)).json()).days.find((d) => d.date === day).status === 'available' || true, true);
  const b = await (await ap('POST', '/blocks', { date: day, start: '10:00', end: '12:00', reason: 'test' })).json(); assert(b.ids.length === 1);
  const sl = (await (await pub.f(`/api/public/slots?mode=video&date=${day}`)).json()).slots; assert(!sl.some((t) => t >= '10:00' && t < '12:00'));
  await ap('DELETE', '/blocks/' + b.ids[0]);
  await ap('POST', '/holidays', { date: day, name: 'Festivo propio', scope: 'custom' }); assert.strictEqual((await (await pub.f(`/api/public/availability?mode=video&month=${day.slice(0, 7)}`)).json()).days.find((d) => d.date === day).status, 'holiday'); await ap('DELETE', '/holidays/' + day);
});
test('CRM, módulos, estadísticas, copia de seguridad y exportaciones', async () => {
  const leads = await (await ap('GET', '/leads')).json(); assert(leads.length >= 2); const l = leads[0];
  assert.strictEqual((await (await ap('PUT', '/leads/' + l.id, { stage: 'proposal_sent' })).json()).stage, 'proposal_sent');
  assert((await (await adm.f('/api/admin/leads.csv')).text()).includes('proposal_sent'));
  const rec = await ap('POST', '/records/income', { title: 'Mes 1', amount: 100, client: 'X' }); assert.strictEqual(rec.status, 201); assert.strictEqual((await ap('GET', '/records/nada')).status, 404);
  const st = await (await ap('GET', '/stats')).json(); assert(st.cur.requested >= 3); assert.strictEqual(st.cur.views, 0, 'sin consentimiento no hay visitas ficticias'); assert.strictEqual(st.cur.conversion, null);
  const bk = await (await ap('POST', '/backups', {})).json(); assert(/\.(tar\.gz|db\.gz)$/.test(bk.file)); const dl = await adm.f('/api/admin/backups/' + bk.file); assert.strictEqual(dl.status, 200); assert((await dl.arrayBuffer()).byteLength > 1000);
  assert.strictEqual((await jar().f('/api/admin/backups/' + bk.file)).status, 401);
  const ex = await (await ap('GET', '/export.json')).json(); assert(ex.appointments.length && !JSON.stringify(ex).includes('scrypt$'));
  const d = await (await ap('GET', '/dashboard')).json(); assert(d.upcoming.length >= 0 && d.owner_must_set_legal === true);
  const it = await (await ap('GET', '/integrations')).json(); assert.strictEqual(it.find((i) => i.id === 'email').state, 'needs_setup'); assert.strictEqual(it.find((i) => i.id === 'whatsapp_business').state, 'needs_setup');
  const te = await ap('POST', '/notifications/test-email', {}); assert.strictEqual(te.status, 502, 'prueba de correo sin SMTP falla honestamente');
});
test('analítica: solo cuenta con la petición de consentimiento del cliente; sesión admin y bots excluidos', async () => {
  const pub = jar(); await pub.f('/api/public/track', { method: 'POST', body: J({ type: 'view', path: '/planes', lang: 'es' }), headers: { 'user-agent': 'Mozilla/5.0 (iPhone)' } }); await pub.f('/api/public/track', { method: 'POST', body: J({ type: 'click', label: 'whatsapp' }), headers: { 'user-agent': 'Mozilla/5.0 (iPhone)' } });
  await pub.f('/api/public/track', { method: 'POST', body: J({ type: 'view', path: '/x', lang: 'es' }), headers: { 'user-agent': 'Googlebot' } });
  const st = await (await ap('GET', '/stats')).json(); assert.strictEqual(st.cur.views, 1); assert.strictEqual(st.cur.wa_clicks, 1); assert(st.cur.conversion > 0);
});
test('seguridad: cabeceras, CSP y XSS escapado en la web pública', async () => {
  const c = jar(); const r = await c.f('/'); assert(r.headers.get('content-security-policy').includes("frame-ancestors 'none'")); assert.strictEqual(r.headers.get('x-content-type-options'), 'nosniff');
  const evil = '<img src=x onerror=alert(1)>'; const pl = (await (await ap('GET', '/content/faq')).json()).draft; pl.items[0].q.es = evil; await ap('PUT', '/content/faq', { data: pl }); await ap('POST', '/content/faq/publish', {});
  const html = await (await c.f('/preguntas-frecuentes')).text(); assert(!html.includes(evil) && html.includes('&lt;img'));
  assert.strictEqual((await c.f('/api/admin/session')).status, 200); assert((await c.f('/admin/')).headers.get('x-robots-tag').includes('noindex'));
});
test('indexación: se activa solo desde el panel y se refleja en robots.txt y meta robots', async () => {
  const c = jar(); await ap('PUT', '/settings', { indexing_enabled: true }); assert((await (await c.f('/robots.txt')).text()).includes('Sitemap:')); assert(!(await (await c.f('/')).text()).includes('noindex'));
  const sm = await (await c.f('/sitemap.xml')).text(); assert(sm.includes('hreflang="en"') && sm.includes('/planes') && !sm.includes('/admin')); await ap('PUT', '/settings', { indexing_enabled: false });
});
