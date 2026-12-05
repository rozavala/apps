/* ================================================================
   NAVIDAD — the family's Christmas play and lunch, on the server
   (vps/family-navidad.js; the family site only, see vps/FAMILY_SITE.md)

   One JSON file per Christmas (a year), so next year is a new one and
   this one stays:

     DATA_DIR/_navidad/<year>.json
       { v: 1, id: '2026',
         settings: { title, date: 'YYYY-MM-DD', time: 'HH:MM' | '', place,
                     mapUrl: 'https://…' | '', closet: '' | 'Casa de los abuelos',
                     program: [{ time: 'HH:MM' | '', text }] },
         roles:    [{ id, name, group, art, member: <member id> | null,
                      costume: [{ id, text }] }],
         costume:  { <role id>: { items: { <item id>: 'falta' | 'closet' | 'listo' }, note, at, by } },
         script:   [{ id, type: 'scene' | 'stage' | 'line' | 'song',
                      roles: [role ids], groups: [group ids], label, text, lyrics }],
         rsvp:     { <member id>: { status: 'yes' | 'no' | 'maybe', at, by } },
         bring:    [{ id, text, note, by: <member id> | null, owner: <member id> | null }],
         updatedAt }
     DATA_DIR/.history/_navidad/<year>/   the copy each write replaced (the last 30)

   group: one of js/navidad-engine.js GROUPS (familia, reyes, pastores,
   angeles, animales, posaderos, otros); art: one of its ARTS (maria,
   jose, bebe, rey, pastor, angel, burro, vaca, oveja, gallina, posadero,
   arbol, estrella, narrador, otro). Ids of roles, costume items, script
   items and bring items are 1-24 letters, digits, '_' or '-' (the server
   makes them; a hand-written file may use readable ones). In a script
   item, `roles`, `groups` and `label` count only for lines and songs, and
   `lyrics` only for songs. A bring item's `owner` is who added it (null:
   the organizer) and `by` who brings it (null: nobody yet). `closet` is
   where costumes are kept ("Casa de los abuelos"): an item ticked 'closet'
   will be taken from there ("Lo saco de …"); it is offered only while a
   closet is set, and only 'listo' counts as done.

   Why a file of its own (like Tenis): every field is checked here and
   each person may change only some entries. Writes are atomic (a
   temporary file, then a rename) and happen in one synchronous step
   after the body is read, so two requests never interleave. The file is
   re-read and normalized on every request, so a hand edit takes effect
   at once (and a bad entry is dropped, never served).

   Who may do what (all of it only while the app is turned on):
     - everyone signed in reads everything;
     - a person answers the RSVP for themselves and their own kids, and
       ticks the costume checklist and note of the roles played by
       themselves or their own kids (vps/family-kin.js: tree parents; a
       kid is under 18 on the day or does not sign in);
     - a person claims a bring item for themselves ("Lo llevo yo") or
       lets it go, and adds an item they will bring (it is theirs: they
       or an admin may change or delete it);
     - admins (FAMILY_ADMINS): the settings and program, the roles and
       who plays them, the costume lists, the script and songs, the
       organizer's bring items, and anything above for anyone.
   ================================================================ */
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const E = require('../js/navidad-engine.js');
const kin = require('./family-kin.js');

const EDITION = /^20\d{2}$/;
const MEMBER_ID = /^p[a-f0-9]{12}$/;
const ITEM_ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,23}$/;
const STATUS = ['yes', 'no', 'maybe'];
const TICK = ['falta', 'closet', 'listo'];
const GROUP_IDS = E.GROUPS.map(g => g.id);
const ART_IDS = E.ARTS.map(a => a.id);
const LIMITS = {
  roles: 100, costume: 20, script: 600, bring: 100, ownBring: 10, program: 30, lineRoles: 40,
  title: 80, place: 120, url: 500, closet: 60, progText: 120, roleName: 40, itemText: 50, note: 140,
  text: 600, label: 60, songTitle: 120, lyrics: 4000, bringText: 60, bringNote: 80
};
const HISTORY_KEEP = 30;
const HUB_DAYS = 30;
const TZ = 'America/Santiago';   // the family's clock for "today" (the hub card)

function cleanText(v, max) {
  return String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}
// Lyrics keep their line breaks (at most one blank line in a row).
function cleanLyrics(v, max) {
  return String(v == null ? '' : v).replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u2028\u2029]/g, ' ')
    .split('\n').map(l => l.replace(/\s+/g, ' ').trim()).join('\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, max);
}
function isPlainObject(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }
function readJson(file) { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; } }
function str(v) { return typeof v === 'string'; }
function httpsUrl(u) {
  const s = String(u || '').trim();
  if (!s) return '';
  if (s.length > LIMITS.url || !/^https:\/\/[^\s"'<>\\]+$/i.test(s)) return null;
  try { return new URL(s).protocol === 'https:' ? s : null; } catch { return null; }
}
function newId(prefix, taken) {
  let id;
  do { id = prefix + crypto.randomBytes(4).toString('hex'); } while (taken.has(id));
  return id;
}

function defaults(ed) {
  return { title: 'Navidad ' + ed, date: ed + '-12-24', time: '', place: '', mapUrl: '', closet: '', program: [] };
}

// ---------------------------------------------------------------
// Checks: each returns { value } or { error }
// ---------------------------------------------------------------
function checkSettings(body, cur) {
  if (!isPlainObject(body)) return { error: 'send the settings as an object' };
  const s = JSON.parse(JSON.stringify(cur));
  if (body.title !== undefined) { const t = cleanText(body.title, LIMITS.title); if (!t) return { error: 'a title is needed' }; s.title = t; }
  if (body.date !== undefined) { if (!E.validDay(body.date)) return { error: 'date must be a day (YYYY-MM-DD)' }; s.date = body.date; }
  if (body.time !== undefined) { if (body.time !== '' && !E.validTime(body.time)) return { error: 'time is HH:MM (or empty)' }; s.time = body.time; }
  if (body.place !== undefined) { if (!str(body.place)) return { error: 'place is text' }; s.place = cleanText(body.place, LIMITS.place); }
  if (body.closet !== undefined) {
    if (!str(body.closet) || cleanText(body.closet, 1000).length > LIMITS.closet) return { error: 'the closet is a short text, at most ' + LIMITS.closet + ' characters' };
    s.closet = cleanText(body.closet, LIMITS.closet);
  }
  if (body.mapUrl !== undefined) {
    const u = httpsUrl(body.mapUrl);
    if (u === null) return { error: 'the map link must be an https address' };
    s.mapUrl = u;
  }
  if (body.program !== undefined) {
    if (!Array.isArray(body.program) || body.program.length > LIMITS.program) return { error: 'at most ' + LIMITS.program + ' items in the program' };
    const p = [];
    for (const x of body.program) {
      if (!isPlainObject(x)) return { error: 'a program item is { time, text }' };
      const time = x.time == null ? '' : x.time;
      if (time !== '' && !E.validTime(time)) return { error: 'a program time is HH:MM (or empty)' };
      const text = cleanText(x.text, LIMITS.progText);
      if (!text) return { error: 'a program item needs its text' };
      p.push({ time, text });
    }
    s.program = p;
  }
  if (!E.validDay(s.date)) return { error: 'a date is needed' };
  return { value: s };
}

// A role from an admin: { name, group, art, member, costume: [{ id?, text }] }. `members` is the roster's ids.
function checkRole(body, cur, members) {
  if (!isPlainObject(body)) return { error: 'send the role as an object' };
  const r = cur ? JSON.parse(JSON.stringify(cur)) : { id: '', name: '', group: 'otros', art: 'otro', member: null, costume: [] };
  if (body.name !== undefined || !cur) { const n = cleanText(body.name, LIMITS.roleName); if (!n) return { error: 'a role needs a name' }; r.name = n; }
  if (body.group !== undefined) { if (!GROUP_IDS.includes(body.group)) return { error: 'group is one of ' + GROUP_IDS.join(', ') }; r.group = body.group; }
  if (body.art !== undefined) { if (!ART_IDS.includes(body.art)) return { error: 'art is one of ' + ART_IDS.join(', ') }; r.art = body.art; }
  if (body.member !== undefined) {
    if (body.member === null || body.member === '') r.member = null;
    else if (cur && body.member === cur.member) r.member = cur.member;   // kept, even if they left the roster
    else if (!str(body.member) || !MEMBER_ID.test(body.member) || !members.has(body.member)) return { error: 'that member is not on the roster' };
    else r.member = body.member;
  }
  if (body.costume !== undefined) {
    if (!Array.isArray(body.costume) || body.costume.length > LIMITS.costume) return { error: 'at most ' + LIMITS.costume + ' costume items' };
    const taken = new Set(), out = [];
    for (const x of body.costume) {
      if (!isPlainObject(x)) return { error: 'a costume item is { text }' };
      const text = cleanText(x.text, LIMITS.itemText);
      if (!text) return { error: 'a costume item needs its text' };
      let id = str(x.id) && ITEM_ID.test(x.id) && !taken.has(x.id) ? x.id : '';
      if (x.id !== undefined && x.id !== null && !id) return { error: 'bad costume item id' };
      if (!id) id = newId('c', new Set([...taken, ...body.costume.map(y => y && y.id).filter(str)]));
      taken.add(id);
      out.push({ id, text });
    }
    r.costume = out;
  }
  return { value: r };
}

// A script item from an admin. `roleIds` is the set of the edition's roles.
function checkLine(body, cur, roleIds) {
  if (!isPlainObject(body)) return { error: 'send the line as an object' };
  const l = cur ? JSON.parse(JSON.stringify(cur)) : { id: '', type: 'line', roles: [], groups: [], label: '', text: '', lyrics: '' };
  if (body.type !== undefined) { if (!E.TYPES.includes(body.type)) return { error: 'type is one of ' + E.TYPES.join(', ') }; l.type = body.type; }
  if (body.text !== undefined || !cur) {
    if (!str(body.text)) return { error: 'the text is needed' };
    if (body.text.length > LIMITS.text * 2) return { error: 'the text is too long' };
    l.text = cleanText(body.text, l.type === 'song' ? LIMITS.songTitle : LIMITS.text);
  }
  if (body.roles !== undefined) {
    if (!Array.isArray(body.roles) || body.roles.length > LIMITS.lineRoles || body.roles.some(id => !str(id) || !roleIds.has(id))) return { error: 'roles are roles of this play' };
    l.roles = [...new Set(body.roles)];
  }
  if (body.groups !== undefined) {
    if (!Array.isArray(body.groups) || body.groups.some(g => !GROUP_IDS.includes(g))) return { error: 'groups are ' + GROUP_IDS.join(', ') };
    l.groups = [...new Set(body.groups)];
  }
  if (body.label !== undefined) { if (!str(body.label)) return { error: 'label is text' }; l.label = cleanText(body.label, LIMITS.label); }
  if (body.lyrics !== undefined) {
    if (!str(body.lyrics) || body.lyrics.length > LIMITS.lyrics * 2) return { error: 'lyrics are text, at most ' + LIMITS.lyrics + ' characters' };
    l.lyrics = cleanLyrics(body.lyrics, LIMITS.lyrics);
  }
  if (l.type === 'song') l.text = l.text.slice(0, LIMITS.songTitle);
  if (!l.text) return { error: 'the text is needed' };
  if (l.type === 'scene' || l.type === 'stage') { l.roles = []; l.groups = []; l.label = ''; }
  if (l.type !== 'song') l.lyrics = '';
  return { value: l };
}

// ---------------------------------------------------------------
// The store: one file per edition, atomic writes, a history
// ---------------------------------------------------------------
function store(dataDir) {
  const dir = path.join(dataDir, '_navidad');
  const histDir = path.join(dataDir, '.history', '_navidad');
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
      } catch (e) { console.warn('[family] navidad: could not keep a history copy: ' + e.message); }
    }
    doc.updatedAt = new Date().toISOString();
    const tmp = f + '.' + process.pid + '.part';
    fs.writeFileSync(tmp, JSON.stringify(doc, null, 1));
    fs.renameSync(tmp, f);
  }
  return { list, read, write };
}

// What is on disk was written by this file or by hand; read it defensively:
// a bad entry is dropped (or its bad field reset), never served.
function normalize(ed, d) {
  const base = defaults(ed);
  const st = isPlainObject(d.settings) ? d.settings : {};
  const settings = Object.assign({}, base);
  if (str(st.title) && cleanText(st.title, LIMITS.title)) settings.title = cleanText(st.title, LIMITS.title);
  if (E.validDay(st.date)) settings.date = st.date;
  if (E.validTime(st.time)) settings.time = st.time;
  if (str(st.place)) settings.place = cleanText(st.place, LIMITS.place);
  if (str(st.closet)) settings.closet = cleanText(st.closet, LIMITS.closet);
  if (httpsUrl(st.mapUrl)) settings.mapUrl = httpsUrl(st.mapUrl);
  if (Array.isArray(st.program)) {
    settings.program = st.program.filter(x => isPlainObject(x) && cleanText(x.text, LIMITS.progText))
      .slice(0, LIMITS.program).map(x => ({ time: E.validTime(x.time) ? x.time : '', text: cleanText(x.text, LIMITS.progText) }));
  }
  const doc = { v: 1, id: ed, settings, roles: [], costume: {}, script: [], rsvp: {}, bring: [], updatedAt: str(d.updatedAt) ? d.updatedAt : '' };

  const roleIds = new Set();
  for (const r of Array.isArray(d.roles) ? d.roles : []) {
    if (doc.roles.length >= LIMITS.roles) break;
    if (!isPlainObject(r) || !str(r.id) || !ITEM_ID.test(r.id) || roleIds.has(r.id)) continue;
    const name = cleanText(r.name, LIMITS.roleName);
    if (!name) continue;
    const items = [], itemIds = new Set();
    for (const c of Array.isArray(r.costume) ? r.costume : []) {
      if (items.length >= LIMITS.costume) break;
      if (!isPlainObject(c) || !str(c.id) || !ITEM_ID.test(c.id) || itemIds.has(c.id)) continue;
      const text = cleanText(c.text, LIMITS.itemText);
      if (!text) continue;
      itemIds.add(c.id);
      items.push({ id: c.id, text });
    }
    roleIds.add(r.id);
    doc.roles.push({
      id: r.id, name,
      group: GROUP_IDS.includes(r.group) ? r.group : 'otros',
      art: ART_IDS.includes(r.art) ? r.art : 'otro',
      member: str(r.member) && MEMBER_ID.test(r.member) ? r.member : null,
      costume: items
    });
  }

  if (isPlainObject(d.costume)) {
    for (const r of doc.roles) {
      const c = d.costume[r.id];
      if (!isPlainObject(c)) continue;
      const items = {};
      if (isPlainObject(c.items)) for (const it of r.costume) if (TICK.includes(c.items[it.id])) items[it.id] = c.items[it.id];
      doc.costume[r.id] = { items, note: cleanText(c.note, LIMITS.note), at: str(c.at) ? c.at : '', by: str(c.by) ? c.by : '' };
    }
  }

  const lineIds = new Set();
  for (const l of Array.isArray(d.script) ? d.script : []) {
    if (doc.script.length >= LIMITS.script) break;
    if (!isPlainObject(l) || !str(l.id) || !ITEM_ID.test(l.id) || lineIds.has(l.id) || !E.TYPES.includes(l.type)) continue;
    const spoken = l.type === 'line' || l.type === 'song';
    const text = cleanText(l.text, l.type === 'song' ? LIMITS.songTitle : LIMITS.text);
    if (!text) continue;
    lineIds.add(l.id);
    doc.script.push({
      id: l.id, type: l.type,
      roles: spoken && Array.isArray(l.roles) ? [...new Set(l.roles.filter(x => str(x) && roleIds.has(x)))].slice(0, LIMITS.lineRoles) : [],
      groups: spoken && Array.isArray(l.groups) ? [...new Set(l.groups.filter(g => GROUP_IDS.includes(g)))] : [],
      label: spoken ? cleanText(l.label, LIMITS.label) : '',
      text,
      lyrics: l.type === 'song' ? cleanLyrics(l.lyrics, LIMITS.lyrics) : ''
    });
  }

  if (isPlainObject(d.rsvp)) {
    for (const id of Object.keys(d.rsvp)) {
      const x = d.rsvp[id];
      if (!MEMBER_ID.test(id) || !isPlainObject(x) || !STATUS.includes(x.status)) continue;
      doc.rsvp[id] = { status: x.status, at: str(x.at) ? x.at : '', by: str(x.by) ? x.by : '' };
    }
  }

  const bringIds = new Set();
  for (const b of Array.isArray(d.bring) ? d.bring : []) {
    if (doc.bring.length >= LIMITS.bring) break;
    if (!isPlainObject(b) || !str(b.id) || !ITEM_ID.test(b.id) || bringIds.has(b.id)) continue;
    const text = cleanText(b.text, LIMITS.bringText);
    if (!text) continue;
    bringIds.add(b.id);
    doc.bring.push({
      id: b.id, text, note: cleanText(b.note, LIMITS.bringNote),
      by: str(b.by) && MEMBER_ID.test(b.by) ? b.by : null,
      owner: str(b.owner) && MEMBER_ID.test(b.owner) ? b.owner : null
    });
  }
  return doc;
}

function newDoc(ed, settings) {
  return { v: 1, id: ed, settings, roles: [], costume: {}, script: [], rsvp: {}, bring: [], updatedAt: '' };
}

// ---------------------------------------------------------------
// The handler
// ---------------------------------------------------------------
/**
 * deps: { dataDir, roster: () => [{ id, name, signsIn, treeId?, birthday? }],
 *         person: (treeId) => { parents: string[] } | null, send, readJsonBody, log, now? }
 */
function create(deps) {
  const db = store(deps.dataDir);
  const send = deps.send, readJsonBody = deps.readJsonBody, log = deps.log || (() => {});
  const now = deps.now || (() => new Date());

  function current() { const l = db.list(); return l.length ? l[l.length - 1] : null; }

  // Everyone on the roster, with their age on the day and their tree parents.
  function people(doc) {
    const day = doc ? doc.settings.date : E.localDay(TZ, now());
    const out = new Map();
    for (const r of deps.roster()) {
      const tp = r.treeId ? deps.person(r.treeId) : null;
      out.set(r.id, {
        id: r.id, name: r.name, nick: r.nick || '', signsIn: !!r.signsIn, treeId: r.treeId || null,
        parents: tp ? tp.parents.slice() : [], age: E.ageOn(r.birthday, day)
      });
    }
    return out;
  }
  function editable(me, ps) { return kin.ownAndKids(me, ps.values(), kin.ADULT_AGE); }
  // A kid's age is on the poster; a grown-up's is not shown (to admins neither: nothing needs it).
  function shownAge(p) { return p && p.age !== null && p.age < kin.ADULT_AGE ? p.age : null; }

  function view(doc, me) {
    const ps = people(doc);
    const mine = editable(me, ps);
    const admin = !!me.isAdmin;
    const roles = doc.roles.map(r => {
      const p = r.member ? ps.get(r.member) : null;
      const o = Object.assign({}, r, { costume: r.costume.map(c => Object.assign({}, c)), who: p ? p.name : null, age: shownAge(p) });
      if (p && p.nick) o.nick = p.nick;
      if (r.member && !p) o.member = null;                      // no longer on the roster
      if (admin || (o.member && mine.has(o.member))) o.edit = true;
      return o;
    });
    const list = [];
    for (const p of ps.values()) {
      const o = { id: p.id, name: p.name };
      if (p.nick) o.nick = p.nick;
      const a = shownAge(p);
      if (a !== null) o.age = a;
      if (mine.has(p.id)) o.mine = true;
      list.push(o);
    }
    list.sort((x, y) => x.name.localeCompare(y.name, 'es'));
    const rsvp = {};
    for (const id of Object.keys(doc.rsvp)) if (ps.has(id)) rsvp[id] = doc.rsvp[id].status;
    return {
      id: doc.id, admin, me: me.id, settings: doc.settings, roles,
      costume: doc.costume, script: doc.script, rsvp,
      bring: doc.bring.map(b => Object.assign({}, b, { mine: b.by === me.id, own: b.owner === me.id })),
      people: list
    };
  }

  // The hub's card: from 30 days before the day until the day itself.
  function next(me) {
    const ed = current();
    const doc = ed ? db.read(ed) : null;
    if (!doc) return { show: false };
    const today = E.localDay(TZ, now());
    const left = E.dayNum(doc.settings.date) - E.dayNum(today);
    if (left < 0 || left > HUB_DAYS) return { show: false };
    const ps = people(doc);
    const mine = editable(me, ps);
    const s = doc.settings;
    const roles = doc.roles.filter(r => r.member && mine.has(r.member)).map(r => {
      const p = E.progress(r, doc.costume[r.id], !!s.closet);
      const who = ps.get(r.member);
      return Object.assign({ id: r.id, name: r.name, art: r.art, group: r.group, member: r.member, who: who.name, age: shownAge(who), done: p.done, total: p.total },
        who.nick ? { nick: who.nick } : {});
    });
    const ids = [...mine].sort((a, b) => (a === me.id ? -1 : b === me.id ? 1 : ps.get(a).name.localeCompare(ps.get(b).name, 'es')));
    return {
      show: true, id: doc.id, title: s.title, date: s.date, time: s.time, place: s.place, left,
      roles,
      rsvp: ids.map(id => Object.assign({ id, name: ps.get(id).name, status: doc.rsvp[id] ? doc.rsvp[id].status : null }, ps.get(id).nick ? { nick: ps.get(id).nick } : {}))
    };
  }

  // ---- routes: segs after /api/family/navidad ----
  async function handle(req, res, segs, me) {
    const method = req.method;
    const [ed, what, id] = segs;
    const n = segs.length;

    if (n === 0) {
      if (method !== 'GET') return send(res, 405, { error: 'method not allowed' });
      const cur = current();
      const doc = cur ? db.read(cur) : null;
      return send(res, 200, { editions: db.list(), current: cur, view: doc ? view(doc, me) : null });
    }
    if (n === 1 && ed === 'next') {
      if (method !== 'GET') return send(res, 405, { error: 'method not allowed' });
      return send(res, 200, next(me));
    }
    if (!EDITION.test(ed || '')) return send(res, 404, { error: 'no such Christmas' });
    if (n === 1) {
      if (method !== 'GET') return send(res, 405, { error: 'method not allowed' });
      const doc = db.read(ed);
      if (!doc) return send(res, 404, { error: 'no such Christmas' });
      return send(res, 200, { editions: db.list(), current: ed, view: view(doc, me) });
    }

    // what: [segments, methods, admin only]
    const routes = {
      settings: { n: [2], methods: ['PUT'], admin: true },
      roles: { n: [2, 3], methods: ['POST', 'PUT', 'DELETE'], admin: true },
      script: { n: [2, 3], methods: ['POST', 'PUT', 'DELETE'], admin: true },
      costume: { n: [3], methods: ['PUT'], admin: false },
      rsvp: { n: [3], methods: ['PUT'], admin: false },
      bring: { n: [2, 3], methods: ['POST', 'PUT', 'DELETE'], admin: false }
    };
    const rt = Object.prototype.hasOwnProperty.call(routes, what) ? routes[what] : null;
    if (!rt || !rt.n.includes(n)) return send(res, 404, { error: 'not found' });
    if (!rt.methods.includes(method) || (n === 2 && method !== 'POST' && what !== 'settings') || (n === 3 && method === 'POST')) return send(res, 405, { error: 'method not allowed' });
    if (rt.admin && !me.isAdmin) return send(res, 403, { error: 'only an admin can do this' });

    let body = {};
    if (method !== 'DELETE') {
      const r = await readJsonBody(req);
      if (r.error) return send(res, r.error, { error: 'bad request' });
      body = r.body;
      if (!isPlainObject(body)) return send(res, 400, { error: 'send an object' });
    }

    // From here on, one synchronous step: read, change, write.
    let doc = db.read(ed);
    const done = (msg) => {
      db.write(ed, doc);
      log('[family] navidad ' + ed + ': ' + msg + ' by ' + me.id);
      return send(res, 200, view(doc, me));
    };

    if (what === 'settings') {
      const chk = checkSettings(body, doc ? doc.settings : defaults(ed));
      if (chk.error) return send(res, 400, { error: chk.error });
      if (!doc) {
        doc = newDoc(ed, chk.value);
        // a new Christmas may start from another year's cast list and script (no one in them, nothing ticked)
        if (body.copyFrom !== undefined) {
          const from = EDITION.test(String(body.copyFrom)) && body.copyFrom !== ed ? db.read(body.copyFrom) : null;
          if (!from) return send(res, 400, { error: 'nothing to copy from that year' });
          doc.roles = from.roles.map(r => Object.assign({}, r, { member: null, costume: r.costume.map(c => Object.assign({}, c)) }));
          doc.script = from.script.map(l => Object.assign({}, l, { roles: l.roles.slice(), groups: l.groups.slice() }));
        }
      }
      doc.settings = chk.value;
      return done('settings changed');
    }
    if (!doc) return send(res, 404, { error: 'no such Christmas' });

    if (what === 'roles') {
      const members = new Set(people(doc).keys());
      if (method === 'POST') {
        if (doc.roles.length >= LIMITS.roles) return send(res, 400, { error: 'at most ' + LIMITS.roles + ' roles' });
        const chk = checkRole(body, null, members);
        if (chk.error) return send(res, 400, { error: chk.error });
        chk.value.id = newId('r', new Set(doc.roles.map(r => r.id)));
        doc.roles.push(chk.value);
        return done('a role added');
      }
      const i = doc.roles.findIndex(r => r.id === id);
      if (i < 0) return send(res, 404, { error: 'no such role' });
      if (method === 'DELETE') {
        doc.roles.splice(i, 1);
        delete doc.costume[id];
        for (const l of doc.script) l.roles = l.roles.filter(x => x !== id);
        return done('a role removed');
      }
      if (body.pos !== undefined) {
        if (!Number.isInteger(body.pos) || body.pos < 0 || body.pos >= doc.roles.length) return send(res, 400, { error: 'pos is a place in the list' });
        const [r] = doc.roles.splice(i, 1);
        doc.roles.splice(body.pos, 0, r);
        if (Object.keys(body).length === 1) return done('a role moved');
      }
      const j = doc.roles.findIndex(r => r.id === id);
      const chk = checkRole(body, doc.roles[j], members);
      if (chk.error) return send(res, 400, { error: chk.error });
      doc.roles[j] = chk.value;
      const c = doc.costume[id];
      if (c) for (const k of Object.keys(c.items)) if (!chk.value.costume.some(x => x.id === k)) delete c.items[k];
      return done('a role changed');
    }

    if (what === 'script') {
      const roleIds = new Set(doc.roles.map(r => r.id));
      if (method === 'POST') {
        if (doc.script.length >= LIMITS.script) return send(res, 400, { error: 'at most ' + LIMITS.script + ' script items' });
        let at = doc.script.length;
        if (body.after !== undefined) {
          if (body.after === null) at = 0;
          else {
            const k = doc.script.findIndex(l => l.id === body.after);
            if (k < 0) return send(res, 400, { error: 'no such line to add after' });
            at = k + 1;
          }
        }
        const chk = checkLine(body, null, roleIds);
        if (chk.error) return send(res, 400, { error: chk.error });
        chk.value.id = newId('l', new Set(doc.script.map(l => l.id)));
        doc.script.splice(at, 0, chk.value);
        return done('a script item added');
      }
      const i = doc.script.findIndex(l => l.id === id);
      if (i < 0) return send(res, 404, { error: 'no such script item' });
      if (method === 'DELETE') { doc.script.splice(i, 1); return done('a script item removed'); }
      if (body.pos !== undefined) {
        if (!Number.isInteger(body.pos) || body.pos < 0 || body.pos >= doc.script.length) return send(res, 400, { error: 'pos is a place in the script' });
        const [l] = doc.script.splice(i, 1);
        doc.script.splice(body.pos, 0, l);
        if (Object.keys(body).length === 1) return done('a script item moved');
      }
      const j = doc.script.findIndex(l => l.id === id);
      const chk = checkLine(body, doc.script[j], roleIds);
      if (chk.error) return send(res, 400, { error: chk.error });
      doc.script[j] = chk.value;
      return done('a script item changed');
    }

    const ps = people(doc);
    const mine = editable(me, ps);

    if (what === 'costume') {
      const role = doc.roles.find(r => r.id === id);
      if (!role) return send(res, 404, { error: 'no such role' });
      if (!me.isAdmin && !(role.member && mine.has(role.member))) return send(res, 403, { error: 'only for your own costume or your kids\'' });
      const c = doc.costume[id] ? JSON.parse(JSON.stringify(doc.costume[id])) : { items: {}, note: '', at: '', by: '' };
      if (body.items !== undefined) {
        if (!isPlainObject(body.items)) return send(res, 400, { error: 'items is { <item id>: falta | listo }' });
        for (const k of Object.keys(body.items)) {
          if (!role.costume.some(x => x.id === k)) return send(res, 400, { error: 'no such costume item' });
          if (!TICK.includes(body.items[k])) return send(res, 400, { error: 'an item is falta, closet or listo' });
          if (body.items[k] === 'closet' && !doc.settings.closet) return send(res, 400, { error: 'no closet is set' });
          c.items[k] = body.items[k];
        }
      }
      if (body.note !== undefined) {
        if (!str(body.note) || body.note.length > LIMITS.note * 3) return send(res, 400, { error: 'a short note' });
        c.note = cleanText(body.note, LIMITS.note);
      }
      c.at = new Date().toISOString(); c.by = me.id;
      doc.costume[id] = c;
      return done('a costume ticked');
    }

    if (what === 'rsvp') {
      if (!MEMBER_ID.test(id || '') || !ps.has(id)) return send(res, 404, { error: 'no such member' });
      if (!me.isAdmin && !mine.has(id)) return send(res, 403, { error: 'only for yourself or your kids' });
      if (body.status === null) delete doc.rsvp[id];
      else if (STATUS.includes(body.status)) doc.rsvp[id] = { status: body.status, at: new Date().toISOString(), by: me.id };
      else return send(res, 400, { error: 'status is yes, no, maybe or null' });
      return done('an answer');
    }

    if (what === 'bring') {
      if (method === 'POST') {
        if (doc.bring.length >= LIMITS.bring) return send(res, 400, { error: 'at most ' + LIMITS.bring + ' items' });
        const text = cleanText(body.text, LIMITS.bringText);
        if (!str(body.text) || !text) return send(res, 400, { error: 'what is it?' });
        if (body.note !== undefined && !str(body.note)) return send(res, 400, { error: 'a note is text' });
        // an admin's item is the organizer's list (nobody brings it yet) unless they add it as their own
        const own = !me.isAdmin || body.mine === true;
        if (own && !me.isAdmin && doc.bring.filter(b => b.owner === me.id).length >= LIMITS.ownBring) return send(res, 400, { error: 'at most ' + LIMITS.ownBring + ' items of your own' });
        doc.bring.push({ id: newId('b', new Set(doc.bring.map(b => b.id))), text, note: cleanText(body.note, LIMITS.bringNote), by: own ? me.id : null, owner: own ? me.id : null });
        return done('a bring item added');
      }
      const b = doc.bring.find(x => x.id === id);
      if (!b) return send(res, 404, { error: 'no such item' });
      const owns = me.isAdmin || b.owner === me.id;
      if (method === 'DELETE') {
        if (!owns) return send(res, 403, { error: 'only an admin or who added it' });
        doc.bring = doc.bring.filter(x => x !== b);
        return done('a bring item removed');
      }
      if (body.claim !== undefined) {
        if (typeof body.claim !== 'boolean') return send(res, 400, { error: 'claim is true or false' });
        if (body.claim) {
          if (b.by && b.by !== me.id) return send(res, 409, { error: 'someone else brings it' });
          if (!ps.has(me.id)) return send(res, 400, { error: 'you are not on the roster' });
          b.by = me.id;
        } else {
          if (b.by !== me.id && !me.isAdmin) return send(res, 403, { error: 'only who brings it can let it go' });
          b.by = null;
        }
      }
      if (body.by !== undefined) {
        if (!me.isAdmin) return send(res, 403, { error: 'only an admin says who brings it' });
        if (body.by !== null && !(str(body.by) && ps.has(body.by))) return send(res, 400, { error: 'that member is not on the roster' });
        b.by = body.by;
      }
      if (body.text !== undefined || body.note !== undefined) {
        if (!owns) return send(res, 403, { error: 'only an admin or who added it' });
        if (body.text !== undefined) { const t = cleanText(body.text, LIMITS.bringText); if (!str(body.text) || !t) return send(res, 400, { error: 'what is it?' }); b.text = t; }
        if (body.note !== undefined) { if (!str(body.note)) return send(res, 400, { error: 'a note is text' }); b.note = cleanText(body.note, LIMITS.bringNote); }
      }
      return done('a bring item changed');
    }
    return send(res, 404, { error: 'not found' });
  }

  return { handle, next };
}

module.exports = { create, checkSettings, checkRole, checkLine, normalize, defaults, LIMITS };
