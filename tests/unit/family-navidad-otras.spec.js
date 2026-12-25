// @ts-check
// Navidad's other celebrations (vps/family-navidad.js `others`, js/navidad-engine.js
// parseList / shares): another lunch the family goes to, whose organizers hand the
// family a list of things to bring and tasks, split among the family in the app.
// The real handler on a bare http server (127.0.0.1, a random port) over a
// temporary data folder, Cloudflare Access played by tests/helpers/fake-access.js.
// Who may claim, let go and assign (guests included), what only an admin does,
// the checks and limits, a hand-written file read back safely, the gating while
// Navidad is off, and the forgiving reader of a list pasted from a sheet. Every
// person, email, place, item and task is invented.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const zlib = require('zlib');
const FS = require('../../vps/family-site.js');
const NV = require('../../vps/family-navidad.js');
const E = require('../../js/navidad-engine.js');
const access = require('../../vps/cf-access.js');
const FA = require('../helpers/fake-access.js');

const REPO = path.join(__dirname, '..', '..');
const ADMIN = 'organiza@example.com';
const DAD = 'pedro.prueba@example.com';     // Pedro (T2)
const MOM = 'lola.ejemplo@example.com';     // Lola (T3)
const GUEST = 'raul.visita@example.com';    // Raúl, a guest who signs in
const key = FA.makeKey('nav-otras');

const TREE = {
  v: 1, imp: null, cfg: { map: {} },
  P: {
    T1: { g: 'Ana', s: 'Prueba', e: [['BIRT', '10 JAN 1950']], fs: ['F1'] },
    T2: { g: 'Pedro', s: 'Prueba', e: [['BIRT', '4 MAR 1980']], fc: ['F1'] },
    T3: { g: 'Lola', s: 'Ejemplo', e: [['BIRT', '4 JUL 1985']] }
  },
  F: { F1: { w: 'T1', c: ['T2'] } }
};

/** @type {any} */ let jwks;
test.beforeAll(async () => { jwks = await FA.jwksServer([key]); });
test.afterAll(async () => { await new Promise(r => jwks.server.close(r)); });

async function start() {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'family-navotras-'));
  const dir = path.join(dataDir, '_household');
  fs.mkdirSync(dir, { recursive: true });
  const d = zlib.gzipSync(Buffer.from(JSON.stringify(TREE))).toString('base64');
  fs.writeFileSync(path.join(dir, 'family_tree_1.json'), JSON.stringify({ i: 1, ts: 1000, d }));
  fs.writeFileSync(path.join(dir, 'family_tree.json'), JSON.stringify({ v: 2, ts: 1000, parts: 1, enc: 'gzip64', len: d.length, people: 3 }));
  const logs = [];
  const verifier = access.createVerifier({ team: FA.TEAM, aud: FA.AUD, certsUrl: jwks.url });
  const server = http.createServer(FS.createHandler({ openDoor: true, dataDir, rootDir: REPO, verifier, admins: [ADMIN], log: (m) => logs.push(m), now: () => new Date('2026-12-05T15:00:00Z') }));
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
  return { dataDir, logs, req, json, close };
}

test.describe('Navidad: other celebrations on the family site', () => {
  test.describe.configure({ mode: 'serial' });
  /** @type {any} */ let S;
  const ids = /** @type {Record<string, string>} */ ({});
  const N = '/api/family/navidad';
  const ed = (rest) => N + '/2026' + rest;
  const view = async (as) => (await S.json('GET', N, { as })).body.view;
  let O = '';                        // the celebration's id
  const ou = (rest = '') => ed('/others/' + O + rest);

  test.beforeAll(async () => {
    S = await start();
    await S.json('GET', '/api/me', { as: ADMIN });
    const add = async (body) => (await S.json('POST', '/api/family/members', { as: ADMIN, body })).body.id;
    ids.ana = await add({ treeId: 'T1' });
    ids.pedro = await add({ treeId: 'T2', email: DAD });
    ids.lola = await add({ treeId: 'T3', email: MOM });
    ids.raul = await add({ name: 'Raúl Visita', email: GUEST, guest: true, host: ids.pedro });
    ids.nina = await add({ name: 'Nina Visita', guest: true, host: ids.raul });   // a guest who does not sign in
    for (const e of [DAD, MOM, GUEST]) await S.json('GET', '/api/me', { as: e });
  });
  test.afterAll(async () => { await S.close(); });

  test('while Navidad is off, no celebration route answers', async () => {
    for (const [m, u] of [['POST', ed('/others')], ['PUT', ed('/others/o1')], ['PUT', ed('/others/o1/bring/i1')], ['POST', ed('/others/o1/import')]]) {
      expect((await S.req(m, u, { as: ADMIN, body: {} })).status, m + ' ' + u).toBe(404);
    }
    expect((await S.req('PUT', '/api/family/config', { as: ADMIN, body: { apps: { navidad: true } } })).status).toBe(200);
    // no Christmas yet: nothing to add a celebration to
    expect((await S.req('POST', ed('/others'), { as: ADMIN, body: { title: 'Campo' } })).status).toBe(404);
    expect((await S.req('PUT', ed('/settings'), { as: ADMIN, body: { title: 'Navidad de prueba', date: '2026-12-24' } })).status).toBe(200);
    expect((await view(DAD)).others).toEqual([]);
  });

  test('only an admin adds, edits, moves and removes a celebration; every field is checked; at most 5', async () => {
    const post = (as, body) => S.json('POST', ed('/others'), { as, body });
    expect((await post(DAD, { title: 'Campo' })).status).toBe(403);
    for (const b of [{}, { title: '  ' }, { title: 5 }, { title: 'X', date: '2026-13-01' }, { title: 'X', date: '25/12' }, { title: 'X', time: '9:00' }, { title: 'X', place: 3 }, { title: 'X', note: 'x'.repeat(700) }, [1]]) {
      expect((await post(ADMIN, b)).status, JSON.stringify(b).slice(0, 60)).toBe(400);
    }
    const r = await post(ADMIN, { title: '  Almuerzo\nen el campo ', date: '2026-12-25', time: '13:30', place: 'Parcela Los Robles', note: 'Llevar sombrero' });
    expect(r.status).toBe(200);
    O = r.body.others[0].id;
    expect(O).toMatch(/^[A-Za-z0-9][A-Za-z0-9_-]{0,23}$/);
    expect(r.body.others[0]).toEqual({ id: O, title: 'Almuerzo en el campo', date: '2026-12-25', time: '13:30', place: 'Parcela Los Robles', note: 'Llevar sombrero', bring: [], tasks: [] });
    // the title is kept short (it names a tab)
    const long = await post(ADMIN, { title: 'x'.repeat(90), date: '' });
    expect(long.body.others[1].title).toHaveLength(40);
    const id2 = long.body.others[1].id;
    // edit: a partial change keeps the rest; an admin only
    expect((await S.req('PUT', ed('/others/' + id2), { as: MOM, body: { title: 'Mía' } })).status).toBe(403);
    let e = await S.json('PUT', ed('/others/' + id2), { as: ADMIN, body: { title: 'Once de la tarde', time: '17:00' } });
    expect(e.body.others[1]).toMatchObject({ title: 'Once de la tarde', time: '17:00', date: '' });
    expect((await S.req('PUT', ed('/others/' + id2), { as: ADMIN, body: { date: 'mañana' } })).status).toBe(400);
    // move it first, then back
    e = await S.json('PUT', ed('/others/' + id2), { as: ADMIN, body: { pos: 0 } });
    expect(e.body.others.map(o => o.id)).toEqual([id2, O]);
    expect((await S.req('PUT', ed('/others/' + id2), { as: ADMIN, body: { pos: 5 } })).status).toBe(400);
    await S.json('PUT', ed('/others/' + id2), { as: ADMIN, body: { pos: 1 } });
    // at most five
    for (let i = 0; i < 3; i++) expect((await post(ADMIN, { title: 'Extra ' + i })).status).toBe(200);
    expect((await post(ADMIN, { title: 'Sexta' })).status).toBe(400);
    // remove: an admin only
    const v = await view(ADMIN);
    expect((await S.req('DELETE', ed('/others/' + id2), { as: DAD })).status).toBe(403);
    for (const o of v.others.filter(x => x.id !== O)) expect((await S.req('DELETE', ed('/others/' + o.id), { as: ADMIN })).status).toBe(200);
    expect((await view(DAD)).others.map(o => o.id)).toEqual([O]);
    expect((await S.req('DELETE', ed('/others/nope'), { as: ADMIN })).status).toBe(404);
    expect((await S.req('GET', ed('/others'), { as: ADMIN })).status).toBe(405);
  });

  test('items and tasks: only an admin adds, edits, moves and removes them; fields are checked', async () => {
    expect((await S.req('POST', ou('/bring'), { as: DAD, body: { text: 'Pan' } })).status).toBe(403);
    expect((await S.req('POST', ou('/tasks'), { as: GUEST, body: { text: 'Barrer' } })).status).toBe(403);
    for (const b of [{ text: '' }, { text: 5 }, { text: 'x', qty: 5 }, { text: 'x', group: [] }, { text: 'x', note: 1 }]) {
      expect((await S.req('POST', ou('/bring'), { as: ADMIN, body: b })).status, JSON.stringify(b)).toBe(400);
    }
    for (const b of [{ text: 'x', when: 'mañana' }, { text: 'x', everyone: 'si' }, { text: ' ' }]) {
      expect((await S.req('POST', ou('/tasks'), { as: ADMIN, body: b })).status, JSON.stringify(b)).toBe(400);
    }
    const add = async (list, body) => { const r = await S.json('POST', ou('/' + list), { as: ADMIN, body }); expect(r.status, JSON.stringify(body)).toBe(200); const o = r.body.others[0]; return o[list][o[list].length - 1]; };
    const pernil = await add('bring', { group: 'Almuerzo', text: 'Pernil', qty: '8 kg', note: 'cocido' });
    expect(pernil).toEqual({ id: pernil.id, group: 'Almuerzo', text: 'Pernil', qty: '8 kg', note: 'cocido', by: null });
    const fruta = await add('bring', { group: 'Postres', text: 'Fruta picada', qty: '3 fuentes' });
    const sin = await add('bring', { text: 'Servilletas' });
    expect(sin.group).toBe('Otros');
    const toldos = await add('tasks', { when: 'antes', text: 'Armar los toldos' });
    const recoger = await add('tasks', { when: 'despues', text: 'Recoger y ordenar', everyone: true, by: ids.lola });
    expect(recoger).toMatchObject({ everyone: true, by: null });           // an everyone task has no `by`
    const piscina = await add('tasks', { text: 'Cuidar la piscina (turno 1)', by: ids.nina });
    expect(piscina).toMatchObject({ when: 'otros', everyone: false, by: ids.nina });
    expect((await S.req('POST', ou('/tasks'), { as: ADMIN, body: { text: 'x', by: 'p0000000000ff' } })).status).toBe(400);
    // edit and move: an admin only
    expect((await S.req('PUT', ou('/bring/' + fruta.id), { as: DAD, body: { qty: '4 fuentes' } })).status).toBe(403);
    let r = await S.json('PUT', ou('/bring/' + fruta.id), { as: ADMIN, body: { qty: '4 fuentes', group: 'Postres y dulces' } });
    expect(r.body.others[0].bring[1]).toMatchObject({ text: 'Fruta picada', qty: '4 fuentes', group: 'Postres y dulces' });
    r = await S.json('PUT', ou('/bring/' + sin.id), { as: ADMIN, body: { pos: 0 } });
    expect(r.body.others[0].bring.map(b => b.text)).toEqual(['Servilletas', 'Pernil', 'Fruta picada']);
    expect((await S.req('PUT', ou('/bring/' + sin.id), { as: ADMIN, body: { pos: 3 } })).status).toBe(400);
    expect((await S.req('PUT', ou('/tasks/' + toldos.id), { as: ADMIN, body: { when: 'luego' } })).status).toBe(400);
    // removing: an admin only
    expect((await S.req('DELETE', ou('/bring/' + sin.id), { as: DAD })).status).toBe(403);
    expect((await S.req('DELETE', ou('/bring/' + sin.id), { as: ADMIN })).status).toBe(200);
    expect((await S.req('DELETE', ou('/bring/' + sin.id), { as: ADMIN })).status).toBe(404);
    expect((await S.req('PUT', ou('/cosas/x'), { as: ADMIN, body: {} })).status).toBe(404);
    expect((await S.req('PUT', ed('/others/nope/bring/' + pernil.id), { as: ADMIN, body: {} })).status).toBe(404);
  });

  test('claim and let go for yourself, guests included; an admin assigns anyone on the roster or nobody', async () => {
    const o = (await view(ADMIN)).others[0];
    const pernil = o.bring.find(b => b.text === 'Pernil'), fruta = o.bring.find(b => b.text === 'Fruta picada');
    const toldos = o.tasks.find(t => t.text === 'Armar los toldos'), recoger = o.tasks.find(t => t.text === 'Recoger y ordenar');
    const piscina = o.tasks.find(t => t.text.startsWith('Cuidar'));
    const put = (as, list, id, body) => S.json('PUT', ou('/' + list + '/' + id), { as, body });
    expect((await put(DAD, 'bring', pernil.id, { claim: true })).status).toBe(200);
    expect((await put(MOM, 'bring', pernil.id, { claim: true })).status).toBe(409);      // Pedro has it
    expect((await put(MOM, 'bring', pernil.id, { claim: false })).status).toBe(403);     // not hers to let go
    expect((await put(DAD, 'bring', pernil.id, { claim: 'yes' })).status).toBe(400);
    expect((await put(DAD, 'bring', pernil.id, { by: ids.lola })).status).toBe(403);     // only an admin assigns
    expect((await put(DAD, 'bring', pernil.id, { claim: true, text: 'Pernil grande' })).status).toBe(403);
    expect((await put(DAD, 'bring', pernil.id, { claim: false })).status).toBe(200);
    expect((await put(MOM, 'bring', pernil.id, { claim: true })).status).toBe(200);
    // a guest who signs in takes a task for himself
    expect((await put(GUEST, 'tasks', toldos.id, { claim: true })).status).toBe(200);
    // an everyone task is nobody's to claim
    expect((await put(DAD, 'tasks', recoger.id, { claim: true })).status).toBe(400);
    expect((await put(ADMIN, 'tasks', recoger.id, { by: ids.pedro })).status).toBe(400);
    // the admin: a guest who does not sign in, nobody, or not on the roster
    expect((await put(ADMIN, 'bring', fruta.id, { by: ids.nina })).status).toBe(200);
    expect((await put(ADMIN, 'bring', fruta.id, { by: 'p0000000000ff' })).status).toBe(400);
    expect((await put(ADMIN, 'tasks', piscina.id, { by: null })).status).toBe(200);
    expect((await put(ADMIN, 'tasks', piscina.id, { everyone: false, by: ids.ana })).status).toBe(200);
    // turning a task into everyone's clears who had it
    let r = await put(ADMIN, 'tasks', toldos.id, { everyone: true });
    expect(r.body.others[0].tasks.find(t => t.id === toldos.id)).toMatchObject({ everyone: true, by: null });
    r = await put(ADMIN, 'tasks', toldos.id, { everyone: false, by: ids.raul });
    expect(r.body.others[0].tasks.find(t => t.id === toldos.id)).toMatchObject({ everyone: false, by: ids.raul });
    // an admin lets go of anyone's
    expect((await put(ADMIN, 'bring', pernil.id, { claim: false })).status).toBe(200);
    expect((await put(DAD, 'bring', pernil.id, { claim: true })).status).toBe(200);
    // what everyone sees, and the summary by person
    const v = await view(MOM);
    const ov = v.others[0];
    expect(ov.bring.map(b => [b.text, b.by])).toEqual([['Pernil', ids.pedro], ['Fruta picada', ids.nina]]);
    const sh = E.shares(ov);
    expect(sh.pending).toBe(0);
    expect(sh.everyone).toBe(1);
    expect(sh.people.map(p => [p.member, p.bring.map(b => b.text).concat(p.tasks.map(t => t.text))])).toEqual([
      [ids.pedro, ['Pernil']], [ids.nina, ['Fruta picada']], [ids.raul, ['Armar los toldos']], [ids.ana, ['Cuidar la piscina (turno 1)']]
    ]);
    expect(JSON.stringify(v)).not.toContain('@example.com');
    expect(S.logs.some(l => /navidad 2026: an item changed by p[a-f0-9]{12}/.test(l))).toBe(true);
    const hist = path.join(S.dataDir, '.history', '_navidad', '2026');
    expect(fs.readdirSync(hist).length).toBeGreaterThan(5);
  });

  test('import: an admin adds a pasted list in one go, all or nothing, within the limits', async () => {
    const bring = E.parseList('Grupo\tQué\tCantidad\nAperitivo\tAceitunas\t2 kg\n\tQueso\t1 kg\tlaminado\n\nBebestibles | Jugo | 10 litros\n', 'bring').rows;
    const tasks = E.parseList('ANTES\nPoner las mesas\nDURANTE | Servir el café | | TODOS\n', 'tasks').rows;
    expect((await S.req('POST', ou('/import'), { as: DAD, body: { bring } })).status).toBe(403);
    expect((await S.req('POST', ou('/import'), { as: ADMIN, body: {} })).status).toBe(400);
    expect((await S.req('POST', ou('/import'), { as: ADMIN, body: { bring: 'x' } })).status).toBe(400);
    const before = (await view(ADMIN)).others[0];
    // one bad row: nothing is added
    expect((await S.req('POST', ou('/import'), { as: ADMIN, body: { bring, tasks: [...tasks, { when: 'nunca', text: 'x' }] } })).status).toBe(400);
    expect((await view(ADMIN)).others[0]).toEqual(before);
    const r = await S.json('POST', ou('/import'), { as: ADMIN, body: { bring, tasks } });
    expect(r.status).toBe(200);
    const o = r.body.others[0];
    expect(o.bring.slice(-3).map(b => [b.group, b.text, b.qty, b.note, b.by])).toEqual([['Aperitivo', 'Aceitunas', '2 kg', '', null], ['Aperitivo', 'Queso', '1 kg', 'laminado', null], ['Bebestibles', 'Jugo', '10 litros', '', null]]);
    expect(o.tasks.slice(-2).map(t => [t.when, t.text, t.everyone, t.by])).toEqual([['antes', 'Poner las mesas', false, null], ['durante', 'Servir el café', true, null]]);
    expect(new Set(o.bring.map(b => b.id)).size).toBe(o.bring.length);
    expect(E.shares(o).pending).toBe(4);
    // 100 items at most
    const many = Array.from({ length: 100 - o.bring.length + 1 }, (_, i) => ({ group: 'Otros', text: 'Cosa ' + i }));
    expect((await S.req('POST', ou('/import'), { as: ADMIN, body: { bring: many } })).status).toBe(400);
    expect((await S.req('POST', ou('/import'), { as: ADMIN, body: { bring: many.slice(1) } })).status).toBe(200);
    expect((await S.req('POST', ou('/bring'), { as: ADMIN, body: { text: 'Una más' } })).status).toBe(400);
  });

  test('a hand-written file is read back safely: bad entries dropped, limits kept, never served', async () => {
    const f = path.join(S.dataDir, '_navidad', '2025.json');
    const item = (i) => ({ id: 'i' + i, group: 'G', text: 'Cosa ' + i, by: null });
    fs.writeFileSync(f, JSON.stringify({
      v: 1, id: '2025', settings: { title: 'Navidad 2025', date: '2025-12-24' },
      others: [
        { id: 'campo', title: 'Campo', date: '2025-13-40', time: '1pm', place: '<b>Parcela</b>', note: 5,
          bring: [{ id: 'a', group: '', text: 'Pan', qty: 'x'.repeat(50), by: ids.pedro }, { id: 'a', text: 'Repetido' }, { id: '../x', text: 'Malo' }, { id: 'b', text: '  ' }, { id: 'c', text: 'Vino', by: 'nope' }, 'x'],
          tasks: [{ id: 't1', when: 'luego', text: 'Barrer', by: ids.lola }, { id: 't2', when: 'antes', text: 'Recoger', everyone: true, by: ids.lola }, { id: 't3', text: 'Ordenar', everyone: 'yes', by: ids.ana }] },
        { id: 'campo', title: 'Otra con el mismo id' },
        { id: 'sin', title: '   ' },
        { id: 'bad id', title: 'X' },
        { id: 'grande', title: 'Grande', bring: Array.from({ length: 105 }, (_, i) => item(i)), tasks: Array.from({ length: 105 }, (_, i) => ({ id: 't' + i, text: 'Tarea ' + i })) },
        { id: 'o3', title: 'Tres' }, { id: 'o4', title: 'Cuatro' }, { id: 'o5', title: 'Cinco' }, { id: 'o6', title: 'Seis' }
      ]
    }));
    const v = (await S.json('GET', N + '/2025', { as: DAD })).body.view;
    expect(v.others.map(o => o.id)).toEqual(['campo', 'grande', 'o3', 'o4', 'o5']);
    const c = v.others[0];
    expect(c).toMatchObject({ title: 'Campo', date: '', time: '', place: '<b>Parcela</b>', note: '' });
    expect(c.bring).toEqual([{ id: 'a', group: 'Otros', text: 'Pan', qty: 'x'.repeat(30), note: '', by: ids.pedro }, { id: 'c', group: 'Otros', text: 'Vino', qty: '', note: '', by: null }]);
    expect(c.tasks).toEqual([
      { id: 't1', when: 'otros', text: 'Barrer', note: '', everyone: false, by: ids.lola },
      { id: 't2', when: 'antes', text: 'Recoger', note: '', everyone: true, by: null },
      { id: 't3', when: 'otros', text: 'Ordenar', note: '', everyone: false, by: ids.ana }
    ]);
    expect(v.others[1].bring).toHaveLength(100);
    expect(v.others[1].tasks).toHaveLength(100);
    expect(NV.normalizeOther({ id: 'x', title: 'X', bring: 'nada', tasks: null })).toEqual({ id: 'x', title: 'X', date: '', time: '', place: '', note: '', bring: [], tasks: [] });
    expect(NV.normalizeOther({ id: 'x' })).toBeNull();
    // an old file without celebrations has none
    expect(NV.normalize('2024', { v: 1 }).others).toEqual([]);
    fs.unlinkSync(f);
  });
});

test.describe('parseList: a list pasted from a sheet', () => {
  test('items: tabs or pipes, blank lines, a header row, an empty group keeps the one above', () => {
    const r = E.parseList([
      'Grupo\tQué\tCantidad\tNota',
      'Aperitivo\tAceitunas\t2 kg\t',
      '\tPapas fritas\t6 bolsas\tsin sal',
      '',
      '   ',
      'Almuerzo | Pernil | 8 kg | cocido | bien',
      ' | Ensalada surtida | 2 fuentes',
      'Pan amasado',
      '\t\t\t',
      'Postres|   |3'
    ].join('\r\n'), 'bring');
    expect(r.rows).toEqual([
      { group: 'Aperitivo', text: 'Aceitunas', qty: '2 kg', note: '' },
      { group: 'Aperitivo', text: 'Papas fritas', qty: '6 bolsas', note: 'sin sal' },
      { group: 'Almuerzo', text: 'Pernil', qty: '8 kg', note: 'cocido · bien' },
      { group: 'Almuerzo', text: 'Ensalada surtida', qty: '2 fuentes', note: '' },
      { group: 'Almuerzo', text: 'Pan amasado', qty: '', note: '' }
    ]);
    expect(r.skipped).toBe(1);                       // "Postres" with no text
    // with no group at all: "Otros"; long cells are cut
    const s = E.parseList('Hielo\n|' + 'x'.repeat(100) + '|' + 'k'.repeat(40), 'bring').rows;
    expect(s[0]).toEqual({ group: 'Otros', text: 'Hielo', qty: '', note: '' });
    expect(s[1].text).toHaveLength(80);
    expect(s[1].qty).toHaveLength(30);
  });

  test('tasks: moments in a column or as a heading line, TODOS means everyone, the text alone is fine', () => {
    const r = E.parseList([
      'Momento | Tarea | Nota',
      'ANTES',
      'Armar los toldos',
      'Cuidar el columpio (turno 1) | | TODOS',
      'Durante\tServir bebidas\tcon hielo',
      'DESPUÉS: | Guardar los toldos',
      'después | Lavar la loza | Todos | al final',
      'Otros | Llevar las sillas de vuelta',
      '',
      'Sacar la basura'
    ].join('\n'), 'tasks');
    expect(r.rows).toEqual([
      { when: 'antes', text: 'Armar los toldos', note: '', everyone: false },
      { when: 'antes', text: 'Cuidar el columpio (turno 1)', note: '', everyone: true },
      { when: 'durante', text: 'Servir bebidas', note: 'con hielo', everyone: false },
      { when: 'despues', text: 'Guardar los toldos', note: '', everyone: false },
      { when: 'despues', text: 'Lavar la loza', note: 'al final', everyone: true },
      { when: 'otros', text: 'Llevar las sillas de vuelta', note: '', everyone: false },
      { when: 'otros', text: 'Sacar la basura', note: '', everyone: false }
    ]);
    expect(r.skipped).toBe(0);
    expect(E.parseList('', 'tasks')).toEqual({ rows: [], skipped: 0 });
    expect(E.parseList('ANTES | ', 'tasks').rows).toEqual([]);
  });

  test('at most the room left: the rest is counted as not read', () => {
    const text = Array.from({ length: 8 }, (_, i) => 'G | Cosa ' + i).join('\n');
    const r = E.parseList(text, 'bring', 5);
    expect(r.rows).toHaveLength(5);
    expect(r.skipped).toBe(3);
  });

  test('shares and groups: who takes what, what is still free; groups in the order they appear', () => {
    const o = {
      bring: [{ group: 'Postres', text: 'Torta', by: 'pB' }, { group: 'Almuerzo', text: 'Pernil', by: 'pA' }, { group: 'postres', text: 'Helado', by: null }],
      tasks: [{ when: 'antes', text: 'Toldos', by: 'pA', everyone: false }, { when: 'despues', text: 'Recoger', by: null, everyone: true }, { when: 'otros', text: 'Basura', by: null, everyone: false }]
    };
    expect(E.shares(o)).toEqual({
      people: [{ member: 'pB', bring: [o.bring[0]], tasks: [] }, { member: 'pA', bring: [o.bring[1]], tasks: [o.tasks[0]] }],
      pending: 2, everyone: 1
    });
    expect(E.groupsOf(o.bring).map(g => [g.group, g.items.length])).toEqual([['Postres', 2], ['Almuerzo', 1]]);
    expect(E.shares(null)).toEqual({ people: [], pending: 0, everyone: 0 });
  });
});
