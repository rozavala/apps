// @ts-check
// Peques, the toddler corner, in the browser: the hub becomes a big-button
// Peques home for an (invented) 3-year-old and only for ages 2 and 3; 4-
// and 5-year-olds see exactly the hub they saw before; a parent PIN opens
// the usual hub. Then the activities: everything said out loud in the kid's
// language, progress saved, a star for a finished activity, screen time
// respected, and a phone layout. Service workers are blocked, the sync
// server is never reached, and speech is a stub that records what is said.
const { test, expect } = require('@playwright/test');

const DAY = [2026, 11, 2];       // Wednesday 2 December 2026, 10:00 Pacific

/**
 * @param {import('@playwright/test').Page} page
 * @param {{ age?: number|null, lang?: string, saved?: any, timer?: any, day?: number[] }} o
 */
async function setup(page, o = {}) {
  const { age = 3, lang = 'es', saved = null, timer = null, day = DAY } = o;
  await page.route(/tail57521e\.ts\.net/, r => r.abort());
  await page.clock.setFixedTime(new Date(day[0], day[1], day[2], 10, 0, 0));
  await page.addInitScript(([age, lang, saved, timer]) => {
    if (!localStorage.getItem('zs_profiles')) {
      const p = { name: 'Lila', color: '#EC4899', avatar: '🐰', lang };
      if (age != null) p.age = age;
      localStorage.setItem('zs_profiles', JSON.stringify([p]));
      localStorage.setItem('zs_active_user', JSON.stringify(p));
      localStorage.setItem('zs_schedule_mode', 'smart');
      if (saved) localStorage.setItem('zs_peques_lila', JSON.stringify(saved));
      if (timer) localStorage.setItem('zs_timer_lila', JSON.stringify(timer));
    }
    // @ts-ignore
    window.__said = [];
    const synth = { speaking: false, getVoices: () => [], speak(u) { // @ts-ignore
      window.__said.push({ text: u.text, lang: u.lang }); setTimeout(() => u.onend && u.onend(), 5); }, cancel() {}, addEventListener() {} };
    Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
    // @ts-ignore
    window.SpeechSynthesisUtterance = function (t) { this.text = t; };
  }, [age, lang, saved, timer]);
}
const said = page => page.evaluate(() => /** @type {any} */ (window).__said.map(s => s.text));
const saidFull = page => page.evaluate(() => /** @type {any} */ (window).__said);
const saved = page => page.evaluate(() => JSON.parse(localStorage.getItem('zs_peques_lila') || 'null'));
const pq = page => page.evaluate(() => /** @type {any} */ (window).Peques.state());
async function openPeques(page, o = {}, a = '') {
  await setup(page, o);
  await page.goto('/peques.html' + (a ? '?a=' + a : ''));
  await page.waitForSelector('.pq-head');
}
async function openHub(page, o = {}) {
  await setup(page, o);
  await page.goto('/');
  await page.waitForFunction(() => document.getElementById('hub-screen').classList.contains('active') && !!document.getElementById('app-grid').children.length);
}
const visibleCards = page => page.evaluate(() =>
  [...document.querySelectorAll('a.app-card')].filter(a => /** @type {HTMLElement} */ (a).offsetParent !== null).map(a => a.getAttribute('href')));

test.describe('Peques on the hub', () => {

  test('a 3-year-old gets the big-button Peques home instead of the app grid', async ({ page }) => {
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await openHub(page, { age: 3 });
    await expect(page.locator('#hub-peques')).toBeVisible();
    await expect(page.locator('#hub-peques-hero')).toHaveAttribute('href', 'peques.html');
    await expect(page.locator('.hub-peques-act')).toHaveCount(8);
    await expect(page.locator('.hub-peques-act[data-act="animals"]')).toHaveAttribute('href', 'peques.html?a=animals');
    await expect(page.locator('.hub-peques-act svg').first()).toBeVisible();
    expect(await visibleCards(page)).toEqual([]);
    await expect(page.locator('#hub-today')).toHaveCount(0);
    await expect(page.locator('#schedule-banner')).toBeHidden();
    const box = await page.locator('.hub-peques-act').first().boundingBox();
    expect(box && box.height).toBeGreaterThanOrEqual(140);       // a big target for small fingers
    expect(errors).toEqual([]);
  });

  test('a 2-year-old too; no age, or 4, 5 and 8 never get it', async ({ browser }) => {
    for (const [age, toddler] of [[2, true], [null, false], [4, false], [5, false], [8, false]]) {
      const ctx = await browser.newContext();
      const page = await ctx.newPage();
      await openHub(page, { age });
      await expect(page.locator('#hub-peques'), 'age ' + age).toHaveCount(toddler ? 1 : 0);
      expect(await page.evaluate(() => document.getElementById('hub-screen').classList.contains('hub-peques-mode')), 'age ' + age).toBe(toddler);
      if (!toddler) {
        expect(await visibleCards(page), 'age ' + age).not.toContain('peques.html');
        expect((await page.locator('#hub-today .hub-today-card').evaluateAll(els => els.map(e => e.getAttribute('data-app')))), 'age ' + age).not.toContain('peques');
      }
      await ctx.close();
    }
  });

  // The same hub with Peques taken out (its card, its HubPlan row and its
  // schedule entry) is what 4- and 5-year-olds saw before.
  test('4- and 5-year-olds see exactly what they saw before: the same cards, Today\'s 3 and More apps', async ({ browser }) => {
    async function look(age, day, without) {
      const ctx = await browser.newContext();
      const page = await ctx.newPage();
      if (without) {
        const strip = async (route, fn) => { const res = await route.fetch(); route.fulfill({ response: res, body: fn(await res.text()) }); };
        await page.route(u => u.pathname === '/' || u.pathname === '/index.html', r => strip(r, t => t.replace(/<!-- Peques:[^\n]*\n\s*<a href="peques\.html"[\s\S]*?<\/a>/, '')));
        await page.route(u => u.pathname === '/js/hub-plan.js', r => strip(r, t => t.replace(/\n\s*\{ id: 'peques',[^\n]*/, '')));
        await page.route(u => u.pathname === '/js/schedule.js', r => strip(r, t => t.replace(/\n\s*ALL_APPS\.push\(\{ id: 'peques'[^\n]*/, '')));
      }
      await openHub(page, { age, day });
      const out = await page.evaluate(() => ({
        grid: document.getElementById('app-grid').className,
        cards: [...document.querySelectorAll('#app-grid a.app-card')].filter(a => /** @type {HTMLElement} */ (a).offsetParent !== null).map(a => a.getAttribute('href')),
        more: [...document.querySelectorAll('#hub-more a.app-card')].map(a => a.getAttribute('href')),
        today: [...document.querySelectorAll('#hub-today .hub-today-card')].map(e => e.getAttribute('data-app')),
        banner: (document.getElementById('schedule-day') || {}).textContent,
        hasPeques: !!document.querySelector('a.app-card[href="peques.html"]')
      }));
      await ctx.close();
      return out;
    }
    for (const age of [4, 5]) {
      for (const day of [[2026, 11, 2], [2026, 11, 5]]) {
        const now = await look(age, day, false), before = await look(age, day, true);
        expect(before.hasPeques).toBe(false);
        expect(now.hasPeques).toBe(true);                  // the card exists, but is not for them
        const { hasPeques: a, ...nowRest } = now, { hasPeques: b, ...beforeRest } = before;
        expect(nowRest, 'age ' + age + ' on ' + day.join('-')).toEqual(beforeRest);
        expect(now.grid).toContain('hub-little');
        expect(now.cards.length).toBeGreaterThan(3);
      }
    }
  });

  test('a parent opens the usual hub with the PIN, and can go back to Peques', async ({ page }) => {
    await openHub(page, { age: 3 });
    await page.evaluate(() => {
      // @ts-ignore
      window.__asked = 0; window.requestPinThen = (fn) => { window.__asked++; window.__unlock = fn; };
    });
    await page.click('#hub-peques-parent');
    await expect(page.locator('#hub-peques')).toBeVisible();         // nothing without the PIN
    expect(await page.evaluate(() => /** @type {any} */ (window).__asked)).toBe(1);
    await page.evaluate(() => /** @type {any} */ (window).__unlock());
    await expect(page.locator('#hub-peques')).toHaveCount(0);
    await expect(page.locator('#hub-peques-back')).toBeVisible();
    expect((await visibleCards(page)).length).toBeGreaterThan(3);
    expect(await page.evaluate(() => document.getElementById('hub-screen').classList.contains('hub-peques-mode'))).toBe(false);
    // the usual hub stays for this visit (a reload keeps it)…
    await page.reload();
    await page.waitForSelector('#hub-peques-back');
    // …and one tap goes back to the Peques home
    await page.click('#hub-peques-back');
    await expect(page.locator('#hub-peques')).toBeVisible();
  });
});

test.describe('Peques, the toddler corner', () => {

  test('home: eight big picture buttons, a hello, and no script errors', async ({ page }) => {
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await openPeques(page);
    await expect(page.locator('.pq-act')).toHaveCount(8);
    await expect(page.locator('.pq-act svg')).toHaveCount(8);
    await expect.poll(() => said(page)).toContain('¡Hola! ¿A qué jugamos?');
    await page.click('.pq-act[data-act="animals"]');
    await expect(page.locator('.pq-animal')).toHaveCount(8);
    await page.click('#pq-back');
    await expect(page.locator('.pq-act')).toHaveCount(8);
    expect(errors).toEqual([]);
  });

  test('animals: a tap says the animal and its sound; hearing all eight is a star', async ({ page }) => {
    await openPeques(page, {}, 'animals');
    await page.click('.pq-animal[data-id="cow"]');
    await expect.poll(() => said(page), { timeout: 5000 }).toContain('La vaca dice muuu.');
    let d = await saved(page);
    expect(d.seen.animals.cow).toBe(1);
    for (const id of ['dog', 'cat', 'duck', 'sheep', 'chick', 'pig', 'frog']) await page.click(`.pq-animal[data-id="${id}"]`);
    await expect(page.locator('#pq-yay')).toBeVisible({ timeout: 4000 });
    d = await saved(page);
    expect(d.done.animals).toBe('2026-12-02');
    await expect(page.locator('#pq-stars')).toHaveText('★ 1');
    expect(await page.evaluate(() => /** @type {any} */ (window).getAppStars('peques', JSON.parse(localStorage.getItem('zs_peques_lila'))))).toBe(1);
  });

  test('the kid\'s language: English only, or both (Spanish first, then English, each in its own voice)', async ({ browser }) => {
    let ctx = await browser.newContext();
    let page = await ctx.newPage();
    await openPeques(page, { lang: 'en' }, 'words');
    await page.click('.pq-word[data-id="ball"]');
    await expect.poll(() => said(page)).toContain('Ball.');
    expect((await said(page)).some(t => /pelota/i.test(t))).toBe(false);
    await expect(page.locator('.pq-word[data-id="ball"] .pq-word-t')).toHaveText('ball');
    await ctx.close();

    ctx = await browser.newContext();
    page = await ctx.newPage();
    await openPeques(page, { lang: 'both' }, 'words');
    await page.click('.pq-word[data-id="ball"]');
    await expect.poll(async () => (await saidFull(page)).filter(s => /pelota|ball/i.test(s.text))).toEqual([
      { text: 'La pelota.', lang: 'es-CL' }, { text: 'Ball.', lang: 'en-US' }]);
    await ctx.close();
  });

  test('colors: "where is …?" — any balloon is named, the asked one counts; never a wrong sound', async ({ page }) => {
    await openPeques(page, {}, 'colors');
    let st = await pq(page);
    const ask = st.cur.f.ask;
    await expect.poll(() => said(page)).toContain('¿Dónde está el ' + { red: 'rojo', blue: 'azul', yellow: 'amarillo', green: 'verde', orange: 'naranja', purple: 'morado' }[ask] + '?');
    const other = ['red', 'blue', 'yellow', 'green', 'orange', 'purple'].find(c => c !== ask);
    await page.click(`.pq-balloon[data-id="${other}"]`);
    expect(((await saved(page)) || { n: {} }).n.colors || 0).toBe(0);
    await page.click(`.pq-balloon[data-id="${ask}"]`);
    await expect(page.locator(`.pq-balloon[data-id="${ask}"]`)).toHaveClass(/found/);
    expect((await saved(page)).n.colors).toBe(1);
    // the next question comes by itself
    await expect.poll(async () => (await pq(page)).cur.f.ask, { timeout: 5000 }).not.toBe(ask);
  });

  test('shapes, counting, music, bubbles, peekaboo and words all save what was done', async ({ page }) => {
    await openPeques(page, {}, 'shapes');
    const ask = (await pq(page)).cur.f.ask;
    await page.click(`.pq-shape[data-id="${ask}"]`);
    expect((await saved(page)).n.shapes).toBe(1);

    await page.goto('/peques.html?a=count');
    await page.waitForSelector('.pq-thing');
    await expect(page.locator('.pq-thing')).toHaveCount(1);              // the first count is 1
    await page.click('.pq-thing');
    await expect(page.locator('#pq-count-total')).toHaveText('1');
    expect((await saved(page)).seen.count['1']).toBe(1);
    await expect(page.locator('.pq-thing')).toHaveCount(2, { timeout: 6000 });   // then 2
    await page.locator('.pq-thing').nth(1).click();
    await page.locator('.pq-thing').nth(0).click();
    await expect(page.locator('.pq-thing .pq-num')).toHaveText(['2', '1']);       // counted in the order touched
    await expect.poll(async () => (await said(page)).some(t => /^dos\. ¡Dos /.test(t))).toBe(true);

    await page.goto('/peques.html?a=music');
    await page.waitForSelector('.pq-key');
    await expect(page.locator('.pq-key')).toHaveCount(8);
    for (let i = 0; i < 3; i++) await page.locator('.pq-key').nth(i).dispatchEvent('pointerdown');
    expect((await saved(page)).n.music).toBe(3);

    await page.goto('/peques.html?a=bubbles');
    await page.waitForSelector('.pq-bubble');
    await page.evaluate(() => { /** @type {any} */ (window).Peques._pop(0); /** @type {any} */ (window).Peques._pop(0); });
    expect((await saved(page)).n.bubbles).toBe(2);
    await page.locator('.pq-bubble:not(.popped)').first().dispatchEvent('pointerdown');
    expect((await saved(page)).n.bubbles).toBe(3);

    await page.goto('/peques.html?a=peekaboo');
    await page.waitForSelector('.pq-spot');
    const ids = (await pq(page)).cur.p.ids;
    await page.locator('.pq-spot').first().click();
    await expect(page.locator('.pq-spot').first()).toHaveClass(/out/);
    expect((await saved(page)).seen.peekaboo[ids[0]]).toBe(1);

    await page.goto('/peques.html?a=words');
    await page.click('.pq-word[data-id="moon"]');
    expect((await saved(page)).seen.words.moon).toBe(1);
    // 1 + 3 + 3 + 3 + 1 + 1 taps today (10 or more): a day played
    const d = await saved(page);
    expect(d.days['2026-12-02']).toBe(1);
  });

  test('progress saved before is kept, and stars add up across visits', async ({ page }) => {
    const before = { v: 1, done: { music: '2026-11-30' }, days: { '2026-11-30': 1, '2026-12-01': 1 }, n: { music: 22 }, seen: {}, mine: 'keep' };
    await openPeques(page, { saved: before });
    await expect(page.locator('#pq-stars')).toHaveText('★ 3');
    await expect(page.locator('.pq-act[data-act="music"].done')).toBeVisible();
    await page.click('.pq-act[data-act="words"]');
    await page.click('.pq-word[data-id="sun"]');
    const d = await saved(page);
    expect(d.mine).toBe('keep');
    expect(d.done.music).toBe('2026-11-30');
    expect(d.n.music).toBe(22);
  });

  test('screen time: when today\'s minutes are used up, Peques is locked like every app', async ({ page }) => {
    await openPeques(page, { timer: { date: '2026-12-02', minutesUsed: 20, maxMinutes: 20 } });
    await expect(page.locator('#timer-lock-overlay')).toBeVisible();
  });

  test('phone and iPad: nothing sticks out sideways, and the targets are big', async ({ page }) => {
    for (const w of [390, 1024]) {
      await page.setViewportSize({ width: w, height: w === 390 ? 860 : 1366 });
      for (const a of ['', 'animals', 'colors', 'shapes', 'count', 'music', 'bubbles', 'peekaboo', 'words']) {
        if (!a && w === 390) await openPeques(page); else await page.goto('/peques.html' + (a ? '?a=' + a : ''));
        await page.waitForSelector('.pq-head');
        expect(await page.evaluate(() => document.documentElement.scrollWidth), a + ' at ' + w).toBeLessThanOrEqual(w);
        const t = page.locator('.pq-act, .pq-tile, .pq-key, .pq-spot').first();
        if (await t.count()) {
          const b = await t.boundingBox();
          expect(Math.min(b ? b.width : 0, b ? b.height : 0), a + ' target at ' + w).toBeGreaterThanOrEqual(40);
        }
      }
    }
  });
});
