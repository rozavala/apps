// @ts-check
// vps/family-site.js: zavalaguzman.com, the extended-family site. The real
// handler on a bare http server (127.0.0.1, a random port) over a temporary
// copy of the site, with Cloudflare Access played by tests/helpers/fake-access.js.
// Every email is invented; nothing reaches Cloudflare or the real servers.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const FS = require('../../vps/family-site.js');
const access = require('../../vps/cf-access.js');
const FA = require('../helpers/fake-access.js');

const REPO = path.join(__dirname, '..', '..');
const ADMIN = 'abuela@example.com';
const UNCLE = 'tio.pedro@example.com';
const COUSIN = 'prima.ana@example.com';
const JPEG = Buffer.concat([Buffer.from([0xFF, 0xD8, 0xFF, 0xE0]), Buffer.alloc(60, 1)]);

/** @type {any} */ let jwks;
let tmp = '', root = '', dataDir = '', base = '';
/** @type {http.Server} */ let server;
const key = FA.makeKey('k1');
const logs = [];

// a copy of the site's public files, with things that must never be served next to them
function makeSite(dir) {
  const copy = (rel) => {
    const src = path.join(REPO, rel);
    if (!fs.existsSync(src)) return;
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.copyFileSync(src, path.join(dir, rel));
  };
  for (const page of ['familia.html', 'arbol-familiar.html', 'tenis.html', 'navidad.html', 'cancionero.html', 'albumes.html', 'recuerdos.html', 'actividad.html', 'patron-lancha.html', 'trivia.html', 'index.html', 'sw.js', 'manifest.json', 'package.json']) {
    copy(page);
    if (page.endsWith('.html')) for (const a of FS.pageAssets(fs.readFileSync(path.join(REPO, page), 'utf8'))) copy(a);
  }
  // the family app's manifest and its icons (vps/family-site.js APP_MANIFEST)
  for (const f of ['familia.webmanifest', 'icons/familia.svg', 'icons/familia-180.png', 'icons/familia-192.png', 'icons/familia-512.png', 'icons/familia-maskable-512.png']) copy(f);
  copy('vps/server.js');
  copy('vps/family-site.js');
  const put = (rel, text) => { fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true }); fs.writeFileSync(path.join(dir, rel), text); };
  put('.git/config', '[core]\n');
  put('.env', 'SECRET=1\n');
  put('vps/.env', 'SECRET=1\n');
  put('data/papa/routines.json', '{}');
  put('private/surprise.html', '<p>private</p>');
  put('js/not-on-the-list.js', '// nobody loads this');
  put('CLAUDE.md', '# notes');
}

test.beforeAll(async () => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'family-site-'));
  root = path.join(tmp, 'site');
  dataDir = path.join(root, 'data-family');
  makeSite(root);
  jwks = await FA.jwksServer([key]);
  const verifier = access.createVerifier({ team: FA.TEAM, aud: FA.AUD, certsUrl: jwks.url });
  const handler = FS.createHandler({ openDoor: true, dataDir, rootDir: root, verifier, admins: [' Abuela@Example.com '], log: (m) => logs.push(m) });
  server = http.createServer(handler);
  await new Promise(r => server.listen(0, '127.0.0.1', () => r(null)));
  base = 'http://127.0.0.1:' + /** @type {any} */ (server.address()).port;
});
test.afterAll(async () => {
  await new Promise(r => server.close(r));
  await new Promise(r => jwks.server.close(r));
  fs.rmSync(tmp, { recursive: true, force: true });
});

const tok = (email, claims) => FA.sign(key, Object.assign({ email }, claims || {}));
function req(method, url, o = {}) {
  const headers = Object.assign({}, o.headers || {});
  if (o.as) headers['cf-access-jwt-assertion'] = tok(o.as);
  let body = o.body;
  if (body !== undefined && !Buffer.isBuffer(body) && typeof body !== 'string') { body = JSON.stringify(body); headers['content-type'] = headers['content-type'] || 'application/json'; }
  return fetch(base + url, { method, headers, body });
}
// a raw request: fetch would tidy up "..", %2e and friends before sending
function raw(method, rawPath, as) {
  return new Promise((resolve, reject) => {
    const r = http.request(base + '/', { method, path: rawPath, headers: as ? { 'cf-access-jwt-assertion': tok(as) } : {} }, (res) => {
      let b = ''; res.on('data', c => { b += c; }); res.on('end', () => resolve({ status: res.statusCode, body: b }));
    });
    r.on('error', reject); r.end();
  });
}
async function me(as) { return (await req('GET', '/api/me', { as })).json(); }

test.describe.configure({ mode: 'serial' });

test('without a valid Cloudflare Access login every request is refused, static files included', async () => {
  for (const u of ['/', '/familia.html', '/arbol-familiar.html', '/js/auth.js', '/familia.webmanifest', '/icons/familia-512.png', '/icons/familia-180.png', '/api/ping', '/api/me', '/api/kids', '/nope']) {
    expect((await req('GET', u)).status, u).toBe(403);
  }
  // a header naming an email is not a login
  expect((await req('GET', '/api/me', { headers: { 'cf-access-authenticated-user-email': ADMIN } })).status).toBe(403);
  // nor is a token for another application, an expired one, or one signed by someone else
  const bad = [tok(ADMIN, { aud: ['other'] }), tok(ADMIN, { exp: Math.floor(Date.now() / 1000) - 3600 }), FA.sign(FA.makeKey('k1'), { email: ADMIN }), tok(ADMIN, { email: undefined })];
  for (const t of bad) expect((await req('GET', '/', { headers: { 'cf-access-jwt-assertion': t } })).status).toBe(403);
  expect((await req('PUT', '/api/kids/_household/family_tree', { headers: { cookie: 'CF_Authorization=nope' }, body: { v: 2 } })).status).toBe(403);
  expect(logs.some(l => /refused/.test(l))).toBe(true);
  // with one: in, from the header or the cookie
  expect((await req('GET', '/api/ping', { as: ADMIN })).status).toBe(200);
  expect((await req('GET', '/api/ping', { headers: { cookie: 'CF_Authorization=' + tok(UNCLE) } })).status).toBe(200);
});

test('only the hub, enabled app pages and the files they load are served', async () => {
  for (const u of ['/', '/familia.html', '/arbol-familiar.html', '/js/auth.js?v=31', '/js/familia.js', '/css/familia.css', '/css/zs-theme.css', '/js/arbol.js', '/css/arbol.css']) {
    const r = await req('GET', u, { as: UNCLE });
    expect(r.status, u).toBe(200);
    expect(r.headers.get('x-content-type-options')).toBe('nosniff');
  }
  expect((await req('GET', '/js/auth.js', { as: UNCLE })).headers.get('content-type')).toContain('javascript');
  for (const u of ['/index.html', '/vps/server.js', '/vps/family-site.js', '/vps/.env', '/.env', '/.git/config', '/data-family/_people.json',
    '/data/papa/routines.json', '/private/surprise.html', '/sw.js', '/manifest.json', '/package.json', '/CLAUDE.md', '/js/', '/js', '/css/',
    '/js/not-on-the-list.js', '/data-family/', '/js/auth.js/', '/JS/AUTH.JS', '/js%2Fauth.js']) {
    expect((await req('GET', u, { as: UNCLE })).status, u).toBe(404);
  }
  for (const p of ['/js/../vps/server.js', '/%2e%2e/vps/server.js', '/js/%2e%2e/vps/server.js', '/js/..%2fvps/server.js', '/js/..%2Fvps%2Fserver.js', '/./.git/config', '//vps/server.js', '/js/auth.js%00.html']) {
    const r = /** @type {any} */ (await raw('GET', p, UNCLE));
    expect(r.status, p).toBe(404);
    expect(r.body).not.toContain('require(');
  }
  // static files only read: a write is refused
  expect((await req('PUT', '/js/auth.js', { as: ADMIN, body: 'x', headers: { 'content-type': 'text/javascript' } })).status).toBe(405);
  // the household server's other routes are not here
  for (const u of ['/api/profiles', '/api/diag', '/api/media/search?q=x', '/api/omr', '/api/ical?url=x', '/api/market/spx', '/api/wc/scores', '/api']) {
    expect((await req('GET', u, { as: ADMIN })).status, u).toBe(404);
  }
  expect((await req('PUT', '/api/profiles', { as: ADMIN, body: [{ name: 'x' }] })).status).toBe(404);
});

test('pages carry the signed-in person (no email), the family-site flag and the family app\'s tags, never the household\'s manifest', async () => {
  const html = await (await req('GET', '/', { as: COUSIN })).text();
  const m = await me(COUSIN);
  expect(html).toContain('<meta name="zs-site" content="family">');
  expect(html).toContain('&quot;id&quot;:&quot;' + m.id + '&quot;');
  expect(html).not.toContain(COUSIN);
  for (const page of ['/', '/arbol-familiar.html']) {
    const h = await (await req('GET', page, { as: COUSIN })).text();
    const head = h.slice(0, h.indexOf('</head>'));
    expect(h, page).toContain('<meta name="zs-site" content="family">');
    // one manifest, the family's, fetched with the Access cookie
    expect(head.match(/rel="manifest"/g), page).toHaveLength(1);
    expect(head).toContain('<link rel="manifest" href="/familia.webmanifest" crossorigin="use-credentials">');
    expect(head).not.toContain('manifest.json');
    // iOS: a PNG touch icon (never the SVG), the app's name, full screen
    expect(head.match(/rel="apple-touch-icon"/g), page).toHaveLength(1);
    expect(head).toContain('<link rel="apple-touch-icon" href="/icons/familia-180.png">');
    expect(head).toContain('<meta name="apple-mobile-web-app-capable" content="yes">');
    expect(head).toContain('<meta name="mobile-web-app-capable" content="yes">');
    expect(head).toContain('<meta name="apple-mobile-web-app-title" content="Zavala Guzmán">');
    expect(head.match(/apple-mobile-web-app-status-bar-style/g), page).toHaveLength(1);
    expect(head).not.toContain('Patrón');
  }
  const r = await req('GET', '/', { as: COUSIN });
  expect(r.headers.get('cache-control')).toBe('no-store');
  expect(r.headers.get('x-frame-options')).toBe('DENY');
});

test('the family app\'s manifest and icons: only with a login, and every icon it names is there', async () => {
  for (const u of ['/familia.webmanifest', '/icons/familia-192.png', '/icons/familia-180.png', '/icons/familia.svg']) {
    expect((await req('GET', u)).status, u).toBe(403);
    expect((await req('GET', u, { headers: { cookie: 'CF_Authorization=nope' } })).status, u).toBe(403);
  }
  const r = await req('GET', '/familia.webmanifest', { headers: { cookie: 'CF_Authorization=' + tok(UNCLE) } });
  expect(r.status).toBe(200);
  expect(r.headers.get('content-type')).toBe('application/manifest+json; charset=utf-8');
  expect(r.headers.get('cache-control')).toBe('private, no-cache');
  const man = await r.json();
  expect(man).toMatchObject({ name: 'Zavala Guzmán', short_name: 'Familia', start_url: '/', scope: '/', display: 'standalone', theme_color: '#2C6B41' });
  expect(man.background_color).toMatch(/^#[0-9A-F]{6}$/i);
  const sizes = man.icons.map(i => i.sizes + ' ' + (i.purpose || 'any'));
  expect(sizes).toEqual(expect.arrayContaining(['192x192 any', '512x512 any', '512x512 maskable']));
  for (const i of man.icons.concat([{ src: '/icons/familia-180.png', sizes: '180x180' }])) {
    const ir = await req('GET', new URL(i.src, base + '/familia.webmanifest').pathname, { as: UNCLE });
    expect(ir.status, i.src).toBe(200);
    expect(ir.headers.get('content-type'), i.src).toBe('image/png');
    const png = Buffer.from(await ir.arrayBuffer());
    expect(png.subarray(1, 4).toString(), i.src).toBe('PNG');
    expect(png.readUInt32BE(16) + 'x' + png.readUInt32BE(20), i.src).toBe(i.sizes);
  }
  expect((await req('GET', '/icons/familia.svg', { as: UNCLE })).headers.get('content-type')).toBe('image/svg+xml');
  // read only, and the household's manifest and service worker are still not here
  expect((await req('PUT', '/familia.webmanifest', { as: ADMIN, body: '{}', headers: { 'content-type': 'application/json' } })).status).toBe(405);
  for (const u of ['/manifest.json', '/sw.js', '/familia.webmanifest/', '/icons/', '/icons/familia-1024.png']) expect((await req('GET', u, { as: UNCLE })).status, u).toBe(404);
});

test('the household site keeps its own manifest and tags: the family app\'s are only written in by the family server', async () => {
  const hh = JSON.parse(fs.readFileSync(path.join(REPO, 'manifest.json'), 'utf8'));
  expect(hh.name).not.toContain('Guzmán');
  for (const page of ['index.html', 'arbol-familiar.html', 'patron-lancha.html', 'familia.html', 'recuerdos.html']) {
    const h = fs.readFileSync(path.join(REPO, page), 'utf8');
    expect(h, page).not.toContain('familia.webmanifest');
    expect(h, page).not.toContain('familia-180.png');
    expect(h, page).not.toContain('Zavala Guzmán');
  }
  expect(fs.readFileSync(path.join(REPO, 'index.html'), 'utf8')).toMatch(/<link rel="manifest" href="manifest.json">/);
  expect(fs.readFileSync(path.join(REPO, 'sw.js'), 'utf8')).not.toContain('familia.webmanifest');
  // and the family server writes them in exactly once, even into a page that had its own
  const page = '<html><head><link rel="manifest" href="manifest.json"><link rel="apple-touch-icon" href="icons/icon.svg">\n<meta name="apple-mobile-web-app-title" content="Otra"><meta name="apple-mobile-web-app-capable" content="yes"></head><body></body></html>';
  const out = FS.injectPage(page, { id: 'p1' });
  expect(out.match(/rel="manifest"/g)).toHaveLength(1);
  expect(out.match(/apple-mobile-web-app-capable/g)).toHaveLength(1);
  expect(out).not.toContain('Otra');
  expect(out).not.toContain('icons/icon.svg');
  expect(out.indexOf('<meta name="zs-site"')).toBeLessThan(out.indexOf('rel="manifest"'));
  expect(out.indexOf('rel="manifest"')).toBeLessThan(out.indexOf('</head>'));
});

test('/api/me: a person is made on the first visit, keeps one id, and changes only their own language, never a name', async () => {
  const a = await me(UNCLE);
  expect(a).toMatchObject({ name: 'Tio', named: false, lang: 'es', email: UNCLE, isAdmin: false });
  expect(a.id).toMatch(/^p[a-f0-9]{12}$/);
  expect((await me(UNCLE)).id).toBe(a.id);
  const admin = await me('ABUELA@example.com');
  expect(admin.isAdmin).toBe(true);
  expect(admin.email).toBe(ADMIN);

  let r = await req('PUT', '/api/me', { as: UNCLE, body: { lang: 'en' } });
  expect(r.status).toBe(200);
  expect(await r.json()).toMatchObject({ id: a.id, name: 'Tio', named: false, lang: 'en' });
  // a name is an admin's to set: refused, and nothing else in that request is applied either
  for (const body of [{ name: 'Tío Pedro' }, { name: '   ' }, { name: 'Tío Pedro', lang: 'es' }]) {
    r = await req('PUT', '/api/me', { as: UNCLE, body });
    expect(r.status, JSON.stringify(body)).toBe(400);
    expect(await r.json()).toEqual({ error: 'names are set by an admin' });
  }
  expect(await me(UNCLE)).toMatchObject({ name: 'Tio', named: false, lang: 'en' });
  const stored = JSON.parse(fs.readFileSync(path.join(dataDir, '_people.json'), 'utf8')).people[UNCLE];
  expect(stored).toMatchObject({ name: 'Tio', named: false, lang: 'en' });
  expect((await req('PUT', '/api/me', { as: UNCLE, body: { lang: 'fr' } })).status).toBe(400);
  expect((await req('PUT', '/api/me', { as: UNCLE, body: 'name=x', headers: { 'content-type': 'application/x-www-form-urlencoded' } })).status).toBe(415);
  // an id or admin flag in the body changes nothing
  await req('PUT', '/api/me', { as: UNCLE, body: { id: admin.id, isAdmin: true, email: ADMIN } });
  expect(await me(UNCLE)).toMatchObject({ id: a.id, isAdmin: false, email: UNCLE });
  // an admin names them (hub settings), and that is the name from the next request on
  expect((await req('PUT', '/api/family/members/' + a.id, { as: ADMIN, body: { name: '  Tío   Pedro ' } })).status).toBe(200);
  expect(await me(UNCLE)).toMatchObject({ id: a.id, name: 'Tío Pedro', named: true });
  // a name is text, wherever it goes
  const cousin = await me(COUSIN);
  await req('PUT', '/api/family/members/' + cousin.id, { as: ADMIN, body: { name: '"><script>alert(1)</script>' } });
  const html = await (await req('GET', '/', { as: COUSIN })).text();
  expect(html).not.toContain('<script>alert(1)');
  expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
  await req('PUT', '/api/family/members/' + cousin.id, { as: ADMIN, body: { name: 'Prima Ana' } });
});

test('everyone sees who is in the family; only admins see emails', async () => {
  const p = (await (await req('GET', '/api/family/people', { as: UNCLE })).json()).people;
  expect(p.map(x => x.name)).toEqual(expect.arrayContaining(['Abuela', 'Tío Pedro', 'Prima Ana']));
  expect(JSON.stringify(p)).not.toContain('@');
  const pa = (await (await req('GET', '/api/family/people', { as: ADMIN })).json()).people;
  expect(pa.find(x => x.name === 'Tío Pedro')).toMatchObject({ email: UNCLE, isAdmin: false });
  expect(pa.find(x => x.name === 'Abuela')).toMatchObject({ email: ADMIN, isAdmin: true });
});

test('settings: everyone reads them, only an admin changes them, links must be https', async () => {
  const c = await (await req('GET', '/api/family/config', { as: UNCLE })).json();
  expect(c.apps).toEqual([expect.objectContaining({ id: 'arbol', page: 'arbol-familiar.html', enabled: true }), expect.objectContaining({ id: 'tenis', page: 'tenis.html', enabled: false }), expect.objectContaining({ id: 'navidad', page: 'navidad.html', enabled: false }), expect.objectContaining({ id: 'cancionero', page: 'cancionero.html', enabled: false }), expect.objectContaining({ id: 'albumes', page: 'albumes.html', enabled: false }), expect.objectContaining({ id: 'recuerdos', page: 'recuerdos.html', enabled: false }), expect.objectContaining({ id: 'patron', page: 'patron-lancha.html', enabled: false }), expect.objectContaining({ id: 'recetas', page: 'recetas.html', enabled: false }), expect.objectContaining({ id: 'trivia', page: 'trivia.html', enabled: false })]);
  expect(c.links).toEqual([expect.objectContaining({ url: 'https://casas.rozavala.com/', title: { es: 'Casas', en: 'Houses' } })]);

  expect((await req('PUT', '/api/family/config', { as: UNCLE, body: { apps: { arbol: false } } })).status).toBe(403);
  for (const bad of ['http://casas.rozavala.com/', 'javascript:alert(1)', 'https://user:pw@example.com/', '']) {
    expect((await req('PUT', '/api/family/config', { as: ADMIN, body: { links: [{ title: { es: 'X' }, url: bad }] } })).status, bad).toBe(400);
  }
  expect((await req('PUT', '/api/family/config', { as: ADMIN, body: { links: [{ title: { es: '' }, url: 'https://example.com/' }] } })).status).toBe(400);
  expect((await req('PUT', '/api/family/config', { as: ADMIN, body: { links: new Array(9).fill({ title: { es: 'X' }, url: 'https://example.com/' }) } })).status).toBe(400);
  const r = await req('PUT', '/api/family/config', { as: ADMIN, body: { apps: { arbol: true, made_up: true }, links: [
    { title: { es: 'Casas', en: 'Houses' }, url: 'https://casas.rozavala.com/' },
    { title: { es: 'Fotos del verano' }, about: { es: 'El álbum' }, url: 'https://example.com/album' }] } });
  expect(r.status).toBe(200);
  const saved = await r.json();
  expect(saved.apps.map(a => a.id)).toEqual(['arbol', 'tenis', 'navidad', 'cancionero', 'albumes', 'recuerdos', 'patron', 'recetas', 'trivia']);
  expect(saved.links[1]).toEqual({ title: { es: 'Fotos del verano', en: 'Fotos del verano' }, about: { es: 'El álbum', en: 'El álbum' }, url: 'https://example.com/album' });
  expect((await (await req('GET', '/api/family/config', { as: COUSIN })).json()).links).toHaveLength(2);
});

test('a turned-off app is gone: its page, its own files, its shared items and its photos and recordings', async () => {
  expect((await req('PUT', '/api/family/config', { as: ADMIN, body: { apps: { arbol: false } } })).status).toBe(200);
  expect((await req('GET', '/arbol-familiar.html', { as: UNCLE })).status).toBe(404);
  expect((await req('GET', '/js/arbol.js', { as: UNCLE })).status).toBe(404);
  expect((await req('GET', '/css/arbol.css', { as: UNCLE })).status).toBe(404);
  // files the hub loads too stay
  expect((await req('GET', '/js/auth.js', { as: UNCLE })).status).toBe(200);
  expect((await req('PUT', '/api/kids/_household/family_tree', { as: UNCLE, body: { v: 2, ts: 1 } })).status).toBe(403);
  // the tree's photos and recordings too, for everyone, admins included
  const fid = 'a'.repeat(32);
  expect((await req('PUT', '/api/files/arbol/' + fid, { as: UNCLE, body: JPEG, headers: { 'content-type': 'image/jpeg' } })).status).toBe(404);
  expect((await req('GET', '/api/files/arbol/' + fid, { as: ADMIN })).status).toBe(404);
  expect((await req('DELETE', '/api/files/arbol/' + fid, { as: ADMIN })).status).toBe(404);
  expect((await req('GET', '/api/files/arbol/not-an-id', { as: ADMIN })).status).toBe(404);
  expect(fs.existsSync(path.join(dataDir, '_household', 'files', fid + '.jpg'))).toBe(false);
  expect((await req('PUT', '/api/family/config', { as: ADMIN, body: { apps: { arbol: true } } })).status).toBe(200);
  // back on: the files work again
  expect((await req('PUT', '/api/files/arbol/' + fid, { as: UNCLE, body: JPEG, headers: { 'content-type': 'image/jpeg' } })).status).toBe(200);
  expect((await req('GET', '/api/files/arbol/' + fid, { as: COUSIN })).status).toBe(200);
  expect((await req('DELETE', '/api/files/arbol/' + fid, { as: UNCLE })).status).toBe(200);
  expect((await req('GET', '/arbol-familiar.html', { as: UNCLE })).status).toBe(200);
});

test('writes: your own data and the shared tree only; reads: everyone\'s', async () => {
  const uncle = await me(UNCLE), cousin = await me(COUSIN);
  // own bucket
  let r = await req('PUT', '/api/kids/' + uncle.id + '/arbol', { as: UNCLE, body: { v: 1, q: { grand: 4 } } });
  expect(r.status).toBe(200);
  expect((await r.json()).status).toBe('saved');
  // someone else's: refused, and nothing is written
  r = await req('PUT', '/api/kids/' + cousin.id + '/arbol', { as: UNCLE, body: { v: 1, q: { grand: 0 } } });
  expect(r.status).toBe(403);
  expect(fs.existsSync(path.join(dataDir, cousin.id))).toBe(false);
  // made-up buckets and household items that are not Árbol's
  for (const u of ['/api/kids/papa/arbol', '/api/kids/_people/x', '/api/kids/_household/shopping', '/api/kids/_household/bank', '/api/kids/_household/family_tree_x', '/api/kids/_household/family_tree_0']) {
    expect((await req('PUT', u, { as: ADMIN, body: { a: 1 } })).status, u).toBe(403);
  }
  // the shared tree, its pieces: anyone
  expect((await req('PUT', '/api/kids/_household/family_tree_1', { as: UNCLE, body: { i: 1, ts: 5, d: 'abc' } })).status).toBe(200);
  expect((await req('PUT', '/api/kids/_household/family_tree', { as: UNCLE, body: { v: 2, ts: 5, parts: 1, enc: 'json', len: 3 } })).status).toBe(200);
  // reads: anyone, anyone's
  expect(await (await req('GET', '/api/kids/' + uncle.id + '/arbol', { as: COUSIN })).json()).toMatchObject({ q: { grand: 4 } });
  expect(await (await req('GET', '/api/kids/_household', { as: COUSIN })).json()).toMatchObject({ family_tree: { v: 2, ts: 5 } });
  const list = (await (await req('GET', '/api/kids', { as: COUSIN })).json()).kids;
  expect(list).toEqual(expect.arrayContaining([uncle.id, '_household']));
  expect(list.some(k => k.startsWith('.'))).toBe(false);
  // a body that is not a JSON object
  expect((await req('PUT', '/api/kids/' + uncle.id + '/arbol', { as: UNCLE, body: [1, 2] })).status).toBe(400);
  expect((await req('PUT', '/api/kids/' + uncle.id + '/arbol', { as: UNCLE, body: '{"a":', headers: { 'content-type': 'application/json' } })).status).toBe(400);
  expect((await req('PUT', '/api/kids/' + uncle.id + '/arbol', { as: UNCLE, body: '{"a":1}', headers: { 'content-type': 'text/plain' } })).status).toBe(415);
  // from another site's page: refused
  expect((await req('PUT', '/api/kids/' + uncle.id + '/arbol', { as: UNCLE, body: { a: 1 }, headers: { origin: 'https://evil.example.com' } })).status).toBe(403);
});

test('only an admin can empty the tree; every shared write keeps the copy it replaces', async () => {
  expect((await req('PUT', '/api/kids/_household/family_tree', { as: UNCLE, body: { v: 2, ts: 9, empty: 1 } })).status).toBe(403);
  expect((await (await req('GET', '/api/kids/_household/family_tree', { as: UNCLE })).json()).empty).toBeUndefined();
  expect((await req('PUT', '/api/kids/_household/family_tree', { as: ADMIN, body: { v: 2, ts: 9, empty: 1 } })).status).toBe(200);
  const hist = path.join(dataDir, '.history', '_household', 'family_tree');
  const copies = fs.readdirSync(hist);
  expect(copies.length).toBeGreaterThanOrEqual(1);
  expect(JSON.parse(fs.readFileSync(path.join(hist, copies[copies.length - 1]), 'utf8'))).toMatchObject({ v: 2, ts: 5, parts: 1 });
  // the history is not reachable through the API
  expect((await raw('GET', '/api/kids/.history/x', UNCLE)).status).toBe(400);
  for (let i = 0; i < 12; i++) await req('PUT', '/api/kids/_household/family_tree_1', { as: UNCLE, body: { i: 1, ts: 100 + i, d: 'x' } });
  expect(fs.readdirSync(path.join(dataDir, '.history', '_household', 'family_tree_1')).length).toBe(10);
});

test('names that could leave the data folder are refused', async () => {
  for (const p of ['/api/kids/..%2F..%2Fetc/passwd', '/api/kids/..', '/api/kids/%2e%2e/x', '/api/kids/a%5Cb/x', '/api/kids/a%00b/x', '/api/kids/.history', '/api/kids/x/..%2F_people',
    '/api/kids/x/a%2Fb', '/api/kids/x/.env', '/api/kids/x/y/z', '/api/kids/%E0%A4%A']) {
    const r = /** @type {any} */ (await raw('GET', p, ADMIN));
    expect([400, 404], p).toContain(r.status);
    expect(r.body).not.toContain('root:');
  }
  expect((await raw('PUT', '/api/kids/..%2F..%2Ftmp/x', ADMIN)).status).toBe(400);
});

test('photos and recordings: anyone adds; the one who added it, or an admin, deletes', async () => {
  const id = (n) => n.toString(16).padStart(32, '0');
  const put = (n, as) => req('PUT', '/api/files/arbol/' + id(n), { as, body: JPEG, headers: { 'content-type': 'image/jpeg' } });
  expect((await put(1, UNCLE)).status).toBe(200);
  expect((await put(2, UNCLE)).status).toBe(200);
  const g = await req('GET', '/api/files/arbol/' + id(1), { as: COUSIN });
  expect(g.status).toBe(200);
  expect(g.headers.get('content-security-policy')).toContain('sandbox');
  // someone else may not delete it
  expect((await req('DELETE', '/api/files/arbol/' + id(1), { as: COUSIN })).status).toBe(403);
  expect((await req('GET', '/api/files/arbol/' + id(1), { as: COUSIN })).status).toBe(200);
  // its uploader may; an admin may delete anyone's
  expect((await (await req('DELETE', '/api/files/arbol/' + id(1), { as: UNCLE })).json()).status).toBe('deleted');
  expect((await (await req('DELETE', '/api/files/arbol/' + id(2), { as: ADMIN })).json()).status).toBe('deleted');
  expect((await req('GET', '/api/files/arbol/' + id(1), { as: COUSIN })).status).toBe(404);
  // the usual checks still apply: an HTML "photo" is refused
  const html = await req('PUT', '/api/files/arbol/' + id(3), { as: UNCLE, body: Buffer.from('<html><script>alert(1)</script></html>'), headers: { 'content-type': 'image/jpeg' } });
  expect(html.status).toBe(415);
  expect((await req('GET', '/api/files/arbol/not-an-id', { as: UNCLE })).status).toBe(400);
});

test('email links to the tree: only admins see or change them; each person gets only their own', async () => {
  const NIECE = 'sobrina.sofia@example.com';
  const links = async (as) => (await req('GET', '/api/family/links', { as })).json();
  // not for everyone: no list, no changes, and no email anywhere in the answer
  for (const as of [UNCLE, COUSIN]) {
    const g = await req('GET', '/api/family/links', { as });
    expect(g.status).toBe(403);
    expect(await g.text()).not.toContain('@');
    expect((await req('PUT', '/api/family/links', { as, body: { email: as, treeId: 'I12' } })).status).toBe(403);
  }
  expect(await links(ADMIN)).toEqual({ links: [] });

  // an admin links someone who has never signed in; the email is tidied like a login's
  let r = await req('PUT', '/api/family/links', { as: ADMIN, body: { email: '  Sobrina.Sofia@Example.COM ', treeId: 'I12' } });
  expect(r.status).toBe(200);
  expect((await r.json()).links).toEqual([expect.objectContaining({ email: NIECE, treeId: 'I12' })]);
  // which makes nobody new
  expect((await (await req('GET', '/api/family/people', { as: ADMIN })).json()).people.some(p => p.email === NIECE)).toBe(false);

  // the email rule is the login's; a tree id is a short plain word
  for (const email of ['no-at-sign', 'two words@example.com', 'a@b@c d', 'x'.repeat(250) + '@example.com', 42, null, undefined]) {
    expect((await req('PUT', '/api/family/links', { as: ADMIN, body: { email, treeId: 'I12' } })).status, String(email)).toBe(400);
  }
  for (const treeId of ['../I12', 'I 12', 'I12/x', '<b>', 'x'.repeat(41), 12, true, {}, undefined]) {
    expect((await req('PUT', '/api/family/links', { as: ADMIN, body: { email: NIECE, treeId } })).status, String(treeId)).toBe(400);
  }
  expect((await req('PUT', '/api/family/links', { as: ADMIN, body: 'email=x', headers: { 'content-type': 'text/plain' } })).status).toBe(415);
  expect((await req('PUT', '/api/family/links', { as: ADMIN, body: [] })).status).toBe(400);
  expect((await req('DELETE', '/api/family/links', { as: ADMIN })).status).toBe(405);
  expect((await links(ADMIN)).links).toEqual([expect.objectContaining({ email: NIECE, treeId: 'I12' })]);

  // a signed-in person's link reaches them, and only them: /api/me and their pages
  await req('PUT', '/api/family/links', { as: ADMIN, body: { email: UNCLE, treeId: 'I22' } });
  expect(await me(UNCLE)).toMatchObject({ email: UNCLE, treeId: 'I22' });
  expect((await me(COUSIN)).treeId).toBeUndefined();
  const mine = await (await req('GET', '/arbol-familiar.html', { as: UNCLE })).text();
  expect(mine).toContain('&quot;treeId&quot;:&quot;I22&quot;');
  for (const e of [UNCLE, NIECE, ADMIN]) expect(mine).not.toContain(e);
  const theirs = await (await req('GET', '/', { as: COUSIN })).text();
  expect(theirs).not.toContain('treeId');
  expect(theirs).not.toContain('I22');
  // the people list stays email-free for members, and the log never names an email
  expect(JSON.stringify((await (await req('GET', '/api/family/people', { as: COUSIN })).json()))).not.toContain('@');
  expect(logs.filter(l => /link/.test(l)).join('\n')).not.toContain('@');
  // the file is data, never a page
  expect((await req('GET', '/data-family/_links.json', { as: ADMIN })).status).toBe(404);
  expect((await raw('GET', '/_links.json', ADMIN)).status).toBe(404);
  expect(JSON.parse(fs.readFileSync(path.join(dataDir, '_links.json'), 'utf8')).links[UNCLE].treeId).toBe('I22');

  // relinking replaces; null (or '') removes
  await req('PUT', '/api/family/links', { as: ADMIN, body: { email: UNCLE, treeId: 'I15' } });
  expect((await me(UNCLE)).treeId).toBe('I15');
  expect((await req('PUT', '/api/family/links', { as: ADMIN, body: { email: UNCLE, treeId: null } })).status).toBe(200);
  expect((await me(UNCLE)).treeId).toBeUndefined();
  expect(await (await req('GET', '/', { as: UNCLE })).text()).not.toContain('treeId');
  await req('PUT', '/api/family/links', { as: ADMIN, body: { email: NIECE, treeId: '' } });
  expect(await links(ADMIN)).toEqual({ links: [] });
});

test('email links: at most 500', async () => {
  const email = (i) => 'primo' + i + '@example.com';
  for (let i = 0; i < 500; i += 50) {
    const batch = [];
    for (let j = i; j < i + 50; j++) batch.push(req('PUT', '/api/family/links', { as: ADMIN, body: { email: email(j), treeId: 'I' + j } }));
    for (const r of await Promise.all(batch)) expect(r.status).toBe(200);
  }
  expect((await (await req('GET', '/api/family/links', { as: ADMIN })).json()).links).toHaveLength(500);
  const full = await req('PUT', '/api/family/links', { as: ADMIN, body: { email: 'one.more@example.com', treeId: 'I1' } });
  expect(full.status).toBe(400);
  expect((await full.json()).error).toMatch(/500/);
  // changing or removing one still works, and frees a place
  expect((await req('PUT', '/api/family/links', { as: ADMIN, body: { email: email(7), treeId: 'I8' } })).status).toBe(200);
  expect((await req('PUT', '/api/family/links', { as: ADMIN, body: { email: email(7), treeId: null } })).status).toBe(200);
  expect((await req('PUT', '/api/family/links', { as: ADMIN, body: { email: 'one.more@example.com', treeId: 'I1' } })).status).toBe(200);
});

test('a page asked for on an older address goes to the same page on zavalaguzman.com; the API answers everywhere', async () => {
  const get = (p, headers, method = 'GET', as = UNCLE) => new Promise((resolve, reject) => {
    const r = http.request(base + '/', { method, path: p, headers: Object.assign(as ? { 'cf-access-jwt-assertion': tok(as) } : {}, headers) }, (res) => {
      res.resume(); res.on('end', () => resolve({ status: res.statusCode, location: res.headers.location }));
    });
    r.on('error', reject); r.end();
  });
  expect(FS.FAMILY_HOST).toBe('zavalaguzman.com');
  for (const h of ['apps.rozavala.com', 'APPS.rozavala.com:443', 'www.zavalaguzman.com']) {
    expect(await get('/recuerdos.html?mapa=1', { host: h })).toEqual({ status: 302, location: 'https://zavalaguzman.com/recuerdos.html?mapa=1' });
    expect(await get('/', { 'x-forwarded-host': h })).toEqual({ status: 302, location: 'https://zavalaguzman.com/' });
    expect((await get('/familia.html', { host: h }, 'HEAD')).status).toBe(302);
    // the API is not moved: a page still open on the old address keeps working
    expect((await get('/api/ping', { host: h })).status).toBe(200);
    // no login, no redirect either: refused as before
    expect((await get('/', { host: h }, 'GET', null)).status).toBe(403);
  }
  // the site's own address and any other host (tests, a preview) are served where they are
  for (const h of ['zavalaguzman.com', '127.0.0.1', 'evil.example']) {
    expect((await get('/familia.html', { host: h })).status, h).toBe(200);
  }
  // the target is always the fixed address, never one taken from the request
  const r = /** @type {any} */ (await get('//evil.example/x', { host: 'apps.rozavala.com' }));
  expect(r.location.startsWith('https://zavalaguzman.com/')).toBe(true);
});
