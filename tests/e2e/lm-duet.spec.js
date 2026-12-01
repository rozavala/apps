// @ts-check
// Little Maestro — Duet: the student plays one hand while the app, or a
// partner on the same piano, plays the other. With a partner both hands
// show (the partner's outlined) and only the student's notes are scored.
// Plus the "Songs from home" invitation in My Book.
const { test, expect } = require('@playwright/test');
const { injectMockProfile } = require('../helpers/utils');

// An invented My Book piece: right hand C D E F | G, left hand C3 | C3
const PIECE = {
  id: 9001, title: 'Duet Test', composer: 'From my lesson book', world: 90, difficulty: 3,
  custom: true, alwaysUnlocked: true, isBonus: false, funFact: '', concept: '',
  bpm: { turtle: 56, normal: 80, rabbit: 96, rocket: 112 },
  score: { time: '4/4', key: 'C', rh: 'C4q:1 D4q:2 E4q:3 F4q:4 | G4w:5', lh: 'C3w:5 | C3w:5' },
};

// The digital piano over USB MIDI, faked: the test plays note-on messages
async function fakeMidi(page) {
  await page.addInitScript(() => {
    const input = { id: 'test-piano', name: 'Test Digital Piano', state: 'connected', type: 'input', onmidimessage: null };
    // @ts-ignore
    navigator.requestMIDIAccess = () => Promise.resolve({ inputs: new Map([['p', input]]), outputs: new Map(), onstatechange: null });
    // @ts-ignore
    window.__pianoKey = (midi) => {
      if (input.onmidimessage) input.onmidimessage({ data: new Uint8Array([0x90, midi, 90]) });
      if (input.onmidimessage) input.onmidimessage({ data: new Uint8Array([0x80, midi, 0]) });
    };
  });
}

async function open(page) {
  await page.route(/tail57521e\.ts\.net/, r => r.abort());
  await fakeMidi(page);
  await injectMockProfile(page);
  await page.goto('/little-maestro.html');
  await page.waitForFunction(() => typeof UserManager !== 'undefined' && UserManager.getCurrentUser() && MIDIManager.getStatus() === 'connected');
  await page.evaluate((piece) => {
    const key = 'littlemaestro_' + UserManager.getCurrentUser().profile.name.toLowerCase().replace(/\s+/g, '_');
    const data = JSON.parse(localStorage.getItem(key) || '{}');
    data.customSongs = [piece];
    localStorage.setItem(key, JSON.stringify(data));
    LMBuilder.syncSongs();
    // Record what the app itself plays
    // @ts-ignore
    window.__played = [];
    const orig = AudioEngine.playNote;
    // @ts-ignore
    AudioEngine.playNote = (n, ms, v) => { window.__played.push(n); try { return orig(n, ms, v); } catch (e) {} };
  }, PIECE);
}

async function ready(page, songId = 9001) {
  await page.evaluate((id) => { showScreen('lesson'); LessonEngine.startLesson(id); }, songId);
  await page.locator('.meet-card .lesson-btn--primary').click();
  await expect(page.locator('#input-mode-overlay')).toBeVisible();
}

// Pick the right hand, a partner for the left, real piano; go to Learn the Notes
async function startDuet(page, { partner = true, semis = 0 } = {}) {
  await ready(page);
  await page.locator('.input-mode-hands-btn[data-hands="rh"]').click();
  await page.locator(`.input-mode-duet-btn[data-duet="${partner ? 'partner' : 'app'}"]`).click();
  for (let i = 0; i < semis; i++) await page.locator('#key-up').click();
  await page.locator('#mode-btn-piano').click();
  await page.evaluate(() => LessonEngine._advancePhase2());
  await expect.poll(() => page.evaluate(() => LessonEngine._state().phase)).toBe(3);
}

const noteIndex = (page) => page.evaluate(() => LessonEngine._state().noteIndex);
// Past step i (the last note moves straight on to Play Along, which starts again at 0)
const movedOn = (page, i) => page.evaluate((b) => { const s = LessonEngine._state(); return s.noteIndex > b || s.phase === 4; }, i);

test.describe('Little Maestro — Duet', () => {
  test('"The other hand" shows for one hand of a two-hand song, not for Both or a one-hand song', async ({ page }) => {
    await open(page);
    await ready(page);
    await page.locator('.input-mode-hands-btn[data-hands="rh"]').click();
    await expect(page.locator('#duet-row')).toBeVisible();
    await expect(page.locator('.input-mode-duet-btn[data-duet="app"]')).toHaveAttribute('aria-pressed', 'true');
    await page.locator('.input-mode-hands-btn[data-hands="both"]').click();
    await expect(page.locator('#duet-row')).toBeHidden();
    // Twinkle (Primer) is right hand only: no duet choice
    await page.evaluate(() => { document.getElementById('input-mode-overlay')?.remove(); });
    await ready(page, 100);
    await expect(page.locator('#duet-row')).toHaveCount(0);
  });

  test('learning with a partner: their key is shown (outlined) and pressing it is not a mistake', async ({ page }) => {
    await open(page);
    await startDuet(page);
    // Step 1: the student's C4 glows; the partner's C3 is outlined
    await expect(page.locator('.pk-white[data-note="C4"].pk-next').first()).toBeVisible();
    await expect(page.locator('.pk-white[data-note="C3"].pk-next--partner').first()).toBeVisible();
    await expect(page.locator('#note-instruction-banner')).toContainText('Partner: C');
    // The partner plays C3: nothing goes wrong, the student is still on step 1
    await page.evaluate(() => window.__pianoKey(48));
    expect(await noteIndex(page)).toBe(0);
    await expect(page.locator('.pk-white[data-note="C3"].pk-wrong')).toHaveCount(0);
    await page.evaluate(() => window.__pianoKey(60));
    await expect.poll(() => noteIndex(page)).toBe(1);
  });

  test('play along with a partner: only the student is scored, and the app leaves the other hand to the partner', async ({ page }) => {
    await open(page);
    await startDuet(page);
    for (const m of [60, 62, 64, 65, 67]) {
      const i = await noteIndex(page);
      await page.evaluate((k) => window.__pianoKey(k), m);
      await expect.poll(() => movedOn(page, i)).toBe(true);
    }
    await expect.poll(() => page.evaluate(() => LessonEngine._state().phase)).toBe(4);
    const res = await page.evaluate(async () => {
      LessonEngine._replayPlayAlong();
      // @ts-ignore
      window.__played = [];
      await new Promise(r => setTimeout(r, 1600));     // song time 0: C4 (student) and C3 (partner)
      window.__pianoKey(48);                           // partner's C3
      const afterPartner = FallingNotes.getResults();
      window.__pianoKey(60);                           // student's C4
      const afterStudent = FallingNotes.getResults();
      await new Promise(r => setTimeout(r, 400));
      // @ts-ignore
      return { afterPartner, afterStudent, played: window.__played.slice() };
    });
    expect(res.afterPartner.hits).toBe(0);
    expect(res.afterPartner.misses).toBe(0);
    expect(res.afterStudent.hits).toBe(1);
    expect(res.afterStudent.bestStreak).toBe(1);
    // Guide on: the app plays the student's C4 with them, never the partner's C3
    expect(res.played).toContain('C4');
    expect(res.played).not.toContain('C3');
  });

  test('"App plays it": the app plays the left hand as before', async ({ page }) => {
    await open(page);
    await startDuet(page, { partner: false });
    await expect(page.locator('.pk-next--partner')).toHaveCount(0);
    for (const m of [60, 62, 64, 65, 67]) {
      const i = await noteIndex(page);
      await page.evaluate((k) => window.__pianoKey(k), m);
      await expect.poll(() => movedOn(page, i)).toBe(true);
    }
    await expect.poll(() => page.evaluate(() => LessonEngine._state().phase)).toBe(4);
    const played = await page.evaluate(async () => {
      LessonEngine._replayPlayAlong();
      // @ts-ignore
      window.__played = [];
      await new Promise(r => setTimeout(r, 2000));
      // @ts-ignore
      return window.__played.slice();
    });
    expect(played).toContain('C3');
  });

  test('works with a key change: in D major the partner\'s key is D3', async ({ page }) => {
    await open(page);
    await startDuet(page, { semis: 2 });
    await expect(page.locator('.pk-white[data-note="D4"].pk-next').first()).toBeVisible();
    await expect(page.locator('.pk-white[data-note="D3"].pk-next--partner').first()).toBeVisible();
    await page.evaluate(() => window.__pianoKey(50));   // partner's D3: fine
    expect(await noteIndex(page)).toBe(0);
    await page.evaluate(() => window.__pianoKey(62));   // student's D4
    await expect.poll(() => noteIndex(page)).toBe(1);
  });
});

test.describe('Little Maestro — Songs from home', () => {
  test('My Book invites the family to add a song they know, and opens the editor for it', async ({ page }) => {
    await open(page);
    await page.evaluate(() => { QuestMap.showTab('mybook'); showScreen('questmap'); });
    const card = page.locator('.qm-family-card');
    await expect(card).toContainText('Songs from home');
    await expect(card).toContainText('Duet');
    await card.getByRole('button', { name: /Add a family song/ }).click();
    await expect(page.locator('#lmb-head')).toHaveText('A song from home');
    await expect(page.locator('#lmb-body')).toContainText('Where it\'s from');
    // The book-piece path is unchanged
    await page.evaluate(() => LMBuilder.close());
    await page.evaluate(() => LMBuilder.open());
    await expect(page.locator('#lmb-head')).toHaveText('A piece from my book');
  });
});
