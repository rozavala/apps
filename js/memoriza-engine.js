/* ================================================================
   MEMORIZA — the rules, with no page in them (js/memoriza-engine.js)

   - The catalog: every text to learn (built-in packs + a parent's own
     items), as lines of words.
   - Cloze: which words to hide, and the choices for each blank.
   - First letters: "Padre nuestro" → "P____ n______".
   - Spaced repetition: Leitner boxes. Learning a text puts it in box 1,
     due the next day. A good recital when it is due moves it up a box
     (gaps 1, 2, 4, 8, 16 and 32 days); a poor one puts it back in box 1.
     Reciting before it is due changes nothing, so extra practice can't
     skip the schedule.
   - Stars (the same rule as 'memoriza' in APP_STAR_CONFIGS, js/auth.js).

   A kid's blob (zs_memoriza_<kid>), fields only ever added:
     { v:1,
       it: { '<itemId>': { st: steps done 0..4, box: 0..6, due: day,
                           ok: good reviews, miss: poor ones,
                           seen: last day, ver: 'YYYY-MM-DD' } },
       custom: [ { id, title, by, lang, text, added } ],   // from a parent
       last: 'YYYY-MM-DD' }
   Days are local calendar days (DST-safe day numbers).
   ================================================================ */

var MemorizaEngine = (function (D) {
  'use strict';

  var GAPS = [1, 2, 4, 8, 16, 32];          // days until due, by box 1..6
  var STEPS = 4;                              // listen, fill in, first letters, from memory
  var LIM = { custom: 40, title: 80, by: 80, text: 4000, lines: 80, lineLen: 160 };

  // ── days ────────────────────────────────────────────────────
  function two(n) { return (n < 10 ? '0' : '') + n; }
  function dateKey(d) { d = d || new Date(); return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate()); }
  function dayNum(d) { d = d || new Date(); return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000); }

  // ── words ───────────────────────────────────────────────────
  // For comparing: lower case, no accents, letters and digits only.
  function norm(s) {
    return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/ñ/g, 'n').replace(/[^a-z0-9]/g, '');
  }
  var WORD_RE = /[0-9A-Za-zÀ-ÖØ-öø-ÿĀ-žñÑ]+(?:['’\-][0-9A-Za-zÀ-ÖØ-öø-ÿĀ-žñÑ]+)*/g;

  // A line of plain text → tokens. Each token is a word with what stands
  // before and after it (spaces, punctuation), so the line can be put
  // back together exactly.  { pre, w, post, n (normalised) }
  function tokenizeLine(line) {
    var out = [], m, last = 0;
    WORD_RE.lastIndex = 0;
    while ((m = WORD_RE.exec(line))) {
      out.push({ pre: line.slice(last, m.index), w: m[0], post: '', n: norm(m[0]) });
      last = m.index + m[0].length;
    }
    if (out.length) out[out.length - 1].post = line.slice(last);
    // Punctuation glued after a word belongs to it ("cielo," → post ",").
    for (var i = 0; i < out.length - 1; i++) {
      var nx = out[i + 1], p = nx.pre, sp = p.search(/\s/);
      if (sp > 0) { out[i].post = p.slice(0, sp); nx.pre = p.slice(sp); }
      else if (sp < 0 && p) { out[i].post = p; nx.pre = ''; }
    }
    return out;
  }

  // Text → lines: { text, toks, stanza (true for the first line of a
  // stanza after the first), ans (index of the answer token, for tables
  // and capitals), say (what read-aloud says, when not the text) }.
  function linesOf(text) {
    var raw = String(text || '').replace(/\r\n?/g, '\n').split('\n'), lines = [], gap = false;
    raw.forEach(function (l) {
      l = l.replace(/\s+$/, '');
      if (!l.trim()) { gap = lines.length > 0; return; }
      var toks = tokenizeLine(l);
      if (!toks.length) return;
      lines.push({ text: l, toks: toks, stanza: gap });
      gap = false;
    });
    return lines;
  }

  // Words worth hiding: long enough to matter (or a number).
  function keyWord(t) { return /^\d+$/.test(t.n) || t.n.length >= 3; }

  // ── seeded randomness ───────────────────────────────────────
  function rng(seed) {
    var s = (seed >>> 0) || 1;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      var t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function shuffle(a, r) {
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)), x = a[i]; a[i] = a[j]; a[j] = x; }
    return a;
  }
  function hashStr(s) {
    var h = 5381;
    for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    return h >>> 0;
  }

  // ── cloze ───────────────────────────────────────────────────
  // Which words to hide. level 1: about a quarter of the key words,
  // level 2: about half, level 3: all of them. Every line gets at least
  // one blank (when it has a key word); `perLine` caps blanks per line
  // (the youngest get one). Lines with an answer token (tables,
  // capitals) hide exactly that token.
  // Returns [{ li, ti }] in reading order.
  var RATIO = { 1: 0.25, 2: 0.5, 3: 1 };
  function clozePick(lines, level, seed, perLine) {
    var r = rng(seed), out = [], ratio = RATIO[level] || 0.25;
    lines.forEach(function (ln, li) {
      if (ln.ans != null) { out.push({ li: li, ti: ln.ans }); return; }
      var keys = [];
      ln.toks.forEach(function (t, ti) { if (keyWord(t)) keys.push(ti); });
      if (!keys.length) return;
      var n = Math.max(1, Math.round(keys.length * ratio));
      if (perLine) n = Math.min(n, perLine);
      shuffle(keys, r).slice(0, n).sort(function (a, b) { return a - b; })
        .forEach(function (ti) { out.push({ li: li, ti: ti }); });
    });
    return out;
  }

  // Choices for one blank: the right word plus `n - 1` other words from
  // the same text (different when compared without accents), closest in
  // length first, then shuffled. Numbers get nearby numbers.
  function choicesFor(lines, li, ti, n, seed) {
    var r = rng(seed), right = lines[li].toks[ti], want = right.n;
    var out = [right.w];
    if (/^\d+$/.test(want)) {
      var v = +want, cand = [v + 1, v - 1, v + 2, v - 2, v + 10, v - 10, v + 5, v - 5].filter(function (x) { return x > 0 && x !== v; });
      // Other answers in the same table are the best wrong choices.
      var others = [];
      lines.forEach(function (ln) { if (ln.ans != null) { var t = ln.toks[ln.ans]; if (t.n !== want && /^\d+$/.test(t.n)) others.push(+t.n); } });
      others.sort(function (a, b) { return Math.abs(a - v) - Math.abs(b - v); });
      var pool = others.slice(0, 4).concat(cand), seen = {}; seen[v] = 1;
      shuffle(pool.slice(0, 6), r).forEach(function (x) { if (out.length < n && !seen[x]) { seen[x] = 1; out.push(String(x)); } });
    } else {
      var seenW = {}; seenW[want] = 1;
      var words = [];
      lines.forEach(function (ln, lj) {
        if (ln.ans != null) { var t = ln.toks[ln.ans]; if (!seenW[t.n]) { seenW[t.n] = 1; words.push(t.w); } return; }
        ln.toks.forEach(function (t) { if (keyWord(t) && !seenW[t.n]) { seenW[t.n] = 1; words.push(t.w); } });
      });
      shuffle(words, r);
      words.sort(function (a, b) { return Math.abs(a.length - right.w.length) - Math.abs(b.length - right.w.length); });
      words.slice(0, n - 1).forEach(function (w) { out.push(w); });
    }
    return shuffle(out, r);
  }

  // "Padre" → "P____", "Buenos Aires" → "B_____ A____". Numbers show
  // their first digit. Spaces, hyphens and apostrophes stay.
  function initial(w) {
    var chars = Array.from(String(w)), first = true;
    return chars.map(function (c) {
      if (/[\s\-'’]/.test(c)) { first = true; return c; }
      if (first) { first = false; return c; }
      return '_';
    }).join('');
  }
  function firstLetter(w) { return norm(Array.from(String(w))[0]); }
  // Does the typed key match the word's first letter (no accents, any case)?
  function letterMatches(key, w) { return !!key && norm(key).charAt(0) === firstLetter(w); }
  // A typed word against the right one (no accents, any case, punctuation ignored).
  function wordMatches(typed, w) { return norm(typed) === norm(w); }

  // ── the catalog ─────────────────────────────────────────────
  // An item: { id, pack, lang ('es'|'en'|null for both), tier, title,
  //   by, ref, src, pair, lines(lang) → lines, say(lang, li) }.
  function textItem(x, pack) {
    var cache = null;
    return {
      id: x.id, pack: pack, lang: x.lang, tier: x.tier | 0, title: x.title, by: x.by || '', year: x.year || 0, era: x.era || null,
      ref: x.ref || '', src: x.src || '', pair: x.pair || '', custom: !!x.custom, added: x.added || '',
      lines: function () { return cache || (cache = linesOf(x.text)); }
    };
  }

  var NUM_WORDS = null;
  function tableItem(n) {
    var cache = {};
    return {
      id: 'tt-' + n, pack: 'tables', lang: null, tier: D.TABLE_TIER[n] | 0, num: n,
      title: '', by: '', ref: '',
      titleFor: function (lang) { return lang === 'en' ? n + ' times table' : 'Tabla del ' + n; },
      lines: function (lang) {
        lang = lang === 'en' ? 'en' : 'es';
        if (cache[lang]) return cache[lang];
        var out = [];
        for (var k = 1; k <= 10; k++) {
          var text = n + ' × ' + k + ' = ' + n * k, toks = tokenizeLine(text);
          out.push({ text: text, toks: toks, stanza: k === 6, ans: toks.length - 1,
            say: lang === 'en' ? n + ' times ' + k + ' is ' + n * k : n + ' por ' + k + ', ' + n * k });
        }
        return (cache[lang] = out);
      }
    };
  }

  // Capitals: one line per country, "Chile — Santiago"; the capital is
  // the answer (one token, even when it is two words).
  function capitalItem(g, part, countries) {
    var cache = {};
    return {
      id: 'cap-' + g.id + (part ? '-' + (part + 1) : ''), pack: 'capitals', lang: null, tier: g.tier | 0,
      title: '', by: '', ref: '', group: g.id, part: part,
      titleFor: function (lang) { return (lang === 'en' ? g.t[1] : g.t[0]) + (part != null && g.parts > 1 ? ' ' + (part + 1) : ''); },
      lines: function (lang) {
        lang = lang === 'en' ? 'en' : 'es';
        if (cache[lang]) return cache[lang];
        return (cache[lang] = countries.map(function (c) {
          var name = lang === 'en' ? c.name : (c.nameEs || c.name), cap = lang === 'en' ? c.capital : (c.capitalEs || c.capital);
          var head = tokenizeLine(name);
          var capTok = { pre: ' — ', w: cap, post: '', n: norm(cap) };
          return { text: name + ' — ' + cap, toks: head.concat([capTok]), stanza: false, ans: head.length,
            say: name + ': ' + cap, country: c.iso2 };
        }));
      }
    };
  }

  function capitalItems(atlas) {
    if (!atlas || !atlas.length) return [];
    var out = [];
    D.CAPITAL_GROUPS.forEach(function (g) {
      var list = atlas.filter(function (c) { return c && c.capital && g.sub.indexOf(c.subregion) >= 0; })
        .sort(function (a, b) { return a.name < b.name ? -1 : a.name > b.name ? 1 : 0; });
      if (!list.length) return;
      var parts = Math.ceil(list.length / 8), size = Math.ceil(list.length / parts);
      var gg = { id: g.id, t: g.t, tier: g.tier, parts: parts };
      for (var p = 0; p < parts; p++) out.push(capitalItem(gg, parts > 1 ? p : null, list.slice(p * size, (p + 1) * size)));
    });
    return out;
  }

  // A parent's own text, cleaned: plain text only, bounded sizes.
  function cleanCustom(x) {
    if (!x || typeof x !== 'object') return null;
    var txt = function (v, max) { return v == null ? '' : String(v).replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').slice(0, max); };
    var title = txt(x.title, LIM.title).replace(/\s+/g, ' ').trim();
    var lines = txt(x.text, LIM.text).replace(/\r\n?/g, '\n').split('\n')
      .map(function (l) { return l.replace(/[\t ]+/g, ' ').trim().slice(0, LIM.lineLen); });
    // Keep single blank lines (stanza breaks); drop the rest.
    var kept = [];
    lines.forEach(function (l) { if (l || (kept.length && kept[kept.length - 1])) kept.push(l); });
    while (kept.length && !kept[kept.length - 1]) kept.pop();
    var nonEmpty = 0; kept = kept.filter(function (l) { if (l) nonEmpty++; return nonEmpty <= LIM.lines; });
    var text = kept.join('\n');
    if (!title || !linesOf(text).length) return null;
    var id = txt(x.id, 40).replace(/[^A-Za-z0-9_-]/g, '');
    if (!/^cu-/.test(id)) id = 'cu-' + (id || hashStr(title + '|' + text).toString(36));
    return { id: id, title: title, by: txt(x.by, LIM.by).replace(/\s+/g, ' ').trim(), lang: x.lang === 'en' ? 'en' : 'es',
      text: text, added: /^\d{4}-\d{2}-\d{2}$/.test(x.added) ? x.added : '' };
  }

  // Every item, built-in first, then the kid's own (parent-added) ones.
  function catalog(data, atlas) {
    var out = [];
    D.PRAYERS.forEach(function (x) { out.push(textItem(x, 'prayers')); });
    D.POEMS.forEach(function (x) { out.push(textItem(x, 'poems')); });
    D.VERSES.forEach(function (x) { out.push(textItem(x, 'bible')); });
    D.TABLES.forEach(function (n) { out.push(tableItem(n)); });
    capitalItems(atlas).forEach(function (x) { out.push(x); });
    ((data && data.custom) || []).forEach(function (c) {
      var cc = cleanCustom(c);
      if (cc) { cc.custom = true; cc.tier = 0; out.push(textItem(cc, 'custom')); }
    });
    return out;
  }

  // Items a kid with this language setting sees ('both' sees both).
  function forLang(items, lang) {
    return items.filter(function (it) { return !it.lang || lang === 'both' || it.lang === lang; });
  }
  // The language to show an item in: its own, or the kid's (es for 'both').
  function itemLang(it, kidLang) { return it.lang || (kidLang === 'en' ? 'en' : 'es'); }
  function titleOf(it, lang) { return it.titleFor ? it.titleFor(itemLang(it, lang)) : it.title; }
  function wordCount(lines) { return lines.reduce(function (n, l) { return n + l.toks.length; }, 0); }

  // ── a kid's record ──────────────────────────────────────────
  function obj(x) { return x && typeof x === 'object' && !Array.isArray(x) ? x : {}; }
  function migrate(raw) {
    var d = obj(raw);
    d.v = 1;
    d.it = obj(d.it);
    Object.keys(d.it).forEach(function (k) {
      var r = d.it[k];
      if (!r || typeof r !== 'object' || Array.isArray(r)) { d.it[k] = {}; r = d.it[k]; }
      r.st = Math.max(0, Math.min(STEPS, r.st | 0));
      r.box = Math.max(0, Math.min(GAPS.length, r.box | 0));
      if (r.box && typeof r.due !== 'number') r.due = 0;
    });
    // Keep every custom item a parent added; only skip unusable ones on screen.
    if (!Array.isArray(d.custom)) d.custom = [];
    return d;
  }
  function rec(data, id) { var r = data.it[id]; if (!r) r = data.it[id] = { st: 0, box: 0 }; return r; }

  // A step (1..4) finished well. Finishing step 4 (from memory) learns
  // the item: box 1, due tomorrow. Returns true when it was just learned.
  function stepDone(data, id, step, day) {
    var r = rec(data, id), learned = false;
    r.st = Math.max(r.st | 0, Math.min(STEPS, step));
    r.seen = day;
    if (step >= STEPS && !(r.box > 0)) { r.box = 1; r.due = day + GAPS[0]; learned = true; }
    return learned;
  }
  function learned(r) { return !!r && (r.box | 0) > 0; }
  function isDue(r, day) { return learned(r) && (r.due | 0) <= day; }

  // A recital of a learned item. good: up a box when due (nothing when
  // early); poor: back to box 1, due tomorrow.
  function review(data, id, good, day) {
    var r = rec(data, id), was = r.box | 0;
    r.seen = day;
    if (!learned(r)) return { was: 0, now: 0, early: false };
    if (!good) {
      r.miss = (r.miss | 0) + 1; r.box = 1; r.due = day + GAPS[0];
      return { was: was, now: 1, early: false };
    }
    if ((r.due | 0) > day) return { was: was, now: was, early: true };
    r.ok = (r.ok | 0) + 1;
    r.box = Math.min(GAPS.length, was + 1);
    r.due = day + GAPS[r.box - 1];
    return { was: was, now: r.box, early: false };
  }

  // A parent heard the kid recite it. Counts as learned too.
  function verify(data, id, day, dkey) {
    var r = rec(data, id);
    r.ver = dkey;
    r.st = STEPS;
    if (!learned(r)) { r.box = 1; r.due = day + GAPS[0]; }
    r.seen = day;
    return r;
  }

  // Due items, the longest-waiting first, then the lowest box.
  function dueIds(data, day, ids) {
    var ok = ids ? {} : null;
    if (ids) ids.forEach(function (i) { ok[i] = 1; });
    return Object.keys(data.it).filter(function (k) { return (!ok || ok[k]) && isDue(data.it[k], day); })
      .sort(function (a, b) { var A = data.it[a], B = data.it[b]; return (A.due - B.due) || (A.box - B.box) || (a < b ? -1 : 1); });
  }

  // ── stars ───────────────────────────────────────────────────
  // Per item, at most 3: learned it (1), kept it to box 4 — remembered
  // after 1, 2 and 4 days (1), and a parent heard it recited (1).
  function itemStars(r) {
    if (!r || typeof r !== 'object') return 0;
    return ((r.box | 0) > 0 ? 1 : 0) + ((r.box | 0) >= 4 ? 1 : 0) + (r.ver ? 1 : 0);
  }
  function stars(data) {
    var it = obj(data && data.it), n = 0;
    for (var k in it) n += itemStars(it[k]);
    return n;
  }
  function status(r, day) {
    if (!r || !(r.box > 0)) return (r && r.st > 0) ? 'learning' : 'new';
    if (r.due <= day) return 'due';
    return r.box >= 4 ? 'strong' : 'learned';
  }

  // ── Repaso del día (js/review.js) ───────────────────────────
  // One review item per missed line: the line with the missed word as a
  // blank, the word as the answer and three other words of the text.
  function reviewId(itemId, lang, li) { return 'memoriza:' + itemId + '.' + (lang || 'x') + '.' + li; }
  function reviewItem(it, lang, lines, li, ti, seed) {
    var ln = lines[li], t = ln.toks[ti];
    if (!t) return null;
    var blanked = ln.toks.map(function (x, j) { return x.pre + (j === ti ? '____' : x.w) + x.post; }).join('');
    var title = titleOf(it, lang);
    return {
      app: 'memoriza', id: reviewId(it.id, lang, li),
      prompt: title + ': «' + blanked.trim() + '»',
      answer: t.w,
      choices: choicesFor(lines, li, ti, 4, seed)
    };
  }
  // The word to ask about when a whole line was missed: the answer of a
  // table or capital line, else its longest key word.
  function lineKeyToken(ln) {
    if (ln.ans != null) return ln.ans;
    var best = -1;
    ln.toks.forEach(function (t, ti) { if (keyWord(t) && (best < 0 || t.n.length > ln.toks[best].n.length)) best = ti; });
    return best < 0 ? 0 : best;
  }

  return {
    GAPS: GAPS, STEPS: STEPS, LIM: LIM,
    dateKey: dateKey, dayNum: dayNum, norm: norm, tokenizeLine: tokenizeLine, linesOf: linesOf, keyWord: keyWord,
    rng: rng, hashStr: hashStr, clozePick: clozePick, choicesFor: choicesFor,
    initial: initial, firstLetter: firstLetter, letterMatches: letterMatches, wordMatches: wordMatches,
    catalog: catalog, capitalItems: capitalItems, cleanCustom: cleanCustom, forLang: forLang, itemLang: itemLang, titleOf: titleOf, wordCount: wordCount,
    migrate: migrate, stepDone: stepDone, learned: learned, isDue: isDue, review: review, verify: verify, dueIds: dueIds,
    itemStars: itemStars, stars: stars, status: status,
    reviewId: reviewId, reviewItem: reviewItem, lineKeyToken: lineKeyToken
  };
})(typeof MemorizaData !== 'undefined' ? MemorizaData : require('./memoriza-data.js'));

if (typeof module !== 'undefined' && module.exports) module.exports = MemorizaEngine;
