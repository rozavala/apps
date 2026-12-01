// @ts-check
const { test, expect } = require('@playwright/test');
const { injectMockProfile, TEST_PROFILE } = require('../helpers/utils');
const fs = require('fs');
const path = require('path');

const src = f => fs.readFileSync(path.resolve(__dirname, '../../js/' + f), 'utf8');

const KEY = TEST_PROFILE.name.toLowerCase();

// One saved blob per app, in that app's own shape, and the stars it
// should be worth.
const CASES = [
  { id: 'math',  prefix: 'zs_mathgalaxy_', data: { cadet: { bestStars: 3 }, pilot: { bestStars: 2 } }, stars: 5 },
  { id: 'chile', prefix: 'zs_chile_',
    data: { geography: { bestStars: 3 }, vr: ['norte'], memBest: 12 }, stars: 3 },
  { id: 'chess', prefix: 'zs_chess_', data: { puzzlesSolved: 4, wins: 2 }, stars: 6 },
  { id: 'piano', prefix: 'littlemaestro_',
    data: { progress: { 100: { stars: 3 }, 101: { stars: 1 }, currentWorld: 1 } }, stars: 4 },
  { id: 'guitar', prefix: 'zs_guitar_', data: { totalStars: 9 }, stars: 9 },
  { id: 'peques', prefix: 'zs_peques_', data: { v: 1, done: { animals: '2026-12-01', music: '2026-12-02' }, days: { '2026-12-01': 1, '2026-12-02': 1 },
    n: { music: 20, bubbles: 4 }, seen: { animals: { cow: 1 } } }, stars: 4, note: 'Peques: 2 activities finished + 2 days played' },

  // The six that never counted before.
  { id: 'money', prefix: 'zs_money_',
    data: { clp: { identify: { stars: 3 }, change: { stars: 2 } }, usd: { identify: { stars: 1 } } },
    stars: 6 },
  { id: 'invest', prefix: 'zs_invest_',
    data: { bestStars: 3, quizBest: 8, mathBest: { compound: 5, risk: 4 } }, stars: 6 },
  { id: 'invest', prefix: 'zs_invest_',
    data: { bestStars: 2, quizBest: 3, mathBest: {} }, stars: 2, note: 'weak quiz earns nothing' },
  { id: 'bible', prefix: 'zs_bible_',
    data: { stories: ['creation'], storyStars: { creation: 3 },
            verses: { 'Jn 3:16': { stars: 2 } }, books: { torah: { stars: 1 } } }, stars: 6 },
  { id: 'civics', prefix: 'zs_civics_',
    data: { branches: ['exec', 'leg'], institutions: ['moneda'], lawCompleted: true, comparativeBest: 9 },
    stars: 5 },
  { id: 'civics', prefix: 'zs_civics_',
    data: { branches: [], institutions: [], comparativeBest: 4 }, stars: 0, note: 'weak comparative' },
  { id: 'codecadet', prefix: 'zs_codecadet_',
    data: { 'w1-1': { stars: 3 }, 'w1-2': { stars: 2 } }, stars: 5 },
  { id: 'vocab', prefix: 'zs_vocab_',
    data: { seenRoots: ['aqua', 'bio', 'geo'], matchStars: 3, dictationStars: 2, builds: [0, 1] },
    stars: 7, note: 'browsing roots does not score' },
  { id: 'vocab', prefix: 'zs_vocab_',
    data: { matchStars: 3, dictationStars: 2, builds: [0], spotStars: 2, cogStars: 1 },
    stars: 9, note: 'Detective and Cognados count' },

  // Learn-by-doing apps
  { id: 'circuit', prefix: 'zs_circuit_',
    data: { v: 1, levels: { loop: { stars: 3, date: '2026-11-03' }, switch: { stars: 2, date: '2026-11-03' },
            motor: { stars: 1, date: '2026-11-04' } }, facts: ['safety', 'volta', 'bulb'], electrons: false },
    stars: 6, note: 'fact cards read do not score' },
  { id: 'engineer', prefix: 'zs_engineer_',
    data: { v: 1, levels: { l1: { stars: 3, best: 20800 }, l2: { stars: 2, best: 52000 }, l5: { stars: 1, best: 110000 } },
            designs: {}, realBuild: { date: '2026-11-03', coins: 23 } },
    stars: 7, note: 'real build adds one' },
  { id: 'negocio', prefix: 'zs_negocio_',
    data: { seasons: 3, best: { empanadas: { profit: 286000, stars: 2 }, mote: { profit: 427500, stars: 3 },
            limonada: { profit: -4000, stars: 0 } }, quizBest: 5, lastPlayed: '2026-11-03', cur: null },
    stars: 6, note: 'a losing season scores nothing' },
  { id: 'secretos', prefix: 'zs_secretos_',
    data: { missions: { m01: { stars: 3, date: '2026-11-03' }, m02: { stars: 2, date: '2026-11-03' },
            m10: { stars: 1, date: '2026-11-04' } }, tools: { caesar: '2026-11-03' }, history: ['h-caesar'] },
    stars: 6, note: 'tools and history cards do not score' },
  { id: 'clock', prefix: 'zs_clock_',
    data: { lang: 'es', helper: true, digital: true, rounds: 5, levels: {
            'set-oclock': { stars: 3, best: 10, of: 10 }, 'read-half': { stars: 2, best: 8, of: 10 },
            'day-day1': { stars: 1, best: 5, of: 8 }, 'calendar-cal1': { stars: 0, best: 3, of: 10 } } },
    stars: 6, note: 'rounds played do not score' },
  { id: 'naturaleza', prefix: 'zs_naturaleza_',
    data: { cards: { '2026-spring': { found: ['loica', 'chincol', 'zorzal', 'jilguero', 'chinita', 'queltehue'] },
                     '2026-winter': { found: ['picaflor', 'jilguero', 'chuncho', 'queltehue', 'tiuque', 'zorzal', 'espino', 'boldo', 'condor'] } },
            quiz: { clues_birds: 3, tap_all: 1, shadow_bugs: 5 }, sightings: [], seen: ['pudu'] },
    stars: 12, note: 'quiz stars cap at 3' },
  { id: 'euclid', prefix: 'zs_euclid_',
    data: { v: 1, levels: { equilateral: { stars: 3, best: 4, at: '2026-11-03' }, midpoint: { stars: 2, best: 3, at: '2026-11-03' },
            hexagon: { stars: 1, best: 12, at: '2026-11-03' } }, guided: false, last: 'hexagon' },
    stars: 6 },
  { id: 'cocina', prefix: 'zs_cocina_',
    data: { v: 1, cooked: { 'huevos-revueltos': { stars: 3, count: 2, dates: ['2026-11-03', '2026-10-28'] },
            pebre: { stars: 2, count: 1, dates: ['2026-11-01'] } }, measure: { m1: 3, m2: 2, m6: 1 },
            safetyStars: 2, safetyBest: 5, eggStars: 3 },
    stars: 16 },
  { id: 'marinero', prefix: 'zs_marinero_',
    data: { knots: { fig8: { w: 1, c: 1, r: 1 }, bowline: { w: 1 } }, best: { steer: 3, names: 2, buoys: 1 }, hunts: 4 },
    stars: 13, note: 'treasure hunts cap at 3' },
  { id: 'calculo', prefix: 'zs_calculo_',
    data: { v: 1, sprint: { level: 8, mastered: 7, best: 120, plays: 9, rounds: [{ p: 40 }] },
            est: { door: 3, heart: 2, bath: 1, pitch: 2, egg: 0 },
            units: { length: 3, mass: 2, zones: 5 },
            eng: { area: 1, volume: 3, scale: 6, ohm: 20, rates: 0 } },
    stars: 23, note: 'sprint 3 (7 mastered) + 3 estimates at 2+ stars + units 3+2+3 + engineer 1+2+3+3' },
  { id: 'calculo', prefix: 'zs_calculo_',
    data: { sprint: { mastered: 99 }, est: Object.fromEntries(Array.from({ length: 20 }, (_, i) => ['q' + i, 3])), units: {}, eng: {} },
    stars: 18, note: 'sprint stars cap at 6 and estimate stars at 12' },
  { id: 'calculo', prefix: 'zs_calculo_', data: { v: 1 }, stars: 0, note: 'nothing played yet' },
  { id: 'lector', prefix: 'zs_lector_',
    data: { v: 1, lv: { es1: { sounds: 3 }, es2: { sounds: 2, syll: 3, build: 1, read: 0 }, en1: { blend: 3, read: 9 } },
            books: { 'es-mi-mama': { l: 1, r: 1, p: 1 }, 'en-pip-ant': { l: 1 } } },
    stars: 19, note: 'activities cap at 3; a book is one star each for listening, reading and reading aloud' },
  { id: 'lector', prefix: 'zs_lector_', data: { v: 1, lv: {}, books: {} }, stars: 0, note: 'nothing yet' },
  { id: 'escritura', prefix: 'zs_escritura_',
    data: { v: 1, style: 'print', L: { 'print:A': 3, 'print:a': 1, 'cursive:a': 9 }, W: { 'print:es:hola': 2, 'print:name': 3 }, dict: { 'print:lower': 2 }, rounds: 7 },
    stars: 3 + 1 + 3 + 2 + 3 + 2, note: 'letters, words and dictation rounds each cap at 3; rounds do not score' },
  { id: 'escritura', prefix: 'zs_escritura_', data: { v: 1, L: {}, W: {}, dict: {} }, stars: 0, note: 'nothing yet' },
  { id: 'linea', prefix: 'zs_linea_',
    data: { v: 1, seen: Object.fromEntries(Array.from({ length: 25 }, (_, i) => ['e' + i, 1])), g: { order3: 3, order4: 1, same: 2, ba: 9, t_all: 0 } },
    stars: 2 + 3 + 1 + 2 + 3 + 0, note: 'one star per 10 events opened, plus each game best (up to 3)' },
  { id: 'linea', prefix: 'zs_linea_', data: { v: 1, seen: Object.fromEntries(Array.from({ length: 400 }, (_, i) => ['e' + i, 1])), g: {} }, stars: 15, note: 'opened-event stars cap at 15' },
  { id: 'linea', prefix: 'zs_linea_', data: { v: 1, seen: {}, g: {} }, stars: 0, note: 'nothing yet' },
  { id: 'mapa', prefix: 'zs_mapa_',
    data: { v: 1, best: { mys: 3, trip_sfo: 2, sk_compass: 9, cl_order: 0 }, found: Object.fromEntries(['arg', 'per', 'bra', 'mex', 'usa', 'can', 'esp', 'fra', 'ita', 'gbr', 'deu'].map(c => [c, 1])), plans: 1 },
    stars: 3 + 2 + 3 + 0 + 2 + 1, note: 'best of each mission (up to 3), a star per 5 places found, one per planned trip' },
  { id: 'mapa', prefix: 'zs_mapa_', data: { v: 1, best: {}, found: Object.fromEntries(Array.from({ length: 60 }, (_, i) => ['c' + i, 1])), plans: 12 }, stars: 6 + 3, note: 'found places cap at 6 stars, planned trips at 3' },
  { id: 'mapa', prefix: 'zs_mapa_', data: { v: 1, best: {}, found: {}, plans: 0 }, stars: 0, note: 'nothing yet' },
  { id: 'mapa', prefix: 'zs_mapa_', data: { v: 1, best: { mys: 2, fam: 3 }, found: {}, plans: 0 }, stars: 2 + 3, note: '"Where my family came from" (best.fam) counts like any other mission' },
  { id: 'logica', prefix: 'zs_logica_',
    data: { v: 1, lv: { su4: 3, no5: 2, kk2: 9, lg3: -1 }, daily: { last: '2026-11-17', streak: 4, best: 4, n: 7 } },
    stars: 3 + 2 + 3 + 0 + 2, note: 'best stars per level (capped at 3) + one per 3 daily puzzles' },
  { id: 'logica', prefix: 'zs_logica_', data: { v: 1, lv: {}, daily: { n: 100 } }, stars: 10, note: 'daily stars cap at 10' },
  { id: 'logica', prefix: 'zs_logica_', data: { v: 1 }, stars: 0, note: 'nothing yet' },
  { id: 'huerto', prefix: 'zs_huerto_',
    data: { v: 1, plants: [
      { sp: 'poroto', sprouted: '2026-11-01', flowered: '', harvested: '', water: ['2026-11-01', '2026-11-02', '2026-11-03', '2026-11-04'],
        log: [{ d: '2026-11-02', h: 1 }, { d: '2026-11-05', h: 3 }, { d: '2026-11-08', n: 'two leaves' }], pred: [{ h: 6, got: 6.8 }, { h: 2, got: 9 }] },
      { sp: 'tomate', sprouted: '2026-10-01', harvested: '2026-11-10', water: ['2026-11-01', '2026-11-05', '2026-11-06', '2026-11-07'], log: [{ d: '2026-11-01', h: null }], pred: [] }],
      exp: { sol: { guess: 'a', obs: [{ d: 'x' }, { d: 'y' }, { d: 'z' }], done: '2026-11-10' }, agua: { guess: 'b', obs: [] } } },
    stars: (1 + 1 + 0) + (1 + 0 + 1) + 1 + 1 + 3 + 1, note: 'sprouted/3 entries/harvest per plant, 7 watering days (shared dates count once), one close guess, experiments' },
  { id: 'huerto', prefix: 'zs_huerto_', data: { v: 1, plants: [], exp: {} }, stars: 0, note: 'nothing yet' },
  { id: 'sky', prefix: 'zs_sky_',
    data: { v: 1, spotted: { moon: { d: '2026-11-20', place: 'home', ok: 1, n: 3 }, crux: { d: '2026-11-21', place: 'chile', ok: 1, n: 1 }, venus: { d: '2026-11-22', place: 'home', ok: 0, n: 0 } },
      found: { ori: '2026-11-20', cas: '2026-11-21' }, bright: { '2026-11-20': 1, '2026-11-21': 1, '2026-11-22': 1 }, quiz: { moon: 3, sky: 2, chile: 9 },
      place: 'home', facing: 'S', gazeFree: true, gaze: { '2026-11-20': 40 } },
    stars: 2 * 2 + 2 + 3 + 3 + 2 + 3, note: '2 per sighting a parent confirmed (waiting ones count 0), 1 per constellation found, 1 per brightest night, quiz bests capped at 3; stargazing minutes do not score' },
  { id: 'sky', prefix: 'zs_sky_', data: { v: 1, bright: Object.fromEntries(Array.from({ length: 25 }, (_, i) => ['2026-10-' + String(i + 1).padStart(2, '0'), 1])) }, stars: 10, note: 'brightest-star nights cap at 10' },
  { id: 'sky', prefix: 'zs_sky_', data: { v: 1, spotted: {}, found: {}, bright: {}, quiz: {} }, stars: 0, note: 'nothing yet' },
  { id: 'arbol', prefix: 'zs_arbol_',
    data: { v: 1, q: { grand: 5, who: 4, where: 3, term: 2, older: 0 }, seen: { I1: 1, I2: 1, I3: 1, I4: 1, I5: 1, I6: 1, I7: 1 }, rel: 5, map: 1 },
    stars: 3 + 2 + 1 + 0 + 0 + 2 + 2 + 1, note: 'quiz best scores 3/2/1/0 stars + 7 pages seen (2) + 5 relations asked (2) + the map (1)' },
  { id: 'arbol', prefix: 'zs_arbol_', data: { q: { who: 5, where: 5, term: 5, older: 5, grand: 5 }, seen: Object.fromEntries(Array.from({ length: 40 }, (_, i) => ['I' + i, 1])), rel: 99, map: 1 },
    stars: 15 + 3 + 3 + 1, note: 'pages seen cap at 3 stars and relations at 3' },
  { id: 'arbol', prefix: 'zs_arbol_', data: { v: 1 }, stars: 0, note: 'nothing yet' },
  { id: 'codelab', prefix: 'zs_codelab_',
    data: { v: 1, m: { hello: { s: 3 }, name: { s: 2, code: 'print("x")' }, line: { s: 9 }, corner: { s: 0 }, bad: null }, free: [{ id: 'p1', name: 'x', code: '' }] },
    stars: 8, note: 'each mission counts up to 3 stars; saved workshop programs do not score' },
  { id: 'codelab', prefix: 'zs_codelab_', data: { v: 1, m: {}, free: [] }, stars: 0, note: 'nothing yet' },
  { id: 'taller', prefix: 'zs_taller_',
    data: { v: 1, seen: { lever: 1, pulley: 1, gears: 1, bike: 1, junk: 1 }, ch: { 'c-pulley': 3, 'g-double': 2, 'b-hill': 9 }, cr: { r1: 1, r2: 0 }, designs: { r1: 'plank,1400,850,-5' } },
    stars: 4 + 3 + 2 + 3 + 1, note: 'one per machine/lab tried (unknown ids ignored) + each challenge and level best, at most 3; designs do not score' },
  { id: 'taller', prefix: 'zs_taller_', data: { v: 1, seen: {}, ch: {}, cr: {} }, stars: 0, note: 'nothing yet' },
  { id: 'examen', prefix: 'zs_examen_',
    data: { v: 1, lang: 'es', entries: {
      '2026-11-14': { done: true, thanks: ['familia'], thanksText: 'hoy', virtue: 'paciencia', did: 'yes', didOn: '2026-11-15' },
      '2026-11-15': { done: true, virtue: 'amabilidad' },
      '2026-11-16': { thanks: ['comida'] },
      'junk': { done: true } } },
    stars: 2, note: 'one per finished evening; an unfinished one, the words and practice answers do not score' },
  { id: 'examen', prefix: 'zs_examen_', data: {}, stars: 0, note: 'no evenings yet' },
  { id: 'trivia', prefix: 'zs_trivia_', data: { v: 1, games: 3, wins: 2, right: 11, asked: 15, hist: {} }, stars: 3, note: 'one star per full game; wins earn nothing extra' },
  { id: 'trivia', prefix: 'zs_trivia_', data: { v: 1, games: 75 }, stars: 40, note: 'game stars cap at 40' },
  { id: 'trivia', prefix: 'zs_trivia_', data: { v: 1, games: 0, hist: { 'ci-01': 1 } }, stars: 0, note: 'questions seen but no full game' },
  { id: 'seguro', prefix: 'zs_seguro_',
    data: { v: 1, les: { when911: 3, quake: 2, fire: 9, junk: 3 }, prac: { addr: 3, phone: 1, other: 3 },
      kit: { water: 1, food: 1, opener: 1, flashlight: 1, batteries: 1, radio: 1, whistle: 1, nope: 1 },
      drills: [{ k: 'quake', d: '2026-11-03' }, { k: 'quake', d: '2026-11-20' }, { k: 'fire', d: '2026-11-21' }, { k: 'quake', d: '2026-12-01' }, { k: 'flood', d: '2026-12-01' }, { k: 'fire', d: 'bad' }] },
    stars: 3 + 2 + 3 + 3 + 1 + 1 + 2 * 3,
    note: 'lessons and games at most 3 each (unknown ids ignored), a star per 4 kit things found, 2 per drill with one of each kind a month' },
  { id: 'seguro', prefix: 'zs_seguro_', data: { v: 1, les: {}, prac: {}, kit: {}, drills: [] }, stars: 0, note: 'nothing yet' },
  { id: 'oido', prefix: 'zs_oido_',
    data: { v: 1, g: { rhythm: 3, echo: 2, interval: 1, chord: 7, junk: 3 }, n: { rhythm: 4 }, daily: { last: '2026-12-01', streak: 2, best: 2, n: 5 } },
    stars: 3 + 2 + 1 + 3 + 5, note: 'best round of each game, at most 3 (unknown games ignored), plus one per daily session' },
  { id: 'oido', prefix: 'zs_oido_', data: { v: 1, g: {}, daily: { n: 45 } }, stars: 30, note: 'daily sessions cap at 30' },
  { id: 'oido', prefix: 'zs_oido_', data: { v: 1, g: {}, n: {}, daily: {} }, stars: 0, note: 'nothing yet' },
  { id: 'memoriza', prefix: 'zs_memoriza_',
    data: { v: 1, it: { 'pr-padre-es': { st: 4, box: 1, due: 20790 }, 'po-rain': { st: 4, box: 4, due: 20800, ok: 3 },
      'tt-7': { st: 4, box: 6, due: 20820, ver: '2026-11-28' }, 'bi-jn3-en': { st: 2, box: 0 }, 'cu-x': { st: 0, box: 0, ver: '2026-11-30' }, bad: null },
      custom: [{ id: 'cu-x', title: 'Poem', lang: 'en', text: 'a' }] },
    stars: 1 + 2 + 3 + 0 + 1, note: 'per text: learned 1, kept to box 4 +1, a parent heard it +1; steps alone and parent texts earn nothing' },
  { id: 'memoriza', prefix: 'zs_memoriza_', data: { v: 1, it: {} }, stars: 0, note: 'nothing learned yet' },
  { id: 'review', prefix: 'zs_review_',
    data: { v: 1, items: { 'math:a': { id: 'math:a', box: 1, due: 20000 } }, done: { '2026-11-03': 10, '2026-11-04': 6, '2026-11-05': 3 }, retired: 4 },
    stars: 3, note: 'one star for each day the review was finished; items and retired ones do not score' },
  { id: 'review', prefix: 'zs_review_', data: { items: {} }, stars: 0, note: 'nothing finished yet' },
  { id: 'dictado', prefix: 'zs_dictado_',
    data: { v: 1, lang: 'es', mode: 'keys', best: { 'es-bv:1': 3, 'es-bv:2': 2, 'en-magice:1': 1, 'es-h:3': 9, 'es-gj:1': 0 },
            words: { escribir: [3, 1] }, rv: {}, rounds: 7 },
    stars: 9, note: 'best round of each list and level; the words and rounds do not score; at most 3 each' },
  { id: 'dictado', prefix: 'zs_dictado_', data: {}, stars: 0, note: 'nothing played yet' },
  { id: 'challenge', prefix: 'zs_challenge_',
    data: { v: 1, stars: { c_a: '2026-11-09', c_b: '2026-11-10', c_c: '2026-11-10' } },
    stars: 3, note: 'one per solved challenge' },
  { id: 'challenge', prefix: 'zs_challenge_',
    data: { v: 1, stars: { a: '2026-11-10', b: '2026-11-10', c: '2026-11-10', d: '2026-11-10', e: '2026-11-11' } },
    stars: 4, note: 'at most 3 a day' },
  { id: 'typing', prefix: 'zs_typing_',
    data: { v: 1, ls: { fj: { s: 3, w: 12 }, dk: { s: 2 }, sl: { s: 9 } }, ps: { 'story-x': { s: 1 } },
            wd: { es: { w: 24.5 }, en: { w: 55 } }, hunt: { s: 2 }, rk: 3, runs: [{ w: 99, a: 1, c: 500 }], keys: { a: [9, 1] } },
    stars: 19, note: 'lessons 3+2+3 (capped) + passage 1 + words 2+3 (capped) + hunt 2 + rank 3' },
  { id: 'typing', prefix: 'zs_typing_', data: { v: 1, rk: 40, ls: { fj: 'junk' }, wd: null }, stars: 7, note: 'rank stars cap at 7; junk scores 0' },
  { id: 'typing', prefix: 'zs_typing_', data: { v: 1 }, stars: 0, note: 'nothing typed yet' }
];

test.describe('per-app star rules', () => {

  test.beforeEach(async ({ page }) => {
    await injectMockProfile(page);
    await page.goto('/');
    await page.waitForFunction(() => !!window.getAppStars);
  });

  test('every rule scores its app the way that app records progress', async ({ page }) => {
    const got = await page.evaluate((cases) =>
      // @ts-ignore
      cases.map(c => window.getAppStars(c.id, c.data)), CASES);

    CASES.forEach((c, i) => {
      expect(got[i], `${c.id}${c.note ? ' — ' + c.note : ''}`).toBe(c.stars);
    });
  });

  test('getPlayerStats totals the six apps that used to score zero', async ({ page }) => {
    const stats = await page.evaluate(({ cases, key }) => {
      const newcomers = ['money', 'invest', 'bible', 'civics', 'codecadet', 'vocab'];
      const seen = new Set();
      cases.filter(c => newcomers.includes(c.id) && !seen.has(c.id) && seen.add(c.id))
           .forEach(c => localStorage.setItem(c.prefix + key, JSON.stringify(c.data)));
      // @ts-ignore
      const s = window.getPlayerStats('Test');
      return { total: s.totalStars, apps: s.appsWithStars };
    }, { cases: CASES, key: KEY });

    // 6 + 6 + 6 + 5 + 5 + 7
    expect(stats.total).toBe(35);
    expect(stats.apps).toBe(6);
  });

  // Guitar Jam lost its hub card and its games moved into Oído y Ritmo
  // (Dec 2026). A kid's total must not go down: Guitar Jam's saved stars
  // keep counting, and an Oído y Ritmo save from before scores the same.
  test('folding Guitar Jam into Oído y Ritmo keeps every star a kid had', async ({ page }) => {
    // Invented saves, in each app's own shape, as they were before the fold.
    const saves = {
      zs_guitar_: { chordsLearned: ['Em', 'Am', 'C', 'G', 'D', 'E', 'A', 'Dm', 'F', 'Bm'], totalStars: 5,
        songsCompleted: [{ songId: 'twinkle', bestStars: 3 }, { songId: 'jingle', bestStars: 3 }, { songId: 'ode', bestStars: 2 }],
        earStars: 3, earBestStreak: 6, chordsBuilt: ['Em', 'G'], songBest: { twinkle: { acc: 92, tempo: 100 } },
        earModes: { chord: { best: 9, stars: 3 } }, tempoPct: 90 },
      zs_oido_: { v: 1, g: { rhythm: 3, echo: 2, interval: 1 }, n: { rhythm: 4, echo: 1, interval: 1 },
        daily: { last: '2026-11-30', streak: 3, best: 3, n: 4 }, last: '2026-11-30' },
      zs_mathgalaxy_: { cadet: { bestStars: 3 } }
    };
    // The rules as they were before the fold (main, Nov 2026).
    const before = {
      zs_guitar_: d => d.totalStars || 0,
      zs_oido_: d => ['rhythm', 'highlow', 'same', 'direction', 'echo', 'interval', 'chord']
        .reduce((n, id) => n + Math.min(3, Math.max(0, d.g[id] | 0)), 0) + Math.min(30, d.daily.n | 0),
      zs_mathgalaxy_: d => d.cadet.bestStars
    };
    const totalBefore = Object.keys(saves).reduce((n, k) => n + before[k](saves[k]), 0);
    expect(totalBefore).toBe(5 + (3 + 2 + 1 + 4) + 3);

    const after = await page.evaluate(({ saves, key }) => {
      for (const k in saves) localStorage.setItem(k + key, JSON.stringify(saves[k]));
      // @ts-ignore
      const s = window.getPlayerStats('Test');
      // @ts-ignore
      return { total: s.totalStars, guitar: window.getAppStars('guitar', s.appStats.guitar), oido: window.getAppStars('oido', s.appStats.oido),
        // @ts-ignore
        configs: APP_STAR_CONFIGS.map(c => c.id) };
    }, { saves, key: KEY });
    expect(after.total).toBe(totalBefore);
    expect(after.guitar).toBe(5);
    expect(after.oido).toBe(10);
    expect(after.configs).toContain('guitar');

    // Playing the new guitar games in Oído y Ritmo only ever adds.
    const more = await page.evaluate((key) => {
      const k = 'zs_oido_' + key, d = JSON.parse(localStorage.getItem(k));
      d.g.strum = 2; d.g.gchange = 1;
      localStorage.setItem(k, JSON.stringify(d));
      // @ts-ignore
      return window.getPlayerStats('Test').totalStars;
    }, KEY);
    expect(more).toBe(totalBefore + 3);
  });

  test('an unknown app id falls back to totalStars and never throws', async ({ page }) => {
    const out = await page.evaluate(() => ({
      // @ts-ignore
      unknown: window.getAppStars('not_an_app', { totalStars: 4 }),
      // @ts-ignore
      empty: window.getAppStars('bible', {}),
      // @ts-ignore
      nullish: window.getAppStars('civics', null),
      // @ts-ignore
      junk: window.getAppStars('codecadet', { 'w1-1': 'not an object' })
    }));

    expect(out.unknown).toBe(4);
    expect(out.empty).toBe(0);
    expect(out.nullish).toBe(0);
    expect(out.junk).toBe(0);
  });

});
test.describe('app registration', () => {

  // These lists drifted apart once already: five apps saved to a key
  // nothing else read, and the Trophy Room kept its own star rules.
  // Every app that scores stars has to be known to all three.
  test('every scoring app is registered for sync and a trophy badge', () => {
    const auth = src('auth.js');
    const registry = auth.slice(auth.indexOf('var APP_STAR_CONFIGS'), auth.indexOf('var _starConfigById'));
    const apps = [...registry.matchAll(/id:\s*'([a-z]+)',\s*prefix:\s*'([^']+)'/g)]
      .map(m => ({ id: m[1], prefix: m[2] }));

    const sync = src('sync.js');
    const keyMap = sync.slice(sync.indexOf('var KEY_MAP'), sync.indexOf('// Household-shared'));
    const trophy = src('trophy-room.js');

    expect(apps.length, 'registry parsed').toBeGreaterThan(20);

    const notSynced = apps.filter(a => !keyMap.includes("'" + a.prefix + "'")).map(a => a.id);
    expect(notSynced, 'apps missing from CloudSync KEY_MAP').toEqual([]);

    // Four apps count toward the Explorer Rank but have never had a
    // badge on the wall. Left as-is deliberately; listed here so adding
    // an app forces a choice rather than silently landing in the gap.
    const KNOWN_BADGELESS = ['move', 'atlas', 'quest', 'bmcheck'];
    const noBadge = apps
      .filter(a => !new RegExp("id:\\s*'" + a.id + "'").test(trophy))
      .map(a => a.id);
    expect(noBadge.sort(), 'apps missing a Trophy Room badge')
      .toEqual(KNOWN_BADGELESS.slice().sort());
  });

  test('no app reads a bare, un-prefixed storage key', () => {
    // getUserAppKey('world') concatenates to `worlddiego`, not
    // `zs_world_diego` — the bug this whole audit started from.
    const files = fs.readdirSync(path.resolve(__dirname, '../../js'))
      .filter(f => f.endsWith('.js') && !/vexflow|zxing|lz-string/.test(f));

    const offenders = [];
    for (const f of files) {
      const body = src(f).replace(/^\s*\/\/.*$/gm, '');   // ignore comments
      for (const m of body.matchAll(/getUserAppKey\(\s*'([^']+)'\s*\)/g)) {
        if (!/^(zs_|littlemaestro_)/.test(m[1])) offenders.push(f + " -> '" + m[1] + "'");
      }
    }
    expect(offenders).toEqual([]);
  });
});
