// @ts-check
// Recuerdos: "Lo que recuerda la familia", the family's own notes under a
// memory. normalizeNotas (a file checked on read: a bad note left out, never a
// crash), then the server through vps/family-site.js on a bare http server
// (127.0.0.1, a random port) over a temporary folder: anyone signed in adds a
// note (the author is who is signed in, never the body), its author changes
// it, its author or an admin deletes it, an admin hides it (then for admins
// only), a time in the clip on a video only, a daily limit, the same-origin
// check, a copy of the file kept before each write, the list's counts and
// latest (with a set-apart moment's aparte), and Actividad's "nota". Tapes,
// people and words are invented.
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

const REPO = path.join(__dirname, '..', '..');
const ADMIN = 'organiza@example.com';
const ANA = 'ana.prueba@example.com';
const LUIS = 'luis.ejemplo@example.com';
const key = FA.makeKey('notas');
const R = '/api/family/recuerdos';
const MEM = 'v-cinta-01-01';
const NOW = new Date('2026-12-07T20:00:00Z');

const TREE = { v: 1, imp: null, cfg: { map: {} }, P: { I1: { g: 'Ana', s: 'Prueba', e: [] }, I2: { g: 'Luis', s: 'Ejemplo', e: [] } }, F: {} };
const TAPE = {
  v: 1, id: 'cinta-01', title: 'Cinta 1', duration: 2000,
  segments: [
    { id: 'cinta-01-01', start: 0, end: 300, date: { y: 1994, m: 12, d: 20 }, place: 'Ñipas', summary: 'La cena de fin de año.', people: [{ name: 'Ana', tree: 'I1' }], clip: 'cinta-01-01.mp4' },
    { id: 'cinta-01-02', start: 300, end: 600, date: { y: 1991, m: 3, d: 2 }, place: 'Puerto Ejemplo', summary: 'Los papás en el puerto.', people: [], clip: 'cinta-01-02.mp4', aparte: 'viajes-papas' }
  ]
};
const P1 = 'p0123456789ab', P2 = 'pabcdefabcdef';
const note = (o) => Object.assign({ id: 'aaaaaaaaaaaa', text: 'Ese perro se llamaba Canela.', author: { id: P1, name: 'Ana' }, createdAt: '2026-12-01T10:00:00.000Z' }, o);

test('normalizeNotas: a good file as it is, oldest first; a bad note left out with a reason; never a crash', () => {
  const r = RC.normalizeNotas({ v: 1, notas: [
    note({ id: 'bbbbbbbbbbbb', createdAt: '2026-12-03T10:00:00Z', text: 'Ese día llovió.\n\nToda la tarde.', t: 83.46, updatedAt: '2026-12-04T10:00:00Z' }),
    note({ hidden: true, hiddenBy: P2, hiddenAt: '2026-12-02T00:00:00Z' })
  ] }, MEM);
  expect(r.problems).toEqual([]);
  expect(r.notas).toEqual([
    { id: 'aaaaaaaaaaaa', memory: MEM, text: 'Ese perro se llamaba Canela.', author: { id: P1, name: 'Ana' }, createdAt: '2026-12-01T10:00:00.000Z', updatedAt: null, hidden: true, hiddenBy: P2, hiddenAt: '2026-12-02T00:00:00.000Z' },
    { id: 'bbbbbbbbbbbb', memory: MEM, text: 'Ese día llovió.\n\nToda la tarde.', author: { id: P1, name: 'Ana' }, createdAt: '2026-12-03T10:00:00.000Z', updatedAt: '2026-12-04T10:00:00.000Z', t: 83.5 }
  ]);
  const bad = RC.normalizeNotas({ notas: [
    'x', note({ id: 'NOPE' }), note({ id: 'cccccccccccc', memory: 'v-otro' }), note({ id: 'dddddddddddd', author: { id: 'alguien' } }),
    note({ id: 'eeeeeeeeeeee', createdAt: 'ayer' }), note({ id: 'ffffffffffff', text: '   ' }), note(), note(),
    note({ id: '111111111111', text: 'x'.repeat(1200), t: -4, hidden: 'si' }), note({ id: '222222222222', text: '<b>hola</b>\u0000' })
  ] }, MEM);
  expect(bad.notas.map(n => n.id)).toEqual(['aaaaaaaaaaaa', '111111111111', '222222222222']);
  expect(bad.notas[1].text.length).toBe(1000);
  expect(bad.notas[1].t).toBeUndefined();
  expect(bad.notas[1].hidden).toBeUndefined();
  // plain text kept as typed: the page escapes it when it shows it
  expect(bad.notas[2].text).toBe('<b>hola</b>');
  expect(bad.problems).toEqual([
    'nota 1: not an object; left out', 'nota 2 (NOPE): a bad id; left out', 'nota 3 (cccccccccccc): of another memory; left out',
    'nota 4 (dddddddddddd): no author; left out', 'nota 5 (eeeeeeeeeeee): no date; left out', 'nota 6 (ffffffffffff): no text; left out',
    'nota 8 (aaaaaaaaaaaa): its id is used already; left out',
    'nota 9 (111111111111): its text is cut at 1000 characters', 'nota 9 (111111111111): t is not a time in the clip; ignored', 'nota 9 (111111111111): hidden is not true or false; ignored'
  ]);
  for (const junk of [null, 7, [], {}, { notas: 'x' }]) expect(RC.normalizeNotas(junk, MEM).notas).toEqual([]);
  expect(RC.normalizeNotas({ notas: [note()] }, '../x').notas).toEqual([]);
  // at most 200 a memory
  const many = Array.from({ length: 203 }, (_, i) => note({ id: i.toString(16).padStart(12, '0') }));
  const m = RC.normalizeNotas({ notas: many }, MEM);
  expect(m.notas.length).toBe(200);
  expect(m.problems).toEqual(['more than 200 notes; the rest left out']);
});

test.describe('the server', () => {
  test.describe.configure({ mode: 'serial' });
  /** @type {any} */ let jwks;
  /** @type {any} */ let S;
  const logs = /** @type {string[]} */ ([]);
  const ids = /** @type {Record<string, string>} */ ({});
  test.beforeAll(async () => {
    jwks = await FA.jwksServer([key]);
    const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'family-notas-'));
    const put = (rel, data) => { const f = path.join(dataDir, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, Buffer.isBuffer(data) || typeof data === 'string' ? data : JSON.stringify(data, null, 1)); };
    const d = zlib.gzipSync(Buffer.from(JSON.stringify(TREE))).toString('base64');
    put('_household/family_tree_1.json', JSON.stringify({ i: 1, ts: 7, d }));
    put('_household/family_tree.json', JSON.stringify({ v: 2, ts: 7, parts: 1, enc: 'gzip64', len: d.length, people: 2 }));
    put('_recuerdos/videos/cinta-01.json', TAPE);
    const clock = { now: NOW };
    const verifier = access.createVerifier({ team: FA.TEAM, aud: FA.AUD, certsUrl: jwks.url });
    const server = http.createServer(FS.createHandler({ openDoor: true, dataDir, rootDir: REPO, verifier, admins: [ADMIN], log: (m) => logs.push(m), now: () => clock.now, activity: { flushMs: -1 } }));
    await new Promise(r => server.listen(0, '127.0.0.1', () => r(null)));
    const base = 'http://127.0.0.1:' + /** @type {any} */ (server.address()).port;
    async function json(method, url, as, body, headers = {}) {
      const h = Object.assign({ 'cf-access-jwt-assertion': FA.sign(key, { email: as }) }, headers);
      if (body !== undefined) h['content-type'] = 'application/json';
      const r = await fetch(base + url, { method, headers: h, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) });
      return { status: r.status, body: await r.json().catch(() => null) };
    }
    S = { dataDir, base, clock, json, put, close: async () => { await new Promise(r => server.close(r)); fs.rmSync(dataDir, { recursive: true, force: true }); } };
    await json('GET', '/api/me', ADMIN);
    await json('PUT', '/api/family/config', ADMIN, { apps: { recuerdos: true } });
    ids.ana = (await json('POST', '/api/family/members', ADMIN, { treeId: 'I1', email: ANA, nick: 'Tía Ana' })).body.id;
    ids.luis = (await json('POST', '/api/family/members', ADMIN, { treeId: 'I2', email: LUIS })).body.id;
    await json('GET', '/api/me', ANA);
    await json('GET', '/api/me', LUIS);
    ids.admin = (await json('GET', '/api/me', ADMIN)).body.id;
  });
  test.afterAll(async () => { if (S) await S.close(); await new Promise(r => jwks.server.close(r)); });

  const file = () => JSON.parse(fs.readFileSync(path.join(S.dataDir, '_recuerdos', 'notas', MEM + '.json'), 'utf8'));
  const history = () => { try { return fs.readdirSync(path.join(S.dataDir, '_recuerdos', 'history', '_notas', MEM)).length; } catch { return 0; } };

  test('no notes yet: an empty list, no counts; a memory that is not there is a 404', async () => {
    expect((await S.json('GET', R + '/notas/' + MEM, ANA))).toEqual({ status: 200, body: { notas: [] } });
    expect((await S.json('GET', R, ANA)).body.notas).toEqual({ counts: {}, latest: [] });
    for (const u of ['/notas/v-no-esta', '/notas/..%2Fx', '/notas/V-MAYUS']) expect((await S.json('GET', R + u, ANA)).status, u).toBe(404);
    expect((await S.json('POST', R + '/notas/v-no-esta', ANA, { text: 'Hola' })).status).toBe(404);
  });

  test('adding: the author is who is signed in (never the body), the text as typed, a time on a video', async () => {
    const r = await S.json('POST', R + '/notas/' + MEM, ANA, { text: '  Ese perro se llamaba Canela.\r\nEra de la vecina.  ', t: 83.46, author: { id: ids.luis, name: 'Otro' }, by: ids.luis, hidden: true });
    expect(r.status).toBe(200);
    ids.n1 = r.body.id;
    expect(r.body.count).toBe(1);
    expect(r.body.notas).toEqual([{ id: ids.n1, text: 'Ese perro se llamaba Canela.\nEra de la vecina.', at: NOW.toISOString(), edited: null, by: 'Tía Ana', mine: true, t: 83.5 }]);
    const f = file();
    expect(f).toMatchObject({ v: 1, memory: MEM });
    expect(f.notas[0]).toEqual({ id: ids.n1, memory: MEM, text: 'Ese perro se llamaba Canela.\nEra de la vecina.', author: { id: ids.ana, name: 'Tía Ana' }, createdAt: NOW.toISOString(), updatedAt: null, t: 83.5 });
    expect(history()).toBe(0);   // a new file: nothing to keep yet
    // another person reads it: not theirs
    const seen = (await S.json('GET', R + '/notas/' + MEM, LUIS)).body.notas;
    expect(seen).toEqual([expect.objectContaining({ id: ids.n1, by: 'Tía Ana', mine: false })]);
    expect(JSON.stringify(seen)).not.toContain(ids.ana);   // the author's id stays on the server
    // checked: text, its length, the time
    for (const [body, err] of [[{}, 'a note is at most 1000 characters'], [{ text: '   ' }, 'write the note'], [{ text: 'x'.repeat(1001) }, 'a note is at most 1000 characters'],
      [{ text: 'Hola', t: -1 }, 'the time is not inside the clip'], [{ text: 'Hola', t: 400 }, 'the time is not inside the clip'], [{ text: 'Hola', t: '12' }, 'the time is not inside the clip'], ['[1]', 'send { text, t? }']]) {
      expect(await S.json('POST', R + '/notas/' + MEM, LUIS, body), JSON.stringify(body)).toEqual({ status: 400, body: { error: err } });
    }
    // a second, by Luis, with no time
    S.clock.now = new Date(NOW.getTime() + 60000);
    const r2 = await S.json('POST', R + '/notas/' + MEM, LUIS, { text: 'Ese día llovió toda la tarde.' });
    ids.n2 = r2.body.id;
    expect(r2.body.notas.map(n => [n.id, n.by, n.mine, n.t])).toEqual([[ids.n1, 'Tía Ana', false, 83.5], [ids.n2, 'Luis Ejemplo', true, undefined]]);
    expect(history()).toBe(1);   // the file before, kept
    expect(logs).toContain('[family] recuerdos: a note on ' + MEM + ' added by ' + ids.ana);
  });

  test('changing: only its author; deleting: its author or an admin; a copy kept before each write', async () => {
    const u1 = R + '/notas/' + MEM + '/' + ids.n1;
    // someone else: not theirs to change or delete
    expect(await S.json('PUT', u1, LUIS, { text: 'Cambiado' })).toEqual({ status: 403, body: { error: 'only its author changes a note', code: 'author' } });
    expect(await S.json('DELETE', u1, LUIS)).toEqual({ status: 403, body: { error: 'only its author or an admin deletes a note', code: 'author' } });
    // an admin does not change someone's words either
    expect((await S.json('PUT', u1, ADMIN, { text: 'Cambiado' })).status).toBe(403);
    // the author: the text, and the time taken away
    const h0 = history();
    const r = await S.json('PUT', u1, ANA, { text: 'Ese perro se llamaba Canela, y era de la vecina.', t: null });
    expect(r.status).toBe(200);
    const n = r.body.notas.find(x => x.id === ids.n1);
    expect(n).toMatchObject({ text: 'Ese perro se llamaba Canela, y era de la vecina.', edited: S.clock.now.toISOString(), mine: true });
    expect(n.t).toBeUndefined();
    expect(history()).toBe(h0 + 1);
    expect(file().notas[0].author).toEqual({ id: ids.ana, name: 'Tía Ana' });
    // a note that is not there, a bad id, a method that is not one
    expect((await S.json('PUT', R + '/notas/' + MEM + '/000000000000', ANA, { text: 'x' })).status).toBe(404);
    expect((await S.json('PUT', R + '/notas/' + MEM + '/nope', ANA, { text: 'x' })).status).toBe(404);
    expect((await S.json('PATCH', u1, ANA, { text: 'x' })).status).toBe(405);
    expect((await S.json('PUT', u1, ANA, {})).status).toBe(400);
    // the author deletes their own (a copy of the file before is kept)
    const tmp = (await S.json('POST', R + '/notas/' + MEM, LUIS, { text: 'Me equivoqué de video.' })).body.id;
    const h1 = history();
    const d = await S.json('DELETE', R + '/notas/' + MEM + '/' + tmp, LUIS);
    expect(d.status).toBe(200);
    expect(d.body.notas.map(x => x.id)).toEqual([ids.n1, ids.n2]);
    expect(history()).toBe(h1 + 1);
    const hdir = path.join(S.dataDir, '_recuerdos', 'history', '_notas', MEM);
    const last = fs.readdirSync(hdir).sort().pop();
    expect(fs.readFileSync(path.join(hdir, /** @type {string} */ (last)), 'utf8')).toContain('Me equivoqué de video.');
    // an admin deletes anyone's
    const tmp2 = (await S.json('POST', R + '/notas/' + MEM, LUIS, { text: 'Otra cosa.' })).body.id;
    expect((await S.json('DELETE', R + '/notas/' + MEM + '/' + tmp2, ADMIN)).status).toBe(200);
    expect(file().notas.map(x => x.id)).toEqual([ids.n1, ids.n2]);
  });

  test('hiding: an admin only, one tap; then only admins see it, nobody else can touch it', async () => {
    const u2 = R + '/notas/' + MEM + '/' + ids.n2;
    expect(await S.json('PUT', u2, ANA, { hidden: true })).toEqual({ status: 403, body: { error: 'only an admin hides a note', code: 'admin' } });
    expect((await S.json('PUT', u2, ADMIN, { hidden: 'si' })).status).toBe(400);
    const r = await S.json('PUT', u2, ADMIN, { hidden: true });
    expect(r.status).toBe(200);
    expect(r.body.count).toBe(1);
    expect(r.body.notas.find(x => x.id === ids.n2)).toMatchObject({ hidden: true, mine: false });
    expect(file().notas[1]).toMatchObject({ hidden: true, hiddenBy: ids.admin, hiddenAt: S.clock.now.toISOString() });
    // the family (its author too) no longer sees it, and cannot change or delete it
    for (const as of [ANA, LUIS]) expect((await S.json('GET', R + '/notas/' + MEM, as)).body.notas.map(x => x.id), as).toEqual([ids.n1]);
    expect((await S.json('PUT', u2, LUIS, { text: 'Otra vez' })).status).toBe(404);
    expect((await S.json('DELETE', u2, LUIS)).status).toBe(404);
    // counted for nobody, not among the latest
    const list = (await S.json('GET', R, ADMIN)).body.notas;
    expect(list.counts).toEqual({ [MEM]: 1 });
    expect(list.latest.map(x => x.id)).toEqual([ids.n1]);
    // shown again
    expect((await S.json('PUT', u2, ADMIN, { hidden: false })).body.count).toBe(2);
    expect(file().notas[1].hidden).toBeUndefined();
    expect((await S.json('GET', R + '/notas/' + MEM, LUIS)).body.notas.map(x => x.id)).toEqual([ids.n1, ids.n2]);
  });

  test('writes only from the site\'s own pages; a token needed', async () => {
    const r = await S.json('POST', R + '/notas/' + MEM, ANA, { text: 'Desde otro sitio' }, { origin: 'https://otro.example' });
    expect(r.status).toBe(403);
    expect(file().notas.some(x => x.text === 'Desde otro sitio')).toBe(false);
    const anon = await fetch(S.base + R + '/notas/' + MEM, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: 'Sin entrar' }) });
    expect(anon.status).toBe(403);
    expect((await fetch(S.base + R + '/notas/' + MEM)).status).toBe(403);
    expect(file().notas.some(x => x.text === 'Sin entrar')).toBe(false);
  });

  test('the list: counts, and the latest newest first with a set-apart moment\'s aparte', async () => {
    S.clock.now = new Date(NOW.getTime() + 3600000);
    const apart = 'v-cinta-01-02';
    const r = await S.json('POST', R + '/notas/' + apart, LUIS, { text: 'En ese puerto compraron el mantel azul, que todavía está en la casa de campo, guardado en el ropero grande del pasillo junto a las sábanas de invierno y las cortinas viejas de la abuela.' });
    expect(r.status).toBe(200);
    const list = (await S.json('GET', R, ANA)).body;
    expect(list.notas.counts).toEqual({ [MEM]: 2, [apart]: 1 });
    expect(list.notas.latest.map(x => [x.memory, x.by, x.aparte])).toEqual([[apart, 'Luis Ejemplo', 'viajes-papas'], [MEM, 'Luis Ejemplo', undefined], [MEM, 'Tía Ana', undefined]]);
    // the start of a long one, on one line
    expect(list.notas.latest[0].text.length).toBe(160);
    expect(list.notas.latest[0].text.endsWith('…')).toBe(true);
    // a link to the set-apart moment still shows its notes (as the moment itself)
    expect((await S.json('GET', R + '/notas/' + apart, ANA)).body.notas.length).toBe(1);
    // a memory that is gone: its notes are not counted (the file stays)
    S.put('_recuerdos/notas/v-se-fue.json', { v: 1, notas: [note({ memory: 'v-se-fue' })] });
    expect((await S.json('GET', R, ANA)).body.notas.counts['v-se-fue']).toBeUndefined();
    // a broken file: logged, nothing read, nothing breaks
    S.put('_recuerdos/notas/v-cinta-01-02.json', '{ "notas": [');
    const after = await S.json('GET', R, ANA);
    expect(after.status).toBe(200);
    expect(after.body.notas.counts).toEqual({ [MEM]: 2 });
    expect(logs).toContain('[family] recuerdos: notas/v-cinta-01-02.json: not readable JSON');
  });

  test('a daily limit a person, like suggestions (a rolling 24 hours)', async () => {
    S.clock.now = new Date(NOW.getTime() + 2 * 3600000);
    // Luis wrote 4 already today (one kept, two deleted, one on the other moment: deleting does not give one back)
    let n = 4;
    while (n < 30) { expect((await S.json('POST', R + '/notas/' + MEM, LUIS, { text: 'Nota ' + n })).status).toBe(200); n++; }
    expect(await S.json('POST', R + '/notas/' + MEM, LUIS, { text: 'Una más' })).toEqual({ status: 429, body: { error: 'at most 30 notes in a day', code: 'limit' } });
    // someone else still can
    expect((await S.json('POST', R + '/notas/' + MEM, ANA, { text: 'Yo sí' })).status).toBe(200);
    // a day later, again
    S.clock.now = new Date(NOW.getTime() + 26 * 3600000);
    expect((await S.json('POST', R + '/notas/' + MEM, LUIS, { text: 'Al otro día' })).status).toBe(200);
  });

  test('Actividad: a note written is a "nota" on its memory, titled; the page cannot send one itself', async () => {
    const d = (await S.json('GET', '/api/family/activity?range=7', ADMIN)).body;
    expect(d.items.nota[0]).toMatchObject({ app: 'recuerdos', kind: 'nota', id: MEM, title: 'La cena de fin de año' });
    expect((await S.json('POST', '/api/family/seen', ANA, { a: 'recuerdos', k: 'nota', i: MEM })).status).toBe(400);
  });
});
