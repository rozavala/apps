// @ts-check
// vps/family-site.js: the family roster (members who never sign in, the
// grandchildren), admins' member edits, a first sign-in that becomes the
// member it was meant for, birthdays from the tree, and the off-by-default
// "a parent may act for their own kids" hook. The real handler on a bare
// http server (127.0.0.1, a random port) over a temporary data folder, with
// Cloudflare Access played by tests/helpers/fake-access.js. Every person and
// email is invented.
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
const ADMIN = 'abuela@example.com';
const UNCLE = 'tio.pedro@example.com';
const COUSIN = 'prima.lola@example.com';
const OTHER = 'primo.pablo@example.com';
const key = FA.makeKey('k1');

// An invented tree: Ana (T1) -> Pedro (T2) -> Sofía (T3) and Bruno (T4); Lola (T5), Pablo (T6).
const TREE = {
  v: 1, imp: null, cfg: { map: {} },
  P: {
    T1: { g: 'Ana', s: 'Prueba', z: 'F', e: [['BIRT', '10 de enero de 1950']], fs: ['F1'] },
    T2: { g: 'Pedro', s: 'Prueba', z: 'M', e: [['BIRT', '1975-03-04']], fc: ['F1'], fs: ['F2'] },
    T3: { g: 'Sofía', s: 'Prueba', z: 'F', e: [['BIRT', '12 JUN 2018']], fc: ['F2'], man: 1 },
    T4: { g: 'Bruno', s: 'Prueba', z: 'M', e: [['BIRT', 'ABT 2020']], fc: ['F2'], man: 1 },
    T5: { g: 'Lola', s: 'Ejemplo', z: 'F', e: [['BIRT', '4 July 2001']] },
    T6: { g: 'Pablo', s: 'Ejemplo', z: 'M', e: [['BIRT', '05 Oct 1999']] }
  },
  F: { F1: { w: 'T1', c: ['T2'] }, F2: { h: 'T2', c: ['T3', 'T4'], man: 1 } }
};

function writeTree(dataDir, tree, ts) {
  const dir = path.join(dataDir, '_household');
  fs.mkdirSync(dir, { recursive: true });
  const d = zlib.gzipSync(Buffer.from(JSON.stringify(tree))).toString('base64');
  fs.writeFileSync(path.join(dir, 'family_tree_1.json'), JSON.stringify({ i: 1, ts, d }));
  fs.writeFileSync(path.join(dir, 'family_tree.json'), JSON.stringify({ v: 2, ts, parts: 1, enc: 'gzip64', len: d.length, people: 6 }));
}

/** @type {any} */ let jwks;
test.beforeAll(async () => { jwks = await FA.jwksServer([key]); });
test.afterAll(async () => { await new Promise(r => jwks.server.close(r)); });

async function start(opts = {}) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'family-members-'));
  writeTree(dataDir, TREE, 1000);
  const logs = [];
  const verifier = access.createVerifier({ team: FA.TEAM, aud: FA.AUD, certsUrl: jwks.url });
  const server = http.createServer(FS.createHandler(Object.assign({ openDoor: true, dataDir, rootDir: REPO, verifier, admins: [ADMIN], log: (m) => logs.push(m) }, opts)));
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

test.describe('the family roster', () => {
  test.describe.configure({ mode: 'serial' });
  /** @type {any} */ let S;
  const ids = /** @type {Record<string, string>} */ ({});
  test.beforeAll(async () => { S = await start(); });
  test.afterAll(async () => { await S.close(); });
  const people = async (as) => (await S.json('GET', '/api/family/people', { as })).body.people;

  test('only admins add, change or remove members, and only admins search the tree here', async () => {
    await S.json('GET', '/api/me', { as: ADMIN });
    await S.json('GET', '/api/me', { as: 'otra.prima@example.com' });
    const NOT = 'otra.prima@example.com';
    expect((await S.req('POST', '/api/family/members', { as: NOT, body: { name: 'X', treeId: 'T3' } })).status).toBe(403);
    expect((await S.req('PUT', '/api/family/members/p0123456789ab', { as: NOT, body: { name: 'X' } })).status).toBe(403);
    expect((await S.req('DELETE', '/api/family/members/p0123456789ab', { as: NOT })).status).toBe(403);
    expect((await S.req('GET', '/api/family/tree-search?q=sofia', { as: NOT })).status).toBe(403);
    expect((await S.req('GET', '/api/family/members', { as: ADMIN })).status).toBe(405);
    expect(fs.existsSync(path.join(S.dataDir, '_members.json'))).toBe(false);
  });

  test('an admin picks a tree person by name; the member gets their tree name and their birthday', async () => {
    const found = await S.json('GET', '/api/family/tree-search?q=' + encodeURIComponent('sofia prueba'), { as: ADMIN });
    expect(found.body).toEqual({ tree: true, results: [{ id: 'T3', name: 'Sofía Prueba', by: 2018, dy: null, dead: false }] });
    let r = await S.json('POST', '/api/family/members', { as: ADMIN, body: { treeId: 'T3' } });
    expect(r.status).toBe(200);
    ids.sofia = r.body.id;
    expect(ids.sofia).toMatch(/^p[a-f0-9]{12}$/);
    expect(r.body.people.find(p => p.id === ids.sofia)).toMatchObject({ name: 'Sofía Prueba', treeId: 'T3', signsIn: false, birthday: { m: 6, d: 12, y: 2018 }, member: true, treeName: 'Sofía Prueba' });
    // once in the roster, the search says so
    expect((await S.json('GET', '/api/family/tree-search?q=sofia', { as: ADMIN })).body.results[0]).toMatchObject({ id: 'T3', member: ids.sofia });
    // a name of their own; an "about" birth date gives no birthday
    r = await S.json('POST', '/api/family/members', { as: ADMIN, body: { name: '  Bruno   chico ', treeId: 'T4' } });
    ids.bruno = r.body.id;
    const bruno = r.body.people.find(p => p.id === ids.bruno);
    expect(bruno).toMatchObject({ name: 'Bruno chico', treeId: 'T4', signsIn: false });
    expect(bruno.birthday).toBeUndefined();
    // someone who will sign in: the email is tidied like a login's
    r = await S.json('POST', '/api/family/members', { as: ADMIN, body: { name: 'Tío Pedro', treeId: 'T2', email: ' Tio.Pedro@Example.COM ' } });
    ids.pedro = r.body.id;
    expect(r.body.people.find(p => p.id === ids.pedro)).toMatchObject({ email: UNCLE, signsIn: false, birthday: { m: 3, d: 4, y: 1975 } });
    // a name alone is fine too (no tree person yet)
    r = await S.json('POST', '/api/family/members', { as: ADMIN, body: { name: 'Bebé por nacer' } });
    ids.baby = r.body.id;
    expect(r.body.people.find(p => p.id === ids.baby).treeId).toBeUndefined();
    expect(JSON.parse(fs.readFileSync(path.join(S.dataDir, '_members.json'), 'utf8')).members[ids.pedro]).toMatchObject({ name: 'Tío Pedro', treeId: 'T2', email: UNCLE });
    expect(S.logs.join('\n')).not.toContain('@');
  });

  test('bad edits are refused: one member per tree person and per email, a real tree person, a name', async () => {
    const bad = [
      [{ treeId: 'T3' }, 409],                         // Sofía is in already
      [{ name: 'Otro', email: UNCLE }, 409],          // that email is Pedro's
      [{ name: 'X', treeId: 'NOPE' }, 400],            // not in the tree
      [{ name: 'X', treeId: '../T1' }, 400],
      [{ name: 'X', treeId: 12 }, 400],
      [{ name: 'X', email: 'no-at-sign' }, 400],
      [{ name: 'X', email: 'two words@example.com' }, 400],
      [{ name: '   ' }, 400],
      [{}, 400],
      [[1, 2], 400]
    ];
    for (const [body, status] of bad) expect((await S.req('POST', '/api/family/members', { as: ADMIN, body })).status, JSON.stringify(body)).toBe(status);
    expect((await S.req('PUT', '/api/family/members/' + ids.bruno, { as: ADMIN, body: { treeId: 'T3' } })).status).toBe(409);
    expect((await S.req('PUT', '/api/family/members/p000000000000', { as: ADMIN, body: { name: 'X' } })).status).toBe(404);
    expect((await S.req('PUT', '/api/family/members/../_people', { as: ADMIN, body: { name: 'X' } })).status).toBe(404);
    expect((await people(ADMIN)).length).toBe(6);    // the two who signed in and the four members
  });

  test('everyone sees the whole roster with tree ids and birthdays; only admins see emails', async () => {
    const list = await people('otra.prima@example.com');
    expect(list.map(p => p.name)).toEqual(expect.arrayContaining(['Sofía Prueba', 'Bruno chico', 'Tío Pedro', 'Bebé por nacer', 'Abuela']));
    expect(JSON.stringify(list)).not.toContain('@');
    const sofia = list.find(p => p.id === ids.sofia);
    expect(sofia).toEqual({ id: ids.sofia, name: 'Sofía Prueba', signsIn: false, treeId: 'T3', birthday: { m: 6, d: 12, y: 2018 } });
    for (const p of list) expect(Object.keys(p).sort().every(k => ['id', 'name', 'signsIn', 'treeId', 'birthday'].includes(k)), JSON.stringify(p)).toBe(true);
    const admin = await people(ADMIN);
    expect(admin.find(p => p.id === ids.pedro).email).toBe(UNCLE);
    expect(admin.find(p => p.name === 'Abuela')).toMatchObject({ email: ADMIN, isAdmin: true, signsIn: true });
  });

  test('a member\'s email signing in for the first time is that member: same id, never a duplicate', async () => {
    const me = (await S.json('GET', '/api/me', { as: 'TIO.PEDRO@example.com' })).body;
    expect(me).toMatchObject({ id: ids.pedro, name: 'Tío Pedro', named: true, email: UNCLE, treeId: 'T2', birthday: { m: 3, d: 4, y: 1975 }, isAdmin: false });
    // the page knows their tree person too
    const html = await (await S.req('GET', '/', { as: UNCLE })).text();
    expect(html).toContain('&quot;id&quot;:&quot;' + ids.pedro + '&quot;');
    expect(html).toContain('&quot;treeId&quot;:&quot;T2&quot;');
    const list = await people(ADMIN);
    expect(list.filter(p => p.treeId === 'T2')).toHaveLength(1);
    expect(list.find(p => p.id === ids.pedro)).toMatchObject({ signsIn: true, email: UNCLE, member: true });
    expect(list).toHaveLength(6);
    // they do not rename themselves; an admin does, and it shows on their next load (no restart);
    // their login email is not an admin's to change
    expect((await S.req('PUT', '/api/me', { as: UNCLE, body: { name: 'Pedro' } })).status).toBe(400);
    expect((await people(ADMIN)).find(p => p.id === ids.pedro).name).toBe('Tío Pedro');
    expect((await S.req('PUT', '/api/family/members/' + ids.pedro, { as: ADMIN, body: { name: 'Tío Pedro P.' } })).status).toBe(200);
    expect((await S.json('GET', '/api/me', { as: UNCLE })).body).toMatchObject({ name: 'Tío Pedro P.', named: true });
    expect(await (await S.req('GET', '/', { as: UNCLE })).text()).toContain('&quot;name&quot;:&quot;Tío Pedro P.&quot;');
    expect((await people('otra.prima@example.com')).find(p => p.id === ids.pedro).name).toBe('Tío Pedro P.');
    expect((await S.req('PUT', '/api/family/members/' + ids.pedro, { as: ADMIN, body: { email: 'otro@example.com' } })).status).toBe(400);
    // someone who signs in is not removed here (Cloudflare Access decides who comes in)
    expect((await S.req('DELETE', '/api/family/members/' + ids.pedro, { as: ADMIN })).status).toBe(409);
    // a new email for a member who already signed in is never theirs
    const again = (await S.json('POST', '/api/family/members', { as: ADMIN, body: { name: 'Pedro 2', email: UNCLE } }));
    expect(again.status).toBe(409);
  });

  test('an admin\'s email link (Árbol) to a member\'s tree person makes that signer the member; other links keep working', async () => {
    let r = await S.json('POST', '/api/family/members', { as: ADMIN, body: { treeId: 'T5' } });
    ids.lola = r.body.id;
    await S.req('PUT', '/api/family/links', { as: ADMIN, body: { email: COUSIN, treeId: 'T5' } });
    await S.req('PUT', '/api/family/links', { as: ADMIN, body: { email: OTHER, treeId: 'T6' } });
    const lola = (await S.json('GET', '/api/me', { as: COUSIN })).body;
    expect(lola).toMatchObject({ id: ids.lola, name: 'Lola Ejemplo', treeId: 'T5', birthday: { m: 7, d: 4, y: 2001 } });
    // a link to someone not in the roster: a new person, linked as before, in the roster now
    const pablo = (await S.json('GET', '/api/me', { as: OTHER })).body;
    expect(Object.values(ids)).not.toContain(pablo.id);
    expect(pablo).toMatchObject({ treeId: 'T6', birthday: { m: 10, d: 5, y: 1999 } });
    expect((await people(COUSIN)).find(p => p.id === pablo.id)).toMatchObject({ treeId: 'T6', signsIn: true });
    // so the tree person is taken
    expect((await S.req('POST', '/api/family/members', { as: ADMIN, body: { treeId: 'T6' } })).status).toBe(409);
    // an admin can still tie a signed-in person to a tree person of the roster's own (the member record wins)
    r = await S.json('PUT', '/api/family/members/' + pablo.id, { as: ADMIN, body: { treeId: 'T1' } });
    expect(r.status).toBe(200);
    expect((await S.json('GET', '/api/me', { as: OTHER })).body).toMatchObject({ id: pablo.id, treeId: 'T1', birthday: { m: 1, d: 10, y: 1950 } });
    await S.req('PUT', '/api/family/members/' + pablo.id, { as: ADMIN, body: { treeId: null } });
    expect((await S.json('GET', '/api/me', { as: OTHER })).body.treeId).toBe('T6');
  });

  test('rename, untie and remove a member; what the apps saved for them stays', async () => {
    let r = await S.json('PUT', '/api/family/members/' + ids.bruno, { as: ADMIN, body: { name: 'Bruno' } });
    expect(r.body.people.find(p => p.id === ids.bruno)).toMatchObject({ name: 'Bruno', treeId: 'T4' });
    r = await S.json('PUT', '/api/family/members/' + ids.bruno, { as: ADMIN, body: { treeId: null } });
    expect(r.body.people.find(p => p.id === ids.bruno).treeId).toBeUndefined();
    fs.mkdirSync(path.join(S.dataDir, ids.bruno));
    fs.writeFileSync(path.join(S.dataDir, ids.bruno, 'tenis.json'), '{"x":1}');
    r = await S.json('DELETE', '/api/family/members/' + ids.bruno, { as: ADMIN });
    expect(r.status).toBe(200);
    expect(r.body.people.some(p => p.id === ids.bruno)).toBe(false);
    expect(fs.existsSync(path.join(S.dataDir, ids.bruno, 'tenis.json'))).toBe(true);
    expect((await S.req('DELETE', '/api/family/members/' + ids.bruno, { as: ADMIN })).status).toBe(404);
    expect((await S.req('DELETE', '/api/family/members/nope', { as: ADMIN })).status).toBe(404);
    // the tree person is free again
    expect((await S.req('POST', '/api/family/members', { as: ADMIN, body: { treeId: 'T4' } })).status).toBe(200);
  });

  test('writes stay scoped: nobody saves a member\'s data, their parent included, while the hook is off', async () => {
    for (const as of [UNCLE, ADMIN, COUSIN]) {
      expect((await S.req('PUT', '/api/kids/' + ids.sofia + '/tenis', { as, body: { a: 1 } })).status, as).toBe(403);
    }
    expect(fs.existsSync(path.join(S.dataDir, ids.sofia))).toBe(false);
    // their own, as always
    expect((await S.req('PUT', '/api/kids/' + ids.pedro + '/tenis', { as: UNCLE, body: { a: 1 } })).status).toBe(200);
  });

  test('a new tree (a new manifest ts) brings new birthdays', async () => {
    const t = JSON.parse(JSON.stringify(TREE));
    t.P.T3.e = [['BIRT', '13 JUN 2018']];
    writeTree(S.dataDir, t, 2000);
    expect((await people(COUSIN)).find(p => p.id === ids.sofia).birthday).toEqual({ m: 6, d: 13, y: 2018 });
  });
});

test.describe('names: the roster member, else the linked tree person, else what is stored, else the email', () => {
  // _people.json as the hub left it while it still asked "what should we call you?":
  // everyone here once chose a name of their own (named: true)
  const SEEDED = {
    'mem@example.com': { id: 'p0000000000a1', name: 'Mi Propio Nombre', named: true, lang: 'es', createdAt: '2026-11-01T00:00:00.000Z' },
    'link@example.com': { id: 'p0000000000a2', name: 'Lolita', named: true, lang: 'en', createdAt: '2026-11-01T00:00:00.000Z' },
    'own@example.com': { id: 'p0000000000a3', name: 'Pablito', named: true, lang: 'es', createdAt: '2026-11-01T00:00:00.000Z' },
    'gone@example.com': { id: 'p0000000000a4', name: 'Gonzalo', named: true, lang: 'es', createdAt: '2026-11-01T00:00:00.000Z' }
  };
  /** @type {any} */ let S;
  test.beforeAll(async () => {
    S = await start();
    const put = (f, o) => fs.writeFileSync(path.join(S.dataDir, f), JSON.stringify(o));
    put('_people.json', { v: 1, people: SEEDED });
    put('_members.json', { v: 1, members: { p0000000000a1: { name: 'Abuela Ana', treeId: 'T1', createdAt: '2026-11-02T00:00:00.000Z' } } });
    put('_links.json', { v: 1, links: { 'link@example.com': { treeId: 'T5', at: '' }, 'gone@example.com': { treeId: 'T99', at: '' } } });
  });
  test.afterAll(async () => { await S.close(); });
  const me = async (as) => (await S.json('GET', '/api/me', { as })).body;
  const roster = async () => Object.fromEntries((await S.json('GET', '/api/family/people', { as: 'own@example.com' })).body.people.map(p => [p.id, p.name]));

  test('each source in turn, the same in /api/me, the page tag and the roster; _people.json is left as it was', async () => {
    const want = {
      'mem@example.com': { id: 'p0000000000a1', name: 'Abuela Ana', named: true },        // 1. the member (admin-set)
      'link@example.com': { id: 'p0000000000a2', name: 'Lola Ejemplo', named: true, lang: 'en' },  // 2. the linked tree person
      'own@example.com': { id: 'p0000000000a3', name: 'Pablito', named: true },          // 3. stored (self-chosen)
      'gone@example.com': { id: 'p0000000000a4', name: 'Gonzalo', named: true },         // 3. the link points at nobody in the tree
      'nueva.prima@example.com': { name: 'Nueva', named: false }                        // 4. made from the email
    };
    for (const [email, w] of Object.entries(want)) {
      const m = await me(email);
      expect(m, email).toMatchObject(w);
      const html = await (await S.req('GET', '/', { as: email })).text();
      expect(html, email).toContain('&quot;name&quot;:&quot;' + w.name + '&quot;,&quot;named&quot;:' + w.named + ',');
      expect((await roster())[m.id], email).toBe(w.name);
    }
    // the stored names stay in the file, untouched
    const file = JSON.parse(fs.readFileSync(path.join(S.dataDir, '_people.json'), 'utf8')).people;
    for (const email of Object.keys(SEEDED)) expect(file[email], email).toEqual(SEEDED[email]);
  });

  test('the name follows the data: a new tree, an admin rename, a removed link', async () => {
    const t = JSON.parse(JSON.stringify(TREE));
    t.P.T5.g = 'Dolores';
    writeTree(S.dataDir, t, 3000);
    expect((await me('link@example.com')).name).toBe('Dolores Ejemplo');
    // an admin's edit makes a member, and the member's name wins from the next load on
    await me(ADMIN);
    const r = await S.json('PUT', '/api/family/members/p0000000000a2', { as: ADMIN, body: { name: 'Tía Lola' } });
    expect(r.status).toBe(200);
    expect(r.body.people.find(p => p.id === 'p0000000000a2')).toMatchObject({ name: 'Tía Lola', treeId: 'T5', member: true });
    expect((await me('link@example.com')).name).toBe('Tía Lola');
    // an admin's edit with no name keeps the name they are seen by now (the tree's, not the old self-chosen one)
    await S.req('PUT', '/api/family/links', { as: ADMIN, body: { email: 'own@example.com', treeId: 'T6' } });
    expect((await me('own@example.com')).name).toBe('Pablo Ejemplo');
    expect((await S.json('PUT', '/api/family/members/p0000000000a3', { as: ADMIN, body: { treeId: 'T6' } })).status).toBe(200);
    expect((await me('own@example.com')).name).toBe('Pablo Ejemplo');
    await S.req('PUT', '/api/family/links', { as: ADMIN, body: { email: 'own@example.com', treeId: null } });
    expect((await me('own@example.com')).name).toBe('Pablo Ejemplo');     // the member stays
    // with no link and no member, the stored name is back
    await S.req('PUT', '/api/family/links', { as: ADMIN, body: { email: 'gone@example.com', treeId: null } });
    expect((await me('gone@example.com')).name).toBe('Gonzalo');
    // and nobody names themselves
    expect((await S.req('PUT', '/api/me', { as: 'gone@example.com', body: { name: 'Gonzalito' } })).status).toBe(400);
    expect((await me('gone@example.com')).name).toBe('Gonzalo');
  });
});

test.describe('the hook: a parent acts for their own kids (FAMILY_PARENTS_ACT_FOR_KIDS=1)', () => {
  test('a tree parent saves the data of their own kids who do not sign in, nobody else\'s', async () => {
    const S = await start({ parentsActForKids: true });
    try {
      await S.json('GET', '/api/me', { as: ADMIN });
      const add = async (body) => (await S.json('POST', '/api/family/members', { as: ADMIN, body })).body.id;
      const sofia = await add({ treeId: 'T3' });
      const pedro = await add({ treeId: 'T2', email: UNCLE });
      const lola = await add({ treeId: 'T5', email: COUSIN });
      await add({ name: 'Sin árbol' });
      expect((await S.json('GET', '/api/me', { as: UNCLE })).body.id).toBe(pedro);
      expect((await S.json('GET', '/api/me', { as: COUSIN })).body.id).toBe(lola);
      // Pedro is Sofía's father in the tree
      expect((await S.req('PUT', '/api/kids/' + sofia + '/tenis', { as: UNCLE, body: { a: 1 } })).status).toBe(200);
      // not her parent: no
      expect((await S.req('PUT', '/api/kids/' + sofia + '/tenis', { as: COUSIN, body: { a: 1 } })).status).toBe(403);
      // a grandparent is not a parent; and the admin is not in the tree here
      expect((await S.req('PUT', '/api/kids/' + sofia + '/tenis', { as: ADMIN, body: { a: 1 } })).status).toBe(403);
      // someone who signs in acts for themselves: Pedro's mother (T1) would not write for him
      await S.req('PUT', '/api/family/links', { as: ADMIN, body: { email: 'ana@example.com', treeId: 'T1' } });
      await S.json('GET', '/api/me', { as: 'ana@example.com' });
      expect((await S.req('PUT', '/api/kids/' + pedro + '/tenis', { as: 'ana@example.com', body: { a: 1 } })).status).toBe(403);
    } finally { await S.close(); }
  });
});

test.describe('nicknames: what the family calls someone (invented ones here)', () => {
  test('an admin sets, changes and clears a nickname; it is checked; everyone signed in sees it; the tree search finds it', async () => {
    const S = await start();
    try {
      await S.json('GET', '/api/me', { as: ADMIN });
      await S.json('GET', '/api/me', { as: OTHER });
      // a kid who does not sign in, and a cousin who will
      let r = await S.json('POST', '/api/family/members', { as: ADMIN, body: { treeId: 'T3', nick: '  Sofi   ta ' } });
      expect(r.status).toBe(200);
      const sofia = r.body.id;
      expect(r.body.people.find(p => p.id === sofia)).toMatchObject({ name: 'Sofía Prueba', nick: 'Sofi ta' });
      r = await S.json('POST', '/api/family/members', { as: ADMIN, body: { treeId: 'T5', email: COUSIN, nick: 'Lolo' } });
      const lola = r.body.id;
      expect(JSON.parse(fs.readFileSync(path.join(S.dataDir, '_members.json'), 'utf8')).members[sofia].nick).toBe('Sofi ta');

      // only admins change it
      expect((await S.req('PUT', '/api/family/members/' + sofia, { as: OTHER, body: { nick: 'Otra' } })).status).toBe(403);
      expect((await S.req('POST', '/api/family/members', { as: OTHER, body: { name: 'X', nick: 'Y' } })).status).toBe(403);

      // checked: a string of at most 20 characters
      for (const nick of ['x'.repeat(21), 12, ['Sofi'], { a: 1 }, true]) {
        expect((await S.req('PUT', '/api/family/members/' + sofia, { as: ADMIN, body: { nick } })).status, JSON.stringify(nick)).toBe(400);
      }
      const bad = await S.json('PUT', '/api/family/members/' + sofia, { as: ADMIN, body: { nick: 'x'.repeat(21) } });
      expect(bad.body.error).toMatch(/nickname/);
      expect((await S.req('PUT', '/api/family/members/' + sofia, { as: ADMIN, body: { nick: 'x'.repeat(20) } })).status).toBe(200);
      expect((await S.req('PUT', '/api/family/members/' + sofia, { as: ADMIN, body: { nick: 'Sofi' } })).status).toBe(200);

      // everyone signed in sees it in the roster
      const roster = (await S.json('GET', '/api/family/people', { as: OTHER })).body.people;
      expect(roster.find(p => p.id === sofia)).toEqual({ id: sofia, name: 'Sofía Prueba', nick: 'Sofi', signsIn: false, treeId: 'T3', birthday: { m: 6, d: 12, y: 2018 } });
      expect(roster.find(p => p.id === lola).nick).toBe('Lolo');
      // a member with no nickname has none
      expect(roster.filter(p => p.id !== sofia && p.id !== lola).some(p => 'nick' in p)).toBe(false);

      // the member who signs in sees their own in /api/me, under the member's id
      const me = (await S.json('GET', '/api/me', { as: COUSIN })).body;
      expect(me).toMatchObject({ id: lola, name: 'Lola Ejemplo', nick: 'Lolo' });
      expect((await S.json('GET', '/api/me', { as: OTHER })).body.nick).toBeUndefined();

      // an admin's tree search finds the member by nickname too
      const found = (await S.json('GET', '/api/family/tree-search?q=sofi', { as: ADMIN })).body.results;
      expect(found.find(t => t.id === 'T3')).toMatchObject({ member: sofia });
      const byNick = (await S.json('GET', '/api/family/tree-search?q=lolo', { as: ADMIN })).body.results;
      expect(byNick).toEqual([{ id: 'T5', name: 'Lola Ejemplo', by: 2001, dy: null, dead: false, nick: 'Lolo', member: lola }]);

      // cleared with null or ''; other edits leave it alone
      expect((await S.req('PUT', '/api/family/members/' + lola, { as: ADMIN, body: { name: 'Lola' } })).status).toBe(200);
      expect((await S.json('GET', '/api/me', { as: COUSIN })).body.nick).toBe('Lolo');
      expect((await S.req('PUT', '/api/family/members/' + lola, { as: ADMIN, body: { nick: '' } })).status).toBe(200);
      expect((await S.req('PUT', '/api/family/members/' + sofia, { as: ADMIN, body: { nick: null } })).status).toBe(200);
      const after = (await S.json('GET', '/api/family/people', { as: OTHER })).body.people;
      expect(after.some(p => 'nick' in p)).toBe(false);
      expect((await S.json('GET', '/api/me', { as: COUSIN })).body.nick).toBeUndefined();
      expect(JSON.parse(fs.readFileSync(path.join(S.dataDir, '_members.json'), 'utf8')).members[sofia].nick).toBeUndefined();
    } finally { await S.close(); }
  });

  test('a nickname in the file is tidied on read, a bad one dropped', async () => {
    const S = await start();
    try {
      fs.writeFileSync(path.join(S.dataDir, '_members.json'), JSON.stringify({ v: 1, members: {
        p0000000000b1: { name: 'Uno', nick: '  Uni\u0000to  ', createdAt: '' },
        p0000000000b2: { name: 'Dos', nick: 42, createdAt: '' },
        p0000000000b3: { name: 'Tres', nick: 'y'.repeat(40), createdAt: '' }
      } }));
      const roster = Object.fromEntries((await S.json('GET', '/api/family/people', { as: OTHER })).body.people.map(p => [p.name, p.nick]));
      expect(roster).toMatchObject({ Uno: 'Uni to', Dos: undefined, Tres: 'y'.repeat(20) });
    } finally { await S.close(); }
  });
});
