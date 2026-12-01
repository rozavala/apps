/* ================================================================
   SEGURO Y LISTO 🛟 — home safety and first aid (js/seguro.js)
   For kids 4–12, age-adaptive with getAgeTier():
     - everyone: my address and my parents' phone number (practice
       games), when to call 911, a pretend 911 phone, if I get lost,
       my safety rules, Drop-Cover-Hold On and stop-drop-roll, and
       the family drills
     - 6 and up: more cards and questions, first aid and the
       emergency kit
   Little kids (getAgeTier 'beginner') get shorter cards, and the app
   reads each screen aloud in little-kid mode (tts.js).

   The pretend phone never calls anyone: its keys are plain buttons,
   there is no phone link anywhere on the page, and it says so on the
   screen.

   The family's address, phone numbers and meeting place are typed by
   a parent behind the parent PIN and kept in the household's synced
   data (zs_safety_home). Nothing personal is in this file or the
   repo; with nothing set, the games ask the kid to get a parent.
   They never go into the activity log.

   Content: js/seguro-data.js · rules: js/seguro-engine.js ·
   art: js/seguro-art.js
   ================================================================ */

(function() {
  'use strict';

  var D = SeguroData, E = SeguroEngine, A = SeguroArt;
  var USER = (typeof getActiveUser === 'function') ? getActiveUser() : null;
  if (!USER) return;            // nav.js sends a signed-out visitor to the hub

  var APP_NAME = 'Seguro y Listo', APP_ICON = '🛟';

  // ── helpers ──────────────────────────────────────────────────
  function $(sel, root) { return (root || document).querySelector(sel); }
  function esc(s) { return (typeof escHtml === 'function') ? escHtml(s) : String(s).replace(/[&<>"']/g, function(c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function T(es, en) { return S.lang === 'en' ? en : es; }
  function L(pair) { return pair ? T(pair[0], pair[1]) : ''; }
  function sfx(n) { try { if (typeof SFX !== 'undefined' && SFX[n]) SFX[n](); } catch (e) {} }
  function tier() { return (typeof getAgeTier === 'function') ? getAgeTier(USER.age) : 'intermediate'; }
  function little() { return tier() === 'beginner'; }
  function older() { var t = tier(); return t === 'advanced' || t === 'expert'; }
  function firstName(n) { return String(n || '').split(/\s+/)[0]; }
  function toast(msg) { try { if (typeof ZsDialog !== 'undefined' && ZsDialog.toast) ZsDialog.toast(msg); } catch (e) {} }
  function cardText(c) { return little() && c.little ? L(c.little) : L(c.t); }

  // ── storage ──────────────────────────────────────────────────
  function key() { return (typeof getUserAppKey === 'function') ? getUserAppKey(E.PREFIX) : null; }
  function load() {
    var k = key(), raw = null;
    if (k) { try { raw = JSON.parse(localStorage.getItem(k)); } catch (e) { raw = null; } }
    return E.migrate(raw);
  }
  function save() {
    var k = key();
    if (!k) return;
    try { localStorage.setItem(k, JSON.stringify(d)); } catch (e) {}
    try { if (typeof CloudSync !== 'undefined' && CloudSync.online) CloudSync.push(k); } catch (e) {}
  }
  function loadHome() {
    var raw = null;
    try { raw = JSON.parse(localStorage.getItem(E.HOME_KEY)); } catch (e) { raw = null; }
    return E.migrateHome(raw);
  }
  function saveHome(h) {
    // Stamped fresh so a pull of an older server copy does not undo it.
    h._syncedAt = Date.now();
    try { localStorage.setItem(E.HOME_KEY, JSON.stringify(h)); } catch (e) { return false; }
    try { if (typeof CloudSync !== 'undefined' && CloudSync.online) CloudSync.push(E.HOME_KEY); } catch (e) {}
    return true;
  }

  var d = load(), home = loadHome();
  var S = { lang: 'es', view: 'home', unlocked: false };
  S.lang = (typeof zsAppLang === 'function') ? (zsAppLang(d.lang) === 'en' ? 'en' : 'es') : d.lang;

  // ── read-aloud ───────────────────────────────────────────────
  function ttsMode() { try { return (typeof ZsTTS !== 'undefined' && ZsTTS.supported()) ? ZsTTS.getSettings().mode : 'off'; } catch (e) { return 'off'; } }
  function canSpeak() { return ttsMode() !== 'off'; }
  function say(text) {
    if (!canSpeak() || !text) return false;
    try { ZsTTS.stop(); return !!ZsTTS.speak(text, { lang: S.lang === 'en' ? 'en-US' : 'es-CL' }); } catch (e) { return false; }
  }
  function stopSpeech() { try { if (typeof ZsTTS !== 'undefined') ZsTTS.stop(); } catch (e) {} }
  function speakBtn(text) {
    if (!canSpeak() || !text) return '';
    return '<button type="button" class="sg-say" data-say="' + esc(text) + '" aria-label="' + esc(T('Escuchar', 'Listen')) + '">' +
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M16 8.5a4 4 0 0 1 0 7M18.5 6a7.5 7.5 0 0 1 0 12" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/></svg></button>';
  }
  // Little-kid mode reads each screen's main line by itself.
  function autoSay(text) { if (ttsMode() === 'auto') setTimeout(function() { say(text); }, 250); }

  // ── shell ────────────────────────────────────────────────────
  function root() { return document.getElementById('sg-wrap'); }
  function langSwitch() {
    return '<div class="sg-seg" role="group" aria-label="' + esc(T('Idioma', 'Language')) + '">' +
      ['es', 'en'].map(function(l) {
        return '<button type="button" class="sg-segb' + (S.lang === l ? ' on' : '') + '" data-lang-set="' + l + '" aria-pressed="' + (S.lang === l) + '">' + (l === 'es' ? 'ES' : 'EN') + '</button>';
      }).join('') + '</div>';
  }
  function head(title, back) {
    return '<header class="sg-head">' +
      (back ? '<button type="button" class="sg-back" data-go="' + back + '" aria-label="' + esc(T('Volver', 'Back')) + '">‹</button>' : '') +
      '<h1 class="sg-title">' + esc(title) + '</h1>' + langSwitch() + '</header>';
  }
  var timer = null;
  function stopTimer() { if (timer) { clearInterval(timer); timer = null; } }
  function render(html, after) {
    stopSpeech(); stopTimer();
    root().innerHTML = html;
    root().setAttribute('data-view', S.view);
    if (after) after(root());
    try { window.scrollTo(0, 0); } catch (e) {}
    var h = $('h1, h2', root());
    if (h && S.view !== 'home') { h.setAttribute('tabindex', '-1'); try { h.focus({ preventScroll: true }); } catch (e) {} }
  }
  function go(view) { if (view !== 'parents') lock(); S.view = view; draw(); }
  function draw() {
    switch (S.view) {
      case 'lesson': return renderLesson();
      case 'addr': return renderAddr();
      case 'phone': return renderPhone();
      case 'call': return renderCall();
      case 'kitcheck': return renderKitCheck();
      case 'drills': return renderDrills();
      case 'drill': return renderDrill();
      case 'parents': return renderParents();
      default: return renderHome();
    }
  }
  function starsRow(n, max) {
    var h = '<span class="sg-stars" aria-label="' + esc(n + ' / ' + (max || 3) + ' ' + T('estrellas', 'stars')) + '">';
    for (var i = 0; i < (max || 3); i++) h += '<span class="sg-st' + (i < n ? ' on' : '') + '" aria-hidden="true">★</span>';
    return h + '</span>';
  }
  function refreshStarCount() {
    // The star counter in the top bar (nav.js) is drawn once per page.
    try { var sc = document.getElementById('zs-star-count'); if (sc && typeof getTotalStars === 'function') sc.textContent = '⭐ ' + getTotalStars(); } catch (e) {}
  }
  function logStars(what, n) {
    if (!(n > 0)) return;
    // Counts and topic names only: never the address or a phone number.
    try { if (typeof ActivityLog !== 'undefined') ActivityLog.log(APP_NAME, APP_ICON, 'Ganó ' + n + (n === 1 ? ' estrella' : ' estrellas') + ': ' + what); } catch (e) {}
  }
  function topicsForMe() {
    return D.TOPICS.filter(function(tp) { return D.tierIndex(tp.min) <= D.tierIndex(tier()); });
  }
  function topicStars(tp) {
    if (tp.kind === 'lesson') return d.les[tp.id] | 0;
    if (tp.kind === 'addr') return d.prac.addr | 0;
    if (tp.kind === 'phone') return d.prac.phone | 0;
    if (tp.kind === 'call') return d.prac.call | 0;
    return -1;
  }
  function askParentNote(what) {
    return '<section class="sg-card sg-ask">' + A.pic('grownup') +
      '<div><h2 class="sg-h2">' + esc(T('Pídele ayuda a tu papá o a tu mamá', 'Ask your mum or dad for help')) + '</h2>' +
      '<p>' + esc(what) + '</p>' +
      '<button type="button" class="sg-link" data-go="parents">' + esc(T('Para papás', 'For parents')) + '</button></div></section>';
  }

  // ── home ─────────────────────────────────────────────────────
  function renderHome() {
    S.view = 'home';
    lock();
    var h = head('Seguro y Listo');
    var lead = little() ? T('Aprende qué hacer para estar seguro, en casa y afuera.', 'Learn what to do to stay safe, at home and out and about.')
      : T('Lo que hay que saber para estar seguro y ayudar: tu dirección, el 911, terremotos, fuego y primeros auxilios.', 'What to know to stay safe and help: your address, 911, earthquakes, fire and first aid.');
    h += '<section class="sg-hero">' + A.hero(T('Una casa con su árbol de encuentro y una familia junta', 'A home with its meeting-place tree and a family together')) +
      '<div class="sg-hero-text"><p class="sg-hello">' + esc(T('¡Hola, ', 'Hi, ') + firstName(USER.name) + '!') + '</p>' +
      '<p class="sg-lead">' + esc(lead) + speakBtn(lead) + '</p></div></section>';
    h += '<nav class="sg-topics" aria-label="' + esc(T('Temas', 'Topics')) + '">' + topicsForMe().map(function(tp) {
      var st = topicStars(tp), extra = '';
      if (tp.kind === 'drills') {
        var n = d.drills.length;
        extra = n ? '<span class="sg-badge">' + esc(n + ' ✓') + '</span>' : '';
      } else if (st >= 0) extra = starsRow(st);
      return '<button type="button" class="sg-topic" data-topic="' + tp.id + '">' + A.pic(tp.pic) +
        '<span class="sg-topic-t">' + esc(L(tp.t)) + '</span><span class="sg-topic-s">' + esc(L(tp.sub)) + '</span>' + extra + '</button>';
    }).join('') + '</nav>';
    h += '<p class="sg-total" role="status">' + esc(T('Tus estrellas aquí: ', 'Your stars here: ') + E.stars(d)) + ' ★</p>';
    h += '<div class="sg-center"><button type="button" class="sg-link" data-go="parents">' + esc(T('Para papás', 'For parents')) + '</button></div>';
    render(h);
    autoSay(lead);
  }
  function openTopic(id) {
    var tp = D.topic(id);
    if (!tp) return;
    sfx('click');
    if (tp.kind === 'lesson') return startLesson(id);
    if (tp.kind === 'addr') { S.addr = null; return go('addr'); }
    if (tp.kind === 'phone') { S.ph = null; return go('phone'); }
    if (tp.kind === 'call') { S.call = null; return go('call'); }
    if (tp.kind === 'drills') return go('drills');
  }

  // ── lessons: learn the cards, then play ──────────────────────
  function lessonCards(id) {
    var cards = D.forTier(D.LESSONS[id].cards, tier());
    if (id === 'rules' && home.hideBody) cards = cards.filter(function(c) { return !c.body; });
    return cards;
  }
  function lessonQuestions(id) {
    var les = D.LESSONS[id], rnd = Math.random;
    if (les.sort) {
      var items = E.shuffle(D.forTier(les.sort, tier()), rnd).slice(0, little() ? 6 : 8);
      return items.map(function(s) { return { type: 'sort', item: s }; });
    }
    return D.forTier(les.quiz, tier()).map(function(q) {
      if (q.type === 'pick') return { type: 'pick', q: q, order: E.shuffle(q.opts.map(function(o, i) { return i; }), rnd) };
      if (q.type === 'order') return { type: 'order', q: q, order: E.shuffle(q.steps.map(function(o, i) { return i; }), rnd), done: 0 };
      if (q.type === 'pack') {
        var good = little() ? D.KIT.slice(0, 6) : D.KIT.slice(0, 8);
        return { type: 'pack', q: q, items: E.shuffle(good.map(function(x) { return { x: x, ok: true }; }).concat(D.KIT_NOT.map(function(x) { return { x: x, ok: false }; })), rnd), found: {}, wrong: {} };
      }
      return null;
    }).filter(Boolean);
  }
  function startLesson(id) {
    S.lesson = { id: id, phase: 'learn', card: 0, qs: lessonQuestions(id), qi: 0, right: 0, first: true, answered: false, picked: null };
    go('lesson');
  }
  function renderLesson() {
    var Ls = S.lesson;
    if (!Ls) return go('home');
    if (Ls.phase === 'learn') return renderCard();
    if (Ls.phase === 'quiz') return renderQuestion();
    return renderLessonDone();
  }
  function renderCard() {
    var Ls = S.lesson, tp = D.topic(Ls.id), cards = lessonCards(Ls.id), c = cards[Ls.card];
    var txt = cardText(c);
    var h = head(L(tp.t), 'home') +
      '<div class="sg-dots" aria-label="' + esc(T('Tarjeta ', 'Card ') + (Ls.card + 1) + ' / ' + cards.length) + '">' +
        cards.map(function(x, i) { return '<span class="sg-dot' + (i === Ls.card ? ' on' : i < Ls.card ? ' done' : '') + '"></span>'; }).join('') + '</div>' +
      '<section class="sg-card sg-learn" aria-live="polite">' + A.pic(c.pic) +
        '<p class="sg-learn-t">' + esc(txt) + speakBtn(txt) + '</p></section>' +
      '<div class="sg-nav">' +
        '<button type="button" class="sg-btn sg-btn-ghost" data-card-prev="1"' + (Ls.card === 0 ? ' disabled' : '') + '>‹ ' + esc(T('Atrás', 'Back')) + '</button>' +
        (Ls.card < cards.length - 1
          ? '<button type="button" class="sg-btn" data-card-next="1">' + esc(T('Siguiente', 'Next')) + ' ›</button>'
          : '<button type="button" class="sg-btn sg-btn-go" data-quiz="1">' + esc(T('¡A jugar!', 'Let\'s play!')) + ' ›</button>') +
      '</div>';
    if (Ls.id === 'kit' && Ls.card === 0) h += '<div class="sg-center"><button type="button" class="sg-link" data-go="kitcheck">' + esc(T('Revisar nuestro kit en casa', 'Check our kit at home')) + '</button></div>';
    render(h);
    autoSay(txt);
  }

  function qProgress() {
    var Ls = S.lesson;
    return '<div class="sg-qbar" role="progressbar" aria-valuemin="0" aria-valuemax="' + Ls.qs.length + '" aria-valuenow="' + Ls.qi + '" aria-label="' + esc(T('Pregunta ', 'Question ') + (Ls.qi + 1) + ' / ' + Ls.qs.length) + '">' +
      '<span style="width:' + Math.round(100 * Ls.qi / Math.max(1, Ls.qs.length)) + '%"></span></div>';
  }
  function feedback(ok, why) {
    return '<div class="sg-why ' + (ok ? 'ok' : 'no') + '" role="status"><b>' + esc(ok ? T('¡Bien!', 'Well done!') : T('Casi.', 'Not quite.')) + '</b> ' + esc(why) + speakBtn(why) + '</div>';
  }
  function nextBtn() {
    var Ls = S.lesson, last = Ls.qi >= Ls.qs.length - 1;
    return '<div class="sg-nav sg-nav-end"><button type="button" class="sg-btn sg-btn-go" data-qnext="1">' + esc(last ? T('Terminar', 'Finish') : T('Siguiente', 'Next')) + ' ›</button></div>';
  }
  function renderQuestion() {
    var Ls = S.lesson, tp = D.topic(Ls.id), Q = Ls.qs[Ls.qi];
    var h = head(L(tp.t), 'home') + qProgress(), prompt = '';
    if (Q.type === 'sort') {
      var it = Q.item;
      prompt = L(it.t) + ' ' + T('¿Llamas al 911?', 'Do you call 911?');
      h += '<section class="sg-card sg-q">' + A.pic(it.pic) +
        '<p class="sg-qtext">' + esc(L(it.t)) + speakBtn(prompt) + '</p>' +
        '<p class="sg-qask">' + esc(T('¿Es una emergencia para llamar al 911?', 'Is it an emergency to call 911?')) + '</p>' +
        '<div class="sg-sort" role="group" aria-label="' + esc(T('Elige', 'Choose')) + '">' +
          '<button type="button" class="sg-sortb sg-yes' + (Ls.picked === 'yes' ? ' picked' : '') + '" data-sort="yes"' + (Ls.answered ? ' disabled' : '') + '>' + A.pic('n911') + '<span>' + esc(T('Sí, llamo al 911', 'Yes, call 911')) + '</span></button>' +
          '<button type="button" class="sg-sortb sg-no' + (Ls.picked === 'no' ? ' picked' : '') + '" data-sort="no"' + (Ls.answered ? ' disabled' : '') + '>' + A.pic('grownup') + '<span>' + esc(T('No, se lo cuento a un adulto', 'No, I tell a grown-up')) + '</span></button>' +
        '</div>';
      if (Ls.answered) h += feedback(Ls.lastOk, L(it.why));
      h += '</section>' + (Ls.answered ? nextBtn() : '');
    } else if (Q.type === 'pick') {
      prompt = L(Q.q.q);
      h += '<section class="sg-card sg-q"><p class="sg-qtext">' + esc(prompt) + speakBtn(prompt) + '</p>' +
        '<div class="sg-opts" role="group" aria-label="' + esc(prompt) + '">' + Q.order.map(function(i) {
          var o = Q.q.opts[i], wrong = Ls.wrong && Ls.wrong[i], right = Ls.answered && i === Q.q.a;
          return '<button type="button" class="sg-opt' + (wrong ? ' wrong' : '') + (right ? ' right' : '') + '" data-opt="' + i + '"' + (wrong || Ls.answered ? ' disabled' : '') + '>' +
            A.pic(o.pic) + '<span>' + esc(L(o.t)) + '</span></button>';
        }).join('') + '</div>';
      if (Ls.answered) h += feedback(true, L(Q.q.why));
      else if (Ls.wrong && Object.keys(Ls.wrong).length) h += '<div class="sg-why no" role="status">' + esc(T('Esa no. ¡Prueba otra!', 'Not that one. Try another!')) + '</div>';
      h += '</section>' + (Ls.answered ? nextBtn() : '');
    } else if (Q.type === 'order') {
      prompt = L(Q.q.q);
      h += '<section class="sg-card sg-q"><p class="sg-qtext">' + esc(prompt) + speakBtn(prompt) + '</p>' +
        '<ol class="sg-slots">' + Q.q.steps.map(function(s, i) {
          return '<li class="sg-slot' + (i < Q.done ? ' filled' : '') + '"><span class="sg-num">' + (i + 1) + '</span>' + (i < Q.done ? A.pic(s.pic) + '<span>' + esc(L(s.t)) + '</span>' : '') + '</li>';
        }).join('') + '</ol>' +
        '<div class="sg-opts sg-steps" role="group" aria-label="' + esc(T('Pasos', 'Steps')) + '">' + Q.order.map(function(i) {
          var s = Q.q.steps[i], used = i < Q.done;
          return used ? '' : '<button type="button" class="sg-opt' + (Ls.shake === i ? ' shake' : '') + '" data-step="' + i + '">' + A.pic(s.pic) + '<span>' + esc(L(s.t)) + '</span></button>';
        }).join('') + '</div>';
      if (Ls.answered) h += feedback(true, L(Q.q.why));
      h += '</section>' + (Ls.answered ? nextBtn() : '');
    } else if (Q.type === 'pack') {
      prompt = L(Q.q.q);
      var need = Q.items.filter(function(x) { return x.ok; }).length, got = Object.keys(Q.found).length;
      h += '<section class="sg-card sg-q">' + '<div class="sg-packhead">' + A.pic('backpack') +
        '<p class="sg-qtext">' + esc(prompt) + speakBtn(prompt) + '</p></div>' +
        '<p class="sg-count" role="status">' + esc(got + ' / ' + need) + '</p>' +
        '<div class="sg-opts sg-pack" role="group" aria-label="' + esc(prompt) + '">' + Q.items.map(function(x) {
          var on = Q.found[x.x.id], no = Q.wrong[x.x.id];
          return '<button type="button" class="sg-opt' + (on ? ' right' : '') + (no ? ' wrong' : '') + '" data-pack="' + x.x.id + '" aria-pressed="' + !!on + '"' + (on || no || Ls.answered ? ' disabled' : '') + '>' +
            A.pic(x.x.pic) + '<span>' + esc(L(x.x.t)) + '</span></button>';
        }).join('') + '</div>';
      if (Ls.packWhy) h += '<div class="sg-why no" role="status">' + esc(Ls.packWhy) + '</div>';
      if (Ls.answered) h += feedback(true, L(Q.q.why));
      h += '</section>' + (Ls.answered ? nextBtn() : '');
    }
    render(h);
    if (!Ls.answered) autoSay(prompt);
  }
  function answer(ok) {
    var Ls = S.lesson;
    if (ok && Ls.first) Ls.right++;
    Ls.answered = true; Ls.lastOk = ok;
    sfx(ok ? 'correct' : 'wrong');
  }
  function onSort(v) {
    var Ls = S.lesson, Q = Ls.qs[Ls.qi];
    if (Ls.answered) return;
    Ls.picked = v;
    var ok = (v === 'yes') === !!Q.item.call;
    if (!ok) Ls.first = false;
    answer(ok);
    renderQuestion();
    if (ttsMode() === 'auto') say(L(Q.item.why));
  }
  function onOpt(i) {
    var Ls = S.lesson, Q = Ls.qs[Ls.qi];
    if (Ls.answered) return;
    if (i === Q.q.a) { answer(true); renderQuestion(); if (ttsMode() === 'auto') say(L(Q.q.why)); return; }
    Ls.first = false; Ls.wrong = Ls.wrong || {}; Ls.wrong[i] = true;
    sfx('wrong');
    renderQuestion();
  }
  function onStep(i) {
    var Ls = S.lesson, Q = Ls.qs[Ls.qi];
    if (Ls.answered) return;
    if (E.orderTap(Q.done, i)) {
      Q.done++; Ls.shake = null; sfx('click');
      if (Q.done >= Q.q.steps.length) answer(true);
    } else { Ls.first = false; Ls.shake = i; sfx('wrong'); }
    renderQuestion();
  }
  function onPack(id) {
    var Ls = S.lesson, Q = Ls.qs[Ls.qi];
    if (Ls.answered) return;
    var item = null;
    Q.items.forEach(function(x) { if (x.x.id === id) item = x; });
    if (!item) return;
    if (item.ok && E.packCheck(id)) { Q.found[id] = true; Ls.packWhy = ''; sfx('click'); }
    else { Q.wrong[id] = true; Ls.first = false; Ls.packWhy = L(item.x.why); sfx('wrong'); }
    var need = Q.items.filter(function(x) { return x.ok; }).length;
    if (Object.keys(Q.found).length >= need) { Ls.packWhy = ''; answer(true); }
    renderQuestion();
  }
  function nextQuestion() {
    var Ls = S.lesson;
    sfx('click');
    if (Ls.qi >= Ls.qs.length - 1) return finishLesson();
    Ls.qi++; Ls.first = true; Ls.answered = false; Ls.picked = null; Ls.wrong = null; Ls.shake = null; Ls.packWhy = '';
    renderQuestion();
  }
  function finishLesson() {
    var Ls = S.lesson, stars = E.quizStars(Ls.right, Ls.qs.length);
    Ls.stars = stars;
    Ls.gained = E.best(d.les, Ls.id, stars);
    d.lang = S.lang;
    save();
    refreshStarCount();
    if (Ls.gained) logStars(L(D.topic(Ls.id).t), Ls.gained);
    sfx(stars === 3 ? 'cheer' : 'star');
    Ls.phase = 'done';
    renderLesson();
  }
  function renderLessonDone() {
    var Ls = S.lesson, tp = D.topic(Ls.id);
    var msg = Ls.stars === 3 ? T('¡Perfecto! Sabes muy bien qué hacer.', 'Perfect! You know just what to do.')
      : T('¡Bien hecho! Puedes jugar otra vez para ganar más estrellas.', 'Well done! You can play again to earn more stars.');
    var h = head(L(tp.t), 'home') +
      '<section class="sg-card sg-done">' + A.pic(tp.pic) +
        '<h2 class="sg-h2">' + esc(msg) + '</h2>' + starsRow(Ls.stars) +
        '<p class="sg-note">' + esc(T(Ls.right + ' de ' + Ls.qs.length + ' a la primera', Ls.right + ' of ' + Ls.qs.length + ' right the first time')) + '</p>' +
        (Ls.gained ? '<p class="sg-earned" role="status">' + esc(T('+' + Ls.gained + (Ls.gained === 1 ? ' estrella nueva' : ' estrellas nuevas'), '+' + Ls.gained + (Ls.gained === 1 ? ' new star' : ' new stars'))) + '</p>' : '') +
      '</section>' +
      '<div class="sg-nav">' +
        '<button type="button" class="sg-btn sg-btn-ghost" data-again="1">' + esc(T('Jugar otra vez', 'Play again')) + '</button>' +
        (Ls.id === 'kit' ? '<button type="button" class="sg-btn" data-go="kitcheck">' + esc(T('Revisar el kit en casa', 'Check the kit at home')) + '</button>'
          : '<button type="button" class="sg-btn" data-go="home">' + esc(T('Otros temas', 'More topics')) + '</button>') +
      '</div>';
    render(h);
    autoSay(msg);
  }

  // ── keypad (address and phone games, pretend phone) ──────────
  var LETTERS = { 2: 'ABC', 3: 'DEF', 4: 'GHI', 5: 'JKL', 6: 'MNO', 7: 'PQRS', 8: 'TUV', 9: 'WXYZ' };
  function keypad(extraLeft, extraRight) {
    var keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];
    return '<div class="sg-keys" role="group" aria-label="' + esc(T('Teclado', 'Keypad')) + '">' +
      keys.map(function(k) { return '<button type="button" class="sg-key" data-key="' + k + '"><b>' + k + '</b><small>' + (LETTERS[k] || '&nbsp;') + '</small></button>'; }).join('') +
      (extraLeft || '<span></span>') + '<button type="button" class="sg-key" data-key="0"><b>0</b><small>&nbsp;</small></button>' + (extraRight || '<span></span>') + '</div>';
  }
  function digitBoxes(target, typed, show, groups) {
    var t = E.digits(target), h = '<div class="sg-digits" aria-live="polite">';
    for (var i = 0; i < t.length; i++) {
      if (groups && groups.indexOf(i) !== -1) h += '<span class="sg-dsep">-</span>';
      var ch = i < typed.length ? typed.charAt(i) : (show ? t.charAt(i) : '');
      h += '<span class="sg-dbox' + (i < typed.length ? ' ok' : show ? ' ghost' : '') + (i === typed.length ? ' cur' : '') + '">' + esc(ch) + '</span>';
    }
    return h + '</div>';
  }

  // ── my address ───────────────────────────────────────────────
  function addrSteps() {
    var a = home.address, steps = [{ k: 'number' }, { k: 'street' }, { k: 'city' }];
    if (older() && a.zip) steps.push({ k: 'zip' });
    return steps;
  }
  function renderAddr() {
    S.view = 'addr';
    var h = head(T('Mi dirección', 'My address'), 'home');
    if (!E.hasAddress(home)) {
      render(h + askParentNote(T('Para practicar tu dirección, un adulto tiene que escribirla primero en «Para papás».', 'To practise your address, a grown-up has to type it in first, in "For parents".')));
      autoSay(T('Pídele a tu papá o a tu mamá que escriba tu dirección.', 'Ask your mum or dad to type in your address.'));
      return;
    }
    var G = S.addr;
    if (!G) {
      var line = E.addressLine(home);
      var spoken = T('Mi dirección es ', 'My address is ') + E.spaced(home.address.number) + ' ' + home.address.street + (home.address.unit ? ', ' + home.address.unit : '') + ', ' + home.address.city;
      h += '<section class="sg-card sg-show">' + A.pic('house') +
        '<p class="sg-big">' + esc(line) + '</p>' + speakBtn(spoken) +
        '<p class="sg-note">' + esc(little() ? T('Escúchala y repítela en voz alta tres veces.', 'Listen to it and say it out loud three times.') : T('Léela, dila en voz alta y después prueba de memoria.', 'Read it, say it out loud, then try it from memory.')) + '</p></section>' +
        '<div class="sg-nav sg-nav-end"><button type="button" class="sg-btn sg-btn-go" data-addr-start="1">' + esc(T('Ahora de memoria', 'Now from memory')) + ' ›</button></div>';
      render(h);
      autoSay(spoken);
      return;
    }
    if (G.done) {
      var msg = G.stars === 3 ? T('¡Te la sabes de memoria!', 'You know it by heart!') : T('¡Muy bien! Practica otra vez para ganar más estrellas.', 'Very good! Practise again to earn more stars.');
      h += '<section class="sg-card sg-done">' + A.pic('house') + '<h2 class="sg-h2">' + esc(msg) + '</h2>' + starsRow(G.stars) +
        '<p class="sg-big">' + esc(E.addressLine(home)) + '</p>' +
        (G.gained ? '<p class="sg-earned" role="status">' + esc(T('+' + G.gained + ' estrellas nuevas', '+' + G.gained + ' new stars')) + '</p>' : '') + '</section>' +
        '<div class="sg-nav"><button type="button" class="sg-btn sg-btn-ghost" data-addr-start="1">' + esc(T('Otra vez', 'Again')) + '</button>' +
        '<button type="button" class="sg-btn" data-go="home">' + esc(T('Otros temas', 'More topics')) + '</button></div>';
      render(h);
      autoSay(msg);
      return;
    }
    var st = G.steps[G.i], prompt = '';
    h += '<div class="sg-dots">' + G.steps.map(function(x, i) { return '<span class="sg-dot' + (i === G.i ? ' on' : i < G.i ? ' done' : '') + '"></span>'; }).join('') + '</div>';
    if (st.k === 'number' || st.k === 'zip') {
      var target = st.k === 'number' ? home.address.number : home.address.zip;
      prompt = st.k === 'number' ? T('¿Cuál es el número de tu casa?', 'What is your house number?') : T('¿Cuál es tu código postal (ZIP)?', 'What is your ZIP code?');
      h += '<section class="sg-card sg-game"><p class="sg-qtext">' + esc(prompt) + speakBtn(prompt) + '</p>' +
        digitBoxes(target, G.typed, false) +
        (G.msg ? '<p class="sg-why no" role="status">' + esc(G.msg) + '</p>' : '') +
        keypad('<button type="button" class="sg-key sg-key-hint" data-hint="1" aria-label="' + esc(T('Pista', 'Hint')) + '">💡</button>') + '</section>';
    } else {
      var real = st.k === 'street' ? home.address.street : home.address.city;
      prompt = st.k === 'street' ? T('¿En qué calle vives?', 'What street do you live on?') : T('¿En qué ciudad vives?', 'What city do you live in?');
      if (!st.opts) st.opts = E.choices(real, st.k === 'street' ? D.FAKE_STREETS : D.CITIES, 3);
      h += '<section class="sg-card sg-game"><p class="sg-qtext">' + esc(prompt) + speakBtn(prompt) + '</p>' +
        '<div class="sg-words" role="group" aria-label="' + esc(prompt) + '">' + st.opts.map(function(o, i) {
          var wrong = G.wrong && G.wrong[i];
          return '<button type="button" class="sg-word' + (wrong ? ' wrong' : '') + '" data-word="' + i + '"' + (wrong ? ' disabled' : '') + '>' + esc(o) + '</button>';
        }).join('') + '</div>' +
        (G.msg ? '<p class="sg-why no" role="status">' + esc(G.msg) + '</p>' : '') + '</section>';
    }
    render(h);
    autoSay(prompt);
  }
  function addrDigit(k) {
    var G = S.addr, st = G.steps[G.i], target = st.k === 'number' ? home.address.number : home.address.zip;
    if (E.nextDigitOk(target, G.typed, k)) {
      G.typed += k; G.msg = ''; sfx('click');
      if (G.typed.length >= E.digits(target).length) return addrNext();
    } else { G.mistakes++; G.msg = T('Ese no. ¡Prueba otro número!', 'Not that one. Try another number!'); sfx('wrong'); }
    renderAddr();
  }
  function addrHint() {
    var G = S.addr, st = G.steps[G.i], target = E.digits(st.k === 'number' ? home.address.number : home.address.zip);
    G.hints++; G.typed += target.charAt(G.typed.length); G.msg = '';
    if (G.typed.length >= target.length) return addrNext();
    renderAddr();
  }
  function addrWord(i) {
    var G = S.addr, st = G.steps[G.i], real = st.k === 'street' ? home.address.street : home.address.city;
    if (st.opts[i] === real) { sfx('correct'); return addrNext(); }
    G.mistakes++; G.wrong = G.wrong || {}; G.wrong[i] = true; G.msg = T('Esa no. ¡Prueba otra!', 'Not that one. Try another!'); sfx('wrong');
    renderAddr();
  }
  function addrNext() {
    var G = S.addr;
    G.i++; G.typed = ''; G.wrong = null; G.msg = '';
    if (G.i >= G.steps.length) {
      G.done = true;
      G.stars = E.practiceStars(G.mistakes, G.hints, false);
      G.gained = E.best(d.prac, 'addr', G.stars);
      save(); refreshStarCount();
      logStars('Mi dirección', G.gained);
      sfx(G.stars === 3 ? 'cheer' : 'star');
    }
    renderAddr();
  }

  // ── my parents' phone ────────────────────────────────────────
  function phoneLabel(ph, i) { return ph.label || T('Teléfono ' + (i + 1), 'Phone ' + (i + 1)); }
  function renderPhone() {
    S.view = 'phone';
    var h = head(T('El teléfono de mis papás', 'My parents\' phone'), 'home');
    if (!E.hasPhone(home)) {
      render(h + askParentNote(T('Para practicar, un adulto tiene que escribir su número de teléfono en «Para papás».', 'To practise, a grown-up has to type in their phone number in "For parents".')));
      autoSay(T('Pídele a tu papá o a tu mamá que escriba su teléfono.', 'Ask your mum or dad to type in their phone number.'));
      return;
    }
    var G = S.ph;
    var idx = (S.phIdx | 0) < home.phones.length ? (S.phIdx | 0) : 0, ph = home.phones[idx];
    var pick = home.phones.length > 1 ? '<div class="sg-seg sg-seg-wide" role="group" aria-label="' + esc(T('¿De quién?', 'Whose?')) + '">' + home.phones.map(function(x, i) {
      return '<button type="button" class="sg-segb' + (i === idx ? ' on' : '') + '" data-ph="' + i + '" aria-pressed="' + (i === idx) + '">' + esc(phoneLabel(x, i)) + '</button>';
    }).join('') + '</div>' : '';
    var spoken = phoneLabel(ph, idx) + ': ' + E.spaced(ph.num.slice(0, 3)) + ', ' + E.spaced(ph.num.slice(3, 6)) + ', ' + E.spaced(ph.num.slice(6));
    if (!G) {
      h += pick + '<section class="sg-card sg-show">' + A.pic('phone') +
        '<p class="sg-label">' + esc(phoneLabel(ph, idx)) + '</p><p class="sg-big sg-mono">' + esc(E.formatPhone(ph.num)) + '</p>' + speakBtn(spoken) +
        '<p class="sg-note">' + esc(T('Dilo en voz alta en tres partes, como una canción.', 'Say it out loud in three parts, like a song.')) + '</p></section>' +
        '<div class="sg-nav"><button type="button" class="sg-btn sg-btn-ghost" data-ph-start="copy">' + esc(T('Copiarlo', 'Copy it')) + '</button>' +
        '<button type="button" class="sg-btn sg-btn-go" data-ph-start="memory">' + esc(T('De memoria', 'From memory')) + ' ›</button></div>';
      render(h);
      autoSay(spoken);
      return;
    }
    if (G.done) {
      var msg = G.copy ? T('¡Bien copiado! Ahora prueba de memoria.', 'Well copied! Now try it from memory.')
        : G.stars === 3 ? T('¡Te lo sabes de memoria!', 'You know it by heart!') : T('¡Muy bien! Practica otra vez para ganar más estrellas.', 'Very good! Practise again to earn more stars.');
      h += '<section class="sg-card sg-done">' + A.pic('phone') + '<h2 class="sg-h2">' + esc(msg) + '</h2>' + starsRow(G.stars) +
        '<p class="sg-big sg-mono">' + esc(E.formatPhone(ph.num)) + '</p>' +
        (G.gained ? '<p class="sg-earned" role="status">' + esc(T('+' + G.gained + ' estrellas nuevas', '+' + G.gained + ' new stars')) + '</p>' : '') + '</section>' +
        '<div class="sg-nav"><button type="button" class="sg-btn sg-btn-ghost" data-ph-start="' + (G.copy ? 'copy' : 'memory') + '">' + esc(T('Otra vez', 'Again')) + '</button>' +
        '<button type="button" class="sg-btn sg-btn-go" data-ph-start="memory">' + esc(T('De memoria', 'From memory')) + '</button></div>';
      render(h);
      autoSay(msg);
      return;
    }
    var prompt = G.copy ? T('Marca el número que ves.', 'Dial the number you see.') : T('Marca el número de memoria.', 'Dial the number from memory.');
    h += '<section class="sg-card sg-game"><p class="sg-qtext">' + esc(phoneLabel(ph, idx) + ' · ' + prompt) + speakBtn(prompt) + '</p>' +
      digitBoxes(ph.num, G.typed, G.copy, [3, 6]) +
      (G.msg ? '<p class="sg-why no" role="status">' + esc(G.msg) + '</p>' : '') +
      keypad(G.copy ? '' : '<button type="button" class="sg-key sg-key-hint" data-hint="1" aria-label="' + esc(T('Pista', 'Hint')) + '">💡</button>') + '</section>';
    render(h);
    autoSay(prompt);
  }
  function phoneDigit(k) {
    var G = S.ph, ph = home.phones[(S.phIdx | 0) < home.phones.length ? (S.phIdx | 0) : 0];
    if (E.nextDigitOk(ph.num, G.typed, k)) {
      G.typed += k; G.msg = ''; sfx('click');
      if (G.typed.length >= 10) return phoneDone();
    } else { G.mistakes++; G.msg = T('Ese no. ¡Prueba otro número!', 'Not that one. Try another number!'); sfx('wrong'); }
    renderPhone();
  }
  function phoneHint() {
    var G = S.ph, ph = home.phones[(S.phIdx | 0) < home.phones.length ? (S.phIdx | 0) : 0];
    G.hints++; G.typed += ph.num.charAt(G.typed.length); G.msg = '';
    if (G.typed.length >= 10) return phoneDone();
    renderPhone();
  }
  function phoneDone() {
    var G = S.ph;
    G.done = true;
    G.stars = E.practiceStars(G.mistakes, G.hints, G.copy);
    G.gained = E.best(d.prac, 'phone', G.stars);
    save(); refreshStarCount();
    logStars('El teléfono de mis papás', G.gained);
    sfx(G.stars === 3 ? 'cheer' : 'star');
    renderPhone();
  }

  // ── the pretend 911 phone ────────────────────────────────────
  // Never dials: the keys are buttons that only change this screen.
  function callHome() { return E.hasAddress(home) ? home : { address: D.PRETEND_HOME }; }
  function newCall() {
    var pool = D.forTier(D.LESSONS.when911.sort, tier()).filter(function(s) { return s.call; });
    var sc = pool[Math.floor(Math.random() * pool.length)];
    var others = E.shuffle(pool.filter(function(s) { return s.id !== sc.id; })).slice(0, 2);
    var h = callHome(), a = h.address;
    var realLine = E.addressLine(h);
    var fakes = E.shuffle(D.FAKE_STREETS.filter(function(s) { return s.toLowerCase() !== a.street.toLowerCase(); })).slice(0, 2).map(function(st, i) {
      var n = String((parseInt(a.number, 10) || 100) + (i + 1) * 37);
      return E.addressLine({ address: { number: n, street: st, unit: '', city: a.city, state: a.state, zip: a.zip } });
    });
    return {
      sc: sc, phase: 'dial', typed: '', mistakes: 0, step: 0, msg: '',
      opts: {
        hello: E.shuffle([sc].concat(others)).map(function(s) { return { id: s.id, t: s.t }; }),
        where: E.choices(realLine, fakes, 3),
        name: E.choices(firstName(USER.name), D.FAKE_NAMES, 3),
        stay: E.shuffle(['yes', 'no'])
      },
      real: { where: realLine, name: firstName(USER.name) }
    };
  }
  var CALL_STEPS = ['hello', 'where', 'name', 'stay', 'bye'];
  function phoneFrame(inner) {
    return '<div class="sg-phone"><div class="sg-phone-notch"></div><div class="sg-phone-screen">' + inner + '</div></div>';
  }
  function renderCall() {
    S.view = 'call';
    if (!S.call) S.call = newCall();
    var C = S.call, tp = D.topic('call');
    var h = head(L(tp.t), 'home') +
      '<p class="sg-banner" role="note">' + esc(L(D.CALL.banner)) + '</p>';
    if (!E.hasAddress(home) && C.phase !== 'done') h += '<p class="sg-note sg-center">' + esc(T('Hoy usamos una dirección de práctica. Pídele a un adulto que escriba la tuya en «Para papás».', 'Today we use a practice address. Ask a grown-up to type in yours in "For parents".')) + '</p>';
    if (C.phase === 'dial') {
      var prompt = T('Imagina que: ', 'Pretend that: ') + L(C.sc.t) + ' ' + T('Marca 9, 1, 1 y toca el botón verde.', 'Dial 9, 1, 1 and press the green button.');
      h += '<section class="sg-card sg-scene">' + A.pic(C.sc.pic) + '<p><b>' + esc(T('Imagina que:', 'Pretend that:')) + '</b> ' + esc(L(C.sc.t)) + speakBtn(prompt) + '</p></section>' +
        phoneFrame('<div class="sg-dial" aria-live="polite">' + (esc(C.typed) || '&nbsp;') + '</div>' +
          (C.msg ? '<p class="sg-phone-msg" role="status">' + esc(C.msg) + '</p>' : '<p class="sg-phone-msg">' + esc(T('Marca 9 - 1 - 1', 'Dial 9 - 1 - 1')) + '</p>') +
          keypad('<span></span>', '<button type="button" class="sg-key sg-key-call" data-callgo="1" aria-label="' + esc(T('Llamar (de mentira)', 'Call (pretend)')) + '"' + (E.dial911(C.typed) === 'ok' ? '' : ' disabled') + '>' +
            '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.6 10.8a15 15 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.6a1 1 0 0 1-.25 1z" fill="currentColor"/></svg></button>'));
      render(h);
      autoSay(prompt);
      return;
    }
    if (C.phase === 'done') {
      var msg = C.stars === 3 ? T('¡Llamada perfecta! Dijiste todo lo que había que decir.', 'A perfect call! You said everything you needed to.') : T('¡Bien hecho! Practica otra vez para ganar más estrellas.', 'Well done! Practise again to earn more stars.');
      h += '<section class="sg-card sg-done">' + A.pic('callphone') + '<h2 class="sg-h2">' + esc(msg) + '</h2>' + starsRow(C.stars) +
        '<ul class="sg-list"><li>' + esc(T('Qué pasó', 'What happened')) + '</li><li>' + esc(T('La dirección', 'The address')) + '</li><li>' + esc(T('Tu nombre', 'Your name')) + '</li><li>' + esc(T('No cortar hasta que te digan', 'Don\'t hang up until they say so')) + '</li></ul>' +
        (C.gained ? '<p class="sg-earned" role="status">' + esc(T('+' + C.gained + ' estrellas nuevas', '+' + C.gained + ' new stars')) + '</p>' : '') + '</section>' +
        '<div class="sg-nav"><button type="button" class="sg-btn sg-btn-ghost" data-call-again="1">' + esc(T('Otra llamada', 'Another call')) + '</button>' +
        '<button type="button" class="sg-btn" data-go="home">' + esc(T('Otros temas', 'More topics')) + '</button></div>';
      render(h);
      autoSay(msg);
      return;
    }
    // talking
    var step = CALL_STEPS[C.step], line = L(D.CALL[step]), body = '';
    body += '<div class="sg-callhead"><span class="sg-live"></span>' + esc(T('911 · llamada de práctica', '911 · practice call')) + '</div>' +
      '<div class="sg-msgs">' + '<p class="sg-bubble sg-them">' + esc(line) + speakBtn(line) + '</p>';
    if (step === 'hello') {
      body += C.opts.hello.map(function(o) { return '<button type="button" class="sg-reply" data-reply="' + o.id + '"' + (C.wrong && C.wrong[o.id] ? ' disabled' : '') + '>' + esc(L(o.t)) + '</button>'; }).join('');
    } else if (step === 'where') {
      body += C.opts.where.map(function(o, i) { return '<button type="button" class="sg-reply" data-reply="w' + i + '"' + (C.wrong && C.wrong['w' + i] ? ' disabled' : '') + '>' + esc(o) + '</button>'; }).join('');
    } else if (step === 'name') {
      body += C.opts.name.map(function(o, i) { return '<button type="button" class="sg-reply" data-reply="n' + i + '"' + (C.wrong && C.wrong['n' + i] ? ' disabled' : '') + '>' + esc(T('Me llamo ', 'My name is ') + o) + '</button>'; }).join('');
    } else if (step === 'stay') {
      body += C.opts.stay.map(function(o) { return '<button type="button" class="sg-reply" data-reply="s' + o + '"' + (C.wrong && C.wrong['s' + o] ? ' disabled' : '') + '>' + esc(L(o === 'yes' ? D.CALL.stayYes : D.CALL.stayNo)) + '</button>'; }).join('');
    } else {
      body += '<button type="button" class="sg-key-end" data-callend="1">' + esc(T('Cortar', 'Hang up')) + '</button>';
    }
    if (C.msg) body += '<p class="sg-phone-msg" role="status">' + esc(C.msg) + '</p>';
    body += '</div>';
    h += phoneFrame(body);
    render(h);
    autoSay(line);
  }
  function callKey(k) {
    var C = S.call;
    if (C.phase !== 'dial') return;
    var next = C.typed + k, res = E.dial911(next);
    if (res === 'wrong') { C.mistakes++; C.typed = ''; C.msg = T('Ups, empieza otra vez: 9, 1, 1.', 'Oops, start again: 9, 1, 1.'); sfx('wrong'); }
    else { C.typed = next; C.msg = ''; sfx('click'); }
    renderCall();
  }
  function callReply(v) {
    var C = S.call, step = CALL_STEPS[C.step], ok = false, hint = '';
    if (step === 'hello') { ok = v === C.sc.id; hint = T('Escucha bien: ¿qué está pasando?', 'Listen carefully: what is happening?'); }
    else if (step === 'where') { ok = C.opts.where[+v.slice(1)] === C.real.where; hint = T('Esa no es la dirección. ¡Prueba otra!', 'That is not the address. Try another!'); }
    else if (step === 'name') { ok = C.opts.name[+v.slice(1)] === C.real.name; hint = T('¿Cómo te llamas tú?', 'What is your own name?'); }
    else if (step === 'stay') { ok = v === 'syes'; hint = T('Quédate en el teléfono hasta que te digan que puedes cortar.', 'Stay on the phone until they tell you that you can hang up.'); }
    if (ok) { C.step++; C.wrong = null; C.msg = ''; sfx('correct'); }
    else { C.mistakes++; C.wrong = C.wrong || {}; C.wrong[v] = true; C.msg = hint; sfx('wrong'); }
    renderCall();
  }
  function callEnd() {
    var C = S.call;
    C.phase = 'done';
    C.stars = E.practiceStars(C.mistakes, 0, false);
    C.gained = E.best(d.prac, 'call', C.stars);
    save(); refreshStarCount();
    logStars('Practica el 911', C.gained);
    sfx(C.stars === 3 ? 'cheer' : 'star');
    renderCall();
  }

  // ── kit check at home ────────────────────────────────────────
  function renderKitCheck() {
    S.view = 'kitcheck';
    var n = E.kitCount(d.kit), st = E.kitStars(d.kit);
    var lead = T('Busquen estas cosas en casa, tú y un adulto. Marca lo que encuentren.', 'Look for these things at home, you and a grown-up. Tick what you find.');
    var h = head(T('Nuestro kit en casa', 'Our kit at home'), 'home') +
      '<p class="sg-lead sg-pad-x">' + esc(lead) + speakBtn(lead) + '</p>' +
      '<p class="sg-total" role="status">' + esc(n + ' / ' + D.KIT.length) + ' · ' + starsRow(st) + '</p>' +
      '<div class="sg-kit" role="group" aria-label="' + esc(T('El kit', 'The kit')) + '">' + D.KIT.map(function(x) {
        var on = !!d.kit[x.id];
        return '<button type="button" class="sg-kitb' + (on ? ' on' : '') + '" data-kit="' + x.id + '" aria-pressed="' + on + '">' + A.pic(x.pic) + '<span>' + esc(L(x.t)) + '</span></button>';
      }).join('') + '</div>' +
      '<p class="sg-note sg-center">' + esc(T('Una estrella por cada 4 cosas encontradas. Si falta algo, ¡díganlo para la lista de compras!', 'One star for every 4 things found. If something is missing, put it on the shopping list!')) + '</p>';
    render(h);
    autoSay(lead);
  }
  function toggleKit(id) {
    var before = E.kitStars(d.kit);
    if (d.kit[id]) delete d.kit[id]; else d.kit[id] = 1;
    save();
    var after = E.kitStars(d.kit);
    if (after > before) { sfx('star'); refreshStarCount(); logStars('Nuestro kit en casa', after - before); } else sfx('click');
    renderKitCheck();
  }

  // ── family drills ────────────────────────────────────────────
  function dateLabel(k) {
    var dt = new Date(Number(k.slice(0, 4)), Number(k.slice(5, 7)) - 1, Number(k.slice(8, 10)));
    try { return dt.toLocaleDateString(S.lang === 'en' ? 'en-US' : 'es-CL', { day: 'numeric', month: 'long', year: 'numeric' }); } catch (e) { return k; }
  }
  function renderDrills() {
    S.view = 'drills';
    var lead = T('Practiquen en casa, toda la familia. Al final, un adulto lo revisa con su PIN y ganas estrellas.', 'Practise at home, the whole family. At the end a grown-up checks it with their PIN and you earn stars.');
    var h = head(T('Simulacros en familia', 'Family drills'), 'home') + '<p class="sg-lead sg-pad-x">' + esc(lead) + speakBtn(lead) + '</p>';
    h += D.DRILLS.map(function(dr) {
      var last = E.lastDrill(d, dr.id), n = d.drills.filter(function(x) { return x.k === dr.id; }).length;
      return '<section class="sg-card sg-drillc">' + A.pic(dr.pic) + '<div><h2 class="sg-h2">' + esc(L(dr.t)) + '</h2>' +
        '<p class="sg-note">' + esc(last ? T('Último: ', 'Last one: ') + dateLabel(last.d) + ' · ' + n + (n === 1 ? T(' vez', ' time') : T(' veces', ' times')) : T('Todavía no lo hacen.', 'Not done yet.')) + '</p>' +
        '<p class="sg-note">' + esc(L(dr.tip)) + '</p>' +
        '<button type="button" class="sg-btn sg-btn-go" data-drill="' + dr.id + '">' + esc(T('Empezar', 'Start')) + ' ›</button></div></section>';
    }).join('');
    h += '<p class="sg-note sg-center">' + esc(T('2 estrellas por simulacro revisado (uno de cada tipo al mes).', '2 stars for each checked drill (one of each kind a month).')) + '</p>';
    render(h);
    autoSay(lead);
  }
  function startDrill(id) { S.drill = { id: id, i: 0, left: 0, held: false, done: false }; go('drill'); }
  function renderDrill() {
    S.view = 'drill';
    var G = S.drill, dr = D.drill(G && G.id);
    if (!dr) return go('drills');
    var h = head(L(dr.t), 'drills');
    if (G.done) {
      var msg = G.counted ? T('¡Simulacro revisado! Ganaste 2 estrellas.', 'Drill checked! You earned 2 stars.') : T('¡Simulacro revisado! Este mes ya tenías sus estrellas; practicar siempre suma.', 'Drill checked! You already had this month\'s stars for it; practising always counts.');
      h += '<section class="sg-card sg-done">' + A.pic('clipboard') + '<h2 class="sg-h2">' + esc(msg) + '</h2>' + (G.counted ? starsRow(2, 2) : '') + '</section>' +
        '<div class="sg-nav"><button type="button" class="sg-btn" data-go="drills">' + esc(T('Listo', 'Done')) + '</button></div>';
      render(h);
      autoSay(msg);
      return;
    }
    if (G.i >= dr.steps.length) {
      var ask = T('¡Muy bien! Ahora un adulto revisa el simulacro.', 'Well done! Now a grown-up checks the drill.');
      h += '<section class="sg-card sg-done">' + A.pic('grownup') + '<h2 class="sg-h2">' + esc(ask) + speakBtn(ask) + '</h2></section>' +
        '<div class="sg-nav"><button type="button" class="sg-btn sg-btn-ghost" data-drill-restart="1">' + esc(T('Repetir', 'Again')) + '</button>' +
        '<button type="button" class="sg-btn sg-btn-go" data-drill-check="1">' + esc(T('Un adulto lo revisa', 'A grown-up checks it')) + '</button></div>';
      render(h);
      autoSay(ask);
      return;
    }
    var st = dr.steps[G.i], txt = L(st.t), extra = '';
    if (st.meet) extra = home.meeting ? '<p class="sg-big">' + esc(T('Nuestro punto de encuentro: ', 'Our meeting place: ') + home.meeting) + '</p>'
      : '<p class="sg-note">' + esc(T('Elijan juntos un punto de encuentro afuera (un árbol, un poste, el buzón). Un adulto puede anotarlo en «Para papás».', 'Choose a meeting place outside together (a tree, a lamp post, the mailbox). A grown-up can write it in "For parents".')) + '</p>';
    if (st.beep) extra = '<button type="button" class="sg-btn sg-btn-ghost" data-beep="1">' + esc(T('Escuchar la alarma', 'Hear the alarm')) + '</button>';
    var holding = st.hold && !G.held;
    if (st.hold) extra = '<div class="sg-ringwrap" id="sg-ring">' + A.ring(G.left ? G.left / st.hold : 1, String(G.left || st.hold)) + '</div>' +
      (G.held ? '' : '<button type="button" class="sg-btn sg-btn-ghost" data-hold="1">' + esc(G.left ? T('Seguir contando', 'Keep counting') : T('Empezar a contar', 'Start counting')) + '</button>');
    h += '<div class="sg-dots">' + dr.steps.map(function(x, i) { return '<span class="sg-dot' + (i === G.i ? ' on' : i < G.i ? ' done' : '') + '"></span>'; }).join('') + '</div>' +
      '<section class="sg-card sg-learn sg-drillstep">' + A.pic(st.pic) + '<p class="sg-learn-t">' + esc(txt) + speakBtn(txt) + '</p>' + extra + '</section>' +
      '<div class="sg-nav sg-nav-end"><button type="button" class="sg-btn sg-btn-go" data-drill-next="1"' + (holding ? ' disabled' : '') + '>' + esc(T('Siguiente', 'Next')) + ' ›</button></div>';
    render(h);
    autoSay(txt);
  }
  function startHold() {
    var G = S.drill, st = D.drill(G.id).steps[G.i];
    if (!G.left) G.left = st.hold;
    renderDrill();
    var btn = root().querySelector('[data-hold]');
    if (btn) btn.remove();
    timer = setInterval(function() {
      G.left--;
      var ring = document.getElementById('sg-ring');
      if (G.left <= 0) { stopTimer(); G.left = 0; G.held = true; sfx('correct'); renderDrill(); return; }
      if (ring) ring.innerHTML = A.ring(G.left / st.hold, String(G.left));
    }, 1000);
  }
  // Three short beeps, like a smoke alarm's pattern, quietly.
  function beep() {
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      var ac = new AC(), t0 = ac.currentTime + 0.05;
      for (var i = 0; i < 3; i++) {
        var o = ac.createOscillator(), g = ac.createGain();
        o.type = 'square'; o.frequency.value = 3100;
        g.gain.setValueAtTime(0.0001, t0 + i * 0.75); g.gain.exponentialRampToValueAtTime(0.06, t0 + i * 0.75 + 0.02);
        g.gain.setValueAtTime(0.06, t0 + i * 0.75 + 0.45); g.gain.exponentialRampToValueAtTime(0.0001, t0 + i * 0.75 + 0.5);
        o.connect(g); g.connect(ac.destination); o.start(t0 + i * 0.75); o.stop(t0 + i * 0.75 + 0.52);
      }
      setTimeout(function() { try { ac.close(); } catch (e) {} }, 3000);
    } catch (e) {}
  }
  function checkPin(message) {
    if (typeof ZsDialog === 'undefined' || !ZsDialog.prompt) return Promise.resolve(false);
    return ZsDialog.prompt({ title: T('Para papás', 'For parents'), message: message,
      inputType: 'password', inputMode: 'numeric', placeholder: 'PIN', label: 'PIN', confirmLabel: 'OK', cancelLabel: T('Cancelar', 'Cancel') }).then(function(val) {
      if (val == null) return false;
      var pin = (typeof getParentPin === 'function') ? getParentPin() : null;
      if (pin && String(val).trim() === String(pin)) return true;
      toast(T('PIN incorrecto', 'Wrong PIN'));
      return false;
    });
  }
  function drillCheck() {
    var G = S.drill, dr = D.drill(G.id);
    checkPin(T('Escribe el PIN de un adulto para confirmar que hicieron el ', 'Enter a parent PIN to confirm you did the ') + L(dr.t).toLowerCase() + '.').then(function(ok) {
      if (!ok) return;
      var r = E.addDrill(d, G.id, E.dayKey(new Date()), Date.now());
      save(); refreshStarCount();
      G.done = true; G.counted = r.counted;
      if (r.counted) logStars(L(dr.t), 2);
      sfx('cheer');
      renderDrill();
    });
  }

  // ── parents (behind the PIN) ─────────────────────────────────
  // The unlock lives in memory only and ends when the view is left or the
  // page goes away, so the next kid in the same tab is asked again.
  function lock() { S.unlocked = false; }
  function askPin() {
    if (S.unlocked) return go('parents');
    checkPin(T('Escribe el PIN de un adulto para ver y cambiar los datos de la casa.', 'Enter a parent PIN to see and change the home details.')).then(function(ok) {
      if (!ok) return;
      S.unlocked = true;
      go('parents');
      try {
        if (typeof CloudSync !== 'undefined' && CloudSync.online && CloudSync.pullAllKids) {
          var p = CloudSync.pullAllKids();
          if (p && typeof p.then === 'function') p.then(function() { if (S.view === 'parents') renderParents(); });
        }
      } catch (e) {}
    });
  }
  function field(id, label, value, o) {
    o = o || {};
    return '<div class="sg-field' + (o.cls ? ' ' + o.cls : '') + '"><label for="' + id + '">' + esc(label) + '</label>' +
      '<input id="' + id + '" type="text" autocomplete="off" spellcheck="false" value="' + esc(value || '') + '"' +
      (o.max ? ' maxlength="' + o.max + '"' : '') + (o.mode ? ' inputmode="' + o.mode + '"' : '') + (o.ph ? ' placeholder="' + esc(o.ph) + '"' : '') + '></div>';
  }
  function kidBlob(name) {
    var raw = null;
    try { raw = JSON.parse(localStorage.getItem(E.PREFIX + String(name).toLowerCase().replace(/\s+/g, '_'))); } catch (e) {}
    return E.migrate(raw);
  }
  function renderParents() {
    if (!S.unlocked) { S.view = 'home'; renderHome(); return askPin(); }
    S.view = 'parents';
    var a = home.address, ph = home.phones;
    var h = head(T('Para papás', 'For parents'), 'home') +
      '<section class="sg-card sg-form">' +
        '<h2 class="sg-h2">' + esc(T('Los datos de la casa', 'Home details')) + '</h2>' +
        '<p class="sg-note">' + esc(T('Para los juegos de «Mi dirección», «El teléfono de mis papás» y el 911 de práctica. Se guardan en los datos de la familia en el servidor de la casa (no en el código de la app) y aparecen solo dentro de esta app. Dejen vacío lo que no quieran usar.',
          'For the "My address", "My parents\' phone" and practice 911 games. Kept in the family\'s data on the home server (not in the app\'s code) and shown only inside this app. Leave empty anything you don\'t want to use.')) + '</p>' +
        '<div class="sg-grid">' +
          field('sg-f-number', T('Número', 'House number'), a.number, { max: 6, mode: 'numeric', cls: 'sg-f-s' }) +
          field('sg-f-street', T('Calle', 'Street'), a.street, { max: 60, cls: 'sg-f-l' }) +
          field('sg-f-unit', T('Depto. (opcional)', 'Apt / unit (optional)'), a.unit, { max: 16, cls: 'sg-f-s' }) +
          field('sg-f-city', T('Ciudad', 'City'), a.city, { max: 40, cls: 'sg-f-m' }) +
          field('sg-f-state', T('Estado', 'State'), a.state, { max: 2, cls: 'sg-f-xs', ph: 'CA' }) +
          field('sg-f-zip', 'ZIP', a.zip, { max: 5, mode: 'numeric', cls: 'sg-f-s' }) +
        '</div>' +
        [0, 1].map(function(i) {
          var x = ph[i] || {};
          return '<div class="sg-grid">' +
            field('sg-f-pl' + i, T('Teléfono ' + (i + 1) + ': de quién', 'Phone ' + (i + 1) + ': whose'), x.label, { max: 20, cls: 'sg-f-m', ph: i === 0 ? T('Mamá', 'Mum') : T('Papá', 'Dad') }) +
            field('sg-f-pn' + i, T('Número (10 dígitos)', 'Number (10 digits)'), x.num ? E.formatPhone(x.num) : '', { max: 16, mode: 'tel', cls: 'sg-f-m' }) + '</div>';
        }).join('') +
        field('sg-f-meet', T('Punto de encuentro (incendio)', 'Meeting place (fire)'), home.meeting, { max: 80, ph: T('el árbol grande junto al buzón', 'the big tree by the mailbox') }) +
        '<label class="sg-checkrow"><input type="checkbox" id="sg-f-body"' + (home.hideBody ? '' : ' checked') + '> ' +
          esc(T('Mostrar la tarjeta «Mi cuerpo es mío» en «Mis reglas de seguridad»', 'Show the "My body belongs to me" card in "My safety rules"')) + '</label>' +
        '<p class="sg-err" id="sg-err" role="alert"></p>' +
        '<div class="sg-actions"><button type="button" class="sg-btn" data-home-save="1">' + esc(T('Guardar', 'Save')) + '</button>' +
          '<button type="button" class="sg-btn sg-btn-ghost" data-home-clear="1">' + esc(T('Borrar todo', 'Clear all')) + '</button></div>' +
      '</section>';
    var kids = (typeof getProfiles === 'function') ? (getProfiles() || []) : [USER];
    h += '<section class="sg-card"><h2 class="sg-h2">' + esc(T('Los niños', 'The kids')) + '</h2>' +
      '<p class="sg-note">' + esc(T('Cada niño revisa su simulacro en su propio perfil (botón «Un adulto lo revisa»).', 'Each kid gets their drill checked on their own profile ("A grown-up checks it").')) + '</p>' +
      '<div class="sg-kids">' + kids.map(function(k) {
        var b = kidBlob(k.name), q = E.lastDrill(b, 'quake'), f = E.lastDrill(b, 'fire');
        var lessonsDone = Object.keys(b.les).filter(function(x) { return b.les[x] > 0; }).length;
        return '<div class="sg-kid"><b>' + esc(k.name) + '</b><span>' + esc(E.stars(b) + ' ★ · ' + lessonsDone + T(' temas', ' topics')) + '</span>' +
          '<span>' + esc(T('Terremoto: ', 'Earthquake: ') + (q ? dateLabel(q.d) : '—')) + '</span>' +
          '<span>' + esc(T('Incendio: ', 'Fire: ') + (f ? dateLabel(f.d) : '—')) + '</span></div>';
      }).join('') + '</div></section>';
    h += '<p class="sg-note sg-pad-x">' + esc(T('Contenido según la Cruz Roja Americana, ready.gov, la NFPA y el Great ShakeOut. Para niños: qué hacer y cuándo buscar a un adulto.',
      'Content follows the American Red Cross, ready.gov, the NFPA and the Great ShakeOut. For kids: what to do and when to get a grown-up.')) + '</p>';
    render(h);
  }
  function readForm() {
    function v(id) { var el = document.getElementById(id); return el ? el.value : ''; }
    return {
      address: { number: v('sg-f-number'), street: v('sg-f-street'), unit: v('sg-f-unit'), city: v('sg-f-city'), state: v('sg-f-state'), zip: v('sg-f-zip') },
      phones: [{ label: v('sg-f-pl0'), num: v('sg-f-pn0') }, { label: v('sg-f-pl1'), num: v('sg-f-pn1') }],
      meeting: v('sg-f-meet'),
      hideBody: !(document.getElementById('sg-f-body') || {}).checked
    };
  }
  var FIELD_ERR = {
    number: ['El número de la casa son solo dígitos (hasta 6).', 'The house number is digits only (up to 6).'],
    zip: ['El ZIP son 5 dígitos.', 'The ZIP code is 5 digits.'],
    state: ['El estado son 2 letras (CA).', 'The state is 2 letters (CA).'],
    address: ['Para la dirección hacen falta el número, la calle y la ciudad.', 'The address needs the number, the street and the city.'],
    phone0: ['El teléfono 1 tiene que tener 10 dígitos.', 'Phone 1 needs 10 digits.'],
    phone1: ['El teléfono 2 tiene que tener 10 dígitos.', 'Phone 2 needs 10 digits.']
  };
  function homeSave() {
    var r = E.setHome(readForm()), err = document.getElementById('sg-err');
    if (!r.ok) { if (err) err.textContent = r.errors.map(function(k) { return L(FIELD_ERR[k]); }).join(' '); sfx('wrong'); return; }
    home = r.home;
    saveHome(home);
    sfx('correct');
    toast(T('Guardado', 'Saved'));
    renderParents();
  }
  function homeClear() {
    var go2 = function() { home = E.emptyHome(); saveHome(home); toast(T('Borrado', 'Cleared')); renderParents(); };
    if (typeof ZsDialog !== 'undefined' && ZsDialog.confirm) {
      ZsDialog.confirm({ title: T('Borrar los datos de la casa', 'Clear the home details'), message: T('Se borran la dirección, los teléfonos y el punto de encuentro en todos los dispositivos.', 'This clears the address, phones and meeting place on every device.'),
        confirmLabel: T('Borrar', 'Clear'), cancelLabel: T('Cancelar', 'Cancel'), danger: true }).then(function(yes) { if (yes) go2(); });
    } else go2();
  }

  // ── events ───────────────────────────────────────────────────
  function onClick(ev) {
    var b = ev.target.closest('button');
    if (!b || b.disabled || !root().contains(b)) return;
    var ds = b.dataset;
    if (ds.say !== undefined) { say(ds.say); return; }
    if (ds.langSet) { S.lang = ds.langSet; d.lang = S.lang; save(); sfx('click'); draw(); return; }
    if (ds.go) { sfx('click'); if (ds.go === 'parents') return askPin(); return go(ds.go); }
    if (ds.topic) return openTopic(ds.topic);
    // lessons
    if (ds.cardNext) { S.lesson.card++; sfx('click'); return renderCard(); }
    if (ds.cardPrev) { S.lesson.card = Math.max(0, S.lesson.card - 1); sfx('click'); return renderCard(); }
    if (ds.quiz) { sfx('click'); S.lesson.phase = 'quiz'; return renderQuestion(); }
    if (ds.sort) return onSort(ds.sort);
    if (ds.opt !== undefined) return onOpt(+ds.opt);
    if (ds.step !== undefined) return onStep(+ds.step);
    if (ds.pack) return onPack(ds.pack);
    if (ds.qnext) return nextQuestion();
    if (ds.again) return startLesson(S.lesson.id);
    // keypad
    if (ds.key !== undefined) {
      if (S.view === 'addr') return addrDigit(ds.key);
      if (S.view === 'phone') return phoneDigit(ds.key);
      if (S.view === 'call') return callKey(ds.key);
      return;
    }
    if (ds.hint) { if (S.view === 'addr') return addrHint(); if (S.view === 'phone') return phoneHint(); return; }
    if (ds.addrStart) { sfx('click'); S.addr = { steps: addrSteps(), i: 0, typed: '', mistakes: 0, hints: 0, msg: '' }; return renderAddr(); }
    if (ds.word !== undefined) return addrWord(+ds.word);
    if (ds.ph !== undefined) { S.phIdx = +ds.ph; S.ph = null; sfx('click'); return renderPhone(); }
    if (ds.phStart) { sfx('click'); S.ph = { copy: ds.phStart === 'copy', typed: '', mistakes: 0, hints: 0, msg: '' }; return renderPhone(); }
    // pretend phone
    if (ds.callgo) { if (E.dial911(S.call.typed) === 'ok') { S.call.phase = 'talk'; sfx('click'); renderCall(); } return; }
    if (ds.reply) return callReply(ds.reply);
    if (ds.callend) return callEnd();
    if (ds.callAgain) { S.call = null; sfx('click'); return renderCall(); }
    // kit and drills
    if (ds.kit) return toggleKit(ds.kit);
    if (ds.drill) { sfx('click'); return startDrill(ds.drill); }
    if (ds.drillNext) { stopTimer(); S.drill.i++; S.drill.left = 0; S.drill.held = false; sfx('click'); return renderDrill(); }
    if (ds.drillRestart) { S.drill = { id: S.drill.id, i: 0, left: 0, held: false, done: false }; return renderDrill(); }
    if (ds.drillCheck) return drillCheck();
    if (ds.hold) return startHold();
    if (ds.beep) { beep(); return; }
    // parents
    if (ds.homeSave) return homeSave();
    if (ds.homeClear) return homeClear();
  }

  function init() {
    if (typeof CloudSync !== 'undefined' && CloudSync.online) {
      try {
        var p = CloudSync.pull(key());
        if (p && typeof p.then === 'function') p.then(function(changed) { if (changed) { d = load(); if (S.view === 'home') draw(); } });
      } catch (e) {}
    }
    // The household details arrive with every page's household pull.
    window.addEventListener('zs:household-synced', function() {
      home = loadHome();
      if (S.view === 'home' || (S.view === 'addr' && !S.addr) || (S.view === 'phone' && !S.ph)) draw();
    });
    root().addEventListener('click', onClick);
    window.addEventListener('pagehide', lock);
    document.addEventListener('visibilitychange', function() {
      if (document.hidden) { stopTimer(); if (S.view === 'parents') { lock(); go('home'); } }
      else if (S.view === 'drill') renderDrill();   // a paused count shows "Keep counting"
    });
    renderHome();
  }

  window.SeguroUI = { state: S, go: go, reload: function() { d = load(); home = loadHome(); draw(); } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
