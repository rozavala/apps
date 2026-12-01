/* ================================================================
   PROGRESS ADMIN (js/progress-admin.js)

   The engine behind Parents Corner → Progress Manager. Lets a
   grown-up put a kid at a specific point in an app — "she's
   practising Für Elise now, she already did everything before it" —
   or wipe an app clean, for when a device was reset and the saved
   progress went with it.

   Two kinds of app:

     mode 'sequence'  ordered units (songs, puzzles, stories…) listed
                      in js/progress-catalog.js. Setting a position
                      marks every earlier unit done and every later
                      one not done.
     mode 'reset'     progress that is a running tally rather than a
                      list (stars, matches, step logs). Reset only.

   Everything writes through the same per-kid localStorage key the
   app itself uses, stamps _syncedAt so a later CloudSync pull can't
   quietly undo the change, and pushes when the sync server is up.

   Adding an app: give it an entry in APPS. If it has an ordered
   list, add a builder in tools/build-progress-catalog.js too.
   ================================================================ */

var ProgressAdmin = (function() {
  'use strict';

  var MATH_LEVELS = [
    // Labels follow Math Galaxy's worlds since its space-mission upgrade;
    // Elite (Neptune) was added at the end, so earlier places don't move.
    { i: 'cadet',     l: '🌕 Cadet — counting and adding to 10',               g: 'Levels' },
    { i: 'explorer',  l: '🔴 Explorer — add & subtract to 20, tens and ones',  g: 'Levels' },
    { i: 'pilot',     l: '🪐 Pilot — multiply, divide, fractions',             g: 'Levels' },
    { i: 'commander', l: '💍 Commander — fractions, decimals, %',              g: 'Levels' },
    { i: 'elite',     l: '🔵 Elite — negatives, ratios, equations',            g: 'Levels' }
  ];

  // ── Storage ─────────────────────────────────────────────────────

  function kidKey(name) {
    return String(name || '').toLowerCase().replace(/\s+/g, '_');
  }

  function _storageKey(app, name) {
    var k = kidKey(name);
    if (!k) return null;
    // Four of these apps used to save to a bare, un-prefixed key. A
    // parent may well open Parents Corner before the kid next opens
    // the app, so adopt the old blob here too rather than showing
    // "Nothing saved yet" over a kid's real progress.
    if (app.legacyPrefix && typeof adoptLegacyAppKey === 'function') {
      adoptLegacyAppKey(app.legacyPrefix, app.prefix, name);
    }
    return app.prefix + k;
  }

  function _read(app, name) {
    var key = _storageKey(app, name);
    if (!key) return {};
    try {
      var raw = localStorage.getItem(key);
      var parsed = raw ? JSON.parse(raw) : {};
      return (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) ? parsed : {};
    } catch (e) { return {}; }
  }

  function _write(app, name, data) {
    var key = _storageKey(app, name);
    if (!key) return false;
    // Stamp the write as fresh. CloudSync.pull only overwrites when the
    // server copy is newer, so without this a stale server snapshot
    // could roll a grown-up's edit straight back on the next sync.
    data._syncedAt = Date.now();
    try {
      localStorage.setItem(key, JSON.stringify(data));
    } catch (e) {
      if (typeof Debug !== 'undefined') Debug.error('[ProgressAdmin] save failed', key + ': ' + e.message);
      return false;
    }
    if (typeof CloudSync !== 'undefined' && CloudSync.online) {
      try { CloudSync.push(key); } catch (e) {}
    }
    return true;
  }

  // ── Small helpers shared by the app adapters ────────────────────

  // Rebuild a list-shaped record ("which ids are done") from a count.
  function _idsUpTo(units, count) {
    return units.slice(0, count).map(function(u) { return u.i; });
  }

  // Rewrite a map-shaped record, keeping whatever a kid genuinely
  // earned on units that stay done, so nudging the pointer forward
  // never downgrades a real 3-star result to a synthetic one.
  function _applyMap(data, units, count, make) {
    units.forEach(function(u, idx) {
      if (idx < count) data[u.i] = make(data[u.i] || {}, u);
      else delete data[u.i];
    });
    return data;
  }

  function _isoNow() { return new Date().toISOString(); }

  // ── The apps ────────────────────────────────────────────────────

  var APPS = [
    {
      id: 'piano', label: 'Little Maestro', icon: '🎹', href: 'little-maestro.html',
      prefix: 'littlemaestro_', catalog: 'piano', mode: 'sequence', noun: 'song',
      done: function(data, u) {
        var p = data.progress || {};
        return !!((p[u.i] && p[u.i].stars > 0) || ((p.songStars || {})[u.i] > 0));
      },
      apply: function(data, units, count) {
        var p = data.progress || {};
        _applyMap(p, units, count, function(prev) {
          return {
            stars: prev.stars > 0 ? prev.stars : 3,
            completedAt: prev.completedAt || _isoNow(),
            sessionCount: prev.sessionCount || 1,
            unlocked: true
          };
        });
        // The song they're on stays uncompleted but explicitly open, so
        // the quest map lets them tap straight into it.
        var current = units[count];
        if (current) p[current.i] = { unlocked: true };

        p.songStars = {};
        units.slice(0, count).forEach(function(u) { p.songStars[u.i] = p[u.i].stars; });
        p.completedSongs = _idsUpTo(units, count);
        var marker = current ? count : units.length - 1;
        p.currentWorld = _worldNumber(units[marker].g);
        p.currentSong = _positionInGroup(units, marker);
        p.flashcardHistory = p.flashcardHistory || {};
        data.progress = p;
        return data;
      },
      clear: function(data) {
        // Keep the profile, settings (the parent PIN lives there!) and
        // practice stats — only the song ladder goes back to the start.
        data.progress = {
          currentWorld: 1, currentSong: 1,
          completedSongs: [], songStars: {}, flashcardHistory: {}
        };
        return data;
      }
    },

    {
      id: 'math', label: 'Math Galaxy', icon: '🧮', href: 'math-galaxy.html',
      prefix: 'zs_mathgalaxy_', units: MATH_LEVELS, mode: 'sequence', noun: 'level',
      done: function(data, u) { return !!(data[u.i] && data[u.i].bestStars > 0); },
      apply: function(data, units, count) {
        return _applyMap(data, units, count, function(prev) {
          return {
            bestStars: prev.bestStars > 0 ? prev.bestStars : 3,
            bestPct: prev.bestPct || 100,
            plays: prev.plays || 1,
            lastPlayed: prev.lastPlayed || _isoNow()
          };
        });
      }
    },

    {
      id: 'codecadet', label: 'Code Cadet', icon: '🤖', href: 'code-cadet.html',
      prefix: 'zs_codecadet_', catalog: 'codecadet', mode: 'sequence', noun: 'puzzle',
      done: function(data, u) { return !!(data[u.i] && data[u.i].stars > 0); },
      apply: function(data, units, count) {
        return _applyMap(data, units, count, function(prev) {
          return { stars: prev.stars > 0 ? prev.stars : 3, best: prev.best || null };
        });
      }
    },

    {
      id: 'chile', label: 'Descubre Chile', icon: '🇨🇱', href: 'descubre-chile.html',
      prefix: 'zs_chile_', catalog: 'chile', mode: 'sequence', noun: 'topic',
      done: function(data, u) { return !!(data[u.i] && data[u.i].bestStars > 0); },
      apply: function(data, units, count) {
        return _applyMap(data, units, count, function(prev) {
          return {
            bestStars: prev.bestStars > 0 ? prev.bestStars : 3,
            bestPct: prev.bestPct || 100,
            lastPlayed: prev.lastPlayed || _isoNow()
          };
        });
      }
    },

    {
      id: 'story', label: 'Story Explorer', icon: '📚', href: 'story-explorer.html',
      prefix: 'zs_story_', legacyPrefix: 'story', catalog: 'story', mode: 'sequence', noun: 'story',
      done: function(data, u) { return (data.storiesRead || []).indexOf(u.i) !== -1; },
      apply: function(data, units, count) {
        data.storiesRead = _idsUpTo(units, count);
        data.totalStars = count * 3;
        return data;
      }
    },

    {
      id: 'bible', label: 'Bible Explorer', icon: '📖', href: 'bible-explorer.html',
      prefix: 'zs_bible_', catalog: 'bible', mode: 'sequence', noun: 'story',
      done: function(data, u) { return (data.stories || []).indexOf(u.i) !== -1; },
      apply: function(data, units, count) {
        data.stories = _idsUpTo(units, count);
        var stars = data.storyStars || {};
        data.storyStars = {};
        units.slice(0, count).forEach(function(u) {
          data.storyStars[u.i] = stars[u.i] > 0 ? stars[u.i] : 3;
        });
        return data; // memorised verses and book quizzes are left alone
      }
    },

    {
      id: 'vocab', label: 'Vocabulario Vivo', icon: '📚', href: 'vocabulario-vivo.html',
      prefix: 'zs_vocab_', catalog: 'vocab', mode: 'sequence', noun: 'root',
      done: function(data, u) { return (data.seenRoots || []).indexOf(u.i) !== -1; },
      apply: function(data, units, count) {
        data.seenRoots = _idsUpTo(units, count);
        return data;
      }
    },

    {
      id: 'civics', label: 'Civics Lab', icon: '🏛️', href: 'civics-lab.html',
      prefix: 'zs_civics_', catalog: 'civics', mode: 'sequence', noun: 'topic',
      done: function(data, u) {
        var list = u.k === 'branch' ? (data.branches || []) : (data.institutions || []);
        return list.indexOf(u.i) !== -1;
      },
      apply: function(data, units, count) {
        var done = units.slice(0, count);
        data.branches = done.filter(function(u) { return u.k === 'branch'; }).map(function(u) { return u.i; });
        data.institutions = done.filter(function(u) { return u.k === 'inst'; }).map(function(u) { return u.i; });
        return data;
      }
    },

    {
      id: 'lab', label: 'Lab Explorer', icon: '🔬', href: 'lab-explorer.html',
      prefix: 'zs_lab_', legacyPrefix: 'lab', catalog: 'lab', mode: 'sequence', noun: 'lab',
      done: function(data, u) { return !!(data[u.i] && data[u.i].stars > 0); },
      apply: function(data, units, count) {
        _applyMap(data, units, count, function(prev, u) {
          return {
            completed: prev.completed || u.n || 1,
            stars: prev.stars > 0 ? prev.stars : 3
          };
        });
        data.totalStars = units.slice(0, count).reduce(function(sum, u) {
          return sum + ((data[u.i] || {}).stars || 0);
        }, 0);
        return data;
      }
    },

    {
      id: 'guitar', label: 'Guitar Jam', icon: '🎸', href: 'guitar-jam.html',
      prefix: 'zs_guitar_', catalog: 'guitar', mode: 'sequence', noun: 'song',
      done: function(data, u) {
        return (data.songsCompleted || []).some(function(s) { return s.songId === u.i; });
      },
      apply: function(data, units, count) {
        var prev = data.songsCompleted || [];
        data.songsCompleted = units.slice(0, count).map(function(u) {
          var was = prev.filter(function(s) { return s.songId === u.i; })[0];
          return { songId: u.i, bestStars: (was && was.bestStars) || 3 };
        });
        data.chordsLearned = data.chordsLearned || [];
        return data;
      }
    },

    {
      id: 'art', label: 'Art Studio', icon: '🎨', href: 'art-studio.html',
      prefix: 'zs_art_', catalog: 'art', mode: 'sequence', noun: 'lesson',
      done: function(data, u) { return (data.lessonsCompleted || []).indexOf(u.i) !== -1; },
      apply: function(data, units, count) {
        data.lessonsCompleted = _idsUpTo(units, count);
        return data; // the gallery of drawings is not progress — keep it
      },
      clear: function(data) {
        return { gallery: data.gallery || [], totalStars: 0, lessonsCompleted: [] };
      }
    },

    {
      id: 'world', label: 'World Explorer', icon: '🌍', href: 'world-explorer.html',
      prefix: 'zs_world_', legacyPrefix: 'world', catalog: 'world', mode: 'sequence', noun: 'country',
      done: function(data, u) { return (data.visited || []).indexOf(u.i) !== -1; },
      apply: function(data, units, count) {
        data.visited = _idsUpTo(units, count);
        data.quizDone = data.quizDone || [];
        data.totalStars = count + data.quizDone.length;
        return data;
      }
    },

    {
      id: 'chess', label: 'Chess Quest', icon: '♟️', href: 'chess-quest.html',
      prefix: 'zs_chess_', catalog: 'chess', mode: 'sequence', noun: 'puzzle',
      // Chess Quest keeps a solved count, not a per-puzzle record, so a
      // unit's id is its 1-based place in the puzzle ladder.
      done: function(data, u) { return (data.puzzlesSolved || 0) >= u.i; },
      apply: function(data, units, count) {
        data.puzzlesSolved = count;
        return data;
      }
    },

    // ── Tally-shaped progress: reset only ─────────────────────────
    { id: 'faith',    label: 'Fe Explorador',    icon: '⛪',  href: 'fe-explorador.html',    prefix: 'zs_fe_',       mode: 'reset' },
    { id: 'guess',    label: 'Guess Quest',      icon: '🎯',  href: 'guess-quest.html',      prefix: 'zs_guess_',    mode: 'reset' },
    { id: 'atlas',    label: 'World Atlas',      icon: '🗺️',  href: 'world-atlas.html',      prefix: 'zs_atlas_',    mode: 'reset' },
    { id: 'money',    label: 'Money Master',     icon: '💰',  href: 'money-master.html',     prefix: 'zs_money_',    mode: 'reset' },
    { id: 'invest',   label: 'Invest Quest',     icon: '📈',  href: 'invest-quest.html',     prefix: 'zs_invest_',   mode: 'reset' },
    { id: 'quest',    label: 'Quest Adventure',  icon: '🧗',  href: 'quest-adventure.html',  prefix: 'zs_quest_',    mode: 'reset', legacyPrefix: 'quest' },
    { id: 'bmcheck',  label: 'Book & Movie Check', icon: '🔍', href: 'book-movie-check.html', prefix: 'zs_bmcheck_', mode: 'reset' },
    { id: 'worldcup', label: 'World Cup 2026',   icon: '🏆',  href: 'world-cup.html',        prefix: 'zs_worldcup_', mode: 'reset' },
    { id: 'sports',   label: 'Sports Arena',     icon: '🏓',  href: 'sports-arena.html',     prefix: 'zs_sports_',   mode: 'reset' },
    { id: 'move',     label: 'Move Quest',       icon: '💪',  href: 'move-quest.html',       prefix: 'zs_move_',     mode: 'reset' },

    // ── Learn-by-doing apps: reset only ───────────────────────────
    { id: 'circuit',    label: 'Circuit Lab',       icon: '⚡',  href: 'circuit-lab.html',       prefix: 'zs_circuit_',    mode: 'reset' },
    { id: 'engineer',   label: 'Little Engineer',   icon: '🌉',  href: 'little-engineer.html',   prefix: 'zs_engineer_',   mode: 'reset' },
    { id: 'negocio',    label: 'Mi Negocio',        icon: '🥟',  href: 'mi-negocio.html',        prefix: 'zs_negocio_',    mode: 'reset' },
    { id: 'euclid',     label: "Euclid's Workshop", icon: '📐',  href: 'euclid-workshop.html',   prefix: 'zs_euclid_',     mode: 'reset' },
    { id: 'cocina',     label: 'Cocina Lab',        icon: '👩‍🍳', href: 'cocina-lab.html',        prefix: 'zs_cocina_',     mode: 'reset' },
    { id: 'marinero',   label: 'Marinero',          icon: '🪢',  href: 'marinero.html',          prefix: 'zs_marinero_',   mode: 'reset' },
    { id: 'naturaleza', label: 'Explorador de Naturaleza', icon: '🦅', href: 'naturaleza.html', prefix: 'zs_naturaleza_', mode: 'reset' },
    { id: 'secretos',   label: 'Mensajes Secretos', icon: '🔐',  href: 'mensajes-secretos.html', prefix: 'zs_secretos_',   mode: 'reset' },
    { id: 'clock',      label: '¿Qué Hora Es?',     icon: '🕰️',  href: 'que-hora-es.html',       prefix: 'zs_clock_',      mode: 'reset' },
    { id: 'dictado',    label: 'Dictado',           icon: '✍️',  href: 'dictado.html',           prefix: 'zs_dictado_',    mode: 'reset' },
    { id: 'calculo',    label: 'Cálculo Rápido',    icon: '🧮',  href: 'calculo-rapido.html',    prefix: 'zs_calculo_',    mode: 'reset' }
  ];
  APPS.push({ id: 'codelab', label: 'Code Lab', icon: '🐢', href: 'code-lab.html', prefix: 'zs_codelab_', mode: 'reset' });
  // Lógica keeps the best stars per puzzle level and the daily streak; it can only be cleared.
  APPS.push({ id: 'logica', label: 'Lógica', icon: '🧩', href: 'logica.html', prefix: 'zs_logica_', mode: 'reset' });
  // Type Quest: the key lessons are a ladder (zs_typing_<kid>: ls:{ id:{ s, w, a, n } }).
  // Setting a position marks the lessons before it done; passages, words and the rank stay.
  APPS.push({
    id: 'typing', label: 'Type Quest', icon: '⌨️', href: 'type-quest.html',
    prefix: 'zs_typing_', catalog: 'typing', mode: 'sequence', noun: 'lesson',
    done: function(data, u) { var l = (data.ls || {})[u.i]; return !!(l && l.s > 0); },
    apply: function(data, units, count) {
      data.ls = data.ls || {};
      units.forEach(function(u, idx) {
        if (idx < count) { var l = data.ls[u.i] = data.ls[u.i] || {}; if (!(l.s > 0)) { l.s = 2; l.n = l.n || 1; } }
        else delete data.ls[u.i];
      });
      data.v = 1;
      return data;
    },
    clear: function(data) { data.ls = {}; return data; }
  });
  // A reset stamps r (the time), so sync drops the older games instead of
  // merging them back in (see _mergeTrivia in sync.js).
  // Oído y Ritmo keeps the best stars (0–3) of a round of each game (g);
  // the daily-session streak is left alone.
  APPS.push({
    id: 'oido', label: 'Oído y Ritmo', icon: '👂', href: 'oido-ritmo.html',
    prefix: 'zs_oido_', catalog: 'oido', mode: 'sequence', noun: 'game',
    done: function(data, u) { return ((data.g || {})[u.i] | 0) > 0; },
    apply: function(data, units, count) {
      data.g = data.g && typeof data.g === 'object' ? data.g : {};
      units.forEach(function(u, idx) {
        if (idx < count) { if (!((data.g[u.i] | 0) > 0)) data.g[u.i] = 3; }
        else delete data.g[u.i];
      });
      data.v = 1;
      return data;
    }
  });
  APPS.push({ id: 'trivia', label: 'Trivia Familiar', icon: '🎲', href: 'trivia-familiar.html', prefix: 'zs_trivia_', mode: 'reset',
    clear: function() { return { v: 1, r: Date.now() }; } });

  // Lector keeps a ladder of levels for each language in one saved blob
  // (zs_lector_<kid>: lv:{ es2:{sounds,syll,build,read}, … }, books:{…}).
  // A level counts as done when every practice in it has 2+ stars.
  function _lectorApp(lang, label) {
    function acts(u) { return String(u.k || '').split(',').filter(Boolean); }
    return {
      id: 'lector-' + lang, label: 'Lector — ' + label, icon: '📖', href: 'lector.html',
      prefix: 'zs_lector_', catalog: 'lector_' + lang, mode: 'sequence', noun: 'level',
      done: function(data, u) {
        var L = (data.lv || {})[u.i] || {};
        return acts(u).every(function(a) { return (L[a] | 0) >= 2; });
      },
      apply: function(data, units, count) {
        data.lv = data.lv || {};
        units.forEach(function(u, idx) {
          if (idx < count) {
            var L = data.lv[u.i] = data.lv[u.i] || {};
            acts(u).forEach(function(a) { if ((L[a] | 0) < 2) L[a] = 3; });
          } else delete data.lv[u.i];
        });
        return data;                 // books and their stars are left alone
      },
      clear: function(data) {
        var out = { v: 1, lv: {}, books: {} }, k;
        if (data.lang) out.lang = data.lang;
        for (k in (data.lv || {})) if (k.indexOf(lang) !== 0) out.lv[k] = data.lv[k];
        for (k in (data.books || {})) if (k.indexOf(lang + '-') !== 0) out.books[k] = data.books[k];
        return out;
      }
    };
  }
  APPS.push(_lectorApp('es', 'Español'), _lectorApp('en', 'English'));
  // Taller de Máquinas keeps the best stars of each challenge (ch) and
  // chain-reaction level (cr); the machines a kid has tried (seen) and
  // their saved designs are left alone.
  APPS.push({
    id: 'taller', label: 'Taller de Máquinas', icon: '⚙️', href: 'taller-maquinas.html',
    prefix: 'zs_taller_', catalog: 'taller', mode: 'sequence', noun: 'challenge',
    done: function(data, u) { var box = (u.k === 'cr' ? data.cr : data.ch) || {}; return (box[u.i] | 0) > 0; },
    apply: function(data, units, count) {
      data.ch = data.ch && typeof data.ch === 'object' ? data.ch : {};
      data.cr = data.cr && typeof data.cr === 'object' ? data.cr : {};
      units.forEach(function(u, idx) {
        var box = u.k === 'cr' ? data.cr : data.ch;
        if (idx < count) { if (!((box[u.i] | 0) > 0)) box[u.i] = 3; }
        else delete box[u.i];
      });
      data.v = 1;
      return data;
    }
  });

  // Escritura keeps a ladder of letter sets for each style in one blob
  // (zs_escritura_<kid>: L:{ 'print:A': 0..3, 'cursive:a': … }, W:{…}, dict:{…}).
  // A set counts as done when every letter in it has 2+ stars.
  function _escrituraApp(style, label) {
    function letters(u) { return String(u.k || '').split(',').filter(Boolean); }
    return {
      id: 'escritura-' + style, label: 'Escritura — ' + label, icon: '✒️', href: 'escritura.html',
      prefix: 'zs_escritura_', catalog: 'escritura_' + style, mode: 'sequence', noun: 'set',
      done: function(data, u) {
        var L = data.L || {};
        return letters(u).every(function(c) { return (L[style + ':' + c] | 0) >= 2; });
      },
      apply: function(data, units, count) {
        data.L = data.L || {};
        units.forEach(function(u, idx) {
          letters(u).forEach(function(c) {
            var k = style + ':' + c;
            if (idx < count) { if ((data.L[k] | 0) < 2) data.L[k] = 2; }
            else delete data.L[k];
          });
        });
        return data;                 // words and dictation are left alone
      },
      clear: function(data) {
        var out = { v: 1, L: {}, W: {}, dict: {}, rounds: data.rounds || 0 }, k;
        if (data.style) out.style = data.style;
        if (data.last) out.last = data.last;
        ['L', 'W', 'dict'].forEach(function(part) {
          for (k in (data[part] || {})) if (k.indexOf(style + ':') !== 0) out[part][k] = data[part][k];
        });
        return out;
      }
    };
  }
  APPS.push(_escrituraApp('print', 'Imprenta (print)'), _escrituraApp('cursive', 'Cursiva (cursive)'));
  APPS.push({ id: 'mapa', label: 'Misiones de Mapa', icon: '🧭', href: 'misiones-mapa.html', prefix: 'zs_mapa_', mode: 'reset' });
  APPS.push({ id: 'linea', label: 'Línea del Tiempo', icon: '🏛️', href: 'linea-del-tiempo.html', prefix: 'zs_linea_', mode: 'reset' });
  // Examen y Virtudes keeps a journal, not a ladder: it can only be cleared.
  APPS.push({ id: 'examen', label: 'Examen y Virtudes', icon: '🙏', href: 'examen.html', prefix: 'zs_examen_', mode: 'reset' });
  // Árbol familiar has no ladder to set: its quiz stars, pages seen and map can only be cleared.
  APPS.push({ id: 'huerto', label: 'Huerto', icon: '🌱', href: 'huerto.html', prefix: 'zs_huerto_', mode: 'reset' });
  // Seguro y Listo: the lessons are a ladder (zs_seguro_<kid>: les:{ id: 0..3 }).
  // Setting a position marks the lessons before it done; the practice games,
  // the kit check and the parent-checked drills are left alone.
  APPS.push({
    id: 'seguro', label: 'Seguro y Listo', icon: '🛟', href: 'seguro.html',
    prefix: 'zs_seguro_', catalog: 'seguro', mode: 'sequence', noun: 'topic',
    done: function(data, u) { return ((data.les || {})[u.i] | 0) > 0; },
    apply: function(data, units, count) {
      data.les = data.les && typeof data.les === 'object' ? data.les : {};
      units.forEach(function(u, idx) {
        if (idx < count) { if (!((data.les[u.i] | 0) > 0)) data.les[u.i] = 3; }
        else delete data.les[u.i];
      });
      data.v = 1;
      return data;
    }
  });
  // Memoriza keeps the Leitner box of every text; a reset clears what was
  // learned but keeps the texts a parent added (custom) and the language filter.
  APPS.push({ id: 'memoriza', label: 'Memoriza', icon: '🧠', href: 'memoriza.html', prefix: 'zs_memoriza_', mode: 'reset',
    clear: function(d) { var out = { v: 1, it: {} }; if (d && Array.isArray(d.custom)) out.custom = d.custom; if (d && d.lf) out.lf = d.lf; return out; } });
  // Sky Explorer keeps sightings a parent confirmed, constellations found and quiz bests: no ladder, only a reset.
  // Peques: the toddler corner's activities, each finished once (done);
  // the days played are left alone.
  APPS.push({
    id: 'peques', label: 'Peques', icon: '🧸', href: 'peques.html',
    prefix: 'zs_peques_', catalog: 'peques', mode: 'sequence', noun: 'activity',
    done: function(data, u) { return !!(data.done || {})[u.i]; },
    apply: function(data, units, count) {
      data.done = data.done && typeof data.done === 'object' ? data.done : {};
      var d = new Date(), today = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
      units.forEach(function(u, idx) {
        if (idx < count) { if (!data.done[u.i]) data.done[u.i] = today; }
        else delete data.done[u.i];
      });
      data.v = 1;
      return data;
    }
  });
  APPS.push({ id: 'sky', label: 'Sky Explorer', icon: '🔭', href: 'sky-explorer.html', prefix: 'zs_sky_', mode: 'reset' });
  APPS.push({ id: 'arbol', label: 'Árbol familiar', icon: '🌳', href: 'arbol-familiar.html', prefix: 'zs_arbol_', mode: 'reset' });

  var _byId = {};
  APPS.forEach(function(a) { _byId[a.id] = a; });

  function _worldNumber(group) {
    var m = /(\d+)/.exec(group || '');
    return m ? parseInt(m[1], 10) : 1;
  }

  // Where the current unit sits inside its own group, 1-based — what
  // Little Maestro shows as "World 3 · Song 7".
  function _positionInGroup(units, index) {
    var group = units[index].g;
    var n = 0;
    for (var i = 0; i <= index; i++) if (units[i].g === group) n++;
    return n;
  }

  // ── Public API ──────────────────────────────────────────────────

  function getApp(appId) { return _byId[appId] || null; }

  function unitsFor(app) {
    if (app.units) return app.units;
    if (!app.catalog) return [];
    return (window.ZSProgressCatalog || {})[app.catalog] || [];
  }

  // Where a kid stands in one app.
  //   doneCount   how many units count as finished
  //   index       the unit they are on (== doneCount), total when finished
  //   current     that unit, or null when everything is done
  //   hasData     whether the app has saved anything for this kid at all
  function getState(kidName, appId) {
    var app = getApp(appId);
    if (!app) return null;
    var key = _storageKey(app, kidName);
    var data = _read(app, kidName);
    var hasData = !!(key && localStorage.getItem(key));

    if (app.mode !== 'sequence') {
      return { app: app, mode: 'reset', hasData: hasData, units: [], total: 0, doneCount: 0, index: 0, current: null };
    }

    var units = unitsFor(app);
    // Read the ladder as a position, not a scattered set: the first
    // unit they have not finished is the one they are working on.
    var doneCount = 0;
    while (doneCount < units.length && app.done(data, units[doneCount])) doneCount++;

    return {
      app: app,
      mode: 'sequence',
      hasData: hasData,
      units: units,
      total: units.length,
      doneCount: doneCount,
      index: doneCount,
      current: units[doneCount] || null
    };
  }

  // Put a kid at `index` — they are working on units[index], and
  // everything before it counts as done. index === units.length marks
  // the whole app finished.
  function setPosition(kidName, appId, index) {
    var app = getApp(appId);
    if (!app || app.mode !== 'sequence') return false;
    var units = unitsFor(app);
    var count = Math.max(0, Math.min(units.length, parseInt(index, 10) || 0));
    var data = app.apply(_read(app, kidName), units, count);
    return _write(app, kidName, data);
  }

  // Wipe one app for one kid. Writes an empty record rather than
  // removing the key, so the cleared state is what syncs to the other
  // devices instead of them pushing the old progress back.
  function reset(kidName, appId) {
    var app = getApp(appId);
    if (!app) return false;
    var fresh = app.clear ? app.clear(_read(app, kidName)) : {};
    return _write(app, kidName, fresh);
  }

  function resetAll(kidName) {
    var n = 0;
    APPS.forEach(function(a) { if (reset(kidName, a.id)) n++; });
    return n;
  }

  // Everything the Progress Manager needs to draw one kid's row set.
  function summary(kidName) {
    return APPS.map(function(a) { return getState(kidName, a.id); });
  }

  return {
    APPS: APPS,
    getApp: getApp,
    unitsFor: unitsFor,
    kidKey: kidKey,
    getState: getState,
    setPosition: setPosition,
    reset: reset,
    resetAll: resetAll,
    summary: summary
  };
})();

if (typeof window !== 'undefined') window.ProgressAdmin = ProgressAdmin;
