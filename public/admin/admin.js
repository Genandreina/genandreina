'use strict';
/* GENANDREINA — panel de propietaria (núcleo: utilidades, acceso, estructura, formularios y medios) */
const ADM = (window.ADM = { routes: {}, csrf: '', owner: null, modules: {} });
const $ = (s, r = document) => r.querySelector(s);
function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'html') e.innerHTML = v; else if (k === 'value') e.value = v; else if (v === true) e.setAttribute(k, ''); else e.setAttribute(k, v);
  }
  for (const c of kids.flat(Infinity)) { if (c == null || c === false) continue; e.append(c.nodeType ? c : document.createTextNode(String(c))); }
  return e;
}
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function toast(msg, bad) { const t = h('div', { class: 'toast' + (bad ? ' bad' : ''), role: 'status' }, msg); $('#toasts').append(t); setTimeout(() => t.remove(), bad ? 7000 : 3500); }
async function api(method, url, body, opts = {}) {
  const init = { method, headers: {}, credentials: 'same-origin' };
  if (ADM.csrf) init.headers['X-CSRF-Token'] = ADM.csrf;
  if (body instanceof FormData) init.body = body; else if (body !== undefined) { init.headers['Content-Type'] = 'application/json'; init.body = JSON.stringify(body); }
  const r = await fetch('/api/admin' + url, init);
  const ct = r.headers.get('content-type') || '';
  const data = ct.includes('json') ? await r.json().catch(() => ({})) : null;
  if (r.status === 401 && !opts.noAuthRedirect) { ADM.csrf = ''; boot(); throw new Error('Sesión caducada'); }
  if (r.status === 403 && data && data.error === 'must_change') { mustChange(); throw new Error('Cambia tu contraseña'); }
  if (!r.ok) { const e = new Error((data && data.error) || `Error ${r.status}`); e.status = r.status; throw e; }
  return data;
}
const run = async (fn) => { try { return await fn(); } catch (e) { toast(e.message, true); } };
const fmtDate = (d) => { if (!d) return '—'; const p = String(d).slice(0, 10).split('-'); return `${p[2]}/${p[1]}/${p[0]}`; };
const fmtDT = (s) => { if (!s) return '—'; const d = new Date(String(s).replace(' ', 'T') + (String(s).includes('Z') || String(s).includes('+') ? '' : 'Z')); return isNaN(d) ? s : d.toLocaleString('es-ES', { timeZone: 'Atlantic/Canary', dateStyle: 'short', timeStyle: 'short' }); };
const dayName = (d) => new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(d + 'T00:00:00Z'));
const STATUS = { pending: 'Pendiente de confirmación', confirmed: 'Confirmada', rejected: 'Rechazada', rescheduled: 'Reprogramada', cancelled: 'Cancelada', completed: 'Completada', no_show: 'Cliente no presentado' };
const pill = (s, txt) => h('span', { class: 'pill ' + s }, txt || STATUS[s] || s);
const tr = (v) => (v && typeof v === 'object' ? v.es || v.en || '' : v || '');
const get = (o, p) => p.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
function modal(title, body, { wide } = {}) {
  const bg = h('div', { class: 'modal-bg', onclick: (e) => e.target === bg && close() });
  const close = () => { bg.remove(); document.removeEventListener('keydown', esc2); };
  const esc2 = (e) => e.key === 'Escape' && close();
  document.addEventListener('keydown', esc2);
  bg.append(h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': title }, h('div', { class: 'row' }, h('h2', { class: 'grow' }, title), h('button', { class: 'btn s g', onclick: close, 'aria-label': 'Cerrar' }, '✕')), body));
  document.body.append(bg); const f = bg.querySelector('input,textarea,select,button.btn'); f && f.focus(); return { close, el: bg };
}
const file = (url) => (url ? h('a', { href: url, target: '_blank', rel: 'noopener' }, url.split('/').pop()) : '—');

// ============================================================ ACCESO
const root = $('#app');
function loginShell(...kids) { root.replaceChildren(h('main', { class: 'login' }, h('div', { class: 'logo', html: '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="30" fill="none" stroke="currentColor"/><text x="32" y="41" text-anchor="middle" font-family="Georgia,serif" font-style="italic" font-size="28" fill="currentColor">GG</text></svg>' }), h('h1', {}, 'Acceso de propietaria'), ...kids)); }
async function boot() {
  const s = await fetch('/api/admin/session', { credentials: 'same-origin' }).then((r) => r.json()).catch(() => null);
  if (!s) return loginShell(h('p', { class: 'bad' }, 'No se puede conectar con el servidor.'));
  const hash = location.hash;
  if (hash.startsWith('#/reset')) return resetView(new URLSearchParams(hash.split('?')[1] || '').get('token'));
  if (s.authenticated) { ADM.csrf = s.csrf; ADM.owner = s.owner; if (s.owner.must_change) return mustChange(); return app(); }
  if (s.stage === 'pwd') return s.needs_2fa_setup ? setup2fa() : twoFA();
  if (!s.owner_exists) return loginShell(h('div', { class: 'alert' }, 'Todavía no existe la cuenta de propietaria. En el servidor ejecuta ', h('code', {}, 'npm run owner:create'), ' (consulta docs/INSTALACION.md).'));
  loginView();
}
function loginView(msg) {
  const email = h('input', { type: 'email', id: 'em', autocomplete: 'username', required: true, value: '' }), pw = h('input', { type: 'password', id: 'pw', autocomplete: 'current-password', required: true });
  const err = h('p', { class: 'bad', role: 'alert' }, msg || '');
  const form = h('form', { onsubmit: async (e) => { e.preventDefault(); err.textContent = ''; try { const r = await api('POST', '/login', { email: email.value, password: pw.value }, { noAuthRedirect: true }); r.next === '2fa' ? twoFA() : setup2fa(); } catch (x) { err.textContent = x.message; pw.value = ''; } } },
    h('div', { class: 'f' }, h('label', { for: 'em' }, 'Correo electrónico'), email), h('div', { class: 'f' }, h('label', { for: 'pw' }, 'Contraseña'), pw), err,
    h('button', { class: 'btn p', type: 'submit', style: 'width:100%;justify-content:center' }, 'Entrar'),
    h('p', { class: 'center small' }, h('a', { href: '#', onclick: (e) => { e.preventDefault(); forgotView(); } }, '¿Has olvidado la contraseña?'), ' · ', h('a', { href: '/' }, 'Volver a la web')));
  loginShell(form); email.focus();
}
function twoFA() {
  const code = h('input', { id: 'cd', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: 14, required: true, 'aria-describedby': 'cdh' }); const err = h('p', { class: 'bad', role: 'alert' });
  loginShell(h('form', { onsubmit: async (e) => { e.preventDefault(); try { const r = await api('POST', '/login/2fa', { code: code.value }, { noAuthRedirect: true }); ADM.csrf = r.csrf; boot(); } catch (x) { err.textContent = x.message; } } },
    h('p', {}, 'Introduce el código de 6 dígitos de tu aplicación de autenticación, o un código de recuperación.'), h('div', { class: 'f' }, h('label', { for: 'cd' }, 'Código'), code, h('span', { id: 'cdh', class: 'hint' }, 'Los códigos de recuperación tienen el formato XXXXX-XXXXX y solo sirven una vez.')), err,
    h('button', { class: 'btn p', style: 'width:100%;justify-content:center' }, 'Verificar'), h('p', { class: 'center small' }, h('a', { href: '#', onclick: async (e) => { e.preventDefault(); await api('POST', '/logout', {}, { noAuthRedirect: true }); loginView(); } }, 'Cancelar')))); code.focus();
}
async function setup2fa() {
  let d; try { d = await api('POST', '/2fa/setup', {}, { noAuthRedirect: true }); } catch (x) { return loginView(x.message); }
  const code = h('input', { id: 'cd', inputmode: 'numeric', maxlength: 7, required: true, autocomplete: 'one-time-code' }); const err = h('p', { class: 'bad', role: 'alert' });
  loginShell(h('form', { onsubmit: async (e) => { e.preventDefault(); try { const r = await api('POST', '/2fa/enable', { code: code.value }, { noAuthRedirect: true }); ADM.csrf = r.csrf; showRecovery(r.recovery_codes, () => boot()); } catch (x) { err.textContent = x.message; } } },
    h('p', {}, 'Para proteger tu panel hay que activar la verificación en dos pasos. Escanea el código QR con Google Authenticator, Microsoft Authenticator, 1Password o similar.'),
    h('img', { class: 'qr', src: d.qr, width: 220, height: 220, alt: 'Código QR para la aplicación de autenticación' }), h('p', { class: 'small center' }, 'Si no puedes escanearlo, introduce esta clave manualmente: ', h('code', {}, d.secret)),
    h('div', { class: 'f' }, h('label', { for: 'cd' }, 'Código de 6 dígitos para confirmar'), code), err, h('button', { class: 'btn p', style: 'width:100%;justify-content:center' }, 'Activar y entrar')));
}
function showRecovery(codes, done) {
  loginShell(h('div', {}, h('div', { class: 'alert' }, h('b', {}, 'Guarda estos códigos de recuperación. '), 'Solo se muestran una vez. Cada uno sirve una vez si pierdes el móvil. Guárdalos en un lugar seguro (no en este ordenador sin cifrar).'),
    h('div', { class: 'recovery' }, codes.map((c) => h('span', {}, c))), h('p', { class: 'row mt' }, h('button', { class: 'btn', onclick: () => { navigator.clipboard.writeText(codes.join('\n')); toast('Copiados'); } }, 'Copiar'), h('button', { class: 'btn', onclick: () => { const w = window.open('', '_blank'); w.document.write('<pre style="font:18px monospace">GENANDREINA — códigos de recuperación\n\n' + codes.join('\n') + '</pre>'); w.print(); } }, 'Imprimir'), h('button', { class: 'btn p', onclick: done }, 'Los he guardado, continuar'))));
}
function forgotView() {
  const email = h('input', { type: 'email', required: true, id: 'fe' }); const msg = h('div', {});
  loginShell(h('form', { onsubmit: async (e) => { e.preventDefault(); const r = await api('POST', '/forgot', { email: email.value }, { noAuthRedirect: true }).catch((x) => ({ error: x.message })); msg.replaceChildren(r.error ? h('p', { class: 'bad' }, r.error) : r.email_configured ? h('div', { class: 'alert ok' }, 'Si el correo es el de la propietaria, recibirás un enlace para elegir una nueva contraseña (caduca en 1 hora).') : h('div', { class: 'alert' }, 'El envío de correo no está configurado en este servidor. Restablece la contraseña desde la consola del servidor con ', h('code', {}, 'npm run owner:reset-password'), ', o usa tu código de recuperación si aún puedes entrar.')); } },
    h('p', {}, 'Te enviaremos un enlace al correo de la propietaria. Tu verificación en dos pasos seguirá siendo necesaria.'), h('div', { class: 'f' }, h('label', { for: 'fe' }, 'Correo electrónico'), email), h('button', { class: 'btn p' }, 'Enviar enlace'), msg, h('p', { class: 'center small' }, h('a', { href: '#', onclick: (e) => { e.preventDefault(); loginView(); } }, 'Volver')))); email.focus();
}
function resetView(tk) {
  const pw = h('input', { type: 'password', id: 'np', autocomplete: 'new-password', required: true }), err = h('p', { class: 'bad', role: 'alert' });
  loginShell(h('form', { onsubmit: async (e) => { e.preventDefault(); try { await api('POST', '/reset', { token: tk, password: pw.value }, { noAuthRedirect: true }); location.hash = ''; loginView('Contraseña cambiada. Ya puedes entrar.'); } catch (x) { err.textContent = x.message; } } },
    h('p', {}, 'Elige una nueva contraseña (mínimo 12 caracteres, con mayúsculas, minúsculas y números).'), h('div', { class: 'f' }, h('label', { for: 'np' }, 'Nueva contraseña'), pw), err, h('button', { class: 'btn p' }, 'Guardar')));
}
function mustChange() {
  const a = h('input', { type: 'password', id: 'cp', autocomplete: 'current-password', required: true }), b = h('input', { type: 'password', id: 'np', autocomplete: 'new-password', required: true }), err = h('p', { class: 'bad', role: 'alert' });
  loginShell(h('form', { onsubmit: async (e) => { e.preventDefault(); try { await api('POST', '/password', { current: a.value, password: b.value }, { noAuthRedirect: true }); toast('Contraseña actualizada'); boot(); } catch (x) { err.textContent = x.message; } } },
    h('div', { class: 'alert' }, 'Por seguridad debes cambiar la contraseña inicial antes de continuar.'), h('div', { class: 'f' }, h('label', { for: 'cp' }, 'Contraseña actual'), a), h('div', { class: 'f' }, h('label', { for: 'np' }, 'Nueva contraseña (mín. 12, con mayúsculas, minúsculas y números)'), b), err, h('button', { class: 'btn p' }, 'Cambiar contraseña')));
}

// ============================================================ ESTRUCTURA
const NAV = [
  ['Resumen general', 'resumen'], ['Mi web', 'web'], ['Agenda', 'agenda', 'pending'], ['Solicitudes de contacto', 'mensajes', 'new_messages'], ['Notificaciones', 'notificaciones', 'unseen_notifications'], ['Portafolio', 'portafolio'], ['Blog', 'blog'],
  ['Servicios', 'servicios'], ['Planes', 'planes'], ['Clientes potenciales', 'crm', 'leads_open'], ['grp', 'Gestión interna (módulos opcionales)'], ['Presupuestos', 'presupuestos', null, 'budgets'], ['Documentos', 'documentos', null, 'documents'], ['Producción', 'produccion', null, 'production'], ['Finanzas', 'finanzas', null, 'income'],
  ['grp', 'Sistema'], ['Estadísticas', 'estadisticas'], ['Copias de seguridad', 'copias'], ['Configuración', 'ajustes'],
];
async function app() {
  const settings = await api('GET', '/settings'); ADM.modules = settings.modules; ADM.settings = settings;
  root.replaceChildren(h('div', { class: 'shell' }, h('aside', { class: 'side', id: 'side', 'aria-label': 'Menú del panel' }), h('div', { class: 'main' }, h('div', { class: 'top' }, h('button', { class: 'btn s menu-btn', 'aria-label': 'Abrir menú', onclick: () => $('#side').classList.toggle('open') }, '☰'), searchBox(), h('a', { class: 'btn s g', href: '/?preview=1', target: '_blank', rel: 'noopener' }, 'Ver web (borradores)'), h('button', { class: 'btn s g', onclick: async () => { await api('POST', '/logout', {}); ADM.csrf = ''; boot(); } }, 'Cerrar sesión')), h('div', { class: 'content', id: 'view', tabindex: '-1' }))));
  renderNav(); route(); window.addEventListener('hashchange', route);
}
async function renderNav() {
  let c = {}; try { c = await api('GET', '/dashboard'); } catch {}
  const cur = (location.hash.slice(2) || 'resumen').split('/')[0];
  $('#side').replaceChildren(h('div', { class: 'brand' }, 'GENANDREINA'), ...NAV.map((n) => n[0] === 'grp' ? h('div', { class: 'grp' }, n[1]) : h('a', { href: '#/' + n[1], class: (n[1] === cur ? 'on ' : '') + (n[3] && !ADM.modules[n[3]] ? 'off' : ''), 'aria-current': n[1] === cur ? 'page' : null }, n[0], n[2] && c[n[2]] ? h('span', { class: 'badge' }, c[n[2]]) : n[3] && !ADM.modules[n[3]] ? h('span', { class: 'small' }, 'off') : '')));
}
function searchBox() {
  const inp = h('input', { type: 'search', placeholder: 'Buscar citas, mensajes, clientes…', 'aria-label': 'Buscador interno' }), box = h('div', { class: 'results', hidden: true }); let t;
  inp.addEventListener('input', () => { clearTimeout(t); t = setTimeout(async () => { if (inp.value.trim().length < 3) return (box.hidden = true); const r = await api('GET', '/search?q=' + encodeURIComponent(inp.value.trim())).catch(() => []); box.hidden = false; box.replaceChildren(...(r.length ? r.map((x) => h('a', { href: x.link, onclick: () => (box.hidden = true) }, h('small', { class: 'muted' }, x.type + ' · '), x.label)) : [h('a', {}, 'Sin resultados')])); }, 250); });
  document.addEventListener('click', (e) => { if (!e.target.closest('.search')) box.hidden = true; });
  return h('div', { class: 'search' }, inp, box);
}
function route() {
  const parts = (location.hash.slice(2) || 'resumen').split('?')[0].split('/'); const fn = ADM.routes[parts[0]]; const v = $('#view'); if (!v) return;
  $('#side') && $('#side').classList.remove('open'); renderNav();
  v.replaceChildren(h('p', { class: 'muted' }, 'Cargando…')); Promise.resolve(fn ? fn(v, parts.slice(1)) : v.replaceChildren(h('h1', {}, 'No encontrado'))).catch((e) => v.replaceChildren(h('div', { class: 'alert bad' }, e.message))); window.scrollTo(0, 0);
}
const setView = (...n) => $('#view').replaceChildren(...n.flat());
const moduleOff = (name, mods) => h('div', { class: 'card' }, h('h2', {}, name), h('div', { class: 'alert' }, 'Este módulo está desactivado para mantener el panel sencillo. Actívalo cuando lo necesites.'), h('button', { class: 'btn p', onclick: () => run(async () => { const m = { ...ADM.modules }; mods.forEach((k) => (m[k] = true)); await api('PUT', '/settings', { modules: m }); ADM.modules = m; toast('Módulo activado'); route(); }) }, 'Activar módulo'));

// ============================================================ RESUMEN
ADM.routes.resumen = async (v) => {
  const d = await api('GET', '/dashboard'); const it = await api('GET', '/integrations');
  const warn = [];
  if (!d.indexing) warn.push(['La web está oculta a Google (indexación desactivada). Actívala en Configuración cuando esté lista para publicarse.', '#/ajustes']);
  if (d.owner_must_set_legal) warn.push(['Faltan tus datos legales (NIF y domicilio) en Mi web → Datos generales.', '#/web/site']);
  if (d.legal_unreviewed) warn.push([`${d.legal_unreviewed} textos legales siguen como borrador sin revisar por un profesional.`, '#/web/legal_aviso']);
  if (d.failed_notifications) warn.push([`${d.failed_notifications} notificaciones han fallado. Revisa Notificaciones.`, '#/notificaciones']);
  if (!d.last_backup) warn.push(['Aún no hay copia de seguridad. Crea una en Copias de seguridad.', '#/copias']);
  setView(h('h1', {}, 'Resumen general'), warn.map(([t, l]) => h('div', { class: 'alert' }, h('a', { href: l }, t))),
    h('div', { class: 'grid g4' }, kpi('Solicitudes pendientes', d.pending, '#/agenda'), kpi('Mensajes nuevos', d.new_messages, '#/mensajes'), kpi('Clientes potenciales abiertos', d.leads_open, '#/crm'), kpi('Proyectos publicados', d.counts.published_projects, '#/portafolio')),
    h('div', { class: 'grid g2 mt' }, h('div', { class: 'card' }, h('h2', {}, 'Próximas citas'), d.upcoming.length ? h('div', { class: 'tw' }, h('table', {}, h('tbody', {}, d.upcoming.map((a) => h('tr', { class: 'click', onclick: () => (location.hash = '#/agenda/' + a.id) }, h('td', {}, h('b', {}, fmtDate(a.date)), ' ', a.start), h('td', {}, a.name, a.company ? h('br') : '', a.company ? h('small', { class: 'muted' }, a.company) : ''), h('td', {}, a.mode === 'video' ? 'Videollamada' : 'Presencial'), h('td', {}, pill(a.status))))))) : h('p', { class: 'muted' }, 'No hay citas próximas.')),
      h('div', { class: 'card' }, h('h2', {}, 'Estado de integraciones'), h('ul', { style: 'padding-left:1.1rem;margin:0' }, it.map((i) => h('li', {}, h('b', {}, i.name), ' ', pill(i.state, { active: 'Activa', partial: 'Parcial', needs_setup: 'Necesita configuración', optional: 'Opcional' }[i.state])))), h('p', {}, h('a', { href: '#/notificaciones' }, 'Ver detalle →')))),
    h('div', { class: 'grid g2' }, h('div', { class: 'card' }, h('h2', {}, 'Seguimientos próximos'), d.followups.length ? h('ul', {}, d.followups.map((f) => h('li', {}, fmtDate(f.next_followup), ' — ', f.name, f.company ? ` (${f.company})` : ''))) : h('p', { class: 'muted' }, 'Ninguno programado.'), d.tasks_open != null ? h('p', {}, 'Tareas abiertas: ', h('b', {}, d.tasks_open)) : ''),
      h('div', { class: 'card' }, h('h2', {}, 'Actividad reciente'), d.activity.length ? h('ul', { class: 'hist' }, d.activity.map((a) => h('li', {}, h('small', { class: 'muted' }, fmtDT(a.at)), ' · ', a.action, ' ', h('small', {}, a.detail)))) : h('p', { class: 'muted' }, 'Sin actividad todavía.'))),
    d.drafts.length ? h('div', { class: 'alert' }, 'Tienes cambios sin publicar en: ', d.drafts.map((k) => h('a', { href: '#/web/' + k, style: 'margin-right:.6rem' }, k))) : '');
};
const kpi = (l, n, href) => h('a', { class: 'kpi', href, style: 'text-decoration:none;color:inherit' }, h('b', {}, n ?? '—'), h('span', {}, l));

// ============================================================ MEDIOS
async function mediaPicker({ kind, multiple, onPick, title }) {
  let items = await api('GET', '/media' + (kind ? `?kind=${kind}` : '')); const sel = new Set();
  const grid = h('div', { class: 'mgrid' }); const info = h('p', { class: 'muted small' });
  const draw = () => { grid.replaceChildren(...items.filter((m) => m.visibility === 'public').map((m) => h('button', { type: 'button', class: 'mi' + (sel.has(m.id) ? ' sel' : ''), title: m.original, onclick: () => { if (multiple) { sel.has(m.id) ? sel.delete(m.id) : sel.add(m.id); draw(); } else { onPick([m]); md.close(); } } }, m.kind === 'image' ? h('img', { src: '/media/' + (m.variants[0]?.file || m.file), alt: m.alt_es || m.original, loading: 'lazy' }) : h('div', { class: 'ft' }, m.kind === 'video' ? '▶ vídeo' : (m.file.split('.').pop() || '').toUpperCase()), h('div', { class: 'nm' }, m.original)))); info.textContent = items.length ? '' : 'La biblioteca está vacía. Sube archivos arriba.'; };
  const upload = async (files) => { if (!files.length) return; info.textContent = 'Subiendo y optimizando…'; const fd = new FormData(); [...files].forEach((f) => fd.append('files', f)); try { const r = await api('POST', '/media', fd); r.filter((x) => x.error).forEach((x) => toast(`${x.original}: ${x.error}`, true)); items = await api('GET', '/media' + (kind ? `?kind=${kind}` : '')); r.filter((x) => !x.error && !multiple).length === 1 && !multiple ? (onPick(r.filter((x) => !x.error)), md.close()) : draw(); } catch (e) { toast(e.message, true); info.textContent = ''; } };
  const input = h('input', { type: 'file', multiple: true, accept: kind === 'image' ? 'image/*' : kind === 'video' ? 'video/*' : undefined, hidden: true, onchange: () => upload(input.files) });
  const drop = h('div', { class: 'drop', ondragover: (e) => { e.preventDefault(); drop.classList.add('over'); }, ondragleave: () => drop.classList.remove('over'), ondrop: (e) => { e.preventDefault(); drop.classList.remove('over'); upload(e.dataTransfer.files); } }, h('p', {}, 'Arrastra archivos aquí o ', h('button', { class: 'btn s', type: 'button', onclick: () => input.click() }, 'elige desde tu dispositivo'), ' (en el móvil también puedes hacer una foto).'), h('p', { class: 'small muted' }, 'Las fotos se optimizan automáticamente. Vídeos hasta 200 MB.'), input);
  const md = modal(title || 'Biblioteca multimedia', h('div', {}, drop, info, grid, multiple ? h('p', { class: 'mt' }, h('button', { class: 'btn p', type: 'button', onclick: () => { onPick(items.filter((m) => sel.has(m.id))); md.close(); } }, 'Usar seleccionados')) : '')); draw();
}
ADM.mediaPicker = mediaPicker;

// ============================================================ FORMULARIOS POR ESQUEMA
function setPath(obj, key, val) { obj[key] = val; }
function fieldEl(f, obj, onChange) {
  const k = f.k; const touch = () => onChange && onChange();
  const wrap = (...c) => h('div', { class: 'f' }, h('div', { class: 'lab' }, f.l), ...c);
  if (f.t === 'bool') return h('div', { class: 'f' }, h('label', { class: 'row' }, h('input', { type: 'checkbox', checked: !!obj[k], onchange: (e) => { obj[k] = e.target.checked; touch(); } }), f.l));
  if (f.t === 'group') { obj[k] = obj[k] || {}; return h('fieldset', {}, h('legend', {}, f.l), f.f.map((s) => fieldEl(s, obj[k], onChange))); }
  if (f.t === 'list') return listEl(f, obj, onChange);
  if (f.t === 'img' || f.t === 'file') {
    const prev = h('div', { class: 'thumbrow' }); const draw = () => { const v = obj[k]; prev.replaceChildren(v && f.t === 'img' ? h('img', { class: 'thumb', src: v, alt: '' }) : '', h('input', { type: 'text', value: v || '', placeholder: f.t === 'img' ? '/media/…' : 'URL del archivo o enlace de vídeo', style: 'flex:1;min-width:160px', oninput: (e) => { obj[k] = e.target.value.trim(); touch(); } }), h('button', { type: 'button', class: 'btn s', onclick: () => mediaPicker({ kind: f.t === 'img' ? 'image' : undefined, onPick: ([m]) => { obj[k] = m.url; touch(); draw(); } }) }, 'Elegir o subir'), v ? h('button', { type: 'button', class: 'btn s g', onclick: () => { obj[k] = ''; touch(); draw(); } }, 'Quitar') : ''); }; draw(); return wrap(prev);
  }
  if (f.t === 'tags') return wrap(h('input', { type: 'text', value: (obj[k] || []).join(', '), oninput: (e) => { obj[k] = e.target.value.split(',').map((x) => x.trim()).filter(Boolean); touch(); } }));
  const mk = (val, set, ph) => (f.t === 'area' || f.t === 'md' ? h('textarea', { rows: f.rows || (f.t === 'md' ? 8 : 3), oninput: (e) => { set(e.target.value); touch(); }, placeholder: ph || '' }, val || '') : f.t === 'sel' ? h('select', { onchange: (e) => { set(e.target.value); touch(); } }, f.opts.map(([v, l]) => h('option', { value: v, selected: String(val) === String(v) }, l))) : h('input', { type: f.t === 'url' ? 'url' : f.t === 'num' ? 'number' : 'text', value: val ?? '', oninput: (e) => { set(f.t === 'num' ? e.target.value : e.target.value); touch(); }, placeholder: ph || '' }));
  if (f.i18n) { const v = obj[k] && typeof obj[k] === 'object' ? obj[k] : (obj[k] = { es: obj[k] || '', en: '' }); return wrap(h('div', { class: 'i18n' }, ['es', 'en'].map((l) => h('div', {}, h('span', { class: 'tag' }, l === 'es' ? 'ESPAÑOL' : 'ENGLISH'), mk(v[l], (x) => (v[l] = x))))), f.t === 'md' ? h('span', { class: 'hint' }, 'Admite ## títulos, **negrita**, *cursiva*, listas con "-" y [enlaces](https://…).') : ''); }
  return wrap(mk(obj[k], (x) => (obj[k] = x)), f.t === 'md' ? h('span', { class: 'hint' }, 'Admite ## títulos, **negrita**, *cursiva*, listas con "-" y [enlaces](https://…).') : '');
}
function blank(fields) { const o = {}; for (const f of fields) { o[f.k] = f.t === 'list' ? [] : f.t === 'group' ? blank(f.f) : f.t === 'bool' ? false : f.i18n ? { es: '', en: '' } : ''; if (f.t === 'bool' && /visible/i.test(f.k)) o[f.k] = true; } return o; }
function listEl(f, obj, onChange) {
  obj[f.k] = Array.isArray(obj[f.k]) ? obj[f.k] : []; const arr = obj[f.k]; const box = h('div', {}); const touch = () => onChange && onChange();
  const label = (it, i) => { const v = it[f.itemLabel || 'title'] ?? it.name ?? it.text; const t = tr(v) || tr(it.label) || tr(it.q) || ''; return `${i + 1}. ${t || '(sin título)'}`; };
  const draw = (openIdx) => {
    box.replaceChildren(...arr.map((it, i) => { const d = h('details', { class: 'item', open: i === openIdx }); d.append(h('summary', {}, h('span', { class: 'grow' }, label(it, i)), h('button', { type: 'button', class: 'btn s g', 'aria-label': 'Subir', onclick: (e) => { e.preventDefault(); if (i > 0) { [arr[i - 1], arr[i]] = [arr[i], arr[i - 1]]; touch(); draw(i - 1); } } }, '↑'), h('button', { type: 'button', class: 'btn s g', 'aria-label': 'Bajar', onclick: (e) => { e.preventDefault(); if (i < arr.length - 1) { [arr[i + 1], arr[i]] = [arr[i], arr[i + 1]]; touch(); draw(i + 1); } } }, '↓'), h('button', { type: 'button', class: 'btn s d', 'aria-label': 'Eliminar', onclick: (e) => { e.preventDefault(); if (confirm('¿Eliminar este elemento?')) { arr.splice(i, 1); touch(); draw(); } } }, '✕')), h('div', { class: 'body' }, f.of.map((s) => fieldEl(s, it, touch)))); return d; }),
      h('button', { type: 'button', class: 'btn s', onclick: () => { arr.push(blank(f.of)); touch(); draw(arr.length - 1); } }, '+ Añadir'));
  }; draw();
  return h('div', { class: 'f' }, h('div', { class: 'lab' }, f.l), box);
}
ADM.fieldEl = fieldEl; ADM.blank = blank;

// ============================================================ MI WEB
const GROUPS = [['Datos generales', 'site'], ['Inicio', 'home'], ['Sobre mí', 'about'], ['Servicios', 'services'], ['Planes', 'plans'], ['Metodología', 'process'], ['Preguntas frecuentes', 'faq'], ['Testimonios', 'testimonials'], ['Media kit', 'mediakit'], ['Recursos', 'resources'], ['SEO', 'seo'],
  ['Aviso legal', 'legal_aviso'], ['Privacidad', 'legal_privacidad'], ['Cookies', 'legal_cookies'], ['Términos', 'legal_terminos'], ['Contratación', 'legal_contratacion'], ['Cancelación', 'legal_cancelacion'], ['Reserva', 'legal_reservas'], ['Datos personales', 'legal_datos']];
async function editor(v, key) {
  const d = await api('GET', '/content/' + key); let data = JSON.parse(JSON.stringify(d.draft)); let dirty = false; const st = h('span', { class: 'small muted' });
  const mark = () => { dirty = true; st.textContent = 'Cambios sin guardar'; st.className = 'small warn'; };
  const form = h('div', {}, d.schema.map((f) => fieldEl(f, data, mark)));
  const save = async (silent) => { await api('PUT', '/content/' + key, { data }); dirty = false; st.textContent = 'Borrador guardado'; st.className = 'small ok'; if (!silent) toast('Borrador guardado'); };
  const bar = h('div', { class: 'toolbar', style: 'position:sticky;top:57px;background:#f7f1e8;padding:.5rem 0;z-index:10' },
    h('button', { class: 'btn', onclick: () => run(() => save()) }, 'Guardar borrador'),
    h('button', { class: 'btn', onclick: () => run(async () => { await save(true); window.open(`/?preview=1`, '_blank', 'noopener'); }) }, 'Previsualizar'),
    h('button', { class: 'btn p', onclick: () => run(async () => { await save(true); const r = prompt('Etiqueta opcional para esta versión (por ejemplo "Nuevo eslogan"):', ''); if (r === null) return; await api('POST', `/content/${key}/publish`, { label: r }); toast('Publicado en la web'); editor(v, key); }) }, 'Publicar cambios'),
    h('button', { class: 'btn g', onclick: () => run(async () => { if (!confirm('¿Descartar el borrador y volver a lo publicado?')) return; await api('POST', `/content/${key}/discard`, {}); editor(v, key); }) }, 'Descartar borrador'), st,
    d.versions.length ? h('button', { class: 'btn g right', onclick: () => versionsModal(key, d.versions, () => editor(v, key)) }, `Versiones (${d.versions.length})`) : '');
  if (d.info.hasDraft) { st.textContent = 'Hay cambios sin publicar'; st.className = 'small warn'; }
  window.onbeforeunload = () => (dirty ? 'Cambios sin guardar' : undefined);
  v.replaceChildren(h('h1', {}, d.title.es), h('p', { class: 'muted' }, 'Los cambios se guardan como borrador. La web pública solo cambia cuando pulsas «Publicar cambios».'), bar, form);
}
function versionsModal(key, versions, after) {
  const m = modal('Versiones anteriores', h('div', {}, h('p', { class: 'muted' }, 'Restaurar carga esa versión como borrador; después puedes revisarla y publicarla.'), h('table', {}, h('tbody', {}, versions.map((x) => h('tr', {}, h('td', {}, fmtDT(x.created_at)), h('td', {}, x.label), h('td', {}, h('button', { class: 'btn s', onclick: () => run(async () => { await api('POST', `/content/${key}/restore`, { id: x.id }); m.close(); toast('Versión cargada como borrador'); after(); }) }, 'Restaurar'))))))));
}
ADM.routes.web = async (v, p) => {
  const key = p[0];
  if (key) { const nav = h('div', { class: 'tabs' }, GROUPS.map(([l, k]) => h('button', { class: k === key ? 'on' : '', onclick: () => (location.hash = '#/web/' + k) }, l))); const body = h('div', {}); v.replaceChildren(nav, body); await editor(body, key); return; }
  const list = await api('GET', '/content');
  v.replaceChildren(h('h1', {}, 'Mi web'), h('p', { class: 'muted' }, 'Edita textos, fotos, enlaces, precios y textos legales. Nada cambia en la web pública hasta que publiques.'), h('div', { class: 'grid g3' }, GROUPS.map(([l, k]) => { const i = list.find((x) => x.key === k); return h('a', { class: 'card', href: '#/web/' + k, style: 'text-decoration:none;color:inherit' }, h('h3', {}, l), i.hasDraft ? pill('pending', 'Cambios sin publicar') : i.published ? pill('published', 'Publicado') : pill('draft', 'Valores por defecto')); })));
};
ADM.routes.servicios = (v) => ADM.routes.web(v, ['services']);
ADM.routes.planes = (v) => ADM.routes.web(v, ['plans']);

boot();
