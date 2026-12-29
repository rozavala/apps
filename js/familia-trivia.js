/* ================================================================
   ¿CUÁNTO SABES DE LA FAMILIA? — the quiz's page (js/familia-trivia.js)

   zavalaguzman.com/trivia.html, a catalog app of the family site (an admin
   turns it on in the hub's settings). The server makes the questions from
   Recuerdos and the family tree and keeps the right answers
   (vps/family-trivia.js, js/familia-trivia-engine.js): this page gets a
   question's options and learns which one is right when it answers.

   Screens:
     the start   "Jugar" (10 questions, one phone) or "En la mesa" (big
                 type, two to four teams take turns on one screen: a TV or an
                 iPad); "Normal" or "Para niños" (three options, close family,
                 more pictures); the kinds of question to play (how many each
                 can make now); the person's own best on this device
     a question  its picture, clip, voice or words, and big options
     the answer  the right one, the moment's clip, "Ver en Recuerdos",
                 "Ver en el Árbol", "Corregir un dato" (a note to the admins,
                 the same as Recuerdos' own: POST /api/family/recuerdos/suggestions)
     the end     the score (the table's teams), "Jugar otra vez"
   The round in play is kept in this tab (sessionStorage), so it goes on
   after following a link to Recuerdos and coming back. Back leaves a round
   (and the correction sheet) as in the other family pages. Scores stay on
   this device (localStorage), never sent: no ranking of family members.
   Spanish first, English with one tap (saved with the person). Everything
   from the server is drawn through esc().
   ================================================================ */
(function () {
  'use strict';

  var root = document.getElementById('ft-root');
  if (!root) return;
  var FT = window.FamiliaTrivia;
  var BASE = '/api/family/trivia';

  var S = {
    me: null, info: null, err: null, loading: true, busy: false, msg: null,
    mode: 'jugar', level: 'normal', kinds: null, teams: ['', ''],
    game: null,        // { mode, level, kinds, qs: [question], i, answers: { id: result }, score, done, table }
    fix: null          // the correction sheet: { text, busy, sent, err }
  };

  // ---------------------------------------------------------------
  // Words
  // ---------------------------------------------------------------
  function lang() { return (S.me && S.me.lang) || 'es'; }
  function T(es, en) { var l = lang(); return l === 'en' ? en : l === 'both' ? es + ' · ' + en : es; }
  function L(o) { if (!o) return ''; if (typeof o === 'string') return o; return T(o.es || '', o.en == null ? o.es || '' : o.en); }
  function esc(s) { return typeof escHtml === 'function' ? escHtml(s == null ? '' : s) : String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function kindName(k) { var w = FT.KIND_WORDS[k]; return w ? T(w.es, w.en) : k; }
  // only the site's own files (a picture, a clip): never anything from elsewhere
  function own(u) { return typeof u === 'string' && /^\/api\/family\/[A-Za-z0-9/_.\-]+(\?[A-Za-z0-9=&_.\-]*)?$/.test(u) ? u : ''; }
  function ownLink(u) { return typeof u === 'string' && /^(recuerdos|arbol-familiar)\.html[?#][A-Za-z0-9=&_.:%\-]+$/.test(u) ? u : ''; }

  var ICON = {
    back: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M15 5l-7 7 7 7"/></svg>',
    ok: '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    no: '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    play: '<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false"><path d="M7 4.5v15l13-7.5z"/></svg>',
    edit: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/></svg>'
  };
  // the start's picture: three cards with a question mark, in the family's colours
  var ART = '<svg class="ft-art" width="120" height="92" viewBox="0 0 120 92" aria-hidden="true" focusable="false">' +
    '<rect x="8" y="16" width="44" height="58" rx="8" fill="#E9DFCC" transform="rotate(-10 30 45)"/>' +
    '<rect x="68" y="16" width="44" height="58" rx="8" fill="#C9DCC2" transform="rotate(10 90 45)"/>' +
    '<rect x="36" y="8" width="48" height="66" rx="9" fill="#2C6B41"/>' +
    '<text x="60" y="56" text-anchor="middle" font-family="Baloo 2, Nunito, sans-serif" font-weight="800" font-size="40" fill="#fff">?</text></svg>';

  function api(method, url, body) {
    var o = { method: method, credentials: 'same-origin', headers: {} };
    if (body !== undefined) { o.headers['Content-Type'] = 'application/json'; o.body = JSON.stringify(body); }
    return fetch(url, o).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (d) {
        if (!res.ok) { var e = new Error((d && d.error) || ('http ' + res.status)); e.status = res.status; e.code = d && d.code; throw e; }
        return d;
      });
    });
  }

  // ---------------------------------------------------------------
  // This tab's round, this device's choices
  // ---------------------------------------------------------------
  var ROUND_KEY = null;
  function keepRound() { try { if (S.game) sessionStorage.setItem(ROUND_KEY, JSON.stringify(S.game)); else sessionStorage.removeItem(ROUND_KEY); } catch (e) {} }
  function readRound() {
    try {
      var g = JSON.parse(sessionStorage.getItem(ROUND_KEY) || 'null');
      if (g && Array.isArray(g.qs) && g.qs.length && typeof g.i === 'number' && g.answers && typeof g.answers === 'object') return g;
    } catch (e) {}
    return null;
  }
  function loadPrefs() {
    var p = FT.readPrefs(localStorage, S.me.id);
    if (p.mode === 'jugar' || p.mode === 'mesa') S.mode = p.mode;
    if (FT.LEVELS.indexOf(p.level) >= 0) S.level = p.level;
    if (Array.isArray(p.kinds)) S.kinds = p.kinds.filter(function (k) { return FT.KINDS.indexOf(k) >= 0; });
    if (Array.isArray(p.teams) && p.teams.length >= 2) S.teams = p.teams.slice(0, 4).map(function (t) { return String(t || '').slice(0, 24); });
  }
  function savePrefs() { FT.savePrefs(localStorage, S.me.id, { mode: S.mode, level: S.level, kinds: S.kinds, teams: S.teams }); }

  // ---------------------------------------------------------------
  // Drawing
  // ---------------------------------------------------------------
  function top(inRound) {
    var l = lang();
    return '<header class="fam-top">' +
      (inRound ? '<button type="button" class="ft-back" data-act="leave">' + ICON.back + '<span>' + esc(T('Salir', 'Leave')) + '</span></button>'
        : '<a class="ft-back" href="/">' + ICON.back + '<span>' + esc(T('Familia', 'Family')) + '</span></a>') +
      '<div class="fam-lang" role="group" aria-label="' + esc(T('Idioma', 'Language')) + '">' +
      '<button type="button" data-act="lang" data-lang="es" aria-pressed="' + (l !== 'en') + '">ES</button>' +
      '<button type="button" data-act="lang" data-lang="en" aria-pressed="' + (l === 'en') + '">EN</button></div></header>';
  }
  function msgHtml() {
    if (!S.msg) return '';
    return '<p class="fam-msg ft-msg ' + (S.msg.err ? 'err' : 'ok') + '" role="' + (S.msg.err ? 'alert' : 'status') + '">' + esc(S.msg.text) + '</p>';
  }
  function countOf(k) {
    var hit = S.info && S.info.kinds.filter(function (x) { return x.id === k; })[0];
    return hit ? hit.n : 0;
  }
  function chosenKinds() {
    var all = FT.KINDS.filter(function (k) { return countOf(k) > 0; });
    var picked = (S.kinds || all).filter(function (k) { return all.indexOf(k) >= 0; });
    return picked.length ? picked : all;
  }

  function startHtml() {
    var h = top(false);
    h += '<section class="fam-hello ft-hello">' + ART + '<h1>' + esc(T('¿Cuánto sabes de la familia?', 'How well do you know the family?')) + '</h1>' +
      '<p>' + esc(T('Preguntas hechas con los recuerdos y el árbol de la familia: años, lugares, quién estaba, quién lo dijo y qué son entre ellos.', 'Questions made from the family\'s memories and tree: years, places, who was there, who said it and how they are related.')) + '</p></section>';
    if (S.err) {
      return h + '<p class="fam-msg err" role="alert">' + esc(T('No se pudo cargar la trivia.', 'The quiz could not be loaded.')) + '</p>' +
        '<p><button type="button" class="fam-btn" data-act="reload">' + esc(T('Intentar otra vez', 'Try again')) + '</button></p>';
    }
    if (S.loading || !S.info) return h + '<p class="fam-loading">' + esc(T('Preparando preguntas…', 'Getting questions ready…')) + '</p>';
    var total = FT.KINDS.reduce(function (a, k) { return a + countOf(k); }, 0);
    var paused = readRound();
    if (paused && !paused.done) {
      h += '<section class="ft-card ft-resume"><p>' + esc(T('Tienes una partida a medias: pregunta ' + (paused.i + 1) + ' de ' + paused.qs.length + '.', 'You have a game half played: question ' + (paused.i + 1) + ' of ' + paused.qs.length + '.')) + '</p>' +
        '<div class="fam-row"><button type="button" class="fam-btn" data-act="resume">' + esc(T('Seguir la partida', 'Go on playing')) + '</button>' +
        '<button type="button" class="fam-btn ghost" data-act="drop">' + esc(T('Empezar otra', 'Start a new one')) + '</button></div></section>';
    }
    if (!total) {
      return h + '<p class="fam-empty ft-empty">' + esc(!S.info.recuerdos
        ? T('La trivia se hace con los Recuerdos de la familia, y todavía no están abiertos.', 'The quiz is made from the family\'s Recuerdos, which are not open yet.')
        : T('Todavía no hay datos seguros para hacer preguntas. Cuando haya más recuerdos con fecha, lugar y personas, aparecerán aquí.', 'There are no sure details to ask about yet. When more memories have a date, a place and people, questions will show up here.')) + '</p>';
    }
    h += '<section class="ft-card"><h2 class="ft-h2">' + esc(T('¿Cómo juegan?', 'How are you playing?')) + '</h2>' +
      '<div class="fam-seg ft-seg" role="group" aria-label="' + esc(T('Modo', 'Mode')) + '">' +
      '<button type="button" data-act="mode" data-v="jugar" aria-pressed="' + (S.mode === 'jugar') + '">' + esc(T('Jugar', 'Play')) + '</button>' +
      '<button type="button" data-act="mode" data-v="mesa" aria-pressed="' + (S.mode === 'mesa') + '">' + esc(T('En la mesa', 'At the table')) + '</button></div>' +
      '<p class="fam-note">' + esc(S.mode === 'mesa'
        ? T('Para la tele o un iPad: letra grande, los equipos se turnan y la pantalla lleva los puntos.', 'For the TV or an iPad: big type, teams take turns and the screen keeps the score.')
        : T('Diez preguntas, en tu teléfono.', 'Ten questions, on your phone.')) + '</p>';
    if (S.mode === 'mesa') {
      h += '<div class="ft-teams">';
      S.teams.forEach(function (t, i) {
        h += '<label class="ft-team"><span>' + esc(T('Equipo ', 'Team ') + (i + 1)) + '</span><input class="fam-input" type="text" maxlength="24" autocomplete="off" data-team="' + i + '" value="' + esc(t) + '" placeholder="' + esc(T('Equipo ', 'Team ') + (i + 1)) + '"></label>';
      });
      h += '<div class="fam-row">' + (S.teams.length < 4 ? '<button type="button" class="fam-btn ghost small" data-act="addteam">' + esc(T('Otro equipo', 'Another team')) + '</button>' : '') +
        (S.teams.length > 2 ? '<button type="button" class="fam-btn ghost small" data-act="delteam">' + esc(T('Un equipo menos', 'One team fewer')) + '</button>' : '') + '</div></div>';
    }
    h += '<h2 class="ft-h2">' + esc(T('¿Para quién?', 'Who is playing?')) + '</h2>' +
      '<div class="fam-seg ft-seg" role="group" aria-label="' + esc(T('Nivel', 'Level')) + '">' +
      '<button type="button" data-act="level" data-v="normal" aria-pressed="' + (S.level === 'normal') + '">' + esc(T('Normal', 'Grown-ups')) + '</button>' +
      '<button type="button" data-act="level" data-v="peques" aria-pressed="' + (S.level === 'peques') + '">' + esc(T('Para niños', 'For kids')) + '</button></div>' +
      (S.level === 'peques' ? '<p class="fam-note">' + esc(T('Tres opciones, la familia más cercana y más fotos.', 'Three options, the closest family and more pictures.')) + '</p>' : '');
    var picked = chosenKinds();
    h += '<h2 class="ft-h2">' + esc(T('Preguntas', 'Questions')) + '</h2><div class="ft-kinds" role="group" aria-label="' + esc(T('Tipos de pregunta', 'Kinds of question')) + '">';
    FT.KINDS.forEach(function (k) {
      var n = countOf(k);
      h += '<button type="button" class="ft-kind" data-act="kind" data-v="' + k + '" aria-pressed="' + (n > 0 && picked.indexOf(k) >= 0) + '"' + (n ? '' : ' disabled') + '>' +
        '<span class="ft-kname">' + esc(kindName(k)) + '</span><span class="ft-kn">' + esc(n ? T(n + (n === 1 ? ' pregunta' : ' preguntas'), n + (n === 1 ? ' question' : ' questions')) : T('Aún no hay', 'None yet')) + '</span></button>';
    });
    h += '</div>';
    var best = S.mode === 'jugar' ? FT.readBest(localStorage, S.me.id, S.level) : null;
    if (best) h += '<p class="ft-best">' + esc(T('Tu mejor puntaje: ' + best.score + ' de ' + best.n, 'Your best score: ' + best.score + ' of ' + best.n)) + '</p>';
    h += msgHtml() + '<p class="ft-go"><button type="button" class="fam-btn ft-big" data-act="start"' + (S.busy ? ' disabled' : '') + '>' + ICON.play + '<span>' + esc(S.busy ? T('Preparando…', 'Getting ready…') : T('Empezar', 'Start')) + '</span></button></p></section>';
    return h;
  }

  function tableHtml(g) {
    if (!g.table) return '';
    var h = '<ol class="ft-score" aria-label="' + esc(T('Puntos', 'Score')) + '">';
    g.table.teams.forEach(function (t, i) {
      var now = !g.done && i === g.table.turn;
      h += '<li class="' + (now ? 'now' : '') + '"' + (now ? ' aria-current="true"' : '') + '><span class="ft-tname">' + esc(t.name) + '</span><b>' + t.score + '</b></li>';
    });
    return h + '</ol>';
  }

  function mediaHtml(q, answered) {
    var m = q.media || {}, h = '';
    var poster = own(m.poster), clip = own(m.clip);
    if (q.kind === 'dicho' && m.sound) {
      var src = own(m.sound.audio) || own(m.sound.clip);
      if (src) {
        var t0 = Number(m.sound.t0) || 0, t1 = Number(m.sound.t1) || 0;
        var frag = !own(m.sound.audio) && t1 > t0 ? '#t=' + t0 + ',' + t1 : '';
        h += '<div class="ft-sound"><p class="ft-shint">' + esc(T('Escucha la voz:', 'Listen to the voice:')) + '</p><audio controls preload="none" src="' + esc(src + frag) + '"></audio></div>';
      }
    } else if (clip && (q.kind !== 'anio' || answered)) {
      h += '<video class="ft-media" controls playsinline preload="none"' + (poster ? ' poster="' + esc(poster) + '"' : '') + ' src="' + esc(clip) + '"></video>';
    } else if (poster) {
      h += '<img class="ft-media" src="' + esc(poster) + '" alt="' + esc(T('Una imagen del recuerdo', 'A picture of the memory')) + '">';
    }
    return h;
  }
  function contextHtml(q) {
    var c = q.context || {}, bits = [];
    if (c.title) bits.push('<b>' + esc(c.title) + '</b>');
    if (c.date) bits.push(esc(L(c.date)));
    if (c.place) bits.push(esc(c.place));
    return bits.length ? '<p class="ft-ctx">' + bits.join(' · ') + '</p>' : '';
  }

  function questionHtml() {
    var g = S.game, q = g.qs[g.i], res = g.answers[q.id];
    var h = top(true);
    h += '<div class="ft-bar"><span class="ft-step">' + esc(T('Pregunta ' + (g.i + 1) + ' de ' + g.qs.length, 'Question ' + (g.i + 1) + ' of ' + g.qs.length)) + '</span>' +
      (g.table ? '' : '<span class="ft-pts">' + esc(T(g.score + (g.score === 1 ? ' punto' : ' puntos'), g.score + (g.score === 1 ? ' point' : ' points'))) + '</span>') + '</div>';
    if (g.table) {
      h += tableHtml(g);
      if (!res) h += '<p class="ft-turn">' + esc(T('Responde: ', 'Answering: ') + g.table.teams[g.table.turn].name) + '</p>';
    }
    h += '<section class="ft-q" aria-labelledby="ft-qh"><p class="ft-kindtag">' + esc(kindName(q.kind)) + '</p>' +
      '<h1 class="ft-qh" id="ft-qh" tabindex="-1">' + esc(L(q.prompt)) + '</h1>';
    if (q.hint && !res) h += '<p class="ft-hint">' + esc(L(q.hint)) + '</p>';
    // once answered, the moment's own clip comes with the answer (below), so not twice
    var shown = res && res.memory && (own(res.memory.clip) || own(res.memory.cover));
    if (!shown) h += mediaHtml(q, !!res);
    if (q.quote) h += '<blockquote class="ft-quote">«' + esc(q.quote) + '»</blockquote>';
    h += contextHtml(q);
    h += '<div class="ft-opts' + (q.options.length === 3 ? ' three' : '') + '" role="group" aria-label="' + esc(T('Opciones', 'Options')) + '">';
    q.options.forEach(function (o) {
      var cls = 'ft-opt', mark = '';
      if (res) {
        if (o.id === res.right) { cls += ' right'; mark = ICON.ok; }
        else if (o.id === res.choice) { cls += ' wrong'; mark = ICON.no; }
        else cls += ' dim';
      }
      h += '<button type="button" class="' + cls + '" data-act="pick" data-v="' + esc(o.id) + '"' + (res || S.busy ? ' disabled' : '') + '>' +
        '<span>' + esc(L(o.label)) + '</span>' + mark + (res && o.id === res.choice ? '<span class="fam-sr">' + esc(T(' (tu respuesta)', ' (your answer)')) + '</span>' : '') + '</button>';
    });
    h += '</div>' + msgHtml();
    if (res) h += revealHtml(q, res);
    return h + '</section>';
  }

  function revealHtml(q, res) {
    var g = S.game;
    var h = '<section class="ft-reveal ' + (res.correct ? 'ok' : 'no') + '" aria-live="polite"><h2 class="ft-verdict" id="ft-verdict" tabindex="-1">' +
      esc(res.correct ? T('¡Bien!', 'Right!') : T('Era: ', 'It was: ') + L(res.label)) + '</h2>';
    if (res.say) h += '<p class="ft-say">' + esc(L(res.say)) + '</p>';
    var m = res.memory;
    if (m) {
      var clip = own(m.clip), cover = own(m.cover);
      h += '<div class="ft-mem">';
      if (clip) h += '<video class="ft-media" controls playsinline preload="metadata"' + (cover ? ' poster="' + esc(cover) + '"' : '') + ' src="' + esc(clip + (m.start ? '#t=' + Number(m.start) : '')) + '"></video>';
      else if (cover) h += '<img class="ft-media" src="' + esc(cover) + '" alt="">';
      h += '<p class="ft-mtitle"><b>' + esc(m.title || '') + '</b>' + (m.date ? ' · ' + esc(L(m.date)) : '') + (m.place ? ' · ' + esc(m.place) : '') + '</p></div>';
    }
    var links = res.links || {}, rec = ownLink(links.recuerdos), tree = ownLink(links.arbol);
    h += '<div class="fam-row ft-links">';
    if (rec) h += '<a class="fam-btn ghost small" href="' + esc(rec) + '">' + esc(T('Ver en Recuerdos', 'See in Recuerdos')) + '</a>';
    if (tree) h += '<a class="fam-btn ghost small" href="' + esc(tree) + '">' + esc(T('Ver en el Árbol', 'See in the tree')) + '</a>';
    if (m && m.id) h += '<button type="button" class="fam-btn ghost small" data-act="fix">' + ICON.edit + '<span>' + esc(T('Corregir un dato', 'Correct a detail')) + '</span></button>';
    h += '</div>';
    var last = g.i >= g.qs.length - 1;
    h += '<p class="ft-go"><button type="button" class="fam-btn ft-big" data-act="next">' + esc(last ? T('Ver el resultado', 'See the result') : T('Siguiente', 'Next')) + '</button></p></section>';
    return h;
  }

  function endHtml() {
    var g = S.game, n = g.qs.length;
    var h = top(false) + '<section class="ft-card ft-end"><h1 class="ft-qh" id="ft-endh" tabindex="-1">';
    if (g.table) {
      var w = FT.winners(g.table);
      h += esc(w.length > 1 ? T('¡Empate!', 'A tie!') : T('¡Ganó ' + w[0].name + '!', w[0].name + ' won!')) + '</h1>' + tableHtml(g);
    } else {
      h += esc(T('Acertaste ' + g.score + ' de ' + n, 'You got ' + g.score + ' of ' + n)) + '</h1>';
      h += '<p class="ft-say">' + esc(g.score === n ? T('¡Todas! Sabes mucho de la familia.', 'All of them! You know the family well.')
        : g.score * 2 >= n ? T('¡Muy bien! Cada respuesta trae un recuerdo.', 'Well done! Every answer brings back a memory.')
          : T('¡Ahora sabes un poco más de la familia!', 'Now you know the family a little better!')) + '</p>';
      if (g.record) h += '<p class="ft-best rec">' + esc(T('¡Es tu mejor puntaje!', 'That is your best score!')) + '</p>';
      else if (g.best) h += '<p class="ft-best">' + esc(T('Tu mejor puntaje: ' + g.best.score + ' de ' + g.best.n, 'Your best score: ' + g.best.score + ' of ' + g.best.n)) + '</p>';
    }
    h += '<div class="fam-row ft-endacts"><button type="button" class="fam-btn ft-big" data-act="again">' + esc(T('Jugar otra vez', 'Play again')) + '</button>' +
      '<button type="button" class="fam-btn ghost" data-act="home">' + esc(T('Cambiar preguntas', 'Change the questions')) + '</button></div></section>';
    return h;
  }

  function render(focus) {
    var g = S.game;
    root.classList.toggle('ft-mesa', !!(g && g.mode === 'mesa') || (!g && S.mode === 'mesa'));
    root.classList.toggle('ft-kids', !!(g ? g.level === 'peques' : S.level === 'peques'));
    root.innerHTML = !g ? startHtml() : g.done ? endHtml() : questionHtml();
    if (focus) { var el = root.querySelector(focus); if (el) el.focus(); }
  }

  // ---------------------------------------------------------------
  // Playing
  // ---------------------------------------------------------------
  function loadInfo() {
    S.loading = true; S.err = null; render();
    return api('GET', BASE + '?nivel=' + S.level).then(function (d) {
      S.info = d; S.loading = false; render();
    }, function () { S.loading = false; S.err = 1; render(); });
  }
  function start() {
    if (S.busy) return;
    var kinds = chosenKinds();
    if (!kinds.length) return;
    S.busy = true; S.msg = null; render();
    var n = S.mode === 'mesa' ? Math.max(10, Math.min(30, S.teams.length * 5)) : 10;
    api('GET', BASE + '/ronda?tipos=' + kinds.join(',') + '&nivel=' + S.level + '&n=' + n).then(function (d) {
      S.busy = false;
      if (!d.questions || !d.questions.length) { S.msg = { err: 1, text: T('No salieron preguntas. Prueba con otros tipos.', 'No questions came out. Try other kinds.') }; render(); return; }
      S.game = { mode: S.mode, level: S.level, kinds: kinds, qs: d.questions, i: 0, answers: {}, score: 0, done: false, table: S.mode === 'mesa' ? FT.newTable(S.teams) : null };
      keepRound();
      history.pushState({ ft: 'round' }, '', location.pathname + location.search + '#jugando');
      render('#ft-qh');
    }, function (e) {
      S.busy = false;
      S.msg = { err: 1, text: e && e.code === 'limit' ? T('Muchas partidas seguidas: espera un minuto.', 'Many games in a row: wait a minute.') : T('No se pudieron traer las preguntas. Inténtalo otra vez.', 'The questions could not be fetched. Try again.') };
      render();
    });
  }
  function pick(choice) {
    var g = S.game, q = g && g.qs[g.i];
    if (!q || g.answers[q.id] || S.busy) return;
    S.busy = true; S.msg = null;
    api('GET', BASE + '/respuesta?q=' + encodeURIComponent(q.id) + '&r=' + encodeURIComponent(choice)).then(function (d) {
      S.busy = false;
      d.choice = choice;
      g.answers[q.id] = d;
      if (g.table) g.table = FT.scoreTable(g.table, !!d.correct);
      else if (d.correct) g.score++;
      keepRound();
      render('#ft-verdict');
    }, function (e) {
      S.busy = false;
      if (e && e.status === 410) {
        // the family's data changed under this question: it leaves the round, nobody loses a point
        g.qs.splice(g.i, 1);
        S.msg = { text: T('Esa pregunta ya no se puede hacer (cambiaron los datos). Vamos con otra.', 'That question cannot be asked any more (the details changed). On to another.') };
        if (g.i >= g.qs.length) return finish();
        keepRound(); render('#ft-qh'); return;
      }
      S.msg = { err: 1, text: T('No se pudo revisar la respuesta. Inténtalo otra vez.', 'The answer could not be checked. Try again.') };
      render();
    });
  }
  function next() {
    var g = S.game;
    if (!g) return;
    S.msg = null;
    if (g.i >= g.qs.length - 1) return finish();
    g.i++; keepRound(); render('#ft-qh');
    window.scrollTo(0, 0);
  }
  function finish() {
    var g = S.game;
    g.done = true;
    if (!g.table && g.qs.length) {
      var b = FT.saveBest(localStorage, S.me.id, g.level, g.score, g.qs.length);
      g.best = b.best; g.record = b.record;
    }
    keepRound(); render('#ft-endh'); window.scrollTo(0, 0);
  }
  function toStart() {
    if (S.game && S.game.done) { S.game = null; keepRound(); }
    S.game = null; S.msg = null;
    render();
    if (!S.info && !S.loading) loadInfo();
  }

  // ---------------------------------------------------------------
  // "Corregir un dato": a note to the admins about the moment (Recuerdos' own suggestions)
  // ---------------------------------------------------------------
  var sheet = null;
  function sheetEl() {
    if (sheet) return sheet;
    sheet = document.createElement('dialog');
    sheet.className = 'ft-sheet';
    sheet.setAttribute('aria-labelledby', 'ft-fixh');
    document.body.appendChild(sheet);
    sheet.addEventListener('cancel', function (ev) { ev.preventDefault(); closeFix(); });
    sheet.addEventListener('click', function (ev) {
      if (ev.target === sheet) return closeFix();
      var el = ev.target.closest ? ev.target.closest('[data-act]') : null;
      if (!el) return;
      var a = el.getAttribute('data-act');
      if (a === 'fixclose') closeFix();
      else if (a === 'fixsend') sendFix();
    });
    sheet.addEventListener('input', function (ev) {
      if (!ev.target || ev.target.id !== 'ft-fixt' || !S.fix) return;
      S.fix.text = ev.target.value;
      if (S.fix.err) { S.fix.err = null; var e = sheet.querySelector('.fam-msg.err'); if (e) e.remove(); }
    });
    return sheet;
  }
  function fixHtml() {
    var F = S.fix, g = S.game, q = g.qs[g.i], res = g.answers[q.id];
    var h = '<div class="ft-sbox"><h2 class="ft-h2" id="ft-fixh" tabindex="-1">' + esc(T('Corregir un dato', 'Correct a detail')) + '</h2>';
    if (F.sent) {
      return h + '<p class="fam-msg ok ft-thanks" role="status" tabindex="-1">' + esc(T('¡Gracias! Lo verá un administrador de la familia.', 'Thank you! A family admin will look at it.')) + '</p>' +
        '<p><button type="button" class="fam-btn" data-act="fixclose">' + esc(T('Cerrar', 'Close')) + '</button></p></div>';
    }
    h += '<p class="fam-note">' + esc(T('Sobre: ', 'About: ') + (res.memory.title || '')) + '</p>' +
      '<label class="ft-lbl" for="ft-fixt">' + esc(T('¿Qué está mal en esta pregunta o en su respuesta?', 'What is wrong in this question or its answer?')) + '</label>' +
      '<textarea id="ft-fixt" class="fam-input ft-fixt" maxlength="280" rows="4">' + esc(F.text) + '</textarea>' +
      (F.err ? '<p class="fam-msg err" role="alert">' + esc(F.err) + '</p>' : '') +
      '<div class="fam-row"><button type="button" class="fam-btn" data-act="fixsend"' + (F.busy ? ' disabled' : '') + '>' + esc(F.busy ? T('Enviando…', 'Sending…') : T('Enviar', 'Send')) + '</button>' +
      '<button type="button" class="fam-btn ghost" data-act="fixclose">' + esc(T('Cancelar', 'Cancel')) + '</button></div></div>';
    return h;
  }
  function renderFix(focus) { var d = sheetEl(); d.innerHTML = fixHtml(); var el = focus && d.querySelector(focus); if (el) el.focus(); }
  function openFix() {
    var g = S.game, q = g && g.qs[g.i], res = q && g.answers[q.id];
    if (!res || !res.memory) return;
    S.fix = { text: '', busy: false, sent: false, err: null, memory: res.memory.id, q: q };
    var d = sheetEl();
    renderFix();
    if (!d.open) { if (typeof d.showModal === 'function') d.showModal(); else d.setAttribute('open', ''); }
    history.pushState({ ft: 'fix' }, '', location.pathname + location.search + '#corregir');
    var t = d.querySelector('#ft-fixt'); if (t) t.focus();
  }
  function hideFix() {
    S.fix = null;
    if (sheet && sheet.open) { if (typeof sheet.close === 'function') sheet.close(); else sheet.removeAttribute('open'); }
    if (sheet) sheet.innerHTML = '';
    var b = root.querySelector('[data-act="fix"]'); if (b) b.focus();
  }
  function closeFix() { if (history.state && history.state.ft === 'fix') history.back(); else hideFix(); }
  function sendFix() {
    var F = S.fix;
    if (!F || F.busy) return;
    var t = String(F.text || '').trim();
    if (!t) { F.err = T('Escribe qué hay que corregir.', 'Write what should be corrected.'); renderFix('#ft-fixt'); return; }
    // the admin sees where it came from: the quiz, and the kind of question
    var text = ('Trivia (' + FT.KIND_WORDS[F.q.kind].es + '): ' + t).slice(0, 300);
    F.busy = true; F.err = null; renderFix();
    api('POST', '/api/family/recuerdos/suggestions', { memory: F.memory, kind: 'note', text: text }).then(function () {
      F.busy = false; F.sent = true; renderFix('.ft-thanks');
    }, function (e) {
      F.busy = false;
      F.err = e && e.code === 'limit' ? T('Ya enviaste muchas sugerencias hoy. ¡Gracias! Puedes seguir mañana.', 'You have sent many suggestions today. Thank you! You can go on tomorrow.')
        : T('No se pudo enviar. Inténtalo otra vez.', 'It could not be sent. Try again.');
      renderFix('#ft-fixt');
    });
  }

  // ---------------------------------------------------------------
  // Taps, keys, Back
  // ---------------------------------------------------------------
  function setLang(l) {
    if (!S.me || (l !== 'es' && l !== 'en') || S.me.lang === l) return;
    S.me.lang = l;
    render('[data-act="lang"][data-lang="' + l + '"]');
    if (S.fix) renderFix();
    api('PUT', '/api/me', { lang: l }).then(function () {}, function () {});
  }
  root.addEventListener('click', function (ev) {
    var el = ev.target.closest ? ev.target.closest('[data-act]') : null;
    if (!el || !root.contains(el) || el.disabled) return;
    var a = el.getAttribute('data-act'), v = el.getAttribute('data-v');
    if (a === 'lang') return setLang(el.getAttribute('data-lang'));
    if (a === 'reload') return loadInfo();
    if (a === 'mode' && (v === 'jugar' || v === 'mesa')) { S.mode = v; savePrefs(); render('[data-act="mode"][data-v="' + v + '"]'); return; }
    if (a === 'level' && FT.LEVELS.indexOf(v) >= 0 && v !== S.level) { S.level = v; savePrefs(); S.info = null; loadInfo().then(function () { var b = root.querySelector('[data-act="level"][data-v="' + v + '"]'); if (b) b.focus(); }); return; }
    if (a === 'kind' && FT.KINDS.indexOf(v) >= 0) {
      var cur = chosenKinds(), i = cur.indexOf(v);
      if (i >= 0) { if (cur.length > 1) cur.splice(i, 1); } else cur.push(v);
      S.kinds = FT.KINDS.filter(function (k) { return cur.indexOf(k) >= 0; });
      savePrefs(); render('[data-act="kind"][data-v="' + v + '"]'); return;
    }
    if (a === 'addteam' && S.teams.length < 4) { S.teams.push(''); savePrefs(); render('[data-team="' + (S.teams.length - 1) + '"]'); return; }
    if (a === 'delteam' && S.teams.length > 2) { S.teams.pop(); savePrefs(); render('[data-act="addteam"]'); return; }
    if (a === 'start') return start();
    if (a === 'resume') {
      S.game = readRound();
      if (!S.game) return render();
      history.pushState({ ft: 'round' }, '', location.pathname + location.search + '#jugando');
      render('#ft-qh'); return;
    }
    if (a === 'drop') { S.game = null; keepRound(); render('[data-act="start"]'); return; }
    if (a === 'pick') return pick(v);
    if (a === 'next') return next();
    if (a === 'fix') return openFix();
    if (a === 'leave') { if (history.state && history.state.ft === 'round') history.back(); else toStart(); return; }
    if (a === 'again') { S.game = null; keepRound(); history.replaceState(null, '', location.pathname + location.search); return start(); }
    if (a === 'home') { S.game = null; keepRound(); history.replaceState(null, '', location.pathname + location.search); render('[data-act="start"]'); return; }
  });
  root.addEventListener('input', function (ev) {
    var t = ev.target, i = t && t.getAttribute ? t.getAttribute('data-team') : null;
    if (i === null || !S.teams[+i] && S.teams[+i] !== '') return;
    S.teams[+i] = String(t.value).slice(0, 24); savePrefs();
  });
  window.addEventListener('popstate', function () {
    var st = history.state && history.state.ft;
    if (S.fix && st !== 'fix') hideFix();
    if (st === 'round') {
      if (!S.game) { S.game = readRound(); if (S.game) render('#ft-qh'); }
      return;
    }
    if (st !== 'fix' && S.game) {
      // out of a round: kept in this tab, "Seguir la partida" brings it back
      var done = S.game.done;
      S.game = null;
      if (done) keepRound();
      render(); if (!S.info && !S.loading) loadInfo();
    }
  });

  function elsewhere() {
    root.innerHTML = '<section class="fam-hello"><h1>¿Cuánto sabes de la familia?</h1>' +
      '<p>Esta página es parte del sitio de la familia en zavalaguzman.com. · This page belongs to the family site at zavalaguzman.com.</p>' +
      '<a class="fam-btn" href="index.html">Ir a las apps · Go to the apps</a></section>';
  }

  // ---------------------------------------------------------------
  // Start
  // ---------------------------------------------------------------
  if (typeof zsFamilySite !== 'function' || !zsFamilySite() || !FT) { elsewhere(); return; }
  var me = typeof zsFamilyMe === 'function' ? zsFamilyMe() : null;
  if (!me) { S.err = 1; S.loading = false; render(); return; }
  S.me = { id: me.id, name: me.name, lang: me.lang || 'es' };
  ROUND_KEY = FT.bestKey(me.id) + '_ronda';
  loadPrefs();
  // back from a link (Recuerdos, the tree) into a round in play: it goes on where it was
  var kept = readRound();
  if (kept && !kept.done && (location.hash === '#jugando' || (history.state && history.state.ft === 'round'))) {
    S.game = kept;
    if (!history.state || history.state.ft !== 'round') history.replaceState({ ft: 'round' }, '', location.pathname + location.search + '#jugando');
    render('#ft-qh');
    // the start's counts, for when the round is left
    api('GET', BASE + '?nivel=' + S.level).then(function (d) { S.info = d; S.loading = false; if (!S.game) render(); }, function () { S.loading = false; S.err = 1; if (!S.game) render(); });
  } else {
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);
    loadInfo();
  }
})();
