/* ================================================================
   TENIS ENGINE — the maths of the family doubles tournament
   (js/tenis-engine.js)

   No DOM, no storage, no network: the family server
   (vps/family-tennis.js) runs it to make and check the draw, the
   schedule and the results, and the page (js/tenis.js) runs it to draw
   them, so both always agree. Plain functions of their inputs; anything
   random takes a seed, so the same seed gives the same draw.

   Categories (age on the tournament's first day, from the tree's
   birthday): adultAge or older = adults; minKidAge to adultAge - 1 =
   kids; younger = too young (not in the draw); no birth year = the
   organizer picks. An organizer's choice always wins.

   Strength of a player (to balance the pairs):
     adults: their level (1-5);
     kids:   level + KID_AGE_WEIGHT x age, age counted between 4 and 14.
             0.15 a year: an 11-year-old at level 2 (3.65) is about a
             6-year-old at level 3 (3.9) - years of growing count for
             something, but less than a level.
   A player with no level yet counts as level 3 (the page asks for one).
   A team's strength is the sum of its two players'.

   Pairs: the strongest free player with the weakest, then swaps between
   pairs while they lower the spread (strongest team minus weakest),
   then the sum of squared distances from the mean. Locked pairs stay as
   they are and count in the spread. "Avoid siblings" (two players with
   a parent in common in the tree) weighs more than any spread. With an
   odd count one player is left over: the one whose absence balances
   best (the one nearest the middle on a tie), or the one the organizer
   names.
   Groups: snake seeding by strength (1 2 3 3 2 1 ...), 3 or 4 teams a
   group (a category of 5 or fewer teams plays one group).
   Semifinals: one group - 1st v 4th, 2nd v 3rd; two groups - A1 v B2,
   B1 v A2; three - the winners and the best runner-up; four - the
   winners. Then the final, and a 3rd-place match if the settings ask.
   Standings: matches won, then game difference, then head-to-head
   (the match between two tied teams; for three or more, the wins and
   game difference among them alone), then games won.
   ================================================================ */
(function (root) {
  'use strict';

  var CATS = ['kid', 'adult'];          // kids first: they play early in each window
  var PREFIX = { adult: 'A', kid: 'N' };
  var KID_AGE_WEIGHT = 0.15;
  var NO_LEVEL = 3;
  var IN_ROW_GAP = 5;                   // minutes: a match that ends this close before another is "in a row"
  var MAX_PER_DAY = 2;                  // a team's matches in one day, while it can be helped

  // ---------------------------------------------------------------
  // Days and times
  // ---------------------------------------------------------------
  var DAY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
  var TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

  function dayNum(s) {
    var m = DAY_RE.exec(String(s || ''));
    if (!m) return null;
    var t = Date.UTC(+m[1], +m[2] - 1, +m[3]);
    var d = new Date(t);
    if (d.getUTCFullYear() !== +m[1] || d.getUTCMonth() !== +m[2] - 1 || d.getUTCDate() !== +m[3]) return null;
    return Math.round(t / 864e5);
  }
  function dayStr(n) { return new Date(n * 864e5).toISOString().slice(0, 10); }
  function validDay(s) { return dayNum(s) !== null; }
  function days(first, last) {
    var a = dayNum(first), b = dayNum(last), out = [];
    if (a === null || b === null || b < a) return out;
    for (var n = a; n <= b && out.length < 60; n++) out.push(dayStr(n));
    return out;
  }
  function toMin(t) { var m = TIME_RE.exec(String(t || '')); return m ? (+m[1]) * 60 + (+m[2]) : null; }
  function toTime(min) { var h = Math.floor(min / 60), m = min % 60; return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m; }

  // Today and the minute of the day in a time zone (the court's, America/Santiago).
  function localNow(tz, date) {
    var d = date || new Date();
    try {
      var parts = new Intl.DateTimeFormat('en-CA', { timeZone: tz || 'America/Santiago', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(d);
      var o = {};
      parts.forEach(function (p) { o[p.type] = p.value; });
      return { day: o.year + '-' + o.month + '-' + o.day, min: (+o.hour % 24) * 60 + (+o.minute) };
    } catch (e) {
      return { day: d.toISOString().slice(0, 10), min: d.getUTCHours() * 60 + d.getUTCMinutes() };
    }
  }

  // ---------------------------------------------------------------
  // Age and category
  // ---------------------------------------------------------------
  // Whole years on `day` ('YYYY-MM-DD'), or null without a birth year.
  function ageOn(b, day) {
    var m = DAY_RE.exec(String(day || ''));
    if (!b || typeof b.y !== 'number' || !m) return null;
    var y = +m[1], mo = +m[2], d = +m[3];
    var age = y - b.y;
    if (mo < b.m || (mo === b.m && d < b.d)) age--;
    return age >= 0 && age < 130 ? age : null;
  }

  /**
   * The category of a player: { cat, age, auto }.
   *   cat: 'adult' | 'kid' | 'young' (under the minimum age) | 'unknown' (no birth year) | 'none' (the organizer left them out)
   *   auto: true when it comes from the birthday, false when the organizer chose it.
   * @param {{m:number,d:number,y?:number}|null|undefined} birthday
   * @param {string|null|undefined} chosen  the organizer's 'adult' | 'kid' | 'none', or nothing
   * @param {{ first: string, minKidAge: number, adultAge: number }} s
   */
  function categoryOf(birthday, chosen, s) {
    var age = ageOn(birthday, s.first);
    if (chosen === 'adult' || chosen === 'kid' || chosen === 'none') return { cat: chosen, age: age, auto: false };
    if (age === null) return { cat: 'unknown', age: null, auto: true };
    if (age >= s.adultAge) return { cat: 'adult', age: age, auto: true };
    if (age >= s.minKidAge) return { cat: 'kid', age: age, auto: true };
    return { cat: 'young', age: age, auto: true };
  }

  function strength(level, age, cat) {
    var lv = level >= 1 && level <= 5 ? level : NO_LEVEL;
    if (cat !== 'kid') return lv;
    var a = typeof age === 'number' ? Math.max(4, Math.min(14, age)) : 8;
    return round2(lv + KID_AGE_WEIGHT * a);
  }
  function round2(x) { return Math.round(x * 100) / 100; }

  // ---------------------------------------------------------------
  // A seeded random generator (mulberry32)
  // ---------------------------------------------------------------
  function rng(seed) {
    var a = 0;
    var s = String(seed == null ? '' : seed);
    for (var i = 0; i < s.length; i++) a = (Math.imul(a ^ s.charCodeAt(i), 2654435761) + 0x9e3779b9) | 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ---------------------------------------------------------------
  // Pairs
  // ---------------------------------------------------------------
  function siblings(a, b) {
    if (!a || !b || !a.parents || !b.parents) return false;
    for (var i = 0; i < a.parents.length; i++) if (b.parents.indexOf(a.parents[i]) >= 0) return true;
    return false;
  }

  // Lower is better: siblings first, then the spread, then how far teams are from the mean.
  function pairCost(sums, sib) {
    if (!sums.length) return 0;
    var max = -Infinity, min = Infinity, tot = 0, i;
    for (i = 0; i < sums.length; i++) { if (sums[i] > max) max = sums[i]; if (sums[i] < min) min = sums[i]; tot += sums[i]; }
    var mean = tot / sums.length, sq = 0;
    for (i = 0; i < sums.length; i++) sq += (sums[i] - mean) * (sums[i] - mean);
    return sib * 1e6 + round2(max - min) * 1000 + sq;
  }

  /**
   * Balanced doubles pairs.
   * @param {Array<{id:string, s:number, parents?:string[]}>} players  everyone to pair (sitting-out players already left out)
   * @param {{ seed?: any, locked?: string[][], avoidSiblings?: boolean, left?: string|null }} [opts]
   *   locked: pairs to keep as they are; left: with an odd count, who is left over (else the best choice)
   * @returns {{ pairs: Array<{p:string[], s:number, lock:boolean, sib:boolean}>, left: string|null, spread: number, sib: number }}
   */
  function makePairs(players, opts) {
    opts = opts || {};
    var byId = {};
    players.forEach(function (p) { byId[p.id] = p; });
    var lockedPairs = [], used = {};
    (opts.locked || []).forEach(function (lp) {
      if (lp && lp.length === 2 && byId[lp[0]] && byId[lp[1]] && lp[0] !== lp[1] && !used[lp[0]] && !used[lp[1]]) {
        lockedPairs.push([lp[0], lp[1]]); used[lp[0]] = used[lp[1]] = true;
      }
    });
    var rand = rng(opts.seed);
    var free = players.filter(function (p) { return !used[p.id]; }).map(function (p) { return { p: p, k: rand() }; });
    free.sort(function (a, b) { return (b.p.s - a.p.s) || (a.k - b.k); });
    free = free.map(function (x) { return x.p; });
    var avoid = !!opts.avoidSiblings;
    var lockedSums = lockedPairs.map(function (lp) { return byId[lp[0]].s + byId[lp[1]].s; });
    var lockedSib = lockedPairs.filter(function (lp) { return siblings(byId[lp[0]], byId[lp[1]]); }).length;

    function solve(list) {
      var n = list.length, pairs = [];
      for (var i = 0; i < n / 2; i++) pairs.push([list[i], list[n - 1 - i]]);
      function cost() {
        var sums = lockedSums.slice(), sib = avoid ? lockedSib : 0;
        pairs.forEach(function (q) { sums.push(q[0].s + q[1].s); if (avoid && siblings(q[0], q[1])) sib++; });
        return pairCost(sums, sib);
      }
      var best = cost(), better = true, rounds = 0;
      while (better && rounds++ < 200) {
        better = false;
        for (var x = 0; x < pairs.length; x++) {
          for (var y = x + 1; y < pairs.length; y++) {
            for (var kind = 0; kind < 2; kind++) {
              var P = pairs[x], Q = pairs[y];
              var np = kind === 0 ? [[Q[0], P[1]], [P[0], Q[1]]] : [[Q[1], P[1]], [Q[0], P[0]]];
              pairs[x] = np[0]; pairs[y] = np[1];
              var c = cost();
              if (c < best - 1e-9) { best = c; better = true; }
              else { pairs[x] = P; pairs[y] = Q; }
            }
          }
        }
      }
      return { pairs: pairs, cost: best };
    }

    var left = null, out;
    if (free.length % 2 === 1) {
      // on equal balance, the one nearest the middle sits out (never the best or the weakest by default)
      var mid = free[(free.length - 1) / 2].s;
      var chosen = opts.left && free.some(function (p) { return p.id === opts.left; }) ? [opts.left]
        : free.map(function (p, i) { return { id: p.id, d: Math.abs(p.s - mid), i: i }; })
            .sort(function (a, b) { return (a.d - b.d) || (a.i - b.i); }).map(function (x) { return x.id; });
      var bestTry = null;
      chosen.forEach(function (id) {
        var r = solve(free.filter(function (p) { return p.id !== id; }));
        if (!bestTry || r.cost < bestTry.r.cost - 1e-9) bestTry = { id: id, r: r };
      });
      left = bestTry.id; out = bestTry.r;
    } else {
      out = solve(free);
    }
    var result = lockedPairs.map(function (lp) { return { p: lp.slice(), s: round2(byId[lp[0]].s + byId[lp[1]].s), lock: true, sib: siblings(byId[lp[0]], byId[lp[1]]) }; });
    out.pairs.forEach(function (q) {
      var a = q[0], b = q[1];
      if (b.s > a.s) { var t = a; a = b; b = t; }
      result.push({ p: [a.id, b.id], s: round2(a.s + b.s), lock: false, sib: siblings(a, b) });
    });
    result.sort(function (a, b) { return b.s - a.s; });
    return { pairs: result, left: left, spread: spreadOf(result.map(function (r) { return r.s; })), sib: result.filter(function (r) { return r.sib; }).length };
  }

  function spreadOf(sums) {
    if (sums.length < 2) return 0;
    return round2(Math.max.apply(null, sums) - Math.min.apply(null, sums));
  }

  // ---------------------------------------------------------------
  // Groups
  // ---------------------------------------------------------------
  // How many groups a category of n teams can have: 3 or 4 teams each, one group for 5 or fewer, at most 4 groups.
  function groupOptions(n) {
    if (n < 2) return [];
    if (n <= 5) return [1];
    var out = [];
    for (var g = Math.ceil(n / 4); g <= Math.floor(n / 3); g++) if (g <= 4) out.push(g);
    if (!out.length) out.push(Math.min(4, Math.ceil(n / 4)));
    return out;
  }
  function groupSizes(n, g) {
    var out = [], base = Math.floor(n / g), extra = n % g;
    for (var i = 0; i < g; i++) out.push(base + (i < extra ? 1 : 0));
    return out;
  }

  /**
   * Snake seeding: the strongest team in group 1, the next in group 2 ... then back.
   * @param {Array<{id:string, s:number}>} teams
   * @param {number} g
   * @returns {string[][]}
   */
  function makeGroups(teams, g, seed) {
    var rand = rng(seed);
    var list = teams.map(function (t) { return { t: t, k: rand() }; });
    list.sort(function (a, b) { return (b.t.s - a.t.s) || (a.k - b.k); });
    var sizes = groupSizes(list.length, g), groups = [];
    for (var i = 0; i < g; i++) groups.push([]);
    var gi = 0, dir = 1;
    list.forEach(function (x) {
      // skip a group that is full (sizes differ by one at most)
      var tries = 0;
      while (groups[gi].length >= sizes[gi] && tries++ < g * 2) { gi += dir; if (gi >= g) { gi = g - 1; dir = -1; } else if (gi < 0) { gi = 0; dir = 1; } }
      groups[gi].push(x.t.id);
      gi += dir;
      if (gi >= g) { gi = g - 1; dir = -1; } else if (gi < 0) { gi = 0; dir = 1; }
    });
    return groups;
  }

  // Round robin by the circle method: rounds of matches, each team at most once a round.
  function roundRobin(ids) {
    var list = ids.slice();
    if (list.length % 2) list.push(null);
    var n = list.length, rounds = [];
    for (var r = 0; r < n - 1; r++) {
      var round = [];
      for (var i = 0; i < n / 2; i++) {
        var a = list[i], b = list[n - 1 - i];
        if (a && b) round.push(r % 2 ? [b, a] : [a, b]);
      }
      rounds.push(round);
      list.splice(1, 0, list.pop());
    }
    return rounds;
  }

  function groupMatchCount(n, g) {
    return groupSizes(n, g).reduce(function (t, s) { return t + s * (s - 1) / 2; }, 0);
  }
  // Knockout matches for a category of n teams in g groups.
  function koCount(n, third) { return n < 2 ? 0 : n === 2 ? 1 : n === 3 ? 1 : 3 + (third ? 1 : 0); }

  /**
   * The group count for each category that fits the court time: the most matches that fit
   * (fewer, bigger groups mean more matches); when nothing fits, the fewest matches.
   * @param {{adult?:number, kid?:number}} teams  team counts
   * @param {any} settings
   */
  function planGroups(teams, settings) {
    var have = courtMinutes(settings);
    var opts = {};
    CATS.forEach(function (c) { opts[c] = teams[c] >= 2 ? (teams[c] === 2 ? [0] : groupOptions(teams[c])) : [0]; });
    var best = null;
    opts.kid.forEach(function (gk) {
      opts.adult.forEach(function (ga) {
        var need = { group: 0, ko: 0 }, count = 0;
        [['kid', gk], ['adult', ga]].forEach(function (x) {
          var c = x[0], g = x[1], n = teams[c] || 0, len = settings.cats[c].minutes;
          var gm = g ? groupMatchCount(n, g) : 0, km = koCount(n, settings.cats[c].third);
          need.group += gm * len; need.ko += km * len; count += gm + km;
        });
        var fits = need.group <= have.group && need.ko <= have.ko;
        var cand = { kid: gk, adult: ga, fits: fits, matches: count, need: need, have: have };
        if (!best || (fits && !best.fits) || (fits === best.fits && (fits ? count > best.matches : count < best.matches))) best = cand;
      });
    });
    return best;
  }

  // Court minutes on the group days and on the finals days.
  function courtMinutes(s) {
    var ds = days(s.first, s.last), split = splitDays(ds, s.finalsDays);
    var perDay = 0;
    (s.windows || []).forEach(function (w) { perDay += Math.max(0, toMin(w.to) - toMin(w.from)); });
    perDay *= Math.max(1, s.courts || 1);
    if (split.same) return { group: perDay * ds.length, ko: perDay * ds.length, perDay: perDay };
    return { group: perDay * split.group.length, ko: perDay * split.ko.length, perDay: perDay };
  }
  // The last finalsDays days are for the semifinals and finals (a one-day tournament shares its day).
  function splitDays(ds, finalsDays) {
    var f = Math.max(1, Math.min(finalsDays || 1, ds.length - 1));
    if (ds.length < 2) return { group: ds.slice(), ko: ds.slice(), same: true };
    return { group: ds.slice(0, ds.length - f), ko: ds.slice(ds.length - f), same: false };
  }

  // ---------------------------------------------------------------
  // The matches of a category
  // ---------------------------------------------------------------
  /**
   * Group matches and the knockout skeleton for a category.
   * @param {string} cat
   * @param {string[][]} groups  team ids by group
   * @param {boolean} third  a 3rd-place match
   */
  function buildMatches(cat, groups, third) {
    var P = PREFIX[cat], out = [];
    var teams = groups.reduce(function (t, g) { return t + g.length; }, 0);
    if (teams === 2 && groups.length === 1) {
      out.push({ id: P + 'f', cat: cat, stage: 'final', t: groups[0].slice() });
      return out;
    }
    groups.forEach(function (g, gi) {
      var k = 0;
      roundRobin(g).forEach(function (round, ri) {
        round.forEach(function (m) { out.push({ id: P + 'g' + (gi + 1) + 'm' + (++k), cat: cat, stage: 'group', g: gi, r: ri, t: m.slice() }); });
      });
    });
    if (teams < 3) return out;
    if (teams === 3) {
      out.push({ id: P + 'f', cat: cat, stage: 'final', src: ['g0:1', 'g0:2'] });
      return out;
    }
    var s1, s2;
    if (groups.length === 1) { s1 = ['g0:1', 'g0:4']; s2 = ['g0:2', 'g0:3']; }
    else if (groups.length === 2) { s1 = ['g0:1', 'g1:2']; s2 = ['g1:1', 'g0:2']; }
    else { s1 = ['q:1', 'q:4']; s2 = ['q:2', 'q:3']; }
    out.push({ id: P + 's1', cat: cat, stage: 'semi', src: s1 });
    out.push({ id: P + 's2', cat: cat, stage: 'semi', src: s2 });
    if (third) out.push({ id: P + 't', cat: cat, stage: 'third', src: ['l:' + P + 's1', 'l:' + P + 's2'] });
    out.push({ id: P + 'f', cat: cat, stage: 'final', src: ['w:' + P + 's1', 'w:' + P + 's2'] });
    return out;
  }

  // ---------------------------------------------------------------
  // Scores
  // ---------------------------------------------------------------
  /**
   * A score: games per set, [[6,4]] or [[6,4],[3,6],[10,8]].
   * @returns {{ ok: true, sets: number[][], w: 1|2, g: number[], s: number[] } | { ok: false, error: string }}
   */
  function checkScore(sets) {
    if (!Array.isArray(sets) || sets.length < 1 || sets.length > 5) return { ok: false, error: 'from 1 to 5 sets' };
    var won = [0, 0], games = [0, 0], clean = [];
    for (var i = 0; i < sets.length; i++) {
      var st = sets[i];
      if (!Array.isArray(st) || st.length !== 2) return { ok: false, error: 'a set is two numbers' };
      var a = st[0], b = st[1];
      if (!Number.isInteger(a) || !Number.isInteger(b) || a < 0 || b < 0 || a > 30 || b > 30) return { ok: false, error: 'games are whole numbers from 0 to 30' };
      if (a === b) return { ok: false, error: 'a set has a winner' };
      won[a > b ? 0 : 1]++; games[0] += a; games[1] += b; clean.push([a, b]);
    }
    if (won[0] === won[1]) return { ok: false, error: 'the match needs a winner' };
    return { ok: true, sets: clean, w: won[0] > won[1] ? 1 : 2, g: games, s: won };
  }

  // ---------------------------------------------------------------
  // Standings and the knockout
  // ---------------------------------------------------------------
  function tally(ids, matches) {
    var rows = {};
    ids.forEach(function (id) { rows[id] = { team: id, p: 0, w: 0, l: 0, gf: 0, ga: 0, diff: 0 }; });
    matches.forEach(function (m) {
      if (!m.score || !m.t || !rows[m.t[0]] || !rows[m.t[1]]) return;
      var sc = checkScore(m.score.sets);
      if (!sc.ok) return;
      var a = rows[m.t[0]], b = rows[m.t[1]];
      a.p++; b.p++;
      a.gf += sc.g[0]; a.ga += sc.g[1]; b.gf += sc.g[1]; b.ga += sc.g[0];
      if (sc.w === 1) { a.w++; b.l++; } else { b.w++; a.l++; }
    });
    ids.forEach(function (id) { rows[id].diff = rows[id].gf - rows[id].ga; });
    return rows;
  }

  /**
   * A group's table, best first.
   * @param {string[]} ids  the group's teams
   * @param {any[]} matches  its matches ({ t:[a,b], score:{ sets } })
   */
  function standings(ids, matches) {
    var rows = tally(ids, matches);
    var list = ids.map(function (id) { return rows[id]; });
    list.sort(function (a, b) { return (b.w - a.w) || (b.diff - a.diff); });
    // head-to-head inside each block tied on wins and game difference
    var out = [], i = 0;
    while (i < list.length) {
      var j = i + 1;
      while (j < list.length && list[j].w === list[i].w && list[j].diff === list[i].diff) j++;
      var block = list.slice(i, j);
      if (block.length > 1) block = headToHead(block, matches);
      out = out.concat(block);
      i = j;
    }
    out.forEach(function (r, k) { r.pos = k + 1; });
    return out;
  }
  function headToHead(block, matches) {
    var ids = block.map(function (r) { return r.team; });
    var inside = matches.filter(function (m) { return m.t && ids.indexOf(m.t[0]) >= 0 && ids.indexOf(m.t[1]) >= 0; });
    var mini = tally(ids, inside);
    return block.slice().sort(function (a, b) {
      return (mini[b.team].w - mini[a.team].w) || (mini[b.team].diff - mini[a.team].diff) || (b.gf - a.gf) || (a.team < b.team ? -1 : a.team > b.team ? 1 : 0);
    });
  }

  // Is every match of these done?
  function allDone(list) { return list.length > 0 && list.every(function (m) { return m.score && checkScore(m.score.sets).ok; }); }

  // Ranking of the qualifiers across groups of different sizes (three or four groups).
  function qualifiers(tables) {
    var winners = [], seconds = [];
    tables.forEach(function (rows, gi) {
      if (rows[0]) winners.push({ team: rows[0].team, g: gi, r: rows[0] });
      if (rows[1]) seconds.push({ team: rows[1].team, g: gi, r: rows[1] });
    });
    function rate(x) { var p = Math.max(1, x.r.p); return [x.r.w / p, x.r.diff / p, x.r.gf / p]; }
    function cmp(a, b) { var ra = rate(a), rb = rate(b); return (rb[0] - ra[0]) || (rb[1] - ra[1]) || (rb[2] - ra[2]) || (a.team < b.team ? -1 : 1); }
    winners.sort(cmp); seconds.sort(cmp);
    var q = winners.slice(0, 4);
    if (q.length < 4) q = q.concat(seconds.slice(0, 4 - q.length));
    // the best runner-up does not meet its own group's winner in the semifinal if it can be helped
    if (q.length === 4 && q[3].g === q[0].g) { var t = q[2]; q[2] = q[3]; q[3] = t; }
    return q.map(function (x) { return x.team; });
  }

  /**
   * Everything the results decide, for one category.
   * @param {string[][]} groups
   * @param {any[]} matches  this category's matches (with score where played)
   * @returns {{ tables: any[][], teams: Object<string,string[]|null>, groupsDone: boolean }}
   *   teams: match id -> its two teams once they are known (null while not)
   */
  function resolve(groups, matches) {
    var byGroup = groups.map(function () { return []; });
    matches.forEach(function (m) { if (m.stage === 'group' && byGroup[m.g]) byGroup[m.g].push(m); });
    var tables = groups.map(function (ids, gi) { return standings(ids, byGroup[gi]); });
    var groupDone = byGroup.map(allDone);
    var allGroups = groupDone.length > 0 && groupDone.every(Boolean);
    var q = allGroups && groups.length >= 3 ? qualifiers(tables) : null;
    var teams = {}, byId = {};
    matches.forEach(function (m) { byId[m.id] = m; });
    function src(s) {
      var r = /^g(\d+):(\d+)$/.exec(s);
      if (r) { var gi = +r[1], pos = +r[2]; return groupDone[gi] && tables[gi][pos - 1] ? tables[gi][pos - 1].team : null; }
      r = /^q:(\d+)$/.exec(s);
      if (r) return q && q[+r[1] - 1] ? q[+r[1] - 1] : null;
      r = /^([wl]):(.+)$/.exec(s);
      if (r) {
        var m = byId[r[2]], t = m ? teamsOf(m) : null;
        if (!t || !m.score) return null;
        var sc = checkScore(m.score.sets);
        if (!sc.ok) return null;
        var winner = t[sc.w - 1], loser = t[2 - sc.w];
        return r[1] === 'w' ? winner : loser;
      }
      return null;
    }
    function teamsOf(m) {
      if (m.t) return m.t;
      if (teams[m.id] !== undefined) return teams[m.id];
      var a = src(m.src[0]), b = src(m.src[1]);
      teams[m.id] = a && b ? [a, b] : null;
      return teams[m.id];
    }
    matches.forEach(function (m) { teams[m.id] = teamsOf(m); });
    return { tables: tables, teams: teams, groupsDone: allGroups };
  }

  // ---------------------------------------------------------------
  // The schedule: one or more courts, the daily windows, both categories
  // ---------------------------------------------------------------
  /**
   * Places every match without a fixed time.
   * @param {{
   *   days: string[], windows: {from:string,to:string}[], courts: number, finalsDays: number,
   *   minutes: {adult:number, kid:number},
   *   matches: Array<{ id:string, cat:string, stage:string, g?:number, r?:number, players?:string[], day?:string|null, start?:string|null, court?:number, fixed?:boolean }>,
   *   away?: Object<string, string[]>   player id -> days they cannot play
   * }} input
   * @returns {{ placed: Object<string,{day:string,start:string,court:number}>, unplaced: string[], need: number, have: number, suggest: any }}
   */
  function schedule(input) {
    var ds = input.days || [], W = (input.windows || []).map(function (w) { return { from: toMin(w.from), to: toMin(w.to) }; }).filter(function (w) { return w.from !== null && w.to !== null && w.to > w.from; });
    W.sort(function (a, b) { return a.from - b.from; });
    var courts = Math.max(1, input.courts | 0 || 1);
    var split = splitDays(ds, input.finalsDays);
    var len = function (m) { return input.minutes[m.cat] || 30; };
    var away = input.away || {};
    var busy = {};       // day -> court -> [[from,to]]
    var plays = {};      // player -> [{day, from, to}]
    var placed = {};
    function slots(day, c) { busy[day] = busy[day] || {}; busy[day][c] = busy[day][c] || []; return busy[day][c]; }
    function book(m, day, from, c) {
      var to = from + len(m);
      slots(day, c).push([from, to]);
      (m.players || []).forEach(function (p) { (plays[p] = plays[p] || []).push({ day: day, from: from, to: to }); });
      placed[m.id] = { day: day, start: toTime(from), court: c };
    }
    // fixed matches (played, or moved by hand) keep their place
    var todo = [];
    (input.matches || []).forEach(function (m) {
      var st = toMin(m.start);
      if (m.fixed && m.day && ds.indexOf(m.day) >= 0 && st !== null) book(m, m.day, st, m.court || 1);
      else todo.push(m);
    });
    // the earliest start in a window on any court, at or after `after`
    function fit(day, w, L, after) {
      var best = null;
      for (var c = 1; c <= courts; c++) {
        var b = slots(day, c).slice().sort(function (x, y) { return x[0] - y[0]; });
        var t = Math.max(w.from, after || 0);
        for (var i = 0; i < b.length; i++) {
          if (b[i][1] <= t) continue;
          if (b[i][0] >= t + L) break;
          t = Math.max(t, b[i][1]);
        }
        if (t + L <= w.to && (!best || t < best.t)) best = { t: t, c: c };
      }
      return best;
    }
    function canPlay(m, day, from, strict) {
      var L = len(m), ps = m.players || [];
      for (var i = 0; i < ps.length; i++) {
        if (away[ps[i]] && away[ps[i]].indexOf(day) >= 0) return false;
        var mine = (plays[ps[i]] || []).filter(function (x) { return x.day === day; });
        for (var j = 0; j < mine.length; j++) {
          if (mine[j].from < from + L && from < mine[j].to) return false;               // the same person twice at once
          if (strict && from >= mine[j].to && from - mine[j].to < IN_ROW_GAP) return false;  // twice in a row
          if (strict && mine[j].from >= from + L && mine[j].from - (from + L) < IN_ROW_GAP) return false;
        }
        if (strict && mine.length >= MAX_PER_DAY) return false;
      }
      return true;
    }

    var group = todo.filter(function (m) { return m.stage === 'group'; });
    group.sort(function (a, b) { return (a.r - b.r) || (CATS.indexOf(a.cat) - CATS.indexOf(b.cat)) || (a.g - b.g) || (a.id < b.id ? -1 : 1); });
    var ko = todo.filter(function (m) { return m.stage !== 'group'; });
    var gDays = split.group;

    // 1. group matches, spread evenly over the group days; kids first in each window
    // day i gets floor(n / days) matches of a category, the first n % days days one more
    var count = {};
    CATS.forEach(function (c) { count[c] = group.filter(function (m) { return m.cat === c; }).length; });
    function dayQuota(c, i) { var D = Math.max(1, gDays.length); return Math.floor(count[c] / D) + (i < count[c] % D ? 1 : 0); }
    var left = group.slice();
    // Takes up to `max` matches of category c from `list` into a window, each at the earliest free
    // time. First a match where nobody plays twice in a row or more than MAX_PER_DAY times that day;
    // with `relax`, then any match its players can play.
    function placeFrom(list, day, w, c, relax, max) {
      var n = 0;
      while (n < max) {
        var pick = null, at = null;
        for (var pass = 0; pass < (relax ? 2 : 1) && !pick; pass++) {
          for (var i = 0; i < list.length; i++) {
            var m = list[i];
            if (m.cat !== c) continue;
            var f = fit(day, w, len(m), 0);
            if (!f || !canPlay(m, day, f.t, pass === 0)) continue;
            pick = m; at = f; break;
          }
        }
        if (!pick) break;
        book(pick, day, at.t, at.c);
        list.splice(list.indexOf(pick), 1);
        n++;
      }
      return n;
    }
    gDays.forEach(function (day, di) {
      var dayCount = { kid: 0, adult: 0 };
      W.forEach(function (w, wi) {
        CATS.forEach(function (c) {
          var q = dayQuota(c, di), roomDay = q - dayCount[c];
          var roomWin = wi === W.length - 1 ? roomDay : Math.min(Math.ceil(q / W.length), roomDay);
          if (roomWin > 0) dayCount[c] += placeFrom(left, day, w, c, false, roomWin);
        });
      });
    });
    // anything left: wherever it fits, earliest first
    if (left.length) {
      gDays.forEach(function (day) {
        W.forEach(function (w) { CATS.forEach(function (c) { placeFrom(left, day, w, c, true, Infinity); }); });
      });
    }

    // 2. semifinals on the first finals day, then the 3rd-place match and the final as late as they go
    var kDays = split.ko;
    var byId = {};
    (input.matches || []).forEach(function (m) { byId[m.id] = m; });
    function lastEnd(day, cat) {
      var end = 0;
      Object.keys(placed).forEach(function (id) {
        var mm = byId[id];
        if (mm && mm.cat === cat && mm.stage === 'group' && placed[id].day === day) end = Math.max(end, toMin(placed[id].start) + len(mm));
      });
      return end;
    }
    function placeKo(m, notBefore, late) {
      var dl = late ? kDays.slice().reverse() : kDays, wl = late ? W.slice().reverse() : W;
      for (var di = 0; di < dl.length; di++) {
        var day = dl[di];
        if (notBefore && day < notBefore.day) continue;
        for (var wi = 0; wi < wl.length; wi++) {
          var after = notBefore && notBefore.day === day ? notBefore.min : 0;
          if (split.same) after = Math.max(after, lastEnd(day, m.cat));
          var f = fit(day, wl[wi], len(m), after);
          if (f) { book(m, day, f.t, f.c); return true; }
        }
      }
      return false;
    }
    var semiEnd = {};
    function noteSemi(m) {
      var e = { day: placed[m.id].day, min: toMin(placed[m.id].start) + len(m) };
      var cur = semiEnd[m.cat];
      if (!cur || e.day > cur.day || (e.day === cur.day && e.min > cur.min)) semiEnd[m.cat] = e;
    }
    (input.matches || []).forEach(function (m) { if (m.stage === 'semi' && placed[m.id]) noteSemi(m); });
    var unplaced = left.map(function (m) { return m.id; });
    var semis = ko.filter(function (m) { return m.stage === 'semi'; });
    semis.sort(function (a, b) { return (CATS.indexOf(a.cat) - CATS.indexOf(b.cat)) || (a.id < b.id ? -1 : 1); });
    semis.forEach(function (m) { if (placeKo(m, null, false)) noteSemi(m); else unplaced.push(m.id); });
    var finals = ko.filter(function (m) { return m.stage !== 'semi'; });
    finals.sort(function (a, b) { return (CATS.indexOf(a.cat) - CATS.indexOf(b.cat)) || ((a.stage === 'third' ? 0 : 1) - (b.stage === 'third' ? 0 : 1)); });
    finals.forEach(function (m) { if (!placeKo(m, semiEnd[m.cat] || null, true)) unplaced.push(m.id); });

    // 3. what did not fit, and what would help
    var have = courtMinutes({ first: ds[0], last: ds[ds.length - 1], windows: input.windows, courts: courts, finalsDays: input.finalsDays });
    var need = 0;
    (input.matches || []).forEach(function (m) { need += len(m); });
    var total = split.same ? have.group : have.group + have.ko;
    var suggest = null;
    if (unplaced.length) {
      var ratio = total > 0 ? Math.min(1, total / Math.max(1, need)) : 0;
      var shorter = {};
      CATS.forEach(function (c) { shorter[c] = Math.max(10, Math.floor((input.minutes[c] || 30) * ratio * 0.95 / 5) * 5); });
      var missing = 0;
      unplaced.forEach(function (id) { var mm = (input.matches || []).filter(function (x) { return x.id === id; })[0]; if (mm) missing += len(mm); });
      var perDay = Math.ceil(missing / Math.max(1, ds.length) / 15) * 15;
      suggest = { minutes: shorter, extraPerDay: perDay, missing: missing };
    }
    return { placed: placed, unplaced: unplaced, need: need, have: total, suggest: suggest };
  }

  // ---------------------------------------------------------------
  // Today at the court
  // ---------------------------------------------------------------
  /**
   * Today's matches in order, and the next one: the first not yet played whose end is still ahead
   * (else the first not yet played).
   * @param {any[]} matches  { id, day, start, cat, score? }
   * @param {{day:string, min:number}} now
   * @param {{adult:number, kid:number}} minutes
   */
  function today(matches, now, minutes) {
    var list = matches.filter(function (m) { return m.day === now.day && toMin(m.start) !== null; });
    list.sort(function (a, b) { return (toMin(a.start) - toMin(b.start)) || ((a.court || 1) - (b.court || 1)); });
    var next = null;
    for (var i = 0; i < list.length && !next; i++) {
      if (!list[i].score && toMin(list[i].start) + (minutes[list[i].cat] || 30) > now.min) next = list[i];
    }
    if (!next) for (var j = 0; j < list.length && !next; j++) if (!list[j].score) next = list[j];
    return { list: list, next: next ? next.id : null };
  }
  // The first match not played from now on, on any day.
  function upcoming(matches, now, minutes) {
    var list = matches.filter(function (m) { return m.day && toMin(m.start) !== null && !m.score; });
    list.sort(function (a, b) { return (a.day < b.day ? -1 : a.day > b.day ? 1 : 0) || (toMin(a.start) - toMin(b.start)); });
    for (var i = 0; i < list.length; i++) {
      var m = list[i];
      if (m.day > now.day || (m.day === now.day && toMin(m.start) + (minutes[m.cat] || 30) > now.min)) return m;
    }
    return null;
  }

  var api = {
    CATS: CATS, PREFIX: PREFIX, KID_AGE_WEIGHT: KID_AGE_WEIGHT, NO_LEVEL: NO_LEVEL,
    dayNum: dayNum, dayStr: dayStr, validDay: validDay, days: days, toMin: toMin, toTime: toTime, localNow: localNow,
    ageOn: ageOn, categoryOf: categoryOf, strength: strength, rng: rng, siblings: siblings,
    makePairs: makePairs, spreadOf: spreadOf,
    groupOptions: groupOptions, groupSizes: groupSizes, makeGroups: makeGroups, roundRobin: roundRobin,
    groupMatchCount: groupMatchCount, koCount: koCount, planGroups: planGroups, courtMinutes: courtMinutes, splitDays: splitDays,
    buildMatches: buildMatches, checkScore: checkScore, standings: standings, resolve: resolve,
    schedule: schedule, today: today, upcoming: upcoming
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.TenisEngine = api;
})(this);
