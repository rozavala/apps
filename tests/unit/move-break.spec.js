// @ts-check
// Getting the kids moving: a 2-minute move break and today's challenge in
// Move Quest and Sports Arena, their days in the weekly schedule, a gentle
// Today's 3 nudge, and a move-break nudge on the hub after a long screen
// session.
const { test, expect } = require('@playwright/test');

const TUE = new Date(2026, 11, 1, 10, 0, 0);   // Tuesday 1 December 2026, Pacific

async function setKid(page, { age = 9, at = TUE, move, sports, log, timer } = {}) {
  await page.route(/tail57521e\.ts\.net/, r => r.abort());
  await page.clock.setFixedTime(at);
  await page.addInitScript(([age, move, sports, log, timer]) => {
    if (localStorage.getItem('zs_profiles')) return;
    const p = { name: 'Tomas Test', color: 'blue', age, avatar: '🦊' };
    localStorage.setItem('zs_profiles', JSON.stringify([p]));
    localStorage.setItem('zs_active_user', JSON.stringify(p));
    localStorage.setItem('zs_schedule_mode', 'smart');
    localStorage.removeItem('zs_schedule_override');
    if (move) localStorage.setItem('zs_move_tomas_test', JSON.stringify(move));
    if (sports) localStorage.setItem('zs_sports_tomas_test', JSON.stringify(sports));
    if (log) localStorage.setItem('zs_activity_tomas_test', JSON.stringify(log));
    if (timer) localStorage.setItem('zs_timer_tomas_test', JSON.stringify(timer));
    // Nothing is said out loud.
    Object.defineProperty(window, 'speechSynthesis', { value: { getVoices: () => [], speak() {}, cancel() {}, addEventListener() {} }, configurable: true });
  }, [age, move || null, sports || null, log || null, timer || null]);
}
const moveData = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('zs_move_tomas_test') || '{}'));

test.describe('Move breaks and daily challenges', () => {

  test('a 2-minute break: four standing moves, fitted to the age group', async ({ page }) => {
    await setKid(page);
    await page.goto('/move-quest.html');
    const out = await page.evaluate(() => {
      const B = /** @type {any} */ (window).MoveBreak;
      const standing = ['march', 'armCircles', 'twists', 'jacks', 'frogJumps', 'highKnees', 'heelKicks', 'squats', 'calfRaises', 'flamingo', 'lunges', 'reachSky', 'toeTouch'];
      const res = {};
      for (const rank of [1, 2, 3, 4]) {
        const days = [];
        for (let d = 1; d <= 14; d++) {
          const p = B.breakPlan(rank, new Date(2026, 11, d));
          days.push({ n: p.moves.length, sec: p.totalSec, ids: p.moves.map(m => m.id),
            ok: p.moves.every(m => standing.includes(m.id) && m.minTier <= rank), isBreak: p.isBreak });
        }
        res[rank] = days;
      }
      const same = B.breakPlan(1, new Date(2026, 11, 3)).moves.map(m => m.id).join() === B.breakPlan(1, new Date(2026, 11, 3)).moves.map(m => m.id).join();
      return { res, same };
    });
    for (const rank of ['1', '2', '3', '4']) {
      for (const d of out.res[rank]) {
        expect(d.n).toBe(4);
        expect(d.ok).toBe(true);
        expect(d.isBreak).toBe(true);
        expect(d.sec).toBeGreaterThanOrEqual(100);
        expect(d.sec).toBeLessThanOrEqual(140);
      }
      // Not the same four every day.
      expect(new Set(out.res[rank].map(d => d.ids.join())).size).toBeGreaterThan(1);
    }
    // The youngest get no high knees, heel kicks or lunges.
    const little = out.res['1'].flatMap(d => d.ids);
    for (const id of ['highKnees', 'heelKicks', 'lunges']) expect(little).not.toContain(id);
    expect(out.same).toBe(true);
  });

  test('today\'s challenge: the same for the family, counts by age, a new one tomorrow', async ({ page }) => {
    await setKid(page);
    await page.goto('/sports-arena.html');
    const out = await page.evaluate(() => {
      const B = /** @type {any} */ (window).MoveBreak;
      const d1 = new Date(2026, 11, 1), d2 = new Date(2026, 11, 2);
      const r = { indoor: [], outdoor: [] };
      for (const kind of ['indoor', 'outdoor']) {
        for (const rank of [1, 2, 3, 4]) {
          for (let i = 0; i < 30; i++) {
            const a = B.today(kind, rank, new Date(2026, 11, 1 + i)), b = B.today(kind, rank, new Date(2026, 11, 2 + i));
            r[kind].push(a.id !== b.id);
          }
        }
      }
      // Siblings share the day's challenge, except where the youngest get a substitute.
      let shared = 0, subs = 0, mismatch = 0;
      for (const kind of ['indoor', 'outdoor']) {
        for (let i = 0; i < 60; i++) {
          const day = new Date(2026, 11, 1 + i);
          const a = B.today(kind, 1, day), z = B.today(kind, 3, day);
          const full = (kind === 'indoor' ? B.INDOOR : B.OUTDOOR).find(c => c.id === z.id);
          if (a.id === z.id) shared++; else if (full.n[0] === 0 && full.sub === a.id) subs++; else mismatch++;
        }
      }
      return {
        shared, subs, mismatch,
        sprout: B.today('indoor', 1, d1), athlete: B.today('indoor', 3, d1),
        sproutOut: B.today('outdoor', 1, d1), athleteOut: B.today('outdoor', 3, d1),
        tomorrow: B.today('indoor', 1, d2).id,
        neverRepeats: r.indoor.every(Boolean) && r.outdoor.every(Boolean),
        noZero: [1, 2, 3, 4].every(rank => Array.from({ length: 40 }, (_, i) => B.today(i % 2 ? 'indoor' : 'outdoor', rank, new Date(2026, 0, 1 + i))).every(c => c.n > 0 && !/\{n\}/.test(c.en + c.es)))
      };
    });
    expect(out.mismatch).toBe(0);
    expect(out.subs).toBeGreaterThan(0);
    expect(out.shared).toBeGreaterThan(out.subs);
    if (out.sprout.id === out.athlete.id) expect(out.athlete.n).toBeGreaterThanOrEqual(out.sprout.n);
    expect(out.tomorrow).not.toBe(out.sprout.id);
    expect(out.neverRepeats).toBe(true);
    expect(out.noZero).toBe(true);
    // The youngest go outside with a grown-up.
    expect(out.sproutOut.note && out.sproutOut.note.en).toContain('grown-up');
    expect(out.athleteOut.note).toBeUndefined();
  });

  test('Move Quest: ?break=1 opens the break, it runs, and earns one star a day', async ({ page }) => {
    // An older blob without the new fields: nothing in it may be lost.
    const old = { level: 3, workoutsDone: 9, totalSeconds: 4000, totalStars: 9, lastWorkout: '2026-11-20', streak: 2,
      history: [{ date: '2026-11-20T18:00:00.000Z', tier: 'explorer', level: 3, moves: 9, rounds: 1, minutes: 6 }],
      steps: { '2026-11-20': 5400 }, minutes: {}, stepGoal: 9000, tier: null, voice: false, beeps: false, doubleRound: false };
    await setKid(page, { move: old });
    await page.goto('/move-quest.html?break=1');
    await expect(page.locator('#mq-screen-break')).toHaveClass(/active/);
    await expect(page.locator('#mq-break-list .mb-move')).toHaveCount(4);
    await expect(page.locator('#mq-break-list svg').first()).toBeAttached();

    const runBreak = async () => {
      await page.locator('#mq-break-go').click();
      await expect(page.locator('#mq-screen-play')).toHaveClass(/active/);
      for (let i = 0; i < 12 && !(await page.locator('#mq-screen-finish.active').count()); i++) {
        await page.locator('#mq-play-skip').click();
      }
      await expect(page.locator('#mq-screen-finish')).toHaveClass(/active/);
    };
    await runBreak();
    await expect(page.locator('#mq-finish-head')).toContainText('Move Break Done');
    await expect(page.locator('#mq-finish-unlock')).toContainText('+1 star');
    let d = await moveData(page);
    expect(d.breaks).toBe(1);
    expect(d.breakDays['2026-12-01']).toBe(1);
    expect(d.totalStars).toBe(10);
    // A break is not a workout: level, workouts and streak are untouched.
    expect([d.level, d.workoutsDone, d.streak, d.lastWorkout, d.history.length, d.steps['2026-11-20'], d.stepGoal])
      .toEqual([3, 9, 2, '2026-11-20', 1, 5400, 9000]);

    // Another one: counted, no second star today.
    await page.locator('#mq-finish-again').click();
    await expect(page.locator('#mq-screen-break')).toHaveClass(/active/);
    await runBreak();
    d = await moveData(page);
    expect(d.breaks).toBe(2);
    expect(d.breakDays['2026-12-01']).toBe(2);
    expect(d.totalStars).toBe(10);
    const log = await page.evaluate(() => /** @type {any} */ (window).ActivityLog.getForUser('Tomas Test'));
    expect(log.filter(e => e.app === 'Move Quest').length).toBe(2);
  });

  test('Move Quest: today\'s indoor challenge, "I did it!" once a day for a star', async ({ page }) => {
    await setKid(page, { age: 5 });
    await page.goto('/move-quest.html');
    const card = page.locator('#mq-quick .mb-daily');
    await expect(card).toBeVisible();
    const expected = await page.evaluate(() => /** @type {any} */ (window).MoveBreak.today('indoor', 1).en);
    await expect(card).toContainText(expected);
    await expect(card.locator('svg')).toBeAttached();          // the move, drawn
    await page.locator('#mq-daily-did').click();
    await expect(page.locator('#mq-quick .mb-daily.is-done')).toContainText('Done today');
    await expect(page.locator('#mq-daily-did')).toHaveCount(0);
    const d = await moveData(page);
    expect(d.totalStars).toBe(1);
    expect(Object.keys(d.daily)).toEqual(['2026-12-01']);
    await page.reload();
    await expect(page.locator('#mq-quick .mb-daily.is-done')).toBeVisible();
  });

  test('Sports Arena: a move-break button and today\'s outdoor challenge, logged as an activity', async ({ page }) => {
    await setKid(page, { age: 11, sports: { tournaments: [], activities: [], customSports: [], totalStars: 4 } });
    await page.goto('/sports-arena.html');
    await expect(page.locator('#sa-quick-break')).toHaveAttribute('href', 'move-quest.html?break=1');
    const card = page.locator('#sa-quick .mb-daily');
    const ch = await page.evaluate(() => /** @type {any} */ (window).MoveBreak.today('outdoor', 3));
    await expect(card).toContainText(ch.en);
    await expect(card.locator('svg.mb-art')).toBeAttached();
    await page.locator('#sa-daily-did').click();
    await expect(page.locator('#sa-quick .mb-daily.is-done')).toBeVisible();
    const d = await page.evaluate(() => JSON.parse(localStorage.getItem('zs_sports_tomas_test')));
    expect(d.totalStars).toBe(5);
    expect(d.activities).toHaveLength(1);
    expect(d.activities[0].sportId).toBe(ch.sport);
    expect(d.daily).toEqual({ '2026-12-01': ch.id });
    // It counts toward the weekly streak shown at the top.
    await expect(page.locator('#weekly-streak')).toContainText('1 activities');
    await page.reload();
    await expect(page.locator('#sa-daily-did')).toHaveCount(0);
  });

  test('the weekly schedule: Move Quest on Tuesday and Thursday, Sports Arena on the weekend', async ({ page }) => {
    await setKid(page);
    await page.goto('/');
    await page.waitForFunction(() => typeof window.AppSchedule !== 'undefined');
    const out = await page.evaluate(() => {
      const S = /** @type {any} */ (window).AppSchedule;
      const days = [0, 1, 2, 3, 4, 5, 6].map(d => S.getScheduleForDay(d).apps);
      // A Sunday a parent saved before Sports Arena was scheduled: its days still flow in.
      localStorage.setItem('zs_schedule_override', JSON.stringify({ 0: { apps: ['math'], known: S.ALL_APPS.map(a => a.id).filter(id => id !== 'sports') } }));
      const edited = S.getScheduleForDay(0).apps;
      return {
        move: days.map((a, i) => a.includes('move') ? i : -1).filter(i => i >= 0),
        sports: days.map((a, i) => a.includes('sports') ? i : -1).filter(i => i >= 0),
        always: S.ALL_APPS.filter(a => a.id === 'move' || a.id === 'sports').map(a => !!a.alwaysVisible),
        edited
      };
    });
    expect(out.move).toEqual([2, 4]);
    expect(out.sports).toEqual([0, 6]);
    expect(out.always).toEqual([true, true]);
    expect(out.edited).toEqual(['math', 'sports']);
  });

  test('Today\'s 3 favours Move Quest when the kid has not moved for 3 days', async ({ page }) => {
    await setKid(page);
    await page.goto('/');
    await page.waitForFunction(() => typeof window.HubPlan !== 'undefined');
    const out = await page.evaluate(() => {
      const H = /** @type {any} */ (window).HubPlan;
      const now = new Date(2026, 11, 1, 10).getTime();
      const act = (moveTs) => ({ last: moveTs ? { move: moveTs } : {}, today: {} });
      return {
        never: H.moveStale('Tomas Test', new Date(now), act(0)),
        fourDays: H.moveStale('Tomas Test', new Date(now), act(now - 4 * 86400000)),
        yesterday: H.moveStale('Tomas Test', new Date(now), act(now - 86400000))
      };
    });
    expect(out).toEqual({ never: true, fourDays: true, yesterday: false });
    // The score: with the other apps played an hour ago, a kid who has
    // not moved gets Move Quest first in Today's 3.
    const picks = await page.evaluate(() => {
      const H = /** @type {any} */ (window).HubPlan;
      const u = { name: 'Tomas Test', age: 9 };
      const now = new Date(2026, 11, 1, 10);
      const ids = ['move', 'math', 'lab', 'story', 'art', 'world', 'chess', 'guess'];
      const last = {};
      ids.slice(1).forEach(id => { last[id] = now.getTime() - 3600000; });
      return H.pickToday(u, ids, { now, activity: { last, today: {} }, scheduled: [], reviewDue: 0, stats: { appStats: {} } });
    });
    expect(picks[0]).toBe('move');
  });

  test('the hub nudges a move break after a long screen session, and "Later" puts it away', async ({ page }) => {
    await setKid(page, { timer: { date: '2026-12-01', minutesUsed: 30, maxMinutes: 45 } });
    await page.goto('/');
    const nudge = page.locator('#hub-move-nudge');
    await expect(nudge).toBeVisible();
    await expect(nudge.locator('a.hub-move-go')).toHaveAttribute('href', 'move-quest.html?break=1');
    await nudge.locator('.hub-move-later').click();
    await expect(nudge).toHaveCount(0);
    await page.reload();
    await page.waitForFunction(() => !!document.getElementById('hub-today'));
    await expect(page.locator('#hub-move-nudge')).toHaveCount(0);
  });

  test('no nudge after a short session, or right after moving', async ({ page, browser }) => {
    await setKid(page, { timer: { date: '2026-12-01', minutesUsed: 10, maxMinutes: 45 } });
    await page.goto('/');
    await page.waitForFunction(() => !!document.getElementById('hub-today'));
    await expect(page.locator('#hub-move-nudge')).toHaveCount(0);

    const ctx = await browser.newContext();
    const p2 = await ctx.newPage();
    const twentyMinAgo = TUE.getTime() - 20 * 60000;
    await setKid(p2, { timer: { date: '2026-12-01', minutesUsed: 40, maxMinutes: 45 },
      log: [{ app: 'Move Quest', icon: '⚡', desc: 'Move break', ts: twentyMinAgo }] });
    await p2.goto('/');
    await p2.waitForFunction(() => !!document.getElementById('hub-today'));
    await expect(p2.locator('#hub-move-nudge')).toHaveCount(0);
    // A Sports Arena activity counts as moving too.
    const quiet = await p2.evaluate((ts) => /** @type {any} */ (window).HubPlan.moveNudge({ name: 'Tomas Test', age: 9 },
      { minutesUsed: 40, activity: { last: { sports: ts }, today: {} } }), twentyMinAgo);
    expect(quiet).toBe(false);
    await ctx.close();
  });
});
