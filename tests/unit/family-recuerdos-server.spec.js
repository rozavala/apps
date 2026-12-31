// @ts-check
// vps/family-recuerdos.js through vps/family-site.js: Recuerdos, one timeline
// of the family's memories on zavalaguzman.com. The real handler on a bare
// http server (127.0.0.1, a random port) over a temporary data folder, with
// Cloudflare Access played by tests/helpers/fake-access.js. The tapes' files
// are written here (the moments, people and places are invented), the clips
// are made-up bytes (the server never looks inside them), and nothing reaches
// Google or Cloudflare. Covers: the app off (everything 404), the memories of
// each kind in order, bad entries skipped with a log line, a tape added or
// changed without a restart, a recording's date and place, the clips and
// posters (whole, byte ranges, 416, 304, traversal and bad names), the hub's
// "Un día como hoy", and Actividad (a memory opened or played, with its title).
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
const SONGS = require('../../vps/family-songs.js');

const REPO = path.join(__dirname, '..', '..');
const ADMIN = 'organiza@example.com';
const ANA = 'ana.prueba@example.com';
const LUIS = 'luis.ejemplo@example.com';
const key = FA.makeKey('rec');
const R = '/api/family/recuerdos';
const KEY = 'FakeKey-0123456789_abcdef';
const SHARE = 'https://photos.google.com/share/AF1QipFakeCintas_0123456789abcdef';

const TREE = {
  v: 1, imp: null, cfg: { map: {} },
  P: { I1: { g: 'Ana', s: 'Prueba', e: [] }, I2: { g: 'Luis', s: 'Ejemplo', e: [] }, I3: { g: 'Tomás', s: 'Ejemplo', e: [] } },
  F: {}
};
function writeTree(dataDir) {
  const dir = path.join(dataDir, '_household');
  fs.mkdirSync(dir, { recursive: true });
  const d = zlib.gzipSync(Buffer.from(JSON.stringify(TREE))).toString('base64');
  fs.writeFileSync(path.join(dir, 'family_tree_1.json'), JSON.stringify({ i: 1, ts: 1000, d }));
  fs.writeFileSync(path.join(dir, 'family_tree.json'), JSON.stringify({ v: 2, ts: 1000, parts: 1, enc: 'gzip64', len: d.length, people: 3 }));
}
// made-up bytes for a clip: the server serves them as they are
const CLIP = Buffer.from(Array.from({ length: 3000 }, (_, i) => (i * 7 + 3) % 251));
const JPEG = Buffer.concat([Buffer.from([0xFF, 0xD8, 0xFF, 0xE0]), Buffer.alloc(200, 9)]);

const TAPE1 = {
  v: 1, id: 'cinta-01', title: 'Cinta 1', collection: 'Videos de prueba',
  google: SHARE + '/photo/AF1QipFakeItem_0123456789?key=' + KEY + '&authuser=0', duration: 3600,
  segments: [
    { id: 'cinta-01-01', start: 0, end: 560, date: { y: 1994, m: 12, d: 7, approx: false, label: '7 de diciembre de 1994' }, place: 'Ñipas',
      summary: 'Asado en el campo. Los primos juegan a la pelota.', people: ['Ana', 'Diego (revisar)'], tags: ['Verano'], clip: 'cinta-01-01.mp4', poster: 'cinta-01-01.jpg' },
    { id: 'cinta-01-02', start: 560, end: 900, date: { y: 1994, m: 12, label: 'Diciembre de 1994' },
      summary: 'Una tarde muy larga en la casa de los abuelos donde todos los primos se juntan a mirar las fotos antiguas del baúl y a contar historias.', people: ['Luis'], clip: 'cinta-01-02.mp4', poster: 'cinta-01-02.jpg' },
    { id: 'Cinta-01-03', start: 900 },
    { id: 'cinta-01-04', start: 950, end: 940 },
    { id: 'cinta-01-05', start: 1000, date: { y: 1994, m: 2, d: 30 } },
    { id: 'cinta-01-06', start: 1100, clip: '../x.mp4' },
    { id: 'cinta-01-07', start: 1200, end: 1500, title: 'Bautizo', date: { y: 1987 }, summary: 'En la iglesia del pueblo.', poster: 'BAD.JPG', clip: 'cinta-01-07.mp4' },
    'not a segment'
  ]
};
const TAPE2 = {
  v: 1, id: 'cinta-02', title: 'Cinta 2',
  segments: [
    { id: 'cinta-02-02', start: 100, end: 200, date: { y: null }, summary: 'Otro momento sin fecha.' },
    { id: 'cinta-02-01', start: 30, end: 90, summary: 'Sin fecha todavía.' },
    { id: 'cinta-01-01', start: 300, end: 400, summary: 'Repetido.' }
  ]
};

/** @type {any} */ let jwks;
test.beforeAll(async () => { jwks = await FA.jwksServer([key]); });
test.afterAll(async () => { await new Promise(r => jwks.server.close(r)); });

async function start() {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'family-recuerdos-'));
  writeTree(dataDir);
  const clock = { now: new Date('2026-12-07T20:00:00Z') };   // 7 December: 17:00 in Santiago, the family's clock
  const logs = /** @type {string[]} */ ([]);
  const verifier = access.createVerifier({ team: FA.TEAM, aud: FA.AUD, certsUrl: jwks.url });
  const server = http.createServer(FS.createHandler({ openDoor: true, dataDir, rootDir: REPO, verifier, admins: [ADMIN], log: (m) => logs.push(m), now: () => clock.now, activity: { flushMs: -1 } }));
  await new Promise(r => server.listen(0, '127.0.0.1', () => r(null)));
  const port = /** @type {any} */ (server.address()).port;
  const base = 'http://127.0.0.1:' + port;
  function req(method, url, o = {}) {
    const headers = Object.assign({}, o.headers || {});
    if (o.as) headers['cf-access-jwt-assertion'] = FA.sign(key, { email: o.as });
    let body = o.body;
    if (body !== undefined && !Buffer.isBuffer(body)) { body = typeof body === 'string' ? body : JSON.stringify(body); headers['content-type'] = headers['content-type'] || 'application/json'; }
    return fetch(base + url, { method, headers, body });
  }
  const json = async (method, url, o) => { const r = await req(method, url, o); return { status: r.status, body: await r.json().catch(() => null) }; };
  // a raw request (fetch would tidy up ".." and %2e before sending)
  function raw(method, rawPath, as, headers = {}) {
    return new Promise((resolve, reject) => {
      const r = http.request({ host: '127.0.0.1', port, method, path: rawPath, headers: Object.assign(as ? { 'cf-access-jwt-assertion': FA.sign(key, { email: as }) } : {}, headers) }, (res) => {
        const chunks = [];
        res.on('data', c => chunks.push(c));
        res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
      });
      r.on('error', reject);
      r.end();
    });
  }
  const put = (rel, data) => {
    const f = path.join(dataDir, rel);
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, Buffer.isBuffer(data) || typeof data === 'string' ? data : JSON.stringify(data, null, 1));
  };
  const close = async () => { await new Promise(r => server.close(r)); fs.rmSync(dataDir, { recursive: true, force: true }); };
  return { dataDir, clock, logs, req, json, raw, put, close };
}

test.describe('Recuerdos on the family site', () => {
  test.describe.configure({ mode: 'serial' });
  /** @type {any} */ let S;
  const ids = /** @type {Record<string, string>} */ ({});

  test.beforeAll(async () => {
    S = await start();
    await S.json('GET', '/api/me', { as: ADMIN });
    const add = async (body) => (await S.json('POST', '/api/family/members', { as: ADMIN, body })).body.id;
    ids.ana = await add({ treeId: 'I1', email: ANA });
    ids.luis = await add({ treeId: 'I2', email: LUIS });
    ids.tomas = await add({ treeId: 'I3', nick: 'Tomi' });
    for (const e of [ANA, LUIS]) await S.json('GET', '/api/me', { as: e });
    S.put('_recuerdos/videos/cinta-01.json', TAPE1);
    S.put('_recuerdos/videos/cinta-02.json', TAPE2);
    S.put('_recuerdos/videos/cinta-03.json', '{ "v": 1, "segments": [');
    S.put('_recuerdos/videos/Mala Cinta.json', TAPE2);
    S.put('_recuerdos/clips/cinta-01-01.mp4', CLIP);
    S.put('_recuerdos/posters/cinta-01-01.jpg', JPEG);
  });
  test.afterAll(async () => { await S.close(); });

  test('while the app is off nothing of it is there; a token is needed always', async () => {
    for (const [m, u] of [['GET', R], ['GET', R + '/today'], ['GET', R + '/clip/cinta-01-01.mp4'], ['GET', R + '/poster/cinta-01-01.jpg'], ['HEAD', R + '/clip/cinta-01-01.mp4'], ['POST', R]]) {
      expect((await S.req(m, u, { as: ANA })).status, m + ' ' + u).toBe(404);
    }
    for (const u of ['/recuerdos.html', '/js/recuerdos.js', '/css/recuerdos.css']) expect((await S.req('GET', u, { as: ANA })).status, u).toBe(404);
    // the hub draws its card with these two, so they are there with the hub
    for (const u of ['/js/recuerdos-engine.js', '/js/recuerdos-art.js']) expect((await S.req('GET', u, { as: ANA })).status, u).toBe(200);
    expect((await S.json('GET', '/api/family/config', { as: ANA })).body.apps.find(a => a.id === 'recuerdos')).toMatchObject({ page: 'recuerdos.html', enabled: false, title: { es: 'Recuerdos' } });
    expect((await S.req('PUT', '/api/family/config', { as: ANA, body: { apps: { recuerdos: true } } })).status).toBe(403);
    expect((await S.req('PUT', '/api/family/config', { as: ADMIN, body: { apps: { recuerdos: true } } })).status).toBe(200);
    for (const u of ['/recuerdos.html', '/js/recuerdos.js', '/css/recuerdos.css', '/js/recuerdos-engine.js', '/js/recuerdos-art.js', '/js/albumes-art.js']) expect((await S.req('GET', u, { as: ANA })).status, u).toBe(200);
    expect(await (await S.req('GET', '/recuerdos.html', { as: ANA })).text()).toContain('zs-family');
    // no Cloudflare Access token: refused before anything else
    for (const u of [R, R + '/clip/cinta-01-01.mp4', R + '/poster/cinta-01-01.jpg', '/recuerdos.html']) expect((await S.req('GET', u)).status, u).toBe(403);
    const forged = await S.req('GET', R + '/clip/cinta-01-01.mp4', { headers: { 'cf-access-jwt-assertion': FA.sign(FA.makeKey('other'), { email: ANA }) } });
    expect(forged.status).toBe(403);
  });

  test('the memories: the tapes\' moments, newest first, undated last; bad entries skipped with a log line', async () => {
    const r = await S.json('GET', R, { as: ANA });
    expect(r.status).toBe(200);
    // Canciones y poemas is off, and there are no albums yet: only the tapes (the albums come with Recuerdos)
    expect(r.body.sources).toEqual({ tapes: 2, albumes: true, cancionero: false, arbol: true, dicho: 0 });
    expect(r.body.memories.map(m => m.id)).toEqual(['v-cinta-01-01', 'v-cinta-01-02', 'v-cinta-01-07', 'v-cinta-02-01', 'v-cinta-02-02']);
    const [a, b, c, u1] = r.body.memories;
    expect(a).toEqual({
      id: 'v-cinta-01-01', kind: 'video', date: { y: 1994, m: 12, d: 7, approx: false, label: '7 de diciembre de 1994' },
      title: 'Asado en el campo', lead: 'Los primos juegan a la pelota.', summary: 'Asado en el campo. Los primos juegan a la pelota.', place: 'Ñipas',
      people: [{ name: 'Ana', unsure: false }, { name: 'Diego', unsure: true }], tags: ['verano'], cover: R + '/poster/cinta-01-01.jpg',
      open: { clip: R + '/clip/cinta-01-01.mp4', tape: 'cinta-01', tapeTitle: 'Cinta 1', collection: 'Videos de prueba',
        google: SHARE + '/photo/AF1QipFakeItem_0123456789?key=' + KEY, start: 0, end: 560, length: 560, prev: null, next: 'v-cinta-01-02', index: 1, count: 3 }
    });
    // a long first sentence: a title cut short, the whole text under it; a poster that is not there: none
    expect(b.title).toMatch(/^Una tarde muy larga .*…$/);
    expect(b.title.length).toBeLessThanOrEqual(73);
    expect(b.lead).toBe(TAPE1.segments[1].summary);
    expect(b.cover).toBeNull();
    expect(b.open).toMatchObject({ prev: 'v-cinta-01-01', next: 'v-cinta-01-07', index: 2 });
    // its own title; a bad poster name: shown without one; a year alone
    expect(c).toMatchObject({ title: 'Bautizo', lead: 'En la iglesia del pueblo.', cover: null, date: { y: 1987, m: null, d: null, label: '1987' }, open: { prev: 'v-cinta-01-02', next: null } });
    // undated, in the tape's order; the id used by the first tape is skipped in the second
    expect(u1).toMatchObject({ date: { y: null, label: 'Sin fecha' }, open: { tape: 'cinta-02', start: 30, prev: null, next: 'v-cinta-02-02' } });
    const said = S.logs.filter(l => l.startsWith('[family] recuerdos:'));
    for (const want of ['Cinta-01-03', 'cinta-01-04', 'cinta-01-05', 'cinta-01-06', 'segment 7 (cinta-01-07): a bad poster name', 'segment 8: not an object',
      'cinta-03.json: not readable JSON', 'Mala Cinta.json: the file name is not a tape id', 'segment cinta-01-01 is also in another tape']) {
      expect(said.some(l => l.includes(want)), want).toBe(true);
    }
    // each problem is said once, not on every request
    const n = said.length;
    await S.json('GET', R, { as: LUIS });
    expect(S.logs.filter(l => l.startsWith('[family] recuerdos:')).length).toBe(n);
  });

  test('a new tape, or a changed one, shows at once; a removed one goes', async () => {
    const tape = { v: 1, title: 'Cinta 4', segments: [{ id: 'cinta-04-01', start: 0, end: 60, date: { y: 2001, m: 9, d: 18, label: '18 de septiembre de 2001' }, summary: 'Fiestas en la plaza.' }] };
    S.put('_recuerdos/videos/cinta-04.json', tape);
    let list = (await S.json('GET', R, { as: ANA })).body.memories;
    expect(list[0]).toMatchObject({ id: 'v-cinta-04-01', title: 'Fiestas en la plaza', open: { tapeTitle: 'Cinta 4', clip: null, google: null, length: 60 } });
    tape.segments[0].summary = 'Fiestas Patrias en la plaza.';
    tape.segments[0].place = 'Lago Azul';
    S.put('_recuerdos/videos/cinta-04.json', tape);
    list = (await S.json('GET', R, { as: ANA })).body.memories;
    expect(list[0]).toMatchObject({ title: 'Fiestas Patrias en la plaza', place: 'Lago Azul' });
    fs.unlinkSync(path.join(S.dataDir, '_recuerdos', 'videos', 'cinta-04.json'));
    list = (await S.json('GET', R, { as: ANA })).body.memories;
    expect(list.map(m => m.id)).not.toContain('v-cinta-04-01');
  });

  test('a recording\'s date and place: checked when it is uploaded and when it is changed', async () => {
    await S.json('PUT', '/api/family/config', { as: ADMIN, body: { apps: { cancionero: true } } });
    const song = (await S.json('POST', '/api/family/cancionero/songs', { as: LUIS, body: { title: 'La ronda del patio', credit: 'Popular', tags: ['cumpleaños'], members: [ids.ana] } })).body.song;
    ids.song = song.id;
    const m4a = Buffer.concat([Buffer.from([0, 0, 0, 0x20]), Buffer.from('ftypM4A '), Buffer.alloc(40)]);
    const up = (q) => S.json('POST', '/api/family/cancionero/songs/' + song.id + '/recordings?' + q, { as: LUIS, body: m4a, headers: { 'content-type': 'video/mp4' } });
    for (const q of ['date=1994-13', 'date=2027', 'date=94', 'date=1994-02-30', 'place=' + 'x'.repeat(81)]) {
      const r = await up('title=x&' + q);
      expect(r.status, q).toBe(400);
    }
    expect(fs.existsSync(path.join(S.dataDir, '_cancionero', 'files')) ? fs.readdirSync(path.join(S.dataDir, '_cancionero', 'files')) : []).toEqual([]);
    const ok = await up('title=' + encodeURIComponent('La abuela la canta') + '&date=2003-05&place=' + encodeURIComponent('  Santiago  '));
    expect(ok.status).toBe(200);
    const rec = ok.body.song.recordings[0];
    expect(rec).toMatchObject({ title: 'La abuela la canta', date: '2003-05', place: 'Santiago' });
    ids.rec = rec.id;
    // one with no date: not a memory
    const plain = (await up('title=Sin%20fecha')).body.song.recordings[1];
    expect(plain.date).toBeUndefined();
    expect(plain.place).toBeUndefined();
    const one = '/api/family/cancionero/songs/' + song.id + '/recordings/' + rec.id;
    expect((await S.json('PUT', one, { as: ANA, body: { date: '2003' } })).status).toBe(403);
    expect((await S.json('PUT', one, { as: LUIS, body: {} })).status).toBe(400);
    for (const body of [{ date: '2003-5' }, { date: 2003 }, { date: '1849' }, { place: 7 }, { place: 'y'.repeat(81) }, { title: 7 }]) {
      expect((await S.json('PUT', one, { as: LUIS, body })).status, JSON.stringify(body)).toBe(400);
    }
    let r = await S.json('PUT', one, { as: LUIS, body: { date: '2003-05-11', place: 'La casa del lago' } });
    expect(r.body.song.recordings[0]).toMatchObject({ title: 'La abuela la canta', date: '2003-05-11', place: 'La casa del lago' });
    r = await S.json('PUT', one, { as: ADMIN, body: { date: '', place: '' } });
    expect(r.body.song.recordings[0].date).toBeUndefined();
    expect(r.body.song.recordings[0].place).toBeUndefined();
    r = await S.json('PUT', one, { as: LUIS, body: { date: '2003-05-11', place: 'La casa del lago' } });
    expect(r.status).toBe(200);
    // a hand-written bad date reads as none
    expect(SONGS.normalize({ title: 'x', recordings: [{ id: 'a'.repeat(32), type: 'audio/mpeg', date: '2003-02-31', place: '  ' }] }, 'x').recordings[0]).toEqual({ id: 'a'.repeat(32), type: 'audio/mpeg', title: '', size: 0, by: null, at: '' });
    expect(SONGS.checkRecording({ date: null, place: null }, 2026)).toEqual({ value: { date: null, place: null } });
  });

  test('albums join the timeline with Recuerdos alone, and dated recordings while Canciones y poemas is on', async () => {
    S.put('_albumes/albums/navidad-2022.json', { url: 'https://photos.google.com/share/AF1QipFakeNavidad_0123456789abcdef?key=' + KEY, title: 'Navidad 2022', date: '2022-12-24', place: 'Lago Azul', tags: ['navidad'], members: [ids.ana, ids.tomas], notes: 'Fotos de los primos.' });
    S.put('_albumes/albums/sin-titulo.json', { url: 'https://photos.app.goo.gl/FakeShort1', date: '2020' });
    // the old "albumes" switch is off: the albums are part of Recuerdos
    expect(JSON.parse(fs.readFileSync(path.join(S.dataDir, '_config.json'), 'utf8')).apps.albumes).toBe(false);
    const r = (await S.json('GET', R, { as: ANA })).body;
    expect(r.sources).toEqual({ tapes: 2, albumes: true, cancionero: true, arbol: true, dicho: 0 });
    expect(r.memories.map(m => m.id)).toEqual(['a-navidad-2022', 'r-' + ids.rec, 'v-cinta-01-01', 'v-cinta-01-02', 'v-cinta-01-07', 'v-cinta-02-01', 'v-cinta-02-02']);
    expect(r.memories[0]).toEqual({
      id: 'a-navidad-2022', kind: 'album', date: { y: 2022, m: 12, d: 24, approx: false, label: '24 de diciembre de 2022', auto: true },
      title: 'Navidad 2022', lead: 'Fotos de los primos.', summary: 'Fotos de los primos.', place: 'Lago Azul', people: [{ key: 't:I1', name: 'Ana Prueba', unsure: false }, { key: 't:I3', name: 'Tomi', unsure: false }], tags: ['navidad'], cover: null,
      open: { url: 'https://photos.google.com/share/AF1QipFakeNavidad_0123456789abcdef?key=' + KEY, album: 'navidad-2022' }
    });
    expect(r.memories[1]).toEqual({
      id: 'r-' + ids.rec, kind: 'recording', date: { y: 2003, m: 5, d: 11, approx: false, label: '11 de mayo de 2003', auto: true },
      title: 'La abuela la canta', lead: '«La ronda del patio» · Popular', summary: '', place: 'La casa del lago', people: [{ key: 't:I1', name: 'Ana Prueba', unsure: false }], tags: ['cumpleaños'], cover: null,
      open: { href: 'cancionero.html#/s/' + ids.song + '/g/' + ids.rec, song: ids.song, rec: ids.rec, songTitle: 'La ronda del patio', songKind: 'cancion', media: 'video' }
    });
    // an album's cover, once it has one
    const cid = 'c'.repeat(32);
    S.put('_albumes/covers/' + cid + '.jpg', JPEG);
    const al = JSON.parse(fs.readFileSync(path.join(S.dataDir, '_albumes/albums/navidad-2022.json'), 'utf8'));
    S.put('_albumes/albums/navidad-2022.json', Object.assign(al, { cover: { id: cid, type: 'image/jpeg', src: 'upload' } }));
    expect((await S.json('GET', R, { as: ANA })).body.memories[0].cover).toBe('/api/family/albumes/covers/' + cid);
    expect((await S.req('GET', '/api/family/albumes/covers/' + cid, { as: ANA })).status).toBe(200);
    // the old "albumes" switch changes nothing while Recuerdos is on
    await S.json('PUT', '/api/family/config', { as: ADMIN, body: { apps: { albumes: true } } });
    await S.json('PUT', '/api/family/config', { as: ADMIN, body: { apps: { albumes: false } } });
    expect((await S.json('GET', R, { as: ANA })).body.memories.map(m => m.kind)).toContain('album');
    expect((await S.req('GET', '/api/family/albumes/covers/' + cid, { as: ANA })).status).toBe(200);
  });

  test('clips: whole, byte ranges, 416, HEAD, a fresh copy; posters as JPEG', async () => {
    const u = R + '/clip/cinta-01-01.mp4';
    let r = await S.req('GET', u, { as: ANA });
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toBe('video/mp4');
    expect(r.headers.get('accept-ranges')).toBe('bytes');
    expect(r.headers.get('content-length')).toBe('3000');
    expect(r.headers.get('x-content-type-options')).toBe('nosniff');
    expect(r.headers.get('cache-control')).toBe('private, max-age=86400');
    const etag = r.headers.get('etag');
    expect(etag).toMatch(/^"[0-9a-f]+-[0-9a-f]+"$/);
    expect(Buffer.from(await r.arrayBuffer()).equals(CLIP)).toBe(true);
    expect(r.headers.get('content-disposition')).toBe('inline');
    r = await S.req('GET', u + '?descargar=1', { as: ANA });
    expect(r.status).toBe(200);
    expect(r.headers.get('content-disposition')).toBe('attachment');
    expect(Buffer.from(await r.arrayBuffer()).equals(CLIP)).toBe(true);
    const range = async (h, ifRange) => {
      const x = await S.req('GET', u, { as: ANA, headers: Object.assign({ range: h }, ifRange ? { 'if-range': ifRange } : {}) });
      return { status: x.status, cr: x.headers.get('content-range'), len: x.headers.get('content-length'), body: Buffer.from(await x.arrayBuffer()) };
    };
    let x = await range('bytes=0-99');
    expect(x).toMatchObject({ status: 206, cr: 'bytes 0-99/3000', len: '100' });
    expect(x.body.equals(CLIP.subarray(0, 100))).toBe(true);
    x = await range('bytes=2900-');
    expect(x).toMatchObject({ status: 206, cr: 'bytes 2900-2999/3000', len: '100' });
    expect(x.body.equals(CLIP.subarray(2900))).toBe(true);
    x = await range('bytes=2990-9999');
    expect(x).toMatchObject({ status: 206, cr: 'bytes 2990-2999/3000', len: '10' });
    x = await range('bytes=-50');
    expect(x).toMatchObject({ status: 206, cr: 'bytes 2950-2999/3000' });
    expect(x.body.equals(CLIP.subarray(2950))).toBe(true);
    x = await range('bytes=0-0');
    expect(x).toMatchObject({ status: 206, cr: 'bytes 0-0/3000', len: '1' });
    for (const bad of ['bytes=3000-', 'bytes=5000-6000', 'bytes=-0', 'bytes=50-10']) {
      x = await range(bad);
      expect(x.status, bad).toBe(416);
      expect(x.cr, bad).toBe('bytes */3000');
    }
    // several ranges, another unit, nonsense: the whole file
    for (const whole of ['bytes=0-1,5-6', 'items=0-5', 'bytes=abc']) {
      x = await range(whole);
      expect(x.status, whole).toBe(200);
      expect(x.body.length, whole).toBe(3000);
    }
    // If-Range: the same copy gets its range; another, the whole file
    expect((await range('bytes=0-9', etag)).status).toBe(206);
    expect((await range('bytes=0-9', '"old"')).status).toBe(200);
    r = await S.req('HEAD', u, { as: ANA });
    expect(r.status).toBe(200);
    expect(r.headers.get('content-length')).toBe('3000');
    expect((await r.arrayBuffer()).byteLength).toBe(0);
    r = await S.req('GET', u, { as: ANA, headers: { 'if-none-match': etag } });
    expect(r.status).toBe(304);
    // a clip re-cut under the same name: another validator
    S.put('_recuerdos/clips/cinta-01-01.mp4', CLIP.subarray(0, 2000));
    fs.utimesSync(path.join(S.dataDir, '_recuerdos/clips/cinta-01-01.mp4'), new Date(), new Date(Date.now() + 5000));
    r = await S.req('GET', u, { as: ANA, headers: { 'if-none-match': etag } });
    expect(r.status).toBe(200);
    expect(r.headers.get('content-length')).toBe('2000');
    S.put('_recuerdos/clips/cinta-01-01.mp4', CLIP);
    // posters
    r = await S.req('GET', R + '/poster/cinta-01-01.jpg', { as: LUIS });
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toBe('image/jpeg');
    expect(Buffer.from(await r.arrayBuffer()).equals(JPEG)).toBe(true);
    // a big one is streamed in pieces, not read whole
    const big = Buffer.alloc(3 * 1024 * 1024 + 17, 5);
    big.write('END', big.length - 3);
    S.put('_recuerdos/clips/grande.mp4', big);
    x = await (async () => { const y = await S.req('GET', R + '/clip/grande.mp4', { as: ANA, headers: { range: 'bytes=-3' } }); return { status: y.status, body: Buffer.from(await y.arrayBuffer()) }; })();
    expect(x.status).toBe(206);
    expect(x.body.toString()).toBe('END');
    expect((await (await S.req('GET', R + '/clip/grande.mp4', { as: ANA })).arrayBuffer()).byteLength).toBe(big.length);
  });

  test('clips and posters: only names of the pattern, only from their folders', async () => {
    S.put('_people.json.mp4', 'secret');
    for (const p of [
      R + '/clip/..%2F..%2F_people.json', R + '/clip/..%2F_people.json.mp4', R + '/clip/%2e%2e%2fposters%2fcinta-01-01.jpg', R + '/clip/../posters/cinta-01-01.jpg',
      R + '/clip/CINTA-01-01.mp4', R + '/clip/cinta-01-01.MP4', R + '/clip/cinta_01.mp4', R + '/clip/cinta-01-01.mp4.part', R + '/clip/.mp4', R + '/clip/cinta-01-01.jpg',
      R + '/poster/cinta-01-01.mp4', R + '/poster/cinta-01-01.png', R + '/clip/' + 'a'.repeat(41) + '.mp4', R + '/clip/no-existe.mp4', R + '/poster/no-existe.jpg',
      R + '/clip/cinta-01-01.mp4/x', R + '/clip', R + '/clips/cinta-01-01.mp4', R + '/clip/%00.mp4'
    ]) {
      const r = /** @type {any} */ (await S.raw('GET', p, ANA));
      expect([400, 404], p).toContain(r.status);
      expect(r.body.toString(), p).not.toContain('secret');
    }
    expect((await S.req('POST', R + '/clip/cinta-01-01.mp4', { as: ADMIN, body: {} })).status).toBe(405);
    expect((await S.req('DELETE', R + '/poster/cinta-01-01.jpg', { as: ADMIN })).status).toBe(405);
    expect((await S.req('POST', R, { as: ADMIN, body: {} })).status).toBe(405);
  });

  test('the hub: an exact date on the viewer\'s day in an earlier year, else the nearest within 3 days, else the month, else one of the day', async () => {
    const mem = { id: 'v-cinta-01-01', kind: 'video', title: 'Asado en el campo', date: { y: 1994, m: 12, d: 7, approx: false, label: '7 de diciembre de 1994' }, place: 'Ñipas', cover: R + '/poster/cinta-01-01.jpg', length: 560 };
    let t = (await S.json('GET', R + '/today?date=2026-12-07', { as: ANA })).body;
    expect(t).toEqual({ show: true, day: '2026-12-07', mode: 'day', offset: 0, years: 32, match: '2026-12-07', md: '12-07', more: 0, memory: mem });
    // without the viewer's day: the family's (Santiago's, UTC-3 in December); 23:30 there is still the 7th
    expect((await S.json('GET', R + '/today', { as: ANA })).body).toMatchObject({ day: '2026-12-07', offset: 0 });
    S.clock.now = new Date('2026-12-08T02:30:00Z');
    expect((await S.json('GET', R + '/today', { as: ANA })).body).toMatchObject({ day: '2026-12-07', offset: 0 });
    // half past midnight in Santiago is the 8th: "Un día como ayer"; but in California it is still the
    // 7th, and the page there sends its own day, which counts
    S.clock.now = new Date('2026-12-08T03:30:00Z');
    expect((await S.json('GET', R + '/today', { as: ANA })).body).toMatchObject({ day: '2026-12-08', mode: 'near', offset: -1, years: 32, match: '2026-12-07', more: 0, memory: { id: 'v-cinta-01-01' } });
    expect((await S.json('GET', R + '/today?date=2026-12-07', { as: ANA })).body).toMatchObject({ day: '2026-12-07', offset: 0 });
    // the album of 24 December 2022, the day after the viewer's 23rd ("Un día como mañana")
    t = (await S.json('GET', R + '/today?date=2026-12-23', { as: ANA })).body;
    expect(t).toMatchObject({ show: true, offset: 1, years: 4, md: '12-24', more: 0, memory: { id: 'a-navidad-2022', kind: 'album' } });
    // 4 days off: one of December in a past year, as before
    t = (await S.json('GET', R + '/today?date=2026-12-11', { as: ANA })).body;
    expect(t).toMatchObject({ show: true, day: '2026-12-11', mode: 'month', offset: null, match: null, md: null, more: 0 });
    expect(['a-navidad-2022', 'v-cinta-01-01', 'v-cinta-01-02']).toContain(t.memory.id);
    // nothing of March: one of the day from all of them, as before
    t = (await S.json('GET', R + '/today?date=2027-03-02', { as: ANA })).body;
    expect(t).toMatchObject({ show: true, mode: 'any', offset: null });
    // a date that is not a day: the family's
    for (const bad of ['2026-02-30', '12-07', 'x', '07-12-2026']) {
      expect((await S.json('GET', R + '/today?date=' + encodeURIComponent(bad), { as: ANA })).body.day, bad).toBe('2026-12-08');
    }
    S.clock.now = new Date('2026-12-07T20:00:00Z');
  });

  test('Actividad: the page, a memory opened (here or from the hub) and a clip played, titled on the dashboard', async () => {
    await S.json('GET', '/api/family/activity', { as: ADMIN });
    expect((await S.req('GET', '/recuerdos.html', { as: ANA })).status).toBe(200);
    const ok = [{ a: 'recuerdos', k: 'memory', i: 'v-cinta-01-01' }, { a: 'hub', k: 'memory', i: 'v-cinta-01-01' }, { a: 'recuerdos', k: 'play', i: 'v-cinta-01-01' },
      { a: 'recuerdos', k: 'memory', i: 'r-' + ids.rec }, { a: 'recuerdos', k: 'album', i: 'navidad-2022' }, { a: 'recuerdos', k: 'memory', i: 'v-ya-no-esta' }];
    for (const b of ok) expect((await S.req('POST', '/api/family/seen', { as: ANA, body: b })).status, JSON.stringify(b)).toBe(204);
    for (const b of [{ a: 'recuerdos', k: 'memory', i: 'V-Mayus' }, { a: 'recuerdos', k: 'memory', i: '../x' }, { a: 'recuerdos', k: 'memory' }, { a: 'hub', k: 'play', i: 'v-cinta-01-01' }, { a: 'recuerdos', k: 'song', i: 'x' }]) {
      expect((await S.req('POST', '/api/family/seen', { as: ANA, body: b })).status, JSON.stringify(b)).toBe(400);
    }
    const d = (await S.json('GET', '/api/family/activity?range=7', { as: ADMIN })).body;
    expect(d.apps.find(a => a.app === 'recuerdos')).toMatchObject({ visits: 1, people: 1 });
    expect(d.items.memory).toEqual([
      { app: 'recuerdos', kind: 'memory', id: 'v-cinta-01-01', opens: 2, people: 1, title: 'Asado en el campo' },
      { app: 'recuerdos', kind: 'memory', id: 'r-' + ids.rec, opens: 1, people: 1, title: 'La abuela la canta' },
      { app: 'recuerdos', kind: 'memory', id: 'v-ya-no-esta', opens: 1, people: 1, gone: true }
    ]);
    expect(d.items.play).toEqual([{ app: 'recuerdos', kind: 'play', id: 'v-cinta-01-01', opens: 1, people: 1, title: 'Asado en el campo' }]);
    // an album opened from Recuerdos counts for Recuerdos (the albums are part of it)
    expect(d.items.album).toEqual([{ app: 'recuerdos', kind: 'album', id: 'navidad-2022', opens: 1, people: 1, title: 'Navidad 2022' }]);
    const v = (await S.json('GET', '/api/family/activity/people/' + ids.ana + '?range=7', { as: ADMIN })).body;
    expect(v.visits[0].steps.map(s => [s.a, s.k, s.title || s.i || ''])).toEqual(expect.arrayContaining([['recuerdos', 'page', ''], ['recuerdos', 'memory', 'Asado en el campo'], ['recuerdos', 'play', 'Asado en el campo']]));
    // a memory's title is found even while its app is off
    await S.json('PUT', '/api/family/config', { as: ADMIN, body: { apps: { recuerdos: false } } });
    const d2 = (await S.json('GET', '/api/family/activity?range=7', { as: ADMIN })).body;
    expect(d2.items.memory[0].title).toBe('Asado en el campo');
    expect((await S.req('POST', '/api/family/seen', { as: ANA, body: ok[0] })).status).toBe(204);
    await S.json('PUT', '/api/family/config', { as: ADMIN, body: { apps: { recuerdos: true } } });
  });
});

test('the checks on their own: a tape file, a date, a link', () => {
  const t = RC.checkTape({ v: 2, segments: [] }, 'x', 2026);
  expect(t.tape).toBeNull();
  expect(RC.checkTape([], 'x', 2026).tape).toBeNull();
  expect(RC.checkTape({ segments: 'no' }, 'x', 2026).tape).toBeNull();
  const ok = RC.checkTape({ id: 'otra', title: '  Cinta\u0000 9 ', segments: [{ id: 'a', start: 5, people: ['Ana', 'ana', '  ', 'Luis (revisar)'], tags: ['Verano', 'verano', '!!', 'x'.repeat(31)] }, { id: 'b', start: 1 }] }, 'cinta-09', 2026);
  expect(ok.problems).toEqual(['its id "otra" is not its file name; the file name counts']);
  expect(ok.tape).toMatchObject({ id: 'cinta-09', title: 'Cinta 9', google: null, segments: [{ id: 'b', start: 1 }, { id: 'a', start: 5, people: [{ name: 'Ana', unsure: false }, { name: 'Luis', unsure: true }], tags: ['verano'], clip: null, poster: null }] });
  expect(RC.checkDate({ y: 2027 }, 2026).error).toBeTruthy();
  expect(RC.checkDate({ y: 1849 }, 2026).error).toBeTruthy();
  expect(RC.checkDate({ m: 3 }, 2026).error).toBeTruthy();
  expect(RC.checkDate({ y: 2000, d: 3 }, 2026).error).toBeTruthy();
  expect(RC.checkDate({ y: 2000, m: 2, d: 29 }, 2026).value).toEqual({ y: 2000, m: 2, d: 29, approx: false, label: '' });
  expect(RC.checkDate({ y: 1900, m: 2, d: 29 }, 2026).error).toBeTruthy();
  expect(RC.checkDate({ y: 1990.5 }, 2026).error).toBeTruthy();
  expect(RC.checkDate({ y: '1990' }, 2026).error).toBeTruthy();
  expect(RC.checkDate({ y: 1990, approx: true, label: 'Verano del 90' }, 2026).value).toEqual({ y: 1990, m: null, d: null, approx: true, label: 'Verano del 90' });
  expect(RC.googleLink('https://photos.google.com/share/AbC/photo/DeF?key=' + KEY + '&obfsgid=1')).toBe('https://photos.google.com/share/AbC/photo/DeF?key=' + KEY);
  for (const bad of ['http://photos.google.com/share/x', 'https://evil.example/share/x', 'https://u:p@photos.google.com/x', 'https://photos.google.com:444/x', 'javascript:alert(1)', 'https://photos.google.com/a b']) expect(RC.googleLink(bad), bad).toBeNull();
});
