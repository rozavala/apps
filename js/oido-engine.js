/* ================================================================
   OÍDO Y RITMO — engine (js/oido-engine.js)
   Everything that can be checked without a browser: rhythm patterns
   for each age, scoring a kid's taps against a rhythm, the pitch
   questions (high/low, same/different, up/down, intervals, chords),
   melodies to echo, round stars, the daily session and its streak.

   Times are in beats (a quarter note = 1). MIDI note numbers for
   pitches (60 = middle C, C4).
   ================================================================ */

var OidoEngine = (function (D) {
  'use strict';

  var TIERS = ['beginner', 'intermediate', 'advanced', 'expert'];
  function tierIdx(t) { var i = TIERS.indexOf(t); return i < 0 ? 1 : i; }

  // ---------------------------------------------------------------
  // Random numbers (seeded, so a round and the daily session repeat)
  // ---------------------------------------------------------------
  function rng(seed) {
    var a = (seed >>> 0) || 1;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function pick(r, arr) { return arr[Math.floor(r() * arr.length) % arr.length]; }
  function shuffle(r, arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function hashStr(s) {
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }

  // ---------------------------------------------------------------
  // Rhythm
  // ---------------------------------------------------------------
  // Note values. syl: the counting syllables used in many music classes
  // (ta = quarter, ti-ti = two eighths, ta-a = half), the same words in
  // Spanish and English classrooms.
  var TOK = {
    w:  { d: 4,   rest: false, syl: 'ta-a-a-a' },
    hd: { d: 3,   rest: false, syl: 'ta-a-a' },
    h:  { d: 2,   rest: false, syl: 'ta-a' },
    qd: { d: 1.5, rest: false, syl: 'ta-i' },
    q:  { d: 1,   rest: false, syl: 'ta' },
    e:  { d: 0.5, rest: false, syl: 'ti' },
    Rh: { d: 2,   rest: true,  syl: '' },
    Rq: { d: 1,   rest: true,  syl: 'sh' },
    Re: { d: 0.5, rest: true,  syl: '' }
  };
  // Cells: the pieces a pattern is built from. at: beats in the bar the
  // cell may start on (a half-bar cell starts on beat 1 or 3).
  var CELLS = {
    q:   { toks: ['q'], beats: 1 },
    h:   { toks: ['h'], beats: 2, at: [0, 2] },
    ee:  { toks: ['e', 'e'], beats: 1, beam: true },
    Rq:  { toks: ['Rq'], beats: 1, rest: true },
    qde: { toks: ['qd', 'e'], beats: 2, at: [0, 2] },
    hd:  { toks: ['hd'], beats: 3, at: [0] },
    eqe: { toks: ['e', 'q', 'e'], beats: 2, at: [0, 2] },
    Ree: { toks: ['Re', 'e'], beats: 1 },
    Rh:  { toks: ['Rh'], beats: 2, at: [0, 2], rest: true }
  };
  // Per age: which cells (with weights), how many bars, the tempo, the
  // cells that make a pattern "new" for this age (one must appear), and
  // how forgiving the timing is (tol: beats either side of the note,
  // scales: tempo stretch allowed, shift: how late a kid may start,
  // extra: stray taps forgiven; none, since an extra tap inside a half
  // note is a different rhythm. A finger bounce under 1/8 beat is
  // merged into one tap before scoring).
  var RHYTHM = {
    beginner:     { cells: { q: 5, h: 3, Rq: 1 }, bars: 1, bpm: 80, need: null,
                    tol: 0.45, scales: [0.75, 0.85, 1, 1.15, 1.3], shift: 2, extra: 0 },
    intermediate: { cells: { q: 4, h: 2, ee: 4, Rq: 2 }, bars: 1, bpm: 84, need: ['ee', 'Rq'],
                    tol: 0.3, scales: [0.85, 1, 1.15], shift: 1.5, extra: 0 },
    advanced:     { cells: { q: 3, h: 2, ee: 4, Rq: 2, qde: 3, hd: 1 }, bars: 2, bpm: 88, need: ['qde', 'hd'],
                    tol: 0.22, scales: [0.9, 1, 1.1], shift: 1, extra: 0 },
    expert:       { cells: { q: 3, h: 1, ee: 4, Rq: 2, qde: 3, eqe: 2, Ree: 2, Rh: 1, hd: 1 }, bars: 2, bpm: 92, need: ['eqe', 'Ree', 'qde'],
                    tol: 0.18, scales: [0.95, 1, 1.05], shift: 0.75, extra: 0 }
  };
  var BAR = 4;   // 4/4

  function rhythmCfg(tier) { return RHYTHM[tier] || RHYTHM.intermediate; }

  // A pattern from cell ids: tokens with start beats, onsets (sounding
  // notes only), total beats.
  function buildPattern(cellIds) {
    var toks = [], at = 0;
    cellIds.forEach(function (cid, ci) {
      var c = CELLS[cid];
      c.toks.forEach(function (tk, k) {
        var T = TOK[tk];
        var o = { t: tk, d: T.d, rest: T.rest, at: at, cell: ci, syl: T.syl };
        if (c.beam && tk === 'e') o.beam = k === 0 ? 'start' : 'end';
        toks.push(o);
        at += T.d;
      });
    });
    return {
      cells: cellIds.slice(), toks: toks, beats: at,
      onsets: toks.filter(function (t) { return !t.rest; }).map(function (t) { return t.at; })
    };
  }

  // A random pattern for this age. prev: a pattern to avoid repeating.
  function rhythmMake(tier, seed, prev) {
    var cfg = rhythmCfg(tier), r = rng(seed), ids = Object.keys(cfg.cells);
    var total = 0; ids.forEach(function (id) { total += cfg.cells[id]; });
    var prevKey = prev ? prev.cells.join(',') : '';
    for (var tries = 0; tries < 400; tries++) {
      var cells = [], ok = true;
      for (var bar = 0; bar < cfg.bars && ok; bar++) {
        var pos = 0;
        while (pos < BAR) {
          var cands = ids.filter(function (id) {
            var c = CELLS[id];
            if (pos + c.beats > BAR) return false;
            if (c.at && c.at.indexOf(pos) < 0) return false;
            if (cells.length === 0 && (c.rest || id === 'Ree')) return false;       // start on a sound
            if ((c.rest || id === 'Ree') && cells.length && CELLS[cells[cells.length - 1]].rest) return false;   // no two rests in a row
            return true;
          });
          if (!cands.length) { ok = false; break; }
          var x = r() * cands.reduce(function (s, id) { return s + cfg.cells[id]; }, 0), chosen = cands[0];
          for (var i = 0; i < cands.length; i++) { x -= cfg.cells[cands[i]]; if (x <= 0) { chosen = cands[i]; break; } }
          cells.push(chosen);
          pos += CELLS[chosen].beats;
        }
      }
      if (!ok) continue;
      if (CELLS[cells[cells.length - 1]].rest) continue;                          // end on a sound
      var p = buildPattern(cells);
      if (p.onsets.length < 3) continue;
      if (cfg.need && !cells.some(function (c) { return cfg.need.indexOf(c) >= 0; })) continue;
      if (tier === 'beginner' && cells.every(function (c) { return c === 'h'; }) && r() < 0.7) continue;
      if (p.cells.join(',') === prevKey) continue;
      return p;
    }
    return buildPattern(cfg.bars === 2 ? ['q', 'q', 'h', 'q', 'q', 'h'] : ['q', 'q', 'h']);
  }

  function minGap(onsets) {
    var g = Infinity;
    for (var i = 1; i < onsets.length; i++) g = Math.min(g, onsets[i] - onsets[i - 1]);
    return isFinite(g) ? g : 1;
  }

  // Match taps to the notes of a rhythm. Both in beats, from the first
  // beat of the rhythm (taps may be negative: a kid who came in early).
  // The match allows the whole rhythm to be shifted (a kid who starts a
  // bit late) and, for younger kids, stretched (a kid who taps it a bit
  // faster or slower); what matters is the shape of the rhythm.
  //   returns { notes: [{ at, tap, err, status: 'ok'|'early'|'late'|'miss' }],
  //             extra: [tap…], hits, misses, correct, perfect, scale, shift }
  function scoreRhythm(onsets, taps, tier) {
    var cfg = rhythmCfg(tier);
    taps = (taps || []).filter(function (t) { return typeof t === 'number' && isFinite(t); }).slice().sort(function (a, b) { return a - b; });
    // collapse double taps (a bounce of the finger, under 1/8 beat apart)
    var clean = [];
    taps.forEach(function (t) { if (!clean.length || t - clean[clean.length - 1] > 0.12) clean.push(t); });
    taps = clean;
    var tol = Math.min(cfg.tol, 0.45 * minGap(onsets));
    var best = null;

    function match(scale, shift) {
      // Monotone alignment (like comparing two strings): most notes
      // matched, then fewest stray taps, then the smallest timing error.
      var n = onsets.length, m = taps.length, w = tol * scale, i, j;
      var dp = [], how = [];
      for (i = 0; i <= n; i++) { dp.push(new Array(m + 1)); how.push(new Array(m + 1)); }
      for (i = 0; i <= n; i++) for (j = 0; j <= m; j++) {
        if (i === 0 && j === 0) { dp[0][0] = [0, 0]; continue; }
        var cands = [];
        if (i > 0) cands.push([dp[i - 1][j][0], dp[i - 1][j][1], 'skipNote']);
        if (j > 0) cands.push([dp[i][j - 1][0], dp[i][j - 1][1], 'skipTap']);
        if (i > 0 && j > 0) {
          var e = taps[j - 1] - (onsets[i - 1] * scale + shift);
          if (Math.abs(e) <= w) cands.push([dp[i - 1][j - 1][0] + 1, dp[i - 1][j - 1][1] + Math.abs(e), 'pair']);
        }
        var b = cands[0];
        for (var k = 1; k < cands.length; k++) {
          var c = cands[k];
          if (c[0] > b[0] || (c[0] === b[0] && c[1] < b[1])) b = c;
        }
        dp[i][j] = [b[0], b[1]]; how[i][j] = b[2];
      }
      var pairs = [];
      i = n; j = m;
      while (i > 0 || j > 0) {
        var hw = how[i][j];
        if (hw === 'pair') { pairs.unshift([i - 1, j - 1]); i--; j--; }
        else if (hw === 'skipNote') i--;
        else j--;
      }
      return { pairs: pairs, hits: dp[n][m][0], err: dp[n][m][1], scale: scale, shift: shift };
    }
    function better(a, b) {
      if (!b) return true;
      var ea = taps.length - a.hits, eb = taps.length - b.hits;
      if (a.hits !== b.hits) return a.hits > b.hits;
      if (ea !== eb) return ea < eb;
      if (Math.abs(a.err - b.err) > 1e-9) return a.err < b.err;
      return Math.abs(a.scale - 1) < Math.abs(b.scale - 1);
    }

    if (onsets.length && taps.length) {
      cfg.scales.forEach(function (s) {
        var shifts = [0];
        for (var ti = 0; ti < Math.min(3, taps.length); ti++) for (var oi = 0; oi < Math.min(2, onsets.length); oi++) shifts.push(taps[ti] - onsets[oi] * s);
        shifts.forEach(function (sh) {
          if (Math.abs(sh) > cfg.shift) return;
          var r1 = match(s, sh);
          if (r1.pairs.length) {
            // refine: the shift that centres the matched taps
            var mean = 0;
            r1.pairs.forEach(function (p) { mean += taps[p[1]] - onsets[p[0]] * s; });
            mean /= r1.pairs.length;
            if (Math.abs(mean) <= cfg.shift) { var r2 = match(s, mean); if (better(r2, r1)) r1 = r2; }
          }
          if (better(r1, best)) best = r1;
        });
      });
    }
    if (!best) best = { pairs: [], hits: 0, err: 0, scale: 1, shift: 0 };

    var usedTap = {}, byNote = {};
    best.pairs.forEach(function (p) { usedTap[p[1]] = 1; byNote[p[0]] = p[1]; });
    var notes = onsets.map(function (at, i) {
      if (!(i in byNote)) return { at: at, tap: null, err: null, status: 'miss' };
      var tap = taps[byNote[i]], err = (tap - (at * best.scale + best.shift)) / best.scale;
      var st = Math.abs(err) <= tol * 0.5 ? 'ok' : err < 0 ? 'early' : 'late';
      return { at: at, tap: tap, err: err, status: st };
    });
    var extra = taps.filter(function (t, j) { return !usedTap[j]; });
    var misses = notes.filter(function (n) { return n.status === 'miss'; }).length;
    var correct = onsets.length > 0 && misses === 0 && extra.length <= cfg.extra;
    return {
      notes: notes, extra: extra, taps: taps, hits: best.hits, misses: misses, tol: tol,
      correct: correct,
      perfect: correct && extra.length === 0 && notes.every(function (n) { return n.status === 'ok'; }),
      scale: best.scale, shift: best.shift
    };
  }

  // ---------------------------------------------------------------
  // Pitch questions
  // ---------------------------------------------------------------
  var C_MAJOR = [0, 2, 4, 5, 7, 9, 11];
  function isWhite(m) { return C_MAJOR.indexOf(((m % 12) + 12) % 12) >= 0; }
  function whiteKeys(lo, hi) { var a = []; for (var m = lo; m <= hi; m++) if (isWhite(m)) a.push(m); return a; }
  function freq(m) { return 440 * Math.pow(2, (m - 69) / 12); }

  // Interval choices by age: number → the semitone sizes it may be.
  var INTERVAL_SETS = {
    intermediate: { 2: [2], 3: [4], 5: [7] },
    advanced:     { 2: [2], 3: [3, 4], 5: [7], 8: [12] },
    expert:       { 2: [1, 2], 3: [3, 4], 4: [5], 5: [7], 6: [8, 9], 8: [12] }
  };
  function intervalSet(tier) { return INTERVAL_SETS[tier] || (tierIdx(tier) === 0 ? INTERVAL_SETS.intermediate : INTERVAL_SETS.expert); }
  function intervalNumbers(tier) { return Object.keys(intervalSet(tier)).map(Number).sort(function (a, b) { return a - b; }); }
  // The interval number (2nd, 3rd…) a size in semitones is called by,
  // within an age's set.
  function intervalNumberOf(semis, tier) {
    var set = intervalSet(tier);
    for (var n in set) if (set[n].indexOf(semis) >= 0) return +n;
    return null;
  }
  function intervalMake(tier, r) {
    var set = intervalSet(tier), nums = intervalNumbers(tier);
    var n = pick(r, nums), semis = pick(r, set[n]);
    // a white-key root with the top note still comfortable to hear
    var roots = whiteKeys(55, 72).filter(function (m) { return m + semis <= 84; });
    var root = pick(r, roots);
    var harmonic = tier === 'expert' && r() < 0.35;
    return { n: n, semis: semis, notes: [root, root + semis], harmonic: harmonic };
  }

  // Spell the top note of an interval from a white-key root: the letter
  // n−1 steps up, and a sharp (+1) or flat (−1) when the size needs one.
  function spellInterval(root, n, semis) {
    var pc = ((root % 12) + 12) % 12, li = C_MAJOR.indexOf(pc);
    if (li < 0) return null;
    var tl = li + (n - 1), oct = Math.floor(root / 12) - 1 + Math.floor(tl / 7), letter = tl % 7;
    var naturalMidi = (oct + 1) * 12 + C_MAJOR[letter];
    var acc = root + semis - naturalMidi;
    return { letter: letter, oct: oct, acc: acc, midi: root + semis };
  }

  function chordMake(tier, r) {
    var minor = r() < 0.5, root = pick(r, whiteKeys(53, 67));
    var notes = [root, root + (minor ? 3 : 4), root + 7];
    return { quality: minor ? 'minor' : 'major', notes: notes, arpeggio: tierIdx(tier) <= 2 };
  }

  function highLowMake(tier, r) {
    var high = r() < 0.5;
    var notes = high ? [pick(r, whiteKeys(79, 88))] : [pick(r, whiteKeys(40, 50))];
    return { answer: high ? 'high' : 'low', notes: notes };
  }

  function sameMake(tier, r) {
    var ti = tierIdx(tier), len = [1, 3, 4, 5][ti];
    var pool = ti === 0 ? whiteKeys(55, 79) : whiteKeys(60, 74);
    var a = [];
    var start = pick(r, pool.slice(0, pool.length - 4));
    a.push(start);
    while (a.length < len) {
      var last = a[a.length - 1], i = pool.indexOf(last), step = pick(r, [-2, -1, 1, 1, 2]);
      var ni = Math.max(0, Math.min(pool.length - 1, i + step));
      if (pool[ni] === last) ni = Math.max(0, Math.min(pool.length - 1, i - step));
      a.push(pool[ni]);
    }
    var same = r() < 0.5, b = a.slice(), changed = -1;
    if (!same) {
      // beginner: a big change (a 4th or more); then smaller ones as kids grow
      var sizes = [[5, 7, 9], [3, 4, 5], [2, 3], [1, 2]][ti];
      changed = len === 1 ? 0 : 1 + Math.floor(r() * (len - 1));
      var d = pick(r, sizes) * (r() < 0.5 ? -1 : 1);
      if (b[changed] + d < 48 || b[changed] + d > 88) d = -d;
      b[changed] += d;
    }
    return { answer: same ? 'same' : 'diff', a: a, b: b, changed: changed };
  }

  function directionShapes(tier) {
    return tierIdx(tier) >= 2 ? ['up', 'down', 'hill', 'valley'] : ['up', 'down'];
  }
  function directionMake(tier, r) {
    var ti = tierIdx(tier), shape = pick(r, directionShapes(tier));
    var len = [2, 3, 4, 5][ti];
    var notes;
    if (ti === 0) {
      var lo = pick(r, whiteKeys(55, 64)), hi = lo + pick(r, [7, 8, 9, 12]);
      notes = shape === 'up' ? [lo, hi] : [hi, lo];
    } else {
      var scale = whiteKeys(55, 81);
      var steps = [];
      if (shape === 'up' || shape === 'down') { for (var i = 0; i < len - 1; i++) steps.push(shape === 'up' ? 1 : -1); }
      else {
        var turn = 1 + Math.floor(r() * (len - 2));            // the peak (or the dip) is inside the tune
        for (var k = 0; k < len - 1; k++) steps.push((k < turn) === (shape === 'hill') ? 1 : -1);
      }
      if (ti === 3) steps = steps.map(function (s) { return s * pick(r, [1, 1, 2]); });
      else if (ti === 1) steps = steps.map(function (s) { return s * pick(r, [1, 2]); });
      var pos = 0, minP = 0, maxP = 0;
      steps.forEach(function (s) { pos += s; minP = Math.min(minP, pos); maxP = Math.max(maxP, pos); });
      var startIdx = -minP + Math.floor(r() * Math.max(1, scale.length - (maxP - minP) - 1));
      notes = [scale[startIdx]];
      var idx = startIdx;
      steps.forEach(function (s) { idx += s; notes.push(scale[idx]); });
    }
    return { answer: shape, notes: notes };
  }
  // The shape a tune actually has (used to check the generator).
  function contour(notes) {
    var d = [];
    for (var i = 1; i < notes.length; i++) d.push(Math.sign(notes[i] - notes[i - 1]));
    if (d.every(function (x) { return x > 0; })) return 'up';
    if (d.every(function (x) { return x < 0; })) return 'down';
    var t = d.indexOf(d[0] > 0 ? -1 : 1);
    var rest = d.slice(t);
    if (d.slice(0, t).every(function (x) { return x === d[0]; }) && rest.every(function (x) { return x === rest[0]; }) && d.indexOf(0) < 0) return d[0] > 0 ? 'hill' : 'valley';
    return 'mixed';
  }

  // Melodies to echo on the keyboard (C4 to C5, the keys on screen and
  // the first position in a beginner piano book).
  var ECHO = {
    beginner:     { pool: [60, 64, 67], len: 2, leap: 7, repeat: false },
    intermediate: { pool: [60, 62, 64, 65, 67], len: 3, leap: 4, repeat: false },
    advanced:     { pool: whiteKeys(60, 72), len: 4, leap: 7, repeat: true },
    expert:       { pool: whiteKeys(60, 72), len: 5, leap: 7, repeat: true }
  };
  function echoCfg(tier) { return ECHO[tier] || ECHO.intermediate; }
  function echoMake(tier, r) {
    var cfg = echoCfg(tier);
    for (var tries = 0; tries < 200; tries++) {
      var a = [pick(r, tier === 'beginner' ? cfg.pool : cfg.pool.slice(0, Math.max(3, cfg.pool.length - 2)))];
      while (a.length < cfg.len) {
        var last = a[a.length - 1];
        var rep = cfg.repeat && r() < 0.2;          // a repeated note now and then, never two in a row
        if (a.length >= 2 && a[a.length - 2] === last) rep = false;
        var opts = cfg.pool.filter(function (m) { return Math.abs(m - last) <= cfg.leap && (rep ? m === last : m !== last); });
        a.push(pick(r, opts));
      }
      if (a.every(function (m) { return m === a[0]; })) continue;
      return { notes: a };
    }
    return { notes: cfg.pool.slice(0, cfg.len) };
  }
  // A kid's notes against the tune. A real piano may be played an
  // octave (or two) away from the screen keyboard: any whole-octave
  // shift of the whole tune counts.
  function echoCheck(target, played) {
    var res = target.map(function (m, i) { return { want: m, got: played[i] == null ? null : played[i], ok: false }; });
    if (played.length >= 1) {
      var shift = played[0] - target[0];
      var octs = [0];
      if (shift % 12 === 0) octs.push(shift);
      var bestN = -1, bestR = null;
      octs.forEach(function (o) {
        var r = res.map(function (x) { return { want: x.want, got: x.got, ok: x.got != null && x.got - o === x.want }; });
        var n = r.filter(function (x) { return x.ok; }).length;
        if (n > bestN) { bestN = n; bestR = r; }
      });
      res = bestR;
    }
    var right = res.filter(function (x) { return x.ok; }).length;
    return { notes: res, right: right, correct: right === target.length && played.length === target.length };
  }

  // ---------------------------------------------------------------
  // Guitar (from Guitar Jam): strum patterns and chord changes
  // ---------------------------------------------------------------
  // The chords a kid of this age meets in the guitar games.
  var GUITAR_BY_TIER = {
    intermediate: ['G', 'C', 'D', 'Em', 'Am'],
    advanced: ['G', 'C', 'D', 'Em', 'Am', 'A', 'E', 'Dm'],
    expert: ['G', 'C', 'D', 'Em', 'Am', 'A', 'E', 'Dm', 'F', 'Bm']
  };
  function guitarChords(tier) { return GUITAR_BY_TIER[tier] || (tierIdx(tier) === 0 ? GUITAR_BY_TIER.intermediate : GUITAR_BY_TIER.expert); }
  function strumsFor(tier) {
    var t = tier === 'beginner' ? 'intermediate' : tier;
    return D.STRUMS.filter(function (s) { return s.tiers.indexOf(t) >= 0; });
  }
  // A strum pattern as a rhythm: two bars of it, in beats (in 6/8 the
  // beat is the dotted quarter, three steps a beat). dirs: 'D' or 'U'
  // for each strum, in order.
  function strumPattern(def, bars) {
    var bpb = def.meter[0], sub = def.meter[1], onsets = [], dirs = [], steps = [];
    bars = bars || 2;
    for (var b = 0; b < bars; b++) {
      for (var i = 0; i < def.strum.length; i++) {
        var c = def.strum.charAt(i);
        steps.push(c);
        if (c === 'D' || c === 'U') { onsets.push(b * bpb + i / sub); dirs.push(c); }
      }
    }
    return { id: def.id, strum: def.strum, bpb: bpb, sub: sub, bars: bars, beats: bpb * bars, onsets: onsets, dirs: dirs, steps: steps, cells: [def.id] };
  }
  function strumMake(tier, r, prev) {
    var defs = strumsFor(tier), def = pick(r, defs);
    if (prev && defs.length > 1) for (var k = 0; k < 6 && def.id === prev.id; k++) def = pick(r, defs);
    var chord = pick(r, guitarChords(tier));
    var t = tier === 'beginner' ? 'intermediate' : tier;
    var bpm = def.meter[1] === 3 ? D.STRUM_BPM['2,3'] : (D.STRUM_BPM[t] || 80);
    return { pattern: strumPattern(def), chord: chord, bpm: bpm, song: def.song || null };
  }
  // The direction of the strum nearest a moment of the pattern (in beats).
  function strumDirAt(pattern, beat) {
    var best = 0, bd = Infinity;
    pattern.onsets.forEach(function (o, i) { var d = Math.abs(o - beat); if (d < bd) { bd = d; best = i; } });
    return pattern.dirs[best] || 'D';
  }

  function changeMake(tier, r) {
    if (tierIdx(tier) <= 1) {
      var a = pick(r, D.CHANGE_POOL), same = r() < 0.45;
      var b = same ? a : pick(r, D.CHANGE_POOL.filter(function (x) { return x !== a; }));
      return { a: a, b: b, answer: same ? 'same' : 'diff', choices: ['same', 'diff'] };
    }
    var starts = Object.keys(D.CHANGE_TARGETS), start = pick(r, starts);
    var n = tierIdx(tier) === 2 ? 3 : 4, targets = D.CHANGE_TARGETS[start];
    var opts = shuffle(r, targets).slice(0, Math.min(n, targets.length));
    var ans = pick(r, opts);
    return { a: start, b: ans, answer: ans, choices: opts };
  }

  // The notes of a guitar chord: its root (the lowest string played) and
  // the other notes stacked above it, as MIDI numbers from the root in
  // octave 4 (so they can be played on the piano). G → G B D.
  function chordTones(name) {
    var fr = D.GUITAR_CHORDS[name];
    if (!fr) return null;
    var pcs = [], root = null;
    fr.forEach(function (f, s) {
      if (f < 0) return;
      var pc = (D.GUITAR_OPEN[s] + f) % 12;
      if (root === null) root = pc;
      if (pcs.indexOf(pc) < 0) pcs.push(pc);
    });
    var up = pcs.map(function (pc) { return (pc - root + 12) % 12; }).sort(function (x, y) { return x - y; });
    var base = 60 + root;
    return up.map(function (iv) { return base + iv; });
  }
  // The strings' MIDI notes of a chord shape (for the piano picture).
  function chordFrets(name) { return D.GUITAR_CHORDS[name] || null; }

  // ---------------------------------------------------------------
  // Games, rounds and stars
  // ---------------------------------------------------------------
  function gamesFor(tier) { return D.GAMES.filter(function (g) { return g.tiers.indexOf(tier) >= 0; }).map(function (g) { return g.id; }); }
  var GAME_IDS = D.GAMES.map(function (g) { return g.id; });
  var ROUND = 5;          // questions in a round (and rounds in the daily session)
  // Games left out of the daily session (the guitar games).
  var NO_DAILY = D.GAMES.filter(function (g) { return g.daily === false; }).map(function (g) { return g.id; });

  // One question of a game. Every question has `game`; the pitch games
  // also have `answer` and `choices`.
  function makeItem(game, tier, seed, prev) {
    var r = rng(seed);
    switch (game) {
      case 'rhythm': return { game: game, pattern: rhythmMake(tier, seed, prev && prev.pattern) };
      case 'highlow': { var hl = highLowMake(tier, r); return { game: game, notes: hl.notes, answer: hl.answer, choices: ['high', 'low'] }; }
      case 'same': { var sd = sameMake(tier, r); return { game: game, a: sd.a, b: sd.b, changed: sd.changed, answer: sd.answer, choices: ['same', 'diff'] }; }
      case 'direction': { var dr = directionMake(tier, r); return { game: game, notes: dr.notes, answer: dr.answer, choices: directionShapes(tier) }; }
      case 'echo': return { game: game, notes: echoMake(tier, r).notes };
      case 'interval': { var iv = intervalMake(tier, r); return { game: game, notes: iv.notes, semis: iv.semis, harmonic: iv.harmonic, answer: String(iv.n), choices: intervalNumbers(tier).map(String) }; }
      case 'chord': { var ch = chordMake(tier, r); return { game: game, notes: ch.notes, arpeggio: ch.arpeggio, answer: ch.quality, choices: ['major', 'minor'] }; }
      case 'strum': { var sm = strumMake(tier, r, prev && prev.pattern); return { game: game, pattern: sm.pattern, chord: sm.chord, bpm: sm.bpm, song: sm.song }; }
      case 'gchange': { var gc = changeMake(tier, r); return { game: game, a: gc.a, b: gc.b, answer: gc.answer, choices: gc.choices }; }
    }
    return null;
  }

  // Points: 1 for a question right the first time, ½ on the second try
  // (or after peeking at the rhythm). Stars for a round of 5.
  function roundStars(points, tier) {
    if (tier === 'beginner') return points >= 4 ? 3 : points >= 3 ? 2 : points >= 1 ? 1 : 0;
    return points >= 4.5 ? 3 : points >= 3.5 ? 2 : points >= 2 ? 1 : 0;
  }

  // ---------------------------------------------------------------
  // The daily session: five rounds, one question each, the same all day
  // ---------------------------------------------------------------
  function dailyPlan(date, tier) {
    var r = rng(hashStr(date + '|' + tier));
    var all = gamesFor(tier);
    var others = shuffle(r, all.filter(function (g) { return g !== 'rhythm' && g !== 'echo' && NO_DAILY.indexOf(g) < 0; }));
    var plan = ['rhythm', others[0], 'echo', others[1] || others[0], 'rhythm'];
    return plan.map(function (g, i) { return { game: g, seed: (hashStr(date + ':' + i) ^ tierIdx(tier) * 7919) >>> 0 }; });
  }
  function prevDay(date) {
    var p = date.split('-').map(Number), d = new Date(Date.UTC(p[0], p[1] - 1, p[2]));
    d.setUTCDate(d.getUTCDate() - 1);
    return d.toISOString().slice(0, 10);
  }
  // A streak counts while the last session was today or yesterday.
  function dailyStreak(daily, today) {
    if (!daily || !daily.last) return 0;
    return daily.last === today || daily.last === prevDay(today) ? Math.max(0, daily.streak | 0) : 0;
  }
  // Record a finished session; one per day counts toward the stars.
  function dailyFinish(daily, today) {
    var d = daily && typeof daily === 'object' ? daily : {};
    if (d.last === today) return d;
    d.streak = d.last === prevDay(today) ? (d.streak | 0) + 1 : 1;
    d.best = Math.max(d.best | 0, d.streak);
    d.n = (d.n | 0) + 1;
    d.last = today;
    return d;
  }

  // The app's stars (the same rule as APP_STAR_CONFIGS 'oido' in auth.js;
  // a test checks they agree): the best 0–3 of each game, plus one for
  // each day with a finished daily session, up to 30.
  function stars(data) {
    var n = 0, g = data && data.g && typeof data.g === 'object' ? data.g : {};
    GAME_IDS.forEach(function (id) { n += Math.min(3, Math.max(0, g[id] | 0)); });
    var dd = data && data.daily && typeof data.daily === 'object' ? data.daily : {};
    return n + Math.min(30, Math.max(0, dd.n | 0));
  }

  // Note names. lang 'es' → Do Re Mi, otherwise C D E.
  function noteName(m, lang) {
    var pc = ((m % 12) + 12) % 12, li = C_MAJOR.indexOf(pc), sharp = li < 0;
    if (sharp) li = C_MAJOR.indexOf(pc - 1);
    var base = lang === 'es' ? D.SOLFEGE[li] : D.LETTERS[li];
    return base + (sharp ? '♯' : '');
  }

  return {
    TIERS: TIERS, tierIdx: tierIdx, rng: rng, hashStr: hashStr,
    TOK: TOK, CELLS: CELLS, RHYTHM: RHYTHM, rhythmCfg: rhythmCfg, buildPattern: buildPattern, rhythmMake: rhythmMake, scoreRhythm: scoreRhythm,
    INTERVAL_SETS: INTERVAL_SETS, intervalSet: intervalSet, intervalNumbers: intervalNumbers, intervalNumberOf: intervalNumberOf, intervalMake: intervalMake, spellInterval: spellInterval,
    chordMake: chordMake, highLowMake: highLowMake, sameMake: sameMake, directionMake: directionMake, directionShapes: directionShapes, contour: contour,
    ECHO: ECHO, echoCfg: echoCfg, echoMake: echoMake, echoCheck: echoCheck,
    isWhite: isWhite, whiteKeys: whiteKeys, freq: freq, noteName: noteName,
    GAME_IDS: GAME_IDS, gamesFor: gamesFor, ROUND: ROUND, makeItem: makeItem, roundStars: roundStars,
    dailyPlan: dailyPlan, prevDay: prevDay, dailyStreak: dailyStreak, dailyFinish: dailyFinish, stars: stars,
    GUITAR_BY_TIER: GUITAR_BY_TIER, guitarChords: guitarChords, strumsFor: strumsFor, strumPattern: strumPattern, strumMake: strumMake, strumDirAt: strumDirAt,
    changeMake: changeMake, chordTones: chordTones, chordFrets: chordFrets, NO_DAILY: NO_DAILY
  };
})(typeof OidoData !== 'undefined' ? OidoData : require('./oido-data.js'));

if (typeof module !== 'undefined' && module.exports) module.exports = OidoEngine;
