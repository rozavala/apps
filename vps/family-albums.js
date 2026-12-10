/* ================================================================
   ÁLBUMES — the whole family's Google Photos albums, on the server
   (vps/family-albums.js; the family site only, see vps/FAMILY_SITE.md)

   The family keeps its photos in Google Photos shared albums; this
   keeps the links to the albums of the days the whole family (or most
   of it) was together, never the photos. No Google Photos API: since
   2025 the Library API no longer lets an app list a person's albums,
   so albums come from pasted share links.

   One JSON file per album, so an edit rewrites only that one:

     DATA_DIR/_albumes/albums/<id>.json
       { v: 1, id,
         url,                     the share link, cleaned (js/albumes-engine.js normalizeUrl):
                                  https://photos.google.com/share/<id>?key=<key>,
                                  https://photos.app.goo.gl/<code> or
                                  https://photos.google.com/album/<id>
         title,                   "Navidad en casa de los abuelos"
         date,                    'YYYY-MM-DD', 'YYYY-MM' or 'YYYY' (a day, a month or a year)
         place,                   "Panguipulli" (optional)
         tags: ['navidad'],       occasions, lower case (at most 8)
         members: [member ids],   "quiénes estaban" (optional; roster ids)
         notes,                   a line or two (optional)
         cover: { id, type, src: 'google' | 'upload', at } | null,
         alias,                   'share:<id>' a short link leads to (for duplicates; set here)
         addedBy, addedAt, updatedBy, updatedAt, rev }
     DATA_DIR/_albumes/covers/<cover id>.<jpg|png|webp>   the cover pictures
     DATA_DIR/.history/_albumes/<album id>/<time>-<rand>.json
                              the copy each edit replaced (the last 30), and a deleted
                              album's last copy, so an admin can bring it back

   Ids: an album's is 'a' + 10 hex digits (a hand-written file may use
   1-40 lower-case letters, digits, '_' or '-', as its file name); a
   cover's is 32 hex digits, made here. Nothing else names a file.

   Covers: the server fetches the album's page once, when it is added
   (the "paste a link" step, which also fills in the title), and again on
   "Actualizar portada"; see vps/album-cover.js for what is sent to Google
   and the rules. The picture is kept here and served from here, so pages
   never load anything from Google. An album with no cover (a hand-written
   file, a fetch that failed) gets one fetched in the background when the
   list is read: one at a time, a few seconds apart, at most 40 fetches
   an hour for the whole site, and an album that failed is tried again
   after 6 hours (or at once with "Actualizar portada", or an admin's
   "Buscar portadas que faltan"). When Google gives none (a private album),
   the person who added it or an admin uploads a picture instead (JPEG,
   PNG or WebP, at most 2 MB, its first bytes checked).

   The albums are part of Recuerdos (js/recuerdos.js draws them, with the
   form of js/albumes-form.js); "the app is on" below means Recuerdos is on,
   or, with Recuerdos off, the old Álbumes switch (ALIAS in
   vps/family-site.js). This file is the same either way.

   Who may do what (all of it only while the app is turned on):
     - everyone signed in sees every album and cover;
     - anyone signed in adds an album;
     - the person who added it, or an admin, edits it, deletes it,
       refreshes or uploads its cover;
     - admins see an album's history and put back an earlier version or
       a deleted album, and ask for every missing cover.
   Every field is checked here; files are re-read and checked on every
   request, so a hand edit shows at once and a bad file is skipped.
   ================================================================ */
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const E = require('../js/albumes-engine.js');
const N = require('../js/navidad-engine.js');   // localDay: the family's calendar day
const COVER = require('./album-cover.js');

const ALBUM_ID = /^[a-z0-9][a-z0-9_-]{0,39}$/;
const COVER_ID = /^[a-f0-9]{32}$/;
const MEMBER_ID = /^p[a-f0-9]{12}$/;
const VER_ID = /^[0-9TZ-]{20,30}-[a-f0-9]{4}$/;
const TOKEN = /^[a-f0-9]{24}$/;
const LIMITS = { albums: 2000, title: 100, place: 100, notes: 500, tags: 8, tag: 30, members: 80 };
const MAX_COVER = 2 * 1024 * 1024;
const HISTORY_KEEP = 30;
const PER_HOUR = 40;              // fetches from Google, for the whole site
const RETRY_MS = 6 * 3600e3;      // an album whose cover failed is tried again after this
const PREVIEW_TTL = 3600e3;       // a pasted link's fetched cover waits this long to be saved
const TZ = 'America/Santiago';    // the family's clock for "today" (the hub card)
const EXT_TYPE = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };

const URL_ERRORS = {
  empty: 'paste the album\'s link',
  'not-url': 'that is not a link',
  scheme: 'the link must start with https://',
  userinfo: 'that link has a user name in it',
  port: 'that link has a port in it',
  host: 'only Google Photos links (photos.google.com or photos.app.goo.gl)',
  path: 'that is not a link to an album',
  key: 'that share link has no key: copy the album\'s share link again'
};

function cleanText(v, max) {
  return String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}
function cleanBlock(v, max) {
  return String(v == null ? '' : v).replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u2028\u2029]/g, ' ')
    .split('\n').map(l => l.replace(/\s+/g, ' ').trim()).join('\n').replace(/\n{3,}/g, '\n\n').replace(/^\n+|\n+$/g, '').slice(0, max);
}
function isPlainObject(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }
function str(v) { return typeof v === 'string'; }
function readJson(file) { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; } }
function stamp() { return new Date().toISOString().replace(/[:.]/g, '-') + '-' + crypto.randomBytes(2).toString('hex'); }
function cleanTag(v) {
  const t = cleanText(v, 200).toLowerCase();
  if (!t || t.length > LIMITS.tag || !/^[\p{L}\p{N}][\p{L}\p{N} -]*$/u.test(t)) return null;
  return t;
}

// ---------------------------------------------------------------
// Checks: each returns { value } or { error }
// ---------------------------------------------------------------
/**
 * An album from a person: every field optional on an edit (cur given); a link, a title and
 * a date (at least the year) on a new one. members: the roster's ids (one kept from
 * before stays even if they left the roster).
 */
function checkAlbum(body, cur, members, thisYear) {
  if (!isPlainObject(body)) return { error: 'send the album as an object' };
  const a = cur ? JSON.parse(JSON.stringify(cur)) : { url: '', title: '', date: null, place: '', tags: [], members: [], notes: '' };
  if (body.url !== undefined || !cur) {
    if (!str(body.url) || body.url.length > 2000) return { error: URL_ERRORS.empty, code: 'empty' };
    const u = E.normalizeUrl(body.url);
    if (u.error) return { error: URL_ERRORS[u.error] || 'bad link', code: u.error };
    a.url = u.url;
  }
  if (body.title !== undefined || !cur) {
    if (!str(body.title) || body.title.length > LIMITS.title * 2) return { error: 'a title is needed (at most ' + LIMITS.title + ' characters)' };
    const t = cleanText(body.title, LIMITS.title + 1);
    if (!t) return { error: 'a title is needed' };
    if (t.length > LIMITS.title) return { error: 'the title is at most ' + LIMITS.title + ' characters' };
    a.title = t;
  }
  if (body.date !== undefined || !cur) {
    const d = str(body.date) ? E.checkDate(body.date, thisYear) : null;
    if (!d) return { error: 'the date is a year (' + E.MIN_YEAR + '-' + thisYear + '), a month (2022-12) or a day (2022-12-25)' };
    a.date = d;
  }
  if (body.place !== undefined) {
    if (!str(body.place)) return { error: 'the place is text' };
    const t = cleanText(body.place, LIMITS.place + 1);
    if (t.length > LIMITS.place) return { error: 'the place is at most ' + LIMITS.place + ' characters' };
    a.place = t;
  }
  if (body.notes !== undefined) {
    if (!str(body.notes)) return { error: 'notes are text' };
    const t = cleanBlock(body.notes, LIMITS.notes + 1);
    if (t.length > LIMITS.notes) return { error: 'the notes are at most ' + LIMITS.notes + ' characters' };
    a.notes = t;
  }
  if (body.tags !== undefined) {
    if (!Array.isArray(body.tags) || body.tags.length > LIMITS.tags) return { error: 'at most ' + LIMITS.tags + ' tags' };
    const out = [], seen = new Set();
    for (const t of body.tags) {
      const c = str(t) ? cleanTag(t) : null;
      if (!c) return { error: 'a tag is a word or two (at most ' + LIMITS.tag + ' letters, digits, spaces or -)' };
      if (seen.has(E.fold(c))) continue;
      seen.add(E.fold(c));
      out.push(c);
    }
    a.tags = out;
  }
  if (body.members !== undefined) {
    if (!Array.isArray(body.members) || body.members.length > LIMITS.members) return { error: 'at most ' + LIMITS.members + ' people' };
    const had = new Set(cur ? cur.members : []), out = [];
    for (const id of body.members) {
      if (!str(id) || !MEMBER_ID.test(id) || (!members.has(id) && !had.has(id))) return { error: 'that person is not on the roster' };
      if (!out.includes(id)) out.push(id);
    }
    a.members = out;
  }
  return { value: a };
}

// What is on disk was written here or by hand: read it defensively. A bad link: not read at all.
function normalize(d, id, maxYear) {
  if (!isPlainObject(d) || (d.v !== undefined && d.v !== 1)) return null;
  const u = E.normalizeUrl(str(d.url) ? d.url : '');
  if (u.error) return null;
  const tags = [], seen = new Set();
  for (const t of Array.isArray(d.tags) ? d.tags : []) {
    const c = str(t) ? cleanTag(t) : null;
    if (c && !seen.has(E.fold(c)) && tags.length < LIMITS.tags) { seen.add(E.fold(c)); tags.push(c); }
  }
  const c = d.cover;
  const cover = isPlainObject(c) && str(c.id) && COVER_ID.test(c.id) && Object.values(EXT_TYPE).includes(c.type) ?
    { id: c.id, type: c.type, src: c.src === 'upload' ? 'upload' : 'google', at: str(c.at) ? c.at : '' } : null;
  return {
    v: 1, id, url: u.url,
    title: cleanText(d.title, LIMITS.title),
    date: str(d.date) ? E.checkDate(d.date, maxYear) : (Number.isInteger(d.date) ? E.checkDate(String(d.date), maxYear) : null),
    place: cleanText(d.place, LIMITS.place),
    tags,
    members: Array.isArray(d.members) ? [...new Set(d.members.filter(m => str(m) && MEMBER_ID.test(m)))].slice(0, LIMITS.members) : [],
    notes: cleanBlock(d.notes, LIMITS.notes),
    cover,
    alias: str(d.alias) && /^share:[A-Za-z0-9_-]{8,200}$/.test(d.alias) ? d.alias : null,
    addedBy: str(d.addedBy) && MEMBER_ID.test(d.addedBy) ? d.addedBy : null, addedAt: str(d.addedAt) ? d.addedAt : '',
    updatedBy: str(d.updatedBy) && MEMBER_ID.test(d.updatedBy) ? d.updatedBy : null, updatedAt: str(d.updatedAt) ? d.updatedAt : '',
    rev: Number.isInteger(d.rev) && d.rev > 0 ? d.rev : 1
  };
}
// An album's identities for duplicates: its link's, and the share id its short link leads to.
function keysOf(a) {
  const u = E.normalizeUrl(a.url);
  return [u.key, a.alias].filter(Boolean);
}

// ---------------------------------------------------------------
// The store
// ---------------------------------------------------------------
function store(dataDir, maxYear) {
  const dir = path.join(dataDir, '_albumes', 'albums');
  const coversDir = path.join(dataDir, '_albumes', 'covers');
  const histRoot = path.join(dataDir, '.history', '_albumes');
  const file = (id) => path.join(dir, id + '.json');

  function ids() {
    try { return fs.readdirSync(dir).map(f => /^(.+)\.json$/.exec(f)).filter(m => m && ALBUM_ID.test(m[1])).map(m => m[1]); }
    catch { return []; }
  }
  function read(id) { return ALBUM_ID.test(id || '') ? normalize(readJson(file(id)), id, maxYear()) : null; }
  function all() { return ids().map(read).filter(Boolean); }
  function keepCopy(id) {
    const f = file(id);
    if (!fs.existsSync(f)) return;
    try {
      const h = path.join(histRoot, id);
      fs.mkdirSync(h, { recursive: true });
      fs.copyFileSync(f, path.join(h, stamp() + '.json'));
      const old = fs.readdirSync(h).filter(x => x.endsWith('.json')).sort();
      for (const x of old.slice(0, Math.max(0, old.length - HISTORY_KEEP))) fs.unlinkSync(path.join(h, x));
    } catch (e) { console.warn('[family] albumes: could not keep a history copy: ' + e.message); }
  }
  // history: false for what is not a person's edit (a cover arriving)
  function write(album, o) {
    fs.mkdirSync(dir, { recursive: true });
    if (!o || o.history !== false) keepCopy(album.id);
    const f = file(album.id), tmp = f + '.' + process.pid + '.' + crypto.randomBytes(3).toString('hex') + '.part';
    fs.writeFileSync(tmp, JSON.stringify(album, null, 1));
    fs.renameSync(tmp, f);
  }
  function remove(id) { keepCopy(id); try { fs.unlinkSync(file(id)); } catch {} }
  function history(id) {
    if (!ALBUM_ID.test(id || '')) return [];
    const h = path.join(histRoot, id);
    let list = [];
    try { list = fs.readdirSync(h).filter(x => x.endsWith('.json')).sort().reverse(); } catch { return []; }
    return list.map(x => ({ ver: x.slice(0, -5), album: normalize(readJson(path.join(h, x)), id, maxYear()) })).filter(x => x.album && VER_ID.test(x.ver));
  }
  function deleted() {
    let list = [];
    try { list = fs.readdirSync(histRoot).filter(x => ALBUM_ID.test(x)); } catch { return []; }
    const live = new Set(ids());
    return list.filter(id => !live.has(id)).map(id => { const h = history(id); return h.length ? { id, ver: h[0].ver, album: h[0].album } : null; }).filter(Boolean);
  }

  // ---- covers ----
  function coverPath(id, type) {
    const ext = Object.keys(EXT_TYPE).find(k => EXT_TYPE[k] === type);
    return ext ? path.join(coversDir, id + '.' + ext) : null;
  }
  function findCover(id) {
    if (!COVER_ID.test(id || '')) return null;
    for (const ext of Object.keys(EXT_TYPE)) {
      const p = path.join(coversDir, id + '.' + ext);
      try { const st = fs.statSync(p); if (st.isFile()) return { path: p, type: EXT_TYPE[ext], size: st.size }; } catch {}
    }
    return null;
  }
  function saveCover(img) {
    fs.mkdirSync(coversDir, { recursive: true });
    const id = crypto.randomBytes(16).toString('hex');
    const p = coverPath(id, img.type);
    fs.writeFileSync(p, img.buf, { flag: 'wx', mode: 0o600 });
    return id;
  }
  function dropCover(id) { const f = findCover(id); if (f) try { fs.unlinkSync(f.path); } catch {} }
  return { ids, read, all, write, remove, history, deleted, findCover, saveCover, dropCover };
}

// ---------------------------------------------------------------
// The handler
// ---------------------------------------------------------------
/**
 * deps: { dataDir, roster: () => [{ id, name, nick? }], send, readJsonBody, log, now?,
 *         fetchAlbum?: (url) => Promise<{ title, image, finalUrl, reason }>   (vps/album-cover.js by default; tests give their own)
 *         gap?: ms between background fetches (3000) }
 */
function create(deps) {
  const send = deps.send, readJsonBody = deps.readJsonBody, log = deps.log || (() => {});
  const now = deps.now || (() => new Date());
  const thisYear = () => Number(N.localDay(TZ, now()).slice(0, 4));
  const db = store(deps.dataDir, thisYear);
  const fetchAlbum = deps.fetchAlbum || COVER.create().fetchAlbum;
  const gap = deps.gap === undefined ? 3000 : deps.gap;

  // ---- fetching covers: a small budget for the whole site ----
  const fetches = [];                  // times of fetches in the last hour
  const tried = new Map();             // album id -> { at, reason } (this process only)
  const queue = [];
  let running = null;                  // the album id being fetched
  const previews = new Map();          // token -> { key, alias, by, cover, title, at }
  function budget() {
    const t = Date.now();
    while (fetches.length && t - fetches[0] > 3600e3) fetches.shift();
    return fetches.length < PER_HOUR;
  }
  function spend() { fetches.push(Date.now()); }

  // Fetch an album's cover (and a missing title) and keep it. Gives { ok } or { reason }.
  async function refresh(id) {
    const a0 = db.read(id);
    if (!a0) return { reason: 'gone' };
    spend();
    const r = await fetchAlbum(a0.url);
    const a = db.read(id);
    if (!a || a.url !== a0.url) return { reason: 'gone' };
    let changed = false;
    if (r && r.image && COVER.TYPES[r.image.type] && COVER.sniffImage(r.image.buf) === r.image.type && r.image.buf.length <= MAX_COVER) {
      const old = a.cover;
      a.cover = { id: db.saveCover(r.image), type: r.image.type, src: 'google', at: now().toISOString() };
      if (old) db.dropCover(old.id);
      changed = true;
    }
    if (!a.title && r && r.title) { a.title = cleanText(r.title, LIMITS.title); changed = true; }
    if (!a.date && r && str(r.date) && E.checkDate(r.date, thisYear())) { a.date = E.checkDate(r.date, thisYear()); changed = true; }
    const alias = r && r.finalUrl ? E.aliasOf(r.finalUrl) : null;
    if (alias && !a.alias && alias !== E.normalizeUrl(a.url).key) { a.alias = alias; changed = true; }
    if (changed) db.write(a, { history: false });   // a cover is not an edit: no history copy, no new rev
    const ok = !!(r && r.image && a.cover && a.cover.src === 'google' && changed);
    tried.set(id, { at: Date.now(), reason: ok ? null : (r && r.reason) || 'no-image' });
    return ok ? { ok: true } : { reason: (r && r.reason) || 'no-image' };
  }
  function enqueue(id) {
    if (running === id || queue.includes(id)) return;
    queue.push(id);
    pump();
  }
  async function pump() {
    if (running !== null) return;
    while (queue.length) {
      if (!budget()) { queue.length = 0; break; }
      running = queue.shift();
      try { await refresh(running); } catch (e) { log('[family] albumes: a cover fetch failed: ' + (e && e.message)); }
      running = null;
      if (queue.length && gap) await new Promise(r => setTimeout(r, gap));
    }
    running = null;
  }
  // The list was read: albums with no cover get one fetched, unless tried lately.
  function lazy(albums) {
    const t = Date.now();
    for (const a of albums) {
      if (a.cover && db.findCover(a.cover.id)) continue;
      const tr = tried.get(a.id);
      if (tr && t - tr.at < RETRY_MS) continue;
      enqueue(a.id);
    }
  }
  function pendingIds() { return queue.concat(running !== null ? [running] : []); }
  function sweepPreviews() {
    const t = Date.now();
    for (const [k, p] of previews) if (t - p.at > PREVIEW_TTL) { if (p.cover) db.dropCover(p.cover.id); previews.delete(k); }
  }
  function findDuplicate(keys, exceptId) {
    const want = new Set(keys.filter(Boolean));
    return db.all().find(a => a.id !== exceptId && keysOf(a).some(k => want.has(k))) || null;
  }

  // ---- what a page gets ----
  function names() {
    const m = new Map();
    for (const p of deps.roster()) m.set(p.id, p);
    return m;
  }
  function who(ps, id) {
    const p = id ? ps.get(id) : null;
    return p ? Object.assign({ id, name: p.name }, p.nick ? { nick: p.nick } : {}, p.guest ? { guest: true } : {}) : null;
  }
  function coverUrl(a) { return a.cover && db.findCover(a.cover.id) ? '/api/family/albumes/covers/' + a.cover.id : null; }
  function view(a, ps, me) {
    const u = E.normalizeUrl(a.url);
    const may = !!me.isAdmin || (!!a.addedBy && a.addedBy === me.id);
    const tr = tried.get(a.id);
    const pend = pendingIds().includes(a.id);
    return {
      id: a.id, url: a.url, kind: u.kind, warn: u.warn, title: a.title, date: a.date, place: a.place, tags: a.tags,
      members: a.members.map(id => who(ps, id) || { id, name: '?', gone: true }), notes: a.notes,
      cover: coverUrl(a), coverSrc: a.cover ? a.cover.src : null,
      coverState: coverUrl(a) ? 'ok' : pend ? 'pending' : tr && tr.reason ? 'failed' : 'none',
      coverReason: !coverUrl(a) && may && tr && tr.reason ? tr.reason : null,
      addedBy: who(ps, a.addedBy), addedAt: a.addedAt, updatedBy: who(ps, a.updatedBy), updatedAt: a.updatedAt, rev: a.rev,
      mine: !!a.addedBy && a.addedBy === me.id, canEdit: may
    };
  }
  function one(a, me) { return { album: view(a, names(), me), admin: !!me.isAdmin, me: me.id }; }

  // The hub's "Recuerdos": an album from around this date in a past year, else the album of the day.
  function today() {
    const albums = db.all().filter(a => a.title);
    if (!albums.length) return { show: false };
    const day = N.localDay(TZ, now());
    const pick = E.pickMemory(albums, day);
    if (!pick) return { show: false };
    const a = albums.find(x => x.id === pick.id);
    return { show: true, day, mode: pick.mode, years: pick.years, album: { id: a.id, title: a.title, date: a.date, place: a.place, url: a.url, cover: coverUrl(a) } };
  }

  function serveCover(req, res, id) {
    const f = db.findCover(id);
    if (!f) return send(res, 404, { error: 'not found' });
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, { error: 'method not allowed' });
    res.statusCode = 200;
    res.setHeader('Content-Type', f.type);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "sandbox; default-src 'none'");
    res.setHeader('Content-Disposition', 'inline');
    res.setHeader('Cache-Control', 'private, max-age=31536000, immutable');   // ids are never reused
    res.setHeader('Content-Length', f.size);
    if (req.method === 'HEAD') return res.end();
    const s = fs.createReadStream(f.path);
    s.on('error', () => { try { res.destroy(); } catch {} });
    s.pipe(res);
  }

  // A picture someone uploads for a cover: read whole (2 MB at most), its first bytes checked.
  function readImage(req) {
    return new Promise((resolve) => {
      const type = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
      if (!COVER.TYPES[type]) { req.resume(); return resolve({ error: 415 }); }
      if (Number(req.headers['content-length'] || 0) > MAX_COVER) { req.resume(); return resolve({ error: 413 }); }
      const chunks = []; let n = 0, over = false;
      req.on('data', (c) => { if (over) return; n += c.length; if (n > MAX_COVER) { over = true; chunks.length = 0; return; } chunks.push(c); });
      req.on('end', () => {
        if (over) return resolve({ error: 413 });
        const buf = Buffer.concat(chunks);
        if (!buf.length || COVER.sniffImage(buf) !== type) return resolve({ error: 415 });
        resolve({ image: { buf, type, ext: COVER.TYPES[type] } });
      });
      req.on('error', () => resolve({ error: 400 }));
    });
  }

  // ---- routes: segs after /api/family/albumes ----
  async function handle(req, res, segs, me) {
    const method = req.method;
    const n = segs.length;
    const [a, id, what] = segs;
    const body = async () => { const r = await readJsonBody(req); return r.error ? { error: r.error } : { body: r.body }; };

    if (n === 0) {
      if (method !== 'GET') return send(res, 405, { error: 'method not allowed' });
      const ps = names();
      const all = db.all();
      lazy(all);
      const albums = E.sortAlbums(all).map(x => view(x, ps, me));
      return send(res, 200, {
        albums, admin: !!me.isAdmin, me: me.id, pending: pendingIds(),
        people: [...ps.values()].map(p => Object.assign({ id: p.id, name: p.name }, p.nick ? { nick: p.nick } : {}, p.guest ? { guest: true } : {}))
      });
    }
    if (n === 1 && a === 'today') {
      if (method !== 'GET') return send(res, 405, { error: 'method not allowed' });
      return send(res, 200, today());
    }
    if (n === 2 && a === 'covers') return COVER_ID.test(id || '') ? serveCover(req, res, id) : send(res, 404, { error: 'not found' });
    if (n === 1 && a === 'deleted') {
      if (method !== 'GET') return send(res, 405, { error: 'method not allowed' });
      if (!me.isAdmin) return send(res, 403, { error: 'only an admin can see deleted albums' });
      const ps = names();
      return send(res, 200, { deleted: db.deleted().map(x => ({ id: x.id, ver: x.ver, title: x.album.title, date: x.album.date, addedBy: who(ps, x.album.addedBy) })) });
    }
    if (n === 1 && a === 'refresh-covers') {
      if (method !== 'POST') { req.resume(); return send(res, 405, { error: 'method not allowed' }); }
      req.resume();
      if (!me.isAdmin) return send(res, 403, { error: 'only an admin can do that' });
      const missing = db.all().filter(x => !x.cover || !db.findCover(x.cover.id));
      for (const x of missing) { tried.delete(x.id); enqueue(x.id); }
      return send(res, 200, { queued: missing.length, pending: pendingIds() });
    }
    // A pasted link: cleaned, checked for a duplicate, and its page fetched once (title and cover).
    if (n === 1 && a === 'preview') {
      if (method !== 'POST') { req.resume(); return send(res, 405, { error: 'method not allowed' }); }
      const r = await body();
      if (r.error) return send(res, r.error, { error: 'bad request' });
      const u = E.normalizeUrl(isPlainObject(r.body) && str(r.body.url) ? r.body.url.slice(0, 2001) : '');
      if (u.error) return send(res, 400, { error: URL_ERRORS[u.error] || 'bad link', code: u.error });
      const dup = findDuplicate([u.key]);
      if (dup) return send(res, 409, { error: 'that album is here already', code: 'duplicate', album: { id: dup.id, title: dup.title } });
      sweepPreviews();
      const out = { url: u.url, kind: u.kind, warn: u.warn, title: null, date: null, cover: null, reason: null, token: null };
      if (!budget()) { out.reason = 'busy'; return send(res, 200, out); }
      spend();
      const f = await fetchAlbum(u.url);
      const alias = f && f.finalUrl ? E.aliasOf(f.finalUrl) : null;
      if (alias && alias !== u.key) {
        const d2 = findDuplicate([alias]);
        if (d2) return send(res, 409, { error: 'that album is here already', code: 'duplicate', album: { id: d2.id, title: d2.title } });
      }
      let cover = null;
      if (f && f.image && COVER.TYPES[f.image.type] && COVER.sniffImage(f.image.buf) === f.image.type && f.image.buf.length <= MAX_COVER) {
        cover = { id: db.saveCover(f.image), type: f.image.type };
      }
      const token = crypto.randomBytes(12).toString('hex');
      previews.set(token, { key: u.key, alias: alias && alias !== u.key ? alias : null, by: me.id, cover, reason: cover ? null : (f && f.reason) || 'no-image', at: Date.now() });
      out.token = token;
      out.title = f && f.title ? cleanText(f.title, LIMITS.title) : null;
      out.date = f && str(f.date) ? E.checkDate(f.date, thisYear()) || null : null;
      out.cover = cover ? '/api/family/albumes/covers/' + cover.id : null;
      out.reason = cover ? null : (f && f.reason) || 'no-image';
      return send(res, 200, out);
    }
    if (a !== 'albums' || n > 3) { if (method !== 'GET' && method !== 'HEAD') req.resume(); return send(res, 404, { error: 'not found' }); }

    if (n === 1) {
      if (method !== 'POST') { req.resume(); return send(res, 405, { error: 'method not allowed' }); }
      const r = await body();
      if (r.error) return send(res, r.error, { error: 'bad request' });
      if (db.ids().length >= LIMITS.albums) return send(res, 400, { error: 'at most ' + LIMITS.albums + ' albums' });
      const chk = checkAlbum(r.body, null, new Set(names().keys()), thisYear());
      if (chk.error) return send(res, 400, { error: chk.error, code: chk.code });
      const key = E.normalizeUrl(chk.value.url).key;
      const token = str(r.body.token) && TOKEN.test(r.body.token) ? r.body.token : null;
      const pv = token ? previews.get(token) : null;
      const claim = pv && pv.by === me.id && pv.key === key ? pv : null;
      const dup = findDuplicate([key, claim && claim.alias]);
      if (dup) return send(res, 409, { error: 'that album is here already', code: 'duplicate', album: { id: dup.id, title: dup.title } });
      const taken = new Set(db.ids().concat(db.deleted().map(x => x.id)));
      let aid;
      do { aid = 'a' + crypto.randomBytes(5).toString('hex'); } while (taken.has(aid));
      const at = now().toISOString();
      const album = Object.assign({ v: 1, id: aid }, chk.value, {
        cover: claim && claim.cover ? { id: claim.cover.id, type: claim.cover.type, src: 'google', at } : null,
        alias: claim ? claim.alias : null,
        addedBy: me.id, addedAt: at, updatedBy: me.id, updatedAt: at, rev: 1
      });
      db.write(album);
      if (claim) {
        previews.delete(token);
        // the link was fetched a moment ago: no second fetch for a cover it did not have
        if (!album.cover) tried.set(aid, { at: Date.now(), reason: claim.reason || 'no-image' });
      } else enqueue(aid);
      log('[family] albumes: an album added by ' + me.id);
      return send(res, 200, one(album, me));
    }

    if (!ALBUM_ID.test(id || '')) { if (method !== 'GET' && method !== 'HEAD') req.resume(); return send(res, 404, { error: 'no such album' }); }

    if (n === 3 && what === 'history') {
      if (method !== 'GET') return send(res, 405, { error: 'method not allowed' });
      if (!me.isAdmin) return send(res, 403, { error: 'only an admin can see the history' });
      const ps = names();
      return send(res, 200, { history: db.history(id).map(h => ({ ver: h.ver, title: h.album.title, date: h.album.date, rev: h.album.rev, at: h.album.updatedAt, by: who(ps, h.album.updatedBy) })) });
    }
    if (n === 3 && what === 'restore') {
      if (method !== 'POST') { req.resume(); return send(res, 405, { error: 'method not allowed' }); }
      if (!me.isAdmin) { req.resume(); return send(res, 403, { error: 'only an admin can put back an earlier version' }); }
      const r = await body();
      if (r.error) return send(res, r.error, { error: 'bad request' });
      const ver = isPlainObject(r.body) && str(r.body.ver) ? r.body.ver : '';
      const h = db.history(id).find(x => x.ver === ver);
      if (!h) return send(res, 404, { error: 'no such version' });
      const cur = db.read(id);
      const dup = findDuplicate(keysOf(h.album), id);
      if (dup) return send(res, 409, { error: 'another album has that link now', code: 'duplicate', album: { id: dup.id, title: dup.title } });
      // the cover there now stays (same link); else the old one if its picture is still here
      const keepCur = cur && cur.url === h.album.url && cur.cover && db.findCover(cur.cover.id);
      const cover = keepCur ? cur.cover : (h.album.cover && db.findCover(h.album.cover.id) ? h.album.cover : null);
      const album = Object.assign({}, h.album, { id, cover, updatedBy: me.id, updatedAt: now().toISOString(), rev: (cur ? cur.rev : h.album.rev) + 1 });
      db.write(album);
      if (!album.cover) { tried.delete(id); enqueue(id); }
      log('[family] albumes: an album restored by ' + me.id);
      return send(res, 200, one(album, me));
    }

    const album = db.read(id);
    if (!album) { if (method !== 'GET' && method !== 'HEAD') req.resume(); return send(res, 404, { error: 'no such album' }); }
    const may = !!me.isAdmin || (!!album.addedBy && album.addedBy === me.id);

    if (n === 2) {
      if (method === 'GET') return send(res, 200, one(album, me));
      if (method === 'DELETE') {
        if (!may) return send(res, 403, { error: 'only an admin or who added it can delete it' });
        db.remove(id);   // its cover picture stays, so bringing it back keeps it
        log('[family] albumes: an album deleted by ' + me.id);
        return send(res, 200, { deleted: id });
      }
      if (method !== 'PUT') { req.resume(); return send(res, 405, { error: 'method not allowed' }); }
      if (!may) { req.resume(); return send(res, 403, { error: 'only an admin or who added it can change it' }); }
      const r = await body();
      if (r.error) return send(res, r.error, { error: 'bad request' });
      if (!isPlainObject(r.body)) return send(res, 400, { error: 'send an object' });
      const cur = db.read(id);   // again: the body took a while
      if (!cur) return send(res, 404, { error: 'no such album' });
      if (r.body.rev !== undefined && r.body.rev !== cur.rev) return send(res, 409, { error: 'someone else changed this album meanwhile', code: 'changed', album: view(cur, names(), me) });
      const chk = checkAlbum(r.body, cur, new Set(names().keys()), thisYear());
      if (chk.error) return send(res, 400, { error: chk.error, code: chk.code });
      const out = Object.assign(chk.value, { updatedBy: me.id, updatedAt: now().toISOString(), rev: cur.rev + 1 });
      const linkChanged = E.normalizeUrl(out.url).key !== E.normalizeUrl(cur.url).key;
      if (linkChanged) {
        const dup = findDuplicate([E.normalizeUrl(out.url).key], id);
        if (dup) return send(res, 409, { error: 'that album is here already', code: 'duplicate', album: { id: dup.id, title: dup.title } });
        // another album: its own cover (an uploaded one stays: it was chosen by hand)
        out.alias = null;
        if (out.cover && out.cover.src === 'google') { db.dropCover(out.cover.id); out.cover = null; }
      }
      db.write(out);
      if (linkChanged && !out.cover) { tried.delete(id); enqueue(id); }
      log('[family] albumes: an album changed by ' + me.id);
      return send(res, 200, one(out, me));
    }

    if (what === 'refresh') {
      if (method !== 'POST') { req.resume(); return send(res, 405, { error: 'method not allowed' }); }
      req.resume();
      if (!may) return send(res, 403, { error: 'only an admin or who added it can do that' });
      if (!budget()) return send(res, 429, { error: 'too many fetches this hour; try again later', code: 'busy' });
      const q = queue.indexOf(id);
      if (q >= 0) queue.splice(q, 1);
      const r = await refresh(id);
      const cur = db.read(id);
      if (!cur) return send(res, 404, { error: 'no such album' });
      return send(res, 200, Object.assign(one(cur, me), { reason: r.ok ? null : r.reason }));
    }
    if (what === 'cover') {
      if (method !== 'POST') { req.resume(); return send(res, 405, { error: 'method not allowed' }); }
      if (!may) { req.resume(); return send(res, 403, { error: 'only an admin or who added it can change the cover' }); }
      const r = await readImage(req);
      if (r.error) return send(res, r.error, { error: r.error === 413 ? 'a cover is at most 2 MB' : r.error === 415 ? 'a cover is a JPEG, PNG or WebP picture' : 'the upload did not finish' });
      const cur = db.read(id);
      if (!cur) return send(res, 404, { error: 'no such album' });
      const old = cur.cover;
      cur.cover = { id: db.saveCover(r.image), type: r.image.type, src: 'upload', at: now().toISOString() };
      db.write(cur, { history: false });
      if (old) db.dropCover(old.id);
      const q = queue.indexOf(id);
      if (q >= 0) queue.splice(q, 1);
      tried.delete(id);
      log('[family] albumes: a cover uploaded by ' + me.id);
      return send(res, 200, one(cur, me));
    }
    if (method !== 'GET' && method !== 'HEAD') req.resume();
    return send(res, 404, { error: 'not found' });
  }

  // for tests: wait until the background fetches are done
  async function idle() { while (running !== null || queue.length) await new Promise(r => setTimeout(r, 5)); }

  /**
   * Recuerdos: an admin approved someone in an album's "quiénes estaban" (vps/family-recuerdos.js).
   * The same store and history copy as an edit here. Returns { ok } or { status, error }.
   */
  function addMember(id, memberId, byId) {
    const cur = db.read(id);
    if (!cur) return { status: 409, error: 'that album is not there any more' };
    if (cur.members.includes(memberId)) return { ok: true };
    const chk = checkAlbum({ members: cur.members.concat([memberId]) }, cur, new Set(names().keys()), thisYear());
    if (chk.error) return { status: 409, error: chk.error };
    db.write(Object.assign(chk.value, { updatedBy: byId, updatedAt: now().toISOString(), rev: cur.rev + 1 }));
    log('[family] albumes: someone added to an album by ' + byId + ' (a suggestion in Recuerdos)');
    return { ok: true };
  }

  return { handle, today, idle, addMember };
}

module.exports = { create, checkAlbum, normalize, LIMITS, MAX_COVER, PER_HOUR, RETRY_MS };
