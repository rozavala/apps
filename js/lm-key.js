/* ================================================================
   LITTLE MAESTRO — Change the key (lm-key.js)

   Plays a song "with a different scale of notes": move it higher or
   lower (transpose by half steps), or turn a major song into its
   parallel natural minor (and a minor song into major).

   The saved song never changes. transform() returns a new song object
   with its notes rewritten, so everything that reads the song — sheet
   music, falling notes, keyboard lights, note names, ▶ Listen and the
   MIDI / tap scoring — follows the new notes with no special cases.
   Fingering stays as written.

   ── How a song's home key is found ─────────────────────────────
     1. `key` on the song, if set ('G', 'Am', 'Bb' …): an override for
        songs the guess gets wrong.
     2. score.key (the key signature). A major signature on a song
        whose last bass note is the relative minor's tonic is read
        as that minor key.
     3. Old note-list songs: the tonic is the last (lowest) note; the
        mode is whichever third above it sounds longer (E vs E♭ over
        C). No third at all → mode unknown, and the Major/Minor
        switch is hidden for that song.

   ── Spelling ───────────────────────────────────────────────────
   Notes move by interval, letter and all: in D major an F becomes F♯
   (not G♭), in F major a B becomes B♭. Each key has one spelling,
   sharps for sharp keys and flats for flat keys (C D E♭ … B major;
   C C♯ D E♭ … B minor). If a chromatic note would need a double
   sharp or flat, it takes the key's side instead (sharp in sharp
   keys, flat in flat keys).

   ── Fitting the keyboard ───────────────────────────────────────
   The on-screen keyboard is C2–C6. After moving, if any note falls
   off it, the whole song moves by an octave (or two) to the place
   with the fewest notes off the keyboard.

   Works in the browser (window.LMKey) and in Node (module.exports)
   for the unit tests.
   ================================================================ */

(function (root) {
  'use strict';

  var LETTERS = 'CDEFGAB';
  var NAT = [0, 2, 4, 5, 7, 9, 11];
  var PITCH_RE = /^([A-G])(#|b)?(\d)$/;
  // Pitches inside a score token: always followed by '+' (chord) or a duration letter
  var TOKEN_PITCH_RE = /([A-G][#b]?\d)(?=[+whqes])/g;

  // One spelling per key, as in the books (VexFlow key names)
  var MAJOR_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
  var MINOR_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B'];
  // Signature size, for "sharp side or flat side"
  var SIG = {
    C: 0, G: 1, D: 2, A: 3, E: 4, B: 5, 'F#': 6, 'C#': 7,
    F: -1, Bb: -2, Eb: -3, Ab: -4, Db: -5, Gb: -6, Cb: -7,
    Am: 0, Em: 1, Bm: 2, 'F#m': 3, 'C#m': 4, 'G#m': 5, 'D#m': 6,
    Dm: -1, Gm: -2, Cm: -3, Fm: -4, Bbm: -5, Ebm: -6,
  };

  // The on-screen keyboard: C2–C6
  var RANGE = { lo: 36, hi: 84 };
  // Half steps offered: five lower to six higher, so each of the 12 keys once
  var MIN_SEMIS = -5, MAX_SEMIS = 6;

  // js/lm-score.js: the page's global, or required in Node
  function scoreLib() {
    if (root && root.LMScore) return root.LMScore;
    return require('./lm-score.js');
  }

  function mod(n, m) { return ((n % m) + m) % m; }

  function parse(p) {
    var m = PITCH_RE.exec(p);
    if (!m) return null;
    var li = LETTERS.indexOf(m[1]);
    var alt = m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0;
    return { li: li, alt: alt, oct: +m[3], midi: NAT[li] + alt + (+m[3] + 1) * 12 };
  }

  function midiOf(p) { var q = parse(p); return q ? q.midi : null; }

  // Letter + accidental for a midi number; null if it needs more than one accidental
  function build(li, midi) {
    var alt = mod(midi - NAT[li] + 6, 12) - 6;
    if (alt < -1 || alt > 1) return null;
    var oct = Math.floor((midi - NAT[li] - alt) / 12) - 1;
    if (oct < 0 || oct > 9) return null;
    return LETTERS[li] + (alt === 1 ? '#' : alt === -1 ? 'b' : '') + oct;
  }

  // Plain sharp or flat spelling of a midi number
  var SHARP_PC = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  var FLAT_PC = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
  function plain(midi, flats) {
    return (flats ? FLAT_PC : SHARP_PC)[mod(midi, 12)] + (Math.floor(midi / 12) - 1);
  }

  // ── Keys ──────────────────────────────────────────────────────
  // A key: { pc, mode: 'major'|'minor', name: VexFlow name ('D', 'Ebm'), li: tonic letter }
  function keyOf(pc, mode) {
    pc = mod(pc, 12);
    var t = (mode === 'minor' ? MINOR_NAMES : MAJOR_NAMES)[pc];
    return { pc: pc, mode: mode === 'minor' ? 'minor' : 'major', name: t + (mode === 'minor' ? 'm' : ''), li: LETTERS.indexOf(t[0]), tonic: t };
  }

  // 'Bb' / 'F#m' / 'Am' → key, or null
  function keyFromName(name) {
    var m = /^([A-G])(#|b)?(m)?$/.exec(String(name || '').trim());
    if (!m) return null;
    var li = LETTERS.indexOf(m[1]);
    var alt = m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0;
    var t = m[1] + (m[2] || '');
    return { pc: mod(NAT[li] + alt, 12), mode: m[3] ? 'minor' : 'major', name: t + (m[3] ? 'm' : ''), li: li, tonic: t };
  }

  function pretty(s) { return String(s).replace(/#/g, '♯').replace(/b/g, '♭'); }

  // 'D major', 'E♭ minor'
  function label(key) { return pretty(key.tonic) + ' ' + key.mode; }

  function flatSide(key) { return (SIG[key.name] || 0) < 0; }

  // Onsets in time order, for "the last note" — [{ t, midi, beats }]
  function timeline(song) {
    var c = scoreLib().compile(song);
    return c.notes.map(function (n) { return { t: n.t, midi: midiOf(n.note), beats: n.beats || 1 }; });
  }

  // Which third over `pc` the song leans on: 'major', 'minor' or null
  function modeByThird(notes, pc) {
    var maj = 0, min = 0;
    notes.forEach(function (n) {
      var r = mod(n.midi - pc, 12);
      if (r === 4) maj += n.beats;
      if (r === 3) min += n.beats;
    });
    if (maj > min) return 'major';
    if (min > maj) return 'minor';
    return null;
  }

  // The lowest note of the last moment in the song
  function finalPc(notes) {
    if (!notes.length) return null;
    var lastT = notes.reduce(function (a, n) { return Math.max(a, n.t); }, -1);
    var low = null;
    notes.forEach(function (n) { if (Math.abs(n.t - lastT) < 1e-6 && (low == null || n.midi < low)) low = n.midi; });
    return mod(low, 12);
  }

  // Old songs have no key signature: score all 24 keys against how long
  // each pitch class sounds (Krumhansl–Kessler key profiles), with a nudge
  // for the key whose tonic is the song's last bass note.
  var KK_MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
  var KK_MINOR = [6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
  function corr(a, b) {
    var n = a.length, ma = 0, mb = 0, i;
    for (i = 0; i < n; i++) { ma += a[i]; mb += b[i]; }
    ma /= n; mb /= n;
    var num = 0, da = 0, db = 0;
    for (i = 0; i < n; i++) { num += (a[i] - ma) * (b[i] - mb); da += (a[i] - ma) * (a[i] - ma); db += (b[i] - mb) * (b[i] - mb); }
    return da && db ? num / Math.sqrt(da * db) : 0;
  }
  function guessKey(notes, last) {
    var hist = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    notes.forEach(function (n) { hist[mod(n.midi, 12)] += n.beats; });
    var best = null;
    for (var pc = 0; pc < 12; pc++) {
      ['major', 'minor'].forEach(function (mode) {
        var prof = mode === 'major' ? KK_MAJOR : KK_MINOR;
        var rot = hist.map(function (_, i) { return prof[mod(i - pc, 12)]; });
        var score = corr(hist, rot) + (pc === last ? 0.2 : 0);
        if (!best || score > best.score + 1e-9) best = { pc: pc, mode: mode, score: score };
      });
    }
    return best;
  }

  // The song's home key: { pc, mode, name, li, tonic, sure }
  // `mode` is null when the song never plays a third over its tonic.
  function home(song) {
    var own = keyFromName(song.key);
    if (own) return Object.assign(own, { sure: true, from: 'song' });
    var notes;
    try { notes = timeline(song); } catch (e) { notes = []; }
    var last = finalPc(notes);
    if (song.score && song.score.key) {
      var sig = keyFromName(song.score.key) || keyFromName('C');
      // A major signature over a song ending on its relative minor's tonic
      if (sig.mode === 'major' && last != null && last === mod(sig.pc + 9, 12) && last !== sig.pc &&
          modeByThird(notes, last) === 'minor') {
        var rel = keyOf(last, 'minor');
        return Object.assign(rel, { sure: true, from: 'score' });
      }
      return Object.assign(sig, { sure: true, from: 'score' });
    }
    if (last == null) return Object.assign(keyOf(0, 'major'), { sure: false, mode: null, from: 'notes' });
    var best = guessKey(notes, last);
    var mode = modeByThird(notes, best.pc) ? best.mode : null;
    var k = keyOf(best.pc, best.mode);
    k.mode = mode;
    k.sure = !!mode;
    k.from = 'notes';
    return k;
  }

  // ── Octave fit ────────────────────────────────────────────────
  // The octave move (0, ±12, ±24) that leaves the fewest notes off the
  // keyboard; ties go to the smallest move.
  function octaveFit(midis, lo, hi) {
    lo = lo == null ? RANGE.lo : lo;
    hi = hi == null ? RANGE.hi : hi;
    var best = 0, bestOff = Infinity;
    [0, 12, -12, 24, -24].forEach(function (s) {
      var off = midis.filter(function (m) { return m + s < lo || m + s > hi; }).length;
      if (off < bestOff) { bestOff = off; best = s; }
    });
    return best;
  }

  function clampSemis(n) {
    n = Math.round(+n || 0);
    return Math.max(MIN_SEMIS, Math.min(MAX_SEMIS, n));
  }

  // Where a choice lands: { home, target, semis, mode, changed }
  // choice: { semis: -5…6, mode: 'major'|'minor'|null (null = as written) }
  function plan(song, choice) {
    choice = choice || {};
    var h = home(song);
    var semis = clampSemis(choice.semis);
    var flip = !!(choice.mode && h.mode && choice.mode !== h.mode);
    var mode = flip ? choice.mode : h.mode;
    var target = keyOf(h.pc + semis, mode || 'major');
    if (!mode) target.mode = null;
    return { home: h, target: target, semis: semis, flip: flip, changed: semis !== 0 || flip };
  }

  // ── Moving one pitch ──────────────────────────────────────────
  // Major ↔ minor, in the home key: lower degrees 3, 6, 7 of a major song
  // (E, A, B over C), or raise them in a minor song. The letter stays.
  function flipMidi(midi, ctx) {
    if (!ctx.flip) return midi;
    var r = mod(midi - ctx.home.pc, 12);
    if (ctx.toMinor && (r === 4 || r === 9 || r === 11)) return midi - 1;
    if (!ctx.toMinor && (r === 3 || r === 8 || r === 10)) return midi + 1;
    return midi;
  }

  // p: 'E4'. Returns the new spelled pitch.
  function movePitch(p, ctx) {
    var q = parse(p);
    if (!q) return p;
    // Up or down by half steps (plus the octave fit), letters moving with the key
    var midi = flipMidi(q.midi, ctx) + ctx.semis + ctx.octave;
    return build(mod(q.li + ctx.letterShift, 7), midi) || plain(midi, ctx.flats);
  }

  // A new song in the chosen key, or the song itself when nothing changes.
  // The new song carries `keyInfo` ({ home, target, semis, octave, label, homeLabel })
  // and, for old note-list songs, `sheetKey` so the sheet gets its key signature.
  function transform(song, choice) {
    var pl = plan(song, choice);
    if (!pl.changed) return song;
    var h = pl.home, t = pl.target;
    var tName = keyOf(t.pc, t.mode || 'major');
    var ctx = {
      home: h, semis: pl.semis, flip: pl.flip, toMinor: pl.flip && t.mode === 'minor',
      octave: 0,
      // Letters move as far as the tonic's letter does (C → D: one letter up)
      letterShift: mod(tName.li - h.li, 7),
      flats: flatSide(tName),
    };
    // Octave fit on the moved pitches of the notes that sound (an old song's
    // out-of-step left hand is not played, so it doesn't count)
    var moved = scoreLib().compile(song).notes.map(function (n) {
      return flipMidi(midiOf(n.note), ctx) + ctx.semis;
    });
    ctx.octave = octaveFit(moved);

    var out = Object.assign({}, song);
    if (song.score) {
      var spec = Object.assign({}, song.score);
      ['rh', 'lh'].forEach(function (hd) {
        if (spec[hd]) spec[hd] = String(spec[hd]).replace(TOKEN_PITCH_RE, function (p) { return movePitch(p, ctx); });
      });
      spec.key = tName.name;
      out.score = spec;
    } else {
      out.notes = (song.notes || []).map(function (n) {
        return n && n.note ? Object.assign({}, n, { note: movePitch(n.note, ctx) }) : n;
      });
      out.sheetKey = tName.name;
    }
    out.keyInfo = {
      home: h, target: t, semis: pl.semis, flip: pl.flip, octave: ctx.octave,
      label: t.mode ? label(t) : pretty(t.tonic),
      homeLabel: h.mode ? label(h) : pretty(h.tonic),
    };
    // Score songs also carry the flat `notes` list older code reads (as LMScore.attach does)
    if (out.score) out.notes = scoreLib().compile(out).notes;
    return out;
  }

  var api = {
    home: home,
    plan: plan,
    transform: transform,
    octaveFit: octaveFit,
    keyOf: keyOf,
    keyFromName: keyFromName,
    label: label,
    pretty: pretty,
    clampSemis: clampSemis,
    MIN_SEMIS: MIN_SEMIS,
    MAX_SEMIS: MAX_SEMIS,
    RANGE: RANGE,
  };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.LMKey = api;
})(typeof window !== 'undefined' ? window : this);
