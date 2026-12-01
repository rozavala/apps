/* ================================================================
   ÁRBOL FAMILIAR — who is who (js/arbol-kin.js)

   Pure functions over the stored tree (see arbol-store.js): no DOM, no
   storage, so the tests can check every kinship term.

   index(store)                       -> idx (parents, children, spouses of everyone)
   pedigree(idx, id, gens)            -> rows of 1, 2, 4, 8... slots (null = unknown)
   relate(idx, a, b[, rt])            -> what a is to b: { kind, key, up, down, k, r, half, common, route, also }
   route(idx, a, b)                   -> the shortest way from a to b through parent, child and
                                         spouse links: { ids:[a, ..., b], steps:['up'|'down'|'sp', ...] }
   reverse(rt)                        -> the same route read from b to a
   term(rel, lang, sex)               -> 'abuela', 'primo hermano', 'great-grandfather'...
   phrase(rel, lang, sex, who)        -> the words for a sentence: 'tu abuela', 'la esposa del primo de tu madre',
                                         'your mother’s cousin’s wife' (who: { you:true } or { name:'Ana' })
   path(idx, a, b, rel)               -> the people between them, up through the common ancestor

   "What a is to b" reads: relate(idx, grandmaId, kidId) is a 'grandparent', and
   term() of it is 'abuela' (so: "Rosa es la abuela de Ana").
   Counting: up = generations from a to the nearest shared ancestor,
   down = generations from b to that ancestor. a = grandmother of b is up 0, down 2.

   Which name wins, when two people are linked in more than one way:
     1. husband and wife (or former) is said as that, even if they are also distant cousins;
     2. a blood relation, unless a link through marriages is much shorter (a sister's
        husband who is also a 6th cousin is first a brother-in-law: rel.also keeps the cousin);
     3. a link through marriages, named from its pieces: suegra, cuñado, concuñado,
        consuegro, hermanastro, or a chain ('the wife of your mother's cousin');
     4. 'far': linked, but by too many pieces for a name (the route still shows the way);
     5. 'none': not linked at all in this tree.
   Speed: blood() walks each one's ancestors once (each person at most once, so a
   pedigree that folds back on itself is no slower), and route() is a breadth-first
   search from both ends at once; a 20,000-person tree answers in milliseconds.
   ================================================================ */
(function(root) {
  'use strict';

  var MAXGEN = 40;          // generations walked up (a person is visited once, however many routes lead there)
  var MAXSTEPS = 60;        // the longest route looked for
  var MAXSEGS = 4;          // the most pieces a chain is named with

  // ---------------------------------------------------------------
  // Index
  // ---------------------------------------------------------------
  function index(store) {
    var P = store.P || {}, F = store.F || {}, par = {}, kids = {}, sp = {}, ex = {}, id, fid, f;
    for (id in P) { par[id] = []; kids[id] = []; sp[id] = []; ex[id] = []; }
    function add(map, id, v) { if (map[id] && v && map[id].indexOf(v) < 0) map[id].push(v); }
    for (id in P) {
      (P[id].fc || []).forEach(function(x) {
        var fm = F[x.split('|')[0]];
        if (!fm) return;
        [fm.h, fm.w].forEach(function(pp) { if (pp && P[pp] && !P[pp].gone && pp !== id) add(par, id, pp); });
      });
    }
    for (fid in F) {
      f = F[fid];
      (f.c || []).forEach(function(c) {
        [f.h, f.w].forEach(function(pp) { if (pp && P[pp] && P[c] && pp !== c) add(kids, pp, c); });
      });
      if (f.h && f.w && P[f.h] && P[f.w] && f.h !== f.w) {
        // a divorced or annulled marriage makes them "former" spouses, not relatives by marriage
        var gone = (f.e || []).some(function(e) { return e[0] === 'DIV' || e[0] === 'ANUL'; });
        if (gone) { add(ex, f.h, f.w); add(ex, f.w, f.h); } else { add(sp, f.h, f.w); add(sp, f.w, f.h); }
      }
    }
    return { P: P, F: F, par: par, kids: kids, sp: sp, ex: ex };
  }

  // The family a person grew up in first: a birth family before an adoptive one
  function primaryFamily(idx, id) {
    var p = idx.P[id], best = null, i, parts, fm;
    if (!p) return null;
    for (i = 0; i < (p.fc || []).length; i++) {
      parts = p.fc[i].split('|');
      fm = idx.F[parts[0]];
      if (!fm) continue;
      if (!parts[1] || parts[1] === 'birth') return fm;
      if (!best) best = fm;
    }
    return best;
  }

  function parentsOf(idx, id) {
    var fm = primaryFamily(idx, id), out = [];
    if (!fm) return [null, null];
    out = [fm.h && idx.P[fm.h] && !idx.P[fm.h].gone && fm.h !== id ? fm.h : null,
           fm.w && idx.P[fm.w] && !idx.P[fm.w].gone && fm.w !== id ? fm.w : null];
    return out;
  }

  function pedigree(idx, id, gens) {
    var rows = [[id]], g, row, next, i, pp;
    for (g = 1; g <= gens; g++) {
      row = rows[g - 1]; next = [];
      for (i = 0; i < row.length; i++) {
        pp = row[i] ? parentsOf(idx, row[i]) : [null, null];
        next.push(pp[0], pp[1]);
      }
      rows.push(next);
    }
    return rows;
  }

  function siblings(idx, id) {
    var out = [], seen = {};
    seen[id] = 1;
    (idx.par[id] || []).forEach(function(pp) {
      (idx.kids[pp] || []).forEach(function(c) { if (!seen[c]) { seen[c] = 1; out.push(c); } });
    });
    return out;
  }

  // Ancestors of id with their distance: { <id>: n }, id itself at 0
  function up(idx, id, maxGen) {
    var dist = {}, queue = [id], i, cur, ps;
    dist[id] = 0;
    for (i = 0; i < queue.length; i++) {
      cur = queue[i];
      if (dist[cur] >= (maxGen || MAXGEN)) continue;
      ps = idx.par[cur] || [];
      ps.forEach(function(pp) { if (dist[pp] == null) { dist[pp] = dist[cur] + 1; queue.push(pp); } });
    }
    return dist;
  }

  // Chain from id up to ancestor (inclusive), nearest route
  function chain(idx, id, anc) {
    var prev = {}, queue = [id], i, cur, found = id === anc;
    prev[id] = null;
    for (i = 0; i < queue.length && !found; i++) {
      cur = queue[i];
      (idx.par[cur] || []).forEach(function(pp) {
        if (prev[pp] === undefined) { prev[pp] = cur; queue.push(pp); if (pp === anc) found = true; }
      });
    }
    if (!found) return [];
    var out = [], c = anc;
    while (c != null) { out.unshift(c); c = prev[c]; }
    return out;
  }

  // ---------------------------------------------------------------
  // Relationship
  // ---------------------------------------------------------------
  function classify(rel, da, db) {
    if (da === 0) { rel.key = 'anc'; rel.n = db; }
    else if (db === 0) { rel.key = 'desc'; rel.n = da; }
    else if (da === 1 && db === 1) rel.key = 'sib';
    else if (da === 1) { rel.key = 'uncle'; rel.n = db - 2; }
    else if (db === 1) { rel.key = 'nibling'; rel.n = da - 2; }
    else { rel.key = 'cousin'; rel.k = Math.min(da, db) - 1; rel.r = Math.abs(da - db); }
    return rel;
  }

  function blood(idx, a, b, A) {
    if (a === b) return { kind: 'self', key: 'self', up: 0, down: 0 };
    A = A || up(idx, a);
    var B = up(idx, b), best = null, id, s, common = [];
    for (id in A) {
      if (B[id] == null) continue;
      s = A[id] + B[id];
      if (!best || s < best.s || (s === best.s && Math.max(A[id], B[id]) < Math.max(best.da, best.db))) best = { s: s, da: A[id], db: B[id] };
    }
    if (!best) return null;
    for (id in A) if (B[id] != null && A[id] === best.da && B[id] === best.db) common.push(id);
    var da = best.da, db = best.db, rel = { kind: 'blood', up: da, down: db, common: common, half: false };
    classify(rel, da, db);
    if (rel.key === 'sib') {
      // half only when both are known to have two parents and they differ in one
      var pa = (idx.par[a] || []), pb = (idx.par[b] || []);
      if (pa.length >= 2 && pb.length >= 2 && common.length === 1) rel.half = true;
    }
    return rel;
  }

  // ---------------------------------------------------------------
  // Route: the shortest way through parent, child and spouse links
  // ---------------------------------------------------------------
  // steps[i] says what ids[i + 1] is to ids[i]: 'up' its parent, 'down' its child, 'sp' its spouse.
  // Former spouses are not a link (a divorce ends the "by marriage" relation).
  var FLIP = { up: 'down', down: 'up', sp: 'sp' };
  function links(idx, x, fn) {
    var i, l;
    for (l = idx.par[x] || [], i = 0; i < l.length; i++) fn(l[i], 'up');
    for (l = idx.sp[x] || [], i = 0; i < l.length; i++) fn(l[i], 'sp');
    for (l = idx.kids[x] || [], i = 0; i < l.length; i++) fn(l[i], 'down');
  }
  function route(idx, a, b, maxSteps) {
    if (!idx.P[a] || !idx.P[b]) return null;
    if (a === b) return { ids: [a], steps: [] };
    maxSteps = maxSteps || MAXSTEPS;
    // seen[x] = [previous id, step from previous to x, depth]
    var SA = {}, SB = {}, FA = [a], FB = [b], dA = 0, dB = 0, best = null;
    SA[a] = [null, null, 0]; SB[b] = [null, null, 0];
    function grow(F, S, O, d) {
      var next = [], i;
      for (i = 0; i < F.length; i++) {
        (function(x) {
          links(idx, x, function(y, t) {
            if (S[y]) return;
            if (idx.P[y] && idx.P[y].gone) return;
            S[y] = [x, t, d + 1];
            next.push(y);
            if (O[y]) { var len = d + 1 + O[y][2]; if (!best || len < best.len) best = { at: y, len: len }; }
          });
        })(F[i]);
      }
      return next;
    }
    while (FA.length && FB.length && dA + dB < maxSteps) {
      if (FA.length <= FB.length) { FA = grow(FA, SA, SB, dA); dA++; }
      else { FB = grow(FB, SB, SA, dB); dB++; }
      if (best) break;
    }
    if (!best) return null;
    var ids = [], steps = [], x = best.at;
    while (x !== a) { ids.unshift(x); steps.unshift(SA[x][1]); x = SA[x][0]; }
    ids.unshift(a);
    x = best.at;
    while (x !== b) { var pr = SB[x]; ids.push(pr[0]); steps.push(FLIP[pr[1]]); x = pr[0]; }
    return { ids: ids, steps: steps };
  }
  function reverse(rt) {
    if (!rt) return rt;
    return { ids: rt.ids.slice().reverse(), steps: rt.steps.slice().reverse().map(function(t) { return FLIP[t]; }) };
  }

  // Cut a route into pieces: blood (up, then down) and marriages. A route that goes
  // down to a child and up to its other parent is cut at the child.
  function pieces(idx, rt) {
    var out = [], i, cur = null;
    function close(at) { if (cur) { cur.to = at; out.push(cur); cur = null; } }
    for (i = 0; i < rt.steps.length; i++) {
      var t = rt.steps[i], from = rt.ids[i];
      if (t === 'sp') { close(from); out.push({ type: 'sp', from: from, to: rt.ids[i + 1] }); continue; }
      if (t === 'up' && cur && cur.down) close(from);
      if (!cur) cur = { type: 'blood', from: from, up: 0, down: 0 };
      if (t === 'up') cur.up++; else cur.down++;
    }
    close(rt.ids[rt.ids.length - 1]);
    out.forEach(function(p) {
      p.sex = (idx.P[p.from] && idx.P[p.from].z) || '';
      if (p.type === 'sp') { p.rel = { kind: 'spouse', key: 'spouse' }; return; }
      p.rel = blood(idx, p.from, p.to) || classify({ kind: 'blood', up: p.up, down: p.down, common: [], half: false }, p.up, p.down);
    });
    return out;
  }
  function isRel(p, key, n) { return p.type === 'blood' && p.rel.key === key && (n == null || p.rel.n === n); }

  // Name a route that goes through at least one marriage
  function fromRoute(idx, rt) {
    var ps = pieces(idx, rt), n = ps.length;
    if (n === 1) return ps[0].type === 'sp' ? { kind: 'spouse', key: 'spouse', route: rt } : Object.assign({}, ps[0].rel, { route: rt });
    if (n === 2 && ps[0].type === 'sp' && ps[1].type === 'blood') return { kind: 'marriage', via: ps[0].to, side: 'spouse-of-relative', of: ps[1].rel, route: rt };
    if (n === 2 && ps[0].type === 'blood' && ps[1].type === 'sp') return { kind: 'marriage', via: ps[1].from, side: 'relative-of-spouse', of: ps[0].rel, route: rt };
    if (n > MAXSEGS) return { kind: 'far', key: 'far', steps: rt.steps.length, route: rt };
    var rel = { kind: 'chain', key: null, segs: ps, route: rt };
    if (n === 3 && ps[1].type === 'sp') {
      if (ps[0].type === 'sp' || ps[2].type === 'sp') { /* a plain chain */ }
      else if (isRel(ps[0], 'anc', 1) && isRel(ps[2], 'desc', 1)) rel.key = 'coparent';     // the parent of my child's spouse
      else if (isRel(ps[0], 'desc', 1) && isRel(ps[2], 'anc', 1)) rel.key = 'stepsib';      // the child of my parent's spouse
    }
    if (n === 3 && ps[0].type === 'sp' && ps[2].type === 'sp' && isRel(ps[1], 'sib')) rel.key = 'cosib';   // my spouse's sibling's spouse
    return rel;
  }

  function len(rel) { return rel.up + rel.down; }

  // rt: an optional route already found (relate(idx, b, a, reverse(rt)) reads the same way back)
  function relate(idx, a, b, rt) {
    if (!idx.P[a] || !idx.P[b]) return { kind: 'none', key: 'none' };
    if (a === b) return { kind: 'self', key: 'self', up: 0, down: 0 };
    if ((idx.sp[a] || []).indexOf(b) >= 0) return { kind: 'spouse', key: 'spouse', route: { ids: [a, b], steps: ['sp'] } };
    if ((idx.ex[a] || []).indexOf(b) >= 0) return { kind: 'ex', key: 'ex' };
    var bl = blood(idx, a, b);
    if (bl && len(bl) <= 3) return bl;                     // no route can be shorter by more than 2
    if (rt === undefined) rt = route(idx, a, b);
    if (!rt) return bl || { kind: 'none', key: 'none' };
    if (bl && len(bl) <= rt.steps.length + 2) return bl;
    var m = fromRoute(idx, rt);
    if (bl) m.also = bl;
    return m;
  }

  // ---------------------------------------------------------------
  // Words
  // ---------------------------------------------------------------
  // [Spanish m, Spanish f, Spanish neutral, English m, English f, English neutral]
  function T(esm, esf, esn, enm, enf, enn) { return [esm, esf, esn, enm, enf, enn]; }
  function pick(t, lang, sex) {
    var o = lang === 'es' ? 0 : 3;
    return sex === 'M' ? t[o] : sex === 'F' ? t[o + 1] : t[o + 2];
  }

  var ANC = [null,
    T('padre', 'madre', 'padre o madre', 'father', 'mother', 'parent'),
    T('abuelo', 'abuela', 'abuelo/a', 'grandfather', 'grandmother', 'grandparent'),
    T('bisabuelo', 'bisabuela', 'bisabuelo/a', 'great-grandfather', 'great-grandmother', 'great-grandparent'),
    T('tatarabuelo', 'tatarabuela', 'tatarabuelo/a', 'great-great-grandfather', 'great-great-grandmother', 'great-great-grandparent'),
    T('trastatarabuelo', 'trastatarabuela', 'trastatarabuelo/a', '3rd great-grandfather', '3rd great-grandmother', '3rd great-grandparent')];
  var DESC = [null,
    T('hijo', 'hija', 'hijo/a', 'son', 'daughter', 'child'),
    T('nieto', 'nieta', 'nieto/a', 'grandson', 'granddaughter', 'grandchild'),
    T('bisnieto', 'bisnieta', 'bisnieto/a', 'great-grandson', 'great-granddaughter', 'great-grandchild'),
    T('tataranieto', 'tataranieta', 'tataranieto/a', 'great-great-grandson', 'great-great-granddaughter', 'great-great-grandchild'),
    T('trastataranieto', 'trastataranieta', 'trastataranieto/a', '3rd great-grandson', '3rd great-granddaughter', '3rd great-grandchild')];

  function ordinalEn(n) { var s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); }

  // Spanish ordinals, for "quinto abuelo" (the usual way past trastatarabuelo: bisabuelo is the
  // 2nd abuelo, tatarabuelo the 3rd, trastatarabuelo the 4th, then quinto, sexto...) and "primo cuarto".
  var ORD_ES = [null, 'primer', 'segund', 'tercer', 'cuart', 'quint', 'sext', 'séptim', 'octav', 'noven', 'décim',
    'undécim', 'duodécim', 'decimotercer', 'decimocuart', 'decimoquint', 'decimosext', 'decimoséptim', 'decimoctav', 'decimonoven', 'vigésim'];
  function ordEs(n, sex) {
    var r = ORD_ES[n];
    if (!r) return n + (sex === 'F' ? '.ª' : '.º');
    return r + (sex === 'F' ? 'a' : sex === 'M' ? 'o' : 'o/a');
  }
  function ordEsBefore(n, sex) {     // before the noun: "tercer abuelo", "primer"
    var r = ORD_ES[n];
    if (!r) return n + (sex === 'F' ? '.ª' : '.º');
    if ((r === 'primer' || /tercer$/.test(r)) && sex !== 'F') return sex === 'M' ? r : r + '/a';
    return ordEs(n, sex);
  }

  function ancTerm(n, lang, sex) {
    if (n < ANC.length) return pick(ANC[n], lang, sex);
    var g = n - 2;        // grandparent = 0 greats... 3rd great-grandparent = n 5
    if (lang === 'es') return ordEsBefore(n - 1, sex) + ' ' + (sex === 'M' ? 'abuelo' : sex === 'F' ? 'abuela' : 'abuelo/a');
    return ordinalEn(g) + ' great-' + (sex === 'M' ? 'grandfather' : sex === 'F' ? 'grandmother' : 'grandparent');
  }
  function descTerm(n, lang, sex) {
    if (n < DESC.length) return pick(DESC[n], lang, sex);
    if (lang === 'es') return ordEsBefore(n - 1, sex) + ' ' + (sex === 'M' ? 'nieto' : sex === 'F' ? 'nieta' : 'nieto/a');
    return ordinalEn(n - 2) + ' great-' + (sex === 'M' ? 'grandson' : sex === 'F' ? 'granddaughter' : 'grandchild');
  }

  // a sibling of an ancestor n + 1 generations up: tío, tío abuelo, tío bisabuelo... tío quinto abuelo
  function uncleTerm(n, lang, sex) {
    if (lang === 'es') {
      var base = sex === 'M' ? 'tío' : sex === 'F' ? 'tía' : 'tío/a';
      return n === 0 ? base : base + ' ' + ancTerm(n + 1, 'es', sex);
    }
    var b = sex === 'M' ? 'uncle' : sex === 'F' ? 'aunt' : 'aunt or uncle';
    if (n === 0) return b;
    if (n === 1) return 'great-' + b;
    return (n === 2 ? 'great-great-' : ordinalEn(n) + ' great-') + b;
  }
  // a descendant of a sibling: sobrino, sobrino nieto, sobrino bisnieto...
  function niblingTerm(n, lang, sex) {
    if (lang === 'es') {
      var base = sex === 'M' ? 'sobrino' : sex === 'F' ? 'sobrina' : 'sobrino/a';
      return n === 0 ? base : base + ' ' + descTerm(n + 1, 'es', sex);
    }
    var b = sex === 'M' ? 'nephew' : sex === 'F' ? 'niece' : 'niece or nephew';
    if (n === 0) return b;
    if (n === 1) return 'grand-' + b;
    return (n === 2 ? 'great-grand-' : ordinalEn(n - 1) + ' great-grand-') + b;     // 2nd great-grand-niece: two greats
  }
  function cousinTerm(k, r, lang, sex) {
    var out;
    if (lang === 'es') {
      var pr = sex === 'M' ? 'primo' : sex === 'F' ? 'prima' : 'primo/a';
      var hermano = sex === 'M' ? 'hermano' : sex === 'F' ? 'hermana' : 'hermano/a';
      if (k === 1) out = pr + ' ' + hermano;
      else if (ORD_ES[k]) out = pr + ' ' + ordEs(k, sex);           // primo segundo, prima tercera, primo cuarto
      else out = pr + ' de ' + k + '.º grado';
      if (r) out += ' (' + (r === 1 ? 'una generación de diferencia' : r + ' generaciones de diferencia') + ')';
      return out;
    }
    out = (k === 1 ? '1st' : ordinalEn(k)) + ' cousin';
    if (r) out += ' ' + (r === 1 ? 'once' : r === 2 ? 'twice' : r + ' times') + ' removed';
    return out;
  }

  // 'by marriage' words
  var MARRIAGE = {
    stepparent: T('padrastro', 'madrastra', 'padrastro/madrastra', 'stepfather', 'stepmother', 'stepparent'),
    stepchild: T('hijastro', 'hijastra', 'hijastro/a', 'stepson', 'stepdaughter', 'stepchild'),
    inlawParent: T('suegro', 'suegra', 'suegro/a', 'father-in-law', 'mother-in-law', 'parent-in-law'),
    inlawChild: T('yerno', 'nuera', 'yerno/nuera', 'son-in-law', 'daughter-in-law', 'child-in-law'),
    inlawSib: T('cuñado', 'cuñada', 'cuñado/a', 'brother-in-law', 'sister-in-law', 'brother- or sister-in-law'),
    spouse: T('esposo', 'esposa', 'esposo/a', 'husband', 'wife', 'spouse'),
    ex: T('ex esposo', 'ex esposa', 'ex esposo/a', 'former husband', 'former wife', 'former spouse'),
    cosib: T('concuñado', 'concuñada', 'concuñado/a', 'brother-in-law', 'sister-in-law', 'brother- or sister-in-law'),
    coparent: T('consuegro', 'consuegra', 'consuegro/a', null, null, null),
    stepsib: T('hermanastro', 'hermanastra', 'hermanastro/a', 'stepbrother', 'stepsister', 'stepsibling')
  };

  function blTerm(x, lang, sex) {
    switch (x.key) {
      case 'self': return lang === 'es' ? 'la misma persona' : 'the same person';
      case 'anc': return ancTerm(x.n, lang, sex);
      case 'desc': return descTerm(x.n, lang, sex);
      case 'sib':
        if (lang === 'es') return x.half ? (sex === 'M' ? 'medio hermano' : sex === 'F' ? 'media hermana' : 'medio/a hermano/a') : (sex === 'M' ? 'hermano' : sex === 'F' ? 'hermana' : 'hermano/a');
        return (x.half ? 'half-' : '') + (sex === 'M' ? 'brother' : sex === 'F' ? 'sister' : 'sibling');
      case 'uncle': return uncleTerm(x.n, lang, sex);
      case 'nibling': return niblingTerm(x.n, lang, sex);
      case 'cousin': return cousinTerm(x.k, x.r, lang, sex);
    }
    return '';
  }

  function polit(base, lang, sex) {
    if (lang === 'es') return base + (sex === 'F' ? ' política' : sex === 'M' ? ' político' : ' político/a');
    return base + ' by marriage';
  }

  // the word for "a is ___ of b" (sex is a's: 'M' | 'F' | '')
  function term(rel, lang, sex) {
    lang = lang === 'es' ? 'es' : 'en';
    if (!rel) return '';
    if (rel.kind === 'blood' || rel.kind === 'self') return blTerm(rel, lang, sex);
    if (rel.kind === 'spouse') return pick(MARRIAGE.spouse, lang, sex);
    if (rel.kind === 'ex') return pick(MARRIAGE.ex, lang, sex);
    if (rel.kind === 'marriage') {
      var x = rel.of;
      if (rel.side === 'spouse-of-relative') {
        // a is married to someone who is b's relative
        if (x.key === 'anc' && x.n === 1) return pick(MARRIAGE.stepparent, lang, sex);
        if (x.key === 'desc' && x.n === 1) return pick(MARRIAGE.inlawChild, lang, sex);
        if (x.key === 'sib') return pick(MARRIAGE.inlawSib, lang, sex);
        return polit(blTerm(x, lang, sex), lang, sex);
      }
      // a is a relative of b's spouse
      if (x.key === 'anc' && x.n === 1) return pick(MARRIAGE.inlawParent, lang, sex);
      if (x.key === 'desc' && x.n === 1) return pick(MARRIAGE.stepchild, lang, sex);
      if (x.key === 'sib') return pick(MARRIAGE.inlawSib, lang, sex);
      return polit(blTerm(x, lang, sex), lang, sex);
    }
    if (rel.kind === 'chain') {
      if (rel.key && MARRIAGE[rel.key] && pick(MARRIAGE[rel.key], lang, sex)) return pick(MARRIAGE[rel.key], lang, sex);
      return chainWords(rel, lang, null);
    }
    return '';
  }

  // Spanish articles: "la esposa del primo de la madre"
  function artEs(sex) { return sex === 'M' ? 'el' : sex === 'F' ? 'la' : 'el/la'; }
  function deEs(sex) { return sex === 'M' ? 'del' : sex === 'F' ? 'de la' : 'del/de la'; }

  // A chain read piece by piece. who: null (no owner), { you:true } or { name:'Ana' }.
  //   es: 'esposa del primo de la madre' / 'la esposa del primo de tu madre' / '... de la madre de Ana'
  //   en: 'mother’s cousin’s wife'      / 'your mother’s cousin’s wife'      / 'Ana’s mother’s cousin’s wife'
  function chainWords(rel, lang, who) {
    var segs = rel.segs, words = segs.map(function(p) { return term(p.rel, lang, p.sex); }), i, out;
    if (lang === 'es') {
      out = (who ? artEs(segs[0].sex) + ' ' : '') + words[0];
      for (i = 1; i < words.length; i++) {
        if (i === words.length - 1 && who && who.you) out += ' de tu ' + words[i];
        else out += ' ' + deEs(segs[i].sex) + ' ' + words[i];
      }
      if (who && who.name) out += ' de ' + who.name;
      return out;
    }
    out = words.slice().reverse().join('’s ');
    if (who) out = (who.you ? 'your' : who.name + '’s') + ' ' + out;
    return out;
  }

  // The words that follow "Rosa es" / "Rosa is": 'tu abuela', 'la abuela de Ana', 'your grandmother',
  // 'Ana’s grandmother', 'la esposa del primo de tu madre'. sex is a's; '' when there is no name.
  function phrase(rel, lang, sex, who) {
    lang = lang === 'es' ? 'es' : 'en';
    who = who || { you: true };
    if (!rel || rel.kind === 'none' || rel.kind === 'far' || rel.kind === 'self') return '';
    if (rel.kind === 'chain' && !(rel.key && pick(MARRIAGE[rel.key], lang, sex))) return chainWords(rel, lang, who);
    var t = term(rel, lang, sex);
    if (!t) return '';
    if (lang === 'es') return who.you ? 'tu ' + t : artEs(sex) + ' ' + t + ' de ' + who.name;
    return (who.you ? 'your ' : who.name + '’s ') + t;
  }

  // The two chains for a picture: a up to the shared ancestor, and b up to it.
  function path(idx, a, b, rel) {
    rel = rel || relate(idx, a, b);
    if (rel.kind !== 'blood' || !rel.common || !rel.common.length) return null;
    var anc = rel.common[0];
    return { anc: anc, left: chain(idx, a, anc), right: chain(idx, b, anc) };
  }

  // Everyone who is some blood relation of id (ancestors, descendants and their
  // descendants), nearest first. Used to offer a short list for "How are we related?".
  function nearby(idx, id, limit) {
    var A = up(idx, id, 6), out = [], seen = {}, a, queue, i, cur, depth = {};
    for (a in A) {
      if (a === id) continue;
      queue = [a]; depth[a] = A[a];
      if (!seen[a]) { seen[a] = 1; out.push([a, A[a]]); }
      for (i = 0; i < queue.length; i++) {
        cur = queue[i];
        if (depth[cur] - A[a] >= 3) continue;
        (idx.kids[cur] || []).forEach(function(c) {
          if (!seen[c] && c !== id) { seen[c] = 1; depth[c] = depth[cur] + 1; out.push([c, A[a] + (depth[c] - A[a])]); queue.push(c); }
        });
      }
    }
    out.sort(function(x, y) { return x[1] - y[1]; });
    return out.slice(0, limit || 60).map(function(x) { return x[0]; });
  }

  var api = {
    index: index, pedigree: pedigree, parentsOf: parentsOf, siblings: siblings, up: up, chain: chain,
    relate: relate, term: term, phrase: phrase, path: path, nearby: nearby, primaryFamily: primaryFamily,
    route: route, reverse: reverse, pieces: pieces
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ArbolKin = api;
})(typeof window !== 'undefined' ? window : this);
