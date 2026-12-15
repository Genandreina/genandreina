(function () {
  'use strict';
  var D = document, I = JSON.parse(D.getElementById('i18n').textContent), lang = D.body.dataset.lang;
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var T = function (k) { return I[k] || k; };
  var fmtDate = function (d, o) { var p = d.split('-').map(Number); return new Intl.DateTimeFormat(lang, o || { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(p[0], p[1] - 1, p[2]))); };
  function api(url, opt) { return fetch(url, opt).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { j._status = r.status; return j; }); }); }

  // ---------- página "Solicitud" (consultar una solicitud ya registrada) ----------
  var rv = D.getElementById('request-view');
  if (rv) {
    var q = new URLSearchParams(location.search), ref = q.get('ref'), tk = q.get('t');
    if (!ref || !tk) { try { var l = JSON.parse(localStorage.getItem('ga_last_request') || 'null'); if (l) { ref = l.ref; tk = l.token; } } catch (e) {} }
    if (!ref || !tk) { rv.innerHTML = '<p>—</p>'; return; }
    api(rv.dataset.endpoint + encodeURIComponent(ref) + '?t=' + encodeURIComponent(tk)).then(function (j) { rv.innerHTML = j.ok ? successHTML(j.appointment, j.whatsapp_url) : '<p>—</p>'; });
    return;
  }

  var root = D.getElementById('booking-app'); if (!root) return;
  var cfg = JSON.parse(D.getElementById('bk-config').textContent);
  // GitHub Pages: solicitudes por WhatsApp, sin servidor ni registro ficticio.
  var base = '/genandreina';
  ['privacy','terms','booking_terms','contact'].forEach(function(k) {
    var u = cfg.urls[k];
    if (u && u.charAt(0) === '/' && u.indexOf(base + '/') !== 0) cfg.urls[k] = base + u.replace(/\/$/, '') + '/';
  });
  var en = lang === 'en';
  var notice = en ? 'Suggested times only. Availability is not checked in real time. Your appointment is pending until I confirm it on WhatsApp.' : 'Horarios orientativos. No se comprueba la disponibilidad en tiempo real. La cita queda pendiente hasta que te confirme por WhatsApp.';
  var dateKey = function(d) { return d.toISOString().slice(0,10); };
  function localDay() {
    var parts = new Intl.DateTimeFormat('en-CA', {timeZone:'Atlantic/Canary',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
    var p = {}; parts.forEach(function(x){p[x.type]=x.value;}); return p.year+'-'+p.month+'-'+p.day;
  }
  function addDays(d,n) { var x = new Date(d+'T00:00:00Z'); x.setUTCDate(x.getUTCDate()+n); return dateKey(x); }
  function holiday(d) {
    if (['01-01','01-06','01-17','05-01','05-30','08-15','09-26','10-12','11-01','12-06','12-08','12-25'].indexOf(d.slice(5)) !== -1) return true;
    var y=+d.slice(0,4),a=y%19,b=Math.floor(y/100),c=y%100,e=Math.floor(b/4),f=b%4,g=Math.floor((b+8)/25),h=Math.floor((b-g+1)/3),i=(19*a+b-e-h+15)%30,k=Math.floor(c/4),l=c%4,m=(32+2*f+2*k-i-l)%7,n=Math.floor((a+11*i+22*m)/451),mo=Math.floor((i+m-7*n+114)/31),day=(i+m-7*n+114)%31+1;
    var easter=y+'-'+String(mo).padStart(2,'0')+'-'+String(day).padStart(2,'0');
    return d===addDays(easter,-3)||d===addDays(easter,-2);
  }
  function weekend(d){var w=new Date(d+'T00:00:00Z').getUTCDay();return w===0||w===6;}
  function minDate(){var d=localDay(),n=0;while(n<3){d=addDays(d,1);if(!weekend(d)&&!holiday(d))n++;}return d;}
  function dateStatus(d){var now=localDay();if(d===now)return 'today';if(d<now)return 'past';if(weekend(d))return 'weekend';if(holiday(d))return 'holiday';if(d<minDate())return 'too_soon';if(d>addDays(now,120))return 'too_far';return 'available';}
  function suggestedSlots(d,mode){if(dateStatus(d)!=='available')return [];var out=[];for(var m=mode==='presencial'?840:600;m+30<=960;m+=15){out.push(String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0'));}return out;}
  var KEY = 'ga_booking_whatsapp_v1';
  var st = { step: 1, mode: '', zone: '', month: '', date: '', time: '', form: {}, cal: null, slots: null, busy: false };
  try { var saved = JSON.parse(sessionStorage.getItem(KEY) || 'null'); if (saved) { Object.assign(st, saved); st.cal = null; st.slots = null; st.busy = false; } } catch (e) {}
  var qs = new URLSearchParams(location.search);
  if (qs.get('service') && !st.form.service) st.form.service = qs.get('service');
  if (qs.get('plan') && !st.form.plan) st.form.plan = qs.get('plan');
  var started = Date.now();
  function persist() { try { sessionStorage.setItem(KEY, JSON.stringify({ step: st.step, mode: st.mode, zone: st.zone, month: st.month, date: st.date, time: st.time, form: st.form })); } catch (e) {} }

  var STEPS = ['bk.step1', 'bk.step2', 'bk.step3'];
  function stepper() { return '<ol class="stepper" aria-label="Progress">' + STEPS.map(function (k, i) { return '<li class="' + (st.step === i + 1 ? 'on' : '') + '"' + (st.step === i + 1 ? ' aria-current="step"' : '') + '>' + (i + 1) + '. ' + esc(T(k)) + '</li>'; }).join('') + '</ol>'; }
  function go(n) { st.step = n; persist(); render(); root.scrollIntoView({ behavior: 'smooth', block: 'start' }); var h = root.querySelector('h2'); if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); } }
  var modeName = function (m) { return T('bk.mode.' + m); };
  var zoneName = function (id) { var z = cfg.zones.filter(function (x) { return x.id === id; })[0]; return z ? z.name : ''; };
  var today = function () { return localDay().slice(0, 7); };

  function pendingBanner() { return '<p class="notice">' + esc(notice) + '</p>'; }

  // ---------- paso 1: modalidad ----------
  function step1() {
    var zoneSel = st.mode === 'presencial' ? '<div class="field mt"><label for="zone">' + esc(T('bk.zone')) + ' *</label><select id="zone"><option value="">' + esc(T('bk.zone_ph')) + '</option>' + cfg.zones.map(function (z) { return '<option value="' + esc(z.id) + '"' + (st.zone === z.id ? ' selected' : '') + '>' + esc(z.name) + '</option>'; }).join('') + '</select><p class="micro">' + esc(T('bk.zone_note')) + '</p><p class="err" hidden id="zone-err">' + esc(T('field_required')) + '</p></div>' : '';
    return pendingBanner() + stepper() + '<h2 class="h3">' + esc(T('bk.step1')) + '</h2><div class="modes">' +
      ['video', 'presencial'].map(function (m) { return '<button type="button" class="mode" data-mode="' + m + '" aria-pressed="' + (st.mode === m) + '"><h3>' + esc(T(m === 'video' ? 'bk.video' : 'bk.pres')) + '</h3><p>' + esc(T(m === 'video' ? 'bk.video_d' : 'bk.pres_d')) + '</p></button>'; }).join('') + '</div>' + zoneSel +
      '<p class="micro mt">' + esc(T('free_30')) + ' · ' + esc(T('bk.tz')) + '</p><div class="nav-btns"><span></span><button type="button" class="btn btn-primary" id="s1-next"' + (st.mode ? '' : ' disabled') + '>' + esc(T('bk.continue')) + '</button></div>';
  }
  function bind1() {
    root.querySelectorAll('.mode').forEach(function (b) { b.onclick = function () { if (st.mode !== b.dataset.mode) { st.mode = b.dataset.mode; st.zone = ''; st.date = ''; st.time = ''; st.cal = null; } persist(); render(); var m = root.querySelector('[data-mode="' + st.mode + '"]'); if (m) m.focus(); }; });
    var z = D.getElementById('zone'); if (z) z.onchange = function () { st.zone = z.value; st.date = ''; st.time = ''; st.cal = null; persist(); D.getElementById('zone-err').hidden = true; };
    D.getElementById('s1-next').onclick = function () { if (st.mode === 'presencial' && !st.zone) { var e = D.getElementById('zone-err'); e.hidden = false; z.focus(); return; } if (!st.month) st.month = today(); go(2); };
  }

  // ---------- paso 2: calendario ----------
  var LEG = [['d-today', 't', 'lg.today'], ['d-available', 'a', 'lg.available'], ['d-blocked', 'b', 'lg.blocked'], ['d-holiday', 'h', 'lg.holiday'], ['d-full', 'f', 'lg.full'], ['is-sel', 's', 'lg.selected']];
  function step2() {
    return stepper() + '<p class="notice">' + esc(notice) + '</p><h2 class="h3">' + esc(T('bk.step2')) + '</h2><div class="cal-wrap"><div><div class="cal" id="cal"></div><ul class="legend" aria-label="Legend">' + LEG.map(function (l) { return '<li><span class="sw ' + l[1] + '"></span>' + esc(T(l[2])) + '</li>'; }).join('') + '</ul></div><div><div class="summary" id="sum"></div><h3 class="h4 mt">' + esc(T('bk.times')) + '</h3><div id="slots" aria-live="polite"><p class="micro">' + esc(T('bk.pick_day')) + '</p></div></div></div>' +
      '<div class="nav-btns"><button type="button" class="btn btn-ghost" id="s2-back">' + esc(T('bk.back')) + '</button><button type="button" class="btn btn-primary" id="s2-next"' + (st.date && st.time ? '' : ' disabled') + '>' + esc(T('bk.continue')) + '</button></div>';
  }
  function summaryHTML() {
    var rows = [[T('bk.mode'), modeName(st.mode)]];
    if (st.mode === 'presencial') rows.push([T('bk.area'), zoneName(st.zone)]);
    rows.push([T('bk.date'), st.date ? fmtDate(st.date) : '—'], [T('bk.time'), st.time ? st.time + ' (' + T('bk.tz').split(' (')[0] + ')' : '—'], [T('bk.duration'), T('bk.30')], [T('bk.price'), T('bk.free')]);
    return '<dl>' + rows.map(function (r) { return '<dt>' + esc(r[0]) + '</dt><dd>' + esc(r[1]) + '</dd>'; }).join('') + '</dl>';
  }
  function loadMonth() {
    var c = D.getElementById('cal'); c.innerHTML = '<p class="micro">' + esc(T('bk.loading')) + '</p>';
    var p=st.month.split('-').map(Number), count=new Date(Date.UTC(p[0],p[1],0)).getUTCDate(), days=[];
    for(var n=1;n<=count;n++){var d=st.month+'-'+String(n).padStart(2,'0');days.push({date:d,status:dateStatus(d)});}
    st.cal={days:days,today:localDay(),max_month:addDays(localDay(),120).slice(0,7)};drawCal();
  }
  function shiftMonth(n) { var p = st.month.split('-').map(Number); var d = new Date(Date.UTC(p[0], p[1] - 1 + n, 1)); st.month = d.toISOString().slice(0, 7); persist(); loadMonth(); }
  function drawCal() {
    var j = st.cal, c = D.getElementById('cal'); if (!c) return;
    if (!j || !j.days) { c.innerHTML = '<p class="err">' + esc(T('bk.err_generic')) + '</p>'; return; }
    var p = st.month.split('-').map(Number), first = new Date(Date.UTC(p[0], p[1] - 1, 1)), off = (first.getUTCDay() + 6) % 7;
    var dows = []; for (var i = 0; i < 7; i++) dows.push(new Intl.DateTimeFormat(lang, { weekday: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(2024, 0, 1 + i))));
    var cells = ''; for (var k = 0; k < off; k++) cells += '<span class="day empty"></span>';
    var stLabel = { available: T('lg.available'), holiday: T('lg.holiday'), full: T('lg.full'), today: T('lg.today') };
    j.days.forEach(function (d) {
      var n = +d.date.slice(8), cls = 'day d-' + d.status + (d.date === j.today ? ' d-today' : '') + (d.date === st.date ? ' is-sel' : '');
      var label = fmtDate(d.date) + ' — ' + (stLabel[d.status] || T('lg.blocked')) + (d.label ? ' (' + d.label + ')' : '');
      var av = d.status === 'available';
      cells += '<button type="button" class="' + cls + '" data-date="' + d.date + '" aria-label="' + esc(label) + '"' + (av ? ' aria-pressed="' + (d.date === st.date) + '"' : ' disabled') + ' title="' + esc(d.label || '') + '">' + n + '</button>';
    });
    var cur = today(), maxm = j.max_month;
    c.innerHTML = '<div class="cal-head"><button type="button" class="cal-nav" id="prev" aria-label="' + esc(T('bk.prev')) + '"' + (st.month <= cur ? ' disabled' : '') + '>‹</button><h3>' + esc(new Intl.DateTimeFormat(lang, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(first)) + '</h3><button type="button" class="cal-nav" id="next" aria-label="' + esc(T('bk.next')) + '"' + (maxm && st.month >= maxm ? ' disabled' : '') + '>›</button></div><div class="cal-grid" role="group">' + dows.map(function (d) { return '<span class="cal-dow" aria-hidden="true">' + esc(d) + '</span>'; }).join('') + cells + '</div>';
    c.querySelector('#prev').onclick = function () { shiftMonth(-1); }; c.querySelector('#next').onclick = function () { shiftMonth(1); };
    c.querySelectorAll('.d-available').forEach(function (b) { b.onclick = function () { st.date = b.dataset.date; st.time = ''; persist(); drawCal(); loadSlots(); D.getElementById('sum').innerHTML = summaryHTML(); D.getElementById('s2-next').disabled = true; }; });
  }
  function loadSlots() {
    var s = D.getElementById('slots'); s.innerHTML = '<p class="micro">' + esc(T('bk.loading')) + '</p>';
    Promise.resolve({slots:suggestedSlots(st.date,st.mode)}).then(function (j) {
      if (!j.slots || !j.slots.length) { s.innerHTML = '<p>' + esc(T('bk.no_times')) + '</p>'; st.time = ''; persist(); D.getElementById('s2-next').disabled = true; return; }
      if (st.time && j.slots.indexOf(st.time) < 0) st.time = '';
      s.innerHTML = '<div class="slots">' + j.slots.map(function (h) { return '<button type="button" class="slot" data-t="' + h + '" aria-pressed="' + (st.time === h) + '">' + h + '</button>'; }).join('') + '</div>';
      s.querySelectorAll('.slot').forEach(function (b) { b.onclick = function () { st.time = b.dataset.t; persist(); s.querySelectorAll('.slot').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); }); D.getElementById('sum').innerHTML = summaryHTML(); D.getElementById('s2-next').disabled = false; D.getElementById('s2-next').focus(); }; });
      D.getElementById('sum').innerHTML = summaryHTML(); D.getElementById('s2-next').disabled = !st.time;
    });
  }
  function bind2() {
    D.getElementById('sum').innerHTML = summaryHTML();
    D.getElementById('s2-back').onclick = function () { go(1); };
    D.getElementById('s2-next').onclick = function () { if (st.date && st.time) go(3); };
    loadMonth(); if (st.date) loadSlots();
  }

  // ---------- paso 3: datos y briefing ----------
  var F = st.form;
  function inp(name, label, o) {
    o = o || {}; var v = F[name] || '', id = 'f-' + name, req = o.req ? ' required aria-required="true"' : '';
    var lab = '<label for="' + id + '">' + esc(label) + (o.req ? ' *' : '') + '</label>';
    var ctl;
    if (o.type === 'textarea') ctl = '<textarea id="' + id + '" name="' + name + '" rows="' + (o.rows || 3) + '" maxlength="3000"' + req + '>' + esc(v) + '</textarea>';
    else if (o.type === 'select') ctl = '<select id="' + id + '" name="' + name + '"' + req + '>' + o.opts.map(function (x) { return '<option value="' + esc(x[0]) + '"' + (String(v) === String(x[0]) ? ' selected' : '') + '>' + esc(x[1]) + '</option>'; }).join('') + '</select>';
    else ctl = '<input id="' + id + '" name="' + name + '" type="' + (o.type || 'text') + '" value="' + esc(v) + '"' + (o.auto ? ' autocomplete="' + o.auto + '"' : '') + (o.inputmode ? ' inputmode="' + o.inputmode + '"' : '') + ' maxlength="' + (o.max || 200) + '"' + req + '>';
    return '<div class="field' + (o.cls ? ' ' + o.cls : '') + '">' + lab + ctl + '<p class="err" hidden></p></div>';
  }
  function countryOpts() {
    var dn; try { dn = new Intl.DisplayNames([lang], { type: 'region' }); } catch (e) {}
    var arr = window.GA_COUNTRIES.map(function (c) { return [c[0], (dn ? dn.of(c[0]) : c[0]), c[1]]; });
    arr.sort(function (a, b) { return a[0] === 'ES' ? -1 : b[0] === 'ES' ? 1 : a[1].localeCompare(b[1], lang); });
    return arr;
  }
  function step3() {
    var cs = countryOpts();
    var platforms = ['Instagram', 'TikTok', 'Facebook', 'LinkedIn', 'YouTube', 'X', 'Pinterest', 'WhatsApp Business'];
    var pl = F.platforms || [];
    var sit = [['', '—'], ['none', T('sit.none')], ['inactive', T('sit.inactive')], ['active', T('sit.active')], ['grow', T('sit.grow')]];
    return stepper() + '<p class="notice">' + esc(notice) + ' ' + esc(en ? 'You will share your request via WhatsApp when you send the message.' : 'Compartirás los datos de tu solicitud por WhatsApp al enviar el mensaje.') + '</p><h2 class="h3">' + esc(T('bk.step3')) + '</h2><div class="summary mb">' + '<div id="sum3"></div></div>' +
      '<form id="bk-form" class="form" novalidate>' +
      '<fieldset><legend>' + esc(lang === 'en' ? 'Contact' : 'Contacto') + '</legend><div class="form">' + inp('name', T('f.name'), { req: 1, auto: 'name' }) + '<div class="grid2">' + inp('company', T('f.company'), { auto: 'organization' }) + inp('email', T('f.email'), { req: 1, type: 'email', auto: 'email' }) + '</div>' +
      '<div class="field"><label for="f-country">' + esc(T('f.country')) + ' *</label><select id="f-country" name="country" required autocomplete="country"><option value="">' + esc(T('f.country_ph')) + '</option>' + cs.map(function (c) { return '<option value="' + c[0] + '"' + (F.country === c[0] ? ' selected' : '') + '>' + esc(c[1]) + '</option>'; }).join('') + '</select><p class="err" hidden></p></div>' +
      '<div class="field"><label for="f-phone">' + esc(T('f.phone')) + ' *</label><div class="grid-phone"><select id="f-prefix" name="phone_prefix" aria-label="' + esc(T('f.prefix')) + '" autocomplete="tel-country-code">' + cs.map(function (c) { return '<option value="' + c[2] + '" data-c="' + c[0] + '"' + (String(F.phone_prefix || '34') === String(c[2]) && (!F.prefix_c || F.prefix_c === c[0]) ? ' selected' : '') + '>' + c[0] + ' +' + c[2] + '</option>'; }).join('') + '</select><input id="f-phone" name="phone" type="tel" inputmode="tel" autocomplete="tel-national" value="' + esc(F.phone || '') + '" required aria-required="true" maxlength="20"></div><p class="err" hidden></p></div></div></fieldset>' +
      '<fieldset><legend>' + esc(lang === 'en' ? 'Your interest' : 'Tu interés') + '</legend><div class="grid2">' + inp('service', T('f.service'), { req: 1, type: 'select', opts: [['', '—']].concat(cfg.services.map(function (s) { return [s.id, s.name]; })).concat([['none', T('f.none')]]) }) + inp('plan', T('f.plan'), { type: 'select', opts: [['', T('f.none')]].concat(cfg.plans.map(function (s) { return [s.id, s.name]; })) }) + '</div></fieldset>' +
      '<fieldset><legend>' + esc(lang === 'en' ? 'Your brand' : 'Tu marca') + '</legend><div class="form">' + '<div class="grid2">' + inp('website', T('f.website'), { type: 'url', max: 250, auto: 'url' }) + inp('socials', T('f.socials'), { max: 400 }) + '</div>' + inp('situation', T('f.situation'), { type: 'select', opts: sit }) +
      '<div class="field"><label id="pl-l">' + esc(T('f.platforms')) + '</label><div class="optgroup" role="group" aria-labelledby="pl-l">' + platforms.map(function (p) { return '<label><input type="checkbox" name="platforms" value="' + p + '"' + (pl.indexOf(p) > -1 ? ' checked' : '') + '> ' + p + '</label>'; }).join('') + '</div></div>' +
      '<div class="field"><label id="zero-l">' + esc(T('f.zero')) + '</label><div class="optgroup" role="radiogroup" aria-labelledby="zero-l"><label><input type="radio" name="from_zero" value="yes"' + (F.from_zero === 'yes' ? ' checked' : '') + '> ' + esc(T('f.yes')) + '</label><label><input type="radio" name="from_zero" value="no"' + (F.from_zero === 'no' ? ' checked' : '') + '> ' + esc(T('f.no')) + '</label></div></div></div></fieldset>' +
      '<fieldset><legend>Briefing</legend><div class="form">' + inp('audience', T('f.audience'), { type: 'textarea' }) + inp('goals', T('f.goals'), { type: 'textarea' }) + inp('needs', T('f.needs'), { type: 'textarea' }) + inp('problems', T('f.problems'), { type: 'textarea' }) +
      '<div class="grid2">' + inp('budget', T('f.budget') + ' (' + (lang === 'en' ? 'optional' : 'opcional') + ')', { max: 80 }) + inp('start_date', T('f.start'), { type: 'date', max: 12 }) + '</div>' + inp('description', T('f.desc'), { req: 1, type: 'textarea', rows: 5 }) + inp('extra', T('f.extra'), { type: 'textarea' }) + '</div></fieldset>' +
      '<div class="field hp" aria-hidden="true"><label>Web <input name="company_website" tabindex="-1" autocomplete="off"></label></div>' +
      '<div class="field check"><label><input type="checkbox" name="consent" id="f-consent"' + (F.consent ? ' checked' : '') + '> <span>' + esc(T('bk.terms_pre')) + ' <a href="' + esc(cfg.urls.booking_terms) + '" target="_blank" rel="noopener">' + esc(T('legal.reservas')) + '</a>, <a href="' + esc(cfg.urls.terms) + '" target="_blank" rel="noopener">' + esc(T('legal.terminos')) + '</a> ' + esc(T('bk.terms_and')) + ' <a href="' + esc(cfg.urls.privacy) + '" target="_blank" rel="noopener">' + esc(T('legal.privacidad')) + '</a> *<br><small class="micro">' + esc(T('bk.terms_note')) + '</small></span></label><p class="err" hidden></p></div>' +
      (cfg.turnstile ? '<div class="cf-turnstile" data-sitekey="' + esc(cfg.turnstile) + '"></div>' : '') +
      '<p class="form-status" role="alert" id="bk-status"></p><div class="nav-btns"><button type="button" class="btn btn-ghost" id="s3-back">' + esc(T('bk.back')) + '</button><button type="submit" class="btn btn-primary" id="s3-send">' + esc(en ? 'Send request via WhatsApp' : 'Enviar solicitud por WhatsApp') + '</button></div></form>';
  }
  var setErr = function (el, msg) { var fl = el.closest('.field'); if (!fl) return; var p = fl.querySelector('.err'); fl.classList.toggle('invalid', !!msg); if (p) { p.hidden = !msg; p.textContent = msg || ''; } el.setAttribute('aria-invalid', msg ? 'true' : 'false'); };
  function readForm(f) {
    var o = {};
    new FormData(f).forEach(function (v, k) { if (k === 'platforms') (o.platforms = o.platforms || []).push(v); else o[k] = v; });
    var sel = f.elements.phone_prefix.selectedOptions[0]; o.prefix_c = sel ? sel.dataset.c : '';
    o.consent = f.elements.consent.checked; return o;
  }
  function validate(f, o) {
    var bad = [], req = function (n, ok, msg) { var el = f.elements[n]; setErr(el, ok ? '' : msg); if (!ok) bad.push(el); };
    req('name', (o.name || '').trim().length >= 2, T('field_required'));
    req('email', /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(o.email || ''), T('field_email'));
    req('country', !!o.country, T('field_required'));
    var d = (o.phone || '').replace(/[\s().-]/g, ''); req('phone', /^\d{6,14}$/.test(d), T('field_phone'));
    req('service', !!o.service, T('field_required'));
    req('description', (o.description || '').trim().length >= 10, T('field_required'));
    req('consent', o.consent, T('field_consent'));
    return bad;
  }
  function bind3() {
    D.getElementById('sum3').innerHTML = summaryHTML();
    var f = D.getElementById('bk-form');
    var sync = function () { var o = readForm(f); st.form = o; F = o; persist(); };
    f.addEventListener('input', sync); f.addEventListener('change', sync);
    f.elements.country.addEventListener('change', function () { // prefijo automático según país
      var c = f.elements.country.value, opt = f.elements.phone_prefix.querySelector('option[data-c="' + c + '"]'); if (opt) { opt.selected = true; sync(); }
    });
    D.getElementById('s3-back').onclick = function () { sync(); go(2); };
    if (!F.country) { var guess = (lang === 'es') ? 'ES' : ''; if (guess) { f.elements.country.value = guess; } }
    f.addEventListener('submit', function (e) {
      e.preventDefault(); if (st.busy) return; var o = readForm(f); st.form = o; F = o; persist();
      var bad = validate(f, o), s = D.getElementById('bk-status');
      if (bad.length) { s.className = 'form-status bad'; s.textContent = T('bk.check'); bad[0].focus(); return; }
      if(suggestedSlots(st.date,st.mode).indexOf(st.time)<0){st.time='';persist();go(2);return;}
      if(o.company_website){s.textContent=T('bk.err_generic');return;}
      var service=cfg.services.filter(function(x){return x.id===o.service;})[0],plan=cfg.plans.filter(function(x){return x.id===o.plan;})[0];
      var lines=[en?'Hello! I would like to request a free assessment.':'¡Hola! Quiero solicitar una primera valoración gratuita.',
        T('bk.date')+': '+fmtDate(st.date),T('bk.time')+': '+st.time+' (Tenerife)',T('bk.mode')+': '+modeName(st.mode)];
      if(st.mode==='presencial')lines.push(T('bk.area')+': '+zoneName(st.zone));
      lines.push(T('f.name')+': '+o.name,T('f.email')+': '+o.email,T('f.phone')+': +'+o.phone_prefix+' '+o.phone,T('f.country')+': '+o.country,T('f.service')+': '+(service?service.name:T('f.none')));
      if(plan)lines.push(T('f.plan')+': '+plan.name);
      ['company','website','socials','audience','goals','needs','problems','budget','start_date','description','extra'].forEach(function(k){
        var label={start_date:'start',description:'desc'}[k]||k;if(o[k])lines.push(T('f.'+label)+': '+o[k]);
      });
      if(o.platforms&&o.platforms.length)lines.push(T('f.platforms')+': '+o.platforms.join(', '));
      if(o.situation)lines.push(T('f.situation')+': '+T('sit.'+o.situation));
      if(o.from_zero)lines.push(T('f.zero')+': '+T('f.'+o.from_zero));
      lines.push(en?'I understand that the appointment is subject to confirmation.':'Entiendo que la cita está sujeta a confirmación.');
      var wa='https://wa.me/'+String(cfg.wa).replace(/\D/g,'')+'?text='+encodeURIComponent(lines.join('\n'));
      s.className='form-status';
      s.textContent=en?'WhatsApp will open. Send the message there to complete your request.':'Se abrirá WhatsApp. Envía el mensaje allí para completar tu solicitud.';
      var link=D.createElement('a');link.href=wa;link.target='_blank';link.rel='noopener noreferrer';link.className='btn btn-wa';link.textContent=en?'Open WhatsApp':'Abrir WhatsApp';s.appendChild(D.createTextNode(' '));s.appendChild(link);
      window.open(wa,'_blank','noopener,noreferrer');
    });
  }

  function successHTML(a, wa) {
    var rows = [[T('bk.mode'), modeName(a.mode)], a.mode === 'presencial' ? [T('bk.area'), zoneName(a.zone)] : null, [T('bk.date'), fmtDate(a.date)], [T('bk.time'), a.start], [T('bk.duration'), T('bk.30')], [T('bk.price'), T('bk.free')]].filter(Boolean);
    return '<div class="center"><p class="eyebrow">' + esc(T('bk.ok_title')) + '</p><h2 class="h2">' + esc(T('bk.ok_ref')) + '</h2><p class="ref" id="ref">' + esc(a.ref) + '</p></div><div class="summary"><dl>' + rows.map(function (r) { return '<dt>' + esc(r[0]) + '</dt><dd>' + esc(r[1]) + '</dd>'; }).join('') + '</dl></div><p class="notice mt">' + esc(T('bk.ok_note')) + '</p>' +
      '<div class="center mt"><p><a class="btn btn-wa" href="' + esc(wa) + '" target="_blank" rel="noopener" data-track="whatsapp">' + esc(T('bk.wa_send')) + '</a></p><p class="micro">' + esc(T('bk.wa_help')) + '</p></div>';
  }

  function render() {
    root.innerHTML = st.step === 1 ? step1() : st.step === 2 ? step2() : step3();
    if (st.step === 1) bind1(); else if (st.step === 2) bind2(); else bind3();
  }
  if (st.step > 1 && !st.mode) st.step = 1;
  if (st.step === 3 && (!st.date || suggestedSlots(st.date,st.mode).indexOf(st.time)<0)) st.step = 2;
  render();
})();
