// @ts-check
// Recuerdos: "Voces", the family's voices as audio. The kind `voz` (a voice
// that is not a saying), the page's engine (js/recuerdos-voces-engine.js: date
// order, one card a person, a person's entries), the server through
// vps/family-site.js on a bare http server (127.0.0.1, a random port) over a
// temporary folder: each dicho's `audio` while its voces/<id>.m4a is there,
// and the audio route (a token needed, only names of the pattern, no
// traversal, byte ranges, audio/mp4, a missing file a 404); and
// tools/build-recuerdos-voces.js on an invented folder (--dry-run writes
// nothing; with ffmpeg, a tiny generated clip is cut, and a file already
// there is never replaced). Tapes, people and words are invented.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const zlib = require('zlib');
const { execFileSync, spawnSync } = require('child_process');
const FS = require('../../vps/family-site.js');
const access = require('../../vps/cf-access.js');
const FA = require('../helpers/fake-access.js');
const RC = require('../../vps/family-recuerdos.js');
const E = require('../../js/recuerdos-engine.js');
const V = require('../../js/recuerdos-voces-engine.js');

const REPO = path.join(__dirname, '..', '..');
const TOOL = path.join(REPO, 'tools', 'build-recuerdos-voces.js');
const ADMIN = 'organiza@example.com';
const ANA = 'ana.prueba@example.com';
const key = FA.makeKey('voces');
const R = '/api/family/recuerdos';

const TREE = { v: 1, imp: null, cfg: { map: {} }, P: { I1: { g: 'Ana', s: 'Prueba', e: [] }, I2: { g: 'Pedro', s: 'Ejemplo', e: [] } }, F: {} };
const TAPE = {
  v: 1, id: 'cinta-01', title: 'Cinta 1', duration: 2000,
  segments: [
    { id: 'cinta-01-01', start: 0, end: 300, date: { y: 1994, m: 12, d: 20 }, place: 'Ñipas', summary: 'La cena de fin de año.', people: [{ name: 'Ana', tree: 'I1' }], clip: 'cinta-01-01.mp4' },
    { id: 'cinta-01-02', start: 300, end: 600, date: { y: 2001, m: 3, d: 2 }, place: 'Lago Azul', summary: 'Un paseo en bote.', people: [{ name: 'Pedro', tree: 'I2' }], clip: 'cinta-01-02.mp4' },
    { id: 'cinta-01-03', start: 600, end: 700, summary: 'Sin fecha.', people: [], clip: 'no-esta.mp4' }
  ]
};
const FILE = {
  v: 1,
  dichos: [
    { id: 'saludo-ana', seg: 'cinta-01-02', t0: 3, t1: 12, kind: 'voz', title: 'Un saludo desde el bote', text: '', who: [{ name: 'Ana', tree: 'I1' }, { name: 'Pedro', tree: 'I2', unsure: true }] },
    { id: 'brindis-1', seg: 'cinta-01-01', t0: 65, t1: 92.5, kind: 'brindis', title: 'El brindis', text: 'Salud.', who: [{ name: 'Ana', tree: 'I1' }] },
    { id: 'cuento-1', seg: 'cinta-01-03', t0: 1, t1: 20, kind: 'voz', title: 'Un cuento', text: '', who: ['Tío Lucho'] }
  ]
};

test('the kind voz: read like any other kind; the engine has its words', () => {
  expect(Object.keys(E.DICHO_KINDS)).toEqual(['brindis', 'discurso', 'dicho', 'poema', 'cancion', 'voz']);
  expect(E.DICHO_KINDS.voz).toEqual({ es: 'Voz', en: 'Voice' });
  const r = RC.normalizeDichos(FILE);
  expect(r.problems).toEqual([]);
  expect(r.dichos.map(d => [d.id, d.kind])).toEqual([['saludo-ana', 'voz'], ['brindis-1', 'brindis'], ['cuento-1', 'voz']]);
  // text is optional for a voice, as for any kind; an unknown kind is still left out
  expect(RC.normalizeDichos({ dichos: [{ id: 'x', seg: 's', t0: 0, t1: 1, kind: 'voces', title: 'x' }] }).problems)
    .toEqual(['dicho 1 (x): kind is brindis, discurso, dicho, poema, cancion, voz; left out']);
  expect(RC.checkDicho({ id: 'y', seg: 's', t0: 0, t1: 4, kind: 'voz', title: 'Hola' }, true).dicho).toMatchObject({ kind: 'voz', text: '' });
});

test('the page\'s engine: date order, one card a person, a person\'s entries, not in the dichos list', () => {
  // as the server lists them: newest moment first, then their time; undated last
  const list = [
    { id: 'b', memory: 'v-2', t0: 9, t1: 20, kind: 'voz', date: { y: 2001 }, who: [{ key: 't:I1', name: 'Ana' }, { key: 't:I2', name: 'Pedro', unsure: true }] },
    { id: 'a', memory: 'v-2', t0: 1, t1: 4, kind: 'brindis', date: { y: 2001 }, who: [{ key: 't:I1', name: 'Ana' }] },
    { id: 'c', memory: 'v-1', t0: 5, t1: 65, kind: 'dicho', date: { y: 1994 }, who: [{ name: 'Tío Lucho' }, { key: 't:I1', name: 'Ana' }, { key: 't:I1', name: 'Ana' }] },
    { id: 'u', memory: 'v-9', t0: 0, t1: 2, kind: 'voz', date: { y: null }, who: ['Tío Lucho'] }
  ];
  expect(V.order(list).map(d => d.id)).toEqual(['c', 'a', 'b', 'u']);
  expect(V.voices(list, { 't:I1': { name: 'Ana Prueba' } })).toEqual([
    { key: 't:I1', name: 'Ana Prueba', linked: true, n: 3, from: 1994, to: 2001, ids: ['c', 'a', 'b'] },
    { key: 'tio lucho', name: 'Tío Lucho', linked: false, n: 2, from: 1994, to: 1994, ids: ['c', 'u'] },
    { key: 't:I2', name: 'Pedro', linked: true, n: 1, from: 2001, to: 2001, ids: ['b'] }
  ]);
  expect(V.ofPerson(list, 't:I2').map(d => d.id)).toEqual(['b']);
  expect(V.ofPerson(list, 'nadie')).toEqual([]);
  expect(list.filter(V.inDichos).map(d => d.id)).toEqual(['a', 'c']);
  expect(V.seconds({ t0: 1, t1: 4.4 })).toBe(3);
  expect(V.seconds({ t0: 1, t1: 1.2 })).toBe(1);
  expect(V.length(25)).toBe('25 s');
  expect(V.length(65)).toBe('1:05');
  expect(V.voices([], {})).toEqual([]);
});

test.describe('the server', () => {
  test.describe.configure({ mode: 'serial' });
  /** @type {any} */ let jwks;
  /** @type {any} */ let S;
  const AUDIO = Buffer.from(Array.from({ length: 4000 }, (_, i) => (i * 13 + 5) % 251));
  test.beforeAll(async () => {
    jwks = await FA.jwksServer([key]);
    const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'family-voces-'));
    const put = (rel, data) => { const f = path.join(dataDir, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, Buffer.isBuffer(data) || typeof data === 'string' ? data : JSON.stringify(data, null, 1)); };
    const d = zlib.gzipSync(Buffer.from(JSON.stringify(TREE))).toString('base64');
    put('_household/family_tree_1.json', JSON.stringify({ i: 1, ts: 7, d }));
    put('_household/family_tree.json', JSON.stringify({ v: 2, ts: 7, parts: 1, enc: 'gzip64', len: d.length, people: 2 }));
    put('_recuerdos/videos/cinta-01.json', TAPE);
    put('_recuerdos/dichos.json', FILE);
    put('_recuerdos/voces/saludo-ana.m4a', AUDIO);
    put('_recuerdos/voces/huerfano.m4a', AUDIO);        // of no dicho: served, but no entry points at it
    put('_recuerdos/voces/brindis-1.mp3', AUDIO);        // another extension: not the dicho's audio
    put('_recuerdos/clips/cinta-01-01.mp4', 'clip');
    put('_people.json', JSON.stringify({ secret: 1 }));
    const verifier = access.createVerifier({ team: FA.TEAM, aud: FA.AUD, certsUrl: jwks.url });
    const server = http.createServer(FS.createHandler({ dataDir, rootDir: REPO, verifier, admins: [ADMIN], log: () => {}, now: () => new Date('2026-12-07T20:00:00Z'), activity: { flushMs: -1 } }));
    await new Promise(r => server.listen(0, '127.0.0.1', () => r(null)));
    const base = 'http://127.0.0.1:' + /** @type {any} */ (server.address()).port;
    const req = (method, url, o = {}) => {
      const h = Object.assign({}, o.headers || {});
      if (o.as) h['cf-access-jwt-assertion'] = FA.sign(key, { email: o.as });
      if (o.body !== undefined) h['content-type'] = 'application/json';
      return fetch(base + url, { method, headers: h, body: o.body === undefined ? undefined : JSON.stringify(o.body) });
    };
    S = { req, put, dataDir, close: async () => { await new Promise(r => server.close(r)); fs.rmSync(dataDir, { recursive: true, force: true }); } };
    await req('GET', '/api/me', { as: ADMIN });
    expect((await req('POST', '/api/family/members', { as: ADMIN, body: { treeId: 'I1', email: ANA } })).status).toBe(200);
    await req('GET', '/api/me', { as: ANA });
  });
  test.afterAll(async () => { await S.close(); await new Promise(r => jwks.server.close(r)); });

  test('while the app is off the audio is not there; without a token, refused', async () => {
    expect((await S.req('GET', R + '/voz/saludo-ana.m4a', { as: ANA })).status).toBe(404);
    expect((await S.req('PUT', '/api/family/config', { as: ADMIN, body: { apps: { recuerdos: true } } })).status).toBe(200);
    expect((await S.req('GET', R + '/voz/saludo-ana.m4a')).status).toBe(403);
    const forged = await S.req('GET', R + '/voz/saludo-ana.m4a', { headers: { 'cf-access-jwt-assertion': FA.sign(FA.makeKey('other'), { email: ANA }) } });
    expect(forged.status).toBe(403);
  });

  test('the list: a voz entry like any dicho, and audio only where its file is', async () => {
    const r = await (await S.req('GET', R, { as: ANA })).json();
    // the timeline's order: 2001, 1994, then the undated moment
    expect(r.dichos.map(d => [d.id, d.kind, d.audio || null])).toEqual([
      ['saludo-ana', 'voz', R + '/voz/saludo-ana.m4a'],
      ['brindis-1', 'brindis', null],
      ['cuento-1', 'voz', null]
    ]);
    expect(r.dichos.find(d => d.id === 'saludo-ana')).toMatchObject({
      memory: 'v-cinta-01-02', t0: 3, t1: 12, clip: R + '/clip/cinta-01-02.mp4',
      who: [{ key: 't:I1', name: 'Ana Prueba', unsure: false }, { key: 't:I2', name: 'Pedro Ejemplo', unsure: true }]
    });
    // the file comes later: on the next request, no restart
    S.put('_recuerdos/voces/brindis-1.m4a', Buffer.from('aac'));
    const r2 = await (await S.req('GET', R, { as: ANA })).json();
    expect(r2.dichos.find(d => d.id === 'brindis-1').audio).toBe(R + '/voz/brindis-1.m4a');
  });

  test('the audio: whole, byte ranges (206, 416), HEAD, a fresh copy; audio/mp4', async () => {
    const u = R + '/voz/saludo-ana.m4a';
    let r = await S.req('GET', u, { as: ANA });
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toBe('audio/mp4');
    expect(r.headers.get('accept-ranges')).toBe('bytes');
    expect(r.headers.get('x-content-type-options')).toBe('nosniff');
    expect(r.headers.get('cache-control')).toBe('private, max-age=86400');
    expect(Buffer.from(await r.arrayBuffer()).equals(AUDIO)).toBe(true);
    const etag = r.headers.get('etag');
    r = await S.req('GET', u, { as: ANA, headers: { range: 'bytes=100-199' } });
    expect(r.status).toBe(206);
    expect(r.headers.get('content-range')).toBe('bytes 100-199/4000');
    expect(Buffer.from(await r.arrayBuffer()).equals(AUDIO.subarray(100, 200))).toBe(true);
    r = await S.req('GET', u, { as: ANA, headers: { range: 'bytes=-10' } });
    expect(r.status).toBe(206);
    expect(Buffer.from(await r.arrayBuffer()).equals(AUDIO.subarray(3990))).toBe(true);
    r = await S.req('GET', u, { as: ANA, headers: { range: 'bytes=5000-' } });
    expect(r.status).toBe(416);
    expect(r.headers.get('content-range')).toBe('bytes */4000');
    r = await S.req('HEAD', u, { as: ANA });
    expect(r.status).toBe(200);
    expect(r.headers.get('content-length')).toBe('4000');
    expect((await S.req('GET', u, { as: ANA, headers: { 'if-none-match': String(etag) } })).status).toBe(304);
    expect((await S.req('POST', u, { as: ADMIN, body: {} })).status).toBe(405);
  });

  test('only names of the pattern, only from its folder: anything else a 404', async () => {
    for (const u of [
      R + '/voz/no-esta.m4a', R + '/voz/brindis-1.mp3', R + '/voz/SALUDO-ANA.m4a', R + '/voz/saludo-ana.M4A', R + '/voz/saludo_ana.m4a',
      R + '/voz/' + 'a'.repeat(41) + '.m4a', R + '/voz/.m4a', R + '/voz/saludo-ana.m4a.part', R + '/voz/saludo-ana.mp4',
      R + '/voz/..%2F..%2F_people.json', R + '/voz/..%2F_people.json.m4a', R + '/voz/%2e%2e%2fclips%2fcinta-01-01.mp4', R + '/voz/../clips/cinta-01-01.mp4',
      R + '/voz/%00.m4a', R + '/voz/saludo-ana.m4a/x', R + '/voz', R + '/voces/saludo-ana.m4a', R + '/clip/saludo-ana.m4a'
    ]) {
      const r = await S.req('GET', u, { as: ANA });
      expect(r.status, u).toBe(404);
      expect(r.headers.get('content-type') || '', u).not.toMatch(/audio/);
    }
  });
});

test.describe('tools/build-recuerdos-voces.js', () => {
  /** @type {string} */ let dir;
  let ffmpeg = false;
  test.beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'voces-tool-'));
    const put = (rel, data) => { const f = path.join(dir, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, Buffer.isBuffer(data) || typeof data === 'string' ? data : JSON.stringify(data, null, 1)); };
    put('_recuerdos/videos/cinta-01.json', TAPE);
    put('_recuerdos/dichos.json', FILE);
    put('_recuerdos/voces/brindis-1.m4a', 'ya estaba');
    fs.mkdirSync(path.join(dir, '_recuerdos/clips'), { recursive: true });
    try {
      // a tiny clip: 20 s of a tone over a grey picture
      execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'sine=frequency=330:sample_rate=22050', '-f', 'lavfi', '-i', 'color=c=gray:s=64x48:r=5',
        '-t', '20', '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', path.join(dir, '_recuerdos/clips/cinta-01-02.mp4')],
      { stdio: 'ignore', timeout: 30000 });
      ffmpeg = true;
    } catch { ffmpeg = false; put('_recuerdos/clips/cinta-01-02.mp4', 'no es video'); }
  });
  test.afterEach(() => { fs.rmSync(dir, { recursive: true, force: true }); });
  const run = (...args) => spawnSync(process.execPath, [TOOL, ...args], { encoding: 'utf8', timeout: 60000 });
  const files = () => fs.readdirSync(path.join(dir, '_recuerdos/voces')).sort();

  test('--dry-run lists what it would cut and why it skips; it writes nothing', () => {
    const r = run(dir, '--dry-run');
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('skip  cuento-1: clips/no-esta.mp4 is not there');
    expect(r.stdout).toContain('1 already there, 1 to cut (dry run: nothing is written)');
    expect(r.stdout).toContain('would cut  saludo-ana  3-12 s of cinta-01-02.mp4 -> voces/saludo-ana.m4a');
    expect(r.stdout).not.toContain('brindis-1');
    expect(files()).toEqual(['brindis-1.m4a']);
    expect(fs.readFileSync(path.join(dir, '_recuerdos/voces/brindis-1.m4a'), 'utf8')).toBe('ya estaba');
  });

  test('no data folder, or a bad argument: says how and stops', () => {
    expect(run().status).toBe(2);
    expect(run('--dry-run').status).toBe(2);
    const r = run(path.join(dir, 'nada'), '--dry-run');
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('no readable _recuerdos/dichos.json');
  });

  test('with ffmpeg: cuts the missing file (mono AAC, about the stretch\'s length), keeps the one there; again: nothing to do', () => {
    test.skip(!ffmpeg, 'ffmpeg is not installed');
    const r = run(dir);
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout).toContain('cut  saludo-ana -> voces/saludo-ana.m4a');
    expect(files()).toEqual(['brindis-1.m4a', 'saludo-ana.m4a']);
    expect(fs.readFileSync(path.join(dir, '_recuerdos/voces/brindis-1.m4a'), 'utf8')).toBe('ya estaba');
    const probe = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_name,channels:format=duration', '-of', 'json', path.join(dir, '_recuerdos/voces/saludo-ana.m4a')], { encoding: 'utf8' });
    if (probe.status === 0) {
      const p = JSON.parse(probe.stdout);
      expect(p.streams).toEqual([{ codec_name: 'aac', channels: 1 }]);
      expect(Math.abs(Number(p.format.duration) - 9)).toBeLessThan(0.5);
    }
    const again = run(dir);
    expect(again.stdout).toContain('2 already there, 0 to cut');
  });
});
