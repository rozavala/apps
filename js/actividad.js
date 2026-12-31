/* ================================================================
   ACTIVIDAD — who uses the family site (js/actividad.js)

   zavalaguzman.com/actividad.html, for the site's organizer only: the
   server serves the page and its API (/api/family/activity…) only to
   FAMILY_STATS_VIEWERS (else FAMILY_ADMINS) and answers everyone else
   404. What it shows comes from vps/family-activity.js:
     - a range: 7, 30 or 90 days, or everything kept (about 400 days);
     - totals: people, visits, time (estimates: a visit ends after 30
       minutes without anything, a one-page visit counts a minute);
     - visits and people per day (bars and a line on one axis, with a
       tooltip and the same numbers as a table);
     - the people: last seen, visits, time, apps, device; a tap opens
       their recent visits and what they opened in each. Who is on the
       roster and never came in is listed apart;
     - the latest visits of everyone, with what they opened;
     - each app's visits and time, and the most opened songs, albums, memories
       (and played videos, people's pages and suggestions sent) of
       Recuerdos, people in the tree and Navidad tabs, with their titles.
   Times are Pacific (America/Los_Angeles), like the day files.
   Everything from the server is drawn through esc(). This page loads no
   beacon: looking at it is never recorded.
   ================================================================ */
(function() {
  'use strict';

  var root = document.getElementById('act-root');
  if (!root) return;

  var S = { me: null, range: '30', data: null, person: null, err: null, loading: false, hover: -1, seq: 0 };
  var RANGES = [['7', '7 días', '7 days'], ['30', '30 días', '30 days'], ['90', '90 días', '90 days'], ['all', 'Todo', 'All']];
  var APP = {
    hub: ['Inicio', 'Home'], arbol: ['Árbol familiar', 'Family tree'], tenis: ['Tenis', 'Tennis'],
    navidad: ['Navidad', 'Christmas'], cancionero: ['Canciones y poemas', 'Songs & poems'], albumes: ['Álbumes', 'Albums'],
    recuerdos: ['Recuerdos', 'Memories'], patron: ['Patrón de lancha', 'Boat licence'], recetas: ['Recetas', 'Recipes'],
    trivia: ['¿Cuánto sabes de la familia?', 'Family quiz']
  };
  var DEVICE = { phone: ['Teléfono', 'Phone'], tablet: ['Tableta', 'Tablet'], desktop: ['Computador', 'Computer'] };
  var TAB = {
    afiche: ['Afiche', 'Poster'], reparto: ['Reparto', 'Cast'], guion: ['Guion', 'Script'], ensayar: ['Ensayar', 'Practice'],
    dia: ['El día', 'The day'], ajustes: ['Ajustes', 'Settings'], otra: ['Otra celebración', 'Another celebration']
  };
  var KIND_HEAD = {
    song: ['Canciones y poemas más abiertos', 'Most opened songs and poems'],
    album: ['Álbumes más abiertos', 'Most opened albums'],
    person: ['Personas del árbol más vistas', 'Most viewed people in the tree'],
    tab: ['Navidad: pestañas más vistas', 'Christmas: most viewed tabs'],
    memory: ['Recuerdos más abiertos', 'Most opened memories'],
    play: ['Videos más vistos (Recuerdos)', 'Most played videos (Memories)'],
    persona: ['Personas más vistas (Recuerdos)', 'Most viewed people (Memories)'],
    suggest: ['Recuerdos con más sugerencias', 'Memories with the most suggestions'],
    foto: ['Árbol: personas con más fotos vistas', 'Tree: people whose photos were seen most'],
    fotos: ['Álbumes de Google Fotos más abiertos (Árbol)', 'Most opened Google Photos albums (tree)'],
    nota: ['Recuerdos donde más contó la familia', 'Memories the family told the most about']
  };
  var C_VISITS = '#3F8A57', C_PEOPLE = '#6a4ce2';   // validated together (dataviz validator, light surface)

  // ---------------------------------------------------------------
  // Helpers
  // ---------------------------------------------------------------
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function(c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function lang() { return (S.me && S.me.lang) || 'es'; }
  function T(es, en) { var l = lang(); return l === 'en' ? en : l === 'both' ? es + ' · ' + en : es; }
  function P(pair) { return pair ? T(pair[0], pair[1]) : ''; }
  function api(method, url, body) {
    var o = { method: method, credentials: 'same-origin', headers: {} };
    if (body !== undefined) { o.headers['Content-Type'] = 'application/json'; o.body = JSON.stringify(body); }
    return fetch(url, o).then(function(res) {
      return res.json().catch(function() { return {}; }).then(function(d) {
        if (!res.ok) { var e = new Error((d && d.error) || ('http ' + res.status)); e.status = res.status; throw e; }
        return d;
      });
    });
  }
  function tz() { return (S.data && S.data.tz) || 'America/Los_Angeles'; }
  function loc() { return lang() === 'en' ? 'en-US' : 'es-CL'; }
  function fmt(ms, o) {
    try { return new Intl.DateTimeFormat(loc(), Object.assign({ timeZone: tz() }, o)).format(new Date(ms)); }
    catch (e) { return new Date(ms).toISOString().slice(0, 16).replace('T', ' '); }
  }
  function dayKey(ms) {
    try { return new Intl.DateTimeFormat('en-CA', { timeZone: tz(), year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms)); }
    catch (e) { return new Date(ms).toISOString().slice(0, 10); }
  }
  function dayDiff(a, b) {
    var p = function(s) { var x = s.split('-'); return Date.UTC(+x[0], +x[1] - 1, +x[2]); };
    return Math.round((p(b) - p(a)) / 864e5);
  }
  function time(ms) { return fmt(ms, { hour: '2-digit', minute: '2-digit', hour12: false }); }
  function dayLabel(day, long) {
    var x = day.split('-'), d = new Date(Date.UTC(+x[0], +x[1] - 1, +x[2], 12));
    try { return new Intl.DateTimeFormat(loc(), long ? { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' } : { timeZone: 'UTC', day: 'numeric', month: 'short' }).format(d); }
    catch (e) { return day; }
  }
  function minutes(n) {
    n = Math.round(n || 0);
    if (n < 60) return n + ' min';
    var h = Math.floor(n / 60), m = n % 60;
    return h + ' h' + (m ? ' ' + m + ' min' : '');
  }
  function lastSeen(ms) {
    if (!ms) return T('—', '—');
    var today = (S.data && S.data.today) || dayKey(Date.now()), d = dayKey(ms), n = dayDiff(d, today);
    if (n <= 0) return T('hoy, ', 'today, ') + time(ms);
    if (n === 1) return T('ayer, ', 'yesterday, ') + time(ms);
    if (n < 7) return T('hace ' + n + ' días', n + ' days ago');
    return dayLabel(d) + (d.slice(0, 4) !== today.slice(0, 4) ? ' ' + d.slice(0, 4) : '');
  }
  // a guest ("invitado", not of the family itself) carries the word, like everywhere people are listed
  function personName(p) { return (p.name || '?') + (p.nick ? ' «' + p.nick + '»' : '') + (p.guest ? ' · ' + T('invitado', 'guest') : ''); }
  function rangeText() {
    var d = S.data;
    if (!d) return '';
    return dayLabel(d.from) + ' – ' + dayLabel(d.to) + (d.from.slice(0, 4) !== d.to.slice(0, 4) ? ' ' + d.to.slice(0, 4) : '');
  }
  function stepText(s) {
    if (s.k === 'page') return P(APP[s.a]);
    if (s.k === 'tab') return T('Navidad: ', 'Christmas: ') + P(TAB[s.i] || [s.i, s.i]);
    var what = s.title || T('(ya no está)', '(no longer there)');
    if (s.k === 'song') return T('Canción o poema: ', 'Song or poem: ') + what;
    if (s.k === 'album') return T('Álbum: ', 'Album: ') + what;
    if (s.k === 'person') return T('Árbol: ', 'Tree: ') + what;
    if (s.k === 'foto') return T('Fotos de: ', 'Photos of: ') + what;
    if (s.k === 'fotos') return T('Google Fotos de: ', 'Google Photos of: ') + what;
    if (s.k === 'memory') return T('Recuerdo: ', 'Memory: ') + what;
    if (s.k === 'play') return T('Video: ', 'Video: ') + what;
    if (s.k === 'persona') return T('Recuerdos de: ', 'Memories of: ') + what;
    if (s.k === 'suggest') return T('Sugerencia en: ', 'Suggestion on: ') + what;
    if (s.k === 'nota') return T('Contó un recuerdo en: ', 'Told a memory on: ') + what;
    return P(APP[s.a]);
  }

  // ---------------------------------------------------------------
  // Pieces
  // ---------------------------------------------------------------
  function top(back) {
    var l = lang();
    return '<header class="fam-top">' +
      '<a class="act-back" href="' + (back ? '#/' : '/') + '"><svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M15 5l-7 7 7 7" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg><span>' +
      esc(back ? T('Actividad', 'Activity') : T('Familia', 'Family')) + '</span></a>' +
      '<div class="fam-lang" role="group" aria-label="' + esc(T('Idioma', 'Language')) + '">' +
      '<button type="button" data-act="lang" data-lang="es" aria-pressed="' + (l !== 'en') + '">ES</button>' +
      '<button type="button" data-act="lang" data-lang="en" aria-pressed="' + (l === 'en') + '">EN</button></div></header>';
  }
  function rangeBar() {
    return '<div class="act-ranges" role="group" aria-label="' + esc(T('Período', 'Period')) + '">' + RANGES.map(function(r) {
      return '<button type="button" data-act="range" data-range="' + r[0] + '" aria-pressed="' + (S.range === r[0]) + '">' + esc(T(r[1], r[2])) + '</button>';
    }).join('') + '</div>';
  }
  function estimateNote() {
    return '<p class="act-note">' + esc(T('Los tiempos son estimados: una visita termina después de 30 minutos sin actividad, y una visita de una sola página cuenta 1 minuto. Horas de California.',
      'Times are estimates: a visit ends after 30 minutes without activity, and a one-page visit counts 1 minute. California time.')) + '</p>';
  }

  function tiles(t) {
    function tile(cls, n, label) { return '<div class="act-tile ' + cls + '"><b>' + esc(n) + '</b><span>' + esc(label) + '</span></div>'; }
    return '<section class="act-tiles" aria-label="' + esc(T('Totales', 'Totals')) + '">' +
      tile('people', String(t.people), t.people === 1 ? T('persona', 'person') : T('personas', 'people')) +
      tile('visits', String(t.visits), t.visits === 1 ? T('visita', 'visit') : T('visitas', 'visits')) +
      tile('time', minutes(t.minutes), T('en total (estimado)', 'in all (estimate)')) + '</section>';
  }

  // ---- the per-day chart: visits (bars) and people (a line), one axis ----
  function niceMax(v) {
    if (v <= 4) return 4;
    var p = Math.pow(10, Math.floor(Math.log10(v))), f = v / p;
    return (f <= 2 ? 2 : f <= 5 ? 5 : 10) * p;
  }
  function chart(days) {
    var box = root.querySelector('#act-chart');
    var W = Math.max(280, Math.round((box && box.clientWidth) || Math.min(920, (root.clientWidth || 360) - 8)));
    var H = 200, L = 34, R = 10, TOP = 12, B = 26;
    var pw = W - L - R, ph = H - TOP - B, n = days.length || 1;
    var max = niceMax(days.reduce(function(m, d) { return Math.max(m, d.visits, d.people); }, 0));
    var band = pw / n, bw = Math.max(1, Math.min(28, band - 2));
    var y = function(v) { return TOP + ph - (v / max) * ph; };
    var x = function(i) { return L + band * i + band / 2; };
    var h = '<svg class="act-svg" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" tabindex="0" aria-label="' +
      esc(T('Visitas y personas por día. Usa las flechas para recorrer los días.', 'Visits and people per day. Use the arrow keys to go through the days.')) + '">';
    [0, max / 2, max].forEach(function(v) {
      h += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(v).toFixed(1) + '" y2="' + y(v).toFixed(1) + '" class="act-grid' + (v === 0 ? ' base' : '') + '"/>' +
        '<text x="' + (L - 6) + '" y="' + (y(v) + 4).toFixed(1) + '" text-anchor="end" class="act-axis">' + esc(String(Math.round(v))) + '</text>';
    });
    days.forEach(function(d, i) {
      if (!d.visits) return;
      var top = y(d.visits), x0 = x(i) - bw / 2, r = Math.min(4, bw / 2, (TOP + ph - top));
      h += '<path class="act-bar' + (S.hover === i ? ' on' : '') + '" fill="' + C_VISITS + '" d="M' + x0.toFixed(1) + ' ' + (TOP + ph) + 'V' + (top + r).toFixed(1) +
        'q0 -' + r.toFixed(1) + ' ' + r.toFixed(1) + ' -' + r.toFixed(1) + 'h' + (bw - 2 * r).toFixed(1) + 'q' + r.toFixed(1) + ' 0 ' + r.toFixed(1) + ' ' + r.toFixed(1) + 'V' + (TOP + ph) + 'z"/>';
    });
    var pts = days.map(function(d, i) { return x(i).toFixed(1) + ',' + y(d.people).toFixed(1); });
    if (n > 1) h += '<polyline class="act-line" fill="none" stroke="' + C_PEOPLE + '" stroke-width="2" stroke-linejoin="round" points="' + pts.join(' ') + '"/>';
    if (n <= 45) days.forEach(function(d, i) { if (d.people || n === 1) h += '<circle cx="' + x(i).toFixed(1) + '" cy="' + y(d.people).toFixed(1) + '" r="4" fill="' + C_PEOPLE + '" stroke="#fff" stroke-width="2"/>'; });
    var every = Math.max(1, Math.ceil(n / (W < 480 ? 4 : 7)));
    days.forEach(function(d, i) {
      if (i % every && i !== n - 1) return;
      if (i !== n - 1 && n - 1 - i < every * 0.8) return;   // keep the last day's label clear
      h += '<text x="' + x(i).toFixed(1) + '" y="' + (H - 7) + '" text-anchor="' + (i === 0 && n > 1 ? 'start' : i === n - 1 && n > 1 ? 'end' : 'middle') + '" class="act-axis">' + esc(dayLabel(d.day)) + '</text>';
    });
    if (S.hover >= 0 && S.hover < n) h += '<line class="act-cross" x1="' + x(S.hover).toFixed(1) + '" x2="' + x(S.hover).toFixed(1) + '" y1="' + TOP + '" y2="' + (TOP + ph) + '"/>';
    // hit targets: a whole band each, taller than the marks
    days.forEach(function(d, i) { h += '<rect class="act-hit" data-i="' + i + '" x="' + (L + band * i).toFixed(1) + '" y="' + TOP + '" width="' + band.toFixed(1) + '" height="' + ph + '"/>'; });
    h += '</svg>';
    var tip = '';
    if (S.hover >= 0 && S.hover < n) {
      var d = days[S.hover], left = Math.min(Math.max(x(S.hover) - 80, 0), W - 160);
      tip = '<div class="act-tip" role="status" style="left:' + left.toFixed(0) + 'px"><p>' + esc(dayLabel(d.day, true)) + '</p>' +
        '<p><i class="sw v" aria-hidden="true"></i><b>' + d.visits + '</b> ' + esc(d.visits === 1 ? T('visita', 'visit') : T('visitas', 'visits')) + '</p>' +
        '<p><i class="sw p" aria-hidden="true"></i><b>' + d.people + '</b> ' + esc(d.people === 1 ? T('persona', 'person') : T('personas', 'people')) + '</p></div>';
    }
    return h + tip;
  }
  function chartSection(days) {
    var any = days.some(function(d) { return d.visits; });
    var h = '<section class="fam-sec act-card" aria-labelledby="act-day-h"><h2 class="fam-h2" id="act-day-h">' + esc(T('Por día', 'Per day')) + '</h2>' +
      '<div class="act-legend"><span><i class="sw v" aria-hidden="true"></i>' + esc(T('Visitas', 'Visits')) + '</span><span><i class="sw p" aria-hidden="true"></i>' + esc(T('Personas', 'People')) + '</span></div>';
    if (!any) return h + '<p class="fam-empty">' + esc(T('Nadie entró en este período.', 'Nobody came in during this period.')) + '</p></section>';
    h += '<div class="act-chart" id="act-chart">' + chart(days) + '</div>';
    h += '<details class="act-table"><summary>' + esc(T('Ver como tabla', 'Show as a table')) + '</summary><table><thead><tr><th scope="col">' + esc(T('Día', 'Day')) + '</th><th scope="col">' + esc(T('Visitas', 'Visits')) + '</th><th scope="col">' + esc(T('Personas', 'People')) + '</th></tr></thead><tbody>' +
      days.slice().reverse().filter(function(d) { return d.visits; }).map(function(d) { return '<tr><td>' + esc(dayLabel(d.day, true)) + '</td><td>' + d.visits + '</td><td>' + d.people + '</td></tr>'; }).join('') +
      '</tbody></table></details>';
    return h + '</section>';
  }

  // ---- people ----
  function peopleSection(list) {
    var came = list.filter(function(p) { return !p.never; });
    var never = list.filter(function(p) { return p.never; });
    var h = '<section class="fam-sec act-card" aria-labelledby="act-ppl-h"><h2 class="fam-h2" id="act-ppl-h">' + esc(T('Personas', 'People')) + '</h2>';
    if (!came.length) h += '<p class="fam-empty">' + esc(T('Todavía no ha entrado nadie.', 'Nobody has come in yet.')) + '</p>';
    else {
      h += '<table class="act-people"><thead><tr><th scope="col">' + esc(T('Nombre', 'Name')) + '</th><th scope="col">' + esc(T('Última vez', 'Last seen')) + '</th><th scope="col" class="num">' + esc(T('Visitas', 'Visits')) + '</th><th scope="col" class="num">' + esc(T('Tiempo', 'Time')) + '</th><th scope="col">' + esc(T('Apps', 'Apps')) + '</th><th scope="col">' + esc(T('Equipo', 'Device')) + '</th></tr></thead><tbody>' +
        came.map(function(p) {
          return '<tr' + (p.visits ? '' : ' class="quiet"') + '><th scope="row"><a href="#/p/' + esc(p.id) + '" class="act-who">' + esc(personName(p)) + '</a></th>' +
            '<td data-l="' + esc(T('Última vez', 'Last seen')) + '">' + esc(lastSeen(p.lastSeen)) + '</td>' +
            '<td class="num" data-l="' + esc(T('Visitas', 'Visits')) + '">' + p.visits + '</td>' +
            '<td class="num" data-l="' + esc(T('Tiempo', 'Time')) + '">' + esc(p.visits ? minutes(p.minutes) : '—') + '</td>' +
            '<td data-l="' + esc(T('Apps', 'Apps')) + '">' + esc((p.apps || []).map(function(a) { return P(APP[a]); }).join(', ') || '—') + '</td>' +
            '<td data-l="' + esc(T('Equipo', 'Device')) + '">' + esc(p.device ? P(DEVICE[p.device]) : '—') + '</td></tr>';
        }).join('') + '</tbody></table>';
    }
    var can = never.filter(function(p) { return p.canSignIn; }), cannot = never.filter(function(p) { return !p.canSignIn; });
    if (can.length) {
      h += '<h3 class="act-h3">' + esc(T('Todavía no ha entrado', 'Has not come in yet')) + ' <small>(' + can.length + ')</small></h3>' +
        '<ul class="act-never">' + can.map(function(p) { return '<li>' + esc(personName(p)) + '</li>'; }).join('') + '</ul>';
    }
    if (cannot.length) {
      h += '<details class="act-table"><summary>' + esc(T('En la lista sin correo, no entran (' + cannot.length + ')', 'On the list with no email, they do not sign in (' + cannot.length + ')')) + '</summary>' +
        '<ul class="act-never quiet">' + cannot.map(function(p) { return '<li>' + esc(personName(p)) + '</li>'; }).join('') + '</ul></details>';
    }
    return h + '</section>';
  }

  // ---- the latest visits, everyone's ----
  function recentSection(list) {
    if (!list || !list.length) return '';
    return '<section class="fam-sec act-card" aria-labelledby="act-rec-h"><h2 class="fam-h2" id="act-rec-h">' + esc(T('Lo último', 'Latest')) + '</h2><ol class="act-recent">' +
      list.map(function(v) {
        var more = v.opened - v.steps.length;
        return '<li><p class="act-vhead"><b><a href="#/p/' + esc(v.m) + '" class="act-who">' + esc(personName(v)) + '</a></b><small>' +
          esc([lastSeen(v.start), minutes(v.minutes), v.device ? P(DEVICE[v.device]) : ''].filter(Boolean).join(' · ')) + '</small></p>' +
          '<p class="act-did">' + v.steps.map(function(s) { return esc(stepText(s)); }).join('<br>') +
          (more > 0 && v.steps.some(function(s) { return s.k !== 'page'; }) ? '<br><span class="act-more">' + esc(T('y ' + more + ' más', 'and ' + more + ' more')) + '</span>' : '') + '</p></li>';
      }).join('') + '</ol></section>';
  }

  // ---- apps and items ----
  // one person's time in each app, on their page
  function timeSection(apps) {
    if (!apps || !apps.length) return '';
    var max = apps.reduce(function(m, a) { return Math.max(m, a.minutes); }, 1);
    return '<section class="fam-sec act-card" aria-labelledby="act-time-h"><h2 class="fam-h2" id="act-time-h">' + esc(T('Tiempo por app', 'Time per app')) + '</h2>' +
      '<ul class="act-apps">' + apps.map(function(a) {
        return '<li><span class="act-aname">' + esc(P(APP[a.app])) + '</span><span class="act-abar" aria-hidden="true"><i style="width:' + Math.max(2, Math.round(a.minutes / max * 100)) + '%"></i></span>' +
          '<span class="act-aval"><b>' + esc(a.minutes < 1 ? T('menos de 1 min', 'under 1 min') : minutes(a.minutes)) + '</b></span></li>';
      }).join('') + '</ul></section>';
  }
  function appsSection(apps) {
    if (!apps.length) return '';
    var max = apps.reduce(function(m, a) { return Math.max(m, a.visits); }, 1);
    return '<section class="fam-sec act-card" aria-labelledby="act-apps-h"><h2 class="fam-h2" id="act-apps-h">' + esc(T('Por app', 'Per app')) + '</h2>' +
      '<ul class="act-apps">' + apps.map(function(a) {
        return '<li><span class="act-aname">' + esc(P(APP[a.app])) + '</span><span class="act-abar" aria-hidden="true"><i style="width:' + Math.max(2, Math.round(a.visits / max * 100)) + '%"></i></span>' +
          '<span class="act-aval"><b>' + a.visits + '</b> ' + esc(a.visits === 1 ? T('visita', 'visit') : T('visitas', 'visits')) + ' · ' + a.people + ' ' + esc(a.people === 1 ? T('persona', 'person') : T('personas', 'people')) + ' · ' + esc(a.minutes < 1 ? T('menos de 1 min', 'under 1 min') : minutes(a.minutes)) + '</span></li>';
      }).join('') + '</ul></section>';
  }
  function itemsSection(items) {
    var kinds = ['song', 'album', 'memory', 'play', 'persona', 'suggest', 'nota', 'person', 'foto', 'fotos', 'tab'].filter(function(k) { return items && items[k] && items[k].length; });
    if (!kinds.length) return '';
    return '<section class="fam-sec act-card" aria-labelledby="act-items-h"><h2 class="fam-h2" id="act-items-h">' + esc(T('Lo más abierto', 'Most opened')) + '</h2><div class="act-items">' +
      kinds.map(function(k) {
        return '<div><h3 class="act-h3">' + esc(P(KIND_HEAD[k])) + '</h3><ol class="act-top">' + items[k].map(function(it) {
          var name = k === 'tab' ? P(TAB[it.id] || [it.id, it.id]) : (it.title || T('(ya no está)', '(no longer there)'));
          return '<li' + (it.gone ? ' class="gone"' : '') + '><span>' + esc(name) + '</span><small>' + esc(it.opens + ' ' + (it.opens === 1 ? T('vez', 'time') : T('veces', 'times')) + ' · ' + it.people + ' ' + (it.people === 1 ? T('persona', 'person') : T('personas', 'people'))) + '</small></li>';
        }).join('') + '</ol></div>';
      }).join('') + '</div></section>';
  }

  // ---- one person ----
  function personPage() {
    var d = S.person;
    var h = top(true);
    if (!d) return h + '<p class="fam-loading">' + esc(T('Cargando…', 'Loading…')) + '</p>';
    if (d.missing) return h + '<p class="fam-empty">' + esc(T('No hay nadie con ese nombre en la lista.', 'There is nobody like that on the list.')) + '</p>';
    var p = d.person || {};
    h += '<section class="act-head"><h1>' + esc(personName(p)) + '</h1>' + rangeBar() +
      '<p class="act-sub">' + esc(rangeText()) + ' · ' + esc(d.totals.visits + ' ' + (d.totals.visits === 1 ? T('visita', 'visit') : T('visitas', 'visits')) + ' · ' + minutes(d.totals.minutes)) + '</p></section>';
    if (!d.visits.length) return h + '<p class="fam-empty">' + esc(p.canSignIn === false ? T('No entra al sitio (no tiene correo en la lista).', 'Does not sign in (no email on the list).') : T('No entró en este período.', 'Did not come in during this period.')) + '</p>' + estimateNote();
    h += timeSection(d.apps) + '<ol class="act-visits">' + d.visits.map(function(v) {
      var meta = [minutes(v.minutes), v.device ? P(DEVICE[v.device]) : '', v.country || ''].filter(Boolean).join(' · ');
      return '<li class="act-visit"><p class="act-vhead"><b>' + esc(dayLabel(dayKey(v.start), true) + ', ' + time(v.start) + (v.end > v.start ? '–' + time(v.end) : '')) + '</b><small>' + esc(meta) + '</small></p>' +
        '<ul class="act-steps">' + (v.steps || []).map(function(s) {
          return '<li' + (s.gone ? ' class="gone"' : '') + '><time>' + esc(time(s.t)) + '</time><span>' + esc(stepText(s)) + '</span></li>';
        }).join('') + '</ul></li>';
    }).join('') + '</ol>';
    if (d.totals.visits > d.visits.length) h += '<p class="act-note">' + esc(T('Se muestran las ' + d.visits.length + ' visitas más recientes.', 'The ' + d.visits.length + ' most recent visits are shown.')) + '</p>';
    return h + estimateNote();
  }

  // ---------------------------------------------------------------
  // Drawing
  // ---------------------------------------------------------------
  function route() { var m = /^#\/p\/(p[a-f0-9]{12})$/.exec(location.hash || ''); return m ? { page: 'person', id: m[1] } : { page: 'home' }; }

  function render() {
    document.documentElement.lang = lang() === 'en' ? 'en' : 'es';
    document.title = T('Actividad · Familia', 'Activity · Family');
    if (!S.me) { root.innerHTML = '<p class="fam-loading">' + esc(T('Cargando…', 'Loading…')) + '</p>'; return; }
    if (S.err === 404) {
      root.innerHTML = top() + '<section class="fam-hello"><h1>' + esc(T('No está disponible', 'Not available')) + '</h1></section>';
      return;
    }
    var r = route();
    if (r.page === 'person') { root.innerHTML = personPage(); return; }
    var d = S.data;
    var h = top() + '<section class="act-head"><h1>' + esc(T('Actividad', 'Activity')) + '</h1>' +
      '<p class="act-sub">' + esc(T('Quién entra al sitio de la familia, cuánto rato y qué abre. Solo tú lo ves.', 'Who comes in to the family site, for how long and what they open. Only you see it.')) + '</p>' + rangeBar() +
      (d ? '<p class="act-sub">' + esc(rangeText()) + '</p>' : '') + '</section>';
    if (S.err) h += '<p class="fam-msg err" role="alert">' + esc(T('No se pudo cargar. Recarga la página.', 'It could not be loaded. Reload the page.')) + '</p>';
    if (!d) { root.innerHTML = h + (S.err ? '' : '<p class="fam-loading">' + esc(T('Cargando…', 'Loading…')) + '</p>'); return; }
    h += tiles(d.totals) + estimateNote();
    // the chart needs its box's width: draw the rest, then the chart into it
    h += chartSection(d.days) + recentSection(d.recent) + peopleSection(d.people) + appsSection(d.apps) + itemsSection(d.items);
    root.innerHTML = h;
    redrawChart();
  }
  function redrawChart() {
    var box = root.querySelector('#act-chart');
    if (box && S.data && route().page === 'home') box.innerHTML = chart(S.data.days);
  }

  // ---------------------------------------------------------------
  // Loading
  // ---------------------------------------------------------------
  function load() {
    var r = route(), seq = ++S.seq;
    S.err = null;
    if (r.page === 'person') {
      if (!S.person || S.person.id !== r.id || S.person.range !== S.range) S.person = null;
      render();
      api('GET', '/api/family/activity/people/' + encodeURIComponent(r.id) + '?range=' + encodeURIComponent(S.range)).then(function(d) {
        if (seq !== S.seq) return;
        d.id = r.id; d.range = S.range; S.person = d; render(); window.scrollTo(0, 0);
      }, function(e) {
        if (seq !== S.seq) return;
        if (e && e.status === 404 && S.data) { S.person = { id: r.id, range: S.range, missing: true }; render(); return; }
        S.err = e && e.status === 404 ? 404 : 1; render();
      });
      if (!S.data || S.data.range !== S.range) loadSummary();
      return;
    }
    loadSummary(seq);
  }
  function loadSummary(seq) {
    var want = S.range;
    if (S.data && S.data.range !== want) S.data = null;
    render();
    api('GET', '/api/family/activity?range=' + encodeURIComponent(want)).then(function(d) {
      if (want !== S.range || (seq && seq !== S.seq)) return;
      S.data = d; S.hover = -1; render();
    }, function(e) {
      if (want !== S.range) return;
      S.err = e && e.status === 404 ? 404 : 1; render();
    });
  }

  function setLang(l) {
    if (!S.me || (l !== 'es' && l !== 'en') || S.me.lang === l) return;
    S.me.lang = l;
    if (typeof zsFamilySetMe === 'function') zsFamilySetMe(S.me);
    render();
    api('PUT', '/api/me', { lang: l }).then(function() {}, function() {});
  }

  root.addEventListener('click', function(ev) {
    var el = ev.target.closest ? ev.target.closest('[data-act]') : null;
    if (!el || !root.contains(el)) return;
    var act = el.getAttribute('data-act');
    if (act === 'lang') setLang(el.getAttribute('data-lang'));
    else if (act === 'range') { var r = el.getAttribute('data-range'); if (r !== S.range) { S.range = r; load(); } }
  });
  // the chart's tooltip: pointer over a day's band, or the arrow keys on the focused chart
  function hoverTo(i) {
    if (i === S.hover) return;
    S.hover = i;
    var svg = root.querySelector('.act-svg'), had = svg && document.activeElement === svg;
    redrawChart();
    if (had) { var s2 = root.querySelector('.act-svg'); if (s2) s2.focus(); }
  }
  root.addEventListener('pointermove', function(ev) {
    var t = ev.target;
    if (t && t.classList && t.classList.contains('act-hit')) hoverTo(+t.getAttribute('data-i'));
  });
  root.addEventListener('pointerleave', function() { if (S.hover >= 0) hoverTo(-1); }, true);
  root.addEventListener('keydown', function(ev) {
    var t = ev.target;
    if (!t || !t.classList || !t.classList.contains('act-svg') || !S.data) return;
    var n = S.data.days.length;
    if (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') {
      ev.preventDefault();
      var i = S.hover < 0 ? n - 1 : S.hover + (ev.key === 'ArrowRight' ? 1 : -1);
      hoverTo(Math.max(0, Math.min(n - 1, i)));
    } else if (ev.key === 'Escape') hoverTo(-1);
  });
  var resizeT = null;
  window.addEventListener('resize', function() { clearTimeout(resizeT); resizeT = setTimeout(redrawChart, 120); });
  window.addEventListener('hashchange', load);

  // ---------------------------------------------------------------
  // Start
  // ---------------------------------------------------------------
  if (typeof zsFamilySite !== 'function' || !zsFamilySite()) {
    root.innerHTML = '<section class="fam-hello"><h1>Actividad</h1><p>Esta página es parte del sitio de la familia (zavalaguzman.com). · This page is part of the family site.</p></section>';
    return;
  }
  var first = typeof zsFamilyMe === 'function' ? zsFamilyMe() : null;
  if (first) S.me = { id: first.id, name: first.name, lang: first.lang || 'es' };
  api('GET', '/api/me').then(function(d) {
    if (d && typeof d.id === 'string') S.me = { id: d.id, name: String(d.name || ''), lang: d.lang || 'es', isAdmin: !!d.isAdmin, named: !!d.named };
    render();
  }, function() { if (!S.me) { S.me = { lang: 'es' }; render(); } });
  load();
})();
