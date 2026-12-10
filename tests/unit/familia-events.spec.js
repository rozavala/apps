// @ts-check
// The family hub's "what is coming, soonest first" (js/familia.js, window.FamiliaHub):
// the Christmas play (one day) and the tennis tournament (several) in date order,
// one that is over (after its last day, California time) left out.
const { test, expect } = require('@playwright/test');

test.beforeEach(async ({ page }) => {
  await page.route(/tail57521e\.ts\.net/, r => r.abort());
  // off the family site the page only says where it belongs; the helpers are there all the same
  await page.goto('/familia.html');
  await page.waitForFunction(() => !!(/** @type {any} */ (window).FamiliaHub));
});

const NAV = { id: 'navidad', first: '2026-12-24', last: '2026-12-24' };
const TEN = { id: 'tenis', first: '2026-12-27', last: '2027-01-01' };
/** @param {import('@playwright/test').Page} page @param {any[]} list @param {string} today */
const order = (page, list, today) => page.evaluate(([l, t]) => /** @type {any} */ (window).FamiliaHub.orderEvents(l, t).map(e => e.id), [list, today]);

test('soonest first, whatever order they come in', async ({ page }) => {
  expect(await order(page, [TEN, NAV], '2026-12-07')).toEqual(['navidad', 'tenis']);
  expect(await order(page, [NAV, TEN], '2026-12-07')).toEqual(['navidad', 'tenis']);
  // a tournament that starts first comes first
  expect(await order(page, [NAV, { id: 'tenis', first: '2026-12-20', last: '2026-12-22' }], '2026-12-07')).toEqual(['tenis', 'navidad']);
  // the same first day: the one that ends first
  expect(await order(page, [{ id: 'b', first: '2026-12-24', last: '2026-12-30' }, { id: 'a', first: '2026-12-24', last: '2026-12-24' }], '2026-12-07')).toEqual(['a', 'b']);
});

test('an event shows through its last day and is gone the day after', async ({ page }) => {
  expect(await order(page, [NAV, TEN], '2026-12-24')).toEqual(['navidad', 'tenis']);
  expect(await order(page, [NAV, TEN], '2026-12-25')).toEqual(['tenis']);
  // under way: still there
  expect(await order(page, [NAV, TEN], '2026-12-29')).toEqual(['tenis']);
  expect(await order(page, [NAV, TEN], '2027-01-01')).toEqual(['tenis']);
  expect(await order(page, [NAV, TEN], '2027-01-02')).toEqual([]);
  // no last day: its first day is its last
  expect(await order(page, [{ id: 'x', first: '2026-12-24' }], '2026-12-25')).toEqual([]);
  // no date at all: kept, last
  expect(await order(page, [{ id: 'x' }, NAV], '2026-12-07')).toEqual(['navidad', 'x']);
});

test('"today" is California\'s: late on the 24th there is still the 24th', async ({ page }) => {
  const today = (iso) => page.evaluate((s) => /** @type {any} */ (window).FamiliaHub.pacificToday(new Date(s)), iso);
  // 07:30 UTC on the 25th is 23:30 on the 24th in California
  expect(await today('2026-12-25T07:30:00Z')).toBe('2026-12-24');
  expect(await today('2026-12-25T08:30:00Z')).toBe('2026-12-25');
  // summer time too
  expect(await today('2027-07-01T06:30:00Z')).toBe('2027-06-30');
});

// Guests ("invitados", the roster's `guest`) are not of the family: the hub's family views
// (the birthdays) leave them out. Invented people.
test('the hub\'s birthdays are the family\'s: a guest\'s is left out', async ({ page }) => {
  const list = [
    { id: 'p000000000001', name: 'Sofía Prueba', birthday: { m: 12, d: 9 } },
    { id: 'p000000000002', name: 'Bruno Visita', guest: true, birthday: { m: 12, d: 8 } },
    { id: 'p000000000003', name: 'Pedro Prueba', birthday: { m: 3, d: 4 } }
  ];
  const r = await page.evaluate((l) => {
    const H = /** @type {any} */ (window).FamiliaHub;
    const fam = H.familyOf(l);
    return { fam: fam.map(p => p.name), soon: H.upcoming(fam, new Date(2026, 11, 7)).map(x => x.p.name), all: H.upcoming(l, new Date(2026, 11, 7)).map(x => x.p.name) };
  }, list);
  expect(r.fam).toEqual(['Sofía Prueba', 'Pedro Prueba']);
  expect(r.soon).toEqual(['Sofía Prueba']);
  expect(r.all).toEqual(['Bruno Visita', 'Sofía Prueba']);
});
