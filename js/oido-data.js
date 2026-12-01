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
      tiers: ['intermediate', 'advanced', 'expert'] }
  ];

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

  return { GAMES: GAMES, INTERVALS: INTERVALS, LETTERS: LETTERS, SOLFEGE: SOLFEGE, TIER_AGES: TIER_AGES };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = OidoData;
