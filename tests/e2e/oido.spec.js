// @ts-check
// Oído y Ritmo, in the browser: the home screen by age, a round of a
// picture game, rhythm echo (scored taps, a second try, the notes shown
// after each try, and real taps with the space bar and a MIDI key in
// time with the count-in), melody echo on the screen keyboard and on a
// (fake) USB piano, the daily session and its streak, saved progress,
// phone layout and read-aloud for the youngest. Service workers are
// blocked and the sync server is never reached.
const { test, expect } = require('@playwright/test');

/**
 * @param {import('@playwright/test').Page} page
 * @param {{ age?: number, lang?: string, seed?: number, saved?: any, game?: string, speech?: boolean, w?: number, midi?: boolean }} o
 */
async function open(page, o = {}) {
  const { age = 10, lang = 'en', seed = 5, saved, game, speech = false, w, midi = false } = o;
  await page.route(/tail57521e\.ts\.net/, r => r.abort());
  if (w) await page.setViewportSize({ width: w, height: 860 });
  await page.addInitScript(([age, lang, saved, speech, midi]) => {
    if (!localStorage.getItem('zs_profiles')) {
      const p = { name: 'Test', color: 'blue', age, avatar: '🦊', lang };
      localStorage.setItem('zs_profiles', JSON.stringify([p]));
      localStorage.setItem('zs_active_user', JSON.stringify(p));
      if (saved) localStorage.setItem('zs_oido_test', JSON.stringify(saved));
    }
    // @ts-ignore
    window.__said = [];
    if (speech) {
      const synth = { speaking: false, getVoices: () => [], speak(u) { // @ts-ignore
        window.__said.push(u.text); setTimeout(() => u.onend && u.onend(), 10); }, cancel() {}, addEventListener() {} };
      Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
      // @ts-ignore
      window.SpeechSynthesisUtterance = function (t) { this.text = t; };
    }
    if (midi) {
      // A digital piano on USB that the browser already allowed.
      const input = { id: '1', name: 'Digital Piano', type: 'input', state: 'connected', onmidimessage: null };
      // @ts-ignore
      window.__midiIn = input;
      const access = { inputs: new Map([['1', input]]), outputs: new Map(), onstatechange: null };
      Object.defineProperty(navigator, 'requestMIDIAccess', { value: () => Promise.resolve(access), configurable: true });
      Object.defineProperty(navigator, 'permissions', { value: { query: () => Promise.resolve({ state: 'granted' }) }, configurable: true });
    }
  }, [age, lang, saved || null, speech, midi]);
  await page.goto('/oido-ritmo.html?seed=' + seed + (game ? '&game=' + game : ''));
  await page.waitForSelector('#or-main .or-head');
}
const state = page => page.evaluate(() => /** @type {any} */ (window).Oido.state());
const item = page => page.evaluate(() => /** @type {any} */ (window).Oido.item());
const saved = page => page.evaluate(() => JSON.parse(localStorage.getItem('zs_oido_test') || 'null'));
/** @param {import('@playwright/test').Page} page @param {number} note */
const midiKey = (page, note) => page.evaluate((n) => /** @type {any} */ (window).__midiIn.onmidimessage({ data: [0x90, n, 90], timeStamp: performance.now() }), note);

// Answer the question on screen (right, or deliberately wrong).
async function answerRight(page, wrong = false) {
  const it = await item(page);
  if (it.choices) {
    const c = wrong ? it.choices.find(x => x !== it.answer) : it.answer;
    await page.click(`.or-opt[data-choice="${c}"]`);
  } else if (it.game === 'rhythm' || it.game === 'strum') {
    await page.evaluate((w) => { const t = /** @type {any} */ (window).Oido._t(); t.finish(w ? [0] : t.pattern.onsets.map(x => x + 0.05)); }, wrong);
  } else if (it.game === 'echo') {
    for (const m of it.notes) await page.locator(`.or-key[data-m="${wrong ? m + 1 : m}"]`).dispatchEvent('pointerdown');
  }
  await expect(page.locator('#or-next')).toBeVisible({ timeout: 4000 }).catch(() => {});
}

test.describe('Oído y Ritmo', () => {

  test('home: the daily session and the games for a 10-year-old, with no script errors', async ({ page }) => {
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await open(page);
    await expect(page.locator('.or-daily')).toContainText('Today’s practice');
    await expect(page.locator('#or-streak')).toContainText('Start a streak');
    await expect(page.locator('.or-game')).toHaveCount(8);       // 6 ear and rhythm games + the 2 guitar games
    await expect(page.locator('.or-game[data-game="interval"]')).toBeVisible();
    await expect(page.locator('.or-game[data-game="highlow"]')).toHaveCount(0);
    expect((await state(page)).tier).toBe('advanced');
    expect(errors).toEqual([]);
  });

  test('a 5-year-old gets the picture games, not intervals or chords; a 12-year-old the other way round', async ({ page }) => {
    await open(page, { age: 5, lang: 'es' });
    await expect(page.locator('.or-game')).toHaveCount(5);
    await expect(page.locator('.or-game[data-game="highlow"]')).toContainText('¿Agudo o grave?');
    await expect(page.locator('.or-game[data-game="interval"]')).toHaveCount(0);
    await page.evaluate(() => {
      const p = { name: 'Test', color: 'blue', age: 12, avatar: '🦊', lang: 'en' };
      localStorage.setItem('zs_profiles', JSON.stringify([p]));
      localStorage.setItem('zs_active_user', JSON.stringify(p));
    });
    await page.reload();
    await page.waitForSelector('.or-game');
    await expect(page.locator('.or-game[data-game="highlow"]')).toHaveCount(0);
    await expect(page.locator('.or-game[data-game="chord"]')).toBeVisible();
  });

  test('a round of five: all right is three stars, saved as the best for that game', async ({ page }) => {
    await open(page, { age: 7 });
    await page.click('.or-game[data-game="highlow"]');
    for (let i = 0; i < 5; i++) {
      await expect(page.locator('.or-dot').nth(i)).toHaveClass(/now/);
      await answerRight(page);
      await expect(page.locator('.or-opt.right')).toHaveCount(1);
      await expect(page.locator('#or-msg')).toHaveClass(/good/);
      await expect(page.locator('#or-explain .or-why')).toBeVisible();
      await page.click('#or-next');
    }
    await expect(page.locator('#or-done')).toBeVisible();
    await expect(page.locator('#or-score')).toHaveText('5 of 5 right');
    const d = await saved(page);
    expect(d.g.highlow).toBe(3);
    expect(d.n.highlow).toBe(1);
    await expect(page.locator('#or-total')).toHaveText('★ 3');
  });

  test('a wrong answer shows the right one and why; the best stars are never lowered', async ({ page }) => {
    await open(page, { age: 10, saved: { v: 1, g: { interval: 3 }, n: { interval: 2 }, daily: {}, keep: 'me' } });
    await page.click('.or-game[data-game="interval"]');
    await answerRight(page, true);
    await expect(page.locator('.or-opt.wrong')).toHaveCount(1);
    await expect(page.locator('.or-opt.right')).toHaveCount(1);
    await expect(page.locator('#or-msg')).toContainText('It was:');
    await expect(page.locator('#or-explain .or-why')).toContainText(/notes\. It sounds like/);
    await expect(page.locator('#or-explain .or-staff svg')).toBeVisible();
    await expect(page.locator('.or-dot').first()).toHaveClass(/miss/);
    await page.click('#or-next');
    for (let i = 1; i < 5; i++) { await answerRight(page); await page.click('#or-next'); }
    await expect(page.locator('#or-done .or-star svg')).toHaveCount(3);
    const d = await saved(page);
    expect(d.g.interval).toBe(3);           // 4 of 5 is 2 stars, but the best stays
    expect(d.n.interval).toBe(3);
    expect(d.keep).toBe('me');               // fields the app does not know are kept
  });

  test('rhythm echo: taps on time pass; a miss shows the notes and gives a second try worth half', async ({ page }) => {
    await open(page, { age: 8 });
    await page.click('.or-game[data-game="rhythm"]');
    await expect(page.locator('#or-notation svg rect').first()).toBeVisible();      // boxes before a try, no notes
    await expect(page.locator('#or-notation svg ellipse')).toHaveCount(0);
    const onsets = (await item(page)).pattern.onsets;
    // first try: only the first note
    await page.evaluate(() => /** @type {any} */ (window).Oido._t().finish([0.05]));
    await expect(page.locator('#or-msg')).toContainText('Some notes were missing');
    await expect(page.locator('#or-notation svg ellipse')).toHaveCount(onsets.length);   // the notes, after the try
    await expect(page.locator('#or-notation svg ellipse[fill="#c62828"]')).toHaveCount(onsets.length - 1);
    await expect(page.locator('#or-peek')).toBeDisabled();
    // second try: right
    await page.evaluate((o) => /** @type {any} */ (window).Oido._t().finish(o.map(x => x + 0.4)), onsets);
    await expect(page.locator('#or-msg')).toHaveClass(/good/);
    await expect(page.locator('.or-dot').first()).toHaveClass(/half/);
    await page.click('#or-next');
    // a right first try is a full point
    const o2 = (await item(page)).pattern.onsets;
    await page.evaluate((o) => /** @type {any} */ (window).Oido._t().finish(o), o2);
    await expect(page.locator('#or-msg')).toContainText('Perfect');
    await expect(page.locator('.or-dot').nth(1)).toHaveClass(/ok/);
    expect((await state(page)).run.points).toBe(1.5);
  });

  test('rhythm echo for real: the count-in, then taps from the space bar and a piano key are timed', async ({ page }) => {
    test.setTimeout(45000);
    await open(page, { age: 5, midi: true });
    await expect(page.locator('#or-midi')).toHaveClass(/on/);
    await page.click('.or-game[data-game="rhythm"]');
    const onsets = (await item(page)).pattern.onsets;
    await expect(page.locator('#or-go')).toBeEnabled({ timeout: 15000 });     // after the rhythm has been played
    await page.click('#or-go');
    await expect(page.locator('#or-count')).toHaveText('1', { timeout: 5000 });
    await expect(page.locator('.or-beat.on.count')).toHaveCount(1);
    await expect(page.locator('#or-count')).toHaveText('Now!', { timeout: 6000 });
    await page.keyboard.press('Space');
    await midiKey(page, 60);
    const st = await page.evaluate(() => /** @type {any} */ (window).Oido._t().state());
    expect(st.phase).toBe('record');
    expect(st.taps.length).toBe(2);
    expect(st.taps[0]).toBeGreaterThan(-1.2);
    expect(st.taps[0]).toBeLessThan(1.5);
    await expect(page.locator('#or-msg')).not.toBeEmpty({ timeout: 10000 });
    const done = await page.evaluate(() => /** @type {any} */ (window).Oido._t().state());
    expect(done.phase).toBe('result');
    expect(done.tries).toBe(1);
    await expect(page.locator('#or-notation svg ellipse')).toHaveCount(onsets.length);
  });

  test('melody echo: the notes played on the screen keyboard, and a wrong note pointed out', async ({ page }) => {
    await open(page, { age: 10 });
    await page.click('.or-game[data-game="echo"]');
    const it = await item(page);
    expect(it.notes.length).toBe(4);
    await expect(page.locator('#or-start')).toContainText('It starts on');
    await expect(page.locator('.or-slot')).toHaveCount(4);
    // wrong last note
    for (let i = 0; i < 4; i++) await page.locator(`.or-key[data-m="${i === 3 ? (it.notes[3] === 72 ? 71 : it.notes[3] + 1) : it.notes[i]}"]`).dispatchEvent('pointerdown');
    await expect(page.locator('.or-slot.bad')).toHaveCount(1);
    await expect(page.locator('#or-msg')).toContainText('You got 3 of 4');
    // second try, after the tune plays again
    await expect(page.locator('.or-slot.next')).toHaveCount(1, { timeout: 5000 });
    for (const m of it.notes) await page.locator(`.or-key[data-m="${m}"]`).dispatchEvent('pointerdown');
    await expect(page.locator('.or-slot.ok')).toHaveCount(4);
    await expect(page.locator('#or-explain .or-staff svg')).toBeVisible();
    await expect(page.locator('.or-dot').first()).toHaveClass(/half/);
  });

  test('melody echo on a USB piano: played an octave higher still counts', async ({ page }) => {
    await open(page, { age: 7, midi: true });
    await page.click('.or-game[data-game="echo"]');
    await expect(page.locator('.or-card #or-midi')).toContainText('Digital Piano');
    const it = await item(page);
    for (const m of it.notes) await midiKey(page, m + 12);
    await expect(page.locator('.or-slot.ok')).toHaveCount(3);
    await expect(page.locator('#or-msg')).toHaveClass(/good/);
    await expect(page.locator('.or-dot').first()).toHaveClass(/ok/);
  });

  test('the daily session: five mixed rounds, one star for the day and a streak', async ({ page }) => {
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await open(page, { age: 8 });
    await page.click('#or-daily-go');
    const games = (await state(page)).run.games;
    expect(games[0]).toBe('rhythm');
    expect(games[2]).toBe('echo');
    expect(games[4]).toBe('rhythm');
    for (let i = 0; i < 5; i++) {
      await expect(page.locator('.or-round-name')).toBeVisible();
      await answerRight(page);
      await page.click('#or-next');
    }
    await expect(page.locator('#or-done')).toContainText('Streak: 1');
    const d = await saved(page);
    expect(d.daily.n).toBe(1);
    expect(d.daily.streak).toBe(1);
    await expect(page.locator('#or-total')).toHaveText('★ 1');
    await page.click('#or-home');
    await expect(page.locator('.or-daily')).toHaveClass(/done/);
    await expect(page.locator('#or-streak')).toContainText('Streak: 1 day');
    // again the same day: no second star
    await page.click('#or-daily-go');
    for (let i = 0; i < 5; i++) { await answerRight(page); await page.click('#or-next'); }
    await expect(page.locator('#or-done')).toContainText('already practised today');
    expect((await saved(page)).daily.n).toBe(1);
    expect(errors).toEqual([]);                 // every sound and screen of the session played without a script error
  });

  test('phone: nothing sticks out sideways on the home, rhythm and keyboard screens', async ({ page }) => {
    await open(page, { age: 12, w: 390 });
    const wide = () => page.evaluate(() => document.documentElement.scrollWidth);
    expect(await wide()).toBeLessThanOrEqual(390);
    await page.click('.or-game[data-game="rhythm"]');
    await page.evaluate(() => { const t = /** @type {any} */ (window).Oido._t(); t.finish(t.pattern.onsets.slice(1)); });
    await expect(page.locator('#or-notation svg ellipse').first()).toBeVisible();
    expect(await wide()).toBeLessThanOrEqual(390);
    const box = await page.locator('#or-pad').boundingBox();
    expect(box && box.width).toBeGreaterThanOrEqual(150);
    await page.click('.or-back');
    await page.click('.or-game[data-game="echo"]');
    const kb = await page.locator('#or-kb').boundingBox();
    expect(kb && kb.width).toBeLessThanOrEqual(360);
    const key = await page.locator('.or-key.white').first().boundingBox();
    expect(key && key.width).toBeGreaterThanOrEqual(40);
    expect(await wide()).toBeLessThanOrEqual(390);
  });

  test('read-aloud: a 5-year-old hears the question before the sound, in Spanish', async ({ page }) => {
    await open(page, { age: 5, lang: 'es', speech: true });
    await page.click('.or-game[data-game="highlow"]');
    await expect.poll(() => page.evaluate(() => /** @type {any} */ (window).__said.join(' | '))).toContain('¿Es un sonido agudo o grave?');
    await expect(page.locator('#or-q .zs-say')).toBeVisible();
    // little-kid mode: the first tap on a picture says it, the second answers
    const it = await item(page);
    await page.click(`.or-opt[data-choice="${it.answer}"]`);
    await expect(page.locator('.or-opt.right')).toHaveCount(0);
    await page.click(`.or-opt[data-choice="${it.answer}"]`);
    await expect(page.locator('.or-opt.right')).toHaveCount(1);
  });

  // ── Guitar Jam folded in (Dec 2026) ──
  test('strumming: the arrows of a strum pattern, a guitar to strum, and a round saved like any game', async ({ page }) => {
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await open(page, { age: 10 });
    await expect(page.locator('.or-game[data-game="strum"]')).toContainText('Strumming');
    await page.click('.or-game[data-game="strum"]');
    const it = await item(page);
    expect(it.game).toBe('strum');
    await expect(page.locator('#or-strum-info')).toContainText('Chord:');
    // one arrow per strum, pointing the right way, always on screen
    await expect(page.locator('#or-notation .or-sstep[data-dir]')).toHaveCount(it.pattern.onsets.length);
    await expect(page.locator('#or-notation .or-sstep[data-dir="U"]')).toHaveCount(it.pattern.dirs.filter(d => d === 'U').length);
    await expect(page.locator('#or-pad.or-pad-guitar svg .or-gstr')).toHaveCount(6);
    await expect(page.locator('#or-peek')).toHaveCount(0);
    await expect(page.locator('#or-beats .or-beat')).toHaveCount(it.pattern.bpb);
    // a miss marks the missing strums, then a right try
    await page.evaluate(() => /** @type {any} */ (window).Oido._t().finish([0.02]));
    await expect(page.locator('#or-msg')).toContainText('Some strums were missing');
    await expect(page.locator('#or-notation .or-sstep.miss')).toHaveCount(it.pattern.onsets.length - 1);
    await answerRight(page);
    await expect(page.locator('#or-msg')).toHaveClass(/good/);
    await page.click('#or-next');
    for (let i = 1; i < 5; i++) { await answerRight(page); await page.click('#or-next'); }
    await expect(page.locator('#or-done')).toBeVisible();
    const d = await saved(page);
    expect(d.g.strum).toBe(3);                 // 4.5 of 5
    await expect(page.locator('#or-total')).toHaveText('★ 3');
    expect(errors).toEqual([]);
  });

  test('strumming for real: taps on the guitar during the count-in are recorded, each with its strum direction', async ({ page }) => {
    test.setTimeout(45000);
    await open(page, { age: 11, game: 'strum', seed: 11 });
    await expect(page.locator('#or-go')).toBeEnabled({ timeout: 20000 });     // after the pattern has been played
    await page.click('#or-go');
    await expect(page.locator('#or-count')).toHaveText('Now!', { timeout: 8000 });
    await page.locator('#or-pad').dispatchEvent('pointerdown');
    await page.keyboard.press('Space');
    const st = await page.evaluate(() => /** @type {any} */ (window).Oido._t().state());
    expect(st.phase).toBe('record');
    expect(st.taps.length).toBe(2);
    await expect(page.locator('#or-pad')).toHaveAttribute('data-dir', /^[DU]$/);
    await expect(page.locator('#or-msg')).not.toBeEmpty({ timeout: 15000 });
  });

  test('chord changes: a 7-year-old hears same or changed; a 10-year-old picks the chord from chord boxes and sees its notes on the piano', async ({ page }) => {
    await open(page, { age: 7, game: 'gchange' });
    let it = await item(page);
    expect(it.choices).toEqual(['same', 'diff']);
    await expect(page.locator('#or-q')).toContainText('two guitar chords');
    await answerRight(page);
    await expect(page.locator('#or-explain .or-gchord-box svg').first()).toBeVisible();
    await expect(page.locator('#or-explain .or-gchord-keys svg circle').first()).toBeVisible();

    await page.evaluate(() => {
      const p = { name: 'Test', color: 'blue', age: 10, avatar: '🦊', lang: 'es' };
      localStorage.setItem('zs_profiles', JSON.stringify([p]));
      localStorage.setItem('zs_active_user', JSON.stringify(p));
    });
    await page.reload();
    await page.waitForSelector('.or-opt');
    it = await item(page);
    expect(it.choices.length).toBeGreaterThanOrEqual(3);
    await expect(page.locator('#or-q')).toContainText('Empieza en');
    await expect(page.locator('.or-opt .or-opt-pic svg.gj-chordbox')).toHaveCount(it.choices.length);
    await answerRight(page, true);
    await expect(page.locator('#or-msg')).toContainText('Era:');
    await expect(page.locator('#or-explain .or-why')).toContainText('En el piano son las mismas notas');
    await expect(page.locator('#or-explain .or-gchord')).toHaveCount(2);
    // the chord's notes are marked on the keyboard: 3 or 4 of them
    const marks = await page.locator('#or-explain .or-gchord-keys svg').first().locator('circle').count();
    expect(marks).toBeGreaterThanOrEqual(3);
  });

  test('Guitar Jam is one tap away from the home screen and leads back here; a 5-year-old does not see it', async ({ page }) => {
    await open(page, { age: 9 });
    await expect(page.locator('#or-guitar-link')).toContainText('Guitar');
    await page.click('#or-guitar-link');
    await expect(page).toHaveURL(/guitar-jam\.html$/);
    await expect(page.locator('#gj-oido-link')).toBeVisible();
    await page.click('#gj-oido-link');
    await expect(page).toHaveURL(/oido-ritmo\.html$/);
    await page.waitForSelector('.or-game');
    await page.evaluate(() => {
      const p = { name: 'Test', color: 'blue', age: 5, avatar: '🦊', lang: 'en' };
      localStorage.setItem('zs_profiles', JSON.stringify([p]));
      localStorage.setItem('zs_active_user', JSON.stringify(p));
    });
    await page.reload();
    await page.waitForSelector('.or-game');
    await expect(page.locator('#or-guitar-link')).toHaveCount(0);
    await expect(page.locator('.or-game[data-game="strum"]')).toHaveCount(0);
  });

  test('phone: the strum pattern and the chord boxes fit at 390px', async ({ page }) => {
    await open(page, { age: 12, w: 390, game: 'strum' });
    const wide = () => page.evaluate(() => document.documentElement.scrollWidth);
    expect(await wide()).toBeLessThanOrEqual(390);
    const box = await page.locator('#or-pad').boundingBox();
    expect(box && box.width).toBeGreaterThanOrEqual(150);
    await page.click('.or-back');
    await page.click('.or-game[data-game="gchange"]');
    await answerRight(page, true);
    expect(await wide()).toBeLessThanOrEqual(390);
  });
});
