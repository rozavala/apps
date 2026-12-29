// @ts-check
// vps/family-trivia.js through vps/family-site.js: "¿Cuánto sabes de la
// familia?", the quiz made from Recuerdos and the family tree. The real handler
// on a bare http server (127.0.0.1, a random port) over a temporary data folder,
// Cloudflare Access played by tests/helpers/fake-access.js. The app off (no page,
// no API, no card), on; the checks on every parameter; the answers kept on the
// server (a round never holds one); a question made again from its id, and gone
// when the data changed; the rate limit; people limited to a circle and an
// admin's preview get a 404 (it is not one of LIMITED_APPS); it writes nothing.
// Every person, place, date and word is invented.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const zlib = require('zlib');
const FS = require('../../vps/family-site.js');
const FTS = require('../../vps/family-trivia.js');
const access = require('../../vps/cf-access.js');
const FA = require('../helpers/fake-access.js');

const REPO = path.join(__dirname, '..', '..');
const T = '/api/family/trivia';
const key = FA.makeKey('trivia');
const E = { admin: 'organiza@example.com', ana: 'ana.prueba@example.com', lim: 'rama.sola@example.com' };

// Ana + Pedro -> Rosa, Tomás; Rosa + Luis -> Clara. Marta is Pedro's sister.
const TREE = {
  v: 1, imp: null, cfg: { map: {} },
  P: {
    I1: { g: 'Ana', s: 'Prueba', z: 'F', e: [{ t: 'BIRT', d: '7 DEC 1950' }], fc: [] },
    I2: { g: 'Pedro', s: 'Ejemplo', z: 'M', e: [{ t: 'BIRT', d: '1948' }], fc: ['F0'] },
    I3: { g: 'Rosa', s: 'Ejemplo', z: 'F', e: [{ t: 'BIRT', d: '1975' }], fc: ['F1'] },
    I4: { g: 'Tomás', s: 'Ejemplo', z: 'M', e: [{ t: 'BIRT', d: '1978' }], fc: ['F1'] },
    I5: { g: 'Luis', s: 'Muestra', z: 'M', e: [{ t: 'BIRT', d: '1974' }], fc: [] },
    I6: { g: 'Clara', s: 'Muestra', z: 'F', e: [{ t: 'BIRT', d: '2001' }], fc: ['F2'] },
    I7: { g: 'Marta', s: 'Ejemplo', z: 'F', e: [{ t: 'BIRT', d: '1946' }], fc: ['F0'] },
    I8: { g: 'Gabriel', s: 'Antiguo', z: 'M', e: [], fc: ['F0'] },
    I9: { g: 'Inés', s: 'Antigua', z: 'F', e: [], fc: [] }
  },
  F: {
    F0: { h: 'I8', w: 'I9', c: ['I2', 'I7'] },
    F1: { h: 'I2', w: 'I1', c: ['I3', 'I4'] },
    F2: { h: 'I5', w: 'I3', c: ['I6'] }
  }
};
const JPEG = Buffer.concat([Buffer.from([0xFF, 0xD8, 0xFF, 0xE0]), Buffer.alloc(200, 9)]);
const person = (n, id, unsure) => Object.assign({ name: n, tree: id }, unsure ? { unsure: true } : {});
const seg = (id, i, o) => Object.assign({ id, start: i * 100, end: i * 100 + 100, summary: 'Un rato tranquilo.', clip: id + '.mp4', poster: id + '.jpg' }, o);
const TAPE = {
  v: 1, id: 'cinta-uno', title: 'Cinta Uno', collection: 'Videos de prueba',
  segments: [
    seg('cinta-uno-01', 0, { date: { y: 1980, m: 1, d: 5 }, title: 'Paseo al cerro', place: 'Villa Inventada', people: [person('Ana', 'I1'), person('Pedro', 'I2')] }),
    seg('cinta-uno-02', 1, { date: { y: 1986, m: 2, d: 6 }, title: 'El bote', place: 'Pueblo Norte', people: [person('Rosa', 'I3'), person('Tomás', 'I4')] }),
    seg('cinta-uno-03', 2, { date: { y: 1992, m: 3, d: 7 }, title: 'La plaza', place: 'Puerto Lejano', people: [person('Marta', 'I7'), person('Pedro', 'I2')] }),
    seg('cinta-uno-04', 3, { date: { y: 1998, m: 4, d: 8 }, title: 'Castillos de arena', place: 'Caleta Sur', people: [person('Rosa', 'I3'), person('Luis', 'I5')] })
  ]
};
const TAPE2 = {
  v: 1, id: 'cinta-dos', title: 'Cinta Dos', collection: 'Videos de prueba',
  segments: [
    seg('cinta-dos-01', 0, { date: { y: 2004, m: 5, d: 9 }, title: 'Jardín', place: 'Villa Inventada', people: [person('Clara', 'I6'), person('Rosa', 'I3')] }),
    seg('cinta-dos-02', 1, { date: { y: 2010, m: 6, d: 10 }, title: 'Columpios', place: 'Pueblo Norte', people: [person('Clara', 'I6'), person('Luis', 'I5')] }),
    seg('cinta-dos-03', 2, { date: { y: 2016, m: 7, d: 11 }, title: 'Vista al mar', place: 'Caleta Sur', people: [person('Tomás', 'I4')] }),
    seg('cinta-dos-04', 3, { date: { y: 2001, m: 8, d: 12 }, title: 'Visita a la clínica', place: 'Puerto Lejano', people: [person('Ana', 'I1')] })
  ]
};
const LUGARES = {
  v: 1,
  spots: [
    { id: 'villa', name: 'Villa Inventada', lat: -33.0, lng: -71.0 },
    { id: 'norte', name: 'Pueblo Norte', lat: -27.0, lng: -70.5 },
    { id: 'sur', name: 'Caleta Sur', lat: -41.5, lng: -73.0 },
    { id: 'lejos', name: 'Puerto Lejano', lat: 38.7, lng: -9.1 }
  ],
  places: { 'Villa Inventada': ['villa'], 'Pueblo Norte': ['norte'], 'Caleta Sur': ['sur'], 'Puerto Lejano': ['lejos'] }
};
const DICHOS = { v: 1, dichos: [{ id: 'brindis-uno', seg: 'cinta-uno-03', t0: 1, t1: 5, kind: 'brindis', title: 'Marta brinda', text: 'Por los que vinieron de lejos, salud.', who: [person('Marta', 'I7')] }] };

/** @type {any} */ let jwks;
test.beforeAll(async () => { jwks = await FA.jwksServer([key]); });
test.afterAll(async () => { await new Promise(r => jwks.server.close(r)); });

function seed(dataDir) {
  const put = (rel, data) => { const f = path.join(dataDir, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, Buffer.isBuffer(data) || typeof data === 'string' ? data : JSON.stringify(data, null, 1)); };
  const d = zlib.gzipSync(Buffer.from(JSON.stringify(TREE))).toString('base64');
  put('_household/family_tree_1.json', JSON.stringify({ i: 1, ts: 7, d }));
  put('_household/family_tree.json', JSON.stringify({ v: 2, ts: 7, parts: 1, enc: 'gzip64', len: d.length, people: 9 }));
  put('_recuerdos/videos/cinta-uno.json', TAPE);
  put('_recuerdos/videos/cinta-dos.json', TAPE2);
  put('_recuerdos/lugares.json', LUGARES);
  put('_recuerdos/dichos.json', DICHOS);
  for (const s of TAPE.segments.concat(TAPE2.segments)) put('_recuerdos/posters/' + s.poster, JPEG);
  return put;
}
/** every file under a folder, with its size and time (to see that nothing was written) */
function snapshot(dir) {
  const out = {};
  (function walk(d) {
    for (const f of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, f.name);
      if (f.isDirectory()) walk(p); else { const s = fs.statSync(p); out[path.relative(dir, p)] = s.size + ':' + s.mtimeMs; }
    }
  })(dir);
  return out;
}

test.describe('¿Cuánto sabes de la familia? on the family site', () => {
  test.describe.configure({ mode: 'serial' });
  /** @type {any} */ let S;
  let circle = '';
  const clock = { now: new Date('2026-12-07T20:00:00Z') };
  function req(method, url, as, o = {}) {
    const headers = Object.assign({}, o.headers || {});
    const email = as === 'preview' ? E.admin : E[as] || as;
    if (email) headers['cf-access-jwt-assertion'] = FA.sign(key, { email });
    if (as === 'preview') headers.cookie = 'zs_circulo=' + circle;
    let body = method === 'GET' || method === 'HEAD' ? undefined : o.body;
    if (body !== undefined && !Buffer.isBuffer(body)) { body = typeof body === 'string' ? body : JSON.stringify(body); headers['content-type'] = 'application/json'; }
    return fetch(S.base + url, { method, headers, body, redirect: 'manual' });
  }
  const json = async (method, url, as, o) => { const r = await req(method, url, as, o); const t = await r.text(); let b = null; try { b = JSON.parse(t); } catch {} return { status: r.status, body: b, text: t }; };
  const ok = async (method, url, as, body) => { const r = await json(method, url, as, { body }); expect(r.status, method + ' ' + url + ' ' + r.text).toBe(200); return r.body; };

  test.beforeAll(async () => {
    const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'family-trivia-'));
    const put = seed(dataDir);
    const verifier = access.createVerifier({ team: FA.TEAM, aud: FA.AUD, certsUrl: jwks.url });
    const server = http.createServer(FS.createHandler({ openDoor: true, dataDir, rootDir: REPO, verifier, admins: [E.admin], log: () => {}, now: () => clock.now, activity: { flushMs: -1 } }));
    await new Promise(r => server.listen(0, '127.0.0.1', () => r(null)));
    S = { dataDir, put, server, base: 'http://127.0.0.1:' + /** @type {any} */ (server.address()).port };
    await ok('GET', '/api/me', 'admin');
    await ok('PUT', '/api/family/config', 'admin', { apps: { recuerdos: true, arbol: true } });
    circle = (await ok('POST', '/api/family/circulos', 'admin', { name: 'Rama Sola' })).id;
    await ok('POST', '/api/family/members', 'admin', { treeId: 'I6', email: E.ana });
    await ok('POST', '/api/family/members', 'admin', { name: 'Rita Rama', email: E.lim, circles: [circle] });
    for (const e of ['ana', 'lim']) await ok('GET', '/api/me', e);
  });
  test.afterAll(async () => { if (S) { await new Promise(r => S.server.close(r)); fs.rmSync(S.dataDir, { recursive: true, force: true }); } });

  test('while the app is off it is not there at all: no page, no files, no API, no card', async () => {
    const cfg = await ok('GET', '/api/family/config', 'admin');
    expect(cfg.apps.find(a => a.id === 'trivia')).toMatchObject({ page: 'trivia.html', enabled: false });
    for (const u of ['/trivia.html', '/js/familia-trivia.js', '/js/familia-trivia-engine.js', '/css/familia-trivia.css', T, T + '/ronda', T + '/respuesta?q=anio.n.v-cinta-uno-01.1&r=1980']) {
      expect((await req('GET', u, 'ana')).status, u).toBe(404);
      expect((await req('GET', u, 'admin')).status, u).toBe(404);
    }
    expect(FS.CATALOG.find(a => a.id === 'trivia')).toMatchObject({ on: false });
    expect(FS.LIMITED_APPS).not.toContain('trivia');
  });

  test('on: the page and its files; how many questions each kind can make; Recuerdos off makes none', async () => {
    await ok('PUT', '/api/family/config', 'admin', { apps: { recuerdos: true, arbol: true, trivia: true } });
    for (const u of ['/trivia.html', '/js/familia-trivia.js', '/js/familia-trivia-engine.js', '/css/familia-trivia.css']) expect((await req('GET', u, 'ana')).status, u).toBe(200);
    const page = await (await req('GET', '/trivia.html', 'ana')).text();
    expect(page).toContain('zs-family');
    const info = await ok('GET', T, 'ana');
    expect(info.level).toBe('normal');
    expect(info.kinds.map(k => k.id)).toEqual(['anio', 'lugar', 'quien', 'dicho', 'parentesco']);
    const n = Object.fromEntries(info.kinds.map(k => [k.id, k.n]));
    expect(n.anio).toBe(7);        // every moment with a sure date and a picture, but the clinic
    expect(n.lugar).toBeGreaterThan(0);
    expect(n.parentesco).toBeGreaterThan(0);
    expect(n.dicho).toBe(1);
    expect(info).toMatchObject({ recuerdos: true, arbol: true });
    const kids = await ok('GET', T + '?nivel=peques', 'ana');
    expect(kids.level).toBe('peques');
    expect((await json('GET', T + '?nivel=todos', 'ana')).status).toBe(400);
    // no tree: no kinship questions
    await ok('PUT', '/api/family/config', 'admin', { apps: { recuerdos: true, arbol: false, trivia: true } });
    expect((await ok('GET', T, 'ana')).kinds.find(k => k.id === 'parentesco').n).toBe(0);
    await ok('PUT', '/api/family/config', 'admin', { apps: { recuerdos: false, arbol: true, trivia: true } });
    const off = await ok('GET', T, 'ana');
    expect(off.recuerdos).toBe(false);
    expect(off.kinds.every(k => k.n === 0)).toBe(true);
    await ok('PUT', '/api/family/config', 'admin', { apps: { recuerdos: true, arbol: true, trivia: true } });
  });

  test('a round: checked parameters, the same seed the same questions, and never an answer in it', async () => {
    for (const q of ['?nivel=x', '?tipos=anio,foo', '?tipos=', '?n=0', '?n=31', '?n=2.5', '?n=x', '?semilla=0', '?semilla=abc', '?semilla=99999999999', '?semilla=-4']) {
      expect((await json('GET', T + '/ronda' + q, 'ana')).status, q).toBe(400);
    }
    const a = await ok('GET', T + '/ronda?semilla=4242&n=12', 'ana');
    const b = await ok('GET', T + '/ronda?semilla=4242&n=12', 'ana');
    expect(a).toEqual(b);
    expect(a.seed).toBe(4242);
    expect(a.questions.length).toBeGreaterThan(5);
    const text = JSON.stringify(a);
    expect(text).not.toMatch(/"answer"|"reveal"|"right"|"say"|"links"/);
    for (const q of a.questions) {
      expect(Object.keys(q).filter(k => !['id', 'kind', 'prompt', 'hint', 'media', 'context', 'quote', 'pair', 'options'].includes(k))).toEqual([]);
      expect(q.options.length).toBeGreaterThanOrEqual(3);
    }
    expect(text).not.toContain('clínica');
    const only = await ok('GET', T + '/ronda?tipos=anio&n=3', 'ana');
    expect(only.questions.map(q => q.kind)).toEqual(['anio', 'anio', 'anio']);
    expect(only.seed).toBeGreaterThan(0);
  });

  test('an answer: right or not, the right one and the moment to see; a choice not offered, a bad id, a question that is gone', async () => {
    const r = await ok('GET', T + '/ronda?tipos=anio&n=1&semilla=7', 'ana');
    const q = r.questions[0];
    const right = q.options.find(o => /^\d{4}$/.test(o.id) && TAPE.segments.concat(TAPE2.segments).some(s => 'v-' + s.id === q.id.split('.')[2] && String(s.date.y) === o.id));
    const yes = await ok('GET', T + '/respuesta?q=' + encodeURIComponent(q.id) + '&r=' + right.id, 'ana');
    expect(yes).toMatchObject({ correct: true, right: right.id, label: { es: right.id } });
    expect(yes.memory).toMatchObject({ id: q.id.split('.')[2], kind: 'video' });
    expect(yes.memory.clip).toMatch(/^\/api\/family\/recuerdos\/clip\//);
    expect(yes.links.recuerdos).toBe('recuerdos.html#' + q.id.split('.')[2]);
    const wrong = q.options.find(o => o.id !== right.id);
    expect(await ok('GET', T + '/respuesta?q=' + encodeURIComponent(q.id) + '&r=' + wrong.id, 'ana')).toMatchObject({ correct: false, right: right.id });
    expect((await json('GET', T + '/respuesta?q=' + encodeURIComponent(q.id) + '&r=1066', 'ana')).status).toBe(400);
    for (const bad of ['', 'x', 'anio.n.v-cinta-uno-01.0', 'anio.z.v-cinta-uno-01.5', '../../etc.n.x.1']) expect((await json('GET', T + '/respuesta?q=' + encodeURIComponent(bad) + '&r=1980', 'ana')).status, bad).toBe(400);
    expect((await json('GET', T + '/respuesta?q=' + encodeURIComponent(q.id), 'ana')).status).toBe(400);
    // a moment that is no longer there: the question cannot be made again
    expect((await json('GET', T + '/respuesta?q=anio.n.v-cinta-nada-01.5&r=1980', 'ana')).body).toMatchObject({ code: 'gone' });
    expect((await json('GET', T + '/respuesta?q=anio.n.v-cinta-nada-01.5&r=1980', 'ana')).status).toBe(410);
    // a kinship answer links to the tree
    const k = await ok('GET', T + '/ronda?tipos=parentesco&n=1&semilla=9', 'ana');
    const kq = k.questions[0];
    let link = null;
    for (const o of kq.options) { const a = await ok('GET', T + '/respuesta?q=' + encodeURIComponent(kq.id) + '&r=' + o.id, 'ana'); if (a.correct) link = a.links.arbol; }
    expect(link).toMatch(/^arbol-familiar\.html\?person=I\d+$/);
  });

  test('only GET; nothing written; an unknown route is a 404', async () => {
    const before = snapshot(S.dataDir);
    for (const m of ['POST', 'PUT', 'DELETE']) expect((await req(m, T + '/ronda', 'ana', { body: {} })).status, m).toBe(405);
    expect((await req('GET', T + '/otra', 'ana')).status).toBe(404);
    await ok('GET', T + '/ronda?n=5', 'ana');
    await ok('GET', T, 'ana');
    const after = snapshot(S.dataDir);
    const changed = Object.keys(after).filter(f => before[f] !== after[f] && !/^_activity|^_diag|\.history/.test(f));
    expect(changed).toEqual([]);
  });

  test('people limited to a circle, and an admin previewing one, get what a missing page gets: a 404, and no card', async () => {
    for (const as of ['lim', 'preview']) {
      for (const u of ['/trivia.html', '/js/familia-trivia.js', T, T + '/ronda', T + '/respuesta?q=anio.n.v-cinta-uno-01.1&r=1980']) expect((await req('GET', u, as)).status, as + ' ' + u).toBe(404);
      // a write too: a 404 for the limited person (hidden), the preview's read-only 403 first for the admin
      expect((await req('POST', T + '/ronda', as, { body: {} })).status).toBe(as === 'lim' ? 404 : 403);
      const cfg = await ok('GET', '/api/family/config', as);
      expect(cfg.apps.map(a => a.id)).not.toContain('trivia');
    }
    // the full member and the admin still play
    await ok('GET', T, 'ana');
    await ok('GET', T, 'admin');
  });

  test('at most 30 rounds a person a minute', async () => {
    clock.now = new Date('2026-12-07T21:00:00Z');
    let last = 0;
    for (let i = 0; i < 31; i++) last = (await req('GET', T + '/ronda?n=1&tipos=anio', 'admin')).status;
    expect(last).toBe(429);
    expect((await json('GET', T + '/ronda?n=1', 'admin')).body).toMatchObject({ code: 'limit' });
    expect((await req('GET', T + '/ronda?n=1&tipos=anio', 'ana')).status).toBe(200);   // another person
    clock.now = new Date('2026-12-07T21:01:30Z');
    expect((await req('GET', T + '/ronda?n=1&tipos=anio', 'admin')).status).toBe(200);
  });

  test('kinIndex keeps what kinship needs, and only that', () => {
    const idx = FTS.kinIndex({ P: { A: { g: 'x', z: 'M', fc: ['F1', 3], e: [] }, B: { z: 'Q' }, C: null }, F: { F1: { h: 'B', w: null, c: ['A', 7], e: [['DIV'], ['MARR', '1990']] } } });
    expect(idx.P.A).toEqual({ z: 'M', fc: ['F1'] });
    expect(idx.P.B).toEqual({ z: '', fc: [] });
    expect(idx.P.C).toBeUndefined();
  });
});
