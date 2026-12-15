'use strict';
// Notificaciones REALES. Si una integración no está configurada se registra como "no configurada": nunca se simula un envío.
const nodemailer = require('nodemailer');
const cfg = require('./config');
const { db, getSetting } = require('./db');
const content = require('./content');
const { esc } = require('./util');

const smtpOK = () => !!(cfg.SMTP.host && cfg.SMTP.user && cfg.SMTP.pass);
const waOK = () => !!(cfg.WA.token && cfg.WA.phoneId);
let transport;
const mailer = () => transport || (transport = nodemailer.createTransport({ host: cfg.SMTP.host, port: cfg.SMTP.port, secure: cfg.SMTP.secure || cfg.SMTP.port === 465, auth: { user: cfg.SMTP.user, pass: cfg.SMTP.pass } }));

function record(type, ref, channel, status, detail) {
  db.prepare('INSERT INTO notifications(type,ref,channel,status,detail) VALUES(?,?,?,?,?)').run(type, ref || '', channel, status, String(detail || '').slice(0, 400));
}
const ownerEmail = () => content.get('site').contact.email;

async function sendEmail({ to, subject, text, html, type = 'email', ref = '' }) {
  if (!smtpOK()) { record(type, ref, 'email', 'not_configured', 'SMTP no configurado (SMTP_HOST/SMTP_USER/SMTP_PASS)'); return { ok: false, reason: 'not_configured' }; }
  try { await mailer().sendMail({ from: cfg.SMTP.from, to, subject, text, html }); record(type, ref, 'email', 'sent', to); return { ok: true }; }
  catch (e) { record(type, ref, 'email', 'failed', e.message); return { ok: false, reason: e.message }; }
}

const clean = (s) => String(s || '—').replace(/[\r\n\t]+/g, ' ').replace(/ {2,}/g, ' ').slice(0, 120) || '—';
async function sendWhatsApp({ params, text, type = 'whatsapp', ref = '' }) {
  if (!waOK()) { record(type, ref, 'whatsapp', 'not_configured', 'WhatsApp Business Cloud API no configurada (WA_CLOUD_TOKEN/WA_PHONE_NUMBER_ID)'); return { ok: false, reason: 'not_configured' }; }
  const body = { messaging_product: 'whatsapp', to: cfg.WA.to };
  if (cfg.WA.template) Object.assign(body, { type: 'template', template: { name: cfg.WA.template, language: { code: cfg.WA.lang }, components: [{ type: 'body', parameters: params.map((p) => ({ type: 'text', text: clean(p) })) }] } });
  else Object.assign(body, { type: 'text', text: { body: text, preview_url: false } }); // solo llega si hay una ventana de 24 h abierta
  try {
    const r = await fetch(`https://graph.facebook.com/v21.0/${cfg.WA.phoneId}/messages`, { method: 'POST', headers: { Authorization: `Bearer ${cfg.WA.token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(15000) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { record(type, ref, 'whatsapp', 'failed', j?.error?.message || `HTTP ${r.status}`); return { ok: false, reason: j?.error?.message || r.status }; }
    record(type, ref, 'whatsapp', 'sent', cfg.WA.to); return { ok: true };
  } catch (e) { record(type, ref, 'whatsapp', 'failed', e.message); return { ok: false, reason: e.message }; }
}

async function notifyNewAppointment(a) {
  record('appointment', a.ref, 'panel', 'sent', 'Solicitud registrada en el panel');
  const link = `${cfg.BASE_URL}/admin/#/agenda/${a.id}`;
  const modeTxt = a.mode === 'video' ? 'Videollamada' : `Presencial (${a.zone})`;
  const lines = [`Nueva solicitud de valoración — ${a.ref}`, `Cliente: ${a.name}`, `Empresa: ${a.company || '—'}`, `Teléfono: +${a.phone_prefix} ${a.phone}`, `Correo: ${a.email}`, `Fecha: ${a.date}  Hora: ${a.start}`, `Modalidad: ${modeTxt}`, `Servicio: ${a.briefing.service || '—'}`, `Briefing completo (requiere iniciar sesión): ${link}`];
  const html = `<p>${lines.map(esc).join('<br>')}</p>`;
  const tasks = [sendEmail({ to: ownerEmail(), subject: `Nueva solicitud ${a.ref} — ${a.name}`, text: lines.join('\n'), html, type: 'appointment', ref: a.ref })];
  tasks.push(sendWhatsApp({ type: 'appointment', ref: a.ref, text: lines.join('\n'), params: [a.name, a.company, `${a.date} ${a.start}`, modeTxt, `+${a.phone_prefix} ${a.phone}`, a.ref, link] }));
  return Promise.allSettled(tasks);
}
async function notifyMessage(m) {
  record('message', String(m.id), 'panel', 'sent', 'Mensaje guardado en el panel');
  const link = `${cfg.BASE_URL}/admin/#/mensajes`;
  const text = `Nuevo mensaje de contacto\nDe: ${m.name} <${m.email}>\nTel: ${m.phone || '—'}\n${m.subject ? 'Asunto: ' + m.subject + '\n' : ''}\n${m.message}\n\n${link}`;
  // WhatsApp automatico solo para citas (plantilla especifica); los mensajes de contacto llegan por correo y panel.
  return Promise.allSettled([sendEmail({ to: ownerEmail(), subject: `Nuevo mensaje de ${m.name}`, text, html: `<p>${esc(text).replace(/\n/g, '<br>')}</p>`, type: 'message', ref: String(m.id) })]);
}

function status() {
  return { smtp: smtpOK(), whatsapp_cloud: waOK(), whatsapp_template: !!cfg.WA.template, turnstile: !!(cfg.TURNSTILE.site && cfg.TURNSTILE.secret) };
}
module.exports = { sendEmail, sendWhatsApp, notifyNewAppointment, notifyMessage, record, status, smtpOK, waOK };
