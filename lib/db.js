'use strict';
const path = require('path');
const Database = require('better-sqlite3');
const { DATA_DIR } = require('./config');

const db = new Database(path.join(DATA_DIR, 'genandreina.db'));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');
db.pragma('busy_timeout = 5000');

db.exec(`
CREATE TABLE IF NOT EXISTS owner (id INTEGER PRIMARY KEY CHECK (id = 1), email TEXT NOT NULL UNIQUE, pass_hash TEXT NOT NULL,
  totp_secret TEXT, totp_enabled INTEGER DEFAULT 0, recovery TEXT DEFAULT '[]', must_change INTEGER DEFAULT 0, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS sessions (id INTEGER PRIMARY KEY, token_hash TEXT UNIQUE NOT NULL, csrf TEXT NOT NULL, stage TEXT NOT NULL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP, last_seen TEXT DEFAULT CURRENT_TIMESTAMP, expires_at TEXT NOT NULL, ip TEXT, ua TEXT);
CREATE TABLE IF NOT EXISTS login_log (id INTEGER PRIMARY KEY, at TEXT DEFAULT CURRENT_TIMESTAMP, email TEXT, ip TEXT, ua TEXT, ok INTEGER, reason TEXT);
CREATE TABLE IF NOT EXISTS reset_tokens (token_hash TEXT PRIMARY KEY, expires_at TEXT NOT NULL, used INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS content (key TEXT PRIMARY KEY, draft TEXT, published TEXT, updated_at TEXT, published_at TEXT);
CREATE TABLE IF NOT EXISTS content_versions (id INTEGER PRIMARY KEY, key TEXT NOT NULL, data TEXT NOT NULL, label TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS media (id INTEGER PRIMARY KEY, file TEXT UNIQUE NOT NULL, original TEXT, mime TEXT, kind TEXT, size INTEGER,
  width INTEGER, height INTEGER, variants TEXT DEFAULT '[]', alt_es TEXT DEFAULT '', alt_en TEXT DEFAULT '', visibility TEXT DEFAULT 'public', created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS projects (id INTEGER PRIMARY KEY, slug TEXT UNIQUE NOT NULL, status TEXT DEFAULT 'draft', featured INTEGER DEFAULT 0,
  sort INTEGER DEFAULT 0, sample INTEGER DEFAULT 0, data TEXT NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP, updated_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS posts (id INTEGER PRIMARY KEY, slug TEXT UNIQUE NOT NULL, status TEXT DEFAULT 'draft', publish_at TEXT,
  data TEXT NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP, updated_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS holidays (date TEXT PRIMARY KEY, name TEXT NOT NULL, scope TEXT DEFAULT 'custom', source TEXT DEFAULT 'manual');
CREATE TABLE IF NOT EXISTS day_rules (date TEXT PRIMARY KEY, mode TEXT NOT NULL DEFAULT 'both', video_start TEXT, video_end TEXT, pres_start TEXT, pres_end TEXT, note TEXT);
CREATE TABLE IF NOT EXISTS blocks (id INTEGER PRIMARY KEY, date TEXT NOT NULL, start TEXT, end TEXT, reason TEXT);
CREATE INDEX IF NOT EXISTS idx_blocks_date ON blocks(date);
CREATE TABLE IF NOT EXISTS appointments (id INTEGER PRIMARY KEY, ref TEXT UNIQUE NOT NULL, status TEXT NOT NULL DEFAULT 'pending', kind TEXT DEFAULT 'first_free',
  mode TEXT NOT NULL, date TEXT NOT NULL, start TEXT NOT NULL, end TEXT NOT NULL, zone TEXT, name TEXT, company TEXT, email TEXT, email_norm TEXT,
  phone_prefix TEXT, phone TEXT, phone_digits TEXT, country TEXT, lang TEXT DEFAULT 'es', briefing TEXT DEFAULT '{}', venue_name TEXT, venue_address TEXT, venue_url TEXT,
  video_url TEXT, notes TEXT DEFAULT '', price REAL, paid TEXT DEFAULT 'n/a', included_in_plan TEXT, followup_url TEXT, history TEXT DEFAULT '[]',
  lead_id INTEGER, public_token TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP, updated_at TEXT DEFAULT CURRENT_TIMESTAMP, ip_hash TEXT, consent_at TEXT);
CREATE INDEX IF NOT EXISTS idx_appt_date ON appointments(date);
CREATE INDEX IF NOT EXISTS idx_appt_email ON appointments(email_norm);
CREATE TABLE IF NOT EXISTS messages (id INTEGER PRIMARY KEY, name TEXT, email TEXT, phone TEXT, subject TEXT, message TEXT, status TEXT DEFAULT 'new', lang TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP, ip_hash TEXT, consent_at TEXT);
CREATE TABLE IF NOT EXISTS notifications (id INTEGER PRIMARY KEY, type TEXT, ref TEXT, channel TEXT, status TEXT, detail TEXT, seen INTEGER DEFAULT 0, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS leads (id INTEGER PRIMARY KEY, name TEXT, company TEXT, email TEXT, email_norm TEXT, phone TEXT, stage TEXT DEFAULT 'new', source TEXT DEFAULT 'manual',
  socials TEXT, needs TEXT, services TEXT, budget TEXT, notes TEXT DEFAULT '', next_followup TEXT, allow_free_repeat INTEGER DEFAULT 0, history TEXT DEFAULT '[]',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP, updated_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX IF NOT EXISTS idx_leads_email ON leads(email_norm);
CREATE TABLE IF NOT EXISTS records (id INTEGER PRIMARY KEY, module TEXT NOT NULL, data TEXT NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP, updated_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX IF NOT EXISTS idx_records_module ON records(module);
CREATE TABLE IF NOT EXISTS pageviews (id INTEGER PRIMARY KEY, at TEXT DEFAULT CURRENT_TIMESTAMP, day TEXT, path TEXT, lang TEXT, visitor TEXT, referrer TEXT);
CREATE INDEX IF NOT EXISTS idx_pv_day ON pageviews(day);
CREATE TABLE IF NOT EXISTS events (id INTEGER PRIMARY KEY, at TEXT DEFAULT CURRENT_TIMESTAMP, day TEXT, type TEXT, label TEXT);
CREATE INDEX IF NOT EXISTS idx_ev_day ON events(day);
CREATE TABLE IF NOT EXISTS activity (id INTEGER PRIMARY KEY, at TEXT DEFAULT CURRENT_TIMESTAMP, action TEXT, detail TEXT);
`);

const J = (v) => JSON.stringify(v);
const P = (s, d = null) => { try { return s == null ? d : JSON.parse(s); } catch { return d; } };

function getSetting(key, def) { const r = db.prepare('SELECT value FROM settings WHERE key=?').get(key); return r ? P(r.value, def) : def; }
function setSetting(key, value) { db.prepare('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(key, J(value)); }
function log(action, detail = '') { db.prepare('INSERT INTO activity(action,detail) VALUES(?,?)').run(action, String(detail).slice(0, 500)); }

module.exports = { db, J, P, getSetting, setSetting, log };
