// @ts-check
// Árbol familiar's Relatives view (js/arbol-desc.js), in the browser, on both sites, on a
// FICTIONAL family (tests/helpers/relatives-sample.js). The sync server is never reached,
// the family site's server is a fake one inside the test, and nothing real is ever used.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const R = require('../helpers/relatives-sample.js');
const FS = require('../../vps/family-site.js');

const PAGE = fs.readFileSync(path.join(__dirname, '..', '..', 'arbol-familiar.html'), 'utf8');
const ME = 'p0123456789ab';

// The household site: a kid (Lucas, R1) of the given age
async function openKid(page, o = {}) {
  const { age = 10, cfg = {} } = o;
  await page.route(/tail57521e\.ts\.net/, r => r.abort());
  await page.addInitScript((age) => {
    if (!localStorage.getItem('zs_profiles')) {
      const p = { name: 'Lucas', color: 'blue', age, avatar: '🦊', lang: 'en' };
      localStorage.setItem('zs_profiles', JSON.stringify([p]));
      localStorage.setItem('zs_active_user', JSON.stringify(p));
    }
  }, age);
  await page.goto('/arbol-familiar.html');
  await page.evaluate(async ([text, me, cfg]) => {
    // @ts-ignore
    const r = ArbolStore.merge(null, Gedcom.parse(text), { file: 'relatives.ged' });
    r.store.cfg = Object.assign({ map: { lucas: me }, notes: 0, living: 0 }, cfg);
    // @ts-ignore
    await ArbolDB.put(r.store, Date.now());
    // @ts-ignore
    await Arbol.reload();
  }, [R.relatives(), R.LUCAS, cfg]);
}

// The extended-family site: a grown-up (Valentina, R30) signed in, the page as the family server sends it
async function openFamily(page) {
  await page.route(/tail57521e\.ts\.net/, r => r.abort());
  const me = { id: ME, name: 'Valentina', named: true, lang: 'es', isAdmin: false };
  await page.route('**/arbol-familiar.html*', (route) => route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: FS.injectPage(PAGE, me) }));
  await page.route('**/api/**', (route) => {
    const u = new URL(route.request().url());
    const json = (status, body) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    if (u.pathname === '/api/ping') return json(200, { status: 'ok' });
    if (u.pathname === '/api/family/people') return json(200, { people: [{ id: ME, name: me.name }] });
    if (/^\/api\/kids\/[^/]+\/[^/]+$/.test(u.pathname)) return route.request().method() === 'PUT' ? json(200, { status: 'saved' }) : json(200, null);
    if (/^\/api\/kids\/[^/]+$/.test(u.pathname)) return json(200, {});
    return json(404, { error: 'not found' });
  });
  await page.goto('/arbol-familiar.html');
  await page.evaluate(async ([text, me, treeId]) => {
    // @ts-ignore
    const r = ArbolStore.merge(null, Gedcom.parse(text), { file: 'relatives.ged' });
    r.store.cfg.map = { [me]: treeId };
    // @ts-ignore
    await ArbolDB.put(r.store, Date.now());
    // @ts-ignore
    await Arbol.reload();
  }, [R.relatives(), ME, R.VALENTINA]);
}

const card = (page, id) => page.locator(`.ar-pcard[data-id="${id}"]`).first();
// @ts-ignore
const state = (page) => page.evaluate(() => Arbol.state());

// Is the card inside the tree's box on screen?
async function inView(page, id) {
  const box = await page.locator('#ar-tree').boundingBox(), c = await card(page, id).boundingBox();
  return !!(box && c && c.x >= box.x - 1 && c.y >= box.y - 1 && c.x + c.width <= box.x + box.width + 1 && c.y + c.height <= box.y + box.height + 1);
}

// Drag the chart (as a finger would) until the card is in view
async function dragTo(page, id) {
  for (let i = 0; i < 8 && !(await inView(page, id)); i++) {
    const box = await page.locator('#ar-tree').boundingBox(), c = await card(page, id).boundingBox();
    if (!box || !c) throw new Error('no tree');
    const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
    const dx = Math.max(-140, Math.min(140, cx - (c.x + c.width / 2))), dy = Math.max(-140, Math.min(140, cy - (c.y + c.height / 2)));
    await page.mouse.move(cx, cy);
    await page.mouse.down(); await page.mouse.move(cx + dx, cy + dy, { steps: 6 }); await page.mouse.up();
  }
  expect(await inView(page, id)).toBe(true);
}

test.describe('Árbol: the Relatives view on the household site', () => {
  test('switch to Relatives, pick the side and the start, tap a cousin to open their page (phone)', async ({ page }) => {
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.setViewportSize({ width: 390, height: 844 });
    await openKid(page);
    await page.click('[data-to=tree]');
    // Ancestors first, as always
    await expect(page.locator('[data-act=tmode][data-m=anc]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.ar-pcard')).toHaveCount(7);
    await page.click('[data-act=tmode][data-m=rel]');
    await expect(page.locator('.ar-h2')).toHaveText('Lucas’s relatives');
    // from the grandparents, father’s side: the reader in view, highlighted, with the cousins around him
    const me = page.locator('.ar-pcard.me');
    await expect(me).toHaveCount(1);
    await expect(me).toContainText('You');
    expect(await inView(page, R.LUCAS)).toBe(true);
    await expect(page.locator('.ar-rlev .ar-chip.on')).toHaveText('Grandparents → cousins');
    await expect(page.locator('.ar-rside .ar-chip')).toHaveText(['Prueba side', 'Ejemplar side']);
    await expect(card(page, 'R25')).toContainText('1st cousin');
    await expect(card(page, 'R20')).toContainText('uncle');
    await expect(card(page, 'R4')).toContainText('sister');
    await expect(card(page, 'R24')).toContainText('once removed');
    await expect(page.locator('.ar-pcard.rel')).toHaveCount(18 + 1);         // 18 blood relatives, and his mother beside his father
    // the other side
    await page.click('.ar-rside .ar-chip >> text=Ejemplar side');
    await expect(card(page, 'R44')).toContainText('1st cousin');
    await expect(card(page, 'R25')).toHaveCount(0);
    expect(await inView(page, R.LUCAS)).toBe(true);
    // further up: second cousins
    await page.click('[data-act=tlev][data-n="3"]');
    await expect(page.locator('.ar-rside .ar-chip')).toHaveText(['Prueba side', 'Ejemplar side']);
    await expect(page.locator('.ar-rside .ar-chip.on')).toHaveText('Prueba side');
    await expect(card(page, 'R55')).toContainText('2nd cousin');
    await expect(page.locator('.ar-rgen .ar-chip')).toHaveText(['3', '4']);
    // closer: the parents, brothers and sisters, no sides
    await page.click('[data-act=tlev][data-n="1"]');
    await expect(page.locator('.ar-rside')).toHaveCount(0);
    await expect(page.locator('.ar-pcard')).toHaveCount(4);
    // back to the grandparents, and a cousin's page
    await page.click('[data-act=tlev][data-n="2"]');
    await dragTo(page, 'R25');
    await card(page, 'R25').click();
    await expect(page.locator('.ar-pinfo h2')).toContainText('Camila');
    await expect(page.locator('.ar-rel')).toContainText('Is your 1st cousin');
    await page.click('[data-act=back]');
    await expect(page.locator('.ar-pcard.me')).toBeVisible();
    // the choice is remembered for this kid: mode, start and side
    expect((await state(page)).tree).toMatchObject({ m: 'rel', l: 2, s: 0 });
    await page.reload();
    await page.click('[data-to=tree]');
    await expect(page.locator('.ar-pcard.me')).toBeVisible();
    await expect(page.locator('[data-act=tmode][data-m=rel]')).toHaveAttribute('aria-pressed', 'true');
    // @ts-ignore
    expect(await page.evaluate(() => Arbol.data().tv)).toMatchObject({ m: 'rel', l: 2, s: 0 });
    // and the Ancestors view is one tap away, unchanged
    await page.click('[data-act=tmode][data-m=anc]');
    await expect(page.locator('.ar-pcard')).toHaveCount(7);
    expect(errors).toEqual([]);
  });

  test('zoom, fit and drag work as in the Ancestors view; a drag is not a tap', async ({ page }) => {
    await page.setViewportSize({ width: 820, height: 1180 });
    await openKid(page);
    await page.click('[data-to=tree]');
    await page.click('[data-act=tmode][data-m=rel]');
    const vb = () => page.locator('#ar-tree').getAttribute('viewBox').then(v => String(v).split(' ').map(Number));
    const a = await vb();
    await page.click('[data-act=zoom][data-f="1.35"]');
    expect((await vb())[2]).toBeLessThan(a[2]);
    await page.click('[data-act=fit]');
    expect((await vb())[2]).toBeGreaterThan(a[2]);
    const c = await card(page, R.LUCAS).boundingBox();
    if (!c) throw new Error('no card');
    await page.mouse.move(c.x + 20, c.y + 20);
    await page.mouse.down(); await page.mouse.move(c.x + 120, c.y + 60, { steps: 5 }); await page.mouse.up();
    await expect(page.locator('#ar-tree')).toBeVisible();
    expect((await state(page)).view).toBe('tree');
  });

  test('a living relative’s card shows no more than in the Ancestors view; the parent’s switch shows more in both', async ({ page }) => {
    const texts = async (id) => card(page, id).evaluate(g => ({
      label: String(g.getAttribute('aria-label')),
      lines: Array.from(g.querySelectorAll('.ar-t1, .ar-t2, .ar-t3')).map(t => t.textContent)
    }));
    await openKid(page);
    await page.click('[data-to=tree]');
    const anc = await texts('R2');                          // his father, living
    await page.click('[data-act=tmode][data-m=rel]');
    const rel = await texts('R2');
    expect(rel.lines).toEqual(anc.lines);
    expect(rel.lines).toEqual(['Pablo', '', 'b. 1972']);
    expect(rel.label.startsWith(anc.label)).toBe(true);     // the same, and then the relation
    expect(rel.label).toBe('Pablo, b. 1972, father');
    // nobody living shows a surname
    const living = ['R12', 'R20', 'R25', 'R26', 'R28', 'R30', 'R33', 'R13'];
    for (const id of living) expect((await texts(id)).lines[1], id).toBe('');
    expect((await texts('R10')).lines).toEqual(['Ramón', 'Prueba', '1925–2005']);     // a grandfather who died
    // with full names allowed by a parent
    await page.evaluate(async () => {
      // @ts-ignore
      const r = await ArbolDB.get(); r.tree.cfg.living = 1; await ArbolDB.put(r.tree, Date.now()); await Arbol.reload();
    });
    await expect(card(page, 'R25').locator('.ar-t2')).toHaveText('Prueba');
  });

  test('6 to 8 see the grandparents’ chart only; the youngest keep their big cards, with brothers and sisters', async ({ page }) => {
    await openKid(page, { age: 7 });
    await page.click('[data-to=tree]');
    await page.click('[data-act=tmode][data-m=rel]');
    await expect(page.locator('.ar-pcard.me')).toBeVisible();
    await expect(page.locator('.ar-rlev')).toHaveCount(0);
    await expect(page.locator('.ar-rgen')).toHaveCount(0);
    await expect(page.locator('.ar-rside .ar-chip')).toHaveCount(2);
    await expect(card(page, 'R25')).toBeVisible();
    // a remembered "great-grandparents" from an older kid's choice is not honoured at this age
    await page.evaluate(() => {
      // @ts-ignore
      const d = Arbol.data(); d.tv = { m: 'rel', l: 3, s: 0, g: 4 };
      // @ts-ignore
      localStorage.setItem(getUserAppKey('zs_arbol_'), JSON.stringify(d));
    });
    await page.reload();
    await page.click('[data-to=tree]');
    await expect(card(page, 'R55')).toHaveCount(0);
    await expect(card(page, 'R25')).toBeVisible();

    const little = await page.context().newPage();
    await openKid(little, { age: 5 });
    await little.evaluate(() => {
      const p = { name: 'Lucas', color: 'blue', age: 5, avatar: '🦊', lang: 'en' };
      localStorage.setItem('zs_profiles', JSON.stringify([p])); localStorage.setItem('zs_active_user', JSON.stringify(p));
    });
    await little.reload();
    await little.click('[data-to=tree]');
    await expect(little.locator('[data-act=tmode]')).toHaveCount(0);
    await expect(little.locator('#ar-tree')).toHaveCount(0);
    await expect(little.locator('.ar-h3').first()).toHaveText('My brothers and sisters');
    await expect(little.locator('.ar-big[data-id=R4]')).toContainText('sister');
    await expect(little.locator('.ar-big')).toHaveCount(1 + 1 + 2 + 4);        // me, Emma, 2 parents, 4 grandparents
  });
});

test.describe('Árbol: the Relatives view on the family site', () => {
  test('a grown-up picks their mother’s side and opens a cousin, on a phone', async ({ page }) => {
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.setViewportSize({ width: 390, height: 844 });
    await openFamily(page);
    expect((await state(page)).tier).toBe('expert');
    await page.click('[data-to=tree]');
    await page.click('[data-act=tmode][data-m=rel]');
    await expect(page.locator('.ar-h2')).toHaveText('La familia de Valentina');
    await expect(page.locator('.ar-rlev .ar-chip')).toHaveText(['Padres → hermanos', 'Abuelos → primos', 'Bisabuelos → primos segundos']);
    await expect(page.locator('.ar-rside .ar-chip')).toHaveText(['Lado Simulado', 'Lado Prueba']);
    await expect(page.locator('.ar-pcard.me')).toContainText('Tú');
    await page.click('.ar-rside .ar-chip >> text=Lado Prueba');
    expect(await inView(page, R.VALENTINA)).toBe(true);
    await expect(card(page, 'R33')).toContainText('media hermana');           // her mother's daughter from a second marriage
    await expect(card(page, 'R32')).toContainText('padrastro');
    await expect(card(page, 'R27')).toContainText('primo hermano');
    await dragTo(page, 'R25');
    await card(page, 'R25').click();
    await expect(page.locator('.ar-pinfo h2')).toContainText('Camila');
    await expect(page.locator('.ar-rel')).toContainText('Es tu prima hermana');
    await page.click('[data-act=back]');
    await expect(page.locator('.ar-rside .ar-chip.on')).toHaveText('Lado Prueba');
    expect(errors).toEqual([]);
  });
});
