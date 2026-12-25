// @ts-check
// The family site's hub photo (vps/family-hub.js, its caption and focus in
// vps/family-site.js's settings), Patrón de lancha in the catalog, and each
// person's own Patrón progress. The real handler on a bare http server
// (127.0.0.1, a random port) over a temporary copy of the site, with
// Cloudflare Access played by tests/helpers/fake-access.js. The pictures are
// made here (a few bytes each); every email is invented.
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
const COUSIN = 'prima.ana@example.com';

// A real (tiny) PNG: w x h, a two-colour gradient.
function crc32(buf) {
  let c, crc = 0xFFFFFFFF;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xFF;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xFFFFFFFF) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(w, h) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  const rows = [];
  for (let y = 0; y < h; y++) {
    const row = Buffer.alloc(1 + w * 3);
    for (let x = 0; x < w; x++) { row[1 + x * 3] = Math.round(x / w * 255); row[2 + x * 3] = 120; row[3 + x * 3] = Math.round(y / h * 255); }
    rows.push(row);
  }
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(Buffer.concat(rows))), chunk('IEND', Buffer.alloc(0))]);
}
const PNG = png(24, 8);
const JPEG = Buffer.concat([Buffer.from([0xFF, 0xD8, 0xFF, 0xE0]), Buffer.alloc(60, 7)]);
const WEBP = Buffer.concat([Buffer.from('RIFF'), Buffer.from([40, 0, 0, 0]), Buffer.from('WEBPVP8 '), Buffer.alloc(28, 3)]);
const GIF = Buffer.concat([Buffer.from('GIF89a'), Buffer.alloc(30, 1)]);

/** @type {any} */ let jwks;
let tmp = '', root = '', dataDir = '', base = '';
/** @type {http.Server} */ let server;
const key = FA.makeKey('k1');
const logs = [];

function makeSite(dir) {
  const copy = (rel) => {
    const src = path.join(REPO, rel);
    if (!fs.existsSync(src)) return;
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.copyFileSync(src, path.join(dir, rel));
  };
  for (const page of ['familia.html', 'arbol-familiar.html', 'patron-lancha.html', 'index.html']) {
    copy(page);
    for (const a of FS.pageAssets(fs.readFileSync(path.join(REPO, page), 'utf8'))) copy(a);
  }
}

test.beforeAll(async () => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'family-hub-'));
  root = path.join(tmp, 'site');
  dataDir = path.join(root, 'data-family');
  makeSite(root);
  jwks = await FA.jwksServer([key]);
  const verifier = access.createVerifier({ team: FA.TEAM, aud: FA.AUD, certsUrl: jwks.url });
  server = http.createServer(FS.createHandler({ openDoor: true, dataDir, rootDir: root, verifier, admins: [ADMIN], log: (m) => logs.push(m) }));
  await new Promise(r => server.listen(0, '127.0.0.1', () => r(null)));
  base = 'http://127.0.0.1:' + /** @type {any} */ (server.address()).port;
});
test.afterAll(async () => {
  await new Promise(r => server.close(r));
  await new Promise(r => jwks.server.close(r));
  fs.rmSync(tmp, { recursive: true, force: true });
});

const tok = (email) => FA.sign(key, { email });
/** @param {string} method @param {string} url @param {{ as?: string, body?: any, headers?: Record<string,string> }} [o] */
function req(method, url, o = {}) {
  const headers = Object.assign({}, o.headers || {});
  if (o.as) headers['cf-access-jwt-assertion'] = tok(o.as);
  let body = o.body;
  if (body !== undefined && !Buffer.isBuffer(body) && typeof body !== 'string') { body = JSON.stringify(body); headers['content-type'] = headers['content-type'] || 'application/json'; }
  return fetch(base + url, { method, headers, body });
}
const upload = (as, buf, type) => req('PUT', '/api/family/hub/photo', { as, body: buf, headers: { 'content-type': type } });
const hubDir = () => path.join(dataDir, '_hub');
const files = () => (fs.existsSync(hubDir()) ? fs.readdirSync(hubDir()).sort() : []);
const config = async (as) => (await req('GET', '/api/family/config', { as })).json();

test.describe.configure({ mode: 'serial' });

test.describe('the family photo', () => {
  test('none at first: the config says so and the photo is a 404', async () => {
    const c = await config(UNCLE);
    expect(c.hub).toEqual({ photo: null, caption: '', focus: 'centro' });
    expect((await req('GET', '/api/family/hub/photo', { as: UNCLE })).status).toBe(404);
    // and nothing at all without a login
    expect((await req('GET', '/api/family/hub/photo')).status).toBe(403);
  });

  test('only an admin uploads or removes it; anyone else gets a 403 and nothing is written', async () => {
    expect((await upload(UNCLE, PNG, 'image/png')).status).toBe(403);
    expect((await req('DELETE', '/api/family/hub/photo', { as: COUSIN })).status).toBe(403);
    expect(files()).toEqual([]);
    // other methods and paths
    expect((await req('POST', '/api/family/hub/photo', { as: ADMIN, body: PNG, headers: { 'content-type': 'image/png' } })).status).toBe(405);
    expect((await req('GET', '/api/family/hub/other', { as: ADMIN })).status).toBe(404);
    expect((await req('GET', '/api/family/hub', { as: ADMIN })).status).toBe(404);
  });

  test('the type comes from the bytes: not a JPEG, PNG or WebP is a 415, whatever the request says', async () => {
    expect((await upload(ADMIN, GIF, 'image/png')).status).toBe(415);
    expect((await upload(ADMIN, Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>'), 'image/png')).status).toBe(415);
    expect((await upload(ADMIN, Buffer.from('hello'), 'image/jpeg')).status).toBe(415);
    expect((await upload(ADMIN, Buffer.alloc(0), 'image/jpeg')).status).toBe(415);
    // a body that is not sent as a picture at all
    expect((await upload(ADMIN, PNG, 'text/plain')).status).toBe(415);
    expect((await upload(ADMIN, PNG, 'application/json')).status).toBe(415);
    expect(files()).toEqual([]);
  });

  test('more than 10 MB is a 413', async () => {
    const big = Buffer.concat([PNG, Buffer.alloc(10 * 1024 * 1024)]);
    expect((await upload(ADMIN, big, 'image/png')).status).toBe(413);
    expect(files()).toEqual([]);
  });

  test('an admin uploads one: written whole, served to everyone signed in, private, with an ETag', async () => {
    const r = await upload(ADMIN, PNG, 'image/png');
    expect(r.status).toBe(200);
    const { photo } = await r.json();
    expect(photo).toMatch(/^\/api\/family\/hub\/photo\?v=[a-f0-9]{12}$/);
    expect(files()).toEqual(['photo.json', 'photo.png']);
    expect(fs.readFileSync(path.join(hubDir(), 'photo.png')).equals(PNG)).toBe(true);
    expect(JSON.parse(fs.readFileSync(path.join(hubDir(), 'photo.json'), 'utf8'))).toMatchObject({ ext: 'png', size: PNG.length });
    expect((await config(COUSIN)).hub.photo).toBe(photo);

    const g = await req('GET', photo, { as: COUSIN });
    expect(g.status).toBe(200);
    expect(g.headers.get('content-type')).toBe('image/png');
    expect(g.headers.get('x-content-type-options')).toBe('nosniff');
    expect(g.headers.get('cache-control')).toBe('private, max-age=86400');
    const etag = g.headers.get('etag') || '';
    expect(etag).toMatch(/^"[a-f0-9]{32}"$/);
    expect(Buffer.from(await g.arrayBuffer()).equals(PNG)).toBe(true);
    // asked again with its ETag: not modified, no body
    const again = await req('GET', '/api/family/hub/photo', { as: UNCLE, headers: { 'if-none-match': etag } });
    expect(again.status).toBe(304);
    expect((await again.arrayBuffer()).byteLength).toBe(0);
    expect((await req('GET', '/api/family/hub/photo', { as: UNCLE, headers: { 'if-none-match': 'W/' + etag } })).status).toBe(304);
    expect((await req('GET', '/api/family/hub/photo', { as: UNCLE, headers: { 'if-none-match': '"0000"' } })).status).toBe(200);
    const head = await req('HEAD', '/api/family/hub/photo', { as: UNCLE });
    expect(head.status).toBe(200);
    expect(head.headers.get('content-length')).toBe(String(PNG.length));
  });

  test('a new one replaces it atomically; the one before is kept as photo.prev (one only)', async () => {
    const before = (await config(ADMIN)).hub.photo;
    // sent as application/octet-stream: still a JPEG, from its bytes
    const r = await upload(ADMIN, JPEG, 'application/octet-stream');
    expect(r.status).toBe(200);
    const { photo } = await r.json();
    expect(photo).not.toBe(before);
    expect(files()).toEqual(['photo.jpg', 'photo.json', 'photo.prev.png']);
    expect(fs.readFileSync(path.join(hubDir(), 'photo.prev.png')).equals(PNG)).toBe(true);
    expect((await req('GET', photo, { as: UNCLE })).headers.get('content-type')).toBe('image/jpeg');

    expect((await upload(ADMIN, WEBP, 'image/webp')).status).toBe(200);
    expect(files()).toEqual(['photo.json', 'photo.prev.jpg', 'photo.webp']);
    expect(fs.readFileSync(path.join(hubDir(), 'photo.prev.jpg')).equals(JPEG)).toBe(true);
    // the same type again: the previous one is the old file of that type
    const WEBP2 = Buffer.concat([WEBP, Buffer.from([9, 9])]);
    expect((await upload(ADMIN, WEBP2, 'image/webp')).status).toBe(200);
    expect(files()).toEqual(['photo.json', 'photo.prev.webp', 'photo.webp']);
    expect(fs.readFileSync(path.join(hubDir(), 'photo.webp')).equals(WEBP2)).toBe(true);
    expect(fs.readFileSync(path.join(hubDir(), 'photo.prev.webp')).equals(WEBP)).toBe(true);
    // no temporary file is ever left behind
    expect(files().some(f => /\.part$/.test(f))).toBe(false);
  });

  test('removing it: back to no photo, the last one kept as photo.prev', async () => {
    const r = await req('DELETE', '/api/family/hub/photo', { as: ADMIN });
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ photo: null });
    expect(files()).toEqual(['photo.prev.webp']);
    expect((await config(UNCLE)).hub.photo).toBeNull();
    expect((await req('GET', '/api/family/hub/photo', { as: UNCLE })).status).toBe(404);
    // removing again is harmless
    expect((await req('DELETE', '/api/family/hub/photo', { as: ADMIN })).status).toBe(200);
    expect(files()).toEqual(['photo.prev.webp']);
    expect(logs.some(l => /hub photo removed/.test(l))).toBe(true);
  });

  test('a photo file gone from the disk reads as none', async () => {
    expect((await upload(ADMIN, PNG, 'image/png')).status).toBe(200);
    fs.unlinkSync(path.join(hubDir(), 'photo.png'));
    expect((await config(UNCLE)).hub.photo).toBeNull();
    expect((await req('GET', '/api/family/hub/photo', { as: UNCLE })).status).toBe(404);
  });

  test('the caption and focus are settings: an admin sets them, checked; everyone reads them', async () => {
    expect((await req('PUT', '/api/family/config', { as: UNCLE, body: { hub: { caption: 'x' } } })).status).toBe(403);
    expect((await req('PUT', '/api/family/config', { as: ADMIN, body: { hub: { focus: 'izquierda' } } })).status).toBe(400);
    expect((await req('PUT', '/api/family/config', { as: ADMIN, body: { hub: { caption: 'x'.repeat(81) } } })).status).toBe(400);
    expect((await req('PUT', '/api/family/config', { as: ADMIN, body: { hub: { caption: 3 } } })).status).toBe(400);
    expect((await req('PUT', '/api/family/config', { as: ADMIN, body: { hub: 'arriba' } })).status).toBe(400);
    const r = await req('PUT', '/api/family/config', { as: ADMIN, body: { hub: { caption: '  Lago Ejemplo,\n enero de 2020 ', focus: 'arriba' } } });
    expect(r.status).toBe(200);
    expect((await r.json()).hub).toMatchObject({ caption: 'Lago Ejemplo, enero de 2020', focus: 'arriba' });
    // other settings leave them be
    expect((await req('PUT', '/api/family/config', { as: ADMIN, body: { apps: { arbol: true } } })).status).toBe(200);
    expect((await config(COUSIN)).hub).toEqual({ photo: null, caption: 'Lago Ejemplo, enero de 2020', focus: 'arriba' });
    // a caption of exactly 80 is fine; an empty one clears it
    expect((await req('PUT', '/api/family/config', { as: ADMIN, body: { hub: { caption: 'y'.repeat(80) } } })).status).toBe(200);
    expect((await req('PUT', '/api/family/config', { as: ADMIN, body: { hub: { caption: '' } } })).status).toBe(200);
    expect((await config(UNCLE)).hub.caption).toBe('');
  });
});

test.describe('Patrón de lancha on the family site', () => {
  test('in the catalog, off at first: its page and its own files are a 404 until an admin turns it on', async () => {
    const c = await config(UNCLE);
    const app = c.apps.find(a => a.id === 'patron');
    expect(app).toMatchObject({ page: 'patron-lancha.html', enabled: false, title: { es: 'Patrón de lancha', en: 'Boat licence' } });
    expect(app.about.es).toMatch(/patrón deportivo de bahía/);
    expect(app.about.en).toBeTruthy();
    for (const u of ['/patron-lancha.html', '/js/patron-lancha.js', '/js/patron-lancha-data.js', '/css/patron-lancha.css']) {
      expect((await req('GET', u, { as: UNCLE })).status, u).toBe(404);
    }
    expect((await req('PUT', '/api/family/config', { as: ADMIN, body: { apps: { patron: true } } })).status).toBe(200);
    const page = await req('GET', '/patron-lancha.html', { as: UNCLE });
    expect(page.status).toBe(200);
    const html = await page.text();
    expect(html).toContain('<meta name="zs-site" content="family">');
    // the household's manifest and iOS title go; the family app's go in
    expect(html).not.toContain('manifest.json');
    expect(html.match(/rel="manifest"/g)).toHaveLength(1);
    expect(html).toContain('<link rel="manifest" href="/familia.webmanifest" crossorigin="use-credentials">');
    expect(html).toContain('<meta name="apple-mobile-web-app-title" content="Zavala Guzmán">');
    for (const u of ['/js/patron-lancha.js', '/js/patron-lancha-data.js', '/js/patron-lancha-art.js', '/css/patron-lancha.css', '/js/sync.js', '/js/family-seen.js']) {
      expect((await req('GET', u, { as: UNCLE })).status, u).toBe(200);
    }
    // the household's own pages stay out
    expect((await req('GET', '/index.html', { as: UNCLE })).status).toBe(404);
    // a page load counts for Actividad's "patron"
    expect((await req('POST', '/api/family/seen', { as: UNCLE, body: { a: 'patron', k: 'alive' } })).status).toBe(204);
    expect((await req('PUT', '/api/family/config', { as: ADMIN, body: { apps: { patron: false } } })).status).toBe(200);
    expect((await req('GET', '/patron-lancha.html', { as: UNCLE })).status).toBe(404);
    expect((await req('GET', '/js/patron-lancha.js', { as: UNCLE })).status).toBe(404);
  });

  test('each person\'s progress is their own: saved under their id, nobody else writes it', async () => {
    const uncle = await (await req('GET', '/api/me', { as: UNCLE })).json();
    const cousin = await (await req('GET', '/api/me', { as: COUSIN })).json();
    expect(uncle.id).not.toBe(cousin.id);
    const mine = { read: { reglamento: true }, best: {}, examBest: 85, examCount: 2, answered: 40, correct: 34, q: {}, exams: [] };
    const hers = { read: {}, best: {}, examBest: 0, examCount: 0, answered: 3, correct: 1, q: {}, exams: [] };
    expect((await req('PUT', '/api/kids/' + uncle.id + '/patron', { as: UNCLE, body: mine })).status).toBe(200);
    expect((await req('PUT', '/api/kids/' + cousin.id + '/patron', { as: COUSIN, body: hers })).status).toBe(200);
    // writing someone else's: refused, and theirs is untouched
    expect((await req('PUT', '/api/kids/' + uncle.id + '/patron', { as: COUSIN, body: hers })).status).toBe(403);
    expect((await req('PUT', '/api/kids/_household/patron', { as: COUSIN, body: hers })).status).toBe(403);
    const u = await (await req('GET', '/api/kids/' + uncle.id + '/patron', { as: UNCLE })).json();
    const c = await (await req('GET', '/api/kids/' + cousin.id + '/patron', { as: COUSIN })).json();
    expect(u).toMatchObject({ examBest: 85, answered: 40 });
    expect(c).toMatchObject({ examBest: 0, answered: 3 });
    expect(fs.existsSync(path.join(dataDir, uncle.id, 'patron.json'))).toBe(true);
    expect(fs.existsSync(path.join(dataDir, cousin.id, 'patron.json'))).toBe(true);
  });
});
