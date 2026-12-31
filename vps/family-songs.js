/* ================================================================
   CANCIONERO — the family's songs and poems, on the server
   (vps/family-songs.js; the family site only, see vps/FAMILY_SITE.md)

   One JSON file per song or poem, so an edit rewrites only that one:

     DATA_DIR/_cancionero/songs/<id>.json
       { v: 1, id, kind: 'cancion' | 'poema', title,
         credit,                  "de quién es": who wrote it, composed it, sang it first
         family,                  "en la familia": who sings it, where it comes from (free text)
         members: [member ids],   people on the roster it is tied to ("la canta …")
         year: 1987 | null,       when it came into the family
         tags: ['cumpleaños', 'sobremesa'],   lower case, as typed (an occasion, a kind)
         notes,                   anything else (several lines)
         body,                    the lyrics, with chords in ChordPro (js/cancionero-engine.js parseSong)
         abc,                     the melody in ABC notation (optional; parseAbc there)
         album,                   a Google Photos album of it (optional; '' for none): a share link
                                  cleaned by js/albumes-engine.js normalizeUrl, as in Álbumes
                                  (https://photos.google.com/share/<id>?key=<key>,
                                  https://photos.app.goo.gl/<code> or https://photos.google.com/album/<id>;
                                  every query parameter but key dropped). A file without it reads as ''.
         recordings: [{ id, type, title, size, by, at,
                       date?,     when it was recorded: 'YYYY', 'YYYY-MM' or 'YYYY-MM-DD' (optional);
                                  a dated recording is also a memory in Recuerdos (vps/family-recuerdos.js)
                       place? }], where (optional, at most 80 characters)
         addedBy, addedAt, updatedBy, updatedAt, rev }
     DATA_DIR/_cancionero/files/<recording id>.<ext>   the recordings themselves
     DATA_DIR/.history/_cancionero/<song id>/<time>-<rand>.json
                              the copy each write replaced (the last 30), and a deleted
                              song's last copy, so an admin can bring it back

   Ids: a song's is 's' + 10 hex digits (a hand-written file may use 1-40
   lower-case letters, digits, '_' or '-', as its file name); a
   recording's is 32 hex digits, made here. Nothing else ever names a file.

   Recordings (a family member singing it, an old home video): audio
   (MP3, M4A/AAC, Ogg, WebM, WAV) or video (MP4, MOV, WebM), at most
   95 MB each (Cloudflare's free plan refuses a request body over 100
   MB), 12 a song, 5 GB in all. The first bytes must match the declared
   type, so nothing stored can be a page or a script. They are kept apart
   from Árbol's family files (vps/family-files.js): those are capped at
   25 MB and audio only, read whole into memory, and served without byte
   ranges, which a phone needs to play a video. Here an upload streams to
   disk and a file is served in ranges.

   Who may do what (all of it only while the app is turned on):
     - everyone signed in reads everything and plays every recording;
     - anyone signed in adds a song or a poem, edits any of them (the
       last editor and the time are kept; a copy of what it replaced goes
       to the history), and attaches a recording;
     - the person who added a song, or an admin, deletes it; the person
       who added a recording, or an admin, changes its title, date and
       place (PUT …/recordings/<id>) or deletes it;
     - admins (FAMILY_ADMINS) see a song's history and put back an
       earlier version, or a deleted song.
   Every field is checked here; the file is re-read and checked on every
   request, so a hand edit shows at once and a bad field is dropped,
   never served.
   ================================================================ */
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const E = require('../js/cancionero-engine.js');
const N = require('../js/navidad-engine.js');   // localDay / dayNum: the family's calendar day
const AL = require('../js/albumes-engine.js');   // normalizeUrl: Google Photos album links (shared with Álbumes)

const SONG_ID = /^[a-z0-9][a-z0-9_-]{0,39}$/;
const FILE_ID = /^[a-f0-9]{32}$/;
const MEMBER_ID = /^p[a-f0-9]{12}$/;
const VER_ID = /^[0-9TZ-]{20,30}-[a-f0-9]{4}$/;
const KINDS = ['cancion', 'poema'];
const LIMITS = {
  songs: 1000, title: 100, credit: 120, family: 300, notes: 2000, body: 20000, bodyLines: 1500, abc: 6000,
  tags: 10, tag: 30, members: 30, recordings: 12, recTitle: 80, recPlace: 80, text: 3000
};
const MAX_FILE = 95 * 1024 * 1024;
const MAX_TOTAL = 5 * 1024 * 1024 * 1024;
const HISTORY_KEEP = 30;
const TZ = 'America/Santiago';   // the family's clock for "today" (the hub card)

// What a recording may be: its file extension, and a check of its first bytes
const TYPES = {
  'audio/mpeg': { ext: 'mp3', sniff: (b, a) => a(0, 3) === 'ID3' || (b[0] === 0xFF && (b[1] & 0xE0) === 0xE0) },
  'audio/mp4': { ext: 'm4a', sniff: (b, a) => a(4, 8) === 'ftyp' },
  'audio/aac': { ext: 'aac', sniff: (b) => b[0] === 0xFF && (b[1] & 0xF6) === 0xF0 },
  'audio/ogg': { ext: 'ogg', sniff: (b, a) => a(0, 4) === 'OggS' },
  'audio/webm': { ext: 'weba', sniff: (b) => b[0] === 0x1A && b[1] === 0x45 && b[2] === 0xDF && b[3] === 0xA3 },
  'audio/wav': { ext: 'wav', sniff: (b, a) => a(0, 4) === 'RIFF' && a(8, 12) === 'WAVE' },
  'video/mp4': { ext: 'mp4', sniff: (b, a) => a(4, 8) === 'ftyp' },
  'video/quicktime': { ext: 'mov', sniff: (b, a) => /^(ftyp|moov|mdat|wide|free|skip|pnot)$/.test(a(4, 8)) },
  'video/webm': { ext: 'webm', sniff: (b) => b[0] === 0x1A && b[1] === 0x45 && b[2] === 0xDF && b[3] === 0xA3 }
};
// Names browsers and phones give the same types
const ALIASES = { 'audio/mp3': 'audio/mpeg', 'audio/x-m4a': 'audio/mp4', 'audio/m4a': 'audio/mp4', 'audio/x-wav': 'audio/wav', 'audio/wave': 'audio/wav',
  'audio/vnd.wave': 'audio/wav', 'audio/x-aac': 'audio/aac', 'audio/aacp': 'audio/aac', 'video/x-m4v': 'video/mp4', 'audio/opus': 'audio/ogg' };
const EXT_TYPE = Object.fromEntries(Object.entries(TYPES).map(([t, x]) => [x.ext, t]));

function mediaType(ct) {
  const t = String(ct || '').split(';')[0].trim().toLowerCase();
  const n = ALIASES[t] || t;
  return TYPES[n] ? n : null;
}
function sniff(type, buf) {
  if (!buf || buf.length < 12 || !TYPES[type]) return false;
  return TYPES[type].sniff(buf, (a, b) => buf.slice(a, b).toString('latin1'));
}

function cleanText(v, max) {
  return String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}
// Several lines: line breaks kept (at most two blank lines in a row), tabs as spaces, other control characters out.
function cleanBlock(v, max, keepSpaces) {
  return String(v == null ? '' : v).replace(/\r\n?/g, '\n').replace(/\t/g, '    ')
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u2028\u2029]/g, keepSpaces ? '' : ' ')
    .split('\n').map(l => keepSpaces ? l.replace(/\s+$/, '') : l.replace(/\s+/g, ' ').trim()).join('\n')
    .replace(/\n{4,}/g, '\n\n\n').replace(/^\n+|\n+$/g, '').slice(0, max);
}
function isPlainObject(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }
function str(v) { return typeof v === 'string'; }
function readJson(file) { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; } }
function stamp() { return new Date().toISOString().replace(/[:.]/g, '-') + '-' + crypto.randomBytes(2).toString('hex'); }
// A tag: lower case, letters (any language), digits, spaces and '-'
function cleanTag(v) {
  const t = cleanText(v, 200).toLowerCase();
  if (!t || t.length > LIMITS.tag || !/^[\p{L}\p{N}][\p{L}\p{N} -]*$/u.test(t)) return null;
  return t;
}

// ---------------------------------------------------------------
// Checks: each returns { value } or { error }
// ---------------------------------------------------------------
/**
 * A song from a person: every field optional on an edit (cur given), title needed on a new one.
 * members: the roster's ids (a member kept from before stays even if they left the roster).
 */
function checkSong(body, cur, members, thisYear) {
  if (!isPlainObject(body)) return { error: 'send the song as an object' };
  const s = cur ? JSON.parse(JSON.stringify(cur)) : { kind: 'cancion', title: '', credit: '', family: '', members: [], year: null, tags: [], notes: '', body: '', abc: '', album: '' };
  if (body.kind !== undefined) { if (!KINDS.includes(body.kind)) return { error: 'kind is cancion or poema' }; s.kind = body.kind; }
  if (body.title !== undefined || !cur) {
    if (!str(body.title) || body.title.length > LIMITS.title * 2) return { error: 'a title is needed (at most ' + LIMITS.title + ' characters)' };
    const t = cleanText(body.title, LIMITS.title + 1);
    if (!t) return { error: 'a title is needed' };
    if (t.length > LIMITS.title) return { error: 'the title is at most ' + LIMITS.title + ' characters' };
    s.title = t;
  }
  for (const [k, max] of [['credit', LIMITS.credit], ['family', LIMITS.family]]) {
    if (body[k] === undefined) continue;
    if (!str(body[k])) return { error: k + ' is text' };
    const t = cleanText(body[k], max + 1);
    if (t.length > max) return { error: k + ' is at most ' + max + ' characters' };
    s[k] = t;
  }
  if (body.notes !== undefined) {
    if (!str(body.notes)) return { error: 'notes are text' };
    const t = cleanBlock(body.notes, LIMITS.notes + 1);
    if (t.length > LIMITS.notes) return { error: 'the notes are at most ' + LIMITS.notes + ' characters' };
    s.notes = t;
  }
  if (body.year !== undefined) {
    if (body.year === null || body.year === '') s.year = null;
    else if (!Number.isInteger(body.year) || body.year < 1700 || body.year > thisYear) return { error: 'the year is a whole year from 1700 to ' + thisYear };
    else s.year = body.year;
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
    s.tags = out;
  }
  if (body.members !== undefined) {
    if (!Array.isArray(body.members) || body.members.length > LIMITS.members) return { error: 'at most ' + LIMITS.members + ' people' };
    const had = new Set(cur ? cur.members : []), out = [];
    for (const id of body.members) {
      if (!str(id) || !MEMBER_ID.test(id) || (!members.has(id) && !had.has(id))) return { error: 'that person is not on the roster' };
      if (!out.includes(id)) out.push(id);
    }
    s.members = out;
  }
  if (body.body !== undefined) {
    if (!str(body.body)) return { error: 'the lyrics are text' };
    if (body.body.length > LIMITS.body * 2) return { error: 'the lyrics are at most ' + LIMITS.body + ' characters' };
    const t = cleanBlock(body.body, LIMITS.body + 1, true);
    if (t.length > LIMITS.body) return { error: 'the lyrics are at most ' + LIMITS.body + ' characters' };
    if (t.split('\n').length > LIMITS.bodyLines) return { error: 'the lyrics are at most ' + LIMITS.bodyLines + ' lines' };
    s.body = t;
  }
  if (body.abc !== undefined) {
    if (!str(body.abc)) return { error: 'the melody is text' };
    if (body.abc.length > LIMITS.abc * 2) return { error: 'the melody is at most ' + LIMITS.abc + ' characters' };
    const t = cleanBlock(body.abc, LIMITS.abc + 1, true);
    if (t.length > LIMITS.abc) return { error: 'the melody is at most ' + LIMITS.abc + ' characters' };
    if (t && !E.parseAbc(t).play.length) return { error: 'the melody has no notes (ABC: K: then notes like G2 A B)' };
    s.abc = t;
  }
  if (body.album !== undefined) {
    if (body.album === null) s.album = '';
    else if (!str(body.album) || body.album.length > 2000) return { error: 'the album is a Google Photos link', code: 'not-url' };
    else if (!body.album.trim()) s.album = '';
    else {
      const u = AL.normalizeUrl(body.album);
      if (u.error) return { error: 'the album must be a Google Photos album link (photos.google.com/share/…?key=… or photos.app.goo.gl/…)', code: u.error };
      s.album = u.url;
    }
  }
  return { value: s };
}
/**
 * A recording's own fields from a person: { title?, date?, place? }, each optional.
 * date: 'YYYY', 'YYYY-MM' or 'YYYY-MM-DD' (a real day, 1850..this year); '' or null clears it.
 * Gives { value: { title?, date?, place? } } (only the fields given; date/place null = clear) or { error }.
 */
function checkRecording(body, thisYear) {
  if (!isPlainObject(body)) return { error: 'send { title?, date?, place? }' };
  const out = {};
  if (body.title !== undefined) {
    if (!str(body.title) || body.title.length > LIMITS.recTitle * 2) return { error: 'the title is text (at most ' + LIMITS.recTitle + ' characters)' };
    out.title = cleanText(body.title, LIMITS.recTitle);
  }
  if (body.date !== undefined) {
    if (body.date === null || body.date === '') out.date = null;
    else {
      const d = str(body.date) ? AL.checkDate(body.date.trim(), thisYear) : null;
      if (!d) return { error: 'the date is a year (' + AL.MIN_YEAR + '-' + thisYear + '), a month (1994-01) or a day (1994-01-04)', code: 'date' };
      out.date = d;
    }
  }
  if (body.place !== undefined) {
    if (body.place !== null && !str(body.place)) return { error: 'the place is text' };
    const p = cleanText(body.place, LIMITS.recPlace + 1);
    if (p.length > LIMITS.recPlace) return { error: 'the place is at most ' + LIMITS.recPlace + ' characters', code: 'place' };
    out.place = p || null;
  }
  return { value: out };
}
function applyRecording(rec, v) {
  if (v.title !== undefined) rec.title = v.title;
  if (v.date !== undefined) { if (v.date) rec.date = v.date; else delete rec.date; }
  if (v.place !== undefined) { if (v.place) rec.place = v.place; else delete rec.place; }
}

// A stored album link, read defensively: cleaned again, '' when it is not one.
function albumOf(v) {
  if (!str(v) || !v.trim() || v.length > 2000) return '';
  const u = AL.normalizeUrl(v);
  return u.error ? '' : u.url;
}

// What is on disk was written here or by hand: read it defensively.
function normalize(d, id) {
  if (!isPlainObject(d) || (d.v !== undefined && d.v !== 1)) return null;   // v may be left out by hand; a later format is not read
  const title = cleanText(d.title, LIMITS.title);
  if (!title) return null;
  const tags = [], seen = new Set();
  for (const t of Array.isArray(d.tags) ? d.tags : []) {
    const c = str(t) ? cleanTag(t) : null;
    if (c && !seen.has(E.fold(c)) && tags.length < LIMITS.tags) { seen.add(E.fold(c)); tags.push(c); }
  }
  const recs = [], rids = new Set();
  for (const r of Array.isArray(d.recordings) ? d.recordings : []) {
    if (recs.length >= LIMITS.recordings) break;
    if (!isPlainObject(r) || !str(r.id) || !FILE_ID.test(r.id) || rids.has(r.id) || !TYPES[r.type]) continue;
    rids.add(r.id);
    const rec = {
      id: r.id, type: r.type, title: cleanText(r.title, LIMITS.recTitle),
      size: Number.isInteger(r.size) && r.size > 0 ? r.size : 0,
      by: str(r.by) && MEMBER_ID.test(r.by) ? r.by : null, at: str(r.at) ? r.at : ''
    };
    // when and where it was recorded (optional): a bad date reads as none
    const date = str(r.date) ? AL.checkDate(r.date, 2999) : null;
    if (date) rec.date = date;
    const place = cleanText(r.place, LIMITS.recPlace);
    if (place) rec.place = place;
    recs.push(rec);
  }
  return {
    v: 1, id, kind: KINDS.includes(d.kind) ? d.kind : 'cancion', title,
    credit: cleanText(d.credit, LIMITS.credit), family: cleanText(d.family, LIMITS.family),
    members: Array.isArray(d.members) ? [...new Set(d.members.filter(m => str(m) && MEMBER_ID.test(m)))].slice(0, LIMITS.members) : [],
    year: Number.isInteger(d.year) && d.year >= 1700 && d.year <= 2999 ? d.year : null,
    tags, notes: cleanBlock(d.notes, LIMITS.notes),
    body: cleanBlock(d.body, LIMITS.body, true), abc: cleanBlock(d.abc, LIMITS.abc, true),
    album: albumOf(d.album),
    recordings: recs,
    addedBy: str(d.addedBy) && MEMBER_ID.test(d.addedBy) ? d.addedBy : null, addedAt: str(d.addedAt) ? d.addedAt : '',
    updatedBy: str(d.updatedBy) && MEMBER_ID.test(d.updatedBy) ? d.updatedBy : null, updatedAt: str(d.updatedAt) ? d.updatedAt : '',
    rev: Number.isInteger(d.rev) && d.rev > 0 ? d.rev : 1
  };
}

// ---------------------------------------------------------------
// The store
// ---------------------------------------------------------------
function store(dataDir) {
  const dir = path.join(dataDir, '_cancionero', 'songs');
  const filesDir = path.join(dataDir, '_cancionero', 'files');
  const histRoot = path.join(dataDir, '.history', '_cancionero');
  const file = (id) => path.join(dir, id + '.json');

  function ids() {
    try { return fs.readdirSync(dir).map(f => /^(.+)\.json$/.exec(f)).filter(m => m && SONG_ID.test(m[1])).map(m => m[1]); }
    catch { return []; }
  }
  function read(id) { return SONG_ID.test(id || '') ? normalize(readJson(file(id)), id) : null; }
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
    } catch (e) { console.warn('[family] cancionero: could not keep a history copy: ' + e.message); }
  }
  function write(song) {
    fs.mkdirSync(dir, { recursive: true });
    keepCopy(song.id);
    const f = file(song.id), tmp = f + '.' + process.pid + '.part';
    fs.writeFileSync(tmp, JSON.stringify(song, null, 1));
    fs.renameSync(tmp, f);
  }
  function remove(id) { keepCopy(id); try { fs.unlinkSync(file(id)); } catch {} }
  // a song's earlier versions, newest first: [{ ver, song }]
  function history(id) {
    if (!SONG_ID.test(id || '')) return [];
    const h = path.join(histRoot, id);
    let list = [];
    try { list = fs.readdirSync(h).filter(x => x.endsWith('.json')).sort().reverse(); } catch { return []; }
    return list.map(x => ({ ver: x.slice(0, -5), song: normalize(readJson(path.join(h, x)), id) })).filter(x => x.song && VER_ID.test(x.ver));
  }
  function deleted() {
    let list = [];
    try { list = fs.readdirSync(histRoot).filter(x => SONG_ID.test(x)); } catch { return []; }
    const live = new Set(ids());
    return list.filter(id => !live.has(id)).map(id => { const h = history(id); return h.length ? { id, ver: h[0].ver, song: h[0].song } : null; }).filter(Boolean);
  }

  // ---- recordings ----
  function findFile(id) {
    if (!FILE_ID.test(id || '')) return null;
    for (const ext of Object.keys(EXT_TYPE)) {
      const p = path.join(filesDir, id + '.' + ext);
      try { const st = fs.statSync(p); if (st.isFile()) return { path: p, type: EXT_TYPE[ext], size: st.size }; } catch {}
    }
    return null;
  }
  function filesTotal() {
    try { return fs.readdirSync(filesDir).reduce((n, f) => { try { return n + fs.statSync(path.join(filesDir, f)).size; } catch { return n; } }, 0); }
    catch { return 0; }
  }
  function dropFile(id) { const f = findFile(id); if (f) try { fs.unlinkSync(f.path); } catch {} }
  return { ids, read, all, write, remove, history, deleted, findFile, filesTotal, dropFile, filesDir };
}

// Stream a request body into a file, refusing past `limit` bytes.
// Resolves { size, head } (the first bytes), or { error: status }.
function receive(req, dest, limit) {
  return new Promise((resolve) => {
    const declared = Number(req.headers['content-length'] || 0);
    if (declared > limit) { req.resume(); return resolve({ error: 413 }); }
    let out;
    try { out = fs.createWriteStream(dest, { flags: 'wx', mode: 0o600 }); }
    catch { req.resume(); return resolve({ error: 500 }); }
    let n = 0, head = Buffer.alloc(0), failed = null, settled = false;
    const fail = (status) => {
      if (failed) return;
      failed = status;
      req.unpipe(out);
      req.resume();
      out.destroy();
      fs.unlink(dest, () => {});
      finish({ error: status });
    };
    const finish = (r) => { if (!settled) { settled = true; resolve(r); } };
    req.on('data', (c) => {
      if (failed) return;
      n += c.length;
      if (head.length < 64) head = Buffer.concat([head, c.slice(0, 64 - head.length)]);
      if (n > limit) fail(413);
    });
    req.on('aborted', () => fail(400));
    req.on('error', () => fail(400));
    out.on('error', () => fail(500));
    out.on('finish', () => { if (!failed) finish({ size: n, head }); });
    req.pipe(out);
  });
}

// ---------------------------------------------------------------
// The handler
// ---------------------------------------------------------------
/**
 * deps: { dataDir, roster: () => [{ id, name, nick?, birthday? }], send, readJsonBody, log, now? }
 */
function create(deps) {
  const db = store(deps.dataDir);
  const send = deps.send, readJsonBody = deps.readJsonBody, log = deps.log || (() => {});
  const now = deps.now || (() => new Date());
  const maxFile = deps.maxFile || MAX_FILE;   // a smaller cap only in tests
  const thisYear = () => Number(N.localDay(TZ, now()).slice(0, 4));

  function names() {
    const m = new Map();
    for (const p of deps.roster()) m.set(p.id, p);
    return m;
  }
  function who(ps, id) {
    const p = id ? ps.get(id) : null;
    return p ? Object.assign({ id, name: p.name }, p.nick ? { nick: p.nick } : {}, p.guest ? { guest: true } : {}) : null;
  }
  function summary(s, ps, me) {
    const text = E.plainText(s.body);
    return {
      id: s.id, kind: s.kind, title: s.title, credit: s.credit, family: s.family, year: s.year, tags: s.tags,
      members: s.members.map(id => who(ps, id)).filter(Boolean),
      firstLine: E.firstLine(s.body), text: text.slice(0, LIMITS.text),
      chords: /\[[^\]]+\]/.test(s.body) && E.parseSong(s.body).hasChords, melody: !!s.abc, recordings: s.recordings.length,
      addedAt: s.addedAt, updatedAt: s.updatedAt, mine: s.addedBy === me.id
    };
  }
  function view(s, me) {
    const ps = names();
    const out = Object.assign({}, s, {
      members: s.members.map(id => who(ps, id) || { id, name: '?', gone: true }),
      addedBy: who(ps, s.addedBy), updatedBy: who(ps, s.updatedBy),
      recordings: s.recordings.map(r => Object.assign({}, r, { by: who(ps, r.by), mine: r.by === me.id, canDelete: me.isAdmin || r.by === me.id })),
      canDelete: !!me.isAdmin || s.addedBy === me.id
    });
    return { song: out, admin: !!me.isAdmin, me: me.id };
  }

  // The hub's card: the song of the day, or on someone's birthday a birthday song.
  function today(me) {
    const songs = db.all();
    if (!songs.length) return { show: false };
    const day = N.localDay(TZ, now());
    const dn = N.dayNum(day);
    const m = Number(day.slice(5, 7)), d = Number(day.slice(8, 10));
    const leap = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
    const isToday = (b) => b && ((b.m === m && b.d === d) || (b.m === 2 && b.d === 29 && m === 2 && d === 28 && !leap(Number(day.slice(0, 4)))));
    // the family's birthdays: a guest's is not sung here
    const bdays = deps.roster().filter(p => !p.guest && isToday(p.birthday)).map(p => Object.assign({ id: p.id, name: p.name }, p.nick ? { nick: p.nick } : {}, p.id === me.id ? { me: true } : {}));
    const forBirthday = songs.filter(s => s.tags.some(t => E.fold(t) === 'cumpleanos' || E.fold(t) === 'birthday'));
    const birthday = bdays.length > 0 && forBirthday.length > 0;
    const pool = birthday ? forBirthday : songs;
    const id = E.ofTheDay(pool.map(s => s.id), dn);
    const s = pool.find(x => x.id === id);
    return {
      show: true, day, birthday, people: bdays,
      song: { id: s.id, kind: s.kind, title: s.title, credit: s.credit, firstLine: E.firstLine(s.body), melody: !!s.abc, recordings: s.recordings.length }
    };
  }

  function serveFile(req, res, fid) {
    const f = db.findFile(fid);
    if (!f) return send(res, 404, { error: 'not found' });
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, { error: 'method not allowed' });
    res.setHeader('Content-Type', f.type);
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "sandbox; default-src 'none'");
    // "Descargar" (?descargar=1): saved instead of shown; the page's download attribute gives the name
    res.setHeader('Content-Disposition', /[?&]descargar=1(&|$)/.test(req.url || '') ? 'attachment' : 'inline');
    // ids are never reused, so a file never changes
    res.setHeader('Cache-Control', 'private, max-age=31536000, immutable');
    let start = 0, end = f.size - 1;
    const range = req.headers.range;
    if (range) {
      const m = /^bytes=(\d*)-(\d*)$/.exec(String(range).trim());
      if (m && (m[1] || m[2])) {
        if (m[1]) { start = Number(m[1]); end = m[2] ? Math.min(Number(m[2]), f.size - 1) : f.size - 1; }
        else { start = Math.max(0, f.size - Number(m[2])); }
        if (start > end || start >= f.size) {
          res.statusCode = 416;
          res.setHeader('Content-Range', 'bytes */' + f.size);
          return res.end();
        }
        res.statusCode = 206;
        res.setHeader('Content-Range', 'bytes ' + start + '-' + end + '/' + f.size);
      } else res.statusCode = 200;
    } else res.statusCode = 200;
    res.setHeader('Content-Length', end - start + 1);
    if (req.method === 'HEAD' || f.size === 0) return res.end();
    const stream = fs.createReadStream(f.path, { start, end });
    stream.on('error', () => { try { res.destroy(); } catch {} });
    stream.pipe(res);
  }

  async function upload(req, res, song, me) {
    if (song.recordings.length >= LIMITS.recordings) { req.resume(); return send(res, 400, { error: 'at most ' + LIMITS.recordings + ' recordings a song' }); }
    const type = mediaType(req.headers['content-type']);
    if (!type) { req.resume(); return send(res, 415, { error: 'a recording is audio (MP3, M4A, Ogg, WebM, WAV) or video (MP4, MOV, WebM)' }); }
    const declared = Number(req.headers['content-length'] || 0);
    if (declared > maxFile) { req.resume(); return send(res, 413, { error: 'a recording is at most ' + Math.round(maxFile / 1048576) + ' MB' }); }
    if (db.filesTotal() + declared > MAX_TOTAL) { req.resume(); return send(res, 507, { error: 'no space left for recordings' }); }
    const u = new URL(req.url || '/', 'http://family.invalid');
    const q = (k) => u.searchParams.has(k) ? u.searchParams.get(k) : undefined;
    // the title, and (optional) when and where: ?title=…&date=1994-01&place=…
    const chk = checkRecording({ title: cleanText(q('title'), LIMITS.recTitle), date: q('date'), place: q('place') }, thisYear());
    if (chk.error) { req.resume(); return send(res, 400, { error: chk.error, code: chk.code }); }
    fs.mkdirSync(db.filesDir, { recursive: true });
    const id = crypto.randomBytes(16).toString('hex');
    const dest = path.join(db.filesDir, id + '.' + TYPES[type].ext);
    const tmp = dest + '.part';
    const got = await receive(req, tmp, maxFile);
    if (got.error) return send(res, got.error, { error: got.error === 413 ? 'a recording is at most ' + Math.round(maxFile / 1048576) + ' MB' : 'the upload did not finish' });
    const drop = () => { try { fs.unlinkSync(tmp); } catch {} };
    if (!got.size) { drop(); return send(res, 400, { error: 'empty file' }); }
    if (!sniff(type, got.head)) { drop(); return send(res, 415, { error: 'the file does not match its type' }); }
    if (db.filesTotal() > MAX_TOTAL) { drop(); return send(res, 507, { error: 'no space left for recordings' }); }
    // the song may have changed while the file came in: read it again
    const cur = db.read(song.id);
    if (!cur) { drop(); return send(res, 404, { error: 'no such song' }); }
    if (cur.recordings.length >= LIMITS.recordings) { drop(); return send(res, 400, { error: 'at most ' + LIMITS.recordings + ' recordings a song' }); }
    fs.renameSync(tmp, dest);
    const rec = { id, type, title: chk.value.title, size: got.size, by: me.id, at: now().toISOString() };
    applyRecording(rec, chk.value);
    cur.recordings.push(rec);
    cur.rev += 1;
    db.write(cur);
    log('[family] cancionero: a recording added by ' + me.id);
    return send(res, 200, view(cur, me));
  }

  // ---- routes: segs after /api/family/cancionero ----
  async function handle(req, res, segs, me) {
    const method = req.method;
    const n = segs.length;
    const [a, id, what, rid] = segs;

    if (n === 0) {
      if (method !== 'GET') return send(res, 405, { error: 'method not allowed' });
      const ps = names();
      // ?full=1: with the lyrics and the melody (to print the booklet)
      const full = new URL(req.url || '/', 'http://family.invalid').searchParams.get('full') === '1';
      const songs = db.all().map(s => Object.assign(summary(s, ps, me), full ? { body: s.body, abc: s.abc } : {}));
      songs.sort((x, y) => x.title.localeCompare(y.title, 'es', { sensitivity: 'base' }));
      return send(res, 200, { songs, admin: !!me.isAdmin, me: me.id, people: [...ps.values()].map(p => Object.assign({ id: p.id, name: p.name }, p.nick ? { nick: p.nick } : {}, p.guest ? { guest: true } : {})) });
    }
    if (n === 1 && a === 'today') {
      if (method !== 'GET') return send(res, 405, { error: 'method not allowed' });
      return send(res, 200, today(me));
    }
    if (n === 1 && a === 'deleted') {
      if (method !== 'GET') return send(res, 405, { error: 'method not allowed' });
      if (!me.isAdmin) return send(res, 403, { error: 'only an admin can see deleted songs' });
      const ps = names();
      return send(res, 200, { deleted: db.deleted().map(x => ({ id: x.id, ver: x.ver, title: x.song.title, kind: x.song.kind, addedBy: who(ps, x.song.addedBy) })) });
    }
    if (n === 2 && a === 'files') {
      if (!FILE_ID.test(id || '')) return send(res, 404, { error: 'not found' });
      return serveFile(req, res, id);
    }
    if (a !== 'songs' || n > 4) return send(res, 404, { error: 'not found' });

    if (n === 1) {
      if (method !== 'POST') return send(res, 405, { error: 'method not allowed' });
      const r = await readJsonBody(req);
      if (r.error) return send(res, r.error, { error: 'bad request' });
      if (db.ids().length >= LIMITS.songs) return send(res, 400, { error: 'at most ' + LIMITS.songs + ' songs' });
      const chk = checkSong(r.body, null, new Set(names().keys()), thisYear());
      if (chk.error) return send(res, 400, { error: chk.error, code: chk.code });
      const taken = new Set(db.ids().concat(db.deleted().map(x => x.id)));
      let sid;
      do { sid = 's' + crypto.randomBytes(5).toString('hex'); } while (taken.has(sid));
      const at = now().toISOString();
      const song = Object.assign({ v: 1, id: sid }, chk.value, { recordings: [], addedBy: me.id, addedAt: at, updatedBy: me.id, updatedAt: at, rev: 1 });
      db.write(song);
      log('[family] cancionero: a song added by ' + me.id);
      return send(res, 200, view(song, me));
    }

    if (!SONG_ID.test(id || '')) return send(res, 404, { error: 'no such song' });

    // admins: a song's history, and putting a version back (a deleted song too)
    if (n === 3 && what === 'history') {
      if (method !== 'GET') return send(res, 405, { error: 'method not allowed' });
      if (!me.isAdmin) return send(res, 403, { error: 'only an admin can see the history' });
      const ps = names();
      return send(res, 200, { history: db.history(id).map(h => ({ ver: h.ver, title: h.song.title, rev: h.song.rev, at: h.song.updatedAt, by: who(ps, h.song.updatedBy), size: h.song.body.length })) });
    }
    if (n === 3 && what === 'restore') {
      if (method !== 'POST') return send(res, 405, { error: 'method not allowed' });
      if (!me.isAdmin) return send(res, 403, { error: 'only an admin can put back an earlier version' });
      const r = await readJsonBody(req);
      if (r.error) return send(res, r.error, { error: 'bad request' });
      const ver = isPlainObject(r.body) && str(r.body.ver) ? r.body.ver : '';
      const h = db.history(id).find(x => x.ver === ver);
      if (!h) return send(res, 404, { error: 'no such version' });
      const cur = db.read(id);
      const song = Object.assign({}, h.song, {
        id,
        // recordings live on: the ones there now stay, and an old one comes back only if its file is still here
        recordings: (cur ? cur.recordings : []).concat(h.song.recordings.filter(x => db.findFile(x.id) && !(cur && cur.recordings.some(y => y.id === x.id)))).slice(0, LIMITS.recordings),
        updatedBy: me.id, updatedAt: now().toISOString(), rev: (cur ? cur.rev : h.song.rev) + 1
      });
      db.write(song);
      log('[family] cancionero: a song restored by ' + me.id);
      return send(res, 200, view(song, me));
    }

    const song = db.read(id);
    if (!song) { if (method === 'POST' || method === 'PUT') req.resume(); return send(res, 404, { error: 'no such song' }); }

    if (n === 2) {
      if (method === 'GET') return send(res, 200, view(song, me));
      if (method === 'DELETE') {
        if (!me.isAdmin && song.addedBy !== me.id) return send(res, 403, { error: 'only an admin or who added it can delete it' });
        db.remove(id);
        log('[family] cancionero: a song deleted by ' + me.id);
        return send(res, 200, { deleted: id });
      }
      if (method !== 'PUT') return send(res, 405, { error: 'method not allowed' });
      const r = await readJsonBody(req);
      if (r.error) return send(res, r.error, { error: 'bad request' });
      if (!isPlainObject(r.body)) return send(res, 400, { error: 'send an object' });
      const cur = db.read(id);   // again: the body took a while
      if (!cur) return send(res, 404, { error: 'no such song' });
      if (r.body.rev !== undefined && r.body.rev !== cur.rev) return send(res, 409, { error: 'someone else changed this song meanwhile', song: view(cur, me).song });
      const chk = checkSong(r.body, cur, new Set(names().keys()), thisYear());
      if (chk.error) return send(res, 400, { error: chk.error, code: chk.code });
      const out = Object.assign(chk.value, { recordings: cur.recordings, addedBy: cur.addedBy, addedAt: cur.addedAt, updatedBy: me.id, updatedAt: now().toISOString(), rev: cur.rev + 1 });
      db.write(out);
      log('[family] cancionero: a song changed by ' + me.id);
      return send(res, 200, view(out, me));
    }

    if (what !== 'recordings') return send(res, 404, { error: 'not found' });
    if (n === 3) {
      if (method !== 'POST') { req.resume(); return send(res, 405, { error: 'method not allowed' }); }
      return upload(req, res, song, me);
    }
    // n === 4: one recording
    const rec = song.recordings.find(x => x.id === rid);
    if (!rec) return send(res, 404, { error: 'no such recording' });
    if (method === 'DELETE') {
      if (!me.isAdmin && rec.by !== me.id) return send(res, 403, { error: 'only an admin or who added it can delete it' });
      song.recordings = song.recordings.filter(x => x !== rec);
      song.rev += 1;
      db.write(song);
      db.dropFile(rec.id);
      log('[family] cancionero: a recording deleted by ' + me.id);
      return send(res, 200, view(song, me));
    }
    if (method === 'PUT') {
      if (!me.isAdmin && rec.by !== me.id) return send(res, 403, { error: 'only an admin or who added it can change it' });
      const r = await readJsonBody(req);
      if (r.error) return send(res, r.error, { error: 'bad request' });
      if (!isPlainObject(r.body) || (r.body.title === undefined && r.body.date === undefined && r.body.place === undefined)) return send(res, 400, { error: 'send { title?, date?, place? }' });
      const chk = checkRecording(r.body, thisYear());
      if (chk.error) return send(res, 400, { error: chk.error, code: chk.code });
      applyRecording(rec, chk.value);
      song.rev += 1;
      db.write(song);
      return send(res, 200, view(song, me));
    }
    return send(res, 405, { error: 'method not allowed' });
  }

  return { handle, today };
}

module.exports = { create, checkSong, checkRecording, normalize, mediaType, sniff, LIMITS, MAX_FILE, MAX_TOTAL, TYPES };
