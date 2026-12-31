// @ts-check
// Recuerdos, one timeline of the family's memories (recuerdos.html on
// zavalaguzman.com), in a browser. The page is the real file with the tags
// the family server writes into it (vps/family-site.js injectPage), and its
// /api/... calls (the memories, the clips with their byte ranges, the
// posters) are answered by a stand-in for the site: the real handler on
// 127.0.0.1 over a temporary folder, with Cloudflare Access played by
// tests/helpers/fake-access.js. The tapes, people and places are invented;
// the clip and the posters are made here by ffmpeg from its test patterns
// (a 2-second testsrc clip; without ffmpeg, made-up bytes and no posters).
// Nothing reaches Google: the browser cannot resolve any outside host, and
// Google's hosts are answered by a stub page here.
//
// RECUERDOS_SHOTS=<folder> also saves screenshots of the timeline, a video
// sheet and a phone there (for a PR); without it nothing is written.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const zlib = require('zlib');
const { execFileSync } = require('child_process');
const FS = require('../../vps/family-site.js');
const access = require('../../vps/cf-access.js');
const FA = require('../helpers/fake-access.js');

const REPO = path.join(__dirname, '..', '..');
const PAGE = fs.readFileSync(path.join(REPO, 'recuerdos.html'), 'utf8');
const HUB = fs.readFileSync(path.join(REPO, 'familia.html'), 'utf8');
const ADMIN = 'organiza@example.com';
const ANA = 'ana.prueba@example.com';
const SHOTS = process.env.RECUERDOS_SHOTS || '';
const NOW = new Date('2026-12-07T20:00:00Z');   // 7 December: 17:00 in Santiago, the family's clock
const key = FA.makeKey('rec-e2e');
const KEY = 'FakeKey-0123456789_abcdef';
const TAPE_LINK = 'https://photos.google.com/share/AF1QipFakeCintas_0123456789abcdef/photo/AF1QipFakeItem_0123456789?key=' + KEY;
const ALBUM_LINK = 'https://photos.google.com/share/AF1QipFakeNavidad_0123456789abcdef?key=' + KEY;

const TREE = {
  v: 1, imp: null, cfg: { map: {} },
  P: { I1: { g: 'Ana', s: 'Prueba', e: [] }, I2: { g: 'Tomás', s: 'Ejemplo', e: [] } },
  F: {}
};

const TAPES = {
  'cinta-01': {
    v: 1, id: 'cinta-01', title: 'Cinta 1', collection: 'Videos de la familia (prueba)', google: TAPE_LINK, duration: 5400,
    segments: [
      { id: 'cinta-01-01', start: 0, end: 245, date: { y: 1994, m: 12, d: 7, approx: false, label: '7 de diciembre de 1994' }, place: 'Ñipas',
        summary: 'Asado de verano en el campo. Los primos juegan a la pelota junto al estero.', people: [{ name: 'Ana', tree: 'I1' }, 'Diego (revisar)', 'Luis'], tags: ['verano', 'asado'], clip: 'cinta-01-01.mp4', poster: 'cinta-01-01.jpg' },
      { id: 'cinta-01-02', start: 245, end: 610, date: { y: 1994, m: 12, d: 24, label: 'Nochebuena de 1994' }, place: 'Santiago',
        summary: 'La Nochebuena en casa de los abuelos. Llega el Viejito Pascuero con los regalos.', people: ['Abuela Rosa', { name: 'Tomás', tree: 'I2' }], tags: ['navidad'], clip: 'cinta-01-02.mp4', poster: 'cinta-01-02.jpg' },
      { id: 'cinta-01-03', start: 4780, end: 5300, date: { y: 1995, m: 1, label: 'Enero de 1995' }, place: 'Lago Azul',
        summary: 'Paseo en bote por el lago. Diego aprende a remar.', people: ['Diego (revisar)', { name: 'Anita', tree: 'I1' }], tags: ['verano', 'paseo'], clip: 'cinta-01-03.mp4', poster: 'cinta-01-03.jpg' }
    ]
  },
  'cinta-02': {
    v: 1, id: 'cinta-02', title: 'Cinta 2', collection: 'Videos de la familia (prueba)', google: TAPE_LINK,
    segments: [
      { id: 'cinta-02-01', start: 0, end: 300, date: { y: 1987, approx: true, label: 'Hacia 1987' }, place: 'Ñipas',
        summary: 'El bautizo en la capilla del pueblo.', people: ['Abuela Rosa'], tags: ['bautizo'], clip: 'cinta-02-01.mp4', poster: 'no-hay.jpg' },
      { id: 'cinta-02-02', start: 300, end: 420, date: { y: 2001, m: 9, d: 18, label: '18 de septiembre de 2001' }, place: 'Santiago',
        summary: 'Fiestas Patrias: cueca en el patio.', people: ['Luis', { name: 'Ana', tree: 'I1' }], tags: ['fiestas patrias'], clip: 'cinta-02-02.mp4', poster: 'cinta-02-02.jpg' },
      { id: 'cinta-02-03', start: 420, end: 500, summary: 'Un cumpleaños que todavía no sabemos de qué año es.', people: [{ name: 'Tomás', tree: 'I2' }], tags: ['cumpleaños'], clip: 'cinta-02-03.mp4' }
    ]
  }
};

// ---------------------------------------------------------------
// Media made here, once: a 2-second clip and a few posters (ffmpeg's own patterns)
// ---------------------------------------------------------------
const MEDIA = fs.mkdtempSync(path.join(os.tmpdir(), 'recuerdos-media-'));
// removed when the worker ends, not in afterAll: a worker may be given more of this file's tests after it
process.on('exit', () => { fs.rmSync(MEDIA, { recursive: true, force: true }); });
let haveMedia = false;
function makeMedia() {
  const ff = (args) => execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y'].concat(args), { stdio: 'ignore', timeout: 20000 });
  try {
    ff(['-f', 'lavfi', '-i', 'testsrc=size=320x240:rate=10', '-t', '2', '-pix_fmt', 'yuv420p', '-c:v', 'libx264', '-preset', 'ultrafast', '-movflags', '+faststart', path.join(MEDIA, 'clip.mp4')]);
    const src = ['gradients=size=320x240:c0=0xF2C14E:c1=0x7A3B26:seed=4', 'mandelbrot=size=320x240', 'smptehdbars=size=320x240', 'gradients=size=320x240:c0=0x8EC5E8:c1=0x2C6B41:seed=9', 'testsrc2=size=320x240'];
    src.forEach((s, i) => ff(['-f', 'lavfi', '-i', s, '-frames:v', '1', '-q:v', '5', path.join(MEDIA, 'p' + i + '.jpg')]));
    haveMedia = true;
  } catch { haveMedia = false; }
}
makeMedia();
const clipBytes = () => haveMedia ? fs.readFileSync(path.join(MEDIA, 'clip.mp4')) : Buffer.concat([Buffer.from([0, 0, 0, 0x20]), Buffer.from('ftypisom'), Buffer.alloc(400, 1)]);
const poster = (i) => haveMedia ? fs.readFileSync(path.join(MEDIA, 'p' + i + '.jpg')) : null;

/** @type {any} */ let jwks;
test.beforeAll(async () => { jwks = await FA.jwksServer([key]); });
test.afterAll(async () => { await new Promise(r => jwks.server.close(r)); });

async function shot(page, name, full = true) {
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

async function site(o = {}) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'recuerdos-e2e-'));
  const put = (rel, data) => { const f = path.join(dataDir, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, Buffer.isBuffer(data) || typeof data === 'string' ? data : JSON.stringify(data, null, 1)); };
  const d = zlib.gzipSync(Buffer.from(JSON.stringify(TREE))).toString('base64');
  put('_household/family_tree_1.json', JSON.stringify({ i: 1, ts: 7, d }));
  put('_household/family_tree.json', JSON.stringify({ v: 2, ts: 7, parts: 1, enc: 'gzip64', len: d.length, people: 2 }));
  for (const id of Object.keys(TAPES)) put('_recuerdos/videos/' + id + '.json', TAPES[id]);
  const clip = clipBytes();
  for (const t of Object.values(TAPES)) for (const s of t.segments) if (s.clip) put('_recuerdos/clips/' + s.clip, clip);
  ['cinta-01-01', 'cinta-01-02', 'cinta-01-03', 'cinta-02-02'].forEach((p, i) => { const b = poster(i); if (b) put('_recuerdos/posters/' + p + '.jpg', b); });

  const verifier = access.createVerifier({ team: FA.TEAM, aud: FA.AUD, certsUrl: jwks.url });
  const server = http.createServer(FS.createHandler({ openDoor: true, dataDir, rootDir: REPO, verifier, admins: [ADMIN], log: () => {}, now: () => NOW, activity: { flushMs: -1 } }));
  await new Promise(r => server.listen(0, '127.0.0.1', () => r(null)));
  const base = 'http://127.0.0.1:' + /** @type {any} */ (server.address()).port;
  async function call(method, url, as, body, headers) {
    const h = Object.assign({ 'cf-access-jwt-assertion': FA.sign(key, { email: as }) }, headers || {});
    if (body !== undefined && !Buffer.isBuffer(body)) h['content-type'] = 'application/json';
    const r = await fetch(base + url, { method, headers: h, body: body === undefined ? undefined : Buffer.isBuffer(body) ? body : JSON.stringify(body) });
    const out = { status: r.status, body: await r.json() };
    if (r.status !== 200) throw new Error(method + ' ' + url + ': ' + r.status + ' ' + JSON.stringify(out.body));
    return out;
  }
  await call('GET', '/api/me', ADMIN);
  await call('PUT', '/api/family/config', ADMIN, { apps: { recuerdos: o.recuerdos !== false, albumes: true, cancionero: true } });
  const ids = {};
  ids.ana = (await call('POST', '/api/family/members', ADMIN, { treeId: 'I1', email: ANA })).body.id;
  ids.tomas = (await call('POST', '/api/family/members', ADMIN, { treeId: 'I2', nick: 'Tomás' })).body.id;
  await call('GET', '/api/me', ANA);
  // an album, written by hand, with a cover
  const cover = poster(4);
  if (cover) put('_albumes/covers/' + 'c'.repeat(32) + '.jpg', cover);
  put('_albumes/albums/navidad-2022.json', { url: ALBUM_LINK, title: 'Navidad 2022', date: '2022-12-24', place: 'Lago Azul', tags: ['navidad'], members: [ids.ana, ids.tomas], notes: 'Las fotos de todos los primos.', cover: cover ? { id: 'c'.repeat(32), type: 'image/jpeg', src: 'upload' } : null });
  // a song with a dated recording
  const song = (await call('POST', '/api/family/cancionero/songs', ANA, { title: 'La ronda del patio', credit: 'Popular' })).body.song;
  const rec = (await call('POST', '/api/family/cancionero/songs/' + song.id + '/recordings?title=' + encodeURIComponent('La abuela la canta') + '&date=2003-05-11&place=' + encodeURIComponent('La casa del lago'), ANA, clip, { 'content-type': 'video/mp4' })).body.song.recordings[0];
  ids.song = song.id; ids.rec = rec.id;
  return {
    dataDir, ids, call,
    close: async () => { await new Promise(r => server.close(r)); fs.rmSync(dataDir, { recursive: true, force: true }); },
    // a browser page signed in as `as`: the page gets the injected tags, /api/... goes to the stand-in
    async open(page, as, url = '/recuerdos.html') {
      await page.route(/tail57521e\.ts\.net/, r => r.abort());
      await page.context().route(/^https:\/\/(photos\.google\.com|photos\.app\.goo\.gl|[a-z0-9.-]*googleusercontent\.com)\//, r => r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>stub</title><p>Google Photos (stub)</p>' }));
      await page.clock.setFixedTime(NOW);
      const me = (await call('GET', '/api/me', as)).body;
      const tags = { id: me.id, name: me.name, named: me.named, lang: me.lang, isAdmin: me.isAdmin, treeId: me.treeId };
      await page.route('**/recuerdos.html*', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: FS.injectPage(PAGE, tags) }));
      await page.route('**/familia.html', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: FS.injectPage(HUB, tags) }));
      await page.route('**/api/**', async (route) => {
        const req = route.request(), u = new URL(req.url()), h = req.headers();
        const headers = { 'cf-access-jwt-assertion': FA.sign(key, { email: as }) };
        for (const k of ['content-type', 'range', 'if-range', 'if-none-match']) if (h[k]) headers[k] = h[k];
        const body = req.method() === 'GET' || req.method() === 'HEAD' ? undefined : req.postDataBuffer() || undefined;
        const r = await fetch(base + u.pathname + u.search, { method: req.method(), headers, body });
        const out = {};
        for (const k of ['content-type', 'content-length', 'content-range', 'accept-ranges', 'etag']) { const v = r.headers.get(k); if (v) out[k] = v; }
        return route.fulfill({ status: r.status, headers: out, body: Buffer.from(await r.arrayBuffer()) });
      });
      await page.goto(url);
      return me;
    }
  };
}

test.describe('Recuerdos', () => {
  /** @type {any} */ let S;
  test.afterEach(async () => { if (S) await S.close(); S = null; });

  test('the timeline by decade and year, newest first, with a quick jump', async ({ page }) => {
    S = await site();
    await page.setViewportSize({ width: 1200, height: 900 });
    await S.open(page, ANA);
    await expect(page.locator('.rc-dh span')).toHaveText(['Años 2020', 'Años 2000', 'Años 90', 'Años 80', 'Sin fecha']);
    await expect(page.locator('.rc-yh')).toHaveText(['2022', '2003', '2001', '1995', '1994', '1987']);
    await expect(page.locator('.rc-card .rc-title')).toHaveText(['Navidad 2022', 'La abuela la canta', 'Fiestas Patrias: cueca en el patio', 'Paseo en bote por el lago',
      'La Nochebuena en casa de los abuelos', 'Asado de verano en el campo', 'El bautizo en la capilla del pueblo', 'Un cumpleaños que todavía no sabemos de qué año es']);
    await expect(page.locator('.rc-card .rc-when').first()).toHaveText('24 de diciembre de 2022 · Lago Azul');
    await expect(page.locator('.rc-card', { hasText: 'Nochebuena' }).locator('.rc-when')).toHaveText('Nochebuena de 1994 · Santiago');
    await expect(page.locator('.rc-card', { hasText: 'bautizo' }).locator('.rc-when')).toHaveText('Hacia 1987 · Ñipas');
    // the kind badges
    await expect(page.locator('.rc-card', { hasText: 'Asado' }).locator('.rc-badge')).toHaveText('Video · 4 min');
    await expect(page.locator('.rc-card', { hasText: 'Navidad 2022' }).locator('.rc-badge')).toHaveText('Álbum');
    await expect(page.locator('.rc-card', { hasText: 'La abuela' }).locator('.rc-badge')).toHaveText('Grabación');
    // pictures: the posters and the album's cover are the site's own, lazy; a missing poster gets a drawn one
    for (const src of await page.locator('.rc-card img').evaluateAll(l => l.map(i => [i.getAttribute('src'), i.getAttribute('loading')]))) {
      expect(src[0]).toMatch(/^\/api\/family\/(recuerdos\/poster\/cinta-0\d-0\d\.jpg|albumes\/covers\/c{32})$/);
      expect(src[1]).toBe('lazy');
    }
    await expect(page.locator('.rc-card', { hasText: 'bautizo' }).locator('svg.rc-ph')).toBeVisible();
    await expect(page.locator('.rc-card', { hasText: 'La abuela' }).locator('svg.rc-ph')).toBeVisible();
    await expect(page.locator('.rc-hero')).toContainText('6 momentos de video · 1 álbum · 1 grabación');
    // albums are added here (tests/e2e/recuerdos-albums.spec.js)
    await expect(page.getByRole('link', { name: 'Agregar un álbum' })).toHaveAttribute('href', '#nuevo-album');
    await expect(page.locator('#rc-count')).toHaveText('8 recuerdos');
    await shot(page, 'recuerdos-timeline.png');
    // the quick jump: a decade, then a year
    await page.getByRole('button', { name: 'Años 80' }).click();
    await expect(page.locator('#rc-dh-1980')).toBeFocused();
    await expect(page.locator('#rc-d-1980')).toBeInViewport();
    await page.locator('.rc-yearjump select').selectOption('2003');
    await expect(page.locator('#rc-yh-2003')).toBeFocused();
  });

  test('su historia: an admin writes it on the person\'s page, publishes it, and its words open a memory', async ({ page, browser }) => {
    S = await site();
    await page.setViewportSize({ width: 390, height: 844 });
    await S.open(page, ADMIN, '/recuerdos.html?persona=t%3AI1');
    await page.getByRole('button', { name: 'Escribir su historia' }).click();
    await page.getByLabel('Texto').fill('Ana nació en <b>Pueblo Ejemplo</b>.\n\nLe gustaban [los asados](v-cinta-01-01) y [lo que no está](v-no-hay).');
    await page.getByRole('button', { name: 'Guardar como borrador' }).click();
    const box = page.locator('.rc-historia');
    await expect(box).toContainText('Borrador: solo lo ven los administradores.');
    await expect(box.locator('.rc-htext p')).toHaveText(['Ana nació en <b>Pueblo Ejemplo</b>.', 'Le gustaban los asados y lo que no está.']);
    await expect(box.locator('a')).toHaveText(['los asados']);
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    const other = await ctx.newPage();
    await S.open(other, ANA, new URL('/recuerdos.html?persona=t%3AI1', page.url()).href);
    await expect(other.locator('#rc-pname')).toBeVisible();
    await expect(other.locator('.rc-historia')).toHaveCount(0);
    await box.getByRole('button', { name: 'Publicar' }).click();
    await expect(box).not.toContainText('Borrador');
    await shot(page, 'recuerdos-historia-phone.png');
    await other.reload();
    await expect(other.locator('.rc-historia')).toContainText('Le gustaban los asados');
    await expect(page.locator('.rc-historia').getByRole('button', { name: 'Corregir un dato' })).toHaveCount(0);
    await other.locator('.rc-historia').getByRole('button', { name: 'Corregir un dato' }).click();
    await other.getByLabel('¿Qué hay que corregir o agregar?').fill('Nació en otro pueblo.');
    await shot(other, 'recuerdos-historia-corregir.png');
    await other.locator('.rc-historia').getByRole('button', { name: 'Enviar' }).click();
    await expect(other.locator('.rc-historia')).toContainText('Gracias, un administrador lo revisará.');
    const adm = await page.context().newPage();
    await S.open(adm, ADMIN, new URL('/recuerdos.html?sugerencias=1', page.url()).href);
    await expect(adm.locator('.rc-sug')).toContainText('«Nació en otro pueblo.»');
    await shot(adm, 'recuerdos-historia-cola.png');
    await adm.locator('.rc-sug-per').click();
    await expect(adm.getByRole('button', { name: 'Editar su historia' })).toBeVisible();
    await adm.close();
    await other.locator('.rc-historia a').click();
    await expect(other).toHaveURL(/#v-cinta-01-01$/);
    await expect(other.getByRole('dialog')).toContainText('Asado de verano');
    await ctx.close();
  });

  test('search ignores accents and capitals; kinds; a person and a tag combine, and live in the address', async ({ page }) => {
    S = await site();
    await page.setViewportSize({ width: 1000, height: 900 });
    await S.open(page, ANA);
    await page.getByLabel('Buscar').fill('nipas');
    await expect(page.locator('.rc-card .rc-title')).toHaveText(['Asado de verano en el campo', 'El bautizo en la capilla del pueblo']);
    await expect(page.locator('#rc-count')).toHaveText('2 de 8 recuerdos');
    await expect(page).toHaveURL(/\?q=nipas$/);
    await page.getByLabel('Buscar').fill('VIEJITO pascuero');
    await expect(page.locator('.rc-card .rc-title')).toHaveText(['La Nochebuena en casa de los abuelos']);
    await page.getByLabel('Buscar').fill('');
    await expect(page.locator('.rc-card')).toHaveCount(8);
    // the kinds, with their counts
    await expect(page.locator('.rc-kind')).toHaveText(['Todo 8', 'Videos 6', 'Álbumes 1', 'Grabaciones 1']);
    await page.getByRole('button', { name: /^Grabaciones/ }).click();
    await expect(page.locator('.rc-card .rc-title')).toHaveText(['La abuela la canta']);
    await expect(page).toHaveURL(/\?tipo=grabaciones$/);
    await page.getByRole('button', { name: /^Todo/ }).click();
    // a person: the people linked to someone in the tree (free-text names are on the cards and found by the search), then a tag
    const person = page.getByLabel('Persona');
    await expect(person.locator('option')).toHaveText(['Todas las personas', 'Ana Prueba (4)', 'Tomás (3)']);
    await page.getByLabel('Buscar').fill('diego');
    await expect(page.locator('.rc-card .rc-title')).toHaveText(['Paseo en bote por el lago', 'Asado de verano en el campo']);
    await page.getByLabel('Buscar').fill('');
    await person.selectOption({ label: 'Ana Prueba (4)' });
    await expect(page.locator('.rc-card .rc-title')).toHaveText(['Navidad 2022', 'Fiestas Patrias: cueca en el patio', 'Paseo en bote por el lago', 'Asado de verano en el campo']);
    // the tag list now counts within hers
    await expect(page.getByLabel('Tema').locator('option')).toHaveText(['Todos los temas', 'verano (2)', 'asado (1)', 'fiestas patrias (1)', 'navidad (1)', 'paseo (1)']);
    await page.getByLabel('Tema').selectOption('asado');
    await expect(page.locator('.rc-card .rc-title')).toHaveText(['Asado de verano en el campo']);
    await expect(page).toHaveURL(/\?persona=t%3AI1&tema=asado$/);
    // the address opens the same view (a link someone shared)
    const shared = page.url();
    await page.goto('about:blank');
    await page.goto(shared);
    await expect(page.locator('.rc-card .rc-title')).toHaveText(['Asado de verano en el campo']);
    await expect(page.getByLabel('Persona')).toHaveValue('t:I1');
    await expect(page.getByLabel('Tema')).toHaveValue('asado');
    await page.getByRole('button', { name: 'Quitar filtros' }).first().click();
    await expect(page.locator('.rc-card')).toHaveCount(8);
    await expect(page).toHaveURL(/\/recuerdos\.html$/);
    // nothing matches: said, with a way back
    await page.getByLabel('Buscar').fill('xyzzy');
    await expect(page.locator('.rc-none')).toContainText('Ningún recuerdo con eso');
  });

  test('"(revisar)" shows as the name with "por confirmar"', async ({ page }) => {
    S = await site();
    await page.setViewportSize({ width: 1000, height: 900 });
    await S.open(page, ANA);
    const chips = page.locator('.rc-card', { hasText: 'Asado' }).locator('.rc-chip');
    await expect(chips).toHaveText(['Ana Prueba', 'Diego por confirmar', 'Luis']);
    await expect(chips.nth(1)).toHaveClass(/unsure/);
    await expect(chips.nth(1).locator('.rc-unsure')).toHaveText('por confirmar');
    expect(await page.locator('#rc-root').innerText()).not.toContain('revisar');
  });

  test('a video in its sheet: the clip, the moments before and after on the tape, the tape in Google Photos; Back closes it', async ({ page }) => {
    S = await site();
    await page.setViewportSize({ width: 1200, height: 900 });
    await S.open(page, ANA);
    const seen = [];
    page.on('request', r => { if (r.url().endsWith('/api/family/seen')) seen.push(r.postDataJSON()); });
    await page.locator('.rc-card', { hasText: 'Nochebuena' }).locator('.rc-open').click();
    const sheet = page.locator('dialog.rc-sheet');
    await expect(sheet).toBeVisible();
    await expect(page).toHaveURL(/#v-cinta-01-02$/);
    // the sheet hides the page under it (its colours are its own: it is not inside the page's box)
    expect(await sheet.evaluate(e => getComputedStyle(e).backgroundColor)).toBe('rgb(255, 253, 248)');
    await expect(sheet.locator('h2')).toHaveText('La Nochebuena en casa de los abuelos');
    await expect(sheet.locator('h2')).toBeFocused();
    const video = sheet.locator('video');
    await expect(video).toHaveAttribute('src', '/api/family/recuerdos/clip/cinta-01-02.mp4');
    await expect(video).toHaveAttribute('playsinline', '');
    await expect(video).toHaveAttribute('preload', 'metadata');
    await expect(video).toHaveAttribute('controls', '');
    if (fs.existsSync(path.join(S.dataDir, '_recuerdos/posters/cinta-01-02.jpg'))) await expect(video).toHaveAttribute('poster', '/api/family/recuerdos/poster/cinta-01-02.jpg');
    await expect(sheet.locator('.rc-skind')).toContainText('Cinta 1 · 2 de 3');
    await expect(sheet.locator('.rc-stext')).toHaveText('Llega el Viejito Pascuero con los regalos.');
    await expect(sheet.locator('.rc-chip')).toHaveText(['Abuela Rosa', 'Tomás']);
    await expect(sheet.locator('.rc-from')).toHaveText('desde 4:05');
    await expect(sheet.getByRole('link', { name: 'Abrir la cinta en Google Fotos' })).toHaveAttribute('href', TAPE_LINK);
    await expect(sheet.getByRole('link', { name: 'Abrir la cinta en Google Fotos' })).toHaveAttribute('target', '_blank');
    if (haveMedia) await expect.poll(() => video.evaluate(v => /** @type {HTMLVideoElement} */ (v).readyState)).toBeGreaterThan(0);
    // "Descargar" saves the clip under its title (the answers here are intercepted, so the bytes
    // are checked in tests/unit/family-recuerdos-server.spec.js)
    const save = sheet.getByRole('link', { name: 'Descargar' });
    await expect(save).toHaveAttribute('href', '/api/family/recuerdos/clip/cinta-01-02.mp4?descargar=1');
    if (haveMedia) {
      const [dl] = await Promise.all([page.waitForEvent('download'), save.click()]);
      expect(dl.suggestedFilename()).toMatch(/^La Nochebuena en casa de los abuelos( \(\d{4}\))?\.mp4$/);
      await expect(sheet).toBeVisible();
    }
    await shot(page, 'recuerdos-video.png', false);
    // the next moment on the tape, and back
    await sheet.getByRole('button', { name: 'Momento siguiente' }).click();
    await expect(sheet.locator('h2')).toHaveText('Paseo en bote por el lago');
    await expect(sheet.locator('video')).toHaveAttribute('src', '/api/family/recuerdos/clip/cinta-01-03.mp4');
    await expect(sheet.locator('.rc-from')).toHaveText('desde 1:19:40');
    await expect(sheet.getByRole('button', { name: 'Momento siguiente' })).toHaveCount(0);
    await expect(page).toHaveURL(/#v-cinta-01-03$/);
    await sheet.getByRole('button', { name: 'Momento anterior' }).click();
    await sheet.getByRole('button', { name: 'Momento anterior' }).click();
    await expect(sheet.locator('h2')).toHaveText('Asado de verano en el campo');
    await expect(sheet.getByRole('button', { name: 'Momento anterior' })).toHaveCount(0);
    await expect(sheet.locator('.rc-from')).toHaveText('desde el comienzo');
    await expect(sheet.locator('.rc-chip').nth(1)).toHaveText('Diego por confirmar');
    // playing it is noted for Actividad
    if (haveMedia) {
      await sheet.locator('video').evaluate(v => { /** @type {HTMLVideoElement} */ (v).muted = true; return /** @type {HTMLVideoElement} */ (v).play(); });
      await expect.poll(() => seen.some(b => b.k === 'play' && b.i === 'v-cinta-01-01')).toBe(true);
    }
    expect(seen.some(b => b.a === 'recuerdos' && b.k === 'memory' && b.i === 'v-cinta-01-02')).toBe(true);
    // Back (the phone's own button) closes the sheet, whatever moment it is on
    await page.goBack();
    await expect(sheet).toBeHidden();
    await expect(page).toHaveURL(/\/recuerdos\.html$/);
    await expect(page.locator('.rc-card', { hasText: 'Nochebuena' }).locator('.rc-open')).toBeFocused();
    // Escape closes too
    await page.locator('.rc-card', { hasText: 'Fiestas' }).locator('.rc-open').click();
    await expect(sheet).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(sheet).toBeHidden();
    await expect(page).toHaveURL(/\/recuerdos\.html$/);
  });

  test('a link to a memory opens it; the close button cleans the address; a missing one is said', async ({ page }) => {
    S = await site();
    await page.setViewportSize({ width: 1000, height: 900 });
    await S.open(page, ANA, '/recuerdos.html?persona=Luis#v-cinta-01-03');
    const sheet = page.locator('dialog.rc-sheet');
    await expect(sheet).toBeVisible();
    // opened even though the filter in the address leaves it out
    await expect(sheet.locator('h2')).toHaveText('Paseo en bote por el lago');
    await sheet.getByRole('button', { name: 'Cerrar' }).click();
    await expect(sheet).toBeHidden();
    await expect(page).toHaveURL(/\/recuerdos\.html\?persona=Luis$/);
    // an album: a sheet with the way to Google Photos
    await page.locator('.rc-card', { hasText: 'Fiestas' }).waitFor();
    await page.goto('/recuerdos.html#a-navidad-2022');
    await expect(sheet.locator('h2')).toHaveText('Navidad 2022');
    await expect(sheet.locator('.rc-chip')).toHaveText(['Ana Prueba', 'Tomás']);
    const album = sheet.getByRole('link', { name: 'Abrir el álbum en Google Fotos' });
    await expect(album).toHaveAttribute('href', ALBUM_LINK);
    await expect(album).toHaveAttribute('target', '_blank');
    // a recording: to its song's page, at that recording
    await page.goto('/recuerdos.html#r-' + S.ids.rec);
    await expect(sheet.locator('h2')).toHaveText('La abuela la canta');
    await expect(sheet.locator('.rc-stext').first()).toHaveText('«La ronda del patio» · Popular');
    await expect(sheet.getByRole('link', { name: 'Ver en Canciones y poemas' })).toHaveAttribute('href', 'cancionero.html#/s/' + S.ids.song + '/g/' + S.ids.rec);
    await page.goto('/recuerdos.html#v-no-existe');
    await expect(page.locator('.rc-gone')).toHaveText('Ese recuerdo ya no está.');
    await expect(sheet).toBeHidden();
  });

  test('a phone 360 px wide: nothing sideways, big targets, the sheet fills the screen', async ({ page }) => {
    S = await site();
    await page.setViewportSize({ width: 360, height: 780 });
    await S.open(page, ANA);
    await expect(page.locator('.rc-card')).toHaveCount(8);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    for (const sel of ['.rc-kind', '.rc-dec', '#rc-person', '#rc-q', '.fam-lang button']) {
      const h = await page.locator(sel).first().evaluate(e => e.getBoundingClientRect().height);
      expect(h, sel).toBeGreaterThanOrEqual(44);
    }
    // the card's text is readable size
    expect(await page.locator('.rc-card .rc-title').first().evaluate(e => parseFloat(getComputedStyle(e).fontSize))).toBeGreaterThanOrEqual(18);
    await page.locator('#rc-count').evaluate(e => e.scrollIntoView());
    await shot(page, 'recuerdos-phone.png', false);
    await page.locator('.rc-card', { hasText: 'Asado' }).locator('.rc-open').click();
    const sheet = page.locator('dialog.rc-sheet');
    await expect(sheet).toBeVisible();
    const box = await sheet.boundingBox();
    expect(box && Math.round(box.width)).toBe(360);
    expect(await sheet.evaluate(e => e.scrollWidth <= e.clientWidth + 1)).toBe(true);
    await expect(sheet.getByRole('button', { name: 'Momento siguiente' })).toBeVisible();
    await shot(page, 'recuerdos-phone-video.png', false);
    // English with one tap
    await sheet.getByRole('button', { name: 'Cerrar' }).click();
    await page.getByRole('button', { name: 'EN' }).click();
    await expect(page.locator('.rc-dh span').first()).toHaveText('2020s');
    await expect(page.locator('.rc-card .rc-when').first()).toHaveText('December 24, 2022 · Lago Azul');
    // a tape's own label stays as written
    await expect(page.locator('.rc-card', { hasText: 'Nochebuena' }).locator('.rc-when')).toHaveText('Nochebuena de 1994 · Santiago');
  });

  test('the hub: "Un día como hoy" opens the memory in Recuerdos; with Recuerdos off, the album card as before', async ({ page }) => {
    S = await site();
    await page.setViewportSize({ width: 390, height: 844 });
    await S.open(page, ANA, '/familia.html');
    const card = page.locator('a.fam-dia');
    await expect(card).toBeVisible();
    await expect(card.locator('.fam-tmeta')).toHaveText('Un día como hoy · hace 32 años');
    await expect(card.locator('h2')).toHaveText('Asado de verano en el campo');
    await expect(card.locator('.fam-rmeta')).toHaveText('7 de diciembre de 1994 · Ñipas');
    await expect(card.locator('.fam-ropen')).toHaveText('Ver el video · 4 min');
    await expect(card).toHaveAttribute('href', 'recuerdos.html#v-cinta-01-01');
    if (fs.existsSync(path.join(S.dataDir, '_recuerdos/posters/cinta-01-01.jpg'))) await expect(card.locator('img')).toHaveAttribute('src', '/api/family/recuerdos/poster/cinta-01-01.jpg');
    await page.locator('#fam-door-ver').click();
    await expect(page.locator('#fam-g-ver a.fam-row-go', { hasText: 'Todos los recuerdos' })).toHaveAttribute('href', 'recuerdos.html');
    // only one memories card: the album one is not drawn as well
    await expect(page.locator('a.fam-recu')).toHaveCount(1);
    await card.click();
    await expect(page).toHaveURL(/\/recuerdos\.html#v-cinta-01-01$/);
    await expect(page.locator('dialog.rc-sheet h2')).toHaveText('Asado de verano en el campo');
    // Recuerdos off: the hub's "Recuerdos" album card, as before
    await S.call('PUT', '/api/family/config', ADMIN, { apps: { recuerdos: false } });
    await page.goto('/familia.html');
    const old = page.locator('a.fam-recu');
    await expect(old).toBeVisible();
    await expect(old.locator('.fam-tmeta')).toHaveText('Recuerdos · Un álbum de la familia');
    await expect(old.locator('h2')).toHaveText('Navidad 2022');
    await expect(old).toHaveAttribute('href', ALBUM_LINK);
    await expect(page.locator('a.fam-dia')).toHaveCount(0);
  });
});
