/* ================================================================
   TENIS — the family doubles tournament, on the server
   (vps/family-tennis.js; the family site only, see vps/FAMILY_SITE.md)

   One JSON file per edition (a year), so next year is a new tournament
   and this one stays:

     DATA_DIR/_tenis/<year>.json
       { v: 1, id: '2026',
         settings: { name, place, first, last, courts, windows: [{from,to}],
                     cats: { adult: {minutes, format, third}, kid: {...} },
                     minKidAge, adultAge, finalsDays },
         players:  { <member id>: { status: 'yes'|'no'|'maybe', level: 1-5|null,
                                    away: ['YYYY-MM-DD'], note, cat?: 'adult'|'kid'|'none',
                                    at, by } },
         draw:     { adult: null | { seed, avoidSib, pairs: [{ id: 'A1', p: [id, id], lock, extra? }],
                                     out: [ids], left: id|null, groups: [['A1', ...]] | null, at },
                     kid: ... },
         matches:  [{ id, cat, stage: 'group'|'semi'|'third'|'final', g?, r?, t?: [team, team],
                      src?: ['g0:1', ...], day, start, court, pin, score: null | { sets, by, at } }],
         sched:    null | { at, unplaced: [ids], suggest },
         published, updatedAt }
     DATA_DIR/.history/_tenis/<year>/   the copy each write replaced (the last 30)

   Why a file of its own and not the shared bucket: every field is
   checked here (levels 1-5, members of the roster, days inside the
   tournament, sane scores) and each person may change only some
   entries, which a whole-document write from the browser cannot
   enforce. Writes are atomic (a temporary file, then a rename) and
   happen in one synchronous step after the body is read, so two
   requests never interleave.

   Who may do what (all of it only while the app is turned on):
     - everyone signed in reads the settings and the players; the
       draw, the schedule and the results once an admin publishes them;
     - a person changes their own entry (participation, level, days
       away, a note) and their own kids': roster members whose tree
       person is a child in a family where the editor's tree person is
       the father or the mother (the tree index's `parents`), and who
       do not sign in or are under the adult age. The editor's tree
       person is the one an admin set (the roster or an email link);
       the rule is shared with Navidad (vps/family-kin.js). A guest's
       host (an admin sets it on the roster) counts like a parent.
       A guest with no birth date in the tree has no category until the
       organizer gives one (the entry's `cat`, like anyone's).
       Residual risk: anyone signed in can edit the tree, so someone
       could make themselves a "parent" there; the most that gives them
       is changing that child's participation, level, days and note,
       which the organizer reviews before the draw. The global
       FAMILY_PARENTS_ACT_FOR_KIDS switch stays off.
     - admins (FAMILY_ADMINS): the settings, anyone's entry and
       category, the draw, the schedule, publishing;
     - a result: an admin or any player in that match.
   ================================================================ */
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const E = require('../js/tenis-engine.js');
const kin = require('./family-kin.js');

const EDITION = /^20\d{2}$/;
const MEMBER_ID = /^p[a-f0-9]{12}$/;
const MATCH_ID = /^[AN](?:g\d{1,2}m\d{1,3}|s[12]|t|f)$/;
const STATUS = ['yes', 'no', 'maybe'];
const CATS = ['adult', 'kid'];
const HISTORY_KEEP = 30;
const HUB_DAYS = 14;
const TZ = 'America/Santiago';   // the court's clock (Panguipulli)

function cleanText(v, max) {
  return String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}
function isPlainObject(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }
function int(v, lo, hi) { return Number.isInteger(v) && v >= lo && v <= hi; }
function readJson(file) { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; } }

function defaults(ed) {
  return {
    name: 'Campeonato de tenis ' + ed, place: '', first: '', last: '', courts: 1,
    windows: [{ from: '10:00', to: '13:30' }, { from: '17:00', to: '20:30' }],
    cats: {
      adult: { minutes: 45, format: 'Un set a 6 games, tie-break en 6-6', third: false },
      kid: { minutes: 25, format: 'Un set a 4 games', third: true }
    },
    minKidAge: 4, adultAge: 18, finalsDays: 1
  };
}

// ---------------------------------------------------------------
// Settings: checked in full; returns { settings } or { error }
// ---------------------------------------------------------------
function checkSettings(body, cur) {
  if (!isPlainObject(body)) return { error: 'send the settings as an object' };
  const s = JSON.parse(JSON.stringify(cur));
  if (body.name !== undefined) { const n = cleanText(body.name, 90); if (!n) return { error: 'a name is needed' }; s.name = n; }
  if (body.place !== undefined) s.place = cleanText(body.place, 80);
  for (const k of ['first', 'last']) {
    if (body[k] !== undefined) { if (!E.validDay(body[k])) return { error: k + ' must be a day (YYYY-MM-DD)' }; s[k] = body[k]; }
  }
  if (!s.first || !s.last) return { error: 'the first and last days are needed' };
  const span = E.dayNum(s.last) - E.dayNum(s.first);
  if (span < 0) return { error: 'the last day is before the first' };
  if (span > 20) return { error: 'at most 21 days' };
  if (body.courts !== undefined) { if (!int(body.courts, 1, 4)) return { error: 'from 1 to 4 courts' }; s.courts = body.courts; }
  if (body.windows !== undefined) {
    if (!Array.isArray(body.windows) || body.windows.length < 1 || body.windows.length > 4) return { error: 'from 1 to 4 playing windows a day' };
    const w = [];
    for (const x of body.windows) {
      if (!isPlainObject(x)) return { error: 'a window is { from, to }' };
      const a = E.toMin(x.from), b = E.toMin(x.to);
      if (a === null || b === null || b - a < 15) return { error: 'a window is two times (HH:MM), at least 15 minutes apart' };
      w.push({ from: x.from, to: x.to, a, b });
    }
    w.sort((x, y) => x.a - y.a);
    for (let i = 1; i < w.length; i++) if (w[i].a < w[i - 1].b) return { error: 'the windows overlap' };
    s.windows = w.map(x => ({ from: x.from, to: x.to }));
  }
  if (body.cats !== undefined) {
    if (!isPlainObject(body.cats)) return { error: 'bad categories' };
    for (const c of CATS) {
      const x = body.cats[c];
      if (x === undefined) continue;
      if (!isPlainObject(x)) return { error: 'bad category' };
      if (x.minutes !== undefined) { if (!int(x.minutes, 10, 180)) return { error: 'a match lasts 10 to 180 minutes' }; s.cats[c].minutes = x.minutes; }
      if (x.format !== undefined) s.cats[c].format = cleanText(x.format, 90);
      if (x.third !== undefined) { if (typeof x.third !== 'boolean') return { error: 'third is true or false' }; s.cats[c].third = x.third; }
    }
  }
  if (body.minKidAge !== undefined) { if (!int(body.minKidAge, 2, 12)) return { error: 'the youngest age is 2 to 12' }; s.minKidAge = body.minKidAge; }
  if (body.adultAge !== undefined) { if (!int(body.adultAge, 10, 25)) return { error: 'the adult age is 10 to 25' }; s.adultAge = body.adultAge; }
  if (s.minKidAge >= s.adultAge) return { error: 'the youngest age must be under the adult age' };
  if (body.finalsDays !== undefined) { if (!int(body.finalsDays, 1, 5)) return { error: 'from 1 to 5 finals days' }; s.finalsDays = body.finalsDays; }
  return { settings: s };
}

// ---------------------------------------------------------------
// The store: one file per edition, atomic writes, a history
// ---------------------------------------------------------------
function store(dataDir) {
  const dir = path.join(dataDir, '_tenis');
  const histDir = path.join(dataDir, '.history', '_tenis');
  function file(ed) { return path.join(dir, ed + '.json'); }
  function list() {
    try { return fs.readdirSync(dir).map(f => /^(20\d{2})\.json$/.exec(f)).filter(Boolean).map(m => m[1]).sort(); }
    catch { return []; }
  }
  function read(ed) {
    if (!EDITION.test(ed)) return null;
    const d = readJson(file(ed));
    return isPlainObject(d) && d.v === 1 ? normalize(ed, d) : null;
  }
  function write(ed, doc) {
    fs.mkdirSync(dir, { recursive: true });
    const f = file(ed);
    if (fs.existsSync(f)) {
      try {
        const h = path.join(histDir, ed);
        fs.mkdirSync(h, { recursive: true });
        fs.copyFileSync(f, path.join(h, new Date().toISOString().replace(/[:.]/g, '-') + '-' + crypto.randomBytes(2).toString('hex') + '.json'));
        const old = fs.readdirSync(h).sort();
        for (const x of old.slice(0, Math.max(0, old.length - HISTORY_KEEP))) fs.unlinkSync(path.join(h, x));
      } catch (e) { console.warn('[family] tenis: could not keep a history copy: ' + e.message); }
    }
    doc.updatedAt = new Date().toISOString();
    const tmp = f + '.' + process.pid + '.part';
    fs.writeFileSync(tmp, JSON.stringify(doc, null, 1));
    fs.renameSync(tmp, f);
  }
  return { list, read, write };
}

// What is on disk was written by this file; still, read it defensively.
function normalize(ed, d) {
  const base = defaults(ed);
  const chk = checkSettings(Object.assign({}, isPlainObject(d.settings) ? d.settings : {}), base);
  const doc = {
    v: 1, id: ed,
    settings: chk.settings || Object.assign(base, isPlainObject(d.settings) && E.validDay(d.settings.first) && E.validDay(d.settings.last) ? { first: d.settings.first, last: d.settings.last } : {}),
    players: {}, draw: { adult: null, kid: null }, matches: [], sched: null,
    published: d.published === true, updatedAt: typeof d.updatedAt === 'string' ? d.updatedAt : ''
  };
  if (isPlainObject(d.players)) {
    for (const id of Object.keys(d.players)) {
      const p = d.players[id];
      if (!MEMBER_ID.test(id) || !isPlainObject(p)) continue;
      doc.players[id] = {
        status: STATUS.includes(p.status) ? p.status : 'maybe',
        level: int(p.level, 1, 5) ? p.level : null,
        away: Array.isArray(p.away) ? p.away.filter(E.validDay) : [],
        note: cleanText(p.note, 140),
        at: typeof p.at === 'string' ? p.at : '', by: typeof p.by === 'string' ? p.by : ''
      };
      if (['adult', 'kid', 'none'].includes(p.cat)) doc.players[id].cat = p.cat;
    }
  }
  if (isPlainObject(d.draw)) for (const c of CATS) if (isPlainObject(d.draw[c]) && Array.isArray(d.draw[c].pairs)) doc.draw[c] = d.draw[c];
  if (Array.isArray(d.matches)) doc.matches = d.matches.filter(m => isPlainObject(m) && MATCH_ID.test(m.id) && CATS.includes(m.cat));
  if (isPlainObject(d.sched)) doc.sched = d.sched;
  return doc;
}

function newDoc(ed, settings) {
  return { v: 1, id: ed, settings, players: {}, draw: { adult: null, kid: null }, matches: [], sched: null, published: false, updatedAt: '' };
}

// ---------------------------------------------------------------
// The handler
// ---------------------------------------------------------------
/**
 * deps: { dataDir, roster: () => [{ id, name, signsIn, treeId?, birthday?, guest?, host? }],
 *         person: (treeId) => { parents: string[] } | null, send, readJsonBody, log, now? }
 */
function create(deps) {
  const db = store(deps.dataDir);
  const send = deps.send, readJsonBody = deps.readJsonBody, log = deps.log || (() => {});
  const now = deps.now || (() => new Date());

  function current() { const l = db.list(); return l.length ? l[l.length - 1] : null; }
  function entry(doc, id) { return doc.players[id] || { status: 'maybe', level: null, away: [], note: '' }; }

  // Everyone on the roster, with their category, age and strength in this edition.
  function players(doc) {
    const s = doc.settings;
    const ref = s.first || E.localNow(TZ, now()).day;
    const out = new Map();
    for (const r of deps.roster()) {
      const e = entry(doc, r.id);
      const c = E.categoryOf(r.birthday, e.cat, { first: ref, minKidAge: s.minKidAge, adultAge: s.adultAge });
      const tp = r.treeId ? deps.person(r.treeId) : null;
      out.set(r.id, {
        id: r.id, name: r.name, nick: r.nick || '', signsIn: !!r.signsIn, treeId: r.treeId || null, parents: tp ? tp.parents.slice() : [],
        guest: !!r.guest, host: r.guest && r.host ? r.host : null,
        cat: c.cat, age: c.age, auto: c.auto, e,
        s: E.strength(e.level, c.age, c.cat === 'kid' ? 'kid' : 'adult')
      });
    }
    return out;
  }

  // The members `me` may change: themselves and their own kids (see the header; vps/family-kin.js).
  function editable(me, doc, ps) { return kin.ownAndKids(me, ps.values(), doc.settings.adultAge); }

  function teamsOf(doc) {
    const t = {};
    for (const c of CATS) { const d = doc.draw[c]; if (d) for (const p of d.pairs) t[p.id] = p; }
    return t;
  }
  function resolved(doc) {
    const out = {};
    for (const c of CATS) {
      const d = doc.draw[c];
      const ms = doc.matches.filter(m => m.cat === c);
      out[c] = d && d.groups ? E.resolve(d.groups, ms) : { tables: [], teams: {}, groupsDone: false };
      if (!d || !d.groups) for (const m of ms) out[c].teams[m.id] = m.t || null;
    }
    return out;
  }
  function matchPlayers(m, res, teams) {
    const t = res[m.cat].teams[m.id];
    if (!t) return [];
    return [].concat(...t.map(id => (teams[id] ? teams[id].p : [])));
  }

  function view(doc, me) {
    const ps = players(doc);
    const mine = editable(me, doc, ps);
    const s = doc.settings;
    const ds = E.days(s.first, s.last);
    const showDraw = doc.published || me.isAdmin;
    const counts = { adult: { yes: 0, no: 0, maybe: 0 }, kid: { yes: 0, no: 0, maybe: 0 }, young: 0, unknown: 0, none: 0 };
    const list = [];
    for (const p of ps.values()) {
      if (counts[p.cat] && counts[p.cat].yes !== undefined) counts[p.cat][p.e.status]++;
      else if (counts[p.cat] !== undefined) counts[p.cat]++;
      const o = {
        id: p.id, name: p.name, cat: p.cat, auto: p.auto, status: p.e.status, level: p.e.level,
        away: p.e.away.filter(d => ds.includes(d)), note: p.e.note, s: p.s
      };
      if (p.nick) o.nick = p.nick;
      if (p.guest) o.guest = true;
      if (p.cat !== 'adult' || me.isAdmin) o.age = p.age;
      if (mine.has(p.id) || me.isAdmin) o.edit = true;
      if (mine.has(p.id) && p.id !== me.id) o.kid = true;
      if (me.isAdmin && p.e.at && doc.draw[p.cat] && doc.draw[p.cat].at && p.e.at > doc.draw[p.cat].at) o.late = true;
      list.push(o);
    }
    const out = {
      id: doc.id, settings: s, days: ds, published: doc.published, admin: !!me.isAdmin, me: me.id,
      players: list, counts, draw: null, matches: [], tables: null
    };
    if (!showDraw) return out;
    const teams = teamsOf(doc), res = resolved(doc);
    out.draw = {};
    for (const c of CATS) {
      const d = doc.draw[c];
      if (!d) { out.draw[c] = null; continue; }
      out.draw[c] = {
        pairs: d.pairs.map(p => Object.assign({ id: p.id, p: p.p.slice(), s: p.s, lock: !!p.lock }, p.extra ? { extra: p.extra } : {}, p.sib ? { sib: true } : {})),
        out: d.out.slice(), left: d.left || null, groups: d.groups ? d.groups.map(g => g.slice()) : null,
        spread: E.spreadOf(d.pairs.map(p => p.s)), avoidSib: !!d.avoidSib,
        options: E.groupOptions(d.pairs.length)
      };
    }
    out.tables = { adult: res.adult.tables, kid: res.kid.tables };
    out.matches = doc.matches.map(m => {
      const t = res[m.cat].teams[m.id] || null;
      const who = t ? matchPlayers(m, res, teams) : [];
      const o = { id: m.id, cat: m.cat, stage: m.stage, t, day: m.day || null, start: m.start || null, court: m.court || 1, score: m.score ? { sets: m.score.sets } : null };
      if (m.g !== undefined) o.g = m.g;
      if (m.r !== undefined) o.r = m.r;
      if (m.src) o.src = m.src.slice();
      if (me.isAdmin) o.pin = !!m.pin;
      if (t && (me.isAdmin || who.includes(me.id))) o.can = true;
      if (me.isAdmin && m.day && t) {
        const away = who.filter(id => ps.has(id) && ps.get(id).e.away.includes(m.day));
        if (away.length) o.away = away;
      }
      return o;
    });
    if (me.isAdmin) {
      out.sched = doc.sched;
      const plan = E.planGroups({ adult: doc.draw.adult ? doc.draw.adult.pairs.length : 0, kid: doc.draw.kid ? doc.draw.kid.pairs.length : 0 }, s);
      out.plan = plan ? { adult: plan.adult, kid: plan.kid, fits: plan.fits } : null;
    }
    return out;
  }

  // The hub's small card: the next match, or "sign up / check your level" before the draw.
  function next(me) {
    const ed = current();
    const doc = ed ? db.read(ed) : null;
    if (!doc || !doc.settings.first) return { show: false };
    const t = E.localNow(TZ, now());
    const from = E.dayNum(doc.settings.first) - HUB_DAYS, to = E.dayNum(doc.settings.last), d = E.dayNum(t.day);
    if (d < from || d > to) return { show: false };
    const s = doc.settings;
    const out = { show: true, id: doc.id, name: s.name, place: s.place, first: s.first, last: s.last, published: doc.published, next: null };
    const ps = players(doc);
    const p = ps.get(me.id);
    if (p) out.mine = { status: p.e.status, level: p.e.level, cat: p.cat };
    if (doc.published) {
      const teams = teamsOf(doc), res = resolved(doc);
      const ms = doc.matches.map(m => Object.assign({}, m, { score: m.score || null }));
      const n = E.upcoming(ms, t, { adult: s.cats.adult.minutes, kid: s.cats.kid.minutes });
      if (n) {
        const tt = res[n.cat].teams[n.id];
        out.next = {
          id: n.id, cat: n.cat, stage: n.stage, day: n.day, start: n.start, court: n.court || 1,
          teams: tt ? tt.map(id => (teams[id] ? teams[id].p.map(pid => (ps.get(pid) ? ps.get(pid).name : '?')) : [])) : null,
          mine: tt ? matchPlayers(n, res, teams).includes(me.id) : false
        };
      }
    }
    return out;
  }

  // ---- the draw ----
  function hasScores(doc, cat) { return doc.matches.some(m => m.cat === cat && m.score); }
  function resetGroups(doc, cat) {
    if (doc.draw[cat]) doc.draw[cat].groups = null;
    doc.matches = doc.matches.filter(m => m.cat !== cat);
    doc.sched = null;
  }
  function renumber(pairs, cat) {
    pairs.sort((a, b) => b.s - a.s);
    pairs.forEach((p, i) => { p.id = E.PREFIX[cat] + (i + 1); });
    return pairs;
  }
  function pairStrength(pairIds, ps, cat) {
    return Math.round(pairIds.reduce((t, id) => t + (ps.has(id) ? E.strength(ps.get(id).e.level, ps.get(id).age, cat) : E.NO_LEVEL), 0) * 100) / 100;
  }
  function refreshPair(p, ps, cat) {
    p.s = pairStrength(p.p, ps, cat);
    const a = ps.get(p.p[0]), b = ps.get(p.p[1]);
    p.sib = !!(a && b && E.siblings(a, b));
    return p;
  }

  // Returns { status, error } or null when done.
  function drawOp(doc, cat, body) {
    const ps = players(doc);
    const d = doc.draw[cat];
    const op = body.op;
    const inDraw = (id) => d && (d.left === id || d.pairs.some(p => p.p.includes(id)));
    if (op === 'pairs') {
      if (hasScores(doc, cat)) return { status: 409, error: 'results are in: clear them first' };
      const out = d ? d.out.filter(id => ps.has(id)) : [];
      const pool = [...ps.values()].filter(p => p.cat === cat && p.e.status === 'yes' && !out.includes(p.id));
      const ids = new Set(pool.map(p => p.id));
      // locked pairs whose players still play (an organizer's extra partner too) stay as they are
      const locked = d ? d.pairs.filter(p => p.lock && p.p.every(id => ids.has(id) || (p.extra === id && ps.has(id)))) : [];
      const extras = new Map(locked.filter(p => p.extra).map(p => [p.extra, p]));
      const seed = body.seed !== undefined ? cleanText(body.seed, 40) : crypto.randomBytes(4).toString('hex');
      const avoid = typeof body.avoidSiblings === 'boolean' ? body.avoidSiblings : (d ? !!d.avoidSib : cat === 'kid');
      if (body.left !== undefined && body.left !== null && !ids.has(body.left)) return { status: 400, error: 'that player is not in this draw' };
      const input = pool.map(p => ({ id: p.id, s: p.s, parents: p.parents }));
      for (const [id] of extras) if (!ids.has(id)) { const p = ps.get(id); input.push({ id, s: E.strength(p.e.level, p.age, cat), parents: p.parents }); }
      const r = E.makePairs(input, { seed, locked: locked.map(p => p.p), avoidSiblings: avoid, left: body.left || null });
      const pairs = r.pairs.map(p => {
        const lp = locked.find(x => x.p[0] === p.p[0] && x.p[1] === p.p[1]);
        return Object.assign({ id: '', p: p.p, s: p.s, lock: p.lock }, lp && lp.extra ? { extra: lp.extra } : {}, p.sib ? { sib: true } : {});
      });
      doc.draw[cat] = { seed, avoidSib: avoid, pairs: renumber(pairs, cat), out, left: r.left, groups: null, at: new Date().toISOString() };
      resetGroups(doc, cat);
      return null;
    }
    if (!d) return { status: 409, error: 'make the pairs first' };
    if (op === 'swap') {
      const a = body.a, b = body.b;
      if (typeof a !== 'string' || typeof b !== 'string' || a === b || !inDraw(a) || !inDraw(b)) return { status: 400, error: 'two players of this draw' };
      if (hasScores(doc, cat)) return { status: 409, error: 'results are in: clear them first' };
      const pa = d.pairs.find(p => p.p.includes(a)), pb = d.pairs.find(p => p.p.includes(b));
      if ((pa && pa.lock) || (pb && pb.lock)) return { status: 409, error: 'unlock the pair first' };
      if (pa && pb && pa === pb) return { status: 400, error: 'they are already a pair' };
      if (pa) pa.p[pa.p.indexOf(a)] = b; else d.left = b;
      if (pb) pb.p[pb.p.indexOf(b)] = a; else d.left = a;
      for (const p of [pa, pb]) if (p) { refreshPair(p, ps, cat); delete p.extra; }
      if (!d.groups) renumber(d.pairs, cat);
      d.at = new Date().toISOString();
      return null;
    }
    if (op === 'lock') {
      const p = d.pairs.find(x => x.id === body.team);
      if (!p || typeof body.lock !== 'boolean') return { status: 400, error: 'send { team, lock }' };
      p.lock = body.lock;
      return null;
    }
    if (op === 'sit') {
      // the player left over sits out
      if (!d.left || body.player !== d.left) return { status: 400, error: 'only the player left over can sit out here' };
      d.out.push(d.left); d.left = null;
      return null;
    }
    if (op === 'back') {
      // someone who sat out plays again: with the player left over, if there is one
      if (!d.out.includes(body.player)) return { status: 400, error: 'that player is not sitting out' };
      if (d.groups) return { status: 409, error: 'the groups are made: make the pairs again' };
      d.out = d.out.filter(id => id !== body.player);
      if (d.left) {
        const p = refreshPair({ id: '', p: [d.left, body.player], s: 0, lock: false }, ps, cat);
        d.pairs.push(p); d.left = null; renumber(d.pairs, cat);
      } else d.left = body.player;
      return null;
    }
    if (op === 'partner') {
      // the player left over plays with someone the organizer picks from the roster
      const id = body.partner;
      if (!d.left) return { status: 400, error: 'nobody is left over' };
      if (d.groups) return { status: 409, error: 'the groups are made: make the pairs again' };
      if (typeof id !== 'string' || !ps.has(id) || id === d.left || inDraw(id)) return { status: 400, error: 'pick someone on the roster who is not in this draw' };
      const p = refreshPair({ id: '', p: [d.left, id], s: 0, lock: true, extra: id }, ps, cat);
      d.pairs.push(p); d.left = null; d.out = d.out.filter(x => x !== id);
      renumber(d.pairs, cat);
      return null;
    }
    if (op === 'groups') {
      if (hasScores(doc, cat)) return { status: 409, error: 'results are in: clear them first' };
      if (d.left) return { status: 409, error: 'someone is left over: they sit out or get a partner' };
      if (d.pairs.length < 2) return { status: 409, error: 'at least two pairs' };
      const options = E.groupOptions(d.pairs.length);
      let g = body.count;
      if (g === undefined || g === null) {
        const other = CATS.find(c => c !== cat);
        const plan = E.planGroups({ [cat]: d.pairs.length, [other]: doc.draw[other] ? doc.draw[other].pairs.length : 0 }, doc.settings);
        g = plan[cat] || options[0];
      }
      if (d.pairs.length === 2) g = 1;
      else if (!options.includes(g)) return { status: 400, error: 'groups: one of ' + options.join(', ') };
      resetGroups(doc, cat);
      d.groups = E.makeGroups(d.pairs.map(p => ({ id: p.id, s: p.s })), g, d.seed + ':g');
      for (const m of E.buildMatches(cat, d.groups, doc.settings.cats[cat].third)) {
        doc.matches.push(Object.assign(m, { day: null, start: null, court: 1, pin: false, score: null }));
      }
      return null;
    }
    if (op === 'clear') {
      if (hasScores(doc, cat)) return { status: 409, error: 'results are in: clear them first' };
      doc.draw[cat] = null;
      resetGroups(doc, cat);
      return null;
    }
    return { status: 400, error: 'unknown op' };
  }

  function makeSchedule(doc) {
    const s = doc.settings;
    const teams = teamsOf(doc), res = resolved(doc), ps = players(doc);
    const away = {};
    for (const p of ps.values()) if (p.e.away.length) away[p.id] = p.e.away;
    const input = doc.matches.map(m => ({
      id: m.id, cat: m.cat, stage: m.stage, g: m.g, r: m.r,
      players: m.stage === 'group' ? matchPlayers(m, res, teams) : [],
      day: m.day, start: m.start, court: m.court, fixed: !!(m.score || m.pin)
    }));
    const r = E.schedule({ days: E.days(s.first, s.last), windows: s.windows, courts: s.courts, finalsDays: s.finalsDays, minutes: { adult: s.cats.adult.minutes, kid: s.cats.kid.minutes }, matches: input, away });
    for (const m of doc.matches) {
      if (m.score || m.pin) continue;
      const p = r.placed[m.id];
      m.day = p ? p.day : null; m.start = p ? p.start : null; m.court = p ? p.court : 1;
    }
    doc.sched = { at: new Date().toISOString(), unplaced: r.unplaced, suggest: r.suggest, need: r.need, have: r.have };
  }

  // ---- routes: segs after /api/family/tenis ----
  async function handle(req, res, segs, me) {
    const method = req.method;
    const [ed, what, id] = segs;
    const n = segs.length;

    if (n === 0) {
      if (method !== 'GET') return send(res, 405, { error: 'method not allowed' });
      const editions = db.list(), cur = current();
      const doc = cur ? db.read(cur) : null;
      return send(res, 200, { editions, current: cur, view: doc ? view(doc, me) : null });
    }
    if (n === 1 && ed === 'next') {
      if (method !== 'GET') return send(res, 405, { error: 'method not allowed' });
      return send(res, 200, next(me));
    }
    if (!EDITION.test(ed || '')) return send(res, 404, { error: 'no such tournament' });
    if (n === 1) {
      if (method !== 'GET') return send(res, 405, { error: 'method not allowed' });
      const doc = db.read(ed);
      if (!doc) return send(res, 404, { error: 'no such tournament' });
      return send(res, 200, Object.assign({ editions: db.list(), current: ed }, { view: view(doc, me) }));
    }

    const routes = {
      settings: { n: 2, method: 'PUT', admin: true },
      players: { n: 3, method: 'PUT', admin: false },
      draw: { n: 3, method: 'POST', admin: true },
      schedule: { n: 2, method: 'POST', admin: true },
      matches: { n: 3, method: 'PUT', admin: true },
      score: { n: 3, method: 'PUT', admin: false },
      publish: { n: 2, method: 'PUT', admin: true }
    };
    const rt = Object.prototype.hasOwnProperty.call(routes, what) ? routes[what] : null;
    if (!rt || rt.n !== n) return send(res, 404, { error: 'not found' });
    if (method !== rt.method) return send(res, 405, { error: 'method not allowed' });
    if (rt.admin && !me.isAdmin) return send(res, 403, { error: 'only an admin can do this' });

    const r = await readJsonBody(req);
    if (r.error) return send(res, r.error, { error: 'bad request' });
    const body = r.body;
    if (!isPlainObject(body)) return send(res, 400, { error: 'send an object' });

    // From here on, one synchronous step: read, change, write.
    let doc = db.read(ed);
    if (what === 'settings') {
      const chk = checkSettings(body, doc ? doc.settings : defaults(ed));
      if (chk.error) return send(res, 400, { error: chk.error });
      if (!doc) doc = newDoc(ed, chk.settings);
      doc.settings = chk.settings;
      // days that are no longer in the tournament: away days dropped, matches off the schedule
      const ds = E.days(doc.settings.first, doc.settings.last);
      for (const pid of Object.keys(doc.players)) doc.players[pid].away = doc.players[pid].away.filter(d => ds.includes(d));
      for (const m of doc.matches) if (m.day && !ds.includes(m.day) && !m.score) { m.day = null; m.start = null; m.pin = false; }
      db.write(ed, doc);
      log('[family] tenis ' + ed + ': settings changed by ' + me.id);
      return send(res, 200, view(doc, me));
    }
    if (!doc) return send(res, 404, { error: 'no such tournament' });

    if (what === 'players') {
      if (!MEMBER_ID.test(id || '')) return send(res, 404, { error: 'no such member' });
      const ps = players(doc);
      if (!ps.has(id)) return send(res, 404, { error: 'no such member' });
      if (!me.isAdmin && !editable(me, doc, ps).has(id)) return send(res, 403, { error: 'you can change only your own entry and your kids\'' });
      if (body.cat !== undefined && !me.isAdmin) return send(res, 403, { error: 'only an admin sets a category' });
      const e = Object.assign({}, entry(doc, id));
      e.away = e.away.slice();
      if (body.status !== undefined) { if (!STATUS.includes(body.status)) return send(res, 400, { error: 'status is yes, no or maybe' }); e.status = body.status; }
      if (body.level !== undefined) { if (body.level !== null && !int(body.level, 1, 5)) return send(res, 400, { error: 'level is 1 to 5' }); e.level = body.level; }
      if (body.away !== undefined) {
        const ds = E.days(doc.settings.first, doc.settings.last);
        if (!Array.isArray(body.away) || body.away.length > ds.length || body.away.some(d => typeof d !== 'string' || !ds.includes(d))) return send(res, 400, { error: 'days away are days of the tournament' });
        e.away = [...new Set(body.away)].sort();
      }
      if (body.note !== undefined) { if (typeof body.note !== 'string' || body.note.length > 500) return send(res, 400, { error: 'a short note' }); e.note = cleanText(body.note, 140); }
      if (body.cat !== undefined) {
        if (body.cat === null) delete e.cat;
        else if (['adult', 'kid', 'none'].includes(body.cat)) e.cat = body.cat;
        else return send(res, 400, { error: 'category is adult, kid, none or null' });
      }
      e.at = new Date().toISOString(); e.by = me.id;
      doc.players[id] = e;
      db.write(ed, doc);
      log('[family] tenis ' + ed + ': an entry changed by ' + me.id);
      return send(res, 200, view(doc, me));
    }

    if (what === 'draw') {
      if (!CATS.includes(id)) return send(res, 404, { error: 'no such category' });
      if (!doc.settings.first) return send(res, 409, { error: 'set the days first' });
      const err = drawOp(doc, id, body);
      if (err) return send(res, err.status, { error: err.error });
      db.write(ed, doc);
      log('[family] tenis ' + ed + ': draw ' + id + ' ' + cleanText(body.op, 12) + ' by ' + me.id);
      return send(res, 200, view(doc, me));
    }

    if (what === 'schedule') {
      if (body.op === 'make') makeSchedule(doc);
      else if (body.op === 'clear') {
        for (const m of doc.matches) if (!m.score) { m.day = null; m.start = null; m.court = 1; m.pin = false; }
        doc.sched = null;
      } else return send(res, 400, { error: 'op is make or clear' });
      db.write(ed, doc);
      log('[family] tenis ' + ed + ': schedule ' + body.op + ' by ' + me.id);
      return send(res, 200, view(doc, me));
    }

    if (what === 'matches') {
      const m = doc.matches.find(x => x.id === id);
      if (!m) return send(res, 404, { error: 'no such match' });
      if (body.day === null) { m.day = null; m.start = null; m.pin = false; }
      else {
        const ds = E.days(doc.settings.first, doc.settings.last);
        const st = E.toMin(body.start);
        const court = body.court === undefined ? 1 : body.court;
        if (!ds.includes(body.day) || st === null || !int(court, 1, doc.settings.courts)) return send(res, 400, { error: 'a day of the tournament, a time (HH:MM) and a court' });
        const L = doc.settings.cats[m.cat].minutes;
        if (st < 6 * 60 || st + L > 24 * 60) return send(res, 400, { error: 'between 06:00 and midnight' });
        const clash = doc.matches.find(x => x !== m && x.day === body.day && (x.court || 1) === court && E.toMin(x.start) !== null &&
          E.toMin(x.start) < st + L && st < E.toMin(x.start) + doc.settings.cats[x.cat].minutes);
        if (clash) return send(res, 409, { error: 'the court is taken then', match: clash.id });
        m.day = body.day; m.start = E.toTime(st); m.court = court; m.pin = true;
      }
      db.write(ed, doc);
      log('[family] tenis ' + ed + ': a match moved by ' + me.id);
      return send(res, 200, view(doc, me));
    }

    if (what === 'score') {
      const m = doc.matches.find(x => x.id === id);
      if (!m) return send(res, 404, { error: 'no such match' });
      if (!doc.published && !me.isAdmin) return send(res, 403, { error: 'the draw is not published' });
      const teams = teamsOf(doc), rs = resolved(doc);
      const t = rs[m.cat].teams[m.id];
      if (!t) return send(res, 409, { error: 'the teams of this match are not known yet' });
      if (!me.isAdmin && !matchPlayers(m, rs, teams).includes(me.id)) return send(res, 403, { error: 'only an admin or a player in this match' });
      // a result the next round already depends on stays until that one is cleared
      const later = doc.matches.filter(x => x.cat === m.cat && x.score && x !== m && (
        (m.stage === 'group' && x.stage !== 'group') ||
        (x.src || []).some(sv => sv === 'w:' + m.id || sv === 'l:' + m.id)));
      if (later.length) return send(res, 409, { error: 'a later match has its result: clear that one first' });
      if (body.sets === null) m.score = null;
      else {
        const sc = E.checkScore(body.sets);
        if (!sc.ok) return send(res, 400, { error: sc.error });
        m.score = { sets: sc.sets, by: me.id, at: new Date().toISOString() };
      }
      db.write(ed, doc);
      log('[family] tenis ' + ed + ': a result ' + (m.score ? 'entered' : 'cleared') + ' by ' + me.id);
      return send(res, 200, view(doc, me));
    }

    if (what === 'publish') {
      if (typeof body.published !== 'boolean') return send(res, 400, { error: 'send { published: true|false }' });
      doc.published = body.published;
      db.write(ed, doc);
      log('[family] tenis ' + ed + ': ' + (doc.published ? 'published' : 'unpublished') + ' by ' + me.id);
      return send(res, 200, view(doc, me));
    }
    return send(res, 404, { error: 'not found' });
  }

  return { handle, next };
}

module.exports = { create, checkSettings, defaults };
