// @ts-check
// js/cancionero-engine.js in Node: reading chords (English and Spanish names),
// transposing with sharps or flats and a capo, the guitar and piano voicings
// of every chord we know, the songbook's ChordPro dialect and the ABC subset.
// Every verse here is invented, or a traditional nursery rhyme in the public
// domain; no song's lyrics are copied.
const { test, expect } = require('@playwright/test');
const E = require('../../js/cancionero-engine.js');

const name = (text, o) => E.chordName(/** @type {any} */ (E.parseChord(text)), o);

test.describe('reading a chord', () => {
  test('English names, accidentals, the suffixes we know, a slash bass', () => {
    expect(E.parseChord('Am')).toMatchObject({ root: 9, q: 'm', suffix: 'm', bass: null, latin: false, approx: false });
    expect(E.parseChord('F#m7')).toMatchObject({ root: 6, rootAcc: 1, q: 'm7' });
    expect(E.parseChord('Bb')).toMatchObject({ root: 10, rootAcc: -1, q: 'maj' });
    expect(E.parseChord('B♭maj7')).toMatchObject({ root: 10, q: 'maj7' });
    expect(E.parseChord('C/E')).toMatchObject({ root: 0, q: 'maj', bass: 4 });
    expect(E.parseChord('D/F#')).toMatchObject({ root: 2, bass: 6, bassAcc: 1 });
    expect(E.parseChord('Ab/Gb')).toMatchObject({ root: 8, bass: 6, bassAcc: -1 });
    const q = (s) => /** @type {any} */ (E.parseChord(s)).q;
    expect(['C7M', 'CΔ', 'Cmaj7', 'CM7'].map(q)).toEqual(['maj7', 'maj7', 'maj7', 'maj7']);
    expect(['C°', 'Cdim', 'Co'].map(q)).toEqual(['dim', 'dim', 'dim']);
    expect(['C°7', 'Cdim7'].map(q)).toEqual(['dim7', 'dim7']);
    expect(['Cø', 'Cm7b5', 'Cm7(b5)'].map(q)).toEqual(['m7b5', 'm7b5', 'm7b5']);
    expect(['C+', 'Caug', 'C+5'].map(q)).toEqual(['aug', 'aug', 'aug']);
    // C#5 is a power chord on C sharp, not C augmented
    expect(E.parseChord('C#5')).toMatchObject({ root: 1, q: '5' });
    expect(['Csus', 'Csus4', 'Csus2', 'C7sus4', 'C6', 'Cm6', 'C9', 'Cm9', 'Cadd9', 'C5', 'Cmmaj7', 'C-'].map(q))
      .toEqual(['sus4', 'sus4', 'sus2', '7sus4', '6', 'm6', '9', 'm9', 'add9', '5', 'mmaj7', 'm']);
  });

  test('Spanish names: Do Re Mi Fa Sol La Si, with a capital, and "La m" with a space', () => {
    expect(E.parseChord('Lam')).toMatchObject({ root: 9, q: 'm', latin: true });
    expect(E.parseChord('La m')).toMatchObject({ root: 9, q: 'm', suffix: 'm' });
    expect(E.parseChord('Fa#m7')).toMatchObject({ root: 6, q: 'm7', latin: true });
    expect(E.parseChord('Sib/Re')).toMatchObject({ root: 10, bass: 2 });
    expect(E.parseChord('Sol7')).toMatchObject({ root: 7, q: '7' });
    expect(E.parseChord('Mi')).toMatchObject({ root: 4, q: 'maj' });
    expect(E.parseChord('DO')).toMatchObject({ root: 0 });
    // English D minor is not Spanish "Do"
    expect(E.parseChord('Dm')).toMatchObject({ root: 2, q: 'm', latin: false });
  });

  test('what is not a chord: words, notes to the singer, nothing', () => {
    for (const s of ['a', 'do', 'la', 'N.C.', '*riff', 'x2', '', '   ', 'Hello', 'H7', 'C'.repeat(30)]) expect(E.parseChord(s), s).toBe(null);
    expect(E.parseChord(null)).toBe(null);
    // a suffix we don't know still reads, marked approximate (its diagram is the nearest we know)
    expect(E.parseChord('C7#9')).toMatchObject({ q: '7', approx: true, suffix: '7#9' });
    expect(E.parseChord('Cm11')).toMatchObject({ q: 'm7', approx: true });
    expect(E.parseChord('Am7add9add11sus')).toMatchObject({ root: 9, q: 'm7', approx: true });
  });
});

test.describe('transposing', () => {
  test('as written when not moved; moved, with the key choosing sharps or flats', () => {
    expect(name('Bb', { t: 0 })).toBe('Bb');
    expect(name('A#', { t: 0 })).toBe('A#');
    expect(name('Am', { t: 2 })).toBe('Bm');
    expect(name('G', { t: 1, flatKey: true })).toBe('Ab');
    expect(name('G', { t: 1, flatKey: false })).toBe('G#');
    expect(name('E7', { t: -1, flatKey: true })).toBe('Eb7');
    // forced
    expect(name('C#m', { t: 0, acc: 'flat' })).toBe('Dbm');
    expect(name('Eb', { t: 0, acc: 'sharp' })).toBe('D#');
    // around the octave
    expect(name('B', { t: 1 })).toBe('C');
    expect(name('C', { t: -1 })).toBe('B');
    expect(name('C', { t: 12 })).toBe('C');
    // the suffix stays as written
    expect(name('Fmaj7', { t: 2 })).toBe('Gmaj7');
    expect(name('F7M', { t: 2 })).toBe('G7M');
    expect(E.transposeText('N.C.', { t: 3 })).toBe('N.C.');
  });

  test('slash chords move both notes', () => {
    expect(name('C/E', { t: 2 })).toBe('D/F#');
    expect(name('Am/G', { t: 3, flatKey: true })).toBe('Cm/Bb');
    expect(name('D/F#', { t: -2 })).toBe('C/E');
    expect(name('Sib/Re', { t: 2 })).toBe('Do/Mi');
  });

  test('English and Spanish names, either way', () => {
    expect(name('Am', { t: 0, notation: 'latin' })).toBe('Lam');
    expect(name('F#7', { t: 0, notation: 'latin' })).toBe('Fa#7');
    expect(name('Lam', { t: 0, notation: 'en' })).toBe('Am');
    expect(name('Sol7', { t: 2, notation: 'en' })).toBe('A7');
    expect(name('Lam', { t: 3 })).toBe('Dom');
    expect(name('Bb/D', { t: 0, notation: 'latin' })).toBe('Sib/Re');
  });

  test('the key decides: flat keys major and minor', () => {
    const fk = (s) => E.flatKey(/** @type {any} */ (E.parseChord(s)));
    expect(['F', 'Bb', 'Eb', 'Ab', 'Db', 'Dm', 'Gm', 'Cm', 'Fm'].map(fk)).toEqual(Array(9).fill(true));
    expect(['C', 'G', 'D', 'A', 'E', 'B', 'F#', 'Am', 'Em', 'Bm', 'F#m', 'C#m'].map(fk)).toEqual(Array(12).fill(false));
  });

  test('a capo: the shapes are the sounding chords moved down', () => {
    // a song in Bb with a capo on 3 is played with G shapes
    expect(name('Bb', { t: -3 })).toBe('G');
    expect(name('Gm', { t: -3, flatKey: false })).toBe('Em');
    // the best capo for Eb, Ab, Bb, Cm is the one with the most open shapes (3: C F G Am)
    const chords = ['Eb', 'Ab', 'Bb', 'Cm'].map(c => /** @type {any} */ (E.parseChord(c)));
    expect(E.bestCapo(chords)).toEqual({ capo: 3, easy: 4 });
    // already easy: no capo
    expect(E.bestCapo(['G', 'C', 'D', 'Em'].map(c => /** @type {any} */ (E.parseChord(c)))).capo).toBe(0);
  });
});

test.describe('voicings', () => {
  const pcsOf = (frets) => E.soundingPcs(frets);
  test('every chord of every quality has a guitar shape: its own notes, the root and the third, a hand span', () => {
    let n = 0;
    for (let root = 0; root < 12; root++) {
      for (const q of Object.keys(E.QUALITIES)) {
        const ch = { root, q, suffix: '', bass: null };
        const g = /** @type {any} */ (E.guitarShape(ch));
        const label = E.noteName(root, 'sharp', 'en') + q;
        expect(g, label).toBeTruthy();
        expect(g.frets).toHaveLength(6);
        expect(g.fingers).toHaveLength(6);
        const chordPcs = E.chordPcs(ch), snd = pcsOf(g.frets);
        expect(snd.every(p => chordPcs.includes(p)), label + ' ' + g.frets).toBe(true);
        expect(snd.includes(root), label).toBe(true);
        const third = E.QUALITIES[q].find(i => i === 3 || i === 4);
        if (third !== undefined) expect(snd.includes((root + third) % 12), label + ' third').toBe(true);
        expect(snd.length, label).toBeGreaterThanOrEqual(q === '5' ? 2 : 3);
        expect(E.span(g.frets), label).toBeLessThanOrEqual(4);
        expect(Math.max(...g.frets), label).toBeLessThanOrEqual(15);
        g.frets.forEach((f, s) => {
          if (f > 0) expect(g.fingers[s], label).toBeGreaterThanOrEqual(1);
          expect(g.fingers[s]).toBeLessThanOrEqual(4);
        });
        n++;
      }
    }
    expect(n).toBe(12 * 20);
  });

  test('every chord has a piano voicing: the bass under middle C, every note of the chord in the octave above', () => {
    for (let root = 0; root < 12; root++) {
      for (const q of Object.keys(E.QUALITIES)) {
        const ch = { root, q, suffix: '', bass: null };
        const v = /** @type {any} */ (E.pianoVoicing(ch));
        expect(v.lh).toEqual([48 + root]);
        v.rh.forEach(m => { expect(m).toBeGreaterThanOrEqual(60); expect(m).toBeLessThanOrEqual(71); });
        const want = E.QUALITIES[q].filter(i => E.QUALITIES[q].length <= 4 || i !== 7).map(i => (root + i) % 12).sort((a, b) => a - b);
        expect(v.rh.map(m => m % 12).sort((a, b) => a - b), E.noteName(root) + q).toEqual(want);
      }
    }
    expect(E.pianoVoicing('D/F#')).toEqual({ lh: [54], rh: [62, 66, 69] });
  });

  test('the shapes guitarists know', () => {
    const f = (c) => /** @type {any} */ (E.guitarShape(c)).frets.map(x => x < 0 ? 'x' : x).join('');
    expect(['C', 'G', 'D', 'A', 'E', 'Am', 'Em', 'Dm', 'F', 'Bm', 'B7', 'E7', 'A7', 'D7', 'G7', 'C7', 'Cmaj7', 'Fmaj7'].map(f))
      .toEqual(['x32010', '320003', 'xx0232', 'x02220', '022100', 'x02210', '022000', 'xx0231', '133211', 'x24432', 'x21202', '020100', 'x02020', 'xx0212', '320001', 'x32310', 'x32000', 'xx3210']);
    expect(f('Bb')).toBe('x13331');
    expect(f('F#m')).toBe('244222');
    expect(f('Edim7')).toBe('xx2323');
    // Spanish names give the same shapes
    expect(f('Lam')).toBe('x02210');
    expect(/** @type {any} */ (E.guitarShape('F')).fingers).toEqual([1, 3, 4, 2, 1, 1]);
    expect(E.guitarShape('N.C.')).toBe(null);
  });

  test('slash chords: the bass on the lowest string that reaches it', () => {
    const f = (c) => /** @type {any} */ (E.guitarShape(c)).frets.map(x => x < 0 ? 'x' : x).join('');
    expect(f('D/F#')).toBe('2x0232');
    expect(f('C/G')).toBe('332010');
    expect(f('G/B')).toBe('x20003');
    expect(f('C/E')).toBe('032010');
    expect(f('Am/G')).toBe('302210');
    expect(f('F/C')).toBe('x33211');
    expect(f('D/C')).toBe('x30232');
    // every major, minor, 7 and m7 chord over every other bass gets its bass at the bottom
    for (const q of ['maj', 'm', '7', 'm7']) {
      for (let root = 0; root < 12; root++) {
        for (let bass = 0; bass < 12; bass++) {
          if (bass === root) continue;
          const g = /** @type {any} */ (E.guitarShape({ root, q, suffix: '', bass }));
          const low = g.frets.findIndex(x => x >= 0);
          expect((E.OPEN_MIDI[low] + g.frets[low]) % 12, E.noteName(root) + q + '/' + E.noteName(bass)).toBe(bass);
          expect(g.bassMissing).toBe(false);
        }
      }
    }
  });
});

test.describe('ChordPro', () => {
  // invented verses
  const SONG = [
    '{title: La canción del patio}',
    '{key: Am}',
    '{capo: 2}',
    '{tempo: 88}',
    '# a note for whoever edits: not shown',
    '[Am]Bajo el par[E7]rón de la ca[Am]sa',
    'cantamos to[Dm]dos a la [E7]vez',
    '',
    'Estribillo:',
    '[C]La la [G7]la, la [C]noche',
    '[F]llega y se [E7]va',
    '',
    'Estrofa 2:',
    '[Am]Otra vez la [E7]misma',
    '',
    'Estribillo',
    '',
    '{c: más lento}',
    'Final: [Am] [E7] | [Am]'
  ].join('\n');

  test('chords over syllables, mid-word too', () => {
    const s = E.parseSong(SONG);
    const first = s.sections[0].lines[0];
    expect(first.type).toBe('lyrics');
    expect(first.parts).toEqual([
      { c: 'Am', t: 'Bajo el par' }, { c: 'E7', t: 'rón de la ca' }, { c: 'Am', t: 'sa' }
    ]);
    expect(E.splitLine('sin acordes')).toEqual([{ c: null, t: 'sin acordes' }]);
    expect(E.splitLine('fin[G]')).toEqual([{ c: null, t: 'fin' }, { c: 'G', t: '' }]);
  });

  test('about the song, sections, labels, "the chorus again", notes and comments', () => {
    const s = E.parseSong(SONG);
    expect(s.meta).toMatchObject({ title: 'La canción del patio', key: 'Am', capo: 2, tempo: 88 });
    expect(s.sections.map(x => [x.kind, x.label])).toEqual([
      ['plain', ''], ['chorus', 'Estribillo'], ['verse', 'Estrofa 2'], ['ref', 'Estribillo'], ['plain', ''], ['other', 'Final']
    ]);
    expect(s.sections[4].lines).toEqual([{ type: 'comment', text: 'más lento' }]);
    expect(s.sections[5].lines[0].type).toBe('chords');
    expect(JSON.stringify(s)).not.toContain('a note for whoever edits');
    // chords once each, as written, in order of first use
    expect(s.chords.map(c => c.text)).toEqual(['Am', 'E7', 'Dm', 'C', 'G7', 'F']);
    // played in order, the chorus twice
    expect(s.sequence).toEqual(['Am', 'E7', 'Am', 'Dm', 'E7', 'C', 'G7', 'C', 'F', 'E7', 'Am', 'E7', 'C', 'G7', 'C', 'F', 'E7', 'Am', 'E7', 'Am']);
    expect(E.songKey(s)).toMatchObject({ root: 9, q: 'm' });
  });

  test('ChordPro section directives with labels, and {chorus}', () => {
    const s = E.parseSong('{start_of_verse: Primera}\n[G]uno\n{end_of_verse}\n{soc}\n[C]coro [D]coro\n{eoc}\n{sov}\n[G]dos\n{eov}\n{chorus: Coro final}');
    expect(s.sections.map(x => [x.kind, x.label])).toEqual([['verse', 'Primera'], ['chorus', ''], ['verse', ''], ['ref', 'Coro final']]);
    expect(s.sequence).toEqual(['G', 'C', 'D', 'G', 'C', 'D']);
    const t = E.parseSong('{start_of_verse label="Segunda"}\n[Em]tres\n{eov}');
    expect(t.sections[0].label).toBe('Segunda');
  });

  test('empty chords, notes in brackets, odd input', () => {
    const s = E.parseSong('[]hola [ ]mundo [*rasgueo] [N.C.] fin [Am');
    const parts = s.sections[0].lines[0].parts;
    expect(parts).toEqual([{ c: null, t: 'hola mundo ' }, { c: '*rasgueo', t: ' ' }, { c: 'N.C.', t: ' fin [Am' }]);
    expect(s.chords).toEqual([]);
    expect(s.hasChords).toBe(false);
    // nothing, null, only blank lines, only directives
    for (const x of ['', null, undefined, '\n\n\n', '{title: x}\n{key: C}']) {
      const r = E.parseSong(x);
      expect(r.sections).toEqual([]);
      expect(r.sequence).toEqual([]);
    }
    // Windows line ends, tabs, control characters, an unknown directive, a very long line
    const w = E.parseSong('[C]uno\r\n\tdos\u0007\r\n{nada: x}\r\n' + 'la '.repeat(3000));
    expect(w.sections[0].lines.map(l => l.type)).toEqual(['lyrics', 'lyrics', 'lyrics']);
    expect(w.sections[0].lines[1].parts[0].t).toBe('    dos');
    expect(w.warnings).toEqual(['{nada}']);
    // brackets inside brackets and a stray ]
    expect(E.splitLine('a [[C]] b ]')).toEqual([{ c: null, t: 'a [' }, { c: 'C', t: '] b ]' }]);
    // a label that is really a line of lyrics stays lyrics
    const l = E.parseSong('Coro de ángeles cantaba\nPuente:\n[D]sobre el río');
    expect(l.sections.map(x => x.kind)).toEqual(['plain', 'bridge']);
    expect(l.sections[0].lines[0].parts[0].t).toBe('Coro de ángeles cantaba');
    // tabs kept as typed
    const tab = E.parseSong('{sot}\ne|--0--|\n{eot}');
    expect(tab.sections[0]).toMatchObject({ kind: 'tab', lines: [{ type: 'tab', text: 'e|--0--|' }] });
  });

  test('the plain lyrics and the first line (search and the list)', () => {
    expect(E.firstLine(SONG)).toBe('Bajo el parrón de la casa');
    const plain = E.plainText(SONG);
    expect(plain).toContain('cantamos todos a la vez');
    expect(plain).not.toMatch(/\[|\{|Am|E7/);
    // a nursery rhyme in the public domain, as a poem without chords
    expect(E.firstLine('Arroz con leche,\nme quiero casar')).toBe('Arroz con leche,');
  });
});

test.describe('ABC', () => {
  test('the header: title, meter, unit, tempo, key', () => {
    const a = E.parseAbc('X:1\nT:Vals de prueba\nM:3/4\nL:1/4\nQ:1/4=120\nK:G\nG A B |');
    expect(a).toMatchObject({ title: 'Vals de prueba', meter: { num: 3, den: 4 }, unit: 0.25, tempo: 120 });
    expect(a.key).toMatchObject({ name: 'G', fifths: 1, sig: { F: 1 } });
    expect(E.parseAbc('M:C\nK:C\nC').meter).toEqual({ num: 4, den: 4 });
    expect(E.parseAbc('M:C|\nK:C\nC').meter).toEqual({ num: 2, den: 2 });
    expect(E.parseAbc('Q:3/8=60\nK:C\nC').tempo).toBe(90);
    // default unit: 1/8, or 1/16 under 3/4
    expect(E.parseAbc('M:4/4\nK:C\nC').unit).toBe(0.125);
    expect(E.parseAbc('M:2/4\nK:C\nC').unit).toBe(0.0625);
    expect(E.parseAbc('K:Dm\nB').key).toMatchObject({ fifths: -1, name: 'Dm' });
    expect(E.parseAbc('K:Bb\nE').play[0].midi).toEqual([63]);
    // A dorian has the key signature of G (one sharp)
    expect(E.parseAbc('K:Ador\nF').key.fifths).toBe(1);
  });

  test('notes, octaves, accidentals that last the bar, lengths and rests', () => {
    const a = E.parseAbc('L:1/4\nK:F\nC c c\' C, B ^F F | F _E =B z2 z/ c3/2 d// |');
    const notes = a.play.map(p => p.midi.join('+') || 'rest');
    expect(notes).toEqual(['60', '72', '84', '48', '70', '66', '66', '65', '63', '71', 'rest', 'rest', '72', '74']);
    expect(a.play.map(p => p.beats)).toEqual([1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2, 0.5, 1.5, 0.25]);
    // the written accidental is kept for drawing; steps for the staff
    const first = a.items.find(i => i.type === 'note');
    expect(first && first.notes[0]).toEqual({ midi: 60, step: 28, acc: null });
    expect(a.errors).toEqual([]);
  });

  test('repeats with endings, ties, dotted pairs, triplets, chords and chord names', () => {
    const a = E.parseAbc('L:1/4\nK:C\n|: C D |1 E2 :|2 F2 |] G-G A>B (3cde [CEG] "Am"A');
    expect(a.play.map(p => p.midi.join('+'))).toEqual(['60', '62', '64', '60', '62', '65', '67', '69', '71', '72', '74', '76', '60+64+67', '69']);
    const beats = a.play.map(p => Math.round(p.beats * 1000) / 1000);
    expect(beats).toEqual([1, 1, 2, 1, 1, 2, 2, 1.5, 0.5, 0.667, 0.667, 0.667, 1, 1]);
    expect(a.items.find(i => i.chord)).toMatchObject({ chord: 'Am' });
    expect(a.items.filter(i => i.type === 'bar').map(b => b.kind)).toEqual(['start', 'bar', 'end', 'double']);
    expect(a.items.filter(i => i.type === 'ending').map(b => b.n)).toEqual([1, 2]);
  });

  test('comments, lyrics lines, decorations and grace notes are skipped; junk is listed', () => {
    const a = E.parseAbc('K:C % the key\nw: la la\n!trill!C ~D {g}E .F\nC ? D');
    expect(a.play.map(p => p.midi[0])).toEqual([60, 62, 64, 65, 60, 62]);
    expect(a.errors).toEqual(['?']);
    expect(E.parseAbc('').play).toEqual([]);
    expect(E.parseAbc(null).play).toEqual([]);
    expect(E.parseAbc('T:solo un título').play).toEqual([]);
  });
});

test('the song of the day is the same all day and changes the next', () => {
  const ids = ['s3', 's1', 's2'];
  expect(E.ofTheDay(ids, 20000)).toBe(E.ofTheDay(['s1', 's2', 's3'], 20000));
  const week = [0, 1, 2, 3, 4, 5].map(d => E.ofTheDay(ids, 20000 + d));
  expect(new Set(week).size).toBe(3);
  expect(week[0]).not.toBe(week[1]);
  expect(E.ofTheDay([], 5)).toBe(null);
});
