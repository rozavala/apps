/* ================================================================
   ¿CUÁNTO SABES DE LA FAMILIA? — the quiz's questions
   (js/familia-trivia-engine.js; the family site only, see vps/FAMILY_SITE.md "Trivia")

   Pure and seeded: no DOM, no storage, no clock, no network. The server
   (vps/family-trivia.js) builds every question with it from what the site
   already holds: the moments of Recuerdos (their dates, places, tagged
   people), the dichos (who says them) and the family tree (kinship, by
   js/arbol-kin.js). The page gets the options and learns the right one
   only when it answers; the page uses the small helpers at the end
   (kinds' words, the person's own best on this device, the table's teams).

   The rule is truthfulness: a question is made only from sure data, a
   wrong option must be definitely wrong, and the question must not give
   the answer away. When in doubt the question is skipped, never guessed.

   Kinds:
     anio        ¿De qué año es?    a moment (or an album) with an exact year (never "hacia", never a
                                    label that hedges); the other years at least 3 apart (5 for kids).
                                    Only its picture is shown (a video may show its date on screen; the
                                    clip comes with the answer), and never one whose words say a date
                                    is seen on the screen
     lugar       ¿Dónde fue?        a memory whose place is one spot of the map (lugares.json); the
                                    other spots far away (80 km; 300 for kids; 150 from a lake, a river,
                                    a valley...), never a lake or river or valley themselves, never a
                                    name that contains or is contained in the right one, nor a word of
                                    the memory's place, title or summary
     quien       ¿Quién sale aquí?  a video moment with someone tagged for sure (linked to the tree or the roster, not
                                    "por confirmar", not the one said to be filming); the others are
                                    linked people tagged nowhere on its tape (for sure or not), nor on
                                    any moment of the same day, whose names are in none of the free-text
                                    names, titles, summaries and dichos there. When the moment has a
                                    group or an occasion in it ("toda la familia", "los primos", a
                                    birthday, a Christmas...), anyone could be there untagged, so the
                                    others are only people who could not be: born after that year or no
                                    longer alive (from the tree; never said, only used to choose)
     dicho       ¿Quién lo dijo?    a dicho checked by an admin (not "revisar") said by one linked person
                                    for sure, in one voice (no lines of dialogue), whose words do not
                                    name them; its title is never shown (it often says who speaks); the
                                    others are linked people not named in it
     parentesco  ¿Qué son entre ellos?  two linked tree people who are near kin (parent, grandparent,
                                    child, grandchild, sibling, uncle or aunt, nephew or niece, first
                                    cousin, husband or wife), by birth only (no half, no adoption, no
                                    second way of being related); the other words are of another
                                    generation, so they cannot be true as well

   Names are shown without the years in them (people.json's display names
   may carry life years). Album dates taken from the photos count only when
   the album's own title says the same year (a scan has the scan's date).

   Never asked about: living people's birth dates or ages, deaths, illness,
   anything of a clinic, hospital or funeral (SENSITIVE: the moment's own
   words), moments set apart (aparte), and guests who are not in the tree.

   prepare(data) -> ctx, where data = {
     memories, dichos, persons      as vps/family-recuerdos.js builds them (buildAll)
     spots                          lugares.json's spots [{ id, name, lat, lng }]
     kin                            { K: js/arbol-kin.js, idx: K.index(tree) } or null (no tree)
     guests                         roster ids of guests (asked about only when they are in the tree)
     me                             the player's tree id, or null (the kids' close family)
     thisYear                       the latest year a year option may be
     dateLabel(date, lang)          the words of a date (js/recuerdos-engine.js dateLabel)
   }
   counts(ctx, level)                    -> { anio: n, ... } questions each kind can make
   round(ctx, { kinds, level, n, seed }) -> [question]
   question(ctx, kind, level, subject, seed) -> question | null (the same arguments, the same question)
   parseId(id)                           -> { kind, level, subject, seed } | null
   publicQ(q)                            -> what the page may see before it answers
   answer(q, choice)                     -> { correct, right, label, say, memory, links }

   A question: { id, kind, level, subject, prompt: { es, en }, hint?, media, context, quote?,
                 pair?, options: [{ id, label: { es, en } }], answer (an option id), reveal }
   ================================================================ */
(function (root) {
  'use strict';

  var KINDS = ['anio', 'lugar', 'quien', 'dicho', 'parentesco'];
  var LEVELS = ['normal', 'peques'];
  var KIND_WORDS = {
    anio: { es: '¿De qué año es?', en: 'What year is it?' },
    lugar: { es: '¿Dónde fue?', en: 'Where was it?' },
    quien: { es: '¿Quién sale aquí?', en: 'Who is in it?' },
    dicho: { es: '¿Quién lo dijo?', en: 'Who said it?' },
    parentesco: { es: '¿Qué son entre ellos?', en: 'How are they related?' }
  };
  var ID_RE = /^(anio|lugar|quien|dicho|parentesco)\.(n|p)\.([A-Za-z0-9_:-]{1,90})\.([1-9]\d{0,9})$/;
  var MAX_SEED = 2147483647;

  // ---------------------------------------------------------------
  // Small helpers
  // ---------------------------------------------------------------
  function rngOf(seed) {            // mulberry32, as js/arbol-quiz.js
    var a = (seed >>> 0) || 1;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function shuffle(a, r) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function hash(s) { var h = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function seedOf(r) { return 1 + Math.floor(r() * (MAX_SEED - 1)); }
  function own(o, k) { return !!o && Object.prototype.hasOwnProperty.call(o, k); }
  function fold(s) {
    s = String(s == null ? '' : s).toLowerCase();
    if (s.normalize) s = s.normalize('NFD').replace(/[̀-ͯ]/g, '');
    return s.replace(/[^a-z0-9ñ]+/g, ' ').replace(/\s+/g, ' ').trim();
  }
  // the words that can tell something (3 letters or more, not "de", "los"...)
  var STOP = { de: 1, del: 1, la: 1, las: 1, los: 1, el: 1, en: 1, con: 1, por: 1, para: 1, una: 1, uno: 1, unos: 1, unas: 1, que: 1, al: 1, se: 1, su: 1, sus: 1, lo: 1, the: 1, and: 1, san: 1, mas: 1, muy: 1 };
  function words(s) { return fold(s).split(' ').filter(function (w) { return w.length >= 3 && !STOP[w]; }); }
  function wordSet(list) { var o = {}; list.forEach(function (s) { words(s).forEach(function (w) { o[w] = 1; }); }); return o; }
  function anyIn(ws, set) { for (var i = 0; i < ws.length; i++) if (set[ws[i]]) return true; return false; }
  function both(es, en) { return { es: es, en: en == null ? es : en }; }
  // A display name without the years in it: "Ana Prueba («la Tata», 1917–2001)" -> "Ana Prueba («la Tata»)".
  // Never a birth or death year in a question (people.json's display names may carry them).
  function cleanName(n) {
    return String(n || '').replace(/\s*\(([^)]*)\)/g, function (all, inner) {
      var keep = inner.split(',').map(function (x) { return x.trim(); }).filter(function (x) { return x && !/\d/.test(x); });
      return keep.length ? ' (' + keep.join(', ') + ')' : '';
    }).replace(/\s*\b(1[89]\d\d|20\d\d)\s*[-–]\s*(1[89]\d\d|20\d\d)?\b/g, '').replace(/\s+/g, ' ').trim();
  }
  // a place as written, without a dangling "(" left where a long text was cut
  function cleanPlace(p) { p = String(p || '').trim(); if ((p.match(/\(/g) || []).length > (p.match(/\)/g) || []).length) p = p.replace(/\s*\([^)]*$/, ''); return p.trim(); }

  // A moment of a clinic, a hospital or a funeral, an illness or a death: never asked about.
  // Word starts, on the folded words of the memory's own text (title, summary, place, tags).
  var SENSITIVE = ['clinic', 'hospital', 'funera', 'velori', 'velator', 'cementeri', 'entierr', 'enterr', 'sepeli', 'sepult',
    'responso', 'difunt', 'fallec', 'muert', 'murio', 'muere', 'morir', 'enferm', 'cancer', 'quimio', 'operaci', 'cirugi',
    'sanatori', 'urgenci', 'ambulanci', 'luto', 'duelo', 'camposant', 'mausole', 'hospitaliz', 'accident', 'tumba', 'ataud',
    'cenizas', 'agoni', 'convalec', 'herid', 'dialisis', 'remedio', 'hospice', 'illness', 'sick', 'death', 'died', 'dying',
    'burial', 'cemetery', 'surgery'];
  // a doctor or a nurse as a word of its own ("medicina" studies or a toast to a "Doctor" are not about care)
  var CARE = /^(medico|medica|medicos|medicas|doctor|doctora|enfermera|enfermero|paciente|grave|graves)$/;
  function sensitive(texts) {
    var ws = fold(texts.join(' ')).split(' ');
    for (var i = 0; i < ws.length; i++) {
      if (CARE.test(ws[i])) return true;
      for (var j = 0; j < SENSITIVE.length; j++) if (ws[i].indexOf(SENSITIVE[j]) === 0) return true;
    }
    return false;
  }
  function memText(m) { return [m.title, m.lead, m.summary, m.place].concat(m.tags || []); }

  // A date's year is sure: a year, not approximate, and words that do not hedge it.
  var HEDGE = /(^| )(hacia|aprox|aproximadamente|aproximado|circa|ca|alrededor|entre|antes|despues|quizas|quiza|tal vez|posiblemente|probablemente|epoca|decada|o|about|around|maybe|before|after|or)( |$)/;
  function sureYear(d) {
    if (!d || typeof d.y !== 'number' || !isFinite(d.y) || d.approx) return null;
    var label = String(d.label || '');
    if (/[?¿]/.test(label) || /\d{2,4}\s*[-–/]\s*\d{2,4}/.test(label) || /\d0s\b|\d0's/i.test(label)) return null;
    var f = fold(label);
    if (HEDGE.test(f)) return null;
    var ys = label.match(/\b(1[89]\d\d|20\d\d)\b/g) || [];
    for (var i = 0; i < ys.length; i++) if (+ys[i] !== d.y) return null;   // a label that says another year: the data disagree
    return d.y;
  }

  // The map: kilometres between two spots, and a spot that is an area (a lake, a river, a valley…)
  function km(a, b) {
    var R = 6371, toR = Math.PI / 180;
    var dLat = (b.lat - a.lat) * toR, dLng = (b.lng - a.lng) * toR;
    var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(a.lat * toR) * Math.cos(b.lat * toR) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
  }
  var AREA = /^(lago|laguna|rio|valle|parque|isla|islas|desembocadura|saltos|salto|termas|central|cordillera|costa|bahia|golfo|volcan|playa|fiordo|canal|estrecho|glaciar|reserva|lake|river|valley|park|island|bay|coast)( |$)/;
  function isArea(spot) { return AREA.test(fold(spot.name)); }
  var PLACE_STOP = { lago: 1, laguna: 1, rio: 1, puerto: 1, isla: 1, valle: 1, parque: 1, termas: 1, caleta: 1, central: 1, saltos: 1, playa: 1, desembocadura: 1 };
  function placeWords(s) { return words(s).filter(function (w) { return !PLACE_STOP[w]; }); }

  // ---------------------------------------------------------------
  // Kinship (js/arbol-kin.js): the near words and their generations
  // ---------------------------------------------------------------
  // gen: how many generations a is above b ("a is b's ___"). Two words of different generations
  // cannot both be true of the same two people in a tree by birth.
  var TERMS = [
    { id: 'anc1', rel: { kind: 'blood', key: 'anc', n: 1 }, gen: 1, kids: true },
    { id: 'anc2', rel: { kind: 'blood', key: 'anc', n: 2 }, gen: 2, kids: true },
    { id: 'desc1', rel: { kind: 'blood', key: 'desc', n: 1 }, gen: -1, kids: true },
    { id: 'desc2', rel: { kind: 'blood', key: 'desc', n: 2 }, gen: -2, kids: true },
    { id: 'sib', rel: { kind: 'blood', key: 'sib', half: false }, gen: 0, kids: true },
    { id: 'uncle', rel: { kind: 'blood', key: 'uncle', n: 0 }, gen: 1, kids: true },
    { id: 'nibling', rel: { kind: 'blood', key: 'nibling', n: 0 }, gen: -1, kids: true },
    { id: 'cousin', rel: { kind: 'blood', key: 'cousin', k: 1, r: 0 }, gen: 0, kids: true },
    { id: 'spouse', rel: { kind: 'spouse', key: 'spouse' }, gen: 0, kids: true }
  ];
  var TERM_BY = {};
  TERMS.forEach(function (t) { TERM_BY[t.id] = t; });
  function termOf(rel) {
    if (!rel) return null;
    if (rel.kind === 'spouse') return 'spouse';
    if (rel.kind !== 'blood' || rel.half || rel.also) return null;
    if (rel.key === 'anc' && (rel.n === 1 || rel.n === 2)) return 'anc' + rel.n;
    if (rel.key === 'desc' && (rel.n === 1 || rel.n === 2)) return 'desc' + rel.n;
    if (rel.key === 'sib') return 'sib';
    if (rel.key === 'uncle' && rel.n === 0) return 'uncle';
    if (rel.key === 'nibling' && rel.n === 0) return 'nibling';
    if (rel.key === 'cousin' && rel.k === 1 && rel.r === 0) return 'cousin';
    return null;
  }
  function parents(idx, id) { return idx.par[id] || []; }
  function kidsOf(idx, id) { return idx.kids[id] || []; }
  function sibsOf(idx, id) {
    var out = [], seen = {};
    seen[id] = 1;
    parents(idx, id).forEach(function (p) { kidsOf(idx, p).forEach(function (c) { if (!seen[c]) { seen[c] = 1; out.push(c); } }); });
    return out;
  }
  function inter(a, b) { return a.some(function (x) { return b.indexOf(x) >= 0; }); }
  // the same fact, worked out again straight from the parents (a second check of arbol-kin's word)
  function holds(idx, a, b, t) {
    var pb = parents(idx, b), pa = parents(idx, a);
    switch (t) {
      case 'anc1': return pb.indexOf(a) >= 0;
      case 'desc1': return pa.indexOf(b) >= 0;
      case 'anc2': return pb.some(function (p) { return parents(idx, p).indexOf(a) >= 0; });
      case 'desc2': return pa.some(function (p) { return parents(idx, p).indexOf(b) >= 0; });
      case 'sib': return a !== b && pa.length === 2 && pb.length === 2 && pa.every(function (p) { return pb.indexOf(p) >= 0; });
      case 'uncle': return pb.some(function (p) { return holds(idx, a, p, 'sib'); });
      case 'nibling': return pa.some(function (p) { return holds(idx, b, p, 'sib'); });
      case 'cousin': return pa.some(function (x) { return pb.some(function (y) { return holds(idx, x, y, 'sib'); }); }) && !inter(pa, pb);
      case 'spouse': return (idx.sp[a] || []).indexOf(b) >= 0;
    }
    return false;
  }
  // by birth only: no adoptive or foster family, at most two parents
  function plainLine(idx, id) {
    var p = idx.P[id];
    if (!p || p.gone) return false;
    if ((p.fc || []).some(function (x) { var k = String(x).split('|')[1]; return k && k !== 'birth'; })) return false;
    return parents(idx, id).length <= 2;
  }

  // ---------------------------------------------------------------
  // Prepare: what can be asked, worked out once a request
  // ---------------------------------------------------------------
  function prepare(data) {
    data = data || {};
    var guests = {};
    (data.guests || []).forEach(function (g) { guests[g] = 1; });
    var persons = {};
    Object.keys(data.persons || {}).forEach(function (k) {
      var p = data.persons[k];
      // a guest of the roster who is in the tree counts (Recuerdos gives them a key and a page); one who
      // is not has no key at all, so is never in a question
      if (!p || !p.name || (p.member && !p.tree && guests[p.member])) return;
      var c = {};
      Object.keys(p).forEach(function (f) { c[f] = p[f]; });
      c.name = cleanName(p.name) || p.name;
      persons[k] = c;
    });
    var dl = typeof data.dateLabel === 'function' ? data.dateLabel : function (d, l) { return d && d.label ? d.label : ''; };
    var ctx = {
      persons: persons, spots: {}, kin: data.kin || null, me: data.me || null, thisYear: data.thisYear || 2100,
      dateLabel: dl, memories: [], byId: {}, dichos: [], dichoById: {}, sameDay: {}, near: {}, appear: {}, minYear: null
    };
    (data.spots || []).forEach(function (s) { if (s && s.id && s.name && isFinite(s.lat) && isFinite(s.lng)) ctx.spots[s.id] = s; });
    // the memories that may be asked about: videos and albums, not set apart, no sensitive words
    (data.memories || []).forEach(function (m) {
      if (!m || !m.id || (m.kind !== 'video' && m.kind !== 'album') || m.aparte) return;
      if (sensitive(memText(m))) return;
      ctx.memories.push(m);
      ctx.byId[m.id] = m;
    });
    // who appears in which years (for wrong options of the same time), the same day's moments
    var byTape = {};
    ctx.memories.forEach(function (m) {
      var y = m.date && typeof m.date.y === 'number' ? m.date.y : null;
      if (y !== null && (ctx.minYear === null || y < ctx.minYear)) ctx.minYear = y;
      (m.people || []).forEach(function (p) { if (p.key && persons[p.key]) (ctx.appear[p.key] = ctx.appear[p.key] || []).push(y); });
      if (m.date && m.date.y && m.date.m && m.date.d) { var dk = m.date.y + '-' + m.date.m + '-' + m.date.d; (ctx.sameDay[dk] = ctx.sameDay[dk] || []).push(m.id); }
      if (m.kind === 'video' && m.open && m.open.tape) (byTape[m.open.tape] = byTape[m.open.tape] || []).push(m);
    });
    // the moment before and after on its tape, from the whole list (a set-apart neighbour still counts)
    var all = {};
    (data.memories || []).forEach(function (m) { if (m && m.id) all[m.id] = m; });
    ctx.all = all;
    // everyone tagged anywhere on each tape (for sure or not): they were around at that time
    ctx.tapePeople = {};
    Object.keys(all).forEach(function (id) {
      var m = all[id];
      if (m.kind !== 'video' || !m.open || !m.open.tape) return;
      var o = ctx.tapePeople[m.open.tape] = ctx.tapePeople[m.open.tape] || {};
      (m.people || []).forEach(function (p) { if (p.key) o[p.key] = 1; });
    });
    (data.dichos || []).forEach(function (d) {
      if (!d || !d.id || !d.memory || d.aparte) return;
      ctx.dichoById[d.id] = d;
      var m = ctx.byId[d.memory];
      if (!m) return;   // its moment is set apart, sensitive, or not there
      if (sensitive([d.title, d.text, d.note])) return;
      ctx.dichos.push(d);
    });
    ctx.dichosOf = {};
    (data.dichos || []).forEach(function (d) { if (d && d.memory) (ctx.dichosOf[d.memory] = ctx.dichosOf[d.memory] || []).push(d); });
    ctx.speakers = {};
    ctx.dichos.forEach(function (d) { (d.who || []).forEach(function (w) { if (w.key && !w.unsure && persons[w.key]) ctx.speakers[w.key] = 1; }); });
    ctx.close = closeFamily(ctx);
    return ctx;
  }

  // The kids' close family: the player's grandparents to grandchildren, siblings, uncles and aunts,
  // nephews and nieces, first cousins, and the husbands and wives of all of them (tree ids). Without
  // a player in the tree (or too few of them on the tapes): the people most often on the tapes.
  function closeFamily(ctx) {
    var out = {}, n = 0, k = ctx.kin, me = ctx.me;
    if (k && me && k.idx.P[me]) {
      var idx = k.idx, set = {};
      var add = function (id) { if (id && !set[id]) set[id] = 1; };
      add(me);
      var ps = parents(idx, me), gps = [];
      ps.forEach(function (p) { add(p); parents(idx, p).forEach(function (g) { add(g); gps.push(g); }); sibsOf(idx, p).forEach(function (u) { add(u); kidsOf(idx, u).forEach(add); }); });
      sibsOf(idx, me).forEach(function (s) { add(s); kidsOf(idx, s).forEach(add); });
      kidsOf(idx, me).forEach(function (c) { add(c); kidsOf(idx, c).forEach(add); });
      Object.keys(set).forEach(function (id) { (idx.sp[id] || []).forEach(add); });
      Object.keys(set).forEach(function (id) { var key = 't:' + id; if (ctx.persons[key]) { out[key] = 1; n++; } });
    }
    if (n >= 4) return out;
    out = {};
    Object.keys(ctx.appear).sort(function (a, b) { return ctx.appear[b].length - ctx.appear[a].length || (a < b ? -1 : 1); }).slice(0, 20).forEach(function (key) { out[key] = 1; });
    return out;
  }

  function nameWords(p) { return words([p.name, p.full || ''].join(' ')); }
  function firstWord(p) { return fold(p.name).split(' ')[0] || ''; }
  function personOpt(key, p) { return { id: key, label: both(p.name) }; }
  function media(m) {
    var o = {};
    if (m.cover) o.poster = m.cover;
    if (m.kind === 'video' && m.open && m.open.clip) o.clip = m.open.clip;
    return o;
  }
  function pictured(m) { return !!(m && (m.cover || (m.kind === 'video' && m.open && m.open.clip))); }
  function dateBoth(ctx, d) { return d && d.y ? both(ctx.dateLabel(d, 'es') || d.label || String(d.y), ctx.dateLabel(d, 'en') || String(d.y)) : null; }
  function memLink(m) { return 'recuerdos.html#' + m.id; }
  function revealMem(ctx, m, extra) {
    var o = { id: m.id, kind: m.kind, title: m.title, date: dateBoth(ctx, m.date), place: cleanPlace(m.place) };
    if (m.cover) o.cover = m.cover;
    if (m.kind === 'video' && m.open && m.open.clip) o.clip = m.open.clip;
    if (extra) Object.keys(extra).forEach(function (k) { o[k] = extra[k]; });
    return o;
  }
  // the memory's title, only when it does not hold any of these words (or digits, for a year)
  function safeTitle(m, banned, noDigits) {
    var t = String(m.title || '');
    if (!t) return '';
    if (noDigits && /\d/.test(t)) return '';
    return anyIn(words(t), banned) ? '' : t;
  }

  // ---------------------------------------------------------------
  // The kinds
  // ---------------------------------------------------------------
  // ¿De qué año es?
  var ON_SCREEN = /fecha (en pantalla|visible|en la imagen|sobreimpresa|grabada)|se lee la fecha|en pantalla se lee|fechador/;
  function qAnio(ctx, level, m, r) {
    if (!m || !pictured(m)) return null;
    var y = sureYear(m.date);
    if (y === null) return null;
    // a date Recuerdos took from the photos (auto) may be the day they were scanned: only when the
    // album's own words say the same year
    // a picture of it, and nothing said of a date on the screen (a camcorder's stamp)
    if (!m.cover || ON_SCREEN.test(fold([m.title, m.lead, m.summary].join(' ')))) return null;
    if (m.date.auto && (String([m.title, m.lead].join(' ')).match(/\b(1[89]\d\d|20\d\d)\b/g) || []).map(Number).indexOf(y) < 0) return null;
    var kids = level === 'peques', gap = kids ? 5 : 3, want = kids ? 2 : 3;
    var lo = Math.max(1850, Math.min(ctx.minYear || y, y) - 6), hi = ctx.thisYear;
    var cands = [];
    for (var k = gap; k <= gap + 14; k++) { if (y - k >= lo) cands.push(y - k); if (y + k <= hi) cands.push(y + k); }
    var chosen = [y];
    shuffle(cands, r).forEach(function (c) {
      if (chosen.length > want) return;
      if (chosen.every(function (x) { return Math.abs(x - c) >= gap; })) chosen.push(c);
    });
    if (chosen.length < want + 1) return null;
    chosen.sort(function (a, b) { return a - b; });
    var place = m.place && !/\d/.test(m.place) ? cleanPlace(m.place) : '';
    return {
      prompt: kids ? both('¿En qué año fue esto?', 'What year was this?')
        : m.kind === 'album' ? both('¿De qué año es este álbum?', 'What year is this album from?') : both('¿De qué año es este video?', 'What year is this video from?'),
      // the picture only: a video may show its date on screen (the clip comes with the answer)
      media: { poster: m.cover }, context: { title: safeTitle(m, {}, true), place: place },
      options: chosen.map(function (c) { return { id: String(c), label: both(String(c)) }; }),
      answer: String(y),
      say: both('Es de ' + y + '.', 'It is from ' + y + '.'),
      memory: m
    };
  }

  // ¿Dónde fue?
  function usedSpots(ctx) {
    if (ctx._used) return ctx._used;
    var o = {};
    ctx.memories.forEach(function (m) { (m.spots || []).forEach(function (s) { if (ctx.spots[s]) o[s] = 1; }); });
    ctx._used = Object.keys(o).sort();
    return ctx._used;
  }
  function qLugar(ctx, level, m, r) {
    if (!m || !pictured(m) || !m.place || !m.spots || m.spots.length !== 1) return null;
    var right = ctx.spots[m.spots[0]];
    if (!right) return null;
    var kids = level === 'peques', want = kids ? 2 : 3;
    var far = Math.max(kids ? 300 : 80, isArea(right) ? 150 : 0);
    var rn = fold(right.name), ban = wordSet([m.place, m.title, m.lead, m.summary, right.name]);
    var chosen = [];
    shuffle(usedSpots(ctx), r).forEach(function (id) {
      if (chosen.length >= want || id === right.id) return;
      var s = ctx.spots[id], sn = fold(s.name);
      if (isArea(s) || km(s, right) < far) return;
      if (!sn || sn.indexOf(rn) >= 0 || rn.indexOf(sn) >= 0) return;
      if (anyIn(placeWords(s.name), ban)) return;
      if (chosen.some(function (c) { var cn = fold(c.name); return km(c, s) < 30 || cn === sn || cn.indexOf(sn) >= 0 || sn.indexOf(cn) >= 0; })) return;
      chosen.push(s);
    });
    if (chosen.length < want) return null;
    var opts = shuffle([right].concat(chosen), r);
    var banned = wordSet(opts.map(function (s) { return s.name; }).concat([m.place]));
    Object.keys(PLACE_STOP).forEach(function (w) { delete banned[w]; });
    return {
      prompt: both('¿Dónde fue esto?', 'Where was this?'),
      media: media(m), context: { title: safeTitle(m, banned, false), date: dateBoth(ctx, m.date) },
      options: opts.map(function (s) { return { id: s.id, label: both(s.name) }; }),
      answer: right.id,
      say: both('Fue en ' + right.name + (fold(m.place) !== rn ? ' (' + cleanPlace(m.place) + ')' : '') + '.', 'It was in ' + right.name + (fold(m.place) !== rn ? ' (' + cleanPlace(m.place) + ')' : '') + '.'),
      memory: m
    };
  }

  // ¿Quién sale aquí?
  function neighbours(ctx, m) {
    var out = [m];
    if (m.kind === 'video' && m.open) ['prev', 'next'].forEach(function (k) { var x = m.open[k] && ctx.all[m.open[k]]; if (x) out.push(x); });
    if (m.date && m.date.y && m.date.m && m.date.d) (ctx.sameDay[m.date.y + '-' + m.date.m + '-' + m.date.d] || []).forEach(function (id) { if (ctx.byId[id] && out.indexOf(ctx.byId[id]) < 0) out.push(ctx.byId[id]); });
    return out;
  }
  function surePeople(ctx, m) {
    return (m.people || []).filter(function (p) { return p.key && !p.unsure && !p.guest && ctx.persons[p.key]; });
  }
  // A moment with a group in it ("toda la familia", "los primos", "las Cubillos"…): anyone could be in it
  // untagged, so a wrong option there must be someone who could not be: not born yet, or no longer alive
  // that year (from the tree; never said, only used to pick)
  var GROUP = { familia: 1, familias: 1, todos: 1, todas: 1, ninos: 1, ninas: 1, ninitos: 1, ninitas: 1, chiquillos: 1, chiquillas: 1,
    primos: 1, primas: 1, nietos: 1, nietas: 1, tios: 1, tias: 1, invitados: 1, invitadas: 1, amigos: 1, amigas: 1, companeros: 1,
    companeras: 1, curso: 1, gente: 1, grupo: 1, grandes: 1, abuelos: 1, parientes: 1, hermanos: 1, hermanas: 1, apoderados: 1,
    alumnos: 1, alumnas: 1, vecinos: 1, vecinas: 1, everyone: 1, family: 1, cousins: 1, friends: 1, kids: 1, children: 1,
    // a family occasion: relatives come who nobody tagged
    comunion: 1, bautizo: 1, bautismo: 1, matrimonio: 1, boda: 1, casamiento: 1, cumpleanos: 1, cumple: 1, navidad: 1, nochebuena: 1,
    pascua: 1, fiesta: 1, fiestas: 1, celebracion: 1, almuerzo: 1, asado: 1, cena: 1, comida: 1, once: 1, aniversario: 1,
    graduacion: 1, licenciatura: 1, misa: 1, reunion: 1, visita: 1, visitas: 1, inauguracion: 1, despedida: 1, bienvenida: 1 };
  function isGroup(m) {
    var free = (m.people || []).filter(function (p) { return !p.key; }).map(function (p) { return fold(p.name); });
    if (free.some(function (n) { return /^(los|las) /.test(n) || GROUP[n.split(' ')[0]]; })) return true;
    return fold([m.title, m.lead, m.summary].join(' ')).split(' ').some(function (w) { return GROUP[w]; });
  }
  function absent(p, y, approx) {
    if (!y) return false;
    var pad = approx ? 5 : 0;
    return (typeof p.by === 'number' && p.by > y + pad) || (typeof p.dy === 'number' && p.dy < y - pad);
  }
  function qQuien(ctx, level, m, r) {
    if (!m || m.kind !== 'video' || !pictured(m)) return null;
    var kids = level === 'peques', want = kids ? 2 : 3;
    // the one behind the camera is there but may not be seen: "mientras Diego filma" leaves Diego out
    var summary = fold([m.title, m.lead, m.summary].join(' ')).split(' ');
    var filming = function (p) {
      var ws = nameWords(p).concat([firstWord(p)]);
      for (var i = 0; i < summary.length; i++) {
        if (!/^(filma|filmando|filmo|graba|grabando|grabo|camarografo|camarografa|camara|narra|narrando|narrador|narradora)$/.test(summary[i])) continue;
        for (var j = Math.max(0, i - 3); j <= Math.min(summary.length - 1, i + 3); j++) if (ws.indexOf(summary[j]) >= 0) return true;
      }
      return false;
    };
    var sure = surePeople(ctx, m).filter(function (p) { return (!kids || ctx.close[p.key]) && !filming(ctx.persons[p.key]); });
    if (!sure.length) return null;
    var right = sure[Math.floor(r() * sure.length)], rp = ctx.persons[right.key];
    // everyone who may be there: tagged here, next to it, the same day or anywhere on its tape (for
    // sure or not), and any name written there
    var near = neighbours(ctx, m), there = {}, texts = [], onTape = (m.open && ctx.tapePeople[m.open.tape]) || {};
    near.forEach(function (x) {
      // a tagged person is there by key (their own name is not a word against others of their surname);
      // a name written by hand may be anyone of it
      (x.people || []).forEach(function (p) { if (p.key) there[p.key] = 1; else texts.push(p.name); });
      texts.push(x.title, x.lead, x.summary);
      (ctx.dichosOf[x.id] || []).forEach(function (d) { texts.push(d.title, d.text, d.note); (d.who || []).forEach(function (w) { if (w.key) there[w.key] = 1; else texts.push(w.name); }); });
    });
    var said = wordSet(texts);
    var y = m.date && m.date.y, group = isGroup(m), rfirst = firstWord(rp);
    var pool = Object.keys(ctx.persons).sort().filter(function (key) {
      if (there[key] || (kids && !ctx.close[key])) return false;
      var p = ctx.persons[key];
      // someone who could not be there (not born yet, or no longer alive that year); else, only where
      // no group is mentioned, someone who is on no moment of the whole tape
      if (!absent(p, y, m.date && m.date.approx) && (group || onTape[key])) return false;
      if (anyIn(nameWords(p), said)) return false;
      return firstWord(p) !== rfirst;
    });
    // of the same time first (on the tapes within 8 years), then anyone
    var when = function (key) { return y && (ctx.appear[key] || []).some(function (v) { return v && Math.abs(v - y) <= 8; }); };
    var ordered = shuffle(pool.filter(when), r).concat(shuffle(pool.filter(function (k) { return !when(k); }), r));
    var chosen = [], names = {};
    names[fold(rp.name)] = 1;
    ordered.forEach(function (key) {
      if (chosen.length >= want) return;
      var n = fold(ctx.persons[key].name);
      if (names[n]) return;
      names[n] = 1; chosen.push(key);
    });
    if (chosen.length < want) return null;
    var keys = shuffle([right.key].concat(chosen), r);
    var banned = {};
    keys.forEach(function (k) { nameWords(ctx.persons[k]).forEach(function (w) { banned[w] = 1; }); });
    var place = cleanPlace(m.place);
    return {
      prompt: both('¿Quién estaba aquí?', 'Who was there?'),
      hint: both('Una de estas personas estaba en este momento.', 'One of these people was there.'),
      media: media(m), context: { title: safeTitle(m, banned, false), date: dateBoth(ctx, m.date), place: anyIn(words(place), banned) ? '' : place },
      options: keys.map(function (k) { return personOpt(k, ctx.persons[k]); }),
      answer: right.key,
      say: both('Estaba ' + rp.name + '.', rp.name + ' was there.'),
      memory: m
    };
  }

  // ¿Quién lo dijo?
  var DICHO_Q = {
    brindis: both('¿Quién hizo este brindis?', 'Who made this toast?'),
    discurso: both('¿Quién dijo estas palabras?', 'Who said these words?'),
    dicho: both('¿Quién lo dijo?', 'Who said it?'),
    poema: both('¿Quién recita este poema?', 'Who recites this poem?'),
    cancion: both('¿Quién canta esto?', 'Who sings this?'),
    voz: both('¿De quién es esta voz?', 'Whose voice is this?')
  };
  function qDicho(ctx, level, d, r) {
    if (!d || d.revisar || !d.who || d.who.length !== 1) return null;
    var w = d.who[0];
    if (!w.key || w.unsure || w.guest || !ctx.persons[w.key]) return null;
    var m = ctx.byId[d.memory];
    if (!m) return null;
    var kids = level === 'peques', want = kids ? 2 : 3;
    if (kids && !ctx.close[w.key]) return null;
    var text = String(d.text || '').trim();
    if (!text && !d.audio && !d.clip) return null;
    // words of one voice only: a line of dialogue ("—¡Pero no tanto!") is someone else speaking
    if (/(^|\n)\s*[—–―-]\s*\S/.test(text) || /\s[—–―]\s*[¡¿A-ZÁÉÍÓÚÑ]/.test(text)) return null;
    var rp = ctx.persons[w.key];
    // the words shown must not name who says them (the title and note are never shown); anyone named
    // in any of them is not offered as a wrong one
    var said = wordSet([d.title, d.text, d.note]);
    if (anyIn(nameWords(rp), wordSet([text]))) return null;
    var rfirst = firstWord(rp);
    var pool = Object.keys(ctx.persons).sort().filter(function (key) {
      if (key === w.key || (kids && !ctx.close[key])) return false;
      var p = ctx.persons[key];
      return !anyIn(nameWords(p), said) && firstWord(p) !== rfirst;
    });
    var ordered = shuffle(pool.filter(function (k) { return ctx.speakers[k]; }), r).concat(shuffle(pool.filter(function (k) { return !ctx.speakers[k]; }), r));
    var chosen = [], names = {};
    names[fold(rp.name)] = 1;
    ordered.forEach(function (key) {
      if (chosen.length >= want) return;
      var n = fold(ctx.persons[key].name);
      if (names[n]) return;
      names[n] = 1; chosen.push(key);
    });
    if (chosen.length < want) return null;
    var keys = shuffle([w.key].concat(chosen), r);
    var banned = {};
    keys.forEach(function (k) { nameWords(ctx.persons[k]).forEach(function (x) { banned[x] = 1; }); });
    var quote = text.length > 320 ? text.slice(0, 300).replace(/\s+\S*$/, '') + '…' : text;
    // never the dicho's title nor the moment's: an admin wrote them, and they say who speaks ("El papá…")
    var place = cleanPlace(d.place || m.place);
    var sound = {};
    if (d.audio) sound.audio = d.audio;
    if (d.clip) { sound.clip = d.clip; sound.t0 = d.t0; sound.t1 = d.t1; }
    return {
      prompt: DICHO_Q[d.kind] || DICHO_Q.dicho,
      media: { sound: sound }, quote: quote,
      context: { date: dateBoth(ctx, d.date || m.date), place: anyIn(words(place), banned) ? '' : place, dkind: d.kind },
      options: keys.map(function (k) { return personOpt(k, ctx.persons[k]); }),
      answer: w.key,
      say: both('Lo dijo ' + rp.name + '.', rp.name + ' said it.'),
      memory: m, start: d.t0
    };
  }

  // ¿Qué son entre ellos?
  function kinPairs(ctx, level) {
    var key = '_pairs' + level;
    if (ctx[key]) return ctx[key];
    var out = [], k = ctx.kin;
    if (!k) return (ctx[key] = out);
    var idx = k.idx, K = k.K, known = {};
    Object.keys(ctx.persons).forEach(function (pk) {
      var t = ctx.persons[pk].tree;
      if (pk.indexOf('t:') === 0 && t && idx.P[t] && (level !== 'peques' || ctx.close[pk])) known[t] = pk;
    });
    Object.keys(known).sort().forEach(function (a) {
      var pa = idx.P[a];
      if (!pa || (pa.z !== 'M' && pa.z !== 'F') || !plainLine(idx, a)) return;
      var near = {}, put = function (b) { if (b && b !== a && known[b]) near[b] = 1; };
      parents(idx, a).forEach(function (p) { put(p); parents(idx, p).forEach(put); sibsOf(idx, p).forEach(function (u) { put(u); kidsOf(idx, u).forEach(put); }); });
      kidsOf(idx, a).forEach(function (c) { put(c); kidsOf(idx, c).forEach(put); });
      sibsOf(idx, a).forEach(function (s) { put(s); kidsOf(idx, s).forEach(put); });
      (idx.sp[a] || []).forEach(put);
      Object.keys(near).sort().forEach(function (b) {
        if (!plainLine(idx, b)) return;
        var rel = K.relate(idx, a, b), t = termOf(rel);
        if (!t || !holds(idx, a, b, t)) return;
        if (fold(ctx.persons[known[a]].name) === fold(ctx.persons[known[b]].name)) return;
        out.push({ a: a, b: b, t: t, id: a + ':' + b });
      });
    });
    return (ctx[key] = out);
  }
  function togetherIn(ctx, ka, kb) {
    return ctx.memories.filter(function (m) {
      if (!pictured(m)) return false;
      var s = surePeople(ctx, m).map(function (p) { return p.key; });
      return s.indexOf(ka) >= 0 && s.indexOf(kb) >= 0;
    }).map(function (m) { return m.id; }).sort();
  }
  function art(sex) { return sex === 'F' ? 'la' : 'el'; }
  function qParentesco(ctx, level, pair, r) {
    var k = ctx.kin;
    if (!k || !pair) return null;
    var idx = k.idx, K = k.K, a = pair.a, b = pair.b, t = pair.t;
    var sex = idx.P[a] && idx.P[a].z, kids = level === 'peques', want = kids ? 2 : 3;
    if (sex !== 'M' && sex !== 'F') return null;
    var right = TERM_BY[t];
    // the other words: of another generation, and not true either (checked again from the parents)
    var others = TERMS.filter(function (x) { return x.id !== t && x.gen !== right.gen && (!kids || x.kids) && !holds(idx, a, b, x.id); });
    var labels = {}, chosen = [];
    labels[K.term(right.rel, 'es', sex)] = 1;
    shuffle(others, r).forEach(function (x) {
      if (chosen.length >= want) return;
      var l = K.term(x.rel, 'es', sex);
      if (!l || labels[l]) return;
      labels[l] = 1; chosen.push(x);
    });
    if (chosen.length < want) return null;
    var opts = shuffle([right].concat(chosen), r);
    var A = ctx.persons['t:' + a], B = ctx.persons['t:' + b];
    var pics = togetherIn(ctx, 't:' + a, 't:' + b);
    var m = pics.length ? ctx.byId[pics[Math.floor(r() * pics.length)]] : null;
    var es = K.term(right.rel, 'es', sex), en = K.term(right.rel, 'en', sex);
    return {
      prompt: both('¿Qué es ' + A.name + ' de ' + B.name + '?', 'What is ' + A.name + ' to ' + B.name + '?'),
      media: m ? { poster: m.cover || null, clip: m.kind === 'video' && m.open ? m.open.clip : null } : {},
      pair: [{ key: 't:' + a, name: A.name }, { key: 't:' + b, name: B.name }],
      context: {},
      options: opts.map(function (x) { return { id: x.id, label: both(K.term(x.rel, 'es', sex), K.term(x.rel, 'en', sex)) }; }),
      answer: t,
      say: both(A.name + ' es ' + art(sex) + ' ' + es + ' de ' + B.name + '.', A.name + ' is ' + B.name + '’s ' + en + '.'),
      memory: m, tree: a
    };
  }

  // ---------------------------------------------------------------
  // Subjects, questions, rounds
  // ---------------------------------------------------------------
  function subjects(ctx, kind, level) {
    if (kind === 'anio' || kind === 'lugar') return ctx.memories.filter(pictured).map(function (m) { return m.id; });
    if (kind === 'quien') return ctx.memories.filter(function (m) { return m.kind === 'video' && pictured(m) && surePeople(ctx, m).length; }).map(function (m) { return m.id; });
    if (kind === 'dicho') return ctx.dichos.map(function (d) { return d.id; });
    if (kind === 'parentesco') return kinPairs(ctx, level).map(function (p) { return p.id; });
    return [];
  }
  function subjectMemory(ctx, kind, subject) {
    if (kind === 'dicho') { var d = ctx.dichoById[subject]; return d ? d.memory : null; }
    if (kind === 'parentesco') return null;
    return subject;
  }

  function question(ctx, kind, level, subject, seed) {
    if (KINDS.indexOf(kind) < 0 || LEVELS.indexOf(level) < 0 || !(seed >= 1 && seed <= MAX_SEED)) return null;
    var r = rngOf(seed ^ hash(kind + '|' + subject)), q = null;
    if (kind === 'anio') q = qAnio(ctx, level, ctx.byId[subject], r);
    else if (kind === 'lugar') q = qLugar(ctx, level, ctx.byId[subject], r);
    else if (kind === 'quien') q = qQuien(ctx, level, ctx.byId[subject], r);
    else if (kind === 'dicho') q = qDicho(ctx, level, ctx.dichos.indexOf(ctx.dichoById[subject]) >= 0 ? ctx.dichoById[subject] : null, r);
    else if (kind === 'parentesco') {
      var pair = null;
      kinPairs(ctx, level).some(function (p) { if (p.id === subject) { pair = p; return true; } return false; });
      q = qParentesco(ctx, level, pair, r);
    }
    if (!q) return null;
    var out = {
      id: kind + '.' + level.charAt(0) + '.' + subject + '.' + seed,
      kind: kind, level: level, subject: subject,
      prompt: q.prompt, media: q.media || {}, context: q.context || {}, options: q.options, answer: q.answer
    };
    if (q.hint) out.hint = q.hint;
    if (q.quote) out.quote = q.quote;
    if (q.pair) out.pair = q.pair;
    var right = q.options.filter(function (o) { return o.id === q.answer; })[0];
    var links = {};
    if (q.memory) links.recuerdos = memLink(q.memory);
    if (q.tree) links.arbol = 'arbol-familiar.html?person=' + encodeURIComponent(q.tree);
    out.reveal = {
      right: q.answer, label: right.label, say: q.say,
      memory: q.memory ? revealMem(ctx, q.memory, q.start != null ? { start: q.start } : null) : null,
      links: links
    };
    return out;
  }

  function parseId(id) {
    var m = ID_RE.exec(String(id || ''));
    if (!m) return null;
    var seed = +m[4];
    if (!(seed >= 1 && seed <= MAX_SEED)) return null;
    return { kind: m[1], level: m[2] === 'p' ? 'peques' : 'normal', subject: m[3], seed: seed };
  }

  /** How many questions each kind can make now (each subject tried once). */
  function counts(ctx, level) {
    var out = {};
    KINDS.forEach(function (k) {
      out[k] = subjects(ctx, k, level).filter(function (s) { return !!question(ctx, k, level, s, 1); }).length;
    });
    return out;
  }

  /** A round: up to n questions of the kinds asked, mixed, one subject (and one moment) at most once. */
  function round(ctx, o) {
    o = o || {};
    var level = LEVELS.indexOf(o.level) >= 0 ? o.level : 'normal';
    var kinds = (o.kinds || KINDS).filter(function (k, i, a) { return KINDS.indexOf(k) >= 0 && a.indexOf(k) === i; });
    var n = Math.max(1, Math.min(30, o.n | 0 || 10));
    var r = rngOf(o.seed || 1);
    var queues = {};
    kinds.forEach(function (k) { queues[k] = shuffle(subjects(ctx, k, level), rngOf((o.seed || 1) ^ hash(k))); });
    var out = [], usedMem = {}, tries = 0, order = shuffle(kinds, r), live = order.slice();
    while (out.length < n && live.length && tries++ < 4000) {
      for (var i = 0; i < order.length && out.length < n; i++) {
        var k = order[i], qd = queues[k], made = null;
        while (qd.length && !made) {
          var s = qd.shift(), mem = subjectMemory(ctx, k, s);
          if (mem && usedMem[mem]) continue;
          made = question(ctx, k, level, s, seedOf(r));
          if (made && mem) usedMem[mem] = 1;
          if (made && made.reveal.memory) usedMem[made.reveal.memory.id] = 1;
        }
        if (made) out.push(made);
        else if (live.indexOf(k) >= 0) live.splice(live.indexOf(k), 1);
      }
    }
    return out;
  }

  /** What the page sees before it answers: no right answer, no reveal. */
  function publicQ(q) {
    var o = { id: q.id, kind: q.kind, prompt: q.prompt, media: q.media, context: q.context, options: q.options.map(function (x) { return { id: x.id, label: x.label }; }) };
    if (q.hint) o.hint = q.hint;
    if (q.quote) o.quote = q.quote;
    if (q.pair) o.pair = q.pair;
    return o;
  }
  /** The answer to one choice: right or not, the right option, and what to show then. */
  function answer(q, choice) {
    var out = { correct: String(choice) === q.answer };
    Object.keys(q.reveal).forEach(function (k) { out[k] = q.reveal[k]; });
    return out;
  }

  // ---------------------------------------------------------------
  // The page's helpers: the person's own best on this device, the table's teams
  // ---------------------------------------------------------------
  // Kept in this browser only (never synced, never sent): no ranking of family members.
  function bestKey(meId) { return 'zs_familia_trivia_' + String(meId || 'anon').replace(/[^a-z0-9]/gi, ''); }
  function readStore(storage, meId) {
    try { var d = JSON.parse(storage.getItem(bestKey(meId)) || 'null'); if (d && typeof d === 'object' && d.v === 1) return d; } catch (e) {}
    return { v: 1, best: {}, prefs: {} };
  }
  function writeStore(storage, meId, d) { try { storage.setItem(bestKey(meId), JSON.stringify(d)); } catch (e) {} }
  function readBest(storage, meId, level) {
    var b = readStore(storage, meId).best[level];
    return b && typeof b.score === 'number' && typeof b.n === 'number' ? b : null;
  }
  /** Saves a finished game's score if it is the best: { best, record } (record: a new best). */
  function saveBest(storage, meId, level, score, n) {
    var d = readStore(storage, meId), b = d.best[level];
    var better = !b || score / n > b.score / b.n || (score / n === b.score / b.n && score > b.score);
    if (better) { d.best[level] = { score: score, n: n }; writeStore(storage, meId, d); }
    return { best: better ? { score: score, n: n } : b, record: better && score > 0 };
  }
  function readPrefs(storage, meId) { var p = readStore(storage, meId).prefs; return p && typeof p === 'object' ? p : {}; }
  function savePrefs(storage, meId, prefs) { var d = readStore(storage, meId); d.prefs = prefs; writeStore(storage, meId, d); }

  // The table: teams take turns; a right answer is a point for the team whose turn it is.
  function newTable(names) {
    var teams = (names || []).slice(0, 4).map(function (n, i) { n = String(n == null ? '' : n).replace(/\s+/g, ' ').trim().slice(0, 24); return { name: n || ('Equipo ' + (i + 1)), score: 0 }; });
    while (teams.length < 2) teams.push({ name: 'Equipo ' + (teams.length + 1), score: 0 });
    return { teams: teams, turn: 0 };
  }
  function scoreTable(t, correct) {
    var teams = t.teams.map(function (x, i) { return { name: x.name, score: x.score + (correct && i === t.turn ? 1 : 0) }; });
    return { teams: teams, turn: (t.turn + 1) % teams.length };
  }
  function winners(t) {
    var top = Math.max.apply(null, t.teams.map(function (x) { return x.score; }));
    return t.teams.filter(function (x) { return x.score === top; });
  }

  var api = {
    KINDS: KINDS, LEVELS: LEVELS, KIND_WORDS: KIND_WORDS, TERMS: TERMS,
    prepare: prepare, subjects: subjects, question: question, round: round, counts: counts,
    parseId: parseId, publicQ: publicQ, answer: answer,
    fold: fold, words: words, sensitive: sensitive, sureYear: sureYear, km: km, isArea: isArea, holds: holds, termOf: termOf, rngOf: rngOf,
    bestKey: bestKey, readBest: readBest, saveBest: saveBest, readPrefs: readPrefs, savePrefs: savePrefs,
    newTable: newTable, scoreTable: scoreTable, winners: winners
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FamiliaTrivia = api;
})(typeof window !== 'undefined' ? window : this);
