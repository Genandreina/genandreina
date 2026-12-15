'use strict';
const crypto = require('crypto');
const cfg = require('./config');
const { db, J, P } = require('./db');
const { sha256, token } = require('./util');

// ---------- contraseñas (scrypt) ----------
const SCRYPT = { N: 32768, r: 8, p: 1, maxmem: 128 * 1024 * 1024 };
function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  return `scrypt$${salt.toString('hex')}$${crypto.scryptSync(pw, salt, 64, SCRYPT).toString('hex')}`;
}
function verifyPassword(pw, stored) {
  const [alg, salt, hash] = String(stored).split('$');
  if (alg !== 'scrypt') return false;
  const h = crypto.scryptSync(pw, Buffer.from(salt, 'hex'), 64, SCRYPT);
  return crypto.timingSafeEqual(h, Buffer.from(hash, 'hex'));
}
function passwordIssue(pw) {
  if (typeof pw !== 'string' || pw.length < 12) return 'La contraseña debe tener al menos 12 caracteres.';
  if (!/[a-z]/.test(pw) || !/[A-Z]/.test(pw) || !/\d/.test(pw)) return 'Incluye mayúsculas, minúsculas y números.';
  if (/^(password|contrase|12345|genandreina|studio2027)/i.test(pw)) return 'Contraseña demasiado previsible.';
  return null;
}

// ---------- cifrado de secretos (TOTP) ----------
const KEY = crypto.createHash('sha256').update('enc:' + cfg.SECRET).digest();
function enc(plain) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', KEY, iv);
  const e = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
  return [iv, c.getAuthTag(), e].map((b) => b.toString('base64')).join('.');
}
function dec(s) {
  const [iv, tag, e] = s.split('.').map((x) => Buffer.from(x, 'base64'));
  const d = crypto.createDecipheriv('aes-256-gcm', KEY, iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(e), d.final()]).toString('utf8');
}

// ---------- TOTP (RFC 6238) ----------
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function b32enc(buf) {
  let bits = '', out = '';
  for (const b of buf) bits += b.toString(2).padStart(8, '0');
  for (let i = 0; i < bits.length; i += 5) out += B32[parseInt(bits.slice(i, i + 5).padEnd(5, '0'), 2)];
  return out;
}
function b32dec(s) {
  let bits = '';
  for (const c of s.replace(/=+$/, '').toUpperCase()) bits += B32.indexOf(c).toString(2).padStart(5, '0');
  const out = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) out.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(out);
}
function totpAt(secret, t = Date.now()) {
  const ctr = Buffer.alloc(8);
  ctr.writeBigUInt64BE(BigInt(Math.floor(t / 30000)));
  const h = crypto.createHmac('sha1', b32dec(secret)).update(ctr).digest();
  const o = h[19] & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, '0');
}
function verifyTotp(secret, code, t = Date.now()) {
  code = String(code || '').replace(/\s/g, '');
  if (!/^\d{6}$/.test(code)) return false;
  for (const d of [-1, 0, 1]) if (crypto.timingSafeEqual(Buffer.from(totpAt(secret, t + d * 30000)), Buffer.from(code))) return true;
  return false;
}
const newTotpSecret = () => b32enc(crypto.randomBytes(20));
const otpauth = (secret, email) => `otpauth://totp/GENANDREINA:${encodeURIComponent(email)}?secret=${secret}&issuer=GENANDREINA&algorithm=SHA1&digits=6&period=30`;

// ---------- códigos de recuperación ----------
function newRecoveryCodes(n = 10) {
  const codes = Array.from({ length: n }, () => {
    const r = crypto.randomBytes(5).toString('hex').toUpperCase();
    return `${r.slice(0, 5)}-${r.slice(5)}`;
  });
  return { codes, hashes: codes.map((c) => sha256('rc:' + c)) };
}
function useRecovery(code) {
  const o = getOwner();
  const list = P(o.recovery, []);
  const h = sha256('rc:' + String(code || '').trim().toUpperCase());
  const i = list.indexOf(h);
  if (i < 0) return false;
  list.splice(i, 1);
  db.prepare('UPDATE owner SET recovery=? WHERE id=1').run(J(list));
  return true;
}

// ---------- propietaria ----------
const getOwner = () => db.prepare('SELECT * FROM owner WHERE id=1').get();
function createOwner(email, password, { mustChange = false } = {}) {
  if (getOwner()) throw new Error('Ya existe una propietaria.');
  const issue = passwordIssue(password);
  if (issue) throw new Error(issue);
  db.prepare('INSERT INTO owner(id,email,pass_hash,must_change) VALUES(1,?,?,?)').run(email.toLowerCase(), hashPassword(password), mustChange ? 1 : 0);
}
function bootstrapOwner() {
  if (getOwner() || !cfg.OWNER_BOOTSTRAP_PASSWORD) return false;
  try {
    createOwner(cfg.OWNER_EMAIL, cfg.OWNER_BOOTSTRAP_PASSWORD, { mustChange: true });
    console.log(`[auth] Cuenta de propietaria creada para ${cfg.OWNER_EMAIL}. Elimina OWNER_BOOTSTRAP_PASSWORD del entorno.`);
    return true;
  } catch (e) { console.error('[auth] No se pudo crear la propietaria:', e.message); return false; }
}

// ---------- sesiones ----------
const COOKIE = 'ga_admin';
const parseCookies = (req) => Object.fromEntries((req.headers.cookie || '').split(/;\s*/).filter(Boolean).map((c) => { const i = c.indexOf('='); return [c.slice(0, i), decodeURIComponent(c.slice(i + 1))]; }));
function cookieStr(name, val, maxAgeSec) {
  return `${name}=${encodeURIComponent(val)}; Path=/; HttpOnly; SameSite=Strict${cfg.SECURE_COOKIES ? '; Secure' : ''}${maxAgeSec != null ? `; Max-Age=${maxAgeSec}` : ''}`;
}
function startSession(req, res, stage) {
  const tk = token(32), csrf = token(16), ttl = stage === 'full' ? 12 * 3600 : 10 * 60;
  db.prepare("INSERT INTO sessions(token_hash,csrf,stage,expires_at,ip,ua) VALUES(?,?,?,datetime('now',?),?,?)").run(sha256(tk), csrf, stage, `+${ttl} seconds`, req.ip, String(req.headers['user-agent'] || '').slice(0, 200));
  res.append('Set-Cookie', cookieStr(COOKIE, tk, ttl));
  return csrf;
}
function getSession(req) {
  const tk = parseCookies(req)[COOKIE];
  if (!tk) return null;
  const s = db.prepare("SELECT * FROM sessions WHERE token_hash=? AND expires_at>datetime('now')").get(sha256(tk));
  if (!s) return null;
  if (s.stage === 'full') db.prepare("UPDATE sessions SET last_seen=datetime('now'), expires_at=MAX(expires_at, datetime('now','+12 hours')) WHERE id=?").run(s.id);
  return s;
}
function promote(req, res, s) { // 2FA superada: se rota el identificador de sesión
  db.prepare('DELETE FROM sessions WHERE id=?').run(s.id);
  return startSession(req, res, 'full');
}
function endSession(req, res) {
  const tk = parseCookies(req)[COOKIE];
  if (tk) db.prepare('DELETE FROM sessions WHERE token_hash=?').run(sha256(tk));
  res.append('Set-Cookie', cookieStr(COOKIE, '', 0));
}
const logLogin = (req, email, ok, reason) => db.prepare('INSERT INTO login_log(email,ip,ua,ok,reason) VALUES(?,?,?,?,?)').run(String(email || '').slice(0, 200), req.ip, String(req.headers['user-agent'] || '').slice(0, 200), ok ? 1 : 0, reason || '');
function lockedOut(req, email) {
  const f = db.prepare("SELECT COUNT(*) c FROM login_log WHERE ok=0 AND at>datetime('now','-15 minutes') AND (ip=? OR email=?)").get(req.ip, String(email || '').toLowerCase()).c;
  return f >= 5;
}

// middleware: sesión completa (con 2FA) + protección CSRF en peticiones que modifican datos
function requireAdmin(req, res, next) {
  const s = getSession(req);
  if (!s || s.stage !== 'full') return res.status(401).json({ error: 'auth' });
  if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && req.get('x-csrf-token') !== s.csrf) return res.status(403).json({ error: 'csrf' });
  req.session = s;
  next();
}
const isAdminReq = (req) => { const s = getSession(req); return !!(s && s.stage === 'full'); };

module.exports = { hashPassword, verifyPassword, passwordIssue, enc, dec, verifyTotp, newTotpSecret, otpauth, totpAt, newRecoveryCodes, useRecovery, getOwner, createOwner, bootstrapOwner, startSession, getSession, promote, endSession, logLogin, lockedOut, requireAdmin, isAdminReq, parseCookies, cookieStr, COOKIE };
