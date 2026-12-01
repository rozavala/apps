/* ================================================================
   SKY EXPLORER — an astronomy companion for real nights outside

   Tonight's sky for home (Santa Clara, California) and, with one
   tap, for Chile (Santiago): a map of the whole sky for any hour of
   the night, the constellations with how to find them, the science
   and the old stories, the Moon's phase and the month ahead, where
   the planets are, why there are seasons, Chile's observatories and
   the sky of the Andes, short quizzes, and "Spotted it tonight?" —
   a checklist a parent confirms with the PIN.

   Everything is computed on the device (js/sky-astro.js); nothing
   is fetched. Stargazing mode (a dark red map for use outside) does
   not use screen time, up to 90 minutes a night, unless a parent
   turns that off.

   Views (hash-routed, so the back button works):
     #home  #sky  #const  #const/<id>  #moon  #planets  #spot
     #chile  #seasons  #quiz  #quiz/<id>  #gaze  #parents

   Ages (getAgeTier): 'beginner' (5 and under) gets the Moon, "tap the
   brightest" and pictures with read-aloud; 'intermediate' finds
   constellations on the map; 'advanced' and 'expert' also get
   altitude and azimuth, right ascension and declination, magnitudes,
   distances and the seasons.

   Per-kid storage: zs_sky_<kid> (fields in js/sky-engine.js).
   ================================================================ */
var SkyExplorer = (function() {
  'use strict';

  var A = SkyAstro, S = SkyStars, D = SkyData, E = SkyEngine, Art = SkyArt;
  var PREFIX = 'zs_sky_', APP = 'Sky Explorer';
  var data = null, user = null, tier = 'intermediate', root = null;
  var current = { view: 'home', id: '' };
  // the map's state (not saved): the moment shown, what was tapped, the game
  var mapS = { t: null, night: null, sel: null, hits: null, game: null, highlight: null, misses: 0 };
  var quizS = null, gazeS = null, moonMonth = null, seasonDay = null;
  var constFilter = 'tonight';

  // ---------------- storage ----------------
  function _key() { return typeof getUserAppKey === 'function' ? getUserAppKey(PREFIX) : null; }
  function _load() {
    var k = _key(), d = null;
    if (k) { try { d = JSON.parse(localStorage.getItem(k)); } catch (e) { d = null; } }
    return E.clean(d);
  }
  function _save() {
    var k = _key();
    if (!k) return;
    try { localStorage.setItem(k, JSON.stringify(data)); } catch (e) { toast(tx('No se pudo guardar.', 'Could not save.')); }
    if (typeof CloudSync !== 'undefined' && CloudSync.online) { try { CloudSync.push(k); } catch (e) {} }
  }

  // ---------------- helpers ----------------
  function esc(s) { return typeof escHtml === 'function' ? escHtml(s) : String(s).replace(/[&<>"']/g, function(c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function lang() { return typeof getKidLang === 'function' ? getKidLang() : 'en'; }
  function isEs() { return lang() !== 'en'; }
  function L() { return isEs() ? 0 : 1; }
  function bi(es, en) {
    var l = lang();
    return l === 'es' ? esc(es) : l === 'en' ? esc(en) : esc(es) + '<span class="sk-sub">' + esc(en) + '</span>';
  }
  function tx(es, en) { return lang() === 'en' ? en : es; }
  function pair(p) { return p ? bi(p[0], p[1]) : ''; }
  function one(p) { return p ? (isEs() ? p[0] : p[1]) : ''; }
  function sayBtn(text) { return typeof ZsSpeak !== 'undefined' && ZsSpeak.button ? ZsSpeak.button(text, isEs() ? 'es' : 'en') : ''; }
  function sayNow(text) { if (typeof ZsSpeak !== 'undefined' && ZsSpeak.little && ZsSpeak.little()) { try { ZsSpeak.say(text, isEs() ? 'es' : 'en'); } catch (e) {} } }
  function sfx(name) { if (typeof SFX !== 'undefined' && SFX[name]) { try { SFX[name](); } catch (e) {} } }
  function toast(msg) { if (typeof ZsDialog !== 'undefined' && ZsDialog.toast) ZsDialog.toast(msg); }
  function logAct(icon, text) { if (typeof ActivityLog !== 'undefined' && ActivityLog.log) { try { ActivityLog.log(APP, icon, text); } catch (e) {} } }
  function little() { return tier === 'beginner'; }
  function older() { return tier === 'advanced' || tier === 'expert'; }
  function place() { return D.PLACES[data.place] || D.PLACES.home; }
  function now() { return new Date(); }
  function num(n, d) { var s = n.toFixed(d == null ? 0 : d); return isEs() ? s.replace('.', ',') : s; }
  function big(n) { return Math.round(n).toLocaleString(isEs() ? 'es-CL' : 'en-US'); }
  function fmtTime(j, pl) {
    if (j == null) return '—';
    try { return new Intl.DateTimeFormat(isEs() ? 'es-CL' : 'en-US', { timeZone: (pl || place()).tz, hour: 'numeric', minute: '2-digit' }).format(A.toDate(j)); } catch (e) { return ''; }
  }
  function cap(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }
  function fmtDay(d, pl, long) {
    try { return cap(new Intl.DateTimeFormat(isEs() ? 'es-CL' : 'en-US', { timeZone: (pl || place()).tz, weekday: long ? 'long' : 'short', month: long ? 'long' : 'short', day: 'numeric' }).format(d instanceof Date ? d : A.toDate(d))); } catch (e) { return ''; }
  }
  function starCount() { return typeof getAppStars === 'function' ? getAppStars('sky', data) : E.stars(data); }
  function refreshStars() {
    var el = document.getElementById('sk-stars');
    if (el) el.textContent = starCount();
    var nav = document.getElementById('zs-star-count');
    if (nav && typeof getTotalStars === 'function') nav.textContent = '⭐ ' + getTotalStars();
  }
  // Save, and cheer when a star was earned.
  function commit(before) {
    _save();
    var after = starCount();
    refreshStars();
    if (after > before) { sfx('star'); toast('⭐ ' + tx('¡Ganaste ' + (after - before === 1 ? 'una estrella' : (after - before) + ' estrellas') + '!', 'You earned ' + (after - before === 1 ? 'a star' : (after - before) + ' stars') + '!')); }
  }
  function starline() { return '<span class="sk-starline" aria-label="' + starCount() + ' ' + tx('estrellas', 'stars') + '">⭐ <b id="sk-stars">' + starCount() + '</b></span>'; }
  function head(title, sub, back, extra) {
    return '<header class="sk-head">' +
      (back ? '<a class="sk-back" href="#' + back + '" aria-label="' + esc(tx('Volver', 'Back')) + '">‹</a>' : '') +
      '<div class="sk-head-txt"><h1 tabindex="-1">' + title + '</h1>' + (sub ? '<p>' + sub + '</p>' : '') + '</div>' +
      (extra == null ? starline() : extra) + '</header>';
  }
  function placeSwitch() {
    return '<div class="sk-places" role="group" aria-label="' + esc(tx('¿Qué cielo?', 'Which sky?')) + '">' +
      ['home', 'chile'].map(function(id) {
        var p = D.PLACES[id], on = data.place === id;
        return '<button type="button" class="sk-place' + (on ? ' on' : '') + '" data-act="place" data-id="' + id + '" aria-pressed="' + on + '">' +
          Art.icon(id === 'chile' ? 'chile' : 'map') + '<span>' + (id === 'home' ? bi('Esta noche en casa', 'Tonight at home') : bi('Chile esta noche', 'Chile tonight')) + '</span></button>';
      }).join('') + '</div>';
  }
  function figNames() { var o = {}; D.CONSTELLATIONS.forEach(function(c) { o[c.id] = one(c.name).replace(/\s*\(.*\)\s*$/, ''); }); return o; }
  function planetNames() { var o = {}; Object.keys(D.PLANETS).forEach(function(k) { o[k] = one(D.PLANETS[k].name); }); return o; }
  function planetColors() { var o = {}; Object.keys(D.PLANETS).forEach(function(k) { o[k] = D.PLANETS[k].color; }); return o; }
  var _starNames = null;
  function starNames() {
    if (_starNames && _starNames.l === L()) return _starNames.o;
    var o = {};
    Object.keys(D.STAR_NAMES).forEach(function(k) { var i = E.starIndex(k); if (i >= 0) o[i] = one(D.STAR_NAMES[k]); });
    _starNames = { l: L(), o: o };
    return o;
  }
  // Which constellation figure a star belongs to (first match).
  var _starFig = null;
  function figsOfStar(i) {
    if (!_starFig) {
      _starFig = {};
      D.CONSTELLATIONS.forEach(function(c) { c.lines.forEach(function(l) { l.forEach(function(k) {
        var n = E.starIndex(k); if (n < 0) return;
        var a = _starFig[n] || (_starFig[n] = []);
        if (a.indexOf(c.id) < 0) a.push(c.id);
      }); }); });
    }
    return _starFig[i] || [];
  }
  function figOfStar(i) { return figsOfStar(i)[0] || null; }
  function starLabel(i) {
    var nm = starNames()[i];
    if (nm) return nm;
    var f = figOfStar(i), c = f && D.constellation(f);
    return c ? tx('Una estrella de ' + c.name[0], 'A star in ' + c.name[1]) : tx('Una estrella', 'A star');
  }
  function where(alt, az) {
    var dir = E.compass(az, isEs() ? 'es' : 'en', true);
    if (alt > 70) return tx('casi justo arriba', 'almost straight up');
    var h = alt < 20 ? tx('bajo', 'low') : alt < 50 ? tx('a media altura', 'halfway up') : tx('alto', 'high');
    return isEs() ? h + ' en el ' + dir : h + ' in the ' + dir;
  }
  function dms(deg) { return num(deg, 0) + '°'; }
  function raStr(ra) { var h = ra / 15, hh = Math.floor(h), mm = Math.round((h - hh) * 60); if (mm === 60) { hh = (hh + 1) % 24; mm = 0; } return hh + 'h ' + String(mm).padStart(2, '0') + 'm'; }
  function moonName(angle) { return one(D.MOON_PHASES[Math.floor(A.norm(angle + 22.5) / 45) % 8]); }

  // ---------------- home ----------------
  function viewHome() {
    var pl = place(), n0 = now(), day = E.nightOf(n0, pl), nt = E.night(day, pl);
    var ph = A.moonPhase(A.jd(n0)), south = E.south(pl);
    var mrs = A.riseSet(function(j) { return A.moonAlt(j, pl.lat, pl.lon); }, nt.noon, 0.125);
    var h = head(bi('Explorador del Cielo', 'Sky Explorer'), bi('Mira el cielo de verdad esta noche.', 'Go and look at the real sky tonight.'), null);
    h += placeSwitch();
    // tonight
    h += '<section class="sk-tonight sk-night" aria-labelledby="sk-ton-h">' +
      '<div class="sk-ton-moon">' + Art.moon(ph.angle, little() ? 150 : 118, { south: south, label: moonName(ph.angle) }) + '</div>' +
      '<div class="sk-ton-txt"><h2 id="sk-ton-h">' + (data.place === 'chile' ? bi('Esta noche en Chile', 'Tonight in Chile') : bi('Esta noche en Santa Clara', 'Tonight in Santa Clara')) + '</h2>' +
      '<p class="sk-ton-day">' + esc(fmtDay(A.zoned(+day.slice(0, 4), +day.slice(5, 7), +day.slice(8, 10), 20, 0, pl.tz), pl, true)) + '</p>' +
      '<p class="sk-ton-moonname"><b>' + esc(moonName(ph.angle)) + '</b>' + (little() ? '' : ' · ' + esc(Math.round(ph.fraction * 100) + '% ' + tx('iluminada', 'lit'))) + '</p>' +
      (little() ? '<p class="sk-ton-kid">' + bi(ph.waxing ? '¡La Luna está creciendo! Cada noche se ve más grande.' : '¡La Luna está menguando! Cada noche se ve más chica.', ph.waxing ? 'The Moon is growing! Each night it looks bigger.' : 'The Moon is shrinking! Each night it looks smaller.') + '</p>' :
        '<ul class="sk-ton-facts"><li>' + Art.icon('sun') + bi('Puesta de sol', 'Sunset') + ' <b>' + esc(fmtTime(nt.sunset, pl)) + '</b></li>' +
        '<li>' + Art.icon('star') + bi('Noche oscura desde', 'Dark from') + ' <b>' + esc(fmtTime(nt.dark || nt.sunset, pl)) + '</b></li>' +
        '<li>' + Art.icon('moon') + bi('La Luna sale', 'Moonrise') + ' <b>' + esc(mrs.rise != null ? fmtTime(mrs.rise, pl) : '—') + '</b>' + (mrs.set != null ? ' · ' + bi('se pone', 'sets') + ' <b>' + esc(fmtTime(mrs.set, pl)) + '</b>' : '') + '</li></ul>') +
      '</div>' +
      '<div class="sk-ton-up">' + tonightPicks(day, pl) + '</div>' +
      '<a class="sk-btn sk-btn-big" href="#sky">' + Art.icon('map') + bi('Abrir el mapa del cielo', 'Open the sky map') + '</a>' +
      '</section>';
    if (little()) {
      h += '<section class="sk-kidrow">' +
        '<a class="sk-kidcard" href="#sky" data-act="game" data-id="bright">' + Art.icon('star', 'sk-ico-big') + '<b>' + bi('Encuentra la más brillante', 'Find the brightest') + '</b><span>' + bi('Toca el punto que más brilla.', 'Tap the dot that shines most.') + '</span></a>' +
        '<a class="sk-kidcard" href="#moon">' + Art.icon('moon', 'sk-ico-big') + '<b>' + bi('La Luna', 'The Moon') + '</b><span>' + bi('¿Qué forma tiene hoy?', 'What shape is it today?') + '</span></a>' +
        '<a class="sk-kidcard" href="#spot">' + Art.icon('check', 'sk-ico-big') + '<b>' + bi('¿Lo viste?', 'Spotted it?') + '</b><span>' + bi('Sal a mirar con un adulto.', 'Go out and look with a grown-up.') + '</span></a>' +
        '<a class="sk-kidcard" href="#quiz/moon">' + Art.icon('quiz', 'sk-ico-big') + '<b>' + bi('Juego de la Luna', 'Moon game') + '</b><span>' + bi('¿Cómo se llama esta Luna?', 'What is this Moon called?') + '</span></a>' +
        '</section>';
    }
    var tiles = [
      ['sky', 'map', ['Mapa del cielo', 'Sky map'], ['Cualquier hora de la noche', 'Any hour of the night']],
      ['const', 'const', ['Constelaciones', 'Constellations'], ['Cómo encontrarlas, ciencia e historias', 'How to find them, science and stories']],
      ['moon', 'moon', ['La Luna', 'The Moon'], ['Fase de hoy y el mes', 'Today\'s phase and the month']],
      ['planets', 'planet', ['Planetas', 'Planets'], ['Dónde están esta noche', 'Where they are tonight']],
      ['spot', 'check', ['¿Lo viste esta noche?', 'Spotted it tonight?'], ['Lista para salir a mirar', 'A checklist for outside']],
      ['chile', 'chile', ['El cielo de Chile', 'Chile\'s sky'], ['Observatorios y el cielo andino', 'Observatories and the Andean sky']],
      ['seasons', 'seasons', ['Las estaciones', 'The seasons'], ['Por qué cambian', 'Why they change'], 'older'],
      ['quiz', 'quiz', ['Desafíos', 'Quizzes'], ['Gana estrellas', 'Earn stars']],
      ['gaze', 'eye', ['Modo observación', 'Stargazing mode'], ['Pantalla roja para afuera', 'A red screen for outside']]
    ];
    h += '<nav class="sk-tiles" aria-label="' + esc(tx('Secciones', 'Sections')) + '">' + tiles.filter(function(t) { return t[4] !== 'older' || older(); }).map(function(t) {
      return '<a class="sk-tile" href="#' + t[0] + '">' + Art.icon(t[1], 'sk-ico-big') + '<b>' + pair(t[2]) + '</b><span>' + pair(t[3]) + '</span></a>';
    }).join('') + '</nav>';
    var sh = E.nextShower(n0, pl.tz);
    h += '<p class="sk-note">' + Art.icon('meteor') + ' ' + (sh.days === 0 ? bi('¡Esta noche: lluvia de meteoros ' + sh.shower.name[0] + '!', 'Tonight: the ' + sh.shower.name[1] + ' meteor shower!') :
      bi('Próxima lluvia de meteoros: ' + sh.shower.name[0] + ', en ' + sh.days + ' días (sale de ' + sh.shower.from[0] + ').', 'Next meteor shower: the ' + sh.shower.name[1] + ', in ' + sh.days + ' days (from ' + sh.shower.from[1] + ').')) + '</p>';
    if (older()) h += '<p class="sk-note sk-small">' + bi('Todo se calcula en este aparato, sin internet. Precisión: alrededor de 1° para estrellas y planetas (dos veces el ancho de la Luna llena) y unos minutos para la salida y puesta del Sol.', 'Everything is computed on this device, with no internet. Accuracy: about 1° for stars and planets (two full-Moon widths) and a few minutes for sunrise and sunset.') + '</p>';
    h += '<p class="sk-foot"><a href="#parents">' + bi('Para padres', 'For parents') + '</a></p>';
    root.innerHTML = h;
    sayNow(tx('Explorador del cielo. Esta noche la Luna es ' + moonName(ph.angle) + '.', 'Sky Explorer. Tonight the Moon is a ' + moonName(ph.angle) + '.'));
  }
  // Up to four things worth looking for tonight.
  function tonightPicks(day, pl) {
    var items = [], nt = E.night(day, pl);
    D.SPOT.forEach(function(s) {
      if (little() && !s.little) return;
      if (s.target.t === 'none' || s.target.t === 'moon') return;
      var v = E.tonightAlt(s.target, day, pl);
      if (!v || v.best < 25) return;
      if (s.target.t === 'planet' && A.planet(s.target.id, nt.noon).elong < 18) return;
      items.push({ s: s, v: v, w: (s.south && pl.lat < 0 ? 3 : 0) + (s.target.t === 'planet' ? 2 : 0) + (s.little ? 1 : 0) });
    });
    items.sort(function(a, b) { return b.w - a.w; });
    items = items.slice(0, 4);
    if (!items.length) return '';
    return '<h3>' + bi('Busca esta noche', 'Look for tonight') + '</h3><ul class="sk-picks">' + items.map(function(it) {
      var p = it.v.at != null ? (it.s.target.t === 'planet' ? posOfPlanet(it.s.target.id, it.v.at, pl) : null) : null;
      return '<li>' + Art.icon(it.s.icon) + '<span><b>' + pair(it.s.name) + '</b>' + (little() ? '' : '<small>' + esc(tx('mejor cerca de las ', 'best around ') + fmtTime(it.v.at, pl)) + (p ? ', ' + esc(where(p.alt, p.az)) : '') + '</small>') + '</span></li>';
    }).join('') + '</ul>';
  }
  function posOfPlanet(id, j, pl) { var p = A.planet(id, j); return A.toHorizontal(p.ra, p.dec, pl.lat, A.lst(j, pl.lon)); }

  // ---------------- the sky map ----------------
  function mapNight() { return mapS.night || E.nightOf(mapS.t || now(), place()); }
  function viewSky() {
    var pl = place();
    if (!mapS.t || mapS.place !== pl.id) { mapS.t = E.defaultTime(now(), pl); mapS.night = E.nightOf(mapS.t, pl); mapS.place = pl.id; mapS.sel = null; }
    var day = mapNight(), q = day.split('-');
    var start = A.zoned(+q[0], +q[1], +q[2], 18, 0, pl.tz).getTime();
    var mins = Math.round((mapS.t.getTime() - start) / 60000);
    var inRange = mins >= 0 && mins <= 720;
    var h = head(bi('Mapa del cielo', 'Sky map'), bi('Sostén la pantalla sobre tu cabeza, con la dirección a la que miras abajo.', 'Hold the screen above your head, with the direction you face at the bottom.'), 'home');
    h += placeSwitch();
    h += '<section class="sk-mapwrap sk-night">' +
      '<div class="sk-map-top"><span class="sk-when" id="sk-when"></span>' +
      '<button type="button" class="sk-chip" data-act="now">' + bi('Ahora', 'Now') + '</button></div>' +
      '<div class="sk-canvas-box"><canvas id="sk-canvas" class="sk-canvas" role="img" aria-label="' + esc(tx('Mapa de todo el cielo. Toca una estrella, un planeta o una constelación.', 'Map of the whole sky. Tap a star, a planet or a constellation.')) + '"></canvas></div>' +
      '<div class="sk-ctrls">' +
        '<label class="sk-slider"><span>' + bi('Hora', 'Time') + '</span><input type="range" id="sk-time" min="0" max="720" step="10" value="' + (inRange ? mins : 180) + '" aria-label="' + esc(tx('Hora de la noche', 'Time of night')) + '"></label>' +
        '<div class="sk-facing" role="group" aria-label="' + esc(tx('Miro hacia', 'I am facing')) + '"><span>' + bi('Miro hacia', 'Facing') + '</span>' +
          ['N', 'E', 'S', 'W'].map(function(f) { var lab = isEs() && f === 'W' ? 'O' : f; return '<button type="button" class="sk-face' + (data.facing === f ? ' on' : '') + '" data-act="face" data-id="' + f + '" aria-pressed="' + (data.facing === f) + '">' + lab + '</button>'; }).join('') + '</div>' +
        (little() ? '' : '<div class="sk-days"><button type="button" class="sk-chip" data-act="day" data-id="-1" aria-label="' + esc(tx('Noche anterior', 'Previous night')) + '">‹</button><span id="sk-day"></span><button type="button" class="sk-chip" data-act="day" data-id="1" aria-label="' + esc(tx('Noche siguiente', 'Next night')) + '">›</button></div>') +
      '</div>' +
      '<div class="sk-game" id="sk-game"></div>' +
      '<div class="sk-info" id="sk-info" aria-live="polite"></div>' +
      '</section>';
    h += '<div class="sk-gamebtns">' +
      '<button type="button" class="sk-btn" data-act="game" data-id="bright">' + Art.icon('star') + bi('Encuentra la más brillante', 'Find the brightest') + '</button>' +
      (little() ? '' : '<button type="button" class="sk-btn" data-act="game" data-id="find">' + Art.icon('const') + bi('Encuentra una constelación', 'Find a constellation') + '</button>') +
      '</div>';
    root.innerHTML = h;
    var c = document.getElementById('sk-canvas');
    c.addEventListener('click', onMapTap);
    drawMap();
    if (mapS.game) gameText();
  }
  function mapScene() { return E.scene(mapS.t, place()); }
  function drawMap() {
    var c = document.getElementById('sk-canvas');
    if (!c) return;
    var box = c.parentNode, size = Math.min(box.clientWidth || 360, 620);
    c.style.width = size + 'px'; c.style.height = size + 'px';
    var sc = mapScene();
    mapS.scene = sc;
    mapS.hits = Art.chart(c, sc, {
      size: size, facing: data.facing, tier: tier, lang: isEs() ? 'es' : 'en', highlight: mapS.highlight,
      names: { moon: tx('Luna', 'Moon'), planets: planetNames() }, figNames: figNames(), starNames: starNames(), planetColors: planetColors(),
      sel: mapS.sel, moonGlow: sc.moon.alt > 0 && sc.moon.phase.fraction > 0.5
    });
    var pl = place(), w = document.getElementById('sk-when');
    if (w) w.innerHTML = esc(fmtDay(mapS.t, pl) + ' · ' + new Intl.DateTimeFormat(isEs() ? 'es-CL' : 'en-US', { timeZone: pl.tz, hour: 'numeric', minute: '2-digit' }).format(mapS.t)) +
      ' <span class="sk-state sk-state-' + sc.state + '">' + (sc.state === 'day' ? bi('de día', 'daytime') : sc.state === 'twilight' ? bi('crepúsculo', 'twilight') : bi('noche', 'night')) + '</span>';
    var dEl = document.getElementById('sk-day');
    if (dEl) dEl.textContent = fmtDay(A.zoned(+mapNight().slice(0, 4), +mapNight().slice(5, 7), +mapNight().slice(8, 10), 20, 0, pl.tz), pl);
    if (sc.state === 'day' && !mapS.sel) info('<p>' + bi('Es de día: las estrellas siguen ahí, pero la luz del Sol no deja verlas. Mueve la hora a la noche.', 'It is daytime: the stars are still there, but sunlight hides them. Move the time to the night.') + '</p>');
  }
  function info(html) { var el = document.getElementById('sk-info'); if (el) el.innerHTML = html; }
  function segDist(px, py, s) {
    var dx = s[2] - s[0], dy = s[3] - s[1], l2 = dx * dx + dy * dy, t = l2 ? ((px - s[0]) * dx + (py - s[1]) * dy) / l2 : 0;
    t = Math.max(0, Math.min(1, t));
    var x = s[0] + t * dx - px, y = s[1] + t * dy - py;
    return Math.sqrt(x * x + y * y);
  }
  // What is under a tap: the nearest object within its radius, else the
  // constellation whose lines pass closest (within 18 px).
  function hitAt(x, y) {
    var H = mapS.hits; if (!H) return null;
    var best = null, bd = 1e9;
    H.objs.forEach(function(o) {
      var d = Math.sqrt((o.x - x) * (o.x - x) + (o.y - y) * (o.y - y));
      var reach = Math.max(o.r, little() ? 26 : 16);
      // planets and the Moon win over a faint star at the same distance
      var w = d - (o.kind === 'planet' || o.kind === 'moon' ? 6 : 0) + (o.kind === 'star' ? o.mag : 0);
      if (d <= reach && w < bd) { bd = w; best = o; }
    });
    if (best) return best;
    var fb = null, fd = 18;
    Object.keys(H.figs).forEach(function(id) { H.figs[id].forEach(function(s) { var d = segDist(x, y, s); if (d < fd) { fd = d; fb = id; } }); });
    return fb ? { kind: 'const', id: fb, x: x, y: y, r: 0 } : null;
  }
  function onMapTap(e) {
    var c = e.currentTarget, r = c.getBoundingClientRect();
    var x = (e.clientX - r.left) * (mapS.hits.size / r.width), y = (e.clientY - r.top) * (mapS.hits.size / r.height);
    var hit = hitAt(x, y);
    if (mapS.game && checkGame(hit)) return;
    mapS.sel = hit && hit.kind !== 'const' ? hit : null;
    mapS.highlight = hit ? (hit.kind === 'const' ? hit.id : hit.kind === 'star' ? figOfStar(hit.id) : mapS.highlight) : mapS.highlight;
    drawMap();
    showInfo(hit);
  }
  function showInfo(hit) {
    if (!hit) { info(''); return; }
    var h = '', pl = place(), sc = mapS.scene;
    var coords = function(alt, az, ra, dec) {
      if (!older()) return '<p class="sk-small">' + esc(where(alt, az)) + '</p>';
      var eq = ra == null ? A.toEquatorial(alt, az, pl.lat, sc.lst) : { ra: ra, dec: dec };
      return '<p class="sk-coords">' + bi('Altura', 'Altitude') + ' <b>' + dms(alt) + '</b> · ' + bi('Azimut', 'Azimuth') + ' <b>' + dms(az) + '</b> (' + esc(E.compass(az, isEs() ? 'es' : 'en')) + ')<br>' +
        bi('Ascensión recta', 'Right ascension') + ' <b>' + raStr(eq.ra) + '</b> · ' + bi('Declinación', 'Declination') + ' <b>' + (eq.dec >= 0 ? '+' : '−') + dms(Math.abs(eq.dec)) + '</b></p>';
    };
    if (hit.kind === 'star') {
      var st = E.star(hit.id), f = figOfStar(hit.id), c = f && D.constellation(f);
      h = '<h3>' + Art.icon('star') + esc(starLabel(hit.id)) + '</h3>' +
        (older() ? '<p>' + bi('Magnitud', 'Magnitude') + ' <b>' + num(st.mag, 1) + '</b> <span class="sk-small">' + bi('(más baja = más brillante)', '(lower = brighter)') + '</span></p>' :
          (st.mag < 1 ? '<p>' + bi('¡Una de las estrellas más brillantes!', 'One of the brightest stars!') + '</p>' : '')) +
        coords(hit.alt, hit.az) + (c ? '<p><a href="#const/' + c.id + '">' + bi('Es parte de ' + c.name[0] + ' →', 'Part of ' + c.name[1] + ' →') + '</a></p>' : '');
    } else if (hit.kind === 'planet') {
      var P = D.PLANETS[hit.id], pp = sc.planets.filter(function(p) { return p.id === hit.id; })[0];
      h = '<h3>' + Art.icon('planet') + pair(P.name) + '</h3><p>' + pair(P.fact) + '</p>' +
        (older() && pp ? '<p>' + bi('Magnitud', 'Magnitude') + ' <b>' + num(pp.mag, 1) + '</b> · ' + bi('Distancia', 'Distance') + ' <b>' + num(pp.dist, 2) + ' ' + tx('UA', 'AU') + '</b> (' + big(pp.dist * 149.6) + ' ' + tx('millones de km', 'million km') + ')</p>' : '') +
        coords(hit.alt, hit.az, pp && pp.ra, pp && pp.dec);
    } else if (hit.kind === 'moon') {
      var ph = sc.moon.phase;
      h = '<h3>' + Art.icon('moon') + bi('La Luna', 'The Moon') + '</h3><p><b>' + esc(moonName(ph.angle)) + '</b> · ' + esc(Math.round(ph.fraction * 100) + '% ' + tx('iluminada', 'lit')) + '</p>' +
        coords(hit.alt, hit.az, sc.moon.ra, sc.moon.dec) + '<p><a href="#moon">' + bi('Las fases de la Luna →', 'Moon phases →') + '</a></p>';
    } else if (hit.kind === 'deep') {
      var o = D.deep(hit.id), sp = D.SPOT.filter(function(s) { return s.target.t === 'deep' && s.target.id === hit.id; })[0];
      h = '<h3>' + Art.icon(o.kind === 'cluster' ? 'cluster' : 'galaxy') + pair(o.name) + '</h3>' + (sp ? '<p>' + pair(sp.how) + '</p>' : '') + coords(hit.alt, hit.az);
    } else if (hit.kind === 'const') {
      var cc = D.constellation(hit.id);
      h = '<h3>' + Art.icon('const') + pair(cc.name) + '</h3><p>' + pair(cc.kid) + '</p><p><a href="#const/' + cc.id + '">' + bi('Cómo encontrarla, ciencia e historia →', 'How to find it, science and story →') + '</a></p>';
    }
    info(h);
    var t = document.querySelector('#sk-info h3');
    if (t) sayNow(t.textContent);
  }

  // The two map games: tap the brightest; find a named constellation.
  function startGame(kind) {
    var sc = mapS.scene || mapScene();
    if (sc.state === 'day') { mapS.t = E.defaultTime(now(), place()); mapS.night = E.nightOf(mapS.t, place()); sc = mapScene(); }
    mapS.misses = 0; mapS.sel = null;
    if (kind === 'bright') {
      var b = E.brightest(sc);
      mapS.game = b ? { kind: 'bright', target: b } : null;
    } else {
      var up = sc.figures.filter(function(f) { return f.alt > 20 && f.up > 0.8; });
      var fresh = up.filter(function(f) { return !data.found[f.id]; });
      var pool = fresh.length ? fresh : up;
      var pick = pool.length ? pool[Math.floor(Math.random() * pool.length)] : null;
      mapS.game = pick ? { kind: 'find', id: pick.id } : null;
      mapS.highlight = null;
    }
    if (!mapS.game) { toast(tx('Ahora no hay nada para buscar. Prueba otra hora.', 'Nothing to look for right now. Try another time.')); return; }
    drawMap(); gameText();
  }
  function gameText() {
    var g = document.getElementById('sk-game'); if (!g || !mapS.game) return;
    var txt;
    if (mapS.game.kind === 'bright') txt = tx('Toca lo que más brilla en el cielo (¡no la Luna!).', 'Tap the brightest thing in the sky (not the Moon!).');
    else { var c = D.constellation(mapS.game.id); txt = tx('Encuentra ' + c.name[0] + ' en el mapa y tócala. Pista: ' + c.kid[0], 'Find ' + c.name[1] + ' on the map and tap it. Hint: ' + c.kid[1]); }
    g.innerHTML = '<p class="sk-game-q">' + Art.icon(mapS.game.kind === 'bright' ? 'star' : 'const') + '<span>' + esc(txt) + '</span>' + sayBtn(txt) + '</p>' +
      '<button type="button" class="sk-chip" data-act="gameoff">' + bi('Terminar', 'Stop') + '</button>';
    sayNow(txt);
  }
  function checkGame(hit) {
    var g = mapS.game, before = starCount(), ok = false;
    if (!hit) return false;
    if (g.kind === 'bright') {
      var t = g.target;
      ok = (t.kind === 'planet' && hit.kind === 'planet' && hit.id === t.id) || (t.kind === 'star' && hit.kind === 'star' && hit.id === t.id);
      if (ok) {
        var name = t.kind === 'planet' ? one(D.PLANETS[t.id].name) : starLabel(t.id);
        data.bright[mapNight()] = 1;
        logAct('✨', 'Found the brightest in the sky: ' + (t.kind === 'planet' ? D.PLANETS[t.id].name[1] : name));
        mapS.game = null; mapS.sel = hit;
        drawMap(); commit(before); sfx('correct');
        info('<p class="sk-win">' + Art.icon('check') + bi('¡Sí! Es ' + name + '.', 'Yes! It is ' + name + '.') + '</p>' +
          (t.kind === 'planet' ? '<p>' + bi('Es un planeta: no titila como las estrellas.', 'It is a planet: it does not twinkle like the stars.') + '</p>' : ''));
        var gg = document.getElementById('sk-game'); if (gg) gg.innerHTML = '';
        sayNow(tx('¡Sí! Es ' + name, 'Yes! It is ' + name));
        return true;
      }
    } else {
      ok = hit.kind === 'const' ? hit.id === g.id : hit.kind === 'star' && figsOfStar(hit.id).indexOf(g.id) >= 0;
      if (ok) {
        var c = D.constellation(g.id), first = !data.found[g.id];
        data.found[g.id] = mapNight();
        if (first) logAct('🔭', 'Found ' + c.name[1] + ' on the sky map');
        mapS.game = null; mapS.highlight = g.id; mapS.sel = null;
        drawMap(); commit(before); sfx('correct');
        info('<p class="sk-win">' + Art.icon('check') + bi('¡La encontraste: ' + c.name[0] + '!', 'You found it: ' + c.name[1] + '!') + '</p><p><a href="#const/' + c.id + '">' + bi('Conoce su historia →', 'Learn its story →') + '</a></p>');
        var g2 = document.getElementById('sk-game'); if (g2) g2.innerHTML = '';
        return true;
      }
    }
    mapS.misses++;
    sfx('wrong');
    if (g.kind === 'bright' && mapS.misses >= 2) {
      var p = mapS.hits.proj(g.target.alt, g.target.az);
      mapS.sel = { x: p[0], y: p[1], r: 22 };
      drawMap();
      info('<p>' + bi('Pista: mira dentro del círculo amarillo.', 'Hint: look inside the yellow circle.') + '</p>');
    } else if (g.kind === 'find' && mapS.misses >= 3) {
      mapS.highlight = g.id; drawMap();
      info('<p>' + bi('Pista: ahora sus líneas están amarillas.', 'Hint: its lines are yellow now.') + '</p>');
    } else info('<p>' + bi('Esa no. ¡Inténtalo otra vez!', 'Not that one. Try again!') + '</p>');
    return true;
  }

  // ---------------- constellations ----------------
  var _csvg = {};
  function constSvg(c, label) {
    var k = c.id + (label ? 'L' : '') + L();
    if (_csvg[k]) return _csvg[k];
    var names = {};
    if (label) c.lines.forEach(function(l) { l.forEach(function(s) { if (D.STAR_NAMES[s]) names[s] = one(D.STAR_NAMES[s]); }); });
    return (_csvg[k] = Art.constellation(c, { stars: S, starIndex: E.starIndex, names: names, context: !!label, glowId: 'skg' + c.id + (label ? 'L' : ''), label: label ? one(c.name) : '' }));
  }
  function viewConstList() {
    var pl = place(), day = E.nightOf(now(), pl);
    var h = head(bi('Constelaciones', 'Constellations'), bi('Dibujos que la gente une con las estrellas.', 'Pictures people draw between the stars.'), 'home');
    h += placeSwitch();
    h += '<div class="sk-tabs" role="tablist">' + [['tonight', ['Esta noche', 'Tonight']], ['all', ['Todas', 'All']], ['south', ['Del sur', 'Southern']]].map(function(t) {
      return '<button type="button" role="tab" class="sk-tab' + (constFilter === t[0] ? ' on' : '') + '" aria-selected="' + (constFilter === t[0]) + '" data-act="cfilter" data-id="' + t[0] + '">' + pair(t[1]) + '</button>';
    }).join('') + '</div>';
    var list = D.CONSTELLATIONS.filter(function(c) {
      if (constFilter === 'south') return !!c.south;
      if (constFilter === 'tonight') { var v = E.tonightAlt({ t: 'const', id: c.id }, day, pl); return v && v.best > 20; }
      return true;
    });
    h += '<div class="sk-cgrid">' + list.map(function(c) {
      return '<a class="sk-ccard" href="#const/' + c.id + '">' + constSvg(c) + '<b>' + pair(c.name) + '</b>' + (data.found[c.id] ? '<span class="sk-found">' + Art.icon('check') + '</span>' : '') + '</a>';
    }).join('') + '</div>';
    if (!list.length) h += '<p class="sk-note">' + bi('Ninguna en esta lista.', 'None in this list.') + '</p>';
    root.innerHTML = h;
  }
  function viewConst(id) {
    var c = D.constellation(id);
    if (!c) { location.hash = 'const'; return; }
    var pl = place(), day = E.nightOf(now(), pl), v = E.tonightAlt({ t: 'const', id: c.id }, day, pl);
    var vis;
    if (v && v.never) vis = bi('Desde ' + pl.name[0] + ' nunca sale: está muy ' + (c.south ? 'al sur' : 'al norte') + '.', 'From ' + pl.name[1] + ' it never rises: it is too far ' + (c.south ? 'south' : 'north') + '.');
    else if (v && v.best > 15) {
      var cc = E.center(c), cp = A.precess(cc.ra, cc.dec, v.at), hz = A.toHorizontal(cp.ra, cp.dec, pl.lat, A.lst(v.at, pl.lon));
      vis = bi('Esta noche: mejor cerca de las ' + fmtTime(v.at, pl) + ', ' + where(hz.alt, hz.az) + '.', 'Tonight: best around ' + fmtTime(v.at, pl) + ', ' + where(hz.alt, hz.az) + '.');
    } else vis = bi('Esta noche está bajo el horizonte o muy baja. Vuelve en otra estación del año.', 'Tonight it is below the horizon or very low. Come back in another season.');
    var h = head(pair(c.name), older() ? '<i>' + esc(c.latin) + '</i>' : '', 'const');
    h += placeSwitch();
    h += '<article class="sk-const">' +
      '<div class="sk-const-art">' + constSvg(c, true) + '</div>' +
      '<div class="sk-const-txt">' +
        '<p class="sk-kid">' + pair(c.kid) + sayBtn(one(c.kid)) + '</p>' +
        '<p class="sk-vis">' + Art.icon('map') + '<span>' + vis + '</span></p>' +
        '<h2>' + bi('Cómo encontrarla', 'How to find it') + '</h2><p>' + pair(c.find) + sayBtn(one(c.find)) + '</p>' +
        (little() ? '' : '<h2>' + bi('Ciencia', 'Science') + '</h2><p>' + pair(c.sci) + sayBtn(one(c.sci)) + '</p>') +
        '<h2>' + bi('La historia de su nombre', 'The story of its name') + '</h2><p>' + pair(c.story) + sayBtn(one(c.story)) + '</p>' +
        '<button type="button" class="sk-btn sk-btn-big" data-act="showmap" data-id="' + c.id + '">' + Art.icon('map') + bi('Muéstramela en el mapa', 'Show me on the map') + '</button>' +
      '</div></article>';
    root.innerHTML = h;
    sayNow(one(c.name) + '. ' + one(c.kid));
  }

  // ---------------- the Moon ----------------
  function viewMoon() {
    var pl = place(), n0 = now(), ph = A.moonPhase(A.jd(n0)), south = E.south(pl);
    var zp = A.zoneParts(n0, pl.tz);
    if (!moonMonth) moonMonth = { y: zp.y, m: zp.m };
    var h = head(bi('La Luna', 'The Moon'), bi('Hoy, y el mes completo.', 'Today, and the whole month.'), 'home');
    h += placeSwitch();
    var name = moonName(ph.angle);
    h += '<section class="sk-moonhero sk-night">' + Art.moon(ph.angle, little() ? 200 : 170, { south: south, label: name }) +
      '<div><h2>' + esc(name) + sayBtn(name) + '</h2>' +
      '<p>' + bi(ph.waxing ? 'Creciendo: cada noche se ve un poco más.' : 'Menguando: cada noche se ve un poco menos.', ph.waxing ? 'Waxing: a little more each night.' : 'Waning: a little less each night.') + '</p>' +
      (little() ? '' : '<p>' + bi('Iluminada', 'Lit') + ' <b>' + Math.round(ph.fraction * 100) + '%</b> · ' + bi('Edad', 'Age') + ' <b>' + num(ph.age, 1) + ' ' + tx('días', 'days') + '</b></p>') +
      '<ul class="sk-nextph">' + E.nextPhases(n0).map(function(p) {
        return '<li>' + Art.moon(p.angle, 30, { south: south }) + '<span>' + esc(moonName(p.angle)) + '<small>' + esc(fmtDay(A.toDate(p.j), pl) + (little() ? '' : ' · ' + fmtTime(p.j, pl))) + '</small></span></li>';
      }).join('') + '</ul></div></section>';
    // the month
    var mm = moonMonth, days = E.moonMonth(mm.y, mm.m, pl);
    var first = new Date(Date.UTC(mm.y, mm.m - 1, 1)).getUTCDay();
    var monthName = new Intl.DateTimeFormat(isEs() ? 'es-CL' : 'en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(mm.y, mm.m - 1, 15)));
    monthName = cap(monthName);
    var wk = isEs() ? ['D', 'L', 'M', 'M', 'J', 'V', 'S'] : ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
    h += '<section class="sk-box"><div class="sk-month-head"><button type="button" class="sk-chip" data-act="mmonth" data-id="-1" aria-label="' + esc(tx('Mes anterior', 'Previous month')) + '">‹</button>' +
      '<h2>' + esc(monthName) + '</h2><button type="button" class="sk-chip" data-act="mmonth" data-id="1" aria-label="' + esc(tx('Mes siguiente', 'Next month')) + '">›</button></div>' +
      '<div class="sk-cal">' + wk.map(function(w) { return '<span class="sk-cal-wd">' + w + '</span>'; }).join('');
    for (var b = 0; b < first; b++) h += '<span></span>';
    days.forEach(function(d) {
      var today = d.d === zp.d && mm.m === zp.m && mm.y === zp.y;
      h += '<span class="sk-cal-d' + (today ? ' today' : '') + (d.key != null ? ' key' : '') + '" title="' + esc(moonName(d.angle)) + '">' + Art.moon(d.angle, 30, { south: south }) + '<b>' + d.d + '</b>' +
        (d.key != null && !little() ? '<i>' + esc(d.key === 0 ? tx('Nueva', 'New') : d.key === 180 ? tx('Llena', 'Full') : d.key === 90 ? tx('C. crec.', '1st Q') : tx('C. meng.', 'Last Q')) + '</i>' : '') + '</span>';
    });
    h += '</div></section>';
    h += '<section class="sk-box"><h2>' + bi('¿Por qué cambia de forma?', 'Why does it change shape?') + '</h2><p>' +
      bi('El Sol siempre ilumina la mitad de la Luna. Mientras la Luna da la vuelta a la Tierra (casi un mes), vemos más o menos de esa mitad iluminada.', 'The Sun always lights half of the Moon. As the Moon goes around Earth (about a month), we see more or less of that lit half.') + sayBtn(tx('El Sol siempre ilumina la mitad de la Luna. Mientras la Luna da la vuelta a la Tierra, vemos más o menos de esa mitad iluminada.', 'The Sun always lights half of the Moon. As the Moon goes around Earth, we see more or less of that lit half.')) + '</p>' +
      (little() ? '' : '<p>' + bi('Desde Chile la Luna se ve «dada vuelta»: la Luna creciente se ilumina por la izquierda, y en California por la derecha. Es la misma Luna, vista de cabeza desde el otro hemisferio.', 'From Chile the Moon looks upside down: a waxing Moon is lit on the left there, and on the right in California. It is the same Moon, seen from the other hemisphere.') + '</p>') +
      (older() ? '<p>' + bi('De una Luna llena a la siguiente pasan 29,53 días (el mes sinódico). La Luna tarda 27,3 días en dar la vuelta, pero la Tierra también avanza alrededor del Sol, así que le faltan dos días más para volver a la misma fase.', 'From one full moon to the next is 29.53 days (the synodic month). The Moon takes 27.3 days to go around, but Earth also moves around the Sun, so it needs two more days to reach the same phase.') + '</p>' : '') +
      '<p><a class="sk-btn" href="#quiz/moon">' + Art.icon('quiz') + bi('Juego de las fases', 'Moon phase game') + '</a></p></section>';
    root.innerHTML = h;
    sayNow(tx('Hoy la Luna es ' + name, 'Today the Moon is a ' + name));
  }

  // ---------------- planets ----------------
  // When and where a planet is worth looking for tonight.
  function planetTonight(id, day, pl) {
    var nt = E.night(day, pl), start = nt.sunset, end = nt.sunrise, best = null, first = null, last = null;
    if (start == null || end == null) { start = nt.noon + 0.25; end = nt.noon + 0.75; }
    for (var k = 0; k <= 72; k++) {
      var j = start + (end - start) * k / 72;
      if (A.sunAlt(j, pl.lat, pl.lon) > -6) continue;
      var h = posOfPlanet(id, j, pl);
      if (h.alt <= 6) continue;
      if (first == null) first = j;
      last = j;
      if (!best || h.alt > best.alt) best = { alt: h.alt, az: h.az, j: j };
    }
    if (best) { best.first = first; best.last = last; }
    return best;
  }
  function viewPlanets() {
    var pl = place(), n0 = now(), day = E.nightOf(n0, pl), j = A.jd(n0);
    var h = head(bi('Planetas', 'Planets'), bi('Los planetas se mueven entre las estrellas: por eso se llaman «errantes».', 'Planets move among the stars: "planet" means "wanderer".'), 'home');
    h += placeSwitch();
    h += '<section class="sk-plist">';
    A.PLANETS.slice(0, 5).forEach(function(id) {
      var P = D.PLANETS[id], p = A.planet(id, j), t = planetTonight(id, day, pl), line;
      if (!t || p.elong < 12) line = bi('No se ve esta noche: está muy cerca del Sol en el cielo.', 'Not visible tonight: it is too close to the Sun in the sky.');
      else {
        var midnight = E.night(day, pl).noon + 0.5;
        var when = t.last < midnight - 0.05 ? tx('al anochecer', 'in the evening') : t.first > midnight + 0.05 ? tx('antes del amanecer', 'before dawn') : tx('gran parte de la noche', 'much of the night');
        var span = t.last - t.first < 0.03 ? bi('cerca de las ' + fmtTime(t.first, pl), 'around ' + fmtTime(t.first, pl)) :
          bi('desde las ' + fmtTime(t.first, pl) + ' hasta las ' + fmtTime(t.last, pl), 'from ' + fmtTime(t.first, pl) + ' to ' + fmtTime(t.last, pl));
        line = bi('Se ve ' + when + ':', 'Visible ' + when + ':') + ' ' + span + '. ' + bi('Mejor: ' + where(t.alt, t.az) + '.', 'Best: ' + where(t.alt, t.az) + '.');
      }
      h += '<article class="sk-pcard"><span class="sk-pdot" style="background:' + P.color + '"></span><div><h2>' + pair(P.name) + '</h2><p>' + line + '</p>' +
        (little() ? '' : '<p class="sk-small">' + pair(P.fact) + '</p>') +
        (older() ? '<p class="sk-coords">' + bi('Magnitud', 'Magnitude') + ' <b>' + num(p.mag, 1) + '</b> · ' + bi('Distancia', 'Distance') + ' <b>' + num(p.dist, 2) + ' ' + tx('UA', 'AU') + '</b> · ' +
          bi('Separación del Sol', 'Angle from the Sun') + ' <b>' + dms(p.elong) + '</b> ' + esc(p.east ? tx('(al este: de tarde)', '(east: evening)') : tx('(al oeste: de madrugada)', '(west: morning)')) + '<br>' +
          tx('AR', 'RA') + ' <b>' + raStr(p.ra) + '</b> · Dec <b>' + (p.dec >= 0 ? '+' : '−') + dms(Math.abs(p.dec)) + '</b></p>' : '') +
        '</div></article>';
    });
    h += '</section>';
    var lab = {}, ps = [{ id: 'earth', lon: A.earthLon(j), color: '#4f9dff', label: tx('Tierra', 'Earth') }];
    ['mercury', 'venus', 'mars', 'jupiter', 'saturn'].forEach(function(id) {
      var hp = A.helio(id, j);
      ps.push({ id: id, lon: Math.atan2(hp.y, hp.x) * A.DEG, color: D.PLANETS[id].color, label: one(D.PLANETS[id].name) });
    });
    void lab;
    h += '<section class="sk-box sk-orbitbox"><h2>' + bi('Los planetas alrededor del Sol, hoy', 'The planets around the Sun, today') + '</h2>' +
      Art.orbits({ planets: ps, aria: tx('Vista desde arriba del sistema solar', 'Top view of the solar system') }) +
      '<p class="sk-small">' + bi('Vista desde arriba. Las direcciones son reales; las distancias no están a escala (Saturno está 9,5 veces más lejos del Sol que la Tierra). Las líneas muestran hacia dónde miramos desde la Tierra.', 'Seen from above. The directions are real; the distances are not to scale (Saturn is 9.5 times farther from the Sun than Earth). The lines show where we look from Earth.') + '</p>' +
      (older() ? '<p class="sk-small">' + bi('Calculado con los elementos orbitales de JPL y la ecuación de Kepler; precisión de alrededor de 1°.', 'Computed from JPL\'s orbital elements and Kepler\'s equation; accurate to about 1°.') + '</p>' : '') + '</section>';
    root.innerHTML = h;
  }

  // ---------------- spotted it? ----------------
  function spotList() {
    return D.SPOT.filter(function(s) { return !little() || s.little; });
  }
  function viewSpot() {
    var pl = place(), day = E.nightOf(now(), pl);
    var pend = spotList().filter(function(s) { var e = data.spotted[s.id]; return e && !e.ok; });
    var done = Object.keys(data.spotted).filter(function(k) { return data.spotted[k] && data.spotted[k].ok; }).length;
    var h = head(bi('¿Lo viste esta noche?', 'Spotted it tonight?'), bi('Sal a mirar con un adulto. Cuando lo veas, un adulto lo confirma con el PIN: 2 estrellas cada uno.', 'Go out and look with a grown-up. When you see it, a grown-up confirms it with the PIN: 2 stars each.'), 'home');
    h += placeSwitch();
    h += '<p class="sk-progress">' + bi('Vistos y confirmados', 'Seen and confirmed') + ': <b>' + done + '</b> / ' + D.SPOT.length + '</p>';
    if (pend.length) {
      h += '<section class="sk-pending"><h2>' + Art.icon('wait') + bi('Esperando a un adulto', 'Waiting for a grown-up') + ' (' + pend.length + ')</h2><p>' +
        pend.map(function(s) { return esc(one(s.name)); }).join(', ') + '</p>' +
        '<button type="button" class="sk-btn" data-act="confirmall">' + bi('Adulto: confirmar con PIN', 'Grown-up: confirm with PIN') + '</button></section>';
    }
    h += '<ul class="sk-spot">' + spotList().map(function(s) {
      var e = data.spotted[s.id], st;
      var v = s.target.t === 'none' ? null : E.tonightAlt(s.target, day, pl);
      if ((s.south && pl.lat > 0) || (s.north && pl.lat < 0) || (v && v.never)) st = '<span class="sk-pill no">' + bi(s.south ? 'Solo desde el hemisferio sur' : 'No se ve desde ' + pl.name[0], s.south ? 'Only from the southern hemisphere' : 'Not visible from ' + pl.name[1]) + '</span>';
      else if (!v) st = s.id === 'meteor' ? '<span class="sk-pill">' + bi('Cualquier noche despejada', 'Any clear night') + '</span>' : '<span class="sk-pill">' + bi('Lejos de las luces, sin Luna', 'Far from lights, no Moon') + '</span>';
      else if (v.best > 15 && !(s.target.t === 'planet' && A.planet(s.target.id, A.jd(now())).elong < 15)) st = '<span class="sk-pill yes">' + bi('Se ve esta noche', 'Up tonight') + '</span>';
      else st = '<span class="sk-pill no">' + bi('No esta noche', 'Not tonight') + '</span>';
      var status = e && e.ok ? '<span class="sk-done">' + Art.icon('check') + bi('¡Visto!', 'Seen!') + ' <small>' + esc(e.d) + '</small></span>' :
        e ? '<span class="sk-waiting">' + Art.icon('wait') + bi('Esperando', 'Waiting') + '</span>' :
        '<button type="button" class="sk-btn sk-saw" data-act="saw" data-id="' + s.id + '">' + bi('¡Lo vi!', 'I saw it!') + '</button>';
      return '<li class="sk-spotrow' + (e && e.ok ? ' done' : '') + '">' + Art.icon(s.icon, 'sk-ico-big') +
        '<div class="sk-spot-txt"><b>' + pair(s.name) + '</b><p>' + pair(s.how) + sayBtn(one(s.name) + '. ' + one(s.how)) + '</p>' + st + '</div>' +
        '<div class="sk-spot-act">' + status + (e && e.ok && e.n > 1 ? '<small>×' + e.n + '</small>' : '') + '</div></li>';
    }).join('') + '</ul>';
    h += '<p class="sk-note">' + Art.icon('eye') + ' ' + bi('Afuera, usa el modo observación: pantalla roja para no perder la vista nocturna. No gasta tiempo de pantalla.', 'Outside, use stargazing mode: a red screen so your eyes stay used to the dark. It does not use screen time.') + ' <a href="#gaze">' + bi('Abrir', 'Open') + '</a></p>';
    root.innerHTML = h;
  }
  function askPin(msgEs, msgEn) {
    if (typeof ZsDialog === 'undefined') return Promise.resolve(null);
    return ZsDialog.prompt({ title: tx('PIN de padres', 'Parent PIN'), message: tx(msgEs, msgEn), inputType: 'password', inputMode: 'numeric', confirmLabel: tx('Confirmar', 'Confirm'), cancelLabel: tx('Más tarde', 'Later') })
      .then(function(pin) {
        if (pin == null) return null;
        var want = typeof getParentPin === 'function' ? String(getParentPin()) : null;
        if (!want || String(pin).trim() !== want) {
          sfx('wrong');
          if (ZsDialog.alert) ZsDialog.alert({ title: tx('PIN incorrecto', 'Wrong PIN'), message: tx('Ese PIN no coincide. No se cambió nada.', 'That PIN did not match. Nothing was changed.') });
          return false;
        }
        return true;
      });
  }
  function saw(id) {
    var s = D.spot(id); if (!s) return;
    askPin('Un adulto que lo vio contigo escribe el PIN para confirmar: «' + s.name[0] + '».', 'A grown-up who saw it with you types the PIN to confirm: "' + s.name[1] + '".').then(function(ok) {
      var before = starCount(), e = data.spotted[id];
      if (ok === true) {
        data.spotted[id] = { d: E.localDay(now(), place().tz), place: data.place, ok: 1, n: (e && e.n || 0) + 1 };
        logAct('🔭', 'Spotted ' + s.name[1] + ' in the real sky (confirmed by a parent)');
        commit(before); sfx('cheer');
      } else if (ok === null && !e) {
        data.spotted[id] = { d: E.localDay(now(), place().tz), place: data.place, ok: 0, n: 0 };
        _save();
        toast(tx('Guardado. Un adulto lo puede confirmar después.', 'Saved. A grown-up can confirm it later.'));
      }
      viewSpot();
    });
  }
  function confirmAll() {
    var pend = Object.keys(data.spotted).filter(function(k) { return data.spotted[k] && !data.spotted[k].ok; });
    if (!pend.length) return;
    askPin('Para confirmar lo que vio: ' + pend.map(function(k) { var s = D.spot(k); return s ? s.name[0] : k; }).join(', ') + '.', 'To confirm what was seen: ' + pend.map(function(k) { var s = D.spot(k); return s ? s.name[1] : k; }).join(', ') + '.').then(function(ok) {
      if (ok !== true) return;
      var before = starCount();
      pend.forEach(function(k) { var e = data.spotted[k]; e.ok = 1; e.n = (e.n || 0) + 1; var s = D.spot(k); logAct('🔭', 'Spotted ' + (s ? s.name[1] : k) + ' in the real sky (confirmed by a parent)'); });
      commit(before); sfx('cheer');
      viewSpot();
    });
  }

  // ---------------- Chile ----------------
  function viewChile() {
    var sant = D.PLACES.chile, home = D.PLACES.home;
    var h = head(bi('El cielo de Chile', 'The sky of Chile'), bi('Algunos de los mejores cielos del mundo para mirar estrellas.', 'Some of the best skies in the world for looking at stars.'), 'home');
    h += '<section class="sk-box sk-chile-top">' +
      '<p>' + bi('Desde Chile se ven cosas que desde California no se ven nunca: la Cruz del Sur, Alfa Centauri y las Nubes de Magallanes, dos galaxias vecinas.', 'From Chile you can see things never seen from California: the Southern Cross, Alpha Centauri and the Magellanic Clouds, two neighbouring galaxies.') + '</p>' +
      '<button type="button" class="sk-btn sk-btn-big" data-act="chilemap">' + Art.icon('chile') + bi('Ver el cielo de Chile esta noche', 'See Chile\'s sky tonight') + '</button>' +
      '<div class="sk-southrow">' + ['cru', 'cen', 'car'].map(function(id) { var c = D.constellation(id); return '<a class="sk-ccard" href="#const/' + id + '">' + constSvg(c) + '<b>' + pair(c.name) + '</b></a>'; }).join('') + '</div></section>';
    h += '<section class="sk-box"><h2>' + bi('¿Por qué hay tantos telescopios en Chile?', 'Why are there so many telescopes in Chile?') + '</h2><ul class="sk-why">' +
      D.WHY_CHILE.map(function(w) { return '<li>' + pair(w) + '</li>'; }).join('') + '</ul></section>';
    h += '<h2 class="sk-h2">' + bi('Observatorios', 'Observatories') + '</h2><div class="sk-obs">';
    D.OBSERVATORIES.forEach(function(o) {
      var from = o.home ? home : sant, km = E.distanceKm(from.lat, from.lon, o.lat, o.lon);
      h += '<article class="sk-obscard">' + Art.observatory(o.art) + '<div class="sk-obs-txt"><h3>' + pair(o.name) + '</h3>' +
        '<p class="sk-small">' + pair(o.place) + '</p>' +
        '<p class="sk-obs-nums"><span>' + bi('Altura', 'Height') + ' <b>' + big(o.alt) + ' m</b></span>' +
        (little() ? '' : '<span>' + (o.home ? bi('Desde Santa Clara', 'From Santa Clara') : bi('Desde Santiago', 'From Santiago')) + ' <b>' + big(Math.round(km / 10) * 10) + ' km</b></span>') + '</p>' +
        '<ul>' + o.facts.slice(0, little() ? 1 : 9).map(function(f) { return '<li>' + pair(f) + '</li>'; }).join('') + '</ul></div></article>';
    });
    h += '</div>';
    h += '<h2 class="sk-h2">' + bi('El cielo de los Andes y de los mapuche', 'The sky of the Andes and the Mapuche') + '</h2><div class="sk-andean">' +
      D.ANDEAN.map(function(a) { return '<article class="sk-box"><h3>' + pair(a.name) + '</h3><p>' + pair(a.text) + sayBtn(one(a.text)) + '</p></article>'; }).join('') + '</div>';
    h += '<p class="sk-small sk-note">' + bi('Las distancias son en línea recta, calculadas en este aparato.', 'Distances are straight-line, computed on this device.') + '</p>';
    root.innerHTML = h;
  }

  // ---------------- seasons ----------------
  function viewSeasons() {
    var n0 = now(), zp = A.zoneParts(n0, D.PLACES.home.tz);
    if (seasonDay == null) seasonDay = Math.round((Date.UTC(zp.y, zp.m - 1, zp.d) - Date.UTC(zp.y, 0, 1)) / 86400000);
    var date = new Date(Date.UTC(zp.y, 0, 1, 20) + seasonDay * 86400000), j = A.jd(date), sun = A.sun(j);
    var label = new Intl.DateTimeFormat(isEs() ? 'es-CL' : 'en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' }).format(date);
    var places = [D.PLACES.home, D.PLACES.chile].map(function(p) {
      return { p: p, noon: A.noonAltitude(p.lat, sun.dec), hours: A.dayLength(p.lat, sun.dec), summer: (p.lat > 0) === (sun.dec > 0) };
    });
    var mon = isEs() ? ['sep', 'dic', 'mar', 'jun'] : ['Sep', 'Dec', 'Mar', 'Jun'];
    var h = head(bi('Por qué hay estaciones', 'Why there are seasons'), bi('La Tierra está inclinada.', 'Earth is tilted.'), 'home');
    h += '<section class="sk-box sk-seasons">' +
      Art.seasons({ lon: A.earthLon(j), labels: mon, aria: tx('La Tierra alrededor del Sol con su eje inclinado', 'Earth around the Sun with its tilted axis'), note: tx('No está a escala. El eje apunta siempre a la estrella Polar.', 'Not to scale. The axis always points at Polaris.') }) +
      '<label class="sk-slider"><span>' + esc(label) + '</span><input type="range" id="sk-season" min="0" max="364" value="' + seasonDay + '" aria-label="' + esc(tx('Día del año', 'Day of the year')) + '"></label>' +
      '<div class="sk-seasonrow">' + places.map(function(x) {
        return '<div class="sk-seasoncard"><h3>' + pair(x.p.name) + '</h3>' + Art.noonSun(x.noon, { aria: tx('Altura del Sol al mediodía', 'Height of the noon Sun') }) +
          '<p>' + bi('Sol al mediodía', 'Noon Sun') + ': <b>' + Math.round(x.noon) + '°</b></p><p>' + bi('Horas de luz', 'Hours of daylight') + ': <b>' + num(x.hours, 1) + ' h</b></p>' +
          '<p class="sk-pill ' + (x.summer ? 'yes' : 'no') + '">' + (Math.abs(sun.dec) < 4 ? bi('Equinoccio cerca', 'Near an equinox') : x.summer ? bi('Mitad de verano del año', 'Summer half of the year') : bi('Mitad de invierno del año', 'Winter half of the year')) + '</p></div>';
      }).join('') + '</div>' +
      '<p>' + bi('El eje de la Tierra está inclinado 23,4°. En junio el hemisferio norte se inclina hacia el Sol: allí el Sol sube más y los días son largos (verano), mientras en Chile el Sol va bajo y los días son cortos (invierno). En diciembre es al revés.', 'Earth\'s axis is tilted 23.4°. In June the northern half leans toward the Sun: there the Sun climbs higher and days are long (summer), while in Chile the Sun stays low and days are short (winter). In December it is the other way round.') + '</p>' +
      (older() ? '<p>' + bi('No es la distancia: la Tierra está más cerca del Sol a principios de enero (unos 147 millones de km) que en julio (unos 152 millones de km), y enero es invierno en California.', 'It is not the distance: Earth is closest to the Sun in early January (about 147 million km) and farthest in July (about 152 million km), and January is winter in California.') + '</p>' +
        '<p class="sk-small">' + bi('Altura del Sol al mediodía = 90° − |latitud − declinación del Sol|. Hoy la declinación del Sol es ', 'Noon Sun height = 90° − |latitude − the Sun\'s declination|. The Sun\'s declination on this day is ') + '<b>' + num(sun.dec, 1) + '°</b>.</p>' : '') +
      '</section>';
    root.innerHTML = h;
  }

  // ---------------- quizzes ----------------
  function quizzes() { return D.QUIZZES.filter(function(q) { return q.tiers.indexOf(tier) >= 0; }); }
  function viewQuizList() {
    var h = head(bi('Desafíos', 'Quizzes'), bi('Hasta 3 estrellas por desafío.', 'Up to 3 stars for each quiz.'), 'home');
    h += '<div class="sk-qlist">' + quizzes().map(function(q) {
      var b = data.quiz[q.id] | 0;
      return '<a class="sk-qcard" href="#quiz/' + q.id + '">' + Art.icon(q.id === 'moon' ? 'moon' : q.id === 'seasons' ? 'seasons' : q.id === 'chile' ? 'chile' : 'star', 'sk-ico-big') +
        '<b>' + pair(q.name) + '</b><span class="sk-qbest">' + '★★★'.slice(0, b) + '<span class="sk-dimstar">' + '★★★'.slice(0, 3 - b) + '</span></span></a>';
    }).join('') + '</div>';
    root.innerHTML = h;
  }
  function viewQuiz(id) {
    var qz = D.quiz(id);
    if (!qz || qz.tiers.indexOf(tier) < 0) { location.hash = 'quiz'; return; }
    if (!quizS || quizS.id !== id || quizS.over) quizS = { id: id, qs: E.pickQuestions(qz, tier, little() ? 4 : 6), k: 0, right: 0, answered: -1, over: false };
    renderQuiz();
  }
  function renderQuiz() {
    var qz = D.quiz(quizS.id), h = head(pair(qz.name), '', 'quiz');
    if (quizS.over) {
      var got = E.quizStars(quizS.right, quizS.qs.length);
      h += '<section class="sk-box sk-qend"><h2>' + bi(quizS.right + ' de ' + quizS.qs.length + ' correctas', quizS.right + ' of ' + quizS.qs.length + ' right') + '</h2>' +
        '<p class="sk-qbest big">' + '★★★'.slice(0, got) + '<span class="sk-dimstar">' + '★★★'.slice(0, 3 - got) + '</span></p>' +
        '<button type="button" class="sk-btn sk-btn-big" data-act="qagain">' + bi('Jugar otra vez', 'Play again') + '</button> <a class="sk-btn" href="#quiz">' + bi('Otros desafíos', 'Other quizzes') + '</a></section>';
      root.innerHTML = h;
      return;
    }
    var q = quizS.qs[quizS.k], south = E.south(place());
    h += '<p class="sk-qcount">' + (quizS.k + 1) + ' / ' + quizS.qs.length + '</p>';
    h += '<section class="sk-box sk-quiz">' + (q.moon != null ? '<div class="sk-qart sk-night">' + Art.moon(q.moon, 150, { south: false }) + '</div>' : '') +
      '<p class="sk-qtext">' + pair(q.q) + '</p><div class="sk-qopts">' + q.answers.map(function(a, i) {
        var cls = quizS.answered < 0 ? '' : i === q.right ? ' right' : i === quizS.answered ? ' wrong' : '';
        return '<button type="button" class="sk-qopt' + cls + '" data-act="answer" data-id="' + i + '"' + (quizS.answered >= 0 ? ' disabled' : '') + '>' + pair(a) + '</button>';
      }).join('') + '</div>' +
      (quizS.answered >= 0 ? '<p class="sk-qfb">' + (quizS.answered === q.right ? Art.icon('check') + bi('¡Correcto!', 'Right!') : bi('La respuesta es: ' + q.answers[q.right][0], 'The answer is: ' + q.answers[q.right][1])) + '</p>' +
        '<button type="button" class="sk-btn sk-btn-big" data-act="qnext">' + (quizS.k + 1 < quizS.qs.length ? bi('Siguiente', 'Next') : bi('Ver resultado', 'See the result')) + '</button>' : '') +
      '</section>';
    void south;
    root.innerHTML = h;
  }
  function answer(i) {
    if (!quizS || quizS.answered >= 0) return;
    var q = quizS.qs[quizS.k];
    quizS.answered = i;
    if (i === q.right) { quizS.right++; sfx('correct'); } else sfx('wrong');
    renderQuiz();
  }
  function nextQ() {
    quizS.k++; quizS.answered = -1;
    if (quizS.k >= quizS.qs.length) {
      quizS.over = true;
      var got = E.quizStars(quizS.right, quizS.qs.length), before = starCount(), qz = D.quiz(quizS.id);
      if (got > (data.quiz[quizS.id] | 0)) data.quiz[quizS.id] = got;
      logAct('🌙', qz.name[1] + ' quiz: ' + quizS.right + '/' + quizS.qs.length);
      commit(before);
      if (got === 3) sfx('cheer');
    }
    renderQuiz();
    if (typeof ZsSpeak !== 'undefined' && ZsSpeak.scan) { try { ZsSpeak.scan(); } catch (e) {} }
  }

  // ---------------- stargazing mode ----------------
  // The place you are really standing in: Chile when this device's
  // clock is set to Chile, otherwise home.
  function gazePlace() {
    var tz = '';
    try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch (e) {}
    return tz === D.PLACES.chile.tz ? D.PLACES.chile : D.PLACES.home;
  }
  function viewGaze() {
    var pl = gazePlace(), n0 = now(), sunAlt = A.sunAlt(A.jd(n0), pl.lat, pl.lon);
    if (sunAlt > -6) {
      var nt = E.night(E.nightOf(n0, pl), pl), at = nt.sunset != null ? fmtTime(nt.sunset + 25 / 1440, pl) : '';
      root.innerHTML = head(bi('Modo observación', 'Stargazing mode'), '', 'home') +
        '<section class="sk-box"><p>' + Art.icon('eye') + bi('El modo observación se abre cuando ya está oscuro afuera' + (at ? ': hoy después de las ' + at : '') + '.', 'Stargazing mode opens once it is dark outside' + (at ? ': today after ' + at : '') + '.') + '</p>' +
        '<p>' + bi('Mientras tanto, prepara la noche en el mapa del cielo.', 'Meanwhile, plan the night on the sky map.') + '</p><a class="sk-btn sk-btn-big" href="#sky">' + Art.icon('map') + bi('Mapa del cielo', 'Sky map') + '</a></section>';
      return;
    }
    var today = E.localDay(n0, pl.tz), used = data.gaze[today] | 0;
    var free = data.gazeFree !== false && used < E.GAZE_FREE_MAX;
    gazeS = { place: pl, free: free, timer: null, day: today };
    document.body.classList.add('sk-gazing');
    root.innerHTML = '<section class="sk-gaze" aria-label="' + esc(tx('Modo observación', 'Stargazing mode')) + '">' +
      '<div class="sk-gaze-top"><a class="sk-gaze-x" href="#home" aria-label="' + esc(tx('Salir', 'Exit')) + '">✕</a>' +
      '<span id="sk-gaze-msg"></span></div>' +
      '<canvas id="sk-gcanvas" class="sk-canvas" role="img" aria-label="' + esc(tx('Mapa del cielo en rojo', 'Red sky map')) + '"></canvas>' +
      '<div class="sk-facing sk-gaze-face" role="group" aria-label="' + esc(tx('Miro hacia', 'I am facing')) + '">' +
      ['N', 'E', 'S', 'W'].map(function(f) { var lab = isEs() && f === 'W' ? 'O' : f; return '<button type="button" class="sk-face' + (data.facing === f ? ' on' : '') + '" data-act="gface" data-id="' + f + '">' + lab + '</button>'; }).join('') + '</div>' +
      '<p class="sk-gaze-tip">' + bi('La luz roja no te encandila: tus ojos siguen acostumbrados a la oscuridad (tardan unos 20 minutos).', 'Red light does not dazzle you: your eyes stay used to the dark (that takes about 20 minutes).') + '</p></section>';
    if (free && typeof TimerManager !== 'undefined' && TimerManager.pause) { try { TimerManager.pause(); } catch (e) {} }
    drawGaze();
    gazeS.timer = setInterval(function() {
      if (document.hidden) return;
      data.gaze[gazeS.day] = (data.gaze[gazeS.day] | 0) + 1;
      _save();
      if (gazeS.free && data.gaze[gazeS.day] >= E.GAZE_FREE_MAX) {
        gazeS.free = false;
        if (typeof TimerManager !== 'undefined' && TimerManager.start) { try { TimerManager.start(); } catch (e) {} }
      }
      drawGaze();
    }, 60000);
    logAct('🔴', 'Opened stargazing mode outside');
  }
  function drawGaze() {
    var c = document.getElementById('sk-gcanvas'); if (!c || !gazeS) return;
    var size = Math.min(window.innerWidth - 16, window.innerHeight - 170, 700);
    size = Math.max(240, size);
    c.style.width = size + 'px'; c.style.height = size + 'px';
    var sc = E.scene(now(), gazeS.place, { milky: true });
    Art.chart(c, sc, { size: size, facing: data.facing, tier: tier, red: true, lang: isEs() ? 'es' : 'en', names: { moon: tx('Luna', 'Moon'), planets: planetNames() }, figNames: figNames(), starNames: starNames() });
    var m = document.getElementById('sk-gaze-msg');
    var used = data.gaze[gazeS.day] | 0;
    if (m) m.textContent = (gazeS.free ? tx('No gasta tiempo de pantalla', 'Not using screen time') + ' · ' + used + ' / ' + E.GAZE_FREE_MAX + ' min' :
      data.gazeFree === false ? tx('Cuenta como tiempo de pantalla (lo decidió un adulto)', 'Counts as screen time (a grown-up chose this)') : tx('Ya pasaron los ' + E.GAZE_FREE_MAX + ' minutos libres de esta noche', 'Tonight\'s ' + E.GAZE_FREE_MAX + ' free minutes are used up')) + ' · ' + gazeS.place.short[L()];
  }
  function leaveGaze() {
    if (!gazeS) return;
    if (gazeS.timer) clearInterval(gazeS.timer);
    if (gazeS.free && typeof TimerManager !== 'undefined' && TimerManager.start) { try { TimerManager.start(); } catch (e) {} }
    document.body.classList.remove('sk-gazing');
    ZsCanvasRelease('sk-gcanvas');
    gazeS = null;
  }
  function ZsCanvasRelease(id) { var c = document.getElementById(id); if (c && typeof ZsCanvas !== 'undefined') ZsCanvas.release(c); }

  // ---------------- parents ----------------
  function viewParents() {
    var today = E.localDay(now(), gazePlace().tz);
    var h = head(bi('Para padres', 'For parents'), '', 'home', '');
    h += '<section class="sk-box"><h2>' + bi('Modo observación y tiempo de pantalla', 'Stargazing mode and screen time') + '</h2>' +
      '<p>' + bi('El modo observación (mapa rojo, solo cuando ya está oscuro) no gasta el tiempo de pantalla diario, hasta ' + E.GAZE_FREE_MAX + ' minutos por noche, porque se usa afuera mirando el cielo. El resto de la app cuenta como siempre.', 'Stargazing mode (a red map, only once it is dark) does not use the daily screen time, up to ' + E.GAZE_FREE_MAX + ' minutes a night, because it is used outside looking at the sky. The rest of the app counts as usual.') + '</p>' +
      '<p>' + bi('Esta noche', 'Tonight') + ': <b>' + (data.gaze[today] | 0) + ' min</b></p>' +
      '<p>' + bi('Ahora', 'Now') + ': <b>' + (data.gazeFree !== false ? bi('no cuenta', 'does not count') : bi('cuenta como tiempo de pantalla', 'counts as screen time')) + '</b></p>' +
      '<button type="button" class="sk-btn" data-act="gazefree">' + (data.gazeFree !== false ? bi('Que cuente como tiempo de pantalla', 'Make it count as screen time') : bi('Que no cuente (hasta ' + E.GAZE_FREE_MAX + ' min)', 'Make it free (up to ' + E.GAZE_FREE_MAX + ' min)')) + '</button></section>' +
      '<section class="sk-box"><h2>' + bi('«¿Lo viste esta noche?»', '"Spotted it tonight?"') + '</h2><p>' + bi('Cada cosa vista en el cielo de verdad vale 2 estrellas cuando un adulto la confirma con el PIN. Si no hay un adulto a mano, queda «esperando» hasta que alguien la confirme.', 'Each thing seen in the real sky is worth 2 stars once a grown-up confirms it with the PIN. If no grown-up is at hand, it waits until someone confirms it.') + '</p></section>';
    root.innerHTML = h;
  }
  function toggleGazeFree() {
    askPin('Escribe el PIN para cambiar este ajuste.', 'Type the PIN to change this setting.').then(function(ok) {
      if (ok !== true) return;
      data.gazeFree = data.gazeFree === false;
      _save(); viewParents();
    });
  }

  // ---------------- routing and events ----------------
  function leave() {
    if (gazeS && current.view !== 'gaze') leaveGaze();
    if (root) { try { ZsCanvasRelease('sk-canvas'); } catch (e) {} }
  }
  function route() {
    if (typeof ZsSpeak !== 'undefined' && ZsSpeak.stop) { try { ZsSpeak.stop(); } catch (e) {} }
    var parts = (location.hash || '#home').slice(1).split('/'), v = parts[0] || 'home', id = decodeURIComponent(parts[1] || '');
    var prev = current.view;
    current = { view: v, id: id };
    if (prev === 'gaze' && v !== 'gaze') leaveGaze();
    leave();
    if (v === 'sky') viewSky();
    else if (v === 'const' && id) viewConst(id);
    else if (v === 'const') viewConstList();
    else if (v === 'moon') viewMoon();
    else if (v === 'planets') viewPlanets();
    else if (v === 'spot') viewSpot();
    else if (v === 'chile') viewChile();
    else if (v === 'seasons') viewSeasons();
    else if (v === 'quiz' && id) viewQuiz(id);
    else if (v === 'quiz') viewQuizList();
    else if (v === 'gaze') viewGaze();
    else if (v === 'parents') viewParents();
    else { current.view = 'home'; viewHome(); }
    var h1 = root.querySelector('h1');
    if (h1 && route.moved) { try { h1.focus({ preventScroll: true }); } catch (e) {} }
    route.moved = true;
    window.scrollTo(0, 0);
    if (typeof ZsSpeak !== 'undefined' && ZsSpeak.scan) { try { ZsSpeak.scan(); } catch (e) {} }
  }
  function rerender() {
    if (current.view === 'sky') { mapS.sel = null; viewSky(); }
    else route();
  }
  function onClick(e) {
    var b = e.target.closest('[data-act]');
    if (!b || !root.contains(b) || b.disabled) return;
    var act = b.getAttribute('data-act'), id = b.getAttribute('data-id');
    switch (act) {
      case 'place':
        if (data.place !== id) { data.place = id; mapS.t = null; mapS.game = null; mapS.highlight = null; _save(); }
        rerender(); break;
      case 'now': mapS.t = now(); mapS.night = E.nightOf(mapS.t, place()); mapS.sel = null; viewSky(); break;
      case 'face': data.facing = id; _save(); mapS.sel = null; viewSky(); break;
      case 'gface': data.facing = id; _save(); Array.prototype.forEach.call(root.querySelectorAll('.sk-face'), function(x) { x.classList.toggle('on', x === b); }); drawGaze(); break;
      case 'day': {
        var nd = E.addDays(mapNight(), +id), pl = place(), q = nd.split('-');
        var cur = A.zoneParts(mapS.t, pl.tz);
        var keep = cur.h < 12 ? A.zoned(+q[0], +q[1], +q[2] + 1, cur.h, cur.min, pl.tz) : A.zoned(+q[0], +q[1], +q[2], cur.h, cur.min, pl.tz);
        mapS.t = keep; mapS.night = nd; mapS.sel = null; viewSky(); break;
      }
      case 'game':
        if (current.view !== 'sky') { mapS.game = null; mapS.pendingGame = id; return; }
        startGame(id); break;
      case 'gameoff': mapS.game = null; var g = document.getElementById('sk-game'); if (g) g.innerHTML = ''; drawMap(); break;
      case 'showmap': mapS.highlight = id; mapS.game = null; mapS.sel = null; location.hash = 'sky'; break;
      case 'cfilter': constFilter = id; viewConstList(); break;
      case 'mmonth': {
        var m = moonMonth.m + (+id), y = moonMonth.y;
        if (m < 1) { m = 12; y--; } if (m > 12) { m = 1; y++; }
        moonMonth = { y: y, m: m }; viewMoon(); break;
      }
      case 'saw': saw(id); break;
      case 'confirmall': confirmAll(); break;
      case 'chilemap': data.place = 'chile'; mapS.t = null; _save(); location.hash = 'sky'; break;
      case 'answer': answer(+id); break;
      case 'qnext': nextQ(); break;
      case 'qagain': quizS = null; viewQuiz(current.id); break;
      case 'gazefree': toggleGazeFree(); break;
    }
  }
  function onInput(e) {
    var t = e.target;
    if (t.id === 'sk-time') {
      var pl = place(), q = mapNight().split('-');
      mapS.t = new Date(A.zoned(+q[0], +q[1], +q[2], 18, 0, pl.tz).getTime() + (+t.value) * 60000);
      mapS.sel = null;
      drawMap();
    } else if (t.id === 'sk-season') {
      seasonDay = +t.value; viewSeasons();
      var s = document.getElementById('sk-season'); if (s) s.focus();
    }
  }
  var _rs = null;
  function onResize() {
    clearTimeout(_rs);
    _rs = setTimeout(function() { if (current.view === 'sky') drawMap(); else if (current.view === 'gaze') drawGaze(); }, 150);
  }

  function init() {
    root = document.getElementById('sk-wrap');
    if (!root) return;
    user = typeof getActiveUser === 'function' ? getActiveUser() : null;
    tier = typeof getAgeTier === 'function' ? getAgeTier(user && user.age) : 'intermediate';
    data = _load();
    document.documentElement.lang = isEs() ? 'es' : 'en';
    root.addEventListener('click', function(e) {
      var a = e.target.closest('a[data-act="game"]');
      if (a) { mapS.pendingGame = a.getAttribute('data-id'); return; }
      onClick(e);
    });
    root.addEventListener('input', onInput);
    window.addEventListener('hashchange', function() {
      route();
      if (current.view === 'sky' && mapS.pendingGame) { var k = mapS.pendingGame; mapS.pendingGame = null; startGame(k); }
    });
    window.addEventListener('resize', onResize);
    window.addEventListener('storage', function(ev) { if (ev.key === _key()) { data = _load(); if (current.view !== 'gaze' && current.view !== 'sky' && current.view !== 'quiz') route(); } });
    if (typeof ZsSpeak !== 'undefined' && ZsSpeak.watch) { try { ZsSpeak.watch({ group: '.sk-qopts', choice: '.sk-qopt', prompt: '.sk-qtext' }); } catch (e) {} }
    route.moved = false;
    route();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();

  return {
    reload: function() { data = _load(); route(); },
    state: function() { return { view: current.view, id: current.id, tier: tier, data: JSON.parse(JSON.stringify(data)), stars: starCount(), game: mapS.game ? JSON.parse(JSON.stringify(mapS.game)) : null, quiz: quizS && !quizS.over ? { k: quizS.k, n: quizS.qs.length, right: quizS.qs[quizS.k].right } : null, gaze: gazeS ? { free: gazeS.free, place: gazeS.place.id } : null }; },
    // for tests: where an object is on the map canvas (CSS pixels)
    mapPoint: function(kind, id) {
      var H = mapS.hits; if (!H) return null;
      if (kind === 'const') {
        // the spot on its lines farthest from any star, planet or the Moon
        var best = null, bd = -Infinity;
        (H.figs[id] || []).forEach(function(s) {
          for (var t = 0.2; t <= 0.81; t += 0.1) {
            var x = s[0] + (s[2] - s[0]) * t, y = s[1] + (s[3] - s[1]) * t, m = 1e9;
            if (x < 0 || y < 0 || x > H.size || y > H.size) continue;
            H.objs.forEach(function(o) { m = Math.min(m, Math.sqrt((o.x - x) * (o.x - x) + (o.y - y) * (o.y - y)) - Math.max(o.r, 26)); });
            if (m > bd) { bd = m; best = { x: x, y: y }; }
          }
        });
        return best;
      }
      for (var i = 0; i < H.objs.length; i++) if (H.objs[i].kind === kind && H.objs[i].id === id) return { x: H.objs[i].x, y: H.objs[i].y };
      return null;
    }
  };
})();
if (typeof window !== 'undefined') window.SkyExplorer = SkyExplorer;
