// @ts-check
// Recuerdos: "Colecciones" (the memories by theme, from their tags) and "Ver
// seguido" (a set of memories played one after another). The admin's file of
// touches to the themes (DATA_DIR/_recuerdos/colecciones.json:
// normalizeColecciones, a bad entry left out, never a crash), the cards
// (js/recuerdos-colecciones-engine.js: at least 3 memories, the moments set
// apart following the switch, a tag nobody planned for, spellings that fold
// the same, the admin's name, hiding, order and cover, a cover that stays the
// same), the play queue (only what has a clip, oldest first, a seeded
// shuffle that is the same for the same seed, how many were left out) and
// where a queue was left (resume), and the server through
// vps/family-site.js on a bare http server (127.0.0.1, a random port) over a
// temporary folder: the touches in the list, a hand edit read without a
// restart, a broken file no touches and one log line. Every memory, tag and
// person is invented.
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
const C = require('../../js/recuerdos-colecciones-engine.js');
const ART = (() => { const w = /** @type {any} */ ({}); new Function('window', fs.readFileSync(path.join(__dirname, '../../js/recuerdos-art.js'), 'utf8'))(w); return w.RecuerdosArt; })();

const REPO = path.join(__dirname, '..', '..');
const ADMIN = 'organiza@example.com';
const ANA = 'ana.prueba@example.com';
const key = FA.makeKey('colecciones');
const R = '/api/family/recuerdos';

/** An invented memory as the list gives one. */
function mem(id, y, tags, o = {}) {
  const kind = id.startsWith('a-') ? 'album' : id.startsWith('r-') ? 'recording' : 'video';
  const m = { id, kind, date: y === null ? { y: null, m: null, d: null, approx: false, label: 'Sin fecha' } : { y, m: o.m || 1, d: o.d || 1, approx: false }, title: 'Recuerdo ' + id, tags, people: [], cover: o.cover === false ? null : '/api/family/recuerdos/poster/' + id.slice(2) + '.jpg', open: {} };
  if (kind === 'video') m.open = { clip: o.clip === false ? null : '/api/family/recuerdos/clip/' + id.slice(2) + '.mp4', tape: o.tape || 'cinta-01', start: o.start || 0 };
  if (o.aparte) m.aparte = o.aparte;
  return m;
}
const LIST = [
  mem('v-c1-01', 1994, ['Verano', 'playa']),
  mem('v-c1-02', 1988, ['verano']),
  mem('v-c1-03', 2007, ['VERANO ', 'paseo en globo']),
  mem('a-album-uno', 1999, ['verano']),
  mem('v-c1-04', 1991, ['Cumpleaños']),
  mem('v-c1-05', 1992, ['cumpleanos', 'cumpleaños']),
  mem('v-c1-06', null, ['Cumpleaños']),
  mem('v-c1-07', 1985, ['playa'], { aparte: 'viajes-papas' }),
  mem('v-c1-08', 1986, ['playa'], { aparte: 'viajes-papas' }),
  mem('v-c1-09', 2001, ['paseo en globo']),
  mem('v-c1-10', 2002, ['paseo en globo'])
];

test('the cards: themes with at least 3 memories the viewer sees, most first; spellings that fold the same are one', () => {
  const shown = E.apart(LIST, []);
  const cards = C.collections(shown, null);
  expect(cards.map(c => [c.key, c.n])).toEqual([['verano', 4], ['cumpleanos', 3], ['paseo en globo', 3]]);
  const v = cards[0];
  expect(v.name).toBe('Veranos');                       // a common theme: its own words
  expect(v.icon).toBe('verano');
  expect([v.from, v.to]).toEqual([1988, 2007]);
  expect(C.yearSpan(v)).toBe('1988–2007');
  expect(v.ids.sort()).toEqual(['a-album-uno', 'v-c1-01', 'v-c1-02', 'v-c1-03']);
  // an undated memory counts, the years come from the dated ones
  const cu = cards[1];
  expect([cu.n, cu.from, cu.to, C.yearSpan(cu)]).toEqual([3, 1991, 1992, '1991–1992']);
  expect(cu.tag).toBe('Cumpleaños');                    // the spelling most used, for the address
  // a theme nobody planned for: as written, a capital first, the generic icon
  const g = cards[2];
  expect([g.name, g.icon, C.yearSpan(g)]).toEqual(['Paseo en globo', 'tema', '2001–2007']);
  // in English the common ones change their words; the others stay as written
  expect(C.collections(shown, null, { lang: 'en' }).map(c => c.name)).toEqual(['Summers', 'Birthdays', 'Paseo en globo']);
  // a lower minimum (and nothing given at all) are fine
  expect(C.collections(shown, null, { min: 1 }).map(c => c.key)).toEqual(['verano', 'cumpleanos', 'paseo en globo', 'playa']);
  expect(C.collections([], null)).toEqual([]);
  expect(C.collections(/** @type {any} */ (null), null)).toEqual([]);
  // one year: "1994"; none dated: ''
  expect(C.yearSpan({ from: 1994, to: 1994 })).toBe('1994');
  expect(C.yearSpan({ from: null, to: null })).toBe('');
});

test('moments set apart follow the switch: off, their theme may fall under 3; on, they count', () => {
  expect(C.collections(E.apart(LIST, []), null).some(c => c.key === 'playa')).toBe(false);
  const on = C.collections(E.apart(LIST, ['viajes-papas']), null);
  expect(on.find(c => c.key === 'playa')).toMatchObject({ n: 3, from: 1985, to: 1994, name: 'La playa', icon: 'playa' });
});

test('every theme has a drawing: the common ones their own, any other the generic one', () => {
  const icons = new Set(Object.values(C.TEMAS).map(t => t.icon));
  for (const i of icons) expect(Object.prototype.hasOwnProperty.call(ART.TEMA, i), i).toBe(true);
  expect(ART.tema('verano')).toContain('<svg class="rc-ico"');
  expect(ART.tema('nada-de-esto')).toBe(ART.tema('tema'));
  expect(C.temaInfo('familia ejemplo', 'familia Ejemplo', 'es')).toEqual({ name: 'Familia Ejemplo', icon: 'familia' });
});

test('the cover: one of the theme\'s pictures, the same on every load; an admin\'s pick when it is in the theme', () => {
  const shown = E.apart(LIST, []);
  const a = C.collections(shown, null)[0].cover, b = C.collections(shown.slice().reverse(), null)[0].cover;
  expect(a).toBe(b);
  expect(['a-album-uno', 'v-c1-01', 'v-c1-02', 'v-c1-03']).toContain(a);
  // a memory more in the theme keeps the cover unless it is the new pick (it is chosen by the theme's name and the id)
  const more = shown.concat([mem('v-c1-99', 1990, ['verano'])]);
  const c2 = C.collections(more, null)[0].cover;
  expect(c2 === a || c2 === 'v-c1-99').toBe(true);
  // a memory with a picture before one without
  const pics = [mem('v-x-1', 1990, ['t'], { cover: false }), mem('v-x-2', 1991, ['t'], { cover: false }), mem('v-x-3', 1992, ['t'])];
  expect(C.collections(pics, null)[0].cover).toBe('v-x-3');
  // none has one: still one of them (the page draws its placeholder)
  expect(['v-x-1', 'v-x-2']).toContain(C.coverOf('t', pics.slice(0, 2), null));
  // the admin's, when it is in the theme; else the usual one
  expect(C.collections(shown, { temas: { verano: { cover: 'v-c1-02' } } })[0].cover).toBe('v-c1-02');
  expect(C.collections(shown, { temas: { verano: { cover: 'v-c1-09' } } })[0].cover).toBe(a);
});

test('an admin\'s touches: a name, hidden, an order before the counts', () => {
  const shown = E.apart(LIST, []);
  const over = RC.normalizeColecciones({ v: 1, temas: { 'Paseo en Globo': { name: 'En globo', order: 1 }, 'Cumpleaños': { hidden: true }, verano: { order: 5 } } });
  expect(over.problems).toEqual([]);
  const cards = C.collections(shown, over);
  expect(cards.map(c => [c.key, c.name, c.order])).toEqual([['paseo en globo', 'En globo', 1], ['verano', 'Veranos', 5]]);
  // a hidden theme stays hidden whatever its count; a touch to a theme that is not there does nothing
  expect(C.collections(shown, RC.normalizeColecciones({ temas: { 'no hay': { name: 'X' } } })).length).toBe(3);
});

test('normalizeColecciones: a good file as it is; a bad field or entry left out with its reason; never a throw', () => {
  const good = { v: 1, temas: { 'Cumpleaños': { name: '  Los   cumpleaños ', hidden: false, cover: 'v-cinta-01-02', order: -2 }, verano: { hidden: true } } };
  const r = RC.normalizeColecciones(good);
  expect(r.problems).toEqual([]);
  expect({ ...r.temas }).toEqual({ cumpleanos: { name: 'Los cumpleaños', cover: 'v-cinta-01-02', order: -2 }, verano: { hidden: true } });
  expect(Object.getPrototypeOf(r.temas)).toBe(null);

  const bad = RC.normalizeColecciones({
    v: 1,
    temas: {
      '': { name: 'x' }, ['t'.repeat(31)]: { name: 'x' }, 'cumpleaños': { name: 'Uno' }, 'CUMPLEANOS': { name: 'Dos' },
      lista: ['no'], nada: {}, nombre: { name: 7 }, largo: { name: 'N'.repeat(50) }, oculto: { hidden: 'si' },
      tapa: { cover: '../x.jpg' }, orden: { order: 1.5 }, grande: { order: 5000 }, constructor: { name: 'Constructor' }
    }
  });
  expect({ ...bad.temas }).toEqual({ cumpleanos: { name: 'Uno' }, largo: { name: 'N'.repeat(40) }, constructor: { name: 'Constructor' } });
  expect(bad.problems).toEqual([
    'tema "": empty or longer than 30 characters; left out',
    'tema "' + 't'.repeat(31) + '": empty or longer than 30 characters; left out',
    'tema "CUMPLEANOS": already there (the same tag once folded); left out',
    'tema "lista": not an object; left out',
    'tema "nada": nothing to use; left out',
    'tema "nombre": name is not text (or empty); ignored',
    'tema "nombre": nothing to use; left out',
    'tema "largo": its name is cut at 40 characters',
    'tema "oculto": hidden is true or false; ignored',
    'tema "oculto": nothing to use; left out',
    'tema "tapa": cover is not a memory id (v-<segment id>, a-<album id>, r-<recording id>); ignored',
    'tema "tapa": nothing to use; left out',
    'tema "orden": order is a whole number from -999 to 999; ignored',
    'tema "orden": nothing to use; left out',
    'tema "grande": order is a whole number from -999 to 999; ignored',
    'tema "grande": nothing to use; left out'
  ]);
  for (const x of [null, 7, 'x', [], { v: 2 }, { temas: [] }, { temas: 'x' }]) {
    const n = RC.normalizeColecciones(x);
    expect(n.v).toBe(1);
    expect({ ...n.temas }).toEqual({});
  }
  expect(RC.normalizeColecciones({ v: 1 }).problems).toEqual([]);
  expect(RC.normalizeColecciones({ v: 2 }).problems).toEqual(['format v2 is not read (v 1 is)']);
  // at most 500 themes
  const many = {}; for (let i = 0; i < 510; i++) many['t' + i] = { order: 1 };
  const m = RC.normalizeColecciones({ temas: many });
  expect(Object.keys(m.temas).length).toBe(500);
  expect(m.problems).toEqual(['more than 500 temas; the rest left out']);
});

test('the play queue: only memories with a clip, oldest first (undated last, a tape\'s moments in order); how many were left out', () => {
  const list = [
    mem('v-c2-02', 1994, [], { m: 3, tape: 'cinta-02', start: 50 }),
    mem('v-c2-01', 1994, [], { m: 3, tape: 'cinta-02', start: 10 }),
    mem('v-c1-01', 1994, [], { m: 3, tape: 'cinta-01', start: 900 }),
    mem('v-c0-01', null, []),
    mem('v-c3-01', 1980, []),
    mem('v-sin-clip', 1970, [], { clip: false }),
    mem('a-un-album', 1975, []),
    mem('r-' + 'a'.repeat(32), 1976, [])
  ];
  const q = C.playQueue(list);
  expect(q).toEqual({ ids: ['v-c3-01', 'v-c1-01', 'v-c2-01', 'v-c2-02', 'v-c0-01'], skipped: 3 });
  expect(C.playable(list[0])).toBe(true);
  expect(C.playable(list[5])).toBe(false);
  expect(C.playable(list[6])).toBe(false);
  expect(C.playable(Object.assign({}, list[0], { open: { clip: 'https://elsewhere.example/x.mp4' } }))).toBe(false);
  expect(C.playQueue([])).toEqual({ ids: [], skipped: 0 });
  // the same memory twice is once
  expect(C.playQueue([list[0], list[0]]).ids).toEqual(['v-c2-02']);
});

test('"Al azar": the same seed, the same order; another seed, most likely another; every clip once', () => {
  const list = []; for (let i = 0; i < 30; i++) list.push(mem('v-c1-' + String(i).padStart(2, '0'), 1980 + i, []));
  const a = C.playQueue(list, 12345).ids, b = C.playQueue(list, 12345).ids, c = C.playQueue(list, 777).ids;
  const plain = C.playQueue(list).ids;
  expect(a).toEqual(b);
  expect(a).not.toEqual(plain);
  expect(a).not.toEqual(c);
  expect(a.slice().sort()).toEqual(plain.slice().sort());
  // pinned: a change to the shuffle would change every shared "azar" link
  expect(C.shuffle(['a', 'b', 'c', 'd', 'e'], 42)).toEqual(['a', 'e', 'c', 'b', 'd']);
  // a seed that is not a whole number 1..2^32-1: oldest first
  for (const s of [0, -3, 1.5, 2 ** 33, NaN, '12', null]) expect(C.playQueue(list, /** @type {any} */ (s)).ids, String(s)).toEqual(plain);
});

test('where a queue was left: kept per queue in the tab, back to the start past the end, cleared at the end', () => {
  const data = {};
  const store = { getItem: (k) => (k in data ? data[k] : null), setItem: (k, v) => { data[k] = String(v); } };
  const k1 = C.queueKey(['v-a', 'v-b', 'v-c']), k2 = C.queueKey(['v-c', 'v-b', 'v-a']);
  expect(k1).not.toBe(k2);                        // another order is another queue
  expect(C.resumeAt(store, k1, 3)).toBe(0);
  C.resumeSave(store, k1, 2);
  C.resumeSave(store, k2, 1);
  expect(C.resumeAt(store, k1, 3)).toBe(2);
  expect(C.resumeAt(store, k2, 3)).toBe(1);
  expect(C.resumeAt(store, k1, 2)).toBe(0);       // fewer clips now: from the start
  C.resumeClear(store, k1);
  expect(C.resumeAt(store, k1, 3)).toBe(0);
  expect(C.resumeAt(store, k2, 3)).toBe(1);
  // at most 20 queues are kept, the oldest go
  for (let i = 0; i < 25; i++) C.resumeSave(store, 'q' + i, 1);
  expect(Object.keys(JSON.parse(data[C.RESUME])).length).toBe(20);
  // a broken store or none: from the start, never a throw
  data[C.RESUME] = '{nope';
  expect(C.resumeAt(store, k2, 3)).toBe(0);
  expect(C.resumeAt(null, k2, 3)).toBe(0);
  const angry = { getItem: () => { throw new Error('no'); }, setItem: () => { throw new Error('no'); } };
  expect(() => { C.resumeSave(angry, k1, 1); C.resumeClear(angry, k1); }).not.toThrow();
  expect(C.resumeAt(angry, k1, 3)).toBe(0);
});

test.describe('the server', () => {
  test.describe.configure({ mode: 'serial' });
  /** @type {any} */ let jwks;
  /** @type {any} */ let S;
  const logs = /** @type {string[]} */ ([]);
  const TREE = { v: 1, imp: null, cfg: { map: {} }, P: { I1: { g: 'Ana', s: 'Prueba', e: [] } }, F: {} };
  const TAPE = {
    v: 1, id: 'cinta-01', title: 'Cinta 1', duration: 2000,
    segments: [
      { id: 'cinta-01-01', start: 0, end: 300, date: { y: 1994, m: 12, d: 20 }, summary: 'Una tarde en la playa.', tags: ['playa'], clip: 'cinta-01-01.mp4' },
      { id: 'cinta-01-02', start: 300, end: 600, date: { y: 1995, m: 2, d: 3 }, summary: 'Otra tarde en la playa.', tags: ['Playa'], clip: 'cinta-01-02.mp4' },
      { id: 'cinta-01-03', start: 600, end: 900, date: { y: 1996, m: 1, d: 9 }, summary: 'La playa otra vez.', tags: ['playa'] }
    ]
  };
  test.beforeAll(async () => {
    jwks = await FA.jwksServer([key]);
    const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'family-colecciones-'));
    const put = (rel, data) => { const f = path.join(dataDir, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, typeof data === 'string' ? data : JSON.stringify(data, null, 1)); };
    const d = zlib.gzipSync(Buffer.from(JSON.stringify(TREE))).toString('base64');
    put('_household/family_tree_1.json', JSON.stringify({ i: 1, ts: 7, d }));
    put('_household/family_tree.json', JSON.stringify({ v: 2, ts: 7, parts: 1, enc: 'gzip64', len: d.length, people: 1 }));
    put('_recuerdos/videos/cinta-01.json', TAPE);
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
    S = { json, put, dataDir, close: async () => { await new Promise(r => server.close(r)); fs.rmSync(dataDir, { recursive: true, force: true }); } };
    await json('GET', '/api/me', ADMIN);
    await json('PUT', '/api/family/config', ADMIN, { apps: { recuerdos: true } });
    await json('POST', '/api/family/members', ADMIN, { treeId: 'I1', email: ANA });
    await json('GET', '/api/me', ANA);
  });
  test.afterAll(async () => { await S.close(); await new Promise(r => jwks.server.close(r)); });

  test('no file: no touches; a hand edit shows on the next request (no restart); a broken file is no touches, said once', async () => {
    let r = await S.json('GET', R, ANA);
    expect(r.status).toBe(200);
    expect(r.body.colecciones).toEqual({ temas: {} });
    // the tags as the cards are built from them, on the page
    const cards = C.collections(r.body.memories, r.body.colecciones);
    expect(cards.map(c => [c.key, c.n])).toEqual([['playa', 3]]);
    expect(C.playQueue(r.body.memories)).toEqual({ ids: ['v-cinta-01-01', 'v-cinta-01-02'], skipped: 1 });

    S.put('_recuerdos/colecciones.json', { v: 1, temas: { Playa: { name: 'Días de playa', cover: 'v-cinta-01-02' }, bad: { order: 'x' } } });
    r = await S.json('GET', R, ANA);
    expect(r.body.colecciones).toEqual({ temas: { playa: { name: 'Días de playa', cover: 'v-cinta-01-02' } } });
    expect(C.collections(r.body.memories, r.body.colecciones)[0]).toMatchObject({ name: 'Días de playa', cover: 'v-cinta-01-02' });
    expect(logs).toContain('[family] recuerdos: colecciones.json: tema "bad": order is a whole number from -999 to 999; ignored');

    S.put('_recuerdos/colecciones.json', '{ "v": 1, "temas": {');
    r = await S.json('GET', R, ANA);
    expect(r.status).toBe(200);
    expect(r.body.colecciones).toEqual({ temas: {} });
    expect(logs.filter(l => l === '[family] recuerdos: colecciones.json: not readable JSON').length).toBe(1);
    await S.json('GET', R, ANA);
    expect(logs.filter(l => l === '[family] recuerdos: colecciones.json: not readable JSON').length).toBe(1);
  });
});

test('normalizeCasas ("Las casas"): a good file as it is; a bad entry left out with its reason; never a throw', () => {
  const id = 'a'.repeat(32), th = 'b'.repeat(32);
  const r = RC.normalizeCasas({ v: 1, casas: [
    { id: 'casa-azul', name: ' La casa  azul ', place: 'Villa Ejemplo', years: '1950-1960', text: 'Uno.\n\n[Dos](v-c1-01).', photos: [{ id, th, t: 'El patio' }, { id: '../x' }] },
    { id: 'casa-azul', name: 'Otra', text: 'x' }, { id: 'sin-texto', name: 'Nada' }, { id: 'NO', name: 'x', text: 'x' }, 7
  ] });
  expect(r.casas).toEqual([{ id: 'casa-azul', name: 'La casa azul', text: 'Uno.\n\n[Dos](v-c1-01).', photos: [{ id, t: 'El patio', th }], place: 'Villa Ejemplo', years: '1950-1960' }]);
  expect(r.problems.length).toBe(5);
  for (const x of [null, 7, [], {}, { v: 2, casas: [] }]) expect(RC.normalizeCasas(x).casas).toEqual([]);
});
