/* ================================================================
   RECUERDOS — one timeline of the family's memories, on the server
   (vps/family-recuerdos.js; the family site only, see vps/FAMILY_SITE.md)

   The family's memories are in three places: the digitized home-video
   tapes (indexed into "moments", one short clip each), the Google Photos
   albums of Álbumes (vps/family-albums.js) and the dated recordings of
   Canciones y poemas (vps/family-songs.js). This puts them on one
   timeline, by event, newest first. It only reads: nothing here writes.

   The tapes, one JSON file each, written by hand (or a script) on the
   server; read again whenever a file changes (its mtime or size), so a
   new tape shows without a restart:

     DATA_DIR/_recuerdos/videos/<tape id>.json
       { "v": 1, "id": "cinta-04", "title": "Cinta 4", "collection": "Videos familiares",
         "google": "https://photos.google.com/share/<album>/photo/<item>?key=<key>",
         "duration": 7237,
         "segments": [{ "id": "cinta-04-01", "start": 0, "end": 560,
           "date": { "y": 1994, "m": 1, "d": 4, "approx": false, "label": "Enero de 1994" },
           "title": "…" (optional), "place": "…", "summary": "…",
           "people": ["Ana", "Luis (revisar)"], "tags": ["verano"],
           "clip": "cinta-04-01.mp4", "poster": "cinta-04-01.jpg" }] }
     DATA_DIR/_recuerdos/clips/<clip>       the moment's mp4 (H.264 + AAC plays everywhere)
     DATA_DIR/_recuerdos/posters/<poster>   its picture (jpg)

   Checked on read: a tape id is its file name (1-40 of a-z, 0-9, -); a
   segment id 1-40 of a-z, 0-9, - and unique across the tapes; a clip
   or poster name 1-40 of a-z, 0-9, - then .mp4 / .jpg; the date's year
   1850..this year or null (unknown), its month and day real ones (a day
   needs a month); start and end seconds, end after start. A bad segment
   is skipped and a bad tape file is skipped, each with one log line; a
   bad poster name only loses the poster. Nothing in a file can crash a
   request.

   Albums come in while Álbumes is on, dated recordings while Canciones y
   poemas is on (their pages and covers are not there otherwise).

   Clips and posters are served here, to anyone signed in while the app
   is on, from those two folders only (the name must match the pattern:
   a path is never taken from the request), streamed, with byte ranges
   (206, 416, Accept-Ranges: bytes; a phone will not play a video
   without them) and a validator so a phone does not fetch a clip twice.
   ================================================================ */
'use strict';

const fs = require('fs');
const path = require('path');
const R = require('../js/recuerdos-engine.js');
const AL = require('../js/albumes-engine.js');
const N = require('../js/navidad-engine.js');   // localDay: the family's calendar day
const ALBUMS = require('./family-albums.js');
const SONGS = require('./family-songs.js');

const TZ = 'America/Santiago';   // the family's clock for "today" (the hub card), as in Álbumes, Canciones and Navidad
const TAPE_ID = /^[a-z0-9-]{1,40}$/;
const SEG_ID = /^[a-z0-9-]{1,40}$/;
const CLIP = /^[a-z0-9-]{1,40}\.mp4$/;
const POSTER = /^[a-z0-9-]{1,40}\.jpg$/;
const ALBUM_ID = /^[a-z0-9][a-z0-9_-]{0,39}$/;
const SONG_ID = /^[a-z0-9][a-z0-9_-]{0,39}$/;
const MIN_YEAR = 1850;
const LIMITS = { tapes: 500, segments: 1000, title: 100, collection: 100, place: 80, summary: 3000, label: 60, people: 40, person: 60, tags: 12, tag: 30, seconds: 100 * 3600 };
const TYPES = { mp4: 'video/mp4', jpg: 'image/jpeg' };

function cleanText(v, max) {
  return String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}
function isPlainObject(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }
function str(v) { return typeof v === 'string'; }
function readJson(file) { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; } }
function cleanTag(v) {
  const t = cleanText(v, 200).toLowerCase();
  if (!t || t.length > LIMITS.tag || !/^[\p{L}\p{N}][\p{L}\p{N} -]*$/u.test(t)) return null;
  return t;
}
function seconds(v) { return typeof v === 'number' && isFinite(v) && v >= 0 && v <= LIMITS.seconds ? Math.round(v * 10) / 10 : null; }

/** A tape's Google Photos link: https on photos.google.com (or a short link), only its `key` kept. */
function googleLink(v) {
  if (!str(v) || !v || v.length > 2000) return null;
  let u;
  try { u = new URL(v.trim()); } catch { return null; }
  if (u.protocol !== 'https:' || u.username || u.password || u.port) return null;
  const host = u.hostname.toLowerCase();
  if (host !== 'photos.google.com' && host !== 'photos.app.goo.gl') return null;
  if (!/^\/[A-Za-z0-9_\/-]{1,400}$/.test(u.pathname)) return null;
  const key = u.searchParams.get('key');
  return 'https://' + host + u.pathname + (key && /^[A-Za-z0-9_-]{4,200}$/.test(key) ? '?key=' + key : '');
}

/** { y, m, d, approx, label } as the tape gives it, checked; or { error }. */
function checkDate(v, maxYear) {
  if (v === undefined || v === null) return { value: { y: null, m: null, d: null, approx: false, label: '' } };
  if (!isPlainObject(v)) return { error: 'the date is an object' };
  const int = (x) => x === undefined || x === null || x === 0 ? null : Number.isInteger(x) ? x : NaN;
  const y = int(v.y), m = int(v.m), d = int(v.d);
  if (Number.isNaN(y) || Number.isNaN(m) || Number.isNaN(d)) return { error: 'the date has a part that is not a whole number' };
  if (y !== null && (y < MIN_YEAR || y > maxYear)) return { error: 'the year is not ' + MIN_YEAR + '-' + maxYear };
  if (m !== null && (y === null || m < 1 || m > 12)) return { error: 'a bad month (or a month without a year)' };
  if (d !== null) {
    if (m === null) return { error: 'a day without a month' };
    const t = new Date(Date.UTC(y, m - 1, d));
    if (t.getUTCMonth() !== m - 1 || t.getUTCDate() !== d) return { error: 'a day that is not in that month' };
  }
  const approx = v.approx === true;
  const out = { y, m, d, approx, label: cleanText(v.label, LIMITS.label) };
  return { value: out };
}

/**
 * One tape file, checked. Returns { tape, problems: [text] } (tape null when the file is unusable).
 * thisYear: the latest year a date may have.
 */
function checkTape(d, fileId, thisYear) {
  const problems = [];
  if (!isPlainObject(d)) return { tape: null, problems: ['not a JSON object'] };
  if (d.v !== undefined && d.v !== 1) return { tape: null, problems: ['format v' + d.v + ' is not read (v 1 is)'] };
  if (d.id !== undefined && d.id !== fileId) problems.push('its id "' + cleanText(d.id, 60) + '" is not its file name; the file name counts');
  if (!Array.isArray(d.segments)) return { tape: null, problems: problems.concat(['no segments list']) };
  const tape = {
    id: fileId,
    title: cleanText(d.title, LIMITS.title) || fileId,
    collection: cleanText(d.collection, LIMITS.collection),
    google: googleLink(d.google),
    duration: seconds(d.duration),
    segments: []
  };
  if (d.google !== undefined && d.google !== '' && !tape.google) problems.push('its google link is not a Google Photos https link; left out');
  const ids = new Set();
  d.segments.forEach((s, i) => {
    const where = 'segment ' + (i + 1) + (isPlainObject(s) && str(s.id) ? ' (' + cleanText(s.id, 50) + ')' : '');
    if (tape.segments.length >= LIMITS.segments) { problems.push(where + ': more than ' + LIMITS.segments + ' segments; skipped'); return; }
    if (!isPlainObject(s)) { problems.push(where + ': not an object; skipped'); return; }
    if (!str(s.id) || !SEG_ID.test(s.id)) { problems.push(where + ': a bad id; skipped'); return; }
    if (ids.has(s.id)) { problems.push(where + ': its id is used twice; skipped'); return; }
    const start = seconds(s.start), end = s.end === undefined || s.end === null ? null : seconds(s.end);
    if (start === null) { problems.push(where + ': a bad start; skipped'); return; }
    if (s.end !== undefined && s.end !== null && (end === null || end <= start)) { problems.push(where + ': its end is not after its start; skipped'); return; }
    const dt = checkDate(s.date, thisYear);
    if (dt.error) { problems.push(where + ': ' + dt.error + '; skipped'); return; }
    if (s.clip !== undefined && s.clip !== null && s.clip !== '' && !(str(s.clip) && CLIP.test(s.clip))) { problems.push(where + ': a bad clip name; skipped'); return; }
    let poster = null;
    if (s.poster !== undefined && s.poster !== null && s.poster !== '') {
      if (str(s.poster) && POSTER.test(s.poster)) poster = s.poster;
      else problems.push(where + ': a bad poster name; shown without one');
    }
    const people = [], pseen = new Set();
    for (const p of Array.isArray(s.people) ? s.people : []) {
      const n = cleanText(p, LIMITS.person);
      if (!n || pseen.has(R.fold(n)) || people.length >= LIMITS.people) continue;
      pseen.add(R.fold(n)); people.push(n);
    }
    const tags = [], tseen = new Set();
    for (const t of Array.isArray(s.tags) ? s.tags : []) {
      const c = str(t) ? cleanTag(t) : null;
      if (c && !tseen.has(R.fold(c)) && tags.length < LIMITS.tags) { tseen.add(R.fold(c)); tags.push(c); }
    }
    ids.add(s.id);
    tape.segments.push({
      id: s.id, start, end, date: dt.value,
      title: cleanText(s.title, LIMITS.title), place: cleanText(s.place, LIMITS.place), summary: cleanText(s.summary, LIMITS.summary),
      people, tags, clip: str(s.clip) && s.clip ? s.clip : null, poster
    });
  });
  tape.segments.sort((a, b) => a.start - b.start);
  return { tape, problems };
}

/**
 * A video moment's title and the text under it on a card: its own title, else the
 * first sentence of its summary (then the rest is the text under it).
 */
function titleLead(seg, tape) {
  const sum = seg.summary;
  if (seg.title) return { title: seg.title, lead: sum };
  if (!sum) return { title: seg.place || (tape.title + ' · ' + R.clock(seg.start)), lead: '' };
  const m = /^(.+?[.!?…])(\s+|$)/.exec(sum);
  const first = m ? m[1] : sum;
  if (first.length <= 90) return { title: first.replace(/\.$/, ''), lead: sum.slice(first.length).trim() };
  const cut = sum.slice(0, 72).replace(/\s+\S*$/, '');
  return { title: (cut || sum.slice(0, 72)) + '…', lead: sum };
}

// ---------------------------------------------------------------
// The memories, from the three stores
// ---------------------------------------------------------------
/**
 * input: { tapes: [checked tapes], albums: [albums as vps/family-albums.js normalizes them],
 *          songs: [songs as vps/family-songs.js normalizes them], roster: [{ id, name, nick? }],
 *          hasPoster(name), hasCover(album) -> url|null }
 * Returns the memories, newest first.
 */
function buildMemories(input) {
  const out = [];
  const names = new Map((input.roster || []).map(p => [p.id, p.nick || p.name]));
  const hasPoster = input.hasPoster || (() => false);
  for (const tape of input.tapes || []) {
    const segs = tape.segments;
    segs.forEach((s, i) => {
      const tl = titleLead(s, tape);
      const dt = Object.assign({}, s.date);
      if (!dt.label) dt.label = R.dateLabel(dt, 'es');
      out.push({
        id: 'v-' + s.id, kind: 'video', date: dt, title: tl.title, lead: tl.lead, summary: s.summary, place: s.place,
        people: s.people.slice(), tags: s.tags.slice(),
        cover: s.poster && hasPoster(s.poster) ? '/api/family/recuerdos/poster/' + s.poster : null,
        open: {
          clip: s.clip ? '/api/family/recuerdos/clip/' + s.clip : null,
          tape: tape.id, tapeTitle: tape.title, collection: tape.collection, google: tape.google,
          start: s.start, end: s.end, length: s.end !== null ? Math.round((s.end - s.start) * 10) / 10 : null,
          prev: i > 0 ? 'v-' + segs[i - 1].id : null, next: i < segs.length - 1 ? 'v-' + segs[i + 1].id : null,
          index: i + 1, count: segs.length
        }
      });
    });
  }
  for (const a of input.albums || []) {
    if (!a || !a.title || !ALBUM_ID.test(a.id)) continue;
    const dt = a.date ? R.fromIso(a.date) : null;
    const date = dt ? Object.assign(dt, { label: R.dateLabel(dt, 'es'), auto: true }) : { y: null, m: null, d: null, approx: false, label: R.dateLabel(null, 'es'), auto: true };
    out.push({
      id: 'a-' + a.id, kind: 'album', date, title: a.title, lead: a.notes || '', summary: a.notes || '', place: a.place || '',
      people: (a.members || []).map(id => names.get(id)).filter(Boolean), tags: (a.tags || []).slice(),
      cover: input.hasCover ? input.hasCover(a) : null,
      open: { url: a.url, album: a.id }
    });
  }
  for (const s of input.songs || []) {
    if (!s || !SONG_ID.test(s.id)) continue;
    for (const r of s.recordings || []) {
      if (!r.date) continue;
      const dt = R.fromIso(r.date);
      if (!dt) continue;
      const title = r.title || s.title;
      out.push({
        id: 'r-' + r.id, kind: 'recording', date: Object.assign(dt, { label: R.dateLabel(dt, 'es'), auto: true }),
        title, lead: r.title ? '«' + s.title + '»' + (s.credit ? ' · ' + s.credit : '') : (s.credit || ''), summary: s.family || '',
        place: r.place || '', people: (s.members || []).map(id => names.get(id)).filter(Boolean), tags: (s.tags || []).slice(),
        cover: null,
        open: { href: 'cancionero.html#/s/' + encodeURIComponent(s.id) + '/g/' + r.id, song: s.id, rec: r.id, songTitle: s.title, songKind: s.kind, media: /^video\//.test(r.type) ? 'video' : 'audio' }
      });
    }
  }
  return R.sortMemories(out);
}

// ---------------------------------------------------------------
// The tapes on disk, read again only when a file changes
// ---------------------------------------------------------------
function tapeStore(dataDir, log, thisYear) {
  const dir = path.join(dataDir, '_recuerdos', 'videos');
  const cache = new Map();   // file -> { mtimeMs, size, year, result }
  const said = new Set();    // problems already logged (each once while it lasts)
  function say(msg) {
    if (said.has(msg)) return;
    if (said.size > 2000) said.clear();
    said.add(msg);
    log('[family] recuerdos: ' + msg);
  }
  /** The checked tapes, sorted by id; a segment id already used by an earlier tape is skipped. */
  function all() {
    let names = [];
    try { names = fs.readdirSync(dir).filter(f => f.endsWith('.json')).sort(); } catch { return []; }
    const year = thisYear();
    const live = new Set();
    const tapes = [];
    for (const f of names) {
      const id = f.slice(0, -5);
      if (!TAPE_ID.test(id)) { say('videos/' + f + ': the file name is not a tape id (1-40 of a-z, 0-9, -); skipped'); continue; }
      if (tapes.length >= LIMITS.tapes) { say('more than ' + LIMITS.tapes + ' tapes; the rest skipped'); break; }
      live.add(f);
      let st;
      try { st = fs.statSync(path.join(dir, f)); } catch { continue; }
      if (!st.isFile()) continue;
      let c = cache.get(f);
      if (!c || c.mtimeMs !== st.mtimeMs || c.size !== st.size || c.year !== year) {
        const d = readJson(path.join(dir, f));
        const result = d === null ? { tape: null, problems: ['not readable JSON'] } : checkTape(d, id, year);
        c = { mtimeMs: st.mtimeMs, size: st.size, year, result };
        cache.set(f, c);
        for (const p of result.problems) say('videos/' + f + ': ' + p);
      }
      if (c.result.tape) tapes.push(c.result.tape);
    }
    for (const k of [...cache.keys()]) if (!live.has(k)) cache.delete(k);
    // a segment id is unique across the tapes: the first tape (by file name) keeps it
    const seen = new Set();
    return tapes.map(t => {
      const segs = t.segments.filter(s => {
        if (seen.has(s.id)) { say('videos/' + t.id + '.json: segment ' + s.id + ' is also in another tape; skipped here'); return false; }
        seen.add(s.id);
        return true;
      });
      return segs.length === t.segments.length ? t : Object.assign({}, t, { segments: segs });
    });
  }
  return { all, dir };
}

// ---------------------------------------------------------------
// Streaming a file with byte ranges
// ---------------------------------------------------------------
/**
 * Serve a file (a path built from a checked name) to GET or HEAD: 200 whole, 206 for one
 * byte range, 416 for a range past the end, 304 for a fresh copy. Never read whole into memory.
 */
function serveFile(req, res, file, type, send) {
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.setHeader('Allow', 'GET, HEAD'); return send(res, 405, { error: 'method not allowed' }); }
  let st;
  try { st = fs.statSync(file); } catch { return send(res, 404, { error: 'not found' }); }
  if (!st.isFile()) return send(res, 404, { error: 'not found' });
  const size = st.size;
  const etag = '"' + size.toString(16) + '-' + Math.floor(st.mtimeMs).toString(16) + '"';
  res.setHeader('Content-Type', type);
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy', "sandbox; default-src 'none'");
  res.setHeader('Content-Disposition', 'inline');
  // a clip may be re-cut under the same name: kept a day, then checked again (ETag)
  res.setHeader('Cache-Control', 'private, max-age=86400');
  res.setHeader('ETag', etag);
  res.setHeader('Last-Modified', st.mtime.toUTCString());
  const inm = req.headers['if-none-match'];
  if (inm && String(inm).split(',').map(s => s.trim()).includes(etag)) { res.statusCode = 304; return res.end(); }
  let start = 0, end = size - 1;
  res.statusCode = 200;
  const range = req.headers.range;
  // If-Range with another validator: the whole file (the copy the phone has is old)
  const ifRange = req.headers['if-range'];
  if (range && (!ifRange || ifRange === etag)) {
    const m = /^bytes=(\d*)-(\d*)$/.exec(String(range).trim());
    // anything else (several ranges, another unit, nonsense) is ignored: the whole file
    if (m && (m[1] || m[2])) {
      if (m[1]) { start = Number(m[1]); end = m[2] ? Math.min(Number(m[2]), size - 1) : size - 1; }
      else { const n = Number(m[2]); start = Math.max(0, size - n); if (n === 0) start = size; }
      if (!Number.isSafeInteger(start) || start >= size || (m[1] && m[2] && Number(m[2]) < start)) {
        res.statusCode = 416;
        res.setHeader('Content-Range', 'bytes */' + size);
        res.setHeader('Content-Length', 0);
        return res.end();
      }
      res.statusCode = 206;
      res.setHeader('Content-Range', 'bytes ' + start + '-' + end + '/' + size);
    }
  }
  res.setHeader('Content-Length', size ? end - start + 1 : 0);
  if (req.method === 'HEAD' || size === 0) return res.end();
  const stream = fs.createReadStream(file, { start, end });
  stream.on('error', () => { try { res.destroy(); } catch {} });
  res.on('close', () => stream.destroy());
  stream.pipe(res);
}

// ---------------------------------------------------------------
// The handler
// ---------------------------------------------------------------
/**
 * deps: { dataDir, send, log, now?, roster: () => [{ id, name, nick? }], enabled: (appId) => bool }
 */
function create(deps) {
  const send = deps.send, log = deps.log || (() => {});
  const now = deps.now || (() => new Date());
  const dataDir = deps.dataDir;
  const thisYear = () => Number(N.localDay(TZ, now()).slice(0, 4));
  const tapes = tapeStore(dataDir, log, thisYear);
  const clipsDir = path.join(dataDir, '_recuerdos', 'clips');
  const postersDir = path.join(dataDir, '_recuerdos', 'posters');
  const albumsDir = path.join(dataDir, '_albumes', 'albums');
  const coversDir = path.join(dataDir, '_albumes', 'covers');
  const songsDir = path.join(dataDir, '_cancionero', 'songs');

  function isFile(p) { try { return fs.statSync(p).isFile(); } catch { return false; } }
  function readDir(dir, re, norm) {
    let names = [];
    try { names = fs.readdirSync(dir); } catch { return []; }
    return names.map(f => /^(.+)\.json$/.exec(f)).filter(m => m && re.test(m[1])).map(m => norm(readJson(path.join(dir, m[0])), m[1])).filter(Boolean);
  }
  function albums() { const y = thisYear(); return readDir(albumsDir, ALBUM_ID, (d, id) => ALBUMS.normalize(d, id, y)); }
  function songs() { return readDir(songsDir, SONG_ID, (d, id) => SONGS.normalize(d, id)); }
  function coverOf(a) {
    if (!a.cover) return null;
    const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[a.cover.type];
    return ext && isFile(path.join(coversDir, a.cover.id + '.' + ext)) ? '/api/family/albumes/covers/' + a.cover.id : null;
  }
  // all: every store whether its app is on or not (for Actividad's titles)
  function memories(all) {
    const on = (id) => all || deps.enabled(id);
    return buildMemories({
      tapes: tapes.all(),
      albums: on('albumes') ? albums() : [],
      songs: on('cancionero') ? songs() : [],
      roster: deps.roster(),
      hasPoster: (name) => isFile(path.join(postersDir, name)),
      hasCover: coverOf
    });
  }

  function today() {
    const list = memories(false);
    if (!list.length) return { show: false };
    const day = N.localDay(TZ, now());
    const pick = R.pickToday(list, day);
    if (!pick) return { show: false };
    const m = list.find(x => x.id === pick.id);
    return { show: true, day, mode: pick.mode, years: pick.years, memory: { id: m.id, kind: m.kind, title: m.title, date: m.date, place: m.place, cover: m.cover, length: m.open.length || null } };
  }

  /** Titles of memory ids, for Actividad: a function (id) -> title | null, built once when first asked. */
  function titles() {
    let map = null;
    return (id) => {
      if (!R.MEMORY_ID.test(String(id || ''))) return null;
      if (!map) { map = new Map(); for (const m of memories(true)) map.set(m.id, m.title); }
      return map.get(id) || null;
    };
  }

  // ---- routes: segs after /api/family/recuerdos ----
  function handle(req, res, segs) {
    const method = req.method;
    const n = segs.length;
    const [a, name] = segs;
    if (method !== 'GET' && method !== 'HEAD') req.resume();
    if (n === 0) {
      if (method !== 'GET') return send(res, 405, { error: 'method not allowed' });
      const list = memories(false);
      return send(res, 200, {
        memories: list,
        sources: { tapes: tapes.all().length, albumes: !!deps.enabled('albumes'), cancionero: !!deps.enabled('cancionero') }
      });
    }
    if (n === 1 && a === 'today') {
      if (method !== 'GET') return send(res, 405, { error: 'method not allowed' });
      return send(res, 200, today());
    }
    if (n === 2 && a === 'clip') {
      if (!CLIP.test(name || '')) return send(res, 404, { error: 'not found' });
      return serveFile(req, res, path.join(clipsDir, name), TYPES.mp4, send);
    }
    if (n === 2 && a === 'poster') {
      if (!POSTER.test(name || '')) return send(res, 404, { error: 'not found' });
      return serveFile(req, res, path.join(postersDir, name), TYPES.jpg, send);
    }
    return send(res, 404, { error: 'not found' });
  }

  return { handle, today, memories, titles };
}

module.exports = { create, buildMemories, checkTape, checkDate, googleLink, titleLead, serveFile, TZ, LIMITS, CLIP, POSTER };
