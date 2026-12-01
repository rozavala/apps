/* ================================================================
   OÍDO Y RITMO 👂 — ear training and rhythm (ages 4 to 13)
   A companion to Little Maestro: hear a rhythm and tap it back, tell
   high from low, same from different, up from down, play a short tune
   back on the keyboard (or a real piano over USB MIDI), and, for the
   older kids, name intervals and hear major from minor.
   Since Dec 2026 it is also the home of Guitar Jam's ear and rhythm
   parts: strum patterns played back on a guitar (Rasgueo) and chord
   changes (Cambios de acorde), on Guitar Jam's guitar synth
   (js/guitar-jam-audio.js) and chord boxes (js/guitar-jam-art.js). The
   whole Guitar Jam page (chords on the neck, songs, tuner) is linked
   from the home screen.

   Every sound is synthesised (js/oido-audio.js); the questions and the
   scoring are in js/oido-engine.js and unit-tested.

   Per kid, one JSON blob at zs_oido_<kid>:
     { v:1,
       g:     { '<gameId>': 0..3 },        // best stars of a round of 5
       n:     { '<gameId>': roundsPlayed },
       daily: { last:'YYYY-MM-DD', streak, best, n },
       last:  'YYYY-MM-DD' }
   Stars (js/auth.js, APP_STAR_CONFIGS 'oido'): the best of each game
   (up to 3) plus one for each day with a finished daily session (up to
   30). Fields are only ever added, so older saves keep working.
   ================================================================ */

var Oido = (function () {
  'use strict';

  var E = OidoEngine, D = OidoData, Art = OidoArt, A = OidoAudio, M = typeof OidoMidi !== 'undefined' ? OidoMidi : null;
  var PREFIX = 'zs_oido_';

  var data = null, user = null, tier = 'intermediate', root = null;
  var seedBase = 0, seedN = 0;
  var view = 'home';
  var run = null;          // the round being played
  var cur = null;          // the question on screen (its state and its UI)
  var token = 0;           // bumps on every screen change; late timers check it

  // ---------------------------------------------------------------
  // Storage
  // ---------------------------------------------------------------
  function key() { return typeof getUserAppKey === 'function' ? getUserAppKey(PREFIX) : null; }
  function today() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function obj(x) { return x && typeof x === 'object' && !Array.isArray(x) ? x : {}; }
  function load() {
    var k = key(), d = {};
    if (k) { try { d = JSON.parse(localStorage.getItem(k)) || {}; } catch (e) { d = {}; } }
    d = obj(d);
    d.g = obj(d.g); d.n = obj(d.n); d.daily = obj(d.daily);
    d.v = 1;
    return d;
  }
  function save() {
    var k = key();
    if (!k) return;
    data.last = today();
    try { localStorage.setItem(k, JSON.stringify(data)); } catch (e) {}
    if (typeof CloudSync !== 'undefined' && CloudSync.online) { try { CloudSync.push(k); } catch (e) {} }
  }
  function totalStars() {
    if (typeof getAppStars === 'function') { try { return getAppStars('oido', data); } catch (e) {} }
    return E.stars(data);
  }

  // ---------------------------------------------------------------
  // Small helpers
  // ---------------------------------------------------------------
  function lang() { return typeof getKidLang === 'function' ? getKidLang() : 'en'; }
  function T(es, en) { if (es === en) return es; return typeof zsT === 'function' ? zsT(es, en) : en; }
  function P(pair) { return T(pair[0], pair[1]); }
  function lang1() { return lang() === 'en' ? 'en' : 'es'; }
  function P1(pair) { return lang1() === 'es' ? pair[0] : pair[1]; }
  function sfx(n) { if (typeof SFX !== 'undefined' && SFX[n]) { try { SFX[n](); } catch (e) {} } }
  function log(msg) { if (typeof ActivityLog !== 'undefined') { try { ActivityLog.log('Oído y Ritmo', '👂', msg); } catch (e) {} } }
  function nextSeed() { seedN++; return (seedBase + seedN * 7919) >>> 0; }
  function nn(m) {            // a note's name in the kid's language
    var es = E.noteName(m, 'es'), en = E.noteName(m, 'en');
    return lang() === 'es' ? es : lang() === 'en' ? en : es + ' (' + en + ')';
  }
  function nnShort(m) { return lang() === 'en' ? E.noteName(m, 'en') : E.noteName(m, 'es'); }

  // ── The guitar (Guitar Jam's synth and chord boxes) ──
  function GA() { return typeof GJAudio !== 'undefined' ? GJAudio : null; }
  function gUnlock() { var g = GA(); if (g) { try { g.unlock(); } catch (e) {} } }
  function gReady() { var g = GA(); return !!(g && g.ctx && g.ctx.state === 'running'); }
  // Strum a chord now, or `inSecs` seconds after OidoAudio's clock time `at`.
  function gStrum(name, dir, at) {
    var g = GA(), fr = E.chordFrets(name);
    if (!g || !fr) return;
    var when = 0;
    if (at != null) { try { when = g.now() + Math.max(0, at - A.now()); } catch (e) { when = 0; } }
    try { g.strum(fr, { dir: dir === 'U' || dir === 'up' ? 'up' : 'down', when: when }); } catch (e) {}
  }
  function gStop() { var g = GA(); if (g) { try { g.mute(); g.cancelScheduled(); } catch (e) {} } }
  // A chord's name for the kid: G, or «Sol (G)» in Spanish.
  function chordName(n) {
    var tones = E.chordTones(n);
    if (!tones || lang() === 'en') return n;
    var minor = /m7?$/.test(n), sev = /7$/.test(n);
    var es = E.noteName(tones[0], 'es') + (minor ? ' menor' : sev ? '' : ' mayor') + (sev ? (minor ? ' 7' : '7') : '');
    return lang() === 'es' ? es + ' (' + n + ')' : n + ' (' + es + ')';
  }
  function chordBoxSvg(n, opts) {
    var fr = E.chordFrets(n);
    if (!fr || typeof GJArt === 'undefined') return '';
    try { return GJArt.chordBox({ name: n, frets: fr }, Object.assign({ fingers: false }, opts || {})); } catch (e) { return ''; }
  }

  function h(tag, attrs, kids) {
    var el = document.createElement(tag), k;
    if (attrs) for (k in attrs) {
      var v = attrs[k];
      if (v === false || v === null || v === undefined) continue;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k === 'html') el.innerHTML = v;          // only our own SVG / static strings
      else if (k.indexOf('on') === 0 && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    }
    (kids || []).forEach(function (c) { if (c) el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return el;
  }
  function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); }
  function scanSpeak() { if (typeof ZsSpeak !== 'undefined' && ZsSpeak.scan) { try { ZsSpeak.scan(); } catch (e) {} } }
  function stopSpeak() { if (typeof ZsSpeak !== 'undefined' && ZsSpeak.stop) { try { ZsSpeak.stop(); } catch (e) {} } }
  function little() { return typeof ZsSpeak !== 'undefined' && ZsSpeak.little && ZsSpeak.little(); }
  // A paragraph the read-aloud button can say (in one language).
  function sayP(cls, es, en, id) { return h('p', { class: cls, id: id, 'data-speak': lang1() === 'es' ? es : en, text: T(es, en) }); }
  // Little-kid mode: say the question first, then play the sound (so the
  // voice and the music never talk over each other).
  function speakThen(pair, fn) {
    var tk = token, done = false;
    function go() { if (done || tk !== token) return; done = true; fn(); }
    if (!little() || typeof ZsTTS === 'undefined' || !ZsTTS.supported()) { go(); return; }
    var text = P1(pair), u = null;
    try { u = ZsTTS.speak(text, { lang: lang1() === 'es' ? 'es-CL' : 'en-US', onEnd: go, onError: go }); } catch (e) {}
    if (!u) { go(); return; }
    setTimeout(go, Math.min(7000, 900 + text.length * 75));
  }
  function later(ms, fn) { var tk = token; setTimeout(function () { if (tk === token) fn(); }, ms); }

  function starRow(n, size) {
    var row = h('span', { class: 'or-stars', role: 'img', 'aria-label': n + ' / 3 ' + T('estrellas', 'stars') });
    for (var i = 1; i <= 3; i++) row.appendChild(h('span', { class: 'or-star', html: Art.star(i <= n, size || 16) }));
    return row;
  }
  function gameInfo(id) { for (var i = 0; i < D.GAMES.length; i++) if (D.GAMES[i].id === id) return D.GAMES[i]; return null; }

  // ---------------------------------------------------------------
  // The piano over USB
  // ---------------------------------------------------------------
  function midiBar() {
    if (!M || !M.supported()) return null;
    var st = M.status(), names = M.names();
    var on = st === 'connected';
    var bar = h('div', { class: 'or-midi' + (on ? ' on' : ''), id: 'or-midi' }, [
      h('span', { class: 'or-midi-dot', 'aria-hidden': 'true' }),
      h('span', { class: 'or-midi-txt', text: on ? T('Piano conectado: ', 'Piano connected: ') + names[0]
        : st === 'denied' ? T('El navegador no dejó usar el piano. Revisa los permisos de MIDI.', 'The browser did not allow the piano. Check the MIDI permission.')
        : st === 'none' ? T('No encuentro un piano. Conéctalo por USB y enciéndelo.', 'No piano found. Plug it in over USB and turn it on.')
        : T('¿Tienes un piano digital? Conéctalo por USB.', 'Have a digital piano? Plug it in over USB.') })
    ]);
    if (!on) bar.appendChild(h('button', { type: 'button', class: 'or-btn or-small', id: 'or-midi-go', onclick: function () { M.connect(); } }, [T('Conectar piano', 'Connect piano')]));
    return bar;
  }
  function refreshMidiBar() {
    var old = document.getElementById('or-midi');
    if (!old) return;
    var nb = midiBar();
    if (nb) old.parentNode.replaceChild(nb, old);
  }

  // ---------------------------------------------------------------
  // Screens: home
  // ---------------------------------------------------------------
  function header(back, title) {
    return h('div', { class: 'or-head' }, [
      back ? h('button', { type: 'button', class: 'or-back', 'aria-label': T('Volver', 'Back'), onclick: back, text: '‹' }) : null,
      h('div', { class: 'or-brand' }, [h('span', { class: 'or-brand-ico', html: Art.bird(40, { sing: false }) }), h('span', { text: title || 'Oído y Ritmo' })]),
      h('span', { class: 'or-total', id: 'or-total', text: '★ ' + totalStars() })
    ]);
  }
  function leave() {
    token++;
    run = null; cur = null;
    try { A.stop(); } catch (e) {}
    gStop();
    stopSpeak();
  }

  function showHome() {
    leave();
    view = 'home';
    clear(root);
    root.appendChild(header());
    root.appendChild(h('div', { class: 'or-hero' }, [
      h('div', { class: 'or-hero-art', html: Art.bird(104, { label: T('Trino, el pajarito cantor', 'Trino the songbird') }) }),
      h('div', { class: 'or-hero-txt' }, [
        sayP('or-lead', 'Entrena tu oído y tu ritmo: escucha, piensa y responde. Cinco rondas al día bastan.',
          'Train your ear and your sense of rhythm: listen, think and answer. Five rounds a day is plenty.')
      ])
    ]));
    var t = today(), doneToday = data.daily.last === t, streak = E.dailyStreak(data.daily, t);
    root.appendChild(h('section', { class: 'or-daily' + (doneToday ? ' done' : ''), 'aria-label': T('Práctica del día', 'Today’s practice') }, [
      h('div', { class: 'or-daily-flame', html: Art.flame(42, streak > 0) }),
      h('div', { class: 'or-daily-txt' }, [
        h('div', { class: 'or-daily-k', text: T('Práctica del día', 'Today’s practice') }),
        h('div', { class: 'or-daily-t', text: T('5 rondas: ritmo y oído', '5 rounds: rhythm and ear') }),
        h('div', { class: 'or-daily-s', id: 'or-streak', text: streak
          ? T('Racha: ' + streak + (streak === 1 ? ' día' : ' días'), 'Streak: ' + streak + (streak === 1 ? ' day' : ' days')) + (data.daily.best > streak ? ' · ' + T('récord ', 'best ') + data.daily.best : '')
          : T('¡Empieza una racha hoy!', 'Start a streak today!') })
      ]),
      h('button', { type: 'button', class: 'or-btn or-primary', id: 'or-daily-go', onclick: function () { startRun('daily'); } },
        [doneToday ? T('Otra vez', 'Again') : T('Empezar', 'Start')])
    ]));
    var bar = midiBar();
    if (bar) root.appendChild(bar);
    var grid = h('div', { class: 'or-games' });
    E.gamesFor(tier).forEach(function (id) {
      var g = gameInfo(id), best = Math.max(0, Math.min(3, data.g[id] | 0));
      grid.appendChild(h('button', { type: 'button', class: 'or-game or-game-' + id, 'data-game': id, onclick: function () { startRun('game', id); } }, [
        h('span', { class: 'or-game-ico', html: Art.game(id, 58) }),
        h('span', { class: 'or-game-txt' }, [
          h('span', { class: 'or-game-t', text: P(g.t) }),
          h('span', { class: 'or-game-d', text: P(g.d) }),
          starRow(best, 15)
        ])
      ]));
    });
    root.appendChild(h('h2', { class: 'or-h2', text: T('Juegos', 'Games') }));
    root.appendChild(grid);
    root.appendChild(h('p', { class: 'or-foot' }, [
      h('a', { href: 'little-maestro.html', text: T('¿Tocas piano? Practica tus canciones en Little Maestro.', 'Learning the piano? Practise your songs in Little Maestro.') })
    ]));
    // Guitar Jam lives on here: chords on the neck, songs to strum, the tuner.
    if (E.tierIdx(tier) >= 1) {
      root.appendChild(h('a', { class: 'or-guitar-link', id: 'or-guitar-link', href: 'guitar-jam.html' }, [
        h('span', { class: 'or-guitar-ico', html: Art.guitar(46) }),
        h('span', { class: 'or-guitar-txt' }, [
          h('span', { class: 'or-guitar-t', text: T('Guitarra', 'Guitar') }),
          h('span', { class: 'or-guitar-d', text: T('Acordes en el mástil, canciones para rasguear y el afinador.', 'Chords on the neck, songs to strum and the tuner.') })
        ]),
        h('span', { class: 'or-guitar-go', 'aria-hidden': 'true', text: '›' })
      ]));
    }
    scanSpeak();
  }

  // ---------------------------------------------------------------
  // A round: 5 questions of one game, or the daily session
  // ---------------------------------------------------------------
  function startRun(mode, game) {
    leave();
    A.unlock();
    gUnlock();
    if (mode === 'daily') {
      var plan = E.dailyPlan(today(), tier);
      run = { mode: 'daily', items: plan.map(function (p) { return E.makeItem(p.game, tier, p.seed); }), i: 0, marks: [], points: 0 };
    } else {
      var items = [], prev = null;
      for (var i = 0; i < E.ROUND; i++) { prev = E.makeItem(game, tier, nextSeed(), prev); items.push(prev); }
      run = { mode: 'game', game: game, items: items, i: 0, marks: [], points: 0 };
    }
    showItem();
  }

  function progressDots() {
    var row = h('div', { class: 'or-dots', role: 'img', 'aria-label': T('Pregunta ', 'Question ') + (run.i + 1) + ' / ' + run.items.length });
    run.items.forEach(function (_, i) {
      var m = run.marks[i];
      row.appendChild(h('span', { class: 'or-dot' + (i === run.i && m == null ? ' now' : '') + (m === 1 ? ' ok' : m === 0.5 ? ' half' : m === 0 ? ' miss' : '') }));
    });
    return row;
  }

  function showItem() {
    token++;
    try { A.stop(); } catch (e) {}
    gStop();
    stopSpeak();
    view = 'play';
    var item = run.items[run.i], g = gameInfo(item.game);
    cur = { item: item, tries: 0, done: false, peek: false };
    clear(root);
    root.appendChild(header(showHome, run.mode === 'daily' ? T('Práctica del día', 'Today’s practice') : P(g.t)));
    var top = h('div', { class: 'or-top' }, [progressDots()]);
    if (run.mode === 'daily') top.appendChild(h('span', { class: 'or-round-name', text: P(g.t) }));
    root.appendChild(top);
    var card = h('section', { class: 'or-card or-card-' + item.game, id: 'or-card' });
    root.appendChild(card);
    cur.card = card;
    if (item.game === 'rhythm' || item.game === 'strum') playRhythm(card);
    else if (item.game === 'echo') playEcho(card);
    else playChoice(card);
    scanSpeak();
  }

  // Score this question and move on (or finish).
  function settle(points) {
    if (cur.done) return;
    cur.done = true;
    run.marks[run.i] = points;
    run.points += points;
    var dots = root.querySelector('.or-dots');
    if (dots) dots.parentNode.replaceChild(progressDots(), dots);
  }
  function nextButton() {
    var last = run.i >= run.items.length - 1;
    return h('button', { type: 'button', class: 'or-btn or-primary', id: 'or-next', onclick: function () {
      if (last) showDone(); else { run.i++; showItem(); }
    } }, [last ? T('Ver resultado', 'See how I did') : T('Siguiente', 'Next')]);
  }
  function feedback(kind, text) {
    var fb = document.getElementById('or-msg');
    if (!fb) return;
    fb.className = 'or-msg' + (kind ? ' ' + kind : '');
    fb.textContent = text || '';
  }

  // ---------------------------------------------------------------
  // Pitch questions with picture answers
  // ---------------------------------------------------------------
  var CHOICE_TXT = {
    high: ['Agudo', 'High'], low: ['Grave', 'Low'], same: ['Igual', 'Same'], diff: ['Distinto', 'Different'],
    up: ['Sube', 'Up'], down: ['Baja', 'Down'], hill: ['Sube y baja', 'Up, then down'], valley: ['Baja y sube', 'Down, then up'],
    major: ['Mayor', 'Major'], minor: ['Menor', 'Minor']
  };
  function choiceText(item, c) {
    if (item.game === 'interval') return D.INTERVALS[c].n;
    if (item.game === 'gchange' && c !== 'same' && c !== 'diff') return [chordName(c), chordName(c)];
    if (item.game === 'gchange') return c === 'same' ? ['El mismo', 'The same'] : ['Cambió', 'It changed'];
    if (item.game === 'chord' && tier === 'intermediate') return c === 'major' ? ['Alegre', 'Happy'] : ['Triste', 'Sad'];
    return CHOICE_TXT[c] || [c, c];
  }
  function promptFor(item) {
    switch (item.game) {
      case 'highlow': return ['Escucha. ¿Es un sonido agudo o grave?', 'Listen. Is it a high sound or a low sound?'];
      case 'same': return item.a.length === 1 ? ['Escucha dos sonidos. ¿Son iguales o distintos?', 'Listen to two sounds. Are they the same or different?']
                                              : ['Escucha dos melodías. ¿Son iguales o distintas?', 'Listen to two tunes. Are they the same or different?'];
      case 'direction': return item.choices.length > 2 ? ['Escucha la melodía. ¿Cómo se mueve?', 'Listen to the tune. How does it move?']
                                                       : ['Escucha la melodía. ¿Sube o baja?', 'Listen to the tune. Does it go up or down?'];
      case 'interval': return item.harmonic ? ['Dos notas juntas. ¿Qué intervalo es?', 'Two notes together. Which interval is it?']
                                            : ['Escucha dos notas. ¿Qué intervalo es?', 'Listen to two notes. Which interval is it?'];
      case 'chord': return tier === 'intermediate' ? ['Escucha el acorde. ¿Suena alegre o triste?', 'Listen to the chord. Does it sound happy or sad?']
                                                   : ['Escucha el acorde. ¿Es mayor o menor?', 'Listen to the chord. Is it major or minor?'];
      case 'gchange': return item.choices[0] === 'same'
        ? ['Escucha dos acordes de guitarra. ¿Cambió el acorde o fue el mismo?', 'Listen to two guitar chords. Did the chord change, or was it the same one?']
        : ['Empieza en ' + chordName(item.a) + '. ¿A qué acorde va?', 'It starts on ' + chordName(item.a) + '. Which chord does it go to?'];
    }
    return ['', ''];
  }
  // Play the question's sound. Returns when it ends (audio seconds).
  function sound(item) {
    switch (item.game) {
      case 'highlow': A.piano(item.notes[0], A.now() + A.LEAD, 1.3, 0.9); return 1.6;
      case 'same': {
        var step = item.a.length === 1 ? 0.9 : 0.5;
        var m1 = A.melody(item.a, { step: step });
        A.melody(item.b, { step: step, at: m1.end + 0.5 - A.LEAD });
        return (item.a.length * step) * 2 + 0.7;
      }
      case 'direction': { var stp = tier === 'beginner' ? 0.85 : 0.55; A.melody(item.notes, { step: stp }); return item.notes.length * stp + 0.3; }
      case 'interval':
        if (item.harmonic) { A.chord(item.notes, { dur: 1.6 }); return 1.8; }
        A.melody(item.notes, { step: 0.85 }); return 1.9;
      case 'chord':
        if (item.arpeggio) {
          var ar = A.melody(item.notes, { step: 0.42, vel: 0.7 });
          A.chord(item.notes, { at: ar.end + 0.1 - A.LEAD, dur: 1.6 });
          return item.notes.length * 0.42 + 1.9;
        }
        A.chord(item.notes, { dur: 1.8 }); return 2;
      case 'gchange': {
        var t0 = A.now() + A.LEAD;
        gStrum(item.a, 'D', t0);
        gStrum(item.a, 'D', t0 + 0.7);
        gStrum(item.b, 'D', t0 + 1.6);
        gStrum(item.b, 'D', t0 + 2.3);
        return 3.6;
      }
    }
    return 1;
  }

  function playChoice(card) {
    var item = cur.item, pr = promptFor(item);
    card.appendChild(sayP('or-q', pr[0], pr[1], 'or-q'));
    var listen = h('button', { type: 'button', class: 'or-btn or-listen', id: 'or-listen', onclick: function () { A.unlock(); if (item.game === 'gchange') gUnlock(); hear(); } },
      [h('span', { class: 'or-ico-speaker', 'aria-hidden': 'true' }), T('Escuchar', 'Listen')]);
    card.appendChild(h('div', { class: 'or-listen-row' }, [listen]));
    var opts = h('div', { class: 'or-opts or-opts-' + item.choices.length, role: 'group', 'aria-label': P(pr) });
    item.choices.forEach(function (c) {
      var pic = item.game === 'interval' ? intervalPic(+c)
        : item.game === 'gchange' && c !== 'same' && c !== 'diff' ? chordBoxSvg(c, { title: false, names: false })
        : Art.choice(c, item.game === 'highlow' ? 92 : 84);
      opts.appendChild(h('button', { type: 'button', class: 'or-opt', 'data-choice': c, onclick: function () { answer(c); } }, [
        h('span', { class: 'or-opt-pic', html: pic }),
        h('span', { class: 'or-opt-t', text: P(choiceText(item, c)) })
      ]));
    });
    card.appendChild(opts);
    card.appendChild(h('p', { class: 'or-msg', id: 'or-msg', role: 'status', 'aria-live': 'polite' }));
    card.appendChild(h('div', { class: 'or-explain', id: 'or-explain' }));
    card.appendChild(h('div', { class: 'or-actions', id: 'or-actions' }));
    var playing = false;
    function hear() {
      if (playing) return;
      playing = true;
      listen.classList.add('playing');
      var secs = sound(item);
      later(secs * 1000, function () { playing = false; listen.classList.remove('playing'); });
    }
    cur.hear = hear;
    speakThen(pr, function () { later(250, function () { if (item.game === 'gchange' ? gReady() : A.ready()) hear(); }); });
  }
  function intervalPic(n) {
    // the interval written from C, on a small staff
    var sp = E.spellInterval(60, n, n === 8 ? 12 : { 2: 2, 3: 4, 4: 5, 5: 7, 6: 9 }[n]);
    return Art.staff([{ m: 60 }, { m: sp.midi, spell: sp }], { step: 34, noStems: true });
  }

  function answer(c) {
    if (!cur || cur.done) return;
    var item = cur.item, ok = c === item.answer;
    root.querySelectorAll('.or-opt').forEach(function (b) {
      b.disabled = true;
      var v = b.getAttribute('data-choice');
      if (v === item.answer) b.classList.add('right');
      else if (v === c) b.classList.add('wrong');
    });
    sfx(ok ? 'correct' : 'wrong');
    settle(ok ? 1 : 0);
    var right = P(choiceText(item, item.answer));
    feedback(ok ? 'good' : 'bad', ok ? pickPraise() : T('Era: ', 'It was: ') + right + '.');
    explain(item);
    var acts = document.getElementById('or-actions');
    acts.appendChild(h('button', { type: 'button', class: 'or-btn', id: 'or-again', onclick: function () { A.stop(); gStop(); sound(item); } }, [T('Escuchar otra vez', 'Hear it again')]));
    acts.appendChild(nextButton());
    scanSpeak();
  }
  function pickPraise() {
    var p = [['¡Muy bien!', 'Well done!'], ['¡Bien escuchado!', 'Good listening!'], ['¡Exacto!', 'Exactly!'], ['¡Así es!', 'That’s right!']];
    return P(p[(run.i + seedN) % p.length]);
  }
  function explain(item) {
    var box = document.getElementById('or-explain');
    if (!box) return;
    var es = '', en = '', pic = '';
    switch (item.game) {
      case 'highlow':
        if (item.answer === 'high') { es = 'Agudo: un sonido alto y delgado, como el canto de un pajarito.'; en = 'High: a thin, high sound, like a little bird singing.'; }
        else { es = 'Grave: un sonido bajo y grueso, como un elefante o un tambor grande.'; en = 'Low: a deep, thick sound, like an elephant or a big drum.'; }
        break;
      case 'same':
        if (item.answer === 'same') { es = 'Eran iguales.'; en = 'They were the same.'; }
        else if (item.a.length === 1) {
          var upS = item.b[0] > item.a[0];
          es = 'Eran distintos: el segundo era más ' + (upS ? 'agudo.' : 'grave.'); en = 'They were different: the second one was ' + (upS ? 'higher.' : 'lower.');
        } else {
          var up = item.b[item.changed] > item.a[item.changed], k = item.changed + 1;
          es = 'Eran distintas: cambió la nota ' + k + ', que ' + (up ? 'subió.' : 'bajó.');
          en = 'They were different: note ' + k + ' went ' + (up ? 'higher.' : 'lower.');
        }
        pic = item.a.length > 1 ? Art.staff(item.b.map(function (m, i) { return { m: m, color: i === item.changed ? Art.COLORS.CORAL : null, label: nnShort(m) }; }), { labels: true, step: 40 }) : '';
        break;
      case 'direction':
        es = { up: 'La melodía subía: cada nota más aguda.', down: 'La melodía bajaba: cada nota más grave.', hill: 'La melodía subía y después bajaba, como un cerro.', valley: 'La melodía bajaba y después subía, como un valle.' }[item.answer];
        en = { up: 'The tune went up: each note higher.', down: 'The tune went down: each note lower.', hill: 'The tune went up and then down, like a hill.', valley: 'The tune went down and then up, like a valley.' }[item.answer];
        pic = tier === 'beginner' ? '' : Art.staff(item.notes.map(function (m) { return { m: m, label: nnShort(m) }; }), { labels: true, step: 40 });
        break;
      case 'interval': {
        var info = D.INTERVALS[item.answer], sp = E.spellInterval(item.notes[0], +item.answer, item.semis);
        var li = D.LETTERS.indexOf(E.noteName(item.notes[0], 'en').replace('♯', '')), names = [], namesEs = [];
        for (var i = 0; i < +item.answer; i++) { names.push(D.LETTERS[(li + i) % 7]); namesEs.push(D.SOLFEGE[(li + i) % 7]); }
        es = 'Una ' + info.name[0] + ' (' + info.n[0] + '): ' + namesEs.join('-') + ' son ' + item.answer + ' notas. Suena ' + info.song[0] + '.';
        en = 'A ' + info.name[1] + ': ' + names.join('-') + ' is ' + item.answer + ' notes. It sounds ' + info.song[1] + '.';
        pic = Art.staff([{ m: item.notes[0], label: nnShort(item.notes[0]) }, { m: item.notes[1], spell: sp, label: (lang() === 'en' ? D.LETTERS[sp.letter] : D.SOLFEGE[sp.letter]) + (sp.acc > 0 ? '♯' : sp.acc < 0 ? '♭' : '') }], { labels: true, step: 46 });
        break;
      }
      case 'chord':
        if (tier === 'intermediate') {
          es = item.answer === 'major' ? 'Alegre: es un acorde mayor, suena brillante.' : 'Triste: es un acorde menor, suena más oscuro.';
          en = item.answer === 'major' ? 'Happy: it is a major chord, it sounds bright.' : 'Sad: it is a minor chord, it sounds darker.';
        } else {
          es = item.answer === 'major' ? 'Mayor: suena brillante. La nota del medio está a 4 semitonos de la de abajo.' : 'Menor: suena más oscuro. La nota del medio está a solo 3 semitonos de la de abajo.';
          en = item.answer === 'major' ? 'Major: it sounds bright. The middle note is 4 half steps above the bottom one.' : 'Minor: it sounds darker. The middle note is only 3 half steps above the bottom one.';
        }
        break;
      case 'gchange': {
        // The two chords, their notes, and the same notes on the piano.
        var na = tonesTxt(item.a), nb = tonesTxt(item.b);
        if (item.a === item.b) {
          es = 'Fue el mismo acorde dos veces: ' + chordName(item.a) + ', con las notas ' + na[0] + '.';
          en = 'It was the same chord twice: ' + chordName(item.a) + ', with the notes ' + na[1] + '.';
        } else {
          es = chordName(item.a) + ' → ' + chordName(item.b) + '. ' + item.a + ' tiene las notas ' + na[0] + '; ' + item.b + ': ' + nb[0] + '. En el piano son las mismas notas.';
          en = chordName(item.a) + ' → ' + chordName(item.b) + '. ' + item.a + ' has the notes ' + na[1] + '; ' + item.b + ': ' + nb[1] + '. On the piano they are the same notes.';
        }
        box.appendChild(sayP('or-why', es, en));
        var row = h('div', { class: 'or-gchords' });
        (item.a === item.b ? [item.a] : [item.a, item.b]).forEach(function (n) {
          row.appendChild(h('div', { class: 'or-gchord' }, [
            h('div', { class: 'or-gchord-box', html: chordBoxSvg(n) }),
            h('div', { class: 'or-gchord-keys', html: Art.keys(E.chordTones(n), { label: T('Las notas de ', 'The notes of ') + n + T(' en el piano', ' on the piano') }) })
          ]));
        });
        box.appendChild(row);
        return;
      }
    }
    if (es) box.appendChild(sayP('or-why', es, en));
    if (pic) box.appendChild(h('div', { class: 'or-staff', html: pic }));
  }
  function tonesTxt(n) {
    var t = E.chordTones(n) || [];
    return [t.map(function (m) { return E.noteName(m, 'es'); }).join('-'), t.map(function (m) { return E.noteName(m, 'en'); }).join('-')];
  }

  // ---------------------------------------------------------------
  // Rhythm echo
  // ---------------------------------------------------------------
  // A strum pattern: an arrow for each strum (↓ down, ↑ up), the count
  // under it (1 & 2 &, or 1 · · 2 · · in 6/8), one group per bar.
  // o.now: the strum sounding now; o.marks: how each strum went.
  function strumHTML(p, o) {
    o = o || {};
    var ico = function (d) { return typeof GJArt !== 'undefined' ? GJArt.icon(d === 'D' ? 'down' : 'up', 22) : (d === 'D' ? '↓' : '↑'); };
    var per = p.strum.length, k = 0, out = '';
    for (var b = 0; b < p.bars; b++) {
      out += '<span class="or-sbar">';
      for (var i = 0; i < per; i++) {
        var c = p.steps[b * per + i], beat = i % p.sub === 0;
        var lbl = beat ? String(i / p.sub + 1) : (p.sub === 2 ? '&' : '·');
        var cls = 'or-sstep' + (beat ? ' beat' : '');
        if (c === 'D' || c === 'U') {
          if (o.now === k) cls += ' now';
          if (o.marks && o.marks[k]) cls += ' ' + o.marks[k];
          out += '<span class="' + cls + '" data-dir="' + c + '"><span class="or-sarrow">' + ico(c) + '</span><small>' + lbl + '</small></span>';
          k++;
        } else {
          out += '<span class="' + cls + ' off"><span class="or-sarrow"><i></i></span><small>' + lbl + '</small></span>';
        }
      }
      out += '</span>';
    }
    return '<div class="or-strum" role="img" aria-label="' + T('Rasgueo: ', 'Strum: ') + p.strum.replace(/-/g, '·') + '">' + out + '</div>';
  }

  function playRhythm(card) {
    var item = cur.item, p = item.pattern, cfg = E.rhythmCfg(tier);
    var strum = item.game === 'strum', nb = strum ? p.bpb : 4, bpm = strum ? item.bpm : cfg.bpm;
    var hidden = E.tierIdx(tier) <= 1 ? true : 'blank';
    var R = cur.r = { phase: 'idle', taps: [], t0: 0, perfT0: 0, beat: 60 / bpm, raf: 0, shown: false, result: null, now: -1 };

    if (strum) {
      card.appendChild(sayP('or-q', 'Escucha el rasgueo. Después tócalo en la guitarra: un toque por cada flecha.', 'Listen to the strum. Then play it on the guitar: one tap for each arrow.', 'or-q'));
      var meter = p.sub === 3 ? '6/8' : p.bpb + '/4';
      card.appendChild(h('p', { class: 'or-sub', id: 'or-strum-info', text: (item.song ? T('El rasgueo de ', 'The strum of ') + P(item.song) + ' · ' : '') +
        T('Acorde: ', 'Chord: ') + chordName(item.chord) + ' · ' + meter }));
      card.appendChild(h('p', { class: 'or-sub zs-extra', text: T('↓ hacia abajo, ↑ hacia arriba: la guitarra elige la dirección por ti. También sirve la barra espaciadora.', '↓ down, ↑ up: the guitar picks the direction for you. The space bar works too.') }));
    } else {
      card.appendChild(sayP('or-q', 'Escucha el ritmo. Después repítelo en el tambor.', 'Listen to the rhythm. Then tap it back on the drum.', 'or-q'));
      card.appendChild(h('p', { class: 'or-sub zs-extra', text: T('También sirve la barra espaciadora o cualquier tecla del piano.', 'The space bar or any piano key works too.') }));
    }
    var notation = h('div', { class: 'or-notation' + (strum ? ' or-notation-strum' : ''), id: 'or-notation' });
    card.appendChild(notation);
    var lights = h('div', { class: 'or-beats', id: 'or-beats', 'aria-hidden': 'true' });
    for (var i = 0; i < nb; i++) lights.appendChild(h('span', { class: 'or-beat' }));
    var count = h('span', { class: 'or-count', id: 'or-count', 'aria-live': 'polite' });

    var bListen = h('button', { type: 'button', class: 'or-btn or-listen', id: 'or-listen', onclick: function () { A.unlock(); if (strum) gUnlock(); listen(); } },
      [h('span', { class: 'or-ico-speaker', 'aria-hidden': 'true' }), T('Escuchar', 'Listen')]);
    var bGo = h('button', { type: 'button', class: 'or-btn or-primary', id: 'or-go', onclick: function () { A.unlock(); if (strum) gUnlock(); attempt(); } }, [T('¡Ahora tú!', 'Your turn!')]);
    var bPeek = h('button', { type: 'button', class: 'or-btn or-small', id: 'or-peek', onclick: function () { cur.peek = true; R.shown = true; bPeek.disabled = true; draw(); } }, [T('Ver las notas', 'Show the notes')]);
    card.appendChild(h('p', { class: 'or-msg', id: 'or-msg', role: 'status', 'aria-live': 'polite' }));
    // The strum pattern is always on screen (reading it is the point), so no peeking.
    card.appendChild(h('div', { class: 'or-actions or-rh-actions' }, strum ? [bListen, bGo] : [bListen, bGo, bPeek]));
    card.appendChild(h('div', { class: 'or-actions', id: 'or-actions' }));
    card.appendChild(h('div', { class: 'or-beat-row' }, [lights, count]));

    var pad = strum
      ? h('button', { type: 'button', class: 'or-pad or-pad-guitar', id: 'or-pad', 'aria-label': T('Guitarra: rasguea aquí', 'Guitar: strum here'), html: Art.guitar(220, { strings: true }) })
      : h('button', { type: 'button', class: 'or-pad', id: 'or-pad', 'aria-label': T('Tambor: toca aquí', 'Drum: tap here'), html: Art.drum(200) });
    pad.addEventListener('pointerdown', function (e) { e.preventDefault(); tap(e.timeStamp, false); });
    pad.addEventListener('click', function (e) { e.preventDefault(); });
    card.appendChild(h('div', { class: 'or-pad-wrap' }, [pad]));

    function draw() {
      if (strum) {
        notation.innerHTML = strumHTML(p, { now: R.now, marks: R.result ? R.result.notes.map(function (n) { return n.status; }) : null });
        return;
      }
      var o = { syl: R.shown || !!R.result, now: R.now };
      // two bars on a phone: one bar per line
      if (p.beats > 4 && (notation.clientWidth || 999) < 520) o.rowBeats = 4;
      if (!R.shown && !R.result) o.hidden = hidden;
      if (R.result) {
        o.marks = R.result.notes.map(function (n) { return n.status; });
        // the kid's taps, moved into the rhythm's time (undoing the shift and stretch)
        var used = {};
        R.result.notes.forEach(function (n) { if (n.tap != null) used[n.tap] = 1; });
        o.taps = R.result.taps.map(function (t) { return { t: (t - R.result.shift) / R.result.scale, extra: !used[t] }; });
      }
      notation.innerHTML = Art.rhythm(p, o);
    }
    function setBeat(i, counting) {
      var ls = lights.children;
      for (var k = 0; k < ls.length; k++) ls[k].className = 'or-beat' + (k === i ? (counting ? ' on count' : ' on') : '');
    }
    function busy(on) { bListen.disabled = on; bGo.disabled = on || cur.done; }

    // Animate beat lights and the note being played, from the audio clock.
    function animate(sched, opts) {
      cancelAnimationFrame(R.raf);
      var tk = token, began = performance.now(), t0 = A.now();
      function frame() {
        if (tk !== token) return;
        if (A.now() === t0 && performance.now() - began > 2500) {      // the audio clock never started
          setBeat(-1); count.textContent = ''; R.phase = 'idle'; busy(false);
          feedback('bad', T('No puedo tocar sonido. Toca «Escuchar» otra vez.', 'I can’t play sound yet. Tap “Listen” again.'));
          return;
        }
        var now = A.now() - A.latency();
        var b = (now - sched.start) / sched.beat;
        var countBeats = opts.count;
        if (b < 0) setBeat(-1);
        else if (b < countBeats) { setBeat(Math.floor(b) % nb, true); count.textContent = String(Math.floor(b) + 1); }
        else {
          var rb = b - countBeats;
          setBeat(rb < p.beats ? Math.floor(rb) % nb : -1, false);
          if (opts.record) count.textContent = rb < p.beats + 0.6 ? T('¡Ahora!', 'Now!') : '';
          else count.textContent = '';
          if (!opts.record) {
            var ni = -1;
            p.onsets.forEach(function (at, i) { if (rb >= at - 0.05 && rb < at + (strum ? 0.3 : 0.45)) ni = i; });
            if (ni !== R.now) { R.now = ni; draw(); }
          }
        }
        if (b < countBeats + p.beats + (opts.record ? 0.8 : 0.3)) R.raf = requestAnimationFrame(frame);
        else { setBeat(-1); count.textContent = ''; if (R.now !== -1) { R.now = -1; draw(); } opts.done && opts.done(); }
      }
      R.raf = requestAnimationFrame(frame);
    }

    function listen() {
      if (R.phase !== 'idle' && R.phase !== 'result') return;
      A.stop(); gStop();
      R.phase = 'listen'; busy(true);
      var sched = A.rhythm({ bpm: bpm, count: nb, onsets: strum ? [] : p.onsets, beats: p.beats });
      if (strum) p.onsets.forEach(function (at, i) { gStrum(item.chord, p.dirs[i], sched.t0 + at * sched.beat); });
      animate({ start: sched.start, beat: sched.beat }, { count: nb, record: false, done: function () { R.phase = cur.done ? 'result' : 'idle'; busy(false); } });
    }
    function attempt() {
      if (cur.done || (R.phase !== 'idle' && R.phase !== 'result')) return;
      A.stop(); gStop();
      R.phase = 'record'; R.taps = []; R.result = null; busy(true);
      feedback('', '');
      // nothing keeps the focus, so the space bar taps instead of pressing a button
      try { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); } catch (e) {}
      draw();
      var sched = A.rhythm({ bpm: bpm, count: nb, onsets: [], beats: p.beats, pulse: E.tierIdx(tier) <= 1 });
      R.t0 = sched.t0;
      R.perfT0 = A.perfAt(sched.t0) + A.latency() * 1000;
      animate({ start: sched.start, beat: sched.beat }, { count: nb, record: true, done: function () { if (R.phase === 'record') finish(R.taps); } });
    }
    // A tap: from the drum (t = the event's time), the space bar or a MIDI key.
    function tap(t, fromMidi) {
      var bt = ((typeof t === 'number' && t > 0 ? t : performance.now()) - R.perfT0) / 1000 / R.beat;
      if (strum) {
        // the strum's direction: the arrow nearest this moment of the pattern
        var dir = R.phase === 'record' ? E.strumDirAt(p, bt) : 'D';
        if (!fromMidi) gStrum(item.chord, dir);
        pad.setAttribute('data-dir', dir);
      } else if (!fromMidi) A.drum(0, 0.9);
      pad.classList.remove('hit'); void pad.offsetWidth; pad.classList.add('hit');
      if (R.phase !== 'record') return;
      if (bt < -1.2) return;                                    // still in the count-in
      R.taps.push(bt);
    }
    function finish(taps) {
      cancelAnimationFrame(R.raf);
      setBeat(-1); count.textContent = '';
      cur.tries++;
      var res = E.scoreRhythm(p.onsets, taps, tier);
      R.result = res; R.phase = 'result'; R.now = -1;
      draw();
      busy(false);
      var acts = document.getElementById('or-actions');
      clear(acts);
      if (res.correct) {
        sfx('correct');
        settle(cur.tries === 1 && !cur.peek ? 1 : 0.5);
        feedback('good', res.perfect ? T('¡Perfecto! Justo a tiempo.', 'Perfect! Right on time.') : T('¡Bien! Ese es el ritmo.', 'Well done! That’s the rhythm.') + timingNote(res));
        bGo.disabled = true; bPeek.disabled = true;
        acts.appendChild(nextButton());
      } else {
        sfx('wrong');
        var why = rhythmWhy(res, taps);
        if (cur.tries < 2) {
          // the notes are shown after every try (green on time, orange
          // early or late, red missed), so the second try can use them
          R.shown = true; bPeek.disabled = true;
          draw();
          feedback('bad', why + ' ' + (strum ? T('Mira las flechas, escucha otra vez y vuelve a intentarlo.', 'Look at the arrows, listen again and have another go.') : T('Mira las notas, escucha otra vez y vuelve a intentarlo.', 'Look at the notes, listen again and have another go.')));
        } else {
          settle(0);
          R.shown = true;
          draw();
          feedback('bad', why + ' ' + (strum ? T('Mira las flechas y escúchalo una vez más.', 'Look at the arrows and hear it once more.') : T('Mira las notas y escúchalo una vez más.', 'Look at the notes and hear it once more.')));
          bGo.disabled = true; bPeek.disabled = true;
          acts.appendChild(nextButton());
        }
      }
      scanSpeak();
    }
    function timingNote(res) {
      var late = res.notes.filter(function (n) { return n.status === 'late'; }).length, early = res.notes.filter(function (n) { return n.status === 'early'; }).length;
      if (!late && !early) return '';
      return ' ' + (late >= early ? T('Algunas notas llegaron un poco tarde.', 'A few notes came a little late.') : T('Algunas notas llegaron un poco antes.', 'A few notes came a little early.'));
    }
    function rhythmWhy(res, taps) {
      if (!taps.length) return T('No escuché ningún toque.', 'I didn’t hear any taps.');
      var miss = res.misses, extra = res.extra.length, n = p.onsets.length;
      var wEs = strum ? 'rasgueos' : 'notas', wEn = strum ? 'strums' : 'notes';
      if (taps.length < n && miss) return T('Faltaron ' + wEs + ': el ritmo tiene ' + n + ' y tocaste ' + taps.length + '.', 'Some ' + wEn + ' were missing: the rhythm has ' + n + ' and you tapped ' + taps.length + '.');
      if (taps.length > n) return T('Sobraron toques: el ritmo tiene ' + n + ' ' + wEs + ' y tocaste ' + taps.length + '.', 'Too many taps: the rhythm has ' + n + ' ' + wEn + ' and you tapped ' + taps.length + '.');
      if (miss || extra) return T('Los ' + wEs + ' no calzaron con el ritmo.', 'The ' + wEn + ' didn’t line up with the rhythm.');
      return T('Casi.', 'Almost.');
    }

    cur.tap = tap;
    cur._t = { pattern: p, finish: function (taps) { R.phase = 'record'; finish(taps); }, state: function () { return { phase: R.phase, taps: R.taps.slice(), tries: cur.tries, result: R.result }; } };
    draw();
    speakThen(strum ? ['Escucha el rasgueo.', 'Listen to the strum.'] : ['Escucha el ritmo.', 'Listen to the rhythm.'], function () { later(300, function () { if (A.ready() && (!strum || gReady())) listen(); }); });
  }

  // ---------------------------------------------------------------
  // Melody echo: the on-screen keyboard (C4 to C5) and the real piano
  // ---------------------------------------------------------------
  var KEYMAP = { a: 60, w: 61, s: 62, e: 63, d: 64, f: 65, t: 66, g: 67, y: 68, h: 69, u: 70, j: 71, k: 72 };

  // pool: keys to mark with a dot (the youngest use only those).
  function keyboard(onKey, pool) {
    var kb = h('div', { class: 'or-kb', id: 'or-kb', role: 'group', 'aria-label': T('Teclado', 'Keyboard') });
    var whites = E.whiteKeys(60, 72);
    whites.forEach(function (m, i) {
      var k = h('button', { type: 'button', class: 'or-key white' + (pool && pool.indexOf(m) >= 0 ? ' pool' : ''), 'data-m': m, 'aria-label': nn(m) }, [h('span', { class: 'or-key-n', text: nnShort(m) })]);
      k.style.left = (i * 100 / whites.length) + '%';
      k.style.width = (100 / whites.length) + '%';
      kb.appendChild(k);
    });
    [61, 63, 66, 68, 70].forEach(function (m) {
      var wi = whites.indexOf(m - 1);
      var k = h('button', { type: 'button', class: 'or-key black', 'data-m': m, 'aria-label': nn(m) });
      k.style.left = ((wi + 1) * 100 / whites.length - 3.6) + '%';
      kb.appendChild(k);
    });
    kb.addEventListener('pointerdown', function (e) {
      var k = e.target.closest('.or-key');
      if (!k) return;
      e.preventDefault();
      onKey(+k.getAttribute('data-m'), false);
    });
    return kb;
  }
  function flashKey(m) {
    var disp = m >= 60 && m <= 72 ? m : 60 + (((m - 60) % 12) + 12) % 12;
    var k = root.querySelector('.or-key[data-m="' + disp + '"]');
    if (!k) return;
    k.classList.remove('down'); void k.offsetWidth; k.classList.add('down');
    later(220, function () { k.classList.remove('down'); });
  }

  function playEcho(card) {
    var item = cur.item, target = item.notes, played = [], playing = false;
    card.appendChild(sayP('or-q', 'Escucha la melodía y tócala en el teclado o en tu piano.', 'Listen to the tune and play it on the keyboard or on your piano.', 'or-q'));
    if (tier !== 'expert') card.appendChild(h('p', { class: 'or-sub', id: 'or-start', text: T('Empieza en ' + E.noteName(target[0], 'es') + '.', 'It starts on ' + E.noteName(target[0], 'en') + '.') }));
    var bListen = h('button', { type: 'button', class: 'or-btn or-listen', id: 'or-listen', onclick: function () { A.unlock(); hear(); } },
      [h('span', { class: 'or-ico-speaker', 'aria-hidden': 'true' }), T('Escuchar', 'Listen')]);
    var bUndo = h('button', { type: 'button', class: 'or-btn or-small', id: 'or-undo', onclick: function () { if (!cur.done && played.length) { played.pop(); drawSlots(); } } }, [T('Borrar', 'Undo')]);
    card.appendChild(h('div', { class: 'or-listen-row' }, [bListen, bUndo]));
    var slots = h('div', { class: 'or-slots', id: 'or-slots', 'aria-live': 'polite' });
    card.appendChild(slots);
    card.appendChild(keyboard(function (m, fromMidi) { press(m, fromMidi); }, tier === 'beginner' ? E.echoCfg(tier).pool : null));
    var bar = midiBar();
    if (bar) card.appendChild(bar);
    card.appendChild(h('p', { class: 'or-msg', id: 'or-msg', role: 'status', 'aria-live': 'polite' }));
    card.appendChild(h('div', { class: 'or-explain', id: 'or-explain' }));
    card.appendChild(h('div', { class: 'or-actions', id: 'or-actions' }));

    function drawSlots(res) {
      clear(slots);
      target.forEach(function (m, i) {
        var got = played[i], cls = 'or-slot';
        if (res) cls += res.notes[i].ok ? ' ok' : ' bad';
        else if (i === played.length) cls += ' next';
        slots.appendChild(h('span', { class: cls, text: got == null ? '' : nnShort(got) }));
      });
    }
    function hear() {
      if (playing) return;
      playing = true; bListen.classList.add('playing');
      var step = tier === 'beginner' ? 0.8 : 0.62;
      A.melody(target, { step: step });
      later((target.length * step + 0.3) * 1000, function () { playing = false; bListen.classList.remove('playing'); });
    }
    function press(m, fromMidi) {
      if (!fromMidi) A.piano(m, 0, 0.5, 0.8);
      flashKey(m);
      if (cur.done || played.length >= target.length) return;
      played.push(m);
      drawSlots();
      if (played.length === target.length) later(350, check);
    }
    function check() {
      cur.tries++;
      var res = E.echoCheck(target, played);
      drawSlots(res);
      var acts = document.getElementById('or-actions');
      clear(acts);
      if (res.correct) {
        sfx('correct');
        settle(cur.tries === 1 ? 1 : 0.5);
        feedback('good', T('¡Muy bien! Tocaste la melodía.', 'Well done! You played the tune.'));
        reveal(res);
        acts.appendChild(nextButton());
      } else if (cur.tries < 2) {
        sfx('wrong');
        feedback('bad', T('Acertaste ' + res.right + ' de ' + target.length + '. Escucha otra vez y vuelve a tocarla.', 'You got ' + res.right + ' of ' + target.length + '. Listen again and play it once more.'));
        later(1400, function () { played = []; drawSlots(); hear(); });
      } else {
        sfx('wrong');
        settle(0);
        feedback('bad', T('Así era la melodía:', 'This was the tune:'));
        reveal(res);
        acts.appendChild(h('button', { type: 'button', class: 'or-btn', id: 'or-again', onclick: function () { A.stop(); hear(); } }, [T('Escuchar otra vez', 'Hear it again')]));
        acts.appendChild(nextButton());
      }
      scanSpeak();
    }
    function reveal(res) {
      var box = document.getElementById('or-explain');
      if (!box) return;
      box.innerHTML = '';
      box.appendChild(h('div', { class: 'or-staff', html: Art.staff(target.map(function (m, i) { return { m: m, color: res.notes[i].ok ? Art.COLORS.OK : Art.COLORS.CORAL, label: nnShort(m) }; }), { labels: true, step: 46 }) }));
    }
    cur.press = press;
    cur._t = { target: target, played: function () { return played.slice(); } };
    drawSlots();
    speakThen(['Escucha la melodía.', 'Listen to the tune.'], function () { later(300, function () { if (A.ready()) hear(); }); });
  }

  // ---------------------------------------------------------------
  // The end of a round
  // ---------------------------------------------------------------
  function showDone() {
    var r = run, stars = E.roundStars(r.points, tier), id = r.mode === 'daily' ? null : r.game;
    var prev = id ? (data.g[id] | 0) : 0;
    if (id) {
      data.g[id] = Math.max(prev, stars);
      data.n[id] = (data.n[id] | 0) + 1;
    } else {
      var before = data.daily.last;
      data.daily = E.dailyFinish(data.daily, today());
      r.newDay = before !== data.daily.last;
    }
    save();
    var g = id ? gameInfo(id) : null;
    log((g ? P1(g.t) : P1(['Práctica del día', 'Daily practice'])) + ': ' + r.points + '/' + r.items.length);
    leave();
    view = 'done';
    clear(root);
    root.appendChild(header(showHome));
    var right = r.points;
    var card = h('section', { class: 'or-card or-done', id: 'or-done' }, [
      h('div', { class: 'or-done-art', html: Art.bird(120) }),
      h('h1', { class: 'or-h1', text: stars === 3 ? T('¡Excelente oído!', 'A great ear!') : stars >= 1 ? T('¡Bien hecho!', 'Well done!') : T('¡Sigue practicando!', 'Keep practising!') }),
      starRow(stars, 34),
      h('p', { class: 'or-score', id: 'or-score', text: T(fmt(right) + ' de ' + r.items.length + ' bien', fmt(right) + ' of ' + r.items.length + ' right') }),
      r.mode === 'daily'
        ? h('p', { class: 'or-sub', text: r.newDay ? T('Práctica de hoy lista. Racha: ', 'Today’s practice is done. Streak: ') + data.daily.streak : T('Ya habías practicado hoy. ¡Más práctica, mejor oído!', 'You had already practised today. More practice, better ears!') })
        : (stars > prev ? h('p', { class: 'or-sub', text: T('¡Tu mejor resultado en este juego!', 'Your best result in this game!') }) : null),
      h('div', { class: 'or-actions' }, [
        h('button', { type: 'button', class: 'or-btn', id: 'or-home', onclick: showHome }, [T('Volver', 'Back')]),
        h('button', { type: 'button', class: 'or-btn or-primary', id: 'or-replay', onclick: function () { startRun(r.mode, r.game); } }, [T('Jugar otra vez', 'Play again')])
      ])
    ]);
    root.appendChild(card);
    if (stars >= 2) sfx('cheer');
    var tot = document.getElementById('or-total');
    if (tot) tot.textContent = '★ ' + totalStars();
    scanSpeak();
  }
  function fmt(x) { return x % 1 ? String(x).replace('.', lang1() === 'es' ? ',' : '.') : String(x); }

  // ---------------------------------------------------------------
  // Keys and the piano
  // ---------------------------------------------------------------
  function onKeyUp(e) {
    if (cur && (cur.item.game === 'rhythm' || cur.item.game === 'strum') && (e.code === 'Space' || e.key === ' ')) e.preventDefault();
  }
  function onKeyDown(e) {
    if (!cur || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
    var tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if ((cur.item.game === 'rhythm' || cur.item.game === 'strum') && (e.code === 'Space' || e.key === ' ')) {
      e.preventDefault();
      if (cur.tap) cur.tap(e.timeStamp, false);
      return;
    }
    if (cur.item.game === 'echo' && cur.press) {
      var m = KEYMAP[String(e.key || '').toLowerCase()];
      if (m) { e.preventDefault(); cur.press(m, false); }
    }
  }
  function onMidi(ev) {
    if (!cur) return;
    if ((cur.item.game === 'rhythm' || cur.item.game === 'strum') && cur.tap) cur.tap(ev.t, true);
    else if (cur.item.game === 'echo' && cur.press) cur.press(ev.note, true);
  }

  // ---------------------------------------------------------------
  // Boot
  // ---------------------------------------------------------------
  function init() {
    root = document.getElementById('or-main');
    if (!root || typeof getActiveUser !== 'function') return;
    user = getActiveUser();
    if (!user) return;
    tier = typeof getAgeTier === 'function' ? getAgeTier(user.age) : 'intermediate';
    data = load();
    var m = /[?&]seed=(\d+)/.exec(location.search);
    seedBase = m ? +m[1] : (Date.now() >>> 0);
    if (typeof ZsSpeak !== 'undefined' && ZsSpeak.watch) ZsSpeak.watch({ group: '.or-opts', choice: '.or-opt', prompt: '.or-q', lang: lang1(), auto: false });
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('keyup', onKeyUp);
    if (M) {
      M.on(onMidi);
      M.onStatus(function () { refreshMidiBar(); });
      M.auto();
    }
    document.addEventListener('visibilitychange', function () { if (document.hidden) { try { A.stop(); } catch (e) {} } });
    var g = /[?&]game=([a-z]+)/.exec(location.search);
    if (g && E.GAME_IDS.indexOf(g[1]) >= 0) startRun('game', g[1]); else showHome();
  }

  var api = {
    init: init, home: showHome, start: startRun,
    state: function () { return { view: view, tier: tier, stars: totalStars(), data: data, run: run ? { mode: run.mode, game: run.game, i: run.i, marks: run.marks.slice(), points: run.points, games: run.items.map(function (x) { return x.game; }) } : null }; },
    item: function () { return cur ? cur.item : null; },
    _t: function () { return cur ? cur._t : null; }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  return api;
})();
