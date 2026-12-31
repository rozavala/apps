// @ts-check
// Árbol familiar on the extended-family site (zavalaguzman.com), on the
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
const COUSIN_MAIL = 'prima.ana@example.com';

// 2026-10-20 is a Tuesday: 23:00 is a school night (the kids' quiet time)
const SCHOOL_NIGHT = '2026-10-20T23:00:00-07:00';

/**
 * @param {import('@playwright/test').Page} page
 * @param {{ admin?: boolean, linked?: boolean, otherFile?: boolean, manual?: boolean, name?: string, named?: boolean, treeId?: string, links?: {email: string, treeId: string}[], recuerdos?: Record<string, number> }} [o]
 */
async function open(page, o = {}) {
  await page.route(/tail57521e\.ts\.net/, r => r.abort());
  const me = { id: ME, name: o.name || (o.admin ? 'Abuela Carmen' : 'Tío Pedro'), named: o.named !== false, lang: 'es', isAdmin: !!o.admin };
  if (o.treeId) me.treeId = o.treeId;
  /** @type {{ files: any, items: any, deletes: string[], puts: string[], links: {email: string, treeId: string}[], linkPuts: any[] }} */
  const server = { files: {}, items: {}, deletes: [], puts: [], links: (o.links || []).slice(), linkPuts: [] };
  await page.route('**/arbol-familiar.html*', (route) => route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: FS.injectPage(PAGE, me) }));
  await page.route('**/api/**', async (route) => {
    const req = route.request(), u = new URL(req.url());
    const json = (status, body) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    if (u.pathname === '/api/ping') return json(200, { status: 'ok' });
    if (u.pathname === '/api/family/people') return json(200, { people: o.admin ? [{ id: ME, name: me.name, email: 'abuela@example.com' }, { id: OTHER, name: 'Prima Ana', email: COUSIN_MAIL }] : [{ id: ME, name: me.name }, { id: OTHER, name: 'Prima Ana' }] });
    if (u.pathname === '/api/family/links') {
      if (!o.admin) return json(403, { error: 'admins only' });
      if (req.method() === 'PUT') {
        const b = JSON.parse(req.postData() || '{}');
        server.linkPuts.push(b);
        server.links = server.links.filter(l => l.email !== b.email);
        if (b.treeId) server.links.push({ email: b.email, treeId: b.treeId });
        server.links.sort((x, y) => x.email.localeCompare(y.email));
      }
      return json(200, { links: server.links });
    }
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
    // Recuerdos' count per tree person: there only while Recuerdos is on
    if (u.pathname === '/api/family/recuerdos/counts' && o.recuerdos) return json(200, { tree: o.recuerdos, historias: Object.keys(o.historias || {}) });
    const hist = /^\/api\/family\/recuerdos\/historias\/(I\d+)$/.exec(u.pathname);
    if (hist && o.historias && o.historias[hist[1]]) return json(200, { key: 't:' + hist[1], person: {}, historia: o.historias[hist[1]] });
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
  await page.evaluate(async ([t, linked, me, other, otherFile, manual]) => {
    // @ts-ignore
    const r = ArbolStore.merge(null, Gedcom.parse(t), { file: 'sample.ged' });
    if (linked) r.store.cfg.map = { [me]: 'I12' };
    if (manual) {
      // a grandchild and her parents' marriage added by hand (man: 1), as the parent does outside the GEDCOM
      r.store.P.M1 = { g: 'Sofía', s: 'Muestra', z: 'F', e: [['BIRT', '2021-03-04', 'Santiago, Chile']], fc: ['F10'], man: 1 };
      r.store.F.F10.c.push('M1');
      r.store.P.M2 = { g: 'Ana', s: 'Prueba', z: 'F', fs: ['MF1'], man: 1 };
      r.store.F.MF1 = { h: 'I20', w: 'M2', man: 1 };
      r.store.P.I20.fs = ['MF1'];
    }
    if (otherFile) r.store.P.I1.a = { files: [{ id: 'f'.repeat(32), type: 'image/png', t: 'De Ana', kids: 1, ts: 1, size: 79, by: other }] };
    // @ts-ignore
    await ArbolDB.put(r.store, Date.now());
    // @ts-ignore
    await Arbol.reload();
  }, [H.sample(), !!o.linked, ME, OTHER, !!o.otherFile, !!o.manual]);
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

  test('people added by hand (man: 1) show like everyone else: no label, no error, in their family', async ({ page }) => {
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await open(page, { linked: true, manual: true });
    await person(page, 'M1');
    const wrap = page.locator('#ar-wrap');
    await expect(page.locator('.ar-person')).toContainText('Sofía');
    await expect(page.locator('.ar-person')).toContainText('sobrina');   // kinship follows the hand-added links
    await expect(wrap).toContainText('Andrés');          // her father, from the GEDCOM family
    await expect(wrap).not.toContainText(/\bman\b|undefined|NaN/);
    await person(page, 'I20');
    await expect(wrap).toContainText('Ana');             // the hand-added wife
    await expect(wrap).not.toContainText(/\bman\b|undefined|NaN/);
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

  test('anyone adds a Google Photos album: a button on the person; only real album links; who added it removes it', async ({ page }) => {
    const server = await open(page, { linked: true });
    await person(page, DEAD);
    await page.locator('[data-act="fileadd"]').click();
    for (const bad of ['https://example.com/album/abcdef', 'javascript:alert(1)', 'https://photos.google.com/photo/abcdef', 'https://photos.google.com.example.com/share/abcdef']) {
      await page.locator('#ar-lurl').fill(bad);
      await page.locator('[data-act="linkadd"]').click();
      await expect(page.locator('.ar-galadd [role="status"]')).toContainText('no es el enlace');
    }
    await page.locator('#ar-lurl').fill('https://photos.google.com/album/abcdefgh');
    await page.locator('[data-act="linkadd"]').click();
    await expect(page.locator('.ar-galadd [role="status"]')).toContainText('solo lo puedes abrir tú');
    await expect(page.locator('.ar-galbums')).toHaveCount(0);
    await page.locator('#ar-lurl').fill('photos.app.goo.gl/InventadoAbc123?x=1');
    await page.locator('#ar-ltitle').fill('Fotos <b>de Giuseppe</b>');
    await page.locator('[data-act="linkadd"]').click();
    const btn = page.locator('.ar-galbums a');
    await expect(btn).toHaveAttribute('href', 'https://photos.app.goo.gl/InventadoAbc123');
    await expect(btn).toHaveAttribute('target', '_blank');
    await expect(btn).toHaveAttribute('data-seen', 'arbol:fotos:' + DEAD);
    await expect(btn).toContainText('Fotos <b>de Giuseppe</b>');
    if (process.env.ACT_SHOTS) await page.screenshot({ path: path.join(process.env.ACT_SHOTS, 'arbol-album.png'), fullPage: true });
    await expect.poll(() => server.puts.some(p => p === '_household/family_tree')).toBe(true);
    await page.locator('[data-act="linkdel"]').click();
    await expect(page.locator('.ar-galbums')).toHaveCount(0);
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

  test('the search starts from the name the family knows them by, living people first, and nothing is linked until a tap', async ({ page }) => {
    const server = await open(page, { name: 'Tomás' });
    await expect(page.locator('#ar-meq')).toHaveValue('Tomás');
    // two Tomás: one who died long ago (first in the file) and a living one (first here)
    const picks = page.locator('[data-act=linkme]');
    await expect(picks).toHaveCount(2);
    await expect(picks.nth(0)).toHaveAttribute('data-id', 'I25');
    await expect(picks.nth(1)).toHaveAttribute('data-id', 'I7');
    // @ts-ignore
    expect(await page.evaluate((me) => [Arbol.state().me, Arbol.tree().cfg.map[me] || null], ME)).toEqual([null, null]);
    expect(server.puts).not.toContain('_household/family_tree');
    await picks.nth(0).click();
    await expect(page.locator('#ar-meq')).toHaveCount(0);
    // @ts-ignore
    expect(await page.evaluate((me) => Arbol.tree().cfg.map[me], ME)).toBe('I25');
  });

  test('a full name still finds a living person who shows by first name only', async ({ page }) => {
    await open(page, { name: 'Tía Marta Soto' });
    await expect(page.locator('#ar-meq')).toHaveValue('Tía Marta Soto');
    // privacy is on: the living Marta is just "Marta", so no one has all three words;
    // the longer words find her first, then the Sotos who have died
    await expect(page.locator('[data-act=linkme]').first()).toHaveAttribute('data-id', GRANDMA);
    await expect(page.locator('[data-act=linkme][data-id=I9]')).toHaveCount(1);
    // a search with nobody in it says so
    await page.fill('#ar-meq', 'Zzyzx');
    await expect(page.locator('#ar-meres')).toContainText('No encontramos ese nombre');
  });

  test('a name still made from the email: the box starts empty, ready to type in', async ({ page }) => {
    await open(page, { name: 'Abuela', named: false });
    await expect(page.locator('#ar-meq')).toHaveValue('');
    await expect(page.locator('#ar-meq')).toBeFocused();
    await expect(page.locator('[data-act=linkme]')).toHaveCount(0);
    await expect(page.locator('.ar-empty')).toContainText('Busca tu nombre y tócalo');
  });

  test('linked by an admin by email: the tree starts from them, no question, and the tree is not rewritten', async ({ page }) => {
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    const server = await open(page, { treeId: GRANDMA });
    await expect(page.locator('.ar-head')).toBeVisible();
    await expect(page.locator('#ar-meq')).toHaveCount(0);
    // @ts-ignore
    expect(await page.evaluate(() => zsFamilyMe().treeId)).toBe(GRANDMA);
    // @ts-ignore
    expect(await page.evaluate(() => Arbol.state().me)).toBe(GRANDMA);
    // the email link is not copied into the tree
    // @ts-ignore
    expect(await page.evaluate((me) => Arbol.tree().cfg.map[me] || null, ME)).toBe(null);
    await page.waitForFunction(() => document.readyState === 'complete');
    expect(server.puts).not.toContain('_household/family_tree');
    expect(errors).toEqual([]);
  });

  test('a person with memories in Recuerdos gets "Recuerdos (N)", a link to their page there; none while Recuerdos is off', async ({ page }) => {
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await open(page, { linked: true, recuerdos: { [DEAD]: 3, I999: 2 } });
    await person(page, DEAD);
    const link = page.getByRole('link', { name: 'Recuerdos (3)' });
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute('href', 'recuerdos.html?persona=t%3A' + DEAD);
    await person(page, GRANDMA);
    await expect(page.locator('.ar-recu')).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('"Su historia" on a person\'s page: the text, its links to the memories; an admin may write one for anyone else', async ({ page }) => {
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    const historias = { [DEAD]: { text: 'Llegó en <b>barco</b>.\n\nLe gustaban [los asados](v-cinta-01-01).' } };
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, { linked: true, admin: true, recuerdos: {}, historias });
    await person(page, DEAD);
    const sec = page.locator('.ar-historia');
    await expect(sec.locator('p').first()).toHaveText('Llegó en <b>barco</b>.');
    await expect(sec.getByRole('link', { name: 'los asados' })).toHaveAttribute('href', 'recuerdos.html#v-cinta-01-01');
    await expect(sec.getByRole('link', { name: 'Editar en Recuerdos' })).toHaveAttribute('href', 'recuerdos.html?persona=t%3A' + DEAD);
    if (process.env.ARBOL_SHOTS) await page.screenshot({ path: process.env.ARBOL_SHOTS + '/arbol-historia.png', fullPage: true });
    await person(page, GRANDMA);
    await expect(sec).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Escribir su historia' })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('"Su historia": who is not an admin gets "Corregir un dato", and no "Escribir su historia"', async ({ page }) => {
    await open(page, { linked: true, recuerdos: {}, historias: { [DEAD]: { text: 'Una vida.' } } });
    await person(page, DEAD);
    await expect(page.locator('.ar-historia')).toContainText('Corregir un dato en Recuerdos');
    await person(page, GRANDMA);
    await expect(page.locator('.ar-hwrite, .ar-historia')).toHaveCount(0);
  });

  test('Recuerdos off: no memories link on a person', async ({ page }) => {
    await open(page, { linked: true });
    await person(page, DEAD);
    await expect(page.locator('.ar-actions')).toBeVisible();
    await expect(page.locator('.ar-recu')).toHaveCount(0);
  });

  test('an email link to someone no longer in the tree asks the question instead', async ({ page }) => {
    await open(page, { treeId: 'I999', name: 'Marta' });
    await expect(page.locator('#ar-meq')).toHaveValue('Marta');
    // @ts-ignore
    expect(await page.evaluate(() => Arbol.state().me)).toBe(null);
  });

  test('a link in the tree wins over the email link', async ({ page }) => {
    await open(page, { linked: true, treeId: 'I22' });
    // @ts-ignore
    expect(await page.evaluate(() => Arbol.state().me)).toBe(GRANDMA);
  });

  test('an admin links an email to someone in the tree before they sign in, and unlinks it', async ({ page }) => {
    const server = await open(page, { admin: true, linked: true, links: [{ email: COUSIN_MAIL, treeId: 'I22' }] });
    await page.click('[data-act=parent]');
    const sec = page.locator('#ar-links');
    await expect(sec.locator('h3')).toHaveText('3. Vincular por correo');
    await expect(page.locator('.ar-psec h3', { hasText: 'Privacidad' })).toHaveText('4. Privacidad');
    await expect(sec.locator('.ar-lrow')).toHaveCount(1);
    await expect(sec.locator('.ar-lrow')).toContainText(COUSIN_MAIL);
    await expect(sec.locator('.ar-lrow')).toContainText('Julia Cruz');
    // the signed-in cousin's row says who the email link makes her
    await expect(page.locator('.ar-krow').nth(1)).toContainText('Julia Cruz');
    await expect(page.locator('.ar-krow').nth(1)).toContainText('por su correo');

    // a person needs an email first
    await page.fill('#ar-lq', 'Tomás');
    await sec.locator('[data-act=lpick]').first().click();
    await expect(page.locator('.zsd-toast')).toContainText('correo válido');
    expect(server.linkPuts).toEqual([]);
    // an admin sees full names; the living come first here too
    await page.fill('#ar-lmail', ' Sobrina.Sofia@Example.com ');
    await expect(sec.locator('[data-act=lpick]').first()).toHaveAttribute('data-id', 'I25');
    await expect(sec.locator('[data-act=lpick]').first()).toContainText('Tomás Ejemplo');
    await sec.locator('[data-act=lpick]').first().click();
    await expect(sec.locator('.ar-lrow')).toHaveCount(2);
    expect(server.linkPuts).toEqual([{ email: 'sobrina.sofia@example.com', treeId: 'I25' }]);
    await expect(sec.locator('.ar-lrow', { hasText: 'sobrina.sofia@example.com' })).toContainText('Tomás Ejemplo');
    await expect(page.locator('#ar-lmail')).toHaveValue('');
    await expect(page.locator('#ar-lq')).toHaveValue('');

    // unlink the cousin's email
    await sec.locator('.ar-lrow', { hasText: COUSIN_MAIL }).locator('[data-act=lunlink]').click();
    await expect(sec.locator('.ar-lrow')).toHaveCount(1);
    expect(server.linkPuts[1]).toEqual({ email: COUSIN_MAIL, treeId: null });
    await expect(page.locator('.ar-krow').nth(1)).toContainText('Sin elegir todavía');

    // linking a signed-in person in the tree itself still works, and the tree is untouched by the email links
    await page.fill('#ar-kq-' + OTHER, 'Julia');
    await page.locator('.ar-krow').nth(1).locator('[data-act=link]').first().click();
    // @ts-ignore
    expect(await page.evaluate((o) => Arbol.tree().cfg.map[o], OTHER)).toBe('I22');
    // @ts-ignore
    expect(Object.keys(await page.evaluate(() => Arbol.tree().cfg.map)).sort()).toEqual([OTHER, ME].sort());
  });

  test('the email links are not shown to someone who is not an admin', async ({ page }) => {
    const seen = [];
    page.on('request', r => { if (r.url().includes('/api/family/links')) seen.push(r.url()); });
    await open(page, { linked: true });
    await expect(page.locator('#ar-links')).toHaveCount(0);
    await expect(page.locator('[data-act=parent]')).toHaveCount(0);
    expect(seen).toEqual([]);
  });
});
