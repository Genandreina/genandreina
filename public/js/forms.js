(function () {
  'use strict';
  var D = document, lang = D.body.dataset.lang;
  var I = JSON.parse(D.getElementById('i18n').textContent);
  var f = D.getElementById('contact-form'); if (!f) return;
  var qs = new URLSearchParams(location.search);
  if (qs.get('service')) { var s = f.elements.subject; if (s && !s.value) s.value = qs.get('service'); }
  function field(el) { return el.closest('.field'); }
  function setErr(el, msg) { var fl = field(el); if (!fl) return; var p = fl.querySelector('.err'); fl.classList.toggle('invalid', !!msg); if (p) { p.hidden = !msg; p.textContent = msg || ''; } el.setAttribute('aria-invalid', msg ? 'true' : 'false'); }
  function validate() {
    var ok = true, first = null;
    [['name', function (v) { return v.trim().length >= 2; }, 'field_required'], ['email', function (v) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v); }, 'field_email'], ['message', function (v) { return v.trim().length >= 5; }, 'field_required']].forEach(function (r) {
      var el = f.elements[r[0]]; var good = r[1](el.value); setErr(el, good ? '' : I[r[2]]); if (!good) { ok = false; first = first || el; }
    });
    var c = f.elements.consent; setErr(c, c.checked ? '' : I.field_consent); if (!c.checked) { ok = false; first = first || c; }
    if (first) first.focus(); return ok;
  }
  f.addEventListener('submit', function (e) {
    e.preventDefault(); var st = f.querySelector('.form-status'), btn = f.querySelector('button[type=submit]');
    if (!validate()) return;
    var data = Object.fromEntries(new FormData(f).entries()); data.lang = lang; data.consent = true;
    btn.disabled = true; st.className = 'form-status'; st.textContent = I.sending;
    fetch(f.dataset.endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) })
      .then(function (r) { return r.json().then(function (j) { return { r: r, j: j }; }); })
      .then(function (x) {
        if (x.r.ok && x.j.ok) { st.className = 'form-status ok'; st.textContent = I['contact.sent']; f.reset(); if (window.gaTrack) window.gaTrack('form', 'contact'); }
        else { st.className = 'form-status bad'; st.textContent = I['contact.err']; if (x.j && x.j.errors) Object.keys(x.j.errors).forEach(function (k) { if (f.elements[k]) setErr(f.elements[k], x.j.errors[k]); }); btn.disabled = false; }
      }).catch(function () { st.className = 'form-status bad'; st.textContent = I['contact.err']; btn.disabled = false; })
      .then(function () { setTimeout(function () { btn.disabled = false; }, 2500); });
  });
})();
