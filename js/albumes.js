/* ================================================================
   ÁLBUMES — the whole family's Google Photos albums (js/albumes.js)

   apps.rozavala.com/albumes.html, a catalog app of the family site (an
   admin turns it on in the hub's settings). The photos stay in Google
   Photos: this keeps the links to the albums of the days the whole family
   (or most of it) was together, with a cover the family site fetched once
   and serves itself (vps/family-albums.js, vps/album-cover.js). The page
   never loads anything from Google; "Abrir en Google Fotos" opens the
   album in a new tab.

   Pages (the address keeps them, so Back works):
     #/                the albums by year, newest first: search (accents
                       don't matter), a year and an occasion; admins also
                       get "Buscar portadas que faltan" and deleted albums
     #/nuevo           add one: paste the share link, "Buscar el álbum"
                       (the server checks it and brings its title and
                       cover), then the date, place, occasions and who was there
     #/a/<id>/editar   the person who added it, or an admin: edit, the cover
                       ("Actualizar portada", or upload a picture), delete;
                       admins: earlier versions
   Spanish first, English with one tap (saved with the person). Light,
   phone first. Everything from the server or a person is drawn through esc().
   ================================================================ */
(function () {
  'use strict';

  var root = document.getElementById('al-root');
  if (!root) return;
  var E = window.AlbumesEngine, A = window.AlbumesArt;
  var MAX_COVER = 2 * 1024 * 1024;
  var BASE = '/api/family/albumes';

  var S = {
    me: null, list: null, admin: false, people: [], pending: [], err: null, loading: true,
    route: { page: 'list' }, q: '', year: '', tag: '',
    form: null, msg: null, busy: false, confirm: null, hist: null, deleted: null, polls: 0
  };

  // ---------------------------------------------------------------
  // Words
  // ---------------------------------------------------------------
  function lang() { return (S.me && S.me.lang) || 'es'; }
  function T(es, en) { var l = lang(); return l === 'en' ? en : l === 'both' ? es + ' · ' + en : es; }
  function esc(s) { return typeof escHtml === 'function' ? escHtml(s == null ? '' : s) : String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }
  function personName(p) { return p ? p.name + (p.nick ? ' «' + p.nick + '»' : '') : ''; }
  function shortName(p) { return p ? (p.nick || String(p.name || '').split(' ')[0]) : ''; }
  function dateText(d) { return d ? E.dateLabel(d, lang() === 'en' ? 'en' : 'es') : T('Sin fecha', 'No date'); }
  function stamp(iso) {
    var d = iso ? new Date(iso) : null;
    if (!d || isNaN(d)) return '';
    var day = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    return E.dateLabel(day, lang() === 'en' ? 'en' : 'es') + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }
  var MONTHS = {
    es: ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'],
    en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
  };
  function linkError(code) {
    return {
      empty: T('Pega el enlace del álbum.', 'Paste the album\'s link.'),
      'not-url': T('Eso no parece un enlace. Copia el enlace del álbum en Google Fotos (Compartir → Copiar enlace).', 'That does not look like a link. Copy the album\'s link in Google Photos (Share → Copy link).'),
      scheme: T('El enlace tiene que empezar con https://', 'The link must start with https://'),
      userinfo: T('Ese enlace no es de Google Fotos.', 'That link is not a Google Photos link.'),
      port: T('Ese enlace no es de Google Fotos.', 'That link is not a Google Photos link.'),
      host: T('Solo enlaces de Google Fotos (photos.app.goo.gl o photos.google.com).', 'Only Google Photos links (photos.app.goo.gl or photos.google.com).'),
      path: T('Ese enlace es de Google Fotos, pero no de un álbum. Abre el álbum y usa Compartir → Copiar enlace.', 'That is a Google Photos link, but not to an album. Open the album and use Share → Copy link.'),
      key: T('A ese enlace le falta su clave (key=…). Copia otra vez el enlace con Compartir → Copiar enlace.', 'That link is missing its key (key=…). Copy the link again with Share → Copy link.')
    }[code] || T('Ese enlace no sirve.', 'That link does not work.');
  }
  function reasonText(r) {
    if (r === 'private' || r === 'host') return T('Google no muestra este álbum sin iniciar sesión: puede ser privado. Revisa que esté compartido con enlace, o sube una imagen de portada.', 'Google does not show this album without signing in: it may be private. Check that it is shared by link, or upload a cover picture.');
    if (r === 'not-found') return T('Google dice que ese álbum no existe (¿lo borraron o dejaron de compartirlo?).', 'Google says that album does not exist (was it deleted or unshared?).');
    if (r === 'busy') return T('Se buscaron muchas portadas esta hora; se intentará más tarde. También puedes subir una imagen.', 'Many covers were fetched this hour; it will try again later. You can also upload a picture.');
    if (r === 'timeout' || r === 'network' || r === 'status') return T('No se pudo llegar a Google Fotos ahora. Prueba «Actualizar portada» más tarde, o sube una imagen.', 'Google Photos could not be reached now. Try "Refresh cover" later, or upload a picture.');
    return T('El álbum no tiene una portada que se pueda traer. Puedes subir una imagen.', 'The album has no cover that can be fetched. You can upload a picture.');
  }

  function api(method, url, body, raw) {
    var o = { method: method, credentials: 'same-origin', headers: {} };
    if (raw) { o.headers['Content-Type'] = raw.type; o.body = raw; }
    else if (body !== undefined) { o.headers['Content-Type'] = 'application/json'; o.body = JSON.stringify(body); }
    return fetch(url, o).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (d) {
        if (!res.ok) { var e = new Error((d && d.error) || ('http ' + res.status)); e.status = res.status; e.body = d; throw e; }
        return d;
      });
    });
  }
  function errText(e) {
    if (e && e.status === 403) return T('No tienes permiso para eso: solo quien agregó el álbum o un administrador.', 'You are not allowed to do that: only who added the album or an admin.');
    if (e && e.status === 409 && e.body && e.body.code === 'duplicate') return T('Ese álbum ya está aquí: «', 'That album is here already: "') + ((e.body.album && e.body.album.title) || '') + T('».', '".');
    if (e && e.status === 409) return T('Alguien más cambió este álbum mientras lo editabas. Vuelve a abrirlo.', 'Someone else changed this album while you were editing it. Open it again.');
    if (e && e.status === 413) return T('La imagen es demasiado grande (máximo 2 MB).', 'The picture is too large (2 MB at most).');
    if (e && e.status === 415) return T('Esa imagen no se puede usar: tiene que ser JPEG, PNG o WebP.', 'That picture cannot be used: it must be a JPEG, PNG or WebP.');
    if (e && e.status === 429) return reasonText('busy');
    if (e && e.status === 400 && e.body && e.body.code) return linkError(e.body.code);
    if (e && e.status === 400) return T('Revisa: ', 'Check: ') + e.message;
    return T('No se pudo: ', 'It did not work: ') + ((e && e.message) || '');
  }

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
  function coverHtml(a, big) {
    if (a.cover) return '<img src="' + esc(a.cover) + '" alt="" loading="lazy" decoding="async">';
    return A.placeholder(a.id || 'nuevo', a.tags, big ? T('Sin portada todavía', 'No cover yet') : '');
  }
  // an album opened in Google Photos, for the site's Actividad (js/family-seen.js)
  function seenAttr(a) { return a && /^[a-z0-9][a-z0-9_-]{0,39}$/.test(a.id || '') ? ' data-seen="albumes:album:' + a.id + '"' : ''; }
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
  function adminBox() {
    if (!S.admin) return '';
    var h = '<details class="al-admin" data-more="admin"' + (S.deleted ? ' open' : '') + '><summary>' + esc(T('Administrar', 'Admin')) + '</summary>' +
      '<div class="fam-row"><button class="fam-btn small ghost" type="button" data-act="covers"' + (S.busy ? ' disabled' : '') + '>' + A.icon.refresh + '<span>' + esc(T('Buscar portadas que faltan', 'Fetch missing covers')) + '</span></button></div>' +
      '<p class="fam-note">' + esc(T('Para álbumes agregados a mano en el servidor o cuyas portadas fallaron. Se buscan de a una, sin apuro.', 'For albums added by hand on the server, or whose covers failed. They are fetched one at a time.')) + '</p>' +
      '<h3 class="al-h3">' + esc(T('Álbumes borrados', 'Deleted albums')) + '</h3>';
    if (!S.deleted) return h + '<p class="fam-note">' + esc(T('Cargando…', 'Loading…')) + '</p></details>';
    if (!S.deleted.length) return h + '<p class="fam-note">' + esc(T('No hay álbumes borrados.', 'No deleted albums.')) + '</p></details>';
    return h + '<ul class="al-hist">' + S.deleted.map(function (d) {
      return '<li><span><b>' + esc(d.title || '—') + '</b><small>' + esc(dateText(d.date) + (d.addedBy ? T(' · lo agregó ', ' · added by ') + personName(d.addedBy) : '')) + '</small></span>' +
        '<button class="fam-btn small ghost" type="button" data-act="undelete" data-id="' + esc(d.id) + '" data-ver="' + esc(d.ver) + '">' + esc(T('Restaurar', 'Restore')) + '</button></li>';
    }).join('') + '</ul></details>';
  }

  // ---------------------------------------------------------------
  // Add and edit
  // ---------------------------------------------------------------
  function formFrom(a) {
    var p = a && a.date ? E.dateParts(a.date) : null;
    return a ? { id: a.id, rev: a.rev, url: a.url, link: a.url, title: a.title, year: p ? String(p.y) : '', month: p && p.m ? String(p.m) : '', day: p && p.d ? String(p.d) : '',
      place: a.place, tags: a.tags.slice(), members: a.members.filter(function (m) { return !m.gone; }).map(function (m) { return m.id; }), notes: a.notes, newTag: '', who: '', album: a }
      : { id: null, link: '', step: 1, preview: null, title: '', year: '', month: '', day: '', place: '', tags: [], members: [], notes: '', newTag: '', who: '' };
  }
  function field(k, label, extra, help) {
    var F = S.form;
    return '<div class="al-field"><label class="al-lbl" for="al-f-' + k + '">' + esc(label) + '</label><input class="fam-input" id="al-f-' + k + '" type="text" data-f="' + k + '" value="' + esc(F[k]) + '"' + (extra || '') + '>' + (help ? '<p class="fam-note">' + esc(help) + '</p>' : '') + '</div>';
  }
  function memberChips() {
    return S.form.members.map(function (id) {
      var p = null;
      S.people.forEach(function (x) { if (x.id === id) p = x; });
      return '<span class="al-mchip">' + esc(p ? personName(p) : '?') + '<button type="button" data-act="mdel" data-id="' + esc(id) + '" aria-label="' + esc(T('Quitar ', 'Remove ') + (p ? p.name : '')) + '">&times;</button></span>';
    }).join('');
  }
  function detailsForm() {
    var F = S.form, l = lang() === 'en' ? 'en' : 'es';
    var h = field('title', T('Título', 'Title'), ' maxlength="100" required placeholder="' + esc(T('Navidad en casa de los abuelos', 'Christmas at the grandparents\'')) + '"');
    var days = '';
    for (var d = 1; d <= 31; d++) days += '<option value="' + d + '"' + (String(d) === F.day ? ' selected' : '') + '>' + d + '</option>';
    h += '<fieldset class="al-field al-date"><legend class="al-lbl">' + esc(T('Fecha', 'Date')) + '</legend>' +
      '<label><span>' + esc(T('Año', 'Year')) + '</span><input class="fam-input" id="al-f-year" type="text" inputmode="numeric" maxlength="4" data-f="year" value="' + esc(F.year) + '" placeholder="2022" required></label>' +
      '<label><span>' + esc(T('Mes (si lo sabes)', 'Month (if known)')) + '</span><select class="fam-input" id="al-f-month" data-f="month"><option value="">—</option>' +
      MONTHS[l].map(function (m, i) { return '<option value="' + (i + 1) + '"' + (String(i + 1) === F.month ? ' selected' : '') + '>' + esc(m) + '</option>'; }).join('') + '</select></label>' +
      '<label><span>' + esc(T('Día', 'Day')) + '</span><select class="fam-input" id="al-f-day" data-f="day"' + (F.month ? '' : ' disabled') + '><option value="">—</option>' + days + '</select></label></fieldset>';
    h += field('place', T('Lugar', 'Place'), ' maxlength="100" placeholder="' + esc(T('La casa del lago, la playa…', 'The lake, the beach house…')) + '"');
    var sugg = E.TAGS.concat(F.tags.filter(function (t) { return E.TAGS.map(E.fold).indexOf(E.fold(t)) < 0; }));
    h += '<div class="al-field"><span class="al-lbl" id="al-tags-l">' + esc(T('Ocasión', 'Occasion')) + '</span><div class="al-chips" role="group" aria-labelledby="al-tags-l">' +
      sugg.map(function (t) {
        var on = F.tags.some(function (x) { return E.fold(x) === E.fold(t); });
        return '<button type="button" class="al-chip" data-act="ftag" data-v="' + esc(t) + '" aria-pressed="' + on + '">' + esc(t) + '</button>';
      }).join('') + '</div><div class="al-inline"><input class="fam-input" type="text" maxlength="30" data-f="newTag" value="' + esc(F.newTag) + '" placeholder="' + esc(T('Otra (una o dos palabras)', 'Another (a word or two)')) + '" aria-label="' + esc(T('Otra ocasión', 'Another occasion')) + '">' +
      '<button class="fam-btn small ghost" type="button" data-act="tagadd">' + esc(T('Agregar', 'Add')) + '</button></div></div>';
    h += '<div class="al-field"><label class="al-lbl" for="al-f-who">' + esc(T('Quiénes estaban (opcional)', 'Who was there (optional)')) + '</label>' +
      '<div class="al-mchips">' + memberChips() + '</div>' +
      '<div class="al-inline"><input class="fam-input" id="al-f-who" type="text" list="al-people" data-f="who" value="' + esc(F.who) + '" placeholder="' + esc(T('Escribe un nombre', 'Type a name')) + '" autocomplete="off">' +
      '<button class="fam-btn small ghost" type="button" data-act="madd">' + esc(T('Agregar', 'Add')) + '</button></div>' +
      '<datalist id="al-people">' + S.people.map(function (p) { return '<option value="' + esc(personName(p)) + '"></option>'; }).join('') + '</datalist></div>';
    h += '<div class="al-field"><label class="al-lbl" for="al-f-notes">' + esc(T('Nota (opcional)', 'Note (optional)')) + '</label><textarea class="fam-input" id="al-f-notes" data-f="notes" rows="2" maxlength="500" placeholder="' + esc(T('Quién sacó las fotos, qué se celebraba…', 'Who took the photos, what was celebrated…')) + '">' + esc(F.notes) + '</textarea></div>';
    return h;
  }
  function pageNew() {
    var F = S.form;
    var h = '<section class="fam-sec al-edit"><h1 class="al-etitle">' + esc(T('Agregar un álbum', 'Add an album')) + '</h1>' +
      '<p class="al-lead">' + esc(T('Solo álbumes de cuando estuvo toda la familia (o casi toda): Navidades, veranos, bautizos, matrimonios… Los de cada casa, mejor no.', 'Only albums of the days the whole family (or most of it) was together: Christmases, summers, christenings, weddings… Not a household\'s own.')) + '</p>' + message();
    h += '<div class="al-field"><label class="al-lbl" for="al-f-link">' + esc(T('Enlace del álbum en Google Fotos', 'The album\'s Google Photos link')) + '</label>' +
      '<div class="al-inline"><input class="fam-input" id="al-f-link" type="url" inputmode="url" data-f="link" value="' + esc(F.link) + '" placeholder="https://photos.app.goo.gl/…" autocomplete="off" spellcheck="false">' +
      '<button class="fam-btn small" type="button" data-act="preview"' + (S.busy ? ' disabled' : '') + '>' + esc(S.busy && F.step === 1 ? T('Buscando…', 'Looking…') : T('Buscar el álbum', 'Find the album')) + '</button></div>' +
      '<p class="fam-note">' + esc(T('En Google Fotos abre el álbum compartido y toca Compartir → Copiar enlace. Un enlace que llegó por correo también sirve: se guarda sin los datos de quien lo recibió.', 'In Google Photos open the shared album and tap Share → Copy link. A link that came by email works too: it is kept without the recipient\'s details.')) + '</p></div>';
    if (F.step === 2 && F.preview) {
      var p = F.preview;
      h += '<div class="al-prev"><div class="al-prevcover">' + (p.cover ? '<img src="' + esc(p.cover) + '" alt="' + esc(T('Portada del álbum', 'The album\'s cover')) + '">' : A.placeholder('nuevo', F.tags, T('Sin portada', 'No cover'))) + '</div>' +
        '<div><p class="al-prevurl">' + A.icon.link + '<span>' + esc(p.url) + '</span></p>' +
        (p.warn === 'private' ? '<p class="al-warn">' + A.icon.warn + '<span>' + esc(T('Este es el enlace de un álbum, no un enlace para compartir: puede que solo lo vea su dueño. Mejor usa Compartir → Copiar enlace.', 'This is an album link, not a share link: maybe only its owner sees it. Better use Share → Copy link.')) + '</span></p>' : '') +
        (!p.cover ? '<p class="al-warn">' + A.icon.warn + '<span>' + esc(reasonText(p.reason)) + '</span></p>' : '') +
        openLink({ url: p.url }, 'al-plain', T('Ver en Google Fotos', 'See it in Google Photos')) + '</div></div>';
      h += detailsForm();
      h += '<div class="fam-row al-save"><button class="fam-btn" type="button" data-act="save"' + (S.busy ? ' disabled' : '') + '>' + esc(T('Guardar el álbum', 'Save the album')) + '</button>' +
        '<a class="fam-btn ghost" href="#/">' + esc(T('Cancelar', 'Cancel')) + '</a></div>';
    } else h += '<div class="fam-row"><a class="fam-btn ghost" href="#/">' + esc(T('Cancelar', 'Cancel')) + '</a></div>';
    return h + '</section>';
  }
  function pageEdit() {
    var F = S.form, a = F.album;
    var h = '<section class="fam-sec al-edit"><h1 class="al-etitle">' + esc(T('Editar: ', 'Edit: ') + (F.title || '')) + '</h1>' + message();
    h += '<div class="al-coverbox"><div class="al-prevcover">' + coverHtml(a, true) + '</div><div>' +
      '<p class="al-lbl">' + esc(T('Portada', 'Cover')) + '</p>' +
      '<p class="fam-note">' + esc(a.cover ? (a.coverSrc === 'upload' ? T('Una imagen subida a mano.', 'A picture uploaded by hand.') : T('La portada del álbum en Google Fotos.', 'The album\'s cover in Google Photos.'))
        : a.coverState === 'pending' ? T('Buscando la portada…', 'Fetching the cover…') : a.coverReason ? reasonText(a.coverReason) : T('Todavía no tiene portada.', 'No cover yet.')) + '</p>' +
      '<div class="fam-row"><button class="fam-btn small ghost" type="button" data-act="refresh"' + (S.busy ? ' disabled' : '') + '>' + A.icon.refresh + '<span>' + esc(T('Actualizar portada', 'Refresh cover')) + '</span></button>' +
      '<label class="fam-btn small ghost al-file">' + A.icon.upload + '<span>' + esc(T('Subir una imagen', 'Upload a picture')) + '</span><input type="file" id="al-upfile" data-act="upload" accept="image/jpeg,image/png,image/webp,image/*"></label></div>' +
      '</div></div>';
    h += '<div class="al-field"><label class="al-lbl" for="al-f-link">' + esc(T('Enlace del álbum', 'The album\'s link')) + '</label>' +
      '<input class="fam-input" id="al-f-link" type="url" data-f="link" value="' + esc(F.link) + '" autocomplete="off" spellcheck="false">' +
      '<p class="fam-note">' + esc(T('Si cambias el enlace se busca la portada del álbum nuevo.', 'If you change the link, the new album\'s cover is fetched.')) + '</p></div>';
    h += detailsForm();
    h += '<div class="fam-row al-save"><button class="fam-btn" type="button" data-act="save"' + (S.busy ? ' disabled' : '') + '>' + esc(T('Guardar cambios', 'Save changes')) + '</button>' +
      '<a class="fam-btn ghost" href="#/">' + esc(T('Cancelar', 'Cancel')) + '</a></div>';
    h += '<div class="al-danger">' + (S.confirm === 'delete'
      ? '<p><b>' + esc(T('¿Borrar este álbum de la lista?', 'Delete this album from the list?')) + '</b> ' + esc(T('Las fotos siguen en Google Fotos; un administrador puede traerlo de vuelta.', 'The photos stay in Google Photos; an admin can bring it back.')) + '</p>' +
        '<div class="fam-row"><button class="fam-btn danger" type="button" data-act="delete-yes">' + A.icon.trash + '<span>' + esc(T('Sí, borrar', 'Yes, delete')) + '</span></button><button class="fam-btn ghost" type="button" data-act="delete-no">' + esc(T('No', 'No')) + '</button></div>'
      : '<button class="fam-btn small danger ghost" type="button" data-act="delete">' + A.icon.trash + '<span>' + esc(T('Borrar el álbum', 'Delete the album')) + '</span></button>') + '</div>';
    if (S.admin) {
      h += '<details class="al-admin" data-more="hist"' + (S.hist ? ' open' : '') + '><summary>' + A.icon.history + '<span>' + esc(T('Versiones anteriores', 'Earlier versions')) + '</span></summary>';
      if (!S.hist) h += '<p class="fam-note">' + esc(T('Cargando…', 'Loading…')) + '</p>';
      else if (!S.hist.length) h += '<p class="fam-note">' + esc(T('No hay versiones anteriores.', 'No earlier versions.')) + '</p>';
      else h += '<ul class="al-hist">' + S.hist.map(function (v) {
        return '<li><span><b>' + esc(v.title || '—') + '</b><small>' + esc(dateText(v.date) + ' · ' + stamp(v.at) + (v.by ? ' · ' + shortName(v.by) : '')) + '</small></span>' +
          '<button class="fam-btn small ghost" type="button" data-act="restore" data-ver="' + esc(v.ver) + '">' + esc(T('Restaurar', 'Restore')) + '</button></li>';
      }).join('') + '</ul>';
      h += '</details>';
    }
    return h + '</section>';
  }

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
    if (r.page === 'new' && S.form) {
      document.title = T('Agregar un álbum · Álbumes', 'Add an album · Albums');
      root.innerHTML = top('#/') + pageNew();
    } else if (r.page === 'edit' && S.form) {
      document.title = T('Editar · Álbumes', 'Edit · Albums');
      root.innerHTML = top('#/') + pageEdit();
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
    S.confirm = null; S.hist = null;
    if (r.page === 'list') {
      S.form = null;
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
      if (r.page === 'new') { S.form = formFrom(null); renderAll(); window.scrollTo(0, 0); var t = document.getElementById('al-f-link'); if (t) t.focus(); return; }
      var a = (S.list || []).filter(function (x) { return x.id === r.id; })[0];
      if (!a || !a.canEdit) { S.route = { page: 'missing' }; renderAll(); return; }
      S.form = formFrom(a); renderAll(); window.scrollTo(0, 0);
    };
    if (!S.list || r.page === 'edit') { S.loading = !S.list; if (S.loading) renderAll(); loadList().then(function () { if (S.err) return renderAll(); go(); }); }
    else go();
  }
  var pollTimer = null;
  function loadList() {
    return api('GET', BASE).then(function (d) {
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
      api('GET', BASE).then(function (d) {
        S.list = d.albums || []; S.pending = d.pending || [];
        if (S.route.page === 'list') { var box = document.getElementById('al-items'); if (box) box.innerHTML = listItems(); }
        else if (S.route.page === 'edit' && S.form) {
          var a = S.list.filter(function (x) { return x.id === S.form.id; })[0];
          if (a) { S.form.album = a; var c = root.querySelector('.al-coverbox .al-prevcover'); if (c) c.innerHTML = coverHtml(a, true); }
        }
        schedulePoll();
      }, function () {});
    }, 2500 + S.polls * 1000);
  }
  function loadDeleted() {
    api('GET', BASE + '/deleted').then(function (d) { S.deleted = d.deleted || []; if (S.route.page === 'list') renderAll(); }, function () { S.deleted = []; });
  }
  function loadHist() {
    if (!S.form || !S.form.id) return;
    api('GET', BASE + '/albums/' + encodeURIComponent(S.form.id) + '/history').then(function (d) { S.hist = d.history || []; renderAll(); }, function () { S.hist = []; renderAll(); });
  }

  // ---------------------------------------------------------------
  // Actions
  // ---------------------------------------------------------------
  function preview() {
    var F = S.form;
    if (S.busy) return;
    var u = E.normalizeUrl(F.link);
    if (u.error) { S.msg = { err: 1, text: linkError(u.error) }; renderAll(); refocus('#al-f-link'); return; }
    S.busy = true; S.msg = null; renderAll();
    api('POST', BASE + '/preview', { url: F.link }).then(function (d) {
      S.busy = false;
      F.preview = d; F.step = 2; F.link = d.url;
      if (d.title && !F.title) F.title = d.title;
      var dp = d.date && !F.year ? E.dateParts(d.date) : null;
      if (dp) { F.year = String(dp.y); F.month = dp.m ? String(dp.m) : ''; F.day = dp.d ? String(dp.d) : ''; }
      renderAll();
      refocus(!d.title ? '#al-f-title' : dp ? '#al-f-place' : '#al-f-year');
    }, function (e) {
      S.busy = false;
      S.msg = { err: 1, text: errText(e) };
      renderAll(); refocus('#al-f-link');
    });
  }
  function formBody() {
    var F = S.form;
    var title = String(F.title || '').trim();
    if (!title) return { error: T('Falta el título.', 'The title is missing.'), focus: '#al-f-title' };
    var y = String(F.year || '').trim();
    if (!/^\d{4}$/.test(y)) return { error: T('Escribe el año con cuatro cifras, por ejemplo 2022.', 'Type the year with four digits, for example 2022.'), focus: '#al-f-year' };
    var date = y + (F.month ? '-' + String(F.month).padStart(2, '0') + (F.day ? '-' + String(F.day).padStart(2, '0') : '') : '');
    if (!E.checkDate(date, 9999)) return { error: T('Esa fecha no existe.', 'That date does not exist.'), focus: '#al-f-day' };
    var tags = F.tags.slice();
    if (F.newTag && F.newTag.trim()) tags.push(F.newTag.trim().toLowerCase());
    return { body: { url: F.link, title: title, date: date, place: F.place, tags: tags, members: F.members, notes: F.notes } };
  }
  function save() {
    var F = S.form;
    if (S.busy) return;
    var b = formBody();
    if (b.error) { S.msg = { err: 1, text: b.error }; renderAll(); refocus(b.focus); return; }
    if (F.id) b.body.rev = F.rev;
    else if (F.preview && F.preview.token) b.body.token = F.preview.token;
    S.busy = true; S.msg = null;
    var req = F.id ? api('PUT', BASE + '/albums/' + encodeURIComponent(F.id), b.body) : api('POST', BASE + '/albums', b.body);
    req.then(function (d) {
      S.busy = false; S.form = null;
      S.msg = { text: F.id ? T('Cambios guardados.', 'Changes saved.') : T('¡Listo! El álbum está en la lista.', 'Done! The album is on the list.') };
      S.keepMsg = true;
      S.focusId = d.album && d.album.id;
      if (location.hash === '#/' || location.hash === '') route(); else location.hash = '#/';
    }, function (e) {
      S.busy = false;
      S.msg = { err: 1, text: errText(e) };
      renderAll();
    });
  }
  function refreshCover() {
    var F = S.form;
    if (S.busy || !F || !F.id) return;
    S.busy = true; S.msg = null; renderAll();
    api('POST', BASE + '/albums/' + encodeURIComponent(F.id) + '/refresh').then(function (d) {
      S.busy = false; F.album = d.album;
      S.msg = d.reason ? { err: 1, text: reasonText(d.reason) } : { text: T('Portada actualizada.', 'Cover updated.') };
      renderAll();
    }, function (e) { S.busy = false; S.msg = { err: 1, text: errText(e) }; renderAll(); });
  }
  // A picture from the phone: made smaller here (about 1200 px, JPEG) so it fits the 2 MB cap.
  function shrink(file) {
    return new Promise(function (resolve) {
      var ok = /^image\/(jpeg|png|webp)$/.test(file.type) && file.size <= MAX_COVER;
      var url;
      try { url = URL.createObjectURL(file); } catch (e) { return resolve(ok ? file : null); }
      var img = new Image();
      img.onload = function () {
        try {
          var w = img.naturalWidth, h = img.naturalHeight, k = Math.min(1, 1200 / Math.max(w, h));
          var c = document.createElement('canvas');
          c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          URL.revokeObjectURL(url);
          c.toBlob(function (b) { resolve(b && b.size <= MAX_COVER ? b : (ok ? file : null)); }, 'image/jpeg', 0.85);
        } catch (e) { resolve(ok ? file : null); }
      };
      img.onerror = function () { try { URL.revokeObjectURL(url); } catch (e) {} resolve(ok ? file : null); };
      img.src = url;
    });
  }
  function uploadCover(input) {
    var F = S.form, f = input && input.files && input.files[0];
    if (!f || !F || !F.id || S.busy) return;
    S.busy = true; S.msg = { text: T('Subiendo la imagen…', 'Uploading the picture…') }; renderAll();
    shrink(f).then(function (blob) {
      if (!blob) { S.busy = false; S.msg = { err: 1, text: errText({ status: 415 }) }; renderAll(); return; }
      return api('POST', BASE + '/albums/' + encodeURIComponent(F.id) + '/cover', undefined, blob).then(function (d) {
        S.busy = false; F.album = d.album;
        S.msg = { text: T('Portada guardada.', 'Cover saved.') };
        renderAll();
      });
    }).catch(function (e) { S.busy = false; S.msg = { err: 1, text: errText(e) }; renderAll(); });
  }
  function del() {
    var F = S.form;
    api('DELETE', BASE + '/albums/' + encodeURIComponent(F.id)).then(function () {
      S.form = null; S.msg = { text: T('Álbum borrado de la lista.', 'Album deleted from the list.') }; S.keepMsg = true;
      location.hash = '#/';
    }, function (e) { S.confirm = null; S.msg = { err: 1, text: errText(e) }; renderAll(); });
  }
  function restore(id, ver) {
    api('POST', BASE + '/albums/' + encodeURIComponent(id) + '/restore', { ver: ver }).then(function () {
      S.msg = { text: T('Restaurado.', 'Restored.') }; S.keepMsg = true; S.deleted = null; S.hist = null; S.form = null;
      if (location.hash === '#/' || location.hash === '') route(); else location.hash = '#/';
    }, function (e) { S.msg = { err: 1, text: errText(e) }; renderAll(); });
  }
  function setLang(l) {
    if (!S.me || (l !== 'es' && l !== 'en') || S.me.lang === l) return;
    S.me.lang = l;
    renderAll();
    api('PUT', '/api/me', { lang: l }).then(function () {}, function () {});
  }
  function refocus(sel) { var el = root.querySelector(sel); if (el) el.focus(); }
  function updateList() {
    var box = document.getElementById('al-items'); if (box) box.innerHTML = listItems();
    var c = document.getElementById('al-count'); if (c) c.textContent = countText();
  }

  root.addEventListener('click', function (ev) {
    var el = ev.target.closest ? ev.target.closest('[data-act]') : null;
    if (!el || !root.contains(el) || el.tagName === 'SELECT' || el.tagName === 'INPUT') return;
    var a = el.getAttribute('data-act'), v = el.getAttribute('data-v'), id = el.getAttribute('data-id');
    if (a === 'lang') return setLang(el.getAttribute('data-lang'));
    if (a === 'reload') { location.reload(); return; }
    if (a === 'tag') {
      S.tag = E.fold(S.tag) === E.fold(v) ? '' : v;
      root.querySelectorAll('[data-act="tag"]').forEach(function (b) { b.setAttribute('aria-pressed', String(E.fold(S.tag) === E.fold(b.getAttribute('data-v')))); });
      updateList(); return;
    }
    if (a === 'covers') {
      S.busy = true; renderAll();
      api('POST', BASE + '/refresh-covers').then(function (d) {
        S.busy = false; S.pending = d.pending || [];
        S.msg = { text: d.queued ? T('Buscando ' + plural(d.queued, 'portada', 'portadas') + '…', 'Fetching ' + plural(d.queued, 'cover', 'covers') + '…') : T('No falta ninguna portada.', 'No cover is missing.') };
        S.polls = 0; renderAll(); schedulePoll();
      }, function (e) { S.busy = false; S.msg = { err: 1, text: errText(e) }; renderAll(); });
      return;
    }
    if (a === 'undelete') return restore(id, el.getAttribute('data-ver'));
    if (a === 'preview') return preview();
    if (a === 'save') return save();
    if (a === 'refresh') return refreshCover();
    if (a === 'delete') { S.confirm = 'delete'; renderAll(); refocus('[data-act="delete-no"]'); return; }
    if (a === 'delete-no') { S.confirm = null; renderAll(); return; }
    if (a === 'delete-yes') return del();
    if (a === 'restore') return restore(S.form.id, el.getAttribute('data-ver'));
    if (!S.form) return;
    if (a === 'ftag') {
      var F = S.form, has = F.tags.some(function (x) { return E.fold(x) === E.fold(v); });
      F.tags = has ? F.tags.filter(function (x) { return E.fold(x) !== E.fold(v); }) : F.tags.concat([v]);
      el.setAttribute('aria-pressed', String(!has));
      return;
    }
    if (a === 'tagadd') {
      var t = String(S.form.newTag || '').trim().toLowerCase().replace(/\s+/g, ' ');
      if (t && !S.form.tags.some(function (x) { return E.fold(x) === E.fold(t); })) S.form.tags.push(t);
      S.form.newTag = ''; renderAll(); refocus('[data-f="newTag"]'); return;
    }
    if (a === 'madd') {
      var w = E.fold(S.form.who), hit = null;
      if (!w) return;
      S.people.forEach(function (p) { if (!hit && (E.fold(personName(p)) === w || E.fold(p.name) === w || (p.nick && E.fold(p.nick) === w))) hit = p; });
      if (!hit) { var some = S.people.filter(function (p) { return E.fold(personName(p)).indexOf(w) >= 0; }); if (some.length === 1) hit = some[0]; }
      if (!hit) { S.msg = { err: 1, text: T('No encuentro a esa persona en la familia. Elige un nombre de la lista.', 'That person is not in the family list. Pick a name from the list.') }; renderAll(); refocus('#al-f-who'); return; }
      if (S.form.members.indexOf(hit.id) < 0) S.form.members.push(hit.id);
      S.form.who = ''; S.msg = null; renderAll(); refocus('#al-f-who'); return;
    }
    if (a === 'mdel') { S.form.members = S.form.members.filter(function (x) { return x !== id; }); renderAll(); refocus('#al-f-who'); return; }
  });
  root.addEventListener('input', function (ev) {
    var t = ev.target;
    if (!t || !t.getAttribute) return;
    if (t.getAttribute('data-act') === 'q') { S.q = t.value; updateList(); return; }
    var f = t.getAttribute('data-f');
    if (f && S.form) {
      S.form[f] = t.value;
      // a new link: look it up again
      if (f === 'link' && S.form.step === 2 && !S.form.id && S.form.preview && E.normalizeUrl(t.value).url !== S.form.preview.url) { S.form.step = 1; S.form.preview = null; renderAll(); refocus('#al-f-link'); }
    }
  });
  root.addEventListener('change', function (ev) {
    var t = ev.target;
    if (!t || !t.getAttribute) return;
    if (t.getAttribute('data-act') === 'year') { S.year = t.value; updateList(); return; }
    if (t.getAttribute('data-act') === 'upload') return uploadCover(t);
    var f = t.getAttribute('data-f');
    if (f === 'month' && S.form) {
      S.form.month = t.value; if (!t.value) S.form.day = '';
      var d = document.getElementById('al-f-day'); if (d) { d.disabled = !t.value; if (!t.value) d.value = ''; }
    }
    if (f === 'day' && S.form) S.form.day = t.value;
  });
  root.addEventListener('keydown', function (ev) {
    var t = ev.target;
    if (ev.key !== 'Enter' || !t || !t.getAttribute) return;
    var f = t.getAttribute('data-f');
    if (f === 'newTag') { ev.preventDefault(); var b = root.querySelector('[data-act="tagadd"]'); if (b) b.click(); }
    else if (f === 'who') { ev.preventDefault(); var c = root.querySelector('[data-act="madd"]'); if (c) c.click(); }
    else if (f === 'link' && S.form && !S.form.id) { ev.preventDefault(); preview(); }
  });
  root.addEventListener('toggle', function (ev) {
    var t = ev.target;
    if (!t || !t.getAttribute || !t.open) return;
    if (t.getAttribute('data-more') === 'admin' && !S.deleted) loadDeleted();
    if (t.getAttribute('data-more') === 'hist' && !S.hist) loadHist();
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
  if (typeof zsFamilySite !== 'function' || !zsFamilySite() || !E || !A) { elsewhere(); return; }
  var me = typeof zsFamilyMe === 'function' ? zsFamilyMe() : null;
  if (!me) { S.err = 1; S.loading = false; renderAll(); return; }
  S.me = { id: me.id, name: me.name, lang: me.lang || 'es', isAdmin: !!me.isAdmin };
  S.route = { page: 'start' };
  renderAll();
  route();
})();
