// @ts-check
// Recuerdos in a browser: a person's birthdays on tape ("Sus cumpleaños") and
// "Primera vez en cinta" on their page, the moments set apart among them, and
// an admin saying in the moment editor that a moment is nobody's birthday, on
// a 360 px phone. The page is the real recuerdos.html with the tags the
// family server writes into it; its /api/... calls are answered by the real
// handler on 127.0.0.1 over a temporary folder (Cloudflare Access played by
// tests/helpers/fake-access.js). People, tree ids, dates, tapes and places are
// invented; no clips (drawn pictures). Nothing reaches Google or the live
// sync server.
//
// RECUERDOS_SHOTS=<folder> also saves screenshots there; without it nothing is written.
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
const SHOTS = process.env.RECUERDOS_SHOTS || '';
const NOW = new Date('2026-12-07T20:00:00Z');
const key = FA.makeKey('rec-cumples-e2e');

// Anita born 3 January 1990 (birthdays around New Year); Pablo with a birthday but no year;
// Otto a guest in the tree; Rosa only a birth year
const TREE = {
  v: 1, imp: null, cfg: { map: {} },
  P: {
    I5: { g: 'Ana', s: 'Prueba', e: [['BIRT', '3 JAN 1990']] },
    I6: { g: 'Pablo', s: 'Ejemplo', e: [['BIRT', 'ABT 20 JUN 1960']] },
    I7: { g: 'Otto', s: 'Visita', e: [['BIRT', '9 SEP 1989']] },
    I8: { g: 'Rosa', s: 'Muestra', e: [['BIRT', '1935']] }
  },
  F: {}
};
const anita = { name: 'Anita', tree: 'I5' };
const TAPE = {
  v: 1, title: 'Cinta 1', collection: 'Videos de la familia (prueba)',
  segments: [
    { id: 'c1-01', start: 0, end: 200, date: { y: 1991, m: 8, d: 14 }, place: 'Playa Inventada', summary: 'Un día de playa con la abuela Rosa.', people: [anita, { name: 'Rosa', tree: 'I8' }], tags: ['playa'] },
    { id: 'c1-02', start: 200, end: 400, date: { y: 1993, m: 12, d: 30 }, place: 'Santiago', summary: 'Torta y velas en la casa de los abuelos.', title: 'Cumpleaños de Anita', people: [anita], tags: ['cumpleaños'] },
    { id: 'c1-03', start: 400, end: 600, date: { y: 1996, m: 1, d: 4 }, place: 'Lago Azul', summary: 'Piñata en el jardín.', people: [anita, { name: 'Otto', tree: 'I7' }], tags: ['cumpleaños'] },
    { id: 'c1-03-b', start: 600, end: 700, date: { y: 1996, m: 1, d: 4 }, place: 'Lago Azul', summary: 'La piñata, segunda parte.', people: [anita], tags: ['cumpleaños'] },
    { id: 'c1-04', start: 700, end: 900, date: { y: 1998, m: 1 }, place: 'Viña Inventada', summary: 'Once con torta en enero.', people: [anita], tags: ['cumpleaños'], aparte: 'viajes-papas' },
    { id: 'c1-05', start: 900, end: 1100, date: { y: 1980, m: 6, d: 22 }, place: 'Santiago', summary: 'Un asado de junio.', people: [{ name: 'Pablo', tree: 'I6' }], tags: ['cumpleaños'] },
    { id: 'c1-06', start: 1100, end: 1300, date: { y: 2001, m: 3, d: 2 }, place: 'Santiago', summary: 'Un cumpleaños de un primo.', people: [anita], tags: ['cumpleaños'] }
  ]
};

/** @type {any} */ let jwks;
test.beforeAll(async () => { jwks = await FA.jwksServer([key]); });
test.afterAll(async () => { await new Promise(r => jwks.server.close(r)); });

async function shot(page, name, full = true) {
  if (!SHOTS) return;
  await page.evaluate(async () => { await document.fonts.ready; });
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: path.join(SHOTS, name), fullPage: full });
}

async function site(o = {}) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'recuerdos-cumples-e2e-'));
  const put = (rel, data) => { const f = path.join(dataDir, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, typeof data === 'string' ? data : JSON.stringify(data, null, 2)); };
  const d = zlib.gzipSync(Buffer.from(JSON.stringify(TREE))).toString('base64');
  put('_household/family_tree_1.json', JSON.stringify({ i: 1, ts: 7, d }));
  put('_household/family_tree.json', JSON.stringify({ v: 2, ts: 7, parts: 1, enc: 'gzip64', len: d.length, people: 4 }));
  put('_recuerdos/videos/cinta-01.json', TAPE);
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
  await call('PUT', '/api/family/config', ADMIN, { apps: { recuerdos: true, albumes: true, arbol: o.arbol !== false } });
  const ids = {};
  ids.ana = (await call('POST', '/api/family/members', ADMIN, { treeId: 'I5', email: ANA, nick: 'Anita' })).body.id;
  ids.otto = (await call('POST', '/api/family/members', ADMIN, { treeId: 'I7', name: 'Otto Visita', guest: true })).body.id;
  await call('GET', '/api/me', ANA);
  return {
    dataDir, ids, call,
    tape: () => JSON.parse(fs.readFileSync(path.join(dataDir, '_recuerdos', 'videos', 'cinta-01.json'), 'utf8')),
    close: async () => { await new Promise(r => server.close(r)); fs.rmSync(dataDir, { recursive: true, force: true }); },
    async open(page, as, url = '/recuerdos.html') {
      await page.route(/tail57521e\.ts\.net/, r => r.abort());
      await page.context().route(/^https:\/\/([a-z0-9.-]*\.)?(google\.com|goo\.gl|googleusercontent\.com|googleapis\.com|gstatic\.com)\//, r => r.abort());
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
        const out = {};
        for (const k of ['content-type', 'content-length']) { const v = r.headers.get(k); if (v) out[k] = v; }
        return route.fulfill({ status: r.status, headers: out, body: Buffer.from(await r.arrayBuffer()) });
      });
      await page.goto(url);
      return me;
    }
  };
}


test.describe('Recuerdos: a person\'s birthdays and first moment on tape', () => {
  /** @type {any} */ let S;
  test.afterEach(async () => { if (S) await S.close(); S = null; });

  test('the person\'s page on a phone: "Aparece por primera vez", her birthdays oldest first, a card opens the moment', async ({ page }) => {
    S = await site();
    await page.setViewportSize({ width: 360, height: 780 });
    await S.open(page, ANA, '/recuerdos.html?persona=t:I5');
    const hero = page.locator('.rc-phero');
    await expect(hero.locator('h1')).toHaveText('Anita');
    await expect(hero.locator('.rc-first')).toHaveText('Aparece por primera vez en 1991, con 1 año · Verlo: Un día de playa con la abuela Rosa');
    const sec = page.locator('.rc-pcumples');
    await expect(sec.locator('h2')).toHaveText('Sus cumpleaños3');
    // 30 December 1993 is her 4th (3 January 1994); the split party one card; a set-apart one shown here too;
    // a "cumpleaños" far from hers (a cousin's) is not hers
    await expect(sec.locator('.rc-ctitle')).toHaveText(['Cumple 4 años: Cumpleaños de Anita', 'Cumple 6 años: Piñata en el jardín', 'Cumple 8 años: Once con torta en enero']);
    await expect(sec.locator('.rc-when')).toHaveText(['30 de diciembre de 1993', '4 de enero de 1996', 'Enero de 1998']);
    // nothing sideways off the page but the row itself
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    await shot(page, 'cumples-persona-360.png');
    // a card opens its moment
    await sec.locator('.rc-ctitle').first().click();
    const sheet = page.locator('dialog.rc-sheet');
    await expect(sheet.locator('h2')).toHaveText('Cumpleaños de Anita');
    await expect(page).toHaveURL(/#v-c1-02$/);
    await shot(page, 'cumples-momento-360.png', false);
    await page.goBack();
    await expect(sheet).toBeHidden();
    // "Verlo" opens the first moment
    await hero.locator('.rc-first a').click();
    await expect(sheet.locator('h2')).toHaveText('Un día de playa con la abuela Rosa');
  });

  test('no section: a guest, someone with only a birth year; a birthday without a year has no age', async ({ page }) => {
    S = await site();
    await page.setViewportSize({ width: 360, height: 780 });
    await S.open(page, ANA, '/recuerdos.html?persona=t:I7');
    await expect(page.locator('.rc-phero h1')).toHaveText('Otto Visita');
    await expect(page.locator('.rc-pcumples')).toHaveCount(0);
    await expect(page.locator('.rc-first')).toHaveText('Aparece por primera vez en 1996 · Verlo: Piñata en el jardín');
    await page.goto('/recuerdos.html?persona=t:I8');
    await expect(page.locator('.rc-phero h1')).toHaveText('Rosa Muestra');
    await expect(page.locator('.rc-pcumples')).toHaveCount(0);
    await expect(page.locator('.rc-first')).toHaveText('Aparece por primera vez en 1991 · Verlo: Un día de playa con la abuela Rosa');
    await page.goto('/recuerdos.html?persona=t:I6');
    await expect(page.locator('.rc-pcumples .rc-ctitle')).toHaveText(['Cumpleaños de 1980: Un asado de junio']);
    await expect(page.locator('.rc-first')).toHaveText('Aparece por primera vez en 1980 · Verlo: Un asado de junio');
  });

  test('an admin says a moment is nobody\'s birthday, then whose: the page follows', async ({ page }) => {
    S = await site();
    await page.setViewportSize({ width: 360, height: 780 });
    await S.open(page, ADMIN, '/recuerdos.html?persona=t:I5#v-c1-02');
    const sheet = page.locator('dialog.rc-sheet');
    await sheet.getByRole('button', { name: 'Editar este momento' }).click();
    const form = sheet.locator('.rc-edit');
    const box = form.locator('.rc-ebday');
    await expect(box.getByLabel(/Automático/)).toBeChecked();
    await box.getByLabel('No es el cumpleaños de nadie').check();
    await shot(page, 'cumples-editor-360.png', false);
    await form.getByRole('button', { name: 'Guardar' }).click();
    await expect(sheet.locator('.rc-saved')).toHaveText('Guardado.');
    expect(S.tape().segments.find(s => s.id === 'c1-02').birthdayOf).toEqual([]);
    await expect(page.locator('.rc-pcumples .rc-when')).toHaveText(['4 de enero de 1996', 'Enero de 1998']);
    // the cousin's birthday was hers after all
    await page.goto('/recuerdos.html?persona=t:I5#v-c1-06');
    await sheet.getByRole('button', { name: 'Editar este momento' }).click();
    await form.locator('.rc-ebday').getByLabel('Es el cumpleaños de…').check();
    await form.locator('.rc-ebof').getByLabel('Anita').check();
    await form.getByRole('button', { name: 'Guardar' }).click();
    await expect(sheet.locator('.rc-saved')).toHaveText('Guardado.');
    expect(S.tape().segments.find(s => s.id === 'c1-06').birthdayOf).toEqual(['I5']);
    await expect(page.locator('.rc-pcumples .rc-ctitle').last()).toHaveText('Cumple 11 años: Un cumpleaños de un primo');
  });
});
