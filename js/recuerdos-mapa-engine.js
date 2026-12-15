/* ================================================================
   RECUERDOS — the "Mapa" view's rules (js/recuerdos-mapa-engine.js)
   Pure functions, shared by the page (js/recuerdos.js) and the tests.
   The outlines are js/recuerdos-geo.js (Natural Earth, bundled; loaded
   only by the view); nothing here touches the network.

     decode(s)                 an encoded polyline (precision 2) -> [[lat, lng], ...]
     FRAMES                    the two framings: 'chile' (equirectangular around
                               Chile, true to shape there) and 'mundo' (Equal Earth,
                               the whole world); each { box: [x, y, w, h], max }
     project(frame, lat, lng)  -> [x, y] in the frame's units (y grows southwards)
     ringPath(frame, pts)      an SVG path's "M…Z" for a ring of [lat, lng]
     cluster(points, unitsPerPx, gap)  nearby dots merged: points [{ id, x, y, n }]
                               -> [{ ids, x, y, n }] (x, y weighted by n; biggest first)
     dotRadius(n)              a dot's radius in px for n memories
     parseCoords(text)         "-33.45, -70.66" (or "33.45 S 70.66 W") -> { lat, lng } | null
     inRing(lat, lng, pts)     is a point inside a ring of [lat, lng]
     locate(geo, lat, lng)     -> { country: { id, es, en } | null, region: { id, es } | null }
                               (a coastal point just outside the outline: the nearest
                               within 0.6°)
     decadeOf(m) / inYears(m, from, to)  the year range filter (decades; an undated
                               memory only while there is no range)
     bySpot(list)              spot id -> [memories] (a memory's `spots`, from the server)
     unplaced(list)            the place texts no spot has: [{ place, n }], most first
     spotOrder(list, order)    a spot's memories, 'new' (newest first) or 'old'
   ================================================================ */
(function (root) {
  'use strict';

  var RAD = Math.PI / 180;

  // ---------------------------------------------------------------
  // The outlines
  // ---------------------------------------------------------------
  /** Google's encoded polyline, precision 2 (hundredths of a degree): [[lat, lng], ...]. */
  function decode(s) {
    var out = [], i = 0, lat = 0, lng = 0, str = String(s || '');
    while (i < str.length) {
      var vals = [0, 0];
      for (var k = 0; k < 2; k++) {
        var shift = 0, res = 0, b;
        do {
          if (i >= str.length) return out;
          b = str.charCodeAt(i++) - 63;
          res |= (b & 0x1f) << shift;
          shift += 5;
        } while (b >= 0x20);
        vals[k] = res & 1 ? ~(res >> 1) : res >> 1;
      }
      lat += vals[0]; lng += vals[1];
      out.push([lat / 100, lng / 100]);
    }
    return out;
  }

  // ---------------------------------------------------------------
  // Projections
  // ---------------------------------------------------------------
  // Chile: equirectangular, the longitude squeezed by cos(36°S) so central Chile keeps its shape;
  // 10 units a degree of latitude. The world: Equal Earth (Šavrič, Patterson, Jenny 2018), 100 units
  // to the Earth's radius, centred on Greenwich (Natural Earth's outlines are cut at 180°).
  var CHILE = { lon0: -71, k: 10, c: Math.cos(36 * RAD) };
  var A1 = 1.340264, A2 = -0.081106, A3 = 0.000893, A4 = 0.003796, M = Math.sqrt(3) / 2;
  function equalEarth(lat, lng) {
    var p = Math.asin(M * Math.sin(lat * RAD)), p2 = p * p, p6 = p2 * p2 * p2;
    var x = 2 * Math.sqrt(3) * (lng * RAD) * Math.cos(p) / (3 * (9 * A4 * p6 * p2 + 7 * A3 * p6 + 3 * A2 * p2 + A1));
    var y = p * (A4 * p6 * p2 + A3 * p6 + A2 * p2 + A1);
    return [x * 100, -y * 100];
  }
  function project(frame, lat, lng) {
    if (frame === 'chile') return [(lng - CHILE.lon0) * CHILE.c * CHILE.k, -lat * CHILE.k];
    return equalEarth(lat, lng);
  }
  /** The box around a stretch of latitudes and longitudes (its edges sampled: Equal Earth's are curved). */
  function boxOf(frame, s, w, n, e) {
    var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (var i = 0; i <= 8; i++) {
      for (var j = 0; j <= 8; j++) {
        var p = project(frame, s + (n - s) * i / 8, w + (e - w) * j / 8);
        x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]);
      }
    }
    return [x0, y0, x1 - x0, y1 - y0];
  }
  /**
   * box: what each framing shows first (x, y, w, h in its units), area: how far it can be panned,
   * max: how far in it zooms (times the first view), only: the countries it draws (bbox around).
   */
  var FRAMES = {
    chile: { box: boxOf('chile', -56.2, -77.5, -17.2, -64.5), area: boxOf('chile', -60, -112, -5, -30), max: 60, only: [-115, -62, -28, -2] },
    mundo: { box: boxOf('mundo', -58, -180, 84, 180), area: boxOf('mundo', -90, -180, 90, 180), max: 300, only: null }
  };
  function r1(v) { return Math.round(v * 10) / 10; }
  function ringPath(frame, pts) {
    if (!pts || pts.length < 3) return '';
    var s = '', lx = null, ly = null;
    for (var i = 0; i < pts.length; i++) {
      var p = project(frame, pts[i][0], pts[i][1]), x = r1(p[0]), y = r1(p[1]);
      if (x === lx && y === ly) continue;
      s += (s ? 'L' : 'M') + x + ' ' + y;
      lx = x; ly = y;
    }
    return s + 'Z';
  }

  // ---------------------------------------------------------------
  // Dots
  // ---------------------------------------------------------------
  /** A dot's radius in px: 9 for one memory, growing with the square root, at most 24. */
  function dotRadius(n) { return Math.min(24, 7 + 2.2 * Math.sqrt(Math.max(1, n))); }
  /**
   * Nearby dots merged (greedy, biggest first, so the result does not depend on the input's order).
   * points: [{ id, x, y, n }] in the frame's units; unitsPerPx: how many units a screen pixel is now;
   * gap: px between two dots' edges below which they merge (default 4). A merged dot sits at its
   * dots' mean (weighted by their memories) and holds them all.
   */
  function cluster(points, unitsPerPx, gap) {
    gap = gap == null ? 4 : gap;
    var pts = (points || []).filter(function (p) { return p && p.n > 0 && isFinite(p.x) && isFinite(p.y); })
      .slice().sort(function (a, b) { return b.n - a.n || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0); });
    var out = [];
    pts.forEach(function (p) {
      var best = null, bd = Infinity;
      for (var i = 0; i < out.length; i++) {
        var c = out[i];
        var d = Math.sqrt(Math.pow(c.x - p.x, 2) + Math.pow(c.y - p.y, 2)) / unitsPerPx;
        if (d < dotRadius(c.n) + dotRadius(p.n) + gap && d < bd) { best = c; bd = d; }
      }
      if (best) {
        var n = best.n + p.n;
        best.x = (best.x * best.n + p.x * p.n) / n;
        best.y = (best.y * best.n + p.y * p.n) / n;
        best.n = n;
        best.ids.push(p.id);
      } else out.push({ ids: [p.id], x: p.x, y: p.y, n: p.n });
    });
    return out;
  }

  // ---------------------------------------------------------------
  // Coordinates pasted as text
  // ---------------------------------------------------------------
  /**
   * "-33.45, -70.66", "-33.45 -70.66", "(-33.45; -70.66)", "33.45 S, 70.66 W" (O for oeste too),
   * a Unicode minus: -> { lat, lng } rounded to 5 decimals, or null (not two numbers, or out of
   * range: latitude -90..90, longitude -180..180). Decimal points, not commas.
   */
  function parseCoords(text) {
    var s = String(text == null ? '' : text).replace(/[−–]/g, '-').replace(/[°º]/g, ' ').trim();
    var m = /^\(?\s*(-?\d{1,3}(?:\.\d+)?)\s*([NSns])?\s*[,;\s]\s*(-?\d{1,3}(?:\.\d+)?)\s*([EWOewo])?\s*\)?$/.exec(s);
    if (!m) return null;
    var lat = parseFloat(m[1]), lng = parseFloat(m[3]);
    if (m[2]) { if (lat < 0) return null; if (/s/i.test(m[2])) lat = -lat; }
    if (m[4]) { if (lng < 0) return null; if (/[wo]/i.test(m[4])) lng = -lng; }
    if (!isFinite(lat) || !isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
    var r5 = function (v) { return Math.round(v * 1e5) / 1e5 + 0; };
    return { lat: r5(lat), lng: r5(lng) };
  }
  /** Are these valid coordinates (numbers in range)? */
  function okCoords(lat, lng) {
    return typeof lat === 'number' && typeof lng === 'number' && isFinite(lat) && isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
  }

  // ---------------------------------------------------------------
  // Which country, which region of Chile
  // ---------------------------------------------------------------
  function inRing(lat, lng, pts) {
    var inside = false;
    for (var i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      var yi = pts[i][0], xi = pts[i][1], yj = pts[j][0], xj = pts[j][1];
      if ((yi > lat) !== (yj > lat) && lng < (xj - xi) * (lat - yi) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }
  function segDist(lat, lng, a, b) {
    var c = Math.cos(lat * RAD);
    var px = lng * c, py = lat, ax = a[1] * c, ay = a[0], bx = b[1] * c, by = b[0];
    var dx = bx - ax, dy = by - ay, t = dx || dy ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy))) : 0;
    return Math.sqrt(Math.pow(px - ax - t * dx, 2) + Math.pow(py - ay - t * dy, 2));
  }
  function near(b, lat, lng, pad) { return lng >= b[0] - pad && lng <= b[2] + pad && lat >= b[1] - pad && lat <= b[3] + pad; }
  // the decoded rings of a feature, kept on it (decoding is the slow part)
  function ringsOf(f) {
    if (!f._pts) { var v = (f.r || []).map(decode); try { Object.defineProperty(f, '_pts', { value: v, enumerable: false }); } catch (e) { return v; } }
    return f._pts;
  }
  function find(list, lat, lng, reach) {
    var hit = null;
    (list || []).some(function (f) {
      if (!f.b || !near(f.b, lat, lng, 0)) return false;
      if (ringsOf(f).some(function (r) { return inRing(lat, lng, r); })) { hit = f; return true; }
      return false;
    });
    if (hit) return hit;
    var best = null, bd = reach;
    (list || []).forEach(function (f) {
      if (!f.b || !near(f.b, lat, lng, reach)) return;
      ringsOf(f).forEach(function (r) {
        for (var i = 0, j = r.length - 1; i < r.length; j = i++) {
          var d = segDist(lat, lng, r[j], r[i]);
          if (d < bd) { bd = d; best = f; }
        }
      });
    });
    return best;
  }
  /** geo: js/recuerdos-geo.js's data. A region only in Chile. */
  function locate(geo, lat, lng) {
    if (!geo || !okCoords(lat, lng)) return { country: null, region: null };
    var c = find(geo.countries, lat, lng, 0.6);
    var r = c && c.id === 'chl' ? find(geo.regions, lat, lng, 0.6) : null;
    return { country: c ? { id: c.id, es: c.es, en: c.en } : null, region: r ? { id: r.id, es: r.es } : null };
  }

  // ---------------------------------------------------------------
  // The memories on the map
  // ---------------------------------------------------------------
  function decadeOf(m) { return m && m.date && typeof m.date.y === 'number' ? Math.floor(m.date.y / 10) * 10 : null; }
  /** from / to: decades (1990) or null; with either, an undated memory is out. */
  function inYears(m, from, to) {
    if (from == null && to == null) return true;
    var d = decadeOf(m);
    if (d === null) return false;
    return (from == null || d >= from) && (to == null || d <= to);
  }
  function bySpot(list) {
    var out = {};
    (list || []).forEach(function (m) {
      var seen = {};
      (m && Array.isArray(m.spots) ? m.spots : []).forEach(function (id) {
        if (typeof id !== 'string' || seen[id]) return;
        seen[id] = 1;
        (out[id] = out[id] || []).push(m);
      });
    });
    return out;
  }
  /** The place texts of memories no spot has (the admins' "Lugares sin ubicar"): [{ place, n }]. */
  function unplaced(list) {
    var acc = {};
    (list || []).forEach(function (m) {
      if (!m || !m.place || (Array.isArray(m.spots) && m.spots.length)) return;
      acc[m.place] = (acc[m.place] || 0) + 1;
    });
    return Object.keys(acc).map(function (p) { return { place: p, n: acc[p] }; })
      .sort(function (a, b) { return b.n - a.n || a.place.localeCompare(b.place, 'es', { sensitivity: 'base' }); });
  }
  function dkey(m) { return m.date && typeof m.date.y === 'number' ? m.date.y * 10000 + (m.date.m || 1) * 100 + (m.date.d || 1) : null; }
  /** A spot's memories by date: 'new' newest first, 'old' oldest first; undated last either way. */
  function spotOrder(list, order) {
    return (list || []).slice().sort(function (a, b) {
      var x = dkey(a), y = dkey(b);
      if (x !== y) { if (x === null) return 1; if (y === null) return -1; return order === 'old' ? x - y : y - x; }
      return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
    });
  }

  var api = {
    decode: decode, FRAMES: FRAMES, project: project, ringPath: ringPath, dotRadius: dotRadius, cluster: cluster,
    parseCoords: parseCoords, okCoords: okCoords, inRing: inRing, locate: locate,
    decadeOf: decadeOf, inYears: inYears, bySpot: bySpot, unplaced: unplaced, spotOrder: spotOrder
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.RecuerdosMapa = api;
})(typeof window !== 'undefined' ? window : this);
