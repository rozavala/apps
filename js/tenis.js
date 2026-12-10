/* ================================================================
   TENIS — the family doubles tournament (js/tenis.js)

   apps.rozavala.com/tenis.html, a catalog app of the family site (an
   admin turns it on in the hub's settings). The server keeps and
   checks everything (vps/family-tennis.js); the maths is
   js/tenis-engine.js, the same on both sides. This page:
     - Hoy: today's matches at the court in order, the next one marked
       (the court's clock: America/Santiago);
     - Jugadores: everyone on the family roster, by category, with their
       participation, level, days away and a note. A person changes
       their own entry and their own kids' (the server decides who);
       an admin changes anyone's and picks a category;
     - Cuadro: the pairs and the groups. An admin makes the pairs
       (balanced, siblings apart for kids), swaps two players, locks a
       pair, settles the player left over, makes the groups, the
       schedule, and publishes;
     - Programa: the matches day by day (an admin moves one);
     - Resultados: the tables and the semifinals and final; an admin or
       a player in a match enters its score;
     - Ajustes (admins): name, place, days, courts, playing windows,
       match length and format per category, ages.
   Spanish first, English with one tap (saved with the person). Light,
   phone first: it is used at the court. Everything from the server is
   drawn through esc().
   ================================================================ */
(function () {
  'use strict';

  var root = document.getElementById('ten-root');
  if (!root) return;
  var E = window.TenisEngine;
  var TZ = 'America/Santiago';

  var S = {
    me: null, editions: [], current: null, v: null, err: null, loading: true,
    tab: null, drafts: {}, open: null, msg: null, busy: false,
    pick: null, score: null, move: null, set: null, opts: { adult: {}, kid: {} }, more: {}
  };

  // ---------------------------------------------------------------
  // Words
  // ---------------------------------------------------------------
  function lang() { return (S.me && S.me.lang) || 'es'; }
  function T(es, en) { var l = lang(); return l === 'en' ? en : l === 'both' ? es + ' · ' + en : es; }
  function esc(s) { return typeof escHtml === 'function' ? escHtml(s == null ? '' : s) : String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }

  var LEVELS = {
    kid: [
      ['Recién empieza: está aprendiendo a pegarle a la pelota', 'Just starting: learning to hit the ball'],
      ['Pasa la pelota a veces, después del bote', 'Gets the ball over now and then, after a bounce'],
      ['Pelotea: varios golpes seguidos', 'Rallies: a few shots in a row'],
      ['Saca y pelotea bien', 'Serves and rallies well'],
      ['Juega partidos: cuenta los puntos y sabe las reglas', 'Plays matches: keeps score and knows the rules']
    ],
    adult: [
      ['Casi nunca ha jugado', 'Has hardly ever played'],
      ['Juega de vez en cuando; pelotea suave', 'Plays now and then; gentle rallies'],
      ['Pelotea y saca bien; juega en vacaciones', 'Rallies and serves well; plays on holidays'],
      ['Juega seguido: buen saque y volea', 'Plays often: a good serve and volley'],
      ['Juega en club o en torneos', 'Plays at a club or in tournaments']
    ]
  };
  var STATUS = { yes: ['Sí juega', 'Playing'], no: ['No juega', 'Not playing'], maybe: ['Por confirmar', 'Not sure yet'] };
  var CAT = { adult: ['Adultos', 'Adults'], kid: ['Niños', 'Kids'] };
  var DOW = [['domingo', 'Sunday'], ['lunes', 'Monday'], ['martes', 'Tuesday'], ['miércoles', 'Wednesday'], ['jueves', 'Thursday'], ['viernes', 'Friday'], ['sábado', 'Saturday']];
  var MON = [['enero', 'January'], ['febrero', 'February'], ['marzo', 'March'], ['abril', 'April'], ['mayo', 'May'], ['junio', 'June'], ['julio', 'July'], ['agosto', 'August'], ['septiembre', 'September'], ['octubre', 'October'], ['noviembre', 'November'], ['diciembre', 'December']];
  function W(pair) { return T(pair[0], pair[1]); }
  function catName(c) { return CAT[c] ? W(CAT[c]) : ''; }
  function dayParts(d) { var n = E.dayNum(d); var x = new Date(n * 864e5); return { dow: x.getUTCDay(), d: x.getUTCDate(), m: x.getUTCMonth() }; }
  function dayLong(d) { var p = dayParts(d); return T(DOW[p.dow][0] + ' ' + p.d + ' de ' + MON[p.m][0], DOW[p.dow][1] + ', ' + MON[p.m][1] + ' ' + p.d); }
  function dayShort(d) { var p = dayParts(d); return T(DOW[p.dow][0].slice(0, 3) + ' ' + p.d + ' ' + MON[p.m][0].slice(0, 3), DOW[p.dow][1].slice(0, 3) + ' ' + MON[p.m][1].slice(0, 3) + ' ' + p.d); }
  function range(s) {
    if (!s.first || !s.last) return '';
    var a = dayParts(s.first), b = dayParts(s.last);
    return T(a.d + ' de ' + MON[a.m][0] + ' al ' + b.d + ' de ' + MON[b.m][0], MON[a.m][1] + ' ' + a.d + ' to ' + MON[b.m][1] + ' ' + b.d);
  }

  function api(method, url, body) {
    var o = { method: method, credentials: 'same-origin', headers: {} };
    if (body !== undefined) { o.headers['Content-Type'] = 'application/json'; o.body = JSON.stringify(body); }
    return fetch(url, o).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (d) {
        if (!res.ok) { var e = new Error((d && d.error) || ('http ' + res.status)); e.status = res.status; throw e; }
        return d;
      });
    });
  }

  // ---------------------------------------------------------------
  // Hand-drawn art (SVG)
  // ---------------------------------------------------------------
  var ART = {
    emblem: function () {
      return '<svg width="40" height="40" viewBox="0 0 40 40" aria-hidden="true" focusable="false">' +
        '<rect width="40" height="40" rx="11" fill="#2C6B41"/>' +
        '<circle cx="20" cy="20" r="11" fill="#D8E96B"/>' +
        '<path d="M10.5 15c5 1.5 7.5 6 6.5 14M29.5 25c-5-1.5-7.5-6-6.5-14" stroke="#F6EFE3" stroke-width="2" fill="none" stroke-linecap="round"/></svg>';
    },
    court: function () {
      return '<svg class="ten-court" viewBox="0 0 260 120" aria-hidden="true" focusable="false">' +
        '<path d="M40 112L78 30h104l38 82z" fill="#C96B43"/>' +
        '<path d="M40 112L78 30h104l38 82zM60 112l25-82M200 112l-25-82M64 72h132M130 72v40M130 30v20" stroke="#FFF8EE" stroke-width="2.4" fill="none" stroke-linejoin="round"/>' +
        '<path d="M52 72h156" stroke="#22261F" stroke-width="3" stroke-linecap="round"/>' +
        '<path d="M52 72v-10M208 72v-10" stroke="#22261F" stroke-width="2.4" stroke-linecap="round"/>' +
        '<circle cx="214" cy="26" r="11" fill="#D8E96B"/><path d="M205 21c4 1 6 5 5 11M223 31c-4-1-6-5-5-11" stroke="#FFF8EE" stroke-width="1.8" fill="none" stroke-linecap="round"/></svg>';
    },
    ball: '<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="9" fill="#D8E96B" stroke="#9AA83A" stroke-width="1.2"/><path d="M4.5 8.5c4 1 6 4.5 5 11M19.5 15.5c-4-1-6-4.5-5-11" stroke="#fff" stroke-width="1.6" fill="none" stroke-linecap="round"/></svg>',
    lock: '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="5" y="11" width="14" height="10" rx="2" fill="currentColor"/><path d="M8 11V8a4 4 0 0 1 8 0v3" stroke="currentColor" stroke-width="2.4" fill="none"/></svg>',
    unlock: '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="5" y="11" width="14" height="10" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 11V8a4 4 0 0 1 7.5-2" stroke="currentColor" stroke-width="2.4" fill="none" stroke-linecap="round"/></svg>',
    back: '<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M15 5l-7 7 7 7" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>'
  };

  // ---------------------------------------------------------------
  // Looking things up in the view
  // ---------------------------------------------------------------
  function V() { return S.v; }
  function player(id) { var v = V(); for (var i = 0; v && i < v.players.length; i++) if (v.players[i].id === id) return v.players[i]; return null; }
  function nameOf(id) { var p = player(id); return p ? p.name : '?'; }
  // Guests ("invitados", the roster's `guest`): listed after the family, with a small tag
  function guestTag(p) { return p && p.guest ? ' <span class="fam-guest">' + esc(T('invitado', 'guest')) + '</span>' : ''; }
  function guestText(p) { return p && p.guest ? ' · ' + T('invitado', 'guest') : ''; }
  function byName(a, b) { return a.name.localeCompare(b.name, 'es'); }
  // <option>s of some players: the family, then an "Invitados" group
  function playerOptions(list, cur) {
    var opt = function (p) { return '<option value="' + esc(p.id) + '"' + (p.id === cur ? ' selected' : '') + '>' + esc(p.name + guestText(p)) + '</option>'; };
    var fam = list.filter(function (p) { return !p.guest; }), gs = list.filter(function (p) { return p.guest; });
    if (!gs.length) return fam.map(opt).join('');
    return '<optgroup label="' + esc(T('Familia', 'Family')) + '">' + fam.map(opt).join('') + '</optgroup><optgroup label="' + esc(T('Invitados', 'Guests')) + '">' + gs.map(opt).join('') + '</optgroup>';
  }
  function team(id) {
    var v = V();
    if (!v || !v.draw) return null;
    var cats = ['adult', 'kid'];
    for (var c = 0; c < cats.length; c++) {
      var d = v.draw[cats[c]];
      if (!d) continue;
      for (var i = 0; i < d.pairs.length; i++) if (d.pairs[i].id === id) return d.pairs[i];
    }
    return null;
  }
  function teamName(id) {
    var t = team(id);
    return t ? t.p.map(nameOf).join(T(' y ', ' & ')) : id;
  }
  function groupLetter(g) { return String.fromCharCode(65 + g); }
  function srcName(s) {
    var r = /^g(\d+):(\d+)$/.exec(s);
    if (r) return T(r[2] + 'º del grupo ' + groupLetter(+r[1]), ordinalEn(+r[2]) + ' in group ' + groupLetter(+r[1]));
    r = /^q:(\d+)$/.exec(s);
    if (r) return T('Clasificado ' + r[1], 'Qualifier ' + r[1]);
    r = /^([wl]):[AN](s[12])$/.exec(s);
    if (r) return r[1] === 'w' ? T('Ganador semifinal ' + r[2].slice(1), 'Winner of semifinal ' + r[2].slice(1)) : T('Perdedor semifinal ' + r[2].slice(1), 'Loser of semifinal ' + r[2].slice(1));
    return s;
  }
  function ordinalEn(n) { return n + (n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'); }
  function stageName(m) {
    if (m.stage === 'group') return T('Grupo ', 'Group ') + groupLetter(m.g);
    if (m.stage === 'semi') return T('Semifinal ', 'Semifinal ') + m.id.slice(-1);
    if (m.stage === 'third') return T('3er lugar', '3rd place');
    return T('Final', 'Final');
  }
  function sides(m) {
    if (m.t) return [teamName(m.t[0]), teamName(m.t[1])];
    if (m.src) return [srcName(m.src[0]), srcName(m.src[1])];
    return ['?', '?'];
  }
  function scoreText(sc) { return sc ? sc.sets.map(function (s) { return s[0] + '-' + s[1]; }).join(', ') : ''; }
  function winnerOf(m) {
    if (!m.score) return 0;
    var r = E.checkScore(m.score.sets);
    return r.ok ? r.w : 0;
  }
  function minutes() { var s = V().settings; return { adult: s.cats.adult.minutes, kid: s.cats.kid.minutes }; }
  function nowAtCourt() { return E.localNow(TZ, new Date()); }
  function inMatch(m, id) {
    if (!m.t) return false;
    return m.t.some(function (t) { var x = team(t); return x && x.p.indexOf(id) >= 0; });
  }

  // ---------------------------------------------------------------
  // Drawing: frame
  // ---------------------------------------------------------------
  function top() {
    var l = lang();
    return '<header class="fam-top"><a class="ten-home" href="/">' + ART.back + '<span>' + esc(T('Familia', 'Family')) + '</span></a>' +
      '<div class="fam-lang" role="group" aria-label="' + esc(T('Idioma', 'Language')) + '">' +
      '<button type="button" data-act="lang" data-lang="es" aria-pressed="' + (l !== 'en') + '">ES</button>' +
      '<button type="button" data-act="lang" data-lang="en" aria-pressed="' + (l === 'en') + '">EN</button></div></header>';
  }

  function hero() {
    var v = V();
    var h = '<section class="ten-hero">' + ART.court() + '<div class="ten-brand">' + ART.emblem() + '<span>' + esc(T('Tenis en familia', 'Family tennis')) + '</span></div>';
    if (!v) return h + '<h1>' + esc(T('Campeonato de tenis', 'Tennis tournament')) + '</h1></section>';
    var s = v.settings;
    h += '<h1>' + esc(s.name) + '</h1><p>' + esc([s.place, range(s)].filter(Boolean).join(' · ')) + '</p>';
    h += '<p class="ten-state">' + esc(v.published ? T('Cuadro y programa publicados', 'Draw and schedule published') : T('Inscripciones abiertas: revisa tu nivel', 'Sign-ups open: check your level')) + '</p>';
    if (S.editions.length > 1) {
      h += '<label class="ten-ed"><span>' + esc(T('Año', 'Year')) + '</span><select data-act="edition">' + S.editions.map(function (e) {
        return '<option value="' + esc(e) + '"' + (e === v.id ? ' selected' : '') + '>' + esc(e) + '</option>';
      }).join('') + '</select></label>';
    }
    return h + '</section>';
  }

  var TABS = [
    { id: 'hoy', es: 'Hoy', en: 'Today' },
    { id: 'jugadores', es: 'Jugadores', en: 'Players' },
    { id: 'cuadro', es: 'Parejas', en: 'Pairs' },
    { id: 'programa', es: 'Programa', en: 'Schedule' },
    { id: 'resultados', es: 'Resultados', en: 'Results' },
    { id: 'ajustes', es: 'Ajustes', en: 'Settings', admin: true }
  ];
  function tabs() {
    var admin = S.me && S.me.isAdmin;
    return '<nav class="ten-tabs" aria-label="' + esc(T('Secciones', 'Sections')) + '">' + TABS.filter(function (t) { return !t.admin || admin; }).map(function (t) {
      return '<button type="button" data-act="tab" data-tab="' + t.id + '"' + (S.tab === t.id ? ' aria-current="page" class="on"' : '') + '>' + esc(T(t.es, t.en)) + '</button>';
    }).join('') + '</nav>';
  }

  function message() {
    if (!S.msg) return '';
    return '<p class="fam-msg ten-msg ' + (S.msg.err ? 'err' : 'ok') + '" role="' + (S.msg.err ? 'alert' : 'status') + '">' + esc(S.msg.text) + '</p>';
  }

  // ---------------------------------------------------------------
  // Hoy en la cancha
  // ---------------------------------------------------------------
  function matchRow(m, opts) {
    opts = opts || {};
    var sd = sides(m), w = winnerOf(m);
    var cls = 'ten-match' + (opts.next ? ' next' : '') + (m.score ? ' done' : '');
    var h = '<li class="' + cls + '" data-id="' + esc(m.id) + '">';
    h += '<div class="ten-when">' + (opts.day ? '<small>' + esc(dayShort(m.day)) + '</small>' : '') + '<b>' + esc(m.start || '--:--') + '</b>' +
      (V().settings.courts > 1 ? '<small>' + esc(T('Cancha ', 'Court ') + (m.court || 1)) + '</small>' : '') + '</div>';
    h += '<div class="ten-what"><span class="ten-tags"><span class="ten-cat ' + m.cat + '">' + esc(catName(m.cat)) + '</span><span class="ten-stage">' + esc(stageName(m)) + '</span>' +
      (opts.next ? '<span class="ten-next">' + esc(T('Siguiente', 'Next up')) + '</span>' : '') + '</span>';
    h += '<span class="ten-side' + (w === 1 ? ' win' : '') + '">' + esc(sd[0]) + '</span><span class="ten-vs">' + esc(T('contra', 'vs')) + '</span><span class="ten-side' + (w === 2 ? ' win' : '') + '">' + esc(sd[1]) + '</span>';
    if (m.score) h += '<span class="ten-score">' + esc(scoreText(m.score)) + '</span>';
    if (m.away && m.away.length) h += '<span class="ten-warn">' + esc(T('No puede ese día: ', 'Cannot play that day: ') + m.away.map(nameOf).join(', ')) + '</span>';
    h += '</div>';
    var acts = '';
    if (m.can && S.score !== m.id) acts += '<button class="fam-btn small ghost" type="button" data-act="score" data-id="' + esc(m.id) + '">' + esc(m.score ? T('Corregir resultado', 'Fix the score') : T('Anotar resultado', 'Enter the score')) + '</button>';
    if (opts.move && S.move !== m.id && !m.score) acts += '<button class="fam-btn small ghost" type="button" data-act="move" data-id="' + esc(m.id) + '">' + esc(T('Mover', 'Move')) + '</button>';
    if (acts) h += '<div class="fam-row ten-acts">' + acts + '</div>';
    if (S.score === m.id) h += scoreForm(m);
    if (S.move === m.id) h += moveForm(m);
    return h + '</li>';
  }

  function scoreForm(m) {
    var sd = sides(m), sets = S.scoreDraft || [['', '']];
    var h = '<div class="ten-form ten-scoreform"><p class="fam-note">' + esc(T('Games de cada set', 'Games in each set') + ' · ' + V().settings.cats[m.cat].format) + '</p>';
    h += '<div class="ten-sets">' + sets.map(function (s, i) {
      return '<fieldset class="ten-set"><legend>' + esc(T('Set ', 'Set ') + (i + 1)) + '</legend>' +
        '<label><span>' + esc(sd[0]) + '</span><input class="fam-input" type="number" inputmode="numeric" min="0" max="30" data-set="' + i + '" data-side="0" value="' + esc(s[0]) + '"></label>' +
        '<label><span>' + esc(sd[1]) + '</span><input class="fam-input" type="number" inputmode="numeric" min="0" max="30" data-set="' + i + '" data-side="1" value="' + esc(s[1]) + '"></label></fieldset>';
    }).join('') + '</div>';
    h += '<div class="fam-row">' + (sets.length < 5 ? '<button class="fam-btn small ghost" type="button" data-act="addset">' + esc(T('Otro set', 'Another set')) + '</button>' : '') +
      (sets.length > 1 ? '<button class="fam-btn small ghost" type="button" data-act="dropset">' + esc(T('Quitar un set', 'Remove a set')) + '</button>' : '') + '</div>';
    h += '<div class="fam-row"><button class="fam-btn small" type="button" data-act="savescore" data-id="' + esc(m.id) + '"' + (S.busy ? ' disabled' : '') + '>' + esc(T('Guardar resultado', 'Save the score')) + '</button>' +
      (m.score ? '<button class="fam-btn small danger" type="button" data-act="clearscore" data-id="' + esc(m.id) + '">' + esc(T('Borrar resultado', 'Clear the score')) + '</button>' : '') +
      '<button class="fam-btn small ghost" type="button" data-act="cancel">' + esc(T('Cancelar', 'Cancel')) + '</button></div></div>';
    return h;
  }

  function moveForm(m) {
    var v = V(), d = S.moveDraft || { day: m.day || v.days[0], start: m.start || v.settings.windows[0].from, court: m.court || 1 };
    var h = '<div class="ten-form"><div class="ten-grid3">' +
      '<label><span>' + esc(T('Día', 'Day')) + '</span><select class="fam-input" data-mv="day">' + v.days.map(function (x) {
        return '<option value="' + x + '"' + (x === d.day ? ' selected' : '') + '>' + esc(dayShort(x)) + '</option>';
      }).join('') + '</select></label>' +
      '<label><span>' + esc(T('Hora', 'Time')) + '</span><input class="fam-input" type="time" step="300" data-mv="start" value="' + esc(d.start) + '"></label>';
    if (v.settings.courts > 1) {
      var cs = '';
      for (var c = 1; c <= v.settings.courts; c++) cs += '<option value="' + c + '"' + (c === d.court ? ' selected' : '') + '>' + c + '</option>';
      h += '<label><span>' + esc(T('Cancha', 'Court')) + '</span><select class="fam-input" data-mv="court">' + cs + '</select></label>';
    }
    h += '</div><div class="fam-row"><button class="fam-btn small" type="button" data-act="savemove" data-id="' + esc(m.id) + '">' + esc(T('Guardar', 'Save')) + '</button>' +
      (m.day ? '<button class="fam-btn small ghost" type="button" data-act="unmove" data-id="' + esc(m.id) + '">' + esc(T('Sacar del programa', 'Take off the schedule')) + '</button>' : '') +
      '<button class="fam-btn small ghost" type="button" data-act="cancel">' + esc(T('Cancelar', 'Cancel')) + '</button></div></div>';
    return h;
  }

  function pageToday() {
    var v = V();
    if (!v.published) return '<section class="fam-sec"><p class="fam-empty">' + esc(T('El programa todavía no está publicado. Mientras tanto, revisa tu inscripción en Jugadores.', 'The schedule is not published yet. Meanwhile, check your entry under Players.')) + '</p></section>';
    var now = nowAtCourt();
    var t = E.today(v.matches, now, minutes());
    var h = '<section class="fam-sec ten-today" aria-labelledby="ten-today-h"><h2 class="fam-h2" id="ten-today-h">' + esc(T('Hoy en la cancha', 'Today at the court')) + '</h2>' +
      '<p class="fam-note">' + esc(dayLong(now.day) + ' · ' + T('hora de Chile ', 'Chile time ') + E.toTime(now.min)) + '</p>';
    if (!t.list.length) {
      var up = E.upcoming(v.matches, now, minutes());
      h += '<p class="fam-empty">' + esc(T('Hoy no hay partidos.', 'No matches today.')) + '</p>';
      if (up) h += '<h3 class="ten-h3">' + esc(T('El próximo', 'The next one')) + '</h3><ol class="ten-list">' + matchRow(up, { day: true, next: true }) + '</ol>';
      return h + '</section>';
    }
    h += '<ol class="ten-list">' + t.list.map(function (m) { return matchRow(m, { next: m.id === t.next }); }).join('') + '</ol>';
    return h + '</section>';
  }

  // ---------------------------------------------------------------
  // Jugadores
  // ---------------------------------------------------------------
  function levelText(cat, lv) { var L = LEVELS[cat === 'kid' ? 'kid' : 'adult'][lv - 1]; return L ? W(L) : ''; }
  function catLine(p) {
    var c = p.cat === 'adult' || p.cat === 'kid' ? catName(p.cat)
      : p.cat === 'young' ? T('Muy chico todavía', 'Too young yet')
      : p.cat === 'none' ? T('No juega este año', 'Not playing this year')
      : T('Falta la fecha de nacimiento: el organizador elige', 'No date of birth: the organizer picks');
    if (typeof p.age === 'number' && p.cat !== 'adult') c += ' · ' + T(p.age + ' años', p.age + ' years old');
    if (!p.auto && (p.cat === 'adult' || p.cat === 'kid')) c += ' · ' + T('elegido por el organizador', 'set by the organizer');
    return c;
  }
  function dots(lv) {
    var h = '<span class="ten-dots" aria-label="' + esc(lv ? T('Nivel ' + lv + ' de 5', 'Level ' + lv + ' of 5') : T('Sin nivel', 'No level')) + '">';
    for (var i = 1; i <= 5; i++) h += '<i class="' + (lv && i <= lv ? 'on' : '') + '"></i>';
    return h + '</span>';
  }

  function draftOf(p) {
    if (!S.drafts[p.id]) S.drafts[p.id] = { status: p.status, level: p.level, away: p.away.slice(), note: p.note, cat: p.auto ? null : p.cat };
    return S.drafts[p.id];
  }

  function playerForm(p) {
    var v = V(), D = draftOf(p), id = esc(p.id);
    var cat = p.cat === 'kid' || (p.cat === 'young') ? 'kid' : 'adult';
    var h = '<div class="ten-form ten-pform" data-pid="' + id + '">';
    h += '<fieldset><legend>' + esc(T('¿Juega?', 'Playing?')) + '</legend><div class="ten-seg">' + ['yes', 'no', 'maybe'].map(function (s) {
      return '<button type="button" data-act="st" data-pid="' + id + '" data-v="' + s + '" aria-pressed="' + (D.status === s) + '">' + esc(W(STATUS[s])) + '</button>';
    }).join('') + '</div></fieldset>';
    h += '<fieldset><legend>' + esc(T('Nivel', 'Level')) + '</legend><div class="ten-levels">' + [1, 2, 3, 4, 5].map(function (lv) {
      return '<button type="button" data-act="lv" data-pid="' + id + '" data-v="' + lv + '" aria-pressed="' + (D.level === lv) + '"><b>' + lv + '</b><span>' + esc(levelText(cat, lv)) + '</span></button>';
    }).join('') + '</div></fieldset>';
    h += '<fieldset><legend>' + esc(T('Días que no puede jugar', 'Days they cannot play')) + '</legend><div class="ten-days">' + v.days.map(function (d) {
      var on = D.away.indexOf(d) >= 0;
      return '<label class="ten-day' + (on ? ' on' : '') + '"><input type="checkbox" data-away="' + d + '" data-pid="' + id + '"' + (on ? ' checked' : '') + '><span>' + esc(dayShort(d)) + '</span></label>';
    }).join('') + '</div></fieldset>';
    h += '<label class="ten-lbl" for="ten-note-' + id + '">' + esc(T('Nota (la ve toda la familia)', 'Note (the whole family sees it)')) + '</label>' +
      '<input class="fam-input" id="ten-note-' + id + '" type="text" maxlength="140" data-note="' + id + '" value="' + esc(D.note) + '" placeholder="' + esc(T('Por ejemplo: llego el 28', 'For example: arriving on the 28th')) + '">';
    if (v.admin) {
      h += '<label class="ten-lbl" for="ten-cat-' + id + '">' + esc(T('Categoría (organizador)', 'Category (organizer)')) + '</label><select class="fam-input" id="ten-cat-' + id + '" data-cat="' + id + '">' +
        [['', T('Según la edad', 'By age')], ['adult', catName('adult')], ['kid', catName('kid')], ['none', T('No juega', 'Does not play')]].map(function (o) {
          return '<option value="' + o[0] + '"' + ((D.cat || '') === o[0] ? ' selected' : '') + '>' + esc(o[1]) + '</option>';
        }).join('') + '</select>';
    }
    h += '<div class="fam-row"><button class="fam-btn small" type="button" data-act="psave" data-pid="' + id + '"' + (S.busy ? ' disabled' : '') + '>' + esc(T('Guardar', 'Save')) + '</button>' +
      '<button class="fam-btn small ghost" type="button" data-act="pclose" data-pid="' + id + '">' + esc(T('Cerrar', 'Close')) + '</button></div></div>';
    return h;
  }

  function playerCard(p, mineList) {
    var h = '<li class="ten-player' + (p.id === S.me.id ? ' me' : '') + '"><div class="ten-pwho"><b>' + esc(p.name) + (p.nick ? ' <span class="fam-nick">«' + esc(p.nick) + '»</span>' : '') + (p.id === S.me.id ? ' <i>' + esc(T('(tú)', '(you)')) + '</i>' : '') + guestTag(p) + '</b>' +
      '<small>' + esc(catLine(p)) + '</small>' +
      '<small class="ten-pstate"><span class="ten-st ' + p.status + '">' + esc(W(STATUS[p.status])) + '</span>' + dots(p.level) +
      (p.level ? '<span class="ten-lvtxt">' + esc(levelText(p.cat, p.level)) + '</span>' : '<span class="ten-lvtxt muted">' + esc(T('Falta el nivel', 'Level missing')) + '</span>') + '</small>' +
      (p.away.length ? '<small>' + esc(T('No puede: ', 'Cannot play: ') + p.away.map(dayShort).join(', ')) + '</small>' : '') +
      (p.note ? '<small class="ten-pnote">' + esc(p.note) + '</small>' : '') +
      (p.late ? '<small class="ten-warn">' + esc(T('Cambió después del sorteo', 'Changed after the draw')) + '</small>' : '') + '</div>';
    // one's own entry and one's kids' are changed in "Tú y tus hijos", not again in the full list
    var own = p.id === S.me.id || p.kid;
    if (mineList || !own) {
      if (S.open === p.id) h += playerForm(p);
      else if (p.edit) h += '<button class="fam-btn small' + (mineList ? '' : ' ghost') + '" type="button" data-act="popen" data-pid="' + esc(p.id) + '">' + esc(mineList ? T('Cambiar', 'Change') : T('Editar', 'Edit')) + '</button>';
    }
    return h + '</li>';
  }

  function pagePlayers() {
    var v = V();
    var mine = v.players.filter(function (p) { return p.id === S.me.id || p.kid; });
    mine.sort(function (a, b) { return (a.id === S.me.id ? -1 : 0) - (b.id === S.me.id ? -1 : 0) || a.name.localeCompare(b.name, 'es'); });
    var h = '';
    if (mine.length) {
      h += '<section class="fam-sec" aria-labelledby="ten-mine-h"><h2 class="fam-h2" id="ten-mine-h">' + esc(mine.length > 1 ? T('Tú y tus hijos', 'You and your kids') : T('Tu inscripción', 'Your entry')) + '</h2>' +
        '<p class="fam-note">' + esc(T('¿Juegas? ¿Qué nivel? ¿Qué días no puedes? Se puede cambiar hasta el sorteo.', 'Playing? Which level? Which days can\'t you? You can change it until the draw.')) + '</p>' +
        '<ul class="ten-players">' + mine.map(function (p) { return playerCard(p, true); }).join('') + '</ul></section>';
    }
    var c = v.counts;
    h += '<section class="fam-sec" aria-labelledby="ten-count-h"><h2 class="fam-h2" id="ten-count-h">' + esc(T('Cuántos van', 'How many so far')) + '</h2><div class="ten-counts">' +
      ['adult', 'kid'].map(function (k) {
        return '<div class="ten-count"><b>' + esc(catName(k)) + '</b><span><strong>' + c[k].yes + '</strong> ' + esc(T('sí', 'yes')) + '</span><span><strong>' + c[k].maybe + '</strong> ' + esc(T('por confirmar', 'not sure')) + '</span><span><strong>' + c[k].no + '</strong> ' + esc(T('no', 'no')) + '</span></div>';
      }).join('') + '</div>';
    var maybe = v.players.filter(function (p) { return p.status === 'maybe' && (p.cat === 'adult' || p.cat === 'kid'); });
    if (maybe.length) h += '<p class="ten-maybe"><b>' + esc(T('Por confirmar: ', 'Not sure yet: ')) + '</b>' + esc(maybe.map(function (p) { return p.name; }).join(', ')) + '</p>';
    if (c.unknown && v.admin) h += '<p class="ten-maybe warn"><b>' + esc(T('Sin categoría: ', 'No category: ')) + '</b>' + esc(v.players.filter(function (p) { return p.cat === 'unknown'; }).map(function (p) { return p.name; }).join(', ')) + '</p>';
    h += '</section>';
    var groups = [['adult', catName('adult')], ['kid', catName('kid')], ['unknown', T('Sin categoría todavía', 'No category yet')], ['young', T('Muy chicos todavía (menores de ' + v.settings.minKidAge + ')', 'Too young yet (under ' + v.settings.minKidAge + ')')], ['none', T('No juegan este año', 'Not playing this year')]];
    groups.forEach(function (g) {
      var list = v.players.filter(function (p) { return p.cat === g[0]; });
      if (!list.length) return;
      var fam = list.filter(function (p) { return !p.guest; }).sort(byName), gs = list.filter(function (p) { return p.guest; }).sort(byName);
      h += '<section class="fam-sec"><h2 class="fam-h2">' + esc(g[1]) + ' <small class="ten-n">' + list.length + '</small></h2>' +
        (fam.length ? '<ul class="ten-players">' + fam.map(function (p) { return playerCard(p, false); }).join('') + '</ul>' : '') +
        (gs.length ? '<h3 class="ten-guests-h">' + esc(T('Invitados', 'Guests')) + ' <small class="ten-n">' + gs.length + '</small></h3><ul class="ten-players">' + gs.map(function (p) { return playerCard(p, false); }).join('') + '</ul>' : '') + '</section>';
    });
    return h;
  }

  // ---------------------------------------------------------------
  // Parejas (the draw)
  // ---------------------------------------------------------------
  function pairCard(cat, p, d, admin) {
    var h = '<li class="ten-pair' + (p.lock ? ' locked' : '') + '"><div class="ten-pairhead"><span class="ten-tid">' + esc(p.id) + '</span><span class="ten-str">' + esc(T('Fuerza ', 'Strength ') + p.s) + '</span>';
    if (admin) h += '<button class="ten-icon" type="button" data-act="lock" data-cat="' + cat + '" data-team="' + esc(p.id) + '" aria-pressed="' + p.lock + '" aria-label="' + esc(p.lock ? T('Soltar la pareja', 'Unlock the pair') : T('Fijar la pareja', 'Lock the pair')) + '">' + (p.lock ? ART.lock : ART.unlock) + '</button>';
    h += '</div><div class="ten-pairp">' + p.p.map(function (id) {
      var pl = player(id), picked = S.pick && S.pick.cat === cat && S.pick.id === id;
      var label = esc(nameOf(id)) + (pl && pl.level ? ' <small>' + esc(T('nivel ', 'level ') + pl.level) + (pl.cat === 'kid' && typeof pl.age === 'number' ? ' · ' + esc(T(pl.age + ' años', 'age ' + pl.age)) : '') + '</small>' : '');
      if (p.extra === id) label += ' <small>' + esc(T('(pareja elegida)', '(picked partner)')) + '</small>';
      if (admin && !p.lock) return '<button type="button" class="ten-pl' + (picked ? ' picked' : '') + '" data-act="pick" data-cat="' + cat + '" data-pid="' + esc(id) + '" aria-pressed="' + !!picked + '">' + label + '</button>';
      return '<span class="ten-pl">' + label + '</span>';
    }).join('') + '</div>';
    if (p.sib) h += '<small class="ten-warn">' + esc(T('Son hermanos', 'They are siblings')) + '</small>';
    return h + '</li>';
  }

  function drawCat(cat) {
    var v = V(), d = v.draw[cat], admin = v.admin, h = '';
    var o = S.opts[cat];
    h += '<section class="fam-sec ten-draw" aria-labelledby="ten-d-' + cat + '"><h2 class="fam-h2" id="ten-d-' + cat + '">' + esc(catName(cat)) + '</h2>';
    if (admin) {
      var avoid = o.avoid !== undefined ? o.avoid : d ? d.avoidSib : cat === 'kid';
      h += '<div class="ten-admin"><label class="fam-switch"><input type="checkbox" data-avoid="' + cat + '"' + (avoid ? ' checked' : '') + '><span>' + esc(T('Separar hermanos', 'Keep siblings apart')) + '</span></label>' +
        (S.confirm === cat
          ? '<div class="ten-confirm" role="group"><p>' + esc(T('Se borran los grupos y el programa de ' + catName(cat) + '. ¿Seguro?', 'This clears the groups and the schedule of ' + catName(cat) + '. Sure?')) + '</p>' +
            '<div class="fam-row"><button class="fam-btn small" type="button" data-act="pairs" data-cat="' + cat + '" data-sure="1">' + esc(T('Sí, sortear de nuevo', 'Yes, draw again')) + '</button>' +
            '<button class="fam-btn small ghost" type="button" data-act="unsure">' + esc(T('No', 'No')) + '</button></div></div>'
          : '<div class="fam-row"><button class="fam-btn small" type="button" data-act="pairs" data-cat="' + cat + '"' + (S.busy ? ' disabled' : '') + '>' + esc(d ? T('Sortear de nuevo', 'Draw again') : T('Armar parejas', 'Make the pairs')) + '</button>' +
            (d ? '<button class="fam-btn small danger" type="button" data-act="dclear" data-cat="' + cat + '">' + esc(T('Borrar parejas', 'Clear the pairs')) + '</button>' : '') + '</div>') +
        '<p class="fam-note">' + esc(T('Con los que dijeron que sí. Las parejas fijadas se mantienen al sortear de nuevo.', 'With everyone who said yes. Locked pairs stay when you draw again.')) + '</p></div>';
    }
    if (!d) return h + '<p class="fam-empty">' + esc(T('Todavía no hay parejas.', 'No pairs yet.')) + '</p></section>';
    h += '<p class="ten-spread">' + esc(T('Diferencia entre la pareja más fuerte y la más débil: ', 'Gap between the strongest and the weakest pair: ') + d.spread) + '</p>';
    if (admin && d.left) {
      var free = v.players.filter(function (p) { return p.id !== d.left && !d.pairs.some(function (x) { return x.p.indexOf(p.id) >= 0; }); });
      var inDraw = v.players.filter(function (p) { return p.cat === cat && p.status === 'yes' && d.out.indexOf(p.id) < 0; });
      h += '<div class="ten-left" role="group" aria-label="' + esc(T('Jugador que sobra', 'Player left over')) + '"><p><b>' + esc(T('Sobra: ', 'Left over: ') + nameOf(d.left)) + '</b> ' + esc(T('(número impar de jugadores)', '(an odd number of players)')) + '</p>' +
        '<div class="fam-row"><button class="fam-btn small ghost" type="button" data-act="sit" data-cat="' + cat + '" data-pid="' + esc(d.left) + '">' + esc(T('Que descanse', 'Sits out')) + '</button></div>' +
        '<label class="ten-lbl" for="ten-partner-' + cat + '">' + esc(T('O darle una pareja de la familia', 'Or give them a partner from the family')) + '</label>' +
        '<div class="ten-inline"><select class="fam-input" id="ten-partner-' + cat + '"><option value="">' + esc(T('Elegir…', 'Pick…')) + '</option>' + playerOptions(free, null) + '</select>' +
        '<button class="fam-btn small" type="button" data-act="partner" data-cat="' + cat + '">' + esc(T('Formar pareja', 'Pair them')) + '</button></div>' +
        '<label class="ten-lbl" for="ten-leftpick-' + cat + '">' + esc(T('O que sobre otro', 'Or leave someone else over')) + '</label>' +
        '<div class="ten-inline"><select class="fam-input" id="ten-leftpick-' + cat + '">' + playerOptions(inDraw, d.left) + '</select>' +
        '<button class="fam-btn small ghost" type="button" data-act="leftpick" data-cat="' + cat + '">' + esc(T('Sortear así', 'Draw like that')) + '</button></div></div>';
    } else if (d.left) {
      h += '<p class="ten-left">' + esc(T('Sobra: ', 'Left over: ') + nameOf(d.left)) + '</p>';
    }
    if (d.out.length) {
      h += '<p class="ten-out"><b>' + esc(T('Descansan: ', 'Sitting out: ')) + '</b>' + d.out.map(function (id) {
        return esc(nameOf(id)) + (admin ? ' <button class="fam-link" type="button" data-act="back" data-cat="' + cat + '" data-pid="' + esc(id) + '">' + esc(T('vuelve a jugar', 'plays again')) + '</button>' : '');
      }).join(', ') + '</p>';
    }
    if (admin && !d.groups) h += '<p class="fam-note">' + esc(T('Para cambiar a dos jugadores de pareja, toca a uno y después al otro. El candado fija la pareja.', 'To swap two players, tap one and then the other. The lock keeps a pair as it is.')) + '</p>';
    else if (admin) h += '<p class="fam-note">' + esc(T('Para cambiar a dos jugadores, toca a uno y después al otro (los grupos y partidos se mantienen).', 'To swap two players, tap one and then the other (the groups and matches stay).')) + '</p>';
    h += '<ol class="ten-pairs">' + d.pairs.map(function (p) { return pairCard(cat, p, d, admin); }).join('') + '</ol>';
    var direct = d.groups && !v.matches.some(function (m) { return m.cat === cat && m.stage === 'group'; });
    if (direct) h += '<p class="fam-note">' + esc(T('Dos parejas: juegan la final directamente.', 'Two pairs: they play the final straight away.')) + '</p>';
    else if (d.groups) {
      h += '<h3 class="ten-h3">' + esc(T('Grupos', 'Groups')) + '</h3><div class="ten-groups">' + d.groups.map(function (g, gi) {
        return '<div class="ten-group"><b>' + esc(T('Grupo ', 'Group ') + groupLetter(gi)) + '</b><ul>' + g.map(function (tid) { var t = team(tid); return '<li>' + esc(teamName(tid)) + (t ? ' <small>' + esc(t.s) + '</small>' : '') + '</li>'; }).join('') + '</ul></div>';
      }).join('') + '</div>';
    }
    if (admin && d.pairs.length >= 2) {
      var plan = v.plan && v.plan[cat];
      var opts = d.options.length ? d.options : [1];
      var sel = o.groups || (d.groups ? d.groups.length : plan || opts[0]);
      h += '<div class="ten-admin"><label class="ten-lbl" for="ten-g-' + cat + '">' + esc(T('Grupos (de 3 o 4 parejas)', 'Groups (3 or 4 pairs each)')) + '</label><div class="ten-inline">' +
        '<select class="fam-input" id="ten-g-' + cat + '" data-groups="' + cat + '">' + opts.map(function (g) {
          return '<option value="' + g + '"' + (g === sel ? ' selected' : '') + '>' + esc(g === 1 ? T('Un grupo', 'One group') : T(g + ' grupos', g + ' groups')) + (g === plan ? esc(T(' (cabe en la cancha)', ' (fits the court time)')) : '') + '</option>';
        }).join('') + '</select>' +
        '<button class="fam-btn small" type="button" data-act="groups" data-cat="' + cat + '">' + esc(d.groups ? T('Armar grupos de nuevo', 'Make the groups again') : T('Armar grupos', 'Make the groups')) + '</button></div></div>';
    }
    return h + '</section>';
  }

  function pageDraw() {
    var v = V();
    if (!v.draw) return '<section class="fam-sec"><p class="fam-empty">' + esc(T('El organizador está armando las parejas. Aparecen aquí cuando las publique.', 'The organizer is making the pairs. They show up here once published.')) + '</p></section>';
    var h = '';
    if (v.admin) {
      h += '<section class="fam-sec ten-publish"><p class="fam-note">' + esc(v.published ? T('Publicado: toda la familia ve las parejas, los grupos, el programa y los resultados.', 'Published: the whole family sees the pairs, groups, schedule and results.') : T('Borrador: solo los administradores lo ven.', 'Draft: only admins see it.')) + '</p>' +
        '<div class="fam-row"><button class="fam-btn small' + (v.published ? ' ghost' : '') + '" type="button" data-act="publish" data-v="' + (!v.published) + '">' + esc(v.published ? T('Volver a borrador', 'Back to draft') : T('Publicar', 'Publish')) + '</button></div></section>';
    }
    h += drawCat('adult') + drawCat('kid');
    if (v.admin) h += scheduleAdmin();
    return h;
  }

  function scheduleAdmin() {
    var v = V(), sc = v.sched;
    var h = '<section class="fam-sec ten-admin"><h2 class="fam-h2">' + esc(T('Programa', 'Schedule')) + '</h2>' +
      '<p class="fam-note">' + esc(T('Una cancha para las dos categorías. Los niños juegan primero en cada horario; las semifinales y finales, el último día.', 'One court for both categories. Kids play first in each window; the semifinals and finals on the last day.')) + '</p>' +
      '<div class="fam-row"><button class="fam-btn small" type="button" data-act="sched"' + (S.busy || !v.matches.length ? ' disabled' : '') + '>' + esc(T('Armar el programa', 'Make the schedule')) + '</button></div>';
    if (sc) {
      if (!sc.unplaced.length) h += '<p class="fam-msg ok">' + esc(T('Todo cabe: ', 'Everything fits: ') + v.matches.length + T(' partidos.', ' matches.')) + '</p>';
      else {
        var s = sc.suggest || {};
        h += '<p class="fam-msg err">' + esc(T('No caben ' + sc.unplaced.length + ' partidos.', sc.unplaced.length + ' matches do not fit.')) + '</p>';
        if (s.minutes) h += '<p class="fam-note">' + esc(T('Para que quepan: partidos más cortos (adultos ' + s.minutes.adult + ' min, niños ' + s.minutes.kid + ' min), o unos ' + s.extraPerDay + ' minutos más de cancha al día.',
          'To fit them: shorter matches (adults ' + s.minutes.adult + ' min, kids ' + s.minutes.kid + ' min), or about ' + s.extraPerDay + ' more minutes of court a day.')) + '</p>';
      }
    }
    return h + '</section>';
  }

  // ---------------------------------------------------------------
  // Programa
  // ---------------------------------------------------------------
  function pageSchedule() {
    var v = V();
    if (!v.draw) return '<section class="fam-sec"><p class="fam-empty">' + esc(T('El programa aparece aquí cuando el organizador lo publique.', 'The schedule shows up here once the organizer publishes it.')) + '</p></section>';
    var s = v.settings;
    var h = '<section class="fam-sec"><p class="fam-note">' + esc(T('Horas de Chile. ', 'Chile time. ') + catName('adult') + ': ' + s.cats.adult.format + ' (~' + s.cats.adult.minutes + ' min). ' + catName('kid') + ': ' + s.cats.kid.format + ' (~' + s.cats.kid.minutes + ' min).') + '</p></section>';
    var any = false;
    v.days.forEach(function (d) {
      var list = v.matches.filter(function (m) { return m.day === d; });
      if (!list.length) return;
      any = true;
      list.sort(function (a, b) { return (E.toMin(a.start) - E.toMin(b.start)) || (a.court - b.court); });
      h += '<section class="fam-sec"><h2 class="fam-h2">' + esc(dayLong(d)) + '</h2><ol class="ten-list">' + list.map(function (m) { return matchRow(m, { move: v.admin }); }).join('') + '</ol></section>';
    });
    var off = v.matches.filter(function (m) { return !m.day; });
    if (off.length) h += '<section class="fam-sec"><h2 class="fam-h2">' + esc(T('Sin horario todavía', 'Not scheduled yet')) + '</h2><ol class="ten-list">' + off.map(function (m) { return matchRow(m, { move: v.admin }); }).join('') + '</ol></section>';
    if (!any && !off.length) h += '<p class="fam-empty">' + esc(T('Todavía no hay partidos.', 'No matches yet.')) + '</p>';
    return h;
  }

  // ---------------------------------------------------------------
  // Resultados
  // ---------------------------------------------------------------
  function table(rows, gi) {
    return '<div class="ten-table"><b>' + esc(T('Grupo ', 'Group ') + groupLetter(gi)) + '</b><table class="fam-table"><thead><tr><th scope="col">#</th><th scope="col">' + esc(T('Pareja', 'Pair')) + '</th>' +
      '<th scope="col" title="' + esc(T('Partidos jugados', 'Played')) + '">' + esc(T('PJ', 'P')) + '</th><th scope="col" title="' + esc(T('Ganados', 'Won')) + '">' + esc(T('G', 'W')) + '</th>' +
      '<th scope="col" title="' + esc(T('Diferencia de games', 'Game difference')) + '">+/-</th></tr></thead><tbody>' + rows.map(function (r) {
        return '<tr><td>' + r.pos + '</td><td>' + esc(teamName(r.team)) + '</td><td>' + r.p + '</td><td>' + r.w + '</td><td>' + (r.diff > 0 ? '+' : '') + r.diff + '</td></tr>';
      }).join('') + '</tbody></table></div>';
  }
  function pageResults() {
    var v = V();
    if (!v.draw) return '<section class="fam-sec"><p class="fam-empty">' + esc(T('Los resultados aparecen aquí cuando el organizador publique el cuadro.', 'The results show up here once the organizer publishes the draw.')) + '</p></section>';
    var h = '';
    ['adult', 'kid'].forEach(function (cat) {
      var ms = v.matches.filter(function (m) { return m.cat === cat; });
      if (!ms.length) return;
      h += '<section class="fam-sec"><h2 class="fam-h2">' + esc(catName(cat)) + '</h2>';
      var tables = v.tables && v.tables[cat] || [];
      var gm = ms.filter(function (m) { return m.stage === 'group'; });
      if (tables.length && gm.length) h += '<div class="ten-tables">' + tables.map(table).join('') + '</div>';
      if (gm.length) h += '<p class="fam-note">' + esc(T('Orden: partidos ganados, después diferencia de games, después el partido entre ellos.', 'Order: matches won, then game difference, then their match against each other.')) + '</p>';
      var ko = ms.filter(function (m) { return m.stage !== 'group'; });
      if (ko.length) h += '<h3 class="ten-h3">' + esc(T('Semifinales y final', 'Semifinals and final')) + '</h3><ol class="ten-list">' + ko.map(function (m) { return matchRow(m, { day: !!m.day }); }).join('') + '</ol>';
      if (gm.length) h += '<details class="ten-more" data-more="' + cat + '"' + (S.more[cat] ? ' open' : '') + '><summary>' + esc(T('Partidos de grupo', 'Group matches')) + ' (' + gm.filter(function (m) { return m.score; }).length + '/' + gm.length + ')</summary><ol class="ten-list">' + gm.map(function (m) { return matchRow(m, { day: !!m.day }); }).join('') + '</ol></details>';
      h += '</section>';
    });
    return h || '<p class="fam-empty">' + esc(T('Todavía no hay partidos.', 'No matches yet.')) + '</p>';
  }

  // ---------------------------------------------------------------
  // Ajustes (admins)
  // ---------------------------------------------------------------
  function setDraft() {
    if (S.set) return S.set;
    var v = V();
    var year = String(new Date().getFullYear());
    var s = v ? v.settings : {
      name: 'Campeonato de tenis ' + year, place: '', first: '', last: '', courts: 1,
      windows: [{ from: '10:00', to: '13:30' }, { from: '17:00', to: '20:30' }],
      cats: { adult: { minutes: 45, format: 'Un set a 6 games, tie-break en 6-6', third: false }, kid: { minutes: 25, format: 'Un set a 4 games', third: true } },
      minKidAge: 4, adultAge: 18, finalsDays: 1
    };
    S.set = JSON.parse(JSON.stringify(s));
    S.set.ed = v ? v.id : year;
    return S.set;
  }
  function field(label, html, id) { return '<div class="ten-field"><label class="ten-lbl" for="' + id + '">' + esc(label) + '</label>' + html + '</div>'; }
  function pageSettings() {
    var D = setDraft(), v = V();
    var inp = function (k, type, extra) { return '<input class="fam-input" id="ten-s-' + k + '" type="' + type + '" data-s="' + k + '" value="' + esc(D[k]) + '"' + (extra || '') + '>'; };
    var h = '<section class="fam-sec ten-settings"><h2 class="fam-h2">' + esc(v ? T('Ajustes del campeonato', 'Tournament settings') : T('Crear el campeonato', 'Set up the tournament')) + '</h2>';
    if (!v || S.newEd) h += field(T('Año (un campeonato por año)', 'Year (one tournament a year)'), '<input class="fam-input" id="ten-s-ed" type="text" inputmode="numeric" maxlength="4" data-s="ed" value="' + esc(D.ed) + '">', 'ten-s-ed');
    h += field(T('Nombre', 'Name'), inp('name', 'text', ' maxlength="90"'), 'ten-s-name') + field(T('Lugar', 'Place'), inp('place', 'text', ' maxlength="80"'), 'ten-s-place');
    h += '<div class="ten-grid2">' + field(T('Primer día', 'First day'), inp('first', 'date'), 'ten-s-first') + field(T('Último día', 'Last day'), inp('last', 'date'), 'ten-s-last') + '</div>';
    h += '<div class="ten-grid2">' + field(T('Canchas', 'Courts'), inp('courts', 'number', ' min="1" max="4"'), 'ten-s-courts') + field(T('Días para semifinales y final', 'Days for semifinals and final'), inp('finalsDays', 'number', ' min="1" max="5"'), 'ten-s-finalsDays') + '</div>';
    h += '<fieldset class="ten-fs"><legend>' + esc(T('Horarios de juego (cada día)', 'Playing windows (each day)')) + '</legend>' + D.windows.map(function (w, i) {
      return '<div class="ten-win">' + field(T('Desde', 'From'), '<input class="fam-input" id="ten-w' + i + 'f" type="time" step="300" data-w="' + i + '" data-wk="from" value="' + esc(w.from) + '">', 'ten-w' + i + 'f') +
        field(T('Hasta', 'To'), '<input class="fam-input" id="ten-w' + i + 't" type="time" step="300" data-w="' + i + '" data-wk="to" value="' + esc(w.to) + '">', 'ten-w' + i + 't') +
        (D.windows.length > 1 ? '<button class="fam-btn small danger" type="button" data-act="wdel" data-i="' + i + '">' + esc(T('Quitar', 'Remove')) + '</button>' : '') + '</div>';
    }).join('') + (D.windows.length < 4 ? '<button class="fam-btn small ghost" type="button" data-act="wadd">' + esc(T('Otro horario', 'Another window')) + '</button>' : '') + '</fieldset>';
    ['adult', 'kid'].forEach(function (c) {
      var x = D.cats[c];
      h += '<fieldset class="ten-fs"><legend>' + esc(catName(c)) + '</legend><div class="ten-grid2">' +
        field(T('Minutos por partido (aprox.)', 'Minutes a match (about)'), '<input class="fam-input" id="ten-c-' + c + '-m" type="number" min="10" max="180" data-c="' + c + '" data-ck="minutes" value="' + esc(x.minutes) + '">', 'ten-c-' + c + '-m') +
        field(T('Formato', 'Format'), '<input class="fam-input" id="ten-c-' + c + '-f" type="text" maxlength="90" data-c="' + c + '" data-ck="format" value="' + esc(x.format) + '">', 'ten-c-' + c + '-f') + '</div>' +
        '<label class="fam-switch"><input type="checkbox" data-c="' + c + '" data-ck="third"' + (x.third ? ' checked' : '') + '><span>' + esc(T('Partido por el 3er lugar', '3rd-place match')) + '</span></label></fieldset>';
    });
    h += '<div class="ten-grid2">' + field(T('Edad mínima de los niños', 'Youngest age to play'), inp('minKidAge', 'number', ' min="2" max="12"'), 'ten-s-minKidAge') + field(T('Adultos desde los', 'Adults from age'), inp('adultAge', 'number', ' min="10" max="25"'), 'ten-s-adultAge') + '</div>';
    h += '<p class="fam-note">' + esc(T('La categoría sale de la edad el primer día (de la fecha de nacimiento en el árbol).', 'The category comes from the age on the first day (the date of birth in the tree).')) + '</p>';
    h += '<div class="fam-row"><button class="fam-btn" type="button" data-act="ssave"' + (S.busy ? ' disabled' : '') + '>' + esc(v && !S.newEd ? T('Guardar ajustes', 'Save settings') : T('Crear campeonato', 'Create the tournament')) + '</button>' +
      (v && !S.newEd ? '<button class="fam-btn ghost" type="button" data-act="newed">' + esc(T('Un campeonato nuevo (otro año)', 'A new tournament (another year)')) + '</button>' : '') + '</div>';
    return h + '</section>';
  }

  // ---------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------
  function render() {
    document.documentElement.lang = lang() === 'en' ? 'en' : 'es';
    document.title = T('Tenis · Familia', 'Tennis · Family');
    if (S.err) {
      root.innerHTML = top() + '<section class="fam-hello"><h1>' + esc(T('No se pudo cargar el campeonato', 'The tournament could not be loaded')) + '</h1><p>' + esc(T('Revisa la conexión y vuelve a intentarlo.', 'Check the connection and try again.')) + '</p><button class="fam-btn" type="button" data-act="reload">' + esc(T('Recargar', 'Reload')) + '</button></section>';
      return;
    }
    if (S.loading) { root.innerHTML = top() + '<p class="fam-loading">' + esc(T('Cargando…', 'Loading…')) + '</p>'; return; }
    var v = V();
    if (!v) {
      root.innerHTML = top() + hero() + (S.me.isAdmin ? pageSettings() : '<p class="fam-empty">' + esc(T('Todavía no hay campeonato. El organizador lo está preparando.', 'No tournament yet. The organizer is getting it ready.')) + '</p>');
      return;
    }
    var body = S.tab === 'hoy' ? pageToday() : S.tab === 'cuadro' ? pageDraw() : S.tab === 'programa' ? pageSchedule() : S.tab === 'resultados' ? pageResults() : S.tab === 'ajustes' && v.admin ? pageSettings() : pagePlayers();
    root.innerHTML = top() + hero() + tabs() + message() + '<div class="ten-page">' + body + '</div>';
  }

  function elsewhere() {
    root.innerHTML = '<section class="fam-hello"><h1>Tenis</h1>' +
      '<p>Esta página es parte del sitio de la familia en apps.rozavala.com. · This page belongs to the family site at apps.rozavala.com.</p>' +
      '<a class="fam-btn" href="index.html">Ir a las apps · Go to the apps</a></section>';
  }

  // ---------------------------------------------------------------
  // Actions
  // ---------------------------------------------------------------
  function errText(e) {
    if (e && e.status === 403) return T('No tienes permiso para eso.', 'You are not allowed to do that.');
    if (e && e.status === 409) return T('No se pudo: ', 'Not possible: ') + (e.message || '');
    return T('No se pudo guardar: ', 'It could not be saved: ') + ((e && e.message) || '');
  }
  function took(v, okText) {
    if (v && v.view !== undefined) { S.editions = v.editions || S.editions; S.v = v.view; }
    else if (v && v.players) S.v = v;
    if (S.v && S.editions.indexOf(S.v.id) < 0) { S.editions.push(S.v.id); S.editions.sort(); }
    S.busy = false;
    S.msg = okText ? { text: okText } : null;
    render();
  }
  function failed(e) { S.busy = false; S.msg = { err: 1, text: errText(e) }; render(); }
  function act(method, url, body, okText) {
    if (S.busy) return Promise.resolve();
    S.busy = true; S.msg = null; render();
    return api(method, url, body).then(function (v) { took(v, okText); return v; }, function (e) { failed(e); throw e; });
  }
  function edUrl(rest) { return '/api/family/tenis/' + encodeURIComponent(S.v.id) + rest; }

  function savePlayer(id) {
    var p = player(id), D = S.drafts[id];
    if (!p || !D) return;
    var body = { status: D.status, level: D.level, away: D.away, note: String(D.note || '').replace(/\s+/g, ' ').trim() };
    if (V().admin && (D.cat || null) !== (p.auto ? null : p.cat)) body.cat = D.cat || null;
    act('PUT', edUrl('/players/' + encodeURIComponent(id)), body, T('Guardado: ', 'Saved: ') + p.name).then(function () {
      delete S.drafts[id]; S.open = null; render();
    }, function () {});
  }

  function readSets() {
    var sets = S.scoreDraft || [];
    var out = [];
    for (var i = 0; i < sets.length; i++) {
      var a = parseInt(sets[i][0], 10), b = parseInt(sets[i][1], 10);
      if (isNaN(a) && isNaN(b)) continue;
      if (isNaN(a) || isNaN(b)) return null;
      out.push([a, b]);
    }
    return out;
  }
  function saveScore(id) {
    var sets = readSets();
    var chk = sets ? E.checkScore(sets) : { ok: false };
    if (!chk.ok) { S.msg = { err: 1, text: T('Revisa el resultado: cada set con sus games y un ganador.', 'Check the score: each set with its games, and a winner.') }; render(); return; }
    act('PUT', edUrl('/score/' + encodeURIComponent(id)), { sets: chk.sets }, T('Resultado guardado.', 'Score saved.')).then(function () { S.score = null; S.scoreDraft = null; render(); }, function () {});
  }

  function saveSettings() {
    var D = setDraft();
    var ed = String(D.ed || '').trim();
    if (!/^20\d{2}$/.test(ed)) { S.msg = { err: 1, text: T('El año va con cuatro números, por ejemplo 2026.', 'The year is four digits, for example 2026.') }; render(); return; }
    var num = function (x) { return parseInt(x, 10); };
    var body = {
      name: D.name, place: D.place, first: D.first, last: D.last, courts: num(D.courts), finalsDays: num(D.finalsDays),
      windows: D.windows.map(function (w) { return { from: w.from, to: w.to }; }),
      cats: { adult: { minutes: num(D.cats.adult.minutes), format: D.cats.adult.format, third: !!D.cats.adult.third }, kid: { minutes: num(D.cats.kid.minutes), format: D.cats.kid.format, third: !!D.cats.kid.third } },
      minKidAge: num(D.minKidAge), adultAge: num(D.adultAge)
    };
    if (S.busy) return;
    S.busy = true; S.msg = null; render();
    api('PUT', '/api/family/tenis/' + ed + '/settings', body).then(function (v) {
      S.set = null; S.newEd = false; S.v = v;
      if (S.editions.indexOf(v.id) < 0) { S.editions.push(v.id); S.editions.sort(); }
      S.busy = false; S.msg = { text: T('Ajustes guardados.', 'Settings saved.') }; render();
    }, function (e) {
      S.busy = false;
      S.msg = { err: 1, text: e && e.status === 400 ? T('Revisa los ajustes: ', 'Check the settings: ') + e.message : errText(e) };
      render();
    });
  }

  function setLang(l) {
    if (!S.me || (l !== 'es' && l !== 'en') || S.me.lang === l) return;
    S.me.lang = l;
    render();
    api('PUT', '/api/me', { lang: l }).then(function () {}, function () {});
  }

  function loadEdition(ed) {
    S.loading = true; render();
    api('GET', '/api/family/tenis/' + encodeURIComponent(ed)).then(function (d) {
      S.loading = false; S.editions = d.editions || S.editions; S.v = d.view; S.drafts = {}; S.set = null; render();
    }, function () { S.loading = false; S.err = 1; render(); });
  }

  root.addEventListener('click', function (ev) {
    var el = ev.target.closest ? ev.target.closest('[data-act]') : null;
    if (!el || !root.contains(el)) return;
    var a = el.getAttribute('data-act'), id = el.getAttribute('data-id'), pid = el.getAttribute('data-pid'), cat = el.getAttribute('data-cat');
    var v = V();
    if (a === 'lang') return setLang(el.getAttribute('data-lang'));
    if (a === 'reload') return location.reload();
    if (a === 'tab') { S.tab = el.getAttribute('data-tab'); S.msg = null; S.pick = null; S.score = null; S.move = null; render(); window.scrollTo(0, 0); return; }
    // players
    if (a === 'popen') { S.open = pid; render(); var f = root.querySelector('.ten-pform button[aria-pressed="true"], .ten-pform button'); if (f) f.focus(); return; }
    if (a === 'pclose') { S.open = null; delete S.drafts[pid]; render(); return; }
    if (a === 'st' || a === 'lv') {
      var p = player(pid);
      if (!p) return;
      var D = draftOf(p), val = el.getAttribute('data-v');
      if (a === 'st') D.status = val; else D.level = D.level === +val ? null : +val;
      render();
      var again = root.querySelector('[data-act="' + a + '"][data-pid="' + pid + '"][data-v="' + val + '"]');
      if (again) again.focus();
      return;
    }
    if (a === 'psave') return savePlayer(pid);
    // the draw
    if (a === 'unsure') { S.confirm = null; render(); return; }
    if ((a === 'pairs' || a === 'dclear') && v.draw && v.draw[cat] && v.draw[cat].groups && !el.getAttribute('data-sure')) { S.confirm = cat; render(); return; }
    if (a === 'pairs' || a === 'dclear') S.confirm = null;
    if (a === 'pairs') {
      var avoid = S.opts[cat].avoid;
      var body = { op: 'pairs' };
      if (avoid !== undefined) body.avoidSiblings = avoid;
      return act('POST', edUrl('/draw/' + cat), body, T('Parejas listas.', 'Pairs made.')).catch(function () {});
    }
    if (a === 'dclear') return act('POST', edUrl('/draw/' + cat), { op: 'clear' }, T('Parejas borradas.', 'Pairs cleared.')).catch(function () {});
    if (a === 'lock') return act('POST', edUrl('/draw/' + cat), { op: 'lock', team: el.getAttribute('data-team'), lock: el.getAttribute('aria-pressed') !== 'true' }).catch(function () {});
    if (a === 'pick') {
      if (!S.pick || S.pick.cat !== cat) { S.pick = { cat: cat, id: pid }; render(); return; }
      if (S.pick.id === pid) { S.pick = null; render(); return; }
      var first = S.pick.id;
      S.pick = null;
      return act('POST', edUrl('/draw/' + cat), { op: 'swap', a: first, b: pid }, T('Cambiados: ', 'Swapped: ') + nameOf(first) + T(' y ', ' and ') + nameOf(pid)).catch(function () {});
    }
    if (a === 'sit') return act('POST', edUrl('/draw/' + cat), { op: 'sit', player: pid }).catch(function () {});
    if (a === 'back') return act('POST', edUrl('/draw/' + cat), { op: 'back', player: pid }).catch(function () {});
    if (a === 'partner') {
      var sel = root.querySelector('#ten-partner-' + cat);
      if (!sel || !sel.value) { S.msg = { err: 1, text: T('Elige a alguien de la lista.', 'Pick someone from the list.') }; render(); return; }
      return act('POST', edUrl('/draw/' + cat), { op: 'partner', partner: sel.value }).catch(function () {});
    }
    if (a === 'leftpick') {
      var lp = root.querySelector('#ten-leftpick-' + cat);
      return act('POST', edUrl('/draw/' + cat), { op: 'pairs', left: lp && lp.value }).catch(function () {});
    }
    if (a === 'groups') {
      var gs = root.querySelector('#ten-g-' + cat);
      return act('POST', edUrl('/draw/' + cat), { op: 'groups', count: gs ? parseInt(gs.value, 10) : undefined }, T('Grupos listos.', 'Groups made.')).catch(function () {});
    }
    if (a === 'sched') return act('POST', edUrl('/schedule'), { op: 'make' }).catch(function () {});
    if (a === 'publish') return act('PUT', edUrl('/publish'), { published: el.getAttribute('data-v') === 'true' }, el.getAttribute('data-v') === 'true' ? T('Publicado.', 'Published.') : T('De vuelta a borrador.', 'Back to draft.')).catch(function () {});
    // scores and moves
    if (a === 'score') {
      var m = v.matches.filter(function (x) { return x.id === id; })[0];
      S.score = id; S.move = null;
      S.scoreDraft = m && m.score ? m.score.sets.map(function (s) { return [String(s[0]), String(s[1])]; }) : [['', '']];
      render();
      var inp = root.querySelector('.ten-scoreform input'); if (inp) inp.focus();
      return;
    }
    if (a === 'addset' && S.scoreDraft && S.scoreDraft.length < 5) { S.scoreDraft.push(['', '']); render(); return; }
    if (a === 'dropset' && S.scoreDraft && S.scoreDraft.length > 1) { S.scoreDraft.pop(); render(); return; }
    if (a === 'savescore') return saveScore(id);
    if (a === 'clearscore') return act('PUT', edUrl('/score/' + encodeURIComponent(id)), { sets: null }, T('Resultado borrado.', 'Score cleared.')).then(function () { S.score = null; render(); }, function () {});
    if (a === 'move') {
      var mm = v.matches.filter(function (x) { return x.id === id; })[0];
      S.move = id; S.score = null;
      S.moveDraft = { day: (mm && mm.day) || v.days[0], start: (mm && mm.start) || v.settings.windows[0].from, court: (mm && mm.court) || 1 };
      render(); return;
    }
    if (a === 'savemove') {
      var md = S.moveDraft;
      return act('PUT', edUrl('/matches/' + encodeURIComponent(id)), { day: md.day, start: md.start, court: md.court }, T('Partido movido.', 'Match moved.')).then(function () { S.move = null; render(); }, function () {});
    }
    if (a === 'unmove') return act('PUT', edUrl('/matches/' + encodeURIComponent(id)), { day: null }).then(function () { S.move = null; render(); }, function () {});
    if (a === 'cancel') { S.score = null; S.move = null; render(); return; }
    // settings
    if (a === 'wadd') { var D2 = setDraft(); if (D2.windows.length < 4) D2.windows.push({ from: '15:00', to: '16:00' }); render(); return; }
    if (a === 'wdel') { setDraft().windows.splice(parseInt(el.getAttribute('data-i'), 10), 1); render(); return; }
    if (a === 'ssave') return saveSettings();
    if (a === 'newed') { S.set = null; var D3 = setDraft(); D3.ed = String(Number(v.id) + 1); D3.first = ''; D3.last = ''; D3.name = D3.name.replace(/\d{4}/, D3.ed); S.newEd = true; render(); return; }
  });

  root.addEventListener('input', function (ev) {
    var t = ev.target;
    if (!t) return;
    var pid = t.getAttribute('data-note');
    if (pid) { var p = player(pid); if (p) draftOf(p).note = t.value; return; }
    if (t.hasAttribute('data-set') && S.scoreDraft) { S.scoreDraft[+t.getAttribute('data-set')][+t.getAttribute('data-side')] = t.value; return; }
    if (t.hasAttribute('data-mv') && S.moveDraft) { var k = t.getAttribute('data-mv'); S.moveDraft[k] = k === 'court' ? parseInt(t.value, 10) : t.value; return; }
    if (t.hasAttribute('data-s')) { setDraft()[t.getAttribute('data-s')] = t.value; return; }
    if (t.hasAttribute('data-w')) { setDraft().windows[+t.getAttribute('data-w')][t.getAttribute('data-wk')] = t.value; return; }
    if (t.hasAttribute('data-c') && t.type !== 'checkbox') { setDraft().cats[t.getAttribute('data-c')][t.getAttribute('data-ck')] = t.value; return; }
  });
  root.addEventListener('change', function (ev) {
    var t = ev.target;
    if (!t) return;
    var pid = t.getAttribute('data-pid');
    if (t.hasAttribute('data-away') && pid) {
      var p = player(pid);
      if (!p) return;
      var D = draftOf(p), d = t.getAttribute('data-away');
      D.away = D.away.filter(function (x) { return x !== d; });
      if (t.checked) D.away.push(d);
      D.away.sort();
      var lbl = t.closest('.ten-day'); if (lbl) lbl.classList.toggle('on', t.checked);
      return;
    }
    if (t.hasAttribute('data-cat')) { var q = player(t.getAttribute('data-cat')); if (q) draftOf(q).cat = t.value || null; return; }
    if (t.hasAttribute('data-avoid')) { S.opts[t.getAttribute('data-avoid')].avoid = !!t.checked; return; }
    if (t.hasAttribute('data-groups')) { S.opts[t.getAttribute('data-groups')].groups = parseInt(t.value, 10); return; }
    if (t.hasAttribute('data-c') && t.type === 'checkbox') { setDraft().cats[t.getAttribute('data-c')].third = !!t.checked; return; }
    if (t.hasAttribute('data-mv') && S.moveDraft) { var k = t.getAttribute('data-mv'); S.moveDraft[k] = k === 'court' ? parseInt(t.value, 10) : t.value; return; }
    if (t.getAttribute('data-act') === 'edition') loadEdition(t.value);
  });

  root.addEventListener('toggle', function (ev) {
    var t = ev.target;
    if (t && t.getAttribute && t.getAttribute('data-more')) S.more[t.getAttribute('data-more')] = t.open;
  }, true);

  // ---------------------------------------------------------------
  // Start
  // ---------------------------------------------------------------
  if (typeof zsFamilySite !== 'function' || !zsFamilySite() || !E) { elsewhere(); return; }
  var me = typeof zsFamilyMe === 'function' ? zsFamilyMe() : null;
  if (!me) { S.err = 1; S.loading = false; render(); return; }
  S.me = { id: me.id, name: me.name, lang: me.lang || 'es', isAdmin: !!me.isAdmin };
  render();
  api('GET', '/api/family/tenis').then(function (d) {
    S.loading = false; S.editions = d.editions || []; S.v = d.view || null;
    var v = S.v;
    if (!S.tab) {
      var today = nowAtCourt().day;
      S.tab = v && v.published && v.days.indexOf(today) >= 0 ? 'hoy' : 'jugadores';
    }
    render();
  }, function () { S.loading = false; S.err = 1; render(); });
})();
