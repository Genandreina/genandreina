'use strict';
// Motor de disponibilidad. Funciones puras sobre datos cargados; la carga desde la BD está al final.
const { addDays, isWeekend, mins, hhmm, toUTC, fromUTC } = require('./util');

const DEFAULT_BOOKING = {
  duration: 30, step: 15, notice_business_days: 3, horizon_days: 120,
  video: { start: '10:00', end: '16:00', gap: 15 },
  presencial: { start: '14:00', end: '16:00', travel_gap: 60, same_zone_gap: 15 },
  zones: [
    { id: 'los-cristianos', name: 'Los Cristianos' },
    { id: 'la-camella', name: 'La Camella' },
    { id: 'valle-san-lorenzo', name: 'Valle San Lorenzo' },
  ],
  max_free_first: 1,
};
const ACTIVE = ['pending', 'confirmed', 'rescheduled']; // estados que ocupan agenda

const mergeBooking = (b) => ({ ...DEFAULT_BOOKING, ...(b || {}), video: { ...DEFAULT_BOOKING.video, ...(b?.video || {}) }, presencial: { ...DEFAULT_BOOKING.presencial, ...(b?.presencial || {}) } });

const isHoliday = (d, data) => data.holidays.has(d);

/** n-ésimo día hábil posterior a hoy (hoy NO cuenta). Hábil = lunes-viernes y no festivo. */
function minBookableDate(today, holidays, n = 3) {
  let d = today, c = 0;
  while (c < n) { d = addDays(d, 1); if (!isWeekend(d) && !holidays.has(d)) c++; }
  return d;
}

function gapBetween(a, b, s) {
  if (a.mode === 'presencial' || b.mode === 'presencial') {
    if (a.mode === 'presencial' && b.mode === 'presencial' && a.zone === b.zone) return s.presencial.same_zone_gap;
    return s.presencial.travel_gap; // desplazamiento en transporte público
  }
  return s.video.gap;
}

/** ¿Choca la cita candidata con alguna ocupada, respetando márgenes? */
function conflicts(cand, appts, blocks, s) {
  for (const a of appts) {
    const g = gapBetween(cand, a, s);
    if (cand.s < mins(a.end) + g && mins(a.start) < cand.e + g) return 'appt';
  }
  for (const b of blocks) {
    const bs = b.start ? mins(b.start) : 0, be = b.end ? mins(b.end) : 24 * 60;
    if (cand.s < be && bs < cand.e) return 'block';
  }
  return null;
}

function windowFor(date, mode, data, s) {
  const r = data.rules.get(date);
  if (mode === 'video') return { start: r?.video_start || s.video.start, end: r?.video_end || s.video.end };
  return { start: r?.pres_start || s.presencial.start, end: r?.pres_end || s.presencial.end };
}

function slotsFor(date, mode, zone, data, s) {
  const w = windowFor(date, mode, data, s);
  const appts = (data.appts.get(date) || []).filter((a) => ACTIVE.includes(a.status));
  const blocks = data.blocks.get(date) || [];
  const out = [];
  let blockedBy = 0, takenBy = 0, total = 0;
  for (let t = mins(w.start); t + s.duration <= mins(w.end); t += s.step) {
    total++;
    const cand = { s: t, e: t + s.duration, mode, zone: mode === 'presencial' ? zone : null };
    const c = conflicts(cand, appts, blocks, s);
    if (c === 'block') blockedBy++; else if (c === 'appt') takenBy++; else out.push(hhmm(t));
  }
  return { slots: out, total, blockedBy, takenBy };
}

/** Estado de un día para el calendario de una modalidad concreta. */
function dayInfo(date, mode, zone, data, s, today) {
  const min = minBookableDate(today, data.holidays, s.notice_business_days);
  const max = addDays(today, s.horizon_days);
  const base = { date };
  if (date === today) return { ...base, status: 'today' };
  if (date < today) return { ...base, status: 'past' };
  if (isWeekend(date)) return { ...base, status: 'weekend' };
  if (data.holidays.has(date)) return { ...base, status: 'holiday', label: data.holidays.get(date) };
  if (date < min) return { ...base, status: 'too_soon' };
  if (date > max) return { ...base, status: 'too_far' };
  const r = data.rules.get(date);
  const rmode = r?.mode || 'both';
  if (rmode === 'closed') return { ...base, status: 'blocked', label: r?.note || '' };
  if (rmode !== 'both' && rmode !== mode) return { ...base, status: 'mode_unavailable' };
  const { slots, total, blockedBy, takenBy } = slotsFor(date, mode, zone, data, s);
  if (slots.length) return { ...base, status: 'available', count: slots.length };
  if (takenBy > 0) return { ...base, status: 'full' };
  if (blockedBy > 0 || total === 0) return { ...base, status: 'blocked' };
  return { ...base, status: 'full' };
}

/** ¿Se puede reservar exactamente este hueco? (re-validación en servidor) */
function isSlotBookable(date, start, mode, zone, data, s, today) {
  const info = dayInfo(date, mode, zone, data, s, today);
  if (info.status !== 'available') return false;
  return slotsFor(date, mode, zone, data, s).slots.includes(start);
}

// ---- carga desde BD ----
function loadData(db, from, to) {
  const holidays = new Map(db.prepare('SELECT date,name FROM holidays').all().map((h) => [h.date, h.name]));
  const rules = new Map(db.prepare('SELECT * FROM day_rules WHERE date BETWEEN ? AND ?').all(from, to).map((r) => [r.date, r]));
  const blocks = new Map(), appts = new Map();
  for (const b of db.prepare('SELECT * FROM blocks WHERE date BETWEEN ? AND ?').all(from, to)) { (blocks.get(b.date) || blocks.set(b.date, []).get(b.date)).push(b); }
  for (const a of db.prepare("SELECT id,date,start,end,mode,zone,status FROM appointments WHERE date BETWEEN ? AND ? AND status IN ('pending','confirmed','rescheduled')").all(from, to)) { (appts.get(a.date) || appts.set(a.date, []).get(a.date)).push(a); }
  return { holidays, rules, blocks, appts };
}

function monthRange(ym) { // 'YYYY-MM'
  const [y, m] = ym.split('-').map(Number);
  const first = `${ym}-01`;
  const last = fromUTC(new Date(Date.UTC(y, m, 0)));
  return { first, last };
}

module.exports = { DEFAULT_BOOKING, ACTIVE, mergeBooking, minBookableDate, slotsFor, dayInfo, isSlotBookable, loadData, monthRange, gapBetween, isHoliday };
