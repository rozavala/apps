/* ================================================================
   PEQUES 🧸 — the toddler corner (ages 2 and 3)
   Big pictures to tap, and everything said out loud: animals and
   their sounds, colors, shapes, counting to 5, a music toy, bubbles to
   pop, a peekaboo game and a "show and say" picture board, in Spanish,
   English or both (the kid's language setting). No reading, no wrong
   answers, no timers, nothing flashing.

   Data and words: js/peques-data.js; saving, stars and what is said:
   js/peques-engine.js (unit-tested); pictures: js/peques-art.js;
   sounds: js/peques-audio.js (and Oído y Ritmo's piano, js/oido-audio.js).
   Screen time: js/timer.js counts this page like any other app.
   ================================================================ */

var Peques = (function () {
  'use strict';

  var D = PequesData, E = PequesEngine, Art = PequesArt, Au = PequesAudio;
  var PREFIX = 'zs_peques_';

  var root = null, user = null, data = null, lang = 'es';
  var view = 'home', token = 0, r = E.rng(Date.now() >>> 0);
  var cur = null;            // the activity on screen (its state)
  var raf = 0, pushTimer = 0, logged = {};

  // ---------------------------------------------------------------
  // Saving
  // ---------------------------------------------------------------
  function key() { return typeof getUserAppKey === 'function' ? getUserAppKey(PREFIX) : null; }
  function today() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function load() {
    var k = key(), d = {};
    if (k) { try { d = JSON.parse(localStorage.getItem(k)) || {}; } catch (e) { d = {}; } }
    return E.normalize(d);
  }
  function save() {
    var k = key();
    if (!k) return;
    try { localStorage.setItem(k, JSON.stringify(data)); } catch (e) {}
    // many taps a minute: push to the family server at most every few seconds
    if (typeof CloudSync !== 'undefined' && CloudSync.online && !pushTimer) {
      pushTimer = setTimeout(function () { pushTimer = 0; try { CloudSync.push(k); } catch (e) {} }, 3000);
    }
  }
  function stars() {
    if (typeof getAppStars === 'function') { try { return getAppStars('peques', data); } catch (e) {} }
    return E.stars(data);
  }
  // Something happened in an activity.
  function record(act, k) {
    var res = E.record(data, act, k, today());
    save();
    if (!logged[act] && typeof ActivityLog !== 'undefined') {
      logged[act] = 1;
      var a = E.find(D.ACTIVITIES, act);
      try { ActivityLog.log('Peques', '🧸', (a ? a.t[1] : act)); } catch (e) {}
    }
    if (res.finished) later(900, celebrate);
    var c = document.getElementById('pq-stars');
    if (c) c.textContent = '★ ' + stars();
    return res;
  }

  // ---------------------------------------------------------------
  // Saying things (Spanish, English, or both: Spanish first)
  // ---------------------------------------------------------------
  function speechOn() {
    if (typeof ZsTTS === 'undefined' || !ZsTTS.supported()) return false;
    try { return ZsTTS.getSettings().mode !== 'off'; } catch (e) { return true; }
  }
  function say(pair, done) {
    var ls = E.lines(pair, lang), tk = token, finished = false;
    function end() { if (finished) return; finished = true; if (done && tk === token) done(); }
    if (!ls.length || !speechOn()) { if (done) later(400, end); return; }
    try { ZsTTS.stop(); } catch (e) {}
    ls.forEach(function (l, i) {
      var last = i === ls.length - 1;
      try {
        ZsTTS.speak(l.text, { lang: l.lang === 'es' ? 'es-CL' : 'en-US', rate: 0.85, queue: i > 0, onEnd: last ? end : null, onError: last ? end : null });
      } catch (e) { if (last) end(); }
    });
    // never wait for ever on a voice that does not report its end
    if (done) later(1200 + ls.reduce(function (n, l) { return n + l.text.length; }, 0) * 90, end);
  }
  function hush() { try { if (typeof ZsTTS !== 'undefined') ZsTTS.stop(); } catch (e) {} }
  function T(pair) { return lang === 'en' ? pair[1] : lang === 'es' ? pair[0] : pair[0] + ' · ' + pair[1]; }
  function later(ms, fn) { var tk = token; setTimeout(function () { if (tk === token) fn(); }, ms); }

  // ---------------------------------------------------------------
  // DOM helpers
  // ---------------------------------------------------------------
  function h(tag, attrs, kids) {
    var el = document.createElement(tag), k;
    if (attrs) for (k in attrs) {
      var v = attrs[k];
      if (v === false || v === null || v === undefined) continue;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k === 'html') el.innerHTML = v;            // only our own SVG
      else if (k.indexOf('on') === 0 && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    }
    (kids || []).forEach(function (c) { if (c) el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return el;
  }
  function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); }
  // A tap that also wakes the sound up (iPad needs a gesture).
  function tapper(fn) {
    return function (e) { if (e) e.preventDefault(); Au.unlock(); fn(e); };
  }
  function bump(el, cls) {
    cls = cls || 'pq-bump';
    el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls);
  }

  function leave() {
    token++;
    cancelAnimationFrame(raf); raf = 0;
    hush();
    cur = null;
  }

  // ---------------------------------------------------------------
  // Home: the big buttons
  // ---------------------------------------------------------------
  function header(back, title, color) {
    return h('div', { class: 'pq-head' }, [
      back ? h('button', { type: 'button', class: 'pq-back', id: 'pq-back', 'aria-label': T(['Volver', 'Back']), onclick: tapper(back) }, [
        h('span', { 'aria-hidden': 'true', text: '‹' })]) : null,
      h('h1', { class: 'pq-title', style: color ? '--pq-c:' + color : null, text: title }),
      h('span', { class: 'pq-stars', id: 'pq-stars', role: 'img', 'aria-label': stars() + ' ' + T(['estrellas', 'stars']), text: '★ ' + stars() })
    ]);
  }

  function showHome() {
    leave();
    view = 'home';
    clear(root);
    root.appendChild(header(null, 'Peques'));
    var grid = h('div', { class: 'pq-home', role: 'list' });
    D.ACTIVITIES.forEach(function (a) {
      var done = !!data.done[a.id];
      grid.appendChild(h('button', { type: 'button', class: 'pq-act' + (done ? ' done' : ''), 'data-act': a.id, role: 'listitem', style: '--pq-c:' + a.color,
        'aria-label': T(a.t), onclick: tapper(function () { open(a.id); }) }, [
        h('span', { class: 'pq-act-pic', html: Art.activity(a.id, 120) }),
        h('span', { class: 'pq-act-t', text: T(a.t) }),
        done ? h('span', { class: 'pq-act-star', html: Art.star(26) }) : null
      ]));
    });
    root.appendChild(grid);
    // the first visit of the day: say hello
    later(400, function () { say(['¡Hola! ¿A qué jugamos?', 'Hello! What shall we play?']); });
  }

  function open(id) {
    var a = E.find(D.ACTIVITIES, id);
    if (!a) { showHome(); return; }
    leave();
    view = id;
    clear(root);
    root.appendChild(header(showHome, T(a.t), a.color));
    var stage = h('section', { class: 'pq-stage pq-' + id, id: 'pq-stage', 'aria-label': T(a.t) });
    root.appendChild(stage);
    cur = { id: id, stage: stage };
    ({ animals: animals, colors: colors, shapes: shapes, count: counting, music: music, bubbles: bubbles, peekaboo: peekaboo, words: words })[id](stage, a);
  }

  // A soft star when an activity is finished for the first time.
  function celebrate() {
    var old = document.getElementById('pq-yay');
    if (old) old.remove();
    var y = h('div', { class: 'pq-yay', id: 'pq-yay', role: 'status' }, [h('span', { class: 'pq-yay-star', html: Art.star(150) })]);
    document.body.appendChild(y);
    Au.yay();
    say(['¡Una estrella para ti!', 'A star for you!']);
    setTimeout(function () { y.classList.add('out'); }, 2600);
    setTimeout(function () { if (y.parentNode) y.remove(); }, 3400);
  }

  // A big button that says the question again.
  function askBar(id) {
    var bar = h('div', { class: 'pq-ask', id: id || 'pq-ask' }, [
      h('button', { type: 'button', class: 'pq-ask-btn', id: 'pq-ask-btn', 'aria-label': T(['Otra vez', 'Again']), html: speakerSvg() }),
      h('span', { class: 'pq-ask-pic', id: 'pq-ask-pic' })
    ]);
    return bar;
  }
  function speakerSvg() {
    return '<svg viewBox="0 0 48 48" width="40" height="40" aria-hidden="true"><path d="M8 18h8l11-9v30l-11-9H8z" fill="#fff" stroke="#3b2a20" stroke-width="3" stroke-linejoin="round"/>' +
      '<path d="M32 17a9 9 0 0 1 0 14M36 12a15 15 0 0 1 0 24" fill="none" stroke="#3b2a20" stroke-width="3" stroke-linecap="round"/></svg>';
  }

  // ---------------------------------------------------------------
  // Animals: tap one, it makes its sound and its name is said
  // ---------------------------------------------------------------
  function animals(stage) {
    var grid = h('div', { class: 'pq-grid pq-grid-4' });
    D.ANIMALS.forEach(function (a) {
      var b = h('button', { type: 'button', class: 'pq-tile pq-animal', 'data-id': a.id, 'aria-label': T([a.es, a.en]), html: Art.animal(a.id, 140, { label: null }) });
      b.addEventListener('click', tapper(function () { tapAnimal(b, a); }));
      grid.appendChild(b);
    });
    stage.appendChild(grid);
    say(['Toca un animal.', 'Tap an animal.']);
  }
  function tapAnimal(b, a) {
    hush();
    b.innerHTML = Art.animal(a.id, 140, { label: null, open: true });
    bump(b);
    var secs = Au.animal(a.sound);
    later(secs * 1000 + 100, function () { b.innerHTML = Art.animal(a.id, 140, { label: null }); say(E.sayAnimal(a.id)); });
    record('animals', a.id);
    b.classList.add('heard');
  }

  // ---------------------------------------------------------------
  // Colors and shapes: "where is red?" — any tap is named; the asked
  // one floats up with a bell
  // ---------------------------------------------------------------
  function finder(stage, kind) {
    var list = kind === 'colors' ? D.COLORS : D.SHAPES;
    var st = cur.f = { ask: null, busy: false };
    stage.appendChild(askBar());
    var grid = h('div', { class: 'pq-grid pq-grid-3' });
    var cols = E.shuffle(r, D.COLORS);
    list.forEach(function (x, i) {
      var pic = kind === 'colors' ? Art.balloon(x.hex, x.dark, 130, null) : Art.shape(x.id, cols[i % cols.length].hex, cols[i % cols.length].dark, 120, null);
      var b = h('button', { type: 'button', class: 'pq-tile pq-' + (kind === 'colors' ? 'balloon' : 'shape'), 'data-id': x.id, 'aria-label': T([x.es, x.en]), html: pic });
      b.addEventListener('click', tapper(function () { tap(b, x); }));
      grid.appendChild(b);
    });
    stage.appendChild(grid);
    document.getElementById('pq-ask-btn').addEventListener('click', tapper(function () { ask(); }));
    function askPair(id) { return kind === 'colors' ? E.askColor(id) : E.askShape(id); }
    function namePair(id) { return kind === 'colors' ? E.sayColor(id) : E.sayShape(id); }
    function next() {
      st.ask = E.nextAsk(r, list.map(function (x) { return x.id; }), st.ask);
      var x = E.find(list, st.ask), pic = document.getElementById('pq-ask-pic');
      if (pic) pic.innerHTML = kind === 'colors' ? '<span class="pq-swatch" style="background:' + x.hex + '"></span>' : Art.shape(x.id, '#ffffff', '#3b2a20', 46, null);
      ask();
    }
    function ask() { say(askPair(st.ask)); }
    function tap(b, x) {
      if (st.busy) return;
      bump(b);
      if (x.id === st.ask) {
        st.busy = true;
        b.classList.add('found');
        Au.chime(79);
        var praise = D.PRAISE[Math.floor(r() * D.PRAISE.length)];
        say([praise[0] + ' ' + namePair(x.id)[0], praise[1] + ' ' + namePair(x.id)[1]]);
        record(kind);
        later(2400, function () { b.classList.remove('found'); st.busy = false; next(); });
      } else {
        say(namePair(x.id));
      }
    }
    cur.f.next = next;
    next();
  }
  function colors(stage) { finder(stage, 'colors'); }
  function shapes(stage) { finder(stage, 'shapes'); }

  // ---------------------------------------------------------------
  // Counting: touch each one, "one, two, three… three apples!"
  // ---------------------------------------------------------------
  function counting(stage) {
    var st = cur.c = { round: 0, q: null, k: 0 };
    var row = h('div', { class: 'pq-count', id: 'pq-count' });
    var total = h('div', { class: 'pq-count-total', id: 'pq-count-total', 'aria-live': 'polite' });
    stage.appendChild(total);
    stage.appendChild(row);
    function next() {
      st.q = E.nextCount(r, st.q, st.round);
      st.round++;
      st.k = 0;
      clear(row); total.textContent = '';
      row.className = 'pq-count n' + st.q.n;
      for (var i = 0; i < st.q.n; i++) {
        (function () {
          var b = h('button', { type: 'button', class: 'pq-tile pq-thing', 'aria-label': T(E.find(D.COUNT_THINGS, st.q.thing).es[0] === '' ? ['', ''] : [E.find(D.COUNT_THINGS, st.q.thing).es[0], E.find(D.COUNT_THINGS, st.q.thing).en[0]]),
            html: Art.thing(st.q.thing, 110, null) });
          b.addEventListener('click', tapper(function () { touch(b); }));
          row.appendChild(b);
        })();
      }
      say(['¡Cuenta conmigo!', 'Count with me!']);
    }
    function touch(b) {
      if (b.classList.contains('counted')) { bump(b); return; }
      st.k++;
      b.classList.add('counted');
      b.appendChild(h('span', { class: 'pq-num', text: String(st.k) }));
      bump(b);
      Au.chime([72, 74, 76, 77, 79][st.k - 1], 0, 0.16);
      if (st.k < st.q.n) { say(E.sayNumber(st.k)); return; }
      var tot = E.sayTotal(st.q.n, st.q.thing);
      total.textContent = String(st.q.n);
      say([E.sayNumber(st.k)[0] + '. ' + tot[0], E.sayNumber(st.k)[1] + '. ' + tot[1]]);
      record('count', st.q.n);
      later(3200, next);
    }
    cur.c.next = next;
    next();
  }

  // ---------------------------------------------------------------
  // Music: eight big colored keys and a song to listen to
  // ---------------------------------------------------------------
  function music(stage) {
    var keys = h('div', { class: 'pq-keys', id: 'pq-keys', role: 'group', 'aria-label': T(['Teclado', 'Keyboard']) });
    D.KEYS.forEach(function (k) {
      var b = h('button', { type: 'button', class: 'pq-key', 'data-m': k.m, style: '--k:' + k.hex, 'aria-label': T([k.es, k.en]) }, [h('span', { class: 'pq-key-n', text: lang === 'en' ? k.en : k.es })]);
      b.addEventListener('pointerdown', function (e) { e.preventDefault(); Au.unlock(); press(b, k.m, true); });
      b.addEventListener('click', function (e) { e.preventDefault(); if (e.detail === 0) press(b, k.m, true); });   // keyboard
      keys.appendChild(b);
    });
    var song = h('button', { type: 'button', class: 'pq-song', id: 'pq-song', html: Art.thing('star', 54, null) }, [h('span', { text: T(D.SONG.t) })]);
    song.addEventListener('click', tapper(playSong));
    stage.appendChild(song);
    stage.appendChild(keys);
    function press(b, m, byKid) {
      Au.key(m);
      bump(b, 'down');
      if (byKid) record('music');
    }
    function playSong() {
      if (cur.playing) return;
      cur.playing = true; song.classList.add('playing');
      var t = 0, tk = token, beat = 560;
      D.SONG.notes.forEach(function (m, i) {
        setTimeout(function () {
          if (tk !== token) return;
          var b = keys.querySelector('.pq-key[data-m="' + m + '"]');
          if (b) press(b, m, false);
        }, t);
        t += D.SONG.beats[i] * beat;
      });
      later(t + 200, function () { cur.playing = false; song.classList.remove('playing'); });
    }
    say(['Toca las teclas y escucha.', 'Tap the keys and listen.']);
  }

  // ---------------------------------------------------------------
  // Bubbles: they float up slowly; tap to pop
  // ---------------------------------------------------------------
  function bubbles(stage) {
    var box = h('div', { class: 'pq-bubbles', id: 'pq-bubbles' });
    stage.appendChild(box);
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var list = [], pops = 0, last = performance.now();
    var W = function () { return box.clientWidth || 360; }, H = function () { return box.clientHeight || 480; };
    function add(initial) {
      var size = 80 + Math.floor(r() * 50);
      var b = h('button', { type: 'button', class: 'pq-bubble', 'aria-label': T(['Burbuja', 'Bubble']), html: Art.bubble(size, Math.floor(r() * 360)) });
      var o = { el: b, size: size, x: r() * Math.max(10, W() - size), y: initial ? r() * (H() - size) : H() + 10, vy: 14 + r() * 12, ph: r() * 6.28, popped: false };
      b.style.width = b.style.height = size + 'px';
      b.addEventListener('pointerdown', function (e) { e.preventDefault(); Au.unlock(); pop(o); });
      b.addEventListener('click', function (e) { e.preventDefault(); if (e.detail === 0) pop(o); });
      box.appendChild(b);
      list.push(o);
      place(o);
    }
    function place(o) { o.el.style.transform = 'translate(' + (o.x + Math.sin(o.ph) * 8).toFixed(1) + 'px,' + o.y.toFixed(1) + 'px)'; }
    function pop(o) {
      if (o.popped) return;
      o.popped = true;
      o.el.classList.add('popped');
      Au.pop(pops);
      pops++;
      record('bubbles');
      setTimeout(function () { o.el.remove(); list.splice(list.indexOf(o), 1); }, 380);
    }
    function frame(t) {
      var dt = Math.min(0.05, (t - last) / 1000); last = t;
      list.forEach(function (o) {
        if (o.popped) return;
        if (!reduce) { o.y -= o.vy * dt; o.ph += dt * 0.9; }
        if (o.y < -o.size) { o.y = H() + 10; o.x = r() * Math.max(10, W() - o.size); }
        place(o);
      });
      while (list.length < 7) add(false);
      raf = requestAnimationFrame(frame);
    }
    for (var i = 0; i < 6; i++) add(true);
    cur.b = { pop: function (i) { var o = list.filter(function (x) { return !x.popped; })[i || 0]; if (o) pop(o); }, count: function () { return list.length; } };
    raf = requestAnimationFrame(frame);
    say(['¡Revienta las burbujas!', 'Pop the bubbles!']);
  }

  // ---------------------------------------------------------------
  // Peekaboo: who is hiding behind the bushes?
  // ---------------------------------------------------------------
  function peekaboo(stage) {
    var row = h('div', { class: 'pq-hide', id: 'pq-hide' });
    stage.appendChild(row);
    var st = cur.p = { ids: [], found: 0 };
    function round() {
      st.ids = E.hideAnimals(r, st.ids);
      st.found = 0;
      clear(row);
      st.ids.forEach(function (id) {
        var spot = h('button', { type: 'button', class: 'pq-spot', 'data-id': id, 'aria-label': T(['Un arbusto', 'A bush']) }, [
          h('span', { class: 'pq-peek', html: Art.animal(id, 130, { label: null, open: true }) }),
          h('span', { class: 'pq-bush', html: Art.bush(170) })
        ]);
        spot.addEventListener('click', tapper(function () { look(spot, id); }));
        row.appendChild(spot);
      });
      say(['¿Quién se esconde?', 'Who is hiding?']);
    }
    function look(spot, id) {
      if (spot.classList.contains('out')) { Au.animal(E.find(D.ANIMALS, id).sound); bump(spot.querySelector('.pq-peek')); return; }
      spot.classList.add('out');
      spot.setAttribute('aria-label', T([E.find(D.ANIMALS, id).es, E.find(D.ANIMALS, id).en]));
      Au.rustle();
      var a = E.find(D.ANIMALS, id);
      later(350, function () {
        var secs = Au.animal(a.sound);
        later(secs * 1000 + 80, function () { say(E.sayFound(id)); });
      });
      record('peekaboo', id);
      st.found++;
      if (st.found === st.ids.length) later(4200, function () { say(['¡Los encontraste a todos!', 'You found them all!'], function () { later(600, round); }); });
    }
    cur.p.round = round;
    round();
  }

  // ---------------------------------------------------------------
  // Show and say: tap a picture, hear its name
  // ---------------------------------------------------------------
  function words(stage) {
    var grid = h('div', { class: 'pq-grid pq-grid-words' });
    D.WORDS.forEach(function (w) {
      var b = h('button', { type: 'button', class: 'pq-tile pq-word', 'data-id': w.id, 'aria-label': T([w.es, w.en]) }, [
        h('span', { class: 'pq-word-pic', html: Art.thing(w.id, 110, null) }),
        h('span', { class: 'pq-word-t', text: lang === 'en' ? w.en : lang === 'es' ? w.es : w.es + ' · ' + w.en })
      ]);
      b.addEventListener('click', tapper(function () { bump(b); b.classList.add('heard'); say(E.sayWord(w.id)); record('words', w.id); }));
      grid.appendChild(b);
    });
    stage.appendChild(grid);
    say(['Toca un dibujo.', 'Tap a picture.']);
  }

  // ---------------------------------------------------------------
  // Boot
  // ---------------------------------------------------------------
  function init() {
    root = document.getElementById('pq-main');
    if (!root || typeof getActiveUser !== 'function') return;
    user = getActiveUser();
    if (!user) return;
    lang = typeof getKidLang === 'function' ? getKidLang() : 'es';
    if (lang !== 'es' && lang !== 'en') lang = 'both';
    data = load();
    document.documentElement.lang = lang === 'en' ? 'en' : 'es';
    document.addEventListener('visibilitychange', function () { if (document.hidden) hush(); });
    var m = /[?&]a=([a-z]+)/.exec(location.search);
    if (m && E.IDS.indexOf(m[1]) >= 0) open(m[1]); else showHome();
  }

  var api = {
    init: init, home: showHome, open: open,
    state: function () { return { view: view, lang: lang, stars: stars(), data: data, cur: cur ? { id: cur.id, f: cur.f ? { ask: cur.f.ask } : null, c: cur.c ? { q: cur.c.q, k: cur.c.k } : null, p: cur.p ? { ids: cur.p.ids.slice(), found: cur.p.found } : null } : null }; },
    _pop: function (i) { if (cur && cur.b) cur.b.pop(i); }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  return api;
})();
