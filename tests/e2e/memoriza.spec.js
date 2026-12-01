// @ts-check
// Memoriza, in the browser: the home screen, learning a text through all
// four steps with the real controls, a due review moving up a box, missed
// words reaching Repaso del día, the parent PIN (own texts, the recital
// seal), ages and languages, read-along, the phone layout, the hub's
// Today's 3 and the Progress Manager reset. Service workers are blocked
// and the sync server is never reached.
const { test, expect } = require('@playwright/test');

const NOW = new Date(2026, 11, 1, 10, 0, 0);                 // 1 Dec 2026, Pacific time
const dayNum = d => Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
const TODAY = dayNum(NOW);

async function open(page, o = {}) {
  const { age = 10, lang = 'en', saved, speech = false, w, path = '/memoriza.html?seed=5', install = false } = o;
  await page.route(/tail57521e\.ts\.net/, r => r.abort());
  if (w) await page.setViewportSize({ width: w, height: 860 });
  if (install) await page.clock.install({ time: NOW }); else await page.clock.setFixedTime(NOW);
  await page.addInitScript(([age, lang, saved, speech]) => {
    if (!localStorage.getItem('zs_profiles')) {
      const p = { name: 'Test', color: 'blue', age, avatar: '🦊', lang };
      localStorage.setItem('zs_profiles', JSON.stringify([p]));
      localStorage.setItem('zs_active_user', JSON.stringify(p));
      localStorage.setItem('zs_parent_pin', '2468');
      if (saved) localStorage.setItem('zs_memoriza_test', JSON.stringify(saved));
    }
    // @ts-ignore
    window.__said = [];
    if (speech) {
      const synth = { speaking: false, getVoices: () => [], speak(u) { // @ts-ignore
        window.__said.push([u.text, u.lang]); }, cancel() {}, addEventListener() {} };
      Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
      // @ts-ignore
      window.SpeechSynthesisUtterance = function (t) { this.text = t; };
    }
  }, [age, lang, saved || null, speech]);
  await page.goto(path);
  if (path.indexOf('memoriza') >= 0) await page.waitForSelector('#mz-main .mz-head');
}
const saved = page => page.evaluate(() => JSON.parse(localStorage.getItem('zs_memoriza_test') || 'null'));
const review = page => page.evaluate(() => JSON.parse(localStorage.getItem('zs_review_test') || 'null'));
/** the right word for the current blank of a fill-in step */
const rightWord = page => page.evaluate(() => {
  const r = /** @type {any} */ (window).Memoriza.run(), b = r.blanks[r.cur];
  return b ? r.lines[b.li].toks[b.ti].w : null;
});
async function solveCloze(page, wrongFirst) {
  let first = true;
  for (;;) {
    if (await page.locator('#mz-result').count()) return;
    const w = await rightWord(page);
    if (w == null) return;
    if (first && wrongFirst) {
      // two wrong picks: the word is shown and counted as missed
      for (let k = 0; k < 2; k++) {
        const wrong = page.locator('.mz-choice:not([disabled])').filter({ hasNotText: new RegExp('^' + w + '$') }).first();
        await wrong.click();
      }
      first = false;
      await page.waitForFunction(() => /** @type {any} */ (window).Memoriza.run().blanks[0].state === 'miss');
      continue;
    }
    first = false;
    await page.locator('.mz-choice', { hasText: new RegExp('^' + w + '$') }).first().click();
  }
}
async function sayAllLines(page) {
  for (;;) {
    if (await page.locator('#mz-result').count()) return;
    await page.click('#mz-show');
    await page.click('#mz-yes');
  }
}
/** the first letters (whole numbers) of what a typing step still asks for */
const letters = page => page.evaluate(() => {
  const r = /** @type {any} */ (window).Memoriza.run();
  return r.toks.slice(r.cur).map(t => { const w = r.lines[t.li].toks[t.ti].w; return /^\d+$/.test(w) ? w : w[0]; }).join('');
});
async function pin(page, value) {
  await page.fill('.zsd-input', value);
  await page.click('.zsd-ok');
}

test.describe('Memoriza', () => {

  test('home: six packs, nothing due, and no script errors', async ({ page }) => {
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await open(page);
    await expect(page.locator('.mz-pack')).toHaveCount(6);
    await expect(page.locator('.mz-pack[data-pack="prayers"]')).toContainText('Prayers');
    await expect(page.locator('#mz-due')).toContainText('Nothing to review');
    await expect(page.locator('#mz-total')).toHaveText('★ 0');
    await page.click('.mz-pack[data-pack="bible"]');
    await expect(page.locator('.mz-note')).toContainText('Douay-Rheims');
    await expect(page.locator('.mz-row[data-item="bi-ps23-en"]')).toContainText('Psalm 22:1 (23:1)');
    expect(errors).toEqual([]);
  });

  test('learning a poem: listen, fill in, first letters, then type it by heart → box 1 and a star', async ({ page }) => {
    await open(page);
    await page.click('.mz-pack[data-pack="poems"]');
    await page.click('.mz-row[data-item="po-happy"]');
    await expect(page.locator('#mz-item-title')).toHaveText('Happy Thought');
    await expect(page.locator('.mz-step[data-step="2"]')).toBeDisabled();
    await page.click('.mz-step[data-step="1"]');
    await expect(page.locator('#mz-main .mz-text .mz-line')).toHaveCount(2);
    await page.click('#mz-listen-done');

    // step 2 opens by itself
    await expect(page.locator('.mz-choice').first()).toBeVisible();
    await solveCloze(page, false);
    await expect(page.locator('#mz-result')).toHaveClass(/pass/);
    expect((await saved(page)).it['po-happy'].st).toBe(2);
    await page.click('#mz-next');

    // step 3: first letters, say each line and check it
    await expect(page.locator('.mz-init').first()).toHaveText('T__');
    await sayAllLines(page);
    await page.click('#mz-next');

    // step 4 at age 10: type the first letter of each word
    await expect(page.locator('#mz-type')).toBeFocused();
    await page.locator('#mz-type').pressSequentially(await letters(page));
    await expect(page.locator('#mz-result')).toHaveClass(/pass/);
    await expect(page.locator('.mz-res-score')).toHaveText('20 / 20');
    const d = await saved(page);
    expect(d.it['po-happy']).toMatchObject({ st: 4, box: 1, due: TODAY + 1 });
    await expect(page.locator('#mz-total')).toHaveText('★ 1');
    // the same number the hub and Trophy Room use
    expect(await page.evaluate(() => /** @type {any} */ (window).getAppStars('memoriza', JSON.parse(localStorage.getItem('zs_memoriza_test'))))).toBe(1);
    await page.click('#mz-back-item');
    await expect(page.locator('.mz-kept')).toContainText('Next review: tomorrow');
  });

  test('a wrong letter twice marks the word missed and the line goes to Repaso', async ({ page }) => {
    await open(page);
    await page.evaluate(() => /** @type {any} */ (window).Memoriza.step('po-rain', 4));
    await page.locator('#mz-type').pressSequentially('zzzzzz');            // «The rain is» missed: 19 / 22 is under 90 %
    await expect(page.locator('.mz-w.miss')).toHaveText(['The', 'rain', 'is']);
    await page.locator('#mz-type').pressSequentially(await letters(page));
    await expect(page.locator('#mz-result')).not.toHaveClass(/pass/);
    const d = await saved(page);
    expect(((d && d.it && d.it['po-rain']) || {}).box).toBeFalsy();          // not learned: nothing saved
    const rv = await review(page);
    expect(rv.items['memoriza:po-rain.en.0']).toMatchObject({ app: 'memoriza', answer: 'The', box: 1 });
    expect(rv.items['memoriza:po-rain.en.0'].prompt).toBe('Rain: «____ rain is raining all around,»');
  });

  test('missed blanks show up in Repaso del día the next day, under Memoriza', async ({ page }) => {
    await open(page);
    await page.evaluate(() => /** @type {any} */ (window).Memoriza.step('pr-gloria-en', 2));
    await solveCloze(page, true);
    const rv = await review(page);
    const ids = Object.keys(rv.items);
    expect(ids.length).toBe(1);
    expect(ids[0]).toMatch(/^memoriza:pr-gloria-en\.en\.\d+$/);
    expect(rv.items[ids[0]].choices.length).toBeGreaterThanOrEqual(2);

    const page2 = await page.context().newPage();
    await page2.clock.setFixedTime(new Date(2026, 11, 2, 10));
    await page2.route(/tail57521e\.ts\.net/, r => r.abort());
    await page2.goto('/repaso.html');
    await page2.click('#rp-go');
    await expect(page2.locator('#rp-from')).toHaveText('Memoriza');
    await expect(page2.locator('#rp-prompt')).toContainText('Glory Be: «');
  });

  test('a due text: on the home screen, said line by line, up a box', async ({ page }) => {
    await open(page, { age: 7, lang: 'es', saved: { v: 1, it: { 'pr-gloria-es': { st: 4, box: 2, due: TODAY - 1 }, 'pr-ave-es': { st: 4, box: 3, due: TODAY + 2 } } } });
    await expect(page.locator('#mz-due')).toHaveText('1 texto para repasar');
    await page.click('#mz-review-go');
    // age 7: say it, then check each line; nothing shows before «Ver»
    await expect(page.locator('.mz-hidden-line')).toHaveCount(6);
    await expect(page.locator('#mz-type')).toHaveCount(0);
    await sayAllLines(page);
    await expect(page.locator('#mz-result')).toContainText('caja 3');
    expect((await saved(page)).it['pr-gloria-es']).toMatchObject({ box: 3, due: TODAY + 4, ok: 1 });
    await page.click('#mz-finish');
    await expect(page.locator('#mz-due')).toContainText('Nada para repasar');
  });

  test('a poor review goes back to box 1', async ({ page }) => {
    await open(page, { age: 7, lang: 'es', saved: { v: 1, it: { 'pr-gloria-es': { st: 4, box: 4, due: TODAY } } } });
    await page.click('#mz-review-go');
    for (let i = 0; i < 6; i++) { await page.click('#mz-show'); await page.click(i < 2 ? '#mz-no' : '#mz-yes'); }
    expect((await saved(page)).it['pr-gloria-es']).toMatchObject({ box: 1, due: TODAY + 1, miss: 1 });
    expect(Object.keys((await review(page)).items).length).toBe(2);
  });

  test('parents add a text behind the PIN; the kid learns it in its own pack; parents can delete it', async ({ page }) => {
    await open(page, { lang: 'es', age: 9 });
    await page.click('#mz-parents');
    await pin(page, '1111');
    await expect(page.locator('.zsd-toast')).toContainText('PIN incorrecto');
    expect((await page.evaluate(() => /** @type {any} */ (window).Memoriza.state())).view).toBe('home');
    await page.click('#mz-parents');
    await pin(page, '2468');
    await page.click('#mz-add');
    await page.fill('#mz-f-title', 'Poema del colegio');
    await page.fill('#mz-f-by', 'Para el acto del viernes');
    await page.selectOption('#mz-f-lang', 'es');
    await page.fill('#mz-f-text', 'Mi bandera es de colores,\nla llevo en el corazón.\n\n\nCanto alegre con mis amigos\nuna linda canción.');
    await page.click('#mz-f-save');
    await expect(page.locator('.mz-row[data-custom]')).toHaveCount(1);
    const d = await saved(page);
    expect(d.custom.length).toBe(1);
    expect(d.custom[0]).toMatchObject({ title: 'Poema del colegio', lang: 'es', text: 'Mi bandera es de colores,\nla llevo en el corazón.\n\nCanto alegre con mis amigos\nuna linda canción.', added: '2026-12-01' });
    // leaving the parents' page locks it again
    await page.click('.mz-back');
    expect((await page.evaluate(() => /** @type {any} */ (window).Memoriza.state())).unlocked).toBe(false);
    await page.click('.mz-pack[data-pack="custom"]');
    await page.click('.mz-row >> text=Poema del colegio');
    await page.click('.mz-step[data-step="1"]');
    await expect(page.locator('.mz-text .mz-line')).toHaveCount(4);
    await expect(page.locator('.mz-text .mz-line.gap')).toHaveCount(1);
    // delete
    await page.goto('/memoriza.html');
    await page.click('#mz-parents');
    await pin(page, '2468');
    await page.click('.mz-icon-btn.danger');
    await page.click('.zsd-ok');
    await expect(page.locator('.mz-row[data-custom]')).toHaveCount(0);
    expect((await saved(page)).custom).toEqual([]);
  });

  test('reciting to a parent: the PIN gives the gold seal, which counts as learned', async ({ page }) => {
    await open(page, { lang: 'es', age: 6 });
    await page.evaluate(() => /** @type {any} */ (window).Memoriza.recite('pr-ave-es'));
    await expect(page.locator('#mz-recite-text')).toBeHidden();
    await page.click('#mz-recite-show');
    await expect(page.locator('#mz-recite-text')).toContainText('llena eres de gracia');
    await page.click('#mz-recite-ok');
    await pin(page, '2468');
    await expect(page.locator('.mz-recite-card.ver')).toContainText('2026-12-01');
    expect((await saved(page)).it['pr-ave-es']).toMatchObject({ ver: '2026-12-01', box: 1, st: 4 });
    await expect(page.locator('#mz-total')).toHaveText('★ 2');
  });

  test('a 5-year-old: two choices, one blank a line, and the short prayers marked for them', async ({ page }) => {
    await open(page, { age: 5, lang: 'es' });
    await page.click('.mz-pack[data-pack="prayers"]');
    await expect(page.locator('.mz-row[data-item="pr-angel-es"] .mz-badge')).toHaveText('Para ti');
    await expect(page.locator('.mz-row[data-item="pr-credo-es"] .mz-badge')).toHaveCount(0);
    await page.evaluate(() => /** @type {any} */ (window).Memoriza.step('pr-angel-es', 2));
    await expect(page.locator('.mz-choice')).toHaveCount(2);
    const perLine = await page.evaluate(() => {
      const r = /** @type {any} */ (window).Memoriza.run(), n = {};
      r.blanks.forEach(b => { n[b.li] = (n[b.li] || 0) + 1; });
      return Math.max(...Object.values(n));
    });
    expect(perLine).toBe(1);
    // the last step is said aloud, not typed
    await page.evaluate(() => /** @type {any} */ (window).Memoriza.step('pr-angel-es', 4));
    await expect(page.locator('#mz-show')).toBeVisible();
    await expect(page.locator('#mz-mode')).toHaveCount(0);
  });

  test('languages: an English kid sees English texts; a kid with both can narrow the list', async ({ page }) => {
    await open(page, { lang: 'en' });
    const items = await page.evaluate(() => /** @type {any} */ (window).Memoriza.items());
    expect(items.every(i => !i.lang || i.lang === 'en')).toBe(true);
    expect(items.find(i => i.id === 'tt-3').title).toBe('3 times table');
    await expect(page.locator('.mz-chips')).toHaveCount(0);

    const p2 = await page.context().newPage();
    await open(p2, { lang: 'both' });
    await p2.evaluate(() => {
      const p = JSON.parse(localStorage.getItem('zs_profiles'))[0]; p.lang = 'both';
      localStorage.setItem('zs_profiles', JSON.stringify([p])); localStorage.setItem('zs_active_user', JSON.stringify(p));
    });
    await p2.reload();
    await p2.click('.mz-chip >> text=English');
    expect((await saved(p2)).lf).toBe('en');
    await p2.click('.mz-pack[data-pack="prayers"]');
    await expect(p2.locator('.mz-row[data-item="pr-padre-en"]')).toHaveCount(1);
    await expect(p2.locator('.mz-row[data-item="pr-padre-es"]')).toHaveCount(0);
    await p2.click('.mz-row[data-item="pr-padre-en"]');
    await expect(p2.locator('.mz-link')).toContainText('Español: Padre Nuestro');
  });

  test('read-along: lines are read one after another in the text\'s language', async ({ page }) => {
    await open(page, { lang: 'es', age: 8, speech: true, install: true });
    await page.evaluate(() => /** @type {any} */ (window).Memoriza.step('pr-padre-es', 1));
    await page.click('#mz-play');
    await expect(page.locator('.mz-line.now')).toHaveText('Padre nuestro, que estás en el cielo,');
    await page.clock.runFor(8000);
    const said = await page.evaluate(() => /** @type {any} */ (window).__said);
    const lines = said.filter(s => /Padre nuestro|santificado/.test(s[0]));
    expect(lines.map(s => s[0])).toEqual(['Padre nuestro, que estás en el cielo,', 'santificado sea tu Nombre;']);
    expect(lines.every(s => s[1] === 'es-CL')).toBe(true);
    await page.click('#mz-play');                                    // stop
    await expect(page.locator('.mz-line.now')).toHaveCount(0);
  });

  test('times tables say the facts in words, and are typed as whole numbers', async ({ page }) => {
    await open(page, { lang: 'en', age: 11 });
    await page.evaluate(() => /** @type {any} */ (window).Memoriza.step('tt-9', 4));
    await page.locator('#mz-type').pressSequentially('9');
    await page.locator('#mz-type').pressSequentially('19');            // 9 × 2 = 18: wrong once
    await expect(page.locator('#mz-count')).toHaveText('1 / 10');
    await page.locator('#mz-type').pressSequentially('18');
    await page.locator('#mz-type').pressSequentially(await letters(page));
    await expect(page.locator('#mz-result')).toHaveClass(/pass/);
    await expect(page.locator('.mz-res-score')).toHaveText('9 / 10');
  });

  test('phone width: no sideways scrolling on the home screen or in a step', async ({ page }) => {
    await open(page, { w: 390, lang: 'es', age: 8 });
    const over = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(await over()).toBeLessThanOrEqual(0);
    await page.evaluate(() => /** @type {any} */ (window).Memoriza.step('po-caupolican', 2));
    expect(await over()).toBeLessThanOrEqual(0);
    await page.evaluate(() => /** @type {any} */ (window).Memoriza.step('cap-oc', 3));
    expect(await over()).toBeLessThanOrEqual(0);
  });

  test('hub: a due text lifts Memoriza in Today\'s 3; the Progress Manager reset keeps the parent\'s texts', async ({ page }) => {
    const blob = { v: 1, it: { 'pr-padre-en': { st: 4, box: 2, due: TODAY } }, custom: [{ id: 'cu-a', title: 'Speech', lang: 'en', text: 'Hello' }], lf: 'en' };
    await open(page, { path: '/index.html', saved: blob });
    await page.waitForFunction(() => typeof (/** @type {any} */ (window).HubPlan) !== 'undefined' && typeof (/** @type {any} */ (window).ProgressAdmin) !== 'undefined');
    const out = await page.evaluate((now) => {
      const H = /** @type {any} */ (window).HubPlan;
      const user = { name: 'Test', age: 9 }, eligible = ['memoriza', 'math', 'lab', 'story', 'art', 'chess'];
      const base = { scheduled: eligible, activity: { last: {}, today: {} }, stats: { appStats: {} }, reviewDue: 0, now: new Date(now) };
      return {
        due: H.memorizaDue('Test', new Date(now)), notYet: H.memorizaDue('Test', new Date(now - 86400000)),
        withDue: H.pickToday(user, eligible, Object.assign({}, base, { memorizaDue: true }))
      };
    }, NOW.getTime());
    expect(out.due).toBe(true);
    expect(out.notYet).toBe(false);
    expect(out.withDue[0]).toBe('memoriza');
    await expect(page.locator('.card-memoriza')).toHaveCount(1);
    const after = await page.evaluate(() => {
      /** @type {any} */ (window).ProgressAdmin.reset('Test', 'memoriza');
      return JSON.parse(localStorage.getItem('zs_memoriza_test'));
    });
    expect(after.it).toEqual({});
    expect(after.custom).toEqual(blob.custom);
    expect(after.lf).toBe('en');
  });
});
