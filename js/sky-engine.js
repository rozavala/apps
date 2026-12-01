/* ================================================================
   SKY EXPLORER — the rules, with no page in them (js/sky-engine.js)

   Builds what the sky looks like at a moment and a place (a "scene"
   of altitudes and azimuths), works out "tonight" (sunset, dark, dawn)
   in that place's own clock, what can be seen tonight and how high
   it gets, the brightest thing in the sky, a month of Moon phases,
   and the kid's saved data (cleaning and the star rule).

   A kid's blob (zs_sky_<kid>), fields only ever added:
     v: 1
     spotted: { <spotId>: { d: 'YYYY-MM-DD', place: 'home'|'chile',
                ok: 1 (a parent confirmed) | 0 (waiting), n: times } }
     found:   { <constellationId>: 'YYYY-MM-DD' }   found on the map
     bright:  { 'YYYY-MM-DD': 1 }   "tap the brightest" solved that night
     quiz:    { <quizId>: best 0..3 }
     place: 'home'|'chile', facing: 'N'|'E'|'S'|'W'
     gazeFree: true|false  (parent setting: stargazing mode does not
               use screen time), gaze: { 'YYYY-MM-DD': minutes }

   Depends on SkyAstro, SkyStars, SkyData (globals in the page,
   require() in the unit tests).
   ================================================================ */
var SkyEngine = (function(A, S, D) {
  'use strict';

  var GAZE_FREE_MAX = 90;   // minutes a night that stargazing mode does not count

  // ---------------- stars, precessed once per day ----------------
  var _prec = { day: null, ra: null, dec: null };
  function starsOfDate(j) {
    var day = Math.floor(j);
    if (_prec.day === day) return _prec;
    var P = A.precessAngles(j), n = S.N, ra = new Float64Array(n), dec = new Float64Array(n);
    for (var i = 0; i < n; i++) {
      var p = A.precess(S.D[i * 4], S.D[i * 4 + 1], j, P);
      ra[i] = p.ra; dec[i] = p.dec;
    }
    _prec = { day: day, ra: ra, dec: dec };
    return _prec;
  }
  function star(i) { return { ra: S.D[i * 4], dec: S.D[i * 4 + 1], mag: S.D[i * 4 + 2], bv: S.D[i * 4 + 3] }; }
  function starIndex(name) { var k = S.K[name]; return k == null ? -1 : k; }

  // Galactic coordinates (l, b) → J2000 equatorial, for the Milky Way band.
  function galToEq(l, b) {
    var R = A.RAD, ra0 = 192.85948 * R, dec0 = 27.12825 * R, l0 = 122.93192 * R;
    l *= R; b *= R;
    var sd = Math.sin(b) * Math.sin(dec0) + Math.cos(b) * Math.cos(dec0) * Math.cos(l0 - l);
    var dec = Math.asin(sd);
    var y = Math.cos(b) * Math.sin(l0 - l);
    var x = Math.sin(b) * Math.cos(dec0) - Math.cos(b) * Math.sin(dec0) * Math.cos(l0 - l);
    return { ra: A.norm((ra0 + Math.atan2(y, x)) / R), dec: dec / R };
  }

  // Unit-vector average of a figure's stars (J2000), for "where is it".
  var _centers = {};
  function center(c) {
    if (_centers[c.id]) return _centers[c.id];
    var x = 0, y = 0, z = 0, n = 0, seen = {};
    c.lines.forEach(function(l) { l.forEach(function(k) {
      if (seen[k]) return; seen[k] = 1;
      var i = starIndex(k); if (i < 0) return;
      var s = star(i), R = A.RAD;
      x += Math.cos(s.dec * R) * Math.cos(s.ra * R); y += Math.cos(s.dec * R) * Math.sin(s.ra * R); z += Math.sin(s.dec * R); n++;
    }); });
    var r = Math.sqrt(x * x + y * y + z * z) || 1;
    return (_centers[c.id] = { ra: A.norm(Math.atan2(y, x) * A.DEG), dec: Math.asin(z / r) * A.DEG, n: n });
  }

  // ---------------- a scene ----------------
  // Everything above (or just below) the horizon at date for place.
  // minAlt: how far below the horizon to keep (lines that cross it).
  function scene(date, place, opts) {
    opts = opts || {};
    var j = A.jd(date), L = A.lst(j, place.lon), lat = place.lat, minAlt = opts.minAlt == null ? -3 : opts.minAlt;
    var P = starsOfDate(j), hz = A.toHorizontal;
    var stars = [], at = {};
    for (var i = 0; i < S.N; i++) {
      var h = hz(P.ra[i], P.dec[i], lat, L);
      at[i] = h;
      if (h.alt >= minAlt) stars.push({ i: i, alt: h.alt, az: h.az, mag: S.D[i * 4 + 2], bv: S.D[i * 4 + 3] });
    }
    var figures = D.CONSTELLATIONS.map(function(c) {
      var segs = [], up = 0, tot = 0;
      c.lines.forEach(function(l) {
        for (var k = 1; k < l.length; k++) {
          var a = at[starIndex(l[k - 1])], b = at[starIndex(l[k])];
          if (!a || !b) continue;
          tot++;
          if (a.alt > 0 && b.alt > 0) up++;
          if (a.alt > minAlt || b.alt > minAlt) segs.push([a, b]);
        }
      });
      var cc = center(c), cp = A.precess(cc.ra, cc.dec, j), ch = hz(cp.ra, cp.dec, lat, L);
      return { id: c.id, segs: segs, up: tot ? up / tot : 0, alt: ch.alt, az: ch.az };
    });
    var planets = A.PLANETS.slice(0, 5).map(function(name) {
      var p = A.planet(name, j), h = hz(p.ra, p.dec, lat, L);
      return { id: name, alt: h.alt, az: h.az, mag: p.mag, ra: p.ra, dec: p.dec, dist: p.dist, elong: p.elong, east: p.east };
    });
    var s = A.sun(j), sh = hz(s.ra, s.dec, lat, L);
    var m = A.moon(j), mh = A.moonHorizontal(j, lat, place.lon), ph = A.moonPhase(j);
    var deep = D.DEEP.map(function(o) {
      var p = A.precess(o.ra, o.dec, j), h = hz(p.ra, p.dec, lat, L);
      return { id: o.id, alt: h.alt, az: h.az, r: o.r, kind: o.kind, mag: o.mag };
    });
    var milky = [];
    if (opts.milky !== false) {
      for (var l = 0; l < 360; l += 4) {
        var g = galToEq(l, 0), gp = A.precess(g.ra, g.dec, j), gh = hz(gp.ra, gp.dec, lat, L);
        // the band is brightest toward the centre (l = 0, in Sagittarius)
        milky.push({ alt: gh.alt, az: gh.az, w: 0.55 + 0.45 * Math.cos(l * A.RAD) });
      }
    }
    return {
      j: j, date: date, place: place.id, lat: lat, lon: place.lon, lst: L,
      sun: { alt: sh.alt, az: sh.az, ra: s.ra, dec: s.dec },
      moon: { alt: mh.alt, az: mh.az, ra: m.ra, dec: m.dec, phase: ph },
      state: sh.alt > -0.833 ? 'day' : sh.alt > -12 ? 'twilight' : 'dark',
      stars: stars, figures: figures, planets: planets, deep: deep, milky: milky
    };
  }

  // ---------------- tonight ----------------
  function dayStr(p) { return p.y + '-' + String(p.m).padStart(2, '0') + '-' + String(p.d).padStart(2, '0'); }
  function localDay(date, tz) { return dayStr(A.zoneParts(date, tz)); }
  function addDays(s, n) { var p = s.split('-'); var d = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2] + n)); return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0') + '-' + String(d.getUTCDate()).padStart(2, '0'); }

  // The evening whose night it is: before 6 in the morning it is still
  // last night.
  function nightOf(date, place) {
    var p = A.zoneParts(date, place.tz);
    return p.h < 6 ? addDays(dayStr(p), -1) : dayStr(p);
  }
  // Sunset, dark (Sun 12° down), dawn and sunrise for the night that
  // starts on the evening of day ('YYYY-MM-DD', local to place).
  function night(day, place) {
    var q = day.split('-');
    var noon = A.jd(A.zoned(+q[0], +q[1], +q[2], 12, 0, place.tz));
    var alt = function(j) { return A.sunAlt(j, place.lat, place.lon); };
    var set = A.riseSet(alt, noon, -0.833).set, rise = A.riseSet(alt, noon, -0.833).rise;
    var dark = A.riseSet(alt, noon, -12);
    return {
      day: day, noon: noon,
      sunset: set, sunrise: rise,           // rise: the next morning (within 24 h of noon)
      dark: dark.set, dawn: dark.rise,      // null in summer far north/south (never fully dark)
      start: dark.set || set || noon + 0.33, end: dark.rise || rise || noon + 0.75
    };
  }
  // A good default moment to show: now if it is dark, else 9 pm
  // tonight (or once it is dark, if that is later).
  function defaultTime(now, place) {
    var j = A.jd(now);
    if (A.sunAlt(j, place.lat, place.lon) < -12) return now;
    var day = nightOf(now, place), q = day.split('-');
    var nine = A.zoned(+q[0], +q[1], +q[2], 21, 0, place.tz);
    var n = night(day, place);
    if (n.dark && A.jd(nine) < n.dark) return new Date(A.toDate(n.dark).getTime() + 15 * 60000);
    return nine;
  }

  // Equatorial position (of date) of a checklist/visibility target.
  function targetPos(t, j) {
    if (!t) return null;
    if (t.t === 'moon') { var m = A.moon(j); return { ra: m.ra, dec: m.dec, moon: true }; }
    if (t.t === 'planet') { var p = A.planet(t.id, j); return { ra: p.ra, dec: p.dec, mag: p.mag }; }
    if (t.t === 'star') { var i = starIndex(t.id); if (i < 0) return null; var s = star(i); var ps = A.precess(s.ra, s.dec, j); ps.mag = s.mag; return ps; }
    if (t.t === 'const') { var c = D.constellation(t.id); if (!c) return null; var cc = center(c); return A.precess(cc.ra, cc.dec, j); }
    if (t.t === 'deep') { var o = D.deep(t.id); if (!o) return null; var pd = A.precess(o.ra, o.dec, j); pd.mag = o.mag; return pd; }
    return null;
  }
  // How high a target gets between dark and dawn of that night, and when.
  // { best: altitude, at: julian day, never: true if it never rises
  //   at this latitude }.
  function tonightAlt(t, day, place) {
    var n = night(day, place), best = -90, at = null;
    var start = n.start, end = n.end;
    if (!(end > start)) end = start + 0.4;
    var steps = 24;
    for (var k = 0; k <= steps; k++) {
      var j = start + (end - start) * k / steps;
      var p = targetPos(t, j);
      if (!p) return null;
      var h = p.moon ? A.moonHorizontal(j, place.lat, place.lon).alt : A.toHorizontal(p.ra, p.dec, place.lat, A.lst(j, place.lon)).alt;
      if (h > best) { best = h; at = j; }
    }
    var p0 = targetPos(t, n.noon);
    // the highest any star at this declination ever gets here
    var never = p0 && !p0.moon && t.t !== 'planet' ? (90 - Math.abs(place.lat - p0.dec)) < 2 : false;
    return { best: best, at: at, never: never };
  }

  // The brightest star or planet above minAlt (not the Moon).
  function brightest(sc, minAlt) {
    if (minAlt == null) minAlt = 8;
    var best = null;
    sc.planets.forEach(function(p) {
      if (p.alt > minAlt && p.mag != null && (!best || p.mag < best.mag)) best = { kind: 'planet', id: p.id, alt: p.alt, az: p.az, mag: p.mag };
    });
    for (var k = 0; k < sc.stars.length; k++) {
      var s = sc.stars[k];
      if (s.alt > minAlt && (!best || s.mag < best.mag)) best = { kind: 'star', id: s.i, alt: s.alt, az: s.az, mag: s.mag };
    }
    return best;
  }

  // ---------------- the Moon this month ----------------
  // For every day of month (1-12) of year, the phase at 9 pm local,
  // and the days of the four main phases (local dates).
  function moonMonth(year, month, place) {
    var days = [], last = new Date(Date.UTC(year, month, 0)).getUTCDate();
    for (var d = 1; d <= last; d++) {
      var t = A.zoned(year, month, d, 21, 0, place.tz);
      var ph = A.moonPhase(A.jd(t));
      days.push({ d: d, angle: ph.angle, fraction: ph.fraction, index: ph.index, key: null });
    }
    var start = A.jd(A.zoned(year, month, 1, 0, 0, place.tz)) - 1;
    var end = A.jd(A.zoned(year, month, last, 23, 59, place.tz));
    [0, 90, 180, 270].forEach(function(target) {
      var t = start;
      for (var k = 0; k < 3; k++) {
        var hit = A.nextPhase(t, target);
        if (hit == null || hit > end) break;
        var p = A.zoneParts(A.toDate(hit), place.tz);
        if (p.y === year && p.m === month) days[p.d - 1].key = target;
        t = hit + 1;
      }
    });
    return days;
  }
  function nextPhases(date) {
    var j = A.jd(date);
    return [0, 90, 180, 270].map(function(a) { return { angle: a, j: A.nextPhase(j, a) }; })
      .sort(function(x, y) { return x.j - y.j; });
  }

  function nextShower(date, tz) {
    var p = A.zoneParts(date, tz || 'America/Los_Angeles'), today = p.m * 100 + p.d;
    var list = D.SHOWERS.slice().sort(function(a, b) { return (a.m * 100 + a.d) - (b.m * 100 + b.d); });
    for (var i = 0; i < list.length; i++) {
      var k = list[i].m * 100 + list[i].d;
      if (k >= today) return { shower: list[i], year: p.y, days: Math.round((Date.UTC(p.y, list[i].m - 1, list[i].d) - Date.UTC(p.y, p.m - 1, p.d)) / 86400000) };
    }
    return { shower: list[0], year: p.y + 1, days: Math.round((Date.UTC(p.y + 1, list[0].m - 1, list[0].d) - Date.UTC(p.y, p.m - 1, p.d)) / 86400000) };
  }

  // Great-circle distance in km.
  function distanceKm(lat1, lon1, lat2, lon2) {
    var R = A.RAD, dl = (lat2 - lat1) * R, dn = (lon2 - lon1) * R;
    var a = Math.sin(dl / 2) * Math.sin(dl / 2) + Math.cos(lat1 * R) * Math.cos(lat2 * R) * Math.sin(dn / 2) * Math.sin(dn / 2);
    return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  // Compass words for an azimuth.
  var COMPASS = { es: ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'], en: ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] };
  var COMPASS_LONG = { es: ['norte', 'noreste', 'este', 'sureste', 'sur', 'suroeste', 'oeste', 'noroeste'], en: ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'] };
  function compass(az, lang, long) { var k = Math.round(A.norm(az) / 45) % 8; return (long ? COMPASS_LONG : COMPASS)[lang === 'en' ? 'en' : 'es'][k]; }

  // Hemisphere matters for how the Moon looks: lit on the right when
  // waxing in the north, on the left in the south.
  function south(place) { return place.lat < 0; }

  // ---------------- saved data ----------------
  function isDay(s) { return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s); }
  function obj(x) { return x && typeof x === 'object' && !Array.isArray(x) ? x : {}; }
  // Fill what is missing, never drop what is there (a newer copy of the
  // app may have added things this one does not know).
  function clean(d) {
    d = obj(d);
    d.v = 1;
    d.spotted = obj(d.spotted);
    Object.keys(d.spotted).forEach(function(k) {
      var e = d.spotted[k];
      if (!e || typeof e !== 'object') { d.spotted[k] = { d: '', place: 'home', ok: e ? 1 : 0, n: e ? 1 : 0 }; return; }
      e.ok = e.ok ? 1 : 0;
      if (typeof e.n !== 'number') e.n = e.ok ? 1 : 0;
    });
    d.found = obj(d.found);
    d.bright = obj(d.bright);
    d.quiz = obj(d.quiz);
    d.gaze = obj(d.gaze);
    if (d.place !== 'chile') d.place = 'home';
    if (['N', 'E', 'S', 'W'].indexOf(d.facing) < 0) d.facing = 'S';
    if (typeof d.gazeFree !== 'boolean') d.gazeFree = true;
    // keep the stargazing minutes of the last 60 nights only (a count, not progress)
    var g = Object.keys(d.gaze).filter(isDay).sort();
    if (g.length > 60) g.slice(0, g.length - 60).forEach(function(k) { delete d.gaze[k]; });
    return d;
  }
  // Same rule as the 'sky' entry in APP_STAR_CONFIGS (js/auth.js):
  // 2 per sighting a parent confirmed, 1 per constellation found on
  // the map, 1 per night the brightest was found (up to 10), and the
  // best 0-3 of each quiz.
  function stars(d) {
    d = d || {};
    var n = 0, k, sp = d.spotted || {}, q = d.quiz || {};
    for (k in sp) if (sp[k] && sp[k].ok) n += 2;
    for (k in (d.found || {})) if (d.found[k]) n += 1;
    n += Math.min(10, Object.keys(d.bright || {}).length);
    for (k in q) n += Math.min(3, Math.max(0, q[k] | 0));
    return n;
  }
  function quizStars(right, total) {
    var miss = total - right;
    return miss <= 0 ? 3 : miss === 1 ? 2 : miss === 2 ? 1 : 0;
  }
  // A round: the questions this age gets, shuffled, n of them.
  function pickQuestions(qz, tier, n, rand) {
    rand = rand || Math.random;
    var older = tier === 'advanced' || tier === 'expert';
    var pool = qz.qs.filter(function(q) { return older || !q.older; });
    if (tier === 'beginner') pool = pool.filter(function(q) { return q.moon != null || !q.older; });
    pool = shuffle(pool.slice(), rand);
    return pool.slice(0, Math.min(n, pool.length)).map(function(q) {
      var order = shuffle(q.a.map(function(_, i) { return i; }), rand);
      return { q: q.q, moon: q.moon, answers: order.map(function(i) { return q.a[i]; }), right: order.indexOf(0) };
    });
  }
  function shuffle(a, rand) {
    for (var i = a.length - 1; i > 0; i--) { var k = Math.floor(rand() * (i + 1)); var t = a[i]; a[i] = a[k]; a[k] = t; }
    return a;
  }

  return {
    GAZE_FREE_MAX: GAZE_FREE_MAX,
    star: star, starIndex: starIndex, starsOfDate: starsOfDate, galToEq: galToEq, center: center, scene: scene,
    localDay: localDay, addDays: addDays, nightOf: nightOf, night: night, defaultTime: defaultTime,
    targetPos: targetPos, tonightAlt: tonightAlt, brightest: brightest, moonMonth: moonMonth, nextPhases: nextPhases,
    nextShower: nextShower, distanceKm: distanceKm, compass: compass, south: south,
    clean: clean, stars: stars, quizStars: quizStars, pickQuestions: pickQuestions
  };
})(
  typeof SkyAstro !== 'undefined' ? SkyAstro : require('./sky-astro.js'),
  typeof SkyStars !== 'undefined' ? SkyStars : require('./sky-stars.js'),
  typeof SkyData !== 'undefined' ? SkyData : require('./sky-data.js')
);
if (typeof module !== 'undefined' && module.exports) module.exports = SkyEngine;
