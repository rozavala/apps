// @ts-check
// Guests ("invitados") on the family roster (vps/family-site.js membersStore,
// /api/family/people, /api/family/members), who may act for a guest
// (vps/family-kin.js: their host, not the host's host), and guests in Navidad
// (roles, who brings what), Tenis (a category set by the organizer) and the
// songbook's birthday song (the family's only). The real handler on a bare
// http server (127.0.0.1, a random port) over a temporary data folder, with
// Cloudflare Access played by tests/helpers/fake-access.js. Every person,
// email and date is invented.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const zlib = require('zlib');
const FS = require('../../vps/family-site.js');
const kin = require('../../vps/family-kin.js');
const access = require('../../vps/cf-access.js');
const FA = require('../helpers/fake-access.js');

const REPO = path.join(__dirname, '..', '..');
const ADMIN = 'organiza@example.com';
const DAD = 'pedro.prueba@example.com';      // Pedro (T2), of the family: hosts the cousin Raúl
const COUSIN = 'raul.invitado@example.com';  // Raúl (T10), a guest who signs in: hosts his sons
const key = FA.makeKey('guests');

// An invented tree: Pedro (T2) and his daughter Sofía (T3); Raúl (T10), a cousin from
// another branch, is in the tree too; his sons are not. Today is Sofía's and Raúl's birthday.
const TREE = {
  v: 1, imp: null, cfg: { map: {} },
  P: {
    T2: { g: 'Pedro', s: 'Prueba', e: [['BIRT', '4 MAR 1980']], fs: ['F2'] },
    T3: { g: 'Sofía', s: 'Prueba', e: [['BIRT', '5 DEC 2017']], fc: ['F2'] },
    T10: { g: 'Raúl', s: 'Visita', e: [['BIRT', '5 DEC 1982']] }
  },
  F: { F2: { h: 'T2', c: ['T3'] } }
};

function writeTree(dataDir) {
  const dir = path.join(dataDir, '_household');
  fs.mkdirSync(dir, { recursive: true });
  const d = zlib.gzipSync(Buffer.from(JSON.stringify(TREE))).toString('base64');
  fs.writeFileSync(path.join(dir, 'family_tree_1.json'), JSON.stringify({ i: 1, ts: 1000, d }));
  fs.writeFileSync(path.join(dir, 'family_tree.json'), JSON.stringify({ v: 2, ts: 1000, parts: 1, enc: 'gzip64', len: d.length, people: 3 }));
}

/** @type {any} */ let jwks;
test.beforeAll(async () => { jwks = await FA.jwksServer([key]); });
test.afterAll(async () => { await new Promise(r => jwks.server.close(r)); });

async function start() {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'family-guests-'));
  writeTree(dataDir);
  const logs = [];
  const clock = { now: new Date('2026-12-05T18:00:00Z') };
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
  return { dataDir, logs, req, json, close };
}

const ID = (n) => 'p' + String(n).repeat(12).slice(0, 12);

test.describe('membersStore: guest and host', () => {
  /** @type {string} */ let dir;
  test.beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'family-guests-store-')); });
  test.afterEach(() => { fs.rmSync(dir, { recursive: true, force: true }); });

  test('a hand-written file is read back: guest only when true, a host only on a guest, on the roster and not themselves', () => {
    const [fam, cousin, kid1, kid2, kid3, kid4, kid5, notGuest] = [1, 2, 3, 4, 5, 6, 7, 8].map(ID);
    const signsIn = 'pabcdefabcdef';
    fs.writeFileSync(path.join(dir, '_members.json'), JSON.stringify({ v: 1, members: {
      [fam]: { name: 'Tía Prueba', createdAt: 'x' },
      [cousin]: { name: 'Raúl Visita', guest: true, host: fam },
      [kid1]: { name: 'Hijo Uno', guest: true, host: cousin },       // a guest hosting a guest: fine
      [kid2]: { name: 'Hijo Dos', guest: true, host: ID(9) },        // nobody: dropped
      [kid3]: { name: 'Hijo Tres', guest: true, host: kid3 },        // themselves: dropped
      [kid4]: { name: 'Hijo Cuatro', guest: 'yes', host: fam },      // not true: no guest, no host
      [kid5]: { name: 'Hijo Cinco', guest: true, host: signsIn },    // someone who signs in
      [notGuest]: { name: 'Prima', host: fam },                      // a host only on a guest
      'nope': { name: 'Bad id', guest: true }
    } }));
    const m = FS.membersStore(dir, (id) => id === signsIn);
    expect(m.get(fam)).toEqual({ name: 'Tía Prueba', createdAt: 'x' });
    expect(m.get(cousin)).toMatchObject({ guest: true, host: fam });
    expect(m.get(kid1)).toMatchObject({ guest: true, host: cousin });
    expect(m.get(kid2)).toEqual({ name: 'Hijo Dos', createdAt: '', guest: true });
    expect(m.get(kid3)).toEqual({ name: 'Hijo Tres', createdAt: '', guest: true });
    expect(m.get(kid4)).toEqual({ name: 'Hijo Cuatro', createdAt: '' });
    expect(m.get(kid5)).toMatchObject({ guest: true, host: signsIn });
    expect(m.get(notGuest)).toEqual({ name: 'Prima', createdAt: '' });
    expect(m.count()).toBe(8);
  });

  test('put normalizes the same way; dropping a host leaves their guests without one', () => {
    const [fam, cousin, kid] = [1, 2, 3].map(ID);
    const m = FS.membersStore(dir);
    m.put(fam, { name: 'Tía Prueba', createdAt: 'x', guest: false, host: cousin, extra: 1 });
    expect(m.get(fam)).toEqual({ name: 'Tía Prueba', createdAt: 'x' });
    m.put(cousin, { name: 'Raúl', createdAt: 'x', guest: true, host: cousin });
    expect(m.get(cousin)).toEqual({ name: 'Raúl', createdAt: 'x', guest: true });
    m.put(cousin, { name: 'Raúl', createdAt: 'x', guest: true, host: fam });
    m.put(kid, { name: 'Hijo', createdAt: 'x', guest: true, host: cousin });
    expect(m.get(kid).host).toBe(cousin);
    m.drop(cousin);
    expect(m.get(kid)).toEqual({ name: 'Hijo', createdAt: 'x', guest: true });
    const disk = JSON.parse(fs.readFileSync(path.join(dir, '_members.json'), 'utf8'));
    expect(disk.members[kid].host).toBeUndefined();
  });
});

test.describe('kin: the host acts for their guests', () => {
  const P = (o) => Object.assign({ treeId: null, parents: [], signsIn: false, age: null }, o);
  test('a guest\'s host may act for them like a parent; the host\'s host may not', () => {
    const people = [
      P({ id: 'tia' }),
      P({ id: 'raul', guest: true, host: 'tia', signsIn: true }),
      P({ id: 'hijo', guest: true, host: 'raul' }),
      P({ id: 'grande', guest: true, host: 'raul', signsIn: true, age: 30 }),
      P({ id: 'chico', guest: true, host: 'raul', signsIn: true, age: 12 }),
      P({ id: 'nohost', host: 'raul' }),                       // a host on someone not a guest counts for nothing
      P({ id: 'sofia', treeId: 'T3', parents: ['T2'] })
    ];
    expect([...kin.ownAndKids({ id: 'raul' }, people)].sort()).toEqual(['chico', 'hijo', 'raul']);
    expect([...kin.ownAndKids({ id: 'tia' }, people)].sort()).toEqual(['tia']);   // not her guest's guests, nor her guest who signs in
    expect([...kin.ownAndKids({ id: 'pedro', treeId: 'T2' }, people)].sort()).toEqual(['sofia']);   // the tree rule as before
  });
});

test.describe('guests on the family site', () => {
  test.describe.configure({ mode: 'serial' });
  /** @type {any} */ let S;
  const ids = /** @type {Record<string, string>} */ ({});
  const people = async (as) => (await S.json('GET', '/api/family/people', { as })).body.people;

  test.beforeAll(async () => {
    S = await start();
    await S.json('GET', '/api/me', { as: ADMIN });
    const add = async (body) => (await S.json('POST', '/api/family/members', { as: ADMIN, body })).body.id;
    ids.pedro = await add({ treeId: 'T2', email: DAD });
    ids.sofia = await add({ treeId: 'T3' });
    await S.json('GET', '/api/me', { as: DAD });
    ids.admin = (await S.json('GET', '/api/me', { as: ADMIN })).body.id;
  });
  test.afterAll(async () => { await S.close(); });

  test('an admin adds guests with a host; the roster marks them and lists them after the family', async () => {
    let r = await S.json('POST', '/api/family/members', { as: ADMIN, body: { treeId: 'T10', email: COUSIN, guest: true, host: ids.pedro } });
    expect(r.status).toBe(200);
    ids.raul = r.body.id;
    r = await S.json('POST', '/api/family/members', { as: ADMIN, body: { name: 'Bruno Visita', nick: 'Brunito', guest: true, host: ids.raul } });
    ids.bruno = r.body.id;
    r = await S.json('POST', '/api/family/members', { as: ADMIN, body: { name: 'Andrés Visita', guest: true, host: ids.raul } });
    ids.andres = r.body.id;
    const list = await people(DAD);
    expect(list.map(p => p.name)).toEqual(['Organiza', 'Pedro Prueba', 'Sofía Prueba', 'Andrés Visita', 'Bruno Visita', 'Raúl Visita']);
    const by = Object.fromEntries(list.map(p => [p.id, p]));
    expect(by[ids.bruno]).toEqual({ id: ids.bruno, name: 'Bruno Visita', signsIn: false, nick: 'Brunito', guest: true, host: ids.raul });
    expect(by[ids.raul]).toMatchObject({ guest: true, host: ids.pedro, treeId: 'T10', birthday: { m: 12, d: 5, y: 1982 } });
    expect(by[ids.pedro].guest).toBeUndefined();
    expect(by[ids.pedro].host).toBeUndefined();
    expect(JSON.parse(fs.readFileSync(path.join(S.dataDir, '_members.json'), 'utf8')).members[ids.bruno]).toMatchObject({ guest: true, host: ids.raul });
  });

  test('a bad guest or host is refused, and back to the family drops the host', async () => {
    const put = (id, body) => S.json('PUT', '/api/family/members/' + id, { as: ADMIN, body });
    expect((await put(ids.bruno, { host: ids.bruno })).status).toBe(400);
    expect((await put(ids.bruno, { host: 'p999999999999' })).status).toBe(400);
    expect((await put(ids.bruno, { host: '../x' })).status).toBe(400);
    expect((await put(ids.bruno, { guest: 'yes' })).status).toBe(400);
    expect((await put(ids.sofia, { host: ids.pedro })).status).toBe(400);   // only a guest has a host
    expect((await S.req('PUT', '/api/family/members/' + ids.bruno, { as: DAD, body: { guest: false } })).status).toBe(403);
    // someone who signs in may host (they need no member entry of their own)
    expect((await put(ids.andres, { host: ids.admin })).status).toBe(200);
    let r = await put(ids.andres, { guest: false });
    expect(r.status).toBe(200);
    expect(r.body.people.find(p => p.id === ids.andres)).toMatchObject({ name: 'Andrés Visita', member: true });
    expect(r.body.people.find(p => p.id === ids.andres).guest).toBeUndefined();
    expect(r.body.people.find(p => p.id === ids.andres).host).toBeUndefined();
    r = await put(ids.andres, { guest: true, host: ids.raul });
    expect(r.body.people.find(p => p.id === ids.andres)).toMatchObject({ guest: true, host: ids.raul });
    // the cousin signs in: still a guest, still hosted
    const me = (await S.json('GET', '/api/me', { as: COUSIN })).body;
    expect(me.id).toBe(ids.raul);
    expect((await people(COUSIN)).find(p => p.id === ids.raul)).toMatchObject({ signsIn: true, guest: true, host: ids.pedro });
  });

  test('Navidad: a guest plays a role and brings something; their host ticks their costume, the host\'s host does not', async () => {
    expect((await S.req('PUT', '/api/family/config', { as: ADMIN, body: { apps: { navidad: true, tenis: true, cancionero: true } } })).status).toBe(200);
    const N = '/api/family/navidad/2026';
    expect((await S.json('PUT', N + '/settings', { as: ADMIN, body: { title: 'Navidad de prueba', date: '2026-12-24', time: '13:00', place: 'Casa', mapUrl: '', closet: '', program: [] } })).status).toBe(200);
    let r = await S.json('POST', N + '/roles', { as: ADMIN, body: { name: 'Pastor 1', group: 'pastores', art: 'pastor', member: ids.bruno, costume: [{ text: 'bastón' }] } });
    expect(r.status).toBe(200);
    const role = r.body.roles.find(x => x.name === 'Pastor 1');
    expect(role).toMatchObject({ member: ids.bruno, who: 'Bruno Visita', nick: 'Brunito', guest: true });
    const view = r.body;
    // the people: the family first, then the guests, marked
    const names = view.people.map(p => p.name);
    expect(names.indexOf('Sofía Prueba')).toBeLessThan(names.indexOf('Andrés Visita'));
    expect(view.people.filter(p => p.guest).map(p => p.id).sort()).toEqual([ids.andres, ids.bruno, ids.raul].sort());
    // who brings it: the organizer names a guest
    r = await S.json('POST', N + '/bring', { as: ADMIN, body: { text: 'Pan de pascua' } });
    const item = r.body.bring.find(b => b.text === 'Pan de pascua');
    r = await S.json('PUT', N + '/bring/' + item.id, { as: ADMIN, body: { by: ids.andres } });
    expect(r.status).toBe(200);
    expect(r.body.bring.find(b => b.id === item.id).by).toBe(ids.andres);
    // the guest who signs in claims one himself
    r = await S.json('POST', N + '/bring', { as: ADMIN, body: { text: 'Hielo' } });
    const ice = r.body.bring.find(b => b.text === 'Hielo');
    expect((await S.json('PUT', N + '/bring/' + ice.id, { as: COUSIN, body: { claim: true } })).body.bring.find(b => b.id === ice.id).by).toBe(ids.raul);
    // Raúl hosts Bruno: he may tick Bruno's costume; Pedro hosts Raúl, not Bruno
    const itemId = role.costume[0].id;
    expect((await S.json('GET', '/api/family/navidad', { as: COUSIN })).body.view.roles.find(x => x.id === role.id).edit).toBe(true);
    expect((await S.req('PUT', N + '/costume/' + role.id, { as: COUSIN, body: { items: { [itemId]: 'listo' } } })).status).toBe(200);
    expect((await S.req('PUT', N + '/costume/' + role.id, { as: DAD, body: { items: { [itemId]: 'falta' } } })).status).toBe(403);
    expect((await S.json('GET', '/api/family/navidad', { as: DAD })).body.view.roles.find(x => x.id === role.id).edit).toBeUndefined();
  });

  test('Tenis: a guest with no birth date has no category until the organizer gives one; the host signs them up', async () => {
    const T = '/api/family/tenis';
    expect((await S.json('PUT', T + '/2026/settings', { as: ADMIN, body: { name: 'Campeonato de prueba', first: '2026-12-27', last: '2027-01-01' } })).status).toBe(200);
    let v = (await S.json('GET', T, { as: COUSIN })).body.view;
    let bruno = v.players.find(p => p.id === ids.bruno);
    expect(bruno).toMatchObject({ cat: 'unknown', auto: true, guest: true, edit: true, kid: true });
    expect(v.players.find(p => p.id === ids.raul)).toMatchObject({ cat: 'adult', guest: true });
    expect(v.players.find(p => p.id === ids.sofia).guest).toBeUndefined();
    // the family first, then the guests
    const order = v.players.map(p => !!p.guest);
    expect(order.indexOf(true)).toBeGreaterThan(order.lastIndexOf(false));
    // the host signs Bruno up; Pedro (the host's host) cannot
    expect((await S.json('PUT', T + '/2026/players/' + ids.bruno, { as: COUSIN, body: { status: 'yes', level: 2 } })).status).toBe(200);
    expect((await S.json('PUT', T + '/2026/players/' + ids.bruno, { as: DAD, body: { status: 'no' } })).status).toBe(403);
    // only the organizer sets a category
    expect((await S.json('PUT', T + '/2026/players/' + ids.bruno, { as: COUSIN, body: { cat: 'kid' } })).status).toBe(403);
    expect((await S.json('PUT', T + '/2026/players/' + ids.bruno, { as: ADMIN, body: { cat: 'kid' } })).status).toBe(200);
    v = (await S.json('GET', T, { as: COUSIN })).body.view;
    bruno = v.players.find(p => p.id === ids.bruno);
    expect(bruno).toMatchObject({ cat: 'kid', auto: false, status: 'yes', level: 2, guest: true });
    expect(v.counts.kid.yes).toBe(1);
  });

  test('the songbook\'s birthday song is for the family: a guest\'s birthday does not count', async () => {
    const C = '/api/family/cancionero';
    const r = await S.json('POST', C + '/songs', { as: ADMIN, body: { kind: 'cancion', title: 'Cumpleaños de prueba', tags: ['cumpleaños'], body: '[C]Hoy es un día de [G7]fiesta' } });
    expect(r.status).toBe(200);
    const t = (await S.json('GET', C + '/today', { as: DAD })).body;
    // Sofía and Raúl both have their birthday today; only Sofía is of the family
    expect(t).toMatchObject({ show: true, birthday: true });
    expect(t.people).toEqual([{ id: ids.sofia, name: 'Sofía Prueba' }]);
  });

  test('no email reaches the logs', async () => {
    expect(S.logs.join('\n')).not.toContain('@');
  });
});

test.describe('Recuerdos: a guest on a memory', () => {
  const RC = require('../../vps/family-recuerdos.js');
  test('a guest not in the tree shows by name with a guest mark and no person page; one in the tree is the tree\'s', () => {
    const roster = [
      { id: ID(1), name: 'Sofía Prueba', treeId: 'I3' },
      { id: ID(2), name: 'Bruno Visita', nick: 'Brunito', guest: true },
      { id: ID(3), name: 'Raúl Visita', guest: true, treeId: 'I10' }
    ];
    const person = (id) => ({ I3: { name: 'Sofía Prueba', short: 'Sofía Prueba' }, I10: { name: 'Raúl Visita', short: 'Raúl Visita' } })[id] || null;
    const ctx = RC.peopleContext(roster, person, () => {}, new Map());
    const shown = ctx.people([{ name: 'Sofi', tree: 'I3' }, { name: 'Bruno', member: ID(2) }, { name: 'Raúl', tree: 'I10' }], 'test');
    expect(shown).toEqual([
      { key: 't:I3', name: 'Sofía Prueba', unsure: false },
      { name: 'Brunito', unsure: false, guest: true },
      { key: 't:I10', name: 'Raúl Visita', unsure: false }
    ]);
    expect(ctx.members([ID(2), ID(1)])).toEqual([{ name: 'Brunito', unsure: false, guest: true }, { key: 't:I3', name: 'Sofía Prueba', unsure: false }]);
    // no person page for the guest: only the family's (and the tree's) are kept
    expect([...ctx.persons.keys()].sort()).toEqual(['t:I10', 't:I3']);
  });
});
