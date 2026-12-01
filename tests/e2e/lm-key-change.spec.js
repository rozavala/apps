// @ts-check
// Little Maestro — Change the key: the "Ready to play?" card moves a song
// higher / lower or to minor, and the lesson (sheet, keyboard, falling
// notes, MIDI and tap scoring) follows the moved notes. The saved song
// never changes.
const { test, expect } = require('@playwright/test');
const { injectMockProfile } = require('../helpers/utils');

// An invented My Book piece (C major, both hands)
const PIECE = {
  id: 9001, title: 'Test Piece', composer: 'From my lesson book', world: 90, difficulty: 3,
  custom: true, alwaysUnlocked: true, isBonus: false, funFact: '', concept: '',
  bpm: { turtle: 56, normal: 80, rabbit: 96, rocket: 112 },
  score: { time: '4/4', key: 'C', rh: 'C4q:1 D4q:2 E4q:3 F4q:4 | G4w:5', lh: 'C3w:5 | C3w:5' },
};

// A digital piano over USB MIDI, as in real lessons: a fake MIDI input the
// test plays through (note-on messages, exactly what the piano sends).
async function fakeMidi(page) {
  await page.addInitScript(() => {
    const input = { id: 'test-piano', name: 'Test Digital Piano', state: 'connected', type: 'input', onmidimessage: null };
    const inputs = new Map([['test-piano', input]]);
    // @ts-ignore
    navigator.requestMIDIAccess = () => Promise.resolve({ inputs, outputs: new Map(), onstatechange: null });
    // @ts-ignore
    window.__pianoKey = (midi) => {
      if (input.onmidimessage) input.onmidimessage({ data: new Uint8Array([0x90, midi, 90]) });
      if (input.onmidimessage) input.onmidimessage({ data: new Uint8Array([0x80, midi, 0]) });
    };
  });
}

async function open(page, { midi = false, age = null } = {}) {
  await page.route(/tail57521e\.ts\.net/, r => r.abort());
  if (midi) await fakeMidi(page);
  await injectMockProfile(page);
  if (age) {
    await page.addInitScript((a) => {
      const u = JSON.parse(localStorage.getItem('zs_active_user'));
      u.age = a;
      localStorage.setItem('zs_active_user', JSON.stringify(u));
      localStorage.setItem('zs_profiles', JSON.stringify([u]));
    }, age);
  }
  await page.goto('/little-maestro.html');
  await page.waitForFunction(() => typeof UserManager !== 'undefined' && UserManager.getCurrentUser() && typeof LMKey !== 'undefined');
  if (midi) await page.waitForFunction(() => MIDIManager.getStatus() === 'connected');
}

// Start a lesson and get to the "Ready to play?" card
async function ready(page, songId) {
  await page.evaluate((id) => { showScreen('lesson'); LessonEngine.startLesson(id); }, songId);
  await page.locator('.meet-card .lesson-btn--primary').click();
  await expect(page.locator('#input-mode-overlay')).toBeVisible();
}

const state = (page) => page.evaluate(() => {
  const s = LessonEngine._state();
  return { phase: s.phase, title: s.song.title, label: s.song.keyInfo ? s.song.keyInfo.label : null, keys: (s.steps[s.noteIndex] || {}).keys };
});

test.describe('Little Maestro — Change the key', () => {
  test('Higher twice puts Twinkle in D major; the saved song is untouched', async ({ page }) => {
    await open(page);
    await ready(page, 100);
    await expect(page.locator('#key-name')).toHaveText('C major');
    await expect(page.locator('#key-reset')).toBeHidden();
    await page.locator('#key-up').click();
    await page.locator('#key-up').click();
    await expect(page.locator('#key-name')).toHaveText('D major');
    await expect(page.locator('#key-sub')).toContainText('2 steps higher');
    await expect(page.locator('#key-reset')).toBeVisible();
    // The sheet shows the new key
    await expect(page.locator('#sheet-song-title')).toContainText('D major');
    const notes = await page.evaluate(() => LMScore.compile(LessonEngine._state().song).notes.slice(0, 4).map(n => n.note));
    expect(notes).toEqual(['D4', 'D4', 'A4', 'A4']);
    const saved = await page.evaluate(() => SONGS.find(s => s.id === 100).notes.slice(0, 4).map(n => n.note));
    expect(saved).toEqual(['C4', 'C4', 'G4', 'G4']);
    // One tap back to the original
    await page.locator('#key-reset').click();
    await expect(page.locator('#key-name')).toHaveText('C major');
    expect(await page.evaluate(() => LessonEngine._state().song === SONGS.find(s => s.id === 100))).toBe(true);
  });

  test('spells for the key: F major has B♭, and Spooky (minor) lowers 3, 6 and 7', async ({ page }) => {
    await open(page);
    await ready(page, 100);
    for (let i = 0; i < 5; i++) await page.locator('#key-up').click();
    await expect(page.locator('#key-name')).toHaveText('F major');
    let spelled = await page.evaluate(() => LMScore.compile(LessonEngine._state().song).notes.map(n => n.spelled));
    expect(spelled).toContain('Bb4');
    expect(spelled.some(p => /#/.test(p))).toBe(false);
    await page.locator('#key-reset').click();
    await page.locator('#key-mode-minor').click();
    await expect(page.locator('#key-name')).toHaveText('C minor');
    await expect(page.locator('#key-mode-minor')).toHaveAttribute('aria-pressed', 'true');
    spelled = await page.evaluate(() => LMScore.compile(LessonEngine._state().song).notes.map(n => n.spelled));
    // Twinkle in C: A → A♭, E → E♭; C, G, F, D stay
    expect(spelled.slice(0, 14)).toEqual(['C4', 'C4', 'G4', 'G4', 'Ab4', 'Ab4', 'G4', 'F4', 'F4', 'Eb4', 'Eb4', 'D4', 'D4', 'C4']);
  });

  test('a young player sees Higher / Lower and Happy / Spooky', async ({ page }) => {
    await open(page, { age: 7 });
    await ready(page, 100);
    await expect(page.locator('#key-picker')).toContainText('Happy');
    await expect(page.locator('#key-picker')).toContainText('Spooky');
    await expect(page.locator('#key-up')).toContainText('Higher');
  });

  test('an older player sees Major / Minor and half steps', async ({ page }) => {
    await open(page, { age: 11 });
    await ready(page, 100);
    await expect(page.locator('#key-mode-minor')).toContainText('Minor');
    await page.locator('#key-down').click();
    await expect(page.locator('#key-name')).toHaveText('B major');
    await expect(page.locator('#key-sub')).toContainText('half step from C major');
  });

  test('MIDI: learning the notes accepts the moved notes and rejects the old ones', async ({ page }) => {
    await open(page, { midi: true });
    await ready(page, 100);
    await page.locator('#key-up').click();
    await page.locator('#key-up').click();
    await page.locator('#mode-btn-piano').click();
    // Listen, then "I'm ready" (enabled after the first listen or 3 s)
    await page.evaluate(() => LessonEngine._advancePhase2());
    await expect.poll(async () => (await state(page)).phase).toBe(3);
    expect((await state(page)).keys).toEqual(['D4']);
    await expect(page.locator('#note-instruction-banner')).toContainText('D');
    // The old note (C4) is wrong now
    await page.evaluate(() => window.__pianoKey(60));
    expect(await page.evaluate(() => LessonEngine._state().noteIndex)).toBe(0);
    // D4, D4, then A4 (Twinkle in D)
    await page.evaluate(() => window.__pianoKey(62));
    await expect.poll(() => page.evaluate(() => LessonEngine._state().noteIndex)).toBe(1);
    await expect.poll(async () => (await state(page)).keys).toEqual(['D4']);
    await page.evaluate(() => window.__pianoKey(62));
    await expect.poll(async () => (await state(page)).keys).toEqual(['A4']);
    await page.evaluate(() => window.__pianoKey(69));
    await expect.poll(() => page.evaluate(() => LessonEngine._state().noteIndex)).toBe(3);
  });

  test('MIDI: a My Book piece in another key — learn, then play along scoring the moved notes', async ({ page }) => {
    await open(page, { midi: true });
    await page.evaluate((piece) => {
      const key = 'littlemaestro_' + UserManager.getCurrentUser().profile.name.toLowerCase().replace(/\s+/g, '_');
      const data = JSON.parse(localStorage.getItem(key) || '{}');
      data.customSongs = [piece];
      localStorage.setItem(key, JSON.stringify(data));
      LMBuilder.syncSongs();
    }, PIECE);
    await ready(page, 9001);
    await page.locator('#key-up').click();
    await page.locator('#key-up').click();
    await expect(page.locator('#key-name')).toHaveText('D major');
    await page.locator('#mode-btn-piano').click();
    await page.evaluate(() => LessonEngine._advancePhase2());
    await expect.poll(async () => (await state(page)).phase).toBe(3);
    // Learn: D E F♯ G A (C D E F G, two half steps up)
    for (const midi of [62, 64, 66, 67, 69]) {
      const before = await page.evaluate(() => LessonEngine._state().noteIndex);
      await page.evaluate((m) => window.__pianoKey(m), midi);
      // the last note moves straight on to Play Along (which starts again at 0)
      await expect.poll(() => page.evaluate((b) => { const s = LessonEngine._state(); return s.noteIndex > b || s.phase === 4; }, before)).toBe(true);
    }
    await expect.poll(async () => (await state(page)).phase).toBe(4);
    // Play along: restart the pass, and play D4 as it reaches the line
    const res = await page.evaluate(async () => {
      LessonEngine._replayPlayAlong();
      await new Promise(r => setTimeout(r, 1600));     // FALL_DURATION: song time 0
      window.__pianoKey(60);                           // C4, the old note: not a hit
      const afterOld = FallingNotes.getResults().hits;
      window.__pianoKey(62);                           // D4: hit
      return { afterOld, hits: FallingNotes.getResults().hits };
    });
    expect(res.afterOld).toBe(0);
    expect(res.hits).toBe(1);
    // The piece as saved is still in C
    const saved = await page.evaluate(() => SONGS.find(s => s.id === 9001).score.rh);
    expect(saved).toBe(PIECE.score.rh);
  });

  test('tap mode: the on-screen key for the moved note scores', async ({ page }) => {
    await open(page);
    await ready(page, 100);
    await page.locator('#key-mode-minor').click();
    for (let i = 0; i < 3; i++) await page.locator('#key-up').click();
    await expect(page.locator('#key-name')).toHaveText('E♭ minor');
    await page.locator('#mode-btn-screen').click();
    await page.evaluate(() => LessonEngine._advancePhase2());
    await expect.poll(async () => (await state(page)).keys).toEqual(['D#4']);
    // The glowing key is the black key E♭4 (D♯4 on the keyboard)
    await expect(page.locator('.pk-black[data-note="D#4"].pk-next').first()).toBeVisible();
    await page.locator('.pk-black[data-note="D#4"]').first().dispatchEvent('pointerdown');
    await expect.poll(() => page.evaluate(() => LessonEngine._state().noteIndex)).toBe(1);
  });
});
