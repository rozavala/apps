// @ts-check
// The family's photo albums inside Recuerdos (recuerdos.html on
// zavalaguzman.com): "Agregar un álbum", an album's sheet, its editor
// (who added it, or an admin), delete and bring back, the cover, the old
// albumes.html addresses, the hub and Actividad. The pages are the real
// files with the tags the family server writes into them (vps/family-site.js
// injectPage); /api/... and albumes.html go to a stand-in for the site: the
// real handler on 127.0.0.1 over a temporary folder, Cloudflare Access
// played by tests/helpers/fake-access.js, the cover fetcher replaced by a
// fake that draws its own pictures. Nothing reaches Google: the browser
// cannot resolve any outside host, and Google's hosts are answered by a
// stub page here. Every person, album, link and title is invented.
//
// RECUERDOS_ALBUMS_SHOTS=<folder> also saves screenshots of an album's
// sheet, the add sheet and a phone there (for a PR); without it nothing is
// written.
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
const PAGE = fs.readFileSync(path.join(REPO, 'recuerdos.html'), 'utf8');
const OLD = fs.readFileSync(path.join(REPO, 'albumes.html'), 'utf8');
const HUB = fs.readFileSync(path.join(REPO, 'familia.html'), 'utf8');
const ADMIN = 'organiza@example.com';
const ANA = 'ana.prueba@example.com';
const LUIS = 'luis.ejemplo@example.com';
const SHOTS = process.env.RECUERDOS_ALBUMS_SHOTS || '';
const NOW = new Date('2026-12-05T18:00:00Z');
const key = FA.makeKey('rec-alb-e2e');
const KEY = 'FakeKey-0123456789_abcdef';
const share = (id) => 'https://photos.google.com/share/AF1QipFake' + id + '_0123456789abcdef?key=' + KEY;

const TREE = {
  v: 1, imp: null, cfg: { map: {} },
  P: { I1: { g: 'Ana', s: 'Prueba', e: [] }, I2: { g: 'Luis', s: 'Ejemplo', e: [] }, I3: { g: 'Rosa', s: 'Prueba', e: [] }, I4: { g: 'Tomás', s: 'Ejemplo', e: [] } },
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

async function shot(page, name, full = false) {
  if (!SHOTS) return;
  await page.evaluate(async () => {
    const imgs = [...document.querySelectorAll('img')];
    imgs.forEach(i => { i.loading = 'eager'; });
    await Promise.all(imgs.map(i => i.complete ? null : new Promise(r => { i.onload = i.onerror = r; })));
    await document.fonts.ready;
  });
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: path.join(SHOTS, name), fullPage: full });
}

// The fake cover fetcher: what "Google" says for each link (anything else: a private album)
const PAGES = {
  [share('Navidad22')]: { title: 'Navidad 2022', image: pic(2) },
  'https://photos.app.goo.gl/FakeVerano21': { title: 'Verano en el lago', image: pic(0), finalUrl: share('Verano21') },
  [share('Cumple19')]: { title: 'Los 80 de la abuela', image: pic(1) },
  [share('NuevoAlbum')]: { title: 'Año Nuevo en la playa', image: pic(3) }
};
async function fakeFetch(url) {
  const r = PAGES[url];
  return r ? Object.assign({ title: null, image: null, finalUrl: url, reason: null }, r) : { title: null, image: null, finalUrl: null, reason: 'private' };
}

async function site(o = {}) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'recuerdos-albums-e2e-'));
  const dir = path.join(dataDir, '_household');
  fs.mkdirSync(dir, { recursive: true });
  const d = zlib.gzipSync(Buffer.from(JSON.stringify(TREE))).toString('base64');
  fs.writeFileSync(path.join(dir, 'family_tree_1.json'), JSON.stringify({ i: 1, ts: 7, d }));
  fs.writeFileSync(path.join(dir, 'family_tree.json'), JSON.stringify({ v: 2, ts: 7, parts: 1, enc: 'gzip64', len: d.length, people: 4 }));
  if (o.tape !== false) {
    // one moment of a home-video tape (no clip yet), so the timeline has more than albums
    fs.mkdirSync(path.join(dataDir, '_recuerdos', 'videos'), { recursive: true });
    fs.writeFileSync(path.join(dataDir, '_recuerdos', 'videos', 'cinta-01.json'), JSON.stringify({ v: 1, title: 'Cinta 1', segments: [
      { id: 'cinta-01-01', start: 0, end: 120, date: { y: 1994, m: 1, label: 'Enero de 1994' }, place: 'Ñipas', summary: 'Asado en el campo.', people: ['Abuela'], tags: ['verano'], clip: 'cinta-01-01.mp4' }
    ] }));
  }
  const verifier = access.createVerifier({ team: FA.TEAM, aud: FA.AUD, certsUrl: jwks.url });
  const server = http.createServer(FS.createHandler({ openDoor: true, dataDir, rootDir: REPO, verifier, admins: [ADMIN], log: () => {}, now: () => NOW, albumsFetch: fakeFetch, albumsGap: 0, activity: { flushMs: -1 } }));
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
  // Recuerdos alone: the albums come with it (no "albumes" switch at all)
  await call('PUT', '/api/family/config', ADMIN, { apps: o.apps || { recuerdos: true } });
  const ids = {};
  ids.ana = (await call('POST', '/api/family/members', ADMIN, { treeId: 'I1', email: ANA })).body.id;
  ids.luis = (await call('POST', '/api/family/members', ADMIN, { treeId: 'I2', email: LUIS })).body.id;
  ids.rosa = (await call('POST', '/api/family/members', ADMIN, { treeId: 'I3' })).body.id;
  ids.tomas = (await call('POST', '/api/family/members', ADMIN, { treeId: 'I4', nick: 'Tomi' })).body.id;
  for (const e of [ANA, LUIS]) await call('GET', '/api/me', e);
  const AL = {};
  // albums added the way the page does it: the link looked up, then saved with its token
  async function add(as, url, x) {
    const p = (await call('POST', '/api/family/albumes/preview', as, { url })).body;
    return (await call('POST', '/api/family/albumes/albums', as, Object.assign({ url, title: p.title || 'Sin título', token: p.token }, x))).body.album.id;
  }
  if (o.albums !== false) {
    AL.navidad = await add(ANA, share('Navidad22'), { date: '2022-12-24', place: 'Casa de los abuelos', tags: ['navidad'], members: [ids.ana, ids.rosa, ids.tomas], notes: 'Las fotos de todos los primos.' });
    AL.verano = await add(LUIS, 'https://photos.app.goo.gl/FakeVerano21', { date: '2021-02', place: 'Lago Azul', tags: ['verano', 'paseo'], members: [ids.luis, ids.rosa] });
    AL.cumple = await add(ANA, share('Cumple19'), { date: '2019-12-03', place: 'Viña del Mar', tags: ['cumpleaños'] });
    AL.lago = await add(ANA, share('Lago22'), { title: 'Vacaciones en el lago 2022', date: '2022-02-10', place: 'Lago Azul', tags: ['verano'] });
  }
  return {
    dataDir, ids, AL, call, base,
    close: async () => { await new Promise(r => server.close(r)); fs.rmSync(dataDir, { recursive: true, force: true }); },
    // a browser page signed in as `as`: the pages get the injected tags, /api/... goes to the stand-in
    async open(page, as, url = '/recuerdos.html') {
      await page.route(/tail57521e\.ts\.net/, r => r.abort());
      // Google's hosts: a stub page here, never the real thing (a new tab opened by a link lands on it)
      await page.context().route(/^https:\/\/(photos\.google\.com|photos\.app\.goo\.gl|[a-z0-9.-]*googleusercontent\.com)\//, r => r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>stub</title><p>Google Photos (stub)</p>' }));
      await page.clock.setFixedTime(NOW);
      const me = (await call('GET', '/api/me', as)).body;
      const tags = { id: me.id, name: me.name, named: me.named, lang: me.lang, isAdmin: me.isAdmin, treeId: me.treeId };
      const html = (body) => ({ status: 200, contentType: 'text/html; charset=utf-8', body: FS.injectPage(body, tags) });
      await page.route('**/recuerdos.html*', r => r.fulfill(html(PAGE)));
      await page.route('**/familia.html', r => r.fulfill(html(HUB)));
      // the old page: whatever the site answers. Its redirect to Recuerdos is replayed by a tiny
      // page doing what a browser does with a 302 whose Location has no # (it keeps the address's
      // own #): Playwright does not route the request that follows a fulfilled 302
      await page.route('**/albumes.html*', async (r) => {
        const u = new URL(r.request().url());
        const res = await fetch(base + u.pathname + u.search, { headers: { 'cf-access-jwt-assertion': FA.sign(key, { email: as }) }, redirect: 'manual' });
        if (res.status === 302) {
          const to = /** @type {string} */ (res.headers.get('location'));
          expect(to).toBe('/recuerdos.html?tipo=albumes');
          return r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><script>location.replace(' + JSON.stringify(to) + ' + location.hash)</script>' });
        }
        return r.fulfill(res.status === 200 ? html(OLD) : { status: res.status, body: '' });
      });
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

test.describe('Albums in Recuerdos', () => {
  /** @type {any} */ let S;
  test.afterEach(async () => { if (S) await S.close(); S = null; });

  test('"Agregar un álbum": paste the link, its title and cover come, then the album\'s sheet', async ({ page }) => {
    S = await site({ albums: false, tape: false });
    await page.setViewportSize({ width: 1100, height: 900 });
    await S.open(page, LUIS);
    await expect(page.getByRole('heading', { name: 'Todavía no hay recuerdos' })).toBeVisible();
    await page.getByRole('link', { name: 'Agregar un álbum' }).click();
    const sheet = page.locator('dialog.rc-sheet');
    await expect(sheet).toBeVisible();
    await expect(page).toHaveURL(/\/recuerdos\.html#nuevo-album$/);
    await expect(sheet.getByRole('heading', { name: 'Agregar un álbum' })).toBeVisible();
    await expect(sheet.getByLabel('Enlace del álbum en Google Fotos')).toBeFocused();
    // not Google Photos: said at once, nothing saved
    await sheet.getByLabel('Enlace del álbum en Google Fotos').fill('https://example.com/fotos');
    await sheet.getByRole('button', { name: 'Buscar el álbum' }).click();
    await expect(sheet.locator('.al-msg.err')).toContainText('Solo enlaces de Google Fotos');
    // a link from an email, with the recipient's tracking parameters
    await sheet.getByLabel('Enlace del álbum en Google Fotos').fill('Miren: ' + share('NuevoAlbum') + '&obfsgid=118000000000000000001&email=luis.ejemplo%40example.com');
    await sheet.getByLabel('Enlace del álbum en Google Fotos').press('Enter');
    await expect(sheet.getByLabel('Título')).toHaveValue('Año Nuevo en la playa');
    await expect(sheet.getByLabel('Enlace del álbum en Google Fotos')).toHaveValue(share('NuevoAlbum'));
    await expect(sheet.locator('.al-prev img')).toBeVisible();
    await expect(sheet.getByLabel('Año', { exact: true })).toBeFocused();
    await sheet.getByLabel('Año', { exact: true }).fill('2024');
    await sheet.getByLabel('Mes (si lo sabes)').selectOption({ label: 'enero' });
    await sheet.getByLabel('Día').selectOption('1');
    await sheet.getByLabel('Lugar').fill('La casa de la playa');
    await sheet.getByRole('button', { name: 'año nuevo' }).click();
    await sheet.getByRole('button', { name: 'verano' }).click();
    await sheet.getByLabel('Quiénes estaban (opcional)').fill('Tomi');
    await sheet.getByLabel('Quiénes estaban (opcional)').press('Enter');
    await sheet.getByLabel('Quiénes estaban (opcional)').fill('Rosa Prueba');
    await sheet.getByRole('button', { name: 'Agregar', exact: true }).nth(1).click();
    await expect(sheet.locator('.al-mchip')).toHaveText(['Tomás Ejemplo «Tomi»×', 'Rosa Prueba×']);
    await sheet.getByLabel('Nota (opcional)').fill('Fotos de la tía Rosa.');
    await shot(page, 'recuerdos-album-add.png');
    await sheet.getByRole('button', { name: 'Guardar el álbum' }).click();
    // the new album's sheet, in place of the add sheet
    await expect(sheet.locator('.rc-amsg')).toHaveText('¡Listo! El álbum está en Recuerdos.');
    await expect(sheet.locator('h2')).toHaveText('Año Nuevo en la playa');
    await expect(sheet.locator('.rc-when')).toHaveText('1 de enero de 2024 · La casa de la playa');
    await expect(sheet.locator('.rc-chip')).toHaveText(['Tomi', 'Rosa Prueba']);
    await expect(sheet.locator('.rc-tag')).toHaveText(['año nuevo', 'verano']);
    await expect(sheet.locator('.rc-stext').first()).toHaveText('Fotos de la tía Rosa.');
    await expect(sheet.locator('.rc-spic img')).toHaveAttribute('src', /^\/api\/family\/albumes\/covers\/[a-f0-9]{32}$/);
    await expect(sheet.locator('.rc-aby')).toHaveText('Lo agregaste tú');
    await expect(sheet.getByRole('link', { name: 'Abrir el álbum en Google Fotos' })).toHaveAttribute('href', share('NuevoAlbum'));
    const id = /** @type {string} */ (await page.evaluate(() => location.hash.slice(1)));
    expect(id).toMatch(/^a-a[0-9a-f]{10}$/);
    // closing it shows the timeline with the album on it
    await sheet.getByRole('button', { name: 'Cerrar' }).click();
    await expect(sheet).toBeHidden();
    await expect(page).toHaveURL(/\/recuerdos\.html$/);
    const card = page.locator('.rc-card', { hasText: 'Año Nuevo en la playa' });
    await expect(card.locator('.rc-badge')).toHaveText('Álbum');
    await expect(card.locator('.rc-pic img')).toHaveAttribute('src', /^\/api\/family\/albumes\/covers\//);
    // nothing of the email's tracking anywhere on the page
    expect(await page.content()).not.toMatch(/obfsgid|luis\.ejemplo%40/);
    // Back from a fresh add: the sheet closes, the address keeps no #
    await page.getByRole('link', { name: 'Agregar un álbum' }).click();
    await expect(sheet).toBeVisible();
    await page.goBack();
    await expect(sheet).toBeHidden();
    await expect(page).toHaveURL(/\/recuerdos\.html$/);
  });

  test('an album\'s sheet: cover, date, place, people (to their pages), tags, note, Google Photos; who may edit', async ({ page }) => {
    S = await site();
    await page.setViewportSize({ width: 1100, height: 900 });
    await S.open(page, LUIS);
    // every album is a memory, with the kind filter "Álbumes"
    await expect(page.locator('.rc-card')).toHaveCount(5);
    await expect(page.locator('.rc-kind')).toHaveText(['Todo 5', 'Videos 1', 'Álbumes 4']);
    // the search, a place and a tag find albums like any memory
    await page.getByLabel('Buscar').fill('vina del mar');
    await expect(page.locator('.rc-card .rc-title')).toHaveText(['Los 80 de la abuela']);
    await page.getByLabel('Buscar').fill('tomi');
    await expect(page.locator('.rc-card .rc-title')).toHaveText(['Navidad 2022']);
    await page.getByLabel('Buscar').fill('');
    await page.locator('#rc-place').selectOption('Lago Azul');
    await expect(page.locator('.rc-card .rc-title')).toHaveText(['Vacaciones en el lago 2022', 'Verano en el lago']);
    await page.locator('#rc-tag').selectOption('verano');
    await page.getByRole('button', { name: 'Quitar filtros' }).first().click();
    await page.locator('#rc-tag').selectOption('verano');
    await expect(page.locator('.rc-card .rc-title')).toHaveText(['Vacaciones en el lago 2022', 'Verano en el lago', 'Asado en el campo']);
    await page.getByRole('button', { name: /^Álbumes/ }).click();
    await expect(page.locator('.rc-card .rc-title')).toHaveText(['Vacaciones en el lago 2022', 'Verano en el lago']);
    await page.getByRole('button', { name: 'Quitar filtros' }).first().click();
    await page.locator('.rc-card', { hasText: 'Navidad 2022' }).locator('.rc-open').click();
    const sheet = page.locator('dialog.rc-sheet');
    await expect(sheet.locator('h2')).toHaveText('Navidad 2022');
    await expect(sheet.locator('.rc-when')).toHaveText('24 de diciembre de 2022 · Casa de los abuelos');
    await expect(sheet.locator('.rc-spic img')).toHaveAttribute('src', /^\/api\/family\/albumes\/covers\/[a-f0-9]{32}$/);
    await expect(sheet.locator('.rc-chip')).toHaveText(['Ana Prueba', 'Rosa Prueba', 'Tomi']);
    await expect(sheet.locator('.rc-tag')).toHaveText(['navidad']);
    await expect(sheet.locator('.rc-stext').first()).toHaveText('Las fotos de todos los primos.');
    await expect(sheet.locator('.rc-aby')).toHaveText('Lo agregó Ana');
    const gp = sheet.getByRole('link', { name: 'Abrir el álbum en Google Fotos' });
    await expect(gp).toHaveAttribute('href', share('Navidad22'));
    await expect(gp).toHaveAttribute('target', '_blank');
    await expect(gp).toHaveAttribute('rel', 'noopener noreferrer');
    await expect(sheet.getByRole('heading', { name: '¿Nos ayudas?' })).toBeVisible();
    await expect(sheet.getByRole('button', { name: '¿Quién más estaba?' })).toBeVisible();
    // someone else's album: no "Editar el álbum"
    await expect(sheet.getByRole('button', { name: 'Editar el álbum' })).toHaveCount(0);
    await shot(page, 'recuerdos-album-sheet.png');
    // a person on it leads to their page
    await sheet.getByRole('link', { name: 'Rosa Prueba' }).click();
    await expect(sheet).toBeHidden();
    await expect(page.locator('#rc-pname')).toHaveText('Rosa Prueba');
    await expect(page.locator('.rc-card .rc-title')).toHaveText(['Navidad 2022', 'Verano en el lago']);
    // their own album: "Editar el álbum"
    await page.locator('.rc-card', { hasText: 'Verano en el lago' }).locator('.rc-open').click();
    await expect(sheet.locator('.rc-aby')).toHaveText('Lo agregaste tú');
    await expect(sheet.getByRole('button', { name: 'Editar el álbum' })).toBeVisible();
    // the server says the same: Ana's album is not Luis's to change or delete
    const put = await fetch(S.base + '/api/family/albumes/albums/' + S.AL.navidad, { method: 'DELETE', headers: { 'cf-access-jwt-assertion': FA.sign(key, { email: LUIS }) } });
    expect(put.status).toBe(403);
    // an admin may edit any album
    const admin = await page.context().newPage();
    await admin.setViewportSize({ width: 1100, height: 900 });
    await S.open(admin, ADMIN, '/recuerdos.html#a-' + S.AL.navidad);
    await expect(admin.locator('dialog.rc-sheet').getByRole('button', { name: 'Editar el álbum' })).toBeVisible();
    await admin.close();
  });

  test('edit an album, then delete it; an admin brings it back', async ({ page }) => {
    S = await site();
    await page.setViewportSize({ width: 1100, height: 900 });
    await S.open(page, ANA, '/recuerdos.html#a-' + S.AL.cumple);
    const sheet = page.locator('dialog.rc-sheet');
    await sheet.getByRole('button', { name: 'Editar el álbum' }).click();
    await expect(sheet.getByRole('heading', { name: 'Editar: Los 80 de la abuela' })).toBeFocused();
    await expect(sheet.getByLabel('Título')).toHaveValue('Los 80 de la abuela');
    // cancel goes back to the sheet
    await sheet.getByRole('button', { name: 'Cancelar' }).click();
    await expect(sheet.locator('h2')).toHaveText('Los 80 de la abuela');
    await sheet.getByRole('button', { name: 'Editar el álbum' }).click();
    await sheet.getByLabel('Título').fill('Los 80 años de la abuela');
    await sheet.getByLabel('Mes (si lo sabes)').selectOption('');
    await expect(sheet.getByLabel('Día')).toBeDisabled();
    await sheet.getByLabel('Quiénes estaban (opcional)').fill('Luis');
    await sheet.getByLabel('Quiénes estaban (opcional)').press('Enter');
    await sheet.getByRole('button', { name: 'Guardar cambios' }).click();
    await expect(sheet.locator('.rc-amsg')).toHaveText('Cambios guardados.');
    await expect(sheet.locator('h2')).toHaveText('Los 80 años de la abuela');
    await expect(sheet.locator('.rc-when')).toHaveText('2019 · Viña del Mar');
    await expect(sheet.locator('.rc-chip')).toHaveText(['Luis Ejemplo']);
    // the timeline behind it changed too
    await expect(page.locator('.rc-card', { hasText: 'Los 80 años de la abuela' }).locator('.rc-when')).toHaveText('2019 · Viña del Mar');
    // delete: asked first
    await sheet.getByRole('button', { name: 'Editar el álbum' }).click();
    await sheet.getByRole('button', { name: 'Borrar el álbum' }).click();
    await sheet.getByRole('button', { name: 'No', exact: true }).click();
    await sheet.getByRole('button', { name: 'Borrar el álbum' }).click();
    await sheet.getByRole('button', { name: 'Sí, borrar' }).click();
    await expect(sheet).toBeHidden();
    await expect(page.locator('.rc-pmsg')).toHaveText('Álbum borrado.');
    await expect(page.locator('.rc-card', { hasText: 'Los 80 años' })).toHaveCount(0);
    await expect(page.locator('.rc-aladmin')).toHaveCount(0);   // not an admin
    // an admin: "Administrar los álbumes", the deleted one back
    const admin = await page.context().newPage();
    await admin.setViewportSize({ width: 1100, height: 900 });
    await S.open(admin, ADMIN);
    await admin.locator('.rc-aladmin summary').click();
    await admin.locator('.al-hist li', { hasText: 'Los 80 años de la abuela' }).getByRole('button', { name: 'Restaurar' }).click();
    await expect(admin.locator('.rc-pmsg')).toHaveText('Restaurado.');
    await expect(admin.locator('.rc-card', { hasText: 'Los 80 años de la abuela' })).toBeVisible();
    // and the album's earlier versions, in its editor
    await admin.locator('.rc-card', { hasText: 'Los 80 años de la abuela' }).locator('.rc-open').click();
    const as = admin.locator('dialog.rc-sheet');
    await as.getByRole('button', { name: 'Editar el álbum' }).click();
    await as.locator('summary', { hasText: 'Versiones anteriores' }).click();
    await expect(as.locator('.al-hist li', { hasText: 'Los 80 de la abuela' }).first()).toBeVisible();
    await admin.close();
  });

  test('no cover from Google: a drawn picture and a hint; who added it uploads one', async ({ page }) => {
    S = await site();
    await page.setViewportSize({ width: 1100, height: 900 });
    await S.open(page, ANA);
    const card = page.locator('.rc-card', { hasText: 'Vacaciones en el lago 2022' });
    await expect(card.locator('.rc-pic svg.al-ph')).toBeVisible();
    await card.locator('.rc-open').click();
    const sheet = page.locator('dialog.rc-sheet');
    await expect(sheet.locator('.al-warn')).toContainText('¿álbum privado?');
    await sheet.getByRole('button', { name: 'Editar el álbum' }).click();
    await expect(sheet.locator('.al-coverbox svg.al-ph')).toBeVisible();
    // not a picture: refused
    await sheet.locator('#al-upfile').setInputFiles({ name: 'notas.txt', mimeType: 'text/plain', buffer: Buffer.from('hola') });
    await expect(sheet.locator('.al-msg.err')).toContainText('JPEG, PNG o WebP');
    await sheet.locator('#al-upfile').setInputFiles({ name: 'lago.png', mimeType: 'image/png', buffer: PICS[0] });
    await expect(sheet.locator('.al-msg.ok')).toHaveText('Portada guardada.');
    await expect(sheet.locator('.al-coverbox img')).toBeVisible();
    await expect(sheet.locator('.al-coverbox')).toContainText('Una imagen subida a mano.');
    const src = /** @type {string} */ (await sheet.locator('.al-coverbox img').getAttribute('src'));
    expect(await page.evaluate(async (u) => (await fetch(u)).headers.get('content-type'), src)).toBe('image/jpeg');
    // the sheet and the card show it at once
    await sheet.getByRole('button', { name: 'Cancelar' }).click();
    await expect(sheet.locator('.rc-spic img')).toHaveAttribute('src', src);
    await expect(sheet.locator('.al-warn')).toHaveCount(0);
    await expect(card.locator('.rc-pic img')).toHaveAttribute('src', src);
  });

  test('the old albumes.html addresses land on the matching place in Recuerdos', async ({ page }) => {
    S = await site();
    await page.setViewportSize({ width: 1100, height: 900 });
    await S.open(page, ANA, '/albumes.html');
    await expect(page).toHaveURL(/\/recuerdos\.html\?tipo=albumes$/);
    await expect(page.getByRole('button', { name: /^Álbumes/ })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.rc-card')).toHaveCount(4);
    await expect(page.locator('.rc-card .rc-badge')).toHaveText(['Álbum', 'Álbum', 'Álbum', 'Álbum']);
    const sheet = page.locator('dialog.rc-sheet');
    // #/nuevo: the add sheet
    await page.goto('/albumes.html#/nuevo');
    await expect(sheet.getByRole('heading', { name: 'Agregar un álbum' })).toBeVisible();
    await expect(page).toHaveURL(/\/recuerdos\.html\?tipo=albumes#nuevo-album$/);
    // #/a/<id>/editar: that album's editor, for who may edit it
    await page.goto('/albumes.html#/a/' + S.AL.navidad + '/editar');
    await expect(sheet.getByRole('heading', { name: 'Editar: Navidad 2022' })).toBeVisible();
    await expect(page).toHaveURL(new RegExp('/recuerdos\\.html\\?tipo=albumes#a-' + S.AL.navidad + '$'));
    // ...and its sheet for anyone else
    await page.goto('/albumes.html#/a/' + S.AL.verano + '/editar');
    await expect(sheet.locator('h2')).toHaveText('Verano en el lago');
    await expect(sheet.getByRole('button', { name: 'Editar el álbum' })).toHaveCount(0);
    await page.goto('/albumes.html#/a/no-existe/editar');
    await expect(page.locator('.rc-gone')).toHaveText('Ese recuerdo ya no está.');
    // Recuerdos off and the old switch on: the old page, as it was
    await S.call('PUT', '/api/family/config', ADMIN, { apps: { recuerdos: false, albumes: true } });
    await page.goto('/albumes.html');
    await expect(page).toHaveURL(/\/albumes\.html$/);
    await expect(page.locator('.al-card')).toHaveCount(4);
    await page.locator('.al-card', { hasText: 'Navidad 2022' }).getByRole('link', { name: 'Editar' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Editar: Navidad 2022');
    await page.getByRole('button', { name: 'Cancelar' }).click();
    await expect(page).toHaveURL(/\/albumes\.html#\/$/);
    // both off: not there
    await S.call('PUT', '/api/family/config', ADMIN, { apps: { recuerdos: false, albumes: false } });
    const r = await fetch(S.base + '/albumes.html', { headers: { 'cf-access-jwt-assertion': FA.sign(key, { email: ANA }) }, redirect: 'manual' });
    expect(r.status).toBe(404);
  });

  test('the hub: one memories app (no Álbumes card), "Un día como hoy" with the albums', async ({ page }) => {
    S = await site({ apps: { recuerdos: true, albumes: true } });
    await page.setViewportSize({ width: 390, height: 844 });
    await S.open(page, LUIS, '/familia.html');
    // under "Ver": Recuerdos, and its albums inside it (never the old albumes.html)
    await page.locator('#fam-door-ver').click();
    await expect(page.locator('#fam-g-ver a.fam-row-go', { hasText: 'Todos los recuerdos' })).toHaveAttribute('href', 'recuerdos.html');
    await expect(page.locator('#fam-g-ver a.fam-row-go', { hasText: 'Álbumes de fotos' })).toHaveAttribute('href', 'recuerdos.html?tipo=albumes');
    await expect(page.locator('a[href="albumes.html"]')).toHaveCount(0);
    const card = page.locator('a.fam-recu');
    await expect(card).toHaveCount(1);
    // 5 Dec 2026: nothing of this very day; the album of 3 December 2019, two days before, said as such
    await expect(card.locator('.fam-tmeta')).toHaveText('Por estas fechas, el 3 de diciembre de 2019');
    await expect(card.locator('h2')).toHaveText('Los 80 de la abuela');
    await expect(card.locator('.fam-rmeta')).toHaveText('Viña del Mar · hace 7 años');
    await expect(card).toHaveAttribute('href', 'recuerdos.html#a-' + S.AL.cumple);
    await expect(page.locator('.fam-dmore')).toHaveCount(0);
  });

  test("Actividad: an album opened counts for Recuerdos, and so do the old Álbumes days", async ({ page }) => {
    S = await site();
    // a day from before the move: the old app's events
    fs.mkdirSync(path.join(S.dataDir, '_activity'), { recursive: true });
    const t = Date.parse('2026-12-01T19:00:00Z');
    fs.writeFileSync(path.join(S.dataDir, '_activity', '2026-12-01.jsonl'), [
      { t, m: S.ids.ana, a: 'albumes', k: 'page', d: 'phone' },
      { t: t + 60000, m: S.ids.ana, a: 'albumes', k: 'album', i: S.AL.verano, d: 'phone' }
    ].map(e => JSON.stringify(e)).join('\n') + '\n');
    await page.setViewportSize({ width: 1100, height: 900 });
    const seen = /** @type {any[]} */ ([]);
    page.on('request', r => { if (r.url().endsWith('/api/family/seen')) seen.push(r.postDataJSON()); });
    await S.open(page, LUIS, '/recuerdos.html#a-' + S.AL.verano);
    const sheet = page.locator('dialog.rc-sheet');
    const [tab] = await Promise.all([page.context().waitForEvent('page'), sheet.getByRole('link', { name: 'Abrir el álbum en Google Fotos' }).click()]);
    await tab.close();
    await expect.poll(() => seen.filter(b => b.k === 'album').length).toBe(1);
    expect(seen.find(b => b.k === 'album')).toEqual({ a: 'recuerdos', k: 'album', i: S.AL.verano });
    await expect.poll(async () => (await S.call('GET', '/api/family/activity?range=30', ADMIN)).body.apps.map(a => a.app)).toEqual(['recuerdos']);
    const d = (await S.call('GET', '/api/family/activity?range=30', ADMIN)).body;
    expect(d.items.album).toEqual([{ app: 'recuerdos', kind: 'album', id: S.AL.verano, opens: 2, people: 2, title: 'Verano en el lago' }]);
  });

  test('on a phone: the add sheet and the editor fill the screen, nothing sideways, big targets', async ({ page }) => {
    S = await site();
    await page.setViewportSize({ width: 390, height: 844 });
    await S.open(page, ANA);
    await page.getByRole('link', { name: 'Agregar un álbum' }).click();
    const sheet = page.locator('dialog.rc-sheet');
    await sheet.getByLabel('Enlace del álbum en Google Fotos').fill(share('Otro99'));
    await sheet.getByRole('button', { name: 'Buscar el álbum' }).click();
    await expect(sheet.getByLabel('Título')).toBeVisible();
    await expect(sheet.locator('.al-prev .al-warn')).toContainText('puede ser privado');
    const box = await sheet.boundingBox();
    expect(box && Math.round(box.width)).toBe(390);
    expect(await sheet.evaluate(e => e.scrollWidth <= e.clientWidth + 1)).toBe(true);
    expect(await sheet.locator('.rc-sbox').evaluate(e => e.scrollWidth <= e.clientWidth + 1)).toBe(true);
    for (const sel of ['[data-al="preview"]', '.al-chip', '#al-f-year', '#al-f-month', '[data-al="madd"]', '[data-al="save"]', '.rc-x']) {
      const h = await sheet.locator(sel).first().evaluate(e => e.getBoundingClientRect().height);
      expect(h, sel).toBeGreaterThanOrEqual(44);
    }
    await sheet.getByLabel('Título').scrollIntoViewIfNeeded();
    await shot(page, 'recuerdos-album-phone.png');
    await sheet.getByRole('button', { name: 'Cerrar' }).click();
    await page.locator('.rc-card', { hasText: 'Navidad 2022' }).locator('.rc-open').click();
    await sheet.getByRole('button', { name: 'Editar el álbum' }).click();
    expect(await sheet.locator('.rc-sbox').evaluate(e => e.scrollWidth <= e.clientWidth + 1)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  });
});
