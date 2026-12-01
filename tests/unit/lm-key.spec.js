// @ts-check
// Little Maestro — Change the key (js/lm-key.js): moving a song higher or
// lower, spelling it for the new key, major ↔ minor, and fitting the
// on-screen keyboard. Pitches are checked against midi numbers worked out
// here from scratch, not with the module's own helpers.
const { test, expect } = require('@playwright/test');
const LMKey = require('../../js/lm-key.js');
const LMScore = require('../../js/lm-score.js');
const { loadSongs } = require('../../tools/check-songs.js');

const SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const midi = (p) => {
  const m = /^([A-G])(#|b)?(\d)$/.exec(p);
  if (!m) throw new Error('bad pitch ' + p);
  return SEMI[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + (+m[3] + 1) * 12;
};
const notesOf = (song) => LMScore.compile(song).notes;

// Invented test songs (not real pieces)
const scoreSong = (rh, lh, key = 'C', extra = {}) => ({
  id: 1, title: 'Test', bpm: { normal: 80 },
  score: { time: '4/4', key, rh, lh }, ...extra,
});
const legacySong = (names, extra = {}) => ({
  id: 2, title: 'Old test',
  notes: names.map((n, i) => ({ note: n, duration: 'quarter', hand: 'right', finger: (i % 5) + 1 })), ...extra,
});

const C_TUNE = scoreSong('C4q:1 D4q:2 E4q:3 F4q:4 | G4q:5 A4q B4q C5q | C5w', 'C3+E3+G3w:5,3,1 | G2+B2+D3+F3w | C3w');

test.describe('Home key', () => {
  test('a score song uses its key signature', () => {
    expect(LMKey.home(scoreSong('G4w', 'G3w', 'G'))).toMatchObject({ pc: 7, mode: 'major', name: 'G' });
    expect(LMKey.home(scoreSong('A4w', 'A3w', 'Am'))).toMatchObject({ pc: 9, mode: 'minor', name: 'Am' });
    expect(LMKey.home(scoreSong('Bb4w', 'Bb2w', 'Bb'))).toMatchObject({ pc: 10, mode: 'major' });
  });

  test('a C signature ending on A with a minor third reads as A minor', () => {
    expect(LMKey.home(scoreSong('A4q C5q E5q C5q | A4w', 'A2w | A2w', 'C'))).toMatchObject({ pc: 9, mode: 'minor' });
  });

  test('an old note-list song: tonic from the notes, mode from the third', () => {
    expect(LMKey.home(legacySong(['C4', 'D4', 'E4', 'F4', 'G4', 'E4', 'D4', 'C4']))).toMatchObject({ pc: 0, mode: 'major' });
    expect(LMKey.home(legacySong(['A3', 'B3', 'C4', 'D4', 'E4', 'C4', 'B3', 'A3']))).toMatchObject({ pc: 9, mode: 'minor' });
    expect(LMKey.home(legacySong(['G4', 'A4', 'B4', 'C5', 'D5', 'F#4', 'G4']))).toMatchObject({ pc: 7, mode: 'major' });
  });

  test('no third over the tonic: mode unknown, so the Major/Minor switch is hidden', () => {
    const h = LMKey.home(legacySong(['C4', 'D4', 'C4', 'G4', 'C4']));
    expect(h.pc).toBe(0);
    expect(h.mode).toBe(null);
  });

  test('a song can say its own home key (`key` field)', () => {
    expect(LMKey.home(legacySong(['E4', 'E4', 'E4', 'G4', 'C4'], { key: 'C' }))).toMatchObject({ pc: 0, mode: 'major' });
    expect(LMKey.home(legacySong(['C4', 'D4', 'E4'], { key: 'Am' }))).toMatchObject({ pc: 9, mode: 'minor' });
  });
});

test.describe('Transpose', () => {
  test('nothing chosen → the very same song object (Original)', () => {
    expect(LMKey.transform(C_TUNE, { semis: 0, mode: null })).toBe(C_TUNE);
    expect(LMKey.transform(C_TUNE, { semis: 0, mode: 'major' })).toBe(C_TUNE);
  });

  test('every step from 5 lower to 6 higher moves every note by exactly that, fingers and rhythm kept', () => {
    const base = notesOf(C_TUNE);
    for (let s = -5; s <= 6; s++) {
      const t = LMKey.transform(C_TUNE, { semis: s });
      const moved = notesOf(t);
      expect(moved.length).toBe(base.length);
      const oct = t === C_TUNE ? 0 : t.keyInfo.octave;
      moved.forEach((n, i) => {
        expect(midi(n.spelled)).toBe(midi(base[i].spelled) + s + oct);
        expect(LMScore.midiOf(n.note)).toBe(midi(n.spelled));
        expect(n.finger).toBe(base[i].finger);
        expect(n.t).toBe(base[i].t);
        expect(n.beats).toBe(base[i].beats);
        expect(n.hand).toBe(base[i].hand);
      });
    }
  });

  test('steps past the ends are clamped (5 lower … 6 higher: each key once)', () => {
    expect(LMKey.transform(C_TUNE, { semis: 9 }).keyInfo.semis).toBe(6);
    expect(LMKey.transform(C_TUNE, { semis: -9 }).keyInfo.semis).toBe(-5);
  });

  test('the saved song is never changed', () => {
    const before = JSON.stringify(C_TUNE);
    LMKey.transform(C_TUNE, { semis: 3, mode: 'minor' });
    const old = legacySong(['C4', 'E4', 'G4']);
    const oldBefore = JSON.stringify(old);
    LMKey.transform(old, { semis: -2 });
    expect(JSON.stringify(C_TUNE)).toBe(before);
    expect(JSON.stringify(old)).toBe(oldBefore);
  });
});

test.describe('Spelling', () => {
  const scaleIn = (semis, mode) => notesOf(LMKey.transform(scoreSong('C4q D4q E4q F4q | G4q A4q B4q C5q', '', 'C'), { semis, mode }))
    .map(n => n.spelled.replace(/\d/, ''));

  test('major scales use the key\'s own sharps or flats, one letter each', () => {
    expect(scaleIn(2)).toEqual(['D', 'E', 'F#', 'G', 'A', 'B', 'C#', 'D']);
    expect(scaleIn(5)).toEqual(['F', 'G', 'A', 'Bb', 'C', 'D', 'E', 'F']);
    expect(scaleIn(-2)).toEqual(['Bb', 'C', 'D', 'Eb', 'F', 'G', 'A', 'Bb']);
    expect(scaleIn(1)).toEqual(['Db', 'Eb', 'F', 'Gb', 'Ab', 'Bb', 'C', 'Db']);
    expect(scaleIn(4)).toEqual(['E', 'F#', 'G#', 'A', 'B', 'C#', 'D#', 'E']);
    expect(scaleIn(-1)).toEqual(['B', 'C#', 'D#', 'E', 'F#', 'G#', 'A#', 'B']);
    for (let s = -5; s <= 6; s++) {
      const names = scaleIn(s);
      // seven different letters, never a sharp and a flat together
      expect(new Set(names.slice(0, 7).map(n => n[0])).size).toBe(7);
      expect(names.some(n => n.includes('#')) && names.some(n => n.includes('b'))).toBe(false);
    }
  });

  test('the key signature follows: D major, F major, E♭ minor', () => {
    expect(LMKey.transform(C_TUNE, { semis: 2 }).score.key).toBe('D');
    expect(LMKey.transform(C_TUNE, { semis: 5 }).score.key).toBe('F');
    expect(LMKey.transform(C_TUNE, { semis: 3, mode: 'minor' }).score.key).toBe('Ebm');
    expect(LMKey.transform(C_TUNE, { semis: 3, mode: 'minor' }).keyInfo.label).toBe('E♭ minor');
  });

  test('an old note-list song gets a key signature for its sheet', () => {
    const t = LMKey.transform(legacySong(['C4', 'E4', 'G4', 'B4', 'C5']), { semis: 2 });
    expect(t.sheetKey).toBe('D');
    expect(t.notes.map(n => n.note)).toEqual(['D4', 'F#4', 'A4', 'C#5', 'D5']);
    expect(LMScore.compile(t).key).toBe('D');
  });

  test('a chromatic note is spelled by interval (F♯ in C → G♯ in D, B♭ … in F)', () => {
    const song = scoreSong('C4q F#4q G4h | C4w', '', 'C');
    expect(notesOf(LMKey.transform(song, { semis: 2 })).map(n => n.spelled)).toEqual(['D4', 'G#4', 'A4', 'D4']);
    expect(notesOf(LMKey.transform(song, { semis: 5 })).map(n => n.spelled)).toEqual(['F4', 'B4', 'C5', 'F4']);
  });

  test('never a double sharp or flat: falls back to the key\'s side', () => {
    const song = scoreSong('C4q C#4q D4q D#4q | E4q F4q F#4q G4q | G#4q A4q A#4q B4q | C5w', '', 'C');
    for (let s = -5; s <= 6; s++) {
      for (const mode of [null, 'minor']) {
        const t = LMKey.transform(song, { semis: s, mode });
        notesOf(t).forEach(n => expect(n.spelled).toMatch(/^[A-G](#|b)?\d$/));
      }
    }
  });
});

test.describe('Major ↔ minor', () => {
  test('major → parallel natural minor lowers 3, 6 and 7 only', () => {
    const t = LMKey.transform(C_TUNE, { semis: 0, mode: 'minor' });
    expect(t.keyInfo.label).toBe('C minor');
    expect(t.score.key).toBe('Cm');
    expect(notesOf(t).filter(n => n.hand === 'right').map(n => n.spelled))
      .toEqual(['C4', 'D4', 'Eb4', 'F4', 'G4', 'Ab4', 'Bb4', 'C5', 'C5']);
    // Left hand: C–E♭–G, then G–B♭–D–F
    expect(notesOf(t).filter(n => n.hand === 'left').map(n => n.spelled))
      .toEqual(['C3', 'Eb3', 'G3', 'G2', 'Bb2', 'D3', 'F3', 'C3']);
  });

  test('minor and a new key together (D minor: B♭, C natural)', () => {
    const t = LMKey.transform(C_TUNE, { semis: 2, mode: 'minor' });
    expect(t.keyInfo.label).toBe('D minor');
    expect(notesOf(t).filter(n => n.hand === 'right').map(n => n.spelled))
      .toEqual(['D4', 'E4', 'F4', 'G4', 'A4', 'Bb4', 'C5', 'D5', 'D5']);
  });

  test('a minor song can go major the reverse way (raise 3, 6, 7)', () => {
    const am = scoreSong('A3q B3q C4q D4q | E4q F4q G4q A4q | A4w', 'A2w | E2w | A2w', 'Am');
    const t = LMKey.transform(am, { semis: 0, mode: 'major' });
    expect(t.keyInfo.label).toBe('A major');
    expect(t.score.key).toBe('A');
    expect(notesOf(t).filter(n => n.hand === 'right').map(n => n.spelled))
      .toEqual(['A3', 'B3', 'C#4', 'D4', 'E4', 'F#4', 'G#4', 'A4', 'A4']);
  });

  test('asking for the mode a song is already in changes nothing', () => {
    const am = scoreSong('A4w', 'A2w', 'Am');
    expect(LMKey.transform(am, { semis: 0, mode: 'minor' })).toBe(am);
  });

  test('no mode switch for a song with no third', () => {
    const open5 = legacySong(['C4', 'G4', 'C4', 'G4', 'C4']);
    expect(LMKey.transform(open5, { semis: 0, mode: 'minor' })).toBe(open5);
  });
});

test.describe('Octave fit', () => {
  test('octaveFit picks the smallest octave move that keeps notes on C2–C6', () => {
    expect(LMKey.octaveFit([60, 64, 67])).toBe(0);
    expect(LMKey.octaveFit([80, 84, 86])).toBe(-12);
    expect(LMKey.octaveFit([34, 40, 48])).toBe(12);
    expect(LMKey.octaveFit([20, 30])).toBe(24);
  });

  test('a song near the top moved higher drops an octave instead of leaving the keyboard', () => {
    const high = scoreSong('G5q A5q B5q C6q | C6w', '', 'C');
    const t = LMKey.transform(high, { semis: 4 });
    expect(t.keyInfo.octave).toBe(-12);
    notesOf(t).forEach(n => {
      expect(midi(n.spelled)).toBeGreaterThanOrEqual(36);
      expect(midi(n.spelled)).toBeLessThanOrEqual(84);
    });
    expect(notesOf(t).map(n => n.spelled)).toEqual(['B4', 'C#5', 'D#5', 'E5', 'E5']);
  });

  test('a song near the bottom moved lower goes up an octave', () => {
    const low = scoreSong('C4w', 'C2q D2q E2q C2q', 'C');
    const t = LMKey.transform(low, { semis: -3 });
    expect(t.keyInfo.octave).toBe(12);
    expect(notesOf(t).filter(n => n.hand === 'left').map(n => n.spelled)).toEqual(['A2', 'B2', 'C#3', 'A2']);
  });
});

test.describe('Every song in the app', () => {
  test('moves to all 12 keys, major and minor: compiles, same notes and rhythm, nothing new off the keyboard', () => {
    const songs = loadSongs();
    const fails = [];
    const offKb = (c) => c.notes.filter(n => { const m = LMScore.midiOf(n.note); return m < 36 || m > 84; }).length;
    songs.forEach(s => {
      const base = LMScore.compile(s);
      const lo = Math.min(...base.notes.map(n => LMScore.midiOf(n.note)));
      const hi = Math.max(...base.notes.map(n => LMScore.midiOf(n.note)));
      for (let semis = -5; semis <= 6; semis++) {
        for (const mode of [null, 'major', 'minor']) {
          let c;
          try { c = LMScore.compile(LMKey.transform(s, { semis, mode })); } catch (e) { fails.push(s.id + ' ' + semis + ' ' + mode + ': ' + e.message); continue; }
          if (c.notes.length !== base.notes.length) fails.push(s.id + ' note count');
          if (c.notes.some((n, i) => n.t !== base.notes[i].t || n.beats !== base.notes[i].beats || n.finger !== base.notes[i].finger)) fails.push(s.id + ' rhythm/fingers');
          // A song that fits the keyboard with room to spare keeps fitting
          if (hi - lo <= 48 - 12 && offKb(c) > offKb(base)) fails.push(s.id + ' ' + semis + ' ' + mode + ' off keyboard');
        }
      }
    });
    expect(fails.slice(0, 15)).toEqual([]);
  });
});
