'use strict';
const express = require('express');
const path = require('path');
const cfg = require('./lib/config');
const { db } = require('./lib/db');
const { seedHolidays } = require('./lib/holidays');
const auth = require('./lib/auth');
const backup = require('./lib/backup');
const media = require('./lib/media');
const { todayLocal } = require('./lib/util');

function createApp() {
  const app = express();
  app.disable('x-powered-by');
  if (cfg.TRUST_PROXY) app.set('trust proxy', 1);

  app.use((req, res, next) => {
    const turn = process.env.TURNSTILE_SITE_KEY ? ' https://challenges.cloudflare.com' : '';
    res.set({
      'Content-Security-Policy': `default-src 'self'; script-src 'self'${turn}; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self'; connect-src 'self'; frame-src https://www.youtube-nocookie.com https://player.vimeo.com${turn}; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; object-src 'none'`,
      'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()', 'Cross-Origin-Opener-Policy': 'same-origin',
    });
    if (cfg.SECURE_COOKIES) res.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    next();
  });
  app.get('/healthz', (req, res) => { db.prepare('SELECT 1').get(); res.json({ ok: true, today: todayLocal() }); });

  const staticOpts = { maxAge: cfg.PROD ? '7d' : 0, etag: true };
  app.use('/fonts', express.static(path.join(__dirname, 'public/fonts'), { maxAge: '365d', immutable: true }));
  app.use('/css', express.static(path.join(__dirname, 'public/css'), staticOpts));
  app.use('/js', express.static(path.join(__dirname, 'public/js'), staticOpts));
  app.get('/favicon.svg', (req, res) => res.type('image/svg+xml').sendFile(path.join(__dirname, 'public/favicon.svg')));
  app.use('/media', express.static(media.UP, { maxAge: '365d', immutable: true, index: false, dotfiles: 'deny', setHeaders: (res) => res.set('Content-Security-Policy', "default-src 'none'; sandbox") }));

  // Panel de propietaria (la interfaz es pública pero vacía: todos los datos exigen sesión)
  app.use('/admin', (req, res, next) => { res.set({ 'X-Robots-Tag': 'noindex, nofollow', 'Cache-Control': 'no-store' }); next(); }, express.static(path.join(__dirname, 'public/admin'), { index: 'index.html' }));
  app.use('/api/admin', require('./routes/admin').router);
  app.use(require('./routes/public').router);

  app.use((req, res) => { // 404 con la plantilla del sitio
    if (req.path.startsWith('/api/')) return res.status(404).json({ error: 'not_found' });
    const R = require('./lib/render'); const lang = req.path.startsWith('/en') ? 'en' : 'es';
    res.status(404).type('html').send(R.pages.notfound(R.makeCtx(req, lang, false)));
  });
  app.use((err, req, res, next) => { // eslint-disable-line
    console.error('[error]', req.method, req.path, err.message);
    if (res.headersSent) return;
    if (req.path.startsWith('/api/')) return res.status(err.status || 500).json({ error: err.type === 'entity.too.large' ? 'Contenido demasiado grande.' : 'Error interno.' });
    res.status(500).type('text').send('Error interno');
  });
  return app;
}

function boot() {
  const y = Number(todayLocal().slice(0, 4)); seedHolidays(y, 5);
  auth.bootstrapOwner();
  setInterval(() => db.prepare("DELETE FROM sessions WHERE expires_at<datetime('now')").run(), 3600e3).unref();
  db.prepare("DELETE FROM sessions WHERE expires_at<datetime('now')").run();
}

if (require.main === module) {
  boot(); backup.schedule();
  createApp().listen(cfg.PORT, () => {
    console.log(`GENANDREINA escuchando en ${cfg.BASE_URL} (puerto ${cfg.PORT})`);
    if (!auth.getOwner()) console.log('⚠  Aún no existe la cuenta de propietaria. Ejecuta: npm run owner:create  (o define OWNER_BOOTSTRAP_PASSWORD una sola vez).');
  });
}
module.exports = { createApp, boot };
