// @ts-check
// Seasonal apps: the World Cup is on the hub only around a men's World Cup
// (6 weeks before to 2 weeks after), unless a parent keeps it all year.
// Out of season the page still works, and its stars still count.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

async function openHub(page, { at, age = 9, always = false, wcStars = 0 }) {
  await page.route(/tail57521e\.ts\.net/, r => r.abort());
  await page.clock.setFixedTime(at);
  await page.addInitScript(([age, always, wcStars]) => {
    if (localStorage.getItem('zs_profiles')) return;
    const p = { name: 'Test', color: 'blue', age, avatar: '🦊' };
    localStorage.setItem('zs_profiles', JSON.stringify([p]));
    localStorage.setItem('zs_active_user', JSON.stringify(p));
    localStorage.setItem('zs_schedule_mode', 'all');
    localStorage.removeItem('zs_schedule_override');
    if (always) localStorage.setItem('zs_hub_seasonal', JSON.stringify({ always: true }));
    if (wcStars) localStorage.setItem('zs_worldcup_test', JSON.stringify({ totalStars: wcStars }));
  }, [age, always, wcStars]);
  await page.goto('/');
  await page.waitForFunction(() => document.getElementById('hub-screen').classList.contains('active') && !!document.getElementById('hub-today'));
}

const wcShown = (page) => page.evaluate(() => {
  const el = document.querySelector('a.app-card[href="world-cup.html"]');
  return !!el && /** @type {HTMLElement} */ (el).offsetParent !== null;
});
const todayIds = (page) => page.locator('#hub-today .hub-today-card').evaluateAll(els => els.map(e => /** @type {HTMLElement} */ (e).dataset.app));

test.describe('Seasonal apps', () => {

  test('the World Cup window: 6 weeks before to 2 weeks after each tournament', async ({ page }) => {
    await page.route(/tail57521e\.ts\.net/, r => r.abort());
    await page.goto('/');
    const out = await page.evaluate(() => {
      const H = /** @type {any} */ (HubPlan);
      const on = (y, m, d) => H.inSeason('worldcup', new Date(y, m - 1, d, 9));
      return {
        // 2030: June 13 – July 21
        before: on(2030, 5, 1), first: on(2030, 5, 2), during: on(2030, 6, 20),
        lastDay: on(2030, 8, 4), after: on(2030, 8, 5),
        // 2026: June 11 – July 19 (the one just played)
        wc26: on(2026, 6, 1), dec26: on(2026, 12, 1), mid28: on(2028, 6, 15),
        other: H.inSeason('math', new Date(2027, 0, 1)),
        seasonal: H.isSeasonal('worldcup'), notSeasonal: H.isSeasonal('math'),
        next: H.nextSeason('worldcup', new Date(2026, 11, 1))
      };
    });
    expect(out).toEqual({
      before: false, first: true, during: true, lastDay: true, after: false,
      wc26: true, dec26: false, mid28: false, other: true,
      seasonal: true, notSeasonal: false,
      next: { from: '2030-06-13', to: '2030-07-21' }
    });
  });

  test('out of season: no World Cup card, never in Today\'s 3, but its stars count', async ({ page }) => {
    // Tuesday 1 December 2026, between tournaments.
    await openHub(page, { at: new Date(2026, 11, 1, 10), wcStars: 7 });
    expect(await wcShown(page)).toBe(false);
    expect(await page.locator('#hub-today a.hub-today-card[href="world-cup.html"]').count()).toBe(0);
    const out = await page.evaluate(() => {
      const H = /** @type {any} */ (HubPlan);
      const u = /** @type {any} */ (window).getActiveUser();
      const ids = H.APPS.map(a => a.id);
      return {
        allowed: H.allowed(u, H.APPS.find(a => a.id === 'worldcup')),
        // Even with every app eligible, Today's 3 is picked from what the hub shows.
        picks: H.pickToday(u, ids.filter(id => H.allowed(u, H.APPS.find(a => a.id === id))), { activity: { last: {}, today: {} }, reviewDue: 0 }),
        stars: /** @type {any} */ (window).getPlayerStats('Test').appStats.worldcup.totalStars,
        total: /** @type {any} */ (window).getPlayerStats('Test').totalStars
      };
    });
    expect(out.allowed).toBe(false);
    expect(out.picks).not.toContain('worldcup');
    expect(out.stars).toBe(7);
    expect(out.total).toBe(7);
  });

  test('in season the World Cup card is back on the hub', async ({ page }) => {
    // Thursday 20 June 2030, during the tournament.
    await openHub(page, { at: new Date(2030, 5, 20, 10) });
    expect(await wcShown(page)).toBe(true);
  });

  test('a parent can show seasonal apps all year from Parents Corner', async ({ page }) => {
    await openHub(page, { at: new Date(2026, 11, 1, 10) });
    expect(await wcShown(page)).toBe(false);
    await page.evaluate(() => { /* @ts-ignore */ window.openParentsCorner(); });
    await page.locator('details.pk-hub-ages > summary').click();
    const box = page.locator('#pk-seasonal-always');
    await expect(box).not.toBeChecked();
    await expect(page.locator('.pk-seasonal')).toContainText('Jun 13, 2030');
    await box.check();
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('zs_hub_seasonal')).always)).toBe(true);
    expect(await wcShown(page)).toBe(true);
    await box.uncheck();
    expect(await wcShown(page)).toBe(false);
  });

  test('the setting is kept across a reload, and syncs with the household', async ({ page }) => {
    await openHub(page, { at: new Date(2026, 11, 1, 10), always: true });
    expect(await wcShown(page)).toBe(true);
    const src = fs.readFileSync(path.resolve(__dirname, '..', '..', 'js', 'sync.js'), 'utf8');
    expect(src).toContain("'zs_hub_seasonal'");
  });

  test('world-cup.html still opens by direct link out of season', async ({ page }) => {
    await page.route(/tail57521e\.ts\.net/, r => r.abort());
    await page.route(/raw\.githubusercontent\.com/, r => r.abort());
    await page.clock.setFixedTime(new Date(2026, 11, 1, 10));
    await page.addInitScript(() => {
      const p = { name: 'Test', color: 'blue', age: 9, avatar: '🦊' };
      localStorage.setItem('zs_profiles', JSON.stringify([p]));
      localStorage.setItem('zs_active_user', JSON.stringify(p));
    });
    await page.goto('/world-cup.html');
    await expect(page.locator('#screen-home')).toBeVisible();
  });
});
