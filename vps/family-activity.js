/* ================================================================
   ACTIVIDAD — who uses the family site, and how (vps/family-activity.js)

   The family site (vps/family-site.js) records a small event for each
   page a signed-in person opens, and for a few things they open inside
   an app; the owner-only dashboard (actividad.html, js/actividad.js)
   reads them back as visits. See vps/FAMILY_SITE.md, "Actividad".

   An event (one JSON line):
     { t, m, a, k, i?, d, c? }
       t  the time (ms since 1970)
       m  the roster id of the person (p + 12 hex digits)
       a  the app: hub, arbol, tenis, navidad, cancionero, albumes, recuerdos, patron, recetas
          (albumes: the albums before they moved into Recuerdos, or while
          Recuerdos is off; the dashboard counts them under Recuerdos while
          it is on, see aliased())
       k  what: page (the page was loaded), song, album, person (a person
          in the tree), tab (a Navidad tab), memory (a memory opened in
          Recuerdos), play (a memory's clip played), persona (a person's
          page in Recuerdos), suggest (a suggestion sent on a memory in
          Recuerdos), nota (a note written under a memory in Recuerdos,
          "Lo que recuerda la familia"), alive (they used the page after a while: a tap, a
          key, a scroll, at most every 5 minutes), end (they left the
          page or hid it)
       (more k: foto, a photo of a person in the tree seen large; fotos, a
          person's Google Photos album opened from the tree; i: the person)
       i  the item, for song / album / person / tab / memory / play / persona / suggest / nota:
          an id, a person's key ('t:I12', 'm:p…') or a tab name
       d  phone, tablet or desktop, from the User-Agent
       c  the country Cloudflare gives (CF-IPCountry), two letters
   Never an IP address, a User-Agent, a query string, a request body or
   anything a person typed: every field is one of a fixed set of values
   or an id checked against its pattern.

   Files: DATA_DIR/_activity/<YYYY-MM-DD>.jsonl, one per Pacific day
   (America/Los_Angeles), append only. Events wait in memory and are
   written every few seconds (never on the request's own path); a failure
   to write is logged (at most once a minute) and never reaches the
   request. A day file stops growing at MAX_DAY_BYTES (the rest of that
   day is dropped and logged once); files older than KEEP_DAYS are
   deleted (at start, then once a day).

   Visits: one person's events with no gap longer than 30 minutes. The
   time of a visit is its last event minus its first, at least a minute.
   An "end" only closes a visit that is still open: after a longer gap it
   starts nothing. A visit counts on the Pacific day it started.
   ================================================================ */
'use strict';

const fs = require('fs');
const path = require('path');

const TZ = 'America/Los_Angeles';
const KEEP_DAYS = 400;
const MAX_DAY_BYTES = 4 * 1024 * 1024;
const MAX_BUFFER = 5000;
const FLUSH_MS = 3000;
const GAP_MS = 30 * 60 * 1000;
const FLOOR_MS = 60 * 1000;
const RECENT = 8;          // the latest visits shown on the overview
const RECENT_STEPS = 4;    // and what was opened in each

const APPS = ['hub', 'arbol', 'tenis', 'navidad', 'cancionero', 'albumes', 'recuerdos', 'patron', 'recetas', 'trivia'];
const KINDS = ['page', 'song', 'album', 'person', 'tab', 'memory', 'play', 'persona', 'suggest', 'nota', 'foto', 'fotos', 'alive', 'end'];
const ITEM_KINDS = ['song', 'album', 'person', 'tab', 'memory', 'play', 'persona', 'suggest', 'nota', 'foto', 'fotos'];
const MARKERS = ['alive', 'end'];
const DEVICES = ['phone', 'tablet', 'desktop'];
const NAVIDAD_TABS = ['afiche', 'reparto', 'guion', 'ensayar', 'dia', 'ajustes', 'otra'];   // otra: any other celebration's tab
const MEMBER_ID = /^p[a-f0-9]{12}$/;
const SONG_ID = /^[a-z0-9][a-z0-9_-]{0,39}$/;     // vps/family-songs.js
const ALBUM_ID = /^[a-z0-9][a-z0-9_-]{0,39}$/;    // vps/family-albums.js
const TREE_ID = /^[A-Za-z0-9_-]{1,40}$/;          // vps/family-site.js
const MEMORY_ID = /^(?:v-[a-z0-9-]{1,40}|a-[a-z0-9][a-z0-9_-]{0,39}|r-[a-f0-9]{32})$/;   // js/recuerdos-engine.js
const PERSON_KEY = /^(?:t:I\d{1,7}|m:p[a-f0-9]{12})$/;                                    // js/recuerdos-engine.js
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const FILE = /^(\d{4}-\d{2}-\d{2})\.jsonl$/;

// ---------------------------------------------------------------
// Pure helpers
// ---------------------------------------------------------------
const dayFmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
/** The Pacific day of a time, as YYYY-MM-DD. */
function dayOf(ms) { return dayFmt.format(new Date(ms)); }
/** A YYYY-MM-DD day moved by n days (calendar days, no time zone involved). */
function addDays(day, n) {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}
function daysBetween(a, b) {
  const p = (s) => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); };
  return Math.round((p(b) - p(a)) / 864e5);
}

/** phone, tablet or desktop: all that is kept of the User-Agent. */
function deviceOf(ua) {
  const s = String(ua || '');
  if (/iPad|Tablet|Silk|Kindle|PlayBook/i.test(s) || (/Android/i.test(s) && !/Mobile/i.test(s))) return 'tablet';
  if (/iPhone|iPod|Android|Mobile|Windows Phone|BlackBerry|Opera Mini/i.test(s)) return 'phone';
  return 'desktop';
}
/** The two letters of CF-IPCountry, or '' (XX: unknown, T1: Tor). */
function countryOf(h) {
  const s = String(h || '').trim().toUpperCase();
  return /^[A-Z]{2}$/.test(s) && s !== 'XX' && s !== 'T1' ? s : '';
}

/** A clean event, or null: every field from a fixed set or checked against its pattern. */
function cleanEvent(e) {
  if (!e || typeof e !== 'object') return null;
  if (typeof e.t !== 'number' || !isFinite(e.t) || e.t <= 0) return null;
  if (typeof e.m !== 'string' || !MEMBER_ID.test(e.m)) return null;
  if (!APPS.includes(e.a) || !KINDS.includes(e.k)) return null;
  const out = { t: Math.round(e.t), m: e.m, a: e.a, k: e.k };
  if (ITEM_KINDS.includes(e.k)) {
    const i = typeof e.i === 'string' ? e.i : '';
    const ok = e.k === 'song' ? SONG_ID.test(i) : e.k === 'album' ? ALBUM_ID.test(i) : e.k === 'person' || e.k === 'foto' || e.k === 'fotos' ? TREE_ID.test(i)
      : e.k === 'memory' || e.k === 'play' || e.k === 'suggest' || e.k === 'nota' ? MEMORY_ID.test(i) : e.k === 'persona' ? PERSON_KEY.test(i) : NAVIDAD_TABS.includes(i);
    if (!ok) return null;
    out.i = i;
  }
  out.d = DEVICES.includes(e.d) ? e.d : 'desktop';
  if (typeof e.c === 'string' && /^[A-Z]{2}$/.test(e.c)) out.c = e.c;
  return out;
}

/**
 * Visits from events (any order, any people). Returns, newest first:
 *   [{ m, start, end, ms, day, device, country, events }]
 * A visit: one person's events with no gap over gapMs; its time is
 * last - first, at least floorMs. An "end" event only extends an open visit.
 */
function deriveVisits(events, o) {
  const gap = (o && o.gapMs) || GAP_MS, floor = (o && o.floorMs != null) ? o.floorMs : FLOOR_MS;
  const by = new Map();
  for (const e of events) { if (!by.has(e.m)) by.set(e.m, []); by.get(e.m).push(e); }
  const out = [];
  for (const [m, list] of by) {
    list.sort((x, y) => x.t - y.t);
    let cur = null;
    for (const e of list) {
      if (cur && e.t - cur.last <= gap) { cur.events.push(e); cur.last = e.t; continue; }
      if (e.k === 'end') continue;   // a page hidden long after: it starts nothing
      cur = { m, first: e.t, last: e.t, events: [e] };
      out.push(cur);
    }
  }
  return out.map(v => {
    const dev = {};
    let country = '';
    for (const e of v.events) { dev[e.d] = (dev[e.d] || 0) + 1; if (!country && e.c) country = e.c; }
    const device = Object.keys(dev).sort((a, b) => dev[b] - dev[a] || DEVICES.indexOf(a) - DEVICES.indexOf(b))[0] || 'desktop';
    return { m: v.m, start: v.first, end: v.last, ms: Math.max(floor, v.last - v.first), day: dayOf(v.first), device, country, events: v.events };
  }).sort((a, b) => b.start - a.start);
}

/**
 * How a visit's time splits between the apps: { app: ms }. The time from one
 * event to the next is the app's of the first; the floor (a one-page visit
 * counts a minute) goes to the last one. The parts add up to the visit's ms.
 */
function appTimes(v) {
  const out = {};
  const ev = v.events;
  for (let i = 0; i < ev.length - 1; i++) out[ev[i].a] = (out[ev[i].a] || 0) + ev[i + 1].t - ev[i].t;
  const last = ev[ev.length - 1];
  const rest = v.ms - (last.t - ev[0].t);
  if (rest > 0) out[last.a] = (out[last.a] || 0) + rest;
  return out;
}
/** Minutes per app of some visits, most first: [{ app, minutes }]. */
function minutesPerApp(visits) {
  const sum = {};
  for (const v of visits) { const t = appTimes(v); for (const a of Object.keys(t)) sum[a] = (sum[a] || 0) + t[a]; }
  return APPS.filter(a => sum[a] > 0).map(a => ({ app: a, minutes: Math.round(sum[a] / 60000) })).sort((a, b) => b.minutes - a.minutes);
}
/** What was opened in a visit, in order, with titles; a reload of the same thing is one. */
function stepsOf(v, title) {
  const steps = [];
  for (const e of v.events) {
    if (MARKERS.includes(e.k)) continue;
    const prev = steps[steps.length - 1];
    if (prev && prev.a === e.a && prev.k === e.k && prev.i === e.i) continue;
    const s = { t: e.t, a: e.a, k: e.k };
    if (e.i) {
      s.i = e.i;
      if (e.k !== 'tab') { const t = safeTitle(title, e.a, e.k, e.i); if (t) s.title = t; else s.gone = true; }
    }
    steps.push(s);
  }
  return steps;
}

// ---------------------------------------------------------------
// The store: buffered appends, day files, retention, reading back
// ---------------------------------------------------------------
/**
 * opts: { dataDir, log?, now?, keepDays?, maxDayBytes?, flushMs? }
 * Returns { record, flush, prune, read, firstDay, close, stats }.
 */
function create(opts) {
  const dir = path.join(opts.dataDir, '_activity');
  const log = opts.log || ((m) => console.warn(m));
  const now = opts.now || Date.now;
  const keepDays = opts.keepDays || KEEP_DAYS;
  const maxDayBytes = opts.maxDayBytes || MAX_DAY_BYTES;
  const flushMs = opts.flushMs === undefined ? FLUSH_MS : opts.flushMs;
  let buf = [];
  let timer = null;
  let writing = Promise.resolve();
  let lastErrLog = 0;
  let prunedOn = '';
  const sizes = new Map();      // day -> bytes in its file (read once, then counted)
  const fullLogged = new Set(); // days whose file is full and already said so
  const cache = new Map();      // file name -> { size, mtimeMs, events }
  const counts = { recorded: 0, dropped: 0, failed: 0 };

  function warn(msg) {
    const t = now();
    if (t - lastErrLog < 60000) return;
    lastErrLog = t;
    log('[activity] ' + msg);
  }

  /** Keep an event for the next write. Never throws, never waits. */
  function record(e) {
    try {
      const ev = cleanEvent(e);
      if (!ev) return false;
      if (buf.length >= MAX_BUFFER) { counts.dropped++; warn('the buffer is full: an event was dropped'); return false; }
      buf.push(ev);
      counts.recorded++;
      if (!timer && flushMs >= 0) {
        timer = setTimeout(() => { timer = null; flush(); }, flushMs);
        if (timer.unref) timer.unref();
      }
      return true;
    } catch (err) {
      counts.failed++;
      try { warn('could not keep an event: ' + (err && err.message)); } catch {}
      return false;
    }
  }

  function dayBytes(day) {
    if (sizes.has(day)) return sizes.get(day);
    let n = 0;
    try { n = fs.statSync(path.join(dir, day + '.jsonl')).size; } catch {}
    sizes.set(day, n);
    return n;
  }

  /** Write what is waiting. Resolves when it is on disk (or given up on); never rejects. */
  function flush() {
    if (timer) { clearTimeout(timer); timer = null; }
    const batch = buf;
    buf = [];
    writing = writing.then(() => writeBatch(batch)).catch((err) => { counts.failed++; warn('could not write: ' + (err && err.message)); });
    return writing;
  }

  async function writeBatch(batch) {
    const today = dayOf(now());
    if (prunedOn !== today) { prunedOn = today; prune(); }
    if (!batch.length) return;
    const byDay = new Map();
    for (const e of batch) {
      const day = dayOf(e.t);
      if (!byDay.has(day)) byDay.set(day, []);
      byDay.get(day).push(JSON.stringify(e) + '\n');
    }
    await fs.promises.mkdir(dir, { recursive: true, mode: 0o700 });
    for (const [day, lines] of byDay) {
      let used = dayBytes(day);
      const keep = [];
      for (const l of lines) {
        const n = Buffer.byteLength(l);
        if (used + n > maxDayBytes) { counts.dropped++; continue; }
        used += n; keep.push(l);
      }
      if (keep.length < lines.length && !fullLogged.has(day)) { fullLogged.add(day); log('[activity] ' + day + '.jsonl is full (' + maxDayBytes + ' bytes): the rest of that day is not recorded'); }
      if (!keep.length) continue;
      try {
        await fs.promises.appendFile(path.join(dir, day + '.jsonl'), keep.join(''), { mode: 0o600 });
        sizes.set(day, used);
      } catch (err) {
        counts.failed += keep.length;
        sizes.delete(day);
        warn('could not write ' + day + '.jsonl: ' + (err && err.message));
      }
    }
  }

  function files() {
    try { return fs.readdirSync(dir).map(f => FILE.exec(f)).filter(Boolean).map(m => m[1]).sort(); }
    catch { return []; }
  }

  /** Delete the day files older than keepDays. Returns how many went. */
  function prune() {
    const cut = addDays(dayOf(now()), -keepDays);
    let n = 0;
    for (const day of files()) {
      if (day >= cut) continue;
      try { fs.unlinkSync(path.join(dir, day + '.jsonl')); n++; cache.delete(day + '.jsonl'); sizes.delete(day); }
      catch (err) { warn('could not delete ' + day + '.jsonl: ' + (err && err.message)); }
    }
    if (n) log('[activity] ' + n + ' day file(s) older than ' + keepDays + ' days deleted');
    return n;
  }

  function readDay(day) {
    const name = day + '.jsonl', file = path.join(dir, name);
    let st;
    try { st = fs.statSync(file); } catch { cache.delete(name); return []; }
    const c = cache.get(name);
    if (c && c.size === st.size && c.mtimeMs === st.mtimeMs) return c.events;
    let text = '';
    try { text = fs.readFileSync(file, 'utf8'); } catch { return []; }
    const events = [];
    for (const line of text.split('\n')) {
      if (!line) continue;
      try { const e = cleanEvent(JSON.parse(line)); if (e) events.push(e); } catch {}
    }
    cache.set(name, { size: st.size, mtimeMs: st.mtimeMs, events });
    return events;
  }

  /** Every event from day `from` to day `to` (both YYYY-MM-DD, Pacific), in time order. */
  function read(from, to) {
    const out = [];
    for (const day of files()) if (day >= from && day <= to) for (const e of readDay(day)) out.push(e);
    return out.sort((a, b) => a.t - b.t);
  }
  function firstDay() { return files()[0] || null; }
  function close() { if (timer) { clearTimeout(timer); timer = null; } return flush(); }
  function stats() { return Object.assign({ waiting: buf.length }, counts); }

  prunedOn = dayOf(now());
  try { prune(); } catch {}
  return { record, flush, prune, read, firstDay, close, stats, dir };
}

// ---------------------------------------------------------------
// The dashboard's numbers
// ---------------------------------------------------------------
const RANGES = { '7': 7, '30': 30, '90': 90, all: 0 };

/** The days a range covers, ending today (Pacific). 'all' starts at the first file. */
function rangeDays(range, today, first) {
  const n = RANGES[range];
  if (n === undefined) return null;
  const to = today;
  let from = n ? addDays(today, -(n - 1)) : (first && first <= today ? first : today);
  if (!n && daysBetween(from, to) > KEEP_DAYS) from = addDays(to, -KEEP_DAYS);
  return { from, to };
}

/**
 * The events as the dashboard counts them: an app that moved into another (alias: { albumes:
 * 'recuerdos' }) under its new home. Copies: the stored events are kept as they were.
 */
function aliased(events, alias) {
  if (!alias || !Object.keys(alias).length) return events;
  return events.map(e => alias.hasOwnProperty(e.a) ? Object.assign({}, e, { a: alias[e.a] }) : e);
}

/**
 * The overview. input: { store, range, now, roster: [{ id, name, nick?, signsIn, canSignIn }], title(a, k, i),
 * alias? (see aliased()) }
 */
function summary(input) {
  const { store, roster } = input;
  const today = dayOf(input.now);
  const r = rangeDays(input.range, today, store.firstDay());
  // a day before the range, so a visit that started there is not cut in two
  const all = aliased(store.read(addDays(r.from, -1), r.to), input.alias);
  const visits = deriveVisits(all).filter(v => v.day >= r.from && v.day <= r.to);
  const inRange = [];
  for (const v of visits) for (const e of v.events) inRange.push(e);

  // per day
  const days = [];
  const dayIx = new Map();
  for (let d = r.from; d <= r.to; d = addDays(d, 1)) { dayIx.set(d, days.length); days.push({ day: d, visits: 0, people: 0, _p: new Set() }); }
  for (const v of visits) { const x = days[dayIx.get(v.day)]; if (x) { x.visits++; x._p.add(v.m); } }
  for (const x of days) { x.people = x._p.size; delete x._p; }

  // last seen ever (every file kept), for "todavía no ha entrado" and the table
  const lastSeen = new Map();
  const firstFile = store.firstDay();
  if (firstFile) for (const e of store.read(firstFile, today)) if (e.k !== 'end' || lastSeen.has(e.m)) lastSeen.set(e.m, Math.max(lastSeen.get(e.m) || 0, e.t));

  // per person
  const per = new Map();
  for (const v of visits) {
    let p = per.get(v.m);
    if (!p) { p = { visits: 0, ms: 0, apps: new Set(), dev: {} }; per.set(v.m, p); }
    p.visits++; p.ms += v.ms; p.dev[v.device] = (p.dev[v.device] || 0) + 1;
    for (const e of v.events) p.apps.add(e.a);
  }
  const seenIds = new Set(roster.map(p => p.id));
  const people = roster.map(p => personRow(p, per.get(p.id), lastSeen.get(p.id)));
  // someone with events who is no longer on the roster
  for (const [m, p] of per) if (!seenIds.has(m)) people.push(personRow({ id: m, name: '?', signsIn: true, canSignIn: true, gone: true }, p, lastSeen.get(m)));
  people.sort((a, b) => (b.lastSeen || 0) - (a.lastSeen || 0) || a.name.localeCompare(b.name, 'es'));

  // per app
  const mins = Object.fromEntries(minutesPerApp(visits).map(x => [x.app, x.minutes]));
  const apps = APPS.map(a => {
    const ppl = new Set();
    let n = 0, opens = 0;
    for (const v of visits) if (v.events.some(e => e.a === a)) { n++; ppl.add(v.m); }
    for (const e of inRange) if (e.a === a && !MARKERS.includes(e.k)) opens++;
    return { app: a, visits: n, people: ppl.size, opens, minutes: mins[a] || 0 };
  }).filter(x => x.visits > 0).sort((a, b) => b.visits - a.visits || b.people - a.people);

  // the most opened items
  const items = new Map();
  for (const e of inRange) {
    if (!ITEM_KINDS.includes(e.k)) continue;
    const key = e.a + ':' + e.k + ':' + e.i;
    let it = items.get(key);
    if (!it) { it = { app: e.a, kind: e.k, id: e.i, opens: 0, _p: new Set() }; items.set(key, it); }
    it.opens++; it._p.add(e.m);
  }
  const top = [...items.values()].map(it => {
    const o = { app: it.app, kind: it.kind, id: it.id, opens: it.opens, people: it._p.size };
    const t = it.kind === 'tab' ? null : safeTitle(input.title, it.app, it.kind, it.id);
    if (t) o.title = t; else if (it.kind !== 'tab') o.gone = true;
    return o;
  }).sort((a, b) => b.opens - a.opens || b.people - a.people || String(a.title || a.id).localeCompare(String(b.title || b.id), 'es'));
  const byKind = {};
  for (const it of top) { const k = it.kind; if (!byKind[k]) byKind[k] = []; if (byKind[k].length < 10) byKind[k].push(it); }

  // the latest visits of everyone: who, when, and the last things opened in each
  const names = new Map(people.map(p => [p.id, p]));
  const recent = visits.slice(0, RECENT).map(v => {
    const steps = stepsOf(v, input.title), p = names.get(v.m) || {};
    const o = { m: v.m, name: p.name || '?', start: v.start, minutes: Math.max(1, Math.round(v.ms / 60000)), device: v.device, opened: steps.length };
    if (p.nick) o.nick = p.nick;
    if (p.guest) o.guest = true;
    // the things opened say more than the pages they are on
    const things = steps.filter(s => s.k !== 'page');
    o.steps = (things.length ? things : steps).slice(-RECENT_STEPS);
    return o;
  });

  return {
    range: input.range, from: r.from, to: r.to, tz: TZ, today,
    totals: { people: per.size, visits: visits.length, minutes: Math.round(visits.reduce((s, v) => s + v.ms, 0) / 60000) },
    days, people, apps, recent, items: byKind
  };
}

function personRow(p, s, last) {
  const o = { id: p.id, name: p.name, visits: 0, minutes: 0, apps: [], device: null, lastSeen: last || null };
  if (p.nick) o.nick = p.nick;
  if (p.guest) o.guest = true;
  if (p.gone) o.gone = true;
  if (!last) o.never = true;
  o.canSignIn = !!p.canSignIn;
  if (s) {
    o.visits = s.visits;
    o.minutes = Math.round(s.ms / 60000);
    o.apps = APPS.filter(a => s.apps.has(a));
    o.device = Object.keys(s.dev).sort((a, b) => s.dev[b] - s.dev[a])[0] || null;
  }
  return o;
}

function safeTitle(fn, a, k, i) {
  try { const t = fn ? fn(a, k, i) : null; return typeof t === 'string' && t ? t.slice(0, 120) : null; } catch { return null; }
}

/** One person's visits in the range, newest first, with what they opened (at most 60 visits); alias as in summary(). */
function personVisits(input) {
  const { store } = input;
  const today = dayOf(input.now);
  const r = rangeDays(input.range, today, store.firstDay());
  const mine = aliased(store.read(addDays(r.from, -1), r.to).filter(e => e.m === input.id), input.alias);
  const visits = deriveVisits(mine).filter(v => v.day >= r.from && v.day <= r.to);
  return {
    range: input.range, from: r.from, to: r.to, tz: TZ,
    totals: { visits: visits.length, minutes: Math.round(visits.reduce((s, v) => s + v.ms, 0) / 60000) },
    apps: minutesPerApp(visits),
    visits: visits.slice(0, 60).map(v => {
      return { start: v.start, end: v.end, minutes: Math.max(1, Math.round(v.ms / 60000)), device: v.device, country: v.country || undefined, steps: stepsOf(v, input.title) };
    })
  };
}

module.exports = {
  create, summary, personVisits, deriveVisits, appTimes, cleanEvent, deviceOf, countryOf, dayOf, addDays, rangeDays,
  APPS, KINDS, NAVIDAD_TABS, RANGES, TZ, KEEP_DAYS, MAX_DAY_BYTES, GAP_MS, FLOOR_MS
};
