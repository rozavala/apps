// @ts-check
// Recuerdos: moments set apart (a tape's segment with aparte: "viajes-papas",
// the parents' trips on their own), hidden unless the person turns their group
// on. The check of the field (a known group kept, anything else logged and
// ignored), the rules the page and the hub share (js/recuerdos-engine.js: the
// timeline's list, its counts and lists, the text search, "Un día como hoy",
// the choice kept per person), and the server through vps/family-site.js on a
// bare http server (127.0.0.1, a random port) over a temporary folder: the
// list (every memory, with the groups and how many), the hub's pick and the
// search by what is said, each leaving them out unless ?aparte= turns them on.
// Tapes, trips, people and transcript lines are invented.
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
const D = require('../../vps/family-recuerdos-dicho.js');
const E = require('../../js/recuerdos-engine.js');

const REPO = path.join(__dirname, '..', '..');
const ADMIN = 'organiza@example.com';
const ANA = 'ana.prueba@example.com';
const key = FA.makeKey('aparte');
const R = '/api/family/recuerdos';

const TREE = { v: 1, imp: null, cfg: { map: {} }, P: { I1: { g: 'Ana', s: 'Prueba', e: [] }, I2: { g: 'Pedro', s: 'Ejemplo', e: [] } }, F: {} };
// 7 December is "today": the only moment of this very day in a past year is set apart
const TAPE = {
  v: 1, id: 'cinta-01', title: 'Cinta 1', duration: 2000,
  segments: [
    { id: 'cinta-01-01', start: 0, end: 300, date: { y: 1994, m: 12, d: 20 }, place: 'Ñipas', summary: 'Asado de verano en el campo.', people: [{ name: 'Ana', tree: 'I1' }], tags: ['verano'] },
    { id: 'cinta-01-02', start: 300, end: 600, date: { y: 1991, m: 12, d: 7 }, place: 'Lisboa', summary: 'Los papás pasean por el puerto.', people: [{ name: 'Pedro', tree: 'I2' }], tags: ['viaje'], aparte: 'viajes-papas' },
    { id: 'cinta-01-03', start: 600, end: 900, date: { y: 1991, m: 12, d: 9 }, place: 'Accra', summary: 'Un mercado lleno de colores.', people: ['Pedro'], tags: ['viaje', 'mercado'], aparte: 'viajes-papas' },
    { id: 'cinta-01-04', start: 900, end: 1200, date: { y: 1996, m: 3 }, place: 'Lago Azul', summary: 'Paseo en bote con Pedro.', people: [{ name: 'Pedro', tree: 'I2' }], aparte: 'vacaciones-tios' }
  ]
};
// invented lines: "bote" is said in a moment set apart and in a shown one
const TRANSCRIPT = ['0:05:10 Miren el bote en el puerto.', '0:10:30 Otro bote más.', '0:15:20 Subimos al bote.'].join('\n');

test('the check: a known group is kept; an unknown one, or one that is not text, is logged and ignored', () => {
  const r = RC.checkTape(TAPE, 'cinta-01', 2026);
  const by = Object.fromEntries(r.tape.segments.map(s => [s.id, s.aparte]));
  expect(by).toEqual({ 'cinta-01-01': null, 'cinta-01-02': 'viajes-papas', 'cinta-01-03': 'viajes-papas', 'cinta-01-04': null });
  expect(r.problems).toEqual(['segment 4 (cinta-01-04): aparte "vacaciones-tios" is not a known group (viajes-papas); ignored, shown as any other moment']);
  for (const bad of ['Viajes-Papas', 'viajes papas', 7, true, ['viajes-papas'], 'x'.repeat(31)]) {
    const c = RC.checkTape({ v: 1, segments: [{ id: 's-1', start: 0, aparte: bad }] }, 't', 2026);
    expect(c.tape.segments[0].aparte, String(bad)).toBe(null);
    expect(c.problems.length, String(bad)).toBe(1);
  }
  // empty or null: none, and nothing to say
  for (const none of ['', null, undefined]) {
    const c = RC.checkTape({ v: 1, segments: [{ id: 's-1', start: 0, aparte: none }] }, 't', 2026);
    expect(c.tape.segments[0].aparte).toBe(null);
    expect(c.problems).toEqual([]);
  }
  // the memory carries it only when set
  const list = RC.buildMemories({ tapes: [r.tape] });
  expect(list.filter(m => 'aparte' in m).map(m => m.id + ':' + m.aparte).sort()).toEqual(['v-cinta-01-02:viajes-papas', 'v-cinta-01-03:viajes-papas']);
});

test('the catalog and the rules: groups, hidden unless on, kept per person', () => {
  expect(Object.keys(E.APARTE)).toEqual(['viajes-papas']);
  expect(E.APARTE['viajes-papas']).toEqual({ es: 'viajes de los papás', en: 'parents\' trips' });
  expect(E.isGroup('viajes-papas')).toBe(true);
  for (const x of ['', 'otro', 'VIAJES-PAPAS', 'constructor', '__proto__', 'toString', null, 3]) expect(E.isGroup(x), String(x)).toBe(false);
  expect(E.groups('viajes-papas,otro,viajes-papas')).toEqual(['viajes-papas']);
  expect(E.groups(['otro'])).toEqual([]);
  expect(E.groups(null)).toEqual([]);
  const a = { id: 'v-a' }, b = { id: 'v-b', aparte: 'viajes-papas' };
  expect(E.isApart(a, [])).toBe(false);
  expect(E.isApart(b, [])).toBe(true);
  expect(E.isApart(b, undefined)).toBe(true);
  expect(E.isApart(b, ['viajes-papas'])).toBe(false);
  expect(E.apart([a, b], [])).toEqual([a]);
  expect(E.apart([a, b], ['viajes-papas'])).toEqual([a, b]);

  // kept per person: one person's choice is not another's; anything odd reads as off
  const mem = new Map();
  const store = { getItem: (k) => mem.has(k) ? mem.get(k) : null, setItem: (k, v) => { mem.set(k, String(v)); } };
  const P1 = 'p0123456789ab', P2 = 'pba9876543210';
  expect(E.apartStored(store, P1)).toEqual([]);
  E.apartStore(store, P1, ['viajes-papas', 'otro']);
  expect(mem.get('zs_recuerdos_aparte_' + P1)).toBe('{"on":["viajes-papas"]}');
  expect(E.apartStored(store, P1)).toEqual(['viajes-papas']);
  expect(E.apartStored(store, P2)).toEqual([]);
  E.apartStore(store, P1, []);
  expect(E.apartStored(store, P1)).toEqual([]);
  mem.set('zs_recuerdos_aparte_' + P2, 'not json');
  expect(E.apartStored(store, P2)).toEqual([]);
  mem.set('zs_recuerdos_aparte_' + P2, '{"on":"viajes-papas"}');
  expect(E.apartStored(store, P2)).toEqual(['viajes-papas']);
  expect(E.apartStored(store, 'x')).toEqual([]);
  expect(E.apartStored(null, P1)).toEqual([]);
  const broken = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('full'); } };
  expect(E.apartStored(broken, P1)).toEqual([]);
  expect(() => E.apartStore(broken, P1, ['viajes-papas'])).not.toThrow();
});

test('the timeline, its counts and lists, the search and "Un día como hoy" leave them out unless on', () => {
  const tape = RC.checkTape(TAPE, 'cinta-01', 2026).tape;
  const all = RC.buildAll({ tapes: [tape], roster: [], person: (id) => TREE.P[id] ? { name: TREE.P[id].g + ' ' + TREE.P[id].s, short: TREE.P[id].g } : null });
  const off = E.apart(all.memories, []), on = E.apart(all.memories, ['viajes-papas']);
  expect(off.map(m => m.id)).toEqual(['v-cinta-01-04', 'v-cinta-01-01']);
  expect(on.map(m => m.id)).toEqual(['v-cinta-01-04', 'v-cinta-01-01', 'v-cinta-01-03', 'v-cinta-01-02']);
  // the counts and the lists: nothing of a hidden moment, not even a place or a tag only it has
  let fc = E.facets(off, {}, all.persons);
  expect(fc.kind.video).toBe(2);
  expect(fc.place.map(p => p.name).sort()).toEqual(['Lago Azul', 'Ñipas']);
  expect(fc.tag.map(t => t.name)).toEqual(['verano']);
  expect(fc.person.map(p => p.name + ' ' + p.n)).toEqual(['Ana 1', 'Pedro 1']);
  fc = E.facets(on, {}, all.persons);
  expect(fc.kind.video).toBe(4);
  expect(fc.place.map(p => p.name).sort()).toEqual(['Accra', 'Lago Azul', 'Lisboa', 'Ñipas']);
  expect(fc.person.map(p => p.name + ' ' + p.n)).toEqual(['Pedro 2', 'Ana 1']);
  // the year jump: the timeline of what is shown
  expect(E.timeline(off).decades.map(d => d.decade)).toEqual([1990]);
  expect(E.timeline(off).decades[0].years.map(y => y.y)).toEqual([1996, 1994]);
  // the search box
  const find = (list, q) => list.filter(m => E.matches(m, E.normFilters({ q }))).map(m => m.id);
  expect(find(off, 'lisboa')).toEqual([]);
  expect(find(off, 'mercado')).toEqual([]);
  expect(find(on, 'lisboa')).toEqual(['v-cinta-01-02']);
  // the hub: 7 December, a moment of this very day only when its group is on
  // (nothing else within 3 days of it: this month's shown one while they are hidden)
  expect(E.pickToday(off, '2026-12-07')).toMatchObject({ mode: 'month', id: 'v-cinta-01-01' });
  expect(E.pickToday(on, '2026-12-07')).toEqual({ id: 'v-cinta-01-02', mode: 'day', offset: 0, years: 35, day: '2026-12-07', md: '12-07', count: 1 });
  expect(E.pickToday(on, '2026-12-10')).toMatchObject({ id: 'v-cinta-01-03', offset: -1 });
  // a person's page shows them all (the page uses the whole list there)
  expect(all.memories.filter(m => E.hasPerson(m, 't:I2')).map(m => m.id)).toEqual(['v-cinta-01-04', 'v-cinta-01-02']);
});

test('the search by what is said: keep() leaves a moment out before the best are taken', () => {
  const tapes = [{ id: 't', duration: 100000, segments: [] }];
  const clock = (t) => Math.floor(t / 3600) + ':' + String(Math.floor(t % 3600 / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0');
  const lines = [];
  for (let i = 0; i < 70; i++) {
    tapes[0].segments.push({ id: 's-' + i, start: i * 100, end: i * 100 + 100, aparte: i < 65 ? 'viajes-papas' : null });
    lines.push(clock(i * 100 + 5) + ' bote');
    // the hidden ones say it more: they would come first, and fill the 60
    if (i < 65) lines.push(clock(i * 100 + 9) + ' otro bote');
  }
  const index = D.indexText(lines.join('\n'));
  const all = D.search(tapes, () => index, ['bote']);
  expect(all.length).toBe(60);
  expect(all.slice(0, 3).map(r => r.id)).toEqual(['v-s-0', 'v-s-1', 'v-s-2']);
  const hidden = new Set(tapes[0].segments.filter(s => s.aparte).map(s => 'v-' + s.id));
  const shown = D.search(tapes, () => index, ['bote'], (id) => !hidden.has(id));
  expect(shown.map(r => r.id)).toEqual(['v-s-65', 'v-s-66', 'v-s-67', 'v-s-68', 'v-s-69']);
});

test.describe('the server', () => {
  test.describe.configure({ mode: 'serial' });
  /** @type {any} */ let jwks;
  /** @type {any} */ let S;
  const logs = /** @type {string[]} */ ([]);
  test.beforeAll(async () => {
    jwks = await FA.jwksServer([key]);
    const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'family-aparte-'));
    const put = (rel, data) => { const f = path.join(dataDir, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, typeof data === 'string' ? data : JSON.stringify(data, null, 1)); };
    const d = zlib.gzipSync(Buffer.from(JSON.stringify(TREE))).toString('base64');
    put('_household/family_tree_1.json', JSON.stringify({ i: 1, ts: 7, d }));
    put('_household/family_tree.json', JSON.stringify({ v: 2, ts: 7, parts: 1, enc: 'gzip64', len: d.length, people: 2 }));
    put('_recuerdos/videos/cinta-01.json', TAPE);
    put('_recuerdos/transcripts/cinta-01.txt', TRANSCRIPT);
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
    S = { json, close: async () => { await new Promise(r => server.close(r)); fs.rmSync(dataDir, { recursive: true, force: true }); } };
    await json('GET', '/api/me', ADMIN);
    await json('PUT', '/api/family/config', ADMIN, { apps: { recuerdos: true } });
    await json('POST', '/api/family/members', ADMIN, { treeId: 'I1', email: ANA });
    await json('GET', '/api/me', ANA);
  });
  test.afterAll(async () => { await S.close(); await new Promise(r => jwks.server.close(r)); });

  test('the list: every memory (with its group) and the groups there are, with how many', async () => {
    const r = await S.json('GET', R, ANA);
    expect(r.status).toBe(200);
    expect(r.body.memories.map(m => m.id + (m.aparte ? ':' + m.aparte : ''))).toEqual(['v-cinta-01-04', 'v-cinta-01-01', 'v-cinta-01-03:viajes-papas', 'v-cinta-01-02:viajes-papas']);
    expect(r.body.aparte).toEqual([{ id: 'viajes-papas', es: 'viajes de los papás', en: 'parents\' trips', n: 2 }]);
    expect(logs.filter(l => /aparte/.test(l))).toEqual(['[family] recuerdos: videos/cinta-01.json: segment 4 (cinta-01-04): aparte "vacaciones-tios" is not a known group (viajes-papas); ignored, shown as any other moment']);
    // Árbol's "Recuerdos (N)" leads to a person's page, which shows them all: counted
    expect((await S.json('GET', R + '/counts', ANA)).body.tree).toEqual({ I1: 1, I2: 2 });
  });

  test('"Un día como hoy" leaves them out unless ?aparte= turns their group on', async () => {
    // nothing else within 3 days of 7 December: this month's shown one while they are hidden
    let t = (await S.json('GET', R + '/today', ANA)).body;
    expect(t).toMatchObject({ show: true, day: '2026-12-07', mode: 'month', offset: null, more: 0, memory: { id: 'v-cinta-01-01' } });
    for (const q of ['?aparte=otro', '?aparte=', '?aparte=VIAJES-PAPAS', '?aparte=' + 'x'.repeat(300)]) {
      t = (await S.json('GET', R + '/today' + q, ANA)).body;
      expect(t.memory.id, q).toBe('v-cinta-01-01');
    }
    t = (await S.json('GET', R + '/today?aparte=viajes-papas', ANA)).body;
    expect(t).toMatchObject({ show: true, offset: 0, mode: 'day', years: 35, memory: { id: 'v-cinta-01-02', title: 'Los papás pasean por el puerto', place: 'Lisboa' } });
    t = (await S.json('GET', R + '/today?aparte=otro,viajes-papas', ANA)).body;
    expect(t.memory.id).toBe('v-cinta-01-02');
    // the 20th's memory (shown) is near the viewer's 18th
    t = (await S.json('GET', R + '/today?date=2026-12-18', ANA)).body;
    expect(t).toMatchObject({ show: true, mode: 'near', offset: 2, memory: { id: 'v-cinta-01-01' } });
  });

  test('"¿Dónde se dice…?" leaves them out unless ?aparte= turns their group on', async () => {
    let r = await S.json('GET', R + '/dicho?q=bote', ANA);
    expect(r.status).toBe(200);
    expect(r.body.results.map(x => x.id)).toEqual(['v-cinta-01-04']);
    r = await S.json('GET', R + '/dicho?q=bote&aparte=viajes-papas', ANA);
    expect(r.body.results.map(x => x.id).sort()).toEqual(['v-cinta-01-02', 'v-cinta-01-03', 'v-cinta-01-04']);
  });
});
