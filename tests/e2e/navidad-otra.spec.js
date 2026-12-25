// @ts-check
// Navidad's other celebrations in a browser: another lunch the family goes to,
// its own tab in navidad.html, where the family splits the organizers' list
// (things to bring, tasks) among itself. The page is the real file with the
// tags the family server writes into it; its /api/... calls go to the real
// handler on 127.0.0.1 over a temporary folder, with Cloudflare Access played
// by tests/helpers/fake-access.js. Nothing reaches a real server, and the
// fonts are not fetched. Every person, email, place, item and task is invented.
//
// NAVIDAD_SHOTS=<folder> also saves two screenshots there (for a PR).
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
const PAGE = fs.readFileSync(path.join(REPO, 'navidad.html'), 'utf8');
const ADMIN = 'organiza@example.com';
const DAD = 'pedro.prueba@example.com';    // Pedro (T2)
const MOM = 'lola.ejemplo@example.com';    // Lola (T3)
const SHOTS = process.env.NAVIDAD_SHOTS || '';
const NOW = new Date('2026-12-05T18:00:00Z');
const key = FA.makeKey('nav-otra-e2e');

const TREE = {
  v: 1, imp: null, cfg: { map: {} },
  P: {
    T1: { g: 'Ana', s: 'Prueba', e: [['BIRT', '10 JAN 1950']] },
    T2: { g: 'Pedro', s: 'Prueba', e: [['BIRT', '4 MAR 1980']] },
    T3: { g: 'Lola', s: 'Ejemplo', e: [['BIRT', '4 JUL 1985']] },
    T4: { g: 'Diego', s: 'Muestra', e: [['BIRT', '1 MAY 1990']] }
  },
  F: {}
};

/** @type {any} */ let jwks;
test.beforeAll(async () => { jwks = await FA.jwksServer([key]); });
test.afterAll(async () => { await new Promise(r => jwks.server.close(r)); });

async function shot(page, name) {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: path.join(SHOTS, name), fullPage: true });
}

async function site({ withOther = true } = {}) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'navidad-otra-e2e-'));
  const dir = path.join(dataDir, '_household');
  fs.mkdirSync(dir, { recursive: true });
  const d = zlib.gzipSync(Buffer.from(JSON.stringify(TREE))).toString('base64');
  fs.writeFileSync(path.join(dir, 'family_tree_1.json'), JSON.stringify({ i: 1, ts: 7, d }));
  fs.writeFileSync(path.join(dir, 'family_tree.json'), JSON.stringify({ v: 2, ts: 7, parts: 1, enc: 'gzip64', len: d.length, people: 4 }));
  const verifier = access.createVerifier({ team: FA.TEAM, aud: FA.AUD, certsUrl: jwks.url });
  const server = http.createServer(FS.createHandler({ openDoor: true, dataDir, rootDir: REPO, verifier, admins: [ADMIN], log: () => {}, now: () => NOW }));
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
  await call('PUT', '/api/family/config', ADMIN, { apps: { navidad: true } });
  const ids = {};
  for (const [k, body] of Object.entries({
    ana: { treeId: 'T1' }, pedro: { treeId: 'T2', email: DAD }, lola: { treeId: 'T3', email: MOM }, diego: { treeId: 'T4' },
    nina: { name: 'Nina Visita', guest: true }
  })) ids[k] = (await call('POST', '/api/family/members', ADMIN, body)).body.id;
  for (const e of [DAD, MOM]) await call('GET', '/api/me', e);
  const N = '/api/family/navidad/2026';
  await call('PUT', N + '/settings', ADMIN, { title: 'Navidad en casa de los abuelos', date: '2026-12-24', time: '13:00', place: 'Casa de los abuelos' });
  await call('POST', N + '/bring', ADMIN, { text: 'Ensaladas' });
  let O = null;
  if (withOther) {
    const r = await call('POST', N + '/others', ADMIN, { title: 'Campo', date: '2026-12-25', time: '13:30', place: 'Parcela Los Robles', note: 'Cada familia lleva sus sillas.' });
    O = r.body.others[0].id;
    await call('POST', N + '/others/' + O + '/import', ADMIN, {
      bring: [
        { group: 'Almuerzo', text: 'Pernil', qty: '8 kg', note: '' },
        { group: 'Almuerzo', text: 'Ensalada surtida', qty: '2 fuentes', note: '' },
        { group: 'Postres', text: 'Fruta picada', qty: '3 fuentes', note: 'sin azúcar' },
        { group: 'Bebestibles', text: 'Jugo', qty: '10 litros', note: '' }
      ],
      tasks: [
        { when: 'antes', text: 'Armar los toldos', note: '', everyone: false },
        { when: 'durante', text: 'Cuidar la piscina (turno 1)', note: '', everyone: false },
        { when: 'despues', text: 'Lavar la loza', note: '', everyone: true }
      ]
    });
    const doc = JSON.parse(fs.readFileSync(path.join(dataDir, '_navidad', '2026.json'), 'utf8'));
    await call('PUT', N + '/others/' + O + '/bring/' + doc.others[0].bring[3].id, ADMIN, { by: ids.diego });
  }
  return {
    dataDir, ids, O, call,
    other: () => JSON.parse(fs.readFileSync(path.join(dataDir, '_navidad', '2026.json'), 'utf8')).others[0],
    close: async () => { await new Promise(r => server.close(r)); fs.rmSync(dataDir, { recursive: true, force: true }); },
    async open(page, as, url = '/navidad.html') {
      await page.route(/tail57521e\.ts\.net/, r => r.abort());
      await page.route(/(^https?:\/\/)?([^/]*\.)?(google|googleapis|gstatic)\.com/, r => r.abort());
      await page.clock.setFixedTime(NOW);
      const me = (await call('GET', '/api/me', as)).body;
      const tags = { id: me.id, name: me.name, named: me.named, lang: me.lang, isAdmin: me.isAdmin, treeId: me.treeId };
      await page.route('**/navidad.html*', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: FS.injectPage(PAGE, tags) }));
      await page.route('**/api/**', async (route) => {
        const req = route.request(), u = new URL(req.url());
        const headers = { 'cf-access-jwt-assertion': FA.sign(key, { email: as }) };
        const ct = req.headers()['content-type'];
        if (ct) headers['content-type'] = ct;
        // a beacon still on its way when the test ends finds the stand-in closed: drop it
        let r;
        try { r = await fetch(base + u.pathname + u.search, { method: req.method(), headers, body: req.postDataBuffer() || undefined }); } catch (e) { return route.abort().catch(() => {}); }
        return route.fulfill({ status: r.status, contentType: r.headers.get('content-type') || 'application/json', body: Buffer.from(await r.arrayBuffer()) });
      });
      await page.goto(url);
      return me;
    }
  };
}

test.describe('Navidad: another celebration', () => {
  /** @type {any} */ let S;
  test.afterEach(async () => { if (S) await S.close(); S = null; });

  test('the tab is there only while a celebration exists, named by its title', async ({ page }) => {
    S = await site({ withOther: false });
    await S.open(page, DAD);
    await expect(page.locator('.nav-tabs button')).toHaveText(['Reparto', 'Guion', 'Ensayar', 'El día']);
    const r = await S.call('POST', '/api/family/navidad/2026/others', ADMIN, { title: 'Campo' });
    await page.reload();
    await expect(page.locator('.nav-tabs button')).toHaveText(['Reparto', 'Guion', 'Ensayar', 'El día', 'Campo']);
    await page.getByRole('button', { name: 'Campo' }).click();
    await expect(page.getByRole('heading', { level: 2, name: 'Campo' })).toBeVisible();
    await expect(page.locator('.nav-oshare')).toContainText('Todavía no hay lista');
    // the family's own Christmas is untouched
    await page.getByRole('button', { name: 'El día' }).click();
    await expect(page.locator('.nav-bitem', { hasText: 'Ensaladas' })).toBeVisible();
    // removed: the tab goes
    await S.call('DELETE', '/api/family/navidad/2026/others/' + r.body.others[0].id, ADMIN);
    await page.reload();
    await expect(page.locator('.nav-tabs button')).toHaveText(['Reparto', 'Guion', 'Ensayar', 'El día']);
  });

  test('at phone width a member claims an item and a task; the summary by person and "Faltan" follow', async ({ page }) => {
    S = await site();
    await page.setViewportSize({ width: 360, height: 800 });
    await S.open(page, DAD, '/navidad.html?tab=otra');
    await expect(page.locator('.nav-tabs [aria-current="page"]')).toHaveText('Campo');
    // the tab row scrolls on a phone; the open tab is in sight
    const tb = await page.locator('.nav-tabs [aria-current="page"]').boundingBox();
    expect(tb && tb.x >= 0 && tb.x + tb.width <= 360).toBe(true);
    await expect(page.locator('.nav-oinfo')).toContainText('viernes 25 de diciembre · 13:30');
    await expect(page.locator('.nav-oinfo')).toContainText('Parcela Los Robles');
    await expect(page.locator('.nav-oinfo')).toContainText('Cada familia lleva sus sillas.');
    await expect(page.locator('.nav-obring .nav-ogroup')).toHaveText(['Almuerzo', 'Postres', 'Bebestibles']);
    await expect(page.locator('.nav-otasks .nav-ogroup')).toHaveText(['Antes', 'Durante', 'Después']);
    await expect(page.locator('.nav-opend')).toHaveText('Faltan 5');
    await expect(page.locator('.nav-oppl li')).toHaveText(['Diego: Jugo']);
    const jugo = page.locator('.nav-orow', { hasText: 'Jugo' });
    await expect(jugo.locator('.nav-bwho')).toHaveText('Lo lleva Diego');
    await expect(jugo.getByRole('button')).toHaveCount(0);
    await expect(page.locator('.nav-orow', { hasText: 'Lavar la loza' }).locator('.nav-bwho')).toHaveText('Todos');
    await expect(page.locator('.nav-orow', { hasText: 'Lavar la loza' }).getByRole('button')).toHaveCount(0);
    // no admin tools for a member
    await expect(page.locator('[data-oby]')).toHaveCount(0);
    await expect(page.getByText('Importar lista')).toHaveCount(0);
    // claim an item
    const pernil = page.locator('.nav-orow', { hasText: 'Pernil' });
    await expect(pernil.locator('.nav-qty')).toHaveText('8 kg');
    await expect(pernil.locator('.nav-bwho')).toHaveText('Nadie todavía');
    await pernil.getByRole('button', { name: 'Lo llevo yo' }).click();
    await expect(pernil.locator('.nav-bwho')).toHaveText('Lo llevas tú');
    await expect(page.locator('.nav-opend')).toHaveText('Faltan 4');
    // and a task
    const piscina = page.locator('.nav-orow', { hasText: 'Cuidar la piscina' });
    await piscina.getByRole('button', { name: 'Lo hago yo' }).click();
    await expect(piscina.locator('.nav-bwho')).toHaveText('Lo haces tú');
    await expect(page.locator('.nav-opend')).toHaveText('Faltan 3');
    await expect(page.locator('.nav-oppl li')).toHaveText(['Tú: Pernil, Cuidar la piscina (turno 1)', 'Diego: Jugo']);
    const o = S.other();
    expect(o.bring.find(b => b.text === 'Pernil').by).toBe(S.ids.pedro);
    expect(o.tasks.find(t => t.text.startsWith('Cuidar')).by).toBe(S.ids.pedro);
    // nothing wider than the phone
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    await shot(page, '1-otra-member-360.png');
    // someone else sees it as Pedro's, and cannot take it
    const mom = await page.context().browser().newPage({ viewport: { width: 360, height: 800 } });
    await S.open(mom, MOM, '/navidad.html?tab=otra');
    await expect(mom.locator('.nav-orow', { hasText: 'Pernil' }).locator('.nav-bwho')).toHaveText('Lo lleva Pedro');
    await expect(mom.locator('.nav-oppl li').first()).toHaveText('Pedro: Pernil, Cuidar la piscina (turno 1)');
    await mom.close();
    // let go
    await pernil.getByRole('button', { name: 'Ya no lo llevo' }).click();
    await expect(pernil.locator('.nav-bwho')).toHaveText('Nadie todavía');
    await expect(page.locator('.nav-opend')).toHaveText('Faltan 4');
    // English
    await page.getByRole('button', { name: 'EN', exact: true }).click();
    await expect(page.locator('.nav-opend')).toHaveText('4 still free');
    await expect(piscina.locator('.nav-bwho')).toHaveText('You do it');
  });

  test('the admin adds a celebration from Ajustes, imports a pasted list with a preview, and assigns', async ({ page }) => {
    S = await site({ withOther: false });
    await page.setViewportSize({ width: 360, height: 800 });
    await S.open(page, ADMIN);
    await page.getByRole('button', { name: 'Ajustes' }).click();
    await page.getByRole('button', { name: 'Agregar celebración' }).click();
    const f = page.locator('[data-form="other"]');
    await f.getByLabel('Nombre (es el de la pestaña)').fill('Campo');
    await f.getByLabel('Lugar').fill('Parcela Los Robles');
    await f.getByRole('button', { name: 'Agregar celebración' }).click();
    await expect(page.locator('.nav-msg')).toHaveText('Celebración agregada: Campo');
    await expect(page.locator('.nav-tabs [aria-current="page"]')).toHaveText('Campo');
    // import the things to bring, pasted from a sheet (tabs), with a preview first
    await page.locator('.nav-oimp summary').click();
    await page.getByLabel('Lista pegada').fill('Grupo\tQué\tCantidad\nAlmuerzo\tPernil\t8 kg\n\tPapas\t5 kg\tpeladas\n\nPostres\tFruta picada\t3 fuentes\n');
    await page.getByRole('button', { name: 'Ver cómo queda' }).click();
    await expect(page.locator('.nav-iprev p').first()).toHaveText('3 líneas listas para agregar');
    await expect(page.locator('.nav-iprev li')).toHaveText(['Almuerzo Pernil 8 kg', 'Almuerzo Papas 5 kg peladas', 'Postres Fruta picada 3 fuentes']);
    expect(S.other().bring).toEqual([]);              // nothing saved before "Agregar"
    await page.getByRole('button', { name: 'Agregar 3' }).click();
    await expect(page.locator('.nav-msg')).toHaveText('3 líneas agregadas.');
    expect(S.other().bring.map(b => [b.group, b.text, b.qty])).toEqual([['Almuerzo', 'Pernil', '8 kg'], ['Almuerzo', 'Papas', '5 kg'], ['Postres', 'Fruta picada', '3 fuentes']]);
    // then the tasks, with pipes, a moment heading and TODOS
    await page.locator('.nav-oimp summary').click();
    await page.getByRole('button', { name: 'Qué hacemos', exact: true }).click();
    await page.getByLabel('Lista pegada').fill('ANTES\nArmar los toldos\nDURANTE | Cuidar la piscina (turno 1)\nDESPUÉS | Lavar la loza | TODOS');
    await page.getByRole('button', { name: 'Ver cómo queda' }).click();
    await expect(page.locator('.nav-iprev li')).toHaveText(['Antes Armar los toldos', 'Durante Cuidar la piscina (turno 1)', 'Después Lavar la loza Todos']);
    await page.getByRole('button', { name: 'Agregar 3' }).click();
    await expect(page.locator('.nav-msg')).toHaveText('3 líneas agregadas.');
    expect(S.other().tasks.map(t => [t.when, t.text, t.everyone])).toEqual([['antes', 'Armar los toldos', false], ['durante', 'Cuidar la piscina (turno 1)', false], ['despues', 'Lavar la loza', true]]);
    await expect(page.locator('.nav-opend')).toHaveText('Faltan 5');
    // assign: a guest brings the fruit; a task for everyone
    const fruta = page.locator('.nav-orow', { hasText: 'Fruta picada' });
    await fruta.getByLabel('Quién lo lleva').selectOption({ label: 'Nina Visita · invitado' });
    await expect(page.locator('.nav-msg')).toHaveText('Lo lleva Nina.');
    await expect(fruta.locator('.nav-bwho')).toContainText('Lo lleva Nina');
    const toldos = page.locator('.nav-orow', { hasText: 'Armar los toldos' });
    await toldos.getByLabel('Quién lo hace').selectOption({ label: 'Todos' });
    await expect(toldos.locator('.nav-bwho')).toHaveText('Todos');
    await expect(page.locator('.nav-opend')).toHaveText('Faltan 3');
    await expect(page.locator('.nav-oppl li')).toHaveText(['Nina: Fruta picada']);
    // edit one in place
    await page.locator('.nav-orow', { hasText: 'Papas' }).getByRole('button', { name: 'Editar' }).click();
    const fi = page.locator('[data-form="oitem"]');
    await fi.getByLabel('Cantidad').fill('6 kg');
    await fi.getByRole('button', { name: 'Guardar' }).click();
    await expect(page.locator('.nav-orow', { hasText: 'Papas' }).locator('.nav-qty')).toHaveText('6 kg');
    // add one by hand
    await page.getByRole('button', { name: 'Agregar algo que llevar' }).click();
    await fi.getByLabel('Grupo').fill('Bebestibles');
    await fi.getByLabel('Qué', { exact: true }).fill('Hielo');
    await fi.getByLabel('Cantidad').fill('4 bolsas');
    await fi.getByRole('button', { name: 'Guardar' }).click();
    await expect(page.locator('.nav-obring .nav-ogroup')).toHaveText(['Almuerzo', 'Postres', 'Bebestibles']);
    expect(S.other().bring.find(b => b.text === 'Hielo')).toMatchObject({ group: 'Bebestibles', qty: '4 bolsas', by: null });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    await shot(page, '2-otra-admin-360.png');
    // remove an item, after a confirmation
    await page.locator('.nav-orow', { hasText: 'Hielo' }).getByRole('button', { name: 'Quitar' }).click();
    await page.getByRole('button', { name: 'Sí, quitar' }).click();
    await expect(page.locator('.nav-orow', { hasText: 'Hielo' })).toHaveCount(0);
  });
});
