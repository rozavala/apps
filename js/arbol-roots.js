/* ================================================================
   ÁRBOL FAMILIAR — a kid's ancestors, for other apps (js/arbol-roots.js)

   Línea del Tiempo draws a "My ancestors" lane and Misiones de Mapa asks
   "Where did my family come from?". Both need only the kid's direct
   ancestors (parents, grandparents... up the tree), never the whole tree.

   ArbolRoots.extract(tree, kidKey, o)  -> roots | null      (pure, for tests)
   ArbolRoots.load(kidKey)              -> Promise<roots | null>
   ArbolRoots.kidKey()                  -> the signed-in kid's key in cfg.map

   roots = { me, by, n, gens, list: [ {
     id, g (generations up: 1 parents, 2 grandparents...), z ('M'|'F'|''),
     side ('p' father's side, 'm' mother's side), first, name,
     by, dy          birth and death years (null when unknown)
     bq, dq          how sure: 'ex' a full date, 'yr' a year or an "about" date,
                     'est' worked out from the family (no date in the tree)
     lv              1 when the person looks to be living (dy stays null)
     place           birthplace as the kid may see it (ArbolPlaces.country(place) finds its
                     country; not kept here, so the record is the same in every app)
     ll              [lon, lat] of the birthplace when the tree has them (else null)
   } ] }

   It is null when there is no tree, or this kid is not linked to a person.

   Privacy: everything comes through ArbolStore.view(), so a living relative
   is a first name, a birth year and a country, unless a parent opted in.

   Memory (an iPad keeps several apps open): load() reads the whole tree
   from IndexedDB only when it must, works out the ancestors, keeps that
   small result in IndexedDB next to the tree (ArbolDB.aux, checked against
   the tree's stamp), and lets the tree go. The next visit, in this app or
   the other, reads only the small result. Nothing is decoded twice, and
   nothing here talks to the server: Árbol keeps the tree in sync.
   ================================================================ */
(function(root) {
  'use strict';

  var VER = 1;                 // bump when the shape of a roots record changes
  var MAXGEN = 16;             // a 1600s ancestor is about 14 generations up
  var GAP = 30;                // years between a parent's birth and a child's, for estimates
  var SPAN = 60;               // a life with no death date, drawn as this long (and marked 'est')

  var req = typeof require === 'function' && typeof module !== 'undefined';
  function S() { return req ? require('./arbol-store.js') : root.ArbolStore; }
  function K() { return req ? require('./arbol-kin.js') : root.ArbolKin; }

  function event(p, types) {          // the same event ArbolStore.view() reads the years from
    var i, j, e = p.e || [];
    for (j = 0; j < types.length; j++) for (i = 0; i < e.length; i++) if (e[i][0] === types[j]) return e[i];
    return null;
  }
  // y: the year (from view(), which has read the date already); q: 'ex' for a plain "12 MAR 1820",
  // 'yr' for a year alone or a date with ABT, BEF, BET..., 'est' when there is none
  var EXACT = /^\s*\d{1,2}\s+[A-Za-z]{3,}\.?\s+\d{1,4}\s*$/;
  function when(e, y) {
    if (y == null) return { y: null, q: 'est' };
    return { y: y, q: e && EXACT.test(String(e[1] || '').replace(/@#D[A-Z ]+@/g, '')) ? 'ex' : 'yr' };
  }

  function extract(tree, kidKey, o) {
    o = o || {};
    if (!tree || !tree.P || !tree.cfg || !tree.cfg.map || !kidKey) return null;
    var me = tree.cfg.map[kidKey];
    if (!me || !tree.P[me] || tree.P[me].gone) return null;
    var Store = S(), Kin = K();
    var yr = o.nowYear || new Date().getFullYear(), maxGen = o.maxGen || MAXGEN;
    var living = Store.livingSet(tree, yr), idx = { P: tree.P, F: tree.F || {} };
    var seen = {}, list = [], queue = [[me, 0, '', null]], i, cur, pp, k;
    seen[me] = 1;
    for (i = 0; i < queue.length; i++) {
      cur = queue[i];
      if (cur[1] >= maxGen) continue;
      pp = Kin.parentsOf(idx, cur[0]);
      for (k = 0; k < 2; k++) {
        var id = pp[k];
        if (!id || seen[id] || !tree.P[id] || tree.P[id].gone) continue;
        seen[id] = 1;
        var side = cur[1] === 0 ? (k === 0 ? 'p' : 'm') : cur[2];
        queue.push([id, cur[1] + 1, side, cur[0]]);
      }
    }
    var byId = {}, childOf = {}, mine = { y: Store.birthYear(tree.P[me]) };
    for (i = 1; i < queue.length; i++) {
      cur = queue[i];
      var pid = cur[0], p = tree.P[pid], v = Store.view(tree, pid, { cfg: tree.cfg, living: living, lang: 'es', brief: true });
      if (!v) continue;
      var be = event(p, ['BIRT', 'CHR', 'BAPM']), b = when(be, v.birthYear), d = when(event(p, ['DEAT', 'BURI', 'CREM']), v.deathYear), lv = !!living[pid];
      if (v.hidden) { b.q = b.y != null ? 'yr' : 'est'; }
      var r = {
        id: pid, g: cur[1], z: p.z === 'M' || p.z === 'F' ? p.z : '', side: cur[2],
        first: v.first, name: v.name, by: b.y, bq: b.q, dy: lv ? null : d.y, dq: lv ? 'ex' : d.q, lv: lv ? 1 : 0,
        place: v.birthPlace || '', ll: null
      };
      if (!v.hidden && be && typeof be[3] === 'number' && typeof be[4] === 'number' && isFinite(be[3]) && isFinite(be[4]) &&
          Math.abs(be[3]) <= 90 && Math.abs(be[4]) <= 180 && !(be[3] === 0 && be[4] === 0)) r.ll = [be[4], be[3]];
      byId[pid] = r; childOf[pid] = cur[3];
      list.push(r);
    }
    // a missing birth year: from the death year, else from the child's birth (nearest first, so a chain
    // of unknowns is filled from the bottom up); a missing death: a span after birth, marked 'est'
    list.forEach(function(r) {
      if (r.by == null) {
        if (r.dy != null) r.by = r.dy - SPAN;
        else {
          var c = childOf[r.id] === me ? { by: mine.y } : byId[childOf[r.id]];
          if (c && c.by != null) r.by = c.by - GAP;
        }
        r.bq = 'est';
      }
      if (r.dy == null && !r.lv && r.by != null) { r.dy = Math.min(yr, r.by + SPAN); r.dq = 'est'; }
      if (r.by != null && r.dy != null && r.dy < r.by) r.dy = r.by;
    });
    list = list.filter(function(r) { return r.by != null; });
    list.sort(function(a, b) { return a.g - b.g || a.by - b.by || (a.id < b.id ? -1 : 1); });
    var gens = 0;
    list.forEach(function(r) { if (r.g > gens) gens = r.g; });
    return { v: VER, me: me, by: mine.y, n: list.length, gens: gens, list: list };
  }

  function kidKey() {
    var u = typeof getActiveUser === 'function' ? getActiveUser() : null;
    return u && u.name ? String(u.name).toLowerCase().replace(/\s+/g, '_') : '';
  }

  var mem = {};
  function load(key) {
    key = key || kidKey();
    var DB = root.ArbolDB;
    if (!key || !DB || !DB.get) return Promise.resolve(null);
    var yr = new Date().getFullYear(), auxKey = 'roots:' + key;
    function fresh(rec, ts) { return rec && rec.v === VER && rec.ts === ts && rec.yr === yr && rec.data !== undefined; }
    function whole(knownTs) {
      return DB.get().then(function(rec) {
        if (!rec || !rec.tree) return null;
        var data = null;
        try { data = extract(rec.tree, key, { nowYear: yr }); } catch (e) { data = null; }
        var ts = rec.ts || 0;
        rec = null;                                   // let the tree go
        mem[key] = { v: VER, ts: ts, yr: yr, data: data };
        if (knownTs == null && DB.setStamp) DB.setStamp(ts);
        if (DB.setAux) DB.setAux(auxKey, mem[key]);
        return data;
      });
    }
    // a tree the first version left in localStorage moves to IndexedDB first (and gets its stamp)
    return (DB.migrate ? DB.migrate() : Promise.resolve()).then(function() {
      return DB.stamp ? DB.stamp() : null;
    }).then(function(ts) {
      if (ts == null) return whole(null);
      if (fresh(mem[key], ts)) return mem[key].data;
      return (DB.aux ? DB.aux(auxKey) : Promise.resolve(null)).then(function(rec) {
        if (fresh(rec, ts)) { mem[key] = rec; return rec.data; }
        return whole(ts);
      });
    }).catch(function() { return null; });
  }

  var api = { extract: extract, load: load, kidKey: kidKey, VER: VER, SPAN: SPAN, GAP: GAP };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ArbolRoots = api;
})(typeof window !== 'undefined' ? window : this);
