// @ts-check
// Money Master and Invest Quest left the hub and live under Banco Familia >
// Learn · Aprende. Nothing a kid earned may be lost: the same saved data,
// the same stars (the same totals), the same badges, and the old pages
// still open from an old link or bookmark.
const { test, expect } = require('@playwright/test');

// An invented kid with progress in both old apps.
const MONEY = { clp: { identify: { score: 10, stars: 3 }, count: { score: 8, stars: 2 }, compare: { score: 5, stars: 1 } },
                usd: { identify: { score: 4, stars: 1 }, change: { score: 7, stars: 2 } } };
const INVEST = { games: 4, bestRoi: 0.62, bestStars: 3, quizBest: 8, mathBest: { returns: 6, roi: 5 } };
const OTHER = { 'zs_chess_': { puzzlesSolved: 4, wins: 2 } };   // so the total is not only these two

// The star rules as they were before the fold (js/auth.js on main), applied
// by hand: the "before" total.
function starsBefore() {
  let money = 0;
  for (const cur in MONEY) for (const mode in MONEY[cur]) money += MONEY[cur][mode].stars || 0;
  const invest = (INVEST.bestStars || 0) + ((INVEST.quizBest || 0) >= 7 ? 1 : 0) + Object.keys(INVEST.mathBest || {}).length;
  const chess = OTHER.zs_chess_.puzzlesSolved + OTHER.zs_chess_.wins;
  return { money, invest, total: money + invest + chess };
}

async function setKid(page, { age = 10, progress = true } = {}) {
  await page.route(/tail57521e\.ts\.net/, r => r.abort());
  await page.clock.setFixedTime(new Date(2026, 11, 1, 10, 0, 0));
  await page.addInitScript(([age, progress, money, invest, other]) => {
    if (localStorage.getItem('zs_profiles')) return;
    const p = { name: 'Lucia Test', color: 'blue', age, avatar: '🦊' };
    localStorage.setItem('zs_profiles', JSON.stringify([p]));
    localStorage.setItem('zs_active_user', JSON.stringify(p));
    localStorage.setItem('zs_schedule_mode', 'all');
    if (progress) {
      localStorage.setItem('zs_money_lucia_test', JSON.stringify(money));
      localStorage.setItem('zs_invest_lucia_test', JSON.stringify(invest));
      for (const k in other) localStorage.setItem(k + 'lucia_test', JSON.stringify(other[k]));
    }
  }, [age, progress, MONEY, INVEST, OTHER]);
}

test.describe('Banco Familia · Aprende (Money Master and Invest Quest)', () => {

  test('a kid\'s total stars are the same before and after the fold', async ({ page }) => {
    await setKid(page);
    await page.goto('/');
    await page.waitForFunction(() => typeof window.getPlayerStats === 'function');
    const after = await page.evaluate(() => {
      const s = /** @type {any} */ (window).getPlayerStats('Lucia Test');
      const g = /** @type {any} */ (window).getAppStars;
      return { total: s.totalStars, money: g('money', s.appStats.money), invest: g('invest', s.appStats.invest),
               keys: [localStorage.getItem('zs_money_lucia_test'), localStorage.getItem('zs_invest_lucia_test')] };
    });
    const before = starsBefore();
    expect(before).toEqual({ money: 9, invest: 6, total: 21 });
    expect(after.money).toBe(before.money);
    expect(after.invest).toBe(before.invest);
    expect(after.total).toBe(before.total);
    // The saved data itself is untouched.
    expect(JSON.parse(after.keys[0])).toEqual(MONEY);
    expect(JSON.parse(after.keys[1])).toEqual(INVEST);
  });

  test('the hub has no Money Master or Invest Quest card, and never suggests them', async ({ page }) => {
    await setKid(page);
    await page.goto('/');
    await page.waitForFunction(() => !!document.getElementById('hub-today'));
    const out = await page.evaluate(() => {
      const H = /** @type {any} */ (window).HubPlan, S = /** @type {any} */ (window).AppSchedule;
      return {
        cards: [...document.querySelectorAll('a.app-card')].map(a => a.getAttribute('href')),
        catalog: H.APPS.map(a => a.id),
        scheduled: [0, 1, 2, 3, 4, 5, 6].some(d => S.getScheduleForDay(d).apps.some(id => id === 'money' || id === 'invest')),
        all: S.ALL_APPS.map(a => a.id),
        today: [...document.querySelectorAll('#hub-today a')].map(a => a.getAttribute('href')),
        // Their activity counts as Banco Familia.
        logMoney: (H.appForLogName('Money Master') || {}).id, logInvest: (H.appForLogName('Invest Quest') || {}).id
      };
    });
    for (const href of ['money-master.html', 'invest-quest.html']) {
      expect(out.cards).not.toContain(href);
      expect(out.today).not.toContain(href);
    }
    expect(out.cards).toContain('banco.html');
    expect(out.catalog).not.toContain('money');
    expect(out.catalog).not.toContain('invest');
    expect(out.all).not.toContain('money');
    expect(out.scheduled).toBe(false);
    expect(out.logMoney).toBe('bank');
    expect(out.logInvest).toBe('bank');
  });

  test('the Parent Dashboard still lists their stars', async ({ page }) => {
    await setKid(page);
    await page.goto('/');
    await page.waitForFunction(() => typeof window.openDashboard === 'function');
    await page.evaluate(() => /** @type {any} */ (window).openDashboard());
    await expect(page.locator('#dash-content .dash-app-row', { hasText: 'Money Master' })).toContainText('⭐ 9');
    await expect(page.locator('#dash-content .dash-app-row', { hasText: 'Invest Quest' })).toContainText('⭐ 6');
  });

  test('Banco shows Learn on its home screen, with the same stars', async ({ page }) => {
    await setKid(page);
    await page.goto('/banco.html');
    const teaser = page.locator('.bk-ap-teaser');
    await expect(teaser).toBeVisible();
    await expect(teaser).toContainText('15 stars');          // 9 + 6
    await teaser.click();
    await expect(page.locator('.bk-ap-head')).toBeVisible();
    // Coins and notes, then Investing for a 10-year-old.
    await expect(page.locator('h2.bk-h2').first()).toContainText('★ 9');
    await expect(page.locator('h2.bk-h2').nth(1)).toContainText('Investing');
    await expect(page.locator('h2.bk-h2').nth(1)).toContainText('★ 6');
    const hrefs = await page.locator('.bk-ap-tile').evaluateAll(els => els.map(e => e.getAttribute('href')));
    expect(hrefs).toContain('money-master.html?mode=identify&from=banco');
    expect(hrefs).toContain('money-master.html?mode=museum&from=banco');
    expect(hrefs).toContain('invest-quest.html?go=play&from=banco');
    expect(hrefs).toContain('invest-quest.html?go=learn&from=banco');
    expect(hrefs).toContain('invest-quest.html?go=math&from=banco');
    // A mode's tile shows its best stars in either currency (identify: 3).
    await expect(page.locator('.bk-ap-tile[href*="mode=identify"] .bk-ap-star.on')).toHaveCount(3);
    await expect(page.locator('.bk-ap-tile[href*="go=math"] .bk-ap-star.on')).toHaveCount(2);
    // Coin art, drawn by Money Master's own art code.
    await expect(page.locator('.bk-ap-tile[href*="mode=identify"] svg').first()).toBeAttached();
    // Back to the accounts.
    await page.getByRole('button', { name: '← Banco Familia' }).click();
    await expect(page.locator('.bk-ap-teaser')).toBeVisible();
  });

  test('ages: a 4-year-old gets the coin games, not investing; an older kid gets everything', async ({ page }) => {
    await setKid(page, { age: 4, progress: false });
    await page.goto('/banco.html#aprende');
    await expect(page.locator('.bk-ap-head')).toBeVisible();
    const ids = await page.locator('.bk-ap-tile').evaluateAll(els => els.map(e => e.getAttribute('href')));
    expect(ids).toEqual([
      'money-master.html?mode=identify&from=banco', 'money-master.html?mode=count&from=banco',
      'money-master.html?mode=change&from=banco', 'money-master.html?mode=museum&from=banco']);
    await expect(page.locator('text=Investing')).toHaveCount(0);
    // Read aloud: each tile says its name.
    await expect(page.locator('.bk-ap-tile[data-speak]')).toHaveCount(4);
    await expect(page.locator('.bk-ap-new').first()).toBeVisible();
  });

  test('a young kid who already played Invest Quest still finds it', async ({ page }) => {
    await setKid(page, { age: 7 });
    await page.goto('/banco.html#aprende');
    await expect(page.locator('.bk-ap-tile[href*="invest-quest.html"]')).toHaveCount(3);
  });

  test('the old pages still open, and lead back to Banco', async ({ page }) => {
    await setKid(page);
    await page.goto('/money-master.html');
    await expect(page.locator('.mm-mode-grid')).toBeVisible();
    await expect(page.locator('a.mm-home-link')).toHaveAttribute('href', 'banco.html#aprende');
    await page.goto('/invest-quest.html');
    await expect(page.locator('.iq-home-grid')).toBeVisible();
    await expect(page.locator('a.iq-home-link')).toHaveAttribute('href', 'banco.html#aprende');
    await page.locator('a.iq-home-link').click();
    await expect(page.locator('.bk-ap-head')).toBeVisible();
  });

  test('a tile opens the right part of the old app', async ({ page }) => {
    await setKid(page);
    await page.goto('/money-master.html?mode=change&from=banco');
    await expect(page.locator('.mm-topbar')).toContainText('Make Change');
    await page.goto('/money-master.html?mode=museum&from=banco');
    await expect(page.locator('.mm-mus-grid')).toBeVisible();
    await page.goto('/invest-quest.html?go=learn&from=banco');
    await expect(page.locator('.iq-concept').first()).toBeVisible();
    await page.goto('/invest-quest.html?go=math&from=banco');
    await expect(page.locator('#iq-wrap')).toContainText('ROI');
    // From Mi Negocio, "give change" comes back to Mi Negocio.
    await page.goto('/money-master.html?mode=change&from=negocio');
    await page.locator('.mm-back-btn').click();
    await expect(page.locator('a.mm-home-link')).toHaveAttribute('href', 'mi-negocio.html');
  });

  test('Mi Negocio links to giving-change practice', async ({ page }) => {
    await setKid(page);
    await page.goto('/mi-negocio.html');
    await expect(page.locator('a.mn-card-change')).toHaveAttribute('href', 'money-master.html?mode=change&from=negocio');
  });

  test('a finished Money Master round is in the activity log, under Banco Familia', async ({ page }) => {
    await setKid(page, { progress: false });
    await page.goto('/money-master.html');
    await page.waitForFunction(() => typeof (/** @type {any} */ (window).ActivityLog) !== 'undefined');
    const entry = await page.evaluate(() => {
      // Play a whole round of "Which coin?" by answering every question.
      const MM = /** @type {any} */ (window).MoneyMaster;
      MM.start('identify');
      for (let i = 0; i < 10; i++) {
        const q = MM._state.q;
        const idx = q.options ? q.options.findIndex(o => o.correct) : 0;
        const btn = document.querySelector('[data-act="opt"][data-i="' + idx + '"]');
        MM._answer(btn, idx);
        const next = /** @type {HTMLElement} */ (document.querySelector('[data-act="next"]'));
        if (next) next.click();
      }
      const log = /** @type {any} */ (window).ActivityLog.getForUser('Lucia Test');
      return log[log.length - 1];
    });
    expect(entry && entry.app).toBe('Money Master');
    expect(await page.evaluate(() => /** @type {any} */ (window).getAppStars('money', JSON.parse(localStorage.getItem('zs_money_lucia_test'))))).toBeGreaterThan(0);
  });
});
