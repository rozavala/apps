/* ================================================================
   RECUERDOS — one timeline of the family's memories (js/recuerdos.js)

   apps.rozavala.com/recuerdos.html, a catalog app of the family site (an
   admin turns it on in the hub's settings). The home-video tapes'
   moments (a short clip each), the albums of Álbumes and the dated
   recordings of Canciones y poemas, by event, newest first, grouped by
   decade and year (GET /api/family/recuerdos; vps/family-recuerdos.js
   builds the list, js/recuerdos-engine.js has the rules).

     - a quick jump to a decade or a year;
     - a search box over the title, the text, the place, the people and
       the tags (accents and capitals don't matter: "nipas" finds Ñipas);
     - filters that combine: what (videos, albums, recordings), a person,
       a place, a tag, each with how many there are. They live in the
       address (?q=…&tipo=…&persona=…&lugar=…&tema=…), so a filtered view
       can be shared or kept as a bookmark;
     - a tap on a card opens it in a sheet: a video plays its clip
       (<video playsinline>, the server gives byte ranges), with the
       moments before and after it on the same tape and the tape in Google
       Photos ("desde 1:19:40"); an album opens in Google Photos; a
       recording on its song's page. recuerdos.html#<memory id> opens one
       (the hub's "Un día como hoy" links there); Back closes it.
   A name the data marks " (revisar)" shows as the name with "por
   confirmar". Spanish first, English with one tap (saved with the
   person). Light, phone first, big tap targets. Everything from the
   server is drawn through esc().
   ================================================================ */
(function () {
  'use strict';

  var root = document.getElementById('rc-root');
  if (!root) return;
  var E = window.RecuerdosEngine, A = window.RecuerdosArt;
  var BASE = '/api/family/recuerdos';

  var S = {
    me: null, list: null, byId: {}, sources: {}, err: null, loading: true,
    f: { q: '', kind: '', person: '', place: '', tag: '' },
    open: null, fromPage: false, back: null
  };

  // ---------------------------------------------------------------
  // Words
  // ---------------------------------------------------------------
  function lang() { return (S.me && S.me.lang) || 'es'; }
  function T(es, en) { var l = lang(); return l === 'en' ? en : l === 'both' ? es + ' · ' + en : es; }
  function esc(s) { return typeof escHtml === 'function' ? escHtml(s == null ? '' : s) : String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }
  function httpsUrl(u) { return /^https:\/\/[^\s"'<>]+$/i.test(String(u || '')) ? String(u) : ''; }
  function sameSite(u) { return /^[a-z0-9-]+\.html#[A-Za-z0-9_\/%.-]*$/.test(String(u || '')) ? String(u) : ''; }
  function localUrl(u) { return /^\/api\/family\/[a-z]+\/[A-Za-z0-9_\/.-]+$/.test(String(u || '')) ? String(u) : ''; }
  // a date's words: the data's own label, or (in English) one made from its parts when the server made it
  function dateText(dt) {
    if (!dt) return T('Sin fecha', 'No date');
    if (lang() === 'en' && dt.auto) return E.dateLabel(dt, 'en');
    return dt.label || E.dateLabel(dt, lang() === 'en' ? 'en' : 'es');
  }
  function decadeName(d) {
    if (d === null) return T('Sin fecha', 'No date');
    var short = d >= 1900 && d < 2000 ? String(d).slice(2) : String(d);
    return T('Años ' + short, d + 's');
  }
  function kindBadge(m) {
    if (m.kind === 'video') return A.icon.video + '<span>' + esc(T('Video', 'Video') + (m.open && m.open.length ? ' · ' + E.minutes(m.open.length) + ' min' : '')) + '</span>';
    if (m.kind === 'album') return A.icon.album + '<span>' + esc(T('Álbum', 'Album')) + '</span>';
    return A.icon.recording + '<span>' + esc(T('Grabación', 'Recording')) + '</span>';
  }
  var KIND_WORDS = { video: ['Videos', 'Videos'], album: ['Álbumes', 'Albums'], recording: ['Grabaciones', 'Recordings'] };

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
  function seen(kind, id) { if (typeof zsSeen === 'function' && E.MEMORY_ID.test(id || '')) zsSeen('recuerdos', kind, id); }

  // ---------------------------------------------------------------
  // Pieces
  // ---------------------------------------------------------------
  function top() {
    var l = lang();
    return '<header class="fam-top"><a class="rc-back" href="/">' + A.icon.back + '<span>' + esc(T('Familia', 'Family')) + '</span></a>' +
      '<div class="fam-lang" role="group" aria-label="' + esc(T('Idioma', 'Language')) + '">' +
      '<button type="button" data-act="lang" data-lang="es" aria-pressed="' + (l !== 'en') + '">ES</button>' +
      '<button type="button" data-act="lang" data-lang="en" aria-pressed="' + (l === 'en') + '">EN</button></div></header>';
  }
  function chip(raw) {
    var p = E.parseName(raw);
    return '<span class="rc-chip' + (p.unsure ? ' unsure' : '') + '">' + esc(p.name) +
      (p.unsure ? ' <small class="rc-unsure">' + esc(T('por confirmar', 'not confirmed')) + '</small>' : '') + '</span>';
  }
  function picture(m, big) {
    var label = big ? '' : '';
    if (m.cover && localUrl(m.cover)) return '<img src="' + esc(m.cover) + '" alt="" loading="lazy" decoding="async">';
    return A.placeholder(m.kind, m.id, label, m.tags);
  }
  function whenWhere(m) { return [dateText(m.date), m.place].filter(Boolean).join(' · '); }
  function card(m) {
    var people = m.people || [];
    var h = '<li><a class="rc-card k-' + m.kind + '" href="#' + esc(m.id) + '" data-id="' + esc(m.id) + '">' +
      '<span class="rc-pic">' + picture(m) + '<span class="rc-badge">' + kindBadge(m) + '</span></span>' +
      '<span class="rc-body"><span class="rc-when">' + esc(whenWhere(m)) + '</span>' +
      '<span class="rc-title">' + esc(m.title) + '</span>';
    if (m.lead) h += '<span class="rc-lead">' + esc(m.lead) + '</span>';
    if (people.length) {
      h += '<span class="rc-people">' + people.slice(0, 6).map(chip).join('') +
        (people.length > 6 ? '<span class="rc-more">' + esc(T('y ' + (people.length - 6) + ' más', 'and ' + (people.length - 6) + ' more')) + '</span>' : '') + '</span>';
    }
    return h + '</span></a></li>';
  }

  // ---------------------------------------------------------------
  // Filters
  // ---------------------------------------------------------------
  function active() { var f = S.f; return !!(String(f.q).trim() || f.kind || f.person || f.place || f.tag); }
  function filtered() {
    var nf = E.normFilters(S.f);
    return (S.list || []).filter(function (m) { return E.matches(m, nf); });
  }
  function select(id, act, label, all, items, cur) {
    var fc = E.fold(cur);
    var has = items.some(function (x) { return x.key === fc; });
    var h = '<label class="rc-sel" for="' + id + '"><span>' + esc(label) + '</span><select id="' + id + '" data-act="' + act + '">' +
      '<option value="">' + esc(all) + '</option>';
    // a value from the address that matches nothing now still shows, with 0
    if (cur && !has) h += '<option value="' + esc(cur) + '" selected>' + esc(cur) + ' (0)</option>';
    h += items.map(function (x) { return '<option value="' + esc(x.name) + '"' + (x.key === fc ? ' selected' : '') + '>' + esc(x.name + ' (' + x.n + ')') + '</option>'; }).join('');
    return h + '</select></label>';
  }
  function filtersHtml() {
    var fc = E.facets(S.list || [], S.f);
    var kinds = ['video', 'album', 'recording'].filter(function (k) { return (S.list || []).some(function (m) { return m.kind === k; }); });
    var h = '';
    if (kinds.length > 1) {
      var total = kinds.reduce(function (n, k) { return n + (fc.kind[k] || 0); }, 0);
      h += '<div class="rc-kinds" role="group" aria-label="' + esc(T('Qué mostrar', 'What to show')) + '">' +
        '<button type="button" class="rc-kind" data-act="kind" data-v="" aria-pressed="' + (!S.f.kind) + '">' + esc(T('Todo', 'All')) + ' <span>' + total + '</span></button>' +
        kinds.map(function (k) {
          return '<button type="button" class="rc-kind" data-act="kind" data-v="' + k + '" aria-pressed="' + (S.f.kind === k) + '">' + esc(T(KIND_WORDS[k][0], KIND_WORDS[k][1])) + ' <span>' + (fc.kind[k] || 0) + '</span></button>';
        }).join('') + '</div>';
    }
    h += '<div class="rc-sels">';
    if (fc.person.length || S.f.person) h += select('rc-person', 'person', T('Persona', 'Person'), T('Todas las personas', 'Everyone'), fc.person, S.f.person);
    if (fc.place.length || S.f.place) h += select('rc-place', 'place', T('Lugar', 'Place'), T('Todos los lugares', 'All places'), fc.place, S.f.place);
    if (fc.tag.length || S.f.tag) h += select('rc-tag', 'tag', T('Tema', 'Tag'), T('Todos los temas', 'All tags'), fc.tag, S.f.tag);
    h += '</div>';
    var n = filtered().length, all = (S.list || []).length;
    h += '<div class="rc-countrow"><p class="rc-count" id="rc-count" role="status">' + esc(n === all ? plural(all, T('recuerdo', 'memory'), T('recuerdos', 'memories')) : T(n + ' de ' + all + ' recuerdos', n + ' of ' + all + ' memories')) + '</p>' +
      (active() ? '<button type="button" class="fam-btn small ghost" data-act="clear">' + A.icon.clear + '<span>' + esc(T('Quitar filtros', 'Clear filters')) + '</span></button>' : '') + '</div>';
    return h;
  }

  // ---------------------------------------------------------------
  // The timeline
  // ---------------------------------------------------------------
  function jumpHtml(tl) {
    var decs = tl.decades.map(function (d) { return d.decade; });
    if (tl.undated.length) decs.push(null);
    if (decs.length < 2 && !(tl.decades[0] && tl.decades[0].years.length > 1)) return '';
    var h = '<nav class="rc-jump" aria-label="' + esc(T('Ir a una década o un año', 'Go to a decade or a year')) + '"><div class="rc-decs">' +
      decs.map(function (d) {
        return '<button type="button" class="rc-dec" data-act="jump" data-v="' + (d === null ? 'rc-d-none' : 'rc-d-' + d) + '">' + esc(decadeName(d)) + '</button>';
      }).join('') + '</div>';
    var years = [];
    tl.decades.forEach(function (d) { d.years.forEach(function (y) { years.push(y); }); });
    if (years.length > 1) {
      h += '<label class="rc-yearjump"><span class="rc-sr">' + esc(T('Ir al año', 'Go to year')) + '</span><select data-act="year">' +
        '<option value="">' + esc(T('Ir al año…', 'Go to year…')) + '</option>' +
        years.map(function (y) { return '<option value="' + y.y + '">' + y.y + ' (' + y.items.length + ')</option>'; }).join('') + '</select></label>';
    }
    return h + '</nav>';
  }
  function itemsHtml() {
    var list = filtered();
    if (!list.length) {
      return '<div class="fam-empty rc-none"><p>' + esc(T('Ningún recuerdo con eso. Prueba con otra palabra, otra persona u otro lugar.', 'No memory matches. Try another word, person or place.')) + '</p>' +
        '<button type="button" class="fam-btn small" data-act="clear">' + esc(T('Quitar filtros', 'Clear filters')) + '</button></div>';
    }
    var tl = E.timeline(list), h = jumpHtml(tl);
    tl.decades.forEach(function (d) {
      var n = d.years.reduce(function (s, y) { return s + y.items.length; }, 0);
      h += '<section class="rc-decade" id="rc-d-' + d.decade + '" aria-labelledby="rc-dh-' + d.decade + '"><h2 class="rc-dh" id="rc-dh-' + d.decade + '"><span>' + esc(decadeName(d.decade)) + '</span><small>' + esc(plural(n, T('recuerdo', 'memory'), T('recuerdos', 'memories'))) + '</small></h2>';
      d.years.forEach(function (y) {
        h += '<section class="rc-year" id="rc-y-' + y.y + '" aria-labelledby="rc-yh-' + y.y + '"><h3 class="rc-yh" id="rc-yh-' + y.y + '">' + y.y + '</h3>' +
          '<ul class="rc-list">' + y.items.map(card).join('') + '</ul></section>';
      });
      h += '</section>';
    });
    if (tl.undated.length) {
      h += '<section class="rc-decade" id="rc-d-none" aria-labelledby="rc-dh-none"><h2 class="rc-dh" id="rc-dh-none"><span>' + esc(T('Sin fecha', 'No date')) + '</span><small>' + esc(plural(tl.undated.length, T('recuerdo', 'memory'), T('recuerdos', 'memories'))) + '</small></h2>' +
        '<p class="fam-note">' + esc(T('Momentos que todavía no sabemos cuándo fueron, en el orden de cada cinta.', 'Moments we do not know the date of yet, in the order of each tape.')) + '</p>' +
        '<ul class="rc-list">' + tl.undated.map(card).join('') + '</ul></section>';
    }
    return h;
  }
  function intro() {
    var c = { video: 0, album: 0, recording: 0 };
    (S.list || []).forEach(function (m) { c[m.kind]++; });
    var parts = [];
    if (c.video) parts.push(plural(c.video, T('momento de video', 'video moment'), T('momentos de video', 'video moments')));
    if (c.album) parts.push(plural(c.album, T('álbum', 'album'), T('álbumes', 'albums')));
    if (c.recording) parts.push(plural(c.recording, T('grabación', 'recording'), T('grabaciones', 'recordings')));
    return '<section class="rc-hero">' + A.logo(76) + '<div><h1>' + esc(T('Recuerdos', 'Memories')) + '</h1>' +
      '<p>' + esc(T('Los videos de la familia, los álbumes de fotos y las grabaciones, en una sola línea del tiempo: de lo más nuevo a lo más antiguo.', 'The family\'s home videos, photo albums and recordings on one timeline, newest first.')) + '</p>' +
      (parts.length ? '<p class="rc-small">' + esc(parts.join(' · ')) + '</p>' : '') +
      (S.sources.albumes ? '<p class="rc-add"><a class="rc-plain" href="albumes.html#/nuevo">' + A.icon.plus + '<span>' + esc(T('Agregar un álbum', 'Add an album')) + '</span></a></p>' : '') +
      '</div></section>';
  }
  function pageHtml() {
    var h = top() + intro();
    if (!S.list.length) {
      return h + '<section class="fam-sec"><h2 class="fam-h2">' + esc(T('Todavía no hay recuerdos', 'No memories yet')) + '</h2><p class="fam-empty">' +
        esc(T('Aquí van a aparecer los videos de la familia (cuando estén cargados), los álbumes de Álbumes de fotos y las grabaciones con fecha de Canciones y poemas.', 'The family\'s videos (once they are loaded), the albums of Photo albums and the dated recordings of Songs & poems will show here.')) + '</p></section>';
    }
    h += '<div class="rc-bar"><label class="rc-search"><span class="rc-sr">' + esc(T('Buscar', 'Search')) + '</span>' + A.icon.search +
      '<input id="rc-q" type="search" data-act="q" value="' + esc(S.f.q) + '" placeholder="' + esc(T('Buscar: un lugar, una persona, qué pasó…', 'Search: a place, a person, what happened…')) + '" autocomplete="off" enterkeyhint="search"></label></div>' +
      '<div id="rc-filters" class="rc-filters">' + filtersHtml() + '</div>' +
      '<div id="rc-items">' + itemsHtml() + '</div>';
    return h;
  }
  function renderAll() {
    document.documentElement.lang = lang() === 'en' ? 'en' : 'es';
    document.title = T('Recuerdos · Familia', 'Memories · Family');
    if (S.err) {
      root.innerHTML = (S.me ? top() : '') + '<section class="fam-hello"><h1>' + esc(T('No se pudo cargar', 'It could not be loaded')) + '</h1><p>' +
        esc(T('Revisa la conexión y recarga la página.', 'Check the connection and reload the page.')) + '</p><button class="fam-btn" type="button" data-act="reload">' + esc(T('Recargar', 'Reload')) + '</button></section>';
      return;
    }
    if (S.loading || !S.list) { root.innerHTML = top() + '<p class="fam-loading">' + esc(T('Cargando…', 'Loading…')) + '</p>'; return; }
    root.innerHTML = pageHtml();
    if (S.open) renderSheet();
  }
  // after a filter: the filters and the timeline, not the search box (it keeps its focus)
  function update(focusSel) {
    var f = document.getElementById('rc-filters'), it = document.getElementById('rc-items');
    if (f) f.innerHTML = filtersHtml();
    if (it) it.innerHTML = itemsHtml();
    writeAddress();
    if (focusSel) { var el = root.querySelector(focusSel); if (el) el.focus(); }
  }
  function writeAddress() {
    var url = location.pathname + E.writeQuery(S.f) + location.hash;
    if (url !== location.pathname + location.search + location.hash) history.replaceState(history.state, '', url);
  }

  // ---------------------------------------------------------------
  // The sheet: one memory
  // ---------------------------------------------------------------
  var sheet = null;
  function sheetEl() {
    if (sheet) return sheet;
    sheet = document.createElement('dialog');
    sheet.className = 'rc-sheet';
    sheet.id = 'rc-sheet';
    sheet.setAttribute('aria-labelledby', 'rc-st');
    document.body.appendChild(sheet);
    sheet.addEventListener('cancel', function (ev) { ev.preventDefault(); close(); });
    sheet.addEventListener('click', function (ev) {
      if (ev.target === sheet) { close(); return; }   // the backdrop
      var el = ev.target.closest ? ev.target.closest('[data-act]') : null;
      if (!el) return;
      var a = el.getAttribute('data-act');
      if (a === 'close') { close(); return; }
      if (a === 'go') { var id = el.getAttribute('data-id'); if (S.byId[id]) show(id, true); return; }
    });
    return sheet;
  }
  function sheetHtml(m) {
    var o = m.open || {};
    var h = '<div class="rc-sbox"><div class="rc-shead"><p class="rc-skind">' + kindBadge(m) +
      (m.kind === 'video' && o.tapeTitle ? '<span class="rc-stape">' + esc(o.tapeTitle + (o.count > 1 ? ' · ' + T(o.index + ' de ' + o.count, o.index + ' of ' + o.count) : '')) + '</span>' : '') + '</p>' +
      '<button type="button" class="rc-x" data-act="close" aria-label="' + esc(T('Cerrar', 'Close')) + '">' + A.icon.close + '</button></div>';
    if (m.kind === 'video' && localUrl(o.clip)) {
      h += '<div class="rc-player"><video controls playsinline preload="metadata"' + (localUrl(m.cover) ? ' poster="' + esc(m.cover) + '"' : '') +
        ' src="' + esc(o.clip) + '" aria-label="' + esc(m.title) + '"></video></div>';
    } else {
      h += '<div class="rc-spic">' + picture(m, true) + '</div>';
    }
    h += '<p class="rc-when">' + esc(whenWhere(m)) + '</p><h2 class="rc-stitle" id="rc-st" tabindex="-1">' + esc(m.title) + '</h2>';
    if (m.lead) h += '<p class="rc-stext">' + esc(m.lead) + '</p>';
    if (m.summary && m.kind !== 'video' && m.summary !== m.lead) h += '<p class="rc-stext">' + esc(m.summary) + '</p>';
    if ((m.people || []).length) h += '<p class="rc-people rc-speople">' + A.icon.people + m.people.map(chip).join('') + '</p>';
    if ((m.tags || []).length) h += '<p class="rc-tags">' + m.tags.map(function (t) { return '<span class="rc-tag">' + esc(t) + '</span>'; }).join('') + '</p>';
    if (m.kind === 'video') {
      if (o.prev || o.next) {
        h += '<div class="rc-nav">' +
          (o.prev && S.byId[o.prev] ? '<button type="button" class="fam-btn ghost" data-act="go" data-id="' + esc(o.prev) + '">' + A.icon.prev + '<span>' + esc(T('Momento anterior', 'Previous moment')) + '</span></button>' : '<span></span>') +
          (o.next && S.byId[o.next] ? '<button type="button" class="fam-btn ghost" data-act="go" data-id="' + esc(o.next) + '">' + '<span>' + esc(T('Momento siguiente', 'Next moment')) + '</span>' + A.icon.next + '</button>' : '<span></span>') + '</div>';
      }
      if (httpsUrl(o.google)) {
        h += '<div class="rc-tapebox"><a class="fam-btn rc-gp" href="' + esc(o.google) + '" target="_blank" rel="noopener noreferrer">' + A.icon.open +
          '<span>' + esc(T('Abrir la cinta en Google Fotos', 'Open the tape in Google Photos')) + '</span></a>' +
          '<p class="rc-from">' + esc(o.start > 0 ? T('desde ', 'from ') + E.clock(o.start) : T('desde el comienzo', 'from the start')) + '</p></div>';
      }
      h += '<p class="rc-tapeinfo">' + esc([o.tapeTitle, o.collection, E.clock(o.start) + (o.end !== null && o.end !== undefined ? ' – ' + E.clock(o.end) : '')].filter(Boolean).join(' · ')) + '</p>';
    } else if (m.kind === 'album' && httpsUrl(o.url)) {
      h += '<div class="rc-tapebox"><a class="fam-btn rc-gp" href="' + esc(o.url) + '" target="_blank" rel="noopener noreferrer"' +
        (/^[a-z0-9][a-z0-9_-]{0,39}$/.test(o.album || '') ? ' data-seen="recuerdos:album:' + o.album + '"' : '') + '>' + A.icon.open +
        '<span>' + esc(T('Abrir el álbum en Google Fotos', 'Open the album in Google Photos')) + '</span></a></div>';
    } else if (m.kind === 'recording' && sameSite(o.href)) {
      h += '<div class="rc-tapebox"><a class="fam-btn rc-gp" href="' + esc(o.href) + '">' + A.icon.recording +
        '<span>' + esc(o.media === 'video' ? T('Ver en Canciones y poemas', 'Watch in Songs & poems') : T('Escuchar en Canciones y poemas', 'Listen in Songs & poems')) + '</span></a></div>';
    }
    return h + '</div>';
  }
  function renderSheet() {
    var m = S.byId[S.open], d = sheetEl();
    if (!m) return;
    var old = d.querySelector('video');
    if (old) { try { old.pause(); } catch (e) {} }
    d.innerHTML = sheetHtml(m);
    var v = d.querySelector('video');
    if (v) v.addEventListener('play', function () { seen('play', m.id); });
  }
  /** Open a memory. step: a move to the moment before or after (the address is replaced, not added to). */
  function show(id, step) {
    if (!S.byId[id]) return;
    S.open = id;
    var d = sheetEl();
    renderSheet();
    if (step) history.replaceState(history.state, '', location.pathname + location.search + '#' + id);
    if (!d.open) { if (typeof d.showModal === 'function') d.showModal(); else d.setAttribute('open', ''); }
    document.documentElement.classList.add('rc-noscroll');
    var t = d.querySelector('#rc-st'); if (t) t.focus();
    d.scrollTop = 0;
    var box = d.querySelector('.rc-sbox'); if (box) box.scrollTop = 0;
    seen('memory', id);
  }
  function hide() {
    var d = sheet;
    S.open = null;
    if (!d) return;
    var v = d.querySelector('video');
    if (v) { try { v.pause(); } catch (e) {} }
    if (d.open) { if (typeof d.close === 'function') d.close(); else d.removeAttribute('open'); }
    d.innerHTML = '';
    document.documentElement.classList.remove('rc-noscroll');
    // back to the card it came from
    var back = S.back && root.querySelector('a.rc-card[data-id="' + S.back + '"]');
    if (back) back.focus({ preventScroll: false });
  }
  // the close button, Escape, the backdrop: back in history when a card opened it here, else the address loses its #
  function close() {
    if (S.fromPage) { S.fromPage = false; history.back(); return; }
    history.replaceState(history.state, '', location.pathname + location.search);
    hide();
  }
  function fromHash() {
    var id = decodeURIComponent(location.hash.replace(/^#/, ''));
    if (id && E.MEMORY_ID.test(id) && S.byId[id]) { if (S.open !== id) show(id); return; }
    if (id && E.MEMORY_ID.test(id) && S.list) {
      // a link to a memory that is not here (any more): said once, the address cleaned
      history.replaceState(history.state, '', location.pathname + location.search);
      var it = document.getElementById('rc-items');
      if (it) it.insertAdjacentHTML('beforebegin', '<p class="fam-msg err rc-gone" role="alert">' + esc(T('Ese recuerdo ya no está.', 'That memory is not here any more.')) + '</p>');
    }
    S.fromPage = false;
    if (S.open) hide();
  }

  // ---------------------------------------------------------------
  // Actions
  // ---------------------------------------------------------------
  function setLang(l) {
    if (!S.me || (l !== 'es' && l !== 'en') || S.me.lang === l) return;
    S.me.lang = l;
    if (typeof zsFamilySetMe === 'function') zsFamilySetMe(S.me);
    renderAll();
    api('PUT', '/api/me', { lang: l }).then(function () {}, function () {});
  }
  var qTimer = null;
  root.addEventListener('click', function (ev) {
    var card = ev.target.closest ? ev.target.closest('a.rc-card') : null;
    if (card && root.contains(card)) {
      // the address gets the memory's #, so Back closes it
      if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.button) return;
      var cid = card.getAttribute('data-id');
      if (!S.byId[cid]) return;
      ev.preventDefault();
      S.back = cid;
      S.fromPage = true;
      history.pushState({ rc: 1 }, '', location.pathname + location.search + '#' + cid);
      show(cid);
      return;
    }
    var el = ev.target.closest ? ev.target.closest('[data-act]') : null;
    if (!el || !root.contains(el) || el.tagName === 'SELECT' || el.tagName === 'INPUT') return;
    var a = el.getAttribute('data-act'), v = el.getAttribute('data-v');
    if (a === 'lang') return setLang(el.getAttribute('data-lang'));
    if (a === 'reload') return location.reload();
    if (a === 'kind') { S.f.kind = v || ''; update('[data-act="kind"][data-v="' + (v || '') + '"]'); return; }
    if (a === 'clear') {
      S.f = { q: '', kind: '', person: '', place: '', tag: '' };
      var q = document.getElementById('rc-q'); if (q) q.value = '';
      update('#rc-q'); return;
    }
    if (a === 'jump') {
      var sec = document.getElementById(v);
      if (sec) { sec.scrollIntoView({ block: 'start' }); var hd = sec.querySelector('h2'); if (hd) { hd.setAttribute('tabindex', '-1'); hd.focus({ preventScroll: true }); } }
      return;
    }
  });
  root.addEventListener('input', function (ev) {
    var t = ev.target;
    if (!t || t.getAttribute('data-act') !== 'q') return;
    S.f.q = t.value;
    clearTimeout(qTimer);
    qTimer = setTimeout(function () { update(); }, 120);
  });
  root.addEventListener('change', function (ev) {
    var t = ev.target;
    if (!t || !t.getAttribute) return;
    var a = t.getAttribute('data-act');
    if (a === 'person' || a === 'place' || a === 'tag') { S.f[a] = t.value; update('#rc-' + a); return; }
    if (a === 'year' && t.value) {
      var sec = document.getElementById('rc-y-' + t.value);
      if (sec) { sec.scrollIntoView({ block: 'start' }); var hd = sec.querySelector('h3'); if (hd) { hd.setAttribute('tabindex', '-1'); hd.focus({ preventScroll: true }); } }
      t.value = '';
    }
  });
  root.addEventListener('keydown', function (ev) {
    if (ev.key === 'Enter' && ev.target && ev.target.id === 'rc-q') { ev.preventDefault(); clearTimeout(qTimer); update(); ev.target.blur(); }
  });
  window.addEventListener('popstate', fromHash);
  window.addEventListener('hashchange', fromHash);

  function load() {
    api('GET', BASE).then(function (d) {
      S.loading = false;
      S.list = Array.isArray(d.memories) ? d.memories.filter(function (m) { return m && E.MEMORY_ID.test(m.id || '') && E.KINDS.indexOf(m.kind) >= 0; }) : [];
      S.byId = {};
      S.list.forEach(function (m) { S.byId[m.id] = m; });
      S.sources = d.sources || {};
      renderAll();
      fromHash();
    }, function () { S.loading = false; S.err = 1; renderAll(); });
  }

  function elsewhere() {
    root.innerHTML = '<section class="fam-hello"><h1>Recuerdos</h1>' +
      '<p>Esta página es parte del sitio de la familia en apps.rozavala.com. · This page belongs to the family site at apps.rozavala.com.</p>' +
      '<a class="fam-btn" href="index.html">Ir a las apps · Go to the apps</a></section>';
  }

  // ---------------------------------------------------------------
  // Start
  // ---------------------------------------------------------------
  if (typeof zsFamilySite !== 'function' || !zsFamilySite() || !E || !A) { elsewhere(); return; }
  var me = typeof zsFamilyMe === 'function' ? zsFamilyMe() : null;
  if (!me) { S.err = 1; S.loading = false; renderAll(); return; }
  S.me = { id: me.id, name: me.name, lang: me.lang || 'es', isAdmin: !!me.isAdmin };
  S.f = E.readQuery(location.search);
  renderAll();
  load();
})();
