'use strict';
const crypto = require('crypto');

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sha256 = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
const token = (n = 32) => crypto.randomBytes(n).toString('hex');
const slugify = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
const digits = (s) => String(s || '').replace(/\D/g, '');
const isEmail = (s) => /^[^\s@]{1,64}@[^\s@]+\.[^\s@]{2,}$/.test(String(s || '')) && String(s).length <= 254;
const clip = (s, n = 2000) => String(s ?? '').replace(/\u0000/g, '').trim().slice(0, n);
const jparse = (s, d = null) => { try { return s == null ? d : JSON.parse(s); } catch { return d; } };

// ---- fechas locales (cadenas YYYY-MM-DD, sin depender de la zona del servidor) ----
const TZ = 'Atlantic/Canary';
function localParts(now = new Date()) {
  const f = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const p = Object.fromEntries(f.formatToParts(now).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}
const todayLocal = (now) => localParts(now).date;
const toUTC = (d) => { const [y, m, dd] = d.split('-').map(Number); return new Date(Date.UTC(y, m - 1, dd)); };
const fromUTC = (dt) => dt.toISOString().slice(0, 10);
const addDays = (d, n) => { const dt = toUTC(d); dt.setUTCDate(dt.getUTCDate() + n); return fromUTC(dt); };
const dow = (d) => toUTC(d).getUTCDay(); // 0 domingo
const isWeekend = (d) => { const w = dow(d); return w === 0 || w === 6; };
const mins = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
const hhmm = (n) => `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;
const validDate = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d || '') && fromUTC(toUTC(d)) === d;
const validTime = (t) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t || '');

// ---- limitador de peticiones en memoria (suficiente para una sola instancia) ----
const buckets = new Map();
function rateLimit(key, max, windowMs) {
  if (process.env.NODE_ENV === 'test') max *= 100;
  const now = Date.now();
  const b = (buckets.get(key) || []).filter((t) => now - t < windowMs);
  if (b.length >= max) { buckets.set(key, b); return false; }
  b.push(now); buckets.set(key, b); return true;
}
setInterval(() => { const now = Date.now(); for (const [k, v] of buckets) if (!v.some((t) => now - t < 3600e3)) buckets.delete(k); }, 600e3).unref();

const tr = (v, lang = 'es') => {
  if (v && typeof v === 'object' && !Array.isArray(v) && ('es' in v || 'en' in v)) return v[lang] || v.es || v.en || '';
  return v ?? '';
};

module.exports = { esc, sha256, token, slugify, digits, isEmail, clip, jparse, TZ, localParts, todayLocal, toUTC, fromUTC, addDays, dow, isWeekend, mins, hhmm, validDate, validTime, rateLimit, tr };

// Elimina esquemas peligrosos (javascript:, data:, vbscript:) de cualquier cadena de un objeto guardado desde el panel.
function scrub(v, depth = 0) {
  if (depth > 12) return null;
  if (typeof v === 'string') return /^\s*(javascript|vbscript|data):/i.test(v) ? '' : v.slice(0, 20000);
  if (Array.isArray(v)) return v.slice(0, 500).map((x) => scrub(x, depth + 1));
  if (v && typeof v === 'object') { const o = {}; for (const k of Object.keys(v).slice(0, 200)) { if (k === '__proto__' || k === 'constructor') continue; o[k] = scrub(v[k], depth + 1); } return o; }
  return v;
}
module.exports.scrub = scrub;
