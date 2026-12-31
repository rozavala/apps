// @ts-check
// Círculos (vps/family-circulos.js, through vps/family-site.js and vps/family-recuerdos.js):
// limited access by circle on the family site. The real handler on a bare http server
// (127.0.0.1, a random port) over a temporary data folder, Cloudflare Access played by
// tests/helpers/fake-access.js. Every person, tape, album, song, place and word is invented.
//
// Who asks, in every route below:
//   full      a member with no circles (everything, as before)
//   limA      a member who sees circle A
//   limAB     a member who sees circles A and B (the union)
//   limNone   a member whose circles are [] (nothing)
//   waiting   someone Access let in whom nobody expected (no member, no email link)
//   admin     an admin (everything, always)
//   preview   the admin with the preview cookie of circle A (as limA, and read-only)
//   cookie    the full member with the same cookie (no effect)
// Circle A: Ana (I1) by her tree person, v-cinta-uno-03 by hand, v-cinta-uno-02 taken out
// (Ana is in it: "excluded wins"), the album alb-uno. Circle B: Beto (I2), the recording by hand.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const zlib = require('zlib');
const FS = require('../../vps/family-site.js');
const RC = require('../../vps/family-recuerdos.js');
const CIRC = require('../../vps/family-circulos.js');
const access = require('../../vps/cf-access.js');
const FA = require('../helpers/fake-access.js');

const REPO = path.join(__dirname, '..', '..');
const R = '/api/family/recuerdos';
const key = FA.makeKey('circulos');
const E = {
  admin: 'organiza@example.com', full: 'fede.completo@example.com', limA: 'rama.a@example.com', limAB: 'dos.ramas@example.com',
  limNone: 'sin.nada@example.com', waiting: 'recien.llegado@example.com'
};
const REC = 'ab'.repeat(16);
const COVER1 = '1'.repeat(32), COVER2 = '2'.repeat(32);
const KEY = 'FakeKey-0123456789_abcdef';

const TREE = {
  v: 1, imp: null, cfg: { map: {} },
  P: {
    I1: { g: 'Ana', s: 'Prueba', e: [{ t: 'BIRT', d: '7 DEC 1950' }] }, I2: { g: 'Beto', s: 'Ejemplo', e: [] }, I3: { g: 'Carla', s: 'Muestra', e: [] },
    I4: { g: 'Dario', s: 'Prueba', e: [] }, I5: { g: 'Elena', s: 'Ejemplo', e: [] }
  },
  F: {}
};
const CLIP = Buffer.from(Array.from({ length: 3000 }, (_, i) => (i * 7 + 3) % 251));
const JPEG = Buffer.concat([Buffer.from([0xFF, 0xD8, 0xFF, 0xE0]), Buffer.alloc(200, 9)]);
const AUDIO = Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from('ftypM4A '), Buffer.alloc(300, 3)]);
const seg = (id, start, people, extra) => Object.assign({ id, start, end: start + 100, date: { y: 1990 + start / 100, m: 12, d: 7 }, summary: 'Momento ' + id + '.', people, clip: id + '.mp4', poster: id + '.jpg' }, extra || {});
const TAPE1 = {
  v: 1, id: 'cinta-uno', title: 'Cinta Uno', collection: 'Videos de prueba', google: 'https://photos.google.com/share/AF1QipFakeUno_0123456789/photo/AF1QipItem?key=' + KEY,
  segments: [
    seg('cinta-uno-01', 0, [{ name: 'Ana', tree: 'I1' }], { title: 'Playa con Ana', place: 'Playa Ejemplo', tags: ['verano'] }),
    seg('cinta-uno-02', 100, [{ name: 'Ana', tree: 'I1' }], { title: 'Lo apartado', place: 'Pueblo Apartado', tags: ['apartado'] }),
    seg('cinta-uno-03', 200, [], { title: 'Puesto a mano' }),
    seg('cinta-uno-04', 300, [{ name: 'Beto', tree: 'I2' }, { name: 'Ana', tree: 'I1', unsure: true }], { title: 'Beto en el lago' }),
    seg('cinta-uno-05', 400, [{ name: 'Carla', tree: 'I3' }], { title: 'Solo de Carla' })
  ]
};
const TAPE2 = { v: 1, id: 'cinta-dos', title: 'Cinta Escondida', segments: [seg('cinta-dos-01', 0, [{ name: 'Carla', tree: 'I3' }], { title: 'Otra rama' })] };
// words never seen by a limited person of A (they belong to moments A does not see)
const HIDDEN = ['cinta-uno-02', 'cinta-uno-04', 'cinta-uno-05', 'cinta-dos', 'Escondida', 'Apartado', 'apartado', 'Carla', 'alb-dos', 'Album dos', COVER2, REC, 'oculta', 'AF1QipFakeUno', 'cancion-uno'];

/** @type {any} */ let jwks;
test.beforeAll(async () => { jwks = await FA.jwksServer([key]); });
test.afterAll(async () => { await new Promise(r => jwks.server.close(r)); });

function seed(dataDir) {
  const put = (rel, data) => { const f = path.join(dataDir, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, Buffer.isBuffer(data) || typeof data === 'string' ? data : JSON.stringify(data, null, 1)); };
  const d = zlib.gzipSync(Buffer.from(JSON.stringify(TREE))).toString('base64');
  put('_household/family_tree_1.json', JSON.stringify({ i: 1, ts: 1000, d }));
  put('_household/family_tree.json', JSON.stringify({ v: 2, ts: 1000, parts: 1, enc: 'gzip64', len: d.length, people: 5 }));
  put('_recuerdos/videos/cinta-uno.json', TAPE1);
  put('_recuerdos/videos/cinta-dos.json', TAPE2);
  for (const t of [TAPE1, TAPE2]) for (const s of t.segments) { put('_recuerdos/clips/' + s.clip, CLIP); put('_recuerdos/posters/' + s.poster, JPEG); }
  put('_recuerdos/dichos.json', { v: 1, dichos: [
    { id: 'd-visible', seg: 'cinta-uno-01', t0: 3, t1: 12, kind: 'brindis', title: 'Brindis en la playa', text: 'Salud.', song: 'cancion-uno' },
    { id: 'd-oculto', seg: 'cinta-uno-02', t0: 3, t1: 12, kind: 'dicho', title: 'Un dicho apartado', text: 'Palabra oculta.' }
  ] });
  for (const id of ['d-visible', 'd-oculto']) { put('_recuerdos/voces/' + id + '.m4a', AUDIO); put('_recuerdos/voces/' + id + '.json', { v: 1, t0: 3, t1: 12 }); }
  put('_recuerdos/lugares.json', { v: 1, spots: [{ id: 'playa', name: 'Playa Ejemplo', lat: -33, lng: -71.6 }, { id: 'pueblo-apartado', name: 'Pueblo Apartado', lat: -39, lng: -72 }],
    places: { 'Playa Ejemplo': ['playa'], 'Pueblo Apartado': ['pueblo-apartado'] } });
  put('_recuerdos/colecciones.json', { v: 1, temas: { verano: { name: 'Veranos' }, apartado: { name: 'Lo apartado', cover: 'v-cinta-uno-02' } } });
  put('_recuerdos/transcripts/cinta-uno.txt', '0:00:10 hola desde la playa\n0:02:30 palabra apartada aquí\n');
  put('_albumes/albums/alb-uno.json', { url: 'https://photos.google.com/share/AF1QipFakeAlbUno_0123456789?key=' + KEY, title: 'Album uno', date: '2001-02-03', cover: { id: COVER1, type: 'image/jpeg', src: 'upload' } });
  put('_albumes/albums/alb-dos.json', { url: 'https://photos.google.com/share/AF1QipFakeAlbDos_0123456789?key=' + KEY, title: 'Album dos', date: '2002-02-03', cover: { id: COVER2, type: 'image/jpeg', src: 'upload' } });
  put('_albumes/covers/' + COVER1 + '.jpg', JPEG);
  put('_albumes/covers/' + COVER2 + '.jpg', JPEG);
  put('_cancionero/songs/cancion-uno.json', { title: 'Cancion uno', recordings: [{ id: REC, type: 'audio/mpeg', date: '2003-05-11', title: 'Grabada en casa' }] });
  return put;
}

async function start(dataDir, logs) {
  const verifier = access.createVerifier({ team: FA.TEAM, aud: FA.AUD, certsUrl: jwks.url });
  const server = http.createServer(FS.createHandler({ dataDir, rootDir: REPO, verifier, admins: [E.admin], log: (m) => logs.push(m), now: () => new Date('2026-12-07T20:00:00Z'), activity: { flushMs: -1 } }));
  await new Promise(r => server.listen(0, '127.0.0.1', () => r(null)));
  const port = /** @type {any} */ (server.address()).port;
  return { server, port, base: 'http://127.0.0.1:' + port };
}

test.describe('Círculos', () => {
  test.describe.configure({ mode: 'serial' });
  /** @type {any} */ let S;
  const ids = /** @type {Record<string, string>} */ ({});
  let A = '', B = '';
  const logs = /** @type {string[]} */ ([]);
  /** as: a persona of E, or 'preview' / 'cookie' (with the preview cookie of circle A) */
  function req(method, url, as, o = {}) {
    const headers = Object.assign({}, o.headers || {});
    const email = as === 'preview' ? E.admin : as === 'cookie' ? E.full : E[as] || as;
    if (email) headers['cf-access-jwt-assertion'] = FA.sign(key, { email });
    if (as === 'preview' || as === 'cookie') headers.cookie = 'zs_circulo=' + A;
    let body = method === 'GET' || method === 'HEAD' ? undefined : o.body;
    if (body !== undefined && !Buffer.isBuffer(body)) { body = typeof body === 'string' ? body : JSON.stringify(body); headers['content-type'] = headers['content-type'] || 'application/json'; }
    return fetch(S.base + url, { method, headers, body, redirect: 'manual' });
  }
  const json = async (method, url, as, o) => { const r = await req(method, url, as, o); const t = await r.text(); let b = null; try { b = JSON.parse(t); } catch {} return { status: r.status, body: b, text: t, headers: r.headers }; };
  const ok = async (method, url, as, body) => { const r = await json(method, url, as, { body }); expect(r.status, method + ' ' + url + ' ' + r.text).toBe(200); return r.body; };

  test.beforeAll(async () => {
    const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'family-circulos-'));
    S = Object.assign({ dataDir, put: seed(dataDir) }, await start(dataDir, logs));
    await ok('GET', '/api/me', 'admin');
    await ok('PUT', '/api/family/config', 'admin', { apps: { recuerdos: true, arbol: true, cancionero: true, tenis: true, navidad: true, patron: true } });
    // the circles, through the admin's own routes
    A = (await ok('POST', '/api/family/circulos', 'admin', { name: 'Rama Prueba' })).id;
    B = (await ok('POST', '/api/family/circulos', 'admin', { name: 'Rama Ejemplo' })).id;
    await ok('PUT', '/api/family/circulos/' + A, 'admin', { add: { people: ['I1'], include: ['v-cinta-uno-03'], exclude: ['v-cinta-uno-02'], albums: ['alb-uno'] } });
    await ok('PUT', '/api/family/circulos/' + B, 'admin', { add: { people: ['I2'], include: ['r-' + REC] } });
    const add = async (body) => (await ok('POST', '/api/family/members', 'admin', body)).id;
    ids.full = await add({ name: 'Fede Completo', email: E.full });
    ids.limA = await add({ name: 'Dario Prueba', treeId: 'I4', email: E.limA, circles: [A] });
    ids.limAB = await add({ name: 'Elena Ejemplo', treeId: 'I5', email: E.limAB, circles: [A, B] });
    ids.limNone = await add({ name: 'Nadia Nada', email: E.limNone, circles: [] });
    // first visits: each takes their member's id, and what it may see, on that very request
    const first = await ok('GET', '/api/me', 'limA');
    expect(first).toMatchObject({ id: ids.limA, limited: true, isAdmin: false });
    for (const p of ['full', 'limAB', 'limNone']) await ok('GET', '/api/me', p);
    // a note on a moment A sees, and one on a moment A does not: both by the full member
    await ok('POST', R + '/notas/v-cinta-uno-01', 'full', { text: 'Nota visible de la playa.' });
    await ok('POST', R + '/notas/v-cinta-uno-02', 'full', { text: 'Nota oculta del pueblo.' });
  });
  test.afterAll(async () => { await new Promise(r => S.server.close(r)); fs.rmSync(S.dataDir, { recursive: true, force: true }); });

  test('every route of the API and of Recuerdos is classified for a limited person (a new one fails here)', async () => {
    const site = fs.readFileSync(path.join(REPO, 'vps/family-site.js'), 'utf8');
    const api = site.slice(site.indexOf('  async function api(req, res, segs, me) {'), site.indexOf('  return async function handle(req, res) {'));
    const keys = new Set();
    for (const m of api.matchAll(/\ba === '([\w-]+)'/g)) if (m[1] !== 'family') keys.add(m[1]);
    for (const m of api.matchAll(/a === 'family'[^\n]*?\bb === '([\w-]+)'/g)) keys.add('family/' + m[1]);
    expect(keys.size).toBeGreaterThan(15);
    for (const k of keys) expect(Object.prototype.hasOwnProperty.call(FS.LIMITED_API, k), 'LIMITED_API in vps/family-site.js has no entry for ' + k).toBe(true);
    const rc = fs.readFileSync(path.join(REPO, 'vps/family-recuerdos.js'), 'utf8');
    const handle = rc.slice(rc.indexOf('  async function handle(req, res, segs, me) {'), rc.indexOf('  function saveDicho('));
    const routes = new Set();
    for (const m of handle.matchAll(/\ba === '([\w-]+)'/g)) routes.add(m[1]);
    expect(routes.size).toBeGreaterThan(10);
    for (const k of routes) expect(Object.prototype.hasOwnProperty.call(RC.LIMITED_ROUTES, k), 'LIMITED_ROUTES in vps/family-recuerdos.js has no entry for ' + k).toBe(true);
    expect(Object.prototype.hasOwnProperty.call(RC.LIMITED_ROUTES, '')).toBe(true);
    // every catalog app is either theirs or not (anything not listed is not theirs)
    expect(FS.LIMITED_APPS).toEqual(['recuerdos', 'arbol']);
    // default-deny: a route nobody classified is refused to them, though it is only a 404 to others
    expect((await json('GET', '/api/family/nuevo-algo', 'limA')).status).toBe(403);
    expect((await json('GET', '/api/family/nuevo-algo', 'full')).status).toBe(404);
    expect((await json('GET', '/api/nuevo', 'limA')).status).toBe(403);
    expect((await json('GET', R + '/nuevo', 'limA')).status).toBe(404);
  });

  test('the list: each one gets their slice, and nothing of the rest leaks (neighbours, counts, tape titles, places, themes, notes, songs)', async () => {
    const list = async (as) => (await ok('GET', R, as)).body || (await ok('GET', R, as));
    const idsOf = (b) => b.memories.map(m => m.id).sort();
    fs.writeFileSync(path.join(S.dataDir, '_recuerdos', 'casas.json'), JSON.stringify({ v: 1, casas: [{ id: 'casa-azul', name: 'La casa azul', text: 'Un patio.' }] }));
    const full = await ok('GET', R, 'full');
    expect(idsOf(full)).toEqual(['a-alb-dos', 'a-alb-uno', 'r-' + REC, 'v-cinta-dos-01', 'v-cinta-uno-01', 'v-cinta-uno-02', 'v-cinta-uno-03', 'v-cinta-uno-04', 'v-cinta-uno-05']);
    expect(idsOf(await ok('GET', R, 'admin'))).toEqual(idsOf(full));
    expect(idsOf(await ok('GET', R, 'cookie'))).toEqual(idsOf(full));   // the cookie does nothing for a non-admin
    const a = await ok('GET', R, 'limA');
    expect(idsOf(a)).toEqual(['a-alb-uno', 'v-cinta-uno-01', 'v-cinta-uno-03']);
    expect(idsOf(await ok('GET', R, 'preview'))).toEqual(idsOf(a));
    expect(idsOf(await ok('GET', R, 'limAB'))).toEqual(['a-alb-uno', 'r-' + REC, 'v-cinta-uno-01', 'v-cinta-uno-03', 'v-cinta-uno-04']);
    expect(idsOf(await ok('GET', R, 'limNone'))).toEqual([]);
    // the tape as they see it: "1 de 2", its neighbour the next moment they see; no link to the whole tape
    const m1 = a.memories.find(m => m.id === 'v-cinta-uno-01');
    expect(m1.open).toMatchObject({ index: 1, count: 2, prev: null, next: 'v-cinta-uno-03', tapeTitle: 'Cinta Uno', google: null });
    expect(full.memories.find(m => m.id === 'v-cinta-uno-01').open).toMatchObject({ count: 5, next: 'v-cinta-uno-02' });
    expect(full.memories.find(m => m.id === 'v-cinta-uno-01').open.google).toContain('AF1QipFakeUno');
    expect(a.sources).toMatchObject({ tapes: 1, albumes: false, cancionero: false, dicho: 1 });
    expect(Object.keys(a.persons)).toEqual(['t:I1']);
    expect(a.dichos.map(d => d.id)).toEqual(['d-visible']);
    expect(a.dichos[0].song).toBeUndefined();          // no song link: Canciones is not theirs
    expect(full.dichos.find(d => d.id === 'd-visible').song).toEqual({ id: 'cancion-uno', title: 'Cancion uno' });
    expect(a.lugares.spots.map(x => x.id)).toEqual(['playa']);
    expect(Object.keys(a.colecciones.temas)).toEqual(['verano']);
    expect(a.notas.counts).toEqual({ 'v-cinta-uno-01': 1 });
    expect(a.notas.latest.map(x => x.text)).toEqual(['Nota visible de la playa.']);
    // "Las casas" are for full access only
    expect(full.casas.map(c => c.id)).toEqual(['casa-azul']);
    expect(a.casas).toBeUndefined();
    expect(a.aparte).toEqual([]);
    // the recording a circle put in: shown, without the link to Canciones y poemas
    const ab = await ok('GET', R, 'limAB');
    expect(ab.memories.find(m => m.id === 'r-' + REC).open.href).toBeUndefined();
    // and not one word of what they do not see, anywhere in the answer
    const text = JSON.stringify(a);
    for (const w of HIDDEN) expect(text, w).not.toContain(w);
    expect(JSON.stringify(await ok('GET', R, 'limNone'))).not.toContain('cinta');
  });

  test('a moment they do not see answers exactly like one that does not exist: clips (Range too), posters, voices, notes, suggestions, counts, search, today', async () => {
    const st = async (method, url, as, o) => (await json(method, url, as, o)).status;
    // clips: seen 200 (206 with a Range), not seen 404, whatever the Range; the same 404 as a name that is not there
    expect(await st('GET', R + '/clip/cinta-uno-01.mp4', 'limA')).toBe(200);
    const range = await req('GET', R + '/clip/cinta-uno-01.mp4', 'limA', { headers: { range: 'bytes=0-99' } });
    expect(range.status).toBe(206);
    expect(range.headers.get('content-range')).toBe('bytes 0-99/3000');
    for (const as of ['limA', 'limAB', 'limNone', 'preview']) {
      const hidden = await json('GET', R + '/clip/cinta-uno-02.mp4', as, { headers: { range: 'bytes=0-99' } });
      const none = await json('GET', R + '/clip/no-existe.mp4', as, { headers: { range: 'bytes=0-99' } });
      expect(hidden.status, as).toBe(404);
      expect(hidden.text).toBe(none.text);
      expect((await req('HEAD', R + '/clip/cinta-uno-05.mp4', as)).status).toBe(404);
      expect(await st('GET', R + '/poster/cinta-uno-02.jpg', as)).toBe(404);
      expect(await st('GET', R + '/voz/d-oculto.m4a', as)).toBe(404);
      expect(await st('GET', R + '/clip/cinta-dos-01.mp4', as)).toBe(404);
    }
    expect(await st('GET', R + '/clip/cinta-uno-01.mp4', 'limNone')).toBe(404);
    // "Descargar": the same rule as watching
    expect(await st('GET', R + '/clip/cinta-uno-01.mp4?descargar=1', 'limA')).toBe(200);
    expect(await st('GET', R + '/clip/cinta-uno-02.mp4?descargar=1', 'limA')).toBe(404);
    expect(await st('GET', R + '/clip/cinta-uno-01.mp4?descargar=1', 'limNone')).toBe(404);
    expect(await st('GET', R + '/poster/cinta-uno-01.jpg', 'limA')).toBe(200);
    expect(await st('GET', R + '/voz/d-visible.m4a', 'limA')).toBe(200);
    expect(await st('GET', R + '/clip/cinta-uno-04.mp4', 'limAB')).toBe(200);
    for (const as of ['full', 'admin', 'cookie']) for (const f of ['clip/cinta-uno-02.mp4', 'clip/cinta-dos-01.mp4', 'voz/d-oculto.m4a', 'poster/cinta-uno-05.jpg']) expect(await st('GET', R + '/' + f, as), as + ' ' + f).toBe(200);
    // notes: a hidden memory's are not there (404), the same answer as a memory that is not
    const hidNotes = await json('GET', R + '/notas/v-cinta-uno-02', 'limA');
    expect(hidNotes.status).toBe(404);
    expect(hidNotes.text).toBe((await json('GET', R + '/notas/v-no-existe', 'limA')).text);
    expect((await ok('GET', R + '/notas/v-cinta-uno-01', 'limA')).notas.map(x => x.text)).toEqual(['Nota visible de la playa.']);
    expect(await st('POST', R + '/notas/v-cinta-uno-02', 'limA', { body: { text: 'Hola' } })).toBe(404);
    // "Contar un recuerdo" on their own: yes; its answer's counts are theirs
    const told = await ok('POST', R + '/notas/v-cinta-uno-03', 'limA', { text: 'Me acuerdo de este día.' });
    expect(Object.keys(told.latest.reduce((o, x) => (o[x.memory] = 1, o), {})).sort()).toEqual(['v-cinta-uno-01', 'v-cinta-uno-03']);
    // "¿Sabes quién es?" / "Corregir un dato": only on a memory they see
    expect(await st('POST', R + '/suggestions', 'limA', { body: { memory: 'v-cinta-uno-02', kind: 'note', text: 'Algo' } })).toBe(404);
    expect(await st('POST', R + '/suggestions', 'limA', { body: { memory: 'v-cinta-uno-01', kind: 'note', text: 'La fecha es otra.' } })).toBe(200);
    expect(await st('GET', R + '/suggestions', 'limA')).toBe(404);
    // counts (Árbol's "Recuerdos (N)"): theirs
    expect((await ok('GET', R + '/counts', 'limA')).tree).toEqual({ I1: 1 });
    expect((await ok('GET', R + '/counts', 'full')).tree).toMatchObject({ I1: 3, I2: 1, I3: 2 });
    // search by what is said: a line in a moment they do not see is never found, nor put on a neighbour
    expect((await ok('GET', R + '/dicho?q=apartada', 'limA')).results).toEqual([]);
    expect((await ok('GET', R + '/dicho?q=apartada', 'full')).results.map(x => x.id)).toEqual(['v-cinta-uno-02']);
    expect((await ok('GET', R + '/dicho?q=playa', 'limA')).results.map(x => x.id)).toEqual(['v-cinta-uno-01']);
    // people search: the tree, not the roster
    const found = await ok('GET', R + '/find?q=fede', 'limA');
    expect(found.results).toEqual([]);
    expect((await ok('GET', R + '/find?q=fede', 'full')).results.length).toBe(1);
    // "Un día como hoy" (7 December): from theirs only
    expect((await ok('GET', R + '/today?date=2026-12-07', 'limA')).memory.id).toBe('v-cinta-uno-01');
    expect((await ok('GET', R + '/today?date=2026-12-07', 'limNone')).show).toBe(false);
    // the admins' editors are not there for them
    for (const u of ['/moments/cinta-uno-01', '/dichos/d-visible', '/lugares/spots', '/names/I1']) expect(await st(u === '/moments/cinta-uno-01' ? 'GET' : 'PUT', R + u, 'limA', { body: {} }), u).toBe(404);
  });

  test('su historia: only of the people of their circles, never a draft, no trace of a memory they do not see', async () => {
    const H = R + '/historias/', put = (id, text, draft) => ok('PUT', H + id, 'admin', { text, draft });
    await put('I1', 'Le gustaba [la playa](v-cinta-uno-01) y [otra cosa](v-cinta-uno-02).', false);
    await put('I3', 'Historia de otra rama.', false);
    const of = async (as) => (await ok('GET', R, as)).historias;
    expect(await of('limA')).toEqual({ 't:I1': { text: 'Le gustaba [la playa](v-cinta-uno-01) y otra cosa.' } });
    expect(await of('limNone')).toEqual({});
    expect(Object.keys(await of('full')).sort()).toEqual(['t:I1', 't:I3']);
    expect((await json('PUT', H + 'I1', 'limA', { body: { text: 'x', draft: false } })).status).toBe(404);
    // for the Árbol: theirs, and a 404 as for no story at all
    expect((await ok('GET', H + 'I1', 'limA')).historia.text).toBe('Le gustaba [la playa](v-cinta-uno-01) y otra cosa.');
    for (const [as, id] of [['limA', 'I3'], ['limNone', 'I1'], ['limA', 'I999']]) expect((await json('GET', H + id, as)).status, as + ' ' + id).toBe(404);
    expect((await ok('GET', R + '/counts', 'limA')).historias).toEqual(['I1']);
    expect((await ok('GET', R, 'limA')).persons['t:I3']).toBeUndefined();
    const sug = async (as, person) => (await json('POST', R + '/suggestions', as, { body: { kind: 'historia', person, text: 'Una corrección.' } })).status;
    expect(await sug('limA', 't:I1')).toBe(200);
    expect(await sug('limA', 't:I3')).toBe(404);
    expect(await sug('limNone', 't:I1')).toBe(404);
    expect(await sug('preview', 't:I1')).toBe(403);
    const qs = (await ok('GET', R + '/suggestions', 'admin')).suggestions.filter(s => s.kind === 'historia');
    expect(qs).toHaveLength(1);
    await ok('POST', R + '/suggestions/' + qs[0].id + '/dismiss', 'admin', {});
    await put('I1', 'Un borrador.', true);
    for (const as of ['limA', 'preview', 'full']) expect(JSON.stringify(await of(as)), as).not.toContain('borrador');
    await put('I1', '', false); await put('I3', '', false);
  });

  test('albums: only a circle\'s own, and their covers; the albums\' own routes are closed', async () => {
    const st = async (method, url, as) => (await json(method, url, as)).status;
    expect(await st('GET', '/api/family/albumes/covers/' + COVER1, 'limA')).toBe(200);
    const c2 = await json('GET', '/api/family/albumes/covers/' + COVER2, 'limA');
    expect(c2.status).toBe(404);
    expect(c2.text).toBe((await json('GET', '/api/family/albumes/covers/' + '3'.repeat(32), 'limA')).text);
    expect(await st('GET', '/api/family/albumes/covers/' + COVER1, 'limNone')).toBe(404);
    expect(await st('GET', '/api/family/albumes/covers/' + COVER2, 'full')).toBe(200);
    for (const u of ['', '/today', '/albums/alb-uno', '/deleted']) expect(await st('GET', '/api/family/albumes' + u, 'limA'), u).toBe(403);
    expect(await st('POST', '/api/family/albumes/albums', 'limA')).toBe(403);
  });

  test('the rest of the API for a limited person: their own things, the tree to read, nothing else', async () => {
    const st = async (method, url, as, o) => (await json(method, url, as, o)).status;
    const me = await ok('GET', '/api/me', 'limA');
    expect(me).toMatchObject({ id: ids.limA, limited: true, isAdmin: false, treeId: 'I4' });
    expect(me.circles).toBeUndefined();
    expect(await st('PUT', '/api/me', 'limA', { body: { lang: 'en' } })).toBe(200);
    expect(await st('GET', '/api/ping', 'limA')).toBe(200);
    // the roster: themselves, and who wrote the notes they read; no emails, circles or birthdays of the rest
    const people = (await ok('GET', '/api/family/people', 'limA')).people;
    expect(people.map(p => p.id).sort()).toEqual([ids.full, ids.limA].sort());
    expect(people.find(p => p.id === ids.full)).toEqual({ id: ids.full, name: 'Fede Completo', signsIn: true });
    expect(JSON.stringify(people)).not.toMatch(/@|circles|Elena|Nadia/);
    expect((await ok('GET', '/api/family/people', 'limNone')).people.map(p => p.id)).toEqual([ids.limNone]);
    // the full roster has no waiting people and no circles
    const fullRoster = (await ok('GET', '/api/family/people', 'full')).people;
    expect(JSON.stringify(fullRoster)).not.toMatch(/circles|waiting/);
    // settings: their apps; no link cards, no photo
    const cfg = await ok('GET', '/api/family/config', 'limA');
    expect(cfg.apps.map(x => x.id).sort()).toEqual(['arbol', 'recuerdos']);
    expect(cfg.links).toEqual([]);
    expect(cfg.hub.photo).toBe(null);
    expect((await ok('GET', '/api/family/config', 'full')).apps.length).toBeGreaterThan(4);
    // closed to them
    for (const [m, u] of [['GET', '/api/family/tenis/next'], ['GET', '/api/family/navidad/next'], ['GET', '/api/family/cancionero/today'], ['GET', '/api/family/cancionero/songs'],
      ['GET', '/api/family/hub/photo'], ['GET', '/api/family/activity'], ['GET', '/api/family/links'], ['GET', '/api/family/tree-search?q=ana'], ['POST', '/api/family/members'],
      ['GET', '/api/family/circulos'], ['PUT', '/api/family/config'], ['GET', '/api/kids'], ['GET', '/api/kids/' + ids.full], ['GET', '/api/kids/' + ids.full + '/arbol'],
      ['PUT', '/api/kids/' + ids.full + '/arbol'], ['PUT', '/api/kids/_household/family_tree'], ['PUT', '/api/kids/_household/family_tree_1'], ['PUT', '/api/files/arbol/' + 'a'.repeat(32)],
      ['DELETE', '/api/files/arbol/' + 'a'.repeat(32)], ['POST', '/api/family/preview']]) {
      expect(await st(m, u, 'limA', m === 'GET' ? undefined : { body: { v: 1 } }), m + ' ' + u).toBe(403);
    }
    // open to them: their own bucket, the tree to read, its files to read, the beacon
    expect(await st('PUT', '/api/kids/' + ids.limA + '/arbol', 'limA', { body: { v: 1, seen: {} } })).toBe(200);
    expect(await st('GET', '/api/kids/' + ids.limA + '/arbol', 'limA')).toBe(200);
    expect(await st('GET', '/api/kids/' + ids.limA, 'limA')).toBe(200);
    expect(await st('GET', '/api/kids/_household/family_tree', 'limA')).toBe(200);
    expect(await st('GET', '/api/files/arbol/' + 'a'.repeat(32), 'limA')).toBe(404);   // not there, but not refused
    expect(await st('POST', '/api/family/seen', 'limA', { body: { a: 'recuerdos', k: 'memory', i: 'v-cinta-uno-01' } })).toBe(204);
    // the full member's tree write still works
    expect(await st('PUT', '/api/kids/' + ids.full + '/arbol', 'full', { body: { v: 1 } })).toBe(200);
  });

  test('pages: the hub, Recuerdos and Árbol; every other app page and its files are not there', async () => {
    const st = async (url, as) => (await req('GET', url, as)).status;
    for (const u of ['/', '/familia.html', '/recuerdos.html', '/arbol-familiar.html', '/js/recuerdos.js', '/js/arbol.js', '/familia.webmanifest']) expect(await st(u, 'limA'), u).toBe(200);
    for (const u of ['/tenis.html', '/navidad.html', '/cancionero.html', '/patron-lancha.html', '/albumes.html', '/actividad.html', '/js/tenis.js', '/js/navidad.js', '/js/cancionero.js']) {
      expect(await st(u, 'limA'), u).toBe(404);
      expect(await st(u, 'preview'), u).toBe(404);
    }
    for (const u of ['/tenis.html', '/navidad.html', '/cancionero.html', '/patron-lancha.html', '/js/tenis.js']) expect(await st(u, 'full'), u).toBe(200);
    // the page tells the scripts they are limited (no edit controls); nothing of their circles
    const html = await (await req('GET', '/arbol-familiar.html', 'limA')).text();
    const tag = JSON.parse(/<meta name="zs-family" content="([^"]*)">/.exec(html)[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&'));
    expect(tag).toMatchObject({ id: ids.limA, limited: true, isAdmin: false });
    expect(html).not.toContain('Rama Prueba');
    expect(html).not.toContain('zs-preview-bar');
  });

  test('someone nobody expected waits: a friendly page, 403 on every API, nothing at all; an admin lets them in', async () => {
    const page = await req('GET', '/', 'waiting');
    expect(page.status).toBe(403);
    const html = await page.text();
    expect(html).toContain('Falta que te den acceso');
    expect(html).toContain(E.waiting);
    expect(html).not.toMatch(/<script|zs-family/);
    for (const u of ['/recuerdos.html', '/js/familia.js', '/familia.webmanifest', '/nada.html']) {
      const r = await req('GET', u, 'waiting');
      expect(r.status, u).toBe(403);
      expect(await r.text()).toContain('Falta que te den acceso');
    }
    for (const [m, u] of [['GET', '/api/me'], ['GET', '/api/ping'], ['GET', R], ['GET', R + '/clip/cinta-uno-01.mp4'], ['GET', '/api/family/people'], ['GET', '/api/family/config'],
      ['GET', '/api/kids/_household/family_tree'], ['PUT', '/api/me'], ['POST', '/api/family/seen'], ['GET', '/api/family/nada']]) {
      const r = await json(m, u, 'waiting', m === 'GET' ? undefined : { body: { lang: 'en' } });
      expect(r.status, m + ' ' + u).toBe(403);
      expect(r.body.code).toBe('waiting');
    }
    // an admin sees them waiting, and nobody else does
    const roster = (await ok('GET', '/api/family/people', 'admin')).people;
    const w = roster.find(p => p.waiting);
    expect(w).toMatchObject({ email: E.waiting, signsIn: true, waiting: true });
    expect((await ok('GET', '/api/family/people', 'full')).people.some(p => p.id === w.id)).toBe(false);
    // a change of name alone does not let them in
    await ok('PUT', '/api/family/members/' + w.id, 'admin', { name: 'Gaspar Llegado' });
    expect((await json('GET', '/api/me', 'waiting')).status).toBe(403);
    // what they may see, said: in, with exactly that (circle B), on the next request
    await ok('PUT', '/api/family/members/' + w.id, 'admin', { circles: [B] });
    const me = await ok('GET', '/api/me', 'waiting');
    expect(me).toMatchObject({ id: w.id, limited: true, name: 'Gaspar Llegado' });
    expect((await ok('GET', R, 'waiting')).memories.map(m => m.id).sort()).toEqual(['r-' + REC, 'v-cinta-uno-04']);
    expect((await ok('GET', '/api/family/people', 'admin')).people.find(p => p.id === w.id).waiting).toBeUndefined();
    expect(logs.some(l => /circulos: .* let in by/.test(l))).toBe(true);
    // newcomers who were expected never wait: an email link, a member's email (with its circles at once)
    await ok('PUT', '/api/family/links', 'admin', { email: 'con.enlace@example.com', treeId: 'I3' });
    const linked = await json('GET', '/api/me', 'con.enlace@example.com');
    expect(linked.status).toBe(200);
    expect(linked.body.limited).toBeUndefined();
    await ok('POST', '/api/family/members', 'admin', { name: 'Hilda Esperada', email: 'esperada@example.com', circles: [A] });
    const first = await json('GET', '/', 'esperada@example.com');
    expect(first.status).toBe(200);
    expect(first.text).toContain('&quot;limited&quot;:true');
    // and an admin never waits
    expect((await json('GET', '/api/me', 'otra.admin@example.com')).status).toBe(403);
  });

  test('a change takes effect on the next request: a member\'s circles, a circle\'s people, by hand, taken out (excluded wins, per circle)', async () => {
    const idsOf = async (as) => (await ok('GET', R, as)).memories.map(m => m.id).sort();
    // everything, then back
    await ok('PUT', '/api/family/members/' + ids.limA, 'admin', { circles: null });
    expect((await idsOf('limA')).length).toBe(9);
    expect((await ok('GET', '/api/me', 'limA')).limited).toBeUndefined();
    await ok('PUT', '/api/family/members/' + ids.limA, 'admin', { circles: [A] });
    expect(await idsOf('limA')).toEqual(['a-alb-uno', 'v-cinta-uno-01', 'v-cinta-uno-03']);
    // Ana out of A: her moment goes at once (the hand-put ones stay)
    await ok('PUT', '/api/family/circulos/' + A, 'admin', { remove: { people: ['I1'] } });
    expect(await idsOf('limA')).toEqual(['a-alb-uno', 'v-cinta-uno-03']);
    expect((await json('GET', R + '/clip/cinta-uno-01.mp4', 'limA')).status).toBe(404);
    await ok('PUT', '/api/family/circulos/' + A, 'admin', { add: { people: ['I1'] } });
    // taken out of A but put in B by hand: one who sees both sees it (another circle's exclude does not count)
    await ok('PUT', '/api/family/circulos/' + B, 'admin', { add: { include: ['v-cinta-uno-02'] } });
    expect(await idsOf('limAB')).toContain('v-cinta-uno-02');
    expect(await idsOf('limA')).not.toContain('v-cinta-uno-02');
    await ok('PUT', '/api/family/circulos/' + B, 'admin', { remove: { include: ['v-cinta-uno-02'] } });
    // "Quitar" (exclude) wins over the people and the hand; "Volver a poner" (unexclude) brings it back
    await ok('PUT', '/api/family/circulos/' + A, 'admin', { add: { exclude: ['v-cinta-uno-03', 'a-alb-uno'] } });
    expect(await idsOf('limA')).toEqual(['v-cinta-uno-01']);
    expect((await json('GET', '/api/family/albumes/covers/' + COVER1, 'limA')).status).toBe(404);
    await ok('PUT', '/api/family/circulos/' + A, 'admin', { remove: { exclude: ['v-cinta-uno-03', 'a-alb-uno'] } });
    expect(await idsOf('limA')).toEqual(['a-alb-uno', 'v-cinta-uno-01', 'v-cinta-uno-03']);
    // a tape edit that tags Ana widens A on the next request; an unsure tag does not
    const f = path.join(S.dataDir, '_recuerdos/videos/cinta-uno.json');
    const tape = JSON.parse(fs.readFileSync(f, 'utf8'));
    tape.segments[4].people.push({ name: 'Ana', tree: 'I1', unsure: true });
    fs.writeFileSync(f, JSON.stringify(tape));
    expect(await idsOf('limA')).not.toContain('v-cinta-uno-05');
    tape.segments[4].people[1] = { name: 'Ana', tree: 'I1' };
    fs.writeFileSync(f, JSON.stringify(tape) + ' ');
    expect(await idsOf('limA')).toContain('v-cinta-uno-05');
    fs.writeFileSync(f, JSON.stringify(TAPE1));
    expect(await idsOf('limA')).not.toContain('v-cinta-uno-05');
  });

  test('fails closed: a corrupt circles file, an unknown circle, a malformed list give nothing, never everything', async () => {
    const f = path.join(S.dataDir, '_circulos.json');
    const good = fs.readFileSync(f, 'utf8');
    for (const bad of ['{ not json', JSON.stringify({ v: 2, circles: {} }), JSON.stringify({ v: 1, circles: { [A]: { name: 'x', people: 'I1' } } }), JSON.stringify({ v: 1, circles: { 'MAL ID': { name: 'x' } } }), '']) {
      fs.writeFileSync(f, bad);
      for (const as of ['limA', 'limAB', 'preview']) {
        expect((await ok('GET', R, as)).memories, as + ' ' + bad).toEqual([]);
        expect((await json('GET', R + '/clip/cinta-uno-01.mp4', as)).status).toBe(404);
        expect((await ok('GET', '/api/me', as)).limited).toBe(true);
      }
      expect((await ok('GET', R, 'full')).memories.length).toBe(9);
      const adm = await ok('GET', '/api/family/circulos', 'admin');
      expect(adm.ok).toBe(false);
      // nothing written over a file that does not read
      expect((await json('PUT', '/api/family/circulos/' + A, 'admin', { body: { name: 'Otro' } })).status).toBe(409);
      expect((await json('PUT', '/api/family/members/' + ids.limA, 'admin', { body: { circles: [A] } })).status).toBe(409);
      expect(fs.readFileSync(f, 'utf8')).toBe(bad);
    }
    expect(logs.some(l => /_circulos\.json .*limited people see nothing/.test(l))).toBe(true);
    fs.writeFileSync(f, good);
    expect((await ok('GET', R, 'limA')).memories.length).toBe(3);
    // the members' file by hand: an unknown circle id, a string for a list, bad ids: nothing (a fresh start reads the file)
    const mf = path.join(S.dataDir, '_members.json');
    const members = JSON.parse(fs.readFileSync(mf, 'utf8'));
    const keep = JSON.stringify(members);
    members.members[ids.limA].circles = ['no-existe'];
    members.members[ids.limAB].circles = A;
    members.members[ids.limNone].circles = [A, 'MAL ID'];
    fs.writeFileSync(mf, JSON.stringify(members));
    const logs2 = /** @type {string[]} */ ([]);
    const S2 = await start(S.dataDir, logs2);
    try {
      for (const e of [E.limA, E.limAB, E.limNone]) {
        const h = { 'cf-access-jwt-assertion': FA.sign(key, { email: e }) };
        const r = await (await fetch(S2.base + R, { headers: h })).json();
        expect(r.memories, e).toEqual([]);
        expect((await (await fetch(S2.base + '/api/me', { headers: h })).json()).limited).toBe(true);
      }
    } finally { await new Promise(r => S2.server.close(r)); fs.writeFileSync(mf, keep); }
    // the store and the scope on their own
    const ms = FS.membersStore(fs.mkdtempSync(path.join(os.tmpdir(), 'circ-members-')));
    for (const [v, out] of [[['c1', 'c1', 'c2'], ['c1', 'c2']], ['c1', []], [[1], []], [{}, []], [null, []], [Array(21).fill('c1'), []], [[], []]]) {
      ms.put('p0123456789ab', { name: 'X', circles: v });
      expect(ms.get('p0123456789ab').circles, JSON.stringify(v)).toEqual(out);
    }
    ms.put('p0123456789ab', { name: 'X' });
    expect(ms.get('p0123456789ab').circles).toBeUndefined();
    const file = CIRC.normalize({ v: 1, circles: { a: { name: 'A', people: ['I1'] } } });
    expect(CIRC.scope(['a'], file).sees('v-x', ['I1'])).toBe(true);
    expect(CIRC.scope(['a', 'b'], file).sees('v-x', ['I1'])).toBe(false);
    expect(CIRC.scope([], file).sees('v-x', ['I1'])).toBe(false);
    expect(CIRC.scope(['a'], { ok: false }).sees('v-x', ['I1'])).toBe(false);
    expect(CIRC.scope(['a'], file).sees('a-x', ['I1'])).toBe(false);   // albums never by their people
  });

  test('fails closed on the roster too: a members file that is broken, gone, or has a bad entry never turns a limited person into one with full access', async () => {
    const file = path.join(S.dataDir, '_members.json'), good = fs.readFileSync(file, 'utf8');
    // the roster is read once, at start: each case is a server starting over that file
    const over = async (text, fn) => {
      if (text === null) fs.unlinkSync(file); else fs.writeFileSync(file, text);
      const other = await start(S.dataDir, logs), main = S.base;
      S.base = other.base;
      try { await fn(); } finally { S.base = main; await new Promise(r => other.server.close(r)); fs.writeFileSync(file, good); }
    };
    const nothing = async (as) => {
      expect((await ok('GET', '/api/me', as)).limited).toBe(true);
      expect((await ok('GET', R, as)).memories).toEqual([]);
      expect((await req('GET', R + '/clip/cinta-uno-05.mp4', as)).status).toBe(404);
      expect((await req('GET', '/api/family/tenis', as)).status).toBe(403);
    };
    for (const text of ['{ "v": 1, "members": {', '[]', '{"v":1}', '', null]) {
      await over(text, async () => {
        await nothing('limA');
        await nothing('full');   // nobody can tell who was limited: nobody but an admin gets everything
        expect((await ok('GET', R, 'admin')).memories.length).toBe(9);
        if (text !== null) {
          // an edit does not write an almost empty roster over the broken file
          expect((await json('POST', '/api/family/members', 'admin', { body: { name: 'Otra Persona' } })).status).toBeGreaterThanOrEqual(500);
          expect(fs.readFileSync(file, 'utf8')).toBe(text);
        }
      });
    }
    // one entry that does not check: that person gets nothing; the others are as they were
    const d = JSON.parse(good);
    d.members[ids.limA].name = '';
    await over(JSON.stringify(d), async () => {
      await nothing('limA');
      expect((await ok('GET', R, 'full')).memories.length).toBe(9);
    });
    expect((await ok('GET', R, 'limA')).memories.length).toBe(3);
  });

  test('an admin previews a circle: read-only, a clear bar, an easy exit; it only ever narrows, and does nothing for anyone else', async () => {
    // entering: the admin only
    const on = await json('POST', '/api/family/preview', 'admin', { body: { circle: A } });
    expect(on.status).toBe(200);
    expect(on.headers.get('set-cookie')).toMatch(new RegExp('^zs_circulo=' + A + '; Path=/; Max-Age=43200; HttpOnly; SameSite=Strict$'));
    expect((await json('POST', '/api/family/preview', 'full', { body: { circle: A } })).status).toBe(403);
    expect((await json('POST', '/api/family/preview', 'admin', { body: { circle: 'no-existe' } })).status).toBe(404);
    // behind https (cloudflared), the cookie is Secure too
    expect((await json('POST', '/api/family/preview', 'admin', { body: { circle: A }, headers: { 'x-forwarded-proto': 'https' } })).headers.get('set-cookie')).toContain('; Secure');
    // as circle A: no admin, no Actividad, A's memories, a bar on every page
    const me = await ok('GET', '/api/me', 'preview');
    expect(me).toMatchObject({ isAdmin: false, limited: true, preview: { id: A, name: 'Rama Prueba' } });
    expect(me.canSeeActivity).toBeUndefined();
    const page = await (await req('GET', '/', 'preview')).text();
    expect(page).toContain('id="zs-preview-bar"');
    expect(page).toContain('Rama Prueba');
    expect(page).toContain('href="/api/family/preview/salir"');
    expect((await req('GET', '/actividad.html', 'preview')).status).toBe(404);
    // read-only: every write refused, even those a limited person may make
    for (const [m, u, body] of [['PUT', '/api/me', { lang: 'en' }], ['POST', R + '/notas/v-cinta-uno-01', { text: 'x' }], ['POST', R + '/suggestions', { memory: 'v-cinta-uno-01', kind: 'note', text: 'x' }],
      ['PUT', '/api/kids/' + (await ok('GET', '/api/me', 'admin')).id + '/arbol', { v: 1 }], ['POST', '/api/family/seen', { a: 'hub', k: 'alive' }], ['PUT', '/api/family/circulos/' + A, { name: 'x' }], ['PUT', '/api/family/config', {}]]) {
      const r = await json(m, u, 'preview', { body });
      expect(r.status, m + ' ' + u).toBe(403);
    }
    expect((await json('GET', '/api/family/circulos', 'preview')).status).toBe(403);
    // a non-admin with the very same cookie: nothing changes
    const full = await ok('GET', '/api/me', 'cookie');
    expect(full.limited).toBeUndefined();
    expect(full.preview).toBeUndefined();
    expect(await (await req('GET', '/', 'cookie')).text()).not.toContain('zs-preview-bar');
    // a cookie naming no circle: nothing (narrower still), never more
    const odd = await json('GET', R, E.admin, { headers: { cookie: 'zs_circulo=no-existe' } });
    expect(odd.body.memories).toEqual([]);
    // leaving: the cookie cleared, back to the hub
    const out = await req('GET', '/api/family/preview/salir', 'preview');
    expect(out.status).toBe(302);
    expect(out.headers.get('location')).toBe('/');
    expect(out.headers.get('set-cookie')).toMatch(/^zs_circulo=; Path=\/; Max-Age=0/);
    expect((await ok('GET', '/api/me', 'admin')).isAdmin).toBe(true);
  });

  test('the admin\'s circles: create, rename, people from the tree, what each sees and why, delete only when nobody uses it; history and log', async () => {
    const st = async (method, url, body) => (await json(method, url, 'admin', { body })).status;
    const all = await ok('GET', '/api/family/circulos', 'admin');
    expect(all.ok).toBe(true);
    const a = all.circles.find(c => c.id === A);
    expect(a).toMatchObject({ name: 'Rama Prueba', people: [{ id: 'I1', name: 'Ana Prueba', gone: false }], include: ['v-cinta-uno-03'], exclude: ['v-cinta-uno-02'], albums: ['alb-uno'] });
    expect(a.members.map(m => m.id).sort()).toEqual(expect.arrayContaining([ids.limA, ids.limAB]));
    // "Qué ve este círculo": each memory with why; the one taken out, marked
    const seen = await ok('GET', '/api/family/circulos/' + A + '/recuerdos', 'admin');
    const why = Object.fromEntries(seen.memories.map(m => [m.id, m]));
    expect(Object.keys(why).sort()).toEqual(['a-alb-uno', 'v-cinta-uno-01', 'v-cinta-uno-02', 'v-cinta-uno-03']);
    expect(why['v-cinta-uno-01']).toMatchObject({ in: true, people: ['Ana Prueba'], hand: false });
    expect(why['v-cinta-uno-02']).toMatchObject({ in: false, excluded: true, people: ['Ana Prueba'] });
    expect(why['v-cinta-uno-03']).toMatchObject({ in: true, hand: true, people: [] });
    expect(why['a-alb-uno']).toMatchObject({ in: true, album: true });
    // one memory across the circles (its admin menu in Recuerdos)
    const one = await ok('GET', '/api/family/circulos?memory=v-cinta-uno-04', 'admin');
    expect(one.memory[A]).toMatchObject({ in: false });
    expect(one.memory[B]).toMatchObject({ in: true, people: ['Beto Ejemplo'] });
    // checks
    expect(await st('POST', '/api/family/circulos', { name: '' })).toBe(400);
    expect(await st('POST', '/api/family/circulos', { name: 'x'.repeat(41) })).toBe(400);
    expect(await st('POST', '/api/family/circulos', { name: 'rama prueba' })).toBe(409);
    expect(await st('PUT', '/api/family/circulos/' + A, { add: { people: ['I99'] } })).toBe(400);
    expect(await st('PUT', '/api/family/circulos/' + A, { add: { include: ['no es un id'] } })).toBe(400);
    expect(await st('PUT', '/api/family/circulos/' + A, { add: 'I1' })).toBe(400);
    expect(await st('PUT', '/api/family/circulos/no-existe', { name: 'x' })).toBe(404);
    expect(await st('PUT', '/api/family/members/' + ids.limA, { circles: ['no-existe'] })).toBe(400);
    expect(await st('PUT', '/api/family/members/' + ids.limA, { circles: 'x' })).toBe(400);
    // rename; a new one; delete: not while someone sees it
    expect((await ok('PUT', '/api/family/circulos/' + A, 'admin', { name: 'Rama de Ana' })).circles.find(c => c.id === A).name).toBe('Rama de Ana');
    const del = await json('DELETE', '/api/family/circulos/' + A, 'admin');
    expect(del.status).toBe(409);
    expect(del.body.code).toBe('in-use');
    const tmp = (await ok('POST', '/api/family/circulos', 'admin', { name: 'Para borrar' })).id;
    expect(await st('DELETE', '/api/family/circulos/' + tmp)).toBe(200);
    expect((await ok('GET', '/api/family/circulos', 'admin')).circles.some(c => c.id === tmp)).toBe(false);
    // the roster shows admins each member's circles
    const roster = (await ok('GET', '/api/family/people', 'admin')).people;
    expect(roster.find(p => p.id === ids.limAB).circles).toEqual([A, B]);
    expect(roster.find(p => p.id === ids.limNone).circles).toEqual([]);
    expect(roster.find(p => p.id === ids.full).circles).toBeUndefined();
    // a copy before every write, a log line for each
    const hist = fs.readdirSync(path.join(S.dataDir, '.history', '_circulos'));
    expect(hist.length).toBeGreaterThan(3);
    expect(logs.filter(l => /circulos: circle \S+ (created|changed|deleted) by /.test(l)).length).toBeGreaterThan(5);
    // nobody but an admin
    for (const as of ['full', 'limA']) expect((await json('GET', '/api/family/circulos', as)).status).toBe(403);
  });
});
