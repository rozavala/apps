// @ts-check
// Sky Explorer in the browser: tonight at home and in Chile, the sky
// map and its two games, constellations, the Moon, "Spotted it tonight?"
// confirmed with the parent PIN, a quiz, stargazing mode and the screen
// timer, and the phone layout. The clock is fixed, service workers are
// blocked and the live sync server is never reached.
const { test, expect } = require('@playwright/test');

const NIGHT = new Date('2026-12-02T05:30:00Z');   // Tuesday 1 December 2026, 9:30 PM in Santa Clara
const DAY = new Date('2026-12-01T20:00:00Z');     // noon in Santa Clara

async function open(page, o = {}) {
  const { age = 9, lang = 'en', saved, hash = '', now = NIGHT } = o;
  await page.clock.setFixedTime(now);
  await page.route(/tail57521e\.ts\.net/, r => r.abort());
  await page.addInitScript(([age, lang, saved]) => {
    if (!localStorage.getItem('zs_profiles')) {
      const p = { name: 'Test', color: 'blue', age, avatar: '🦊', lang };
      localStorage.setItem('zs_profiles', JSON.stringify([p]));
      localStorage.setItem('zs_active_user', JSON.stringify(p));
      localStorage.setItem('zs_tts', JSON.stringify({ test: { mode: 'off', enabled: false, rate: 0.85 } }));
      if (saved) localStorage.setItem('zs_sky_test', JSON.stringify(saved));
    }
  }, [age, lang, saved || null]);
  await page.goto('/sky-explorer.html' + (hash ? '#' + hash : ''));
  await page.waitForSelector('#sk-wrap > *');
}
const stored = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('zs_sky_test') || 'null'));
const state = (page) => page.evaluate(() => /** @type {any} */ (window).SkyExplorer.state());
async function tapMap(page, kind, id) {
  const pt = await page.evaluate(([k, i]) => /** @type {any} */ (window).SkyExplorer.mapPoint(k, i), [kind, id]);
  expect(pt, kind + ' ' + id + ' on the map').toBeTruthy();
  await page.locator('#sk-canvas').scrollIntoViewIfNeeded();
  const box = await page.locator('#sk-canvas').boundingBox();
  const css = await page.evaluate(() => /** @type {HTMLCanvasElement} */ (document.getElementById('sk-canvas')).clientWidth);
  const k = /** @type {any} */ (box).width / css;
  await page.mouse.click(/** @type {any} */ (box).x + pt.x * k, /** @type {any} */ (box).y + pt.y * k);
}

test.describe('Sky Explorer', () => {
  test('home loads with tonight in Santa Clara, the Moon and the sections, with no script errors', async ({ page }) => {
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await open(page);
    await expect(page.locator('.sk-tonight h2')).toContainText('Tonight in Santa Clara');
    await expect(page.locator('.sk-ton-day')).toContainText('December 1');
    await expect(page.locator('.sk-ton-facts')).toContainText('4:50 PM');            // sunset
    await expect(page.locator('.sk-tonight .sk-moon')).toHaveCount(1);
    await expect(page.locator('.sk-ton-moonname')).toContainText(/quarter|gibbous|crescent/i);
    await expect(page.locator('.sk-tile')).toHaveCount(9);
    await expect(page.locator('.sk-note').first()).toContainText('Geminids');
    expect(errors).toEqual([]);
  });

  test('the sky map: a 9-year-old finds the brightest and a constellation, and earns stars', async ({ page }) => {
    await open(page, { hash: 'sky' });
    await expect(page.locator('#sk-when')).toContainText('9:30');
    await page.click('button[data-act=game][data-id=bright]');
    const g = (await state(page)).game;
    expect(g.kind).toBe('bright');
    await tapMap(page, g.target.kind, g.target.id);
    await expect(page.locator('.sk-win')).toBeVisible();
    let d = await stored(page);
    expect(d.bright).toEqual({ '2026-12-01': 1 });

    await page.click('button[data-act=game][data-id=find]');
    const f = (await state(page)).game;
    expect(f.kind).toBe('find');
    await tapMap(page, 'const', f.id);
    await expect(page.locator('.sk-win')).toContainText('You found it');
    d = await stored(page);
    expect(d.found[f.id]).toBe('2026-12-01');
    expect((await state(page)).stars).toBe(2);
    await expect(page.locator('#sk-stars')).toHaveText('2');
  });

  test('tapping a planet shows its facts with coordinates for older kids; the facing buttons turn the map', async ({ page }) => {
    await open(page, { age: 11, hash: 'sky' });
    await tapMap(page, 'planet', 'saturn');
    await expect(page.locator('#sk-info h3')).toContainText('Saturn');
    await expect(page.locator('#sk-info')).toContainText('Altitude');
    await expect(page.locator('#sk-info')).toContainText('Right ascension');
    const before = await page.evaluate(() => /** @type {any} */ (window).SkyExplorer.mapPoint('planet', 'saturn'));
    await page.click('.sk-face[data-id=N]');
    const after = await page.evaluate(() => /** @type {any} */ (window).SkyExplorer.mapPoint('planet', 'saturn'));
    expect(Math.abs(after.y - before.y)).toBeGreaterThan(40);
    expect((await stored(page)).facing).toBe('N');
  });

  test('Chile tonight: the Southern Cross is up there, and never rises at home', async ({ page }) => {
    await open(page, { hash: 'const/cru' });
    await expect(page.locator('.sk-vis')).toContainText('never rises');
    await page.click('[data-act=place][data-id=chile]');
    await expect(page.locator('.sk-vis')).toContainText('Tonight: best around');
    expect((await stored(page)).place).toBe('chile');
    await page.click('[data-act=showmap]');
    await expect(page.locator('#sk-canvas')).toBeVisible();
    await expect(page.locator('#sk-when')).toContainText('AM');      // 2:30 AM in Santiago
    expect(await page.evaluate(() => /** @type {any} */ (window).SkyExplorer.mapPoint('const', 'cru'))).toBeTruthy();
    await page.goto('/sky-explorer.html#chile');
    await expect(page.locator('.sk-obscard')).toHaveCount(6);
    await expect(page.locator('.sk-obscard').first()).toContainText('ALMA');
    await expect(page.locator('.sk-andean h3').first()).toContainText('Chakana');
  });

  test('constellation list: tonight\'s filter, all, and the southern ones', async ({ page }) => {
    await open(page, { hash: 'const' });
    const tonight = await page.locator('.sk-ccard').count();
    await page.click('[data-act=cfilter][data-id=all]');
    const all = await page.locator('.sk-ccard').count();
    expect(all).toBeGreaterThan(tonight);
    await page.click('[data-act=cfilter][data-id=south]');
    await expect(page.locator('.sk-ccard')).toHaveCount(5);
    await page.goto('/sky-explorer.html#const/ori');
    await expect(page.locator('.sk-const-txt')).toContainText('Betelgeuse');
    await expect(page.locator('.sk-csvg text')).toContainText(['Betelgeuse']);
  });

  test('the Moon: today, the next phases and a month calendar', async ({ page }) => {
    await open(page, { hash: 'moon' });
    await expect(page.locator('.sk-moonhero h2')).toBeVisible();
    await expect(page.locator('.sk-nextph li')).toHaveCount(4);
    await expect(page.locator('.sk-cal-d')).toHaveCount(31);
    await expect(page.locator('.sk-cal-d.today b')).toHaveText('1');
    await expect(page.locator('.sk-cal-d.key')).toHaveCount(4);
    await page.click('[data-act=mmonth][data-id="1"]');
    await expect(page.locator('.sk-month-head h2')).toContainText('January 2027');
  });

  test('Spotted it: a parent confirms with the PIN (2 stars); "Later" waits, and a wrong PIN changes nothing', async ({ page }) => {
    await open(page, { hash: 'spot' });
    await page.click('[data-act=saw][data-id=moon]');
    await page.fill('.zsd-input', '1234'); await page.click('.zsd-ok');
    await expect(page.locator('.sk-spotrow.done')).toHaveCount(1);
    let d = await stored(page);
    expect(d.spotted.moon).toMatchObject({ ok: 1, n: 1, place: 'home', d: '2026-12-01' });
    expect((await state(page)).stars).toBe(2);

    await page.click('[data-act=saw][data-id=orion]');
    await page.click('.zsd-cancel');
    await expect(page.locator('.sk-pending')).toContainText('Orion');
    d = await stored(page);
    expect(d.spotted.orion).toMatchObject({ ok: 0 });
    expect((await state(page)).stars).toBe(2);

    await page.click('[data-act=confirmall]');
    await page.fill('.zsd-input', '0000'); await page.click('.zsd-ok');
    await expect(page.locator('.zsd-title')).toHaveText('Wrong PIN');
    await page.locator('.zsd-ok').click();   // the "Wrong PIN" notice
    await expect(page.locator('.zsd-overlay')).toHaveCount(0);
    expect((await stored(page)).spotted.orion.ok).toBe(0);

    await page.click('[data-act=confirmall]');
    await page.fill('.zsd-input', '1234'); await page.click('.zsd-ok');
    await expect(page.locator('.sk-pending')).toHaveCount(0);
    expect((await stored(page)).spotted.orion).toMatchObject({ ok: 1, n: 1 });
    expect((await state(page)).stars).toBe(4);
  });

  test('a quiz: all right gives 3 stars, kept as the best', async ({ page }) => {
    await open(page, { hash: 'quiz/sky' });
    for (let k = 0; k < 6; k++) {
      const q = (await state(page)).quiz;
      await page.click('.sk-qopt[data-id="' + q.right + '"]');
      await expect(page.locator('.sk-qfb')).toContainText('Right!');
      await page.click('[data-act=qnext]');
    }
    await expect(page.locator('.sk-qend h2')).toContainText('6 of 6');
    expect((await stored(page)).quiz.sky).toBe(3);
  });

  test('stargazing mode: red map at night with the screen timer paused, closed by day', async ({ page }) => {
    await page.addInitScript(() => {
      // count the timer calls without changing what they do
      document.addEventListener('DOMContentLoaded', () => {
        const T = /** @type {any} */ (window).TimerManager;
        if (!T) return;
        /** @type {any} */ (window).__timer = [];
        const p = T.pause, s = T.start;
        T.pause = function() { /** @type {any} */ (window).__timer.push('pause'); return p.apply(this, arguments); };
        T.start = function() { /** @type {any} */ (window).__timer.push('start'); return s.apply(this, arguments); };
      });
    });
    await open(page, { hash: 'gaze' });
    await expect(page.locator('.sk-gaze')).toBeVisible();
    await expect(page.locator('#sk-gaze-msg')).toContainText('Not using screen time');
    expect((await state(page)).gaze).toEqual({ free: true, place: 'home' });
    expect(await page.evaluate(() => /** @type {any} */ (window).__timer)).toContain('pause');
    await page.click('.sk-gaze-x');
    await expect(page.locator('.sk-tonight')).toBeVisible();
    expect(await page.evaluate(() => /** @type {any} */ (window).__timer.slice(-1)[0])).toBe('start');
    await expect(page.locator('body')).not.toHaveClass(/sk-gazing/);
  });

  test('stargazing mode waits for dark, and a parent can make it count', async ({ page }) => {
    await open(page, { hash: 'gaze', now: DAY });
    await expect(page.locator('.sk-gaze')).toHaveCount(0);
    await expect(page.locator('.sk-box')).toContainText('opens once it is dark');
    await page.goto('/sky-explorer.html#parents');
    await page.click('[data-act=gazefree]');
    await page.fill('.zsd-input', '1234'); await page.click('.zsd-ok');
    await expect(page.locator('.sk-box').first()).toContainText('counts as screen time');
    expect((await stored(page)).gazeFree).toBe(false);
  });

  test('the youngest: big Moon cards, the brightest game, no coordinates; Spanish', async ({ page }) => {
    await open(page, { age: 5, lang: 'es' });
    await expect(page.locator('.sk-kidcard')).toHaveCount(4);
    await expect(page.locator('.sk-ton-kid')).toContainText('Luna');
    await expect(page.locator('.sk-tile[href="#seasons"]')).toHaveCount(0);
    await page.click('.sk-kidcard[data-id=bright]');
    await expect(page.locator('#sk-game')).toContainText('Toca lo que más brilla');
    await expect(page.locator('button[data-act=game][data-id=find]')).toHaveCount(0);
    const g = (await state(page)).game;
    await tapMap(page, g.target.kind, g.target.id);
    await expect(page.locator('#sk-info')).not.toContainText('Altura');
    expect((await stored(page)).bright['2026-12-01']).toBe(1);
  });

  test('phone layout: nothing wider than the screen', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    for (const h of ['home', 'sky', 'const', 'moon', 'planets', 'spot', 'chile', 'seasons', 'quiz/moon']) {
      await open(page, { age: 10, hash: h });
      const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(over, h).toBeLessThanOrEqual(1);
    }
  });
});
