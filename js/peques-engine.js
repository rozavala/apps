/* ================================================================
   PEQUES — engine (js/peques-engine.js)
   What can be checked without a browser: the saved progress and its
   stars, when an activity is finished, which thing to ask for next,
   and the words a toddler hears (in Spanish, English or both).

   Per kid, one JSON blob at zs_peques_<kid>:
     { v: 1,
       done:  { '<activity>': 'YYYY-MM-DD' },   // finished once (a star)
       seen:  { animals: { cow: 1 }, peekaboo: {…}, words: {…}, count: { 3: 1 } },
       n:     { colors: 4, shapes: 2, music: 31, bubbles: 9 },
       days:  { 'YYYY-MM-DD': 1 },               // days with 10+ taps
       today: { d: 'YYYY-MM-DD', n: 7 },
       last:  'YYYY-MM-DD' }
   Stars (js/auth.js, APP_STAR_CONFIGS 'peques'): one for each activity
   finished (up to 8) and one for each day played (up to 30). Nothing
   is ever taken away. Fields are only ever added.
   ================================================================ */

var PequesEngine = (function (D) {
  'use strict';

  var IDS = D.ACTIVITIES.map(function (a) { return a.id; });
  var DAY_TAPS = 10;            // taps in a day that make it a day played
  var MAX_DAYS = 30;

  function obj(x) { return x && typeof x === 'object' && !Array.isArray(x) ? x : {}; }

  // A saved blob, cleaned up (whatever was there is kept).
  function normalize(d) {
    d = obj(d);
    d.v = 1;
    d.done = obj(d.done); d.seen = obj(d.seen); d.n = obj(d.n); d.days = obj(d.days); d.today = obj(d.today);
    return d;
  }

  // The rule in js/auth.js (a test checks they agree).
  function stars(d) {
    d = d && typeof d === 'object' ? d : {};
    var done = obj(d.done), days = obj(d.days), n = 0;
    IDS.forEach(function (id) { if (done[id]) n++; });
    return n + Math.min(MAX_DAYS, Object.keys(days).filter(function (k) { return /^\d{4}-\d\d-\d\d$/.test(k) && days[k]; }).length);
  }

  // How far along an activity is, 0 to 1 (1 = finished).
  function progress(d, act) {
    d = normalize(d);
    switch (act) {
      case 'animals': case 'peekaboo': return Math.min(1, Object.keys(obj(d.seen[act])).filter(isAnimal).length / D.ANIMALS.length);
      case 'words': return Math.min(1, Object.keys(obj(d.seen.words)).filter(isWord).length / D.WORDS.length);
      case 'count': {
        var c = obj(d.seen.count), k = 0;
        for (var i = 1; i <= 5; i++) if (c[i]) k++;
        return k / 5;
      }
      default: return D.GOALS[act] ? Math.min(1, (d.n[act] | 0) / D.GOALS[act]) : 0;
    }
  }
  function isAnimal(id) { return D.ANIMALS.some(function (a) { return a.id === id; }); }
  function isWord(id) { return D.WORDS.some(function (w) { return w.id === id; }); }

  // Something happened in an activity: a tap on an animal (key = its id),
  // a color found, a count to 3 finished (key = 3), a note, a pop…
  // Returns { finished: true } the first time the activity is finished,
  // and dayStar: true when this tap made today a day played.
  function record(d, act, key, today) {
    normalize(d);
    var out = { finished: false, dayStar: false };
    if (IDS.indexOf(act) < 0) return out;
    if (act === 'animals' || act === 'peekaboo' || act === 'words' || act === 'count') {
      d.seen[act] = obj(d.seen[act]);
      if (key != null) d.seen[act][key] = 1;
    } else {
      d.n[act] = (d.n[act] | 0) + 1;
    }
    // today's taps
    if (d.today.d !== today) d.today = { d: today, n: 0 };
    d.today.n = (d.today.n | 0) + 1;
    if (d.today.n >= DAY_TAPS && !d.days[today]) { d.days[today] = 1; out.dayStar = true; }
    if (!d.done[act] && progress(d, act) >= 1) { d.done[act] = today; out.finished = true; }
    d.last = today;
    return out;
  }

  // Random numbers (seeded, so tests can repeat a session).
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
  function shuffle(r, arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  // The next thing to ask for: never the same one twice in a row.
  function nextAsk(r, ids, prev) {
    var c = ids.filter(function (x) { return x !== prev; });
    return c.length ? c[Math.floor(r() * c.length) % c.length] : ids[0];
  }
  // Counting: 1, 2, 3, 4, 5 the first time, then any number 1 to 5
  // (never the same twice in a row), with a different thing each time.
  function nextCount(r, prev, round) {
    var n = round < 5 ? round + 1 : nextAsk(r, [1, 2, 3, 4, 5], prev ? prev.n : null);
    var things = D.COUNT_THINGS.map(function (t) { return t.id; });
    var thing = nextAsk(r, things, prev ? prev.thing : null);
    return { n: n, thing: thing };
  }
  // Peekaboo: three hiding places, three different animals.
  function hideAnimals(r, prevIds) {
    var pool = D.ANIMALS.map(function (a) { return a.id; });
    // prefer animals not found in the last round
    var fresh = pool.filter(function (id) { return (prevIds || []).indexOf(id) < 0; });
    return shuffle(r, fresh.length >= 3 ? fresh : pool).slice(0, 3);
  }

  // ── Words a toddler hears ──────────────────────────────────────
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function find(list, id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]; return null; }

  // Each returns [spanish, english].
  function sayAnimal(id) {
    var a = find(D.ANIMALS, id);
    return a ? [cap(a.es) + ' dice ' + a.s[0] + '.', cap(a.en) + ' says ' + a.s[1] + '.'] : ['', ''];
  }
  function sayFound(id) {          // peekaboo: an animal peeks out
    var a = find(D.ANIMALS, id);
    return a ? ['¡Aquí está ' + a.es + '! ' + cap(a.s[0]) + '.', 'Here is ' + a.en + '! ' + cap(a.s[1]) + '.'] : ['', ''];
  }
  function sayColor(id) { var c = find(D.COLORS, id); return c ? [cap(c.es) + '.', cap(c.en) + '.'] : ['', '']; }
  function askColor(id) { var c = find(D.COLORS, id); return c ? ['¿Dónde está el ' + c.es + '?', 'Where is ' + c.en + '?'] : ['', '']; }
  function sayShape(id) { var s = find(D.SHAPES, id); return s ? [cap(s.es) + '.', cap(s.en) + '.'] : ['', '']; }
  function askShape(id) {
    var s = find(D.SHAPES, id);
    return s ? ['¿Dónde está ' + s.es + '?', 'Where is ' + s.en + '?'] : ['', ''];
  }
  // Counting aloud: the number of the item just touched (1-based).
  function sayNumber(k) { return [D.NUMBERS.es[k - 1], D.NUMBERS.en[k - 1]]; }
  function sayTotal(n, thingId) {
    var t = find(D.COUNT_THINGS, thingId);
    if (!t) return ['', ''];
    var es = (t.f ? D.NUMBERS.esF : D.NUMBERS.esM)[n - 1] + ' ' + t.es[n === 1 ? 0 : 1];
    var en = D.NUMBERS.en[n - 1] + ' ' + t.en[n === 1 ? 0 : 1];
    return ['¡' + cap(es) + '!', cap(en) + '!'];
  }
  function sayWord(id) { var w = find(D.WORDS, id); return w ? [cap(w.es) + '.', cap(w.en) + '.'] : ['', '']; }
  function sayKey(m) { var k = null; D.KEYS.forEach(function (x) { if (x.m === m) k = x; }); return k ? [cap(k.es), k.en] : ['', '']; }

  // [es, en] → what to say, in order, for the kid's language.
  function lines(pair, lang) {
    if (!pair || (!pair[0] && !pair[1])) return [];
    if (lang === 'es') return [{ text: pair[0], lang: 'es' }];
    if (lang === 'en') return [{ text: pair[1], lang: 'en' }];
    if (pair[0] === pair[1]) return [{ text: pair[0], lang: 'es' }];
    return [{ text: pair[0], lang: 'es' }, { text: pair[1], lang: 'en' }];
  }

  return {
    IDS: IDS, DAY_TAPS: DAY_TAPS, MAX_DAYS: MAX_DAYS,
    normalize: normalize, stars: stars, progress: progress, record: record,
    rng: rng, shuffle: shuffle, nextAsk: nextAsk, nextCount: nextCount, hideAnimals: hideAnimals,
    sayAnimal: sayAnimal, sayFound: sayFound, sayColor: sayColor, askColor: askColor, sayShape: sayShape, askShape: askShape,
    sayNumber: sayNumber, sayTotal: sayTotal, sayWord: sayWord, sayKey: sayKey, lines: lines, find: find
  };
})(typeof PequesData !== 'undefined' ? PequesData : require('./peques-data.js'));

if (typeof module !== 'undefined' && module.exports) module.exports = PequesEngine;
