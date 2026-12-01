/* ================================================================
   SKY EXPLORER — the astronomy, with no page in it (js/sky-astro.js)

   Everything is computed on the device, offline, from short published
   formulas. Accuracy is about what a kid can check with their eyes:
   stars and planets within about 1 degree (two widths of the full
   Moon), sunrise and sunset within a few minutes.

     Sun     low-precision formula of the Astronomical Almanac
             (about 0.01 degree).
     Moon    the six largest terms of the lunar theory as printed in
             the Astronomical Almanac (about 0.3 degree), plus the
             correction for where on Earth you stand (parallax, up
             to 1 degree).
     Planets Keplerian elements and their rates for 1800-2050 from
             JPL ("Approximate Positions of the Planets", E. M.
             Standish), solved with Kepler's equation.
     Stars   Yale Bright Star Catalogue, 5th edition (J2000),
             precessed to the date (IAU 1976 angles).
   Refraction near the horizon (about half a degree) is left out of
   the drawings; rise and set times include the usual 0.833 degree.

   Angles are degrees, times are Julian days (UT) unless noted.
   Pure functions: loaded by the page as the global SkyAstro and by
   the unit tests through module.exports.
   ================================================================ */
var SkyAstro = (function() {
  'use strict';

  var RAD = Math.PI / 180, DEG = 180 / Math.PI;
  var J2000 = 2451545.0;

  function norm(a) { a = a % 360; return a < 0 ? a + 360 : a; }
  function norm180(a) { a = norm(a); return a > 180 ? a - 360 : a; }
  function sin(d) { return Math.sin(d * RAD); }
  function cos(d) { return Math.cos(d * RAD); }

  // ---------------- time ----------------
  function jd(date) { return (date instanceof Date ? date.getTime() : +date) / 86400000 + 2440587.5; }
  function toDate(j) { return new Date((j - 2440587.5) * 86400000); }
  function centuries(j) { return (j - J2000) / 36525; }

  // Greenwich mean sidereal time and local sidereal time, degrees.
  function gmst(j) {
    var T = centuries(j);
    return norm(280.46061837 + 360.98564736629 * (j - J2000) + 0.000387933 * T * T - T * T * T / 38710000);
  }
  function lst(j, lon) { return norm(gmst(j) + lon); }

  // Mean obliquity of the ecliptic.
  function obliquity(j) { var T = centuries(j); return 23.439291111 - 0.0130041667 * T - 1.64e-7 * T * T + 5.04e-7 * T * T * T; }

  // ---------------- coordinates ----------------
  function eclToEq(lon, lat, eps) {
    var x = cos(lat) * cos(lon), y = cos(lat) * sin(lon), z = sin(lat);
    var ye = y * cos(eps) - z * sin(eps), ze = y * sin(eps) + z * cos(eps);
    return { ra: norm(Math.atan2(ye, x) * DEG), dec: Math.asin(Math.max(-1, Math.min(1, ze))) * DEG };
  }

  // Right ascension / declination to altitude / azimuth (azimuth from
  // north, through east).
  function toHorizontal(ra, dec, lat, lstDeg) {
    var H = lstDeg - ra;
    var sa = sin(dec) * sin(lat) + cos(dec) * cos(lat) * cos(H);
    var alt = Math.asin(Math.max(-1, Math.min(1, sa))) * DEG;
    var y = -cos(dec) * sin(H);
    var x = sin(dec) * cos(lat) - cos(dec) * sin(lat) * cos(H);
    return { alt: alt, az: norm(Math.atan2(y, x) * DEG) };
  }
  // And back (for "what is straight up?").
  function toEquatorial(alt, az, lat, lstDeg) {
    var sd = sin(alt) * sin(lat) + cos(alt) * cos(lat) * cos(az);
    var dec = Math.asin(Math.max(-1, Math.min(1, sd))) * DEG;
    var y = -sin(az) * cos(alt);
    var x = sin(alt) * cos(lat) - cos(alt) * sin(lat) * cos(az);
    var H = Math.atan2(y, x) * DEG;
    return { ra: norm(lstDeg - H), dec: dec };
  }

  // J2000 to the mean equator and equinox of the date (IAU 1976).
  function precessAngles(j) {
    var T = centuries(j), as = 1 / 3600;
    return {
      zeta: (2306.2181 * T + 0.30188 * T * T + 0.017998 * T * T * T) * as,
      z: (2306.2181 * T + 1.09468 * T * T + 0.018203 * T * T * T) * as,
      theta: (2004.3109 * T - 0.42665 * T * T - 0.041833 * T * T * T) * as
    };
  }
  function precess(ra, dec, j, P) {
    P = P || precessAngles(j);
    var a = ra + P.zeta;
    var A = cos(dec) * sin(a);
    var B = cos(P.theta) * cos(dec) * cos(a) - sin(P.theta) * sin(dec);
    var C = sin(P.theta) * cos(dec) * cos(a) + cos(P.theta) * sin(dec);
    return { ra: norm(Math.atan2(A, B) * DEG + P.z), dec: Math.asin(Math.max(-1, Math.min(1, C))) * DEG };
  }

  // Angle between two points on the sky.
  function separation(ra1, dec1, ra2, dec2) {
    var c = sin(dec1) * sin(dec2) + cos(dec1) * cos(dec2) * cos(ra1 - ra2);
    return Math.acos(Math.max(-1, Math.min(1, c))) * DEG;
  }

  // ---------------- the Sun ----------------
  function sun(j) {
    var n = j - J2000;
    var L = norm(280.460 + 0.9856474 * n), g = norm(357.528 + 0.9856003 * n);
    var lon = norm(L + 1.915 * sin(g) + 0.020 * sin(2 * g));
    var eps = 23.439 - 0.0000004 * n;
    var eq = eclToEq(lon, 0, eps);
    return { ra: eq.ra, dec: eq.dec, lon: lon, dist: 1.00014 - 0.01671 * cos(g) - 0.00014 * cos(2 * g) };
  }

  // ---------------- the Moon ----------------
  function moon(j) {
    var T = centuries(j);
    var lon = 218.32 + 481267.881 * T +
      6.29 * sin(135.0 + 477198.87 * T) - 1.27 * sin(259.3 - 413335.36 * T) +
      0.66 * sin(235.7 + 890534.22 * T) + 0.21 * sin(269.9 + 954397.74 * T) -
      0.19 * sin(357.5 + 35999.05 * T) - 0.11 * sin(186.5 + 966404.03 * T);
    var lat = 5.13 * sin(93.3 + 483202.02 * T) + 0.28 * sin(228.2 + 960400.89 * T) -
      0.28 * sin(318.3 + 6003.15 * T) - 0.17 * sin(217.6 - 407332.21 * T);
    var par = 0.9508 + 0.0518 * cos(135.0 + 477198.87 * T) + 0.0095 * cos(259.3 - 413335.36 * T) +
      0.0078 * cos(235.7 + 890534.22 * T) + 0.0028 * cos(269.9 + 954397.74 * T);
    lon = norm(lon);
    var eq = eclToEq(lon, lat, obliquity(j));
    // distance in km from the horizontal parallax
    return { ra: eq.ra, dec: eq.dec, lon: lon, lat: lat, parallax: par, km: 6378.14 / sin(par) };
  }
  // Where the Moon is for someone standing at lat/lon: altitude is
  // lowered by the parallax (up to a degree near the horizon).
  function moonHorizontal(j, lat, lon) {
    var m = moon(j), h = toHorizontal(m.ra, m.dec, lat, lst(j, lon));
    h.alt -= m.parallax * cos(h.alt);
    return h;
  }

  // Phase: the Sun–Moon angle seen from Earth. angle 0 = new, 90 =
  // first quarter, 180 = full, 270 = last quarter.
  var SYNODIC = 29.530588853;
  function moonPhase(j) {
    var s = sun(j), m = moon(j);
    var angle = norm(m.lon - s.lon);
    var elong = Math.acos(Math.max(-1, Math.min(1, cos(m.lat) * cos(m.lon - s.lon)))) * DEG;
    var fraction = (1 - cos(elong)) / 2;
    // eight names, each centred on its moment (new, crescent, quarter…)
    var index = Math.floor(norm(angle + 22.5) / 45) % 8;
    return { angle: angle, elong: elong, fraction: fraction, waxing: angle < 180, age: angle / 360 * SYNODIC, index: index };
  }
  // The next moment (after j) the phase angle reaches target (0, 90, 180, 270).
  function nextPhase(j, target) {
    var f = function(t) { return norm180(moonPhase(t).angle - target); };
    var a = j, fa = f(a), step = 0.5;
    for (var k = 0; k < 80; k++) {
      var b = a + step, fb = f(b);
      if (fa < 0 && fb >= 0 && fb - fa < 90) {
        for (var i = 0; i < 40; i++) {
          var mid = (a + b) / 2, fm = f(mid);
          if (fm < 0) { a = mid; fa = fm; } else { b = mid; fb = fm; }
        }
        return (a + b) / 2;
      }
      a = b; fa = fb;
    }
    return null;
  }

  // ---------------- planets ----------------
  // JPL Table 1 (valid 1800–2050): a (AU), e, I, L, long. of perihelion,
  // long. of ascending node (degrees), each with its rate per century.
  var ELEMENTS = {
    mercury: [0.38709927, 0.00000037, 0.20563593, 0.00001906, 7.00497902, -0.00594749, 252.25032350, 149472.67411175, 77.45779628, 0.16047689, 48.33076593, -0.12534081],
    venus:   [0.72333566, 0.00000390, 0.00677672, -0.00004107, 3.39467605, -0.00078890, 181.97909950, 58517.81538729, 131.60246718, 0.00268329, 76.67984255, -0.27769418],
    earth:   [1.00000261, 0.00000562, 0.01671123, -0.00004392, -0.00001531, -0.01294668, 100.46457166, 35999.37244981, 102.93768193, 0.32327364, 0.0, 0.0],
    mars:    [1.52371034, 0.00001847, 0.09339410, 0.00007882, 1.84969142, -0.00813131, -4.55343205, 19140.30268499, -23.94362959, 0.44441088, 49.55953891, -0.29257343],
    jupiter: [5.20288700, -0.00011607, 0.04838624, -0.00013253, 1.30439695, -0.00183714, 34.39644051, 3034.74612775, 14.72847983, 0.21252668, 100.47390909, 0.20469106],
    saturn:  [9.53667594, -0.00125060, 0.05386179, -0.00050991, 2.48599187, 0.00193609, 49.95424423, 1222.49362201, 92.59887831, -0.41897216, 113.66242448, -0.28867794],
    uranus:  [19.18916464, -0.00196176, 0.04725744, -0.00004397, 0.77263783, -0.00242939, 313.23810451, 428.48202785, 170.95427630, 0.40805281, 74.01692503, 0.04240589],
    neptune: [30.06992276, 0.00026291, 0.00859048, 0.00005105, 1.77004347, 0.00035372, -55.12002969, 218.45945325, 44.96476227, -0.32241464, 131.78422574, -0.00508664]
  };
  // Visual magnitude: H + 5 log10(r·Δ) + a phase term (Explanatory
  // Supplement, 1992). Saturn's rings are left out (up to ~0.8 brighter).
  var MAG = {
    mercury: function(i) { return -0.42 + 0.0380 * i - 0.000273 * i * i + 0.000002 * i * i * i; },
    venus:   function(i) { return -4.40 + 0.0009 * i + 0.000239 * i * i - 0.00000065 * i * i * i; },
    mars:    function(i) { return -1.52 + 0.016 * i; },
    jupiter: function(i) { return -9.40 + 0.005 * i; },
    saturn:  function() { return -8.88; },
    uranus:  function() { return -7.19; },
    neptune: function() { return -6.87; }
  };
  var PLANETS = ['mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune'];

  function kepler(M, e) {
    var Mr = norm180(M) * RAD, E = Mr + e * Math.sin(Mr);
    for (var k = 0; k < 30; k++) {
      var dE = (E - e * Math.sin(E) - Mr) / (1 - e * Math.cos(E));
      E -= dE;
      if (Math.abs(dE) < 1e-12) break;
    }
    return E;
  }
  // Heliocentric ecliptic position (J2000), AU.
  function helio(name, j) {
    var el = ELEMENTS[name], T = centuries(j);
    var a = el[0] + el[1] * T, e = el[2] + el[3] * T, I = el[4] + el[5] * T;
    var L = el[6] + el[7] * T, peri = el[8] + el[9] * T, node = el[10] + el[11] * T;
    var w = peri - node, E = kepler(L - peri, e);
    var xp = a * (Math.cos(E) - e), yp = a * Math.sqrt(1 - e * e) * Math.sin(E);
    var cw = cos(w), sw = sin(w), cn = cos(node), sn = sin(node), ci = cos(I), si = sin(I);
    return {
      x: (cw * cn - sw * sn * ci) * xp + (-sw * cn - cw * sn * ci) * yp,
      y: (cw * sn + sw * cn * ci) * xp + (-sw * sn + cw * cn * ci) * yp,
      z: (sw * si) * xp + (cw * si) * yp
    };
  }
  function planet(name, j) {
    var p = helio(name, j), E = helio('earth', j);
    var x = p.x - E.x, y = p.y - E.y, z = p.z - E.z;
    var eps0 = 23.43928;
    var ye = y * cos(eps0) - z * sin(eps0), ze = y * sin(eps0) + z * cos(eps0);
    var dist = Math.sqrt(x * x + y * y + z * z);
    var r = Math.sqrt(p.x * p.x + p.y * p.y + p.z * p.z);
    var eq = precess(norm(Math.atan2(ye, x) * DEG), Math.asin(ze / dist) * DEG, j);
    // phase angle (Sun–planet–Earth) and elongation (Sun–Earth–planet)
    var R = Math.sqrt(E.x * E.x + E.y * E.y + E.z * E.z);
    var i = Math.acos(Math.max(-1, Math.min(1, (r * r + dist * dist - R * R) / (2 * r * dist)))) * DEG;
    var elong = Math.acos(Math.max(-1, Math.min(1, (R * R + dist * dist - r * r) / (2 * R * dist)))) * DEG;
    var lonHelio = norm(Math.atan2(p.y, p.x) * DEG);
    var s = sun(j);
    var east = norm(Math.atan2(y, x) * DEG - s.lon) < 180;   // evening sky when east of the Sun
    return { name: name, ra: eq.ra, dec: eq.dec, dist: dist, r: r, elong: elong, east: east, phase: i, lonHelio: lonHelio,
      mag: MAG[name] ? MAG[name](i) + 5 * Math.log(r * dist) / Math.LN10 : null };
  }
  function earthLon(j) { var E = helio('earth', j); return norm(Math.atan2(E.y, E.x) * DEG); }

  // ---------------- rising and setting ----------------
  // altFn(j) → altitude. Scans [j0, j0+1) in 10-minute steps for the
  // altitude crossing h0, then bisects. Returns { rise, set } (null
  // when it does not happen that day: always up, or never up).
  function riseSet(altFn, j0, h0) {
    if (h0 == null) h0 = -0.833;
    var out = { rise: null, set: null }, step = 1 / 144;
    var a = j0, fa = altFn(a) - h0;
    for (var k = 1; k <= 144; k++) {
      var b = j0 + k * step, fb = altFn(b) - h0;
      if ((fa < 0) !== (fb < 0)) {
        var lo = a, hi = b, flo = fa;
        for (var i = 0; i < 30; i++) {
          var mid = (lo + hi) / 2, fm = altFn(mid) - h0;
          if ((fm < 0) === (flo < 0)) { lo = mid; flo = fm; } else hi = mid;
        }
        var t = (lo + hi) / 2;
        if (fa < 0) { if (out.rise == null) out.rise = t; } else if (out.set == null) out.set = t;
      }
      a = b; fa = fb;
    }
    return out;
  }
  function sunAlt(j, lat, lon) { var s = sun(j); return toHorizontal(s.ra, s.dec, lat, lst(j, lon)).alt; }
  function moonAlt(j, lat, lon) { return moonHorizontal(j, lat, lon).alt; }
  function planetAlt(name, j, lat, lon) { var p = planet(name, j); return toHorizontal(p.ra, p.dec, lat, lst(j, lon)).alt; }

  // How dark: 'day' (Sun up), 'twilight' (0 to -12°), 'dark' (below -12°;
  // the stars of the drawings are out).
  function skyState(j, lat, lon) {
    var h = sunAlt(j, lat, lon);
    return h > -0.833 ? 'day' : h > -12 ? 'twilight' : 'dark';
  }

  // ---------------- seasons ----------------
  // The Sun's height at noon, and the hours of daylight, for a
  // latitude and the Sun's declination.
  function noonAltitude(lat, dec) { return 90 - Math.abs(lat - dec); }
  function dayLength(lat, dec) {
    var c = (sin(-0.833) - sin(lat) * sin(dec)) / (cos(lat) * cos(dec));
    if (c <= -1) return 24;
    if (c >= 1) return 0;
    return 2 * Math.acos(c) * DEG / 15;
  }

  // ---------------- clocks in other places ----------------
  // The wall clock in a time zone, from the device's Intl data (no network).
  function zoneParts(date, tz) {
    var f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric', weekday: 'short' });
    var o = {};
    f.formatToParts(date).forEach(function(p) { o[p.type] = p.value; });
    return { y: +o.year, m: +o.month, d: +o.day, h: (+o.hour) % 24, min: +o.minute, s: +o.second, wd: o.weekday };
  }
  // Minutes the zone is ahead of UTC at that instant.
  function zoneOffset(date, tz) {
    var p = zoneParts(date, tz);
    var asUtc = Date.UTC(p.y, p.m - 1, p.d, p.h, p.min, p.s);
    return Math.round((asUtc - Math.floor(date.getTime() / 1000) * 1000) / 60000);
  }
  // The instant a wall clock in tz reads y-m-d h:min.
  function zoned(y, m, d, h, min, tz) {
    var guess = Date.UTC(y, m - 1, d, h, min || 0);
    var off = zoneOffset(new Date(guess), tz);
    var t = guess - off * 60000;
    var off2 = zoneOffset(new Date(t), tz);
    if (off2 !== off) t = guess - off2 * 60000;
    return new Date(t);
  }

  return {
    RAD: RAD, DEG: DEG, J2000: J2000, SYNODIC: SYNODIC, PLANETS: PLANETS, ELEMENTS: ELEMENTS,
    norm: norm, norm180: norm180, jd: jd, toDate: toDate, gmst: gmst, lst: lst, obliquity: obliquity,
    eclToEq: eclToEq, toHorizontal: toHorizontal, toEquatorial: toEquatorial, precess: precess, precessAngles: precessAngles,
    separation: separation, sun: sun, moon: moon, moonHorizontal: moonHorizontal, moonPhase: moonPhase, nextPhase: nextPhase,
    helio: helio, planet: planet, earthLon: earthLon, riseSet: riseSet, sunAlt: sunAlt, moonAlt: moonAlt, planetAlt: planetAlt,
    skyState: skyState, noonAltitude: noonAltitude, dayLength: dayLength, zoneParts: zoneParts, zoneOffset: zoneOffset, zoned: zoned
  };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = SkyAstro;
