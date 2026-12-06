/* ================================================================
   CANCIONERO ENGINE — the family songbook's music logic
   (js/cancionero-engine.js)

   No DOM, no storage, no network: the family server
   (vps/family-songs.js) uses it for the song list (first lines, plain
   lyrics to search) and the hub's song of the day; the page
   (js/cancionero.js) uses it to draw a song, transpose it and play it;
   tests/unit/cancionero-engine.spec.js tests it in Node.

   1. Chords. A chord is written in English (C, F#m7, Bb/D) or in the
      Spanish names (Do, Fa#m7, Sib/Re, "La m"). parseChord() reads
      the root, the suffix as written and a slash bass; QUALITY maps the
      suffixes we know (m, 7, m7, maj7 / 7M / Δ, dim / °, dim7, m7b5 / ø,
      aug / +, sus2, sus4 / sus, 7sus4, 6, m6, 9, m9, add9, maj9, mmaj7,
      5) to their intervals. A suffix we don't know still transposes (it
      is kept as written); only its diagram is the nearest we know.
   2. Transposing: chordName(chord, { t, acc, notation, flatKey }) moves
      a chord t semitones and spells it with sharps or flats ('auto':
      as written when not moved, else by the key it lands in), in
      English or Spanish names. A capo of c means the guitar plays the
      shapes of the sounding chord moved down c semitones.
   3. Voicings: guitarShape(chord) is six frets (-1 = muted) and the
      fingers, from a table of open shapes and movable E/A/D forms;
      a slash chord puts its bass note on the lowest string it can
      reach. pianoVoicing(chord) is a left-hand bass and the chord's
      notes in the octave from middle C.
   4. ChordPro: parseSong(text) reads the songbook's dialect (see
      parseSong below) into sections of lines of { c: chord text, t:
      lyrics } parts, the chords used, and the order they are played.
   5. ABC: parseAbc(text) reads a small subset of ABC notation (see
      parseAbc below) into notes and bars to draw on a staff and play.
   ================================================================ */
(function (root) {
  'use strict';

  // ---------------------------------------------------------------
  // Notes
  // ---------------------------------------------------------------
  var SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  var FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
  var LATIN = { C: 'Do', D: 'Re', E: 'Mi', F: 'Fa', G: 'Sol', A: 'La', B: 'Si' };
  var LETTER_PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  var LATIN_LETTER = { do: 'C', re: 'D', mi: 'E', fa: 'F', sol: 'G', la: 'A', si: 'B' };

  function mod12(n) { return ((n % 12) + 12) % 12; }
  // A pitch class spelled: 'sharp' | 'flat', 'en' | 'latin'
  function noteName(pc, acc, notation) {
    var n = (acc === 'flat' ? FLAT : SHARP)[mod12(pc)];
    if (notation === 'latin') n = LATIN[n.charAt(0)] + n.slice(1);
    return n;
  }
  function fold(s) {
    return String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
  }

  // ---------------------------------------------------------------
  // Chord qualities: intervals in semitones from the root
  // ---------------------------------------------------------------
  var QUALITIES = {
    maj: [0, 4, 7], m: [0, 3, 7], '7': [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11],
    dim: [0, 3, 6], dim7: [0, 3, 6, 9], m7b5: [0, 3, 6, 10], aug: [0, 4, 8],
    sus2: [0, 2, 7], sus4: [0, 5, 7], '7sus4': [0, 5, 7, 10],
    '6': [0, 4, 7, 9], m6: [0, 3, 7, 9], '9': [0, 4, 7, 10, 14], m9: [0, 3, 7, 10, 14],
    add9: [0, 4, 7, 14], maj9: [0, 4, 7, 11, 14], mmaj7: [0, 3, 7, 11], '5': [0, 7]
  };
  // How each quality is written (the suffixes we read; the first is the plain one)
  var SUFFIXES = {
    maj: ['', 'M', 'maj', 'mayor'],
    m: ['m', 'min', 'mi', '-', 'menor'],
    '7': ['7', 'dom7'],
    m7: ['m7', 'min7', 'mi7', '-7'],
    maj7: ['maj7', 'M7', '7M', 'Δ', 'Δ7', 'ma7', 'j7', 'Maj7', '7+'],
    dim: ['dim', '°', 'º', 'o', 'dis'],
    dim7: ['dim7', '°7', 'º7', 'o7'],
    m7b5: ['m7b5', 'm7-5', 'm7(b5)', 'ø', 'ø7', 'min7b5', 'm7(-5)'],
    aug: ['aug', '+', '+5', '#5', '(#5)', 'aum'],
    sus2: ['sus2', '2'],
    sus4: ['sus4', 'sus', '4'],
    '7sus4': ['7sus4', '7sus', '7(4)', '7sus4'],
    '6': ['6', 'add6', 'M6'],
    m6: ['m6', 'min6', '-6', 'mi6'],
    '9': ['9', '7(9)', '7/9'],
    m9: ['m9', 'min9', 'm7(9)', '-9', 'mi9'],
    add9: ['add9', 'add2', '(add9)', '(9)'],
    maj9: ['maj9', 'M9', '7M(9)', 'Δ9'],
    mmaj7: ['mmaj7', 'm(maj7)', 'mM7', 'm7M', 'm(7M)', '-Δ7'],
    '5': ['5']
  };
  var SUFFIX_Q = {};
  Object.keys(SUFFIXES).forEach(function (q) { SUFFIXES[q].forEach(function (s) { SUFFIX_Q[s] = q; }); });
  var QUALITY_NAMES = {
    maj: ['mayor', 'major'], m: ['menor', 'minor'], '7': ['séptima', 'seventh'], m7: ['menor séptima', 'minor seventh'],
    maj7: ['séptima mayor', 'major seventh'], dim: ['disminuido', 'diminished'], dim7: ['disminuido séptima', 'diminished seventh'],
    m7b5: ['semidisminuido', 'half-diminished'], aug: ['aumentado', 'augmented'], sus2: ['suspendido 2', 'suspended 2'],
    sus4: ['suspendido 4', 'suspended 4'], '7sus4': ['séptima suspendido 4', 'seventh suspended 4'], '6': ['sexta', 'sixth'],
    m6: ['menor sexta', 'minor sixth'], '9': ['novena', 'ninth'], m9: ['menor novena', 'minor ninth'], add9: ['con novena', 'add nine'],
    maj9: ['novena mayor', 'major ninth'], mmaj7: ['menor séptima mayor', 'minor major seventh'], '5': ['quinta (power chord)', 'power chord']
  };

  // The quality of a suffix: exact, else the nearest we know (approx: true)
  function qualityOf(suffix) {
    var s = String(suffix || '').replace(/\s+/g, '');
    if (Object.prototype.hasOwnProperty.call(SUFFIX_Q, s)) return { q: SUFFIX_Q[s], approx: false };
    if (/^(maj|M|Δ)/.test(s)) return { q: /9|11|13/.test(s) ? 'maj9' : 'maj7', approx: true };
    if (/^(m|min|mi|-)(?!aj)/.test(s)) return { q: /7|9|11|13/.test(s) ? 'm7' : 'm', approx: true };
    if (/^(dim|°|º)/.test(s)) return { q: 'dim', approx: true };
    if (/^(aug|\+)/.test(s)) return { q: 'aug', approx: true };
    if (/^sus/.test(s)) return { q: 'sus4', approx: true };
    if (/^(7|9|11|13)/.test(s)) return { q: '7', approx: true };
    if (/^(6|add)/.test(s)) return { q: 'maj', approx: true };
    return null;
  }

  // ---------------------------------------------------------------
  // Reading a chord
  // ---------------------------------------------------------------
  // A root: English letter or Spanish name, then # / b / ♯ / ♭
  var ROOT_RE = /^(do|re|mi|fa|sol|la|si|[A-G])(#|b|♯|♭)?/i;
  function readRoot(s) {
    var m = ROOT_RE.exec(s);
    if (!m) return null;
    var name = m[1], letter, latin = false;
    if (name.length === 1) {
      if (name !== name.toUpperCase()) return null;   // "a" is a word, not a chord
      letter = name;
    } else {
      var lw = name.toLowerCase();
      // Spanish names start with a capital (Do, Sol): "do" or "la" are words
      if (name.charAt(0) !== name.charAt(0).toUpperCase()) return null;
      letter = LATIN_LETTER[lw];
      latin = true;
    }
    var acc = m[2] === '#' || m[2] === '♯' ? 1 : m[2] === 'b' || m[2] === '♭' ? -1 : 0;
    return { letter: letter, pc: mod12(LETTER_PC[letter] + acc), acc: acc, latin: latin, len: m[0].length };
  }

  /**
   * parseChord('F#m7/C#') -> { root, rootAcc, latin, suffix, q, approx, bass, bassAcc } or null.
   * root/bass are pitch classes (0 = C). Spaces between the root and the suffix are fine ("La m").
   */
  function parseChord(text) {
    var s = String(text == null ? '' : text).trim();
    if (!s || s.length > 24) return null;
    var r = readRoot(s);
    if (!r) return null;
    var rest = s.slice(r.len).replace(/^\s+/, '');
    var bass = null, bassAcc = 0;
    var slash = rest.lastIndexOf('/');
    if (slash >= 0) {
      var b = readRoot(rest.slice(slash + 1).trim());
      if (b && b.len === rest.slice(slash + 1).trim().length) {
        bass = b.pc; bassAcc = b.acc;
        rest = rest.slice(0, slash);
      }
    }
    rest = rest.replace(/\s+/g, '');
    var q = qualityOf(rest);
    if (!q) return null;
    return { root: r.pc, rootAcc: r.acc, latin: r.latin, suffix: rest, q: q.q, approx: q.approx, bass: bass, bassAcc: bassAcc };
  }

  // Pitch classes of a chord (with its bass)
  function chordPcs(ch) {
    var pcs = QUALITIES[ch.q].map(function (i) { return mod12(ch.root + i); });
    if (ch.bass !== null && ch.bass !== undefined && pcs.indexOf(ch.bass) < 0) pcs.push(ch.bass);
    return pcs;
  }

  // Keys written with flats (major and minor tonics); every other key with sharps
  var FLAT_MAJOR = [5, 10, 3, 8, 1];          // F Bb Eb Ab Db
  var FLAT_MINOR = [2, 7, 0, 5, 10, 3];       // Dm Gm Cm Fm Bbm Ebm
  function flatKey(keyChord) {
    if (!keyChord) return false;
    var minor = /^(m|min|mi|-)(?!aj)/.test(keyChord.suffix);
    return (minor ? FLAT_MINOR : FLAT_MAJOR).indexOf(keyChord.root) >= 0;
  }

  /**
   * The name of a chord moved t semitones.
   * o: { t: semitones, acc: 'auto' | 'sharp' | 'flat', notation: 'auto' | 'en' | 'latin', flatKey: bool }
   * 'auto' accidentals: as written when not moved, else the key's (flatKey).
   */
  function chordName(ch, o) {
    o = o || {};
    var t = o.t || 0;
    var notation = o.notation === 'en' || o.notation === 'latin' ? o.notation : (ch.latin ? 'latin' : 'en');
    function spell(pc, writtenAcc) {
      var acc = o.acc === 'sharp' || o.acc === 'flat' ? o.acc : null;
      if (!acc) {
        if (!t && writtenAcc) acc = writtenAcc < 0 ? 'flat' : 'sharp';
        else acc = o.flatKey ? 'flat' : 'sharp';
      }
      return noteName(pc + t, acc, notation);
    }
    var name = spell(ch.root, ch.rootAcc) + ch.suffix;
    if (ch.bass !== null && ch.bass !== undefined) name += '/' + spell(ch.bass, ch.bassAcc);
    return name;
  }
  // The same, from text; text that is not a chord comes back as it is
  function transposeText(text, o) {
    var ch = parseChord(text);
    return ch ? chordName(ch, o) : String(text);
  }
  // A chord's identity (for "the chords in this song"): its sound, not its spelling
  function chordKey(ch) { return ch.root + ':' + ch.q + ':' + (ch.approx ? ch.suffix : '') + (ch.bass !== null && ch.bass !== undefined ? '/' + ch.bass : ''); }

  // ---------------------------------------------------------------
  // Guitar shapes
  // ---------------------------------------------------------------
  var OPEN_MIDI = [40, 45, 50, 55, 59, 64];   // E2 A2 D3 G3 B3 E4, low (0) to high (5)
  var X = null;
  // Movable forms: the root on string s (0 = low E, 1 = A, 2 = D) at fret r; o = frets from r (null = muted)
  var FORMS = {
    maj: [[0, [0, 2, 2, 1, 0, 0]], [1, [X, 0, 2, 2, 2, 0]], [2, [X, X, 0, 2, 3, 2]]],
    m: [[0, [0, 2, 2, 0, 0, 0]], [1, [X, 0, 2, 2, 1, 0]], [2, [X, X, 0, 2, 3, 1]]],
    '7': [[0, [0, 2, 0, 1, 0, 0]], [1, [X, 0, 2, 0, 2, 0]], [2, [X, X, 0, 2, 1, 2]]],
    m7: [[0, [0, 2, 0, 0, 0, 0]], [1, [X, 0, 2, 0, 1, 0]], [2, [X, X, 0, 2, 1, 1]]],
    maj7: [[0, [0, X, 1, 1, 0, X]], [1, [X, 0, 2, 1, 2, 0]], [2, [X, X, 0, 2, 2, 2]]],
    dim: [[0, [0, 1, 2, 0, X, X]], [1, [X, 0, 1, 2, 1, X]], [2, [X, X, 0, 1, 3, 1]]],
    dim7: [[0, [0, X, -1, 0, -1, X]], [1, [X, 0, 1, -1, 1, -1]], [2, [X, X, 0, 1, 0, 1]]],
    m7b5: [[0, [0, X, 0, 0, -1, X]], [1, [X, 0, 1, 0, 1, X]], [2, [X, X, 0, 1, 1, 1]]],
    aug: [[0, [0, 3, 2, 1, 1, 0]], [1, [X, 0, 3, 2, 2, 1]], [2, [X, X, 0, 3, 3, 2]]],
    sus2: [[1, [X, 0, 2, 2, 0, 0]], [2, [X, X, 0, 2, 3, 0]]],
    sus4: [[0, [0, 2, 2, 2, 0, 0]], [1, [X, 0, 2, 2, 3, 0]], [2, [X, X, 0, 2, 3, 3]]],
    '7sus4': [[0, [0, 2, 0, 2, 0, 0]], [1, [X, 0, 2, 0, 3, 0]], [2, [X, X, 0, 2, 1, 3]]],
    '6': [[0, [0, 2, 2, 1, 2, 0]], [1, [X, 0, 2, 2, 2, 2]], [2, [X, X, 0, 2, 0, 2]]],
    m6: [[0, [0, 2, 2, 0, 2, 0]], [1, [X, 0, 2, 2, 1, 2]], [2, [X, X, 0, 2, 0, 1]]],
    '9': [[0, [0, 2, 0, 1, 0, 2]], [1, [X, 0, -1, 0, 0, 0]]],
    m9: [[0, [0, 2, 0, 0, 0, 2]], [1, [X, 0, -2, 0, 0, X]]],
    add9: [[0, [0, 2, 2, 1, 0, 2]], [1, [X, 0, 2, 4, 2, 0]]],
    maj9: [[0, [0, 2, 1, 1, 0, 2]], [1, [X, 0, -1, 1, 0, X]]],
    mmaj7: [[0, [0, 2, 1, 0, 0, 0]], [1, [X, 0, 2, 1, 1, 0]], [2, [X, X, 0, 2, 2, 1]]],
    '5': [[0, [0, 2, 2, X, X, X]], [1, [X, 0, 2, 2, X, X]]]
  };
  // Open shapes the forms don't give (C and G shapes, and a few favourites), with their fingers
  var OPEN = {
    '0:maj': [[-1, 3, 2, 0, 1, 0], [0, 3, 2, 0, 1, 0]],
    '0:7': [[-1, 3, 2, 3, 1, 0], [0, 3, 2, 4, 1, 0]],
    '0:maj7': [[-1, 3, 2, 0, 0, 0], [0, 3, 2, 0, 0, 0]],
    '0:add9': [[-1, 3, 2, 0, 3, 0], [0, 2, 1, 0, 3, 0]],
    '0:6': [[-1, 3, 2, 2, 1, 0], [0, 4, 2, 3, 1, 0]],
    '0:sus2': [[-1, 3, 0, 0, 3, 3], [0, 1, 0, 0, 3, 4]],
    '0:sus4': [[-1, 3, 3, 0, 1, 1], [0, 3, 4, 0, 1, 1]],
    '7:maj': [[3, 2, 0, 0, 0, 3], [2, 1, 0, 0, 0, 3]],
    '7:7': [[3, 2, 0, 0, 0, 1], [3, 2, 0, 0, 0, 1]],
    '7:maj7': [[3, -1, 0, 0, 0, 2], [3, 0, 0, 0, 0, 2]],
    '7:6': [[3, 2, 0, 0, 0, 0], [2, 1, 0, 0, 0, 0]],
    '7:add9': [[3, -1, 0, 2, 0, 3], [2, 0, 0, 1, 0, 3]],
    '7:sus4': [[3, -1, 0, 0, 1, 3], [2, 0, 0, 0, 1, 3]],
    '7:sus2': [[3, 0, 0, 0, 3, 3], [1, 0, 0, 0, 3, 4]],
    '5:maj': [[1, 3, 3, 2, 1, 1], [1, 3, 4, 2, 1, 1]],
    '5:maj7': [[-1, -1, 3, 2, 1, 0], [0, 0, 3, 2, 1, 0]],
    '11:7': [[-1, 2, 1, 2, 0, 2], [0, 2, 1, 3, 0, 4]]
  };

  function soundingPcs(frets) {
    var out = [];
    frets.forEach(function (f, s) { if (f >= 0) out.push(mod12(OPEN_MIDI[s] + f)); });
    return out;
  }
  // Fingers for a shape: a first-finger barre when more than four strings are pressed
  function fingersFor(frets) {
    var pressed = [];
    frets.forEach(function (f, s) { if (f > 0) pressed.push({ s: s, f: f }); });
    var out = [0, 0, 0, 0, 0, 0];
    if (!pressed.length) return out;
    var minF = Math.min.apply(null, pressed.map(function (p) { return p.f; }));
    var rest = pressed;
    var next = 1;
    if (pressed.length > 4) {
      var low = Math.min.apply(null, pressed.filter(function (p) { return p.f === minF; }).map(function (p) { return p.s; }));
      rest = [];
      pressed.forEach(function (p) {
        if (p.f === minF && p.s >= low) out[p.s] = 1; else rest.push(p);
      });
      next = 2;
    }
    rest.sort(function (a, b) { return a.f - b.f || a.s - b.s; });
    rest.forEach(function (p) { out[p.s] = Math.min(4, next++); });
    return out;
  }
  function span(frets) {
    var p = frets.filter(function (f) { return f > 0; });
    return p.length ? Math.max.apply(null, p) - Math.min.apply(null, p) : 0;
  }

  // Every way we know to play a chord's quality at its root (no slash bass yet), best first
  function shapesFor(root, q) {
    var out = [];
    var open = OPEN[root + ':' + q];
    if (open) out.push({ frets: open[0].slice(), fingers: open[1].slice(), score: -10, open: true });
    (FORMS[q] || []).forEach(function (form, k) {
      var s = form[0], o = form[1];
      var r = mod12(root - OPEN_MIDI[s]);
      var minO = Math.min.apply(null, o.filter(function (x) { return x !== null; }));
      if (r + minO < 0) r += 12;
      var frets = o.map(function (x) { return x === null ? -1 : r + x; });
      if (Math.max.apply(null, frets) > 15) return;
      var isOpen = r === 0 && Math.max.apply(null, frets) <= 4;
      var barre = !isOpen && frets.filter(function (f) { return f === r; }).length > 1;
      var score = isOpen ? -5 : Math.max.apply(null, frets) + (barre ? 1 : 0) + (s === 2 ? 1 : 0) + k * 0.01;
      out.push({ frets: frets, fingers: fingersFor(frets), score: score, open: isOpen });
    });
    out.sort(function (a, b) { return a.score - b.score; });
    return out;
  }

  // Put a bass note on the lowest string that can reach it near the shape; null when none can
  function withBass(shape, bass) {
    var frets = shape.frets, low = frets.findIndex(function (f) { return f >= 0; });
    if (low >= 0 && mod12(OPEN_MIDI[low] + frets[low]) === bass) return { frets: frets.slice(), fingers: shape.fingers.slice() };
    var pressed = frets.filter(function (f) { return f > 0; });
    var lo = pressed.length ? Math.min.apply(null, pressed) : 1, hi = pressed.length ? Math.max.apply(null, pressed) : 1;
    var best = null;
    for (var s = 0; s <= 2; s++) {
      for (var f = 0; f <= 15; f++) {
        if (mod12(OPEN_MIDI[s] + f) !== bass) continue;
        if (f > 0 && Math.max(hi, f) - Math.min(lo, f) > 3) continue;
        var nf = frets.slice();
        nf[s] = f;
        for (var k = 0; k < s; k++) nf[k] = -1;
        var sounding = nf.filter(function (x) { return x >= 0; }).length;
        if (sounding < 3) continue;
        var score = -sounding * 10 + s + (f > 0 ? 0.5 : 0);
        if (!best || score < best.score) best = { frets: nf, score: score };
      }
    }
    return best ? { frets: best.frets, fingers: fingersFor(best.frets) } : null;
  }

  /**
   * How to play a chord on the guitar: { frets: [6], fingers: [6], approx, bassMissing }
   * frets low E (0) to high E (5), -1 muted, 0 open. null if the text is not a chord.
   */
  function guitarShape(ch) {
    if (typeof ch === 'string') ch = parseChord(ch);
    if (!ch) return null;
    var list = shapesFor(ch.root, ch.q);
    if (!list.length) return null;
    var out = null, bassMissing = false;
    if (ch.bass !== null && ch.bass !== undefined) {
      for (var i = 0; i < list.length && !out; i++) out = withBass(list[i], ch.bass);
      if (!out) { bassMissing = true; out = list[0]; }
    } else out = list[0];
    return { frets: out.frets.slice(), fingers: out.fingers.slice(), approx: !!ch.approx, bassMissing: bassMissing };
  }
  // Is a chord easy (an open shape) on the guitar?
  function easyShape(ch) {
    if (ch.bass !== null && ch.bass !== undefined) ch = Object.assign({}, ch, { bass: null });
    var list = shapesFor(ch.root, ch.q);
    return !!(list[0] && list[0].open);
  }
  // MIDI notes a shape sounds with a capo
  function shapeMidi(frets, capo) {
    var out = [];
    frets.forEach(function (f, s) { if (f >= 0) out.push(OPEN_MIDI[s] + f + (capo || 0)); });
    return out;
  }

  // ---------------------------------------------------------------
  // Piano
  // ---------------------------------------------------------------
  /**
   * pianoVoicing(chord) -> { lh: [midi], rh: [midi] }: the bass (the slash bass, else the
   * root) in the octave below middle C (48-59), and the chord's notes in the octave from
   * middle C (60-71), the fifth left out of five-note chords.
   */
  function pianoVoicing(ch) {
    if (typeof ch === 'string') ch = parseChord(ch);
    if (!ch) return null;
    var iv = QUALITIES[ch.q].slice();
    if (iv.length > 4) iv = iv.filter(function (i) { return i !== 7; });
    var rh = iv.map(function (i) { return 60 + mod12(ch.root + i); });
    rh.sort(function (a, b) { return a - b; });
    var bass = ch.bass !== null && ch.bass !== undefined ? ch.bass : ch.root;
    return { lh: [48 + mod12(bass)], rh: rh };
  }

  // ---------------------------------------------------------------
  // Capo
  // ---------------------------------------------------------------
  // The best capo (0-7) for a list of sounding chords: the most open shapes, then the lowest
  function bestCapo(chords) {
    var best = { capo: 0, easy: -1 };
    for (var c = 0; c <= 7; c++) {
      var easy = 0;
      chords.forEach(function (ch) { if (easyShape(Object.assign({}, ch, { root: mod12(ch.root - c) }))) easy++; });
      if (easy > best.easy) best = { capo: c, easy: easy };
    }
    return best;
  }

  // ---------------------------------------------------------------
  // ChordPro
  // ---------------------------------------------------------------
  /*
   * The songbook's dialect of ChordPro:
   *   [Am]Que los ma[E7]tices      a chord in brackets, right before the syllable it
   *                                falls on (mid-word too); [] is nothing; text in
   *                                brackets that is not a chord ([*riff], [N.C.], [x2])
   *                                is shown as it is and never transposed
   *   {title: …} {t: …} {subtitle: …} {st: …} {artist: …} {composer: …} {key: Am}
   *   {capo: 2} {tempo: 90} {time: 2/4}   about the song (read, not shown in the text)
   *   {comment: …} {c: …} {ci: …} {highlight: …}   a note shown in the song
   *   {start_of_chorus} {soc} … {end_of_chorus} {eoc}   the chorus (also _verse / sov, eov,
   *   _bridge / sob, eob, with an optional label: {start_of_verse: Estrofa 2})
   *   {chorus}                     "sing the chorus again" (shown as a label; played again)
   *   {start_of_tab} {sot} … {eot} a block kept as typed (monospace)
   *   # …                          a comment line, not shown
   *   Estribillo:  Coro:  Estrofa 2:  Verso:  Puente:  Intro:  Final: (and English names)
   *                                a line alone like this labels the stanza after it (until
   *                                a blank line); a chorus label with no stanza after it is
   *                                "the chorus again". "Intro: [Am] [E7]" keeps the chords.
   * Unknown directives are ignored (listed in warnings).
   */
  var LABELS = [
    [/^(estribillo|coro|chorus|refrain|refr[aá]n)$/, 'chorus'],
    [/^(estrofa|verso|verse|copla|cuarteta|d[eé]cima)$/, 'verse'],
    [/^(puente|bridge)$/, 'bridge'],
    [/^(intro|introducci[oó]n|interludio|instrumental|solo|final|outro|coda|recitado|recitativo|pre-?coro|pre-?chorus)$/, 'other']
  ];
  var LABEL_RE = /^\s*\(?\s*([A-Za-zÁÉÍÓÚáéíóúñÑ-]+)(\s+(?:\d{1,2}|[ivxIVX]{1,4}))?\s*\)?\s*(\((?:x\s*\d|\d\s*x|bis)\)|x\s*\d|bis)?\s*(:)?\s*(.*)$/;
  function labelOf(line) {
    var m = LABEL_RE.exec(line);
    if (!m) return null;
    var w = m[1].toLowerCase(), kind = null;
    for (var i = 0; i < LABELS.length; i++) if (LABELS[i][0].test(w)) { kind = LABELS[i][1]; break; }
    if (!kind) return null;
    var rest = m[5] || '';
    // "Estribillo:" alone, or "Intro: [Am] [E7]" (a label, then chords only)
    if (rest && !(m[4] && /^\s*(\[[^\]]*\]\s*|\|\s*)+$/.test(rest))) return null;
    if (!m[4] && rest) return null;
    var text = (m[1].charAt(0).toUpperCase() + m[1].slice(1)) + (m[2] || '') + (m[3] ? ' ' + m[3].trim() : '');
    return { kind: kind, text: text.trim(), rest: rest };
  }

  // A line's parts: [{ c: chord text | null, t: text }]
  function splitLine(line) {
    var parts = [], cur = { c: null, t: '' };
    var i = 0;
    while (i < line.length) {
      var ch = line.charAt(i);
      if (ch === '[') {
        var j = line.indexOf(']', i + 1);
        var inner = j > i ? line.slice(i + 1, j) : null;
        if (inner !== null && inner.length <= 24 && inner.indexOf('[') < 0) {
          inner = inner.trim();
          if (inner) {
            if (cur.c !== null || cur.t) parts.push(cur);
            cur = { c: inner, t: '' };
          }
          i = j + 1;
          continue;
        }
      }
      cur.t += ch;
      i++;
    }
    if (cur.c !== null || cur.t) parts.push(cur);
    return parts;
  }

  function directive(line) {
    var m = /^\s*\{\s*([A-Za-z_]+)\s*(?:[:\s]\s*(.*?))?\s*\}\s*$/.exec(line);
    if (!m) return null;
    var value = m[2] || '';
    var lm = /^label\s*=\s*"([^"]*)"$/.exec(value);
    if (lm) value = lm[1];
    return { name: m[1].toLowerCase(), value: value.trim() };
  }

  var META = { title: 'title', t: 'title', subtitle: 'subtitle', st: 'subtitle', artist: 'artist', composer: 'composer', lyricist: 'lyricist',
    key: 'key', capo: 'capo', tempo: 'tempo', time: 'time', album: 'album', year: 'year', copyright: 'copyright' };
  var STARTS = { start_of_chorus: 'chorus', soc: 'chorus', start_of_verse: 'verse', sov: 'verse', start_of_bridge: 'bridge', sob: 'bridge',
    start_of_tab: 'tab', sot: 'tab', start_of_grid: 'tab', sog: 'tab' };
  var ENDS = { end_of_chorus: 'chorus', eoc: 'chorus', end_of_verse: 'verse', eov: 'verse', end_of_bridge: 'bridge', eob: 'bridge',
    end_of_tab: 'tab', eot: 'tab', end_of_grid: 'tab', eog: 'tab' };
  var COMMENTS = { comment: 1, c: 1, comment_italic: 1, ci: 1, comment_box: 1, cb: 1, highlight: 1 };
  var DEFAULT_LABEL = { chorus: ['Estribillo', 'Chorus'], verse: ['', ''], bridge: ['Puente', 'Bridge'], tab: ['', ''] };

  /**
   * parseSong(text) -> {
   *   meta: { title, subtitle, artist, composer, key, capo, tempo, time },
   *   sections: [{ kind: 'verse' | 'chorus' | 'bridge' | 'other' | 'tab' | 'plain' | 'ref', label, lines }],
   *     a line: { type: 'lyrics', parts: [{ c, t }] } | { type: 'chords', parts } | { type: 'comment', text }
   *             | { type: 'tab', text } | { type: 'blank' }
   *     a 'ref' section is "the chorus again" (no lines)
   *   chords: [{ text, chord }]   each chord once, in order of first use (as written)
   *   sequence: [chord text]      every chord in the order it is played ({chorus} repeats included)
   *   hasChords, warnings: [] }
   */
  function parseSong(text) {
    var src = String(text == null ? '' : text).replace(/\r\n?/g, '\n');
    var lines = src.split('\n');
    var meta = { title: '', subtitle: '', artist: '', composer: '', key: '', capo: 0, tempo: 0, time: '' };
    var sections = [], warnings = [];
    var sec = null;            // the open section
    var block = null;          // 'chorus' | 'verse' | 'bridge' | 'tab' from a directive
    var byLabel = false;       // the open section came from a text label (ends at a blank line)
    function open(kind, label) { sec = { kind: kind, label: label || '', lines: [] }; sections.push(sec); return sec; }
    function close() { if (sec && byLabel && !sec.lines.length && sec.kind === 'chorus') sec.kind = 'ref'; sec = null; byLabel = false; }
    function add(line) {
      if (!sec) open('plain', '');
      sec.lines.push(line);
    }
    for (var n = 0; n < lines.length; n++) {
      var raw = lines[n].replace(/\t/g, '    ').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '');
      var line = raw.replace(/\s+$/, '');
      if (block === 'tab') {
        var dt = directive(line);
        if (dt && ENDS[dt.name] === 'tab') { block = null; sec = null; continue; }
        add({ type: 'tab', text: line });
        continue;
      }
      if (/^\s*#/.test(line)) continue;
      var d = /^\s*\{.*\}\s*$/.test(line) ? directive(line) : null;
      if (d) {
        if (META[d.name]) {
          var k = META[d.name];
          if (k === 'capo') meta.capo = Math.max(0, Math.min(11, parseInt(d.value, 10) || 0));
          else if (k === 'tempo') meta.tempo = Math.max(0, Math.min(400, parseInt(d.value, 10) || 0));
          else if (meta[k] !== undefined) meta[k] = d.value;
        } else if (STARTS[d.name]) {
          close();
          block = STARTS[d.name];
          open(block, d.value);
        } else if (ENDS[d.name]) {
          block = null; sec = null;
        } else if (COMMENTS[d.name]) {
          if (byLabel && sec) { /* a comment inside a labelled stanza stays in it */ }
          add({ type: 'comment', text: d.value });
        } else if (d.name === 'chorus') {
          close();
          sections.push({ kind: 'ref', label: d.value, lines: [] });
        } else if (d.name === 'new_page' || d.name === 'np' || d.name === 'column_break' || d.name === 'colb') {
          /* layout only */
        } else warnings.push('{' + d.name + '}');
        continue;
      }
      if (!line.trim()) {
        if (byLabel) close();
        if (sec && sec.lines.length && sec.lines[sec.lines.length - 1].type !== 'blank') sec.lines.push({ type: 'blank' });
        continue;
      }
      if (!block) {
        var lab = labelOf(line);
        if (lab) {
          close();
          open(lab.kind, lab.text);
          byLabel = true;
          if (lab.rest) line = lab.rest; else continue;
        } else if (!sec || (sec.kind !== 'plain' && !byLabel)) {
          open('plain', '');
        }
      }
      var parts = splitLine(line);
      var onlyChords = parts.length > 0 && parts.every(function (p) { return !p.t.trim() || /^[\s|:/.x\d-]*$/.test(p.t); }) && parts.some(function (p) { return p.c; });
      add({ type: onlyChords ? 'chords' : 'lyrics', parts: parts });
    }
    close();
    // tidy: no trailing blanks, no empty sections (except "the chorus again")
    sections = sections.filter(function (s) {
      while (s.lines.length && s.lines[s.lines.length - 1].type === 'blank') s.lines.pop();
      while (s.lines.length && s.lines[0].type === 'blank') s.lines.shift();
      return s.lines.length || s.kind === 'ref';
    });
    sections.forEach(function (s) { if (!s.label && DEFAULT_LABEL[s.kind]) s.label = ''; });

    // chords: each once; the sequence as played
    var seen = {}, chords = [], sequence = [], lastChorus = null;
    function chordsIn(s) {
      var out = [];
      s.lines.forEach(function (l) { (l.parts || []).forEach(function (p) { if (p.c && parseChord(p.c)) out.push(p.c); }); });
      return out;
    }
    sections.forEach(function (s) {
      var list;
      if (s.kind === 'ref') list = lastChorus || [];
      else {
        list = chordsIn(s);
        if (s.kind === 'chorus') lastChorus = list;
      }
      list.forEach(function (c) {
        sequence.push(c);
        var ch = parseChord(c), key = chordKey(ch);
        if (!seen[key]) { seen[key] = 1; chords.push({ text: c, chord: ch }); }
      });
    });
    return { meta: meta, sections: sections, chords: chords, sequence: sequence, hasChords: chords.length > 0, warnings: warnings };
  }

  // The song's key: {key:} if it is a chord, else its first chord
  function songKey(song) {
    var k = song.meta.key ? parseChord(song.meta.key) : null;
    return k || (song.chords[0] ? song.chords[0].chord : null);
  }

  // The lyrics without chords or directives: for search, the list's first line and lyrics-only views
  function plainText(text) {
    var song = parseSong(text), out = [];
    song.sections.forEach(function (s) {
      s.lines.forEach(function (l) {
        if (l.type === 'lyrics') out.push(l.parts.map(function (p) { return p.t; }).join('').replace(/\s+/g, ' ').trim());
        else if (l.type === 'blank') out.push('');
      });
      out.push('');
    });
    return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  }
  function firstLine(text) {
    var t = plainText(text).split('\n');
    for (var i = 0; i < t.length; i++) if (t[i].trim()) return t[i].trim();
    return '';
  }

  // ---------------------------------------------------------------
  // ABC (a small subset)
  // ---------------------------------------------------------------
  /*
   * Header fields (a line "X:…"): T: title, M: meter (2/4, 3/4, 6/8, C, C|), L: the unit
   * length (1/8, 1/4…; default 1/8, or 1/16 for meters under 3/4), Q: tempo (1/4=90 or 90),
   * K: key (G, Em, Bb, F#m, Ddor…, also mid-tune). The rest is music:
   *   C D E F G A B  c d e f g a b   notes from middle C up two octaves; ' and , move an octave
   *   ^ _ =  ^^ __                   sharp, flat, natural (they last to the end of the bar)
   *   A2 A/2 A/ A3/2 A//             lengths, in units of L
   *   z  x  Z                        a rest (Z: a whole bar)
   *   | || |] [| |: :| ::  [1 [2 |1 :|2   bar lines, repeats and first/second endings
   *   A-A   a>b  a<b   (3abc   [CEG]   "Am"   chords as notes, ties, dotted pairs, triplets,
   *                                    and chord names above the staff
   *   % …  w: …  !trill! ~ . {grace} are skipped
   */
  var KEY_FIFTHS = { C: 0, G: 1, D: 2, A: 3, E: 4, B: 5, 'F#': 6, 'C#': 7, F: -1, Bb: -2, Eb: -3, Ab: -4, Db: -5, Gb: -6, Cb: -7 };
  var MODE_SHIFT = { '': 0, maj: 0, major: 0, ion: 0, m: -3, min: -3, minor: -3, aeo: -3, dor: -2, phr: -4, lyd: 1, mix: -1, loc: -5 };
  var SHARP_ORDER = ['F', 'C', 'G', 'D', 'A', 'E', 'B'];
  var FLAT_ORDER = ['B', 'E', 'A', 'D', 'G', 'C', 'F'];
  function abcKey(v) {
    var m = /^\s*([A-G])([#b]?)\s*([A-Za-z]*)/.exec(v || '');
    if (!m || /^none/i.test(String(v).trim())) return { fifths: 0, name: 'C', sig: {} };
    var mode = m[3].toLowerCase().slice(0, 3) === 'maj' ? 'maj' : m[3].toLowerCase();
    if (mode.length > 3 && mode !== 'major' && mode !== 'minor') mode = mode.slice(0, 3);
    if (!Object.prototype.hasOwnProperty.call(MODE_SHIFT, mode)) mode = '';
    var base = KEY_FIFTHS[m[1] + m[2]];
    if (base === undefined) base = 0;
    var f = Math.max(-7, Math.min(7, base + MODE_SHIFT[mode]));
    var sig = {};
    if (f > 0) SHARP_ORDER.slice(0, f).forEach(function (l) { sig[l] = 1; });
    if (f < 0) FLAT_ORDER.slice(0, -f).forEach(function (l) { sig[l] = -1; });
    return { fifths: f, name: m[1] + m[2] + (MODE_SHIFT[mode] === -3 ? 'm' : mode && mode !== 'maj' ? mode : ''), sig: sig };
  }
  function frac(s, dflt) {
    var m = /^\s*(\d+)\s*\/\s*(\d+)\s*$/.exec(s || '');
    if (m && +m[2] > 0) return +m[1] / +m[2];
    return dflt;
  }

  /**
   * parseAbc(text) -> {
   *   title, meter: { num, den } | null, unit, tempo (quarter notes a minute), key: { name, fifths, sig },
   *   items: [{ type: 'note', notes: [{ midi, step, acc }], beats, chord?, tie?, tuplet? }
   *          | { type: 'rest', beats } | { type: 'bar', kind }],
   *   play: [{ midi: [..] (empty: a rest), beats, i }]   in playing order, repeats unfolded,
   *                                                       ties joined (i: the item it starts at)
   *   errors: [text] }
   * step: the note's line or space on the staff (C4 = 28, E4 = 30: the bottom line of the
   * treble staff); acc: the accidental written before it (1, -1, 0 natural, 2, -2) or null.
   * beats: in quarter notes.
   */
  function parseAbc(text) {
    var src = String(text == null ? '' : text).replace(/\r\n?/g, '\n');
    var out = { title: '', meter: { num: 4, den: 4 }, unit: 0.125, unitSet: false, tempo: 0, key: abcKey('C'), items: [], play: [], errors: [] };
    var music = [];
    src.split('\n').forEach(function (raw) {
      var line = raw.replace(/%.*$/, '');
      var h = /^\s*([A-Za-z]):(.*)$/.exec(line);
      if (h) {
        var f = h[1], v = h[2].trim();
        if (f === 'T' && !out.title) out.title = v;
        else if (f === 'M') {
          if (/^C\|$/.test(v)) out.meter = { num: 2, den: 2 };
          else if (/^C$/.test(v)) out.meter = { num: 4, den: 4 };
          else if (/^none$/i.test(v)) out.meter = null;
          else { var mm = /^(\d+)\s*\/\s*(\d+)$/.exec(v); if (mm) out.meter = { num: +mm[1], den: +mm[2] }; else out.errors.push('M:' + v); }
        } else if (f === 'L') { var u = frac(v, 0); if (u > 0) { out.unit = u; out.unitSet = true; } else out.errors.push('L:' + v); }
        else if (f === 'Q') {
          var q = /^(?:(\d+)\s*\/\s*(\d+)\s*=\s*)?(\d+)$/.exec(v.replace(/"[^"]*"/g, '').trim());
          if (q) out.tempo = Math.round(+q[3] * (q[1] ? (+q[1] / +q[2]) * 4 : 1));
          else out.errors.push('Q:' + v);
        } else if (f === 'K') music.push({ key: v });
        else if (f === 'w' || f === 'W') { /* lyrics: skipped */ }
        return;
      }
      if (line.trim()) music.push({ text: line });
    });
    if (!out.unitSet && out.meter && out.meter.num / out.meter.den < 0.75) out.unit = 0.0625;
    var unitBeats = out.unit * 4;

    var key = out.key, barAcc = {}, items = out.items;
    var pendingChord = null, tuplet = null, broken = null, lastNote = null;
    function pushNote(it) {
      if (pendingChord) { it.chord = pendingChord; pendingChord = null; }
      if (tuplet && tuplet.left > 0) { it.beats *= tuplet.ratio; it.tuplet = tuplet.p; tuplet.left--; if (!tuplet.left) tuplet = null; }
      if (broken && lastNote) {
        it.beats *= broken.next;
        broken = null;
      }
      items.push(it);
      if (it.type === 'note' || it.type === 'rest') lastNote = it;
    }
    function readLen(s, i) {
      var m = /^(\d*)(\/*)(\d*)/.exec(s.slice(i));
      var num = m[1] ? +m[1] : 1, slashes = m[2].length, den = 1;
      if (slashes) den = m[3] ? +m[3] : Math.pow(2, slashes);
      if (!num || !den) num = den = 1;
      return { v: num / den, len: m[0].length };
    }
    function noteAt(s, i) {
      var m = /^(\^\^|__|\^|_|=)?([A-Ga-g])([',]*)/.exec(s.slice(i));
      if (!m) return null;
      var letter = m[2].toUpperCase();
      var octave = m[2] === letter ? 4 : 5;
      for (var k = 0; k < m[3].length; k++) octave += m[3].charAt(k) === "'" ? 1 : -1;
      var acc = m[1] === '^' ? 1 : m[1] === '^^' ? 2 : m[1] === '_' ? -1 : m[1] === '__' ? -2 : m[1] === '=' ? 0 : null;
      var id = letter + octave;
      if (acc !== null) barAcc[id] = acc;
      var eff = barAcc[id] !== undefined ? barAcc[id] : (key.sig[letter] || 0);
      var midi = 12 * (octave + 1) + LETTER_PC[letter] + eff;
      return { note: { midi: midi, step: 'CDEFGAB'.indexOf(letter) + 7 * octave, acc: acc }, len: m[0].length };
    }

    music.forEach(function (row) {
      if (row.key !== undefined) { key = abcKey(row.key); if (!items.length) out.key = key; else items.push({ type: 'key', key: key }); return; }
      var s = row.text, i = 0;
      while (i < s.length) {
        var c = s.charAt(i);
        if (c === ' ' || c === '\t' || c === '\\' || c === '`') { i++; continue; }
        if (c === '"') {
          var e = s.indexOf('"', i + 1);
          if (e < 0) { out.errors.push('"'); break; }
          var chordText = s.slice(i + 1, e).trim();
          if (parseChord(chordText)) pendingChord = chordText;
          i = e + 1; continue;
        }
        if (c === '!' || c === '+') {
          var e2 = s.indexOf(c, i + 1);
          i = e2 < 0 ? s.length : e2 + 1; continue;
        }
        if (c === '{') { var e3 = s.indexOf('}', i + 1); i = e3 < 0 ? s.length : e3 + 1; continue; }
        if ('~.HLMOPSTuv'.indexOf(c) >= 0 && i + 1 < s.length && /[\^_=A-Ga-g[]/.test(s.charAt(i + 1))) { i++; continue; }
        if (c === '(' && /\d/.test(s.charAt(i + 1))) {
          var p = +s.charAt(i + 1);
          var ratio = p === 2 ? 1.5 : p === 3 ? 2 / 3 : p === 4 ? 0.75 : p === 6 ? 2 / 3 : null;
          if (ratio) tuplet = { p: p, ratio: ratio, left: p };
          else out.errors.push('(' + p);
          i += 2; continue;
        }
        if (c === '>' || c === '<') {
          if (lastNote) {
            var dot = 1;
            while (s.charAt(i + dot) === c) dot++;
            var a = dot === 1 ? 0.5 : dot === 2 ? 0.75 : 0.875;
            if (c === '>') { lastNote.beats *= 1 + a; broken = { next: 1 - a }; }
            else { lastNote.beats *= 1 - a; broken = { next: 1 + a }; }
            i += dot; continue;
          }
          i++; continue;
        }
        if (c === '-') { if (lastNote && lastNote.type === 'note') lastNote.tie = true; i++; continue; }
        // bar lines, repeats, endings
        var b = /^(:*\|\]|\|\]|\[\||:*\|\|?:*|::|\[?[12](?![\d/])|:+)/.exec(s.slice(i));
        if (b && (c === '|' || c === ':' || (c === '[' && /^\[(\||[12])/.test(s.slice(i))))) {
          var tok = b[0];
          var ending = /([12])$/.exec(tok);
          var bar = tok.replace(/\[?[12]$/, '');
          if (bar) {
            var kind = /^:+\|*:+$|^::$/.test(bar) ? 'both' : /^:/.test(bar) ? 'end' : /:$/.test(bar) ? 'start' : /\]|\|\|/.test(bar) ? 'double' : 'bar';
            items.push({ type: 'bar', kind: kind });
            barAcc = {};
          }
          if (ending) items.push({ type: 'ending', n: +ending[1] });
          i += tok.length;
          // "|1" / ":|2": the ending's number right after the bar
          var en = /^\s*\[?([12])(?![\d/])/.exec(s.slice(i));
          if (bar && !ending && en && /^[\[12]/.test(s.slice(i))) { items.push({ type: 'ending', n: +en[1] }); i += en[0].length; }
          continue;
        }
        if (c === '[' && /^\[[\^_=A-Ga-g]/.test(s.slice(i))) {
          var close = s.indexOf(']', i);
          if (close < 0) { out.errors.push('['); break; }
          var inner = s.slice(i + 1, close), j = 0, notes = [], beatsIn = null;
          while (j < inner.length) {
            var nn = noteAt(inner, j);
            if (!nn) { j++; continue; }
            j += nn.len;
            var l0 = readLen(inner, j); j += l0.len;
            if (beatsIn === null) beatsIn = l0.v;
            notes.push(nn.note);
          }
          i = close + 1;
          var l1 = readLen(s, i); i += l1.len;
          if (notes.length) pushNote({ type: 'note', notes: notes, beats: unitBeats * (beatsIn || 1) * l1.v });
          continue;
        }
        if (c === 'z' || c === 'x') { i++; var lr = readLen(s, i); i += lr.len; pushNote({ type: 'rest', beats: unitBeats * lr.v }); continue; }
        if (c === 'Z') {
          i++; var lz = /^\d*/.exec(s.slice(i))[0]; i += lz.length;
          var barBeats = out.meter ? out.meter.num * 4 / out.meter.den : 4;
          pushNote({ type: 'rest', beats: barBeats * (lz ? +lz : 1), whole: true });
          continue;
        }
        var n1 = noteAt(s, i);
        if (n1) {
          i += n1.len;
          var ln = readLen(s, i); i += ln.len;
          pushNote({ type: 'note', notes: [n1.note], beats: unitBeats * ln.v });
          continue;
        }
        out.errors.push(c);
        i++;
      }
    });

    // play order: unfold |: … :| once, with [1 / [2 endings; join ties
    var seq = [], i2 = 0, repStart = 0, pass = 1, guard = 0;
    while (i2 < items.length && guard++ < 50000) {
      var it = items[i2];
      if (it.type === 'bar') {
        if (it.kind === 'start') { if (pass === 1) repStart = i2 + 1; i2++; continue; }
        if (it.kind === 'end' || it.kind === 'both') {
          if (pass === 1) { pass = 2; i2 = repStart; continue; }
          pass = 1; repStart = i2 + 1; i2++; continue;
        }
        i2++; continue;
      }
      if (it.type === 'ending') {
        if (it.n === 1 && pass === 2) {
          // the second time through: skip the first ending, past the bar that repeats it
          var k2 = i2 + 1;
          while (k2 < items.length && !(items[k2].type === 'bar' && (items[k2].kind === 'end' || items[k2].kind === 'both'))) k2++;
          pass = 1; repStart = k2 + 1; i2 = k2 + 1; continue;
        }
        i2++; continue;
      }
      if (it.type === 'note' || it.type === 'rest') {
        var prev = seq[seq.length - 1];
        var midi = it.type === 'note' ? it.notes.map(function (x) { return x.midi; }) : [];
        if (prev && prev.tie && it.type === 'note' && prev.midi.join() === midi.join()) {
          prev.beats += it.beats; prev.tie = !!it.tie;
        } else seq.push({ midi: midi, beats: it.beats, i: i2, tie: !!it.tie });
      }
      i2++;
    }
    out.play = seq.map(function (x) { return { midi: x.midi, beats: x.beats, i: x.i }; });
    delete out.unitSet;
    return out;
  }

  // ---------------------------------------------------------------
  // Song of the day
  // ---------------------------------------------------------------
  // A song for a day number (days since 1970): the same all day, a different one the next
  function ofTheDay(ids, dayNumber) {
    if (!ids.length) return null;
    var list = ids.slice().sort();
    return list[((dayNumber % list.length) + list.length) % list.length];
  }

  var api = {
    SHARP: SHARP, FLAT: FLAT, QUALITIES: QUALITIES, SUFFIXES: SUFFIXES, QUALITY_NAMES: QUALITY_NAMES, OPEN_MIDI: OPEN_MIDI,
    noteName: noteName, fold: fold, mod12: mod12,
    parseChord: parseChord, chordPcs: chordPcs, chordName: chordName, transposeText: transposeText, chordKey: chordKey, flatKey: flatKey,
    guitarShape: guitarShape, shapesFor: shapesFor, fingersFor: fingersFor, soundingPcs: soundingPcs, shapeMidi: shapeMidi, span: span, easyShape: easyShape,
    pianoVoicing: pianoVoicing, bestCapo: bestCapo,
    parseSong: parseSong, songKey: songKey, plainText: plainText, firstLine: firstLine, splitLine: splitLine,
    parseAbc: parseAbc, abcKey: abcKey,
    ofTheDay: ofTheDay
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CancioneroEngine = api;
})(typeof window !== 'undefined' ? window : this);
