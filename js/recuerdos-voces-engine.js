/* ================================================================
   RECUERDOS · VOCES — the family's voices, the logic (js/recuerdos-voces-engine.js)

   Pure functions over the dichos the server lists (GET /api/family/recuerdos
   → dichos: [{ id, memory, t0, t1, kind, title, who, date, audio?, … }], in
   timeline order: newest moment first, then their time in the clip). Used by
   js/recuerdos.js and by the unit tests (Node: module.exports).

     inDichos(d)          is it for the "Dichos y brindis" list (a `voz` is not)
     order(list)          oldest first: by their moment's date (undated last),
                          then their time in the clip
     voices(list, persons)  one card a person who speaks in some entry:
                          [{ key, name, n, from, to, ids }] (key: a person's
                          key when linked, else their folded name; most
                          entries first, then by name); `ids` in date order
     ofPerson(list, key)  a person's entries, in date order
     seconds(d)           how long an entry lasts (whole seconds, at least 1)
     length(sec)          "25 s", "1:05"
   ================================================================ */
(function (root) {
  'use strict';
  var E = typeof module !== 'undefined' && module.exports ? require('./recuerdos-engine.js') : root.RecuerdosEngine;

  function inDichos(d) { return !!d && d.kind !== 'voz'; }
  function dated(d) { return !!(d && d.date && typeof d.date.y === 'number'); }
  /** Oldest first. The list comes newest moment first: its moments' places there, reversed. */
  function order(list) {
    var rank = {}, n = 0;
    (list || []).forEach(function (d) { if (!(d.memory in rank)) rank[d.memory] = n++; });
    return (list || []).slice().sort(function (a, b) {
      var ua = dated(a) ? 0 : 1, ub = dated(b) ? 0 : 1;
      if (ua !== ub) return ua - ub;
      var ra = rank[a.memory], rb = rank[b.memory];
      // undated moments keep the timeline's order (each tape's order); dated ones go oldest first
      if (ra !== rb) return ua ? ra - rb : rb - ra;
      return a.t0 - b.t0;
    });
  }
  function whoKeys(d) {
    var keys = [];
    (d.who || []).forEach(function (p) { var k = E.whoKey(p); if (k && keys.indexOf(k) < 0) keys.push(k); });
    return keys;
  }
  function ofPerson(list, key) {
    return order((list || []).filter(function (d) { return whoKeys(d).indexOf(key) >= 0; }));
  }
  function voices(list, persons) {
    persons = persons || {};
    var by = {}, keys = [];
    order(list).forEach(function (d) {
      (d.who || []).forEach(function (raw) {
        var p = E.personOf(raw), k = E.whoKey(raw);
        if (!k) return;
        var v = by[k];
        if (!v) { v = by[k] = { key: k, name: (p.key && persons[p.key] && persons[p.key].name) || p.name, linked: !!p.key, n: 0, from: null, to: null, ids: [] }; keys.push(k); }
        if (v.ids.indexOf(d.id) >= 0) return;
        v.ids.push(d.id); v.n++;
        if (dated(d)) {
          if (v.from === null || d.date.y < v.from) v.from = d.date.y;
          if (v.to === null || d.date.y > v.to) v.to = d.date.y;
        }
      });
    });
    return keys.map(function (k) { return by[k]; }).sort(function (a, b) {
      return b.n - a.n || a.name.localeCompare(b.name, 'es', { sensitivity: 'base' });
    });
  }
  function seconds(d) { return Math.max(1, Math.round((Number(d.t1) || 0) - (Number(d.t0) || 0))); }
  function length(sec) { return sec < 60 ? sec + ' s' : E.clock(sec); }

  var api = { inDichos: inDichos, order: order, voices: voices, ofPerson: ofPerson, seconds: seconds, length: length };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.RecuerdosVoces = api;
})(typeof window !== 'undefined' ? window : this);
