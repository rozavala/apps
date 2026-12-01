/* ================================================================
   HUB PLAN — hub-plan.js
   What each kid sees on the hub, and what to try today.

   - "Today's 3": three suggestions per kid per day, from the Smart
     Schedule, what the kid has not done lately (the activity log) and
     the subjects they have the fewest stars in. Picked once a day, so a
     suggestion that gets done shows a ✓ instead of changing.
   - Age 5 and under: about 8 large picture cards, the rest behind
     "More apps" (a parent can lock it).
   - Older: the full set, grouped by subject in sections that fold.
   - Age 2 and 3 (isToddler in auth.js): the Peques home instead, big
     picture buttons into the toddler corner (peques.html), and a parent
     PIN button to see the usual hub for this visit.
   - Parents Corner: which apps each kid sees, and the minimum age of
     each app. A parent can still open any app from there.

   One catalog below says where each app belongs. Every hub card is in
   it; a card that is not still shows, under "More".
   ================================================================ */

var HubPlan = (function() {
  'use strict';

  var GROUPS = [
    { id: 'math',    icon: '🧮', es: 'Matemáticas y lógica',   en: 'Math & Logic' },
    { id: 'science', icon: '🔬', es: 'Ciencia e ingeniería',   en: 'Science & Engineering' },
    { id: 'reading', icon: '📖', es: 'Lectura e idiomas',      en: 'Reading & Languages' },
    { id: 'world',   icon: '🌍', es: 'Mundo e historia',       en: 'World & History' },
    { id: 'faith',   icon: '⛪', es: 'Fe',                     en: 'Faith' },
    { id: 'arts',    icon: '🎨', es: 'Arte y música',          en: 'Arts & Music' },
    { id: 'money',   icon: '🪙', es: 'Dinero',                 en: 'Money' },
    { id: 'move',    icon: '💪', es: 'Movimiento',             en: 'Move' },
    { id: 'more',    icon: '✨', es: 'Más',                    en: 'More' }
  ];

  // id: the Smart Schedule / star id where the app has one.
  // minAge: a suggestion (a parent can change it); maxAge: only up to this
  // age, and only for a kid whose age is known (Peques); beginner: one of the
  // few for the youngest kids; names: what the app calls itself in the
  // activity log; list: false for the pages that are not activities.
  var APPS = [
    { id: 'math',       href: 'math-galaxy.html',        group: 'math',    minAge: 4,  beginner: true, names: ['math galaxy'] },
    { id: 'guess',      href: 'guess-quest.html',        group: 'math',    minAge: 4,  beginner: true, names: ['guess quest'] },
    { id: 'chess',      href: 'chess-quest.html',        group: 'math',    minAge: 5,  names: ['chess quest'] },
    { id: 'clock',      href: 'que-hora-es.html',        group: 'math',    minAge: 5,  names: ['que hora es', 'clock'] },
    { id: 'calculo',    href: 'calculo-rapido.html',     group: 'math',    minAge: 5,  names: ['calculo rapido'] },
    { id: 'euclid',     href: 'euclid-workshop.html',    group: 'math',    minAge: 8,  names: ['euclid'] },
    { id: 'lab',        href: 'lab-explorer.html',       group: 'science', minAge: 4,  beginner: true, names: ['lab explorer'] },
    { id: 'naturaleza', href: 'naturaleza.html',         group: 'science', minAge: 4,  beginner: true, names: ['naturaleza', 'explorador de naturaleza'] },
    { id: 'huerto',     href: 'huerto.html',             group: 'science', minAge: 4,  names: ['huerto'] },
    { id: 'sky',        href: 'sky-explorer.html',       group: 'science', minAge: 4,  names: ['sky explorer', 'explorador del cielo'] },
    { id: 'cocina',     href: 'cocina-lab.html',         group: 'science', minAge: 6,  names: ['cocina lab'] },
    { id: 'circuit',    href: 'circuit-lab.html',        group: 'science', minAge: 7,  names: ['circuit lab'] },
    { id: 'engineer',   href: 'little-engineer.html',    group: 'science', minAge: 7,  names: ['little engineer'] },
    { id: 'taller',     href: 'taller-maquinas.html',    group: 'science', minAge: 4,  names: ['taller de maquinas'] },
    { id: 'marinero',   href: 'marinero.html',           group: 'science', minAge: 7,  names: ['marinero'] },
    { id: 'secretos',   href: 'mensajes-secretos.html',  group: 'science', minAge: 7,  names: ['mensajes secretos'] },
    { id: 'code',       href: 'code-cadet.html',         group: 'science', minAge: 7,  names: ['code cadet'] },
    { id: 'codelab',    href: 'code-lab.html',           group: 'science', minAge: 9,  names: ['code lab'] },
    { id: 'logica',     href: 'logica.html',             group: 'science', minAge: 4,  names: ['logica'] },
    { id: 'seguro',     href: 'seguro.html',             group: 'science', minAge: 4,  names: ['seguro y listo'] },
    { id: 'memoriza',   href: 'memoriza.html',           group: 'reading', minAge: 4,  names: ['memoriza'] },
    { id: 'typing',     href: 'type-quest.html',         group: 'reading', minAge: 5,  names: ['type quest'] },
    { id: 'trivia',     href: 'trivia-familiar.html',    group: 'world',   minAge: 4,  names: ['trivia familiar', 'trivia'] },
    { id: 'story',      href: 'story-explorer.html',     group: 'reading', minAge: 4,  beginner: true, names: ['story explorer'] },
    { id: 'lector',     href: 'lector.html',             group: 'reading', minAge: 4,  beginner: true, names: ['lector'] },
    { id: 'vocab',      href: 'vocabulario-vivo.html',   group: 'reading', minAge: 7,  names: ['vocabulario vivo'] },
    { id: 'dictado',    href: 'dictado.html',            group: 'reading', minAge: 6,  names: ['dictado'] },
    { id: 'escritura',  href: 'escritura.html',          group: 'reading', minAge: 4,  names: ['escritura'] },
    { id: 'world',      href: 'world-explorer.html',     group: 'world',   minAge: 5,  names: ['world explorer'] },
    { id: 'arbol',      href: 'arbol-familiar.html',     group: 'world',   minAge: 4,  names: ['arbol familiar'] },
    { id: 'quest',      href: 'quest-adventure.html',    group: 'world',   minAge: 5,  names: ['quest adventure', 'summer quest'] },
    { id: 'linea',      href: 'linea-del-tiempo.html',   group: 'world',   minAge: 5,  names: ['linea del tiempo'] },
    { id: 'mapa',       href: 'misiones-mapa.html',      group: 'world',   minAge: 4,  names: ['misiones de mapa'] },
    { id: 'chile',      href: 'descubre-chile.html',     group: 'world',   minAge: 6,  names: ['descubre chile'] },
    { id: 'atlas',      href: 'world-atlas.html',        group: 'world',   minAge: 6,  names: ['world atlas'] },
    { id: 'civics',     href: 'civics-lab.html',         group: 'world',   minAge: 8,  names: ['civics lab'] },
    { id: 'faith',      href: 'fe-explorador.html',      group: 'faith',   minAge: 4,  names: ['fe explorador'] },
    { id: 'bible',      href: 'bible-explorer.html',     group: 'faith',   minAge: 7,  names: ['bible explorer'] },
    { id: 'examen',     href: 'examen.html',             group: 'faith',   minAge: 4,  names: ['examen y virtudes'] },
    { id: 'piano',      href: 'little-maestro.html',     group: 'arts',    minAge: 4,  beginner: true, names: ['little maestro'] },
    { id: 'art',        href: 'art-studio.html',         group: 'arts',    minAge: 4,  beginner: true, names: ['art studio'] },
    // Guitar Jam is part of Oído y Ritmo since Dec 2026 (no hub card; its
    // page is opened from there), so playing it counts as Oído y Ritmo.
    { id: 'oido',       href: 'oido-ritmo.html',         group: 'arts',    minAge: 4,  names: ['oido y ritmo', 'guitar jam'] },
    // Money Master and Invest Quest live under Banco Familia > Learn · Aprende.
    { id: 'bank',       href: 'banco.html',              group: 'money',   minAge: 5,  names: ['banco familia', 'money master', 'invest quest'], list: false },
    { id: 'negocio',    href: 'mi-negocio.html',         group: 'money',   minAge: 8,  names: ['mi negocio'] },
    { id: 'move',       href: 'move-quest.html',         group: 'move',    minAge: 4,  beginner: true, names: ['move quest'] },
    { id: 'sports',     href: 'sports-arena.html',       group: 'move',    minAge: 5,  names: ['sports arena'] },
    { id: 'worldcup',   href: 'world-cup.html',          group: 'move',    minAge: 6,  names: ['world cup'] },
    { id: 'review',     href: 'repaso.html',             group: 'reading', minAge: 5,  names: ['repaso'] },
    { id: 'trophy',     href: 'trophy-room.html',        group: 'more',    minAge: 4,  names: [], list: false },
    // Peques: the toddler corner, for 2- and 3-year-olds only (they see it
    // as their home; nobody older gets its card or a suggestion for it).
    { id: 'peques',     href: 'peques.html',             group: 'more',    minAge: 0,  maxAge: 3, names: ['peques'] },
    { id: 'bmcheck',    href: 'book-movie-check.html',   group: 'more',    minAge: 8,  names: ['book & movie check'], list: false },
    { id: 'patron',     href: 'patron-lancha.html',      group: 'more',    minAge: 11, names: [], list: false }
  ];

  // Apps without a hub card of their own any more, folded into another
  // app: their pages, saved data, stars and badges stay. Listed so the
  // Parent Dashboard and the subject balance still count their stars.
  var FOLDED = [
    { id: 'money',  href: 'money-master.html', into: 'bank', group: 'money', name: 'Money Master', icon: '🪙' },
    { id: 'invest', href: 'invest-quest.html', into: 'bank', group: 'money', name: 'Invest Quest', icon: '📈' },
    { id: 'guitar', href: 'guitar-jam.html',   into: 'oido', group: 'arts',  name: 'Guitar Jam',   icon: '🎸' }
  ];

  var MINAGE_KEY = 'zs_hub_minage';
  var DAY = 86400000;

  // Seasonal apps: on the hub (and in Today's 3) only around their event,
  // from LEAD days before it starts to TAIL days after it ends. The page
  // itself always works by direct link, and its stars and badges still
  // count. A parent can show them all year (Parents Corner).
  // Add the next tournament here when its dates are announced.
  var SEASONS = {
    worldcup: [                                   // the men's FIFA World Cup
      { from: '2026-06-11', to: '2026-07-19' },   // Canada, Mexico, United States
      { from: '2030-06-13', to: '2030-07-21' }    // Morocco, Portugal, Spain
      // 2034 (Saudi Arabia): add { from, to } once the dates are set.
    ]
  };
  var SEASON_LEAD = 42, SEASON_TAIL = 14;
  var SEASONAL_KEY = 'zs_hub_seasonal';           // { always: true } shows them all year

  function _byId(id) {
    for (var i = 0; i < APPS.length; i++) if (APPS[i].id === id) return APPS[i];
    return null;
  }
  function _byHref(href) {
    for (var i = 0; i < APPS.length; i++) if (APPS[i].href === href) return APPS[i];
    return null;
  }
  function _group(id) {
    for (var i = 0; i < GROUPS.length; i++) if (GROUPS[i].id === id) return GROUPS[i];
    return GROUPS[GROUPS.length - 1];
  }
  function _tr(es, en) { return typeof zsT === 'function' ? zsT(es, en) : en; }
  function _esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

  // ── Settings ──
  function _minAges() {
    try { return JSON.parse(localStorage.getItem(MINAGE_KEY)) || {}; } catch (e) { return {}; }
  }
  function minAge(id) {
    var o = _minAges();
    var n = Number(o[id]);
    if (o[id] !== undefined && isFinite(n)) return n;
    var app = _byId(id);
    return app ? app.minAge : 0;
  }
  function setMinAge(id, age) {
    var o = _minAges();
    var n = Math.max(0, Math.min(18, Math.round(Number(age))));
    if (!isFinite(n)) return;
    if (_byId(id) && _byId(id).minAge === n) delete o[id]; else o[id] = n;
    try {
      localStorage.setItem(MINAGE_KEY, JSON.stringify(o));
      if (typeof CloudSync !== 'undefined' && CloudSync.online) CloudSync.push(MINAGE_KEY);
    } catch (e) {}
  }

  function _ymd(str) { var m = String(str).split('-'); return new Date(+m[0], +m[1] - 1, +m[2]); }
  function isSeasonal(id) { return !!SEASONS[id]; }
  // Is a seasonal app's window open on this day? (Non-seasonal apps: always.)
  function inSeason(id, now) {
    var list = SEASONS[id];
    if (!list) return true;
    var t = new Date(now || new Date()); t.setHours(12, 0, 0, 0);
    return list.some(function(s) {
      var a = _ymd(s.from), b = _ymd(s.to);
      a.setDate(a.getDate() - SEASON_LEAD); a.setHours(0, 0, 0, 0);
      b.setDate(b.getDate() + SEASON_TAIL); b.setHours(23, 59, 59, 999);
      return t >= a && t <= b;
    });
  }
  // The next (or current) event of a seasonal app, for Parents Corner.
  function nextSeason(id, now) {
    var t = new Date(now || new Date()); t.setHours(0, 0, 0, 0);
    return (SEASONS[id] || []).filter(function(s) { return _ymd(s.to) >= t; })[0] || null;
  }
  function seasonalAlways() {
    try { var o = JSON.parse(localStorage.getItem(SEASONAL_KEY)); return !!(o && o.always); } catch (e) { return false; }
  }
  function setSeasonalAlways(on) {
    try {
      localStorage.setItem(SEASONAL_KEY, JSON.stringify({ always: !!on, _syncedAt: Date.now() }));
      if (typeof CloudSync !== 'undefined' && CloudSync.online) CloudSync.push(SEASONAL_KEY);
    } catch (e) {}
  }
  // Out of season and not shown all year: off the hub for everyone.
  function seasonHidden(id, now) {
    return isSeasonal(id) && !seasonalAlways() && !inSeason(id, now);
  }

  function _profile(user) {
    if (!user) return null;
    var list = typeof getProfiles === 'function' ? getProfiles() : [];
    for (var i = 0; i < list.length; i++) if (list[i] && list[i].name === user.name) return list[i];
    return user;
  }
  function hiddenIds(user) {
    var p = _profile(user);
    return p && Array.isArray(p.hubHidden) ? p.hubHidden : [];
  }
  function moreLocked(user) {
    var p = _profile(user);
    return !!(p && p.hubMoreLocked);
  }
  function isLittle(user) {
    return !!user && typeof getAgeTier === 'function' && getAgeTier(user.age) === 'beginner' && !!user.age;
  }
  // 2 or 3: the Peques home, unless a parent opened the usual hub (with the
  // PIN) for this visit.
  var FULL_KEY = 'zs_hub_full_';
  function _ukey(user) { return String(user.name).toLowerCase().replace(/\s+/g, '_'); }
  function isToddlerUser(user) {
    return !!user && typeof isToddler === 'function' && isToddler(user.age);
  }
  function _asAge(user, age) {
    var o = {};
    for (var k in user) o[k] = user[k];
    o.age = age;
    return o;
  }
  function fullHub(user) {
    try { return sessionStorage.getItem(FULL_KEY + _ukey(user)) === '1'; } catch (e) { return false; }
  }
  function setFullHub(user, on) {
    try { if (on) sessionStorage.setItem(FULL_KEY + _ukey(user), '1'); else sessionStorage.removeItem(FULL_KEY + _ukey(user)); } catch (e) {}
  }

  // Can this kid see this app at all? (Not the Smart Schedule; that is on top.)
  function allowed(user, app, now) {
    if (seasonHidden(app.id, now)) return false;
    if (hiddenIds(user).indexOf(app.id) >= 0) return false;
    var age = Number(user && user.age);
    if (age && age < minAge(app.id)) return false;
    if (app.maxAge && (!age || age > app.maxAge)) return false;
    return true;
  }

  // ── Today's 3 ──
  function _dateKey(d) {
    var m = d.getMonth() + 1, day = d.getDate();
    return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day;
  }
  function _hash(str) {
    var h = 0;
    for (var i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0;
    return Math.abs(h);
  }
  function _norm(s) {
    return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[¿?¡!']/g, '').trim();
  }
  function _appForLogName(name) {
    var n = _norm(name);
    for (var i = 0; i < APPS.length; i++) {
      for (var j = 0; j < APPS[i].names.length; j++) {
        if (n === APPS[i].names[j] || n.indexOf(APPS[i].names[j]) === 0) return APPS[i];
      }
    }
    return null;
  }

  // When each app was last done, and which were done today, from the log.
  function _activity(userName, now) {
    var last = {}, today = {};
    var log = typeof ActivityLog !== 'undefined' ? ActivityLog.getForUser(userName) : [];
    var todayKey = _dateKey(now);
    log.forEach(function(e) {
      if (!e || !e.ts) return;
      var app = _appForLogName(e.app);
      if (!app) return;
      if (!last[app.id] || e.ts > last[app.id]) last[app.id] = e.ts;
      if (_dateKey(new Date(e.ts)) === todayKey) today[app.id] = true;
    });
    return { last: last, today: today };
  }

  // 0 to 2: a bonus for the subjects the kid has the fewest stars in.
  function _weakness(stats) {
    var by = {};
    APPS.concat(FOLDED).forEach(function(app) {
      if (app.group === 'more') return;
      var stars = 0;
      try {
        var data = stats && stats.appStats ? stats.appStats[app.id] : null;
        stars = data && typeof getAppStars === 'function' ? getAppStars(app.id, data) : 0;
      } catch (e) {}
      by[app.group] = by[app.group] || { sum: 0, n: 0 };
      by[app.group].sum += stars; by[app.group].n++;
    });
    var groups = Object.keys(by).sort(function(a, b) { return by[a].sum / by[a].n - by[b].sum / by[b].n; });
    var out = {};
    groups.forEach(function(g, i) { out[g] = groups.length > 1 ? 2 * (1 - i / (groups.length - 1)) : 0; });
    return out;
  }

  // Huerto: is this kid caring for any plant? (With none, a daily schedule
  // slot is no reason to suggest it.)
  function huertoHas(userName) {
    try {
      var d = JSON.parse(localStorage.getItem('zs_huerto_' + String(userName).toLowerCase().replace(/\s+/g, '_')));
      return ((d && d.plants) || []).some(function(pl) { return pl && !pl.done; });
    } catch (e) { return false; }
  }

  // Huerto: does one of this kid's plants need its water check today?
  // (Its last watering, or the planting day, is at least `ev` days ago.)
  function huertoDue(userName, now) {
    try {
      var d = JSON.parse(localStorage.getItem('zs_huerto_' + String(userName).toLowerCase().replace(/\s+/g, '_')));
      var t = new Date(now || new Date()); t.setHours(12, 0, 0, 0);
      return ((d && d.plants) || []).some(function(pl) {
        if (!pl || pl.done) return false;
        var last = (pl.water || []).concat([pl.planted]).filter(function(x) { return /^\d{4}-\d{2}-\d{2}$/.test(x); }).sort().pop();
        if (!last) return false;
        var m = last.split('-'), when = new Date(+m[0], +m[1] - 1, +m[2], 12);
        return Math.round((t - when) / DAY) >= Math.max(1, pl.ev || 2);
      });
    } catch (e) { return false; }
  }

  // Memoriza: is a text this kid learned by heart due for review today?
  // (zs_memoriza_<kid>.it[id] = { box, due: local day number }.)
  function memorizaDue(userName, now) {
    try {
      var d = JSON.parse(localStorage.getItem('zs_memoriza_' + String(userName).toLowerCase().replace(/\s+/g, '_')));
      var t = now || new Date(), day = Math.round(Date.UTC(t.getFullYear(), t.getMonth(), t.getDate()) / DAY);
      var it = (d && d.it && typeof d.it === 'object') ? d.it : {};
      return Object.keys(it).some(function(k) { var r = it[k]; return r && (r.box | 0) > 0 && typeof r.due === 'number' && r.due <= day; });
    } catch (e) { return false; }
  }

  // ── Moving ──
  // When did this kid last move: a Move Quest workout, break or challenge,
  // or anything logged in Sports Arena (from the activity log).
  function lastMoved(userName, act) {
    act = act || _activity(userName, new Date());
    return Math.max(act.last.move || 0, act.last.sports || 0);
  }
  // Today's 3: a kid who has not moved for 3 days gets Move Quest nudged
  // up a little (on top of its scheduled days).
  function moveStale(userName, now, act) {
    var t = lastMoved(userName, act);
    return !t || (now.getTime() - t) >= 3 * DAY;
  }

  // The move-break nudge on the hub: after a long screen session (25+
  // minutes on the screen-time timer today) with no movement in the last
  // hour. "Later" puts it away for 30 minutes (on this device).
  var NUDGE_MINUTES = 25, NUDGE_QUIET = 60 * 60000, NUDGE_SNOOZE = 30 * 60000;
  function _nudgeKey(user) { return 'zs_movenudge_' + user.name.toLowerCase().replace(/\s+/g, '_'); }
  function moveNudge(user, opts) {
    opts = opts || {};
    if (!user) return false;
    var now = opts.now || new Date();
    var move = _byId('move');
    if (!move || !allowed(user, move, now)) return false;
    var used = opts.minutesUsed;
    if (used == null) {
      try { var td = typeof TimerManager !== 'undefined' && TimerManager.getDataForKid ? TimerManager.getDataForKid(user.name) : null; used = td ? td.minutesUsed || 0 : 0; }
      catch (e) { used = 0; }
    }
    if (used < NUDGE_MINUTES) return false;
    if (now.getTime() - lastMoved(user.name, opts.activity) < NUDGE_QUIET) return false;
    try { if (Number(localStorage.getItem(_nudgeKey(user))) > now.getTime()) return false; } catch (e) {}
    return true;
  }
  function snoozeMoveNudge(user) {
    try { localStorage.setItem(_nudgeKey(user), String(Date.now() + NUDGE_SNOOZE)); } catch (e) {}
  }

  function _renderMoveNudge(user, grid, little) {
    var old = document.getElementById('hub-move-nudge');
    if (old) old.remove();
    if (!moveNudge(user)) return;
    var box = document.createElement('div');
    box.id = 'hub-move-nudge';
    box.className = 'hub-move-nudge' + (little ? ' hub-move-nudge-little' : '');
    var msg = _tr('Llevas un rato con pantallas. ¿Una pausa activa de 2 minutos?', 'You have been on screens for a while. Time for a 2-minute move break?');
    box.innerHTML =
      '<svg class="hub-move-fig" viewBox="0 0 100 124" aria-hidden="true">' +
        '<line x1="2" y1="115" x2="98" y2="115" stroke="#fdba74" stroke-width="3" stroke-dasharray="5 5" stroke-linecap="round"/>' +
        '<g fill="none" stroke="#c2410c" stroke-width="6" stroke-linecap="round" stroke-linejoin="round">' +
          '<polyline points="50,32 50,64"/><polyline points="50,18 50,32"/>' +
          '<polyline points="50,32 32,20 24,8"/><polyline points="50,32 68,20 76,8"/>' +
          '<polyline points="50,64 38,86 26,112 18,114"/><polyline points="50,64 62,86 74,112 82,114"/></g>' +
        '<circle cx="50" cy="18" r="8" fill="#c2410c"/></svg>' +
      '<p class="hub-move-msg" data-speak="' + _esc(msg) + '">' + _esc(msg) + '</p>' +
      '<div class="hub-move-btns"><a class="hub-move-go" href="move-quest.html?break=1">⚡ ' + _esc(_tr('¡A moverse!', 'Let\'s move')) + '</a>' +
        '<button type="button" class="hub-move-later">' + _esc(_tr('Después', 'Later')) + '</button></div>';
    grid.parentNode.insertBefore(box, document.getElementById('hub-today') || grid);
    box.querySelector('.hub-move-later').addEventListener('click', function() { snoozeMoveNudge(user); box.remove(); });
  }

  // Three app ids for today. `eligible` are the ids the kid can see today.
  function pickToday(user, eligible, opts) {
    opts = opts || {};
    var now = opts.now || new Date();
    var act = opts.activity || _activity(user.name, now);
    var weak = _weakness(opts.stats || (typeof getPlayerStats === 'function' ? getPlayerStats(user.name) : null));
    var scheduled = {};
    (opts.scheduled || (typeof AppSchedule !== 'undefined' ? AppSchedule.getTodayApps() : [])).forEach(function(id) { scheduled[id] = true; });
    var dateKey = _dateKey(now);

    // Repaso is only a suggestion when there is something to review.
    var reviewDue = opts.reviewDue != null ? opts.reviewDue
      : (typeof Review !== 'undefined' && Review.dueCount ? Review.dueCount(user.name) : 0);
    var cands = eligible.map(_byId).filter(function(a) {
      return a && a.list !== false && !act.today[a.id] && (a.id !== 'review' || reviewDue > 0);
    });
    var score = {};
    cands.forEach(function(a) {
      var days = act.last[a.id] ? Math.min(14, (now.getTime() - act.last[a.id]) / DAY) : 14;
      score[a.id] = (scheduled[a.id] ? 3 : 0) + (days / 14) * 3 + (weak[a.group] || 0) +
        (_hash(dateKey + '|' + user.name + '|' + a.id) % 100) / 100;
      if (a.id === 'review') score[a.id] += 5;   // what slipped by comes first
      if (a.id === 'huerto') {
        if (!(opts.huertoHas != null ? opts.huertoHas : huertoHas(user.name))) score[a.id] -= scheduled[a.id] ? 3 : 0;   // no plants: no schedule bonus
        else if (opts.huertoDue != null ? opts.huertoDue : huertoDue(user.name, now)) score[a.id] += 4;                 // a plant is thirsty
      }
      if (a.id === 'memoriza' && (opts.memorizaDue != null ? opts.memorizaDue : memorizaDue(user.name, now))) score[a.id] += 3;   // a text to say again
      if (a.id === 'move' && (opts.moveStale != null ? opts.moveStale : moveStale(user.name, now, act))) score[a.id] += 2;           // no moving for 3 days
    });
    cands.sort(function(a, b) { return score[b.id] - score[a.id]; });

    // Three, no more than two from one subject.
    var picks = [], perGroup = {};
    cands.forEach(function(a) {
      if (picks.length >= 3 || (perGroup[a.group] || 0) >= 2) return;
      picks.push(a.id); perGroup[a.group] = (perGroup[a.group] || 0) + 1;
    });
    cands.forEach(function(a) { if (picks.length < 3 && picks.indexOf(a.id) < 0) picks.push(a.id); });
    return picks;
  }

  // The 3 for today, kept for the day (so a ✓ can appear on it).
  function todays3(user, eligible, opts) {
    opts = opts || {};
    var now = opts.now || new Date();
    var key = 'zs_today3_' + user.name.toLowerCase().replace(/\s+/g, '_');
    var dateKey = _dateKey(now);
    try {
      var saved = JSON.parse(localStorage.getItem(key));
      if (saved && saved.date === dateKey && Array.isArray(saved.ids) && saved.ids.length &&
          saved.ids.every(function(id) { return eligible.indexOf(id) >= 0; })) return saved.ids;
    } catch (e) {}
    var ids = pickToday(user, eligible, opts);
    try { localStorage.setItem(key, JSON.stringify({ date: dateKey, ids: ids })); } catch (e) {}
    return ids;
  }

  // ── The hub ──
  var _cards = null;       // every card, found once, so moving them is safe
  var _holder = null;

  function _findCards() {
    if (_cards) return _cards;
    _cards = Array.prototype.slice.call(document.querySelectorAll('#app-grid a.app-card'));
    return _cards;
  }
  // The name on the app's hub card, for lists in Parents Corner.
  function nameOf(app) {
    var el = document.querySelector('a.app-card[href="' + app.href + '"] .card-title');
    return el ? el.textContent.trim() : app.id;
  }
  function _title(card) { var t = card.querySelector('.card-title'); return t ? t.textContent.trim() : ''; }
  function _icon(card) { var i = card.querySelector('.card-icon'); return i ? i.innerHTML : ''; }
  function _shown(card) { return card.style.display !== 'none'; }

  function _groupOpen(user, gid) {
    try { var o = JSON.parse(localStorage.getItem('zs_hub_fold_' + user.name.toLowerCase().replace(/\s+/g, '_'))) || {}; return o[gid] !== false; }
    catch (e) { return true; }
  }
  function _setGroupOpen(user, gid, open) {
    var k = 'zs_hub_fold_' + user.name.toLowerCase().replace(/\s+/g, '_');
    var o = {};
    try { o = JSON.parse(localStorage.getItem(k)) || {}; } catch (e) {}
    o[gid] = open;
    try { localStorage.setItem(k, JSON.stringify(o)); } catch (e) {}
  }

  function render(user) {
    var grid = document.getElementById('app-grid');
    if (!grid || !user) return;
    var cards = _findCards();
    if (!_holder) {
      _holder = document.createElement('div');
      _holder.id = 'hub-hidden';
      _holder.hidden = true;
      grid.parentNode.insertBefore(_holder, grid);
    }
    var old = document.getElementById('hub-today');
    if (old) old.remove();
    var oldMore = document.getElementById('hub-more-wrap');
    if (oldMore) oldMore.remove();

    // A parent opened the usual hub for a 2- or 3-year-old: show what the
    // youngest kids (4) see, since almost every app starts at 4.
    var realUser = user;
    if (isToddlerUser(user) && fullHub(user)) user = _asAge(user, 4);

    // Which cards this kid sees today: the Smart Schedule has already hidden
    // some by setting display; the plan hides more.
    var mine = [];
    cards.forEach(function(card) {
      var app = _byHref(card.getAttribute('href'));
      if (!app) app = { id: card.getAttribute('href'), href: card.getAttribute('href'), group: 'more', minAge: 0, names: [] };
      card.__app = app;
      var ok = allowed(user, app);
      // Faith keeps its own per-kid switch.
      if ((app.id === 'faith' || app.id === 'examen') && user.faithVisible === false) ok = false;
      if (ok && _shown(card)) mine.push(card);
      else _holder.appendChild(card);
    });

    var hubScreen = document.getElementById('hub-screen');
    var oldPq = document.getElementById('hub-peques');
    if (oldPq) oldPq.remove();
    var oldBack = document.getElementById('hub-peques-back');
    if (oldBack) oldBack.remove();
    if (hubScreen) hubScreen.classList.remove('hub-peques-mode');

    if (isToddlerUser(realUser)) {
      if (!fullHub(realUser)) { _renderPeques(realUser, grid, mine); return; }
      // A parent opened the usual hub: a way back to Peques.
      var back = document.createElement('button');
      back.type = 'button';
      back.id = 'hub-peques-back';
      back.className = 'hub-peques-back';
      back.textContent = '🧸 ' + _tr('Volver a Peques', 'Back to Peques');
      back.onclick = function() { setFullHub(realUser, false); render(realUser); };
      grid.parentNode.insertBefore(back, grid);
    }

    var little = isLittle(user);
    grid.className = 'app-grid' + (little ? ' hub-little' : ' hub-grouped');
    grid.innerHTML = '';

    var eligible = mine.map(function(c) { return c.__app.id; });
    _renderToday(user, grid, mine, eligible, little);
    try { _renderMoveNudge(user, grid, little); } catch (e) {}

    if (little) {
      var main = mine.filter(function(c) { return c.__app.beginner; });
      var rest = mine.filter(function(c) { return !c.__app.beginner; });
      main.forEach(function(c) { _labelForLittle(c); grid.appendChild(c); });
      if (rest.length) {
        var wrap = document.createElement('div');
        wrap.id = 'hub-more-wrap';
        wrap.innerHTML = '<button type="button" class="hub-more-btn" id="hub-more-btn" aria-expanded="false">' +
          (moreLocked(user) ? '🔒 ' : '') + _esc(_tr('Más apps', 'More apps')) + ' ▾</button>' +
          '<div class="app-grid hub-more" id="hub-more" hidden></div>';
        grid.parentNode.insertBefore(wrap, grid.nextSibling);
        var more = wrap.querySelector('#hub-more');
        rest.forEach(function(c) { more.appendChild(c); });
        wrap.querySelector('#hub-more-btn').onclick = function() {
          var open = function() {
            var b = document.getElementById('hub-more-btn');
            var hidden = more.hidden;
            more.hidden = !hidden;
            b.setAttribute('aria-expanded', hidden ? 'true' : 'false');
          };
          if (moreLocked(user) && more.hidden && typeof requestPinThen === 'function') requestPinThen(open);
          else open();
        };
      }
    } else {
      GROUPS.forEach(function(g) {
        var inGroup = mine.filter(function(c) { return c.__app.group === g.id; });
        if (!inGroup.length) return;
        var d = document.createElement('details');
        d.className = 'hub-group';
        d.setAttribute('data-group', g.id);
        if (_groupOpen(user, g.id)) d.open = true;
        d.innerHTML = '<summary><span class="hub-group-icon">' + g.icon + '</span> ' +
          '<span class="hub-group-name">' + _esc(_tr(g.es, g.en)) + '</span> ' +
          '<span class="hub-group-count">' + inGroup.length + '</span></summary><div class="app-grid hub-group-grid"></div>';
        d.addEventListener('toggle', function() { _setGroupOpen(user, g.id, d.open); });
        var inner = d.querySelector('.hub-group-grid');
        inGroup.forEach(function(c) { inner.appendChild(c); });
        grid.appendChild(d);
      });
    }
    if (typeof ZsLang !== 'undefined') ZsLang.apply();
    if (typeof ZsSpeak !== 'undefined') ZsSpeak.scan();
  }

  // ── The Peques home (2 and 3) ──
  // Big picture buttons straight into the toddler corner's activities.
  // Nothing to read: each one is a picture, and the page says its name.
  function _renderPeques(user, grid, mine) {
    mine.forEach(function(c) { _holder.appendChild(c); });
    grid.className = 'app-grid hub-peques-grid';
    grid.innerHTML = '';
    var hubScreen = document.getElementById('hub-screen');
    if (hubScreen) hubScreen.classList.add('hub-peques-mode');
    var D = typeof PequesData !== 'undefined' ? PequesData : null;
    var Art = typeof PequesArt !== 'undefined' ? PequesArt : null;
    var sec = document.createElement('section');
    sec.id = 'hub-peques';
    sec.className = 'hub-peques';
    sec.setAttribute('aria-label', 'Peques');
    var html = '<a class="hub-peques-hero" id="hub-peques-hero" href="peques.html">' +
      (Art ? '<span class="hub-peques-hero-pic">' + Art.animal('chick', 96, { label: null }) + '</span>' : '') +
      '<span class="hub-peques-hero-t">Peques</span></a><div class="hub-peques-acts">';
    if (D) D.ACTIVITIES.forEach(function(a) {
      html += '<a class="hub-peques-act" href="peques.html?a=' + _esc(a.id) + '" data-act="' + _esc(a.id) + '" style="--pq-c:' + _esc(a.color) + '" aria-label="' + _esc(_tr(a.t[0], a.t[1])) + '">' +
        (Art ? Art.activity(a.id, 96) : '') + '<span class="hub-peques-act-t">' + _esc(_tr(a.t[0], a.t[1])) + '</span></a>';
    });
    html += '</div><button type="button" class="hub-peques-parent" id="hub-peques-parent">🔒 ' + _esc(_tr('Papás: todas las apps', 'Parents: all apps')) + '</button>';
    sec.innerHTML = html;
    grid.appendChild(sec);
    sec.querySelector('#hub-peques-parent').onclick = function() {
      var go = function() { setFullHub(user, true); render(user); };
      if (typeof requestPinThen === 'function') requestPinThen(go); else go();
    };
  }

  // For the youngest: a picture, the name, a 🔊, and tap once to hear it.
  function _labelForLittle(card) {
    var title = card.querySelector('.card-title');
    if (title) title.setAttribute('data-speak', _title(card));
    card.setAttribute('data-zs-choice', '1');
    card.setAttribute('data-say-text', _title(card));
  }

  // A sibling challenge waiting for this kid (or solved today) takes one
  // of the 3 places: the last app not done yet gives way.
  function _challengeToday(user) {
    try { return typeof Challenges !== 'undefined' && Challenges.todayItem ? Challenges.todayItem(user) : null; }
    catch (e) { return null; }
  }

  function _renderToday(user, grid, mine, eligible, little) {
    var ids = todays3(user, eligible);
    var ch = _challengeToday(user);
    if (!ids.length && !ch) return;
    var done = _activity(user.name, new Date()).today;
    var byId = {};
    mine.forEach(function(c) { byId[c.__app.id] = c; });
    if (ch && ids.length >= 3) {
      var drop = ids.length - 1;
      for (var i = ids.length - 1; i >= 0; i--) if (!done[ids[i]]) { drop = i; break; }
      ids = ids.slice(0, drop).concat(ids.slice(drop + 1));
    }
    var allDone = ids.every(function(id) { return done[id]; }) && (!ch || ch.done);
    var sec = document.createElement('section');
    sec.id = 'hub-today';
    sec.className = 'hub-today' + (little ? ' hub-today-little' : '');
    sec.innerHTML =
      '<h2 class="hub-today-title">⭐ ' + _esc(_tr('Los 3 de hoy', 'Today\'s 3')) + '</h2>' +
      '<div class="hub-today-row">' + (ch ?
        '<button type="button" class="hub-today-card hub-today-challenge' + (ch.done ? ' is-done' : '') + '" data-ch="' + _esc(ch.id) + '"' +
          (ch.done ? ' disabled' : '') + (little ? ' data-zs-choice="1" data-say-text="' + _esc(ch.label) + '"' : '') + '>' +
          '<span class="hub-today-icon" aria-hidden="true">' + _esc(ch.icon) + '</span>' +
          '<span class="hub-today-name">' + _esc(ch.label) + '</span>' +
          (ch.done ? '<span class="hub-today-check" aria-label="' + _esc(_tr('Hecho', 'Done')) + '">✓</span>' : '') +
        '</button>' : '') + ids.map(function(id) {
        var c = byId[id];
        if (!c) return '';
        return '<a class="hub-today-card' + (done[id] ? ' is-done' : '') + '" href="' + _esc(c.getAttribute('href')) + '" data-app="' + _esc(id) + '"' +
          (little ? ' data-zs-choice="1" data-say-text="' + _esc(_title(c)) + '"' : '') + '>' +
          '<span class="hub-today-icon">' + _icon(c) + '</span>' +
          '<span class="hub-today-name">' + _esc(_title(c)) + '</span>' +
          (done[id] ? '<span class="hub-today-check" aria-label="' + _esc(_tr('Hecho', 'Done')) + '">✓</span>' : '') +
          '</a>';
      }).join('') + '</div>' +
      (allDone ? '<p class="hub-today-done">🎉 ' + _esc(_tr('¡Los 3 de hoy están listos!', 'All 3 done today!')) + '</p>' : '');
    grid.parentNode.insertBefore(sec, grid);
    var chBtn = sec.querySelector('.hub-today-challenge');
    if (chBtn && !ch.done) chBtn.addEventListener('click', function() { Challenges.openSolve(ch.id, user); });
  }

  return {
    GROUPS: GROUPS, APPS: APPS, FOLDED: FOLDED,
    moveNudge: moveNudge, moveStale: moveStale, snoozeMoveNudge: snoozeMoveNudge, huertoDue: huertoDue, huertoHas: huertoHas, memorizaDue: memorizaDue,
    SEASONS: SEASONS, isSeasonal: isSeasonal, inSeason: inSeason, nextSeason: nextSeason,
    seasonalAlways: seasonalAlways, setSeasonalAlways: setSeasonalAlways, seasonHidden: seasonHidden,
    minAge: minAge, setMinAge: setMinAge, allowed: allowed, hiddenIds: hiddenIds, moreLocked: moreLocked,
    isLittle: isLittle, isToddlerUser: isToddlerUser, fullHub: fullHub, setFullHub: setFullHub, pickToday: pickToday, todays3: todays3, render: render,
    appForLogName: _appForLogName, appForHref: _byHref, nameOf: nameOf
  };
})();
