// @ts-check
// The family tree outside Árbol: the "My ancestors" lane in Línea del Tiempo, the
// "Where my family came from" mission in Misiones de Mapa, and opening a person in
// Árbol from them. Both are invisible without a tree or for a kid who is not linked.
// FICTIONAL ancestry only (tests/helpers/gedcom-samples.js ancestry()); the sync server is
// never reached, service workers are blocked by the config.
const { test, expect } = require('@playwright/test');
const G = require('../../js/gedcom.js');
const S = require('../../js/arbol-store.js');
const H = require('../helpers/gedcom-samples.js');

function treeJson(o = {}) {
  const st = S.merge(null, G.parse(o.sample ? H.sample() : H.ancestry(o.gens || 7, { noCoords: o.noCoords == null ? 0.1 : o.noCoords })), { file: 'f.ged' }).store;
  st.cfg = { map: o.unlinked ? {} : { lucia: o.sample ? 'I24' : 'I1' }, notes: 0, living: 0 };
  return JSON.stringify(st);
}

// opens a page as Lucía; with a tree it is placed where the first version kept it (localStorage), and
// the page moves it to IndexedDB. window.__fullReads counts how many times the WHOLE tree was read.
async function open(page, path, o = {}) {
  const { age = 9, lang = 'en', tree = treeJson(o) } = o;
  await page.route(/tail57521e\.ts\.net/, r => r.abort());
  await page.addInitScript(([age, lang, tree, withTree]) => {
    if (!sessionStorage.getItem('seeded')) {
      const p = { name: 'Lucia', color: 'blue', age, avatar: '🦊', lang };
      localStorage.setItem('zs_profiles', JSON.stringify([p]));
      localStorage.setItem('zs_active_user', JSON.stringify(p));
      if (withTree) localStorage.setItem('zs_family_tree', tree);
      sessionStorage.setItem('seeded', '1');
    }
    let real;
    // @ts-ignore
    window.__fullReads = 0;
    Object.defineProperty(window, 'ArbolDB', {
      configurable: true,
      get() { return real; },
      set(v) { real = v; const get = v.get; v.get = function() { /** @type {any} */ (window).__fullReads++; return get.apply(this, arguments); }; }
    });
  }, [age, lang, tree, o.tree !== null]);
  await page.goto(path);
}
const lstate = (page) => page.evaluate(() => /** @type {any} */ (window).Linea.state());
const mstate = (page) => page.evaluate(() => /** @type {any} */ (window).Misiones.state());

test.describe('My ancestors in Línea del Tiempo', () => {
  test('without a tree, or for a kid who is not linked, there is no button and no fourth lane', async ({ page }) => {
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await open(page, '/linea-del-tiempo.html?tab=line', { tree: null });
    await expect(page.locator('#ln-stage')).toBeVisible();
    await expect(page.locator('.ln-lane')).toHaveCount(3);
    await expect(page.locator('#ln-anc')).toHaveCount(0);
    expect((await lstate(page)).anc).toBeNull();
    const p2 = await page.context().newPage();
    await open(p2, '/linea-del-tiempo.html?tab=line', { unlinked: true });
    await expect(p2.locator('#ln-stage')).toBeVisible();
    await p2.waitForFunction(() => /** @type {any} */ (window).__fullReads > 0);
    await expect(p2.locator('.ln-lane')).toHaveCount(3);
    await expect(p2.locator('#ln-anc, .ln-life-bar')).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('the lane shows the nearest generations, steps back in time, and a tap opens the person, with a link to Árbol', async ({ page }) => {
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await open(page, '/linea-del-tiempo.html?tab=line');
    await expect(page.locator('.ln-life-bar').first()).toBeAttached();
    await expect(page.locator('.ln-lane')).toHaveCount(4);
    await expect(page.locator('#ln-anc')).toHaveAttribute('aria-pressed', 'true');
    await page.click('#ln-anc-zoom');
    await expect.poll(async () => (await lstate(page)).anc.visible.length).toBeGreaterThan(1);
    let s = await lstate(page);
    expect(s.anc.pack.g0).toBe(1);
    expect(s.anc.pack.rows).toBeLessThanOrEqual(12);
    await expect(page.locator('#ln-anc-gen')).toContainText('Generation');
    // the parents (generation 1) are drawn one by one: their bars start where they were born
    await expect(page.locator('.ln-life-bar[data-anc="I2"]')).toBeVisible();
    // older generations
    await page.click('#ln-anc-old');
    s = await lstate(page);
    expect(s.anc.pack.g0).toBeGreaterThan(1);
    await expect(page.locator('#ln-anc-near')).toBeEnabled();
    // a tap on someone opens their card
    const bar = page.locator('.ln-life-bar:visible').first();
    const id = await bar.getAttribute('data-anc');
    await bar.click();
    await expect(page.locator('.ln-anc-card')).toBeVisible();
    await expect(page.locator('.ln-anc-word')).toContainText(/^Your (great-)*grand(mother|father)|^Your \d+(st|nd|rd|th) great-grand/);
    await expect(page.locator('.ln-anc-card a.ln-link')).toHaveAttribute('href', 'arbol-familiar.html?person=' + id);
    await page.click('.ln-anc-card .ln-x');
    // back to the nearest generations
    await page.click('#ln-anc-near');
    expect((await lstate(page)).anc.pack.g0).toBe(1);
    expect(errors).toEqual([]);
  });

  test('the button hides the lane and remembers it; the second visit does not read the whole tree again', async ({ page }) => {
    await open(page, '/linea-del-tiempo.html?tab=line');
    await expect(page.locator('.ln-life-bar').first()).toBeAttached();
    expect(await page.evaluate(() => /** @type {any} */ (window).__fullReads)).toBe(1);
    await page.click('#ln-anc');
    await expect(page.locator('.ln-life-bar')).toHaveCount(0);
    await expect(page.locator('.ln-lane')).toHaveCount(3);
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('zs_linea_lucia')).anc)).toBe(0);
    await page.reload();
    await expect(page.locator('#ln-anc')).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('.ln-life-bar')).toHaveCount(0);
    expect(await page.evaluate(() => /** @type {any} */ (window).__fullReads)).toBe(0);      // the small record kept next to the tree was enough
    await page.click('#ln-anc');
    await expect(page.locator('.ln-life-bar').first()).toBeAttached();
    // a new tree (a parent re-imports) is read again
    await page.evaluate(async () => { /** @type {any} */ const w = window; const r = await w.ArbolDB.get(); await w.ArbolDB.put(r.tree, Date.now()); });
    await page.reload();
    await expect(page.locator('.ln-life-bar').first()).toBeAttached();
    expect(await page.evaluate(() => /** @type {any} */ (window).__fullReads)).toBe(1);
  });

  test('a living grandparent shows a first name and a birth year only', async ({ page }) => {
    await open(page, '/linea-del-tiempo.html?tab=line', { sample: true });
    await expect(page.locator('.ln-life-bar').first()).toBeAttached();
    await page.click('#ln-anc-zoom');
    const marta = page.locator('.ln-life-bar[data-anc="I12"]');
    await expect(marta).toHaveAttribute('aria-label', /^Marta, your grandmother, b\. 1941$/);
    await marta.click();
    await expect(page.locator('.ln-card-t')).toHaveText('Marta');
    await expect(page.locator('.ln-anc-card')).not.toContainText('Soto');
    await expect(page.locator('.ln-anc-card')).not.toContainText('Mendoza');
  });

  test('phone width: the lane and its buttons fit, nothing scrolls sideways', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, '/linea-del-tiempo.html?tab=line');
    await expect(page.locator('.ln-life-bar').first()).toBeAttached();
    await page.click('#ln-anc-zoom');
    const sw = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(sw).toBeLessThanOrEqual(390);
    for (const sel of ['#ln-anc', '#ln-anc-zoom', '#ln-anc-old']) {
      const b = await page.locator(sel).boundingBox();
      expect(b && b.x + b.width, sel).toBeLessThanOrEqual(390);
      expect(b && b.height, sel).toBeGreaterThanOrEqual(34);
    }
  });
});

test.describe('Where my family came from, in Misiones de Mapa', () => {
  test('no card without a tree, for a kid who is not linked, or when no birthplace has map coordinates', async ({ page }) => {
    await open(page, '/misiones-mapa.html?seed=3', { tree: null });
    await expect(page.locator('.mm-sec')).toHaveCount(4);
    const p2 = await page.context().newPage();
    await open(p2, '/misiones-mapa.html?seed=3', { unlinked: true });
    await p2.waitForFunction(() => /** @type {any} */ (window).__fullReads > 0);
    await expect(p2.locator('.mm-sec')).toHaveCount(4);
    const p3 = await page.context().newPage();
    await open(p3, '/misiones-mapa.html?seed=3', { noCoords: 1 });
    await p3.waitForFunction(() => /** @type {any} */ (window).__fullReads > 0);
    await expect(p3.locator('.mm-sec')).toHaveCount(4);
    expect((await mstate(p3)).fam.on).toBe(false);
  });

  test('a 9-year-old finds each birthplace’s country on the map, then says how far it is from Santa Clara; the best round is starred', async ({ page }) => {
    test.setTimeout(120000);      // two rounds of ten answers on the full world map
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await open(page, '/misiones-mapa.html?seed=3', { age: 9 });
    await expect(page.locator('.mm-sec-fam')).toBeVisible();
    await page.click('.mm-sec-fam');
    for (let i = 0; i < 5; i++) {
      const s = (await mstate(page)).fam.round;
      expect(s.i).toBe(i);
      await expect(page.locator('.mm-fam-q')).toContainText(/was born in .*Which country is it in\?/);
      // a wrong country first: it is named and the kid tries again
      const wrong = s.cur.cc === 'esp' ? 'fra' : 'esp';
      await page.locator(`#mm-mapbox path[data-c="${wrong}"]`).dispatchEvent('click');
      await expect(page.locator('#mm-mys-fb')).toContainText('Try again');
      await page.locator(`#mm-mapbox path[data-c="${s.cur.cc}"]`).dispatchEvent('click');
      const k = (await mstate(page)).fam.round.cur;
      expect(k.step).toBe('km');
      await expect(page.locator('.mm-opt')).toHaveCount(4);
      const right = page.locator(`.mm-opt[data-i="${k.answer}"]`);
      const km = Number((await right.innerText()).replace(/[^0-9]/g, ''));
      expect(Math.abs(km - k.km)).toBeLessThanOrEqual(50);
      await right.click();
      await page.click('#mm-km-go');
      await expect(page.locator('.mm-fb.no')).toContainText('from Santa Clara');
      await expect(page.locator('.mm-fam-link')).toHaveAttribute('href', 'arbol-familiar.html?person=' + k.id);
      await page.click('#mm-next');
    }
    await expect(page.locator('.mm-done-t')).toContainText('5 of 10 answers right');
    expect((await mstate(page)).data.best.fam || 0).toBe(0);
    // a perfect round
    await page.click('.mm-done [data-go=fam]');
    for (let i = 0; i < 5; i++) {
      const s = (await mstate(page)).fam.round;
      await page.locator(`#mm-mapbox path[data-c="${s.cur.cc}"]`).dispatchEvent('click');
      await page.click(`.mm-opt[data-i="${(await mstate(page)).fam.round.cur.answer}"]`);
      await page.click('#mm-km-go');
      await page.click('#mm-next');
    }
    await expect(page.locator('.mm-done-t')).toContainText('10 of 10');
    expect((await mstate(page)).data.best.fam).toBe(3);
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('zs_mapa_lucia')));
    expect(saved.best.fam).toBe(3);
    expect(JSON.stringify(saved)).not.toMatch(/Ejemplo|Muestra|Prueba|Santiago|Burgos/);     // nothing about the family is stored with the progress
    expect(errors).toEqual([]);
  });

  test('a 5-year-old picks the country from three pictures with flags; the nearest generations come first', async ({ page }) => {
    await open(page, '/misiones-mapa.html?seed=4', { age: 5, lang: 'es' });
    await page.click('.mm-sec-fam');
    const s = (await mstate(page)).fam.round;
    expect(s.n).toBe(3);
    expect(s.cur.choices).toHaveLength(3);
    expect(s.cur.choices).toContain(s.cur.cc);
    await expect(page.locator('.mm-pick')).toHaveCount(3);
    await expect(page.locator('.mm-fam-q')).toContainText(/^Tu (bis|tatara|trastatara)?abuel[oa] /);
    await page.click(`.mm-pick[data-c="${s.cur.cc}"]`);
    await expect(page.locator('.mm-fb.ok')).toContainText('¡Sí!');
    expect((await mstate(page)).fam.round.cur.step).toBe('country');      // no distance question at 5
  });

  test('only people who died are asked about (the living have no map point)', async ({ page }) => {
    await open(page, '/misiones-mapa.html?seed=5', { age: 11 });
    await page.click('.mm-sec-fam');
    const ids = [];
    for (let i = 0; i < 5; i++) {
      const s = (await mstate(page)).fam.round;
      ids.push(s.cur.id);
      await page.locator(`#mm-mapbox path[data-c="${s.cur.cc}"]`).dispatchEvent('click');
      await page.click(`.mm-opt[data-i="${(await mstate(page)).fam.round.cur.answer}"]`);
      await page.click('#mm-km-go');
      await page.click('#mm-next');
    }
    const living = await page.evaluate(async (ids) => {
      /** @type {any} */ const w = window;
      const r = await w.ArbolDB.get(), L = w.ArbolStore.livingSet(r.tree, new Date().getFullYear());
      return ids.filter(id => L[id]);
    }, ids);
    expect(living).toEqual([]);
  });
});

test.describe('Opening a person in Árbol from another app', () => {
  test('?person= opens that person; back goes to the Árbol home; an unknown id opens the home', async ({ page }) => {
    await open(page, '/arbol-familiar.html?person=I5', { sample: true });
    await expect(page.locator('.ar-person h2')).toContainText('Ernesto Ejemplo');
    await expect(page.locator('.ar-rel')).toContainText('Is your great-grandfather');
    await page.locator('[data-act=back]').first().click();
    await expect(page.locator('[data-to=related]')).toBeVisible();
    const p2 = await page.context().newPage();
    await open(p2, '/arbol-familiar.html?person=NOPE', { sample: true });
    await expect(p2.locator('[data-to=related]')).toBeVisible();
  });
});
