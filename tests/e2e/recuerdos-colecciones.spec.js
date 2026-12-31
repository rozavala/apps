// @ts-check
// Recuerdos' "Colecciones" and "Ver seguido" in a browser. Colecciones (360 px):
// reached from the top of Recuerdos, a card a theme with at least 3 memories
// (cover, name, how many and the years), the moments set apart following the
// switch, a card opening the timeline of its tag with the collection's header.
// Ver seguido (1280×720, and a phone): the full-window player from a
// collection, its title card before each clip ("Saltar"), the clip, the next
// one when it ends, "3 de N", the keys (space, ← →, Esc), "Al azar" in the
// address, the memories without a clip left out and said, Actividad told once
// a clip, closing and opening again going on where it was; and the other ways
// in: a year's header, a person's page, any filtered timeline, a spot of the
// map, and a link with &seguido=1 that waits for a tap. The pages are the real
// files with the tags the family server writes into them; /api/... goes to the
// real handler on 127.0.0.1 over a temporary folder (Cloudflare Access played
// by tests/helpers/fake-access.js). Every person, place, tag and memory is
// invented; the clips are ffmpeg's 2-second test pattern (without ffmpeg,
// made-up bytes, and the playing is not checked).
//
// COLECCIONES_SHOTS=<folder> also saves screenshots there (for a PR).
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
const ADMIN = 'organiza@example.com';
const ANA = 'ana.prueba@example.com';
const SHOTS = process.env.COLECCIONES_SHOTS || '';
const NOW = new Date('2026-12-07T20:00:00Z');
const key = FA.makeKey('colecciones-e2e');

const TREE = { v: 1, imp: null, cfg: { map: {} }, P: { I1: { g: 'Ana', s: 'Prueba', e: [] }, I2: { g: 'Pedro', s: 'Ejemplo', e: [] } }, F: {} };
const seg = (id, y, m, title, place, tags, o = {}) => Object.assign({ id, start: 0, end: 60, date: { y, m, d: 10 }, place, title, summary: title + '.', people: [], tags, clip: id + '.mp4' }, o);
const TAPE = {
  v: 1, id: 'cinta-01', title: 'Cinta 1', duration: 3000,
  segments: [
    seg('cinta-01-01', 1988, 1, 'Primer verano en la caleta', 'Caleta Inventada', ['verano', 'playa'], { people: [{ name: 'Ana', tree: 'I1' }], poster: 'cinta-01-01.jpg' }),
    seg('cinta-01-02', 1994, 2, 'Castillos de arena', 'Caleta Inventada', ['Verano'], { people: [{ name: 'Ana', tree: 'I1' }] }),
    seg('cinta-01-03', 1994, 12, 'La torta de chocolate', 'Villa Ejemplo', ['cumpleaños'], { people: [{ name: 'Ana', tree: 'I1' }] }),
    seg('cinta-01-04', 1996, 7, 'Velas y serpentinas', 'Villa Ejemplo', ['Cumpleaños']),
    seg('cinta-01-05', 2003, 5, 'Otro cumpleaños', 'Villa Ejemplo', ['cumpleanos'], { people: [{ name: 'Pedro', tree: 'I2' }] }),
    seg('cinta-01-06', 2007, 1, 'El último verano grabado', 'Caleta Inventada', ['verano'], { clip: undefined }),
    seg('cinta-01-07', 1991, 1, 'Los papás en un puerto', 'Puerto Lejano', ['verano'], { aparte: 'viajes-papas' }),
    seg('cinta-01-08', 1999, 3, 'Un paseo en globo', 'Valle Ancho', ['paseo en globo']),
    seg('cinta-01-09', 2000, 3, 'Otra vez en globo', 'Valle Ancho', ['paseo en globo', 'verano']),
    seg('cinta-01-10', 2001, 3, 'El globo rojo', 'Valle Ancho', ['paseo en globo'])
  ]
};
TAPE.segments.forEach((s, i) => { s.start = i * 100; s.end = i * 100 + 60; });
const LUGARES = { v: 1, spots: [{ id: 'caleta-inventada', name: 'Caleta Inventada', lat: -33.05, lng: -71.4 }], places: { 'Caleta Inventada': ['caleta-inventada'] } };

const MEDIA = fs.mkdtempSync(path.join(os.tmpdir(), 'colecciones-media-'));
// removed when the worker ends, not in afterAll: a worker may be given more of this file's tests after it
process.on('exit', () => { fs.rmSync(MEDIA, { recursive: true, force: true }); });
let haveMedia = false;
try {
  const ff = (args) => execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y'].concat(args), { stdio: 'ignore', timeout: 20000 });
  ff(['-f', 'lavfi', '-i', 'testsrc=size=640x480:rate=10', '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=22050', '-t', '2', '-pix_fmt', 'yuv420p', '-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'aac', '-shortest', '-movflags', '+faststart', path.join(MEDIA, 'clip.mp4')]);
  ff(['-f', 'lavfi', '-i', 'gradients=size=320x240:c0=0xF2C14E:c1=0x7A3B26:seed=4', '-frames:v', '1', '-q:v', '5', path.join(MEDIA, 'p.jpg')]);
  haveMedia = true;
} catch { haveMedia = false; }

/** @type {any} */ let jwks;
test.beforeAll(async () => { jwks = await FA.jwksServer([key]); });
test.afterAll(async () => { await new Promise(r => jwks.server.close(r)); });

async function shot(page, name, full = true) {
  if (!SHOTS) return;
  await page.evaluate(async () => { await Promise.all([...document.querySelectorAll('img')].map(i => i.complete ? null : new Promise(r => { i.onload = i.onerror = r; }))); await document.fonts.ready; });
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: path.join(SHOTS, name), fullPage: full });
}

async function site() {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'colecciones-e2e-'));
  const put = (rel, data) => { const f = path.join(dataDir, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, Buffer.isBuffer(data) || typeof data === 'string' ? data : JSON.stringify(data, null, 1)); };
  const d = zlib.gzipSync(Buffer.from(JSON.stringify(TREE))).toString('base64');
  put('_household/family_tree_1.json', JSON.stringify({ i: 1, ts: 7, d }));
  put('_household/family_tree.json', JSON.stringify({ v: 2, ts: 7, parts: 1, enc: 'gzip64', len: d.length, people: 2 }));
  put('_recuerdos/videos/cinta-01.json', TAPE);
  put('_recuerdos/lugares.json', LUGARES);
  const clip = haveMedia ? fs.readFileSync(path.join(MEDIA, 'clip.mp4')) : Buffer.concat([Buffer.from([0, 0, 0, 0x20]), Buffer.from('ftypisom'), Buffer.alloc(400, 1)]);
  for (const s of TAPE.segments) if (s.clip) put('_recuerdos/clips/' + s.clip, clip);
  if (haveMedia) put('_recuerdos/posters/cinta-01-01.jpg', fs.readFileSync(path.join(MEDIA, 'p.jpg')));
  const verifier = access.createVerifier({ team: FA.TEAM, aud: FA.AUD, certsUrl: jwks.url });
  const server = http.createServer(FS.createHandler({ openDoor: true, dataDir, rootDir: REPO, verifier, admins: [ADMIN], log: () => {}, now: () => NOW, activity: { flushMs: -1 } }));
  await new Promise(r => server.listen(0, '127.0.0.1', () => r(null)));
  const base = 'http://127.0.0.1:' + /** @type {any} */ (server.address()).port;
  async function call(method, url, as, body) {
    const h = { 'cf-access-jwt-assertion': FA.sign(key, { email: as }) };
    if (body !== undefined) h['content-type'] = 'application/json';
    const r = await fetch(base + url, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
    const out = { status: r.status, body: await r.json() };
    if (r.status !== 200) throw new Error(method + ' ' + url + ': ' + r.status + ' ' + JSON.stringify(out.body));
    return out;
  }
  await call('GET', '/api/me', ADMIN);
  await call('PUT', '/api/family/config', ADMIN, { apps: { recuerdos: true } });
  await call('POST', '/api/family/members', ADMIN, { treeId: 'I1', email: ANA });
  await call('GET', '/api/me', ANA);
  const seen = /** @type {any[]} */ ([]);
  return {
    dataDir, seen, put,
    close: async () => { await new Promise(r => server.close(r)); fs.rmSync(dataDir, { recursive: true, force: true }); },
    async open(page, as, url = '/recuerdos.html') {
      await page.route(/tail57521e\.ts\.net/, r => r.abort());
      await page.context().route(/^https:\/\/([a-z0-9.-]*\.)?(google|googleapis|gstatic|googleusercontent)\.com\//, r => r.abort());
      await page.clock.setFixedTime(NOW);
      const me = (await call('GET', '/api/me', as)).body;
      const tags = { id: me.id, name: me.name, named: me.named, lang: me.lang, isAdmin: me.isAdmin, treeId: me.treeId };
      await page.route('**/recuerdos.html*', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: FS.injectPage(PAGE, tags) }));
      await page.route('**/api/**', async (route) => {
        const req = route.request(), u = new URL(req.url()), h = req.headers();
        if (u.pathname === '/api/family/seen') { try { seen.push(JSON.parse(req.postData() || '{}')); } catch {} }
        const headers = { 'cf-access-jwt-assertion': FA.sign(key, { email: as }) };
        for (const k of ['content-type', 'range', 'if-range', 'if-none-match']) if (h[k]) headers[k] = h[k];
        const body = req.method() === 'GET' || req.method() === 'HEAD' ? undefined : req.postDataBuffer() || undefined;
        const r = await fetch(base + u.pathname + u.search, { method: req.method(), headers, body });
        const out = {};
        for (const k of ['content-type', 'content-length', 'content-range', 'accept-ranges', 'etag']) { const v = r.headers.get(k); if (v) out[k] = v; }
        return route.fulfill({ status: r.status, headers: out, body: Buffer.from(await r.arrayBuffer()) });
      });
      await page.goto(url);
      await expect(page.locator('.fam-loading')).toHaveCount(0);
      return me;
    }
  };
}
const player = (page) => page.locator('dialog#rc-play');
const num = (page) => page.locator('#rc-pnum');
const card = (page) => page.locator('#rc-pcard');
const video = (page) => page.locator('#rc-play video.rc-pv');
const query = (page) => new URL(page.url()).searchParams;

test.describe('Colecciones and Ver seguido', () => {
  /** @type {any} */ let S;
  test.afterEach(async () => { if (S) await S.close(); S = null; });

  test('"Las casas": none, no link; with a file, each house with its text, its links and its photos, at 360 px', async ({ page }) => {
    S = await site();
    await page.setViewportSize({ width: 360, height: 780 });
    await S.open(page, ANA);
    await expect(page.locator('.rc-hslink')).toHaveCount(0);
    const id = 'c'.repeat(32);
    S.put('_recuerdos/casas.json', { v: 1, casas: [{ id: 'casa-azul', name: 'La casa <azul>', place: 'Villa Ejemplo', years: '1950', text: 'Había un patio.\n\n[Las velas](v-cinta-01-04) y [otra cosa](v-no-esta).', photos: [{ id, t: 'El patio' }] }] });
    await page.reload();
    await page.locator('.rc-hslink').click();
    await expect(page).toHaveURL(/\?casas=1$/);
    const casa = page.locator('.rc-casa');
    await expect(casa.locator('h2')).toHaveText('La casa <azul>');
    await expect(casa.locator('.rc-casatxt a')).toHaveCount(1);
    await expect(casa.locator('.rc-casapics a')).toHaveAttribute('href', '/api/files/arbol/' + id);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    await casa.locator('.rc-casatxt a').click();
    await expect(page.locator('dialog[open]')).toContainText('Velas y serpentinas');
  });

  test('the collections at 360 px: a card a theme with 3 memories or more, the switch, a card to its timeline', async ({ page }) => {
    S = await site();
    await page.setViewportSize({ width: 360, height: 780 });
    await S.open(page, ANA);
    // at the top of Recuerdos, next to the other views; "playa" has 1 memory and "verano" one set apart
    await expect(page.locator('.rc-hero .rc-clink')).toHaveText('Colecciones (3)');
    await page.locator('.rc-hero .rc-clink').click();
    await expect(page).toHaveURL(/\?colecciones=1$/);
    await expect(page.locator('h1')).toHaveText('Colecciones');
    await expect(page).toHaveTitle('Colecciones · Recuerdos');
    const cards = page.locator('.rc-cols .rc-col');
    await expect(cards).toHaveCount(3);
    // most memories first; spellings that fold the same are one; an unknown tag as written
    await expect(page.locator('.rc-colname')).toHaveText(['Veranos', 'Cumpleaños', 'Paseo en globo']);
    await expect(page.locator('.rc-colnum')).toHaveText(['4 recuerdos · 1988–2007', '3 recuerdos · 1994–2003', '3 recuerdos · 1999–2001']);
    await expect(cards.first().locator('.rc-colico svg')).toHaveCount(1);
    await expect(cards.first()).toHaveAttribute('href', 'recuerdos.html?tema=verano');
    // pictures: a poster where there is one, else the drawn television
    await expect(page.locator('.rc-cols img, .rc-cols .rc-ph')).toHaveCount(3);
    await shot(page, 'colecciones-360.png');

    // the moments set apart follow the switch
    await page.locator('input[data-act="aparte"]').check();
    await expect(page.locator('.rc-colnum').first()).toHaveText('5 recuerdos · 1988–2007');
    await expect(page.locator('input[data-act="aparte"]')).toBeFocused();
    await page.locator('input[data-act="aparte"]').uncheck();
    await expect(page.locator('.rc-colnum').first()).toHaveText('4 recuerdos · 1988–2007');

    // a card: the timeline of its tag, the collection's header, "Ver seguido"
    await page.locator('.rc-col', { hasText: 'Cumpleaños' }).click();
    await expect(page).toHaveURL(/\?tema=Cumplea%C3%B1os$|\?tema=cumplea%C3%B1os$/);
    await expect(page.locator('.rc-colhero h1')).toHaveText('Cumpleaños');
    await expect(page.locator('.rc-colhero .rc-small').last()).toHaveText('3 recuerdos · 1994–2003');
    await expect(page.locator('.rc-colhero [data-act="seguido"]')).toHaveText('Ver seguido');
    await expect(page.locator('.rc-card')).toHaveCount(3);
    // the hero has its own button: none under the filters
    await expect(page.locator('#rc-filters [data-act="seguido"]')).toHaveCount(0);
    await shot(page, 'coleccion-abierta-360.png');
    // back to the collections, and Back in the browser
    await page.locator('.rc-colhero a[data-act="colecciones"]').click();
    await expect(page).toHaveURL(/\?colecciones=1$/);
    await page.goBack();
    await expect(page.locator('.rc-colhero h1')).toHaveText('Cumpleaños');
    await page.goBack();
    await expect(page.locator('h1')).toHaveText('Colecciones');
  });

  test('the player at 1280×720: the title card, the clip, the next, the keys, shuffle, the skipped, Actividad, resume', async ({ page }) => {
    S = await site();
    await page.setViewportSize({ width: 1280, height: 720 });
    await S.open(page, ANA, '/recuerdos.html?tema=verano');
    await expect(page.locator('.rc-colhero h1')).toHaveText('Veranos');
    await page.locator('.rc-colhero [data-act="seguido"]').click();
    await expect(player(page)).toBeVisible();
    expect(query(page).get('seguido')).toBe('1');
    expect(query(page).get('tema')).toBe('verano');
    expect(query(page).get('azar')).toBe(null);
    // oldest first; the one without a clip is left out, and said; the one set apart is not there
    await expect(page.locator('#rc-ptitle')).toHaveText('Veranos');
    await expect(num(page)).toHaveText('1 de 3');
    await expect(card(page).locator('.rc-pcdate')).toHaveText('10 de enero de 1988');
    await expect(card(page).locator('.rc-pctitle')).toHaveText('Primer verano en la caleta');
    await expect(card(page).locator('.rc-pcplace')).toHaveText('Caleta Inventada');
    await expect(card(page).locator('.rc-pcskip')).toHaveText('1 recuerdo sin video no se incluye.');
    await expect(card(page).locator('[data-pact="skip"]')).toHaveText('Saltar');
    // the clip waits under the card, whole (contain: black bars, no cropping)
    await expect(video(page)).toHaveAttribute('src', '/api/family/recuerdos/clip/cinta-01-01.mp4');
    expect(await video(page).evaluate(v => getComputedStyle(v).objectFit)).toBe('contain');
    // the next clip: only its length is asked for
    await expect(page.locator('#rc-play video.rc-pnext')).toHaveAttribute('preload', 'metadata');
    await expect(page.locator('#rc-play video.rc-pnext')).toHaveAttribute('src', '/api/family/recuerdos/clip/cinta-01-02.mp4');
    await card(page).evaluate(e => Promise.all(e.getAnimations().map(a => a.finished)));
    await shot(page, 'seguido-tarjeta-1280.png', false);
    // the card goes by itself after about 3 s, and the clip plays
    await expect(card(page)).toBeHidden({ timeout: 6000 });
    if (haveMedia) {
      await expect.poll(() => video(page).evaluate(v => v.currentTime), { timeout: 5000 }).toBeGreaterThan(0.3);
      await video(page).evaluate(v => v.pause());
      await shot(page, 'seguido-video-1280.png', false);
      await expect(page.locator('.rc-pbtns [data-pact="toggle"]')).toHaveAttribute('aria-label', 'Reproducir');
      // space plays again; at its end, the next one's card
      await page.keyboard.press(' ');
      await expect(page.locator('.rc-pbtns [data-pact="toggle"]')).toHaveAttribute('aria-label', 'Pausa');
      await expect(num(page)).toHaveText('2 de 3', { timeout: 6000 });
      await expect(card(page).locator('.rc-pctitle')).toHaveText('Castillos de arena');
      // Actividad: the clip counted as a moment opened and played, once
      const mine = S.seen.filter(e => e.a === 'recuerdos' && e.i === 'v-cinta-01-01');
      expect(mine.map(e => e.k).sort()).toEqual(['memory', 'play']);
    } else {
      await page.keyboard.press('ArrowRight');
      await expect(num(page)).toHaveText('2 de 3');
    }
    // ← and →; past the last: the end
    await page.keyboard.press('ArrowLeft');
    await expect(num(page)).toHaveText('1 de 3');
    for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight');
    await expect(num(page)).toHaveText('Fin');
    await expect(card(page)).toContainText('Eso es todo');
    await page.keyboard.press('ArrowLeft');
    await expect(num(page)).toHaveText('3 de 3');
    await expect(card(page).locator('.rc-pctitle')).toHaveText('Otra vez en globo');

    // "Al azar": in the address (the same seed, the same order), the clip on screen goes on
    await page.locator('[data-pact="shuffle"]').click();
    await expect(page.locator('[data-pact="shuffle"]')).toHaveAttribute('aria-pressed', 'true');
    expect(query(page).get('azar')).toMatch(/^\d+$/);
    await expect(card(page).locator('.rc-pctitle')).toHaveText('Otra vez en globo');
    await page.locator('[data-pact="shuffle"]').click();
    expect(query(page).get('azar')).toBe(null);
    await expect(num(page)).toHaveText('3 de 3');

    // Esc closes it (Back: the address as before); opened again, it goes on where it was
    await page.keyboard.press('Escape');
    await expect(player(page)).toBeHidden();
    expect(query(page).get('seguido')).toBe(null);
    await expect(page.locator('.rc-colhero [data-act="seguido"]')).toBeFocused();
    await page.locator('.rc-colhero [data-act="seguido"]').click();
    await expect(num(page)).toHaveText('3 de 3');
    await page.locator('[data-pact="close"]').click();
    await expect(player(page)).toBeHidden();
    // the full screen button where the browser has it
    expect(await page.evaluate(() => document.fullscreenEnabled)).toBe(true);
  });

  test('the other ways in: a year, a person, a filtered timeline, a spot of the map, a link that waits for a tap (360 px)', async ({ page }) => {
    S = await site();
    await page.setViewportSize({ width: 360, height: 780 });
    await S.open(page, ANA);
    // a year with 2 clips or more has its button; a year with one has none
    await expect(page.locator('#rc-y-1994 [data-act="seguido"]')).toHaveText('Ver 1994 seguido');
    await expect(page.locator('#rc-y-2001 [data-act="seguido"]')).toHaveCount(0);
    await page.locator('#rc-y-1994 [data-act="seguido"]').click();
    await expect(player(page)).toBeVisible();
    expect(query(page).get('anio')).toBe('1994');
    await expect(num(page)).toHaveText('1 de 2');
    await expect(card(page).locator('.rc-pctitle')).toHaveText('Castillos de arena');
    await expect(page.locator('#rc-ptitle')).toHaveText('1994');
    // the player fits a phone: its controls on screen
    for (const sel of ['[data-pact="close"]', '[data-pact="shuffle"]', '.rc-pbtns [data-pact="toggle"]', '[data-pact="next"]']) await expect(page.locator('#rc-play ' + sel)).toBeInViewport();
    await page.goBack();
    await expect(player(page)).toBeHidden();

    // any filtered timeline: "Ver estos N seguidos"
    await page.locator('#rc-q').fill('globo');
    await expect(page.locator('#rc-filters [data-act="seguido"]')).toHaveText('Ver estos 3 seguidos');
    await page.locator('#rc-filters [data-act="seguido"]').click();
    await expect(num(page)).toHaveText('1 de 3');
    expect(query(page).get('q')).toBe('globo');
    await page.locator('[data-pact="close"]').click();
    await expect(player(page)).toBeHidden();
    await page.locator('[data-act="clear"]').first().click();

    // a person's page
    await page.locator('a.rc-chip[data-persona="t:I1"]').first().click();
    await expect(page.locator('#rc-pname')).toHaveText('Ana Prueba');
    await page.locator('.rc-phero [data-act="seguido"]').click();
    await expect(num(page)).toHaveText('1 de 3');
    await expect(page.locator('#rc-ptitle')).toHaveText('Ana Prueba');
    await page.keyboard.press('Escape');
    await expect(player(page)).toBeHidden();

    // a spot of the map: its sheet's "Ver seguido"
    await page.goto('/recuerdos.html?mapa=1');
    await page.locator('.rc-mspot[data-sid="caleta-inventada"]').click();
    await expect(page.locator('#rc-msheet [data-act="seguido"]')).toHaveText('Ver seguido (2)');
    await page.locator('#rc-msheet [data-act="seguido"]').click();
    await expect(player(page)).toBeVisible();
    await expect(page.locator('#rc-ptitle')).toHaveText('Caleta Inventada');
    await expect(num(page)).toHaveText('1 de 2');
    await expect(card(page).locator('.rc-pcskip')).toHaveText('1 recuerdo sin video no se incluye.');
    await page.keyboard.press('Escape');
    await expect(player(page)).toBeHidden();
    await expect(page.locator('#rc-msheet')).toBeVisible();

    // a link with &seguido=1: the player is there, waiting for a tap (no sound before one)
    S.seen.length = 0;
    await page.goto('/recuerdos.html?tema=paseo+en+globo&seguido=1');
    await expect(player(page)).toBeVisible();
    await expect(num(page)).toHaveText('1 de 3');
    await expect(card(page).locator('[data-pact="toggle"]')).toHaveText('Empezar');
    expect(await video(page).evaluate(v => v.paused)).toBe(true);
    await page.waitForTimeout(3500);   // no card timer runs before the tap
    await expect(num(page)).toHaveText('1 de 3');
    expect(await video(page).evaluate(v => v.paused)).toBe(true);
    await card(page).locator('[data-pact="toggle"]').click();
    await expect(card(page)).toBeHidden();
    if (haveMedia) {
      await expect.poll(() => video(page).evaluate(v => v.currentTime), { timeout: 5000 }).toBeGreaterThan(0.2);
      await expect.poll(() => S.seen.filter(e => e.k === 'play').map(e => e.i)).toEqual(['v-cinta-01-08']);
    }
    // closing a player opened by a link takes &seguido away, without leaving the page
    await page.locator('[data-pact="close"]').click();
    await expect(player(page)).toBeHidden();
    expect(query(page).get('seguido')).toBe(null);
    expect(query(page).get('tema')).toBe('paseo en globo');
    // a link to nothing playable: no player, the address cleaned
    await page.goto('/recuerdos.html?q=grabado&seguido=1');
    await expect(page.locator('.rc-card')).toHaveCount(1);
    await expect(player(page)).toHaveCount(0);
    expect(query(page).get('seguido')).toBe(null);
  });
});
