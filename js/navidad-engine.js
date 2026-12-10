/* ================================================================
   NAVIDAD ENGINE — the Christmas play's logic (js/navidad-engine.js)

   No DOM, no storage, no network: the family server
   (vps/family-navidad.js) uses it to check and sum things up (ages on
   the day, costume progress for the hub card), and the page
   (js/navidad.js) uses it to draw the cast, "Mis líneas" and the
   practice cards, so both always agree.

   The play's words:
     - a role ({ id, name, group, art, member, costume: [{ id, text }] })
       is one part in the play ("Rey Melchor", "Pastor 2"), tied to at
       most one roster member; a member may have several roles;
     - a script item ({ id, type, roles, groups, label, text, lyrics }) is
       a scene heading, a stage direction, a spoken line or a song. A
       line or a song belongs to the roles in `roles` and to every role
       of a group in `groups` ("Todos los ángeles"); `label` is how the
       script names who speaks when the role names won't do
       ("Pastores restantes").
     - a role's costume entry ({ items: { <item id>: 'falta'|'closet'|'listo' },
       note }) ticks its checklist; an item not ticked yet is 'falta'.
       'closet' means it will be taken from the family's costume closet
       (settings.closet, e.g. the grandparents' house): not done yet, but
       not missing either. Only 'listo' counts as done.

   And the other celebrations' lists (another family lunch, whose
   organizers hand the family things to bring and tasks): the moments of a
   task (WHEN), the forgiving reader of a list pasted from a sheet
   (parseList), and who takes what (shares).
   ================================================================ */
(function (root) {
  'use strict';

  // The poster's groups, in the poster's order.
  var GROUPS = [
    { id: 'familia', es: 'Sagrada Familia', en: 'Holy Family' },
    { id: 'reyes', es: 'Reyes Magos', en: 'Three Kings' },
    { id: 'pastores', es: 'Pastores', en: 'Shepherds' },
    { id: 'angeles', es: 'Ángeles', en: 'Angels' },
    { id: 'animales', es: 'Animales', en: 'Animals' },
    { id: 'posaderos', es: 'Posaderos', en: 'Innkeepers' },
    { id: 'otros', es: 'Otros', en: 'Others' }
  ];
  // The costume avatars (js/navidad-art.js draws them).
  var ARTS = [
    { id: 'maria', es: 'María', en: 'Mary' },
    { id: 'jose', es: 'José', en: 'Joseph' },
    { id: 'bebe', es: 'Niño Jesús', en: 'Baby Jesus' },
    { id: 'rey', es: 'Rey', en: 'King' },
    { id: 'pastor', es: 'Pastor', en: 'Shepherd' },
    { id: 'angel', es: 'Ángel', en: 'Angel' },
    { id: 'burro', es: 'Burro', en: 'Donkey' },
    { id: 'vaca', es: 'Vaca', en: 'Cow' },
    { id: 'oveja', es: 'Oveja', en: 'Sheep' },
    { id: 'gallina', es: 'Gallina', en: 'Hen' },
    { id: 'posadero', es: 'Posadero', en: 'Innkeeper' },
    { id: 'arbol', es: 'Árbol', en: 'Tree' },
    { id: 'estrella', es: 'Estrella', en: 'Star' },
    { id: 'narrador', es: 'Narrador', en: 'Narrator' },
    { id: 'otro', es: 'Otro', en: 'Other' }
  ];
  var TYPES = ['scene', 'stage', 'line', 'song'];
  var SPOKEN = { line: 1, song: 1 };

  // ---------------------------------------------------------------
  // Days and times
  // ---------------------------------------------------------------
  var DAY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
  var TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;
  function dayNum(s) {
    var m = DAY_RE.exec(String(s || ''));
    if (!m) return null;
    var t = Date.UTC(+m[1], +m[2] - 1, +m[3]);
    var d = new Date(t);
    if (d.getUTCFullYear() !== +m[1] || d.getUTCMonth() !== +m[2] - 1 || d.getUTCDate() !== +m[3]) return null;
    return Math.round(t / 864e5);
  }
  function validDay(s) { return dayNum(s) !== null; }
  function validTime(s) { return TIME_RE.test(String(s || '')); }

  // Today in a time zone ('YYYY-MM-DD').
  function localDay(tz, date) {
    var d = date || new Date();
    try {
      var parts = new Intl.DateTimeFormat('en-CA', { timeZone: tz || 'America/Santiago', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(d);
      var o = {};
      parts.forEach(function (p) { o[p.type] = p.value; });
      return o.year + '-' + o.month + '-' + o.day;
    } catch (e) {
      return d.toISOString().slice(0, 10);
    }
  }

  // Whole years on `day` ('YYYY-MM-DD') from a tree birthday ({ m, d, y? }); null without a birth year.
  function ageOn(b, day) {
    var m = DAY_RE.exec(String(day || ''));
    if (!b || typeof b.y !== 'number' || !m) return null;
    var age = +m[1] - b.y;
    if (+m[2] < b.m || (+m[2] === b.m && +m[3] < b.d)) age--;
    return age >= 0 && age < 130 ? age : null;
  }

  // ---------------------------------------------------------------
  // Costumes
  // ---------------------------------------------------------------
  /**
   * How far a role's costume is: { done, total, complete, missing: [item texts], closet: [item texts] }.
   * `closet`: items to be taken from the costume closet; with `useCloset` false
   * (no closet set) they count as missing. A role with no checklist has total 0
   * and is not complete (nothing to tick yet).
   */
  function progress(role, entry, useCloset) {
    var items = (role && role.costume) || [];
    var ticks = (entry && entry.items) || {};
    var done = 0, missing = [], closet = [];
    for (var i = 0; i < items.length; i++) {
      var t = ticks[items[i].id];
      if (t === 'listo') done++;
      else if (t === 'closet' && useCloset !== false) closet.push(items[i].text);
      else missing.push(items[i].text);
    }
    return { done: done, total: items.length, complete: items.length > 0 && done === items.length, missing: missing, closet: closet };
  }

  /**
   * All the costumes: { roles, withList, complete, missing: [{ role: id, name, items: [texts] }], closet: [same] }.
   * `withList` counts the roles that have a checklist; `complete` those all ticked
   * 'listo'. `missing` lists what nobody has yet; `closet` what will be taken from
   * the closet (with `useCloset` false, those are missing too).
   */
  function summary(roles, costume, useCloset) {
    var out = { roles: roles.length, withList: 0, complete: 0, missing: [], closet: [] };
    for (var i = 0; i < roles.length; i++) {
      var r = roles[i], p = progress(r, costume && costume[r.id], useCloset);
      if (!p.total) continue;
      out.withList++;
      if (p.complete) out.complete++;
      if (p.missing.length) out.missing.push({ role: r.id, name: r.name, items: p.missing });
      if (p.closet.length) out.closet.push({ role: r.id, name: r.name, items: p.closet });
    }
    return out;
  }

  // ---------------------------------------------------------------
  // Who says what
  // ---------------------------------------------------------------
  function roleMap(roles) { var m = {}; for (var i = 0; i < roles.length; i++) m[roles[i].id] = roles[i]; return m; }

  // The role ids a roster member plays.
  function rolesOf(roles, memberId) {
    var out = [];
    for (var i = 0; i < roles.length; i++) if (memberId && roles[i].member === memberId) out.push(roles[i].id);
    return out;
  }

  // Is this script item said or sung by one of `roleIds`?
  function isTheirs(item, roleIds, roles) {
    if (!item || !SPOKEN[item.type]) return false;
    var want = {};
    for (var i = 0; i < roleIds.length; i++) want[roleIds[i]] = 1;
    var ir = item.roles || [];
    for (var j = 0; j < ir.length; j++) if (want[ir[j]]) return true;
    var ig = item.groups || [];
    if (!ig.length) return false;
    var map = roleMap(roles);
    for (var k = 0; k < roleIds.length; k++) {
      var r = map[roleIds[k]];
      if (r && ig.indexOf(r.group) >= 0) return true;
    }
    return false;
  }

  /**
   * Who speaks an item, for the page to word: { label, names: [role names], groups: [group ids] }.
   * The label wins when there is one.
   */
  function whoOf(item, roles) {
    var map = roleMap(roles), names = [];
    var ir = (item && item.roles) || [];
    for (var i = 0; i < ir.length; i++) if (map[ir[i]]) names.push(map[ir[i]].name);
    return { label: (item && item.label) || '', names: names, groups: ((item && item.groups) || []).slice() };
  }

  // How many lines and songs `roleIds` have: { lines, songs }.
  function count(script, roleIds, roles) {
    var out = { lines: 0, songs: 0 };
    for (var i = 0; i < script.length; i++) {
      if (!isTheirs(script[i], roleIds, roles)) continue;
      if (script[i].type === 'song') out.songs++; else out.lines++;
    }
    return out;
  }

  /**
   * The practice cards for `roleIds`, in script order:
   *   [{ i, item, cue: null | { i, item }, stage: [texts], scene: text }]
   * The cue is the line or song said just before (whoever says it, them
   * included); the first spoken item of the play has none. `stage` is the
   * stage directions between the cue and their line; `scene` the heading
   * of the scene the line is in ('' before the first heading).
   */
  function practice(script, roleIds, roles) {
    var out = [], lastSpoken = -1, scene = '', stage = [];
    for (var i = 0; i < script.length; i++) {
      var it = script[i];
      if (it.type === 'scene') { scene = it.text; stage = []; continue; }
      if (it.type === 'stage') { stage.push(it.text); continue; }
      if (!SPOKEN[it.type]) continue;
      if (isTheirs(it, roleIds, roles)) {
        out.push({ i: i, item: it, cue: lastSpoken >= 0 ? { i: lastSpoken, item: script[lastSpoken] } : null, stage: stage.slice(), scene: scene });
      }
      lastSpoken = i;
      stage = [];
    }
    return out;
  }

  // ---------------------------------------------------------------
  // Other celebrations: another lunch the family goes to, whose
  // organizers hand the family a list (things to bring, tasks), split
  // among the family here. An item is { id, group, text, qty, note, by };
  // a task { id, when, text, note, everyone, by } (`by`: a roster id or
  // null; an `everyone` task is for all and has no `by`).
  // ---------------------------------------------------------------
  var WHEN = [
    { id: 'antes', es: 'Antes', en: 'Before' },
    { id: 'durante', es: 'Durante', en: 'During' },
    { id: 'despues', es: 'Después', en: 'After' },
    { id: 'otros', es: 'Otros', en: 'Other' }
  ];
  var WHEN_IDS = WHEN.map(function (w) { return w.id; });
  var IMPORT_MAX = { group: 30, text: 80, qty: 30, note: 120 };

  // Lower case, no accents, single spaces: how a pasted word is compared.
  function fold(s) {
    return String(s == null ? '' : s).toLowerCase().replace(/[áàä]/g, 'a').replace(/[éèë]/g, 'e').replace(/[íìï]/g, 'i')
      .replace(/[óòö]/g, 'o').replace(/[úùü]/g, 'u').replace(/\s+/g, ' ').trim();
  }
  function cell(s, max) { return String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max); }
  // 'antes' | 'durante' | 'despues' | 'otros' for a pasted moment ("ANTES", "Después", "otro"), or null.
  function whenOf(s) {
    var f = fold(s).replace(/[:.]+$/, '');
    if (f === 'antes' || f === 'before') return 'antes';
    if (f === 'durante' || f === 'during') return 'durante';
    if (f === 'despues' || f === 'after') return 'despues';
    if (f === 'otros' || f === 'otro' || f === 'otras' || f === 'other' || f === 'others') return 'otros';
    return null;
  }
  function isEveryone(s) { var f = fold(s); return f === 'todos' || f === 'todas' || f === 'todo el mundo' || f === 'everyone' || f === 'all'; }
  var HEADERS = { grupo: 1, group: 1, momento: 1, cuando: 1, when: 1, que: 1, what: 1, item: 1, tarea: 1, task: 1 };

  /**
   * A list pasted from a sheet, one per line, tab- or '|'-separated:
   *   kind 'bring': group | text | qty | note
   *   kind 'tasks': when | text | note   ("TODOS" in any column after the text: for everyone)
   * Forgiving: blank lines and a header row are skipped; a line with only
   * one cell is the text (or, for tasks, a moment heading such as "ANTES"
   * that the next lines belong to); an empty group or moment is the one
   * above. Returns { rows, skipped } with rows ready to send:
   *   bring: { group, text, qty, note }; tasks: { when, text, note, everyone }.
   */
  function parseList(text, kind, max) {
    var lines = String(text == null ? '' : text).replace(/\r\n?/g, '\n').split('\n');
    var rows = [], skipped = 0, group = '', when = 'otros', limit = max || 100;
    for (var i = 0; i < lines.length; i++) {
      var raw = lines[i];
      if (!raw.trim()) continue;
      var cells = (raw.indexOf('\t') >= 0 ? raw.split('\t') : raw.split('|')).map(function (c) { return cell(c, 400); });
      while (cells.length && !cells[cells.length - 1]) cells.pop();
      if (!cells.length) continue;
      if (rows.length === 0 && HEADERS[fold(cells[0]).replace(/[?¿:]/g, '')] && cells.length > 1) continue;   // a header row
      if (kind === 'tasks') {
        var w = null, rest = cells;
        if (cells.length === 1) {
          w = whenOf(cells[0]);
          if (w) { when = w; continue; }                       // a moment heading
          rest = ['', cells[0]];
        } else {
          w = whenOf(cells[0]);
          if (w) when = w;
          else if (cells[0]) rest = [''].concat(cells);        // no moment column: the text comes first
        }
        var t = cell(rest[1], IMPORT_MAX.text);
        if (!t) { skipped++; continue; }
        var everyone = false, notes = [];
        for (var k = 2; k < rest.length; k++) {
          if (isEveryone(rest[k])) everyone = true;
          else if (rest[k]) notes.push(rest[k]);
        }
        if (rows.length >= limit) { skipped++; continue; }
        rows.push({ when: when, text: t, note: cell(notes.join(' · '), IMPORT_MAX.note), everyone: everyone });
      } else {
        var c = cells.length === 1 ? ['', cells[0]] : cells;
        if (c[0]) group = cell(c[0], IMPORT_MAX.group);
        var it = cell(c[1], IMPORT_MAX.text);
        if (!it) { skipped++; continue; }
        if (rows.length >= limit) { skipped++; continue; }
        rows.push({ group: group || 'Otros', text: it, qty: cell(c[2], IMPORT_MAX.qty), note: cell(c.slice(3).filter(Boolean).join(' · '), IMPORT_MAX.note) });
      }
    }
    return { rows: rows, skipped: skipped };
  }

  // A celebration's groups of items, in the order they first appear: [{ group, items }].
  function groupsOf(bring) {
    var out = [], at = {};
    (bring || []).forEach(function (b) {
      var k = fold(b.group);
      if (!(k in at)) { at[k] = out.length; out.push({ group: b.group, items: [] }); }
      out[at[k]].items.push(b);
    });
    return out;
  }

  /**
   * Who takes what in a celebration: { people: [{ member, bring: [items], tasks: [tasks] }],
   * pending, everyone }. People in the order they first appear (items, then tasks);
   * `pending` counts the items and tasks nobody has taken yet (an everyone task is taken).
   */
  function shares(other) {
    var out = [], at = {}, pending = 0, everyone = 0;
    function slot(id) { if (!(id in at)) { at[id] = out.length; out.push({ member: id, bring: [], tasks: [] }); } return out[at[id]]; }
    ((other && other.bring) || []).forEach(function (b) { if (b.by) slot(b.by).bring.push(b); else pending++; });
    ((other && other.tasks) || []).forEach(function (t) {
      if (t.everyone) everyone++;
      else if (t.by) slot(t.by).tasks.push(t);
      else pending++;
    });
    return { people: out, pending: pending, everyone: everyone };
  }

  var api = {
    GROUPS: GROUPS, ARTS: ARTS, TYPES: TYPES, WHEN: WHEN, WHEN_IDS: WHEN_IDS,
    dayNum: dayNum, validDay: validDay, validTime: validTime, localDay: localDay, ageOn: ageOn,
    progress: progress, summary: summary,
    rolesOf: rolesOf, isTheirs: isTheirs, whoOf: whoOf, count: count, practice: practice,
    parseList: parseList, whenOf: whenOf, groupsOf: groupsOf, shares: shares
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.NavidadEngine = api;
})(typeof window !== 'undefined' ? window : this);
