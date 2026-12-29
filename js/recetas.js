/* ================================================================
   RECETAS — the family's recipes (js/recetas.js)

   zavalaguzman.com/recetas.html, a catalog app of the family site (an
   admin turns it on in the hub's settings). The server keeps and checks
   everything (vps/family-recetas.js); the text logic (lines, scaling,
   search) is js/recetas-engine.js, the same on both sides. Nothing is
   fetched from elsewhere, and nothing is read out of a photo.

   Pages (the address keeps them, so Back works):
     #/                    the list: search (accents don't matter), tags
                           ("postre", "navidad"…), "Falta escribirla"
     #/r/<id>              a recipe: who it is from, its story, the photos
                           of the dish and of the handwritten card, the
                           ingredients (a portions control that scales the
                           amounts it can read, the rest of each line as
                           typed; tick them off) and the steps; print
     #/r/<id>/cocinar      "Cocinar": full screen, large type, one step at a
                           time (the ingredients first), the screen kept
                           awake where the browser allows it. Back closes it.
     #/r/<id>/foto/<id>    one photo, large. Back closes it.
     #/r/<id>/editar, #/nueva   the editor
   A recipe needs only its title and either its ingredients or steps, or
   one photo: a photographed card alone is a recipe ("Falta escribirla"),
   and anyone may type it in later, with the card shown above the boxes.
   Photos are made smaller here (a JPEG of about 1600 px, a card 2000 px)
   before they go to the server. What is being typed into a new recipe is
   kept on this device until it is saved (a phone's camera can reload the
   page). Spanish first, English with one tap (saved with the person).
   Phone first. Everything from the server or a person goes through esc().
   ================================================================ */
(function () {
  'use strict';

  var root = document.getElementById('rt-root');
  if (!root) return;
  var E = window.RecetasEngine;

  var BASE = '/api/family/recetas';
  var MAX_PHOTO = 8 * 1024 * 1024;
  var MAX_PHOTOS = 12;
  var PHOTO_URL = /^\/api\/family\/recetas\/photos\/[a-f0-9]{32}$/;
  var TAGS = ['postre', 'asado', 'navidad', 'once', 'cumpleaños', 'verano', 'invierno', 'sopa', 'ensalada', 'pan', 'plato de fondo', 'entrada', 'picoteo', 'bebida', 'conserva'];

  var S = {
    me: null, list: null, admin: false, people: [], err: null, loading: true,
    route: { page: 'list' }, q: '', tag: '', missing: false,
    rec: null, msg: null, busy: false, confirm: null, form: null, hist: null, deleted: null,
    want: null, cook: null, view: null, layerFrom: false, conflict: false
  };

  // ---------------------------------------------------------------
  // Words
  // ---------------------------------------------------------------
  function lang() { return (S.me && S.me.lang) || 'es'; }
  function T(es, en) { var l = lang(); return l === 'en' ? en : l === 'both' ? es + ' · ' + en : es; }
  function esc(s) { return typeof escHtml === 'function' ? escHtml(s == null ? '' : s) : String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }
  var MON = [['ene', 'Jan'], ['feb', 'Feb'], ['mar', 'Mar'], ['abr', 'Apr'], ['may', 'May'], ['jun', 'Jun'], ['jul', 'Jul'], ['ago', 'Aug'], ['sep', 'Sep'], ['oct', 'Oct'], ['nov', 'Nov'], ['dic', 'Dec']];
  function when(iso) {
    var d = iso ? new Date(iso) : null;
    if (!d || isNaN(d)) return '';
    var m = MON[d.getMonth()];
    return T(d.getDate() + ' ' + m[0] + ' ' + d.getFullYear(), m[1] + ' ' + d.getDate() + ', ' + d.getFullYear());
  }
  function stamp(iso) {
    var d = iso ? new Date(iso) : null;
    if (!d || isNaN(d)) return '';
    return when(iso) + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }
  function personName(p) { return p ? p.name + (p.nick ? ' «' + p.nick + '»' : '') : ''; }
  function photoSrc(p) { return p && PHOTO_URL.test(p.url || '') ? p.url : ''; }

  function api(method, url, body) {
    var o = { method: method, credentials: 'same-origin', headers: {} };
    if (body !== undefined) { o.headers['Content-Type'] = 'application/json'; o.body = JSON.stringify(body); }
    return fetch(url, o).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (d) {
        if (!res.ok) { var e = new Error((d && d.error) || ('http ' + res.status)); e.status = res.status; e.body = d; throw e; }
        return d;
      });
    });
  }
  function errText(e) {
    var code = e && e.body && e.body.code;
    if (code === 'empty') return T('Falta algo de la receta: escribe los ingredientes o la preparación, o agrega una foto de la tarjeta.', 'Something of the recipe is missing: type the ingredients or the steps, or add a photo of the card.');
    if (code === 'title') return T('Falta el título.', 'The title is missing.');
    if (code === 'servings') return T('Las porciones son un número entero, de 1 a 200.', 'Servings are a whole number, 1 to 200.');
    if (code === 'photo-remove') return T('Solo quien agregó una foto, o un administrador, la puede quitar.', 'Only whoever added a photo, or an admin, can take it out.');
    if (code === 'photo-gone') return T('Una foto no se alcanzó a guardar. Quítala y agrégala otra vez.', 'A photo was not kept. Take it out and add it again.');
    if (code === 'pending') return T('Hay muchas fotos esperando: guarda la receta primero.', 'Many photos are waiting: save the recipe first.');
    if (e && e.status === 403) return T('No tienes permiso para eso.', 'You are not allowed to do that.');
    if (e && e.status === 409) return T('Alguien más cambió esta receta mientras la editabas. Tu versión sigue aquí: cópiala si la necesitas y abre la nueva.', 'Someone else changed this recipe while you were editing it. Your version is still here: copy it if you need it, and open the new one.');
    if (e && e.status === 413) return T('La foto es demasiado grande (máximo 8 MB).', 'The photo is too large (8 MB at most).');
    if (e && e.status === 415) return T('Ese archivo no es una foto que se pueda guardar (JPEG, PNG o WebP).', 'That file is not a photo that can be kept (JPEG, PNG or WebP).');
    if (e && e.status === 400) return T('Revisa: ', 'Check: ') + ((e && e.message) || '');
    return T('No se pudo: ', 'It did not work: ') + ((e && e.message) || T('revisa la conexión', 'check the connection'));
  }

  // ---------------------------------------------------------------
  // Pictures
  // ---------------------------------------------------------------
  function svg(px, body, cls) {
    return '<svg class="' + (cls || 'rt-ico') + '" width="' + px + '" height="' + px + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + body + '</svg>';
  }
  var I = {
    back: svg(26, '<path d="M15 5l-7 7 7 7"/>'),
    search: svg(22, '<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>'),
    plus: svg(22, '<path d="M12 5v14M5 12h14"/>'),
    edit: svg(20, '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>'),
    trash: svg(20, '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>'),
    history: svg(20, '<path d="M4 12a8 8 0 1 0 2.4-5.7L4 8.5"/><path d="M4 4v4.5h4.5M12 8v4l3 2"/>'),
    print: svg(20, '<path d="M7 9V4h10v5"/><rect x="4" y="9" width="16" height="7" rx="1.5"/><path d="M7 14h10v6H7z"/>'),
    camera: svg(22, '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.4"/>'),
    card: svg(22, '<rect x="3.5" y="5" width="17" height="14" rx="1.5"/><path d="M7 9.5h10M7 12.5h10M7 15.5h6"/>'),
    close: svg(26, '<path d="M6 6l12 12M18 6L6 18"/>'),
    prev: svg(28, '<path d="M15 5l-7 7 7 7"/>'),
    next: svg(28, '<path d="M9 5l7 7-7 7"/>'),
    clock: svg(18, '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
    people: svg(18, '<circle cx="9" cy="9" r="3.2"/><path d="M3.5 19c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5"/><circle cx="16.5" cy="8" r="2.5"/><path d="M16 13.2c2.3.2 4 1.8 4.5 4.6"/>'),
    pen: svg(22, '<path d="M4 20l1.2-4.2L16 5l3 3L8.2 18.8z"/><path d="M14 7l3 3"/>'),
    pot: svg(22, '<path d="M4 11h16v2a7 7 0 0 1-7 7h-2a7 7 0 0 1-7-7z"/><path d="M2.5 11h19M9 7c0-1.5 1-1.5 1-3M14 7c0-1.5 1-1.5 1-3"/>'),
    sun: svg(18, '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8"/>')
  };
  // the app's picture: a pot on the stove with a recipe card
  function logo(px) {
    return '<svg width="' + px + '" height="' + px + '" viewBox="0 0 84 84" aria-hidden="true" focusable="false">' +
      '<rect x="44" y="10" width="30" height="38" rx="3" transform="rotate(8 59 29)" fill="#FFFCF5" stroke="#B5462F" stroke-width="2.6"/>' +
      '<path d="M50 22l18 2.5M49.2 28l18 2.5M48.4 34l12 1.7" stroke="#C99A6B" stroke-width="2.2" stroke-linecap="round" transform="rotate(8 59 29)"/>' +
      '<path d="M22 24c0-4 4-4 4-8M32 24c0-4 4-4 4-8" stroke="#C99A6B" stroke-width="2.6" stroke-linecap="round" fill="none"/>' +
      '<path d="M8 38h48v8a18 18 0 0 1-18 18h-12A18 18 0 0 1 8 46z" fill="#B5462F"/>' +
      '<path d="M4 38h56" stroke="#7E2A1B" stroke-width="4" stroke-linecap="round"/>' +
      '<path d="M14 46a12 12 0 0 0 10 10" stroke="#E7957F" stroke-width="2.6" stroke-linecap="round" fill="none"/>' +
      '<path d="M6 72h56" stroke="#5B4A3A" stroke-width="3" stroke-linecap="round"/>' +
      '<path d="M22 64l-4 8M42 64l4 8" stroke="#5B4A3A" stroke-width="3" stroke-linecap="round"/></svg>';
  }
  // a recipe with no photo: a drawn plate in a colour of its own
  var TINTS = [['#F7E3D6', '#B5462F'], ['#E8EFD9', '#5E7F3C'], ['#F6EBCF', '#A0722A'], ['#E3ECF1', '#3F6A85'], ['#F1E2EA', '#8A4466']];
  function placeholder(id) {
    var h = 0, s = String(id || '');
    for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
    var t = TINTS[h % TINTS.length];
    return '<svg class="rt-ph" viewBox="0 0 120 90" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false"><rect width="120" height="90" fill="' + t[0] + '"/>' +
      '<ellipse cx="60" cy="50" rx="34" ry="22" fill="#fff" stroke="' + t[1] + '" stroke-width="2.5"/><ellipse cx="60" cy="50" rx="21" ry="13" fill="none" stroke="' + t[1] + '" stroke-width="1.8" opacity=".55"/>' +
      '<path d="M18 30v34M14 30v10a4 4 0 0 0 8 0V30M102 30c-5 6-5 16 0 18v16" stroke="' + t[1] + '" stroke-width="2.5" stroke-linecap="round" fill="none"/></svg>';
  }

  // ---------------------------------------------------------------
  // What this person keeps on this device: ticked ingredients, the cooking text size, a draft
  // ---------------------------------------------------------------
  var PREF_KEY = null, DRAFT_KEY = null;
  var P = { ticks: {}, size: 30 };
  function loadPrefs() {
    try {
      var d = JSON.parse(localStorage.getItem(PREF_KEY) || 'null');
      if (d && typeof d === 'object') {
        if (d.ticks && typeof d.ticks === 'object') P.ticks = d.ticks;
        if (d.size >= 20 && d.size <= 56) P.size = d.size;
      }
    } catch (e) {}
  }
  function savePrefs() {
    try {
      var keys = Object.keys(P.ticks);
      if (keys.length > 40) keys.slice(0, keys.length - 40).forEach(function (k) { delete P.ticks[k]; });
      localStorage.setItem(PREF_KEY, JSON.stringify(P));
    } catch (e) {}
  }
  function ticksOf(id) { var t = P.ticks[id]; return Array.isArray(t) ? t : []; }
  function setTick(id, i, on) {
    var t = ticksOf(id).filter(function (x) { return x !== i; });
    if (on) t.push(i);
    if (t.length) { delete P.ticks[id]; P.ticks[id] = t; } else delete P.ticks[id];
    savePrefs();
  }
  function saveDraft() {
    var F = S.form;
    if (!F || !DRAFT_KEY) return;
    try { localStorage.setItem(DRAFT_KEY, JSON.stringify({ key: F.id || 'new', rev: F.rev, at: Date.now(), form: F })); } catch (e) {}
  }
  function takeDraft(key, rev) {
    try {
      var d = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null');
      if (!d || d.key !== key || !d.form || Date.now() - d.at > 20 * 3600 * 1000) return null;
      if (key !== 'new' && d.rev !== rev) return null;
      return d.form;
    } catch (e) { return null; }
  }
  function dropDraft() { try { localStorage.removeItem(DRAFT_KEY); } catch (e) {} }

  // ---------------------------------------------------------------
  // Pages
  // ---------------------------------------------------------------
  function top(back) {
    var l = lang();
    return '<header class="fam-top rt-noprint">' +
      (back ? '<a class="rt-back" href="' + back + '">' + I.back + '<span>' + esc(T('Recetas', 'Recipes')) + '</span></a>'
        : '<a class="rt-back" href="/">' + I.back + '<span>' + esc(T('Familia', 'Family')) + '</span></a>') +
      '<div class="fam-lang" role="group" aria-label="' + esc(T('Idioma', 'Language')) + '">' +
      '<button type="button" data-act="lang" data-lang="es" aria-pressed="' + (l !== 'en') + '">ES</button>' +
      '<button type="button" data-act="lang" data-lang="en" aria-pressed="' + (l === 'en') + '">EN</button></div></header>';
  }
  function message() {
    if (!S.msg) return '';
    return '<p class="fam-msg rt-msg rt-noprint ' + (S.msg.err ? 'err' : 'ok') + '" role="' + (S.msg.err ? 'alert' : 'status') + '">' + esc(S.msg.text) + '</p>';
  }

  // ---- the list ----
  function filtered() {
    return (S.list || []).filter(function (r) {
      if (S.missing && !r.missing) return false;
      if (S.tag && !r.tags.some(function (t) { return E.fold(t) === E.fold(S.tag); })) return false;
      return E.matches(r, S.q);
    });
  }
  function allTags() {
    var c = {};
    (S.list || []).forEach(function (r) { r.tags.forEach(function (t) { var k = E.fold(t); if (!c[k]) c[k] = { t: t, n: 0 }; c[k].n++; }); });
    return Object.keys(c).map(function (k) { return c[k]; }).sort(function (a, b) { return b.n - a.n || a.t.localeCompare(b.t, 'es'); });
  }
  function metaLine(r) {
    var bits = [];
    if (r.servings) bits.push(plural(r.servings, T('porción', 'serving'), T('porciones', 'servings')));
    if (r.time) bits.push(r.time);
    return bits.join(' · ');
  }
  function listItems() {
    var list = filtered();
    if (!list.length) return '<p class="fam-empty">' + esc(T('Nada con eso. Prueba con otra palabra.', 'Nothing matches. Try another word.')) + '</p>';
    return '<ul class="rt-list">' + list.map(function (r) {
      var img = PHOTO_URL.test(r.cover || '') ? '<img src="' + esc(r.cover) + '" alt="" loading="lazy" decoding="async"' + (r.coverKind === 'tarjeta' ? ' class="card"' : '') + '>' : placeholder(r.id);
      var meta = metaLine(r);
      return '<li><a class="rt-item' + (r.missing ? ' missing' : '') + '" href="#/r/' + encodeURIComponent(r.id) + '">' +
        '<span class="rt-thumb">' + img + (r.missing ? '<span class="rt-badge">' + I.pen + '<span>' + esc(T('Falta escribirla', 'Still to type in')) + '</span></span>' : '') + '</span>' +
        '<span class="rt-itxt"><b>' + esc(r.title) + '</b>' +
        (r.from || r.members.length ? '<small class="rt-from">' + esc([r.from].concat(r.members.map(personName)).filter(Boolean).join(' · ')) + '</small>' : '') +
        (meta ? '<small>' + esc(meta) + '</small>' : '') +
        (r.tags.length ? '<span class="rt-marks">' + r.tags.map(function (t) { return '<span class="rt-tag">' + esc(t) + '</span>'; }).join('') + '</span>' : '') +
        '</span></a></li>';
    }).join('') + '</ul>';
  }
  function countText() {
    var n = filtered().length, all = (S.list || []).length;
    return n === all ? plural(all, T('receta', 'recipe'), T('recetas', 'recipes')) : T(n + ' de ' + all, n + ' of ' + all);
  }
  function pageList() {
    var list = S.list || [];
    var h = '<section class="rt-hero rt-noprint">' + logo(76) + '<div><h1>' + esc(T('Las recetas de la familia', 'The family\'s recipes')) + '</h1>' +
      '<p>' + esc(T('Las de siempre, con su historia y la tarjeta escrita a mano.', 'The ones we always make, with their story and the handwritten card.')) + '</p></div></section>';
    if (!list.length) {
      h += '<section class="fam-sec rt-empty"><h2 class="fam-h2">' + esc(T('Todavía no hay recetas', 'No recipes yet')) + '</h2>' +
        '<p>' + esc(T('Agrega la primera: la que siempre te piden, la de un cumpleaños, la que estaba en el cuaderno de la cocina. Basta con el título y los ingredientes, o con una foto de la tarjeta escrita a mano: alguien la escribe después.', 'Add the first one: the one everyone asks you for, a birthday one, the one in the kitchen notebook. A title and the ingredients are enough, or just a photo of the handwritten card: someone can type it in later.')) + '</p>' +
        '<a class="fam-btn" href="#/nueva">' + I.plus + '<span>' + esc(T('Agregar la primera receta', 'Add the first recipe')) + '</span></a></section>';
      return h + adminDeleted();
    }
    h += '<div class="rt-listbar rt-noprint"><label class="rt-search"><span class="rt-sr">' + esc(T('Buscar', 'Search')) + '</span>' + I.search +
      '<input id="rt-q" type="search" data-act="q" value="' + esc(S.q) + '" placeholder="' + esc(T('Receta, ingrediente o de quién es…', 'Recipe, ingredient or whose…')) + '" autocomplete="off"></label>' +
      '<a class="fam-btn small" href="#/nueva">' + I.plus + '<span>' + esc(T('Agregar', 'Add')) + '</span></a></div>';
    var missing = list.filter(function (r) { return r.missing; }).length;
    var tags = allTags();
    if (tags.length || missing) {
      h += '<div class="rt-filters rt-noprint" role="group" aria-label="' + esc(T('Filtrar', 'Filter')) + '">' +
        (missing ? '<button type="button" class="rt-chip miss" data-act="missing" aria-pressed="' + S.missing + '">' + I.pen + esc(T('Falta escribirla', 'Still to type in')) + ' <span>' + missing + '</span></button>' : '') +
        tags.map(function (t) {
          return '<button type="button" class="rt-chip" data-act="tag" data-v="' + esc(t.t) + '" aria-pressed="' + (E.fold(S.tag) === E.fold(t.t)) + '">' + esc(t.t) + ' <span>' + t.n + '</span></button>';
        }).join('') + '</div>';
    }
    if (missing && !S.missing) {
      h += '<p class="rt-invite rt-noprint">' + esc(missing === 1 ? T('Hay una receta que está solo en la foto de su tarjeta. ¿La escribes tú?', 'One recipe is only a photo of its card. Will you type it in?')
        : T('Hay ' + missing + ' recetas que están solo en la foto de su tarjeta. ¿Escribes una?', missing + ' recipes are only a photo of their card. Will you type one in?')) +
        ' <button type="button" class="fam-link" data-act="missing">' + esc(T('Verlas', 'See them')) + '</button></p>';
    }
    h += '<p class="rt-count rt-noprint" id="rt-count">' + esc(countText()) + '</p><div id="rt-items">' + listItems() + '</div>';
    return h + adminDeleted();
  }
  function adminDeleted() {
    if (!S.admin) return '';
    var h = '<details class="rt-admin rt-noprint" data-more="deleted"' + (S.deleted ? ' open' : '') + '><summary>' + esc(T('Administrar: recetas borradas', 'Admin: deleted recipes')) + '</summary>';
    if (!S.deleted) return h + '<p class="fam-note">' + esc(T('Cargando…', 'Loading…')) + '</p></details>';
    if (!S.deleted.length) return h + '<p class="fam-note">' + esc(T('No hay recetas borradas.', 'No deleted recipes.')) + '</p></details>';
    return h + '<ul class="rt-hist">' + S.deleted.map(function (d) {
      return '<li><span><b>' + esc(d.title) + '</b><small>' + esc((d.from ? d.from : '') + (d.addedBy ? (d.from ? ' · ' : '') + T('la agregó ', 'added by ') + personName(d.addedBy) : '')) + '</small></span>' +
        '<button class="fam-btn small ghost" type="button" data-act="undelete" data-id="' + esc(d.id) + '" data-ver="' + esc(d.ver) + '">' + esc(T('Restaurar', 'Restore')) + '</button></li>';
    }).join('') + '</ul></details>';
  }

  // ---- a recipe ----
  function scale() {
    var r = S.rec;
    if (!r) return 1;
    if (r.servings) return E.factor(r.servings, S.want || r.servings);
    return S.want || 1;
  }
  function scaleHtml() {
    var r = S.rec, k = scale();
    if (!E.ingredientItems(r.ingredients).some(function (x) { return !x.head && E.parseQty(x.text); })) return '';
    if (r.servings) {
      var n = S.want || r.servings;
      return '<div class="rt-scale rt-noprint" role="group" aria-label="' + esc(T('Porciones', 'Servings')) + '"><span class="rt-tl">' + esc(T('Porciones', 'Servings')) + '</span>' +
        '<div class="rt-stepper"><button type="button" data-act="want" data-v="-1" aria-label="' + esc(T('Menos porciones', 'Fewer servings')) + '"' + (n <= 1 ? ' disabled' : '') + '>−</button>' +
        '<output id="rt-want" aria-live="polite">' + n + '</output>' +
        '<button type="button" data-act="want" data-v="1" aria-label="' + esc(T('Más porciones', 'More servings')) + '"' + (n >= 200 ? ' disabled' : '') + '>+</button></div>' +
        (n !== r.servings ? '<button type="button" class="fam-link" data-act="want0">' + esc(T('Como está escrita (' + r.servings + ')', 'As written (' + r.servings + ')')) + '</button>' : '') + '</div>';
    }
    return '<div class="rt-scale rt-noprint" role="group" aria-label="' + esc(T('Cantidad', 'Amount')) + '"><span class="rt-tl">' + esc(T('Cantidad', 'Amount')) + '</span><div class="rt-seg">' +
      [[0.5, '½'], [1, '×1'], [2, '×2'], [3, '×3']].map(function (o) {
        return '<button type="button" data-act="times" data-v="' + o[0] + '" aria-pressed="' + (Math.abs(k - o[0]) < 1e-9) + '"' + (o[0] === 0.5 ? ' aria-label="' + esc(T('La mitad', 'Half')) + '"' : '') + '>' + o[1] + '</button>';
      }).join('') + '</div></div>';
  }
  function ingredientsList(k, cls) {
    var r = S.rec, items = E.ingredientItems(r.ingredients), ticks = ticksOf(r.id), skipped = 0, i = -1;
    var h = '<ul class="rt-ings ' + (cls || '') + '">' + items.map(function (x) {
      if (x.head) return '<li class="rt-ihead">' + esc(x.text) + '</li>';
      i++;
      var s = E.scaleLine(x.text, k), on = ticks.indexOf(i) >= 0;
      var shown = s.scaled && s.qty !== undefined ? '<b class="rt-q">' + esc(s.qty) + '</b>' + esc(s.rest) : esc(s.text);
      var flag = Math.abs(k - 1) > 1e-9 && !s.scaled;
      if (flag) skipped++;
      return '<li><label class="rt-ing' + (on ? ' done' : '') + '"><input type="checkbox" data-act="tick" data-i="' + i + '"' + (on ? ' checked' : '') + '>' +
        '<span>' + shown + (flag ? '<span class="rt-noscale" title="' + esc(T('Esta cantidad no se ajusta sola', 'This amount does not scale by itself')) + '"> *</span>' : '') + '</span></label></li>';
    }).join('') + '</ul>';
    if (skipped) h += '<p class="fam-note rt-skipnote">' + esc(T('* Estas líneas quedan como están escritas: ajústalas a ojo.', '* These lines stay as written: adjust them by eye.')) + '</p>';
    return h;
  }
  function stepsList(cls) {
    var n = 0;
    return '<ol class="rt-steps ' + (cls || '') + '">' + E.stepItems(S.rec.steps).map(function (x) {
      if (x.head) return '<li class="rt-shead">' + esc(x.text) + '</li>';
      n++;
      return '<li><span class="rt-sn" aria-hidden="true">' + n + '</span><p>' + esc(x.text) + '</p></li>';
    }).join('') + '</ol>';
  }
  function photosOf(kind) { return (S.rec.photos || []).filter(function (p) { return p.kind === kind && photoSrc(p); }); }
  function photoTile(p, big) {
    return '<a class="rt-photo' + (big ? ' big' : '') + (p.kind === 'tarjeta' ? ' card' : '') + '" data-act="photo" href="#/r/' + encodeURIComponent(S.rec.id) + '/foto/' + p.id + '" aria-label="' +
      esc(p.kind === 'tarjeta' ? T('Ver la tarjeta en grande', 'See the card large') : T('Ver la foto en grande', 'See the photo large')) + '"><img src="' + esc(photoSrc(p)) + '" alt="" decoding="async"' + (big ? '' : ' loading="lazy"') + '></a>';
  }
  function recipeHead() {
    var r = S.rec;
    var h = '<section class="rt-head">' + (r.tags.length ? '<p class="rt-kicker">' + r.tags.slice(0, 3).map(esc).join(' · ') + '</p>' : '') + '<h1>' + esc(r.title) + '</h1>';
    var from = [r.from].concat(r.members.filter(function (m) { return !m.gone; }).map(personName)).filter(Boolean);
    if (from.length) h += '<p class="rt-fromline">' + esc(from.join(' · ')) + '</p>';
    var meta = [];
    if (r.servings) meta.push('<span>' + I.people + esc(plural(r.servings, T('porción', 'serving'), T('porciones', 'servings'))) + '</span>');
    if (r.time) meta.push('<span>' + I.clock + esc(r.time) + '</span>');
    if (meta.length) h += '<p class="rt-meta">' + meta.join('') + '</p>';
    return h + '</section>';
  }
  function pageRecipe() {
    var r = S.rec;
    var dish = photosOf('plato'), card = photosOf('tarjeta');
    var h = recipeHead() + message();
    if (dish.length) h += '<section class="rt-dish">' + photoTile(dish[0], true) + (dish.length > 1 ? '<div class="rt-strip">' + dish.slice(1).map(function (p) { return photoTile(p); }).join('') + '</div>' : '') + '</section>';
    if (r.missing) {
      h += '<section class="rt-missing rt-noprint"><h2>' + I.pen + esc(T('Falta escribirla', 'Still to type in')) + '</h2>' +
        '<p>' + esc(T('Esta receta está solo en la foto de su tarjeta. Si la puedes leer, escríbela para que quede para todos: cualquiera de la familia puede.', 'This recipe is only in the photo of its card. If you can read it, type it in so everyone has it: anyone in the family can.')) + '</p>' +
        '<a class="fam-btn" href="#/r/' + encodeURIComponent(r.id) + '/editar">' + I.pen + '<span>' + esc(T('Escribirla ahora', 'Type it in now')) + '</span></a></section>';
    }
    h += '<div class="fam-row rt-actions rt-noprint">' +
      '<a class="fam-btn rt-cookbtn" href="#/r/' + encodeURIComponent(r.id) + '/cocinar" data-act="cook">' + I.pot + '<span>' + esc(T('Cocinar', 'Cook')) + '</span></a>' +
      '<button class="fam-btn ghost small" type="button" data-act="print">' + I.print + '<span>' + esc(T('Imprimir', 'Print')) + '</span></button>' +
      '<a class="fam-btn ghost small" href="#/r/' + encodeURIComponent(r.id) + '/editar">' + I.edit + '<span>' + esc(T('Editar', 'Edit')) + '</span></a></div>';
    if (r.story) h += '<section class="rt-story"><h2 class="rt-h2">' + esc(T('La historia', 'The story')) + '</h2>' + r.story.split('\n').map(function (l) { return l ? '<p>' + esc(l) + '</p>' : ''; }).join('') + '</section>';
    var hasIng = E.ingredientItems(r.ingredients).length, hasSteps = E.stepItems(r.steps).length;
    if (hasIng || hasSteps) h += '<div class="rt-body">';
    if (hasIng) h += ingSection();
    if (hasSteps) h += '<section class="rt-sec"><h2 class="rt-h2">' + esc(T('Preparación', 'Method')) + '</h2>' + stepsList() + '</section>';
    if (hasIng || hasSteps) h += '</div>';
    if (card.length) {
      h += '<section class="rt-cardsec' + (r.missing ? ' only' : '') + '"><h2 class="rt-h2">' + I.card + esc(card.length > 1 ? T('Las tarjetas originales', 'The original cards') : T('La tarjeta original', 'The original card')) + '</h2>' +
        '<div class="rt-cards">' + card.map(function (p) { return photoTile(p, r.missing); }).join('') + '</div></section>';
    }
    return h + recipeFoot();
  }
  function recipeFoot() {
    var r = S.rec;
    var by = [r.addedBy ? T('La agregó ', 'Added by ') + personName(r.addedBy) + ' · ' + when(r.addedAt) : '',
      r.updatedBy && r.rev > 1 ? T('Último cambio: ', 'Last change: ') + personName(r.updatedBy) + ' · ' + stamp(r.updatedAt) : ''].filter(Boolean);
    var h = '<section class="rt-foot rt-noprint"><p class="fam-note">' + by.map(esc).join('<br>') + '</p><div class="fam-row">' +
      '<a class="fam-btn small ghost" href="#/r/' + encodeURIComponent(r.id) + '/editar">' + I.edit + '<span>' + esc(T('Editar', 'Edit')) + '</span></a>';
    if (r.canDelete) {
      h += S.confirm === 'recipe'
        ? '<span class="rt-confirm">' + esc(T('¿Borrar «' + r.title + '»?', 'Delete "' + r.title + '"?')) + ' <button class="fam-btn small danger" type="button" data-act="del">' + esc(T('Sí, borrar', 'Yes, delete')) + '</button> <button class="fam-btn small ghost" type="button" data-act="unconfirm">' + esc(T('No', 'No')) + '</button></span>'
        : '<button class="fam-btn small danger ghost" type="button" data-act="delconfirm">' + I.trash + '<span>' + esc(T('Borrar', 'Delete')) + '</span></button>';
    }
    if (S.admin) h += '<button class="fam-btn small ghost" type="button" data-act="hist">' + I.history + '<span>' + esc(T('Historial', 'History')) + '</span></button>';
    h += '</div>';
    if (S.admin && S.hist) {
      h += '<div class="rt-admin"><h3 class="rt-h3">' + esc(T('Versiones anteriores', 'Earlier versions')) + '</h3>';
      if (!S.hist.length) h += '<p class="fam-note">' + esc(T('Todavía no hay versiones anteriores.', 'No earlier versions yet.')) + '</p>';
      else h += '<ul class="rt-hist">' + S.hist.map(function (v) {
        return '<li><span><b>' + esc(v.title) + '</b><small>' + esc(T('versión ', 'version ') + v.rev + ' · ' + stamp(v.at) + (v.by ? ' · ' + personName(v.by) : '') + (v.missing ? T(' · solo fotos', ' · photos only') : '')) + '</small></span>' +
          (S.confirm === 'ver:' + v.ver ? '<span class="rt-confirm"><button class="fam-btn small danger" type="button" data-act="restore" data-ver="' + esc(v.ver) + '">' + esc(T('Sí, volver a esta', 'Yes, go back to it')) + '</button> <button class="fam-btn small ghost" type="button" data-act="unconfirm">' + esc(T('No', 'No')) + '</button></span>'
            : '<button class="fam-btn small ghost" type="button" data-act="verconfirm" data-ver="' + esc(v.ver) + '">' + esc(T('Restaurar', 'Restore')) + '</button>') + '</li>';
      }).join('') + '</ul>';
      h += '</div>';
    }
    return h + '</section>';
  }
  function ingSection() {
    var anyTick = ticksOf(S.rec.id).length > 0;
    return '<section class="rt-sec" id="rt-ingsec"><div class="rt-sechead"><h2 class="rt-h2" tabindex="-1">' + esc(T('Ingredientes', 'Ingredients')) + '</h2>' +
      (anyTick ? '<button type="button" class="fam-link rt-noprint" data-act="untick">' + esc(T('Desmarcar todo', 'Untick all')) + '</button>' : '') + '</div>' +
      scaleHtml() + '<div id="rt-ings">' + ingredientsList(scale()) + '</div></section>';
  }
  // after a change of portions or a tick: the ingredients alone (the photos stay as they are)
  function refreshIngs() {
    var box = document.getElementById('rt-ingsec');
    if (box && S.rec) box.outerHTML = ingSection();
  }

  // ---- "Cocinar": one step at a time, large ----
  function cookSlides() {
    var r = S.rec, k = scale(), out = [];
    var ings = E.ingredientItems(r.ingredients);
    if (ings.length) out.push({ kind: 'ings' });
    var head = '';
    E.stepItems(r.steps).forEach(function (x) { if (x.head) head = x.text; else out.push({ kind: 'step', text: x.text, head: head }); });
    if (!out.length) photosOf('tarjeta').concat(photosOf('plato')).forEach(function (p) { out.push({ kind: 'photo', photo: p }); });
    return { slides: out, k: k, steps: out.filter(function (s) { return s.kind === 'step'; }).length };
  }
  function cookHtml() {
    var C = S.cook, r = S.rec, all = cookSlides(), sl = all.slides, i = Math.max(0, Math.min(C.i, sl.length - 1)), s = sl[i];
    C.i = i;
    var label = !s ? '' : s.kind === 'ings' ? T('Antes de empezar', 'Before you start') : s.kind === 'step' ? T('Paso ' + stepNo(sl, i) + ' de ' + all.steps, 'Step ' + stepNo(sl, i) + ' of ' + all.steps) : T('Foto ' + (i + 1) + ' de ' + sl.length, 'Photo ' + (i + 1) + ' of ' + sl.length);
    var body = '';
    if (!s) body = '<p class="rt-cstep">' + esc(T('Esta receta todavía no tiene pasos.', 'This recipe has no steps yet.')) + '</p>';
    else if (s.kind === 'ings') body = '<h2 class="rt-ctitle">' + esc(T('Ingredientes', 'Ingredients')) + '</h2>' + ingredientsList(all.k, 'big');
    else if (s.kind === 'step') body = (s.head ? '<p class="rt-chead">' + esc(s.head) + '</p>' : '') + '<p class="rt-cstep">' + esc(s.text) + '</p>';
    else body = '<img class="rt-cphoto" src="' + esc(photoSrc(s.photo)) + '" alt="' + esc(s.photo.kind === 'tarjeta' ? T('La tarjeta de la receta', 'The recipe card') : T('Foto del plato', 'Photo of the dish')) + '">';
    var last = i >= sl.length - 1;
    return '<div class="rt-cbar"><button type="button" class="rt-icon" data-act="layer-close" aria-label="' + esc(T('Cerrar Cocinar', 'Close cooking')) + '">' + I.close + '</button>' +
      '<b class="rt-ctop"><span>' + esc(r.title) + '</span><small id="rt-cpos" aria-live="polite">' + esc(label) + '</small></b>' +
      '<button type="button" class="rt-icon" data-act="csize" data-v="-4" aria-label="' + esc(T('Letra más chica', 'Smaller text')) + '"><span class="rt-aa" aria-hidden="true">A−</span></button>' +
      '<button type="button" class="rt-icon" data-act="csize" data-v="4" aria-label="' + esc(T('Letra más grande', 'Bigger text')) + '"><span class="rt-aa big" aria-hidden="true">A+</span></button></div>' +
      '<div class="rt-cprog" aria-hidden="true"><i style="width:' + Math.round((i + 1) / Math.max(1, sl.length) * 100) + '%"></i></div>' +
      '<div class="rt-cpage' + (s && s.kind === 'photo' ? ' photo' : '') + '" id="rt-cpage" style="--rt-size:' + P.size + 'px">' + body + '</div>' +
      (C.awake ? '<p class="rt-awake">' + I.sun + esc(T('La pantalla se queda encendida', 'The screen stays on')) + '</p>' : '') +
      '<div class="rt-cnav"><button type="button" class="fam-btn ghost" data-act="cprev"' + (i <= 0 ? ' disabled' : '') + '>' + I.prev + '<span>' + esc(T('Anterior', 'Back')) + '</span></button>' +
      (last ? '<button type="button" class="fam-btn" data-act="layer-close">' + esc(T('¡Listo!', 'Done!')) + '</button>'
        : '<button type="button" class="fam-btn" data-act="cnext"><span>' + esc(T('Siguiente', 'Next')) + '</span>' + I.next + '</button>') + '</div>';
  }
  function stepNo(sl, i) { var n = 0; for (var j = 0; j <= i; j++) if (sl[j].kind === 'step') n++; return n; }

  // ---- one photo, large ----
  function viewerHtml() {
    var V = S.view, list = (S.rec.photos || []).filter(photoSrc), i = list.findIndex(function (p) { return p.id === V.id; });
    if (i < 0) i = 0;
    var p = list[i];
    if (!p) return '';
    var cap = (p.kind === 'tarjeta' ? T('La tarjeta escrita a mano', 'The handwritten card') : T('Foto del plato', 'Photo of the dish')) + (p.by ? T(' · la subió ', ' · added by ') + personName(p.by) : '');
    return '<div class="rt-vbar"><button type="button" class="rt-icon" data-act="layer-close" aria-label="' + esc(T('Cerrar la foto', 'Close the photo')) + '">' + I.close + '</button>' +
      '<b class="rt-ctop"><span>' + esc(S.rec.title) + '</span><small>' + esc(list.length > 1 ? (i + 1) + ' / ' + list.length : '') + '</small></b>' +
      '<a class="fam-btn small ghost" href="' + esc(photoSrc(p)) + '" target="_blank" rel="noopener">' + esc(T('Abrir en grande', 'Open full size')) + '</a></div>' +
      '<figure class="rt-vfig"><img src="' + esc(photoSrc(p)) + '" alt="' + esc(cap) + '"><figcaption>' + esc(cap) + '</figcaption></figure>' +
      (list.length > 1 ? '<div class="rt-cnav"><button type="button" class="fam-btn ghost" data-act="vgo" data-id="' + esc(list[(i - 1 + list.length) % list.length].id) + '">' + I.prev + '<span>' + esc(T('Anterior', 'Previous')) + '</span></button>' +
        '<button type="button" class="fam-btn ghost" data-act="vgo" data-id="' + esc(list[(i + 1) % list.length].id) + '"><span>' + esc(T('Siguiente', 'Next')) + '</span>' + I.next + '</button></div>' : '');
  }

  // ---- the layers (a <dialog> over the page; the address has them, so Back closes them) ----
  var layer = null;
  function layerEl() {
    if (layer) return layer;
    layer = document.createElement('dialog');
    layer.className = 'rt-layer fam';
    layer.addEventListener('cancel', function (ev) { ev.preventDefault(); closeLayer(); });
    layer.addEventListener('click', onLayerClick);
    layer.addEventListener('change', onLayerChange);
    layer.addEventListener('touchstart', function (ev) { var t = ev.touches[0]; touch = t ? { x: t.clientX, y: t.clientY } : null; }, { passive: true });
    layer.addEventListener('touchend', onSwipe, { passive: true });
    document.body.appendChild(layer);
    return layer;
  }
  function renderLayer(focusSel) {
    var d = layerEl();
    if (!S.cook && !S.view) return hideLayer();
    var keep = d.querySelector('#rt-cpage'), top = keep ? keep.scrollTop : 0;
    d.className = 'rt-layer fam ' + (S.cook ? 'cook' : 'viewer');
    d.setAttribute('aria-label', S.cook ? T('Cocinar: ', 'Cooking: ') + S.rec.title : T('Foto: ', 'Photo: ') + S.rec.title);
    d.innerHTML = S.cook ? cookHtml() : viewerHtml();
    if (!d.open) { if (typeof d.showModal === 'function') d.showModal(); else d.setAttribute('open', ''); }
    document.documentElement.classList.add('rt-noscroll');
    var pg = d.querySelector('#rt-cpage'); if (pg && focusSel === 'keep') pg.scrollTop = top;
    var f = focusSel && focusSel !== 'keep' ? d.querySelector(focusSel) : null;
    if (f) f.focus(); else if (!focusSel) { var b = d.querySelector('[data-act="layer-close"]'); if (b) b.focus(); }
  }
  function hideLayer() {
    releaseAwake();
    var was = S.cook ? 'cook' : S.view ? 'view' : null;
    S.cook = null; S.view = null;
    if (!layer) return;
    if (layer.open) { if (typeof layer.close === 'function') layer.close(); else layer.removeAttribute('open'); }
    layer.innerHTML = '';
    document.documentElement.classList.remove('rt-noscroll');
    var back = was === 'cook' ? root.querySelector('[data-act="cook"]') : null;
    if (back) back.focus({ preventScroll: true });
  }
  // the close button, Escape, "¡Listo!": back in history when it was opened here, else the address loses its part
  function closeLayer() {
    if (!S.rec) return hideLayer();
    if (S.layerFrom) { S.layerFrom = false; history.back(); return; }
    history.replaceState(history.state, '', location.pathname + location.search + '#/r/' + encodeURIComponent(S.rec.id));
    hideLayer();
  }
  function openCook() {
    S.view = null;
    S.cook = { i: 0, awake: false, lock: null };
    renderLayer();
    askAwake();
  }
  // the screen stays awake while cooking, where the browser allows it (and again when the phone comes back on)
  function askAwake() {
    var C = S.cook;
    if (!C || C.lock) return;
    try {
      if (!navigator.wakeLock || typeof navigator.wakeLock.request !== 'function') return;
      navigator.wakeLock.request('screen').then(function (l) {
        if (S.cook !== C) { try { l.release(); } catch (e) {} return; }
        C.lock = l; C.awake = true;
        l.addEventListener && l.addEventListener('release', function () { if (S.cook === C) { C.lock = null; C.awake = false; renderLayer('keep'); } });
        renderLayer('keep');
      }, function () {});
    } catch (e) {}
  }
  function releaseAwake() {
    var C = S.cook;
    if (C && C.lock) { var l = C.lock; C.lock = null; try { l.release(); } catch (e) {} }
  }
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible' && S.cook) askAwake(); });
  function cookGo(d) {
    var C = S.cook;
    if (!C) return;
    var n = cookSlides().slides.length;
    var to = Math.max(0, Math.min(n - 1, C.i + d));
    if (to === C.i) return;
    C.i = to;
    renderLayer(d > 0 ? '[data-act="cnext"], .rt-cnav [data-act="layer-close"]' : '[data-act="cprev"]');
    var pg = document.getElementById('rt-cpage'); if (pg) pg.scrollTop = 0;
  }
  var touch = null;
  function onSwipe(ev) {
    if (!touch || !S.cook) return;
    var t = ev.changedTouches[0];
    if (!t) return;
    var dx = t.clientX - touch.x, dy = t.clientY - touch.y;
    touch = null;
    if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.5) cookGo(dx < 0 ? 1 : -1);
  }
  function onLayerClick(ev) {
    var el = ev.target.closest ? ev.target.closest('[data-act]') : null;
    if (!el) { if (ev.target === layer && S.view) closeLayer(); return; }
    var a = el.getAttribute('data-act');
    if (a === 'layer-close') { ev.preventDefault(); return closeLayer(); }
    if (a === 'cnext') return cookGo(1);
    if (a === 'cprev') return cookGo(-1);
    if (a === 'csize') { P.size = Math.max(20, Math.min(56, P.size + Number(el.getAttribute('data-v')))); savePrefs(); var pg = document.getElementById('rt-cpage'); if (pg) pg.style.setProperty('--rt-size', P.size + 'px'); return; }
    if (a === 'vgo') {
      S.view = { id: el.getAttribute('data-id') };
      history.replaceState(history.state, '', location.pathname + location.search + '#/r/' + encodeURIComponent(S.rec.id) + '/foto/' + S.view.id);
      renderLayer('[data-act="vgo"][data-id]');
      return;
    }
  }
  function onLayerChange(ev) {
    var t = ev.target;
    if (t && t.getAttribute && t.getAttribute('data-act') === 'tick' && S.rec) {
      setTick(S.rec.id, Number(t.getAttribute('data-i')), t.checked);
      var lab = t.closest('.rt-ing'); if (lab) lab.classList.toggle('done', t.checked);
      refreshIngs();
    }
  }
  document.addEventListener('keydown', function (ev) {
    if (!S.cook) return;
    if (ev.key === 'ArrowRight') { ev.preventDefault(); cookGo(1); }
    else if (ev.key === 'ArrowLeft') { ev.preventDefault(); cookGo(-1); }
  });

  // ---- the editor ----
  function formFrom(r) {
    return r ? { id: r.id, rev: r.rev, title: r.title, from: r.from, members: r.members.filter(function (m) { return !m.gone; }).map(function (m) { return m.id; }),
      story: r.story, servings: r.servings ? String(r.servings) : '', time: r.time, ingredients: r.ingredients, steps: r.steps, tags: r.tags.slice(),
      photos: r.photos.map(function (p) { return { id: p.id, kind: p.kind, url: p.url, canRemove: !!p.canRemove }; }), newTag: '', who: '' }
      : { id: null, rev: 0, title: '', from: '', members: [], story: '', servings: '', time: '', ingredients: '', steps: '', tags: [], photos: [], newTag: '', who: '' };
  }
  function memberChips() {
    return S.form.members.map(function (id) {
      var p = null;
      S.people.forEach(function (x) { if (x.id === id) p = x; });
      return '<span class="rt-mchip">' + esc(p ? personName(p) : '?') + '<button type="button" data-act="mdel" data-id="' + esc(id) + '" aria-label="' + esc(T('Quitar ', 'Remove ') + (p ? p.name : '')) + '">&times;</button></span>';
    }).join('');
  }
  function formPhotos() {
    var F = S.form;
    var h = '<div class="rt-fphotos" id="rt-fphotos">';
    if (F.photos.length || S.up) {
      h += '<ul class="rt-pgrid">' + F.photos.map(function (p) {
        var src = PHOTO_URL.test(p.url || '') ? p.url : '';
        return '<li class="rt-pcell' + (p.kind === 'tarjeta' ? ' card' : '') + '">' + (src ? '<img src="' + esc(src) + '" alt="">' : '') +
          '<div class="rt-pkind" role="group" aria-label="' + esc(T('Qué es esta foto', 'What this photo is')) + '">' +
          '<button type="button" data-act="pkind" data-id="' + esc(p.id) + '" data-v="tarjeta" aria-pressed="' + (p.kind === 'tarjeta') + '">' + esc(T('Tarjeta', 'Card')) + '</button>' +
          '<button type="button" data-act="pkind" data-id="' + esc(p.id) + '" data-v="plato" aria-pressed="' + (p.kind === 'plato') + '">' + esc(T('Plato', 'Dish')) + '</button></div>' +
          (p.canRemove ? '<button type="button" class="rt-pdel" data-act="pdel" data-id="' + esc(p.id) + '" aria-label="' + esc(T('Quitar esta foto', 'Remove this photo')) + '">&times;</button>' : '') + '</li>';
      }).join('') + (S.up ? '<li class="rt-pcell busy" aria-live="polite"><span>' + esc(T('Subiendo… ', 'Uploading… ') + (S.up.left > 1 ? S.up.left : '')) + '</span></li>' : '') + '</ul>';
    }
    var full = F.photos.length >= MAX_PHOTOS;
    h += '<div class="fam-row rt-padd">' +
      '<label class="fam-btn ghost rt-file' + (full || S.up ? ' off' : '') + '">' + I.card + '<span>' + esc(T('Foto de la tarjeta', 'Photo of the card')) + '</span>' +
      '<input type="file" accept="image/*" multiple data-act="pfile" data-kind="tarjeta"' + (full || S.up ? ' disabled' : '') + ' aria-label="' + esc(T('Agregar una foto de la tarjeta escrita a mano', 'Add a photo of the handwritten card')) + '"></label>' +
      '<label class="fam-btn ghost rt-file' + (full || S.up ? ' off' : '') + '">' + I.camera + '<span>' + esc(T('Foto del plato', 'Photo of the dish')) + '</span>' +
      '<input type="file" accept="image/*" multiple data-act="pfile" data-kind="plato"' + (full || S.up ? ' disabled' : '') + ' aria-label="' + esc(T('Agregar una foto del plato', 'Add a photo of the dish')) + '"></label></div>' +
      (full ? '<p class="fam-note">' + esc(T('Ya tiene ' + MAX_PHOTOS + ' fotos, el máximo.', 'It has ' + MAX_PHOTOS + ' photos, the most it can.')) + '</p>' : '');
    return h + '</div>';
  }
  function cardRef() {
    var cards = S.form.photos.filter(function (p) { return p.kind === 'tarjeta' && PHOTO_URL.test(p.url || ''); });
    if (!cards.length) return '';
    return '<div class="rt-cardref"><p class="rt-ptitle">' + esc(T('Mira la tarjeta mientras escribes', 'Look at the card while you type')) + '</p>' +
      cards.map(function (p) { return '<a href="' + esc(p.url) + '" target="_blank" rel="noopener"><img src="' + esc(p.url) + '" alt="' + esc(T('La tarjeta escrita a mano', 'The handwritten card')) + '"></a>'; }).join('') + '</div>';
  }
  function pageEdit() {
    var F = S.form;
    var inp = function (k, label, extra, help) {
      return '<div class="rt-field"><label class="rt-lbl" for="rt-f-' + k + '">' + esc(label) + '</label><input class="fam-input" id="rt-f-' + k + '" type="text" data-f="' + k + '" value="' + esc(F[k]) + '"' + (extra || '') + '>' + (help ? '<p class="fam-note">' + esc(help) + '</p>' : '') + '</div>';
    };
    var h = '<section class="fam-sec rt-edit"><h1 class="rt-etitle">' + esc(F.id ? T('Editar', 'Edit') + ': ' + F.title : T('Agregar una receta', 'Add a recipe')) + '</h1>';
    if (!F.id) h += '<p class="rt-hint">' + esc(T('Basta con el título y los ingredientes, o con una foto de la tarjeta escrita a mano. Lo demás se completa cuando quieras.', 'A title and the ingredients are enough, or a photo of the handwritten card. The rest can be filled in any time.')) + '</p>';
    h += message();
    h += inp('title', T('Título', 'Title'), ' maxlength="100" required autocomplete="off" placeholder="' + esc(T('Pan de pascua, pastel de choclo…', 'Christmas bread, corn pie…')) + '"');
    h += inp('from', T('De quién es', 'Whose recipe it is'), ' maxlength="150" autocomplete="off" placeholder="' + esc(T('La receta de la abuela, de la tía…', 'Grandma\'s recipe, an aunt\'s…')) + '"');
    h += '<div class="rt-field"><span class="rt-lbl">' + esc(T('Fotos (opcional)', 'Photos (optional)')) + '</span>' + formPhotos() + '</div>';
    h += '<div class="rt-field">' + cardRef() + '<label class="rt-lbl" for="rt-f-ingredients">' + esc(T('Ingredientes', 'Ingredients')) + '</label>' +
      '<p class="fam-note rt-help">' + esc(T('Uno por línea: «2 tazas de harina». Una línea que termina en «:» es un título («Para la masa:»).', 'One per line: "2 cups of flour". A line ending in ":" is a heading ("For the dough:").')) + '</p>' +
      '<textarea class="fam-input rt-ta" id="rt-f-ingredients" data-f="ingredients" rows="8" maxlength="8000">' + esc(F.ingredients) + '</textarea></div>';
    h += '<div class="rt-field"><label class="rt-lbl" for="rt-f-steps">' + esc(T('Preparación', 'Method')) + '</label>' +
      '<p class="fam-note rt-help">' + esc(T('Un paso por línea. No hace falta numerarlos.', 'One step per line. No need to number them.')) + '</p>' +
      '<textarea class="fam-input rt-ta" id="rt-f-steps" data-f="steps" rows="8" maxlength="12000">' + esc(F.steps) + '</textarea></div>';
    h += '<fieldset class="rt-more"><legend>' + esc(T('Más detalles (opcional)', 'More details (optional)')) + '</legend>';
    h += '<div class="rt-grid2">' + inp('servings', T('Porciones', 'Servings'), ' inputmode="numeric" maxlength="3" autocomplete="off" placeholder="' + esc(T('por ejemplo 6', 'for example 6')) + '"') +
      inp('time', T('Tiempo', 'Time'), ' maxlength="40" autocomplete="off" placeholder="' + esc(T('1 hora, toda la tarde…', '1 hour, all afternoon…')) + '"') + '</div>';
    h += '<div class="rt-field"><span class="rt-lbl" id="rt-tags-l">' + esc(T('Ocasión y tipo', 'Occasion and kind')) + '</span><div class="rt-filters" role="group" aria-labelledby="rt-tags-l">' +
      TAGS.concat(F.tags.filter(function (t) { return TAGS.map(E.fold).indexOf(E.fold(t)) < 0; })).map(function (t) {
        var on = F.tags.some(function (x) { return E.fold(x) === E.fold(t); });
        return '<button type="button" class="rt-chip" data-act="ftag" data-v="' + esc(t) + '" aria-pressed="' + on + '">' + esc(t) + '</button>';
      }).join('') + '</div><div class="rt-inline"><input class="fam-input" type="text" maxlength="30" data-f="newTag" value="' + esc(F.newTag) + '" placeholder="' + esc(T('Otra', 'Another')) + '" aria-label="' + esc(T('Otra ocasión o tipo', 'Another occasion or kind')) + '">' +
      '<button class="fam-btn small ghost" type="button" data-act="tagadd">' + esc(T('Agregar', 'Add')) + '</button></div></div>';
    h += '<div class="rt-field"><label class="rt-lbl" for="rt-f-who">' + esc(T('Personas de la familia', 'People in the family')) + '</label>' +
      '<div class="rt-mchips">' + memberChips() + '</div>' +
      '<div class="rt-inline"><input class="fam-input" id="rt-f-who" type="text" list="rt-people" data-f="who" value="' + esc(F.who) + '" placeholder="' + esc(T('Escribe un nombre', 'Type a name')) + '" autocomplete="off">' +
      '<button class="fam-btn small ghost" type="button" data-act="madd">' + esc(T('Agregar', 'Add')) + '</button></div>' +
      '<datalist id="rt-people">' + S.people.map(function (p) { return '<option value="' + esc(personName(p)) + '"></option>'; }).join('') + '</datalist></div>';
    h += '<div class="rt-field"><label class="rt-lbl" for="rt-f-story">' + esc(T('La historia', 'The story')) + '</label>' +
      '<textarea class="fam-input" id="rt-f-story" data-f="story" rows="4" maxlength="4000" placeholder="' + esc(T('De dónde viene, cuándo se hace, quién la enseñó…', 'Where it comes from, when it is made, who taught it…')) + '">' + esc(F.story) + '</textarea></div>';
    h += '</fieldset>';
    h += '<div class="fam-row rt-esave"><button class="fam-btn" type="button" data-act="save"' + (S.busy || S.up ? ' disabled' : '') + '>' + esc(F.id ? T('Guardar cambios', 'Save changes') : T('Guardar la receta', 'Save the recipe')) + '</button>' +
      '<a class="fam-btn ghost" href="' + (F.id ? '#/r/' + encodeURIComponent(F.id) : '#/') + '" data-act="cancel">' + esc(T('Cancelar', 'Cancel')) + '</a>' +
      (S.conflict ? '<button class="fam-btn ghost" type="button" data-act="opennew">' + esc(T('Abrir la versión nueva', 'Open the new version')) + '</button>' : '') + '</div>';
    return h + '</section>';
  }
  function renderPhotos() {
    var el = document.getElementById('rt-fphotos');
    if (el) el.outerHTML = formPhotos();
    var ref = root.querySelector('.rt-cardref'), ing = document.getElementById('rt-f-ingredients'), html = cardRef();
    if (ref) { if (html) ref.outerHTML = html; else ref.remove(); }
    else if (html && ing) { var lbl = root.querySelector('label[for="rt-f-ingredients"]'); if (lbl) lbl.insertAdjacentHTML('beforebegin', html); }
    var sv = root.querySelector('[data-act="save"]'); if (sv) sv.disabled = !!(S.busy || S.up);
  }

  // A photo from the phone: made a JPEG here (the longest side at most `max` px) before it goes.
  function shrink(file, max) {
    return new Promise(function (resolve) {
      var ok = /^image\/(jpeg|png|webp)$/.test(file.type) && file.size <= MAX_PHOTO;
      var url;
      try { url = URL.createObjectURL(file); } catch (e) { return resolve(ok ? file : null); }
      var img = new Image();
      img.onload = function () {
        try {
          var w = img.naturalWidth, h = img.naturalHeight, k = Math.min(1, max / Math.max(w, h));
          var c = document.createElement('canvas');
          c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
          var g = c.getContext('2d');
          g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
          g.drawImage(img, 0, 0, c.width, c.height);
          URL.revokeObjectURL(url);
          c.toBlob(function (b) { resolve(b && b.size <= MAX_PHOTO ? b : (ok ? file : null)); }, 'image/jpeg', 0.85);
        } catch (e) { resolve(ok ? file : null); }
      };
      img.onerror = function () { try { URL.revokeObjectURL(url); } catch (e) {} resolve(ok ? file : null); };
      img.src = url;
    });
  }
  function addPhotos(input) {
    var F = S.form, kind = input.getAttribute('data-kind') === 'tarjeta' ? 'tarjeta' : 'plato';
    var files = [].slice.call(input.files || []).slice(0, Math.max(0, MAX_PHOTOS - F.photos.length));
    input.value = '';
    if (!files.length || S.up) return;
    S.up = { left: files.length }; S.msg = null;
    renderPhotos(); refreshMsg();
    var next = function () {
      var f = files.shift();
      if (!f) { S.up = null; renderPhotos(); saveDraft(); return; }
      shrink(f, kind === 'tarjeta' ? 2000 : 1600).then(function (blob) {
        if (!blob) throw Object.assign(new Error('unreadable'), { status: 415 });
        return fetch(BASE + '/photos', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': blob.type || 'image/jpeg' }, body: blob }).then(function (res) {
          return res.json().catch(function () { return {}; }).then(function (d) {
            if (!res.ok) { var e = new Error((d && d.error) || ('http ' + res.status)); e.status = res.status; e.body = d; throw e; }
            return d;
          });
        });
      }).then(function (d) {
        if (S.form === F && d && d.photo && PHOTO_URL.test(d.photo.url || '')) F.photos.push({ id: d.photo.id, kind: kind, url: d.photo.url, canRemove: true, fresh: true });
        if (S.up) S.up.left = files.length;
        renderPhotos();
        next();
      }, function (e) {
        S.up = null;
        S.msg = { err: 1, text: e && e.status === 415 ? T('Esa foto no se pudo leer. Prueba con otra, o sácala otra vez con la cámara.', 'That photo could not be read. Try another one, or take it again with the camera.') : errText(e) };
        renderPhotos(); refreshMsg(); saveDraft();
      });
    };
    next();
  }

  // ---------------------------------------------------------------
  // Render and routes
  // ---------------------------------------------------------------
  function renderAll() {
    document.documentElement.lang = lang() === 'en' ? 'en' : 'es';
    if (S.err) {
      root.innerHTML = top() + '<section class="fam-hello"><h1>' + esc(T('No se pudieron cargar las recetas', 'The recipes could not be loaded')) + '</h1><p>' + esc(T('Revisa la conexión y vuelve a intentarlo.', 'Check the connection and try again.')) + '</p><button class="fam-btn" type="button" data-act="reload">' + esc(T('Recargar', 'Reload')) + '</button></section>';
      return;
    }
    if (S.loading) { root.innerHTML = top() + '<p class="fam-loading">' + esc(T('Cargando…', 'Loading…')) + '</p>'; return; }
    var r = S.route;
    if (r.page === 'recipe' && S.rec) {
      document.title = S.rec.title + ' · ' + T('Recetas', 'Recipes');
      root.innerHTML = top('#/') + pageRecipe();
    } else if (r.page === 'edit' && S.form) {
      document.title = T('Editar · Recetas', 'Edit · Recipes');
      root.innerHTML = top(S.form.id ? '#/r/' + encodeURIComponent(S.form.id) : '#/') + pageEdit();
    } else if (r.page === 'missing') {
      root.innerHTML = top('#/') + '<section class="fam-sec"><p class="fam-empty">' + esc(T('Esa receta ya no está.', 'That recipe is not here any more.')) + '</p><a class="fam-btn" href="#/">' + esc(T('Volver a las recetas', 'Back to the recipes')) + '</a></section>';
    } else {
      document.title = T('Recetas · Familia', 'Recipes · Family');
      root.innerHTML = top() + message() + pageList();
    }
  }
  function parseRoute() {
    var h = location.hash.replace(/^#/, ''), m;
    if ((m = /^\/r\/([a-z0-9_-]{1,40})\/editar$/.exec(h))) return { page: 'edit', id: m[1] };
    if ((m = /^\/r\/([a-z0-9_-]{1,40})\/cocinar$/.exec(h))) return { page: 'recipe', id: m[1], layer: 'cook' };
    if ((m = /^\/r\/([a-z0-9_-]{1,40})\/foto\/([a-f0-9]{32})$/.exec(h))) return { page: 'recipe', id: m[1], layer: 'photo', photo: m[2] };
    if ((m = /^\/r\/([a-z0-9_-]{1,40})$/.exec(h))) return { page: 'recipe', id: m[1] };
    if (h === '/nueva') return { page: 'edit', id: null };
    m = /^\/\?tag=(.*)$/.exec(h);
    var tag = null;
    if (m) { try { tag = decodeURIComponent(m[1]); } catch (e) { tag = null; } }
    return { page: 'list', tag: tag };
  }
  // the layer the address asks for, over the recipe already drawn
  function syncLayer(r) {
    if (r.layer === 'cook') { if (!S.cook) openCook(); return; }
    if (r.layer === 'photo') {
      if (!(S.rec.photos || []).some(function (p) { return p.id === r.photo; })) { history.replaceState(history.state, '', location.pathname + location.search + '#/r/' + encodeURIComponent(S.rec.id)); hideLayer(); return; }
      if (S.cook) releaseAwake();
      S.cook = null; S.view = { id: r.photo }; renderLayer();
      return;
    }
    S.layerFrom = false;
    if (S.cook || S.view) hideLayer();
  }
  function route() {
    var r = parseRoute(), prev = S.route;
    var sameRecipe = prev.page === 'recipe' && r.page === 'recipe' && prev.id === r.id && S.rec && S.rec.id === r.id;
    if (!sameRecipe) { if (S.cook || S.view) hideLayer(); S.layerFrom = false; }
    if (prev.page === 'recipe' && !sameRecipe) { S.hist = null; S.confirm = null; S.want = null; }
    if (prev.page === 'edit' && r.page !== 'edit') { S.form = null; S.up = null; }
    S.route = r; S.msg = r.page === prev.page && r.id === prev.id ? S.msg : null; S.conflict = false;
    if (sameRecipe) { syncLayer(r); return; }
    if (r.page === 'list') {
      if (r.tag !== null) S.tag = r.tag;
      S.rec = null;
      loadList().then(function () { renderAll(); window.scrollTo(0, 0); });
      return;
    }
    if (r.page === 'edit' && !S.list) {
      // the editor's people picker needs the roster (it comes with the list)
      S.loading = true; renderAll();
      loadList().then(function () { if (S.err) return renderAll(); S.route = { page: 'list' }; route(); });
      return;
    }
    if (r.page === 'edit' && !r.id) {
      S.rec = null;
      var d = takeDraft('new', 0);
      S.form = d ? Object.assign(formFrom(null), d, { id: null, rev: 0 }) : formFrom(null);
      if (d) S.msg = { text: T('Seguimos con lo que estabas escribiendo.', 'Here is what you were typing.') };
      renderAll(); window.scrollTo(0, 0);
      var t = document.getElementById('rt-f-title'); if (t && !d) t.focus();
      return;
    }
    S.loading = !S.rec || S.rec.id !== r.id;
    if (S.loading) renderAll();
    api('GET', BASE + '/recipes/' + encodeURIComponent(r.id)).then(function (d) {
      if (parseRoute().id !== r.id) return;
      S.loading = false;
      setRecipe(d);
      if (r.page === 'edit') {
        var dr = takeDraft(r.id, S.rec.rev);
        S.form = dr ? Object.assign(formFrom(S.rec), dr, { id: S.rec.id, rev: S.rec.rev }) : formFrom(S.rec);
        if (dr) S.msg = { text: T('Seguimos con lo que estabas escribiendo.', 'Here is what you were typing.') };
      }
      renderAll();
      if (prev.page !== r.page || prev.id !== r.id) window.scrollTo(0, 0);
      if (r.page === 'edit' && S.rec.missing && !S.form.ingredients) { var ing = document.getElementById('rt-f-ingredients'); if (ing) ing.focus({ preventScroll: true }); }
      if (r.page === 'recipe') syncLayer(r);
    }, function (e) {
      S.loading = false;
      if (e && e.status === 404) { S.route = { page: 'missing' }; renderAll(); return; }
      S.err = 1; renderAll();
    });
  }
  function setRecipe(d) { S.rec = d.recipe; S.admin = !!d.admin; }
  function loadList() {
    return api('GET', BASE).then(function (d) {
      S.loading = false; S.list = d.recipes || []; S.admin = !!d.admin; S.people = d.people || [];
    }, function () { S.loading = false; S.err = 1; });
  }
  function loadDeleted() {
    api('GET', BASE + '/deleted').then(function (d) { S.deleted = d.deleted || []; if (S.route.page === 'list') renderAll(); }, function () { S.deleted = []; });
  }

  // ---------------------------------------------------------------
  // Actions
  // ---------------------------------------------------------------
  function save() {
    var F = S.form;
    if (S.busy || S.up) return;
    var title = String(F.title || '').trim();
    var fail = function (text, sel) { S.msg = { err: 1, text: text }; refreshMsg(); var el = sel && document.getElementById(sel); if (el) el.focus(); };
    if (!title) return fail(T('Falta el título.', 'The title is missing.'), 'rt-f-title');
    if (!String(F.ingredients || '').trim() && !String(F.steps || '').trim() && !F.photos.length) return fail(T('Escribe los ingredientes o la preparación, o agrega una foto de la tarjeta.', 'Type the ingredients or the steps, or add a photo of the card.'), 'rt-f-ingredients');
    var sv = String(F.servings || '').trim();
    if (sv && (!/^\d{1,3}$/.test(sv) || +sv < 1 || +sv > 200)) return fail(T('Las porciones son un número, por ejemplo 6.', 'Servings are a number, for example 6.'), 'rt-f-servings');
    var tags = F.tags.slice();
    if (F.newTag && F.newTag.trim() && tags.length < 10) tags.push(F.newTag.trim().toLowerCase());
    var body = { title: title, from: F.from, members: F.members, story: F.story, servings: sv ? Number(sv) : null, time: F.time, ingredients: F.ingredients, steps: F.steps, tags: tags,
      photos: F.photos.map(function (p) { return { id: p.id, kind: p.kind }; }) };
    if (F.id) body.rev = F.rev;
    S.busy = true; S.msg = null; renderPhotos();
    var req = F.id ? api('PUT', BASE + '/recipes/' + encodeURIComponent(F.id), body) : api('POST', BASE + '/recipes', body);
    req.then(function (d) {
      S.busy = false; S.form = null; dropDraft(); setRecipe(d);
      S.msg = { text: F.id ? T('Cambios guardados.', 'Changes saved.') : T('¡Guardada! Ya está en las recetas de la familia.', 'Saved! It is in the family\'s recipes now.') };
      S.list = null;
      var target = '#/r/' + encodeURIComponent(d.recipe.id);
      S.route = { page: 'recipe', id: d.recipe.id };
      if (location.hash !== target) history.replaceState(null, '', target);
      renderAll(); window.scrollTo(0, 0);
    }, function (e) {
      S.busy = false;
      S.conflict = e && e.status === 409;
      S.msg = { err: 1, text: errText(e) };
      renderAll();
      var m = root.querySelector('.rt-msg'); if (m && m.scrollIntoView) m.scrollIntoView({ block: 'center' });
    });
  }
  function refreshMsg() {
    var old = root.querySelector('.rt-msg'), html = message();
    if (old) { if (html) old.outerHTML = html; else old.remove(); }
    else if (html) {
      var anchor = root.querySelector('.rt-etitle') || root.querySelector('.rt-hint') || root.querySelector('.rt-head');
      var hint = root.querySelector('.rt-hint');
      if (hint && S.route.page === 'edit') anchor = hint;
      if (anchor) anchor.insertAdjacentHTML('afterend', html);
    }
    var m = root.querySelector('.rt-msg'); if (m && m.scrollIntoView && S.msg && S.msg.err) m.scrollIntoView({ block: 'center' });
  }
  function setLang(l) {
    if (!S.me || (l !== 'es' && l !== 'en') || S.me.lang === l) return;
    S.me.lang = l;
    renderAll();
    if (S.cook || S.view) renderLayer('keep');
    api('PUT', '/api/me', { lang: l }).then(function () {}, function () {});
  }
  function cssq(s) { return String(s).replace(/["\\]/g, '\\$&'); }
  function refocus(sel) { var el = root.querySelector(sel); if (el) el.focus(); }
  function footRefresh() { var f = root.querySelector('.rt-foot'); if (f) { var tmp = document.createElement('div'); tmp.innerHTML = recipeFoot(); f.replaceWith(tmp.firstChild); } }

  root.addEventListener('click', function (ev) {
    var el = ev.target.closest ? ev.target.closest('[data-act]') : null;
    if (!el || !root.contains(el) || el.tagName === 'INPUT') return;
    var a = el.getAttribute('data-act'), id = el.getAttribute('data-id'), v = el.getAttribute('data-v');
    if (a === 'lang') return setLang(el.getAttribute('data-lang'));
    if (a === 'reload') return location.reload();
    if (a === 'unconfirm') { S.confirm = null; footRefresh(); return; }
    // the list
    if (a === 'tag') { S.tag = E.fold(S.tag) === E.fold(v) ? '' : v; renderAll(); refocus('[data-act="tag"][data-v="' + cssq(v) + '"]'); return; }
    if (a === 'missing') { S.missing = !S.missing; renderAll(); refocus('.rt-chip[data-act="missing"]'); return; }
    if (a === 'undelete') {
      api('POST', BASE + '/recipes/' + encodeURIComponent(id) + '/restore', { ver: el.getAttribute('data-ver') }).then(function (d) {
        S.deleted = null; S.msg = { text: T('Restaurada.', 'Restored.') }; location.hash = '#/r/' + encodeURIComponent(d.recipe.id);
      }, function (e) { S.msg = { err: 1, text: errText(e) }; renderAll(); });
      return;
    }
    // a recipe
    // Cocinar and a photo: the link changes the address (so Back closes them); opened from here
    if (a === 'cook' || a === 'photo') { S.layerFrom = true; return; }
    if (a === 'print') { window.print(); return; }
    if (a === 'want') { var n = Math.max(1, Math.min(200, (S.want || S.rec.servings) + Number(v))); S.want = n; refreshIngs(); refocus('[data-act="want"][data-v="' + v + '"]'); return; }
    if (a === 'want0') { S.want = null; refreshIngs(); refocus('[data-act="want"][data-v="1"]'); return; }
    if (a === 'times') { S.want = Number(v) === 1 ? null : Number(v); refreshIngs(); refocus('[data-act="times"][data-v="' + v + '"]'); return; }
    if (a === 'untick') { delete P.ticks[S.rec.id]; savePrefs(); refreshIngs(); refocus('#rt-ingsec h2'); return; }
    if (a === 'delconfirm') { S.confirm = 'recipe'; footRefresh(); refocus('[data-act="del"]'); return; }
    if (a === 'del') {
      S.confirm = null;
      api('DELETE', BASE + '/recipes/' + encodeURIComponent(S.rec.id)).then(function () {
        S.msg = { text: T('Borrada. Un administrador la puede recuperar.', 'Deleted. An admin can bring it back.') }; S.rec = null; S.list = null;
        S.route = { page: 'list' }; location.hash = '#/';
      }, function (e) { S.msg = { err: 1, text: errText(e) }; refreshMsg(); });
      return;
    }
    if (a === 'hist') {
      api('GET', BASE + '/recipes/' + encodeURIComponent(S.rec.id) + '/history').then(function (d) { S.hist = d.history || []; footRefresh(); }, function (e) { S.msg = { err: 1, text: errText(e) }; refreshMsg(); });
      return;
    }
    if (a === 'verconfirm') { S.confirm = 'ver:' + el.getAttribute('data-ver'); footRefresh(); return; }
    if (a === 'restore') {
      S.confirm = null;
      api('POST', BASE + '/recipes/' + encodeURIComponent(S.rec.id) + '/restore', { ver: el.getAttribute('data-ver') }).then(function (d) {
        setRecipe(d); S.hist = null; S.msg = { text: T('Volvió a la versión anterior.', 'Back to the earlier version.') }; renderAll();
      }, function (e) { S.msg = { err: 1, text: errText(e) }; refreshMsg(); });
      return;
    }
    // the editor
    var F = S.form;
    if (!F) return;
    if (a === 'ftag') {
      var has = F.tags.some(function (x) { return E.fold(x) === E.fold(v); });
      if (!has && F.tags.length >= 10) return;
      F.tags = has ? F.tags.filter(function (x) { return E.fold(x) !== E.fold(v); }) : F.tags.concat([v]);
      el.setAttribute('aria-pressed', String(!has)); saveDraft();
      return;
    }
    if (a === 'tagadd') {
      var nt = String(F.newTag || '').trim().toLowerCase();
      if (nt && !F.tags.some(function (x) { return E.fold(x) === E.fold(nt); }) && F.tags.length < 10) F.tags.push(nt);
      F.newTag = ''; renderAll(); refocus('[data-f="newTag"]'); saveDraft(); return;
    }
    if (a === 'madd') {
      var w = E.fold(F.who), hit = null;
      S.people.forEach(function (p) { if (!hit && (E.fold(personName(p)) === w || E.fold(p.name) === w)) hit = p; });
      if (!hit) S.people.forEach(function (p) { if (!hit && w && (E.fold(p.name).indexOf(w) >= 0 || E.fold(p.nick || '') === w)) hit = p; });
      if (hit && F.members.indexOf(hit.id) < 0 && F.members.length < 20) F.members.push(hit.id);
      F.who = hit ? '' : F.who;
      S.msg = hit ? null : { err: 1, text: T('No encuentro a esa persona en la familia.', 'That person is not in the family list.') };
      renderAll(); refocus('#rt-f-who'); saveDraft(); return;
    }
    if (a === 'mdel') { F.members = F.members.filter(function (x) { return x !== id; }); renderAll(); refocus('#rt-f-who'); saveDraft(); return; }
    if (a === 'pkind') { F.photos.forEach(function (p) { if (p.id === id) p.kind = v === 'tarjeta' ? 'tarjeta' : 'plato'; }); renderPhotos(); refocus('[data-act="pkind"][data-id="' + id + '"][data-v="' + v + '"]'); saveDraft(); return; }
    if (a === 'pdel') { F.photos = F.photos.filter(function (p) { return p.id !== id; }); renderPhotos(); refocus('[data-act="pfile"]'); saveDraft(); return; }
    if (a === 'save') return save();
    if (a === 'cancel') { dropDraft(); return; }
    if (a === 'opennew') { S.form = null; S.rec = null; S.conflict = false; dropDraft(); S.route = { page: 'start' }; route(); return; }
  });
  root.addEventListener('input', function (ev) {
    var t = ev.target;
    if (!t || !t.getAttribute) return;
    if (t.getAttribute('data-act') === 'q') {
      S.q = t.value;
      var box = document.getElementById('rt-items'); if (box) box.innerHTML = listItems();
      var c = document.getElementById('rt-count'); if (c) c.textContent = countText();
      return;
    }
    var f = t.getAttribute('data-f');
    if (f && S.form) {
      S.form[f] = t.value;
      if (f === 'title') { var h = root.querySelector('.rt-etitle'); if (h && S.form.id) h.textContent = T('Editar', 'Edit') + ': ' + t.value; }
      saveDraft();
    }
  });
  root.addEventListener('change', function (ev) {
    var t = ev.target;
    if (!t || !t.getAttribute) return;
    var a = t.getAttribute('data-act');
    if (a === 'pfile' && S.form) return addPhotos(t);
    if (a === 'tick' && S.rec) {
      setTick(S.rec.id, Number(t.getAttribute('data-i')), t.checked);
      var lab = t.closest('.rt-ing'); if (lab) lab.classList.toggle('done', t.checked);
      var head = root.querySelector('#rt-ingsec .rt-sechead');
      if (head) {
        var any = ticksOf(S.rec.id).length > 0, btn = head.querySelector('[data-act="untick"]');
        if (any && !btn) head.insertAdjacentHTML('beforeend', '<button type="button" class="fam-link rt-noprint" data-act="untick">' + esc(T('Desmarcar todo', 'Untick all')) + '</button>');
        if (!any && btn) btn.remove();
      }
    }
  });
  root.addEventListener('keydown', function (ev) {
    var t = ev.target;
    if (ev.key !== 'Enter' || !t || !t.getAttribute) return;
    var f = t.getAttribute('data-f');
    if (f === 'newTag') { ev.preventDefault(); var b = root.querySelector('[data-act="tagadd"]'); if (b) b.click(); }
    else if (f === 'who') { ev.preventDefault(); var c = root.querySelector('[data-act="madd"]'); if (c) c.click(); }
  });
  root.addEventListener('toggle', function (ev) {
    var t = ev.target;
    if (t && t.getAttribute && t.getAttribute('data-more') === 'deleted' && t.open && !S.deleted) loadDeleted();
  }, true);
  window.addEventListener('hashchange', route);

  function elsewhere() {
    root.innerHTML = '<section class="fam-hello"><h1>Recetas</h1>' +
      '<p>Esta página es parte del sitio de la familia en zavalaguzman.com. · This page belongs to the family site at zavalaguzman.com.</p>' +
      '<a class="fam-btn" href="index.html">Ir a las apps · Go to the apps</a></section>';
  }

  // ---------------------------------------------------------------
  // Start
  // ---------------------------------------------------------------
  if (typeof zsFamilySite !== 'function' || !zsFamilySite() || !E) { elsewhere(); return; }
  var me = typeof zsFamilyMe === 'function' ? zsFamilyMe() : null;
  if (!me) { S.err = 1; S.loading = false; renderAll(); return; }
  S.me = { id: me.id, name: me.name, lang: me.lang || 'es', isAdmin: !!me.isAdmin };
  PREF_KEY = 'zs_recetas_' + me.id;
  DRAFT_KEY = 'zs_recetas_draft_' + me.id;
  loadPrefs();
  S.route = { page: 'start' };
  renderAll();
  route();
})();
