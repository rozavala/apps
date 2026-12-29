// @ts-check
// vps/family-recetas.js through vps/family-site.js: the recipes' API on zavalaguzman.com. The
// real handler on a bare http server (127.0.0.1, a random port) over a temporary data folder,
// with Cloudflare Access played by tests/helpers/fake-access.js. The app off and on; who may
// add, edit and delete what; a photographed card alone is a recipe; the photos (type by their
// first bytes, size, count, whose they are before a recipe names them, who may take one out,
// the headers, the day-old sweep); the admin's history, restore and deleted recipes; every
// field checked; a hand-written file read back safely; and people limited to a circle (and an
// admin's preview) get a 404 for the page, its files and its API. Every person, email and
// recipe is invented.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const FS = require('../../vps/family-site.js');
const access = require('../../vps/cf-access.js');
const FA = require('../helpers/fake-access.js');
const RT = require('../../vps/family-recetas.js');

const REPO = path.join(__dirname, '..', '..');
const ADMIN = 'organiza@example.com';
const ANA = 'ana.prueba@example.com';
const LUIS = 'luis.ejemplo@example.com';
const LIM = 'rama.limitada@example.com';
const key = FA.makeKey('recetas');
const MAX = 4096;   // the photos' cap in this test (8 MB on the server)
const R = '/api/family/recetas';

const JPEG = (n = 300) => Buffer.concat([Buffer.from([0xFF, 0xD8, 0xFF, 0xE0]), Buffer.alloc(n, 7)]);
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]), Buffer.alloc(200, 1)]);
const WEBP = Buffer.concat([Buffer.from('RIFF'), Buffer.from([0, 1, 0, 0]), Buffer.from('WEBPVP8 '), Buffer.alloc(200, 2)]);
const GIF = Buffer.concat([Buffer.from('GIF89a'), Buffer.alloc(200, 3)]);
const HTML = Buffer.from('<!DOCTYPE html><html><script>alert(1)</script></html>');

/** @type {any} */ let jwks;
test.beforeAll(async () => { jwks = await FA.jwksServer([key]); });
test.afterAll(async () => { await new Promise(r => jwks.server.close(r)); });

async function start() {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'family-recetas-'));
  const clock = { now: new Date('2026-12-20T15:00:00Z') };
  const logs = /** @type {string[]} */ ([]);
  const verifier = access.createVerifier({ team: FA.TEAM, aud: FA.AUD, certsUrl: jwks.url });
  const server = http.createServer(FS.createHandler({ openDoor: true, dataDir, rootDir: REPO, verifier, admins: [ADMIN], log: (m) => logs.push(m), now: () => clock.now, recetasMaxPhoto: MAX, activity: { flushMs: -1 } }));
  await new Promise(r => server.listen(0, '127.0.0.1', () => r(null)));
  const base = 'http://127.0.0.1:' + /** @type {any} */ (server.address()).port;
  function req(method, url, o = {}) {
    const headers = Object.assign({}, o.headers || {});
    if (o.as) headers['cf-access-jwt-assertion'] = FA.sign(key, { email: o.as });
    let body = o.body;
    if (body !== undefined && !Buffer.isBuffer(body)) { body = typeof body === 'string' ? body : JSON.stringify(body); headers['content-type'] = headers['content-type'] || 'application/json'; }
    return fetch(base + url, { method, headers, body });
  }
  const json = async (method, url, o) => { const r = await req(method, url, o); const t = await r.text(); let b = null; try { b = JSON.parse(t); } catch {} return { status: r.status, body: b, headers: r.headers }; };
  const close = async () => { await new Promise(r => server.close(r)); fs.rmSync(dataDir, { recursive: true, force: true }); };
  return { dataDir, clock, logs, req, json, close };
}

test.describe('Recetas on the family site', () => {
  test.describe.configure({ mode: 'serial' });
  /** @type {any} */ let S;
  const ids = /** @type {Record<string, string>} */ ({});
  let circle = '';
  const upload = (as, buf, type = 'image/jpeg') => S.json('POST', R + '/photos', { as, body: buf, headers: { 'content-type': type } });
  const add = (as, body) => S.json('POST', R + '/recipes', { as, body });

  test.beforeAll(async () => {
    S = await start();
    for (const e of [ADMIN, ANA, LUIS]) ids[e] = (await S.json('GET', '/api/me', { as: e })).body.id;
  });
  test.afterAll(async () => { if (S) await S.close(); });

  test('off by default: no page, no files, no API; listed in the catalog', async () => {
    const cfg = await S.json('GET', '/api/family/config', { as: ANA });
    expect(cfg.body.apps.find(a => a.id === 'recetas')).toMatchObject({ page: 'recetas.html', enabled: false, title: { es: 'Recetas', en: 'Recipes' } });
    for (const u of ['/recetas.html', '/js/recetas.js', '/js/recetas-engine.js', '/css/recetas.css', R, R + '/recipes/r0123456789']) expect((await S.req('GET', u, { as: ANA })).status, u).toBe(404);
    expect((await upload(ANA, JPEG())).status).toBe(404);
    // an admin turns it on
    expect((await S.json('PUT', '/api/family/config', { as: ADMIN, body: { apps: { recetas: true } } })).status).toBe(200);
    expect((await S.req('GET', '/recetas.html', { as: ANA })).status).toBe(200);
    const page = await (await S.req('GET', '/recetas.html', { as: ANA })).text();
    expect(page).toContain('<meta name="zs-family"');
    for (const u of ['/js/recetas.js', '/js/recetas-engine.js', '/css/recetas.css']) expect((await S.req('GET', u, { as: ANA })).status, u).toBe(200);
  });

  test('starts empty; seeds nothing', async () => {
    const r = await S.json('GET', R, { as: ANA });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ recipes: [], admin: false, me: ids[ANA] });
    expect(r.body.people.map(p => p.id)).toEqual(expect.arrayContaining([ids[ANA], ids[LUIS]]));
    expect(fs.existsSync(path.join(S.dataDir, '_recetas'))).toBe(false);
  });

  test('a recipe needs a title and either something typed in or a photo', async () => {
    expect((await add(ANA, {})).body.code).toBe('title');
    expect((await add(ANA, { title: '   ' })).body.code).toBe('title');
    expect((await add(ANA, { title: 'x'.repeat(101) })).body.code).toBe('title');
    const empty = await add(ANA, { title: 'Queque de prueba', ingredients: '\n  \n', steps: '' });
    expect(empty).toMatchObject({ status: 400, body: { code: 'empty' } });
    const r = await add(ANA, {
      title: '  Queque   de prueba ', from: 'La receta de la tía Ejemplo', servings: 8, time: '1 hora',
      ingredients: 'Para la masa:\r\n2 tazas de harina\n3 huevos\n\n\n\n\n1 taza de azúcar', steps: '1. Batir\n2. Hornear', story: 'Se hacía los domingos.',
      tags: ['Postre', 'once', 'postre'], members: [ids[LUIS]]
    });
    expect(r.status).toBe(200);
    const rec = r.body.recipe;
    ids.queque = rec.id;
    expect(rec.id).toMatch(/^r[a-f0-9]{10}$/);
    expect(rec).toMatchObject({ title: 'Queque de prueba', from: 'La receta de la tía Ejemplo', servings: 8, time: '1 hora', tags: ['postre', 'once'],
      ingredients: 'Para la masa:\n2 tazas de harina\n3 huevos\n\n\n1 taza de azúcar', missing: false, canDelete: true, rev: 1, photos: [] });
    expect(rec.members).toEqual([{ id: ids[LUIS], name: 'Luis' }]);
    expect(rec.addedBy).toEqual({ id: ids[ANA], name: 'Ana' });
    // the file, written atomically, with no temporary left
    const dir = path.join(S.dataDir, '_recetas', 'recipes');
    expect(fs.readdirSync(dir)).toEqual([rec.id + '.json']);
    expect(S.logs.some(l => l === '[family] recetas: a recipe added by ' + ids[ANA])).toBe(true);
  });

  test('every field is checked', async () => {
    const bad = async (body) => (await add(ANA, Object.assign({ title: 'Prueba', ingredients: '1 huevo' }, body))).body.code;
    expect(await bad({ servings: 0 })).toBe('servings');
    expect(await bad({ servings: 2.5 })).toBe('servings');
    expect(await bad({ servings: '4' })).toBe('servings');
    expect(await bad({ servings: 201 })).toBe('servings');
    expect(await bad({ tags: ['<b>'] })).toBe('tags');
    expect(await bad({ tags: Array.from({ length: 11 }, (_, i) => 't' + i) })).toBe('tags');
    expect(await bad({ members: ['p000000000000'] })).toBe('members');
    expect(await bad({ members: ['nadie'] })).toBe('members');
    expect(await bad({ from: 'x'.repeat(151) })).toBe('from');
    expect(await bad({ time: 'x'.repeat(41) })).toBe('time');
    expect(await bad({ story: 'x'.repeat(4001) })).toBe('story');
    expect(await bad({ ingredients: Array.from({ length: 201 }, () => '1 huevo').join('\n') })).toBe('ingredients');
    expect(await bad({ steps: 'x'.repeat(12001) })).toBe('steps');
    expect((await add(ANA, { title: 'Prueba', ingredients: 7 })).status).toBe(400);
    expect((await S.json('POST', R + '/recipes', { as: ANA, body: '[1,2]' })).status).toBe(400);
    expect((await S.json('POST', R + '/recipes', { as: ANA, body: 'no es json' })).status).toBe(400);
    expect((await S.json('POST', R + '/recipes', { as: ANA, body: '{"title":"x"}', headers: { 'content-type': 'text/plain' } })).status).toBe(415);
    // control characters and markup are kept as text, never as anything else
    const r = await add(ANA, { title: 'Pan\u0000 <i>amasado</i>', ingredients: '1 kg de harina\u0007' });
    expect(r.body.recipe.title).toBe('Pan <i>amasado</i>');
    expect(r.body.recipe.ingredients).toBe('1 kg de harina');
    ids.pan = r.body.recipe.id;
  });

  test('photos: JPEG, PNG or WebP by their first bytes, at most the cap; the sender\'s alone until a recipe names them', async () => {
    expect((await upload(ANA, HTML, 'image/jpeg')).status).toBe(415);
    expect((await upload(ANA, GIF, 'image/gif')).status).toBe(415);
    expect((await upload(ANA, GIF, 'image/jpeg')).status).toBe(415);
    expect((await upload(ANA, JPEG(), 'text/html')).status).toBe(415);
    expect((await upload(ANA, Buffer.alloc(0), 'image/jpeg')).status).toBe(415);
    expect((await upload(ANA, JPEG(MAX + 10))).status).toBe(413);
    const png = await upload(ANA, PNG, 'application/octet-stream');
    expect(png.status).toBe(200);
    expect(png.body.photo).toMatchObject({ type: 'image/png', url: R + '/photos/' + png.body.photo.id });
    const webp = await upload(ANA, WEBP, 'image/webp');
    expect(webp.body.photo.type).toBe('image/webp');
    const card = await upload(ANA, JPEG());
    ids.card = card.body.photo.id; ids.png = png.body.photo.id; ids.webp = webp.body.photo.id;
    // waiting for a recipe: its sender and an admin see it; nobody else
    expect((await S.req('GET', card.body.photo.url, { as: ANA })).status).toBe(200);
    expect((await S.req('GET', card.body.photo.url, { as: ADMIN })).status).toBe(200);
    expect((await S.req('GET', card.body.photo.url, { as: LUIS })).status).toBe(404);
    expect((await S.req('GET', R + '/photos/' + 'f'.repeat(32), { as: ANA })).status).toBe(404);
    expect((await S.req('GET', R + '/photos/ABC', { as: ANA })).status).toBe(404);
    // someone else cannot put Ana's photo in a recipe
    expect((await add(LUIS, { title: 'Ajena', photos: [{ id: ids.card, kind: 'tarjeta' }] })).body.code).toBe('photo-gone');
    expect((await add(ANA, { title: 'Mala', photos: [{ id: ids.card, kind: 'otra' }] })).body.code).toBe('photos');
    expect((await add(ANA, { title: 'Mala', photos: [{ id: 'nada', kind: 'plato' }] })).body.code).toBe('photos');
    expect((await add(ANA, { title: 'Mala', photos: Array.from({ length: 13 }, () => ({ id: ids.card, kind: 'plato' })) })).body.code).toBe('photos');
  });

  test('a photographed card alone is a recipe ("Falta escribirla"); anyone types it in later', async () => {
    const r = await add(ANA, { title: 'Pastel de la tarjeta', photos: [{ id: ids.card, kind: 'tarjeta' }, { id: ids.card, kind: 'plato' }] });
    expect(r.status).toBe(200);
    ids.tarjeta = r.body.recipe.id;
    expect(r.body.recipe).toMatchObject({ missing: true, photos: [{ id: ids.card, kind: 'tarjeta', mine: true, canRemove: true, by: { id: ids[ANA] } }] });
    // now in a recipe: everyone with access sees it, with the headers of a picture that is only a picture
    const p = await S.req('GET', R + '/photos/' + ids.card, { as: LUIS });
    expect(p.status).toBe(200);
    expect(p.headers.get('content-type')).toBe('image/jpeg');
    expect(p.headers.get('x-content-type-options')).toBe('nosniff');
    expect(p.headers.get('content-security-policy')).toBe("sandbox; default-src 'none'");
    expect(p.headers.get('cache-control')).toMatch(/^private/);
    expect(Buffer.from(await p.arrayBuffer()).equals(JPEG())).toBe(true);
    expect((await S.req('HEAD', R + '/photos/' + ids.card, { as: LUIS })).status).toBe(200);
    expect((await S.req('DELETE', R + '/photos/' + ids.card, { as: ADMIN })).status).toBe(405);
    // and the same photo cannot go in a second recipe
    expect((await add(ANA, { title: 'Otra', photos: [{ id: ids.card, kind: 'plato' }] })).body.code).toBe('photo-gone');
    // the list says it still has to be typed in, and shows the card as its picture
    const list = (await S.json('GET', R, { as: LUIS })).body.recipes;
    expect(list.find(x => x.id === ids.tarjeta)).toMatchObject({ missing: true, cover: R + '/photos/' + ids.card, coverKind: 'tarjeta', photos: { plato: 0, tarjeta: 1 }, mine: false });
    expect(list.map(x => x.title)).toEqual(['Pan <i>amasado</i>', 'Pastel de la tarjeta', 'Queque de prueba']);
    // Luis types it in
    const e = await S.json('PUT', R + '/recipes/' + ids.tarjeta, { as: LUIS, body: { rev: 1, ingredients: '2 tazas de harina', steps: 'Hornear' } });
    expect(e.status).toBe(200);
    expect(e.body.recipe).toMatchObject({ missing: false, rev: 2, updatedBy: { id: ids[LUIS] }, addedBy: { id: ids[ANA] }, canDelete: false });
    expect(e.body.recipe.photos.map(p => p.id)).toEqual([ids.card]);   // not sent: kept
  });

  test('edits: anyone; a change made meanwhile is a 409; the result must still be a recipe', async () => {
    expect((await S.json('PUT', R + '/recipes/' + ids.queque, { as: LUIS, body: { rev: 99, title: 'Otra cosa' } })).status).toBe(409);
    const ok = await S.json('PUT', R + '/recipes/' + ids.queque, { as: LUIS, body: { rev: 1, title: 'Queque de la tía', servings: null, tags: [] } });
    expect(ok.body.recipe).toMatchObject({ title: 'Queque de la tía', servings: null, tags: [], rev: 2, from: 'La receta de la tía Ejemplo' });
    expect((await S.json('PUT', R + '/recipes/' + ids.queque, { as: LUIS, body: { ingredients: '', steps: '' } })).body.code).toBe('empty');
    expect((await S.json('PUT', R + '/recipes/r0000000000', { as: LUIS, body: { title: 'x' } })).status).toBe(404);
    expect((await S.json('PUT', R + '/recipes/..%2F_people', { as: LUIS, body: { title: 'x' } })).status).toBe(404);
    expect((await S.json('PATCH', R + '/recipes/' + ids.queque, { as: LUIS, body: { title: 'x' } })).status).toBe(405);
  });

  test('photos on an existing recipe: anyone adds; only who added one (or an admin) takes it out, and its file goes', async () => {
    const lp = (await upload(LUIS, JPEG(120))).body.photo.id;
    const cur = (await S.json('GET', R + '/recipes/' + ids.tarjeta, { as: LUIS })).body.recipe;
    const both = await S.json('PUT', R + '/recipes/' + ids.tarjeta, { as: LUIS, body: { rev: cur.rev, photos: [{ id: lp, kind: 'plato' }, { id: ids.card, kind: 'tarjeta' }] } });
    expect(both.status).toBe(200);
    expect(both.body.recipe.photos.map(p => [p.id, p.kind, p.canRemove])).toEqual([[lp, 'plato', true], [ids.card, 'tarjeta', false]]);
    // Luis cannot take Ana's card out
    const no = await S.json('PUT', R + '/recipes/' + ids.tarjeta, { as: LUIS, body: { photos: [{ id: lp, kind: 'plato' }] } });
    expect(no).toMatchObject({ status: 403, body: { code: 'photo-remove' } });
    // but he may change what it is, and take his own out
    const k = await S.json('PUT', R + '/recipes/' + ids.tarjeta, { as: LUIS, body: { photos: [{ id: ids.card, kind: 'plato' }] } });
    expect(k.body.recipe.photos.map(p => [p.id, p.kind])).toEqual([[ids.card, 'plato']]);
    expect((await S.req('GET', R + '/photos/' + lp, { as: LUIS })).status).toBe(404);
    expect(fs.readdirSync(path.join(S.dataDir, '_recetas', 'photos')).some(f => f.startsWith(lp))).toBe(false);
    // an admin may take anyone's out
    const k2 = await S.json('PUT', R + '/recipes/' + ids.tarjeta, { as: ADMIN, body: { photos: [{ id: ids.card, kind: 'tarjeta' }] } });
    expect(k2.status).toBe(200);
  });

  test('deleting: who added it or an admin; the history and restore are for admins; photos stay for a restore', async () => {
    expect((await S.json('DELETE', R + '/recipes/' + ids.tarjeta, { as: LUIS })).status).toBe(403);
    expect((await S.json('GET', R + '/recipes/' + ids.tarjeta + '/history', { as: ANA })).status).toBe(403);
    expect((await S.json('GET', R + '/deleted', { as: ANA })).status).toBe(403);
    const hist = (await S.json('GET', R + '/recipes/' + ids.tarjeta + '/history', { as: ADMIN })).body.history;
    expect(hist.length).toBeGreaterThanOrEqual(4);
    expect(hist[hist.length - 1]).toMatchObject({ rev: 1, missing: true, title: 'Pastel de la tarjeta', by: { id: ids[ANA] } });
    // Ana deletes her recipe
    expect((await S.json('DELETE', R + '/recipes/' + ids.tarjeta, { as: ANA })).status).toBe(200);
    expect((await S.json('GET', R + '/recipes/' + ids.tarjeta, { as: ANA })).status).toBe(404);
    // its photo is kept on disk, now for admins only
    expect((await S.req('GET', R + '/photos/' + ids.card, { as: LUIS })).status).toBe(404);
    expect((await S.req('GET', R + '/photos/' + ids.card, { as: ADMIN })).status).toBe(200);
    const del = (await S.json('GET', R + '/deleted', { as: ADMIN })).body.deleted;
    expect(del).toEqual([expect.objectContaining({ id: ids.tarjeta, title: 'Pastel de la tarjeta', addedBy: { id: ids[ANA], name: 'Ana' } })]);
    expect((await S.json('POST', R + '/recipes/' + ids.tarjeta + '/restore', { as: ANA, body: { ver: del[0].ver } })).status).toBe(403);
    expect((await S.json('POST', R + '/recipes/' + ids.tarjeta + '/restore', { as: ADMIN, body: { ver: 'nope' } })).status).toBe(404);
    const back = await S.json('POST', R + '/recipes/' + ids.tarjeta + '/restore', { as: ADMIN, body: { ver: del[0].ver } });
    expect(back.status).toBe(200);
    expect(back.body.recipe.photos.map(p => p.id)).toEqual([ids.card]);
    expect((await S.req('GET', R + '/photos/' + ids.card, { as: LUIS })).status).toBe(200);
    // an earlier version: the one with only the card
    const v1 = (await S.json('GET', R + '/recipes/' + ids.tarjeta + '/history', { as: ADMIN })).body.history.find(h => h.rev === 1);
    const old = await S.json('POST', R + '/recipes/' + ids.tarjeta + '/restore', { as: ADMIN, body: { ver: v1.ver } });
    expect(old.body.recipe).toMatchObject({ missing: true, ingredients: '', updatedBy: { id: ids[ADMIN] } });
    expect((await S.json('GET', R + '/deleted', { as: ADMIN })).body.deleted).toEqual([]);
    // an admin deletes anyone's
    expect((await S.json('DELETE', R + '/recipes/' + ids.pan, { as: ADMIN })).status).toBe(200);
  });

  test('a photo no recipe named is removed after a day; one in a recipe (or a version) stays', async () => {
    const before = fs.readdirSync(path.join(S.dataDir, '_recetas', 'photos'));
    expect(before.some(f => f.startsWith(ids.png))).toBe(true);
    S.clock.now = new Date(S.clock.now.getTime() + 25 * 3600 * 1000);
    const fresh = (await upload(ANA, JPEG(50))).body.photo.id;   // the upload sweeps (at most once an hour)
    const after = fs.readdirSync(path.join(S.dataDir, '_recetas', 'photos'));
    expect(after.some(f => f.startsWith(ids.png))).toBe(false);
    expect(after.some(f => f.startsWith(ids.webp))).toBe(false);
    expect(after.some(f => f.startsWith(fresh))).toBe(true);
    expect(after.some(f => f.startsWith(ids.card))).toBe(true);
    expect(S.logs.some(l => /^\[family\] recetas: 2 photo\(s\) no recipe named removed$/.test(l))).toBe(true);
  });

  test('a person may have only so many photos waiting', async () => {
    const lim = RT.LIMITS.pending;
    let last = null;
    for (let i = 0; i < lim + 1; i++) last = await upload(LUIS, JPEG(20 + i));
    expect(last).toMatchObject({ status: 429, body: { code: 'pending' } });
    expect((await upload(ANA, JPEG(30))).status).toBe(200);
  });

  test('a hand-written file is read back safely: bad fields dropped, never served', async () => {
    const dir = path.join(S.dataDir, '_recetas', 'recipes');
    fs.writeFileSync(path.join(dir, 'a-mano.json'), JSON.stringify({
      title: 'Mermelada <b>a mano</b>', servings: 'muchas', tags: ['conserva', 7, '<x>', 'Conserva'], members: ['p123', 'pabcdefabcdef'],
      ingredients: 'Para el frasco:\n1 kg de fruta', steps: 3, photos: [{ id: '../../etc/passwd', kind: 'plato' }, { id: 'c'.repeat(32), kind: 'raro' }],
      addedBy: 'alguien', rev: -3
    }));
    fs.writeFileSync(path.join(dir, 'sin-titulo.json'), JSON.stringify({ ingredients: '1 huevo' }));
    fs.writeFileSync(path.join(dir, 'futuro.json'), JSON.stringify({ v: 2, title: 'De otra versión' }));
    fs.writeFileSync(path.join(dir, 'roto.json'), '{ no es json');
    fs.writeFileSync(path.join(dir, 'Mayusculas.json'), JSON.stringify({ title: 'No se lee' }));
    const r = (await S.json('GET', R + '/recipes/a-mano', { as: LUIS })).body.recipe;
    expect(r).toMatchObject({ title: 'Mermelada <b>a mano</b>', servings: null, tags: ['conserva'], members: [{ id: 'pabcdefabcdef', name: '?', gone: true }], steps: '', addedBy: null, rev: 1, canDelete: false });
    expect(r.photos).toEqual([expect.objectContaining({ id: 'c'.repeat(32), kind: 'plato', url: R + '/photos/' + 'c'.repeat(32) })]);
    const titles = (await S.json('GET', R, { as: LUIS })).body.recipes.map(x => x.title);
    expect(titles).toContain('Mermelada <b>a mano</b>');
    for (const t of ['De otra versión', 'No se lee']) expect(titles).not.toContain(t);
    expect((await S.json('GET', R + '/recipes/roto', { as: LUIS })).status).toBe(404);
    // a file nobody added through the page: only an admin deletes it
    expect((await S.json('DELETE', R + '/recipes/a-mano', { as: LUIS })).status).toBe(403);
  });

  test('checkRecipe, checkPhotos and normalize on their own', async () => {
    expect(RT.checkRecipe(null, null, new Set()).error).toBeTruthy();
    expect(RT.checkRecipe({ title: 'Sopa', servings: 4 }, null, new Set()).value).toMatchObject({ title: 'Sopa', servings: 4, photos: [] });
    const cur = [{ id: 'a'.repeat(32), kind: 'plato', by: 'p111111111111', at: '' }];
    const ctx = (me, admin) => ({ cur, me, isAdmin: admin, pendingOf: (id) => id === 'b'.repeat(32) ? { by: 'p222222222222' } : null });
    expect(RT.checkPhotos([], ctx('p222222222222', false))).toMatchObject({ status: 403, code: 'photo-remove' });
    expect(RT.checkPhotos([], ctx('p222222222222', true))).toMatchObject({ value: [], removed: ['a'.repeat(32)] });
    expect(RT.checkPhotos([{ id: 'b'.repeat(32), kind: 'tarjeta' }, { id: 'a'.repeat(32), kind: 'tarjeta' }], ctx('p222222222222', false), 'T').value)
      .toEqual([{ id: 'b'.repeat(32), kind: 'tarjeta', by: 'p222222222222', at: 'T' }, { id: 'a'.repeat(32), kind: 'tarjeta', by: 'p111111111111', at: '' }]);
    expect(RT.checkPhotos([{ id: 'b'.repeat(32), kind: 'plato' }, { id: 'a'.repeat(32), kind: 'plato' }], ctx('p333333333333', false)).code).toBe('photo-gone');
    expect(RT.complete({ title: 'x', ingredients: '', steps: '', photos: [] })).toBe(false);
    expect(RT.complete({ title: 'x', ingredients: '', steps: '', photos: [{}] })).toBe(true);
    expect(RT.normalize({ v: 1, title: '' }, 'x')).toBe(null);
  });

  test('limited to a circle, or an admin previewing one: a 404 for the page, its files and its API; never written', async () => {
    circle = (await S.json('POST', '/api/family/circulos', { as: ADMIN, body: { name: 'Rama de prueba' } })).body.id;
    expect(circle).toBeTruthy();
    ids.lim = (await S.json('POST', '/api/family/members', { as: ADMIN, body: { name: 'Dora Limitada', email: LIM, circles: [circle] } })).body.id;
    const me = (await S.json('GET', '/api/me', { as: LIM })).body;
    expect(me).toMatchObject({ id: ids.lim, limited: true });
    const as = (who) => who === 'preview' ? { as: ADMIN, headers: { cookie: 'zs_circulo=' + circle } } : { as: who };
    for (const who of [LIM, 'preview']) {
      for (const u of ['/recetas.html', '/js/recetas.js', '/js/recetas-engine.js', '/css/recetas.css']) expect((await S.req('GET', u, as(who))).status, who + ' ' + u).toBe(404);
      for (const u of [R, R + '/recipes/' + ids.queque, R + '/photos/' + ids.card, R + '/deleted', R + '/recipes/' + ids.queque + '/history']) {
        expect((await S.json('GET', u, as(who))).status, who + ' ' + u).toBe(404);
      }
      // writes: a 404 for them; a preview is read-only before anything else (403 'preview')
      const no = who === 'preview' ? 403 : 404;
      expect((await S.json('POST', R + '/recipes', Object.assign(as(who), { body: { title: 'Intruso', ingredients: '1 huevo' } }))).status).toBe(no);
      expect((await S.json('PUT', R + '/recipes/' + ids.queque, Object.assign(as(who), { body: { title: 'Intruso' } }))).status).toBe(no);
      expect((await S.json('DELETE', R + '/recipes/' + ids.queque, as(who))).status).toBe(no);
      expect((await S.json('POST', R + '/photos', Object.assign(as(who), { body: JPEG(), headers: Object.assign({ 'content-type': 'image/jpeg' }, as(who).headers || {}) }))).status).toBe(no);
      // no card: their settings do not list it
      const cfg = (await S.json('GET', '/api/family/config', as(who))).body;
      expect(cfg.apps.map(a => a.id)).not.toContain('recetas');
    }
    // nothing was written
    expect((await S.json('GET', R + '/recipes/' + ids.queque, { as: ANA })).body.recipe.title).toBe('Queque de la tía');
    expect((await S.json('GET', R, { as: ANA })).body.recipes.map(x => x.title)).not.toContain('Intruso');
    // the gate keeps recetas closed to them by default: not one of their apps
    expect(FS.LIMITED_APPS).not.toContain('recetas');
    expect(FS.LIMITED_API['family/recetas']).toMatchObject({ hidden: true });
  });

  test('the module itself refuses a write from a limited person or a preview', async () => {
    const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'family-recetas-mod-'));
    const sent = [];
    const h = RT.create({ dataDir, roster: () => [], send: (res, status, body) => sent.push({ status, body }), readJsonBody: async () => ({ body: { title: 'x', ingredients: '1' } }) });
    const req = /** @type {any} */ ({ method: 'POST', headers: {}, url: '/', resume() {} });
    await h.handle(req, {}, ['recipes'], { id: 'p111111111111', limited: true });
    await h.handle(req, {}, ['recipes'], { id: 'p111111111111', readOnly: true });
    await h.handle(/** @type {any} */ ({ method: 'GET', headers: {}, url: '/' }), {}, [], { id: 'p111111111111', readOnly: true });
    expect(sent.map(x => x.status)).toEqual([403, 403, 200]);
    expect(fs.existsSync(path.join(dataDir, '_recetas'))).toBe(false);
    fs.rmSync(dataDir, { recursive: true, force: true });
  });
});
