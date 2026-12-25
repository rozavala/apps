// @ts-check
// Recuerdos' moments set apart in a browser: "Incluir viajes de los papás".
// The switch shows only when some moment is set apart, is off at first (the
// parents' trips are not on the timeline, in its counts, lists or search),
// turning it on shows them and is remembered for that person after a reload,
// and the hub's "Un día como hoy" follows it. A person's page and a link to a
// moment show them always. The pages are the real files with the tags the
// family server writes into them, and their /api/... calls are answered by the
// real handler on 127.0.0.1 over a temporary folder (as in
// tests/e2e/recuerdos.spec.js). Tapes, trips, people and lines are invented;
// no clips (the sheet shows the moment without a player). Nothing reaches
// Google: those hosts are aborted.
//
// APARTE_SHOTS=<folder> also saves screenshots (a phone: the switch off, on).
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
const HUB = fs.readFileSync(path.join(REPO, 'familia.html'), 'utf8');
const ADMIN = 'organiza@example.com';
const ANA = 'ana.prueba@example.com';
const LUIS = 'luis.ejemplo@example.com';
const SHOTS = process.env.APARTE_SHOTS || '';
const NOW = new Date('2026-12-07T20:00:00Z');
const key = FA.makeKey('aparte-e2e');

const TREE = { v: 1, imp: null, cfg: { map: {} }, P: { I1: { g: 'Ana', s: 'Prueba', e: [] }, I2: { g: 'Pedro', s: 'Ejemplo', e: [] } }, F: {} };
// 7 December is "today": the only moment of this very day in a past year is a trip set apart
const TAPE = {
  v: 1, id: 'cinta-01', title: 'Cinta 1', duration: 2400,
  segments: [
    { id: 'cinta-01-01', start: 0, end: 300, date: { y: 1994, m: 12, d: 20 }, place: 'Ñipas',
      summary: 'Asado de verano en el campo. Los primos juegan a la pelota.', people: [{ name: 'Ana', tree: 'I1' }], tags: ['verano'] },
    { id: 'cinta-01-02', start: 300, end: 600, date: { y: 1991, m: 12, d: 7 }, place: 'Lisboa',
      summary: 'Los papás pasean por el puerto de Lisboa.', people: [{ name: 'Pedro', tree: 'I2' }], tags: ['viaje'], aparte: 'viajes-papas' },
    { id: 'cinta-01-03', start: 600, end: 900, date: { y: 2007, m: 5 }, place: 'Accra',
      summary: 'Un mercado lleno de colores.', people: [{ name: 'Pedro', tree: 'I2' }], tags: ['viaje', 'mercado'], aparte: 'viajes-papas' },
    { id: 'cinta-01-04', start: 900, end: 1200, date: { y: 1996, m: 3 }, place: 'Lago Azul',
      summary: 'Paseo en bote por el lago con Pedro.', people: [{ name: 'Pedro', tree: 'I2' }, { name: 'Ana', tree: 'I1' }], tags: ['paseo'] }
  ]
};
const PLAIN = { v: 1, id: 'cinta-01', title: 'Cinta 1', segments: TAPE.segments.map(s => { const o = Object.assign({}, s); delete o.aparte; return o; }) };

/** @type {any} */ let jwks;
test.beforeAll(async () => { jwks = await FA.jwksServer([key]); });
test.afterAll(async () => { await new Promise(r => jwks.server.close(r)); });

async function shot(page, name) {
  if (!SHOTS) return;
  await page.evaluate(async () => { await document.fonts.ready; });
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: path.join(SHOTS, name) });
}

async function site(tape = TAPE) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aparte-e2e-'));
  const put = (rel, data) => { const f = path.join(dataDir, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, typeof data === 'string' ? data : JSON.stringify(data, null, 1)); };
  const d = zlib.gzipSync(Buffer.from(JSON.stringify(TREE))).toString('base64');
  put('_household/family_tree_1.json', JSON.stringify({ i: 1, ts: 7, d }));
  put('_household/family_tree.json', JSON.stringify({ v: 2, ts: 7, parts: 1, enc: 'gzip64', len: d.length, people: 2 }));
  put('_recuerdos/videos/cinta-01.json', tape);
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
  await call('POST', '/api/family/members', ADMIN, { name: 'Luis Ejemplo', email: LUIS });
  await call('GET', '/api/me', ANA);
  await call('GET', '/api/me', LUIS);
  const asked = /** @type {string[]} */ ([]);
  return {
    asked,
    close: async () => { await new Promise(r => server.close(r)); fs.rmSync(dataDir, { recursive: true, force: true }); },
    // a browser page signed in as `as` (routes set once per page; `go` only navigates)
    async open(page, as, url = '/recuerdos.html') {
      await page.route(/tail57521e\.ts\.net/, r => r.abort());
      await page.context().route(/^https:\/\/([a-z0-9.-]*\.)?(google|googleapis|gstatic|googleusercontent)\.com\//, r => r.abort());
      await page.clock.setFixedTime(NOW);
      const me = (await call('GET', '/api/me', as)).body;
      const tags = { id: me.id, name: me.name, named: me.named, lang: me.lang, isAdmin: me.isAdmin, treeId: me.treeId };
      await page.route('**/recuerdos.html*', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: FS.injectPage(PAGE, tags) }));
      await page.route('**/familia.html', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: FS.injectPage(HUB, tags) }));
      await page.route('**/api/**', async (route) => {
        const req = route.request(), u = new URL(req.url()), h = req.headers();
        if (u.pathname.startsWith('/api/family/recuerdos/')) asked.push(u.pathname.slice('/api/family/recuerdos/'.length) + u.search);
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

const titles = (page) => page.locator('.rc-card .rc-title');

test.describe('Recuerdos: moments set apart', () => {
  /** @type {any} */ let S;
  test.afterEach(async () => { if (S) await S.close(); S = null; });

  test('no moment set apart: no switch, everything on the timeline', async ({ page }) => {
    S = await site(PLAIN);
    await S.open(page, ANA);
    await expect(page.locator('.rc-card')).toHaveCount(4);
    await expect(page.locator('#rc-filters')).toBeVisible();
    await expect(page.locator('.rc-aparte')).toHaveCount(0);
    await expect(page.getByLabel(/Incluir/)).toHaveCount(0);
  });

  test('off at first: not on the timeline, its counts, lists or search; on: there, and remembered after a reload', async ({ page }) => {
    S = await site();
    const me = await S.open(page, ANA);
    const sw = page.getByRole('checkbox', { name: 'Incluir viajes de los papás (2)' });
    await expect(sw).toBeVisible();
    await expect(sw).not.toBeChecked();
    await expect(titles(page)).toHaveText(['Paseo en bote por el lago con Pedro', 'Asado de verano en el campo']);
    await expect(page.locator('#rc-count')).toHaveText('2 recuerdos');
    await expect(page.locator('#rc-icount')).toHaveText('2 momentos de video');
    // the lists: nothing only a trip has (Lisboa, Accra, "viaje"), and Pedro counted once
    const places = await page.locator('#rc-place option').allTextContents();
    expect(places).toEqual(['Todos los lugares', 'Lago Azul (1)', 'Ñipas (1)']);
    expect(await page.locator('#rc-tag option').allTextContents()).toEqual(['Todos los temas', 'paseo (1)', 'verano (1)']);
    expect(await page.locator('#rc-person option').allTextContents()).toEqual(['Todas las personas', 'Ana Prueba (2)', 'Pedro Ejemplo (1)']);
    expect(await page.content()).not.toContain('Lisboa');
    // the search
    await page.locator('#rc-q').fill('mercado');
    await expect(page.locator('.rc-none')).toBeVisible();
    await expect(page.locator('#rc-count')).toHaveText('0 de 2 recuerdos');
    await page.locator('#rc-q').fill('');
    await expect(titles(page)).toHaveCount(2);
    await expect(page.locator('.rc-dec')).toHaveText(['Años 90']);

    // on: the trips join, the counts and lists with them, without moving the page around
    const before = await page.locator('#rc-filters').boundingBox();
    await sw.check();
    await expect(sw).toBeFocused();
    await expect(titles(page)).toHaveText(['Un mercado lleno de colores', 'Paseo en bote por el lago con Pedro', 'Asado de verano en el campo', 'Los papás pasean por el puerto de Lisboa']);
    await expect(page.locator('#rc-count')).toHaveText('4 recuerdos');
    await expect(page.locator('#rc-icount')).toHaveText('4 momentos de video');
    expect(await page.locator('#rc-place option').allTextContents()).toContain('Lisboa (1)');
    expect((await page.locator('#rc-filters').boundingBox())?.y).toBe(before?.y);
    await page.locator('#rc-q').fill('mercado');
    await expect(titles(page)).toHaveText(['Un mercado lleno de colores']);
    await page.locator('#rc-q').fill('');
    await expect(titles(page)).toHaveCount(4);
    await expect(page).toHaveURL(/\/recuerdos\.html$/);
    expect(await page.evaluate((id) => localStorage.getItem('zs_recuerdos_aparte_' + id), me.id)).toBe('{"on":["viajes-papas"]}');

    // remembered after a reload, for this person
    await page.reload();
    await expect(page.getByRole('checkbox', { name: /Incluir viajes de los papás/ })).toBeChecked();
    await expect(titles(page)).toHaveCount(4);
    // off again: gone again
    await page.getByRole('checkbox', { name: /Incluir viajes de los papás/ }).uncheck();
    await expect(titles(page)).toHaveCount(2);
    await page.reload();
    await expect(page.getByRole('checkbox', { name: /Incluir viajes de los papás/ })).not.toBeChecked();
    await expect(titles(page)).toHaveCount(2);
    // in English
    await page.getByRole('button', { name: 'EN' }).click();
    await expect(page.getByRole('checkbox', { name: 'Include parents\' trips (2)' })).toBeVisible();
  });

  test('one person\'s choice is not another\'s on the same browser', async ({ page }) => {
    S = await site();
    await S.open(page, ANA);
    await page.getByRole('checkbox', { name: /Incluir viajes/ }).check();
    await expect(titles(page)).toHaveCount(4);
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await S.open(page, LUIS);
    await expect(page.getByRole('checkbox', { name: /Incluir viajes/ })).not.toBeChecked();
    await expect(titles(page)).toHaveCount(2);
  });

  test('a person\'s page and a link to a moment show them always', async ({ page }) => {
    S = await site();
    await S.open(page, ANA, '/recuerdos.html?persona=t%3AI2');
    await expect(page.locator('#rc-pname')).toHaveText('Pedro Ejemplo');
    await expect(page.locator('.rc-phero .rc-small').last()).toHaveText('3 recuerdos');
    await expect(titles(page)).toHaveText(['Un mercado lleno de colores', 'Paseo en bote por el lago con Pedro', 'Los papás pasean por el puerto de Lisboa']);
    await expect(page.locator('.rc-aparte')).toHaveCount(0);
    expect(await page.locator('#rc-place option').allTextContents()).toContain('Lisboa (1)');
    // a link to a moment set apart (the switch off): its sheet opens
    await page.goto('/recuerdos.html#v-cinta-01-02');
    await expect(page.locator('dialog.rc-sheet h2')).toHaveText('Los papás pasean por el puerto de Lisboa');
    await expect(page.getByRole('checkbox', { name: /Incluir viajes/ })).not.toBeChecked();
    await page.locator('dialog.rc-sheet').getByRole('button', { name: 'Cerrar' }).click();
    await expect(titles(page)).toHaveCount(2);
  });

  test('the hub\'s "Un día como hoy" follows the switch', async ({ page }) => {
    S = await site();
    await page.setViewportSize({ width: 390, height: 844 });
    await S.open(page, ANA, '/familia.html');
    const card = page.locator('a.fam-dia');
    await expect(card).toBeVisible();
    // the switch off: nothing shown within 3 days of 7 December, so this month's
    await expect(card.locator('.fam-tmeta')).toHaveText('Un mes como este · hace 32 años');
    await expect(card.locator('h2')).toHaveText('Asado de verano en el campo');
    expect(S.asked).toContain('today?date=2026-12-07');
    await page.goto('/recuerdos.html');
    await page.getByRole('checkbox', { name: /Incluir viajes/ }).check();
    await page.goto('/familia.html');
    await expect(card.locator('.fam-tmeta')).toHaveText('Un día como hoy · hace 35 años');
    await expect(card.locator('h2')).toHaveText('Los papás pasean por el puerto de Lisboa');
    expect(S.asked).toContain('today?date=2026-12-07&aparte=viajes-papas');
    // and it opens there, the switch on or not
    await card.click();
    await expect(page.locator('dialog.rc-sheet h2')).toHaveText('Los papás pasean por el puerto de Lisboa');
  });

  test('a phone 360 px wide: the switch fits, a big target, a visible focus', async ({ page }) => {
    S = await site();
    await page.setViewportSize({ width: 360, height: 780 });
    await S.open(page, ANA);
    const label = page.locator('label.rc-apart');
    await expect(label).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    const box = await label.boundingBox();
    expect(box && box.height).toBeGreaterThanOrEqual(44);
    expect(box && box.x + box.width).toBeLessThanOrEqual(360);
    // the switch sits between the search box and the filters
    const q = await page.locator('#rc-q').boundingBox(), f = await page.locator('#rc-filters').boundingBox();
    expect(box && q && box.y).toBeGreaterThan((q?.y || 0) + (q?.height || 0) - 1);
    expect(box && f && box.y + box.height).toBeLessThanOrEqual((f?.y || 0) + 1);
    await shot(page, 'aparte-phone-off.png');
    // the keyboard reaches it and Space turns it on
    await page.locator('#rc-q').focus();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('checkbox', { name: /Incluir viajes/ })).toBeFocused();
    await page.keyboard.press('Space');
    await expect(page.getByRole('checkbox', { name: /Incluir viajes/ })).toBeChecked();
    await expect(titles(page)).toHaveCount(4);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    await page.locator('.rc-card').first().evaluate(e => e.scrollIntoView({ block: 'end' }));
    await page.evaluate(() => window.scrollTo(0, 0));
    await shot(page, 'aparte-phone-on.png');
  });
});
