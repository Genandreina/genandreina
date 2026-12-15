'use strict';
const { db, J, P, getSetting, log } = require('./db');
const A = require('./availability');
const U = require('./util');
const content = require('./content');
const { t } = require('./ui');
const { notifyNewAppointment } = require('./notify');
const cfg = require('./config');

const settings = () => A.mergeBooking(getSetting('booking', {}));
const STATUSES = ['pending', 'confirmed', 'rejected', 'rescheduled', 'cancelled', 'completed', 'no_show'];
const REF_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function newRef(date) {
  for (let i = 0; i < 20; i++) {
    let r = ''; for (let k = 0; k < 4; k++) r += REF_CHARS[Math.floor(Math.random() * REF_CHARS.length)];
    const ref = `GA-${date.slice(2, 4)}${date.slice(5, 7)}-${r}`;
    if (!db.prepare('SELECT 1 FROM appointments WHERE ref=?').get(ref)) return ref;
  }
  return 'GA-' + U.token(4).toUpperCase();
}

function calendar(mode, zone, ym, now) {
  const s = settings(); const today = U.todayLocal(now);
  const { first, last } = A.monthRange(ym);
  const data = A.loadData(db, first, last);
  const days = []; for (let d = first; d <= last; d = U.addDays(d, 1)) days.push(A.dayInfo(d, mode, zone, data, s, today));
  const maxDate = U.addDays(today, s.horizon_days);
  return { month: ym, today, days, min_date: A.minBookableDate(today, data.holidays, s.notice_business_days), max_month: maxDate.slice(0, 7), tz: cfg.TZ };
}
function slots(mode, zone, date, now) {
  const s = settings(); const today = U.todayLocal(now);
  const data = A.loadData(db, date, date);
  if (A.dayInfo(date, mode, zone, data, s, today).status !== 'available') return [];
  return A.slotsFor(date, mode, zone, data, s).slots;
}

function waText(a, lang) {
  const sv = content.get('services').items.find((x) => x.slug === a.briefing?.service);
  const zone = settings().zones.find((z) => z.id === a.zone);
  const date = new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : 'es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(U.toUTC(a.date));
  return t('bk.wa_msg', lang, { name: a.name, company: a.company || '—', date, time: a.start, mode: t('bk.mode.' + a.mode, lang), zone: zone ? zone.name : '—', service: sv ? U.tr(sv.title, lang) : '—', ref: a.ref });
}
function waUrl(a, lang) {
  const num = String(content.get('site').contact.whatsapp).replace(/\D/g, '');
  return `https://wa.me/${num}?text=${encodeURIComponent(waText(a, lang))}`;
}
const publicView = (r) => ({ ref: r.ref, mode: r.mode, date: r.date, start: r.start, end: r.end, zone: r.zone, status: r.status, name: r.name, company: r.company, briefing: { service: P(r.briefing, {}).service } });

const REQ = ['name', 'email', 'phone', 'country', 'service', 'description'];
function validate(b) {
  const e = {};
  const name = U.clip(b.name, 120), email = U.clip(b.email, 200).toLowerCase(), phone = String(b.phone || '').replace(/[\s().-]/g, '');
  if (name.length < 2) e.name = 1;
  if (!U.isEmail(email)) e.email = 1;
  if (!/^\d{6,14}$/.test(phone)) e.phone = 1;
  if (!/^\d{1,4}$/.test(String(b.phone_prefix || ''))) e.phone_prefix = 1;
  if (!/^[A-Z]{2}$/.test(String(b.country || ''))) e.country = 1;
  if (!U.clip(b.service, 80)) e.service = 1;
  if (U.clip(b.description, 3000).length < 10) e.description = 1;
  if (b.consent !== true && b.consent !== 'true' && b.consent !== 'on') e.consent = 1;
  if (!['video', 'presencial'].includes(b.mode)) e.mode = 1;
  if (b.mode === 'presencial' && !settings().zones.some((z) => z.id === b.zone)) e.zone = 1;
  if (!U.validDate(b.date)) e.date = 1;
  if (!U.validTime(b.time)) e.time = 1;
  return e;
}

/** Crea la solicitud de forma atómica. Devuelve {ok,...} o {error,...}. */
function createRequest(b, { ip, now } = {}) {
  const errors = validate(b);
  if (Object.keys(errors).length) return { error: 'validation', errors };
  const s = settings(); const today = U.todayLocal(now);
  const email = U.clip(b.email, 200).toLowerCase(), phone = String(b.phone).replace(/\D/g, ''), prefix = String(b.phone_prefix);
  const digits = prefix + phone;
  const brief = {};
  for (const k of ['service', 'plan', 'website', 'socials', 'situation', 'from_zero', 'audience', 'goals', 'needs', 'problems', 'budget', 'start_date', 'description', 'extra']) brief[k] = U.clip(b[k], 3000);
  brief.platforms = Array.isArray(b.platforms) ? b.platforms.slice(0, 12).map((x) => U.clip(x, 40)) : [];
  const end = U.hhmm(U.mins(b.time) + s.duration);
  const zone = b.mode === 'presencial' ? b.zone : null;

  const tx = db.transaction(() => {
    const data = A.loadData(db, b.date, b.date);
    if (!A.isSlotBookable(b.date, b.time, b.mode, zone, data, s, today)) return { error: 'slot_taken' };
    // primera valoración gratuita: una por persona/empresa salvo autorización de la propietaria
    const lead = db.prepare('SELECT * FROM leads WHERE email_norm=?').get(email);
    if (!(lead && lead.allow_free_repeat)) {
      const dup = db.prepare("SELECT 1 FROM appointments WHERE kind='first_free' AND status NOT IN ('rejected','cancelled') AND (email_norm=? OR phone_digits=?)").get(email, digits);
      if (dup) return { error: 'duplicate_free' };
    } else db.prepare('UPDATE leads SET allow_free_repeat=0 WHERE id=?').run(lead.id);
    const ref = newRef(b.date), token = U.token(16);
    const leadId = upsertLead({ name: U.clip(b.name, 120), company: U.clip(b.company, 120), email, phone: `+${prefix} ${phone}`, brief, source: 'booking' });
    const info = db.prepare(`INSERT INTO appointments(ref,status,kind,mode,date,start,end,zone,name,company,email,email_norm,phone_prefix,phone,phone_digits,country,lang,briefing,public_token,lead_id,ip_hash,consent_at,history)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,datetime('now'),?)`).run(ref, 'pending', 'first_free', b.mode, b.date, b.time, end, zone, U.clip(b.name, 120), U.clip(b.company, 120), U.clip(b.email, 200), email, prefix, phone, digits, b.country, b.lang === 'en' ? 'en' : 'es', J(brief), token, leadId, U.sha256((ip || '') + cfg.SECRET).slice(0, 16), J([{ at: new Date().toISOString(), event: 'created' }]));
    return { ok: true, id: info.lastInsertRowid, ref, token };
  });
  let r; try { r = tx.immediate(); } catch (e) { if (/UNIQUE/.test(String(e.message))) return { error: 'slot_taken' }; throw e; }
  if (!r.ok) return r;
  const a = getById(r.id);
  log('appointment.created', a.ref);
  notifyNewAppointment(a).catch((e) => console.error('notify error', e.message)); // no bloquea ni simula: registra el resultado real
  return { ok: true, ref: r.ref, token: r.token, appointment: publicView(a), whatsapp_url: waUrl(a, a.lang) };
}

function upsertLead({ name, company, email, phone, brief, source }) {
  const ex = db.prepare('SELECT * FROM leads WHERE email_norm=?').get(email);
  const socials = [brief?.website, brief?.socials].filter(Boolean).join(' · ');
  if (ex) { db.prepare("UPDATE leads SET name=COALESCE(NULLIF(?,''),name), company=COALESCE(NULLIF(?,''),company), phone=COALESCE(NULLIF(?,''),phone), updated_at=datetime('now') WHERE id=?").run(name, company, phone, ex.id); return ex.id; }
  const stage = source === 'booking' ? 'first_assessment' : 'new';
  return db.prepare('INSERT INTO leads(name,company,email,email_norm,phone,stage,source,socials,needs,services,budget) VALUES(?,?,?,?,?,?,?,?,?,?,?)').run(name, company, email, email, phone, stage, source, socials, brief ? [brief.needs, brief.goals].filter(Boolean).join(' | ') : '', brief?.service || '', brief?.budget || '').lastInsertRowid;
}

function getById(id) {
  const r = db.prepare('SELECT * FROM appointments WHERE id=?').get(id); if (!r) return null;
  return { ...r, briefing: P(r.briefing, {}), history: P(r.history, []) };
}
function getByRef(ref) { const r = db.prepare('SELECT id FROM appointments WHERE ref=?').get(ref); return r ? getById(r.id) : null; }

module.exports = { settings, calendar, slots, createRequest, waText, waUrl, getById, getByRef, upsertLead, STATUSES, publicView };
