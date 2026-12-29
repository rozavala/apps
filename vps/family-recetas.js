/* ================================================================
   RECETAS — the family's recipes, on the server
   (vps/family-recetas.js; the family site only, see vps/FAMILY_SITE.md)

   One JSON file per recipe, so an edit rewrites only that one:

     DATA_DIR/_recetas/recipes/<id>.json
       { v: 1, id, title,
         from,                    "de quién es": whose recipe it is (free text: "de la Tata")
         members: [member ids],   people on the roster it is tied to
         story,                   la historia (optional, several lines)
         servings: 6 | null,      porciones (optional; the page scales from it)
         time,                    tiempo (optional, free text: "1 hora", "toda la tarde")
         ingredients,             one per line ("Para la masa:" is a heading; js/recetas-engine.js)
         steps,                   la preparación, one step per line
         tags: ['postre', 'navidad'],   lower case, as typed (an occasion, a kind)
         photos: [{ id, kind: 'plato' | 'tarjeta', by, at }],
                                  photos of the dish, and of the handwritten card
         addedBy, addedAt, updatedBy, updatedAt, rev }
     DATA_DIR/_recetas/photos/<photo id>.<jpg|png|webp>   the photos themselves
     DATA_DIR/_recetas/photos/<photo id>.json             { by, at, size, type }: who sent it
     DATA_DIR/.history/_recetas/<recipe id>/<time>-<rand>.json
                              the copy each write replaced (the last 30), and a deleted
                              recipe's last copy, so an admin can bring it back

   A recipe needs its title and either something typed in (an ingredient
   or a step) or one photo: a photographed card alone is a recipe, to be
   typed in later by anyone ("Falta escribirla" on the page). Nothing is
   read from the photos here (no OCR) and nothing is sent anywhere.

   Ids: a recipe's is 'r' + 10 hex digits (a hand-written file may use
   1-40 lower-case letters, digits, '_' or '-', as its file name); a
   photo's is 32 hex digits, made here. Nothing else ever names a file.

   Photos: the phone makes them a JPEG of about 1600 px (a card about
   2000 px, to keep the handwriting readable) before sending them; here
   a photo is JPEG, PNG or WebP by its first bytes (never by what the
   request says), at most 8 MB, 12 a recipe, 4 GB in all. A photo is
   sent first (POST …/photos) and is its sender's alone until a recipe
   they save names it; one never named is removed after a day. Served
   only to people signed in, with nosniff and a sandbox CSP.

   Who may do what (all of it only while the app is turned on, and never
   by a limited person or an admin's preview; vps/family-site.js already
   answers them, and this file refuses their writes again):
     - everyone with full access reads everything;
     - anyone with full access adds a recipe, edits any of them (the last
       editor and the time are kept; a copy of what it replaced goes to the
       history) and adds photos to it;
     - the person who added a recipe, or an admin, deletes it; the person
       who added a photo, or an admin, takes it out (its file goes);
     - admins (FAMILY_ADMINS) see a recipe's history and put back an
       earlier version, or a deleted recipe.
   Every field is checked here; the file is re-read and checked on every
   request, so a hand edit shows at once and a bad field is dropped,
   never served.
   ================================================================ */
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const E = require('../js/recetas-engine.js');
const { sniffImage } = require('./album-cover.js');

const RECIPE_ID = /^[a-z0-9][a-z0-9_-]{0,39}$/;
const PHOTO_ID = /^[a-f0-9]{32}$/;
const MEMBER_ID = /^p[a-f0-9]{12}$/;
const VER_ID = /^[0-9TZ-]{20,30}-[a-f0-9]{4}$/;
const KINDS = ['plato', 'tarjeta'];
const LIMITS = {
  recipes: 2000, title: 100, from: 150, members: 20, story: 4000, servings: 200, time: 40,
  ingredients: 8000, ingredientLines: 200, steps: 12000, stepLines: 120, tags: 10, tag: 30, photos: 12, text: 4000,
  pending: 24
};
const MAX_PHOTO = 8 * 1024 * 1024;
const MAX_TOTAL = 4 * 1024 * 1024 * 1024;
const PENDING_MS = 24 * 3600 * 1000;   // a photo no recipe named is removed after this
const SWEEP_MS = 3600 * 1000;          // at most this often
const HISTORY_KEEP = 30;
const TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const EXT_TYPE = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
// what a browser may say it is sending; what it is comes from the bytes
const UPLOAD_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/octet-stream'];
const READ = ['GET', 'HEAD'];

function cleanText(v, max) {
  return String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}
// Several lines: line breaks kept (at most two blank lines in a row), other control characters out.
function cleanBlock(v, max) {
  return String(v == null ? '' : v).replace(/\r\n?/g, '\n').replace(/\t/g, ' ')
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u2028\u2029]/g, ' ')
    .split('\n').map(l => l.replace(/\s+/g, ' ').trim()).join('\n')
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
function lines(t) { return t ? t.split('\n').length : 0; }

// ---------------------------------------------------------------
// Checks: each returns { value } or { error, code? }
// ---------------------------------------------------------------
/**
 * A recipe's own fields from a person (not its photos): every field optional on an edit (cur
 * given), the title needed on a new one. members: the roster's ids (one kept from before stays
 * even if they left the roster).
 */
function checkRecipe(body, cur, members) {
  if (!isPlainObject(body)) return { error: 'send the recipe as an object' };
  const r = cur ? JSON.parse(JSON.stringify(cur)) : { title: '', from: '', members: [], story: '', servings: null, time: '', ingredients: '', steps: '', tags: [], photos: [] };
  if (body.title !== undefined || !cur) {
    if (!str(body.title) || body.title.length > LIMITS.title * 2) return { error: 'a title is needed (at most ' + LIMITS.title + ' characters)', code: 'title' };
    const t = cleanText(body.title, LIMITS.title + 1);
    if (!t) return { error: 'a title is needed', code: 'title' };
    if (t.length > LIMITS.title) return { error: 'the title is at most ' + LIMITS.title + ' characters', code: 'title' };
    r.title = t;
  }
  for (const [k, max] of [['from', LIMITS.from], ['time', LIMITS.time]]) {
    if (body[k] === undefined) continue;
    if (body[k] !== null && !str(body[k])) return { error: k + ' is text' };
    const t = cleanText(body[k], max + 1);
    if (t.length > max) return { error: k + ' is at most ' + max + ' characters', code: k };
    r[k] = t;
  }
  for (const [k, max, maxLines] of [['story', LIMITS.story, 0], ['ingredients', LIMITS.ingredients, LIMITS.ingredientLines], ['steps', LIMITS.steps, LIMITS.stepLines]]) {
    if (body[k] === undefined) continue;
    if (body[k] !== null && !str(body[k])) return { error: k + ' is text' };
    if (str(body[k]) && body[k].length > max * 2) return { error: k + ' is at most ' + max + ' characters', code: k };
    const t = cleanBlock(body[k], max + 1);
    if (t.length > max) return { error: k + ' is at most ' + max + ' characters', code: k };
    if (maxLines && lines(t) > maxLines) return { error: k + ' is at most ' + maxLines + ' lines', code: k };
    r[k] = t;
  }
  if (body.servings !== undefined) {
    if (body.servings === null || body.servings === '') r.servings = null;
    else if (!Number.isInteger(body.servings) || body.servings < 1 || body.servings > LIMITS.servings) return { error: 'the servings are a whole number from 1 to ' + LIMITS.servings, code: 'servings' };
    else r.servings = body.servings;
  }
  if (body.tags !== undefined) {
    if (!Array.isArray(body.tags) || body.tags.length > LIMITS.tags) return { error: 'at most ' + LIMITS.tags + ' tags', code: 'tags' };
    const out = [], seen = new Set();
    for (const t of body.tags) {
      const c = str(t) ? cleanTag(t) : null;
      if (!c) return { error: 'a tag is a word or two (at most ' + LIMITS.tag + ' letters, digits, spaces or -)', code: 'tags' };
      if (seen.has(E.fold(c))) continue;
      seen.add(E.fold(c));
      out.push(c);
    }
    r.tags = out;
  }
  if (body.members !== undefined) {
    if (!Array.isArray(body.members) || body.members.length > LIMITS.members) return { error: 'at most ' + LIMITS.members + ' people', code: 'members' };
    const had = new Set(cur ? cur.members : []), out = [];
    for (const id of body.members) {
      if (!str(id) || !MEMBER_ID.test(id) || (!members.has(id) && !had.has(id))) return { error: 'that person is not on the roster', code: 'members' };
      if (!out.includes(id)) out.push(id);
    }
    r.members = out;
  }
  return { value: r };
}

/**
 * The photos a person sends with a recipe: [{ id, kind }], the whole list in its order.
 * ctx: { cur (the photos there now, or []), me, isAdmin, pendingOf(id) -> { by } of a photo sent
 * but in no recipe yet, or null }. A photo already there is kept (its kind may change); a new one
 * must be one this person sent and no recipe has; one taken out must be theirs, or the asker an
 * admin. Gives { value: [photos], removed: [ids] } or { error, code, status? }.
 */
function checkPhotos(list, ctx, now) {
  if (!Array.isArray(list) || list.length > LIMITS.photos) return { error: 'at most ' + LIMITS.photos + ' photos a recipe', code: 'photos' };
  const had = new Map(ctx.cur.map(p => [p.id, p]));
  const out = [], seen = new Set();
  for (const x of list) {
    if (!isPlainObject(x) || !str(x.id) || !PHOTO_ID.test(x.id) || !KINDS.includes(x.kind)) return { error: 'a photo is { id, kind: plato | tarjeta }', code: 'photos' };
    if (seen.has(x.id)) continue;
    seen.add(x.id);
    const old = had.get(x.id);
    if (old) { out.push(Object.assign({}, old, { kind: x.kind })); continue; }
    const p = ctx.pendingOf(x.id);
    if (!p || p.by !== ctx.me) return { error: 'that photo is not one you sent (send it again)', code: 'photo-gone' };
    out.push({ id: x.id, kind: x.kind, by: ctx.me, at: now });
  }
  const removed = ctx.cur.filter(p => !seen.has(p.id));
  for (const p of removed) if (!ctx.isAdmin && p.by !== ctx.me) return { error: 'only an admin or who added a photo can take it out', code: 'photo-remove', status: 403 };
  return { value: out, removed: removed.map(p => p.id) };
}

/** Title plus something typed in, or one photo. */
function complete(r) { return !!r.title && (!E.needsTyping(r) || r.photos.length > 0); }

// What is on disk was written here or by hand: read it defensively.
function normalize(d, id) {
  if (!isPlainObject(d) || (d.v !== undefined && d.v !== 1)) return null;   // v may be left out by hand; a later format is not read
  const txt = (v) => str(v) ? v : '';   // a field that is not text reads as empty
  const title = cleanText(txt(d.title), LIMITS.title);
  if (!title) return null;
  const tags = [], seen = new Set();
  for (const t of Array.isArray(d.tags) ? d.tags : []) {
    const c = str(t) ? cleanTag(t) : null;
    if (c && !seen.has(E.fold(c)) && tags.length < LIMITS.tags) { seen.add(E.fold(c)); tags.push(c); }
  }
  const photos = [], pids = new Set();
  for (const p of Array.isArray(d.photos) ? d.photos : []) {
    if (photos.length >= LIMITS.photos) break;
    if (!isPlainObject(p) || !str(p.id) || !PHOTO_ID.test(p.id) || pids.has(p.id)) continue;
    pids.add(p.id);
    photos.push({ id: p.id, kind: KINDS.includes(p.kind) ? p.kind : 'plato', by: str(p.by) && MEMBER_ID.test(p.by) ? p.by : null, at: str(p.at) ? p.at : '' });
  }
  return {
    v: 1, id, title,
    from: cleanText(txt(d.from), LIMITS.from),
    members: Array.isArray(d.members) ? [...new Set(d.members.filter(m => str(m) && MEMBER_ID.test(m)))].slice(0, LIMITS.members) : [],
    story: cleanBlock(txt(d.story), LIMITS.story),
    servings: Number.isInteger(d.servings) && d.servings >= 1 && d.servings <= LIMITS.servings ? d.servings : null,
    time: cleanText(txt(d.time), LIMITS.time),
    ingredients: cleanBlock(txt(d.ingredients), LIMITS.ingredients),
    steps: cleanBlock(txt(d.steps), LIMITS.steps),
    tags, photos,
    addedBy: str(d.addedBy) && MEMBER_ID.test(d.addedBy) ? d.addedBy : null, addedAt: str(d.addedAt) ? d.addedAt : '',
    updatedBy: str(d.updatedBy) && MEMBER_ID.test(d.updatedBy) ? d.updatedBy : null, updatedAt: str(d.updatedAt) ? d.updatedAt : '',
    rev: Number.isInteger(d.rev) && d.rev > 0 ? d.rev : 1
  };
}

// ---------------------------------------------------------------
// The store
// ---------------------------------------------------------------
function store(dataDir) {
  const dir = path.join(dataDir, '_recetas', 'recipes');
  const photosDir = path.join(dataDir, '_recetas', 'photos');
  const histRoot = path.join(dataDir, '.history', '_recetas');
  const file = (id) => path.join(dir, id + '.json');

  function ids() {
    try { return fs.readdirSync(dir).map(f => /^(.+)\.json$/.exec(f)).filter(m => m && RECIPE_ID.test(m[1])).map(m => m[1]); }
    catch { return []; }
  }
  function read(id) { return RECIPE_ID.test(id || '') ? normalize(readJson(file(id)), id) : null; }
  // what the recipe files are now (names, sizes, times): changes with any write, by hand too
  function signature() {
    return ids().map(id => { try { const st = fs.statSync(file(id)); return id + ':' + st.size + ':' + st.mtimeMs; } catch { return id; } }).join('|');
  }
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
    } catch (e) { console.warn('[family] recetas: could not keep a history copy: ' + e.message); }
  }
  function write(r) {
    fs.mkdirSync(dir, { recursive: true });
    keepCopy(r.id);
    const f = file(r.id), tmp = f + '.' + process.pid + '.part';
    fs.writeFileSync(tmp, JSON.stringify(r, null, 1));
    fs.renameSync(tmp, f);
  }
  function remove(id) { keepCopy(id); try { fs.unlinkSync(file(id)); } catch {} }
  // a recipe's earlier versions, newest first: [{ ver, recipe }]
  function history(id) {
    if (!RECIPE_ID.test(id || '')) return [];
    const h = path.join(histRoot, id);
    let list = [];
    try { list = fs.readdirSync(h).filter(x => x.endsWith('.json')).sort().reverse(); } catch { return []; }
    return list.map(x => ({ ver: x.slice(0, -5), recipe: normalize(readJson(path.join(h, x)), id) })).filter(x => x.recipe && VER_ID.test(x.ver));
  }
  function histIds() { try { return fs.readdirSync(histRoot).filter(x => RECIPE_ID.test(x)); } catch { return []; } }
  function deleted() {
    const live = new Set(ids());
    return histIds().filter(id => !live.has(id)).map(id => { const h = history(id); return h.length ? { id, ver: h[0].ver, recipe: h[0].recipe } : null; }).filter(Boolean);
  }

  // ---- photos ----
  function findPhoto(id) {
    if (!PHOTO_ID.test(id || '')) return null;
    for (const ext of Object.keys(EXT_TYPE)) {
      const p = path.join(photosDir, id + '.' + ext);
      try { const st = fs.statSync(p); if (st.isFile()) return { path: p, type: EXT_TYPE[ext], size: st.size }; } catch {}
    }
    return null;
  }
  // who sent a photo, and when: { by, at } (its .json beside it), or null
  function sender(id) {
    if (!PHOTO_ID.test(id || '')) return null;
    const d = readJson(path.join(photosDir, id + '.json'));
    return isPlainObject(d) && str(d.by) && MEMBER_ID.test(d.by) ? { by: d.by, at: str(d.at) ? d.at : '' } : null;
  }
  function photoIds() {
    try { return fs.readdirSync(photosDir).map(f => /^([a-f0-9]{32})\.(jpg|png|webp)$/.exec(f)).filter(Boolean).map(m => m[1]); }
    catch { return []; }
  }
  function photosTotal() {
    try { return fs.readdirSync(photosDir).reduce((n, f) => { try { return n + fs.statSync(path.join(photosDir, f)).size; } catch { return n; } }, 0); }
    catch { return 0; }
  }
  function savePhoto(id, ext, buf, meta) {
    fs.mkdirSync(photosDir, { recursive: true, mode: 0o700 });
    const dest = path.join(photosDir, id + '.' + ext), tmp = dest + '.' + process.pid + '.part';
    fs.writeFileSync(tmp, buf, { mode: 0o600 });
    fs.renameSync(tmp, dest);
    const mf = path.join(photosDir, id + '.json'), mt = mf + '.' + process.pid + '.part';
    fs.writeFileSync(mt, JSON.stringify(meta));
    fs.renameSync(mt, mf);
  }
  function dropPhoto(id) {
    if (!PHOTO_ID.test(id || '')) return;
    for (const ext of Object.keys(EXT_TYPE).concat(['json'])) try { fs.unlinkSync(path.join(photosDir, id + '.' + ext)); } catch {}
  }
  return { ids, read, signature, all, write, remove, history, histIds, deleted, findPhoto, sender, photoIds, photosTotal, savePhoto, dropPhoto };
}

// The upload: read whole (MAX_PHOTO at most), its type from its first bytes.
function readPhoto(req, max) {
  return new Promise((resolve) => {
    const type = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
    if (!UPLOAD_TYPES.includes(type)) { req.resume(); return resolve({ error: 415 }); }
    if (Number(req.headers['content-length'] || 0) > max) { req.resume(); return resolve({ error: 413 }); }
    const chunks = []; let n = 0, over = false;
    req.on('data', (c) => { if (over) return; n += c.length; if (n > max) { over = true; chunks.length = 0; return; } chunks.push(c); });
    req.on('end', () => {
      if (over) return resolve({ error: 413 });
      const buf = Buffer.concat(chunks);
      const sniffed = buf.length ? sniffImage(buf) : null;
      if (!sniffed || !TYPES[sniffed]) return resolve({ error: 415 });
      resolve({ buf, type: sniffed, ext: TYPES[sniffed] });
    });
    req.on('aborted', () => resolve({ error: 400 }));
    req.on('error', () => resolve({ error: 400 }));
  });
}

// ---------------------------------------------------------------
// The handler
// ---------------------------------------------------------------
/**
 * deps: { dataDir, roster: () => [{ id, name, nick?, guest? }], send, readJsonBody, log, now?, maxPhoto? }
 */
function create(deps) {
  const db = store(deps.dataDir);
  const send = deps.send, readJsonBody = deps.readJsonBody, log = deps.log || (() => {});
  const now = deps.now || (() => new Date());
  const maxPhoto = deps.maxPhoto || MAX_PHOTO;   // a smaller cap only in tests
  let lastSweep = 0;

  function names() {
    const m = new Map();
    for (const p of deps.roster()) m.set(p.id, p);
    return m;
  }
  function who(ps, id) {
    const p = id ? ps.get(id) : null;
    return p ? Object.assign({ id, name: p.name }, p.nick ? { nick: p.nick } : {}, p.guest ? { guest: true } : {}) : null;
  }
  const photoUrl = (id) => '/api/family/recetas/photos/' + id;
  // the photo the list shows: the dish, else the card
  function cover(r) { const p = r.photos.find(x => x.kind === 'plato') || r.photos[0]; return p ? photoUrl(p.id) : null; }
  function summary(r, ps, me) {
    return {
      id: r.id, title: r.title, from: r.from, servings: r.servings, time: r.time, tags: r.tags,
      members: r.members.map(id => who(ps, id)).filter(Boolean),
      cover: cover(r), coverKind: (r.photos.find(x => x.kind === 'plato') || r.photos[0] || {}).kind || null,
      photos: { plato: r.photos.filter(x => x.kind === 'plato').length, tarjeta: r.photos.filter(x => x.kind === 'tarjeta').length },
      missing: E.needsTyping(r),
      // what the list's search looks in (accents and case are ignored on the page)
      ingredients: r.ingredients.slice(0, LIMITS.text), steps: r.steps.slice(0, LIMITS.text), story: r.story.slice(0, 600),
      addedAt: r.addedAt, updatedAt: r.updatedAt, mine: r.addedBy === me.id
    };
  }
  function view(r, me) {
    const ps = names();
    const out = Object.assign({}, r, {
      members: r.members.map(id => who(ps, id) || { id, name: '?', gone: true }),
      addedBy: who(ps, r.addedBy), updatedBy: who(ps, r.updatedBy),
      photos: r.photos.map(p => ({ id: p.id, kind: p.kind, url: photoUrl(p.id), by: who(ps, p.by), at: p.at, mine: p.by === me.id, canRemove: !!me.isAdmin || p.by === me.id })),
      missing: E.needsTyping(r),
      canDelete: !!me.isAdmin || r.addedBy === me.id
    });
    return { recipe: out, admin: !!me.isAdmin, me: me.id };
  }

  // ---- photos: who may see one, what is waiting, the sweep ----
  // the photos the live recipes name; worked out again whenever a recipe file changes (each
  // photo of the list asks, so the files are only stat'ed when nothing changed)
  let usedCache = { sig: null, ids: new Set() };
  function usedIds() {
    const sig = db.signature();
    if (sig !== usedCache.sig) {
      const s = new Set();
      for (const r of db.all()) for (const p of r.photos) s.add(p.id);
      usedCache = { sig, ids: s };
    }
    return usedCache.ids;
  }
  function pendingOf(id, used) {
    if (used.has(id) || !db.findPhoto(id)) return null;
    return db.sender(id);
  }
  function canSee(id, me) {
    if (me.isAdmin) return true;
    if (usedIds().has(id)) return true;
    const s = db.sender(id);
    return !!s && s.by === me.id;
  }
  // Photos sent a day ago or more that no recipe names (nor any version an admin may bring back): removed.
  function sweep(force) {
    const t = now().getTime();
    if (!force && t - lastSweep < SWEEP_MS) return;
    lastSweep = t;
    const keep = new Set(usedIds());   // a copy: canSee() reads the cached one
    for (const id of db.histIds()) for (const h of db.history(id)) for (const p of h.recipe.photos) keep.add(p.id);
    let n = 0;
    for (const id of db.photoIds()) {
      if (keep.has(id)) continue;
      const s = db.sender(id), at = s ? Date.parse(s.at) : NaN;
      if (s && isFinite(at) && t - at < PENDING_MS) continue;
      db.dropPhoto(id); n++;
    }
    if (n) log('[family] recetas: ' + n + ' photo(s) no recipe named removed');
  }

  function serve(req, res, id) {
    const f = db.findPhoto(id);
    if (!f) return send(res, 404, { error: 'not found' });
    if (!READ.includes(req.method)) return send(res, 405, { error: 'method not allowed' });
    res.statusCode = 200;
    res.setHeader('Content-Type', f.type);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "sandbox; default-src 'none'");
    res.setHeader('Content-Disposition', 'inline');
    // signed-in people only, never a shared cache; ids are never reused, so a file never changes
    res.setHeader('Cache-Control', 'private, max-age=31536000, immutable');
    res.setHeader('Content-Length', f.size);
    if (req.method === 'HEAD') return res.end();
    const s = fs.createReadStream(f.path);
    s.on('error', () => { try { res.destroy(); } catch {} });
    s.pipe(res);
  }

  async function upload(req, res, me) {
    sweep(false);
    const used = usedIds();
    const waiting = db.photoIds().filter(id => !used.has(id) && (db.sender(id) || {}).by === me.id);
    if (waiting.length >= LIMITS.pending) { req.resume(); return send(res, 429, { error: 'too many photos waiting for a recipe: save the recipe first', code: 'pending' }); }
    const declared = Number(req.headers['content-length'] || 0);
    if (db.photosTotal() + declared > MAX_TOTAL) { req.resume(); return send(res, 507, { error: 'no space left for photos' }); }
    const r = await readPhoto(req, maxPhoto);
    if (r.error) return send(res, r.error, { error: r.error === 413 ? 'a photo is at most ' + Math.round(maxPhoto / 1048576) + ' MB' : r.error === 415 ? 'a photo is a JPEG, PNG or WebP picture' : 'the upload did not finish' });
    if (db.photosTotal() + r.buf.length > MAX_TOTAL) return send(res, 507, { error: 'no space left for photos' });
    let id;
    do { id = crypto.randomBytes(16).toString('hex'); } while (db.findPhoto(id));
    db.savePhoto(id, r.ext, r.buf, { by: me.id, at: now().toISOString(), size: r.buf.length, type: r.type });
    log('[family] recetas: a photo sent by ' + me.id);
    return send(res, 200, { photo: { id, url: photoUrl(id), size: r.buf.length, type: r.type } });
  }

  // Apply a person's photo list to a recipe (r.photos changed in place); { removed } or { error }.
  function applyPhotos(r, list, cur, me) {
    if (list === undefined) return { removed: [] };
    const used = usedIds();
    const chk = checkPhotos(list, { cur: cur ? cur.photos : [], me: me.id, isAdmin: !!me.isAdmin, pendingOf: (id) => pendingOf(id, used) }, now().toISOString());
    if (chk.error) return chk;
    r.photos = chk.value;
    return { removed: chk.removed };
  }

  // ---- routes: segs after /api/family/recetas ----
  async function handle(req, res, segs, me) {
    const method = req.method;
    const n = segs.length;
    const [a, id, what] = segs;
    // a limited person and an admin's preview never write (the site refused them already)
    if (!READ.includes(method) && (me.limited || me.readOnly)) { req.resume(); return send(res, 403, { error: 'not available', code: 'read-only' }); }

    if (n === 0) {
      if (method !== 'GET') return send(res, 405, { error: 'method not allowed' });
      const ps = names();
      const recipes = db.all().map(r => summary(r, ps, me));
      recipes.sort((x, y) => x.title.localeCompare(y.title, 'es', { sensitivity: 'base' }));
      return send(res, 200, { recipes, admin: !!me.isAdmin, me: me.id, people: [...ps.values()].map(p => Object.assign({ id: p.id, name: p.name }, p.nick ? { nick: p.nick } : {}, p.guest ? { guest: true } : {})) });
    }
    if (n === 1 && a === 'deleted') {
      if (method !== 'GET') return send(res, 405, { error: 'method not allowed' });
      if (!me.isAdmin) return send(res, 403, { error: 'only an admin can see deleted recipes' });
      const ps = names();
      return send(res, 200, { deleted: db.deleted().map(x => ({ id: x.id, ver: x.ver, title: x.recipe.title, from: x.recipe.from, addedBy: who(ps, x.recipe.addedBy) })) });
    }
    if (a === 'photos') {
      if (n === 1) {
        if (method !== 'POST') { if (!READ.includes(method)) req.resume(); return send(res, 405, { error: 'method not allowed' }); }
        return upload(req, res, me);
      }
      if (n === 2 && PHOTO_ID.test(id || '')) {
        if (!READ.includes(method)) { req.resume(); return send(res, 405, { error: 'method not allowed' }); }
        if (!canSee(id, me)) return send(res, 404, { error: 'not found' });
        return serve(req, res, id);
      }
      if (!READ.includes(method)) req.resume();
      return send(res, 404, { error: 'not found' });
    }
    if (a !== 'recipes' || n > 3) { if (!READ.includes(method)) req.resume(); return send(res, 404, { error: 'not found' }); }

    if (n === 1) {
      if (method !== 'POST') { if (!READ.includes(method)) req.resume(); return send(res, 405, { error: 'method not allowed' }); }
      const r = await readJsonBody(req);
      if (r.error) return send(res, r.error, { error: 'bad request' });
      if (db.ids().length >= LIMITS.recipes) return send(res, 400, { error: 'at most ' + LIMITS.recipes + ' recipes' });
      const chk = checkRecipe(r.body, null, new Set(names().keys()));
      if (chk.error) return send(res, 400, { error: chk.error, code: chk.code });
      const rec = chk.value;
      const ph = applyPhotos(rec, isPlainObject(r.body) ? r.body.photos : undefined, null, me);
      if (ph.error) return send(res, ph.status || 400, { error: ph.error, code: ph.code });
      if (!complete(rec)) return send(res, 400, { error: 'a recipe needs its ingredients or steps, or a photo of the card', code: 'empty' });
      const taken = new Set(db.ids().concat(db.histIds()));
      let rid;
      do { rid = 'r' + crypto.randomBytes(5).toString('hex'); } while (taken.has(rid));
      const at = now().toISOString();
      const out = Object.assign({ v: 1, id: rid }, rec, { addedBy: me.id, addedAt: at, updatedBy: me.id, updatedAt: at, rev: 1 });
      db.write(out);
      log('[family] recetas: a recipe added by ' + me.id);
      return send(res, 200, view(out, me));
    }

    if (!RECIPE_ID.test(id || '')) { if (!READ.includes(method)) req.resume(); return send(res, 404, { error: 'no such recipe' }); }

    // admins: a recipe's history, and putting a version back (a deleted recipe too)
    if (n === 3 && what === 'history') {
      if (method !== 'GET') return send(res, 405, { error: 'method not allowed' });
      if (!me.isAdmin) return send(res, 403, { error: 'only an admin can see the history' });
      const ps = names();
      return send(res, 200, { history: db.history(id).map(h => ({ ver: h.ver, title: h.recipe.title, rev: h.recipe.rev, at: h.recipe.updatedAt, by: who(ps, h.recipe.updatedBy), missing: E.needsTyping(h.recipe), photos: h.recipe.photos.length })) });
    }
    if (n === 3 && what === 'restore') {
      if (method !== 'POST') { if (!READ.includes(method)) req.resume(); return send(res, 405, { error: 'method not allowed' }); }
      if (!me.isAdmin) { req.resume(); return send(res, 403, { error: 'only an admin can put back an earlier version' }); }
      const r = await readJsonBody(req);
      if (r.error) return send(res, r.error, { error: 'bad request' });
      const ver = isPlainObject(r.body) && str(r.body.ver) ? r.body.ver : '';
      const h = db.history(id).find(x => x.ver === ver);
      if (!h) return send(res, 404, { error: 'no such version' });
      const cur = db.read(id);
      const out = Object.assign({}, h.recipe, {
        id,
        // photos live on: the ones there now stay, and an old one comes back only if its file is still here
        photos: (cur ? cur.photos : []).concat(h.recipe.photos.filter(x => db.findPhoto(x.id) && !(cur && cur.photos.some(y => y.id === x.id)))).slice(0, LIMITS.photos),
        updatedBy: me.id, updatedAt: now().toISOString(), rev: (cur ? cur.rev : h.recipe.rev) + 1
      });
      db.write(out);
      log('[family] recetas: a recipe restored by ' + me.id);
      return send(res, 200, view(out, me));
    }
    if (n === 3) { if (!READ.includes(method)) req.resume(); return send(res, 404, { error: 'not found' }); }

    const rec = db.read(id);
    if (!rec) { if (!READ.includes(method)) req.resume(); return send(res, 404, { error: 'no such recipe' }); }
    if (method === 'GET') return send(res, 200, view(rec, me));
    if (method === 'DELETE') {
      if (!me.isAdmin && rec.addedBy !== me.id) return send(res, 403, { error: 'only an admin or who added it can delete it' });
      db.remove(id);   // its photos stay, so bringing it back brings them too
      log('[family] recetas: a recipe deleted by ' + me.id);
      return send(res, 200, { deleted: id });
    }
    if (method !== 'PUT') { req.resume(); return send(res, 405, { error: 'method not allowed' }); }
    const r = await readJsonBody(req);
    if (r.error) return send(res, r.error, { error: 'bad request' });
    if (!isPlainObject(r.body)) return send(res, 400, { error: 'send an object' });
    const cur = db.read(id);   // again: the body took a while
    if (!cur) return send(res, 404, { error: 'no such recipe' });
    if (r.body.rev !== undefined && r.body.rev !== cur.rev) return send(res, 409, { error: 'someone else changed this recipe meanwhile', recipe: view(cur, me).recipe });
    const chk = checkRecipe(r.body, cur, new Set(names().keys()));
    if (chk.error) return send(res, 400, { error: chk.error, code: chk.code });
    const out = chk.value;
    const ph = applyPhotos(out, r.body.photos, cur, me);
    if (ph.error) return send(res, ph.status || 400, { error: ph.error, code: ph.code });
    if (!complete(out)) return send(res, 400, { error: 'a recipe needs its ingredients or steps, or a photo of the card', code: 'empty' });
    Object.assign(out, { v: 1, id, addedBy: cur.addedBy, addedAt: cur.addedAt, updatedBy: me.id, updatedAt: now().toISOString(), rev: cur.rev + 1 });
    db.write(out);
    // a photo taken out: its file goes (an earlier version brought back no longer has it)
    for (const pid of ph.removed) db.dropPhoto(pid);
    log('[family] recetas: a recipe changed by ' + me.id);
    return send(res, 200, view(out, me));
  }

  return { handle, sweep };
}

module.exports = { create, checkRecipe, checkPhotos, normalize, complete, LIMITS, MAX_PHOTO, MAX_TOTAL, KINDS };
