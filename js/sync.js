/* ================================================================
   CLOUD SYNC CLIENT
   Plain REST sync for VPS + Tailscale. No dependencies.
   ================================================================ */

/* ── Automated browsers never reach the live server ─────────────
   Playwright, Puppeteer and WebDriver all set navigator.webdriver.
   The test suite expects to run with no route to the family server,
   but a run from a machine on the tailnet reached it: it pushed fake
   profiles and copied a test routine onto every kid. So under
   automation, any request to the server host (fetch, XHR, beacon)
   is refused here, for every script on the page. Tests that stub
   window.fetch themselves are unaffected. Set
   window.ZS_ALLOW_LIVE_SERVER = true before this script to opt out. */
(function() {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return;
  if (!navigator.webdriver || window.ZS_ALLOW_LIVE_SERVER) return;
  var LIVE_HOST = 'tail57521e.ts.net';
  function isLive(target) {
    try { return String((target && target.url) || target).indexOf(LIVE_HOST) !== -1; } catch (e) { return false; }
  }
  var realFetch = window.fetch;
  if (realFetch) {
    window.fetch = function(input) {
      if (isLive(input)) return Promise.reject(new TypeError('Blocked: automated browser must not reach the live sync server'));
      return realFetch.apply(this, arguments);
    };
  }
  if (navigator.sendBeacon) {
    var realBeacon = navigator.sendBeacon.bind(navigator);
    navigator.sendBeacon = function(url) { return isLive(url) ? false : realBeacon.apply(null, arguments); };
  }
  if (typeof XMLHttpRequest !== 'undefined') {
    var realOpen = XMLHttpRequest.prototype.open;
    XMLHttpRequest.prototype.open = function(method, url) {
      if (isLive(url)) throw new Error('Blocked: automated browser must not reach the live sync server');
      return realOpen.apply(this, arguments);
    };
  }
})();

var CloudSync = (function() {
  'use strict';

  // ── Set this to your VPS Tailscale IP ──────────────────────
  var SYNC_SERVER = 'https://all-options-dev.tail57521e.ts.net';
  // ──────────────────────────────────────────────────────────

  // The extended-family site (apps.rozavala.com, see js/auth.js): its own
  // server is the page's origin, behind the same Cloudflare Access login.
  // There, only the signed-in person's data and the shared tree sync: no
  // household items, no profiles.
  var FAMILY = typeof zsFamilySite === 'function' && zsFamilySite();
  if (FAMILY) SYNC_SERVER = location.origin;
  function _userKey(u) {
    return typeof zsUserKey === 'function' ? zsUserKey(u) : u.name.toLowerCase().replace(/\s+/g, '_');
  }

  var KEY_MAP = {
    'zs_mathgalaxy_': 'mathgalaxy',
    'zs_chile_': 'chile',
    'zs_chess_': 'chess',
    'zs_fe_': 'fe',
    'zs_guitar_': 'guitar',
    'zs_art_': 'art',
    'zs_sports_': 'sports',
    'zs_move_': 'move',
    'zs_lab_': 'lab',
    'zs_world_': 'world',
    'zs_atlas_': 'atlas',
    'zs_story_': 'story',
    'zs_quest_': 'quest',
    'zs_guess_': 'guess',
    'zs_bmcheck_': 'bmcheck',
    'zs_activity_': 'activity',
    'zs_routines_': 'routines',
    'zs_money_': 'money',
    'zs_invest_': 'invest',
    'zs_bible_': 'bible',
    'zs_civics_': 'civics',
    'zs_codecadet_': 'codecadet',
    'zs_vocab_': 'vocab',
    'zs_worldcup_': 'worldcup',
    'zs_patron_': 'patron',
    'zs_vacquiz_': 'vacquiz',
    'zs_circuit_': 'circuit',
    'zs_engineer_': 'engineer',
    'zs_taller_': 'taller',
    'zs_negocio_': 'negocio',
    'zs_euclid_': 'euclid',
    'zs_cocina_': 'cocina',
    'zs_marinero_': 'marinero',
    'zs_naturaleza_': 'naturaleza',
    'zs_secretos_': 'secretos',
    'zs_clock_': 'clock',
    'zs_lector_': 'lector',
    'zs_escritura_': 'escritura',
    'zs_linea_': 'linea',
    'zs_mapa_': 'mapa',
    'zs_codelab_': 'codelab',
    'zs_logica_': 'logica',
    'zs_typing_': 'typing',
    'zs_huerto_': 'huerto',
    'zs_trivia_': 'trivia',
    'zs_seguro_': 'seguro',
    'zs_oido_': 'oido',
    'zs_memoriza_': 'memoriza',
    'zs_sky_': 'sky',
    'zs_peques_': 'peques',
    'zs_calculo_': 'calculo',
    'zs_arbol_': 'arbol',
    'zs_challenge_': 'challenge',
    'zs_review_': 'review',
    'zs_dictado_': 'dictado',
    'zs_examen_': 'examen',
    'littlemaestro_': 'littlemaestro',
  };

  // Household-shared single-key items (no per-kid prefix). All clients
  // sync these to/from the synthetic kid `_household` so the family
  // sees the same shopping list, weekly menu, and calendar URLs across
  // every device. Sports matches use a dedicated shared bucket of
  // their own (zs_sports_matches_shared) and ride along here too.
  var HOUSEHOLD_KEYS = {
    'zs_shopping_list':         'shopping',
    'zs_menu':                  'menu',
    'zs_fcal_urls':             'fcal_urls',
    'zs_sports_matches_shared': 'sports_matches',
    'zs_home_location':         'home_location',
    'zs_deleted_profiles':      'deleted_profiles',
    'zs_summer_todos':          'summer',
    'wc2026.v2':                'worldcup',
    'zs_vacation':              'vacation',
    'zs_off_hours':             'off_hours',
    'zs_bank':                  'bank',
    'zs_challenges':            'challenges',
    'zs_hub_minage':            'hub_minage',
    // Parents Corner: show seasonal apps (the World Cup) all year.
    'zs_hub_seasonal':          'hub_seasonal',
    // Seguro y Listo: the address, parents' phones and fire meeting place a
    // parent typed behind the PIN, for the kids' practice games.
    'zs_safety_home':           'safety_home'
    // The family tree (Árbol familiar) is household data too, but too big for this
    // path: js/arbol-db.js keeps it in IndexedDB and syncs it in compressed pieces.
  };
  var HOUSEHOLD_KID = '_household';

  var state = {
    online: false,
    server: SYNC_SERVER,
    isConfigured: function() { return SYNC_SERVER.indexOf('x.x.x') === -1; },
  };

  function _getAppInfo(key) {
    if (!key) return null;
    if (HOUSEHOLD_KEYS[key]) {
      return { kidKey: HOUSEHOLD_KID, appName: HOUSEHOLD_KEYS[key], household: true };
    }
    for (var prefix in KEY_MAP) {
      if (key.indexOf(prefix) === 0) {
        var kidKey = key.replace(prefix, '').replace('_recital', '');
        var appName = KEY_MAP[prefix];
        if (key.indexOf('_recital') !== -1) appName = 'lm_recital';
        return { kidKey: kidKey, appName: appName };
      }
    }
    return null;
  }

  function _fetchWithTimeout(url, options) {
    if (!options) options = {};
    var timeout = options.timeout || 8000;
    
    if (typeof AbortController !== 'undefined') {
      var controller = new AbortController();
      var id = setTimeout(function() { controller.abort(); }, timeout);

      var fetchOpts = Object.assign({}, options, { signal: controller.signal });
      delete fetchOpts.timeout;

      return fetch(url, fetchOpts)
        .then(function(res) { clearTimeout(id); return res; })
        .catch(function(err) { clearTimeout(id); throw err; });
    } else {
      // Fallback for browsers without AbortController
      return fetch(url, options);
    }
  }

  function _mergeLists(listA, listB) {
    var map = {};
    if (!Array.isArray(listA)) listA = [];
    if (!Array.isArray(listB)) listB = [];
    listA.concat(listB).forEach(function(item) {
      if (!item || !item.ts) return;
      var key = item.ts + '_' + (item.app || '') + '_' + (item.desc || '');
      map[key] = item;
    });
    var merged = [];
    for (var k in map) merged.push(map[k]);
    return merged.sort(function(a, b) { return b.ts - a.ts; }).slice(0, 100);
  }

  // Parse _syncedAt regardless of whether the producer wrote a number
  // (client) or an ISO string (server.js stamps `new Date().toISOString()`
  // on every PUT). Without this, Number(isoString) → NaN → 0, and the
  // pull comparison `sTime > lTime` was always 0 > 0 = false. The
  // server-stored copy was only ever written to a fresh device.
  function _parseTs(v) {
    if (!v) return 0;
    if (typeof v === 'number') return v;
    var n = new Date(v).getTime();
    return isNaN(n) ? 0 : n;
  }

  // Count "filled" fields in a World Cup picks object — used as the
  // tiebreaker when two devices have a bracket for the same member id
  // and we want to keep the more complete one rather than coin-flip.
  function _wcPickRichness(p) {
    if (!p) return 0;
    var n = 0;
    ['groupWinners','groupRunnersUp','groupThird','ko','scores'].forEach(function(k) {
      var v = p[k];
      if (v && typeof v === 'object') n += Object.keys(v).length;
    });
    ['champion','runnerUp','goldenBoot'].forEach(function(k) {
      if (p[k]) n += 1;
    });
    return n;
  }

  // Deep-merge two World Cup picks objects. Union every collection
  // (groupWinners, ko[stage], scores, etc.) so a key entered on either
  // side never disappears; on a direct key conflict, the newer
  // snapshot wins. Scalars (champion, runnerUp, goldenBoot) prefer
  // the newer side's non-empty value.
  function _mergeWcPicks(local, server, localNewer) {
    if (!local && !server) return null;
    if (!local) return server;
    if (!server) return local;
    var older = localNewer ? server : local;
    var newer = localNewer ? local : server;
    function unionMap(o, n) { return Object.assign({}, o || {}, n || {}); }
    var oko = older.ko || {}, nko = newer.ko || {};
    function nonEmpty(a, b) { return (a !== null && a !== undefined && a !== '') ? a : b; }
    return {
      groupWinners:    unionMap(older.groupWinners,    newer.groupWinners),
      groupRunnersUp:  unionMap(older.groupRunnersUp,  newer.groupRunnersUp),
      groupThird:      unionMap(older.groupThird,      newer.groupThird),
      ko: {
        R32:   unionMap(oko.R32,   nko.R32),
        R16:   unionMap(oko.R16,   nko.R16),
        QF:    unionMap(oko.QF,    nko.QF),
        SF:    unionMap(oko.SF,    nko.SF),
        '3rd': unionMap(oko['3rd'], nko['3rd']),
        Final: unionMap(oko.Final, nko.Final),
      },
      champion:          nonEmpty(newer.champion,   older.champion)   || null,
      runnerUp:          nonEmpty(newer.runnerUp,   older.runnerUp)   || null,
      goldenBoot:        nonEmpty(newer.goldenBoot, older.goldenBoot) || '',
      // Admin "golden boot correct" flag: newer side wins rather than an
      // OR-merge, so an admin un-checking it (or a stale true from before
      // the award existed) can actually propagate and clear instead of
      // being stuck true forever across devices.
      goldenBootCorrect: (newer.goldenBootCorrect !== undefined
        ? !!newer.goldenBootCorrect : !!older.goldenBootCorrect),
      mode:              nonEmpty(newer.mode, older.mode) || 'buildup',
      // Score predictions: union by match id. On direct conflict
      // (same match, two predictions), newer side wins so the most
      // recent typed prediction doesn't get clobbered.
      scores: unionMap(older.scores, newer.scores),
    };
  }

  // Deep-merge two match-override objects (per match id). Every
  // editable field is unioned with newer-side-wins on conflict, except
  // that a side with a real `result` always beats a side without one.
  function _mergeWcOverride(local, server, localNewer) {
    if (!local) return server;
    if (!server) return local;
    var older = localNewer ? server : local;
    var newer = localNewer ? local : server;
    var out = Object.assign({}, older, newer);
    var sHasRes = server.result != null, lHasRes = local.result != null;
    if (sHasRes && !lHasRes) out.result = server.result;
    else if (lHasRes && !sHasRes) out.result = local.result;
    // both have result → newer's wins via Object.assign above; if both
    // have it as the same score this is a no-op.
    return out;
  }

  // Union-merge two World Cup snapshots so neither side ever loses
  // members, picks, or match results just because its _syncedAt got
  // out-flanked by a stale device's push. Conflicts ("both sides
  // have this member id") resolve toward whichever side has more
  // filled-in fields; match results prefer a side that actually has
  // a result over a side that doesn't.
  function _mergeWorldCup(server, local) {
    var s = server || {};
    var l = local || {};
    var out = {};

    // Members: union by id, falling back to lowercase name. Local
    // first so the device's own member identity wins if both sides
    // have the same person under different ids.
    var byKey = {};
    function _key(m) { return (m && m.id) || (m && m.name ? '_n:' + m.name.toLowerCase().trim() : null); }
    (l.members || []).forEach(function(m) { var k = _key(m); if (k) byKey[k] = m; });
    (s.members || []).forEach(function(m) {
      var k = _key(m);
      if (!k) return;
      var existing = byKey[k];
      if (!existing) { byKey[k] = m; return; }
      byKey[k] = {
        id: existing.id || m.id,
        name: existing.name || m.name,
        avatar: existing.avatar || m.avatar || null,
      };
    });
    out.members = Object.keys(byKey).map(function(k) { return byKey[k]; });

    // Snapshot-level recency for per-field conflict resolution. Lacking
    // per-field timestamps, the newer snapshot wins on direct collisions
    // (one device's last edit beats an older one's stale value for the
    // same key), while every non-conflicting key from both sides
    // survives the union.
    var localNewer = _parseTs(l._syncedAt) >= _parseTs(s._syncedAt);

    // Picks: union by id; on shared ids, deep-merge each picks object.
    var pickIds = {};
    Object.keys(l.picks || {}).forEach(function(id) { pickIds[id] = 1; });
    Object.keys(s.picks || {}).forEach(function(id) { pickIds[id] = 1; });
    out.picks = {};
    Object.keys(pickIds).forEach(function(id) {
      out.picks[id] = _mergeWcPicks((l.picks || {})[id], (s.picks || {})[id], localNewer);
    });

    // matchOverrides: union by id; on shared ids, deep-merge each
    // override (field-by-field) so a venue/team edit on one device
    // can't wipe a `result` recorded on another.
    var ovIds = {};
    Object.keys(l.matchOverrides || {}).forEach(function(id) { ovIds[id] = 1; });
    Object.keys(s.matchOverrides || {}).forEach(function(id) { ovIds[id] = 1; });
    out.matchOverrides = {};
    Object.keys(ovIds).forEach(function(id) {
      out.matchOverrides[id] = _mergeWcOverride((l.matchOverrides || {})[id], (s.matchOverrides || {})[id], localNewer);
    });

    // Groups: take whichever side actually has a draw recorded.
    out.groups = (s.groups && Object.keys(s.groups).length) ? s.groups : (l.groups || {});

    // koTeams: confirmed knockout team assignments (official feed or a
    // manual correction), keyed "matchId.side" -> team code. Union by
    // key so an official team confirmed on one device propagates to the
    // rest; on a direct conflict the newer snapshot wins.
    out.koTeams = {};
    var koIds = {};
    Object.keys(l.koTeams || {}).forEach(function(k) { koIds[k] = 1; });
    Object.keys(s.koTeams || {}).forEach(function(k) { koIds[k] = 1; });
    Object.keys(koIds).forEach(function(k) {
      var lv = (l.koTeams || {})[k], sv = (s.koTeams || {})[k];
      if (!lv) { out.koTeams[k] = sv; return; }
      if (!sv) { out.koTeams[k] = lv; return; }
      out.koTeams[k] = localNewer ? lv : sv;
    });

    // Other top-level fields: server wins on conflict, but keep
    // local-only keys (uiSelectedMember, stickers, scorers, etc.).
    var skip = { members:1, picks:1, matchOverrides:1, groups:1, koTeams:1, _syncedAt:1 };
    Object.keys(l).forEach(function(k) { if (!skip[k]) out[k] = l[k]; });
    Object.keys(s).forEach(function(k) { if (!skip[k]) out[k] = s[k]; });

    // Stamp the merge with the max of both timestamps + now so the
    // next pull on this device doesn't redo the work, and the next
    // push wins over either side's prior state.
    out._syncedAt = Math.max(_parseTs(s._syncedAt), _parseTs(l._syncedAt), Date.now());
    return out;
  }

  // ── Routines merge ────────────────────────────────────────────
  // Routines get ticked on whichever device is nearest (the fridge
  // iPad, a phone, the hub), so a whole-object "newest _syncedAt wins"
  // pull silently dropped the other device's ticks. Merge item by item
  // instead, using the per-item mark log routines.js writes
  // (marks[day][routine][id] = {done, ts}). An explicit mark always
  // beats a side with no mark, so un-ticking still propagates; when
  // neither side has a mark (data written before marks existed) a tick
  // wins over a blank, which is the safe direction for a checklist.
  //
  // Routine ids come from Routines.ROUTINE_IDS when it's loaded, so
  // adding a fourth checklist doesn't need a matching edit here.
  function _routineIds(a, b) {
    var ids = {};
    if (typeof Routines !== 'undefined' && Array.isArray(Routines.ROUTINE_IDS)) {
      Routines.ROUTINE_IDS.forEach(function(r) { ids[r] = 1; });
    } else {
      ['morning', 'afternoon', 'evening'].forEach(function(r) { ids[r] = 1; });
    }
    // Anything either side actually stored, in case a device is running
    // a newer build than this one.
    [a, b].forEach(function(days) {
      Object.keys(days || {}).forEach(function(day) {
        Object.keys(days[day] || {}).forEach(function(r) {
          if (Array.isArray(days[day][r])) ids[r] = 1;
        });
      });
    });
    return Object.keys(ids);
  }

  function _routineMark(data, day, routine, id) {
    var m = data && data.marks && data.marks[day] && data.marks[day][routine];
    var entry = m && m[id];
    if (!entry || typeof entry.ts !== 'number') return null;
    return entry;
  }

  function _mergeRoutines(server, local) {
    var s = server || {}, l = local || {};
    var localNewer = _parseTs(l._syncedAt) > _parseTs(s._syncedAt);
    var out = Object.assign({}, s, l);

    // Parent-edited checklists: the last EDITED side wins as a unit, so
    // removing an item doesn't come back from the other device. The edit
    // stamps templatesTs; _syncedAt can't decide this, because a device's
    // own edit doesn't move it, and the server's copy won every tie and
    // undid the edit. Old copies without templatesTs fall back to it.
    var sT = s.templates, lT = l.templates;
    var sE = _parseTs(s.templatesTs), lE = _parseTs(l.templatesTs);
    var takeL = (sT && lT) ? (sE !== lE ? lE > sE : localNewer) : !!lT;
    out.templates = takeL ? lT : sT;
    out.templatesTs = takeL ? l.templatesTs : s.templatesTs;
    if (!out.templates) delete out.templates;
    if (!out.templatesTs) delete out.templatesTs;

    var sDays = s.days || {}, lDays = l.days || {};
    var routines = _routineIds(sDays, lDays);
    var dayKeys = {};
    Object.keys(sDays).forEach(function(d) { dayKeys[d] = 1; });
    Object.keys(lDays).forEach(function(d) { dayKeys[d] = 1; });

    out.days = {};
    Object.keys(dayKeys).forEach(function(day) {
      var sDay = sDays[day] || {}, lDay = lDays[day] || {};
      out.days[day] = {};
      routines.forEach(function(routine) {
        var sList = Array.isArray(sDay[routine]) ? sDay[routine] : [];
        var lList = Array.isArray(lDay[routine]) ? lDay[routine] : [];

        var ids = {};
        sList.forEach(function(id) { ids[id] = 1; });
        lList.forEach(function(id) { ids[id] = 1; });
        var sMarks = (s.marks && s.marks[day] && s.marks[day][routine]) || {};
        var lMarks = (l.marks && l.marks[day] && l.marks[day][routine]) || {};
        Object.keys(sMarks).forEach(function(id) { ids[id] = 1; });
        Object.keys(lMarks).forEach(function(id) { ids[id] = 1; });

        out.days[day][routine] = Object.keys(ids).filter(function(id) {
          var sDone = sList.indexOf(id) !== -1;
          var lDone = lList.indexOf(id) !== -1;
          if (sDone === lDone) return sDone;
          var sMark = _routineMark(s, day, routine, id);
          var lMark = _routineMark(l, day, routine, id);
          if (sMark && lMark) return (lMark.ts > sMark.ts ? lMark.done : sMark.done);
          if (lMark) return lMark.done;
          if (sMark) return sMark.done;
          return true; // legacy data on both sides: keep the tick.
        });
      });
    });

    // Mark log: keep the newer entry per item, trimmed to the same
    // 30-day window routines.js prunes to so it can't grow forever.
    out.marks = {};
    var markDays = {};
    Object.keys(s.marks || {}).forEach(function(d) { markDays[d] = 1; });
    Object.keys(l.marks || {}).forEach(function(d) { markDays[d] = 1; });
    Object.keys(markDays).forEach(function(day) {
      out.marks[day] = {};
      routines.forEach(function(routine) {
        var sM = (s.marks && s.marks[day] && s.marks[day][routine]) || {};
        var lM = (l.marks && l.marks[day] && l.marks[day][routine]) || {};
        var merged = {};
        Object.keys(sM).forEach(function(id) { merged[id] = sM[id]; });
        Object.keys(lM).forEach(function(id) {
          var cur = merged[id];
          if (!cur || (lM[id] && lM[id].ts > cur.ts)) merged[id] = lM[id];
        });
        if (Object.keys(merged).length) out.marks[day][routine] = merged;
      });
      if (!Object.keys(out.marks[day]).length) delete out.marks[day];
    });
    var keptDays = Object.keys(out.marks).sort();
    if (keptDays.length > 30) {
      keptDays.slice(0, keptDays.length - 30).forEach(function(d) { delete out.marks[d]; });
    }

    // Streak counters: the best either device saw. lastFullDay is a
    // YYYY-MM-DD string, so a plain compare picks the later day.
    out.streak = Math.max(Number(s.streak) || 0, Number(l.streak) || 0);
    out.bestStreak = Math.max(Number(s.bestStreak) || 0, Number(l.bestStreak) || 0, out.streak);
    var sFull = s.lastFullDay || '', lFull = l.lastFullDay || '';
    if (sFull || lFull) out.lastFullDay = (lFull > sFull ? lFull : sFull);

    out._syncedAt = Math.max(_parseTs(s._syncedAt), _parseTs(l._syncedAt), Date.now());
    return out;
  }

  // Everything in a routines snapshot that isn't bookkeeping, order
  // independent. Used to tell "this merge has something the server
  // lacks" apart from "only _syncedAt moved".
  function _routineSignature(data) {
    if (!data) return '';
    var days = data.days || {};
    var routines = _routineIds(days, null).sort();
    var parts = Object.keys(days).sort().map(function(day) {
      return day + ':' + routines.map(function(routine) {
        var list = Array.isArray(days[day][routine]) ? days[day][routine].slice().sort() : [];
        return list.join(',');
      }).join('|');
    });
    return parts.join(';') +
      '#' + (data.streak || 0) + '/' + (data.bestStreak || 0) + '/' + (data.lastFullDay || '') +
      '#' + JSON.stringify(data.templates || null);
  }

  // ── Little Maestro ─────────────────────────────────────────────
  // One blob per student (littlemaestro_<kid>). A plain "newer wins"
  // let a stale copy (the server's was months old) replace the
  // device's, and a device that never pushed left nothing to restore,
  // so this merges instead. Earned things only go up: stars, unlocks,
  // accuracy, practice time, game bests, lessons. My Book pieces are
  // united by id: the later-saved copy wins, and a deletion marker
  // keeps a deleted piece from coming back. The practice list goes
  // with the side that edited it last. Everything else (profile,
  // settings, notes) follows `primary`: the device in use, unless it
  // has never synced, in which case its blob is a placeholder.
  var _ISO = /^\d{4}-\d\d-\d\d/;
  function _lmUp(a, b, primaryIsB) {
    if (a === undefined) return b;
    if (b === undefined) return a;
    if (typeof a === 'number' && typeof b === 'number') return Math.max(a, b);
    if (typeof a === 'boolean' && typeof b === 'boolean') return a || b;
    if (typeof a === 'string' && typeof b === 'string' && _ISO.test(a) && _ISO.test(b)) return a > b ? a : b;
    if (Array.isArray(a) && Array.isArray(b)) {
      // Lists of records have no safe union; lists of ids do
      if (a.concat(b).some(function(x) { return x && typeof x === 'object'; })) return primaryIsB ? b : a;
      var out = a.slice();
      b.forEach(function(x) { if (out.indexOf(x) === -1) out.push(x); });
      return out;
    }
    if (a && b && typeof a === 'object' && typeof b === 'object') {
      var o = {};
      Object.keys(a).concat(Object.keys(b)).forEach(function(k) { if (!(k in o)) o[k] = _lmUp(a[k], b[k], primaryIsB); });
      return o;
    }
    return primaryIsB ? b : a;
  }
  // Stats mixes running totals with things that can go down (the
  // current streak, a spendable note balance): those follow the side
  // that practised last.
  var LM_STATS_UP = { practiceSecs: 1, games: 1, stars: 1, completedSongs: 1, totalPracticeMinutes: 1,
    totalSessionsCompleted: 1, longestStreak: 1, totalMusicNotes: 1, musicNotesSpent: 1, lastPracticeDate: 1 };
  function _mergeLM(server, local) {
    var s = server || {}, l = local || {};
    var localPrimary = !!l._syncedAt || !server;
    var p = localPrimary ? l : s, q = localPrimary ? s : l;
    var out = Object.assign({}, q, p);
    out.progress = _lmUp(s.progress, l.progress, localPrimary);
    if (out.progress === undefined) delete out.progress;
    out.precurriculum = _lmUp(s.precurriculum, l.precurriculum, localPrimary);
    if (out.precurriculum === undefined) delete out.precurriculum;

    var sS = s.stats || {}, lS = l.stats || {};
    var later = _parseTs(lS.lastPracticeDate) >= _parseTs(sS.lastPracticeDate) ? lS : sS;
    if (s.stats || l.stats) {
      out.stats = Object.assign({}, localPrimary ? sS : lS, localPrimary ? lS : sS);
      ['currentStreak', 'streak', 'notes'].forEach(function(k) { if (k in later) out.stats[k] = later[k]; });
      Object.keys(LM_STATS_UP).forEach(function(k) {
        var v = _lmUp(sS[k], lS[k], localPrimary);
        if (v !== undefined) out.stats[k] = v;
      });
    }

    // Deletion markers: {id: when}. A piece saved after its marker
    // (the id was reused) stays.
    var dead = Object.assign({}, s.deletedSongs || {});
    Object.keys(l.deletedSongs || {}).forEach(function(id) { dead[id] = Math.max(dead[id] || 0, l.deletedSongs[id]); });
    var songs = {};
    [].concat(q.customSongs || [], p.customSongs || []).forEach(function(song) {
      if (!song || song.id == null) return;
      var cur = songs[song.id];
      if (!cur || (song.savedAt || 0) >= (cur.savedAt || 0)) songs[song.id] = song;
    });
    var kept = Object.keys(songs).map(function(id) { return songs[id]; })
      .filter(function(song) { return !dead[song.id] || (song.savedAt || 0) > dead[song.id]; })
      .sort(function(a, b) { return a.id - b.id; });
    if (kept.length || s.customSongs || l.customSongs) out.customSongs = kept;
    if (Object.keys(dead).length) out.deletedSongs = dead;

    var sA = s.assignments, lA = l.assignments;
    if (sA && lA) out.assignments = ((lA.updatedAt || 0) === (sA.updatedAt || 0) ? (localPrimary ? lA : sA)
      : ((lA.updatedAt || 0) > (sA.updatedAt || 0) ? lA : sA));
    out._syncedAt = s._syncedAt || l._syncedAt;
    if (!out._syncedAt) delete out._syncedAt;
    return out;
  }
  // ── Banco Familia merge ───────────────────────────────────────
  // The family bank is an append-only event log (bank-engine.js):
  // deposits, the parent's "spent" entries, mix changes, votes. Every
  // event has a unique id and is never edited (mistakes are cancelled
  // with a "void" event), so the merge is simply the union by id. A
  // deposit made on a phone and a vote cast on the iPad both survive,
  // whichever device syncs first.
  function _mergeBank(server, local) {
    var s = server || {}, l = local || {};
    var seen = {}, events = [];
    [].concat(Array.isArray(s.events) ? s.events : [], Array.isArray(l.events) ? l.events : []).forEach(function(e) {
      if (!e || !e.id || seen[e.id]) return;
      seen[e.id] = true;
      events.push(e);
    });
    events.sort(function(a, b) { return ((a.ts || 0) - (b.ts || 0)) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0); });
    var out = { v: 1, events: events };
    var st = s._syncedAt || l._syncedAt;
    if (st) out._syncedAt = st;
    return out;
  }

  // ── Sibling challenges merge ──────────────────────────────────
  // Challenges are an append-only event log like the bank's (see
  // challenge-engine.js): create, try, solve and remove events, each
  // with a unique id and never edited. A solve event's id is made from
  // the challenge id, so two devices that both saw it solved agree on
  // one. The merge is the union by id, with one extra rule: when a
  // parent removed a challenge, the words of its create event are
  // dropped, so a copy from a device that had not synced yet cannot
  // bring them back.
  function _mergeChallenges(server, local) {
    var s = server || {}, l = local || {};
    var seen = {}, events = [], removed = {};
    [].concat(Array.isArray(s.events) ? s.events : [], Array.isArray(l.events) ? l.events : []).forEach(function(e) {
      if (!e || !e.id || seen[e.id]) return;
      seen[e.id] = true;
      events.push(e);
      if (e.type === 'remove' && e.ch) removed[e.ch] = true;
    });
    events = events.map(function(e) {
      if (e.type !== 'create' || !removed[e.id]) return e;
      return { id: e.id, type: 'create', ts: e.ts, from: e.from, to: e.to, kind: e.kind, gone: true };
    });
    events.sort(function(a, b) { return ((a.ts || 0) - (b.ts || 0)) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0); });
    var out = { v: 1, events: events };
    var st = s._syncedAt || l._syncedAt;
    if (st) out._syncedAt = st;
    return out;
  }

  // ── Trivia Familiar merge ─────────────────────────────────────
  // One game night saves a record for every kid who played, not only
  // the one signed in, so a device's copy of a sibling's record can be
  // old. Each finished game is kept by its id in g: { id: [right, asked,
  // won, score, time] }, and the totals are always counted from g (plus
  // `old`, what the newest-500 cap has folded away), so the merge is the
  // union of games and can never take one away.
  // A Progress Manager reset writes r: <time>. The newest r wins: from a
  // copy that has not seen it, only games played after it survive, and its
  // question history and old totals are dropped, so a reset sticks.
  var TRIVIA_HIST_MAX = 700, TRIVIA_GAMES_MAX = 500;
  function _triviaTally(d) {
    var o = d.old || {}, t = { games: o.games | 0, wins: o.wins | 0, right: o.right | 0, asked: o.asked | 0 }, best = o.best | 0;
    Object.keys(d.g).forEach(function(id) {
      var r = Array.isArray(d.g[id]) ? d.g[id] : [];
      t.games++; t.right += r[0] | 0; t.asked += r[1] | 0; t.wins += r[2] ? 1 : 0; best = Math.max(best, r[3] | 0);
    });
    d.games = t.games; d.wins = t.wins; d.right = t.right; d.asked = t.asked; d.best = best;
    return d;
  }
  function _triviaCap(d) {
    var ids = Object.keys(d.g);
    if (ids.length <= TRIVIA_GAMES_MAX) return d;
    ids.sort(function(a, b) { return ((d.g[a] || [])[4] || 0) - ((d.g[b] || [])[4] || 0) || (a < b ? -1 : 1); });
    var o = d.old = Object.assign({ games: 0, wins: 0, right: 0, asked: 0, best: 0 }, d.old || {});
    ids.slice(0, ids.length - TRIVIA_GAMES_MAX).forEach(function(id) {
      var r = Array.isArray(d.g[id]) ? d.g[id] : [];
      o.games++; o.right += r[0] | 0; o.asked += r[1] | 0; o.wins += r[2] ? 1 : 0; o.best = Math.max(o.best, r[3] | 0);
      delete d.g[id];
    });
    return d;
  }
  function _mergeTrivia(server, local) {
    var s = server || {}, l = local || {};
    var R = Math.max(s.r || 0, l.r || 0);
    function side(x) {
      var stale = (x.r || 0) < R, g = {}, src = x.g && typeof x.g === 'object' ? x.g : {};
      Object.keys(src).forEach(function(id) {
        var t = Array.isArray(src[id]) ? src[id][4] || 0 : 0;
        if (!stale || t > R) g[id] = src[id];
      });
      return { g: g, hist: stale ? {} : (x.hist || {}), old: stale ? {} : (x.old || {}) };
    }
    var A = side(s), B = side(l);
    var out = Object.assign({}, s, l);
    out.g = Object.assign({}, A.g, B.g);
    var old = {};
    ['games', 'wins', 'right', 'asked', 'best'].forEach(function(k) { var v = Math.max(A.old[k] | 0, B.old[k] | 0); if (v) old[k] = v; });
    if (Object.keys(old).length) out.old = old; else delete out.old;
    var h = {};
    Object.keys(A.hist).concat(Object.keys(B.hist)).forEach(function(id) { h[id] = Math.max(A.hist[id] | 0, B.hist[id] | 0); });
    var ids = Object.keys(h);
    if (ids.length > TRIVIA_HIST_MAX) {
      ids.sort(function(a, b) { return h[b] - h[a]; });
      ids.slice(TRIVIA_HIST_MAX).forEach(function(id) { delete h[id]; });
    }
    out.hist = h;
    _triviaTally(_triviaCap(out));
    if (R) out.r = R; else delete out.r;
    out.last = String(s.last || '') > String(l.last || '') ? s.last : l.last;
    if (!out.last) delete out.last;
    out.v = 1;
    var st = s._syncedAt || l._syncedAt;
    if (st) out._syncedAt = st; else delete out._syncedAt;
    return out;
  }

  // The household event logs, by sync name: each is merged read-before-write.
  // Trivia Familiar is merged the same way (see above).
  var EVENT_LOGS = { bank: _mergeBank, challenges: _mergeChallenges, trivia: _mergeTrivia };

  // Content only, key order and bookkeeping aside
  function _canon(v) {
    if (Array.isArray(v)) return '[' + v.map(_canon).join(',') + ']';
    if (v && typeof v === 'object') {
      return '{' + Object.keys(v).filter(function(k) { return k !== '_syncedAt'; }).sort()
        .map(function(k) { return JSON.stringify(k) + ':' + _canon(v[k]); }).join(',') + '}';
    }
    return JSON.stringify(v === undefined ? null : v);
  }

  state.push = function(key) {
    if (!state.isConfigured() || !state.online) return Promise.resolve();
    var info = _getAppInfo(key);
    if (!info) return Promise.resolve();
    if (info.kidKey === 'guest') return Promise.resolve();

    var raw = localStorage.getItem(key);
    if (!raw) return Promise.resolve();
    var data;
    try { data = JSON.parse(raw); } catch(e) { return Promise.resolve(); }

    _updatePill('syncing');

    var mergeStep = Promise.resolve(data);
    if (info.appName === 'activity') {
      mergeStep = _fetchWithTimeout(SYNC_SERVER + '/api/kids/' + info.kidKey + '/' + info.appName)
        .then(function(res) {
          if (res.ok) {
            return res.json().then(function(serverData) {
              var serverItems = serverData._isList ? (serverData._items || []) : [];
              var localItems = Array.isArray(data) ? data : (data._items || []);
              var merged = _mergeLists(localItems, serverItems);
              localStorage.setItem(key, JSON.stringify(merged));
              return merged;
            });
          }
          return data;
        })
        .catch(function() { return data; });
    } else if (info.appName === 'routines') {
      // Same read-merge-write as World Cup: pull the server's copy and
      // merge before PUTting, so a device that's been open all day
      // can't overwrite ticks another device made in the meantime.
      mergeStep = _fetchWithTimeout(SYNC_SERVER + '/api/kids/' + info.kidKey + '/' + info.appName)
        .then(function(res) {
          if (!res.ok) return data;
          return res.json().then(function(serverData) {
            if (!serverData) return data;
            var mergedR = _mergeRoutines(serverData, data);
            try { localStorage.setItem(key, JSON.stringify(mergedR)); } catch (e) {}
            return mergedR;
          });
        })
        .catch(function() { return data; });
    } else if (info.appName === 'littlemaestro') {
      mergeStep = _fetchWithTimeout(SYNC_SERVER + '/api/kids/' + info.kidKey + '/' + info.appName)
        .then(function(res) {
          if (!res.ok) throw new Error('read before write: http ' + res.status);
          return res.json().then(function(serverData) {
            if (!serverData) return data;
            var mergedLM = _mergeLM(serverData, data);
            if (_canon(mergedLM) !== _canon(data)) {
              try { localStorage.setItem(key, JSON.stringify(mergedLM)); } catch (e) {}
            }
            return mergedLM;
          });
        });
      // No .catch: without the server's copy to merge into, don't write
      // over it (a new device's empty blob would wipe the real one).
    } else if (EVENT_LOGS[info.appName]) {
      var mergeLog = EVENT_LOGS[info.appName];
      mergeStep = _fetchWithTimeout(SYNC_SERVER + '/api/kids/' + info.kidKey + '/' + info.appName)
        .then(function(res) {
          if (!res.ok) throw new Error('read before write: http ' + res.status);
          return res.json().then(function(serverData) {
            if (!serverData) return data;
            var mergedB = mergeLog(serverData, data);
            if (_canon(mergedB) !== _canon(data)) {
              try { localStorage.setItem(key, JSON.stringify(mergedB)); } catch (e) {}
            }
            return mergedB;
          });
        });
      // No .catch, as for Little Maestro: never write an event log
      // without the server's copy to merge into.
    } else if (info.appName === 'worldcup') {
      // Before pushing the World Cup snapshot, fetch the server's
      // current copy and union-merge it with ours, then push the
      // result. Prevents a stale device's save from wiping members or
      // results that another device has added since the last pull.
      mergeStep = _fetchWithTimeout(SYNC_SERVER + '/api/kids/' + info.kidKey + '/' + info.appName)
        .then(function(res) {
          if (!res.ok) return data;
          return res.json().then(function(serverData) {
            if (!serverData) return data;
            var merged = _mergeWorldCup(serverData, data);
            try { localStorage.setItem(key, JSON.stringify(merged)); } catch (e) {}
            return merged;
          });
        })
        .catch(function() { return data; });
    }

    return mergeStep.then(function(finalData) {
      if (info.appName === 'art' && finalData.gallery) {
        finalData.gallery = finalData.gallery.map(function(item) {
          var newItem = Object.assign({}, item);
          delete newItem.dataUrl;
          return newItem;
        });
      }

      var ts = Date.now();
      var payload = Array.isArray(finalData)
        ? { _isList: true, _items: finalData, _syncedAt: ts }
        : Object.assign({}, finalData, { _syncedAt: ts });

      return _fetchWithTimeout(SYNC_SERVER + '/api/kids/' + info.kidKey + '/' + info.appName, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      }).then(function(res) {
        if (res && res.ok === false) throw new Error('http ' + res.status);
        return res && res.json ? res.json().catch(function() { return {}; }) : {};
      }).then(function(reply) {
        try {
          var rawReload = localStorage.getItem(key);
          if (rawReload) {
            var current = JSON.parse(rawReload);
            if (!Array.isArray(current)) {
              // The server stamps its own time; keep that one, or the
              // next pull sees the server as newer than what we just
              // sent and replaces local changes made since.
              current._syncedAt = (reply && reply.syncedAt) || ts;
              localStorage.setItem(key, JSON.stringify(current));
            }
          }
        } catch(ignore) {}
        _updatePill('idle');
        return true;
      });
    }).catch(function(e) {
      if (typeof Debug !== 'undefined') Debug.error('[Sync] Push failed: ' + key, e && e.message ? e.message : '(no message)');
      _updatePill('error');
      return false;
    });
  };

  state.pull = function(key) {
    if (!state.isConfigured() || !state.online) return Promise.resolve(false);
    var info = _getAppInfo(key);
    if (!info) return Promise.resolve(false);

    _updatePill('syncing');
    return _fetchWithTimeout(SYNC_SERVER + '/api/kids/' + info.kidKey + '/' + info.appName)
      .then(function(res) {
        if (!res.ok) {
          if (res.status === 404 && localStorage.getItem(key)) state.push(key);
          _updatePill('idle');
          return false;
        }
        return res.json();
      })
      .then(function(serverData) {
        _updatePill('idle');
        if (!serverData) return false;

        var localData = {};
        try {
          var rawLocal = localStorage.getItem(key);
          localData = rawLocal ? JSON.parse(rawLocal) : {};
        } catch(e) {}
        
        var sTime = _parseTs(serverData._syncedAt);
        var lTime = _parseTs(localData._syncedAt);
        var localMissing = !localStorage.getItem(key);

        // World Cup pulls always union-merge — never overwrite — so a
        // device whose _syncedAt got out-flanked by a stale push still
        // picks up the missing members / results, and one that has
        // unique local additions keeps them.
        if (info.appName === 'routines') {
          var mergedRt = _mergeRoutines(serverData, localData);
          try { localStorage.setItem(key, JSON.stringify(mergedRt)); }
          catch (e) {
            if (typeof Debug !== 'undefined') Debug.error('[Sync] Quota Exceeded', key + ' size: ' + JSON.stringify(mergedRt).length);
            throw e;
          }
          return true;
        }

        if (EVENT_LOGS[info.appName]) {
          var mergedBk = EVENT_LOGS[info.appName](serverData, localMissing ? null : localData);
          var changedBk = localMissing || _canon(mergedBk) !== _canon(localData);
          if (changedBk) {
            try { localStorage.setItem(key, JSON.stringify(mergedBk)); }
            catch (e) { if (typeof Debug !== 'undefined') Debug.error('[Sync] Quota Exceeded', key); throw e; }
          }
          if (_canon(mergedBk) !== _canon(serverData)) state.push(key);
          return changedBk;
        }

        if (info.appName === 'littlemaestro') {
          var mergedLM = _mergeLM(serverData, localMissing ? null : localData);
          var changedLM = localMissing || _canon(mergedLM) !== _canon(localData);
          if (changedLM) {
            try { localStorage.setItem(key, JSON.stringify(mergedLM)); }
            catch (e) { if (typeof Debug !== 'undefined') Debug.error('[Sync] Quota Exceeded', key); throw e; }
          }
          if (_canon(mergedLM) !== _canon(serverData)) state.push(key);
          return changedLM;
        }

        if (info.appName === 'worldcup') {
          var mergedWc = _mergeWorldCup(serverData, localData);
          try { localStorage.setItem(key, JSON.stringify(mergedWc)); }
          catch (e) {
            if (typeof Debug !== 'undefined') Debug.error('[Sync] Quota Exceeded', key + ' size: ' + JSON.stringify(mergedWc).length);
            throw e;
          }
          return true;
        }

        if (sTime > lTime || localMissing || info.appName === 'activity') {
          var toStore = serverData;
          if (serverData._isList && Array.isArray(serverData._items)) {
            toStore = serverData._items;
            if (info.appName === 'activity') {
              var localItems = Array.isArray(localData) ? localData : (localData._items || []);
              toStore = _mergeLists(toStore, localItems);
            }
          }

          try {
            if (info.appName === 'art' && !Array.isArray(toStore)) {
              var merged = Object.assign({}, toStore, { gallery: localData.gallery || [] });
              localStorage.setItem(key, JSON.stringify(merged));
            } else {
              localStorage.setItem(key, JSON.stringify(toStore));
            }
          } catch (storageError) {
            if (typeof Debug !== 'undefined') {
              Debug.error('[Sync] Quota Exceeded', key + ' size: ' + JSON.stringify(toStore).length);
            }
            throw storageError;
          }
          return true;
        }
        return false;
      }).catch(function(e) {
        if (typeof Debug !== 'undefined') Debug.error('[Sync] Pull failed', e.message);
        _updatePill('error');
        return false;
      });
  };

  state.pullAll = function(kidKey) {
    if (!state.isConfigured() || !state.online) return Promise.resolve();
    if (kidKey === 'guest') return Promise.resolve();
    _updatePill('syncing');
    if (typeof Debug !== 'undefined') Debug.log('[Sync] Pulling all for ' + kidKey);
    return _fetchWithTimeout(SYNC_SERVER + '/api/kids/' + kidKey)
      .then(function(res) {
        if (!res.ok) throw new Error('Server error (' + res.status + ')');
        return res.json();
      })
      .then(function(allData) {
        var changed = false;
        var promises = [];
        for (var prefix in KEY_MAP) {
          var appName = KEY_MAP[prefix];
          var key = prefix + kidKey;
          if (allData[appName]) {
            var serverData = allData[appName];
            var localData = {};
            try {
              var rawLocal = localStorage.getItem(key);
              localData = rawLocal ? JSON.parse(rawLocal) : {};
            } catch(e) {}
            
            var sTime = _parseTs(serverData._syncedAt);
            var lTime = _parseTs(localData._syncedAt);
            var localMissing = !localStorage.getItem(key);

            if (appName === 'routines') {
              // Item-by-item merge, never a timestamp-gated overwrite.
              // The Family Wall shows every kid, so this runs for kids
              // who aren't the active user on this device.
              try {
                var rtMerged = _mergeRoutines(serverData, localData);
                // Compare CONTENT, not the serialized object: the merge
                // restamps _syncedAt every time, so a raw string compare
                // called every poll a change and had the wall rebuild
                // itself once per kid with nothing new to show.
                var rtSigLocal = _routineSignature(localData);
                var rtSigMerged = _routineSignature(rtMerged);
                if (rtSigMerged !== rtSigLocal || localMissing) {
                  localStorage.setItem(key, JSON.stringify(rtMerged));
                  changed = true;
                }
                // If this device knew something the server didn't, send
                // the merge back so every device converges on one copy.
                if (rtSigMerged !== _routineSignature(serverData)) {
                  promises.push(state.push(key));
                }
              } catch (e) {
                if (typeof Debug !== 'undefined') Debug.warn('[Sync] routines merge failed for ' + key);
              }
              continue;
            }

            if (appName === 'trivia') {
              var tvMerged = _mergeTrivia(serverData, localMissing ? null : localData);
              if (localMissing || _canon(tvMerged) !== _canon(localData)) {
                try { localStorage.setItem(key, JSON.stringify(tvMerged)); changed = true; }
                catch (e) { if (typeof Debug !== 'undefined') Debug.warn('[Sync] Quota Exceeded for ' + key + ' skipping pull.'); }
              }
              if (_canon(tvMerged) !== _canon(serverData)) promises.push(state.push(key));
              continue;
            }

            if (appName === 'littlemaestro') {
              var lmMerged = _mergeLM(serverData, localMissing ? null : localData);
              if (localMissing || _canon(lmMerged) !== _canon(localData)) {
                try { localStorage.setItem(key, JSON.stringify(lmMerged)); changed = true; }
                catch (e) { if (typeof Debug !== 'undefined') Debug.warn('[Sync] Quota Exceeded for ' + key + ' skipping pull.'); }
              }
              if (_canon(lmMerged) !== _canon(serverData)) promises.push(state.push(key));
              continue;
            }

            if (sTime > lTime || localMissing || appName === 'activity') {
              var toStore = serverData;
              if (serverData._isList && Array.isArray(serverData._items)) {
                toStore = serverData._items;
                if (appName === 'activity') {
                  var localItems = Array.isArray(localData) ? localData : (localData._items || []);
                  toStore = _mergeLists(toStore, localItems);
                }
              }
              
              try {
                var nextRaw;
                if (appName === 'art' && !Array.isArray(toStore)) {
                  var merged = Object.assign({}, toStore, { gallery: localData.gallery || [] });
                  nextRaw = JSON.stringify(merged);
                } else {
                  nextRaw = JSON.stringify(toStore);
                }
                // Only write and announce when the content actually
                // moved. The activity branch re-stores on every pull by
                // design (it always merges), which meant every pull
                // reported a change for every kid — and the Family Wall
                // rebuilt itself once per kid, every poll, showing
                // exactly the same thing each time.
                if (nextRaw !== localStorage.getItem(key)) {
                  localStorage.setItem(key, nextRaw);
                  changed = true;
                }
              } catch (storageError) {
                if (typeof Debug !== 'undefined') {
                  Debug.warn('[Sync] Quota Exceeded for ' + key + ' skipping pull.');
                }
              }
            }
          } else if (localStorage.getItem(key)) {
            promises.push(state.push(key));
          }
        }
        
        var rKey = 'littlemaestro_' + kidKey + '_recital';
        if (allData['lm_recital']) {
          var sData = allData['lm_recital'];
          var lData = {};
          try {
            var rawRecital = localStorage.getItem(rKey);
            lData = rawRecital ? JSON.parse(rawRecital) : {};
          } catch(e) {}
          var sTimeR = _parseTs(sData._syncedAt);
          var lTimeR = _parseTs(lData._syncedAt);
          if (sTimeR > lTimeR || !localStorage.getItem(rKey)) {
            try {
              localStorage.setItem(rKey, JSON.stringify(sData));
              changed = true;
            } catch (storageError) {
              if (typeof Debug !== 'undefined') {
                Debug.error('[Sync] Quota Exceeded in recital pull', rKey + ' size: ' + JSON.stringify(sData).length);
              }
            }
          }
        } else if (localStorage.getItem(rKey)) {
          promises.push(state.push(rKey));
        }

        return Promise.all(promises).then(function() {
          if (changed) window.dispatchEvent(new CustomEvent('zs:synced'));
          _updatePill('idle');
          return true;
        });
      })
      .catch(function(e) {
        if (typeof Debug !== 'undefined') Debug.error('[Sync] PullAll failed', e.message);
        _updatePill('error');
        throw e;
      });
  };

  state.pushAll = function(kidKey) {
    if (!state.isConfigured() || !state.online) return Promise.resolve();
    var promises = [];
    for (var prefix in KEY_MAP) {
      var key = prefix + kidKey;
      if (localStorage.getItem(key)) promises.push(state.push(key));
    }
    var rKey = 'littlemaestro_' + kidKey + '_recital';
    if (localStorage.getItem(rKey)) promises.push(state.push(rKey));
    return Promise.all(promises);
  };

  state.syncProfiles = function() {
    if (!state.isConfigured() || !state.online || FAMILY) return Promise.resolve();
    return _fetchWithTimeout(SYNC_SERVER + '/api/profiles')
      .then(function(res) {
        if (!res.ok) throw new Error('Fetch failed (' + res.status + ')');
        return res.json();
      })
      .then(function(serverProfiles) {
        var localProfiles = (typeof getProfiles === 'function') ? getProfiles() : [];
        var profileMap = {};
        // Read tombstones (zs_deleted_profiles) so a profile that was
        // deleted on any device stays gone on this one. Tombstones are
        // synced as part of HOUSEHOLD_KEYS so they reach every device.
        // Trim+lowercase both sides of the tombstone match so a name with
        // stray whitespace (e.g. legacy "Diego " on one device) can't
        // bypass the skip and resurrect a deleted profile.
        var tombstones = {};
        try {
          var rawTomb = localStorage.getItem('zs_deleted_profiles');
          var tombArr = rawTomb ? JSON.parse(rawTomb) : [];
          if (Array.isArray(tombArr)) {
            tombArr.forEach(function(t) {
              if (t && t.name) tombstones[(t.name || '').trim().toLowerCase()] = Number(t.ts) || 0;
            });
          }
        } catch (e) {}

        var merged = [].concat(serverProfiles || [], localProfiles);
        var finalProfiles = [];
        var nameToIdx = {};

        for (var i = 0; i < merged.length; i++) {
          var p = merged[i];
          if (!p || !p.name) continue;
          var key = (p.name || '').trim().toLowerCase();
          // Skip tombstoned names unless the profile was created after
          // the deletion (createdAt > tombstone ts) — that lets you
          // legitimately recreate a profile with the same name later.
          if (tombstones[key] && (!p.createdAt || p.createdAt < tombstones[key])) continue;

          if (nameToIdx.hasOwnProperty(key)) {
            var existing = finalProfiles[nameToIdx[key]];
            // A copy with a birthday wins (its age follows the date);
            // otherwise the older age, as before.
            var pB = !!p.birthday, eB = !!existing.birthday;
            if ((pB && !eB) || (pB === eB && p.age > existing.age)) {
              finalProfiles[nameToIdx[key]] = p;
            }
          } else {
            nameToIdx[key] = finalProfiles.length;
            finalProfiles.push(p);
          }
        }

        if (typeof saveProfiles === 'function') saveProfiles(finalProfiles);

        return _fetchWithTimeout(SYNC_SERVER + '/api/profiles', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(finalProfiles)
        });
      })
      .catch(function(e) {
        if (typeof Debug !== 'undefined') Debug.error('[Sync] Profile sync failed', e.message);
        throw e;
      });
  };

  state.overwriteProfiles = function(profiles) {
    if (!state.isConfigured() || !state.online || FAMILY) return Promise.resolve();
    return _fetchWithTimeout(SYNC_SERVER + '/api/profiles', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(profiles)
    }).catch(function(e) {
      if (typeof Debug !== 'undefined') Debug.error('[Sync] Profile overwrite failed', e.message);
      throw e;
    });
  };

  // Pull every household-shared key (shopping list, menu, calendar
  // URLs, sports matches) from the synthetic _household kid bucket
  // so a new device picks up the family-wide state on first sync.
  state.pullHousehold = function() {
    if (!state.isConfigured() || !state.online || FAMILY) return Promise.resolve();
    var promises = [];
    for (var key in HOUSEHOLD_KEYS) {
      promises.push(state.pull(key));
    }
    return Promise.all(promises);
  };

  // Push every household-shared key from this device. Used by the
  // "Push All to Cloud" button and on profile sync.
  state.pushHousehold = function() {
    if (!state.isConfigured() || !state.online || FAMILY) return Promise.resolve();
    var promises = [];
    for (var key in HOUSEHOLD_KEYS) {
      if (localStorage.getItem(key)) promises.push(state.push(key));
    }
    return Promise.all(promises);
  };

  state.pushAllKids = function() {
    if (!state.isConfigured() || !state.online || FAMILY) return Promise.resolve();
    var profiles = (typeof getProfiles === 'function') ? getProfiles() : [];
    var promises = [];
    for (var i = 0; i < profiles.length; i++) {
      promises.push(state.pushAll(profiles[i].name.toLowerCase().replace(/\s+/g, '_')));
    }
    // Also push the household-shared bucket (shopping, menu, calendar
    // URLs, sports matches, home location, profile tombstones). This
    // is the recovery path for state that was added when CloudSync was
    // still offline (e.g. before the initial Tailscale ping resolved).
    promises.push(state.pushHousehold());
    return Promise.all(promises).then(function() { return state.syncProfiles(); });
  };

  state.pullAllKids = function() {
    if (!state.isConfigured() || !state.online || FAMILY) return Promise.resolve();
    return state.syncProfiles()
      .then(function() {
        var profiles = (typeof getProfiles === 'function') ? getProfiles() : [];
        var promises = [];
        for (var i = 0; i < profiles.length; i++) {
          promises.push(state.pullAll(profiles[i].name.toLowerCase().replace(/\s+/g, '_')));
        }
        // And mirror the household bucket back so a fresh device picks
        // up the same shopping list / menu / calendar URLs.
        promises.push(state.pullHousehold());
        return Promise.all(promises);
      })
      .then(function() {
        window.dispatchEvent(new CustomEvent('zs:synced'));
      });
  };

  function _updatePill(status) {
    var pill = document.getElementById('zs-sync-pill');
    if (!pill) {
      pill = document.createElement('div');
      pill.id = 'zs-sync-pill';
      pill.style.cssText = 'position:fixed;bottom:16px;right:16px;z-index:9000;background:var(--bg-surface,#1E1B2E);border:1.5px solid rgba(255,255,255,0.08);border-radius:99px;padding:6px 12px;font-size:14px;cursor:pointer;display:flex;align-items:center;gap:6px;box-shadow:0 2px 12px rgba(0,0,0,0.3);color:#fff;';
      pill.onclick = function() {
        if (!state.isConfigured()) {
          // dialog.js isn't on every page that loads sync.js.
          if (typeof ZsDialog !== 'undefined') ZsDialog.toast('Cloud Sync not configured.');
          else console.warn('[Sync] Cloud Sync not configured.');
          return;
        }
        if (typeof Debug !== 'undefined') Debug.show();
      };
      document.body.appendChild(pill);
      
      var style = document.createElement('style');
      style.textContent = '@keyframes syncPulse { 0% { opacity: 1; } 50% { opacity: 0.6; } 100% { opacity: 1; } }';
      document.head.appendChild(style);
    }

    var colors = { idle: '#10B981', syncing: '#3B82F6', error: '#EF4444', offline: '#EF4444', unconfigured: '#F59E0B' };
    var emojis = { idle: '☁️', syncing: '🔄', error: '☁️', offline: '☁️', unconfigured: '⚙️' };
    
    pill.innerHTML = '<span class="sync-emoji">' + emojis[status] + '</span><div style="width:6px;height:6px;border-radius:50%;background:' + colors[status] + '"></div>';
    pill.style.animation = (status === 'syncing') ? 'syncPulse 1s infinite' : '';
  }

  // Run the initial sync flow once a successful ping comes back. Split
  // out of the DOMContentLoaded handler so we can retry/reconnect later
  // without re-doing the household pull every visibilitychange.
  var _initialSynced = false;
  function _runInitialSync() {
    if (_initialSynced) return;
    _initialSynced = true;
    var path = window.location.pathname;
    var isHub = path.indexOf('index.html') !== -1 || path === '/' || (path.length > 0 && path[path.length - 1] === '/');
    // The Family Wall renders every kid's routines side by side, not
    // just the signed-in profile's, so pulling only the active user
    // left every other row showing whatever this device last saw.
    var isWall = path.indexOf('family.html') !== -1;
    if (FAMILY) {
      // Árbol pulls the shared tree when it hears this
      try { window.dispatchEvent(new CustomEvent('zs:household-synced')); } catch (e) {}
      var me = typeof getActiveUser === 'function' ? getActiveUser() : null;
      if (me) state.pullAll(_userKey(me)).catch(function() { _updatePill('offline'); });
      return;
    }
    state.pullHousehold().then(function() {
      try { window.dispatchEvent(new CustomEvent('zs:household-synced')); } catch (e) {}
      state.pushHousehold();
      if (isWall) {
        state.pullAllKids().catch(function() { _updatePill('offline'); });
      } else if (isHub) {
        state.syncProfiles()
          .then(function() {
            var loginScr = document.getElementById('login-screen');
            if (typeof renderLogin === 'function' && loginScr && loginScr.style.display !== 'none') {
              renderLogin();
            }
          })
          .catch(function() { _updatePill('offline'); });
      } else {
        var user = typeof getActiveUser === 'function' ? getActiveUser() : null;
        if (user) {
          var kidKey = user.name.toLowerCase().replace(/\s+/g, '_');
          state.pullAll(kidKey).catch(function() { _updatePill('offline'); });
        }
      }
    }).catch(function() { _updatePill('offline'); _initialSynced = false; });
  }

  // Ping the VPS, flip the pill, and kick the initial sync on first
  // success. On failure, schedule the next attempt with backoff (up to
  // ~1 min) so a cold Tailscale handshake or transient drop heals on
  // its own — previously a single 5s timeout left the pill stuck red.
  var _pingAttempt = 0;
  var _pingTimer = null;
  var _pinging = false;
  function _scheduleReping(delayMs) {
    if (_pingTimer) clearTimeout(_pingTimer);
    _pingTimer = setTimeout(_pingNow, delayMs);
  }
  function _pingNow() {
    if (_pinging) return;
    if (!state.isConfigured()) { _updatePill('unconfigured'); return; }
    _pinging = true;
    _fetchWithTimeout(SYNC_SERVER + '/api/ping', { timeout: 5000 })
      .then(function(res) {
        _pinging = false;
        if (res && res.ok) {
          _pingAttempt = 0;
          state.online = true;
          _updatePill('idle');
          _runInitialSync();
        } else {
          throw new Error('ping http ' + (res && res.status));
        }
      })
      .catch(function() {
        _pinging = false;
        state.online = false;
        _updatePill('offline');
        _pingAttempt++;
        // 2s, 5s, 10s, 20s, 30s, then cap at 60s.
        var schedule = [2000, 5000, 10000, 20000, 30000];
        var delay = schedule[_pingAttempt - 1] || 60000;
        _scheduleReping(delay);
      });
  }

  document.addEventListener('DOMContentLoaded', function() {
    _pingNow();
    // Reconnect attempts triggered by the tab returning to the
    // foreground or the OS reporting the network back. Both are
    // common scenarios where the initial 5s ping lost a race with a
    // cold Tailscale handshake.
    document.addEventListener('visibilitychange', function() {
      if (document.visibilityState === 'visible' && !state.online) {
        _pingAttempt = 0;
        _pingNow();
      }
    });
    window.addEventListener('online', function() {
      if (!state.online) { _pingAttempt = 0; _pingNow(); }
    });
  });

  state._mergeLM = _mergeLM;
  state._mergeRoutines = _mergeRoutines;
  state._mergeBank = _mergeBank;
  state._mergeChallenges = _mergeChallenges;
  state._mergeTrivia = _mergeTrivia;
  return state;
})();
