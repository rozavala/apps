/* ================================================================
   THE SHARED FAMILY TREE, READ ON THE SERVER (vps/family-tree.js)

   The family site (vps/family-site.js) needs a few facts from the tree
   that Árbol keeps in the shared bucket: each person's name (to pick a
   member by searching the tree), birthday (the hub's "Próximos
   cumpleaños") and parents (the "a parent may act for their own kids"
   hook, off by default). The tree is written by the browsers
   (js/arbol-db.js):

     _household/family_tree.json     the manifest { v:2, ts, parts, enc, len, people }
                                     (or { v:2, ts, empty:1 }; or a whole v1 tree with P)
     _household/family_tree_N.json   the pieces { i, ts, d }: join the d strings, then
                                     enc 'gzip64' is base64 of gzip, 'json' is the JSON itself

   Only a small index is kept in memory, worked out again when the
   manifest's ts changes. While an upload is under way (the pieces do not
   match the manifest yet) the last good index is used.

   Birthdays come from the BIRT event, whatever form the date was typed
   in: 1986-06-03, 12 June 2000, 12 JUN 2000, 05 Oct 1990, 10 de enero de
   1928, June 12, 2000, and a day and month alone (21 April, 21 de abril,
   21 APR). A month and a day are needed;
   the year is optional. ABT/EST/CAL keep the day and month and drop the
   year; BEF, AFT, BET, FROM/TO, a year alone or anything unclear give no
   birthday at all (better none than a wrong one).
   ================================================================ */
'use strict';

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const MAX_PARTS = 500;
const MAX_TEXT = 128 * 1024 * 1024;   // a 20,000-person tree is about 9 MB

// ---------------------------------------------------------------
// Dates
// ---------------------------------------------------------------
const MONTHS = {
  jan: 1, january: 1, ene: 1, enero: 1,
  feb: 2, february: 2, febrero: 2,
  mar: 3, march: 3, marzo: 3,
  apr: 4, april: 4, abr: 4, abril: 4,
  may: 5, mayo: 5,
  jun: 6, june: 6, junio: 6,
  jul: 7, july: 7, julio: 7,
  aug: 8, august: 8, ago: 8, agosto: 8,
  sep: 9, sept: 9, september: 9, septiembre: 9, set: 9, setiembre: 9,
  oct: 10, october: 10, octubre: 10,
  nov: 11, november: 11, noviembre: 11,
  dec: 12, december: 12, dic: 12, diciembre: 12
};
const DAYS_IN = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function plain(s) {
  s = String(s == null ? '' : s).toLowerCase();
  if (s.normalize) s = s.normalize('NFD').replace(/[̀-ͯ]/g, '');
  return s;
}

function leap(y) { return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0; }

function made(m, d, y) {
  if (!(m >= 1 && m <= 12) || !(d >= 1 && d <= DAYS_IN[m - 1])) return null;
  if (y != null) {
    if (!(y >= 1000 && y <= 2200)) y = null;
    else if (m === 2 && d === 29 && !leap(y)) return null;
  }
  return y != null ? { m, d, y } : { m, d };
}

/**
 * A birthday from a GEDCOM (or hand-typed) date: { m, d, y? } or null.
 * @param {any} raw
 */
function parseBirthday(raw) {
  let s = plain(raw).replace(/@#d[a-z ]+@/g, ' ').replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
  if (!s) return null;
  let keepYear = true;
  // a range or a bound is not a birthday; "about" keeps the day and month
  if (/^(bef|before|aft|after|bet|between|from|to|int|antes|despues|entre|desde|hasta)\b/.test(s)) return null;
  const about = /^(abt|about|est|estimated|cal|calc|calculated|circa|ca|c|aprox|aproximadamente|hacia|cerca de)\b\.?\s*/.exec(s);
  if (about) { s = s.slice(about[0].length); keepYear = false; }
  s = s.replace(/[,]/g, ' ').replace(/\s+/g, ' ').trim();
  let m, d, y = null, r;
  if ((r = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:t.*)?$/.exec(s))) {            // 1986-06-03
    y = +r[1]; m = +r[2]; d = +r[3];
  } else if ((r = /^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{4}))?$/.exec(s))) { // 03/06/1986: only when it cannot be read both ways
    const a = +r[1], b = +r[2];
    if (r[3]) y = +r[3];
    if (a > 12 && b <= 12) { d = a; m = b; }
    else if (b > 12 && a <= 12) { m = a; d = b; }
    else if (a === b) { m = a; d = b; }
    else return null;
  } else if ((r = /^(\d{1,2})(?:º|o)?\.? (?:de )?([a-z]+)\.?(?: (?:de |del )?(\d{4}))?$/.exec(s))) {  // 12 June 2000, 10 de enero de 1928, 12 JUN
    d = +r[1]; m = MONTHS[r[2]]; if (r[3]) y = +r[3];
  } else if ((r = /^([a-z]+)\.? (\d{1,2})(?:st|nd|rd|th)?(?: (\d{4}))?$/.exec(s))) {  // June 12 2000
    m = MONTHS[r[1]]; d = +r[2]; if (r[3]) y = +r[3];
  } else {
    return null;
  }
  if (!m) return null;
  return made(m, d, keepYear ? y : null);
}

// ---------------------------------------------------------------
// Reading the stored tree
// ---------------------------------------------------------------
function readJson(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; }
}

function treeText(dir, m) {
  const n = m.parts | 0;
  if (n < 1 || n > MAX_PARTS) throw new Error('bad manifest');
  let data = '';
  for (let i = 1; i <= n; i++) {
    const p = readJson(path.join(dir, 'family_tree_' + i + '.json'));
    if (!p || Number(p.ts) !== Number(m.ts) || (p.i | 0) !== i || typeof p.d !== 'string') throw new Error('the pieces do not match the manifest (an upload may be under way)');
    data += p.d;
    if (data.length > MAX_TEXT) throw new Error('the tree is too big');
  }
  if (m.len != null && data.length !== m.len) throw new Error('the tree is incomplete');
  if (m.enc === 'json') return data;
  if (m.enc !== 'gzip64') throw new Error('unknown encoding');
  return zlib.gunzipSync(Buffer.from(data, 'base64'), { maxOutputLength: MAX_TEXT }).toString('utf8');
}

function normName(s) {
  return plain(s).replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
}

// The short name Recuerdos shows for a tree person: all the given names and the first
// surname ("Ana María Prueba" for Ana María / Prueba Ejemplo). Whole names are long on
// a phone's chips; the given names together are what tells a grandfather, a father
// and a son called Fernando apart. A surname that starts with a particle keeps it
// ("de la Fuente"); no given names: the whole surname.
const PARTICLES = new Set(['de', 'del', 'la', 'las', 'los', 'y', 'da', 'das', 'do', 'dos', 'di', 'van', 'von', 'der', 'den', 'le', 'du', 'mac', 'san']);
function shortName(g, s) {
  const given = typeof g === 'string' ? g.replace(/\s+/g, ' ').trim() : '';
  const words = (typeof s === 'string' ? s : '').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  if (!given) return words.join(' ');
  const first = [];
  for (const w of words) { first.push(w); if (!PARTICLES.has(w.toLowerCase())) break; }
  return [given].concat(first).join(' ');
}

function yearOf(date) {
  const r = /(\d{4})(?!.*\d{4})/.exec(String(date || ''));
  return r ? +r[1] : null;
}

// The small index kept in memory: id -> { name, short, key, by, dy, dead, birthday, parents }
function indexTree(tree) {
  const people = new Map();
  const P = tree && typeof tree.P === 'object' && tree.P ? tree.P : {};
  const F = tree && typeof tree.F === 'object' && tree.F ? tree.F : {};
  for (const id of Object.keys(P)) {
    const p = P[id];
    if (!p || typeof p !== 'object' || p.gone) continue;
    const ev = Array.isArray(p.e) ? p.e : [];
    const birt = ev.find(e => Array.isArray(e) && e[0] === 'BIRT');
    const dead = ev.some(e => Array.isArray(e) && (e[0] === 'DEAT' || e[0] === 'BURI' || e[0] === 'CREM'));
    const death = ev.find(e => Array.isArray(e) && e[0] === 'DEAT');
    const parents = [];
    for (const fc of Array.isArray(p.fc) ? p.fc : []) {
      const f = F[String(fc).split('|')[0]];
      if (!f) continue;
      for (const par of [f.h, f.w]) if (typeof par === 'string' && par && !parents.includes(par)) parents.push(par);
    }
    const name = [p.g, p.s].filter(x => typeof x === 'string' && x).join(' ').replace(/\s+/g, ' ').trim() || '?';
    people.set(id, {
      name,
      short: shortName(p.g, p.s) || name,
      key: normName(name + ' ' + (typeof p.k === 'string' ? p.k : '')),
      by: birt ? yearOf(birt[1]) : null,
      dy: death ? yearOf(death[1]) : null,
      dead,
      birthday: birt ? parseBirthday(birt[1]) : null,
      parents
    });
  }
  return { people };
}

/**
 * The tree in dataDir/_household, read when it changes.
 * @param {string} dataDir
 * @param {{ log?: (m: string) => void }} [opts]
 */
function create(dataDir, opts) {
  const log = (opts && opts.log) || ((m) => console.warn(m));
  const dir = path.join(dataDir, '_household');
  let cache = { key: null, index: null };

  // The index, or null when there is no tree.
  function get() {
    const m = readJson(path.join(dir, 'family_tree.json'));
    if (!m || typeof m !== 'object') { cache = { key: null, index: null }; return null; }
    let key;
    if (m.P && typeof m.P === 'object') key = 'v1:' + String(m._syncedAt || '');   // a whole v1 tree
    else if (m.v === 2) key = 'v2:' + Number(m.ts);
    else return cache.index;
    if (m.v === 2 && m.empty) { cache = { key, index: null }; return null; }
    if (cache.key === key) return cache.index;
    try {
      const tree = m.P ? m : JSON.parse(treeText(dir, m));
      if (!tree || typeof tree !== 'object' || !tree.P) throw new Error('not a tree');
      cache = { key, index: indexTree(tree) };
    } catch (e) {
      log('[family] the tree could not be read (' + (e && e.message) + '); using the last good copy');
      return cache.index;
    }
    return cache.index;
  }

  function person(id) {
    const ix = typeof id === 'string' ? get() : null;
    return ix ? ix.people.get(id) || null : null;
  }

  // Name search: every word somewhere in the name; the living first.
  function search(text, limit) {
    const ix = get();
    const q = normName(text);
    if (!ix || !q) return [];
    const words = q.split(' ');
    const out = [];
    for (const [id, p] of ix.people) if (words.every(w => p.key.indexOf(w) >= 0)) out.push({ id, p });
    out.sort((a, b) => (a.p.dead - b.p.dead) || a.p.name.localeCompare(b.p.name, 'es'));
    return out.slice(0, limit || 20).map(({ id, p }) => ({ id, name: p.name, by: p.by, dy: p.dy, dead: p.dead }));
  }

  return { get, person, search };
}

/**
 * The whole tree as Árbol stored it, for the quiz's kinship (vps/family-trivia.js): { key, load() }
 * (key changes when the tree does; load() reads and parses it, and throws while an upload is under
 * way), or null when there is no tree. Nothing is kept here.
 * @param {string} dataDir
 */
function readRaw(dataDir) {
  const dir = path.join(dataDir, '_household');
  const m = readJson(path.join(dir, 'family_tree.json'));
  if (!m || typeof m !== 'object') return null;
  if (m.P && typeof m.P === 'object') return { key: 'v1:' + String(m._syncedAt || ''), load: () => m };
  if (m.v !== 2 || m.empty) return null;
  return { key: 'v2:' + Number(m.ts), load: () => JSON.parse(treeText(dir, m)) };
}

module.exports = { create, parseBirthday, indexTree, shortName, readRaw };
