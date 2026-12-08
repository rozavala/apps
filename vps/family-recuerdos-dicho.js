/* ================================================================
   RECUERDOS — "¿Dónde se dice…?": a moment found by what is said in it
   (vps/family-recuerdos-dicho.js; used by vps/family-recuerdos.js, the
   family site only, see vps/FAMILY_SITE.md)

   Each tape may have a transcript (made with Whisper, in Spanish), only
   on the server, never in the repository:

     DATA_DIR/_recuerdos/transcripts/<tape id>.txt
       0:03:12 Vamos a Ñipas mañana temprano.
       0:03:15 …
       (one line a phrase: H:MM:SS, or M:SS, a space, the words; a time
        may have a fraction, ".5"; seconds into the tape, like a
        segment's start and end)

   A tape without a file has no search by speech. A line that does not
   start with a time is skipped; so is one after LIMITS.lines, a time
   past LIMITS.seconds, and a file over LIMITS.bytes (logged once). A
   file is read only when someone searches, and again only when it
   changes (its time or size).

   Each line belongs to the moment of its tape whose [start, end)
   holds its time (a moment without an end lasts until the next one
   starts, or the tape's end). A search: accents and capitals ignored,
   each word of the query (2 letters or more; at most LIMITS.words)
   matches a word of the line that starts with it ("pasc" finds
   "Pascuero"), and every word must be said in the same moment. The
   moments where all of them are said within NEAR seconds of each other
   come first, then the ones with more lines that say them.

   Some words are never searched (BLOCK below: rude, sexual and drug
   words, Spanish and English): a query with one finds nothing, the same
   as a word nobody says, and they are not indexed, so no prefix reaches
   them. The list is never sent or logged.

   THE RULE: what is said is never sent to the browser. Whisper's text
   may hold anything (and garbles names), and the site is read by
   children; a result is a moment's id and up to 3 times in its clip,
   nothing else. The page shows only what the person typed.
   ================================================================ */
'use strict';

const fs = require('fs');
const path = require('path');
const R = require('../js/recuerdos-engine.js');

const LIMITS = { bytes: 4 * 1024 * 1024, lines: 40000, line: 2000, seconds: 100 * 3600, query: 60, letters: 3, words: 6, results: 60, at: 3 };
const NEAR = 30;          // seconds: the words of a query said this close together rank first
const APART = 15;         // seconds: two times this close are one place to start (Whisper's lines are a few seconds each)
const TAPE_ID = /^[a-z0-9-]{1,40}$/;
// Words never searched (kids use the site): a query with one finds nothing, and they are left
// out of the index, so a prefix ("mier") cannot reach them either. Folded (no accents, lower case).
// `words`: the word itself (and with -s / -es); `stems`: any word that starts with it. Kept short;
// never sent or logged. Spanish (Chilean too) and English.
const BLOCK = {
  words: new Set([
    'puta', 'puto', 'culo', 'pene', 'teta', 'verga', 'pichula', 'chucha', 'zorra', 'perra', 'droga', 'porro', 'faso', 'coca',
    'sexo', 'sex', 'porn', 'dick', 'cock', 'cunt', 'ass', 'tits', 'boobs', 'weed', 'coke', 'crack', 'meth', 'slut', 'whore', 'fag'
  ]),
  stems: [
    'mierd', 'conchetu', 'conchesu', 'conchatu', 'conchadesu', 'ctm', 'culiao', 'culiad', 'culea', 'weon', 'aweon', 'huevon', 'gueon',
    'hueon', 'cagar', 'cagad', 'cagand', 'cabron', 'pendej', 'maricon', 'putit', 'putea', 'follar', 'follan', 'chupal', 'pajer',
    'pornogr', 'sexual', 'vagina', 'marihuan', 'cocain', 'drogad', 'fuck', 'shit', 'bitch', 'bastard',
    'motherf', 'asshole', 'penis', 'pussy', 'nigg', 'blowjob', 'dildo', 'cocaine', 'heroin'
  ]
};
function isBlocked(w) {
  if (BLOCK.words.has(w) || BLOCK.words.has(w.replace(/s$/, '')) || BLOCK.words.has(w.replace(/es$/, ''))) return true;
  for (const st of BLOCK.stems) if (w.startsWith(st)) return true;
  return false;
}
const LINE = /^\s*\[?(?:(\d{1,3}):)?(\d{1,2}):(\d{2})(?:[.,](\d{1,3}))?\]?\s+(\S.*)$/;

/** The words of a text, folded (lower case, no accents): "¡Ñipas, mañana!" -> ['nipas', 'manana']. */
function words(s) { return R.fold(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean); }

/** One transcript line -> { t (seconds), text } or null. */
function parseLine(line) {
  const m = LINE.exec(String(line));
  if (!m) return null;
  const h = m[1] === undefined ? 0 : +m[1], mi = +m[2], s = +m[3];
  if (s > 59 || (m[1] !== undefined && mi > 59)) return null;
  const t = h * 3600 + mi * 60 + s + (m[4] ? +('0.' + m[4]) : 0);
  if (!(t >= 0 && t <= LIMITS.seconds)) return null;
  return { t: Math.round(t * 10) / 10, text: m[5].slice(0, LIMITS.line) };
}

/**
 * A transcript's text -> an index: { lines, tokens (sorted, unique), times: Map token -> [line times] }.
 * Malformed lines are skipped (counted in `skipped`).
 */
function indexText(text) {
  const times = new Map();
  let lines = 0, skipped = 0;
  for (const raw of String(text).split(/\r?\n/)) {
    if (!raw.trim()) continue;
    if (lines >= LIMITS.lines) { skipped++; continue; }
    const p = parseLine(raw);
    if (!p) { skipped++; continue; }
    lines++;
    for (const w of new Set(words(p.text))) {
      if (isBlocked(w)) continue;
      let list = times.get(w);
      if (!list) { list = []; times.set(w, list); }
      list.push(p.t);
    }
  }
  for (const list of times.values()) list.sort((a, b) => a - b);
  return { lines, skipped, tokens: [...times.keys()].sort(), times };
}

/** The line times of every word of the index that starts with `w`, sorted. */
function timesOf(index, w) {
  const tk = index.tokens;
  let lo = 0, hi = tk.length;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (tk[mid] < w) lo = mid + 1; else hi = mid; }
  const out = [];
  for (let i = lo; i < tk.length && tk[i].startsWith(w); i++) for (const t of index.times.get(tk[i])) out.push(t);
  out.sort((a, b) => a - b);
  return out.filter((t, i) => i === 0 || t !== out[i - 1]);   // a line with "paseo" and "pascuero": once for "pas"
}

/** Is there a time in the sorted list within `d` seconds of t? */
function anyNear(list, t, d) {
  let lo = 0, hi = list.length;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (list[mid] < t - d) lo = mid + 1; else hi = mid; }
  return lo < list.length && list[lo] <= t + d;
}

/**
 * A tape's moments with the end each one really has: [{ id, start, end }] by start; a moment
 * without an end lasts until the next one starts, else the tape's duration, else forever.
 */
function spans(tape) {
  const segs = (tape.segments || []).slice().sort((a, b) => a.start - b.start);
  return segs.map((s, i) => {
    let end = s.end;
    if (end === null || end === undefined) end = i + 1 < segs.length ? segs[i + 1].start : (tape.duration || Infinity);
    return { id: s.id, start: s.start, end };
  });
}
/** The moment of `spans` whose [start, end) holds t, or null. */
function momentAt(sp, t) {
  // the last one starting at or before t, then back while one still might hold it (overlaps)
  let lo = 0, hi = sp.length;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (sp[mid].start <= t) lo = mid + 1; else hi = mid; }
  for (let i = lo - 1; i >= 0 && lo - i <= 8; i--) if (t >= sp[i].start && t < sp[i].end) return sp[i];
  return null;
}

/**
 * Check a query: { words } or { error }. At most LIMITS.query characters and at least
 * LIMITS.letters letters; one-letter words are left out ("a", "y"), at most LIMITS.words.
 */
function checkQuery(q) {
  if (typeof q !== 'string') return { error: 'q: text expected' };
  const s = q.replace(/\s+/g, ' ').trim();
  if (s.length > LIMITS.query) return { error: 'q: at most ' + LIMITS.query + ' characters' };
  if ((R.fold(s).match(/\p{L}/gu) || []).length < LIMITS.letters) return { error: 'q: at least ' + LIMITS.letters + ' letters' };
  const all = [...new Set(words(s))];
  // a blocked word anywhere in it: nothing found, as for any word nobody says (the page shows no reason)
  if (all.some(isBlocked)) return { words: [], blocked: true };
  return { words: all.filter(w => w.length >= 2).slice(0, LIMITS.words) };
}

/**
 * Search the tapes' transcripts.
 * tapes: [{ id, duration, segments: [{ id, start, end }] }]; indexOf(tapeId) -> an index or null.
 * keep(id) (optional): false for a moment to leave out (one set apart), before the best are taken.
 * Returns [{ id: 'v-<segment id>', at: [seconds into the clip, up to 3] }], best first.
 * Never anything said.
 */
function search(tapes, indexOf, list, keep) {
  if (!list.length) return [];
  const found = [];
  let order = 0;
  for (const tape of tapes) {
    const index = indexOf(tape.id);
    if (!index || !index.lines) { order += (tape.segments || []).length; continue; }
    const sp = spans(tape);
    // per moment: the line times of each word
    const per = new Map();
    list.forEach((w, wi) => {
      for (const t of timesOf(index, w)) {
        const m = momentAt(sp, t);
        if (!m) continue;
        let e = per.get(m.id);
        if (!e) { e = { m, hits: list.map(() => []) }; per.set(m.id, e); }
        e.hits[wi].push(t);
      }
    });
    sp.forEach((m, i) => {
      const e = per.get(m.id);
      if (!e || e.hits.some(h => !h.length)) return;
      if (keep && !keep('v-' + m.id)) return;
      // where to start: the first word's times, those with every other word near them first
      const near = e.hits[0].filter(t => e.hits.every(h => anyNear(h, t, NEAR)));
      const starts = near.length ? near : e.hits[0];
      const at = [];
      for (const t of starts) {
        if (at.length && t - at[at.length - 1] < APART) continue;
        at.push(t);
        if (at.length >= LIMITS.at) break;
      }
      found.push({
        id: 'v-' + m.id, at: at.map(t => Math.max(0, Math.round((t - m.start) * 10) / 10)),
        near: near.length > 0, n: e.hits.reduce((s, h) => s + h.length, 0), order: order + i
      });
    });
    order += sp.length;
  }
  found.sort((a, b) => (b.near - a.near) || (b.n - a.n) || (a.order - b.order));
  return found.slice(0, LIMITS.results).map(f => ({ id: f.id, at: f.at }));
}

/**
 * The transcripts on disk: index(tapeId) reads a tape's file the first time it is asked for
 * (and again when it changes); count() is how many tapes have one (without reading them).
 */
function store(dataDir, say) {
  const dir = path.join(dataDir, '_recuerdos', 'transcripts');
  const cache = new Map();   // tape id -> { mtimeMs, size, index }
  function index(id) {
    if (!TAPE_ID.test(String(id || ''))) return null;
    const f = path.join(dir, id + '.txt');
    let st;
    try { st = fs.statSync(f); } catch { cache.delete(id); return null; }
    if (!st.isFile()) return null;
    const c = cache.get(id);
    if (c && c.mtimeMs === st.mtimeMs && c.size === st.size) return c.index;
    let idx = null;
    if (st.size > LIMITS.bytes) say('transcripts/' + id + '.txt: larger than ' + LIMITS.bytes + ' bytes; not searched');
    else {
      let text = null;
      try { text = fs.readFileSync(f, 'utf8'); } catch (e) { say('transcripts/' + id + '.txt: not readable (' + (e && e.code || e) + ')'); }
      if (text !== null) {
        idx = indexText(text);
        if (!idx.lines) say('transcripts/' + id + '.txt: no line starts with a time (H:MM:SS); not searched');
        else if (idx.skipped) say('transcripts/' + id + '.txt: ' + idx.skipped + ' lines without a time skipped');
      }
    }
    cache.set(id, { mtimeMs: st.mtimeMs, size: st.size, index: idx });
    return idx;
  }
  /** How many of these tapes have a transcript file. */
  function count(tapeIds) {
    let names;
    try { names = new Set(fs.readdirSync(dir)); } catch { return 0; }
    return tapeIds.filter(id => names.has(id + '.txt')).length;
  }
  return { index, count, dir };
}

/** A per-person limit on searches: at most `max` in `windowMs`. allow(who) -> bool. */
function limiter(now, max, windowMs) {
  const seen = new Map();
  return function allow(who) {
    const t = now().getTime();
    if (seen.size > 5000) seen.clear();
    const list = (seen.get(who) || []).filter(x => t - x < windowMs);
    if (list.length >= max) { seen.set(who, list); return false; }
    list.push(t);
    seen.set(who, list);
    return true;
  };
}

module.exports = { LIMITS, NEAR, BLOCK, isBlocked, words, parseLine, indexText, timesOf, spans, momentAt, checkQuery, search, store, limiter };
