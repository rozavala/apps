/* ================================================================
   PEQUES — data (js/peques-data.js)
   The toddler corner (ages 2 and 3): the activities, the animals and
   their sounds, colors, shapes, things to count, the music toy's keys
   and the "show and say" picture words, in Spanish and English.
   Pure data, also read by tools/build-progress-catalog.js
   (ACTIVITIES) and the unit tests.

   Everything is said out loud (js/tts.js) in the kid's language:
   'es', 'en', or both (Spanish first, then English). Nothing has to be
   read, and nothing can be got wrong.
   ================================================================ */

var PequesData = (function () {
  'use strict';

  // Order: the big buttons on the Peques home (and on the hub).
  // goal: what finishes the activity once (one star, see js/auth.js).
  var ACTIVITIES = [
    { id: 'animals', t: ['Animales', 'Animals'], say: ['¡Los animales!', 'The animals!'],
      goal: ['Escuchar a todos los animales', 'Hear every animal'], color: '#E9A23B' },
    { id: 'colors', t: ['Colores', 'Colors'], say: ['¡Los colores!', 'Colors!'],
      goal: ['Encontrar 5 colores', 'Find 5 colors'], color: '#E25D5D' },
    { id: 'shapes', t: ['Formas', 'Shapes'], say: ['¡Las formas!', 'Shapes!'],
      goal: ['Encontrar 5 formas', 'Find 5 shapes'], color: '#3E8ED0' },
    { id: 'count', t: ['Contar', 'Counting'], say: ['¡Vamos a contar!', 'Let’s count!'],
      goal: ['Contar del 1 al 5', 'Count from 1 to 5'], color: '#46A85A' },
    { id: 'music', t: ['Música', 'Music'], say: ['¡A tocar música!', 'Let’s make music!'],
      goal: ['Tocar 20 notas', 'Play 20 notes'], color: '#8B5CC7' },
    { id: 'bubbles', t: ['Burbujas', 'Bubbles'], say: ['¡Burbujas!', 'Bubbles!'],
      goal: ['Reventar 15 burbujas', 'Pop 15 bubbles'], color: '#2BA3B8' },
    { id: 'peekaboo', t: ['¿Quién se esconde?', 'Who is hiding?'], say: ['¿Quién se esconde?', 'Who is hiding?'],
      goal: ['Encontrar a todos los animales', 'Find every animal'], color: '#7A9A2E' },
    { id: 'words', t: ['Mostrar y decir', 'Show and say'], say: ['¡Mira y escucha!', 'Look and listen!'],
      goal: ['Escuchar 12 palabras', 'Hear 12 words'], color: '#D9663B' }
  ];

  // How many finds, notes or pops finish an activity (once).
  var GOALS = { colors: 5, shapes: 5, count: 5, music: 20, bubbles: 15 };

  // Animals and the sounds they make, as children's books write them.
  // sound: the synthesised voice in js/peques-audio.js.
  var ANIMALS = [
    { id: 'cow',   es: 'la vaca',     en: 'the cow',   s: ['muuu', 'moo'],              sound: 'moo' },
    { id: 'dog',   es: 'el perro',    en: 'the dog',   s: ['guau guau', 'woof woof'],   sound: 'woof' },
    { id: 'cat',   es: 'el gato',     en: 'the cat',   s: ['miau', 'meow'],             sound: 'meow' },
    { id: 'duck',  es: 'el pato',     en: 'the duck',  s: ['cuac cuac', 'quack quack'], sound: 'quack' },
    { id: 'sheep', es: 'la oveja',    en: 'the sheep', s: ['beee', 'baa'],              sound: 'baa' },
    { id: 'chick', es: 'el pollito',  en: 'the chick', s: ['pío pío', 'cheep cheep'],   sound: 'cheep' },
    { id: 'pig',   es: 'el chancho',  en: 'the pig',   s: ['oinc oinc', 'oink oink'],   sound: 'oink' },
    { id: 'frog',  es: 'la rana',     en: 'the frog',  s: ['croac', 'ribbit'],          sound: 'ribbit' }
  ];

  var COLORS = [
    { id: 'red',    es: 'rojo',     en: 'red',    hex: '#E0453A', dark: '#A62A22' },
    { id: 'blue',   es: 'azul',     en: 'blue',   hex: '#2F74D0', dark: '#1D4F96' },
    { id: 'yellow', es: 'amarillo', en: 'yellow', hex: '#F5C21B', dark: '#C08E00' },
    { id: 'green',  es: 'verde',    en: 'green',  hex: '#3BA557', dark: '#25753A' },
    { id: 'orange', es: 'naranja',  en: 'orange', hex: '#F08A24', dark: '#B85E0B' },
    { id: 'purple', es: 'morado',   en: 'purple', hex: '#8E5BC9', dark: '#613594' }
  ];

  // es: with its article, as a little kid hears it.
  var SHAPES = [
    { id: 'circle',    es: 'el círculo',    en: 'the circle' },
    { id: 'square',    es: 'el cuadrado',   en: 'the square' },
    { id: 'triangle',  es: 'el triángulo',  en: 'the triangle' },
    { id: 'rectangle', es: 'el rectángulo', en: 'the rectangle' },
    { id: 'star',      es: 'la estrella',   en: 'the star' },
    { id: 'heart',     es: 'el corazón',    en: 'the heart' }
  ];

  // Things to count: singular and plural, and f: Spanish says "una" (for
  // "una manzana", "un pato").
  var COUNT_THINGS = [
    { id: 'apple', es: ['manzana', 'manzanas'], f: true,  en: ['apple', 'apples'] },
    { id: 'duck',  es: ['patito', 'patitos'],   f: false, en: ['duckling', 'ducklings'] },
    { id: 'star',  es: ['estrella', 'estrellas'], f: true, en: ['star', 'stars'] },
    { id: 'ball',  es: ['pelota', 'pelotas'],   f: true,  en: ['ball', 'balls'] },
    { id: 'flower', es: ['flor', 'flores'],     f: true,  en: ['flower', 'flowers'] }
  ];
  var NUMBERS = {
    es: ['uno', 'dos', 'tres', 'cuatro', 'cinco'],
    en: ['one', 'two', 'three', 'four', 'five'],
    // the number before a noun: "una manzana", "un patito"
    esF: ['una', 'dos', 'tres', 'cuatro', 'cinco'],
    esM: ['un', 'dos', 'tres', 'cuatro', 'cinco']
  };

  // The music toy: eight big keys, C4 to C5 (MIDI), each its own color,
  // and a song to listen to: "Twinkle, Twinkle, Little Star"
  // ("Estrellita, ¿dónde estás?"), a traditional French melody.
  var KEYS = [
    { m: 60, es: 'do', en: 'C', hex: '#E0453A' },
    { m: 62, es: 're', en: 'D', hex: '#F08A24' },
    { m: 64, es: 'mi', en: 'E', hex: '#F5C21B' },
    { m: 65, es: 'fa', en: 'F', hex: '#3BA557' },
    { m: 67, es: 'sol', en: 'G', hex: '#2BA3B8' },
    { m: 69, es: 'la', en: 'A', hex: '#2F74D0' },
    { m: 71, es: 'si', en: 'B', hex: '#8E5BC9' },
    { m: 72, es: 'do', en: 'C', hex: '#D94F8C' }
  ];
  var SONG = { t: ['Estrellita, ¿dónde estás?', 'Twinkle, Twinkle, Little Star'],
    notes: [60, 60, 67, 67, 69, 69, 67, 65, 65, 64, 64, 62, 62, 60],
    beats: [1, 1, 1, 1, 1, 1, 2, 1, 1, 1, 1, 1, 1, 2] };

  // Show and say: everyday things, with the article in Spanish (the
  // words used in Chile: auto, plátano).
  var WORDS = [
    { id: 'ball',   es: 'la pelota',  en: 'ball' },
    { id: 'apple',  es: 'la manzana', en: 'apple' },
    { id: 'banana', es: 'el plátano', en: 'banana' },
    { id: 'car',    es: 'el auto',    en: 'car' },
    { id: 'house',  es: 'la casa',    en: 'house' },
    { id: 'tree',   es: 'el árbol',   en: 'tree' },
    { id: 'flower', es: 'la flor',    en: 'flower' },
    { id: 'sun',    es: 'el sol',     en: 'sun' },
    { id: 'moon',   es: 'la luna',    en: 'moon' },
    { id: 'cup',    es: 'la taza',    en: 'cup' },
    { id: 'shoe',   es: 'el zapato',  en: 'shoe' },
    { id: 'book',   es: 'el libro',   en: 'book' }
  ];

  // Gentle praise, said (never shown as a score).
  var PRAISE = [['¡Muy bien!', 'Well done!'], ['¡Bravo!', 'Hooray!'], ['¡Lo encontraste!', 'You found it!'], ['¡Qué bien!', 'Great!']];

  return {
    ACTIVITIES: ACTIVITIES, GOALS: GOALS, ANIMALS: ANIMALS, COLORS: COLORS, SHAPES: SHAPES,
    COUNT_THINGS: COUNT_THINGS, NUMBERS: NUMBERS, KEYS: KEYS, SONG: SONG, WORDS: WORDS, PRAISE: PRAISE
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = PequesData;
