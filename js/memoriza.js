/* ================================================================
   MEMORIZA 🧠 — learning things by heart (ages 4 to 12)

   Packs: prayers, poems, Bible verses, times tables, capitals, and the
   texts a parent adds for this kid (behind the parent PIN).

   Every text is learned in four steps, then kept with spaced repetition:
     1 Escuchar  read along while the device reads it out, line by line
     2 Completar fill in the missing words
     3 Primeras letras  only the first letters; say each line, then check
     4 De memoria  nothing on screen: say it (and check each line) or,
                 from age 9, type the first letter of every word
   Step 4 done well = learned: box 1 of the Leitner box, due tomorrow
   (js/memoriza-engine.js has the schedule). A parent can hear the kid
   recite it and confirm with the PIN: a gold seal and a star.
   Missed lines go to Repaso del día (js/review.js).

   Per kid: zs_memoriza_<kid> (see js/memoriza-engine.js). Stars: the
   'memoriza' rule in APP_STAR_CONFIGS (js/auth.js).
   ================================================================ */

var Memoriza = (function () {
  'use strict';

  var E = MemorizaEngine, D = MemorizaData, A = MemorizaArt;
  var PREFIX = 'zs_memoriza_', APP = 'Memoriza', ICON = '🧠';
  var TIERS = { beginner: 0, intermediate: 1, advanced: 2, expert: 3 };

  var data = null, user = null, tier = 'intermediate', tierN = 1, root = null;
  var items = [], byId = {};
  var S = { view: 'home', pack: null, item: null, unlocked: false, play: 0, run: null, queue: null, aloud: false };
  var seedBase = 0, seedN = 0;

  // ── storage ─────────────────────────────────────────────────
  function key() { return typeof getUserAppKey === 'function' ? getUserAppKey(PREFIX) : null; }
  function load() {
    var k = key(), d = null;
    if (k) { try { d = JSON.parse(localStorage.getItem(k)); } catch (e) { d = null; } }
    return E.migrate(d);
  }
  function save() {
    var k = key();
    if (!k) return;
    data.last = E.dateKey();
    try { localStorage.setItem(k, JSON.stringify(data)); } catch (e) {}
    if (typeof CloudSync !== 'undefined' && CloudSync.online) { try { CloudSync.push(k); } catch (e) {} }
    var tot = document.getElementById('mz-total');
    if (tot) tot.textContent = '★ ' + totalStars();
  }
  function totalStars() {
    if (typeof getAppStars === 'function') { try { return getAppStars('memoriza', data); } catch (e) {} }
    return E.stars(data);
  }
  function today() { return E.dayNum(); }

  // ── small helpers ───────────────────────────────────────────
  function lang() { return typeof getKidLang === 'function' ? getKidLang() : 'en'; }
  function T(es, en) { if (es === en) return es; return typeof zsT === 'function' ? zsT(es, en) : en; }
  function P(pair) { return T(pair[0], pair[1]); }
  function lang1() { return lang() === 'en' ? 'en' : 'es'; }
  function T1(es, en) { return lang1() === 'es' ? es : en; }
  function sfx(n) { if (typeof SFX !== 'undefined' && SFX[n]) { try { SFX[n](); } catch (e) {} } }
  function log(msg) { if (typeof ActivityLog !== 'undefined') { try { ActivityLog.log(APP, ICON, msg); } catch (e) {} } }
  function seed() { seedN++; return (seedBase + seedN * 7919) >>> 0; }
  function voice(l) { return l === 'en' ? 'en-US' : 'es-CL'; }
  function canSpeak() {
    try { return typeof ZsTTS !== 'undefined' && ZsTTS.supported() && ZsTTS.getSettings().enabled; } catch (e) { return false; }
  }
  function stopSpeak() {
    S.play++;
    try { if (typeof ZsSpeak !== 'undefined' && ZsSpeak.stop) ZsSpeak.stop(); else if (typeof ZsTTS !== 'undefined') ZsTTS.stop(); } catch (e) {}
  }
  function toast(msg) { if (typeof ZsDialog !== 'undefined' && ZsDialog.toast) ZsDialog.toast(msg); }

  function h(tag, attrs, kids) {
    var el = document.createElement(tag), k;
    if (attrs) for (k in attrs) {
      var v = attrs[k];
      if (v === false || v === null || v === undefined) continue;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k === 'html') el.innerHTML = v;          // only our own SVG / fixed strings
      else if (k.indexOf('on') === 0 && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    }
    (kids || []).forEach(function (c) { if (c) el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return el;
  }
  function clear(el) { if (typeof ZsCanvas !== 'undefined' && ZsCanvas.releaseIn) { try { ZsCanvas.releaseIn(el); } catch (e) {} } while (el.firstChild) el.removeChild(el.firstChild); }
  // A paragraph the read-aloud button can say (in one language).
  function sayP(cls, es, en, auto) {
    return h('p', { class: cls, 'data-speak': T1(es, en), 'data-speak-auto': auto ? '' : null, text: T(es, en) });
  }
  function btn(cls, label, onclick, extra) {
    var a = { type: 'button', class: 'mz-btn ' + (cls || ''), onclick: onclick };
    if (extra) for (var k in extra) a[k] = extra[k];
    var b = h('button', a);
    if (typeof label === 'string') b.textContent = label; else (label || []).forEach(function (c) { if (c) b.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return b;
  }
  function svgSpan(cls, html) { return h('span', { class: cls, html: html }); }
  function show(nodes) {
    stopSpeak();
    clear(root);
    nodes.forEach(function (n) { if (n) root.appendChild(n); });
    try { window.scrollTo(0, 0); } catch (e) {}
    if (typeof ZsSpeak !== 'undefined' && ZsSpeak.refresh) { try { ZsSpeak.refresh(); } catch (e) {} }
  }

  // ── the catalog for this kid ────────────────────────────────
  function atlas() { return typeof WORLD_ATLAS_DATA !== 'undefined' ? WORLD_ATLAS_DATA : null; }
  function rebuild() {
    items = E.forLang(E.catalog(data, atlas()), lang());
    byId = {};
    items.forEach(function (it) { byId[it.id] = it; });
  }
  // Kids with both languages can narrow the list (saved as data.lf).
  function langFilter() { return lang() === 'both' ? (data.lf === 'es' || data.lf === 'en' ? data.lf : 'all') : 'all'; }
  function visible(packId) {
    var lf = langFilter();
    return items.filter(function (it) { return it.pack === packId && (lf === 'all' || !it.lang || it.lang === lf); });
  }
  function itemLang(it) { return E.itemLang(it, lang()); }
  function titleOf(it) { return E.titleOf(it, lang()); }
  function linesOf(it) { return it.lines(itemLang(it)); }
  function recOf(id) { return data.it[id] || null; }
  function fits(it) { return (it.tier | 0) <= tierN; }
  function subOf(it) {
    var l = itemLang(it);
    if (it.pack === 'bible') return it.ref + ' · ' + (it.src === 'dr' ? 'Douay-Rheims' : 'Reina-Valera 1909');
    if (it.pack === 'tables') return T('10 multiplicaciones', '10 facts');
    if (it.pack === 'capitals') return linesOf(it).length + ' ' + T('países', 'countries');
    var by = it.by ? it.by + (it.year ? ' (' + it.year + ')' : it.era ? ' (' + P(it.era) + ')' : '') : '';
    return by || (it.custom ? T('Agregado por tus papás', 'Added by your parents') : (l === 'es' ? 'Español' : 'English'));
  }
  function statusText(st) {
    return {
      'new': T('Nuevo', 'New'), learning: T('Aprendiendo', 'Learning'), learned: T('Aprendido', 'Learned'),
      due: T('Para repasar', 'To review'), strong: T('Bien guardado', 'Well kept')
    }[st];
  }
  function memoryMode() { return (tierN >= 2 && !S.aloud) ? 'type' : 'check'; }

  // ── header ──────────────────────────────────────────────────
  function header(back, title) {
    return h('div', { class: 'mz-head' }, [
      back ? h('button', { type: 'button', class: 'mz-back', 'aria-label': T('Volver', 'Back'), onclick: back, text: '‹' }) : null,
      h('div', { class: 'mz-brand' }, [svgSpan('mz-brand-ico', A.pack('poems')), h('span', { text: title || 'Memoriza' })]),
      h('span', { class: 'mz-total', id: 'mz-total', text: '★ ' + totalStars() })
    ]);
  }

  // ── home ────────────────────────────────────────────────────
  function showHome() {
    S.view = 'home'; S.pack = null; S.item = null; S.run = null; S.unlocked = false;
    rebuild();
    var day = today();
    var all = items.filter(function (it) { return langFilter() === 'all' || !it.lang || it.lang === langFilter(); });
    var due = E.dueIds(data, day, all.map(function (it) { return it.id; }));
    var learning = all.filter(function (it) { var r = recOf(it.id); return r && r.st > 0 && !(r.box > 0); });

    var hero = h('section', { class: 'mz-hero' }, [
      svgSpan('mz-hero-art', A.hero()),
      h('div', { class: 'mz-hero-txt' }, [
        h('h1', { class: 'mz-h1', text: T('Aprende de memoria', 'Learn by heart') }),
        sayP('mz-lead', 'Oraciones, poemas, versículos, tablas y capitales. Un poquito cada día y se quedan para siempre.',
          'Prayers, poems, verses, times tables and capitals. A little every day, and they stay for good.', true)
      ])
    ]);

    var todayCard;
    if (due.length) {
      todayCard = h('section', { class: 'mz-today due' }, [
        svgSpan('mz-today-ico', A.icon('repeat')),
        h('div', {}, [
          h('div', { class: 'mz-today-k', text: T('Para hoy', 'For today') }),
          h('div', { class: 'mz-today-t', id: 'mz-due', text: due.length === 1 ? T('1 texto para repasar', '1 text to review') : T(due.length + ' textos para repasar', due.length + ' texts to review') })
        ]),
        btn('mz-primary', T('Repasar', 'Review'), function () { startReview(due); }, { id: 'mz-review-go' })
      ]);
    } else if (learning.length) {
      var nx = learning[0];
      todayCard = h('section', { class: 'mz-today' }, [
        svgSpan('mz-today-ico', A.icon('bulb')),
        h('div', {}, [
          h('div', { class: 'mz-today-k', text: T('Sigue aprendiendo', 'Keep learning') }),
          h('div', { class: 'mz-today-t', text: titleOf(nx) })
        ]),
        btn('mz-primary', T('Seguir', 'Continue'), function () { showItem(nx.id); })
      ]);
    } else {
      todayCard = h('section', { class: 'mz-today' }, [
        svgSpan('mz-today-ico', A.icon('bulb')),
        h('div', {}, [
          h('div', { class: 'mz-today-k', text: T('Para hoy', 'For today') }),
          h('div', { class: 'mz-today-t', id: 'mz-due', text: T('Nada para repasar. ¡Elige algo nuevo!', 'Nothing to review. Pick something new!') })
        ])
      ]);
    }

    // The six drawers of the box.
    var counts = [0, 0, 0, 0, 0, 0], learnedN = 0;
    all.forEach(function (it) { var r = recOf(it.id); if (r && r.box > 0) { counts[Math.min(5, r.box - 1)]++; learnedN++; } });
    var boxRow = h('section', { class: 'mz-boxes', 'aria-label': T('La caja de la memoria', 'The memory box') }, [
      h('div', { class: 'mz-boxes-top' }, [
        h('h2', { class: 'mz-h2', text: T('Tu caja de la memoria', 'Your memory box') }),
        h('span', { class: 'mz-muted', text: learnedN + ' ' + (learnedN === 1 ? T('aprendido', 'learned') : T('aprendidos', 'learned')) })
      ]),
      svgSpan('mz-boxes-art', A.boxes(counts)),
      h('p', { class: 'mz-note zs-extra', text: T('Cada vez que lo dices bien, sube una caja y vuelve más tarde: 1, 2, 4, 8, 16 y 32 días.',
        'Each time you say it right it moves up a box and comes back later: 1, 2, 4, 8, 16 and 32 days.') })
    ]);

    var chips = null;
    if (lang() === 'both') {
      var lf = langFilter();
      chips = h('div', { class: 'mz-chips', role: 'group', 'aria-label': T('Idioma', 'Language') },
        [['all', 'Los dos · Both'], ['es', 'Español'], ['en', 'English']].map(function (c) {
          return h('button', { type: 'button', class: 'mz-chip' + (lf === c[0] ? ' on' : ''), 'aria-pressed': lf === c[0] ? 'true' : 'false', text: c[1],
            onclick: function () { data.lf = c[0]; save(); showHome(); } });
        }));
    }

    var grid = h('div', { class: 'mz-packs' }, D.PACKS.map(function (p) {
      var list = visible(p.id), n = list.length, done = list.filter(function (it) { return E.learned(recOf(it.id)); }).length;
      var pct = n ? Math.round(done / n * 100) : 0;
      return h('button', { type: 'button', class: 'mz-pack mz-pack-' + p.id, 'data-pack': p.id, onclick: function () { showPack(p.id); } }, [
        svgSpan('mz-pack-art', A.pack(p.id)),
        h('span', { class: 'mz-pack-t', text: P(p.t) }),
        h('span', { class: 'mz-pack-n', text: p.id === 'custom' && !n ? T('Vacío por ahora', 'Empty for now') : done + ' / ' + n }),
        h('span', { class: 'mz-bar', 'aria-hidden': 'true' }, [h('i', { style: 'width:' + pct + '%' })])
      ]);
    }));

    show([
      header(null),
      hero,
      todayCard,
      chips,
      h('h2', { class: 'mz-h2', text: T('¿Qué quieres aprender?', 'What do you want to learn?') }),
      grid,
      boxRow,
      h('div', { class: 'mz-foot' }, [btn('mz-ghost', [svgSpan('mz-ico', A.icon('lock')), T(' Para papás', ' For parents')], askPin, { id: 'mz-parents' })])
    ]);
  }

  // ── a pack ──────────────────────────────────────────────────
  function showPack(id) {
    S.view = 'pack'; S.pack = id;
    rebuild();
    var p = D.PACKS.filter(function (x) { return x.id === id; })[0];
    if (!p) return showHome();
    var list = visible(id).slice();
    // The ones that fit this kid's age first (the order within stays).
    list.sort(function (a, b) { return (fits(b) ? 1 : 0) - (fits(a) ? 1 : 0); });
    var day = today();
    var rows = list.map(function (it) {
      var r = recOf(it.id), st = E.status(r, day);
      var dots = h('span', { class: 'mz-dots', 'aria-label': T('Pasos hechos: ', 'Steps done: ') + ((r && r.st) | 0) + ' / 4' });
      for (var i = 1; i <= 4; i++) dots.appendChild(h('i', { class: (r && r.st >= i) ? 'on' : '' }));
      return h('button', { type: 'button', class: 'mz-row', 'data-item': it.id, onclick: function () { showItem(it.id); } }, [
        h('span', { class: 'mz-row-main' }, [
          h('span', { class: 'mz-row-t', text: titleOf(it) }),
          h('span', { class: 'mz-row-s', text: subOf(it) })
        ]),
        h('span', { class: 'mz-row-side' }, [
          fits(it) && tierN < 2 && !it.custom ? h('span', { class: 'mz-badge', text: T('Para ti', 'For you') }) : null,
          r && r.ver ? svgSpan('mz-seal-sm', A.seal(20)) : null,
          h('span', { class: 'mz-status st-' + st, text: statusText(st) }),
          dots
        ])
      ]);
    });
    var body = [header(showHome, P(p.t)), h('section', { class: 'mz-pack-head' }, [svgSpan('mz-pack-art big', A.pack(id)), sayP('mz-lead', p.d[0], p.d[1])])];
    if (id === 'bible') {
      body.push(h('p', { class: 'mz-note', text: T('Traducciones de dominio público: ' + D.SOURCES.rv[0] + '; en inglés, ' + D.SOURCES.dr[0] + '. Los Salmos de Douay-Rheims van numerados como en la Vulgata: entre paréntesis, el número de otras Biblias.',
        'Public-domain translations: ' + D.SOURCES.dr[1] + '; in Spanish, ' + D.SOURCES.rv[1] + '. Douay-Rheims numbers the Psalms as the Vulgate does; the number in other Bibles is in brackets.') }));
    }
    if (id === 'custom' && !list.length) {
      body.push(h('div', { class: 'mz-empty' }, [
        sayP('mz-txt', 'Aquí aparecen los textos que tus papás agreguen para ti: un poema para el colegio, un discurso, lo que quieras aprender.',
          'Texts your parents add for you show up here: a poem for school, a speech, anything you want to learn.'),
        btn('mz-ghost', [svgSpan('mz-ico', A.icon('lock')), T(' Para papás', ' For parents')], askPin)
      ]));
    }
    body.push(h('div', { class: 'mz-list' }, rows));
    show(body);
  }

  // ── an item ─────────────────────────────────────────────────
  var STEP_TXT = {
    1: { t: ['Escuchar y leer', 'Listen and read'], d: ['Léelo mientras lo escuchas.', 'Read it while you listen.'] },
    2: { t: ['Completar', 'Fill in'], d: ['Pon las palabras que faltan.', 'Put in the missing words.'] },
    3: { t: ['Primeras letras', 'First letters'], d: ['Solo ves la primera letra. Dilo y comprueba.', 'Only the first letters. Say it, then check.'] },
    4: { t: ['De memoria', 'By heart'], d: ['Sin mirar. ¡Tú puedes!', 'No peeking. You can do it!'] }
  };

  function showItem(id) {
    var it = byId[id];
    if (!it) { rebuild(); it = byId[id]; }
    if (!it) return showHome();
    S.view = 'item'; S.item = id; S.run = null;
    var r = recOf(id), day = today(), done = (r && r.st) | 0, learned = E.learned(r);
    var steps = h('div', { class: 'mz-steps' }, [1, 2, 3, 4].map(function (n) {
      var open = learned || n <= done + 1, isDone = done >= n, cls = 'mz-step' + (isDone ? ' done' : '') + (open ? '' : ' locked') + (!isDone && open ? ' next' : '');
      return h('button', { type: 'button', class: cls, 'data-step': n, disabled: open ? null : true,
        'aria-label': n + '. ' + P(STEP_TXT[n].t) + (isDone ? ' ✓' : open ? '' : ' (' + T('bloqueado', 'locked') + ')'),
        onclick: function () { startStep(id, n); } }, [
        h('span', { class: 'mz-step-n', text: String(n) }),
        svgSpan('mz-step-ico', A.step(n)),
        h('span', { class: 'mz-step-t' }, [h('b', { text: P(STEP_TXT[n].t) }), h('small', { class: 'zs-extra', text: P(STEP_TXT[n].d) })]),
        svgSpan('mz-step-mark', isDone ? A.icon('check') : open ? '' : A.icon('lock'))
      ]);
    }));
    var info = [];
    if (learned) {
      var st = E.status(r, day), wait = Math.max(0, r.due - day);
      info.push(h('div', { class: 'mz-kept st-' + st }, [
        h('b', { text: statusText(st) }),
        h('span', { text: st === 'due' ? T('Le toca repaso hoy.', 'It is due for review today.') :
          (wait === 1 ? T('Próximo repaso: mañana', 'Next review: tomorrow') : T('Próximo repaso: en ' + wait + ' días', 'Next review: in ' + wait + ' days')) + ' · ' + T('Caja ', 'Box ') + r.box })
      ]));
      if (st === 'due') info.push(btn('mz-primary mz-wide', T('Repasar ahora', 'Review now'), function () { startReview([id]); }, { id: 'mz-review-one' }));
    }
    // The same text in the other language, for a kid who has both.
    var pair = null;
    if (it.pair && lang() === 'both') {
      var other = items.filter(function (x) { return x.pair === it.pair && x.id !== it.id; })[0];
      if (other) pair = btn('mz-link', (other.lang === 'en' ? 'English: ' : 'Español: ') + titleOf(other), function () { showItem(other.id); });
    }
    var recite = h('section', { class: 'mz-recite-card' + (r && r.ver ? ' ver' : '') }, [
      svgSpan('mz-recite-ico', A.seal(34)),
      h('div', {}, [
        h('b', { text: r && r.ver ? T('Recitado a papá o mamá', 'Recited to a parent') : T('Recítalo a papá o mamá', 'Recite it to a parent') }),
        h('span', { class: 'mz-muted', text: r && r.ver ? T('Sello de oro del ', 'Gold seal on ') + r.ver : T('Cuando lo sepas, un papá lo escucha y te da el sello de oro.', 'When you know it, a parent listens and gives you the gold seal.') })
      ]),
      btn('mz-ghost', r && r.ver ? T('Otra vez', 'Again') : T('Recitar', 'Recite'), function () { showRecite(id); }, { id: 'mz-recite' })
    ]);
    show([
      header(function () { showPack(it.pack); }, P(D.PACKS.filter(function (p) { return p.id === it.pack; })[0].t)),
      h('section', { class: 'mz-item-head' }, [
        svgSpan('mz-pack-art', A.pack(it.pack)),
        h('div', {}, [h('h1', { class: 'mz-h1', id: 'mz-item-title', text: titleOf(it) }), h('p', { class: 'mz-sub', text: subOf(it) })])
      ]),
      info.length ? h('div', { class: 'mz-info' }, info) : null,
      steps,
      pair,
      recite
    ]);
  }

  // ── running a step ──────────────────────────────────────────
  function startStep(id, n) {
    var it = byId[id];
    if (!it) return showHome();
    var run = { it: it, lang: itemLang(it), lines: linesOf(it), step: n, review: false, seed: seed() };
    S.run = run; S.view = 'step';
    if (n === 1) return runListen(run);
    if (n === 2) return runCloze(run);
    if (n === 3) return runRecall(run, 'initials', 'check');
    return runRecall(run, 'memory', memoryMode());
  }

  function stepHead(run, n) {
    var it = run.it;
    return [
      header(function () { stopSpeak(); if (run.review) showHome(); else showItem(it.id); }, titleOf(it)),
      h('div', { class: 'mz-step-head' }, [
        svgSpan('mz-step-ico big', A.step(n)),
        h('div', {}, [
          h('div', { class: 'mz-kicker', text: run.review ? T('Repaso', 'Review') + (S.queue ? ' · ' + (S.queue.i + 1) + ' / ' + S.queue.ids.length : '') : T('Paso ', 'Step ') + n + ' / 4' }),
          h('h2', { class: 'mz-h2 tight', text: P(STEP_TXT[n].t) })
        ])
      ])
    ];
  }

  function lineText(ln) { return ln.toks.map(function (t) { return t.pre + t.w + t.post; }).join(''); }
  function sayText(ln) { return ln.say || ln.text; }

  // Step 1: the whole text, read out line by line, the line lit up.
  function runListen(run) {
    var little = tierN === 0;
    run.echo = little;
    var box = h('div', { class: 'mz-text listen', lang: run.lang });
    var lineEls = run.lines.map(function (ln, li) {
      var b = h('button', { type: 'button', class: 'mz-line' + (ln.stanza ? ' gap' : ''), 'data-li': li, text: lineText(ln),
        onclick: function () { if (canSpeak()) playFrom(run, li, true); } });
      box.appendChild(b);
      return b;
    });
    run.lineEls = lineEls;
    var controls = h('div', { class: 'mz-controls' });
    if (canSpeak()) {
      var play = btn('mz-primary', [svgSpan('mz-ico', A.icon('play')), T(' Escuchar', ' Listen')], function () {
        if (run.playing) { stopSpeak(); setPlaying(run, false); } else playFrom(run, 0, false);
      }, { id: 'mz-play' });
      run.playBtn = play;
      var echo = h('label', { class: 'mz-toggle' }, [
        h('input', { type: 'checkbox', id: 'mz-echo', checked: run.echo ? true : null, onchange: function (e) { run.echo = !!e.target.checked; } }),
        h('span', { text: T('Repite conmigo (pausa después de cada línea)', 'Repeat after me (a pause after each line)') })
      ]);
      controls.appendChild(play); controls.appendChild(echo);
    } else {
      controls.appendChild(sayP('mz-note', 'Léelo en voz alta, despacio, dos o tres veces.', 'Read it aloud, slowly, two or three times.'));
    }
    show(stepHead(run, 1).concat([
      sayP('mz-txt', 'Escucha y sigue cada línea con los ojos. Toca una línea para oírla otra vez.', 'Listen and follow each line with your eyes. Tap a line to hear it again.', true),
      controls,
      box,
      h('div', { class: 'mz-actions' }, [
        btn('mz-primary mz-wide', T('¡Listo! Ya lo leí', 'Done! I read it'), function () {
          stopSpeak();
          E.stepDone(data, run.it.id, 1, today()); save();
          sfx('click');
          log(T('Escuchó ', 'Listened to ') + titleOf(run.it));
          startStep(run.it.id, 2);
        }, { id: 'mz-listen-done' })
      ])
    ]));
  }
  function setPlaying(run, on) {
    run.playing = on;
    if (run.playBtn) {
      clear(run.playBtn);
      run.playBtn.appendChild(svgSpan('mz-ico', A.icon(on ? 'stop' : 'play')));
      run.playBtn.appendChild(document.createTextNode(on ? T(' Parar', ' Stop') : T(' Escuchar', ' Listen')));
    }
    if (!on) run.lineEls.forEach(function (el) { el.classList.remove('now'); });
  }
  // Reads line `li` (and on, unless `one`). Each line waits for the voice
  // to end, with a fallback timer for devices that never say it ended.
  function playFrom(run, li, one) {
    stopSpeak();
    var token = ++S.play;
    setPlaying(run, true);
    function step(i) {
      if (token !== S.play || S.run !== run) return;
      if (i >= run.lines.length || (one && i > li)) { setPlaying(run, false); return; }
      run.lineEls.forEach(function (el, j) { el.classList.toggle('now', j === i); });
      try { run.lineEls[i].scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (e) {}
      var ln = run.lines[i], words = ln.toks.length, went = false;
      var next = function () {
        if (went) return; went = true;
        if (token !== S.play) return;
        var pause = run.echo && !one ? 700 + words * 420 : 250;
        setTimeout(function () { step(i + 1); }, pause);
      };
      var u = null;
      try { u = ZsTTS.speak(sayText(ln), { lang: voice(run.lang), onEnd: next, onError: next }); } catch (e) {}
      setTimeout(next, u ? 1800 + words * 650 : 400);
    }
    step(li);
  }

  // Step 2: fill in the blanks from a few choices.
  function clozeOpts(run) {
    var r = recOf(run.it.id), again = r && r.st >= 2;
    if (tierN === 0) return { level: again ? 2 : 1, perLine: 1, n: 2 };
    if (tierN === 1) return { level: again ? 2 : 1, perLine: 0, n: 3 };
    return { level: again ? 3 : 2, perLine: 0, n: 4 };
  }
  function runCloze(run) {
    var o = clozeOpts(run);
    run.blanks = E.clozePick(run.lines, o.level, run.seed, o.perLine).map(function (b) { return { li: b.li, ti: b.ti, tries: 0, state: '' }; });
    run.n = o.n; run.cur = 0;
    var box = h('div', { class: 'mz-text cloze', lang: run.lang, id: 'mz-cloze' });
    var choices = h('div', { class: 'mz-choices n' + o.n, id: 'mz-choices', role: 'group', 'aria-label': T('Elige la palabra', 'Pick the word') });
    run.box = box; run.choices = choices;
    show(stepHead(run, 2).concat([
      sayP('mz-txt', '¿Qué palabra falta? Elige la correcta.', 'Which word is missing? Pick the right one.', true),
      box,
      h('p', { class: 'mz-cloze-q', id: 'mz-cloze-q', 'aria-live': 'polite' }),
      choices
    ]));
    drawCloze(run);
  }
  function blankAt(run, li, ti) {
    for (var i = 0; i < run.blanks.length; i++) if (run.blanks[i].li === li && run.blanks[i].ti === ti) return i;
    return -1;
  }
  function drawCloze(run) {
    clear(run.box);
    run.lines.forEach(function (ln, li) {
      var row = h('div', { class: 'mz-line' + (ln.stanza ? ' gap' : '') + (run.blanks[run.cur] && run.blanks[run.cur].li === li ? ' cur' : '') });
      ln.toks.forEach(function (t, ti) {
        var bi = blankAt(run, li, ti);
        if (t.pre) row.appendChild(document.createTextNode(t.pre));
        if (bi < 0) row.appendChild(document.createTextNode(t.w));
        else {
          var b = run.blanks[bi];
          var cls = 'mz-blank' + (bi === run.cur ? ' now' : '') + (b.state ? ' ' + b.state : '');
          row.appendChild(h('span', { class: cls, 'data-blank': bi, text: b.state ? t.w : ' '.repeat(Math.max(2, Math.min(6, Math.ceil(t.w.length / 2)))) }));
        }
        if (t.post) row.appendChild(document.createTextNode(t.post));
      });
      run.box.appendChild(row);
    });
    clear(run.choices);
    var b = run.blanks[run.cur];
    if (!b) return finishCloze(run);
    var q = document.getElementById('mz-cloze-q');
    if (q) q.textContent = T('Palabra ', 'Word ') + (run.cur + 1) + ' / ' + run.blanks.length;
    E.choicesFor(run.lines, b.li, b.ti, run.n, run.seed + run.cur * 31).forEach(function (w) {
      run.choices.appendChild(h('button', { type: 'button', class: 'mz-choice', lang: run.lang, text: w, onclick: function (e) { pickCloze(run, w, e.currentTarget); } }));
    });
    var now = run.box.querySelector('.mz-blank.now');
    if (now) { try { now.scrollIntoView({ block: 'nearest' }); } catch (e) {} }
  }
  function pickCloze(run, w, el) {
    var b = run.blanks[run.cur];
    if (!b) return;
    var right = run.lines[b.li].toks[b.ti].w;
    if (E.wordMatches(w, right)) {
      b.state = b.tries ? 'late' : 'ok';
      sfx(b.tries ? 'click' : 'correct');
      run.cur++;
      drawCloze(run);
    } else {
      b.tries++;
      sfx('wrong');
      el.disabled = true; el.classList.add('no');
      if (b.tries >= 2) { b.state = 'miss'; run.cur++; setTimeout(function () { if (S.run === run) drawCloze(run); }, 350); }
    }
  }
  function finishCloze(run) {
    var total = run.blanks.length, good = run.blanks.filter(function (b) { return b.state === 'ok'; }).length;
    var missed = run.blanks.filter(function (b) { return b.state !== 'ok'; });
    sendMisses(run, missed.map(function (b) { return { li: b.li, ti: b.ti }; }));
    var pass = !total || good / total >= 0.8;
    if (pass) { E.stepDone(data, run.it.id, 2, today()); save(); log(T('Completó ', 'Filled in ') + titleOf(run.it)); }
    resultPanel(run, { good: good, total: total, pass: pass,
      msg: pass ? T('¡Muy bien! Ahora con solo las primeras letras.', 'Well done! Now with only the first letters.')
                : T('Casi. Escúchalo una vez más y vuelve a intentarlo.', 'Nearly. Listen once more and try again.'),
      next: pass ? function () { startStep(run.it.id, 3); } : null });
  }

  // Steps 3 and 4 (and reviews): say it, line by line.
  //   kind 'initials': the first letters show; 'memory': nothing shows.
  //   mode 'check': say the line, show it, then say if it was right.
  //        'type': type the first letter of every word (numbers whole).
  function runRecall(run, kind, mode) {
    run.kind = kind; run.mode = mode; run.cur = 0;
    run.lineRes = run.lines.map(function () { return null; });   // true / false per line
    run.revealed = false;
    var stepN = kind === 'initials' ? 3 : 4;
    var box = h('div', { class: 'mz-text recall ' + kind + ' ' + mode, lang: run.lang, id: 'mz-recall' });
    run.box = box;
    var lead = mode === 'type'
      ? sayP('mz-txt', 'Di cada palabra en tu cabeza y escribe su primera letra. En los números, escribe el número entero.', 'Say each word in your head and type its first letter. For numbers, type the whole number.', true)
      : kind === 'initials'
        ? sayP('mz-txt', 'Di la línea en voz alta mirando las primeras letras. Luego toca «Ver» y comprueba.', 'Say the line aloud using the first letters. Then tap “Show” and check.', true)
        : sayP('mz-txt', 'Di la línea de memoria, en voz alta. Luego toca «Ver» y comprueba.', 'Say the line from memory, out loud. Then tap “Show” and check.', true);
    var bar = h('div', { class: 'mz-recall-bar', id: 'mz-recall-bar' });
    run.bar = bar;
    var extra = [];
    if (mode === 'type') {
      run.toks = [];
      run.lines.forEach(function (ln, li) {
        if (ln.ans != null) run.toks.push({ li: li, ti: ln.ans, tries: 0, state: '' });
        else ln.toks.forEach(function (t, ti) { run.toks.push({ li: li, ti: ti, tries: 0, state: '' }); });
      });
      run.buf = '';
      var inp = h('input', { type: 'text', id: 'mz-type', class: 'mz-type-input', autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false',
        inputmode: 'text', 'aria-label': T('Escribe la primera letra', 'Type the first letter') });
      inp.addEventListener('input', function () { var v = inp.value; inp.value = ''; Array.from(v).forEach(function (c) { typeKey(run, c); }); });
      run.input = inp;
      box.addEventListener('click', function () { try { inp.focus(); } catch (e) {} });
      extra.push(inp);
    }
    var toggles = null;
    if (kind === 'memory' && tierN >= 2) {
      toggles = h('div', { class: 'mz-controls' }, [
        btn('mz-ghost small', mode === 'type' ? [svgSpan('mz-ico', A.icon('mic')), T(' Prefiero decirlo en voz alta', ' I\'d rather say it aloud')] : [svgSpan('mz-ico', A.icon('keys')), T(' Escribir las primeras letras', ' Type the first letters')], function () {
          S.aloud = mode === 'type';
          var nr = { it: run.it, lang: run.lang, lines: run.lines, step: run.step, review: run.review, seed: seed() };
          S.run = nr;
          runRecall(nr, kind, memoryMode());
        }, { id: 'mz-mode' })
      ]);
    }
    show(stepHead(run, stepN).concat([lead, toggles, box].concat(extra).concat([bar])));
    drawRecall(run);
    if (run.input) { try { run.input.focus({ preventScroll: true }); } catch (e) { try { run.input.focus(); } catch (e2) {} } }
  }

  function tokIndex(run, li, ti) {
    for (var i = 0; i < run.toks.length; i++) if (run.toks[i].li === li && run.toks[i].ti === ti) return i;
    return -1;
  }
  function drawRecall(run) {
    clear(run.box);
    run.lines.forEach(function (ln, li) {
      var cur = run.mode === 'check' ? li === run.cur : run.toks[run.cur] && run.toks[run.cur].li === li;
      var res = run.mode === 'check' ? run.lineRes[li] : null;
      var row = h('div', { class: 'mz-line' + (ln.stanza ? ' gap' : '') + (cur ? ' cur' : '') + (res === true ? ' good' : res === false ? ' bad' : ''), 'data-li': li });
      var shown = run.mode === 'check' && (li < run.cur || (li === run.cur && run.revealed));
      if (run.mode === 'check' && run.kind === 'memory' && !shown && ln.ans == null) {
        // Nothing to see: a soft bar the length of the line.
        row.appendChild(h('span', { class: 'mz-hidden-line', style: 'width:' + Math.min(100, 18 + ln.text.length * 1.6) + '%', 'aria-label': T('Línea ', 'Line ') + (li + 1) }));
      } else {
        ln.toks.forEach(function (t, ti) {
          if (t.pre) row.appendChild(document.createTextNode(t.pre));
          var structured = ln.ans != null && ti !== ln.ans;   // the question part of a table or capital line
          if (shown || structured) { row.appendChild(document.createTextNode(t.w)); }
          else if (run.mode === 'check') {
            row.appendChild(h('span', { class: 'mz-init', text: run.kind === 'initials' ? E.initial(t.w) : '•••' }));
          } else {
            var k = tokIndex(run, li, ti), tk = run.toks[k];
            if (tk && tk.state) row.appendChild(h('span', { class: 'mz-w ' + tk.state, text: t.w }));
            else if (k === run.cur) row.appendChild(h('span', { class: 'mz-caret', text: run.buf || ' ' }));
            else row.appendChild(h('span', { class: 'mz-dot', text: run.kind === 'initials' ? E.initial(t.w) : '•' }));
          }
          if (t.post) row.appendChild(document.createTextNode(t.post));
        });
      }
      run.box.appendChild(row);
    });
    var curEl = run.box.querySelector('.mz-line.cur');
    if (curEl) { try { curEl.scrollIntoView({ block: 'nearest' }); } catch (e) {} }
    drawRecallBar(run);
  }
  function drawRecallBar(run) {
    clear(run.bar);
    if (run.mode === 'check') {
      if (run.cur >= run.lines.length) return finishRecall(run);
      run.bar.appendChild(h('span', { class: 'mz-muted', text: T('Línea ', 'Line ') + (run.cur + 1) + ' / ' + run.lines.length }));
      if (!run.revealed) {
        run.bar.appendChild(btn('mz-primary', [svgSpan('mz-ico', A.icon('eye')), T(' Ver', ' Show')], function () {
          run.revealed = true; drawRecall(run);
          if (canSpeak() && tierN === 0) { try { ZsTTS.speak(sayText(run.lines[run.cur]), { lang: voice(run.lang) }); } catch (e) {} }
        }, { id: 'mz-show' }));
      } else {
        run.bar.appendChild(btn('mz-good', [svgSpan('mz-ico', A.icon('check')), T(' Lo dije bien', ' I said it right')], function () { markLine(run, true); }, { id: 'mz-yes' }));
        run.bar.appendChild(btn('mz-bad', [svgSpan('mz-ico', A.icon('cross')), T(' Me equivoqué', ' I got it wrong')], function () { markLine(run, false); }, { id: 'mz-no' }));
      }
    } else {
      if (run.cur >= run.toks.length) return finishRecall(run);
      var good = run.toks.filter(function (t) { return t.state === 'ok'; }).length;
      run.bar.appendChild(h('span', { class: 'mz-muted', id: 'mz-count', text: good + ' / ' + run.toks.length }));
      run.bar.appendChild(btn('mz-ghost small', [svgSpan('mz-ico', A.icon('keys')), T(' Teclado', ' Keyboard')], function () { try { run.input.focus(); } catch (e) {} }));
      run.bar.appendChild(btn('mz-ghost small', [svgSpan('mz-ico', A.icon('bulb')), T(' Pista', ' Hint')], function () { revealTok(run, 'miss'); }, { id: 'mz-hint' }));
    }
  }
  function markLine(run, ok) {
    run.lineRes[run.cur] = ok;
    sfx(ok ? 'correct' : 'click');
    run.cur++; run.revealed = false;
    drawRecall(run);
  }
  function revealTok(run, state) {
    var tk = run.toks[run.cur];
    if (!tk) return;
    tk.state = state; run.buf = '';
    run.cur++;
    drawRecall(run);
  }
  function typeKey(run, c) {
    if (S.run !== run || run.mode !== 'type') return;
    var tk = run.toks[run.cur];
    if (!tk || !c || /\s/.test(c)) return;
    var w = run.lines[tk.li].toks[tk.ti].w;
    if (/^\d+$/.test(w)) {
      // Numbers are typed whole.
      if (!/\d/.test(c)) return;
      run.buf += c;
      if (run.buf.length < w.length) { drawRecall(run); return; }
      if (run.buf === w) { sfx('correct'); revealTok(run, tk.tries ? 'late' : 'ok'); return; }
      run.buf = '';
      return wrongKey(run, tk);
    }
    if (E.letterMatches(c, w)) { revealTok(run, tk.tries ? 'late' : 'ok'); return; }
    wrongKey(run, tk);
  }
  function wrongKey(run, tk) {
    tk.tries++;
    sfx('wrong');
    if (tk.tries >= 2) { revealTok(run, 'miss'); return; }
    drawRecall(run);
    var c = run.box.querySelector('.mz-caret');
    if (c) c.classList.add('no');
  }

  function finishRecall(run) {
    var good, total, missedLines = [], goodLines = [];
    if (run.mode === 'check') {
      total = run.lines.length;
      good = run.lineRes.filter(function (x) { return x === true; }).length;
      run.lineRes.forEach(function (x, li) { (x ? goodLines : missedLines).push(li); });
    } else {
      total = run.toks.length;
      good = run.toks.filter(function (t) { return t.state === 'ok'; }).length;
      var badLi = {};
      run.toks.forEach(function (t) { if (t.state !== 'ok') badLi[t.li] = badLi[t.li] || t; });
      run.lines.forEach(function (ln, li) { if (badLi[li]) missedLines.push(li); else goodLines.push(li); });
    }
    var pass = !total || good / total >= (run.mode === 'type' ? 0.9 : 0.8);
    // Repaso: the missed lines go in; the lines said well count as a hit.
    sendMisses(run, missedLines.map(function (li) {
      var tk = run.mode === 'type' ? run.toks.filter(function (t) { return t.li === li && t.state !== 'ok'; })[0] : null;
      return { li: li, ti: tk ? tk.ti : E.lineKeyToken(run.lines[li]) };
    }));
    sendHits(run, goodLines);
    var day = today(), it = run.it, res = { good: good, total: total, pass: pass };
    if (run.review) {
      var rv = E.review(data, it.id, pass, day); save();
      log((pass ? T('Repasó de memoria ', 'Recited from memory ') : T('Repasó ', 'Reviewed ')) + titleOf(it));
      res.msg = pass ? (rv.early ? T('¡Bien! Aún no le tocaba; el repaso sigue igual.', 'Well done! It was not due yet; the schedule stays the same.')
                                 : T('¡Bien guardado! Sube a la caja ', 'Well kept! Up to box ') + rv.now + '.')
                     : T('Se te escapó un poco: vuelve a la caja 1 y lo repasamos mañana.', 'A bit slipped away: back to box 1, and we review it tomorrow.');
      res.next = S.queue && S.queue.i + 1 < S.queue.ids.length ? function () { S.queue.i++; reviewNext(); } : null;
      res.nextLabel = T('Siguiente', 'Next');
      if (!res.next) res.done = function () { S.queue = null; showHome(); };
    } else if (run.kind === 'initials') {
      if (pass) { E.stepDone(data, it.id, 3, day); save(); log(T('Practicó con primeras letras ', 'Practised with first letters ') + titleOf(it)); }
      res.msg = pass ? T('¡Muy bien! El último paso: de memoria.', 'Well done! The last step: by heart.') : T('Casi. Repite las líneas difíciles y vuelve a probar.', 'Nearly. Repeat the hard lines and try again.');
      res.next = pass ? function () { startStep(it.id, 4); } : null;
    } else {
      var learnedNow = false;
      if (pass) { learnedNow = E.stepDone(data, it.id, 4, day); save(); }
      if (learnedNow) log(T('Aprendió de memoria ', 'Learned by heart ') + titleOf(it));
      res.learned = learnedNow;
      res.msg = pass ? (learnedNow ? T('¡Lo sabes de memoria! Mañana lo repasamos para que se quede.', 'You know it by heart! We review it tomorrow so it stays.')
                                   : T('¡Muy bien, lo sigues sabiendo!', 'Well done, you still know it!'))
                     : T('Casi. Practica con las primeras letras y vuelve a intentarlo.', 'Nearly. Practise with the first letters and try again.');
      res.recite = pass;
    }
    resultPanel(run, res);
  }

  // Repaso del día: one review item per missed line (at most 3 a run).
  function sendMisses(run, list) {
    if (typeof Review === 'undefined' || !Review.add) return;
    var seen = {};
    list.filter(function (m) { if (seen[m.li]) return false; seen[m.li] = 1; return true; }).slice(0, 3).forEach(function (m, i) {
      try {
        var item = E.reviewItem(run.it, run.lang, run.lines, m.li, m.ti, run.seed + i);
        if (item && item.choices && item.choices.length >= 2) Review.add(null, item);
      } catch (e) {}
    });
  }
  function sendHits(run, lis) {
    if (typeof Review === 'undefined' || !Review.get) return;
    lis.forEach(function (li) {
      try { var id = E.reviewId(run.it.id, run.lang, li); if (Review.get(null, id)) Review.hit(null, id); } catch (e) {}
    });
  }

  function resultPanel(run, res) {
    var ratio = res.total ? res.good / res.total : 1;
    var nStars = ratio >= 0.95 ? 3 : ratio >= 0.8 ? 2 : ratio >= 0.5 ? 1 : 0;
    var starRow = h('div', { class: 'mz-res-stars', role: 'img', 'aria-label': nStars + ' / 3' });
    for (var i = 1; i <= 3; i++) starRow.appendChild(svgSpan('mz-res-star' + (i <= nStars ? ' on' : ''), A.star(i <= nStars, 40)));
    sfx(res.pass ? (res.learned ? 'cheer' : 'star') : 'click');
    var acts = [];
    if (res.next) acts.push(btn('mz-primary mz-wide', res.nextLabel || T('Siguiente paso', 'Next step'), res.next, { id: 'mz-next' }));
    if (res.done) acts.push(btn('mz-primary mz-wide', T('Terminar', 'Finish'), res.done, { id: 'mz-finish' }));
    if (res.recite) acts.push(btn('mz-gold mz-wide', [svgSpan('mz-ico', A.seal(22)), T(' Recitarlo a papá o mamá', ' Recite it to a parent')], function () { showRecite(run.it.id); }, { id: 'mz-res-recite' }));
    if (!run.review) acts.push(btn('mz-ghost mz-wide', T('Otra vez', 'Again'), function () { startStep(run.it.id, run.step); }, { id: 'mz-again' }));
    if (!run.review) acts.push(btn('mz-ghost mz-wide', T('Volver al texto', 'Back to the text'), function () { showItem(run.it.id); }, { id: 'mz-back-item' }));
    var panel = h('section', { class: 'mz-result' + (res.pass ? ' pass' : ''), id: 'mz-result', 'aria-live': 'polite' }, [
      res.learned ? svgSpan('mz-res-art', A.hero()) : null,
      starRow,
      h('p', { class: 'mz-res-score', text: res.total ? res.good + ' / ' + res.total : '' }),
      h('p', { class: 'mz-res-msg', 'data-speak': res.msg, 'data-speak-auto': '', text: res.msg }),
      h('div', { class: 'mz-res-acts' }, acts)
    ]);
    if (run.bar) { clear(run.bar); }
    if (run.choices) { clear(run.choices); }
    root.appendChild(panel);
    try { panel.scrollIntoView({ block: 'start', behavior: 'smooth' }); } catch (e) {}
    if (run.input) { try { run.input.blur(); } catch (e) {} }
    var tot = document.getElementById('mz-total');
    if (tot) tot.textContent = '★ ' + totalStars();
    if (typeof ZsSpeak !== 'undefined' && ZsSpeak.refresh) { try { ZsSpeak.refresh(); } catch (e) {} }
  }

  // ── review session (due items) ──────────────────────────────
  function startReview(ids) {
    rebuild();
    var max = tierN === 0 ? 3 : 6;
    ids = ids.filter(function (id) { return byId[id]; }).slice(0, max);
    if (!ids.length) return showHome();
    S.queue = { ids: ids, i: 0 };
    reviewNext();
  }
  function reviewNext() {
    var q = S.queue;
    if (!q || q.i >= q.ids.length) { S.queue = null; return showHome(); }
    var it = byId[q.ids[q.i]];
    if (!it) { q.i++; return reviewNext(); }
    var run = { it: it, lang: itemLang(it), lines: linesOf(it), step: 4, review: true, seed: seed() };
    S.run = run; S.view = 'review';
    runRecall(run, 'memory', memoryMode());
  }

  // ── recite to a parent ──────────────────────────────────────
  function showRecite(id) {
    var it = byId[id];
    if (!it) return showHome();
    S.view = 'recite'; S.item = id; S.run = null;
    var textBox = h('div', { class: 'mz-text recite', lang: itemLang(it), id: 'mz-recite-text', hidden: true });
    linesOf(it).forEach(function (ln) { textBox.appendChild(h('div', { class: 'mz-line' + (ln.stanza ? ' gap' : ''), text: lineText(ln) })); });
    var toggle = btn('mz-ghost mz-wide', [svgSpan('mz-ico', A.icon('eye')), T(' Mostrar el texto (para papás)', ' Show the text (for parents)')], function () {
      textBox.hidden = !textBox.hidden;
    }, { id: 'mz-recite-show' });
    show([
      header(function () { showItem(id); }, titleOf(it)),
      h('section', { class: 'mz-recite' }, [
        svgSpan('mz-recite-art', A.recital()),
        h('h1', { class: 'mz-h1', text: T('Recítalo a papá o mamá', 'Recite it to a parent') }),
        sayP('mz-txt', 'Párate derecho, respira y dilo de memoria. Papá o mamá sigue el texto aquí.', 'Stand up straight, take a breath and say it by heart. Your parent follows the text here.', true),
        h('p', { class: 'mz-recite-t', text: titleOf(it) })
      ]),
      toggle,
      textBox,
      h('div', { class: 'mz-actions' }, [
        btn('mz-gold mz-wide', [svgSpan('mz-ico', A.seal(22)), T(' Lo dijo de memoria (PIN)', ' Said it by heart (PIN)')], function () { confirmRecital(id); }, { id: 'mz-recite-ok' }),
        btn('mz-ghost mz-wide', T('Todavía no', 'Not yet'), function () { showItem(id); })
      ])
    ]);
  }
  function confirmRecital(id) {
    pinThen(T('Escribe el PIN de un papá o una mamá para dar el sello de oro.', 'Enter a parent PIN to give the gold seal.'), function () {
      var it = byId[id];
      E.verify(data, id, today(), E.dateKey());
      save();
      log(T('Recitó a papá o mamá ', 'Recited to a parent ') + (it ? titleOf(it) : ''));
      sfx('cheer');
      toast(T('¡Sello de oro!', 'Gold seal!'));
      showItem(id);
    });
  }

  // ── parents (behind the PIN) ────────────────────────────────
  // The unlock lives in memory only and ends when the parents' view is
  // left, so on a shared iPad the next kid is asked for the PIN again.
  function pinThen(msg, ok) {
    if (typeof ZsDialog === 'undefined' || !ZsDialog.prompt) return;
    ZsDialog.prompt({ title: T('Para papás', 'For parents'), message: msg,
      inputType: 'password', inputMode: 'numeric', placeholder: 'PIN', label: 'PIN', confirmLabel: 'OK', cancelLabel: T('Cancelar', 'Cancel') }).then(function (val) {
      if (val == null) return;
      var pin = typeof getParentPin === 'function' ? getParentPin() : null;
      if (pin && String(val).trim() === String(pin)) ok();
      else toast(T('PIN incorrecto', 'Wrong PIN'));
    });
  }
  function askPin() {
    if (S.unlocked) return showParents();
    pinThen(T('Escribe el PIN de un adulto para agregar textos.', 'Enter a parent PIN to add texts.'), function () { S.unlocked = true; showParents(); });
  }
  function showParents() {
    if (!S.unlocked) return askPin();
    S.view = 'parents';
    rebuild();
    var mine = (data.custom || []).map(function (c) { return E.cleanCustom(c); }).filter(Boolean);
    var list = h('div', { class: 'mz-list' }, mine.length ? mine.map(function (c) {
      var r = recOf(c.id);
      return h('div', { class: 'mz-row static', 'data-custom': c.id }, [
        h('span', { class: 'mz-row-main' }, [
          h('span', { class: 'mz-row-t', text: c.title }),
          h('span', { class: 'mz-row-s', text: (c.lang === 'en' ? 'English' : 'Español') + (c.by ? ' · ' + c.by : '') + ' · ' + E.linesOf(c.text).length + ' ' + T('líneas', 'lines') })
        ]),
        h('span', { class: 'mz-row-side' }, [
          h('span', { class: 'mz-status st-' + E.status(r, today()), text: statusText(E.status(r, today())) }),
          btn('mz-icon-btn', [svgSpan('mz-ico', A.icon('edit'))], function () { showEdit(c.id); }, { 'aria-label': T('Editar ', 'Edit ') + c.title }),
          btn('mz-icon-btn danger', [svgSpan('mz-ico', A.icon('trash'))], function () { removeCustom(c.id); }, { 'aria-label': T('Borrar ', 'Delete ') + c.title })
        ])
      ]);
    }) : [h('p', { class: 'mz-note', text: T('Todavía no hay textos propios.', 'No texts of your own yet.') })]);

    // What this kid knows by heart, with the seals.
    var known = items.filter(function (it) { return E.learned(recOf(it.id)); });
    var knownList = h('ul', { class: 'mz-known' }, known.length ? known.map(function (it) {
      var r = recOf(it.id);
      return h('li', {}, [h('span', { text: titleOf(it) }), h('span', { class: 'mz-muted', text: T('Caja ', 'Box ') + r.box + (r.ver ? ' · ' + T('recitado ', 'recited ') + r.ver : '') })]);
    }) : [h('li', { class: 'mz-muted', text: T('Nada aprendido todavía.', 'Nothing learned yet.') })]);

    show([
      header(function () { S.unlocked = false; showHome(); }, T('Para papás', 'For parents')),
      h('section', { class: 'mz-card' }, [
        h('h2', { class: 'mz-h2 tight', text: T('Textos propios de ', 'Own texts for ') + user.name }),
        h('p', { class: 'mz-note', text: T('Un poema para el colegio, un discurso, una oración de la familia. Se guarda en los datos de este niño y se sincroniza con el servidor de la familia; no va a ningún otro lugar.',
          'A poem for school, a speech, a family prayer. It is saved in this kid\'s data and synced to the family server; it goes nowhere else.') }),
        list,
        mine.length < E.LIM.custom ? btn('mz-primary', [svgSpan('mz-ico', A.icon('plus')), T(' Agregar un texto', ' Add a text')], function () { showEdit(null); }, { id: 'mz-add' }) : h('p', { class: 'mz-note', text: T('Máximo ' + E.LIM.custom + ' textos.', 'At most ' + E.LIM.custom + ' texts.') })
      ]),
      h('section', { class: 'mz-card' }, [
        h('h2', { class: 'mz-h2 tight', text: T('Lo que sabe de memoria', 'What they know by heart') }),
        knownList
      ])
    ]);
  }
  function showEdit(cid) {
    if (!S.unlocked) return askPin();
    S.view = 'edit';
    var cur = cid ? (data.custom || []).map(function (c) { return E.cleanCustom(c); }).filter(function (c) { return c && c.id === cid; })[0] : null;
    var f = h('form', { class: 'mz-card mz-form', id: 'mz-form' });
    var title = h('input', { type: 'text', id: 'mz-f-title', maxlength: String(E.LIM.title), required: true, value: cur ? cur.title : '' });
    var by = h('input', { type: 'text', id: 'mz-f-by', maxlength: String(E.LIM.by), value: cur ? cur.by : '' });
    var lg = h('select', { id: 'mz-f-lang' }, [h('option', { value: 'es', text: 'Español' }), h('option', { value: 'en', text: 'English' })]);
    lg.value = cur ? cur.lang : (lang1() === 'en' ? 'en' : 'es');
    var txt = h('textarea', { id: 'mz-f-text', rows: '10', maxlength: String(E.LIM.text), required: true });
    txt.value = cur ? cur.text : '';
    f.appendChild(h('label', { for: 'mz-f-title', text: T('Título', 'Title') })); f.appendChild(title);
    f.appendChild(h('label', { for: 'mz-f-by', text: T('Autor o fuente (opcional)', 'Author or source (optional)') })); f.appendChild(by);
    f.appendChild(h('label', { for: 'mz-f-lang', text: T('Idioma', 'Language') })); f.appendChild(lg);
    f.appendChild(h('label', { for: 'mz-f-text', text: T('Texto', 'Text') })); f.appendChild(txt);
    f.appendChild(h('p', { class: 'mz-note', text: T('Una línea por verso. Deja una línea en blanco entre estrofas.', 'One line per line of verse. Leave a blank line between stanzas.') }));
    f.appendChild(h('div', { class: 'mz-actions' }, [
      h('button', { type: 'submit', class: 'mz-btn mz-primary', id: 'mz-f-save', text: T('Guardar', 'Save') }),
      btn('mz-ghost', T('Cancelar', 'Cancel'), function () { showParents(); })
    ]));
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var c = E.cleanCustom({ id: cur ? cur.id : 'cu-' + Date.now().toString(36), title: title.value, by: by.value, lang: lg.value, text: txt.value, added: cur ? cur.added : E.dateKey() });
      if (!c) { toast(T('Falta el título o el texto.', 'The title or the text is missing.')); return; }
      var list = data.custom || [], i;
      for (i = 0; i < list.length; i++) if (list[i] && list[i].id === c.id) break;
      if (cur && cur.text !== c.text) dropReview(c.id, cur.lang, E.linesOf(cur.text).length);
      list[i] = c;
      data.custom = list;
      save();
      toast(T('Guardado', 'Saved'));
      showParents();
    });
    show([header(function () { showParents(); }, cur ? T('Editar texto', 'Edit text') : T('Nuevo texto', 'New text')), f]);
    try { title.focus(); } catch (e) {}
  }
  // A changed or deleted text takes its Repaso items with it.
  function dropReview(id, l, n) {
    if (typeof Review === 'undefined' || !Review.drop) return;
    for (var li = 0; li < Math.max(n, E.LIM.lines); li++) { try { Review.drop(null, E.reviewId(id, l, li)); } catch (e) {} }
  }
  function removeCustom(cid) {
    var c = (data.custom || []).filter(function (x) { return x && x.id === cid; })[0];
    if (!c) return;
    var go = function () {
      dropReview(cid, c.lang === 'en' ? 'en' : 'es', E.LIM.lines);
      data.custom = data.custom.filter(function (x) { return !(x && x.id === cid); });
      delete data.it[cid];
      save();
      showParents();
    };
    if (typeof ZsDialog !== 'undefined' && ZsDialog.confirm) {
      ZsDialog.confirm({ title: T('Borrar texto', 'Delete text'), message: T('¿Borrar «' + c.title + '» y lo aprendido de él?', 'Delete “' + c.title + '” and its progress?'),
        confirmLabel: T('Borrar', 'Delete'), cancelLabel: T('Cancelar', 'Cancel'), danger: true }).then(function (yes) { if (yes) go(); });
    } else go();
  }

  // ── boot ────────────────────────────────────────────────────
  function init() {
    root = document.getElementById('mz-main');
    if (!root || typeof getActiveUser !== 'function') return;
    user = getActiveUser();
    if (!user) return;
    tier = typeof getAgeTier === 'function' ? getAgeTier(user.age) : 'intermediate';
    tierN = TIERS[tier] != null ? TIERS[tier] : 1;
    data = load();
    document.documentElement.lang = lang1();
    var m = /[?&]seed=(\d+)/.exec(location.search);
    seedBase = m ? +m[1] : (Date.now() >>> 0);
    if (typeof ZsSpeak !== 'undefined' && ZsSpeak.watch) ZsSpeak.watch({ group: '.mz-choices', choice: '.mz-choice', prompt: '#mz-cloze-q', auto: false });
    rebuild();
    var q = /[?&]item=([A-Za-z0-9_-]+)/.exec(location.search);
    if (q && byId[q[1]]) showItem(q[1]); else showHome();
  }

  var api = {
    init: init, home: showHome, pack: showPack, item: showItem, step: startStep, review: startReview, recite: showRecite, parents: showParents,
    state: function () { return { view: S.view, pack: S.pack, item: S.item, tier: tier, stars: totalStars(), data: data, unlocked: S.unlocked }; },
    run: function () { return S.run; },
    items: function () { return items.map(function (it) { return { id: it.id, pack: it.pack, lang: it.lang, title: titleOf(it), tier: it.tier }; }); }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  return api;
})();
