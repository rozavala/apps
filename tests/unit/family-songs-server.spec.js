// @ts-check
// vps/family-songs.js through vps/family-site.js: the songbook's API on
// zavalaguzman.com. The real handler on a bare http server (127.0.0.1, a
// random port) over a temporary data folder, with Cloudflare Access played
// by tests/helpers/fake-access.js. Who may add, edit and delete what, the
// admin's history and restore, the checks on every field, the recordings
// (type, size, first bytes, byte ranges), the hub's song of the day and the
// birthday song, and a hand-written file read back safely. Every person,
// email, date and verse is invented.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const zlib = require('zlib');
const FS = require('../../vps/family-site.js');
const access = require('../../vps/cf-access.js');
const FA = require('../helpers/fake-access.js');
const SONGS = require('../../vps/family-songs.js');

const REPO = path.join(__dirname, '..', '..');
const ADMIN = 'organiza@example.com';
const ANA = 'ana.prueba@example.com';
const LUIS = 'luis.ejemplo@example.com';
const key = FA.makeKey('canc');
const MAX = 4096;   // the recordings' cap in this test (95 MB on the server)

const TREE = {
  v: 1, imp: null, cfg: { map: {} },
  P: {
    T1: { g: 'Ana', s: 'Prueba', e: [['BIRT', '10 JAN 1950']] },
    T2: { g: 'Luis', s: 'Ejemplo', e: [['BIRT', '5 DEC 1980']] },   // his birthday is "today"
    T3: { g: 'Rosa', s: 'Prueba', e: [['BIRT', '29 FEB 2000']] }
  },
  F: {}
};
function writeTree(dataDir) {
  const dir = path.join(dataDir, '_household');
  fs.mkdirSync(dir, { recursive: true });
  const d = zlib.gzipSync(Buffer.from(JSON.stringify(TREE))).toString('base64');
  fs.writeFileSync(path.join(dir, 'family_tree_1.json'), JSON.stringify({ i: 1, ts: 1000, d }));
  fs.writeFileSync(path.join(dir, 'family_tree.json'), JSON.stringify({ v: 2, ts: 1000, parts: 1, enc: 'gzip64', len: d.length, people: 3 }));
}
// a tiny, real WAV file: 8 kHz mono 8-bit, n samples of a square wave
function wav(n = 400) {
  const b = Buffer.alloc(44 + n);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n, 4); b.write('WAVE', 8); b.write('fmt ', 12);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(8000, 24); b.writeUInt32LE(8000, 28);
  b.writeUInt16LE(1, 32); b.writeUInt16LE(8, 34); b.write('data', 36); b.writeUInt32LE(n, 40);
  for (let i = 0; i < n; i++) b[44 + i] = (i >> 4) & 1 ? 160 : 96;
  return b;
}

/** @type {any} */ let jwks;
test.beforeAll(async () => { jwks = await FA.jwksServer([key]); });
test.afterAll(async () => { await new Promise(r => jwks.server.close(r)); });

async function start() {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'family-songs-'));
  writeTree(dataDir);
  const clock = { now: new Date('2026-12-05T15:00:00Z') };
  const verifier = access.createVerifier({ team: FA.TEAM, aud: FA.AUD, certsUrl: jwks.url });
  const server = http.createServer(FS.createHandler({ openDoor: true, dataDir, rootDir: REPO, verifier, admins: [ADMIN], log: () => {}, now: () => clock.now, songsMaxFile: MAX }));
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
  const close = async () => { await new Promise(r => server.close(r)); fs.rmSync(dataDir, { recursive: true, force: true }); };
  return { dataDir, clock, port, req, json, close };
}

// invented verses
const BODY = '{key: G}\n[G]Canta la [C]ronda del [D7]patio\n[G]todos en [D]rueda a can[G]tar\n\nEstribillo:\n[Em]Gira que [C]gira\n[D7]vuelve a em[G]pezar';
const ABC = 'M:3/4\nL:1/4\nK:G\nG A B | c2 B | A2 G |]';

test.describe('Cancionero on the family site', () => {
  test.describe.configure({ mode: 'serial' });
  /** @type {any} */ let S;
  const ids = /** @type {Record<string, string>} */ ({});
  const C = '/api/family/cancionero';
  const song = (o = {}) => Object.assign({ kind: 'cancion', title: 'La ronda del patio', credit: 'Popular, inventada para la prueba', family: 'La canta Ana en las sobremesas', members: [], year: 1987, tags: ['sobremesa', 'Infantil'], notes: 'Se baila en rueda.', body: BODY, abc: ABC }, o);
  let first = '';

  test.beforeAll(async () => {
    S = await start();
    await S.json('GET', '/api/me', { as: ADMIN });
    const add = async (body) => (await S.json('POST', '/api/family/members', { as: ADMIN, body })).body.id;
    ids.ana = await add({ treeId: 'T1', email: ANA });
    ids.luis = await add({ treeId: 'T2', email: LUIS });
    ids.rosa = await add({ treeId: 'T3' });
    for (const e of [ANA, LUIS]) await S.json('GET', '/api/me', { as: e });
    ids.admin = (await S.json('GET', '/api/me', { as: ADMIN })).body.id;
  });
  test.afterAll(async () => { await S.close(); });

  test('while the app is off the songbook is not there at all', async () => {
    for (const [m, u] of [['GET', C], ['GET', C + '/today'], ['POST', C + '/songs'], ['GET', C + '/songs/s0123456789'], ['GET', C + '/files/' + 'a'.repeat(32)]]) {
      expect((await S.req(m, u, { as: ADMIN, body: m === 'POST' ? song() : undefined })).status, m + ' ' + u).toBe(404);
    }
    for (const u of ['/cancionero.html', '/js/cancionero.js', '/js/cancionero-engine.js', '/css/cancionero.css']) expect((await S.req('GET', u, { as: ANA })).status, u).toBe(404);
    // the hub draws its card with the songbook's logo, so that one file is there with the hub
    expect((await S.req('GET', '/js/cancionero-art.js', { as: ANA })).status).toBe(200);
    const cfg = (await S.json('GET', '/api/family/config', { as: ANA })).body;
    expect(cfg.apps.find(a => a.id === 'cancionero')).toMatchObject({ page: 'cancionero.html', enabled: false });
    expect((await S.req('PUT', '/api/family/config', { as: ADMIN, body: { apps: { cancionero: true } } })).status).toBe(200);
    for (const u of ['/cancionero.html', '/js/cancionero.js', '/js/cancionero-engine.js', '/js/cancionero-art.js', '/css/cancionero.css', '/js/guitar-jam-audio.js', '/js/guitar-jam-art.js', '/js/oido-audio.js']) {
      expect((await S.req('GET', u, { as: ANA })).status, u).toBe(200);
    }
    const page = await (await S.req('GET', '/cancionero.html', { as: ANA })).text();
    expect(page).toContain('zs-family');
    // empty: no songs, no card
    expect((await S.json('GET', C, { as: ANA })).body).toMatchObject({ songs: [], admin: false, me: ids.ana });
    expect((await S.json('GET', C + '/today', { as: ANA })).body).toEqual({ show: false });
    // signed out: nothing
    expect((await S.req('GET', C)).status).toBe(403);
  });

  test('any member adds a song; it records who and when; the list is sorted by title', async () => {
    const r = await S.json('POST', C + '/songs', { as: ANA, body: song({ members: [ids.luis] }) });
    expect(r.status).toBe(200);
    first = r.body.song.id;
    expect(first).toMatch(/^s[a-f0-9]{10}$/);
    expect(r.body.song).toMatchObject({
      kind: 'cancion', title: 'La ronda del patio', year: 1987, tags: ['sobremesa', 'infantil'], rev: 1, recordings: [],
      addedBy: { id: ids.ana, name: 'Ana Prueba' }, addedAt: '2026-12-05T15:00:00.000Z', members: [{ id: ids.luis, name: 'Luis Ejemplo' }], canDelete: true
    });
    const p = await S.json('POST', C + '/songs', { as: LUIS, body: { kind: 'poema', title: 'Al alba', body: 'Despierta el día\nsobre el cerro' } });
    expect(p.status).toBe(200);
    expect(p.body.song).toMatchObject({ kind: 'poema', credit: '', year: null, tags: [], abc: '', canDelete: true });
    const list = (await S.json('GET', C, { as: LUIS })).body;
    expect(list.songs.map(s => s.title)).toEqual(['Al alba', 'La ronda del patio']);
    expect(list.songs[1]).toMatchObject({ firstLine: 'Canta la ronda del patio', chords: true, melody: true, recordings: 0, mine: false, members: [{ id: ids.luis, name: 'Luis Ejemplo' }] });
    expect(list.songs[1].body).toBeUndefined();
    expect(list.songs[1].text).toContain('todos en rueda a cantar');
    expect(list.people.map(x => x.id).sort()).toEqual([ids.admin, ids.ana, ids.luis, ids.rosa].sort());
    // with the lyrics, for the printed booklet
    const full = (await S.json('GET', C + '?full=1', { as: LUIS })).body;
    expect(full.songs[1].body).toBe(BODY);
    expect(full.songs[1].abc).toBe(ABC);
  });

  test('every field is checked', async () => {
    const bad = async (o, re) => {
      const r = await S.json('POST', C + '/songs', { as: ANA, body: o });
      expect(r.status, JSON.stringify(o).slice(0, 80)).toBe(400);
      if (re) expect(r.body.error).toMatch(re);
    };
    await bad(song({ title: '' }), /title/);
    await bad(song({ title: '   ' }), /title/);
    await bad(song({ title: 'x'.repeat(101) }), /title/);
    await bad(song({ kind: 'himno' }), /kind/);
    await bad(song({ year: 1600 }), /year/);
    await bad(song({ year: 2027 }), /year/);
    await bad(song({ year: '1987' }), /year/);
    await bad(song({ tags: Array.from({ length: 11 }, (_, i) => 't' + i) }), /tags/);
    await bad(song({ tags: ['<script>'] }), /tag/);
    await bad(song({ tags: ['x'.repeat(31)] }), /tag/);
    await bad(song({ members: ['p000000000000'] }), /roster/);
    await bad(song({ members: ['../../etc'] }), /roster/);
    await bad(song({ credit: 'x'.repeat(121) }), /credit/);
    await bad(song({ notes: 'x'.repeat(2001) }), /notes/);
    await bad(song({ body: 'la '.repeat(7000) }), /lyrics/);
    await bad(song({ body: 'la\n'.repeat(1600) }), /lines/);
    await bad(song({ body: 42 }), /lyrics/);
    await bad(song({ abc: 'T:sin notas' }), /melody/);
    await bad(song({ abc: 'x'.repeat(6001) }), /melody/);
    await bad([song()]);
    expect((await S.req('POST', C + '/songs', { as: ANA, body: 'not json', headers: { 'content-type': 'application/json' } })).status).toBe(400);
    expect((await S.req('POST', C + '/songs', { as: ANA, body: JSON.stringify(song()), headers: { 'content-type': 'text/plain' } })).status).toBeGreaterThanOrEqual(400);
    // control characters out, spaces folded, tags lower case and once each
    const r = await S.json('POST', C + '/songs', { as: ANA, body: song({ title: '  Canción\u0007  con   espacios  ', tags: ['Navidad', 'navidad', 'NAVIDAD'], body: 'a\u0000b\r\n[C]do' }) });
    expect(r.status).toBe(200);
    expect(r.body.song).toMatchObject({ title: 'Canción con espacios', tags: ['navidad'], body: 'ab\n[C]do' });
    expect((await S.req('DELETE', C + '/songs/' + r.body.song.id, { as: ANA })).status).toBe(200);
    // a request from another site is refused
    expect((await S.req('POST', C + '/songs', { as: ANA, body: song(), headers: { origin: 'https://evil.example.com' } })).status).toBe(403);
  });

  test('anyone edits; the last editor is kept; a stale edit is refused; the history keeps copies', async () => {
    const u = C + '/songs/' + first;
    const r = await S.json('PUT', u, { as: LUIS, body: { title: 'La ronda del patio grande', rev: 1 } });
    expect(r.status).toBe(200);
    expect(r.body.song).toMatchObject({ title: 'La ronda del patio grande', rev: 2, body: BODY, addedBy: { id: ids.ana }, updatedBy: { id: ids.luis }, canDelete: false });
    // someone still on rev 1
    const stale = await S.json('PUT', u, { as: ANA, body: { title: 'Otra cosa', rev: 1 } });
    expect(stale.status).toBe(409);
    expect(stale.body.song.title).toBe('La ronda del patio grande');
    expect((await S.json('PUT', u, { as: ANA, body: { year: 1600, rev: 2 } })).status).toBe(400);
    expect((await S.json('PUT', u, { as: ANA, body: { body: BODY + '\n[G]fin', rev: 2 } })).body.song.rev).toBe(3);
    expect((await S.json('PUT', C + '/songs/s9999999999', { as: ANA, body: { title: 'x' } })).status).toBe(404);
    expect((await S.json('PUT', C + '/songs/..%2F..%2Fx', { as: ANA, body: { title: 'x' } })).status).toBe(404);
    expect(fs.readdirSync(path.join(S.dataDir, '.history', '_cancionero', first))).toHaveLength(2);
  });

  test('only an admin sees the history and puts back an earlier version', async () => {
    const u = C + '/songs/' + first;
    expect((await S.json('GET', u + '/history', { as: ANA })).status).toBe(403);
    const h = await S.json('GET', u + '/history', { as: ADMIN });
    expect(h.status).toBe(200);
    expect(h.body.history.map(x => [x.title, x.rev])).toEqual([['La ronda del patio grande', 2], ['La ronda del patio', 1]]);
    const oldest = h.body.history[1].ver;
    expect((await S.json('POST', u + '/restore', { as: LUIS, body: { ver: oldest } })).status).toBe(403);
    expect((await S.json('POST', u + '/restore', { as: ADMIN, body: { ver: 'nope' } })).status).toBe(404);
    const r = await S.json('POST', u + '/restore', { as: ADMIN, body: { ver: oldest } });
    expect(r.status).toBe(200);
    expect(r.body.song).toMatchObject({ title: 'La ronda del patio', rev: 4, addedBy: { id: ids.ana }, updatedBy: { id: ids.admin } });
  });

  test('recordings: audio or video, checked by type, size and first bytes, played in ranges', async () => {
    const u = C + '/songs/' + first + '/recordings';
    const up = (as, body, type, title = '') => S.json('POST', u + '?title=' + encodeURIComponent(title), { as, body, headers: { 'content-type': type } });
    const a = wav();
    const r = await up(LUIS, a, 'audio/x-wav', 'Luis en la sobremesa');
    expect(r.status).toBe(200);
    const rec = r.body.song.recordings[0];
    expect(rec).toMatchObject({ type: 'audio/wav', title: 'Luis en la sobremesa', size: a.length, by: { id: ids.luis }, mine: true, canDelete: true, at: '2026-12-05T15:00:00.000Z' });
    expect(rec.id).toMatch(/^[a-f0-9]{32}$/);
    // played back whole, and in byte ranges (a phone's player asks for them)
    const f = C + '/files/' + rec.id;
    const whole = await S.req('GET', f, { as: ANA });
    expect(whole.status).toBe(200);
    expect(whole.headers.get('content-type')).toBe('audio/wav');
    expect(whole.headers.get('accept-ranges')).toBe('bytes');
    expect(whole.headers.get('x-content-type-options')).toBe('nosniff');
    expect(whole.headers.get('content-security-policy')).toContain('sandbox');
    expect(Buffer.from(await whole.arrayBuffer()).equals(a)).toBe(true);
    expect(whole.headers.get('content-disposition')).toBe('inline');
    expect((await S.req('GET', f + '?descargar=1', { as: ANA })).headers.get('content-disposition')).toBe('attachment');
    const part = await S.req('GET', f, { as: ANA, headers: { range: 'bytes=0-11' } });
    expect(part.status).toBe(206);
    expect(part.headers.get('content-range')).toBe('bytes 0-11/' + a.length);
    expect(Buffer.from(await part.arrayBuffer()).toString('latin1')).toBe('RIFF' + a.slice(4, 8).toString('latin1') + 'WAVE');
    const tail = await S.req('GET', f, { as: ANA, headers: { range: 'bytes=-4' } });
    expect(tail.status).toBe(206);
    expect((await tail.arrayBuffer()).byteLength).toBe(4);
    const open = await S.req('GET', f, { as: ANA, headers: { range: 'bytes=40-' } });
    expect(open.headers.get('content-range')).toBe('bytes 40-' + (a.length - 1) + '/' + a.length);
    expect((await S.req('GET', f, { as: ANA, headers: { range: 'bytes=99999-' } })).status).toBe(416);
    expect((await S.req('HEAD', f, { as: ANA })).headers.get('content-length')).toBe(String(a.length));
    expect((await S.req('GET', C + '/files/' + 'b'.repeat(32), { as: ANA })).status).toBe(404);
    expect((await S.req('GET', C + '/files/..%2F..%2F_household%2Ffamily_tree.json', { as: ANA })).status).toBe(404);
    expect((await S.req('GET', f)).status).toBe(403);
    // refused: not audio or video, a page dressed as audio, empty, too big
    expect((await up(LUIS, Buffer.from('<html><script>alert(1)</script></html>'), 'text/html')).status).toBe(415);
    expect((await up(LUIS, Buffer.from('<html><script>alert(1)</script></html>'), 'audio/mpeg')).status).toBe(415);
    expect((await up(LUIS, Buffer.from('RIFF0000AVI LIST'), 'audio/wav')).status).toBe(415);
    expect((await up(LUIS, Buffer.alloc(0), 'audio/wav')).status).toBe(400);
    expect((await up(LUIS, wav(MAX), 'audio/wav')).status).toBe(413);
    // a body that streams past the cap without saying its length
    const big = wav(MAX);
    const chunked = await new Promise((resolve) => {
      const rq = http.request({ host: '127.0.0.1', port: S.port, method: 'POST', path: u, headers: { 'content-type': 'audio/wav', 'transfer-encoding': 'chunked', 'cf-access-jwt-assertion': FA.sign(key, { email: LUIS }) } }, (res) => { res.resume(); resolve(res.statusCode); });
      rq.on('error', () => resolve('reset'));
      rq.write(big.slice(0, 2000)); rq.write(big.slice(2000)); rq.end();
    });
    expect([413, 'reset']).toContain(chunked);
    // nothing half-written is left behind
    const files = fs.readdirSync(path.join(S.dataDir, '_cancionero', 'files'));
    expect(files).toEqual([rec.id + '.wav']);
    // the kinds of file a phone makes
    const m4a = Buffer.concat([Buffer.from([0, 0, 0, 0x20]), Buffer.from('ftypM4A '), Buffer.alloc(40)]);
    const v = await up(ANA, m4a, 'video/mp4', 'Un video');
    expect(v.status).toBe(200);
    expect(v.body.song.recordings[1]).toMatchObject({ type: 'video/mp4', title: 'Un video', mine: true });
    // what each type checks
    expect(SONGS.mediaType('audio/mp3')).toBe('audio/mpeg');
    expect(SONGS.mediaType('Audio/X-M4A; codecs=x')).toBe('audio/mp4');
    expect(SONGS.mediaType('application/pdf')).toBe(null);
    expect(SONGS.sniff('audio/mpeg', Buffer.from('ID3\u0004\u0000\u0000\u0000\u0000\u0000\u0000\u0000\u0000', 'latin1'))).toBe(true);
    expect(SONGS.sniff('audio/ogg', Buffer.from('OggS\u0000\u0002\u0000\u0000\u0000\u0000\u0000\u0000', 'latin1'))).toBe(true);
    expect(SONGS.sniff('video/webm', Buffer.from([0x1A, 0x45, 0xDF, 0xA3, 0, 0, 0, 0, 0, 0, 0, 0]))).toBe(true);
    expect(SONGS.sniff('video/quicktime', Buffer.concat([Buffer.from([0, 0, 0, 8]), Buffer.from('moov0000')]))).toBe(true);
    expect(SONGS.sniff('video/mp4', Buffer.from('<!doctype html>'))).toBe(false);
    expect(SONGS.MAX_FILE).toBe(95 * 1024 * 1024);
    // only who added it (or an admin) renames or deletes a recording
    const one = C + '/songs/' + first + '/recordings/' + rec.id;
    const two = C + '/songs/' + first + '/recordings/' + v.body.song.recordings[1].id;
    expect((await S.json('PUT', one, { as: ANA, body: { title: 'otro' } })).status).toBe(403);
    expect((await S.json('PUT', one, { as: LUIS, body: { title: 'Luis, 2026' } })).body.song.recordings[0].title).toBe('Luis, 2026');
    expect((await S.req('DELETE', one, { as: ANA })).status).toBe(403);
    expect((await S.req('DELETE', two, { as: ADMIN })).status).toBe(200);
    expect((await S.req('DELETE', one, { as: LUIS })).status).toBe(200);
    expect((await S.req('GET', f, { as: ANA })).status).toBe(404);
    expect((await S.json('GET', C + '/songs/' + first, { as: ANA })).body.song.recordings).toEqual([]);
  });

  test('only who added a song, or an admin, deletes it; an admin brings it back', async () => {
    const mine = (await S.json('POST', C + '/songs', { as: LUIS, body: song({ title: 'Para borrar', tags: [] }) })).body.song.id;
    expect((await S.req('DELETE', C + '/songs/' + mine, { as: ANA })).status).toBe(403);
    expect((await S.req('DELETE', C + '/songs/' + mine, { as: LUIS })).status).toBe(200);
    expect((await S.req('GET', C + '/songs/' + mine, { as: LUIS })).status).toBe(404);
    expect((await S.json('GET', C + '/deleted', { as: LUIS })).status).toBe(403);
    const del = (await S.json('GET', C + '/deleted', { as: ADMIN })).body.deleted;
    const d = del.find(x => x.id === mine);
    expect(d).toMatchObject({ title: 'Para borrar', addedBy: { id: ids.luis } });
    const back = await S.json('POST', C + '/songs/' + mine + '/restore', { as: ADMIN, body: { ver: d.ver } });
    expect(back.status).toBe(200);
    expect(back.body.song).toMatchObject({ title: 'Para borrar', addedBy: { id: ids.luis } });
    expect((await S.json('GET', C + '/deleted', { as: ADMIN })).body.deleted.find(x => x.id === mine)).toBeUndefined();
    // an admin deletes anyone's
    expect((await S.req('DELETE', C + '/songs/' + mine, { as: ADMIN })).status).toBe(200);
  });

  test('the hub card: the song of the day, the same all day; on a birthday, a birthday song', async () => {
    // Luis's birthday is today (5 December, the family's calendar): no song is tagged for it yet
    let t = (await S.json('GET', C + '/today', { as: ANA })).body;
    expect(t).toMatchObject({ show: true, day: '2026-12-05', birthday: false });
    const plain = t.song.id;
    expect((await S.json('GET', C + '/today', { as: LUIS })).body.song.id).toBe(plain);
    const bday = (await S.json('POST', C + '/songs', { as: ANA, body: song({ title: 'Cumpleaños feliz de la casa', tags: ['cumpleaños'], body: '[C]Hoy es un día de [G7]fiesta' }) })).body.song.id;
    t = (await S.json('GET', C + '/today', { as: ANA })).body;
    expect(t).toMatchObject({ birthday: true, song: { id: bday, title: 'Cumpleaños feliz de la casa', firstLine: 'Hoy es un día de fiesta' } });
    expect(t.people).toEqual([{ id: ids.luis, name: 'Luis Ejemplo' }]);
    expect((await S.json('GET', C + '/today', { as: LUIS })).body.people).toEqual([{ id: ids.luis, name: 'Luis Ejemplo', me: true }]);
    // the next day: no birthday, a song of the day for everyone
    S.clock.now = new Date('2026-12-06T15:00:00Z');
    t = (await S.json('GET', C + '/today', { as: ANA })).body;
    expect(t).toMatchObject({ day: '2026-12-06', birthday: false, people: [] });
    // late at night in Santiago it is still the 6th
    S.clock.now = new Date('2026-12-07T02:30:00Z');
    expect((await S.json('GET', C + '/today', { as: ANA })).body.day).toBe('2026-12-06');
    // born on 29 February: the 28th in a year without one
    S.clock.now = new Date('2027-02-28T15:00:00Z');
    t = (await S.json('GET', C + '/today', { as: ANA })).body;
    expect(t.people.map(p => p.id)).toEqual([ids.rosa]);
    expect(t.song.id).toBe(bday);
    S.clock.now = new Date('2026-12-05T15:00:00Z');
  });

  test('a hand-written file is read back safely; a bad one is skipped', async () => {
    const dir = path.join(S.dataDir, '_cancionero', 'songs');
    fs.writeFileSync(path.join(dir, 'zamba-de-prueba.json'), JSON.stringify({
      title: '  Zamba <b>de</b> prueba ', kind: 'opera', year: 'antes', tags: ['Folclore', 'x'.repeat(50), 7, 'folclore'], members: ['nadie', ids.ana],
      body: '[Am]Por la que[E7]brada', recordings: [{ id: 'zz', type: 'audio/wav' }, { id: 'c'.repeat(32), type: 'text/html' }, { id: 'd'.repeat(32), type: 'audio/mpeg', title: 'ok' }], rev: -3
    }));
    fs.writeFileSync(path.join(dir, 'roto.json'), '{ not json');
    fs.writeFileSync(path.join(dir, 'sin-titulo.json'), JSON.stringify({ body: 'x' }));
    fs.writeFileSync(path.join(dir, '..bad.json'), JSON.stringify({ title: 'x' }));
    fs.writeFileSync(path.join(dir, 'futura.json'), JSON.stringify({ v: 2, title: 'x' }));
    const list = (await S.json('GET', C, { as: ANA })).body.songs;
    expect(list.find(s => ['roto', 'sin-titulo', '..bad', 'futura'].includes(s.id))).toBeUndefined();
    const z = (await S.json('GET', C + '/songs/zamba-de-prueba', { as: ANA })).body.song;
    expect(z).toMatchObject({ id: 'zamba-de-prueba', title: 'Zamba <b>de</b> prueba', kind: 'cancion', year: null, tags: ['folclore'], rev: 1 });
    expect(z.members.map(m => m.id)).toEqual([ids.ana]);
    expect(z.recordings.map(r => r.id)).toEqual(['d'.repeat(32)]);
    // and it edits like any other
    expect((await S.json('PUT', C + '/songs/zamba-de-prueba', { as: ANA, body: { year: 1999 } })).body.song).toMatchObject({ year: 1999, rev: 2 });
  });

  test('the checks on their own', () => {
    const members = new Set(['p0123456789ab']);
    expect(SONGS.checkSong({ title: 'Hola' }, null, members, 2026)).toMatchObject({ value: { title: 'Hola', kind: 'cancion', tags: [], members: [], year: null } });
    expect(SONGS.checkSong({}, null, members, 2026).error).toMatch(/title/);
    // on an edit every field is optional, and a member who left stays on the song
    const cur = SONGS.normalize({ title: 'Vieja', members: ['p999999999999'] }, 'vieja');
    expect(SONGS.checkSong({ members: ['p999999999999', 'p0123456789ab'] }, cur, members, 2026)).toMatchObject({ value: { title: 'Vieja', members: ['p999999999999', 'p0123456789ab'] } });
    expect(SONGS.checkSong({ year: 2026 }, cur, members, 2026).value.year).toBe(2026);
    expect(SONGS.checkSong({ year: null }, cur, members, 2026).value.year).toBe(null);
    expect(SONGS.normalize(null, 'x')).toBe(null);
    expect(SONGS.normalize({ title: 'ok' }, 'x')).toMatchObject({ v: 1, id: 'x', body: '', abc: '', recordings: [] });
  });

  test('a song may link to its Google Photos album: checked and cleaned as in Álbumes; empty clears it', async () => {
    const SH = 'https://photos.google.com/share/AF1QipFakeSongAlbum_0123456789?key=FakeKey-0123456789_abc';
    const r = await S.json('POST', C + '/songs', { as: LUIS, body: song({ title: 'Con álbum', album: SH + '&obfsgid=118000000000000000001&email=luis.ejemplo%40example.com' }) });
    expect(r.status).toBe(200);
    const id = r.body.song.id;
    expect(r.body.song.album).toBe(SH);
    const raw = fs.readFileSync(path.join(S.dataDir, '_cancionero', 'songs', id + '.json'), 'utf8');
    expect(raw).not.toMatch(/obfsgid|luis\.ejemplo/);
    expect(JSON.parse(raw).album).toBe(SH);
    // other links are refused, with the reason's code; the song is unchanged
    for (const [album, code] of [['https://example.com/fotos', 'host'], ['http://photos.app.goo.gl/FakeCode12345', 'scheme'], ['https://photos.google.com/share/AF1QipFakeSongAlbum_0123456789', 'key'], ['javascript:alert(1)', 'scheme'], ['hola', 'not-url'], [42, 'not-url']]) {
      const bad = await S.json('PUT', C + '/songs/' + id, { as: LUIS, body: { album } });
      expect(bad.status, String(album)).toBe(400);
      expect(bad.body.code, String(album)).toBe(code);
    }
    expect((await S.json('GET', C + '/songs/' + id, { as: ANA })).body.song.album).toBe(SH);
    // a short link and an /album/ link are fine; empty (or null) clears it
    expect((await S.json('PUT', C + '/songs/' + id, { as: ANA, body: { album: ' photos.app.goo.gl/FakeCode12345?_imcp=1 ' } })).body.song.album).toBe('https://photos.app.goo.gl/FakeCode12345');
    expect((await S.json('PUT', C + '/songs/' + id, { as: ANA, body: { album: 'https://photos.google.com/u/1/album/AF1QipFakeSongAlbum_0123456789' } })).body.song.album).toBe('https://photos.google.com/album/AF1QipFakeSongAlbum_0123456789');
    // other edits leave it alone
    expect((await S.json('PUT', C + '/songs/' + id, { as: ANA, body: { notes: 'otra nota' } })).body.song.album).toBe('https://photos.google.com/album/AF1QipFakeSongAlbum_0123456789');
    expect((await S.json('PUT', C + '/songs/' + id, { as: ANA, body: { album: '' } })).body.song.album).toBe('');
    expect((await S.json('PUT', C + '/songs/' + id, { as: ANA, body: { album: SH } })).body.song.album).toBe(SH);
    expect((await S.json('PUT', C + '/songs/' + id, { as: ANA, body: { album: null } })).body.song.album).toBe('');
    // a file from before (no album) reads as none; a bad one written by hand is not served
    const dir = path.join(S.dataDir, '_cancionero', 'songs');
    fs.writeFileSync(path.join(dir, 'sin-album.json'), JSON.stringify({ title: 'Sin álbum', body: 'La la la' }));
    fs.writeFileSync(path.join(dir, 'album-malo.json'), JSON.stringify({ title: 'Álbum malo', album: 'https://evil.example/x' }));
    fs.writeFileSync(path.join(dir, 'album-a-mano.json'), JSON.stringify({ title: 'A mano', album: SH + '&email=x%40example.com' }));
    expect((await S.json('GET', C + '/songs/sin-album', { as: ANA })).body.song).toMatchObject({ title: 'Sin álbum', album: '' });
    expect((await S.json('GET', C + '/songs/album-malo', { as: ANA })).body.song.album).toBe('');
    expect((await S.json('GET', C + '/songs/album-a-mano', { as: ANA })).body.song.album).toBe(SH);
    expect(JSON.parse(fs.readFileSync(path.join(dir, 'sin-album.json'), 'utf8'))).toEqual({ title: 'Sin álbum', body: 'La la la' });   // reading never rewrites it
    for (const f of ['sin-album', 'album-malo', 'album-a-mano']) fs.unlinkSync(path.join(dir, f + '.json'));
    expect((await S.json('DELETE', C + '/songs/' + id, { as: LUIS })).status).toBe(200);
    expect(SONGS.checkSong({ title: 'x', album: '   ' }, null, new Set(), 2026).value.album).toBe('');
    expect(SONGS.normalize({ title: 'ok' }, 'x').album).toBe('');
  });

  test('the household server is untouched: no songbook there', async () => {
    const src = fs.readFileSync(path.join(REPO, 'vps', 'server.js'), 'utf8');
    expect(src).not.toMatch(/cancionero|family-songs/);
  });
});
