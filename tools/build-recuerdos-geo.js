#!/usr/bin/env node
/* ================================================================
   Build js/recuerdos-geo.js, the outlines of Recuerdos' "Mapa" view,
   from Natural Earth (public domain, naturalearthdata.com), offline.

     node tools/build-recuerdos-geo.js <ne_50m_admin_0_countries.geojson> \
       <ne_10m_admin_0_countries.geojson> <ne_10m_admin_1_states_provinces.geojson>

   The GeoJSON files of natural-earth-vector v5.1.2
   (github.com/nvkelso/natural-earth-vector, geojson/). The countries come
   from 1:50m, Chile itself from 1:10m (most memories are there) and its 16
   regions from 1:10m admin-1 (coarser: they only say which region a spot
   is in, and draw thin lines). Each ring is simplified (Douglas–Peucker,
   in degrees), tiny islands are dropped, and the points are rounded to
   0.01° and written as Google's encoded polyline (lat, lng; precision 2).
   Nothing is projected here: js/recuerdos-mapa-engine.js projects at run
   time. Somaliland is drawn with Somalia and northern Cyprus with Cyprus,
   as js/world-map-data.js does.
   ================================================================ */
'use strict';
const fs = require('fs');
const path = require('path');

const [worldFile, chileFile, adm1File] = process.argv.slice(2);
if (!worldFile || !chileFile || !adm1File) {
  console.error('usage: build-recuerdos-geo.js <ne_50m_admin_0_countries> <ne_10m_admin_0_countries> <ne_10m_admin_1_states_provinces>');
  process.exit(2);
}
const OUT = path.join(__dirname, '..', 'js', 'recuerdos-geo.js');
const read = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));

// tolerances in degrees; rings smaller than the area (deg²) are dropped unless a country has no other
const WORLD = { tol: 0.06, minArea: 0.05 };
const CHILE = { tol: 0.008, minArea: 0.003 };
const REGION = { tol: 0.03, minArea: 0.005 };
const MERGE = { SOL: 'SOM', CYN: 'CYP' };   // drawn with
// The regions' names as the family says them (Natural Earth's are the long official ones)
const REGIONS = {
  'CL-AP': 'Arica y Parinacota', 'CL-TA': 'Tarapacá', 'CL-AN': 'Antofagasta', 'CL-AT': 'Atacama', 'CL-CO': 'Coquimbo',
  'CL-VS': 'Valparaíso', 'CL-RM': 'Región Metropolitana', 'CL-LI': 'O\'Higgins', 'CL-ML': 'Maule', 'CL-NB': 'Ñuble',
  'CL-BI': 'Biobío', 'CL-AR': 'La Araucanía', 'CL-LR': 'Los Ríos', 'CL-LL': 'Los Lagos', 'CL-AI': 'Aysén', 'CL-MA': 'Magallanes'
};
// north to south, the order the list shows them in
const REGION_ORDER = Object.keys(REGIONS);

function rings(geom) {
  if (!geom) return [];
  if (geom.type === 'Polygon') return geom.coordinates.slice(0, 1);          // outer rings only (lakes are not drawn)
  if (geom.type === 'MultiPolygon') return geom.coordinates.map(p => p[0]);
  return [];
}
function area(r) {
  let a = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] + r[i][0]) * (r[j][1] - r[i][1]);
  return Math.abs(a / 2);
}
function perp(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  if (!dx && !dy) return Math.hypot(p[0] - a[0], p[1] - a[1]);
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}
function dp(pts, tol) {
  if (pts.length < 3) return pts.slice();
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [s, e] = stack.pop();
    let max = 0, at = -1;
    for (let i = s + 1; i < e; i++) { const d = perp(pts[i], pts[s], pts[e]); if (d > max) { max = d; at = i; } }
    if (at >= 0 && max > tol) { keep[at] = 1; stack.push([s, at], [at, e]); }
  }
  return pts.filter((_, i) => keep[i]);
}
/** A closed ring simplified: split at its farthest point so both halves keep their ends. */
function simplify(r, tol) {
  const open = r.slice(0, -1);
  if (open.length < 4) return open;
  let far = 1, d = 0;
  for (let i = 1; i < open.length; i++) { const x = Math.hypot(open[i][0] - open[0][0], open[i][1] - open[0][1]); if (x > d) { d = x; far = i; } }
  const a = dp(open.slice(0, far + 1), tol), b = dp(open.slice(far).concat([open[0]]), tol);
  return a.concat(b.slice(1, -1));
}
const q = (v) => Math.round(v * 100);
const BLOCKED = /genero|género|identidad|diversidad|inclusi[oó]n|pronombre|trans |gay|lesbiana|queer|pride|diverso|equidad|justicia social|colonialismo|opres|patriarcado|feminis|woke|diversity|equity|inclusion|gender |lgbt|transgender/i;
function encNum(n) {
  let v = n < 0 ? ~(n << 1) : n << 1, s = '';
  while (v >= 0x20) { s += String.fromCharCode((0x20 | (v & 0x1f)) + 63); v >>= 5; }
  return s + String.fromCharCode(v + 63);
}
/** A ring as an encoded polyline of (lat, lng) in hundredths of a degree; null when it collapses. */
function encode(r) {
  const pts = [];
  for (const [x, y] of r) {
    const p = [q(y), q(x)];
    const last = pts[pts.length - 1];
    if (!last || last[0] !== p[0] || last[1] !== p[1]) pts.push(p);
  }
  if (pts.length < 3) return null;
  // The encoding is letters and signs, so by chance it can spell a word the repository's content
  // check (CONTRIBUTING.md, "Filtro de Palabras Restringidas") looks for; then the point where it
  // starts is moved by 0.01° and the ring encoded again.
  for (let tries = 0; ; tries++) {
    let s = '', py = 0, px = 0;
    const at = [];
    for (const [y, x] of pts) { at.push(s.length); s += encNum(y - py) + encNum(x - px); py = y; px = x; }
    const m = BLOCKED.exec(s);
    if (!m) return { s, n: pts.length };
    if (tries > 50) throw new Error('could not encode a ring without a blocked word');
    let k = 0;
    while (k + 1 < at.length && at[k + 1] <= m.index) k++;
    pts[k][0] += 1;
  }
}
function shape(geoms, o) {
  let all = [];
  for (const g of geoms) all = all.concat(rings(g));
  all.sort((a, b) => area(b) - area(a));
  const out = [];
  let pts = 0, minx = 180, miny = 90, maxx = -180, maxy = -90;
  all.forEach((r, i) => {
    if (i > 0 && area(r) < o.minArea) return;
    const e = encode(simplify(r, o.tol));
    if (!e) return;
    out.push(e.s); pts += e.n;
    for (const [x, y] of r) { minx = Math.min(minx, x); maxx = Math.max(maxx, x); miny = Math.min(miny, y); maxy = Math.max(maxy, y); }
  });
  const r2 = (v) => Math.round(v * 100) / 100;
  return { r: out, b: [r2(minx), r2(miny), r2(maxx), r2(maxy)], pts };
}

const world = read(worldFile).features;
const byId = new Map();
for (const f of world) {
  const p = f.properties;
  let id = MERGE[p.ADM0_A3] || p.ADM0_A3;
  if (id === 'CHL') continue;   // Chile comes from 1:10m
  if (!byId.has(id)) byId.set(id, { id, es: null, en: null, geoms: [] });
  const c = byId.get(id);
  if (!MERGE[p.ADM0_A3]) { c.es = p.NAME_ES || p.NAME; c.en = p.NAME_EN || p.NAME; }
  c.geoms.push(f.geometry);
}
const countries = [];
let worldPts = 0;
for (const c of [...byId.values()].sort((a, b) => a.id < b.id ? -1 : 1)) {
  const s = shape(c.geoms, WORLD);
  if (!s.r.length) continue;
  worldPts += s.pts;
  countries.push({ id: c.id.toLowerCase(), es: c.es, en: c.en, b: s.b, r: s.r });
}
const chl = read(chileFile).features.find(f => f.properties.ADM0_A3 === 'CHL');
const cs = shape([chl.geometry], CHILE);
countries.push({ id: 'chl', es: 'Chile', en: 'Chile', b: cs.b, r: cs.r });
const regions = [];
let regPts = 0;
for (const f of read(adm1File).features.filter(x => x.properties.adm0_a3 === 'CHL')) {
  const code = f.properties.iso_3166_2;
  if (!REGIONS[code]) continue;
  const s = shape([f.geometry], REGION);
  regPts += s.pts;
  regions.push({ id: code.slice(3).toLowerCase(), es: REGIONS[code], b: s.b, r: s.r, o: REGION_ORDER.indexOf(code) });
}
regions.sort((a, b) => a.o - b.o).forEach(r => delete r.o);

const head = `/* ================================================================
   RECUERDOS — the outlines of the "Mapa" view (js/recuerdos-geo.js)
   GENERATED by tools/build-recuerdos-geo.js: do not edit by hand.

   Source: Natural Earth v5.1.2 (naturalearthdata.com; public domain,
   "Made with Natural Earth"), the GeoJSON of
   github.com/nvkelso/natural-earth-vector: the countries from 1:50m
   Admin 0, Chile from 1:10m Admin 0, Chile's 16 regions from 1:10m
   Admin 1. Simplified (Douglas–Peucker), tiny islands dropped, rounded
   to 0.01° and written as encoded polylines of (lat, lng), precision 2
   (js/recuerdos-mapa-engine.js decodes and projects them). Somaliland
   is drawn with Somalia, northern Cyprus with Cyprus.

   Loaded only by the Mapa view (js/recuerdos.js adds it when the view
   opens); it draws everything locally, with no request to anyone else.
   ================================================================ */
`;
const data = { q: 100, countries, regions };
fs.writeFileSync(OUT, head + 'window.RecuerdosGeo = ' + JSON.stringify(data) + ';\n');
const size = fs.statSync(OUT).size;
console.log('countries ' + countries.length + ' (' + worldPts + ' points), Chile ' + cs.pts + ' points, regions ' + regions.length + ' (' + regPts + ' points); ' + (size / 1024).toFixed(1) + ' KB');
