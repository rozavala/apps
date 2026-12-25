// @ts-check
// Recuerdos: "Mapa", the memories on a map. The table of spots and which
// place texts they are (DATA_DIR/_recuerdos/lugares.json: normalizeLugares, a
// bad entry left out, never a crash; limits), the lookup (one place text ->
// several spots; a text not in the table is not on the map), the map's
// maths (js/recuerdos-mapa-engine.js: the outlines' decoding, the two
// projections, nearby dots merged, coordinates pasted as text, which country
// and region a spot is in, the year range), the timeline's `sitio=` filter,
// the moments set apart, and the server through vps/family-site.js on a bare
// http server (127.0.0.1, a random port) over a temporary folder: each memory
// with its spots, the table to everyone and its texts to admins only, a hand
// edit read without a restart, the admins' writes (a 404 for anyone else; a
// history copy first; a log line). Every town, person and memory is invented.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const zlib = require('zlib');
const FS = require('../../vps/family-site.js');
const access = require('../../vps/cf-access.js');
const FA = require('../helpers/fake-access.js');
const RC = require('../../vps/family-recuerdos.js');
const E = require('../../js/recuerdos-engine.js');
const M = require('../../js/recuerdos-mapa-engine.js');

const REPO = path.join(__dirname, '..', '..');
const ADMIN = 'organiza@example.com';
const ANA = 'ana.prueba@example.com';
const key = FA.makeKey('mapa');
const R = '/api/family/recuerdos';

const TREE = { v: 1, imp: null, cfg: { map: {} }, P: { I1: { g: 'Ana', s: 'Prueba', e: [] }, I2: { g: 'Pedro', s: 'Ejemplo', e: [] } }, F: {} };
const TAPE = {
  v: 1, id: 'cinta-01', title: 'Cinta 1', duration: 2000,
  segments: [
    { id: 'cinta-01-01', start: 0, end: 300, date: { y: 1994, m: 12, d: 20 }, place: 'Villa Inventada', summary: 'Una cena en el patio.', people: [{ name: 'Ana', tree: 'I1' }] },
    { id: 'cinta-01-02', start: 300, end: 600, date: { y: 1987, m: 2, d: 3 }, place: 'Viaje por  Pueblo Norte\ty Caleta Sur', summary: 'Un viaje por dos pueblos.', people: [{ name: 'Pedro', tree: 'I2' }] },
    { id: 'cinta-01-03', start: 600, end: 900, date: { y: 1991, m: 5, d: 9 }, place: 'Puerto Lejano', summary: 'Los papás en un puerto.', aparte: 'viajes-papas' },
    { id: 'cinta-01-04', start: 900, end: 1200, place: 'Un lugar sin mapa', summary: 'Sin fecha ni mapa.' }
  ]
};
const LUGARES = {
  v: 1,
  spots: [
    { id: 'villa-inventada', name: 'Villa Inventada', lat: -33.1, lng: -71.2 },
    { id: 'pueblo-norte', name: 'Pueblo Norte', lat: -29.9, lng: -71.25 },
    { id: 'caleta-sur', name: 'Caleta Sur', lat: -41.4, lng: -73.1 },
    { id: 'puerto-lejano', name: 'Puerto Lejano', lat: 38.7, lng: -9.1 }
  ],
  places: {
    'Villa Inventada': ['villa-inventada'],
    'Viaje por Pueblo Norte y Caleta Sur': ['pueblo-norte', 'caleta-sur'],
    'Puerto Lejano': 'puerto-lejano'
  }
};
/** An encoded polyline (precision 2), as tools/build-recuerdos-geo.js writes one. */
function encode(pts) {
  const one = (n) => { let v = n < 0 ? ~(n << 1) : n << 1, s = ''; while (v >= 0x20) { s += String.fromCharCode((0x20 | (v & 0x1f)) + 63); v >>= 5; } return s + String.fromCharCode(v + 63); };
  let s = '', py = 0, px = 0;
  for (const [lat, lng] of pts) { const y = Math.round(lat * 100), x = Math.round(lng * 100); s += one(y - py) + one(x - px); py = y; px = x; }
  return s;
}

test('normalizeLugares: a good file as it is; a bad entry left out with its reason; never a throw', () => {
  const r = RC.normalizeLugares(LUGARES);
  expect(r.problems).toEqual([]);
  expect(r.v).toBe(1);
  expect(r.spots).toEqual(LUGARES.spots);
  // a place's text cleaned as a moment's place is; one id as text counts
  expect({ ...r.places }).toEqual({ 'Villa Inventada': ['villa-inventada'], 'Viaje por Pueblo Norte y Caleta Sur': ['pueblo-norte', 'caleta-sur'], 'Puerto Lejano': ['puerto-lejano'] });

  const bad = RC.normalizeLugares({
    v: 1,
    spots: [
      'no', { id: 'Mal Id', name: 'x', lat: 0, lng: 0 }, { id: '-guion', name: 'x', lat: 0, lng: 0 }, { id: 'a', name: '  ', lat: 0, lng: 0 },
      { id: 'b', name: 'B', lat: 91, lng: 0 }, { id: 'c', name: 'C', lat: 0, lng: -180.5 }, { id: 'd', name: 'D', lat: '-33', lng: 0 },
      { id: 'e', name: 7, lat: 0, lng: 0 }, { id: 'ok', name: ' Un\tpueblo ', lat: -33.123456789, lng: 70 }, { id: 'ok', name: 'Otra vez', lat: 1, lng: 1 },
      { id: 'largo', name: 'L'.repeat(70), lat: 1, lng: 1 }
    ],
    // (as JSON.parse reads a file: "__proto__" an own key, not the prototype)
    places: Object.assign(JSON.parse('{ "__proto__": ["ok"] }'), {
      'Bien': ['ok', 'ok', 'largo'], '   ': ['ok'], ['x'.repeat(101)]: ['ok'], 'Nada': ['zzz'], 'Raro': 5, ' Bien ': ['largo'],
      'Mitad': ['zzz', 'ok'], 'constructor': ['ok']
    })
  });
  expect(bad.spots).toEqual([{ id: 'ok', name: 'Un pueblo', lat: -33.12346, lng: 70 }, { id: 'largo', name: 'L'.repeat(60), lat: 1, lng: 1 }]);
  expect(bad.problems).toEqual([
    'spot 1: not an object; left out',
    'spot 2 (Mal Id): a bad id (1-40 of a-z, 0-9, -; not starting with -); left out',
    'spot 3 (-guion): a bad id (1-40 of a-z, 0-9, -; not starting with -); left out',
    'spot 4 (a): no name; left out',
    'spot 5 (b): lat is not a latitude (a number, -90 to 90); left out',
    'spot 6 (c): lng is not a longitude (a number, -180 to 180); left out',
    'spot 7 (d): lat is not a latitude (a number, -90 to 90); left out',
    'spot 8 (e): the name is text; left out',
    'spot 10 (ok): its id is used twice; left out',
    'spot 11 (largo): its name is cut at 60 characters',
    'place "": empty or longer than 100 characters; left out',
    'place "' + 'x'.repeat(40) + '": empty or longer than 100 characters; left out',
    'place "Nada": spot zzz is not there; left out of it',
    'place "Nada": no spot; left out',
    'place "Raro": not a list of spot ids; left out',
    'place "Bien": already there (the same text once cleaned); left out',
    'place "Mitad": spot zzz is not there; left out of it'
  ]);
  // each spot once; "constructor" and "__proto__" are just places
  expect(bad.places.Bien).toEqual(['ok', 'largo']);
  expect(bad.places.Mitad).toEqual(['ok']);
  expect(Object.keys(bad.places).sort()).toEqual(['Bien', 'Mitad', '__proto__', 'constructor']);
  expect(RC.lookupSpots('constructor', bad)).toEqual(['ok']);
  expect(RC.lookupSpots('toString', bad)).toEqual([]);
  // the whole file
  for (const [d, why] of [[null, 'not a JSON object'], [[], 'not a JSON object'], ['x', 'not a JSON object'], [{ v: 2 }, 'format v2 is not read (v 1 is)']]) {
    const n = RC.normalizeLugares(d);
    expect(n.spots).toEqual([]);
    expect(Object.keys(n.places)).toEqual([]);
    expect(n.problems).toEqual([why]);
  }
  expect(RC.normalizeLugares({ v: 1, spots: {}, places: [] }).problems).toEqual(['spots is not a list; no spots read', 'places is not an object; no places read']);
  expect(RC.normalizeLugares({}).problems).toEqual([]);
  // the limits: 1000 spots, 2000 places, 20 spots a place
  const many = RC.normalizeLugares({
    spots: Array.from({ length: 1003 }, (_, i) => ({ id: 's' + i, name: 'S' + i, lat: 0, lng: 0 })),
    places: Object.fromEntries(Array.from({ length: 2002 }, (_, i) => ['Lugar ' + i, i ? ['s' + (i % 900)] : Array.from({ length: 25 }, (_, j) => 's' + j)]))
  });
  expect(many.spots.length).toBe(1000);
  expect(Object.keys(many.places).length).toBe(2000);
  expect(many.places['Lugar 0'].length).toBe(20);
  expect(many.problems).toEqual(['more than 1000 spots; the rest left out', 'place "Lugar 0": more than 20 spots; the rest left out', 'more than 2000 places; the rest left out']);
});

test('the lookup: a place text -> its spots (several for a trip), cleaned as the site cleans it; a text not in the table, none', () => {
  const lug = RC.normalizeLugares(LUGARES);
  expect(RC.lookupSpots('Villa Inventada', lug)).toEqual(['villa-inventada']);
  expect(RC.lookupSpots('  Viaje por Pueblo Norte\ny  Caleta Sur ', lug)).toEqual(['pueblo-norte', 'caleta-sur']);
  expect(RC.lookupSpots('villa inventada', lug)).toEqual([]);   // exact text: capitals count
  expect(RC.lookupSpots('Otro pueblo', lug)).toEqual([]);
  expect(RC.lookupSpots('', lug)).toEqual([]);
  expect(RC.lookupSpots(null, lug)).toEqual([]);
  expect(RC.lookupSpots('Villa Inventada', null)).toEqual([]);
  // the memories: videos, albums and dated recordings alike
  const built = RC.buildAll({
    tapes: [RC.checkTape(TAPE, 'cinta-01', 2026).tape],
    albums: [{ id: 'paseo', title: 'Un paseo', date: '2001-03-04', place: 'Villa Inventada', members: [], tags: [], url: 'https://photos.app.goo.gl/x' }],
    songs: [{ id: 'cancion-1', title: 'Una canción', members: [], tags: [], recordings: [{ id: 'a'.repeat(32), date: '2005-06-07', place: 'Puerto Lejano', type: 'audio/mpeg' }] }],
    roster: [], person: () => null, say: () => {}, lugares: lug
  });
  const by = Object.fromEntries(built.memories.map(m => [m.id, m.spots]));
  expect(by).toEqual({
    'v-cinta-01-01': ['villa-inventada'], 'v-cinta-01-02': ['pueblo-norte', 'caleta-sur'], 'v-cinta-01-03': ['puerto-lejano'], 'v-cinta-01-04': undefined,
    'a-paseo': ['villa-inventada'], ['r-' + 'a'.repeat(32)]: ['puerto-lejano']
  });
  // without a table nobody has spots
  expect(RC.buildAll({ tapes: [RC.checkTape(TAPE, 'cinta-01', 2026).tape], roster: [], person: () => null, say: () => {} }).memories.some(m => m.spots)).toBe(false);
  // a new spot's id from its name
  expect(RC.spotId('Caleta Ñandú del Río', new Set())).toBe('caleta-nandu-del-rio');
  expect(RC.spotId('Caleta Ñandú del Río', new Set(['caleta-nandu-del-rio', 'caleta-nandu-del-rio-2']))).toBe('caleta-nandu-del-rio-3');
  expect(RC.spotId('¿?', new Set())).toBe('lugar');
});

test('the outlines: an encoded polyline decoded back to [lat, lng]', () => {
  const pts = [[-33.45, -70.66], [-33.5, -70.6], [-36.82, -73.05], [10, 170.25]];
  expect(M.decode(encode(pts))).toEqual(pts);
  expect(M.decode('')).toEqual([]);
  expect(M.decode('~')).toEqual([]);   // cut short: what was whole
  // the bundled file: every ring decodes inside the world, Chile and its 16 regions are there
  const w = {};
  new Function('window', fs.readFileSync(path.join(REPO, 'js/recuerdos-geo.js'), 'utf8'))(w);
  const G = /** @type {any} */ (w).RecuerdosGeo;
  expect(G.countries.length).toBeGreaterThan(200);
  expect(G.regions.length).toBe(16);
  expect(G.countries.find(c => c.id === 'chl')).toMatchObject({ es: 'Chile' });
  for (const c of G.countries.concat(G.regions)) for (const r of c.r) for (const [lat, lng] of M.decode(r)) {
    if (Math.abs(lat) > 90 || Math.abs(lng) > 180) throw new Error(c.id + ' out of range');
  }
  expect(fs.statSync(path.join(REPO, 'js/recuerdos-geo.js')).size).toBeLessThan(300 * 1024);
  // its letters never spell a word the repository's content check looks for (the build moves a point when they would)
  const check = /\bgrep -r -i -E "([^"]+)"/.exec(fs.readFileSync(path.join(REPO, 'CONTRIBUTING.md'), 'utf8'));
  expect(check).not.toBe(null);
  expect(new RegExp(/** @type {any} */ (check)[1], 'i').test(fs.readFileSync(path.join(REPO, 'js/recuerdos-geo.js'), 'utf8'))).toBe(false);
});

test('the projections: Chile true to shape around 36°S, the world in Equal Earth', () => {
  // Chile: 10 units a degree of latitude, longitude from 71°W squeezed by cos 36°
  expect(M.project('chile', -36, -71)).toEqual([0, 360]);
  const [x, y] = M.project('chile', -33, -70);
  expect(y).toBe(330);
  expect(x).toBeCloseTo(10 * Math.cos(36 * Math.PI / 180), 9);
  // a degree east and a degree north are about as long on the map at 36°S
  const a = M.project('chile', -36, -71), b = M.project('chile', -36, -70), c = M.project('chile', -35, -71);
  expect((b[0] - a[0]) / (a[1] - c[1])).toBeCloseTo(Math.cos(36 * Math.PI / 180), 9);
  // Equal Earth: the origin, the equator's ends, the poles (Šavrič et al. 2018: x ±2.7066, y ±1.3173 for R = 1)
  expect(M.project('mundo', 0, 0).map(v => v + 0)).toEqual([0, 0]);
  expect(M.project('mundo', 0, 180)[0]).toBeCloseTo(270.66, 1);
  expect(M.project('mundo', 0, -180)[0]).toBeCloseTo(-270.66, 1);
  expect(M.project('mundo', 90, 0)[1]).toBeCloseTo(-131.73, 1);
  expect(M.project('mundo', -90, 0)[1]).toBeCloseTo(131.73, 1);
  // north is up, east to the right, in both
  for (const f of ['chile', 'mundo']) {
    expect(M.project(f, -30, -70)[1]).toBeLessThan(M.project(f, -40, -70)[1]);
    expect(M.project(f, -30, -70)[0]).toBeLessThan(M.project(f, -30, -60)[0]);
  }
  // the framings: Chile's first view holds Arica to Cape Horn, the world's North America, Europe and Chile
  const box = M.FRAMES.chile.box, inBox = (f, lat, lng) => { const p = M.project(f, lat, lng), q = M.FRAMES[f].box; return p[0] >= q[0] && p[0] <= q[0] + q[2] && p[1] >= q[1] && p[1] <= q[1] + q[3]; };
  expect(box[3]).toBeGreaterThan(box[2]);
  expect(inBox('chile', -18.48, -70.3) && inBox('chile', -55.98, -67.27) && inBox('chile', -33.45, -70.66)).toBe(true);
  expect(inBox('mundo', 39.74, -104.99) && inBox('mundo', -53.16, -70.91) && inBox('mundo', 38.72, -9.14)).toBe(true);
  // a ring as an SVG path, a repeated point once
  expect(M.ringPath('chile', [[-36, -71], [-36, -71], [-35, -71], [-35, -70]])).toBe('M0 360L0 350L8.1 350Z');
  expect(M.ringPath('chile', [[-36, -71]])).toBe('');
});

test('nearby dots merge at a low zoom and part when zoomed in; the merged dot sits at their weighted middle', () => {
  const pts = [{ id: 'a', x: 0, y: 0, n: 3 }, { id: 'b', x: 1, y: 0, n: 1 }, { id: 'c', x: 100, y: 0, n: 2 }];
  // 1 unit = 1 px: a and b touch (9-ish px dots), c is far
  let cl = M.cluster(pts, 1);
  expect(cl.map(c => c.ids)).toEqual([['a', 'b'], ['c']]);
  expect(cl[0]).toMatchObject({ n: 4, x: 0.25, y: 0 });
  // zoomed in 40 times: 1 unit = 40 px, all apart
  cl = M.cluster(pts, 1 / 40);
  expect(cl.map(c => c.ids)).toEqual([['a'], ['c'], ['b']]);
  // zoomed far out: all one
  cl = M.cluster(pts, 20);
  expect(cl).toEqual([{ ids: ['a', 'c', 'b'], x: (0 * 3 + 100 * 2 + 1) / 6, y: 0, n: 6 }]);
  // the input's order does not matter; no memories, no dot
  expect(M.cluster(pts.slice().reverse(), 1)).toEqual(M.cluster(pts, 1));
  expect(M.cluster([{ id: 'z', x: 0, y: 0, n: 0 }], 1)).toEqual([]);
  // the dots grow with the square root, within 9 and 24 px
  expect(M.dotRadius(1)).toBeCloseTo(9.2, 5);
  expect(M.dotRadius(4)).toBeGreaterThan(M.dotRadius(1));
  expect(M.dotRadius(10000)).toBe(24);
});

test('coordinates pasted as text: checked and rounded', () => {
  expect(M.parseCoords('-33.45, -70.66')).toEqual({ lat: -33.45, lng: -70.66 });
  expect(M.parseCoords(' -33.45 -70.66 ')).toEqual({ lat: -33.45, lng: -70.66 });
  expect(M.parseCoords('(-33.4489; -70.6693)')).toEqual({ lat: -33.4489, lng: -70.6693 });
  expect(M.parseCoords('−33.45, −70.66')).toEqual({ lat: -33.45, lng: -70.66 });
  expect(M.parseCoords('33.45° S, 70.66° O')).toEqual({ lat: -33.45, lng: -70.66 });
  expect(M.parseCoords('39.7 N 105.0 W')).toEqual({ lat: 39.7, lng: -105 });
  expect(M.parseCoords('-33.123456789, -70.1')).toEqual({ lat: -33.12346, lng: -70.1 });
  for (const bad of ['', 'hola', '-33.45', '-91, 0', '0, 181', '-33,45, -70,66', '-33.45 S, -70 W', '1, 2, 3', null]) expect(M.parseCoords(bad), String(bad)).toBe(null);
  expect(M.okCoords(-90, 180)).toBe(true);
  expect(M.okCoords(NaN, 0)).toBe(false);
});

test('which country, which region: inside the outline, or the nearest within 0.6° (a town on the coast)', () => {
  // an invented square country with two regions
  const sq = (s, w, n, e) => encode([[s, w], [s, e], [n, e], [n, w]]);
  const geo = {
    countries: [{ id: 'chl', es: 'Chile', en: 'Chile', b: [-72, -40, -70, -30], r: [sq(-40, -72, -30, -70)] }, { id: 'xyz', es: 'Inventada', en: 'Invented', b: [0, 0, 10, 10], r: [sq(0, 0, 10, 10)] }],
    regions: [{ id: 'no', es: 'Norte', b: [-72, -35, -70, -30], r: [sq(-35, -72, -30, -70)] }, { id: 'su', es: 'Sur', b: [-72, -40, -70, -35], r: [sq(-40, -72, -35, -70)] }]
  };
  expect(M.inRing(-33, -71, M.decode(geo.countries[0].r[0]))).toBe(true);
  expect(M.inRing(-33, -69, M.decode(geo.countries[0].r[0]))).toBe(false);
  expect(M.locate(geo, -33, -71)).toEqual({ country: { id: 'chl', es: 'Chile', en: 'Chile' }, region: { id: 'no', es: 'Norte' } });
  expect(M.locate(geo, -38, -71)).toMatchObject({ region: { id: 'su' } });
  expect(M.locate(geo, -38, -72.4)).toMatchObject({ country: { id: 'chl' }, region: { id: 'su' } });   // just off the coast
  expect(M.locate(geo, 5, 5)).toEqual({ country: { id: 'xyz', es: 'Inventada', en: 'Invented' }, region: null });
  expect(M.locate(geo, -38, -80)).toEqual({ country: null, region: null });   // at sea
  expect(M.locate(null, 5, 5)).toEqual({ country: null, region: null });
  expect(M.locate(geo, 95, 5)).toEqual({ country: null, region: null });
  // the bundled outlines
  const w = {};
  new Function('window', fs.readFileSync(path.join(REPO, 'js/recuerdos-geo.js'), 'utf8'))(w);
  const G = /** @type {any} */ (w).RecuerdosGeo;
  expect(M.locate(G, -33.45, -70.66)).toMatchObject({ country: { id: 'chl' }, region: { es: 'Región Metropolitana' } });
  expect(M.locate(G, -33.03, -71.63)).toMatchObject({ country: { id: 'chl' }, region: { es: 'Valparaíso' } });
  expect(M.locate(G, -53.16, -70.91)).toMatchObject({ country: { id: 'chl' }, region: { es: 'Magallanes' } });
  expect(M.locate(G, -32.89, -68.83)).toEqual({ country: { id: 'arg', es: 'Argentina', en: 'Argentina' }, region: null });
  expect(M.locate(G, 39.74, -104.99).country.id).toBe('usa');
});

test('the year range (decades), a spot\'s memories and order, the place texts no spot has', () => {
  const list = [
    { id: 'v-a', place: 'Villa', spots: ['villa'], date: { y: 1994, m: 12, d: 20 } },
    { id: 'v-b', place: 'Villa', spots: ['villa'], date: { y: 1987 } },
    { id: 'v-c', place: 'Viaje', spots: ['norte', 'sur', 'norte'], date: { y: 1987, m: 2 } },
    { id: 'v-d', place: 'Villa', spots: ['villa'], date: null },
    { id: 'v-e', place: 'Sin mapa', date: { y: 2001 } },
    { id: 'v-f', place: 'Sin mapa', spots: [] },
    { id: 'v-g', place: 'Otro', date: { y: 2001 } },
    { id: 'v-h', place: '' }
  ];
  expect(M.decadeOf(list[0])).toBe(1990);
  expect(M.decadeOf(list[3])).toBe(null);
  expect(list.filter(m => M.inYears(m, null, null)).length).toBe(8);
  expect(list.filter(m => M.inYears(m, 1980, 1980)).map(m => m.id)).toEqual(['v-b', 'v-c']);
  expect(list.filter(m => M.inYears(m, 1990, null)).map(m => m.id)).toEqual(['v-a', 'v-e', 'v-g']);   // undated out once there is a range
  const by = M.bySpot(list);
  expect(Object.keys(by).sort()).toEqual(['norte', 'sur', 'villa']);
  expect(by.norte.map(m => m.id)).toEqual(['v-c']);   // once, though twice in its spots
  expect(M.spotOrder(by.villa, 'new').map(m => m.id)).toEqual(['v-a', 'v-b', 'v-d']);
  expect(M.spotOrder(by.villa, 'old').map(m => m.id)).toEqual(['v-b', 'v-a', 'v-d']);   // undated last either way
  expect(M.unplaced(list)).toEqual([{ place: 'Sin mapa', n: 2 }, { place: 'Otro', n: 1 }]);
});

test('the timeline\'s sitio= filter (a spot of the map), in the address; lugar= is still the place\'s text', () => {
  const list = [{ id: 'v-a', kind: 'video', place: 'Villa', spots: ['villa'] }, { id: 'v-b', kind: 'video', place: 'Viaje', spots: ['norte', 'villa'] }, { id: 'v-c', kind: 'video', place: 'Villa' }];
  const f = E.normFilters({ spot: 'villa' });
  expect(list.filter(m => E.matches(m, f)).map(m => m.id)).toEqual(['v-a', 'v-b']);
  expect(list.filter(m => E.matches(m, E.normFilters({ place: 'villa' }))).map(m => m.id)).toEqual(['v-a', 'v-c']);
  expect(E.normFilters({ spot: '../x' }).spot).toBe('');
  expect(E.readQuery('?sitio=villa&lugar=Villa')).toMatchObject({ spot: 'villa', place: 'Villa' });
  expect(E.readQuery('?sitio=Mal%20Id').spot).toBe('');
  expect(E.writeQuery({ spot: 'villa' })).toBe('?sitio=villa');
  expect(E.writeQuery({ spot: 'villa', person: 't:I1' })).toBe('?persona=t%3AI1&sitio=villa');
});

test('moments set apart: off the map unless their group is on (the server still gives their spots)', () => {
  const lug = RC.normalizeLugares(LUGARES);
  const mem = RC.buildAll({ tapes: [RC.checkTape(TAPE, 'cinta-01', 2026).tape], roster: [], person: () => null, say: () => {}, lugares: lug }).memories;
  expect(mem.find(m => m.id === 'v-cinta-01-03')).toMatchObject({ aparte: 'viajes-papas', spots: ['puerto-lejano'] });
  expect(Object.keys(M.bySpot(E.apart(mem, []))).sort()).toEqual(['caleta-sur', 'pueblo-norte', 'villa-inventada']);
  expect(Object.keys(M.bySpot(E.apart(mem, ['viajes-papas']))).sort()).toEqual(['caleta-sur', 'pueblo-norte', 'puerto-lejano', 'villa-inventada']);
});

test.describe('the server', () => {
  test.describe.configure({ mode: 'serial' });
  /** @type {any} */ let jwks;
  /** @type {any} */ let S;
  const logs = /** @type {string[]} */ ([]);
  test.beforeAll(async () => {
    jwks = await FA.jwksServer([key]);
    const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'family-mapa-'));
    const put = (rel, data) => { const f = path.join(dataDir, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, typeof data === 'string' ? data : JSON.stringify(data, null, 1)); };
    const d = zlib.gzipSync(Buffer.from(JSON.stringify(TREE))).toString('base64');
    put('_household/family_tree_1.json', JSON.stringify({ i: 1, ts: 7, d }));
    put('_household/family_tree.json', JSON.stringify({ v: 2, ts: 7, parts: 1, enc: 'gzip64', len: d.length, people: 2 }));
    put('_recuerdos/videos/cinta-01.json', TAPE);
    put('_recuerdos/lugares.json', LUGARES);
    const verifier = access.createVerifier({ team: FA.TEAM, aud: FA.AUD, certsUrl: jwks.url });
    const server = http.createServer(FS.createHandler({ openDoor: true, dataDir, rootDir: REPO, verifier, admins: [ADMIN], log: (m) => logs.push(m), now: () => new Date('2026-12-07T20:00:00Z'), activity: { flushMs: -1 } }));
    await new Promise(r => server.listen(0, '127.0.0.1', () => r(null)));
    const base = 'http://127.0.0.1:' + /** @type {any} */ (server.address()).port;
    const json = async (method, url, as, body) => {
      const h = { 'cf-access-jwt-assertion': FA.sign(key, { email: as }) };
      if (body !== undefined) h['content-type'] = 'application/json';
      const r = await fetch(base + url, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
      return { status: r.status, body: await r.json().catch(() => null) };
    };
    const file = () => JSON.parse(fs.readFileSync(path.join(dataDir, '_recuerdos/lugares.json'), 'utf8'));
    const hist = () => { try { return fs.readdirSync(path.join(dataDir, '_recuerdos/history/_lugares')); } catch { return []; } };
    S = { json, put, file, hist, dataDir, close: async () => { await new Promise(r => server.close(r)); fs.rmSync(dataDir, { recursive: true, force: true }); } };
    await json('GET', '/api/me', ADMIN);
    await json('PUT', '/api/family/config', ADMIN, { apps: { recuerdos: true } });
    await json('POST', '/api/family/members', ADMIN, { treeId: 'I1', email: ANA });
    await json('GET', '/api/me', ANA);
  });
  test.afterAll(async () => { await S.close(); await new Promise(r => jwks.server.close(r)); });

  test('the list: each memory with its spots; the spots to everyone, the place texts to admins only', async () => {
    const r = await S.json('GET', R, ANA);
    expect(r.status).toBe(200);
    const by = Object.fromEntries(r.body.memories.map(m => [m.id, m.spots]));
    expect(by).toEqual({ 'v-cinta-01-01': ['villa-inventada'], 'v-cinta-01-02': ['pueblo-norte', 'caleta-sur'], 'v-cinta-01-03': ['puerto-lejano'], 'v-cinta-01-04': undefined });
    expect(r.body.lugares).toEqual({ spots: LUGARES.spots });
    const a = await S.json('GET', R, ADMIN);
    expect(a.body.lugares.places).toEqual({ 'Villa Inventada': ['villa-inventada'], 'Viaje por Pueblo Norte y Caleta Sur': ['pueblo-norte', 'caleta-sur'], 'Puerto Lejano': ['puerto-lejano'] });
  });

  test('a hand edit of lugares.json shows on the next request (no restart); a broken file is no map, not an error', async () => {
    const f = S.file();
    f.spots[0].name = 'Villa Inventada Alta';
    S.put('_recuerdos/lugares.json', f);
    let r = await S.json('GET', R, ANA);
    expect(r.body.lugares.spots[0].name).toBe('Villa Inventada Alta');
    S.put('_recuerdos/lugares.json', '{ "v": 1, "spots": [');
    r = await S.json('GET', R, ANA);
    expect(r.status).toBe(200);
    expect(r.body.lugares).toEqual({ spots: [] });
    expect(r.body.memories.some(m => m.spots)).toBe(false);
    expect(logs).toContain('[family] recuerdos: lugares.json: not readable JSON');
    S.put('_recuerdos/lugares.json', LUGARES);
    expect((await S.json('GET', R, ANA)).body.lugares.spots.length).toBe(4);
  });

  test('only an admin adds, changes or deletes a spot or a place\'s spots; for anyone else the routes are not there', async () => {
    const spot = { name: 'Caleta Nueva', lat: -30.5, lng: -71.7 };
    for (const [m, u, b] of [['POST', R + '/lugares/spots', spot], ['PUT', R + '/lugares/spots/villa-inventada', spot], ['DELETE', R + '/lugares/spots/villa-inventada', undefined],
      ['PUT', R + '/lugares/places', { place: 'Un lugar sin mapa', spots: ['villa-inventada'] }], ['GET', R + '/lugares/spots', undefined]]) {
      expect((await S.json(m, u, ANA, b)).status, m + ' ' + u).toBe(404);
    }
    expect(S.hist()).toEqual([]);
    // checked strictly: refused, never cut
    for (const [change, error] of [
      [{ name: '' }, 'no name'], [{ name: 'N'.repeat(61) }, 'the name is at most 60 characters'], [{ lat: -91 }, 'lat is not a latitude (a number, -90 to 90)'],
      [{ lng: '70' }, 'lng is not a longitude (a number, -180 to 180)'], [{ place: 'p'.repeat(101) }, 'place: 1-100 characters']
    ]) {
      expect(await S.json('POST', R + '/lugares/spots', ADMIN, Object.assign({}, spot, change)), JSON.stringify(change)).toEqual({ status: 400, body: { error } });
    }
    expect((await S.json('POST', R + '/lugares/spots', ADMIN, 'x')).status).toBe(400);
    expect(S.hist()).toEqual([]);

    // a new spot, given at once to a place text: the file written whole, the one before kept first, a log line
    let r = await S.json('POST', R + '/lugares/spots', ADMIN, Object.assign({}, spot, { place: '  Un lugar  sin mapa ' }));
    expect(r).toEqual({ status: 200, body: { ok: true, id: 'caleta-nueva', spot: { id: 'caleta-nueva', name: 'Caleta Nueva', lat: -30.5, lng: -71.7 } } });
    expect(S.hist().length).toBe(1);
    expect(S.file().places['Un lugar sin mapa']).toEqual(['caleta-nueva']);
    expect(logs.some(l => /^\[family\] recuerdos: spot caleta-nueva added \(with a place\) by p[a-f0-9]{12}$/.test(l))).toBe(true);
    let list = (await S.json('GET', R, ANA)).body.memories;
    expect(list.find(m => m.id === 'v-cinta-01-04').spots).toEqual(['caleta-nueva']);
    // the same name again: another id
    r = await S.json('POST', R + '/lugares/spots', ADMIN, spot);
    expect(r.body.id).toBe('caleta-nueva-2');

    // a place's spots: several; unknown ids refused; [] takes it out of the table
    r = await S.json('PUT', R + '/lugares/places', ADMIN, { place: 'Villa Inventada', spots: ['villa-inventada', 'caleta-nueva-2', 'villa-inventada'] });
    expect(r).toEqual({ status: 200, body: { ok: true } });
    expect(S.file().places['Villa Inventada']).toEqual(['villa-inventada', 'caleta-nueva-2']);
    expect((await S.json('PUT', R + '/lugares/places', ADMIN, { place: 'Villa Inventada', spots: ['no-existe'] }))).toEqual({ status: 400, body: { error: 'no such spot: no-existe' } });
    expect((await S.json('PUT', R + '/lugares/places', ADMIN, { place: 'Villa Inventada', spots: 'villa-inventada' })).status).toBe(400);
    expect((await S.json('PUT', R + '/lugares/places', ADMIN, { place: '', spots: [] })).status).toBe(400);
    expect((await S.json('PUT', R + '/lugares/places', ADMIN, { place: 'Villa Inventada', spots: Array.from({ length: 21 }, () => 'villa-inventada') })).status).toBe(400);
    r = await S.json('PUT', R + '/lugares/places', ADMIN, { place: 'Puerto Lejano', spots: [] });
    expect(r.status).toBe(200);
    expect('Puerto Lejano' in S.file().places).toBe(false);
    expect((await S.json('GET', R, ANA)).body.memories.find(m => m.id === 'v-cinta-01-03').spots).toBe(undefined);

    // a spot changed
    r = await S.json('PUT', R + '/lugares/spots/caleta-nueva-2', ADMIN, { name: 'Caleta Otra', lat: -30.6, lng: -71.8 });
    expect(r.body).toEqual({ ok: true, id: 'caleta-nueva-2', spot: { id: 'caleta-nueva-2', name: 'Caleta Otra', lat: -30.6, lng: -71.8 } });
    expect((await S.json('PUT', R + '/lugares/spots/caleta-nueva-2', ADMIN, { name: 'x', lat: 0, lng: 200 })).status).toBe(400);
    expect((await S.json('PUT', R + '/lugares/spots/no-existe', ADMIN, spot)).status).toBe(404);
    expect((await S.json('PUT', R + '/lugares/spots/Mal%20Id', ADMIN, spot)).status).toBe(404);
    expect((await S.json('PATCH', R + '/lugares/spots/caleta-nueva-2', ADMIN, spot)).status).toBe(405);

    // deleted: its mappings go (a place left with none goes too)
    r = await S.json('DELETE', R + '/lugares/spots/caleta-nueva-2', ADMIN);
    expect(r).toEqual({ status: 200, body: { ok: true, id: 'caleta-nueva-2' } });
    const f = S.file();
    expect(f.spots.map(s => s.id)).toEqual(['villa-inventada', 'pueblo-norte', 'caleta-sur', 'puerto-lejano', 'caleta-nueva']);
    expect(f.places['Villa Inventada']).toEqual(['villa-inventada']);
    r = await S.json('DELETE', R + '/lugares/spots/caleta-nueva', ADMIN);
    expect('Un lugar sin mapa' in S.file().places).toBe(false);
    expect((await S.json('DELETE', R + '/lugares/spots/caleta-nueva', ADMIN)).status).toBe(404);
    expect(S.hist().length).toBe(7);
    expect(logs.some(l => /^\[family\] recuerdos: spot caleta-nueva deleted by p[a-f0-9]{12}$/.test(l))).toBe(true);
  });

  test('with no file yet: no map, and the first spot makes it (0600)', async () => {
    fs.rmSync(path.join(S.dataDir, '_recuerdos/lugares.json'));
    expect((await S.json('GET', R, ANA)).body.lugares).toEqual({ spots: [] });
    const r = await S.json('POST', R + '/lugares/spots', ADMIN, { name: 'Villa Inventada', lat: -33.1, lng: -71.2, place: 'Villa Inventada' });
    expect(r.status).toBe(200);
    expect(S.file()).toEqual({ v: 1, spots: [{ id: 'villa-inventada', name: 'Villa Inventada', lat: -33.1, lng: -71.2 }], places: { 'Villa Inventada': ['villa-inventada'] } });
    expect(fs.statSync(path.join(S.dataDir, '_recuerdos/lugares.json')).mode & 0o777).toBe(0o600);
  });
});
