/* ================================================================
   FAMILIA — the extended family's home page (js/familia.js)

   apps.rozavala.com/ (vps/family-site.js serves familia.html there).
   Everyone signs in with their own Google account (Cloudflare Access);
   js/auth.js knows who from the page itself (zsFamilyMe). This page:
     - greets the person by name, which they can change (PUT /api/me);
     - Spanish or English (saved with the person);
     - a card for each app an admin turned on, and the link cards
       (GET /api/family/config);
     - who else is in the family space (GET /api/family/people);
     - for admins only: turn catalog apps on or off and edit the link
       cards (PUT /api/family/config, which the server also keeps to
       admins).
   Off the family site it just says where it belongs.
   Everything from the server is drawn through esc(); link addresses
   are https only (the server checks too).
   ================================================================ */
(function() {
  'use strict';

  var root = document.getElementById('fam-root');
  if (!root) return;

  var S = {
    me: null, email: '', cfg: null, people: null,
    edit: false, err: null, nameErr: null, savingName: false,
    adminOpen: false, draft: null, msg: null, saving: false
  };

  // ---------------------------------------------------------------
  // Helpers
  // ---------------------------------------------------------------
  function esc(s) { return typeof escHtml === 'function' ? escHtml(s == null ? '' : s) : String(s == null ? '' : s).replace(/[&<>"']/g, function(c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function lang() { return (S.me && S.me.lang) || 'es'; }
  function T(es, en) { var l = lang(); return l === 'en' ? en : l === 'both' ? es + ' · ' + en : es; }
  function L(o) {
    if (!o) return '';
    var l = lang(), es = o.es || o.en || '', en = o.en || o.es || '';
    return l === 'en' ? en : l === 'both' && en !== es ? es + ' · ' + en : es;
  }
  function httpsUrl(u) { return /^https:\/\/[^\s"'<>]+$/i.test(String(u || '')) ? String(u) : ''; }
  function api(method, url, body) {
    var o = { method: method, credentials: 'same-origin', headers: {} };
    if (body !== undefined) { o.headers['Content-Type'] = 'application/json'; o.body = JSON.stringify(body); }
    return fetch(url, o).then(function(res) {
      return res.json().catch(function() { return {}; }).then(function(d) {
        if (!res.ok) { var e = new Error((d && d.error) || ('http ' + res.status)); e.status = res.status; throw e; }
        return d;
      });
    });
  }

  // ---------------------------------------------------------------
  // Hand-drawn art (SVG)
  // ---------------------------------------------------------------
  var ART = {
    tree: function(px) {
      return '<svg width="' + px + '" height="' + px + '" viewBox="0 0 84 84" aria-hidden="true" focusable="false">' +
        '<ellipse cx="42" cy="73" rx="26" ry="5" fill="#CFE0C6"/>' +
        '<path d="M42 72V46M42 60c-3-6-8-9-13-11M42 55c3-5 8-8 13-9" stroke="#8A5A3B" stroke-width="5" stroke-linecap="round" fill="none"/>' +
        '<circle cx="27" cy="36" r="15" fill="#5E9C5A"/><circle cx="57" cy="36" r="15" fill="#4C8A4A"/>' +
        '<circle cx="42" cy="24" r="17" fill="#6DAE63"/><circle cx="42" cy="40" r="12" fill="#3F7C43"/>' +
        '<circle cx="30" cy="30" r="3.4" fill="#F2C14E"/><circle cx="50" cy="20" r="3.4" fill="#E9874F"/>' +
        '<circle cx="57" cy="40" r="3.4" fill="#F2C14E"/><circle cx="37" cy="45" r="3.4" fill="#E9874F"/></svg>';
    },
    house: function(px) {
      return '<svg width="' + px + '" height="' + px + '" viewBox="0 0 84 84" aria-hidden="true" focusable="false">' +
        '<ellipse cx="42" cy="72" rx="28" ry="5" fill="#EBD3C3"/>' +
        '<rect x="53" y="19" width="8" height="16" rx="1.5" fill="#8C3F22"/>' +
        '<path d="M14 41L42 17l28 24z" fill="#B4532A"/>' +
        '<rect x="21" y="39" width="42" height="31" rx="2" fill="#FFF8EE" stroke="#E2CDB6" stroke-width="2"/>' +
        '<path d="M37 70V56a5 5 0 0 1 10 0v14z" fill="#2C6B41"/>' +
        '<rect x="25.5" y="46" width="8" height="8" rx="1.5" fill="#8EC5E8"/><rect x="50.5" y="46" width="8" height="8" rx="1.5" fill="#8EC5E8"/></svg>';
    },
    sign: function(px) {
      return '<svg width="' + px + '" height="' + px + '" viewBox="0 0 84 84" aria-hidden="true" focusable="false">' +
        '<ellipse cx="42" cy="73" rx="24" ry="5" fill="#EBD3C3"/>' +
        '<rect x="39.5" y="14" width="5" height="58" rx="2" fill="#8A5A3B"/>' +
        '<path d="M18 22h38l8 7-8 7H18z" fill="#B4532A"/><path d="M66 42H28l-8 7 8 7h38z" fill="#2C6B41"/></svg>';
    },
    emblem: function() {
      return '<svg width="40" height="40" viewBox="0 0 40 40" aria-hidden="true" focusable="false">' +
        '<rect width="40" height="40" rx="11" fill="#2C6B41"/>' +
        '<path d="M20 33V20M20 27l-5-4M20 25l5-4" stroke="#F6EFE3" stroke-width="2.6" stroke-linecap="round" fill="none"/>' +
        '<circle cx="13.5" cy="17" r="6" fill="#8CC07F"/><circle cx="26.5" cy="17" r="6" fill="#6DAE63"/><circle cx="20" cy="12" r="7" fill="#A9D49B"/>' +
        '<circle cx="16" cy="14" r="1.6" fill="#F2C14E"/><circle cx="24" cy="18" r="1.6" fill="#E9874F"/></svg>';
    },
    hills: function() {
      return '<svg class="fam-hills" viewBox="0 0 260 120" aria-hidden="true" focusable="false">' +
        '<circle cx="212" cy="34" r="17" fill="#F2C14E" opacity=".85"/>' +
        '<path d="M0 120c40-50 92-58 140-28 30-22 72-34 120-12v40z" fill="#CFE0C6"/>' +
        '<path d="M58 120c52-32 112-36 202-16v16z" fill="#A9C99E"/>' +
        '<path d="M176 88v-12M176 80l-4-3" stroke="#6E4A31" stroke-width="2.4" stroke-linecap="round"/><circle cx="176" cy="70" r="8" fill="#5E9C5A"/>' +
        '<path d="M222 96v-10" stroke="#6E4A31" stroke-width="2.4" stroke-linecap="round"/><circle cx="222" cy="80" r="7" fill="#4C8A4A"/></svg>';
    },
    go: '<svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M9 5l7 7-7 7" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>',
    pencil: '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 20h4L19 9l-4-4L4 16z" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round" fill="none"/></svg>',
    gear: '<svg width="26" height="26" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="3.2" stroke="currentColor" stroke-width="2.2" fill="none"/><path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M5.5 18.5l2.1-2.1M16.4 7.6l2.1-2.1" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
    chev: '<svg class="fam-chev" width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6 9l6 6 6-6" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>'
  };
  var APP_ART = { arbol: ART.tree };
  function linkArt(url) { return /^https:\/\/casas\./i.test(url) ? ART.house(64) : ART.sign(64); }

  // ---------------------------------------------------------------
  // Drawing
  // ---------------------------------------------------------------
  function top() {
    var l = lang();
    return '<header class="fam-top"><div class="fam-brand">' + ART.emblem() + '<b>' + esc(T('Familia', 'Family')) + '</b></div>' +
      '<div class="fam-lang" role="group" aria-label="' + esc(T('Idioma', 'Language')) + '">' +
      '<button type="button" data-act="lang" data-lang="es" aria-pressed="' + (l !== 'en') + '">ES</button>' +
      '<button type="button" data-act="lang" data-lang="en" aria-pressed="' + (l === 'en') + '">EN</button></div></header>';
  }

  function hello() {
    var me = S.me;
    var asking = !me.named || S.edit;
    var h = '<section class="fam-hello">' + ART.hills();
    if (asking) {
      h += '<h1>' + esc(me.named ? T('Tu nombre', 'Your name') : T('¡Bienvenido a la familia!', 'Welcome to the family!')) + '</h1>' +
        '<p>' + esc(me.named ? T('Así te ve el resto de la familia.', 'This is how the rest of the family sees you.') : T('¿Cómo te llamamos? Así te verá el resto de la familia.', 'What should we call you? This is how the rest of the family will see you.')) + '</p>' +
        '<form data-form="name" novalidate><label for="fam-name">' + esc(T('Tu nombre', 'Your name')) + '</label>' +
        '<input id="fam-name" class="fam-input" type="text" maxlength="40" autocomplete="given-name" value="' + esc(me.named ? me.name : '') + '" placeholder="' + esc(T('Por ejemplo: Abuela Carmen', 'For example: Grandma Carmen')) + '">' +
        (S.nameErr ? '<p class="fam-msg err" role="alert">' + esc(S.nameErr) + '</p>' : '') +
        '<div class="fam-row"><button class="fam-btn" type="submit"' + (S.savingName ? ' disabled' : '') + '>' + esc(S.savingName ? T('Guardando…', 'Saving…') : T('Guardar', 'Save')) + '</button>' +
        (me.named ? '<button class="fam-btn ghost" type="button" data-act="nocancel">' + esc(T('Cancelar', 'Cancel')) + '</button>' : '') + '</div></form>';
    } else {
      h += '<h1>' + esc(T('Hola, ', 'Hello, ') + me.name) + '</h1>' +
        '<p>' + esc(T('Qué bueno verte por aquí.', 'Good to see you here.')) + '</p>' +
        '<button class="fam-link" type="button" data-act="rename">' + ART.pencil + esc(T('Cambiar mi nombre', 'Change my name')) + '</button>';
    }
    return h + '</section>';
  }

  function cards() {
    var h = '<section class="fam-sec" aria-labelledby="fam-apps-h"><h2 class="fam-h2" id="fam-apps-h">' + esc(T('Para la familia', 'For the family')) + '</h2>';
    if (!S.cfg) return h + '<p class="fam-empty">' + esc(S.cfgErr ? T('No se pudieron cargar las apps. Recarga la página.', 'The apps could not be loaded. Reload the page.') : T('Cargando…', 'Loading…')) + '</p></section>';
    var items = [];
    S.cfg.apps.forEach(function(a) {
      if (!a.enabled || !/^[a-z0-9-]+\.html$/.test(a.page)) return;
      var art = (APP_ART[a.id] || ART.sign)(64);
      items.push('<a class="fam-card" href="' + esc(a.page) + '"><div class="fam-art">' + art + '</div>' +
        '<div><h3>' + esc(L(a.title)) + '</h3><p>' + esc(L(a.about)) + '</p></div><span class="fam-go">' + ART.go + '</span></a>');
    });
    S.cfg.links.forEach(function(k) {
      var u = httpsUrl(k.url);
      if (!u) return;
      var host = '';
      try { host = new URL(u).hostname; } catch (e) {}
      items.push('<a class="fam-card link" href="' + esc(u) + '" rel="noopener"><div class="fam-art">' + linkArt(u) + '</div>' +
        '<div><h3>' + esc(L(k.title)) + '</h3>' + (L(k.about) ? '<p>' + esc(L(k.about)) + '</p>' : '') + '<span class="fam-tag">' + esc(host) + '</span></div><span class="fam-go">' + ART.go + '</span></a>');
    });
    if (!items.length) h += '<p class="fam-empty">' + esc(T('Todavía no hay apps. Un administrador las puede activar.', 'No apps yet. An admin can turn them on.')) + '</p>';
    else h += '<div class="fam-grid">' + items.join('') + '</div>';
    return h + '</section>';
  }

  function people() {
    if (!S.people || !S.people.length) return '';
    return '<section class="fam-sec" aria-labelledby="fam-people-h"><h2 class="fam-h2" id="fam-people-h">' + esc(T('En la familia', 'In the family')) + '</h2>' +
      '<ul class="fam-people">' + S.people.map(function(p) {
        return '<li' + (p.id === S.me.id ? ' class="me"' : '') + '><i aria-hidden="true">' + esc(String(p.name || '?').charAt(0).toUpperCase()) + '</i>' + esc(p.name) + '</li>';
      }).join('') + '</ul></section>';
  }

  function draftFrom(cfg) {
    var apps = {};
    cfg.apps.forEach(function(a) { apps[a.id] = !!a.enabled; });
    return {
      apps: apps,
      links: cfg.links.map(function(k) {
        return { title: { es: (k.title && k.title.es) || '', en: (k.title && k.title.en) || '' }, about: { es: (k.about && k.about.es) || '', en: (k.about && k.about.en) || '' }, url: k.url || '' };
      })
    };
  }

  function admin() {
    if (!S.me.isAdmin || !S.cfg) return '';
    if (!S.draft) S.draft = draftFrom(S.cfg);
    var D = S.draft;
    var h = '<details class="fam-admin" id="fam-admin"' + (S.adminOpen ? ' open' : '') + '><summary>' + ART.gear + '<span>' + esc(T('Ajustes (administrador)', 'Settings (admin)')) + '</span>' + ART.chev + '</summary><div class="fam-admin-body">';
    h += '<div><h3>' + esc(T('Apps', 'Apps')) + '</h3>' + S.cfg.apps.map(function(a) {
      return '<label class="fam-switch"><input type="checkbox" data-app="' + esc(a.id) + '"' + (D.apps[a.id] ? ' checked' : '') + '><span>' + esc(L(a.title)) + '<small>' + esc(L(a.about)) + '</small></span></label>';
    }).join('') + '</div>';
    h += '<div><h3>' + esc(T('Enlaces', 'Links')) + '</h3><div class="fam-grid">' + D.links.map(function(k, i) {
      var id = 'fam-l' + i;
      return '<div class="fam-linkedit">' +
        '<label for="' + id + 'es">' + esc(T('Título (español)', 'Title (Spanish)')) + '</label><input class="fam-input" id="' + id + 'es" maxlength="40" data-link="' + i + '" data-f="title.es" value="' + esc(k.title.es) + '">' +
        '<label for="' + id + 'en">' + esc(T('Título (inglés)', 'Title (English)')) + '</label><input class="fam-input" id="' + id + 'en" maxlength="40" data-link="' + i + '" data-f="title.en" value="' + esc(k.title.en) + '">' +
        '<label for="' + id + 'ab">' + esc(T('Descripción (español)', 'Description (Spanish)')) + '</label><input class="fam-input" id="' + id + 'ab" maxlength="90" data-link="' + i + '" data-f="about.es" value="' + esc(k.about.es) + '">' +
        '<label for="' + id + 'u">' + esc(T('Dirección (https://…)', 'Address (https://…)')) + '</label><input class="fam-input" id="' + id + 'u" type="url" inputmode="url" maxlength="300" data-link="' + i + '" data-f="url" value="' + esc(k.url) + '">' +
        '<div><button class="fam-btn small danger" type="button" data-act="linkdel" data-i="' + i + '">' + esc(T('Quitar este enlace', 'Remove this link')) + '</button></div></div>';
    }).join('') + '</div>' +
      (D.links.length < 8 ? '<p><button class="fam-btn small ghost" type="button" data-act="linkadd">' + esc(T('Agregar un enlace', 'Add a link')) + '</button></p>' : '') + '</div>';
    h += '<div class="fam-row"><button class="fam-btn" type="button" data-act="save"' + (S.saving ? ' disabled' : '') + '>' + esc(S.saving ? T('Guardando…', 'Saving…') : T('Guardar ajustes', 'Save settings')) + '</button></div>' +
      (S.msg ? '<p class="fam-msg ' + (S.msg.err ? 'err' : 'ok') + '" role="status">' + esc(S.msg.text) + '</p>' : '');
    if (S.people && S.people.length && S.people[0].email !== undefined) {
      h += '<div><h3>' + esc(T('Quién ha entrado', 'Who has signed in')) + '</h3><table class="fam-table"><tbody>' + S.people.map(function(p) {
        return '<tr><td><b>' + esc(p.name) + '</b>' + (p.isAdmin ? ' <span class="fam-pill">' + esc(T('admin', 'admin')) + '</span>' : '') + '</td><td>' + esc(p.email) + '</td></tr>';
      }).join('') + '</tbody></table><p class="fam-note">' + esc(T('Quién puede entrar se decide en Cloudflare Access; los administradores, en el servidor (FAMILY_ADMINS).', 'Who can sign in is set in Cloudflare Access; the admins, on the server (FAMILY_ADMINS).')) + '</p></div>';
    }
    return h + '</div></details>';
  }

  function foot() {
    return '<footer class="fam-foot"><span>' + (S.email ? esc(T('Entraste como ', 'Signed in as ') + S.email) : '') + '</span>' +
      '<a class="fam-link" href="/cdn-cgi/access/logout">' + esc(T('Salir', 'Sign out')) + '</a></footer>';
  }

  function render() {
    document.documentElement.lang = lang() === 'en' ? 'en' : 'es';
    document.title = T('Familia · Apps', 'Family · Apps');
    if (!S.me) {
      root.innerHTML = S.err
        ? '<section class="fam-hello"><h1>' + esc(T('No pudimos saber quién eres', 'We could not tell who you are')) + '</h1><p>' + esc(T('Puede que la sesión haya terminado. Recarga la página para entrar otra vez.', 'Your session may have ended. Reload the page to sign in again.')) + '</p><button class="fam-btn" type="button" data-act="reload">' + esc(T('Recargar', 'Reload')) + '</button></section>'
        : '<p class="fam-loading">' + esc(T('Cargando…', 'Loading…')) + '</p>';
      return;
    }
    root.innerHTML = top() + hello() + cards() + people() + admin() + foot();
  }

  function elsewhere() {
    root.innerHTML = '<section class="fam-hello">' + ART.hills() + '<h1>Familia</h1>' +
      '<p>Esta página es la entrada de la familia en apps.rozavala.com. · This page is the family’s home at apps.rozavala.com.</p>' +
      '<a class="fam-btn" href="index.html">Ir a las apps · Go to the apps</a></section>';
  }

  // ---------------------------------------------------------------
  // Actions
  // ---------------------------------------------------------------
  function setMe(d) {
    if (!d || typeof d !== 'object' || typeof d.id !== 'string') return;
    S.me = { id: d.id, name: String(d.name || ''), named: !!d.named, lang: d.lang || 'es', isAdmin: !!d.isAdmin };
    if (typeof d.email === 'string') S.email = d.email;
    if (typeof zsFamilySetMe === 'function') zsFamilySetMe(S.me);
  }

  function saveName(form) {
    var inp = form.querySelector('#fam-name');
    var name = String(inp ? inp.value : '').replace(/\s+/g, ' ').trim();
    if (!name) { S.nameErr = T('Escribe un nombre.', 'Type a name.'); render(); var f = root.querySelector('#fam-name'); if (f) f.focus(); return; }
    S.savingName = true; S.nameErr = null; render();
    api('PUT', '/api/me', { name: name }).then(function(d) {
      setMe(d); S.savingName = false; S.edit = false;
      if (S.people) S.people.forEach(function(p) { if (p.id === S.me.id) p.name = S.me.name; });
      render();
      var h = root.querySelector('.fam-hello h1'); if (h) { h.setAttribute('tabindex', '-1'); h.focus(); }
    }, function() {
      S.savingName = false; S.nameErr = T('No se pudo guardar. Inténtalo otra vez.', 'It could not be saved. Try again.'); render();
    });
  }

  function setLang(l) {
    if (!S.me || (l !== 'es' && l !== 'en') || S.me.lang === l) return;
    S.me.lang = l;
    if (typeof zsFamilySetMe === 'function') zsFamilySetMe(S.me);
    render();
    api('PUT', '/api/me', { lang: l }).then(setMe, function() {});
  }

  function saveSettings() {
    var D = S.draft;
    if (!D || S.saving) return;
    var bad = D.links.some(function(k) { return !String(k.title.es || k.title.en).trim() || !httpsUrl(String(k.url).trim()); });
    if (bad) { S.msg = { err: 1, text: T('Cada enlace necesita un título y una dirección que empiece con https://', 'Every link needs a title and an address starting with https://') }; render(); return; }
    S.saving = true; S.msg = null; render();
    var body = { apps: D.apps, links: D.links.map(function(k) { return { title: { es: k.title.es, en: k.title.en }, about: { es: k.about.es, en: k.about.en }, url: String(k.url).trim() }; }) };
    api('PUT', '/api/family/config', body).then(function(cfg) {
      S.cfg = cfg; S.draft = draftFrom(cfg); S.saving = false;
      S.msg = { text: T('Ajustes guardados.', 'Settings saved.') }; render();
    }, function(e) {
      S.saving = false;
      S.msg = { err: 1, text: e && e.status === 403 ? T('Solo un administrador puede cambiar los ajustes.', 'Only an admin can change the settings.') : T('No se pudo guardar: ', 'It could not be saved: ') + (e && e.message || '') };
      render();
    });
  }

  root.addEventListener('click', function(ev) {
    var el = ev.target.closest ? ev.target.closest('[data-act]') : null;
    if (!el || !root.contains(el)) return;
    var act = el.getAttribute('data-act');
    if (act === 'lang') setLang(el.getAttribute('data-lang'));
    else if (act === 'rename') { S.edit = true; S.nameErr = null; render(); var f = root.querySelector('#fam-name'); if (f) { f.focus(); f.select(); } }
    else if (act === 'nocancel') { S.edit = false; S.nameErr = null; render(); }
    else if (act === 'reload') location.reload();
    else if (act === 'linkadd' && S.draft && S.draft.links.length < 8) { S.draft.links.push({ title: { es: '', en: '' }, about: { es: '', en: '' }, url: 'https://' }); S.msg = null; render(); }
    else if (act === 'linkdel' && S.draft) { S.draft.links.splice(parseInt(el.getAttribute('data-i'), 10), 1); S.msg = null; render(); }
    else if (act === 'save') saveSettings();
  });
  root.addEventListener('submit', function(ev) {
    var f = ev.target;
    if (f && f.getAttribute('data-form') === 'name') { ev.preventDefault(); saveName(f); }
  });
  root.addEventListener('input', function(ev) {
    var t = ev.target, D = S.draft;
    if (!D || !t) return;
    var i = t.getAttribute('data-link'), f = t.getAttribute('data-f');
    if (i !== null && f && D.links[+i]) {
      var parts = f.split('.'), k = D.links[+i];
      if (parts.length === 2) k[parts[0]][parts[1]] = t.value; else k[f] = t.value;
    }
  });
  root.addEventListener('change', function(ev) {
    var t = ev.target;
    if (t && t.getAttribute('data-app') && S.draft) S.draft.apps[t.getAttribute('data-app')] = !!t.checked;
  });
  root.addEventListener('toggle', function(ev) {
    if (ev.target && ev.target.id === 'fam-admin') S.adminOpen = ev.target.open;
  }, true);

  // ---------------------------------------------------------------
  // Start
  // ---------------------------------------------------------------
  if (typeof zsFamilySite !== 'function' || !zsFamilySite()) { elsewhere(); return; }
  var first = typeof zsFamilyMe === 'function' ? zsFamilyMe() : null;
  if (first) setMe(first);
  render();

  api('GET', '/api/me').then(function(d) { setMe(d); render(); }, function() { if (!S.me) { S.err = 1; render(); } });
  api('GET', '/api/family/config').then(function(c) {
    if (c && Array.isArray(c.apps) && Array.isArray(c.links)) { S.cfg = c; S.draft = null; render(); }
  }, function() { S.cfgErr = 1; render(); });
  api('GET', '/api/family/people').then(function(d) {
    if (d && Array.isArray(d.people)) { S.people = d.people; render(); }
  }, function() {});
})();
