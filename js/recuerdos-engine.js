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
                          place, tag, day 'MM-DD', spot: a spot of the map's id),
                          one facet left out if asked
     facets(list, f, persons)  the person / place / tag / kind lists with
                          counts (people: the linked ones only)
     readQuery / writeQuery   the filters in the address (?q=&tipo=…&dia=MM-DD&sitio=<spot id>)
     pickToday(list, day) the hub's "Un día como hoy": an exact date with
                          the viewer's day and month in an earlier year,
                          else the nearest within 3 days, else the same
                          month, else one of the day (one per day among
                          several, the same all day)
     localDay(date)       the device's own day, 'YYYY-MM-DD'
     DICHO_KINDS, dichoMatches(d, f), dichoPeople(list), whoKey(p)
                          "Dichos y brindis": the kinds (voz: a voice, not a
                          saying; only in Voces), the filters (kind, person),
                          the people to filter by and a person's key there
     isBirthdayMoment(m)  does a memory read as a birthday (a tag or its
                          title: cumpleaños, cumple, birthday)
     birthdayNear(dt, bday)  the year of the birthday a date is within 10
                          days of (same month for a date without a day), or null
     cumplesOf(list, key, bday, over)  a person's birthdays on tape,
                          oldest first, one card a birthday: [{ id, y, age? , aparte? }]
     firstOnTape(list, key, bday)  the earliest dated tape moment a person
                          is in: { id, y, age? } or null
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
  var SPOT_ID = /^[a-z0-9][a-z0-9-]{0,39}$/;   // a spot of the map (vps/family-recuerdos.js, lugares.json)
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
  /**
   * f: { q, kind, person, place, tag, day } (place and tag folded, person a key or a folded name,
   * day 'MM-DD': memories of that day in any year, as the hub's card counts them; spot: a spot's id,
   * the memories the map puts there, from the server's m.spots); skip: a facet to leave out.
   */
  function matches(m, f, skip) {
    if (f.day) { var md = parseMd(f.day); if (md && !onDay(m, md.m, md.d, false)) return false; }
    if (f.spot && !(Array.isArray(m.spots) && m.spots.indexOf(f.spot) >= 0)) return false;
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
    return { q: String(f.q || ''), kind: KINDS.indexOf(f.kind) >= 0 ? f.kind : '', person: PERSON_KEY.test(person) ? person : fold(person), place: fold(f.place), tag: fold(f.tag), day: parseMd(f.day) ? String(f.day) : '', spot: SPOT_ID.test(String(f.spot || '')) ? String(f.spot) : '' };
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
  // (lugar is the place's text, as written; sitio a spot of the map, which may hold several texts)
  var QKEYS = { q: 'q', kind: 'tipo', person: 'persona', place: 'lugar', tag: 'tema', day: 'dia', spot: 'sitio' };
  var KIND_WORD = { video: 'videos', album: 'albumes', recording: 'grabaciones' };
  function readQuery(search) {
    var p = new URLSearchParams(String(search || '').replace(/^\?/, ''));
    var kw = p.get(QKEYS.kind) || '', kind = '';
    Object.keys(KIND_WORD).forEach(function (k) { if (KIND_WORD[k] === kw || k === kw) kind = k; });
    return { q: (p.get(QKEYS.q) || '').slice(0, 100), kind: kind, person: (p.get(QKEYS.person) || '').slice(0, 80), place: (p.get(QKEYS.place) || '').slice(0, 80), tag: (p.get(QKEYS.tag) || '').slice(0, 40), day: parseMd(p.get(QKEYS.day)) ? p.get(QKEYS.day) : '', spot: SPOT_ID.test(p.get(QKEYS.spot) || '') ? p.get(QKEYS.spot) : '' };
  }
  function writeQuery(f) {
    var p = new URLSearchParams();
    if (f.q && String(f.q).trim()) p.set(QKEYS.q, String(f.q).trim());
    if (f.kind) p.set(QKEYS.kind, KIND_WORD[f.kind] || f.kind);
    if (f.person) p.set(QKEYS.person, f.person);
    if (f.place) p.set(QKEYS.place, f.place);
    if (f.tag) p.set(QKEYS.tag, f.tag);
    if (f.day && parseMd(f.day)) p.set(QKEYS.day, f.day);
    if (f.spot && SPOT_ID.test(f.spot)) p.set(QKEYS.spot, f.spot);
    var s = p.toString();
    return s ? '?' + s : '';
  }

  // ---------------------------------------------------------------
  // The hub's "Un día como hoy"
  // ---------------------------------------------------------------
  function dayNum(y, m, d) { return Math.round(Date.UTC(y, m - 1, d) / 864e5); }
  function isLeap(y) { return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0; }
  function ofTheDay(ids, n) {
    if (!ids.length) return null;
    var list = ids.slice().sort();
    return list[((n % list.length) + list.length) % list.length];
  }
  /** 'YYYY-MM-DD' (a real day) -> { y, m, d } or null. */
  function parseDay(s) {
    var t = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ''));
    if (!t) return null;
    var y = +t[1], m = +t[2], d = +t[3], u = new Date(Date.UTC(y, m - 1, d));
    return u.getUTCFullYear() === y && u.getUTCMonth() === m - 1 && u.getUTCDate() === d ? { y: y, m: m, d: d } : null;
  }
  /** A Date's own calendar day where it is read (the device's local day): 'YYYY-MM-DD'. */
  function localDay(date) {
    var d = date || new Date(), two = function (x) { return (x < 10 ? '0' : '') + x; };
    return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate());
  }
  /** Has the memory an exact day (year, month and day; not approximate)? */
  function exactDay(m) {
    var dt = m && m.date;
    return !!(dt && typeof dt.y === 'number' && dt.m && dt.d && !dt.approx);
  }
  /**
   * Is memory m of the day `md` ('MM-DD') in some year? 29 February also counts on 28 February
   * (leap: is the year it is looked at from a leap year; then it has its own day).
   */
  function onDay(m, mo, d, leap) {
    if (!exactDay(m)) return false;
    var dt = m.date;
    return dt.m === mo && (dt.d === d || (!leap && mo === 2 && d === 28 && dt.d === 29));
  }
  // The days tried, in order: today, then the nearest days around it (the day before first)
  var NEAR = [0, -1, 1, -2, 2, -3, 3];
  /**
   * list: memories (those set apart already left out); today: 'YYYY-MM-DD', the viewer's own day.
   * 1. a memory with an exact date (year, month and day; not approximate) on today's day and
   *    month in an earlier year (mode 'day', offset 0);
   * 2. else one on the nearest day within 3 days either side (yesterday before tomorrow), the
   *    day counted on the calendar, so 1 January looks back at 31 December (mode 'near',
   *    offset -3..3);
   * 3. else one of a past year with this month (an approximate date, or one without a day,
   *    counts here) (mode 'month');
   * 4. else one of the day from all of them (mode 'any'), so there is always one.
   * 29 February counts on 28 February in years without one. Among several, one per day (the
   * same all day for everyone with that list). Gives { id, mode, offset (a number for 'day' and
   * 'near', else null), years, day / md (the day matched, for 'day' and 'near'), count (how many
   * were in the pick's pool) } or null (no memories, or not a day).
   */
  function pickToday(list, today) {
    var t = parseDay(today);
    if (!t || !list || !list.length) return null;
    var n = dayNum(t.y, t.m, t.d);
    var two = function (x) { return (x < 10 ? '0' : '') + x; };
    var choose = function (pool) { var id = ofTheDay(pool.map(function (m) { return m.id; }), n); return pool.filter(function (m) { return m.id === id; })[0]; };
    for (var i = 0; i < NEAR.length; i++) {
      var k = NEAR[i], u = new Date((n + k) * 864e5);
      var y = u.getUTCFullYear(), mo = u.getUTCMonth() + 1, d = u.getUTCDate(), leap = isLeap(y);
      var pool = list.filter(function (m) { return onDay(m, mo, d, leap) && m.date.y < y; });
      if (!pool.length) continue;
      var pick = choose(pool);
      return { id: pick.id, mode: k === 0 ? 'day' : 'near', offset: k, years: y - pick.date.y, day: y + '-' + two(mo) + '-' + two(d), md: two(mo) + '-' + two(d), count: pool.length };
    }
    var month = list.filter(function (m) { var dt = m.date; return dt && typeof dt.y === 'number' && dt.y < t.y && dt.m === t.m; });
    var p = choose(month.length ? month : list);
    var py = p.date && typeof p.date.y === 'number' ? p.date.y : null;
    return { id: p.id, mode: month.length ? 'month' : 'any', offset: null, years: py !== null && py < t.y ? t.y - py : 0, count: month.length || list.length };
  }
  /** A day filter's value ('MM-DD', a day some year has) -> { m, d } or null. */
  function parseMd(s) {
    var t = /^(\d{2})-(\d{2})$/.exec(String(s || ''));
    if (!t) return null;
    var m = +t[1], d = +t[2];
    return m >= 1 && m <= 12 && d >= 1 && d <= [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1] ? { m: m, d: d } : null;
  }

  // ---------------------------------------------------------------
  // "Dichos y brindis": short spoken moments, a stretch of a tape's moment with its words
  // ---------------------------------------------------------------
  // The kinds, in the order the page offers them (es / en: the badge's words)
  var DICHO_KINDS = {
    brindis: { es: 'Brindis', en: 'Toast' },
    discurso: { es: 'Discurso', en: 'Speech' },
    dicho: { es: 'Dicho', en: 'Saying' },
    poema: { es: 'Poema', en: 'Poem' },
    cancion: { es: 'Canción', en: 'Song' },
    // just someone's voice (a greeting, a story) that is not a saying: in Voces and on the
    // person's page ("Su voz"), never in the "Dichos y brindis" list
    voz: { es: 'Voz', en: 'Voice' }
  };
  /** The key a person of a dicho is filtered by: their key when linked, else their folded name. */
  function whoKey(p) { var o = personOf(p); return o.key || fold(o.name); }
  /** Does a dicho ({ kind, who }) pass f: { kind, who } (who: a person's key or a folded name)? */
  function dichoMatches(d, f) {
    f = f || {};
    if (f.kind && d.kind !== f.kind) return false;
    if (f.who && !(d.who || []).some(function (p) { return whoKey(p) === f.who; })) return false;
    return true;
  }
  /** Everyone who says a dicho in the list: [{ key, name, n }], most first, then by name. */
  function dichoPeople(list) {
    var acc = {};
    (list || []).forEach(function (d) {
      var seen = {};
      (d.who || []).forEach(function (p) {
        var k = whoKey(p);
        if (!k || seen[k]) return;
        seen[k] = 1;
        (acc[k] = acc[k] || { key: k, name: personOf(p).name, n: 0 }).n++;
      });
    });
    return Object.keys(acc).map(function (k) { return acc[k]; })
      .sort(function (a, b) { return b.n - a.n || a.name.localeCompare(b.name, 'es', { sensitivity: 'base' }); });
  }

  // ---------------------------------------------------------------
  // A person's birthdays on tape ("Sus cumpleaños") and their first moment ("Primera vez en cinta")
  // ---------------------------------------------------------------
  var BDAY_WINDOW = 10;   // days either side of the birthday
  var BDAY_TAGS = /^(?:cumpleanos|cumple|birthday)\b/;
  var BDAY_TITLE = /\b(?:cumpleanos|cumple|birthday)\b/;
  /** Does the memory read as a birthday: a tag (cumpleaños, cumple…, birthday) or its title saying so. */
  function isBirthdayMoment(m) {
    if (!m) return false;
    if ((m.tags || []).some(function (t) { return BDAY_TAGS.test(fold(t)); })) return true;
    return BDAY_TITLE.test(fold(m.title));
  }
  /** A birthday { m, d } on the calendar of year y (29 February: 28 February in a year without one). */
  function bdayDay(bday, y) { return dayNum(y, bday.m, bday.m === 2 && bday.d === 29 && !isLeap(y) ? 28 : bday.d); }
  /**
   * dt: a memory's date; bday: { m, d, y? }. The year of the birthday the date is near: within
   * BDAY_WINDOW days of it (counted on the calendar, so 28 December is near a 3 January birthday
   * of the next year), or, for a date with a month and no day, in its month. Else null.
   */
  function birthdayNear(dt, bday) {
    if (!dt || typeof dt.y !== 'number' || !dt.m || !bday || !bday.m || !bday.d) return null;
    if (!dt.d) return dt.m === bday.m ? dt.y : null;
    var n = dayNum(dt.y, dt.m, dt.d), best = null, gap = Infinity;
    [dt.y - 1, dt.y, dt.y + 1].forEach(function (y) {
      var g = Math.abs(n - bdayDay(bday, y));
      if (g < gap) { gap = g; best = y; }
    });
    return gap <= BDAY_WINDOW ? best : null;
  }
  /** Age on a birthday of year y: only from an exact birth year, and at least 1; else null. */
  function ageOn(y, bday) {
    var a = bday && typeof bday.y === 'number' && typeof y === 'number' ? y - bday.y : null;
    return a !== null && a >= 1 && a <= 130 ? a : null;
  }
  // a moment's place on its tape: earlier date, then tape, then time in it (the first part of a split moment first)
  function tapeOrder(a, b) {
    var x = dateKey(a.date), y = dateKey(b.date);
    if (x !== y) return x === null ? 1 : y === null ? -1 : x - y;
    var p = a.open || {}, q = b.open || {};
    if ((p.tape || '') !== (q.tape || '')) return (p.tape || '') < (q.tape || '') ? -1 : 1;
    return (p.start || 0) - (q.start || 0) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  }
  // a split moment's parts: 'cinta-04-03', 'cinta-04-03-b', 'cinta-04-03-c' are one moment
  function partBase(id) { return String(id).replace(/-[b-z]$/, ''); }
  /**
   * A person's birthdays on tape, oldest first, one card a birthday (the first moment of it: of a
   * split moment, its first part). key: 't:<tree id>'; bday: their birthday { m, d, y? } (null:
   * only an admin's override can say); over: memory id -> [tree ids] (an admin's "birthdayOf":
   * the people whose birthday it is; [] none). Without an override a tape moment counts when the
   * person is linked in it (not "por confirmar"), it reads as a birthday and its date is near
   * theirs. Gives [{ id, y (the birthday's year, or null), age (only from an exact birth year), aparte? }].
   */
  function cumplesOf(list, key, bday, over) {
    var tree = /^t:(I\d{1,7})$/.exec(String(key || ''));
    if (!tree) return [];
    var hits = [];
    (list || []).forEach(function (m) {
      if (!m || m.kind !== 'video') return;
      var o = over && Object.prototype.hasOwnProperty.call(over, m.id) ? over[m.id] : null, y;
      if (o) {
        if (o.indexOf(tree[1]) < 0) return;
        y = bday ? birthdayNear(m.date, bday) : null;
        if (y === null) y = m.date && typeof m.date.y === 'number' ? m.date.y : null;
      } else {
        if (!bday || !isBirthdayMoment(m)) return;
        if (!(m.people || []).some(function (p) { var q = personOf(p); return q.key === key && !q.unsure; })) return;
        y = birthdayNear(m.date, bday);
        if (y === null) return;
      }
      hits.push({ m: m, y: y });
    });
    hits.sort(function (a, b) { return tapeOrder(a.m, b.m); });
    var seen = {}, out = [];
    hits.forEach(function (h) {
      // one card a birthday; a birthday without a year: one a moment (its parts together)
      var k = h.y !== null ? 'y' + h.y : 'p' + partBase(h.m.id.slice(2));
      if (seen[k]) return;
      seen[k] = 1;
      var c = { id: h.m.id, y: h.y };
      var a = ageOn(h.y, bday);
      if (a !== null) c.age = a;
      if (h.m.aparte) c.aparte = h.m.aparte;
      out.push(c);
    });
    return out.sort(function (a, b) { return (a.y === null) - (b.y === null) || (a.y || 0) - (b.y || 0); });
  }
  /**
   * Age on a memory's date, when it can be told for sure: an exact birth date ({ m, d, y }) and a
   * date with a month (and a day, in the birthday's month). Else null.
   */
  function ageAt(dt, bday) {
    if (!dt || typeof dt.y !== 'number' || !dt.m || !bday || typeof bday.y !== 'number' || !bday.m || !bday.d) return null;
    var a = dt.y - bday.y;
    if (dt.m < bday.m) a--;
    else if (dt.m === bday.m) { if (!dt.d) return null; if (dt.d < bday.d) a--; }
    return a >= 0 && a <= 130 ? a : null;
  }
  /** The earliest dated tape moment the person is linked in: { id, y, age? } or null. */
  function firstOnTape(list, key, bday) {
    if (!PERSON_KEY.test(String(key || ''))) return null;
    var pool = (list || []).filter(function (m) { return m && m.kind === 'video' && m.date && typeof m.date.y === 'number' && hasPerson(m, key); });
    if (!pool.length) return null;
    var f = pool.sort(tapeOrder)[0];
    var o = { id: f.id, y: f.date.y }, a = ageAt(f.date, bday);
    if (a !== null) o.age = a;
    if (f.date.approx) o.approx = true;
    if (f.aparte) o.aparte = f.aparte;
    return o;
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
    KINDS: KINDS, MEMORY_ID: MEMORY_ID, PERSON_KEY: PERSON_KEY, SPOT_ID: SPOT_ID, fold: fold, parseName: parseName, personKey: personKey, personOf: personOf, hasPerson: hasPerson,
    dateKey: dateKey, dateLabel: dateLabel, fromIso: fromIso, sortMemories: sortMemories, timeline: timeline,
    matches: matches, normFilters: normFilters, facets: facets, readQuery: readQuery, writeQuery: writeQuery,
    pickToday: pickToday, ofTheDay: ofTheDay, parseDay: parseDay, parseMd: parseMd, localDay: localDay, exactDay: exactDay, onDay: onDay, clock: clock, minutes: minutes,
    DICHO_KINDS: DICHO_KINDS, dichoMatches: dichoMatches, dichoPeople: dichoPeople, whoKey: whoKey,
    BDAY_WINDOW: BDAY_WINDOW, isBirthdayMoment: isBirthdayMoment, birthdayNear: birthdayNear, cumplesOf: cumplesOf, firstOnTape: firstOnTape, ageAt: ageAt,
    APARTE: APARTE, APARTE_ID: APARTE_ID, isGroup: isGroup, groups: groups, isApart: isApart, apart: apart,
    apartKey: apartKey, apartStored: apartStored, apartStore: apartStore
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.RecuerdosEngine = api;
})(typeof window !== 'undefined' ? window : this);
