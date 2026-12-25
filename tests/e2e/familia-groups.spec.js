// @ts-check
// The family hub's front door, in a browser: "Un día como hoy" first, then
// "Ponme recuerdos" (one tap: Recuerdos' Ver seguido over every memory,
// shuffled, starting by itself), then three big choices, each opening in place:
// Ver (Recuerdos, Colecciones, Mapa, Álbumes, Navidad), Escuchar (Voces,
// Dichos y brindis, Canciones y poemas) and Personas (the people of Recuerdos,
// a page each, the birthdays and the tree). An app that is off is not offered
// and a group with nothing in it is not drawn; the rest (Tenis, Patrón de
// lancha, the link cards, the install hint, the settings) goes below, quieter.
// The pages are the real files with the tags the family server writes into
// them; /api/... goes to the real handler on 127.0.0.1 over a temporary folder
// (Cloudflare Access played by tests/helpers/fake-access.js). Every person,
// place and memory is invented; the clips are ffmpeg's 2-second test pattern
// (without ffmpeg, made-up bytes, and the playing is not checked).
//
// HUB_SHOTS=<folder> also saves screenshots there (for a PR).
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
const HUB = fs.readFileSync(path.join(REPO, 'familia.html'), 'utf8');
const PAGE = fs.readFileSync(path.join(REPO, 'recuerdos.html'), 'utf8');
const ADMIN = 'organiza@example.com';
const ANA = 'ana.prueba@example.com';
const SHOTS = process.env.HUB_SHOTS || '';
// 7 December, midday in California
const NOW = new Date('2026-12-07T20:00:00Z');
const key = FA.makeKey('familia-groups-e2e');

const TREE = {
  v: 1, imp: null, cfg: { map: {} },
  P: {
    I1: { g: 'Ana', s: 'Prueba', e: [['BIRT', '9 DEC 1950']] },
    I2: { g: 'Pedro', s: 'Ejemplo', e: [['BIRT', '15 DEC 1978']] },
    I3: { g: 'Rosa', s: 'Inventada', e: [['BIRT', '7 DEC 2018']] },
    I4: { g: 'Tomás', s: 'Ejemplo', e: [['BIRT', '2 MAR 1921'], ['DEAT', '1 JUN 1999']] }
  },
  F: {}
};
const seg = (id, y, m, d, title, place, tags, people, o = {}) => Object.assign({ id, start: 0, end: 60, date: { y, m, d }, place, title, summary: title + '.', people, tags, clip: id + '.mp4' }, o);
const P1 = { name: 'Ana', tree: 'I1' }, P2 = { name: 'Pedro', tree: 'I2' }, P4 = { name: 'Tomás', tree: 'I4' };
const TAPE = {
  v: 1, id: 'cinta-01', title: 'Cinta 1', duration: 3000,
  segments: [
    seg('cinta-01-01', 1988, 1, 10, 'Primer verano en la caleta', 'Caleta Inventada', ['verano'], [P1, P4], { poster: 'p.jpg' }),
    seg('cinta-01-02', 1994, 12, 7, 'La cena de los abuelos', 'Villa Ejemplo', ['navidad'], [P1, P4], { poster: 'p.jpg' }),
    seg('cinta-01-03', 1995, 2, 3, 'Castillos de arena', 'Caleta Inventada', ['verano'], [P1, P2]),
    seg('cinta-01-04', 1996, 7, 20, 'Velas y serpentinas', 'Villa Ejemplo', ['cumpleaños'], [P2]),
    seg('cinta-01-05', 2001, 1, 15, 'El último verano grabado', 'Caleta Inventada', ['verano'], [P1, P2, P4])
  ]
};
TAPE.segments.forEach((s, i) => { s.start = i * 100; s.end = i * 100 + 60; });
const LUGARES = { v: 1, spots: [{ id: 'caleta-inventada', name: 'Caleta Inventada', lat: -33.05, lng: -71.4 }], places: { 'Caleta Inventada': ['caleta-inventada'] } };

// the clip and the poster, made once per worker in beforeAll and removed in afterAll (with
// fullyParallel a worker may run this file's hooks more than once: each time its own folder)
/** @type {string} */ let MEDIA = '';
let haveMedia = false;
function makeMedia() {
  MEDIA = fs.mkdtempSync(path.join(os.tmpdir(), 'familia-groups-media-'));
  try {
    const ff = (args) => execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y'].concat(args), { stdio: 'ignore', timeout: 20000 });
    ff(['-f', 'lavfi', '-i', 'testsrc=size=640x480:rate=10', '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=22050', '-t', '2', '-pix_fmt', 'yuv420p', '-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'aac', '-shortest', '-movflags', '+faststart', path.join(MEDIA, 'clip.mp4')]);
    ff(['-f', 'lavfi', '-i', 'gradients=size=480x270:c0=0xF2C14E:c1=0x7A3B26:seed=4', '-frames:v', '1', '-q:v', '5', path.join(MEDIA, 'p.jpg')]);
    haveMedia = true;
  } catch { haveMedia = false; }
}

/** @type {any} */ let jwks;
test.beforeAll(async () => { makeMedia(); jwks = await FA.jwksServer([key]); });
test.afterAll(async () => { await new Promise(r => jwks.server.close(r)); fs.rmSync(MEDIA, { recursive: true, force: true }); });

async function shot(page, name, full = true) {
  if (!SHOTS) return;
  await page.evaluate(async () => { await Promise.all([...document.querySelectorAll('img')].map(i => i.complete || i.loading === 'lazy' ? null : new Promise(r => { i.onload = i.onerror = r; }))); });
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: path.join(SHOTS, name), fullPage: full });
}

const ALL_ON = { recuerdos: true, arbol: true, navidad: true, cancionero: true, tenis: true, patron: true };

/** A family site over a temporary folder; apps: the switches an admin sets. */
async function site(apps = ALL_ON) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'familia-groups-e2e-'));
  const put = (rel, data) => { const f = path.join(dataDir, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, Buffer.isBuffer(data) || typeof data === 'string' ? data : JSON.stringify(data, null, 1)); };
  const d = zlib.gzipSync(Buffer.from(JSON.stringify(TREE))).toString('base64');
  put('_household/family_tree_1.json', JSON.stringify({ i: 1, ts: 7, d }));
  put('_household/family_tree.json', JSON.stringify({ v: 2, ts: 7, parts: 1, enc: 'gzip64', len: d.length, people: 4 }));
  put('_recuerdos/videos/cinta-01.json', TAPE);
  put('_recuerdos/lugares.json', LUGARES);
  const clip = haveMedia ? fs.readFileSync(path.join(MEDIA, 'clip.mp4')) : Buffer.concat([Buffer.from([0, 0, 0, 0x20]), Buffer.from('ftypisom'), Buffer.alloc(400, 1)]);
  for (const s of TAPE.segments) put('_recuerdos/clips/' + s.clip, clip);
  if (haveMedia) put('_recuerdos/posters/p.jpg', fs.readFileSync(path.join(MEDIA, 'p.jpg')));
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
  await call('PUT', '/api/family/config', ADMIN, { apps });
  await call('POST', '/api/family/members', ADMIN, { treeId: 'I1', email: ANA });
  await call('POST', '/api/family/members', ADMIN, { treeId: 'I2' });
  await call('POST', '/api/family/members', ADMIN, { treeId: 'I3' });
  await call('GET', '/api/me', ANA);
  const asked = /** @type {string[]} */ ([]);
  return {
    dataDir, asked, call,
    close: async () => { await new Promise(r => server.close(r)); fs.rmSync(dataDir, { recursive: true, force: true }); },
    async open(page, as = ANA, url = '/familia.html') {
      await page.route(/tail57521e\.ts\.net/, r => r.abort());
      await page.context().route(/^https:\/\/([a-z0-9.-]*\.)?(google|googleapis|gstatic|googleusercontent)\.com\//, r => r.abort());
      await page.clock.setFixedTime(NOW);
      const me = (await call('GET', '/api/me', as)).body;
      const tags = { id: me.id, name: me.name, named: me.named, lang: me.lang, isAdmin: me.isAdmin, treeId: me.treeId };
      await page.route('**/recuerdos.html*', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: FS.injectPage(PAGE, tags) }));
      await page.route('**/familia.html*', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: FS.injectPage(HUB, tags) }));
      await page.route('**/api/**', async (route) => {
        const req = route.request(), u = new URL(req.url()), h = req.headers();
        asked.push(u.pathname + u.search);
        const headers = { 'cf-access-jwt-assertion': FA.sign(key, { email: as }) };
        for (const k of ['content-type', 'range', 'if-range', 'if-none-match']) if (h[k]) headers[k] = h[k];
        const body = req.method() === 'GET' || req.method() === 'HEAD' ? undefined : req.postDataBuffer() || undefined;
        const r = await fetch(base + u.pathname + u.search, { method: req.method(), headers, body });
        const out = {};
        for (const k of ['content-type', 'content-length', 'content-range', 'accept-ranges', 'etag']) { const v = r.headers.get(k); if (v) out[k] = v; }
        return route.fulfill({ status: r.status, headers: out, body: Buffer.from(await r.arrayBuffer()) });
      });
      await page.goto(url);
      await expect(page.locator('.fam-greet')).toBeVisible();
      return me;
    }
  };
}

const door = (page, g) => page.locator('#fam-door-' + g);
const panel = (page, g) => page.locator('#fam-g-' + g);
const hrefs = (loc) => loc.evaluateAll(els => els.map(e => e.getAttribute('href')));

test.describe('the front door', () => {
  /** @type {any} */ let S;
  test.afterEach(async () => { if (S) await S.close(); S = null; });

  test('360 px: "Un día como hoy" first, then "Ponme recuerdos", then Ver, Escuchar and Personas, each opening in place', async ({ page }) => {
    S = await site();
    await page.setViewportSize({ width: 360, height: 780 });
    await S.open(page);
    await expect(page.locator('a.fam-dia h2')).toHaveText('La cena de los abuelos');
    // the order on the page: the top bar, the memory of the day, the button, the three choices, then the rest
    const order = await page.evaluate(() => [...document.querySelectorAll('#fam-root > *')].map(e =>
      e.matches('header') ? 'top' : e.querySelector('.fam-dia') ? 'dia' : e.querySelector('.fam-ponme') ? 'ponme' : e.querySelector('.fam-doors') ? 'doors' : e.matches('.fam-more') ? 'more' : e.matches('footer') ? 'foot' : e.className));
    expect(order).toEqual(['top', 'dia', 'ponme', 'doors', 'more', 'foot']);
    await expect(page.locator('.fam-door')).toHaveCount(3);
    await expect(page.locator('.fam-door-txt b')).toHaveText(['Ver', 'Escuchar', 'Personas']);
    await expect(door(page, 'ver')).toHaveAttribute('aria-expanded', 'false');
    await expect(panel(page, 'ver')).toBeHidden();
    // nothing of Recuerdos' list is fetched before Personas is opened
    expect(S.asked.filter(u => u === '/api/family/recuerdos')).toEqual([]);
    // the first screen shows the memory, the button and the first choice
    await expect(page.locator('.fam-ponme')).toBeInViewport();
    await expect(door(page, 'ver')).toBeInViewport();

    // Ver: one tap, its places right under it; #ver in the address
    await door(page, 'ver').click();
    await expect(door(page, 'ver')).toHaveAttribute('aria-expanded', 'true');
    await expect(door(page, 'ver')).toBeFocused();
    expect(new URL(page.url()).hash).toBe('#ver');
    const ver = panel(page, 'ver').locator('a.fam-row-go');
    expect(await hrefs(ver)).toEqual(['recuerdos.html', 'recuerdos.html?colecciones=1', 'recuerdos.html?mapa=1', 'recuerdos.html?tipo=albumes', 'navidad.html']);
    await expect(ver.locator('b')).toHaveText(['Todos los recuerdos', 'Colecciones', 'Mapa', 'Álbumes de fotos', 'Navidad en familia']);
    // right under its button, before the next one
    const vb = await door(page, 'ver').boundingBox(), pb = await panel(page, 'ver').boundingBox(), eb = await door(page, 'escuchar').boundingBox();
    expect(pb && vb && pb.y).toBeGreaterThan(/** @type {any} */ (vb).y);
    expect(eb && pb && eb.y).toBeGreaterThan(/** @type {any} */ (pb).y);
    await shot(page, 'after-360-ver.png', true);

    // Escuchar: Ver closes, one open at a time
    await door(page, 'escuchar').click();
    await expect(panel(page, 'ver')).toBeHidden();
    expect(new URL(page.url()).hash).toBe('#escuchar');
    const esc = panel(page, 'escuchar').locator('a.fam-row-go');
    expect(await hrefs(esc)).toEqual(['recuerdos.html?voces=1', 'recuerdos.html?dichos=1', 'cancionero.html']);
    await expect(esc.locator('b')).toHaveText(['Voces', 'Dichos y brindis', 'Canciones y poemas']);
    // Back closes it (Android's back button, the browser's)
    await page.goBack();
    await expect(panel(page, 'escuchar')).toBeHidden();
    await expect(door(page, 'escuchar')).toHaveAttribute('aria-expanded', 'false');
    expect(new URL(page.url()).hash).toBe('');
    // a second tap on an open choice closes it too
    await door(page, 'escuchar').click();
    await expect(panel(page, 'escuchar')).toBeVisible();
    await door(page, 'escuchar').click();
    await expect(panel(page, 'escuchar')).toBeHidden();
    expect(new URL(page.url()).hash).toBe('');

    // big targets, nothing sideways
    await door(page, 'ver').click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    for (const sel of ['.fam-ponme', '.fam-door', '#fam-g-ver a.fam-row-go', '.fam-morelink', 'a.fam-dia .fam-ropen']) {
      const all = await page.locator(sel).evaluateAll(els => els.map(e => e.getBoundingClientRect().height));
      expect(all.length, sel).toBeGreaterThan(0);
      for (const hgt of all) expect(hgt, sel).toBeGreaterThanOrEqual(48);
    }
    // the second tap: the place itself (here the map of Recuerdos)
    await panel(page, 'ver').getByRole('link', { name: /Mapa/ }).click();
    await expect(page).toHaveURL(/\/recuerdos\.html\?mapa=1$/);
    await expect(page.locator('.rc-mspot').first()).toBeVisible();
    // and back on the hub, the choice is open again where it was
    await page.goBack();
    await expect(panel(page, 'ver')).toBeVisible();
  });

  test('an address with #personas opens it; English with one tap', async ({ page }) => {
    S = await site();
    await S.open(page, ANA, '/familia.html#personas');
    await expect(panel(page, 'personas')).toBeVisible();
    await page.click('[data-act=lang][data-lang=en]');
    await expect(page.locator('.fam-door-txt b')).toHaveText(['Watch', 'Listen', 'People']);
    await expect(page.locator('.fam-ponme b')).toHaveText('Play me memories');
    await expect(door(page, 'personas').locator('small')).toHaveText('Today is the birthday of Rosa');
  });

  test('Personas: the people of Recuerdos, a page each; the birthdays; the tree', async ({ page }) => {
    S = await site();
    await page.setViewportSize({ width: 1024, height: 768 });
    await S.open(page);
    // someone's birthday today is said on the button itself
    await expect(door(page, 'personas').locator('small')).toHaveText('Hoy está de cumpleaños Rosa');
    await expect(door(page, 'personas').locator('small')).toHaveClass(/hot/);
    await door(page, 'personas').click();
    // Recuerdos' list is asked for now, once
    await expect.poll(() => S.asked.filter(u => u === '/api/family/recuerdos').length).toBe(1);
    const people = panel(page, 'personas').locator('a.fam-person');
    await expect(people).toHaveCount(3);
    // most memories first; each one's page in Recuerdos
    await expect(people.first()).toContainText('Ana Prueba');
    await expect(people.first()).toContainText('4 recuerdos');
    expect((await hrefs(people)).sort()).toEqual(['recuerdos.html?persona=t%3AI1', 'recuerdos.html?persona=t%3AI2', 'recuerdos.html?persona=t%3AI4']);
    await expect(panel(page, 'personas').locator('.fam-person', { hasText: 'Tomás' })).toContainText('3 recuerdos');
    // the birthdays: today's first
    const rows = panel(page, 'personas').locator('.fam-bday');
    await expect(rows).toHaveCount(3);
    await expect(rows.nth(0)).toContainText('Rosa Inventada');
    await expect(rows.nth(0)).toContainText('7 de diciembre · ¡Hoy! · cumple 8');
    await expect(rows.nth(1)).toContainText('Ana Prueba (tú)');
    // the tree
    expect(await hrefs(panel(page, 'personas').locator('a.fam-row-go'))).toEqual(['arbol-familiar.html']);
    await shot(page, 'after-1024-personas.png', true);
    // a person's page
    await people.first().click();
    await expect(page).toHaveURL(/\/recuerdos\.html\?persona=t%3AI1$/);
    await expect(page.locator('#rc-pname')).toHaveText('Ana Prueba');
    // back: no second fetch while the page keeps it? A new visit asks again, once
    await page.goBack();
    await expect(panel(page, 'personas')).toBeVisible();
    await expect(people).toHaveCount(3);
  });

  test('an app that is off is not offered; a choice with nothing in it is not drawn', async ({ page }) => {
    // Recuerdos off, its albums on their own; no songs, no Christmas, no tree
    S = await site({ recuerdos: false, albumes: true, cancionero: false, navidad: false, arbol: false, tenis: true, patron: false });
    await page.setViewportSize({ width: 1024, height: 768 });
    await S.open(page);
    await expect(page.locator('.fam-door')).toHaveCount(2);
    await expect(page.locator('.fam-door-txt b')).toHaveText(['Ver', 'Personas']);
    await expect(page.locator('.fam-doors')).toHaveClass(/\bn2\b/);
    await expect(door(page, 'escuchar')).toHaveCount(0);
    // no Recuerdos: no "Ponme recuerdos", no "Un día como hoy" of its own
    await expect(page.locator('.fam-ponme')).toHaveCount(0);
    await expect(page.locator('a.fam-dia')).toHaveCount(0);
    await door(page, 'ver').click();
    expect(await hrefs(panel(page, 'ver').locator('a.fam-row-go'))).toEqual(['albumes.html']);
    await door(page, 'personas').click();
    await expect(panel(page, 'personas').locator('.fam-person')).toHaveCount(0);
    await expect(panel(page, 'personas').locator('.fam-bday')).toHaveCount(3);
    await expect(panel(page, 'personas').locator('a.fam-row-go')).toHaveCount(0);
    expect(S.asked.filter(u => u === '/api/family/recuerdos')).toEqual([]);
    // "Más": Tenis (on), not Patrón de lancha (off); the link cards
    expect(await hrefs(page.locator('.fam-more a.fam-morelink'))).toEqual(['tenis.html', 'https://casas.rozavala.com/']);
    await expect(page.locator('a[href="patron-lancha.html"], a[href="navidad.html"], a[href="cancionero.html"], a[href="arbol-familiar.html"], a[href^="recuerdos.html"]')).toHaveCount(0);
  });

  test('"Ponme recuerdos": one tap, every memory one after another, shuffled, starting by itself', async ({ page }) => {
    S = await site();
    await page.setViewportSize({ width: 360, height: 780 });
    await S.open(page);
    const btn = page.locator('a.fam-ponme');
    await expect(btn).toHaveText(/Ponme recuerdos/);
    expect(await btn.getAttribute('href')).toMatch(/^recuerdos\.html\?seguido=1&azar=\d{1,10}&ya=1$/);
    await btn.click();
    const player = page.locator('dialog#rc-play');
    await expect(player).toBeVisible();
    // the whole timeline (5 clips), shuffled; the address keeps the order, not &ya
    await expect(page.locator('#rc-pnum')).toHaveText('1 de 5');
    await expect(page.locator('#rc-ptitle')).toHaveText('Recuerdos');
    await expect(page.locator('[data-pact="shuffle"]')).toHaveAttribute('aria-pressed', 'true');
    const q = new URL(page.url()).searchParams;
    expect(q.get('seguido')).toBe('1');
    expect(q.get('azar')).toMatch(/^\d+$/);
    expect(q.get('ya')).toBe(null);
    // it started: the title card says "Saltar" (not "Empezar"), then the clip; a browser that
    // wants a tap on this page first stops there with "Empezar"
    await expect(page.locator('#rc-pcard [data-pact="skip"]')).toBeVisible();
    await expect.poll(async () => (await page.locator('#rc-pcard').isHidden()) || (await page.locator('#rc-pcard [data-pact="toggle"]').count()) > 0, { timeout: 8000 }).toBe(true);
    const started = await page.locator('#rc-pcard').isHidden();
    test.info().annotations.push({ type: 'ponme', description: started ? 'played by itself' : 'stopped at "Empezar"' });
    if (started) {
      if (haveMedia) await expect.poll(() => page.locator('#rc-play video.rc-pv').evaluate(v => /** @type {HTMLVideoElement} */ (v).currentTime), { timeout: 5000 }).toBeGreaterThan(0.2);
    } else {
      await expect(page.locator('#rc-pcard [data-pact="toggle"]')).toHaveText('Empezar');
    }
    await shot(page, 'after-360-ponme.png', false);
    // closing it leaves the timeline, without the player in the address
    await page.locator('[data-pact="close"]').click();
    await expect(player).toBeHidden();
    expect(new URL(page.url()).searchParams.get('seguido')).toBe(null);
  });
});

test.describe('screenshots', () => {
  test.skip(!SHOTS, 'only with HUB_SHOTS');
  /** @type {any} */ let S;
  test.afterEach(async () => { if (S) await S.close(); S = null; });
  for (const w of [360, 1024]) {
    test('the hub at ' + w + ' px', async ({ page }) => {
      S = await site();
      await page.setViewportSize({ width: w, height: w === 360 ? 780 : 768 });
      await S.open(page);
      await expect(page.locator('a.fam-dia')).toBeVisible();
      await page.waitForLoadState('networkidle');
      await shot(page, (process.env.HUB_SHOTS_TAG || 'after') + '-' + w + '.png', false);
      await shot(page, (process.env.HUB_SHOTS_TAG || 'after') + '-' + w + '-full.png', true);
    });
  }
});
