// @ts-check
// Seguro y Listo in the browser: the topics by age, "ask a parent" when
// nothing is set, a parent typing the home details behind the PIN, the
// address and phone games, the pretend 911 phone (which never has a phone
// link and never leaves the page), a lesson with stars, the pack-the-kit
// game, a family drill checked with the PIN, and the phone layout.
// Invented family data only; the live sync server is never reached.
const { test, expect } = require('@playwright/test');

const KEY = 'zs_seguro_test';
const HOME_KEY = 'zs_safety_home';
const INVENTED_HOME = {
  v: 1, address: { number: '1450', street: 'Lighthouse Road', unit: '', city: 'Fremont', state: 'CA', zip: '94536' },
  phones: [{ label: 'Mamá', num: '6505550142' }, { label: 'Papá', num: '4085550199' }], meeting: 'the big oak by the mailbox', hideBody: false
};

/**
 * @param {import('@playwright/test').Page} page
 * @param {{ age?: number, home?: any, saved?: any, width?: number, clock?: boolean }} [o]
 */
async function open(page, { age = 8, home = null, saved = null, width = 390, clock = false } = {}) {
  await page.setViewportSize({ width, height: 844 });
  await page.route(/tail57521e\.ts\.net/, r => r.abort());
  if (clock) await page.clock.install({ time: new Date('2026-12-01T17:00:00-08:00') });
  await page.addInitScript(({ age, home, saved, KEY, HOME_KEY }) => {
    if (!localStorage.getItem('zs_profiles')) {
      const p = { name: 'Test', color: 'blue', age, avatar: '🦊' };
      localStorage.setItem('zs_profiles', JSON.stringify([p]));
      localStorage.setItem('zs_active_user', JSON.stringify(p));
      localStorage.setItem('zs_tts', JSON.stringify({ test: { mode: 'off', enabled: false } }));
      if (home) localStorage.setItem(HOME_KEY, JSON.stringify(home));
      if (saved) localStorage.setItem(KEY, JSON.stringify(saved));
    }
  }, { age, home, saved, KEY, HOME_KEY });
  await page.goto('/seguro.html');
  await page.waitForSelector('.sg-hero');
}
const saved = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null'), KEY);
const homeSaved = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null'), HOME_KEY);
const view = (page) => page.locator('#sg-wrap');
async function pin(page, value = '1234') {
  await page.locator('.zsd-input').fill(value);
  await page.keyboard.press('Enter');
}
async function noPhoneLinks(page) {
  expect(await page.locator('a[href^="tel:" i], a[href^="sms:" i], [href*="tel:" i]').count()).toBe(0);
  expect(await page.content()).not.toMatch(/\btel:/i);
}

test.describe('Seguro y Listo', () => {

  test('loads with no errors; topics follow the age', async ({ page, browser }) => {
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await open(page, { age: 8 });
    await expect(page.locator('.sg-topic')).toHaveCount(11);
    await expect(page.locator('.sg-hero svg')).toHaveCount(1);
    expect(errors).toEqual([]);

    const little = await browser.newPage({ serviceWorkers: 'block' });   // its own storage
    await open(little, { age: 5 });
    const ids = await little.locator('.sg-topic').evaluateAll(b => b.map(x => x.getAttribute('data-topic')));
    expect(ids).toEqual(['addr', 'phone', 'when911', 'call', 'lost', 'rules', 'quake', 'fire', 'drills']);
    await little.close();
  });

  test('with nothing set up, the address and phone games ask for a parent', async ({ page }) => {
    await open(page);
    await page.locator('[data-topic="addr"]').click();
    await expect(page.locator('.sg-ask')).toContainText(/Pídele ayuda|Ask your mum/);
    await expect(page.locator('[data-addr-start]')).toHaveCount(0);
    await page.locator('[data-go="home"]').click();
    await page.locator('[data-topic="phone"]').click();
    await expect(page.locator('.sg-ask')).toBeVisible();
    await expect(page.locator('.sg-keys')).toHaveCount(0);
  });

  test('a parent types the home details behind the PIN; they are saved as household data', async ({ page }) => {
    await open(page);
    // wrong PIN: nothing opens
    await page.locator('[data-go="parents"]').click();
    await pin(page, '0000');
    await expect(view(page)).toHaveAttribute('data-view', 'home');
    // the parent PIN (the suite default)
    await page.locator('[data-go="parents"]').click();
    await pin(page);
    await expect(view(page)).toHaveAttribute('data-view', 'parents');
    await page.fill('#sg-f-number', '1450');
    await page.fill('#sg-f-street', 'Lighthouse Road');
    await page.fill('#sg-f-city', 'Fremont');
    await page.fill('#sg-f-state', 'ca');
    await page.fill('#sg-f-zip', '94536');
    await page.fill('#sg-f-pl0', 'Mamá');
    await page.fill('#sg-f-pn0', '650-555-01');            // too short
    await page.locator('[data-home-save]').click();
    await expect(page.locator('#sg-err')).toContainText(/10/);
    expect(await homeSaved(page)).toBeNull();
    await page.fill('#sg-f-pn0', '(650) 555-0142');
    await page.fill('#sg-f-meet', 'the big oak by the mailbox');
    await page.locator('[data-home-save]').click();
    const h = await homeSaved(page);
    expect(h.address).toEqual({ number: '1450', street: 'Lighthouse Road', unit: '', city: 'Fremont', state: 'CA', zip: '94536' });
    expect(h.phones).toEqual([{ label: 'Mamá', num: '6505550142' }]);
    expect(h.meeting).toBe('the big oak by the mailbox');
    expect(h._syncedAt).toBeGreaterThan(0);
    // the kid's own progress blob holds none of it
    expect(JSON.stringify(await saved(page) || {})).not.toMatch(/Lighthouse|6505550142/);
    // leaving locks it again
    await page.locator('[data-go="home"]').click();
    await page.locator('[data-go="parents"]').click();
    await expect(page.locator('.zsd-input')).toBeVisible();
  });

  test('my address from memory: the number on the keypad, then street and city; three stars', async ({ page }) => {
    await open(page, { home: INVENTED_HOME });
    await page.locator('[data-topic="addr"]').click();
    await expect(page.locator('.sg-show .sg-big')).toHaveText('1450 Lighthouse Road, Fremont, CA 94536');
    await page.locator('[data-addr-start]').click();
    for (const k of '1450') await page.locator('[data-key="' + k + '"]').click();
    await page.locator('.sg-word', { hasText: 'Lighthouse Road' }).click();
    await page.locator('.sg-word', { hasText: 'Fremont' }).click();
    await expect(page.locator('.sg-done .sg-st.on')).toHaveCount(3);
    expect((await saved(page)).prac.addr).toBe(3);
    // the activity log never gets the address
    const log = await page.evaluate(() => JSON.stringify(Object.keys(localStorage).filter(k => k.startsWith('zs_activity')).map(k => localStorage.getItem(k))));
    expect(log).not.toMatch(/1450|Lighthouse|Fremont/);
  });

  test('a wrong digit is a slip, a hint shows the next one: two stars', async ({ page }) => {
    await open(page, { home: INVENTED_HOME, age: 10 });
    await page.locator('[data-topic="addr"]').click();
    await page.locator('[data-addr-start]').click();
    await page.locator('[data-key="2"]').click();
    await expect(page.locator('.sg-why.no')).toBeVisible();
    await page.locator('[data-hint]').click();                   // shows the 1
    for (const k of '450') await page.locator('[data-key="' + k + '"]').click();
    await page.locator('.sg-word', { hasText: 'Lighthouse Road' }).click();
    await page.locator('.sg-word', { hasText: 'Fremont' }).click();
    for (const k of '94536') await page.locator('[data-key="' + k + '"]').click();   // 9+ also type the ZIP
    expect((await saved(page)).prac.addr).toBe(2);
  });

  test('my parents\' phone: copying is one star, from memory three', async ({ page }) => {
    await open(page, { home: INVENTED_HOME });
    await page.locator('[data-topic="phone"]').click();
    await expect(page.locator('.sg-show .sg-big')).toHaveText('(650) 555-0142');
    await page.locator('[data-ph="1"]').click();                  // Papá's
    await expect(page.locator('.sg-show .sg-big')).toHaveText('(408) 555-0199');
    await page.locator('[data-ph-start="copy"]').click();
    await expect(page.locator('.sg-dbox.ghost')).toHaveCount(10);
    for (const k of '4085550199') await page.locator('[data-key="' + k + '"]').click();
    expect((await saved(page)).prac.phone).toBe(1);
    await page.locator('[data-ph-start="memory"]').click();
    await expect(page.locator('.sg-dbox.ghost')).toHaveCount(0);
    for (const k of '4085550199') await page.locator('[data-key="' + k + '"]').click();
    expect((await saved(page)).prac.phone).toBe(3);
  });

  test('the pretend 911 phone: dial 9-1-1, answer the helper, stay on the line; never a phone link', async ({ page }) => {
    const nav = [];
    page.on('framenavigated', f => { if (f === page.mainFrame()) nav.push(f.url()); });
    await open(page, { home: INVENTED_HOME });
    await page.locator('[data-topic="call"]').click();
    await expect(page.locator('.sg-banner')).toContainText(/no llama a nadie|never calls anyone/);
    await noPhoneLinks(page);
    // the green button waits for 9-1-1; a wrong key starts again
    await expect(page.locator('[data-callgo]')).toBeDisabled();
    await page.locator('[data-key="9"]').click();
    await page.locator('[data-key="2"]').click();
    await expect(page.locator('.sg-dial')).not.toContainText('9');
    for (const k of '911') await page.locator('[data-key="' + k + '"]').click();
    await expect(page.locator('[data-callgo]')).toBeEnabled();
    await page.locator('[data-callgo]').click();
    await noPhoneLinks(page);
    // answer with what the game knows is right
    const st = await page.evaluate(() => {
      // @ts-ignore
      const C = window.SeguroUI.state.call; return { sc: C.sc.id, where: C.real.where, name: C.real.name };
    });
    expect(st.where).toBe('1450 Lighthouse Road, Fremont, CA 94536');
    expect(st.name).toBe('Test');
    await page.locator('[data-reply="' + st.sc + '"]').click();
    await page.locator('.sg-reply', { hasText: st.where }).click();
    await page.locator('.sg-reply', { hasText: /Test$/ }).click();
    await page.locator('[data-reply="ssyes"], [data-reply="syes"]').first().click();
    await page.locator('[data-callend]').click();
    await noPhoneLinks(page);
    expect((await saved(page)).prac.call).toBe(2);               // the wrong key was one slip
    expect(nav.filter(u => !/\/seguro\.html/.test(u))).toEqual([]);
  });

  test('the pretend phone uses a practice address when none is set', async ({ page }) => {
    await open(page);
    await page.locator('[data-topic="call"]').click();
    await expect(view(page)).toContainText(/dirección de práctica|practice address/);
    // @ts-ignore
    expect(await page.evaluate(() => window.SeguroUI.state.call.real.where)).toBe('1450 Practice Street, Lighthouse City, CA');
  });

  test('when to call 911: right answers on the first try earn three stars', async ({ page }) => {
    await open(page);
    await page.locator('[data-topic="when911"]').click();
    while (await page.locator('[data-card-next]').count()) await page.locator('[data-card-next]').click();
    await page.locator('[data-quiz]').click();
    for (;;) {
      // @ts-ignore
      const call = await page.evaluate(() => { const L = window.SeguroUI.state.lesson; return L.qs[L.qi].item.call; });
      await page.locator('[data-sort="' + (call ? 'yes' : 'no') + '"]').click();
      await expect(page.locator('.sg-why.ok')).toBeVisible();
      await page.locator('[data-qnext]').click();
      if (await page.locator('.sg-done').count()) break;
    }
    await expect(page.locator('.sg-done .sg-st.on')).toHaveCount(3);
    expect((await saved(page)).les.when911).toBe(3);
  });

  test('earthquake: put Drop, Cover, Hold On in order (a wrong tap shakes), then the questions', async ({ page }) => {
    await open(page, { age: 6 });
    await page.locator('[data-topic="quake"]').click();
    while (await page.locator('[data-card-next]').count()) await page.locator('[data-card-next]').click();
    await page.locator('[data-quiz]').click();
    await page.locator('[data-step="2"]').click();                // Hold on first: wrong
    await expect(page.locator('[data-step="2"]')).toHaveClass(/shake/);
    for (const i of [0, 1, 2]) await page.locator('[data-step="' + i + '"]').click();
    await expect(page.locator('.sg-slot.filled')).toHaveCount(3);
    await page.locator('[data-qnext]').click();
    for (;;) {
      // @ts-ignore
      const a = await page.evaluate(() => { const L = window.SeguroUI.state.lesson; return L.qs[L.qi].q.a; });
      await page.locator('[data-opt="' + a + '"]').click();
      await page.locator('[data-qnext]').click();
      if (await page.locator('.sg-done').count()) break;
    }
    const d = await saved(page);
    expect(d.les.quake).toBe(2);                                  // 3 of 4 right the first time (age 6 gets 4 questions)
  });

  test('pack the kit: wrong things explain why; the kit check at home gives a star per 4', async ({ page }) => {
    await open(page, { age: 9 });
    await page.locator('[data-topic="kit"]').click();
    while (await page.locator('[data-card-next]').count()) await page.locator('[data-card-next]').click();
    await page.locator('[data-quiz]').click();
    await page.locator('[data-pack="candle"]').click();
    await expect(page.locator('.sg-why.no')).toContainText(/linterna|flashlight/);
    for (const id of ['water', 'food', 'opener', 'flashlight', 'batteries', 'radio', 'firstaid', 'whistle']) await page.locator('[data-pack="' + id + '"]').click();
    await expect(page.locator('.sg-why.ok')).toBeVisible();
    await page.goto('/seguro.html');
    await page.locator('[data-topic="kit"]').click();
    await page.locator('.sg-link[data-go="kitcheck"]').click();
    for (const id of ['water', 'food', 'opener', 'flashlight', 'radio']) await page.locator('[data-kit="' + id + '"]').click();
    await expect(page.locator('[data-kit="water"]')).toHaveAttribute('aria-pressed', 'true');
    const d = await saved(page);
    expect(Object.keys(d.kit).sort()).toEqual(['flashlight', 'food', 'opener', 'radio', 'water']);
    // @ts-ignore
    expect(await page.evaluate((d) => getAppStars('seguro', d), d)).toBe(1);
  });

  test('a family earthquake drill: hold on for 60 seconds, a parent checks it with the PIN, 2 stars', async ({ page }) => {
    await open(page, { clock: true });
    await page.locator('[data-topic="drills"]').click();
    await page.locator('[data-drill="quake"]').click();
    await page.locator('[data-drill-next]').click();
    await page.locator('[data-drill-next]').click();
    await expect(page.locator('[data-drill-next]')).toBeDisabled();
    await page.locator('[data-hold]').click();
    await page.clock.runFor(30000);
    await expect(page.locator('#sg-ring')).toContainText('30');
    await page.clock.runFor(31000);
    await expect(page.locator('[data-drill-next]')).toBeEnabled();
    await page.locator('[data-drill-next]').click();
    await page.locator('[data-drill-next]').click();
    // wrong PIN: not recorded
    await page.locator('[data-drill-check]').click();
    await pin(page, '0000');
    expect((await saved(page) || { drills: [] }).drills || []).toHaveLength(0);
    await page.locator('[data-drill-check]').click();
    await pin(page);
    await expect(page.locator('.sg-done')).toContainText(/2 estrellas|2 stars/);
    const d = await saved(page);
    expect(d.drills).toHaveLength(1);
    expect(d.drills[0]).toMatchObject({ k: 'quake', d: '2026-12-01' });
    // @ts-ignore
    expect(await page.evaluate((d) => getAppStars('seguro', d), d)).toBe(2);
  });

  test('the fire drill shows the family meeting place a parent set', async ({ page }) => {
    await open(page, { home: INVENTED_HOME });
    await page.locator('[data-topic="drills"]').click();
    await page.locator('[data-drill="fire"]').click();
    for (let i = 0; i < 3; i++) await page.locator('[data-drill-next]').click();
    await expect(view(page)).toContainText('the big oak by the mailbox');
  });

  test('a parent can hide the body-safety card', async ({ page }) => {
    await open(page, { home: Object.assign({}, INVENTED_HOME, { hideBody: true }) });
    await page.locator('[data-topic="rules"]').click();
    const texts = [];
    for (;;) {
      texts.push(await page.locator('.sg-learn-t').innerText());
      if (!(await page.locator('[data-card-next]').count())) break;
      await page.locator('[data-card-next]').click();
    }
    expect(texts.join(' ')).not.toMatch(/traje de baño|swimsuit/);
    expect(texts.join(' ')).toMatch(/Primero pregunto|I check first/);
  });

  test('phone layout: no sideways scrolling on the home screen, a lesson, the pretend phone or the parents\' form', async ({ page }) => {
    await open(page, { width: 360, home: INVENTED_HOME });
    const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(await overflow()).toBeLessThanOrEqual(0);
    await page.locator('[data-topic="call"]').click();
    expect(await overflow()).toBeLessThanOrEqual(0);
    await page.locator('[data-go="home"]').click();
    await page.locator('[data-topic="fire"]').click();
    expect(await overflow()).toBeLessThanOrEqual(0);
    await page.locator('[data-go="home"]').click();
    await page.locator('[data-go="parents"]').click();
    await pin(page);
    expect(await overflow()).toBeLessThanOrEqual(0);
    // every button is at least 44 px tall
    const small = await page.locator('#sg-wrap button:visible').evaluateAll(bs => bs.filter(b => b.getBoundingClientRect().height < 43.5).map(b => b.outerHTML.slice(0, 60)));
    expect(small).toEqual([]);
  });
});
