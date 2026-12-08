/* ================================================================
   RECUERDOS — the rules shared by the page and the server
   (js/recuerdos-engine.js; the family site's one timeline of memories,
   see vps/family-recuerdos.js)

   A memory: { id, kind: 'video'|'album'|'recording',
               date: { y, m, d, approx, label }, title, lead, summary,
               place, people: [{ key?, name, unsure }], tags: [..], cover, open: {..} }
   Ids say their kind: 'v-<segment id>', 'a-<album id>', 'r-<recording id>'.
   A person linked to someone real has a key: 't:<tree id>' (a person in
   the family tree) or 'm:<roster id>' (a member of the roster who is not
   in the tree); a name nobody has linked yet has none (free text).

     fold(s)              lower case without accents ("Ñipas" -> "nipas")
     parseName(s)         "Diego (revisar)" -> { name: 'Diego', unsure: true }
     personOf(p)          a people entry (an object, or an older plain name)
                          -> { key?, name, unsure }
     dateKey(date)        a number to sort by: a missing month or day sorts
                          as the start of its period; no year: null
     sortMemories(list)   newest first; undated last (by tape and time)
     dateLabel(date, lang) "4 de enero de 1994" / "enero de 1994" / "1994"
     timeline(list)       [{ decade, years: [{ y, items }] }] and undated
     matches(m, f, skip)  does a memory pass the filters (q, kind, person,
                          place, tag), one facet left out if asked
     facets(list, f, persons)  the person / place / tag / kind lists with
                          counts (people: the linked ones only)
     readQuery / writeQuery   the filters in the address (?q=&tipo=…)
     pickToday(list, day) the hub's "Un día como hoy": the same day and
                          month in a past year, else the same month, else
                          one of the day (the same all day)
     clock(seconds)       "1:19:40" / "4:05"
     APARTE               the groups a tape's moment may be set apart in
                          ({ <id>: { es, en } }; today 'viajes-papas')
     isApart(m, on)       is the memory set apart in a group not in `on`
                          (ids turned on); apart(list, on) leaves those out
     apartStored(store, member) / apartStore(store, member, ids)
                          the groups a person turned on, kept in their
                          browser (store: localStorage, or anything like it)
                          under zs_recuerdos_aparte_<member id>
   Nothing here touches the network.
   ================================================================ */
(function (root) {
  'use strict';

  var KINDS = ['video', 'album', 'recording'];
  var MEMORY_ID = /^(?:v-[a-z0-9-]{1,40}|a-[a-z0-9][a-z0-9_-]{0,39}|r-[a-f0-9]{32})$/;
  var UNSURE = /\s*\((?:revisar|por confirmar|\?)\)\s*$/i;
  var PERSON_KEY = /^(?:t:I\d{1,7}|m:p[a-f0-9]{12})$/;
  // Moments set apart: a tape's moment may say aparte: "<group>" (vps/family-recuerdos.js checks
  // it against this list). They are left out of the timeline, its filters and searches, and the
  // hub's "Un día como hoy" unless the person turned their group on; a person's page and a link
  // to the moment show them always. es / en: the words after "Incluir" / "Include".
  var APARTE_ID = /^[a-z0-9-]{1,30}$/;
  var APARTE = { 'viajes-papas': { es: 'viajes de los papás', en: 'parents\' trips' } };

  function fold(s) {
    return String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  }
  /** A name as written in the data: an uncertain one ends in " (revisar)". */
  function parseName(s) {
    var raw = String(s == null ? '' : s).trim();
    var unsure = UNSURE.test(raw);
    return { name: unsure ? raw.replace(UNSURE, '').trim() : raw, unsure: unsure };
  }
  function personKey(s) { return fold(parseName(s).name); }
  /** A memory's people entry: { key, name, unsure } (linked) or { name, unsure } (free text). */
  function personOf(p) {
    if (p && typeof p === 'object') {
      var o = { name: String(p.name == null ? '' : p.name), unsure: p.unsure === true };
      if (typeof p.key === 'string' && PERSON_KEY.test(p.key)) o.key = p.key;
      return o;
    }
    return parseName(p);
  }

  // ---------------------------------------------------------------
  // Dates
  // ---------------------------------------------------------------
  function dateKey(dt) {
    if (!dt || typeof dt.y !== 'number') return null;
    return dt.y * 10000 + (dt.m || 1) * 100 + (dt.d || 1);
  }
  var MONTHS = {
    es: ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'],
    en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
  };
  /** A date's words (for dates that came without a label of their own). */
  function dateLabel(dt, lang) {
    var en = lang === 'en';
    if (!dt || typeof dt.y !== 'number') return en ? 'No date' : 'Sin fecha';
    var s;
    if (dt.d) s = en ? MONTHS.en[dt.m - 1] + ' ' + dt.d + ', ' + dt.y : dt.d + ' de ' + MONTHS.es[dt.m - 1] + ' de ' + dt.y;
    else if (dt.m) s = en ? MONTHS.en[dt.m - 1] + ' ' + dt.y : MONTHS.es[dt.m - 1] + ' de ' + dt.y;
    else s = String(dt.y);
    if (dt.approx) s = (en ? 'About ' : 'Hacia ') + s;
    return en || dt.d ? s : s.charAt(0).toUpperCase() + s.slice(1);
  }
  /** 'YYYY', 'YYYY-MM' or 'YYYY-MM-DD' -> { y, m, d, approx: false } (or null). */
  function fromIso(s) {
    var m = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/.exec(String(s || ''));
    return m ? { y: +m[1], m: m[2] ? +m[2] : null, d: m[3] ? +m[3] : null, approx: false } : null;
  }

  // ---------------------------------------------------------------
  // Order and grouping
  // ---------------------------------------------------------------
  var KIND_ORDER = { video: 0, album: 1, recording: 2 };
  function precision(dt) { return !dt || typeof dt.y !== 'number' ? 0 : dt.d ? 3 : dt.m ? 2 : 1; }
  function cmp(a, b) {
    var x = dateKey(a.date), y = dateKey(b.date);
    if (x !== y) {
      if (x === null) return 1;
      if (y === null) return -1;
      return y - x;
    }
    // the same start: the more exact date first ("January 1994" before "1994"), then a
    // tape's moments in their order, then albums, then recordings
    var pa = precision(a.date), pb = precision(b.date);
    if (pa !== pb) return pb - pa;
    var ka = KIND_ORDER[a.kind] || 0, kb = KIND_ORDER[b.kind] || 0;
    if (a.kind === 'video' && b.kind === 'video') {
      var ta = (a.open && a.open.tape) || '', tb = (b.open && b.open.tape) || '';
      if (ta !== tb) return ta < tb ? -1 : 1;
      return ((a.open && a.open.start) || 0) - ((b.open && b.open.start) || 0);
    }
    if (ka !== kb) return ka - kb;
    var p = fold(a.title), q = fold(b.title);
    return p === q ? (a.id < b.id ? -1 : 1) : (p < q ? -1 : 1);
  }
  function sortMemories(list) { return list.slice().sort(cmp); }

  /**
   * Newest first, by decade and year:
   *   { decades: [{ decade: 1990, years: [{ y: 1994, items }] }], undated: [items] }
   */
  function timeline(list) {
    var out = { decades: [], undated: [] }, dec = null, yr = null;
    sortMemories(list).forEach(function (m) {
      if (!m.date || typeof m.date.y !== 'number') { out.undated.push(m); return; }
      var d = Math.floor(m.date.y / 10) * 10;
      if (!dec || dec.decade !== d) { dec = { decade: d, years: [] }; out.decades.push(dec); yr = null; }
      if (!yr || yr.y !== m.date.y) { yr = { y: m.date.y, items: [] }; dec.years.push(yr); }
      yr.items.push(m);
    });
    return out;
  }

  // ---------------------------------------------------------------
  // Filters
  // ---------------------------------------------------------------
  function haystack(m) {
    if (m._hay) return m._hay;
    var o = m.open || {};
    var bits = [m.title, m.lead, m.summary, m.place, (m.tags || []).join(' '), m.date && m.date.label, o.tapeTitle, o.collection, o.songTitle]
      .concat((m.people || []).map(function (p) { return personOf(p).name; }));
    var h = fold(bits.filter(Boolean).join(' | '));
    try { Object.defineProperty(m, '_hay', { value: h, enumerable: false }); } catch (e) {}
    return h;
  }
  /** Is this person in the memory? key: a person's key, or (an older address) a folded name. */
  function hasPerson(m, key) {
    var linked = PERSON_KEY.test(key);
    return (m.people || []).some(function (p) { var o = personOf(p); return linked ? o.key === key : fold(o.name) === key; });
  }
  /** f: { q, kind, person, place, tag } (place and tag folded, person a key or a folded name); skip: a facet to leave out. */
  function matches(m, f, skip) {
    if (f.kind && skip !== 'kind' && m.kind !== f.kind) return false;
    if (f.person && skip !== 'person' && !hasPerson(m, f.person)) return false;
    if (f.place && skip !== 'place' && fold(m.place) !== f.place) return false;
    if (f.tag && skip !== 'tag' && !(m.tags || []).some(function (t) { return fold(t) === f.tag; })) return false;
    var q = fold(f.q);
    if (q) {
      var h = haystack(m), words = q.split(' ');
      for (var i = 0; i < words.length; i++) if (h.indexOf(words[i]) < 0) return false;
    }
    return true;
  }
  function normFilters(f) {
    f = f || {};
    var person = String(f.person || '').trim();
    return { q: String(f.q || ''), kind: KINDS.indexOf(f.kind) >= 0 ? f.kind : '', person: PERSON_KEY.test(person) ? person : fold(person), place: fold(f.place), tag: fold(f.tag) };
  }
  /**
   * What each filter offers, counted among the memories that pass the other filters:
   *   { kind: { video: n, … }, person: [{ key, name, n }], place: [...], tag: [...] }
   * People: only the ones linked to someone real (free-text names are still on the
   * cards and found by the search), most memories first. Two different people with
   * the same shown name get their birth year after it, from persons
   * ({ <key>: { name, by } }, the server's list), when it is known.
   */
  function facets(list, filters, persons) {
    var f = normFilters(filters);
    var out = { kind: { video: 0, album: 0, recording: 0 }, person: [], place: [], tag: [] };
    var acc = { person: {}, place: {}, tag: {} };
    function add(bag, key, name) {
      if (!key) return;
      var e = bag[key] || (bag[key] = { key: key, n: 0, names: {} });
      e.n++; e.names[name] = (e.names[name] || 0) + 1;
    }
    list.forEach(function (m) {
      if (matches(m, f, 'kind')) out.kind[m.kind] = (out.kind[m.kind] || 0) + 1;
      if (matches(m, f, 'person')) {
        var seen = {};
        (m.people || []).forEach(function (p) { var o = personOf(p); if (o.key && !seen[o.key]) { seen[o.key] = 1; add(acc.person, o.key, o.name); } });
      }
      if (matches(m, f, 'place') && m.place) add(acc.place, fold(m.place), m.place);
      if (matches(m, f, 'tag')) {
        var st = {};
        (m.tags || []).forEach(function (t) { var k = fold(t); if (k && !st[k]) { st[k] = 1; add(acc.tag, k, t); } });
      }
    });
    ['person', 'place', 'tag'].forEach(function (k) {
      out[k] = Object.keys(acc[k]).map(function (key) {
        var e = acc[k][key];
        var name = Object.keys(e.names).sort(function (a, b) { return e.names[b] - e.names[a] || a.localeCompare(b, 'es'); })[0];
        return { key: key, name: name, n: e.n };
      }).sort(function (a, b) { return b.n - a.n || a.name.localeCompare(b.name, 'es', { sensitivity: 'base' }); });
    });
    var byName = {};
    out.person.forEach(function (p) { var k = fold(p.name); byName[k] = (byName[k] || 0) + 1; });
    out.person.forEach(function (p) {
      var info = persons && persons[p.key];
      if (byName[fold(p.name)] > 1 && info && typeof info.by === 'number') p.name += ' (' + info.by + ')';
    });
    return out;
  }

  // The filters in the address, so a filtered view can be shared or bookmarked
  var QKEYS = { q: 'q', kind: 'tipo', person: 'persona', place: 'lugar', tag: 'tema' };
  var KIND_WORD = { video: 'videos', album: 'albumes', recording: 'grabaciones' };
  function readQuery(search) {
    var p = new URLSearchParams(String(search || '').replace(/^\?/, ''));
    var kw = p.get(QKEYS.kind) || '', kind = '';
    Object.keys(KIND_WORD).forEach(function (k) { if (KIND_WORD[k] === kw || k === kw) kind = k; });
    return { q: (p.get(QKEYS.q) || '').slice(0, 100), kind: kind, person: (p.get(QKEYS.person) || '').slice(0, 80), place: (p.get(QKEYS.place) || '').slice(0, 80), tag: (p.get(QKEYS.tag) || '').slice(0, 40) };
  }
  function writeQuery(f) {
    var p = new URLSearchParams();
    if (f.q && String(f.q).trim()) p.set(QKEYS.q, String(f.q).trim());
    if (f.kind) p.set(QKEYS.kind, KIND_WORD[f.kind] || f.kind);
    if (f.person) p.set(QKEYS.person, f.person);
    if (f.place) p.set(QKEYS.place, f.place);
    if (f.tag) p.set(QKEYS.tag, f.tag);
    var s = p.toString();
    return s ? '?' + s : '';
  }

  // ---------------------------------------------------------------
  // The hub's "Un día como hoy"
  // ---------------------------------------------------------------
  function dayNum(y, m, d) { return Math.round(Date.UTC(y, m - 1, d) / 864e5); }
  function ofTheDay(ids, n) {
    if (!ids.length) return null;
    var list = ids.slice().sort();
    return list[((n % list.length) + list.length) % list.length];
  }
  /**
   * list: memories; today: 'YYYY-MM-DD' (the family's day).
   * 1. a memory of a past year with this day and month (not an approximate date);
   * 2. else one of a past year with this month;
   * 3. else one of the day, from all of them.
   * Among several, one per day (the same all day). Gives { id, mode: 'day'|'month'|'any', years } or null.
   */
  function pickToday(list, today) {
    var t = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(today || ''));
    if (!t || !list || !list.length) return null;
    var ty = +t[1], tm = +t[2], td = +t[3], n = dayNum(ty, tm, td);
    var leap = (ty % 4 === 0 && ty % 100 !== 0) || ty % 400 === 0;
    var day = [], month = [];
    list.forEach(function (m) {
      var dt = m.date;
      if (!dt || typeof dt.y !== 'number' || dt.y >= ty || !dt.m) return;
      if (dt.m !== tm) return;
      // 29 February: remembered on the 28th in other years
      if (dt.d && !dt.approx && (dt.d === td || (dt.m === 2 && dt.d === 29 && td === 28 && !leap))) day.push(m);
      else month.push(m);
    });
    var pool = day.length ? day : month.length ? month : list, mode = day.length ? 'day' : month.length ? 'month' : 'any';
    var id = ofTheDay(pool.map(function (m) { return m.id; }), n);
    var pick = pool.filter(function (m) { return m.id === id; })[0];
    var y = pick.date && typeof pick.date.y === 'number' ? pick.date.y : null;
    return { id: id, mode: mode, years: y !== null && y < ty ? ty - y : 0 };
  }

  // ---------------------------------------------------------------
  // Moments set apart
  // ---------------------------------------------------------------
  function isGroup(id) { return typeof id === 'string' && APARTE_ID.test(id) && Object.prototype.hasOwnProperty.call(APARTE, id); }
  /** Known group ids from anything (a list, a comma-separated text), each once, in APARTE's order. */
  function groups(v) {
    var given = Array.isArray(v) ? v : typeof v === 'string' ? v.split(',') : [];
    return Object.keys(APARTE).filter(function (id) { return given.indexOf(id) >= 0; });
  }
  /** Is m set apart in a group that is not turned on (on: group ids)? */
  function isApart(m, on) { return !!(m && m.aparte && (on || []).indexOf(m.aparte) < 0); }
  /** The memories without those set apart in a group not turned on. */
  function apart(list, on) { return (list || []).filter(function (m) { return !isApart(m, on); }); }
  function apartKey(member) { return 'zs_recuerdos_aparte_' + String(member || ''); }
  /** The groups a person turned on, from their browser's store; none when unknown (the default). */
  function apartStored(store, member) {
    if (!store || !/^p[a-f0-9]{12}$/.test(String(member || ''))) return [];
    try { var o = JSON.parse(store.getItem(apartKey(member))); return groups(o && o.on); } catch (e) { return []; }
  }
  function apartStore(store, member, ids) {
    if (!store || !/^p[a-f0-9]{12}$/.test(String(member || ''))) return;
    try { store.setItem(apartKey(member), JSON.stringify({ on: groups(ids) })); } catch (e) {}
  }

  // ---------------------------------------------------------------
  // Times
  // ---------------------------------------------------------------
  function clock(sec) {
    sec = Math.max(0, Math.floor(Number(sec) || 0));
    var h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60;
    var two = function (x) { return (x < 10 ? '0' : '') + x; };
    return h ? h + ':' + two(m) + ':' + two(s) : m + ':' + two(s);
  }
  /** Minutes of a moment, rounded, at least 1 ("4 min"). */
  function minutes(sec) { return Math.max(1, Math.round((Number(sec) || 0) / 60)); }

  var api = {
    KINDS: KINDS, MEMORY_ID: MEMORY_ID, PERSON_KEY: PERSON_KEY, fold: fold, parseName: parseName, personKey: personKey, personOf: personOf, hasPerson: hasPerson,
    dateKey: dateKey, dateLabel: dateLabel, fromIso: fromIso, sortMemories: sortMemories, timeline: timeline,
    matches: matches, normFilters: normFilters, facets: facets, readQuery: readQuery, writeQuery: writeQuery,
    pickToday: pickToday, ofTheDay: ofTheDay, clock: clock, minutes: minutes,
    APARTE: APARTE, APARTE_ID: APARTE_ID, isGroup: isGroup, groups: groups, isApart: isApart, apart: apart,
    apartKey: apartKey, apartStored: apartStored, apartStore: apartStore
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.RecuerdosEngine = api;
})(typeof window !== 'undefined' ? window : this);
