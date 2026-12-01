/* ================================================================
   SEGURO Y LISTO — rules (js/seguro-engine.js)
   Pure functions, no DOM: the kid's saved progress, the stars, the
   scoring of the games and the parent's home info (address, phones,
   meeting place). Shared by the app and its tests.

   Saved per kid at zs_seguro_<kid> (one JSON blob, synced):
     { v: 1, lang: 'es' | 'en',
       les:  { when911: 0..3, lost: …, rules, quake, fire, firstaid, kit },
       prac: { addr: 0..3, phone: 0..3, call: 0..3 },
       kit:  { water: 1, food: 1, … }          found at home with a grown-up
       drills: [ { k: 'quake' | 'fire', d: 'YYYY-MM-DD', t: <ms> } ] }
   Only ever add fields; older blobs load as they are.

   Stars (the same rule is in APP_STAR_CONFIGS in js/auth.js):
     - each lesson and each practice game: its best, 0–3
     - the kit found at home: one star for every 4 things, at most 3
     - drills a parent checked: 2 stars each, counting at most one
       earthquake drill and one fire drill a month

   The household's home info lives at zs_safety_home (household data,
   synced to every device; never in the repo):
     { v: 1, address: { number, street, unit, city, state, zip },
       phones: [ { label, num } ]  (up to 2, 10 digits each),
       meeting: 'the big tree by the mailbox', hideBody: false }
   Only a parent writes it, behind the parent PIN.
   ================================================================ */

var SeguroEngine = (function() {
  'use strict';

  var PREFIX = 'zs_seguro_';
  var HOME_KEY = 'zs_safety_home';
  var LESSON_IDS = ['when911', 'lost', 'rules', 'quake', 'fire', 'firstaid', 'kit'];
  var PRACTICE_IDS = ['addr', 'phone', 'call'];
  var KIT_IDS = ['water', 'food', 'opener', 'flashlight', 'batteries', 'radio', 'firstaid', 'whistle', 'meds', 'charger', 'blanket', 'shoes'];
  var DRILL_KINDS = ['quake', 'fire'];
  var MAX_DRILLS = 200;        // kept (newest), so the blob stays small
  var MAX_PHONES = 2;
  var LIMITS = { number: 6, street: 60, unit: 16, city: 40, state: 2, zip: 5, label: 20, meeting: 80 };

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function dayKey(d) { d = d || new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function isDay(k) { return /^\d{4}-\d\d-\d\d$/.test(String(k)); }
  function obj(x) { return x && typeof x === 'object' && !Array.isArray(x) ? x : {}; }
  function clamp3(n) { n = n | 0; return n < 0 ? 0 : n > 3 ? 3 : n; }

  // ── the kid's progress ───────────────────────────────────────
  function migrate(raw) {
    var d = obj(raw);
    if (!d.v) d.v = 1;
    if (d.lang !== 'es' && d.lang !== 'en') d.lang = 'es';
    d.les = obj(d.les);
    d.prac = obj(d.prac);
    d.kit = obj(d.kit);
    if (!Array.isArray(d.drills)) d.drills = [];
    d.drills = d.drills.filter(function(x) { return x && DRILL_KINDS.indexOf(x.k) !== -1 && isDay(x.d); });
    return d;
  }

  // Keep the best stars for a lesson or a game. Returns how many new stars.
  function best(map, id, stars) {
    var old = clamp3(map[id]), now = clamp3(stars);
    if (now > old) { map[id] = now; return now - old; }
    return 0;
  }

  function kitCount(kit) {
    var n = 0; kit = obj(kit);
    KIT_IDS.forEach(function(id) { if (kit[id]) n++; });
    return n;
  }
  function kitStars(kit) { return Math.min(3, Math.floor(kitCount(kit) / 4)); }

  // Drills that count: at most one of each kind in a calendar month.
  function drillMonths(drills) {
    var seen = {};
    (Array.isArray(drills) ? drills : []).forEach(function(x) {
      if (!x || DRILL_KINDS.indexOf(x.k) === -1 || !isDay(x.d)) return;
      seen[x.k + ':' + String(x.d).slice(0, 7)] = true;
    });
    return Object.keys(seen).length;
  }
  function drillStars(drills) { return 2 * drillMonths(drills); }

  // A parent checked a drill. Returns { counted: true } when it earns stars
  // (the first of its kind this month).
  function addDrill(d, kind, day, t) {
    if (DRILL_KINDS.indexOf(kind) === -1 || !isDay(day)) return { ok: false, counted: false };
    var before = drillMonths(d.drills);
    d.drills.push({ k: kind, d: day, t: t || Date.now() });
    if (d.drills.length > MAX_DRILLS) d.drills = d.drills.slice(-MAX_DRILLS);
    return { ok: true, counted: drillMonths(d.drills) > before };
  }
  function lastDrill(d, kind) {
    var last = null;
    (d.drills || []).forEach(function(x) { if (x.k === kind && (!last || x.d >= last.d)) last = x; });
    return last;
  }

  function stars(d) {
    d = obj(d);
    var n = 0, k, les = obj(d.les), prac = obj(d.prac);
    for (k in les) if (LESSON_IDS.indexOf(k) !== -1) n += clamp3(les[k]);
    for (k in prac) if (PRACTICE_IDS.indexOf(k) !== -1) n += clamp3(prac[k]);
    n += kitStars(d.kit);
    n += drillStars(d.drills);
    return n;
  }

  // ── scoring ──────────────────────────────────────────────────
  // A quiz: how many were right on the first try, out of how many.
  // Finishing always earns at least one star.
  function quizStars(right, total) {
    if (!(total > 0)) return 0;
    right = Math.max(0, Math.min(total, right | 0));
    if (right === total) return 3;
    if (right / total >= 2 / 3) return 2;
    return 1;
  }
  // A practice game: mistakes and hints (a hint counts as a mistake).
  // Copying the number while it is shown is worth one star; from memory, up to 3.
  function practiceStars(mistakes, hints, copy) {
    if (copy) return 1;
    var m = (mistakes | 0) + (hints | 0);
    return m === 0 ? 3 : m <= 2 ? 2 : 1;
  }

  // Order game: the kid taps steps; true while each tap is the next one.
  function orderTap(done, tapIndex) { return tapIndex === done; }

  // Pack game: which of the shown things belong in the kit.
  function packCheck(id) { return KIT_IDS.indexOf(id) !== -1; }

  // ── the phone keypad ─────────────────────────────────────────
  function digits(s) { return String(s == null ? '' : s).replace(/\D+/g, ''); }
  // 10 US digits; a leading 1 is dropped. Anything else is not a phone.
  function cleanPhone(s) {
    var n = digits(s);
    if (n.length === 11 && n.charAt(0) === '1') n = n.slice(1);
    return /^[2-9]\d{2}[2-9]\d{6}$/.test(n) ? n : '';
  }
  function formatPhone(n) {
    n = digits(n);
    if (n.length !== 10) return n;
    return '(' + n.slice(0, 3) + ') ' + n.slice(3, 6) + '-' + n.slice(6);
  }
  // The pretend phone: has the kid dialled 9-1-1? 'ok', 'more' (keep going) or 'wrong'.
  function dial911(seq) {
    var s = digits(seq), want = '911';
    if (s === want) return 'ok';
    if (want.indexOf(s) === 0) return 'more';
    return 'wrong';
  }
  // Typing a number digit by digit: is this digit the next one?
  function nextDigitOk(target, typed, digit) {
    target = digits(target); typed = digits(typed);
    return typed.length < target.length && target.charAt(typed.length) === String(digit);
  }

  // ── the home info (parent) ───────────────────────────────────
  function clip(s, n) { return String(s == null ? '' : s).replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, n); }
  function emptyHome() {
    return { v: 1, address: { number: '', street: '', unit: '', city: '', state: '', zip: '' }, phones: [], meeting: '', hideBody: false };
  }
  function migrateHome(raw) {
    var h = obj(raw), out = emptyHome(), a = obj(h.address);
    out.address.number = digits(a.number).slice(0, LIMITS.number);
    out.address.street = clip(a.street, LIMITS.street);
    out.address.unit = clip(a.unit, LIMITS.unit);
    out.address.city = clip(a.city, LIMITS.city);
    out.address.state = String(a.state == null ? '' : a.state).toUpperCase().replace(/[^A-Z]/g, '').slice(0, LIMITS.state);
    out.address.zip = digits(a.zip).slice(0, LIMITS.zip);
    (Array.isArray(h.phones) ? h.phones : []).forEach(function(p) {
      p = obj(p);
      var num = cleanPhone(p.num);
      if (num && out.phones.length < MAX_PHONES) out.phones.push({ label: clip(p.label, LIMITS.label), num: num });
    });
    out.meeting = clip(h.meeting, LIMITS.meeting);
    out.hideBody = h.hideBody === true;
    if (h._syncedAt) out._syncedAt = h._syncedAt;
    return out;
  }
  // The parent's form. Returns { ok, errors: [field], home } — home is
  // only valid when ok. Every field may be left empty (nothing set up).
  function setHome(input) {
    input = obj(input);
    var a = obj(input.address), errors = [];
    var num = String(a.number == null ? '' : a.number).trim();
    if (num && !/^\d{1,6}$/.test(num)) errors.push('number');
    var zip = String(a.zip == null ? '' : a.zip).trim();
    if (zip && !/^\d{5}$/.test(zip)) errors.push('zip');
    var st = String(a.state == null ? '' : a.state).trim();
    if (st && !/^[A-Za-z]{2}$/.test(st)) errors.push('state');
    if ((num || a.street || a.city) && !(num && clip(a.street, 99) && clip(a.city, 99))) errors.push('address');
    var phones = [];
    (Array.isArray(input.phones) ? input.phones : []).slice(0, MAX_PHONES).forEach(function(p, i) {
      p = obj(p);
      var raw = String(p.num == null ? '' : p.num).trim();
      if (!raw) return;
      var n = cleanPhone(raw);
      if (!n) errors.push('phone' + i); else phones.push({ label: p.label, num: n });
    });
    var home = migrateHome({ address: a, phones: phones, meeting: input.meeting, hideBody: input.hideBody === true });
    return { ok: errors.length === 0, errors: errors, home: home };
  }
  function hasAddress(h) { var a = obj(obj(h).address); return !!(a.number && a.street && a.city); }
  function hasPhone(h) { return !!(obj(h).phones && h.phones.length); }
  function addressLine(h) {
    var a = obj(obj(h).address);
    if (!a.number) return '';
    var line = a.number + ' ' + a.street + (a.unit ? ', ' + a.unit : '');
    var town = a.city + (a.state ? ', ' + a.state : '') + (a.zip ? ' ' + a.zip : '');
    return line + (a.city ? ', ' + town : '');
  }
  // Said aloud digit by digit ("1 4 5 0"), the way you say it on the phone.
  function spaced(n) { return digits(n).split('').join(' '); }

  // ── multiple choice with made-up wrong answers ───────────────
  function rngFrom(seed) {
    var s = (seed | 0) || 1;
    return function() { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
  }
  function shuffle(a, rnd) {
    a = a.slice(); rnd = rnd || Math.random;
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function same(a, b) { return String(a).trim().toLowerCase() === String(b).trim().toLowerCase(); }
  // n options: the real one and n-1 from the pool that are not it.
  function choices(real, pool, n, rnd) {
    var others = shuffle((pool || []).filter(function(x) { return x && !same(x, real); }), rnd);
    var uniq = [];
    others.forEach(function(x) { if (!uniq.some(function(y) { return same(x, y); })) uniq.push(x); });
    return shuffle([real].concat(uniq.slice(0, Math.max(0, (n || 3) - 1))), rnd);
  }

  return {
    PREFIX: PREFIX, HOME_KEY: HOME_KEY, LESSON_IDS: LESSON_IDS, PRACTICE_IDS: PRACTICE_IDS, KIT_IDS: KIT_IDS,
    DRILL_KINDS: DRILL_KINDS, LIMITS: LIMITS, MAX_PHONES: MAX_PHONES,
    dayKey: dayKey, migrate: migrate, best: best, stars: stars,
    kitCount: kitCount, kitStars: kitStars, drillMonths: drillMonths, drillStars: drillStars, addDrill: addDrill, lastDrill: lastDrill,
    quizStars: quizStars, practiceStars: practiceStars, orderTap: orderTap, packCheck: packCheck,
    digits: digits, cleanPhone: cleanPhone, formatPhone: formatPhone, dial911: dial911, nextDigitOk: nextDigitOk,
    emptyHome: emptyHome, migrateHome: migrateHome, setHome: setHome, hasAddress: hasAddress, hasPhone: hasPhone,
    addressLine: addressLine, spaced: spaced,
    rngFrom: rngFrom, shuffle: shuffle, choices: choices
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = SeguroEngine;
