/* ================================================================
   OÍDO Y RITMO — data (js/oido-data.js)
   The games, their names in both languages, which ages see them, and
   the facts the interval and chord games teach. Pure data: also read
   by tools/build-progress-catalog.js (GAMES) and the unit tests.
   ================================================================ */

var OidoData = (function () {
  'use strict';

  // Ages: beginner 4–5, intermediate 6–8, advanced 9–11, expert 12+.
  // Order: the order of the cards on the home screen (and the catalog).
  var GAMES = [
    { id: 'rhythm', t: ['Eco de ritmo', 'Rhythm echo'],
      d: ['Escucha un ritmo y repítelo con palmas en el tambor.', 'Hear a rhythm and tap it back on the drum.'],
      tiers: ['beginner', 'intermediate', 'advanced', 'expert'] },
    { id: 'highlow', t: ['¿Agudo o grave?', 'High or low?'],
      d: ['¿Canta como un pajarito o como un elefante?', 'Does it sing like a little bird or like an elephant?'],
      tiers: ['beginner', 'intermediate'] },
    { id: 'same', t: ['¿Igual o distinto?', 'Same or different?'],
      d: ['Dos sonidos: ¿son iguales?', 'Two sounds: are they the same?'],
      tiers: ['beginner', 'intermediate', 'advanced', 'expert'] },
    { id: 'direction', t: ['¿Sube o baja?', 'Up or down?'],
      d: ['¿Hacia dónde va la melodía?', 'Which way does the tune go?'],
      tiers: ['beginner', 'intermediate', 'advanced', 'expert'] },
    { id: 'echo', t: ['Eco de melodía', 'Melody echo'],
      d: ['Escucha unas notas y tócalas en el teclado o en tu piano.', 'Hear a few notes and play them on the keyboard or your piano.'],
      tiers: ['beginner', 'intermediate', 'advanced', 'expert'] },
    { id: 'interval', t: ['Intervalos', 'Intervals'],
      d: ['¿Qué tan lejos está la segunda nota? 2ª, 3ª, 5ª, octava…', 'How far apart are the two notes? 2nd, 3rd, 5th, octave…'],
      tiers: ['intermediate', 'advanced', 'expert'] },
    { id: 'chord', t: ['Mayor o menor', 'Major or minor'],
      d: ['Tres notas juntas: ¿acorde mayor o menor?', 'Three notes together: a major or a minor chord?'],
      tiers: ['intermediate', 'advanced', 'expert'] },
    // From Guitar Jam (folded in here, Dec 2026). guitar: played on the
    // guitar synth (js/guitar-jam-audio.js). daily: false keeps them out
    // of the daily session, so the daily plan stays the same as before.
    { id: 'strum', t: ['Rasgueo', 'Strumming'],
      d: ['Escucha un rasgueo de guitarra (↓ ↑) y tócalo tú.', 'Hear a guitar strum pattern (↓ ↑) and play it back.'],
      tiers: ['intermediate', 'advanced', 'expert'], guitar: true, daily: false },
    { id: 'gchange', t: ['Cambios de acorde', 'Chord changes'],
      d: ['Suenan dos acordes de guitarra: ¿cambió? ¿a cuál?', 'Two guitar chords: did it change? To which one?'],
      tiers: ['intermediate', 'advanced', 'expert'], guitar: true, daily: false }
  ];

  // ── Guitar (from Guitar Jam) ─────────────────────────────────────
  // Chord shapes, low E string to high E: fret per string, -1 = not
  // played. The same shapes as CHORDS in js/guitar-jam.js (a unit test
  // checks they match).
  var GUITAR_CHORDS = {
    C:  [-1, 3, 2, 0, 1, 0],
    G:  [3, 2, 0, 0, 0, 3],
    D:  [-1, -1, 0, 2, 3, 2],
    A:  [-1, 0, 2, 2, 2, 0],
    E:  [0, 2, 2, 1, 0, 0],
    F:  [1, 3, 3, 2, 1, 1],
    Am: [-1, 0, 2, 2, 1, 0],
    Em: [0, 2, 2, 0, 0, 0],
    Dm: [-1, -1, 0, 2, 3, 1],
    Bm: [-1, 2, 4, 4, 3, 2],
    D7: [-1, -1, 0, 2, 1, 2],
    G7: [3, 2, 0, 0, 0, 1],
    A7: [-1, 0, 2, 0, 2, 0],
    E7: [0, 2, 0, 1, 0, 0],
    B7: [-1, 2, 1, 2, 0, 2]
  };
  // Open strings, low to high: E2 A2 D3 G3 B3 E4 (MIDI numbers).
  var GUITAR_OPEN = [40, 45, 50, 55, 59, 64];

  // Strum patterns, one character per step: D = down, U = up, - = no
  // strum. meter: [beats per bar, steps per beat] ([4, 2] = 4/4 in
  // eighths, [3, 2] = 3/4, [2, 3] = 6/8 felt in two). The 4/4, 3/4 and
  // 6/8 patterns are Guitar Jam's (PATTERNS and the songs' own strum);
  // song: the Guitar Jam chart that uses it.
  var STRUMS = [
    { id: 'q4',    strum: 'D-D-D-D-', meter: [4, 2], tiers: ['intermediate'] },
    { id: 'h4',    strum: 'D---D-D-', meter: [4, 2], tiers: ['intermediate'] },
    { id: 'q3',    strum: 'D-D-D-',   meter: [3, 2], tiers: ['intermediate', 'advanced'] },
    { id: 'du4',   strum: 'D-D-DUDU', meter: [4, 2], tiers: ['intermediate', 'advanced'] },
    { id: 'du3',   strum: 'D-DUDU',   meter: [3, 2], tiers: ['advanced', 'expert'] },
    { id: 'e8',    strum: 'DUDUDUDU', meter: [4, 2], tiers: ['advanced'] },
    { id: 'folk',  strum: 'D-DU-UDU', meter: [4, 2], tiers: ['advanced', 'expert'], song: ['La Bamba', 'La Bamba'] },
    { id: 'six',   strum: 'D--D--',   meter: [2, 3], tiers: ['advanced'] },
    { id: 'cueca', strum: 'D-UD-U',   meter: [2, 3], tiers: ['expert'], song: ['Cueca (danza nacional de Chile)', 'Cueca (the national dance of Chile)'] }
  ];
  // Tempo of a strum question (beats per minute; in 6/8 the beat is the
  // dotted quarter).
  var STRUM_BPM = { intermediate: 76, advanced: 84, expert: 88, '2,3': 60 };

  // Chord changes. Younger kids: same or changed, from these chords.
  // Older kids: start on a chord and pick where it goes (the common
  // moves in folk songs, as in Guitar Jam's ear game).
  var CHANGE_POOL = ['G', 'C', 'D', 'Em', 'Am'];
  var CHANGE_TARGETS = {
    G: ['C', 'D', 'Em', 'Am', 'D7'],
    C: ['G', 'Am', 'F', 'Em', 'G7'],
    D: ['G', 'A', 'Bm', 'Em', 'A7'],
    A: ['D', 'E', 'Bm', 'E7'],
    E: ['A', 'B7', 'Am'],
    Am: ['C', 'G', 'Dm', 'E', 'F']
  };

  // Interval names by number, and a well-known tune that starts with it
  // (traditional songs and classical pieces only). Checked: Twinkle
  // (C C G G) opens with a 5th, Frère Jacques (C D E C) with a 2nd,
  // When the Saints (C E F G) with a 3rd, Wagner's Bridal Chorus with a
  // 4th, My Bonnie (G E) with a 6th.
  var INTERVALS = {
    2: { n: ['2ª', '2nd'], name: ['segunda', 'second'], song: ['como «Martinillo» (Fray Santiago): Do-Re', 'like “Frère Jacques”: C-D'] },
    3: { n: ['3ª', '3rd'], name: ['tercera', 'third'], song: ['como «When the Saints»: Do-Mi', 'like “When the Saints”: C-E'] },
    4: { n: ['4ª', '4th'], name: ['cuarta', 'fourth'], song: ['como la marcha nupcial de Wagner: Sol-Do', 'like Wagner’s Bridal Chorus: G-C'] },
    5: { n: ['5ª', '5th'], name: ['quinta', 'fifth'], song: ['como «Estrellita, ¿dónde estás?»: Do-Sol', 'like “Twinkle, Twinkle, Little Star”: C-G'] },
    6: { n: ['6ª', '6th'], name: ['sexta', 'sixth'], song: ['como «My Bonnie»: Sol-Mi', 'like “My Bonnie Lies over the Ocean”: G-E'] },
    8: { n: ['8ª', 'octave'], name: ['octava', 'octave'], song: ['la misma nota, más aguda: Do-Do', 'the same note, higher: C to C'] }
  };

  // Note names: English letters (as in Alfred's books) and Spanish solfège.
  var LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
  var SOLFEGE = ['Do', 'Re', 'Mi', 'Fa', 'Sol', 'La', 'Si'];

  var TIER_AGES = { beginner: '4–5', intermediate: '6–8', advanced: '9–11', expert: '12+' };

  return { GAMES: GAMES, INTERVALS: INTERVALS, LETTERS: LETTERS, SOLFEGE: SOLFEGE, TIER_AGES: TIER_AGES,
    GUITAR_CHORDS: GUITAR_CHORDS, GUITAR_OPEN: GUITAR_OPEN, STRUMS: STRUMS, STRUM_BPM: STRUM_BPM, CHANGE_POOL: CHANGE_POOL, CHANGE_TARGETS: CHANGE_TARGETS };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = OidoData;
