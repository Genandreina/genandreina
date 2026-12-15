'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

// Carga mínima de .env (sin dependencias). Las variables reales del entorno tienen prioridad.
(function loadEnv() {
  const file = path.join(__dirname, '..', '.env');
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (!m || line.trim().startsWith('#')) continue;
    let v = m[2];
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    if (process.env[m[1]] === undefined) process.env[m[1]] = v;
  }
})();

const env = process.env;
const DATA_DIR = path.resolve(env.DATA_DIR || path.join(__dirname, '..', 'data'));
for (const d of ['', 'uploads', 'private', 'backups']) fs.mkdirSync(path.join(DATA_DIR, d), { recursive: true });

// Clave maestra: variable SECRET (recomendado en producción) o archivo generado una sola vez en DATA_DIR.
let SECRET = env.SECRET;
if (!SECRET) {
  const f = path.join(DATA_DIR, '.secret');
  if (!fs.existsSync(f)) fs.writeFileSync(f, crypto.randomBytes(48).toString('hex'), { mode: 0o600 });
  SECRET = fs.readFileSync(f, 'utf8').trim();
}

const PORT = Number(env.PORT || 3000);
const BASE_URL = (env.BASE_URL || `http://localhost:${PORT}`).replace(/\/+$/, '');

module.exports = {
  PORT, BASE_URL, DATA_DIR, SECRET,
  PROD: env.NODE_ENV === 'production',
  SECURE_COOKIES: BASE_URL.startsWith('https://'),
  TRUST_PROXY: env.TRUST_PROXY === '1' || env.TRUST_PROXY === 'true',
  TZ: 'Atlantic/Canary',
  OWNER_EMAIL: (env.OWNER_EMAIL || 'genesisgonzalezm7@gmail.com').toLowerCase(),
  OWNER_BOOTSTRAP_PASSWORD: env.OWNER_BOOTSTRAP_PASSWORD || '',
  REQUIRE_2FA: env.REQUIRE_2FA !== 'false',
  MAX_UPLOAD_MB: Number(env.MAX_UPLOAD_MB || 200),
  SMTP: { host: env.SMTP_HOST, port: Number(env.SMTP_PORT || 587), user: env.SMTP_USER, pass: env.SMTP_PASS, from: env.SMTP_FROM || env.SMTP_USER, secure: env.SMTP_SECURE === 'true' },
  WA: { token: env.WA_CLOUD_TOKEN, phoneId: env.WA_PHONE_NUMBER_ID, template: env.WA_TEMPLATE_NAME, lang: env.WA_TEMPLATE_LANG || 'es', to: (env.WA_NOTIFY_TO || '34603029413').replace(/\D/g, '') },
  TURNSTILE: { site: env.TURNSTILE_SITE_KEY, secret: env.TURNSTILE_SECRET_KEY },
  BACKUP_KEEP: Number(env.BACKUP_KEEP || 14),
};
