// @ts-check
// Recuerdos, part 2: the people of the memories linked to real persons (the
// family tree, the roster), person pages' data, the family's suggestions
// ("¿Sabes quién es?"), the admins' review of them and the admins' moment
// editor (vps/family-recuerdos.js through vps/family-site.js). The real
// handler on a bare http server (127.0.0.1, a random port) over a temporary
// data folder, Cloudflare Access played by tests/helpers/fake-access.js.
// Every person, tree id, tape and place is invented; nothing reaches Google
// or Cloudflare.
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
const TREE_MOD = require('../../vps/family-tree.js');

const REPO = path.join(__dirname, '..', '..');
const ADMIN = 'organiza@example.com';
const ANA = 'ana.prueba@example.com';
const LUIS = 'luis.ejemplo@example.com';
const key = FA.makeKey('rec-people');
const R = '/api/family/recuerdos';
const KEY = 'FakeKey-0123456789_abcdef';

// three Fernandos (grandfather, father, son), a grandmother, a cousin; I9 is a tree person with no roster entry
const TREE = {
  v: 1, imp: null, cfg: { map: {} },
  P: {
    I1: { g: 'Fernando José', s: 'Ejemplo Prueba', e: [['BIRT', '3 MAR 1931'], ['DEAT', '2010']] },
    I2: { g: 'Fernando Andrés', s: 'Ejemplo Muestra', e: [['BIRT', '1958']] },
    I3: { g: 'Fernando', s: 'Ejemplo de la Fuente', e: [['BIRT', '1990']] },
    I4: { g: 'Rosa', s: 'Muestra', e: [['BIRT', '1935'], ['DEAT', '2001']] },
    I5: { g: 'Ana', s: 'Prueba', e: [] },
    I9: { g: 'Diego', s: 'Inventado', e: [['BIRT', '1988']] }
  },
  F: {}
};
function treeFiles(dataDir) {
  const dir = path.join(dataDir, '_household');
  fs.mkdirSync(dir, { recursive: true });
  const d = zlib.gzipSync(Buffer.from(JSON.stringify(TREE))).toString('base64');
  fs.writeFileSync(path.join(dir, 'family_tree_1.json'), JSON.stringify({ i: 1, ts: 1000, d }));
  fs.writeFileSync(path.join(dir, 'family_tree.json'), JSON.stringify({ v: 2, ts: 1000, parts: 1, enc: 'gzip64', len: d.length, people: 6 }));
}

/** @type {any} */ let jwks;
test.beforeAll(async () => { jwks = await FA.jwksServer([key]); });
test.afterAll(async () => { await new Promise(r => jwks.server.close(r)); });

async function start() {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'family-rc-people-'));
  treeFiles(dataDir);
  const clock = { now: new Date('2026-12-07T20:00:00Z') };
  const logs = /** @type {string[]} */ ([]);
  const verifier = access.createVerifier({ team: FA.TEAM, aud: FA.AUD, certsUrl: jwks.url });
  const server = http.createServer(FS.createHandler({ openDoor: true, dataDir, rootDir: REPO, verifier, admins: [ADMIN], log: (m) => logs.push(m), now: () => clock.now, activity: { flushMs: -1 } }));
  await new Promise(r => server.listen(0, '127.0.0.1', () => r(null)));
  const base = 'http://127.0.0.1:' + /** @type {any} */ (server.address()).port;
  function req(method, url, o = {}) {
    const headers = Object.assign({}, o.headers || {});
    if (o.as) headers['cf-access-jwt-assertion'] = FA.sign(key, { email: o.as });
    let body = o.body;
    if (body !== undefined) { body = typeof body === 'string' ? body : JSON.stringify(body); headers['content-type'] = headers['content-type'] || 'application/json'; }
    return fetch(base + url, { method, headers, body });
  }
  const json = async (method, url, o) => { const r = await req(method, url, o); return { status: r.status, body: await r.json().catch(() => null) }; };
  const put = (rel, data) => {
    const f = path.join(dataDir, rel);
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, typeof data === 'string' ? data : JSON.stringify(data, null, 2));
  };
  const read = (rel) => JSON.parse(fs.readFileSync(path.join(dataDir, rel), 'utf8'));
  const ls = (rel) => { try { return fs.readdirSync(path.join(dataDir, rel)).sort(); } catch { return []; } };
  const close = async () => { await new Promise(r => server.close(r)); fs.rmSync(dataDir, { recursive: true, force: true }); };
  return { dataDir, clock, logs, req, json, put, read, ls, close };
}

// ---------------------------------------------------------------
// The rules on their own
// ---------------------------------------------------------------
test('a moment\'s people as the file has them: names, links, "(revisar)", unsure; bad ids kept as names', () => {
  const C = RC.checkPerson;
  expect(C('Ana')).toEqual({ person: { name: 'Ana', unsure: false } });
  expect(C('  Luis  (revisar) ')).toEqual({ person: { name: 'Luis', unsure: true } });
  expect(C('Tía Rosa (?)')).toEqual({ person: { name: 'Tía Rosa', unsure: true } });
  expect(C('   ')).toEqual({});
  expect(C({ name: 'Rodrigo', tree: 'I1' })).toEqual({ person: { name: 'Rodrigo', unsure: false, tree: 'I1' } });
  expect(C({ name: 'Hugo', member: 'p0123456789ab', unsure: true })).toEqual({ person: { name: 'Hugo', unsure: true, member: 'p0123456789ab' } });
  expect(C({ name: 'Hugo (revisar)', tree: 'I1234567' })).toEqual({ person: { name: 'Hugo', unsure: true, tree: 'I1234567' } });
  expect(C({ tree: 'I7' })).toEqual({ person: { name: '', unsure: false, tree: 'I7' } });
  // a bad id: the name stays, as free text, with a problem to log
  for (const bad of ['T1', 'I12345678', 'i1', 'I1 ', 7, '../I1']) {
    const c = C({ name: 'Rosa', tree: bad });
    expect(c.person, String(bad)).toEqual({ name: 'Rosa', unsure: false });
    expect(c.problem, String(bad)).toContain('a bad tree id');
  }
  expect(C({ name: 'Rosa', member: 'p01' })).toMatchObject({ person: { name: 'Rosa', unsure: false }, problem: expect.stringContaining('a bad member id') });
  expect(C({ name: 'Rosa', tree: 'I4', member: 'p0123456789ab' })).toMatchObject({ person: { name: 'Rosa', tree: 'I4' }, problem: expect.stringContaining('the tree id counts') });
  expect(C({ name: '', tree: 'nope' }).person).toBeUndefined();
  expect(C(['Ana']).person).toBeUndefined();
  expect(C({ name: 'x'.repeat(90) }).person.name.length).toBe(60);
  // in a tape: the same person (link or name) once; problems said with the segment
  const t = RC.checkTape({ v: 1, segments: [{ id: 's1', start: 0, people: ['Ana', 'ana (revisar)', { name: 'Fer', tree: 'I1' }, { name: 'Fernando', tree: 'I1' }, { name: 'Rosa', tree: 'X9' }, 42] }] }, 'c1', 2026);
  expect(t.tape.segments[0].people).toEqual([{ name: 'Ana', unsure: false }, { name: 'Fer', unsure: false, tree: 'I1' }, { name: 'Rosa', unsure: false }]);
  expect(t.problems).toEqual(['segment 1 (s1): "Rosa": a bad tree id (I and digits); kept as a name', 'segment 1 (s1): a person that is neither a name nor an object; skipped']);
});

test('the short name of a tree person: given names and the first surname', () => {
  expect(TREE_MOD.shortName('Fernando José', 'Ejemplo Prueba')).toBe('Fernando José Ejemplo');
  expect(TREE_MOD.shortName('Fernando', 'de la Fuente Ejemplo')).toBe('Fernando de la Fuente');
  expect(TREE_MOD.shortName('Ana', '')).toBe('Ana');
  expect(TREE_MOD.shortName('', 'Muestra Prueba')).toBe('Muestra Prueba');
  expect(TREE_MOD.shortName('  María   de los Ángeles ', ' Prueba  Muestra ')).toBe('María de los Ángeles Prueba');
});

test('linked people: who they are and the name they show; unknown links shown as written, logged once', () => {
  const tree = { I1: { name: 'Fernando José Ejemplo Prueba', short: 'Fernando José Ejemplo', by: 1931, dy: 2010 }, I2: { name: 'Fernando Andrés Ejemplo Muestra', short: 'Fernando Andrés Ejemplo', by: 1958, dy: null }, I4: { name: 'Rosa Muestra', short: 'Rosa Muestra', by: 1935, dy: 2001 } };
  const roster = [
    { id: 'p00000000000a', name: 'Fernando Andrés Ejemplo Muestra', nick: 'Feña', treeId: 'I2' },
    { id: 'p00000000000b', name: 'Hugo Muestra' },
    { id: 'p00000000000c', name: 'Rosa Muestra', treeId: 'I4' }
  ];
  const said = [];
  const say = (m) => said.push(m);
  const tape = RC.checkTape({ v: 1, segments: [{ id: 's1', start: 0, date: { y: 1994 }, people: [
    { name: 'el Tata', tree: 'I1' }, { name: 'Fernando chico', tree: 'I2', unsure: true }, { name: 'Huguito', member: 'p00000000000b' },
    { name: 'la Gorda', member: 'p00000000000c' }, { name: 'Abuela Rosa', tree: 'I4' },   // the same person twice: once
    { name: 'Alguien', tree: 'I77' }, { name: 'Otro', member: 'p0000000000ff' }, 'Tía Marta', 'Pedro (revisar)'
  ] }] }, 'c1', 2026).tape;
  const album = { id: 'paseo', title: 'Paseo', url: 'https://photos.app.goo.gl/x', date: '2001', members: ['p00000000000a', 'p00000000000b', 'p0000000000ff'], tags: [] };
  const out = RC.buildAll({ tapes: [tape], albums: [album], roster, person: (id) => tree[id] || null, say });
  const v = out.memories.find(m => m.id === 'v-s1');
  expect(v.people).toEqual([
    { key: 't:I1', name: 'Fernando José Ejemplo', unsure: false },   // the tree's short name, never "el Tata"
    { key: 't:I2', name: 'Feña', unsure: true },                    // a member tied to the tree person: their nickname
    { key: 'm:p00000000000b', name: 'Hugo Muestra', unsure: false }, // a member not in the tree: the roster's name
    { key: 't:I4', name: 'Rosa Muestra', unsure: false },            // a member with a tree person is that tree person
    { name: 'Alguien', unsure: false },                              // not in the tree: shown as written
    { name: 'Otro', unsure: false },
    { name: 'Tía Marta', unsure: false },
    { name: 'Pedro', unsure: true }
  ]);
  expect(said).toEqual(['videos/c1.json: s1: tree person I77 is not there; "Alguien" shown as written', 'videos/c1.json: s1: member p0000000000ff is not there; "Otro" shown as written']);
  // albums: the members are linked people (one no longer on the roster left out)
  expect(out.memories.find(m => m.id === 'a-paseo').people).toEqual([{ key: 't:I2', name: 'Feña', unsure: false }, { key: 'm:p00000000000b', name: 'Hugo Muestra', unsure: false }]);
  // who everyone linked is, for the person pages
  expect(out.persons['t:I1']).toEqual({ name: 'Fernando José Ejemplo', full: 'Fernando José Ejemplo Prueba', by: 1931, dy: 2010, tree: 'I1', member: null, first: { id: 'v-s1', y: 1994 } });
  expect(out.persons['t:I2']).toEqual({ name: 'Feña', full: 'Fernando Andrés Ejemplo Muestra', by: 1958, dy: null, tree: 'I2', member: 'p00000000000a', nick: true, first: { id: 'v-s1', y: 1994 } });
  expect(out.persons['m:p00000000000b']).toEqual({ name: 'Hugo Muestra', full: 'Hugo Muestra', by: null, dy: null, tree: null, member: 'p00000000000b', first: { id: 'v-s1', y: 1994 } });
  expect(Object.keys(out.persons).sort()).toEqual(['m:p00000000000b', 't:I1', 't:I2', 't:I4']);
  // without a tree, tree links read as names; the member stays linked by the roster
  const bare = RC.buildAll({ tapes: [tape], roster, person: () => null, say: () => {} }).memories[0].people;
  expect(bare.slice(0, 4)).toEqual([{ name: 'el Tata', unsure: false }, { name: 'Fernando chico', unsure: true }, { key: 'm:p00000000000b', name: 'Hugo Muestra', unsure: false }, { key: 'm:p00000000000c', name: 'Rosa Muestra', unsure: false }]);
});

test('display names (people.json): checked; the roster nickname first, then this name, then the tree\'s short name', () => {
  const C = RC.checkNames;
  expect(C({ v: 1, names: { I1: '  Fernando   Ejemplo ', p0123456789ab: 'Tía Ana' } })).toEqual({ names: new Map([['I1', 'Fernando Ejemplo'], ['p0123456789ab', 'Tía Ana']]), problems: [] });
  const bad = C({ names: { T1: 'Uno', I12345678: 'Dos', I2: 'x'.repeat(61), I3: '', I4: 42, I5: 'y'.repeat(60) } });
  expect([...bad.names.keys()]).toEqual(['I5']);
  expect(bad.problems).toEqual([
    '"T1" is not a tree id (I<digits>) or a roster id (p<12 hex>); ignored',
    '"I12345678" is not a tree id (I<digits>) or a roster id (p<12 hex>); ignored',
    'I2: the name is empty, not text or longer than 60 characters; ignored',
    'I3: the name is empty, not text or longer than 60 characters; ignored',
    'I4: the name is empty, not text or longer than 60 characters; ignored'
  ]);
  expect(C({ v: 2, names: { I1: 'A' } }).problems).toEqual(['format v2 is not read (v 1 is)']);
  expect(C([]).problems).toEqual(['not a JSON object']);
  expect(C({ v: 1 }).problems).toEqual(['no names object']);

  const tree = { I1: { name: 'Alfredo Fernando Ejemplo Prueba', short: 'Alfredo Fernando Ejemplo', by: 1931, dy: 2010 }, I2: { name: 'Fernando Andrés Ejemplo Muestra', short: 'Fernando Andrés Ejemplo', by: 1958, dy: null } };
  const roster = [
    { id: 'p00000000000a', name: 'Fernando Andrés Ejemplo Muestra', nick: 'Feña', treeId: 'I2' },
    { id: 'p00000000000b', name: 'Hugo Muestra' },
    { id: 'p00000000000d', name: 'Rosa Muestra' }
  ];
  const tape = RC.checkTape({ v: 1, segments: [{ id: 's1', start: 0, date: { y: 1994 }, people: [
    { name: 'el Tata', tree: 'I1' }, { name: 'Fer', tree: 'I2' }, { name: 'Hugo', member: 'p00000000000b' }, { name: 'Rosa', member: 'p00000000000d' }
  ] }] }, 'c1', 2026).tape;
  const names = new Map([['I1', 'Fernando Ejemplo'], ['I2', 'Fernando hijo'], ['p00000000000b', 'Tío Hugo']]);
  const out = RC.buildAll({ tapes: [tape], roster, person: (id) => tree[id] || null, say: () => {}, names });
  expect(out.memories[0].people).toEqual([
    { key: 't:I1', name: 'Fernando Ejemplo', unsure: false },   // the display name over the tree's (wrong) one
    { key: 't:I2', name: 'Feña', unsure: false },               // a roster nickname wins over it
    { key: 'm:p00000000000b', name: 'Tío Hugo', unsure: false }, // a roster member's own
    { key: 'm:p00000000000d', name: 'Rosa Muestra', unsure: false }
  ]);
  expect(out.persons['t:I1']).toEqual({ name: 'Fernando Ejemplo', full: 'Alfredo Fernando Ejemplo Prueba', by: 1931, dy: 2010, tree: 'I1', member: null, named: 'Fernando Ejemplo', first: { id: 'v-s1', y: 1994 } });
  expect(out.persons['t:I2']).toMatchObject({ name: 'Feña', nick: true, named: 'Fernando hijo' });
  // a name kept under the member's id counts for the tree person they are tied to
  const viaMember = RC.buildAll({ tapes: [tape], roster: [{ id: 'p00000000000a', name: 'F', treeId: 'I2' }], person: (id) => tree[id] || null, say: () => {}, names: new Map([['p00000000000a', 'Fer chico']]) });
  expect(viaMember.memories[0].people[1]).toEqual({ key: 't:I2', name: 'Fer chico', unsure: false });
});

// ---------------------------------------------------------------
// Through the site
// ---------------------------------------------------------------
const TAPE = {
  v: 1, title: 'Cinta 1', collection: 'Videos de prueba',
  segments: [
    { id: 'c1-01', start: 0, end: 300, date: { y: 1994, m: 12, d: 7 }, place: 'Ñipas', summary: 'Asado en el campo.', title: 'Asado',
      people: [{ name: 'el Tata', tree: 'I1' }, 'Diego (revisar)', 'Tía Marta', { name: 'Fernando chico', tree: 'I3', unsure: true }], tags: ['verano'], clip: 'c1-01.mp4' },
    { id: 'c1-02', start: 300, end: 600, date: { y: 1995 }, summary: 'La Nochebuena.', people: [{ name: 'la Ita', tree: 'I4' }, { name: 'Fer', tree: 'I1' }] },
    { id: 'c1-03', start: 600, summary: 'Sin fecha.', people: [{ name: 'Alguien', tree: 'I404' }] }
  ]
};

test.describe('people, suggestions and edits on the family site', () => {
  test.describe.configure({ mode: 'serial' });
  /** @type {any} */ let S;
  const ids = /** @type {Record<string, string>} */ ({});

  test.beforeAll(async () => {
    S = await start();
    await S.json('GET', '/api/me', { as: ADMIN });
    const add = async (body) => (await S.json('POST', '/api/family/members', { as: ADMIN, body })).body.id;
    ids.ana = await add({ treeId: 'I5', email: ANA, nick: 'Anita' });
    ids.luis = await add({ name: 'Luis Ejemplo', email: LUIS });          // not in the tree
    ids.fer = await add({ treeId: 'I2', nick: 'Feña' });
    for (const e of [ANA, LUIS]) await S.json('GET', '/api/me', { as: e });
    S.put('_recuerdos/videos/cinta-01.json', TAPE);
    S.put('_albumes/albums/navidad-2022.json', { url: 'https://photos.google.com/share/AF1QipFakeNavidad_0123456789abcdef?key=' + KEY, title: 'Navidad 2022', date: '2022-12-24', members: [ids.ana], tags: ['navidad'] });
    expect((await S.req('PUT', '/api/family/config', { as: ADMIN, body: { apps: { recuerdos: true, albumes: true } } })).status).toBe(200);
  });
  test.afterAll(async () => { await S.close(); });

  test('the memories give linked people, who they are, and the admins how many suggestions wait', async () => {
    const r = await S.json('GET', R, { as: ANA });
    expect(r.status).toBe(200);
    const m = r.body.memories.find(x => x.id === 'v-c1-01');
    expect(m.people).toEqual([
      { key: 't:I1', name: 'Fernando José Ejemplo', unsure: false }, { name: 'Diego', unsure: true }, { name: 'Tía Marta', unsure: false },
      { key: 't:I3', name: 'Fernando Ejemplo', unsure: true }
    ]);
    expect(r.body.memories.find(x => x.id === 'v-c1-03').people).toEqual([{ name: 'Alguien', unsure: false }]);
    expect(S.logs.filter(l => l.includes('tree person I404 is not there')).length).toBe(1);
    await S.json('GET', R, { as: LUIS });
    expect(S.logs.filter(l => l.includes('tree person I404 is not there')).length).toBe(1);   // once
    expect(r.body.memories.find(x => x.id === 'a-navidad-2022').people).toEqual([{ key: 't:I5', name: 'Anita', unsure: false }]);
    // first on tape: 7 December 1994, at 63 (born 3 March 1931); no birthday moment, so no cumples
    expect(r.body.persons['t:I1']).toEqual({ name: 'Fernando José Ejemplo', full: 'Fernando José Ejemplo Prueba', by: 1931, dy: 2010, tree: 'I1', member: null, first: { id: 'v-c1-01', y: 1994, age: 63 } });
    expect(r.body.persons['t:I5']).toMatchObject({ name: 'Anita', tree: 'I5', member: ids.ana });
    expect(r.body.sources.arbol).toBe(true);
    expect(r.body.suggestions).toBeUndefined();
    expect((await S.json('GET', R, { as: ADMIN })).body.suggestions).toBe(0);
  });

  test('Árbol\'s count: memories per tree person, only while Recuerdos is on', async () => {
    const r = await S.json('GET', R + '/counts', { as: LUIS });
    expect(r.body).toEqual({ tree: { I1: 2, I3: 1, I4: 1, I5: 1 }, historias: [] });
    expect((await S.req('POST', R + '/counts', { as: LUIS, body: {} })).status).toBe(405);
    await S.json('PUT', '/api/family/config', { as: ADMIN, body: { apps: { recuerdos: false } } });
    expect((await S.req('GET', R + '/counts', { as: LUIS })).status).toBe(404);
    await S.json('PUT', '/api/family/config', { as: ADMIN, body: { apps: { recuerdos: true } } });
    // the page is served for a person's address (the query is the page's own business)
    expect((await S.req('GET', '/recuerdos.html?persona=t:I1', { as: LUIS })).status).toBe(200);
  });

  test('finding people: the tree while Árbol is on (or for an admin), the roster by name or nickname', async () => {
    let r = (await S.json('GET', R + '/find?q=fernando', { as: LUIS })).body;
    expect(r.tree).toBe(true);
    expect(r.results.map(x => x.key).sort()).toEqual(['t:I1', 't:I2', 't:I3']);
    expect(r.results.find(x => x.key === 't:I2')).toEqual({ key: 't:I2', name: 'Feña', full: 'Fernando Andrés Ejemplo Muestra', by: 1958, dy: null });
    expect((await S.json('GET', R + '/find?q=fena', { as: LUIS })).body.results.map(x => x.key)).toEqual(['t:I2']);
    expect((await S.json('GET', R + '/find?q=luis', { as: ANA })).body.results).toEqual([{ key: 'm:' + ids.luis, name: 'Luis Ejemplo', full: 'Luis Ejemplo', by: null, dy: null }]);
    expect((await S.json('GET', R + '/find?q=', { as: ANA })).body.results).toEqual([]);
    await S.json('PUT', '/api/family/config', { as: ADMIN, body: { apps: { arbol: false } } });
    r = (await S.json('GET', R + '/find?q=diego', { as: LUIS })).body;
    expect(r).toEqual({ tree: false, results: [] });
    expect((await S.json('GET', R + '/find?q=diego', { as: ADMIN })).body.results.map(x => x.key)).toEqual(['t:I9']);
    // a tree person cannot be suggested by someone who may not search the tree now
    expect((await S.json('POST', R + '/suggestions', { as: LUIS, body: { memory: 'v-c1-01', kind: 'person', name: 'Diego', who: { tree: 'I9' } } })).status).toBe(400);
    await S.json('PUT', '/api/family/config', { as: ADMIN, body: { apps: { arbol: true } } });
  });

  test('a suggestion: checked, stored as one file, thanked; Actividad counts it', async () => {
    const post = (as, body) => S.json('POST', R + '/suggestions', { as, body });
    const bad = [
      [{}, 400], [{ memory: 'v-no', kind: 'note', text: 'x' }, 404], [{ memory: '../x', kind: 'note', text: 'x' }, 400], [{ memory: 'v-c1-01', kind: 'otra' }, 400],
      [{ memory: 'v-c1-01', kind: 'note', text: '' }, 400], [{ memory: 'v-c1-01', kind: 'note', text: 'x'.repeat(301) }, 400], [{ memory: 'v-c1-01', kind: 'note', text: 7 }, 400],
      // a name that is linked and sure is not one to suggest; nor one that is not there
      [{ memory: 'v-c1-01', kind: 'person', name: 'Fernando José Ejemplo', who: { tree: 'I2' } }, 400],
      [{ memory: 'v-c1-01', kind: 'person', name: 'Nadie', who: { tree: 'I2' } }, 400],
      [{ memory: 'v-c1-01', kind: 'person', name: 'Diego', who: { tree: 'I404' } }, 400],
      [{ memory: 'v-c1-01', kind: 'person', name: 'Diego', who: { tree: 'T1' } }, 400],
      [{ memory: 'v-c1-01', kind: 'person', name: 'Diego', who: { member: 'p0000000000ff' } }, 400],
      [{ memory: 'v-c1-01', kind: 'person', name: 'Diego', who: { tree: 'I9', text: 'Diego' } }, 400],
      [{ memory: 'v-c1-01', kind: 'person', name: 'Diego', who: { text: 'x'.repeat(61) } }, 400],
      [{ memory: 'v-c1-01', kind: 'person', name: 'Diego' }, 400],
      [{ memory: 'v-c1-01', kind: 'album', who: { member: ids.luis } }, 400],
      [{ memory: 'a-navidad-2022', kind: 'person', name: 'Anita', who: { tree: 'I9' } }, 400],
      [{ memory: 'a-navidad-2022', kind: 'album', who: { text: 'Luis' } }, 400],
      [{ memory: 'a-navidad-2022', kind: 'album', who: { tree: 'I5' } }, 409]   // she is there already
    ];
    for (const [body, status] of bad) expect((await post(LUIS, body)).status, JSON.stringify(body)).toBe(status);
    expect(S.ls('_recuerdos/suggestions')).toEqual([]);
    expect((await S.req('POST', R + '/suggestions', { as: LUIS, body: 'nope', headers: { 'content-type': 'text/plain' } })).status).toBe(415);

    const ok = [
      { memory: 'v-c1-01', kind: 'person', name: 'Diego', who: { tree: 'I9' } },
      { memory: 'v-c1-01', kind: 'person', name: 'tía marta', who: { text: '  Marta Muestra (revisar) ' } },
      { memory: 'v-c1-01', kind: 'person', name: 'Fernando Ejemplo', key: 't:I3', who: { tree: 'I3' } },   // an unsure link confirmed
      { memory: 'a-navidad-2022', kind: 'album', who: { member: ids.luis } },
      { memory: 'a-navidad-2022', kind: 'album', who: { tree: 'I4' } },          // in the tree, not on the roster
      { memory: 'v-c1-02', kind: 'note', text: '  Fue en 1996, en la casa del lago.  ' }
    ];
    for (const body of ok) {
      const r = await post(LUIS, body);
      expect(r.status, JSON.stringify(body)).toBe(200);
      expect(r.body.id).toMatch(/^[a-f0-9]{16}$/);
    }
    const files = S.ls('_recuerdos/suggestions').filter(f => f.endsWith('.json'));
    expect(files).toHaveLength(6);
    const all = files.map(f => S.read('_recuerdos/suggestions/' + f));
    expect(all.find(s => s.payload.who && s.payload.who.text)).toEqual({
      v: 1, id: expect.stringMatching(/^[a-f0-9]{16}$/), memory: 'v-c1-01', kind: 'person', payload: { name: 'Tía Marta', who: { text: 'Marta Muestra' } },
      by: ids.luis, at: '2026-12-07T20:00:00.000Z', status: 'open'
    });
    expect(all.find(s => s.kind === 'note').payload).toEqual({ text: 'Fue en 1996, en la casa del lago.' });
    expect(all.find(s => s.payload.key).payload).toEqual({ name: 'Fernando Ejemplo', key: 't:I3', who: { tree: 'I3' } });
    expect((await S.json('GET', R, { as: ADMIN })).body.suggestions).toBe(6);
    // Actividad: a suggestion sent, titled with its memory; a person's page seen (the page's beacon)
    expect((await S.req('POST', '/api/family/seen', { as: LUIS, body: { a: 'recuerdos', k: 'persona', i: 't:I1' } })).status).toBe(204);
    for (const b of [{ a: 'recuerdos', k: 'persona', i: 'I1' }, { a: 'recuerdos', k: 'persona', i: 't:X' }, { a: 'arbol', k: 'persona', i: 't:I1' }, { a: 'recuerdos', k: 'suggest', i: 'v-c1-01' }]) {
      expect((await S.req('POST', '/api/family/seen', { as: LUIS, body: b })).status, JSON.stringify(b)).toBe(400);
    }
    const d = (await S.json('GET', '/api/family/activity?range=7', { as: ADMIN })).body;
    expect(d.items.suggest).toEqual(expect.arrayContaining([{ app: 'recuerdos', kind: 'suggest', id: 'v-c1-01', opens: 3, people: 1, title: 'Asado' }]));
    expect(d.items.persona).toEqual([{ app: 'recuerdos', kind: 'persona', id: 't:I1', opens: 1, people: 1, title: 'Fernando José Ejemplo Prueba' }]);
  });

  test('at most 30 suggestions a person in a day', async () => {
    const note = (i) => S.json('POST', R + '/suggestions', { as: ANA, body: { memory: 'v-c1-03', kind: 'note', text: 'Nota ' + i } });
    for (let i = 0; i < 30; i++) expect((await note(i)).status).toBe(200);
    const r = await note(30);
    expect(r.status).toBe(429);
    expect(r.body.code).toBe('limit');
    // someone else still may
    expect((await S.json('POST', R + '/suggestions', { as: ADMIN, body: { memory: 'v-c1-03', kind: 'note', text: 'Otra' } })).status).toBe(200);
    // a day later, again
    S.clock.now = new Date('2026-12-08T20:00:01Z');
    expect((await note(31)).status).toBe(200);
    S.clock.now = new Date('2026-12-07T20:00:00Z');
    // the 32 extra notes out of the way
    for (const f of S.ls('_recuerdos/suggestions')) {
      if (!f.endsWith('.json')) continue;
      const s = S.read('_recuerdos/suggestions/' + f);
      if (s.memory === 'v-c1-03') fs.unlinkSync(path.join(S.dataDir, '_recuerdos', 'suggestions', f));
    }
  });

  test('the review is for admins only: anyone else gets a 404', async () => {
    const one = S.ls('_recuerdos/suggestions').find(f => f.endsWith('.json')).slice(0, -5);
    for (const [m, u] of [['GET', R + '/suggestions'], ['POST', R + '/suggestions/' + one + '/approve'], ['POST', R + '/suggestions/' + one + '/dismiss'], ['POST', R + '/suggestions/' + one + '/note'],
      ['GET', R + '/moments/c1-01'], ['PUT', R + '/moments/c1-01']]) {
      expect((await S.req(m, u, { as: LUIS, body: m === 'GET' ? undefined : {} })).status, m + ' ' + u).toBe(404);
    }
    expect(S.ls('_recuerdos/suggestions')).toContain(one + '.json');
    expect((await S.req('POST', R + '/suggestions/' + 'f'.repeat(16) + '/approve', { as: ADMIN, body: {} })).status).toBe(404);
    expect((await S.req('POST', R + '/suggestions/' + one + '/nope', { as: ADMIN, body: {} })).status).toBe(404);
    expect((await S.req('GET', R + '/suggestions/' + one + '/approve', { as: ADMIN })).status).toBe(405);
  });

  test('the queue: oldest first, with what each would do; approving a name links it in the tape (a history copy first)', async () => {
    const q = (await S.json('GET', R + '/suggestions', { as: ADMIN })).body.suggestions;
    expect(q).toHaveLength(6);
    const by = (f) => q.find(f);
    const diego = by(s => s.kind === 'person' && s.target.name === 'Diego');
    expect(diego).toMatchObject({ memory: 'v-c1-01', title: 'Asado', mkind: 'video', state: 'ok', by: { id: ids.luis, name: 'Luis Ejemplo' },
      target: { name: 'Diego', key: null }, who: { key: 't:I9', name: 'Diego Inventado', full: 'Diego Inventado', by: 1988, dy: null, member: false } });
    expect(by(s => s.kind === 'album' && s.who.key === 't:I4')).toMatchObject({ state: 'tree-only', who: { name: 'Rosa Muestra' } });
    expect(by(s => s.kind === 'album' && s.who.key === 'm:' + ids.luis)).toMatchObject({ state: 'ok' });
    expect(by(s => s.kind === 'note')).toMatchObject({ state: 'note', text: 'Fue en 1996, en la casa del lago.', title: 'La Nochebuena' });

    const before = fs.readFileSync(path.join(S.dataDir, '_recuerdos/videos/cinta-01.json'), 'utf8');
    const r = await S.json('POST', R + '/suggestions/' + diego.id + '/approve', { as: ADMIN, body: {} });
    expect(r.status).toBe(200);
    expect(r.body.suggestions).toHaveLength(5);
    // the tape: Diego is now linked (his tape spelling kept for if the link ever breaks); the rest untouched
    const tape = S.read('_recuerdos/videos/cinta-01.json');
    expect(tape.segments[0].people).toEqual([{ name: 'el Tata', tree: 'I1' }, { name: 'Diego', tree: 'I9' }, 'Tía Marta', { name: 'Fernando chico', tree: 'I3', unsure: true }]);
    expect(tape.segments[1]).toEqual(TAPE.segments[1]);
    expect(tape.title).toBe('Cinta 1');
    // the file before, kept in the history; nothing half-written left behind
    const hist = S.ls('_recuerdos/history/cinta-01');
    expect(hist).toHaveLength(1);
    expect(fs.readFileSync(path.join(S.dataDir, '_recuerdos/history/cinta-01', hist[0]), 'utf8')).toBe(before);
    expect(S.ls('_recuerdos/videos').filter(f => !f.endsWith('.json'))).toEqual([]);
    // archived as approved
    expect(S.read('_recuerdos/suggestions/archive/' + diego.id + '.json')).toMatchObject({ status: 'approved', doneBy: expect.stringMatching(/^p/), doneAt: '2026-12-07T20:00:00.000Z' });
    expect(S.ls('_recuerdos/suggestions')).not.toContain(diego.id + '.json');
    // the memory shows him linked at once
    const m = (await S.json('GET', R, { as: ANA })).body.memories.find(x => x.id === 'v-c1-01');
    expect(m.people[1]).toEqual({ key: 't:I9', name: 'Diego Inventado', unsure: false });

    // a typed name replaces the free text; the unsure link confirmed loses "por confirmar"
    const q2 = r.body.suggestions;
    for (const s of q2.filter(x => x.kind === 'person')) expect((await S.json('POST', R + '/suggestions/' + s.id + '/approve', { as: ADMIN, body: {} })).status).toBe(200);
    expect(S.read('_recuerdos/videos/cinta-01.json').segments[0].people).toEqual([{ name: 'el Tata', tree: 'I1' }, { name: 'Diego', tree: 'I9' }, 'Marta Muestra', { name: 'Fernando chico', tree: 'I3' }]);
    expect(S.ls('_recuerdos/history/cinta-01')).toHaveLength(3);
  });

  test('a suggestion whose name changed meanwhile is not applied', async () => {
    const r = await S.json('POST', R + '/suggestions', { as: LUIS, body: { memory: 'v-c1-01', kind: 'person', name: 'Marta Muestra', who: { tree: 'I4' } } });
    expect(r.status).toBe(200);
    // an admin edits the moment first: the name goes
    const t = S.read('_recuerdos/videos/cinta-01.json');
    t.segments[0].people = t.segments[0].people.filter(p => p !== 'Marta Muestra');
    S.put('_recuerdos/videos/cinta-01.json', t);
    const q = (await S.json('GET', R + '/suggestions', { as: ADMIN })).body.suggestions;
    expect(q.find(s => s.id === r.body.id).state).toBe('changed');
    const a = await S.json('POST', R + '/suggestions/' + r.body.id + '/approve', { as: ADMIN, body: {} });
    expect(a.status).toBe(409);
    expect(a.body.code).toBe('changed');
    // dismissed: archived, the tape untouched
    const n = S.ls('_recuerdos/history/cinta-01').length;
    expect((await S.json('POST', R + '/suggestions/' + r.body.id + '/dismiss', { as: ADMIN, body: {} })).status).toBe(200);
    expect(S.read('_recuerdos/suggestions/archive/' + r.body.id + '.json').status).toBe('dismissed');
    expect(S.ls('_recuerdos/history/cinta-01')).toHaveLength(n);
  });

  test('albums: a roster person is added (through Álbumes, with its history); a tree-only person can be kept as a note', async () => {
    let q = (await S.json('GET', R + '/suggestions', { as: ADMIN })).body.suggestions;
    const luis = q.find(s => s.kind === 'album' && s.who.key === 'm:' + ids.luis);
    const rosa = q.find(s => s.kind === 'album' && s.who.key === 't:I4');
    // the tree-only one cannot be approved: said so
    const no = await S.json('POST', R + '/suggestions/' + rosa.id + '/approve', { as: ADMIN, body: {} });
    expect(no.status).toBe(409);
    expect(no.body.code).toBe('tree-only');
    expect((await S.json('POST', R + '/suggestions/' + luis.id + '/approve', { as: ADMIN, body: {} })).status).toBe(200);
    const album = S.read('_albumes/albums/navidad-2022.json');
    expect(album.members).toEqual([ids.ana, ids.luis]);
    expect(album.rev).toBe(2);
    expect(S.ls('.history/_albumes/navidad-2022')).toHaveLength(1);
    expect((await S.json('GET', R, { as: ANA })).body.memories.find(x => x.id === 'a-navidad-2022').people.map(p => p.key)).toEqual(['t:I5', 'm:' + ids.luis]);
    // kept as a note: still waiting, now a note an admin marks done
    const kept = await S.json('POST', R + '/suggestions/' + rosa.id + '/note', { as: ADMIN, body: {} });
    expect(kept.status).toBe(200);
    const asNote = kept.body.suggestions.find(s => s.id === rosa.id);
    expect(asNote).toMatchObject({ kind: 'note', state: 'note', text: 'Estaba en el álbum: Rosa Muestra (1935)', was: { key: 't:I4' } });
    expect((await S.json('POST', R + '/suggestions/' + rosa.id + '/note', { as: ADMIN, body: {} })).status).toBe(404);   // a note already
    for (const s of kept.body.suggestions) expect((await S.json('POST', R + '/suggestions/' + s.id + '/approve', { as: ADMIN, body: {} })).status).toBe(200);
    q = (await S.json('GET', R + '/suggestions', { as: ADMIN })).body.suggestions;
    expect(q).toEqual([]);
    expect(S.read('_recuerdos/suggestions/archive/' + rosa.id + '.json')).toMatchObject({ kind: 'note', status: 'approved' });
  });

  test('the moment editor: checked as the reader checks a file, written whole after a history copy', async () => {
    const one = R + '/moments/c1-02';
    let r = await S.json('GET', one, { as: ADMIN });
    expect(r.body.moment).toEqual({
      id: 'c1-02', memory: 'v-c1-02', tape: 'cinta-01', tapeTitle: 'Cinta 1', title: '', date: { y: 1995, m: null, d: null, approx: false, label: '' }, place: '', summary: 'La Nochebuena.', tags: [], birthdayOf: null,
      people: [{ name: 'la Ita', unsure: false, tree: 'I4', key: 't:I4', shown: 'Rosa Muestra', full: 'Rosa Muestra' }, { name: 'Fer', unsure: false, tree: 'I1', key: 't:I1', shown: 'Fernando José Ejemplo', full: 'Fernando José Ejemplo Prueba' }]
    });
    expect((await S.req('GET', R + '/moments/no-hay', { as: ADMIN })).status).toBe(404);
    expect((await S.req('GET', R + '/moments/..%2Fx', { as: ADMIN })).status).toBe(404);
    const bad = [
      { title: 'x'.repeat(101) }, { title: 7 }, { place: 'y'.repeat(81) }, { summary: 'z'.repeat(3001) },
      { date: { y: 2027 } }, { date: { m: 3 } }, { date: { y: 1995, m: 2, d: 30 } }, { date: { y: 1995.5 } }, { date: 'ayer' }, { date: { y: 1995, label: 'w'.repeat(61) } },
      { tags: 'verano' }, { tags: ['!!'] }, { tags: Array.from({ length: 13 }, (_, i) => 't' + i) },
      { people: 'Ana' }, { people: [{ name: 'Ana', tree: 'T1' }] }, { people: [{ name: 'Ana', tree: 'I404' }] }, { people: [{ name: 'Ana', member: 'p0000000000ff' }] },
      { people: [{ name: 'Ana', tree: 'I5', member: ids.ana }] }, { people: [7] }, { people: ['n'.repeat(81)] }, { people: Array.from({ length: 41 }, (_, i) => 'P' + i) },
      'nope'
    ];
    const file = path.join(S.dataDir, '_recuerdos/videos/cinta-01.json');
    const was = fs.readFileSync(file, 'utf8');
    const nh = S.ls('_recuerdos/history/cinta-01').length;
    for (const body of bad) expect((await S.json('PUT', one, { as: ADMIN, body })).status, JSON.stringify(body)).toBe(400);
    expect(fs.readFileSync(file, 'utf8')).toBe(was);
    expect(S.ls('_recuerdos/history/cinta-01')).toHaveLength(nh);

    fs.chmodSync(file, 0o640);
    r = await S.json('PUT', one, { as: ADMIN, body: {
      title: '  Nochebuena en casa de la Ita ', date: { y: 1995, m: 12, d: 24, approx: false, label: 'Nochebuena de 1995' }, place: 'Santiago', summary: 'La Nochebuena.\nLlegan los regalos.',
      tags: ['Navidad', 'navidad', 'familia'],
      people: [{ name: 'la Ita', tree: 'I4' }, { name: 'Fer', tree: 'I1', unsure: true }, { member: ids.luis }, 'Tía Marta', { name: 'Pedro', unsure: true }, 'Tía Marta']
    } });
    expect(r.status).toBe(200);
    const seg = S.read('_recuerdos/videos/cinta-01.json').segments[1];
    expect(seg).toEqual({
      id: 'c1-02', start: 300, end: 600, title: 'Nochebuena en casa de la Ita', date: { y: 1995, m: 12, d: 24, label: 'Nochebuena de 1995' }, place: 'Santiago',
      summary: 'La Nochebuena. Llegan los regalos.', tags: ['navidad', 'familia'],
      people: [{ name: 'la Ita', tree: 'I4' }, { name: 'Fer', tree: 'I1', unsure: true }, { name: 'Luis Ejemplo', member: ids.luis }, 'Tía Marta', 'Pedro (revisar)']
    });
    expect(fs.statSync(file).mode & 0o777).toBe(0o640);
    expect(S.ls('_recuerdos/history/cinta-01')).toHaveLength(nh + 1);
    expect(fs.readFileSync(path.join(S.dataDir, '_recuerdos/history/cinta-01', S.ls('_recuerdos/history/cinta-01').pop()), 'utf8')).toBe(was);
    expect(S.ls('_recuerdos/videos').filter(f => !f.endsWith('.json'))).toEqual([]);
    expect(r.body.memory).toMatchObject({ id: 'v-c1-02', title: 'Nochebuena en casa de la Ita', place: 'Santiago', date: { y: 1995, m: 12, d: 24, label: 'Nochebuena de 1995' },
      people: [{ key: 't:I4', name: 'Rosa Muestra', unsure: false }, { key: 't:I1', name: 'Fernando José Ejemplo', unsure: true }, { key: 'm:' + ids.luis, name: 'Luis Ejemplo', unsure: false }, { name: 'Tía Marta', unsure: false }, { name: 'Pedro', unsure: true }] });
    expect(r.body.persons['m:' + ids.luis]).toMatchObject({ name: 'Luis Ejemplo' });
    // the reader sees the same at once
    const m = (await S.json('GET', R, { as: ANA })).body.memories.find(x => x.id === 'v-c1-02');
    expect(m).toEqual(r.body.memory);
    // fields left out stay; empty ones go; undated
    r = await S.json('PUT', one, { as: ADMIN, body: { title: '', date: null } });
    expect(r.status).toBe(200);
    const seg2 = S.read('_recuerdos/videos/cinta-01.json').segments[1];
    expect(seg2.title).toBeUndefined();
    expect(seg2.date).toBeUndefined();
    expect(seg2.place).toBe('Santiago');
    expect(r.body.memory).toMatchObject({ title: 'La Nochebuena', date: { y: null, label: 'Sin fecha' } });
    // the history keeps the last 30
    for (let i = 0; i < 31; i++) expect((await S.json('PUT', one, { as: ADMIN, body: { place: 'Lugar ' + i } })).status).toBe(200);
    expect(S.ls('_recuerdos/history/cinta-01')).toHaveLength(30);
  });

  test('a write that cannot keep its history copy changes nothing', async () => {
    const file = path.join(S.dataDir, '_recuerdos/videos/cinta-01.json');
    const was = fs.readFileSync(file, 'utf8');
    fs.rmSync(path.join(S.dataDir, '_recuerdos/history'), { recursive: true, force: true });
    fs.writeFileSync(path.join(S.dataDir, '_recuerdos/history'), 'not a folder');
    const r = await S.json('PUT', R + '/moments/c1-01', { as: ADMIN, body: { place: 'Otro lugar' } });
    expect(r.status).toBe(500);
    expect(fs.readFileSync(file, 'utf8')).toBe(was);
    expect(S.ls('_recuerdos/videos').filter(f => !f.endsWith('.json'))).toEqual([]);
    fs.unlinkSync(path.join(S.dataDir, '_recuerdos/history'));
    expect((await S.json('PUT', R + '/moments/c1-01', { as: ADMIN, body: { place: 'Otro lugar' } })).status).toBe(200);
  });
  test('display names: people.json read again when it changes; an admin sets one (atomic, with a history copy); a nickname still wins', async () => {
    const names = async () => (await S.json('GET', R, { as: ANA })).body;
    expect((await names()).persons['t:I1'].name).toBe('Fernando José Ejemplo');
    // by hand, no restart; bad entries ignored and said once
    S.put('_recuerdos/people.json', { v: 1, names: { I1: 'Fernando Ejemplo', T9: 'Nadie', I4: 'z'.repeat(61) } });
    let b = await names();
    expect(b.persons['t:I1']).toMatchObject({ name: 'Fernando Ejemplo', named: 'Fernando Ejemplo', full: 'Fernando José Ejemplo Prueba' });
    expect(b.memories.find(x => x.id === 'v-c1-01').people[0]).toEqual({ key: 't:I1', name: 'Fernando Ejemplo', unsure: false });
    expect(b.persons['t:I4'].name).toBe('Rosa Muestra');
    await names();
    expect(S.logs.filter(l => l.includes('people.json: "T9"')).length).toBe(1);
    expect(S.logs.filter(l => l.includes('people.json: I4: the name is empty, not text or longer than 60')).length).toBe(1);
    // an admin's change: for anyone else not there
    for (const as of [ANA, LUIS]) expect((await S.req('PUT', R + '/names/I4', { as, body: { name: 'la Ita' } })).status).toBe(404);
    expect((await S.json('PUT', R + '/names/I4', { as: ADMIN, body: { name: 'w'.repeat(61) } })).status).toBe(400);
    expect((await S.json('PUT', R + '/names/I4', { as: ADMIN, body: { name: 42 } })).status).toBe(400);
    expect((await S.json('PUT', R + '/names/I404', { as: ADMIN, body: { name: 'Alguien' } })).status).toBe(404);
    expect((await S.json('PUT', R + '/names/X1', { as: ADMIN, body: { name: 'Alguien' } })).status).toBe(404);
    expect((await S.req('POST', R + '/names/I4', { as: ADMIN, body: { name: 'la Ita' } })).status).toBe(405);
    fs.chmodSync(path.join(S.dataDir, '_recuerdos/people.json'), 0o640);
    let r = await S.json('PUT', R + '/names/I4', { as: ADMIN, body: { name: '  Abuela   Rosa ' } });
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ ok: true, key: 't:I4', name: 'Abuela Rosa', named: 'Abuela Rosa', nick: false });
    // the rest of the file kept as it was (even what is not read); the old file in history; no temporary file left
    expect(S.read('_recuerdos/people.json')).toEqual({ v: 1, names: { I1: 'Fernando Ejemplo', T9: 'Nadie', I4: 'Abuela Rosa' } });
    expect(fs.statSync(path.join(S.dataDir, '_recuerdos/people.json')).mode & 0o777).toBe(0o640);
    const hist = S.ls('_recuerdos/history/_people');
    expect(hist).toHaveLength(1);
    expect(S.read('_recuerdos/history/_people/' + hist[0]).names.I4).toBe('z'.repeat(61));
    expect(S.ls('_recuerdos').filter(f => f.endsWith('.part'))).toEqual([]);
    b = await names();
    expect(b.persons['t:I4']).toMatchObject({ name: 'Abuela Rosa', named: 'Abuela Rosa' });
    // a member's nickname still wins (and the admin is told so)
    r = await S.json('PUT', R + '/names/I2', { as: ADMIN, body: { name: 'Fernando padre' } });
    expect(r.body).toEqual({ ok: true, key: 't:I2', name: 'Feña', named: 'Fernando padre', nick: true });
    // a roster member's own; '' takes it away
    r = await S.json('PUT', R + '/names/' + ids.luis, { as: ADMIN, body: { name: 'Tío Lucho' } });
    expect(r.body).toMatchObject({ key: 'm:' + ids.luis, name: 'Tío Lucho' });
    r = await S.json('PUT', R + '/names/I4', { as: ADMIN, body: { name: '' } });
    expect(r.body).toEqual({ ok: true, key: 't:I4', name: 'Rosa Muestra', named: null, nick: false });
    expect(S.read('_recuerdos/people.json').names).toEqual({ I1: 'Fernando Ejemplo', T9: 'Nadie', I2: 'Fernando padre', [ids.luis]: 'Tío Lucho' });
    expect(S.ls('_recuerdos/history/_people')).toHaveLength(4);
    // a new file (none there): written private
    fs.unlinkSync(path.join(S.dataDir, '_recuerdos/people.json'));
    expect((await names()).persons['t:I1'].name).toBe('Fernando José Ejemplo');
    expect((await S.json('PUT', R + '/names/I1', { as: ADMIN, body: { name: 'Fernando Ejemplo' } })).status).toBe(200);
    expect(fs.statSync(path.join(S.dataDir, '_recuerdos/people.json')).mode & 0o777).toBe(0o600);
    expect(S.read('_recuerdos/people.json')).toEqual({ v: 1, names: { I1: 'Fernando Ejemplo' } });
  });
});

// ---------------------------------------------------------------
// "Su historia" (historias.json)
// ---------------------------------------------------------------
test('su historia: an admin writes a draft only admins see, publishes it, takes it away; history kept', async () => {
  const T = await start();
  try {
    await T.json('PUT', '/api/family/config', { as: ADMIN, body: { apps: { recuerdos: true } } });
    T.put('_recuerdos/videos/c1.json', { v: 1, id: 'c1', title: 'Cinta', segments: [{ id: 's1', start: 0, end: 9, title: 'Asado', people: [{ name: 'Fer', tree: 'I1' }] }] });
    const H = R + '/historias/I1', of = async (as) => (await T.json('GET', R, { as })).body.historias;
    expect(await of(ANA)).toEqual({});
    expect((await T.json('PUT', H, { as: ANA, body: { text: 'x', draft: false } })).status).toBe(404);
    for (const body of [{ text: 'x' }, { draft: true }, { text: 7, draft: true }, { text: 'x'.repeat(6001), draft: true }]) expect((await T.json('PUT', H, { as: ADMIN, body })).status).toBe(400);
    expect((await T.json('PUT', R + '/historias/I777', { as: ADMIN, body: { text: 'x', draft: true } })).status).toBe(404);
    expect((await T.json('PUT', R + '/historias/..%2FI1', { as: ADMIN, body: { text: 'x', draft: true } })).status).toBe(404);

    const text = 'Nació en Pueblo Ejemplo.\n\nLe gustaban [los asados](v-s1).';
    let r = await T.json('PUT', H, { as: ADMIN, body: { text, draft: true } });
    expect(r.body).toMatchObject({ key: 't:I1', historia: { text, draft: true } });
    expect(await of(ANA)).toEqual({});
    expect(await of(ADMIN)).toEqual({ 't:I1': { text, draft: true } });
    r = await T.json('PUT', H, { as: ADMIN, body: { text, draft: false } });
    expect(await of(ANA)).toEqual({ 't:I1': { text } });
    expect(T.ls('_recuerdos/history/_historias').length).toBe(1);

    // "Corregir un dato": a note to the admins' queue, about a story they read
    const sug = (as, body) => T.json('POST', R + '/suggestions', { as, body: Object.assign({ kind: 'historia', person: 't:I1' }, body) });
    for (const body of [{}, { text: '  ' }, { text: 'x'.repeat(1001) }, { person: 'I1', text: 'x' }]) expect((await sug(ANA, body)).status).toBe(400);
    expect((await sug(ANA, { person: 't:I2', text: 'x' })).status).toBe(404);
    expect((await sug(ANA, { text: 'Nació en otra parte.\nY fue en mayo.' })).status).toBe(200);
    const q = (await T.json('GET', R + '/suggestions', { as: ADMIN })).body.suggestions;
    expect(q).toHaveLength(1);
    expect(q[0]).toMatchObject({ kind: 'historia', state: 'note', person: { key: 't:I1' }, text: 'Nació en otra parte.\nY fue en mayo.' });
    expect(q[0].person.name).toBeTruthy();
    expect((await of(ANA))['t:I1'].text).toBe(text);   // nothing changes by itself
    expect((await T.json('POST', R + '/suggestions/' + q[0].id + '/approve', { as: ADMIN, body: {} })).body.suggestions).toEqual([]);
    await T.json('PUT', H, { as: ADMIN, body: { text, draft: true } });
    expect((await sug(ANA, { text: 'x' })).status).toBe(404);   // a draft is not there for them
    await T.json('PUT', H, { as: ADMIN, body: { text: '  ', draft: false } });
    expect(await of(ADMIN)).toEqual({});
    // a file that does not read is never written over
    T.put('_recuerdos/historias.json', '{ broken');
    expect(await of(ADMIN)).toEqual({});
    expect((await T.json('PUT', H, { as: ADMIN, body: { text, draft: false } })).status).toBe(500);
    expect(fs.readFileSync(path.join(T.dataDir, '_recuerdos/historias.json'), 'utf8')).toBe('{ broken');
  } finally { await T.close(); }
});

test('su historia of an ancestor who is in no memory: a page of their own, and what the Árbol asks for', async () => {
  const T = await start();
  try {
    await T.json('PUT', '/api/family/config', { as: ADMIN, body: { apps: { recuerdos: true } } });
    const H = R + '/historias/I4', get = (as, url) => T.json('GET', url, { as });
    // no story: the admin gets who it is, to write it; anyone else a 404
    expect((await get(ADMIN, H)).body).toMatchObject({ key: 't:I4', person: { tree: 'I4', dy: 2001 }, historia: null });
    for (const u of [H, R + '/historias/I777', R + '/historias/x']) expect((await get(ANA, u)).status, u).toBe(404);
    expect((await get(ADMIN, R + '/historias/I777')).status).toBe(404);
    // a draft: the admin's only, everywhere
    await T.json('PUT', H, { as: ADMIN, body: { text: 'Rosa hacía el pan.', draft: true } });
    expect((await get(ANA, H)).status).toBe(404);
    expect((await get(ANA, R + '/counts')).body.historias).toEqual([]);
    expect((await get(ADMIN, R + '/counts')).body.historias).toEqual(['I4']);
    let l = (await get(ANA, R)).body;
    expect(l.historias).toEqual({}); expect(l.persons['t:I4']).toBeUndefined();
    // published
    await T.json('PUT', H, { as: ADMIN, body: { text: 'Rosa hacía el pan.', draft: false } });
    expect((await get(ANA, H)).body).toMatchObject({ key: 't:I4', historia: { text: 'Rosa hacía el pan.' } });
    expect((await get(ANA, R + '/counts')).body).toMatchObject({ historias: ['I4'] });
    l = (await get(ANA, R)).body;
    expect(l.persons['t:I4']).toMatchObject({ tree: 'I4', by: 1935, dy: 2001 });
    expect((await T.json('POST', R + '/suggestions', { as: ANA, body: { kind: 'historia', person: 't:I4', text: 'Y las tortas.' } })).status).toBe(200);
  } finally { await T.close(); }
});

test('historias.json by hand: only a clear "draft": false is published; bad entries are left out', () => {
  const r = RC.checkHistorias({ v: 1, historias: { I1: { text: 'a', draft: false }, I2: { text: 'b' }, I3: { text: 'c', draft: 'no' }, X4: { text: 'd', draft: false }, I5: { text: '', draft: false }, I6: 'e' } });
  expect([...r.historias].map(([k, h]) => k + ':' + h.draft)).toEqual(['I1:false', 'I2:true', 'I3:true']);
  expect(r.problems.length).toBe(3);
  expect(RC.checkHistorias({ v: 2, historias: {} }).problems.length).toBe(1);
});
