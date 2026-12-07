/* ================================================================
   ÁLBUMES — the whole family's Google Photos albums (js/albumes.js)

   apps.rozavala.com/albumes.html: the older home of the family's albums.
   The albums now live in Recuerdos (recuerdos.html: its timeline, an
   album's sheet, "Agregar un álbum"); while Recuerdos is on, the server
   sends this page's address there (the #/nuevo and #/a/<id>/editar
   routes go to the matching place, see js/recuerdos.js). It is drawn
   only where an admin still has the old "Álbumes de fotos" on and
   Recuerdos off (vps/FAMILY_SITE.md, "Álbumes"). The photos stay in
   Google Photos; "Abrir en Google Fotos" opens the album in a new tab.

   Pages (the address keeps them, so Back works):
     #/                the albums by year, newest first: search (accents
                       don't matter), a year and an occasion; admins also
                       get "Buscar portadas que faltan" and deleted albums
     #/nuevo           add one (js/albumes-form.js, the same form as in
                       Recuerdos)
     #/a/<id>/editar   the person who added it, or an admin: edit, the
                       cover, delete; admins: earlier versions
   Spanish first, English with one tap (saved with the person). Light,
   phone first. Everything from the server or a person is drawn through esc().
   ================================================================ */
(function () {
  'use strict';

  var root = document.getElementById('al-root');
  if (!root) return;
  var E = window.AlbumesEngine, A = window.AlbumesArt, AF = window.AlbumesForm;
  var BASE = '/api/family/albumes';

  var S = {
    me: null, list: null, admin: false, people: [], pending: [], err: null, loading: true,
    route: { page: 'list' }, q: '', year: '', tag: '', msg: null, polls: 0
  };

  // ---------------------------------------------------------------
  // Words
  // ---------------------------------------------------------------
  function lang() { return (S.me && S.me.lang) || 'es'; }
  function T(es, en) { var l = lang(); return l === 'en' ? en : l === 'both' ? es + ' · ' + en : es; }
  function esc(s) { return typeof escHtml === 'function' ? escHtml(s == null ? '' : s) : String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }
  function dateText(d) { return d ? E.dateLabel(d, lang() === 'en' ? 'en' : 'es') : T('Sin fecha', 'No date'); }
  var personName = AF ? AF.personName : null, shortName = AF ? AF.shortName : null;

  // ---------------------------------------------------------------
  // Pieces
  // ---------------------------------------------------------------
  function top(back) {
    var l = lang();
    return '<header class="fam-top">' +
      (back ? '<a class="al-back" href="' + back + '">' + A.icon.back + '<span>' + esc(T('Álbumes', 'Albums')) + '</span></a>'
        : '<a class="al-back" href="/">' + A.icon.back + '<span>' + esc(T('Familia', 'Family')) + '</span></a>') +
      '<div class="fam-lang" role="group" aria-label="' + esc(T('Idioma', 'Language')) + '">' +
      '<button type="button" data-act="lang" data-lang="es" aria-pressed="' + (l !== 'en') + '">ES</button>' +
      '<button type="button" data-act="lang" data-lang="en" aria-pressed="' + (l === 'en') + '">EN</button></div></header>';
  }
  function message() {
    if (!S.msg) return '';
    return '<p class="fam-msg al-msg ' + (S.msg.err ? 'err' : 'ok') + '" role="' + (S.msg.err ? 'alert' : 'status') + '">' + esc(S.msg.text) + '</p>';
  }
  function coverHtml(a) { return AF.coverHtml(a, false, T, esc); }
  function seenAttr(a) { return AF.seenAttr('albumes', a); }
  function openLink(a, cls, label) {
    return '<a class="' + cls + '" href="' + esc(a.url) + '" target="_blank" rel="noopener noreferrer"' + seenAttr(a) + '>' + A.icon.open + '<span>' + esc(label || T('Abrir en Google Fotos', 'Open in Google Photos')) + '</span></a>';
  }

  // ---------------------------------------------------------------
  // The list
  // ---------------------------------------------------------------
  function filtered() {
    var q = E.fold(S.q), words = q ? q.split(/\s+/) : [];
    return (S.list || []).filter(function (a) {
      if (S.year && String(E.yearOf(a.date) || '') !== S.year) return false;
      if (S.tag && !a.tags.some(function (t) { return E.fold(t) === E.fold(S.tag); })) return false;
      if (!words.length) return true;
      var hay = E.fold([a.title, a.place, a.notes, a.tags.join(' '), dateText(a.date), a.date || '',
        a.members.map(function (m) { return m.name + ' ' + (m.nick || ''); }).join(' '), a.addedBy ? personName(a.addedBy) : ''].join(' '));
      return words.every(function (w) { return hay.indexOf(w) >= 0; });
    });
  }
  function allTags() {
    var c = {};
    (S.list || []).forEach(function (a) { a.tags.forEach(function (t) { var k = E.fold(t); if (!c[k]) c[k] = { t: t, n: 0 }; c[k].n++; }); });
    return Object.keys(c).map(function (k) { return c[k]; }).sort(function (a, b) { return b.n - a.n || a.t.localeCompare(b.t, 'es'); });
  }
  function allYears() {
    var y = {};
    (S.list || []).forEach(function (a) { var v = E.yearOf(a.date); if (v) y[v] = (y[v] || 0) + 1; });
    return Object.keys(y).sort(function (a, b) { return b - a; }).map(function (k) { return { y: k, n: y[k] }; });
  }
  function card(a) {
    var meta = [dateText(a.date)].concat(a.place ? [a.place] : []).join(' · ');
    var who = a.members.filter(function (m) { return !m.gone; });
    var h = '<li class="al-card" data-id="' + esc(a.id) + '">' +
      '<a class="al-cover" href="' + esc(a.url) + '" target="_blank" rel="noopener noreferrer"' + seenAttr(a) + ' aria-label="' + esc(T('Abrir en Google Fotos: ', 'Open in Google Photos: ') + (a.title || '')) + '">' + coverHtml(a) +
      (a.coverState === 'pending' ? '<span class="al-pend">' + esc(T('Buscando portada…', 'Fetching cover…')) + '</span>' : '') + '</a>' +
      '<div class="al-body"><h3>' + esc(a.title || T('(sin título)', '(untitled)')) + '</h3>' +
      '<p class="al-when">' + esc(meta) + '</p>';
    if (a.tags.length) h += '<p class="al-tags">' + a.tags.map(function (t) { return '<span class="al-tag">' + esc(t) + '</span>'; }).join('') + '</p>';
    if (who.length) {
      var names = who.slice(0, 8).map(shortName);
      h += '<p class="al-who">' + A.icon.people + '<span>' + esc(names.join(', ') + (who.length > 8 ? T(' y ' + (who.length - 8) + ' más', ' and ' + (who.length - 8) + ' more') : '')) + '</span></p>';
    }
    if (a.notes) h += '<p class="al-notes">' + esc(a.notes) + '</p>';
    if (a.warn === 'private') h += '<p class="al-warn">' + A.icon.warn + '<span>' + esc(T('Enlace de álbum (no compartido): quizás solo lo vea su dueño.', 'An album link (not a share link): maybe only its owner sees it.')) + '</span></p>';
    if (a.canEdit && !a.cover && a.coverState === 'failed') h += '<p class="al-warn">' + A.icon.warn + '<span>' + esc(a.coverReason === 'private' || a.coverReason === 'host'
      ? T('Sin portada: Google no la muestra (¿álbum privado?). Puedes subir una imagen en Editar.', 'No cover: Google does not show it (a private album?). You can upload a picture in Edit.')
      : T('Sin portada todavía. Puedes subir una imagen en Editar.', 'No cover yet. You can upload a picture in Edit.')) + '</span></p>';
    h += '<div class="al-foot">' + openLink(a, 'fam-btn small al-open') +
      (a.canEdit ? '<a class="fam-btn small ghost" href="#/a/' + encodeURIComponent(a.id) + '/editar">' + A.icon.edit + '<span>' + esc(T('Editar', 'Edit')) + '</span></a>' : '') + '</div>' +
      (a.addedBy ? '<p class="al-by">' + esc((a.mine ? T('Lo agregaste tú', 'You added it') : T('Lo agregó ', 'Added by ') + shortName(a.addedBy))) + '</p>' : '') +
      '</div></li>';
    return h;
  }
  function listItems() {
    var list = filtered();
    if (!list.length) return '<p class="fam-empty">' + esc(T('Ningún álbum con eso. Prueba con otra palabra, otro año u otra ocasión.', 'No album matches. Try another word, year or occasion.')) + '</p>';
    var groups = [], cur = null;
    list.forEach(function (a) {
      var y = E.yearOf(a.date) || 0;
      if (!cur || cur.y !== y) { cur = { y: y, items: [] }; groups.push(cur); }
      cur.items.push(a);
    });
    return groups.map(function (g) {
      return '<section class="al-year" aria-labelledby="al-y-' + g.y + '"><h2 id="al-y-' + g.y + '"><span>' + esc(g.y ? String(g.y) : T('Sin fecha', 'No date')) + '</span>' +
        '<small>' + esc(plural(g.items.length, T('álbum', 'album'), T('álbumes', 'albums'))) + '</small></h2>' +
        '<ul class="al-grid">' + g.items.map(card).join('') + '</ul></section>';
    }).join('');
  }
  function countText() {
    var n = filtered().length, all = (S.list || []).length;
    return n === all ? plural(all, T('álbum', 'album'), T('álbumes', 'albums')) : T(n + ' de ' + all + ' álbumes', n + ' of ' + all + ' albums');
  }
  function intro() {
    return '<section class="al-hero">' + A.logo(76) + '<div><h1>' + esc(T('Álbumes de la familia', 'The family\'s albums')) + '</h1>' +
      '<p>' + esc(T('Los álbumes de Google Fotos de cuando estuvimos toda la familia (o casi toda) junta: Navidades, veranos, bautizos, matrimonios. Los álbumes de cada casa se quedan en su propio Google Fotos.', 'The Google Photos albums of the days the whole family (or most of it) was together: Christmases, summers, christenings, weddings. Each household\'s own albums stay in its own Google Photos.')) + '</p>' +
      '<p class="al-small">' + esc(T('Las fotos siguen en Google Fotos; aquí guardamos el enlace y una portada.', 'The photos stay in Google Photos; this keeps the link and a cover.')) + '</p></div></section>';
  }
  function pageList() {
    var list = S.list || [];
    var h = intro();
    if (!list.length) {
      h += '<section class="fam-sec al-empty"><h2 class="fam-h2">' + esc(T('Todavía no hay álbumes', 'No albums yet')) + '</h2>' +
        '<p>' + esc(T('Agrega el primero: abre el álbum compartido en Google Fotos, toca Compartir → Copiar enlace y pégalo aquí.', 'Add the first one: open the shared album in Google Photos, tap Share → Copy link and paste it here.')) + '</p>' +
        '<a class="fam-btn" href="#/nuevo">' + A.icon.plus + '<span>' + esc(T('Agregar un álbum', 'Add an album')) + '</span></a></section>';
      return h + adminBox();
    }
    h += '<div class="al-bar"><label class="al-search"><span class="al-sr">' + esc(T('Buscar', 'Search')) + '</span>' + A.icon.search +
      '<input id="al-q" type="search" data-act="q" value="' + esc(S.q) + '" placeholder="' + esc(T('Título, lugar, persona…', 'Title, place, person…')) + '" autocomplete="off"></label>' +
      '<a class="fam-btn small" href="#/nuevo">' + A.icon.plus + '<span>' + esc(T('Agregar', 'Add')) + '</span></a></div>';
    var years = allYears();
    h += '<div class="al-filters"><label class="al-yearsel"><span>' + esc(T('Año', 'Year')) + '</span><select id="al-year" data-act="year">' +
      '<option value="">' + esc(T('Todos', 'All')) + '</option>' +
      years.map(function (y) { return '<option value="' + y.y + '"' + (S.year === y.y ? ' selected' : '') + '>' + y.y + ' (' + y.n + ')</option>'; }).join('') + '</select></label>';
    var tags = allTags();
    if (tags.length) {
      h += '<div class="al-chips" role="group" aria-label="' + esc(T('Ocasión', 'Occasion')) + '">' + tags.map(function (t) {
        return '<button type="button" class="al-chip" data-act="tag" data-v="' + esc(t.t) + '" aria-pressed="' + (E.fold(S.tag) === E.fold(t.t)) + '">' + esc(t.t) + ' <span>' + t.n + '</span></button>';
      }).join('') + '</div>';
    }
    h += '</div><p class="al-count" id="al-count">' + esc(countText()) + '</p><div id="al-items">' + listItems() + '</div>';
    return h + adminBox();
  }
  function adminBox() { return S.admin ? adm.html() : ''; }

  // ---------------------------------------------------------------
  // Add and edit (js/albumes-form.js)
  // ---------------------------------------------------------------
  var form = AF && AF.create({
    T: T, esc: esc, lang: lang, root: function () { return root; }, render: function () { renderAll(); },
    people: function () { return S.people; }, isAdmin: function () { return S.admin; }, heading: 'h1',
    onSaved: function (album, isNew) {
      S.msg = { text: isNew ? T('¡Listo! El álbum está en la lista.', 'Done! The album is on the list.') : T('Cambios guardados.', 'Changes saved.') };
      S.keepMsg = true; S.focusId = album && album.id;
      toList();
    },
    onDeleted: function () { S.msg = { text: T('Álbum borrado de la lista.', 'Album deleted from the list.') }; S.keepMsg = true; toList(); },
    onCancel: function () { toList(); }
  });
  var adm = AF && AF.admin({
    T: T, esc: esc, lang: lang, render: function () { if (S.route.page === 'list') renderAll(); },
    onPending: function (ids) { S.pending = ids; S.polls = 0; schedulePoll(); },
    onRestored: function () { S.msg = { text: T('Restaurado.', 'Restored.') }; S.keepMsg = true; toList(); }
  });
  function toList() { if (location.hash === '#/' || location.hash === '') route(); else location.hash = '#/'; }

  // ---------------------------------------------------------------
  // Render and routes
  // ---------------------------------------------------------------
  function renderAll() {
    document.documentElement.lang = lang() === 'en' ? 'en' : 'es';
    if (S.err) {
      root.innerHTML = top() + '<section class="fam-hello"><h1>' + esc(T('No se pudieron cargar los álbumes', 'The albums could not be loaded')) + '</h1><p>' + esc(T('Revisa la conexión y vuelve a intentarlo.', 'Check the connection and try again.')) + '</p><button class="fam-btn" type="button" data-act="reload">' + esc(T('Recargar', 'Reload')) + '</button></section>';
      return;
    }
    if (S.loading) { root.innerHTML = top() + '<p class="fam-loading">' + esc(T('Cargando…', 'Loading…')) + '</p>'; return; }
    var r = S.route;
    if ((r.page === 'new' || r.page === 'edit') && form.active()) {
      document.title = r.page === 'new' ? T('Agregar un álbum · Álbumes', 'Add an album · Albums') : T('Editar · Álbumes', 'Edit · Albums');
      root.innerHTML = top('#/') + form.html();
    } else if (r.page === 'missing') {
      root.innerHTML = top('#/') + '<section class="fam-sec"><p class="fam-empty">' + esc(T('Ese álbum ya no está, o no puedes editarlo.', 'That album is not here any more, or you cannot edit it.')) + '</p><a class="fam-btn" href="#/">' + esc(T('Volver a los álbumes', 'Back to the albums')) + '</a></section>';
    } else {
      document.title = T('Álbumes de fotos · Familia', 'Photo albums · Family');
      root.innerHTML = top() + message() + pageList();
    }
  }
  function parseRoute() {
    var h = location.hash.replace(/^#/, '');
    var m;
    if ((m = /^\/a\/([a-z0-9_-]{1,40})\/editar$/.exec(h))) return { page: 'edit', id: m[1] };
    if (h === '/nuevo') return { page: 'new' };
    return { page: 'list' };
  }
  function route() {
    var r = parseRoute(), prev = S.route;
    S.route = r; S.msg = r.page === prev.page ? S.msg : (S.keepMsg ? S.msg : null); S.keepMsg = false;
    if (r.page === 'list') {
      form.stop();
      loadList().then(function () {
        renderAll();
        var el = S.focusId ? root.querySelector('.al-card[data-id="' + String(S.focusId).replace(/[^a-z0-9_-]/g, '') + '"]') : null;
        S.focusId = null;
        if (el) { el.classList.add('flash'); if (el.scrollIntoView) el.scrollIntoView({ block: 'center' }); }
        else if (prev.page !== 'list') window.scrollTo(0, 0);
      });
      return;
    }
    var go = function () {
      if (r.page === 'new') { form.startNew(); renderAll(); window.scrollTo(0, 0); var t = document.getElementById('al-f-link'); if (t) t.focus(); return; }
      var a = (S.list || []).filter(function (x) { return x.id === r.id; })[0];
      if (!a || !a.canEdit) { S.route = { page: 'missing' }; renderAll(); return; }
      form.startEdit(a); renderAll(); window.scrollTo(0, 0);
    };
    if (!S.list || r.page === 'edit') { S.loading = !S.list; if (S.loading) renderAll(); loadList().then(function () { if (S.err) return renderAll(); go(); }); }
    else go();
  }
  var pollTimer = null;
  function loadList() {
    return AF.api('GET', BASE).then(function (d) {
      S.loading = false; S.list = d.albums || []; S.admin = !!d.admin; S.people = d.people || []; S.pending = d.pending || [];
      schedulePoll();
    }, function () { S.loading = false; S.err = 1; });
  }
  // Covers fetched in the background: look again a few times while some are on their way.
  function schedulePoll() {
    clearTimeout(pollTimer);
    if (!S.pending.length) { S.polls = 0; return; }
    if (S.polls >= 8) return;
    S.polls++;
    pollTimer = setTimeout(function () {
      AF.api('GET', BASE).then(function (d) {
        S.list = d.albums || []; S.pending = d.pending || [];
        if (S.route.page === 'list') { var box = document.getElementById('al-items'); if (box) box.innerHTML = listItems(); }
        else if (S.route.page === 'edit' && form.active()) {
          var a = S.list.filter(function (x) { return x.id === form.id(); })[0];
          if (a) form.setAlbum(a);
        }
        schedulePoll();
      }, function () {});
    }, 2500 + S.polls * 1000);
  }

  // ---------------------------------------------------------------
  // Actions
  // ---------------------------------------------------------------
  function setLang(l) {
    if (!S.me || (l !== 'es' && l !== 'en') || S.me.lang === l) return;
    S.me.lang = l;
    renderAll();
    AF.api('PUT', '/api/me', { lang: l }).then(function () {}, function () {});
  }
  function updateList() {
    var box = document.getElementById('al-items'); if (box) box.innerHTML = listItems();
    var c = document.getElementById('al-count'); if (c) c.textContent = countText();
  }

  root.addEventListener('click', function (ev) {
    var fel = ev.target.closest ? ev.target.closest('[data-al]') : null;
    if (fel && root.contains(fel) && fel.tagName !== 'INPUT') {
      if (form.click(fel) || (S.route.page === 'list' && adm.click(fel))) return;
    }
    var el = ev.target.closest ? ev.target.closest('[data-act]') : null;
    if (!el || !root.contains(el) || el.tagName === 'SELECT' || el.tagName === 'INPUT') return;
    var a = el.getAttribute('data-act'), v = el.getAttribute('data-v');
    if (a === 'lang') return setLang(el.getAttribute('data-lang'));
    if (a === 'reload') { location.reload(); return; }
    if (a === 'tag') {
      S.tag = E.fold(S.tag) === E.fold(v) ? '' : v;
      root.querySelectorAll('[data-act="tag"]').forEach(function (b) { b.setAttribute('aria-pressed', String(E.fold(S.tag) === E.fold(b.getAttribute('data-v')))); });
      updateList(); return;
    }
  });
  root.addEventListener('input', function (ev) {
    var t = ev.target;
    if (!t || !t.getAttribute) return;
    if (t.getAttribute('data-act') === 'q') { S.q = t.value; updateList(); return; }
    form.input(t);
  });
  root.addEventListener('change', function (ev) {
    var t = ev.target;
    if (!t || !t.getAttribute) return;
    if (t.getAttribute('data-act') === 'year') { S.year = t.value; updateList(); return; }
    form.change(t);
  });
  root.addEventListener('keydown', function (ev) { form.keydown(ev); });
  root.addEventListener('toggle', function (ev) {
    var t = ev.target;
    if (!t || !t.getAttribute) return;
    if (!form.toggle(t)) adm.toggle(t);
  }, true);
  window.addEventListener('hashchange', route);

  function elsewhere() {
    root.innerHTML = '<section class="fam-hello"><h1>Álbumes de fotos</h1>' +
      '<p>Esta página es parte del sitio de la familia en apps.rozavala.com. · This page belongs to the family site at apps.rozavala.com.</p>' +
      '<a class="fam-btn" href="index.html">Ir a las apps · Go to the apps</a></section>';
  }

  // ---------------------------------------------------------------
  // Start
  // ---------------------------------------------------------------
  if (typeof zsFamilySite !== 'function' || !zsFamilySite() || !E || !A || !AF) { elsewhere(); return; }
  var me = typeof zsFamilyMe === 'function' ? zsFamilyMe() : null;
  if (!me) { S.err = 1; S.loading = false; renderAll(); return; }
  S.me = { id: me.id, name: me.name, lang: me.lang || 'es', isAdmin: !!me.isAdmin };
  S.route = { page: 'start' };
  renderAll();
  route();
})();
