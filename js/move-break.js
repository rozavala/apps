/* ================================================================
   MOVE BREAK — move-break.js
   The quick ways to get moving, shared by Move Quest and Sports Arena:

   - A 2-minute move break: four standing moves (no floor, no wall, a
     little space is enough), about two minutes in all, run by Move
     Quest's own player and coach voice. Little kids get shorter
     efforts with longer rests and only the simplest moves.
   - Today's challenge: one indoor challenge (Move Quest) and one
     outdoor challenge (Sports Arena) a day, the same for the whole
     family so siblings can do it together, with a count fitted to
     each kid's age group. A kid taps "I did it!" when it is done.

   Pure content and helpers; each app keeps its own saved data:
     zs_move_<kid>.breaks / .breakDays / .daily       (Move Quest)
     zs_sports_<kid>.daily, and a logged activity     (Sports Arena)

   Requires: move-quest-moves.js (the stick-figure library).
   ================================================================ */

var MoveBreak = (function() {
  'use strict';

  // Age groups, the same as Move Quest's: 1 Sprout (4–6), 2 Explorer
  // (7–9), 3 Athlete (10–12), 4 Champion (13+).
  function rankForAge(age) {
    var a = Number(age) || 8;
    return a >= 13 ? 4 : a >= 10 ? 3 : a >= 7 ? 2 : 1;
  }

  // ── The 2-minute break ──────────────────────────────────────────
  // Standing moves only: safe in a living room or a classroom.
  var SLOTS = [
    { cat: 'warmup',  ids: ['march', 'armCircles', 'twists'] },
    { cat: 'cardio',  ids: ['jacks', 'frogJumps', 'highKnees', 'heelKicks'] },
    { cat: 'strength', ids: ['squats', 'calfRaises', 'flamingo', 'lunges'] },
    { cat: 'stretch', ids: ['reachSky', 'toeTouch'] }
  ];
  var TIMING = { 1: { work: 20, rest: 10 }, 2: { work: 25, rest: 8 }, 3: { work: 25, rest: 6 }, 4: { work: 30, rest: 5 } };
  var TIER_NAMES = { 1: 'Sprout', 2: 'Explorer', 3: 'Athlete', 4: 'Champion' };

  function _hash(s) {
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function dayKey(d) {
    d = d || new Date();
    var m = d.getMonth() + 1, day = d.getDate();
    return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day;
  }
  // Local day number, so "today's" pick changes at local midnight.
  function _dayNum(d) {
    d = d || new Date();
    return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
  }

  function breakMoves(rank) {
    var M = typeof MoveQuestMoves !== 'undefined' ? MoveQuestMoves : null;
    return SLOTS.map(function(s) {
      return s.ids.map(function(id) { return M ? M.getMove(id) : null; })
        .filter(function(m) { return m && m.minTier <= rank; });
    });
  }

  // Four moves (warm-up, get the heart going, strong legs or balance, a
  // stretch), different each day and on each "another one".
  function breakPlan(rank, date, nonce) {
    rank = Math.max(1, Math.min(4, rank || 1));
    var t = TIMING[rank];
    var seed = dayKey(date) + '|' + rank + '|' + (nonce || 0);
    var moves = breakMoves(rank).map(function(list, i) {
      return list.length ? list[_hash(seed + '|' + i) % list.length] : null;
    }).filter(Boolean);
    return {
      isBreak: true, tierId: 'break', tierName: TIER_NAMES[rank], level: 0,
      work: t.work, rest: t.rest, rounds: 1, moves: moves,
      totalSec: moves.length * t.work + Math.max(0, moves.length - 1) * t.rest
    };
  }

  // ── Today's challenge ───────────────────────────────────────────
  // n: the count for each age group (Sprout, Explorer, Athlete,
  // Champion); 0 = not for that group. {n} is replaced by the count.
  // A challenge not meant for the youngest names a `sub` for them; the
  // order keeps a substitute away from its neighbours, so no kid gets the
  // same challenge two days running.
  var INDOOR = [
    { id: 'jacks',    move: 'jacks',      n: [10, 20, 30, 40], en: 'Do {n} jumping jacks.', es: 'Haz {n} saltos de tijera.' },
    { id: 'flamingo', move: 'flamingo',   n: [10, 20, 30, 45], en: 'Stand like a flamingo for {n} seconds on each leg.', es: 'Párate como flamenco {n} segundos en cada pierna.' },
    { id: 'frog',     move: 'frogJumps',  n: [5, 8, 12, 15],   en: 'Do {n} frog jumps.', es: 'Haz {n} saltos de rana.' },
    { id: 'wallsit',  move: 'wallSit',    n: [0, 20, 30, 45],  sub: 'tiptoe', en: 'Sit against a wall like a chair for {n} seconds.', es: 'Siéntate contra la pared como en una silla {n} segundos.' },
    { id: 'squats',   move: 'squats',     n: [8, 12, 20, 25],  en: 'Do {n} squats, slow and low.', es: 'Haz {n} sentadillas, lentas y bien abajo.' },
    { id: 'march',    move: 'march',      n: [30, 50, 100, 150], en: 'March in place and count to {n}.', es: 'Marcha en el lugar contando hasta {n}.' },
    { id: 'plank',    move: 'plank',      n: [0, 15, 30, 45],  sub: 'bear', en: 'Hold a plank for {n} seconds.', es: 'Aguanta la plancha {n} segundos.' },
    { id: 'tiptoe',   move: 'calfRaises', n: [10, 15, 20, 30], en: 'Rise up on your tiptoes {n} times.', es: 'Sube en puntillas {n} veces.' },
    { id: 'reach',    move: 'reachSky',   n: [5, 8, 10, 12],   en: 'Reach for the sky, then touch your toes: {n} times.', es: 'Estírate al cielo y después toca tus pies: {n} veces.' },
    { id: 'lunges',   move: 'lunges',     n: [0, 10, 16, 20],  sub: 'flamingo', en: 'Do {n} lunges, switching legs each time.', es: 'Haz {n} zancadas, cambiando de pierna cada vez.' },
    { id: 'bear',     move: 'bearCrawl',  n: [2, 2, 3, 4],     en: 'Bear-crawl across the room and back, {n} times.', es: 'Camina como oso de un lado a otro de la pieza, {n} veces.' }
  ];
  // Outdoor ones log into Sports Arena as an activity (sport: its id there).
  var OUTDOOR = [
    { id: 'race',   art: 'tree',   sport: 'running',    n: [2, 3, 5, 6],     en: 'Run to a tree or a fence and back, {n} times.', es: 'Corre hasta un árbol o una reja y vuelve, {n} veces.' },
    { id: 'kick',   art: 'ball',   sport: 'soccer',     n: [10, 20, 30, 40], en: 'Kick a ball against a wall {n} times.', es: 'Patea una pelota contra una pared {n} veces.' },
    { id: 'catch',  art: 'ball',   sport: 'workout',    n: [10, 15, 25, 40], en: 'Throw and catch a ball with someone {n} times.', es: 'Lanza y atrapa una pelota con alguien {n} veces.' },
    { id: 'rope',   art: 'rope',   sport: 'jumprope',   n: [0, 25, 50, 100], sub: 'bounce', en: 'Jump rope {n} times (short rests are fine).', es: 'Salta la cuerda {n} veces (puedes descansar un poco).' },
    { id: 'hop',    art: 'hop',    sport: 'workout',    n: [5, 8, 12, 15],   en: 'Hop on one foot {n} times, then on the other foot.', es: 'Salta en un pie {n} veces, y después en el otro.' },
    { id: 'bike',   art: 'wheel',  sport: 'biking',     n: [10, 15, 20, 30], en: 'Ride a bike or a scooter for {n} minutes.', es: 'Anda en bicicleta o scooter {n} minutos.' },
    { id: 'walk',   art: 'steps',  sport: 'walk',       n: [10, 15, 20, 30], en: 'Go for a {n}-minute walk with someone from the family.', es: 'Sal a caminar {n} minutos con alguien de la familia.' },
    { id: 'bounce', art: 'ball',   sport: 'basketball', n: [10, 20, 40, 60], en: 'Bounce a ball {n} times without losing it.', es: 'Bota una pelota {n} veces sin que se te escape.' }
  ];
  var GROWN_UP = { en: 'Ask a grown-up to come outside with you.', es: 'Pídele a un adulto que salga contigo.' };

  // The challenge of the day: the same for the whole family (counts by
  // age group; the youngest get a substitute for the few that are not
  // for them), never the same two days in a row.
  function today(kind, rank, date) {
    rank = Math.max(1, Math.min(4, rank || 1));
    var list = kind === 'outdoor' ? OUTDOOR : INDOOR;
    var c = list[(_dayNum(date) + (kind === 'outdoor' ? 3 : 0)) % list.length];
    if (!(c.n[rank - 1] > 0) && c.sub) c = list.filter(function(x) { return x.id === c.sub; })[0];
    var n = c.n[rank - 1];
    var out = {
      id: c.id, kind: kind, move: c.move || null, art: c.art || null, sport: c.sport || null, n: n,
      en: c.en.replace('{n}', n), es: c.es.replace('{n}', n)
    };
    if (kind === 'outdoor' && rank === 1) out.note = GROWN_UP;
    return out;
  }

  function _store(prefix, name) {
    return prefix + String(name || '').toLowerCase().replace(/\s+/g, '_');
  }
  function _read(key) { try { return JSON.parse(localStorage.getItem(key)) || {}; } catch (e) { return {}; } }

  // Was today's outdoor challenge done? (zs_sports_<kid>.daily[day])
  function outdoorDone(name, date) {
    var d = _read(_store('zs_sports_', name));
    return !!(d.daily && d.daily[dayKey(date)]);
  }

  // "I did it!" on Sports Arena: logged as an activity (a star, the
  // weekly streak and the family log, like any other) and marked done.
  function doOutdoor(name, ch) {
    if (!ch || outdoorDone(name)) return false;
    if (typeof SportsArena !== 'undefined' && SportsArena.logActivity) {
      SportsArena.logActivity({
        sportId: ch.sport || 'workout', duration: 0, notes: 'Daily challenge: ' + ch.en,
        appName: 'Sports Arena', appIcon: '🏅', logText: 'Daily challenge: ' + ch.en
      });
    }
    var key = _store('zs_sports_', name);
    var d = _read(key);
    d.daily = d.daily && typeof d.daily === 'object' ? d.daily : {};
    d.daily[dayKey()] = ch.id;
    try {
      localStorage.setItem(key, JSON.stringify(d));
      if (typeof CloudSync !== 'undefined' && CloudSync.online && CloudSync.push) CloudSync.push(key);
    } catch (e) {}
    return true;
  }

  // ── Art for the outdoor challenges ──────────────────────────────
  function art(kind) {
    var s = '<svg class="mb-art" viewBox="0 0 64 64" aria-hidden="true">';
    var ground = '<path d="M4 56 H60" stroke="#86efac" stroke-width="4" stroke-linecap="round"/>';
    if (kind === 'tree') {
      s += ground + '<rect x="40" y="34" width="6" height="22" rx="2" fill="#92400e"/>' +
        '<circle cx="43" cy="26" r="14" fill="#16a34a"/><circle cx="36" cy="30" r="8" fill="#22c55e"/>' +
        '<path d="M8 46 H28 M22 40 L28 46 L22 52" fill="none" stroke="#c2410c" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>';
    } else if (kind === 'ball') {
      s += ground + '<circle cx="32" cy="34" r="18" fill="#fff" stroke="#1c1b29" stroke-width="2.5"/>' +
        '<path d="M32 25 L40 31 L37 41 H27 L24 31 Z" fill="#1c1b29"/>' +
        '<path d="M32 25 V16 M40 31 L49 28 M37 41 L42 49 M27 41 L22 49 M24 31 L15 28" stroke="#1c1b29" stroke-width="2"/>';
    } else if (kind === 'rope') {
      s += ground + '<path d="M14 20 C14 64 50 64 50 20" fill="none" stroke="#c2410c" stroke-width="3" stroke-linecap="round"/>' +
        '<rect x="10" y="10" width="8" height="14" rx="3" fill="#2563eb"/><rect x="46" y="10" width="8" height="14" rx="3" fill="#2563eb"/>';
    } else if (kind === 'wheel') {
      s += ground + '<circle cx="18" cy="42" r="11" fill="none" stroke="#1c1b29" stroke-width="3"/><circle cx="46" cy="42" r="11" fill="none" stroke="#1c1b29" stroke-width="3"/>' +
        '<path d="M18 42 L28 26 H42 L46 42 M28 26 L34 42 H18 M40 20 H46 M24 22 H32" fill="none" stroke="#059669" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>';
    } else if (kind === 'steps' || kind === 'hop') {
      var foot = function(x, y, r) {
        return '<g transform="translate(' + x + ' ' + y + ') rotate(' + r + ')"><ellipse cx="0" cy="0" rx="5" ry="8" fill="#c2410c"/>' +
          '<circle cx="-3" cy="-11" r="1.8" fill="#c2410c"/><circle cx="0" cy="-12" r="1.8" fill="#c2410c"/><circle cx="3" cy="-11" r="1.8" fill="#c2410c"/></g>';
      };
      s += kind === 'hop' ? foot(20, 50, -10) + foot(32, 34, -10) + foot(44, 18, -10)
        : foot(22, 50, -8) + foot(40, 40, 8) + foot(24, 28, -8) + foot(42, 16, 8);
    }
    return s + '</svg>';
  }

  return {
    rankForAge: rankForAge, breakPlan: breakPlan, breakMoves: breakMoves, today: today,
    outdoorDone: outdoorDone, doOutdoor: doOutdoor, art: art, dayKey: dayKey,
    INDOOR: INDOOR, OUTDOOR: OUTDOOR, TIMING: TIMING
  };
})();
