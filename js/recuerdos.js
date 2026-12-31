/* ================================================================
   RECUERDOS — one timeline of the family's memories (js/recuerdos.js)

   zavalaguzman.com/recuerdos.html, a catalog app of the family site (an
   admin turns it on in the hub's settings). The home-video tapes'
   moments (a short clip each), the family's photo albums and the dated
   recordings of Canciones y poemas, by event, newest first, grouped by
   decade and year (GET /api/family/recuerdos; vps/family-recuerdos.js
   builds the list, js/recuerdos-engine.js has the rules). The albums
   live here: their data is still vps/family-albums.js's
   (/api/family/albumes/…), and their form js/albumes-form.js.

     - a quick jump to a decade or a year;
     - a search box over the title, the text, the place, the people and
       the tags (accents and capitals don't matter: "nipas" finds Ñipas);
       and, from 3 letters, over what is said on the tapes (the server
       searches the transcripts and answers only moment ids and times:
       a card says «ñipas» se dice en 3:12, and the time opens the clip
       playing from there; what is said is never shown);
     - filters that combine: what (videos, albums, recordings), a person
       (the people linked to someone in the tree or on the roster), a
       place, a tag, each with how many there are. They live in the
       address (?q=…&tipo=…&persona=…&lugar=…&tema=…), so a filtered view
       can be shared or kept as a bookmark;
     - moments set apart (a tape's moment with aparte: "viajes-papas", the
       parents' trips on their own; js/recuerdos-engine.js, APARTE): left
       out of the timeline, its filters and counts, the search and what is
       said, unless the person ticks "Incluir viajes de los papás" over the
       filters (shown only when there are such moments; off at first; kept
       in this browser for that person, and the hub's "Un día como hoy"
       follows it). A person's page and a link to a moment show them always;
     - a person's page: ?persona=t:<tree id> (or m:<roster id>) shows who
       they are (name, years, "Ver en el Árbol") over their memories, with
       the other filters still there. Every linked name on a card or a
       sheet leads there. Under the name, "Aparece por primera vez en
       1991, a los 3 años" (their earliest dated tape moment; the age only
       when it can be told for sure), and "Sus cumpleaños": their birthdays
       on tape, oldest first, a small card each ("Cumple 7 años", the
       date, a tap opens the moment); the server finds both (persons'
       first and cumples). Admins say whose birthday a moment is, or
       nobody's, in "Editar este momento" → Cumpleaños;
     - a tap on a card opens it in a sheet: a video plays its clip
       (<video playsinline>, the server gives byte ranges), with the
       moments before and after it on the same tape and the tape in Google
       Photos ("desde 1:19:40"); an album shows its cover, who was there
       and its note, with "Abrir el álbum en Google Fotos" (a new tab) and,
       for whoever added it or an admin, "Editar el álbum" (the cover, the
       link and the rest; delete; admins: earlier versions); a recording
       opens on its song's page. recuerdos.html#<memory id> opens one
       (the hub's "Un día como hoy" links there); Back closes it;
     - "Agregar un álbum" (anyone signed in; recuerdos.html#nuevo-album):
       paste the album's Google Photos link, the server finds its title
       and cover, then the date, place, occasions, who was there and a
       note. The old albumes.html addresses land here (the server sends
       them on; #/nuevo and #/a/<id>/editar are turned into these);
     - "Dichos y brindis" (?dichos=1, from "Dichos y brindis (N)" at the
       top): toasts, speeches, sayings, poems and songs, each a stretch of
       a tape moment's clip with its words (written by an admin). Cards
       with the kind, title, who, date and the words; "Escuchar" plays
       just that stretch in the card; "Ver el momento completo" opens the
       moment. Filters by kind and person (&clase=&quien=). A person's
       page lists theirs; a video's sheet lists "En este momento" (a tap
       moves the clip there). Admins: "Agregar dicho" on a video's sheet
       (the start where the video is), "Editar" and "Borrar";
     - ?dia=MM-DD (the hub's "y N más de ese día"): the memories of that
       day in every year, with a chip to take it away;
     - "Mapa" (?mapa=1, from "Mapa (N lugares)" at the top): the memories
       on a map drawn from bundled outlines (js/recuerdos-geo.js, Natural
       Earth, loaded only by this view; no tiles, no map service). Each
       memory's spots come from the server (lugares.json: a place text ->
       spots). Chile and the world (&marco=mundo), pan, pinch, wheel, +/−
       and keys; dots sized by their memories, merged when they would
       touch; a dot's sheet (#sitio-<id>) with its memories and "Ver todos
       en la línea de tiempo" (?sitio=<id>); decades and a person
       (&desde=&hasta=&persona=); the same spots as a list under the map.
       Admins: "Lugares sin ubicar" and a spot's name, coordinates, texts;
     - "Colecciones" (?colecciones=1, from "Colecciones (N)" at the top):
       a card a theme (a tag with at least 3 memories shown: cover, name,
       a small drawing, "22 recuerdos · 1988–2007"); a card opens the
       timeline of its tag (?tema=) under the collection's header. An
       admin's names, hidden themes, order and covers come from the server
       (colecciones.json); js/recuerdos-colecciones-engine.js builds them;
     - "Ver seguido": a set of memories one after another in a
       full-window player (a title card before each clip, the clip, the
       next; play / pause, ← →, "3 de 22", "Al azar", "Pantalla
       completa", Esc), from a collection, a year's header, a person's
       page, any filtered timeline and a spot of the map; the address
       keeps it (&seguido=1, &anio=, &azar=); where it was left is kept
       in the tab. The hub's "Ponme recuerdos" links to the whole
       timeline shuffled with &ya=1: it starts by itself (where the
       browser lets it play without a tap here; else "Empezar");
     - "Voces" (?voces=1, from "Voces (N)" at the top): the family's
       voices as audio, a card a person ("Escuchar todas", and "Escuchar
       todo"); "Su voz" on a person's page; "Escuchar" on a dicho's card
       ("Ver" plays its stretch of video in the card). One bar at the
       bottom plays them (<audio> + Media Session, so it goes on with the
       screen locked); an entry without its own audio file plays its
       clip's stretch in a hidden <video>. A `voz` (a voice, not a saying)
       is never in "Dichos y brindis"; js/recuerdos-voces-engine.js.
       Admins: "Por revisar (N)" (?voces=1&revisar=1, the entries with
       revisar), and on each row and in the bar "Confirmar", "Cambiar
       persona", "Editar" (title, kind, ±1 s) and "Quitar" (PUT / DELETE
       dichos/<id>);
     - "¿Nos ayudas?" on a sheet: anyone signed in may say who a name
       nobody has confirmed is (searching the tree and the family, or
       typing it), who else was in an album, or leave a short note
       (POST /api/family/recuerdos/suggestions); an admin reviews them;
     - admins: "Sugerencias (N)" (?sugerencias=1), the queue to approve or
       dismiss, "Editar este momento" on a video's sheet (title, date,
       place, summary, tags and people, linked or not), and at the bottom
       "Administrar los álbumes" (missing covers, deleted albums).
   A name the data marks " (revisar)" (or unsure: true) shows as the name
   with "por confirmar". Spanish first, English with one tap (saved with
   the person). Light, phone first, big tap targets. Everything from the
   server is drawn through esc().
   ================================================================ */
(function () {
  'use strict';

  var root = document.getElementById('rc-root');
  if (!root) return;
  var E = window.RecuerdosEngine, A = window.RecuerdosArt, AF = window.AlbumesForm, M = window.RecuerdosMapa, C = window.RecuerdosColecciones, V = window.RecuerdosVoces;
  var BASE = '/api/family/recuerdos';
  var ALBUMS = '/api/family/albumes';
  var NEW_ALBUM = 'nuevo-album';   // the add sheet's # (not a memory id)

  var S = {
    me: null, list: null, byId: {}, persons: {}, sources: {}, nsug: 0, err: null, loading: true,
    aparte: [],   // the groups of moments set apart there are: [{ id, es, en, n }]
    on: [],       // the ones this person turned on (kept in this browser: E.apartStored)
    f: { q: '', kind: '', person: '', place: '', tag: '', day: '', spot: '' },
    view: 'list', queue: null, qmsg: null, qbusy: null,
    open: null, fromPage: false, back: null,
    help: null,   // the "¿Nos ayudas?" panel on the open sheet
    edit: null,   // an admin editing the open moment
    rename: null, // an admin changing a person's display name: { key, value, busy, err }
    // the albums as /api/family/albumes gives them (who may edit, the cover's state, the roster for "quiénes estaban")
    albums: {}, alPeople: [], alPending: [], alPolls: 0,
    adding: false,   // the "Agregar un álbum" sheet is open
    amsg: null,      // { id, text }: said on an album's sheet after a save
    pmsg: null,      // said over the timeline once (an album deleted, restored)
    dicho: null,     // the search by what is said: { key, q, results: [{ id, at }] | null, at: { <id>: [..] }, pending }
    startAt: null,   // a video sheet opened at a time in its clip: { id, t, done }
    editAfter: null, // an old albumes.html#/a/<id>/editar: open that album's editor when it is here
    // "Dichos y brindis": the list (GET gives them, each with its moment's date, place and clip),
    // the view's filters (?dichos=1&clase=<kind>&quien=<key or name>) and an admin's form on a sheet
    dichos: [], dById: {}, df: { kind: '', who: '' }, dform: null, dmsg: null, songs: null,
    // "Mapa": the spots (GET gives them; each memory its spots), the place texts' table (admins),
    // the view's filters (?mapa=1&marco=mundo&desde=1980&hasta=1990&persona=<key>), where each
    // framing was left, the open spot's sheet, the outlines (js/recuerdos-geo.js, loaded by the view)
    // and an admin's "Lugares sin ubicar"
    spots: [], spById: {}, places: null,
    mf: { frame: 'chile', from: null, to: null, person: '' }, mv: {}, msheet: null, geo: null, madm: null, mmsg: null,
    // "Colecciones": an admin's touches to the themes (colecciones.json, as the server checked them)
    col: { temas: {} },
    // "Voces": an admin's "Por revisar" view (?voces=1&revisar=1) and the review panel in the bar
    vrevView: false, vrev: null,
    // "Lo que recuerda la familia": how many notes each memory has and the latest (the list gives
    // them), and the open sheet's notes: { id, list, loading, err, msg, form, edit, del, busy }
    notas: { counts: {}, latest: [] }, nt: null,
    historias: {}, hist: null   // "Su historia" by person key; the one an admin is writing
  };

  // ---------------------------------------------------------------
  // Words
  // ---------------------------------------------------------------
  function lang() { return (S.me && S.me.lang) || 'es'; }
  function T(es, en) { var l = lang(); return l === 'en' ? en : l === 'both' ? es + ' · ' + en : es; }
  function esc(s) { return typeof escHtml === 'function' ? escHtml(s == null ? '' : s) : String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }
  function httpsUrl(u) { return /^https:\/\/[^\s"'<>]+$/i.test(String(u || '')) ? String(u) : ''; }
  function sameSite(u) { return /^[a-z0-9-]+\.html#[A-Za-z0-9_\/%.-]*$/.test(String(u || '')) ? String(u) : ''; }
  function localUrl(u) { return /^\/api\/family\/[a-z]+\/[A-Za-z0-9_\/.-]+$/.test(String(u || '')) ? String(u) : ''; }
  // a date's words: the data's own label, or (in English) one made from its parts when the server made it
  function dateText(dt) {
    if (!dt) return T('Sin fecha', 'No date');
    if (lang() === 'en' && dt.auto) return E.dateLabel(dt, 'en');
    return dt.label || E.dateLabel(dt, lang() === 'en' ? 'en' : 'es');
  }
  function decadeName(d) {
    if (d === null) return T('Sin fecha', 'No date');
    var short = d >= 1900 && d < 2000 ? String(d).slice(2) : String(d);
    return T('Años ' + short, d + 's');
  }
  function kindBadge(m) {
    if (m.kind === 'video') return A.icon.video + '<span>' + esc(T('Video', 'Video') + (m.open && m.open.length ? ' · ' + E.minutes(m.open.length) + ' min' : '')) + '</span>';
    if (m.kind === 'album') return A.icon.album + '<span>' + esc(T('Álbum', 'Album')) + '</span>';
    return A.icon.recording + '<span>' + esc(T('Grabación', 'Recording')) + '</span>';
  }
  var KIND_WORDS = { video: ['Videos', 'Videos'], album: ['Álbumes', 'Albums'], recording: ['Grabaciones', 'Recordings'] };
  var MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  var MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  /** A person's years: "1931 – 2010", "n. 1931", "† 2010" or ''. */
  function years(p) {
    if (!p) return '';
    var b = typeof p.by === 'number' ? p.by : null, d = typeof p.dy === 'number' ? p.dy : null;
    if (b !== null && d !== null) return b + ' – ' + d;
    if (b !== null) return T('n. ' + b, 'b. ' + b);
    if (d !== null) return '† ' + d;
    return '';
  }
  function isAdmin() { return !!(S.me && S.me.isAdmin); }
  // Círculos: the page says when the person sees only some circles (the server enforces it;
  // this only leaves out what it would refuse: the albums' own routes)
  function famTag() {
    try { var t = document.querySelector('meta[name="zs-family"]'); return t ? JSON.parse(t.getAttribute('content')) || {} : {}; } catch (e) { return {}; }
  }
  var LIMITED = famTag().limited === true;
  function isPersonKey(k) { return E.PERSON_KEY.test(String(k || '')); }
  function personHref(key) { return 'recuerdos.html?persona=' + encodeURIComponent(key); }
  /** A person's key as the server's { tree } / { member }. */
  function refOf(key) {
    var m = /^([tm]):(.+)$/.exec(String(key || ''));
    return !m ? null : m[1] === 't' ? { tree: m[2] } : { member: m[2] };
  }

  function api(method, url, body) {
    var o = { method: method, credentials: 'same-origin', headers: {} };
    if (body !== undefined) { o.headers['Content-Type'] = 'application/json'; o.body = JSON.stringify(body); }
    return fetch(url, o).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (d) {
        if (!res.ok) { var e = new Error((d && d.error) || ('http ' + res.status)); e.status = res.status; e.code = d && d.code; throw e; }
        return d;
      });
    });
  }
  function seen(kind, id) {
    if (typeof zsSeen !== 'function') return;
    if (kind === 'persona' ? isPersonKey(id) : E.MEMORY_ID.test(id || '')) zsSeen('recuerdos', kind, id);
  }

  // ---------------------------------------------------------------
  // Pieces
  // ---------------------------------------------------------------
  function top() {
    var l = lang();
    return '<header class="fam-top"><a class="rc-back" href="/">' + A.icon.back + '<span>' + esc(T('Familia', 'Family')) + '</span></a>' +
      '<div class="fam-lang" role="group" aria-label="' + esc(T('Idioma', 'Language')) + '">' +
      '<button type="button" data-act="lang" data-lang="es" aria-pressed="' + (l !== 'en') + '">ES</button>' +
      '<button type="button" data-act="lang" data-lang="en" aria-pressed="' + (l === 'en') + '">EN</button></div></header>';
  }
  /** A person on a card or a sheet: a link to their page when they are linked to someone real. */
  function chip(raw) {
    var p = E.personOf(raw);
    // a guest ("invitado") not in the tree: the name and a small tag, no person page (those are the family's)
    var inner = esc(p.name) + (raw && raw.guest ? ' <span class="fam-guest">' + esc(T('invitado', 'guest')) + '</span>' : '') + (p.unsure ? ' <small class="rc-unsure">' + esc(T('por confirmar', 'not confirmed')) + '</small>' : '');
    var cls = 'rc-chip' + (p.unsure ? ' unsure' : '');
    if (p.key) return '<a class="' + cls + ' linked" href="' + esc(personHref(p.key)) + '" data-persona="' + esc(p.key) + '">' + inner + '</a>';
    return '<span class="' + cls + '">' + inner + '</span>';
  }
  function picture(m) {
    if (m.cover && localUrl(m.cover)) return '<img src="' + esc(m.cover) + '" alt="" loading="lazy" decoding="async">';
    return A.placeholder(m.kind, m.id, '', m.tags);
  }
  function whenWhere(m) { return [dateText(m.date), m.place].filter(Boolean).join(' · '); }
  // A card: the title is the link to the memory (stretched over the card); the people's links sit on top of it
  function card(m) {
    var people = m.people || [];
    var h = '<li><article class="rc-card k-' + m.kind + '" data-id="' + esc(m.id) + '">' +
      '<span class="rc-pic">' + picture(m) + '<span class="rc-badge">' + kindBadge(m) + '</span></span>' +
      '<span class="rc-body"><span class="rc-when">' + esc(whenWhere(m)) + '</span>' +
      '<a class="rc-open rc-title" href="#' + esc(m.id) + '" data-id="' + esc(m.id) + '">' + esc(m.title) + '</a>';
    if (m.lead) h += '<span class="rc-lead">' + esc(m.lead) + '</span>';
    if (people.length) {
      h += '<span class="rc-people">' + people.slice(0, 6).map(chip).join('') +
        (people.length > 6 ? '<span class="rc-more">' + esc(T('y ' + (people.length - 6) + ' más', 'and ' + (people.length - 6) + ' more')) + '</span>' : '') + '</span>';
    }
    var at = saidAt(m);
    if (at) h += saidHtml(m.id, at, 'dicho', 'span');
    return h + ncountHtml(m.id) + '</span></article></li>';
  }

  // ---------------------------------------------------------------
  // Filters
  // ---------------------------------------------------------------
  function active() { var f = S.f; return !!(String(f.q).trim() || f.kind || f.person || f.place || f.tag || f.day || f.spot); }
  function personPage() { return isPersonKey(S.f.person); }
  /** The groups set apart shown now: all of them on a person's page, else the ones turned on. */
  function onNow() { return personPage() ? S.aparte.map(function (g) { return g.id; }) : S.on; }
  /** The memories the timeline is made of: without those set apart (unless turned on). */
  function shownList() { return E.apart(S.list || [], onNow()); }
  function filtered() {
    var nf = E.normFilters(S.f);
    return shownList().filter(function (m) { return E.matches(m, nf); });
  }
  // "Incluir viajes de los papás": over the filters, only when some moment is set apart (not on a person's page)
  function apartHtml() {
    if (personPage() || !S.aparte.length) return '';
    return '<div class="rc-aparte">' + S.aparte.map(function (g) {
      var on = S.on.indexOf(g.id) >= 0;
      return '<label class="rc-apart" for="rc-ap-' + esc(g.id) + '"><input type="checkbox" id="rc-ap-' + esc(g.id) + '" data-act="aparte" data-g="' + esc(g.id) + '"' + (on ? ' checked' : '') + '>' +
        '<span>' + esc(T('Incluir ' + g.es, 'Include ' + g.en)) + ' <small>(' + g.n + ')</small></span></label>';
    }).join('') + '</div>';
  }
  function select(id, act, label, all, items, cur) {
    var fc = E.fold(cur);
    var has = items.some(function (x) { return x.key === fc; });
    var h = '<label class="rc-sel" for="' + id + '"><span>' + esc(label) + '</span><select id="' + id + '" data-act="' + act + '">' +
      '<option value="">' + esc(all) + '</option>';
    // a value from the address that matches nothing now still shows, with 0
    if (cur && !has) h += '<option value="' + esc(cur) + '" selected>' + esc(cur) + ' (0)</option>';
    h += items.map(function (x) { return '<option value="' + esc(x.name) + '"' + (x.key === fc ? ' selected' : '') + '>' + esc(x.name + ' (' + x.n + ')') + '</option>'; }).join('');
    return h + '</select></label>';
  }
  // the people: their keys are the values (two people may share a name)
  function personSelect(items, cur) {
    var has = items.some(function (x) { return x.key === cur; });
    var h = '<label class="rc-sel" for="rc-person"><span>' + esc(T('Persona', 'Person')) + '</span><select id="rc-person" data-act="person">' +
      '<option value="">' + esc(T('Todas las personas', 'Everyone')) + '</option>';
    if (cur && !has) {
      var p = S.persons[cur];
      h += '<option value="' + esc(cur) + '" selected>' + esc((p ? p.name : isPersonKey(cur) ? '?' : cur) + ' (0)') + '</option>';
    }
    h += items.map(function (x) { return '<option value="' + esc(x.key) + '"' + (x.key === cur ? ' selected' : '') + '>' + esc(x.name + ' (' + x.n + ')') + '</option>'; }).join('');
    return h + '</select></label>';
  }
  function filtersHtml() {
    var base = shownList();
    var fc = E.facets(base, S.f, S.persons);
    var kinds = ['video', 'album', 'recording'].filter(function (k) { return base.some(function (m) { return m.kind === k; }); });
    var h = '';
    if (kinds.length > 1) {
      var total = kinds.reduce(function (n, k) { return n + (fc.kind[k] || 0); }, 0);
      h += '<div class="rc-kinds" role="group" aria-label="' + esc(T('Qué mostrar', 'What to show')) + '">' +
        '<button type="button" class="rc-kind" data-act="kind" data-v="" aria-pressed="' + (!S.f.kind) + '">' + esc(T('Todo', 'All')) + ' <span>' + total + '</span></button>' +
        kinds.map(function (k) {
          return '<button type="button" class="rc-kind" data-act="kind" data-v="' + k + '" aria-pressed="' + (S.f.kind === k) + '">' + esc(T(KIND_WORDS[k][0], KIND_WORDS[k][1])) + ' <span>' + (fc.kind[k] || 0) + '</span></button>';
        }).join('') + '</div>';
    }
    var md = E.parseMd(S.f.day);
    if (md) {
      h += '<p class="rc-daychip"><span>' + esc(T('Del ' + md.d + ' de ' + MONTHS[md.m - 1] + ', todos los años', MONTHS_EN[md.m - 1] + ' ' + md.d + ', every year')) + '</span>' +
        '<button type="button" class="rc-x small" data-act="noday" aria-label="' + esc(T('Quitar el día', 'Remove the day')) + '">' + A.icon.close + '</button></p>';
    }
    if (S.f.spot) {
      var sp = S.spById[S.f.spot];
      h += '<p class="rc-daychip">' + A.icon.pin + '<span>' + esc(T('En ' + (sp ? sp.name : S.f.spot) + ' (en el mapa)', 'In ' + (sp ? sp.name : S.f.spot) + ' (on the map)')) + '</span>' +
        '<button type="button" class="rc-x small" data-act="nospot" aria-label="' + esc(T('Quitar el lugar del mapa', 'Remove the map\'s place')) + '">' + A.icon.close + '</button></p>';
    }
    h += '<div class="rc-sels">';
    if (fc.person.length || S.f.person) h += personSelect(fc.person, S.f.person);
    if (fc.place.length || S.f.place) h += select('rc-place', 'place', T('Lugar', 'Place'), T('Todos los lugares', 'All places'), fc.place, S.f.place);
    if (fc.tag.length || S.f.tag) h += select('rc-tag', 'tag', T('Tema', 'Tag'), T('Todos los temas', 'All tags'), fc.tag, S.f.tag);
    h += '</div>';
    var list = filtered(), n = list.length, all = base.length, more = spokenOnly(list).length;
    h += '<div class="rc-countrow"><p class="rc-count" id="rc-count" role="status">' + esc((n === all ? plural(all, T('recuerdo', 'memory'), T('recuerdos', 'memories')) : T(n + ' de ' + all + ' recuerdos', n + ' of ' + all + ' memories')) +
      (more ? T(' · ' + more + ' más por lo que se dice', ' · ' + more + ' more by what is said') : '')) + '</p>' +
      '<span class="rc-countbtns">' + segCountBtn(list) +
      (active() ? '<button type="button" class="fam-btn small ghost" data-act="clear">' + A.icon.clear + '<span>' + esc(T('Quitar filtros', 'Clear filters')) + '</span></button>' : '') + '</span></div>';
    return h;
  }

  // ---------------------------------------------------------------
  // The timeline
  // ---------------------------------------------------------------
  function jumpHtml(tl) {
    var decs = tl.decades.map(function (d) { return d.decade; });
    if (tl.undated.length) decs.push(null);
    if (decs.length < 2 && !(tl.decades[0] && tl.decades[0].years.length > 1)) return '';
    var h = '<nav class="rc-jump" aria-label="' + esc(T('Ir a una década o un año', 'Go to a decade or a year')) + '"><div class="rc-decs">' +
      decs.map(function (d) {
        return '<button type="button" class="rc-dec" data-act="jump" data-v="' + (d === null ? 'rc-d-none' : 'rc-d-' + d) + '">' + esc(decadeName(d)) + '</button>';
      }).join('') + '</div>';
    var ys = [];
    tl.decades.forEach(function (d) { d.years.forEach(function (y) { ys.push(y); }); });
    if (ys.length > 1) {
      h += '<label class="rc-yearjump"><span class="rc-sr">' + esc(T('Ir al año', 'Go to year')) + '</span><select data-act="year">' +
        '<option value="">' + esc(T('Ir al año…', 'Go to year…')) + '</option>' +
        ys.map(function (y) { return '<option value="' + y.y + '">' + y.y + ' (' + y.items.length + ')</option>'; }).join('') + '</select></label>';
    }
    return h + '</nav>';
  }
  function itemsHtml() {
    var list = filtered(), spoken = spokenOnly(list);
    if (!list.length && spoken.length) return spokenHtml(spoken);
    if (!list.length && S.dicho && S.dicho.pending) return '<p class="fam-note rc-saidwait" role="status">' + esc(T('Buscando también en lo que se dice en los videos…', 'Also searching what is said in the videos…')) + '</p>';
    if (!list.length) {
      return '<div class="fam-empty rc-none"><p>' + esc(T('Ningún recuerdo con eso. Prueba con otra palabra, otra persona u otro lugar.', 'No memory matches. Try another word, person or place.')) + '</p>' +
        '<button type="button" class="fam-btn small" data-act="clear">' + esc(T('Quitar filtros', 'Clear filters')) + '</button></div>';
    }
    var tl = E.timeline(list), h = jumpHtml(tl);
    tl.decades.forEach(function (d) {
      var n = d.years.reduce(function (s, y) { return s + y.items.length; }, 0);
      h += '<section class="rc-decade" id="rc-d-' + d.decade + '" aria-labelledby="rc-dh-' + d.decade + '"><h2 class="rc-dh" id="rc-dh-' + d.decade + '"><span>' + esc(decadeName(d.decade)) + '</span><small>' + esc(plural(n, T('recuerdo', 'memory'), T('recuerdos', 'memories'))) + '</small></h2>';
      d.years.forEach(function (y) {
        h += '<section class="rc-year" id="rc-y-' + y.y + '" aria-labelledby="rc-yh-' + y.y + '"><div class="rc-yrow"><h3 class="rc-yh" id="rc-yh-' + y.y + '">' + y.y + '</h3>' + segYearBtn(y) + '</div>' +
          '<ul class="rc-list">' + y.items.map(card).join('') + '</ul></section>';
      });
      h += '</section>';
    });
    if (tl.undated.length) {
      h += '<section class="rc-decade" id="rc-d-none" aria-labelledby="rc-dh-none"><h2 class="rc-dh" id="rc-dh-none"><span>' + esc(T('Sin fecha', 'No date')) + '</span><small>' + esc(plural(tl.undated.length, T('recuerdo', 'memory'), T('recuerdos', 'memories'))) + '</small></h2>' +
        '<p class="fam-note">' + esc(T('Momentos que todavía no sabemos cuándo fueron, en el orden de cada cinta.', 'Moments we do not know the date of yet, in the order of each tape.')) + '</p>' +
        '<ul class="rc-list">' + tl.undated.map(card).join('') + '</ul></section>';
    }
    return h + (spoken.length ? spokenHtml(spoken) : '');
  }

  // ---------------------------------------------------------------
  // "¿Dónde se dice…?": moments found by what is said in them
  // ---------------------------------------------------------------
  // The server searches the tapes' transcripts and answers only a moment's id and times in its
  // clip, never what is said (Whisper's text may hold anything, and children read this page):
  // the line on a card repeats only what the person typed.
  var dichoTimer = null, dichoSeq = 0, dichoCache = {}, dichoCached = 0;
  function dichoWanted() {
    if (!S.sources || !S.sources.dicho || S.view !== 'list') return null;
    var q = String(S.f.q || '').replace(/\s+/g, ' ').trim();
    if (q.length > 60 || (E.fold(q).match(/\p{L}/gu) || []).length < 3) return null;
    // the server leaves out the moments set apart that are not shown (before it takes the best 60)
    var on = onNow().join(',');
    return { key: E.fold(q) + '|' + on, q: q, on: on };
  }
  function dichoTake(key, q, results) {
    var at = {};
    results.forEach(function (r) { at[r.id] = r.at; });
    S.dicho = { key: key, q: q, results: results, at: at, pending: false };
  }
  /** After the search box changes: the search by what is said follows it (a pause first; once per query). */
  function syncDicho() {
    var w = dichoWanted();
    if (!w) { S.dicho = null; clearTimeout(dichoTimer); dichoSeq++; return; }
    if (S.dicho && S.dicho.key === w.key) { S.dicho.q = w.q; return; }
    clearTimeout(dichoTimer);
    var seq = ++dichoSeq;
    if (dichoCache[w.key]) { dichoTake(w.key, w.q, dichoCache[w.key]); return; }
    S.dicho = { key: w.key, q: w.q, results: null, at: {}, pending: true };
    dichoTimer = setTimeout(function () {
      var done = function (list) {
        if (seq !== dichoSeq || !S.dicho || S.dicho.key !== w.key) return;
        dichoTake(w.key, S.dicho.q, list);
        update();
      };
      api('GET', BASE + '/dicho?q=' + encodeURIComponent(w.q) + (w.on ? '&aparte=' + encodeURIComponent(w.on) : '')).then(function (d) {
        var list = (Array.isArray(d && d.results) ? d.results : []).filter(function (r) { return r && /^v-/.test(r.id || '') && E.MEMORY_ID.test(r.id) && Array.isArray(r.at); }).map(function (r) {
          return { id: r.id, at: r.at.filter(function (t) { return typeof t === 'number' && isFinite(t) && t >= 0; }).slice(0, 3) };
        });
        if (++dichoCached > 40) { dichoCache = {}; dichoCached = 1; }
        dichoCache[w.key] = list;
        done(list);
      }, function () { done([]); });
    }, 300);
  }
  function saidAt(m) {
    var at = m && m.kind === 'video' && S.dicho && S.dicho.at[m.id];
    return at && at.length ? at : null;
  }
  /** «ñipas» se dice en 3:12 · 5:40: the person's own words, then the times (act: 'dicho' opens the sheet there, 'dseek' moves the open video). */
  function saidHtml(id, at, act, tag) {
    var q = S.dicho.q;
    return '<' + tag + ' class="rc-said"><span class="rc-said-q">' + esc(T('«' + q + '» se dice en', '“' + q + '” is said at')) + '</span> ' +
      at.map(function (t) {
        return '<button type="button" class="rc-said-t" data-act="' + act + '" data-id="' + esc(id) + '" data-t="' + t + '" aria-label="' + esc(T('Ver desde ' + E.clock(t), 'Watch from ' + E.clock(t))) + '">' +
          A.icon.play + '<span>' + esc(E.clock(t)) + '</span></button>';
      }).join(' ') + '</' + tag + '>';
  }
  /** The moments found only by what is said (not by the title, the people…), best first, that pass the other filters. */
  function spokenOnly(list) {
    if (!S.dicho || !S.dicho.results || !S.dicho.results.length) return [];
    var shown = {};
    list.forEach(function (m) { shown[m.id] = 1; });
    var nf = E.normFilters({ q: '', kind: S.f.kind, person: S.f.person, place: S.f.place, tag: S.f.tag, day: S.f.day });
    var on = onNow();
    return S.dicho.results.map(function (r) { return S.byId[r.id]; }).filter(function (m) { return m && !shown[m.id] && !E.isApart(m, on) && E.matches(m, nf); });
  }
  function spokenHtml(spoken) {
    var q = S.dicho.q;
    return '<section class="rc-decade rc-saidsec" id="rc-d-said" aria-labelledby="rc-dh-said"><h2 class="rc-dh" id="rc-dh-said"><span>' + esc(T('Se dice en estos videos', 'Said in these videos')) + '</span>' +
      '<small>' + esc(plural(spoken.length, T('momento', 'moment'), T('momentos', 'moments'))) + '</small></h2>' +
      '<p class="fam-note">' + esc(T('Momentos donde alguien dice «' + q + '». Toca la hora para verlo desde ahí.', 'Moments where someone says “' + q + '”. Tap the time to watch from there.')) + '</p>' +
      '<ul class="rc-list">' + spoken.map(card).join('') + '</ul></section>';
  }
  function adminEntry() {
    if (!isAdmin()) return '';
    return '<p class="rc-add"><a class="rc-plain rc-sugs" href="recuerdos.html?sugerencias=1" data-act="queue">' + A.icon.inbox +
      '<span>' + esc(T('Sugerencias', 'Suggestions') + ' (' + S.nsug + ')') + '</span></a></p>';
  }
  /** "40 momentos de video · 3 álbumes": what the timeline has (the switch changes it). */
  function introCounts() {
    var c = { video: 0, album: 0, recording: 0 };
    shownList().forEach(function (m) { c[m.kind]++; });
    var parts = [];
    if (c.video) parts.push(plural(c.video, T('momento de video', 'video moment'), T('momentos de video', 'video moments')));
    if (c.album) parts.push(plural(c.album, T('álbum', 'album'), T('álbumes', 'albums')));
    if (c.recording) parts.push(plural(c.recording, T('grabación', 'recording'), T('grabaciones', 'recordings')));
    return parts.join(' · ');
  }
  function intro() {
    var counts = introCounts();
    return '<section class="rc-hero">' + A.logo(76) + '<div><h1>' + esc(T('Recuerdos', 'Memories')) + '</h1>' +
      '<p>' + esc(T('Los videos de la familia, los álbumes de fotos y las grabaciones, en una sola línea del tiempo: de lo más nuevo a lo más antiguo.', 'The family\'s home videos, photo albums and recordings on one timeline, newest first.')) + '</p>' +
      '<p class="rc-small" id="rc-icount"' + (counts ? '' : ' hidden') + '>' + esc(counts) + '</p>' +
      (S.sources.albumes && AF ? '<p class="rc-add"><a class="rc-plain rc-aladd" href="#' + NEW_ALBUM + '" data-act="aladd">' + A.icon.plus + '<span>' + esc(T('Agregar un álbum', 'Add an album')) + '</span></a></p>' : '') +
      casasEntry() + coleccionesEntry() + dichosEntry() + vocesEntry() + mapaEntry() + adminEntry() + '</div></section>';
  }
  function initials(name) {
    var w = String(name || '?').trim().split(/\s+/).filter(function (x) { return /^[\p{L}]/u.test(x); });
    return ((w[0] || '?').charAt(0) + (w.length > 1 ? w[w.length - 1].charAt(0) : '')).toUpperCase();
  }
  // A person's page: who they are, over their memories
  function personHero() {
    var key = S.f.person, p = S.persons[key];
    var n = (S.list || []).filter(function (m) { return E.hasPerson(m, key); }).length;
    var back = '<p class="rc-small rc-allback"><a class="rc-plain" href="recuerdos.html" data-act="everyone">' + A.icon.back + '<span>' + esc(T('Todos los recuerdos', 'All memories')) + '</span></a></p>';
    if (!p) {
      return '<section class="rc-hero rc-phero">' + A.logo(76) + '<div>' + back + '<h1>' + esc(T('No encontramos a esa persona', 'We could not find that person')) + '</h1>' +
        '<p>' + esc(T('Puede que el enlace sea antiguo, o que todavía no aparezca en ningún recuerdo.', 'The link may be old, or they are not in any memory yet.')) + '</p></div></section>';
    }
    var tree = p.tree && S.sources.arbol ? '<a class="fam-btn small ghost rc-totree" href="arbol-familiar.html?person=' + encodeURIComponent(p.tree) + '">' + A.icon.tree + '<span>' + esc(T('Ver en el Árbol', 'See in the family tree')) + '</span></a>' : '';
    var y = years(p);
    // a name an admin chose replaces the tree's (it was wrong or too long): the tree's is not repeated under it
    var showFull = p.full && !p.named && E.fold(p.full) !== E.fold(p.name);
    return '<section class="rc-hero rc-phero"><span class="rc-avatar" aria-hidden="true">' + esc(initials(showFull ? p.full : p.name)) + '</span><div>' + back +
      '<h1 id="rc-pname">' + esc(p.name) + '</h1>' +
      (showFull ? '<p class="rc-full">' + esc(p.full) + '</p>' : '') +
      (y ? '<p class="rc-years">' + esc(y) + '</p>' : '') +
      '<p class="rc-small">' + esc(n ? plural(n, T('recuerdo', 'memory'), T('recuerdos', 'memories')) : T('Todavía sin recuerdos', 'No memories yet')) + '</p>' +
      firstHtml(p) + segHeroBtn() +
      (tree ? '<p class="rc-add">' + tree + '</p>' : '') + renameHtml(key, p) + adminEntry() + '</div></section>';
  }
  // "Primera vez en cinta": the earliest dated tape moment they are in (the server finds it)
  function firstHtml(p) {
    var f = p && p.first, m = f && S.byId[f.id];
    if (!m || typeof f.y !== 'number' || E.isApart(m, onNow())) return '';
    var y = (f.approx ? T('hacia ', 'about ') : '') + f.y;
    var age = typeof f.age !== 'number' ? '' : f.age === 0 ? T(', de guagua', ', as a baby') : f.age === 1 ? T(', con 1 año', ', aged 1') : T(', a los ' + f.age + ' años', ', aged ' + f.age);
    return '<p class="rc-first">' + A.icon.first + '<span>' + esc(T('Aparece por primera vez en ', 'First on tape in ') + y + age) + ' · ' +
      '<a class="rc-plain rc-open" href="#' + esc(m.id) + '" data-id="' + esc(m.id) + '">' + esc(T('Verlo', 'Watch it')) + '<span class="rc-sr">: ' + esc(m.title) + '</span></a></span></p>';
  }
  // "Sus cumpleaños": their birthdays on tape, oldest first (the server finds them; the moments
  // set apart follow the page: all of them on a person's page)
  function personCumples() {
    var p = S.persons[S.f.person], on = onNow();
    var list = (p && p.cumples || []).map(function (c) { return { c: c, m: S.byId[c.id] }; }).filter(function (x) { return x.m && !E.isApart(x.m, on); });
    if (!list.length) return '';
    return '<section class="rc-pcumples" aria-labelledby="rc-pch"><h2 class="rc-dsh" id="rc-pch">' + A.icon.cake + '<span>' + esc(T('Sus cumpleaños', 'Their birthdays')) + '</span><small>' + list.length + '</small></h2>' +
      '<ul class="rc-clist">' + list.map(function (x) {
        var c = x.c, m = x.m;
        var head = typeof c.age === 'number' ? T('Cumple ' + plural(c.age, 'año', 'años'), 'Turns ' + c.age)
          : typeof c.y === 'number' ? T('Cumpleaños de ' + c.y, 'Birthday ' + c.y) : T('Cumpleaños', 'Birthday');
        return '<li><article class="rc-cumple" data-id="' + esc(m.id) + '"><span class="rc-cpic">' + picture(m) + '</span>' +
          '<a class="rc-open rc-ctitle" href="#' + esc(m.id) + '" data-id="' + esc(m.id) + '">' + esc(head) + '<span class="rc-sr">: ' + esc(m.title) + '</span></a>' +
          '<span class="rc-when">' + esc(dateText(m.date)) + '</span></article></li>';
      }).join('') + '</ul></section>';
  }
  // "Su historia": their life in a few paragraphs, written by an admin. [words](v-<moment>) is a
  // link to that memory (just the words when this person does not see it).
  function historiaText(text) {
    return String(text).split(/\n\s*\n/).map(function (par) {
      var out = '', last = 0, re = /\[([^\[\]\n]{1,300})\]\(([avr]-[A-Za-z0-9_-]{1,80})\)/g, m;
      while ((m = re.exec(par))) {
        out += esc(par.slice(last, m.index));
        out += S.byId[m[2]] ? '<a class="rc-open rc-hlink" href="#' + esc(m[2]) + '" data-id="' + esc(m[2]) + '">' + esc(m[1]) + '</a>' : esc(m[1]);
        last = m.index + m[0].length;
      }
      return '<p>' + (out + esc(par.slice(last))).replace(/\n/g, '<br>') + '</p>';
    }).join('');
  }
  // An admin on the page of someone in no memory and with no story yet (from the Árbol): asked for, to write it
  function storyPerson() {
    var key = S.f.person;
    if (!isAdmin() || !/^t:/.test(key || '') || S.persons[key]) return;
    api('GET', BASE + '/historias/' + encodeURIComponent(key.slice(2))).then(function (d) {
      if (!d || d.key !== key || !d.person || S.persons[key]) return;
      S.persons[key] = d.person;
      if (S.f.person === key && S.view === 'list') renderAll();
    }, function () {});
  }
  function personHistoria() {
    var key = S.f.person, p = S.persons[key];
    if (!p) return '';
    var h = S.historias[key], X = isAdmin() && S.hist && S.hist.key === key ? S.hist : null;
    if (!h && !isAdmin()) return '';
    var o = '<section class="rc-historia" aria-labelledby="rc-hih"><h2 class="rc-dsh" id="rc-hih">' + A.icon.quote + '<span>' + esc(T('Su historia', 'Their story')) + '</span></h2>';
    if (X) {
      return o + '<form class="rc-hform" data-act="hsave" novalidate><label class="rc-lbl" for="rc-htext">' + esc(T('Texto', 'Text')) + '</label>' +
        '<textarea id="rc-htext" class="fam-input" rows="14" maxlength="6000">' + esc(X.value) + '</textarea>' +
        '<p class="rc-small">' + esc(T('Una línea en blanco separa los párrafos. Para enlazar un video: [las palabras](v-cinta-05-04); el código está al final del enlace del video.', 'An empty line starts a new paragraph. To link a video: [the words](v-cinta-05-04); the code is at the end of the video\'s link.')) + '</p>' +
        (X.err ? '<p class="fam-msg err" role="alert">' + esc(X.err) + '</p>' : '') +
        '<div class="fam-row rc-rrow"><button type="submit" class="fam-btn small" data-draft="0"' + (X.busy ? ' disabled' : '') + '>' + esc(X.busy ? T('Guardando…', 'Saving…') : T('Publicar', 'Publish')) + '</button>' +
        '<button type="submit" class="fam-btn small ghost" data-draft="1"' + (X.busy ? ' disabled' : '') + '>' + esc(T('Guardar como borrador', 'Save as a draft')) + '</button>' +
        '<button type="button" class="fam-btn small ghost" data-act="hcancel">' + esc(T('Cancelar', 'Cancel')) + '</button></div></form></section>';
    }
    if (h) o += (h.draft ? '<p class="fam-msg rc-hdraft">' + esc(T('Borrador: solo lo ven los administradores.', 'Draft: only admins see it.')) + '</p>' : '') + '<div class="rc-htext">' + historiaText(h.text) + '</div>';
    if (isAdmin()) {
      o += '<p class="rc-add">' + (h && h.draft ? '<button type="button" class="fam-btn small" data-act="hpublish">' + esc(T('Publicar', 'Publish')) + '</button> ' : '') +
        '<button type="button" class="rc-plain rc-rename rc-hedit" data-act="hedit">' + A.icon.edit + '<span>' + esc(h ? T('Editar su historia', 'Edit their story') : T('Escribir su historia', 'Write their story')) + '</span></button></p>';
    }
    else o += historiaFix(key);
    return o + '</section>';
  }
  // "Corregir un dato" under it, for everyone who cannot edit it: a private note to the admins (the queue)
  function historiaFix(key) {
    var F = S.hfix && S.hfix.key === key ? S.hfix : null;
    if (!F) return '<p class="rc-add"><button type="button" class="rc-plain rc-rename rc-hfixb" data-act="hfix">' + A.icon.edit + '<span>' + esc(T('Corregir un dato', 'Correct a detail')) + '</span></button></p>';
    if (F.sent) return '<p class="fam-msg rc-hfixed" role="status" tabindex="-1">' + A.icon.check + '<span>' + esc(T('Gracias, un administrador lo revisará.', 'Thank you, an admin will review it.')) + '</span></p>';
    return '<form class="rc-hfixf" data-act="hfixsend" novalidate><label class="rc-lbl" for="rc-hfixt">' + esc(T('¿Qué hay que corregir o agregar? (solo lo ve un administrador)', 'What should be corrected or added? (only an admin sees it)')) + '</label>' +
      '<textarea id="rc-hfixt" class="fam-input" data-act="hfixt" rows="4" maxlength="1000">' + esc(F.text) + '</textarea>' +
      (F.err ? '<p class="fam-msg err" role="alert">' + esc(F.err) + '</p>' : '') +
      '<div class="fam-row rc-rrow"><button type="submit" class="fam-btn small"' + (F.busy ? ' disabled' : '') + '>' + esc(F.busy ? T('Enviando…', 'Sending…') : T('Enviar', 'Send')) + '</button>' +
      '<button type="button" class="fam-btn small ghost" data-act="hfixno"' + (F.busy ? ' disabled' : '') + '>' + esc(T('Cancelar', 'Cancel')) + '</button></div></form>';
  }
  function sendHistoriaFix() {
    var F = S.hfix;
    if (!F || F.busy) return;
    var done = function (sel) { if (S.hfix !== F) return; renderAll(); var el = root.querySelector(sel); if (el) el.focus(); };
    if (!F.text.trim()) { F.err = T('Escribe qué hay que corregir.', 'Write what should be corrected.'); done('#rc-hfixt'); return; }
    F.busy = true; F.err = null; renderAll();
    api('POST', BASE + '/suggestions', { kind: 'historia', person: F.key, text: F.text }).then(function () {
      F.busy = false; F.sent = true; done('.rc-hfixed');
    }, function (e) {
      F.busy = false;
      F.err = e && e.code === 'limit' ? T('Ya enviaste muchas sugerencias hoy. ¡Gracias! Puedes seguir mañana.', 'You have sent many suggestions today. Thank you! You can go on tomorrow.')
        : T('No se pudo enviar: ', 'It could not be sent: ') + (e && e.message || '');
      done('#rc-hfixt');
    });
  }
  function saveHistoria(value, draft) {
    var key = S.f.person, X = S.hist;
    if (X && X.busy) return;
    if (!X) X = S.hist = { key: key, value: value, busy: 0, err: null };
    X.value = value; X.busy = 1; X.err = null; renderAll();
    api('PUT', BASE + '/historias/' + encodeURIComponent(key.slice(2)), { text: value, draft: !!draft }).then(function (d) {
      if (d.historia) S.historias[key] = d.historia; else delete S.historias[key];
      if (S.hist === X) S.hist = null;
      renderAll();
      var b = root.querySelector('.rc-hedit'); if (b) b.focus();
    }, function (e) {
      X.busy = 0; X.err = T('No se pudo guardar: ', 'It could not be saved: ') + (e && e.message || ''); renderAll();
      var i = document.getElementById('rc-htext'); if (i) i.focus();
    });
  }
  // an admin's display name for this person (for a tree name that is wrong or too long)
  function renameHtml(key, p) {
    if (!isAdmin()) return '';
    var X = S.rename && S.rename.key === key ? S.rename : null;
    if (!X) {
      return '<p class="rc-add"><button type="button" class="rc-plain rc-rename" data-act="rename">' + A.icon.edit + '<span>' + esc(T('Cambiar nombre', 'Change name')) + '</span></button></p>';
    }
    var src = p.tree ? T('En el árbol: ', 'In the family tree: ') : T('En la lista de la familia: ', 'On the family roster: ');
    return '<form class="rc-rbox" data-act="rsave" novalidate>' +
      '<label class="rc-lbl" for="rc-rname">' + esc(T('Nombre que se muestra en Recuerdos', 'Name shown in Memories')) + '</label>' +
      '<div class="rc-hrow"><input id="rc-rname" class="fam-input" type="text" maxlength="60" value="' + esc(X.value) + '" autocomplete="off"></div>' +
      '<p class="rc-small rc-rhint">' + esc(src + (p.full || '?')) + '. ' + esc(T('Vacío: el nombre del árbol, corto.', 'Empty: the tree\'s name, short.')) + '</p>' +
      (p.nick ? '<p class="fam-msg rc-rnick">' + esc(T('Tiene apodo en la lista de la familia, y el apodo se ve primero (Inicio → Ajustes → Miembros).', 'They have a nickname on the family roster, and the nickname shows first (Home → Settings → Members).')) + '</p>' : '') +
      (X.err ? '<p class="fam-msg err" role="alert">' + esc(X.err) + '</p>' : '') +
      '<div class="fam-row rc-rrow"><button type="submit" class="fam-btn small"' + (X.busy ? ' disabled' : '') + '>' + esc(X.busy ? T('Guardando…', 'Saving…') : T('Guardar', 'Save')) + '</button>' +
      (p.named ? '<button type="button" class="fam-btn small ghost" data-act="rclear"' + (X.busy ? ' disabled' : '') + '>' + esc(T('Volver al nombre del árbol', 'Back to the tree\'s name')) + '</button>' : '') +
      '<button type="button" class="fam-btn small ghost" data-act="rcancel">' + esc(T('Cancelar', 'Cancel')) + '</button></div></form>';
  }
  function saveName(value) {
    var X = S.rename;
    if (!X || X.busy) return;
    var key = X.key, id = key.slice(2);
    value = String(value || '').replace(/\s+/g, ' ').trim();
    if (value.length > 60) { X.err = T('Como máximo 60 letras.', 'At most 60 characters.'); renderAll(); return; }
    X.value = value; X.busy = 1; X.err = null; renderAll();
    api('PUT', BASE + '/names/' + encodeURIComponent(id), { name: value }).then(function (d) {
      S.rename = null;
      api('GET', BASE).then(function (r) {
        take(r); renderAll();
        var b = root.querySelector('.rc-rename'); if (b) b.focus();
      }, function () { if (S.persons[key] && d && d.name) S.persons[key].name = d.name; renderAll(); });
    }, function (e) {
      X.busy = 0; X.err = T('No se pudo guardar: ', 'It could not be saved: ') + (e && e.message || ''); renderAll();
      var i = document.getElementById('rc-rname'); if (i) i.focus();
    });
  }
  function pageHtml() {
    if (S.view === 'queue') return top() + queueHtml();
    if (S.view === 'dichos') return top() + dichosPage();
    if (S.view === 'mapa') return top() + mapaPage();
    if (S.view === 'colecciones') return top() + coleccionesPage();
    if (S.view === 'casas') return top() + casasPage();
    if (S.view === 'voces') return top() + vocesPage();
    var col = colNow();
    var h = top() + (personPage() ? personHero() + personHistoria() + personCumples() + personVoz() + personDichos() : col ? colHero(col) : intro());
    if (!S.list.length) {
      return h + '<section class="fam-sec"><h2 class="fam-h2">' + esc(T('Todavía no hay recuerdos', 'No memories yet')) + '</h2><p class="fam-empty">' +
        esc(T('Aquí van a aparecer los videos de la familia (cuando estén cargados), los álbumes de fotos que agreguen (arriba: «Agregar un álbum») y las grabaciones con fecha de Canciones y poemas.', 'The family\'s videos (once they are loaded), the photo albums you add (above: "Add an album") and the dated recordings of Songs & poems will show here.')) + '</p></section>' + albumAdmin();
    }
    h += '<div class="rc-bar"><label class="rc-search"><span class="rc-sr">' + esc(T('Buscar', 'Search')) + '</span>' + A.icon.search +
      '<input id="rc-q" type="search" data-act="q" value="' + esc(S.f.q) + '" placeholder="' + esc(T('Buscar: un lugar, una persona, qué pasó…', 'Search: a place, a person, what happened…')) + '" autocomplete="off" enterkeyhint="search"></label></div>' +
      apartHtml() + latestHtml() +
      '<div id="rc-filters" class="rc-filters">' + filtersHtml() + '</div>' +
      (S.pmsg ? '<p class="fam-msg rc-pmsg" role="status">' + esc(S.pmsg) + '</p>' : '') +
      '<div id="rc-items">' + itemsHtml() + '</div>' + albumAdmin();
    S.pmsg = null;
    return h;
  }
  function renderAll() {
    document.documentElement.lang = lang() === 'en' ? 'en' : 'es';
    var p = isPersonKey(S.f.person) ? S.persons[S.f.person] : null;
    document.title = p ? p.name + ' · ' + T('Recuerdos', 'Memories') : S.view === 'queue' ? T('Sugerencias · Recuerdos', 'Suggestions · Memories')
      : S.view === 'dichos' ? T('Dichos y brindis · Recuerdos', 'Toasts and sayings · Memories')
      : S.view === 'mapa' ? T('Mapa · Recuerdos', 'Map · Memories') : S.view === 'colecciones' ? T('Colecciones · Recuerdos', 'Collections · Memories')
      : S.view === 'casas' ? T('Las casas · Recuerdos', 'The houses · Memories')
      : S.view === 'voces' ? T('Voces · Recuerdos', 'Voices · Memories') : T('Recuerdos · Familia', 'Memories · Family');
    if (S.err) {
      root.innerHTML = (S.me ? top() : '') + '<section class="fam-hello"><h1>' + esc(T('No se pudo cargar', 'It could not be loaded')) + '</h1><p>' +
        esc(T('Revisa la conexión y recarga la página.', 'Check the connection and reload the page.')) + '</p><button class="fam-btn" type="button" data-act="reload">' + esc(T('Recargar', 'Reload')) + '</button></section>';
      return;
    }
    if (S.loading || !S.list) { root.innerHTML = top() + '<p class="fam-loading">' + esc(T('Cargando…', 'Loading…')) + '</p>'; return; }
    syncDicho();
    root.innerHTML = pageHtml();
    if (p) seen('persona', S.f.person);
    if (S.view === 'mapa') { attachMap(); ensureGeo(); }
    if (S.open) renderSheet();
    if (S.msheet) renderSpotSheet();
    vMark();
  }
  // after a filter: the filters and the timeline, not the search box (it keeps its focus)
  function update(focusSel) {
    if (S.view === 'dichos') { updateDichos(focusSel); return; }
    if (S.view === 'mapa') { updateMapa(focusSel); return; }
    if (S.view === 'colecciones' || S.view === 'casas' || S.view === 'voces') {
      // the cards again (the switch changes them); the focus stays where it was
      var fid = document.activeElement && document.activeElement.id;
      renderAll(); writeAddress();
      var ce = focusSel ? root.querySelector(focusSel) : fid ? document.getElementById(fid) : null;
      if (ce) ce.focus();
      return;
    }
    var f = document.getElementById('rc-filters'), it = document.getElementById('rc-items');
    syncDicho();
    if (f) f.innerHTML = filtersHtml();
    if (it) it.innerHTML = itemsHtml();
    refreshLatest();
    var ic = document.getElementById('rc-icount');
    if (ic) { var c = introCounts(); ic.textContent = c; ic.hidden = !c; }
    writeAddress();
    if (focusSel) { var el = root.querySelector(focusSel); if (el) el.focus(); }
  }
  function queryString() { return withParams(viewQuery(), segParams()); }
  function viewQuery() {
    if (S.view === 'queue') return '?sugerencias=1';
    if (S.view === 'dichos') return '?dichos=1' + (S.df.kind ? '&clase=' + encodeURIComponent(S.df.kind) : '') + (S.df.who ? '&quien=' + encodeURIComponent(S.df.who) : '');
    if (S.view === 'mapa') return mapaQuery();
    if (S.view === 'colecciones') return '?colecciones=1';
    if (S.view === 'casas') return '?casas=1';
    if (S.view === 'voces') return '?voces=1' + (S.vrevView ? '&revisar=1' : '');
    return E.writeQuery(S.f);
  }
  function writeAddress() {
    var url = location.pathname + queryString() + location.hash;
    if (url !== location.pathname + location.search + location.hash) history.replaceState(history.state, '', url);
  }
  /** Go to a person's page (or back to everyone, key ''): the other filters cleared, a new step in history. */
  function goPerson(key, replace) {
    S.f = { q: '', kind: '', person: key || '', place: '', tag: '', day: '', spot: '' };
    S.rename = null; S.hist = null; S.hfix = null;
    S.view = 'list';
    S.df = { kind: '', who: '' };
    stopDichos();
    hideSpot();
    var url = location.pathname + E.writeQuery(S.f);
    if (replace) history.replaceState(history.state, '', url); else history.pushState({ rc: 1 }, '', url);
    renderAll();
    window.scrollTo(0, 0);
    var h = root.querySelector('h1'); if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
  }

  // ---------------------------------------------------------------
  // "Dichos y brindis": toasts, speeches, sayings, poems and songs, each a stretch of a tape's
  // moment with its words written out by an admin. A card plays just that stretch in place (the
  // moment's own clip, from t0, stopped at t1); its moment opens with "Ver el momento completo".
  // ---------------------------------------------------------------
  function kindWord(k) { var c = E.DICHO_KINDS[k]; return c ? T(c.es, c.en) : ''; }
  /** The dichos shown in the view: without those of moments set apart (unless turned on). */
  function dichosShown() { return S.dichos.filter(function (d) { return d.kind !== 'voz' && !E.isApart(d, S.on); }); }
  function dichosEntry() {
    var n = dichosShown().length;
    if (!n) return '';
    return '<p class="rc-add"><a class="rc-plain rc-dlink" href="recuerdos.html?dichos=1" data-act="dichos">' + A.icon.quote +
      '<span>' + esc(T('Dichos y brindis', 'Toasts and sayings') + ' (' + n + ')') + '</span></a></p>';
  }
  function goDichos() {
    S.view = 'dichos'; S.df = { kind: '', who: '' };
    history.pushState({ rc: 1 }, '', location.pathname + '?dichos=1');
    renderAll(); window.scrollTo(0, 0);
    var h = root.querySelector('h1'); if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
  }
  function span(d) { return Math.max(1, Math.round(d.t1 - d.t0)); }
  function spanText(d) { var s = span(d); return s < 60 ? s + ' s' : E.clock(s); }
  /** A dicho's card. o.sheet: inside its own moment's sheet (a time that moves the clip; no link to the moment). */
  function dichoCard(d, o) {
    o = o || {};
    var who = (d.who || []).map(chip).join('');
    var h = '<li><article class="rc-dicho k-' + esc(d.kind) + '" id="rc-dc-' + esc(d.id) + '" data-did="' + esc(d.id) + '">' +
      '<p class="rc-dhead"><span class="rc-dbadge">' + A.icon.quote + '<span>' + esc(kindWord(d.kind)) + '</span></span>' + (isAdmin() && d.revisar ? revBadge() : '') +
      (o.sheet ? '' : '<span class="rc-when">' + esc(whenWhere(d)) + '</span>') + '</p>' +
      '<h3 class="rc-dtitle">' + esc(d.title) + '</h3>' +
      (who ? '<p class="rc-people rc-dwho">' + who + '</p>' : '');
    if (d.text) h += '<blockquote class="rc-dtext">' + esc(d.text) + '</blockquote>';
    if (d.note) h += '<p class="rc-dnote">' + esc(d.note) + '</p>';
    h += '<div class="rc-dacts">';
    if (o.sheet) {
      h += '<button type="button" class="fam-btn small rc-dgo" data-act="dseek" data-t="' + d.t0 + '" aria-label="' + esc(T('Ver desde ' + E.clock(d.t0), 'Watch from ' + E.clock(d.t0)) + ': ' + d.title) + '">' +
        A.icon.play + '<span>' + esc(E.clock(d.t0) + ' – ' + E.clock(d.t1)) + '</span></button>';
    } else {
      if (V && playable(d)) {
        // in the bar at the bottom (its own audio, else the clip's sound), the list going on after it
        h += '<button type="button" class="fam-btn small rc-dlisten" data-act="vplay" data-ctx="' + (S.view === 'dichos' ? 'dichos' : 'p') + '" data-key="' + esc(S.view === 'dichos' ? '' : S.f.person) + '" data-did="' + esc(d.id) + '" aria-pressed="false" aria-label="' + esc(T('Escuchar', 'Listen') + ': ' + d.title) + '">' +
          A.icon.sound + '<span>' + esc(T('Escuchar', 'Listen') + ' · ' + spanText(d)) + '</span></button>';
      }
      if (localUrl(d.clip)) {
        h += '<button type="button" class="fam-btn small ghost rc-dplay" data-act="dplay" data-did="' + esc(d.id) + '" aria-pressed="false" aria-label="' + esc(T('Ver', 'Watch') + ': ' + d.title) + '">' +
          A.icon.play + '<span>' + esc(T('Ver', 'Watch')) + '</span></button>';
      }
      if (S.byId[d.memory]) h += '<a class="rc-plain rc-open rc-dmom" href="#' + esc(d.memory) + '" data-id="' + esc(d.memory) + '">' + A.icon.video + '<span>' + esc(T('Ver el momento completo', 'See the whole moment')) + '</span></a>';
    }
    if (d.song && S.sources.cancionero && /^[a-z0-9][a-z0-9_-]{0,39}$/.test(d.song.id || '')) {
      h += '<a class="rc-plain rc-dsong" href="cancionero.html#/s/' + encodeURIComponent(d.song.id) + '">' + A.icon.recording + '<span>' + esc(T('Ver en Canciones y poemas', 'See in Songs & poems')) + '</span></a>';
    }
    if (isAdmin()) h += '<button type="button" class="rc-plain rc-dedit" data-act="dedit" data-did="' + esc(d.id) + '">' + A.icon.edit + '<span>' + esc(T('Editar', 'Edit')) + '</span></button>';
    h += '</div>' + (o.sheet ? '' : '<div class="rc-dplayer" hidden></div>');
    return h + '</article></li>';
  }
  function dichosFiltered() { return dichosShown().filter(function (d) { return E.dichoMatches(d, S.df); }); }
  function dichoFiltersHtml() {
    var base = dichosShown();
    var kinds = Object.keys(E.DICHO_KINDS).filter(function (k) { return base.some(function (d) { return d.kind === k; }); });
    var h = '';
    if (kinds.length > 1) {
      var byKind = base.filter(function (d) { return E.dichoMatches(d, { who: S.df.who }); });
      h += '<div class="rc-kinds" role="group" aria-label="' + esc(T('Qué mostrar', 'What to show')) + '">' +
        '<button type="button" class="rc-kind" data-act="dkind" data-v="" aria-pressed="' + (!S.df.kind) + '">' + esc(T('Todo', 'All')) + ' <span>' + byKind.length + '</span></button>' +
        kinds.map(function (k) {
          var n = byKind.filter(function (d) { return d.kind === k; }).length;
          return '<button type="button" class="rc-kind" data-act="dkind" data-v="' + k + '" aria-pressed="' + (S.df.kind === k) + '">' + esc(kindWord(k)) + ' <span>' + n + '</span></button>';
        }).join('') + '</div>';
    }
    var people = E.dichoPeople(base.filter(function (d) { return E.dichoMatches(d, { kind: S.df.kind }); }));
    if (people.length || S.df.who) {
      var has = people.some(function (p) { return p.key === S.df.who; });
      h += '<div class="rc-sels"><label class="rc-sel" for="rc-dwho"><span>' + esc(T('Quién lo dice', 'Who says it')) + '</span><select id="rc-dwho" data-act="dwho">' +
        '<option value="">' + esc(T('Todas las personas', 'Everyone')) + '</option>' +
        (S.df.who && !has ? '<option value="' + esc(S.df.who) + '" selected>' + esc(((S.persons[S.df.who] || {}).name || S.df.who) + ' (0)') + '</option>' : '') +
        people.map(function (p) { return '<option value="' + esc(p.key) + '"' + (p.key === S.df.who ? ' selected' : '') + '>' + esc(p.name + ' (' + p.n + ')') + '</option>'; }).join('') +
        '</select></label></div>';
    }
    var n = dichosFiltered().length, all = base.length;
    h += '<div class="rc-countrow"><p class="rc-count" id="rc-count" role="status">' + esc(n === all ? plural(all, T('dicho', 'saying'), T('dichos', 'sayings')) : T(n + ' de ' + all, n + ' of ' + all)) + '</p>' +
      (S.df.kind || S.df.who ? '<button type="button" class="fam-btn small ghost" data-act="dclear">' + A.icon.clear + '<span>' + esc(T('Quitar filtros', 'Clear filters')) + '</span></button>' : '') + '</div>';
    return h;
  }
  function dichoItemsHtml() {
    var list = dichosFiltered();
    if (!list.length) {
      return '<p class="fam-empty rc-none">' + esc(dichosShown().length ? T('Ninguno con eso.', 'None matches.')
        : T('Todavía no hay dichos ni brindis.', 'No toasts or sayings yet.') + (isAdmin() ? ' ' + T('Se agregan desde el momento de un video: «Agregar dicho».', 'They are added from a video\'s moment: “Add a saying”.') : '')) + '</p>';
    }
    return '<ul class="rc-dlist">' + list.map(function (d) { return dichoCard(d); }).join('') + '</ul>';
  }
  function dichosPage() {
    var h = '<section class="rc-hero rc-dhero">' + A.logo(76) + '<div><p class="rc-small rc-allback"><a class="rc-plain" href="recuerdos.html" data-act="everyone">' + A.icon.back + '<span>' + esc(T('Recuerdos', 'Memories')) + '</span></a></p>' +
      '<h1>' + esc(T('Dichos y brindis', 'Toasts and sayings')) + '</h1>' +
      '<p>' + esc(T('Brindis, discursos, dichos, poemas y canciones de la familia, con sus palabras. «Escuchar» lo oye en la barra de abajo, también con la pantalla apagada; «Ver» muestra solo ese trozo del video.', 'The family\'s toasts, speeches, sayings, poems and songs, with their words. “Listen” plays it in the bar below, even with the screen off; “Watch” shows just that part of the video.')) + '</p></div></section>';
    var apart = S.dichos.some(function (d) { return d.aparte; }) ? apartHtml() : '';
    return h + apart + '<div id="rc-filters" class="rc-filters">' + dichoFiltersHtml() + '</div><div id="rc-items">' + dichoItemsHtml() + '</div>';
  }
  function updateDichos(focusSel) {
    stopDichos();
    var f = document.getElementById('rc-filters'), it = document.getElementById('rc-items');
    if (f) f.innerHTML = dichoFiltersHtml();
    if (it) it.innerHTML = dichoItemsHtml();
    writeAddress();
    if (focusSel) { var el = root.querySelector(focusSel); if (el) el.focus(); }
  }
  /** A person's page: what they say (all of them: a person's page shows the moments set apart too). */
  function personDichos() {
    var key = S.f.person;
    var list = S.dichos.filter(function (d) { return d.kind !== 'voz' && E.dichoMatches(d, { who: key }); });
    if (!list.length) return '';
    var p = S.persons[key];
    return '<section class="rc-pdichos" aria-labelledby="rc-pdh"><h2 class="rc-dsh" id="rc-pdh">' + A.icon.quote + '<span>' + esc(T('Sus dichos y brindis', 'Their toasts and sayings')) + '</span><small>' + list.length + '</small></h2>' +
      (p ? '<p class="rc-sr">' + esc(p.name) + '</p>' : '') +
      '<ul class="rc-dlist">' + list.map(function (d) { return dichoCard(d); }).join('') + '</ul></section>';
  }
  // ---- playing just the stretch, in the card ----
  function stopDichos() {
    var vs = root.querySelectorAll('.rc-dplayer video');
    for (var i = 0; i < vs.length; i++) { try { vs[i].pause(); } catch (e) {} }
  }
  function playDicho(btn) {
    var d = S.dById[btn.getAttribute('data-did')], card = btn.closest('.rc-dicho');
    if (!d || !card || !localUrl(d.clip)) return;
    var box = card.querySelector('.rc-dplayer'), v = box && box.querySelector('video');
    if (v && !v.paused) { v.pause(); return; }
    // one at a time
    var others = root.querySelectorAll('.rc-dplayer video');
    for (var i = 0; i < others.length; i++) if (others[i] !== v) { try { others[i].pause(); } catch (e) {} }
    var label = function (on) {
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      btn.innerHTML = (on ? A.icon.stop : A.icon.play) + '<span>' + esc(on ? T('Detener', 'Stop') : T('Ver', 'Watch')) + '</span>';
    };
    if (!v) {
      // the moment's clip, only this stretch: a media fragment, and a stop at t1 (a phone may ignore the fragment's end)
      box.innerHTML = '<video controls playsinline preload="metadata"' + (localUrl(d.cover) ? ' poster="' + esc(d.cover) + '"' : '') +
        ' src="' + esc(d.clip + '#t=' + d.t0 + ',' + d.t1) + '" aria-label="' + esc(d.title) + '"></video>';
      v = box.querySelector('video');
      v.addEventListener('timeupdate', function () { if (v.currentTime >= d.t1 - 0.05) { v.pause(); } });
      v.addEventListener('play', function () {
        if (v.currentTime >= d.t1 - 0.25 || v.currentTime < d.t0 - 0.5) { try { v.currentTime = d.t0; } catch (e) {} }
        label(true); seen('play', d.memory);
      });
      v.addEventListener('pause', function () { label(false); });
      v.addEventListener('ended', function () { label(false); });
      box.hidden = false;
    }
    seek(v, d.t0);
  }
  // ---- on a video's sheet: "En este momento", and an admin's form ----
  function sheetDichos(m) {
    var list = S.dichos.filter(function (d) { return d.memory === m.id; });
    var F = S.dform && S.dform.memory === m.id ? S.dform : null;
    if (!list.length && !isAdmin()) return '';
    var h = '<section class="rc-dichos" aria-labelledby="rc-dsh">';
    if (list.length) {
      h += '<h3 class="rc-dsh" id="rc-dsh">' + A.icon.quote + '<span>' + esc(T('En este momento', 'In this moment')) + '</span><small>' + list.length + '</small></h3>' +
        '<ul class="rc-dlist rc-dsheet">' + list.map(function (d) { return F && F.id === d.id ? '' : dichoCard(d, { sheet: true }); }).join('') + '</ul>';
    } else h += '<h3 class="rc-sr" id="rc-dsh">' + esc(T('Dichos y brindis', 'Toasts and sayings')) + '</h3>';
    if (S.dmsg) h += '<p class="fam-msg rc-dsaved" role="status">' + A.icon.check + '<span>' + esc(S.dmsg) + '</span></p>';
    if (F) h += dformHtml(m, F);
    else if (isAdmin()) h += '<div class="rc-adminbox"><button type="button" class="fam-btn small ghost" data-act="dadd">' + A.icon.plus + '<span>' + esc(T('Agregar dicho', 'Add a saying')) + '</span></button></div>';
    return h + '</section>';
  }
  function rerenderDichos(focusSel) {
    var m = S.byId[S.open], box = sheet && sheet.querySelector('.rc-dichos');
    if (!m || !box) { renderSheet(); }
    else box.outerHTML = sheetDichos(m);
    if (focusSel) { var el = sheet.querySelector(focusSel); if (el) el.focus(); }
  }
  /** "1:23", "83", "1:02:03.5" -> seconds; NaN if not a time. */
  function parseClock(s) {
    var t = String(s || '').trim().replace(',', '.');
    if (!/^\d+(?::\d{1,2}){0,2}(?:\.\d+)?$/.test(t)) return NaN;
    return t.split(':').reduce(function (acc, x) { return acc * 60 + parseFloat(x); }, 0);
  }
  function clockTenth(sec) { var s = Math.max(0, Math.round(sec * 10) / 10), whole = Math.floor(s), f = Math.round((s - whole) * 10); return E.clock(whole) + (f ? '.' + f : ''); }
  function sheetTime() { var v = sheet && sheet.querySelector('.rc-player video'); return v && isFinite(v.currentTime) ? v.currentTime : 0; }
  // whose words: the moment's people (ticked), anyone already on the dicho, and names typed
  function dformRows(m, d) {
    var rows = [], at = {};
    var add = function (raw, on) {
      var p = E.personOf(raw), k = p.key || 'n:' + E.fold(p.name);
      if (!p.name && !p.key) return;
      if (at[k]) { if (on) at[k].on = true; return; }
      at[k] = { k: k, key: p.key || null, name: p.name, on: !!on };
      rows.push(at[k]);
    };
    (d ? d.who : []).forEach(function (p) { add(p, true); });
    (m.people || []).forEach(function (p) { add(p, false); });
    return rows;
  }
  function startDform(m, d) {
    var len = m.open && typeof m.open.length === 'number' ? m.open.length : null;
    var t0 = d ? d.t0 : Math.floor(sheetTime() * 10) / 10;
    var t1 = d ? d.t1 : (len !== null ? Math.min(t0 + 30, len) : t0 + 30);
    S.dmsg = null;
    S.dform = {
      memory: m.id, id: d ? d.id : null, busy: false, err: null,
      d: { kind: d ? d.kind : 'brindis', title: d ? d.title : '', t0: clockTenth(t0), t1: clockTenth(t1), text: d ? d.text : '', note: d ? d.note || '' : '', song: d && d.song ? d.song.id : '', others: '' },
      rows: dformRows(m, d)
    };
    if (S.sources.cancionero && !S.songs) {
      S.songs = [];
      api('GET', '/api/family/cancionero').then(function (r) {
        S.songs = (Array.isArray(r.songs) ? r.songs : []).filter(function (x) { return x && /^[a-z0-9][a-z0-9_-]{0,39}$/.test(x.id || ''); }).map(function (x) { return { id: x.id, title: String(x.title || x.id) }; });
        if (S.dform) { var sel = sheet && sheet.querySelector('#rc-df-song'); if (sel) sel.outerHTML = songSelect(S.dform.d.song); }
      }, function () {});
    }
  }
  function songSelect(cur) {
    var list = S.songs || [];
    if (!list.length && !cur) return '<span id="rc-df-song" hidden></span>';
    return '<label class="rc-lbl" for="rc-df-song-s" id="rc-df-song"><span>' + esc(T('Es una versión de (Canciones y poemas, opcional)', 'A rendition of (Songs & poems, optional)')) + '</span>' +
      '<select id="rc-df-song-s" class="fam-input" data-df="song"><option value="">' + esc(T('(ninguna)', '(none)')) + '</option>' +
      (cur && !list.some(function (x) { return x.id === cur; }) ? '<option value="' + esc(cur) + '" selected>' + esc(cur) + '</option>' : '') +
      list.map(function (x) { return '<option value="' + esc(x.id) + '"' + (x.id === cur ? ' selected' : '') + '>' + esc(x.title) + '</option>'; }).join('') + '</select></label>';
  }
  function dformHtml(m, F) {
    var D = F.d;
    var kinds = Object.keys(E.DICHO_KINDS).map(function (k) { return '<option value="' + k + '"' + (D.kind === k ? ' selected' : '') + '>' + esc(kindWord(k)) + '</option>'; }).join('');
    var len = m.open && typeof m.open.length === 'number' ? m.open.length : null;
    var h = '<form class="rc-dform" novalidate aria-labelledby="rc-dfh"><h4 id="rc-dfh">' + esc(F.id ? T('Editar el dicho', 'Edit the saying') : T('Agregar dicho', 'Add a saying')) + '</h4>' +
      '<label class="rc-lbl" for="rc-df-kind">' + esc(T('Qué es', 'What it is')) + '</label>' +
      '<select id="rc-df-kind" class="fam-input" data-df="kind">' + kinds + '</select>' +
      '<label class="rc-lbl" for="rc-df-title">' + esc(T('Título', 'Title')) + '</label>' +
      '<input id="rc-df-title" class="fam-input" data-df="title" maxlength="80" value="' + esc(D.title) + '" autocomplete="off" placeholder="' + esc(T('Por ejemplo: El brindis del Tata', 'For example: Grandpa\'s toast')) + '">' +
      '<fieldset class="rc-efs"><legend>' + esc(T('Dónde está en el video', 'Where it is in the video')) + (len !== null ? ' <small>(0:00 – ' + esc(E.clock(len)) + ')</small>' : '') + '</legend><div class="rc-dtimes">' +
      ['t0', 't1'].map(function (w) {
        return '<div class="rc-dtime"><label class="rc-lbl" for="rc-df-' + w + '">' + esc(w === 't0' ? T('Empieza', 'Starts') : T('Termina', 'Ends')) + '</label>' +
          '<div class="rc-hrow"><input id="rc-df-' + w + '" class="fam-input" data-df="' + w + '" inputmode="decimal" value="' + esc(D[w]) + '" autocomplete="off">' +
          '<button type="button" class="fam-btn small ghost" data-act="dnow" data-w="' + w + '" aria-label="' + esc((w === 't0' ? T('Empieza', 'Starts') : T('Termina', 'Ends')) + ': ' + T('ahora', 'now')) + '">' + A.icon.time + '<span>' + esc(T('Ahora', 'Now')) + '</span></button></div></div>';
      }).join('') + '</div><p class="fam-note">' + esc(T('Minutos y segundos del video de este momento (1:23). «Ahora» toma donde está el video.', 'Minutes and seconds into this moment\'s video (1:23). “Now” takes where the video is.')) + '</p>' +
      '<button type="button" class="fam-btn small ghost" data-act="dtry">' + A.icon.play + '<span>' + esc(T('Probar el trozo', 'Try the stretch')) + '</span></button></fieldset>' +
      '<label class="rc-lbl" for="rc-df-text">' + esc(T('Las palabras', 'The words')) + '</label>' +
      '<textarea id="rc-df-text" class="fam-input rc-ta" data-df="text" maxlength="1500" rows="6">' + esc(D.text) + '</textarea>' +
      '<p class="fam-note" id="rc-df-count">' + esc(T(D.text.length + ' de 1500', D.text.length + ' of 1500')) + '</p>' +
      '<fieldset class="rc-efs"><legend>' + esc(T('Quién lo dice', 'Who says it')) + '</legend>' +
      (F.rows.length ? '<div class="rc-dpeople">' + F.rows.map(function (r, i) {
        return '<label class="rc-echk"><input type="checkbox" data-df="who" data-i="' + i + '"' + (r.on ? ' checked' : '') + '> <span>' + esc(r.name) + '</span></label>';
      }).join('') + '</div>' : '') +
      '<label class="rc-lbl" for="rc-df-others">' + esc(T('Otros nombres, separados por comas', 'Other names, separated by commas')) + '</label>' +
      '<input id="rc-df-others" class="fam-input" data-df="others" value="' + esc(D.others) + '" autocomplete="off"></fieldset>' +
      '<label class="rc-lbl" for="rc-df-note">' + esc(T('Nota (opcional)', 'Note (optional)')) + '</label>' +
      '<input id="rc-df-note" class="fam-input" data-df="note" maxlength="300" value="' + esc(D.note) + '" autocomplete="off">' +
      songSelect(D.song) +
      (F.err ? '<p class="fam-msg err" role="alert">' + esc(F.err) + '</p>' : '') +
      '<div class="fam-row rc-esave"><button type="button" class="fam-btn" data-act="dsave"' + (F.busy ? ' disabled' : '') + '>' + esc(F.busy ? T('Guardando…', 'Saving…') : T('Guardar', 'Save')) + '</button>' +
      '<button type="button" class="fam-btn ghost" data-act="dcancel">' + esc(T('Cancelar', 'Cancel')) + '</button>' +
      (F.id ? '<button type="button" class="fam-btn ghost danger" data-act="ddel"' + (F.busy ? ' disabled' : '') + '>' + esc(T('Borrar', 'Delete')) + '</button>' : '') + '</div>' +
      '<p class="fam-note">' + esc(T('Se guarda en dichos.json; antes se guarda una copia del archivo anterior.', 'Saved in dichos.json; a copy of the file before is kept first.')) + '</p></form>';
    return h;
  }
  function dformField(t, f) {
    var F = S.dform, D = F.d;
    if (f === 'who') { var r = F.rows[+t.getAttribute('data-i')]; if (r) r.on = t.checked; return; }
    D[f] = t.value;
    if (f === 'text') { var c = sheet.querySelector('#rc-df-count'); if (c) c.textContent = T(t.value.length + ' de 1500', t.value.length + ' of 1500'); }
  }
  /** Read what is typed now (the inputs keep it, but a rerender reads S.dform). */
  function dformBody(m) {
    var F = S.dform, D = F.d;
    var t0 = parseClock(D.t0), t1 = parseClock(D.t1);
    if (!(t0 >= 0)) return { err: T('«Empieza» no es una hora del video (por ejemplo 1:23).', '“Starts” is not a time in the video (for example 1:23).') };
    if (!(t1 > t0)) return { err: T('«Termina» tiene que ser después de «Empieza».', '“Ends” must be after “Starts”.') };
    if (!String(D.title || '').trim()) return { err: T('Falta el título.', 'The title is missing.') };
    var who = F.rows.filter(function (r) { return r.on; }).map(function (r) { var ref = r.key ? refOf(r.key) : null; return ref ? Object.assign({ name: r.name }, ref) : r.name; });
    String(D.others || '').split(',').forEach(function (x) { x = x.replace(/\s+/g, ' ').trim(); if (x) who.push(x.slice(0, 60)); });
    return { body: { seg: m.id.slice(2), t0: Math.round(t0 * 10) / 10, t1: Math.round(t1 * 10) / 10, kind: D.kind, title: D.title, text: D.text, who: who, note: D.note, song: D.song || null } };
  }
  function dformDone(text) {
    var keep = S.open;
    api('GET', BASE).then(function (r) {
      take(r);
      S.dform = null; S.dmsg = text;
      root.innerHTML = pageHtml();
      S.open = keep;
      rerenderDichos();
      var f = sheet && sheet.querySelector('.rc-dsaved'); if (f) f.scrollIntoView({ block: 'center' });
      var b = sheet && sheet.querySelector('[data-act="dadd"]'); if (b) b.focus({ preventScroll: true });
    }, function () { S.dform = null; S.dmsg = text; rerenderDichos(); });
  }
  function dformClick(a, el, m) {
    if (a === 'dadd' && isAdmin() && m.kind === 'video') { startDform(m, null); rerenderDichos('#rc-df-kind'); return true; }
    if (a === 'dedit') { editDicho(el.getAttribute('data-did')); return true; }
    var F = S.dform;
    if (!F || F.memory !== m.id) return false;
    if (a === 'dcancel') { S.dform = null; rerenderDichos('[data-act="dadd"]'); return true; }
    if (a === 'dnow') {
      var w = el.getAttribute('data-w'), i = sheet.querySelector('#rc-df-' + w);
      F.d[w] = clockTenth(sheetTime());
      if (i) i.value = F.d[w];
      return true;
    }
    if (a === 'dtry') {
      var t0 = parseClock(F.d.t0), t1 = parseClock(F.d.t1), v = sheet.querySelector('.rc-player video');
      if (!v || !(t0 >= 0) || !(t1 > t0)) return true;
      var stop = function () { if (v.currentTime >= t1) { v.pause(); v.removeEventListener('timeupdate', stop); } };
      v.addEventListener('timeupdate', stop);
      seek(v, t0);
      return true;
    }
    if (a === 'dsave' || a === 'ddel') {
      if (F.busy) return true;
      var del = a === 'ddel';
      if (del && !window.confirm(T('¿Borrar este dicho? Se guarda una copia del archivo antes.', 'Delete this saying? A copy of the file is kept first.'))) return true;
      var b = del ? null : dformBody(m);
      if (b && b.err) { F.err = b.err; rerenderDichos('.rc-dform .fam-msg.err'); return true; }
      F.busy = true; F.err = null; rerenderDichos();
      var req = del ? api('DELETE', BASE + '/dichos/' + encodeURIComponent(F.id))
        : F.id ? api('PUT', BASE + '/dichos/' + encodeURIComponent(F.id), b.body) : api('POST', BASE + '/dichos', b.body);
      req.then(function () { dformDone(del ? T('Borrado.', 'Deleted.') : T('Guardado.', 'Saved.')); }, function (e) {
        F.busy = false; F.err = T('No se pudo guardar: ', 'It could not be saved: ') + (e && e.message || '');
        rerenderDichos('.rc-dform .fam-msg.err');
      });
      return true;
    }
    return false;
  }
  /** "Editar" on a dicho's card: its moment's sheet with the form, the clip at its start. */
  function editDicho(did) {
    var d = S.dById[did], m = d && S.byId[d.memory];
    if (!d || !m || !isAdmin()) return;
    stopDichos();
    if (S.open !== m.id) {
      S.back = null; S.fromPage = true;
      S.startAt = { id: m.id, t: d.t0, done: true };
      history.pushState({ rc: 1 }, '', location.pathname + location.search + '#' + m.id);
      show(m.id);
      var v = sheet.querySelector('.rc-player video');
      if (v) { var go = function () { try { v.currentTime = d.t0; } catch (e) {} }; if (v.readyState >= 1) go(); else v.addEventListener('loadedmetadata', go, { once: true }); }
    }
    startDform(m, d);
    rerenderDichos('#rc-df-title');
  }

  // ---------------------------------------------------------------
  // "Voces": the family's voices as audio. Every dicho is someone's voice (a `voz` is just that:
  // a greeting, a story, not a saying; it is in Voces and on a person's page, never in "Dichos y
  // brindis"). A card a person (?voces=1); "Su voz" on a person's page; "Escuchar" on a dicho's
  // card. One player for the whole page: a bar at the bottom with a plain <audio> (it goes on
  // with the screen locked; the lock screen's controls through the Media Session API). An entry
  // without its own audio file (voces/<id>.m4a, tools/build-recuerdos-voces.js) plays its
  // moment's clip from t0 to t1 in a hidden <video> instead (no lock-screen playing then).
  // js/recuerdos-voces-engine.js orders and groups them.
  // ---------------------------------------------------------------
  /** The entries the Voces view is made of: without those of moments set apart (unless turned on). */
  function vocesShown() { return S.dichos.filter(function (d) { return !E.isApart(d, S.on); }); }
  function playable(d) { return !!(d && (localUrl(d.audio) || localUrl(d.clip))); }
  function vocesEntry() {
    if (!V) return '';
    var n = V.voices(vocesShown().filter(playable), S.persons).length;
    if (!n) return '';
    return '<p class="rc-add"><a class="rc-plain rc-vlink" href="recuerdos.html?voces=1" data-act="voces">' + A.icon.voice +
      '<span>' + esc(T('Voces', 'Voices') + ' (' + n + ')') + '</span></a></p>';
  }
  function goVoces(rev) {
    S.view = 'voces'; S.vrevView = !!rev && isAdmin();
    history.pushState({ rc: 1 }, '', location.pathname + '?voces=1' + (S.vrevView ? '&revisar=1' : ''));
    renderAll(); window.scrollTo(0, 0);
    var h = root.querySelector('h1'); if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
  }
  function nRec(n) { return plural(n, T('grabación', 'recording'), T('grabaciones', 'recordings')); }
  function yearsText(v) { return v.from === null ? '' : v.from === v.to ? String(v.from) : v.from + '–' + v.to; }
  /** An admin's "Por revisar": the entries still to be checked (set apart or not), oldest first. */
  function revList() { return isAdmin() && V ? V.order(S.dichos.filter(function (d) { return d.revisar && playable(d); })) : []; }
  function revPage() {
    var list = revList();
    var h = '<section class="rc-hero rc-vhero">' + A.logo(76) + '<div><p class="rc-small rc-allback"><a class="rc-plain" href="recuerdos.html?voces=1" data-act="voces">' + A.icon.back + '<span>' + esc(T('Voces', 'Voices')) + '</span></a></p>' +
      '<h1>' + esc(T('Por revisar', 'To review')) + '</h1>' +
      '<p>' + esc(T('Voces cargadas sin confirmar quién habla o dónde empiezan y terminan. Escúchalas y corrige mientras suenan: «Confirmar», «Cambiar persona», «Editar» o «Quitar», en cada fila o en la barra de abajo.', 'Voices loaded without confirming who speaks or where they start and end. Listen and correct them as they play: “Confirm”, “Change person”, “Edit” or “Remove”, on each row or in the bar below.')) + '</p>' +
      (list.length ? '<p class="rc-add"><button type="button" class="fam-btn rc-vall" data-act="vplay" data-ctx="rev">' + A.icon.sound + '<span>' + esc(T('Escuchar todas', 'Listen to all') + ' (' + list.length + ')') + '</span></button></p>' : '') +
      '</div></section>';
    if (!list.length) return h + '<p class="fam-empty rc-none">' + esc(T('Nada por revisar.', 'Nothing to review.')) + '</p>';
    return h + '<ul class="rc-vrows rc-vrevlist">' + list.map(function (d) { return vRow(d, 'rev', ''); }).join('') + '</ul>';
  }
  function vocesPage() {
    if (S.vrevView && isAdmin()) return revPage();
    var list = vocesShown().filter(playable), voices = V.voices(list, S.persons);
    var nrev = revList().length;
    var h = '<section class="rc-hero rc-vhero">' + A.logo(76) + '<div><p class="rc-small rc-allback"><a class="rc-plain" href="recuerdos.html" data-act="everyone">' + A.icon.back + '<span>' + esc(T('Recuerdos', 'Memories')) + '</span></a></p>' +
      '<h1>' + esc(T('Voces', 'Voices')) + '</h1>' +
      '<p>' + esc(T('Las voces de la familia: saludos, brindis, cuentos y canciones. Se oyen en la barra de abajo, también con la pantalla apagada.', 'The family\'s voices: greetings, toasts, stories and songs. They play in the bar below, even with the screen off.')) + '</p>' +
      (list.length ? '<p class="rc-add"><button type="button" class="fam-btn rc-vall" data-act="vplay" data-ctx="all">' + A.icon.sound + '<span>' + esc(T('Escuchar todo', 'Listen to all')) + ' (' + list.length + ')</span></button></p>' : '') +
      (nrev ? '<p class="rc-add"><a class="rc-plain rc-vrevlink" href="recuerdos.html?voces=1&amp;revisar=1" data-act="vrevview">' + A.icon.check + '<span>' + esc(T('Por revisar', 'To review') + ' (' + nrev + ')') + '</span></a></p>' : '') +
      '</div></section>';
    var apart = S.dichos.some(function (d) { return d.aparte; }) ? apartHtml() : '';
    if (!voices.length) return h + apart + '<p class="fam-empty rc-none">' + esc(T('Todavía no hay voces.', 'No voices yet.')) + '</p>';
    return h + apart + '<ul class="rc-voces">' + voices.map(function (v) {
      var p = isPersonKey(v.key) ? S.persons[v.key] : null;
      var name = p ? '<a class="rc-vname rc-plain" href="' + esc(personHref(v.key)) + '" data-persona="' + esc(v.key) + '">' + esc(v.name) + '</a>' : '<span class="rc-vname">' + esc(v.name) + '</span>';
      var yrs = yearsText(v);
      return '<li><article class="rc-voz" data-key="' + esc(v.key) + '"><span class="rc-vava" aria-hidden="true">' + esc(initials(p && p.full && !p.named ? p.full : v.name)) + '</span>' +
        '<div class="rc-vtxt"><h2 class="rc-vh">' + name + '</h2><p class="rc-vnum">' + esc(nRec(v.n) + (yrs ? ' · ' + yrs : '')) + '</p>' +
        '<button type="button" class="fam-btn small rc-vbtn" data-act="vplay" data-ctx="p" data-key="' + esc(v.key) + '" aria-pressed="false" aria-label="' + esc((v.n > 1 ? T('Escuchar todas', 'Listen to all') : T('Escuchar', 'Listen')) + ': ' + v.name) + '">' +
        A.icon.play + '<span>' + esc(v.n > 1 ? T('Escuchar todas', 'Listen to all') : T('Escuchar', 'Listen')) + '</span></button></div></article></li>';
    }).join('') + '</ul>';
  }
  /** "Su voz" on a person's page: their entries, oldest first (all of them, set apart or not, as the rest of the page). */
  function personVoz() {
    if (!V) return '';
    var key = S.f.person, list = V.ofPerson(S.dichos.filter(playable), key);
    if (!list.length) return '';
    return '<section class="rc-pvoz" aria-labelledby="rc-pvh"><h2 class="rc-dsh" id="rc-pvh">' + A.icon.voice + '<span>' + esc(T('Su voz', 'Their voice')) + '</span><small>' + list.length + '</small></h2>' +
      '<ul class="rc-vrows">' + list.map(function (d) { return vRow(d, 'p', key); }).join('') + '</ul></section>';
  }
  /**
   * An entry as a row: play, the title (with "(¿?)" when the person of the page, or for "Por
   * revisar" anyone, is not sure), the date and length, "Ver el video"; for an admin the "Por
   * revisar" badge and the review's actions. ctx/key: the queue its play button starts.
   */
  function vRow(d, ctx, key) {
    var unsure;
    if (ctx === 'p') { var me = (d.who || []).filter(function (p) { return E.whoKey(p) === key; })[0]; unsure = !!(me && E.personOf(me).unsure); }
    else unsure = (d.who || []).some(function (p) { return E.personOf(p).unsure; });
    var title = d.title + (unsure ? ' (¿?)' : '');
    var q = ' data-ctx="' + ctx + '" data-key="' + esc(key || '') + '" data-did="' + esc(d.id) + '"';
    var meta = [ctx === 'rev' ? whoNames(d, true) : '', dateText(d.date), V.length(V.seconds(d))].filter(Boolean).join(' · ');
    return '<li class="rc-vrow" data-did="' + esc(d.id) + '">' +
      '<button type="button" class="rc-vrplay" data-act="vplay"' + q + ' aria-pressed="false" aria-label="' + esc(T('Escuchar', 'Listen') + ': ' + title) + '">' + A.icon.play + '</button>' +
      '<span class="rc-vrtxt"><span class="rc-vrtitle">' + esc(d.title) + (unsure ? ' <small class="rc-unsure" title="' + esc(T('por confirmar', 'not confirmed')) + '">(¿?)</small>' : '') +
      (isAdmin() && d.revisar ? ' ' + revBadge() : '') + '</span>' +
      '<span class="rc-vrmeta">' + esc(meta) + '</span></span>' +
      (S.byId[d.memory] && localUrl(d.clip) ? '<button type="button" class="rc-plain rc-vrvideo" data-act="dicho" data-id="' + esc(d.memory) + '" data-t="' + d.t0 + '">' + A.icon.video + '<span>' + esc(T('Ver el video', 'Watch the video')) + '</span></button>' : '') +
      (isAdmin() ? '<span class="rc-vracts">' + vAdminBtns(d, q, 'rc-plain rc-vrop') + '</span>' : '') +
      '</li>';
  }
  function revBadge() { return '<span class="rc-vrev">' + esc(T('Por revisar', 'To review')) + '</span>'; }
  /** An admin's actions on an entry (a row's, or the bar's): q carries the queue a row starts. */
  function vAdminBtns(d, q, cls) {
    var needs = d.revisar || (d.who || []).some(function (p) { return E.personOf(p).unsure; });
    var b = function (op, icon, es, en) {
      return '<button type="button" class="' + cls + '" data-act="vadm" data-op="' + op + '"' + q + ' aria-label="' + esc(T(es, en) + ': ' + d.title) + '">' + icon + '<span>' + esc(T(es, en)) + '</span></button>';
    };
    return (needs ? b('confirm', A.icon.check, 'Confirmar', 'Confirm') : '') +
      b('person', A.icon.people, 'Cambiar persona', 'Change person') +
      b('edit', A.icon.edit, 'Editar', 'Edit') +
      b('remove', A.icon.close, 'No es voz / Quitar', 'Not a voice / Remove');
  }
  /** The ids a "vplay" button plays, and where to start. */
  function vQueueOf(el) {
    var ctx = el.getAttribute('data-ctx'), did = el.getAttribute('data-did') || '', ids, label;
    if (ctx === 'dichos') { ids = dichosFiltered().filter(playable).map(function (d) { return d.id; }); label = T('Dichos y brindis', 'Toasts and sayings'); }
    else if (ctx === 'p') {
      var key = el.getAttribute('data-key') || '';
      // a person's page shows everything; the Voces view follows the switch
      var base = S.view === 'voces' ? vocesShown() : S.dichos;
      ids = V.ofPerson(base.filter(playable), key).map(function (d) { return d.id; });
      var pv = V.voices(base.filter(playable), S.persons).filter(function (x) { return x.key === key; })[0];
      label = pv ? pv.name : T('Voces', 'Voices');
    } else if (ctx === 'rev') { ids = revList().map(function (d) { return d.id; }); label = T('Por revisar', 'To review'); }
    else { ids = V.order(vocesShown().filter(playable)).map(function (d) { return d.id; }); label = T('Voces de la familia', 'The family\'s voices'); }
    if (did && ids.indexOf(did) < 0) ids = [did];
    return { ids: ids, i: did ? Math.max(0, ids.indexOf(did)) : 0, label: label };
  }

  var VP = null;      // the voice player: { ids, i, label, playing, mode: 'audio' | 'clip', d }
  var vbar = null;    // its bar (in <body>, so the page's redraws keep it)
  var vHeard = null;  // the entries already counted in Actividad this session
  function vEl(sel) { return vbar && vbar.querySelector(sel); }
  function vAudio() { return vEl('audio'); }
  function vVideo() { return vEl('video'); }
  function vbarEl() {
    if (vbar) return vbar;
    vbar = document.createElement('section');
    vbar.className = 'rc-vbar';
    vbar.id = 'rc-vbar';
    vbar.hidden = true;
    vbar.setAttribute('aria-label', T('Voces: reproductor', 'Voices: player'));
    vbar.innerHTML = '<div class="rc-vbin">' +
      '<div class="rc-vinfo"><p class="rc-vtitle" id="rc-vtitle"></p><p class="rc-vmeta" id="rc-vmeta"></p></div>' +
      '<div class="rc-vctl">' +
      '<button type="button" class="rc-vb" data-vact="prev">' + A.icon.skipprev + '</button>' +
      '<button type="button" class="rc-vb big" data-vact="toggle">' + A.icon.play + '</button>' +
      '<button type="button" class="rc-vb" data-vact="next">' + A.icon.skipnext + '</button></div>' +
      '<button type="button" class="rc-vb rc-vx" data-vact="close">' + A.icon.close + '</button>' +
      '<div class="rc-vprog"><span class="rc-vtime" id="rc-vcur">0:00</span>' +
      '<input type="range" id="rc-vseek" min="0" max="1000" step="1" value="0">' +
      '<span class="rc-vtime" id="rc-vlen">0:00</span></div>' +
      '<p class="rc-vnum" id="rc-vnum" role="status"></p></div>' +
      '<div class="rc-vadm" id="rc-vadm" hidden></div>' +
      '<audio preload="metadata"></audio>' +
      '<video class="rc-vclip" playsinline preload="metadata" hidden aria-hidden="true" tabindex="-1"></video>';
    document.body.appendChild(vbar);
    vbar.addEventListener('click', function (ev) {
      var adm = ev.target.closest ? ev.target.closest('[data-act="vadm"]') : null;
      if (adm) { vAdminClick(adm); return; }
      var b = ev.target.closest ? ev.target.closest('[data-vact]') : null;
      if (!b) return;
      var a = b.getAttribute('data-vact');
      if (a === 'toggle') vToggle(); else if (a === 'prev') vStep(-1); else if (a === 'next') vStep(1); else if (a === 'close') vClose();
    });
    vbar.addEventListener('input', function (ev) { if (ev.target && ev.target.closest('#rc-vadm')) vAdminInput(ev.target); });
    vbar.addEventListener('change', function (ev) { if (ev.target && ev.target.closest('#rc-vadm')) vAdminInput(ev.target); });
    window.addEventListener('resize', vPad);
    var seek = vEl('#rc-vseek');
    seek.addEventListener('input', function () {
      var m = vMedia(), d = VP && VP.d;
      if (!m || !d) return;
      var f = Number(seek.value) / 1000, len = vLen();
      if (!(len > 0)) return;
      try { m.currentTime = (VP.mode === 'clip' ? d.t0 : 0) + f * len; } catch (e) {}
    });
    [vAudio(), vVideo()].forEach(function (m) {
      m.addEventListener('timeupdate', vTime);
      m.addEventListener('loadedmetadata', vTime);
      m.addEventListener('playing', vPlaying);
      m.addEventListener('play', function () { if (VP && vMedia() === m) { VP.playing = true; vPaint(); } });
      m.addEventListener('pause', function () {
        if (!VP || vMedia() !== m || VP.switching) return;
        // the clip's stretch at its end (the browser may stop there by itself): the next one
        if (VP.mode === 'clip' && VP.playing && m.currentTime >= VP.d.t1 - 0.3) { vNext(); return; }
        VP.playing = false; vPaint();
      });
      m.addEventListener('ended', function () { if (VP && vMedia() === m) vNext(); });
      m.addEventListener('error', function () { if (VP && vMedia() === m && m.getAttribute('src')) vFail(); });
    });
    return vbar;
  }
  function vMedia() { return VP ? (VP.mode === 'audio' ? vAudio() : vVideo()) : null; }
  function vLen() {
    var d = VP && VP.d, a = vAudio();
    if (!d) return 0;
    if (VP.mode === 'audio') return a && isFinite(a.duration) && a.duration > 0 ? a.duration : d.t1 - d.t0;
    return d.t1 - d.t0;
  }
  function vPos() {
    var m = vMedia(), d = VP && VP.d;
    if (!m || !d) return 0;
    return Math.max(0, (m.currentTime || 0) - (VP.mode === 'clip' ? d.t0 : 0));
  }
  function vTime() {
    if (!VP) return;
    var m = vMedia(), d = VP.d;
    // the clip's stretch ends at t1 (a phone may not stop there by itself)
    if (VP.mode === 'clip' && m && VP.playing && m.currentTime >= d.t1 - 0.05) { vNext(); return; }
    var len = vLen(), pos = Math.min(vPos(), len);
    var seek = vEl('#rc-vseek');
    if (seek && document.activeElement !== seek) seek.value = String(len > 0 ? Math.round(pos / len * 1000) : 0);
    if (seek) seek.setAttribute('aria-valuetext', E.clock(pos) + ' ' + T('de', 'of') + ' ' + E.clock(len));
    vEl('#rc-vcur').textContent = E.clock(pos);
    vEl('#rc-vlen').textContent = E.clock(len);
    if (VP.mode === 'audio' && navigator.mediaSession && navigator.mediaSession.setPositionState && len > 0) {
      try { navigator.mediaSession.setPositionState({ duration: len, position: pos, playbackRate: 1 }); } catch (e) {}
    }
  }
  function whoNames(d, marks) { return (d.who || []).map(function (p) { var o = E.personOf(p); return o.name + (marks && o.unsure ? ' (¿?)' : ''); }).filter(function (x) { return x && x !== ' (¿?)'; }).join(', '); }
  /** Play ids from i, in the bar ("Escuchar" is a tap: sound is allowed). */
  function vPlay(ids, i, label) {
    if (!V || !ids.length) return;
    if (P) hidePlayer(true);
    stopDichos();
    vbarEl();
    VP = { ids: ids, i: i, label: label, playing: false, mode: 'audio', d: null };
    vbar.hidden = false;
    vbar.setAttribute('aria-label', T('Voces: reproductor', 'Voices: player'));
    document.documentElement.classList.add('rc-vopen');
    vLoad();
    vSession();
  }
  function vLoad() {
    var d = S.dById[VP.ids[VP.i]];
    var a = vAudio(), v = vVideo();
    VP.switching = true;
    [a, v].forEach(function (m) { try { m.pause(); } catch (e) {} });
    VP.switching = false;
    VP.d = d;
    if (!d || !playable(d)) { vFail(); return; }
    VP.mode = localUrl(d.audio) ? 'audio' : 'clip';
    if (VP.mode === 'audio') {
      try { v.removeAttribute('src'); v.load(); } catch (e) {}
      a.src = d.audio;
    } else {
      try { a.removeAttribute('src'); a.load(); } catch (e) {}
      v.src = d.clip + '#t=' + d.t0;   // the end is ours to stop at (vTime)
      var go = function () { try { if (Math.abs(v.currentTime - d.t0) > 0.3) v.currentTime = d.t0; } catch (e) {} };
      if (v.readyState >= 1) go(); else v.addEventListener('loadedmetadata', go, { once: true });
    }
    VP.playing = true;
    var m = vMedia();
    try { var pr = m.play(); if (pr && pr.catch) pr.catch(function () { if (VP && vMedia() === m && m.paused) { VP.playing = false; vPaint(); } }); } catch (e) {}
    vPaint();
    vMeta();
    vTime();
    if (S.vrev && S.vrev.did !== d.id) S.vrev = null;
    vAdminPaint();
  }
  /** An entry that does not play: the next one (at the end, the bar stays on the last). */
  function vFail() {
    if (!VP) return;
    if (VP.i < VP.ids.length - 1) { VP.i++; vLoad(); return; }
    VP.playing = false; vPaint();
  }
  function vNext() {
    if (!VP) return;
    if (VP.i < VP.ids.length - 1) { VP.i++; vLoad(); return; }
    // the end: stopped on the last one, back at its start
    var m = vMedia();
    VP.switching = true;
    try { m.pause(); m.currentTime = VP.mode === 'clip' ? VP.d.t0 : 0; } catch (e) {}
    VP.switching = false;
    VP.playing = false; vPaint(); vTime();
  }
  function vStep(dir) {
    if (!VP) return;
    // "previous" a few seconds in: this one from its start
    if (dir < 0 && vPos() > 3) { try { vMedia().currentTime = VP.mode === 'clip' ? VP.d.t0 : 0; } catch (e) {} return; }
    var j = VP.i + dir;
    if (j < 0 || j >= VP.ids.length) return;
    VP.i = j; vLoad();
  }
  function vToggle() {
    var m = vMedia();
    if (!m) return;
    if (m.paused) {
      if (VP.mode === 'clip' && m.currentTime >= VP.d.t1 - 0.25) { try { m.currentTime = VP.d.t0; } catch (e) {} }
      try { var pr = m.play(); if (pr && pr.catch) pr.catch(function () {}); } catch (e) {}
    } else { try { m.pause(); } catch (e) {} }
  }
  function vPause() { var m = vMedia(); if (m && !m.paused) { try { m.pause(); } catch (e) {} } }
  function vClose() {
    if (!VP) return;
    VP.switching = true;
    [vAudio(), vVideo()].forEach(function (m) { try { m.pause(); m.removeAttribute('src'); m.load(); } catch (e) {} });
    VP = null;
    S.vrev = null;
    vbar.hidden = true;
    document.documentElement.classList.remove('rc-vopen');
    vPad();
    if (navigator.mediaSession) { try { navigator.mediaSession.metadata = null; navigator.mediaSession.playbackState = 'none'; } catch (e) {} }
    vMark();
  }
  /** Actividad: an entry heard counts as its moment played, once a session. */
  function vPlaying() {
    var d = VP && VP.d;
    if (!d) return;
    if (!vHeard) { try { vHeard = JSON.parse(sstore().getItem('zs_recuerdos_voces') || '[]'); } catch (e) { vHeard = []; } if (!Array.isArray(vHeard)) vHeard = []; }
    if (vHeard.indexOf(d.id) >= 0) return;
    vHeard.push(d.id);
    try { sstore().setItem('zs_recuerdos_voces', JSON.stringify(vHeard.slice(-500))); } catch (e) {}
    seen('play', d.memory);
  }
  function vPaint() {
    if (!VP || !vbar) return;
    var d = VP.d;
    vEl('#rc-vtitle').textContent = d ? d.title : '';
    vEl('#rc-vmeta').textContent = d ? [whoNames(d), dateText(d.date)].filter(Boolean).join(' · ') : '';
    vEl('#rc-vnum').textContent = VP.ids.length > 1 ? T((VP.i + 1) + ' de ' + VP.ids.length, (VP.i + 1) + ' of ' + VP.ids.length) + ' · ' + VP.label : VP.label;
    var t = vEl('[data-vact="toggle"]');
    t.innerHTML = VP.playing ? A.icon.pause : A.icon.play;
    var lab = VP.playing ? T('Pausa', 'Pause') : T('Reproducir', 'Play');
    t.setAttribute('aria-label', lab); t.title = lab;
    [['prev', T('Anterior', 'Previous'), VP.i === 0 && VP.ids.length < 2], ['next', T('Siguiente', 'Next'), VP.i >= VP.ids.length - 1], ['close', T('Cerrar', 'Close'), false]].forEach(function (x) {
      var b = vEl('[data-vact="' + x[0] + '"]');
      b.setAttribute('aria-label', x[1]); b.title = x[1]; b.disabled = !!x[2];
    });
    vEl('#rc-vseek').setAttribute('aria-label', T('Avance', 'Progress'));
    if (navigator.mediaSession) { try { navigator.mediaSession.playbackState = VP.playing ? 'playing' : 'paused'; } catch (e) {} }
    vMark();
  }
  /** The buttons of the entry (or person) playing now say so. */
  function vMark() {
    var bs = root.querySelectorAll('[data-act="vplay"]');
    var did = VP && VP.playing && VP.d ? VP.d.id : null;
    for (var i = 0; i < bs.length; i++) {
      var b = bs[i], on = !!did && b.getAttribute('data-did') === did;
      if (b.getAttribute('aria-pressed') !== null) b.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
  }
  function vMeta() {
    var d = VP && VP.d, ms = navigator.mediaSession;
    if (!d || !ms || typeof window.MediaMetadata !== 'function') return;
    var o = { title: d.title, artist: whoNames(d), album: T('Recuerdos', 'Memories') };
    if (localUrl(d.cover)) o.artwork = [{ src: new URL(d.cover, location.href).href, type: 'image/jpeg' }];
    try { ms.metadata = new window.MediaMetadata(o); } catch (e) {}
  }
  function vSession() {
    var ms = navigator.mediaSession;
    if (!ms || vSession.done) return;
    vSession.done = true;
    var set = function (a, f) { try { ms.setActionHandler(a, f); } catch (e) {} };
    set('play', function () { var m = vMedia(); if (m && m.paused) vToggle(); });
    set('pause', function () { vPause(); });
    set('previoustrack', function () { vStep(-1); });
    set('nexttrack', function () { vStep(1); });
    set('seekto', function (e) { var m = vMedia(); if (m && VP && e && typeof e.seekTime === 'number') { try { m.currentTime = (VP.mode === 'clip' ? VP.d.t0 : 0) + e.seekTime; } catch (x) {} } });
  }
  // ---- an admin's review while listening: "Confirmar", "Cambiar persona", "Editar", "Quitar" ----
  // Through the dichos' own admin routes (PUT / DELETE dichos/<id>: checked, a history copy
  // first). The panel is in the bar, on the entry playing; a row's button plays its entry first.
  // S.vrev: { did, mode: 'person' | 'edit' | 'remove' | null, q, results, searching, noTree,
  //           picked: [{ key?, name }], draft: { title, kind, t0, t1 }, busy, err, msg }
  /** The entry as PUT dichos/<id> wants it, with o's changes. */
  function vBody(d, o) {
    var who = (d.who || []).map(function (p) {
      var x = E.personOf(p), ref = x.key ? refOf(x.key) : null;
      if (ref) { var r = Object.assign({ name: x.name }, ref); if (x.unsure) r.unsure = true; return r; }
      return x.name + (x.unsure ? ' (revisar)' : '');
    });
    var b = { seg: d.memory.slice(2), t0: d.t0, t1: d.t1, kind: d.kind, title: d.title, text: d.text || '', who: who, note: d.note || '', song: d.song && d.song.id || null, revisar: !!d.revisar };
    Object.keys(o || {}).forEach(function (k) { b[k] = o[k]; });
    return b;
  }
  function vAdminClick(el) {
    if (!isAdmin() || !V) return;
    var op = el.getAttribute('data-op'), did = el.getAttribute('data-did') || (VP && VP.d && VP.d.id), d = S.dById[did];
    if (!d) return;
    var X = S.vrev && S.vrev.did === did ? S.vrev : null;
    if (op === 'confirm') {
      // who is who, and the stretch: as they are now
      var who = vBody(d).who.map(function (p) { if (typeof p === 'string') return p.replace(/ \(revisar\)$/, ''); var o = Object.assign({}, p); delete o.unsure; return o; });
      vSave(d, vBody(d, { who: who, revisar: false }), T('Confirmado.', 'Confirmed.'));
      return;
    }
    if (op === 'person' || op === 'edit' || op === 'remove') {
      // from a row: play that one first (the panel is in the bar, on the entry playing)
      if (!VP || !VP.d || VP.d.id !== did) { var vq = vQueueOf(el); vPlay(vq.ids, vq.i, vq.label); }
      S.vrev = { did: did, mode: op, q: '', results: null, picked: (d.who || []).map(function (p) { var x = E.personOf(p); return x.key ? { key: x.key, name: x.name } : { name: x.name }; }),
        draft: { title: d.title, kind: d.kind, t0: d.t0, t1: d.t1 } };
      vAdminPaint(op === 'person' ? '#rc-vrq' : op === 'edit' ? '#rc-vrtitle' : '[data-op="remove2"]');
      return;
    }
    if (!X) return;
    if (op === 'cancel') { S.vrev = null; vAdminPaint('[data-op="' + 'person' + '"]'); return; }
    if (op === 'unpick') { X.picked.splice(+el.getAttribute('data-i'), 1); vAdminPaint('#rc-vrq'); return; }
    if (op === 'pick') {
      var r = (X.results || []).filter(function (x) { return x.key === el.getAttribute('data-key'); })[0];
      if (r && !X.picked.some(function (p) { return p.key === r.key; })) X.picked.push({ key: r.key, name: r.name });
      X.q = ''; X.results = null; vAdminPaint('#rc-vrq'); return;
    }
    if (op === 'savepeople') {
      if (!X.picked.length) { X.err = T('Elige al menos una persona.', 'Pick at least one person.'); vAdminPaint(); return; }
      // the people picked are sure (an admin chose them)
      var nw = X.picked.map(function (p) { var ref = p.key ? refOf(p.key) : null; return ref ? Object.assign({ name: p.name }, ref) : p.name; });
      vSave(d, vBody(d, { who: nw }), T('Guardado.', 'Saved.'));
      return;
    }
    if (op === 'nudge') {
      var f = el.getAttribute('data-f'), by = +el.getAttribute('data-by');
      var D = X.draft, v = Math.round((D[f] + by) * 10) / 10;
      if (f === 't0') v = Math.max(0, Math.min(v, D.t1 - 0.5));
      else v = Math.max(v, D.t0 + 0.5);
      D[f] = v; vAdminPaint('[data-op="nudge"][data-f="' + f + '"][data-by="' + by + '"]'); return;
    }
    if (op === 'saveedit') {
      var tt = vbar.querySelector('#rc-vrtitle'), kk = vbar.querySelector('#rc-vrkind');
      if (tt) X.draft.title = tt.value; if (kk) X.draft.kind = kk.value;
      if (!String(X.draft.title).trim()) { X.err = T('Falta el título.', 'The title is missing.'); vAdminPaint('#rc-vrtitle'); return; }
      vSave(d, vBody(d, { title: X.draft.title, kind: X.draft.kind, t0: X.draft.t0, t1: X.draft.t1 }), T('Guardado.', 'Saved.'));
      return;
    }
    if (op === 'remove2') { vSave(d, null, T('Quitado. Queda una copia del archivo anterior.', 'Removed. A copy of the file before is kept.')); return; }
  }
  /** Write one entry (b null: delete it), then the list again; the bar goes on with what it now is. */
  function vSave(d, b, done) {
    var X = S.vrev && S.vrev.did === d.id ? S.vrev : (S.vrev = { did: d.id, mode: null });
    if (X.busy) return;
    X.busy = true; X.err = null; vAdminPaint();
    var before = d;
    api(b ? 'PUT' : 'DELETE', BASE + '/dichos/' + encodeURIComponent(d.id), b || undefined).then(function () {
      return api('GET', BASE).then(function (r) {
        take(r);
        S.vrev = { did: d.id, mode: null, msg: done };
        if (VP) {
          if (!b) {
            // gone: out of the queue; the next one plays if it was this one
            var at = VP.ids.indexOf(d.id), wasCur = VP.d && VP.d.id === d.id;
            if (at >= 0) VP.ids.splice(at, 1);
            if (at >= 0 && at < VP.i) VP.i--;
            if (!VP.ids.length) { vClose(); }
            else if (wasCur) { VP.i = Math.min(VP.i, VP.ids.length - 1); S.vrev = { did: VP.ids[VP.i], mode: null, msg: done }; vLoad(); }
          } else if (VP.d && VP.d.id === d.id) {
            var now = S.dById[d.id];
            // a new stretch (its audio now stale) or another source: from its start again
            if (now && (now.t0 !== before.t0 || now.t1 !== before.t1 || (now.audio || '') !== (before.audio || ''))) vLoad();
            else { VP.d = now || VP.d; vPaint(); vMeta(); }
          }
        }
        renderAll();
        vAdminPaint();
      });
    }).then(null, function (e) {
      X.busy = false; X.err = T('No se pudo guardar: ', 'It could not be saved: ') + (e && e.message || ''); vAdminPaint();
    });
  }
  var vrqTimer = null;
  function vAdminInput(t) {
    var X = S.vrev;
    if (!X) return;
    if (t.id === 'rc-vrq') {
      X.q = t.value;
      clearTimeout(vrqTimer);
      vrqTimer = setTimeout(function () { find(X, function () { var b = vbar && vbar.querySelector('#rc-vrres'); if (b) b.innerHTML = vResults(X); }); }, 200);
    }
    if (t.id === 'rc-vrtitle') X.draft.title = t.value;
    if (t.id === 'rc-vrkind') X.draft.kind = t.value;
  }
  function vResults(X) {
    if (X.searching) return '<p class="rc-vnote">' + esc(T('Buscando…', 'Searching…')) + '</p>';
    if (!X.results) return '';
    if (!X.results.length) return '<p class="rc-vnote">' + esc(T('Nadie con ese nombre.', 'Nobody with that name.')) + '</p>';
    return pickList(X.results, 'vadm').replace(/data-act="vadm"/g, 'data-act="vadm" data-op="pick" data-did="' + esc(X.did) + '"');
  }
  /** The bar's admin part: the actions on the entry playing, and the open panel. */
  function vAdminPaint(focusSel) {
    var box = vbar && vbar.querySelector('#rc-vadm');
    if (!box) return;
    var d = VP && VP.d;
    if (!isAdmin() || !d) { box.innerHTML = ''; box.hidden = true; vPad(); return; }
    box.hidden = false;
    var X = S.vrev && S.vrev.did === d.id ? S.vrev : null, q = ' data-did="' + esc(d.id) + '"';
    var h = '<div class="rc-vaacts">' + (d.revisar ? revBadge() : '') + vAdminBtns(d, q, 'rc-vop') + '</div>';
    if (d.audioStale || (X && X.mode === 'edit')) h += '<p class="rc-vnote">' + esc(T('Si cambias el inicio o el fin, el audio cortado queda viejo: se oye el video hasta que se vuelva a cortar.', 'If you change the start or the end, the cut audio is out of date: the video plays until it is cut again.')) + (d.audioStale ? ' <b>' + esc(T('Este audio está por recortar.', 'This audio is waiting to be cut again.')) + '</b>' : '') + '</p>';
    if (X && X.mode === 'person') {
      h += '<div class="rc-vpanel" role="group" aria-label="' + esc(T('Cambiar persona', 'Change person')) + '"><p class="rc-vptitle">' + esc(T('¿Quién habla?', 'Who speaks?')) + '</p>' +
        '<ul class="rc-vpicked">' + X.picked.map(function (p, i) {
          return '<li><span>' + esc(p.name) + (p.key ? '' : ' <small>' + esc(T('(sin vincular)', '(not linked)')) + '</small>') + '</span><button type="button" class="rc-vx2" data-act="vadm" data-op="unpick" data-i="' + i + '"' + q + ' aria-label="' + esc(T('Quitar a ', 'Remove ') + p.name) + '">' + A.icon.close + '</button></li>';
        }).join('') + '</ul>' +
        '<label class="rc-vlbl" for="rc-vrq">' + esc(T('Buscar en el árbol y la familia', 'Search the tree and the family')) + '</label>' +
        '<input id="rc-vrq" class="fam-input" type="search" autocomplete="off" value="' + esc(X.q || '') + '">' +
        '<div id="rc-vrres" class="rc-vres">' + vResults(X) + '</div>' +
        '<div class="rc-vprow"><button type="button" class="fam-btn small" data-act="vadm" data-op="savepeople"' + q + (X.busy ? ' disabled' : '') + '>' + esc(X.busy ? T('Guardando…', 'Saving…') : T('Guardar', 'Save')) + '</button>' +
        '<button type="button" class="fam-btn small ghost" data-act="vadm" data-op="cancel"' + q + '>' + esc(T('Cancelar', 'Cancel')) + '</button></div></div>';
    } else if (X && X.mode === 'edit') {
      var D = X.draft;
      var nud = function (f, by) { return '<button type="button" class="rc-vnud" data-act="vadm" data-op="nudge" data-f="' + f + '" data-by="' + by + '"' + q + ' aria-label="' + esc((f === 't0' ? T('Inicio', 'Start') : T('Fin', 'End')) + ' ' + (by > 0 ? '+' : '−') + '1 s') + '">' + (by > 0 ? '+1 s' : '−1 s') + '</button>'; };
      h += '<div class="rc-vpanel" role="group" aria-label="' + esc(T('Editar', 'Edit')) + '">' +
        '<label class="rc-vlbl" for="rc-vrtitle">' + esc(T('Título', 'Title')) + '</label><input id="rc-vrtitle" class="fam-input" maxlength="80" value="' + esc(D.title) + '">' +
        '<label class="rc-vlbl" for="rc-vrkind">' + esc(T('Clase', 'Kind')) + '</label><select id="rc-vrkind" class="fam-input">' +
        Object.keys(E.DICHO_KINDS).map(function (k) { return '<option value="' + k + '"' + (D.kind === k ? ' selected' : '') + '>' + esc(kindWord(k)) + '</option>'; }).join('') + '</select>' +
        '<div class="rc-vtimes"><span class="rc-vtl">' + esc(T('Inicio', 'Start')) + ' <b id="rc-vrt0">' + esc(clockTenth(D.t0)) + '</b></span>' + nud('t0', -1) + nud('t0', 1) +
        '<span class="rc-vtl">' + esc(T('Fin', 'End')) + ' <b id="rc-vrt1">' + esc(clockTenth(D.t1)) + '</b></span>' + nud('t1', -1) + nud('t1', 1) + '</div>' +
        '<div class="rc-vprow"><button type="button" class="fam-btn small" data-act="vadm" data-op="saveedit"' + q + (X.busy ? ' disabled' : '') + '>' + esc(X.busy ? T('Guardando…', 'Saving…') : T('Guardar', 'Save')) + '</button>' +
        '<button type="button" class="fam-btn small ghost" data-act="vadm" data-op="cancel"' + q + '>' + esc(T('Cancelar', 'Cancel')) + '</button></div></div>';
    } else if (X && X.mode === 'remove') {
      h += '<div class="rc-vpanel" role="group" aria-label="' + esc(T('Quitar', 'Remove')) + '"><p class="rc-vptitle">' + esc(T('¿Quitar «' + d.title + '»? No es una voz (o no sirve). Se guarda una copia del archivo antes.', 'Remove “' + d.title + '”? It is not a voice (or not useful). A copy of the file is kept first.')) + '</p>' +
        '<div class="rc-vprow"><button type="button" class="fam-btn small danger" data-act="vadm" data-op="remove2"' + q + (X.busy ? ' disabled' : '') + '>' + esc(T('Sí, quitar', 'Yes, remove')) + '</button>' +
        '<button type="button" class="fam-btn small ghost" data-act="vadm" data-op="cancel"' + q + '>' + esc(T('Cancelar', 'Cancel')) + '</button></div></div>';
    }
    if (X && X.err) h += '<p class="rc-vmsg err" role="alert">' + esc(X.err) + '</p>';
    else if (X && X.msg) h += '<p class="rc-vmsg" role="status">' + A.icon.check + '<span>' + esc(X.msg) + '</span></p>';
    box.innerHTML = h;
    vPad();
    if (focusSel) { var f = box.querySelector(focusSel); if (f) f.focus(); }
  }
  /** The page's bottom padding follows the bar's height (it grows with an admin's panel). */
  function vPad() {
    if (!vbar || vbar.hidden) { document.body.style.paddingBottom = ''; return; }
    document.body.style.paddingBottom = (vbar.offsetHeight + 16) + 'px';
  }
  // one sound at a time: a video starting anywhere on the page pauses the voices
  document.addEventListener('play', function (ev) {
    var t = ev.target;
    if (!VP || !t || t === vAudio() || t === vVideo()) return;
    vPause();
  }, true);

  // ---------------------------------------------------------------
  // "Colecciones": the memories by theme (their tags), a card each with a cover, how many and
  // the years (js/recuerdos-colecciones-engine.js builds them; an admin's touches come from
  // colecciones.json). A card opens the timeline filtered by that tag (?tema=), with the
  // collection's own header and "Ver seguido".
  // ---------------------------------------------------------------
  function colls() { return C ? C.collections(shownList(), S.col, { min: 3, lang: lang() === 'en' ? 'en' : 'es' }) : []; }
  function colCount(c) {
    var span = C.yearSpan(c);
    return plural(c.n, T('recuerdo', 'memory'), T('recuerdos', 'memories')) + (span ? ' · ' + span : '');
  }
  function coleccionesEntry() {
    if (!C || !S.list) return '';
    var n = colls().length;
    if (!n) return '';
    return '<p class="rc-add"><a class="rc-plain rc-clink" href="recuerdos.html?colecciones=1" data-act="colecciones">' + A.icon.shelf +
      '<span>' + esc(T('Colecciones', 'Collections') + ' (' + n + ')') + '</span></a></p>';
  }
  // ---------------------------------------------------------------
  // "Las casas" (?casas=1, from "Las casas (N)" at the top): the houses the family lived in, with
  // their story, their photos (the tree's files) and links to what was filmed there. Written by
  // hand in casas.json (vps/family-recuerdos.js normalizeCasas); only for who sees everything.
  // ---------------------------------------------------------------
  function casasEntry() {
    if (!S.casas || !S.casas.length) return '';
    return '<p class="rc-add"><a class="rc-plain rc-hslink" href="recuerdos.html?casas=1" data-act="casas">' + A.icon.house +
      '<span>' + esc(T('Las casas', 'The houses') + ' (' + S.casas.length + ')') + '</span></a></p>';
  }
  function goCasas() {
    S.view = 'casas'; S.f = { q: '', kind: '', person: '', place: '', tag: '', day: '', spot: '' };
    history.pushState({ rc: 1 }, '', location.pathname + '?casas=1');
    renderAll(); window.scrollTo(0, 0);
    var h = root.querySelector('h1'); if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
  }
  function casaPhoto(p) {
    var u = '/api/files/arbol/';
    return '<li><a href="' + u + esc(p.id) + '" target="_blank" rel="noopener"><img src="' + u + esc(p.th || p.id) + '" alt="' + esc(p.t || T('Foto de la casa', 'Photo of the house')) + '" loading="lazy"></a>' +
      (p.t ? '<span>' + esc(p.t) + '</span>' : '') + '</li>';
  }
  function casasPage() {
    var list = S.casas || [];
    var h = '<section class="rc-hero rc-dhero">' + A.logo(76) + '<div><p class="rc-small rc-allback"><a class="rc-plain" href="recuerdos.html" data-act="everyone">' + A.icon.back + '<span>' + esc(T('Recuerdos', 'Memories')) + '</span></a></p>' +
      '<h1>' + esc(T('Las casas', 'The houses')) + '</h1>' +
      '<p>' + esc(T('Las casas donde vivió la familia, con sus historias y sus fotos.', 'The houses the family lived in, with their stories and photos.')) + '</p></div></section><div id="rc-items">';
    if (!list.length) return h + '<p class="fam-empty rc-none">' + esc(T('Todavía no hay casas.', 'No houses yet.')) + '</p></div>';
    return h + list.map(function (c) {
      var sub = [c.place, c.years].filter(Boolean).join(' · ');
      return '<article class="rc-casa" id="casa-' + esc(c.id) + '"><h2>' + esc(c.name) + '</h2>' + (sub ? '<p class="rc-small">' + esc(sub) + '</p>' : '') +
        '<div class="rc-casatxt">' + historiaText(c.text) + '</div>' +
        (c.photos.length ? '<ul class="rc-casapics">' + c.photos.map(casaPhoto).join('') + '</ul>' : '') + '</article>';
    }).join('') + '</div>';
  }
  function goColecciones() {
    S.view = 'colecciones'; S.f = { q: '', kind: '', person: '', place: '', tag: '', day: '', spot: '' };
    history.pushState({ rc: 1 }, '', location.pathname + '?colecciones=1');
    renderAll(); window.scrollTo(0, 0);
    var h = root.querySelector('h1'); if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
  }
  function colCard(c) {
    var m = S.byId[c.cover];
    return '<li><a class="rc-col" href="recuerdos.html?tema=' + esc(encodeURIComponent(c.tag)) + '" data-act="col" data-tema="' + esc(c.tag) + '">' +
      '<span class="rc-colpic">' + (m ? picture(m) : '') + '<span class="rc-colico">' + A.tema(c.icon, 26) + '</span></span>' +
      '<span class="rc-coltxt"><span class="rc-colname">' + esc(c.name) + '</span><span class="rc-colnum">' + colCount(c).split(' · ').map(function (x) { return '<span>' + esc(x) + '</span>'; }).join(' · ') + '</span></span></a></li>';
  }
  function coleccionesPage() {
    var list = colls();
    var h = '<section class="rc-hero rc-dhero rc-chero">' + A.logo(76) + '<div><p class="rc-small rc-allback"><a class="rc-plain" href="recuerdos.html" data-act="everyone">' + A.icon.back + '<span>' + esc(T('Recuerdos', 'Memories')) + '</span></a></p>' +
      '<h1>' + esc(T('Colecciones', 'Collections')) + '</h1>' +
      '<p>' + esc(T('Los recuerdos por tema: los viajes, los veranos, los cumpleaños… Toca uno para verlos en la línea del tiempo o seguidos, uno tras otro.', 'The memories by theme: trips, summers, birthdays… Tap one to see them on the timeline, or one after another.')) + '</p></div></section>';
    var apart = (S.list || []).some(function (m) { return m.aparte && (m.tags || []).length; }) ? apartHtml() : '';
    h += apart + '<div id="rc-items">';
    if (!list.length) h += '<p class="fam-empty rc-none">' + esc(T('Todavía no hay colecciones: aparecen cuando un tema tiene al menos 3 recuerdos.', 'No collections yet: one shows when a theme has at least 3 memories.')) + '</p>';
    else h += '<p class="rc-count" role="status">' + esc(plural(list.length, T('colección', 'collection'), T('colecciones', 'collections'))) + '</p><ul class="rc-cols">' + list.map(colCard).join('') + '</ul>';
    return h + '</div>';
  }
  /** The collection the timeline shows now: a tag filter (not on a person's page) that is one of the cards. */
  function colNow() {
    if (!C || !S.f.tag || personPage() || S.view !== 'list') return null;
    var k = E.fold(S.f.tag);
    return colls().filter(function (c) { return c.key === k; })[0] || null;
  }
  function colHero(c) {
    return '<section class="rc-hero rc-colhero"><span class="rc-colbig" aria-hidden="true">' + A.tema(c.icon, 44) + '</span><div>' +
      '<p class="rc-small rc-allback"><a class="rc-plain" href="recuerdos.html?colecciones=1" data-act="colecciones">' + A.icon.back + '<span>' + esc(T('Colecciones', 'Collections')) + '</span></a></p>' +
      '<h1>' + esc(c.name) + '</h1><p class="rc-small">' + esc(colCount(c)) + '</p>' +
      segHeroBtn() + '</div></section>';
  }

  // ---------------------------------------------------------------
  // "Ver seguido": a set of memories one after another, for watching together on a TV or a
  // phone. A full-window player: a short title card before each clip (its date, title and
  // place; about 3 s, "Saltar" skips it), then the clip, then the next. Play / pause,
  // previous, next, "3 de 22", "Al azar", "Pantalla completa" where the browser has it, close;
  // the keys: space, ← →, Esc. Oldest first. Only tape moments with their clip play (albums
  // and recordings are left out, and how many is said). The address keeps it (&seguido=1, with
  // &anio= for a year and &azar=<seed> shuffled), and where it was left is kept in this tab
  // (sessionStorage), so closing and opening it again goes on from there. The first play comes
  // from the button pressed (no sound before a tap); the screen stays awake while it plays (Wake
  // Lock, when there is one). Each clip counts in Actividad as a moment opened and played.
  // ---------------------------------------------------------------
  var CARD_MS = 3000;
  var P = null;      // the open player: { q: { src, y, spot, seed }, ids, skipped, i, key, phase, playing, pushed, title, back, timer, lock }
  var pl = null;     // its <dialog>
  function sstore() { try { return window.sessionStorage; } catch (e) { return null; } }
  /** The memories a queue is made of: what the timeline shows (or one year of it), or a spot of the map. */
  function segList(q) {
    if (q.src === 'spot') return M && S.spById[q.spot] ? (M.bySpot(mapList())[q.spot] || []) : [];
    var list = filtered();
    return q.src === 'year' ? list.filter(function (m) { return m.date && m.date.y === q.y; }) : list;
  }
  function nPlayable(list) { return C ? list.filter(C.playable).length : 0; }
  function segBtn(label, attrs, cls) {
    return '<button type="button" class="' + (cls || 'fam-btn small rc-segbtn') + '" data-act="seguido"' + (attrs || '') + '>' + A.icon.series + '<span>' + esc(label) + '</span></button>';
  }
  // on a person's page and a collection's header: the timeline as it is filtered now
  function segHeroBtn() { return C && nPlayable(filtered()) ? '<p class="rc-add">' + segBtn(T('Ver seguido', 'Play all')) + '</p>' : ''; }
  // under the filters, for any other filtered timeline
  function segCountBtn(list) {
    if (!C || !active() || personPage() || colNow()) return '';
    var n = nPlayable(list);
    return n ? segBtn(n === 1 ? T('Ver este video', 'Watch this video') : T('Ver estos ' + n + ' seguidos', 'Play these ' + n), '', 'fam-btn small ghost rc-segbtn') : '';
  }
  function segYearBtn(y) {
    if (!C || nPlayable(y.items) < 2) return '';
    return segBtn(T('Ver ' + y.y + ' seguido', 'Play ' + y.y), ' data-src="year" data-y="' + y.y + '"', 'rc-plain rc-yseg');
  }
  function segTitle(q) {
    if (q.src === 'spot') { var sp = S.spById[q.spot]; return sp ? sp.name : T('Un lugar', 'A place'); }
    var bits = [], c = colNow(), p = isPersonKey(S.f.person) ? S.persons[S.f.person] : null;
    if (p) bits.push(p.name);
    if (c) bits.push(c.name); else if (S.f.tag) bits.push(S.f.tag);
    if (S.f.spot && S.spById[S.f.spot]) bits.push(S.spById[S.f.spot].name);
    else if (S.f.place) bits.push(S.f.place);
    var md = E.parseMd(S.f.day);
    if (md) bits.push(T(md.d + ' de ' + MONTHS[md.m - 1], MONTHS_EN[md.m - 1] + ' ' + md.d));
    if (String(S.f.q || '').trim()) bits.push('«' + String(S.f.q).trim() + '»');
    if (q.src === 'year') bits.push(String(q.y));
    return bits.length ? bits.join(' · ') : T('Recuerdos', 'Memories');
  }
  /** The player's part of the address: &seguido=1 (&anio=, &azar=). */
  function segParams() {
    if (!P) return '';
    return 'seguido=1' + (P.q.src === 'year' ? '&anio=' + P.q.y : '') + (P.q.seed ? '&azar=' + P.q.seed : '');
  }
  function withParams(qs, extra) { return extra ? (qs ? qs + '&' + extra : '?' + extra) : qs; }
  /** The player asked for by the address: { on, y, seed, now } (now: &ya=1, the hub's "Ponme recuerdos"). */
  function readSeg() {
    var p = new URLSearchParams(location.search.replace(/^\?/, ''));
    var y = /^(1[89]|20)\d\d$/.test(p.get('anio') || '') ? +p.get('anio') : null, seed = /^\d{1,10}$/.test(p.get('azar') || '') ? +p.get('azar') : null;
    return { on: p.get('seguido') === '1', y: y, seed: C && C.okSeed(seed) ? seed : null, now: p.get('ya') === '1' };
  }
  function cur() { return P && S.byId[P.ids[P.i]]; }

  // ---- open and close ----
  /** Open a queue. gesture: from a button pressed (the first play may have sound; a step in history). */
  function openSeguido(q, gesture, back) {
    if (!C) return false;
    var list = segList(q), qq = C.playQueue(list, q.seed);
    if (!qq.ids.length) return false;
    if (P) hidePlayer(true);
    stopDichos();
    var key = C.queueKey(qq.ids);
    P = { q: q, ids: qq.ids, skipped: qq.skipped, key: key, i: C.resumeAt(sstore(), key, qq.ids.length), phase: 'card', playing: false, pushed: !!gesture, title: segTitle(q), back: back || null, timer: null, lock: null };
    if (gesture) history.pushState({ rc: 1 }, '', location.pathname + queryString() + location.hash);
    var d = playerEl();
    d.innerHTML = playerHtml();
    var v = d.querySelector('.rc-pv');
    v.addEventListener('play', onPlay);
    v.addEventListener('pause', onPause);
    v.addEventListener('ended', onEnded);
    v.addEventListener('error', onError);
    v.addEventListener('timeupdate', onTime);
    if (!d.open) { if (typeof d.showModal === 'function') d.showModal(); else d.setAttribute('open', ''); }
    document.documentElement.classList.add('rc-noscroll');
    if (gesture) {
      // the press lets this <video> play with sound later (a phone remembers it per element)
      P.mute = 2;   // the play and the pause this makes are not the person's
      try { v.src = clipOf(cur()); var pr = v.play(); if (pr && pr.catch) pr.catch(function () {}); v.pause(); } catch (e) {}
      P.playing = true;
    }
    go(P.i);
    var b = d.querySelector('[data-pact="toggle"]'); if (b) b.focus({ preventScroll: true });
    return true;
  }
  function clipOf(m) { return m && m.open ? m.open.clip : ''; }
  /** Close the player (the close button, Esc): Back when its press added a step, else the address loses &seguido. */
  function closeSeguido() {
    if (!P) return;
    if (P.pushed) { history.back(); return; }
    var p = P;
    P = null;
    history.replaceState(history.state, '', location.pathname + queryString() + location.hash);
    P = p;
    hidePlayer();
  }
  function hidePlayer(quiet) {
    if (!P) return;
    var p = P;
    clearTimeout(p.timer);
    P = null;
    lockOff(p);
    if (pl) {
      var v = pl.querySelector('.rc-pv');
      if (v) { try { v.pause(); v.removeAttribute('src'); v.load(); } catch (e) {} }
      if (document.fullscreenElement === pl && document.exitFullscreen) { try { document.exitFullscreen().catch(function () {}); } catch (e) {} }
      if (pl.open) { if (typeof pl.close === 'function') pl.close(); else pl.removeAttribute('open'); }
      pl.innerHTML = '';
    }
    if (!S.open && !S.msheet) document.documentElement.classList.remove('rc-noscroll');
    if (quiet) return;
    var back = p.back && p.back.isConnected ? p.back : root.querySelector('.rc-segbtn');
    if (back) back.focus({ preventScroll: true });
  }
  /** The address asks for the player (a link kept, or Forward): open it, waiting for a tap to play. */
  function seguidoFromAddress() {
    var w = readSeg();
    if (!w.on) { if (P) hidePlayer(); return; }
    if (P || !S.list || !C) return;
    var q = null, sm = /^#sitio-([a-z0-9-]{1,40})$/.exec(location.hash);
    if (S.view === 'mapa' && sm && S.spById[sm[1]]) q = { src: 'spot', spot: sm[1], seed: w.seed };
    else if (S.view === 'list') q = w.y ? { src: 'year', y: w.y, seed: w.seed } : { src: 'list', seed: w.seed };
    if (q && openSeguido(q, false)) {
      // &ya=1 (the hub's "Ponme recuerdos", one tap there): it starts by itself, as if "Empezar"
      // were pressed; a browser that wants a tap on this page first (no sound before one) stops
      // it at the first clip with "Empezar" (clipNow). The address keeps the rest, not &ya.
      if (w.now) {
        history.replaceState(history.state, '', location.pathname + queryString() + location.hash);
        P.playing = true;
        go(P.i);
      }
    } else {
      // nothing to play there: the address without it
      var p = new URLSearchParams(location.search.replace(/^\?/, ''));
      ['seguido', 'anio', 'azar', 'ya'].forEach(function (k) { p.delete(k); });
      var s = p.toString();
      history.replaceState(history.state, '', location.pathname + (s ? '?' + s : '') + location.hash);
    }
  }

  // ---- the overlay ----
  function playerEl() {
    if (pl) return pl;
    pl = document.createElement('dialog');
    pl.className = 'rc-play';
    pl.id = 'rc-play';
    pl.setAttribute('aria-labelledby', 'rc-ptitle');
    document.body.appendChild(pl);
    pl.addEventListener('cancel', function (ev) { ev.preventDefault(); closeSeguido(); });
    pl.addEventListener('click', playerClick);
    pl.addEventListener('keydown', playerKey);
    return pl;
  }
  function pbtn(act, icon, label, cls) {
    return '<button type="button" class="rc-pbtn' + (cls ? ' ' + cls : '') + '" data-pact="' + act + '" aria-label="' + esc(label) + '" title="' + esc(label) + '">' + icon + '</button>';
  }
  function canFull() { return !!(document.fullscreenEnabled && pl && pl.requestFullscreen); }
  function playerHtml() {
    return '<div class="rc-ptop"><div class="rc-phead"><p class="rc-pkind">' + A.icon.series + '<span>' + esc(T('Ver seguido', 'Play all')) + '</span></p>' +
      '<h2 class="rc-ptitle" id="rc-ptitle">' + esc(P.title) + '</h2></div>' +
      '<div class="rc-ptools">' +
      '<button type="button" class="rc-pchip" data-pact="shuffle" aria-pressed="' + (!!P.q.seed) + '">' + A.icon.shuffle + '<span>' + esc(T('Al azar', 'Shuffle')) + '</span></button>' +
      (canFull() ? pbtn('full', A.icon.full, T('Pantalla completa', 'Full screen')) : '') +
      pbtn('close', A.icon.close, T('Cerrar', 'Close')) + '</div></div>' +
      '<div class="rc-pstage"><video class="rc-pv" playsinline preload="metadata"></video>' +
      '<div class="rc-pcard" id="rc-pcard" aria-live="polite"></div></div>' +
      '<div class="rc-pbot"><div class="rc-pclip" aria-hidden="true"><span id="rc-pclipbar"></span></div>' +
      '<div class="rc-pctl"><p class="rc-pnum" id="rc-pnum" role="status"></p><div class="rc-pbtns">' +
      pbtn('prev', A.icon.skipprev, T('Anterior', 'Previous')) +
      pbtn('toggle', A.icon.play, T('Reproducir', 'Play'), 'big') +
      pbtn('next', A.icon.skipnext, T('Siguiente', 'Next')) + '</div><span class="rc-pspace"></span></div>' +
      '<div class="rc-pline" aria-hidden="true"><span id="rc-pbar"></span></div></div>' +
      '<video class="rc-pnext" preload="metadata" muted playsinline aria-hidden="true" tabindex="-1"></video>';
  }
  function cardHtml() {
    if (P.phase === 'done') {
      return '<div class="rc-pcbox"><p class="rc-pcdate">' + esc(T('Eso es todo', 'That is all')) + '</p>' +
        '<p class="rc-pctitle">' + esc(plural(P.ids.length, T('video', 'video'), T('videos', 'videos'))) + '</p>' +
        '<div class="rc-pcacts"><button type="button" class="fam-btn" data-pact="again">' + A.icon.play + '<span>' + esc(T('Ver otra vez', 'Watch again')) + '</span></button>' +
        '<button type="button" class="fam-btn ghost" data-pact="close">' + esc(T('Cerrar', 'Close')) + '</button></div></div>';
    }
    var m = cur();
    if (!m) return '';
    var h = '<div class="rc-pcbox"><p class="rc-pcdate">' + esc(dateText(m.date)) + '</p><p class="rc-pctitle">' + esc(m.title) + '</p>' +
      (m.place ? '<p class="rc-pcplace">' + A.icon.pin + '<span>' + esc(m.place) + '</span></p>' : '');
    if (P.i === 0 && P.skipped) h += '<p class="rc-pcskip">' + esc(P.skipped === 1 ? T('1 recuerdo sin video no se incluye.', '1 memory without a video is left out.') : T(P.skipped + ' recuerdos sin video no se incluyen.', P.skipped + ' memories without a video are left out.')) + '</p>';
    h += '<div class="rc-pcacts">' + (P.playing
      ? '<button type="button" class="fam-btn ghost rc-pskip" data-pact="skip"><span>' + esc(T('Saltar', 'Skip')) + '</span>' + A.icon.next + '</button>'
      : '<button type="button" class="fam-btn rc-pstart" data-pact="toggle">' + A.icon.play + '<span>' + esc(P.i > 0 ? T('Seguir', 'Go on') : T('Empezar', 'Start')) + '</span></button>') + '</div>';
    return h + '</div>';
  }
  function paint() {
    if (!P || !pl) return;
    var card = pl.querySelector('#rc-pcard');
    if (card) {
      card.hidden = P.phase === 'clip';
      if (P.phase !== 'clip') card.innerHTML = cardHtml();
    }
    var num = pl.querySelector('#rc-pnum');
    if (num) num.textContent = P.phase === 'done' ? T('Fin', 'The end') : T((P.i + 1) + ' de ' + P.ids.length, (P.i + 1) + ' of ' + P.ids.length);
    var bar = pl.querySelector('#rc-pbar');
    if (bar) bar.style.width = (P.phase === 'done' ? 100 : Math.round((P.i + 1) / P.ids.length * 1000) / 10) + '%';
    var t = pl.querySelector('.rc-pbtns [data-pact="toggle"]');
    if (t) {
      var lbl = P.playing ? T('Pausa', 'Pause') : T('Reproducir', 'Play');
      t.innerHTML = P.playing ? A.icon.pause : A.icon.play;
      t.setAttribute('aria-label', lbl); t.title = lbl;
      t.disabled = P.phase === 'done';
    }
    var pv = pl.querySelector('[data-pact="prev"]'), nx = pl.querySelector('[data-pact="next"]');
    if (pv) pv.disabled = P.phase !== 'done' && P.i === 0;
    if (nx) nx.disabled = P.phase === 'done';
    var sh = pl.querySelector('[data-pact="shuffle"]');
    if (sh) sh.setAttribute('aria-pressed', String(!!P.q.seed));
    pl.classList.toggle('playing', !!P.playing);
  }

  // ---- playing ----
  /** Item i: its title card (the clip waits under it; the next clip's length is asked for). */
  function go(i) {
    if (!P) return;
    clearTimeout(P.timer);
    P.i = Math.max(0, Math.min(P.ids.length - 1, i));
    P.phase = 'card';
    C.resumeSave(sstore(), P.key, P.i);
    var m = cur(), v = pl.querySelector('.rc-pv');
    var src = clipOf(m);
    if (v.getAttribute('src') !== src) { try { v.pause(); } catch (e) {} v.setAttribute('src', src); if (localUrl(m.cover)) v.setAttribute('poster', m.cover); else v.removeAttribute('poster'); }
    else { try { v.pause(); v.currentTime = 0; } catch (e) {} }
    var nb = pl.querySelector('#rc-pclipbar'); if (nb) nb.style.width = '0%';
    var nxt = pl.querySelector('.rc-pnext'), nm = S.byId[P.ids[P.i + 1]];
    if (nxt) { if (nm) { if (nxt.getAttribute('src') !== clipOf(nm)) nxt.setAttribute('src', clipOf(nm)); } else nxt.removeAttribute('src'); }
    paint();
    if (P.playing) { P.timer = setTimeout(function () { if (P && P.phase === 'card' && P.playing) clipNow(); }, CARD_MS); lockOn(); }
  }
  function clipNow() {
    if (!P) return;
    clearTimeout(P.timer);
    P.phase = 'clip';
    P.playing = true;
    P.mute = 0;
    paint();
    var v = pl.querySelector('.rc-pv');
    try {
      var pr = v.play();
      if (pr && pr.catch) pr.catch(function () { if (P && P.phase === 'clip' && v.paused) { P.playing = false; P.phase = 'card'; paint(); } });
    } catch (e) {}
    lockOn();
  }
  function toggle() {
    if (!P) return;
    if (P.phase === 'done') return;
    var v = pl.querySelector('.rc-pv');
    if (P.phase === 'card') {
      if (P.playing) { clearTimeout(P.timer); P.playing = false; paint(); lockOff(P); }
      else clipNow();   // the tap plays now (with sound)
      return;
    }
    if (v.paused) { P.playing = true; try { var pr = v.play(); if (pr && pr.catch) pr.catch(function () {}); } catch (e) {} lockOn(); }
    else { P.playing = false; v.pause(); lockOff(P); }
    paint();
  }
  function step(d) {
    if (!P) return;
    if (P.phase === 'done') { if (d < 0) go(P.ids.length - 1); return; }
    var j = P.i + d;
    if (j < 0) j = 0;
    if (j >= P.ids.length) { finish(); return; }
    go(j);
  }
  function finish() {
    if (!P) return;
    clearTimeout(P.timer);
    var v = pl.querySelector('.rc-pv');
    try { v.pause(); } catch (e) {}
    P.phase = 'done'; P.playing = false;
    C.resumeClear(sstore(), P.key);
    lockOff(P);
    paint();
    var a = pl.querySelector('[data-pact="again"]'); if (a) a.focus({ preventScroll: true });
  }
  function onPlay() {
    if (!P) return;
    if (P.mute) { P.mute--; return; }
    var m = cur();
    if (P.phase !== 'clip') { P.phase = 'clip'; clearTimeout(P.timer); }
    P.playing = true;
    paint();
    // Actividad: as a moment opened and played on its sheet (the same one twice within a minute is one)
    if (m) { seen('memory', m.id); seen('play', m.id); }
    lockOn();
  }
  function onPause() {
    var v = pl && pl.querySelector('.rc-pv');
    if (!P) return;
    if (P.mute) { P.mute--; return; }
    if (P.phase !== 'clip' || (v && v.ended)) return;
    P.playing = false; paint(); lockOff(P);
  }
  function onEnded() { if (P && P.phase === 'clip') { P.playing = true; step(1); } }
  function onError() { if (P && P.phase === 'clip' && P.playing) step(1); }
  function onTime() {
    var v = pl && pl.querySelector('.rc-pv'), b = pl && pl.querySelector('#rc-pclipbar');
    if (v && b && v.duration > 0) b.style.width = Math.min(100, Math.round(v.currentTime / v.duration * 1000) / 10) + '%';
  }
  /** "Al azar" on or off: the same clip goes on, the others in the new order. */
  function reshuffle() {
    if (!P) return;
    var id = P.ids[P.i];
    P.q.seed = P.q.seed ? null : 1 + Math.floor(Math.random() * 4294967294);
    var qq = C.playQueue(segList(P.q), P.q.seed);
    if (!qq.ids.length) return;
    P.ids = qq.ids; P.skipped = qq.skipped; P.key = C.queueKey(qq.ids);
    var at = P.ids.indexOf(id);
    if (P.phase === 'done') { P.i = 0; P.phase = 'card'; go(0); }
    else { P.i = at >= 0 ? at : 0; C.resumeSave(sstore(), P.key, P.i); }
    history.replaceState(history.state, '', location.pathname + queryString() + location.hash);
    paint();
    var nxt = pl.querySelector('.rc-pnext'), nm = S.byId[P.ids[P.i + 1]];
    if (nxt) { if (nm) nxt.setAttribute('src', clipOf(nm)); else nxt.removeAttribute('src'); }
  }
  function fullScreen() {
    if (!pl) return;
    try {
      if (document.fullscreenElement) { document.exitFullscreen().catch(function () {}); return; }
      var r = pl.requestFullscreen(); if (r && r.catch) r.catch(function () {});
    } catch (e) {}
  }
  // ---- the screen stays awake while it plays ----
  function lockOn() {
    var p = P;
    if (!p || p.lock || p.asking || !navigator.wakeLock || typeof navigator.wakeLock.request !== 'function') return;
    p.asking = true;
    try {
      navigator.wakeLock.request('screen').then(function (l) {
        p.asking = false;
        if (P !== p || !p.playing) { l.release().catch(function () {}); return; }
        p.lock = l;
        l.addEventListener('release', function () { if (p.lock === l) p.lock = null; });
      }, function () { p.asking = false; });
    } catch (e) { p.asking = false; }
  }
  function lockOff(p) {
    if (!p || !p.lock) return;
    var l = p.lock; p.lock = null;
    try { l.release().catch(function () {}); } catch (e) {}
  }
  document.addEventListener('visibilitychange', function () { if (P && P.playing && document.visibilityState === 'visible') lockOn(); });
  function playerClick(ev) {
    var b = ev.target.closest ? ev.target.closest('[data-pact]') : null;
    if (!b || !P) return;
    var a = b.getAttribute('data-pact');
    if (a === 'close') closeSeguido();
    else if (a === 'toggle') toggle();
    else if (a === 'skip') clipNow();
    else if (a === 'prev') step(-1);
    else if (a === 'next') step(1);
    else if (a === 'again') { P.playing = true; go(0); clipNow(); }
    else if (a === 'shuffle') reshuffle();
    else if (a === 'full') fullScreen();
  }
  function playerKey(ev) {
    if (!P || ev.altKey || ev.ctrlKey || ev.metaKey) return;
    var t = ev.target, onBtn = t && t.tagName === 'BUTTON' && t.getAttribute('data-pact') !== 'toggle';
    if (ev.key === ' ' || ev.key === 'Spacebar' || ev.key === 'k') { if (onBtn && ev.key !== 'k') return; ev.preventDefault(); toggle(); }
    else if (ev.key === 'ArrowLeft') { ev.preventDefault(); step(-1); }
    else if (ev.key === 'ArrowRight') { ev.preventDefault(); step(1); }
  }

  // ---------------------------------------------------------------
  // The admin's queue of suggestions
  // ---------------------------------------------------------------
  function whoText(w) {
    if (!w) return '?';
    if (w.gone) return T('(ya no está)', '(no longer there)');
    if (w.text) return '«' + w.text + '»';
    var y = years(w);
    return (w.full || w.name) + (w.full && w.name && E.fold(w.full).indexOf(E.fold(w.name)) < 0 ? ' «' + w.name + '»' : '') + (y ? ' (' + y + ')' : '');
  }
  function shortDay(iso) {
    var d = new Date(iso);
    if (isNaN(d)) return '';
    return lang() === 'en' ? MONTHS_EN[d.getMonth()].slice(0, 3) + ' ' + d.getDate() : d.getDate() + ' ' + MONTHS[d.getMonth()].slice(0, 3);
  }
  function suggestionHtml(s) {
    var what, kind;
    if (s.kind === 'person') {
      kind = T('Quién es', 'Who it is');
      what = s.who && s.who.text ? T('«' + (s.target && s.target.name) + '» se llama ' + whoText(s.who), '“' + (s.target && s.target.name) + '” is called ' + whoText(s.who))
        : T('«' + (s.target && s.target.name) + '» es ' + whoText(s.who), '“' + (s.target && s.target.name) + '” is ' + whoText(s.who));
    } else if (s.kind === 'album') {
      kind = T('Quién estaba', 'Who was there');
      what = T('Estaba en el álbum: ', 'Was in the album: ') + whoText(s.who);
    } else if (s.kind === 'historia') {
      kind = T('Su historia', 'Their story');
      what = '«' + (s.text || '') + '»';
    } else {
      kind = T('Nota', 'Note');
      what = '«' + (s.text || '') + '»';
    }
    var state = {
      changed: T('El recuerdo ya cambió: esa persona ya está, o ese nombre ya no está.', 'The memory has changed: that person is there already, or that name is not any more.'),
      gone: T('El recuerdo o la persona ya no está.', 'The memory or the person is not there any more.'),
      'tree-only': T('Esta persona está en el árbol pero no en la lista de la familia, y un álbum solo lleva personas de la lista. Agrégala en Inicio → Ajustes → Miembros, o guárdala como nota.', 'This person is in the tree but not on the family roster, and an album only takes people on the roster. Add them in Home → Settings → Members, or keep it as a note.')
    }[s.state];
    var busy = S.qbusy === s.id;
    var btns = '';
    if (s.state === 'ok') btns += '<button type="button" class="fam-btn small" data-act="sapprove" data-sid="' + esc(s.id) + '"' + (busy ? ' disabled' : '') + '>' + A.icon.check + '<span>' + esc(T('Aprobar', 'Approve')) + '</span></button>';
    if (s.state === 'tree-only') btns += '<button type="button" class="fam-btn small" data-act="snote" data-sid="' + esc(s.id) + '"' + (busy ? ' disabled' : '') + '><span>' + esc(T('Guardar como nota', 'Keep as a note')) + '</span></button>';
    if (s.state === 'note') btns += '<button type="button" class="fam-btn small" data-act="sapprove" data-sid="' + esc(s.id) + '"' + (busy ? ' disabled' : '') + '>' + A.icon.check + '<span>' + esc(T('Hecho', 'Done')) + '</span></button>';
    btns += '<button type="button" class="fam-btn small ghost" data-act="sdismiss" data-sid="' + esc(s.id) + '"' + (busy ? ' disabled' : '') + '><span>' + esc(T('Descartar', 'Dismiss')) + '</span></button>';
    var m = S.byId[s.memory];
    return '<li class="rc-sug" data-sid="' + esc(s.id) + '"><p class="rc-sug-kind">' + esc(kind) + '</p>' +
      (s.kind === 'historia' ? '<a class="rc-sug-mem rc-sug-per" href="' + esc(personHref(s.person.key)) + '" data-persona="' + esc(s.person.key) + '"><span>' + esc(s.person.name || T('(ya no está)', '(no longer there)')) + '</span></a>'
        : m ? '<a class="rc-open rc-sug-mem" href="#' + esc(s.memory) + '" data-id="' + esc(s.memory) + '"><span>' + esc(m.title) + '</span><small>' + esc(dateText(m.date)) + '</small></a>'
        : '<p class="rc-sug-mem">' + esc(s.title || T('(un recuerdo que ya no está)', '(a memory no longer here)')) + '</p>') +
      '<p class="rc-sug-what">' + esc(what) + '</p>' +
      '<p class="rc-sug-by">' + esc(T('Enviada por ', 'Sent by ') + (s.by && s.by.name || '?') + ' · ' + shortDay(s.at)) + '</p>' +
      (state ? '<p class="rc-sug-state">' + esc(state) + '</p>' : '') +
      (s.state === 'note' && m && m.kind === 'video' ? '<p class="fam-note">' + esc(T('Una nota se aprueba editando el momento: ábrelo y toca «Editar este momento».', 'A note is approved by editing the moment: open it and tap “Edit this moment”.')) + '</p>' : '') +
      (s.state === 'note' && m && m.kind === 'album' ? '<p class="fam-note">' + esc(T('Un álbum se corrige en su ficha: ábrelo y toca «Editar el álbum».', 'An album is corrected on its sheet: open it and tap “Edit the album”.')) + '</p>' : '') +
      (s.kind === 'historia' ? '<p class="fam-note">' + esc(T('Se corrige en su página: ábrela y toca «Editar su historia». Después marca «Hecho».', 'It is corrected on their page: open it and tap “Edit their story”. Then mark it “Done”.')) + '</p>' : '') +
      '<div class="fam-row rc-sug-btns">' + btns + '</div></li>';
  }
  function queueHtml() {
    var h = '<section class="rc-hero rc-qhero">' + A.logo(76) + '<div><p class="rc-small rc-allback"><a class="rc-plain" href="recuerdos.html" data-act="everyone">' + A.icon.back + '<span>' + esc(T('Recuerdos', 'Memories')) + '</span></a></p>' +
      '<h1>' + esc(T('Sugerencias', 'Suggestions')) + '</h1><p>' + esc(T('Lo que la familia propone: quién es quién, quién estaba en un álbum, y notas. Aprobar hace el cambio (y guarda una copia del archivo anterior).', 'What the family suggests: who is who, who was in an album, and notes. Approving makes the change (and keeps a copy of the file before).')) + '</p></div></section>';
    if (S.qmsg) h += '<p class="fam-msg' + (S.qmsg.err ? ' err' : '') + ' rc-qmsg" role="status">' + esc(S.qmsg.text) + '</p>';
    if (!S.queue) return h + '<p class="fam-loading">' + esc(T('Cargando…', 'Loading…')) + '</p>';
    if (!S.queue.length) return h + '<p class="fam-empty">' + esc(T('No hay sugerencias por revisar.', 'There are no suggestions to review.')) + '</p>';
    return h + '<ul class="rc-sugs-list">' + S.queue.map(suggestionHtml).join('') + '</ul>';
  }
  function loadQueue() {
    api('GET', BASE + '/suggestions').then(function (d) {
      S.queue = Array.isArray(d.suggestions) ? d.suggestions : [];
      S.nsug = S.queue.length;
      if (S.view === 'queue') renderAll();
    }, function () {
      S.queue = []; S.qmsg = { err: 1, text: T('No se pudieron cargar las sugerencias.', 'The suggestions could not be loaded.') };
      if (S.view === 'queue') renderAll();
    });
  }
  function goQueue() {
    S.view = 'queue'; S.queue = null; S.qmsg = null;
    history.pushState({ rc: 1 }, '', location.pathname + '?sugerencias=1');
    renderAll(); window.scrollTo(0, 0);
    loadQueue();
  }
  function act(sid, what) {
    if (S.qbusy) return;
    S.qbusy = sid; S.qmsg = null; renderAll();
    api('POST', BASE + '/suggestions/' + encodeURIComponent(sid) + '/' + what, {}).then(function (d) {
      S.qbusy = null;
      S.queue = Array.isArray(d.suggestions) ? d.suggestions : S.queue;
      S.nsug = S.queue.length;
      S.qmsg = { text: what === 'approve' ? T('Aprobada: el cambio está hecho.', 'Approved: the change is made.') : what === 'note' ? T('Guardada como nota.', 'Kept as a note.') : T('Descartada.', 'Dismissed.') };
      renderAll();
      if (what === 'approve') reloadList();
    }, function (e) {
      S.qbusy = null;
      S.qmsg = { err: 1, text: e && e.code === 'tree-only' ? T('Solo las personas de la lista de la familia pueden estar en un álbum.', 'Only people on the family roster can be on an album.')
        : e && (e.code === 'changed' || e.code === 'gone') ? T('No se pudo: el recuerdo cambió mientras tanto. ', 'It could not be done: the memory changed meanwhile. ') + (e.message || '')
        : T('No se pudo: ', 'It could not be done: ') + (e && e.message || '') };
      renderAll();
      loadQueue();
    });
  }

  // ---------------------------------------------------------------
  // "Mapa": the memories on a map. A memory's place text is looked up in the server's table
  // (lugares.json) and each memory comes with its spots; the outlines are bundled
  // (js/recuerdos-geo.js, Natural Earth, loaded only here) and drawn as SVG: no tiles, no map
  // service, nothing asked of anyone else. Two framings (Chile, the world), pan, pinch, wheel
  // and +/−; the dots merge when they would touch. A dot opens a sheet with its memories; under
  // the map the same spots as a list, by region of Chile and by country.
  // ---------------------------------------------------------------
  var GEO_SRC = 'js/recuerdos-geo.js?v=1';
  // "Ver todo": four corners of a frame
  var FRAME_ICON = '<svg class="rc-ico" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/></svg>';
  function spotOk(x) { return x && E.SPOT_ID.test(x.id || '') && typeof x.name === 'string' && x.name && M && M.okCoords(x.lat, x.lng); }
  /** The memories the map counts: the switch's groups, the years, the person. */
  function mapList() {
    var f = S.mf;
    return E.apart(S.list || [], S.on).filter(function (m) {
      return Array.isArray(m.spots) && m.spots.length && M.inYears(m, f.from, f.to) && (!f.person || E.hasPerson(m, f.person));
    });
  }
  function mapaEntry() {
    if (!M || !S.list) return '';
    var n = S.spots.length;
    var placed = E.apart(S.list, S.on).some(function (m) { return Array.isArray(m.spots) && m.spots.length; });
    if (!placed && !(isAdmin() && S.list.some(function (m) { return m.place; }))) return '';
    return '<p class="rc-add"><a class="rc-plain rc-mlink" href="recuerdos.html?mapa=1" data-act="mapa">' + A.icon.pin +
      '<span>' + esc(T('Mapa', 'Map') + (n ? ' (' + plural(n, T('lugar', 'place'), T('lugares', 'places')) + ')' : '')) + '</span></a></p>';
  }
  function goMapa() {
    S.view = 'mapa'; S.f = { q: '', kind: '', person: '', place: '', tag: '', day: '', spot: '' };
    history.pushState({ rc: 1 }, '', location.pathname + mapaQuery());
    renderAll(); window.scrollTo(0, 0);
    var h = root.querySelector('h1'); if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
  }
  function mapaQuery() {
    var f = S.mf, q = '?mapa=1';
    if (f.frame === 'mundo') q += '&marco=mundo';
    if (f.from != null) q += '&desde=' + f.from;
    if (f.to != null) q += '&hasta=' + f.to;
    if (f.person) q += '&persona=' + encodeURIComponent(f.person);
    return q;
  }
  /** The map's filters from the address. */
  function readMf() {
    var p = new URLSearchParams(location.search.replace(/^\?/, ''));
    var dec = function (v) { return /^(1[89]|20)\d0$/.test(v || '') ? +v : null; };
    var from = dec(p.get('desde')), to = dec(p.get('hasta'));
    if (from != null && to != null && from > to) { var x = from; from = to; to = x; }
    var person = String(p.get('persona') || '');
    return { frame: p.get('marco') === 'mundo' ? 'mundo' : 'chile', from: from, to: to, person: E.PERSON_KEY.test(person) ? person : '' };
  }
  // ---- the outlines, loaded once, when the view first opens ----
  function ensureGeo() {
    if (S.geo || !M) return;
    if (window.RecuerdosGeo) { S.geo = window.RecuerdosGeo; geoCame(); return; }
    S.geo = 'loading';
    var sc = document.createElement('script');
    sc.src = GEO_SRC;
    sc.onload = function () { S.geo = window.RecuerdosGeo && Array.isArray(window.RecuerdosGeo.countries) ? window.RecuerdosGeo : 'error'; geoCame(); };
    sc.onerror = function () { S.geo = 'error'; geoCame(); };
    document.head.appendChild(sc);
  }
  function geoCame() {
    if (S.view !== 'mapa') return;
    var box = document.getElementById('rc-mapbox'), list = document.getElementById('rc-mlist');
    if (box) { box.outerHTML = mapBoxHtml(); attachMap(); }
    if (list) list.outerHTML = spotListHtml();
    if (S.msheet) renderSpotSheet();
  }
  function hasGeo() { return S.geo && typeof S.geo === 'object'; }
  // where a spot is (country, region of Chile), worked out once a spot and its coordinates
  var locCache = {};
  function locOf(sp) {
    if (!hasGeo()) return null;
    var k = sp.id + '@' + sp.lat + ',' + sp.lng;
    if (!locCache[k]) locCache[k] = M.locate(S.geo, sp.lat, sp.lng);
    return locCache[k];
  }
  function whereText(sp) {
    var l = locOf(sp);
    if (!l || !l.country) return '';
    var c = T(l.country.es, l.country.en);
    return l.region ? l.region.es + ' · ' + c : c;
  }

  // ---- the page ----
  function decadeSelect(id, act, label, cur, decs) {
    return '<label class="rc-sel" for="' + id + '"><span>' + esc(label) + '</span><select id="' + id + '" data-act="' + act + '">' +
      '<option value="">' + esc(act === 'mfrom' ? T('Siempre', 'Always') : T('Hoy', 'Today')) + '</option>' +
      decs.map(function (d) { return '<option value="' + d + '"' + (d === cur ? ' selected' : '') + '>' + esc(decadeName(d)) + '</option>'; }).join('') + '</select></label>';
  }
  function mapFiltersHtml() {
    var f = S.mf, base = E.apart(S.list || [], S.on).filter(function (m) { return Array.isArray(m.spots) && m.spots.length; });
    var decs = [];
    base.forEach(function (m) { var d = M.decadeOf(m); if (d !== null && decs.indexOf(d) < 0) decs.push(d); });
    decs.sort(function (a, b) { return a - b; });
    var h = '<div class="rc-kinds" role="group" aria-label="' + esc(T('Qué mapa', 'Which map')) + '">' +
      ['chile', 'mundo'].map(function (k) {
        return '<button type="button" class="rc-kind" data-act="mframe" data-v="' + k + '" aria-pressed="' + (f.frame === k) + '">' + esc(k === 'chile' ? 'Chile' : T('Mundo', 'World')) + '</button>';
      }).join('') + '</div>';
    h += '<div class="rc-sels rc-msels">';
    if (decs.length > 1 || f.from != null || f.to != null) h += decadeSelect('rc-mfrom', 'mfrom', T('Desde', 'From'), f.from, decs) + decadeSelect('rc-mto', 'mto', T('Hasta', 'To'), f.to, decs);
    var people = E.facets(base.filter(function (m) { return M.inYears(m, f.from, f.to); }), {}, S.persons).person;
    if (people.length || f.person) {
      var has = people.some(function (p) { return p.key === f.person; });
      h += '<label class="rc-sel rc-mwho" for="rc-mperson"><span>' + esc(T('¿Dónde aparece…?', 'Where is…?')) + '</span><select id="rc-mperson" data-act="mperson">' +
        '<option value="">' + esc(T('Todas las personas', 'Everyone')) + '</option>' +
        (f.person && !has ? '<option value="' + esc(f.person) + '" selected>' + esc(((S.persons[f.person] || {}).name || '?') + ' (0)') + '</option>' : '') +
        people.map(function (p) { return '<option value="' + esc(p.key) + '"' + (p.key === f.person ? ' selected' : '') + '>' + esc(p.name + ' (' + p.n + ')') + '</option>'; }).join('') + '</select></label>';
    }
    h += '</div>';
    var list = mapList(), counts = M.bySpot(list), nsp = Object.keys(counts).filter(function (id) { return S.spById[id]; }).length;
    h += '<div class="rc-countrow"><p class="rc-count" id="rc-count" role="status">' +
      esc(T(plural(list.length, 'recuerdo', 'recuerdos') + ' en ' + plural(nsp, 'lugar', 'lugares'), plural(list.length, 'memory', 'memories') + ' in ' + plural(nsp, 'place', 'places'))) + '</p>' +
      (f.from != null || f.to != null || f.person ? '<button type="button" class="fam-btn small ghost" data-act="mclear">' + A.icon.clear + '<span>' + esc(T('Quitar filtros', 'Clear filters')) + '</span></button>' : '') + '</div>';
    return h;
  }
  function mapBoxHtml() {
    var h = '<div class="rc-mapbox" id="rc-mapbox">';
    if (!hasGeo()) {
      return h + '<div class="rc-map rc-mwait"><p class="fam-note" role="status">' + esc(S.geo === 'error' ? T('No se pudo cargar el mapa. Abajo están todos los lugares en una lista.', 'The map could not be loaded. All the places are listed below.') : T('Cargando el mapa…', 'Loading the map…')) + '</p></div></div>';
    }
    var frame = S.mf.frame;
    return h + '<div class="rc-map" id="rc-map"><svg id="rc-msvg" class="rc-msvg f-' + frame + '" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet" tabindex="0" role="group" aria-roledescription="' + esc(T('mapa', 'map')) + '" aria-label="' +
      esc(T('Mapa de los recuerdos: las flechas lo mueven, + y − acercan y alejan; Tab pasa por los puntos.', 'Map of the memories: arrow keys move it, + and − zoom; Tab goes through the dots.')) + '">' +
      '<g aria-hidden="true"><rect class="rc-sea" x="-2000" y="-2000" width="4000" height="4000"/>' + landSvg(frame) + '</g><g id="rc-mdots"></g></svg>' +
      '<div class="rc-mzoom" role="group" aria-label="' + esc(T('Acercar o alejar', 'Zoom')) + '">' +
      '<button type="button" class="rc-mz" data-act="mzoom" data-v="in" aria-label="' + esc(T('Acercar', 'Zoom in')) + '">+</button>' +
      '<button type="button" class="rc-mz" data-act="mzoom" data-v="out" aria-label="' + esc(T('Alejar', 'Zoom out')) + '">−</button>' +
      '<button type="button" class="rc-mz rc-mzall" data-act="mzoom" data-v="all" aria-label="' + esc(T('Ver todo', 'Show all')) + '">' + FRAME_ICON + '</button></div></div>' +
      '<p class="rc-msrc">' + esc(T('Contornos: Natural Earth (dominio público).', 'Outlines: Natural Earth (public domain).')) + '</p></div>';
  }
  var landCache = {};
  function landSvg(frame) {
    if (landCache[frame]) return landCache[frame];
    var F = M.FRAMES[frame], o = F.only, h = '';
    S.geo.countries.forEach(function (c) {
      if (o && !(c.b[2] >= o[0] && c.b[0] <= o[2] && c.b[3] >= o[1] && c.b[1] <= o[3])) return;
      var d = c.r.map(function (r) { return M.ringPath(frame, M.decode(r)); }).join('');
      if (d) h += '<path class="rc-land' + (c.id === 'chl' ? ' chl' : '') + '" d="' + d + '"/>';
    });
    if (frame === 'chile') {
      h += '<path class="rc-reg" d="' + (S.geo.regions || []).map(function (g) { return g.r.map(function (r) { return M.ringPath(frame, M.decode(r)); }).join(''); }).join('') + '"/>';
    }
    return (landCache[frame] = h);
  }
  // the spots with how many of the shown memories each holds, in a framing's units
  function spotPoints(frame) {
    var counts = M.bySpot(mapList());
    return S.spots.filter(function (sp) { return counts[sp.id]; }).map(function (sp) {
      var p = M.project(frame, sp.lat, sp.lng);
      return { id: sp.id, x: p[0], y: p[1], n: counts[sp.id].length };
    });
  }
  // The list under the map: the spots by region of Chile (north to south), then by country
  function spotGroups(withEmpty) {
    var counts = M.bySpot(mapList()), groups = {}, order = [];
    var regs = hasGeo() ? (S.geo.regions || []).map(function (r) { return r.id; }) : [];
    S.spots.forEach(function (sp) {
      var n = counts[sp.id] ? counts[sp.id].length : 0;
      if (!n && !withEmpty) return;
      var l = locOf(sp), key, label, rank;
      if (!hasGeo()) { key = 'all'; label = T('Lugares', 'Places'); rank = '0'; }
      else if (l && l.country && l.country.id === 'chl') {
        key = 'chl-' + (l.region ? l.region.id : '');
        label = 'Chile' + (l.region ? ' · ' + l.region.es : '');
        rank = '0' + String(l.region ? 10 + regs.indexOf(l.region.id) : 99);
      } else if (l && l.country) { key = 'c-' + l.country.id; label = T(l.country.es, l.country.en); rank = '1' + E.fold(label); }
      else { key = 'otros'; label = T('Otros lugares', 'Other places'); rank = '2'; }
      if (!groups[key]) { groups[key] = { label: label, rank: rank, items: [] }; order.push(key); }
      groups[key].items.push({ sp: sp, n: n });
    });
    return order.map(function (k) { return groups[k]; }).sort(function (a, b) { return a.rank < b.rank ? -1 : a.rank > b.rank ? 1 : 0; }).map(function (g) {
      g.items.sort(function (a, b) { return b.n - a.n || a.sp.name.localeCompare(b.sp.name, 'es', { sensitivity: 'base' }); });
      return g;
    });
  }
  function spotListHtml() {
    var groups = spotGroups(isAdmin());
    var h = '<section class="rc-mlist" id="rc-mlist" aria-labelledby="rc-mlh"><h2 class="rc-dsh" id="rc-mlh">' + A.icon.pin + '<span>' + esc(T('Los lugares', 'The places')) + '</span></h2>';
    if (!groups.length) {
      return h + '<p class="fam-empty">' + esc(S.spots.length ? T('Ningún lugar con eso. Prueba con otras décadas u otra persona.', 'No place matches. Try other decades or another person.')
        : T('Todavía no hay lugares en el mapa.', 'There are no places on the map yet.') + (isAdmin() ? ' ' + T('Se agregan abajo, en «Lugares sin ubicar».', 'They are added below, in “Places not on the map”.') : '')) + '</p></section>';
    }
    groups.forEach(function (g, i) {
      h += '<h3 class="rc-mgh" id="rc-mg-' + i + '">' + esc(g.label) + '</h3><ul class="rc-mspots" aria-labelledby="rc-mg-' + i + '">' + g.items.map(function (x) {
        return '<li><button type="button" class="rc-mspot" data-act="mlist" data-sid="' + esc(x.sp.id) + '"><span>' + esc(x.sp.name) + '</span><small>' +
          esc(plural(x.n, T('recuerdo', 'memory'), T('recuerdos', 'memories'))) + '</small></button></li>';
      }).join('') + '</ul>';
    });
    return h + '</section>';
  }
  function mapaPage() {
    var h = '<section class="rc-hero rc-dhero rc-mhero">' + A.logo(76) + '<div><p class="rc-small rc-allback"><a class="rc-plain" href="recuerdos.html" data-act="everyone">' + A.icon.back + '<span>' + esc(T('Recuerdos', 'Memories')) + '</span></a></p>' +
      '<h1>' + esc(T('Mapa de los recuerdos', 'Map of the memories')) + '</h1>' +
      '<p>' + esc(T('Dónde pasó cada recuerdo. Toca un punto para ver los recuerdos de ese lugar; los números dicen cuántos hay.', 'Where each memory happened. Tap a dot to see that place\'s memories; the numbers say how many.')) + '</p></div></section>';
    var apart = (S.list || []).some(function (m) { return m.aparte && Array.isArray(m.spots) && m.spots.length; }) ? apartHtml() : '';
    return h + apart + '<div id="rc-filters" class="rc-filters">' + mapFiltersHtml() + '</div>' + mapBoxHtml() + spotListHtml() + unplacedHtml();
  }
  function updateMapa(focusSel) {
    var f = document.getElementById('rc-filters'), list = document.getElementById('rc-mlist'), adm = document.getElementById('rc-madm');
    if (f) f.innerHTML = mapFiltersHtml();
    if (list) list.outerHTML = spotListHtml();
    if (adm) adm.outerHTML = unplacedHtml();
    drawDots();
    writeAddress();
    if (focusSel) { var el = root.querySelector(focusSel); if (el) el.focus(); }
  }

  // ---- the live map: pan, pinch, wheel, keys ----
  var MV = null;   // { svg, frame, vb: [x, y, w, h], W, H, ptrs, moved }
  function fitBox(b, aspect) {
    var cx = b[0] + b[2] / 2, cy = b[1] + b[3] / 2, w = b[2], h = b[3];
    if (w / h > aspect) h = w / aspect; else w = h * aspect;
    return [cx - w / 2, cy - h / 2, w, h];
  }
  function attachMap() {
    var svg = document.getElementById('rc-msvg');
    if (!svg || !hasGeo()) { MV = null; return; }
    var frame = S.mf.frame, F = M.FRAMES[frame];
    var r = svg.getBoundingClientRect(), W = r.width || 360, H = r.height || 400;
    var vb = fitBox(S.mv[frame] || startBox(frame), W / H);
    MV = { svg: svg, frame: frame, vb: vb, W: W, H: H, ptrs: {}, moved: 0 };
    setVb();
    drawDots();
    svg.addEventListener('pointerdown', mapDown);
    svg.addEventListener('pointermove', mapMove);
    svg.addEventListener('pointerup', mapUp);
    svg.addEventListener('pointercancel', mapUp);
    svg.addEventListener('wheel', mapWheel, { passive: false });
    svg.addEventListener('keydown', mapKey);
    svg.addEventListener('click', mapClick);
  }
  function limits() {
    var F = M.FRAMES[MV.frame], base = fitBox(F.box, MV.W / MV.H), area = fitBox(F.area, MV.W / MV.H);
    return { minW: base[2] / F.max, maxW: Math.max(base[2], area[2]), area: F.area };
  }
  function setVb() {
    var L = limits(), v = MV.vb, a = L.area;
    // the centre stays over the framing's area
    var cx = Math.min(a[0] + a[2], Math.max(a[0], v[0] + v[2] / 2)), cy = Math.min(a[1] + a[3], Math.max(a[1], v[1] + v[3] / 2));
    MV.vb = [cx - v[2] / 2, cy - v[3] / 2, v[2], v[3]];
    MV.svg.setAttribute('viewBox', MV.vb.map(function (x) { return Math.round(x * 1000) / 1000; }).join(' '));
    S.mv[MV.frame] = MV.vb.slice();
  }
  function unitsPerPx() { return MV.vb[2] / MV.W; }
  function toUnits(px, py) {
    var r = MV.svg.getBoundingClientRect();
    return [MV.vb[0] + (px - r.left) * MV.vb[2] / (r.width || MV.W), MV.vb[1] + (py - r.top) * MV.vb[3] / (r.height || MV.H)];
  }
  function zoomAt(f, ux, uy) {
    var L = limits(), w = Math.min(L.maxW, Math.max(L.minW, MV.vb[2] / f));
    f = MV.vb[2] / w;
    MV.vb = [ux - (ux - MV.vb[0]) / f, uy - (uy - MV.vb[1]) / f, w, w * MV.H / MV.W];
    setVb();
    dotsSoon();
  }
  function zoomBy(f) { zoomAt(f, MV.vb[0] + MV.vb[2] / 2, MV.vb[1] + MV.vb[3] / 2); }
  function panBy(dx, dy) { MV.vb = [MV.vb[0] + dx, MV.vb[1] + dy, MV.vb[2], MV.vb[3]]; setVb(); }
  function resetView() { delete S.mv[MV.frame]; MV.vb = fitBox(startBox(MV.frame), MV.W / MV.H); setVb(); drawDots(); }
  /** What a framing shows first: Chile whole; the world around the places that have memories (else all of it). */
  function startBox(frame) {
    var F = M.FRAMES[frame];
    if (frame !== 'mundo') return F.box;
    var pts = spotPoints(frame);
    if (!pts.length) return F.box;
    var xs = pts.map(function (p) { return p.x; }), ys = pts.map(function (p) { return p.y; });
    var x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs), y0 = Math.min.apply(null, ys), y1 = Math.max.apply(null, ys);
    // room around them (the zoom buttons sit at the bottom right)
    var w = Math.max((x1 - x0) * 1.6, F.box[2] / 5), h = Math.max((y1 - y0) * 1.4, F.box[3] / 5);
    return [(x0 + x1) / 2 - w / 2, (y0 + y1) / 2 - h / 2, w, h];
  }
  var dotsRaf = 0;
  function dotsSoon() { if (dotsRaf) return; dotsRaf = requestAnimationFrame(function () { dotsRaf = 0; drawDots(); }); }
  function dotLabel(c) {
    var names = c.ids.map(function (id) { return S.spById[id] ? S.spById[id].name : id; });
    var who = names.length > 3 ? names.slice(0, 3).join(', ') + T(' y ' + (names.length - 3) + ' más', ' and ' + (names.length - 3) + ' more') : names.join(', ');
    return who + ': ' + plural(c.n, T('recuerdo', 'memory'), T('recuerdos', 'memories'));
  }
  function drawDots() {
    if (!MV || !MV.svg.isConnected) return;
    var g = MV.svg.querySelector('#rc-mdots');
    if (!g) return;
    var had = document.activeElement && document.activeElement.closest && document.activeElement.closest('.rc-dot');
    var keep = had ? had.getAttribute('data-ids') : null;
    var u = unitsPerPx();
    var cl = M.cluster(spotPoints(MV.frame), u, 4).sort(function (a, b) { return a.y - b.y || a.x - b.x; });
    g.innerHTML = cl.map(function (c) {
      var r = M.dotRadius(c.n) * u, label = dotLabel(c), ids = c.ids.join(',');
      return '<g class="rc-dot' + (c.ids.length > 1 ? ' many' : '') + '" role="button" tabindex="0" data-ids="' + esc(ids) + '" aria-label="' + esc(label) + '">' +
        '<title>' + esc(label) + '</title><circle cx="' + c.x + '" cy="' + c.y + '" r="' + r + '"/>' +
        '<text x="' + c.x + '" y="' + c.y + '" font-size="' + (12.5 * u) + '" dy=".35em">' + (c.n > 999 ? '999+' : c.n) + '</text></g>';
    }).join('');
    if (keep) { var again = g.querySelector('.rc-dot[data-ids="' + keep.replace(/"/g, '') + '"]'); if (again) again.focus({ preventScroll: true }); }
  }
  function mapDown(ev) {
    if (ev.pointerType === 'mouse' && ev.button !== 0) return;
    MV.ptrs[ev.pointerId] = { x: ev.clientX, y: ev.clientY };
    if (Object.keys(MV.ptrs).length === 1) MV.moved = 0;
  }
  // held by the map only once it is a drag (a capture from the start would take a tap's click from its dot)
  function capture(id) { try { if (!MV.svg.hasPointerCapture(id)) MV.svg.setPointerCapture(id); } catch (e) {} }
  function mapMove(ev) {
    var p = MV && MV.ptrs[ev.pointerId];
    if (!p) return;
    var ids = Object.keys(MV.ptrs);
    if (ids.length === 1) {
      var dx = ev.clientX - p.x, dy = ev.clientY - p.y;
      MV.moved += Math.abs(dx) + Math.abs(dy);
      if (MV.moved < 6) return;   // a tap, so far
      capture(ev.pointerId);
      panBy(-dx * unitsPerPx(), -dy * unitsPerPx());
      p.x = ev.clientX; p.y = ev.clientY;
      return;
    }
    if (ids.length === 2) {
      var o = MV.ptrs[ids[0] === String(ev.pointerId) ? ids[1] : ids[0]];
      var d0 = Math.hypot(p.x - o.x, p.y - o.y), d1 = Math.hypot(ev.clientX - o.x, ev.clientY - o.y);
      var m0 = [(p.x + o.x) / 2, (p.y + o.y) / 2], m1 = [(ev.clientX + o.x) / 2, (ev.clientY + o.y) / 2];
      MV.moved += 10;
      capture(ev.pointerId);
      if (d0 > 4 && d1 > 4) { var c = toUnits(m1[0], m1[1]); zoomAt(d1 / d0, c[0], c[1]); }
      panBy(-(m1[0] - m0[0]) * unitsPerPx(), -(m1[1] - m0[1]) * unitsPerPx());
      p.x = ev.clientX; p.y = ev.clientY;
    }
  }
  function mapUp(ev) {
    if (!MV) return;
    delete MV.ptrs[ev.pointerId];
    if (!Object.keys(MV.ptrs).length && MV.moved >= 6) drawDots();
  }
  function mapWheel(ev) {
    if (!MV) return;
    ev.preventDefault();
    var c = toUnits(ev.clientX, ev.clientY);
    zoomAt(Math.exp(-Math.max(-300, Math.min(300, ev.deltaY * (ev.deltaMode === 1 ? 30 : 1))) * 0.002), c[0], c[1]);
  }
  function mapKey(ev) {
    if (!MV) return;
    var dot = ev.target.closest && ev.target.closest('.rc-dot');
    if (dot && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); dotGo(dot.getAttribute('data-ids')); return; }
    var w = MV.vb[2], h = MV.vb[3];
    var k = ev.key, done = true;
    if (k === 'ArrowLeft') panBy(-w * 0.15, 0);
    else if (k === 'ArrowRight') panBy(w * 0.15, 0);
    else if (k === 'ArrowUp') panBy(0, -h * 0.15);
    else if (k === 'ArrowDown') panBy(0, h * 0.15);
    else if (k === '+' || k === '=') zoomBy(1.6);
    else if (k === '-' || k === '_') zoomBy(1 / 1.6);
    else if (k === '0') resetView();
    else done = false;
    if (done) ev.preventDefault();
  }
  function mapClick(ev) {
    if (!MV || MV.moved >= 6) return;
    var dot = ev.target.closest && ev.target.closest('.rc-dot');
    if (dot) dotGo(dot.getAttribute('data-ids'));
  }
  /** A dot tapped: one place opens its sheet; merged places zoom in until they part (or, when they cannot, a sheet to pick one). */
  function dotGo(raw) {
    var ids = String(raw || '').split(',').filter(function (id) { return S.spById[id]; });
    if (!ids.length) return;
    if (ids.length === 1) { openSpot(ids); return; }
    var pts = ids.map(function (id) { var sp = S.spById[id]; return M.project(MV.frame, sp.lat, sp.lng); });
    var xs = pts.map(function (p) { return p[0]; }), ys = pts.map(function (p) { return p[1]; });
    var spread = Math.max(Math.max.apply(null, xs) - Math.min.apply(null, xs), Math.max.apply(null, ys) - Math.min.apply(null, ys));
    var L = limits(), want = spread ? Math.max(L.minW, spread * MV.W / 90) : L.minW;
    if (!spread || MV.vb[2] <= L.minW * 1.01) { openSpot(ids); return; }
    var cx = (Math.min.apply(null, xs) + Math.max.apply(null, xs)) / 2, cy = (Math.min.apply(null, ys) + Math.max.apply(null, ys)) / 2;
    var w = Math.min(MV.vb[2] / 2.5, want);
    MV.vb = [cx - w / 2, cy - w * MV.H / MV.W / 2, w, w * MV.H / MV.W];
    setVb(); drawDots();
    MV.svg.focus({ preventScroll: true });
  }
  window.addEventListener('resize', function () {
    if (S.view !== 'mapa' || !MV) return;
    var r = MV.svg.getBoundingClientRect();
    if (!r.width || (Math.abs(r.width - MV.W) < 1 && Math.abs(r.height - MV.H) < 1)) return;
    MV.W = r.width; MV.H = r.height; MV.vb = fitBox(MV.vb, MV.W / MV.H); setVb(); drawDots();
  });

  // ---- a spot's sheet: its memories as small cards ----
  var msheet = null;
  function spotSheetEl() {
    if (msheet) return msheet;
    msheet = document.createElement('dialog');
    msheet.className = 'rc-sheet rc-msheet';
    msheet.id = 'rc-msheet';
    msheet.setAttribute('aria-labelledby', 'rc-mst');
    document.body.appendChild(msheet);
    msheet.addEventListener('cancel', function (ev) { ev.preventDefault(); closeSpot(); });
    msheet.addEventListener('click', spotSheetClick);
    msheet.addEventListener('submit', function (ev) { ev.preventDefault(); spotSheetSubmit(ev.target); });
    return msheet;
  }
  /** Open the sheet of a spot (or of several, merged on the map), a step in history (#sitio-<id>). */
  function openSpot(ids, quiet) {
    S.msheet = { ids: ids.slice(), order: S.msheet ? S.msheet.order : 'new', edit: null, msg: null, from: !quiet };
    if (!quiet) history.pushState({ rc: 1 }, '', location.pathname + location.search + '#sitio-' + ids.join(','));
    var d = spotSheetEl();
    renderSpotSheet();
    if (!d.open) { if (typeof d.showModal === 'function') d.showModal(); else d.setAttribute('open', ''); }
    document.documentElement.classList.add('rc-noscroll');
    var t = d.querySelector('#rc-mst'); if (t) t.focus();
  }
  function hideSpot() {
    if (!S.msheet) return;
    var ids = S.msheet.ids;
    S.msheet = null;
    if (msheet && msheet.open) { if (typeof msheet.close === 'function') msheet.close(); else msheet.removeAttribute('open'); }
    if (msheet) msheet.innerHTML = '';
    if (!S.open) document.documentElement.classList.remove('rc-noscroll');
    // back to the dot or the list's button it came from
    var back = root.querySelector('.rc-dot[data-ids="' + ids.join(',') + '"]') || root.querySelector('.rc-mspot[data-sid="' + ids[0] + '"]');
    if (back) back.focus({ preventScroll: true });
  }
  function closeSpot() {
    if (S.msheet && S.msheet.from && /^#sitio-/.test(location.hash)) { history.back(); return; }
    if (/^#sitio-/.test(location.hash)) history.replaceState(history.state, '', location.pathname + location.search);
    hideSpot();
  }
  function spotCard(m) {
    var y = m.date && typeof m.date.y === 'number' ? String(m.date.y) : T('Sin fecha', 'No date');
    return '<li><a class="rc-open rc-mcard" href="#' + esc(m.id) + '" data-id="' + esc(m.id) + '"><span class="rc-mpic">' + picture(m) + '</span>' +
      '<span class="rc-mtxt"><span class="rc-myear">' + esc(y) + (m.date && m.date.approx ? ' ~' : '') + '</span><span class="rc-mtitle">' + esc(m.title) + '</span>' +
      (m.place ? '<span class="rc-mplace">' + esc(m.place) + '</span>' : '') + '</span></a></li>';
  }
  function renderSpotSheet() {
    var X = S.msheet, d = spotSheetEl();
    if (!X) return;
    var spots = X.ids.map(function (id) { return S.spById[id]; }).filter(Boolean);
    var h = '<div class="rc-sbox"><div class="rc-shead"><p class="rc-skind">' + A.icon.pin + '<span>' + esc(T('Lugar', 'Place')) + '</span></p>' +
      '<button type="button" class="rc-x" data-act="mclose" aria-label="' + esc(T('Cerrar', 'Close')) + '">' + A.icon.close + '</button></div>';
    if (!spots.length) {
      d.innerHTML = h + '<h2 class="rc-stitle" id="rc-mst" tabindex="-1">' + esc(T('Ese lugar ya no está', 'That place is not here any more')) + '</h2></div>';
      return;
    }
    if (spots.length > 1) {
      // several places merged on the map, too close to part: pick one
      var counts = M.bySpot(mapList());
      d.innerHTML = h + '<h2 class="rc-stitle" id="rc-mst" tabindex="-1">' + esc(plural(spots.length, T('lugar', 'place'), T('lugares', 'places'))) + '</h2>' +
        '<ul class="rc-mspots">' + spots.map(function (sp) {
          var n = counts[sp.id] ? counts[sp.id].length : 0;
          return '<li><button type="button" class="rc-mspot" data-act="mpick" data-sid="' + esc(sp.id) + '"><span>' + esc(sp.name) + '</span><small>' + esc(plural(n, T('recuerdo', 'memory'), T('recuerdos', 'memories'))) + '</small></button></li>';
        }).join('') + '</ul></div>';
      return;
    }
    var sp = spots[0], list = M.spotOrder(M.bySpot(mapList())[sp.id] || [], X.order);
    var where = whereText(sp);
    h += '<h2 class="rc-stitle" id="rc-mst" tabindex="-1">' + esc(sp.name) + '</h2>' +
      '<p class="rc-when">' + esc([where, plural(list.length, T('recuerdo', 'memory'), T('recuerdos', 'memories'))].filter(Boolean).join(' · ')) + '</p>';
    if (X.msg) h += '<p class="fam-msg" role="status">' + esc(X.msg) + '</p>';
    if (list.length > 1) {
      h += '<div class="rc-kinds rc-morder" role="group" aria-label="' + esc(T('Orden', 'Order')) + '">' +
        '<button type="button" class="rc-kind" data-act="morder" data-v="new" aria-pressed="' + (X.order !== 'old') + '">' + esc(T('Más nuevos primero', 'Newest first')) + '</button>' +
        '<button type="button" class="rc-kind" data-act="morder" data-v="old" aria-pressed="' + (X.order === 'old') + '">' + esc(T('Más antiguos primero', 'Oldest first')) + '</button></div>';
    }
    if (C && nPlayable(list)) h += '<p class="rc-add">' + segBtn(nPlayable(list) === 1 ? T('Ver el video', 'Watch the video') : T('Ver seguido', 'Play all') + ' (' + nPlayable(list) + ')', ' data-src="spot" data-sid="' + esc(sp.id) + '"', 'fam-btn small rc-segbtn') + '</p>';
    h += list.length ? '<ul class="rc-mcards">' + list.map(spotCard).join('') + '</ul>'
      : '<p class="fam-empty">' + esc(T('Ningún recuerdo aquí con estos filtros.', 'No memory here with these filters.')) + '</p>';
    h += '<p class="rc-add"><a class="rc-plain" href="recuerdos.html?sitio=' + encodeURIComponent(sp.id) + '" data-act="msitio" data-sid="' + esc(sp.id) + '">' + A.icon.open +
      '<span>' + esc(T('Ver todos en la línea de tiempo', 'See them all on the timeline')) + '</span></a></p>';
    if (isAdmin()) h += spotAdminHtml(sp);
    d.innerHTML = h + '</div>';
  }
  function spotSheetClick(ev) {
    var a = ev.target.closest ? ev.target.closest('a.rc-open') : null;
    var plain = !(ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey || ev.button);
    if (a && plain) {
      var cid = a.getAttribute('data-id');
      if (!S.byId[cid]) return;
      ev.preventDefault();
      S.back = cid; S.fromPage = true;
      history.pushState({ rc: 1 }, '', location.pathname + location.search + '#' + cid);
      show(cid);
      return;
    }
    if (ev.target === msheet) { closeSpot(); return; }   // the backdrop
    var el = ev.target.closest ? ev.target.closest('[data-act]') : null;
    if (!el) return;
    var act = el.getAttribute('data-act'), X = S.msheet;
    if (!X) return;
    if (act === 'mclose') { closeSpot(); return; }
    if (act === 'seguido') { var ss = el.getAttribute('data-sid'); if (S.spById[ss]) openSeguido({ src: 'spot', spot: ss, seed: null }, true, el); return; }
    if (act === 'morder') { X.order = el.getAttribute('data-v') === 'old' ? 'old' : 'new'; renderSpotSheet(); var b = msheet.querySelector('[data-act="morder"][data-v="' + X.order + '"]'); if (b) b.focus(); return; }
    if (act === 'mpick') {
      X.ids = [el.getAttribute('data-sid')];
      if (/^#sitio-/.test(location.hash)) history.replaceState(history.state, '', location.pathname + location.search + '#sitio-' + X.ids[0]);
      renderSpotSheet(); var t = msheet.querySelector('#rc-mst'); if (t) t.focus();
      return;
    }
    if (act === 'msitio') {
      if (!plain) return;
      ev.preventDefault();
      var sid = el.getAttribute('data-sid');
      S.msheet = null;
      if (msheet.open) msheet.close();
      msheet.innerHTML = '';
      document.documentElement.classList.remove('rc-noscroll');
      S.view = 'list';
      S.f = { q: '', kind: '', person: '', place: '', tag: '', day: '', spot: sid };
      history.pushState({ rc: 1 }, '', location.pathname + E.writeQuery(S.f));
      renderAll(); window.scrollTo(0, 0);
      var h1 = root.querySelector('h1'); if (h1) { h1.setAttribute('tabindex', '-1'); h1.focus({ preventScroll: true }); }
      return;
    }
    spotAdminClick(act, el);
  }

  // ---- admins: the spots and which place texts they are ----
  var ADDRESS_NOTE = function () { return T('Usa la comuna o el pueblo, no la dirección: el mapa es para el lugar, no para la casa.', 'Use the town or the commune, not the address: the map is for the place, not the house.'); };
  function coordsText(sp) { return sp ? sp.lat + ', ' + sp.lng : ''; }
  function placesOf(id) { return Object.keys(S.places || {}).filter(function (k) { return (S.places[k] || []).indexOf(id) >= 0; }).sort(function (a, b) { return a.localeCompare(b, 'es'); }); }
  function spotAdminHtml(sp) {
    var X = S.msheet, E2 = X.edit;
    var h = '<section class="rc-madmin" aria-labelledby="rc-mah"><h3 class="rc-dsh" id="rc-mah">' + A.icon.edit + '<span>' + esc(T('Para administrar', 'For admins')) + '</span></h3>';
    var texts = placesOf(sp.id);
    if (texts.length) {
      h += '<p class="rc-mnote">' + esc(T('Estos textos de lugar de los recuerdos son este lugar:', 'These memories\' place texts are this place:')) + '</p><ul class="rc-mtexts">' + texts.map(function (t) {
        return '<li><span>' + esc(t) + '</span><button type="button" class="rc-plain" data-act="munplace" data-place="' + esc(t) + '">' + A.icon.clear + '<span>' + esc(T('Quitar', 'Remove')) + '</span></button></li>';
      }).join('') + '</ul>';
    }
    if (!E2) {
      return h + '<p class="rc-dacts"><button type="button" class="fam-btn small ghost" data-act="medit">' + A.icon.edit + '<span>' + esc(T('Cambiar nombre o coordenadas', 'Change name or coordinates')) + '</span></button>' +
        '<button type="button" class="fam-btn small ghost" data-act="mdel">' + A.icon.clear + '<span>' + esc(T('Borrar el lugar', 'Delete the place')) + '</span></button></p></section>';
    }
    return h + '<form class="rc-mform" data-act="medform"><label class="fam-label" for="rc-mename">' + esc(T('Nombre', 'Name')) + '</label>' +
      '<input class="fam-input" id="rc-mename" maxlength="60" value="' + esc(E2.name) + '" autocomplete="off">' +
      '<label class="fam-label" for="rc-mecoords">' + esc(T('Coordenadas (latitud, longitud)', 'Coordinates (latitude, longitude)')) + '</label>' +
      '<input class="fam-input" id="rc-mecoords" value="' + esc(E2.coords) + '" placeholder="-33.45, -70.66" inputmode="text" autocomplete="off" aria-describedby="rc-menote">' +
      '<p class="fam-note" id="rc-menote">' + esc(ADDRESS_NOTE()) + '</p>' +
      (E2.err ? '<p class="fam-msg err" role="alert">' + esc(E2.err) + '</p>' : '') +
      '<p class="rc-dacts"><button type="submit" class="fam-btn small"' + (E2.busy ? ' disabled' : '') + '>' + esc(T('Guardar', 'Save')) + '</button>' +
      '<button type="button" class="fam-btn small ghost" data-act="mecancel">' + esc(T('Cancelar', 'Cancel')) + '</button></p></form></section>';
  }
  /** After an admin's change: the list again (each memory's spots), then the page and the sheet. */
  function lugaresDone(text, then) {
    return api('GET', BASE).then(function (d) {
      take(d);
      if (S.view === 'mapa') { updateMapa(); }
      if (then) then();
      if (S.msheet) { S.msheet.msg = text; renderSpotSheet(); }
      S.mmsg = S.msheet ? null : text;
      var adm = document.getElementById('rc-madm'); if (adm) adm.outerHTML = unplacedHtml();
    }, function () { if (S.msheet) { S.msheet.msg = text; renderSpotSheet(); } });
  }
  function spotAdminClick(act, el) {
    var X = S.msheet, sp = X && S.spById[X.ids[0]];
    if (!sp) return;
    if (act === 'medit') { X.edit = { name: sp.name, coords: coordsText(sp), err: null, busy: 0 }; renderSpotSheet(); var i = msheet.querySelector('#rc-mename'); if (i) i.focus(); return; }
    if (act === 'mecancel') { X.edit = null; renderSpotSheet(); var b = msheet.querySelector('[data-act="medit"]'); if (b) b.focus(); return; }
    if (act === 'mdel') {
      if (!window.confirm(T('¿Borrar «' + sp.name + '» del mapa? Sus recuerdos quedan, sin lugar en el mapa. Se guarda una copia del archivo antes.', 'Delete “' + sp.name + '” from the map? Its memories stay, without a place on the map. A copy of the file is kept first.'))) return;
      api('DELETE', BASE + '/lugares/spots/' + encodeURIComponent(sp.id)).then(function () {
        lugaresDone(T('Borrado.', 'Deleted.'), function () { closeSpot(); });
      }, function (e) { X.msg = T('No se pudo borrar: ', 'It could not be deleted: ') + (e && e.message || ''); renderSpotSheet(); });
      return;
    }
    if (act === 'munplace') {
      var t = el.getAttribute('data-place') || '', cur = (S.places && S.places[t]) || [];
      api('PUT', BASE + '/lugares/places', { place: t, spots: cur.filter(function (x) { return x !== sp.id; }) }).then(function () {
        lugaresDone(T('Quitado: «' + t + '».', 'Removed: “' + t + '”.'));
      }, function (e) { X.msg = T('No se pudo quitar: ', 'It could not be removed: ') + (e && e.message || ''); renderSpotSheet(); });
    }
  }
  function spotSheetSubmit(form) {
    var X = S.msheet, sp = X && S.spById[X.ids[0]];
    if (!sp || !X.edit || form.getAttribute('data-act') !== 'medform') return;
    var name = (msheet.querySelector('#rc-mename') || {}).value || '', coords = (msheet.querySelector('#rc-mecoords') || {}).value || '';
    X.edit.name = name; X.edit.coords = coords;
    var c = M.parseCoords(coords);
    if (!name.trim()) { X.edit.err = T('Falta el nombre.', 'The name is missing.'); renderSpotSheet(); return; }
    if (!c) { X.edit.err = T('Las coordenadas son dos números, latitud (−90 a 90) y longitud (−180 a 180): «-33.45, -70.66».', 'The coordinates are two numbers, latitude (−90 to 90) and longitude (−180 to 180): “-33.45, -70.66”.'); renderSpotSheet(); return; }
    X.edit.busy = 1; X.edit.err = null; renderSpotSheet();
    api('PUT', BASE + '/lugares/spots/' + encodeURIComponent(sp.id), { name: name.trim(), lat: c.lat, lng: c.lng }).then(function () {
      X.edit = null;
      lugaresDone(T('Guardado.', 'Saved.'));
    }, function (e) { X.edit.busy = 0; X.edit.err = T('No se pudo guardar: ', 'It could not be saved: ') + (e && e.message || ''); renderSpotSheet(); });
  }
  // "Lugares sin ubicar (N)": the place texts no spot has yet, each with how many memories
  function unplacedHtml() {
    if (!isAdmin() || !M) return '';
    var list = M.unplaced(S.list || []), D = S.madm;
    var h = '<details class="rc-madm" id="rc-madm"' + (D || S.madmOpen ? ' open' : '') + '><summary data-act="madm"><span>' + esc(T('Lugares sin ubicar', 'Places not on the map') + ' (' + list.length + ')') + '</span></summary>' +
      '<div class="rc-madmbox"><p class="fam-note">' + esc(T('Los textos de lugar de los recuerdos que todavía no están en el mapa (de todos los recuerdos, también los apartados). Ubica cada uno en un lugar que ya está o en uno nuevo.', 'The memories\' place texts not on the map yet (of every memory, set apart or not). Put each on a place already there, or on a new one.')) + ' ' + esc(ADDRESS_NOTE()) + '</p>';
    if (S.mmsg) { h += '<p class="fam-msg" role="status">' + esc(S.mmsg) + '</p>'; S.mmsg = null; }
    if (!list.length) return h + '<p class="fam-empty">' + esc(T('Todos los lugares están en el mapa.', 'Every place is on the map.')) + '</p></div></details>';
    h += '<ul class="rc-mun">' + list.map(function (x, i) {
      var on = D && D.place === x.place;
      return '<li' + (on ? ' class="on"' : '') + '><div class="rc-munrow"><span class="rc-munt">' + esc(x.place) + ' <small>' + esc(plural(x.n, T('recuerdo', 'memory'), T('recuerdos', 'memories'))) + '</small></span>' +
        (on ? '' : '<button type="button" class="fam-btn small ghost" data-act="mplace" data-i="' + i + '" aria-label="' + esc(T('Ubicar', 'Place') + ': ' + x.place) + '">' + A.icon.pin + '<span>' + esc(T('Ubicar', 'Place it')) + '</span></button>') + '</div>' +
        (on ? placeFormHtml(D) : '') + '</li>';
    }).join('') + '</ul></div></details>';
    return h;
  }
  function placeFormHtml(D) {
    var q = E.fold(D.q), found = S.spots.filter(function (sp) { return D.pick.indexOf(sp.id) < 0 && (!q || E.fold(sp.name).indexOf(q) >= 0); }).slice(0, 8);
    var h = '<form class="rc-mform" data-act="massign"><fieldset><legend>' + esc(T('En un lugar que ya está', 'On a place already there')) + '</legend>';
    if (D.pick.length) {
      h += '<p class="rc-mpicked">' + D.pick.map(function (id) {
        var sp = S.spById[id];
        return '<button type="button" class="rc-chip linked" data-act="munpick" data-sid="' + esc(id) + '" aria-label="' + esc(T('Quitar ', 'Remove ') + (sp ? sp.name : id)) + '">' + esc(sp ? sp.name : id) + ' ×</button>';
      }).join('') + '</p>';
    }
    if (S.spots.length) {
      h += '<label class="fam-label" for="rc-mq">' + esc(T('Buscar un lugar por su nombre', 'Search a place by its name')) + '</label>' +
        '<input class="fam-input" id="rc-mq" data-act="mq" value="' + esc(D.q) + '" autocomplete="off" enterkeyhint="search">' +
        '<ul class="rc-mfound">' + found.map(function (sp) {
          return '<li><button type="button" class="rc-mspot" data-act="mpickadd" data-sid="' + esc(sp.id) + '"><span>' + esc(sp.name) + '</span><small>' + esc(whereText(sp) || coordsText(sp)) + '</small></button></li>';
        }).join('') + '</ul>' +
        '<p class="fam-note">' + esc(T('Puede ser más de uno (un viaje por dos pueblos).', 'It may be more than one (a trip through two towns).')) + '</p>';
    } else h += '<p class="fam-note">' + esc(T('Todavía no hay lugares: crea el primero abajo.', 'No places yet: make the first one below.')) + '</p>';
    h += '<p class="rc-dacts"><button type="submit" class="fam-btn small"' + (D.pick.length && !D.busy ? '' : ' disabled') + '>' + esc(T('Guardar', 'Save')) + '</button></p></fieldset></form>';
    h += '<form class="rc-mform" data-act="mnewform"><fieldset><legend>' + esc(T('O en un lugar nuevo', 'Or on a new place')) + '</legend>' +
      '<label class="fam-label" for="rc-mnname">' + esc(T('Nombre del lugar', 'Name of the place')) + '</label>' +
      '<input class="fam-input" id="rc-mnname" maxlength="60" value="' + esc(D.name) + '" autocomplete="off">' +
      '<label class="fam-label" for="rc-mncoords">' + esc(T('Coordenadas (latitud, longitud)', 'Coordinates (latitude, longitude)')) + '</label>' +
      '<input class="fam-input" id="rc-mncoords" value="' + esc(D.coords) + '" placeholder="-33.45, -70.66" autocomplete="off" aria-describedby="rc-mnnote">' +
      '<p class="fam-note" id="rc-mnnote">' + esc(ADDRESS_NOTE()) + ' ' + esc(T('Se copian de un mapa: «-33.45, -70.66».', 'Copy them from a map: “-33.45, -70.66”.')) + '</p>' +
      '<p class="rc-dacts"><button type="submit" class="fam-btn small"' + (D.busy ? ' disabled' : '') + '>' + esc(T('Crear y ubicar', 'Create and place')) + '</button></p></fieldset></form>';
    if (D.err) h += '<p class="fam-msg err" role="alert">' + esc(D.err) + '</p>';
    return h + '<p class="rc-dacts"><button type="button" class="fam-btn small ghost" data-act="mcancel">' + esc(T('Cancelar', 'Cancel')) + '</button></p>';
  }
  function rerenderUnplaced(focusSel) {
    var adm = document.getElementById('rc-madm');
    if (adm) adm.outerHTML = unplacedHtml();
    if (focusSel) { var el = root.querySelector(focusSel); if (el) { el.focus(); if (el.setSelectionRange && el.value) try { el.setSelectionRange(el.value.length, el.value.length); } catch (e) {} } }
  }
  function unplacedClick(act, el) {
    if (act === 'mplace') {
      var x = M.unplaced(S.list || [])[+el.getAttribute('data-i')];
      if (!x) return;
      S.madm = { place: x.place, q: '', pick: [], name: x.place.slice(0, 60), coords: '', err: null, busy: 0 };
      rerenderUnplaced(S.spots.length ? '#rc-mq' : '#rc-mncoords');
      return;
    }
    var D = S.madm;
    if (!D) return;
    if (act === 'mcancel') { S.madm = null; rerenderUnplaced(); return; }
    if (act === 'mpickadd') { var id = el.getAttribute('data-sid'); if (S.spById[id] && D.pick.indexOf(id) < 0) D.pick.push(id); D.q = ''; rerenderUnplaced('#rc-mq'); return; }
    if (act === 'munpick') { var rid = el.getAttribute('data-sid'); D.pick = D.pick.filter(function (x) { return x !== rid; }); rerenderUnplaced('#rc-mq'); }
  }
  function unplacedSubmit(form) {
    var D = S.madm, kind = form.getAttribute('data-act');
    if (!D || D.busy) return;
    var nm = document.getElementById('rc-mnname'), co = document.getElementById('rc-mncoords');
    if (nm) D.name = nm.value;
    if (co) D.coords = co.value;
    var req;
    if (kind === 'massign') {
      if (!D.pick.length) return;
      req = api('PUT', BASE + '/lugares/places', { place: D.place, spots: D.pick });
    } else if (kind === 'mnewform') {
      var c = M.parseCoords(D.coords);
      if (!String(D.name).trim()) { D.err = T('Falta el nombre del lugar.', 'The place\'s name is missing.'); rerenderUnplaced('#rc-mnname'); return; }
      if (!c) { D.err = T('Las coordenadas son dos números, latitud (−90 a 90) y longitud (−180 a 180): «-33.45, -70.66».', 'The coordinates are two numbers, latitude (−90 to 90) and longitude (−180 to 180): “-33.45, -70.66”.'); rerenderUnplaced('#rc-mncoords'); return; }
      req = api('POST', BASE + '/lugares/spots', { name: String(D.name).trim(), lat: c.lat, lng: c.lng, place: D.place });
    } else return;
    D.busy = 1; D.err = null; rerenderUnplaced();
    var place = D.place;
    req.then(function () {
      S.madm = null;
      lugaresDone(T('«' + place + '» está en el mapa.', '“' + place + '” is on the map.'));
    }, function (e) { D.busy = 0; D.err = T('No se pudo guardar: ', 'It could not be saved: ') + (e && e.message || ''); rerenderUnplaced(); });
  }

  // ---------------------------------------------------------------
  // The sheet: one memory
  // ---------------------------------------------------------------
  var sheet = null;
  function sheetEl() {
    if (sheet) return sheet;
    sheet = document.createElement('dialog');
    sheet.className = 'rc-sheet';
    sheet.id = 'rc-sheet';
    sheet.setAttribute('aria-labelledby', 'rc-st');
    document.body.appendChild(sheet);
    sheet.addEventListener('cancel', function (ev) { ev.preventDefault(); close(); });
    sheet.addEventListener('click', sheetClick);
    sheet.addEventListener('input', sheetInput);
    sheet.addEventListener('change', sheetInput);
    sheet.addEventListener('submit', function (ev) { ev.preventDefault(); });
    sheet.addEventListener('keydown', function (ev) { if (aform && aform.active()) aform.keydown(ev); });
    sheet.addEventListener('toggle', function (ev) { var t = ev.target; if (aform && t && t.getAttribute) aform.toggle(t); }, true);
    return sheet;
  }
  // "¿Nos ayudas?": the names nobody has confirmed, who else was in an album, a note
  function helpHtml(m) {
    var H = S.help && S.help.id === m.id ? S.help : null;
    if (H && H.sent) {
      return '<section class="rc-help" aria-labelledby="rc-hh"><h3 id="rc-hh">' + esc(T('¿Nos ayudas?', 'Can you help?')) + '</h3>' +
        '<p class="fam-msg rc-thanks" role="status">' + A.icon.check + '<span>' + esc(T('Gracias, un administrador lo revisará.', 'Thank you, an admin will review it.')) + '</span></p>' +
        '<button type="button" class="fam-btn small ghost" data-act="hagain">' + esc(T('Sugerir otra cosa', 'Suggest something else')) + '</button></section>';
    }
    if (H) return '<section class="rc-help" aria-labelledby="rc-hh"><h3 id="rc-hh">' + esc(T('¿Nos ayudas?', 'Can you help?')) + '</h3>' + panelHtml(H) + '</section>';
    var asks = '';
    if (m.kind === 'video') {
      (m.people || []).forEach(function (raw) {
        var p = E.personOf(raw);
        if (p.key && !p.unsure) return;
        asks += '<button type="button" class="rc-ask" data-act="who" data-name="' + esc(p.name) + '"' + (p.key ? ' data-key="' + esc(p.key) + '"' : '') + '>' + A.icon.ask +
          '<span>' + esc(T('¿Sabes quién es «' + p.name + '»?', 'Do you know who “' + p.name + '” is?')) + '</span></button>';
      });
    }
    if (m.kind === 'album') asks += '<button type="button" class="rc-ask" data-act="whoalbum">' + A.icon.people + '<span>' + esc(T('¿Quién más estaba?', 'Who else was there?')) + '</span></button>';
    asks += '<button type="button" class="rc-ask" data-act="note">' + A.icon.edit + '<span>' + esc(T('Corregir un dato', 'Correct a detail')) + '</span></button>';
    return '<section class="rc-help" aria-labelledby="rc-hh"><h3 id="rc-hh">' + esc(T('¿Nos ayudas?', 'Can you help?')) + '</h3>' +
      '<p class="rc-hnote">' + esc(T('¿Sabes quién es alguien, o ves un error en la fecha, el lugar u otra cosa? Avísanos en privado: solo lo ve un administrador, que lo revisa antes de cambiarlo.', 'Do you know who someone is, or see a mistake in the date, the place or something else? Tell us privately: only an admin sees it, and reviews it before it changes.')) + '</p>' +
      '<div class="rc-asks">' + asks + '</div></section>';
  }
  // A found person to pick (the tree and the roster): the family first, then the guests ("Invitados"), tagged
  function pickList(list, act) {
    var h = '', head = false;
    list.forEach(function (r) {
      if (r.guest && !head) { head = true; h += '<p class="rc-small rc-ghead">' + esc(T('Invitados', 'Guests')) + '</p>'; }
      var y = years(r), tag = r.guest ? '<span class="fam-guest">' + esc(T('invitado', 'guest')) + '</span> ' : '';
      h += '<button type="button" class="fam-mpick" data-act="' + act + '" data-key="' + esc(r.key) + '">' + esc(r.name) +
        '<small>' + tag + (esc([r.full && E.fold(r.full) !== E.fold(r.name) ? r.full : '', y].filter(Boolean).join(' · ')) || (tag ? '' : ' ')) + '</small></button>';
    });
    return h;
  }
  function resultsHtml(H) {
    if (H.searching) return '<p class="fam-note">' + esc(T('Buscando…', 'Searching…')) + '</p>';
    if (!H.results) return '';
    var h = '';
    if (H.noTree) h += '<p class="fam-note">' + esc(T('El árbol no está abierto ahora: se busca en la lista de la familia.', 'The family tree is not open now: searching the family roster.')) + '</p>';
    if (!H.results.length) return h + '<p class="fam-note">' + esc(T('Nadie con ese nombre.', 'Nobody with that name.')) + '</p>';
    return h + pickList(H.results, 'hpick');
  }
  function panelHtml(H) {
    var h = '';
    if (H.mode === 'note') {
      h += '<label class="rc-lbl" for="rc-hnote">' + esc(T('¿Qué hay que corregir? (solo lo ve un administrador)', 'What should be corrected? (only an admin sees it)')) + '</label>' +
        '<textarea id="rc-hnote" class="fam-input rc-ta" data-h="text" maxlength="300" rows="3" placeholder="' + esc(T('Por ejemplo: fue en el verano de 1995, en la casa del lago.', 'For example: it was the summer of 1995, at the lake house.')) + '">' + esc(H.text || '') + '</textarea>' +
        '<p class="fam-note" id="rc-hcount">' + esc(T((H.text || '').length + ' de 300', (H.text || '').length + ' of 300')) + '</p>' +
        '<div class="fam-row"><button type="button" class="fam-btn small" data-act="hsend"' + (H.busy ? ' disabled' : '') + '>' + esc(T('Enviar', 'Send')) + '</button>' +
        '<button type="button" class="fam-btn small ghost" data-act="hclose">' + esc(T('Cancelar', 'Cancel')) + '</button></div>';
    } else if (H.pick) {
      var y = years(H.pick);
      var who = H.pick.name + (H.pick.full && E.fold(H.pick.full) !== E.fold(H.pick.name) ? ' (' + H.pick.full + ')' : '') + (y ? ', ' + y : '');
      h += '<p class="rc-hq">' + esc(H.mode === 'album' ? T('Estaba en este álbum: ', 'Was in this album: ') : T('«' + H.name + '» es ', '“' + H.name + '” is ')) + '<b>' + esc(who) + '</b></p>' +
        '<div class="fam-row"><button type="button" class="fam-btn small" data-act="hsend"' + (H.busy ? ' disabled' : '') + '>' + esc(T('Enviar', 'Send')) + '</button>' +
        '<button type="button" class="fam-btn small ghost" data-act="hunpick">' + esc(T('Elegir otra persona', 'Pick someone else')) + '</button></div>';
    } else {
      h += '<p class="rc-hq">' + esc(H.mode === 'album' ? T('¿Quién más estaba en este álbum?', 'Who else was in this album?') : T('¿Quién es «' + H.name + '»?', 'Who is “' + H.name + '”?')) + '</p>' +
        '<label class="rc-lbl" for="rc-hfind">' + esc(T('Búscalo en el árbol o en la familia', 'Find them in the tree or the family')) + '</label>' +
        '<input id="rc-hfind" class="fam-input" type="search" data-h="q" value="' + esc(H.q || '') + '" autocomplete="off" placeholder="' + esc(T('Un nombre o un apodo', 'A name or a nickname')) + '">' +
        '<div class="fam-mres rc-hres" id="rc-hres" aria-live="polite">' + resultsHtml(H) + '</div>';
      if (H.mode === 'who') {
        h += '<label class="rc-lbl" for="rc-htext">' + esc(T('¿No está? Escribe quién es', 'Not there? Type who it is')) + '</label>' +
          '<div class="rc-hrow"><input id="rc-htext" class="fam-input" type="text" data-h="text" maxlength="60" value="' + esc(H.text || '') + '" autocomplete="off">' +
          '<button type="button" class="fam-btn small" data-act="hsendtext"' + (H.busy ? ' disabled' : '') + '>' + esc(T('Enviar', 'Send')) + '</button></div>';
      }
      h += '<div class="fam-row"><button type="button" class="fam-btn small ghost" data-act="hclose">' + esc(T('Cancelar', 'Cancel')) + '</button></div>';
    }
    if (H.err) h += '<p class="fam-msg err" role="alert">' + esc(H.err) + '</p>';
    return h;
  }
  // the name a saved clip gets: its title and year, without what a file name cannot hold
  function clipFileName(m) {
    var t = String(m.title || '').replace(/[\u0000-\u001f\u007f\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 90).replace(/^[. ]+|[. ]+$/g, '');
    var y = m.date && typeof m.date.y === 'number' ? ' (' + m.date.y + ')' : '';
    return (t || 'video') + y + '.mp4';
  }
  function sheetHtml(m) {
    if (S.edit && S.edit.id === m.id) return editHtml(m);
    if (m.kind === 'album' && aform && aform.active() && aform.id() === albumIdOf(m)) return albumFormSheet();
    var o = m.open || {};
    var h = '<div class="rc-sbox"><div class="rc-shead"><p class="rc-skind">' + kindBadge(m) +
      (m.kind === 'video' && o.tapeTitle ? '<span class="rc-stape">' + esc(o.tapeTitle + (o.count > 1 ? ' · ' + T(o.index + ' de ' + o.count, o.index + ' of ' + o.count) : '')) + '</span>' : '') + '</p>' +
      '<button type="button" class="rc-x" data-act="close" aria-label="' + esc(T('Cerrar', 'Close')) + '">' + A.icon.close + '</button></div>';
    if (m.kind === 'video' && localUrl(o.clip)) {
      // opened at a time ("se dice en 3:12"): the clip starts there (a media fragment, and currentTime once it loads)
      var st = S.startAt && S.startAt.id === m.id ? S.startAt.t : 0;
      h += '<div class="rc-player"><video controls playsinline preload="metadata"' + (localUrl(m.cover) ? ' poster="' + esc(m.cover) + '"' : '') +
        ' src="' + esc(o.clip + (st > 0 ? '#t=' + st : '')) + '" aria-label="' + esc(m.title) + '"></video></div>' +
        '<p class="rc-save"><a class="fam-btn small ghost" href="' + esc(o.clip) + '?descargar=1" download="' + esc(clipFileName(m)) + '">' + A.icon.download +
        '<span>' + esc(T('Descargar', 'Download')) + '</span></a></p>';
      var sat = saidAt(m);
      if (sat) h += saidHtml(m.id, sat, 'dseek', 'p');
    } else {
      h += '<div class="rc-spic">' + picture(m) + '</div>';
    }
    h += '<p class="rc-when">' + esc(whenWhere(m)) + '</p><h2 class="rc-stitle" id="rc-st" tabindex="-1">' + esc(m.title) + '</h2>';
    if (m.lead) h += '<p class="rc-stext">' + esc(m.lead) + '</p>';
    if (m.summary && m.kind !== 'video' && m.summary !== m.lead) h += '<p class="rc-stext">' + esc(m.summary) + '</p>';
    if ((m.people || []).length) h += '<p class="rc-people rc-speople">' + A.icon.people + m.people.map(chip).join('') + '</p>';
    if ((m.tags || []).length) h += '<p class="rc-tags">' + m.tags.map(function (t) { return '<span class="rc-tag">' + esc(t) + '</span>'; }).join('') + '</p>';
    if (m.kind === 'video') h += sheetDichos(m);
    if (m.kind === 'video') {
      if (o.prev || o.next) {
        h += '<div class="rc-nav">' +
          (o.prev && S.byId[o.prev] ? '<button type="button" class="fam-btn ghost" data-act="go" data-id="' + esc(o.prev) + '">' + A.icon.prev + '<span>' + esc(T('Momento anterior', 'Previous moment')) + '</span></button>' : '<span></span>') +
          (o.next && S.byId[o.next] ? '<button type="button" class="fam-btn ghost" data-act="go" data-id="' + esc(o.next) + '">' + '<span>' + esc(T('Momento siguiente', 'Next moment')) + '</span>' + A.icon.next + '</button>' : '<span></span>') + '</div>';
      }
      if (httpsUrl(o.google)) {
        h += '<div class="rc-tapebox"><a class="fam-btn rc-gp" href="' + esc(o.google) + '" target="_blank" rel="noopener noreferrer">' + A.icon.open +
          '<span>' + esc(T('Abrir la cinta en Google Fotos', 'Open the tape in Google Photos')) + '</span></a>' +
          '<p class="rc-from">' + esc(o.start > 0 ? T('desde ', 'from ') + E.clock(o.start) : T('desde el comienzo', 'from the start')) + '</p></div>';
      }
      h += '<p class="rc-tapeinfo">' + esc([o.tapeTitle, o.collection, E.clock(o.start) + (o.end !== null && o.end !== undefined ? ' – ' + E.clock(o.end) : '')].filter(Boolean).join(' · ')) + '</p>';
    } else if (m.kind === 'album') {
      if (httpsUrl(o.url)) {
        h += '<div class="rc-tapebox"><a class="fam-btn rc-gp" href="' + esc(o.url) + '" target="_blank" rel="noopener noreferrer"' +
          (/^[a-z0-9][a-z0-9_-]{0,39}$/.test(o.album || '') ? ' data-seen="recuerdos:album:' + o.album + '"' : '') + '>' + A.icon.open +
          '<span>' + esc(T('Abrir el álbum en Google Fotos', 'Open the album in Google Photos')) + '</span></a></div>';
      }
      h += albumBox(m);
    } else if (m.kind === 'recording' && sameSite(o.href)) {
      h += '<div class="rc-tapebox"><a class="fam-btn rc-gp" href="' + esc(o.href) + '">' + A.icon.recording +
        '<span>' + esc(o.media === 'video' ? T('Ver en Canciones y poemas', 'Watch in Songs & poems') : T('Escuchar en Canciones y poemas', 'Listen in Songs & poems')) + '</span></a></div>';
    }
    h += notasHtml(m) + helpHtml(m);
    h += circBox(m);
    if (m.kind === 'video' && isAdmin()) {
      h += '<div class="rc-adminbox"><button type="button" class="fam-btn small ghost" data-act="edit">' + A.icon.edit + '<span>' + esc(T('Editar este momento', 'Edit this moment')) + '</span></button>' +
        (S.edit && S.edit.err && S.edit.id === m.id ? '<p class="fam-msg err" role="alert">' + esc(S.edit.err) + '</p>' : '') + '</div>';
    }
    return h + '</div>';
  }
  // ---- Círculos (admins): which circles see this memory and why; put in by hand, take out ----
  function circBox(m) {
    if (!isAdmin() || LIMITED) return '';
    var C = S.circ && S.circ.id === m.id ? S.circ : null;
    var h = '<div class="rc-adminbox rc-circ"><p class="rc-circh">' + esc(T('Círculos', 'Circles')) + '</p>';
    if (!C) return h + '<button type="button" class="fam-btn small ghost" data-act="circ">' + esc(T('Quién lo ve (círculos)', 'Who sees it (circles)')) + '</button></div>';
    if (C.loading) return h + '<p class="rc-small">' + esc(T('Cargando…', 'Loading…')) + '</p></div>';
    if (C.err) return h + '<p class="fam-msg err" role="alert">' + esc(C.err) + '</p></div>';
    if (!C.circles.length) return h + '<p class="rc-small">' + esc(T('Todavía no hay círculos. Se crean en la página de inicio, en Ajustes.', 'No circles yet. They are made on the home page, in Settings.')) + '</p></div>';
    h += '<ul class="rc-circl">' + C.circles.map(function (c) {
      var w = C.memory[c.id] || {}, why = [];
      if (w.people && w.people.length) why.push(T('sale ', 'shows ') + w.people.join(', '));
      if (w.hand) why.push(T('puesto a mano', 'put in by hand'));
      if (w.album) why.push(T('álbum del círculo', 'the circle’s album'));
      var state = w.excluded ? T('Quitado', 'Taken out') : w.in ? T('Lo ve', 'Sees it') + (why.length ? ': ' + why.join(' · ') : '') : T('No lo ve', 'Does not see it');
      var btn = w.excluded ? ['circback', T('Volver a poner', 'Put back')] : w.in ? ['circout', T('Quitar', 'Take out')] : ['circin', T('Poner a mano', 'Put in by hand')];
      return '<li><span><b>' + esc(c.name) + '</b><small>' + esc(state) + '</small></span><button type="button" class="fam-btn small ghost" data-act="' + btn[0] + '" data-cid="' + esc(c.id) + '"' + (C.busy ? ' disabled' : '') + '>' + esc(btn[1]) + '</button></li>';
    }).join('') + '</ul>';
    return h + '</div>';
  }
  function circLoad(m) {
    S.circ = { id: m.id, loading: true };
    renderSheet();
    api('GET', '/api/family/circulos?memory=' + encodeURIComponent(m.id)).then(function (d) {
      if (!S.circ || S.circ.id !== m.id) return;
      S.circ = d && d.ok !== false && Array.isArray(d.circles) ? { id: m.id, circles: d.circles, memory: d.memory || {} }
        : { id: m.id, err: T('El archivo de los círculos no se puede leer: no se cambia nada desde aquí.', 'The circles file does not read: nothing is changed from here.') };
      renderSheet();
    }, function () { if (S.circ && S.circ.id === m.id) { S.circ = { id: m.id, err: T('No se pudo cargar. Inténtalo otra vez.', 'It could not be loaded. Try again.') }; renderSheet(); } });
  }
  function circClick(a, el, m) {
    if (a === 'circ') { circLoad(m); return true; }
    if (a !== 'circin' && a !== 'circout' && a !== 'circback') return false;
    var C = S.circ, cid = el.getAttribute('data-cid');
    if (!C || C.id !== m.id || C.busy || !isAdmin()) return true;
    var album = m.kind === 'album' ? albumIdOf(m) : null;
    var body = a === 'circout' ? { add: { exclude: [m.id] } } : a === 'circback' ? { remove: { exclude: [m.id] } }
      : album ? { add: { albums: [album] } } : { add: { include: [m.id] } };
    C.busy = true; renderSheet();
    api('PUT', '/api/family/circulos/' + encodeURIComponent(cid), body).then(function () { circLoad(m); }, function () {
      if (S.circ === C) { S.circ = { id: m.id, err: T('No se pudo guardar. Inténtalo otra vez.', 'It could not be saved. Try again.') }; renderSheet(); }
    });
    return true;
  }
  // ---- an album: who added it, its link's and cover's state, "Editar el álbum" ----
  function albumIdOf(m) { var id = m && m.open && m.open.album; return /^[a-z0-9][a-z0-9_-]{0,39}$/.test(id || '') ? id : null; }
  function albumBox(m) {
    var al = S.albums[albumIdOf(m)], h = '';
    if (S.amsg && S.amsg.id === m.id) h += '<p class="fam-msg rc-amsg" role="status">' + A.icon.check + '<span>' + esc(S.amsg.text) + '</span></p>';
    if (!al) return h;
    var AA = window.AlbumesArt;
    if (al.warn === 'private') h += '<p class="al-warn">' + AA.icon.warn + '<span>' + esc(T('Enlace de álbum (no compartido): quizás solo lo vea su dueño.', 'An album link (not a share link): maybe only its owner sees it.')) + '</span></p>';
    if (!al.cover && al.coverState === 'pending') h += '<p class="rc-small rc-apend">' + esc(T('Buscando la portada…', 'Fetching the cover…')) + '</p>';
    if (al.canEdit && !al.cover && al.coverState === 'failed') {
      h += '<p class="al-warn">' + AA.icon.warn + '<span>' + esc(al.coverReason === 'private' || al.coverReason === 'host'
        ? T('Sin portada: Google no la muestra (¿álbum privado?). Puedes subir una imagen en «Editar el álbum».', 'No cover: Google does not show it (a private album?). You can upload a picture in “Edit the album”.')
        : T('Sin portada todavía. Puedes subir una imagen en «Editar el álbum».', 'No cover yet. You can upload a picture in “Edit the album”.')) + '</span></p>';
    }
    if (al.addedBy) h += '<p class="rc-small rc-aby">' + esc(al.mine ? T('Lo agregaste tú', 'You added it') : T('Lo agregó ', 'Added by ') + AF.shortName(al.addedBy)) + '</p>';
    if (al.canEdit) h += '<div class="rc-adminbox"><button type="button" class="fam-btn small ghost" data-act="aedit">' + A.icon.edit + '<span>' + esc(T('Editar el álbum', 'Edit the album')) + '</span></button></div>';
    return h;
  }
  // the add sheet, or an album's editor: the form of js/albumes-form.js under the sheet's own head
  function albumFormSheet() {
    var isNew = aform.isNew();
    return '<div class="rc-sbox rc-albox"><div class="rc-shead"><p class="rc-skind">' + (isNew ? A.icon.plus : A.icon.edit) + '<span>' + esc(isNew ? T('Álbum nuevo', 'New album') : T('Editar el álbum', 'Edit the album')) + '</span></p>' +
      '<button type="button" class="rc-x" data-act="close" aria-label="' + esc(T('Cerrar', 'Close')) + '">' + A.icon.close + '</button></div>' + aform.html() + '</div>';
  }
  function renderSheet() {
    var m = S.byId[S.open], d = sheetEl();
    if (!m && !S.adding) return;
    var old = d.querySelector('video');
    if (old) { try { old.pause(); } catch (e) {} }
    var box = d.querySelector('.rc-sbox'), top = box ? box.scrollTop : 0;
    d.innerHTML = S.adding ? albumFormSheet() : sheetHtml(m);
    var nb = d.querySelector('.rc-sbox'); if (nb && top) nb.scrollTop = top;
    var v = d.querySelector('video');
    if (v) v.addEventListener('play', function () { seen('play', m.id); });
    var st = S.startAt;
    if (v && m && st && st.id === m.id && !st.done) {
      // once: started at the time tapped (the tap lets it play with sound)
      st.done = true;
      seek(v, st.t);
    }
  }
  /** Play the open video from t seconds into its clip. */
  function seek(v, t) {
    var go = function () { try { if (Math.abs(v.currentTime - t) > 0.5) v.currentTime = t; } catch (e) {} };
    if (v.readyState >= 1) go(); else v.addEventListener('loadedmetadata', go, { once: true });
    try { var p = v.play(); if (p && p.catch) p.catch(function () {}); } catch (e) {}
  }
  /** Open a memory. step: a move to the moment before or after (the address is replaced, not added to). */
  function show(id, step) {
    if (!S.byId[id]) return;
    if (S.open !== id || S.adding) { S.help = null; S.edit = null; S.dform = null; S.dmsg = null; if (aform) aform.stop(); }
    if (!S.nt || S.nt.id !== id) loadNotas(id);
    if (S.startAt && S.startAt.id !== id) S.startAt = null;
    S.adding = false;
    S.open = id;
    var d = sheetEl();
    renderSheet();
    if (step) history.replaceState(history.state, '', location.pathname + location.search + '#' + id);
    if (!d.open) { if (typeof d.showModal === 'function') d.showModal(); else d.setAttribute('open', ''); }
    document.documentElement.classList.add('rc-noscroll');
    var t = d.querySelector('#rc-st'); if (t) t.focus();
    d.scrollTop = 0;
    var box = d.querySelector('.rc-sbox'); if (box) box.scrollTop = 0;
    seen('memory', id);
  }
  /** The "Agregar un álbum" sheet (the address has #nuevo-album). */
  function showAdd() {
    if (!aform) return;
    S.open = null; S.help = null; S.edit = null; S.adding = true;
    aform.startNew();
    var d = sheetEl();
    renderSheet();
    if (!d.open) { if (typeof d.showModal === 'function') d.showModal(); else d.setAttribute('open', ''); }
    document.documentElement.classList.add('rc-noscroll');
    var box = d.querySelector('.rc-sbox'); if (box) box.scrollTop = 0;
    var f = d.querySelector('#al-f-link'); if (f) f.focus();
    if (!S.alLoaded && !LIMITED) loadAlbums();
  }
  function hide() {
    var d = sheet;
    var wasAdding = S.adding;
    S.open = null; S.help = null; S.edit = null; S.adding = false; S.amsg = null; S.startAt = null; S.dform = null; S.dmsg = null; S.nt = null; S.circ = null;
    stopDichos();
    if (aform) aform.stop();
    if (!d) return;
    var v = d.querySelector('video');
    if (v) { try { v.pause(); } catch (e) {} }
    if (d.open) { if (typeof d.close === 'function') d.close(); else d.removeAttribute('open'); }
    d.innerHTML = '';
    document.documentElement.classList.remove('rc-noscroll');
    // back to the card it came from
    var back = wasAdding ? root.querySelector('.rc-aladd') : S.back && ((S.msheet && msheet && msheet.querySelector('a.rc-open[data-id="' + S.back + '"]')) || root.querySelector('a.rc-open[data-id="' + S.back + '"]'));
    if (S.msheet || P) document.documentElement.classList.add('rc-noscroll');
    if (back) back.focus({ preventScroll: false });
  }
  // the close button, Escape, the backdrop: back in history when a card opened it here, else the address loses its #
  function close() {
    if (S.fromPage) { S.fromPage = false; history.back(); return; }
    history.replaceState(history.state, '', location.pathname + location.search);
    hide();
  }
  function fromHash() {
    var id = decodeURIComponent(location.hash.replace(/^#/, ''));
    // a spot's sheet on the map (#sitio-<id>[,<id>…]): it stays under a memory opened from it
    var sm = /^sitio-([a-z0-9-]{1,40}(?:,[a-z0-9-]{1,40}){0,40})$/.exec(id);
    if (sm && S.view === 'mapa' && S.list) {
      var sids = sm[1].split(',').filter(function (x) { return S.spById[x]; });
      if (sids.length && (!S.msheet || S.msheet.ids.join(',') !== sids.join(','))) openSpot(sids, true);
      if (S.msheet && !S.msheet.from) S.msheet.from = !!history.state;
    } else if (S.msheet && !(id && E.MEMORY_ID.test(id))) hideSpot();
    if (id === NEW_ALBUM && aform && S.sources.albumes) { if (!S.adding) showAdd(); return; }
    if (id && E.MEMORY_ID.test(id) && S.byId[id]) { if (S.open !== id || S.adding) show(id); editAfter(); return; }
    if (id && E.MEMORY_ID.test(id) && S.list) {
      // a link to a memory that is not here (any more): said once, the address cleaned
      history.replaceState(history.state, '', location.pathname + location.search);
      var it = document.getElementById('rc-items');
      if (it) it.insertAdjacentHTML('beforebegin', '<p class="fam-msg err rc-gone" role="alert">' + esc(T('Ese recuerdo ya no está.', 'That memory is not here any more.')) + '</p>');
    }
    S.fromPage = false;
    if (S.open || S.adding) hide();
  }

  // ---- "¿Nos ayudas?" ----
  var findTimer = null, findSeq = 0;
  function rerenderHelp(focusSel) {
    var m = S.byId[S.open], box = sheet && sheet.querySelector('.rc-help');
    if (!m || !box) return;
    box.outerHTML = helpHtml(m);
    if (focusSel) { var el = sheet.querySelector(focusSel); if (el) { el.focus(); if (el.setSelectionRange && el.value) try { el.setSelectionRange(el.value.length, el.value.length); } catch (e) {} } }
  }
  function find(H, after) {
    var q = String(H.q || '').trim(), seq = ++findSeq;
    if (!q) { H.results = null; H.searching = false; after(); return; }
    H.searching = true; after();
    api('GET', BASE + '/find?q=' + encodeURIComponent(q)).then(function (d) {
      if (seq !== findSeq) return;
      H.searching = false; H.noTree = d.tree === false; H.results = Array.isArray(d.results) ? d.results.filter(function (r) { return r && isPersonKey(r.key); }) : [];
      after();
    }, function () {
      if (seq !== findSeq) return;
      H.searching = false; H.results = []; H.err = T('No se pudo buscar. Inténtalo otra vez.', 'The search did not work. Try again.');
      after();
    });
  }
  function helpResults() { var b = sheet && sheet.querySelector('#rc-hres'); if (b && S.help) b.innerHTML = resultsHtml(S.help); }
  function sendHelp(kind, extra) {
    var H = S.help, m = S.byId[S.open];
    if (!H || !m || H.busy) return;
    var body = { memory: m.id, kind: kind };
    Object.keys(extra).forEach(function (k) { body[k] = extra[k]; });
    H.busy = true; H.err = null; rerenderHelp();
    api('POST', BASE + '/suggestions', body).then(function () {
      H.busy = false; H.sent = true; rerenderHelp('.rc-thanks');
      if (isAdmin()) S.nsug++;
    }, function (e) {
      H.busy = false;
      H.err = e && e.code === 'limit' ? T('Ya enviaste muchas sugerencias hoy. ¡Gracias! Puedes seguir mañana.', 'You have sent many suggestions today. Thank you! You can go on tomorrow.')
        : e && e.code === 'there' ? T('Esa persona ya está en el álbum.', 'That person is on the album already.')
        : T('No se pudo enviar: ', 'It could not be sent: ') + (e && e.message || '');
      rerenderHelp();
    });
  }
  function helpSend() {
    var H = S.help;
    if (!H) return;
    if (H.mode === 'note') {
      var t = String(H.text || '').trim();
      if (!t) { H.err = T('Escribe qué hay que corregir.', 'Write what should be corrected.'); rerenderHelp('#rc-hnote'); return; }
      return sendHelp('note', { text: t });
    }
    if (!H.pick) return;
    var who = refOf(H.pick.key);
    if (H.mode === 'album') return sendHelp('album', { who: who });
    var extra = { name: H.name, who: who };
    if (H.key) extra.key = H.key;
    sendHelp('person', extra);
  }
  function sheetInput(ev) {
    var t = ev.target;
    if (!t || !t.getAttribute) return;
    // the album form (js/albumes-form.js)
    if (aform && aform.active() && (t.hasAttribute('data-alf') || t.getAttribute('data-al') === 'upload')) {
      if (ev.type === 'input') aform.input(t); else aform.change(t);
      return;
    }
    var nn = t.getAttribute('data-n');
    if (nn && notasInput(t, nn)) return;
    var h = t.getAttribute('data-h');
    if (h && S.help) {
      var H = S.help;
      if (h === 'text') {
        H.text = t.value;
        var c = sheet.querySelector('#rc-hcount'); if (c) c.textContent = T(t.value.length + ' de 300', t.value.length + ' of 300');
      }
      if (h === 'q' && ev.type === 'input') {
        H.q = t.value; H.err = null;
        clearTimeout(findTimer);
        findTimer = setTimeout(function () { find(H, helpResults); }, 250);
      }
      return;
    }
    var f = t.getAttribute('data-f');
    if (f && S.edit) editField(t, f, ev.type);
    var dfl = t.getAttribute('data-df');
    if (dfl && S.dform) dformField(t, dfl);
  }
  function sheetClick(ev) {
    if (ev.target === sheet) { close(); return; }   // the backdrop
    var fel = ev.target.closest ? ev.target.closest('[data-al]') : null;
    if (fel && aform && fel.tagName !== 'INPUT' && aform.click(fel)) return;
    var link = ev.target.closest ? ev.target.closest('a[data-persona]') : null;
    if (link && !(ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.button)) {
      // a person on the sheet: their page, in place of the sheet (Back goes to where the sheet was opened from)
      ev.preventDefault();
      var key = link.getAttribute('data-persona');
      S.fromPage = false;
      hide();
      goPerson(key, true);
      return;
    }
    var el = ev.target.closest ? ev.target.closest('[data-act]') : null;
    if (!el) return;
    var a = el.getAttribute('data-act'), m = S.byId[S.open];
    if (a === 'close') { close(); return; }
    if (a === 'go') { var id = el.getAttribute('data-id'); if (S.byId[id]) show(id, true); return; }
    if (a === 'dseek') { var sv = sheet.querySelector('.rc-player video'), stt = +el.getAttribute('data-t'); if (sv && stt >= 0) seek(sv, stt); return; }
    if (!m) return;
    if (dformClick(a, el, m)) return;
    if (notasClick(a, el, m)) return;
    if (circClick(a, el, m)) return;
    if (a === 'who') { S.help = { id: m.id, mode: 'who', name: el.getAttribute('data-name') || '', key: el.getAttribute('data-key') || null, q: el.getAttribute('data-name') || '' }; rerenderHelp('#rc-hfind'); if (S.help.q) find(S.help, helpResults); return; }
    if (a === 'whoalbum') { S.help = { id: m.id, mode: 'album', q: '' }; rerenderHelp('#rc-hfind'); return; }
    if (a === 'note') { S.help = { id: m.id, mode: 'note', text: '' }; rerenderHelp('#rc-hnote'); return; }
    if (a === 'hclose' || a === 'hagain') { S.help = null; rerenderHelp(a === 'hagain' ? '.rc-ask' : '.rc-ask'); return; }
    if (a === 'hpick' && S.help) {
      var key = el.getAttribute('data-key');
      var r = (S.help.results || []).filter(function (x) { return x.key === key; })[0];
      if (r) { S.help.pick = r; S.help.err = null; rerenderHelp('[data-act="hsend"]'); }
      return;
    }
    if (a === 'hunpick' && S.help) { S.help.pick = null; rerenderHelp('#rc-hfind'); return; }
    if (a === 'hsend') { helpSend(); return; }
    if (a === 'hsendtext' && S.help) {
      var t = String(S.help.text || '').trim();
      if (!t) { S.help.err = T('Escribe quién es.', 'Type who it is.'); rerenderHelp('#rc-htext'); return; }
      var extra = { name: S.help.name, who: { text: t } };
      if (S.help.key) extra.key = S.help.key;
      sendHelp('person', extra);
      return;
    }
    if (a === 'aedit' && m.kind === 'album') {
      var al = S.albums[albumIdOf(m)];
      if (!al || !al.canEdit || !aform) return;
      S.help = null; S.amsg = null;
      aform.startEdit(al); renderSheet();
      var hd = sheet.querySelector('#rc-st'); if (hd) hd.focus();
      var sb = sheet.querySelector('.rc-sbox'); if (sb) sb.scrollTop = 0;
      return;
    }
    // ---- the admin's editor ----
    if (a === 'edit') { startEdit(m); return; }
    editClick(a, el, m);
  }

  // ---------------------------------------------------------------
  // "Lo que recuerda la familia": the family's own notes under a memory
  // (GET / POST notas/<memory id>, PUT / DELETE notas/<memory id>/<note id>;
  // vps/family-recuerdos.js). Seen by everyone at once, unlike a suggestion.
  // ---------------------------------------------------------------
  var NOTA_ID = /^[a-f0-9]{12}$/, NOTA_MAX = 1000;
  function cleanNotas(list) {
    return (Array.isArray(list) ? list : []).filter(function (x) { return x && NOTA_ID.test(x.id || '') && typeof x.text === 'string' && typeof x.at === 'string'; });
  }
  function takeNotas(n) {
    n = n && typeof n === 'object' ? n : {};
    var counts = {};
    if (n.counts && typeof n.counts === 'object') Object.keys(n.counts).forEach(function (k) { if (E.MEMORY_ID.test(k) && typeof n.counts[k] === 'number' && n.counts[k] > 0) counts[k] = Math.floor(n.counts[k]); });
    var latest = (Array.isArray(n.latest) ? n.latest : []).filter(function (x) { return x && E.MEMORY_ID.test(x.memory || '') && typeof x.text === 'string'; });
    S.notas = { counts: counts, latest: latest };
  }
  function dayText(iso) {
    var d = new Date(iso);
    return isNaN(d) ? '' : shortDay(iso) + ' ' + d.getFullYear();
  }
  /** On a card: how many notes the family wrote under it. */
  function ncountHtml(id) {
    var n = S.notas.counts[id] || 0;
    if (!n) return '';
    return '<span class="rc-ncount">' + A.icon.quote + '<span>' + esc(n === 1 ? T('1 recuerdo de la familia', '1 family memory') : T(n + ' recuerdos de la familia', n + ' family memories')) + '</span></span>';
  }
  function refreshCards(id) {
    Array.prototype.forEach.call(document.querySelectorAll('.rc-card[data-id="' + id + '"] .rc-body'), function (b) {
      var old = b.querySelector('.rc-ncount'); if (old) old.parentNode.removeChild(old);
      b.insertAdjacentHTML('beforeend', ncountHtml(id));
    });
  }
  /** The front's "Lo último que contó la familia": the latest few, of memories this page shows now. */
  function latestInner() {
    if (personPage() || colNow()) return '';
    var list = (S.notas.latest || []).filter(function (x) { var m = S.byId[x.memory]; return m && !E.isApart(m, S.on); }).slice(0, 4);
    if (!list.length) return '';
    return '<section class="rc-latest" aria-labelledby="rc-lh"><h2 class="rc-lh" id="rc-lh">' + A.icon.quote + '<span>' + esc(T('Lo último que contó la familia', 'What the family told lately')) + '</span></h2><ul>' +
      list.map(function (x) {
        var m = S.byId[x.memory];
        return '<li><a class="rc-open rc-lnote" href="#' + esc(m.id) + '" data-id="' + esc(m.id) + '"><span class="rc-ltext">«' + esc(x.text) + '»</span>' +
          '<span class="rc-lby">' + esc((x.by || '?') + ' · ' + m.title) + '</span></a></li>';
      }).join('') + '</ul></section>';
  }
  function latestHtml() { return '<div id="rc-latest">' + latestInner() + '</div>'; }
  function refreshLatest() { var b = document.getElementById('rc-latest'); if (b) b.innerHTML = latestInner(); }

  function loadNotas(id) {
    var N = S.nt = { id: id, list: null, loading: true };
    api('GET', BASE + '/notas/' + encodeURIComponent(id)).then(function (d) {
      if (S.nt !== N) return;
      N.loading = false; N.list = cleanNotas(d.notas); rerenderNotas();
    }, function () {
      if (S.nt !== N) return;
      N.loading = false; N.err = T('No se pudieron cargar los recuerdos de la familia.', 'The family\'s memories could not be loaded.'); rerenderNotas();
    });
  }
  function notaTime(x, m) {
    if (typeof x.t !== 'number' || !(x.t >= 0) || m.kind !== 'video' || !localUrl((m.open || {}).clip)) return '';
    var c = E.clock(Math.floor(x.t));
    return '<button type="button" class="rc-ntime" data-act="dseek" data-t="' + esc(String(x.t)) + '" aria-label="' + esc(T('Ver desde ' + c, 'Watch from ' + c)) + '">' + A.icon.play + '<span>' + esc(c) + '</span></button>';
  }
  function notaHtml(x, m) {
    var N = S.nt, h;
    if (N.edit && N.edit.id === x.id) {
      var D = N.edit;
      h = '<li class="rc-nota editing"><label class="rc-lbl" for="rc-netext">' + esc(T('Tu recuerdo', 'Your memory')) + '</label>' +
        '<textarea id="rc-netext" class="fam-input rc-ta" data-n="etext" maxlength="' + NOTA_MAX + '" rows="4">' + esc(D.text) + '</textarea>' +
        '<p class="fam-note" id="rc-necount">' + esc(T(D.text.length + ' de ' + NOTA_MAX, D.text.length + ' of ' + NOTA_MAX)) + '</p>';
      if (typeof x.t === 'number') h += '<label class="rc-echk"><input type="checkbox" data-n="ekeep"' + (D.keepT ? ' checked' : '') + '><span>' + esc(T('En el minuto ' + E.clock(Math.floor(x.t)) + ' del video', 'At ' + E.clock(Math.floor(x.t)) + ' in the video')) + '</span></label>';
      h += '<div class="fam-row"><button type="button" class="fam-btn small" data-act="nsave" data-id="' + esc(x.id) + '"' + (D.busy ? ' disabled' : '') + '>' + esc(T('Guardar', 'Save')) + '</button>' +
        '<button type="button" class="fam-btn small ghost" data-act="ncancel">' + esc(T('Cancelar', 'Cancel')) + '</button></div>' +
        (D.err ? '<p class="fam-msg err" role="alert">' + esc(D.err) + '</p>' : '') + '</li>';
      return h;
    }
    h = '<li class="rc-nota' + (x.hidden ? ' hidden-n' : '') + '" data-nota="' + esc(x.id) + '">' +
      '<p class="rc-nby"><b>' + esc(x.by || '?') + '</b><span> · <time datetime="' + esc(x.at) + '">' + esc(dayText(x.at)) + '</time>' + (x.edited ? esc(T(' · editado', ' · edited')) : '') + '</span>' +
      (x.hidden ? ' <span class="rc-nhid">' + esc(T('Oculto: solo lo ven los administradores', 'Hidden: only admins see it')) + '</span>' : '') + '</p>' +
      notaTime(x, m) + '<p class="rc-ntext">' + esc(x.text) + '</p>';
    if (N.del === x.id) {
      h += '<div class="rc-nacts" role="group"><span class="rc-nq">' + esc(x.mine ? T('¿Borrar tu recuerdo?', 'Delete your memory?') : T('¿Borrar este recuerdo?', 'Delete this memory?')) + '</span>' +
        '<button type="button" class="fam-btn small" data-act="ndelyes" data-id="' + esc(x.id) + '"' + (N.busy ? ' disabled' : '') + '>' + esc(T('Sí, borrar', 'Yes, delete')) + '</button>' +
        '<button type="button" class="fam-btn small ghost" data-act="ndelno">' + esc(T('No', 'No')) + '</button></div>';
    } else {
      var b = '';
      if (x.mine) b += '<button type="button" class="rc-nbtn" data-act="nedit" data-id="' + esc(x.id) + '">' + esc(T('Editar', 'Edit')) + '</button>';
      if (isAdmin() && !x.mine) b += '<button type="button" class="rc-nbtn" data-act="nhide" data-id="' + esc(x.id) + '"' + (N.busy ? ' disabled' : '') + '>' + esc(x.hidden ? T('Mostrar', 'Show') : T('Ocultar', 'Hide')) + '</button>';
      if (x.mine || isAdmin()) b += '<button type="button" class="rc-nbtn" data-act="ndel" data-id="' + esc(x.id) + '">' + esc(T('Borrar', 'Delete')) + '</button>';
      if (b) h += '<div class="rc-nacts">' + b + '</div>';
    }
    return h + '</li>';
  }
  function notasHtml(m) {
    var N = S.nt && S.nt.id === m.id ? S.nt : null;
    var h = '<section class="rc-notas" aria-labelledby="rc-nh"><h3 id="rc-nh">' + A.icon.quote + '<span>' + esc(T('Lo que recuerda la familia', 'What the family remembers')) + '</span></h3>';
    if (!N || N.loading) return h + '<p class="fam-note">' + esc(T('Cargando…', 'Loading…')) + '</p></section>';
    if (!N.list) {
      return h + '<p class="fam-msg err" role="alert">' + esc(N.err || '') + '</p><button type="button" class="fam-btn small ghost" data-act="nretry">' + esc(T('Intentar otra vez', 'Try again')) + '</button></section>';
    }
    if (N.list.length) h += '<ol class="rc-nlist">' + N.list.map(function (x) { return notaHtml(x, m); }).join('') + '</ol>';
    else h += '<p class="rc-hnote">' + esc(T('Nadie ha contado nada todavía. ¿Qué te acuerdas tú? Quién estaba, cómo se llamaba el perro, qué pasó después…', 'Nobody has told anything yet. What do you remember? Who was there, the dog\'s name, what happened next…')) + '</p>';
    if (N.msg) h += '<p class="fam-msg rc-thanks rc-nmsg" role="status" tabindex="-1">' + A.icon.check + '<span>' + esc(N.msg) + '</span></p>';
    if (N.err && !N.form) h += '<p class="fam-msg err" role="alert">' + esc(N.err) + '</p>';
    var F = N.form;
    if (F) {
      h += '<div class="rc-nform"><label class="rc-lbl" for="rc-ntext">' + esc(T('Cuenta tu recuerdo', 'Tell your memory')) + '</label>' +
        '<textarea id="rc-ntext" class="fam-input rc-ta" data-n="text" maxlength="' + NOTA_MAX + '" rows="4" placeholder="' + esc(T('Por ejemplo: ese perro se llamaba Canela. Ese día llovió toda la tarde.', 'For example: that dog was called Canela. It rained all afternoon that day.')) + '">' + esc(F.text) + '</textarea>' +
        '<p class="fam-note" id="rc-ncount">' + esc(T(F.text.length + ' de ' + NOTA_MAX, F.text.length + ' of ' + NOTA_MAX)) + '</p>';
      if (typeof F.t === 'number') h += '<label class="rc-echk"><input type="checkbox" data-n="uset"' + (F.useT ? ' checked' : '') + '><span>' + esc(T('En el minuto ' + E.clock(F.t) + ' del video', 'At ' + E.clock(F.t) + ' in the video')) + '</span></label>';
      h += '<p class="rc-small rc-nwho">' + esc(T('Lo verá toda la familia, con tu nombre.', 'The whole family will see it, with your name.')) + '</p>' +
        '<div class="fam-row"><button type="button" class="fam-btn small" data-act="nsend"' + (F.busy ? ' disabled' : '') + '>' + esc(T('Publicar', 'Post')) + '</button>' +
        '<button type="button" class="fam-btn small ghost" data-act="ncancel">' + esc(T('Cancelar', 'Cancel')) + '</button></div>' +
        (F.err ? '<p class="fam-msg err" role="alert">' + esc(F.err) + '</p>' : '') + '</div>';
    } else {
      h += '<button type="button" class="rc-ask rc-nadd" data-act="nadd">' + A.icon.plus + '<span>' + esc(T('Contar un recuerdo', 'Tell a memory')) + '</span></button>' +
        '<p class="rc-small rc-nwho">' + esc(T('Lo verá toda la familia.', 'The whole family will see it.')) + '</p>';
    }
    return h + '</section>';
  }
  function rerenderNotas(focusSel) {
    var m = S.byId[S.open], box = sheet && sheet.querySelector('.rc-notas');
    if (!m || !box) return;
    box.outerHTML = notasHtml(m);
    if (focusSel) { var el = sheet.querySelector(focusSel); if (el) { el.focus(); if (el.setSelectionRange && el.value) try { el.setSelectionRange(el.value.length, el.value.length); } catch (e) {} } }
  }
  /** After a write: the memory's notes as the server has them now, its card's count and the front's latest. */
  function notasCame(N, m, d) {
    N.list = cleanNotas(d.notas);
    if (typeof d.count === 'number') { if (d.count > 0) S.notas.counts[m.id] = d.count; else delete S.notas.counts[m.id]; }
    if (Array.isArray(d.latest)) takeNotas({ counts: S.notas.counts, latest: d.latest });
    refreshCards(m.id); refreshLatest();
  }
  function notaErr(e) {
    return e && e.code === 'limit' ? T('Ya contaste muchos recuerdos hoy. ¡Gracias! Puedes seguir mañana.', 'You have told many memories today. Thank you! You can go on tomorrow.')
      : e && e.code === 'full' ? T('Este recuerdo ya tiene demasiados comentarios.', 'This memory has too many notes already.')
      : T('No se pudo guardar: ', 'It could not be saved: ') + (e && e.message || '');
  }
  function notaWrite(method, url, body, N, m, done, fail) {
    api(method, url, body).then(function (d) { if (S.nt !== N) return; N.busy = false; notasCame(N, m, d); done(d); }, function (e) {
      if (S.nt !== N) return;
      N.busy = false; fail(e);
    });
  }
  /** The sheet's clicks for the notes; true when it was one of them. */
  function notasClick(a, el, m) {
    var N = S.nt && S.nt.id === m.id ? S.nt : null;
    if (a === 'nretry') { loadNotas(m.id); rerenderNotas(); return true; }
    if (!N || !N.list) return false;
    var id = el.getAttribute('data-id'), x = id ? N.list.filter(function (y) { return y.id === id; })[0] : null;
    var url = BASE + '/notas/' + encodeURIComponent(m.id) + (x ? '/' + encodeURIComponent(x.id) : '');
    if (a === 'nadd') {
      var at = m.kind === 'video' ? sheetTime() : 0;
      N.form = { text: '', t: at >= 1 ? Math.floor(at) : null, useT: true }; N.msg = null; N.err = null; N.edit = null; N.del = null;
      rerenderNotas('#rc-ntext'); return true;
    }
    if (a === 'ncancel') { var wasEdit = !!N.edit; N.form = null; N.edit = null; rerenderNotas(wasEdit ? '[data-nota] .rc-nbtn' : '.rc-nadd'); return true; }
    if (a === 'nsend' && N.form && !N.form.busy) {
      var F = N.form;
      if (!F.text.trim()) { F.err = T('Escribe tu recuerdo.', 'Write your memory.'); rerenderNotas('#rc-ntext'); return true; }
      var body = { text: F.text };
      if (typeof F.t === 'number' && F.useT) body.t = F.t;
      F.busy = true; F.err = null; rerenderNotas();
      notaWrite('POST', url, body, N, m, function () { N.form = null; N.msg = T('Gracias. Ya lo puede leer toda la familia.', 'Thank you. The whole family can read it now.'); rerenderNotas('.rc-nmsg'); },
        function (e) { F.busy = false; F.err = notaErr(e); rerenderNotas(); });
      return true;
    }
    if (a === 'ndelno') { var was = N.del; N.del = null; rerenderNotas(was ? '[data-nota="' + was + '"] [data-act="ndel"]' : null); return true; }
    if (!x) return /^n(edit|save|del|delyes|hide)$/.test(a);
    if (a === 'nedit') { N.edit = { id: x.id, text: x.text, keepT: typeof x.t === 'number' }; N.form = null; N.del = null; N.msg = null; N.err = null; rerenderNotas('#rc-netext'); return true; }
    if (a === 'nsave' && N.edit && !N.edit.busy) {
      var D = N.edit;
      if (!D.text.trim()) { D.err = T('Escribe tu recuerdo, o bórralo.', 'Write your memory, or delete it.'); rerenderNotas('#rc-netext'); return true; }
      var eb = { text: D.text };
      if (typeof x.t === 'number' && !D.keepT) eb.t = null;
      D.busy = true; D.err = null; rerenderNotas();
      notaWrite('PUT', url, eb, N, m, function () { N.edit = null; N.msg = T('Guardado.', 'Saved.'); rerenderNotas('.rc-nmsg'); },
        function (e) { D.busy = false; D.err = notaErr(e); rerenderNotas(); });
      return true;
    }
    if (a === 'ndel') { N.del = x.id; N.edit = null; N.msg = null; N.err = null; rerenderNotas('[data-act="ndelno"]'); return true; }
    if ((a === 'ndelyes' || a === 'nhide') && !N.busy) {
      N.busy = true; N.err = null; rerenderNotas();
      var hiding = a === 'nhide';
      notaWrite(hiding ? 'PUT' : 'DELETE', url, hiding ? { hidden: !x.hidden } : undefined, N, m, function () {
        N.del = null;
        N.msg = hiding ? (x.hidden ? T('Se ve otra vez.', 'It shows again.') : T('Oculto: ya no lo ve la familia.', 'Hidden: the family no longer sees it.')) : T('Borrado.', 'Deleted.');
        rerenderNotas('.rc-nmsg');
      }, function (e) { N.del = null; N.err = notaErr(e); rerenderNotas(); });
      return true;
    }
    return false;
  }
  /** The sheet's typing for the notes; true when it was theirs. */
  function notasInput(t, n) {
    var N = S.nt;
    if (!N) return true;
    if (n === 'text' && N.form) {
      N.form.text = t.value;
      if (N.form.err && t.value.trim()) { N.form.err = null; var fe = sheet.querySelector('.rc-nform .fam-msg.err'); if (fe) fe.parentNode.removeChild(fe); }
      var c = sheet.querySelector('#rc-ncount'); if (c) c.textContent = T(t.value.length + ' de ' + NOTA_MAX, t.value.length + ' of ' + NOTA_MAX); }
    if (n === 'uset' && N.form) N.form.useT = !!t.checked;
    if (n === 'etext' && N.edit) { N.edit.text = t.value; var c2 = sheet.querySelector('#rc-necount'); if (c2) c2.textContent = T(t.value.length + ' de ' + NOTA_MAX, t.value.length + ' of ' + NOTA_MAX); }
    if (n === 'ekeep' && N.edit) N.edit.keepT = !!t.checked;
    return true;
  }

  // ---------------------------------------------------------------
  // The admin's moment editor
  // ---------------------------------------------------------------
  function startEdit(m) {
    var seg = m.id.slice(2);
    S.edit = { id: m.id, loading: true };
    api('GET', BASE + '/moments/' + encodeURIComponent(seg)).then(function (d) {
      var mo = d.moment;
      if (!S.edit || S.edit.id !== m.id || !mo) return;
      var dt = mo.date || {};
      S.edit = {
        id: m.id, seg: seg,
        d: {
          title: mo.title || '', label: dt.label || '', y: dt.y || '', m: dt.m || '', dd: dt.d || '', approx: !!dt.approx,
          place: mo.place || '', summary: mo.summary || '', tags: (mo.tags || []).join(', '),
          bmode: !Array.isArray(mo.birthdayOf) ? 'auto' : mo.birthdayOf.length ? 'of' : 'none', bof: Array.isArray(mo.birthdayOf) ? mo.birthdayOf.slice() : [],
          people: (mo.people || []).map(function (p) { return { name: p.name || '', unsure: !!p.unsure, tree: p.tree || null, member: p.member || null, key: p.key || null, shown: p.shown || '', full: p.full || '', broken: !!p.broken }; })
        },
        link: null, q: '', results: null, text: ''
      };
      renderSheet();
      var f = sheet.querySelector('#rc-e-title'); if (f) f.focus();
    }, function (e) {
      if (S.edit) { S.edit = { id: m.id, err: T('No se pudo abrir el editor: ', 'The editor could not be opened: ') + (e && e.message || '') }; renderSheet(); }
    });
    renderSheet();
  }
  function personRow(p, i) {
    var linked = p.tree || p.member;
    var who = linked ? (p.broken ? T('vínculo roto', 'broken link') : T('vinculado: ', 'linked: ') + (p.shown || '') + (p.full && E.fold(p.full) !== E.fold(p.shown || '') ? ' (' + p.full + ')' : '')) : T('sin vincular', 'not linked');
    var linking = S.edit.link === i;
    return '<li class="rc-eperson' + (linking ? ' linking' : '') + '"><div class="rc-ewho"><b>' + esc(p.name || p.shown || '?') + '</b><small>' + esc(who) + '</small></div>' +
      '<label class="rc-echk"><input type="checkbox" data-f="unsure" data-i="' + i + '"' + (p.unsure ? ' checked' : '') + '> <span>' + esc(T('por confirmar', 'not confirmed')) + '</span></label>' +
      '<div class="rc-ebtns">' +
      '<button type="button" class="fam-btn small ghost" data-act="elink" data-i="' + i + '">' + esc(linked ? T('Cambiar', 'Change') : T('Vincular', 'Link')) + '</button>' +
      (linked ? '<button type="button" class="fam-btn small ghost" data-act="eunlink" data-i="' + i + '">' + esc(T('Desvincular', 'Unlink')) + '</button>' : '') +
      '<button type="button" class="fam-btn small danger" data-act="eremove" data-i="' + i + '" aria-label="' + esc(T('Quitar a ', 'Remove ') + (p.name || p.shown || '')) + '">' + esc(T('Quitar', 'Remove')) + '</button></div></li>';
  }
  function editFindHtml() {
    var X = S.edit;
    var linking = X.link !== null && X.link !== undefined && X.d.people[X.link];
    return '<div class="rc-efind"><label class="rc-lbl" for="rc-e-find">' + esc(linking ? T('Vincular a «' + (X.d.people[X.link].name || '?') + '» con: busca en el árbol o la familia', 'Link “' + (X.d.people[X.link].name || '?') + '” to: search the tree or the family') : T('Agregar a alguien del árbol o de la familia', 'Add someone from the tree or the family')) + '</label>' +
      '<input id="rc-e-find" class="fam-input" type="search" data-f="q" value="' + esc(X.q || '') + '" autocomplete="off" placeholder="' + esc(T('Un nombre o un apodo', 'A name or a nickname')) + '">' +
      '<div class="fam-mres" id="rc-e-res" aria-live="polite">' + editResults() + '</div>' +
      (linking ? '<button type="button" class="fam-btn small ghost" data-act="elinkcancel">' + esc(T('Cancelar el vínculo', 'Cancel linking')) + '</button>'
        : '<label class="rc-lbl" for="rc-e-text">' + esc(T('O agregar un nombre sin vincular', 'Or add a name without a link')) + '</label>' +
          '<div class="rc-hrow"><input id="rc-e-text" class="fam-input" type="text" data-f="text" maxlength="60" value="' + esc(X.text || '') + '" autocomplete="off">' +
          '<button type="button" class="fam-btn small ghost" data-act="eaddtext">' + esc(T('Agregar', 'Add')) + '</button></div>') + '</div>';
  }
  function editResults() {
    var X = S.edit;
    if (X.searching) return '<p class="fam-note">' + esc(T('Buscando…', 'Searching…')) + '</p>';
    if (!X.results) return '';
    if (!X.results.length) return '<p class="fam-note">' + esc(T('Nadie con ese nombre.', 'Nobody with that name.')) + '</p>';
    return pickList(X.results, 'epick');
  }
  function editHtml(m) {
    var X = S.edit;
    var h = '<div class="rc-sbox"><div class="rc-shead"><p class="rc-skind">' + A.icon.edit + '<span>' + esc(T('Editar el momento', 'Edit the moment')) + '</span></p>' +
      '<button type="button" class="rc-x" data-act="close" aria-label="' + esc(T('Cerrar', 'Close')) + '">' + A.icon.close + '</button></div>';
    h += '<h2 class="rc-stitle" id="rc-st" tabindex="-1">' + esc(m.title) + '</h2>';
    if (X.loading || !X.d) return h + (X.err ? '<p class="fam-msg err" role="alert">' + esc(X.err) + '</p>' : '<p class="fam-loading">' + esc(T('Cargando…', 'Loading…')) + '</p>') + '</div>';
    var D = X.d;
    var months = '<option value="">' + esc(T('(sin mes)', '(no month)')) + '</option>' + MONTHS.map(function (mn, i) { return '<option value="' + (i + 1) + '"' + (+D.m === i + 1 ? ' selected' : '') + '>' + esc(lang() === 'en' ? MONTHS_EN[i] : mn) + '</option>'; }).join('');
    h += '<form class="rc-edit" novalidate>' +
      '<label class="rc-lbl" for="rc-e-title">' + esc(T('Título (si no hay, se usa la primera frase del resumen)', 'Title (without one, the summary\'s first sentence)')) + '</label>' +
      '<input id="rc-e-title" class="fam-input" data-f="title" maxlength="100" value="' + esc(D.title) + '">' +
      '<fieldset class="rc-efs"><legend>' + esc(T('Fecha', 'Date')) + '</legend><div class="rc-edate">' +
      '<label><span>' + esc(T('Año', 'Year')) + '</span><input class="fam-input" id="rc-e-y" data-f="y" type="number" inputmode="numeric" min="1850" max="2100" value="' + esc(D.y) + '"></label>' +
      '<label><span>' + esc(T('Mes', 'Month')) + '</span><select class="fam-input" id="rc-e-m" data-f="m">' + months + '</select></label>' +
      '<label><span>' + esc(T('Día', 'Day')) + '</span><input class="fam-input" id="rc-e-d" data-f="dd" type="number" inputmode="numeric" min="1" max="31" value="' + esc(D.dd) + '"></label></div>' +
      '<label class="rc-echk"><input type="checkbox" data-f="approx"' + (D.approx ? ' checked' : '') + '> <span>' + esc(T('Aproximada («Hacia 1994»)', 'Approximate (“About 1994”)')) + '</span></label>' +
      '<label class="rc-lbl" for="rc-e-label">' + esc(T('Cómo decirla (opcional, p. ej. «Nochebuena de 1994»)', 'How to say it (optional, e.g. “Christmas Eve 1994”)')) + '</label>' +
      '<input id="rc-e-label" class="fam-input" data-f="label" maxlength="60" value="' + esc(D.label) + '"></fieldset>' +
      '<label class="rc-lbl" for="rc-e-place">' + esc(T('Lugar', 'Place')) + '</label>' +
      '<input id="rc-e-place" class="fam-input" data-f="place" maxlength="80" value="' + esc(D.place) + '">' +
      '<label class="rc-lbl" for="rc-e-summary">' + esc(T('Resumen', 'Summary')) + '</label>' +
      '<textarea id="rc-e-summary" class="fam-input rc-ta" data-f="summary" maxlength="3000" rows="5">' + esc(D.summary) + '</textarea>' +
      '<label class="rc-lbl" for="rc-e-tags">' + esc(T('Temas, separados por comas', 'Tags, separated by commas')) + '</label>' +
      '<input id="rc-e-tags" class="fam-input" data-f="tags" value="' + esc(D.tags) + '" autocomplete="off">' +
      '<fieldset class="rc-efs"><legend>' + esc(T('Personas', 'People')) + '</legend>' +
      (D.people.length ? '<ul class="rc-epeople">' + D.people.map(personRow).join('') + '</ul>' : '<p class="fam-note">' + esc(T('Nadie todavía.', 'Nobody yet.')) + '</p>') +
      editFindHtml() + '</fieldset>' + bdayEditHtml(D) +
      (X.err ? '<p class="fam-msg err" role="alert">' + esc(X.err) + '</p>' : '') +
      '<div class="fam-row rc-esave"><button type="button" class="fam-btn" data-act="esave"' + (X.busy ? ' disabled' : '') + '>' + esc(X.busy ? T('Guardando…', 'Saving…') : T('Guardar', 'Save')) + '</button>' +
      '<button type="button" class="fam-btn ghost" data-act="ecancel">' + esc(T('Cancelar', 'Cancel')) + '</button></div>' +
      '<p class="fam-note">' + esc(T('Se guarda en el archivo de la cinta; antes se guarda una copia del archivo anterior.', 'Saved in the tape\'s file; a copy of the file before is kept first.')) + '</p>' +
      '</form>';
    return h + '</div>';
  }
  // "Sus cumpleaños" on a person's page: by the rule (a birthday tag or title, near their birthday),
  // or an admin says whose birthday this moment is (birthdayOf), or that it is nobody's
  function bdayEditHtml(D) {
    var radio = function (v, es, en) {
      return '<label class="rc-echk"><input type="radio" name="rc-e-bmode" data-f="bmode" value="' + v + '"' + (D.bmode === v ? ' checked' : '') + '> <span>' + esc(T(es, en)) + '</span></label>';
    };
    var tree = D.people.filter(function (p) { return p.tree && !p.broken; });
    var h = '<fieldset class="rc-efs rc-ebday"><legend>' + esc(T('Cumpleaños', 'Birthday')) + '</legend>' +
      radio('auto', 'Automático (tema «cumpleaños» y la fecha cerca del cumpleaños de alguien del momento)', 'Automatic (a “cumpleaños” tag and the date near someone\'s birthday)') +
      radio('of', 'Es el cumpleaños de…', 'It is the birthday of…') +
      radio('none', 'No es el cumpleaños de nadie', 'It is nobody\'s birthday');
    if (D.bmode === 'of') {
      h += tree.length ? '<div class="rc-ebof">' + tree.map(function (p) {
        return '<label class="rc-echk"><input type="checkbox" data-f="bof" data-t="' + esc(p.tree) + '"' + (D.bof.indexOf(p.tree) >= 0 ? ' checked' : '') + '> <span>' + esc(p.shown || p.name || '?') + '</span></label>';
      }).join('') + '</div>' : '<p class="fam-note">' + esc(T('Primero vincula a la persona con el árbol (arriba).', 'First link the person to the family tree (above).')) + '</p>';
    }
    return h + '</fieldset>';
  }
  function editField(t, f, type) {
    var X = S.edit, D = X && X.d;
    if (!D) return;
    if (f === 'bmode') { if (t.checked && D.bmode !== t.value) { D.bmode = t.value; rerenderEdit('input[data-f="bmode"][value="' + t.value + '"]'); } return; }
    if (f === 'bof') {
      var id = t.getAttribute('data-t'), at = D.bof.indexOf(id);
      if (t.checked && at < 0) D.bof.push(id); else if (!t.checked && at >= 0) D.bof.splice(at, 1);
      return;
    }
    if (f === 'unsure') { var i = +t.getAttribute('data-i'); if (D.people[i]) D.people[i].unsure = t.checked; return; }
    if (f === 'approx') { D.approx = t.checked; return; }
    if (f === 'q') {
      if (type !== 'input') return;
      X.q = t.value;
      clearTimeout(findTimer);
      findTimer = setTimeout(function () {
        find(X, function () { var b = sheet && sheet.querySelector('#rc-e-res'); if (b) b.innerHTML = editResults(); });
      }, 250);
      return;
    }
    if (f === 'text') { X.text = t.value; return; }
    D[f] = t.value;
  }
  function rerenderEdit(focusSel) {
    renderSheet();
    if (focusSel) { var el = sheet.querySelector(focusSel); if (el) el.focus(); }
  }
  function editClick(a, el, m) {
    var X = S.edit;
    if (!X || !X.d) { if (a === 'ecancel') { S.edit = null; renderSheet(); } return; }
    var D = X.d, i = +el.getAttribute('data-i');
    if (a === 'ecancel') { S.edit = null; renderSheet(); var b = sheet.querySelector('[data-act="edit"]'); if (b) b.focus(); return; }
    if (a === 'eremove') { D.people.splice(i, 1); X.link = null; rerenderEdit('#rc-e-find'); return; }
    if (a === 'eunlink' && D.people[i]) {
      var p = D.people[i];
      if (!p.name) p.name = p.shown || '?';
      p.tree = null; p.member = null; p.key = null; p.shown = ''; p.full = ''; p.broken = false;
      rerenderEdit('[data-act="elink"][data-i="' + i + '"]'); return;
    }
    if (a === 'elink') { X.link = i; X.q = D.people[i] ? D.people[i].name : ''; X.results = null; rerenderEdit('#rc-e-find'); if (X.q) find(X, function () { var b = sheet.querySelector('#rc-e-res'); if (b) b.innerHTML = editResults(); }); return; }
    if (a === 'elinkcancel') { X.link = null; X.q = ''; X.results = null; rerenderEdit('#rc-e-find'); return; }
    if (a === 'epick') {
      var key = el.getAttribute('data-key');
      var r = (X.results || []).filter(function (x) { return x.key === key; })[0];
      if (!r) return;
      var ref = refOf(key);
      var dup = D.people.some(function (q, j) { return q.key === key && j !== X.link; });
      if (dup) { X.err = T('Esa persona ya está en el momento.', 'That person is in the moment already.'); rerenderEdit('#rc-e-find'); return; }
      var row = X.link !== null && X.link !== undefined && D.people[X.link] ? D.people[X.link] : null;
      if (!row) { row = { name: '', unsure: false }; D.people.push(row); }
      row.tree = ref.tree || null; row.member = ref.member || null; row.key = key; row.shown = r.name; row.full = r.full || ''; row.broken = false;
      if (!row.name) row.name = r.name;
      X.link = null; X.q = ''; X.results = null; X.err = null;
      rerenderEdit('#rc-e-find'); return;
    }
    if (a === 'eaddtext') {
      var t = String(X.text || '').trim();
      if (!t) return;
      D.people.push({ name: t.slice(0, 60), unsure: false, tree: null, member: null, key: null });
      X.text = '';
      rerenderEdit('#rc-e-text'); return;
    }
    if (a === 'esave') saveEdit(m);
  }
  function saveEdit(m) {
    var X = S.edit, D = X.d;
    if (X.busy) return;
    var num = function (v) { var n = parseInt(v, 10); return isFinite(n) && n > 0 ? n : null; };
    var y = num(D.y), mo = num(D.m), dd = num(D.dd);
    var body = {
      title: D.title, place: D.place, summary: D.summary,
      tags: String(D.tags || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean),
      date: y || mo || dd || D.label ? { y: y, m: mo, d: dd, approx: !!D.approx, label: D.label } : null,
      // whose birthday: the rule (null), nobody's ([]) or the tree people ticked who are still in the moment
      birthdayOf: D.bmode === 'none' ? [] : D.bmode === 'of' ? D.bof.filter(function (id) { return D.people.some(function (p) { return p.tree === id && !p.broken; }); }) : null,
      people: D.people.map(function (p) {
        if (p.tree) return p.unsure ? { name: p.name, tree: p.tree, unsure: true } : { name: p.name, tree: p.tree };
        if (p.member) return p.unsure ? { name: p.name, member: p.member, unsure: true } : { name: p.name, member: p.member };
        return p.unsure ? { name: p.name, unsure: true } : p.name;
      })
    };
    X.busy = true; X.err = null; renderSheet();
    api('PUT', BASE + '/moments/' + encodeURIComponent(X.seg), body).then(function (d) {
      if (d.persons) Object.keys(d.persons).forEach(function (k) { S.persons[k] = d.persons[k]; });
      if (d.memory && d.memory.id === m.id) {
        S.list = S.list.map(function (x) { return x.id === m.id ? d.memory : x; });
        S.byId[m.id] = d.memory;
      }
      S.edit = null;
      var keep = S.open;
      root.innerHTML = pageHtml();
      S.open = keep;
      renderSheet();
      var t = sheet.querySelector('#rc-st'); if (t) t.focus();
      var box = sheet.querySelector('.rc-adminbox');
      if (box) box.insertAdjacentHTML('beforeend', '<p class="fam-msg rc-saved" role="status">' + esc(T('Guardado.', 'Saved.')) + '</p>');
    }, function (e) {
      X.busy = false;
      X.err = T('No se pudo guardar: ', 'It could not be saved: ') + (e && e.message || '');
      renderSheet();
      var er = sheet.querySelector('.rc-edit .fam-msg.err'); if (er) er.scrollIntoView({ block: 'center' });
    });
  }

  // ---------------------------------------------------------------
  // Actions
  // ---------------------------------------------------------------
  function setLang(l) {
    if (!S.me || (l !== 'es' && l !== 'en') || S.me.lang === l) return;
    S.me.lang = l;
    if (typeof zsFamilySetMe === 'function') zsFamilySetMe(S.me);
    renderAll();
    api('PUT', '/api/me', { lang: l }).then(function () {}, function () {});
  }
  var qTimer = null;
  root.addEventListener('click', function (ev) {
    var plain = !(ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.button);
    var person = ev.target.closest ? ev.target.closest('a[data-persona]') : null;
    if (person && root.contains(person)) {
      if (!plain) return;
      ev.preventDefault();
      goPerson(person.getAttribute('data-persona'));
      return;
    }
    var open = ev.target.closest ? ev.target.closest('a.rc-open') : null;
    if (open && root.contains(open)) {
      // the address gets the memory's #, so Back closes it
      if (!plain) return;
      var cid = open.getAttribute('data-id');
      if (!S.byId[cid]) return;
      ev.preventDefault();
      S.back = cid;
      S.fromPage = true;
      history.pushState({ rc: 1 }, '', location.pathname + location.search + '#' + cid);
      show(cid);
      return;
    }
    var fel = ev.target.closest ? ev.target.closest('[data-al]') : null;
    if (fel && aadm && root.contains(fel) && aadm.click(fel)) return;
    var el = ev.target.closest ? ev.target.closest('[data-act]') : null;
    if (!el || !root.contains(el) || el.tagName === 'SELECT' || el.tagName === 'INPUT') return;
    var a = el.getAttribute('data-act'), v = el.getAttribute('data-v');
    if (a === 'aladd') {
      // the add sheet, with its own # so Back closes it
      if (!plain) return;
      ev.preventDefault();
      S.back = null; S.fromPage = true;
      history.pushState({ rc: 1 }, '', location.pathname + location.search + '#' + NEW_ALBUM);
      showAdd();
      return;
    }
    if (a === 'dicho') {
      // a time on a card: the moment's sheet, its clip playing from there (the address gets its #, so Back closes it)
      var did = el.getAttribute('data-id'), dt = +el.getAttribute('data-t');
      if (!S.byId[did] || !(dt >= 0)) return;
      S.back = did; S.fromPage = true;
      S.startAt = { id: did, t: dt, done: false };
      history.pushState({ rc: 1 }, '', location.pathname + location.search + '#' + did);
      show(did);
      return;
    }
    if (a === 'dichos') { if (!plain) return; ev.preventDefault(); goDichos(); return; }
    if (a === 'voces') { if (!plain || !V) return; ev.preventDefault(); goVoces(); return; }
    if (a === 'vrevview') { if (!plain || !V) return; ev.preventDefault(); goVoces(true); return; }
    if (a === 'vadm') { vAdminClick(el); return; }
    if (a === 'vplay') {
      if (!V) return;
      var vq = vQueueOf(el), vd = el.getAttribute('data-did');
      // the one playing now: a tap pauses it (or goes on)
      if (VP && VP.d && ((vd && VP.d.id === vd) || (!vd && VP.label === vq.label && VP.ids.join() === vq.ids.join()))) { vToggle(); return; }
      vPlay(vq.ids, vq.i, vq.label);
      return;
    }
    if (a === 'casas') { if (!plain) return; ev.preventDefault(); goCasas(); return; }
    if (a === 'colecciones') { if (!plain || !C) return; ev.preventDefault(); goColecciones(); return; }
    if (a === 'col') {
      // a collection: the timeline of its tag, with the collection's header
      if (!plain) return;
      ev.preventDefault();
      S.view = 'list';
      S.f = { q: '', kind: '', person: '', place: '', tag: el.getAttribute('data-tema') || '', day: '', spot: '' };
      history.pushState({ rc: 1 }, '', location.pathname + E.writeQuery(S.f));
      renderAll(); window.scrollTo(0, 0);
      var ch = root.querySelector('h1'); if (ch) { ch.setAttribute('tabindex', '-1'); ch.focus({ preventScroll: true }); }
      return;
    }
    if (a === 'seguido') {
      var src = el.getAttribute('data-src') === 'year' ? 'year' : 'list', sy = +el.getAttribute('data-y');
      openSeguido(src === 'year' ? { src: 'year', y: sy, seed: null } : { src: 'list', seed: null }, true, el);
      return;
    }
    if (a === 'mapa') { if (!plain || !M) return; ev.preventDefault(); goMapa(); return; }
    if (a === 'nospot') { S.f.spot = ''; update('#rc-q'); return; }
    if (a === 'mframe') {
      if ((v === 'mundo' ? 'mundo' : 'chile') === S.mf.frame) return;
      S.mf.frame = v === 'mundo' ? 'mundo' : 'chile';
      var mb = document.getElementById('rc-mapbox');
      if (mb) { mb.outerHTML = mapBoxHtml(); attachMap(); }
      update('[data-act="mframe"][data-v="' + S.mf.frame + '"]');
      return;
    }
    if (a === 'mzoom') { if (!MV) return; if (v === 'in') zoomBy(1.6); else if (v === 'out') zoomBy(1 / 1.6); else resetView(); return; }
    if (a === 'mlist') { var lsid = el.getAttribute('data-sid'); if (S.spById[lsid]) openSpot([lsid]); return; }
    if (a === 'mclear') { S.mf.from = null; S.mf.to = null; S.mf.person = ''; update('[data-act="mframe"][aria-pressed="true"]'); return; }
    if (a === 'mplace' || a === 'mcancel' || a === 'mpickadd' || a === 'munpick') { unplacedClick(a, el); return; }
    if (a === 'dplay') { playDicho(el); return; }
    if (a === 'dkind') { S.df.kind = v || ''; update('[data-act="dkind"][data-v="' + (v || '') + '"]'); return; }
    if (a === 'dedit') { editDicho(el.getAttribute('data-did')); return; }
    if (a === 'lang') return setLang(el.getAttribute('data-lang'));
    if (a === 'reload') return location.reload();
    if (a === 'everyone') { if (!plain) return; ev.preventDefault(); goPerson(''); return; }
    if (a === 'rename') {
      var rp = S.persons[S.f.person];
      if (!rp) return;
      S.rename = { key: S.f.person, value: rp.named || rp.name, busy: 0, err: null };
      renderAll();
      var ri = document.getElementById('rc-rname'); if (ri) { ri.focus(); ri.select(); }
      return;
    }
    if (a === 'hedit') {
      S.hist = { key: S.f.person, value: (S.historias[S.f.person] || {}).text || '', busy: 0, err: null };
      renderAll();
      var hi = document.getElementById('rc-htext'); if (hi) hi.focus();
      return;
    }
    if (a === 'hfix') { S.hfix = { key: S.f.person, text: '', busy: false, err: null }; renderAll(); var hf = document.getElementById('rc-hfixt'); if (hf) hf.focus(); return; }
    if (a === 'hfixno') { S.hfix = null; renderAll(); var hx = root.querySelector('.rc-hfixb'); if (hx) hx.focus(); return; }
    if (a === 'hcancel') { S.hist = null; renderAll(); var hb = root.querySelector('.rc-hedit'); if (hb) hb.focus(); return; }
    if (a === 'hpublish') { var hh = S.historias[S.f.person]; if (hh) saveHistoria(hh.text, false); return; }
    if (a === 'rcancel') { S.rename = null; renderAll(); var rb = root.querySelector('.rc-rename'); if (rb) rb.focus(); return; }
    if (a === 'rclear') return saveName('');
    if (a === 'queue') { if (!plain) return; ev.preventDefault(); goQueue(); return; }
    if (a === 'sapprove') return act(el.getAttribute('data-sid'), 'approve');
    if (a === 'sdismiss') return act(el.getAttribute('data-sid'), 'dismiss');
    if (a === 'snote') return act(el.getAttribute('data-sid'), 'note');
    if (a === 'kind') { S.f.kind = v || ''; update('[data-act="kind"][data-v="' + (v || '') + '"]'); return; }
    if (a === 'noday') { S.f.day = ''; update('#rc-q'); return; }
    if (a === 'dclear') { S.df = { kind: '', who: '' }; update('[data-act="dkind"][data-v=""]'); return; }
    if (a === 'clear') {
      var wasPerson = isPersonKey(S.f.person) || !!colNow();
      S.f = { q: '', kind: '', person: '', place: '', tag: '', day: '', spot: '' };
      if (wasPerson) { renderAll(); writeAddress(); var q0 = document.getElementById('rc-q'); if (q0) q0.focus(); return; }
      var q = document.getElementById('rc-q'); if (q) q.value = '';
      update('#rc-q'); return;
    }
    if (a === 'jump') {
      var sec = document.getElementById(v);
      if (sec) { sec.scrollIntoView({ block: 'start' }); var hd = sec.querySelector('h2'); if (hd) { hd.setAttribute('tabindex', '-1'); hd.focus({ preventScroll: true }); } }
      return;
    }
  });
  root.addEventListener('input', function (ev) {
    var t = ev.target;
    if (t && t.getAttribute && t.getAttribute('data-act') === 'mq' && S.madm) {
      S.madm.q = t.value;
      var nm = document.getElementById('rc-mnname'), co = document.getElementById('rc-mncoords');
      if (nm) S.madm.name = nm.value;
      if (co) S.madm.coords = co.value;
      rerenderUnplaced('#rc-mq');
      return;
    }
    if (t && t.id === 'rc-hfixt' && S.hfix) { S.hfix.text = t.value; return; }
    if (!t || t.getAttribute('data-act') !== 'q') return;
    S.f.q = t.value;
    clearTimeout(qTimer);
    qTimer = setTimeout(function () { update(); }, 120);
  });
  root.addEventListener('change', function (ev) {
    var t = ev.target;
    if (!t || !t.getAttribute) return;
    var a = t.getAttribute('data-act');
    if (a === 'person') {
      // a person's page, or everyone's: the header changes with it
      S.f.person = t.value;
      renderAll(); writeAddress();
      var sel = document.getElementById('rc-person'); if (sel) sel.focus();
      return;
    }
    if (a === 'tag' && C) {
      // a collection's header comes and goes with the tag: the page again
      S.f.tag = t.value;
      renderAll(); writeAddress();
      var ts = document.getElementById('rc-tag'); if (ts) ts.focus();
      return;
    }
    if (a === 'place' || a === 'tag') { S.f[a] = t.value; update('#rc-' + a); return; }
    if (a === 'dwho') { S.df.who = t.value; update('#rc-dwho'); return; }
    if (a === 'mfrom' || a === 'mto') {
      var dv = /^\d{4}$/.test(t.value) ? +t.value : null;
      S.mf[a === 'mfrom' ? 'from' : 'to'] = dv;
      if (S.mf.from != null && S.mf.to != null && S.mf.from > S.mf.to) { var sw = S.mf.from; S.mf.from = S.mf.to; S.mf.to = sw; }
      update('#rc-' + a); return;
    }
    if (a === 'mperson') { S.mf.person = E.PERSON_KEY.test(t.value) ? t.value : ''; update('#rc-mperson'); return; }
    if (a === 'aparte') {
      var g = t.getAttribute('data-g');
      if (!E.isGroup(g)) return;
      S.on = E.groups(S.on.filter(function (x) { return x !== g; }).concat(t.checked ? [g] : []));
      E.apartStore(window.localStorage, S.me && S.me.id, S.on);
      update();
      return;
    }
    if (a === 'year' && t.value) {
      var sec = document.getElementById('rc-y-' + t.value);
      if (sec) { sec.scrollIntoView({ block: 'start' }); var hd = sec.querySelector('h3'); if (hd) { hd.setAttribute('tabindex', '-1'); hd.focus({ preventScroll: true }); } }
      t.value = '';
    }
  });
  root.addEventListener('toggle', function (ev) {
    var t = ev.target;
    if (t && t.id === 'rc-madm') { S.madmOpen = t.open; if (!t.open) S.madm = null; return; }
    if (aadm && t && t.getAttribute) aadm.toggle(t);
  }, true);
  root.addEventListener('submit', function (ev) {
    var f = ev.target;
    if (f && (f.getAttribute('data-act') === 'massign' || f.getAttribute('data-act') === 'mnewform')) { ev.preventDefault(); unplacedSubmit(f); return; }
    if (f && f.getAttribute('data-act') === 'hsave') {
      ev.preventDefault();
      var ht = document.getElementById('rc-htext');
      saveHistoria(ht ? ht.value : '', !ev.submitter || ev.submitter.getAttribute('data-draft') !== '0');
      return;
    }
    if (f && f.getAttribute('data-act') === 'hfixsend') { ev.preventDefault(); sendHistoriaFix(); return; }
    if (!f || f.getAttribute('data-act') !== 'rsave') return;
    ev.preventDefault();
    var i = document.getElementById('rc-rname');
    saveName(i ? i.value : '');
  });
  root.addEventListener('keydown', function (ev) {
    if (ev.key === 'Enter' && ev.target && ev.target.id === 'rc-q') { ev.preventDefault(); clearTimeout(qTimer); update(); ev.target.blur(); }
  });
  // Back and Forward: the address's filters and view, then its # (a memory, or none)
  function fromAddress() {
    var f = E.readQuery(location.search), view = readView();
    var df = readDf(), mf = readMf();
    var same = view === S.view && ['q', 'kind', 'person', 'place', 'tag', 'day', 'spot'].every(function (k) { return String(f[k] || '') === String(S.f[k] || ''); }) &&
      df.kind === S.df.kind && df.who === S.df.who && readRev() === !!S.vrevView &&
      (view !== 'mapa' || (mf.frame === S.mf.frame && mf.from === S.mf.from && mf.to === S.mf.to && mf.person === S.mf.person));
    if (P && !readSeg().on) hidePlayer();
    if (!same && S.list) {
      S.f = f; S.view = view; S.df = df; S.vrevView = readRev();
      if (view === 'mapa') S.mf = mf;
      if (S.msheet) hideSpot();
      if (S.open || S.adding) hide();
      renderAll();
      if (view === 'queue') loadQueue();
    }
    fromHash();
    seguidoFromAddress();
  }
  function readView() {
    if (isAdmin() && /[?&]sugerencias=1(?:&|$)/.test(location.search)) return 'queue';
    if (M && /[?&]mapa=1(?:&|$)/.test(location.search)) return 'mapa';
    if (/[?&]casas=1(?:&|$)/.test(location.search)) return 'casas';
    if (C && /[?&]colecciones=1(?:&|$)/.test(location.search)) return 'colecciones';
    if (V && /[?&]voces=1(?:&|$)/.test(location.search)) return 'voces';
    return /[?&]dichos=1(?:&|$)/.test(location.search) ? 'dichos' : 'list';
  }
  /** Voces' "Por revisar" (admins): ?voces=1&revisar=1. */
  function readRev() { return isAdmin() && /[?&]voces=1(?:&|$)/.test(location.search) && /[?&]revisar=1(?:&|$)/.test(location.search); }
  /** The dichos view's filters from the address: ?clase=<kind>&quien=<a person's key or a name>. */
  function readDf() {
    var p = new URLSearchParams(location.search.replace(/^\?/, ''));
    var k = p.get('clase') || '';
    return { kind: Object.prototype.hasOwnProperty.call(E.DICHO_KINDS, k) && k !== 'voz' ? k : '', who: (p.get('quien') || '').slice(0, 80) };
  }
  window.addEventListener('popstate', fromAddress);
  window.addEventListener('hashchange', fromHash);

  function take(d) {
    S.list = Array.isArray(d.memories) ? d.memories.filter(function (m) { return m && E.MEMORY_ID.test(m.id || '') && E.KINDS.indexOf(m.kind) >= 0; }) : [];
    S.byId = {};
    S.list.forEach(function (m) { S.byId[m.id] = m; });
    S.persons = d.persons && typeof d.persons === 'object' ? d.persons : {};
    S.sources = d.sources || {};
    S.historias = d.historias && typeof d.historias === 'object' ? d.historias : {};
    S.aparte = (Array.isArray(d.aparte) ? d.aparte : []).filter(function (g) { return g && E.isGroup(g.id) && typeof g.n === 'number' && g.n > 0; })
      .map(function (g) { var c = E.APARTE[g.id]; return { id: g.id, es: c.es, en: c.en, n: Math.floor(g.n) }; });
    if (typeof d.suggestions === 'number') S.nsug = d.suggestions;
    S.dichos = (Array.isArray(d.dichos) ? d.dichos : []).filter(function (x) {
      return x && /^[a-z0-9-]{1,40}$/.test(x.id || '') && E.MEMORY_ID.test(x.memory || '') && Object.prototype.hasOwnProperty.call(E.DICHO_KINDS, x.kind) &&
        typeof x.t0 === 'number' && typeof x.t1 === 'number' && x.t1 > x.t0;
    });
    S.dById = {};
    S.dichos.forEach(function (x) { S.dById[x.id] = x; });
    var lug = d.lugares && typeof d.lugares === 'object' ? d.lugares : {};
    S.spots = (Array.isArray(lug.spots) ? lug.spots : []).filter(spotOk);
    S.spById = {};
    S.spots.forEach(function (x) { S.spById[x.id] = x; });
    S.places = lug.places && typeof lug.places === 'object' ? lug.places : null;
    takeNotas(d.notas);
    S.casas = (Array.isArray(d.casas) ? d.casas : []).filter(function (c) { return c && typeof c.text === 'string' && Array.isArray(c.photos); });
    S.col = d.colecciones && d.colecciones.temas && typeof d.colecciones.temas === 'object' ? { temas: d.colecciones.temas } : { temas: {} };
  }
  function load() {
    oldAlbumAddress();
    // the albums' own view (who may edit, covers on their way) comes alongside; asking for it also
    // starts fetching the covers of albums written by hand
    var albums = AF && !LIMITED ? loadAlbums() : null;
    api('GET', BASE).then(function (d) {
      S.loading = false;
      take(d);
      if (albums) syncCovers(true);
      renderAll();
      storyPerson();
      if (S.view === 'queue') loadQueue();
      fromHash();
      seguidoFromAddress();
    }, function () { S.loading = false; S.err = 1; renderAll(); });
  }

  // ---------------------------------------------------------------
  // The albums (vps/family-albums.js; the form: js/albumes-form.js)
  // ---------------------------------------------------------------
  var aform = AF && AF.create({
    T: T, esc: esc, lang: lang, heading: 'h2', headingId: 'rc-st',
    root: function () { return sheet; }, render: function () { renderSheet(); },
    people: function () { return S.alPeople; }, isAdmin: isAdmin,
    onSaved: function (album, isNew, text) {
      var id = 'a-' + (album && album.id);
      reloadAll().then(function () {
        if (!S.byId[id]) { close(); renderAll(); return; }
        S.amsg = { id: id, text: text };
        if (isNew) {
          // the new album's sheet, in place of the add sheet (the same step in history)
          S.adding = false;
          renderAll();
          S.back = id;
          history.replaceState(history.state, '', location.pathname + location.search + '#' + id);
          show(id);
        } else {
          renderAll();   // the timeline (its card changed) and the sheet
          var b = sheet && sheet.querySelector('[data-act="aedit"]'); if (b) b.focus();
        }
      });
    },
    onDeleted: function (id, text) {
      close();
      S.pmsg = text;
      reloadAll().then(function () { renderAll(); });
    },
    onCancel: function () {
      if (S.adding) { close(); return; }
      renderSheet();
      var b = sheet && sheet.querySelector('[data-act="aedit"]'); if (b) b.focus();
    },
    onAlbum: function (album) { if (album && album.id) { S.albums[album.id] = album; syncCovers(); } }
  });
  var aadm = AF && AF.admin({
    T: T, esc: esc, lang: lang, render: function () { renderAll(); },
    onPending: function (ids) { S.alPending = ids; S.alPolls = 0; pollAlbums(); },
    onRestored: function (album, text) { S.pmsg = text; reloadAll().then(function () { renderAll(); }); }
  });
  function albumAdmin() {
    if (!aadm || !isAdmin() || !S.sources.albumes) return '';
    return '<div class="rc-aladmin">' + aadm.html(T('Administrar los álbumes', 'Manage the albums')) + '</div>';
  }
  function takeAlbums(d) {
    S.albums = {};
    (Array.isArray(d.albums) ? d.albums : []).forEach(function (a) { if (a && /^[a-z0-9][a-z0-9_-]{0,39}$/.test(a.id || '')) S.albums[a.id] = a; });
    S.alPeople = Array.isArray(d.people) ? d.people : [];
    S.alPending = Array.isArray(d.pending) ? d.pending : [];
    S.alLoaded = true;
  }
  function loadAlbums() {
    return AF.api('GET', ALBUMS).then(function (d) {
      takeAlbums(d);
      if (S.list) syncCovers();
      if (S.adding && aform.active()) renderSheet();   // the roster for "quiénes estaban" came
      editAfter();
      pollAlbums();
    }, function () {});
  }
  /** The albums' covers on the timeline as they are now (one may have just come). */
  function syncCovers(quiet) {
    var changed = false;
    Object.keys(S.albums).forEach(function (id) {
      var a = S.albums[id], m = S.byId['a-' + id];
      if (!m || (m.cover || null) === (a.cover || null)) return;
      m.cover = a.cover || null; changed = true;
    });
    if (quiet) return;
    if (changed && S.list && S.view === 'list') update();
    if (S.open && !S.adding && S.byId[S.open] && S.byId[S.open].kind === 'album') {
      if (aform.active()) aform.setAlbum(S.albums[albumIdOf(S.byId[S.open])]);
      else if (!S.help) renderSheet();
    }
  }
  // covers fetched in the background: look again a few times while some are on their way
  var pollTimer = null;
  function pollAlbums() {
    clearTimeout(pollTimer);
    if (!S.alPending.length) { S.alPolls = 0; return; }
    if (S.alPolls >= 8) return;
    S.alPolls++;
    pollTimer = setTimeout(function () {
      AF.api('GET', ALBUMS).then(function (d) { takeAlbums(d); syncCovers(); pollAlbums(); }, function () {});
    }, 2500 + S.alPolls * 1000);
  }
  /** The memories and the albums again, after an album changed. */
  function reloadAll() {
    return Promise.all([
      api('GET', BASE).then(function (d) { take(d); }, function () {}),
      AF.api('GET', ALBUMS).then(takeAlbums, function () {})
    ]).then(function () {
      syncCovers(true);
      if (S.open && !S.byId[S.open]) S.open = null;
      pollAlbums();
    });
  }
  // The old Álbumes page's addresses (albumes.html#/nuevo, #/a/<id>/editar), sent here by the server
  function oldAlbumAddress() {
    var h = location.hash.replace(/^#/, ''), m, to = null;
    if (h === '/nuevo') to = NEW_ALBUM;
    else if ((m = /^\/a\/([a-z0-9][a-z0-9_-]{0,39})(\/editar)?$/.exec(h))) { to = 'a-' + m[1]; if (m[2]) S.editAfter = to; }
    else if (h === '/' ) to = '';
    if (to === null) return;
    history.replaceState(history.state, '', location.pathname + location.search + (to ? '#' + to : ''));
  }
  // ...and its editor, once the album and who may edit it are both here
  function editAfter() {
    var id = S.editAfter;
    if (!id || S.open !== id || !S.alLoaded) return;
    S.editAfter = null;
    var al = S.albums[albumIdOf(S.byId[id])];
    if (al && al.canEdit && aform) { aform.startEdit(al); renderSheet(); var hd = sheet.querySelector('#rc-st'); if (hd) hd.focus(); }
  }
  // after an approval: the memories again (a person is linked now), the page and an open sheet with them
  function reloadList() {
    api('GET', BASE).then(function (d) { take(d); if (S.open && !S.byId[S.open]) S.open = null; renderAll(); }, function () {});
  }

  function elsewhere() {
    root.innerHTML = '<section class="fam-hello"><h1>Recuerdos</h1>' +
      '<p>Esta página es parte del sitio de la familia en zavalaguzman.com. · This page belongs to the family site at zavalaguzman.com.</p>' +
      '<a class="fam-btn" href="index.html">Ir a las apps · Go to the apps</a></section>';
  }

  // ---------------------------------------------------------------
  // Start
  // ---------------------------------------------------------------
  if (typeof zsFamilySite !== 'function' || !zsFamilySite() || !E || !A) { elsewhere(); return; }
  var me = typeof zsFamilyMe === 'function' ? zsFamilyMe() : null;
  if (!me) { S.err = 1; S.loading = false; renderAll(); return; }
  S.me = { id: me.id, name: me.name, lang: me.lang || 'es', isAdmin: !!me.isAdmin };
  try { S.on = E.apartStored(window.localStorage, me.id); } catch (e) { S.on = []; }
  S.f = E.readQuery(location.search);
  S.view = readView();
  S.df = readDf();
  S.vrevView = readRev();
  S.mf = readMf();
  renderAll();
  load();
})();
