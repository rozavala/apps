#!/usr/bin/env node
/* ================================================================
   BUILD PROGRESS CATALOG (tools/build-progress-catalog.js)

   Regenerates js/progress-catalog.js — the ordered list of "units"
   (songs, puzzles, stories, lessons…) that Parents Corner's Progress
   Manager lets a grown-up set a kid's position in.

   Every list already exists inside the app that owns it (SONGS in
   little-maestro.html, PUZZLES in js/code-cadet.js, …). Rather than
   hand-copying those into a second place and letting them drift, this
   script lifts each array literal straight out of the source file and
   boils it down to {id, label, group}.

   Run it after adding or reordering songs/lessons in any app:

       npm run build:catalog

   tests/unit/progress-catalog.spec.js fails when the checked-in file
   no longer matches the sources, so drift shows up in CI.
   ================================================================ */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const OUT  = path.join(ROOT, 'js', 'progress-catalog.js');

// ── Lift a top-level array literal out of a source file ───────────
// The catalogs are pure data (no identifiers, no calls), so slicing
// the literal on balanced brackets and evaluating it is enough.
function extractArray(src, name) {
  const re = new RegExp('(?:const|var|let)\\s+' + name + '\\s*=\\s*\\[');
  const m = re.exec(src);
  if (!m) throw new Error('array "' + name + '" not found');
  const start = m.index + m[0].length - 1;
  let depth = 0, i = start, inStr = null, esc = false;
  for (; i < src.length; i++) {
    const c = src[i];
    if (inStr) {
      if (esc) { esc = false; continue; }
      if (c === '\\') { esc = true; continue; }
      if (c === inStr) inStr = null;
      continue;
    }
    if (c === '"' || c === "'" || c === '`') { inStr = c; continue; }
    if (c === '[' || c === '{' || c === '(') depth++;
    else if (c === ']' || c === '}' || c === ')') {
      depth--;
      if (depth === 0) { i++; break; }
    }
  }
  if (depth !== 0) throw new Error('unbalanced literal for "' + name + '"');
  return new Function('return (' + src.slice(start, i) + ')')();
}

const cache = {};
function load(file) {
  if (!cache[file]) cache[file] = fs.readFileSync(path.join(ROOT, file), 'utf8');
  return cache[file];
}
function arr(file, name) { return extractArray(load(file), name); }

function unit(id, label, group, kind) {
  const u = { i: id, l: String(label) };
  if (group) u.g = String(group);
  if (kind) u.k = kind;
  return u;
}

// ── One builder per app that has an ordered progression ───────────
const BUILDERS = {
  // Little Maestro. The map is a set of paths (LM_PATHS: Primer, Level 1,
  // Level 2), each a run of worlds; inside a world songs keep array
  // order. "The song you're on" walks that same order, so the catalog
  // lists the paths' songs in it. Library songs and retired duplicates
  // (LM_RETIRED) aren't part of the progression.
  piano() {
    // Score-format songs in js/lm-songs.js are appended to SONGS at load
    const songs = arr('little-maestro.html', 'SONGS').concat(arr('js/lm-songs.js', 'LM_SONGS'));
    const paths = arr('little-maestro.html', 'LM_PATHS');
    const retired = new Set(arr('little-maestro.html', 'LM_RETIRED'));
    const out = [];
    paths.forEach(p => p.worlds.forEach(w => {
      songs.filter(s => s.world === w && !s.isBonus && !retired.has(s.id))
           .forEach(s => out.push(unit(s.id, s.title, p.title + ' · World ' + (p.worlds.indexOf(w) + 1))));
    }));
    return out;
  },

  codecadet() {
    return arr('js/code-cadet.js', 'PUZZLES')
      .map(p => unit(p.id, p.name, 'World ' + p.world));
  },

  chile() {
    return arr('js/descubre-chile.js', 'TOPICS')
      .map(t => unit(t.id, t.icon + ' ' + t.name, 'Temas'));
  },

  story() {
    return arr('js/story-explorer.js', 'STORIES')
      .map(s => unit(s.id, (s.icon ? s.icon + ' ' : '') + s.title, _title(s.tier)));
  },

  bible() {
    return arr('js/bible-explorer.js', 'STORIES')
      .map(s => unit(s.id, (s.icon ? s.icon + ' ' : '') + s.title.en,
                     s.testament === 'OT' ? 'Old Testament' : 'New Testament'));
  },

  vocab() {
    return arr('js/vocabulario-vivo.js', 'ROOTS')
      .map(r => unit(r.id, r.id + '- · ' + r.meaning.en, 'Tier ' + r.tier));
  },

  // Lab Explorer counts finished experiments inside each lab, so the
  // unit carries how many that lab has.
  lab() {
    return arr('js/lab-explorer.js', 'LABS').map(l => {
      const u = unit(l.id, l.icon + ' ' + l.title, _title(l.category));
      u.n = (l.experiments || []).length;
      return u;
    });
  },

  guitar() {
    return arr('js/guitar-jam.js', 'SONGS')
      .map(s => unit(s.id, s.title, _title(s.tier)));
  },

  art() {
    return arr('js/art-studio.js', 'LESSONS')
      .map(l => unit(l.id, l.icon + ' ' + l.title, _title(l.tier)));
  },

  // Civics Lab tracks two separate checklists in one blob, so each
  // unit carries the list it belongs to.
  civics() {
    const branches = arr('js/civics-lab.js', 'BRANCHES')
      .map(b => unit(b.id, b.icon + ' ' + b.title.en, 'Branches', 'branch'));
    const insts = arr('js/civics-lab.js', 'INSTITUTIONS')
      .map(i => unit(i.id, i.icon + ' ' + i.title.en, 'Institutions', 'inst'));
    return branches.concat(insts);
  },

  // Chess Quest only stores a solved *count*, so the unit id is the
  // puzzle's position in PUZZLES.
  chess() {
    return arr('js/chess-quest.js', 'PUZZLES')
      .map((p, idx) => unit(idx + 1, p.name, _title(p.tier)));
  },

  // Type Quest: the key lessons in order (js/type-quest-data.js).
  typing() {
    const D = require(path.join(ROOT, 'js', 'type-quest-data.js'));
    const groups = {};
    D.GROUPS.forEach(g => { groups[g.id] = g.t[1]; });
    return D.LESSONS.map((l, i) => unit(l.id, (i + 1) + '. ' + l.t[1], groups[l.grp] || l.grp));
  },

  // Lector keeps one level ladder for each language. A level is done when
  // every practice in it has 2+ stars; the unit carries its practices in
  // `k` so Progress Manager can tell (see lectorLevels in progress-admin.js).
  lector_es() { return lectorLevels('es', 'Español'); },
  lector_en() { return lectorLevels('en', 'English'); },

  // Seguro y Listo: the lessons, in the order of the home screen.
  seguro() {
    const D = require(path.join(ROOT, 'js', 'seguro-data.js'));
    return D.TOPICS.filter(t => t.kind === 'lesson')
      .map(t => unit(t.id, t.t[1], D.tierIndex(t.min) > 0 ? 'Age 6 and up' : 'Lessons'));
  },

  // Taller de Máquinas: the challenges, then the chain-reaction levels.
  // Both keep a best-stars map (ch / cr), so each unit says which one.
  taller() {
    const ch = arr('js/taller-data.js', 'CHALLENGES')
      .map(c => unit(c.id, c.title[1], 'Challenges', 'ch'));
    const cr = arr('js/taller-data.js', 'LEVELS')
      .map(l => unit(l.id, l.name[1], 'Chain reaction', 'cr'));
    return ch.concat(cr);
  },

  // Oído y Ritmo: its games, easiest first, as on the app's home screen.
  oido() {
    return arr('js/oido-data.js', 'GAMES').map(g => unit(g.id, g.t[1] + ' · ' + g.t[0], 'Games'));
  },

  // Peques: the toddler corner's activities, in the order of its home.
  peques() {
    return arr('js/peques-data.js', 'ACTIVITIES').map(a => unit(a.id, a.t[1] + ' · ' + a.t[0], 'Activities'));
  },

  // Escritura keeps a ladder of letter sets for each handwriting style.
  // A set is done when each of its letters has 2+ stars; the unit carries
  // its letters in `k` (see _escrituraApp in progress-admin.js).
  escritura_print() { return escrituraSets('print', 'Imprenta (print)'); },
  escritura_cursive() { return escrituraSets('cursive', 'Cursiva (cursive)'); },

  world() {
    const out = [];
    arr('js/world-explorer.js', 'CONTINENTS').forEach(c => {
      (c.countries || []).forEach(country => {
        out.push(unit(country.id, country.flag + ' ' + country.name, c.icon + ' ' + c.name));
      });
    });
    return out;
  },
};

function escrituraSets(style, group) {
  const D = require(path.join(ROOT, 'js', 'escritura-data.js'));
  return D.SETS[style].map(s => unit(s.id, s.t[0] + ' · ' + s.ch, group, s.ch.split('').join(',')));
}

function lectorLevels(lang, group) {
  const D = require(path.join(ROOT, 'js', 'lector-data.js'));
  return D.levels(lang).map(l => unit(l.id, 'Level ' + l.n + ' · ' + l.title[lang === 'es' ? 0 : 1], group, l.acts.join(',')));
}

function _title(s) {
  if (!s) return '';
  return String(s).replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}

// ── Emit ──────────────────────────────────────────────────────────
function build() {
  const catalog = {};
  Object.keys(BUILDERS).sort().forEach(id => {
    const units = BUILDERS[id]();
    if (!units.length) throw new Error('catalog "' + id + '" came out empty');
    const seen = new Set();
    units.forEach(u => {
      const k = String(u.i);
      if (seen.has(k)) throw new Error('catalog "' + id + '" has duplicate id ' + k);
      seen.add(k);
    });
    catalog[id] = units;
  });

  const body = Object.keys(catalog).map(id =>
    '  ' + id + ': [\n' +
    catalog[id].map(u => '    ' + JSON.stringify(u)).join(',\n') +
    '\n  ]'
  ).join(',\n\n');

  return '/* ================================================================\n' +
    '   PROGRESS CATALOG (js/progress-catalog.js)\n' +
    '\n' +
    '   AUTO-GENERATED by tools/build-progress-catalog.js — do not edit.\n' +
    '   Regenerate with `npm run build:catalog` after changing any app\'s\n' +
    '   song/lesson/puzzle list.\n' +
    '\n' +
    '   Each entry is one unit of progress, in the order a kid meets it:\n' +
    '     i = id used in that app\'s saved data\n' +
    '     l = label shown to the parent\n' +
    '     g = group heading (world, tier, testament…)\n' +
    '     k = sub-list the unit belongs to, when an app keeps several\n' +
    '   ================================================================ */\n' +
    '\n' +
    'window.ZSProgressCatalog = {\n' + body + '\n};\n';
}

if (require.main === module) {
  const text = build();
  if (process.argv.indexOf('--check') !== -1) {
    const current = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '';
    if (current !== text) {
      console.error('js/progress-catalog.js is out of date — run `npm run build:catalog`.');
      process.exit(1);
    }
    console.log('js/progress-catalog.js is up to date.');
  } else {
    fs.writeFileSync(OUT, text);
    console.log('Wrote ' + path.relative(ROOT, OUT));
  }
}

module.exports = { build, extractArray };
