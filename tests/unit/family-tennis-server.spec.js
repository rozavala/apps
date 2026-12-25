// @ts-check
// vps/family-tennis.js through vps/family-site.js: the family tennis
// tournament's API on zavalaguzman.com. The real handler on a bare http
// server (127.0.0.1, a random port) over a temporary data folder, with
// Cloudflare Access played by tests/helpers/fake-access.js. Who may change
// whose entry (themselves, their own kids, an admin), what only an admin
// does, the checks on every field, the draw, the schedule and the results.
// Every person, email and date of birth is invented.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const zlib = require('zlib');
const FS = require('../../vps/family-site.js');
const access = require('../../vps/cf-access.js');
const FA = require('../helpers/fake-access.js');

const REPO = path.join(__dirname, '..', '..');
const ADMIN = 'organiza@example.com';
const DAD = 'papa.prueba@example.com';      // Pedro (T2): father of Sofía, Nina and Martín
const MOM2 = 'lola.ejemplo@example.com';    // Lola (T5): mother of Tomás and Bruno
const GRAN = 'ana.prueba@example.com';      // Ana (T1): Pedro's mother
const TEEN = 'martin.prueba@example.com';   // Martín (T8): 16, signs in himself
const key = FA.makeKey('k1');

// An invented tree. Ana (T1) -> Pedro (T2) -> Sofía (T3), Nina (T7), Martín (T8). Lola (T5) -> Tomás (T6), Bruno (T4).
const TREE = {
  v: 1, imp: null, cfg: { map: {} },
  P: {
    T1: { g: 'Ana', s: 'Prueba', e: [['BIRT', '10 JAN 1950']], fs: ['F1'] },
    T2: { g: 'Pedro', s: 'Prueba', e: [['BIRT', '4 MAR 1975']], fc: ['F1'], fs: ['F2'] },
    T3: { g: 'Sofía', s: 'Prueba', e: [['BIRT', '12 JUN 2018']], fc: ['F2'] },
    T4: { g: 'Bruno', s: 'Ejemplo', e: [['BIRT', '1 MAR 2021']], fc: ['F3'] },
    T5: { g: 'Lola', s: 'Ejemplo', e: [['BIRT', '4 JUL 1990']], fs: ['F3'] },
    T6: { g: 'Tomás', s: 'Ejemplo', e: [['BIRT', '2 FEB 2016']], fc: ['F3'] },
    T7: { g: 'Nina', s: 'Prueba', e: [['BIRT', '5 MAY 2023']], fc: ['F2'] },
    T8: { g: 'Martín', s: 'Prueba', e: [['BIRT', '1 JAN 2010']], fc: ['F2'] }
  },
  F: { F1: { w: 'T1', c: ['T2'] }, F2: { h: 'T2', c: ['T3', 'T7', 'T8'] }, F3: { w: 'T5', c: ['T6', 'T4'] } }
};

function writeTree(dataDir) {
  const dir = path.join(dataDir, '_household');
  fs.mkdirSync(dir, { recursive: true });
  const d = zlib.gzipSync(Buffer.from(JSON.stringify(TREE))).toString('base64');
  fs.writeFileSync(path.join(dir, 'family_tree_1.json'), JSON.stringify({ i: 1, ts: 1000, d }));
  fs.writeFileSync(path.join(dir, 'family_tree.json'), JSON.stringify({ v: 2, ts: 1000, parts: 1, enc: 'gzip64', len: d.length, people: 8 }));
}

/** @type {any} */ let jwks;
test.beforeAll(async () => { jwks = await FA.jwksServer([key]); });
test.afterAll(async () => { await new Promise(r => jwks.server.close(r)); });

async function start() {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'family-tennis-'));
  writeTree(dataDir);
  const logs = [];
  const clock = { now: new Date('2026-12-01T15:00:00Z') };
  const verifier = access.createVerifier({ team: FA.TEAM, aud: FA.AUD, certsUrl: jwks.url });
  const server = http.createServer(FS.createHandler({ openDoor: true, dataDir, rootDir: REPO, verifier, admins: [ADMIN], log: (m) => logs.push(m), now: () => clock.now }));
  await new Promise(r => server.listen(0, '127.0.0.1', () => r(null)));
  const base = 'http://127.0.0.1:' + /** @type {any} */ (server.address()).port;
  function req(method, url, o = {}) {
    const headers = {};
    if (o.as) headers['cf-access-jwt-assertion'] = FA.sign(key, { email: o.as });
    let body = o.body;
    if (body !== undefined) { body = JSON.stringify(body); headers['content-type'] = 'application/json'; }
    return fetch(base + url, { method, headers, body });
  }
  const json = async (method, url, o) => { const r = await req(method, url, o); return { status: r.status, body: await r.json() }; };
  const close = async () => { await new Promise(r => server.close(r)); fs.rmSync(dataDir, { recursive: true, force: true }); };
  return { dataDir, logs, clock, req, json, close };
}

const SETTINGS = {
  name: 'Campeonato de prueba', place: 'Un lago', first: '2026-12-27', last: '2027-01-01', courts: 1,
  windows: [{ from: '10:00', to: '13:30' }, { from: '17:00', to: '20:30' }],
  cats: { adult: { minutes: 45, format: 'Un set a 6', third: false }, kid: { minutes: 25, format: 'Un set a 4', third: true } },
  minKidAge: 4, adultAge: 18, finalsDays: 1
};

test.describe('Tenis on the family site', () => {
  test.describe.configure({ mode: 'serial' });
  /** @type {any} */ let S;
  const ids = /** @type {Record<string, string>} */ ({});
  const T = '/api/family/tenis';
  const view = async (as) => (await S.json('GET', T, { as })).body.view;
  const put = (as, id, body) => S.json('PUT', T + '/2026/players/' + id, { as, body });
  const draw = (as, cat, body) => S.json('POST', T + '/2026/draw/' + cat, { as, body });

  test.beforeAll(async () => {
    S = await start();
    await S.json('GET', '/api/me', { as: ADMIN });
    const add = async (body) => (await S.json('POST', '/api/family/members', { as: ADMIN, body })).body.id;
    ids.ana = await add({ treeId: 'T1', email: GRAN });
    ids.pedro = await add({ treeId: 'T2', email: DAD });
    ids.sofia = await add({ treeId: 'T3' });
    ids.bruno = await add({ treeId: 'T4' });
    ids.lola = await add({ treeId: 'T5', email: MOM2 });
    ids.tomas = await add({ treeId: 'T6' });
    ids.nina = await add({ treeId: 'T7' });
    ids.martin = await add({ treeId: 'T8', email: TEEN });
    ids.sinfecha = await add({ name: 'Primo sin fecha' });
    for (const e of [GRAN, DAD, MOM2, TEEN]) await S.json('GET', '/api/me', { as: e });
    ids.admin = (await S.json('GET', '/api/me', { as: ADMIN })).body.id;
  });
  test.afterAll(async () => { await S.close(); });

  test('while the app is off there is no tournament at all', async () => {
    for (const [m, u] of [['GET', T], ['GET', T + '/next'], ['PUT', T + '/2026/settings']]) {
      expect((await S.req(m, u, { as: ADMIN, body: m === 'PUT' ? SETTINGS : undefined })).status, u).toBe(404);
    }
    expect((await S.req('GET', '/tenis.html', { as: DAD })).status).toBe(404);
    expect((await S.req('GET', '/js/tenis.js', { as: DAD })).status).toBe(404);
    expect((await S.req('GET', '/css/tenis.css', { as: DAD })).status).toBe(404);
    const cfg = (await S.json('GET', '/api/family/config', { as: DAD })).body;
    expect(cfg.apps.find(a => a.id === 'tenis')).toMatchObject({ page: 'tenis.html', enabled: false });
    expect((await S.req('PUT', '/api/family/config', { as: ADMIN, body: { apps: { tenis: true } } })).status).toBe(200);
    expect((await S.req('GET', '/tenis.html', { as: DAD })).status).toBe(200);
    expect((await S.req('GET', '/js/tenis-engine.js', { as: DAD })).status).toBe(200);
    expect((await S.json('GET', T, { as: DAD })).body).toEqual({ editions: [], current: null, view: null });
  });

  test('only an admin sets the tournament up, and every setting is checked', async () => {
    expect((await S.req('PUT', T + '/2026/settings', { as: DAD, body: SETTINGS })).status).toBe(403);
    const bad = [
      { first: '2026-12-27' },                                     // no last day
      Object.assign({}, SETTINGS, { first: '2026-12-32' }),
      Object.assign({}, SETTINGS, { last: '2026-12-20' }),
      Object.assign({}, SETTINGS, { last: '2027-02-20' }),
      Object.assign({}, SETTINGS, { courts: 0 }),
      Object.assign({}, SETTINGS, { windows: [] }),
      Object.assign({}, SETTINGS, { windows: [{ from: '10:00', to: '09:00' }] }),
      Object.assign({}, SETTINGS, { windows: [{ from: '10:00', to: '13:00' }, { from: '12:00', to: '14:00' }] }),
      Object.assign({}, SETTINGS, { cats: { adult: { minutes: 5 } } }),
      Object.assign({}, SETTINGS, { minKidAge: 20 }),
      Object.assign({}, SETTINGS, { name: '   ' }),
      [1]
    ];
    for (const b of bad) expect((await S.req('PUT', T + '/2026/settings', { as: ADMIN, body: b })).status, JSON.stringify(b)).toBe(400);
    expect((await S.req('PUT', T + '/26/settings', { as: ADMIN, body: SETTINGS })).status).toBe(404);
    expect((await S.req('PUT', T + '/../settings', { as: ADMIN, body: SETTINGS })).status).toBe(404);
    expect(fs.existsSync(path.join(S.dataDir, '_tenis'))).toBe(false);
    const r = await S.json('PUT', T + '/2026/settings', { as: ADMIN, body: Object.assign({}, SETTINGS, { name: '  Campeonato \n de prueba ', extra: 1 }) });
    expect(r.status).toBe(200);
    expect(r.body.settings).toEqual(Object.assign({}, SETTINGS, { name: 'Campeonato de prueba' }));
    expect(r.body.days).toEqual(['2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01']);
    expect(fs.existsSync(path.join(S.dataDir, '_tenis', '2026.json'))).toBe(true);
    expect((await S.json('GET', T, { as: DAD })).body).toMatchObject({ editions: ['2026'], current: '2026' });
  });

  test('everyone on the roster is a player; the category comes from the age on the first day', async () => {
    const v = await view(DAD);
    const by = Object.fromEntries(v.players.map(p => [p.id, p]));
    expect(v.players).toHaveLength(10);
    expect(by[ids.sofia]).toMatchObject({ name: 'Sofía Prueba', cat: 'kid', age: 8, status: 'maybe', level: null, away: [], note: '' });
    expect(by[ids.bruno]).toMatchObject({ cat: 'kid', age: 5 });
    expect(by[ids.nina]).toMatchObject({ cat: 'young', age: 3 });
    expect(by[ids.martin]).toMatchObject({ cat: 'kid', age: 16 });
    expect(by[ids.pedro]).toMatchObject({ cat: 'adult' });
    expect(by[ids.pedro].age).toBeUndefined();          // adults' ages only for admins
    expect(by[ids.sinfecha].cat).toBe('unknown');
    expect(by[ids.admin].cat).toBe('unknown');
    expect(v.counts).toEqual({ adult: { yes: 0, no: 0, maybe: 3 }, kid: { yes: 0, no: 0, maybe: 4 }, young: 1, unknown: 2, none: 0 });
    // who Pedro may change: himself and his kids under 18 (Martín signs in, but is 16)
    expect(v.players.filter(p => p.edit).map(p => p.id).sort()).toEqual([ids.pedro, ids.sofia, ids.nina, ids.martin].sort());
    expect(v.players.filter(p => p.kid).map(p => p.id).sort()).toEqual([ids.sofia, ids.nina, ids.martin].sort());
    // before the draw is published nobody but an admin sees a draw
    expect(v.draw).toBeNull();
    expect(v.matches).toEqual([]);
    expect(JSON.stringify(v)).not.toContain('@');
  });

  test('a player changes their own entry and their own kids\'; nobody else\'s', async () => {
    let r = await put(DAD, ids.pedro, { status: 'yes', level: 3, away: ['2026-12-28'], note: '  Llego   tarde el 28 ' });
    expect(r.status).toBe(200);
    expect(r.body.players.find(p => p.id === ids.pedro)).toMatchObject({ status: 'yes', level: 3, away: ['2026-12-28'], note: 'Llego tarde el 28' });
    r = await put(DAD, ids.sofia, { status: 'yes', level: 2 });
    expect(r.status).toBe(200);
    // someone else's kid: 403
    expect((await put(DAD, ids.tomas, { status: 'yes' })).status).toBe(403);
    expect((await put(MOM2, ids.sofia, { status: 'no' })).status).toBe(403);
    // her own kid: yes
    expect((await put(MOM2, ids.tomas, { status: 'yes', level: 4 })).status).toBe(200);
    // a grandparent is not a parent of the grandchildren; and her grown son signs in for himself
    expect((await put(GRAN, ids.sofia, { level: 5 })).status).toBe(403);
    expect((await put(GRAN, ids.pedro, { level: 5 })).status).toBe(403);
    // the teenager: himself, not his siblings
    expect((await put(TEEN, ids.martin, { status: 'yes', level: 4 })).status).toBe(200);
    expect((await put(TEEN, ids.bruno, { status: 'yes' })).status).toBe(403);
    // the category is an admin's
    expect((await put(DAD, ids.nina, { cat: 'kid' })).status).toBe(403);
    // a member who is not there
    expect((await put(DAD, 'p000000000000', { status: 'yes' })).status).toBe(404);
    expect((await put(DAD, 'nope', { status: 'yes' })).status).toBe(404);
    const v = await view(DAD);
    expect(v.players.find(p => p.id === ids.tomas)).toMatchObject({ status: 'yes', level: 4 });
    expect(v.players.find(p => p.id === ids.sofia)).toMatchObject({ status: 'yes', level: 2 });
  });

  test('every field is checked', async () => {
    const bad = [
      { status: 'quizás' }, { level: 0 }, { level: 6 }, { level: 2.5 }, { level: '3' },
      { away: ['2026-12-26'] }, { away: '2026-12-28' }, { away: ['2026-12-28', 'x'] },
      { note: 5 }, { note: 'x'.repeat(501) }, { cat: 'kid' }
    ];
    for (const b of bad) expect((await put(MOM2, ids.bruno, b)).status, JSON.stringify(b)).toBe(b.cat ? 403 : 400);
    expect((await S.req('PUT', T + '/2026/players/' + ids.bruno, { as: MOM2, body: [1] })).status).toBe(400);
    const ok = await put(MOM2, ids.bruno, { status: 'yes', level: 1, away: ['2026-12-29', '2026-12-29'], note: 'x'.repeat(200) });
    expect(ok.status).toBe(200);
    const b = ok.body.players.find(p => p.id === ids.bruno);
    expect(b.away).toEqual(['2026-12-29']);
    expect(b.note).toHaveLength(140);
    // level null: not known yet
    expect((await put(MOM2, ids.bruno, { level: null })).body.players.find(p => p.id === ids.bruno).level).toBeNull();
    await put(MOM2, ids.bruno, { level: 1 });
  });

  test('an admin changes anyone\'s entry and picks a category; the rest is admin-only too', async () => {
    let r = await put(ADMIN, ids.nina, { cat: 'kid', status: 'yes', level: 1 });
    expect(r.status).toBe(200);
    expect(r.body.players.find(p => p.id === ids.nina)).toMatchObject({ cat: 'kid', auto: false, age: 3 });
    expect((await put(ADMIN, ids.nina, { cat: 'grande' })).status).toBe(400);
    for (const [who, cat, lv] of [[ids.admin, 'adult', 4], [ids.sinfecha, 'adult', 2], [ids.ana, null, 1], [ids.lola, null, 5]]) {
      expect((await put(ADMIN, who, Object.assign({ status: 'yes', level: lv }, cat ? { cat } : {}))).status).toBe(200);
    }
    // adults: Pedro 3, organizer 4, primo 2, Ana 1, Lola 5 (5 players); kids: Sofía 2, Tomás 4, Martín 4, Bruno 1, Nina 1 (5)
    const v = await view(ADMIN);
    expect(v.counts.adult).toEqual({ yes: 5, no: 0, maybe: 0 });
    expect(v.counts.kid).toEqual({ yes: 5, no: 0, maybe: 0 });
    expect(v.players.find(p => p.id === ids.pedro).age).toBe(51);
    // admin-only, for everyone else
    for (const as of [DAD, MOM2, TEEN]) {
      expect((await S.req('PUT', T + '/2026/settings', { as, body: { name: 'X' } })).status).toBe(403);
      expect((await draw(as, 'kid', { op: 'pairs' })).status).toBe(403);
      expect((await S.req('POST', T + '/2026/schedule', { as, body: { op: 'make' } })).status).toBe(403);
      expect((await S.req('PUT', T + '/2026/matches/Ng1m1', { as, body: { day: '2026-12-27', start: '10:00' } })).status).toBe(403);
      expect((await S.req('PUT', T + '/2026/publish', { as, body: { published: true } })).status).toBe(403);
    }
  });

  test('the draw: balanced pairs, siblings apart, the player left over, locks and swaps', async () => {
    let r = await draw(ADMIN, 'kid', { op: 'pairs', seed: 'prueba' });
    expect(r.status).toBe(200);
    let d = r.body.draw.kid;
    expect(d.avoidSib).toBe(true);           // on by default for kids
    expect(d.pairs).toHaveLength(2);
    expect(d.left).not.toBeNull();
    expect(d.pairs.some(p => p.sib)).toBe(false);
    expect(d.pairs.map(p => p.id)).toEqual(['N1', 'N2']);
    const same = await draw(ADMIN, 'kid', { op: 'pairs', seed: 'prueba' });
    expect(same.body.draw.kid.pairs).toEqual(d.pairs);
    // the organizer names who is left over
    r = await draw(ADMIN, 'kid', { op: 'pairs', seed: 'prueba', left: ids.nina });
    d = r.body.draw.kid;
    expect(d.left).toBe(ids.nina);
    expect((await draw(ADMIN, 'kid', { op: 'pairs', left: 'p000000000000' })).status).toBe(400);
    // groups need the player left over settled
    expect((await draw(ADMIN, 'kid', { op: 'groups' })).status).toBe(409);
    // a partner from the roster for her (here, her dad)
    expect((await draw(ADMIN, 'kid', { op: 'partner', partner: ids.sofia })).status).toBe(400);   // already in this draw
    r = await draw(ADMIN, 'kid', { op: 'partner', partner: ids.pedro });
    expect(r.status).toBe(200);
    d = r.body.draw.kid;
    expect(d.left).toBeNull();
    const nina = d.pairs.find(p => p.p.includes(ids.nina));
    expect(nina).toMatchObject({ lock: true, extra: ids.pedro });
    // regenerating keeps the locked pair
    r = await draw(ADMIN, 'kid', { op: 'pairs', seed: 'otra' });
    expect(r.body.draw.kid.pairs.find(p => p.p.includes(ids.nina))).toMatchObject({ lock: true, extra: ids.pedro });
    expect(r.body.draw.kid.pairs).toHaveLength(3);
    // swap two players of unlocked pairs; a locked pair does not swap
    d = r.body.draw.kid;
    const free = d.pairs.filter(p => !p.lock);
    const [x, y] = [free[0].p[1], free[1].p[1]];
    r = await draw(ADMIN, 'kid', { op: 'swap', a: x, b: y });
    expect(r.status).toBe(200);
    const after = r.body.draw.kid.pairs;
    expect(after.find(p => p.p.includes(x)).p).toContain(free[1].p[0]);
    expect((await draw(ADMIN, 'kid', { op: 'swap', a: x, b: ids.nina })).status).toBe(409);
    expect((await draw(ADMIN, 'kid', { op: 'swap', a: x, b: 'p000000000000' })).status).toBe(400);
    // lock / unlock
    const team = after.find(p => !p.lock).id;
    expect((await draw(ADMIN, 'kid', { op: 'lock', team, lock: true })).body.draw.kid.pairs.find(p => p.id === team).lock).toBe(true);
    expect((await draw(ADMIN, 'kid', { op: 'lock', team, lock: false })).status).toBe(200);
    expect((await draw(ADMIN, 'kid', { op: 'nope' })).status).toBe(400);
    expect((await draw(ADMIN, 'mixed', { op: 'pairs' })).status).toBe(404);

    // adults: five players, one sits out
    r = await draw(ADMIN, 'adult', { op: 'pairs', seed: 'a' });
    d = r.body.draw.adult;
    expect(d.avoidSib).toBe(false);
    expect(d.pairs).toHaveLength(2);
    const left = d.left;
    expect((await draw(ADMIN, 'adult', { op: 'sit', player: ids.pedro === left ? ids.lola : ids.pedro })).status).toBe(400);
    r = await draw(ADMIN, 'adult', { op: 'sit', player: left });
    expect(r.body.draw.adult).toMatchObject({ left: null, out: [left] });
    // and plays again
    r = await draw(ADMIN, 'adult', { op: 'back', player: left });
    expect(r.body.draw.adult).toMatchObject({ left, out: [] });
    r = await draw(ADMIN, 'adult', { op: 'sit', player: left });
    // a regenerated draw leaves them out
    r = await draw(ADMIN, 'adult', { op: 'pairs', seed: 'b' });
    expect(r.body.draw.adult.out).toEqual([left]);
    expect(r.body.draw.adult.left).toBeNull();
    expect(r.body.draw.adult.pairs.flatMap(p => p.p)).not.toContain(left);
  });

  test('groups and the schedule; published, everyone sees them', async () => {
    let r = await draw(ADMIN, 'kid', { op: 'groups' });
    expect(r.status).toBe(200);
    expect(r.body.draw.kid.groups).toHaveLength(1);
    // three teams: a group of three and a final
    expect(r.body.matches.filter(m => m.cat === 'kid').map(m => m.stage)).toEqual(['group', 'group', 'group', 'final']);
    expect((await draw(ADMIN, 'kid', { op: 'groups', count: 2 })).status).toBe(400);
    r = await draw(ADMIN, 'adult', { op: 'groups' });
    // two teams: just a final
    expect(r.body.matches.filter(m => m.cat === 'adult').map(m => [m.id, m.stage])).toEqual([['Af', 'final']]);
    r = await S.json('POST', T + '/2026/schedule', { as: ADMIN, body: { op: 'make' } });
    expect(r.status).toBe(200);
    expect(r.body.sched.unplaced).toEqual([]);
    expect(r.body.matches.every(m => m.day && m.start)).toBe(true);
    // Pedro said he cannot play on the 28th: not that day
    for (const m of r.body.matches) if (m.t && r.body.draw.kid.pairs.concat(r.body.draw.adult.pairs).filter(p => m.t.includes(p.id)).some(p => p.p.includes(ids.pedro))) expect(m.day).not.toBe('2026-12-28');
    expect((await S.req('POST', T + '/2026/schedule', { as: ADMIN, body: { op: 'other' } })).status).toBe(400);
    // not published yet: a player sees no draw, and cannot enter a result
    expect((await view(DAD)).draw).toBeNull();
    expect((await S.req('PUT', T + '/2026/score/Ng1m1', { as: DAD, body: { sets: [[4, 1]] } })).status).toBe(403);
    expect((await S.req('PUT', T + '/2026/publish', { as: ADMIN, body: { published: 'yes' } })).status).toBe(400);
    r = await S.json('PUT', T + '/2026/publish', { as: ADMIN, body: { published: true } });
    expect(r.body.published).toBe(true);
    const v = await view(MOM2);
    expect(v.draw.kid.pairs).toHaveLength(3);
    expect(v.matches).toHaveLength(5);
    expect(v.matches[0].pin).toBeUndefined();        // admin details stay with admins
    expect(v.sched).toBeUndefined();
  });

  test('an admin moves a match; never onto another one', async () => {
    const v = await view(ADMIN);
    const [a, b] = v.matches.filter(m => m.stage === 'group');
    let r = await S.json('PUT', T + '/2026/matches/' + a.id, { as: ADMIN, body: { day: b.day, start: b.start } });
    expect(r.status).toBe(409);
    expect((await S.req('PUT', T + '/2026/matches/' + a.id, { as: ADMIN, body: { day: '2027-01-05', start: '10:00' } })).status).toBe(400);
    expect((await S.req('PUT', T + '/2026/matches/' + a.id, { as: ADMIN, body: { day: '2026-12-31', start: '25:00' } })).status).toBe(400);
    expect((await S.req('PUT', T + '/2026/matches/Zz9', { as: ADMIN, body: { day: null } })).status).toBe(404);
    r = await S.json('PUT', T + '/2026/matches/' + a.id, { as: ADMIN, body: { day: '2026-12-31', start: '08:15' } });
    expect(r.status).toBe(200);
    expect(r.body.matches.find(m => m.id === a.id)).toMatchObject({ day: '2026-12-31', start: '08:15', pin: true });
    // a new schedule keeps it where the admin put it
    r = await S.json('POST', T + '/2026/schedule', { as: ADMIN, body: { op: 'make' } });
    expect(r.body.matches.find(m => m.id === a.id)).toMatchObject({ day: '2026-12-31', start: '08:15' });
  });

  test('results: an admin or a player in that match; the final fills in when the group is done', async () => {
    let v = await view(ADMIN);
    const teamOf = (pid) => v.draw.kid.pairs.find(p => p.p.includes(pid));
    const groupMs = v.matches.filter(m => m.cat === 'kid' && m.stage === 'group');
    // Martín plays in two of the three group matches; Lola in none
    const mine = groupMs.find(m => m.t.includes(teamOf(ids.martin).id));
    const notMine = groupMs.find(m => !m.t.includes(teamOf(ids.martin).id));
    expect((await S.req('PUT', T + '/2026/score/' + mine.id, { as: GRAN, body: { sets: [[4, 1]] } })).status).toBe(403);
    expect((await S.req('PUT', T + '/2026/score/' + notMine.id, { as: TEEN, body: { sets: [[4, 1]] } })).status).toBe(403);
    for (const bad of [[[4, 4]], [], [[4, 1], [1, 4]], [[40, 1]], 'x']) {
      expect((await S.req('PUT', T + '/2026/score/' + mine.id, { as: TEEN, body: { sets: bad } })).status, JSON.stringify(bad)).toBe(400);
    }
    // the final's teams are not known yet
    expect((await S.req('PUT', T + '/2026/score/Nf', { as: ADMIN, body: { sets: [[4, 1]] } })).status).toBe(409);
    let r = await S.json('PUT', T + '/2026/score/' + mine.id, { as: TEEN, body: { sets: [[4, 2]] } });
    expect(r.status).toBe(200);
    expect(r.body.matches.find(m => m.id === mine.id).score).toEqual({ sets: [[4, 2]] });
    // Pedro plays as Nina's partner, so he may enter results of her matches
    const ninas = groupMs.filter(m => m.t.includes(teamOf(ids.nina).id) && m.id !== mine.id);
    for (const m of ninas) expect((await S.req('PUT', T + '/2026/score/' + m.id, { as: DAD, body: { sets: [[1, 4]] } })).status).toBe(200);
    for (const m of groupMs) if (m.id !== mine.id && !ninas.includes(m)) await S.req('PUT', T + '/2026/score/' + m.id, { as: ADMIN, body: { sets: [[4, 3]] } });
    v = await view(DAD);
    const fin = v.matches.find(m => m.id === 'Nf');
    expect(fin.t).toEqual([v.tables.kid[0][0].team, v.tables.kid[0][1].team]);
    expect(v.tables.kid[0]).toHaveLength(3);
    // the final's result, then a group result can no longer change underneath it
    r = await S.json('PUT', T + '/2026/score/Nf', { as: ADMIN, body: { sets: [[4, 0]] } });
    expect(r.status).toBe(200);
    expect((await S.req('PUT', T + '/2026/score/' + mine.id, { as: TEEN, body: { sets: [[1, 4]] } })).status).toBe(409);
    // pairs cannot be redone over results
    expect((await draw(ADMIN, 'kid', { op: 'pairs' })).status).toBe(409);
    expect((await draw(ADMIN, 'kid', { op: 'groups' })).status).toBe(409);
    // the admin clears the final, then the group result can change
    expect((await S.req('PUT', T + '/2026/score/Nf', { as: ADMIN, body: { sets: null } })).status).toBe(200);
    expect((await S.req('PUT', T + '/2026/score/' + mine.id, { as: TEEN, body: { sets: [[1, 4]] } })).status).toBe(200);
  });

  test('the hub\'s card: from 14 days before to the last day; the next match once published', async () => {
    S.clock.now = new Date('2026-12-01T15:00:00Z');
    expect((await S.json('GET', T + '/next', { as: DAD })).body).toEqual({ show: false });
    S.clock.now = new Date('2026-12-14T15:00:00Z');
    let n = (await S.json('GET', T + '/next', { as: DAD })).body;
    expect(n).toMatchObject({ show: true, name: 'Campeonato de prueba', first: '2026-12-27', last: '2027-01-01', published: true, mine: { status: 'yes', level: 3, cat: 'adult' } });
    expect(n.next).toMatchObject({ day: '2027-01-01', teams: expect.any(Array) });
    // during the tournament, after the last day: gone
    S.clock.now = new Date('2027-01-02T15:00:00Z');
    expect((await S.json('GET', T + '/next', { as: DAD })).body.show).toBe(false);
    await S.req('PUT', T + '/2026/publish', { as: ADMIN, body: { published: false } });
    S.clock.now = new Date('2026-12-20T15:00:00Z');
    n = (await S.json('GET', T + '/next', { as: DAD })).body;
    expect(n).toMatchObject({ show: true, published: false, next: null });
  });

  test('a history of each write, and logs with ids only', async () => {
    const h = path.join(S.dataDir, '.history', '_tenis', '2026');
    const files = fs.readdirSync(h);
    expect(files.length).toBeGreaterThan(5);
    expect(files.length).toBeLessThanOrEqual(30);
    const doc = JSON.parse(fs.readFileSync(path.join(S.dataDir, '_tenis', '2026.json'), 'utf8'));
    expect(doc).toMatchObject({ v: 1, id: '2026', published: false });
    expect(doc.players[ids.sofia]).toMatchObject({ status: 'yes', level: 2, by: ids.pedro });
    const all = S.logs.join('\n');
    expect(all).toContain('tenis 2026');
    expect(all).not.toContain('@');
    expect(all).not.toContain('Sofía');
  });

  test('a new year is a new tournament; the old one stays', async () => {
    const r = await S.json('PUT', T + '/2027/settings', { as: ADMIN, body: Object.assign({}, SETTINGS, { name: 'El siguiente', first: '2027-12-27', last: '2028-01-01' }) });
    expect(r.status).toBe(200);
    expect(r.body.players.every(p => p.status === 'maybe')).toBe(true);
    const all = (await S.json('GET', T, { as: DAD })).body;
    expect(all).toMatchObject({ editions: ['2026', '2027'], current: '2027' });
    const old = (await S.json('GET', T + '/2026', { as: DAD })).body;
    expect(old.view.settings.name).toBe('Campeonato de prueba');
    expect((await S.req('GET', T + '/2019', { as: DAD })).status).toBe(404);
  });
});

test('the household server never loads the tournament', () => {
  const src = fs.readFileSync(path.join(REPO, 'vps', 'server.js'), 'utf8');
  const household = src.slice(src.indexOf('function startHousehold'));
  expect(household).not.toMatch(/tenn|tenis/i);
  expect(src).not.toMatch(/family-tennis/);
});
