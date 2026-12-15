(function () {
  'use strict';
  var D = document, B = D.body, lang = B.dataset.lang || 'es';
  var I = {}; try { I = JSON.parse(D.getElementById('i18n').textContent); } catch (e) {}
  var t = function (k) { return I[k] || k; };
  function getCookie(n) { var m = D.cookie.match(new RegExp('(?:^|; )' + n + '=([^;]*)')); return m ? decodeURIComponent(m[1]) : ''; }
  function setCookie(n, v) { D.cookie = n + '=' + encodeURIComponent(v) + '; Max-Age=31536000; Path=/; SameSite=Lax' + (location.protocol === 'https:' ? '; Secure' : ''); }

  // menú móvil
  var burger = D.querySelector('.burger'), nav = D.getElementById('nav');
  if (burger && nav) {
    var close = function () { nav.classList.remove('is-open'); burger.setAttribute('aria-expanded', 'false'); };
    burger.addEventListener('click', function () { var o = nav.classList.toggle('is-open'); burger.setAttribute('aria-expanded', String(o)); });
    D.addEventListener('keydown', function (e) { if (e.key === 'Escape') { close(); burger.focus(); } });
    nav.addEventListener('click', function (e) { if (e.target.closest('a') && !e.target.closest('[data-setlang]')) close(); });
  }
  // idioma: se recuerda y se mantiene en toda la navegación (las URL llevan /en/)
  D.querySelectorAll('[data-setlang]').forEach(function (a) { a.addEventListener('click', function () { setCookie('ga_lang', a.dataset.setlang); }); });
  if (!getCookie('ga_lang')) setCookie('ga_lang', lang);

  // filtros de portafolio
  var chips = D.querySelectorAll('[data-filter]');
  chips.forEach(function (c) {
    c.addEventListener('click', function () {
      var f = c.dataset.filter;
      chips.forEach(function (x) { var on = x === c; x.classList.toggle('is-on', on); x.setAttribute('aria-pressed', String(on)); });
      D.querySelectorAll('#pgrid .pcard').forEach(function (p) { p.hidden = f !== '*' && (' ' + p.dataset.cats + ' ').indexOf(' ' + f + ' ') < 0; });
    });
  });

  // vídeos incrustados: solo se carga el proveedor al pulsar
  D.querySelectorAll('.video-play').forEach(function (b) {
    b.addEventListener('click', function () {
      var f = D.createElement('iframe'); f.src = b.dataset.embed; f.allow = 'autoplay; fullscreen; picture-in-picture'; f.allowFullscreen = true; f.title = b.getAttribute('aria-label');
      b.parentNode.replaceChild(f, b); var n = D.querySelector('.video-note'); if (n) n.remove(); f.focus();
    });
  });

  // cookies y estadísticas (solo con consentimiento)
  var root = D.getElementById('cookie-root');
  function consent() { return getCookie('ga_consent'); }
  function track(type, label) {
    if (consent() !== 'analytics') return;
    try { navigator.sendBeacon('/api/public/track', new Blob([JSON.stringify({ type: type, label: label || '', path: location.pathname, lang: lang, ref: type === 'view' ? D.referrer : '' })], { type: 'application/json' })); } catch (e) {}
  }
  window.gaTrack = track;
  function banner(config) {
    var pol = root.dataset.policy;
    root.innerHTML = '<div class="cookie" role="dialog" aria-labelledby="ck-t" aria-modal="false"><h2 id="ck-t">' + t('cookie.title') + '</h2>' +
      '<p>' + t('cookie.text').replace('{p}', pol) + '</p>' +
      (config ? '<label><input type="checkbox" checked disabled> ' + t('cookie.necessary') + '</label><label><input type="checkbox" id="ck-an" ' + (consent() === 'analytics' ? 'checked' : '') + '> ' + t('cookie.analytics') + '</label><div class="cookie-actions"><button class="btn btn-primary" id="ck-save" type="button">' + t('cookie.save') + '</button></div>'
        : '<div class="cookie-actions"><button class="btn btn-primary" id="ck-ok" type="button">' + t('cookie.accept') + '</button><button class="btn btn-ghost" id="ck-no" type="button">' + t('cookie.reject') + '</button><button class="btn btn-ghost" id="ck-cfg" type="button">' + t('cookie.config') + '</button></div>') + '</div>';
    var q = function (id) { return D.getElementById(id); };
    function done(v) { setCookie('ga_consent', v); root.innerHTML = ''; if (v === 'analytics') track('view'); }
    if (q('ck-ok')) q('ck-ok').onclick = function () { done('analytics'); };
    if (q('ck-no')) q('ck-no').onclick = function () { done('none'); };
    if (q('ck-cfg')) q('ck-cfg').onclick = function () { banner(true); };
    if (q('ck-save')) q('ck-save').onclick = function () { done(q('ck-an').checked ? 'analytics' : 'none'); };
    var f = root.querySelector('button, input:not([disabled])'); if (f && config) f.focus();
  }
  if (root) {
    if (!consent()) banner(false);
    D.querySelectorAll('[data-cookie-open]').forEach(function (b) { b.addEventListener('click', function () { banner(true); }); });
  }
  if (consent() === 'analytics') track('view');
  D.addEventListener('click', function (e) { var a = e.target.closest('[data-track]'); if (a) track('click', a.dataset.track); });
})();
