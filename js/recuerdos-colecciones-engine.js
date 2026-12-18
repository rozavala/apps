/* ================================================================
   RECUERDOS — "Colecciones" and "Ver seguido": the rules
   (js/recuerdos-colecciones-engine.js; the page is js/recuerdos.js,
   the server vps/family-recuerdos.js; nothing here touches the network)

   Colecciones: the memories by theme, from their tags ("temas"). A tag
   is free text; two spellings that fold the same ("Cumpleaños",
   "cumpleanos") are one theme. An admin may rename, hide, reorder or
   pick the cover of a theme in DATA_DIR/_recuerdos/colecciones.json
   (the server checks it: normalizeColecciones in vps/family-recuerdos.js).

     TEMAS                 the display names of the common themes and the
                           icon each draws (js/recuerdos-art.js tema(icon));
                           a tag not here shows as written, with a
                           generic icon
     temaInfo(key, written, lang)  { name, icon } of a theme
     collections(list, over, o)    the cards: [{ key, name, icon, n,
                           from, to, cover, ids, order? }] of the themes
                           with at least o.min (3) memories in list (the
                           memories the viewer sees: those set apart
                           already left out), most memories first (an
                           admin's order before that); a hidden theme is
                           left out
     coverOf(key, members, wanted)  the memory whose picture is the card's
                           cover: the admin's when it is in the theme, else
                           one picked by the theme's name (the same on
                           every load while that memory is there)

   Ver seguido: a set of memories played one after another.
     playable(m)           has the memory a clip to play here (a tape's
                           moment with its clip; albums and recordings
                           have none in the list)
     playQueue(list, seed) { ids, skipped }: the playable ones, oldest
                           first (by date, then tape and time; undated
                           last), or shuffled by seed (a whole number:
                           the same seed, the same order); skipped: how
                           many of list had nothing to play
     shuffle(ids, seed)    a seeded Fisher-Yates (mulberry32)
     queueKey(ids)         a short name for a queue (its ids, in order)
     resumeAt(store, key, n) / resumeSave(store, key, i) / resumeClear(store, key)
                           where a queue was left in this browser tab
                           (store: sessionStorage, or anything like it)
   ================================================================ */
(function (root) {
  'use strict';

  function fold(s) {
    return String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  }
  function hash(s) {
    var h = 2166136261;
    s = String(s || '');
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }

  // ---------------------------------------------------------------
  // Colecciones
  // ---------------------------------------------------------------
  // Common themes (keys folded): their words and icon. Anything else is shown as written.
  var TEMAS = {
    'viaje': { es: 'Viajes', en: 'Trips', icon: 'viaje' },
    'viajes': { es: 'Viajes', en: 'Trips', icon: 'viaje' },
    'verano': { es: 'Veranos', en: 'Summers', icon: 'verano' },
    'invierno': { es: 'Inviernos', en: 'Winters', icon: 'invierno' },
    'colegio': { es: 'El colegio', en: 'School', icon: 'colegio' },
    'cumpleanos': { es: 'Cumpleaños', en: 'Birthdays', icon: 'cumple' },
    'cumple': { es: 'Cumpleaños', en: 'Birthdays', icon: 'cumple' },
    'abuelos': { es: 'Con los abuelos', en: 'With the grandparents', icon: 'abuelos' },
    'navidad': { es: 'Navidad', en: 'Christmas', icon: 'navidad' },
    'ano nuevo': { es: 'Año Nuevo', en: 'New Year', icon: 'anonuevo' },
    'campo': { es: 'En el campo', en: 'In the countryside', icon: 'campo' },
    'playa': { es: 'La playa', en: 'The beach', icon: 'playa' },
    'deporte': { es: 'Deporte', en: 'Sports', icon: 'deporte' },
    'deportes': { es: 'Deporte', en: 'Sports', icon: 'deporte' },
    'tenis': { es: 'Tenis', en: 'Tennis', icon: 'tenis' },
    'esqui': { es: 'Esquí', en: 'Skiing', icon: 'invierno' },
    'casa nueva': { es: 'Casa nueva', en: 'A new house', icon: 'casa' },
    'aniversario': { es: 'Aniversarios', en: 'Anniversaries', icon: 'aniversario' },
    'matrimonio': { es: 'Matrimonios', en: 'Weddings', icon: 'aniversario' },
    'fiestas patrias': { es: 'Fiestas Patrias', en: 'National holidays', icon: 'patrias' },
    'bautizo': { es: 'Bautizos', en: 'Baptisms', icon: 'bautizo' },
    'primera comunion': { es: 'Primera comunión', en: 'First communion', icon: 'bautizo' },
    'nacimiento': { es: 'Nacimientos', en: 'Births', icon: 'nacimiento' },
    'musica': { es: 'Música', en: 'Music', icon: 'musica' },
    'baile': { es: 'Baile', en: 'Dancing', icon: 'musica' },
    'familia': { es: 'Familia', en: 'Family', icon: 'familia' }
  };
  /** A theme's words and icon: the common ones from TEMAS, else as written (its first letter capital). */
  function temaInfo(key, written, lang) {
    var t = TEMAS[key];
    if (t) return { name: lang === 'en' ? t.en : t.es, icon: t.icon };
    var w = String(written || key || '').trim();
    // "familia <name>": the family's icon
    return { name: w.charAt(0).toUpperCase() + w.slice(1), icon: /^familia\b/.test(key) ? 'familia' : 'tema' };
  }
  function hasPicture(m) { return !!(m && typeof m.cover === 'string' && m.cover); }
  /** The cover: the admin's pick when it is one of the theme's memories, else one by the theme's name (a picture first). */
  function coverOf(key, members, wanted) {
    if (wanted) for (var i = 0; i < members.length; i++) if (members[i].id === wanted) return wanted;
    var pool = members.filter(hasPicture);
    if (!pool.length) pool = members;
    var best = null, bh = 0;
    pool.forEach(function (m) {
      var h = hash(key + '|' + m.id);
      if (best === null || h < bh || (h === bh && m.id < best)) { best = m.id; bh = h; }
    });
    return best;
  }
  /**
   * list: the memories the viewer sees (those set apart already left out); over: the admin's
   * { temas: { <folded tag>: { name?, hidden?, cover?, order? } } } (normalized by the server),
   * or null; o: { min (3), lang ('es') }. Gives the themes with at least min memories:
   *   [{ key, name, icon, n, from, to (the years, null when none is dated), cover (a memory id), ids }]
   * an admin's order first (smaller first), then most memories, then by name.
   */
  function collections(list, over, o) {
    o = o || {};
    var min = typeof o.min === 'number' ? o.min : 3, lang = o.lang === 'en' ? 'en' : 'es';
    var temas = (over && over.temas && typeof over.temas === 'object') ? over.temas : {};
    var acc = {};
    (list || []).forEach(function (m) {
      if (!m || !m.id) return;
      var seen = {};
      (m.tags || []).forEach(function (t) {
        var k = fold(t);
        if (!k || seen[k]) return;
        seen[k] = 1;
        var e = acc[k] || (acc[k] = { key: k, members: [], spell: {} });
        e.members.push(m);
        e.spell[t] = (e.spell[t] || 0) + 1;
      });
    });
    var out = [];
    Object.keys(acc).forEach(function (k) {
      var e = acc[k], a = Object.prototype.hasOwnProperty.call(temas, k) ? temas[k] : null;
      if (a && a.hidden) return;
      if (e.members.length < min) return;
      var written = Object.keys(e.spell).sort(function (x, y) { return e.spell[y] - e.spell[x] || (x < y ? -1 : 1); })[0];
      var info = temaInfo(k, written, lang);
      var ys = e.members.map(function (m) { return m.date && typeof m.date.y === 'number' ? m.date.y : null; }).filter(function (y) { return y !== null; });
      var c = {
        key: k, tag: written, name: a && a.name ? a.name : info.name, icon: info.icon, n: e.members.length,
        from: ys.length ? Math.min.apply(null, ys) : null, to: ys.length ? Math.max.apply(null, ys) : null,
        cover: coverOf(k, e.members, a && a.cover), ids: e.members.map(function (m) { return m.id; })
      };
      if (a && typeof a.order === 'number') c.order = a.order;
      out.push(c);
    });
    return out.sort(function (x, y) {
      var ox = typeof x.order === 'number', oy = typeof y.order === 'number';
      if (ox !== oy) return ox ? -1 : 1;
      if (ox && x.order !== y.order) return x.order - y.order;
      return y.n - x.n || x.name.localeCompare(y.name, 'es', { sensitivity: 'base' }) || (x.key < y.key ? -1 : 1);
    });
  }
  /** "1988–2007", "1994", or '' (none dated). */
  function yearSpan(c) {
    if (c.from === null || c.from === undefined) return '';
    return c.from === c.to ? String(c.from) : c.from + '–' + c.to;
  }

  // ---------------------------------------------------------------
  // Ver seguido
  // ---------------------------------------------------------------
  var CLIP_URL = /^\/api\/family\/[a-z]+\/[A-Za-z0-9_\/.-]+$/;
  function playable(m) { return !!(m && m.kind === 'video' && m.open && CLIP_URL.test(String(m.open.clip || ''))); }
  function dk(dt) { return dt && typeof dt.y === 'number' ? dt.y * 10000 + (dt.m || 1) * 100 + (dt.d || 1) : null; }
  /** Oldest first: the date (a missing month or day as the start of its period), then tape and time; undated last. */
  function oldestFirst(a, b) {
    var x = dk(a.date), y = dk(b.date);
    if (x !== y) return x === null ? 1 : y === null ? -1 : x - y;
    var p = a.open || {}, q = b.open || {};
    if ((p.tape || '') !== (q.tape || '')) return (p.tape || '') < (q.tape || '') ? -1 : 1;
    return (p.start || 0) - (q.start || 0) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  }
  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  /** A copy of ids in an order given by seed (a whole number): the same seed, the same order. */
  function shuffle(ids, seed) {
    var out = (ids || []).slice(), rnd = mulberry32(Number(seed) >>> 0);
    for (var i = out.length - 1; i > 0; i--) {
      var j = Math.floor(rnd() * (i + 1)), t = out[i];
      out[i] = out[j]; out[j] = t;
    }
    return out;
  }
  function okSeed(s) { return typeof s === 'number' && isFinite(s) && s >= 1 && s <= 4294967295 && Math.floor(s) === s; }
  /** list: memories; seed: a whole number 1..2^32-1 to shuffle, else oldest first. -> { ids, skipped } */
  function playQueue(list, seed) {
    var all = (list || []).filter(Boolean), seenId = {}, pool = [];
    all.forEach(function (m) { if (playable(m) && !seenId[m.id]) { seenId[m.id] = 1; pool.push(m); } });
    var ids = pool.slice().sort(oldestFirst).map(function (m) { return m.id; });
    if (okSeed(seed)) ids = shuffle(ids, seed);
    return { ids: ids, skipped: all.length - pool.length };
  }
  /** A queue's short name (its ids in order), for where it was left. */
  function queueKey(ids) { return 'q' + hash((ids || []).join(',')).toString(36) + '-' + (ids || []).length; }
  var RESUME = 'zs_recuerdos_seguido';
  function resumeRead(store) {
    try { var o = JSON.parse(store.getItem(RESUME)); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; } catch (e) { return {}; }
  }
  /** Where the queue `key` (of n clips) was left in this tab: an index, 0 when none (or past the end). */
  function resumeAt(store, key, n) {
    if (!store) return 0;
    var e = resumeRead(store)[key];
    return e && typeof e.i === 'number' && e.i >= 0 && e.i < n && Math.floor(e.i) === e.i ? e.i : 0;
  }
  function resumeWrite(store, o) { try { store.setItem(RESUME, JSON.stringify(o)); } catch (e) {} }
  /** Keep where the queue is (the last 20 queues of the tab). */
  function resumeSave(store, key, i) {
    if (!store) return;
    var o = resumeRead(store);
    delete o[key];
    o[key] = { i: i, at: Date.now() };
    var keys = Object.keys(o);
    if (keys.length > 20) keys.sort(function (a, b) { return (o[a].at || 0) - (o[b].at || 0); }).slice(0, keys.length - 20).forEach(function (k) { delete o[k]; });
    resumeWrite(store, o);
  }
  function resumeClear(store, key) {
    if (!store) return;
    var o = resumeRead(store);
    if (!(key in o)) return;
    delete o[key];
    resumeWrite(store, o);
  }

  var api = {
    TEMAS: TEMAS, fold: fold, temaInfo: temaInfo, collections: collections, coverOf: coverOf, yearSpan: yearSpan,
    playable: playable, oldestFirst: oldestFirst, shuffle: shuffle, okSeed: okSeed, playQueue: playQueue, queueKey: queueKey,
    RESUME: RESUME, resumeAt: resumeAt, resumeSave: resumeSave, resumeClear: resumeClear
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.RecuerdosColecciones = api;
})(typeof window !== 'undefined' ? window : this);
