// @ts-check
// Navidad, the family's Christmas play and lunch (navidad.html on
// apps.rozavala.com), in a browser. The page is the real file with the two
// tags the family server writes into it (vps/family-site.js injectPage), and
// its /api/... calls are answered by a stand-in for the site: the real handler
// on 127.0.0.1 over a temporary folder, with Cloudflare Access played by
// tests/helpers/fake-access.js. Nothing reaches a real server. Every person,
// email, date of birth, role and line (the little nativity script too) is
// invented.
//
// NAVIDAD_SHOTS=<folder> also saves screenshots of the cast, practice, the
// day and the hub card there (for a PR); without it nothing is written.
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
const HUB = fs.readFileSync(path.join(REPO, 'familia.html'), 'utf8');
const ADMIN = 'organiza@example.com';
const DAD = 'pedro.prueba@example.com';    // Pedro (T2): Sofía (T3) and Bruno (T4)
const MOM = 'lola.ejemplo@example.com';    // Lola (T5): Tomás (T6) and Inés (T7)
const SHOTS = process.env.NAVIDAD_SHOTS || '';
const NOW = new Date('2026-12-05T18:00:00Z');
const key = FA.makeKey('nav-e2e');

const TREE = {
  v: 1, imp: null, cfg: { map: {} },
  P: {
    T1: { g: 'Ana', s: 'Prueba', e: [['BIRT', '10 JAN 1950']] },
    T2: { g: 'Pedro', s: 'Prueba', e: [['BIRT', '4 MAR 1980']], fs: ['F2'] },
    T3: { g: 'Sofía', s: 'Prueba', e: [['BIRT', '12 JUN 2017']], fc: ['F2'] },
    T4: { g: 'Bruno', s: 'Prueba', e: [['BIRT', '1 MAR 2020']], fc: ['F2'] },
    T5: { g: 'Lola', s: 'Ejemplo', e: [['BIRT', '4 JUL 1985']], fs: ['F3'] },
    T6: { g: 'Tomás', s: 'Ejemplo', e: [['BIRT', '2 FEB 2016']], fc: ['F3'] },
    T7: { g: 'Inés', s: 'Ejemplo', e: [['BIRT', '9 SEP 2019']], fc: ['F3'] },
    T8: { g: 'Diego', s: 'Muestra', e: [['BIRT', '1 MAY 1990']] },
    T9: { g: 'Carmen', s: 'Muestra', e: [['BIRT', '3 AUG 1988']] }
  },
  F: { F2: { h: 'T2', c: ['T3', 'T4'] }, F3: { w: 'T5', c: ['T6', 'T7'] } }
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

// The stand-in site: members, the day, the cast, a short invented script, a bring list.
async function site() {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'navidad-e2e-'));
  const dir = path.join(dataDir, '_household');
  fs.mkdirSync(dir, { recursive: true });
  const d = zlib.gzipSync(Buffer.from(JSON.stringify(TREE))).toString('base64');
  fs.writeFileSync(path.join(dir, 'family_tree_1.json'), JSON.stringify({ i: 1, ts: 7, d }));
  fs.writeFileSync(path.join(dir, 'family_tree.json'), JSON.stringify({ v: 2, ts: 7, parts: 1, enc: 'gzip64', len: d.length, people: 9 }));
  const verifier = access.createVerifier({ team: FA.TEAM, aud: FA.AUD, certsUrl: jwks.url });
  const server = http.createServer(FS.createHandler({ dataDir, rootDir: REPO, verifier, admins: [ADMIN], log: () => {}, now: () => NOW }));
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
    ana: { treeId: 'T1' }, pedro: { treeId: 'T2', email: DAD }, sofia: { treeId: 'T3' }, bruno: { treeId: 'T4' },
    lola: { treeId: 'T5', email: MOM }, tomas: { treeId: 'T6' }, ines: { treeId: 'T7' }, diego: { treeId: 'T8' }, carmen: { treeId: 'T9' }
  })) ids[k] = (await call('POST', '/api/family/members', ADMIN, body)).body.id;
  for (const e of [DAD, MOM]) await call('GET', '/api/me', e);
  const N = '/api/family/navidad/2026';
  await call('PUT', N + '/settings', ADMIN, {
    title: 'Navidad en casa de los abuelos', date: '2026-12-24', time: '13:00', place: 'Casa de los abuelos', mapUrl: 'https://maps.example.com/abuelos',
    program: [{ time: '12:00', text: 'Llegada y disfraces' }, { time: '13:00', text: 'El pesebre viviente' }, { time: '14:00', text: 'Almuerzo' }]
  });
  const R = {};
  for (const [k, body] of Object.entries({
    maria: { name: 'María', group: 'familia', art: 'maria', member: ids.sofia, costume: [{ text: 'velo azul' }, { text: 'túnica blanca' }] },
    jose: { name: 'José', group: 'familia', art: 'jose', member: ids.tomas, costume: [{ text: 'bastón' }, { text: 'barba' }] },
    bebe: { name: 'Niño Jesús', group: 'familia', art: 'bebe', member: null, costume: [{ text: 'manta' }] },
    rey1: { name: 'Rey Melchor', group: 'reyes', art: 'rey', member: ids.bruno, costume: [{ text: 'corona' }, { text: 'capa roja' }, { text: 'regalo' }] },
    rey2: { name: 'Rey Gaspar', group: 'reyes', art: 'rey', member: ids.carmen, costume: [{ text: 'corona' }] },
    angel: { name: 'Ángel', group: 'angeles', art: 'angel', member: ids.ines, costume: [{ text: 'alas' }, { text: 'aureola' }] },
    pastor: { name: 'Pastor 1', group: 'pastores', art: 'pastor', member: null, costume: [{ text: 'bastón' }] },
    oveja: { name: 'Oveja', group: 'animales', art: 'oveja', member: null, costume: [] },
    burro: { name: 'Burro', group: 'animales', art: 'burro', member: null, costume: [] },
    posadero: { name: 'Posadero', group: 'posaderos', art: 'posadero', member: ids.diego, costume: [{ text: 'delantal' }] },
    narra: { name: 'Narradora', group: 'otros', art: 'narrador', member: ids.lola, costume: [] }
  })) {
    const r = await call('POST', N + '/roles', ADMIN, body);
    R[k] = r.body.roles[r.body.roles.length - 1].id;
  }
  const L = {};
  for (const [k, body] of Object.entries({
    s1: { type: 'scene', text: 'Escena 1: Camino a Belén' },
    d1: { type: 'stage', text: 'María y José llegan a la posada.' },
    l1: { type: 'line', roles: [R.narra], text: 'Hace mucho tiempo, en un pueblo pequeño…' },
    l2: { type: 'line', roles: [R.jose], text: 'Buenas noches. ¿Tiene un lugar para dormir?' },
    l3: { type: 'line', roles: [R.posadero], text: 'No hay lugar, pero tengo un establo.' },
    l4: { type: 'line', roles: [R.maria], text: 'Gracias, ahí estaremos bien.' },
    s2: { type: 'scene', text: 'Escena 2: Los reyes' },
    l5: { type: 'line', roles: [R.rey1], text: 'Seguimos la estrella desde muy lejos.' },
    l6: { type: 'line', groups: ['angeles'], label: 'Los ángeles', text: '¡Paz en la tierra!' },
    c1: { type: 'song', groups: ['familia', 'reyes'], text: 'Canción del pesebre', lyrics: 'Una canción inventada\npara probar' },
    l7: { type: 'line', roles: [R.maria, R.jose], text: 'Bienvenidos, pasen a verlo.' }
  })) {
    const r = await call('POST', N + '/script', ADMIN, body);
    L[k] = r.body.script[r.body.script.length - 1].id;
  }
  for (const text of ['Ensaladas', 'Postre', 'Hielo']) await call('POST', N + '/bring', ADMIN, { text });
  const doc0 = JSON.parse(fs.readFileSync(path.join(dataDir, '_navidad', '2026.json'), 'utf8'));
  await call('PUT', N + '/bring/' + doc0.bring[1].id, MOM, { claim: true });
  await call('PUT', N + '/costume/' + R.rey1, DAD, { items: { [doc0.roles.find(r => r.id === R.rey1).costume[0].id]: 'listo' } });
  return {
    dataDir, ids, R, L, call,
    doc: () => JSON.parse(fs.readFileSync(path.join(dataDir, '_navidad', '2026.json'), 'utf8')),
    close: async () => { await new Promise(r => server.close(r)); fs.rmSync(dataDir, { recursive: true, force: true }); },
    // a browser page signed in as `as`: the page gets the injected tags, /api/... goes to the stand-in
    async open(page, as, url = '/navidad.html') {
      await page.route(/tail57521e\.ts\.net/, r => r.abort());
      await page.clock.setFixedTime(NOW);
      const me = (await call('GET', '/api/me', as)).body;
      const tags = { id: me.id, name: me.name, named: me.named, lang: me.lang, isAdmin: me.isAdmin, treeId: me.treeId };
      await page.route('**/navidad.html*', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: FS.injectPage(PAGE, tags) }));
      await page.route('**/familia.html', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: FS.injectPage(HUB, tags) }));
      await page.route('**/api/**', async (route) => {
        const req = route.request(), u = new URL(req.url());
        const headers = { 'cf-access-jwt-assertion': FA.sign(key, { email: as }) };
        const ct = req.headers()['content-type'];
        if (ct) headers['content-type'] = ct;
        const r = await fetch(base + u.pathname + u.search, { method: req.method(), headers, body: req.postDataBuffer() || undefined });
        return route.fulfill({ status: r.status, contentType: r.headers.get('content-type') || 'application/json', body: Buffer.from(await r.arrayBuffer()) });
      });
      await page.goto(url);
      return me;
    }
  };
}

test.describe('Navidad', () => {
  /** @type {any} */ let S;
  test.beforeEach(async () => { S = await site(); });
  test.afterEach(async () => { await S.close(); });

  test("the tabs opened are noted for the organizer's Actividad: the tab's name only", async ({ page }) => {
    const seen = /** @type {any[]} */ ([]);
    page.on('request', r => { if (r.url().endsWith('/api/family/seen')) seen.push(r.postDataJSON()); });
    await S.open(page, DAD);
    await page.getByRole('button', { name: 'Guion' }).click();
    await expect.poll(() => seen.filter(b => b.k === 'tab').map(b => b.i)).toEqual(['reparto', 'guion']);
    expect(seen.every(b => b.a === 'navidad' && Object.keys(b).sort().join() === 'a,i,k')).toBe(true);
    await expect.poll(async () => {
      const d = (await S.call('GET', '/api/family/activity?range=7', ADMIN)).body;
      return (d.items.tab || []).map(t => t.id).sort();
    }).toEqual(['guion', 'reparto']);
  });

  test('the cast page at phone width: the poster\'s round cards, two to a row, nothing wider than the screen', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await S.open(page, DAD);
    await expect(page.getByRole('heading', { level: 1, name: 'Navidad en casa de los abuelos' })).toBeVisible();
    await expect(page.locator('.nav-left')).toHaveText('Faltan 19 días');
    // the poster: groups in order, one card per role with its avatar, "Nombre (edad)" and the role
    await expect(page.locator('.nav-gname')).toHaveText(['Sagrada Familia', 'Reyes Magos', 'Pastores', 'Ángeles', 'Animales', 'Posaderos', 'Otros']);
    const cards = page.locator('.nav-poster .nav-rbtn');
    await expect(cards).toHaveCount(11);
    await expect(page.locator('.nav-poster .nav-rbtn svg.nav-av')).toHaveCount(11);
    const maria = page.locator('.nav-poster .nav-rbtn', { hasText: 'María' }).first();
    await expect(maria.locator('.nav-rwho')).toHaveText('Sofía (9)');
    await expect(page.locator('.nav-poster .nav-rbtn', { hasText: 'Rey Melchor' }).locator('.nav-rwho')).toHaveText('Bruno (6)');
    await expect(page.locator('.nav-poster .nav-rbtn', { hasText: 'Rey Gaspar' }).locator('.nav-rwho')).toHaveText('Carmen');   // a grown-up: no age
    await expect(page.locator('.nav-poster .nav-rbtn', { hasText: 'Niño Jesús' }).locator('.nav-rwho')).toHaveText('Sin asignar');
    const a = await cards.nth(0).boundingBox(), b = await cards.nth(1).boundingBox();
    expect(a && b && Math.abs(a.y - b.y) < 2 && b.x > a.x).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    // the summary: 0 of 8 complete, what is missing
    await expect(page.locator('.nav-sumline')).toHaveText('0 de 8 completos');
    await page.locator('.nav-missing summary').click();
    await expect(page.locator('.nav-missing li', { hasText: 'Rey Melchor' })).toContainText('capa roja, regalo');
    await shot(page, '1-cast-phone.png');
    // English with one tap
    await page.getByRole('button', { name: 'EN', exact: true }).click();
    await expect(page.locator('.nav-gname').first()).toHaveText('Holy Family');
    await expect(page.locator('.nav-sumline')).toHaveText('0 of 8 complete');
  });

  test('a parent ticks a costume item for their kid, and answers for them; someone else\'s kid is read-only', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await S.open(page, DAD);
    const mine = page.locator('.nav-mrole');
    await expect(mine).toHaveCount(2);
    const sofia = mine.filter({ hasText: 'Sofía (9)' });
    await expect(sofia.locator('.nav-pill')).toHaveText('Disfraz 0/2');
    await sofia.locator('.nav-item', { hasText: 'velo azul' }).getByRole('button', { name: 'Listo' }).click();
    await expect(sofia.locator('.nav-pill')).toHaveText('Disfraz 1/2');
    await expect(sofia.locator('.nav-item', { hasText: 'velo azul' }).getByRole('button', { name: 'Listo' })).toHaveAttribute('aria-pressed', 'true');
    const doc = S.doc();
    const velo = doc.roles.find(r => r.id === S.R.maria).costume[0].id;
    expect(doc.costume[S.R.maria].items[velo]).toBe('listo');
    await sofia.locator('[data-note]').fill('La túnica la cose la abuela');
    await sofia.getByRole('button', { name: 'Guardar' }).click();
    await expect(page.locator('.nav-msg')).toHaveText('Nota guardada.');
    expect(S.doc().costume[S.R.maria].note).toBe('La túnica la cose la abuela');
    // Tomás (José) is Lola's: his card opens read-only
    await page.locator('.nav-poster .nav-rbtn', { hasText: 'José' }).click();
    const det = page.locator('.nav-rdetail');
    await expect(det.locator('.nav-item')).toHaveCount(2);
    await expect(det.locator('[data-act="tick"]')).toHaveCount(0);
    await expect(det.locator('.nav-st').first()).toHaveText('Falta');
    // the day: the details and what to bring; no "who is coming" (everyone already said yes)
    await page.getByRole('button', { name: 'El día' }).click();
    await expect(page.locator('.nav-info')).toContainText('jueves 24 de diciembre · 13:00');
    await expect(page.locator('.nav-map')).toHaveAttribute('href', 'https://maps.example.com/abuelos');
    await expect(page.getByText('¿Quién viene?')).toHaveCount(0);
    await expect(page.locator('[data-act="rsvp"]')).toHaveCount(0);
    // who brings what: claim the ice
    const ice = page.locator('.nav-bitem', { hasText: 'Hielo' });
    await ice.getByRole('button', { name: 'Lo llevo yo' }).click();
    await expect(ice.locator('.nav-bwho')).toHaveText('Lo llevas tú');
    await expect(page.locator('.nav-bitem', { hasText: 'Postre' }).locator('.nav-bwho')).toHaveText('Lo lleva Lola Ejemplo');
    await expect(page.locator('.nav-bitem', { hasText: 'Postre' }).getByRole('button')).toHaveCount(0);
    await shot(page, '3-the-day-phone.png');
  });

  test('my lines, and practice: the cue in big type, the line hidden until "Ver mi línea", the cue read aloud', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript(() => {
      // a stand-in for the device's voice: remembers what it was asked to say
      /** @type {any} */ (window).__said = [];
      class U { constructor(t) { this.text = t; this.lang = ''; } }
      /** @type {any} */ (window).SpeechSynthesisUtterance = U;
      Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: { getVoices: () => [{ lang: 'es-ES', name: 'Prueba' }], cancel() {}, speak(u) { /** @type {any} */ (window).__said.push([u.text, u.lang]); } } });
    });
    await S.open(page, DAD, '/navidad.html?tab=guion');
    // "Mis líneas": my kids' lines highlighted, the others dimmed, and how many each has
    await expect(page.locator('.nav-count p')).toHaveText([/^Bruno tiene 1 línea y 1 canción\./, /^Sofía tiene 2 líneas y 1 canción\./]);
    await expect(page.locator('.nav-script li.mine')).toHaveCount(4);
    await expect(page.locator('.nav-script li.nav-line.dim')).toHaveCount(4);
    await page.locator('#nav-who-who').selectOption({ label: 'Sofía (9)' });
    await expect(page.locator('.nav-count p')).toHaveText([/^Sofía tiene 2 líneas y 1 canción\./]);
    await expect(page.locator('.nav-script li.mine')).toHaveCount(3);
    await page.locator('#nav-who-who').selectOption('all');
    await expect(page.locator('.nav-script li.mine')).toHaveCount(0);
    await expect(page.locator('.nav-script li.dim')).toHaveCount(0);
    await expect(page.locator('.nav-line', { hasText: 'Bienvenidos' }).locator('.nav-who')).toHaveText('María y José');
    await expect(page.locator('.nav-line', { hasText: 'Paz en la tierra' }).locator('.nav-who')).toHaveText('Los ángeles');

    await page.getByRole('button', { name: 'Ensayar' }).click();
    await page.locator('#nav-who-prwho').selectOption({ label: 'Sofía (9)' });
    await expect(page.locator('.nav-pos')).toHaveText('Línea 1 de 3 · Escena 1: Camino a Belén');
    await expect(page.locator('.nav-cuewho')).toHaveText('Antes dice Posadero:');
    await expect(page.locator('.nav-cuetext')).toHaveText('No hay lugar, pero tengo un establo.');
    await expect(page.locator('.nav-mytext')).toHaveCount(0);
    await expect(page.getByText('Gracias, ahí estaremos bien.')).toHaveCount(0);
    await page.getByRole('button', { name: 'Ver mi línea' }).click();
    await expect(page.locator('.nav-mytext')).toHaveText('Gracias, ahí estaremos bien.');
    await expect(page.locator('.nav-mywho')).toHaveText('María');
    await page.getByRole('button', { name: 'Escuchar' }).click();
    expect(await page.evaluate(() => /** @type {any} */ (window).__said)).toEqual([['No hay lugar, pero tengo un establo.', 'es-ES']]);
    await shot(page, '2-practice-phone.png');
    // the next one starts hidden again; its cue is the line before (Bruno's)
    await page.getByRole('button', { name: 'Siguiente' }).click();
    await expect(page.locator('.nav-pos')).toHaveText('Línea 2 de 3 · Escena 2: Los reyes');
    await expect(page.locator('.nav-cuewho')).toHaveText('Antes dice Los ángeles:');
    await expect(page.getByRole('button', { name: 'Ver mi línea' })).toBeVisible();
    await page.getByRole('button', { name: 'Siguiente' }).click();
    await expect(page.locator('.nav-cuetext')).toHaveText('(canción) Canción del pesebre');
    await expect(page.getByRole('button', { name: 'Siguiente' })).toBeDisabled();
    await page.getByRole('button', { name: 'Anterior' }).click();
    await expect(page.locator('.nav-pos')).toContainText('Línea 2 de 3');
    // the narrator opens the play: no cue
    await page.locator('#nav-who-prwho').selectOption({ label: 'Narradora' });
    await expect(page.locator('.nav-cue.first')).toContainText('¡Empiezas tú!');
    await expect(page.getByRole('button', { name: 'Escuchar' })).toHaveCount(0);
  });

  test('without speech on the device there is no "Escuchar", and practice still works', async ({ page }) => {
    await page.addInitScript(() => { try { delete /** @type {any} */ (window).speechSynthesis; Object.defineProperty(window, 'speechSynthesis', { value: undefined }); } catch (e) {} });
    await S.open(page, DAD, '/navidad.html?tab=ensayar');
    await expect(page.locator('.nav-cuetext')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Escuchar' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Ver mi línea' }).click();
    await expect(page.locator('.nav-mytext')).toBeVisible();
  });

  test('the admin adds a role and a script line', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await S.open(page, ADMIN);
    await page.getByRole('button', { name: 'Agregar papel' }).click();
    const form = page.locator('[data-form="role"]');
    await form.locator('[data-rf="name"]').fill('Pastor 2');
    await form.locator('[data-rf="group"]').selectOption('pastores');
    await form.locator('[data-rf="member"]').selectOption({ label: 'Tomás Ejemplo (10)' });
    await form.getByRole('button', { name: 'Pastor', exact: true }).click();
    await expect(form.getByRole('button', { name: 'Pastor', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await form.locator('[data-rf="newItem"]').fill('bastón');
    await form.locator('[data-rf="newItem"]').press('Enter');
    await form.locator('[data-rf="newItem"]').fill('manta');
    await form.getByRole('button', { name: 'Guardar papel' }).click();
    await expect(page.locator('.nav-msg')).toHaveText('Papel agregado: Pastor 2');
    const card = page.locator('.g-pastores .nav-rbtn', { hasText: 'Pastor 2' });
    await expect(card.locator('.nav-rwho')).toHaveText('Tomás (10)');
    await expect(card.locator('.nav-pill')).toHaveText('Disfraz 0/2');
    const role = S.doc().roles.find(r => r.name === 'Pastor 2');
    expect(role).toMatchObject({ group: 'pastores', art: 'pastor', member: S.ids.tomas });
    expect(role.costume.map(c => c.text)).toEqual(['bastón', 'manta']);

    await page.getByRole('button', { name: 'Guion' }).click();
    await page.getByLabel('Editar el guion').check();
    await page.locator('[data-line="' + S.L.l3 + '"]').getByRole('button', { name: 'Agregar debajo' }).click();
    const lf = page.locator('[data-form="line"]');
    await lf.locator('#nav-lf-text').fill('¿Puedo ir yo también?');
    await lf.locator('[data-lfr="' + role.id + '"]').check();
    await lf.getByRole('button', { name: 'Guardar' }).click();
    await expect(page.locator('.nav-msg')).toHaveText('Agregado al guion.');
    const sc = S.doc().script;
    const at = sc.findIndex(l => l.id === S.L.l3);
    expect(sc[at + 1]).toMatchObject({ type: 'line', text: '¿Puedo ir yo también?', roles: [role.id] });
    await expect(page.locator('.nav-line', { hasText: '¿Puedo ir yo también?' }).locator('.nav-who')).toHaveText('Pastor 2');
    // move it up one, then remove it
    await page.locator('[data-line="' + sc[at + 1].id + '"] [data-act="lmove"]').first().click();
    await expect.poll(() => S.doc().script.findIndex(l => l.id === sc[at + 1].id)).toBe(at);
    await page.locator('[data-line="' + sc[at + 1].id + '"]').getByRole('button', { name: 'Quitar' }).click();
    await page.getByRole('button', { name: 'Sí, quitar' }).click();
    await expect(page.locator('.nav-line', { hasText: '¿Puedo ir yo también?' })).toHaveCount(0);
  });

  test('the hub card: the day and my kids\' roles with their costumes, no RSVP', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await S.open(page, DAD, '/familia.html');
    const card = page.locator('.fam-navidad');
    await expect(card.locator('h2')).toHaveText('Navidad en casa de los abuelos');
    await expect(card.locator('.fam-tmeta')).toHaveText('jueves 24 de diciembre · 13:00 · Casa de los abuelos');
    await expect(card.locator('.fam-tcta')).toHaveText('Faltan 19 días');
    await expect(card.locator('.fam-nroles li')).toHaveText([/Sofía \(9\) María\s*Disfraz 0\/2/, /Bruno \(6\) Rey Melchor\s*Disfraz 1\/3/]);
    await expect(card.locator('.fam-nroles svg.nav-av')).toHaveCount(2);
    await expect(card.getByText('¿Vienes?')).toHaveCount(0);
    await expect(card.getByText('¿Vienen?')).toHaveCount(0);
    await shot(page, '4-hub-card-phone.png');
  });

  test('nicknames and the costume closet: "Sofía «Sofi» (9)", and "Lo saco de …" as a third state', async ({ page }) => {
    await S.call('PUT', '/api/family/members/' + S.ids.sofia, ADMIN, { nick: 'Sofi' });
    await page.setViewportSize({ width: 360, height: 800 });
    await S.open(page, DAD);
    const sofia = page.locator('.nav-mrole').filter({ hasText: 'María' });
    await expect(sofia.locator('.nav-mhead b')).toHaveText('Sofía «Sofi» (9)');
    await expect(page.locator('.nav-poster .nav-rbtn', { hasText: 'María' }).locator('.nav-rwho')).toHaveText('Sofía «Sofi» (9)');
    // no closet set: two states only
    await expect(sofia.locator('.nav-item').first().locator('button')).toHaveText(['Falta', 'Listo']);
    // the organizer names the closet
    await S.call('PUT', '/api/family/navidad/2026/settings', ADMIN, { closet: 'Casa de los abuelos' });
    await page.reload();
    const item = sofia.locator('.nav-item', { hasText: 'túnica blanca' });
    await expect(item.locator('button')).toHaveText(['Falta', 'Lo saco de Casa de los abuelos', 'Listo']);
    await item.getByRole('button', { name: 'Lo saco de Casa de los abuelos' }).click();
    await expect(item.getByRole('button', { name: 'Lo saco de Casa de los abuelos' })).toHaveAttribute('aria-pressed', 'true');
    const doc = S.doc();
    const tunica = doc.roles.find(r => r.id === S.R.maria).costume[1].id;
    expect(doc.costume[S.R.maria].items[tunica]).toBe('closet');
    // not done: the pill still says 0/2; the summary lists it apart from what is missing
    await expect(sofia.locator('.nav-pill')).toHaveText('Disfraz 0/2');
    await expect(page.locator('.nav-sumline')).toHaveText('0 de 8 completos');
    const closet = page.locator('.nav-missing.closet');
    await expect(closet.locator('summary')).toHaveText('Lo que se saca de Casa de los abuelos (1)');
    await closet.locator('summary').click();
    await expect(closet.locator('li')).toHaveText(['María Sofía «Sofi» (9): túnica blanca']);
    await page.locator('.nav-missing:not(.closet) summary').click();
    await expect(page.locator('.nav-missing:not(.closet) li', { hasText: 'María' })).toContainText(': velo azul');
    // three buttons fit a phone
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    await shot(page, '5-closet-phone.png');
    // someone else's kid's card reads "Lo saco de …"
    await S.call('PUT', '/api/family/navidad/2026/costume/' + S.R.jose, MOM, { items: { [doc.roles.find(r => r.id === S.R.jose).costume[0].id]: 'closet' } });
    await page.reload();
    await page.locator('.nav-poster .nav-rbtn', { hasText: 'José' }).click();
    await expect(page.locator('.nav-rdetail .nav-st').first()).toHaveText('Lo saco de Casa de los abuelos');
    // English
    await page.getByRole('button', { name: 'EN', exact: true }).click();
    await expect(item.locator('button')).toHaveText(['Missing', 'Getting it from Casa de los abuelos', 'Ready']);
    // the hub: the nickname on the card and in the people list
    await S.open(page, DAD, '/familia.html');
    await expect(page.locator('.fam-navidad .fam-nroles li').first()).toContainText('Sofía «Sofi» (9)');
    await expect(page.locator('.fam-people li', { hasText: 'Sofía' }).locator('.fam-nick')).toHaveText('«Sofi»');
  });

  test('the poster: the admin uploads it, then it is the first page everyone sees; without one, the cast is', async ({ page, browser }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    // no poster yet: a member sees no "Afiche" tab and lands on the cast
    const dad = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await S.open(dad, DAD);
    await expect(dad.locator('.nav-tabs button')).toHaveText(['Reparto', 'Guion', 'Ensayar', 'El día']);
    await expect(dad.locator('.nav-tabs [aria-current="page"]')).toHaveText('Reparto');
    // the admin has the tab, with the upload
    await S.open(page, ADMIN);
    await expect(page.locator('.nav-tabs button').first()).toHaveText('Afiche');
    await page.locator('.nav-tabs button', { hasText: 'Afiche' }).click();
    await expect(page.locator('.nav-flyer')).toContainText('Todavía no hay afiche');
    // an invented poster: a picture drawn in the browser, never the family's
    const png = await page.evaluate(() => {
      const c = document.createElement('canvas'); c.width = 300; c.height = 540;
      const g = c.getContext('2d'); g.fillStyle = '#cfe6bf'; g.fillRect(0, 0, 300, 540);
      g.fillStyle = '#b4532a'; g.font = 'bold 28px sans-serif'; g.fillText('Afiche de prueba', 30, 60);
      return c.toDataURL('image/png').split(',')[1];
    });
    await page.locator('input[data-act="flyer"]').setInputFiles({ name: 'afiche.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
    await expect(page.locator('.fam-msg.ok')).toContainText('Afiche guardado');
    const img = page.locator('.nav-flyer-img img');
    await expect(img).toBeVisible();
    await expect.poll(() => img.evaluate(el => /** @type {HTMLImageElement} */ (el).naturalWidth)).toBe(300);
    expect(S.doc().flyer).toMatchObject({ type: 'image/png' });
    // a member now opens on the poster; a tap opens it full size in a new tab; one button to the parts
    await S.open(dad, DAD);
    await expect(dad.locator('.nav-tabs [aria-current="page"]')).toHaveText('Afiche');
    await expect(dad.locator('.nav-flyer-img img')).toHaveAttribute('alt', /Afiche de Navidad en casa de los abuelos/);
    await expect(dad.locator('.nav-flyer-img')).toHaveAttribute('target', '_blank');
    // all five tabs fit on a phone's row
    const last = await dad.locator('.nav-tabs button').last().boundingBox();
    expect(last && last.x + last.width).toBeLessThanOrEqual(390);
    await expect(dad.locator('input[data-act="flyer"]')).toHaveCount(0);
    const box = await dad.locator('.nav-flyer-img').boundingBox();
    expect(box && box.width).toBeLessThanOrEqual(390);
    expect(await dad.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await shot(dad, '6-poster-phone.png');
    await dad.getByRole('button', { name: 'Ver los papeles y disfraces' }).click();
    await expect(dad.locator('.nav-tabs [aria-current="page"]')).toHaveText('Reparto');
    await expect(dad.locator('.nav-poster .nav-rbtn')).toHaveCount(11);
    // ?tab= still picks a page
    await dad.goto('/navidad.html?tab=dia');
    await expect(dad.locator('.nav-tabs [aria-current="page"]')).toHaveText('El día');
    // the admin removes it, after a confirmation; members land on the cast again
    await page.getByRole('button', { name: 'Quitar el afiche' }).click();
    await page.getByRole('button', { name: 'No', exact: true }).click();
    await expect(img).toBeVisible();
    await page.getByRole('button', { name: 'Quitar el afiche' }).click();
    await page.getByRole('button', { name: 'Sí, quitar' }).click();
    await expect(page.locator('.fam-msg.ok')).toContainText('Afiche quitado');
    await expect(page.locator('.nav-flyer-img')).toHaveCount(0);
    expect(S.doc().flyer).toBeNull();
    await dad.goto('/navidad.html');
    await expect(dad.locator('.nav-tabs [aria-current="page"]')).toHaveText('Reparto');
    await dad.close();
  });

  test('every costume avatar draws, in every group colour', async ({ page }) => {
    await page.route(/tail57521e\.ts\.net/, r => r.abort());
    await page.goto('/familia.html');
    const n = await page.evaluate(() => {
      const A = /** @type {any} */ (window).NavidadArt, E = ['maria', 'jose', 'bebe', 'rey', 'pastor', 'angel', 'burro', 'vaca', 'oveja', 'gallina', 'posadero', 'arbol', 'estrella', 'narrador', 'otro'];
      const box = document.createElement('div');
      box.innerHTML = E.map((a, i) => A.avatar(a, { group: Object.keys(A.BG)[i % 7], v: i })).join('');
      document.body.appendChild(box);
      return [...box.querySelectorAll('svg')].filter(s => s.getBBox().width > 100 && s.querySelectorAll('path,circle,ellipse').length > 4).length;
    });
    expect(n).toBe(15);
  });
});
