// @ts-check
// Álbumes, the whole family's Google Photos albums (albumes.html on
// zavalaguzman.com), in a browser: the older page, as a site that has the
// old "albumes" switch on and Recuerdos off still sees it (its add and edit
// form is js/albumes-form.js, the same as in Recuerdos). The albums' home is
// Recuerdos now: tests/e2e/recuerdos-albums.spec.js. The page is the real file with the tags
// the family server writes into it (vps/family-site.js injectPage), and its
// /api/... calls (JSON, the covers, an uploaded picture) are answered by a
// stand-in for the site: the real handler on 127.0.0.1 over a temporary
// folder, with Cloudflare Access played by tests/helpers/fake-access.js and
// the cover fetcher replaced by a fake that draws its own pictures. Nothing
// reaches Google: the browser cannot resolve any outside host, and Google's
// hosts are answered by a stub page here. Every person, album id and title
// is invented.
//
// ALBUMES_SHOTS=<folder> also saves screenshots of the grid, the add form and
// a phone there (for a PR); without it nothing is written.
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
const PAGE = fs.readFileSync(path.join(REPO, 'albumes.html'), 'utf8');
const HUB = fs.readFileSync(path.join(REPO, 'familia.html'), 'utf8');
const ADMIN = 'organiza@example.com';
const ANA = 'ana.prueba@example.com';
const LUIS = 'luis.ejemplo@example.com';
const SHOTS = process.env.ALBUMES_SHOTS || '';
const NOW = new Date('2026-12-05T18:00:00Z');
const key = FA.makeKey('alb-e2e');
const KEY = 'FakeKey-0123456789_abcdef';
const share = (id) => 'https://photos.google.com/share/AF1QipFake' + id + '_0123456789abcdef?key=' + KEY;

const TREE = {
  v: 1, imp: null, cfg: { map: {} },
  P: { T1: { g: 'Ana', s: 'Prueba', e: [] }, T2: { g: 'Luis', s: 'Ejemplo', e: [] }, T3: { g: 'Rosa', s: 'Prueba', e: [] }, T4: { g: 'Tomás', s: 'Ejemplo', e: [] } },
  F: {}
};

// ---------------------------------------------------------------
// Pictures made here: a small PNG of an invented scene (sky, sun, hills, water)
// ---------------------------------------------------------------
const CRC = (() => { const t = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(buf) { let c = 0xFFFFFFFF; for (const b of buf) c = CRC[(c ^ b) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function scene(sky, hill, water, sunX) {
  const W = 320, H = 240;
  const raw = Buffer.alloc((W * 3 + 1) * H);
  for (let y = 0; y < H; y++) {
    raw[y * (W * 3 + 1)] = 0;
    for (let x = 0; x < W; x++) {
      const ridge = 130 + 28 * Math.sin(x / 37 + sunX) + 12 * Math.sin(x / 13);
      let c;
      if (y > 190) c = water.map((v, i) => v + ((x + y) % 9 === 0 ? 30 : 0) * (i === 2 ? 1 : 0.6));
      else if (y > ridge) c = hill.map(v => v - (y - ridge) * 0.4);
      else if ((x - sunX * 40) ** 2 + (y - 50) ** 2 < 400) c = [250, 205, 90];
      else c = sky.map(v => v + y * 0.25);
      const o = y * (W * 3 + 1) + 1 + x * 3;
      raw[o] = Math.max(0, Math.min(255, c[0])); raw[o + 1] = Math.max(0, Math.min(255, c[1])); raw[o + 2] = Math.max(0, Math.min(255, c[2]));
    }
  }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
const PICS = [
  scene([120, 170, 220], [70, 120, 80], [60, 120, 160], 5),
  scene([250, 190, 150], [150, 110, 70], [70, 110, 150], 2),
  scene([40, 60, 110], [30, 80, 60], [30, 60, 100], 6),
  scene([170, 210, 230], [110, 150, 90], [50, 140, 170], 3),
  scene([230, 220, 200], [120, 140, 100], [80, 130, 150], 1)
];
const pic = (i) => ({ buf: PICS[i % PICS.length], type: 'image/png', ext: 'png' });

/** @type {any} */ let jwks;
test.beforeAll(async () => { jwks = await FA.jwksServer([key]); });
test.afterAll(async () => { await new Promise(r => jwks.server.close(r)); });

async function shot(page, name, full = true) {
  if (!SHOTS) return;
  // covers load lazily: load them all for a full-page picture
  await page.evaluate(async () => {
    const imgs = [...document.querySelectorAll('img')];
    imgs.forEach(i => { i.loading = 'eager'; });
    await Promise.all(imgs.map(i => i.complete ? null : new Promise(r => { i.onload = i.onerror = r; })));
  });
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: path.join(SHOTS, name), fullPage: full });
}

// The fake cover fetcher: what "Google" says for each link (anything else: a private album)
const PAGES = {
  [share('Navidad22')]: { title: 'Navidad 2022', image: pic(2) },
  'https://photos.app.goo.gl/FakeVerano21': { title: 'Verano en el lago', image: pic(0), finalUrl: share('Verano21') },
  [share('Cumple19')]: { title: 'Los 80 de la abuela', image: pic(1) },
  [share('Paseo23')]: { title: 'Paseo al cerro', image: pic(3) },
  [share('Matri18')]: { title: 'Matrimonio de los primos', image: pic(4) },
  [share('NuevoAlbum')]: { title: 'Año Nuevo en la playa', image: pic(3) }
};
async function fakeFetch(url) {
  const r = PAGES[url];
  return r ? Object.assign({ title: null, image: null, finalUrl: url, reason: null }, r) : { title: null, image: null, finalUrl: null, reason: 'private' };
}

async function site(o = {}) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'albumes-e2e-'));
  const dir = path.join(dataDir, '_household');
  fs.mkdirSync(dir, { recursive: true });
  const d = zlib.gzipSync(Buffer.from(JSON.stringify(TREE))).toString('base64');
  fs.writeFileSync(path.join(dir, 'family_tree_1.json'), JSON.stringify({ i: 1, ts: 7, d }));
  fs.writeFileSync(path.join(dir, 'family_tree.json'), JSON.stringify({ v: 2, ts: 7, parts: 1, enc: 'gzip64', len: d.length, people: 4 }));
  const verifier = access.createVerifier({ team: FA.TEAM, aud: FA.AUD, certsUrl: jwks.url });
  const server = http.createServer(FS.createHandler({ openDoor: true, dataDir, rootDir: REPO, verifier, admins: [ADMIN], log: () => {}, now: () => NOW, albumsFetch: fakeFetch, albumsGap: 0 }));
  await new Promise(r => server.listen(0, '127.0.0.1', () => r(null)));
  const base = 'http://127.0.0.1:' + /** @type {any} */ (server.address()).port;
  async function call(method, url, as, body) {
    const headers = { 'cf-access-jwt-assertion': FA.sign(key, { email: as }) };
    if (body !== undefined) headers['content-type'] = 'application/json';
    const r = await fetch(base + url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    const out = { status: r.status, body: await r.json() };
    if (r.status !== 200) throw new Error(method + ' ' + url + ': ' + r.status + ' ' + JSON.stringify(out.body));
    return out;
  }
  await call('GET', '/api/me', ADMIN);
  await call('PUT', '/api/family/config', ADMIN, { apps: { albumes: true } });
  const ids = {};
  ids.ana = (await call('POST', '/api/family/members', ADMIN, { treeId: 'T1', email: ANA })).body.id;
  ids.luis = (await call('POST', '/api/family/members', ADMIN, { treeId: 'T2', email: LUIS })).body.id;
  ids.rosa = (await call('POST', '/api/family/members', ADMIN, { treeId: 'T3' })).body.id;
  ids.tomas = (await call('POST', '/api/family/members', ADMIN, { treeId: 'T4', nick: 'Tomi' })).body.id;
  for (const e of [ANA, LUIS]) await call('GET', '/api/me', e);
  const AL = {};
  // albums added the way the page does it: the link looked up, then saved with its token
  async function add(as, url, o) {
    const p = (await call('POST', '/api/family/albumes/preview', as, { url })).body;
    return (await call('POST', '/api/family/albumes/albums', as, Object.assign({ url, title: p.title || 'Sin título', token: p.token }, o))).body.album.id;
  }
  if (o.albums !== false) {
    AL.navidad = await add(ANA, share('Navidad22') + '&obfsgid=1', { date: '2022-12-24', place: 'Casa de los abuelos', tags: ['navidad'], members: [ids.ana, ids.rosa, ids.tomas, ids.luis] });
    AL.verano = await add(LUIS, 'https://photos.app.goo.gl/FakeVerano21', { date: '2021-02', place: 'Lago Azul', tags: ['verano', 'paseo'], members: [ids.luis, ids.rosa] });
    AL.cumple = await add(ANA, share('Cumple19'), { date: '2019-12-03', place: 'Viña del Mar', tags: ['cumpleaños'], notes: 'Fotos de los primos.' });
    AL.paseo = await add(LUIS, share('Paseo23'), { title: 'Paseo al Cajón del Maipo', date: '2023-01-15', place: 'Cajón del Maipo', tags: ['paseo'] });
    AL.matri = await add(ADMIN, share('Matri18'), { date: '2018', place: 'Santiago', tags: ['matrimonio'] });
    AL.verano22 = await add(ANA, share('Lago22'), { title: 'Vacaciones en el lago 2022', date: '2022-02-10', place: 'Lago Azul', tags: ['verano'] });
  }
  return {
    dataDir, ids, AL, call,
    close: async () => { await new Promise(r => server.close(r)); fs.rmSync(dataDir, { recursive: true, force: true }); },
    // a browser page signed in as `as`: the page gets the injected tags, /api/... goes to the stand-in
    async open(page, as, url = '/albumes.html') {
      await page.route(/tail57521e\.ts\.net/, r => r.abort());
      // Google's hosts: a stub page here, never the real thing (a new tab opened by a card lands on it)
      await page.context().route(/^https:\/\/(photos\.google\.com|photos\.app\.goo\.gl|[a-z0-9.-]*googleusercontent\.com)\//, r => r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>stub</title><p>Google Photos (stub)</p>' }));
      await page.clock.setFixedTime(NOW);
      const me = (await call('GET', '/api/me', as)).body;
      const tags = { id: me.id, name: me.name, named: me.named, lang: me.lang, isAdmin: me.isAdmin, treeId: me.treeId };
      await page.route('**/albumes.html*', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: FS.injectPage(PAGE, tags) }));
      await page.route('**/familia.html', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: FS.injectPage(HUB, tags) }));
      await page.route('**/api/**', async (route) => {
        const req = route.request(), u = new URL(req.url()), h = req.headers();
        const headers = { 'cf-access-jwt-assertion': FA.sign(key, { email: as }) };
        if (h['content-type']) headers['content-type'] = h['content-type'];
        const body = req.method() === 'GET' || req.method() === 'HEAD' ? undefined : req.postDataBuffer() || undefined;
        const r = await fetch(base + u.pathname + u.search, { method: req.method(), headers, body });
        const out = {};
        for (const k of ['content-type', 'content-length']) { const v = r.headers.get(k); if (v) out[k] = v; }
        return route.fulfill({ status: r.status, headers: out, body: Buffer.from(await r.arrayBuffer()) });
      });
      await page.goto(url);
      return me;
    }
  };
}

test.describe('Álbumes', () => {
  /** @type {any} */ let S;
  test.afterEach(async () => { if (S) await S.close(); S = null; });

  test('add an album by pasting its link: cleaned, its title filled in, its cover shown', async ({ page }) => {
    S = await site({ albums: false });
    await page.setViewportSize({ width: 1200, height: 900 });
    await S.open(page, LUIS);
    await expect(page.getByRole('heading', { name: 'Todavía no hay álbumes' })).toBeVisible();
    await expect(page.locator('.al-hero')).toContainText('toda la familia (o casi toda)');
    await page.getByRole('link', { name: 'Agregar un álbum' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Agregar un álbum' })).toBeVisible();
    // not Google Photos: said at once, nothing saved
    await page.getByLabel('Enlace del álbum en Google Fotos').fill('https://example.com/fotos');
    await page.getByRole('button', { name: 'Buscar el álbum' }).click();
    await expect(page.locator('.al-msg.err')).toContainText('Solo enlaces de Google Fotos');
    // a link from an email, with the recipient's tracking parameters
    await page.getByLabel('Enlace del álbum en Google Fotos').fill('Miren: ' + share('NuevoAlbum') + '&obfsgid=118000000000000000001&email=luis.ejemplo%40example.com');
    await page.getByRole('button', { name: 'Buscar el álbum' }).click();
    await expect(page.getByLabel('Título')).toHaveValue('Año Nuevo en la playa');
    await expect(page.getByLabel('Enlace del álbum en Google Fotos')).toHaveValue(share('NuevoAlbum'));
    await expect(page.locator('.al-prev img')).toBeVisible();
    expect(await page.locator('.al-prev img').evaluate(i => /** @type {HTMLImageElement} */ (i).naturalWidth)).toBe(320);
    await expect(page.getByLabel('Año', { exact: true })).toBeFocused();
    await page.getByLabel('Año', { exact: true }).fill('2024');
    await page.getByLabel('Mes (si lo sabes)').selectOption({ label: 'enero' });
    await page.getByLabel('Día').selectOption('1');
    await page.getByLabel('Lugar').fill('La casa de la playa');
    await page.getByRole('button', { name: 'año nuevo' }).click();
    await page.getByRole('button', { name: 'verano' }).click();
    await page.getByLabel('Quiénes estaban (opcional)').fill('Tomi');
    await page.getByRole('button', { name: 'Agregar', exact: true }).nth(1).click();
    await page.getByLabel('Quiénes estaban (opcional)').fill('Rosa Prueba');
    await page.getByLabel('Quiénes estaban (opcional)').press('Enter');
    await expect(page.locator('.al-mchip')).toHaveText(['Tomás Ejemplo «Tomi»×', 'Rosa Prueba×']);
    await shot(page, 'albumes-add.png');
    await page.getByRole('button', { name: 'Guardar el álbum' }).click();
    await expect(page.locator('.al-msg.ok')).toContainText('El álbum está en la lista');
    const card = page.locator('.al-card').first();
    await expect(card.locator('h3')).toHaveText('Año Nuevo en la playa');
    await expect(card.locator('.al-when')).toHaveText('1 ene 2024 · La casa de la playa');
    await expect(card.locator('.al-tag')).toHaveText(['año nuevo', 'verano']);
    await expect(card.locator('.al-who')).toHaveText('Tomi, Rosa');
    await expect(card.locator('.al-by')).toHaveText('Lo agregaste tú');
    await expect(card.locator('.al-cover img')).toHaveAttribute('src', /^\/api\/family\/albumes\/covers\/[a-f0-9]{32}$/);
    await expect(card.locator('a.al-open')).toHaveAttribute('href', share('NuevoAlbum'));
    await expect(page.locator('.al-year h2 span')).toHaveText(['2024']);
    // nothing of the email's tracking anywhere on the page
    expect(await page.content()).not.toMatch(/obfsgid|luis\.ejemplo%40/);
  });

  test('the grid by year, newest first; search without accents, a year, an occasion', async ({ page }) => {
    S = await site();
    await page.setViewportSize({ width: 1280, height: 900 });
    await S.open(page, ANA);
    await expect(page.locator('.al-year h2 span')).toHaveText(['2023', '2022', '2021', '2019', '2018']);
    await expect(page.locator('.al-card h3')).toHaveText(['Paseo al Cajón del Maipo', 'Navidad 2022', 'Vacaciones en el lago 2022', 'Verano en el lago', 'Los 80 de la abuela', 'Matrimonio de los primos']);
    await expect(page.locator('#al-count')).toHaveText('6 álbumes');
    // covers are the site's own; one album Google would not give a cover to has the drawn one
    await expect(page.locator('.al-cover img')).toHaveCount(5);
    await expect(page.locator('.al-card', { hasText: 'Vacaciones en el lago 2022' }).locator('.al-cover svg.al-ph')).toBeVisible();
    for (const src of await page.locator('.al-cover img').evaluateAll(l => l.map(i => i.getAttribute('src')))) expect(src).toMatch(/^\/api\/family\/albumes\/covers\//);
    // only who added it (or an admin) gets "Editar"
    await expect(page.locator('.al-card', { hasText: 'Navidad 2022' }).getByRole('link', { name: 'Editar' })).toBeVisible();
    await expect(page.locator('.al-card', { hasText: 'Verano en el lago' }).getByRole('link', { name: 'Editar' })).toHaveCount(0);
    await expect(page.locator('.al-card', { hasText: 'Navidad 2022' }).locator('.al-who')).toHaveText('Ana, Rosa, Tomi, Luis');
    await page.evaluate(() => document.fonts.ready);
    await shot(page, 'albumes-grid.png');

    await page.getByLabel('Buscar').fill('cajon');
    await expect(page.locator('.al-card h3')).toHaveText(['Paseo al Cajón del Maipo']);
    await page.getByLabel('Buscar').fill('tomi');
    await expect(page.locator('.al-card h3')).toHaveText(['Navidad 2022']);
    await page.getByLabel('Buscar').fill('vina');
    await expect(page.locator('.al-card h3')).toHaveText(['Los 80 de la abuela']);
    await page.getByLabel('Buscar').fill('');
    await page.getByLabel('Año').selectOption('2022');
    await expect(page.locator('.al-card h3')).toHaveText(['Navidad 2022', 'Vacaciones en el lago 2022']);
    await expect(page.locator('#al-count')).toHaveText('2 de 6 álbumes');
    await page.getByRole('button', { name: /^verano/ }).click();
    await expect(page.locator('.al-card h3')).toHaveText(['Vacaciones en el lago 2022']);
    await page.getByLabel('Año').selectOption('');
    await expect(page.locator('.al-card h3')).toHaveText(['Vacaciones en el lago 2022', 'Verano en el lago']);
    await page.getByRole('button', { name: /^verano/ }).click();
    await page.getByRole('button', { name: /^paseo/ }).click();
    await expect(page.locator('.al-card h3')).toHaveText(['Paseo al Cajón del Maipo', 'Verano en el lago']);
    await page.getByLabel('Buscar').fill('nada parecido');
    await expect(page.locator('.fam-empty')).toContainText('Ningún álbum');
    // English with one tap
    await page.getByRole('button', { name: 'EN' }).click();
    await page.getByLabel('Search').fill('');
    await expect(page.locator('.al-card', { hasText: 'Paseo al Cajón' }).locator('.al-when')).toHaveText('Jan 15, 2023 · Cajón del Maipo');
  });

  test('a card opens its album in Google Photos, in a new tab, telling Google nothing about the site', async ({ page }) => {
    S = await site();
    await page.setViewportSize({ width: 1200, height: 900 });
    await S.open(page, LUIS);
    const card = page.locator('.al-card', { hasText: 'Verano en el lago' });
    const link = card.getByRole('link', { name: 'Abrir en Google Fotos', exact: true });
    await expect(link).toHaveAttribute('href', 'https://photos.app.goo.gl/FakeVerano21');
    await expect(link).toHaveAttribute('target', '_blank');
    await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    const [tab] = await Promise.all([page.context().waitForEvent('page'), link.click()]);
    await tab.waitForLoadState();
    expect(tab.url()).toBe('https://photos.app.goo.gl/FakeVerano21');
    expect(await tab.evaluate(() => document.referrer)).toBe('');
    await tab.close();
    // the cover is a link to the album too
    const [tab2] = await Promise.all([page.context().waitForEvent('page'), card.locator('a.al-cover').click()]);
    await tab2.waitForLoadState();
    expect(tab2.url()).toBe('https://photos.app.goo.gl/FakeVerano21');
    await tab2.close();
    // the list page itself never loaded anything from Google
    await expect(page).toHaveURL(/albumes\.html/);
  });

  test("an album opened is noted for the organizer's Actividad (once, by its id): nothing else about it", async ({ page }) => {
    S = await site();
    await page.setViewportSize({ width: 1200, height: 900 });
    const seen = /** @type {any[]} */ ([]);
    page.on('request', r => { if (r.url().endsWith('/api/family/seen')) seen.push(r.postDataJSON()); });
    await S.open(page, LUIS);
    const card = page.locator('.al-card', { hasText: 'Verano en el lago' });
    for (const sel of ['a.al-cover', 'a.al-open']) {
      const [tab] = await Promise.all([page.context().waitForEvent('page'), card.locator(sel).first().click()]);
      await tab.close();
    }
    await expect.poll(() => seen.filter(b => b.k === 'album').length).toBe(1);   // the same album twice in a minute: once
    expect(seen.find(b => b.k === 'album')).toEqual({ a: 'albumes', k: 'album', i: S.AL.verano });
    // the admin (no FAMILY_STATS_VIEWERS here) sees it with its title
    await expect.poll(async () => {
      const d = (await S.call('GET', '/api/family/activity?range=7', ADMIN)).body;
      return d.items.album && d.items.album[0];
    }).toMatchObject({ id: S.AL.verano, opens: 1, people: 1, title: expect.stringContaining('Verano') });
    // and the page load itself
    const d = (await S.call('GET', '/api/family/activity?range=7', ADMIN)).body;
    expect(d.apps.map(a => a.app)).toEqual(['albumes']);
    // a member may not look
    await expect(S.call('GET', '/api/family/activity', LUIS)).rejects.toThrow(/: 404 /);
  });

  test('no cover from Google: a drawn placeholder; who added it uploads a picture instead', async ({ page }) => {
    S = await site();
    await page.setViewportSize({ width: 1200, height: 900 });
    await S.open(page, ANA);
    const card = page.locator('.al-card', { hasText: 'Vacaciones en el lago 2022' });
    await expect(card.locator('.al-cover svg.al-ph')).toBeVisible();
    await expect(card.locator('.al-warn')).toContainText('¿álbum privado?');
    await card.getByRole('link', { name: 'Editar' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Editar: Vacaciones en el lago 2022');
    await expect(page.locator('.al-coverbox svg.al-ph')).toBeVisible();
    // not a picture: refused
    await page.locator('#al-upfile').setInputFiles({ name: 'notas.txt', mimeType: 'text/plain', buffer: Buffer.from('hola') });
    await expect(page.locator('.al-msg.err')).toContainText('JPEG, PNG o WebP');
    await page.locator('#al-upfile').setInputFiles({ name: 'lago.png', mimeType: 'image/png', buffer: PICS[0] });
    await expect(page.locator('.al-msg.ok')).toHaveText('Portada guardada.');
    await expect(page.locator('.al-coverbox img')).toBeVisible();
    await expect(page.locator('.al-coverbox')).toContainText('Una imagen subida a mano.');
    // made smaller and sent as JPEG by the page
    const src = await page.locator('.al-coverbox img').getAttribute('src');
    const type = await page.evaluate(async (u) => (await fetch(/** @type {string} */ (u))).headers.get('content-type'), src);
    expect(type).toBe('image/jpeg');
    await page.getByRole('link', { name: 'Álbumes' }).click();
    await expect(card.locator('.al-cover img')).toHaveAttribute('src', /** @type {string} */ (src));
    await expect(card.locator('.al-warn')).toHaveCount(0);
    // someone else's album: no edit page for them
    await page.goto('/albumes.html#/a/' + S.AL.verano + '/editar');
    await expect(page.locator('.fam-empty')).toContainText('no puedes editarlo');
  });

  test('edit, then delete; an admin brings it back', async ({ page }) => {
    S = await site();
    await page.setViewportSize({ width: 1200, height: 900 });
    await S.open(page, ANA);
    await page.locator('.al-card', { hasText: 'Los 80 de la abuela' }).getByRole('link', { name: 'Editar' }).click();
    await page.getByLabel('Título').fill('Los 80 años de la abuela');
    await page.getByLabel('Mes (si lo sabes)').selectOption('');
    await expect(page.getByLabel('Día')).toBeDisabled();
    await page.getByRole('button', { name: 'Guardar cambios' }).click();
    await expect(page.locator('.al-msg.ok')).toHaveText('Cambios guardados.');
    await expect(page.locator('.al-card', { hasText: 'Los 80 años de la abuela' }).locator('.al-when')).toHaveText('2019 · Viña del Mar');
    await page.locator('.al-card', { hasText: 'Los 80 años de la abuela' }).getByRole('link', { name: 'Editar' }).click();
    await page.getByRole('button', { name: 'Borrar el álbum' }).click();
    await page.getByRole('button', { name: 'Sí, borrar' }).click();
    await expect(page.locator('.al-msg.ok')).toContainText('borrado');
    await expect(page.locator('.al-card', { hasText: 'Los 80 años' })).toHaveCount(0);
    await expect(page.locator('.al-admin')).toHaveCount(0);   // not an admin
    const admin = await page.context().newPage();
    await S.open(admin, ADMIN);
    await admin.locator('.al-admin summary').click();
    await admin.locator('.al-hist li', { hasText: 'Los 80 años de la abuela' }).getByRole('button', { name: 'Restaurar' }).click();
    await expect(admin.locator('.al-card h3', { hasText: 'Los 80 años de la abuela' })).toBeVisible();
    await admin.close();
  });

  test('on a phone: one column, nothing wider than the screen', async ({ page }) => {
    S = await site();
    await page.setViewportSize({ width: 390, height: 844 });
    await S.open(page, ANA);
    await expect(page.locator('.al-card')).toHaveCount(6);
    const boxes = await page.locator('.al-card').evaluateAll(l => l.slice(0, 3).map(e => e.getBoundingClientRect()).map(r => ({ x: r.x, w: r.width })));
    for (const b of boxes) { expect(b.x).toBeGreaterThanOrEqual(10); expect(b.w).toBeGreaterThan(330); }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    for (const sel of ['.al-open', '.al-chip', '#al-year', '.fam-lang button']) {
      const h = await page.locator(sel).first().evaluate(e => e.getBoundingClientRect().height);
      expect(h, sel).toBeGreaterThanOrEqual(44);
    }
    await page.evaluate(() => document.fonts.ready);
    await page.locator('.al-bar').evaluate(e => e.scrollIntoView({ block: 'start' }));
    await shot(page, 'albumes-phone.png', false);
    await page.getByRole('link', { name: 'Agregar' }).click();
    await page.getByLabel('Enlace del álbum en Google Fotos').fill(share('Otro99'));
    await page.getByRole('button', { name: 'Buscar el álbum' }).click();
    await expect(page.getByLabel('Título')).toBeVisible();
    await expect(page.locator('.al-prev .al-warn')).toContainText('puede ser privado');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  });

  test('the hub: "Recuerdos", an album from around this date in a past year, opening in Google Photos', async ({ page }) => {
    S = await site();
    await page.setViewportSize({ width: 390, height: 844 });
    await S.open(page, LUIS, '/familia.html');
    const card = page.locator('a.fam-recu');
    await expect(card).toBeVisible();
    // today is 5 Dec 2026: the birthday album of 3 Dec 2019
    await expect(card.locator('.fam-tmeta')).toHaveText('Recuerdos · Hace 7 años');
    await expect(card.locator('h2')).toHaveText('Los 80 de la abuela');
    await expect(card.locator('.fam-rmeta')).toHaveText('3 dic 2019 · Viña del Mar');
    await expect(card.locator('img')).toHaveAttribute('src', /^\/api\/family\/albumes\/covers\//);
    await expect(card).toHaveAttribute('href', share('Cumple19'));
    await expect(card).toHaveAttribute('target', '_blank');
    // the app itself is under "Ver" (Recuerdos is off here)
    await page.locator('#fam-door-ver').click();
    await expect(page.locator('#fam-g-ver a.fam-row-go', { hasText: 'Álbumes de fotos' })).toHaveAttribute('href', 'albumes.html');
  });
});
