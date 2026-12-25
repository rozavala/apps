// @ts-check
// Recuerdos: "Dichos y brindis", short spoken moments (a toast, a speech, a
// saying, a poem, a song): a stretch [t0, t1] of a tape moment's clip with its
// words written out by an admin, in DATA_DIR/_recuerdos/dichos.json.
// The check of the file (normalizeDichos: a bad entry left out, never a
// crash; limits; line breaks kept), the engine's filters, and the server
// through vps/family-site.js on a bare http server (127.0.0.1, a random port)
// over a temporary folder: the list (each dicho with its moment's date, place,
// clip and aparte; one of a moment not there hidden; a hand edit read without
// a restart), the admins' add / change / delete (a 404 for anyone else; a
// history copy first; a log line) and the speech search still never sending
// what is said. Tapes, people, toasts and words are invented.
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

const REPO = path.join(__dirname, '..', '..');
const ADMIN = 'organiza@example.com';
const ANA = 'ana.prueba@example.com';
const key = FA.makeKey('dichos');
const R = '/api/family/recuerdos';

const TREE = { v: 1, imp: null, cfg: { map: {} }, P: { I1: { g: 'Ana', s: 'Prueba', e: [] }, I2: { g: 'Pedro', s: 'Ejemplo', e: [] } }, F: {} };
const TAPE = {
  v: 1, id: 'cinta-01', title: 'Cinta 1', duration: 2000,
  segments: [
    { id: 'cinta-01-01', start: 0, end: 300, date: { y: 1994, m: 12, d: 20, label: '20 de diciembre de 1994' }, place: 'Ñipas', summary: 'La cena de fin de año en el campo.', people: [{ name: 'Ana', tree: 'I1' }, 'Tío Lucho'], clip: 'cinta-01-01.mp4' },
    { id: 'cinta-01-02', start: 300, end: 600, date: { y: 1991, m: 12, d: 7 }, place: 'Lisboa', summary: 'Los papás pasean por el puerto.', people: [{ name: 'Pedro', tree: 'I2' }], aparte: 'viajes-papas', clip: 'cinta-01-02.mp4' }
  ]
};
const TRANSCRIPT = '0:01:10 Salud por todos los que están aquí.\n';
const TEXT = 'Salud por los que están\ny por los que vendrán.\n\n¡Salud!';
const FILE = {
  v: 1,
  dichos: [
    { id: 'brindis-1', seg: 'cinta-01-01', t0: 65, t1: 92.5, kind: 'brindis', title: 'El brindis de fin de año', text: TEXT, who: [{ name: 'Ana', tree: 'I1' }, 'Tío Lucho'], note: 'Antes de las doce.', addedAt: '2026-12-01T10:00:00.000Z' },
    { id: 'dicho-2', seg: 'cinta-01-01', t0: 10, t1: 14, kind: 'dicho', title: 'Más vale tarde', text: 'Más vale llegar tarde que nunca.', who: ['Tío Lucho'] },
    { id: 'viaje-1', seg: 'cinta-01-02', t0: 5, t1: 400, kind: 'discurso', title: 'Discurso en el puerto', text: 'Aquí llegaron los barcos.', who: [{ name: 'Pedro', tree: 'I2' }] },
    { id: 'perdido', seg: 'cinta-09-01', t0: 1, t1: 2, kind: 'poema', title: 'De una cinta que no está', text: 'x' },
    { id: 'tarde', seg: 'cinta-01-01', t0: 301, t1: 310, kind: 'dicho', title: 'Después del final', text: '' }
  ]
};

test('normalizeDichos: a good file as it is; a bad entry left out with its reason; never a throw', () => {
  const r = RC.normalizeDichos(FILE);
  expect(r.problems).toEqual([]);
  expect(r.dichos.map(d => d.id)).toEqual(['brindis-1', 'dicho-2', 'viaje-1', 'perdido', 'tarde']);
  expect(r.dichos[0]).toEqual({
    id: 'brindis-1', seg: 'cinta-01-01', t0: 65, t1: 92.5, kind: 'brindis', title: 'El brindis de fin de año', text: TEXT,
    who: [{ name: 'Ana', unsure: false, tree: 'I1' }, { name: 'Tío Lucho', unsure: false }], note: 'Antes de las doce.', song: null, revisar: false,
    addedBy: null, addedAt: '2026-12-01T10:00:00.000Z', updatedBy: null, updatedAt: ''
  });
  // line breaks kept (\r\n too, three empty lines at most), each line tidied, controls gone
  const t = RC.normalizeDichos({ dichos: [{ id: 'a', seg: 's', t0: 0, t1: 1, kind: 'poema', title: ' Un\tpoema ', text: '  Verso   uno \r\nverso\u0007 dos\n\n\n\n\n\nfin  ' }] });
  expect(t.dichos[0].title).toBe('Un poema');
  expect(t.dichos[0].text).toBe('Verso uno\nverso dos\n\n\nfin');
  // each bad entry, its reason
  const bad = RC.normalizeDichos({ v: 1, dichos: [
    'no', { id: 'Mal Id', seg: 's', t0: 0, t1: 1, kind: 'dicho', title: 'x' },
    { id: 'b', seg: '../x', t0: 0, t1: 1, kind: 'dicho', title: 'x' },
    { id: 'c', seg: 's', t0: -1, t1: 1, kind: 'dicho', title: 'x' },
    { id: 'd', seg: 's', t0: 5, t1: 5, kind: 'dicho', title: 'x' },
    { id: 'e', seg: 's', t0: 0, t1: 1801, kind: 'dicho', title: 'x' },
    { id: 'f', seg: 's', t0: 0, t1: 1, kind: 'chiste', title: 'x' },
    { id: 'g', seg: 's', t0: 0, t1: 1, kind: 'dicho', title: '   ' },
    { id: 'h', seg: 's', t0: '0', t1: 1, kind: 'dicho', title: 'x' },
    { id: 'i', seg: 's', t0: 0, t1: 1, kind: 'dicho', title: 'x', who: 'Ana' },
    { id: 'j', seg: 's', t0: 0, t1: 1, kind: 'dicho', title: 'x', text: 7 },
    { id: 'ok', seg: 's', t0: 0, t1: 1, kind: 'dicho', title: 'x' },
    { id: 'ok', seg: 's', t0: 0, t1: 1, kind: 'dicho', title: 'twice' }
  ] });
  expect(bad.dichos.map(d => d.id)).toEqual(['ok']);
  expect(bad.problems).toEqual([
    'dicho 1: not an object; left out',
    'dicho 2 (Mal Id): a bad id (1-40 of a-z, 0-9, -); left out',
    'dicho 3 (b): a bad seg (a tape moment\'s id); left out',
    'dicho 4 (c): t0 is not seconds in the clip; left out',
    'dicho 5 (d): t1 is not after t0; left out',
    'dicho 6 (e): longer than 30 minutes; left out',
    'dicho 7 (f): kind is brindis, discurso, dicho, poema, cancion, voz; left out',
    'dicho 8 (g): no title; left out',
    'dicho 9 (h): t0 is not seconds in the clip; left out',
    'dicho 10 (i): who is a list; left out',
    'dicho 11 (j): the text is text; left out',
    'dicho 13 (ok): its id is used twice; left out'
  ]);
  // too long on read: cut, and said; a bad link keeps the name; a bad song is dropped
  const long = RC.normalizeDichos({ dichos: [{ id: 'l', seg: 's', t0: 0, t1: 1, kind: 'discurso', title: 'T'.repeat(90), text: 'w '.repeat(1000), note: 'n'.repeat(400), who: [{ name: 'Ana', tree: 'X1' }], song: 'Mala Canción' }] });
  expect(long.dichos[0].title.length).toBe(80);
  expect(long.dichos[0].text.length).toBeLessThanOrEqual(1500);
  expect(long.dichos[0].note.length).toBe(300);
  expect(long.dichos[0].who).toEqual([{ name: 'Ana', unsure: false }]);
  expect(long.dichos[0].song).toBe(null);
  expect(long.problems).toEqual([
    'dicho 1 (l): its title is cut at 80 characters', 'dicho 1 (l): its text is cut at 1500 characters', 'dicho 1 (l): its note is cut at 300 characters',
    'dicho 1 (l): "Ana": a bad tree id (I and digits); kept as a name', 'dicho 1 (l): a bad song id; left out'
  ]);
  // the whole file
  for (const [d, why] of [[null, 'not a JSON object'], [[], 'not a JSON object'], [{ v: 2, dichos: [] }, 'format v2 is not read (v 1 is)'], [{ v: 1 }, 'no dichos list']]) {
    expect(RC.normalizeDichos(d)).toEqual({ dichos: [], problems: [why] });
  }
  // at most 500
  const many = { dichos: Array.from({ length: 503 }, (_, i) => ({ id: 'd-' + i, seg: 's', t0: 0, t1: 1, kind: 'dicho', title: 'x' })) };
  const m = RC.normalizeDichos(many);
  expect(m.dichos.length).toBe(500);
  expect(m.problems).toEqual(['more than 500 dichos; the rest left out']);
});

test('the engine: the kinds, and the filters by kind and person', () => {
  expect(Object.keys(E.DICHO_KINDS)).toEqual(['brindis', 'discurso', 'dicho', 'poema', 'cancion', 'voz']);
  const list = [
    { kind: 'brindis', who: [{ key: 't:I1', name: 'Ana' }, { name: 'Tío Lucho' }] },
    { kind: 'dicho', who: [{ name: 'Tío Lucho' }] },
    { kind: 'discurso', who: [{ key: 't:I2', name: 'Pedro' }] }
  ];
  expect(E.dichoPeople(list)).toEqual([{ key: 'tio lucho', name: 'Tío Lucho', n: 2 }, { key: 't:I1', name: 'Ana', n: 1 }, { key: 't:I2', name: 'Pedro', n: 1 }]);
  expect(list.filter(d => E.dichoMatches(d, { who: 'tio lucho' })).length).toBe(2);
  expect(list.filter(d => E.dichoMatches(d, { who: 't:I1', kind: 'brindis' })).length).toBe(1);
  expect(list.filter(d => E.dichoMatches(d, { kind: 'poema' })).length).toBe(0);
  expect(list.filter(d => E.dichoMatches(d, {})).length).toBe(3);
});

test.describe('the server', () => {
  test.describe.configure({ mode: 'serial' });
  /** @type {any} */ let jwks;
  /** @type {any} */ let S;
  const logs = /** @type {string[]} */ ([]);
  test.beforeAll(async () => {
    jwks = await FA.jwksServer([key]);
    const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'family-dichos-'));
    const put = (rel, data) => { const f = path.join(dataDir, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, typeof data === 'string' ? data : JSON.stringify(data, null, 1)); };
    const d = zlib.gzipSync(Buffer.from(JSON.stringify(TREE))).toString('base64');
    put('_household/family_tree_1.json', JSON.stringify({ i: 1, ts: 7, d }));
    put('_household/family_tree.json', JSON.stringify({ v: 2, ts: 7, parts: 1, enc: 'gzip64', len: d.length, people: 2 }));
    put('_recuerdos/videos/cinta-01.json', TAPE);
    put('_recuerdos/transcripts/cinta-01.txt', TRANSCRIPT);
    put('_recuerdos/dichos.json', FILE);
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
    const file = () => JSON.parse(fs.readFileSync(path.join(dataDir, '_recuerdos/dichos.json'), 'utf8'));
    const hist = () => { try { return fs.readdirSync(path.join(dataDir, '_recuerdos/history/_dichos')); } catch { return []; } };
    S = { json, put, file, hist, dataDir, close: async () => { await new Promise(r => server.close(r)); fs.rmSync(dataDir, { recursive: true, force: true }); } };
    await json('GET', '/api/me', ADMIN);
    await json('PUT', '/api/family/config', ADMIN, { apps: { recuerdos: true } });
    S.ana = (await json('POST', '/api/family/members', ADMIN, { treeId: 'I1', email: ANA })).body.id;
    await json('GET', '/api/me', ANA);
  });
  test.afterAll(async () => { await S.close(); await new Promise(r => jwks.server.close(r)); });

  test('the list gives the dichos to everyone signed in, each with its moment; one of a moment not there is hidden', async () => {
    const r = await S.json('GET', R, ANA);
    expect(r.status).toBe(200);
    // by their moment's place on the timeline (1994 before 1991), then their time
    expect(r.body.dichos.map(d => d.id)).toEqual(['dicho-2', 'brindis-1', 'viaje-1']);
    expect(r.body.dichos[1]).toEqual({
      id: 'brindis-1', memory: 'v-cinta-01-01', t0: 65, t1: 92.5, kind: 'brindis', title: 'El brindis de fin de año', text: TEXT,
      who: [{ key: 't:I1', name: 'Ana Prueba', unsure: false }, { name: 'Tío Lucho', unsure: false }], note: 'Antes de las doce.',
      date: { y: 1994, m: 12, d: 20, approx: false, label: '20 de diciembre de 1994' }, place: 'Ñipas', moment: 'La cena de fin de año en el campo',
      cover: null, clip: R + '/clip/cinta-01-01.mp4'
    });
    // a moment set apart: its dicho too (the page hides it unless the switch is on); its end cut to the clip's (300 s)
    expect(r.body.dichos[2]).toMatchObject({ id: 'viaje-1', aparte: 'viajes-papas', t1: 300, who: [{ key: 't:I2', name: 'Pedro Ejemplo' }] });
    // everyone linked on a dicho has a person's page
    expect(Object.keys(r.body.persons).sort()).toEqual(['t:I1', 't:I2']);
    expect(logs.filter(l => /dichos\.json/.test(l))).toEqual([
      '[family] recuerdos: dichos.json: perdido: moment cinta-09-01 is not there; hidden',
      '[family] recuerdos: dichos.json: tarde: it starts after its moment\'s clip ends; hidden'
    ]);
  });

  test('the speech search still answers ids and times only: neither the transcript nor a dicho\'s words', async () => {
    const r = await S.json('GET', R + '/dicho?q=salud', ANA);
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ results: [{ id: 'v-cinta-01-01', at: [70] }] });
    expect(JSON.stringify(r.body)).not.toMatch(/Salud|vendrán|todos/);
  });

  test('a hand edit of dichos.json shows on the next request (no restart); a broken file shows none', async () => {
    const f = S.file();
    f.dichos[1].title = 'Más vale tarde que nunca';
    S.put('_recuerdos/dichos.json', f);
    let r = await S.json('GET', R, ANA);
    expect(r.body.dichos.find(d => d.id === 'dicho-2').title).toBe('Más vale tarde que nunca');
    S.put('_recuerdos/dichos.json', '{ "v": 1, "dichos": [');
    r = await S.json('GET', R, ANA);
    expect(r.status).toBe(200);
    expect(r.body.dichos).toEqual([]);
    expect(logs).toContain('[family] recuerdos: dichos.json: not readable JSON');
    S.put('_recuerdos/dichos.json', f);
    expect((await S.json('GET', R, ANA)).body.dichos.length).toBe(3);
  });

  test('only an admin adds, changes or deletes one; for anyone else the routes are not there', async () => {
    const body = { seg: 'cinta-01-01', t0: 120, t1: 150, kind: 'poema', title: 'Los versos de Ana', text: 'Primer verso\nsegundo verso', who: [{ name: 'Ana', tree: 'I1' }, 'Una vecina'], note: '', song: null };
    for (const [m, u, b] of [['POST', R + '/dichos', body], ['PUT', R + '/dichos/brindis-1', body], ['DELETE', R + '/dichos/brindis-1', undefined], ['GET', R + '/dichos', undefined]]) {
      const r = await S.json(m, u, ANA, b);
      expect(r.status, m + ' ' + u).toBe(404);
    }
    expect(S.hist()).toEqual([]);
    // checked: refused, never cut
    const bad = [
      [{ seg: 'cinta-09-01' }, 'no such moment'],
      [{ t0: 290, t1: 320 }, 'the stretch is not inside the moment\'s clip (0:00 – 5:00)'],
      [{ t1: 100 }, 't1 is not after t0'],
      [{ kind: 'chiste' }, 'kind is brindis, discurso, dicho, poema, cancion, voz'],
      [{ title: 'x'.repeat(81) }, 'the title is at most 80 characters'],
      [{ title: '' }, 'no title'],
      [{ text: 'y'.repeat(1501) }, 'the words are at most 1500 characters'],
      [{ note: 'n'.repeat(301) }, 'the note is at most 300 characters'],
      [{ who: [{ name: 'Nadie', tree: 'I9' }] }, 'tree person I9 is not there'],
      [{ who: [{ name: 'Ana', tree: 'X' }] }, '"Ana": a bad tree id (I and digits); kept as a name'],
      [{ who: Array.from({ length: 21 }, (_, i) => 'P' + i) }, 'at most 20 people'],
      [{ song: '../x' }, 'a bad song id']
    ];
    for (const [change, error] of bad) {
      const r = await S.json('POST', R + '/dichos', ADMIN, Object.assign({}, body, change));
      expect(r, JSON.stringify(change)).toEqual({ status: 400, body: { error } });
    }
    expect((await S.json('POST', R + '/dichos', ADMIN, 'x')).status).toBe(400);
    expect(S.hist()).toEqual([]);

    // added: the file written whole, the one before kept in history first, a log line
    let r = await S.json('POST', R + '/dichos', ADMIN, body);
    expect(r.status).toBe(200);
    const id = r.body.id;
    expect(id).toMatch(/^d-[a-f0-9]{8}$/);
    expect(S.hist().length).toBe(1);
    let f = S.file();
    expect(f.dichos.length).toBe(6);   // the hidden ones are kept as they were
    expect(f.dichos[5]).toEqual({ id, seg: 'cinta-01-01', t0: 120, t1: 150, kind: 'poema', title: 'Los versos de Ana', text: 'Primer verso\nsegundo verso', who: [{ name: 'Ana', tree: 'I1' }, 'Una vecina'], addedBy: f.dichos[5].addedBy, addedAt: '2026-12-07T20:00:00.000Z' });
    expect(f.dichos[5].addedBy).toMatch(/^p[a-f0-9]{12}$/);
    expect(logs).toContain('[family] recuerdos: dicho ' + id + ' added by ' + f.dichos[5].addedBy);
    let list = (await S.json('GET', R, ANA)).body.dichos;
    expect(list.map(d => d.id)).toEqual(['dicho-2', 'brindis-1', id, 'viaje-1']);

    // changed: who added it and when stay; who changed it and when are kept
    r = await S.json('PUT', R + '/dichos/' + id, ADMIN, Object.assign({}, body, { kind: 'dicho', title: 'Los versos de Ana (bis)', who: ['Una vecina'] }));
    expect(r).toEqual({ status: 200, body: { ok: true, id } });
    f = S.file();
    expect(f.dichos[5]).toMatchObject({ id, kind: 'dicho', title: 'Los versos de Ana (bis)', who: ['Una vecina'], addedAt: '2026-12-07T20:00:00.000Z', updatedAt: '2026-12-07T20:00:00.000Z' });
    expect(S.hist().length).toBe(2);
    expect((await S.json('PUT', R + '/dichos/no-existe', ADMIN, body)).status).toBe(404);
    expect((await S.json('PUT', R + '/dichos/Mal%20Id', ADMIN, body)).status).toBe(404);
    expect((await S.json('PATCH', R + '/dichos/' + id, ADMIN, body)).status).toBe(405);

    // deleted
    r = await S.json('DELETE', R + '/dichos/' + id, ADMIN);
    expect(r).toEqual({ status: 200, body: { ok: true, id } });
    expect(S.file().dichos.map(d => d.id)).toEqual(['brindis-1', 'dicho-2', 'viaje-1', 'perdido', 'tarde']);
    expect(S.hist().length).toBe(3);
    expect(logs).toContain('[family] recuerdos: dicho ' + id + ' deleted by ' + f.dichos[5].addedBy);
    expect((await S.json('DELETE', R + '/dichos/' + id, ADMIN)).status).toBe(404);
  });

  test('with no file yet: none, and the first one makes it (0600)', async () => {
    fs.rmSync(path.join(S.dataDir, '_recuerdos/dichos.json'));
    expect((await S.json('GET', R, ANA)).body.dichos).toEqual([]);
    const r = await S.json('POST', R + '/dichos', ADMIN, { seg: 'cinta-01-02', t0: 1, t1: 2, kind: 'cancion', title: 'Una canción en el puerto' });
    expect(r.status).toBe(200);
    expect(S.file()).toMatchObject({ v: 1, dichos: [{ id: r.body.id, seg: 'cinta-01-02', kind: 'cancion', text: '', who: [] }] });
    expect(fs.statSync(path.join(S.dataDir, '_recuerdos/dichos.json')).mode & 0o777).toBe(0o600);
  });
});
