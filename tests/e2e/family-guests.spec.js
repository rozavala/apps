// @ts-check
// Guests ("invitados") on the family site, in a browser at phone width
// (360 px): an admin adds a guest with a host in the hub's settings, the
// guest is picked in Navidad (who plays a role, who brings something) under
// "Invitados" with the «invitado» tag, and the hub's family views (the
// birthdays) leave guests out. The pages are the real files with the tags the
// family server writes into them (vps/family-site.js injectPage); /api/...
// goes to the real handler on 127.0.0.1 over a temporary folder, with
// Cloudflare Access played by tests/helpers/fake-access.js. Nothing reaches a
// real server. Every person, email and date is invented.
//
// GUESTS_SHOTS=<folder> saves two screenshots there (for a PR); without it nothing is written.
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
const PAGES = { navidad: fs.readFileSync(path.join(REPO, 'navidad.html'), 'utf8'), familia: fs.readFileSync(path.join(REPO, 'familia.html'), 'utf8') };
const ADMIN = 'organiza@example.com';
const SHOTS = process.env.GUESTS_SHOTS || '';
const NOW = new Date('2026-12-05T18:00:00Z');
const key = FA.makeKey('guests-e2e');

// Pedro (T2) and his daughter Sofía (T3, birthday on 9 December); Raúl (T10), a cousin from
// another branch, in the tree with a birthday on 8 December: he will be a guest.
const TREE = {
  v: 1, imp: null, cfg: { map: {} },
  P: {
    T2: { g: 'Pedro', s: 'Prueba', e: [['BIRT', '4 MAR 1980']], fs: ['F2'] },
    T3: { g: 'Sofía', s: 'Prueba', e: [['BIRT', '9 DEC 2017']], fc: ['F2'] },
    T10: { g: 'Raúl', s: 'Visita', e: [['BIRT', '8 DEC 1982']] }
  },
  F: { F2: { h: 'T2', c: ['T3'] } }
};

/** @type {any} */ let jwks;
test.beforeAll(async () => { jwks = await FA.jwksServer([key]); });
test.afterAll(async () => { await new Promise(r => jwks.server.close(r)); });

async function shot(target, name) {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  await target.screenshot({ path: path.join(SHOTS, name) });
}

async function site() {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'guests-e2e-'));
  const dir = path.join(dataDir, '_household');
  fs.mkdirSync(dir, { recursive: true });
  const d = zlib.gzipSync(Buffer.from(JSON.stringify(TREE))).toString('base64');
  fs.writeFileSync(path.join(dir, 'family_tree_1.json'), JSON.stringify({ i: 1, ts: 7, d }));
  fs.writeFileSync(path.join(dir, 'family_tree.json'), JSON.stringify({ v: 2, ts: 7, parts: 1, enc: 'gzip64', len: d.length, people: 3 }));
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
  ids.pedro = (await call('POST', '/api/family/members', ADMIN, { treeId: 'T2' })).body.id;
  ids.sofia = (await call('POST', '/api/family/members', ADMIN, { treeId: 'T3' })).body.id;
  // a guest who is in the tree (his birthday is in the next 30 days, like Sofía's)
  ids.raul = (await call('POST', '/api/family/members', ADMIN, { treeId: 'T10', guest: true, host: ids.pedro })).body.id;
  const N = '/api/family/navidad/2026';
  await call('PUT', N + '/settings', ADMIN, { title: 'Navidad de prueba', date: '2026-12-24', time: '13:00', place: 'Casa de los abuelos', program: [] });
  await call('POST', N + '/roles', ADMIN, { name: 'Pastor 1', group: 'pastores', art: 'pastor', member: null, costume: [{ text: 'bastón' }] });
  await call('POST', N + '/roles', ADMIN, { name: 'María', group: 'familia', art: 'maria', member: ids.sofia, costume: [] });
  await call('POST', N + '/bring', ADMIN, { text: 'Pan de pascua' });
  return {
    ids, call,
    members: () => JSON.parse(fs.readFileSync(path.join(dataDir, '_members.json'), 'utf8')).members,
    doc: () => JSON.parse(fs.readFileSync(path.join(dataDir, '_navidad', '2026.json'), 'utf8')),
    close: async () => { await new Promise(r => server.close(r)); fs.rmSync(dataDir, { recursive: true, force: true }); },
    async open(page, as, url) {
      await page.route(/tail57521e\.ts\.net/, r => r.abort());
      await page.route(/google|gstatic|googleapis/, r => r.abort());
      await page.clock.setFixedTime(NOW);
      const me = (await call('GET', '/api/me', as)).body;
      const tags = { id: me.id, name: me.name, named: me.named, lang: me.lang, isAdmin: me.isAdmin, treeId: me.treeId };
      await page.route('**/navidad.html*', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: FS.injectPage(PAGES.navidad, tags) }));
      await page.route('**/familia.html', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: FS.injectPage(PAGES.familia, tags) }));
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

test.describe('guests (invitados)', () => {
  /** @type {any} */ let S;
  test.beforeEach(async () => { S = await site(); });
  test.afterEach(async () => { await S.close(); });

  test('an admin adds a guest with a host; the hub\'s birthdays leave guests out; nothing wider than 360 px', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 });
    await S.open(page, ADMIN, '/familia.html');
    // the family's birthdays (in Personas): Sofía, not the guest Raúl (both within 30 days)
    await page.locator('#fam-door-personas').click();
    const bdays = page.locator('#fam-g-personas .fam-bdlist');
    await expect(bdays).toContainText('Sofía Prueba');
    await expect(bdays).not.toContainText('Raúl');
    await page.locator('#fam-admin summary').click();
    const guests = page.locator('.fam-glist');
    await expect(guests.locator('.fam-mrow')).toHaveCount(1);
    await expect(guests).toContainText('Raúl Visita');
    await expect(guests).toContainText('Invitado por Pedro Prueba');
    await page.getByRole('button', { name: 'Agregar invitado' }).click();
    await expect(page.getByRole('heading', { name: 'Un invitado nuevo' })).toBeVisible();
    await page.locator('#fam-mname').fill('Bruno Visita');
    await page.locator('#fam-mnick').fill('Brunito');
    // who invited him: Raúl, himself a guest (the "Invitados" group of the picker)
    await expect(page.locator('#fam-mhost optgroup[label="Familia"] option')).toHaveText(['Organiza', 'Pedro Prueba', 'Sofía Prueba']);
    await expect(page.locator('#fam-mhost optgroup[label="Invitados"] option')).toHaveText(['Raúl Visita']);
    await page.locator('#fam-mhost').selectOption({ label: 'Raúl Visita' });
    await page.locator('.fam-mform [data-act="msave"]').click();
    await expect(page.locator('.fam-members .fam-msg')).toHaveText('Invitado guardado.');
    await expect(guests.locator('.fam-mrow')).toHaveCount(2);
    const bruno = guests.locator('.fam-mrow', { hasText: 'Bruno Visita' });
    await expect(bruno.locator('.fam-guest')).toHaveText('invitado');
    await expect(bruno).toContainText('Invitado por Raúl Visita');
    const id = Object.keys(S.members()).find(k => S.members()[k].name === 'Bruno Visita');
    expect(S.members()[id]).toMatchObject({ name: 'Bruno Visita', nick: 'Brunito', guest: true, host: S.ids.raul });
    // the family's list does not have him
    await expect(page.locator('.fam-members > .fam-mlist:not(.fam-glist)')).not.toContainText('Bruno');
    // an existing member switches between Familia and Invitado
    await bruno.getByRole('button', { name: 'Editar' }).click();
    await expect(page.locator('.fam-seg [data-guest="1"]')).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: 'Cancelar' }).click();
    // the hub (outside the admins' settings) still lists no guest
    await expect(page.locator('.fam-bdlist')).not.toContainText('Bruno');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    await shot(page.locator('.fam-members'), 'guests-1-admin-360.png');
  });

  test('Navidad: the guest is picked for a role and to bring something, under "Invitados", with the tag', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 });
    await S.call('POST', '/api/family/members', ADMIN, { name: 'Bruno Visita', guest: true, host: S.ids.raul });
    const bruno = Object.keys(S.members()).find(k => S.members()[k].name === 'Bruno Visita');
    await S.open(page, ADMIN, '/navidad.html?tab=reparto');
    // a role: "Quién lo hace" has the family, then the guests
    await page.locator('.nav-poster .nav-rbtn', { hasText: 'Pastor 1' }).click();
    await page.getByRole('button', { name: 'Editar papel' }).click();
    const who = page.locator('[data-rf="member"]');
    await expect(who.locator('optgroup[label="Familia"] option')).toHaveText(['Organiza', 'Pedro Prueba', 'Sofía Prueba (9)']);
    await expect(who.locator('optgroup[label="Invitados"] option')).toHaveText(['Bruno Visita · invitado', 'Raúl Visita · invitado']);
    await who.selectOption(bruno);
    await page.getByRole('button', { name: 'Guardar papel' }).click();
    await expect(page.locator('.nav-rfull')).toContainText('Bruno Visita');
    await expect(page.locator('.nav-rfull .fam-guest')).toHaveText('invitado');
    expect(S.doc().roles.find(r => r.name === 'Pastor 1').member).toBe(bruno);
    // who brings what: the organizer names a guest
    await page.getByRole('button', { name: 'El día' }).click();
    const item = page.locator('.nav-bitem', { hasText: 'Pan de pascua' });
    const by = item.locator('select[data-bby]');
    await expect(by.locator('optgroup[label="Invitados"] option')).toHaveText(['Bruno Visita · invitado', 'Raúl Visita · invitado']);
    await by.selectOption(bruno);
    await expect(item.locator('.nav-bwho')).toContainText('Lo lleva Bruno Visita');
    await expect(item.locator('.nav-bwho .fam-guest')).toHaveText('invitado');
    expect(S.doc().bring.find(b => b.text === 'Pan de pascua').by).toBe(bruno);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    await shot(page.locator('.nav-bring'), 'guests-2-navidad-bring-360.png');
  });
});
