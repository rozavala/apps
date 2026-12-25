// @ts-check
// Tenis, the family doubles tournament (tenis.html on zavalaguzman.com), in
// a browser. The page is the real file with the two tags the family server
// writes into it (vps/family-site.js injectPage), and its /api/... calls are
// answered by a stand-in for the site: the real handler on 127.0.0.1 over a
// temporary folder, with Cloudflare Access played by
// tests/helpers/fake-access.js. Nothing reaches a real server. Every person,
// email and date of birth is invented.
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
const PAGE = fs.readFileSync(path.join(REPO, 'tenis.html'), 'utf8');
const HUB = fs.readFileSync(path.join(REPO, 'familia.html'), 'utf8');
const ADMIN = 'organiza@example.com';
const DAD = 'pedro.prueba@example.com';    // Pedro (T2): Sofía (T3) and Bruno (T4)
const MOM = 'lola.ejemplo@example.com';    // Lola (T5): Tomás (T6) and Inés (T7)
const key = FA.makeKey('e2e');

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
const SETTINGS = {
  name: 'Campeonato de prueba', place: 'Un lago', first: '2026-12-27', last: '2027-01-01', courts: 1,
  windows: [{ from: '10:00', to: '13:30' }, { from: '17:00', to: '20:30' }],
  cats: { adult: { minutes: 45, format: 'Un set a 6', third: false }, kid: { minutes: 25, format: 'Un set a 4', third: true } },
  minKidAge: 4, adultAge: 18, finalsDays: 1
};

/** @type {any} */ let jwks;
test.beforeAll(async () => { jwks = await FA.jwksServer([key]); });
test.afterAll(async () => { await new Promise(r => jwks.server.close(r)); });

// The stand-in site: data, members, the tournament's settings.
async function site() {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tenis-e2e-'));
  const dir = path.join(dataDir, '_household');
  fs.mkdirSync(dir, { recursive: true });
  const d = zlib.gzipSync(Buffer.from(JSON.stringify(TREE))).toString('base64');
  fs.writeFileSync(path.join(dir, 'family_tree_1.json'), JSON.stringify({ i: 1, ts: 7, d }));
  fs.writeFileSync(path.join(dir, 'family_tree.json'), JSON.stringify({ v: 2, ts: 7, parts: 1, enc: 'gzip64', len: d.length, people: 9 }));
  const verifier = access.createVerifier({ team: FA.TEAM, aud: FA.AUD, certsUrl: jwks.url });
  const server = http.createServer(FS.createHandler({ openDoor: true, dataDir, rootDir: REPO, verifier, admins: [ADMIN], log: () => {}, now: () => new Date('2026-12-28T14:00:00Z') }));
  await new Promise(r => server.listen(0, '127.0.0.1', () => r(null)));
  const base = 'http://127.0.0.1:' + /** @type {any} */ (server.address()).port;
  async function call(method, url, as, body) {
    const headers = { 'cf-access-jwt-assertion': FA.sign(key, { email: as }) };
    if (body !== undefined) headers['content-type'] = 'application/json';
    const r = await fetch(base + url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: r.status, body: await r.json() };
  }
  await call('GET', '/api/me', ADMIN);
  await call('PUT', '/api/family/config', ADMIN, { apps: { tenis: true } });
  const ids = {};
  for (const [k, body] of Object.entries({
    ana: { treeId: 'T1' }, pedro: { treeId: 'T2', email: DAD }, sofia: { treeId: 'T3' }, bruno: { treeId: 'T4' },
    lola: { treeId: 'T5', email: MOM }, tomas: { treeId: 'T6' }, ines: { treeId: 'T7' }, diego: { treeId: 'T8' }, carmen: { treeId: 'T9' }
  })) ids[k] = (await call('POST', '/api/family/members', ADMIN, body)).body.id;
  ids.admin = (await call('GET', '/api/me', ADMIN)).body.id;
  for (const e of [DAD, MOM]) await call('GET', '/api/me', e);
  await call('PUT', '/api/family/tenis/2026/settings', ADMIN, SETTINGS);
  return {
    dataDir, ids, call,
    doc: () => JSON.parse(fs.readFileSync(path.join(dataDir, '_tenis', '2026.json'), 'utf8')),
    close: async () => { await new Promise(r => server.close(r)); fs.rmSync(dataDir, { recursive: true, force: true }); },
    // a browser page signed in as `as`: the page gets the injected tags, /api/... goes to the stand-in
    async open(page, as, url = '/tenis.html') {
      await page.route(/tail57521e\.ts\.net/, r => r.abort());
      const me = (await call('GET', '/api/me', as)).body;
      const tags = { id: me.id, name: me.name, named: me.named, lang: me.lang, isAdmin: me.isAdmin, treeId: me.treeId };
      await page.route('**/tenis.html', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: FS.injectPage(PAGE, tags) }));
      await page.route('**/familia.html', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: FS.injectPage(HUB, tags) }));
      await page.route('**/api/**', async (route) => {
        const req = route.request(), u = new URL(req.url());
        const headers = { 'cf-access-jwt-assertion': FA.sign(key, { email: as }) };
        const ct = req.headers()['content-type'];
        if (ct) headers['content-type'] = ct;
        const r = await fetch(base + u.pathname + u.search, { method: req.method(), headers, body: req.postData() || undefined });
        return route.fulfill({ status: r.status, contentType: 'application/json', body: await r.text() });
      });
      await page.goto(url);
      return me;
    }
  };
}

// Everyone signs up (through the API, as an admin would), with levels.
async function signUp(S) {
  const lv = { ana: 1, pedro: 3, lola: 4, diego: 5, carmen: 2, admin: 3, sofia: 3, bruno: 1, tomas: 4, ines: 2 };
  for (const [k, level] of Object.entries(lv)) {
    const body = { status: 'yes', level };
    if (k === 'admin') body.cat = 'adult';
    expect((await S.call('PUT', '/api/family/tenis/2026/players/' + S.ids[k], ADMIN, body)).status).toBe(200);
  }
}
// The draw, groups and schedule, published.
async function publish(S) {
  await signUp(S);
  for (const cat of ['adult', 'kid']) {
    expect((await S.call('POST', '/api/family/tenis/2026/draw/' + cat, ADMIN, { op: 'pairs', seed: 'e2e' })).status).toBe(200);
    expect((await S.call('POST', '/api/family/tenis/2026/draw/' + cat, ADMIN, { op: 'groups' })).status).toBe(200);
  }
  expect((await S.call('POST', '/api/family/tenis/2026/schedule', ADMIN, { op: 'make' })).status).toBe(200);
  return (await S.call('PUT', '/api/family/tenis/2026/publish', ADMIN, { published: true })).body;
}

test.describe('Tenis', () => {
  /** @type {any} */ let S;
  test.beforeEach(async () => { S = await site(); });
  test.afterEach(async () => { await S.close(); });

  test('a player sets their own level and days, and their kid\'s; not someone else\'s kid', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-12-10T15:00:00Z'));
    await S.open(page, DAD);
    await expect(page.locator('.ten-hero h1')).toHaveText('Campeonato de prueba');
    await expect(page.locator('.ten-tabs button.on')).toHaveText('Jugadores');
    const mine = page.locator('section[aria-labelledby="ten-mine-h"]');
    await expect(mine.locator('h2')).toHaveText('Tú y tus hijos');
    await expect(mine.locator('.ten-player b')).toHaveText(['Pedro Prueba (tú)', 'Bruno Prueba', 'Sofía Prueba']);
    // himself: playing, level 4 (adult wording), away on the 29th
    await mine.locator('.ten-player').nth(0).getByRole('button', { name: 'Cambiar' }).click();
    const form = page.locator('.ten-pform');
    await form.getByRole('button', { name: 'Sí juega' }).click();
    await expect(form.getByRole('button', { name: /^4 Juega seguido/ })).toBeVisible();
    await form.getByRole('button', { name: /^4 / }).click();
    await expect(form.getByRole('button', { name: /^4 / })).toHaveAttribute('aria-pressed', 'true');
    await form.getByLabel('mar 29 dic').check();
    await form.getByLabel('Nota (la ve toda la familia)').fill('Llego el 28');
    await form.getByRole('button', { name: 'Guardar' }).click();
    await expect(page.locator('.ten-msg')).toHaveText('Guardado: Pedro Prueba');
    expect(S.doc().players[S.ids.pedro]).toMatchObject({ status: 'yes', level: 4, away: ['2026-12-29'], note: 'Llego el 28', by: S.ids.pedro });
    await expect(mine.locator('.ten-player').nth(0)).toContainText('Juega seguido');
    // his kid Bruno (6): the kids' wording
    await mine.locator('.ten-player').nth(1).getByRole('button', { name: 'Cambiar' }).click();
    await expect(form.getByRole('button', { name: /^1 Recién empieza/ })).toBeVisible();
    await form.getByRole('button', { name: 'Sí juega' }).click();
    await form.getByRole('button', { name: /^2 / }).click();
    await form.getByRole('button', { name: 'Guardar' }).click();
    await expect(page.locator('.ten-msg')).toHaveText('Guardado: Bruno Prueba');
    expect(S.doc().players[S.ids.bruno]).toMatchObject({ status: 'yes', level: 2, by: S.ids.pedro });
    // the counts follow
    await expect(page.locator('.ten-count').nth(0)).toContainText('1 sí');
    await expect(page.locator('.ten-count').nth(1)).toContainText('1 sí');
    // Lola's kids: no button for him
    const tomas = page.locator('.ten-player', { hasText: 'Tomás Ejemplo' });
    await expect(tomas).toHaveCount(1);
    await expect(tomas.getByRole('button')).toHaveCount(0);
    // in English
    await page.getByRole('button', { name: 'EN' }).click();
    await expect(page.locator('section[aria-labelledby="ten-mine-h"] h2')).toHaveText('You and your kids');
  });

  test('the admin makes the pairs, the groups and the schedule, and publishes; then everyone sees them', async ({ page, browser }) => {
    await signUp(S);
    await page.clock.setFixedTime(new Date('2026-12-10T15:00:00Z'));
    await S.open(page, ADMIN);
    await page.getByRole('button', { name: 'Parejas', exact: true }).click();
    const adults = page.locator('section.ten-draw').nth(0), kids = page.locator('section.ten-draw').nth(1);
    await expect(adults.locator('h2')).toHaveText('Adultos');
    await expect(kids.locator('input[data-avoid]')).toBeChecked();     // siblings apart, for kids
    await expect(adults.locator('input[data-avoid]')).not.toBeChecked();
    await adults.getByRole('button', { name: 'Armar parejas' }).click();
    await expect(adults.locator('.ten-pair')).toHaveCount(3);
    await expect(adults.locator('.ten-spread')).toContainText('Diferencia entre la pareja más fuerte y la más débil');
    await kids.getByRole('button', { name: 'Armar parejas' }).click();
    await expect(kids.locator('.ten-pair')).toHaveCount(2);
    await expect(kids.locator('.ten-warn')).toHaveCount(0);            // no siblings together
    // swap two players: tap one, then the other
    const pids = async (i) => adults.locator('.ten-pair').nth(i).locator('button.ten-pl').evaluateAll(els => els.map(e => e.getAttribute('data-pid')));
    const [p0, p1] = [await pids(0), await pids(1)];
    await adults.locator('button.ten-pl[data-pid="' + p0[1] + '"]').click();
    await expect(adults.locator('button.ten-pl.picked')).toHaveCount(1);
    await adults.locator('button.ten-pl[data-pid="' + p1[1] + '"]').click();
    await expect(page.locator('.ten-msg')).toContainText('Cambiados:');
    await expect(adults.locator('.ten-pair', { has: page.locator('[data-pid="' + p0[0] + '"]') }).locator('[data-pid="' + p1[1] + '"]')).toHaveCount(1);
    await expect(adults.locator('.ten-pair', { has: page.locator('[data-pid="' + p1[0] + '"]') }).locator('[data-pid="' + p0[1] + '"]')).toHaveCount(1);
    // lock a pair, draw again: it stays
    const locked = adults.locator('.ten-pair').nth(2);
    const lockedNames = (await locked.locator('.ten-pl').allTextContents()).join('|');
    await locked.getByRole('button', { name: 'Fijar la pareja' }).click();
    await expect(adults.locator('.ten-pair.locked')).toHaveCount(1);
    await adults.getByRole('button', { name: 'Sortear de nuevo' }).click();
    await expect(page.locator('.ten-msg')).toHaveText('Parejas listas.');
    expect((await adults.locator('.ten-pair.locked .ten-pl').allTextContents()).join('|')).toBe(lockedNames);
    // groups: three adult pairs play one group and a final; two kid pairs, just a final
    await adults.getByRole('button', { name: 'Armar grupos' }).click();
    await expect(adults.locator('.ten-group')).toHaveCount(1);
    // drawing again now would clear the groups: it asks first
    await adults.getByRole('button', { name: 'Sortear de nuevo' }).click();
    await expect(adults.locator('.ten-confirm')).toContainText('Se borran los grupos y el programa de Adultos');
    await adults.getByRole('button', { name: 'No', exact: true }).click();
    await expect(adults.locator('.ten-group')).toHaveCount(1);
    await kids.getByRole('button', { name: 'Armar grupos' }).click();
    await expect(kids).toContainText('Dos parejas: juegan la final directamente.');
    await page.getByRole('button', { name: 'Armar el programa' }).click();
    await expect(page.locator('.ten-admin .fam-msg.ok')).toHaveText('Todo cabe: 5 partidos.');
    await page.getByRole('button', { name: 'Publicar' }).click();
    await expect(page.locator('.ten-msg')).toHaveText('Publicado.');
    expect(S.doc().published).toBe(true);
    // the schedule
    await page.getByRole('button', { name: 'Programa', exact: true }).click();
    await expect(page.locator('.ten-match')).toHaveCount(5);
    await expect(page.locator('.ten-page h2').first()).toHaveText('domingo 27 de diciembre');

    // a player now sees the pairs and the schedule
    const ctx = await browser.newContext();
    const other = await ctx.newPage();
    await other.clock.setFixedTime(new Date('2026-12-10T15:00:00Z'));
    await S.open(other, MOM);
    await other.getByRole('button', { name: 'Parejas', exact: true }).click();
    await expect(other.locator('.ten-pair')).toHaveCount(5);
    await expect(other.locator('button.ten-pl')).toHaveCount(0);          // nothing to change
    await expect(other.getByRole('button', { name: 'Armar parejas' })).toHaveCount(0);
    await ctx.close();
  });

  test('a player in the match enters its score; the table and the final follow', async ({ page }) => {
    const v = await publish(S);
    const team = (pid) => v.draw.adult.pairs.find(p => p.p.includes(pid)).id;
    const pedros = v.matches.filter(m => m.cat === 'adult' && m.stage === 'group' && m.t.includes(team(S.ids.pedro)));
    expect(pedros).toHaveLength(2);
    await page.clock.setFixedTime(new Date('2026-12-10T15:00:00Z'));
    await S.open(page, DAD);
    await page.getByRole('button', { name: 'Resultados', exact: true }).click();
    await page.getByText('Partidos de grupo (0/3)').click();
    const row = page.locator('.ten-match[data-id="' + pedros[0].id + '"]');
    await row.getByRole('button', { name: 'Anotar resultado' }).click();
    const inputs = row.locator('.ten-scoreform input');
    await inputs.nth(0).fill('6');
    await inputs.nth(1).fill('6');
    await row.getByRole('button', { name: 'Guardar resultado' }).click();
    await expect(page.locator('.ten-msg')).toContainText('Revisa el resultado');
    await inputs.nth(1).fill('3');
    await row.getByRole('button', { name: 'Guardar resultado' }).click();
    await expect(page.locator('.ten-msg')).toHaveText('Resultado guardado.');
    await expect(page.locator('.ten-match[data-id="' + pedros[0].id + '"] .ten-score')).toHaveText('6-3');
    expect(S.doc().matches.find(m => m.id === pedros[0].id).score).toMatchObject({ sets: [[6, 3]], by: S.ids.pedro });
    // a match he does not play: no button
    const notHis = v.matches.find(m => m.cat === 'adult' && m.stage === 'group' && !m.t.includes(team(S.ids.pedro)));
    await expect(page.locator('.ten-match[data-id="' + notHis.id + '"]').getByRole('button')).toHaveCount(0);
    // the table: one played
    await expect(page.locator('.ten-table')).toHaveCount(1);
    await expect(page.locator('.ten-table tbody tr')).toHaveCount(3);
    const firstRow = page.locator('.ten-table').first().locator('tbody tr').first();
    await expect(firstRow.locator('td').nth(2)).toHaveText('1');
    await expect(firstRow.locator('td').nth(4)).toHaveText('+3');
    // the other two results (the admin, through the API): the final shows its teams
    for (const m of v.matches.filter(x => x.cat === 'adult' && x.stage === 'group' && x.id !== pedros[0].id)) {
      expect((await S.call('PUT', '/api/family/tenis/2026/score/' + m.id, ADMIN, { sets: [[6, 4]] })).status).toBe(200);
    }
    await page.reload();
    await page.getByRole('button', { name: 'Resultados', exact: true }).click();
    const fin = page.locator('.ten-match[data-id="Af"]');
    await expect(fin.locator('.ten-side').nth(0)).not.toContainText('del grupo');
    await expect(fin.locator('.ten-side').nth(1)).not.toContainText('del grupo');
  });

  test('"Hoy en la cancha" on a phone: today\'s matches in order, the next one marked', async ({ page }) => {
    const v = await publish(S);
    const first = v.matches.filter(m => m.day).sort((a, b) => (a.day + a.start).localeCompare(b.day + b.start))[0];
    const day = first.day;
    const todays = v.matches.filter(m => m.day === day).sort((a, b) => a.start.localeCompare(b.start));
    expect(todays.length).toBeGreaterThan(0);
    // the first match today is over and played; it is just after it ends, in Chile
    await S.call('PUT', '/api/family/tenis/2026/score/' + todays[0].id, ADMIN, { sets: [[4, 2]] });
    const [h, mi] = todays[0].start.split(':').map(Number);
    const len = todays[0].cat === 'kid' ? 25 : 45;
    const chile = new Date(day + 'T00:00:00-03:00').getTime() + ((h * 60 + mi + len + 1) * 60000);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.clock.setFixedTime(new Date(chile));
    await S.open(page, MOM);
    // during the tournament it opens on "Hoy"
    await expect(page.locator('.ten-tabs button.on')).toHaveText('Hoy');
    await expect(page.locator('#ten-today-h')).toHaveText('Hoy en la cancha');
    const rows = page.locator('.ten-today .ten-match');
    await expect(rows).toHaveCount(todays.length);
    await expect(rows.locator('.ten-when b')).toHaveText(todays.map(m => m.start));
    await expect(rows.nth(0)).toHaveClass(/done/);
    await expect(rows.nth(0).locator('.ten-score')).toHaveText('4-2');
    if (todays.length > 1) {
      await expect(rows.nth(1)).toHaveClass(/next/);
      await expect(rows.nth(1).locator('.ten-next')).toHaveText('Siguiente');
      await expect(page.locator('.ten-match.next')).toHaveCount(1);
    }
    // fits the phone: nothing wider than the screen
    const wide = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(wide).toBeLessThanOrEqual(390);
    // a day with no matches says so, and shows the next one
    await page.clock.setFixedTime(new Date('2026-12-26T15:00:00Z'));
    await page.reload();
    await page.getByRole('button', { name: 'Hoy', exact: true }).click();
    await expect(page.locator('.ten-today .fam-empty')).toHaveText('Hoy no hay partidos.');
    await expect(page.locator('.ten-today .ten-match.next')).toHaveCount(1);
  });

  test('the hub shows the tournament\'s card: sign up before the draw, the next match after', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-12-28T14:00:00Z'));
    await S.open(page, DAD, '/familia.html');
    const card = page.locator('a.fam-tenis');
    await expect(card).toHaveAttribute('href', 'tenis.html');
    await expect(card).toContainText('Campeonato de prueba');
    await expect(card).toContainText('Inscríbete y revisa tu nivel');
    await expect(card).toContainText('Todavía no confirmas');
    await expect(page.locator('.fam-more a.fam-morelink[href="tenis.html"]')).toContainText('Campeonato de tenis');
    await publish(S);
    await page.reload();
    await expect(card).toContainText('Próximo partido');
    await expect(card.locator('svg').first()).toBeVisible();
  });
});
