/* ================================================================
   RECUERDOS — one timeline of the family's memories, on the server
   (vps/family-recuerdos.js; the family site only, see vps/FAMILY_SITE.md)

   The family's memories are in three places: the digitized home-video
   tapes (indexed into "moments", one short clip each), the Google Photos
   albums of Álbumes (vps/family-albums.js) and the dated recordings of
   Canciones y poemas (vps/family-songs.js). This puts them on one
   timeline, by event, newest first.

   It reads, and writes only six things (see "Suggestions", "Lo que
   recuerda la familia" and "The admin's edits" below): the family's
   suggestions, the family's own notes under a memory, an admin's edit of a
   tape's moment (or a suggestion an admin approves), an admin's dichos
   (dichos.json), an admin's places of the map (lugares.json), and an album's
   "quiénes estaban" through Álbumes' own store when an admin approves
   someone there.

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
           "people": ["Ana", "Luis (revisar)", { "name": "Rodrigo", "tree": "I1" },
                      { "name": "Hugo", "member": "p0123456789ab", "unsure": true }],
           "tags": ["verano"],
           "aparte": "viajes-papas" (optional, see "Set apart" below),
           "birthdayOf": ["I1"] (optional, see "Sus cumpleaños" below),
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

   People: a name as written ("Ana"; " (revisar)" at the end: not sure),
   or a person linked to someone real: { name, tree: "I<digits>" } (a
   person in the family tree) or { name, member: "p<12 hex>" } (on the
   roster), "unsure": true optional. A bad id keeps the name as free text
   (logged once); so does a tree person or member that is not there (any
   more), checked on every request. A linked person shows by the roster
   nickname of the member tied to them, else the tree's given names and
   first surname, else the member's roster name; never the tape's own
   spelling (that is only kept for when the link breaks). Every memory
   gives its people as { key, name, unsure }: key 't:<tree id>' or
   'm:<member id>' (a member tied to a tree person is 't:'), none for free
   text. Albums' and songs' members (roster ids) are linked people too.

   Display names (optional), for when the tree's name is wrong or too long
   (it comes from a GEDCOM export): one file, read again when it changes,

     DATA_DIR/_recuerdos/people.json
       { "v": 1, "names": { "I6": "Fernando Ejemplo", "p0123456789ab": "Tía Ana" } }

   keys a tree id or a roster id, values at most 60 characters (a longer
   one, a bad key or a bad file is ignored, logged once). A linked person
   shows by: the roster nickname > this name > the tree's short name (or
   the roster name). Admins change one from the person's page; the file
   is written as a tape is (the old one kept in history/_people/).

   Suggestions ("¿Sabes quién es?"): anyone signed in may say who a name
   is (a tree person, a member or a typed name), who else was in an album,
   or leave a short note; one JSON file each in
   DATA_DIR/_recuerdos/suggestions/<16 hex>.json, moved to its archive/
   when an admin approves or dismisses it. At most 30 a person in a day.

   "Lo que recuerda la familia": under a memory (a tape's moment, an album,
   a dated recording) anyone signed in may write a short note the whole
   family then reads there ("ese perro se llamaba…"): plain text, at most
   1000 characters, line breaks kept; on a video, optionally a time t
   (seconds into its clip) it is about. Published at once (the site is the
   family's only); the author is who is signed in (never the body), and
   only they change it; they or an admin delete it; an admin hides it
   (hidden: for admins only, then). One file a memory, written as
   people.json is (the file it replaces kept in history/_notas/<memory id>/):

     DATA_DIR/_recuerdos/notas/<memory id>.json
       { "v": 1, "memory": "v-cinta-04-01", "notas": [{ "id": "<12 hex>", "memory": "v-cinta-04-01",
           "text": "…", "author": { "id": "p<12 hex>", "name": "…" (as it was then) },
           "createdAt": "…", "updatedAt": "…" | null, "t": 83.5 (optional),
           "hidden": true, "hiddenBy", "hiddenAt" (optional) }] }

   normalizeNotas(data, memoryId) checks one (exported); a bad note is left
   out, never a crash. GET / POST notas/<memory id>, PUT / DELETE
   notas/<memory id>/<note id>; the list (GET) gives notas: { counts,
   latest } (the notes nobody hid; latest with its memory's aparte, so the
   page leaves a set-apart moment's notes out where it leaves the moment
   out). At most 30 a person in a day, 200 a memory. A new one is in
   Actividad (kind "nota").

   The admin's edits: a tape's moment (title, date, place, summary, tags,
   people, birthdayOf) is written back to its tape file, checked exactly as the reader
   checks it; the file it replaces is kept first in
   DATA_DIR/_recuerdos/history/<tape id>/<time>.json (the last 30), and the
   new file is written next to it and renamed over it (never half
   written). Clips, posters and times are never changed here. An admin's
   display name for a person goes to people.json the same way.

   Albums come in while Álbumes is on, dated recordings while Canciones y
   poemas is on (their pages and covers are not there otherwise).

   Set apart: a moment with aparte: "<group>" (a group of the catalog in
   js/recuerdos-engine.js, APARTE; today "viajes-papas", the parents'
   trips on their own) is left out of the hub's "Un día como hoy" (GET
   today; and so are the dichos of such a moment on the page) and of "¿Dónde se dice…?" (GET dicho) unless the request turns
   its group on (?aparte=viajes-papas; several: comma-separated), and the
   page leaves it out of the timeline, its filters and its search the same
   way (the switch "Incluir viajes de los papás"). The list (GET) still
   gives every memory, with its aparte, and which groups there are with
   how many: a person's page and a link to a moment show them always. An
   unknown group is logged and ignored (the moment is like any other).

   "Un día como hoy" (GET today?date=YYYY-MM-DD, the viewer's own day; else
   Santiago's): an exact date on that day and month in an earlier year,
   else the nearest within 3 days, else the same month, else one of the
   day (js/recuerdos-engine.js pickToday).

   "Sus cumpleaños" and "Primera vez en cinta" (a person's page): the list
   (GET) gives each tree person in persons a cumples list [{ id, y, age?,
   aparte? }] and each linked person a first { id, y, age?, approx?,
   aparte? } (js/recuerdos-engine.js cumplesOf, firstOnTape). A tape moment
   is a person's birthday when they are linked in it (not "por confirmar"),
   it has a tag cumpleaños / cumple / birthday (or its title says so) and
   its date is within 10 days of their birthday in the tree (BIRT, as the
   hub's "Próximos cumpleaños" reads it; a date with a month and no day: the
   same month). An admin's "birthdayOf" on the moment overrides that: the
   tree ids whose birthday it is ([]: nobody's). One card a birthday (the
   first part of a split moment). The birthday itself is never sent; an
   age only from an exact birth year. Guests, roster-only people and
   people without a birthday in the tree get no list.

   "Dichos y brindis": toasts, speeches, sayings, poems and songs, each a
   stretch [t0, t1] (seconds into a tape moment's clip) with its words, in
   one file read again when it changes (no restart):

     DATA_DIR/_recuerdos/dichos.json
       { "v": 1, "dichos": [{ "id": "brindis-1", "seg": "cinta-04-03", "t0": 65, "t1": 92.5,
           "kind": "brindis" | "discurso" | "dicho" | "poema" | "cancion" | "voz",
           "title": "…" (1-80), "text": "…" (up to 1500, line breaks kept),
           "who": [ as a moment's people ], "note": "…", "song": "<song id>" (optional),
           "addedBy", "addedAt", "updatedBy", "updatedAt" }] }

   normalizeDichos(data) checks a file (exported: check one before loading
   it by hand). A dicho of a moment not there is hidden; it takes its
   moment's date, place, clip and aparte. The list (GET) gives them to
   everyone; admins add, change and delete one (POST dichos, PUT / DELETE
   dichos/<id>), written as people.json is (history/_dichos/).

   "Voces": a dicho may have its own audio, DATA_DIR/_recuerdos/voces/<dicho
   id>.m4a (AAC mono, cut by tools/build-recuerdos-voces.js); the list then
   gives it audio: its URL (GET voz/<id>.m4a, served like a clip) while its
   sidecar voces/<id>.json says it was cut for the entry's t0-t1; else
   (stale, or no file) the page plays the clip's stretch. revisar: true
   while an admin has still to check it (admins review through PUT /
   DELETE dichos/<id>); revisar and audioStale go to admins only. A "voz" is just someone's voice:
   the page leaves it out of the "Dichos y brindis" list.

   "Mapa": the memories on a map. Spots (town or commune level) and which
   of the memories' place texts each is, in one file read again when it
   changes (no restart):

     DATA_DIR/_recuerdos/lugares.json
       { "v": 1, "spots": [{ "id": "caleta-nandu", "name": "Caleta Ñandú", "lat": -33.05, "lng": -71.4 }],
         "places": { "<a memory's place text, exactly>": ["caleta-nandu", …] } }

   normalizeLugares(data) checks a file (exported). Each memory whose place
   text is in the table gets spots: [ids] in the list (videos, albums and
   dated recordings alike); the list gives lugares: { spots } (and the
   places to admins). Admins add, change and delete spots (POST
   lugares/spots, PUT / DELETE lugares/spots/<id>) and say which spots a
   place text is (PUT lugares/places), written as people.json is
   (history/_lugares/). The outlines are the page's (js/recuerdos-geo.js).

   "Colecciones": the memories by theme, from their tags (the page builds
   the cards: js/recuerdos-colecciones-engine.js). An admin may rename,
   hide, reorder or pick the cover of a theme in one optional file, read
   again when it changes (no restart):

     DATA_DIR/_recuerdos/colecciones.json
       { "v": 1, "temas": { "<tag>": { "name": "…", "hidden": true, "cover": "<memory id>", "order": 1 } } }

   normalizeColecciones(data) checks a file (exported); the list gives
   colecciones: { temas } as checked (keys: the tags folded).

   "¿Dónde se dice…?" (GET dicho?q=): a moment found by what is said in
   it, from the tapes' transcripts (DATA_DIR/_recuerdos/transcripts/<tape
   id>.txt, server only); see vps/family-recuerdos-dicho.js. It answers
   moment ids and times in their clips only: never what is said.

   Clips, posters and the voices' audio are served here, to anyone signed in while the app
   is on, from their own folders only (the name must match the pattern:
   a path is never taken from the request), streamed, with byte ranges
   (206, 416, Accept-Ranges: bytes; a phone will not play a video
   without them) and a validator so a phone does not fetch a clip twice.
   ================================================================ */
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const R = require('../js/recuerdos-engine.js');
const AL = require('../js/albumes-engine.js');
const N = require('../js/navidad-engine.js');   // localDay: the family's calendar day
const ALBUMS = require('./family-albums.js');
const SONGS = require('./family-songs.js');
const DICHO = require('./family-recuerdos-dicho.js');
const CIRC = require('./family-circulos.js');

const TZ = 'America/Santiago';   // the family's clock for "today" (the hub card), as in Álbumes, Canciones and Navidad
const TAPE_ID = /^[a-z0-9-]{1,40}$/;
const SEG_ID = /^[a-z0-9-]{1,40}$/;
const CLIP = /^[a-z0-9-]{1,40}\.mp4$/;
const POSTER = /^[a-z0-9-]{1,40}\.jpg$/;
const ALBUM_ID = /^[a-z0-9][a-z0-9_-]{0,39}$/;
const SONG_ID = /^[a-z0-9][a-z0-9_-]{0,39}$/;
const TREE_REF = /^I\d{1,7}$/;                  // a person in the family tree (Árbol's GEDCOM ids)
const MEMBER_ID = /^p[a-f0-9]{12}$/;             // a roster id (vps/family-site.js)
const SUGGESTION_ID = /^[a-f0-9]{16}$/;
const SUGGESTION_KINDS = ['person', 'album', 'note', 'historia'];   // historia: a correction to a person's "Su historia" (person, no memory)
const NOTA_ID = /^[a-f0-9]{12}$/;                // a family note under a memory (notas/<memory id>.json)
const DICHO_ID = /^[a-z0-9-]{1,40}$/;            // a dicho's id (dichos.json; new ones: d-<8 hex>)
const DICHO_KINDS = Object.keys(R.DICHO_KINDS);  // brindis, discurso, dicho, poema, cancion, voz
const VOZ = /^[a-z0-9-]{1,40}\.m4a$/;             // a dicho's own audio (voces/<dicho id>.m4a; tools/build-recuerdos-voces.js)
const VOZ_CUT = /^[a-z0-9-]{1,40}\.json$/;        // its sidecar: the stretch it was cut for, { v: 1, t0, t1 } (never served)
const SPOT_ID = /^[a-z0-9][a-z0-9-]{0,39}$/;    // a spot of the map (lugares.json; new ones: from the name)
const MIN_YEAR = 1850;
const LIMITS = {
  tapes: 500, segments: 1000, title: 100, collection: 100, place: 80, summary: 3000, label: 60, people: 40, person: 60, tags: 12, tag: 30, seconds: 100 * 3600,
  note: 300, perDay: 30, open: 2000, history: 30, find: 12, names: 5000,
  dichos: 500, dichoTitle: 80, dichoText: 1500, dichoNote: 300, dichoWho: 20, dichoSpan: 1800,
  spots: 1000, places: 2000, spotName: 60, placeText: 100, placeSpots: 20,
  temas: 500, temaName: 40,
  historia: 6000, historias: 1000, historiaNote: 1000,
  notaText: 1000, notasPer: 200, notasPerDay: 30, notasLatest: 20, notaLead: 160
};
const TYPES = { mp4: 'video/mp4', jpg: 'image/jpeg', m4a: 'audio/mp4' };

function cleanText(v, max) {
  return String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}
/** Text of several lines (a dicho's words): line breaks kept (at most two empty lines in a row), each line's spaces tidied. */
function cleanBlock(v, max) {
  return String(v == null ? '' : v).replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u2028\u2029]/g, ' ')
    .split('\n').map(l => l.replace(/\s+/g, ' ').trim()).join('\n')
    .replace(/\n{4,}/g, '\n\n\n').replace(/^\n+|\n+$/g, '').slice(0, max);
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
 * One entry of a moment's people, as the file has it: a name ("Ana", "Luis (revisar)") or
 * { name, tree?, member?, unsure? }. Returns { person: { name, unsure, tree?, member? }, problem? }
 * or { problem } (nothing kept). A bad id keeps the name, as free text.
 */
function checkPerson(p) {
  if (str(p)) {
    const pn = R.parseName(cleanText(p, LIMITS.person + 20));
    const name = pn.name.slice(0, LIMITS.person).trim();
    return name ? { person: { name, unsure: pn.unsure } } : {};
  }
  if (!isPlainObject(p)) return { problem: 'a person that is neither a name nor an object; skipped' };
  const pn = R.parseName(str(p.name) ? cleanText(p.name, LIMITS.person + 20) : '');
  const out = { name: pn.name.slice(0, LIMITS.person).trim(), unsure: p.unsure === true || pn.unsure };
  const said = out.name ? '"' + out.name + '"' : 'a person';
  let problem;
  const given = (v) => v !== undefined && v !== null && v !== '';
  if (given(p.tree)) {
    if (str(p.tree) && TREE_REF.test(p.tree)) out.tree = p.tree;
    else problem = said + ': a bad tree id (I and digits); kept as a name';
  }
  if (given(p.member)) {
    if (out.tree) problem = problem || said + ': both a tree id and a member; the tree id counts';
    else if (str(p.member) && MEMBER_ID.test(p.member)) out.member = p.member;
    else problem = problem || said + ': a bad member id (p and 12 hex digits); kept as a name';
  }
  if (!out.name && !out.tree && !out.member) return { problem: problem || 'a person without a name; skipped' };
  return problem ? { person: out, problem } : { person: out };
}
/** One person once in a moment: the same link, or the same name. */
function slotOf(p) { return p.tree ? 't:' + p.tree : p.member ? 'm:' + p.member : 'n:' + R.fold(p.name); }
/** A checked person back as the file writes it: a plain name (with " (revisar)") or { name, tree|member, unsure? }. */
function rawPerson(p) {
  if (!p.tree && !p.member) return p.name + (p.unsure ? ' (revisar)' : '');
  const o = { name: p.name };
  if (p.tree) o.tree = p.tree; else o.member = p.member;
  if (p.unsure) o.unsure = true;
  return o;
}

// ---------------------------------------------------------------
// "Dichos y brindis": DATA_DIR/_recuerdos/dichos.json
// ---------------------------------------------------------------
/**
 * One dicho as a file has it, checked. strict (an admin's edit): a limit passed is an error;
 * else (reading the file) a title or text too long is cut, and said. Returns
 * { dicho: { id, seg, t0, t1, kind, title, text, who, note, song, revisar, addedBy, addedAt, updatedBy, updatedAt }, problems }
 * (revisar: true while an admin has still to check who it is and where it starts and ends;
 * the file has it only when true).
 * or { error } (nothing kept).
 */
function checkDicho(e, strict) {
  const problems = [];
  if (!isPlainObject(e)) return { error: 'not an object' };
  if (!str(e.id) || !DICHO_ID.test(e.id)) return { error: 'a bad id (1-40 of a-z, 0-9, -)' };
  if (!str(e.seg) || !SEG_ID.test(e.seg)) return { error: 'a bad seg (a tape moment\'s id)' };
  const t0 = seconds(e.t0), t1 = seconds(e.t1);
  if (t0 === null) return { error: 't0 is not seconds in the clip' };
  if (t1 === null || t1 <= t0) return { error: 't1 is not after t0' };
  if (t1 - t0 > LIMITS.dichoSpan) return { error: 'longer than ' + LIMITS.dichoSpan / 60 + ' minutes' };
  if (!DICHO_KINDS.includes(e.kind)) return { error: 'kind is ' + DICHO_KINDS.join(', ') };
  if (e.title !== undefined && e.title !== null && !str(e.title)) return { error: 'the title is text' };
  let title = cleanText(e.title, 1000);
  if (!title) return { error: 'no title' };
  if (title.length > LIMITS.dichoTitle) {
    if (strict) return { error: 'the title is at most ' + LIMITS.dichoTitle + ' characters' };
    title = title.slice(0, LIMITS.dichoTitle).trim(); problems.push('its title is cut at ' + LIMITS.dichoTitle + ' characters');
  }
  if (e.text !== undefined && e.text !== null && !str(e.text)) return { error: 'the text is text' };
  let text = cleanBlock(e.text, 20000);
  if (text.length > LIMITS.dichoText) {
    if (strict) return { error: 'the words are at most ' + LIMITS.dichoText + ' characters' };
    text = text.slice(0, LIMITS.dichoText).trim(); problems.push('its text is cut at ' + LIMITS.dichoText + ' characters');
  }
  if (e.note !== undefined && e.note !== null && !str(e.note)) return { error: 'the note is text' };
  let note = cleanText(e.note, 1000);
  if (note.length > LIMITS.dichoNote) {
    if (strict) return { error: 'the note is at most ' + LIMITS.dichoNote + ' characters' };
    note = note.slice(0, LIMITS.dichoNote).trim(); problems.push('its note is cut at ' + LIMITS.dichoNote + ' characters');
  }
  if (e.who !== undefined && e.who !== null && !Array.isArray(e.who)) return { error: 'who is a list' };
  const whoIn = Array.isArray(e.who) ? e.who : [];
  if (strict && whoIn.length > LIMITS.dichoWho) return { error: 'at most ' + LIMITS.dichoWho + ' people' };
  const who = [], seen = new Set();
  for (const p of whoIn) {
    if (who.length >= LIMITS.dichoWho) { problems.push('more than ' + LIMITS.dichoWho + ' people; the rest left out'); break; }
    if (strict && ((str(p) && p.length > LIMITS.person + 20) || (isPlainObject(p) && str(p.name) && p.name.length > LIMITS.person + 20))) return { error: 'a name is at most ' + LIMITS.person + ' characters' };
    const c = checkPerson(p);
    if (c.problem) { if (strict) return { error: c.problem }; problems.push(c.problem); }
    if (!c.person || seen.has(slotOf(c.person))) continue;
    seen.add(slotOf(c.person)); who.push(c.person);
  }
  let song = null;
  if (e.song !== undefined && e.song !== null && e.song !== '') {
    if (str(e.song) && SONG_ID.test(e.song)) song = e.song;
    else if (strict) return { error: 'a bad song id' };
    else problems.push('a bad song id; left out');
  }
  let revisar = false;
  if (e.revisar !== undefined && e.revisar !== null) {
    if (typeof e.revisar === 'boolean') revisar = e.revisar;
    else if (strict) return { error: 'revisar is true or false' };
    else problems.push('revisar is not true or false; ignored');
  }
  const when = (v) => str(v) && v.length <= 40 && !isNaN(Date.parse(v)) ? v : '';
  const by = (v) => str(v) && MEMBER_ID.test(v) ? v : null;
  return {
    dicho: { id: e.id, seg: e.seg, t0, t1, kind: e.kind, title, text, who, note, song, revisar, addedBy: by(e.addedBy), addedAt: when(e.addedAt), updatedBy: by(e.updatedBy), updatedAt: when(e.updatedAt) },
    problems
  };
}
/**
 * dichos.json, checked (exported: check a file before loading it by hand):
 *   normalizeDichos(data) -> { dichos: [checked dichos, in the file's order], problems: [text] }
 * Never throws. A bad entry is left out (its problem said), an id used twice keeps the first,
 * and only the first LIMITS.dichos are read. Whether each moment (seg) is still there is
 * checked on every request, not here (a dicho of a moment not there is hidden).
 */
function normalizeDichos(d) {
  const dichos = [], problems = [];
  if (!isPlainObject(d)) return { dichos, problems: ['not a JSON object'] };
  if (d.v !== undefined && d.v !== 1) return { dichos, problems: ['format v' + cleanText(d.v, 10) + ' is not read (v 1 is)'] };
  if (!Array.isArray(d.dichos)) return { dichos, problems: ['no dichos list'] };
  const ids = new Set();
  d.dichos.forEach((e, i) => {
    const where = 'dicho ' + (i + 1) + (isPlainObject(e) && str(e.id) ? ' (' + cleanText(e.id, 50) + ')' : '');
    if (dichos.length >= LIMITS.dichos) { if (dichos.length === LIMITS.dichos && i === LIMITS.dichos) problems.push('more than ' + LIMITS.dichos + ' dichos; the rest left out'); return; }
    const c = checkDicho(e, false);
    if (c.error) { problems.push(where + ': ' + c.error + '; left out'); return; }
    if (ids.has(c.dicho.id)) { problems.push(where + ': its id is used twice; left out'); return; }
    for (const p of c.problems) problems.push(where + ': ' + p);
    ids.add(c.dicho.id);
    dichos.push(c.dicho);
  });
  return { dichos, problems };
}
/** A voice's sidecar (voces/<id>.json, written by the tool): { t0, t1 } it was cut for, or null. */
function checkVozCut(d) {
  if (!isPlainObject(d) || (d.v !== undefined && d.v !== 1)) return null;
  const t0 = seconds(d.t0), t1 = seconds(d.t1);
  return t0 !== null && t1 !== null && t1 > t0 ? { t0, t1 } : null;
}
/** A checked dicho back as the file writes it. */
function rawDicho(x) {
  const o = { id: x.id, seg: x.seg, t0: x.t0, t1: x.t1, kind: x.kind, title: x.title, text: x.text, who: x.who.map(rawPerson) };
  if (x.note) o.note = x.note;
  if (x.song) o.song = x.song;
  if (x.revisar) o.revisar = true;
  for (const k of ['addedBy', 'addedAt', 'updatedBy', 'updatedAt']) if (x[k]) o[k] = x[k];
  return o;
}

// ---------------------------------------------------------------
// People: the links to the tree and the roster, worked out on every request
// ---------------------------------------------------------------
/**
 * roster: [{ id, name, nick?, treeId? }]; person(treeId) -> the tree's { name, short, by, dy } or null;
 * say(text): log once. Returns { resolve(ref), people(entries, where), members(ids), persons }:
 * resolve({ tree } | { member }) -> { key, name, full, by, dy, tree, member } or null;
 * persons: a Map key -> that, of everyone linked so far (for the page's headers).
 */
function peopleContext(roster, person, say, names) {
  const byId = new Map(), byTree = new Map();
  const own = (id) => (id && names && names.get(id)) || '';
  for (const r of roster || []) {
    if (!r || !MEMBER_ID.test(String(r.id))) continue;
    byId.set(r.id, r);
    if (str(r.treeId) && TREE_REF.test(r.treeId)) byTree.set(r.treeId, r);
  }
  const persons = new Map();
  const tp = (id) => { try { return person ? person(id) : null; } catch { return null; } };
  function ofTree(id) {
    const t = TREE_REF.test(String(id)) ? tp(id) : null;
    if (!t) return null;
    const m = byTree.get(id);
    // the roster nickname > an admin's display name (people.json) > the tree's short name
    const nick = m && cleanText(m.nick, LIMITS.person), named = own(id) || own(m && m.id);
    const info = { key: 't:' + id, name: cleanText(nick || named || t.short || t.name, LIMITS.person) || '?', full: cleanText(t.name, 120), by: t.by == null ? null : t.by, dy: t.dy == null ? null : t.dy, tree: id, member: m ? m.id : null };
    if (nick) info.nick = true;
    if (named) info.named = named;
    if (m && m.guest) info.guest = true;
    const b = t.birthday;   // for "Sus cumpleaños" only: never sent
    if (b && Number.isInteger(b.m) && Number.isInteger(b.d) && b.m >= 1 && b.m <= 12 && b.d >= 1 && b.d <= 31) {
      info.bday = { m: b.m, d: b.d };
      if (Number.isInteger(b.y) && b.y >= MIN_YEAR) info.bday.y = b.y;
    }
    return info;
  }
  function ofMember(id) {
    const m = byId.get(id);
    if (!m) return null;
    if (byTree.get(m.treeId) === m) { const t = ofTree(m.treeId); if (t) return t; }
    const nick = cleanText(m.nick, LIMITS.person), named = own(id);
    const info = { key: 'm:' + id, name: cleanText(nick || named || m.name, LIMITS.person) || '?', full: cleanText(m.name, 120), by: null, dy: null, tree: null, member: id };
    if (nick) info.nick = true;
    if (named) info.named = named;
    if (m.guest) info.guest = true;
    return info;
  }
  function resolve(ref) {
    if (!ref) return null;
    return ref.tree ? ofTree(ref.tree) : ref.member ? ofMember(ref.member) : null;
  }
  function keep(info) { if (!persons.has(info.key)) persons.set(info.key, info); return info; }
  // A linked person as a memory shows them. A guest ("invitado") who is not in the tree has
  // no person page (those are the family's): their name and a guest mark, no key.
  function shown(info, unsure) {
    if (info.guest && !info.tree) return { name: info.name, unsure, guest: true };
    keep(info);
    return { key: info.key, name: info.name, unsure };
  }
  function people(entries, where) {
    const out = [], at = new Map();
    for (const e of entries || []) {
      let info = null;
      if (e.tree || e.member) {
        info = resolve(e);
        if (!info && say) say(where + ': ' + (e.tree ? 'tree person ' + e.tree : 'member ' + e.member) + ' is not there; "' + (e.name || '?') + '" shown as written');
      }
      if (info) {
        const had = at.get(info.key);
        if (had) { if (!e.unsure) had.unsure = false; continue; }
        const o = shown(info, !!e.unsure);
        at.set(info.key, o); out.push(o);
      } else if (e.name) {
        const k = 'n:' + R.fold(e.name);
        if (at.has(k)) continue;
        const o = { name: e.name, unsure: !!e.unsure };
        at.set(k, o); out.push(o);
      }
    }
    return out;
  }
  /** Roster ids (an album's or a song's) as linked people; ids no longer on the roster left out. */
  function members(ids) {
    const out = [], seen = new Set();
    for (const id of ids || []) {
      const info = MEMBER_ID.test(String(id)) ? ofMember(id) : null;
      if (!info || seen.has(info.key)) continue;
      seen.add(info.key);
      out.push(shown(info, false));
    }
    return out;
  }
  return { resolve, people, members, persons, ofTree, ofMember, byId };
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
      if (people.length >= LIMITS.people) break;
      const c = checkPerson(p);
      if (c.problem) problems.push(where + ': ' + c.problem);
      if (!c.person || pseen.has(slotOf(c.person))) continue;
      pseen.add(slotOf(c.person)); people.push(c.person);
    }
    const tags = [], tseen = new Set();
    for (const t of Array.isArray(s.tags) ? s.tags : []) {
      const c = str(t) ? cleanTag(t) : null;
      if (c && !tseen.has(R.fold(c)) && tags.length < LIMITS.tags) { tseen.add(R.fold(c)); tags.push(c); }
    }
    let aparte = null;
    if (s.aparte !== undefined && s.aparte !== null && s.aparte !== '') {
      if (R.isGroup(s.aparte)) aparte = s.aparte;
      else problems.push(where + ': aparte ' + (str(s.aparte) ? '"' + cleanText(s.aparte, 40) + '"' : 'that is not text') + ' is not a known group (' + Object.keys(R.APARTE).join(', ') + '); ignored, shown as any other moment');
    }
    let birthdayOf = null;
    if (s.birthdayOf !== undefined && s.birthdayOf !== null) {
      if (!Array.isArray(s.birthdayOf)) problems.push(where + ': birthdayOf is not a list of tree ids; ignored');
      else {
        birthdayOf = [];
        for (const t of s.birthdayOf.slice(0, LIMITS.people)) {
          if (str(t) && TREE_REF.test(t)) { if (birthdayOf.indexOf(t) < 0) birthdayOf.push(t); }
          else problems.push(where + ': birthdayOf: ' + (str(t) ? '"' + cleanText(t, 20) + '"' : 'something') + ' is not a tree id; left out');
        }
      }
    }
    ids.add(s.id);
    tape.segments.push({
      id: s.id, start, end, date: dt.value,
      title: cleanText(s.title, LIMITS.title), place: cleanText(s.place, LIMITS.place), summary: cleanText(s.summary, LIMITS.summary),
      people, tags, clip: str(s.clip) && s.clip ? s.clip : null, poster, aparte, birthdayOf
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
 *          songs: [songs as vps/family-songs.js normalizes them], roster: [{ id, name, nick?, treeId? }],
 *          person(treeId) -> the tree's { name, short, by, dy } | null, say(text),
 *          hasPoster(name), hasCover(album) -> url|null }
 * Returns { memories (newest first), persons: { <key>: { name, full, by, dy, tree, member } } }.
 */
function buildAll(input) {
  const out = [];
  const over = {};   // memory id -> an admin's birthdayOf (tree ids)
  const ctx = peopleContext(input.roster, input.person, input.say, input.names);
  const hasPoster = input.hasPoster || (() => false);
  for (const tape of input.tapes || []) {
    const segs = tape.segments;
    segs.forEach((s, i) => {
      const tl = titleLead(s, tape);
      const dt = Object.assign({}, s.date);
      if (!dt.label) dt.label = R.dateLabel(dt, 'es');
      const mem = {
        id: 'v-' + s.id, kind: 'video', date: dt, title: tl.title, lead: tl.lead, summary: s.summary, place: s.place,
        people: ctx.people(s.people, 'videos/' + tape.id + '.json: ' + s.id), tags: s.tags.slice(),
        cover: s.poster && hasPoster(s.poster) ? '/api/family/recuerdos/poster/' + s.poster : null,
        open: {
          clip: s.clip ? '/api/family/recuerdos/clip/' + s.clip : null,
          tape: tape.id, tapeTitle: tape.title, collection: tape.collection, google: tape.google,
          start: s.start, end: s.end, length: s.end !== null ? Math.round((s.end - s.start) * 10) / 10 : null,
          prev: i > 0 ? 'v-' + segs[i - 1].id : null, next: i < segs.length - 1 ? 'v-' + segs[i + 1].id : null,
          index: i + 1, count: segs.length
        }
      };
      if (s.aparte) mem.aparte = s.aparte;
      if (s.birthdayOf) over[mem.id] = s.birthdayOf;
      out.push(mem);
    });
  }
  for (const a of input.albums || []) {
    if (!a || !a.title || !ALBUM_ID.test(a.id)) continue;
    const dt = a.date ? R.fromIso(a.date) : null;
    const date = dt ? Object.assign(dt, { label: R.dateLabel(dt, 'es'), auto: true }) : { y: null, m: null, d: null, approx: false, label: R.dateLabel(null, 'es'), auto: true };
    out.push({
      id: 'a-' + a.id, kind: 'album', date, title: a.title, lead: a.notes || '', summary: a.notes || '', place: a.place || '',
      people: ctx.members(a.members), tags: (a.tags || []).slice(),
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
        place: r.place || '', people: ctx.members(s.members), tags: (s.tags || []).slice(),
        cover: null,
        open: { href: 'cancionero.html#/s/' + encodeURIComponent(s.id) + '/g/' + r.id, song: s.id, rec: r.id, songTitle: s.title, songKind: s.kind, media: /^video\//.test(r.type) ? 'video' : 'audio' }
      });
    }
  }
  // the map: a memory's place text, looked up in lugares.json (several spots for a trip through two towns)
  if (input.lugares) for (const m of out) { const ids = lookupSpots(m.place, input.lugares); if (ids.length) m.spots = ids; }
  const memories = R.sortMemories(out);
  const dichos = buildDichos(input.dichos || [], memories, ctx, input.songTitles || new Map(), input.say, input.hasVoz);
  const persons = {};
  for (const [k, v] of ctx.persons) {
    persons[k] = { name: v.name, full: v.full, by: v.by, dy: v.dy, tree: v.tree, member: v.member };
    if (v.nick) persons[k].nick = true;
    if (v.named) persons[k].named = v.named;
    // "Sus cumpleaños" (tree people of the family) and "Primera vez en cinta"
    if (v.tree && !v.guest) {
      const c = R.cumplesOf(memories, k, v.bday || null, over);
      if (c.length) persons[k].cumples = c;
    }
    const f = R.firstOnTape(memories, k, v.tree && !v.guest ? v.bday || null : null);
    if (f) persons[k].first = f;
  }
  return { memories, persons, dichos };
}
/**
 * The dichos as the page shows them: those of a tape moment that is there (any other is hidden,
 * said once), by their moment's place on the timeline, then their time. Each inherits its
 * moment's date, place, clip, picture and aparte; its end is cut to the clip's length, and one
 * that starts after the clip's end is hidden. song: a song's { id, title } while it is there.
 * audio: its own audio file (voces/<id>.m4a) when hasVoz(id, t0, t1) says it is there and was cut
 * for this very stretch (its sidecar voces/<id>.json); else the page plays the clip's stretch, and
 * audioStale: true when a file is there but was cut for another stretch (or has no sidecar).
 * revisar: true while an admin has still to check it (the handler sends both to admins only).
 */
function buildDichos(list, memories, ctx, songTitles, say, hasVoz) {
  const at = new Map();
  memories.forEach((m, i) => { if (m.kind === 'video') at.set(m.id, i); });
  const out = [];
  for (const d of list) {
    const mid = 'v-' + d.seg, i = at.get(mid);
    if (i === undefined) { if (say) say('dichos.json: ' + d.id + ': moment ' + d.seg + ' is not there; hidden'); continue; }
    const m = memories[i], len = m.open.length;
    if (len !== null && d.t0 >= len) { if (say) say('dichos.json: ' + d.id + ': it starts after its moment\'s clip ends; hidden'); continue; }
    const v = {
      id: d.id, memory: mid, t0: d.t0, t1: len !== null ? Math.min(d.t1, len) : d.t1, kind: d.kind, title: d.title, text: d.text,
      who: ctx.people(d.who, 'dichos.json: ' + d.id), note: d.note,
      date: m.date, place: m.place, moment: m.title, cover: m.cover, clip: m.open.clip
    };
    if (m.aparte) v.aparte = m.aparte;
    if (d.song && songTitles.has(d.song)) v.song = { id: d.song, title: songTitles.get(d.song) };
    const voz = hasVoz ? hasVoz(d.id, d.t0, d.t1) : null;
    if (voz === 'ok') v.audio = '/api/family/recuerdos/voz/' + d.id + '.m4a';
    else if (voz === 'stale') v.audioStale = true;
    if (d.revisar) v.revisar = true;
    out.push({ v, i });
  }
  return out.sort((a, b) => a.i - b.i || a.v.t0 - b.v.t0).map(x => x.v);
}
/** The memories alone, newest first (see buildAll). */
function buildMemories(input) { return buildAll(input).memories; }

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
  const histRoot = path.join(dataDir, '_recuerdos', 'history');
  /** A tape's file as it is on disk (parsed), or null. */
  function raw(id) { return TAPE_ID.test(id || '') ? readJson(path.join(dir, id + '.json')) : null; }
  /**
   * Write a tape's file: the file it replaces first copied to history/<tape>/<time>.json (the
   * last LIMITS.history kept), then the new one written beside it and renamed over it. Throws
   * when either fails (nothing is changed then).
   */
  function write(id, data) {
    if (!TAPE_ID.test(id || '')) throw new Error('bad tape id');
    const f = path.join(dir, id + '.json');
    fs.statSync(f);   // a tape is only ever rewritten, never made here
    writeWithHistory(f, path.join(histRoot, id), data);
    cache.delete(id + '.json');
  }
  return { all, dir, raw, write, say, histRoot };
}
function stamp() { return new Date().toISOString().replace(/[:.]/g, '-') + '-' + crypto.randomBytes(2).toString('hex'); }

/**
 * Write a JSON file whole: the file it replaces first copied to histDir/<time>.json (the last
 * LIMITS.history kept), then the new one written beside it and renamed over it, its permissions
 * kept (a new file: 0600). Throws when either fails (nothing is changed then).
 */
function writeWithHistory(f, histDir, data) {
  let st = null;
  try { st = fs.statSync(f); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  if (st) {
    fs.mkdirSync(histDir, { recursive: true, mode: 0o700 });
    fs.copyFileSync(f, path.join(histDir, stamp() + '.json'));
    const old = fs.readdirSync(histDir).filter(x => x.endsWith('.json')).sort();
    for (const x of old.slice(0, Math.max(0, old.length - LIMITS.history))) { try { fs.unlinkSync(path.join(histDir, x)); } catch {} }
  } else fs.mkdirSync(path.dirname(f), { recursive: true, mode: 0o700 });
  const tmp = f + '.' + process.pid + '.' + crypto.randomBytes(3).toString('hex') + '.part';
  try {
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2) + '\n', { mode: st ? st.mode & 0o777 : 0o600 });
    fs.renameSync(tmp, f);
  } catch (e) { try { fs.unlinkSync(tmp); } catch {} throw e; }
}

// ---------------------------------------------------------------
// Display names: DATA_DIR/_recuerdos/people.json
// ---------------------------------------------------------------
/** A display name for a person, checked: the cleaned name, or null (empty, too long). */
function checkDisplayName(v) {
  if (!str(v)) return null;
  const t = cleanText(v, 1000);
  return t && t.length <= LIMITS.person ? t : null;
}
/** people.json, checked: { names: Map(id -> name), problems: [text] }. */
function checkNames(d) {
  const names = new Map(), problems = [];
  if (!isPlainObject(d)) return { names, problems: ['not a JSON object'] };
  if (d.v !== undefined && d.v !== 1) return { names, problems: ['format v' + d.v + ' is not read (v 1 is)'] };
  if (!isPlainObject(d.names)) return { names, problems: ['no names object'] };
  for (const [k, v] of Object.entries(d.names)) {
    if (!TREE_REF.test(k) && !MEMBER_ID.test(k)) { problems.push('"' + cleanText(k, 20) + '" is not a tree id (I<digits>) or a roster id (p<12 hex>); ignored'); continue; }
    const n = checkDisplayName(v);
    if (!n) { problems.push(k + ': the name is empty, not text or longer than ' + LIMITS.person + ' characters; ignored'); continue; }
    if (names.size >= LIMITS.names) { problems.push('more than ' + LIMITS.names + ' names; the rest ignored'); break; }
    names.set(k, n);
  }
  return { names, problems };
}
function namesStore(dataDir, say) {
  const file = path.join(dataDir, '_recuerdos', 'people.json');
  const histDir = path.join(dataDir, '_recuerdos', 'history', '_people');
  let cache = null;   // { mtimeMs, size, names }
  /** The names (a Map), read again when the file changes; none when there is no file. */
  function get() {
    let st;
    try { st = fs.statSync(file); } catch { cache = null; return new Map(); }
    if (!cache || cache.mtimeMs !== st.mtimeMs || cache.size !== st.size) {
      const d = readJson(file);
      const r = d === null ? { names: new Map(), problems: ['not readable JSON'] } : checkNames(d);
      for (const p of r.problems) say('people.json: ' + p);
      cache = { mtimeMs: st.mtimeMs, size: st.size, names: r.names };
    }
    return cache.names;
  }
  /**
   * Set (or with '' remove) one person's display name; `drop`: other keys of the same person
   * (a member tied to that tree person) taken away. Throws when the file cannot be written.
   */
  function set(id, name, drop) {
    const d = readJson(file);
    const cur = isPlainObject(d) && isPlainObject(d.names) ? d.names : {};
    const out = {};
    // what was there (checked or not) stays as it was; only this one changes
    for (const [k, v] of Object.entries(cur)) if (k !== id && !(drop || []).includes(k)) out[k] = v;
    if (name) out[id] = name;
    writeWithHistory(file, histDir, Object.assign({}, isPlainObject(d) ? d : {}, { v: 1, names: out }));
    cache = null;
  }
  return { get, set, file, histDir };
}

// ---------------------------------------------------------------
// "Su historia": DATA_DIR/_recuerdos/historias.json, a person's life in a few paragraphs
// { v: 1, historias: { "I6" | "p…": { text, draft, by, at } } }   (draft: only admins see it)
// text: paragraphs apart by an empty line; [words](v-<segment>) links the words to a memory
// ---------------------------------------------------------------
const HIST_LINK = /\[([^\[\]\n]{1,300})\]\(([avr]-[A-Za-z0-9_-]{1,80})\)/g;
/** historias.json, checked: { historias: Map(id -> { text, draft, by, at }), problems: [text] }. */
function checkHistorias(d) {
  const historias = new Map(), problems = [];
  if (!isPlainObject(d)) return { historias, problems: ['not a JSON object'] };
  if (d.v !== undefined && d.v !== 1) return { historias, problems: ['format v' + d.v + ' is not read (v 1 is)'] };
  if (!isPlainObject(d.historias)) return { historias, problems: ['no historias object'] };
  for (const [k, h] of Object.entries(d.historias)) {
    if (!TREE_REF.test(k) && !MEMBER_ID.test(k)) { problems.push('"' + cleanText(k, 20) + '" is not a tree id or a roster id; ignored'); continue; }
    const t = isPlainObject(h) && str(h.text) && h.text.length <= LIMITS.historia ? cleanBlock(h.text, LIMITS.historia) : '';
    if (!t) { problems.push(k + ': the text is empty, not text or longer than ' + LIMITS.historia + ' characters; ignored'); continue; }
    if (historias.size >= LIMITS.historias) { problems.push('more than ' + LIMITS.historias + '; the rest ignored'); break; }
    // only a clear "draft": false is published: anything else stays with the admins
    historias.set(k, { text: t, draft: h.draft !== false, by: str(h.by) && MEMBER_ID.test(h.by) ? h.by : null, at: str(h.at) ? cleanText(h.at, 40) : null });
  }
  return { historias, problems };
}
function historiasStore(dataDir, say) {
  const file = path.join(dataDir, '_recuerdos', 'historias.json');
  const histDir = path.join(dataDir, '_recuerdos', 'history', '_historias');
  let cache = null;   // { mtimeMs, size, historias }
  function get() {
    let st;
    try { st = fs.statSync(file); } catch { cache = null; return new Map(); }
    if (!cache || cache.mtimeMs !== st.mtimeMs || cache.size !== st.size) {
      const d = readJson(file);
      const r = d === null ? { historias: new Map(), problems: ['not readable JSON'] } : checkHistorias(d);
      for (const p of r.problems) say('historias.json: ' + p);
      cache = { mtimeMs: st.mtimeMs, size: st.size, historias: r.historias };
    }
    return cache.historias;
  }
  /** Set (h) or remove (null) one person's; `drop`: the same person's other keys. Throws when it cannot be written. */
  function set(id, h, drop) {
    const d = readJson(file);
    if (d === null && fs.existsSync(file)) throw new Error('historias.json does not read');   // never written over
    const cur = isPlainObject(d) && isPlainObject(d.historias) ? d.historias : {};
    const out = {};
    for (const [k, v] of Object.entries(cur)) if (k !== id && !(drop || []).includes(k)) out[k] = v;
    if (h) out[id] = h;
    writeWithHistory(file, histDir, Object.assign({}, isPlainObject(d) ? d : {}, { v: 1, historias: out }));
    cache = null;
  }
  return { get, set };
}

/** dichos.json: get() the checked dichos (read again when the file changes), raw(), write(data). */
function dichosStore(dataDir, say) {
  const file = path.join(dataDir, '_recuerdos', 'dichos.json');
  const histDir = path.join(dataDir, '_recuerdos', 'history', '_dichos');
  let cache = null;   // { mtimeMs, size, dichos }
  function get() {
    let st;
    try { st = fs.statSync(file); } catch { cache = null; return []; }
    if (!cache || cache.mtimeMs !== st.mtimeMs || cache.size !== st.size) {
      const d = readJson(file);
      const r = d === null ? { dichos: [], problems: ['not readable JSON'] } : normalizeDichos(d);
      for (const p of r.problems) say('dichos.json: ' + p);
      cache = { mtimeMs: st.mtimeMs, size: st.size, dichos: r.dichos };
    }
    return cache.dichos;
  }
  /** The file as it is (its list, every entry as written), or an empty one. */
  function raw() {
    const d = readJson(file);
    return isPlainObject(d) && Array.isArray(d.dichos) ? d : { v: 1, dichos: [] };
  }
  function write(data) { writeWithHistory(file, histDir, data); cache = null; }
  return { get, raw, write, file, histDir };
}

// ---------------------------------------------------------------
// The map: DATA_DIR/_recuerdos/lugares.json
// ---------------------------------------------------------------
/** A spot's coordinates, checked: a number in range (rounded to 5 decimals, about a metre), else null. */
function coord(v, max) { return typeof v === 'number' && isFinite(v) && Math.abs(v) <= max ? Math.round(v * 1e5) / 1e5 + 0 : null; }
/** A spot, checked: { spot: { id, name, lat, lng } } or { error }. strict: a name too long is an error (else cut). */
function checkSpot(e, strict) {
  if (!isPlainObject(e)) return { error: 'not an object' };
  if (!str(e.id) || !SPOT_ID.test(e.id)) return { error: 'a bad id (1-40 of a-z, 0-9, -; not starting with -)' };
  if (e.name !== undefined && e.name !== null && !str(e.name)) return { error: 'the name is text' };
  let name = cleanText(e.name, 1000);
  if (!name) return { error: 'no name' };
  let problem = null;
  if (name.length > LIMITS.spotName) {
    if (strict) return { error: 'the name is at most ' + LIMITS.spotName + ' characters' };
    name = name.slice(0, LIMITS.spotName).trim(); problem = 'its name is cut at ' + LIMITS.spotName + ' characters';
  }
  const lat = coord(e.lat, 90), lng = coord(e.lng, 180);
  if (lat === null) return { error: 'lat is not a latitude (a number, -90 to 90)' };
  if (lng === null) return { error: 'lng is not a longitude (a number, -180 to 180)' };
  return { spot: { id: e.id, name, lat, lng }, problem };
}
/**
 * lugares.json, checked (exported: check a file before loading it by hand):
 *   normalizeLugares(data) -> { v: 1, spots: [{ id, name, lat, lng }], places: { <place text>: [spot ids] }, problems: [text] }
 * Never throws. A bad spot is left out (its problem said), an id used twice keeps the first, only
 * the first LIMITS.spots are read; a place's text is cleaned as the site cleans a moment's place
 * (control characters gone, spaces tidied) and must then be 1-100 characters; its spots are a list
 * of spot ids (one id as text counts too), the unknown ones left out, each once, at most 20; a
 * place left with none is left out, and so is a text already there; at most LIMITS.places.
 * `places` has no prototype (a place called "constructor" is just a place).
 */
function normalizeLugares(d) {
  const spots = [], places = Object.create(null), problems = [];
  const out = () => ({ v: 1, spots, places, problems });
  if (!isPlainObject(d)) { problems.push('not a JSON object'); return out(); }
  if (d.v !== undefined && d.v !== 1) { problems.push('format v' + cleanText(d.v, 10) + ' is not read (v 1 is)'); return out(); }
  if (d.spots !== undefined && !Array.isArray(d.spots)) problems.push('spots is not a list; no spots read');
  const ids = new Set();
  (Array.isArray(d.spots) ? d.spots : []).forEach((e, i) => {
    const where = 'spot ' + (i + 1) + (isPlainObject(e) && str(e.id) ? ' (' + cleanText(e.id, 50) + ')' : '');
    if (spots.length >= LIMITS.spots) { if (spots.length === LIMITS.spots && i === LIMITS.spots) problems.push('more than ' + LIMITS.spots + ' spots; the rest left out'); return; }
    const c = checkSpot(e, false);
    if (c.error) { problems.push(where + ': ' + c.error + '; left out'); return; }
    if (ids.has(c.spot.id)) { problems.push(where + ': its id is used twice; left out'); return; }
    if (c.problem) problems.push(where + ': ' + c.problem);
    ids.add(c.spot.id);
    spots.push(c.spot);
  });
  if (d.places !== undefined && !isPlainObject(d.places)) problems.push('places is not an object; no places read');
  let n = 0;
  for (const [k, v] of Object.entries(isPlainObject(d.places) ? d.places : {})) {
    const text = cleanText(k, 1000), where = 'place "' + cleanText(k, 40) + '"';
    if (!text || text.length > LIMITS.placeText) { problems.push(where + ': empty or longer than ' + LIMITS.placeText + ' characters; left out'); continue; }
    if (Object.prototype.hasOwnProperty.call(places, text)) { problems.push(where + ': already there (the same text once cleaned); left out'); continue; }
    if (n >= LIMITS.places) { problems.push('more than ' + LIMITS.places + ' places; the rest left out'); break; }
    const list = str(v) ? [v] : Array.isArray(v) ? v : null;
    if (!list) { problems.push(where + ': not a list of spot ids; left out'); continue; }
    const got = [];
    for (const id of list) {
      if (!str(id) || !ids.has(id)) { problems.push(where + ': spot ' + cleanText(id, 50) + ' is not there; left out of it'); continue; }
      if (got.includes(id)) continue;
      if (got.length >= LIMITS.placeSpots) { problems.push(where + ': more than ' + LIMITS.placeSpots + ' spots; the rest left out'); break; }
      got.push(id);
    }
    if (!got.length) { problems.push(where + ': no spot; left out'); continue; }
    places[text] = got;
    n++;
  }
  return out();
}
/** A memory's place text -> the ids of its spots ([] when the table does not have it). */
function lookupSpots(place, lug) {
  const t = cleanText(place, 1000);
  if (!t || !lug || !lug.places || !Object.prototype.hasOwnProperty.call(lug.places, t)) return [];
  return lug.places[t].slice();
}
/** A new spot's id from its name ("Caleta Ñandú" -> "caleta-nandu"; "-2", "-3"… when taken). */
function spotId(name, taken) {
  const base = R.fold(name).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 34).replace(/-+$/, '') || 'lugar';
  let id = base, i = 2;
  while (taken.has(id)) id = base + '-' + (i++);
  return id;
}
/** lugares.json: get() the checked table (read again when the file changes), raw(), write(data). */
function lugaresStore(dataDir, say) {
  const file = path.join(dataDir, '_recuerdos', 'lugares.json');
  const histDir = path.join(dataDir, '_recuerdos', 'history', '_lugares');
  let cache = null;   // { mtimeMs, size, lug }
  const none = () => ({ v: 1, spots: [], places: Object.create(null), problems: [] });
  function get() {
    let st;
    try { st = fs.statSync(file); } catch { cache = null; return none(); }
    if (!cache || cache.mtimeMs !== st.mtimeMs || cache.size !== st.size) {
      const d = readJson(file);
      const r = d === null ? Object.assign(none(), { problems: ['not readable JSON'] }) : normalizeLugares(d);
      for (const p of r.problems) say('lugares.json: ' + p);
      cache = { mtimeMs: st.mtimeMs, size: st.size, lug: r };
    }
    return cache.lug;
  }
  /** The file's other keys (kept when it is written). */
  function raw() { const d = readJson(file); return isPlainObject(d) ? d : {}; }
  function write(data) { writeWithHistory(file, histDir, data); cache = null; }
  return { get, raw, write, file, histDir };
}

// ---------------------------------------------------------------
// "Colecciones": DATA_DIR/_recuerdos/colecciones.json (an admin's touches to the themes)
// ---------------------------------------------------------------
/**
 * colecciones.json, checked (exported: check a file before loading it by hand):
 *   normalizeColecciones(data) -> { v: 1, temas: { <folded tag>: { name?, hidden?, cover?, order? } }, problems: [text] }
 * Never throws. A theme's key is the tag as the page folds it (lower case, no accents, spaces
 * tidied: "Cumpleaños" is "cumpleanos"); two keys that fold the same keep the first. name: text,
 * cleaned, 1-40 characters (longer: cut); hidden: true to leave the theme out (anything else is
 * not hidden); cover: a memory's id ('v-<segment id>', 'a-<album id>', 'r-<recording id>'; used
 * when that memory is in the theme); order: a whole number -999..999 (themes with one come first,
 * smaller first). A bad field is left out with its reason; a theme left with nothing is left out;
 * at most LIMITS.temas. `temas` has no prototype.
 */
function normalizeColecciones(d) {
  const temas = Object.create(null), problems = [];
  const out = () => ({ v: 1, temas, problems });
  if (!isPlainObject(d)) { problems.push('not a JSON object'); return out(); }
  if (d.v !== undefined && d.v !== 1) { problems.push('format v' + cleanText(d.v, 10) + ' is not read (v 1 is)'); return out(); }
  if (d.temas === undefined) return out();
  if (!isPlainObject(d.temas)) { problems.push('temas is not an object; nothing read'); return out(); }
  let n = 0;
  for (const [k, v] of Object.entries(d.temas)) {
    const key = R.fold(cleanText(k, 200)), where = 'tema "' + cleanText(k, 40) + '"';
    if (!key || key.length > LIMITS.tag) { problems.push(where + ': empty or longer than ' + LIMITS.tag + ' characters; left out'); continue; }
    if (Object.prototype.hasOwnProperty.call(temas, key)) { problems.push(where + ': already there (the same tag once folded); left out'); continue; }
    if (n >= LIMITS.temas) { problems.push('more than ' + LIMITS.temas + ' temas; the rest left out'); break; }
    if (!isPlainObject(v)) { problems.push(where + ': not an object; left out'); continue; }
    const t = {};
    if (v.name !== undefined && v.name !== null) {
      const name = str(v.name) ? cleanText(v.name, 1000) : '';
      if (!name) problems.push(where + ': name is not text (or empty); ignored');
      else {
        if (name.length > LIMITS.temaName) problems.push(where + ': its name is cut at ' + LIMITS.temaName + ' characters');
        t.name = name.slice(0, LIMITS.temaName).trim();
      }
    }
    if (v.hidden !== undefined && v.hidden !== null) {
      if (v.hidden === true) t.hidden = true;
      else if (v.hidden !== false) problems.push(where + ': hidden is true or false; ignored');
    }
    if (v.cover !== undefined && v.cover !== null) {
      if (str(v.cover) && R.MEMORY_ID.test(v.cover)) t.cover = v.cover;
      else problems.push(where + ': cover is not a memory id (v-<segment id>, a-<album id>, r-<recording id>); ignored');
    }
    if (v.order !== undefined && v.order !== null) {
      if (typeof v.order === 'number' && Number.isInteger(v.order) && Math.abs(v.order) <= 999) t.order = v.order;
      else problems.push(where + ': order is a whole number from -999 to 999; ignored');
    }
    if (!Object.keys(t).length) { problems.push(where + ': nothing to use; left out'); continue; }
    temas[key] = t;
    n++;
  }
  return out();
}
/** colecciones.json: get() the checked file (read again when it changes; none: no touches). */
function coleccionesStore(dataDir, say) {
  const file = path.join(dataDir, '_recuerdos', 'colecciones.json');
  let cache = null;   // { mtimeMs, size, col }
  const none = () => ({ v: 1, temas: Object.create(null), problems: [] });
  function get() {
    let st;
    try { st = fs.statSync(file); } catch { cache = null; return none(); }
    if (!cache || cache.mtimeMs !== st.mtimeMs || cache.size !== st.size) {
      const d = readJson(file);
      const r = d === null ? Object.assign(none(), { problems: ['not readable JSON'] }) : normalizeColecciones(d);
      for (const p of r.problems) say('colecciones.json: ' + p);
      cache = { mtimeMs: st.mtimeMs, size: st.size, col: r };
    }
    return cache.col;
  }
  return { get, file };
}

// ---------------------------------------------------------------
// "Las casas": DATA_DIR/_recuerdos/casas.json, the houses the family lived in (written by hand)
// ---------------------------------------------------------------
const CASA_ID = /^[a-z0-9][a-z0-9-]{0,39}$/, CASA_FILE = /^[a-f0-9]{32}$/;
/**
 * casas.json, checked (exported: check a file before loading it by hand):
 *   { v: 1, casas: [ { id, name, place?, years?, text, photos?: [ { id, th?, t? } ] } ] }
 * in the order shown. text: paragraphs split by a blank line; [words](v-<moment>) links a memory,
 * as in "Su historia". A photo is one of the tree's files (/api/files/arbol/<id>). A bad entry is
 * left out with its reason. Returns { casas, problems }.
 */
function normalizeCasas(d) {
  const problems = [], casas = [], seen = new Set();
  if (!isPlainObject(d) || (d.v !== undefined && d.v !== 1) || !Array.isArray(d.casas)) return { casas, problems: ['not { v: 1, casas: [...] }'] };
  d.casas.slice(0, 40).forEach((c, i) => {
    const at = 'casa ' + (isPlainObject(c) && str(c.id) ? '"' + c.id.slice(0, 40) + '"' : i + 1);
    if (!isPlainObject(c) || !str(c.id) || !CASA_ID.test(c.id)) { problems.push(at + ': no good id; left out'); return; }
    if (seen.has(c.id)) { problems.push(at + ': already there; left out'); return; }
    const name = cleanText(c.name, 80), text = str(c.text) ? cleanBlock(c.text, 4000) : '';
    if (!name || !text) { problems.push(at + ': needs a name and a text; left out'); return; }
    if (c.text.length > 4000) problems.push(at + ': its text is cut at 4000 characters');
    seen.add(c.id);
    const out = { id: c.id, name, text, photos: [] };
    const place = cleanText(c.place, 120), years = cleanText(c.years, 40);
    if (place) out.place = place;
    if (years) out.years = years;
    for (const p of Array.isArray(c.photos) ? c.photos.slice(0, 24) : []) {
      if (!isPlainObject(p) || !str(p.id) || !CASA_FILE.test(p.id)) { problems.push(at + ': a photo with no good id; left out'); continue; }
      const f = { id: p.id, t: cleanText(p.t, 160) || '' };
      if (str(p.th) && CASA_FILE.test(p.th)) f.th = p.th;
      out.photos.push(f);
    }
    casas.push(out);
  });
  if (d.casas.length > 40) problems.push('more than 40 casas; the rest left out');
  return { casas, problems };
}
/** casas.json: get() the checked list (read again when it changes; none: an empty list). */
function casasStore(dataDir, say) {
  const file = path.join(dataDir, '_recuerdos', 'casas.json');
  let cache = null;
  return { get() {
    let st;
    try { st = fs.statSync(file); } catch { cache = null; return []; }
    if (!cache || cache.mtimeMs !== st.mtimeMs || cache.size !== st.size) {
      const r = normalizeCasas(readJson(file));
      for (const p of r.problems) say('casas.json: ' + p);
      cache = { mtimeMs: st.mtimeMs, size: st.size, casas: r.casas };
    }
    return cache.casas;
  } };
}

// ---------------------------------------------------------------
// Suggestions: one small file each, open or archived
// ---------------------------------------------------------------
/** A suggestion file, checked: { v, id, memory, kind, payload, by, at, status, doneBy?, doneAt? } or null. */
function cleanSuggestion(d) {
  if (!isPlainObject(d) || !str(d.id) || !SUGGESTION_ID.test(d.id)) return null;
  if (d.kind === 'historia' ? !str(d.person) || !R.PERSON_KEY.test(d.person) : !str(d.memory) || !R.MEMORY_ID.test(d.memory)) return null;
  if (!SUGGESTION_KINDS.includes(d.kind) || !isPlainObject(d.payload) || !str(d.by) || !MEMBER_ID.test(d.by) || !str(d.at)) return null;
  return d;
}
function suggestionStore(dataDir) {
  const dir = path.join(dataDir, '_recuerdos', 'suggestions');
  const arch = path.join(dir, 'archive');
  const FILE = /^([a-f0-9]{16})\.json$/;
  function list(d) {
    let names = [];
    try { names = fs.readdirSync(d); } catch { return []; }
    return names.map(f => FILE.exec(f)).filter(Boolean).map(m => cleanSuggestion(readJson(path.join(d, m[0])))).filter(Boolean);
  }
  function put(d, rec) {
    fs.mkdirSync(d, { recursive: true, mode: 0o700 });
    const f = path.join(d, rec.id + '.json'), tmp = f + '.' + process.pid + '.' + crypto.randomBytes(3).toString('hex') + '.part';
    fs.writeFileSync(tmp, JSON.stringify(rec, null, 1), { mode: 0o600 });
    fs.renameSync(tmp, f);
  }
  function get(id) { return SUGGESTION_ID.test(id || '') ? cleanSuggestion(readJson(path.join(dir, id + '.json'))) : null; }
  function exists(id) { return fs.existsSync(path.join(dir, id + '.json')) || fs.existsSync(path.join(arch, id + '.json')); }
  /** Approved or dismissed: into the archive, out of the queue. */
  function close(rec) { put(arch, rec); try { fs.unlinkSync(path.join(dir, rec.id + '.json')); } catch {} }
  return { open: () => list(dir), archived: () => list(arch), get, exists, add: (rec) => put(dir, rec), update: (rec) => put(dir, rec), close };
}

// ---------------------------------------------------------------
// "Lo que recuerda la familia": the family's own notes under a memory
// ---------------------------------------------------------------
/**
 * One memory's notes file, checked: { notas, problems }. memoryId: the memory the file is
 * for (its file name); a note of another memory, a bad id, an id already used, an empty text,
 * an author that is not a roster id or a date that is not one is left out (a problem said for
 * each); a text longer than LIMITS.notaText is cut; a bad t is dropped (the note kept);
 * hidden is true or absent. At most LIMITS.notasPer; oldest first. Never throws.
 */
function normalizeNotas(d, memoryId) {
  const problems = [], notas = [], seen = new Set();
  if (!isPlainObject(d) || !Array.isArray(d.notas)) return { notas, problems: ['not a notes file ({ v: 1, notas: [ … ] }); nothing read'] };
  if (!str(memoryId) || !R.MEMORY_ID.test(memoryId)) return { notas, problems: ['not a memory id; nothing read'] };
  const isDate = (v) => str(v) && v.length <= 40 && isFinite(Date.parse(v));
  let over = false;
  d.notas.forEach((e, i) => {
    const where = 'nota ' + (i + 1) + (isPlainObject(e) && str(e.id) ? ' (' + cleanText(e.id, 20) + ')' : '');
    if (notas.length >= LIMITS.notasPer) { if (!over) { over = true; problems.push('more than ' + LIMITS.notasPer + ' notes; the rest left out'); } return; }
    if (!isPlainObject(e)) { problems.push(where + ': not an object; left out'); return; }
    if (!str(e.id) || !NOTA_ID.test(e.id)) { problems.push(where + ': a bad id; left out'); return; }
    if (seen.has(e.id)) { problems.push(where + ': its id is used already; left out'); return; }
    if (e.memory !== undefined && e.memory !== memoryId) { problems.push(where + ': of another memory; left out'); return; }
    const a = e.author;
    if (!isPlainObject(a) || !str(a.id) || !MEMBER_ID.test(a.id)) { problems.push(where + ': no author; left out'); return; }
    if (!isDate(e.createdAt)) { problems.push(where + ': no date; left out'); return; }
    let text = str(e.text) ? cleanBlock(e.text, LIMITS.notaText + 1) : '';
    if (!text) { problems.push(where + ': no text; left out'); return; }
    if (text.length > LIMITS.notaText) { text = text.slice(0, LIMITS.notaText).trim(); problems.push(where + ': its text is cut at ' + LIMITS.notaText + ' characters'); }
    const n = {
      id: e.id, memory: memoryId, text,
      author: { id: a.id, name: cleanText(a.name, LIMITS.person) },
      createdAt: new Date(Date.parse(e.createdAt)).toISOString(),
      updatedAt: isDate(e.updatedAt) ? new Date(Date.parse(e.updatedAt)).toISOString() : null
    };
    if (e.t !== undefined && e.t !== null) {
      const t = seconds(e.t);
      if (t === null) problems.push(where + ': t is not a time in the clip; ignored');
      else n.t = t;
    }
    if (e.hidden === true) {
      n.hidden = true;
      if (str(e.hiddenBy) && MEMBER_ID.test(e.hiddenBy)) n.hiddenBy = e.hiddenBy;
      if (isDate(e.hiddenAt)) n.hiddenAt = new Date(Date.parse(e.hiddenAt)).toISOString();
    } else if (e.hidden !== undefined && e.hidden !== false) problems.push(where + ': hidden is not true or false; ignored');
    seen.add(e.id);
    notas.push(n);
  });
  notas.sort((x, y) => (x.createdAt < y.createdAt ? -1 : x.createdAt > y.createdAt ? 1 : 0));
  return { notas, problems };
}
/** The notes files: DATA_DIR/_recuerdos/notas/<memory id>.json, read again when one changes. */
function notasStore(dataDir, say) {
  const dir = path.join(dataDir, '_recuerdos', 'notas');
  const histRoot = path.join(dataDir, '_recuerdos', 'history', '_notas');
  const cache = new Map();   // memory id -> { mtimeMs, size, notas }
  function fileOf(id) { return path.join(dir, id + '.json'); }
  function get(id) {
    if (!R.MEMORY_ID.test(id || '')) return [];
    let st;
    try { st = fs.statSync(fileOf(id)); } catch { cache.delete(id); return []; }
    if (!st.isFile()) return [];
    let c = cache.get(id);
    if (!c || c.mtimeMs !== st.mtimeMs || c.size !== st.size) {
      const d = readJson(fileOf(id));
      const r = d === null ? { notas: [], problems: ['not readable JSON'] } : normalizeNotas(d, id);
      for (const p of r.problems) say('notas/' + id + '.json: ' + p);
      c = { mtimeMs: st.mtimeMs, size: st.size, notas: r.notas };
      cache.set(id, c);
    }
    return c.notas;
  }
  /** Every memory's notes: Map(memory id -> notes), only files whose name is a memory id. */
  function all() {
    let names = [];
    try { names = fs.readdirSync(dir); } catch { cache.clear(); return new Map(); }
    const out = new Map();
    for (const f of names) {
      if (!f.endsWith('.json')) continue;
      const id = f.slice(0, -5);
      if (!R.MEMORY_ID.test(id)) continue;
      const list = get(id);
      if (list.length) out.set(id, list);
    }
    for (const k of [...cache.keys()]) if (!out.has(k)) { try { fs.statSync(fileOf(k)); } catch { cache.delete(k); } }
    return out;
  }
  /** Write a memory's notes whole (the file it replaces kept first in history/_notas/<memory id>/). Throws on failure. */
  function write(id, notas) {
    if (!R.MEMORY_ID.test(id || '')) throw new Error('bad memory id');
    writeWithHistory(fileOf(id), path.join(histRoot, id), { v: 1, memory: id, notas });
    cache.delete(id);
  }
  return { get, all, write, dir, histRoot };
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
  // "Descargar" (?descargar=1): saved instead of shown; the page's download attribute gives the name
  res.setHeader('Content-Disposition', /[?&]descargar=1(&|$)/.test(req.url || '') ? 'attachment' : 'inline');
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
// Círculos: what a limited person may ask here (vps/family-circulos.js)
// ---------------------------------------------------------------
/**
 * Every route of the handler below, by its first segment after /api/family/recuerdos ('' is
 * the list itself), and what a limited person may do there: null, not there for them (a 404);
 * else the methods and path lengths allowed, each answer filtered to their memories in the
 * handler. A route that is not in this table is refused to them too (default-deny), and
 * tests/unit/family-circulos-server.spec.js fails while a route of the handler is missing here.
 */
const LIMITED_ROUTES = {
  '': { methods: ['GET'], n: [0], what: 'the list: their memories, people (cumples, first), dichos, spots, themes and notes; no tape link to Google Photos, no song link' },
  today: { methods: ['GET'], n: [1], what: '"Un día como hoy" from their memories' },
  clip: { methods: ['GET', 'HEAD'], n: [2], what: 'a clip of a moment they see (Range too); any other: 404' },
  poster: { methods: ['GET', 'HEAD'], n: [2], what: 'a picture of a moment they see; any other: 404' },
  voz: { methods: ['GET', 'HEAD'], n: [2], what: 'the audio of a dicho of a moment they see; any other: 404' },
  counts: { methods: ['GET'], n: [1], what: 'how many of their memories each tree person has' },
  find: { methods: ['GET'], n: [1], what: 'people by name in the tree (not the roster)' },
  dicho: { methods: ['GET'], n: [1], what: 'search by what is said, in their moments only' },
  notas: { methods: ['GET', 'POST', 'PUT', 'DELETE'], n: [2, 3], what: 'the notes of a memory they see; their own to write' },
  suggestions: { methods: ['POST'], n: [1], what: '"¿Sabes quién es?" / "Corregir un dato" on a memory they see, or on the "Su historia" of someone in their circles' },
  historias: { methods: ['GET'], n: [2], what: 'the "Su historia" of someone in their circles; any other: 404' },
  moments: null, dichos: null, lugares: null, names: null   // an admin's editors
};

// ---------------------------------------------------------------
// The handler
// ---------------------------------------------------------------
/**
 * deps: { dataDir, send, readJsonBody, log, now?, roster: () => [{ id, name, nick?, treeId? }],
 *         enabled: (appId) => bool, person?: (treeId) => the tree's { name, short, by, dy } | null,
 *         searchTree?: (text, limit) => [{ id, name, by, dy }],
 *         addAlbumMember?: (albumId, memberId, byId) => { ok } | { status, error },
 *         onSuggest?: (req, me, memoryId) => void (for Actividad),
 *         onNote?: (req, me, memoryId) => void (a family note written: for Actividad) }
 */
function create(deps) {
  const send = deps.send, log = deps.log || (() => {});
  const readJsonBody = deps.readJsonBody;
  const now = deps.now || (() => new Date());
  const dataDir = deps.dataDir;
  const thisYear = () => Number(N.localDay(TZ, now()).slice(0, 4));
  const tapes = tapeStore(dataDir, log, thisYear);
  const suggestions = suggestionStore(dataDir);
  const notas = notasStore(dataDir, tapes.say);
  const names = namesStore(dataDir, tapes.say);
  const historias = historiasStore(dataDir, tapes.say);
  const dichos = dichosStore(dataDir, tapes.say);
  const lugares = lugaresStore(dataDir, tapes.say);
  const colecciones = coleccionesStore(dataDir, tapes.say);
  const casas = casasStore(dataDir, tapes.say);
  const transcripts = DICHO.store(dataDir, tapes.say);
  const dichoAllowed = DICHO.limiter(now, 40, 60 * 1000);   // searches a person may make a minute
  const clipsDir = path.join(dataDir, '_recuerdos', 'clips');
  const postersDir = path.join(dataDir, '_recuerdos', 'posters');
  const vocesDir = path.join(dataDir, '_recuerdos', 'voces');
  const albumsDir = path.join(dataDir, '_albumes', 'albums');
  const coversDir = path.join(dataDir, '_albumes', 'covers');
  const songsDir = path.join(dataDir, '_cancionero', 'songs');
  const person = deps.person || (() => null);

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
  /**
   * Which dichos have their own audio, cut for which stretch: one look at the folder a request,
   * then (id, t0, t1) -> 'ok' (the file, and its sidecar <id>.json says it was cut for t0-t1),
   * 'stale' (a file, but cut for another stretch, or no sidecar) or null (no file).
   */
  const sidecars = new Map();   // name -> { mtimeMs, size, cut: { t0, t1 } | null }
  function vocesHas() {
    let names = [];
    try { names = fs.readdirSync(vocesDir); } catch { return () => null; }
    const have = new Set(names.filter(f => VOZ.test(f) || VOZ_CUT.test(f)));
    for (const k of [...sidecars.keys()]) if (!have.has(k)) sidecars.delete(k);
    return (id, t0, t1) => {
      if (!have.has(id + '.m4a')) return null;
      const cut = have.has(id + '.json') ? sidecarOf(id + '.json') : null;
      return cut && Math.abs(cut.t0 - t0) < 0.05 && Math.abs(cut.t1 - t1) < 0.05 ? 'ok' : 'stale';
    };
  }
  function sidecarOf(name) {
    let st;
    try { st = fs.statSync(path.join(vocesDir, name)); } catch { return null; }
    const c = sidecars.get(name);
    if (c && c.mtimeMs === st.mtimeMs && c.size === st.size) return c.cut;
    const cut = checkVozCut(readJson(path.join(vocesDir, name)));
    sidecars.set(name, { mtimeMs: st.mtimeMs, size: st.size, cut });
    return cut;
  }
  function context() { return peopleContext(deps.roster(), person, tapes.say, names.get()); }
  const quiet = () => {};
  // all: every store whether its app is on or not (for Actividad's titles).
  // only: a Set of the memory ids a limited person sees (vps/family-circulos.js): the memories are
  // built from those alone, so a tape's "1 de 3", its neighbours, the counts, the people, the
  // birthdays and the dichos never come from a moment they do not see. videos: the tapes alone
  // (enough to say which moments are seen; no albums or songs read).
  function build(all, only, videos) {
    const on = (id) => all || deps.enabled(id);
    const keep = (id) => !only || only.has(id);
    let sl = !videos && on('cancionero') ? songs() : [];
    let tl = tapes.all();
    if (only) {
      tl = tl.map(t => { const segs = t.segments.filter(s => keep('v-' + s.id)); return segs.length === t.segments.length ? t : Object.assign({}, t, { segments: segs }); }).filter(t => t.segments.length);
      sl = sl.map(x => Object.assign({}, x, { recordings: (x.recordings || []).filter(r => keep('r-' + r.id)) })).filter(x => x.recordings.length);
    }
    return buildAll({
      tapes: tl,
      albums: !videos && on('albumes') ? albums().filter(a => keep('a-' + a.id)) : [],
      songs: sl,
      roster: deps.roster(),
      // a limited build is a slice of the full one: its problems are logged by the full one
      person, say: only ? quiet : tapes.say, names: names.get(),
      hasPoster: (name) => isFile(path.join(postersDir, name)),
      hasCover: coverOf,
      dichos: dichos.get(),
      hasVoz: vocesHas(),
      lugares: lugares.get(),
      songTitles: new Map(sl.map(x => [x.id, x.title]))
    });
  }
  /** The tree ids tagged in a memory for sure (not "por confirmar"): what a circle's people match. */
  function treesOf(m) { return m.people.filter(p => p.key && p.key.startsWith('t:') && !p.unsure).map(p => p.key.slice(2)); }
  /** The ids of the memories a limited person sees (me.scope), from the whole set; videos: moments only. */
  function visibleIds(scope, videos) {
    const out = new Set();
    for (const m of build(false, null, videos).memories) if (scope.sees(m.id, treesOf(m))) out.add(m.id);
    return out;
  }
  /** The memories as this person may see them: everything, or (a limited person) their slice. */
  function view(me) { return me && me.scope ? build(false, visibleIds(me.scope)) : build(false); }
  function memories(all, me) { return me && me.scope ? view(me).memories : build(all).memories; }
  /** A memory as a limited person gets it: no link to the whole tape in Google Photos, no link to Canciones. */
  function limitedMemory(m) {
    if (m.kind === 'video' && m.open && m.open.google) return Object.assign({}, m, { open: Object.assign({}, m.open, { google: null }) });
    if (m.kind === 'recording' && m.open && m.open.href) { const o = Object.assign({}, m.open); delete o.href; return Object.assign({}, m, { open: o }); }
    return m;
  }
  /** A clip or a poster: is it one of a moment this limited person sees? */
  function segFile(me, kind, name) {
    const seen = visibleIds(me.scope, true);
    for (const t of tapes.all()) for (const s of t.segments) if ((kind === 'clip' ? s.clip : s.poster) === name && seen.has('v-' + s.id)) return true;
    return false;
  }
  /** A dicho's audio (voces/<id>.m4a): is its moment one this limited person sees? */
  function vozSeen(me, name) {
    const d = dichos.get().find(x => x.id + '.m4a' === name);
    return !!d && visibleIds(me.scope, true).has('v-' + d.seg);
  }
  /**
   * "Su historia" of the people in a build, by their key (t:I6): the published ones, and the
   * drafts for an admin. A limited person: only of the people of their circles, and a link to a
   * memory they do not see is just its words.
   */
  /** persons, and everyone else with a story: an ancestor who is in no memory has a page too. */
  function withStories(persons) {
    const out = Object.assign({}, persons), ctx = context();
    for (const k of historias.get().keys()) {
      const v = TREE_REF.test(k) ? ctx.ofTree(k) : ctx.ofMember(k);
      if (v && !out[v.key] && !(v.guest && !v.tree)) out[v.key] = storyPerson(v);
    }
    return out;
  }
  function storyPerson(v) {
    const o = { name: v.name, full: v.full, by: v.by, dy: v.dy, tree: v.tree, member: v.member };
    if (v.nick) o.nick = true;
    if (v.named) o.named = v.named;
    return o;
  }
  /** b.persons for the page: with the people of the stories this person reads (never of one they do not). */
  function personsFor(b, stories) {
    const all = withStories(b.persons), out = Object.assign({}, b.persons);
    for (const k of Object.keys(stories)) if (!out[k]) out[k] = all[k];
    return out;
  }
  function historiasFor(me, b) {
    const all = historias.get(), out = {};
    if (!all.size) return out;
    const ids = me.scope ? new Set(b.memories.map(m => m.id)) : null;
    for (const [k, p] of Object.entries(withStories(b.persons))) {
      const h = (p.tree && all.get(p.tree)) || (p.member && all.get(p.member)) || null;
      if (!h || (h.draft && !me.isAdmin)) continue;
      if (me.scope && !(p.tree && (me.scope.circles || []).some(c => c.people.has(p.tree)))) continue;
      const text = ids ? h.text.replace(HIST_LINK, (all0, words, id) => ids.has(id) ? all0 : words) : h.text;
      out[k] = h.draft ? { text, draft: true } : { text };
    }
    return out;
  }
  /** The themes' touches (colecciones.json); for a limited person (list: their memories) only their themes, a cover only of theirs. */
  function colTemas(list) {
    const temas = Object.fromEntries(Object.entries(colecciones.get().temas));
    if (!list) return temas;
    const tags = new Set(), ids = new Set();
    for (const m of list) { ids.add(m.id); for (const t of m.tags || []) tags.add(R.fold(t)); }
    const out = {};
    for (const k of Object.keys(temas)) {
      if (!tags.has(k)) continue;
      const t = Object.assign({}, temas[k]);
      if (t.cover && !ids.has(t.cover)) delete t.cover;
      out[k] = t;
    }
    return out;
  }
  /** An album's cover (/api/family/albumes/covers/<id>): may this person have it? Everyone with full access; a limited person, the covers of their albums. */
  function coverAllowed(me, coverId) {
    if (!me || !me.scope) return true;
    const url = '/api/family/albumes/covers/' + coverId;
    return view(me).memories.some(m => m.kind === 'album' && m.cover === url);
  }
  /** The roster ids of who wrote the notes this person reads (their memories'): names they need. */
  function noteAuthors(me) {
    const ids = new Set(view(me).memories.map(m => m.id)), out = new Set();
    for (const [id, ns] of notas.all()) if (ids.has(id)) for (const x of ns) if (!x.hidden) out.add(x.author.id);
    return out;
  }
  /**
   * An admin's "Qué ve este círculo": for each circle entry (vps/family-circulos.js entryOf), the
   * memories it has, or has taken out, with why: by hand, an album put in, or the names of its
   * people tagged in it. Every memory of the stores that are on, newest first.
   * Returns Map(circle id -> [{ id, kind, title, date, cover, hand, album, people: [names], excluded, in }]).
   */
  function circleReport(entries) {
    const list = build(false).memories, out = new Map();
    for (const c of entries) {
      const rows = [];
      for (const m of list) {
        const w = CIRC.why(c, m.id, treesOf(m));
        if (!w.hand && !w.album && !w.people.length && !w.excluded) continue;
        const names = w.people.map(t => { const p = m.people.find(x => x.key === 't:' + t); return p ? p.name : t; });
        rows.push({ id: m.id, kind: m.kind, title: m.title, date: m.date && m.date.label || '', cover: m.cover || null, hand: w.hand, album: w.album, people: names, excluded: w.excluded, in: w.in });
      }
      out.set(c.id, rows);
    }
    return out;
  }

  /** The groups a request turns on: ?aparte=<id>[,<id>] (known ids only). */
  function groupsOf(req) {
    const v = new URL(req.url || '/', 'http://family.invalid').searchParams.get('aparte');
    return R.groups(v === null ? '' : String(v).slice(0, 200));
  }
  /** The groups the memories are set apart in: [{ id, es, en, n }] (only those with a memory). */
  function groupCounts(list) {
    const n = {};
    for (const m of list) if (m.aparte) n[m.aparte] = (n[m.aparte] || 0) + 1;
    return Object.keys(R.APARTE).filter(id => n[id]).map(id => ({ id, es: R.APARTE[id].es, en: R.APARTE[id].en, n: n[id] }));
  }

  /**
   * The hub's "Un día como hoy"; on: the groups of moments set apart the person turned on;
   * date: the viewer's own day ('YYYY-MM-DD', the page sends it: the family is in two time
   * zones), else the family's (Santiago's). Gives { show: false } (no memory at all) or
   * { show, day, mode: 'day' | 'near' | 'month' | 'any', offset (-3..3, or null for month and
   * any), years, match / md (the day matched: day and near only; else null), more (the other
   * memories of this very day: day only, else 0), memory }.
   */
  function today(on, date, me) {
    const day = R.parseDay(date) ? date : N.localDay(TZ, now());
    const list = R.apart(memories(false, me), on || []);
    const pick = list.length ? R.pickToday(list, day) : null;
    if (!pick) return { show: false, day };
    const m = list.find(x => x.id === pick.id);
    return {
      show: true, day, mode: pick.mode, offset: pick.offset, years: pick.years,
      match: pick.day || null, md: pick.md || null, more: pick.mode === 'day' ? pick.count - 1 : 0,
      memory: { id: m.id, kind: m.kind, title: m.title, date: m.date, place: m.place, cover: m.cover, length: m.open.length || null }
    };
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
  /** A person's name from their key ('t:I1', 'm:p…'), for Actividad's person pages; null if not there. */
  function personName(key) {
    const m = /^([tm]):(.+)$/.exec(String(key || ''));
    if (!m || !R.PERSON_KEY.test(key)) return null;
    const info = context().resolve(m[1] === 't' ? { tree: m[2] } : { member: m[2] });
    return info && info.key === key ? info.full || info.name : null;
  }

  // ---- the tree and the roster, searched by name (for "¿Sabes quién es?" and the editor) ----
  // The tree is searched while Árbol is on (it is the family's to browse then), or by an admin.
  function find(q, me) {
    const fq = R.fold(q);
    if (!fq) return [];
    const ctx = context(), out = [], seen = new Set();
    const add = (info) => { if (info && !seen.has(info.key) && out.length < LIMITS.find) { seen.add(info.key); out.push(Object.assign({ key: info.key, name: info.name, full: info.full, by: info.by, dy: info.dy }, info.guest ? { guest: true } : {})); } };
    if (deps.searchTree && (deps.enabled('arbol') || me.isAdmin)) {
      for (const t of deps.searchTree(q, LIMITS.find) || []) if (t && TREE_REF.test(String(t.id))) add(ctx.ofTree(t.id));
    }
    // a nickname, or a member who is not in the tree, by their roster name (not for a limited
    // person: the roster is not theirs to search, see vps/family-site.js)
    if (!me.scope) for (const r of ctx.byId.values()) {
      if (out.length >= LIMITS.find) break;
      const words = fq.split(' ');
      const hay = R.fold((r.nick || '') + ' ' + (r.name || ''));
      if (words.every(w => hay.indexOf(w) >= 0)) add(ctx.ofMember(r.id));
    }
    // the family first, then the guests ("Invitados")
    return out.filter(x => !x.guest).concat(out.filter(x => x.guest));
  }

  // ---- suggestions ----
  const recent = { map: null };   // who -> times of their suggestions in the last day (from the files, then kept here)
  function recentOf(id) {
    const day = now().getTime() - 864e5;
    if (!recent.map) {
      recent.map = new Map();
      for (const s of suggestions.open().concat(suggestions.archived())) {
        const t = Date.parse(s.at);
        if (t > day) { if (!recent.map.has(s.by)) recent.map.set(s.by, []); recent.map.get(s.by).push(t); }
      }
    }
    const list = (recent.map.get(id) || []).filter(t => t > day);
    recent.map.set(id, list);
    return list;
  }
  /** who: { tree } | { member } (| { text } when allowed), checked; returns { ref } or { error }. */
  function checkWho(v, ctx, me, text) {
    if (!isPlainObject(v)) return { error: 'say who: { tree }, { member }' + (text ? ' or { text }' : '') };
    const keys = ['tree', 'member', 'text'].filter(k => v[k] !== undefined && v[k] !== null && v[k] !== '');
    if (keys.length !== 1) return { error: 'say who in one way: a tree person, a member' + (text ? ' or a name' : '') };
    if (keys[0] === 'text') {
      if (!text) return { error: 'here only a person of the tree or the roster' };
      if (!str(v.text) || v.text.length > LIMITS.person * 2) return { error: 'a name is at most ' + LIMITS.person + ' characters' };
      const t = R.parseName(cleanText(v.text, LIMITS.person + 1)).name;
      if (!t || t.length > LIMITS.person) return { error: 'a name is at most ' + LIMITS.person + ' characters' };
      return { ref: { text: t } };
    }
    if (keys[0] === 'tree') {
      if (!str(v.tree) || !TREE_REF.test(v.tree)) return { error: 'a bad tree person' };
      if (!(deps.enabled('arbol') || me.isAdmin)) return { error: 'the family tree is not open' };
      const info = ctx.resolve({ tree: v.tree });
      return info ? { ref: { tree: v.tree }, info } : { error: 'that person is not in the tree' };
    }
    if (!str(v.member) || !MEMBER_ID.test(v.member)) return { error: 'a bad member' };
    const info = ctx.resolve({ member: v.member });
    return info ? { ref: { member: v.member }, info } : { error: 'that person is not on the roster' };
  }
  /** A new suggestion from anyone signed in: { status, body }. */
  function suggest(body, me, req) {
    if (!isPlainObject(body)) return { status: 400, body: { error: 'send { memory, kind, … }' } };
    if (body.kind === 'historia') return suggestHistoria(body, me);
    if (!str(body.memory) || !R.MEMORY_ID.test(body.memory)) return { status: 400, body: { error: 'a bad memory' } };
    if (!SUGGESTION_KINDS.includes(body.kind)) return { status: 400, body: { error: 'kind is person, album, note or historia' } };
    const m = memories(false, me).find(x => x.id === body.memory);
    if (!m) return { status: 404, body: { error: 'no such memory' } };
    const ctx = context();
    let payload;
    if (body.kind === 'note') {
      if (!str(body.text) || body.text.length > LIMITS.note * 2) return { status: 400, body: { error: 'a note is at most ' + LIMITS.note + ' characters' } };
      const t = cleanText(body.text, LIMITS.note + 1);
      if (!t) return { status: 400, body: { error: 'write the note' } };
      if (t.length > LIMITS.note) return { status: 400, body: { error: 'a note is at most ' + LIMITS.note + ' characters' } };
      payload = { text: t };
    } else if (body.kind === 'person') {
      if (m.kind !== 'video') return { status: 400, body: { error: 'names are suggested on the videos\' moments' } };
      const key = str(body.key) && R.PERSON_KEY.test(body.key) ? body.key : null;
      const name = str(body.name) ? cleanText(body.name, LIMITS.person) : '';
      const target = m.people.find(p => key ? p.key === key && p.unsure : !p.key && name && R.fold(p.name) === R.fold(name));
      if (!target) return { status: 400, body: { error: 'that name is not one to confirm on this moment' } };
      const w = checkWho(body.who, ctx, me, true);
      if (w.error) return { status: 400, body: { error: w.error } };
      // the same person as an unsure link says: a confirmation (approving it takes "por confirmar" away)
      payload = key ? { name: target.name, key, who: w.ref } : { name: target.name, who: w.ref };
    } else {
      if (m.kind !== 'album') return { status: 400, body: { error: 'who was there is suggested on albums' } };
      const w = checkWho(body.who, ctx, me, false);
      if (w.error) return { status: 400, body: { error: w.error } };
      if (m.people.some(p => p.key === w.info.key)) return { status: 409, body: { error: 'they are on that album already', code: 'there' } };
      payload = { who: w.ref };
    }
    const out = addSuggestion({ memory: m.id, kind: body.kind, payload }, me);
    if (out.status === 200 && deps.onSuggest) { try { deps.onSuggest(req, me, m.id); } catch {} }
    return out;
  }
  /** Into the queue, within the limits: { status, body }. */
  function addSuggestion(what, me) {
    if (recentOf(me.id).length >= LIMITS.perDay) return { status: 429, body: { error: 'at most ' + LIMITS.perDay + ' suggestions in a day', code: 'limit' } };
    if (suggestions.open().length >= LIMITS.open) return { status: 429, body: { error: 'too many suggestions wait for an admin', code: 'full' } };
    let id;
    do { id = crypto.randomBytes(8).toString('hex'); } while (suggestions.exists(id));
    suggestions.add(Object.assign({ v: 1, id }, what, { by: me.id, at: now().toISOString(), status: 'open' }));
    recentOf(me.id).push(now().getTime());
    log('[family] recuerdos: a suggestion from ' + me.id);
    return { status: 200, body: { ok: true, id } };
  }
  /** "Corregir un dato" under "Su historia": a note about one this person reads (never a word of one they do not). */
  function suggestHistoria(body, me) {
    if (!str(body.person) || !R.PERSON_KEY.test(body.person)) return { status: 400, body: { error: 'a bad person' } };
    const seen = historiasFor(me, view(me));
    if (!Object.prototype.hasOwnProperty.call(seen, body.person)) return { status: 404, body: { error: 'no such story' } };
    const max = LIMITS.historiaNote;
    if (!str(body.text) || body.text.length > max * 2) return { status: 400, body: { error: 'a note is at most ' + max + ' characters' } };
    const t = cleanBlock(body.text, max + 1);
    if (!t) return { status: 400, body: { error: 'write the note' } };
    if (t.length > max) return { status: 400, body: { error: 'a note is at most ' + max + ' characters' } };
    return addSuggestion({ kind: 'historia', person: body.person, payload: { text: t } }, me);
  }

  // ---- "Lo que recuerda la familia": the family's own notes under a memory ----
  const notaTimes = { map: null };   // who -> times of the notes they wrote in the last day (from the files, then kept here)
  function notaRecent(id) {
    const day = now().getTime() - 864e5;
    if (!notaTimes.map) {
      notaTimes.map = new Map();
      for (const list of notas.all().values()) for (const x of list) {
        const t = Date.parse(x.createdAt);
        if (t > day) { if (!notaTimes.map.has(x.author.id)) notaTimes.map.set(x.author.id, []); notaTimes.map.get(x.author.id).push(t); }
      }
    }
    const list = (notaTimes.map.get(id) || []).filter(t => t > day);
    notaTimes.map.set(id, list);
    return list;
  }
  /** An author's name as the family sees it now (the roster's nickname, else its name), else as written then. */
  function authorNames() {
    const m = new Map(deps.roster().map(r => [r.id, cleanText(r.nick || r.name, LIMITS.person)]));
    return (a) => m.get(a.id) || a.name || '?';
  }
  function notaView(x, me, names) {
    const o = { id: x.id, text: x.text, at: x.createdAt, edited: x.updatedAt || null, by: names(x.author), mine: !!me.id && x.author.id === me.id };
    if (x.t !== undefined) o.t = x.t;
    if (x.hidden) o.hidden = true;
    return o;
  }
  /** A memory's notes for this person, oldest first: hidden ones for admins only. */
  function notasOf(memId, me) {
    const names = authorNames();
    return notas.get(memId).filter(x => !x.hidden || me.isAdmin).map(x => notaView(x, me, names));
  }
  function lead(text) {
    const t = text.replace(/\s+/g, ' ').trim();
    return t.length > LIMITS.notaLead ? t.slice(0, LIMITS.notaLead - 1).trim() + '…' : t;
  }
  /**
   * For the list: { counts: { <memory id>: n }, latest: [{ memory, id, text (its start), by, at, aparte? }] }:
   * the notes nobody hid, of the memories there are now; the latest newest first, each with its
   * memory's aparte (the page leaves those out where it leaves the memory out).
   */
  function notasSummary(list) {
    const byId = new Map(list.map(m => [m.id, m]));
    const counts = {}, all = [];
    for (const [id, ns] of notas.all()) {
      const m = byId.get(id);
      if (!m) continue;
      const shown = ns.filter(x => !x.hidden);
      if (!shown.length) continue;
      counts[id] = shown.length;
      for (const x of shown) all.push([x, m]);
    }
    all.sort((a, b) => (a[0].createdAt < b[0].createdAt ? 1 : a[0].createdAt > b[0].createdAt ? -1 : 0));
    const names = authorNames();
    const latest = all.slice(0, LIMITS.notasLatest).map(([x, m]) => {
      const o = { memory: m.id, id: x.id, text: lead(x.text), by: names(x.author), at: x.createdAt };
      if (m.aparte) o.aparte = m.aparte;
      return o;
    });
    return { counts, latest };
  }
  function memoryOf(id, me) { return R.MEMORY_ID.test(id || '') ? memories(false, me).find(m => m.id === id) || null : null; }
  /** A note's text from a body: { text } or { error }. */
  function notaText(v) {
    if (!str(v) || v.length > LIMITS.notaText * 2) return { error: 'a note is at most ' + LIMITS.notaText + ' characters' };
    const t = cleanBlock(v, LIMITS.notaText + 1);
    if (!t) return { error: 'write the note' };
    if (t.length > LIMITS.notaText) return { error: 'a note is at most ' + LIMITS.notaText + ' characters' };
    return { text: t };
  }
  /** A time in the memory's clip (a video's only): { t } (null: none) or { error }. */
  function notaTime(v, m) {
    if (v === undefined || v === null) return { t: null };
    if (m.kind !== 'video') return { error: 'a time is only for a video' };
    const t = seconds(v);
    const len = m.open && typeof m.open.length === 'number' ? m.open.length : null;
    if (t === null || (len !== null && t > len + 0.5)) return { error: 'the time is not inside the clip' };
    return { t };
  }
  function writeNotas(memId, list, what, me) {
    try { notas.write(memId, list); } catch (e) {
      log('[family] recuerdos: notas/' + memId + '.json could not be written: ' + (e && e.code || e));
      return { status: 500, body: { error: 'the notes could not be written' } };
    }
    log('[family] recuerdos: a note on ' + memId + ' ' + what + ' by ' + me.id);
    return null;
  }
  function notasAnswer(memId, me, extra) {
    const sum = notasSummary(memories(false, me));
    return { status: 200, body: Object.assign({ ok: true, notas: notasOf(memId, me), count: sum.counts[memId] || 0, latest: sum.latest }, extra || {}) };
  }
  /** POST notas/<memory id> { text, t? }: anyone signed in; the author is who is signed in. */
  function addNota(memId, b, me, req) {
    const m = memoryOf(memId, me);
    if (!m) return { status: 404, body: { error: 'no such memory' } };
    if (!str(me.id) || !MEMBER_ID.test(me.id)) return { status: 403, body: { error: 'forbidden' } };
    if (!isPlainObject(b)) return { status: 400, body: { error: 'send { text, t? }' } };
    const tx = notaText(b.text);
    if (tx.error) return { status: 400, body: { error: tx.error } };
    const tm = notaTime(b.t, m);
    if (tm.error) return { status: 400, body: { error: tm.error } };
    const list = notas.get(memId);
    if (list.length >= LIMITS.notasPer) return { status: 409, body: { error: 'at most ' + LIMITS.notasPer + ' notes on a memory', code: 'full' } };
    if (notaRecent(me.id).length >= LIMITS.notasPerDay) return { status: 429, body: { error: 'at most ' + LIMITS.notasPerDay + ' notes in a day', code: 'limit' } };
    const taken = new Set(list.map(x => x.id));
    let id;
    do { id = crypto.randomBytes(6).toString('hex'); } while (taken.has(id));
    const x = { id, memory: memId, text: tx.text, author: { id: me.id, name: cleanText(me.nick || me.name, LIMITS.person) }, createdAt: now().toISOString(), updatedAt: null };
    if (tm.t !== null) x.t = tm.t;
    const fail = writeNotas(memId, list.concat([x]), 'added', me);
    if (fail) return fail;
    notaRecent(me.id).push(now().getTime());
    if (deps.onNote) { try { deps.onNote(req, me, memId); } catch {} }
    return notasAnswer(memId, me, { id });
  }
  /**
   * PUT notas/<memory id>/<note id>: { text?, t? } its author only (t: null takes the time away);
   * { hidden: true | false } an admin only. A hidden note is not there for anyone else (404).
   */
  function changeNota(memId, id, b, me) {
    if (!memoryOf(memId, me)) return { status: 404, body: { error: 'no such memory' } };
    const list = notas.get(memId);
    const at = list.findIndex(x => x.id === id);
    if (at < 0 || (list[at].hidden && !me.isAdmin)) return { status: 404, body: { error: 'no such note' } };
    if (!isPlainObject(b)) return { status: 400, body: { error: 'send { text, t? } or { hidden }' } };
    const old = list[at], x = Object.assign({}, old, { author: Object.assign({}, old.author) });
    const own = b.text !== undefined || b.t !== undefined, hide = b.hidden !== undefined;
    if (!own && !hide) return { status: 400, body: { error: 'send { text, t? } or { hidden }' } };
    if (own && old.author.id !== me.id) return { status: 403, body: { error: 'only its author changes a note', code: 'author' } };
    if (hide && !me.isAdmin) return { status: 403, body: { error: 'only an admin hides a note', code: 'admin' } };
    if (b.text !== undefined) {
      const tx = notaText(b.text);
      if (tx.error) return { status: 400, body: { error: tx.error } };
      x.text = tx.text;
    }
    if (b.t !== undefined) {
      const tm = notaTime(b.t, memoryOf(memId, me));
      if (tm.error) return { status: 400, body: { error: tm.error } };
      if (tm.t === null) delete x.t; else x.t = tm.t;
    }
    if (own) x.updatedAt = now().toISOString();
    if (hide) {
      if (typeof b.hidden !== 'boolean') return { status: 400, body: { error: 'hidden is true or false' } };
      if (b.hidden) { x.hidden = true; x.hiddenBy = me.id; x.hiddenAt = now().toISOString(); } else { delete x.hidden; delete x.hiddenBy; delete x.hiddenAt; }
    }
    const next = list.slice(); next[at] = x;
    const fail = writeNotas(memId, next, hide ? (b.hidden ? 'hidden' : 'shown again') : 'changed', me);
    return fail || notasAnswer(memId, me, { id });
  }
  /** DELETE notas/<memory id>/<note id>: its author, or an admin (the file before kept in history/_notas/). */
  function deleteNota(memId, id, me) {
    if (!memoryOf(memId, me)) return { status: 404, body: { error: 'no such memory' } };
    const list = notas.get(memId);
    const at = list.findIndex(x => x.id === id);
    if (at < 0 || (list[at].hidden && !me.isAdmin)) return { status: 404, body: { error: 'no such note' } };
    if (list[at].author.id !== me.id && !me.isAdmin) return { status: 403, body: { error: 'only its author or an admin deletes a note', code: 'author' } };
    const fail = writeNotas(memId, list.filter(x => x.id !== id), 'deleted', me);
    return fail || notasAnswer(memId, me, { id });
  }

  // Where a tape's moment is: { tape, data (the file), index (in its segments) } or null.
  function locate(segId) {
    if (!SEG_ID.test(segId || '')) return null;
    const t = tapes.all().find(x => x.segments.some(s => s.id === segId));
    if (!t) return null;
    const data = tapes.raw(t.id);
    if (!isPlainObject(data) || !Array.isArray(data.segments)) return null;
    const index = data.segments.findIndex(s => isPlainObject(s) && s.id === segId);
    return index < 0 ? null : { tape: t.id, data, index };
  }
  // The index, in a moment's people as the file has them, of the name a suggestion is about.
  function findTarget(list, payload, ctx) {
    for (let i = 0; i < list.length; i++) {
      const c = checkPerson(list[i]).person;
      if (!c) continue;
      const info = c.tree || c.member ? ctx.resolve(c) : null;
      if (payload.key ? info && info.key === payload.key : !info && R.fold(c.name) === R.fold(payload.name)) return i;
    }
    return -1;
  }
  /** How a suggestion would apply now: 'ok', 'tree-only' (an album, someone not on the roster), 'gone', 'changed', 'note'. */
  function applyState(s, list, ctx) {
    if (s.kind === 'note' || s.kind === 'historia') return 'note';
    const m = list.find(x => x.id === s.memory);
    if (!m) return 'gone';
    if (s.kind === 'album') {
      const info = ctx.resolve(s.payload.who);
      if (!info) return 'gone';
      if (m.people.some(p => p.key === info.key)) return 'changed';
      return info.member ? 'ok' : 'tree-only';
    }
    const w = s.payload.who || {};
    if (!w.text && !ctx.resolve(w)) return 'gone';
    const loc = locate(s.memory.slice(2));
    if (!loc) return 'gone';
    const seg = loc.data.segments[loc.index];
    return findTarget(Array.isArray(seg.people) ? seg.people : [], s.payload, ctx) < 0 ? 'changed' : 'ok';
  }
  function whoView(ref, ctx) {
    if (!ref) return null;
    if (ref.text) return { text: ref.text };
    const info = ctx.resolve(ref);
    return info ? { key: info.key, name: info.name, full: info.full, by: info.by, dy: info.dy, member: !!info.member } : { gone: true };
  }
  /** The admin's queue: the open suggestions, oldest first, with what each would do. */
  function queue() {
    const built = build(false), ctx = context();
    const byMemory = new Map(built.memories.map(m => [m.id, m]));
    return suggestions.open().sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0)).map(s => {
      const m = s.kind === 'historia' ? null : byMemory.get(s.memory);
      const by = ctx.byId.get(s.by);
      const o = {
        id: s.id, memory: s.memory, kind: s.kind, at: s.at,
        by: { id: s.by, name: by ? cleanText(by.nick || by.name, 60) : '?' },
        title: m ? m.title : null, mkind: m ? m.kind : null, date: m ? m.date : null,
        state: applyState(s, built.memories, ctx)
      };
      if (s.kind === 'note') o.text = cleanText(s.payload.text, LIMITS.note);
      if (s.kind === 'person') o.target = { name: cleanText(s.payload.name, LIMITS.person), key: s.payload.key || null };
      if (s.kind === 'historia') {
        const p = ctx.resolve(s.person[0] === 't' ? { tree: s.person.slice(2) } : { member: s.person.slice(2) });
        o.person = { key: s.person, name: p ? p.name : null };
        o.text = cleanBlock(s.payload.text, LIMITS.historiaNote);
      }
      if (s.kind !== 'note' && s.kind !== 'historia') o.who = whoView(s.payload.who, ctx);
      if (s.payload.was) o.was = whoView(s.payload.was.who, ctx);
      return o;
    });
  }
  /** An admin approves: the change made (a person linked in the moment, a member added to the album; a note: done). */
  function approve(s, me) {
    const ctx = context();
    if (s.kind === 'person') {
      const loc = locate(s.memory.slice(2));
      if (!loc) return { status: 409, body: { error: 'that moment is not there any more', code: 'gone' } };
      const seg = loc.data.segments[loc.index];
      const list = Array.isArray(seg.people) ? seg.people.slice() : [];
      const i = findTarget(list, s.payload, ctx);
      if (i < 0) return { status: 409, body: { error: 'that name has changed on the moment meanwhile', code: 'changed' } };
      const w = s.payload.who || {};
      const old = checkPerson(list[i]).person;
      if (w.text) list[i] = w.text;
      else {
        const info = ctx.resolve(w);
        if (!info) return { status: 409, body: { error: 'that person is not in the tree or on the roster any more', code: 'gone' } };
        list[i] = info.tree ? { name: old.name, tree: info.tree } : { name: old.name, member: info.member };
      }
      seg.people = list;
      tapes.write(loc.tape, loc.data);
    } else if (s.kind === 'album') {
      const info = ctx.resolve(s.payload.who);
      if (!info) return { status: 409, body: { error: 'that person is not in the tree or on the roster any more', code: 'gone' } };
      if (!info.member) return { status: 409, body: { error: 'only people on the roster can be on an album: add them to the roster, or keep it as a note', code: 'tree-only' } };
      if (!deps.addAlbumMember || !deps.enabled('albumes')) return { status: 409, body: { error: 'Álbumes is off', code: 'gone' } };
      const r = deps.addAlbumMember(s.memory.slice(2), info.member, me.id);
      if (!r || r.error) return { status: (r && r.status) || 409, body: { error: (r && r.error) || 'the album could not be changed', code: 'gone' } };
    }
    suggestions.close(Object.assign({}, s, { status: 'approved', doneBy: me.id, doneAt: now().toISOString() }));
    log('[family] recuerdos: a suggestion approved by ' + me.id);
    return { status: 200, body: { ok: true } };
  }

  // ---- the admin's moment editor ----
  /** A moment as the editor shows it: its own fields as the file has them (checked), people with their links. */
  function momentView(segId) {
    const t = tapes.all().find(x => x.segments.some(s => s.id === segId));
    if (!t) return null;
    const s = t.segments.find(x => x.id === segId);
    const ctx = context();
    return {
      id: s.id, memory: 'v-' + s.id, tape: t.id, tapeTitle: t.title,
      title: s.title, date: Object.assign({}, s.date), place: s.place, summary: s.summary, tags: s.tags.slice(),
      birthdayOf: s.birthdayOf ? s.birthdayOf.slice() : null,
      people: s.people.map(p => {
        const info = p.tree || p.member ? ctx.resolve(p) : null;
        const o = { name: p.name, unsure: !!p.unsure };
        if (p.tree) o.tree = p.tree;
        if (p.member) o.member = p.member;
        if (info) { o.key = info.key; o.shown = info.name; o.full = info.full; }
        else if (p.tree || p.member) o.broken = true;
        return o;
      })
    };
  }
  /** An admin's edit of a moment, checked; returns { segment (the file's new one) } or { error }. */
  function checkEdit(body, cur, ctx) {
    const seg = JSON.parse(JSON.stringify(cur));
    const text = (k, max) => {
      if (body[k] === undefined) return null;
      if (body[k] !== null && !str(body[k])) return k + ' is text';
      const t = cleanText(body[k], max + 1);
      if (t.length > max) return k + ' is at most ' + max + ' characters';
      if (t) seg[k] = t; else delete seg[k];
      return null;
    };
    const e = text('title', LIMITS.title) || text('place', LIMITS.place) || text('summary', LIMITS.summary);
    if (e) return { error: e };
    if (body.date !== undefined) {
      if (body.date === null) delete seg.date;
      else {
        if (!isPlainObject(body.date)) return { error: 'the date is { y, m, d, approx, label }' };
        if (body.date.label !== undefined && body.date.label !== null && (!str(body.date.label) || cleanText(body.date.label, LIMITS.label + 1).length > LIMITS.label)) return { error: 'the date\'s words are at most ' + LIMITS.label + ' characters' };
        const dt = checkDate(body.date, thisYear());
        if (dt.error) return { error: dt.error };
        const d = dt.value, out = {};
        if (d.y !== null) out.y = d.y;
        if (d.m !== null) out.m = d.m;
        if (d.d !== null) out.d = d.d;
        if (d.approx) out.approx = true;
        if (d.label) out.label = d.label;
        if (Object.keys(out).length) seg.date = out; else delete seg.date;
      }
    }
    if (body.tags !== undefined) {
      if (!Array.isArray(body.tags) || body.tags.length > LIMITS.tags) return { error: 'at most ' + LIMITS.tags + ' tags' };
      const tags = [], seen = new Set();
      for (const t of body.tags) {
        const c = str(t) ? cleanTag(t) : null;
        if (!c) return { error: 'a tag is a word or two (at most ' + LIMITS.tag + ' letters, digits, spaces or -)' };
        if (!seen.has(R.fold(c))) { seen.add(R.fold(c)); tags.push(c); }
      }
      seg.tags = tags;
    }
    // an admin's "birthdayOf": null takes it away (the rule decides), [] nobody's, else tree ids
    if (body.birthdayOf !== undefined) {
      if (body.birthdayOf === null) delete seg.birthdayOf;
      else {
        if (!Array.isArray(body.birthdayOf) || body.birthdayOf.length > LIMITS.people) return { error: 'birthdayOf is null or a list of tree ids' };
        const ids = [];
        for (const t of body.birthdayOf) {
          if (!str(t) || !TREE_REF.test(t)) return { error: 'birthdayOf: a bad tree id' };
          if (!ctx.ofTree(t)) return { error: 'tree person ' + t + ' is not there' };
          if (ids.indexOf(t) < 0) ids.push(t);
        }
        seg.birthdayOf = ids;
      }
    }
    if (body.people !== undefined) {
      if (!Array.isArray(body.people) || body.people.length > LIMITS.people) return { error: 'at most ' + LIMITS.people + ' people' };
      const out = [], seen = new Set();
      for (const p of body.people) {
        if ((str(p) && p.length > LIMITS.person + 20) || (isPlainObject(p) && str(p.name) && p.name.length > LIMITS.person + 20)) return { error: 'a name is at most ' + LIMITS.person + ' characters' };
        const c = checkPerson(p);
        if (c.problem) return { error: c.problem };
        if (!c.person) continue;
        if ((c.person.tree || c.person.member) && !ctx.resolve(c.person)) return { error: (c.person.tree ? 'tree person ' + c.person.tree : 'member ' + c.person.member) + ' is not there' };
        if (seen.has(slotOf(c.person))) continue;
        seen.add(slotOf(c.person));
        if (!c.person.name) { const info = ctx.resolve(c.person); c.person.name = info ? info.name : ''; }
        out.push(rawPerson(c.person));
      }
      seg.people = out;
    }
    return { segment: seg };
  }
  function editMoment(segId, body, me) {
    if (!isPlainObject(body)) return { status: 400, body: { error: 'send { title, date, place, summary, tags, people }' } };
    const loc = locate(segId);
    if (!loc) return { status: 404, body: { error: 'no such moment' } };
    const ctx = context();
    const chk = checkEdit(body, loc.data.segments[loc.index], ctx);
    if (chk.error) return { status: 400, body: { error: chk.error } };
    const data = Object.assign({}, loc.data, { segments: loc.data.segments.slice() });
    data.segments[loc.index] = chk.segment;
    // read back exactly as the reader reads the file: the moment must still be there
    const r = checkTape(data, loc.tape, thisYear());
    if (!r.tape || !r.tape.segments.some(s => s.id === segId)) {
      const why = r.problems.find(p => p.indexOf('(' + segId + ')') >= 0) || r.problems[0] || 'the moment would not be read';
      return { status: 400, body: { error: why } };
    }
    tapes.write(loc.tape, data);
    log('[family] recuerdos: moment ' + segId + ' changed by ' + me.id);
    const memory = memories(false).find(m => m.id === 'v-' + segId) || null;
    return { status: 200, body: { moment: momentView(segId), memory, persons: build(false).persons } };
  }

  // ---- routes: segs after /api/family/recuerdos ----
  async function body(req) {
    if (!readJsonBody) { req.resume(); return { error: 400 }; }
    return readJsonBody(req);
  }
  async function handle(req, res, segs, me) {
    const method = req.method;
    const n = segs.length;
    const [a, name, act] = segs;
    me = me || {};
    const reads = method === 'GET' || method === 'HEAD';
    // A limited person (Círculos, vps/family-circulos.js): only the routes LIMITED_ROUTES allows,
    // each filtered to their memories below. Anything else, a route added later included, is
    // not there for them (default-deny).
    const lim = !!me.scope;
    if (lim) {
      const rule = LIMITED_ROUTES[n === 0 ? '' : a];
      if (!rule || !rule.methods.includes(method) || !rule.n.includes(n)) { if (!reads) req.resume(); return send(res, 404, { error: 'not found' }); }
    }
    // only these read a body (and only when the person may): anything else's is drained here
    const writes = (n === 1 && a === 'suggestions' && method === 'POST') || (n === 2 && (a === 'moments' || a === 'names' || a === 'historias') && method === 'PUT' && me.isAdmin) ||
      (a === 'dichos' && me.isAdmin && ((n === 1 && method === 'POST') || (n === 2 && method === 'PUT'))) ||
      (a === 'lugares' && me.isAdmin && ((n === 2 && name === 'spots' && method === 'POST') || (n === 3 && name === 'spots' && method === 'PUT') || (n === 2 && name === 'places' && method === 'PUT'))) ||
      (a === 'notas' && ((n === 2 && method === 'POST') || (n === 3 && method === 'PUT')));
    if (!reads && !writes) req.resume();
    if (n === 0) {
      if (method !== 'GET') return send(res, 405, { error: 'method not allowed' });
      const b = view(me);
      const stories = historiasFor(me, b);   // "Su historia", on a person's page
      const out = {
        memories: b.memories, persons: personsFor(b, stories), aparte: groupCounts(b.memories),
        // what is still to be checked, and an audio file cut for another stretch: for admins only
        dichos: me.isAdmin ? b.dichos : b.dichos.map(d => { if (!d.revisar && !d.audioStale && !(lim && d.song)) return d; const o = Object.assign({}, d); delete o.revisar; delete o.audioStale; if (lim) delete o.song; return o; }),
        lugares: lugaresView(me.isAdmin, lim ? b.memories : null),
        colecciones: { temas: colTemas(lim ? b.memories : null) },
        sources: { tapes: lim ? new Set(b.memories.filter(m => m.kind === 'video').map(m => m.open.tape)).size : tapes.all().length, albumes: !lim && !!deps.enabled('albumes'), cancionero: !lim && !!deps.enabled('cancionero'), arbol: !!deps.enabled('arbol') }
      };
      // tapes searchable by what is said
      out.sources.dicho = transcripts.count(lim ? [...new Set(b.memories.filter(m => m.kind === 'video').map(m => m.open.tape))] : tapes.all().map(t => t.id));
      out.historias = stories;
      out.notas = notasSummary(b.memories);   // "Lo que recuerda la familia": how many a memory, and the latest
      // "Las casas": for full access only; its pictures are the tree's, so none while Árbol is off
      if (!lim) out.casas = casas.get().map(c => deps.enabled('arbol') ? c : Object.assign({}, c, { photos: [] }));
      if (me.isAdmin) out.suggestions = suggestions.open().length;
      if (lim) out.memories = out.memories.map(limitedMemory);
      return send(res, 200, out);
    }
    if (n === 1 && a === 'today') {
      if (method !== 'GET') return send(res, 405, { error: 'method not allowed' });
      const date = new URL(req.url || '/', 'http://family.invalid').searchParams.get('date');
      return send(res, 200, today(groupsOf(req), date === null ? '' : String(date).slice(0, 10), me));
    }
    // clips, posters and voices: a limited person only those of a moment they see; any other
    // answers exactly as a name that is not there (404), whatever the Range
    if (n === 2 && a === 'clip') {
      if (!CLIP.test(name || '') || (lim && !segFile(me, 'clip', name))) return send(res, 404, { error: 'not found' });
      return serveFile(req, res, path.join(clipsDir, name), TYPES.mp4, send);
    }
    // a dicho's own audio (AAC in MP4): as the clips, from its folder only, byte ranges for iOS
    if (n === 2 && a === 'voz') {
      if (!VOZ.test(name || '') || (lim && !vozSeen(me, name))) return send(res, 404, { error: 'not found' });
      return serveFile(req, res, path.join(vocesDir, name), TYPES.m4a, send);
    }
    if (n === 2 && a === 'poster') {
      if (!POSTER.test(name || '') || (lim && !segFile(me, 'poster', name))) return send(res, 404, { error: 'not found' });
      return serveFile(req, res, path.join(postersDir, name), TYPES.jpg, send);
    }
    // how many memories each tree person has (Árbol's "Recuerdos (N)")
    if (n === 1 && a === 'counts') {
      if (method !== 'GET') return send(res, 405, { error: 'method not allowed' });
      const counts = {};
      for (const m of memories(false, me)) for (const p of m.people) if (p.key && p.key.startsWith('t:')) counts[p.key.slice(2)] = (counts[p.key.slice(2)] || 0) + 1;
      // and who has a story there, drafts too for an admin (Árbol shows it on their page)
      return send(res, 200, { tree: counts, historias: Object.keys(historiasFor(me, view(me))).filter(k => k.startsWith('t:')).map(k => k.slice(2)) });
    }
    // people by name, for "¿Sabes quién es?" and the editor
    if (n === 1 && a === 'find') {
      if (method !== 'GET') return send(res, 405, { error: 'method not allowed' });
      const q = cleanText(new URL(req.url || '/', 'http://family.invalid').searchParams.get('q'), 80);
      return send(res, 200, { tree: !!(deps.enabled('arbol') || me.isAdmin), results: find(q, me) });
    }
    // a moment by what is said in it: ids and times only, never the words (see family-recuerdos-dicho.js)
    if (n === 1 && a === 'dicho') {
      if (method !== 'GET') return send(res, 405, { error: 'method not allowed' });
      const raw = new URL(req.url || '/', 'http://family.invalid').searchParams.get('q');
      const chk = DICHO.checkQuery(raw === null ? null : String(raw).slice(0, 1000));
      if (chk.error) return send(res, 400, { error: chk.error });
      if (!dichoAllowed(me.id || me.email || '?')) return send(res, 429, { error: 'too many searches; try again in a minute' });
      const list = tapes.all(), on = groupsOf(req);
      const hidden = new Set();
      for (const t of list) for (const s of t.segments) if (s.aparte && on.indexOf(s.aparte) < 0) hidden.add('v-' + s.id);
      // a limited person: only their moments (the whole tapes are searched, so a line in a moment
      // they do not see is never put on a neighbour)
      const seen = lim ? visibleIds(me.scope, true) : null;
      return send(res, 200, { results: DICHO.search(list, transcripts.index, chk.words, (id) => !hidden.has(id) && (!seen || seen.has(id))) });
    }
    // "Lo que recuerda la familia": GET / POST notas/<memory id>, PUT / DELETE notas/<memory id>/<note id>
    if (a === 'notas' && (n === 2 || n === 3)) {
      if (!R.MEMORY_ID.test(name || '')) return send(res, 404, { error: 'no such memory' });
      if (n === 3 && !NOTA_ID.test(act || '')) return send(res, 404, { error: 'no such note' });
      if (n === 2 && method === 'GET') {
        if (!memoryOf(name, me)) return send(res, 404, { error: 'no such memory' });
        return send(res, 200, { notas: notasOf(name, me) });
      }
      let out;
      if (n === 2 && method === 'POST') {
        const r = await body(req);
        if (r.error) return send(res, r.error, { error: 'bad request' });
        out = addNota(name, r.body, me, req);
      } else if (n === 3 && method === 'PUT') {
        const r = await body(req);
        if (r.error) return send(res, r.error, { error: 'bad request' });
        out = changeNota(name, act, r.body, me);
      } else if (n === 3 && method === 'DELETE') out = deleteNota(name, act, me);
      else { res.setHeader('Allow', n === 2 ? 'GET, POST' : 'PUT, DELETE'); return send(res, 405, { error: 'method not allowed' }); }
      return send(res, out.status, out.body);
    }
    if (a === 'suggestions') {
      if (n === 1 && method === 'POST') {
        const r = await body(req);
        if (r.error) return send(res, r.error, { error: 'bad request' });
        const out = suggest(r.body, me, req);
        return send(res, out.status, out.body);
      }
      // the review is for admins only: for anyone else it is not there at all
      if (!me.isAdmin) return send(res, 404, { error: 'not found' });
      if (n === 1) {
        if (method !== 'GET') return send(res, 405, { error: 'method not allowed' });
        return send(res, 200, { suggestions: queue() });
      }
      if (n === 3) {
        if (method !== 'POST') return send(res, 405, { error: 'method not allowed' });
        const s = suggestions.get(name);
        if (!s) return send(res, 404, { error: 'no such suggestion' });
        let out;
        if (act === 'approve') out = approve(s, me);
        else if (act === 'dismiss') {
          suggestions.close(Object.assign({}, s, { status: 'dismissed', doneBy: me.id, doneAt: now().toISOString() }));
          log('[family] recuerdos: a suggestion dismissed by ' + me.id);
          out = { status: 200, body: { ok: true } };
        } else if (act === 'note' && s.kind === 'album') {
          // someone in the tree but not on the roster cannot be on an album: kept as a note instead
          const w = whoView(s.payload.who, context());
          const who = w && !w.gone ? (w.full || w.name) + (w.by ? ' (' + w.by + ')' : '') : '?';
          suggestions.update(Object.assign({}, s, { kind: 'note', payload: { text: cleanText('Estaba en el álbum: ' + who, LIMITS.note), was: s.payload } }));
          out = { status: 200, body: { ok: true } };
        } else return send(res, 404, { error: 'not found' });
        if (out.status === 200) out.body.suggestions = queue();
        return send(res, out.status, out.body);
      }
      return send(res, 404, { error: 'not found' });
    }
    // the admin's moment editor
    if (a === 'moments' && n === 2) {
      if (!me.isAdmin) return send(res, 404, { error: 'not found' });
      if (method === 'GET') {
        const v = SEG_ID.test(name || '') ? momentView(name) : null;
        return v ? send(res, 200, { moment: v }) : send(res, 404, { error: 'no such moment' });
      }
      if (method !== 'PUT') return send(res, 405, { error: 'method not allowed' });
      const r = await body(req);
      if (r.error) return send(res, r.error, { error: 'bad request' });
      const out = editMoment(name, r.body, me);
      return send(res, out.status, out.body);
    }
    // "Dichos y brindis": an admin adds, changes or deletes one (everyone reads them in the list above)
    if (a === 'dichos' && (n === 1 || n === 2)) {
      if (!me.isAdmin) return send(res, 404, { error: 'not found' });
      if (n === 1 && method !== 'POST') return send(res, 405, { error: 'method not allowed' });
      if (n === 2 && method !== 'PUT' && method !== 'DELETE') return send(res, 405, { error: 'method not allowed' });
      if (n === 2 && !DICHO_ID.test(name || '')) return send(res, 404, { error: 'no such dicho' });
      let b = null;
      if (method !== 'DELETE') {
        const r = await body(req);
        if (r.error) return send(res, r.error, { error: 'bad request' });
        b = r.body;
      }
      const out = saveDicho(n === 2 ? name : null, method === 'DELETE' ? null : b, me);
      return send(res, out.status, out.body);
    }
    // the map's spots and which place texts they are (lugares.json): admins only (everyone reads them in the list above)
    if (a === 'lugares' && (n === 2 || n === 3)) {
      if (!me.isAdmin) return send(res, 404, { error: 'not found' });
      let out = null;
      if (n === 2 && name === 'spots') {
        if (method !== 'POST') return send(res, 405, { error: 'method not allowed' });
        const r = await body(req);
        if (r.error) return send(res, r.error, { error: 'bad request' });
        out = saveSpot(null, r.body, me);
      } else if (n === 3 && name === 'spots') {
        if (method !== 'PUT' && method !== 'DELETE') return send(res, 405, { error: 'method not allowed' });
        if (!SPOT_ID.test(act || '')) return send(res, 404, { error: 'no such spot' });
        let b = null;
        if (method === 'PUT') {
          const r = await body(req);
          if (r.error) return send(res, r.error, { error: 'bad request' });
          b = r.body;
        }
        out = saveSpot(act, b, me);
      } else if (n === 2 && name === 'places') {
        if (method !== 'PUT') return send(res, 405, { error: 'method not allowed' });
        const r = await body(req);
        if (r.error) return send(res, r.error, { error: 'bad request' });
        out = savePlace(r.body, me);
      } else return send(res, 404, { error: 'not found' });
      return send(res, out.status, out.body);
    }
    // a person's "Su historia" (historias.json): an admin writes it, publishes it or takes it away
    // GET: one story, for the tree (who does not read it: a 404); an admin gets the person without one too, to write it
    if (a === 'historias' && n === 2 && method === 'GET') {
      const ctx = context(), v = TREE_REF.test(name || '') ? ctx.ofTree(name) : MEMBER_ID.test(name || '') ? ctx.ofMember(name) : null;
      const h = v ? historiasFor(me, view(me))[v.key] || null : null;
      if (!v || (!h && !me.isAdmin)) return send(res, 404, { error: 'no such story' });
      return send(res, 200, { key: v.key, person: storyPerson(v), historia: h });
    }
    if (a === 'historias' && n === 2) {
      if (!me.isAdmin) return send(res, 404, { error: 'not found' });
      if (method !== 'PUT') return send(res, 405, { error: 'method not allowed' });
      const r = await body(req);
      if (r.error) return send(res, r.error, { error: 'bad request' });
      const out = saveHistoria(name, r.body, me);
      return send(res, out.status, out.body);
    }
    // an admin's display name for a person (people.json)
    if (a === 'names' && n === 2) {
      if (!me.isAdmin) return send(res, 404, { error: 'not found' });
      if (method !== 'PUT') return send(res, 405, { error: 'method not allowed' });
      const r = await body(req);
      if (r.error) return send(res, r.error, { error: 'bad request' });
      const out = rename(name, r.body, me);
      return send(res, out.status, out.body);
    }
    return send(res, 404, { error: 'not found' });
  }

  /**
   * An admin's dicho: id null and a body: a new one; an id and a body: that one changed; an id
   * and no body: that one deleted. The file is written whole (history first); entries it does not
   * touch are kept as they were. Returns { status, body }.
   */
  function saveDicho(id, b, me) {
    const file = dichos.raw();
    const list = file.dichos.slice();
    const at = id ? list.findIndex(e => isPlainObject(e) && e.id === id) : -1;
    if (id && at < 0) return { status: 404, body: { error: 'no such dicho' } };
    let entry = null;
    if (b !== null) {
      if (!isPlainObject(b)) return { status: 400, body: { error: 'send { seg, t0, t1, kind, title, text, who, note, song }' } };
      const old = id ? checkDicho(list[at], false).dicho : null;
      const stamp = now().toISOString();
      let nid = id;
      if (!nid) {
        if (dichos.get().length >= LIMITS.dichos || list.length >= LIMITS.dichos) return { status: 409, body: { error: 'at most ' + LIMITS.dichos + ' dichos', code: 'full' } };
        const taken = new Set(list.filter(isPlainObject).map(e => e.id));
        do { nid = 'd-' + crypto.randomBytes(4).toString('hex'); } while (taken.has(nid));
      }
      // revisar: as it was unless the body says (the "Dichos y brindis" form does not send it)
      const keep = b.revisar === undefined && old ? { revisar: old.revisar } : {};
      const c = checkDicho(Object.assign({}, b, keep, {
        id: nid, addedBy: old ? old.addedBy : me.id, addedAt: old ? old.addedAt : stamp,
        updatedBy: old ? me.id : null, updatedAt: old ? stamp : null
      }), true);
      if (c.error) return { status: 400, body: { error: c.error } };
      const d = c.dicho;
      // its moment must be there, and the stretch inside its clip
      const m = memories(false).find(x => x.id === 'v-' + d.seg);
      if (!m || m.kind !== 'video') return { status: 400, body: { error: 'no such moment' } };
      const len = m.open.length;
      if (len !== null && (d.t0 >= len || d.t1 > len + 0.5)) return { status: 400, body: { error: 'the stretch is not inside the moment\'s clip (0:00 – ' + R.clock(len) + ')' } };
      const ctx = context();
      for (const p of d.who) {
        if ((p.tree || p.member) && !ctx.resolve(p)) return { status: 400, body: { error: (p.tree ? 'tree person ' + p.tree : 'member ' + p.member) + ' is not there' } };
        if (!p.name) { const info = ctx.resolve(p); p.name = info ? info.name : ''; }
      }
      if (d.song && deps.enabled('cancionero') && !songs().some(x => x.id === d.song)) return { status: 400, body: { error: 'no such song' } };
      entry = rawDicho(d);
    }
    if (id && entry) list[at] = entry;
    else if (id) list.splice(at, 1);
    else list.push(entry);
    try { dichos.write(Object.assign({}, file, { v: 1, dichos: list })); } catch (e) {
      log('[family] recuerdos: dichos.json could not be written: ' + (e && e.code || e));
      return { status: 500, body: { error: 'the dichos file could not be written' } };
    }
    const did = entry ? entry.id : id;
    log('[family] recuerdos: dicho ' + did + (!id ? ' added' : entry ? ' changed' : ' deleted') + ' by ' + me.id);
    return { status: 200, body: { ok: true, id: did } };
  }

  // ---- the map's table (lugares.json) ----
  /** The table as the page gets it: the spots; the place texts only for admins (they edit them). */
  function lugaresView(admin, list) {
    const lug = lugares.get();
    // a limited person (list: their memories): only the spots of their memories
    let spots = lug.spots;
    if (list) { const used = new Set(); for (const m of list) for (const id of m.spots || []) used.add(id); spots = spots.filter(x => used.has(x.id)); }
    const out = { spots };
    if (admin) out.places = Object.fromEntries(Object.entries(lug.places));   // own keys, whatever the text
    return out;
  }
  /** Write the table whole (history first): from what was read, the file's other keys kept. Returns null or a 500. */
  function writeLugares(lug, what, me) {
    const places = Object.fromEntries(Object.entries(lug.places));
    try { lugares.write(Object.assign({}, lugares.raw(), { v: 1, spots: lug.spots, places })); } catch (e) {
      log('[family] recuerdos: lugares.json could not be written: ' + (e && e.code || e));
      return { status: 500, body: { error: 'the places file could not be written' } };
    }
    log('[family] recuerdos: ' + what + ' by ' + me.id);
    return null;
  }
  /** A copy of the checked table to change (the cache stays as it was). */
  function lugCopy() {
    const lug = lugares.get(), places = Object.create(null);
    for (const k of Object.keys(lug.places)) places[k] = lug.places[k].slice();
    return { spots: lug.spots.map(s => Object.assign({}, s)), places };
  }
  /** A place's text from a request: cleaned like a moment's place; null when empty or too long. */
  function placeText(v) {
    if (!str(v)) return null;
    const t = cleanText(v, 1000);
    return t && t.length <= LIMITS.placeText ? t : null;
  }
  /**
   * An admin's spot: id null and a body { name, lat, lng, place? }: a new one (place: a place text
   * to give it at once, added to that place's spots); an id and a body: that one's name and
   * coordinates changed; an id and no body: that one deleted, and taken out of every place (a
   * place left with no spot goes). Checked strictly (a limit passed is a 400). Returns { status, body }.
   */
  function saveSpot(id, b, me) {
    const lug = lugCopy();
    const at = id ? lug.spots.findIndex(s => s.id === id) : -1;
    if (id && at < 0) return { status: 404, body: { error: 'no such spot' } };
    if (b === null) {
      lug.spots.splice(at, 1);
      for (const k of Object.keys(lug.places)) {
        const left = lug.places[k].filter(x => x !== id);
        if (left.length) lug.places[k] = left; else delete lug.places[k];
      }
      return writeLugares(lug, 'spot ' + id + ' deleted', me) || { status: 200, body: { ok: true, id } };
    }
    if (!isPlainObject(b)) return { status: 400, body: { error: 'send { name, lat, lng, place? }' } };
    if (!id && lug.spots.length >= LIMITS.spots) return { status: 409, body: { error: 'at most ' + LIMITS.spots + ' spots', code: 'full' } };
    const nid = id || spotId(str(b.name) ? b.name : '', new Set(lug.spots.map(s => s.id)));
    const c = checkSpot({ id: nid, name: b.name, lat: b.lat, lng: b.lng }, true);
    if (c.error) return { status: 400, body: { error: c.error } };
    let place = null;
    if (!id && b.place !== undefined && b.place !== null && b.place !== '') {
      place = placeText(b.place);
      if (!place) return { status: 400, body: { error: 'place: 1-' + LIMITS.placeText + ' characters' } };
      const cur = Object.prototype.hasOwnProperty.call(lug.places, place) ? lug.places[place] : [];
      if (!cur.length && Object.keys(lug.places).length >= LIMITS.places) return { status: 409, body: { error: 'at most ' + LIMITS.places + ' places', code: 'full' } };
      if (cur.length >= LIMITS.placeSpots) return { status: 400, body: { error: 'a place has at most ' + LIMITS.placeSpots + ' spots' } };
      lug.places[place] = cur.concat([nid]);
    }
    if (id) lug.spots[at] = c.spot; else lug.spots.push(c.spot);
    return writeLugares(lug, 'spot ' + nid + (id ? ' changed' : ' added') + (place ? ' (with a place)' : ''), me) || { status: 200, body: { ok: true, id: nid, spot: c.spot } };
  }
  /** PUT lugares/places { place, spots: [ids] }: the spots of a place's text ([] takes it out of the table). */
  function savePlace(b, me) {
    if (!isPlainObject(b)) return { status: 400, body: { error: 'send { place, spots }' } };
    const place = placeText(b.place);
    if (!place) return { status: 400, body: { error: 'place: 1-' + LIMITS.placeText + ' characters' } };
    if (!Array.isArray(b.spots)) return { status: 400, body: { error: 'spots: a list of spot ids' } };
    if (b.spots.length > LIMITS.placeSpots) return { status: 400, body: { error: 'a place has at most ' + LIMITS.placeSpots + ' spots' } };
    const lug = lugCopy(), known = new Set(lug.spots.map(s => s.id)), ids = [];
    for (const x of b.spots) {
      if (!str(x) || !known.has(x)) return { status: 400, body: { error: 'no such spot: ' + cleanText(x, 50) } };
      if (!ids.includes(x)) ids.push(x);
    }
    const had = Object.prototype.hasOwnProperty.call(lug.places, place);
    if (!ids.length) { if (!had) return { status: 200, body: { ok: true } }; delete lug.places[place]; }
    else {
      if (!had && Object.keys(lug.places).length >= LIMITS.places) return { status: 409, body: { error: 'at most ' + LIMITS.places + ' places', code: 'full' } };
      lug.places[place] = ids;
    }
    return writeLugares(lug, 'a place ' + (ids.length ? 'set to ' + ids.join(', ') : 'taken out of the table'), me) || { status: 200, body: { ok: true } };
  }

  /** PUT names/<tree id | roster id> { name }: '' takes the display name away. */
  function rename(id, b, me) {
    id = String(id || '');
    if (!TREE_REF.test(id) && !MEMBER_ID.test(id)) return { status: 404, body: { error: 'not found' } };
    const ctx = context();
    const info = TREE_REF.test(id) ? ctx.ofTree(id) : ctx.byId.has(id) ? ctx.ofMember(id) : null;
    if (!info) return { status: 404, body: { error: 'no such person' } };
    if (!isPlainObject(b) || !str(b.name)) return { status: 400, body: { error: 'name: text expected' } };
    const raw = cleanText(b.name, 1000);
    const n = raw ? checkDisplayName(raw) : '';
    if (n === null) return { status: 400, body: { error: 'name: at most ' + LIMITS.person + ' characters' } };
    // one name a person: on a tree person, the one of the member tied to them goes
    try { names.set(id, n, info.tree === id && info.member ? [info.member] : []); } catch (e) {
      log('[family] recuerdos: people.json could not be written: ' + (e && e.code || e));
      return { status: 500, body: { error: 'the names file could not be written' } };
    }
    log('[family] recuerdos: display name of ' + id + (n ? ' set' : ' removed') + ' by ' + me.id);
    const now2 = TREE_REF.test(id) ? context().ofTree(id) : context().ofMember(id);
    return { status: 200, body: { ok: true, key: now2.key, name: now2.name, named: now2.named || null, nick: !!now2.nick } };
  }

  function saveHistoria(id, b, me) {
    id = String(id || '');
    if (!TREE_REF.test(id) && !MEMBER_ID.test(id)) return { status: 404, body: { error: 'not found' } };
    const ctx = context();
    const info = TREE_REF.test(id) ? ctx.ofTree(id) : ctx.byId.has(id) ? ctx.ofMember(id) : null;
    if (!info) return { status: 404, body: { error: 'no such person' } };
    if (!isPlainObject(b) || !str(b.text) || typeof b.draft !== 'boolean') return { status: 400, body: { error: 'send { text, draft }' } };
    if (b.text.length > LIMITS.historia) return { status: 400, body: { error: 'at most ' + LIMITS.historia + ' characters', code: 'long' } };
    const text = cleanBlock(b.text, LIMITS.historia);
    const at = info.tree || id;   // one a person: under their tree id when they have one
    try { historias.set(at, text ? { text, draft: b.draft, by: me.id, at: now().toISOString() } : null, [info.member, id].filter(k => k && k !== at)); } catch (e) {
      log('[family] recuerdos: historias.json could not be written: ' + (e && (e.code || e.message)));
      return { status: 500, body: { error: 'the file could not be written' } };
    }
    log('[family] recuerdos: historia of ' + at + (!text ? ' removed' : b.draft ? ' saved as a draft' : ' published') + ' by ' + me.id);
    return { status: 200, body: { ok: true, key: info.key, historia: text ? (b.draft ? { text, draft: true } : { text }) : null } };
  }

  /** For the quiz (vps/family-trivia.js, full access only): every memory, dicho and linked person, and the map's spots. */
  function quizData() { const b = build(false); return { memories: b.memories, dichos: b.dichos, persons: b.persons, spots: lugares.get().spots }; }

  return { handle, today, memories, titles, personName, coverAllowed, noteAuthors, circleReport, quizData };
}

module.exports = { LIMITED_ROUTES, writeWithHistory, create, buildMemories, buildAll, buildDichos, normalizeDichos, normalizeNotas, checkDicho, normalizeLugares, normalizeColecciones, normalizeCasas, lookupSpots, checkSpot, spotId, cleanBlock, checkTape, checkDate, checkPerson, checkNames, checkHistorias, checkDisplayName, peopleContext, googleLink, titleLead, serveFile, checkVozCut, TZ, LIMITS, CLIP, POSTER, VOZ, DICHO_KINDS, NOTA_ID };
