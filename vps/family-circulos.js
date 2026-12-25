/* ================================================================
   CÍRCULOS — limited access by circle (vps/family-circulos.js; the
   family site only, see vps/FAMILY_SITE.md "Círculos")

   Everyone who passes Cloudflare Access used to read everything. A
   circle lets an admin invite aunts, uncles and cousins who see only
   what concerns their side of the family:

     DATA_DIR/_circulos.json
       { "v": 1, "circles": { "<id>": { "name": "Rama del sur",
           "people":  ["I12", "I13"],          tree ids: a moment they are tagged in
           "include": ["v-cinta-04-01"],        memories put in by hand
           "exclude": ["v-cinta-04-02"],        memories taken out (wins over the rest)
           "albums":  ["a1b2c3d4e5"] } } }      albums put in by hand (never automatic)

   `people` is a stored list, never worked out from the tree: anyone with
   full access can edit the tree, and deriving the list would let an edit
   widen a circle.

   A member of the roster (_members.json) may carry `circles: [ids]`; they
   see the union of their circles. No `circles`: everything, as before.
   Admins always see everything (except while they preview a circle).

   Fails closed: a circles file that cannot be read or does not check
   gives every limited person nothing (never everything); so does an
   unknown circle id on a member, and so does a malformed `circles` (the
   members' store reads it as []).

   This file: the file's check and store (read again when it changes,
   a copy kept in DATA_DIR/.history/_circulos/ before each write), and
   the scope a limited person gets (which memories they see).
   ================================================================ */
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const CIRCLE_ID = /^[a-z0-9][a-z0-9-]{0,39}$/;
const TREE_ID = /^[A-Za-z0-9_-]{1,40}$/;
const MEMORY_ID = require('../js/recuerdos-engine.js').MEMORY_ID;   // v-<segment>, a-<album>, r-<recording>
const ALBUM_ID = /^[a-z0-9][a-z0-9_-]{0,39}$/;
const LIMITS = { circles: 200, name: 40, people: 2000, memories: 5000, albums: 1000, history: 30, perMember: 20 };

function isPlainObject(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }
function cleanText(v, max) {
  return String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

/** A list of ids, each matching re, at most max: the ids once each, in order; or null when anything is off. */
function idList(v, re, max) {
  if (v === undefined) return [];
  if (!Array.isArray(v) || v.length > max) return null;
  const out = [], seen = new Set();
  for (const x of v) {
    if (typeof x !== 'string' || !re.test(x)) return null;
    if (!seen.has(x)) { seen.add(x); out.push(x); }
  }
  return out;
}

/** One circle, checked: { name, people, include, exclude, albums } or null. */
function checkCircle(c) {
  if (!isPlainObject(c) || typeof c.name !== 'string') return null;
  const name = cleanText(c.name, 1000);
  if (!name || name.length > LIMITS.name) return null;
  const people = idList(c.people, TREE_ID, LIMITS.people);
  const include = idList(c.include, MEMORY_ID, LIMITS.memories);
  const exclude = idList(c.exclude, MEMORY_ID, LIMITS.memories);
  const albums = idList(c.albums, ALBUM_ID, LIMITS.albums);
  if (!people || !include || !exclude || !albums) return null;
  return { name, people, include, exclude, albums };
}

/**
 * _circulos.json, checked as a whole (exported): { ok: true, circles: { <id>: circle } } or
 * { ok: false, problem }. Anything off anywhere makes the whole file unusable: a limited person
 * then sees nothing, never more than an admin gave them. No file at all: ok, no circles.
 */
function normalize(d) {
  if (!isPlainObject(d)) return { ok: false, problem: 'not a JSON object' };
  if (d.v !== 1) return { ok: false, problem: 'format v' + cleanText(d.v, 10) + ' is not read (v 1 is)' };
  if (!isPlainObject(d.circles)) return { ok: false, problem: 'no circles object' };
  const ids = Object.keys(d.circles);
  if (ids.length > LIMITS.circles) return { ok: false, problem: 'more than ' + LIMITS.circles + ' circles' };
  const circles = Object.create(null);
  for (const id of ids) {
    if (!CIRCLE_ID.test(id)) return { ok: false, problem: 'a circle id that is not 1-40 of a-z, 0-9, -' };
    const c = checkCircle(d.circles[id]);
    if (!c) return { ok: false, problem: 'circle ' + id + ' does not check (a name of 1-' + LIMITS.name + ' characters; lists of tree ids, memory ids and album ids)' };
    circles[id] = c;
  }
  return { ok: true, circles };
}

function stamp() { return new Date().toISOString().replace(/[:.]/g, '-') + '-' + crypto.randomBytes(2).toString('hex'); }

/**
 * The circles file: get() -> { ok, circles } (read again when the file changes, never per
 * request otherwise); write(circles) keeps the file it replaces in .history/_circulos/ first,
 * then writes the new one beside it and renames it over (never half written). Throws on failure.
 */
function store(dataDir, log) {
  const file = path.join(dataDir, '_circulos.json');
  const histDir = path.join(dataDir, '.history', '_circulos');
  let cache = null;   // { key, result }
  let said = '';
  function get() {
    let st;
    try { st = fs.statSync(file); }
    catch (e) {
      cache = null;
      if (e.code === 'ENOENT') return { ok: true, circles: Object.create(null) };
      return { ok: false, problem: 'not readable' };
    }
    const key = st.mtimeMs + ':' + st.size + ':' + st.ino;
    if (cache && cache.key === key) return cache.result;
    let result;
    try { result = normalize(JSON.parse(fs.readFileSync(file, 'utf8'))); }
    catch { result = { ok: false, problem: 'not readable JSON' }; }
    if (!result.ok && said !== key) { said = key; log('[family] circulos: _circulos.json ' + result.problem + ': limited people see nothing until it is fixed'); }
    cache = { key, result };
    return result;
  }
  function write(circles) {
    const data = { v: 1, circles: {} };
    for (const id of Object.keys(circles).sort()) {
      const c = circles[id];
      data.circles[id] = { name: c.name, people: c.people.slice(), include: c.include.slice(), exclude: c.exclude.slice(), albums: c.albums.slice() };
    }
    let st = null;
    try { st = fs.statSync(file); } catch (e) { if (e.code !== 'ENOENT') throw e; }
    if (st) {
      fs.mkdirSync(histDir, { recursive: true, mode: 0o700 });
      fs.copyFileSync(file, path.join(histDir, stamp() + '.json'));
      const old = fs.readdirSync(histDir).filter(x => x.endsWith('.json')).sort();
      for (const x of old.slice(0, Math.max(0, old.length - LIMITS.history))) { try { fs.unlinkSync(path.join(histDir, x)); } catch {} }
    }
    const tmp = file + '.' + process.pid + '.' + crypto.randomBytes(3).toString('hex') + '.part';
    try {
      fs.writeFileSync(tmp, JSON.stringify(data, null, 2) + '\n', { mode: st ? st.mode & 0o777 : 0o600 });
      fs.renameSync(tmp, file);
    } catch (e) { try { fs.unlinkSync(tmp); } catch {} throw e; }
    cache = null;
  }
  /** No circles at all (a file that does not read is a doubt, not "none"). */
  function none() { const r = get(); return r.ok && Object.keys(r.circles).length === 0; }
  return { get, write, none, file, histDir };
}

/** A new circle's id: 'c' + 8 hex digits, not one of `taken`. */
function newId(taken) {
  let id;
  do { id = 'c' + crypto.randomBytes(4).toString('hex'); } while (taken.has(id));
  return id;
}

/**
 * What a limited person sees, from their circle ids and the store's answer. Returns
 * { ids, circles: [checked circles], sees(memoryId, treeIds) }. Nothing at all (sees() always
 * false) when the file is not ok, the list is empty, or any id is not a circle there.
 */
function scope(ids, file) {
  const list = [];
  const ok = !!(file && file.ok) && Array.isArray(ids) && ids.length > 0 && ids.every(id => typeof id === 'string' && Object.prototype.hasOwnProperty.call(file.circles, id));
  if (ok) for (const id of ids) {
    const c = file.circles[id];
    list.push({ id, name: c.name, people: new Set(c.people), include: new Set(c.include), exclude: new Set(c.exclude), albums: new Set(c.albums) });
  }
  return {
    ids: ok ? ids.slice() : [],
    circles: list,
    /**
     * A memory is seen when one of the person's circles has it by hand (include; an album in
     * albums), or has a tree person tagged in it (a video's sure links: treeIds), and that same
     * circle does not exclude it. Albums and recordings come in by hand only.
     */
    sees(memoryId, treeIds) { return list.some(c => why(c, memoryId, treeIds).in); }
  };
}

/** Why a circle has a memory: { in, hand, album, people: [tree ids], excluded }. */
function why(c, memoryId, treeIds) {
  const id = String(memoryId || '');
  const out = { in: false, hand: c.include.has(id), album: false, people: [], excluded: c.exclude.has(id) };
  if (id.startsWith('a-')) out.album = c.albums.has(id.slice(2));
  if (id.startsWith('v-')) for (const t of treeIds || []) if (c.people.has(t) && out.people.indexOf(t) < 0) out.people.push(t);
  out.in = !out.excluded && (out.hand || out.album || out.people.length > 0);
  return out;
}

/** A circle's checked copy as a scope entry (for an admin's "Qué ve este círculo"). */
function entryOf(id, c) {
  return { id, name: c.name, people: new Set(c.people), include: new Set(c.include), exclude: new Set(c.exclude), albums: new Set(c.albums) };
}

module.exports = { CIRCLE_ID, TREE_ID, MEMORY_ID, ALBUM_ID, LIMITS, normalize, checkCircle, store, scope, why, entryOf, newId, idList };
