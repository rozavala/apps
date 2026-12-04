// @ts-check
// Árbol familiar on the extended-family site (apps.rozavala.com), on the
// FICTIONAL sample family (tests/helpers/gedcom-samples.js). The page is the
// real file with the tags the family server writes into it
// (vps/family-site.js injectPage); its server, the page's own origin there,
// is a fake one inside the test. People and emails are invented.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const H = require('../helpers/gedcom-samples.js');
const FS = require('../../vps/family-site.js');

const PAGE = fs.readFileSync(path.join(__dirname, '..', '..', 'arbol-familiar.html'), 'utf8');
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGP8z8DAwMDAxMDAwMDAAAANHQEDasKb6QAAAABJRU5ErkJggg==', 'base64');
const ME = 'p0123456789ab';
const OTHER = 'p00000000000a';
const DEAD = 'I1';       // Giuseppe Ejemplo, who died long ago
const GRANDMA = 'I12';   // Marta, living

// 2026-10-20 is a Tuesday: 23:00 is a school night (the kids' quiet time)
const SCHOOL_NIGHT = '2026-10-20T23:00:00-07:00';

/**
 * @param {import('@playwright/test').Page} page
 * @param {{ admin?: boolean, linked?: boolean, otherFile?: boolean }} [o]
 */
async function open(page, o = {}) {
  await page.route(/tail57521e\.ts\.net/, r => r.abort());
  const me = { id: ME, name: o.admin ? 'Abuela Carmen' : 'Tío Pedro', named: true, lang: 'es', isAdmin: !!o.admin };
  const server = { files: {}, items: {}, deletes: [], puts: [] };
  await page.route('**/arbol-familiar.html*', (route) => route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: FS.injectPage(PAGE, me) }));
  await page.route('**/api/**', async (route) => {
    const req = route.request(), u = new URL(req.url());
    const json = (status, body) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    if (u.pathname === '/api/ping') return json(200, { status: 'ok' });
    if (u.pathname === '/api/family/people') return json(200, { people: [{ id: ME, name: me.name }, { id: OTHER, name: 'Prima Ana' }] });
    let m = /^\/api\/files\/arbol\/([a-f0-9]{32})$/.exec(u.pathname);
    if (m) {
      const id = m[1];
      if (req.method() === 'PUT') { server.files[id] = { type: req.headers()['content-type'], body: req.postDataBuffer() }; return json(200, { status: 'saved' }); }
      if (req.method() === 'DELETE') { server.deletes.push(id); delete server.files[id]; return json(200, { status: 'deleted' }); }
      const f = server.files[id];
      return f ? route.fulfill({ status: 200, contentType: f.type, body: f.body }) : json(404, { error: 'not found' });
    }
    m = /^\/api\/kids\/([^/]+)\/([^/]+)$/.exec(u.pathname);
    if (m && req.method() === 'PUT') { server.puts.push(m[1] + '/' + m[2]); server.items[m[1] + '/' + m[2]] = JSON.parse(req.postData() || 'null'); return json(200, { status: 'saved' }); }
    if (m) return json(200, server.items[m[1] + '/' + m[2]] || null);
    if (/^\/api\/kids\/[^/]+$/.test(u.pathname)) return json(200, {});
    return json(404, { error: 'not found' });
  });
  await page.addInitScript(() => {
    // the kids' quiet time, on: it must not apply here
    localStorage.setItem('zs_off_hours', JSON.stringify({ enabled: true, start: '21:00', end: '07:20', days: [1, 2, 3, 4, 5] }));
    // count service worker registrations (pwa.js registers on load everywhere else)
    /** @type {any} */ (window).__swCalls = 0;
    const sw = navigator.serviceWorker;
    if (sw) { const reg = sw.register.bind(sw); sw.register = function() { /** @type {any} */ (window).__swCalls++; return reg.apply(null, arguments); }; }
  });
  await page.clock.install({ time: new Date(SCHOOL_NIGHT) });
  await page.goto('/arbol-familiar.html');
  await page.waitForFunction(() => /** @type {any} */ (window).CloudSync && /** @type {any} */ (window).CloudSync.online);
  await page.evaluate(async ([t, linked, me, other, otherFile]) => {
    // @ts-ignore
    const r = ArbolStore.merge(null, Gedcom.parse(t), { file: 'sample.ged' });
    if (linked) r.store.cfg.map = { [me]: 'I12' };
    if (otherFile) r.store.P.I1.a = { files: [{ id: 'f'.repeat(32), type: 'image/png', t: 'De Ana', kids: 1, ts: 1, size: 79, by: other }] };
    // @ts-ignore
    await ArbolDB.put(r.store, Date.now());
    // @ts-ignore
    await Arbol.reload();
  }, [H.sample(), !!o.linked, ME, OTHER, !!o.otherFile]);
  return server;
}
async function person(page, id) {
  await page.evaluate((id) => { const b = document.createElement('button'); b.setAttribute('data-act', 'person'); b.setAttribute('data-id', id); document.getElementById('ar-wrap').appendChild(b); b.click(); }, id);
  await expect(page.locator('.ar-person')).toBeVisible();
}

test.describe('Árbol familiar on the family site', () => {
  test('the signed-in person is the user: home goes to the family hub, no PIN, no quiet time, no service worker', async ({ page }) => {
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await open(page, { linked: true });
    await expect(page.locator('#zs-nav .home-btn')).toHaveAttribute('href', '/');
    await expect(page.locator('#ubName')).toHaveText('Tío Pedro');
    await expect(page.locator('#zs-star-count')).toHaveCount(0);
    // a grown-up: the deepest level, and their own data under their id
    // @ts-ignore
    expect(await page.evaluate(() => Arbol.state())).toMatchObject({ tier: 'expert', me: GRANDMA });
    // @ts-ignore
    expect(await page.evaluate(() => getUserAppKey('zs_arbol_'))).toBe('zs_arbol_' + ME);
    await expect(page.locator('#off-hours-overlay')).toHaveCount(0);
    await expect(page.locator('#timer-lock-overlay')).toHaveCount(0);
    // not an admin: no 🔒 area at all
    await expect(page.locator('[data-act=parent]')).toHaveCount(0);
    await page.waitForFunction(() => document.readyState === 'complete');
    expect(await page.evaluate(() => /** @type {any} */ (window).__swCalls)).toBe(0);
    // the sync server is this site, and only this person's data is asked for
    // @ts-ignore
    expect(await page.evaluate(() => CloudSync.server)).toBe(new URL(page.url()).origin);
    expect(errors).toEqual([]);
  });

  test('someone new finds themselves in the tree and the tree starts from them', async ({ page }) => {
    const server = await open(page);
    await expect(page.locator('#ar-meq')).toBeVisible();
    await page.fill('#ar-meq', 'Marta');
    await page.locator('[data-act=linkme]', { hasText: 'Marta' }).click();
    await expect(page.locator('#ar-meq')).toHaveCount(0);
    // @ts-ignore
    expect(await page.evaluate(() => Arbol.state().me)).toBe(GRANDMA);
    // @ts-ignore
    expect(await page.evaluate((me) => Arbol.tree().cfg.map[me], ME)).toBe(GRANDMA);
    await expect.poll(() => server.puts.includes('_household/family_tree')).toBe(true);
  });

  test('anyone adds a photo, and may delete what they added, not what others added', async ({ page }) => {
    const server = await open(page, { linked: true, otherFile: true });
    await person(page, DEAD);
    // no PIN, no parent panel: an "add" button
    await expect(page.locator('[data-act=fileunlock]')).toHaveCount(0);
    await page.click('[data-act=fileadd]');
    await page.fill('#ar-ftitle', 'Retrato');
    await page.setInputFiles('#ar-fup', [{ name: 'retrato.png', mimeType: 'image/png', buffer: PNG }]);
    await expect(page.locator('.ar-fpanel [role=status]')).toContainText('1 guardado');
    // @ts-ignore
    const files = await page.evaluate(() => Arbol.tree().P.I1.a.files);
    expect(files.map(f => [f.t, f.by || null])).toEqual([['De Ana', OTHER], ['Retrato', ME]]);
    // only their own shows up to delete
    await expect(page.locator('.ar-fpanel .ar-flist li')).toHaveCount(1);
    await expect(page.locator('.ar-fpanel .ar-flist li')).toContainText('Retrato');
    await page.locator('.ar-fpanel [data-act=filedel]').click();
    await page.click('.zsd-ok');
    await expect(page.locator('.ar-fpanel .ar-flist li')).toHaveCount(0);
    expect(server.deletes.sort()).toEqual([files[1].id, files[1].th].sort());
    // the GEDCOM import and the tree's settings are not reachable
    await expect(page.locator('[data-act=parent]')).toHaveCount(0);
    await expect(page.locator('#ar-file')).toHaveCount(0);
  });

  test('an admin opens the 🔒 area without a PIN and links the family\'s people', async ({ page }) => {
    await open(page, { admin: true, linked: true });
    await page.click('[data-act=parent]');
    await expect(page.locator('.zsd-input')).toHaveCount(0);
    await expect(page.locator('.ar-head')).toContainText('Administrar');
    await expect(page.locator('#ar-file')).toHaveCount(1);
    await expect(page.locator('.ar-psec h3', { hasText: '¿Quién es cada persona en el árbol?' })).toBeVisible();
    await expect(page.locator('.ar-krow')).toHaveCount(2);
    await expect(page.locator('.ar-krow').nth(1)).toContainText('Prima Ana');
    await page.fill('#ar-kq-' + OTHER, 'Julia');
    await page.locator('.ar-krow').nth(1).locator('[data-act=link]').first().click();
    // @ts-ignore
    expect(await page.evaluate((o) => Arbol.tree().cfg.map[o], OTHER)).toBe('I22');
    await expect(page.locator('[data-act=removetree]')).toBeVisible();
  });
});
