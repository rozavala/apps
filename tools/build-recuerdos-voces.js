#!/usr/bin/env node
/* ================================================================
   Cut the audio of Recuerdos' "Voces": one small AAC file a dicho, from
   the stretch of its moment's clip (vps/FAMILY_SITE.md, "Voces").

     node tools/build-recuerdos-voces.js <DATA_DIR> [--dry-run]

   For each entry of DATA_DIR/_recuerdos/dichos.json (checked with
   normalizeDichos) whose DATA_DIR/_recuerdos/voces/<dicho id>.m4a is not
   there yet, or is stale, it finds the moment's clip (the tapes in _recuerdos/videos/,
   checked as the server checks them) and runs

     ffmpeg -ss <t0> -to <t1> -i clips/<clip> -vn -ac 1 \
       -af loudnorm=I=-18:TP=-2,aresample=44100,afade=in 0.3 s,afade=out 1 s \
       -c:a aac -b:a 96k -movflags +faststart voces/<id>.m4a

   through `taskset -c 6,7 nice -n 10` when those are there (the DEV box
   keeps its other cores for the rest). Each file is written beside its
   name (.<id>.part.m4a) and renamed when ffmpeg is done, so the site never
   serves half a file; then its sidecar voces/<id>.json, { "v": 1, "t0",
   "t1" }: the stretch it was cut for, as dichos.json says it.

   The site uses a file only while its sidecar matches the entry's t0 and
   t1 (an admin who nudges them makes it stale: the page plays the clip's
   stretch until this tool cuts it again). A stale file, or one without a
   sidecar, is cut again; the old one (and its sidecar) is first moved to
   voces/old/<id>-<time>.m4a, never deleted. A file whose sidecar matches is
   kept. An entry without its moment or clip is skipped and said. --dry-run
   only lists what it would do (no ffmpeg needed). Run it as the service user, so the files
   are theirs; no restart: the list shows the audio on the next request.
   ================================================================ */
'use strict';
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const REC = require('../vps/family-recuerdos.js');

const ID = /^[a-z0-9-]{1,40}$/;
const FADE_IN = 0.3, FADE_OUT = 1;

function usage() {
  console.error('usage: build-recuerdos-voces.js <DATA_DIR> [--dry-run]');
  process.exit(2);
}
function readJson(f) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } }
function has(cmd) { return spawnSync('sh', ['-c', 'command -v ' + cmd], { stdio: 'ignore' }).status === 0; }
function num(x) { return String(Math.round(x * 1000) / 1000); }

/** The tape moments by id: { clip, length } (length null when the moment has no end). */
function moments(dir) {
  const out = new Map();
  let names = [];
  try { names = fs.readdirSync(dir).filter(f => f.endsWith('.json')).sort(); } catch { return out; }
  const year = new Date().getFullYear();
  for (const f of names) {
    const id = f.slice(0, -5);
    if (!ID.test(id)) continue;
    const d = readJson(path.join(dir, f));
    const r = d === null ? null : REC.checkTape(d, id, year);
    if (!r || !r.tape) continue;
    for (const s of r.tape.segments) {
      if (out.has(s.id)) continue;   // the first tape keeps an id, as on the site
      out.set(s.id, { clip: s.clip, length: s.end !== null ? s.end - s.start : null });
    }
  }
  return out;
}

/** The stretch a file was cut for (its sidecar), or null. */
function cutOf(f) { return REC.checkVozCut(readJson(f)); }
function stamp() { return new Date().toISOString().replace(/[:.]/g, '-'); }

/** What to do: [{ id, from, to, t0, t1, args, stale }] and what is skipped: [text]. */
function plan(dataDir) {
  const rec = path.join(dataDir, '_recuerdos');
  const d = readJson(path.join(rec, 'dichos.json'));
  if (d === null) return { todo: [], skipped: [], have: 0, error: 'no readable _recuerdos/dichos.json' };
  const { dichos, problems } = REC.normalizeDichos(d);
  const segs = moments(path.join(rec, 'videos'));
  const todo = [], skipped = problems.map(p => 'dichos.json: ' + p);
  let have = 0;
  for (const x of dichos) {
    const out = path.join(rec, 'voces', x.id + '.m4a'), side = path.join(rec, 'voces', x.id + '.json');
    let stale = null;
    if (fs.existsSync(out)) {
      const cut = cutOf(side);
      if (cut && Math.abs(cut.t0 - x.t0) < 0.05 && Math.abs(cut.t1 - x.t1) < 0.05) { have++; continue; }
      stale = cut ? 'cut for ' + num(cut.t0) + '-' + num(cut.t1) + ' s, now ' + num(x.t0) + '-' + num(x.t1) : 'no sidecar';
    }
    const m = segs.get(x.seg);
    if (!m) { skipped.push(x.id + ': its moment ' + x.seg + ' is not there'); continue; }
    if (!m.clip) { skipped.push(x.id + ': its moment has no clip'); continue; }
    const from = path.join(rec, 'clips', m.clip);
    if (!fs.existsSync(from)) { skipped.push(x.id + ': clips/' + m.clip + ' is not there'); continue; }
    const t1 = m.length !== null ? Math.min(x.t1, m.length) : x.t1;
    if (t1 - x.t0 < 0.5) { skipped.push(x.id + ': shorter than half a second inside its clip'); continue; }
    const dur = t1 - x.t0;
    const part = path.join(rec, 'voces', '.' + x.id + '.part.m4a');
    const af = ['loudnorm=I=-18:TP=-2', 'aresample=44100', 'afade=t=in:st=0:d=' + FADE_IN,
      'afade=t=out:st=' + num(Math.max(0, dur - FADE_OUT)) + ':d=' + FADE_OUT].join(',');
    const args = ['-hide_banner', '-loglevel', 'error', '-nostdin', '-y', '-ss', num(x.t0), '-to', num(t1), '-i', from,
      '-vn', '-ac', '1', '-af', af, '-c:a', 'aac', '-b:a', '96k', '-movflags', '+faststart', '-f', 'mp4', part];
    todo.push({ id: x.id, from, to: out, side, part, t0: x.t0, t1, args, stale, cut: { v: 1, t0: x.t0, t1: x.t1 } });
  }
  return { todo, skipped, have };
}

function main() {
  const argv = process.argv.slice(2);
  const dry = argv.includes('--dry-run');
  const rest = argv.filter(a => a !== '--dry-run');
  if (rest.length !== 1 || rest[0].startsWith('-')) usage();
  const dataDir = path.resolve(rest[0]);
  const p = plan(dataDir);
  if (p.error) { console.error(p.error); process.exit(1); }
  for (const s of p.skipped) console.log('skip  ' + s);
  const nst = p.todo.filter(t => t.stale).length;
  console.log(p.have + ' already there, ' + p.todo.length + ' to cut' + (nst ? ' (' + nst + ' stale)' : '') + (dry ? ' (dry run: nothing is written)' : ''));
  const wrap = has('taskset') ? ['taskset', '-c', '6,7'] : [];
  const nice = has('nice') ? ['nice', '-n', '10'] : [];
  for (const t of p.todo) {
    const cmd = wrap.concat(nice, ['ffmpeg'], t.args);
    if (dry) { console.log('would ' + (t.stale ? 're-cut' : 'cut') + '  ' + t.id + '  ' + num(t.t0) + '-' + num(t.t1) + ' s of ' + path.basename(t.from) + ' -> voces/' + t.id + '.m4a' + (t.stale ? '  (stale: ' + t.stale + ')' : '')); continue; }
    if (!has('ffmpeg')) { console.error('ffmpeg is not installed'); process.exit(1); }
    fs.mkdirSync(path.dirname(t.to), { recursive: true });
    const r = spawnSync(cmd[0], cmd.slice(1), { stdio: ['ignore', 'inherit', 'inherit'] });
    if (r.status !== 0) { console.error('ffmpeg failed on ' + t.id + ' (exit ' + r.status + '); its .part file is left for a look'); process.exitCode = 1; continue; }
    // a stale file (and its sidecar) moved aside, never deleted
    if (t.stale) {
      const old = path.join(path.dirname(t.to), 'old');
      fs.mkdirSync(old, { recursive: true });
      const base = t.id + '-' + stamp();
      fs.renameSync(t.to, path.join(old, base + '.m4a'));
      if (fs.existsSync(t.side)) fs.renameSync(t.side, path.join(old, base + '.json'));
    } else if (fs.existsSync(t.to)) { console.log('kept  ' + t.id + ': voces/' + t.id + '.m4a came meanwhile; the new one stays as ' + path.basename(t.part)); continue; }
    fs.renameSync(t.part, t.to);
    const sideTmp = t.side + '.part';
    fs.writeFileSync(sideTmp, JSON.stringify(t.cut) + '\n');
    fs.renameSync(sideTmp, t.side);
    console.log((t.stale ? 're-cut  ' : 'cut  ') + t.id + ' -> voces/' + t.id + '.m4a');
  }
}

if (require.main === module) main();
module.exports = { plan };
