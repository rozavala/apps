/* ================================================================
   KIDS STORE — the per-kid app data behind /api/kids (CloudSync).

     data/<kid>/<app>.json      one JSON file per kid and app
     data/_household/<app>.json the shared bucket (shopping list, tree…)

   Both servers use it: the household one (vps/server.js, over the
   tailnet) and the extended-family one (vps/family-site.js, behind
   Cloudflare Access). The functions are plain Node, so the tests run
   them without express.

   Names: a kid or app name becomes a file or folder name, so it must be
   a plain name: letters (any language), digits and a little
   punctuation, never `/`, `\`, NUL, a control character or `..`, and
   never starting with a dot. Kid keys are profile names lower-cased with
   spaces turned into `_` (js/sync.js), so `rodrigo_jr.` or `josé` pass.
   ================================================================ */
'use strict';

const fs = require('fs');
const path = require('path');
const mergeRoutines = require('./routines-merge');

const NAME_RE = /^[\p{L}\p{M}\p{N}_\-.'’()+,&!~@]{1,100}$/u;

function validName(s) {
  return typeof s === 'string' && NAME_RE.test(s) && s[0] !== '.' && s.indexOf('..') === -1;
}

// The kid folders. onlyValid leaves out anything the API could not read anyway.
function list(dataDir, onlyValid) {
  try {
    return fs.readdirSync(dataDir).filter(f =>
      (!onlyValid || validName(f)) && fs.statSync(path.join(dataDir, f)).isDirectory()
    );
  } catch { return []; }
}

// Everything one kid has, { app: data }. null for a bad name.
function readKid(dataDir, kid) {
  if (!validName(kid)) return null;
  const kidDir = path.join(dataDir, kid);
  if (!fs.existsSync(kidDir)) return {};
  const data = {};
  for (const f of fs.readdirSync(kidDir).filter(f => f.endsWith('.json'))) {
    data[f.replace('.json', '')] = JSON.parse(fs.readFileSync(path.join(kidDir, f), 'utf8'));
  }
  return data;
}

// One app's data, or null when there is none (or it is unreadable).
function readItem(dataDir, kid, app) {
  const filePath = path.join(dataDir, kid, `${app}.json`);
  if (!fs.existsSync(filePath)) return null;
  try { return JSON.parse(fs.readFileSync(filePath, 'utf8')); } catch { return null; }
}

// Keep the copy a write is about to replace (family site: the shared tree has many writers).
function keepHistory(history, kid, app, filePath) {
  if (!history || !fs.existsSync(filePath)) return;
  try {
    const dir = path.join(history.dir, kid, app);
    fs.mkdirSync(dir, { recursive: true });
    fs.copyFileSync(filePath, path.join(dir, new Date().toISOString().replace(/[:.]/g, '-') + '.json'));
    const old = fs.readdirSync(dir).sort();
    for (const f of old.slice(0, Math.max(0, old.length - (history.keep || 10)))) fs.unlinkSync(path.join(dir, f));
  } catch (e) { console.warn('[kids] could not keep a history copy:', e.message); }
}

// Store one app's data. Returns { status, body }. Same rules as always:
// routines merge on the server, and a stored copy stamped later than now is kept.
function writeItem(dataDir, kid, app, body, opts) {
  opts = opts || {};
  const kidDir = path.join(dataDir, kid);
  if (!fs.existsSync(kidDir)) fs.mkdirSync(kidDir, { recursive: true });
  const filePath = path.join(kidDir, `${app}.json`);

  let existing = null;
  try { existing = JSON.parse(fs.readFileSync(filePath, 'utf8')); } catch {}

  // Routines are ticked on whichever device is nearest, so two clients
  // regularly read the same copy before either writes. Clients merge
  // before pushing, but that read-merge-write can still interleave and
  // lose a tick. This handler is synchronous, so merging here is the
  // one place the race can't happen.
  if (app === 'routines' && existing) {
    try { body = mergeRoutines(existing, body); }
    catch (e) { console.warn('[routines] merge failed, storing as sent:', e.message); }
  }

  const incoming = { ...body, _syncedAt: new Date().toISOString() };

  if (existing && existing._syncedAt && incoming._syncedAt &&
      new Date(existing._syncedAt) > new Date(incoming._syncedAt)) {
    return { status: 200, body: { status: 'skipped', reason: 'server has newer data' } };
  }

  if (opts.history) keepHistory(opts.history, kid, app, filePath);
  fs.writeFileSync(filePath, JSON.stringify(incoming, null, 2));
  // The client keeps this stamp, so its next pull doesn't take the server's copy for a newer one
  return { status: 200, body: { status: 'saved', syncedAt: incoming._syncedAt } };
}

module.exports = { validName, list, readKid, readItem, writeItem, NAME_RE };
