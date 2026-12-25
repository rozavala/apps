// @ts-check
// Recuerdos' "Mapa" in a browser, at 360 px: reached from the top of
// Recuerdos; the Chile and world framings drawn from the bundled outlines
// (and nothing asked of any other host); dots with their counts, merged when
// close and parted by zooming; a dot's sheet (its memories newest or oldest
// first, "Ver todos en la línea de tiempo" -> ?sitio=); the decades and the
// person filters; the moments set apart following the switch; the list of
// places under the map, by region and country; the keys; and an admin's
// "Lugares sin ubicar" (a new spot from pasted coordinates, an existing spot,
// a spot changed and deleted). The pages are the real files with the tags the
// family server writes into them; /api/... goes to the real handler on
// 127.0.0.1 over a temporary folder (Cloudflare Access played by
// tests/helpers/fake-access.js). Every town, person and memory is invented.
//
// MAPA_SHOTS=<folder> also saves 360 px screenshots there (for a PR).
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
const ADMIN = 'organiza@example.com';
const ANA = 'ana.prueba@example.com';
const SHOTS = process.env.MAPA_SHOTS || '';
const NOW = new Date('2026-12-07T20:00:00Z');
const key = FA.makeKey('mapa-e2e');

const TREE = { v: 1, imp: null, cfg: { map: {} }, P: { I1: { g: 'Ana', s: 'Prueba', e: [] }, I2: { g: 'Pedro', s: 'Ejemplo', e: [] } }, F: {} };
const seg = (id, y, place, title, o = {}) => Object.assign({ id, start: 0, end: 60, date: y ? { y, m: 1, d: 10 } : undefined, place, title, summary: title + '.', people: [] }, o);
const TAPE = {
  v: 1, id: 'cinta-01', title: 'Cinta 1', duration: 3000,
  segments: [
    seg('cinta-01-01', 1994, 'Villa Inventada', 'Asado en la villa', { people: [{ name: 'Ana', tree: 'I1' }] }),
    seg('cinta-01-02', 1988, 'Villa Inventada', 'La villa nevada'),
    seg('cinta-01-03', 2003, 'Cerro Vecino', 'Subida al cerro', { people: [{ name: 'Pedro', tree: 'I2' }] }),
    seg('cinta-01-04', 1987, 'Viaje por Pueblo Norte y Caleta Sur', 'Un viaje por dos pueblos', { people: [{ name: 'Pedro', tree: 'I2' }] }),
    seg('cinta-01-05', 1991, 'Puerto Lejano', 'Los papás en el puerto', { aparte: 'viajes-papas' }),
    seg('cinta-01-06', 2009, 'Bahía Remota', 'Una bahía lejos'),
    seg('cinta-01-07', 1999, 'Un lugar sin mapa', 'Sin lugar en el mapa'),
    seg('cinta-01-08', 2001, 'Un lugar sin mapa', 'Otra vez sin mapa'),
    seg('cinta-01-09', 2005, 'Lomas Altas', 'En las lomas')
  ]
};
TAPE.segments.forEach((s, i) => { s.start = i * 100; s.end = i * 100 + 60; });
const LUGARES = {
  v: 1,
  spots: [
    { id: 'villa-inventada', name: 'Villa Inventada', lat: -33.05, lng: -71.4 },
    { id: 'cerro-vecino', name: 'Cerro Vecino', lat: -33.12, lng: -71.35 },
    { id: 'pueblo-norte', name: 'Pueblo Norte', lat: -29.9, lng: -71.25 },
    { id: 'caleta-sur', name: 'Caleta Sur', lat: -41.4, lng: -73.1 },
    { id: 'puerto-lejano', name: 'Puerto Lejano', lat: 38.7, lng: -9.1 },
    { id: 'bahia-remota', name: 'Bahía Remota', lat: 44.6, lng: -124.05 },
    { id: 'sin-recuerdos', name: 'Sin recuerdos', lat: -36.8, lng: -73.0 }
  ],
  places: {
    'Villa Inventada': ['villa-inventada'], 'Cerro Vecino': ['cerro-vecino'], 'Viaje por Pueblo Norte y Caleta Sur': ['pueblo-norte', 'caleta-sur'],
    'Puerto Lejano': ['puerto-lejano'], 'Bahía Remota': ['bahia-remota']
  }
};

/** @type {any} */ let jwks;
test.beforeAll(async () => { jwks = await FA.jwksServer([key]); });
test.afterAll(async () => { await new Promise(r => jwks.server.close(r)); });

async function shot(page, name, el) {
  if (!SHOTS) return;
  await page.evaluate(async () => { await document.fonts.ready; });
  fs.mkdirSync(SHOTS, { recursive: true });
  if (el) await el.screenshot({ path: path.join(SHOTS, name) });
  else await page.screenshot({ path: path.join(SHOTS, name), fullPage: true });
}

async function site() {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mapa-e2e-'));
  const put = (rel, data) => { const f = path.join(dataDir, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, typeof data === 'string' ? data : JSON.stringify(data, null, 1)); };
  const d = zlib.gzipSync(Buffer.from(JSON.stringify(TREE))).toString('base64');
  put('_household/family_tree_1.json', JSON.stringify({ i: 1, ts: 7, d }));
  put('_household/family_tree.json', JSON.stringify({ v: 2, ts: 7, parts: 1, enc: 'gzip64', len: d.length, people: 2 }));
  put('_recuerdos/videos/cinta-01.json', TAPE);
  put('_recuerdos/lugares.json', LUGARES);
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
  const hosts = new Set(), urls = [];
  return {
    dataDir, hosts, urls,
    file: () => JSON.parse(fs.readFileSync(path.join(dataDir, '_recuerdos/lugares.json'), 'utf8')),
    close: async () => { await new Promise(r => server.close(r)); fs.rmSync(dataDir, { recursive: true, force: true }); },
    async open(page, as, url = '/recuerdos.html') {
      page.on('request', (r) => { urls.push(r.url()); try { hosts.add(new URL(r.url()).host); } catch {} });
      await page.route(/tail57521e\.ts\.net/, r => r.abort());
      await page.context().route(/^https:\/\/([a-z0-9.-]*\.)?(google|googleapis|gstatic|googleusercontent)\.com\//, r => r.abort());
      await page.clock.setFixedTime(NOW);
      const me = (await call('GET', '/api/me', as)).body;
      const tags = { id: me.id, name: me.name, named: me.named, lang: me.lang, isAdmin: me.isAdmin, treeId: me.treeId };
      await page.route('**/recuerdos.html*', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: FS.injectPage(PAGE, tags) }));
      await page.route('**/api/**', async (route) => {
        const req = route.request(), u = new URL(req.url()), h = req.headers();
        const headers = { 'cf-access-jwt-assertion': FA.sign(key, { email: as }) };
        if (h['content-type']) headers['content-type'] = h['content-type'];
        const body = req.method() === 'GET' || req.method() === 'HEAD' ? undefined : req.postDataBuffer() || undefined;
        const r = await fetch(base + u.pathname + u.search, { method: req.method(), headers, body });
        return route.fulfill({ status: r.status, headers: { 'content-type': r.headers.get('content-type') || 'application/json' }, body: Buffer.from(await r.arrayBuffer()) });
      });
      await page.goto(url);
      return me;
    }
  };
}
const dots = (page) => page.locator('#rc-mdots .rc-dot');
const labels = (page) => dots(page).evaluateAll(els => els.map(e => e.getAttribute('aria-label')).sort());
const viewBox = (page) => page.locator('#rc-msvg').evaluate(e => e.getAttribute('viewBox').split(' ').map(Number));

test.describe('Mapa', () => {
  /** @type {any} */ let S;
  test.afterEach(async () => { if (S) await S.close(); S = null; });

  test('the Chile and world framings, dots that merge and part, a spot\'s sheet, to the timeline', async ({ page }) => {
    S = await site();
    await page.setViewportSize({ width: 360, height: 780 });
    await S.open(page, ANA);
    await page.getByRole('link', { name: 'Mapa (7 lugares)' }).click();
    await expect(page).toHaveURL(/\/recuerdos\.html\?mapa=1$/);
    await expect(page.locator('h1')).toHaveText('Mapa de los recuerdos');
    await expect(page.locator('#rc-msvg path.rc-land.chl')).toHaveCount(1);
    // 5 memories in 5 places (the trip counts in both its towns; the port is set apart; Lomas Altas is not in the table)
    await expect(page.locator('#rc-count')).toHaveText('5 recuerdos en 5 lugares');
    // the villa and the hill next to it make one dot at first
    await expect.poll(() => labels(page)).toEqual(['Bahía Remota: 1 recuerdo', 'Caleta Sur: 1 recuerdo', 'Pueblo Norte: 1 recuerdo', 'Villa Inventada, Cerro Vecino: 3 recuerdos']);
    await expect(dots(page).filter({ hasText: '3' })).toHaveCount(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    await shot(page, 'mapa-chile-360.png');
    // a merged dot zooms in until its places part
    const before = await viewBox(page);
    await page.locator('.rc-dot', { hasText: '3' }).click();
    await expect.poll(async () => (await viewBox(page))[2]).toBeLessThan(before[2] / 2);
    await expect.poll(() => labels(page)).toContain('Villa Inventada: 2 recuerdos');
    // a single place's dot: its sheet, newest first, then oldest first
    await page.locator('.rc-dot[aria-label="Villa Inventada: 2 recuerdos"]').click();
    const sheet = page.locator('#rc-msheet');
    await expect(sheet).toBeVisible();
    await expect(page).toHaveURL(/#sitio-villa-inventada$/);
    await expect(sheet.locator('h2')).toHaveText('Villa Inventada');
    await expect(sheet.locator('.rc-when').first()).toHaveText('Valparaíso · Chile · 2 recuerdos');
    await expect(sheet.locator('.rc-mtitle')).toHaveText(['Asado en la villa', 'La villa nevada']);
    await expect(sheet.locator('.rc-myear')).toHaveText(['1994', '1988']);
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'mapa-lugar-360.png') });
    await sheet.getByRole('button', { name: 'Más antiguos primero' }).click();
    await expect(sheet.locator('.rc-mtitle')).toHaveText(['La villa nevada', 'Asado en la villa']);
    // a card opens the memory over the sheet; Back closes it, the sheet is still there
    await sheet.locator('a.rc-mcard').first().click();
    await expect(page.locator('#rc-sheet h2')).toHaveText('La villa nevada');
    await page.goBack();
    await expect(page.locator('#rc-sheet')).toBeHidden();
    await expect(sheet).toBeVisible();
    // members see no admin tools
    await expect(sheet.locator('.rc-madmin')).toHaveCount(0);
    // "Ver todos en la línea de tiempo": the timeline filtered to the spot
    await sheet.getByRole('link', { name: 'Ver todos en la línea de tiempo' }).click();
    await expect(page).toHaveURL(/\/recuerdos\.html\?sitio=villa-inventada$/);
    await expect(sheet).toBeHidden();
    await expect(page.locator('.rc-card .rc-title')).toHaveText(['Asado en la villa', 'La villa nevada']);
    await expect(page.locator('.rc-daychip')).toHaveText('En Villa Inventada (en el mapa)');
    await page.getByRole('button', { name: 'Quitar el lugar del mapa' }).click();
    await expect(page).toHaveURL(/\/recuerdos\.html$/);
    // the world: the bay abroad; the port only with the switch
    await page.goto('/recuerdos.html?mapa=1&marco=mundo');
    await expect(page.getByRole('button', { name: 'Mundo' })).toHaveAttribute('aria-pressed', 'true');
    // framed around the places with memories; central Chile's places are one dot from so far
    await expect.poll(() => labels(page)).toEqual(['Bahía Remota: 1 recuerdo', 'Caleta Sur: 1 recuerdo', 'Villa Inventada, Cerro Vecino, Pueblo Norte: 4 recuerdos']);
    await page.getByLabel(/Incluir viajes de los papás/).check();
    await expect.poll(() => labels(page)).toContain('Puerto Lejano: 1 recuerdo');
    await expect(page.locator('#rc-count')).toHaveText('6 recuerdos en 6 lugares');
    // "Ver todo": framed again around every place shown now, Portugal too
    const w2 = (await viewBox(page))[2];
    await page.getByRole('button', { name: 'Ver todo' }).click();
    await expect.poll(async () => (await viewBox(page))[2]).toBeGreaterThan(w2);
    await shot(page, 'mapa-mundo-360.png');
    // the outlines are bundled (this site's js/recuerdos-geo.js): no tile or map service was asked
    // anything (the web fonts every page of the site links are the only other host, as before)
    expect(S.urls.some(u => /^http:\/\/127\.0\.0\.1:\d+\/js\/recuerdos-geo\.js\?v=\d+$/.test(u))).toBe(true);
    expect([...S.hosts].filter(h => !/^127\.0\.0\.1(:\d+)?$/.test(h) && !/^fonts\.(googleapis|gstatic)\.com$/.test(h))).toEqual([]);
  });

  test('the decades and the person filters; the list of places by region; zoom by buttons and keys', async ({ page }) => {
    S = await site();
    await page.setViewportSize({ width: 360, height: 780 });
    await S.open(page, ANA, '/recuerdos.html?mapa=1');
    await expect(dots(page)).toHaveCount(4);
    // the list under the map: Chile's regions north to south, then the countries
    await expect(page.locator('.rc-mgh')).toHaveText(['Chile · Coquimbo', 'Chile · Valparaíso', 'Chile · Los Lagos', 'Estados Unidos']);
    await expect(page.locator('.rc-mspot')).toHaveText(['Pueblo Norte1 recuerdo', 'Villa Inventada2 recuerdos', 'Cerro Vecino1 recuerdo', 'Caleta Sur1 recuerdo', 'Bahía Remota1 recuerdo']);
    // the list opens the same sheet
    await page.locator('.rc-mspot', { hasText: 'Cerro Vecino' }).click();
    await expect(page.locator('#rc-msheet h2')).toHaveText('Cerro Vecino');
    await page.keyboard.press('Escape');
    await expect(page.locator('#rc-msheet')).toBeHidden();
    await expect(page).toHaveURL(/\?mapa=1$/);
    // decades: the 1980s
    await page.locator('#rc-mfrom').selectOption('1980');
    await page.locator('#rc-mto').selectOption('1980');
    await expect(page).toHaveURL(/\?mapa=1&desde=1980&hasta=1980$/);
    await expect(page.locator('#rc-count')).toHaveText('2 recuerdos en 3 lugares');
    await expect(page.locator('.rc-mspot')).toHaveText(['Pueblo Norte1 recuerdo', 'Villa Inventada1 recuerdo', 'Caleta Sur1 recuerdo']);
    // ¿Dónde aparece…?
    await page.getByRole('button', { name: 'Quitar filtros' }).click();
    await page.locator('#rc-mperson').selectOption({ label: 'Pedro Ejemplo (2)' });
    await expect(page).toHaveURL(/\?mapa=1&persona=t%3AI2$/);
    await expect(page.locator('.rc-mspot')).toHaveText(['Pueblo Norte1 recuerdo', 'Cerro Vecino1 recuerdo', 'Caleta Sur1 recuerdo']);
    // zoom: the buttons, then the keys on the map
    const w0 = (await viewBox(page))[2];
    await page.getByRole('button', { name: 'Acercar' }).click();
    await expect.poll(async () => (await viewBox(page))[2]).toBeLessThan(w0 * 0.7);
    await page.getByRole('button', { name: 'Ver todo' }).click();
    await expect.poll(async () => Math.round((await viewBox(page))[2])).toBe(Math.round(w0));
    await page.locator('#rc-msvg').focus();
    await page.keyboard.press('+');
    await expect.poll(async () => (await viewBox(page))[2]).toBeLessThan(w0 * 0.7);
    const x0 = (await viewBox(page))[0];
    await page.keyboard.press('ArrowRight');
    await expect.poll(async () => (await viewBox(page))[0]).toBeGreaterThan(x0);
    await page.keyboard.press('0');
    // Tab reaches a dot; Enter opens it
    await page.keyboard.press('Tab');
    await expect(page.locator('.rc-dot:focus')).toHaveCount(1);
    const name = await page.locator('.rc-dot:focus').getAttribute('aria-label');
    expect(name).toBe('Pueblo Norte: 1 recuerdo');
    await page.keyboard.press('Enter');
    await expect(page.locator('#rc-msheet h2')).toHaveText('Pueblo Norte');
    // the wheel zooms too
    await page.keyboard.press('Escape');
    const w1 = (await viewBox(page))[2];
    const box = await page.locator('#rc-msvg').boundingBox();
    await page.mouse.move((box?.x || 0) + 150, (box?.y || 0) + 200);
    await page.mouse.wheel(0, -400);
    await expect.poll(async () => (await viewBox(page))[2]).toBeLessThan(w1);
  });

  test('admins: "Lugares sin ubicar", a new spot from pasted coordinates, an existing spot, a spot changed and deleted', async ({ page }) => {
    S = await site();
    await page.setViewportSize({ width: 360, height: 780 });
    await S.open(page, ADMIN, '/recuerdos.html?mapa=1');
    const adm = page.locator('#rc-madm');
    await expect(adm.locator('summary')).toHaveText('Lugares sin ubicar (2)');
    await adm.locator('summary').click();
    await expect(adm.locator('.rc-munt')).toHaveText(['Un lugar sin mapa 2 recuerdos', 'Lomas Altas 1 recuerdo']);
    await expect(adm).toContainText('Usa la comuna o el pueblo, no la dirección');
    // the admins' list also has the spot no memory is in, with 0
    await expect(page.locator('.rc-mspot', { hasText: 'Sin recuerdos' })).toHaveText('Sin recuerdos0 recuerdos');
    await shot(page, 'mapa-sin-ubicar-360.png', adm);
    // a new spot: bad coordinates are said, then good ones
    await adm.getByRole('button', { name: 'Ubicar: Un lugar sin mapa' }).click();
    await page.locator('#rc-mnname').fill('Pueblo Nuevo');
    await page.locator('#rc-mncoords').fill('-33.45, -200');
    await page.getByRole('button', { name: 'Crear y ubicar' }).click();
    await expect(adm.locator('.fam-msg.err')).toContainText('Las coordenadas son dos números');
    await page.locator('#rc-mncoords').fill('-35.43, -71.67');
    await page.getByRole('button', { name: 'Crear y ubicar' }).click();
    await expect(adm.locator('summary')).toHaveText('Lugares sin ubicar (1)');
    await expect(adm.locator('.fam-msg')).toHaveText('«Un lugar sin mapa» está en el mapa.');
    expect(S.file().spots.find(s => s.id === 'pueblo-nuevo')).toEqual({ id: 'pueblo-nuevo', name: 'Pueblo Nuevo', lat: -35.43, lng: -71.67 });
    expect(S.file().places['Un lugar sin mapa']).toEqual(['pueblo-nuevo']);
    await expect(page.locator('.rc-mspot', { hasText: 'Pueblo Nuevo' })).toHaveText('Pueblo Nuevo2 recuerdos');
    await expect(page.locator('.rc-mgh')).toContainText(['Chile · Maule']);
    // an existing spot, searched by name
    await adm.getByRole('button', { name: 'Ubicar: Lomas Altas' }).click();
    await page.locator('#rc-mq').fill('cerro');
    await adm.locator('.rc-mfound').getByRole('button', { name: /Cerro Vecino/ }).click();
    await expect(adm.locator('.rc-mpicked')).toHaveText('Cerro Vecino ×');
    await adm.getByRole('button', { name: 'Guardar' }).click();
    await expect(adm.locator('summary')).toHaveText('Lugares sin ubicar (0)');
    expect(S.file().places['Lomas Altas']).toEqual(['cerro-vecino']);
    await expect(page.locator('.rc-mspot', { hasText: 'Cerro Vecino' })).toHaveText('Cerro Vecino2 recuerdos');
    // a spot's sheet: its texts, its name and coordinates changed, then deleted
    await page.locator('.rc-mspot', { hasText: 'Cerro Vecino' }).click();
    const sheet = page.locator('#rc-msheet');
    await expect(sheet.locator('.rc-mtexts li > span')).toHaveText(['Cerro Vecino', 'Lomas Altas']);
    await sheet.getByRole('button', { name: 'Cambiar nombre o coordenadas' }).click();
    await page.locator('#rc-mename').fill('Cerro Vecino Alto');
    await page.locator('#rc-mecoords').fill('33.2 S, 71.3 O');
    await sheet.getByRole('button', { name: 'Guardar' }).click();
    await expect(sheet.locator('h2')).toHaveText('Cerro Vecino Alto');
    expect(S.file().spots.find(s => s.id === 'cerro-vecino')).toEqual({ id: 'cerro-vecino', name: 'Cerro Vecino Alto', lat: -33.2, lng: -71.3 });
    await sheet.locator('.rc-mtexts li', { hasText: 'Lomas Altas' }).getByRole('button', { name: 'Quitar' }).click();
    await expect(sheet.locator('.rc-mtexts li > span')).toHaveText(['Cerro Vecino']);
    page.once('dialog', d => d.accept());
    await sheet.getByRole('button', { name: 'Borrar el lugar' }).click();
    await expect(sheet).toBeHidden();
    expect(S.file().spots.some(s => s.id === 'cerro-vecino')).toBe(false);
    expect('Cerro Vecino' in S.file().places).toBe(false);
    await expect(adm.locator('summary')).toHaveText('Lugares sin ubicar (2)');
  });
});
