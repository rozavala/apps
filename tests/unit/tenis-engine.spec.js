// @ts-check
// js/tenis-engine.js: the maths of the family doubles tournament (Tenis on
// apps.rozavala.com). Categories from age, balanced pairs, snake-seeded
// groups, the one-court schedule, standings and the knockout. Plain Node:
// no page. Every player is invented.
const { test, expect } = require('@playwright/test');
const E = require('../../js/tenis-engine.js');

const S = { first: '2026-12-27', last: '2027-01-01', minKidAge: 4, adultAge: 18 };
const WINDOWS = [{ from: '10:00', to: '13:30' }, { from: '17:00', to: '20:30' }];
const SETTINGS = { first: S.first, last: S.last, courts: 1, finalsDays: 1, windows: WINDOWS, cats: { adult: { minutes: 45, third: false }, kid: { minutes: 25, third: true } } };

test.describe('category and age', () => {
  test('age on the first day decides: kids from 4, adults from 18', () => {
    expect(E.categoryOf({ m: 12, d: 27, y: 2022 }, null, S)).toEqual({ cat: 'kid', age: 4, auto: true });
    expect(E.categoryOf({ m: 12, d: 28, y: 2022 }, null, S)).toEqual({ cat: 'young', age: 3, auto: true });
    expect(E.categoryOf({ m: 12, d: 27, y: 2008 }, null, S)).toEqual({ cat: 'adult', age: 18, auto: true });
    expect(E.categoryOf({ m: 12, d: 28, y: 2008 }, null, S)).toEqual({ cat: 'kid', age: 17, auto: true });
    expect(E.categoryOf({ m: 2, d: 29, y: 2016 }, null, S)).toEqual({ cat: 'kid', age: 10, auto: true });
    expect(E.categoryOf({ m: 6, d: 1, y: 1950 }, undefined, S).cat).toBe('adult');
  });
  test('no birth year: the organizer picks; the organizer\'s choice always wins', () => {
    expect(E.categoryOf({ m: 3, d: 4 }, null, S)).toEqual({ cat: 'unknown', age: null, auto: true });
    expect(E.categoryOf(null, null, S).cat).toBe('unknown');
    expect(E.categoryOf(null, 'adult', S)).toEqual({ cat: 'adult', age: null, auto: false });
    expect(E.categoryOf({ m: 12, d: 28, y: 2022 }, 'kid', S)).toEqual({ cat: 'kid', age: 3, auto: false });
    expect(E.categoryOf({ m: 1, d: 1, y: 1980 }, 'none', S).cat).toBe('none');
    // a different minimum age
    expect(E.categoryOf({ m: 12, d: 27, y: 2021 }, null, Object.assign({}, S, { minKidAge: 6 })).cat).toBe('young');
  });
  test('strength: the level for adults; the level plus a small age term for kids; no level counts as 3', () => {
    expect(E.strength(4, 40, 'adult')).toBe(4);
    expect(E.strength(null, 40, 'adult')).toBe(3);
    expect(E.strength(1, 4, 'kid')).toBe(1.6);
    expect(E.strength(3, 6, 'kid')).toBe(3.9);
    expect(E.strength(2, 11, 'kid')).toBe(3.65);
    expect(E.strength(5, 17, 'kid')).toBe(7.1);   // age counted up to 14
    expect(E.strength(2, 2, 'kid')).toBe(2.6);    // and from 4
  });
  test('days and times', () => {
    expect(E.days('2026-12-30', '2027-01-02')).toEqual(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']);
    expect(E.days('2027-01-02', '2026-12-30')).toEqual([]);
    expect(E.validDay('2026-02-30')).toBe(false);
    expect(E.toMin('17:05')).toBe(1025);
    expect(E.toMin('24:00')).toBeNull();
    expect(E.toTime(605)).toBe('10:05');
    // the court's clock: 2026-12-27 13:30 UTC is 10:30 in Chile (summer time, UTC-3)
    expect(E.localNow('America/Santiago', new Date('2026-12-27T13:30:00Z'))).toEqual({ day: '2026-12-27', min: 630 });
  });
});

test.describe('pairs', () => {
  const P = (id, s, parents) => ({ id, s, parents: parents || [] });
  test('strong with weak: the spread between the strongest and the weakest team is as small as it gets', () => {
    const r = E.makePairs([P('a', 5), P('b', 5), P('c', 4), P('d', 4), P('e', 2), P('f', 2), P('g', 1), P('h', 1)], { seed: 1 });
    expect(r.pairs).toHaveLength(4);
    expect(r.pairs.map(p => p.s)).toEqual([6, 6, 6, 6]);
    expect(r.spread).toBe(0);
    expect(r.left).toBeNull();
    expect(new Set(r.pairs.flatMap(p => p.p)).size).toBe(8);
  });
  test('uneven levels: no other pairing has a smaller spread', () => {
    const ps = [P('a', 5), P('b', 4.5), P('c', 4), P('d', 3), P('e', 2.2), P('f', 2), P('g', 1.3), P('h', 1)];
    const r = E.makePairs(ps, { seed: 'x' });
    // brute force every pairing of 8
    let best = Infinity;
    (function all(rest, sums) {
      if (!rest.length) { best = Math.min(best, Math.max(...sums) - Math.min(...sums)); return; }
      const [a, ...o] = rest;
      o.forEach((b, i) => all(o.filter((_, j) => j !== i), sums.concat(a.s + b.s)));
    })(ps, []);
    expect(r.spread).toBeCloseTo(best, 6);
  });
  test('an odd count leaves one player over: the best choice, or the one the organizer names', () => {
    const ps = [P('a', 5), P('b', 4), P('c', 3), P('d', 2), P('e', 1)];
    const r = E.makePairs(ps, { seed: 1 });
    expect(r.pairs).toHaveLength(2);
    expect(r.left).toBe('c');                     // a+e and b+d: 6 and 6
    expect(r.spread).toBe(0);
    const r2 = E.makePairs(ps, { seed: 1, left: 'a' });
    expect(r2.left).toBe('a');
    expect(r2.pairs.flatMap(p => p.p).sort()).toEqual(['b', 'c', 'd', 'e']);
    expect(E.makePairs([P('a', 3)], {}).left).toBe('a');
  });
  test('locked pairs stay as they are, and the rest balance around them', () => {
    const ps = [P('a', 5), P('b', 5), P('c', 3), P('d', 3), P('e', 1), P('f', 1)];
    const r = E.makePairs(ps, { seed: 2, locked: [['a', 'b']] });
    const locked = r.pairs.find(p => p.lock);
    expect(locked).toMatchObject({ p: ['a', 'b'], s: 10, lock: true });
    expect(r.pairs.filter(p => !p.lock).map(p => p.s).sort()).toEqual([4, 4]);
    // a locked pair naming someone who is not playing is dropped
    expect(E.makePairs(ps, { seed: 2, locked: [['a', 'zz']] }).pairs.some(p => p.lock)).toBe(false);
  });
  test('avoid siblings: they never share a pair when it can be helped, even at some cost in balance', () => {
    const ps = [P('a', 5, ['F1']), P('b', 1, ['F1', 'M1']), P('c', 4, ['F2']), P('d', 2, ['F2'])];
    const free = E.makePairs(ps, { seed: 3 });
    expect(free.spread).toBe(0);
    expect(free.sib).toBe(2);
    const avoid = E.makePairs(ps, { seed: 3, avoidSiblings: true });
    expect(avoid.sib).toBe(0);
    expect(avoid.spread).toBe(2);
    expect(avoid.pairs.every(p => !E.siblings(ps.find(x => x.id === p.p[0]), ps.find(x => x.id === p.p[1])))).toBe(true);
  });
  test('the same seed gives the same pairs; another seed may mix equal players differently', () => {
    const ps = 'abcdefghijkl'.split('').map((id, i) => P(id, 1 + (i % 3)));
    const a = E.makePairs(ps, { seed: 'one' }), b = E.makePairs(ps, { seed: 'one' });
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    const others = ['two', 'three', 'four', 'five'].map(seed => JSON.stringify(E.makePairs(ps, { seed }).pairs.map(p => p.p.slice().sort()).sort()));
    expect(others.some(o => o !== JSON.stringify(a.pairs.map(p => p.p.slice().sort()).sort()))).toBe(true);
    for (const seed of ['two', 'three']) expect(E.makePairs(ps, { seed }).spread).toBe(a.spread);
  });
});

test.describe('groups', () => {
  test('3 or 4 teams a group; 5 or fewer play one group', () => {
    expect(E.groupOptions(1)).toEqual([]);
    expect(E.groupOptions(2)).toEqual([1]);
    expect(E.groupOptions(5)).toEqual([1]);
    expect(E.groupOptions(6)).toEqual([2]);
    expect(E.groupOptions(7)).toEqual([2]);
    expect(E.groupOptions(8)).toEqual([2]);
    expect(E.groupOptions(9)).toEqual([3]);
    expect(E.groupOptions(12)).toEqual([3, 4]);
    expect(E.groupSizes(7, 2)).toEqual([4, 3]);
    expect(E.groupSizes(10, 3)).toEqual([4, 3, 3]);
  });
  test('snake seeding balances the groups by strength', () => {
    const teams = [8, 7, 6, 5, 4, 3, 2, 1].map((s, i) => ({ id: 'T' + (i + 1), s }));
    const g = E.makeGroups(teams, 2, 1);
    expect(g).toEqual([['T1', 'T4', 'T5', 'T8'], ['T2', 'T3', 'T6', 'T7']]);
    const sum = (ids) => ids.reduce((t, id) => t + teams.find(x => x.id === id).s, 0);
    expect(sum(g[0])).toBe(sum(g[1]));
    const g3 = E.makeGroups(teams.slice(0, 7), 2, 1);
    expect(g3.map(x => x.length)).toEqual([4, 3]);
    expect(g3.flat().sort()).toEqual(['T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7']);
  });
  test('round robin: every pair once, each team at most once a round', () => {
    for (const n of [3, 4, 5]) {
      const ids = Array.from({ length: n }, (_, i) => 'T' + i);
      const rounds = E.roundRobin(ids);
      const seen = new Set();
      for (const r of rounds) {
        const inRound = r.flat();
        expect(new Set(inRound).size).toBe(inRound.length);
        for (const [a, b] of r) seen.add([a, b].sort().join('-'));
      }
      expect(seen.size).toBe(n * (n - 1) / 2);
    }
  });
  test('the group count is the most play that fits the court time', () => {
    // 8 adult teams and 8 kid teams over six days on one court: two groups of 4 each
    expect(E.planGroups({ adult: 8, kid: 8 }, SETTINGS)).toMatchObject({ adult: 2, kid: 2, fits: true });
    // 12 teams with little time: four groups of 3 (fewer matches) rather than three of 4
    const short = Object.assign({}, SETTINGS, { last: '2026-12-29', windows: [{ from: '10:00', to: '12:30' }] });
    expect(E.planGroups({ adult: 12, kid: 0 }, short)).toMatchObject({ adult: 4 });
    expect(E.planGroups({ adult: 12, kid: 0 }, SETTINGS)).toMatchObject({ adult: 3, fits: true });
  });
});

// A whole category: teams with players, groups, matches.
function category(cat, nTeams, groups) {
  const P = E.PREFIX[cat];
  const teams = {}, ids = [];
  for (let i = 1; i <= nTeams; i++) { teams[P + i] = [cat + i + 'a', cat + i + 'b']; ids.push(P + i); }
  const g = E.makeGroups(ids.map((id, i) => ({ id, s: nTeams - i })), groups, 1);
  const ms = E.buildMatches(cat, g, cat === 'kid');
  for (const m of ms) if (m.t) m.players = m.t.flatMap(t => teams[t]);
  return { teams, groups: g, matches: ms };
}
function run(matches, extra) {
  return E.schedule(Object.assign({ days: E.days(SETTINGS.first, SETTINGS.last), windows: WINDOWS, courts: 1, finalsDays: 1, minutes: { adult: 45, kid: 25 }, matches }, extra || {}));
}

test.describe('the schedule', () => {
  const A = category('adult', 8, 2), K = category('kid', 8, 2);
  const all = A.matches.concat(K.matches);

  test('everything fits on one court: no two matches at once, all inside the windows, the knockout on the last day', () => {
    const r = run(all);
    expect(r.unplaced).toEqual([]);
    expect(Object.keys(r.placed)).toHaveLength(all.length);
    const len = (id) => (all.find(m => m.id === id).cat === 'kid' ? 25 : 45);
    const byDay = {};
    for (const [id, p] of Object.entries(r.placed)) {
      expect(p.court).toBe(1);
      const from = E.toMin(p.start), to = from + len(id);
      expect(WINDOWS.some(w => from >= E.toMin(w.from) && to <= E.toMin(w.to)), id).toBe(true);
      (byDay[p.day] = byDay[p.day] || []).push([from, to, id]);
    }
    for (const list of Object.values(byDay)) {
      list.sort((x, y) => x[0] - y[0]);
      for (let i = 1; i < list.length; i++) expect(list[i][0], list[i][2]).toBeGreaterThanOrEqual(list[i - 1][1]);
    }
    for (const m of all) {
      if (m.stage === 'group') expect(r.placed[m.id].day < '2027-01-01', m.id).toBe(true);
      else expect(r.placed[m.id].day, m.id).toBe('2027-01-01');
    }
    // the final after both semifinals; the semifinals in the morning, the finals in the evening window
    for (const P of ['A', 'N']) {
      const end = Math.max(...['s1', 's2'].map(s => E.toMin(r.placed[P + s].start)));
      expect(E.toMin(r.placed[P + 'f'].start)).toBeGreaterThan(end);
      expect(E.toMin(r.placed[P + 'f'].start)).toBeGreaterThanOrEqual(E.toMin('17:00'));
    }
    // spread over the group days: none is empty
    expect(new Set(all.filter(m => m.stage === 'group').map(m => r.placed[m.id].day)).size).toBe(5);
  });

  test('kids play first in each window', () => {
    const r = run(all);
    const byWin = {};
    for (const m of all) {
      const p = r.placed[m.id];
      const w = E.toMin(p.start) < E.toMin('17:00') ? 'am' : 'pm';
      (byWin[p.day + w] = byWin[p.day + w] || []).push([E.toMin(p.start), m.cat, m.stage]);
    }
    for (const list of Object.values(byWin)) {
      list.sort((x, y) => x[0] - y[0]);
      const cats = list.filter(x => x[2] === 'group' || x[2] === 'semi').map(x => x[1]);
      const firstAdult = cats.indexOf('adult');
      if (firstAdult >= 0) expect(cats.slice(firstAdult)).not.toContain('kid');
    }
  });

  test('a team does not play twice in a row, nor three times a day, when it can be helped', () => {
    const r = run(all);
    const plays = {};
    for (const m of all) {
      if (m.stage !== 'group') continue;
      const p = r.placed[m.id], len = m.cat === 'kid' ? 25 : 45;
      for (const t of m.t) (plays[t] = plays[t] || []).push({ day: p.day, from: E.toMin(p.start), to: E.toMin(p.start) + len });
    }
    for (const [t, list] of Object.entries(plays)) {
      const days = {};
      for (const x of list) (days[x.day] = days[x.day] || []).push(x);
      for (const d of Object.values(days)) {
        expect(d.length, t).toBeLessThanOrEqual(2);
        d.sort((x, y) => x.from - y.from);
        for (let i = 1; i < d.length; i++) expect(d[i].from - d[i - 1].to, t).toBeGreaterThanOrEqual(5);
      }
    }
  });

  test('nobody plays on a day they said they cannot', () => {
    const away = { adult1a: ['2026-12-27', '2026-12-28'], kid3b: ['2026-12-29'], kid5a: ['2026-12-27', '2026-12-28', '2026-12-29'] };
    const r = run(all, { away });
    expect(r.unplaced).toEqual([]);
    for (const m of all) {
      if (!m.players) continue;
      for (const p of m.players) expect((away[p] || []).includes(r.placed[m.id].day), m.id + ' ' + p).toBe(false);
    }
  });

  test('a player away on every group day: their matches do not fit, and it says so', () => {
    const away = { adult1a: E.days('2026-12-27', '2026-12-31') };
    const r = run(all, { away });
    const mine = A.matches.filter(m => m.players && m.players.includes('adult1a')).map(m => m.id);
    expect(r.unplaced.sort()).toEqual(mine.sort());
  });

  test('when it does not fit: how many matches, and shorter matches or more hours to suggest', () => {
    const r = run(all, { days: E.days('2026-12-27', '2026-12-28'), windows: [{ from: '10:00', to: '12:00' }] });
    expect(r.unplaced.length).toBeGreaterThan(0);
    expect(Object.keys(r.placed).length + r.unplaced.length).toBe(all.length);
    expect(r.need).toBe(12 * 45 + 3 * 45 + 12 * 25 + 4 * 25);
    expect(r.have).toBe(240);
    expect(r.suggest.minutes.adult).toBeLessThan(45);
    expect(r.suggest.minutes.kid).toBeLessThan(25);
    expect(r.suggest.extraPerDay).toBeGreaterThan(0);
    expect(r.suggest.extraPerDay % 15).toBe(0);
  });

  test('played and hand-placed matches keep their place; the rest go around them', () => {
    const fixed = all.map(m => m.id === 'Ag1m1' ? Object.assign({}, m, { day: '2026-12-27', start: '10:00', court: 1, fixed: true }) : m);
    const r = run(fixed);
    expect(r.placed.Ag1m1).toEqual({ day: '2026-12-27', start: '10:00', court: 1 });
    const clash = Object.entries(r.placed).filter(([id, p]) => id !== 'Ag1m1' && p.day === '2026-12-27' && E.toMin(p.start) < E.toMin('10:45'));
    expect(clash).toEqual([]);
  });

  test('two courts: two matches at once, never the same player twice at once', () => {
    const r = run(all, { courts: 2 });
    expect(r.unplaced).toEqual([]);
    expect(Object.values(r.placed).some(p => p.court === 2)).toBe(true);
    const at = {};
    for (const m of all) {
      if (!m.players) continue;
      const p = r.placed[m.id], len = m.cat === 'kid' ? 25 : 45;
      for (const pl of m.players) (at[pl] = at[pl] || []).push([p.day, E.toMin(p.start), E.toMin(p.start) + len]);
    }
    for (const list of Object.values(at)) {
      for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
        const [d1, a1, b1] = list[i], [d2, a2, b2] = list[j];
        expect(d1 === d2 && a1 < b2 && a2 < b1).toBe(false);
      }
    }
  });
});

test.describe('scores, standings and the knockout', () => {
  test('a score is games per set, with a winner', () => {
    expect(E.checkScore([[6, 4]])).toMatchObject({ ok: true, w: 1, g: [6, 4] });
    expect(E.checkScore([[6, 4], [3, 6], [7, 10]])).toMatchObject({ ok: true, w: 2, g: [16, 20], s: [1, 2] });
    for (const bad of [[], [[6, 6]], [[6, 4], [4, 6]], [[6]], [[6, -1]], [[6.5, 4]], [[31, 4]], 'x', [[6, 4], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4]]]) {
      expect(E.checkScore(/** @type {any} */ (bad)).ok, JSON.stringify(bad)).toBe(false);
    }
  });

  const M = (a, b, sets) => ({ t: [a, b], score: { sets } });
  test('standings: matches won, then game difference', () => {
    const rows = E.standings(['A', 'B', 'C', 'D'], [
      M('A', 'B', [[6, 1]]), M('C', 'D', [[6, 4]]), M('A', 'C', [[6, 4]]),
      M('B', 'D', [[6, 0]]), M('A', 'D', [[4, 6]]), M('B', 'C', [[3, 6]])
    ]);
    // A 2 wins (+5), C 2 wins (+0), B 1 win (-2), D 1 win (-3)
    expect(rows.map(r => r.team)).toEqual(['A', 'C', 'B', 'D']);
    expect(rows[0]).toMatchObject({ p: 3, w: 2, l: 1, gf: 16, ga: 11, diff: 5, pos: 1 });
  });
  test('two teams tied on wins and games: the one who won their match goes first', () => {
    const tied = E.standings(['A', 'B', 'C'], [M('A', 'B', [[4, 6]]), M('B', 'C', [[2, 6]]), M('A', 'C', [[6, 0]])]);
    // A: 1 win, +4; B: 1 win, 8-10 = -2; C: 1 win, 6-8 = -2. B and C are level, and C beat B
    expect(tied.map(r => r.team)).toEqual(['A', 'C', 'B']);
  });
  test('three teams tied: wins and game difference among them alone, then games won, then a stable order', () => {
    // A, B and C beat each other in a circle and all beat D: two wins each, +8 each overall
    const ms = [M('A', 'B', [[6, 0]]), M('B', 'C', [[6, 4]]), M('C', 'A', [[6, 4]]),
      M('A', 'D', [[6, 2]]), M('B', 'D', [[6, 0], [6, 0]]), M('C', 'D', [[6, 2], [6, 2]])];
    const rows = E.standings(['D', 'C', 'B', 'A'], ms);
    expect(rows.map(r => [r.team, r.w, r.diff])).toEqual([['A', 2, 8], ['C', 2, 8], ['B', 2, 8], ['D', 0, -24]]);
    // among the three alone: A +4, C 0, B -4
    // a perfect circle (all 6-4, all 6-0 against D): nothing separates them but the team id
    const circle = [M('A', 'B', [[6, 4]]), M('B', 'C', [[6, 4]]), M('C', 'A', [[6, 4]]), M('A', 'D', [[6, 0]]), M('B', 'D', [[6, 0]]), M('C', 'D', [[6, 0]])];
    expect(E.standings(['D', 'C', 'B', 'A'], circle).map(r => r.team)).toEqual(['A', 'B', 'C', 'D']);
  });

  test('the semifinals fill in when the groups finish; the final and 3rd place when the semifinals do', () => {
    const K = category('kid', 8, 2);
    let res = E.resolve(K.groups, K.matches);
    expect(res.teams.Ns1).toBeNull();
    expect(res.groupsDone).toBe(false);
    // every group match: the first-listed team wins 6-n where n is its group position
    const strength = (t) => 10 - Number(t.slice(1));
    for (const m of K.matches) if (m.stage === 'group') {
      const [a, b] = m.t;
      m.score = { sets: [strength(a) > strength(b) ? [6, 2] : [2, 6]] };
    }
    res = E.resolve(K.groups, K.matches);
    expect(res.groupsDone).toBe(true);
    const [g0, g1] = res.tables;
    expect(res.teams.Ns1).toEqual([g0[0].team, g1[1].team]);
    expect(res.teams.Ns2).toEqual([g1[0].team, g0[1].team]);
    expect(res.teams.Nf).toBeNull();
    const s1 = K.matches.find(m => m.id === 'Ns1'), s2 = K.matches.find(m => m.id === 'Ns2');
    s1.score = { sets: [[3, 6]] };   // the runner-up wins
    s2.score = { sets: [[6, 1]] };
    res = E.resolve(K.groups, K.matches);
    expect(res.teams.Nf).toEqual([g1[1].team, g1[0].team]);
    expect(res.teams.Nt).toEqual([g0[0].team, g0[1].team]);
  });

  test('one group: 1st v 4th and 2nd v 3rd; three teams: a final; two teams: just a final', () => {
    const one = E.buildMatches('adult', [['A1', 'A2', 'A3', 'A4']], false);
    expect(one.filter(m => m.stage === 'group')).toHaveLength(6);
    expect(one.find(m => m.id === 'As1').src).toEqual(['g0:1', 'g0:4']);
    expect(one.find(m => m.id === 'As2').src).toEqual(['g0:2', 'g0:3']);
    expect(one.some(m => m.stage === 'third')).toBe(false);
    const three = E.buildMatches('adult', [['A1', 'A2', 'A3']], true);
    expect(three.map(m => m.stage)).toEqual(['group', 'group', 'group', 'final']);
    expect(E.buildMatches('kid', [['N1', 'N2']], true)).toEqual([{ id: 'Nf', cat: 'kid', stage: 'final', t: ['N1', 'N2'] }]);
  });

  test('three groups: the winners and the best runner-up, never against their own group\'s winner', () => {
    const groups = [['A1', 'A4', 'A7'], ['A2', 'A5', 'A8'], ['A3', 'A6', 'A9']];
    const ms = E.buildMatches('adult', groups, false);
    expect(ms.find(m => m.id === 'As1').src).toEqual(['q:1', 'q:4']);
    // group 0: A1 beats A4 6-4 and A7 6-0, A4 beats A7 6-0; the others: the lower number wins 6-3
    for (const m of ms) if (m.stage === 'group') {
      const [a, b] = m.t, na = Number(a.slice(1)), nb = Number(b.slice(1));
      const win = m.g === 0 ? (m.t.includes('A4') && m.t.includes('A1') ? [6, 4] : [6, 0]) : [6, 3];
      m.score = { sets: [na < nb ? win : win.slice().reverse()] };
    }
    const res = E.resolve(groups, ms);
    // winners A1, A2, A3; the best runner-up is A4, from A1's group: it meets A2 instead
    expect(res.teams.As1).toEqual(['A1', 'A3']);
    expect(res.teams.As2).toEqual(['A2', 'A4']);
    expect([...res.teams.As1, ...res.teams.As2].sort()).toEqual(['A1', 'A2', 'A3', 'A4']);
  });
});

test.describe('today at the court', () => {
  const ms = [
    { id: 'a', cat: 'kid', day: '2026-12-28', start: '10:00', score: { sets: [[4, 1]] } },
    { id: 'b', cat: 'adult', day: '2026-12-28', start: '10:25' },
    { id: 'c', cat: 'adult', day: '2026-12-28', start: '17:00' },
    { id: 'd', cat: 'kid', day: '2026-12-29', start: '10:00' }
  ];
  const mins = { adult: 45, kid: 25 };
  test('today\'s matches in order, the next one not yet played', () => {
    expect(E.today(ms, { day: '2026-12-28', min: 9 * 60 }, mins)).toEqual({ list: [ms[0], ms[1], ms[2]], next: 'b' });
    // while b is being played it is still "next"; once its time is over, c
    expect(E.today(ms, { day: '2026-12-28', min: 10 * 60 + 40 }, mins).next).toBe('b');
    expect(E.today(ms, { day: '2026-12-28', min: 12 * 60 }, mins).next).toBe('c');
    // all over: the first one not played
    expect(E.today(ms, { day: '2026-12-28', min: 22 * 60 }, mins).next).toBe('b');
    expect(E.today(ms, { day: '2026-12-30', min: 0 }, mins)).toEqual({ list: [], next: null });
  });
  test('the next match from now on, any day', () => {
    expect(E.upcoming(ms, { day: '2026-12-27', min: 0 }, mins).id).toBe('b');
    expect(E.upcoming(ms, { day: '2026-12-28', min: 18 * 60 }, mins).id).toBe('d');
    expect(E.upcoming(ms, { day: '2027-01-02', min: 0 }, mins)).toBeNull();
  });
});
