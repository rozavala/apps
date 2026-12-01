// @ts-check
// Oído y Ritmo, part 1 (no browser): rhythm patterns for each age,
// scoring a kid's taps (timing windows, a late start, a slower or faster
// tempo, extra and missing taps), the pitch questions (intervals and
// their spelling, chords, same/different, up/down, melodies to echo),
// the daily session and streak, and the star rule agreeing with auth.js.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..', '..');
const D = require('../../js/oido-data.js');
const E = require('../../js/oido-engine.js');
const Art = require('../../js/oido-art.js');

const SEEDS = Array.from({ length: 120 }, (_, i) => 1000 + i * 7919);
// Many generated cases: collect what is wrong and assert once (an
// expect() per case is slow over thousands of them).
function checker() {
  const bad = [];
  const ok = (cond, what) => { if (!cond && bad.length < 20) bad.push(what); };
  return { ok, bad };
}
const RESTRICTED = /genero|género|identidad|diversidad|inclusi[oó]n|pronombre|trans |gay|lesbiana|queer|pride|diverso|equidad|justicia social|colonialismo|opres|patriarcado|feminis|woke|diversity|equity|inclusion|gender |lgbt|transgender/i;

test.describe('Oído y Ritmo: rhythm patterns', () => {

  test('every age gets patterns built only from its own note values, filling whole bars', () => {
    const { ok, bad } = checker();
    for (const tier of E.TIERS) {
      const cfg = E.rhythmCfg(tier), allowed = Object.keys(cfg.cells);
      for (const seed of SEEDS) {
        const p = E.rhythmMake(tier, seed), id = tier + ' ' + seed + ' ' + p.cells.join(' ');
        ok(p.beats === cfg.bars * 4, id + ': beats');
        ok(p.cells.every(c => allowed.includes(c)), id + ': a cell this age does not use');
        // cells never cross a bar line and start where they may
        let at = 0;
        for (const c of p.cells) {
          const cell = E.CELLS[c], inBar = at % 4;
          ok(inBar + cell.beats <= 4, id + ': crosses a bar line');
          ok(!cell.at || cell.at.includes(inBar), id + ': ' + c + ' on beat ' + (inBar + 1));
          at += cell.beats;
        }
        ok(p.toks[0].rest === false, id + ': starts with a rest');
        ok(!E.CELLS[p.cells[p.cells.length - 1]].rest, id + ': ends with a rest');
        ok(p.onsets.length >= 3, id + ': fewer than 3 notes');
        for (let i = 1; i < p.toks.length; i++) ok(!(p.toks[i - 1].rest && p.toks[i].rest), id + ': two rests in a row');
        ok(!cfg.need || p.cells.some(c => cfg.need.includes(c)), id + ': nothing new for this age');
        ok(JSON.stringify(p.onsets) === JSON.stringify(p.toks.filter(t => !t.rest).map(t => t.at)), id + ': onsets');
      }
    }
    expect(bad).toEqual([]);
  });

  test('little kids get quarters, halves and a quarter rest; eighths come at 6, dotted notes at 9, syncopation at 12', () => {
    const used = tier => new Set(SEEDS.flatMap(s => E.rhythmMake(tier, s).cells));
    expect([...used('beginner')].sort()).toEqual(['Rq', 'h', 'q']);
    expect(used('intermediate').has('ee')).toBe(true);
    expect(used('intermediate').has('qde')).toBe(false);
    expect(used('advanced').has('qde')).toBe(true);
    expect(used('advanced').has('eqe')).toBe(false);
    expect(used('expert').has('eqe')).toBe(true);
    expect(used('expert').has('Ree')).toBe(true);
  });

  test('a round never repeats the same rhythm twice in a row', () => {
    const { ok, bad } = checker();
    for (const tier of E.TIERS) {
      let prev = null;
      for (const seed of SEEDS) {
        const it = E.makeItem('rhythm', tier, seed, prev);
        if (prev) ok(it.pattern.cells.join() !== prev.pattern.cells.join(), tier + ' ' + seed);
        prev = it;
      }
    }
    expect(bad).toEqual([]);
  });

  test('beamed eighths are marked as pairs, and dotted notes last 1½ and 3 beats', () => {
    const p = E.buildPattern(['ee', 'qde', 'hd', 'q']);
    expect(p.toks.map(t => t.t)).toEqual(['e', 'e', 'qd', 'e', 'hd', 'q']);
    expect(p.toks[0].beam).toBe('start');
    expect(p.toks[1].beam).toBe('end');
    expect(p.toks[3].beam).toBeUndefined();          // the eighth after a dotted quarter has a flag
    expect(p.onsets).toEqual([0, 0.5, 1, 2.5, 3, 6]);
    expect(p.beats).toBe(7);
  });
});

test.describe('Oído y Ritmo: scoring taps', () => {
  const pat = cells => E.buildPattern(cells);

  test('taps right on the notes are perfect at every age', () => {
    const { ok, bad } = checker();
    for (const tier of E.TIERS) for (const seed of SEEDS.slice(0, 30)) {
      const p = E.rhythmMake(tier, seed), r = E.scoreRhythm(p.onsets, p.onsets.slice(), tier);
      ok(r.correct && r.perfect && r.misses === 0 && r.extra.length === 0, tier + ' ' + p.cells.join(' '));
    }
    expect(bad).toEqual([]);
  });

  test('the timing window is wide for the youngest and narrower as kids grow', () => {
    const p = pat(['q', 'q', 'h']);   // onsets 0, 1, 2
    // the middle note 0.35 beats late: fine at 4-5, not at 9+
    const taps = [0, 1.35, 2];
    expect(E.scoreRhythm(p.onsets, taps, 'beginner').correct).toBe(true);
    expect(E.scoreRhythm(p.onsets, taps, 'advanced').correct).toBe(false);
    // 0.15 late is fine for everyone, and shows as "late" only where the window is narrow
    const near = [0, 1.15, 2];
    for (const t of E.TIERS) expect(E.scoreRhythm(p.onsets, near, t).correct).toBe(true);
    expect(E.scoreRhythm(p.onsets, near, 'beginner').notes[1].status).toBe('ok');
    expect(E.scoreRhythm(p.onsets, near, 'expert').notes[1].status).toBe('late');
    expect(E.scoreRhythm(p.onsets, [0, 0.86, 2], 'expert').notes[1].status).toBe('early');
  });

  test('starting late is forgiven (most for the youngest): the shape of the rhythm is what counts', () => {
    const p = pat(['h', 'q', 'q']);              // 0, 2, 3
    const late = p.onsets.map(t => t + 1.4);     // the whole rhythm 1.4 beats late
    expect(E.scoreRhythm(p.onsets, late, 'beginner').correct).toBe(true);
    expect(E.scoreRhythm(p.onsets, late, 'intermediate').correct).toBe(true);
    expect(E.scoreRhythm(p.onsets, late, 'expert').correct).toBe(false);
    const bitLate = p.onsets.map(t => t + 0.5);
    for (const t of E.TIERS) expect(E.scoreRhythm(p.onsets, bitLate, t).correct).toBe(true);
  });

  test('a little kid may tap it slower or faster; a 12-year-old keeps the tempo', () => {
    const p = pat(['q', 'q', 'q', 'q']);
    const slow = p.onsets.map(t => t * 1.25), fast = p.onsets.map(t => t * 0.8);
    expect(E.scoreRhythm(p.onsets, slow, 'beginner').correct).toBe(true);
    expect(E.scoreRhythm(p.onsets, fast, 'beginner').correct).toBe(true);
    expect(E.scoreRhythm(p.onsets, slow, 'expert').correct).toBe(false);
  });

  test('a missing note or an extra tap is a different rhythm, at every age', () => {
    const p = pat(['h', 'q', 'q']);
    for (const t of E.TIERS) {
      const miss = E.scoreRhythm(p.onsets, [0, 2], t);
      expect(miss.correct).toBe(false);
      expect(miss.misses).toBe(1);
      expect(miss.notes[2].status).toBe('miss');
      // tapping four quarters for "half, quarter, quarter": an extra tap inside the half note
      const extra = E.scoreRhythm(p.onsets, [0, 1, 2, 3], t);
      expect(extra.correct).toBe(false);
      expect(extra.extra).toEqual([1]);
    }
  });

  test('eighths and quarters are told apart; a finger bounce is one tap', () => {
    const p = pat(['ee', 'q', 'h']);   // 0, .5, 1, 2
    expect(E.scoreRhythm(p.onsets, [0, 1, 2], 'intermediate').correct).toBe(false);
    expect(E.scoreRhythm(p.onsets, [0, 1, 2, 3], 'intermediate').correct).toBe(false);
    expect(E.scoreRhythm(p.onsets, [0, 0.5, 1, 2], 'intermediate').correct).toBe(true);
    const bounce = E.scoreRhythm(p.onsets, [0, 0.05, 0.5, 1, 2], 'intermediate');
    expect(bounce.correct).toBe(true);
    expect(bounce.taps).toEqual([0, 0.5, 1, 2]);
    // the window never reaches the next eighth
    expect(E.scoreRhythm(p.onsets, [0, 0.5, 1, 2], 'beginner').tol).toBeLessThan(0.25);
  });

  test('syncopation and dotted rhythms score by their real onsets', () => {
    const p = pat(['qde', 'eqe']);                 // 0, 1.5, 2, 2.5, 3.5
    expect(p.onsets).toEqual([0, 1.5, 2, 2.5, 3.5]);
    expect(E.scoreRhythm(p.onsets, [0, 1.52, 2.02, 2.48, 3.5], 'expert').correct).toBe(true);
    expect(E.scoreRhythm(p.onsets, [0, 1, 2, 3, 3.5], 'expert').correct).toBe(false);   // straight quarters instead
  });

  test('no taps, or junk, never throws', () => {
    const p = pat(['q', 'q', 'h']);
    const r = E.scoreRhythm(p.onsets, [], 'beginner');
    expect(r.correct).toBe(false);
    expect(r.misses).toBe(3);
    // @ts-ignore
    expect(E.scoreRhythm(p.onsets, [NaN, null, 'x', 0, 1, 2], 'beginner').correct).toBe(true);
  });
});

test.describe('Oído y Ritmo: pitch questions', () => {

  test('intervals: the notes are as far apart as the answer says, in range, with every choice coming up', () => {
    const { ok, bad } = checker();
    for (const tier of ['intermediate', 'advanced', 'expert']) {
      const set = E.intervalSet(tier), seen = new Set();
      for (const seed of SEEDS) {
        const it = E.makeItem('interval', tier, seed), id = tier + ' ' + it.notes.join('-');
        const semis = it.notes[1] - it.notes[0];
        ok(set[it.answer].includes(semis), id + ': size');
        ok(E.intervalNumberOf(semis, tier) === +it.answer, id + ': name');
        ok(it.choices.includes(it.answer), id + ': choices');
        ok(E.isWhite(it.notes[0]) && it.notes[0] >= 55 && it.notes[1] <= 84, id + ': range');
        seen.add(it.answer);
      }
      expect([...seen].sort()).toEqual(Object.keys(set).sort());
    }
    expect(bad).toEqual([]);
    expect(E.intervalNumbers('advanced')).toEqual([2, 3, 5, 8]);
    expect(E.intervalNumbers('intermediate')).toEqual([2, 3, 5]);
    expect(E.intervalNumbers('expert')).toEqual([2, 3, 4, 5, 6, 8]);
  });

  test('intervals: only the oldest hear them played together, and every size names exactly one choice', () => {
    expect(SEEDS.some(s => E.makeItem('interval', 'expert', s).harmonic)).toBe(true);
    expect(SEEDS.some(s => E.makeItem('interval', 'advanced', s).harmonic)).toBe(false);
    for (const tier of ['intermediate', 'advanced', 'expert']) {
      const all = Object.values(E.intervalSet(tier)).flat();
      expect(new Set(all).size).toBe(all.length);
    }
  });

  test('intervals are spelled with the right letter and at most one sharp or flat', () => {
    const { ok, bad } = checker();
    const LET = 'CDEFGAB';
    const roots = E.whiteKeys(55, 72);
    for (const [n, sizes] of Object.entries(E.INTERVAL_SETS.expert)) for (const semis of sizes) for (const r of roots) {
      const sp = E.spellInterval(r, +n, semis), rootLetter = LET.indexOf(E.noteName(r, 'en')), id = r + ' +' + semis;
      ok((sp.letter - rootLetter + 7) % 7 === (+n - 1) % 7, id + ': letter');
      ok(Math.abs(sp.acc) <= 1, id + ': accidental');
      ok(sp.midi === r + semis && (sp.oct + 1) * 12 + [0, 2, 4, 5, 7, 9, 11][sp.letter] + sp.acc === r + semis, id + ': pitch');
    }
    expect(bad).toEqual([]);
    expect(E.spellInterval(59, 5, 7)).toMatchObject({ letter: 3, acc: 1, oct: 4 });   // B3 → F♯4
    expect(E.spellInterval(65, 3, 3)).toMatchObject({ letter: 5, acc: -1, oct: 4 });  // F4 → A♭4
    expect(E.spellInterval(60, 8, 12)).toMatchObject({ letter: 0, acc: 0, oct: 5 });  // C4 → C5
  });

  test('chords: major is 4 + 3 half steps, minor 3 + 4, and both come up', () => {
    const { ok, bad } = checker(), q = new Set();
    for (const tier of ['intermediate', 'advanced', 'expert']) for (const seed of SEEDS) {
      const it = E.makeItem('chord', tier, seed), [a, b, c] = it.notes;
      ok(c - a === 7 && b - a === (it.answer === 'major' ? 4 : 3), it.notes.join('-') + ' ' + it.answer);
      q.add(it.answer);
    }
    expect(bad).toEqual([]);
    expect([...q].sort()).toEqual(['major', 'minor']);
  });

  test('high or low: a bird high up, an elephant low down, never close to each other', () => {
    const { ok, bad } = checker();
    for (const seed of SEEDS) {
      const it = E.makeItem('highlow', 'beginner', seed);
      ok(it.answer === 'high' ? it.notes[0] >= 79 : it.notes[0] <= 50, it.answer + ' ' + it.notes[0]);
    }
    expect(bad).toEqual([]);
  });

  test('same or different: "same" really is the same, "different" changes one note, by less as kids grow', () => {
    const minChange = { beginner: 5, intermediate: 3, advanced: 2, expert: 1 };
    const maxChange = { beginner: 9, intermediate: 5, advanced: 3, expert: 2 };
    const { ok, bad } = checker();
    for (const tier of E.TIERS) {
      let same = 0, diff = 0;
      for (const seed of SEEDS) {
        const it = E.makeItem('same', tier, seed), id = tier + ' ' + it.a.join(',') + ' / ' + it.b.join(',');
        ok(it.a.length === [1, 3, 4, 5][E.tierIdx(tier)], id + ': length');
        const changed = it.a.map((m, i) => i).filter(i => it.a[i] !== it.b[i]);
        if (it.answer === 'same') { same++; ok(changed.length === 0, id + ': not the same'); }
        else {
          diff++;
          const d = Math.abs(it.b[it.changed] - it.a[it.changed]);
          ok(changed.length === 1 && changed[0] === it.changed, id + ': which note changed');
          ok(d >= minChange[tier] && d <= maxChange[tier], id + ': change of ' + d);
          ok(it.a.length === 1 || it.changed > 0, id + ': the first note stays, to hang on to');
        }
      }
      ok(same > 20 && diff > 20, tier + ': both answers come up');
    }
    expect(bad).toEqual([]);
  });

  test('up or down: the tune really has the shape of the answer', () => {
    const { ok, bad } = checker();
    for (const tier of E.TIERS) {
      const shapes = new Set();
      for (const seed of SEEDS) {
        const it = E.makeItem('direction', tier, seed), id = tier + ' ' + it.notes.join(',') + ' ' + it.answer;
        ok(it.notes.length === [2, 3, 4, 5][E.tierIdx(tier)], id + ': length');
        ok(E.contour(it.notes) === it.answer, id + ': shape');
        ok(it.choices.includes(it.answer), id + ': choices');
        ok(it.notes.every(m => m >= 48 && m <= 84), id + ': range');
        shapes.add(it.answer);
      }
      expect([...shapes].sort()).toEqual(E.directionShapes(tier).slice().sort());
    }
    expect(bad).toEqual([]);
    expect(E.directionShapes('beginner')).toEqual(['up', 'down']);
    expect(E.contour([60, 64, 62])).toBe('hill');
    expect(E.contour([64, 60, 67, 65])).toBe('mixed');
  });

  test('melody echo: 2 to 5 notes by age, on the keys the age uses, no big jumps', () => {
    const { ok, bad } = checker();
    for (const tier of E.TIERS) {
      const cfg = E.echoCfg(tier);
      for (const seed of SEEDS) {
        const { notes } = E.makeItem('echo', tier, seed), id = tier + ' ' + notes.join(',');
        ok(notes.length === cfg.len, id + ': length');
        ok(notes.every(m => cfg.pool.includes(m)), id + ': keys');
        for (let i = 1; i < notes.length; i++) {
          ok(Math.abs(notes[i] - notes[i - 1]) <= cfg.leap, id + ': jump');
          ok(cfg.repeat || notes[i] !== notes[i - 1], id + ': repeat');
        }
        ok(new Set(notes).size > 1, id + ': all one note');
      }
    }
    expect(bad).toEqual([]);
    expect(E.echoCfg('beginner').pool).toEqual([60, 64, 67]);   // C, E, G
  });

  test('melody echo: a real piano may play it an octave away; a wrong note is pointed out', () => {
    const t = [60, 62, 64];
    expect(E.echoCheck(t, [60, 62, 64]).correct).toBe(true);
    expect(E.echoCheck(t, [72, 74, 76]).correct).toBe(true);
    expect(E.echoCheck(t, [48, 50, 52]).correct).toBe(true);
    const bad = E.echoCheck(t, [60, 64, 64]);
    expect(bad.correct).toBe(false);
    expect(bad.right).toBe(2);
    expect(bad.notes.map(n => n.ok)).toEqual([true, false, true]);
    expect(E.echoCheck(t, [61, 63, 65]).right).toBe(0);           // a half step off is not an octave
  });

  test('every game makes a question for every age that shows it, with the answer among the choices', () => {
    const { ok, bad } = checker();
    for (const g of D.GAMES) for (const tier of g.tiers) for (const seed of SEEDS.slice(0, 20)) {
      const it = E.makeItem(g.id, tier, seed);
      ok(it && it.game === g.id && (!it.choices || it.choices.includes(it.answer)), g.id + ' ' + tier + ' ' + seed);
    }
    expect(bad).toEqual([]);
    expect(E.gamesFor('beginner')).toEqual(['rhythm', 'highlow', 'same', 'direction', 'echo']);
    expect(E.gamesFor('intermediate').length).toBe(9);
    expect(E.gamesFor('expert')).not.toContain('highlow');
  });

  test('note names: letters in English, solfège in Spanish', () => {
    expect(E.noteName(60, 'en')).toBe('C');
    expect(E.noteName(67, 'es')).toBe('Sol');
    expect(E.noteName(66, 'en')).toBe('F♯');
    expect(E.noteName(71, 'es')).toBe('Si');
  });
});

test.describe('Oído y Ritmo: rounds, the daily session and stars', () => {

  test('round stars: 5 of 5 is three stars; the youngest need a little less', () => {
    expect(E.roundStars(5, 'advanced')).toBe(3);
    expect(E.roundStars(4.5, 'advanced')).toBe(3);
    expect(E.roundStars(4, 'advanced')).toBe(2);
    expect(E.roundStars(2, 'advanced')).toBe(1);
    expect(E.roundStars(1.5, 'advanced')).toBe(0);
    expect(E.roundStars(4, 'beginner')).toBe(3);
    expect(E.roundStars(1, 'beginner')).toBe(1);
    expect(E.roundStars(0, 'beginner')).toBe(0);
  });

  test('the daily session: five rounds, rhythm first and last and a melody in the middle, the same all day', () => {
    for (const tier of E.TIERS) for (const day of ['2026-12-01', '2026-12-02', '2027-01-15']) {
      const p = E.dailyPlan(day, tier), games = E.gamesFor(tier);
      expect(p.length).toBe(5);
      expect(p[0].game).toBe('rhythm');
      expect(p[4].game).toBe('rhythm');
      expect(p[2].game).toBe('echo');
      expect(p[1].game).not.toBe(p[3].game);
      p.forEach(r => expect(games).toContain(r.game));
      expect(E.dailyPlan(day, tier)).toEqual(p);
    }
    const days = new Set(Array.from({ length: 20 }, (_, i) => E.dailyPlan('2026-12-' + String(i + 1).padStart(2, '0'), 'advanced').map(r => r.game).join()));
    expect(days.size).toBeGreaterThan(3);
  });

  test('the streak grows a day at a time, counts one session per day, and breaks after a missed day', () => {
    let d = {};
    d = E.dailyFinish(d, '2026-11-30');
    expect(d).toMatchObject({ last: '2026-11-30', streak: 1, best: 1, n: 1 });
    d = E.dailyFinish(d, '2026-11-30');
    expect(d.n).toBe(1);                                   // the same day again
    d = E.dailyFinish(d, '2026-12-01');
    expect(d).toMatchObject({ streak: 2, best: 2, n: 2 });
    expect(E.dailyStreak(d, '2026-12-02')).toBe(2);        // still alive the next morning
    expect(E.dailyStreak(d, '2026-12-03')).toBe(0);
    d = E.dailyFinish(d, '2026-12-04');
    expect(d).toMatchObject({ streak: 1, best: 2, n: 3 });
    expect(E.prevDay('2027-01-01')).toBe('2026-12-31');
    expect(E.prevDay('2028-03-01')).toBe('2028-02-29');
  });

  test('the star rule is the same here and in auth.js', () => {
    /** @type {any} */
    const ctx = { localStorage: { getItem() { return null; } }, sessionStorage: { getItem() { return null; } }, console,
      addEventListener() {}, location: { pathname: '/oido-ritmo.html', search: '' }, navigator: {}, document: { addEventListener() {}, readyState: 'complete' } };
    ctx.window = ctx;
    vm.createContext(ctx);
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/auth.js'), 'utf8'), ctx);
    const samples = [
      {}, { v: 1, g: {}, n: {}, daily: {} },
      { v: 1, g: { rhythm: 3, echo: 2, junk: 3, chord: 9, same: -1 }, daily: { n: 4 } },
      { v: 1, g: { rhythm: 3, highlow: 3, same: 3, direction: 3, echo: 3, interval: 3, chord: 3 }, daily: { n: 80 } },
      { g: 'bad', daily: null }
    ];
    samples.push({ v: 1, g: { rhythm: 2, strum: 3, gchange: 2 }, daily: { n: 1 } });
    for (const s of samples) expect(ctx.getAppStars('oido', s)).toBe(E.stars(s));
    expect(E.stars(samples[2])).toBe(3 + 2 + 3 + 4);
    expect(E.stars(samples[3])).toBe(21 + 30);
    expect(E.stars(samples[5])).toBe(2 + 3 + 2 + 1);   // the guitar games count too
  });
});

test.describe('Oído y Ritmo: art and content', () => {

  test('the rhythm drawing has a note head for each sound, a rest for each silence, and the taps under it', () => {
    const p = E.buildPattern(['ee', 'Rq', 'qde']);
    const s = Art.rhythm(p, { syl: true, marks: ['ok', 'late', 'miss', 'ok'], taps: [{ t: 0 }, { t: 0.6 }, { t: 3.5, extra: true }] });
    expect((s.match(/<ellipse /g) || []).length).toBe(4);
    expect(s).toContain('#c62828');                 // the missed note in red
    expect(s).toContain('>ti<');
    expect(s).toContain('>sh<');
    expect((s.match(/<circle [^>]*r="5.2"/g) || []).length).toBe(3);
    const hidden = Art.rhythm(p, { hidden: true });
    expect(hidden).not.toContain('<ellipse ');
    expect((hidden.match(/<rect /g) || []).length).toBe(4);
  });

  test('the staff puts middle C on a ledger line and writes sharps', () => {
    const s = Art.staff([{ m: 60 }, { m: 66 }], { noStems: true });
    // 5 staff lines + 1 ledger line for C4
    expect((s.match(/<line /g) || []).length).toBe(6 + 4);   // + the sharp's four strokes
    expect(Art.staff([{ m: 84 }]).match(/<line /g).length).toBe(5 + 2 + 1);   // C6: two ledger lines above, and a stem
  });

  test('every game and choice has a picture, and every text is in both languages', () => {
    for (const g of D.GAMES) {
      expect(Art.game(g.id, 64)).toContain('<svg');
      expect(g.t[0] && g.t[1] && g.d[0] && g.d[1]).toBeTruthy();
    }
    for (const c of ['high', 'low', 'same', 'diff', 'up', 'down', 'hill', 'valley', 'major', 'minor']) expect(Art.choice(c, 80)).toContain('<svg');
    for (const k of Object.keys(D.INTERVALS)) { const i = D.INTERVALS[k]; expect(i.n.length + i.name.length + i.song.length).toBe(6); }
  });

  test('no restricted words in the app', () => {
    for (const f of ['oido-data.js', 'oido-engine.js', 'oido-art.js', 'oido-audio.js', 'oido-midi.js', 'oido.js']) {
      expect(RESTRICTED.test(fs.readFileSync(path.join(ROOT, 'js', f), 'utf8')), f).toBe(false);
    }
    expect(RESTRICTED.test(fs.readFileSync(path.join(ROOT, 'oido-ritmo.html'), 'utf8'))).toBe(false);
  });
});

// Guitar Jam folded into Oído y Ritmo (Dec 2026): its strum patterns and
// its chord-change ear game became two games here, on its guitar synth.
test.describe('Oído y Ritmo: the guitar games from Guitar Jam', () => {
  const GJ = fs.readFileSync(path.join(ROOT, 'js/guitar-jam.js'), 'utf8');

  test('the chord shapes are exactly Guitar Jam’s', () => {
    const shapes = {};
    for (const m of GJ.matchAll(/name: '([^']+)'[^}]*?frets: \[([^\]]+)\]/g)) shapes[m[1]] = m[2].split(',').map(Number);
    expect(Object.keys(shapes).length).toBeGreaterThan(20);
    for (const [name, frets] of Object.entries(D.GUITAR_CHORDS)) expect(frets, name).toEqual(shapes[name]);
    // every chord a game can use has a shape
    const used = new Set([...Object.values(E.GUITAR_BY_TIER).flat(), ...D.CHANGE_POOL, ...Object.keys(D.CHANGE_TARGETS), ...Object.values(D.CHANGE_TARGETS).flat()]);
    for (const n of used) expect(D.GUITAR_CHORDS[n], n).toBeTruthy();
  });

  test('every strum pattern Guitar Jam taught is here, and each fills its bar', () => {
    const have = new Set(D.STRUMS.map(s => s.strum));
    const gjPatterns = [...GJ.matchAll(/(?:intermediate|advanced|expert): '([DU-]+)'/g)].map(m => m[1]);
    const gjSongs = [...GJ.matchAll(/strum: '([DU-]+)'/g)].map(m => m[1]);
    expect(gjPatterns.length).toBeGreaterThanOrEqual(9);
    for (const p of [...gjPatterns, ...gjSongs]) expect(have.has(p), p).toBe(true);
    for (const s of D.STRUMS) {
      expect(s.strum.length, s.id).toBe(s.meter[0] * s.meter[1]);
      expect(s.strum.charAt(0), s.id + ' starts on a down strum').toBe('D');
      expect(s.tiers.length).toBeGreaterThan(0);
    }
    for (const t of ['intermediate', 'advanced', 'expert']) expect(E.strumsFor(t).length, t).toBeGreaterThanOrEqual(3);
    // 6 to 8: down strums only, then up strums
    expect(E.strumsFor('intermediate').filter(s => s.strum.indexOf('U') < 0).length).toBeGreaterThanOrEqual(3);
    // the cueca's 6/8 is for the oldest
    expect(E.strumsFor('expert').some(s => s.id === 'cueca')).toBe(true);
    expect(E.strumsFor('intermediate').some(s => s.id === 'cueca')).toBe(false);
  });

  test('a strum question: two bars, a strum on each arrow, a chord this age knows, never the same pattern twice in a row', () => {
    const { ok, bad } = checker();
    for (const tier of ['intermediate', 'advanced', 'expert']) {
      let prev = null;
      for (const seed of SEEDS.slice(0, 60)) {
        const it = E.makeItem('strum', tier, seed, prev), p = it.pattern, id = tier + ' ' + seed + ' ' + p.strum;
        ok(p.beats === p.bpb * 2, id + ': two bars');
        ok(p.onsets.length === p.dirs.length && p.onsets.length === (p.strum.replace(/-/g, '').length * 2), id + ': one onset per arrow');
        ok(p.onsets.every((o, i) => i === 0 || o > p.onsets[i - 1]), id + ': in order');
        ok(E.guitarChords(tier).includes(it.chord), id + ': chord ' + it.chord);
        ok(it.bpm >= 56 && it.bpm <= 96, id + ': tempo');
        ok(!prev || prev.pattern.id !== p.id, id + ': repeated');
        prev = it;
      }
    }
    expect(bad).toEqual([]);
    const folk = E.strumPattern(D.STRUMS.find(s => s.id === 'folk'), 1);
    expect(folk.onsets).toEqual([0, 1, 1.5, 2.5, 3, 3.5]);
    expect(folk.dirs.join('')).toBe('DDUUDU');
    const cueca = E.strumPattern(D.STRUMS.find(s => s.id === 'cueca'), 1);
    expect(cueca.onsets.map(x => Math.round(x * 3))).toEqual([0, 2, 3, 5]);   // in thirds of a dotted-quarter beat
  });

  test('strumming is scored like rhythm echo, and the guitar picks the direction of each strum', () => {
    const p = E.strumPattern(D.STRUMS.find(s => s.id === 'folk'));
    const right = E.scoreRhythm(p.onsets, p.onsets.map(x => x + 0.03), 'advanced');
    expect(right.correct).toBe(true);
    expect(right.perfect).toBe(true);
    const oneShort = E.scoreRhythm(p.onsets, p.onsets.slice(1), 'advanced');
    expect(oneShort.correct).toBe(false);
    const allDown = E.scoreRhythm(p.onsets, [0, 1, 2, 3, 4, 5, 6, 7], 'advanced');   // quarter notes are not this pattern
    expect(allDown.correct).toBe(false);
    expect(p.onsets.map(o => E.strumDirAt(p, o + 0.04)).join('')).toBe(p.dirs.join(''));
  });

  test('chord changes: "same" is the same chord; older kids pick where it went from the usual moves', () => {
    const { ok, bad } = checker();
    let same = 0, diff = 0;
    for (const seed of SEEDS) {
      const it = E.makeItem('gchange', 'intermediate', seed);
      ok(it.choices.join() === 'same,diff', 'choices');
      ok((it.answer === 'same') === (it.a === it.b), seed + ': same means same');
      ok(D.CHANGE_POOL.includes(it.a) && D.CHANGE_POOL.includes(it.b), seed + ': pool');
      if (it.answer === 'same') same++; else diff++;
      for (const [tier, n] of [['advanced', 3], ['expert', 4]]) {
        const o = E.makeItem('gchange', tier, seed), targets = D.CHANGE_TARGETS[o.a];
        ok(o.choices.length === Math.min(n, targets.length), tier + ' ' + seed + ': ' + o.choices.length + ' choices');
        ok(o.choices.every(c => targets.includes(c)) && o.choices.includes(o.answer) && o.b === o.answer, tier + ' ' + seed + ': targets');
        ok(new Set(o.choices).size === o.choices.length, tier + ' ' + seed + ': no repeats');
      }
    }
    expect(bad).toEqual([]);
    expect(same).toBeGreaterThan(20);
    expect(diff).toBeGreaterThan(20);
  });

  test('a chord’s notes, ready for the piano: G is G-B-D, Am is A-C-E, D7 is D-F♯-A-C', () => {
    const names = (n, l) => E.chordTones(n).map(m => E.noteName(m, l)).join('-');
    expect(names('G', 'en')).toBe('G-B-D');
    expect(names('C', 'en')).toBe('C-E-G');
    expect(names('Am', 'es')).toBe('La-Do-Mi');
    expect(names('Em', 'en')).toBe('E-G-B');
    expect(names('D7', 'en')).toBe('D-F♯-A-C');
    expect(names('F', 'es')).toBe('Fa-La-Do');
    expect(names('Bm', 'en')).toBe('B-D-F♯');
    for (const n of Object.keys(D.GUITAR_CHORDS)) {
      const t = E.chordTones(n);
      expect(t.length, n).toBeGreaterThanOrEqual(3);
      expect(t[1] - t[0], n + ': a third above the root').toBe(/m7?$/.test(n) ? 3 : 4);
      expect(t[0] >= 60 && t[t.length - 1] <= 83, n + ': on the two octaves drawn').toBe(true);
    }
    expect(E.chordTones('nope')).toBe(null);
  });

  test('the daily session never includes the guitar games (a kid’s day plan is unchanged)', () => {
    expect(E.NO_DAILY.sort()).toEqual(['gchange', 'strum']);
    for (const tier of E.TIERS) for (let d = 1; d <= 28; d++) {
      const plan = E.dailyPlan('2026-12-' + String(d).padStart(2, '0'), tier).map(x => x.game);
      expect(plan.includes('strum') || plan.includes('gchange')).toBe(false);
    }
  });

  test('the guitar pictures: a guitar with six strings, a keyboard with the chord marked, and texts in both languages', () => {
    const g = Art.guitar(200);
    expect((g.match(/class="or-gstr"/g) || []).length).toBe(6);
    const k = Art.keys(E.chordTones('G'), { label: 'G' });
    expect((k.match(/<circle /g) || []).length).toBe(3);
    expect(k).toContain('aria-label="G"');
    for (const s of D.STRUMS) if (s.song) expect(s.song.length).toBe(2);
    expect(RESTRICTED.test(fs.readFileSync(path.join(ROOT, 'guitar-jam.html'), 'utf8'))).toBe(false);
  });
});
