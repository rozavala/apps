/* ================================================================
   FAMILIA — the extended family's home page (js/familia.js)

   zavalaguzman.com/ (vps/family-site.js serves familia.html there).
   Everyone signs in with their own Google account (Cloudflare Access);
   js/auth.js knows who from the page itself (zsFamilyMe). A front door
   that a grandparent understands at a glance, top to bottom:
     1. "Un día como hoy" (or, with Recuerdos off, the album card), big,
        with its poster;
     2. "Ponme recuerdos": one tap, and Recuerdos plays every memory one
        after another, shuffled (recuerdos.html?seguido=1&azar=<seed>&ya=1);
     3. three big choices, each opening its places in place, one at a time
        (#ver, #escuchar, #personas in the address; Back closes it):
        Ver (Recuerdos, Colecciones, Mapa, Álbumes, Navidad), Escuchar
        (Voces, Dichos y brindis, Canciones y poemas) and Personas (the
        people of Recuerdos, a page each, from GET /api/family/recuerdos
        when it is opened; "Próximos cumpleaños"; the tree). An app that is
        off is not offered; a choice with nothing in it is not drawn;
     4. what is coming (the Christmas play, the tournament) and the song of
        the day; then, quieter: the family photo, "Más" (Tenis, Patrón de
        lancha, the link cards), the install hint, the settings, the footer.
   In detail:
     - greets the person by their first given name, in one line in the
       top bar ("Hola, Pedro"). The name is the family's own (the server
       works it out: their roster member, else the tree person their
       email is linked to); nobody types it in here, and only an admin
       renames a member (below);
     - the family photo an admin chose, wide and not too tall, with its
       caption ("Panguipulli, enero de 2020") and its focus (arriba,
       centro, abajo); none chosen: just the greeting
       (GET /api/family/config's hub, the picture at /api/family/hub/photo);
     - Spanish or English (saved with the person);
     - what is coming, soonest first: the Christmas play's and the tennis
       tournament's cards in date order, a past one hidden (see events());
     - each app an admin turned on, in its choice or in "Más", and the
       link cards in "Más" (GET /api/family/config);
     - "Próximos cumpleaños" (in Personas; a birthday today is said on
       its button): the family's birthdays in the next 30 days
       (GET /api/family/people; the server reads them from the tree).
       Guests ("invitados", roster `guest`) are not of the family: their
       birthdays are not listed here.
       The roster itself is not listed here: only in the admins' settings;
     - the tennis tournament's card, while Tenis is on and the
       tournament is under way or at most 14 days off: the next match,
       or "sign up / check your level" before the draw is published
       (GET /api/family/tenis/next; the server decides when it shows);
     - the Christmas play's card, while Navidad is on and the day is at
       most 30 days off (and on the day): date, time and place, the roles
       of the person and their kids with how far each costume is
       (GET /api/family/navidad/next);
     - the songbook's small card, while Cancionero is on and it has a
       song: the song of the day (the same all day), or on someone's
       birthday a song tagged "cumpleaños" (GET /api/family/cancionero/today);
     - "Un día como hoy", while Recuerdos is on and it has a memory: one
       (a home-video moment, an album, a recording) with an exact date on
       this very day and month in an earlier year ("hace N años"), else on
       the nearest day within 3 days ("Un día como ayer" / "como mañana",
       "Por estas fechas, el 12 de diciembre de 1994"), else from this
       month ("Un mes como este"), else one of the day; "today" is this
       device's own day (sent as ?date=). One per day among several; on
       this very day, "y N más de ese día" (recuerdos.html?dia=MM-DD);
       it opens that memory in Recuerdos
       (recuerdos.html#<id>; GET /api/family/recuerdos/today). Moments set
       apart (the parents' trips) only when the person ticked "Incluir
       viajes de los papás" in Recuerdos (kept in this browser:
       RecuerdosEngine.apartStored; sent as ?aparte=);
     - else "Recuerdos", while Álbumes is on and it has an album: one from
       around this date in a past year ("Hace 3 años"), else the album of
       the day, with its cover (served by the family site); it opens the
       album in Google Photos in a new tab (GET /api/family/albumes/today);
     - for admins only: the family photo (upload, PUT/DELETE
       /api/family/hub/photo; caption and focus saved with the settings),
       turn catalog apps on or off and edit the link
       cards (PUT /api/family/config), and the members: add, rename,
       tie to a person in the tree (searched by name,
       /api/family/tree-search) and remove (/api/family/members). The
       guests ("Invitados") are a list of their own there: "Agregar
       invitado" (name, nickname, who invited them / is responsible for
       them, a tree person, an email), and anyone can be moved between
       Familia and Invitado in their edit form. The server keeps all of
       it to admins too;
     - for the viewers of Actividad only (FAMILY_STATS_VIEWERS, else the
       admins; the server says so with canSeeActivity): a link to
       actividad.html in the settings. Nobody else sees it, and the server
       answers them 404;
     - "Instalar como app": a small hint low on the page (after "Más") to put the site on
       the home screen as an app (vps/FAMILY_SITE.md "Instalar como app"):
       on Chrome and Edge (Android, computers) an "Instalar" button, once the
       browser offers it (beforeinstallprompt); on an iPhone or iPad the steps
       (Compartir, then "Agregar a inicio"; iPadOS says it is a Mac: told
       apart by its touch screen). Never when already opened as the app
       (display-mode standalone, navigator.standalone); "×" hides it for good
       in this browser (localStorage zs_fam_install_hint);
     - at the bottom, one line saying the site records which pages are
       visited and that only the organizer sees it.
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
    err: null,
    adminOpen: false, draft: null, msg: null, saving: false,
    pmsg: null, pbusy: false, pask: false, pbroken: null,
    mf: null, mdel: null, mmsg: null, msaving: false,
    circ: null,        // Círculos (admins): { ok, circles: [{ id, name, people, include, exclude, albums, members }] }
    cx: { newName: '', rename: null, renameVal: '', del: null, people: null, q: '', results: null, report: null, busy: false, msg: null },
    tenis: null, navidad: null, canc: null, recu: null, dia: null,
    group: null,       // the choice open: 'ver', 'escuchar', 'personas' (the address's #)
    rcp: null,         // Personas: the people of Recuerdos, { loading } | { err } | { list: [{ key, name, n }] }
    allPeople: false,  // "Ver a todos" pressed
    seed: 0            // "Ponme recuerdos": its shuffle, one per visit
  };
  var BDAY_DAYS = 30;
  var MON_ES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  var MON_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var MON3_ES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  var MON3_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var MAX_PHOTO = 10 * 1024 * 1024;
  var FOCUS = ['arriba', 'centro', 'abajo'];
  var PHOTO_URL = /^\/api\/family\/hub\/photo(?:\?v=[a-f0-9]{1,32})?$/;

  // ---------------------------------------------------------------
  // What is coming, soonest first (shared with the tests: window.FamiliaHub)
  // ---------------------------------------------------------------
  // Today in California (YYYY-MM-DD), where the family lives.
  function pacificToday(now) {
    try {
      var p = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now || new Date());
      var g = function(t) { return (p.filter(function(x) { return x.type === t; })[0] || {}).value; };
      return g('year') + '-' + g('month') + '-' + g('day');
    } catch (e) {
      var d = now || new Date();
      return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
    }
  }
  // [{ id, first, last }] -> the ones not over yet (last day >= today), by first day, then last.
  // An event with no valid first day goes last; with no last day, its first day is its last.
  function orderEvents(list, today) {
    var day = /^\d{4}-\d{2}-\d{2}$/;
    return (list || []).filter(function(e) {
      var last = day.test(e.last || '') ? e.last : e.first;
      return !day.test(last || '') || last >= today;
    }).sort(function(a, b) {
      var fa = day.test(a.first || '') ? a.first : '9999', fb = day.test(b.first || '') ? b.first : '9999';
      return fa < fb ? -1 : fa > fb ? 1 : String(a.last || '') < String(b.last || '') ? -1 : String(a.last || '') > String(b.last || '') ? 1 : 0;
    });
  }
  window.FamiliaHub = { orderEvents: orderEvents, pacificToday: pacificToday, familyOf: familyOf, upcoming: upcoming };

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
    cake: function(px) {
      return '<svg width="' + px + '" height="' + px + '" viewBox="0 0 48 48" aria-hidden="true" focusable="false">' +
        '<ellipse cx="24" cy="42" rx="18" ry="3.2" fill="#EBD3C3"/>' +
        '<rect x="9" y="25" width="30" height="15" rx="4" fill="#F6EFE3" stroke="#B4532A" stroke-width="2"/>' +
        '<path d="M9 31c4 3 7.5 3 11 0s7.5-3 11 0 6 3 8 1" stroke="#E9874F" stroke-width="2.4" stroke-linecap="round" fill="none"/>' +
        '<rect x="15" y="15" width="3.4" height="10" rx="1.5" fill="#5E9C5A"/><rect x="22.3" y="13" width="3.4" height="12" rx="1.5" fill="#2C6B41"/><rect x="29.6" y="15" width="3.4" height="10" rx="1.5" fill="#5E9C5A"/>' +
        '<path d="M16.7 13.5c-1.6-1.6-.4-3.4 0-4.5.6 1.3 1.8 2.8 0 4.5zM24 11.5c-1.6-1.6-.4-3.4 0-4.5.6 1.3 1.8 2.8 0 4.5zM31.3 13.5c-1.6-1.6-.4-3.4 0-4.5.6 1.3 1.8 2.8 0 4.5z" fill="#F2C14E"/></svg>';
    },
    racket: function(px) {
      return '<svg width="' + px + '" height="' + px + '" viewBox="0 0 84 84" aria-hidden="true" focusable="false">' +
        '<ellipse cx="42" cy="74" rx="26" ry="5" fill="#CFE0C6"/>' +
        '<g transform="rotate(-35 40 38)"><ellipse cx="40" cy="28" rx="15" ry="19" fill="#FFF8EE" stroke="#2C6B41" stroke-width="4"/>' +
        '<path d="M30 20h20M28 28h24M30 36h20M34 13v30M40 10v36M46 13v30" stroke="#B9CDB2" stroke-width="1.4"/>' +
        '<rect x="37" y="46" width="6" height="24" rx="3" fill="#B4532A"/></g>' +
        '<circle cx="62" cy="58" r="9" fill="#D8E96B" stroke="#9AA83A" stroke-width="1.2"/>' +
        '<path d="M55 54c3.5 1 5 4 4.5 9M69 62c-3.5-1-5-4-4.5-9" stroke="#fff" stroke-width="1.6" fill="none" stroke-linecap="round"/></svg>';
    },
    // Patrón de lancha: a small motor launch with its flag, on the lake
    boat: function(px) {
      return '<svg width="' + px + '" height="' + px + '" viewBox="0 0 84 84" aria-hidden="true" focusable="false">' +
        '<path d="M8 66c6-4 11-4 17 0s11 4 17 0 11-4 17 0 11 4 17 0v8H8z" fill="#8EC5E8"/>' +
        '<path d="M14 54h58l-8 12H22z" fill="#FFF8EE" stroke="#2C4F7C" stroke-width="3" stroke-linejoin="round"/>' +
        '<path d="M18 58h50" stroke="#B4532A" stroke-width="3" stroke-linecap="round"/>' +
        '<path d="M30 54V42h20l8 12" fill="#DCE8F2" stroke="#2C4F7C" stroke-width="3" stroke-linejoin="round"/>' +
        '<rect x="35" y="45" width="10" height="6" rx="1.5" fill="#8EC5E8"/>' +
        '<path d="M40 42V20" stroke="#6E4A31" stroke-width="2.6" stroke-linecap="round"/>' +
        '<path d="M40 21l15 5-15 5z" fill="#B4532A"/>' +
        '<path d="M14 74c6-3 11-3 17 0" stroke="#fff" stroke-width="2" stroke-linecap="round" fill="none" opacity=".8"/></svg>';
    },
    // Recetas: a pot on the stove with a recipe card (as on its own page)
    pot: function(px) {
      return '<svg width="' + px + '" height="' + px + '" viewBox="0 0 84 84" aria-hidden="true" focusable="false">' +
        '<rect x="44" y="10" width="30" height="38" rx="3" transform="rotate(8 59 29)" fill="#FFFCF5" stroke="#B5462F" stroke-width="2.6"/>' +
        '<path d="M50 22l18 2.5M49.2 28l18 2.5M48.4 34l12 1.7" stroke="#C99A6B" stroke-width="2.2" stroke-linecap="round" transform="rotate(8 59 29)"/>' +
        '<path d="M22 24c0-4 4-4 4-8M32 24c0-4 4-4 4-8" stroke="#C99A6B" stroke-width="2.6" stroke-linecap="round" fill="none"/>' +
        '<path d="M8 38h48v8a18 18 0 0 1-18 18h-12A18 18 0 0 1 8 46z" fill="#B5462F"/><path d="M4 38h56" stroke="#7E2A1B" stroke-width="4" stroke-linecap="round"/>' +
        '<path d="M6 72h56M22 64l-4 8M42 64l4 8" stroke="#5B4A3A" stroke-width="3" stroke-linecap="round"/></svg>';
    },
    camera: '<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 8h3l2-3h6l2 3h3v11H4z" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" fill="none"/><circle cx="12" cy="13" r="3.4" stroke="currentColor" stroke-width="2.2" fill="none"/></svg>',
    chart: '<svg width="26" height="26" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 20V10M10 20V5M16 20v-7M21 20H3" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" fill="none"/></svg>',
    go: '<svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M9 5l7 7-7 7" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>',
    gear: '<svg width="26" height="26" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="3.2" stroke="currentColor" stroke-width="2.2" fill="none"/><path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M5.5 18.5l2.1-2.1M16.4 7.6l2.1-2.1" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
    chev: '<svg class="fam-chev" width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6 9l6 6 6-6" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>'
  };
  var APP_ART = {
    arbol: ART.tree, tenis: ART.racket,
    navidad: function(px) { return window.NavidadArt ? window.NavidadArt.icon.stable(px) : ART.sign(px); },
    cancionero: function(px) { return window.CancioneroArt ? window.CancioneroArt.logo(px) : ART.sign(px); },
    albumes: function(px) { return window.AlbumesArt ? window.AlbumesArt.logo(px) : ART.sign(px); },
    recuerdos: function(px) { return window.RecuerdosArt ? window.RecuerdosArt.logo(px) : ART.sign(px); },
    patron: ART.boat, recetas: ART.pot
  };
  function linkArt(url, px) { return /^https:\/\/casas\./i.test(url) ? ART.house(px || 64) : ART.sign(px || 64); }

  // ---------------------------------------------------------------
  // Drawing
  // ---------------------------------------------------------------
  // The top bar: the emblem and the greeting in one line ("Hola, Pedro").
  function top() {
    var l = lang();
    return '<header class="fam-top"><div class="fam-brand">' + ART.emblem() + '<h1 class="fam-greet">' + esc(T('Hola, ', 'Hello, ') + givenName(S.me.name)) + '</h1></div>' +
      '<div class="fam-lang" role="group" aria-label="' + esc(T('Idioma', 'Language')) + '">' +
      '<button type="button" data-act="lang" data-lang="es" aria-pressed="' + (l !== 'en') + '">ES</button>' +
      '<button type="button" data-act="lang" data-lang="en" aria-pressed="' + (l === 'en') + '">EN</button></div></header>';
  }

  // "Instalar como app": the site on the home screen as an app. Chrome and Edge offer it
  // themselves (beforeinstallprompt: an "Instalar" button); Safari on an iPhone or iPad has
  // no such event, so it gets the steps. Nothing on other browsers, inside the app, or after "×".
  var INSTALL_KEY = 'zs_fam_install_hint';
  var install = { prompt: null };
  function standalone() {
    try { if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) return true; } catch (e) {}
    return window.navigator.standalone === true;
  }
  // iPadOS asks for desktop pages and says it is a Mac: a Mac with a touch screen is an iPad
  function isIOS() {
    var ua = navigator.userAgent || '';
    return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  }
  function installHidden() {
    try { return window.localStorage.getItem(INSTALL_KEY) === 'hidden'; } catch (e) { return false; }
  }
  var SHARE_ICON = '<svg class="fam-share" width="18" height="20" viewBox="0 0 18 20" aria-hidden="true" focusable="false">' +
    '<path d="M9 13V2M5 5.5 9 1.5l4 4M6 8H3.5A1.5 1.5 0 0 0 2 9.5v8A1.5 1.5 0 0 0 3.5 19h11a1.5 1.5 0 0 0 1.5-1.5v-8A1.5 1.5 0 0 0 14.5 8H12" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>';
  function installHint() {
    if (standalone() || installHidden()) return '';
    var body;
    if (install.prompt) {
      body = '<p>' + esc(T('Ábrela como una app, con su propio ícono.', 'Open it like an app, with its own icon.')) + '</p>' +
        '<button class="fam-btn fam-install-go" type="button" data-act="install">' + esc(T('Instalar', 'Install')) + '</button>';
    } else if (isIOS()) {
      body = '<p>' + esc(T('Ábrela como una app: toca ', 'Open it like an app: tap ')) + '<b class="fam-nowrap">' + SHARE_ICON + esc(T('Compartir', 'Share')) + '</b>' +
        esc(T(' y luego ', ', then ')) + '<b>' + esc(T('“Agregar a inicio”', '“Add to Home Screen”')) + '</b>.</p>';
    } else return '';
    return '<aside class="fam-install" aria-labelledby="fam-install-h"><div class="fam-install-art">' + ART.emblem() + '</div>' +
      '<div class="fam-install-txt"><h2 id="fam-install-h">' + esc(T('Instalar como app', 'Install as an app')) + '</h2>' + body + '</div>' +
      '<button class="fam-install-x" type="button" data-act="installhide" aria-label="' + esc(T('No mostrar más', 'Don’t show again')) + '">×</button></aside>';
  }
  function installNow() {
    var p = install.prompt;
    if (!p) return;
    install.prompt = null;
    p.prompt();
    var done = function() { render(); };
    if (p.userChoice && p.userChoice.then) p.userChoice.then(done, done); else done();
  }
  window.addEventListener('beforeinstallprompt', function(e) {
    // left alone after "×" (or inside the app): the browser's own install stays as it is
    if (standalone() || installHidden()) return;
    e.preventDefault();
    install.prompt = e;
    if (S.me) render();
  });
  window.addEventListener('appinstalled', function() { install.prompt = null; if (S.me) render(); });

  // The greeting's name: the first given name ("Pedro Prueba" -> "Pedro"); a family
  // title stays with the name after it ("Tía Carmen", not "Tía"). Lists keep the full name.
  var TITLE = /^(?:t[ií][oa]|abuel[oa]|abue|tata|non[oa]|prim[oa]|don|doña|grandma|grandpa|granny|uncle|aunt|auntie)$/i;
  function givenName(name) {
    var w = String(name || '').trim().split(/\s+/);
    var t = w[0].normalize ? w[0].normalize('NFC') : w[0];
    return (w.length > 1 && TITLE.test(t) ? w[0] + ' ' + w[1] : w[0]) || String(name || '');
  }

  // The family photo, when an admin chose one: wide, not too tall, its caption over its foot.
  function hub() { return (S.cfg && S.cfg.hub) || null; }
  function photoSrc() {
    var h = hub();
    return h && typeof h.photo === 'string' && PHOTO_URL.test(h.photo) && h.photo !== S.pbroken ? h.photo : '';
  }
  function banner() {
    var src = photoSrc(), h = hub();
    if (!src) return '';
    var focus = FOCUS.indexOf(h.focus) >= 0 ? h.focus : 'centro';
    var cap = String(h.caption || '');
    return '<figure class="fam-photo f-' + focus + '"><img src="' + esc(src) + '" alt="' + esc(T('La familia', 'The family') + (cap ? ': ' + cap : '')) + '" decoding="async">' +
      (cap ? '<figcaption>' + esc(cap) + '</figcaption>' : '') + '</figure>';
  }

  // ---------------------------------------------------------------
  // The front door: "Ponme recuerdos", then three big choices (Ver, Escuchar, Personas),
  // each opening in place under its button (one at a time; #ver, #escuchar, #personas in
  // the address, so Back closes it). Every place of the site is at most two taps away; an
  // app that is off is not offered, and a choice with nothing in it is not drawn. What is
  // in no choice (Tenis, Patrón de lancha, the link cards) goes in "Más", lower and quieter.
  // ---------------------------------------------------------------
  var GROUPS = ['ver', 'escuchar', 'personas'];
  var PEOPLE_FIRST = 8;   // the people of Recuerdos shown before "Ver a todos"
  function appOf(id) {
    return S.cfg ? S.cfg.apps.filter(function(a) { return a.id === id && a.enabled && /^[a-z0-9-]+\.html$/.test(a.page); })[0] || null : null;
  }
  function appOn(id) { return !!appOf(id); }
  function rcOn() { return appOn('recuerdos'); }
  function rico(name) { var A = window.RecuerdosArt; return A && A.icon && A.icon[name] ? A.icon[name] : ART.go; }
  // [{ id, href, title, about, short, art }] of a choice, as the site is now
  function groupItems(g) {
    var out = [], rc = rcOn();
    function add(id, href, title, about, short, art) { out.push({ id: id, href: href, title: title, about: about, short: short, art: art }); }
    function appArt(id) { return (APP_ART[id] || ART.sign)(44); }
    if (g === 'ver') {
      if (rc) {
        add('recuerdos', 'recuerdos.html', T('Todos los recuerdos', 'All the memories'), T('Videos, fotos y grabaciones, año por año', 'Videos, photos and recordings, year by year'), T('Recuerdos', 'Memories'), appArt('recuerdos'));
        add('colecciones', 'recuerdos.html?colecciones=1', T('Colecciones', 'Collections'), T('Por tema: veranos, viajes, cumpleaños…', 'By theme: summers, trips, birthdays…'), T('colecciones', 'collections'), rico('shelf'));
        add('mapa', 'recuerdos.html?mapa=1', T('Mapa', 'Map'), T('Dónde pasó cada recuerdo', 'Where each memory happened'), T('mapa', 'map'), rico('pin'));
        add('albumes', 'recuerdos.html?tipo=albumes', T('Álbumes de fotos', 'Photo albums'), T('Los álbumes de Google Fotos', 'The Google Photos albums'), T('álbumes', 'albums'), appArt('albumes'));
      } else if (appOn('albumes')) {
        add('albumes', appOf('albumes').page, T('Álbumes de fotos', 'Photo albums'), T('Los álbumes de Google Fotos', 'The Google Photos albums'), T('Álbumes', 'Albums'), appArt('albumes'));
      }
      if (appOn('navidad')) add('navidad', appOf('navidad').page, L(appOf('navidad').title), T('El pesebre viviente: el afiche, el reparto y el guion', 'The nativity play: the poster, the cast and the script'), T('Navidad', 'Christmas'), appArt('navidad'));
    } else if (g === 'escuchar') {
      if (rc) {
        add('voces', 'recuerdos.html?voces=1', T('Voces', 'Voices'), T('Las voces de la familia, para escuchar', 'The family\'s voices, to listen to'), T('Voces', 'Voices'), rico('voice'));
        add('dichos', 'recuerdos.html?dichos=1', T('Dichos y brindis', 'Sayings and toasts'), T('Brindis, discursos, dichos y canciones', 'Toasts, speeches, sayings and songs'), T('brindis', 'toasts'), rico('quote'));
      }
      if (appOn('cancionero')) add('cancionero', appOf('cancionero').page, L(appOf('cancionero').title), T('Con acordes, letras y grabaciones', 'With chords, words and recordings'), T('canciones', 'songs'), appArt('cancionero'));
    } else if (g === 'personas') {
      if (rc) out.push({ id: 'gente', short: T('Cada uno y sus recuerdos', 'Each one and their memories') });
      if (hasBirthdays()) out.push({ id: 'cumples', short: T('cumpleaños', 'birthdays') });
      if (appOn('arbol')) add('arbol', appOf('arbol').page, L(appOf('arbol').title), T('Abuelos, bisabuelos y de dónde venimos', 'Grandparents, great-grandparents and where we come from'), T('el árbol', 'the tree'), appArt('arbol'));
    }
    return out;
  }
  // a choice's line under its name: what is in it ("Recuerdos, colecciones, mapa…")
  function doorLine(g, items) {
    if (g === 'personas') {
      var today = upcoming(family(), new Date()).filter(function(x) { return x.days === 0; });
      if (today.length) return { hot: true, text: T('Hoy está de cumpleaños ', 'Today is the birthday of ') + today.map(function(x) { return givenName(x.p.name); }).join(T(' y ', ' and ')) };
    }
    var w = items.map(function(i) { return i.short; });
    var text = w.slice(0, 3).join(', ') + (w.length > 3 ? '…' : '');
    return { text: text.charAt(0).toUpperCase() + text.slice(1) };
  }
  var DOOR = {
    ver: function() { return T('Ver', 'Watch'); },
    escuchar: function() { return T('Escuchar', 'Listen'); },
    personas: function() { return T('Personas', 'People'); }
  };
  // the three choices' drawings
  var DOOR_ART = {
    // a television with a picture of the hills on it
    ver: '<svg width="56" height="56" viewBox="0 0 56 56" aria-hidden="true" focusable="false"><path d="M20 10l8 7 8-7" stroke="#6E4A31" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" fill="none"/>' +
      '<rect x="5" y="16" width="46" height="32" rx="6" fill="#8A5A3B"/><rect x="10" y="20.5" width="30" height="23" rx="3" fill="#BFE0EE"/>' +
      '<path d="M10 37c5-5 9-6 14-2 4-4 9-5 16-1v6.5a3 3 0 0 1-3 3H13a3 3 0 0 1-3-3z" fill="#6DAE63"/><circle cx="33" cy="27" r="3" fill="#F2C14E"/>' +
      '<circle cx="45.5" cy="26" r="2.4" fill="#F6EFE3"/><circle cx="45.5" cy="33" r="2.4" fill="#F6EFE3"/><path d="M13 48l-2 4M43 48l2 4" stroke="#6E4A31" stroke-width="2.6" stroke-linecap="round"/></svg>',
    // an old radio with its notes
    escuchar: '<svg width="56" height="56" viewBox="0 0 56 56" aria-hidden="true" focusable="false"><rect x="6" y="18" width="44" height="30" rx="8" fill="#B4532A"/>' +
      '<circle cx="21" cy="33" r="9" fill="#F6EFE3"/><circle cx="21" cy="33" r="5" fill="none" stroke="#B4532A" stroke-width="1.6" stroke-dasharray="2 2"/>' +
      '<rect x="34" y="25" width="11" height="6" rx="2" fill="#F2C14E"/><circle cx="37" cy="40" r="2.6" fill="#F6EFE3"/><circle cx="43" cy="40" r="2.6" fill="#F6EFE3"/>' +
      '<path d="M14 18l10-9" stroke="#6E4A31" stroke-width="2.4" stroke-linecap="round"/>' +
      '<path d="M38 13V5l8-2v8" stroke="#2C6B41" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" fill="none"/><circle cx="36" cy="13" r="2.6" fill="#2C6B41"/><circle cx="44" cy="11" r="2.6" fill="#2C6B41"/></svg>',
    // three faces, big and small
    personas: '<svg width="56" height="56" viewBox="0 0 56 56" aria-hidden="true" focusable="false">' +
      '<path d="M4 50c0-9 5-14 12-14s12 5 12 14z" fill="#5E9C5A"/><circle cx="16" cy="26" r="8" fill="#F1C9A5"/><path d="M8 25c0-6 4-9 8-9s8 3 8 9c-2-3-5-4-8-4s-6 1-8 4z" fill="#8A8A8A"/>' +
      '<path d="M28 50c0-9 5-14 12-14s12 5 12 14z" fill="#2C4F7C"/><circle cx="40" cy="26" r="8" fill="#E8B88E"/><path d="M32 25c0-6 4-10 8-10s8 4 8 10c-1-4-4-6-8-6s-7 2-8 6z" fill="#6E4A31"/>' +
      '<path d="M18 52c0-7 4-10 10-10s10 3 10 10z" fill="#E9874F"/><circle cx="28" cy="35" r="6.5" fill="#F6D2B0"/><path d="M21.5 34c0-5 3-7.5 6.5-7.5s6.5 2.5 6.5 7.5c-1.5-2.5-4-3.5-6.5-3.5s-5 1-6.5 3.5z" fill="#B4532A"/>' +
      '<circle cx="13.5" cy="27" r="1" fill="#22261F"/><circle cx="18.5" cy="27" r="1" fill="#22261F"/><circle cx="37.5" cy="27" r="1" fill="#22261F"/><circle cx="42.5" cy="27" r="1" fill="#22261F"/><circle cx="26" cy="36" r="1" fill="#22261F"/><circle cx="30" cy="36" r="1" fill="#22261F"/></svg>'
  };
  function rowHtml(i) {
    return '<li><a class="fam-row-go" href="' + esc(i.href) + '"><span class="fam-row-art">' + i.art + '</span>' +
      '<span class="fam-row-txt"><b>' + esc(i.title) + '</b><small>' + esc(i.about) + '</small></span><span class="fam-go">' + ART.go + '</span></a></li>';
  }
  // Personas: the people of Recuerdos (each one's page there), loaded when it opens
  function gentePanel() {
    var R = S.rcp, h = '<h3 class="fam-h3">' + esc(T('Las personas de los recuerdos', 'The people in the memories')) + '</h3>';
    if (!R || R.loading) return h + '<p class="fam-note">' + esc(T('Cargando…', 'Loading…')) + '</p>';
    if (R.err) return h + '<p class="fam-note">' + esc(T('No se pudo cargar. ', 'It could not be loaded. ')) + '<button class="fam-link" type="button" data-act="rcpretry">' + esc(T('Intentar otra vez', 'Try again')) + '</button></p>';
    // guests ("invitados") are not of the family: no page of theirs here
    var guests = {};
    (S.people || []).forEach(function(p) { if (p && p.guest) guests[p.id] = 1; });
    var all = R.list.filter(function(p) { return !(p.member && guests[p.member]); });
    if (!all.length) return h + '<p class="fam-note">' + esc(T('Todavía no hay nadie nombrado en los recuerdos.', 'Nobody is named in the memories yet.')) + '</p>';
    var list = S.allPeople ? all.slice().sort(function(a, b) { return a.name.localeCompare(b.name, 'es', { sensitivity: 'base' }); }) : all.slice(0, PEOPLE_FIRST);
    h += '<ul class="fam-people-rc">' + list.map(function(p) {
      return '<li><a class="fam-person" href="recuerdos.html?persona=' + encodeURIComponent(p.key) + '"><b>' + esc(p.name) + '</b>' +
        '<small>' + esc(p.n === 1 ? T('1 recuerdo', '1 memory') : T(p.n + ' recuerdos', p.n + ' memories')) + '</small></a></li>';
    }).join('') + '</ul>';
    if (!S.allPeople && all.length > PEOPLE_FIRST) h += '<p class="fam-more-people"><button class="fam-btn ghost" type="button" data-act="allpeople">' + esc(T('Ver a todos (' + all.length + ')', 'See everyone (' + all.length + ')')) + '</button></p>';
    return h;
  }
  function panelHtml(g, items) {
    var h = '', rows = items.filter(function(i) { return i.href; });
    if (g === 'personas') {
      items.forEach(function(i) {
        if (i.id === 'gente') h += '<div class="fam-pgroup">' + gentePanel() + '</div>';
        else if (i.id === 'cumples') h += '<div class="fam-pgroup">' + birthdays() + '</div>';
      });
    }
    if (rows.length) h += '<ul class="fam-rows">' + rows.map(rowHtml).join('') + '</ul>';
    return h;
  }
  function doors() {
    if (!S.cfg) return S.cfgErr ? '<p class="fam-empty">' + esc(T('No se pudieron cargar las apps. Recarga la página.', 'The apps could not be loaded. Reload the page.')) + '</p>' : '';
    var h = '', n = 0;
    GROUPS.forEach(function(g) {
      var items = groupItems(g);
      if (!items.length) return;
      n++;
      var open = S.group === g, line = doorLine(g, items);
      h += '<button class="fam-door d-' + g + '" type="button" id="fam-door-' + g + '" data-act="group" data-g="' + g + '" aria-expanded="' + open + '" aria-controls="fam-g-' + g + '">' +
        '<span class="fam-door-art">' + DOOR_ART[g] + '</span><span class="fam-door-txt"><b>' + esc(DOOR[g]()) + '</b><small' + (line.hot ? ' class="hot"' : '') + '>' + esc(line.text) + '</small></span>' + ART.chev + '</button>' +
        '<div class="fam-panel p-' + g + '" id="fam-g-' + g + '" role="region" aria-labelledby="fam-door-' + g + '"' + (open ? '' : ' hidden') + '>' + (open ? panelHtml(g, items) : '') + '</div>';
    });
    if (!h) return '';
    return '<section class="fam-sec fam-doors-sec" aria-labelledby="fam-doors-h"><h2 class="fam-sr" id="fam-doors-h">' + esc(T('¿Qué quieres hacer?', 'What would you like to do?')) + '</h2><div class="fam-doors n' + n + '">' + h + '</div></section>';
  }

  // "Ponme recuerdos": Recuerdos' "Ver seguido" over every memory, shuffled, starting at once
  // (recuerdos.html?seguido=1&azar=<seed>&ya=1; a new order each time the page is opened)
  function ponme() {
    if (!rcOn()) return '';
    if (!S.seed) S.seed = 1 + Math.floor(Math.random() * 4294967294);
    return '<section class="fam-sec fam-ponme-sec"><a class="fam-ponme" href="recuerdos.html?seguido=1&amp;azar=' + S.seed + '&amp;ya=1">' +
      '<span class="fam-ponme-ico">' + rico('play') + '</span><span class="fam-ponme-txt"><b>' + esc(T('Ponme recuerdos', 'Play me memories')) + '</b>' +
      '<small>' + esc(T('Videos de la familia, uno tras otro, al azar', 'Family videos, one after another, shuffled')) + '</small></span></a></section>';
  }

  // "Más": the apps in no choice (Tenis, Patrón de lancha…) and the link cards, small
  var IN_DOORS = { recuerdos: 1, albumes: 1, navidad: 1, cancionero: 1, arbol: 1 };
  function more() {
    if (!S.cfg) return '';
    var items = [];
    S.cfg.apps.forEach(function(a) {
      if (!a.enabled || IN_DOORS[a.id] || !/^[a-z0-9-]+\.html$/.test(a.page)) return;
      items.push('<li><a class="fam-morelink" href="' + esc(a.page) + '"><span class="fam-moreart">' + (APP_ART[a.id] || ART.sign)(40) + '</span>' +
        '<span class="fam-moretxt"><b>' + esc(L(a.title)) + '</b></span><span class="fam-go">' + ART.go + '</span></a></li>');
    });
    S.cfg.links.forEach(function(k) {
      var u = httpsUrl(k.url);
      if (!u) return;
      var host = '';
      try { host = new URL(u).hostname; } catch (e) {}
      items.push('<li><a class="fam-morelink link" href="' + esc(u) + '" rel="noopener"><span class="fam-moreart">' + linkArt(u, 40) + '</span>' +
        '<span class="fam-moretxt"><b>' + esc(L(k.title)) + '</b><small>' + esc(host) + '</small></span><span class="fam-go">' + ART.go + '</span></a></li>');
    });
    if (!items.length) return '';
    return '<section class="fam-sec fam-more" aria-labelledby="fam-more-h"><h2 class="fam-h2" id="fam-more-h">' + esc(T('Más', 'More')) + '</h2><ul class="fam-morelist">' + items.join('') + '</ul></section>';
  }

  // The Christmas play's and the tennis tournament's cards, soonest first; one that is over
  // (after its last day, California time) is not drawn. The server stops sending them the day
  // after too, on the event's own clock (Chile), so this only matters for a page left open.
  function events() {
    var list = [];
    if (S.navidad && S.navidad.show) list.push({ id: 'navidad', first: S.navidad.date, last: S.navidad.date, draw: navidad });
    if (S.tenis && S.tenis.show) list.push({ id: 'tenis', first: S.tenis.first, last: S.tenis.last, draw: tenis });
    return orderEvents(list, pacificToday(new Date())).map(function(e) { return e.draw(); }).join('');
  }

  // ---------------------------------------------------------------
  // Birthdays
  // ---------------------------------------------------------------
  function leap(y) { return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0; }
  function validBday(b) { return !!b && b.m >= 1 && b.m <= 12 && b.d >= 1 && b.d <= 31; }
  function dayName(m, d) { return T(d + ' de ' + MON_ES[m - 1], MON_EN[m - 1] + ' ' + d); }
  // The roster's birthdays from today (the device's own date) to BDAY_DAYS ahead, soonest first.
  // A 29 February is kept on the 28th in other years.
  function upcoming(list, now) {
    var t0 = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()), out = [];
    (list || []).forEach(function(p) {
      var b = p.birthday;
      if (!validBday(b)) return;
      for (var y = now.getFullYear(); y <= now.getFullYear() + 1; y++) {
        var d = b.m === 2 && b.d === 29 && !leap(y) ? 28 : b.d;
        var days = Math.round((Date.UTC(y, b.m - 1, d) - t0) / 864e5);
        if (days < 0) continue;
        if (days <= BDAY_DAYS) out.push({ p: p, days: days, m: b.m, d: d, age: typeof b.y === 'number' && y - b.y > 0 ? y - b.y : null });
        break;
      }
    });
    return out.sort(function(a, b) { return a.days - b.days || String(a.p.name).localeCompare(String(b.p.name), 'es'); });
  }

  // the family itself: guests ("invitados") are left out of the hub's family views
  function familyOf(list) { return (list || []).filter(function(p) { return p && !p.guest; }); }
  function family() { return familyOf(S.people); }
  function hasBirthdays() { return family().some(function(p) { return validBday(p.birthday); }); }
  // "Próximos cumpleaños", in Personas
  function birthdays() {
    if (!hasBirthdays()) return '';
    var list = upcoming(family(), new Date());
    var h = '<section class="fam-bdays" aria-labelledby="fam-bday-h"><h3 class="fam-h3" id="fam-bday-h">' + ART.cake(30) + '<span>' + esc(T('Próximos cumpleaños', 'Upcoming birthdays')) + '</span></h3>';
    if (!list.length) return h + '<p class="fam-empty">' + esc(T('Nadie cumple años en los próximos 30 días.', 'No birthdays in the next 30 days.')) + '</p></section>';
    return h + '<ul class="fam-bdlist">' + list.map(function(x) {
      var when = x.days === 0 ? T('¡Hoy!', 'Today!') : x.days === 1 ? T('Mañana', 'Tomorrow') : T('En ' + x.days + ' días', 'In ' + x.days + ' days');
      var age = x.age ? T((x.days === 0 ? 'cumple ' : 'cumplirá ') + x.age, (x.days === 0 ? 'turns ' : 'will turn ') + x.age) : '';
      var mine = S.me && x.p.id === S.me.id;
      return '<li class="fam-bday' + (x.days === 0 ? ' today' : '') + '">' +
        '<span class="fam-cal" aria-hidden="true"><small>' + esc(T(MON3_ES[x.m - 1], MON3_EN[x.m - 1])) + '</small><b>' + x.d + '</b></span>' +
        '<span class="fam-bwho"><b>' + esc(x.p.name) + (mine ? ' <i>' + esc(T('(tú)', '(you)')) + '</i>' : '') + '</b>' +
        '<small>' + esc(dayName(x.m, x.d)) + ' · ' + esc(when) + (age ? ' · ' + esc(age) : '') + '</small></span></li>';
    }).join('') + '</ul></section>';
  }

  // ---------------------------------------------------------------
  // The tennis tournament's card
  // ---------------------------------------------------------------
  var DOW_ES = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'], DOW_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  function isoDay(s) { var r = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || '')); return r ? new Date(Date.UTC(+r[1], +r[2] - 1, +r[3])) : null; }
  function shortDay(s) {
    var d = isoDay(s);
    if (!d) return '';
    return T(DOW_ES[d.getUTCDay()] + ' ' + d.getUTCDate() + ' ' + MON3_ES[d.getUTCMonth()], DOW_EN[d.getUTCDay()] + ' ' + MON3_EN[d.getUTCMonth()] + ' ' + d.getUTCDate());
  }
  function tenis() {
    var t = S.tenis;
    if (!t || !t.show) return '';
    var a = isoDay(t.first), b = isoDay(t.last);
    var when = a && b ? T(a.getUTCDate() + ' ' + MON3_ES[a.getUTCMonth()] + ' – ' + b.getUTCDate() + ' ' + MON3_ES[b.getUTCMonth()], MON3_EN[a.getUTCMonth()] + ' ' + a.getUTCDate() + ' – ' + MON3_EN[b.getUTCMonth()] + ' ' + b.getUTCDate()) : '';
    var h = '<section class="fam-sec" aria-labelledby="fam-ten-h"><a class="fam-tenis" href="tenis.html"><div class="fam-art">' + ART.racket(64) + '</div><div>' +
      '<h2 id="fam-ten-h">' + esc(t.name) + '</h2><p class="fam-tmeta">' + esc([t.place, when].filter(Boolean).join(' · ')) + '</p>';
    if (!t.published) {
      var st = t.mine ? ({ yes: T('Estás inscrito', 'You are signed up'), no: T('Dijiste que no juegas', 'You said you are not playing'), maybe: T('Todavía no confirmas', 'You have not confirmed yet') })[t.mine.status] : '';
      h += '<p class="fam-tcta">' + esc(T('Inscríbete y revisa tu nivel', 'Sign up and check your level')) + '</p>' + (st ? '<p>' + esc(st + (t.mine.level ? T(' · nivel ', ' · level ') + t.mine.level : '')) + '</p>' : '');
    } else if (t.next) {
      var n = t.next, teams = Array.isArray(n.teams) ? n.teams.map(function(x) { return (x || []).join(T(' y ', ' & ')); }).join(T(' contra ', ' vs ')) : '';
      h += '<p class="fam-tcta">' + esc(T('Próximo partido', 'Next match') + (n.mine ? T(' (juegas tú)', ' (you play)') : '')) + '</p>' +
        '<p><b>' + esc(shortDay(n.day) + ' · ' + n.start) + '</b>' + (teams ? ' · ' + esc(teams) : '') + '</p>';
    } else {
      h += '<p class="fam-tcta">' + esc(T('Mira los resultados', 'See the results')) + '</p>';
    }
    return h + '</div><span class="fam-go">' + ART.go + '</span></a></section>';
  }
  // ---------------------------------------------------------------
  // Navidad: the Christmas play's card
  // ---------------------------------------------------------------
  var NAV_DOW = [['domingo', 'Sunday'], ['lunes', 'Monday'], ['martes', 'Tuesday'], ['miércoles', 'Wednesday'], ['jueves', 'Thursday'], ['viernes', 'Friday'], ['sábado', 'Saturday']];
  function navidad() {
    var n = S.navidad;
    if (!n || !n.show) return '';
    var d = isoDay(n.date), NA = window.NavidadArt;
    var when = d ? T(NAV_DOW[d.getUTCDay()][0] + ' ' + d.getUTCDate() + ' de ' + MON_ES[d.getUTCMonth()], NAV_DOW[d.getUTCDay()][1] + ', ' + MON_EN[d.getUTCMonth()] + ' ' + d.getUTCDate()) : '';
    var left = n.left === 0 ? T('¡Es hoy!', 'It\'s today!') : n.left === 1 ? T('Es mañana', 'It\'s tomorrow') : T('Faltan ' + n.left + ' días', n.left + ' days to go');
    var h = '<section class="fam-sec" aria-labelledby="fam-nav-h"><div class="fam-navidad">' +
      '<a class="fam-nhead" href="navidad.html"><div class="fam-art">' + APP_ART.navidad(64) + '</div><div>' +
      '<h2 id="fam-nav-h">' + esc(n.title) + '</h2><p class="fam-tmeta">' + esc([when, n.time, n.place].filter(Boolean).join(' · ')) + '</p>' +
      '<p class="fam-tcta">' + esc(left) + '</p></div><span class="fam-go">' + ART.go + '</span></a>';
    if (Array.isArray(n.roles) && n.roles.length) {
      h += '<ul class="fam-nroles">' + n.roles.map(function(r) {
        var given = String(r.who || '').trim().split(/\s+/)[0] + (r.nick ? ' «' + r.nick + '»' : '');
        var prog = r.total ? (r.done === r.total ? T('Disfraz listo', 'Costume ready') : T('Disfraz ' + r.done + '/' + r.total, 'Costume ' + r.done + '/' + r.total)) : '';
        return '<li><span class="fam-nav-av">' + (NA ? NA.avatar(r.art, { group: r.group }) : '') + '</span><span><b>' + esc(given + (typeof r.age === 'number' ? ' (' + r.age + ')' : '')) + '</b> ' + esc(r.name) +
          (prog ? '<small class="' + (r.done === r.total ? 'ok' : '') + '">' + esc(prog) + '</small>' : '') + '</span></li>';
      }).join('') + '</ul>';
    }
    return h + '</div></section>';
  }
  function loadNavidad() {
    var on = S.cfg && S.cfg.apps.some(function(a) { return a.id === 'navidad' && a.enabled; });
    if (!on) { S.navidad = null; return; }
    api('GET', '/api/family/navidad/next').then(function(d) { S.navidad = d && typeof d === 'object' ? d : null; render(); }, function() {});
  }

  // ---------------------------------------------------------------
  // Cancionero: the song of the day, or a birthday song
  // ---------------------------------------------------------------
  function cancionero() {
    var c = S.canc;
    if (!c || !c.show || !c.song) return '';
    var s = c.song, head;
    if (c.birthday && Array.isArray(c.people) && c.people.length) {
      var mine = c.people.some(function(p) { return p.me; });
      var names = c.people.filter(function(p) { return !p.me; }).map(function(p) { return p.nick || givenName(p.name); });
      var list = names.length > 1 ? names.slice(0, -1).join(', ') + T(' y ', ' and ') + names[names.length - 1] : names[0] || '';
      var poem = s.kind === 'poema';
      head = mine && !names.length ? (poem ? T('¡Feliz cumpleaños! Este poema es para ti', 'Happy birthday! This poem is for you') : T('¡Feliz cumpleaños! Te la cantamos', 'Happy birthday! We sing it to you'))
        : (mine ? T('¡Feliz cumpleaños a ti y a ', 'Happy birthday to you and ') + list + '!' : (names.length > 1 ? T('Hoy están de cumpleaños ', 'Today is the birthday of ') : T('Hoy está de cumpleaños ', 'Today is the birthday of ')) + list + (poem ? T(': ¡a recitarle!', ': let\'s recite it!') : T(': ¡a cantarle!', ': let\'s sing!')));
    } else head = s.kind === 'poema' ? T('Poema del día', 'Poem of the day') : T('Canción del día', 'Song of the day');
    return '<section class="fam-sec" aria-labelledby="fam-canc-h"><a class="fam-canc' + (c.birthday ? ' bday' : '') + '" href="cancionero.html#/s/' + encodeURIComponent(s.id) + '">' +
      '<div class="fam-art">' + APP_ART.cancionero(56) + '</div><div><p class="fam-tmeta">' + esc(head) + '</p>' +
      '<h2 id="fam-canc-h">' + esc(s.title) + '</h2>' + (s.firstLine ? '<p class="fam-cline">' + esc(s.firstLine) + '</p>' : s.credit ? '<p class="fam-cline">' + esc(s.credit) + '</p>' : '') +
      '</div><span class="fam-go">' + ART.go + '</span></a></section>';
  }
  function loadCancionero() {
    var on = S.cfg && S.cfg.apps.some(function(a) { return a.id === 'cancionero' && a.enabled; });
    if (!on) { S.canc = null; return; }
    api('GET', '/api/family/cancionero/today').then(function(d) { S.canc = d && typeof d === 'object' ? d : null; render(); }, function() {});
  }

  // ---------------------------------------------------------------
  // Álbumes: "Recuerdos", an album from around this date in a past year
  // ---------------------------------------------------------------
  function albumDate(d) {
    var m = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/.exec(String(d || ''));
    if (!m) return '';
    var en = lang() === 'en', mo = m[2] ? +m[2] - 1 : -1;
    if (m[3]) return en ? MON3_EN[mo] + ' ' + (+m[3]) + ', ' + m[1] : (+m[3]) + ' ' + MON3_ES[mo] + ' ' + m[1];
    if (m[2]) return en ? MON_EN[mo] + ' ' + m[1] : MON_ES[mo] + ' de ' + m[1];
    return m[1];
  }
  // Recuerdos: "Un día como hoy", a memory of this very day in an earlier year, else of the
  // nearest day within 3 days, said as it is ("Un día como ayer", "Por estas fechas, el …")
  function unDia() {
    var c = S.dia;
    if (!c || !c.show || !c.memory || !/^(?:v-[a-z0-9-]{1,40}|a-[a-z0-9][a-z0-9_-]{0,39}|r-[a-f0-9]{32})$/.test(c.memory.id || '')) return '';
    var m = c.memory, RE = window.RecuerdosEngine;
    var ago = c.years > 0 ? (c.years === 1 ? T('hace 1 año', 'a year ago') : T('hace ' + c.years + ' años', c.years + ' years ago')) : '';
    var off = typeof c.offset === 'number' ? c.offset : c.mode === 'day' ? 0 : null;
    var month = c.mode === 'month';
    var exact = m.date && RE ? RE.dateLabel({ y: m.date.y, m: m.date.m, d: m.date.d }, lang() === 'en' ? 'en' : 'es') : '';
    var head = off === 0 ? T('Un día como hoy', 'On this day') + (ago ? ' · ' + ago : '')
      : off === -1 ? T('Un día como ayer', 'On this day yesterday') + (ago ? ' · ' + ago : '')
      : off === 1 ? T('Un día como mañana', 'On this day tomorrow') + (ago ? ' · ' + ago : '')
      : off !== null && exact ? T('Por estas fechas, el ' + exact, 'Around this time, on ' + exact)
      : month ? T('Un mes como este', 'This month, years ago') + (ago ? ' · ' + ago : '')
      : T('Un recuerdo de la familia', 'A family memory');
    var pic = m.cover && /^\/api\/family\/[a-z]+\/[A-Za-z0-9_\/.-]+$/.test(m.cover) ? '<img src="' + esc(m.cover) + '" alt="" loading="lazy" decoding="async">'
      : (window.RecuerdosArt ? window.RecuerdosArt.placeholder(m.kind, m.id, '') : APP_ART.recuerdos(56));
    var label = m.date ? (lang() === 'en' && m.date.auto && window.RecuerdosEngine ? window.RecuerdosEngine.dateLabel(m.date, 'en') : m.date.label) : '';
    var far = off !== null && Math.abs(off) >= 2 && exact;
    // "Por estas fechas, el …" says the date already: under it the place and how long ago
    var meta = (far ? [label !== exact ? label : '', m.place, ago] : [label, m.place]).filter(Boolean).join(' · ');
    var open = m.kind === 'video' ? T('Ver el video', 'Watch the video') + (m.length ? ' · ' + Math.max(1, Math.round(m.length / 60)) + ' min' : '')
      : m.kind === 'album' ? T('Ver el álbum', 'See the album') : T('Escuchar la grabación', 'Listen to the recording');
    // the other memories of that day: Recuerdos filtered to it (?dia=MM-DD)
    var more = off === 0 && c.more > 0 && /^\d{2}-\d{2}$/.test(c.md || '') ? '<p class="fam-dmore"><a href="recuerdos.html?dia=' + esc(c.md) + '">' +
      esc(c.more === 1 ? T('y 1 más de ese día', 'and 1 more from that day') : T('y ' + c.more + ' más de ese día', 'and ' + c.more + ' more from that day')) + '</a></p>' : '';
    return '<section class="fam-sec" aria-labelledby="fam-recu-h"><a class="fam-recu fam-big fam-dia" href="recuerdos.html#' + esc(m.id) + '" data-seen="hub:memory:' + esc(m.id) + '">' +
      '<div class="fam-recu-pic">' + pic + '</div><div><p class="fam-tmeta">' + esc(head) + '</p>' +
      '<h2 id="fam-recu-h">' + esc(m.title) + '</h2>' + (meta ? '<p class="fam-rmeta">' + esc(meta) + '</p>' : '') +
      '<p class="fam-ropen">' + esc(open) + '</p></div></a>' + more + '</section>';
  }
  /** The device's own day, YYYY-MM-DD: "today" is the viewer's (the family is in Chile and California). */
  function localDay(now) {
    var d = now || new Date(), two = function(x) { return (x < 10 ? '0' : '') + x; };
    return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate());
  }
  function loadRecuerdos() {
    var on = S.cfg && S.cfg.apps.some(function(a) { return a.id === 'recuerdos' && a.enabled; });
    if (!on) { S.dia = null; return false; }
    var E = window.RecuerdosEngine, on = [];
    try { on = E ? E.apartStored(window.localStorage, S.me && S.me.id) : []; } catch (e) { on = []; }
    api('GET', '/api/family/recuerdos/today?date=' + localDay() + (on.length ? '&aparte=' + encodeURIComponent(on.join(',')) : '')).then(function(d) { S.dia = d && typeof d === 'object' ? d : null; render(); }, function() {});
    return true;
  }
  function recuerdos() {
    if (S.dia && S.dia.show) return unDia();
    var c = S.recu;
    if (!c || !c.show || !c.album) return '';
    var a = c.album;
    var head = c.mode === 'ago' && c.years > 0
      ? (c.years === 1 ? T('Hace 1 año', 'A year ago') : T('Hace ' + c.years + ' años', c.years + ' years ago'))
      : T('Un álbum de la familia', 'A family album');
    var pic = a.cover ? '<img src="' + esc(a.cover) + '" alt="" loading="lazy" decoding="async">'
      : (window.AlbumesArt ? window.AlbumesArt.placeholder(a.id, [], '') : APP_ART.albumes(56));
    var meta = [albumDate(a.date), a.place].filter(Boolean).join(' · ');
    return '<section class="fam-sec" aria-labelledby="fam-recu-h"><a class="fam-recu fam-big" href="' + esc(a.url) + '" target="_blank" rel="noopener noreferrer"' + (/^[a-z0-9][a-z0-9_-]{0,39}$/.test(a.id || '') ? ' data-seen="hub:album:' + a.id + '"' : '') + '>' +
      '<div class="fam-recu-pic">' + pic + '</div><div><p class="fam-tmeta">' + esc(T('Recuerdos', 'Memories') + ' · ' + head) + '</p>' +
      '<h2 id="fam-recu-h">' + esc(a.title) + '</h2>' + (meta ? '<p class="fam-rmeta">' + esc(meta) + '</p>' : '') +
      '<p class="fam-ropen">' + esc(T('Abrir en Google Fotos', 'Open in Google Photos')) + '</p></div></a></section>';
  }
  // with Recuerdos on, its "Un día como hoy" takes this card's place (albums included)
  function loadAlbumes() {
    if (loadRecuerdos()) { S.recu = null; return; }
    var on = S.cfg && S.cfg.apps.some(function(a) { return a.id === 'albumes' && a.enabled; });
    if (!on) { S.recu = null; return; }
    api('GET', '/api/family/albumes/today').then(function(d) { S.recu = d && typeof d === 'object' ? d : null; render(); }, function() {});
  }

  function loadTenis() {
    var on = S.cfg && S.cfg.apps.some(function(a) { return a.id === 'tenis' && a.enabled; });
    if (!on) { S.tenis = null; return; }
    api('GET', '/api/family/tenis/next').then(function(d) { S.tenis = d && typeof d === 'object' ? d : null; render(); }, function() {});
  }

  // ---------------------------------------------------------------
  // Members (admins)
  // ---------------------------------------------------------------
  // «Bruno · invitado»: the small tag a guest carries wherever people are listed
  function guestTag() { return ' <span class="fam-guest">' + esc(T('invitado', 'guest')) + '</span>'; }
  function hostOf(p) { return p && p.guest && p.host ? findPerson(p.host) : null; }
  function memberRow(p) {
    var status = p.signsIn ? T('Entra con su cuenta', 'Signs in') : p.email ? T('Todavía no ha entrado', 'Has not signed in yet') : T('No entra', 'Does not sign in');
    var host = hostOf(p);
    var tree = p.treeId ? (p.treeName ? T('Árbol: ', 'Tree: ') + p.treeName : p.treeMissing ? T('Ya no está en el árbol', 'No longer in the tree') : T('En el árbol', 'In the tree')) : T('Sin persona del árbol', 'No one in the tree yet');
    var h = '<li class="fam-mrow" data-id="' + esc(p.id) + '"><div class="fam-mwho"><b>' + esc(p.name) + (p.nick ? ' <i class="fam-nick">«' + esc(p.nick) + '»</i>' : '') + (p.isAdmin ? ' <span class="fam-pill">' + esc(T('admin', 'admin')) + '</span>' : '') + (p.waiting ? ' <span class="fam-pill wait">' + esc(T('esperando', 'waiting')) + '</span>' : '') + (p.guest ? guestTag() : '') + '</b>' +
      (p.guest ? '<small>' + esc(host ? T('Invitado por ', 'Invited by ') + host.name : T('Sin anfitrión', 'No host')) + '</small>' : '') +
      '<small>' + esc(status) + (p.email ? ' · ' + esc(p.email) : '') + '</small>' +
      '<small' + (p.treeMissing ? ' class="warn"' : '') + '>' + esc(tree) + (validBday(p.birthday) ? ' · ' + esc(T('cumple el ', 'birthday ') + dayName(p.birthday.m, p.birthday.d)) : '') + '</small>' +
      (Array.isArray(p.circles) && !p.isAdmin ? '<small class="fam-mcirc">' + esc(T('Ve: ', 'Sees: ') + scopeText(p.circles)) + '</small>' : '') + '</div>';
    if (S.mf && S.mf.id === p.id) return h + memberForm() + '</li>';
    if (S.mdel === p.id) {
      return h + '<div class="fam-mconfirm" role="group"><p>' + esc(T('¿Quitar a ' + p.name + ' de la lista? Lo que las apps guardaron de esta persona se queda.', 'Take ' + p.name + ' off the list? What the apps saved for them stays.')) + '</p>' +
        '<div class="fam-row"><button class="fam-btn small danger" type="button" data-act="mdelok" data-id="' + esc(p.id) + '">' + esc(T('Sí, quitar', 'Yes, remove')) + '</button>' +
        '<button class="fam-btn small ghost" type="button" data-act="mdelno">' + esc(T('No', 'No')) + '</button></div></div></li>';
    }
    return h + '<div class="fam-row"><button class="fam-btn small' + (p.waiting ? '' : ' ghost') + '" type="button" data-act="medit" data-id="' + esc(p.id) + '">' + esc(p.waiting ? T('Dar acceso', 'Let them in') : T('Editar', 'Edit')) + '</button>' +
      (p.signsIn ? '' : '<button class="fam-btn small danger" type="button" data-act="mdel" data-id="' + esc(p.id) + '">' + esc(T('Quitar', 'Remove')) + '</button>') + '</div></li>';
  }

  function memberResults() {
    var F = S.mf;
    if (!F || !F.q) return '';
    if (F.searching && !F.results) return '<p class="fam-note">' + esc(T('Buscando…', 'Searching…')) + '</p>';
    if (F.noTree) return '<p class="fam-note">' + esc(T('Todavía no hay un árbol en el sitio.', 'There is no tree on the site yet.')) + '</p>';
    if (!F.results || !F.results.length) return '<p class="fam-note">' + esc(T('Nadie con ese nombre en el árbol.', 'Nobody by that name in the tree.')) + '</p>';
    return F.results.map(function(r) {
      var taken = r.member && r.member !== F.id;
      var years = r.by ? (r.dead ? r.by + '–' + (r.dy || '?') : T('n. ', 'b. ') + r.by) : '';
      return '<button class="fam-mpick" type="button" data-act="mpick" data-tid="' + esc(r.id) + '" data-name="' + esc(r.name) + '"' + (taken ? ' disabled' : '') + '>' +
        '<b>' + esc(r.name) + (r.nick ? ' «' + esc(r.nick) + '»' : '') + '</b><small>' + esc(years) + (taken ? (years ? ' · ' : '') + esc(T('ya está en la lista', 'already on the list')) : '') + '</small></button>';
    }).join('');
  }

  // "Invitado por / a cargo de": anyone on the roster but the guest themselves, the family first
  function hostSelect(F) {
    var opt = function(p) { return '<option value="' + esc(p.id) + '"' + (F.host === p.id ? ' selected' : '') + '>' + esc(p.name + (p.nick ? ' «' + p.nick + '»' : '')) + '</option>'; };
    var others = (S.people || []).filter(function(p) { return p.id !== F.id; });
    var fam = others.filter(function(p) { return !p.guest; }), gs = others.filter(function(p) { return p.guest; });
    return '<label for="fam-mhost">' + esc(T('Invitado por / a cargo de (opcional)', 'Invited by / in the care of (optional)')) + '</label>' +
      '<select id="fam-mhost" class="fam-input"><option value="">' + esc(T('Nadie', 'Nobody')) + '</option>' +
      (fam.length ? '<optgroup label="' + esc(T('Familia', 'Family')) + '">' + fam.map(opt).join('') + '</optgroup>' : '') +
      (gs.length ? '<optgroup label="' + esc(T('Invitados', 'Guests')) + '">' + gs.map(opt).join('') + '</optgroup>' : '') + '</select>' +
      '<p class="fam-note">' + esc(T('Quien lo invitó puede anotarlo en las apps, como a sus hijos.', 'Whoever invited them can sign them up in the apps, like their own kids.')) + '</p>';
  }
  // Familia or Invitado: an existing member switches here; a new one comes from its own button
  function kindSwitch(F) {
    if (!F.id) return '';
    var b = function(g, label) { return '<button type="button" data-act="mkind" data-guest="' + (g ? 1 : 0) + '" aria-pressed="' + (!!F.guest === g) + '">' + esc(label) + '</button>'; };
    return '<span class="fam-mlabel" id="fam-mkind-l">' + esc(T('Es de', 'They are')) + '</span>' +
      '<div class="fam-seg" role="group" aria-labelledby="fam-mkind-l">' + b(false, T('La familia', 'Family')) + b(true, T('Invitado', 'A guest')) + '</div>';
  }
  // ---- Círculos (admins): what a member may see, and the circles themselves ----
  function circleName(id) { var c = S.circ && S.circ.circles.filter(function(x) { return x.id === id; })[0]; return c ? c.name : '?'; }
  function scopeText(list) { return list.length ? list.map(circleName).join(', ') : T('nada', 'nothing'); }
  // "Qué puede ver": Todo, or one or more circles (admins always see everything)
  function scopeField(F) {
    if (!S.circ || !S.circ.ok || F.isAdmin) return '';
    var cs = S.circ.circles;
    var radio = function(v, label) { return '<label class="fam-switch"><input type="radio" name="fam-mscope" data-scope="' + v + '"' + (F.scope === v ? ' checked' : '') + '><span>' + label + '</span></label>'; };
    var h = '<fieldset class="fam-scope"><legend>' + esc(T('Qué puede ver', 'What they may see')) + '</legend>' +
      (F.waiting ? '<p class="fam-msg err">' + esc(T('Está esperando. Elige qué puede ver y guarda: entra en ese momento.', 'They are waiting. Choose what they may see and save: they are in at once.')) + '</p>' : '') +
      radio('all', esc(T('Todo', 'Everything')) + '<small>' + esc(T('Todas las apps y todos los recuerdos, como hasta ahora.', 'Every app and every memory, as until now.')) + '</small>') +
      radio('some', esc(T('Solo lo de algunos círculos', 'Only some circles')) + '<small>' + esc(T('Recuerdos de esos círculos y el árbol para mirar. Nada más.', 'The memories of those circles and the tree to look at. Nothing else.')) + '</small>');
    if (F.scope === 'some') {
      h += cs.length ? '<div class="fam-scopelist">' + cs.map(function(c) {
        return '<label class="fam-switch"><input type="checkbox" data-mcircle="' + esc(c.id) + '"' + (F.circles.indexOf(c.id) >= 0 ? ' checked' : '') + '><span>' + esc(c.name) + '</span></label>';
      }).join('') + '</div>' : '<p class="fam-note">' + esc(T('Todavía no hay círculos: créalos más abajo, en «Círculos».', 'There are no circles yet: make them below, in "Circles".')) + '</p>';
      if (!F.circles.length) h += '<p class="fam-note">' + esc(T('Sin ningún círculo marcado no ve nada.', 'With no circle ticked they see nothing.')) + '</p>';
    }
    return h + '</fieldset>';
  }
  function circleWhy(m) {
    if (m.excluded) return T('Quitado de este círculo', 'Taken out of this circle');
    var why = [];
    if (m.people && m.people.length) why.push(T('sale ', 'shows ') + m.people.join(', '));
    if (m.hand) why.push(T('puesto a mano', 'put in by hand'));
    if (m.album) why.push(T('álbum del círculo', 'the circle’s album'));
    return why.join(' · ');
  }
  function circleReportHtml(c) {
    var X = S.cx;
    if (!X.report || X.report.id !== c.id) return '';
    if (X.report.loading) return '<p class="fam-note">' + esc(T('Cargando…', 'Loading…')) + '</p>';
    if (X.report.err) return '<p class="fam-msg err">' + esc(T('No se pudo cargar. Inténtalo otra vez.', 'It could not be loaded. Try again.')) + '</p>';
    var list = X.report.memories, n = list.filter(function(m) { return m.in; }).length;
    return '<div class="fam-creport"><h4>' + esc(T('Qué ve este círculo: ', 'What this circle sees: ') + n + ' ' + (n === 1 ? T('recuerdo', 'memory') : T('recuerdos', 'memories'))) + '</h4>' +
      (list.length ? '<ul class="fam-cmems">' + list.map(function(m) {
        return '<li class="fam-cmem' + (m.in ? '' : ' out') + '"><span><b>' + esc(m.title || T('Sin título', 'Untitled')) + '</b><small>' + esc((m.date ? m.date + ' · ' : '') + circleWhy(m)) + '</small></span>' +
          '<button class="fam-btn small ' + (m.excluded ? '' : 'ghost') + '" type="button" data-act="cex" data-id="' + esc(c.id) + '" data-mem="' + esc(m.id) + '" data-on="' + (m.excluded ? 1 : 0) + '">' + esc(m.excluded ? T('Volver a poner', 'Put back') : T('Quitar', 'Take out')) + '</button></li>';
      }).join('') + '</ul>' : '<p class="fam-empty">' + esc(T('Todavía nada: agrega personas, o pon recuerdos a mano desde su menú en Recuerdos.', 'Nothing yet: add people, or put memories in by hand from their menu in Recuerdos.')) + '</p>') + '</div>';
  }
  function circlePeopleHtml(c) {
    var X = S.cx;
    if (X.people !== c.id) return '';
    var res = '';
    if (X.q) {
      res = X.results === null ? '<p class="fam-note">' + esc(T('Buscando…', 'Searching…')) + '</p>'
        : !X.results.length ? '<p class="fam-note">' + esc(T('Nadie con ese nombre en el árbol.', 'Nobody by that name in the tree.')) + '</p>'
        : X.results.map(function(r) {
          var has = c.people.some(function(p) { return p.id === r.id; });
          return '<button class="fam-mpick" type="button" data-act="cpadd" data-id="' + esc(c.id) + '" data-tid="' + esc(r.id) + '"' + (has ? ' disabled' : '') + '><b>' + esc(r.name) + '</b><small>' + esc(has ? T('ya está', 'already in') : r.by ? T('n. ', 'b. ') + r.by : '') + '</small></button>';
        }).join('');
    }
    return '<div class="fam-mform"><p class="fam-mtree">' + esc(T('Ve los recuerdos donde sale cualquiera de estas personas del árbol:', 'Sees the memories where any of these people of the tree appear:')) + '</p>' +
      (c.people.length ? '<ul class="fam-cppl">' + c.people.map(function(p) {
        return '<li><span' + (p.gone ? ' class="warn"' : '') + '>' + esc(p.gone ? p.id + ' ' + T('(ya no está en el árbol)', '(no longer in the tree)') : p.name) + '</span><button class="fam-link" type="button" data-act="cprm" data-id="' + esc(c.id) + '" data-tid="' + esc(p.id) + '" aria-label="' + esc(T('Quitar a ', 'Remove ') + p.name) + '">' + esc(T('Quitar', 'Remove')) + '</button></li>';
      }).join('') + '</ul>' : '<p class="fam-empty">' + esc(T('Nadie todavía.', 'Nobody yet.')) + '</p>') +
      '<label for="fam-cq">' + esc(T('Agregar a alguien del árbol', 'Add someone from the tree')) + '</label>' +
      '<input id="fam-cq" class="fam-input" type="search" autocomplete="off" maxlength="80" value="' + esc(X.q) + '" placeholder="' + esc(T('Nombre…', 'Name…')) + '">' +
      '<div class="fam-mres" id="fam-cres">' + res + '</div>' +
      '<div class="fam-row"><button class="fam-btn small ghost" type="button" data-act="cpdone">' + esc(T('Listo', 'Done')) + '</button></div></div>';
  }
  function circleRow(c) {
    var X = S.cx, busy = X.busy;
    var h = '<li class="fam-mrow fam-crow" data-id="' + esc(c.id) + '"><div class="fam-mwho"><b>' + esc(c.name) + '</b>' +
      '<small>' + esc(T('Personas: ', 'People: ')) + esc(c.people.length ? c.people.map(function(p) { return p.name; }).join(', ') : T('nadie todavía', 'nobody yet')) + '</small>' +
      '<small>' + esc(T('Lo ven: ', 'Seen by: ')) + esc(c.members.length ? c.members.map(function(m) { return m.name; }).join(', ') : T('nadie todavía', 'nobody yet')) + '</small>' +
      ((c.include.length || c.albums.length || c.exclude.length) ? '<small>' + esc(c.include.length + ' ' + T('a mano', 'by hand') + ' · ' + c.albums.length + ' ' + T('álbumes', 'albums') + ' · ' + c.exclude.length + ' ' + T('quitados', 'taken out')) + '</small>' : '') + '</div>';
    if (X.rename === c.id) {
      h += '<div class="fam-mform"><label for="fam-cren">' + esc(T('Nombre del círculo', 'Circle name')) + '</label><input id="fam-cren" class="fam-input" maxlength="40" autocomplete="off" value="' + esc(X.renameVal) + '">' +
        '<div class="fam-row"><button class="fam-btn small" type="button" data-act="crensave" data-id="' + esc(c.id) + '"' + (busy ? ' disabled' : '') + '>' + esc(T('Guardar', 'Save')) + '</button><button class="fam-btn small ghost" type="button" data-act="crencancel">' + esc(T('Cancelar', 'Cancel')) + '</button></div></div>';
    } else if (X.del === c.id) {
      h += '<div class="fam-mconfirm" role="group"><p>' + esc(T('¿Borrar el círculo «' + c.name + '»? Los recuerdos no se tocan.', 'Delete the circle "' + c.name + '"? The memories are not touched.')) + '</p>' +
        '<div class="fam-row"><button class="fam-btn small danger" type="button" data-act="cdelok" data-id="' + esc(c.id) + '">' + esc(T('Sí, borrar', 'Yes, delete')) + '</button><button class="fam-btn small ghost" type="button" data-act="cdelno">' + esc(T('No', 'No')) + '</button></div></div>';
    } else {
      var open = X.report && X.report.id === c.id;
      h += '<div class="fam-row fam-cacts"><button class="fam-btn small ghost" type="button" data-act="cshow" data-id="' + esc(c.id) + '" aria-expanded="' + !!open + '">' + esc(open ? T('Ocultar lo que ve', 'Hide what it sees') : T('Qué ve', 'What it sees')) + '</button>' +
        '<button class="fam-btn small ghost" type="button" data-act="cppl" data-id="' + esc(c.id) + '">' + esc(T('Personas', 'People')) + '</button>' +
        '<button class="fam-btn small ghost" type="button" data-act="cren" data-id="' + esc(c.id) + '">' + esc(T('Cambiar nombre', 'Rename')) + '</button>' +
        '<button class="fam-btn small ghost" type="button" data-act="cprev" data-id="' + esc(c.id) + '">' + esc(T('Ver como este círculo', 'View as this circle')) + '</button>' +
        (c.members.length ? '' : '<button class="fam-btn small danger" type="button" data-act="cdel" data-id="' + esc(c.id) + '">' + esc(T('Borrar', 'Delete')) + '</button>') + '</div>';
    }
    return h + circlePeopleHtml(c) + circleReportHtml(c) + '</li>';
  }
  function circlesAdmin() {
    if (!S.circ) return '';
    var X = S.cx;
    var h = '<div class="fam-circles" id="fam-circles"><h3>' + esc(T('Círculos', 'Circles')) + '</h3>' +
      '<p class="fam-note">' + esc(T('Para quien solo debe ver una parte de los recuerdos (otra rama de la familia, por ejemplo). Un círculo ve los recuerdos donde sale alguien de sus personas, más los que pongas a mano, menos los que quites. Quien tiene un círculo ve Recuerdos y el árbol (sin cambiarlo), nada más. Se le da un círculo en «Editar», en su fila de miembro.', 'For someone who should see only part of the memories (another branch of the family, say). A circle sees the memories where one of its people appears, plus those you put in by hand, minus those you take out. Someone with a circle sees Recuerdos and the tree (without changing it), nothing else. You give someone a circle with "Edit", on their member row.')) + '</p>';
    if (!S.circ.ok) h += '<p class="fam-msg err" role="alert">' + esc(T('El archivo de los círculos (_circulos.json) no se puede leer: quien tiene un círculo no ve nada hasta que se arregle a mano en el servidor. Nada se cambia desde aquí mientras tanto.', 'The circles file (_circulos.json) does not read: whoever has a circle sees nothing until it is fixed by hand on the server. Nothing is changed from here meanwhile.')) + '</p>';
    else {
      h += S.circ.circles.length ? '<ul class="fam-mlist">' + S.circ.circles.map(circleRow).join('') + '</ul>' : '<p class="fam-empty">' + esc(T('Todavía no hay círculos.', 'No circles yet.')) + '</p>';
      h += '<label class="fam-mlabel" for="fam-cnew">' + esc(T('Un círculo nuevo', 'A new circle')) + '</label><div class="fam-row"><input id="fam-cnew" class="fam-input" maxlength="40" autocomplete="off" value="' + esc(X.newName) + '" placeholder="' + esc(T('Por ejemplo: Rama del sur', 'For example: The southern branch')) + '">' +
        '<button class="fam-btn small" type="button" data-act="cnew"' + (X.busy ? ' disabled' : '') + '>' + esc(T('Crear', 'Create')) + '</button></div>';
    }
    if (X.msg) h += '<p class="fam-msg ' + (X.msg.err ? 'err' : 'ok') + '" role="status">' + esc(X.msg.text) + '</p>';
    return h + '</div>';
  }

  function memberForm() {
    var F = S.mf;
    return '<div class="fam-mform">' + kindSwitch(F) +
      '<label for="fam-mq">' + esc(T('Buscar en el árbol', 'Search the tree')) + '</label>' +
      '<input id="fam-mq" class="fam-input" type="search" autocomplete="off" maxlength="80" value="' + esc(F.q) + '" placeholder="' + esc(T('Nombre…', 'Name…')) + '">' +
      '<div class="fam-mres" id="fam-mres">' + memberResults() + '</div>' +
      '<p class="fam-mtree">' + (F.treeId
        ? esc(T('Persona del árbol: ', 'Person in the tree: ')) + '<b>' + esc(F.treeName || F.treeId) + '</b> <button class="fam-link" type="button" data-act="mtreeclear">' + esc(T('Quitar', 'Clear')) + '</button>'
        : esc(T('Persona del árbol: ninguna todavía', 'Person in the tree: none yet'))) + '</p>' +
      '<label for="fam-mname">' + esc(T('Nombre', 'Name')) + '</label>' +
      '<input id="fam-mname" class="fam-input" type="text" maxlength="40" autocomplete="off" value="' + esc(F.name) + '">' +
      '<label for="fam-mnick">' + esc(T('Apodo (opcional)', 'Nickname (optional)')) + '</label>' +
      '<input id="fam-mnick" class="fam-input" type="text" maxlength="20" autocomplete="off" value="' + esc(F.nick) + '" placeholder="' + esc(T('Cómo le dice la familia, por ejemplo: Chispa', 'What the family calls them, for example: Chispa')) + '">' +
      (F.guest ? hostSelect(F) : '') +
      '<label for="fam-mmail">' + esc(T('Correo (si va a entrar)', 'Email (if they will sign in)')) + '</label>' +
      '<input id="fam-mmail" class="fam-input" type="email" inputmode="email" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="254" value="' + esc(F.email) + '"' + (F.account ? ' disabled' : '') + ' placeholder="' + esc(T('opcional', 'optional')) + '">' +
      '<p class="fam-note">' + esc(F.account ? T('Ya entra con este correo.', 'They already sign in with this email.') : T('Si alguien entra con este correo, es este mismo miembro, no uno nuevo.', 'If someone signs in with this email, they are this same member, not a new one.')) + '</p>' +
      scopeField(F) +
      (F.err ? '<p class="fam-msg err" role="alert">' + esc(F.err) + '</p>' : '') +
      '<div class="fam-row"><button class="fam-btn small" type="button" data-act="msave"' + (S.msaving ? ' disabled' : '') + '>' + esc(S.msaving ? T('Guardando…', 'Saving…') : T('Guardar', 'Save')) + '</button>' +
      '<button class="fam-btn small ghost" type="button" data-act="mcancel">' + esc(T('Cancelar', 'Cancel')) + '</button></div></div>';
  }

  function membersAdmin() {
    if (!S.people || !S.people.length || S.people[0].isAdmin === undefined) return '';
    var waiting = S.people.filter(function(p) { return p.waiting; });
    var fam = family().filter(function(p) { return !p.waiting; }), gs = S.people.filter(function(p) { return p.guest && !p.waiting; });
    var adding = S.mf && !S.mf.id;
    var h = '<div class="fam-members">';
    if (waiting.length) {
      h += '<div class="fam-waiting" id="fam-waiting"><h3>' + esc(T('Esperando acceso', 'Waiting to get in')) + '</h3>' +
        '<p class="fam-note">' + esc(T('Entraron con Cloudflare Access, pero nadie los esperaba en la lista. No ven nada hasta que digas qué pueden ver.', 'They signed in through Cloudflare Access, but nobody expected them on the list. They see nothing until you say what they may see.')) + '</p>' +
        '<ul class="fam-mlist">' + waiting.map(memberRow).join('') + '</ul></div>';
    }
    h += '<h3>' + esc(T('Miembros de la familia', 'Family members')) + '</h3>' +
      '<p class="fam-note">' + esc(T('Todos los de la familia, entren o no (los nietos también). Las apps anotan a cada uno por esta lista; el cumpleaños sale de su persona en el árbol.', 'Everyone in the family, whether they sign in or not (the grandchildren too). The apps sign each one up from this list; the birthday comes from their person in the tree.')) + '</p>' +
      '<ul class="fam-mlist">' + fam.map(memberRow).join('') + '</ul>';
    if (adding && !S.mf.guest) h += '<h3>' + esc(T('Un miembro nuevo', 'A new member')) + '</h3>' + memberForm();
    else h += '<p><button class="fam-btn small ghost" type="button" data-act="madd">' + esc(T('Agregar un miembro', 'Add a member')) + '</button></p>';
    h += '<h3 id="fam-guests-h">' + esc(T('Invitados', 'Guests')) + '</h3>' +
      '<p class="fam-note">' + esc(T('Los que vienen a un evento sin ser de la familia (los primos de otra rama, sus hijos). Se pueden elegir en las apps, después de la familia, con la marca «invitado»; no salen en los cumpleaños.', 'People who come to an event without being of the family (cousins from another branch, their kids). They can be picked in the apps, after the family, marked "guest"; they are not in the birthdays.')) + '</p>' +
      (gs.length ? '<ul class="fam-mlist fam-glist">' + gs.map(memberRow).join('') + '</ul>' : '<p class="fam-empty">' + esc(T('Todavía no hay invitados.', 'No guests yet.')) + '</p>');
    if (adding && S.mf.guest) h += '<h3>' + esc(T('Un invitado nuevo', 'A new guest')) + '</h3>' + memberForm();
    else h += '<p><button class="fam-btn small ghost" type="button" data-act="gadd">' + esc(T('Agregar invitado', 'Add a guest')) + '</button></p>';
    if (S.mmsg) h += '<p class="fam-msg ' + (S.mmsg.err ? 'err' : 'ok') + '" role="status">' + esc(S.mmsg.text) + '</p>';
    return h + '<p class="fam-note">' + esc(T('Quién puede entrar se decide en Cloudflare Access; los administradores, en el servidor (FAMILY_ADMINS). Alguien que entra sin estar en esta lista espera hasta que le des acceso.', 'Who can sign in is set in Cloudflare Access; the admins, on the server (FAMILY_ADMINS). Someone who signs in without being on this list waits until you let them in.')) + '</p></div>' + circlesAdmin();
  }

  function draftFrom(cfg) {
    var apps = {};
    cfg.apps.forEach(function(a) { apps[a.id] = !!a.enabled; });
    var hb = cfg.hub || {};
    return {
      apps: apps,
      hub: { caption: typeof hb.caption === 'string' ? hb.caption : '', focus: FOCUS.indexOf(hb.focus) >= 0 ? hb.focus : 'centro' },
      links: cfg.links.map(function(k) {
        return { title: { es: (k.title && k.title.es) || '', en: (k.title && k.title.en) || '' }, about: { es: (k.about && k.about.es) || '', en: (k.about && k.about.en) || '' }, url: k.url || '' };
      })
    };
  }

  // The family photo (admins): upload or remove it now; the caption and focus go with "Guardar ajustes".
  function photoAdmin() {
    var D = S.draft, src = photoSrc();
    var h = '<div class="fam-photoset"><h3>' + esc(T('Foto de la familia', 'Family photo')) + '</h3>' +
      '<p class="fam-note">' + esc(T('Una foto ancha de todos juntos, arriba de la página. Solo la ve la familia.', 'A wide photo of everyone together, at the top of the page. Only the family sees it.')) + '</p>';
    if (src) h += '<img class="fam-pthumb f-' + esc(D.hub.focus) + '" src="' + esc(src) + '" alt="">';
    h += '<div class="fam-row"><label class="fam-btn small ghost fam-file">' + ART.camera + '<span>' + esc(src ? T('Cambiar la foto', 'Replace the photo') : T('Subir una foto', 'Upload a photo')) + '</span>' +
      '<input type="file" id="fam-pfile" data-act="photo" accept="image/jpeg,image/png,image/webp"' + (S.pbusy ? ' disabled' : '') + '></label>' +
      (src && !S.pask ? '<button class="fam-btn small danger" type="button" data-act="photoask">' + esc(T('Quitar la foto', 'Remove the photo')) + '</button>' : '') + '</div>';
    if (src && S.pask) {
      h += '<div class="fam-mconfirm" role="group"><p>' + esc(T('¿Quitar la foto? La página queda con el saludo solo.', 'Remove the photo? The page keeps just the greeting.')) + '</p>' +
        '<div class="fam-row"><button class="fam-btn small danger" type="button" data-act="photodel">' + esc(T('Sí, quitar', 'Yes, remove')) + '</button>' +
        '<button class="fam-btn small ghost" type="button" data-act="photokeep">' + esc(T('No', 'No')) + '</button></div></div>';
    }
    if (S.pmsg) h += '<p class="fam-msg ' + (S.pmsg.err ? 'err' : 'ok') + '" role="status">' + esc(S.pmsg.text) + '</p>';
    h += '<label class="fam-plabel" for="fam-pcap">' + esc(T('Pie de foto (opcional)', 'Caption (optional)')) + '</label>' +
      '<input class="fam-input" id="fam-pcap" maxlength="80" autocomplete="off" value="' + esc(D.hub.caption) + '" placeholder="' + esc(T('Por ejemplo: Panguipulli, enero de 2020', 'For example: Panguipulli, January 2020')) + '">' +
      '<fieldset class="fam-focus"><legend>' + esc(T('Qué parte se ve en el teléfono', 'What part shows on a phone')) + '</legend>' +
      FOCUS.map(function(f) {
        var t = { arriba: T('Arriba', 'Top'), centro: T('Centro', 'Middle'), abajo: T('Abajo', 'Bottom') }[f];
        return '<label><input type="radio" name="fam-pfocus" data-focus="' + f + '"' + (D.hub.focus === f ? ' checked' : '') + '><span>' + esc(t) + '</span></label>';
      }).join('') + '</fieldset>' +
      '<p class="fam-note">' + esc(T('El texto y el encuadre se guardan con «Guardar ajustes».', 'The caption and the framing are saved with "Save settings".')) + '</p></div>';
    return h;
  }

  // Actividad (who uses the site): only for the people the server says may see it
  function activityLink() {
    if (!S.me.canSeeActivity) return '';
    return '<a class="fam-actlink" href="actividad.html"><span class="fam-actico" aria-hidden="true">' + ART.chart + '</span><span><b>' + esc(T('Actividad del sitio', 'Site activity')) + '</b>' +
      '<small>' + esc(T('Quién entra, cuánto rato y qué abre. Solo tú lo ves.', 'Who comes in, for how long and what they open. Only you see it.')) + '</small></span><span class="fam-go">' + ART.go + '</span></a>';
  }

  function admin() {
    if (!S.me.isAdmin && S.me.canSeeActivity) {
      // a viewer of Actividad who is not an admin: settings with just that
      return '<details class="fam-admin" id="fam-admin"' + (S.adminOpen ? ' open' : '') + '><summary>' + ART.gear + '<span>' + esc(T('Ajustes', 'Settings')) + '</span>' + ART.chev + '</summary><div class="fam-admin-body">' + activityLink() + '</div></details>';
    }
    if (!S.me.isAdmin || !S.cfg) return '';
    if (!S.draft) S.draft = draftFrom(S.cfg);
    var D = S.draft;
    var h = '<details class="fam-admin" id="fam-admin"' + (S.adminOpen ? ' open' : '') + '><summary>' + ART.gear + '<span>' + esc(T('Ajustes (administrador)', 'Settings (admin)')) + '</span>' + ART.chev + '</summary><div class="fam-admin-body">';
    h += activityLink();
    h += photoAdmin();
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
    h += membersAdmin();
    return h + '</div></details>';
  }

  function foot() {
    return '<footer class="fam-foot"><span>' + (S.email ? esc(T('Entraste como ', 'Signed in as ') + S.email) : '') + '</span>' +
      '<a class="fam-link" href="/cdn-cgi/access/logout">' + esc(T('Salir', 'Sign out')) + '</a>' +
      '<p class="fam-privacy">' + esc(T('El sitio anota qué páginas se visitan, para ver cómo se usa. Solo lo ve quien organiza el sitio.', 'The site notes which pages are visited, to see how it is used. Only the site’s organizer sees it.')) + '</p></footer>';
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
    // "Un día como hoy" first, big; "Ponme recuerdos"; the three choices; what is coming and the
    // song of the day; then, quieter: the family photo, "Más", the install hint, the settings, the footer
    root.innerHTML = top() + recuerdos() + ponme() + doors() + events() + cancionero() + banner() + more() + installHint() + admin() + foot();
  }

  function elsewhere() {
    root.innerHTML = '<section class="fam-hello">' + ART.hills() + '<h1>Familia</h1>' +
      '<p>Esta página es la entrada de la familia en zavalaguzman.com. · This page is the family’s home at zavalaguzman.com.</p>' +
      '<a class="fam-btn" href="index.html">Ir a las apps · Go to the apps</a></section>';
  }

  // ---------------------------------------------------------------
  // Actions
  // ---------------------------------------------------------------
  function setMe(d) {
    if (!d || typeof d !== 'object' || typeof d.id !== 'string') return;
    S.me = { id: d.id, name: String(d.name || ''), named: !!d.named, lang: d.lang || 'es', isAdmin: !!d.isAdmin, canSeeActivity: d.canSeeActivity === true, limited: d.limited === true };
    if (typeof d.email === 'string') S.email = d.email;
    if (typeof zsFamilySetMe === 'function') zsFamilySetMe(S.me);
  }

  // The roster, and with it the person's own name: an admin who renames themselves sees it at once
  function setPeople(list) {
    S.people = list;
    var mine = S.me ? list.filter(function(p) { return p.id === S.me.id; })[0] : null;
    if (mine && typeof mine.name === 'string' && mine.name && mine.name !== S.me.name) {
      S.me.name = mine.name; S.me.named = true;
      if (typeof zsFamilySetMe === 'function') zsFamilySetMe(S.me);
    }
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
    var cap = String(D.hub.caption || '').replace(/\s+/g, ' ').trim();
    if (cap.length > 80) { S.msg = { err: 1, text: T('El pie de foto puede tener hasta 80 letras.', 'The caption is at most 80 characters.') }; render(); return; }
    var body = { apps: D.apps, hub: { caption: cap, focus: D.hub.focus }, links: D.links.map(function(k) { return { title: { es: k.title.es, en: k.title.en }, about: { es: k.about.es, en: k.about.en }, url: String(k.url).trim() }; }) };
    api('PUT', '/api/family/config', body).then(function(cfg) {
      S.cfg = cfg; S.draft = draftFrom(cfg); S.saving = false;
      S.msg = { text: T('Ajustes guardados.', 'Settings saved.') }; S.pmsg = null; render();
      loadTenis(); loadNavidad(); loadCancionero(); loadAlbumes();
    }, function(e) {
      S.saving = false;
      S.msg = { err: 1, text: e && e.status === 403 ? T('Solo un administrador puede cambiar los ajustes.', 'Only an admin can change the settings.') : T('No se pudo guardar: ', 'It could not be saved: ') + (e && e.message || '') };
      render();
    });
  }

  // ---- the family photo (admins) ----
  function photoDone(d, text) {
    S.pbusy = false; S.pask = false; S.pbroken = null;
    if (S.cfg) { S.cfg.hub = Object.assign({}, S.cfg.hub || {}, { photo: d && typeof d.photo === 'string' ? d.photo : null }); }
    S.pmsg = { text: text }; render();
  }
  function photoFailed(e) {
    S.pbusy = false; S.pask = false;
    S.pmsg = { err: 1, text: e && e.status === 403 ? T('Solo un administrador puede cambiar la foto.', 'Only an admin can change the photo.')
      : e && e.status === 413 ? T('La foto es demasiado grande (máximo 10 MB).', 'The photo is too large (10 MB at most).')
      : e && e.status === 415 ? T('La foto tiene que ser JPEG, PNG o WebP.', 'The photo must be a JPEG, PNG or WebP picture.')
      : T('No se pudo guardar la foto. Inténtalo otra vez.', 'The photo could not be saved. Try again.') };
    render();
  }
  function uploadPhoto(input) {
    var f = input && input.files && input.files[0];
    if (!f || S.pbusy) return;
    if (!/^image\/(jpeg|png|webp)$/.test(f.type)) { S.pmsg = { err: 1, text: T('La foto tiene que ser JPEG, PNG o WebP.', 'The photo must be a JPEG, PNG or WebP picture.') }; render(); return; }
    if (f.size > MAX_PHOTO) { S.pmsg = { err: 1, text: T('La foto es demasiado grande (máximo 10 MB).', 'The photo is too large (10 MB at most).') }; render(); return; }
    S.pbusy = true; S.pmsg = { text: T('Subiendo la foto…', 'Uploading the photo…') }; render();
    fetch('/api/family/hub/photo', { method: 'PUT', credentials: 'same-origin', headers: { 'Content-Type': f.type }, body: f }).then(function(res) {
      return res.json().catch(function() { return {}; }).then(function(d) {
        if (!res.ok) { var e = new Error((d && d.error) || ('http ' + res.status)); e.status = res.status; throw e; }
        return d;
      });
    }).then(function(d) { photoDone(d, T('Foto guardada.', 'Photo saved.')); }, photoFailed);
  }
  function removePhoto() {
    if (S.pbusy) return;
    S.pbusy = true; render();
    api('DELETE', '/api/family/hub/photo').then(function(d) { photoDone(d, T('Foto quitada.', 'Photo removed.')); }, photoFailed);
  }

  // ---- members (admins) ----
  function findPerson(id) { return (S.people || []).filter(function(p) { return p.id === id; })[0] || null; }
  function openMember(id, guest) {
    var p = id ? findPerson(id) : null;
    S.mdel = null; S.mmsg = null;
    S.mf = p ? { id: p.id, name: p.name, nick: p.nick || '', email: p.email || '', account: !!p.signsIn, treeId: p.treeId || null, treeName: p.treeName || '', guest: !!p.guest, wasGuest: !!p.guest, host: p.host || '', q: '', results: null }
             : { id: null, name: '', nick: '', email: '', account: false, treeId: null, treeName: '', guest: !!guest, host: '', q: '', results: null };
    // what they may see: someone waiting chooses before anything (no default); a new member, everything
    S.mf.isAdmin = !!(p && p.isAdmin); S.mf.waiting = !!(p && p.waiting);
    S.mf.circles = p && Array.isArray(p.circles) ? p.circles.slice() : [];
    S.mf.scope = S.mf.waiting ? null : p && Array.isArray(p.circles) ? 'some' : 'all';
    S.mf.scope0 = S.mf.scope; S.mf.circles0 = S.mf.circles.join(',');
    render();
    var f = root.querySelector('#fam-mq'); if (f) f.focus();
  }
  var searchTimer = null, searchSeq = 0;
  function searchTree() {
    var F = S.mf;
    if (!F) return;
    var q = String(F.q || '').trim(), seq = ++searchSeq;
    F.searching = true; F.results = null; F.noTree = false;
    var box = root.querySelector('#fam-mres');
    if (!q) { F.searching = false; if (box) box.innerHTML = ''; return; }
    api('GET', '/api/family/tree-search?q=' + encodeURIComponent(q)).then(function(d) {
      if (seq !== searchSeq || S.mf !== F) return;
      F.searching = false; F.noTree = !d.tree; F.results = Array.isArray(d.results) ? d.results : [];
      var b = root.querySelector('#fam-mres'); if (b) b.innerHTML = memberResults();
    }, function() {
      if (seq !== searchSeq || S.mf !== F) return;
      F.searching = false; F.results = [];
      var b = root.querySelector('#fam-mres'); if (b) b.innerHTML = '<p class="fam-msg err">' + esc(T('No se pudo buscar. Inténtalo otra vez.', 'The search did not work. Try again.')) + '</p>';
    });
    if (box) box.innerHTML = memberResults();
  }
  function pickTree(tid, name) {
    var F = S.mf;
    if (!F) return;
    // the name follows the tree while it is empty or still the last tree name
    if (!String(F.name).trim() || F.name === F.treeName) F.name = String(name).slice(0, 40);
    F.treeId = tid; F.treeName = name; F.q = ''; F.results = null; F.err = null;
    render();
    var n = root.querySelector('#fam-mname'); if (n) n.focus();
  }
  function memberError(e) {
    if (e && e.status === 403) return T('Solo un administrador puede cambiar los miembros.', 'Only an admin can change the members.');
    if (e && e.status === 409) return /email/.test(e.message) ? T('Ese correo ya es de otro miembro, o ya entró: edita su fila.', 'That email is another member’s, or has already signed in: edit their row.') : T('Esa persona del árbol ya está en la lista.', 'That person in the tree is already on the list.');
    if (e && e.status === 400 && /nickname/.test(e.message)) return T('El apodo puede tener hasta 20 letras.', 'A nickname is at most 20 characters.');
    if (e && e.status === 400 && /email/.test(e.message)) return T('Ese correo no sirve. Revísalo.', 'That email does not look right. Check it.');
    if (e && e.status === 400 && /name/.test(e.message)) return T('Escribe un nombre o elige a alguien del árbol.', 'Type a name or pick someone from the tree.');
    if (e && e.status === 400 && /host/.test(e.message)) return T('Quien lo invitó ya no está en la lista. Elige a otra persona.', 'Whoever invited them is no longer on the list. Pick someone else.');
    if (e && e.status === 400 && /tree/.test(e.message)) return T('Esa persona ya no está en el árbol. Búscala otra vez.', 'That person is no longer in the tree. Search again.');
    if (e && (e.status === 400 || e.status === 409) && /circle/.test(e.message)) return T('Los círculos cambiaron mientras tanto. Recarga la página.', 'The circles changed meanwhile. Reload the page.');
    return T('No se pudo guardar. Inténtalo otra vez.', 'It could not be saved. Try again.');
  }
  function saveMember() {
    var F = S.mf;
    if (!F || S.msaving) return;
    var name = String(F.name || '').replace(/\s+/g, ' ').trim(), email = String(F.email || '').trim().toLowerCase();
    if (!name && !F.treeId) { F.err = T('Escribe un nombre o elige a alguien del árbol.', 'Type a name or pick someone from the tree.'); render(); return; }
    if (email && !F.account && !/^[^\s@]+@[^\s@]+$/.test(email)) { F.err = T('Ese correo no sirve. Revísalo.', 'That email does not look right. Check it.'); render(); return; }
    var body = { treeId: F.treeId || null };
    if (name) body.name = name;
    body.nick = String(F.nick || '').replace(/\s+/g, ' ').trim() || null;
    if (!F.account) body.email = email || null;
    // guest and host only when they matter: a guest, or a member switched between Familia and Invitado
    if (!!F.guest !== !!F.wasGuest) body.guest = !!F.guest;
    if (F.guest) body.host = F.host || null;
    if (F.waiting && !F.scope && S.circ && S.circ.ok) { F.err = T('Elige qué puede ver para dejarlo entrar.', 'Choose what they may see to let them in.'); render(); return; }
    if (F.scope && !F.isAdmin && (F.scope !== F.scope0 || F.circles.join(',') !== F.circles0 || F.waiting)) body.circles = F.scope === 'all' ? null : F.circles.slice();
    S.msaving = true; F.err = null; render();
    var req = F.id ? api('PUT', '/api/family/members/' + encodeURIComponent(F.id), body) : api('POST', '/api/family/members', body);
    req.then(function(d) {
      S.msaving = false;
      if (d && Array.isArray(d.people)) setPeople(d.people);
      S.mf = null; S.mmsg = { text: F.waiting && body.circles !== undefined ? T('Listo: ya puede entrar.', 'Done: they can come in now.') : F.guest ? T('Invitado guardado.', 'Guest saved.') : T('Miembro guardado.', 'Member saved.') };
      render();
      if (body.circles !== undefined) loadCircles();
    }, function(e) {
      S.msaving = false; F.err = memberError(e); render();
    });
  }
  function removeMember(id) {
    api('DELETE', '/api/family/members/' + encodeURIComponent(id)).then(function(d) {
      if (d && Array.isArray(d.people)) setPeople(d.people);
      S.mdel = null; S.mmsg = { text: T('Miembro quitado.', 'Member removed.') }; render();
    }, function(e) {
      S.mdel = null;
      S.mmsg = { err: 1, text: e && e.status === 409 ? T('Esa persona entra con su cuenta: se quita en Cloudflare Access.', 'That person signs in: remove them in Cloudflare Access.') : T('No se pudo quitar. Inténtalo otra vez.', 'It could not be removed. Try again.') };
      render();
    });
  }

  // ---- Círculos (admins) ----
  function loadCircles() {
    if (!S.me || !S.me.isAdmin) return;
    api('GET', '/api/family/circulos').then(function(d) {
      if (d && Array.isArray(d.circles)) { S.circ = { ok: d.ok !== false, circles: d.circles }; render(); }
    }, function() {});
  }
  function circleError(e) {
    if (e && e.status === 409 && /name/.test(e.message)) return T('Ya hay un círculo con ese nombre.', 'There is a circle with that name already.');
    if (e && e.status === 409 && /sees this circle/.test(e.message)) return T('Alguien ve este círculo: quítaselo primero en su fila de miembro.', 'Someone sees this circle: take it from them first, on their member row.');
    if (e && e.status === 400 && /name/.test(e.message)) return T('El nombre puede tener de 1 a 40 letras.', 'The name is 1 to 40 characters.');
    if (e && e.status === 409) return T('El archivo de los círculos no se puede leer: no se cambió nada.', 'The circles file does not read: nothing was changed.');
    return T('No se pudo guardar. Inténtalo otra vez.', 'It could not be saved. Try again.');
  }
  function changeCircle(method, url, body, done) {
    var X = S.cx;
    if (X.busy) return;
    X.busy = true; X.msg = null; render();
    api(method, url, body).then(function(d) {
      X.busy = false;
      if (d && Array.isArray(d.circles)) S.circ = { ok: d.ok !== false, circles: d.circles };
      if (done) done(d);
      render();
    }, function(e) { X.busy = false; X.msg = { err: 1, text: circleError(e) }; render(); });
  }
  function showReport(id) {
    var X = S.cx;
    if (X.report && X.report.id === id && !X.report.keep) { X.report = null; render(); return; }
    X.report = { id: id, loading: true }; render();
    api('GET', '/api/family/circulos/' + encodeURIComponent(id) + '/recuerdos').then(function(d) {
      if (!X.report || X.report.id !== id) return;
      X.report = { id: id, memories: d && Array.isArray(d.memories) ? d.memories : [] }; render();
    }, function() { if (X.report && X.report.id === id) { X.report = { id: id, err: 1 }; render(); } });
  }
  var circleTimer = null, circleSeq = 0;
  function searchCircle() {
    var X = S.cx, q = String(X.q || '').trim(), seq = ++circleSeq;
    X.results = null;
    if (!q) { var b0 = root.querySelector('#fam-cres'); if (b0) b0.innerHTML = ''; return; }
    api('GET', '/api/family/tree-search?q=' + encodeURIComponent(q)).then(function(d) {
      if (seq !== circleSeq) return;
      X.results = d && Array.isArray(d.results) ? d.results : [];
      var c = S.circ && S.circ.circles.filter(function(x) { return x.id === X.people; })[0];
      var b = root.querySelector('#fam-cres');
      if (b && c) { var tmp = document.createElement('div'); tmp.innerHTML = circlePeopleHtml(c); var r = tmp.querySelector('#fam-cres'); b.innerHTML = r ? r.innerHTML : ''; }
    }, function() { if (seq === circleSeq) { X.results = []; } });
  }
  function previewCircle(id) {
    api('POST', '/api/family/preview', { circle: id }).then(function() { location.href = '/'; }, function() { S.cx.msg = { err: 1, text: T('No se pudo abrir la vista previa.', 'The preview could not be opened.') }; render(); });
  }
  function circleAct(act, el) {
    var X = S.cx, id = el.getAttribute('data-id'), url = '/api/family/circulos/' + encodeURIComponent(id || '');
    if (act === 'cnew') {
      var name = String(X.newName || '').replace(/\s+/g, ' ').trim();
      if (!name) { X.msg = { err: 1, text: T('Escribe un nombre para el círculo.', 'Type a name for the circle.') }; render(); return; }
      changeCircle('POST', '/api/family/circulos', { name: name }, function(d) { X.newName = ''; X.people = d.id; X.q = ''; X.results = null; X.msg = { text: T('Círculo creado. Agrégale personas del árbol.', 'Circle made. Add people from the tree to it.') }; });
    }
    else if (act === 'cren') { X.rename = id; X.renameVal = circleName(id); X.del = null; render(); var f = root.querySelector('#fam-cren'); if (f) f.focus(); }
    else if (act === 'crencancel') { X.rename = null; render(); }
    else if (act === 'crensave') changeCircle('PUT', url, { name: String(X.renameVal || '').trim() }, function() { X.rename = null; X.msg = { text: T('Nombre cambiado.', 'Name changed.') }; });
    else if (act === 'cdel') { X.del = id; X.rename = null; render(); }
    else if (act === 'cdelno') { X.del = null; render(); }
    else if (act === 'cdelok') changeCircle('DELETE', url, null, function() { X.del = null; if (X.report && X.report.id === id) X.report = null; X.msg = { text: T('Círculo borrado.', 'Circle deleted.') }; });
    else if (act === 'cppl') { X.people = X.people === id ? null : id; X.q = ''; X.results = null; render(); var q = root.querySelector('#fam-cq'); if (q) q.focus(); }
    else if (act === 'cpdone') { X.people = null; render(); }
    else if (act === 'cpadd' && !el.disabled) changeCircle('PUT', url, { add: { people: [el.getAttribute('data-tid')] } }, function() { X.q = ''; X.results = null; if (X.report && X.report.id === id) showReport(id); });
    else if (act === 'cprm') changeCircle('PUT', url, { remove: { people: [el.getAttribute('data-tid')] } }, function() { if (X.report && X.report.id === id) showReport(id); });
    else if (act === 'cshow') showReport(id);
    else if (act === 'cex') {
      var mem = el.getAttribute('data-mem'), back = el.getAttribute('data-on') === '1';
      changeCircle('PUT', url, back ? { remove: { exclude: [mem] } } : { add: { exclude: [mem] } }, function() { X.report.keep = true; showReport(id); X.report.keep = false; });
    }
    else if (act === 'cprev') previewCircle(id);
  }

  // ---- the three choices ----
  function groupFromHash() { var g = String(location.hash || '').replace(/^#/, ''); return GROUPS.indexOf(g) >= 0 ? g : null; }
  /** Open a choice (closing the one open), or close it: #<choice> in the address, so Back closes it. */
  function toggleGroup(g) {
    if (GROUPS.indexOf(g) < 0) return;
    if (S.group === g) {
      // a step this page added: Back takes it away (popstate redraws)
      if (history.state && history.state.famGroup) { history.back(); return; }
      S.group = null;
      history.replaceState(history.state, '', location.pathname + location.search);
    } else {
      if (S.group && history.state && history.state.famGroup) history.replaceState({ famGroup: 1 }, '', '#' + g);
      else history.pushState({ famGroup: 1 }, '', '#' + g);
      S.group = g;
    }
    afterGroup(g);
  }
  /** Redraw after a choice opened or closed; focus: the choice whose button keeps the focus. */
  function afterGroup(focus) {
    if (S.group === 'personas') loadPersons();
    render();
    var b = focus && document.getElementById('fam-door-' + focus);
    if (b) b.focus({ preventScroll: true });
    // an opened choice low on the screen: brought up so its places show
    var d = S.group && document.getElementById('fam-door-' + S.group);
    if (d && d.scrollIntoView) {
      var r = d.getBoundingClientRect();
      if (r.top < 0 || r.top > window.innerHeight * 0.45) d.scrollIntoView({ block: 'start' });
    }
  }
  window.addEventListener('popstate', function() {
    var g = groupFromHash();
    if (g === S.group || !S.me) return;
    var was = S.group;
    S.group = g;
    afterGroup(g || was);
  });
  // the people of Recuerdos, for Personas: its list once, when Personas opens (not on every visit)
  function loadPersons() {
    if (!rcOn() || (S.rcp && !S.rcp.err)) return;
    S.rcp = { loading: true };
    api('GET', '/api/family/recuerdos').then(function(d) {
      var E = window.RecuerdosEngine, list = d && Array.isArray(d.memories) ? d.memories : [], persons = d && d.persons && typeof d.persons === 'object' ? d.persons : {};
      if (!E) { S.rcp = { err: 1 }; render(); return; }
      var on = [];
      try { on = E.apartStored(window.localStorage, S.me && S.me.id); } catch (e) { on = []; }
      var out = E.facets(E.apart(list, on), {}, persons).person.filter(function(p) { return E.PERSON_KEY.test(p.key); }).map(function(p) {
        var info = persons[p.key];
        return { key: p.key, name: String((info && info.name) || p.name || '?'), n: p.n, member: info && typeof info.member === 'string' ? info.member : null };
      });
      S.rcp = { list: out };
      render();
    }, function() { S.rcp = { err: 1 }; render(); });
  }

  root.addEventListener('click', function(ev) {
    var el = ev.target.closest ? ev.target.closest('[data-act]') : null;
    if (!el || !root.contains(el)) return;
    var act = el.getAttribute('data-act');
    if (act === 'lang') setLang(el.getAttribute('data-lang'));
    else if (act === 'reload') location.reload();
    else if (act === 'install') installNow();
    else if (act === 'group') toggleGroup(el.getAttribute('data-g'));
    else if (act === 'allpeople') { S.allPeople = true; render(); var f = root.querySelector('.fam-people-rc a'); if (f) f.focus({ preventScroll: true }); }
    else if (act === 'rcpretry') { S.rcp = null; loadPersons(); render(); }
    else if (act === 'installhide') {
      try { window.localStorage.setItem(INSTALL_KEY, 'hidden'); } catch (e) {}
      install.prompt = null; render();
    }
    else if (act === 'linkadd' && S.draft && S.draft.links.length < 8) { S.draft.links.push({ title: { es: '', en: '' }, about: { es: '', en: '' }, url: 'https://' }); S.msg = null; render(); }
    else if (act === 'linkdel' && S.draft) { S.draft.links.splice(parseInt(el.getAttribute('data-i'), 10), 1); S.msg = null; render(); }
    else if (act === 'save') saveSettings();
    else if (act === 'photoask') { S.pask = true; S.pmsg = null; render(); var k = root.querySelector('[data-act=photokeep]'); if (k) k.focus(); }
    else if (act === 'photokeep') { S.pask = false; render(); }
    else if (act === 'photodel') removePhoto();
    else if (act === 'madd') openMember(null, false);
    else if (act === 'gadd') openMember(null, true);
    else if (act === 'mkind' && S.mf) { S.mf.guest = el.getAttribute('data-guest') === '1'; if (!S.mf.guest) S.mf.host = ''; render(); }
    else if (act === 'medit') openMember(el.getAttribute('data-id'));
    else if (act === 'mcancel') { S.mf = null; render(); }
    else if (act === 'mpick' && !el.disabled) pickTree(el.getAttribute('data-tid'), el.getAttribute('data-name') || '');
    else if (act === 'mtreeclear' && S.mf) { S.mf.treeId = null; S.mf.treeName = ''; render(); }
    else if (act === 'msave') saveMember();
    else if (act === 'mdel') { S.mf = null; S.mmsg = null; S.mdel = el.getAttribute('data-id'); render(); }
    else if (act === 'mdelno') { S.mdel = null; render(); }
    else if (act === 'mdelok') removeMember(el.getAttribute('data-id'));
    else if (/^c(new|ren|rensave|rencancel|del|delok|delno|ppl|pdone|padd|prm|show|ex|prev)$/.test(act)) circleAct(act, el);
  });
  root.addEventListener('input', function(ev) {
    var t = ev.target, D = S.draft;
    if (t && t.id === 'fam-pcap' && D) { D.hub.caption = t.value; return; }
    if (t && t.id === 'fam-cnew') { S.cx.newName = t.value; return; }
    if (t && t.id === 'fam-cren') { S.cx.renameVal = t.value; return; }
    if (t && t.id === 'fam-cq') { S.cx.q = t.value; clearTimeout(circleTimer); circleTimer = setTimeout(searchCircle, 250); return; }
    if (t && S.mf && (t.id === 'fam-mq' || t.id === 'fam-mname' || t.id === 'fam-mmail' || t.id === 'fam-mnick')) {
      if (t.id === 'fam-mname') S.mf.name = t.value;
      else if (t.id === 'fam-mnick') S.mf.nick = t.value;
      else if (t.id === 'fam-mmail') S.mf.email = t.value;
      else { S.mf.q = t.value; clearTimeout(searchTimer); searchTimer = setTimeout(searchTree, 250); }
      return;
    }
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
    else if (t && t.getAttribute('data-focus') && S.draft && t.checked) {
      S.draft.hub.focus = t.getAttribute('data-focus');
      var th = root.querySelector('.fam-pthumb'); if (th) th.className = 'fam-pthumb f-' + S.draft.hub.focus;
    }
    else if (t && t.id === 'fam-pfile') uploadPhoto(t);
    else if (t && t.id === 'fam-mhost' && S.mf) S.mf.host = t.value;
    else if (t && t.getAttribute('data-scope') && S.mf && t.checked) { S.mf.scope = t.getAttribute('data-scope'); S.mf.err = null; render(); var r = root.querySelector('[data-scope="' + S.mf.scope + '"]'); if (r) r.focus(); }
    else if (t && t.getAttribute('data-mcircle') && S.mf) {
      var cid = t.getAttribute('data-mcircle'), i = S.mf.circles.indexOf(cid);
      if (t.checked && i < 0) S.mf.circles.push(cid); else if (!t.checked && i >= 0) S.mf.circles.splice(i, 1);
      render(); var cb = root.querySelector('[data-mcircle="' + cid + '"]'); if (cb) cb.focus();
    }
  });
  // a photo that does not load (gone from the server, say) leaves just the greeting
  root.addEventListener('error', function(ev) {
    var t = ev.target;
    if (t && t.tagName === 'IMG' && t.parentNode && t.parentNode.classList && t.parentNode.classList.contains('fam-photo')) {
      S.pbroken = t.getAttribute('src'); render();
    }
  }, true);
  root.addEventListener('toggle', function(ev) {
    if (ev.target && ev.target.id === 'fam-admin') S.adminOpen = ev.target.open;
  }, true);

  // ---------------------------------------------------------------
  // Start
  // ---------------------------------------------------------------
  if (typeof zsFamilySite !== 'function' || !zsFamilySite()) { elsewhere(); return; }
  var first = typeof zsFamilyMe === 'function' ? zsFamilyMe() : null;
  if (first) setMe(first);
  S.group = groupFromHash();
  render();

  api('GET', '/api/me').then(function(d) { setMe(d); render(); loadCircles(); }, function() { if (!S.me) { S.err = 1; render(); } });
  api('GET', '/api/family/config').then(function(c) {
    if (c && Array.isArray(c.apps) && Array.isArray(c.links)) { S.cfg = c; S.draft = null; if (S.group === 'personas') loadPersons(); render(); loadTenis(); loadNavidad(); loadCancionero(); loadAlbumes(); }
  }, function() { S.cfgErr = 1; render(); });
  api('GET', '/api/family/people').then(function(d) {
    if (d && Array.isArray(d.people)) { setPeople(d.people); render(); }
  }, function() {});
})();
