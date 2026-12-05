/* ================================================================
   ÁRBOL FAMILIAR — the relatives around you (js/arbol-desc.js)

   The Tree tab's "Familia / Relatives" view: a descendant chart from one
   ancestor couple down, so a reader sees their brothers and sisters, aunts
   and uncles, cousins and their children. Pure functions over the stored
   tree's index (ArbolKin.index): no DOM, no storage, so the tests can check
   the chart and its layout.

   starts(idx, id, level)       -> the couples `level` generations above id
                                   (1 parents, 2 grandparents, 3 great-grandparents),
                                   father's side first: [{ fid, h, w, via }]
   build(idx, fid, o)           -> the chart from family fid down:
                                   { top, nodes, count, cut, rootNode }
                                   o: { gens (generations below the couple, 1..4),
                                        root (the reader: relations are told from them),
                                        max (blood relatives drawn, at most) }
   layout(chart, d)             -> where every card goes:
                                   { cards:[{ id, x, y, blood, me, dup, ex, rel, depth }],
                                     conn:[svg path d], rings:[{ x, y }], w, h,
                                     rootAt, topAt (the centres of the reader's card and of the couple) }
                                   d: { w, h (card size), sg (gap beside a spouse),
                                        gx (gap between families), gy (between generations) }

   A node is one blood relative with their spouses beside them, and the
   children of each marriage below it:
     { cards:[{ id, blood }], self, fams:[{ fid, a, b, kids:[node] }], depth, up, upFam }
   a and b are card indexes: a the blood relative, b the spouse (null when the
   other parent is not known). The top node is the couple itself, both of them
   blood relatives, each with their other marriages on their own side:
     [his other wives] him ═ her [her other husbands]
   One spouse beside a person goes on the right; a second on the left; more
   (rare) on the right after those, with the marriage drawn as an arc.

   Layout: a tidy tree in which every subtree is as wide as its widest row
   (its cards, or its children's subtrees side by side), so cards never
   overlap and a family of 160 stays a few screens wide, not a pedigree's
   2^n. Relations ("prima", "tío", "sobrina") come from the chart's own
   lines, not a search of the whole tree, so 160 labels cost nothing; the
   words are ArbolKin.term()'s.

   Bad data never loops: each blood relative is expanded once (a person who
   is reached a second time, by a second line of descent, is drawn again as a
   plain card), a person who is their own child is dropped, and the chart
   stops at `max` blood relatives (cut: true).
   ================================================================ */
(function(root) {
  'use strict';

  var MAXGEN = 4, MAXPEOPLE = 400;

  function alive(idx, id) { return !!(id && idx.P[id] && !idx.P[id].gone); }

  // The family a person was born into, by id (a birth family before an adoptive one; js/arbol-kin.js primaryFamily)
  function primaryFid(idx, id) {
    var p = idx.P[id], best = null, i, parts;
    if (!p) return null;
    for (i = 0; i < (p.fc || []).length; i++) {
      parts = String(p.fc[i]).split('|');
      if (!idx.F[parts[0]]) continue;
      if (!parts[1] || parts[1] === 'birth') return parts[0];
      if (!best) best = parts[0];
    }
    return best;
  }
  function parentsOf(idx, id) {
    var f = idx.F[primaryFid(idx, id)];
    if (!f) return [null, null];
    return [alive(idx, f.h) && f.h !== id ? f.h : null, alive(idx, f.w) && f.w !== id ? f.w : null];
  }

  // The couples `level` generations up, in pedigree order (father's side first), each family once.
  function starts(idx, id, level) {
    if (!idx || !alive(idx, id) || !(level >= 1)) return [];
    var row = [id], g, i, next, out = [], seen = {};
    for (g = 1; g < level; g++) {
      next = [];
      for (i = 0; i < row.length; i++) { var pp = row[i] ? parentsOf(idx, row[i]) : [null, null]; next.push(pp[0], pp[1]); }
      row = next;
    }
    for (i = 0; i < row.length; i++) {
      if (!row[i]) continue;
      var fid = primaryFid(idx, row[i]), f = idx.F[fid];
      if (!f || seen[fid]) continue;
      var h = alive(idx, f.h) && f.h !== row[i] ? f.h : null, w = alive(idx, f.w) && f.w !== row[i] && f.w !== h ? f.w : null;
      if (!h && !w) continue;
      seen[fid] = 1;
      out.push({ fid: fid, h: h, w: w, via: row[i] });
    }
    return out;
  }

  // ---------------------------------------------------------------
  // Families and children
  // ---------------------------------------------------------------
  // Families in which id is a husband or wife: their own order (fs) first, then any the index finds.
  function famsOf(idx, id) {
    var map = idx._famsOf;
    if (!map) {
      map = {};
      for (var fid in idx.F) {
        var f = idx.F[fid];
        if (f.h) (map[f.h] || (map[f.h] = [])).push(fid);
        if (f.w && f.w !== f.h) (map[f.w] || (map[f.w] = [])).push(fid);
      }
      // cached on the index (a new one is made whenever the tree changes)
      try { Object.defineProperty(idx, '_famsOf', { value: map, enumerable: false }); } catch (e) { idx._famsOf = map; }
    }
    var out = [], seen = {};
    (idx.P[id].fs || []).concat(map[id] || []).forEach(function(fid) {
      var f = idx.F[fid];
      if (!f || seen[fid] || (f.h !== id && f.w !== id)) return;
      seen[fid] = 1; out.push(fid);
    });
    return out;
  }
  function spouseIn(idx, fid, id) {
    var f = idx.F[fid], s = f.h === id ? f.w : f.h;
    return alive(idx, s) && s !== id ? s : null;
  }
  function ended(f) { return (f.e || []).some(function(e) { return e[0] === 'DIV' || e[0] === 'ANUL'; }); }

  function yearOf(p) {
    var i, e, m;
    for (i = 0; i < (p.e || []).length; i++) {
      e = p.e[i];
      if (e[0] === 'BIRT' || e[0] === 'CHR' || e[0] === 'BAPM') { m = /(\d{3,4})/.exec(String(e[1] || '')); if (m) return +m[1]; }
    }
    return null;
  }
  // Children by birth year; one with no year keeps its place after the sibling before it.
  function kidsOf(idx, fid, not) {
    var f = idx.F[fid], list = [], seen = {}, last = -Infinity;
    (f.c || []).forEach(function(c, i) {
      if (!alive(idx, c) || seen[c] || not.indexOf(c) >= 0) return;
      seen[c] = 1;
      var y = yearOf(idx.P[c]);
      if (y != null) last = y;
      list.push({ id: c, y: y != null ? y : last, i: i });
    });
    list.sort(function(a, b) { return (a.y - b.y) || (a.i - b.i); });
    return list.map(function(k) { return k.id; });
  }

  // ---------------------------------------------------------------
  // The chart
  // ---------------------------------------------------------------
  function anchorPos(f) { return f.b == null ? f.a : Math.abs(f.a - f.b) === 1 ? (f.a + f.b) / 2 : f.b; }

  // A chain of cards for the blood relatives `people` (one, or the top couple) and their marriages.
  function chain(idx, people, depth, up, upFam) {
    var node = { cards: [], self: 0, fams: [], depth: depth, up: up, upFam: upFam, id: people[0] };
    var sides = people.map(function(p) {
      var fams = famsOf(idx, p), sps = [], byFam = [];
      fams.forEach(function(fid) {
        var s = spouseIn(idx, fid, p);
        if (people.length === 2 && s === people[1 - people.indexOf(p)]) s = '=';     // the couple's own family
        byFam.push({ fid: fid, s: s });
        if (s && s !== '=' && sps.indexOf(s) < 0) sps.push(s);
      });
      return { p: p, sps: sps, fams: byFam };
    });
    var cards = node.cards;
    function card(id, blood, f) { cards.push({ id: id, blood: blood, ex: f ? ended(idx.F[f]) : false }); return cards.length - 1; }
    function firstFam(side, s) { for (var i = 0; i < side.fams.length; i++) if (side.fams[i].s === s) return side.fams[i].fid; return null; }
    var at = {};
    if (people.length === 2) {
      var L = sides[0], R = sides[1];
      L.sps.slice().reverse().forEach(function(s) { at['0|' + s] = card(s, false, firstFam(L, s)); });
      var hi = card(L.p, true), wi = card(R.p, true);
      R.sps.forEach(function(s) { at['1|' + s] = card(s, false, firstFam(R, s)); });
      at['0|='] = wi; at['1|='] = hi;
      node.self = hi; node.blood = [hi, wi];
      [[L, hi, 0], [R, wi, 1]].forEach(function(x) {
        x[0].fams.forEach(function(ff) {
          if (x[2] === 1 && ff.s === '=') return;          // the couple's family once, from his side
          node.fams.push({ fid: ff.fid, a: x[1], b: ff.s ? at[x[2] + '|' + ff.s] : null, kids: [] });
        });
      });
    } else {
      var S = sides[0], n = S.sps.length;
      if (n === 0) { node.self = card(S.p, true); }
      else if (n === 1) { node.self = card(S.p, true); at[S.sps[0]] = card(S.sps[0], false, firstFam(S, S.sps[0])); }
      else {
        at[S.sps[0]] = card(S.sps[0], false, firstFam(S, S.sps[0]));
        node.self = card(S.p, true);
        S.sps.slice(1).forEach(function(s) { at[s] = card(s, false, firstFam(S, s)); });
      }
      node.blood = [node.self];
      S.fams.forEach(function(ff) { node.fams.push({ fid: ff.fid, a: node.self, b: ff.s ? at[ff.s] : null, kids: [] }); });
    }
    // left to right by where the children hang from
    node.fams = node.fams.map(function(f, i) { return [f, i]; })
      .sort(function(x, y) { return (anchorPos(x[0]) - anchorPos(y[0])) || (x[1] - y[1]); })
      .map(function(x) { return x[0]; });
    return node;
  }

  function build(idx, fid, o) {
    o = o || {};
    var F0 = idx && idx.F[fid];
    if (!F0) return null;
    var gens = Math.max(0, Math.min(MAXGEN, o.gens == null ? 3 : o.gens | 0)), max = o.max || MAXPEOPLE;
    var h = alive(idx, F0.h) ? F0.h : null, w = alive(idx, F0.w) && F0.w !== h ? F0.w : null;
    if (!h && !w) return null;
    var seen = {}, count = 0, cut = false, nodes = [];
    var top = h && w ? chain(idx, [h, w], 0, null, null) : chain(idx, [h || w], 0, null, null);
    (h && w ? [h, w] : [h || w]).forEach(function(p) { seen[p] = 1; count++; });
    nodes.push(top);
    var queue = [top], qi, node, fi, f, kids, k, kid, child;
    for (qi = 0; qi < queue.length; qi++) {
      node = queue[qi];
      if (node.dup || node.depth >= gens) continue;
      var inChain = node.cards.map(function(c) { return c.id; });
      for (fi = 0; fi < node.fams.length; fi++) {
        f = node.fams[fi];
        kids = kidsOf(idx, f.fid, inChain);
        for (k = 0; k < kids.length; k++) {
          kid = kids[k];
          if (seen[kid]) {
            // a second line of descent to someone already drawn: a plain card, not expanded again
            child = { cards: [{ id: kid, blood: true, dup: true }], self: 0, blood: [0], fams: [], depth: node.depth + 1, up: node, upFam: fi, id: kid, dup: true };
          } else {
            if (count >= max) { cut = true; continue; }
            seen[kid] = 1; count++;
            child = chain(idx, [kid], node.depth + 1, node, fi);
            queue.push(child);
          }
          f.kids.push(child);
          nodes.push(child);
        }
      }
    }
    var chart = { top: top, nodes: nodes, count: count, cut: cut, gens: gens, fid: fid, rootNode: null };
    if (o.root) relations(chart, o.root);
    return chart;
  }

  // ---------------------------------------------------------------
  // Relations to the reader, from the chart's lines
  // ---------------------------------------------------------------
  // What a (da generations below the shared ancestor) is to b (db below it): js/arbol-kin.js classify()
  function classify(da, db) {
    var rel = { kind: 'blood', up: da, down: db };
    if (da === 0 && db === 0) { rel.kind = 'self'; rel.key = 'self'; }
    else if (da === 0) { rel.key = 'anc'; rel.n = db; }
    else if (db === 0) { rel.key = 'desc'; rel.n = da; }
    else if (da === 1 && db === 1) rel.key = 'sib';
    else if (da === 1) { rel.key = 'uncle'; rel.n = db - 2; }
    else if (db === 1) { rel.key = 'nibling'; rel.n = da - 2; }
    else { rel.key = 'cousin'; rel.k = Math.min(da, db) - 1; rel.r = Math.abs(da - db); }
    return rel;
  }
  function line(n) { var out = []; while (n) { out.unshift(n); n = n.up; } return out; }

  function relations(chart, rootId) {
    var R = null, i, j;
    for (i = 0; i < chart.nodes.length && !R; i++) {
      var nd = chart.nodes[i];
      for (j = 0; j < nd.blood.length; j++) if (nd.cards[nd.blood[j]].id === rootId) { R = nd; break; }
    }
    chart.rootNode = R; chart.root = rootId;
    if (!R) return;
    var LR = line(R);
    chart.nodes.forEach(function(n) {
      var LX = line(n), c = 0;
      while (c + 1 < LX.length && c + 1 < LR.length && LX[c + 1] === LR[c + 1]) c++;
      var da = n.depth - c, db = R.depth - c, rel;
      if (n === R) {
        // the reader's own card, and in the top couple (a start one generation up is not offered) the other one
        rel = classify(0, 0);
      } else {
        rel = classify(da, db);
        if (rel.key === 'sib') {
          var lca = LX[c], fx = lca.fams[LX[c + 1].upFam], fr = lca.fams[LR[c + 1].upFam];
          rel.half = fx !== fr && !(fx.a === fr.a && fx.b === fr.b) && fx.b != null && fr.b != null;
        }
      }
      n.blood.forEach(function(bi) { n.cards[bi].rel = rel; });
      if (n === R && n.blood.length === 2) {
        // the reader is one of the top couple: the other is their spouse
        n.blood.forEach(function(bi) { if (n.cards[bi].id !== rootId) n.cards[bi].rel = { kind: 'spouse', key: 'spouse' }; });
      }
      // on the reader's own line: the marriage the reader comes from
      var at = LR.indexOf(n), via = at >= 0 && at + 1 < LR.length ? n.fams[LR[at + 1].upFam] : null;
      n.cards.forEach(function(cd, ci) {
        if (cd.blood) return;
        // a spouse: of the blood relative whose marriage this card is
        var of = null;
        n.fams.forEach(function(f) { if (f.b === ci && of == null) of = n.cards[f.a]; });
        if (!of || !of.rel) return;
        if (via && via.b === ci) { cd.rel = of.rel; cd.line = true; }      // the reader's other parent (grandparent...): an ancestor too
        else if (of.id === rootId) cd.rel = cd.ex ? { kind: 'ex', key: 'ex' } : { kind: 'spouse', key: 'spouse' };
        else if (!cd.ex && of.rel.kind === 'blood') cd.rel = { kind: 'marriage', side: 'spouse-of-relative', of: of.rel };
      });
    });
  }

  // ---------------------------------------------------------------
  // Layout
  // ---------------------------------------------------------------
  function layout(chart, d) {
    d = d || {};
    var W = d.w || 124, H = d.h || 136, SG = d.sg == null ? 28 : d.sg, GX = d.gx == null ? 18 : d.gx, GY = d.gy == null ? 58 : d.gy;
    var cards = [], conn = [], rings = [], maxDepth = 0, rootAt = null, topAt = null;
    if (!chart) return { cards: cards, conn: conn, rings: rings, w: 0, h: 0, rootAt: null, topAt: null };
    function chainW(n) { return n.cards.length * W + (n.cards.length - 1) * SG; }
    function allKids(n) { var out = []; n.fams.forEach(function(f) { out = out.concat(f.kids); }); return out; }
    function width(n) {
      var ks = allKids(n), kw = 0;
      ks.forEach(function(k, i) { kw += width(k) + (i ? GX : 0); });
      n._kw = kw; n._cw = chainW(n);
      n._w = Math.max(n._cw, kw);
      return n._w;
    }
    function place(n, x0) {
      var y = n.depth * (H + GY), cx = x0 + (n._w - n._cw) / 2;
      maxDepth = Math.max(maxDepth, n.depth);
      n._x = []; n._y = y;
      n.cards.forEach(function(c, i) {
        var x = cx + i * (W + SG);
        n._x.push(x);
        var out = { id: c.id, x: x, y: y, blood: !!c.blood || !!c.line, dup: !!c.dup, ex: !!c.ex, rel: c.rel || null, depth: n.depth, me: !!c.blood && c.id === chart.root };
        if (out.me && chart.rootNode === n && !rootAt) rootAt = { x: x + W / 2, y: y + H / 2 };
        cards.push(out);
      });
      // marriages: a line between two cards side by side, with a ring; an arc to one further away
      n.fams.forEach(function(f) {
        if (f.b == null) return;
        var a = Math.min(f.a, f.b), b = Math.max(f.a, f.b), my = y + H / 2;
        if (b - a === 1) {
          var key = a + '-' + b;
          if (n['_m' + key]) return;
          n['_m' + key] = 1;
          conn.push('M' + r1(n._x[a] + W) + ' ' + r1(my) + ' H' + r1(n._x[b]));
          rings.push({ x: r1(n._x[a] + W + SG / 2), y: r1(my) });
        } else {
          var xa = n._x[f.a] + W / 2, xb = n._x[f.b] + W / 2;
          conn.push('M' + r1(xa) + ' ' + y + ' C' + r1(xa) + ' ' + (y - 22) + ' ' + r1(xb) + ' ' + (y - 22) + ' ' + r1(xb) + ' ' + y);
        }
      });
      if (n === chart.top) {
        var bl = n.blood.map(function(i) { return n._x[i]; });
        topAt = { x: (Math.min.apply(null, bl) + Math.max.apply(null, bl) + W) / 2, y: y + H / 2 };
      }
      var kx = x0 + (n._w - n._kw) / 2, withKids = n.fams.filter(function(f) { return f.kids.length; }), fiK = 0;
      n.fams.forEach(function(f) {
        if (!f.kids.length) return;
        var ax, ay;
        if (f.b == null) { ax = n._x[f.a] + W / 2; ay = y + H; }
        else if (Math.abs(f.a - f.b) === 1) { ax = n._x[Math.min(f.a, f.b)] + W + SG / 2; ay = y + H / 2; }
        else { ax = n._x[f.b] + W / 2; ay = y + H; }
        var bus = y + H + GY / 2 + (fiK - (withKids.length - 1) / 2) * 8, lo = ax, hi = ax, drops = '';
        fiK++;
        f.kids.forEach(function(k) {
          place(k, kx);
          kx += k._w + GX;
          var kc = k._x[k.self] + W / 2;
          lo = Math.min(lo, kc); hi = Math.max(hi, kc);
          drops += ' M' + r1(kc) + ' ' + r1(bus) + ' V' + k._y;
        });
        conn.push('M' + r1(ax) + ' ' + r1(ay) + ' V' + r1(bus) + ' M' + r1(lo) + ' ' + r1(bus) + ' H' + r1(hi) + drops);
      });
    }
    width(chart.top);
    place(chart.top, 0);
    return { cards: cards, conn: conn, rings: rings, w: chart.top._w, h: (maxDepth + 1) * H + maxDepth * GY, rootAt: rootAt, topAt: topAt, cw: W, ch: H };
  }
  function r1(v) { return Math.round(v * 10) / 10; }

  var api = { starts: starts, build: build, layout: layout, classify: classify, MAXGEN: MAXGEN, MAXPEOPLE: MAXPEOPLE };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ArbolDesc = api;
})(typeof window !== 'undefined' ? window : this);
