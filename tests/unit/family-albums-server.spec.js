// @ts-check
// vps/family-albums.js through vps/family-site.js: the photo albums' API on
// zavalaguzman.com. The real handler on a bare http server (127.0.0.1, a
// random port) over a temporary data folder, Cloudflare Access played by
// tests/helpers/fake-access.js, and the cover fetcher replaced by a fake
// (nothing reaches Google). A pasted link cleaned and looked up once, who
// may add, edit, delete and restore, every field checked, duplicates,
// covers (fetched, uploaded, served), the background fetch for albums
// added by hand, its budget, and the hub's "Recuerdos". Every person,
// email, album id and key is invented.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const zlib = require('zlib');
const FS = require('../../vps/family-site.js');
const access = require('../../vps/cf-access.js');
const FA = require('../helpers/fake-access.js');
const ALB = require('../../vps/family-albums.js');

const REPO = path.join(__dirname, '..', '..');
const ADMIN = 'organiza@example.com';
const ANA = 'ana.prueba@example.com';
const LUIS = 'luis.ejemplo@example.com';
const key = FA.makeKey('alb');
const A = '/api/family/albumes';

const TREE = {
  v: 1, imp: null, cfg: { map: {} },
  P: { T1: { g: 'Ana', s: 'Prueba', e: [['BIRT', '10 JAN 1950']] }, T2: { g: 'Luis', s: 'Ejemplo', e: [] }, T3: { g: 'Rosa', s: 'Prueba', e: [] } },
  F: {}
};
function writeTree(dataDir) {
  const dir = path.join(dataDir, '_household');
  fs.mkdirSync(dir, { recursive: true });
  const d = zlib.gzipSync(Buffer.from(JSON.stringify(TREE))).toString('base64');
  fs.writeFileSync(path.join(dir, 'family_tree_1.json'), JSON.stringify({ i: 1, ts: 1000, d }));
  fs.writeFileSync(path.join(dir, 'family_tree.json'), JSON.stringify({ v: 2, ts: 1000, parts: 1, enc: 'gzip64', len: d.length, people: 3 }));
}
function jpeg(n = 600, fill = 7) { const b = Buffer.alloc(n, fill); b[0] = 0xFF; b[1] = 0xD8; b[2] = 0xFF; b[3] = 0xE0; return b; }
function png(n = 600) { const b = Buffer.alloc(n, 3); Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]).copy(b); return b; }

const ID1 = 'AF1QipFakeNavidad_0123456789abcdef';
const ID2 = 'AF1QipFakeVerano_0123456789abcdefg';
const ID3 = 'AF1QipFakeBautizo_0123456789abcdef';
const KEY = 'FakeKey-0123456789_abcdef';
const share = (id) => 'https://photos.google.com/share/' + id + '?key=' + KEY;
const TRACKED = share(ID1) + '&obfsgid=118000000000000000001&email=ana.prueba%40example.com';

// The fake fetcher: answers by URL; counts the calls
function fakeFetcher() {
  const f = {
    calls: /** @type {string[]} */ ([]),
    pages: /** @type {Record<string, any>} */ ({}),
    fn: async (url) => {
      f.calls.push(url);
      const r = f.pages[url];
      return r ? Object.assign({ title: null, image: null, finalUrl: url, reason: null }, r) : { title: null, image: null, finalUrl: null, reason: 'private' };
    }
  };
  return f;
}

/** @type {any} */ let jwks;
test.beforeAll(async () => { jwks = await FA.jwksServer([key]); });
test.afterAll(async () => { await new Promise(r => jwks.server.close(r)); });

async function start() {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'family-albums-'));
  writeTree(dataDir);
  const clock = { now: new Date('2026-12-05T15:00:00Z') };
  const fake = fakeFetcher();
  const verifier = access.createVerifier({ team: FA.TEAM, aud: FA.AUD, certsUrl: jwks.url });
  const server = http.createServer(FS.createHandler({ openDoor: true, dataDir, rootDir: REPO, verifier, admins: [ADMIN], log: () => {}, now: () => clock.now, albumsFetch: fake.fn, albumsGap: 0 }));
  await new Promise(r => server.listen(0, '127.0.0.1', () => r(null)));
  const base = 'http://127.0.0.1:' + /** @type {any} */ (server.address()).port;
  function req(method, url, o = {}) {
    const headers = Object.assign({}, o.headers || {});
    if (o.as) headers['cf-access-jwt-assertion'] = FA.sign(key, { email: o.as });
    let body = o.body;
    if (body !== undefined && !Buffer.isBuffer(body)) { body = typeof body === 'string' ? body : JSON.stringify(body); headers['content-type'] = headers['content-type'] || 'application/json'; }
    return fetch(base + url, { method, headers, body, redirect: o.redirect || 'follow' });
  }
  const json = async (method, url, o) => { const r = await req(method, url, o); return { status: r.status, body: await r.json().catch(() => null) }; };
  // wait for the background cover fetches
  async function settle(as = ADMIN) {
    for (let i = 0; i < 200; i++) {
      const l = (await json('GET', A, { as })).body;
      if (!l.pending.length) return l;
      await new Promise(r => setTimeout(r, 10));
    }
    throw new Error('the background fetches did not finish');
  }
  const close = async () => { await new Promise(r => server.close(r)); fs.rmSync(dataDir, { recursive: true, force: true }); };
  return { dataDir, clock, fake, req, json, settle, close };
}

test.describe('Álbumes on the family site', () => {
  test.describe.configure({ mode: 'serial' });
  /** @type {any} */ let S;
  const ids = /** @type {Record<string, string>} */ ({});
  const album = (o = {}) => Object.assign({ url: share(ID1), title: 'Navidad en casa de los abuelos', date: '2022-12-24', place: 'Lago Azul', tags: ['navidad', 'Año Nuevo'], members: [], notes: 'Inventado para la prueba.' }, o);
  let first = '';

  test.beforeAll(async () => {
    S = await start();
    await S.json('GET', '/api/me', { as: ADMIN });
    const add = async (body) => (await S.json('POST', '/api/family/members', { as: ADMIN, body })).body.id;
    ids.ana = await add({ treeId: 'T1', email: ANA });
    ids.luis = await add({ treeId: 'T2', email: LUIS });
    ids.rosa = await add({ treeId: 'T3' });
    for (const e of [ANA, LUIS]) await S.json('GET', '/api/me', { as: e });
  });
  test.afterAll(async () => { await S.close(); });

  test('while the app is off the albums are not there at all', async () => {
    for (const [m, u] of [['GET', A], ['GET', A + '/today'], ['POST', A + '/preview'], ['POST', A + '/albums'], ['GET', A + '/covers/' + 'a'.repeat(32)], ['PUT', A + '/albums/a0123456789']]) {
      expect((await S.req(m, u, { as: ADMIN, body: m === 'GET' ? undefined : { url: share(ID1) } })).status, m + ' ' + u).toBe(404);
    }
    for (const u of ['/albumes.html', '/js/albumes.js', '/js/albumes-engine.js', '/css/albumes.css']) expect((await S.req('GET', u, { as: ANA })).status, u).toBe(404);
    // the hub draws its card with the albums' art, so that one file is there with the hub
    expect((await S.req('GET', '/js/albumes-art.js', { as: ANA })).status).toBe(200);
    expect((await S.json('GET', '/api/family/config', { as: ANA })).body.apps.find(a => a.id === 'albumes')).toMatchObject({ page: 'albumes.html', enabled: false });
    expect(S.fake.calls).toEqual([]);
    expect((await S.req('PUT', '/api/family/config', { as: ADMIN, body: { apps: { albumes: true } } })).status).toBe(200);
    for (const u of ['/albumes.html', '/js/albumes.js', '/js/albumes-engine.js', '/js/albumes-art.js', '/css/albumes.css']) expect((await S.req('GET', u, { as: ANA })).status, u).toBe(200);
    expect(await (await S.req('GET', '/albumes.html', { as: ANA })).text()).toContain('zs-family');
    expect((await S.json('GET', A, { as: ANA })).body).toMatchObject({ albums: [], admin: false, me: ids.ana, pending: [] });
    expect((await S.json('GET', A + '/today', { as: ANA })).body).toEqual({ show: false });
  });

  test('a pasted link is cleaned, checked and looked up once: its title and cover', async () => {
    for (const [url, code] of [['https://evil.example/share/x', 'host'], ['http://photos.google.com/share/' + ID1 + '?key=' + KEY, 'scheme'], ['https://photos.google.com/share/' + ID1, 'key'], ['hola', 'not-url'], ['', 'empty']]) {
      const r = await S.json('POST', A + '/preview', { as: ANA, body: { url } });
      expect(r.status, url).toBe(400);
      expect(r.body.code, url).toBe(code);
    }
    expect(S.fake.calls).toEqual([]);
    S.fake.pages[share(ID1)] = { title: 'Navidad 2022', date: '2022-12-24', image: { buf: jpeg(), type: 'image/jpeg', ext: 'jpg' } };
    const r = await S.json('POST', A + '/preview', { as: ANA, body: { url: TRACKED } });
    expect(r.status).toBe(200);
    // the date Google gives in its title comes along, to fill in the form
    expect(r.body).toMatchObject({ url: share(ID1), kind: 'share', warn: null, title: 'Navidad 2022', date: '2022-12-24', reason: null });
    expect(r.body.token).toMatch(/^[a-f0-9]{24}$/);
    expect(r.body.cover).toMatch(/^\/api\/family\/albumes\/covers\/[a-f0-9]{32}$/);
    // only the clean link went to the fetcher: no tracking parameters
    expect(S.fake.calls).toEqual([share(ID1)]);
    const c = await S.req('GET', r.body.cover, { as: LUIS });
    expect(c.status).toBe(200);
    expect(c.headers.get('content-type')).toBe('image/jpeg');
    expect(c.headers.get('x-content-type-options')).toBe('nosniff');
    expect(c.headers.get('content-security-policy')).toMatch(/sandbox/);
    expect(Buffer.from(await c.arrayBuffer()).equals(jpeg())).toBe(true);

    // adding it: the fetched cover is the album's, no second fetch
    const add = await S.json('POST', A + '/albums', { as: ANA, body: album({ url: TRACKED, title: '  Navidad   en casa de los abuelos ', token: r.body.token }) });
    expect(add.status).toBe(200);
    const a = add.body.album;
    first = a.id;
    expect(a).toMatchObject({ url: share(ID1), kind: 'share', title: 'Navidad en casa de los abuelos', date: '2022-12-24', place: 'Lago Azul', tags: ['navidad', 'año nuevo'], cover: r.body.cover, coverSrc: 'google', coverState: 'ok', mine: true, canEdit: true, rev: 1 });
    expect(a.addedBy).toMatchObject({ id: ids.ana, name: 'Ana Prueba' });
    expect(a.id).toMatch(/^a[a-f0-9]{10}$/);
    expect(S.fake.calls).toHaveLength(1);
    // what is stored never has the recipient's tracking parameters
    const raw = fs.readFileSync(path.join(S.dataDir, '_albumes', 'albums', a.id + '.json'), 'utf8');
    expect(raw).not.toMatch(/obfsgid|email|ana\.prueba/);
    expect(JSON.parse(raw)).toMatchObject({ v: 1, id: a.id, url: share(ID1), addedBy: ids.ana });
    // a token is good once, and only for its own album and person
    expect((await S.json('POST', A + '/albums', { as: ANA, body: album({ url: share(ID2), token: r.body.token }) })).body.album.cover).toBeNull();
  });

  test('everyone sees every album; only who added it (or an admin) may edit it', async () => {
    await S.settle();
    const l = (await S.json('GET', A, { as: LUIS })).body;
    expect(l.albums.map(x => x.title)).toEqual(['Navidad en casa de los abuelos', 'Navidad en casa de los abuelos']);
    const mine = l.albums.find(x => x.id === first);
    expect(mine).toMatchObject({ mine: false, canEdit: false, coverReason: null });
    expect(l.people.map(p => p.name)).toEqual(expect.arrayContaining(['Ana Prueba', 'Luis Ejemplo', 'Rosa Prueba']));
    expect((await S.json('GET', A, { as: ADMIN })).body.albums.every(x => x.canEdit)).toBe(true);
    const second = l.albums.find(x => x.id !== first);
    // tidy: the second one goes (Ana added it)
    expect((await S.json('DELETE', A + '/albums/' + second.id, { as: ANA })).status).toBe(200);
  });

  test('duplicates: the same album by any link, a short link that leads to it, or an /album/ link once', async () => {
    const again = await S.json('POST', A + '/preview', { as: LUIS, body: { url: 'https://photos.google.com/u/1/share/' + ID1 + '/photo/AF1QipOne_123456789?key=' + KEY } });
    expect(again.status).toBe(409);
    expect(again.body).toMatchObject({ code: 'duplicate', album: { id: first, title: 'Navidad en casa de los abuelos' } });
    expect((await S.json('POST', A + '/albums', { as: LUIS, body: album({ url: share(ID1) + '&pli=1' }) })).status).toBe(409);
    // a short link whose redirect ends at an album already here
    S.fake.pages['https://photos.app.goo.gl/FakeShort01'] = { title: 'Navidad 2022', finalUrl: share(ID1) };
    const calls = S.fake.calls.length;
    const s1 = await S.json('POST', A + '/preview', { as: LUIS, body: { url: 'https://photos.app.goo.gl/FakeShort01' } });
    expect(s1.status).toBe(409);
    expect(S.fake.calls.length).toBe(calls + 1);
    // a short link to another album: it remembers where it leads, so that album's share link is a duplicate too
    S.fake.pages['https://photos.app.goo.gl/FakeShort02'] = { title: 'Verano en el lago', finalUrl: share(ID2), image: { buf: png(), type: 'image/png', ext: 'png' } };
    const p2 = await S.json('POST', A + '/preview', { as: LUIS, body: { url: 'https://photos.app.goo.gl/FakeShort02?_imcp=1' } });
    expect(p2.body).toMatchObject({ url: 'https://photos.app.goo.gl/FakeShort02', kind: 'short', title: 'Verano en el lago' });
    const v = await S.json('POST', A + '/albums', { as: LUIS, body: album({ url: p2.body.url, title: p2.body.title, date: '2021-02', place: 'El lago', tags: ['verano'], members: [ids.rosa, ids.luis], token: p2.body.token }) });
    expect(v.status).toBe(200);
    expect(v.body.album).toMatchObject({ kind: 'short', coverState: 'ok', members: [{ id: ids.rosa, name: 'Rosa Prueba' }, { id: ids.luis, name: 'Luis Ejemplo' }] });
    expect(JSON.parse(fs.readFileSync(path.join(S.dataDir, '_albumes', 'albums', v.body.album.id + '.json'), 'utf8')).alias).toBe('share:' + ID2);
    expect((await S.json('POST', A + '/albums', { as: ANA, body: album({ url: share(ID2) }) })).body.code).toBe('duplicate');
    // an /album/ link: taken, with a warning
    const p3 = await S.json('POST', A + '/preview', { as: LUIS, body: { url: 'https://photos.google.com/album/' + ID3 } });
    expect(p3.body).toMatchObject({ kind: 'album', warn: 'private', cover: null, reason: 'private' });
  });

  test('every field is checked', async () => {
    const bad = async (o, as = ANA) => { const r = await S.json('POST', A + '/albums', { as, body: album(Object.assign({ url: share(ID3) }, o)) }); expect(r.status, JSON.stringify(o)).toBe(400); return r.body; };
    await bad({ title: '' });
    await bad({ title: '   ' });
    await bad({ title: 'x'.repeat(101) });
    await bad({ title: 5 });
    for (const date of ['2027', '2023-02-29', '22', '2022-13', '1849', '', null, 2022]) await bad({ date });
    await bad({ place: 'x'.repeat(101) });
    await bad({ notes: 'x'.repeat(501) });
    await bad({ tags: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'] });
    await bad({ tags: ['<script>'] });
    await bad({ tags: ['x'.repeat(31)] });
    await bad({ members: ['p000000000000'] });
    await bad({ members: ['nadie'] });
    await bad({ members: 'p000000000000' });
    expect((await bad({ url: 'https://example.com/album' })).code).toBe('host');
    expect((await bad({ url: 'javascript:alert(1)' })).code).toBe('scheme');
    expect((await bad({ url: undefined })).code).toBe('empty');
    expect((await S.json('POST', A + '/albums', { as: ANA, body: '[1]' })).status).toBe(400);
    expect((await S.req('POST', A + '/albums', { as: ANA, body: 'x', headers: { 'content-type': 'text/plain' } })).status).toBe(415);
    // the good kind: a year alone, tags cleaned and without repeats
    const ok = await S.json('POST', A + '/albums', { as: ANA, body: album({ url: share(ID3), title: 'Bautizo de Rosa', date: '2020', place: '', tags: ['Bautizo', 'bautizo', ' iglesia  san juan '], notes: 'línea uno\r\n\r\n\r\n\r\nlínea dos', members: [ids.rosa, ids.rosa] }) });
    expect(ok.status).toBe(200);
    expect(ok.body.album).toMatchObject({ date: '2020', tags: ['bautizo', 'iglesia san juan'], notes: 'línea uno\n\nlínea dos', members: [{ id: ids.rosa }] });
    ids.bautizo = ok.body.album.id;
  });

  test('edits: who added it or an admin; a stale edit is refused; the history keeps copies; a new link, a new cover', async () => {
    const u = A + '/albums/' + first;
    expect((await S.json('PUT', u, { as: LUIS, body: { title: 'Mío' } })).status).toBe(403);
    expect((await S.json('DELETE', u, { as: LUIS })).status).toBe(403);
    expect((await S.json('POST', u + '/refresh', { as: LUIS })).status).toBe(403);
    expect((await S.req('POST', u + '/cover', { as: LUIS, body: jpeg(), headers: { 'content-type': 'image/jpeg' } })).status).toBe(403);
    const e1 = await S.json('PUT', u, { as: ANA, body: { title: 'Navidad 2022 con los abuelos', rev: 1 } });
    expect(e1.status).toBe(200);
    expect(e1.body.album).toMatchObject({ title: 'Navidad 2022 con los abuelos', rev: 2, place: 'Lago Azul', coverState: 'ok' });
    expect((await S.json('PUT', u, { as: ANA, body: { title: 'Viejo', rev: 1 } })).status).toBe(409);
    const e2 = await S.json('PUT', u, { as: ADMIN, body: { place: 'Lago Azul, Chile', rev: 2 } });
    expect(e2.body.album).toMatchObject({ place: 'Lago Azul, Chile', rev: 3, updatedBy: { name: expect.any(String) } });
    // the history: admins only
    expect((await S.json('GET', u + '/history', { as: ANA })).status).toBe(403);
    const h = (await S.json('GET', u + '/history', { as: ADMIN })).body.history;
    expect(h.map(x => x.title)).toEqual(['Navidad 2022 con los abuelos', 'Navidad en casa de los abuelos']);
    expect((await S.json('POST', u + '/restore', { as: ANA, body: { ver: h[1].ver } })).status).toBe(403);
    const back = await S.json('POST', u + '/restore', { as: ADMIN, body: { ver: h[1].ver } });
    expect(back.body.album).toMatchObject({ title: 'Navidad en casa de los abuelos', place: 'Lago Azul', rev: 4, coverState: 'ok' });
    expect((await S.json('POST', u + '/restore', { as: ADMIN, body: { ver: 'nope' } })).status).toBe(404);
    // a new link: another album, so its cover is fetched again (and the old picture goes)
    const oldCover = back.body.album.cover;
    S.fake.pages[share('AF1QipFakeOtra_0123456789abcdef')] = { image: { buf: jpeg(700, 9), type: 'image/jpeg', ext: 'jpg' } };
    const e3 = await S.json('PUT', u, { as: ANA, body: { url: share('AF1QipFakeOtra_0123456789abcdef') + '&obfsgid=2' } });
    expect(e3.body.album).toMatchObject({ url: share('AF1QipFakeOtra_0123456789abcdef'), cover: null });
    await S.settle();
    const now = (await S.json('GET', u, { as: ANA })).body.album;
    expect(now.cover).not.toBe(oldCover);
    expect(now.coverState).toBe('ok');
    expect((await S.req('GET', oldCover, { as: ANA })).status).toBe(404);
    // another album's link: a duplicate
    expect((await S.json('PUT', u, { as: ANA, body: { url: 'https://photos.app.goo.gl/FakeShort02' } })).body.code).toBe('duplicate');
    // and back to the first link
    S.fake.pages[share(ID1)] = { image: { buf: jpeg(), type: 'image/jpeg', ext: 'jpg' } };
    await S.json('PUT', u, { as: ANA, body: { url: share(ID1) } });
    await S.settle();
  });

  test('covers by hand: who added it or an admin; JPEG, PNG or WebP, 2 MB at most, its first bytes checked', async () => {
    const u = A + '/albums/' + first + '/cover';
    const up = (body, type, as = ANA) => S.json('POST', u, { as, body, headers: { 'content-type': type } });
    expect((await up(jpeg(), 'image/gif')).status).toBe(415);
    expect((await up(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>'), 'image/svg+xml')).status).toBe(415);
    expect((await up(jpeg(), 'image/png')).status).toBe(415);           // says PNG, is not
    expect((await up(Buffer.from('<html>hola</html>'), 'image/jpeg')).status).toBe(415);
    expect((await up(Buffer.alloc(0), 'image/jpeg')).status).toBe(415);
    expect((await up(jpeg(ALB.MAX_COVER + 1), 'image/jpeg')).status).toBe(413);
    const before = (await S.json('GET', A + '/albums/' + first, { as: ANA })).body.album.cover;
    const ok = await up(png(900), 'image/png');
    expect(ok.status).toBe(200);
    expect(ok.body.album).toMatchObject({ coverSrc: 'upload', coverState: 'ok' });
    const pic = await S.req('GET', ok.body.album.cover, { as: LUIS });
    expect(pic.headers.get('content-type')).toBe('image/png');
    expect((await S.req('GET', before, { as: ANA })).status).toBe(404);   // the replaced picture is gone
    expect((await up(png(), 'image/png', ADMIN)).status).toBe(200);
    // a cover is not an edit: no new version in the history, the same rev
    expect(ok.body.album.rev).toBe((await S.json('GET', A + '/albums/' + first, { as: ANA })).body.album.rev);
    for (const bad of ['../../_people', 'A'.repeat(32), 'x.jpg']) expect((await S.req('GET', A + '/covers/' + encodeURIComponent(bad), { as: ANA })).status, bad).toBe(404);
  });

  test('a cover Google will not give: the placeholder, the reason for who may fix it, retried later or by hand', async () => {
    const calls = S.fake.calls.length;
    const r = await S.json('POST', A + '/albums', { as: LUIS, body: album({ url: 'https://photos.app.goo.gl/FakePrivate1', title: 'Matrimonio de los primos', date: '2019-03-16', tags: ['matrimonio'] }) });
    expect(r.status).toBe(200);
    const id = r.body.album.id;
    await S.settle();
    expect(S.fake.calls.slice(calls)).toEqual(['https://photos.app.goo.gl/FakePrivate1']);   // fetched once, in the background
    const forLuis = (await S.json('GET', A, { as: LUIS })).body.albums.find(x => x.id === id);
    expect(forLuis).toMatchObject({ cover: null, coverState: 'failed', coverReason: 'private', canEdit: true });
    const forAna = (await S.json('GET', A, { as: ANA })).body.albums.find(x => x.id === id);
    expect(forAna).toMatchObject({ cover: null, coverState: 'failed', coverReason: null });
    // reading the list again does not fetch again (not before 6 hours)
    await S.json('GET', A, { as: ANA });
    await S.settle();
    expect(S.fake.calls.length).toBe(calls + 1);
    // "Actualizar portada": at once, for who added it
    S.fake.pages['https://photos.app.goo.gl/FakePrivate1'] = { image: { buf: jpeg(), type: 'image/jpeg', ext: 'jpg' } };
    const re = await S.json('POST', A + '/albums/' + id + '/refresh', { as: LUIS });
    expect(re.status).toBe(200);
    expect(re.body).toMatchObject({ reason: null, album: { coverState: 'ok', coverSrc: 'google' } });
    // a picture that is not one is never kept
    S.fake.pages['https://photos.app.goo.gl/FakePrivate1'] = { image: { buf: Buffer.from('<svg/>          '), type: 'image/jpeg', ext: 'jpg' } };
    const re2 = await S.json('POST', A + '/albums/' + id + '/refresh', { as: ADMIN });
    expect(re2.body.reason).toBeTruthy();
    expect(re2.body.album.coverState).toBe('ok');   // the one it had stays
  });

  test('albums written by hand on the server: read safely, their covers (and a missing title) fetched in the background', async () => {
    const dir = path.join(S.dataDir, '_albumes', 'albums');
    const hand = 'https://photos.google.com/share/AF1QipFakeHand_0123456789abcdef?key=' + KEY;
    fs.writeFileSync(path.join(dir, 'paseo-1998.json'), JSON.stringify({ url: hand + '&obfsgid=99', date: '1998-01', place: 'Cajón del Maipo', tags: ['paseo', 'PASEO'] }));
    fs.writeFileSync(path.join(dir, 'roto.json'), '{ not json');
    fs.writeFileSync(path.join(dir, 'otro-sitio.json'), JSON.stringify({ url: 'https://example.com/fotos', title: 'x', date: '2000' }));
    fs.writeFileSync(path.join(dir, '..bad.json'), JSON.stringify({ url: hand, title: 'x' }));
    fs.writeFileSync(path.join(dir, 'futura.json'), JSON.stringify({ v: 2, url: hand, title: 'x' }));
    fs.writeFileSync(path.join(dir, 'Mayus.json'), JSON.stringify({ url: hand, title: 'x' }));
    S.fake.pages[hand] = { title: 'Paseo al Cajón &amp; vuelta', image: { buf: jpeg(), type: 'image/jpeg', ext: 'jpg' } };
    const l0 = (await S.json('GET', A, { as: ANA })).body;
    const h0 = l0.albums.find(x => x.id === 'paseo-1998');
    expect(h0).toMatchObject({ url: hand, title: '', date: '1998-01', tags: ['paseo'], canEdit: false });
    expect(l0.albums.map(x => x.id)).not.toEqual(expect.arrayContaining(['roto', 'otro-sitio', 'futura', 'Mayus']));
    await S.settle();
    const h1 = (await S.json('GET', A, { as: ANA })).body.albums.find(x => x.id === 'paseo-1998');
    expect(h1).toMatchObject({ title: 'Paseo al Cajón &amp; vuelta', coverState: 'ok', coverSrc: 'google' });
    // only an admin edits an album nobody added
    expect((await S.json('PUT', A + '/albums/paseo-1998', { as: ANA, body: { title: 'x' } })).status).toBe(403);
    expect((await S.json('PUT', A + '/albums/paseo-1998', { as: ADMIN, body: { title: 'Paseo al Cajón del Maipo' } })).status).toBe(200);
    // the admin's "fetch missing covers": every album with none, at once
    fs.writeFileSync(path.join(dir, 'sin-portada.json'), JSON.stringify({ url: 'https://photos.app.goo.gl/FakeNoCover9', title: 'Aniversario', date: '2015-06-20' }));
    await S.settle();
    expect((await S.json('POST', A + '/refresh-covers', { as: ANA })).status).toBe(403);
    const missing = (await S.json('GET', A, { as: ADMIN })).body.albums.filter(x => !x.cover);
    expect(missing.map(x => x.title)).toEqual(expect.arrayContaining(['Aniversario', 'Bautizo de Rosa']));
    expect(missing.every(x => x.coverState === 'failed')).toBe(true);   // tried already: not again on their own
    const calls = S.fake.calls.length;
    const q = await S.json('POST', A + '/refresh-covers', { as: ADMIN });
    expect(q.body.queued).toBe(missing.length);
    await S.settle();
    expect(S.fake.calls.slice(calls).sort()).toEqual(missing.map(x => x.url).sort());
  });

  test('only who added it, or an admin, deletes it; an admin brings it back', async () => {
    const u = A + '/albums/' + ids.bautizo;
    expect((await S.json('DELETE', u, { as: LUIS })).status).toBe(403);
    expect((await S.json('DELETE', u, { as: ANA })).status).toBe(200);
    expect((await S.json('GET', u, { as: ANA })).status).toBe(404);
    expect((await S.json('GET', A + '/deleted', { as: ANA })).status).toBe(403);
    const d = (await S.json('GET', A + '/deleted', { as: ADMIN })).body.deleted;
    const mine = d.find(x => x.id === ids.bautizo);
    expect(mine).toMatchObject({ title: 'Bautizo de Rosa', date: '2020', addedBy: { id: ids.ana } });
    expect((await S.json('POST', u + '/restore', { as: ANA, body: { ver: mine.ver } })).status).toBe(403);
    const back = await S.json('POST', u + '/restore', { as: ADMIN, body: { ver: mine.ver } });
    expect(back.status).toBe(200);
    expect(back.body.album).toMatchObject({ id: ids.bautizo, title: 'Bautizo de Rosa' });
    expect((await S.json('GET', A + '/deleted', { as: ADMIN })).body.deleted.find(x => x.id === ids.bautizo)).toBeUndefined();
  });

  test('the hub card: an album from around this date in a past year, else the album of the day', async () => {
    // today is 5 Dec 2026 (Santiago); nothing within a week: the album of the day, the same all day
    const t1 = (await S.json('GET', A + '/today', { as: LUIS })).body;
    expect(t1).toMatchObject({ show: true, day: '2026-12-05', mode: 'day' });
    expect(t1.album.url).toMatch(/^https:\/\/photos\.(google\.com|app\.goo\.gl)\//);
    expect((await S.json('GET', A + '/today', { as: ANA })).body).toEqual(t1);
    // an album of 3 Dec 2022: "Hace 4 años"
    await S.json('POST', A + '/albums', { as: ANA, body: album({ url: 'https://photos.app.goo.gl/FakeCumple03', title: 'Cumpleaños de la abuela', date: '2022-12-03', tags: ['cumpleaños'] }) });
    const t2 = (await S.json('GET', A + '/today', { as: LUIS })).body;
    expect(t2).toMatchObject({ show: true, mode: 'ago', years: 4, album: { title: 'Cumpleaños de la abuela', date: '2022-12-03' } });
    await S.settle();
  });

  test('a small budget of fetches for the whole site', async () => {
    const T = await start();
    await T.json('GET', '/api/me', { as: ADMIN });
    await T.req('PUT', '/api/family/config', { as: ADMIN, body: { apps: { albumes: true } } });
    for (let i = 0; i < ALB.PER_HOUR; i++) {
      const r = await T.json('POST', A + '/preview', { as: ADMIN, body: { url: 'https://photos.app.goo.gl/Budget' + String(i).padStart(3, '0') } });
      expect(r.status).toBe(200);
    }
    const over = await T.json('POST', A + '/preview', { as: ADMIN, body: { url: 'https://photos.app.goo.gl/BudgetOver' } });
    expect(over.body).toMatchObject({ reason: 'busy', token: null });
    expect(T.fake.calls).toHaveLength(ALB.PER_HOUR);
    await T.close();
  });

  test('the albums live in Recuerdos: on with it, the old switch a legacy alias, albumes.html sent there', async () => {
    const T = await start();
    await T.json('GET', '/api/me', { as: ADMIN });
    const ana = (await T.json('POST', '/api/family/members', { as: ADMIN, body: { treeId: 'T1', email: ANA } })).body.id;
    await T.json('GET', '/api/me', { as: ANA });
    const listed = async (as = ANA) => (await T.json('GET', '/api/family/config', { as })).body.apps.map(a => a.id + ':' + a.enabled);
    // both off: no albums anywhere; the old app is offered (off) next to Recuerdos
    expect((await T.req('GET', A, { as: ANA })).status).toBe(404);
    expect((await T.req('POST', A + '/preview', { as: ANA, body: { url: share(ID1) } })).status).toBe(404);
    expect((await T.req('GET', '/albumes.html', { as: ANA })).status).toBe(404);
    expect(await listed()).toEqual(['arbol:true', 'tenis:false', 'navidad:false', 'cancionero:false', 'albumes:false', 'recuerdos:false', 'patron:false', 'recetas:false', 'trivia:false']);

    // Recuerdos on, the old switch never touched: the albums are there, and Álbumes is not an app of its own
    let r = await T.json('PUT', '/api/family/config', { as: ADMIN, body: { apps: { recuerdos: true } } });
    expect(r.body.apps.map(a => a.id)).toEqual(['arbol', 'tenis', 'navidad', 'cancionero', 'recuerdos', 'patron', 'recetas', 'trivia']);
    expect(await listed()).toEqual(['arbol:true', 'tenis:false', 'navidad:false', 'cancionero:false', 'recuerdos:true', 'patron:false', 'recetas:false', 'trivia:false']);
    expect(JSON.parse(fs.readFileSync(path.join(T.dataDir, '_config.json'), 'utf8')).apps).toMatchObject({ albumes: false, recuerdos: true });
    T.fake.pages[share(ID1)] = { title: 'Navidad', image: { buf: jpeg(), type: 'image/jpeg', ext: 'jpg' } };
    const pv = (await T.json('POST', A + '/preview', { as: ANA, body: { url: share(ID1) } })).body;
    const add = await T.json('POST', A + '/albums', { as: ANA, body: album({ token: pv.token, members: [ana] }) });
    expect(add.status).toBe(200);
    const al = add.body.album;
    expect((await T.req('GET', al.cover, { as: ANA })).status).toBe(200);
    const mem = (await T.json('GET', '/api/family/recuerdos', { as: ANA })).body;
    expect(mem.sources.albumes).toBe(true);
    expect(mem.memories.find(m => m.id === 'a-' + al.id)).toMatchObject({ kind: 'album', title: 'Navidad en casa de los abuelos', cover: al.cover });
    for (const u of ['/recuerdos.html', '/js/albumes-form.js', '/js/albumes-engine.js', '/css/albumes.css']) expect((await T.req('GET', u, { as: ANA })).status, u).toBe(200);
    // the old page sends you to Recuerdos' albums (the browser keeps the #, so #/nuevo and #/a/<id>/editar follow)
    for (const m of ['GET', 'HEAD']) {
      const red = await T.req(m, '/albumes.html', { as: ANA, redirect: 'manual' });
      expect(red.status, m).toBe(302);
      expect(red.headers.get('location')).toBe('/recuerdos.html?tipo=albumes');
      expect(red.headers.get('cache-control')).toBe('no-store');
    }
    expect((await T.req('GET', '/albumes.html', { redirect: 'manual' })).status).toBe(403);   // still no way in without Access
    // turning the old switch on or off while Recuerdos is on changes nothing anyone sees
    await T.json('PUT', '/api/family/config', { as: ADMIN, body: { apps: { albumes: true } } });
    expect(await listed()).toEqual(['arbol:true', 'tenis:false', 'navidad:false', 'cancionero:false', 'recuerdos:true', 'patron:false', 'recetas:false', 'trivia:false']);
    expect((await T.req('GET', '/albumes.html', { as: ANA, redirect: 'manual' })).status).toBe(302);

    // Actividad: an album opened counts for Recuerdos, and so do the old Álbumes days
    const day = path.join(T.dataDir, '_activity');
    fs.mkdirSync(day, { recursive: true });
    const t0 = Date.parse('2026-12-03T18:00:00Z');
    fs.writeFileSync(path.join(day, '2026-12-03.jsonl'), [{ t: t0, m: ana, a: 'albumes', k: 'page', d: 'phone' }, { t: t0 + 60000, m: ana, a: 'albumes', k: 'album', i: al.id, d: 'phone' }].map(e => JSON.stringify(e)).join('\n') + '\n');
    expect((await T.req('POST', '/api/family/seen', { as: ANA, body: { a: 'recuerdos', k: 'album', i: al.id } })).status).toBe(204);
    expect((await T.req('POST', '/api/family/seen', { as: ANA, body: { a: 'albumes', k: 'alive' } })).status).toBe(204);
    let d = (await T.json('GET', '/api/family/activity?range=7', { as: ADMIN })).body;
    expect(d.apps.map(x => x.app)).toEqual(['recuerdos']);
    expect(d.items.album).toEqual([{ app: 'recuerdos', kind: 'album', id: al.id, opens: 2, people: 1, title: 'Navidad en casa de los abuelos' }]);
    const v = (await T.json('GET', '/api/family/activity/people/' + ana + '?range=7', { as: ADMIN })).body;
    const steps = v.visits.flatMap(x => x.steps);
    expect(steps.filter(x => x.k === 'album')).toHaveLength(2);
    expect([...new Set(steps.map(x => x.a))]).toEqual(['recuerdos']);
    // what is stored is not rewritten: the old day still says albumes
    expect(fs.readFileSync(path.join(day, '2026-12-03.jsonl'), 'utf8')).toContain('"a":"albumes"');

    // Recuerdos off, the old switch on: Álbumes as it was (its page, its card, its own count in Actividad)
    await T.json('PUT', '/api/family/config', { as: ADMIN, body: { apps: { recuerdos: false } } });
    expect(await listed()).toEqual(['arbol:true', 'tenis:false', 'navidad:false', 'cancionero:false', 'albumes:true', 'recuerdos:false', 'patron:false', 'recetas:false', 'trivia:false']);
    const page = await T.req('GET', '/albumes.html', { as: ANA, redirect: 'manual' });
    expect(page.status).toBe(200);
    expect(await page.text()).toContain('zs-family');
    expect((await T.req('GET', A, { as: ANA })).status).toBe(200);
    expect((await T.req('GET', '/api/family/recuerdos', { as: ANA })).status).toBe(404);
    d = (await T.json('GET', '/api/family/activity?range=7', { as: ADMIN })).body;
    expect(d.apps.map(x => x.app)).toEqual(['albumes', 'recuerdos']);
    // both off: gone again
    await T.json('PUT', '/api/family/config', { as: ADMIN, body: { apps: { albumes: false } } });
    expect((await T.req('GET', A, { as: ANA })).status).toBe(404);
    expect((await T.req('GET', al.cover, { as: ANA })).status).toBe(404);
    expect((await T.req('GET', '/albumes.html', { as: ANA, redirect: 'manual' })).status).toBe(404);
    await T.close();
  });

  test('the checks on their own', () => {
    const m = new Set(['p0123456789ab']);
    expect(ALB.checkAlbum({ url: share(ID1), title: 'x', date: '2020' }, null, m, 2026).value).toMatchObject({ url: share(ID1), title: 'x', date: '2020', tags: [], members: [] });
    expect(ALB.checkAlbum({ title: 'x' }, null, m, 2026).error).toBeTruthy();
    // a member who left the roster stays on an album that had them
    const cur = { url: share(ID1), title: 'x', date: '2020', place: '', tags: [], members: ['p999999999999'], notes: '' };
    expect(ALB.checkAlbum({ members: ['p999999999999', 'p0123456789ab'] }, cur, m, 2026).value.members).toEqual(['p999999999999', 'p0123456789ab']);
    expect(ALB.normalize({ url: share(ID1) + '&email=x%40example.com', date: 1999 }, 'x', 2026)).toMatchObject({ v: 1, id: 'x', url: share(ID1), date: '1999', title: '', cover: null });
    expect(ALB.normalize({ url: share(ID1), cover: { id: 'a'.repeat(32), type: 'image/svg+xml' } }, 'x', 2026).cover).toBeNull();
    expect(ALB.normalize({ url: 'https://evil.example/x' }, 'x', 2026)).toBeNull();
  });

  test('the household server is untouched: no albums there', async () => {
    const src = fs.readFileSync(path.join(REPO, 'vps', 'server.js'), 'utf8');
    expect(src).not.toMatch(/albumes|family-albums|album-cover/);
  });
});
