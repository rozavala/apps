// @ts-check
// vps/family-navidad.js through vps/family-site.js: the Christmas play's API
// on zavalaguzman.com. The real handler on a bare http server (127.0.0.1, a
// random port) over a temporary data folder, with Cloudflare Access played by
// tests/helpers/fake-access.js. Who may tick whose costume and answer for
// whom (themselves, their own kids, an admin), what only an admin does, the
// checks on every field, the bring list's ownership, the hub card, and a
// hand-written file read back safely. Every person, email, date of birth,
// role and line is invented.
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
const DAD = 'pedro.prueba@example.com';     // Pedro (T2): father of Sofía, Bruno, Camila and Martín
const MOM = 'lola.ejemplo@example.com';     // Lola (T5): mother of Tomás and Inés
const GRAN = 'ana.prueba@example.com';      // Ana (T1): Pedro's mother
const TEEN = 'camila.prueba@example.com';   // Camila (T9): 15 on the day, signs in herself
const GROWN = 'martin.prueba@example.com';  // Martín (T8): 18 on the day, signs in himself
const key = FA.makeKey('nav');

const TREE = {
  v: 1, imp: null, cfg: { map: {} },
  P: {
    T1: { g: 'Ana', s: 'Prueba', e: [['BIRT', '10 JAN 1950']], fs: ['F1'] },
    T2: { g: 'Pedro', s: 'Prueba', e: [['BIRT', '4 MAR 1980']], fc: ['F1'], fs: ['F2'] },
    T3: { g: 'Sofía', s: 'Prueba', e: [['BIRT', '12 JUN 2017']], fc: ['F2'] },
    T4: { g: 'Bruno', s: 'Prueba', e: [['BIRT', '24 DEC 2020']], fc: ['F2'] },
    T5: { g: 'Lola', s: 'Ejemplo', e: [['BIRT', '4 JUL 1985']], fs: ['F3'] },
    T6: { g: 'Tomás', s: 'Ejemplo', e: [['BIRT', '2 FEB 2016']], fc: ['F3'] },
    T7: { g: 'Inés', s: 'Ejemplo', e: [['BIRT', '9 SEP']], fc: ['F3'] },
    T8: { g: 'Martín', s: 'Prueba', e: [['BIRT', '1 JAN 2008']], fc: ['F2'] },
    T9: { g: 'Camila', s: 'Prueba', e: [['BIRT', '30 DEC 2010']], fc: ['F2'] }
  },
  F: { F1: { w: 'T1', c: ['T2'] }, F2: { h: 'T2', c: ['T3', 'T4', 'T8', 'T9'] }, F3: { w: 'T5', c: ['T6', 'T7'] } }
};

function writeTree(dataDir) {
  const dir = path.join(dataDir, '_household');
  fs.mkdirSync(dir, { recursive: true });
  const d = zlib.gzipSync(Buffer.from(JSON.stringify(TREE))).toString('base64');
  fs.writeFileSync(path.join(dir, 'family_tree_1.json'), JSON.stringify({ i: 1, ts: 1000, d }));
  fs.writeFileSync(path.join(dir, 'family_tree.json'), JSON.stringify({ v: 2, ts: 1000, parts: 1, enc: 'gzip64', len: d.length, people: 9 }));
}

/** @type {any} */ let jwks;
test.beforeAll(async () => { jwks = await FA.jwksServer([key]); });
test.afterAll(async () => { await new Promise(r => jwks.server.close(r)); });

async function start() {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'family-navidad-'));
  writeTree(dataDir);
  const logs = [];
  const clock = { now: new Date('2026-12-05T15:00:00Z') };
  const verifier = access.createVerifier({ team: FA.TEAM, aud: FA.AUD, certsUrl: jwks.url });
  const server = http.createServer(FS.createHandler({ openDoor: true, dataDir, rootDir: REPO, verifier, admins: [ADMIN], log: (m) => logs.push(m), now: () => clock.now }));
  await new Promise(r => server.listen(0, '127.0.0.1', () => r(null)));
  const base = 'http://127.0.0.1:' + /** @type {any} */ (server.address()).port;
  function req(method, url, o = {}) {
    const headers = {};
    if (o.as) headers['cf-access-jwt-assertion'] = FA.sign(key, { email: o.as });
    let body = o.body;
    if (body !== undefined) { body = typeof body === 'string' ? body : JSON.stringify(body); headers['content-type'] = 'application/json'; }
    return fetch(base + url, { method, headers, body });
  }
  const json = async (method, url, o) => { const r = await req(method, url, o); return { status: r.status, body: await r.json() }; };
  const close = async () => { await new Promise(r => server.close(r)); fs.rmSync(dataDir, { recursive: true, force: true }); };
  return { dataDir, base, logs, clock, req, json, close };
}

const SETTINGS = {
  title: 'Navidad de prueba', date: '2026-12-24', time: '13:00', place: 'Casa de los abuelos',
  mapUrl: 'https://maps.example.com/casa', closet: '', program: [{ time: '12:30', text: 'Llegada y disfraces' }, { time: '13:00', text: 'El pesebre viviente' }, { time: '', text: 'Almuerzo' }]
};

test.describe('Navidad on the family site', () => {
  test.describe.configure({ mode: 'serial' });
  /** @type {any} */ let S;
  const ids = /** @type {Record<string, string>} */ ({});
  const R = /** @type {Record<string, string>} */ ({});   // role ids
  const N = '/api/family/navidad';
  const view = async (as) => (await S.json('GET', N, { as })).body.view;
  const ed = (rest) => N + '/2026' + rest;

  test.beforeAll(async () => {
    S = await start();
    await S.json('GET', '/api/me', { as: ADMIN });
    const add = async (body) => (await S.json('POST', '/api/family/members', { as: ADMIN, body })).body.id;
    ids.ana = await add({ treeId: 'T1', email: GRAN });
    ids.pedro = await add({ treeId: 'T2', email: DAD });
    ids.sofia = await add({ treeId: 'T3' });
    ids.bruno = await add({ treeId: 'T4' });
    ids.lola = await add({ treeId: 'T5', email: MOM });
    ids.tomas = await add({ treeId: 'T6' });
    ids.ines = await add({ treeId: 'T7' });
    ids.martin = await add({ treeId: 'T8', email: GROWN });
    ids.camila = await add({ treeId: 'T9', email: TEEN });
    ids.primo = await add({ name: 'Primo Sin Árbol' });
    for (const e of [GRAN, DAD, MOM, TEEN, GROWN]) await S.json('GET', '/api/me', { as: e });
    ids.admin = (await S.json('GET', '/api/me', { as: ADMIN })).body.id;
  });
  test.afterAll(async () => { await S.close(); });

  test('while the app is off there is no Christmas at all; the household items are untouched', async () => {
    for (const [m, u] of [['GET', N], ['GET', N + '/next'], ['PUT', ed('/settings')]]) {
      expect((await S.req(m, u, { as: ADMIN, body: m === 'PUT' ? SETTINGS : undefined })).status, u).toBe(404);
    }
    for (const u of ['/navidad.html', '/js/navidad.js', '/js/navidad-engine.js', '/css/navidad.css']) expect((await S.req('GET', u, { as: DAD })).status, u).toBe(404);
    // the hub loads the avatars for its card, so that one file is there with the hub
    expect((await S.req('GET', '/js/navidad-art.js', { as: DAD })).status).toBe(200);
    const cfg = (await S.json('GET', '/api/family/config', { as: DAD })).body;
    expect(cfg.apps.find(a => a.id === 'navidad')).toMatchObject({ page: 'navidad.html', enabled: false });
    expect((await S.req('PUT', '/api/family/config', { as: ADMIN, body: { apps: { navidad: true } } })).status).toBe(200);
    for (const u of ['/navidad.html', '/js/navidad.js', '/js/navidad-engine.js', '/css/navidad.css']) expect((await S.req('GET', u, { as: DAD })).status, u).toBe(200);
    expect((await S.json('GET', N, { as: DAD })).body).toEqual({ editions: [], current: null, view: null });
    expect((await S.json('GET', N + '/next', { as: DAD })).body).toEqual({ show: false });
    // a sync bucket write named like the app is still only the person's own
    expect((await S.req('PUT', '/api/kids/_household/navidad', { as: DAD, body: { a: 1 } })).status).toBe(403);
  });

  test('only an admin sets the day up, and every setting is checked', async () => {
    expect((await S.req('PUT', ed('/settings'), { as: DAD, body: SETTINGS })).status).toBe(403);
    const bad = [
      Object.assign({}, SETTINGS, { date: '2026-12-32' }),
      Object.assign({}, SETTINGS, { date: '24/12/2026' }),
      Object.assign({}, SETTINGS, { time: '25:00' }),
      Object.assign({}, SETTINGS, { title: '   ' }),
      Object.assign({}, SETTINGS, { mapUrl: 'http://maps.example.com' }),
      Object.assign({}, SETTINGS, { mapUrl: 'javascript:alert(1)' }),
      Object.assign({}, SETTINGS, { program: [{ time: '9:00', text: 'x' }] }),
      Object.assign({}, SETTINGS, { program: [{ time: '09:00', text: ' ' }] }),
      Object.assign({}, SETTINGS, { program: Array.from({ length: 31 }, () => ({ time: '', text: 'x' })) }),
      Object.assign({}, SETTINGS, { place: 7 }),
      Object.assign({}, SETTINGS, { closet: 'x'.repeat(61) }),
      Object.assign({}, SETTINGS, { closet: ['Casa'] }),
      [1]
    ];
    for (const b of bad) expect((await S.req('PUT', ed('/settings'), { as: ADMIN, body: b })).status, JSON.stringify(b).slice(0, 80)).toBe(400);
    expect((await S.req('PUT', N + '/1999/settings', { as: ADMIN, body: SETTINGS })).status).toBe(404);
    const r = await S.json('PUT', ed('/settings'), { as: ADMIN, body: Object.assign({}, SETTINGS, { title: '  Navidad\nde   prueba ' }) });
    expect(r.status).toBe(200);
    expect(r.body.settings).toEqual(Object.assign({}, SETTINGS, { title: 'Navidad de prueba' }));
    expect(r.body).toMatchObject({ id: '2026', admin: true, roles: [], script: [], bring: [] });
    expect(r.body.rsvp).toBeUndefined();
    const v = await view(DAD);
    expect(v.admin).toBe(false);
    expect(v.settings.place).toBe('Casa de los abuelos');
    // everyone on the roster, kids with their age on the day (adults' ages are not shown)
    const age = (id) => v.people.find(p => p.id === id).age;
    expect(age(ids.sofia)).toBe(9);
    expect(age(ids.bruno)).toBe(6);              // born on 24 December: six that very day
    expect(age(ids.camila)).toBe(15);
    expect(age(ids.martin)).toBeUndefined();     // 18
    expect(age(ids.ines)).toBeUndefined();       // no birth year
    expect(age(ids.pedro)).toBeUndefined();
    // "mine": Pedro, his young kids, and Camila (15, signs in); not Martín (18, signs in)
    expect(v.people.filter(p => p.mine).map(p => p.id).sort()).toEqual([ids.pedro, ids.sofia, ids.bruno, ids.camila].sort());
    expect(fs.existsSync(path.join(S.dataDir, '_navidad', '2026.json'))).toBe(true);
  });

  test('roles: only an admin adds, changes, moves and removes them; members, groups and pictures are checked', async () => {
    const add = (as, body) => S.json('POST', ed('/roles'), { as, body });
    expect((await add(DAD, { name: 'María' })).status).toBe(403);
    for (const b of [{ name: '' }, { name: 'X', group: 'magos' }, { name: 'X', art: 'dragon' }, { name: 'X', member: 'p123' }, { name: 'X', member: 'p0123456789ab' },
      { name: 'X', costume: [{ text: '' }] }, { name: 'X', costume: Array.from({ length: 21 }, () => ({ text: 'a' })) }, { name: 'X', costume: [{ id: '../x', text: 'a' }] }]) {
      expect((await add(ADMIN, b)).status, JSON.stringify(b).slice(0, 60)).toBe(400);
    }
    const mk = async (k, body) => {
      const r = await add(ADMIN, body);
      expect(r.status, k).toBe(200);
      R[k] = r.body.roles[r.body.roles.length - 1].id;
      return r.body;
    };
    await mk('maria', { name: 'María', group: 'familia', art: 'maria', member: ids.sofia, costume: [{ text: 'velo azul' }, { text: 'túnica' }] });
    await mk('jose', { name: 'José', group: 'familia', art: 'jose', member: ids.tomas, costume: [{ text: 'bastón' }] });
    await mk('rey', { name: 'Rey Melchor', group: 'reyes', art: 'rey', member: ids.bruno, costume: [{ text: 'corona' }, { text: 'capa roja' }, { text: 'regalo' }] });
    await mk('angel', { name: 'Ángel', group: 'angeles', art: 'angel', member: ids.camila, costume: [{ text: 'alas' }] });
    await mk('pastor', { name: 'Pastor', group: 'pastores', art: 'pastor', member: ids.martin, costume: [{ text: 'bastón' }] });
    await mk('oveja', { name: 'Oveja', group: 'animales', art: 'oveja', member: ids.ines, costume: [{ text: 'capucha' }] });
    const v = await mk('narra', { name: 'Narradora', group: 'otros', art: 'narrador', member: ids.ana });
    const rey = v.roles.find(r => r.id === R.rey);
    expect(rey).toMatchObject({ name: 'Rey Melchor', group: 'reyes', art: 'rey', member: ids.bruno, who: 'Bruno Prueba', age: 6, edit: true });
    expect(rey.costume.map(c => c.text)).toEqual(['corona', 'capa roja', 'regalo']);
    expect(new Set(rey.costume.map(c => c.id)).size).toBe(3);
    // a member may have more than one role; a role may have no one yet
    const sofiaRey = await add(ADMIN, { name: 'Estrella', group: 'otros', art: 'estrella', member: ids.sofia });
    expect(sofiaRey.status).toBe(200);
    R.estrella = sofiaRey.body.roles[sofiaRey.body.roles.length - 1].id;
    const nobody = await add(ADMIN, { name: 'Posadero', group: 'posaderos', art: 'posadero' });
    R.posadero = nobody.body.roles[nobody.body.roles.length - 1].id;
    expect(nobody.body.roles.find(r => r.id === R.posadero)).toMatchObject({ member: null, who: null, group: 'posaderos', art: 'posadero' });

    // edit: costume items keep their ids, new ones get one; ticks of a removed item go away
    const items = rey.costume;
    expect((await S.json('PUT', ed('/costume/' + R.rey), { as: ADMIN, body: { items: { [items[0].id]: 'listo', [items[2].id]: 'listo' } } })).status).toBe(200);
    const e = await S.json('PUT', ed('/roles/' + R.rey), { as: ADMIN, body: { costume: [{ id: items[0].id, text: 'corona dorada' }, { id: items[1].id, text: 'capa roja' }, { text: 'mirra' }] } });
    expect(e.status).toBe(200);
    const rey2 = e.body.roles.find(r => r.id === R.rey);
    expect(rey2.costume.map(c => c.text)).toEqual(['corona dorada', 'capa roja', 'mirra']);
    expect(rey2.costume[0].id).toBe(items[0].id);
    expect(e.body.costume[R.rey].items).toEqual({ [items[0].id]: 'listo' });
    expect((await S.req('PUT', ed('/roles/' + R.rey), { as: DAD, body: { name: 'Rey' } })).status).toBe(403);
    expect((await S.req('PUT', ed('/roles/nope'), { as: ADMIN, body: { name: 'Rey' } })).status).toBe(404);
    // move: the posadero to the top
    const m = await S.json('PUT', ed('/roles/' + R.posadero), { as: ADMIN, body: { pos: 0 } });
    expect(m.body.roles[0].id).toBe(R.posadero);
    expect((await S.req('PUT', ed('/roles/' + R.posadero), { as: ADMIN, body: { pos: 99 } })).status).toBe(400);
    // remove: gone from the list, its ticks and its script lines
    expect((await S.req('DELETE', ed('/roles/' + R.posadero), { as: DAD })).status).toBe(403);
    const d = await S.json('DELETE', ed('/roles/' + R.posadero), { as: ADMIN });
    expect(d.status).toBe(200);
    expect(d.body.roles.some(r => r.id === R.posadero)).toBe(false);
  });

  test('costumes: a person ticks their own and their own kids\'; anyone else\'s kid is a 403', async () => {
    const v = await view(DAD);
    const item = (k, i = 0) => v.roles.find(r => r.id === R[k]).costume[i].id;
    const tick = (as, k, body) => S.json('PUT', ed('/costume/' + R[k]), { as, body });
    // what Pedro may change: his kids Sofía (María), Bruno (Rey) and Camila (Ángel, 15, signs in)
    expect(v.roles.filter(r => r.edit).map(r => r.id).sort()).toEqual([R.maria, R.rey, R.angel, R.estrella].sort());
    expect((await tick(DAD, 'maria', { items: { [item('maria')]: 'listo' }, note: 'El velo lo presta la abuela' })).status).toBe(200);
    expect((await tick(DAD, 'rey', { items: { [item('rey', 1)]: 'listo' } })).status).toBe(200);
    expect((await tick(DAD, 'angel', { items: { [item('angel')]: 'listo' } })).status).toBe(200);
    expect((await tick(DAD, 'jose', { items: { [item('jose')]: 'listo' } })).status).toBe(403);      // Lola's son
    expect((await tick(DAD, 'pastor', { items: { [item('pastor')]: 'listo' } })).status).toBe(403);  // Martín: 18 and signs in
    expect((await tick(DAD, 'narra', { note: 'x' })).status).toBe(403);                             // his own mother
    // Martín ticks his own; Camila her own; Lola her son's and Inés's (no birth year, does not sign in)
    expect((await tick(GROWN, 'pastor', { items: { [item('pastor')]: 'listo' } })).status).toBe(200);
    expect((await tick(TEEN, 'angel', { note: 'Alas de cartón' })).status).toBe(200);
    expect((await tick(MOM, 'jose', { items: { [item('jose')]: 'listo' } })).status).toBe(200);
    expect((await tick(MOM, 'oveja', { items: { [item('oveja')]: 'falta' } })).status).toBe(200);
    expect((await tick(MOM, 'maria', { items: { [item('maria')]: 'falta' } })).status).toBe(403);
    // the grandmother may not tick her grandchildren's (only parents)
    expect((await tick(GRAN, 'maria', { items: { [item('maria')]: 'falta' } })).status).toBe(403);
    // the admin may tick anyone's
    expect((await tick(ADMIN, 'narra', { note: 'Lee desde el atril' })).status).toBe(200);
    // checks
    for (const b of [{ items: { [item('maria')]: 'ready' } }, { items: { nope: 'listo' } }, { items: [1] }, { note: 5 }, { note: 'x'.repeat(500) }]) {
      expect((await tick(DAD, 'maria', b)).status, JSON.stringify(b).slice(0, 50)).toBe(400);
    }
    expect((await tick(DAD, 'nope', {})).status).toBe(404);
    const after = await view(GRAN);
    expect(after.costume[R.maria]).toMatchObject({ items: { [item('maria')]: 'listo' }, note: 'El velo lo presta la abuela', by: ids.pedro });
    expect(after.costume[R.angel].note).toBe('Alas de cartón');
    // nobody may edit anything from Ana's view
    expect(after.roles.filter(r => r.edit).map(r => r.id)).toEqual([R.narra]);
  });

  test('no RSVP: the route is gone and an old file\'s answers are dropped', async () => {
    expect((await S.req('PUT', ed('/rsvp/' + ids.pedro), { as: DAD, body: { status: 'yes' } })).status).toBe(404);
    expect((await view(MOM)).rsvp).toBeUndefined();
  });

  test('the script: only an admin adds, edits, moves and removes; types, roles and lengths are checked', async () => {
    const add = (as, body) => S.json('POST', ed('/script'), { as, body });
    expect((await add(DAD, { type: 'line', text: 'Hola' })).status).toBe(403);
    expect((await S.req('PUT', ed('/script/x'), { as: DAD, body: { text: 'Hola' } })).status).toBe(403);
    expect((await S.req('DELETE', ed('/script/x'), { as: DAD })).status).toBe(403);
    for (const b of [{ type: 'poem', text: 'x' }, { type: 'line', text: '' }, { type: 'line', text: 'x', roles: ['nope'] }, { type: 'line', text: 'x', groups: ['magos'] },
      { type: 'line', text: 'x', roles: 'maria' }, { type: 'song', text: 'x', lyrics: 5 }, { type: 'line', text: 'x', after: 'nope' }, { type: 'line', text: 'x'.repeat(1300) }]) {
      expect((await add(ADMIN, b)).status, JSON.stringify(b).slice(0, 60)).toBe(400);
    }
    const ok = async (body) => { const r = await add(ADMIN, body); expect(r.status, JSON.stringify(body)).toBe(200); return r.body.script; };
    await ok({ type: 'scene', text: 'Escena 1: El camino', roles: [R.maria] });                 // a heading drops roles
    await ok({ type: 'line', text: 'Ya falta poco.', roles: [R.jose] });
    await ok({ type: 'line', text: '¡Una estrella!', roles: [R.maria, R.jose, R.maria] });
    await ok({ type: 'line', text: '¡Vamos a verlo!', groups: ['pastores'], label: 'Pastores restantes' });
    let sc = await ok({ type: 'song', text: 'Canción de prueba', groups: ['angeles'], lyrics: 'Línea uno\r\n\r\n\r\nLínea   dos\u0007' });
    expect(sc[0]).toMatchObject({ type: 'scene', roles: [], groups: [], label: '' });
    expect(sc[2].roles).toEqual([R.maria, R.jose]);
    expect(sc[4].lyrics).toBe('Línea uno\n\nLínea dos');
    // insert at the start and after a line
    sc = await ok({ type: 'stage', text: 'Se apagan las luces.', after: null });
    expect(sc[0].text).toBe('Se apagan las luces.');
    sc = await ok({ type: 'stage', text: 'Entra el ángel.', after: sc[3].id });
    expect(sc.map(l => l.type)).toEqual(['stage', 'scene', 'line', 'line', 'stage', 'line', 'song']);
    // edit: type change clears what no longer fits
    const lineId = sc[2].id;
    let r = await S.json('PUT', ed('/script/' + lineId), { as: ADMIN, body: { type: 'stage' } });
    expect(r.body.script[2]).toMatchObject({ type: 'stage', roles: [], text: 'Ya falta poco.' });
    r = await S.json('PUT', ed('/script/' + lineId), { as: ADMIN, body: { type: 'line', roles: [R.jose], text: 'Ya falta muy poco.' } });
    expect(r.body.script[2]).toMatchObject({ type: 'line', roles: [R.jose], text: 'Ya falta muy poco.' });
    // move
    r = await S.json('PUT', ed('/script/' + lineId), { as: ADMIN, body: { pos: 0 } });
    expect(r.body.script[0].id).toBe(lineId);
    expect((await S.req('PUT', ed('/script/' + lineId), { as: ADMIN, body: { pos: -1 } })).status).toBe(400);
    r = await S.json('PUT', ed('/script/' + lineId), { as: ADMIN, body: { pos: 2 } });
    expect(r.body.script[2].id).toBe(lineId);
    // delete
    const n = r.body.script.length;
    r = await S.json('DELETE', ed('/script/' + r.body.script[0].id), { as: ADMIN });
    expect(r.body.script).toHaveLength(n - 1);
    expect((await S.req('DELETE', ed('/script/nope'), { as: ADMIN })).status).toBe(404);
    // removing a role takes it off its lines
    const extra = await S.json('POST', ed('/roles'), { as: ADMIN, body: { name: 'Pastorcito' } });
    const pid = extra.body.roles[extra.body.roles.length - 1].id;
    r = await S.json('POST', ed('/script'), { as: ADMIN, body: { type: 'line', text: 'Yo también voy.', roles: [pid, R.jose] } });
    r = await S.json('DELETE', ed('/roles/' + pid), { as: ADMIN });
    expect(r.body.script[r.body.script.length - 1].roles).toEqual([R.jose]);
  });

  test('who brings what: claim and release for yourself; your own items are yours; admins see to the rest', async () => {
    const post = (as, body) => S.json('POST', ed('/bring'), { as, body });
    let r = await post(ADMIN, { text: 'Ensaladas' });
    expect(r.status).toBe(200);
    const sal = r.body.bring[0];
    expect(sal).toMatchObject({ text: 'Ensaladas', by: null, owner: null });
    r = await post(ADMIN, { text: 'Hielo', note: '3 bolsas' });
    const ice = r.body.bring[1];
    // a member's own item: theirs, and they bring it
    r = await post(MOM, { text: '  Pan de pascua ' });
    const pan = r.body.bring[2];
    expect(pan).toMatchObject({ text: 'Pan de pascua', by: ids.lola, owner: ids.lola, mine: true, own: true });
    expect((await post(MOM, { text: '' })).status).toBe(400);
    expect((await post(MOM, { text: 5 })).status).toBe(400);
    expect((await post(MOM, { text: 'x', note: 5 })).status).toBe(400);
    // claim / release
    const put = (as, id, body) => S.json('PUT', ed('/bring/' + id), { as, body });
    expect((await put(DAD, sal.id, { claim: true })).status).toBe(200);
    expect((await put(MOM, sal.id, { claim: true })).status).toBe(409);       // Pedro already brings it
    expect((await put(MOM, sal.id, { claim: false })).status).toBe(403);      // not hers to let go
    expect((await put(DAD, sal.id, { claim: 'yes' })).status).toBe(400);
    expect((await put(DAD, sal.id, { by: ids.lola })).status).toBe(403);      // only an admin assigns
    expect((await put(DAD, sal.id, { text: 'Ensalada' })).status).toBe(403);  // the organizer's item
    expect((await put(DAD, sal.id, { claim: false })).status).toBe(200);
    expect((await put(MOM, sal.id, { claim: true })).status).toBe(200);
    expect((await put(ADMIN, ice.id, { by: ids.ana })).status).toBe(200);
    expect((await put(ADMIN, ice.id, { by: 'p0000000000ff' })).status).toBe(400);
    // only who added it, or an admin, deletes it
    expect((await S.req('DELETE', ed('/bring/' + pan.id), { as: DAD })).status).toBe(403);
    expect((await S.req('DELETE', ed('/bring/' + sal.id), { as: MOM })).status).toBe(403);   // she brings it, but the organizer listed it
    expect((await put(MOM, pan.id, { text: 'Pan de pascua casero' })).status).toBe(200);
    expect((await S.req('DELETE', ed('/bring/' + pan.id), { as: MOM })).status).toBe(200);
    expect((await S.req('DELETE', ed('/bring/nope'), { as: ADMIN })).status).toBe(404);
    const v = await view(DAD);
    expect(v.bring.map(b => [b.text, b.by])).toEqual([['Ensaladas', ids.lola], ['Hielo', ids.ana]]);
    expect(v.bring[0]).toMatchObject({ mine: false, own: false });
    // at most 10 items of one's own
    for (let i = 0; i < 10; i++) expect((await post(GROWN, { text: 'Cosa ' + i })).status).toBe(200);
    expect((await post(GROWN, { text: 'Una más' })).status).toBe(400);
  });

  test('limits: at most 100 roles, 600 script items and 100 bring items', async () => {
    const f = path.join(S.dataDir, '_navidad', '2026.json');
    const doc = JSON.parse(fs.readFileSync(f, 'utf8'));
    const keep = JSON.stringify(doc);
    doc.roles = Array.from({ length: 100 }, (_, i) => ({ id: 'r' + i, name: 'Papel ' + i, group: 'otros', art: 'otro', member: null, costume: [] }));
    doc.script = Array.from({ length: 600 }, (_, i) => ({ id: 'l' + i, type: 'line', roles: [], text: 'Línea ' + i }));
    doc.bring = Array.from({ length: 100 }, (_, i) => ({ id: 'b' + i, text: 'Cosa ' + i, by: null, owner: null }));
    fs.writeFileSync(f, JSON.stringify(doc));
    expect((await S.req('POST', ed('/roles'), { as: ADMIN, body: { name: 'Uno más' } })).status).toBe(400);
    expect((await S.req('POST', ed('/script'), { as: ADMIN, body: { type: 'line', text: 'Una más' } })).status).toBe(400);
    expect((await S.req('POST', ed('/bring'), { as: ADMIN, body: { text: 'Una más' } })).status).toBe(400);
    fs.writeFileSync(f, keep);
  });

  test('a hand-written file is read back safely: bad entries dropped, never served', async () => {
    const f = path.join(S.dataDir, '_navidad', '2025.json');
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, JSON.stringify({
      v: 1, id: '2025',
      settings: { title: 'Navidad 2025', date: '2025-12-24', time: '1pm', mapUrl: 'javascript:alert(1)', program: [{ time: '12:00', text: '<b>Llegada</b>' }, { text: '' }, 'x'] },
      roles: [
        { id: 'maria', name: 'María', group: 'familia', art: 'maria', member: ids.sofia, costume: [{ id: 'velo', text: 'velo' }, { id: 'velo', text: 'otro velo' }, { id: '../x', text: 'malo' }] },
        { id: 'maria', name: 'Otra María' },
        { id: 'rey', name: 'Rey', group: 'magos', art: 'dragon', member: 'not-an-id' },
        { id: 'bad id', name: 'X' },
        { id: 'vacio', name: '   ' }
      ],
      costume: { maria: { items: { velo: 'listo', nope: 'listo', '../x': 'listo' }, note: 'ok' }, ghost: { items: {} } },
      script: [
        { id: 'a', type: 'line', roles: ['maria', 'ghost'], groups: ['familia', 'magos'], text: 'Hola' },
        { id: 'b', type: 'scene', roles: ['maria'], label: 'x', text: 'Escena' },
        { id: 'c', type: 'poem', text: 'x' },
        { id: 'a', type: 'line', text: 'repetida' },
        { id: 'd', type: 'song', text: 'Canción', lyrics: 'uno\ndos' },
        { id: 'e', type: 'stage', text: '', lyrics: 'x' }
      ],
      rsvp: { [ids.pedro]: { status: 'yes' }, [ids.ana]: { status: 'tal vez' }, junk: { status: 'yes' } },
      bring: [{ id: 'x1', text: 'Postre', by: ids.lola, owner: 'nope' }, { id: 'x2', text: '' }]
    }));
    const r = await S.json('GET', N + '/2025', { as: DAD });
    expect(r.status).toBe(200);
    expect(r.body.editions).toEqual(['2025', '2026']);
    const v = r.body.view;
    expect(v.settings).toEqual({ title: 'Navidad 2025', date: '2025-12-24', time: '', place: '', mapUrl: '', closet: '', program: [{ time: '12:00', text: '<b>Llegada</b>' }] });
    expect(v.roles.map(x => x.id)).toEqual(['maria', 'rey']);
    expect(v.roles[0].costume).toEqual([{ id: 'velo', text: 'velo' }]);
    expect(v.roles[0].age).toBe(8);                         // Sofía on 24 Dec 2025
    expect(v.roles[1]).toMatchObject({ group: 'otros', art: 'otro', member: null });
    expect(v.costume).toEqual({ maria: { items: { velo: 'listo' }, note: 'ok', at: '', by: '' } });
    expect(v.script).toEqual([
      { id: 'a', type: 'line', roles: ['maria'], groups: ['familia'], label: '', text: 'Hola', lyrics: '' },
      { id: 'b', type: 'scene', roles: [], groups: [], label: '', text: 'Escena', lyrics: '' },
      { id: 'd', type: 'song', roles: [], groups: [], label: '', text: 'Canción', lyrics: 'uno\ndos' }
    ]);
    expect(v.rsvp).toBeUndefined();                     // an old file's answers are ignored
    expect(v.bring).toEqual([{ id: 'x1', text: 'Postre', note: '', by: ids.lola, owner: null, mine: false, own: false }]);
    // the current Christmas is the latest year
    expect((await S.json('GET', N, { as: DAD })).body.current).toBe('2026');
    expect((await S.req('GET', N + '/2024', { as: DAD })).status).toBe(404);
    expect((await S.req('GET', N + '/abcd', { as: DAD })).status).toBe(404);
    fs.unlinkSync(f);
  });

  test('a new year may start from the last one\'s roles and script, with nobody cast and nothing ticked', async () => {
    expect((await S.req('PUT', N + '/2027/settings', { as: ADMIN, body: Object.assign({}, SETTINGS, { date: '2027-12-24', copyFrom: '2025' }) })).status).toBe(400);
    const r = await S.json('PUT', N + '/2027/settings', { as: ADMIN, body: Object.assign({}, SETTINGS, { date: '2027-12-24', copyFrom: '2026' }) });
    expect(r.status).toBe(200);
    const old = await view(ADMIN);   // the current one is now 2027
    expect(old.id).toBe('2027');
    expect(old.roles.length).toBeGreaterThan(0);
    expect(old.roles.every(x => x.member === null)).toBe(true);
    expect(old.costume).toEqual({});
    expect(old.bring).toEqual([]);
    expect(old.script.length).toBeGreaterThan(0);
    fs.unlinkSync(path.join(S.dataDir, '_navidad', '2027.json'));
  });

  test('the hub card: from 30 days before until the day, with my roles and costume progress', async () => {
    S.clock.now = new Date('2026-11-20T15:00:00Z');     // 34 days before
    expect((await S.json('GET', N + '/next', { as: DAD })).body).toEqual({ show: false });
    S.clock.now = new Date('2026-11-24T15:00:00Z');     // 30 days before
    let n = (await S.json('GET', N + '/next', { as: DAD })).body;
    expect(n).toMatchObject({ show: true, id: '2026', title: 'Navidad de prueba', date: '2026-12-24', time: '13:00', place: 'Casa de los abuelos', left: 30 });
    expect(n.roles.map(r => [r.name, r.who, r.age, r.done, r.total]).sort()).toEqual([
      ['Estrella', 'Sofía Prueba', 9, 0, 0], ['María', 'Sofía Prueba', 9, 1, 2], ['Rey Melchor', 'Bruno Prueba', 6, 2, 3], ['Ángel', 'Camila Prueba', 15, 1, 1]
    ].sort());
    expect(n.rsvp).toBeUndefined();
    // someone with no kids: just their own role
    n = (await S.json('GET', N + '/next', { as: GRAN })).body;
    expect(n.roles.map(r => r.name)).toEqual(['Narradora']);
    S.clock.now = new Date('2026-12-24T23:00:00Z');     // the day itself, evening in Chile
    expect((await S.json('GET', N + '/next', { as: DAD })).body).toMatchObject({ show: true, left: 0 });
    S.clock.now = new Date('2026-12-25T15:00:00Z');
    expect((await S.json('GET', N + '/next', { as: DAD })).body).toEqual({ show: false });
  });

  test('ages follow the event date; methods, ids and history copies', async () => {
    let v = await view(DAD);
    expect(v.people.find(p => p.id === ids.camila).age).toBe(15);
    await S.json('PUT', ed('/settings'), { as: ADMIN, body: { date: '2026-12-31' } });
    v = await view(DAD);
    expect(v.people.find(p => p.id === ids.camila).age).toBe(16);
    expect(v.settings.title).toBe('Navidad de prueba');   // a partial change keeps the rest
    await S.json('PUT', ed('/settings'), { as: ADMIN, body: { date: '2026-12-24' } });
    expect((await S.req('POST', ed('/settings'), { as: ADMIN, body: {} })).status).toBe(405);
    expect((await S.req('PUT', ed('/roles'), { as: ADMIN, body: {} })).status).toBe(405);
    expect((await S.req('POST', ed('/costume/' + R.maria), { as: ADMIN, body: {} })).status).toBe(405);
    expect((await S.req('PUT', ed('/nope'), { as: ADMIN, body: {} })).status).toBe(404);
    expect((await S.req('PUT', ed('/costume/' + R.maria), { as: DAD, body: '{bad json' })).status).toBe(400);
    expect((await S.req('PUT', ed('/costume/' + R.maria), { as: DAD, body: [1] })).status).toBe(400);
    expect((await S.req('POST', N, { as: ADMIN, body: {} })).status).toBe(405);
    const hist = path.join(S.dataDir, '.history', '_navidad', '2026');
    const n = fs.readdirSync(hist).length;
    expect(n).toBeGreaterThan(5);
    expect(n).toBeLessThanOrEqual(30);
    expect(S.logs.some(l => /navidad 2026: a costume ticked by p[a-f0-9]{12}/.test(l))).toBe(true);
    // emails never reach a member through the app
    expect(JSON.stringify(await view(DAD))).not.toContain('@example.com');
  });

  test('the costume closet: "Lo saco de …" only while a closet is set; it is not done, nor missing', async () => {
    S.clock.now = new Date('2026-12-05T15:00:00Z');
    let v = await view(DAD);
    const rey = v.roles.find(r => r.id === R.rey);
    const [corona, capa, regalo] = rey.costume.map(c => c.id);
    const tick = (items) => S.json('PUT', ed('/costume/' + R.rey), { as: DAD, body: { items } });
    // no closet yet: the third state is refused
    expect(v.settings.closet).toBe('');
    expect((await tick({ [corona]: 'closet' })).status).toBe(400);
    // an admin names it; it is tidied
    let r = await S.json('PUT', ed('/settings'), { as: ADMIN, body: { closet: '  Casa  de los\nabuelos ' } });
    expect(r.body.settings.closet).toBe('Casa de los abuelos');
    expect((await S.req('PUT', ed('/settings'), { as: DAD, body: { closet: 'Mi casa' } })).status).toBe(403);
    r = await tick({ [corona]: 'closet', [capa]: 'falta', [regalo]: 'listo' });
    expect(r.status).toBe(200);
    expect(r.body.costume[R.rey].items).toMatchObject({ [corona]: 'closet', [capa]: 'falta' });
    // the hub's progress counts only "listo"
    const before = (await S.json('GET', N + '/next', { as: DAD })).body.roles.find(x => x.id === R.rey);
    expect([before.done, before.total]).toEqual([1, 3]);
    // the file keeps the three states
    const file = JSON.parse(fs.readFileSync(path.join(S.dataDir, '_navidad', '2026.json'), 'utf8'));
    expect(file.costume[R.rey].items[corona]).toBe('closet');
    expect(file.settings.closet).toBe('Casa de los abuelos');
    // a bad state is still refused
    expect((await tick({ [corona]: 'armario' })).status).toBe(400);
    // the closet cleared: what was ticked stays in the file, and counts as missing again (engine)
    r = await S.json('PUT', ed('/settings'), { as: ADMIN, body: { closet: '' } });
    expect(r.body.settings.closet).toBe('');
    expect(r.body.costume[R.rey].items[corona]).toBe('closet');
    expect((await tick({ [capa]: 'closet' })).status).toBe(400);
  });

  test('the flyer: an admin uploads a checked picture; everyone signed in sees it first; replacing it drops the old one', async () => {
    const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]), Buffer.alloc(64, 7)]);
    const JPG = Buffer.concat([Buffer.from([0xFF, 0xD8, 0xFF, 0xE0]), Buffer.alloc(64, 3)]);
    const up = (as, buf, type, extra = {}) => fetch(S.base + ed('/flyer'), { method: 'POST', headers: Object.assign({ 'content-type': type, 'cf-access-jwt-assertion': FA.sign(key, { email: as }) }, extra), body: buf });
    const files = () => { try { return fs.readdirSync(path.join(S.dataDir, '_navidad', 'files')).sort(); } catch { return []; } };
    expect((await view(DAD)).flyer).toBeNull();
    // only admins, only real JPEG/PNG/WebP pictures, at most 8 MB
    expect((await up(DAD, PNG, 'image/png')).status).toBe(403);
    expect((await up(ADMIN, PNG, 'image/gif')).status).toBe(415);
    expect((await up(ADMIN, Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'), 'image/png')).status).toBe(415);
    expect((await up(ADMIN, JPG, 'image/png')).status).toBe(415);                // the bytes must match the type
    expect((await up(ADMIN, Buffer.concat([PNG, Buffer.alloc(8 * 1024 * 1024)]), 'image/png')).status).toBe(413);
    expect((await fetch(S.base + N + '/2031/flyer', { method: 'POST', headers: { 'content-type': 'image/png', 'cf-access-jwt-assertion': FA.sign(key, { email: ADMIN }) }, body: PNG })).status).toBe(404);
    expect(files()).toEqual([]);
    let r = await up(ADMIN, PNG, 'image/png');
    expect(r.status).toBe(200);
    const url = (await r.json()).flyer;
    expect(url).toMatch(/^\/api\/family\/navidad\/2026\/flyer\/[a-f0-9]{32}$/);
    expect(files()).toHaveLength(1);
    expect((await view(MOM)).flyer).toBe(url);
    // served to everyone signed in, as the picture it is, cached for good, never as a page
    const g = await S.req('GET', url, { as: MOM });
    expect(g.status).toBe(200);
    expect(g.headers.get('content-type')).toBe('image/png');
    expect(g.headers.get('x-content-type-options')).toBe('nosniff');
    expect(g.headers.get('content-security-policy')).toContain('sandbox');
    expect(g.headers.get('cache-control')).toContain('immutable');
    expect(Buffer.from(await g.arrayBuffer()).equals(PNG)).toBe(true);
    expect((await S.req('GET', url)).status).toBe(403);
    expect((await S.req('GET', ed('/flyer/' + 'a'.repeat(32)), { as: MOM })).status).toBe(404);
    expect((await S.req('GET', ed('/flyer/../2026'), { as: MOM })).status).toBe(404);
    expect((await S.req('PUT', ed('/flyer'), { as: ADMIN, body: {} })).status).toBe(405);
    // a new picture gets a new id; the old file goes
    r = await up(ADMIN, JPG, 'image/jpeg');
    const url2 = (await r.json()).flyer;
    expect(url2).not.toBe(url);
    expect(files()).toEqual([url2.split('/').pop() + '.jpg']);
    expect((await S.req('GET', url, { as: MOM })).status).toBe(404);
    // other changes keep it; a hand-written bad flyer is dropped
    await S.json('PUT', ed('/settings'), { as: ADMIN, body: { time: '13:30' } });
    expect((await view(DAD)).flyer).toBe(url2);
    expect(S.logs.some(l => /navidad 2026: a flyer uploaded by p[a-f0-9]{12}/.test(l))).toBe(true);
    // only an admin removes it
    expect((await S.req('DELETE', ed('/flyer'), { as: DAD })).status).toBe(403);
    expect((await S.json('DELETE', ed('/flyer'), { as: ADMIN })).body.flyer).toBeNull();
    expect(files()).toEqual([]);
    await S.json('PUT', ed('/settings'), { as: ADMIN, body: { time: '13:00' } });
    // a hand-written flyer must name a file this server could have made
    const NV = require('../../vps/family-navidad.js');
    for (const flyer of [{ id: '../../x', type: 'image/png' }, { id: 'a'.repeat(32), type: 'image/svg+xml' }, 'x.png', [1]]) {
      expect(NV.normalize('2026', { v: 1, flyer }).flyer).toBeNull();
    }
    expect(NV.normalize('2026', { v: 1, flyer: { id: 'b'.repeat(32), type: 'image/webp', at: 'x', by: 'y', extra: 1 } }).flyer).toEqual({ id: 'b'.repeat(32), type: 'image/webp', at: 'x', by: 'y' });
  });

  test('nicknames from the roster: in the view, the people list and the hub card', async () => {
    expect((await S.req('PUT', '/api/family/members/' + ids.sofia, { as: ADMIN, body: { nick: 'Sofi' } })).status).toBe(200);
    const v = await view(MOM);
    expect(v.people.find(p => p.id === ids.sofia)).toMatchObject({ name: 'Sofía Prueba', nick: 'Sofi', age: 9 });
    expect(v.roles.find(r => r.id === R.maria)).toMatchObject({ who: 'Sofía Prueba', nick: 'Sofi', age: 9 });
    expect(v.people.find(p => p.id === ids.bruno).nick).toBeUndefined();
    const n = (await S.json('GET', N + '/next', { as: DAD })).body;
    expect(n.roles.find(r => r.id === R.maria).nick).toBe('Sofi');
  });
});
