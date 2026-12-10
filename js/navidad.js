/* ================================================================
   NAVIDAD — the family's Christmas play and lunch (js/navidad.js)

   apps.rozavala.com/navidad.html, a catalog app of the family site (an
   admin turns it on in the hub's settings). The server keeps and checks
   everything (vps/family-navidad.js); the play's logic is
   js/navidad-engine.js, the same on both sides; the costume avatars are
   js/navidad-art.js. This page:
     - Reparto: the cast like the family's poster, one round card per
       role by group, "Nombre (edad)" and the role, and each role's
       costume checklist (falta / listo) and note. A person ticks their
       own and their own kids' (the server decides who); the summary
       says how many costumes are complete and what is still missing;
     - Guion: the whole script (print-friendly), or "Mis líneas": a
       person's or a role's lines highlighted and the rest dimmed, with
       how many they have;
     - Ensayar: one line at a time, the cue (the line before, and who
       says it) in big type, their own line hidden until "Ver mi línea",
       and the cue read aloud in Spanish when the device can;
     - El día: date, time, place, the program and who brings what
       (everyone has already said they are coming, so there is no RSVP);
     - Ajustes (admins): the day's details and program. Admins also add,
       edit, move and remove roles and script lines in place;
     - one tab per other celebration the family goes to (`others`, named by
       its title): its details, "Qué llevamos" (items by group, with the
       quantity) and "Qué hacemos" (tasks by moment), who in the family
       takes each ("Lo llevo yo" / "Lo hago yo"), a summary by person and
       how many are still free. Admins add a celebration from Ajustes, edit
       items and tasks in place, and paste a list copied from a sheet
       ("Importar lista", previewed before saving).
   Spanish first, English with one tap (saved with the person). Light,
   phone first: it is used at rehearsals. Everything from the server is
   drawn through esc().
   ================================================================ */
(function () {
  'use strict';

  var root = document.getElementById('nav-root');
  if (!root) return;
  var E = window.NavidadEngine;
  var A = window.NavidadArt;

  var S = {
    me: null, editions: [], v: null, err: null, loading: true, tab: null, msg: null, busy: false,
    open: null, notes: {}, roleForm: null, confirm: null,
    who: null, editScript: false, lineForm: null,
    pr: { who: null, i: 0, shown: false }, set: null, newEd: false, bringText: '',
    oForm: null, iForm: null, imp: null
  };

  // ---------------------------------------------------------------
  // Words
  // ---------------------------------------------------------------
  function lang() { return (S.me && S.me.lang) || 'es'; }
  function T(es, en) { var l = lang(); return l === 'en' ? en : l === 'both' ? es + ' · ' + en : es; }
  function W(o) { return o ? T(o.es, o.en) : ''; }
  function esc(s) { return typeof escHtml === 'function' ? escHtml(s == null ? '' : s) : String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }
  function andList(list) {
    if (list.length < 2) return list.join('');
    return list.slice(0, -1).join(', ') + T(' y ', ' and ') + list[list.length - 1];
  }
  var DOW = [['domingo', 'Sunday'], ['lunes', 'Monday'], ['martes', 'Tuesday'], ['miércoles', 'Wednesday'], ['jueves', 'Thursday'], ['viernes', 'Friday'], ['sábado', 'Saturday']];
  var MON = [['enero', 'January'], ['febrero', 'February'], ['marzo', 'March'], ['abril', 'April'], ['mayo', 'May'], ['junio', 'June'], ['julio', 'July'], ['agosto', 'August'], ['septiembre', 'September'], ['octubre', 'October'], ['noviembre', 'November'], ['diciembre', 'December']];
  function dayLong(d) {
    var n = E.dayNum(d);
    if (n === null) return '';
    var x = new Date(n * 864e5), w = DOW[x.getUTCDay()], m = MON[x.getUTCMonth()];
    return T(w[0] + ' ' + x.getUTCDate() + ' de ' + m[0], w[1] + ', ' + m[1] + ' ' + x.getUTCDate());
  }
  var TYPE = { scene: ['Escena', 'Scene'], stage: ['Indicación', 'Stage direction'], line: ['Línea', 'Line'], song: ['Canción', 'Song'] };
  function groupName(id) { for (var i = 0; i < E.GROUPS.length; i++) if (E.GROUPS[i].id === id) return W(E.GROUPS[i]); return id; }
  function artName(id) { for (var i = 0; i < E.ARTS.length; i++) if (E.ARTS[i].id === id) return W(E.ARTS[i]); return id; }

  function api(method, url, body, raw) {
    var o = { method: method, credentials: 'same-origin', headers: {} };
    if (raw) { o.headers['Content-Type'] = raw.type; o.body = raw; }
    else if (body !== undefined) { o.headers['Content-Type'] = 'application/json'; o.body = JSON.stringify(body); }
    return fetch(url, o).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (d) {
        if (!res.ok) { var e = new Error((d && d.error) || ('http ' + res.status)); e.status = res.status; throw e; }
        return d;
      });
    });
  }

  // ---------------------------------------------------------------
  // Looking things up in the view
  // ---------------------------------------------------------------
  function V() { return S.v; }
  function person(id) { var v = V(); for (var i = 0; v && i < v.people.length; i++) if (v.people[i].id === id) return v.people[i]; return null; }
  function role(id) { var v = V(); for (var i = 0; v && i < v.roles.length; i++) if (v.roles[i].id === id) return v.roles[i]; return null; }
  function given(name) { return String(name || '').trim().split(/\s+/)[0] || ''; }
  // The poster's short name: the first given name, with the surname's initial when two of the cast share it.
  function shortName(p) {
    if (!p) return '';
    var g = given(p.name), same = 0, v = V();
    var cast = {};
    v.roles.forEach(function (r) { if (r.member) cast[r.member] = 1; });
    Object.keys(cast).forEach(function (id) { var q = person(id); if (q && given(q.name) === g) same++; });
    var w = String(p.name).trim().split(/\s+/);
    return same > 1 && w.length > 1 ? g + ' ' + w[1].charAt(0) + '.' : g;
  }
  // "Sofía «Sofi» (9)": the nickname the family uses, and a kid's age on the day
  function nickTag(p) { return p && p.nick ? ' «' + p.nick + '»' : ''; }
  function nameAge(p) { return p ? shortName(p) + nickTag(p) + (typeof p.age === 'number' ? ' (' + p.age + ')' : '') : ''; }
  function nameAgeHtml(p) {
    return p ? esc(shortName(p)) + (p.nick ? ' <span class="nav-nick">«' + esc(p.nick) + '»</span>' : '') + (typeof p.age === 'number' ? ' (' + p.age + ')' : '') : '';
  }
  // Guests ("invitados", the roster's `guest`): picked like anyone, after the family, with a small tag
  function guestTag(p) { return p && p.guest ? ' <span class="fam-guest">' + esc(T('invitado', 'guest')) + '</span>' : ''; }
  function guestText(p) { return p && p.guest ? ' · ' + T('invitado', 'guest') : ''; }
  // <option>s of everyone on the roster: the family, then an "Invitados" group
  function peopleOptions(cur, label) {
    var opt = function (p) { return '<option value="' + esc(p.id) + '"' + (cur === p.id ? ' selected' : '') + '>' + esc(label(p) + guestText(p)) + '</option>'; };
    var ps = V().people, fam = ps.filter(function (p) { return !p.guest; }), gs = ps.filter(function (p) { return p.guest; });
    if (!gs.length) return fam.map(opt).join('');
    return '<optgroup label="' + esc(T('Familia', 'Family')) + '">' + fam.map(opt).join('') + '</optgroup>' +
      '<optgroup label="' + esc(T('Invitados', 'Guests')) + '">' + gs.map(opt).join('') + '</optgroup>';
  }
  // How the family calls someone in a sentence: the nickname, else the short name.
  function callName(p) { return p ? p.nick || shortName(p) : ''; }
  function closetName() { var v = V(); return v && v.settings.closet ? v.settings.closet : ''; }
  function fromCloset() { return T('Lo saco de ', 'Getting it from ') + closetName(); }
  function rolesOf(memberId) { return E.rolesOf(V().roles, memberId); }
  // Me and my kids (the server's "mine"), me first.
  function mine() {
    var v = V(), out = v.people.filter(function (p) { return p.mine; });
    out.sort(function (a, b) { return (a.id === v.me ? -1 : 0) - (b.id === v.me ? -1 : 0) || a.name.localeCompare(b.name, 'es'); });
    return out;
  }
  // The avatar of a role, its colours varied among roles of the same kind.
  function avatarOf(r) {
    var v = V(), k = 0;
    for (var i = 0; i < v.roles.length && v.roles[i].id !== r.id; i++) if (v.roles[i].art === r.art) k++;
    return A.avatar(r.art, { group: r.group, v: k });
  }
  function whoText(item) {
    var w = E.whoOf(item, V().roles);
    if (w.label) return w.label;
    var names = w.names.concat(w.groups.map(groupName));
    return names.length ? andList(names) : '';
  }

  // ---------------------------------------------------------------
  // Frame
  // ---------------------------------------------------------------
  function top() {
    var l = lang();
    return '<header class="fam-top nav-noprint"><a class="nav-home" href="/"><svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M15 5l-7 7 7 7" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg><span>' + esc(T('Familia', 'Family')) + '</span></a>' +
      '<div class="fam-lang" role="group" aria-label="' + esc(T('Idioma', 'Language')) + '">' +
      '<button type="button" data-act="lang" data-lang="es" aria-pressed="' + (l !== 'en') + '">ES</button>' +
      '<button type="button" data-act="lang" data-lang="en" aria-pressed="' + (l === 'en') + '">EN</button></div></header>';
  }
  function daysLeft(s) {
    var today = E.localDay('America/Santiago', new Date());
    var n = E.dayNum(s.date) - E.dayNum(today);
    if (isNaN(n)) return '';
    if (n === 0) return T('¡Es hoy!', 'It\'s today!');
    if (n === 1) return T('Es mañana', 'It\'s tomorrow');
    if (n > 1 && n <= 60) return T('Faltan ' + n + ' días', n + ' days to go');
    return '';
  }
  function hero() {
    var v = V();
    var h = '<section class="nav-hero">' + A.icon.stable(110) + '<div class="nav-brand">' + A.icon.emblem + '<span>' + esc(T('Navidad en familia', 'Christmas together')) + '</span></div>';
    if (!v) return h + '<h1>' + esc(T('Navidad', 'Christmas')) + '</h1></section>';
    var s = v.settings;
    h += '<h1>' + esc(s.title) + '</h1><p>' + esc([dayLong(s.date), s.time, s.place].filter(Boolean).join(' · ')) + '</p>';
    var left = daysLeft(s);
    if (left) h += '<p class="nav-left">' + esc(left) + '</p>';
    if (S.editions.length > 1) {
      h += '<label class="nav-ed nav-noprint"><span>' + esc(T('Año', 'Year')) + '</span><select data-act="edition">' + S.editions.map(function (e) {
        return '<option value="' + esc(e) + '"' + (e === v.id ? ' selected' : '') + '>' + esc(e) + '</option>';
      }).join('') + '</select></label>';
    }
    return h + '</section>';
  }
  var TABS = [
    { id: 'afiche', es: 'Afiche', en: 'Poster', flyer: true },
    { id: 'reparto', es: 'Reparto', en: 'Cast' },
    { id: 'guion', es: 'Guion', en: 'Script' },
    { id: 'ensayar', es: 'Ensayar', en: 'Practice' },
    { id: 'dia', es: 'El día', en: 'The day' },
    { id: 'ajustes', es: 'Ajustes', en: 'Settings', admin: true }
  ];
  function tabs() {
    var admin = V() && V().admin, flyer = V() && V().flyer;
    var list = TABS.filter(function (t) { return (!t.admin || admin) && (!t.flyer || flyer || admin); }).map(function (t) { return { id: t.id, name: T(t.es, t.en) }; });
    // each other celebration is a tab of its own, named by its title, before Ajustes
    var others = ((V() && V().others) || []).map(function (o) { return { id: 'o:' + o.id, name: o.title, other: 1 }; });
    if (others.length) { var at = list.length && list[list.length - 1].id === 'ajustes' ? list.length - 1 : list.length; list.splice.apply(list, [at, 0].concat(others)); }
    return '<nav class="nav-tabs nav-noprint" aria-label="' + esc(T('Secciones', 'Sections')) + '">' + list.map(function (t) {
      return '<button type="button" data-act="tab" data-tab="' + esc(t.id) + '"' + (S.tab === t.id ? ' aria-current="page" class="on' + (t.other ? ' other' : '') + '"' : t.other ? ' class="other"' : '') + '>' + esc(t.name) + '</button>';
    }).join('') + '</nav>';
  }
  function message() {
    if (!S.msg) return '';
    return '<p class="fam-msg nav-msg nav-noprint ' + (S.msg.err ? 'err' : 'ok') + '" role="' + (S.msg.err ? 'alert' : 'status') + '">' + esc(S.msg.text) + '</p>';
  }

  // ---------------------------------------------------------------
  // Afiche: the family's poster of the year, the first thing people see
  // ---------------------------------------------------------------
  function pageFlyer() {
    var v = V(), h = '<section class="fam-sec nav-flyer">';
    if (v.flyer) {
      h += '<a class="nav-flyer-img" href="' + esc(v.flyer) + '" target="_blank" rel="noopener" aria-label="' + esc(T('Ver el afiche en grande', 'See the poster full size')) + '">' +
        '<img src="' + esc(v.flyer) + '" alt="' + esc(T('Afiche de ' + v.settings.title + ': quién hace cada papel, cuándo y dónde.', 'Poster of ' + v.settings.title + ': who plays each part, when and where.')) + '"></a>' +
        '<p class="fam-note nav-noprint">' + esc(T('Toca el afiche para verlo en grande.', 'Tap the poster to see it full size.')) + '</p>' +
        '<div class="fam-row nav-noprint"><button class="fam-btn" type="button" data-act="tab" data-tab="reparto">' + esc(T('Ver los papeles y disfraces', 'See the parts and costumes')) + '</button>' +
        '<button class="fam-btn ghost" type="button" data-act="tab" data-tab="ensayar">' + esc(T('Ensayar', 'Practice')) + '</button></div>';
    } else {
      h += '<p class="fam-note">' + esc(T('Todavía no hay afiche. Sube la imagen del afiche de este año: será lo primero que vea la familia al abrir Navidad.', 'No poster yet. Upload this year\'s poster picture: it will be the first thing the family sees when they open Christmas.')) + '</p>';
    }
    if (v.admin && S.confirm === 'flyer') {
      h += '<div class="nav-confirm nav-noprint" role="group"><p>' + esc(T('¿Quitar el afiche? La familia verá el reparto al abrir Navidad.', 'Remove the poster? The family will see the cast when they open Christmas.')) + '</p>' +
        '<div class="fam-row"><button class="fam-btn small danger" type="button" data-act="flyerdel">' + esc(T('Sí, quitar', 'Yes, remove')) + '</button>' +
        '<button class="fam-btn small ghost" type="button" data-act="flyerkeep">' + esc(T('No', 'No')) + '</button></div></div>';
    } else if (v.admin) {
      h += '<div class="fam-row nav-admin-row nav-noprint"><label class="fam-btn small ghost nav-file"><span>' + esc(v.flyer ? T('Cambiar el afiche', 'Replace the poster') : T('Subir el afiche', 'Upload the poster')) + '</span>' +
        '<input type="file" data-act="flyer" accept="image/jpeg,image/png,image/webp"' + (S.busy ? ' disabled' : '') + '></label>' +
        (v.flyer ? '<button class="fam-btn small ghost" type="button" data-act="flyerask">' + esc(T('Quitar el afiche', 'Remove the poster')) + '</button>' : '') +
        '</div><p class="fam-note nav-noprint">' + esc(T('JPEG, PNG o WebP, hasta 8 MB. Solo los administradores lo cambian.', 'JPEG, PNG or WebP, up to 8 MB. Only admins change it.')) + '</p>';
    }
    return h + '</section>';
  }

  // ---------------------------------------------------------------
  // Reparto y disfraces
  // ---------------------------------------------------------------
  function pill(r) {
    var p = E.progress(r, V().costume[r.id], !!closetName());
    if (!p.total) return '';
    if (p.complete) return '<span class="nav-pill ok">' + A.icon.check + esc(T('Disfraz listo', 'Costume ready')) + '</span>';
    return '<span class="nav-pill">' + esc(T('Disfraz ', 'Costume ') + p.done + '/' + p.total) + '</span>';
  }

  function checklist(r) {
    var v = V(), c = v.costume[r.id] || { items: {}, note: '' };
    var h = '<div class="nav-check" data-role="' + esc(r.id) + '">', cl = closetName();
    if (!r.costume.length) h += '<p class="fam-note">' + esc(v.admin ? T('Este papel no tiene lista de disfraz. Agrégala con «Editar papel».', 'This role has no costume list. Add one with "Edit role".') : T('Todavía no hay lista de disfraz.', 'No costume list yet.')) + '</p>';
    else {
      h += '<ul class="nav-items">' + r.costume.map(function (it) {
        var t = c.items[it.id], st = t === 'listo' ? 'listo' : t === 'closet' && cl ? 'closet' : 'falta';
        var row = '<li class="nav-item ' + st + (cl && r.edit ? ' three' : '') + '"><span class="nav-itext">' + esc(it.text) + '</span>';
        var btn = function (v, label) {
          return '<button type="button" data-act="tick" data-role="' + esc(r.id) + '" data-item="' + esc(it.id) + '" data-v="' + v + '" aria-pressed="' + (st === v) + '">' + esc(label) + '</button>';
        };
        if (r.edit) {
          row += '<span class="nav-seg" role="group" aria-label="' + esc(it.text) + '">' + btn('falta', T('Falta', 'Missing')) +
            (cl ? btn('closet', fromCloset()) : '') + btn('listo', T('Listo', 'Ready')) + '</span>';
        } else row += '<span class="nav-st ' + st + '">' + (st === 'listo' ? A.icon.check + esc(T('Listo', 'Ready')) : st === 'closet' ? esc(fromCloset()) : esc(T('Falta', 'Missing'))) + '</span>';
        return row + '</li>';
      }).join('') + '</ul>';
    }
    if (r.edit) {
      var note = S.notes[r.id] !== undefined ? S.notes[r.id] : c.note;
      h += '<label class="nav-lbl" for="nav-note-' + esc(r.id) + '">' + esc(T('Nota (la ve toda la familia)', 'Note (the whole family sees it)')) + '</label>' +
        '<div class="nav-inline"><input class="fam-input" id="nav-note-' + esc(r.id) + '" type="text" maxlength="140" data-note="' + esc(r.id) + '" value="' + esc(note) + '" placeholder="' + esc(T('Por ejemplo: la capa la presta la tía', 'For example: an aunt lends the cape')) + '">' +
        '<button class="fam-btn small" type="button" data-act="note" data-role="' + esc(r.id) + '"' + (S.busy ? ' disabled' : '') + '>' + esc(T('Guardar', 'Save')) + '</button></div>';
    } else if (c.note) h += '<p class="nav-cnote">' + esc(c.note) + '</p>';
    return h + '</div>';
  }

  function roleCard(r) {
    var p = r.member ? person(r.member) : null, open = S.open === r.id;
    var h = '<li class="nav-role' + (open ? ' open' : '') + (p && p.mine ? ' me' : '') + '">' +
      '<button type="button" class="nav-rbtn" data-act="ropen" data-id="' + esc(r.id) + '" aria-expanded="' + open + '">' +
      '<span class="nav-ring">' + avatarOf(r) + '</span>' +
      '<b class="nav-rwho">' + (p ? nameAgeHtml(p) : esc(T('Sin asignar', 'Not cast yet'))) + '</b>' +
      '<span class="nav-rname">' + esc(r.name) + '</span>' + pill(r) + '</button>';
    if (open) {
      h += '<div class="nav-rdetail">';
      if (S.roleForm && S.roleForm.id === r.id) h += roleForm();
      else {
        h += '<p class="nav-rfull"><b>' + esc(r.name) + '</b> · ' + esc(p ? p.name + nickTag(p) : T('nadie todavía', 'nobody yet')) + guestTag(p) + '</p>' + checklist(r);
        if (V().admin) h += adminRoleButtons(r);
      }
      h += '</div>';
    }
    return h + '</li>';
  }

  function adminRoleButtons(r) {
    if (S.confirm === 'role:' + r.id) {
      return '<div class="nav-confirm" role="group"><p>' + esc(T('¿Quitar el papel «' + r.name + '»? Sus líneas quedan en el guion sin este papel.', 'Remove the role "' + r.name + '"? Its lines stay in the script without it.')) + '</p>' +
        '<div class="fam-row"><button class="fam-btn small danger" type="button" data-act="rdel" data-id="' + esc(r.id) + '">' + esc(T('Sí, quitar', 'Yes, remove')) + '</button>' +
        '<button class="fam-btn small ghost" type="button" data-act="unconfirm">' + esc(T('No', 'No')) + '</button></div></div>';
    }
    return '<div class="fam-row nav-admin-row"><button class="fam-btn small ghost" type="button" data-act="redit" data-id="' + esc(r.id) + '">' + esc(T('Editar papel', 'Edit role')) + '</button>' +
      '<button class="nav-icon" type="button" data-act="rmove" data-id="' + esc(r.id) + '" data-dir="-1" aria-label="' + esc(T('Subir', 'Move up')) + '">' + A.icon.up + '</button>' +
      '<button class="nav-icon" type="button" data-act="rmove" data-id="' + esc(r.id) + '" data-dir="1" aria-label="' + esc(T('Bajar', 'Move down')) + '">' + A.icon.down + '</button>' +
      '<button class="fam-btn small danger" type="button" data-act="rconfirm" data-id="' + esc(r.id) + '">' + esc(T('Quitar', 'Remove')) + '</button></div>';
  }

  function roleForm() {
    var F = S.roleForm, v = V(), id = F.id || 'new';
    var h = '<div class="nav-form" data-form="role">';
    h += '<h3 class="nav-h3">' + esc(F.id ? T('Editar papel', 'Edit role') : T('Nuevo papel', 'New role')) + '</h3>';
    h += '<label class="nav-lbl" for="nav-rf-name-' + id + '">' + esc(T('Papel', 'Role')) + '</label><input class="fam-input" id="nav-rf-name-' + id + '" type="text" maxlength="40" data-rf="name" value="' + esc(F.name) + '" placeholder="' + esc(T('Por ejemplo: Rey Melchor, Pastor 2', 'For example: King Melchior, Shepherd 2')) + '">';
    h += '<div class="nav-grid2"><div><label class="nav-lbl" for="nav-rf-group-' + id + '">' + esc(T('Grupo', 'Group')) + '</label><select class="fam-input" id="nav-rf-group-' + id + '" data-rf="group">' + E.GROUPS.map(function (g) {
      return '<option value="' + g.id + '"' + (F.group === g.id ? ' selected' : '') + '>' + esc(W(g)) + '</option>';
    }).join('') + '</select></div>';
    h += '<div><label class="nav-lbl" for="nav-rf-member-' + id + '">' + esc(T('Quién lo hace', 'Who plays it')) + '</label><select class="fam-input" id="nav-rf-member-' + id + '" data-rf="member"><option value="">' + esc(T('Nadie todavía', 'Nobody yet')) + '</option>' +
      peopleOptions(F.member, function (p) { return p.name + (typeof p.age === 'number' ? ' (' + p.age + ')' : ''); }) + '</select></div></div>';
    h += '<fieldset class="nav-fs"><legend>' + esc(T('Disfraz (el dibujo)', 'Costume (the picture)')) + '</legend><div class="nav-arts">' + E.ARTS.map(function (a) {
      return '<button type="button" class="nav-art" data-act="rfart" data-v="' + a.id + '" aria-pressed="' + (F.art === a.id) + '"><span class="nav-ring small">' + A.avatar(a.id, { group: F.group }) + '</span><span>' + esc(W(a)) + '</span></button>';
    }).join('') + '</div></fieldset>';
    h += '<fieldset class="nav-fs"><legend>' + esc(T('Lista del disfraz', 'Costume checklist')) + '</legend><ul class="nav-flist">' + F.costume.map(function (c, i) {
      return '<li><input class="fam-input" type="text" maxlength="50" data-rfc="' + i + '" value="' + esc(c.text) + '" aria-label="' + esc(T('Cosa ', 'Item ') + (i + 1)) + '"><button class="nav-icon" type="button" data-act="rfcdel" data-i="' + i + '" aria-label="' + esc(T('Quitar ', 'Remove ') + c.text) + '">&times;</button></li>';
    }).join('') + '</ul>' +
      (F.costume.length < 20 ? '<div class="nav-inline"><input class="fam-input" id="nav-rf-new-' + id + '" type="text" maxlength="50" data-rf="newItem" value="' + esc(F.newItem) + '" placeholder="' + esc(T('Por ejemplo: corona, capa roja, regalo', 'For example: crown, red cape, gift')) + '" aria-label="' + esc(T('Agregar a la lista', 'Add to the list')) + '">' +
        '<button class="fam-btn small ghost" type="button" data-act="rfcadd">' + esc(T('Agregar', 'Add')) + '</button></div>' : '') + '</fieldset>';
    h += '<div class="fam-row"><button class="fam-btn small" type="button" data-act="rfsave"' + (S.busy ? ' disabled' : '') + '>' + esc(T('Guardar papel', 'Save role')) + '</button>' +
      '<button class="fam-btn small ghost" type="button" data-act="rfcancel">' + esc(T('Cancelar', 'Cancel')) + '</button></div>';
    return h + '</div>';
  }

  function costumeSummary() {
    var v = V(), cl = closetName(), s = E.summary(v.roles, v.costume, !!cl);
    if (!s.withList) return '';
    var pct = Math.round(s.complete / s.withList * 100);
    var h = '<section class="fam-sec nav-sum" aria-labelledby="nav-sum-h"><h2 class="fam-h2" id="nav-sum-h">' + esc(T('Disfraces', 'Costumes')) + '</h2>' +
      '<p class="nav-sumline"><b>' + esc(T(s.complete + ' de ' + s.withList + ' completos', s.complete + ' of ' + s.withList + ' complete')) + '</b></p>' +
      '<div class="nav-bar" role="progressbar" aria-valuemin="0" aria-valuemax="' + s.withList + '" aria-valuenow="' + s.complete + '" aria-label="' + esc(T('Disfraces completos', 'Costumes complete')) + '"><i style="width:' + pct + '%"></i></div>';
    if (s.missing.length) {
      h += '<details class="nav-missing"' + (S.missingOpen ? ' open' : '') + ' data-more="missing"><summary>' + esc(T('Lo que falta', 'Still missing')) + ' (' + s.missing.length + ')</summary><ul>' + s.missing.map(function (m) {
        var r = role(m.role), p = r && r.member ? person(r.member) : null;
        return '<li><b>' + esc(m.name) + '</b>' + (p ? ' <span class="nav-mwho">' + esc(nameAge(p)) + '</span>' : '') + ': ' + esc(m.items.join(', ')) + '</li>';
      }).join('') + '</ul></details>';
    }
    if (s.closet.length) {
      h += '<details class="nav-missing closet"' + (S.closetOpen ? ' open' : '') + ' data-more="closet"><summary>' + esc(T('Lo que se saca de ' + cl, 'To get from ' + cl)) + ' (' + s.closet.length + ')</summary><ul>' + s.closet.map(function (m) {
        var r = role(m.role), p = r && r.member ? person(r.member) : null;
        return '<li><b>' + esc(m.name) + '</b>' + (p ? ' <span class="nav-mwho">' + esc(nameAge(p)) + '</span>' : '') + ': ' + esc(m.items.join(', ')) + '</li>';
      }).join('') + '</ul></details>';
    }
    if (!s.missing.length && !s.closet.length) h += '<p class="nav-allready">' + A.icon.check + esc(T('¡Todos los disfraces están listos!', 'Every costume is ready!')) + '</p>';
    return h + '</section>';
  }

  function pageCast() {
    var v = V(), h = '';
    if (!v.roles.length) {
      if (v.admin) {
        h += '<section class="fam-sec nav-empty"><h2 class="fam-h2">' + esc(T('Arma el reparto', 'Set up the cast')) + '</h2><ol class="nav-steps">' +
          '<li>' + esc(T('Agrega un papel por cada niño o grande que actúa (María, José, Rey Melchor, Pastor 1…), con su grupo y su dibujo.', 'Add one role for each child or grown-up who acts (Mary, Joseph, King Melchior, Shepherd 1…), with its group and picture.')) + '</li>' +
          '<li>' + esc(T('Elige quién lo hace (de la lista de la familia) y la lista de su disfraz: corona, capa roja, regalo…', 'Pick who plays it (from the family list) and its costume checklist: crown, red cape, gift…')) + '</li>' +
          '<li>' + esc(T('Después, el guion en «Guion» y la fecha, el lugar y el programa en «Ajustes».', 'Then the script under "Script", and the date, place and program under "Settings".')) + '</li></ol>' +
          (S.roleForm && !S.roleForm.id ? roleForm() : '<button class="fam-btn" type="button" data-act="radd">' + esc(T('Agregar el primer papel', 'Add the first role')) + '</button>') + '</section>';
      } else h += '<section class="fam-sec"><p class="fam-empty">' + esc(T('El reparto todavía no está listo. El organizador lo está preparando.', 'The cast is not ready yet. The organizer is getting it ready.')) + '</p></section>';
      return h;
    }
    // me and my kids first, with their checklists open
    var mineRoles = [];
    mine().forEach(function (p) { rolesOf(p.id).forEach(function (id) { mineRoles.push(role(id)); }); });
    if (mineRoles.length) {
      h += '<section class="fam-sec" aria-labelledby="nav-mine-h"><h2 class="fam-h2" id="nav-mine-h">' + esc(mine().length > 1 ? T('Tú y tus hijos', 'You and your kids') : T('Tu papel', 'Your role')) + '</h2>' +
        '<ul class="nav-mine">' + mineRoles.map(function (r) {
          var p = person(r.member);
          return '<li class="nav-mrole g-' + esc(r.group) + '"><div class="nav-mhead"><span class="nav-ring">' + avatarOf(r) + '</span><div><b>' + nameAgeHtml(p) + '</b><span>' + esc(r.name) + '</span>' + pill(r) + '</div></div>' + checklist(r) + '</li>';
        }).join('') + '</ul></section>';
    }
    h += costumeSummary();
    h += '<section class="fam-sec nav-poster" aria-labelledby="nav-cast-h"><h2 class="fam-h2" id="nav-cast-h">' + esc(T('El reparto', 'The cast')) + '</h2>';
    if (v.admin) h += S.roleForm && !S.roleForm.id ? roleForm() : '<div class="fam-row nav-noprint"><button class="fam-btn small" type="button" data-act="radd">' + esc(T('Agregar papel', 'Add a role')) + '</button></div>';
    E.GROUPS.forEach(function (g) {
      var list = v.roles.filter(function (r) { return r.group === g.id; });
      if (!list.length) return;
      h += '<div class="nav-group g-' + g.id + '"><h3 class="nav-gname"><span>' + esc(W(g)) + '</span></h3><ul class="nav-roles">' + list.map(roleCard).join('') + '</ul></div>';
    });
    return h + '</section>';
  }

  // ---------------------------------------------------------------
  // Guion
  // ---------------------------------------------------------------
  // Who the script or the practice is about: { key, label, roleIds, people: [{ p, roleIds }] }
  function choices() {
    var v = V(), out = [];
    var mineList = mine().filter(function (p) { return rolesOf(p.id).length; });
    if (mineList.length) {
      var ids = [];
      mineList.forEach(function (p) { ids = ids.concat(rolesOf(p.id)); });
      if (mineList.length > 1) out.push({ key: 'mine', label: T('Mis papeles y los de mis hijos', 'My roles and my kids\''), roleIds: ids, people: mineList.map(function (p) { return { p: p, roleIds: rolesOf(p.id) }; }), mine: 1 });
      mineList.forEach(function (p) { out.push({ key: 'm:' + p.id, label: nameAge(p), roleIds: rolesOf(p.id), people: [{ p: p, roleIds: rolesOf(p.id) }], mine: 1 }); });
    }
    var seen = {};
    out.forEach(function (c) { seen[c.key] = 1; });
    v.people.forEach(function (p) {
      var r = rolesOf(p.id);
      if (r.length && !seen['m:' + p.id]) out.push({ key: 'm:' + p.id, label: nameAge(p) + guestText(p), roleIds: r, people: [{ p: p, roleIds: r }], person: 1, guest: !!p.guest });
    });
    v.roles.forEach(function (r) { out.push({ key: 'r:' + r.id, label: r.name, roleIds: [r.id], role: r, people: [] }); });
    return out;
  }
  function choice(key) { var c = choices(); for (var i = 0; i < c.length; i++) if (c[i].key === key) return c[i]; return null; }
  function whoSelect(key, act, withAll) {
    var c = choices().filter(function (x) { return withAll || x.key !== 'mine'; });
    var opt = function (x) { return '<option value="' + esc(x.key) + '"' + (x.key === key ? ' selected' : '') + '>' + esc(x.label) + '</option>'; };
    var h = '<select class="fam-input" id="nav-who-' + act + '" data-act="' + act + '">';
    if (withAll) h += '<option value="all"' + (key === 'all' ? ' selected' : '') + '>' + esc(T('Todo el guion', 'The whole script')) + '</option>';
    var m = c.filter(function (x) { return x.mine; }), p = c.filter(function (x) { return x.person && !x.guest; }), g = c.filter(function (x) { return x.person && x.guest; }), r = c.filter(function (x) { return x.role; });
    if (m.length) h += '<optgroup label="' + esc(T('Tú y tus hijos', 'You and your kids')) + '">' + m.map(opt).join('') + '</optgroup>';
    if (p.length) h += '<optgroup label="' + esc(T('Personas', 'People')) + '">' + p.map(opt).join('') + '</optgroup>';
    if (g.length) h += '<optgroup label="' + esc(T('Invitados', 'Guests')) + '">' + g.map(opt).join('') + '</optgroup>';
    if (r.length) h += '<optgroup label="' + esc(T('Papeles', 'Roles')) + '">' + r.map(opt).join('') + '</optgroup>';
    return h + '</select>';
  }
  function countText(name, n) {
    var parts = [];
    if (n.lines || !n.songs) parts.push(plural(n.lines, T('línea', 'line'), T('líneas', 'lines')));
    if (n.songs) parts.push(plural(n.songs, T('canción', 'song'), T('canciones', 'songs')));
    return T(name + ' tiene ' + parts.join(' y '), name + ' has ' + parts.join(' and ')) + '.';
  }

  function scriptItem(it, i, sel) {
    var v = V(), cls = 'nav-' + it.type, mark = '';
    if (sel && (it.type === 'line' || it.type === 'song')) {
      var theirs = E.isTheirs(it, sel.roleIds, v.roles);
      cls += theirs ? ' mine' : ' dim';
      if (theirs) mark = '<span class="nav-mark">' + esc(T('Tu línea', 'Your line')) + '</span>';
    } else if (sel && it.type === 'stage') cls += ' dim';
    var h = '<li class="' + cls + '" data-line="' + esc(it.id) + '">';
    if (it.type === 'scene') h += '<h3>' + esc(it.text) + '</h3>';
    else if (it.type === 'stage') h += '<p><i>' + esc(it.text) + '</i></p>';
    else if (it.type === 'line') {
      var w = whoText(it);
      h += '<b class="nav-who">' + esc(w || T('¿Quién?', 'Who?')) + '</b>' + mark + '<p>' + esc(it.text) + '</p>';
    } else {
      var ws = whoText(it);
      h += '<div class="nav-songhead">' + A.icon.note + '<b>' + esc(it.text) + '</b>' + (ws ? '<small>' + esc(ws) + '</small>' : '') + mark + '</div>' +
        (it.lyrics ? '<p class="nav-lyrics">' + esc(it.lyrics) + '</p>' : '');
    }
    if (v.admin && S.editScript) {
      if (S.lineForm && S.lineForm.id === it.id) h += lineForm();
      else if (S.confirm === 'line:' + it.id) {
        h += '<div class="nav-confirm" role="group"><p>' + esc(T('¿Quitar esta parte del guion?', 'Remove this part of the script?')) + '</p><div class="fam-row">' +
          '<button class="fam-btn small danger" type="button" data-act="ldel" data-id="' + esc(it.id) + '">' + esc(T('Sí, quitar', 'Yes, remove')) + '</button>' +
          '<button class="fam-btn small ghost" type="button" data-act="unconfirm">' + esc(T('No', 'No')) + '</button></div></div>';
      } else {
        h += '<div class="nav-ledit nav-noprint">' +
          '<button class="nav-icon" type="button" data-act="lmove" data-id="' + esc(it.id) + '" data-pos="' + (i - 1) + '"' + (i === 0 ? ' disabled' : '') + ' aria-label="' + esc(T('Subir', 'Move up')) + '">' + A.icon.up + '</button>' +
          '<button class="nav-icon" type="button" data-act="lmove" data-id="' + esc(it.id) + '" data-pos="' + (i + 1) + '"' + (i === v.script.length - 1 ? ' disabled' : '') + ' aria-label="' + esc(T('Bajar', 'Move down')) + '">' + A.icon.down + '</button>' +
          '<button class="fam-btn small ghost" type="button" data-act="ledit" data-id="' + esc(it.id) + '">' + esc(T('Editar', 'Edit')) + '</button>' +
          '<button class="fam-btn small ghost" type="button" data-act="ladd" data-after="' + esc(it.id) + '">' + esc(T('Agregar debajo', 'Add below')) + '</button>' +
          '<button class="fam-btn small danger" type="button" data-act="lconfirm" data-id="' + esc(it.id) + '">' + esc(T('Quitar', 'Remove')) + '</button></div>';
      }
    }
    h += '</li>';
    if (v.admin && S.editScript && S.lineForm && !S.lineForm.id && S.lineForm.after === it.id) h += '<li class="nav-newline">' + lineForm() + '</li>';
    return h;
  }

  function lineForm() {
    var F = S.lineForm, v = V(), spoken = F.type === 'line' || F.type === 'song';
    var h = '<div class="nav-form" data-form="line">';
    h += '<fieldset class="nav-fs0"><legend>' + esc(T('Tipo', 'Type')) + '</legend><div class="nav-seg wide">' + E.TYPES.map(function (t) {
      return '<button type="button" data-act="lftype" data-v="' + t + '" aria-pressed="' + (F.type === t) + '">' + esc(W({ es: TYPE[t][0], en: TYPE[t][1] })) + '</button>';
    }).join('') + '</div></fieldset>';
    var lbl = { scene: T('Título de la escena', 'Scene heading'), stage: T('Indicación (se lee en cursiva)', 'Stage direction (shown in italics)'), line: T('Lo que dice', 'What they say'), song: T('Título de la canción', 'Song title') }[F.type];
    h += '<label class="nav-lbl" for="nav-lf-text">' + esc(lbl) + '</label>' +
      (F.type === 'line' || F.type === 'stage'
        ? '<textarea class="fam-input nav-ta" id="nav-lf-text" rows="3" maxlength="600" data-lf="text">' + esc(F.text) + '</textarea>'
        : '<input class="fam-input" id="nav-lf-text" type="text" maxlength="' + (F.type === 'song' ? 120 : 600) + '" data-lf="text" value="' + esc(F.text) + '">');
    if (spoken) {
      h += '<fieldset class="nav-fs"><legend>' + esc(F.type === 'song' ? T('Quién la canta', 'Who sings it') : T('Quién lo dice', 'Who says it')) + '</legend>';
      if (!v.roles.length) h += '<p class="fam-note">' + esc(T('Todavía no hay papeles: agrégalos en «Reparto».', 'No roles yet: add them under "Cast".')) + '</p>';
      E.GROUPS.forEach(function (g) {
        var rs = v.roles.filter(function (r) { return r.group === g.id; });
        if (!rs.length) return;
        h += '<div class="nav-chips"><span class="nav-chipg">' + esc(W(g)) + '</span>' +
          '<label class="nav-chip all' + (F.groups.indexOf(g.id) >= 0 ? ' on' : '') + '"><input type="checkbox" data-lfg="' + g.id + '"' + (F.groups.indexOf(g.id) >= 0 ? ' checked' : '') + '><span>' + esc(T('Todos', 'All')) + '</span></label>' +
          rs.map(function (r) {
            var on = F.roles.indexOf(r.id) >= 0;
            return '<label class="nav-chip' + (on ? ' on' : '') + '"><input type="checkbox" data-lfr="' + esc(r.id) + '"' + (on ? ' checked' : '') + '><span>' + esc(r.name) + '</span></label>';
          }).join('') + '</div>';
      });
      h += '</fieldset><label class="nav-lbl" for="nav-lf-label">' + esc(T('Cómo se nombra en el guion (opcional)', 'How the script names them (optional)')) + '</label>' +
        '<input class="fam-input" id="nav-lf-label" type="text" maxlength="60" data-lf="label" value="' + esc(F.label) + '" placeholder="' + esc(T('Por ejemplo: Pastores restantes', 'For example: The other shepherds')) + '">';
    }
    if (F.type === 'song') {
      h += '<label class="nav-lbl" for="nav-lf-lyrics">' + esc(T('Letra (opcional)', 'Lyrics (optional)')) + '</label><textarea class="fam-input nav-ta" id="nav-lf-lyrics" rows="6" maxlength="4000" data-lf="lyrics">' + esc(F.lyrics) + '</textarea>';
    }
    h += '<div class="fam-row"><button class="fam-btn small" type="button" data-act="lfsave"' + (S.busy ? ' disabled' : '') + '>' + esc(T('Guardar', 'Save')) + '</button>' +
      '<button class="fam-btn small ghost" type="button" data-act="lfcancel">' + esc(T('Cancelar', 'Cancel')) + '</button></div>';
    return h + '</div>';
  }

  function pageScript() {
    var v = V();
    var key = S.who || defaultWho(true);
    var sel = key !== 'all' ? choice(key) : null;
    if (!sel) key = 'all';
    var h = '<section class="fam-sec nav-scriptsec">';
    h += '<div class="nav-tools nav-noprint"><div class="nav-pick"><label class="nav-lbl" for="nav-who-who">' + esc(T('Ver', 'Show')) + '</label>' + whoSelect(key, 'who', true) + '</div>' +
      '<div class="fam-row"><button class="fam-btn small ghost" type="button" data-act="print">' + esc(T('Imprimir', 'Print')) + '</button>' +
      (v.admin ? '<label class="fam-switch nav-switch"><input type="checkbox" data-act="editscript"' + (S.editScript ? ' checked' : '') + '><span>' + esc(T('Editar el guion', 'Edit the script')) + '</span></label>' : '') + '</div></div>';
    if (sel) {
      var people = sel.people.length ? sel.people : [{ p: null, roleIds: sel.roleIds }];
      h += '<div class="nav-count" role="status">' + people.map(function (x) {
        var n = E.count(v.script, x.roleIds, v.roles);
        return '<p>' + esc(countText(x.p ? callName(x.p) : sel.label, n)) + (x.p ? ' <small>' + esc(x.roleIds.map(function (id) { return role(id).name; }).join(', ')) + '</small>' : '') + '</p>';
      }).join('') + '</div>';
    }
    h += '<h2 class="nav-print-title">' + esc(v.settings.title) + '</h2>';
    if (!v.script.length) {
      h += '<p class="fam-empty">' + esc(v.admin ? T('El guion está vacío. Activa «Editar el guion» y agrega la primera escena.', 'The script is empty. Turn on "Edit the script" and add the first scene.') : T('El guion todavía no está.', 'The script is not here yet.')) + '</p>';
    }
    h += '<ol class="nav-script' + (sel ? ' picked' : '') + '">';
    if (v.admin && S.editScript) {
      h += S.lineForm && !S.lineForm.id && S.lineForm.after === null ? '<li class="nav-newline">' + lineForm() + '</li>'
        : '<li class="nav-addtop nav-noprint"><button class="fam-btn small ghost" type="button" data-act="ladd" data-after="">' + esc(v.script.length ? T('Agregar al principio', 'Add at the start') : T('Agregar la primera parte', 'Add the first part')) + '</button></li>';
    }
    h += v.script.map(function (it, i) { return scriptItem(it, i, sel); }).join('') + '</ol>';
    return h + '</section>';
  }

  // The default "who": my roles (and my kids'), else the whole script. Practice is one
  // person or one role at a time: the first of mine, else nobody until one is picked.
  function defaultWho(forScript) {
    var c = choices();
    for (var i = 0; i < c.length; i++) if (c[i].mine && (forScript || c[i].key !== 'mine')) return c[i].key;
    return forScript ? 'all' : null;
  }
  function practiceSel() {
    var key = S.pr.who || defaultWho(false);
    return key && key !== 'mine' ? choice(key) : null;
  }

  // ---------------------------------------------------------------
  // Ensayar
  // ---------------------------------------------------------------
  function canSpeak() { return typeof window.speechSynthesis !== 'undefined' && typeof window.SpeechSynthesisUtterance === 'function'; }
  function speak(text) {
    if (!canSpeak()) return false;
    try {
      var u = new window.SpeechSynthesisUtterance(text);
      u.lang = 'es-CL';
      var vs = window.speechSynthesis.getVoices ? window.speechSynthesis.getVoices() : [];
      var es = (vs || []).filter(function (x) { return /^es(-|_|$)/i.test(x.lang || ''); });
      var best = es.filter(function (x) { return /^es[-_](CL|419|MX|US)/i.test(x.lang); })[0] || es[0];
      if (best) { u.voice = best; u.lang = best.lang; }
      u.rate = 0.95;
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(u);
      return true;
    } catch (e) { return false; }
  }

  function pagePractice() {
    var v = V();
    var sel = practiceSel();
    var h = '<section class="fam-sec nav-practice">';
    if (!v.roles.length || !v.script.length) return h + '<p class="fam-empty">' + esc(T('Para ensayar hacen falta el reparto y el guion.', 'Practice needs the cast and the script.')) + '</p></section>';
    h += '<div class="nav-pick"><label class="nav-lbl" for="nav-who-prwho">' + esc(T('¿Quién ensaya?', 'Who is practising?')) + '</label>' + whoSelect(sel ? sel.key : '', 'prwho', false) + '</div>';
    if (!sel) return h + '<p class="fam-empty">' + esc(T('Elige un papel o una persona.', 'Pick a role or a person.')) + '</p></section>';
    var cards = E.practice(v.script, sel.roleIds, v.roles);
    if (!cards.length) return h + '<p class="fam-empty">' + esc(T(sel.label + ' no tiene líneas en el guion.', sel.label + ' has no lines in the script.')) + '</p></section>';
    var i = Math.max(0, Math.min(S.pr.i, cards.length - 1)), c = cards[i];
    S.pr.i = i;
    h += '<div class="nav-card">';
    h += '<p class="nav-pos">' + esc(T('Línea ' + (i + 1) + ' de ' + cards.length, 'Line ' + (i + 1) + ' of ' + cards.length)) + (c.scene ? ' · ' + esc(c.scene) : '') + '</p>';
    if (c.cue) {
      var cw = whoText(c.cue.item) || T('alguien', 'someone');
      var cueText = c.cue.item.type === 'song' ? T('(canción) ', '(song) ') + c.cue.item.text : c.cue.item.text;
      h += '<div class="nav-cue"><p class="nav-cuewho">' + esc(T('Antes dice ', 'Before you, ')) + '<b>' + esc(cw) + '</b>' + esc(T(':', ' says:')) + '</p>' +
        '<p class="nav-cuetext">' + esc(cueText) + '</p>' +
        (canSpeak() ? '<button class="fam-btn small ghost nav-listen" type="button" data-act="listen">' + A.icon.speaker + esc(T('Escuchar', 'Listen')) + '</button>' : '') + '</div>';
    } else {
      h += '<div class="nav-cue first"><p class="nav-cuetext">' + esc(T('¡Empiezas tú! Es lo primero que se dice en la obra.', 'You start! It is the first thing said in the play.')) + '</p></div>';
    }
    if (c.stage.length) h += '<p class="nav-pstage"><i>' + esc(c.stage.join(' ')) + '</i></p>';
    var me = c.item, mw = whoText(me);
    h += '<div class="nav-myline' + (S.pr.shown ? ' shown' : '') + '">';
    if (S.pr.shown) {
      h += '<p class="nav-mywho">' + esc(mw) + '</p>' + (me.type === 'song'
        ? '<p class="nav-mytext">' + A.icon.note + esc(me.text) + '</p>' + (me.lyrics ? '<p class="nav-lyrics">' + esc(me.lyrics) + '</p>' : '')
        : '<p class="nav-mytext">' + esc(me.text) + '</p>') +
        '<button class="fam-btn small ghost" type="button" data-act="hide">' + esc(T('Ocultar', 'Hide')) + '</button>';
    } else h += '<button class="fam-btn nav-reveal" type="button" data-act="reveal">' + esc(T('Ver mi línea', 'Show my line')) + '</button>';
    h += '</div></div>';
    h += '<div class="fam-row nav-prnav"><button class="fam-btn ghost" type="button" data-act="prev"' + (i === 0 ? ' disabled' : '') + '>' + esc(T('Anterior', 'Previous')) + '</button>' +
      '<button class="fam-btn" type="button" data-act="next"' + (i === cards.length - 1 ? ' disabled' : '') + '>' + esc(T('Siguiente', 'Next')) + '</button></div>';
    return h + '</section>';
  }

  // ---------------------------------------------------------------
  // El día
  // ---------------------------------------------------------------
  function pageDay() {
    var v = V(), s = v.settings, h = '';
    h += '<section class="fam-sec nav-info"><dl>' +
      '<div><dt>' + esc(T('Cuándo', 'When')) + '</dt><dd>' + esc(dayLong(s.date) + (s.time ? ' · ' + s.time : '')) + '</dd></div>' +
      (s.place ? '<div><dt>' + esc(T('Dónde', 'Where')) + '</dt><dd>' + esc(s.place) + (s.mapUrl && /^https:\/\//i.test(s.mapUrl) ? ' <a class="fam-link nav-map" href="' + esc(s.mapUrl) + '" target="_blank" rel="noopener">' + A.icon.pin + esc(T('Ver mapa', 'Map')) + '</a>' : '') + '</dd></div>' : '') +
      '</dl>';
    if (s.program.length) {
      h += '<h2 class="fam-h2">' + esc(T('Programa', 'Program')) + '</h2><ol class="nav-program">' + s.program.map(function (p) {
        return '<li><b>' + esc(p.time || '') + '</b><span>' + esc(p.text) + '</span></li>';
      }).join('') + '</ol>';
    } else if (v.admin) h += '<p class="fam-note">' + esc(T('Agrega el programa del día en «Ajustes».', 'Add the day\'s program under "Settings".')) + '</p>';
    h += '</section>';

    // Who brings what
    h += '<section class="fam-sec nav-bring" aria-labelledby="nav-bring-h"><h2 class="fam-h2" id="nav-bring-h">' + esc(T('¿Quién trae qué?', 'Who brings what?')) + '</h2>';
    if (!v.bring.length) h += '<p class="fam-empty">' + esc(v.admin ? T('Agrega lo que hace falta: ensaladas, postre, hielo…', 'Add what is needed: salads, dessert, ice…') : T('Todavía no hay lista. Puedes agregar algo que vas a llevar.', 'No list yet. You can add something you will bring.')) + '</p>';
    else h += '<ul class="nav-blist">' + v.bring.map(function (b) {
      var p = b.by ? person(b.by) : null;
      var st = b.mine ? '<span class="nav-bwho me">' + A.icon.check + esc(T('Lo llevas tú', 'You bring it')) + '</span>'
        : p ? '<span class="nav-bwho">' + esc(T('Lo lleva ', 'Brought by ') + p.name) + guestTag(p) + '</span>'
        : '<span class="nav-bwho none">' + esc(T('Nadie todavía', 'Nobody yet')) + '</span>';
      var acts = '';
      if (!b.by && person(v.me)) acts += '<button class="fam-btn small" type="button" data-act="claim" data-id="' + esc(b.id) + '">' + esc(T('Lo llevo yo', 'I\'ll bring it')) + '</button>';
      if (b.mine || (b.by && v.admin)) acts += '<button class="fam-btn small ghost" type="button" data-act="release" data-id="' + esc(b.id) + '">' + esc(b.mine ? T('Ya no lo llevo', 'I can\'t bring it') : T('Dejar libre', 'Free it')) + '</button>';
      if (v.admin || b.own) acts += '<button class="fam-btn small danger" type="button" data-act="bdel" data-id="' + esc(b.id) + '" aria-label="' + esc(T('Quitar ', 'Remove ') + b.text) + '">' + esc(T('Quitar', 'Remove')) + '</button>';
      // the organizer says who brings it: anyone on the roster, guests included
      var pick = v.admin ? '<label class="nav-lbl" for="nav-bby-' + esc(b.id) + '">' + esc(T('Quién lo trae', 'Who brings it')) + '</label>' +
        '<select class="fam-input" id="nav-bby-' + esc(b.id) + '" data-bby="' + esc(b.id) + '"><option value="">' + esc(T('Nadie todavía', 'Nobody yet')) + '</option>' +
        peopleOptions(b.by, function (q) { return q.name; }) + '</select>' : '';
      return '<li class="nav-bitem' + (b.by ? ' taken' : '') + '"><div><b>' + esc(b.text) + '</b>' + (b.note ? '<small>' + esc(b.note) + '</small>' : '') + st + '</div>' + (acts ? '<div class="fam-row">' + acts + '</div>' : '') + (pick ? '<div class="nav-bby">' + pick + '</div>' : '') + '</li>';
    }).join('') + '</ul>';
    if (person(v.me) || v.admin) {
      h += '<div class="nav-badd"><label class="nav-lbl" for="nav-bring-new">' + esc(v.admin ? T('Agregar a la lista', 'Add to the list') : T('Agregar algo que voy a llevar', 'Add something I will bring')) + '</label>' +
        '<div class="nav-inline"><input class="fam-input" id="nav-bring-new" type="text" maxlength="60" data-bring="1" value="' + esc(S.bringText) + '" placeholder="' + esc(T('Por ejemplo: pan de pascua', 'For example: Christmas cake')) + '">' +
        '<button class="fam-btn small" type="button" data-act="badd"' + (S.busy ? ' disabled' : '') + '>' + esc(T('Agregar', 'Add')) + '</button></div>' +
        (v.admin ? '<p class="fam-note">' + esc(T('Lo que agregas queda libre para que alguien diga «Lo llevo yo».', 'What you add is open for someone to say "I\'ll bring it".')) + '</p>' : '') + '</div>';
    }
    return h + '</section>';
  }

  // ---------------------------------------------------------------
  // Other celebrations: another lunch the family goes to, whose
  // organizers hand the family a list; who in the family takes what
  // ---------------------------------------------------------------
  function other(id) { var v = V(); for (var i = 0; v && i < v.others.length; i++) if (v.others[i].id === id) return v.others[i]; return null; }
  function tabOther() { return S.tab && S.tab.indexOf('o:') === 0 ? other(S.tab.slice(2)) : null; }
  // How the family calls someone here: the nickname, else the given name (with the
  // surname's initial when two on the roster share it).
  function oName(p) {
    if (!p) return '';
    if (p.nick) return p.nick;
    var g = given(p.name), same = V().people.filter(function (q) { return given(q.name) === g; }).length;
    var w = String(p.name).trim().split(/\s+/);
    return same > 1 && w.length > 1 ? g + ' ' + w[1].charAt(0) + '.' : g;
  }
  function whenName(id) { for (var i = 0; i < E.WHEN.length; i++) if (E.WHEN[i].id === id) return W(E.WHEN[i]); return id; }
  var GROUP_HINTS = ['Aperitivo', 'Almuerzo', 'Postres', 'Bebestibles', 'Otros'];
  function oUrl(o, rest) { return edUrl('/others/' + encodeURIComponent(o.id) + (rest || '')); }

  function otherForm() {
    var F = S.oForm, k = F.id || 'new';
    var inp = function (f, type, extra) { return '<input class="fam-input" id="nav-of-' + f + '-' + k + '" type="' + type + '" data-of="' + f + '" value="' + esc(F[f]) + '"' + (extra || '') + '>'; };
    return '<div class="nav-form" data-form="other"><h3 class="nav-h3">' + esc(F.id ? T('Datos de la celebración', 'The celebration\'s details') : T('Nueva celebración', 'New celebration')) + '</h3>' +
      field(T('Nombre (es el de la pestaña)', 'Name (the tab\'s)'), inp('title', 'text', ' maxlength="40" placeholder="' + esc(T('Por ejemplo: Almuerzo en el campo', 'For example: Lunch in the country')) + '"'), 'nav-of-title-' + k) +
      '<div class="nav-grid2">' + field(T('Fecha', 'Date'), inp('date', 'date'), 'nav-of-date-' + k) + field(T('Hora', 'Time'), inp('time', 'time', ' step="300"'), 'nav-of-time-' + k) + '</div>' +
      field(T('Lugar', 'Place'), inp('place', 'text', ' maxlength="120"'), 'nav-of-place-' + k) +
      field(T('Nota (opcional)', 'Note (optional)'), '<textarea class="fam-input nav-ta" id="nav-of-note-' + k + '" rows="2" maxlength="200" data-of="note">' + esc(F.note) + '</textarea>', 'nav-of-note-' + k) +
      '<div class="fam-row"><button class="fam-btn small" type="button" data-act="osave"' + (S.busy ? ' disabled' : '') + '>' + esc(F.id ? T('Guardar', 'Save') : T('Agregar celebración', 'Add celebration')) + '</button>' +
      '<button class="fam-btn small ghost" type="button" data-act="ocancel">' + esc(T('Cancelar', 'Cancel')) + '</button></div></div>';
  }

  // The inline form of an item ('bring') or a task ('tasks').
  function itemForm(o) {
    var F = S.iForm, k = F.id || 'new', bring = F.list === 'bring';
    var h = '<div class="nav-form" data-form="oitem"><h3 class="nav-h3">' + esc(F.id ? T('Editar', 'Edit') : bring ? T('Agregar algo que llevar', 'Add something to bring') : T('Agregar una tarea', 'Add a task')) + '</h3>';
    if (bring) {
      var groups = E.groupsOf(o.bring).map(function (g) { return g.group; });
      GROUP_HINTS.forEach(function (g) { if (groups.indexOf(g) < 0) groups.push(g); });
      h += '<div class="nav-grid2">' + field(T('Grupo', 'Group'), '<input class="fam-input" id="nav-oi-group-' + k + '" type="text" maxlength="30" data-oi="group" list="nav-oi-groups" value="' + esc(F.group) + '"><datalist id="nav-oi-groups">' + groups.map(function (g) { return '<option value="' + esc(g) + '">'; }).join('') + '</datalist>', 'nav-oi-group-' + k) +
        field(T('Cantidad', 'Quantity'), '<input class="fam-input" id="nav-oi-qty-' + k + '" type="text" maxlength="30" data-oi="qty" value="' + esc(F.qty) + '" placeholder="' + esc(T('Por ejemplo: 6 kg', 'For example: 6 kg')) + '">', 'nav-oi-qty-' + k) + '</div>';
    } else {
      h += field(T('Cuándo', 'When'), '<select class="fam-input" id="nav-oi-when-' + k + '" data-oi="when">' + E.WHEN.map(function (w) { return '<option value="' + w.id + '"' + (F.when === w.id ? ' selected' : '') + '>' + esc(W(w)) + '</option>'; }).join('') + '</select>', 'nav-oi-when-' + k);
    }
    h += field(bring ? T('Qué', 'What') : T('Tarea', 'Task'), '<input class="fam-input" id="nav-oi-text-' + k + '" type="text" maxlength="80" data-oi="text" value="' + esc(F.text) + '">', 'nav-oi-text-' + k);
    h += field(T('Nota (opcional)', 'Note (optional)'), '<input class="fam-input" id="nav-oi-note-' + k + '" type="text" maxlength="120" data-oi="note" value="' + esc(F.note) + '">', 'nav-oi-note-' + k);
    if (!bring) h += '<label class="fam-switch"><input type="checkbox" data-oi-everyone="1"' + (F.everyone ? ' checked' : '') + '><span>' + esc(T('Es para todos', 'It is for everyone')) + '</span></label>';
    return h + '<div class="fam-row"><button class="fam-btn small" type="button" data-act="oisave"' + (S.busy ? ' disabled' : '') + '>' + esc(T('Guardar', 'Save')) + '</button>' +
      '<button class="fam-btn small ghost" type="button" data-act="oicancel">' + esc(T('Cancelar', 'Cancel')) + '</button></div></div>';
  }

  function oRow(o, list, x) {
    var v = V(), bring = list === 'bring', p = x.by ? person(x.by) : null, mineX = !!x.by && x.by === v.me;
    var ref = ' data-o="' + esc(o.id) + '" data-list="' + list + '" data-id="' + esc(x.id) + '"';
    if (S.iForm && S.iForm.oid === o.id && S.iForm.list === list && S.iForm.id === x.id) return '<li class="nav-orow editing">' + itemForm(o) + '</li>';
    var st = x.everyone ? '<span class="nav-bwho all">' + esc(T('Todos', 'Everyone')) + '</span>'
      : mineX ? '<span class="nav-bwho me">' + A.icon.check + esc(bring ? T('Lo llevas tú', 'You bring it') : T('Lo haces tú', 'You do it')) + '</span>'
      : p ? '<span class="nav-bwho">' + esc((bring ? T('Lo lleva ', 'Brought by ') : T('Lo hace ', 'Done by ')) + oName(p)) + guestTag(p) + '</span>'
      : x.by ? '<span class="nav-bwho">' + esc(T('Alguien que ya no está en la lista', 'Someone no longer on the list')) + '</span>'
      : '<span class="nav-bwho none">' + esc(T('Nadie todavía', 'Nobody yet')) + '</span>';
    var acts = '';
    if (!x.everyone && !x.by && person(v.me)) acts += '<button class="fam-btn small" type="button" data-act="oclaim"' + ref + '>' + esc(bring ? T('Lo llevo yo', 'I\'ll bring it') : T('Lo hago yo', 'I\'ll do it')) + '</button>';
    if (mineX || (x.by && v.admin)) acts += '<button class="fam-btn small ghost" type="button" data-act="orelease"' + ref + '>' + esc(mineX ? (bring ? T('Ya no lo llevo', 'I can\'t bring it') : T('Ya no lo hago', 'I can\'t do it')) : T('Dejar libre', 'Free it')) + '</button>';
    var adm = '';
    if (v.admin) {
      if (S.confirm === 'oi:' + list + ':' + x.id) {
        adm = '<div class="nav-confirm" role="group"><p>' + esc(T('¿Quitar «' + x.text + '»?', 'Remove "' + x.text + '"?')) + '</p><div class="fam-row">' +
          '<button class="fam-btn small danger" type="button" data-act="oidel"' + ref + '>' + esc(T('Sí, quitar', 'Yes, remove')) + '</button>' +
          '<button class="fam-btn small ghost" type="button" data-act="unconfirm">' + esc(T('No', 'No')) + '</button></div></div>';
      } else {
        var sid = 'nav-oby-' + list + '-' + esc(x.id);
        adm = '<div class="nav-bby"><label class="nav-lbl" for="' + sid + '">' + esc(bring ? T('Quién lo lleva', 'Who brings it') : T('Quién lo hace', 'Who does it')) + '</label>' +
          '<select class="fam-input" id="' + sid + '" data-oby="1"' + ref + '><option value="">' + esc(T('Nadie todavía', 'Nobody yet')) + '</option>' +
          (bring ? '' : '<option value="*"' + (x.everyone ? ' selected' : '') + '>' + esc(T('Todos', 'Everyone')) + '</option>') +
          peopleOptions(x.everyone ? '' : x.by, function (q) { return q.name; }) + '</select></div>' +
          '<div class="fam-row nav-admin-row"><button class="fam-btn small ghost" type="button" data-act="oiedit"' + ref + '>' + esc(T('Editar', 'Edit')) + '</button>' +
          '<button class="nav-icon" type="button" data-act="oimove" data-dir="-1"' + ref + ' aria-label="' + esc(T('Subir ', 'Move up ') + x.text) + '">' + A.icon.up + '</button>' +
          '<button class="nav-icon" type="button" data-act="oimove" data-dir="1"' + ref + ' aria-label="' + esc(T('Bajar ', 'Move down ') + x.text) + '">' + A.icon.down + '</button>' +
          '<button class="fam-btn small danger" type="button" data-act="oiconfirm"' + ref + '>' + esc(T('Quitar', 'Remove')) + '</button></div>';
      }
    }
    return '<li class="nav-bitem nav-orow' + (x.by || x.everyone ? ' taken' : '') + '" data-oi-row="' + esc(x.id) + '"><div><b>' + esc(x.text) + (x.qty ? ' <span class="nav-qty">' + esc(x.qty) + '</span>' : '') + '</b>' +
      (x.note ? '<small>' + esc(x.note) + '</small>' : '') + st + '</div>' + (acts ? '<div class="fam-row">' + acts + '</div>' : '') + adm + '</li>';
  }

  function importBox(o) {
    var I = S.imp && S.imp.oid === o.id ? S.imp : { oid: o.id, kind: 'bring', text: '', prev: null };
    var bring = I.kind === 'bring';
    var h = '<details class="nav-oimp nav-noprint"' + (S.imp && S.imp.oid === o.id && S.imp.open ? ' open' : '') + ' data-more="imp"><summary>' + esc(T('Importar lista', 'Import a list')) + '</summary>';
    h += '<fieldset class="nav-fs0"><legend class="nav-lbl">' + esc(T('¿Qué lista es?', 'Which list is it?')) + '</legend><div class="nav-seg wide two" role="group">' +
      '<button type="button" data-act="oimpkind" data-v="bring" aria-pressed="' + bring + '">' + esc(T('Qué llevamos', 'What we bring')) + '</button>' +
      '<button type="button" data-act="oimpkind" data-v="tasks" aria-pressed="' + !bring + '">' + esc(T('Qué hacemos', 'What we do')) + '</button></div></fieldset>';
    h += '<p class="fam-note">' + esc(bring
      ? T('Copia las filas de la planilla y pégalas aquí: una por línea, con las columnas grupo, qué, cantidad y nota (separadas por tabulación o «|»). Si el grupo está vacío, sigue el de arriba.', 'Copy the rows from the sheet and paste them here: one per line, with the columns group, what, quantity and note (separated by tabs or "|"). An empty group keeps the one above.')
      : T('Copia las filas de la planilla y pégalas aquí: una por línea, con las columnas momento (Antes, Durante, Después, Otros), tarea y nota. «TODOS» en otra columna: es para todos. Una línea con solo «ANTES» vale para las que siguen.', 'Copy the rows from the sheet and paste them here: one per line, with the columns moment (Antes, Durante, Después, Otros), task and note. "TODOS" in another column: it is for everyone. A line with just "ANTES" counts for the ones below.')) + '</p>';
    h += '<label class="nav-lbl" for="nav-imp-' + esc(o.id) + '">' + esc(T('Lista pegada', 'Pasted list')) + '</label><textarea class="fam-input nav-ta" id="nav-imp-' + esc(o.id) + '" rows="6" data-imp="1" placeholder="' + esc(bring ? 'Almuerzo | Pernil | 8 kg\nPostres | Fruta picada | 3 fuentes' : 'ANTES | Armar los toldos\nDURANTE | Cuidar la piscina (turno 1)\nDESPUÉS | Recoger y ordenar | TODOS') + '">' + esc(I.text) + '</textarea>';
    h += '<div class="fam-row"><button class="fam-btn small ghost" type="button" data-act="oimpprev">' + esc(T('Ver cómo queda', 'Preview')) + '</button></div>';
    if (I.prev) {
      var rows = I.prev.rows;
      if (!rows.length) h += '<p class="fam-msg err" role="alert">' + esc(T('No se leyó ninguna línea. Revisa las columnas.', 'No line could be read. Check the columns.')) + '</p>';
      else {
        h += '<div class="nav-iprev" role="status"><p><b>' + esc(T(rows.length + (rows.length === 1 ? ' línea lista' : ' líneas listas') + ' para agregar', rows.length + (rows.length === 1 ? ' line' : ' lines') + ' ready to add')) + '</b>' +
          (I.prev.skipped ? ' · ' + esc(T(I.prev.skipped + ' sin leer', I.prev.skipped + ' not read')) : '') + '</p><ol>' + rows.map(function (r) {
            return '<li>' + (bring ? '<span class="nav-ipg">' + esc(r.group) + '</span> <b>' + esc(r.text) + '</b>' + (r.qty ? ' <span class="nav-qty">' + esc(r.qty) + '</span>' : '')
              : '<span class="nav-ipg">' + esc(whenName(r.when)) + '</span> <b>' + esc(r.text) + '</b>' + (r.everyone ? ' <span class="nav-qty">' + esc(T('Todos', 'Everyone')) + '</span>' : '')) +
              (r.note ? ' <small>' + esc(r.note) + '</small>' : '') + '</li>';
          }).join('') + '</ol></div>' +
          '<div class="fam-row"><button class="fam-btn small" type="button" data-act="oimpsave"' + (S.busy ? ' disabled' : '') + '>' + esc(T('Agregar ' + rows.length, 'Add ' + rows.length)) + '</button>' +
          '<button class="fam-btn small ghost" type="button" data-act="oimpcancel">' + esc(T('Cancelar', 'Cancel')) + '</button></div>';
      }
    }
    return h + '</details>';
  }

  function pageOther(o) {
    var v = V(), sh = E.shares(o), h = '';
    // the details
    h += '<section class="fam-sec nav-info nav-oinfo" aria-labelledby="nav-o-h"><h2 class="fam-h2" id="nav-o-h">' + esc(o.title) + '</h2>';
    if (S.oForm && S.oForm.id === o.id) h += otherForm();
    else {
      var when = [dayLong(o.date), o.time].filter(Boolean).join(' · ');
      h += '<dl>' + (when ? '<div><dt>' + esc(T('Cuándo', 'When')) + '</dt><dd>' + esc(when) + '</dd></div>' : '') +
        (o.place ? '<div><dt>' + esc(T('Dónde', 'Where')) + '</dt><dd>' + esc(o.place) + '</dd></div>' : '') + '</dl>' +
        (o.note ? '<p class="nav-onote">' + esc(o.note) + '</p>' : '');
      if (v.admin) {
        h += S.confirm === 'other:' + o.id
          ? '<div class="nav-confirm" role="group"><p>' + esc(T('¿Quitar «' + o.title + '» con toda su lista?', 'Remove "' + o.title + '" and its whole list?')) + '</p><div class="fam-row">' +
            '<button class="fam-btn small danger" type="button" data-act="odel" data-o="' + esc(o.id) + '">' + esc(T('Sí, quitar', 'Yes, remove')) + '</button>' +
            '<button class="fam-btn small ghost" type="button" data-act="unconfirm">' + esc(T('No', 'No')) + '</button></div></div>'
          : '<div class="fam-row nav-admin-row nav-noprint"><button class="fam-btn small ghost" type="button" data-act="oedit" data-o="' + esc(o.id) + '">' + esc(T('Editar datos', 'Edit details')) + '</button>' +
            '<button class="fam-btn small danger" type="button" data-act="oconfirm" data-o="' + esc(o.id) + '">' + esc(T('Quitar celebración', 'Remove celebration')) + '</button></div>';
      }
    }
    h += '</section>';

    // who takes what, and how many are still free
    var total = o.bring.length + o.tasks.length;
    h += '<section class="fam-sec nav-oshare" aria-labelledby="nav-osum-h"><h2 class="fam-h2" id="nav-osum-h">' + esc(T('Quién lleva y hace qué', 'Who brings and does what')) + '</h2>';
    if (!total) h += '<p class="fam-empty">' + esc(v.admin ? T('La lista está vacía. Agrega lo que hay que llevar y las tareas, o pega la lista de la planilla con «Importar lista».', 'The list is empty. Add what to bring and the tasks, or paste the sheet\'s list with "Import a list".') : T('Todavía no hay lista. El organizador la está preparando.', 'No list yet. The organizer is getting it ready.')) + '</p>';
    else {
      h += '<p class="nav-opend' + (sh.pending ? '' : ' ok') + '">' + (sh.pending ? esc(T('Faltan ' + sh.pending, sh.pending + ' still free')) : A.icon.check + esc(T('¡Todo repartido!', 'All taken!'))) + '</p>';
      if (sh.people.length) {
        var ppl = sh.people.slice().sort(function (a, b) { return (a.member === v.me ? -1 : 0) - (b.member === v.me ? -1 : 0); });
        h += '<ul class="nav-oppl">' + ppl.map(function (s) {
          var p = person(s.member), what = s.bring.map(function (b) { return b.text; }).concat(s.tasks.map(function (t) { return t.text; }));
          return '<li' + (s.member === v.me ? ' class="me"' : '') + '><b>' + esc(s.member === v.me ? T('Tú', 'You') : p ? oName(p) : '?') + ':</b> ' + esc(what.join(', ')) + '</li>';
        }).join('') + '</ul>';
      }
      if (sh.everyone) h += '<p class="fam-note">' + esc(T(sh.everyone === 1 ? '1 tarea es de todos.' : sh.everyone + ' tareas son de todos.', sh.everyone === 1 ? '1 task is for everyone.' : sh.everyone + ' tasks are for everyone.')) + '</p>';
    }
    h += '</section>';

    // what we bring, by group
    var addBtn = function (list) {
      if (!v.admin) return '';
      if (S.iForm && S.iForm.oid === o.id && S.iForm.list === list && !S.iForm.id) return itemForm(o);
      return '<div class="fam-row nav-noprint"><button class="fam-btn small ghost" type="button" data-act="oiadd" data-o="' + esc(o.id) + '" data-list="' + list + '">' + esc(list === 'bring' ? T('Agregar algo que llevar', 'Add something to bring') : T('Agregar una tarea', 'Add a task')) + '</button></div>';
    };
    h += '<section class="fam-sec nav-obring" aria-labelledby="nav-obring-h"><h2 class="fam-h2" id="nav-obring-h">' + esc(T('Qué llevamos', 'What we bring')) + '</h2>';
    if (!o.bring.length) h += '<p class="fam-note">' + esc(T('Nada que llevar todavía.', 'Nothing to bring yet.')) + '</p>';
    E.groupsOf(o.bring).forEach(function (g) {
      h += '<h3 class="nav-ogroup">' + esc(g.group) + '</h3><ul class="nav-blist">' + g.items.map(function (b) { return oRow(o, 'bring', b); }).join('') + '</ul>';
    });
    h += addBtn('bring') + '</section>';

    // what we do, by moment
    h += '<section class="fam-sec nav-otasks" aria-labelledby="nav-otasks-h"><h2 class="fam-h2" id="nav-otasks-h">' + esc(T('Qué hacemos', 'What we do')) + '</h2>';
    if (!o.tasks.length) h += '<p class="fam-note">' + esc(T('No hay tareas todavía.', 'No tasks yet.')) + '</p>';
    E.WHEN.forEach(function (w) {
      var list = o.tasks.filter(function (t) { return t.when === w.id; });
      if (list.length) h += '<h3 class="nav-ogroup">' + esc(W(w)) + '</h3><ul class="nav-blist">' + list.map(function (t) { return oRow(o, 'tasks', t); }).join('') + '</ul>';
    });
    h += addBtn('tasks') + '</section>';

    if (v.admin) h += '<section class="fam-sec nav-oadmin">' + importBox(o) + '</section>';
    return h;
  }

  // In Ajustes: the other celebrations, and "Agregar celebración".
  function othersSettings() {
    var v = V(), h = '<section class="fam-sec nav-osettings" aria-labelledby="nav-os-h"><h2 class="fam-h2" id="nav-os-h">' + esc(T('Otras celebraciones', 'Other celebrations')) + '</h2>' +
      '<p class="fam-note">' + esc(T('Otro almuerzo de Navidad al que va la familia, con la lista que mandan sus organizadores: qué llevar y qué tareas hay. Cada una tiene su pestaña, y la familia se la reparte ahí.', 'Another Christmas lunch the family goes to, with the list its organizers send: what to bring and the tasks. Each gets its own tab, where the family splits it up.')) + '</p>';
    if (v.others.length) h += '<ul class="nav-olist">' + v.others.map(function (o) {
      return '<li><button class="fam-btn small ghost" type="button" data-act="tab" data-tab="o:' + esc(o.id) + '">' + esc(o.title) + '</button></li>';
    }).join('') + '</ul>';
    if (S.oForm && !S.oForm.id) h += otherForm();
    else if (v.others.length < 5) h += '<div class="fam-row"><button class="fam-btn small" type="button" data-act="oadd">' + esc(T('Agregar celebración', 'Add a celebration')) + '</button></div>';
    else h += '<p class="fam-note">' + esc(T('Hasta 5 celebraciones.', 'Up to 5 celebrations.')) + '</p>';
    return h + '</section>';
  }

  // ---------------------------------------------------------------
  // Ajustes (admins)
  // ---------------------------------------------------------------
  function setDraft() {
    if (S.set) return S.set;
    var v = V();
    var s = v && !S.newEd ? v.settings : { title: '', date: '', time: '', place: '', mapUrl: '', closet: v ? v.settings.closet : '', program: [] };
    S.set = JSON.parse(JSON.stringify(s));
    if (!v || S.newEd) {
      var y = new Date().getFullYear() + (v ? 1 : 0);
      if (v && Number(v.id) >= y) y = Number(v.id) + 1;
      S.set.date = y + '-12-24'; S.set.title = T('Navidad ', 'Christmas ') + y; S.set.copy = !!v;
    }
    return S.set;
  }
  function field(label, html, id) { return '<div class="nav-field"><label class="nav-lbl" for="' + id + '">' + esc(label) + '</label>' + html + '</div>'; }
  function pageSettings() {
    var D = setDraft(), v = V(), creating = !v || S.newEd;
    var inp = function (k, type, extra) { return '<input class="fam-input" id="nav-s-' + k + '" type="' + type + '" data-s="' + k + '" value="' + esc(D[k]) + '"' + (extra || '') + '>'; };
    var h = '<section class="fam-sec nav-settings"><h2 class="fam-h2">' + esc(creating ? T('Preparar la Navidad', 'Set up Christmas') : T('Ajustes del día', 'The day\'s settings')) + '</h2>';
    if (creating) h += '<p class="fam-note">' + esc(T('Una Navidad por año. Después armas el reparto, el guion y la lista de qué traer.', 'One Christmas a year. Then you set up the cast, the script and what to bring.')) + '</p>';
    h += field(T('Título', 'Title'), inp('title', 'text', ' maxlength="80"'), 'nav-s-title');
    h += '<div class="nav-grid2">' + field(T('Fecha', 'Date'), inp('date', 'date'), 'nav-s-date') + field(T('Hora', 'Time'), inp('time', 'time', ' step="300"'), 'nav-s-time') + '</div>';
    h += field(T('Lugar', 'Place'), inp('place', 'text', ' maxlength="120"'), 'nav-s-place');
    h += field(T('Enlace al mapa (https, opcional)', 'Map link (https, optional)'), inp('mapUrl', 'url', ' maxlength="500" placeholder="https://maps.google.com/…"'), 'nav-s-mapUrl');
    h += field(T('Dónde hay disfraces guardados (opcional)', 'Where costumes are kept (optional)'), inp('closet', 'text', ' maxlength="60" placeholder="' + esc(T('Por ejemplo: Casa de los abuelos', 'For example: the grandparents\' house')) + '"'), 'nav-s-closet') +
      '<p class="fam-note">' + esc(T('Con esto, cada cosa del disfraz puede marcarse «Lo saco de …».', 'With it, each costume item can be marked "Getting it from …".')) + '</p>';
    h += '<fieldset class="nav-fs"><legend>' + esc(T('Programa del día', 'The day\'s program')) + '</legend><ul class="nav-plist">' + D.program.map(function (p, i) {
      return '<li><input class="fam-input nav-ptime" type="time" step="300" data-p="' + i + '" data-pk="time" value="' + esc(p.time) + '" aria-label="' + esc(T('Hora', 'Time')) + '">' +
        '<input class="fam-input" type="text" maxlength="120" data-p="' + i + '" data-pk="text" value="' + esc(p.text) + '" aria-label="' + esc(T('Qué pasa', 'What happens')) + '">' +
        '<button class="nav-icon" type="button" data-act="pdel" data-i="' + i + '" aria-label="' + esc(T('Quitar', 'Remove')) + '">&times;</button></li>';
    }).join('') + '</ul>' + (D.program.length < 30 ? '<button class="fam-btn small ghost" type="button" data-act="padd">' + esc(T('Agregar al programa', 'Add to the program')) + '</button>' : '') + '</fieldset>';
    if (creating && v) {
      h += '<label class="fam-switch"><input type="checkbox" data-s-copy="1"' + (D.copy ? ' checked' : '') + '><span>' + esc(T('Copiar los papeles y el guion de ' + v.id + ' (sin asignar a nadie)', 'Copy the roles and script of ' + v.id + ' (nobody cast)')) + '</span></label>';
    }
    h += '<div class="fam-row"><button class="fam-btn" type="button" data-act="ssave"' + (S.busy ? ' disabled' : '') + '>' + esc(creating ? T('Crear', 'Create') : T('Guardar ajustes', 'Save settings')) + '</button>' +
      (creating && v ? '<button class="fam-btn ghost" type="button" data-act="snewcancel">' + esc(T('Cancelar', 'Cancel')) + '</button>' : '') +
      (!creating ? '<button class="fam-btn ghost" type="button" data-act="newed">' + esc(T('Una Navidad nueva (otro año)', 'A new Christmas (another year)')) + '</button>' : '') + '</div>';
    return h + '</section>' + (!creating ? othersSettings() : '');
  }

  // ---------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------
  function render() {
    document.documentElement.lang = lang() === 'en' ? 'en' : 'es';
    document.title = T('Navidad · Familia', 'Christmas · Family');
    if (S.err) {
      root.innerHTML = top() + '<section class="fam-hello"><h1>' + esc(T('No se pudo cargar la Navidad', 'Christmas could not be loaded')) + '</h1><p>' + esc(T('Revisa la conexión y vuelve a intentarlo.', 'Check the connection and try again.')) + '</p><button class="fam-btn" type="button" data-act="reload">' + esc(T('Recargar', 'Reload')) + '</button></section>';
      return;
    }
    if (S.loading) { root.innerHTML = top() + '<p class="fam-loading">' + esc(T('Cargando…', 'Loading…')) + '</p>'; return; }
    var v = V();
    if (!v) {
      root.innerHTML = top() + hero() + message() + (S.me.isAdmin ? pageSettings() : '<p class="fam-empty">' + esc(T('Todavía no hay nada. El organizador está preparando la Navidad: el reparto, el guion y el día.', 'Nothing here yet. The organizer is getting Christmas ready: the cast, the script and the day.')) + '</p>');
      return;
    }
    if (S.tab === 'afiche' && !v.flyer && !v.admin) S.tab = 'reparto';
    var ot = tabOther();
    if (S.tab && S.tab.indexOf('o:') === 0 && !ot) S.tab = 'reparto';   // a celebration just removed
    // the tab opened, for the site's Actividad (js/family-seen.js): once each time it changes;
    // any other celebration's tab is just "otra" (its title stays here)
    if (S.tab !== S.seenTab) { S.seenTab = S.tab; if (typeof window.zsSeen === 'function') window.zsSeen('navidad', 'tab', ot ? 'otra' : S.tab === 'ajustes' && !v.admin ? 'reparto' : S.tab); }
    var body = ot ? pageOther(ot) : S.tab === 'afiche' ? pageFlyer() : S.tab === 'guion' ? pageScript() : S.tab === 'ensayar' ? pagePractice() : S.tab === 'dia' ? pageDay() : S.tab === 'ajustes' && v.admin ? pageSettings() : pageCast();
    root.innerHTML = top() + hero() + tabs() + message() + '<div class="nav-page">' + body + '</div>';
    // a phone: with a celebration's tab or two the row scrolls; keep the open tab in sight
    var nav = root.querySelector('.nav-tabs'), on = nav && nav.querySelector('.on');
    if (on && nav.scrollWidth > nav.clientWidth) {
      var nb = nav.getBoundingClientRect(), ob = on.getBoundingClientRect();
      if (ob.right > nb.right || ob.left < nb.left) nav.scrollLeft += ob.left - nb.left - 12;
    }
  }

  function elsewhere() {
    root.innerHTML = '<section class="fam-hello"><h1>Navidad</h1>' +
      '<p>Esta página es parte del sitio de la familia en apps.rozavala.com. · This page belongs to the family site at apps.rozavala.com.</p>' +
      '<a class="fam-btn" href="index.html">Ir a las apps · Go to the apps</a></section>';
  }

  // ---------------------------------------------------------------
  // Actions
  // ---------------------------------------------------------------
  function errText(e) {
    if (e && e.status === 403) return T('No tienes permiso para eso.', 'You are not allowed to do that.');
    if (e && e.status === 409) return T('No se pudo: ', 'Not possible: ') + (e.message || '');
    if (e && e.status === 413) return T('La imagen es demasiado grande (máximo 8 MB).', 'The picture is too large (8 MB at most).');
    if (e && e.status === 415) return T('El afiche tiene que ser una imagen JPEG, PNG o WebP.', 'The poster must be a JPEG, PNG or WebP picture.');
    return T('No se pudo guardar: ', 'It could not be saved: ') + ((e && e.message) || '');
  }
  function took(v, okText) {
    if (v && v.view !== undefined) { S.editions = v.editions || S.editions; S.v = v.view; }
    else if (v && v.roles) S.v = v;
    if (S.v && S.editions.indexOf(S.v.id) < 0) { S.editions.push(S.v.id); S.editions.sort(); }
    S.busy = false;
    S.msg = okText ? { text: okText } : null;
    render();
  }
  function failed(e) { S.busy = false; S.msg = { err: 1, text: errText(e) }; render(); }
  function act(method, url, body, okText) {
    if (S.busy) return Promise.reject(new Error('busy'));
    S.busy = true; S.msg = null;
    return api(method, url, body).then(function (v) { took(v, okText); return v; }, function (e) { failed(e); throw e; });
  }
  function edUrl(rest) { return '/api/family/navidad/' + encodeURIComponent(S.v.id) + rest; }
  function noop() {}

  function openRoleForm(r) {
    S.roleForm = r
      ? { id: r.id, name: r.name, group: r.group, art: r.art, member: r.member || '', costume: r.costume.map(function (c) { return { id: c.id, text: c.text }; }), newItem: '' }
      : { id: null, name: '', group: 'otros', art: 'otro', member: '', costume: [], newItem: '' };
    S.confirm = null;
  }
  function saveRole() {
    var F = S.roleForm;
    if (F.newItem && F.newItem.trim() && F.costume.length < 20) { F.costume.push({ text: F.newItem.trim() }); F.newItem = ''; }
    if (!String(F.name).trim()) { S.msg = { err: 1, text: T('El papel necesita un nombre.', 'The role needs a name.') }; render(); return; }
    var body = {
      name: F.name, group: F.group, art: F.art, member: F.member || null,
      costume: F.costume.filter(function (c) { return String(c.text).trim(); }).map(function (c) { return c.id ? { id: c.id, text: c.text } : { text: c.text }; })
    };
    var req = F.id ? act('PUT', edUrl('/roles/' + encodeURIComponent(F.id)), body, T('Papel guardado.', 'Role saved.'))
      : act('POST', edUrl('/roles'), body, T('Papel agregado: ', 'Role added: ') + F.name);
    req.then(function () { S.roleForm = null; render(); }, noop);
  }
  function moveRole(id, dir) {
    var v = V(), r = role(id), i = v.roles.indexOf(r), j = i + dir;
    // the next role of the same group, so the poster order changes
    while (j >= 0 && j < v.roles.length && v.roles[j].group !== r.group) j += dir;
    if (j < 0 || j >= v.roles.length) return;
    act('PUT', edUrl('/roles/' + encodeURIComponent(id)), { pos: j }).catch(noop);
  }

  function openLineForm(it, after) {
    S.lineForm = it
      ? { id: it.id, type: it.type, text: it.text, roles: it.roles.slice(), groups: it.groups.slice(), label: it.label, lyrics: it.lyrics }
      : { id: null, after: after, type: 'line', text: '', roles: [], groups: [], label: '', lyrics: '' };
    S.confirm = null;
  }
  function saveLine() {
    var F = S.lineForm;
    if (!String(F.text).trim()) { S.msg = { err: 1, text: T('Falta el texto.', 'The text is missing.') }; render(); return; }
    var body = { type: F.type, text: F.text, roles: F.roles, groups: F.groups, label: F.label };
    if (F.type === 'song') body.lyrics = F.lyrics;
    var req;
    if (F.id) req = act('PUT', edUrl('/script/' + encodeURIComponent(F.id)), body, T('Guardado.', 'Saved.'));
    else { body.after = F.after; req = act('POST', edUrl('/script'), body, T('Agregado al guion.', 'Added to the script.')); }
    req.then(function (v) {
      var newId = null;
      if (!F.id && v && v.script) {
        // the new item sits after F.after
        var k = F.after === null ? 0 : -1;
        for (var i = 0; i < v.script.length; i++) if (v.script[i].id === F.after) k = i + 1;
        newId = v.script[k] ? v.script[k].id : null;
      }
      S.lineForm = null; render();
      if (newId) { var el = root.querySelector('[data-line="' + newId + '"]'); if (el && el.scrollIntoView) el.scrollIntoView({ block: 'center' }); }
    }, noop);
  }

  function saveSettings() {
    var D = setDraft(), v = V(), creating = !v || S.newEd;
    if (!E.validDay(D.date)) { S.msg = { err: 1, text: T('Falta la fecha.', 'The date is missing.') }; render(); return; }
    var ed = D.date.slice(0, 4);
    var body = { title: D.title, date: D.date, time: D.time || '', place: D.place || '', mapUrl: D.mapUrl || '', closet: D.closet || '', program: D.program.filter(function (p) { return String(p.text).trim(); }).map(function (p) { return { time: p.time || '', text: p.text }; }) };
    if (creating && v && D.copy) body.copyFrom = v.id;
    var url = '/api/family/navidad/' + (creating ? ed : encodeURIComponent(v.id)) + '/settings';
    if (S.busy) return;
    S.busy = true; S.msg = null; render();
    api('PUT', url, body).then(function (nv) {
      S.set = null; S.newEd = false; S.v = nv;
      if (S.editions.indexOf(nv.id) < 0) { S.editions.push(nv.id); S.editions.sort(); }
      S.busy = false; S.msg = { text: creating ? T('¡Listo! Ahora arma el reparto.', 'Done! Now set up the cast.') : T('Ajustes guardados.', 'Settings saved.') };
      if (creating) S.tab = 'reparto';
      render();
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
    api('PUT', '/api/me', { lang: l }).then(noop, noop);
  }
  function loadEdition(ed) {
    S.loading = true; render();
    api('GET', '/api/family/navidad/' + encodeURIComponent(ed)).then(function (d) {
      S.loading = false; S.editions = d.editions || S.editions; S.v = d.view; S.set = null; S.open = null; S.roleForm = null; S.lineForm = null; render();
    }, function () { S.loading = false; S.err = 1; render(); });
  }
  function refocus(sel) { var el = root.querySelector(sel); if (el) el.focus(); }
  var MAX_FLYER = 8 * 1024 * 1024;
  function uploadFlyer(input) {
    var f = input && input.files && input.files[0], v = V();
    if (!f || !v || S.busy) return;
    if (!/^image\/(jpeg|png|webp)$/.test(f.type)) { S.msg = { err: 1, text: T('El afiche tiene que ser una imagen JPEG, PNG o WebP.', 'The poster must be a JPEG, PNG or WebP picture.') }; render(); return; }
    if (f.size > MAX_FLYER) { S.msg = { err: 1, text: T('La imagen es demasiado grande (máximo 8 MB).', 'The picture is too large (8 MB at most).') }; render(); return; }
    S.busy = true; S.msg = { text: T('Subiendo el afiche…', 'Uploading the poster…') }; render();
    api('POST', edUrl('/flyer'), undefined, f).then(function (d) {
      S.tab = 'afiche'; took(d, T('Afiche guardado. Es lo primero que se ve al abrir Navidad.', 'Poster saved. It is the first thing people see when they open Christmas.'));
    }, failed);
  }

  // The other celebrations' buttons; true when `a` was one of them.
  function otherAction(a, el) {
    var o = other(el.getAttribute('data-o')) || tabOther(), list = el.getAttribute('data-list'), id = el.getAttribute('data-id');
    var bring = list === 'bring';
    var find = function () { var xs = o ? o[list] || [] : []; for (var i = 0; i < xs.length; i++) if (xs[i].id === id) return xs[i]; return null; };
    var itemUrl = function () { return oUrl(o, '/' + list + '/' + encodeURIComponent(id)); };
    switch (a) {
      case 'oadd': S.oForm = { id: null, title: '', date: '', time: '', place: '', note: '' }; render(); refocus('[data-of="title"]'); return true;
      case 'oedit': S.oForm = { id: o.id, title: o.title, date: o.date, time: o.time, place: o.place, note: o.note }; S.confirm = null; render(); refocus('[data-of="title"]'); return true;
      case 'ocancel': S.oForm = null; render(); return true;
      case 'osave': {
        var F = S.oForm;
        if (!String(F.title).trim()) { S.msg = { err: 1, text: T('La celebración necesita un nombre.', 'The celebration needs a name.') }; render(); refocus('[data-of="title"]'); return true; }
        var body = { title: F.title, date: F.date || '', time: F.time || '', place: F.place || '', note: F.note || '' };
        var req = F.id ? act('PUT', oUrl(o), body, T('Guardado.', 'Saved.')) : act('POST', edUrl('/others'), body, T('Celebración agregada: ', 'Celebration added: ') + String(F.title).trim());
        req.then(function (nv) {
          if (!F.id && nv && nv.others && nv.others.length) S.tab = 'o:' + nv.others[nv.others.length - 1].id;
          S.oForm = null; render(); window.scrollTo(0, 0);
        }, noop);
        return true;
      }
      case 'oconfirm': S.confirm = 'other:' + o.id; render(); refocus('[data-act="odel"]'); return true;
      case 'odel': S.confirm = null; act('DELETE', oUrl(o), undefined, T('Celebración quitada.', 'Celebration removed.')).then(function () { S.tab = 'ajustes'; render(); }, noop); return true;
      case 'oclaim': act('PUT', itemUrl(), { claim: true }, bring ? T('¡Gracias! Lo llevas tú.', 'Thanks! You bring it.') : T('¡Gracias! Lo haces tú.', 'Thanks! You do it.')).then(function () { refocus('[data-oi-row="' + id + '"] button'); }, noop); return true;
      case 'orelease': act('PUT', itemUrl(), { claim: false }, T('Quedó libre.', 'It is free again.')).then(function () { refocus('[data-oi-row="' + id + '"] button'); }, noop); return true;
      case 'oiadd': S.iForm = bring ? { oid: o.id, list: list, id: null, group: '', text: '', qty: '', note: '' } : { oid: o.id, list: list, id: null, when: 'antes', text: '', note: '', everyone: false }; S.confirm = null; render(); refocus('[data-oi="' + (bring ? 'group' : 'when') + '"]'); return true;
      case 'oiedit': {
        var x = find();
        if (!x) return true;
        S.iForm = bring ? { oid: o.id, list: list, id: x.id, group: x.group, text: x.text, qty: x.qty, note: x.note } : { oid: o.id, list: list, id: x.id, when: x.when, text: x.text, note: x.note, everyone: x.everyone };
        S.confirm = null; render(); refocus('[data-oi="text"]'); return true;
      }
      case 'oicancel': S.iForm = null; render(); return true;
      case 'oisave': {
        var I = S.iForm, isB = I.list === 'bring', oo = other(I.oid);
        if (!oo) return true;
        if (!String(I.text).trim()) { S.msg = { err: 1, text: T('Falta qué es.', 'Say what it is.') }; render(); refocus('[data-oi="text"]'); return true; }
        var b = isB ? { group: I.group || '', text: I.text, qty: I.qty || '', note: I.note || '' } : { when: I.when, text: I.text, note: I.note || '', everyone: !!I.everyone };
        var u = oUrl(oo, '/' + I.list + (I.id ? '/' + encodeURIComponent(I.id) : ''));
        act(I.id ? 'PUT' : 'POST', u, b, I.id ? T('Guardado.', 'Saved.') : T('Agregado: ', 'Added: ') + String(I.text).trim()).then(function () { S.iForm = null; render(); }, noop);
        return true;
      }
      case 'oimove': {
        var xs = o[list], cur = find(), i = xs.indexOf(cur), dir = +el.getAttribute('data-dir'), j = i + dir;
        if (!cur) return true;
        var same = function (y) { return bring ? String(y.group).toLowerCase() === String(cur.group).toLowerCase() : y.when === cur.when; };
        while (j >= 0 && j < xs.length && !same(xs[j])) j += dir;   // the next one in the same group or moment
        if (j < 0 || j >= xs.length) return true;
        act('PUT', itemUrl(), { pos: j }).then(function () { refocus('[data-oi-row="' + id + '"] [data-act="oimove"][data-dir="' + dir + '"]'); }, noop);
        return true;
      }
      case 'oiconfirm': S.confirm = 'oi:' + list + ':' + id; render(); refocus('[data-act="oidel"]'); return true;
      case 'oidel': S.confirm = null; act('DELETE', itemUrl(), undefined, T('Quitado de la lista.', 'Removed from the list.')).catch(noop); return true;
      case 'oimpkind': S.imp = { oid: o.id, kind: el.getAttribute('data-v'), text: S.imp && S.imp.oid === o.id ? S.imp.text : '', prev: null, open: true }; render(); refocus('[data-act="oimpkind"][data-v="' + S.imp.kind + '"]'); return true;
      case 'oimpprev': {
        if (!S.imp || S.imp.oid !== o.id) S.imp = { oid: o.id, kind: 'bring', text: '', prev: null, open: true };
        var ta = root.querySelector('[data-imp]');
        if (ta) S.imp.text = ta.value;
        var room = 100 - o[S.imp.kind].length;
        S.imp.prev = E.parseList(S.imp.text, S.imp.kind, Math.max(0, room));
        S.imp.open = true; render(); refocus('[data-act="oimpsave"]'); return true;
      }
      case 'oimpcancel': S.imp = { oid: o.id, kind: S.imp ? S.imp.kind : 'bring', text: '', prev: null, open: false }; render(); return true;
      case 'oimpsave': {
        var P = S.imp && S.imp.prev;
        if (!P || !P.rows.length) return true;
        var payload = {}; payload[S.imp.kind] = P.rows;
        var n = P.rows.length;
        act('POST', oUrl(o, '/import'), payload, T(n === 1 ? '1 línea agregada.' : n + ' líneas agregadas.', n === 1 ? '1 line added.' : n + ' lines added.'))
          .then(function () { S.imp = { oid: o.id, kind: S.imp.kind, text: '', prev: null, open: false }; render(); }, noop);
        return true;
      }
    }
    return false;
  }

  root.addEventListener('click', function (ev) {
    var el = ev.target.closest ? ev.target.closest('[data-act]') : null;
    if (!el || !root.contains(el) || el.tagName === 'SELECT' || el.type === 'checkbox') return;
    var a = el.getAttribute('data-act'), id = el.getAttribute('data-id');
    if (a === 'lang') return setLang(el.getAttribute('data-lang'));
    if (a === 'reload') return location.reload();
    if (a === 'flyerask') { S.confirm = 'flyer'; render(); refocus('[data-act="flyerkeep"]'); return; }
    if (a === 'flyerkeep') { S.confirm = null; render(); refocus('[data-act="flyerask"]'); return; }
    if (a === 'flyerdel') {
      S.confirm = null; S.tab = 'afiche';
      act('DELETE', edUrl('/flyer'), undefined, T('Afiche quitado.', 'Poster removed.')).catch(noop);
      return;
    }
    if (a === 'tab') { S.tab = el.getAttribute('data-tab'); S.msg = null; S.confirm = null; S.iForm = null; S.oForm = null; render(); window.scrollTo(0, 0); return; }
    if (a === 'unconfirm') { S.confirm = null; render(); return; }
    // cast and costumes
    if (a === 'ropen') { S.open = S.open === id ? null : id; S.roleForm = null; S.confirm = null; render(); refocus('[data-act="ropen"][data-id="' + id + '"]'); return; }
    if (a === 'tick') {
      var items = {}; items[el.getAttribute('data-item')] = el.getAttribute('data-v');
      var rid = el.getAttribute('data-role');
      act('PUT', edUrl('/costume/' + encodeURIComponent(rid)), { items: items }).then(function () {
        refocus('[data-act="tick"][data-role="' + rid + '"][data-item="' + el.getAttribute('data-item') + '"][data-v="' + el.getAttribute('data-v') + '"]');
      }, noop);
      return;
    }
    if (a === 'note') {
      var nr = el.getAttribute('data-role');
      act('PUT', edUrl('/costume/' + encodeURIComponent(nr)), { note: S.notes[nr] !== undefined ? S.notes[nr] : '' }, T('Nota guardada.', 'Note saved.')).then(function () { delete S.notes[nr]; render(); }, noop);
      return;
    }
    if (a === 'radd') { openRoleForm(null); render(); refocus('[data-rf="name"]'); return; }
    if (a === 'redit') { openRoleForm(role(id)); render(); refocus('[data-rf="name"]'); return; }
    if (a === 'rfcancel') { S.roleForm = null; render(); return; }
    if (a === 'rfart') { S.roleForm.art = el.getAttribute('data-v'); render(); refocus('[data-act="rfart"][data-v="' + S.roleForm.art + '"]'); return; }
    if (a === 'rfcadd') {
      var t = String(S.roleForm.newItem || '').trim();
      if (t && S.roleForm.costume.length < 20) { S.roleForm.costume.push({ text: t }); S.roleForm.newItem = ''; }
      render(); refocus('[data-rf="newItem"]'); return;
    }
    if (a === 'rfcdel') { S.roleForm.costume.splice(+el.getAttribute('data-i'), 1); render(); return; }
    if (a === 'rfsave') return saveRole();
    if (a === 'rmove') return moveRole(id, +el.getAttribute('data-dir'));
    if (a === 'rconfirm') { S.confirm = 'role:' + id; render(); return; }
    if (a === 'rdel') { S.confirm = null; act('DELETE', edUrl('/roles/' + encodeURIComponent(id)), undefined, T('Papel quitado.', 'Role removed.')).then(function () { S.open = null; render(); }, noop); return; }
    // the script
    if (a === 'print') { window.print(); return; }
    if (a === 'ladd') { openLineForm(null, el.getAttribute('data-after') || null); render(); refocus('#nav-lf-text'); return; }
    if (a === 'ledit') { var it; V().script.forEach(function (x) { if (x.id === id) it = x; }); openLineForm(it); render(); refocus('#nav-lf-text'); return; }
    if (a === 'lfcancel') { S.lineForm = null; render(); return; }
    if (a === 'lftype') { S.lineForm.type = el.getAttribute('data-v'); render(); refocus('[data-act="lftype"][data-v="' + S.lineForm.type + '"]'); return; }
    if (a === 'lfsave') return saveLine();
    if (a === 'lmove') { act('PUT', edUrl('/script/' + encodeURIComponent(id)), { pos: +el.getAttribute('data-pos') }).then(function () { refocus('[data-line="' + id + '"] [data-act="lmove"]'); }, noop); return; }
    if (a === 'lconfirm') { S.confirm = 'line:' + id; render(); return; }
    if (a === 'ldel') { S.confirm = null; act('DELETE', edUrl('/script/' + encodeURIComponent(id)), undefined, T('Quitado del guion.', 'Removed from the script.')).catch(noop); return; }
    // practice
    if (a === 'reveal') { S.pr.shown = true; render(); refocus('[data-act="hide"]'); return; }
    if (a === 'hide') { S.pr.shown = false; render(); refocus('[data-act="reveal"]'); return; }
    if (a === 'prev' || a === 'next') { S.pr.i += a === 'next' ? 1 : -1; S.pr.shown = false; render(); refocus('[data-act="' + a + '"]:not([disabled])'); return; }
    if (a === 'listen') {
      var sel = practiceSel();
      var cards = sel ? E.practice(V().script, sel.roleIds, V().roles) : [], c = cards[S.pr.i];
      if (c && c.cue) speak(c.cue.item.text);
      return;
    }
    // the day
    if (a === 'claim') { act('PUT', edUrl('/bring/' + encodeURIComponent(id)), { claim: true }, T('¡Gracias! Lo llevas tú.', 'Thanks! You bring it.')).catch(noop); return; }
    if (a === 'release') { act('PUT', edUrl('/bring/' + encodeURIComponent(id)), { claim: false }, T('Quedó libre.', 'It is free again.')).catch(noop); return; }
    if (a === 'bdel') { act('DELETE', edUrl('/bring/' + encodeURIComponent(id)), undefined, T('Quitado de la lista.', 'Removed from the list.')).catch(noop); return; }
    if (a === 'badd') {
      var txt = String(S.bringText || '').trim();
      if (!txt) { refocus('#nav-bring-new'); return; }
      act('POST', edUrl('/bring'), { text: txt }, T('Agregado.', 'Added.')).then(function () { S.bringText = ''; render(); }, noop);
      return;
    }
    // other celebrations
    if (a.charAt(0) === 'o' && otherAction(a, el)) return;
    // settings
    if (a === 'padd') { setDraft().program.push({ time: '', text: '' }); render(); return; }
    if (a === 'pdel') { setDraft().program.splice(+el.getAttribute('data-i'), 1); render(); return; }
    if (a === 'ssave') return saveSettings();
    if (a === 'newed') { S.set = null; S.newEd = true; setDraft(); render(); return; }
    if (a === 'snewcancel') { S.set = null; S.newEd = false; render(); return; }
  });

  root.addEventListener('input', function (ev) {
    var t = ev.target;
    if (!t || !t.getAttribute) return;
    if (t.hasAttribute('data-of') && S.oForm) { S.oForm[t.getAttribute('data-of')] = t.value; return; }
    if (t.hasAttribute('data-oi') && S.iForm) { S.iForm[t.getAttribute('data-oi')] = t.value; return; }
    if (t.hasAttribute('data-imp') && S.imp) { S.imp.text = t.value; return; }
    if (t.hasAttribute('data-note')) { S.notes[t.getAttribute('data-note')] = t.value; return; }
    if (t.hasAttribute('data-rf') && S.roleForm) { S.roleForm[t.getAttribute('data-rf')] = t.value; return; }
    if (t.hasAttribute('data-rfc') && S.roleForm) { S.roleForm.costume[+t.getAttribute('data-rfc')].text = t.value; return; }
    if (t.hasAttribute('data-lf') && S.lineForm) { S.lineForm[t.getAttribute('data-lf')] = t.value; return; }
    if (t.hasAttribute('data-s')) { setDraft()[t.getAttribute('data-s')] = t.value; return; }
    if (t.hasAttribute('data-p')) { setDraft().program[+t.getAttribute('data-p')][t.getAttribute('data-pk')] = t.value; return; }
    if (t.hasAttribute('data-bring')) { S.bringText = t.value; return; }
  });
  root.addEventListener('change', function (ev) {
    var t = ev.target;
    if (!t || !t.getAttribute) return;
    var a = t.getAttribute('data-act');
    if (a === 'edition') return loadEdition(t.value);
    if (a === 'who') { S.who = t.value; render(); refocus('#nav-who-who'); return; }
    if (a === 'prwho') { S.pr = { who: t.value, i: 0, shown: false }; render(); refocus('#nav-who-prwho'); return; }
    if (a === 'flyer') return uploadFlyer(t);
    if (a === 'editscript') { S.editScript = !!t.checked; S.lineForm = null; S.confirm = null; render(); return; }
    if (t.hasAttribute('data-rf') && S.roleForm) {
      S.roleForm[t.getAttribute('data-rf')] = t.value;
      if (t.getAttribute('data-rf') === 'group') { render(); refocus('[data-rf="group"]'); }
      return;
    }
    if (t.hasAttribute('data-lfr') && S.lineForm) {
      var r = t.getAttribute('data-lfr'), L = S.lineForm.roles.filter(function (x) { return x !== r; });
      if (t.checked) L.push(r);
      S.lineForm.roles = L; t.parentNode.classList.toggle('on', t.checked); return;
    }
    if (t.hasAttribute('data-lfg') && S.lineForm) {
      var g = t.getAttribute('data-lfg'), G = S.lineForm.groups.filter(function (x) { return x !== g; });
      if (t.checked) G.push(g);
      S.lineForm.groups = G; t.parentNode.classList.toggle('on', t.checked); return;
    }
    if (t.hasAttribute('data-s-copy')) { setDraft().copy = !!t.checked; return; }
    if (t.hasAttribute('data-oi-everyone') && S.iForm) { S.iForm.everyone = !!t.checked; return; }
    if (t.hasAttribute('data-oby')) {
      var oo = other(t.getAttribute('data-o')), ol = t.getAttribute('data-list'), oi = t.getAttribute('data-id'), val = t.value;
      if (!oo) return;
      var body = val === '*' ? { everyone: true } : { everyone: false, by: val || null };
      if (ol === 'bring') delete body.everyone;
      var w = val && val !== '*' ? person(val) : null;
      act('PUT', oUrl(oo, '/' + ol + '/' + encodeURIComponent(oi)), body, val === '*' ? T('Es para todos.', 'It is for everyone.') : w ? (ol === 'bring' ? T('Lo lleva ', 'Brought by ') : T('Lo hace ', 'Done by ')) + oName(w) + '.' : T('Quedó libre.', 'It is free again.'))
        .then(function () { refocus('#nav-oby-' + ol + '-' + oi); }, noop);
      return;
    }
    if (t.hasAttribute('data-bby')) {
      var bid = t.getAttribute('data-bby'), by = t.value || null, who = by ? person(by) : null;
      act('PUT', edUrl('/bring/' + encodeURIComponent(bid)), { by: by }, who ? T('Lo lleva ', 'Brought by ') + who.name + '.' : T('Quedó libre.', 'It is free again.')).then(function () { refocus('#nav-bby-' + bid); }, noop);
      return;
    }
  });
  root.addEventListener('keydown', function (ev) {
    var t = ev.target;
    if (ev.key !== 'Enter' || !t || !t.getAttribute) return;
    if (t.getAttribute('data-rf') === 'newItem') { ev.preventDefault(); var b = root.querySelector('[data-act="rfcadd"]'); if (b) b.click(); }
    else if (t.hasAttribute('data-bring')) { ev.preventDefault(); var c = root.querySelector('[data-act="badd"]'); if (c) c.click(); }
    else if (t.tagName === 'INPUT' && (t.hasAttribute('data-oi') || t.hasAttribute('data-of'))) {
      ev.preventDefault();
      var sb = root.querySelector(t.hasAttribute('data-oi') ? '[data-act="oisave"]' : '[data-act="osave"]');
      if (sb) sb.click();
    }
  });
  root.addEventListener('toggle', function (ev) {
    var t = ev.target;
    if (t && t.getAttribute && t.getAttribute('data-more') === 'missing') S.missingOpen = t.open;
    if (t && t.getAttribute && t.getAttribute('data-more') === 'closet') S.closetOpen = t.open;
    if (t && t.getAttribute && t.getAttribute('data-more') === 'imp') {
      var io = tabOther();
      if (io && (!S.imp || S.imp.oid !== io.id)) S.imp = { oid: io.id, kind: 'bring', text: '', prev: null };
      if (S.imp) S.imp.open = t.open;
    }
  }, true);

  // ---------------------------------------------------------------
  // Start
  // ---------------------------------------------------------------
  if (typeof zsFamilySite !== 'function' || !zsFamilySite() || !E || !A) { elsewhere(); return; }
  var me = typeof zsFamilyMe === 'function' ? zsFamilyMe() : null;
  if (!me) { S.err = 1; S.loading = false; render(); return; }
  S.me = { id: me.id, name: me.name, lang: me.lang || 'es', isAdmin: !!me.isAdmin };
  var want = /[?&]tab=(afiche|reparto|guion|ensayar|dia|otra)\b/.exec(location.search);
  render();
  api('GET', '/api/family/navidad').then(function (d) {
    S.loading = false; S.editions = d.editions || []; S.v = d.view || null;
    // ?tab=otra: the first other celebration
    if (want && want[1] === 'otra') want = S.v && S.v.others && S.v.others.length ? [0, 'o:' + S.v.others[0].id] : null;
    if (!S.tab) S.tab = want ? want[1] : S.v && S.v.flyer ? 'afiche' : 'reparto';
    render();
  }, function () { S.loading = false; S.err = 1; render(); });
})();
