/* ================================================================
   ÁRBOL FAMILIAR 🌳 — the family tree (js/arbol.js)

   The family's tree is imported by a parent from a GEDCOM file (Parents
   Corner, or the 🔒 button here) and stored as HOUSEHOLD data: see
   js/arbol-store.js. Kids explore it:

     Tree     pan/zoom portrait cards, two ways: Ancestors (the kid, then parents,
              grandparents and further back) or Relatives (from the parents,
              grandparents or great-grandparents down: brothers and sisters,
              aunts and uncles, cousins and their children; js/arbol-desc.js)
     Person   a portrait, a mini timeline, a map of the places, notes if allowed
     Related  "How are we related?" for any two people (js/arbol-kin.js)
     Map      "Where did our family come from?" (js/world-map-data.js)
     Quiz     "Who was Abuela's father?" (js/arbol-quiz.js)
   Other apps open a person with arbol-familiar.html?person=<id> (js/arbol-roots.js
   gives them the kid's ancestors without reading the whole tree each time).

   Age tiers (getAgeTier): the youngest see their brothers and sisters,
   parents and grandparents on big cards and a "tap your grandmother" game;
   6 to 8 see three generations, and their relatives from the grandparents
   down; older kids see up to six, and their relatives from the parents,
   grandparents or great-grandparents down.

   Per kid, one JSON blob at zs_arbol_<kid>, only ever extended:
     { v:1, q:{ grand|who|where|term|older: best score 0..5 }, seen:{ <personId>:1 },
       rel:<times asked>, map:0|1, last:'YYYY-MM-DD',
       tv:{ m:'anc'|'rel', l:1..3, s:<side>, g:<generations down, 0 default> } (the Tree tab as last left) }
   The tree itself is not per kid. It is never written here except by a
   parent (import, the kids' links, the two privacy switches).

   Everything the file says is UNTRUSTED text: it is only ever drawn through
   esc() or as SVG text, never as markup.

   On the extended-family site (zavalaguzman.com, js/auth.js) the reader is
   a grown-up signed in with their own Google account, and the tree is the
   extended family's own (its own server). There:
     - no PIN: a family admin (FAMILY_ADMINS) opens the 🔒 area directly;
       everyone else never sees it;
     - anyone adds photos, documents and voice notes, and may delete what
       they added themselves; an admin may delete anything;
     - importing a GEDCOM file, linking people, the privacy switches and
       deleting the tree are for admins (the server refuses an emptied tree
       from anyone else);
     - each person says which one they are in the tree themselves.
   ================================================================ */
var Arbol = (function() {
  'use strict';

  var Store = ArbolStore, Kin = ArbolKin, Desc = ArbolDesc, Art = ArbolArt, Quiz = ArbolQuiz, Places = ArbolPlaces, G = Gedcom, Files = ArbolFiles, Voice = ArbolVoice;
  var PREFIX = 'zs_arbol_';

  var root = null, user = null, age = 8, tier = 'intermediate', kidKey = '';
  // the extended-family site: no PIN, admins manage, everyone adds (see above)
  var FAM = typeof zsFamilySite === 'function' && zsFamilySite();
  function famAdmin() { return FAM && !!(user && user.isAdmin); }
  // Círculos: someone who sees only some circles reads the tree and changes nothing (the server
  // refuses every write anyway); no upload, recording or delete controls, and a clear notice
  var RO = FAM && (function() {
    try { var t = document.querySelector('meta[name="zs-family"]'); return !!(t && (JSON.parse(t.getAttribute('content')) || {}).limited === true); } catch (e) { return false; }
  })();
  function roNote() { return RO ? '<p class="ar-ro" role="note">👀 ' + esc(T('Puedes mirar el árbol, sus fotos y grabaciones. Cambiarlo o agregarle cosas lo hacen otros de la familia.', 'You can look at the tree, its photos and recordings. Changing it or adding to it is up to others in the family.')) + '</p>' : ''; }
  function push(t, ts) { return RO ? Promise.resolve() : ArbolSync.push(t, ts); }
  // the kids' words on the household site, the family's on the family site
  function K(es, en, fes, fen) { return FAM ? T(fes, fen) : T(es, en); }
  var tree = null, treeTs = 0, idx = null, livingSet = null, vcache = {}, ccache = {};
  var ready = false, staleTree = false, syncing = null;
  var data = null;
  var st = { view: 'home', pid: null, root: null, depth: 0, hist: [], q: null, rel: { a: null, b: null, pick: null, text: '' }, map: { gen: 0, sel: null }, par: null, imp: null, pq: {}, fail: false, tm: 'anc', tl: 0, ts: 0, tg: 0 };
  var pan = null, panMoved = false;

  // ---------------------------------------------------------------
  // Small helpers
  // ---------------------------------------------------------------
  function esc(s) { return typeof escHtml === 'function' ? escHtml(s) : String(s == null ? '' : s).replace(/[&<>"']/g, function(c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function T(es, en) { return typeof zsT === 'function' ? zsT(es, en) : en; }
  function kl() { return typeof getKidLang === 'function' ? getKidLang() : 'en'; }
  function dl() { var l = kl(); return l === 'es' || l === 'both' ? 'es' : 'en'; }
  function $(sel, el) { return (el || document).querySelector(sel); }
  function $all(sel, el) { return Array.prototype.slice.call((el || document).querySelectorAll(sel)); }
  function cut(s, n) { s = String(s || ''); return s.length > n ? s.slice(0, n - 1) + '…' : s; }
  function toast(m) { if (typeof ZsDialog !== 'undefined') ZsDialog.toast(m); }
  function log(m) { if (typeof ActivityLog !== 'undefined') { try { ActivityLog.log('Árbol familiar', '🌳', m); } catch (e) {} } }
  function sfx(n) { if (typeof SFX !== 'undefined' && SFX[n]) { try { SFX[n](); } catch (e) {} } }
  function isLittle() { return tier === 'beginner'; }
  function today() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function nowYear() { return new Date().getFullYear(); }
  function say(text) {
    if (typeof ZsSpeak !== 'undefined' && ZsSpeak.say) { try { ZsSpeak.say(text, dl()); } catch (e) {} }
  }
  function sayBtn(text) { return typeof ZsSpeak !== 'undefined' && ZsSpeak.button ? ZsSpeak.button(text, dl()) : ''; }

  // ---------------------------------------------------------------
  // Storage: the household tree, and this kid's progress
  // ---------------------------------------------------------------
  // The tree lives in IndexedDB (js/arbol-db.js): a big one does not fit in localStorage.
  function loadTree() {
    return ArbolDB.get().then(function(rec) {
      treeTs = rec ? rec.ts : 0;
      applyTree(rec ? rec.tree : null);
      ready = true;
      return tree;
    }, function() { ready = true; applyTree(null); return null; });
  }
  function applyTree(t) {
    if (!t || typeof t !== 'object' || !t.P || typeof t.P !== 'object' || !Object.keys(t.P).length) t = null;
    if (t) {
      if (!t.F || typeof t.F !== 'object') t.F = {};
      if (!t.cfg || typeof t.cfg !== 'object') t.cfg = {};
      if (!t.cfg.map || typeof t.cfg.map !== 'object') t.cfg.map = {};
      t.cfg.notes = t.cfg.notes ? 1 : 0;
      t.cfg.living = t.cfg.living ? 1 : 0;
    }
    tree = t;
    vcache = {}; ccache = {};
    idx = t ? Kin.index(t) : null;
    livingSet = t ? Store.livingSet(t, nowYear()) : {};
    return t;
  }
  // Resolves true once saved on this device; the upload to the family server follows on its own.
  function saveTree() {
    if (RO) { vcache = {}; ccache = {}; return Promise.resolve(true); }   // this page only, never stored
    var ts = Date.now();
    vcache = {}; ccache = {};
    return ArbolDB.put(tree, ts).then(function() {
      treeTs = ts;
      push(tree, ts).catch(function(e) { if (typeof Debug !== 'undefined') Debug.error('[Arbol] upload failed', e && e.message); });
      return true;
    }, function() { return false; });
  }

  // Bring this device and the family server in line: the newer tree wins.
  function syncTree() {
    if (syncing || !ArbolSync.online()) return syncing || Promise.resolve();
    syncing = ArbolSync.pull(treeTs).then(function(r) {
      if (!r) { if (tree) return push(tree, treeTs || Date.now()); return; }
      if (r.same) { if (tree && r.ts < treeTs) return push(tree, treeTs); return; }
      if (r.empty) {
        if (!tree || treeTs >= r.ts) return;
        return ArbolDB.clear().then(function() { treeTs = 0; refreshFromStore(null); });
      }
      return ArbolDB.put(r.tree, r.ts).then(function() { treeTs = r.ts; refreshFromStore(r.tree); });
    }).catch(function(e) {
      if (typeof Debug !== 'undefined') Debug.error('[Arbol] sync failed', e && e.message);
    }).then(function() { syncing = null; });
    return syncing;
  }
  function refreshFromStore(t) {
    // never swap the tree out from under a parent's screen or a quiz in progress
    if (st.view === 'parents' || st.q || st.rec) { staleTree = true; return; }
    applyTree(t); render();
  }

  function dataKey() { return typeof getUserAppKey === 'function' ? getUserAppKey(PREFIX) : null; }
  function loadData() {
    var key = dataKey(), d = {};
    if (key) { try { d = JSON.parse(localStorage.getItem(key)) || {}; } catch (e) { d = {}; } }
    if (!d || typeof d !== 'object' || Array.isArray(d)) d = {};
    if (!d.q || typeof d.q !== 'object') d.q = {};
    if (!d.seen || typeof d.seen !== 'object') d.seen = {};
    d.rel = d.rel | 0; d.map = d.map ? 1 : 0; d.v = 1;
    if (d.tv && typeof d.tv === 'object' && !Array.isArray(d.tv)) {
      d.tv = { m: d.tv.m === 'rel' ? 'rel' : 'anc', l: [1, 2, 3].indexOf(d.tv.l) >= 0 ? d.tv.l : 2, s: Math.max(0, Math.min(3, d.tv.s | 0)), g: Math.max(0, Math.min(Desc.MAXGEN, d.tv.g | 0)) };
    } else delete d.tv;
    return d;
  }
  function saveData() {
    var key = dataKey();
    if (!key || !data) return;
    data.last = today();
    try { localStorage.setItem(key, JSON.stringify(data)); } catch (e) {}
    if (typeof CloudSync !== 'undefined' && CloudSync.online) CloudSync.push(key);
  }
  function starsNow() { return typeof getAppStars === 'function' ? getAppStars('arbol', data || {}) : 0; }

  // ---------------------------------------------------------------
  // People, as a kid may see them
  // ---------------------------------------------------------------
  function V(id) {
    if (!tree || !tree.P[id]) return null;
    if (!vcache[id]) vcache[id] = Store.view(tree, id, { cfg: tree.cfg, living: livingSet, lang: dl() });
    return vcache[id];
  }
  function VP(id) {          // a parent's view: real names
    return Store.view(tree, id, { cfg: { living: 1, notes: 0 }, living: livingSet, lang: dl() });
  }
  function kindOf(v) {
    if (!v || v.birthYear == null) return 'adult';
    var end = v.deathYear != null ? v.deathYear : nowYear(), a = end - v.birthYear;
    return a < 13 ? 'child' : a >= 65 ? 'elder' : 'adult';
  }
  function cc(id) {          // the country of a person's birthplace, if it can be told
    if (ccache[id] === undefined) {
      var v = V(id);
      ccache[id] = v && v.birthPlace && Places ? (Places.country(v.birthPlace) || null) : null;
    }
    return ccache[id];
  }
  function countryName(code) { return Places.name(code, dl()) || String(code || '').toUpperCase(); }
  function countryNameKid(code) { return T(Places.name(code, 'es') || code, Places.name(code, 'en') || code); }
  function hasFlag(code) { return typeof WorldMap !== 'undefined' && code && WorldMap.hasFlag && WorldMap.hasFlag(code); }
  function flagInline(code, x, y, w) {
    if (!hasFlag(code)) return '';
    var h = Math.round(w * (WorldMap.flagRatio ? (WorldMap.flagRatio(code) || 0.667) : 0.667));
    return WorldMap.flag(code).replace('<svg ', '<svg x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" ');
  }
  function flagHtml(code, w) {
    if (!hasFlag(code)) return '';
    return '<span class="ar-flag" style="width:' + w + 'px">' + WorldMap.flag(code) + '</span>';
  }
  function inTree(id) { return !!(id && tree && tree.P[id] && !tree.P[id].gone); }
  // Who the reader is in the tree: the link in the tree itself (made by a
  // parent, an admin, or the person tapping their own name), or, on the
  // family site, an admin's link from the person's email (the server sends it
  // as treeId) while the tree has no link of its own for them. The email link
  // is not copied into the tree: saving the tree pushes all of it (thousands
  // of people) as this reader, only to repeat what the server already knows,
  // and an admin who changes or removes the email link should see that take
  // effect on the person's next visit.
  function meId() {
    var m = tree && tree.cfg.map[kidKey];
    if (inTree(m)) return m;
    if (FAM && !m) { var t = famTreeId(); if (inTree(t)) return t; }
    return null;
  }
  function famTreeId() { var me = FAM && typeof zsFamilyMe === 'function' ? zsFamilyMe() : null; return me && me.treeId ? me.treeId : null; }
  function fullName(id) { var v = V(id); return v ? v.name : ''; }

  function termPair(a, b) {      // what a is to b, in each language: the word, and the words after "es" when b is the kid
    var rel = Kin.relate(idx, a, b), sex = tree.P[a].z || '';
    if (rel.kind === 'none' || rel.kind === 'far') return null;
    return { es: Kin.term(rel, 'es', sex), en: Kin.term(rel, 'en', sex), yes: Kin.phrase(rel, 'es', sex, { you: true }), yen: Kin.phrase(rel, 'en', sex, { you: true }) };
  }
  function termFor(a, b) { var p = termPair(a, b); return p ? T(p.es, p.en) : ''; }

  // ---------------------------------------------------------------
  // Navigation
  // ---------------------------------------------------------------
  function snap() { return { view: st.view, pid: st.pid, depth: st.depth, root: st.root }; }
  function go(view, o) {
    stopSpeech();
    if (st.rec) closeRecorder();
    Voice.Player.stop();
    if (st.view !== view || (o && o.pid && o.pid !== st.pid)) {
      if (!(o && o.noHist)) { st.hist.push(snap()); if (st.hist.length > 40) st.hist.shift(); }
    }
    st.view = view;
    st.fview = null; st.fup = null; st.crop = null;
    if (o && o.pid !== undefined) st.pid = o.pid;
    if (o && o.depth !== undefined) st.depth = o.depth;
    // a person's page opened, for the family site's Actividad (js/family-seen.js; nothing elsewhere)
    if (view === 'person' && st.pid && typeof window.zsSeen === 'function') window.zsSeen('arbol', 'person', st.pid);
    render();
    window.scrollTo(0, 0);
  }
  function back() {
    if (st.rec) closeRecorder();
    Voice.Player.stop();
    var h = st.hist.pop();
    if (!h) { st.view = 'home'; render(); return; }
    st.view = h.view; st.pid = h.pid; st.depth = h.depth; st.root = h.root;
    render();
  }
  function stopSpeech() { if (typeof ZsSpeak !== 'undefined' && ZsSpeak.stop) { try { ZsSpeak.stop(); } catch (e) {} } }

  // ---------------------------------------------------------------
  // Frame
  // ---------------------------------------------------------------
  function head(title, sub) {
    var stars = starsNow();
    return '<header class="ar-head"><div class="ar-brand">' + Art.icon(36) + '<span>' + esc(title || T('Árbol familiar', 'Family Tree')) + '</span></div>' +
      (user && stars ? '<span class="ar-stars" aria-label="' + esc(T('Estrellas', 'Stars')) + '">⭐ ' + stars + '</span>' : '') + '</header>' +
      (sub ? '<p class="ar-lead">' + sub + '</p>' : '');
  }
  function backBar(label) {
    return '<div class="ar-bar"><button class="ar-back" data-act="back" aria-label="' + esc(T('Volver', 'Back')) + '">← ' + esc(label || T('Volver', 'Back')) + '</button></div>';
  }
  function parentBtn() {
    if (FAM && !famAdmin()) return '';
    return '<div class="ar-foot"><button class="ar-lock" data-act="parent">🔒 ' + esc(K('Para papás', 'For parents', 'Administrar', 'Manage')) + '</button></div>';
  }

  function render() {
    if (!root) return;
    if (staleTree && st.view !== 'parents' && !st.q && !st.rec) { staleTree = false; loadTree().then(render); return; }
    clearPan();
    if (typeof ZsCanvas !== 'undefined') ZsCanvas.releaseIn(root);
    var html = '';
    if (st.view === 'parents') html = viewParents();
    else if (!ready) html = '<div class="ar-empty"><p>' + esc(T('Cargando el árbol…', 'Loading the tree…')) + '</p></div>';
    else if (!user) html = viewNoUser();
    else if (!tree) html = viewEmpty();
    else if (!meId() && st.view !== 'person') html = viewUnlinked();
    else {
      switch (st.view) {
        case 'tree': html = viewTree(); break;
        case 'person': html = viewPerson(); break;
        case 'related': html = viewRelated(); break;
        case 'map': html = viewMap(); break;
        case 'quiz': html = viewQuiz(); break;
        case 'voices': html = viewVoices(); break;
        default: html = viewHome();
      }
    }
    root.innerHTML = html;
    after();
  }

  function after() {
    if (st.view === 'tree' && tree && meId()) mountTree();
    if (st.view === 'parents') mountParents();
    if (st.crop) mountCrop();
    if (st.mefocus) {
      var mq = $('#ar-meq');
      if (mq) { st.mefocus = false; try { mq.focus({ preventScroll: true }); } catch (e) {} }
    }
    if (st.rec && st.rec.phase === 'rec') drawMeter();
    // the recorder is a dialog: move the focus into it when its step changes
    if (st.rec && st.rec.focused !== st.rec.phase) {
      st.rec.focused = st.rec.phase;
      var f = root.querySelector('.ar-vrec .ar-vbig, .ar-vrec [data-act=vsave]:not([disabled])');
      if (f) { try { f.focus({ preventScroll: true }); } catch (e) {} }
    }
  }

  // ---------------------------------------------------------------
  // Home and the empty states
  // ---------------------------------------------------------------
  function viewNoUser() {
    if (FAM) return head() + '<div class="ar-empty">' + Art.hero(380) +
      '<p>' + esc(T('No pudimos saber quién eres. Vuelve al inicio de la familia y entra otra vez.', 'We could not tell who you are. Go back to the family home and sign in again.')) + '</p>' +
      '<p><a class="ar-btn" href="/">' + esc(T('Ir al inicio', 'Go to the family home')) + '</a></p></div>';
    return head() + '<div class="ar-empty">' + Art.hero(380) +
      '<p>' + esc(T('Entra con tu perfil desde el inicio para ver el árbol de tu familia.', 'Sign in from the home page to see your family tree.')) + '</p></div>' + parentBtn();
  }
  function viewEmpty() {
    if (FAM) return head() + '<div class="ar-empty">' + Art.hero(380) +
      '<h2>' + esc(T('Muy pronto: ¡el árbol de la familia!', 'Coming soon: the family tree!')) + '</h2>' +
      '<p>' + esc(T('Todavía no hay un árbol. Un administrador de la familia lo puede subir desde un archivo GEDCOM.', 'There is no tree yet. A family admin can add it from a GEDCOM file.')) + '</p></div>' + parentBtn();
    return head() + '<div class="ar-empty">' + Art.hero(380) +
      '<h2>' + esc(T('Muy pronto: ¡el árbol de tu familia!', 'Coming soon: your family tree!')) + '</h2>' +
      '<p>' + esc(T('Pídele a un adulto que prepare el árbol. Después podrás conocer a tus abuelos y a toda la familia.', 'Ask a grown-up to set up the tree. Then you can meet your grandparents and the whole family.')) + '</p></div>' + parentBtn();
  }
  function viewUnlinked() {
    if (FAM && st.meq == null) {
      // start from the name the family knows them by (their roster member, see
      // vps/family-site.js nameOf); a name still made from their email is no
      // help: an empty box, ready to type in (see after())
      var me = typeof zsFamilyMe === 'function' ? zsFamilyMe() : null;
      st.meq = me && me.named ? me.name : '';
      st.mefocus = !st.meq;
    }
    if (FAM) return head() + '<div class="ar-empty">' + Art.hero(380) +
      '<h2>' + esc(T('¿Quién eres tú en el árbol?', 'Which one are you in the tree?')) + '</h2>' +
      '<p>' + esc(st.meq ? T('Buscamos con tu nombre. Toca el tuyo y el árbol empieza en ti; si no está, cambia la búsqueda.', 'We searched with your name. Tap yours and the tree starts from you; if it is not there, change the search.')
                         : T('Busca tu nombre y tócalo. Así el árbol empieza en ti.', 'Search for your name and tap it. Then the tree starts from you.')) + '</p>' +
      '<label class="ar-lbl" for="ar-meq">' + esc(T('Buscar en el árbol', 'Search the tree')) + '</label>' +
      '<input id="ar-meq" class="ar-kq" type="search" autocomplete="off" value="' + esc(st.meq || '') + '" placeholder="' + esc(T('Tu nombre…', 'Your name…')) + '">' +
      '<div class="ar-kres" id="ar-meres">' + meResults() + '</div></div>' + parentBtn();
    return head() + '<div class="ar-empty">' + Art.hero(380) +
      '<h2>' + esc(T('¿Dónde estás tú en el árbol?', 'Where are you in the tree?')) + '</h2>' +
      '<p>' + esc(T('Un adulto tiene que decir cuál eres tú en el árbol. ¡Pídeselo!', 'A grown-up needs to say which one is you in the tree. Ask them!')) + '</p></div>' + parentBtn();
  }

  // The family site: the people a search for "me" finds, as this reader may see them.
  function meResults() {
    var q = st.meq || '';
    if (!q || !tree) return '';
    var list = famSearch(q, famAdmin() ? { living: 1, notes: 0 } : tree.cfg);
    if (!list.length) return '<p class="ar-kno">' + esc(T('No encontramos ese nombre. Prueba con otro, o solo tu primer nombre.', 'That name was not found. Try another one, or just your first name.')) + '</p>';
    return list.map(function(r) {
      return '<button class="ar-kpick" data-act="linkme" data-id="' + esc(r.id) + '"><b>' + esc(r.name) + '</b><small>' + esc((r.years ? r.years + ' · ' : '') + (r.birthPlace || '')) + '</small></button>';
    }).join('');
  }
  // A grown-up looking for themselves (or a relative) on the family site: people
  // with every word of the search first; if nobody has them all, people with
  // some of the longer words (a hub name like "Tía Marta Soto" still finds a
  // living Marta, who shows by first name only while the privacy switch is
  // off). Living people come before the rest, then the closer matches.
  function famSearch(q, cfg) {
    var words = Store.norm(q).split(' ').filter(Boolean);
    if (!words.length) return [];
    var o = { cfg: cfg, living: livingSet, lang: dl(), brief: true }, hits = [], id, v, hay, n;
    function pass(need, ws) {
      for (id in tree.P) {
        if (tree.P[id].gone) continue;
        v = Store.view(tree, id, o);
        hay = Store.norm(v.name + ' ' + (v.nick || ''));
        n = 0; ws.forEach(function(w) { if (hay.indexOf(w) >= 0) n++; });
        if (n >= need) hits.push({ v: v, n: n });
      }
    }
    pass(words.length, words);
    if (!hits.length && words.length > 1) {
      var long = words.filter(function(w) { return w.length >= 3; });
      if (long.length) pass(1, long);
    }
    hits.forEach(function(h, i) { h.i = i; });
    hits.sort(function(a, b) { return (b.v.living - a.v.living) || (b.n - a.n) || (a.i - b.i); });
    return hits.slice(0, 8).map(function(h) { return h.v; });
  }

  function ancestorStats() {
    var d = Kin.up(idx, meId(), 14), n = 0, gens = 0, id, codes = {};
    for (id in d) { if (d[id] > 0) { n++; gens = Math.max(gens, d[id]); if (cc(id)) codes[cc(id)] = 1; } }
    return { n: n, gens: gens, countries: Object.keys(codes).length };
  }

  function viewHome() {
    var me = V(meId()), s = ancestorStats(), little = isLittle();
    var cards = [];
    cards.push(card('tree', '🌳', little ? T('Mi familia', 'My family') : T('Mi árbol', 'My tree'), little ? T('Conoce a tus abuelos', 'Meet your grandparents') : T('Abuelos, tíos, primos y más atrás', 'Grandparents, cousins and further back'), '#3f8f5a'));
    if (!little) {
      cards.push(card('related', '🔗', T('¿Cómo somos parientes?', 'How are we related?'), T('Elige a dos personas', 'Pick any two people'), '#3d6fb3'));
      cards.push(card('map', '🗺️', T('¿De dónde venimos?', 'Where did we come from?'), T('Los lugares de la familia', 'The places of our family'), '#1f8a85'));
    }
    if (!little || anyVoices()) cards.push(card('voices', '🎙️', T('Voces de la familia', 'Family voices'), little ? T('Escucha a tus abuelos', 'Listen to your grandparents') : T('Escucha y graba sus historias', 'Listen to and record their stories'), '#a0522d'));
    cards.push(card('quiz', '⭐', T('Juego de la familia', 'Family game'), little ? T('Toca a tu abuela', 'Tap your grandmother') : T('Preguntas sobre tu familia', 'Questions about your family'), '#c9892b'));
    return head() + '<section class="ar-hello">' + Art.hero(420) +
      '<h2>' + esc(T('Hola, ' + me.first + '. Este es el árbol de tu familia.', 'Hi, ' + me.first + '. This is your family tree.')) + '</h2>' +
      (s.n ? '<p class="ar-facts">' + esc(T('Ya encontramos ' + s.n + ' antepasados en ' + s.gens + ' generaciones' + (s.countries ? ' y ' + s.countries + (s.countries === 1 ? ' país' : ' países') : '') + '.',
                                             'We found ' + s.n + ' ancestors across ' + s.gens + ' generations' + (s.countries ? ' in ' + s.countries + (s.countries === 1 ? ' country' : ' countries') : '') + '.')) + '</p>' : '') +
      '</section>' + roNote() + '<div class="ar-cards">' + cards.join('') + '</div>' + parentBtn();
  }
  function card(act, icon, title, sub, color) {
    return '<button class="ar-card-btn" data-act="open" data-to="' + act + '" style="--c:' + color + '"><span class="ar-card-ico">' + icon + '</span>' +
      '<span class="ar-card-tx"><b>' + esc(title) + '</b><small>' + esc(sub) + '</small></span></button>';
  }

  // ---------------------------------------------------------------
  // The tree: pedigree cards you can drag and zoom
  // ---------------------------------------------------------------
  var CW = 124, CH = 118, GX = 12, GY = 46;

  function maxDepth() { return tier === 'beginner' ? 2 : tier === 'intermediate' ? 3 : tier === 'advanced' ? 4 : 5; }
  // A pedigree is as wide as its oldest row (2 to the power of the depth, cards side by side),
  // so on a phone it starts at grandparents and a parent can go deeper with the chips or by zooming.
  function startDepth() {
    if (st.depth) return st.depth;
    var narrow = (window.innerWidth || 800) < 600;
    return Math.min(maxDepth(), narrow ? 2 : 3);
  }

  // o (the Relatives view): { tone, cls, fill, lab: [line, line], say: the relation, for the label }
  function cardSvg(id, g, x, y, w, h, o) {
    o = o || {};
    var v = V(id), tone = o.tone || Art.TONES[Math.min(g, Art.TONES.length - 1)], code = cc(id);
    var label = v.name + (v.years ? ', ' + v.years : '') + (o.say ? ', ' + o.say : '');
    var s = '<g class="ar-pcard' + (o.cls ? ' ' + o.cls : '') + '" data-act="person" data-id="' + esc(id) + '" tabindex="0" role="button" aria-label="' + esc(label) + '" transform="translate(' + x + ' ' + y + ')">' +
      '<rect width="' + w + '" height="' + h + '" rx="14" fill="' + (o.fill || tone[0]) + '" stroke="' + tone[2] + '" stroke-width="2.4"/>' +
      '<g transform="translate(' + (w / 2 - 26) + ' 8) scale(.52)" clip-path="url(#arClip)">' + faceSvg(id, kindOf(v), tone[1]) + '</g>' +
      '<text x="' + w / 2 + '" y="76" text-anchor="middle" class="ar-t1">' + esc(cut(v.first, 13)) + '</text>' +
      '<text x="' + w / 2 + '" y="92" text-anchor="middle" class="ar-t2">' + esc(cut(v.surname, 17)) + '</text>' +
      '<text x="' + w / 2 + '" y="108" text-anchor="middle" class="ar-t3">' + esc(v.years) + '</text>';
    (o.lab || []).forEach(function(t, i) {
      s += '<text x="' + w / 2 + '" y="' + (126 + i * 13) + '" text-anchor="middle" class="ar-t4">' + esc(t) + '</text>';
    });
    if (code) s += '<g class="ar-cflag">' + flagInline(code, w - 31, 7, 24) + '</g>';
    return s + '</g>';
  }
  function ghostSvg(x, y, w, h) {
    return '<g transform="translate(' + x + ' ' + y + ')" aria-hidden="true"><rect width="' + w + '" height="' + h + '" rx="14" fill="none" stroke="#c9c2b0" stroke-width="2" stroke-dasharray="6 6"/>' +
      '<g transform="translate(' + (w / 2 - 26) + ' 8) scale(.52)" clip-path="url(#arClip)">' + Art.person('unknown', '#9a917c') + '</g>' +
      '<text x="' + w / 2 + '" y="84" text-anchor="middle" class="ar-t2">?</text></g>';
  }

  function buildPedigree(rootId, depth) {
    var rows = Kin.pedigree(idx, rootId, depth), G_ = depth, unit = CW + GX, total = Math.pow(2, G_) * unit;
    var out = '', conn = '', cards = '', g, i, id, x, y, block, n, cx, parents, cxp, yTop;
    var maxG = 0;
    for (g = 0; g <= G_; g++) {
      n = rows[g].length; block = total / n; y = (G_ - g) * (CH + GY);
      for (i = 0; i < n; i++) {
        id = rows[g][i];
        x = i * block + block / 2 - CW / 2;
        var childId = g > 0 ? rows[g - 1][i >> 1] : null;
        if (id) {
          cards += cardSvg(id, g, x.toFixed(1), y, CW, CH); maxG = g;
        } else if (g > 0 && childId) {
          // one parent is known and the other is not: show a dashed "?" for the missing one
          var sib = rows[g][i ^ 1];
          if (sib) cards += ghostSvg(x.toFixed(1), y, CW, CH);
          else continue;
        } else continue;
        if (g > 0 && childId) {
          var bx = (i >> 1) * (total / rows[g - 1].length) + (total / rows[g - 1].length) / 2;
          var cyTop = (G_ - (g - 1)) * (CH + GY);
          var px = x + CW / 2, py = y + CH, mid = cyTop - GY / 2;
          conn += '<path d="M' + bx.toFixed(1) + ' ' + cyTop + ' V' + mid.toFixed(1) + ' H' + px.toFixed(1) + ' V' + py + '" />';
        }
      }
    }
    return { svg: '<g class="ar-conn">' + conn + '</g>' + cards, w: total, h: (G_ + 1) * CH + G_ * GY, depth: G_, maxG: maxG };
  }

  function viewTree() {
    var me = meId(), rootId = st.root && tree.P[st.root] ? st.root : me;
    st.ped = null; st.relc = null;
    if (isLittle()) return viewLittleFamily(me);
    if (st.tm === 'rel') return viewRelatives(rootId);
    var depth = startDepth();
    var ped = buildPedigree(rootId, depth);
    st.ped = ped;
    return head() + backBar(T('Inicio', 'Home')) + modeChips() +
      '<h2 class="ar-h2">' + esc(T('El árbol de ' + V(rootId).first, V(rootId).first + '’s tree')) + '</h2>' +
      '<div class="ar-treebox"><svg id="ar-tree" class="ar-svg" role="group" aria-label="' + esc(T('Árbol familiar. Arrastra para moverte y usa + y − para acercar.', 'Family tree. Drag to move around and use + and − to zoom.')) + '">' +
      '<defs><clipPath id="arClip"><circle cx="50" cy="50" r="48"/></clipPath></defs><g id="ar-tree-g">' + ped.svg + '</g></svg>' +
      '<div class="ar-zoom" role="group" aria-label="' + esc(T('Zoom', 'Zoom')) + '">' +
      '<button data-act="zoom" data-f="1.35" aria-label="' + esc(T('Acercar', 'Zoom in')) + '">+</button>' +
      '<button data-act="zoom" data-f="0.74" aria-label="' + esc(T('Alejar', 'Zoom out')) + '">−</button>' +
      '<button data-act="fit" aria-label="' + esc(T('Ver todo', 'See everything')) + '">⤢</button></div></div>' +
      '<div class="ar-gens"><span>' + esc(T('Generaciones', 'Generations')) + '</span>' +
      [2, 3, 4, 5, 6, 7].filter(function(n) { return n <= 7; }).map(function(n) {
        return '<button class="ar-chip' + (n === depth ? ' on' : '') + '" data-act="depth" data-n="' + n + '">' + n + '</button>';
      }).join('') + '</div>' +
      '<p class="ar-hint">' + esc(T('Toca una tarjeta para conocer a esa persona.', 'Tap a card to meet that person.')) + '</p>' + parentBtn();
  }

  function viewLittleFamily(me) {
    var rows = Kin.pedigree(idx, me, 2), parents = rows[1], gps = rows[2];
    function big(id, ph) {
      if (!id) return ph ? '<div class="ar-big ghost" aria-hidden="true">' + Art.portrait('unknown', '#9a917c', 84) + '<b>?</b></div>' : '';
      var v = V(id), code = cc(id);
      var hasV = voices(id).length > 0;
      return '<button class="ar-big" data-act="person" data-id="' + esc(id) + '" aria-label="' + esc(v.name + (hasV ? T(', tiene grabaciones', ', has recordings') : '')) + '">' +
        pp(id, kindOf(v), '#3f8f5a', 96) + (hasV ? '<span class="ar-vbadge" aria-hidden="true">' + speakerBadge() + '</span>' : '') + '<b>' + esc(v.first) + '</b>' +
        '<small>' + esc(id === me ? T('Yo', 'Me') : termFor(id, me)) + '</small>' + (code ? '<span class="ar-bigflag">' + flagHtml(code, 34) + '</span>' : '') + '</button>';
    }
    var sibs = Kin.siblings(idx, me).filter(inTree).slice(0, 8);
    return head() + backBar(T('Inicio', 'Home')) + '<h2 class="ar-h2">' + esc(T('Mi familia', 'My family')) + '</h2>' +
      '<div class="ar-me">' + big(me, false) + '</div>' +
      (sibs.length ? '<h3 class="ar-h3">' + esc(T('Mis hermanos', 'My brothers and sisters')) + '</h3><div class="ar-bigrow">' + sibs.map(function(id) { return big(id, false); }).join('') + '</div>' : '') +
      '<h3 class="ar-h3">' + esc(T('Mis papás', 'My parents')) + '</h3><div class="ar-bigrow">' + parents.map(function(id) { return big(id, true); }).join('') + '</div>' +
      '<h3 class="ar-h3">' + esc(T('Mis abuelos', 'My grandparents')) + '</h3><div class="ar-bigrow four">' + gps.map(function(id) { return big(id, true); }).join('') + '</div>' + parentBtn();
  }

  // ---- Relatives: from an ancestor couple down (js/arbol-desc.js) ------------
  var RW = 124, RH = 148, RSG = 30, RGX = 18, RGY = 62;

  function modeChips() {
    var m = st.tm === 'rel' ? 'rel' : 'anc';
    function b(k, icon, es, en) {
      return '<button class="ar-chip' + (m === k ? ' on' : '') + '" data-act="tmode" data-m="' + k + '" aria-pressed="' + (m === k) + '">' + icon + ' ' + esc(T(es, en)) + '</button>';
    }
    return '<div class="ar-modes" role="group" aria-label="' + esc(T('Qué mostrar', 'What to show')) + '">' +
      b('anc', '🌳', 'Antepasados', 'Ancestors') + b('rel', '👪', 'Familia', 'Relatives') + '</div>';
  }
  // Where the chart may start, by tier: 6 to 8 from the grandparents (the parents when the
  // grandparents are not in the tree); older kids and grown-ups from any of the three.
  function relLevels(rootId) {
    var ok = [1, 2, 3].filter(function(l) { return Desc.starts(idx, rootId, l).length > 0; });
    if (tier === 'intermediate') return ok.indexOf(2) >= 0 ? [2] : ok.indexOf(1) >= 0 ? [1] : [];
    return ok;
  }
  var LEVEL_WORDS = { 1: ['Padres → hermanos', 'Parents → siblings'], 2: ['Abuelos → primos', 'Grandparents → cousins'], 3: ['Bisabuelos → primos segundos', 'Great-grandparents → second cousins'] };
  var PARTICLES = { de: 1, del: 1, la: 1, las: 1, los: 1, y: 1, van: 1, von: 1, da: 1, di: 1, du: 1, le: 1 };
  // The family name a side goes by: the first surname (with its "de la"), as the reader may see it.
  function famName(id) {
    var v = id ? V(id) : null, words = v && v.surname ? v.surname.split(/\s+/) : [], out = [];
    for (var i = 0; i < words.length; i++) { out.push(words[i]); if (!PARTICLES[words[i].toLowerCase()]) break; }
    return out.join(' ');
  }
  function sideNames(sides) {
    var names = sides.map(function(s) { return famName(s.h) || famName(s.w); });
    return sides.map(function(s, i) {
      var n = names[i], same = names.filter(function(x) { return x === n; }).length > 1;
      if (n && !same) return T('Lado ' + n, n + ' side');
      // no family name the reader may see (living, protected), or two sides with the same one: their first names
      var a = s.h ? V(s.h).first : '', b = s.w ? V(s.w).first : '';
      var who = a && b ? T(a + (/^h?i(?![aeiouáéíóú])/i.test(b) ? ' e ' : ' y ') + b, a + ' and ' + b) : (a || b);
      return n ? T('Lado ' + n + ' (' + who + ')', n + ' side (' + who + ')') : T('Lado de ' + who, who + '’s side');
    });
  }
  // The relation on a card, in at most two short lines: 'prima hermana', '1st cousin' + 'once removed'
  function relLines(c) {
    if (c.me) return [T('Tú', 'You')];
    if (!c.rel) return [];
    var sex = tree.P[c.id].z || '', r = c.rel, base, extra = '';
    if (r.kind === 'blood' && r.key === 'cousin' && r.r) {
      base = Kin.term(Object.assign({}, r, { r: 0 }), dl(), sex);
      extra = dl() === 'es' ? '(' + (r.r === 1 ? '1 generación' : r.r + ' generaciones') + ')' : (r.r === 1 ? 'once' : r.r === 2 ? 'twice' : r.r + ' times') + ' removed';
      return [base, extra];
    }
    base = Kin.term(r, dl(), sex);
    if (!base) return [];
    if (base.length <= 18) return [base];
    var m = /^(.*?) (política|político|político\/a|by marriage)$/.exec(base);
    if (m) return [cut(m[1], 20), m[2]];
    var cutAt = base.lastIndexOf(' ', 18);
    return cutAt > 0 ? [base.slice(0, cutAt), cut(base.slice(cutAt + 1), 20)] : [cut(base, 20)];
  }
  function relTone(c, lev) {
    var up = lev - c.depth, T_ = Art.TONES;
    return T_[up >= 0 ? Math.min(up, T_.length - 1) : Math.min(T_.length - 1, 4 - up)];
  }

  function viewRelatives(rootId) {
    var rv = V(rootId), levels = relLevels(rootId);
    var top = head() + backBar(T('Inicio', 'Home')) + modeChips() +
      '<h2 class="ar-h2">' + esc(T('La familia de ' + rv.first, rv.first + '’s relatives')) + '</h2>';
    if (!levels.length) {
      return top + '<p class="ar-hint">' + esc(T('Todavía no están los papás de ' + rv.first + ' en el árbol, así que no hay parientes que mostrar.', rv.first + '’s parents are not in the tree yet, so there are no relatives to show.')) + '</p>' + parentBtn();
    }
    var lev = levels.indexOf(st.tl) >= 0 ? st.tl : levels.indexOf(2) >= 0 ? 2 : levels[0];
    var sides = Desc.starts(idx, rootId, lev), side = Math.max(0, Math.min(sides.length - 1, st.ts | 0));
    var gChoices = [], g;
    for (g = Math.max(1, lev); g <= Desc.MAXGEN; g++) gChoices.push(g);
    var gens = tier === 'intermediate' ? lev + 1 : (gChoices.indexOf(st.tg) >= 0 ? st.tg : Math.min(Desc.MAXGEN, lev + 1));
    var chart = Desc.build(idx, sides[side].fid, { gens: gens, root: rootId });
    var L = Desc.layout(chart, { w: RW, h: RH, sg: RSG, gx: RGX, gy: RGY });
    st.relc = L;
    var cards = L.cards.map(function(c) {
      var tone = relTone(c, lev), lab = relLines(c), say = c.me ? '' : lab.join(' ');
      var cls = (c.blood ? 'rel' : 'sp') + (c.me ? ' me' : '') + (c.dup ? ' dup' : '');
      return cardSvg(c.id, 0, c.x.toFixed(1), c.y, RW, RH, { tone: tone, cls: cls, fill: c.blood ? null : '#fffdf8', lab: lab, say: say });
    }).join('');
    var rings = L.rings.map(function(r) { return '<circle cx="' + r.x + '" cy="' + r.y + '" r="6"/>'; }).join('');
    var names = sideNames(sides);
    function chips(cls, label, items) {
      return '<div class="ar-gens ' + cls + '"><span>' + esc(label) + '</span>' + items.join('') + '</div>';
    }
    var html = top +
      '<div class="ar-treebox"><svg id="ar-tree" class="ar-svg" role="group" aria-label="' + esc(T('Los parientes de ' + rv.first + '. Arrastra para moverte y usa + y − para acercar.', rv.first + '’s relatives. Drag to move around and use + and − to zoom.')) + '">' +
      '<defs><clipPath id="arClip"><circle cx="50" cy="50" r="48"/></clipPath></defs><g id="ar-tree-g"><g class="ar-conn">' + L.conn.map(function(d) { return '<path d="' + d + '"/>'; }).join('') + '</g>' +
      '<g class="ar-rings">' + rings + '</g>' + cards + '</g></svg>' +
      '<div class="ar-zoom" role="group" aria-label="' + esc(T('Zoom', 'Zoom')) + '">' +
      '<button data-act="zoom" data-f="1.35" aria-label="' + esc(T('Acercar', 'Zoom in')) + '">+</button>' +
      '<button data-act="zoom" data-f="0.74" aria-label="' + esc(T('Alejar', 'Zoom out')) + '">−</button>' +
      '<button data-act="fit" aria-label="' + esc(T('Ver todo', 'See everything')) + '">⤢</button></div></div>';
    if (levels.length > 1) {
      html += chips('ar-rlev', T('Desde', 'Start from'), levels.map(function(l) {
        return '<button class="ar-chip' + (l === lev ? ' on' : '') + '" data-act="tlev" data-n="' + l + '" aria-pressed="' + (l === lev) + '">' + esc(T(LEVEL_WORDS[l][0], LEVEL_WORDS[l][1])) + '</button>';
      }));
    }
    if (sides.length > 1) {
      html += chips('ar-rside', T('¿Qué lado?', 'Which side?'), sides.map(function(sd, i) {
        return '<button class="ar-chip' + (i === side ? ' on' : '') + '" data-act="tside" data-n="' + i + '" aria-pressed="' + (i === side) + '">' + esc(names[i]) + '</button>';
      }));
    }
    if (tier !== 'intermediate' && gChoices.length > 1) {
      html += chips('ar-rgen', T('Generaciones hacia abajo', 'Generations down'), gChoices.map(function(n) {
        return '<button class="ar-chip' + (n === gens ? ' on' : '') + '" data-act="tgen" data-n="' + n + '" aria-pressed="' + (n === gens) + '">' + n + '</button>';
      }));
    }
    var n = chart ? chart.count : 0;
    return html + '<p class="ar-hint">' + esc(T(n + ' parientes de sangre. Toca una tarjeta para conocer a esa persona.', n + ' blood relatives. Tap a card to meet that person.')) +
      (chart && chart.cut ? ' ' + esc(T('Hay más: elige menos generaciones para verlos a todos.', 'There are more: choose fewer generations to see them all.')) : '') + '</p>' + parentBtn();
  }
  function saveTv() {
    if (!data) return;
    data.tv = { m: st.tm === 'rel' ? 'rel' : 'anc', l: st.tl || 2, s: st.ts | 0, g: st.tg | 0 };
    saveData();
  }

  // ---- pan and zoom ------------------------------------------------
  function clearPan() { if (pan && pan.off) pan.off(); pan = null; }

  function mountTree() {
    var svg = $('#ar-tree');
    if (svg && st.relc) {
      pan = attachPan(svg, { x: -24, y: -40, w: st.relc.w + 48, h: st.relc.h + 64 });
      pan.focus(st.relc.rootAt, st.relc.topAt);
      return;
    }
    if (!svg || !st.ped) return;
    var b = { x: -20, y: -20, w: st.ped.w + 40, h: st.ped.h + 40 };
    pan = attachPan(svg, b);
    pan.home();
  }

  function attachPan(svg, b) {
    var vb = { x: b.x, y: b.y, w: b.w, h: b.h }, ptrs = {}, last = null, pinch0 = null, wasPan = false;
    function size() { var r = svg.getBoundingClientRect(); return { w: r.width || 1, h: r.height || 1, l: r.left, t: r.top }; }
    function clamp() {
      var mx = vb.w * 0.4, my = vb.h * 0.4;
      vb.x = Math.max(b.x - mx, Math.min(b.x + b.w - vb.w + mx, vb.x));
      vb.y = Math.max(b.y - my, Math.min(b.y + b.h - vb.h + my, vb.y));
    }
    function apply() {
      var s = size(); vb.h = vb.w * s.h / s.w;
      clamp();
      svg.setAttribute('viewBox', vb.x.toFixed(1) + ' ' + vb.y.toFixed(1) + ' ' + vb.w.toFixed(1) + ' ' + vb.h.toFixed(1));
    }
    function zoomAt(f, px, py) {   // px, py in client px
      var s = size(), nw = Math.max(150, Math.min(b.w * 1.6 + 200, vb.w / f));
      var ux = vb.x + (px - s.l) / s.w * vb.w, uy = vb.y + (py - s.t) / s.w * vb.w;
      var k = nw / vb.w;
      vb.x = ux - (ux - vb.x) * k; vb.y = uy - (uy - vb.y) * k; vb.w = nw;
      apply();
    }
    function onDown(e) {
      ptrs[e.pointerId] = { x: e.clientX, y: e.clientY };
      panMoved = false;
      if (Object.keys(ptrs).length === 1) last = { x: e.clientX, y: e.clientY };
      if (Object.keys(ptrs).length === 2) { var p = pts(); pinch0 = dist(p[0], p[1]); }
    }
    function pts() { return Object.keys(ptrs).map(function(k) { return ptrs[k]; }); }
    function dist(a, c) { return Math.sqrt((a.x - c.x) * (a.x - c.x) + (a.y - c.y) * (a.y - c.y)); }
    function onMove(e) {
      if (!ptrs[e.pointerId]) return;
      var prev = ptrs[e.pointerId];
      ptrs[e.pointerId] = { x: e.clientX, y: e.clientY };
      var n = Object.keys(ptrs).length, s = size();
      if (n === 1) {
        var dx = e.clientX - prev.x, dy = e.clientY - prev.y;
        if (!panMoved && Math.abs(e.clientX - last.x) + Math.abs(e.clientY - last.y) < 7) return;
        panMoved = true;
        vb.x -= dx * vb.w / s.w; vb.y -= dy * vb.w / s.w;
        apply();
      } else if (n === 2) {
        var p = pts(), d = dist(p[0], p[1]);
        if (pinch0) { panMoved = true; zoomAt(d / pinch0, (p[0].x + p[1].x) / 2, (p[0].y + p[1].y) / 2); }
        pinch0 = d;
      }
    }
    function onUp(e) { delete ptrs[e.pointerId]; pinch0 = null; if (Object.keys(ptrs).length === 1) last = pts()[0]; }
    function onWheel(e) { e.preventDefault(); zoomAt(e.deltaY < 0 ? 1.15 : 0.87, e.clientX, e.clientY); }
    svg.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    svg.addEventListener('wheel', onWheel, { passive: false });
    function onResize() { apply(); }
    window.addEventListener('resize', onResize);
    return {
      vb: vb,
      zoom: function(f) { var s = size(); zoomAt(f, s.l + s.w / 2, s.t + s.h / 2); },
      // the reader's card a little below the middle (their parents above it), turned towards the
      // couple the chart starts from as far as the reader stays in view, cards at a readable size
      focus: function(pt, top) {
        var s = size(), k = s.w < 600 ? 0.62 : 0.8, w = Math.max(Math.min(b.w, s.w / k), s.w);
        var cx = pt ? pt.x : 0, room = Math.max(0, w / 2 - 175);    // the card, and the zoom buttons on the right
        if (pt && top) cx = Math.max(pt.x - room, Math.min(pt.x + room, (pt.x + top.x) / 2));
        vb.w = w;
        vb.x = !pt || w >= b.w ? b.x + b.w / 2 - w / 2 : cx - w / 2; apply();
        vb.y = !pt || vb.h >= b.h ? b.y + b.h / 2 - vb.h / 2 : pt.y - vb.h * 0.68; apply();
      },
      fit: function() { vb.x = b.x; vb.y = b.y; vb.w = b.w; apply(); var s = size(); if (vb.h > b.h) vb.y = b.y - (vb.h - b.h) / 2; apply(); },
      home: function() {            // the person, the parents and the grandparents, big enough to read
        var s = size(), depth = st.ped ? st.ped.depth : 2, total = st.ped ? st.ped.w : b.w - 40, rows = Math.min(depth, 2);
        function ext(r) { return (r === 0 ? CW : total - total / Math.pow(2, r) + CW) + 60; }
        while (rows < depth && ext(rows + 1) <= s.w / 0.5) rows++;     // as many rows as stay readable (cards at half size or more)
        var w = Math.min(b.w, Math.max(ext(rows), 300), s.w / 0.5);
        vb.w = w; vb.x = b.x + b.w / 2 - w / 2; apply();
        vb.y = vb.h > b.h ? b.y - (vb.h - b.h) / 2 : b.y + b.h - vb.h + 6; apply();
      },
      off: function() {
        svg.removeEventListener('pointerdown', onDown); window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp); window.removeEventListener('pointercancel', onUp);
        svg.removeEventListener('wheel', onWheel); window.removeEventListener('resize', onResize);
      }
    };
  }

  // ---------------------------------------------------------------
  // A person
  // ---------------------------------------------------------------
  var EVL = {
    BIRT: ['Nació', 'Born'], CHR: ['Bautizo', 'Baptised'], BAPM: ['Bautizo', 'Baptised'], DEAT: ['Falleció', 'Died'], BURI: ['Sepultura', 'Buried'],
    MARR: ['Se casó', 'Married'], OCCU: ['Trabajó como', 'Worked as'], RESI: ['Vivió en', 'Lived in'], EMIG: ['Salió de su tierra', 'Left home'],
    IMMI: ['Llegó a un nuevo país', 'Arrived in a new country'], NATU: ['Se hizo ciudadano', 'Became a citizen'], EDUC: ['Estudió', 'Studied'],
    GRAD: ['Se graduó', 'Graduated'], MILI: ['Servicio militar', 'Military service'], RETI: ['Se jubiló', 'Retired']
  };

  function lifeEvents(id) {
    var v = V(id), out = [];
    if (!v || v.hidden) return out;
    var seen = {};
    v.events.forEach(function(e) {
      var lab = EVL[e.type];
      if (!lab) return;
      var key = e.type + '|' + e.date + '|' + e.place;
      if (seen[key]) return; seen[key] = 1;
      var extra = e.label ? ' ' + cut(e.label, 50) : '';
      out.push({ y: e.year, date: e.date, es: lab[0], en: lab[1], extra: extra, place: e.place, type: e.type });
    });
    // marriages and children, from the families
    (tree.P[id].fs || []).forEach(function(fid) {
      var f = tree.F[fid]; if (!f) return;
      var spouse = f.h === id ? f.w : f.h;
      (f.e || []).forEach(function(e) {
        if (e[0] !== 'MARR') return;
        var y = G.yearOf(e[1]);
        out.push({ y: y, date: e[1], es: 'Se casó', en: 'Married', extra: spouse && V(spouse) ? ' ' + V(spouse).first : '', place: e[2] || '', type: 'MARR' });
      });
      (f.c || []).forEach(function(c) {
        var cv = V(c); if (!cv || tree.P[c].gone || cv.birthYear == null) return;
        out.push({ y: cv.birthYear, date: String(cv.birthYear), es: 'Nació su hij@', en: 'Child born', extra: ' ' + cv.first, place: '', type: 'CHILD', sex: tree.P[c].z });
      });
    });
    out.sort(function(a, b) { return (a.y == null ? 9999 : a.y) - (b.y == null ? 9999 : b.y); });
    return out;
  }

  function childWord(sex) { return sex === 'M' ? T('Nació su hijo', 'Child born') : sex === 'F' ? T('Nació su hija', 'Child born') : T('Nació su hijo/a', 'Child born'); }

  function viewPerson() {
    var id = st.pid, v = V(id);
    if (!v) return head() + backBar() + '<p class="ar-empty">?</p>';
    var me = meId();
    if (data && !data.seen[id]) { data.seen[id] = 1; saveData(); }
    var code = cc(id), relP = me && id !== me ? termPair(id, me) : null, kind = kindOf(v);
    var events = lifeEvents(id);
    var tl = events.map(function(e) {
      var what = e.type === 'CHILD' ? childWord(e.sex) : T(e.es, e.en);
      return '<li><span class="ar-tl-y">' + (e.y != null ? esc(String(e.y < 0 ? Math.abs(e.y) + ' a. C.' : e.y)) : '') + '</span><span class="ar-tl-dot" aria-hidden="true"></span>' +
        '<div class="ar-tl-b"><b>' + esc(what) + '</b>' + (e.extra ? '<span> ' + esc(e.extra.trim()) + '</span>' : '') + (e.place ? '<small>' + esc(e.place) + '</small>' : '') + '</div></li>';
    }).join('');
    var spk = v.name + (relP ? T(', es ' + relP.yes, ', is ' + relP.yen) : '') + (v.born ? T('. Nació en ', '. Born ') + v.born : '') + (v.birthPlace ? ', ' + v.birthPlace : '') + '.';
    var notes = (v.notes || []).map(function(n) { return '<p>' + esc(n).replace(/\n/g, '<br>') + '</p>'; }).join('');
    var map = personMap(id);
    return head() + backBar() +
      '<section class="ar-person"><div class="ar-pp">' + pp(id, kind, Art.TONES[relP ? 1 : 0][1], isLittle() ? 130 : 104) + '</div>' +
      '<div class="ar-pinfo"><h2>' + esc(v.name) + ' ' + sayBtn(spk) + '</h2>' +
      (v.nick ? '<p class="ar-nick">“' + esc(v.nick) + '”</p>' : '') +
      (v.years ? '<p class="ar-yrs">' + esc(v.years) + (v.born && v.born !== String(v.birthYear) ? ' · ' + esc(v.born) : '') + '</p>' : '') +
      (relP ? '<p class="ar-rel">' + esc(T('Es ' + relP.yes, 'Is ' + relP.yen)) + '</p>' : (id === me ? '<p class="ar-rel"><b>' + esc(T('¡Eres tú!', 'This is you!')) + '</b></p>' : '')) +
      (code || v.birthPlace ? '<p class="ar-born">' + flagHtml(code, 30) + '<span>' + esc(T('Nació en ', 'Born in ')) + esc(v.birthPlace || countryName(code)) + '</span></p>' : '') +
      '</div></section>' +
      '<div class="ar-actions"><button class="ar-btn" data-act="treefrom" data-id="' + esc(id) + '">🌳 ' + esc(T('Ver su árbol', 'See their tree')) + '</button>' +
      (!isLittle() && me && id !== me ? '<button class="ar-btn alt" data-act="relwith" data-id="' + esc(id) + '">🔗 ' + esc(T('¿Cómo somos parientes?', 'How are we related?')) + '</button>' : '') + recuerdosBtn(id) + '</div>' + linksSection(id) + historiaSection(id) +
      (isLittle() ? '' : (tl ? '<h3 class="ar-h3">' + esc(T('Su vida', 'Their life')) + '</h3><ol class="ar-tl">' + tl + '</ol>' : '')) +
      (!isLittle() && map ? '<h3 class="ar-h3">' + esc(T('Sus lugares', 'Their places')) + '</h3>' + map : '') +
      (notes ? '<h3 class="ar-h3">' + esc(T('Historias', 'Stories')) + '</h3><div class="ar-notes">' + notes + '</div>' : '') +
      voiceSection(id) + filesSection(id) + familyChips(id) + parentFiles(id) + parentBtn() + lightbox(id) + cropView(id) + recView(id);
  }

  // ---------------------------------------------------------------
  // Photos and documents (js/arbol-files.js; stored on the family server)
  // ---------------------------------------------------------------
  // What the kids may see: files a parent marked for them, and none of a living
  // person's unless the parent opted in to showing living relatives in full.
  function kidFiles(id) {
    var hideLiving = livingSet[id] && !(tree.cfg && tree.cfg.living);
    return Files.list(tree, id).filter(function(f) { return f.kids && !hideLiving; });
  }
  // A person's face (a crop of one of their photos), if there is one and the viewer may see it.
  function faceUrl(id) {
    var p = tree && tree.P[id], f = p && p.a && p.a.face;
    if (!f || !/^[a-f0-9]{32}$/.test(String(f.id))) return '';
    if (!parentOk && (!f.kids || (livingSet[id] && !(tree.cfg && tree.cfg.living)))) return '';
    return Files.url(f.id);
  }
  // A portrait: the face when there is one, else the drawn figure.
  function pp(id, kind, tone, px) {
    var u = id ? faceUrl(id) : '';
    if (u) return '<img class="ar-portrait ar-face" src="' + esc(u) + '" width="' + px + '" height="' + px + '" alt="" loading="lazy" onerror="this.style.visibility=\'hidden\'">';
    return Art.portrait(kind, tone, px);
  }
  function faceSvg(id, kind, tone) {
    var u = faceUrl(id);
    if (u) return '<circle cx="50" cy="50" r="48" fill="#fff"/><image href="' + esc(u) + '" x="2" y="2" width="96" height="96" preserveAspectRatio="xMidYMid slice"/>';
    return '<circle cx="50" cy="50" r="48" fill="#fff" opacity=".75"/>' + Art.person(kind, tone);
  }

  function filesSection(id) {
    var list = parentOk ? Files.list(tree, id) : kidFiles(id);
    if (!list.length) return '';
    var tiles = list.map(function(f) {
      var title = f.t || (Files.isImage(f) ? T('Foto', 'Photo') : T('Documento', 'Document'));
      var lock = parentOk && !kidFiles(id).some(function(k) { return k.id === f.id; }) ? '<i class="ar-flock" title="' + esc(K('Solo papás', 'Parents only', 'Solo administradores', 'Admins only')) + '">🔒</i>' : '';
      if (Files.isImage(f)) {
        return '<button class="ar-ftile" data-act="fileview" data-fid="' + esc(f.id) + '"><img src="' + esc(Files.url(f.th || f.id)) + '" alt="' + esc(title) + '" loading="lazy" onerror="this.classList.add(\'ar-fbroken\')">' + lock + '<span>' + esc(title) + '</span></button>';
      }
      return '<a class="ar-ftile doc" href="' + esc(Files.url(f.id)) + '" target="_blank" rel="noopener"><b aria-hidden="true">📄</b>' + lock + '<span>' + esc(title) + '</span></a>';
    }).join('');
    return '<h3 class="ar-h3">' + esc(T('Fotos y documentos', 'Photos and documents')) + '</h3><div class="ar-files">' + tiles + '</div>';
  }
  // "Fotos y videos": their albums in Google Photos, a button each (the family site). Shown by the
  // same rule as their files; the link opens in a new tab and says nothing of where it came from.
  function seesLinks(id) { return FAM && !(livingSet[id] && !(tree.cfg && tree.cfg.living) && !parentOk); }
  function linksSection(id) {
    var list = seesLinks(id) ? Files.links(tree, id) : [];
    if (!list.length) return '';
    return '<div class="ar-actions ar-galbums">' + list.map(function(l) {
      return '<a class="ar-btn alt" href="' + esc(Files.albumUrl(l.u)) + '" target="_blank" rel="noopener noreferrer" data-seen="arbol:fotos:' + esc(id) + '">📷 ' +
        esc(l.t || T('Fotos y videos', 'Photos and videos')) + '<span class="ar-sr"> ' + esc(T('(Google Fotos, se abre aparte)', '(Google Photos, opens in a new tab)')) + '</span></a>';
    }).join('') + '</div>';
  }
  // The form for them, in the panel to add photos: anyone may add one, and remove what they added (an admin, any).
  function linksPanel(id) {
    if (!FAM || RO) return '';
    var list = Files.links(tree, id), L = st.lnk && st.lnk.pid === id ? st.lnk : {};
    var rows = list.filter(function(l) { return parentOk || (l.by && l.by === kidKey); }).map(function(l) {
      return '<li><span class="ar-fname">📷 ' + esc(l.t || T('Fotos y videos', 'Photos and videos')) + '</span><button class="ar-link" data-act="linkdel" data-u="' + esc(l.u) + '">' + esc(T('Quitar', 'Remove')) + '</button></li>';
    }).join('');
    return '<div class="ar-galadd"><h4>' + esc(T('Álbum de Google Fotos', 'Google Photos album')) + '</h4>' + (rows ? '<ul class="ar-flist">' + rows + '</ul>' : '') +
      (list.length >= Files.MAX_LINKS ? '' :
      '<label class="ar-lbl" for="ar-lurl">' + esc(T('Enlace para compartir el álbum', 'The album\'s sharing link')) + '</label>' +
      '<input id="ar-lurl" type="url" inputmode="url" maxlength="500" autocomplete="off" placeholder="https://photos.app.goo.gl/…" value="' + esc(L.u || '') + '">' +
      '<label class="ar-lbl" for="ar-ltitle">' + esc(T('Título (opcional)', 'Title (optional)')) + '</label>' +
      '<input id="ar-ltitle" type="text" maxlength="60" autocomplete="off" placeholder="' + esc(T('Fotos y videos', 'Photos and videos')) + '" value="' + esc(L.t || '') + '">' +
      '<button class="ar-btn" data-act="linkadd">📷 ' + esc(T('Agregar álbum', 'Add album')) + '</button>') +
      (L.msg ? '<p class="' + (L.err ? 'ar-warn' : 'ar-ok') + '" role="status">' + esc(L.msg) + '</p>' : '') +
      '<p class="ar-note">' + esc(T('En Google Fotos: abre el álbum, toca Compartir y copia el enlace. Cualquiera que tenga ese enlace puede ver el álbum.', 'In Google Photos: open the album, tap Share and copy the link. Anyone who has that link can see the album.')) + '</p></div>';
  }
  function addLink(id) {
    var p = tree.P[id], a = $('#ar-lurl'), b = $('#ar-ltitle');
    if (!FAM || RO || !p || !a) return;
    var raw = a.value, t = String(b ? b.value : '').replace(/\s+/g, ' ').trim().slice(0, 60), u = Files.albumUrl(raw), list = Files.links(tree, id);
    var err = !u ? T('Ese no es el enlace de un álbum de Google Fotos (photos.app.goo.gl/… o photos.google.com/share/…).', 'That is not a link to a Google Photos album (photos.app.goo.gl/… or photos.google.com/share/…).')
      : Files.isPrivateAlbum(u) ? T('Ese enlace solo lo puedes abrir tú. En Google Fotos toca Compartir y copia el enlace que te da.', 'Only you can open that link. In Google Photos tap Share and copy the link it gives you.')
      : list.some(function(l) { return Files.albumUrl(l.u) === u; }) ? T('Ese álbum ya está.', 'That album is there already.') : '';
    if (err || list.length >= Files.MAX_LINKS) { st.lnk = { pid: id, u: raw, t: t, err: 1, msg: err }; render(); return; }
    if (!p.a) p.a = {};
    p.a.links = list.concat([{ u: u, t: t, by: kidKey, ts: Date.now() }]);
    st.lnk = { pid: id, msg: T('Álbum agregado.', 'Album added.') };
    saveTree().then(render);
  }
  function removeLink(id, u) {
    var p = tree.P[id];
    if (!FAM || RO || !p || !p.a || !Array.isArray(p.a.links)) return;
    p.a.links = p.a.links.filter(function(l) { return !(l && l.u === u && (parentOk || (l.by && l.by === kidKey))); });
    if (!p.a.links.length) delete p.a.links;
    st.lnk = null;
    saveTree().then(render);
  }
  function lightbox(id) {
    if (!st.fview) return '';
    var f = Files.list(tree, id).filter(function(x) { return x.id === st.fview; })[0];
    if (!f || !(parentOk || kidFiles(id).indexOf(f) >= 0)) return '';
    return '<div class="ar-lightbox" role="dialog" aria-modal="true" aria-label="' + esc(f.t || T('Foto', 'Photo')) + '">' +
      '<button class="ar-lbx" data-act="fileclose" aria-label="' + esc(T('Cerrar', 'Close')) + '">✕</button>' +
      '<img src="' + esc(Files.url(f.id)) + '" alt="' + esc(f.t || '') + '">' + (f.t ? '<p>' + esc(f.t) + '</p>' : '') + '</div>';
  }
  function parentFiles(id) {
    if (!parentOk && FAM) return famAddPanel(id);
    if (!parentOk) return '<div class="ar-fadd"><button class="ar-btn alt" data-act="fileunlock">🔒 ' + esc(T('Agregar fotos o documentos', 'Add photos or documents')) + '</button></div>';
    var U = st.fup || {}, list = Files.list(tree, id);
    var rows = list.map(function(f) {
      return '<li><span class="ar-fname">' + (Files.isImage(f) ? '🖼️ ' : '📄 ') + esc(f.t || T('(sin título)', '(no title)')) + ' <small>' + Math.max(1, Math.round((f.size || 0) / 1024)) + ' KB</small></span>' +
        '<label class="ar-chk sm"><input type="checkbox" class="ar-fkids" data-fid="' + esc(f.id) + '"' + (f.kids ? ' checked' : '') + '> <span>' + esc(K('Los niños lo ven', 'Kids can see it', 'Todos lo ven', 'Everyone can see it')) + '</span></label>' +
        (Files.isImage(f) ? '<button class="ar-link" data-act="facepick" data-fid="' + esc(f.id) + '">😊 ' + esc(isFaceOf(id, f.id) ? T('Cambiar la cara', 'Change the face') : T('Usar para la cara', 'Use for the face')) + '</button>' : '') +
        '<button class="ar-link" data-act="filedel" data-fid="' + esc(f.id) + '">' + esc(T('Borrar', 'Delete')) + '</button></li>';
    }).join('');
    var face = tree.P[id] && tree.P[id].a && tree.P[id].a.face;
    if (face) rows += '<li class="ar-faceRow"><img class="ar-portrait ar-face" src="' + esc(Files.url(face.id)) + '" width="44" height="44" alt=""><span class="ar-fname">' + esc(T('Su cara en el árbol', 'Their face in the tree')) + '</span>' +
      '<button class="ar-link" data-act="facedel">' + esc(T('Quitar la cara', 'Remove the face')) + '</button></li>';
    return '<section class="ar-psec ar-fpanel"><h3>🔒 ' + esc(K('Fotos, documentos y grabaciones (papás)', 'Photos, documents and recordings (parents)', 'Fotos, documentos y grabaciones (administrar)', 'Photos, documents and recordings (manage)')) + '</h3>' +
      (rows ? '<ul class="ar-flist">' + rows + '</ul>' : '') + parentVoices(id) +
      '<label class="ar-lbl" for="ar-ftitle">' + esc(T('Título (por ejemplo: Acta de matrimonio, Bautizo 1932)', 'Title (for example: Marriage record, Baptism 1932)')) + '</label>' +
      '<input id="ar-ftitle" type="text" maxlength="80" autocomplete="off">' +
      '<label class="ar-chk"><input type="checkbox" id="ar-fkidsnew" checked> <span>' + esc(K('Los niños pueden verlo', 'Kids can see it', 'Todos pueden verlo', 'Everyone can see it')) + '</span></label>' +
      (livingSet[id] && !(tree.cfg && tree.cfg.living) ? '<p class="ar-note">' + esc(K('Esta persona parece estar viva: los niños no ven sus archivos mientras los datos de personas vivas estén protegidos.', 'This person looks to be living: the kids do not see their files while living relatives are protected.', 'Esta persona parece estar viva: solo los administradores ven sus archivos mientras los datos de personas vivas estén protegidos.', 'This person looks to be living: only admins see their files while living relatives are protected.')) + '</p>' : '') +
      '<label class="ar-file"><span class="ar-btn"' + (U.busy ? ' aria-disabled="true"' : '') + '>📎 ' + esc(T('Elegir fotos, PDF o audio', 'Choose photos, PDFs or audio')) + '</span>' +
      '<input id="ar-fup" type="file" multiple accept="image/*,.heic,.heif,application/pdf,.pdf,audio/*,.m4a,.mp3"' + (U.busy ? ' disabled' : '') + ' aria-label="' + esc(T('Elegir fotos, PDF o audio', 'Choose photos, PDFs or audio')) + '"></label>' +
      (U.msg ? '<p class="' + (U.err ? 'ar-warn' : 'ar-ok') + '" role="status">' + esc(U.msg) + '</p>' : '') +
      '<p class="ar-note">' + esc(T('Fotos (JPEG, PNG, HEIC) y documentos PDF, hasta 25 MB cada uno. Se guardan en el servidor de la familia.', 'Photos (JPEG, PNG, HEIC) and PDF documents, up to 25 MB each. They are kept on the family server.')) + '</p>' +
      '<p class="ar-note">' + esc(T('También puedes subir una grabación que ya tengas (Notas de Voz del iPhone, .m4a o .mp3): queda en «Su voz».', 'You can also upload a recording you already have (iPhone Voice Memos, .m4a or .mp3): it goes to “Their voice”.')) + '</p>' +
      '<p class="ar-note">' + esc(T('¿Las fotos están en Google Fotos? En la app de Google Fotos, abre la foto, toca Compartir y luego «Guardar en el dispositivo». Después elígela aquí desde la fototeca.', 'Photos in Google Photos? In the Google Photos app, open the photo, tap Share, then “Save to device”. Then choose it here from the photo library.')) + '</p>' +
      '<p class="ar-note">' + esc(T('Para mostrar su cara en el árbol: sube una foto y toca «Usar para la cara».', 'To show their face in the tree: upload a photo and tap “Use for the face”.')) + '</p>' +
      linksPanel(id) +
      '<button class="ar-link" data-act="parentdone">🔓 ' + esc(K('Listo: salir del modo papás', 'Done: leave parent mode', 'Listo: salir de administrar', 'Done: stop managing')) + '</button>' +
      '</section>';
  }
  // The family site, for everyone who is not an admin: add photos, documents and
  // recordings, and delete what you added yourself.
  function famAddPanel(id) {
    if (RO) return roNote();
    var U = st.fup;
    if (!U) return '<div class="ar-fadd"><button class="ar-btn alt" data-act="fileadd">📎 ' + esc(T('Agregar fotos, un álbum, documentos o grabaciones', 'Add photos, an album, documents or recordings')) + '</button></div>';
    var mine = Files.list(tree, id).filter(function(f) { return f.by && f.by === kidKey; });
    var rows = mine.map(function(f) {
      return '<li><span class="ar-fname">' + (Files.isImage(f) ? '🖼️ ' : '📄 ') + esc(f.t || T('(sin título)', '(no title)')) + '</span>' +
        '<button class="ar-link" data-act="filedel" data-fid="' + esc(f.id) + '">' + esc(T('Borrar', 'Delete')) + '</button></li>';
    }).join('');
    return '<section class="ar-psec ar-fpanel"><h3>📎 ' + esc(T('Agregar fotos, documentos o grabaciones', 'Add photos, documents or recordings')) + '</h3>' +
      (rows ? '<p class="ar-note">' + esc(T('Lo que agregaste tú:', 'What you added:')) + '</p><ul class="ar-flist">' + rows + '</ul>' : '') +
      '<label class="ar-lbl" for="ar-ftitle">' + esc(T('Título (por ejemplo: Acta de matrimonio, Bautizo 1932)', 'Title (for example: Marriage record, Baptism 1932)')) + '</label>' +
      '<input id="ar-ftitle" type="text" maxlength="80" autocomplete="off">' +
      '<label class="ar-file"><span class="ar-btn"' + (U.busy ? ' aria-disabled="true"' : '') + '>📎 ' + esc(T('Elegir fotos, PDF o audio', 'Choose photos, PDFs or audio')) + '</span>' +
      '<input id="ar-fup" type="file" multiple accept="image/*,.heic,.heif,application/pdf,.pdf,audio/*,.m4a,.mp3"' + (U.busy ? ' disabled' : '') + ' aria-label="' + esc(T('Elegir fotos, PDF o audio', 'Choose photos, PDFs or audio')) + '"></label>' +
      (U.msg ? '<p class="' + (U.err ? 'ar-warn' : 'ar-ok') + '" role="status">' + esc(U.msg) + '</p>' : '') +
      '<p class="ar-note">' + esc(T('Fotos (JPEG, PNG, HEIC), documentos PDF y grabaciones (.m4a, .mp3), hasta 25 MB cada uno. Toda la familia los puede ver.', 'Photos (JPEG, PNG, HEIC), PDF documents and recordings (.m4a, .mp3), up to 25 MB each. The whole family can see them.')) + '</p>' +
      (livingSet[id] && !(tree.cfg && tree.cfg.living) ? '<p class="ar-note">' + esc(T('Esta persona parece estar viva: sus archivos los ven solo los administradores, mientras los datos de personas vivas estén protegidos.', 'This person looks to be living: only admins see their files while living relatives are protected.')) + '</p>' : '') +
      linksPanel(id) +
      '<button class="ar-link" data-act="fileaddclose">' + esc(T('Listo', 'Done')) + '</button></section>';
  }
  function isFaceOf(id, fid) { var p = tree.P[id]; return !!(p && p.a && p.a.face && p.a.face.src === fid); }

  // The face picker: tap the face on the photo, set the zoom, save.
  function cropView(id) {
    var C = st.crop;
    if (!C || C.pid !== id) return '';
    return '<div class="ar-lightbox ar-crop" role="dialog" aria-modal="true" aria-label="' + esc(T('Elegir la cara', 'Choose the face')) + '">' +
      '<button class="ar-lbx" data-act="cropcancel" aria-label="' + esc(T('Cancelar', 'Cancel')) + '">✕</button>' +
      '<p>' + esc(T('Toca la cara en la foto y ajusta el tamaño.', 'Tap the face in the photo, then set the size.')) + '</p>' +
      '<div class="ar-cropbox" id="ar-cropbox"><img id="ar-cropimg" crossorigin="anonymous" src="' + esc(Files.url(C.fid)) + '" alt=""><div class="ar-cropring" id="ar-cropring" aria-hidden="true"></div></div>' +
      '<label class="ar-cropz"><span>🔍</span><input type="range" id="ar-cropz" min="1" max="6" step="0.1" value="' + C.z + '" aria-label="' + esc(T('Tamaño', 'Size')) + '"></label>' +
      (C.err ? '<p class="ar-warn" role="alert">' + esc(C.err) + '</p>' : '') +
      '<div class="ar-actions"><button class="ar-btn" data-act="cropsave"' + (C.busy ? ' disabled' : '') + '>' + esc(C.busy ? T('Guardando…', 'Saving…') : T('Guardar la cara', 'Save the face')) + '</button></div></div>';
  }
  function placeRing() {
    var C = st.crop, img = $('#ar-cropimg'), ring = $('#ar-cropring');
    if (!C || !img || !ring || !img.naturalWidth) return;
    var w = img.clientWidth, h = img.clientHeight, side = Math.min(w, h) / C.z;
    var cx = Math.max(side / 2, Math.min(w - side / 2, C.x * w)), cy = Math.max(side / 2, Math.min(h - side / 2, C.y * h));
    ring.style.width = ring.style.height = side + 'px';
    ring.style.left = (img.offsetLeft + cx - side / 2) + 'px';
    ring.style.top = (img.offsetTop + cy - side / 2) + 'px';
    ring.style.display = 'block';
  }
  function mountCrop() {
    var img = $('#ar-cropimg'), z = $('#ar-cropz');
    if (!img) return;
    if (img.complete && img.naturalWidth) placeRing(); else img.addEventListener('load', placeRing);
    img.addEventListener('click', function(ev) {
      var r = img.getBoundingClientRect();
      st.crop.x = Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width));
      st.crop.y = Math.max(0, Math.min(1, (ev.clientY - r.top) / r.height));
      placeRing();
    });
    if (z) z.addEventListener('input', function() { st.crop.z = parseFloat(z.value) || 1; placeRing(); });
  }
  function saveFace() {
    var C = st.crop, p = tree.P[C.pid], entry = Files.list(tree, C.pid).filter(function(x) { return x.id === C.fid; })[0];
    if (!C || !p || !entry || C.busy) return;
    if (!ArbolSync.online()) { C.err = T('Hay que estar conectado al servidor de la familia.', 'This device must be connected to the family server.'); render(); return; }
    C.busy = 1; C.err = null; render();
    Files.makeFace(entry, C.x, C.y, C.z).then(function(face) {
      if (!p.a) p.a = {};
      var old = p.a.face;
      p.a.face = face;
      if (old && old.id) Files.remove({ id: old.id });
      st.crop = null;
      return saveTree().then(function() { toast(T('Cara guardada', 'Face saved')); render(); });
    }, function() { C.busy = 0; C.err = T('No se pudo cortar la foto.', 'The photo could not be cropped.'); render(); });
  }
  function removeFace(id) {
    var p = tree.P[id];
    if (!p || !p.a || !p.a.face) return;
    Files.remove({ id: p.a.face.id });
    delete p.a.face;
    saveTree().then(render);
  }

  function uploadFiles(id, fileList) {
    var files = Array.prototype.slice.call(fileList || []);
    if (!files.length) return;
    if (!ArbolSync.online()) { st.fup = { err: 1, msg: T('Para subir archivos hay que estar conectado al servidor de la familia.', 'To upload files this device must be connected to the family server.') }; render(); return; }
    var titleEl = $('#ar-ftitle'), kidsEl = $('#ar-fkidsnew');
    var title = titleEl ? titleEl.value : '', kids = kidsEl ? kidsEl.checked : true;
    var done = 0, failed = [];
    st.fup = { busy: 1, msg: T('Subiendo 1 de ' + files.length + '…', 'Uploading 1 of ' + files.length + '…') }; render();
    var chain = Promise.resolve();
    files.forEach(function(file, i) {
      chain = chain.then(function() {
        st.fup = { busy: 1, msg: T('Subiendo ' + (i + 1) + ' de ' + files.length + '…', 'Uploading ' + (i + 1) + ' of ' + files.length + '…') }; render();
        var t = title ? (files.length > 1 ? title + ' (' + (i + 1) + ')' : title) : String(file.name || '').replace(/\.[a-z0-9]{2,5}$/i, '');
        if (!Files.typeOf(file) && Voice.typeOf(file)) {
          return Voice.fromFile(file).then(function(take) { return Voice.upload(take, FAM ? { t: t, kids: kids ? 1 : 0, by: kidKey, who: firstName() } : { t: t, kids: kids ? 1 : 0 }); }).then(function(entry) {
            if (addVoice(id, entry)) done++;
          }, function(e) {
            failed.push(String(file.name || '?').slice(0, 40) + ': ' + (e && e.message === 'size' ? T('más de 25 MB', 'over 25 MB') : T('no se pudo subir', 'could not be uploaded')));
          });
        }
        return Files.upload(file, t, kids).then(function(entry) {
          var p = tree.P[id];
          if (!p) return;
          if (!p.a || typeof p.a !== 'object') p.a = {};
          if (!Array.isArray(p.a.files)) p.a.files = [];
          if (FAM) entry.by = kidKey;     // the family site: who added it may delete it
          p.a.files.push(entry);
          done++;
        }, function(e) {
          var why = e && e.message === 'type' ? T('no es una foto, un PDF ni una grabación', 'not a photo, a PDF or a recording') : e && e.message === 'size' ? T('más de 25 MB', 'over 25 MB') : T('no se pudo subir', 'could not be uploaded');
          failed.push(String(file.name || '?').slice(0, 40) + ': ' + why);
        });
      });
    });
    chain.then(function() { return done ? saveTree() : true; }).then(function() {
      st.fup = failed.length ? { err: 1, msg: (done ? T(done + ' guardados. ', done + ' saved. ') : '') + failed.join(' · ') } : { msg: T(done + ' guardado' + (done > 1 ? 's' : '') + '.', done + ' saved.') };
      if (done) log('Family files added');
      render();
    });
  }
  function deleteFile(id, fid) {
    var p = tree.P[id], list = p && p.a && Array.isArray(p.a.files) ? p.a.files : [], f = list.filter(function(x) { return x.id === fid; })[0];
    if (!f || typeof ZsDialog === 'undefined') return;
    if (!parentOk && !(FAM && f.by && f.by === kidKey)) return;
    ZsDialog.confirm({ title: T('¿Borrar este archivo?', 'Delete this file?'), message: (f.t ? f.t + ' · ' : '') + T('Se borra del servidor de la familia.', 'It is deleted from the family server.'), confirmLabel: T('Borrar', 'Delete') }).then(function(yes) {
      if (!yes) return;
      Files.remove(f).then(function() {
        p.a.files = p.a.files.filter(function(x) { return x.id !== fid; });
        if (p.a.face && p.a.face.src === fid) { Files.remove({ id: p.a.face.id }); delete p.a.face; }
        if (st.fview === fid) st.fview = null;
        saveTree().then(render);
      });
    });
  }

  // ---------------------------------------------------------------
  // Voice notes (js/arbol-voice.js; stored on the family server)
  // ---------------------------------------------------------------
  // The kids hear every note a parent has not marked "parents only". A note is
  // a grandparent telling their own story, so (unlike photos and documents) it
  // stays audible for living relatives too: it shows no name or date beyond
  // what the person page already shows.
  function voices(id) {
    var all = Voice.list(tree, id);
    return parentOk ? all : all.filter(function(e) { return e.kids !== 0; });
  }
  function notePid(el) { var c = el.closest('.ar-vnote'); return (c && c.getAttribute('data-pid')) || st.pid; }
  function voiceEntry(id, vid) { return Voice.list(tree, id).filter(function(e) { return e.id === vid; })[0] || null; }
  function canRecord() { return !RO && !!user && (parentOk || !isLittle()); }
  function mayDelete(e) { return !RO && (parentOk || (!!e.by && e.by === kidKey)); }
  function firstName() { return user ? String(user.name || '').split(' ')[0] : ''; }
  function shortDate(ts) {
    var d = new Date(ts || 0);
    if (!ts || isNaN(d.getTime())) return '';
    try { return d.toLocaleDateString(dl() === 'es' ? 'es-CL' : 'en-US', { day: 'numeric', month: 'short', year: 'numeric' }); } catch (e) { return d.getFullYear() + ''; }
  }
  // A waveform: 48 rounded bars; the played part is drawn over it in the person's colour.
  function waveSvg(w, cls) {
    var b = Voice.bars(w), out = '', i;
    for (i = 0; i < b.length; i++) {
      var h = Math.max(3, Math.round(b[i] * 34));
      out += '<rect x="' + (i * 4 + 0.7) + '" y="' + ((40 - h) / 2) + '" width="2.6" height="' + h + '" rx="1.3"/>';
    }
    return '<svg class="' + (cls || '') + '" viewBox="0 0 192 40" preserveAspectRatio="none" aria-hidden="true" focusable="false">' + out + '</svg>';
  }
  function playIcon() {
    return '<svg class="ar-vico play" viewBox="0 0 40 40" aria-hidden="true" focusable="false"><path d="M15 11.5v17a1.4 1.4 0 0 0 2.1 1.2l13.6-8.5a1.4 1.4 0 0 0 0-2.4L17.1 10.3A1.4 1.4 0 0 0 15 11.5z" fill="currentColor"/></svg>' +
      '<svg class="ar-vico pause" viewBox="0 0 40 40" aria-hidden="true" focusable="false"><rect x="12.5" y="11" width="5.5" height="18" rx="1.6" fill="currentColor"/><rect x="22" y="11" width="5.5" height="18" rx="1.6" fill="currentColor"/></svg>' +
      '<svg class="ar-vico wait" viewBox="0 0 40 40" aria-hidden="true" focusable="false"><circle cx="20" cy="20" r="9" fill="none" stroke="currentColor" stroke-width="3.2" stroke-dasharray="40 18" stroke-linecap="round"/></svg>';
  }
  // A hand-drawn studio microphone (the recorder's picture).
  function micArt(px) {
    return '<svg class="ar-micart" width="' + px + '" height="' + px + '" viewBox="0 0 120 120" aria-hidden="true" focusable="false">' +
      '<defs><linearGradient id="arMicG" x1="0" x2="1"><stop offset="0" stop-color="#5d6470"/><stop offset=".45" stop-color="#c9ced6"/><stop offset=".7" stop-color="#eef1f5"/><stop offset="1" stop-color="#7c838f"/></linearGradient>' +
      '<linearGradient id="arMicW" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#a56a3f"/><stop offset="1" stop-color="#6e4325"/></linearGradient>' +
      '<pattern id="arMicM" width="5" height="5" patternUnits="userSpaceOnUse"><circle cx="2.5" cy="2.5" r="1.05" fill="#3b414b" opacity=".55"/></pattern></defs>' +
      '<ellipse cx="60" cy="110" rx="30" ry="5" fill="#2b2b2b" opacity=".12"/>' +
      '<path d="M44 106h32" stroke="url(#arMicW)" stroke-width="7" stroke-linecap="round"/>' +
      '<path d="M60 84v22" stroke="#6b717c" stroke-width="5"/>' +
      '<path d="M36 52v6a24 24 0 0 0 48 0v-6" fill="none" stroke="#7c838f" stroke-width="4.5" stroke-linecap="round"/>' +
      '<rect x="42" y="12" width="36" height="62" rx="18" fill="url(#arMicG)" stroke="#4b515b" stroke-width="1.6"/>' +
      '<rect x="44.5" y="14.5" width="31" height="34" rx="15.5" fill="url(#arMicM)"/>' +
      '<rect x="42" y="47" width="36" height="5" fill="#4b515b" opacity=".55"/>' +
      '<path d="M50 20c-2 6-2 18 0 24" stroke="#fff" stroke-width="2.4" stroke-linecap="round" opacity=".55" fill="none"/>' +
      '<circle cx="60" cy="63" r="3" fill="#c0392b"/></svg>';
  }
  function speakerBadge() {
    return '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><path d="M4 9.5h3.2L12 5.6v12.8l-4.8-3.9H4z" fill="#fff"/><path d="M15.2 9a4.2 4.2 0 0 1 0 6M17.6 6.6a7.6 7.6 0 0 1 0 10.8" stroke="#fff" stroke-width="1.9" fill="none" stroke-linecap="round"/></svg>';
  }

  function voiceCard(id, e, big) {
    var V0 = V(id), title = e.t || (V0 ? T('La voz de ' + V0.first, V0.first + '’s voice') : T('Grabación', 'Recording'));
    var meta = [Voice.fmt(e.dur)];
    if (!isLittle()) {
      meta.push(e.who ? T('grabó ' + e.who, 'recorded by ' + e.who) : K('grabaron los papás', 'recorded by a parent', 'grabación de la familia', 'a family recording'));
      if (shortDate(e.ts)) meta.push(shortDate(e.ts));
    }
    var lock = parentOk && e.kids === 0 ? '<i class="ar-flock" title="' + esc(K('Solo papás', 'Parents only', 'Solo administradores', 'Admins only')) + '">🔒</i>' : '';
    var playing = Voice.Player.current() === e.id;
    return '<div class="ar-vnote' + (big ? ' big' : '') + (playing ? ' playing' : '') + '" data-vid="' + esc(e.id) + '" data-pid="' + esc(id) + '" style="--p:0">' +
      '<button class="ar-vplay" data-act="vplay" data-vid="' + esc(e.id) + '" aria-pressed="' + (playing ? 'true' : 'false') + '" aria-label="' + esc(T('Escuchar: ', 'Listen: ') + title) + '">' + playIcon() + '</button>' +
      '<div class="ar-vbody"><b>' + esc(title) + lock + '</b>' +
      '<span class="ar-vwave">' + waveSvg(e.w, 'base') + waveSvg(e.w, 'on') + '</span>' +
      '<small>' + esc(meta.join(' · ')) + '</small></div>' +
      (mayDelete(e) && !isLittle() ? '<button class="ar-vdel" data-act="vdel" data-vid="' + esc(e.id) + '" aria-label="' + esc(T('Borrar la grabación: ', 'Delete the recording: ') + title) + '">' +
        '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></button>' : '') +
      '</div>';
  }

  function voiceSection(id) {
    var v = V(id), list = voices(id), rec = canRecord();
    if (!list.length && !rec) return '';
    var living = v && v.living;
    var heading = list.length ? (living ? T('Su voz', 'Their voice') : T('Recuerdos grabados', 'Recorded memories')) : T('Grabar su historia', 'Record their story');
    var html = '<h3 class="ar-h3">' + esc(heading) + '</h3>';
    if (list.length) html += '<div class="ar-voices">' + list.map(function(e) { return voiceCard(id, e, isLittle()); }).join('') + '</div>';
    if (rec) {
      var label = living ? T('Grabar una historia de ' + v.first, 'Record a story from ' + v.first) : T('Grabar un recuerdo de ' + v.first, 'Record a memory of ' + v.first);
      html += '<div class="ar-vrecrow">' + (Voice.supported()
        ? '<button class="ar-btn rec" data-act="vrec" data-id="' + esc(id) + '"><span class="ar-recdot" aria-hidden="true"></span>' + esc(label) + '</button>' +
          (!list.length ? '<p class="ar-note">' + esc(living ? T('Pídele a ' + v.first + ' que te cuente algo de cuando era ' + (v.z === 'F' ? 'niña' : 'niño') + '. Queda guardado aquí para toda la familia.', 'Ask ' + v.first + ' to tell you about when they were little. It is kept here for the whole family.')
                                                     : T('¿Alguien de la familia recuerda a ' + v.first + '? Graba lo que cuenta.', 'Does someone in the family remember ' + v.first + '? Record what they tell.')) + '</p>' : '')
        : '<p class="ar-note">' + esc(T('Este navegador no puede grabar. En el iPad, abre la app en Safari.', 'This browser cannot record. On the iPad, open the app in Safari.')) + '</p>') + '</div>';
    }
    return html;
  }

  // Story starters: questions a kid can ask a grandparent (or, for someone
  // who has died, prompts for whoever remembers them).
  function prompts(id) {
    var v = V(id) || { first: '?' }, f = v.first, girl = v.z === 'F', out;
    if (v.living) {
      out = [
        [girl ? '¿Cómo era tu casa cuando eras niña?' : '¿Cómo era tu casa cuando eras niño?', 'What was your home like when you were little?'],
        [girl ? '¿A qué jugabas cuando eras chica?' : '¿A qué jugabas cuando eras chico?', 'What games did you play as a child?'],
        ['¿Cómo era tu colegio?', 'What was your school like?'],
        ['¿Cómo celebraban la Navidad en tu familia?', 'How did your family celebrate Christmas?'],
        ['¿Qué recuerdas de tus abuelos?', 'What do you remember about your grandparents?'],
        ['¿Qué recuerdas de tu Primera Comunión?', 'What do you remember about your First Communion?'],
        ['¿Cuál fue tu primer trabajo?', 'What was your first job?']
      ];
      var sp = idx && idx.sp[id] && idx.sp[id][0] && V(idx.sp[id][0]);
      if (sp) out.splice(3, 0, ['¿Cómo conociste a ' + sp.first + '?', 'How did you meet ' + sp.first + '?']);
    } else {
      out = [
        ['Un recuerdo de ' + f, 'A memory of ' + f],
        ['¿Cómo era ' + f + '?', 'What was ' + f + ' like?'],
        ['Una historia que contaba ' + f, 'A story ' + f + ' used to tell'],
        ['¿Qué le gustaba hacer a ' + f + '?', 'What did ' + f + ' like to do?']
      ];
    }
    return out.map(function(p) { return T(p[0], p[1]); });
  }

  var recorder = null, meterLv = [];
  function recView(id) {
    var R = st.rec;
    if (!R || R.pid !== id) return '';
    var v = V(id) || { first: '?' }, P = prompts(id), body = '';
    var close = '<button class="ar-lbx" data-act="vcancel" aria-label="' + esc(T('Cerrar sin guardar', 'Close without saving')) + '">✕</button>';
    if (R.phase === 'ready') {
      body = '<div class="ar-vhero">' + micArt(isLittle() ? 96 : 84) + '<div><h2>' + esc(v.living ? T('Una historia de ' + v.first, 'A story from ' + v.first) : T('Un recuerdo de ' + v.first, 'A memory of ' + v.first)) + '</h2>' +
        '<p>' + esc(v.living ? T('Elige una pregunta y házsela. Pídele permiso antes de grabar.', 'Pick a question and ask it. Ask first if it is OK to record.') : T('Elige de qué se trata y cuéntalo.', 'Pick what it is about, then tell it.')) + '</p></div></div>' +
        '<div class="ar-vprompts" role="radiogroup" aria-label="' + esc(T('Preguntas', 'Questions')) + '">' + P.map(function(p, i) {
          return '<button class="ar-vprompt' + (R.q === i ? ' on' : '') + '" role="radio" aria-checked="' + (R.q === i ? 'true' : 'false') + '" data-act="vprompt" data-i="' + i + '">' + esc(p) + '</button>';
        }).join('') + '</div>' +
        (R.q != null ? '<p class="ar-vask">' + esc(P[R.q]) + ' ' + sayBtn(P[R.q]) + '</p>' : '') +
        '<div class="ar-vctl"><button class="ar-vbig start" data-act="vstart" aria-label="' + esc(T('Empezar a grabar', 'Start recording')) + '"><span></span></button>' +
        '<small>' + esc(T('Hasta ' + (Voice.MAX_SEC / 60) + ' minutos', 'Up to ' + (Voice.MAX_SEC / 60) + ' minutes')) + '</small></div>';
    } else if (R.phase === 'rec') {
      body = '<div class="ar-vlive"><span class="ar-recdot on" aria-hidden="true"></span><b id="ar-vtime" aria-live="off">0:00</b><span>/ ' + Voice.fmt(Voice.MAX_SEC) + '</span></div>' +
        (R.q != null ? '<p class="ar-vask">' + esc(P[R.q]) + '</p>' : '') +
        '<canvas id="ar-vmeter" class="ar-vmeter" aria-hidden="true"></canvas>' +
        '<div class="ar-vctl"><button class="ar-vbig stop" data-act="vstop" aria-label="' + esc(T('Terminar la grabación', 'Stop recording')) + '"><span></span></button>' +
        '<small>' + esc(T('Toca para terminar', 'Tap to finish')) + '</small></div>';
    } else {
      var tk = R.take || {}, busy = R.phase === 'saving';
      var title = R.title != null ? R.title : (R.q != null ? P[R.q] : '');
      body = '<h2>' + esc(T('¡Grabado!', 'Recorded!')) + ' <small>' + esc(Voice.fmt(tk.dur)) + '</small></h2>' +
        '<div class="ar-vnote take' + (R.playing ? ' playing' : '') + '" data-vid="_take" style="--p:0"><button class="ar-vplay" data-act="vpreview" aria-pressed="' + (R.playing ? 'true' : 'false') + '" aria-label="' + esc(T('Escuchar lo grabado', 'Listen to it')) + '">' + playIcon() + '</button>' +
        '<div class="ar-vbody"><span class="ar-vwave">' + waveSvg(tk.w, 'base') + waveSvg(tk.w, 'on') + '</span></div></div>' +
        '<label class="ar-lbl" for="ar-vtitle">' + esc(T('Título', 'Title')) + '</label>' +
        '<input id="ar-vtitle" type="text" maxlength="80" autocomplete="off" value="' + esc(title) + '"' + (busy ? ' disabled' : '') + '>' +
        (parentOk ? '<label class="ar-chk"><input type="checkbox" id="ar-vkidsnew"' + (R.kids === 0 ? '' : ' checked') + '> <span>' + esc(K('Los niños pueden escucharlo', 'Kids can listen to it', 'Todos pueden escucharlo', 'Everyone can listen to it')) + '</span></label>' : '') +
        '<div class="ar-actions"><button class="ar-btn" data-act="vsave"' + (busy ? ' disabled' : '') + '>' + esc(busy ? T('Guardando…', 'Saving…') : T('Guardar', 'Save')) + '</button>' +
        '<button class="ar-btn alt" data-act="vredo"' + (busy ? ' disabled' : '') + '>' + esc(T('Grabar otra vez', 'Record again')) + '</button></div>';
    }
    return '<div class="ar-lightbox ar-vrec" role="dialog" aria-modal="true" aria-label="' + esc(T('Grabar una historia', 'Record a story')) + '">' +
      '<div class="ar-vpanel">' + close + body + (R.err ? '<p class="ar-warn" role="alert">' + esc(R.err) + '</p>' : '') + '</div></div>';
  }

  function openRecorder(id) {
    if (!canRecord() || !tree || !tree.P[id]) return;
    Voice.Player.stop(); stopSpeech();
    st.rec = { pid: id, phase: 'ready', q: null, take: null, err: null, title: null, kids: 1 };
    render();
  }
  function closeRecorder() {
    if (recorder) { recorder.cancel(); recorder = null; }
    if (st.rec && st.rec.uploaded) Files.remove({ id: st.rec.uploaded.id });     // uploaded, never saved to the tree
    Voice.Player.stop();
    st.rec = null;
  }
  function micError(code) {
    if (code === 'denied') return T('El micrófono está bloqueado. En el iPad: Ajustes › Safari › Micrófono › Permitir. Luego vuelve a intentarlo.', 'The microphone is blocked. On the iPad: Settings › Safari › Microphone › Allow. Then try again.');
    if (code === 'nomic') return T('No se encontró un micrófono.', 'No microphone was found.');
    if (code === 'unsupported') return T('Este navegador no puede grabar.', 'This browser cannot record.');
    return T('No se pudo empezar a grabar.', 'The recording could not start.');
  }
  function startRecording() {
    var R = st.rec;
    if (!R || R.phase !== 'ready') return;
    if (!ArbolSync.online()) { R.err = T('Primero conecta este aparato al servidor de la familia: ahí se guarda la grabación.', 'Connect this device to the family server first: that is where the recording is kept.'); render(); return; }
    R.err = null; R.phase = 'rec'; meterLv = [];
    recorder = new Voice.Recorder({ onTick: meterTick });
    render();
    recorder.start().then(function() { sfx('click'); }, function(e) {
      recorder = null;
      if (!st.rec) return;
      st.rec.phase = 'ready'; st.rec.err = micError(e && e.message); render();
    });
  }
  function stopRecording() {
    var R = st.rec;
    if (!R || R.phase !== 'rec' || !recorder) return;
    var r = recorder; recorder = null;
    r.stop().then(function(take) {
      if (!st.rec) return;
      st.rec.take = take; st.rec.phase = 'done'; st.rec.err = null;
      if (take.dur < 1) st.rec.err = T('Quedó muy corta. Puedes grabar otra vez.', 'That was very short. You can record again.');
      render();
    }, function(e) {
      if (!st.rec || (e && e.message === 'cancelled')) return;
      st.rec.phase = 'ready'; st.rec.err = T('No se grabó nada. Revisa el micrófono e inténtalo otra vez.', 'Nothing was recorded. Check the microphone and try again.'); render();
    });
  }
  function meterTick(o) {
    var t = $('#ar-vtime');
    if (t) t.textContent = Voice.fmt(Math.floor(o.sec));
    meterLv.push(o.level);
    if (meterLv.length > 400) meterLv.splice(0, meterLv.length - 400);
    drawMeter();
    // auto-stopped at the limit: show the take
    if (o.sec >= Voice.MAX_SEC && st.rec && st.rec.phase === 'rec') stopRecording();
  }
  function drawMeter() {
    var c = $('#ar-vmeter');
    if (!c || typeof ZsCanvas === 'undefined') return;
    var k = ZsCanvas.dpr(), w = Math.max(1, Math.round(c.clientWidth * k)), h = Math.max(1, Math.round(c.clientHeight * k));
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    var g = ZsCanvas.get2d(c);
    if (!g) return;
    g.clearRect(0, 0, w, h);
    var step = 6 * k, bw = 3.4 * k, n = Math.floor(w / step), i, mid = h / 2;
    g.fillStyle = '#e5ddd0';
    g.fillRect(0, mid - k / 2, w, k);
    for (i = 0; i < n; i++) {
      var lv = meterLv[meterLv.length - n + i];
      if (lv == null) continue;
      var bh = Math.max(2 * k, Math.min(1, lv) * (h - 6 * k));
      var x = i * step + (step - bw) / 2;
      g.fillStyle = i > n - 4 ? '#c0392b' : '#3f8f5a';
      if (g.roundRect) { g.beginPath(); g.roundRect(x, mid - bh / 2, bw, bh, bw / 2); g.fill(); } else g.fillRect(x, mid - bh / 2, bw, bh);
    }
  }

  // Before adding a note, take the server's newer tree if there is one, so a
  // note recorded on this iPad never undoes what another device saved.
  function freshTree() {
    // a sync while the recorder was open saved a newer tree here but left the old one on screen
    var local = !staleTree ? Promise.resolve() : ArbolDB.get().then(function(rec) {
      staleTree = false;
      if (rec) { treeTs = rec.ts; applyTree(rec.tree); }
    }, function() {});
    if (!ArbolSync.online()) return local;
    // resolves 'empty' when a parent deleted the tree on another device: nothing may be saved onto it then
    return local.then(function() { return ArbolSync.pull(treeTs); }).then(function(r) {
      if (r && r.empty && r.ts > treeTs) return 'empty';
      if (!r || r.same || r.empty || !r.tree) return;
      return ArbolDB.put(r.tree, r.ts).then(function() { treeTs = r.ts; applyTree(r.tree); });
    }, function() {});
  }
  // the tree was deleted elsewhere while this screen was open: follow it, as a sync would
  function treeGone() {
    return ArbolDB.clear().then(function() { treeTs = 0; st.rec = null; applyTree(null); render(); toast(K('Los papás borraron el árbol en otro aparato.', 'A parent deleted the tree on another device.', 'Un administrador borró el árbol.', 'An admin deleted the tree.')); });
  }
  function addVoice(pid, entry) {
    var p = tree && tree.P[pid];
    if (!p) return false;
    if (!p.a || typeof p.a !== 'object') p.a = {};
    if (!Array.isArray(p.a.voice)) p.a.voice = [];
    p.a.voice.push(entry);
    return true;
  }
  function saveRecording() {
    var R = st.rec;
    if (!R || !R.take || R.phase === 'saving') return;
    var ti = $('#ar-vtitle'), kc = $('#ar-vkidsnew');
    R.title = ti ? ti.value : R.title;
    if (kc) R.kids = kc.checked ? 1 : 0;
    if (!ArbolSync.online()) { R.err = T('Este aparato no está conectado al servidor de la familia. La grabación sigue aquí: conéctalo y toca Guardar.', 'This device is not connected to the family server. The recording is still here: connect it, then tap Save.'); render(); return; }
    Voice.Player.stop();
    R.phase = 'saving'; R.err = null; R.playing = false; render();
    var me = kidKey && (!parentOk || FAM) ? kidKey : '', who = me ? firstName() : '';
    var kids = parentOk ? R.kids : 1;
    // the file goes up once: a retry after a failed tree update reuses it (no orphan files on the server)
    var up = R.uploaded ? Promise.resolve(R.uploaded) : Voice.upload(R.take, { t: R.title, by: me, who: who, kids: kids }).then(function(e) { R.uploaded = e; return e; });
    up.then(function(entry) {
      entry.t = String(R.title || '').replace(/\s+/g, ' ').trim().slice(0, 80);
      entry.kids = kids;
      return freshTree().then(function(f) {
        if (f === 'empty') { Files.remove({ id: entry.id }); return treeGone().then(function() { return 'gone'; }); }
        if (!addVoice(R.pid, entry)) throw new Error('gone');
        return saveTree().then(function(ok) {
          if (!ok) {            // not saved here: take the note back out, so a retry does not add it twice
            var q = tree && tree.P[R.pid];
            if (q && q.a && Array.isArray(q.a.voice)) q.a.voice = q.a.voice.filter(function(x) { return x !== entry; });
          }
          return ok;
        });
      }).then(function(ok) {
        if (ok === 'gone') return;
        if (!ok) throw new Error('local');
        st.rec = null;
        sfx('success');
        toast(T('Guardado. ¡Gracias por grabarlo!', 'Saved. Thank you for recording it!'));
        log('Voice note recorded');
        render();
      });
    }).catch(function() {
      if (!st.rec) return;
      st.rec.phase = 'done';
      st.rec.err = T('No se pudo guardar. La grabación sigue aquí: inténtalo otra vez.', 'It could not be saved. The recording is still here: try again.');
      render();
    });
  }
  function cancelRecording() {
    var R = st.rec;
    if (R && R.take && R.phase !== 'saving' && typeof ZsDialog !== 'undefined') {
      ZsDialog.confirm({ title: T('¿Salir sin guardar?', 'Leave without saving?'), message: T('La grabación se pierde.', 'The recording will be lost.'), confirmLabel: T('Salir', 'Leave') }).then(function(yes) {
        if (yes) { closeRecorder(); render(); }
      });
      return;
    }
    if (R && R.phase === 'saving') return;
    closeRecorder(); render();
  }
  function redoRecording() {
    var R = st.rec;
    if (!R || R.phase === 'saving') return;
    Voice.Player.stop();
    if (R.uploaded) { Files.remove({ id: R.uploaded.id }); R.uploaded = null; }
    R.take = null; R.phase = 'ready'; R.err = null; R.playing = false;
    var ti = $('#ar-vtitle'); if (ti) R.title = ti.value || null;
    render();
  }
  function previewTake() {
    var R = st.rec;
    if (!R || !R.take) return;
    if (Voice.Player.current() === '_take') { Voice.Player.stop(); return; }
    var u = Voice.Player.playBlob(R.take.blob, onPlay);
    R.url = u;
  }
  function onPlay(o) {
    var card = root && root.querySelector('.ar-vnote[data-vid="' + o.id + '"]');
    if (o.id === '_take' && st.rec) st.rec.playing = !!o.playing;
    if (card) {
      card.classList.toggle('playing', !!o.playing);
      card.classList.toggle('loading', !!o.loading);
      card.style.setProperty('--p', String(Math.max(0, Math.min(1, o.p || 0))));
      var b = card.querySelector('.ar-vplay');
      if (b) b.setAttribute('aria-pressed', o.playing ? 'true' : 'false');
    }
    if (o.err) toast(o.err === 'missing' ? T('Esta grabación ya no está en el servidor.', 'This recording is no longer on the server.') : o.err === 'play' && !ArbolSync.online() ? T('Para escuchar hay que estar conectado al servidor de la familia.', 'To listen, this device must be connected to the family server.') : T('Este aparato no puede reproducir esta grabación.', 'This device cannot play this recording.'));
    if (o.playing && !o.paused && o.id !== '_take' && data) {
      if (!data.vh || typeof data.vh !== 'object') data.vh = {};
      if (!data.vh[o.id]) { data.vh[o.id] = 1; saveData(); log('Listened to a family voice note'); }
    }
  }
  function playVoice(pid, vid) {
    var e = voiceEntry(pid, vid);
    if (!e || (!parentOk && e.kids === 0)) return;
    stopSpeech();
    Voice.Player.toggle(e, onPlay);
  }
  function deleteVoice(pid, vid) {
    var p = tree.P[pid], e = voiceEntry(pid, vid);
    if (!p || !e || !mayDelete(e) || typeof ZsDialog === 'undefined') return;
    ZsDialog.confirm({ title: T('¿Borrar esta grabación?', 'Delete this recording?'), message: (e.t ? e.t + ' · ' : '') + T('Se borra del servidor de la familia para todos.', 'It is deleted from the family server for everyone.'), confirmLabel: T('Borrar', 'Delete') }).then(function(yes) {
      if (!yes) return;
      if (Voice.Player.current() === vid) Voice.Player.stop();
      var fail = T('No se pudo borrar. Revisa la conexión con el servidor de la familia e inténtalo otra vez.', 'It could not be deleted. Check the connection to the family server and try again.');
      if (!ArbolSync.online()) { toast(fail); return; }
      // the note leaves the tree only once the file is really gone from the server (no orphan files)
      fetch(Files.url(vid), { method: 'DELETE' }).then(function(res) {
        if (!res.ok) throw new Error('http ' + res.status);
        return freshTree();
      }).then(function(f) {
        if (f === 'empty') return treeGone().then(function() { return 'gone'; });
        var q = tree && tree.P[pid];
        if (q && q.a && Array.isArray(q.a.voice)) q.a.voice = q.a.voice.filter(function(x) { return x.id !== vid; });
        return saveTree();
      }).then(function(ok) {
        if (ok === 'gone') return;
        if (!ok) throw new Error('local');
        toast(T('Grabación borrada.', 'Recording deleted.')); render();
      }).catch(function() { toast(fail); render(); });
    });
  }
  // The parents' list of a person's voice notes, in the photos and documents panel.
  function parentVoices(id) {
    var list = Voice.list(tree, id);
    if (!list.length) return '';
    return '<h4 class="ar-h4">' + esc(T('Grabaciones', 'Recordings')) + '</h4><ul class="ar-flist">' + list.map(function(e) {
      return '<li><span class="ar-fname">🎙️ ' + esc(e.t || T('(sin título)', '(no title)')) + ' <small>' + esc(Voice.fmt(e.dur)) + (e.who ? ' · ' + esc(e.who) : '') + '</small></span>' +
        '<label class="ar-chk sm"><input type="checkbox" class="ar-vkids" data-vid="' + esc(e.id) + '"' + (e.kids !== 0 ? ' checked' : '') + '> <span>' + esc(K('Los niños lo escuchan', 'Kids can hear it', 'Todos lo escuchan', 'Everyone can hear it')) + '</span></label>' +
        '<button class="ar-link" data-act="vdel" data-vid="' + esc(e.id) + '">' + esc(T('Borrar', 'Delete')) + '</button></li>';
    }).join('') + '</ul>';
  }

  // Home > Family voices: every recording, grouped by person.
  function viewVoices() {
    var me = meId(), who = [], id;
    for (id in tree.P) { if (!tree.P[id].gone && voices(id).length) who.push(id); }
    var near = Kin.up(idx, me, 3);
    who.sort(function(a, b) { return (near[a] || 9) - (near[b] || 9) || (V(a).first < V(b).first ? -1 : 1); });
    var html = head() + backBar(T('Inicio', 'Home')) +
      '<section class="ar-vintro">' + micArt(isLittle() ? 92 : 76) + '<div><h2 class="ar-h2">' + esc(T('Voces de la familia', 'Family voices')) + '</h2>' +
      '<p>' + esc(who.length ? T('Historias contadas por la familia, con su propia voz.', 'Stories told by the family, in their own voices.') : T('Todavía no hay grabaciones.', 'No recordings yet.')) + '</p></div></section>';
    who.forEach(function(pid) {
      var rel = me && pid !== me ? termFor(pid, me) : '';
      html += '<section class="ar-vgroup"><div class="ar-vwho">' + chip(pid, rel) + '</div><div class="ar-voices">' +
        voices(pid).map(function(e) { return voiceCard(pid, e, isLittle()); }).join('') + '</div></section>';
    });
    if (canRecord() && me) {
      var rows = Kin.pedigree(idx, me, 2), pick = (rows[2] || []).concat(rows[1] || []).filter(Boolean);
      if (pick.length) {
        html += '<h3 class="ar-h3">' + esc(T('Grabar una historia', 'Record a story')) + '</h3><p class="ar-note">' + esc(T('¿Quién la cuenta?', 'Who is telling it?')) + '</p>' +
          '<div class="ar-chips">' + pick.map(function(x) { return chip(x, termFor(x, me)).replace('data-act="person"', 'data-act="vrecfor"'); }).join('') + '</div>';
      }
    }
    return html + parentBtn();
  }
  function anyVoices() {
    for (var id in tree.P) { if (!tree.P[id].gone && voices(id).length) return true; }
    return false;
  }

  function chip(id, label) {
    var v = V(id); if (!v) return '';
    return '<button class="ar-pchip" data-act="person" data-id="' + esc(id) + '">' + pp(id, kindOf(v), '#3f8f5a', 34) + '<span>' + esc(v.first) + (label ? '<small>' + esc(label) + '</small>' : '') + '</span></button>';
  }
  function familyChips(id) {
    var out = '', ps = Kin.parentsOf(idx, id).filter(Boolean), sp = (idx.sp[id] || []).concat(idx.ex[id] || []), sib = Kin.siblings(idx, id), kids = idx.kids[id] || [];
    function sec(title, ids, lab) {
      ids = ids.filter(function(x) { return V(x) && !tree.P[x].gone; });
      if (!ids.length) return '';
      return '<h4 class="ar-h4">' + esc(title) + '</h4><div class="ar-chips">' + ids.slice(0, 24).map(function(x) { return chip(x, lab ? lab(x) : ''); }).join('') + '</div>';
    }
    out += sec(T('Papás', 'Parents'), ps);
    out += sec(T('Esposo/a', 'Spouse'), idx.sp[id] || []);
    out += sec(T('Hermanos', 'Brothers and sisters'), sib);
    out += sec(T('Hijos', 'Children'), kids);
    return out ? '<div class="ar-fam"><h3 class="ar-h3">' + esc(T('Su familia', 'Their family')) + '</h3>' + out + '</div>' : '';
  }

  // ---------------------------------------------------------------
  // Maps
  // ---------------------------------------------------------------
  function mapSvg(points, arcs, opts) {
    opts = opts || {};
    if (typeof WorldMap === 'undefined') return '';
    var W_ = WorldMap.W || 2000, H_ = WorldMap.H || 973, i, p, info, bx0 = 1e9, by0 = 1e9, bx1 = -1e9, by1 = -1e9;
    var land = WorldMap.landPath(), out = '';
    points.forEach(function(pt) {
      info = WorldMap.info(pt.code);
      if (!info) return;
      var b = info.b;
      bx0 = Math.min(bx0, info.c[0] - 60); by0 = Math.min(by0, info.c[1] - 60); bx1 = Math.max(bx1, info.c[0] + 60); by1 = Math.max(by1, info.c[1] + 60);
    });
    var box = { x: 0, y: 0, w: W_, h: H_ };
    if (!opts.world && bx0 < 1e9) {
      var pad = 160, w = Math.max(520, bx1 - bx0 + 2 * pad), h = w / 2.05;
      if (by1 - by0 + 2 * pad > h) { h = by1 - by0 + 2 * pad; w = h * 2.05; }
      var cx = (bx0 + bx1) / 2, cy = (by0 + by1) / 2;
      box = { x: Math.max(0, Math.min(W_ - w, cx - w / 2)), y: Math.max(0, Math.min(H_ - h, cy - h / 2)), w: Math.min(w, W_), h: Math.min(h, H_) };
      if (w >= W_) box = { x: 0, y: 0, w: W_, h: H_ };
    }
    var scale = box.w / 900;                // sizes in screen-ish units
    out += '<svg class="ar-map" viewBox="' + [box.x, box.y, box.w, box.h].map(function(n) { return n.toFixed(0); }).join(' ') + '" role="img" aria-label="' + esc(opts.label || T('Mapa del mundo', 'World map')) + '">';
    out += '<rect x="0" y="0" width="' + W_ + '" height="' + H_ + '" fill="#dcecf5"/>';
    out += '<path d="' + land + '" fill="#efe8d6" stroke="#d6cdb4" stroke-width="' + (0.8 * scale).toFixed(2) + '"/>';
    points.forEach(function(pt) {
      if (WorldMap.path(pt.code)) out += '<path d="' + WorldMap.path(pt.code) + '" fill="' + (pt.fill || '#9fd3a8') + '" stroke="#5fa772" stroke-width="' + (1 * scale).toFixed(2) + '"/>';
    });
    (arcs || []).forEach(function(a) {
      var ia = WorldMap.info(a.from), ib = WorldMap.info(a.to);
      if (!ia || !ib) return;
      var la = WorldMap.invert(ia.c[0], ia.c[1]), lb = WorldMap.invert(ib.c[0], ib.c[1]);
      if (!la || !lb) return;
      var gc = WorldMap.greatCircle(la, lb, 40);
      var d = 'M' + gc.map(function(q) { return q[0].toFixed(1) + ',' + q[1].toFixed(1); }).join('L');
      out += '<path d="' + d + '" fill="none" stroke="#c9892b" stroke-width="' + ((2 + Math.min(a.n, 6)) * scale).toFixed(2) + '" stroke-dasharray="' + (8 * scale).toFixed(1) + ' ' + (6 * scale).toFixed(1) + '" stroke-linecap="round" opacity=".85"/>';
      out += '<circle cx="' + gc[gc.length - 1][0].toFixed(1) + '" cy="' + gc[gc.length - 1][1].toFixed(1) + '" r="' + (6 * scale).toFixed(1) + '" fill="#c9892b"/>';
    });
    points.forEach(function(pt) {
      info = WorldMap.info(pt.code);
      if (!info) return;
      var r = (11 + Math.min(pt.n || 1, 12) * 1.6) * scale;
      out += '<g class="ar-dot' + (pt.sel ? ' sel' : '') + '"' + (pt.act ? ' data-act="mapsel" data-code="' + esc(pt.code) + '" tabindex="0" role="button" aria-label="' + esc(pt.aria || pt.code) + '"' : '') + '>' +
        '<circle cx="' + info.c[0] + '" cy="' + info.c[1] + '" r="' + r.toFixed(1) + '" fill="#d1473b" stroke="#fff" stroke-width="' + (3 * scale).toFixed(1) + '"/>' +
        (pt.n > 1 ? '<text x="' + info.c[0] + '" y="' + (info.c[1] + 5 * scale).toFixed(1) + '" text-anchor="middle" font-size="' + (15 * scale).toFixed(1) + '" font-weight="800" fill="#fff">' + pt.n + '</text>' : '') + '</g>';
    });
    return out + '</svg>';
  }

  function personMap(id) {
    var v = V(id), seen = {}, pts = [];
    function add(place) { var c = place && Places.country(place); if (c && !seen[c]) { seen[c] = 1; pts.push({ code: c, n: 1 }); } }
    if (v.hidden) { if (cc(id)) pts.push({ code: cc(id), n: 1 }); }
    else { add(v.birthPlace); v.events.forEach(function(e) { add(e.place); }); }
    if (!pts.length) return '';
    return '<div class="ar-mapbox">' + mapSvg(pts, [], {}) + '</div><p class="ar-places">' + pts.map(function(p) { return flagHtml(p.code, 22) + '<span>' + esc(countryNameKid(p.code)) + '</span>'; }).join('') + '</p>';
  }

  function viewMap() {
    var me = meId(), d = Kin.up(idx, me, 14), byCode = {}, gens = 0, id, arcs = {};
    if (data && !data.map) { data.map = 1; saveData(); }
    for (id in d) gens = Math.max(gens, d[id]);
    var gsel = st.map.gen; // 0 = everyone
    for (id in d) {
      if (gsel && d[id] !== gsel) continue;
      var c = cc(id); if (!c) continue;
      (byCode[c] = byCode[c] || []).push(id);
    }
    // arrows: where a parent was born -> where the child was born, when they differ
    for (id in d) {
      var cc1 = cc(id); if (!cc1) continue;
      Kin.parentsOf(idx, id).forEach(function(pp) {
        if (!pp) return;
        var pc = cc(pp); if (!pc || pc === cc1) return;
        if (gsel && d[pp] !== gsel && d[id] !== gsel) return;
        var k = pc + '>' + cc1; arcs[k] = arcs[k] || { from: pc, to: cc1, n: 0 }; arcs[k].n++;
      });
    }
    var codes = Object.keys(byCode).sort(function(a, b) { return byCode[b].length - byCode[a].length; });
    var sel = st.map.sel && byCode[st.map.sel] ? st.map.sel : null;
    var pts = codes.map(function(c) { return { code: c, n: byCode[c].length, act: true, sel: c === sel, aria: countryNameKid(c) + ', ' + byCode[c].length }; });
    var genLabels = [T('Todos', 'Everyone'), T('Papás', 'Parents'), T('Abuelos', 'Grandparents'), T('Bisabuelos', 'Great-grandparents'), T('Tatarabuelos', 'Great-great-grandparents')];
    var chips = '';
    for (var g = 0; g <= Math.min(gens, 5); g++) {
      chips += '<button class="ar-chip' + (g === gsel ? ' on' : '') + '" data-act="mapgen" data-n="' + g + '">' + esc(genLabels[g] || (T('Generación ', 'Generation ') + g)) + '</button>';
    }
    var list = codes.map(function(c) {
      var open = c === sel;
      return '<li><button class="ar-crow' + (open ? ' on' : '') + '" data-act="mapsel" data-code="' + esc(c) + '">' + flagHtml(c, 30) + '<span class="ar-cname">' + esc(countryNameKid(c)) + '</span><span class="ar-cn">' + byCode[c].length + '</span></button>' +
        (open ? '<div class="ar-chips">' + byCode[c].slice(0, 30).map(function(pid) { return chip(pid, ''); }).join('') + '</div>' : '') + '</li>';
    }).join('');
    return head() + backBar(T('Inicio', 'Home')) + '<h2 class="ar-h2">' + esc(T('¿De dónde venimos?', 'Where did our family come from?')) + '</h2>' +
      '<div class="ar-gens">' + chips + '</div>' +
      (codes.length ? '<div class="ar-mapbox">' + mapSvg(pts, Object.keys(arcs).map(function(k) { return arcs[k]; }), { label: T('Dónde nació la familia', 'Where the family was born') }) + '</div>' +
        '<p class="ar-hint">' + esc(T('Cada punto rojo es un país donde nació alguien de tu familia. Las líneas punteadas muestran el viaje de un papá a su hijo.', 'Each red dot is a country where someone in your family was born. Dotted lines show the move from a parent to a child.')) + '</p>' +
        '<ul class="ar-clist">' + list + '</ul>'
        : '<p class="ar-empty">' + esc(T('Todavía no sabemos dónde nacieron.', 'We do not know where they were born yet.')) + '</p>') + parentBtn();
  }

  // ---------------------------------------------------------------
  // How are we related?
  // ---------------------------------------------------------------
  function viewRelated() {
    var me = meId(), R = st.rel;
    if (!R.a || !tree.P[R.a]) R.a = me;
    var a = R.a, b = R.b && tree.P[R.b] ? R.b : null;
    function pickCard(who, id) {
      var v = id ? V(id) : null;
      return '<button class="ar-pick' + (R.pick === who ? ' on' : '') + '" data-act="pick" data-who="' + who + '" aria-label="' + esc(T('Elegir persona', 'Choose a person')) + '">' +
        (v ? pp(v.id, kindOf(v), '#3f8f5a', 56) + '<b>' + esc(v.id === me ? T('Tú', 'You') : v.first) + '</b>' : Art.portrait('unknown', '#9a917c', 56) + '<b>' + esc(T('Elige…', 'Pick…')) + '</b>') + '</button>';
    }
    var body = '';
    if (R.pick) {
      var list = R.text ? Store.search(tree, R.text, { cfg: tree.cfg, living: livingSet, lang: dl(), limit: 12 }).map(function(v) { return v.id; })
                        : (R.pick === 'a' ? [me] : []).concat(Kin.nearby(idx, a === me ? me : a, 40));
      list = list.filter(function(x, i) { return x && V(x) && !tree.P[x].gone && list.indexOf(x) === i; }).slice(0, 24);
      body = '<div class="ar-picker"><label for="ar-q" class="ar-lbl">' + esc(T('Busca un nombre', 'Search for a name')) + '</label>' +
        '<input id="ar-q" type="search" autocomplete="off" value="' + esc(R.text) + '" placeholder="' + esc(T('Escribe un nombre…', 'Type a name…')) + '">' +
        '<div class="ar-chips">' + list.map(function(x) { return chip(x, '').replace('data-act="person"', 'data-act="choose"'); }).join('') + '</div></div>';
    } else if (b) {
      body = relResult(a, b);
    } else {
      body = '<p class="ar-hint">' + esc(T('Elige a otra persona para ver qué parentesco tienen.', 'Pick another person to see how they are related.')) + '</p>';
    }
    return head() + backBar(T('Inicio', 'Home')) + '<h2 class="ar-h2">' + esc(T('¿Cómo somos parientes?', 'How are we related?')) + '</h2>' +
      '<div class="ar-picks">' + pickCard('a', a) + '<span class="ar-and">+</span>' + pickCard('b', b) + '</div>' + body + parentBtn();
  }

  function relResult(a, b) {
    var me = meId(), va = V(a), vb = V(b);
    if (a === b) return '<div class="ar-result"><p class="ar-big-sentence">' + esc(T('¡Es la misma persona!', 'That is the same person!')) + '</p></div>';
    // what b is to a (the big sentence) and what a is to b, read along the same route
    var rel2 = Kin.relate(idx, a, b), rel = Kin.relate(idx, b, a, rel2.route ? Kin.reverse(rel2.route) : undefined);
    if (rel.kind === 'none') {
      return '<div class="ar-result"><p class="ar-big-sentence">' + esc(T('No encontramos un parentesco en este árbol.', 'We could not find how these two are related in this tree.')) + '</p></div>';
    }
    var sb = tree.P[b].z || '', sa = tree.P[a].z || '', nameA = a === me ? null : va.first;
    var s1, s2;
    if (rel.kind === 'far') {
      s1 = T(vb.first + ' y ' + (nameA || 'tú') + ' están unidos por ' + rel.steps + ' pasos en el árbol.', (nameA || 'You') + ' and ' + vb.first + ' are linked by ' + rel.steps + ' steps in the tree.');
      s2 = T('Es un parentesco tan lejano que no tiene un nombre corto. Sigue el camino:', 'It is so distant that it has no short name. Follow the path:');
    } else {
      var who1 = nameA ? { name: nameA } : { you: true };
      s1 = T(vb.first + ' es ' + Kin.phrase(rel, 'es', sb, who1) + '.', vb.first + ' is ' + Kin.phrase(rel, 'en', sb, who1) + '.');
      s2 = nameA ? T(va.first + ' es ' + Kin.phrase(rel2, 'es', sa, { name: vb.first }) + '.', va.first + ' is ' + Kin.phrase(rel2, 'en', sa, { name: vb.first }) + '.')
                 : T('Tú eres ' + Kin.phrase(rel2, 'es', sa, { name: vb.first }) + '.', 'You are ' + Kin.phrase(rel2, 'en', sa, { name: vb.first }) + '.');
    }
    var diagram = '', shared = '', also = '';
    function stepHtml(id, cls) {
      var v = V(id);
      return '<span class="ar-step' + (cls ? ' ' + cls : '') + '">' + pp(id, kindOf(v), '#3f8f5a', 40) + '<b>' + esc(id === me ? T('Tú', 'You') : v.first) + '</b></span>';
    }
    var label = ' role="group" aria-label="' + esc(T('El camino entre los dos', 'The path between the two')) + '"';
    var pth = Kin.path(idx, a, b, rel2);
    if (pth) {
      var seq = pth.left.concat(pth.right.slice(0, -1).reverse()), upTo = pth.left.length - 1;
      diagram = '<div class="ar-path"' + label + '>' + seq.map(function(id, i) {
        return (i ? arrowHtml(i <= upTo ? 'up' : 'down') : '') + stepHtml(id, i === upTo ? 'top' : '');
      }).join('') + '</div>';
      if (rel2.key !== 'anc' && rel2.key !== 'desc') {
        var names = rel2.common.map(function(c) { return V(c) ? V(c).first : ''; }).filter(Boolean);
        if (names.length) shared = '<p class="ar-hint">' + esc(T('Comparten a ' + names.join(' y '), 'They share ' + names.join(' and '))) + '.</p>';
      }
    } else if (rel2.route) {
      diagram = routeHtml(rel2.route, label, stepHtml);
      if (rel2.kind !== 'spouse') shared = '<p class="ar-hint ar-legend">' + arrowHtml('up') + esc(T('su padre o madre', 'a parent')) + ' ' + arrowHtml('down') + esc(T('su hijo o hija', 'a child')) + ' ' + arrowHtml('sp') + esc(T('casados', 'married')) + '</p>';
    }
    if (rel.also && rel.also.kind === 'blood') {
      var aw = Kin.phrase(rel.also, dl(), sb, nameA ? { name: nameA } : { you: true });
      if (aw) also = '<p class="ar-also">' + esc(T('Y además son parientes de sangre, más lejanos: ' + vb.first + ' es ' + aw + '.', 'They are also blood relatives, further back: ' + vb.first + ' is ' + aw + '.')) + '</p>';
    }
    return '<div class="ar-result"><p class="ar-big-sentence">' + esc(s1) + ' ' + sayBtn(s1) + '</p><p class="ar-sentence2">' + esc(s2) + '</p>' + diagram + shared + also + '</div>';
  }
  // ↑ the next one is a parent, ↓ a child, two rings: married
  function arrowHtml(t) {
    if (t === 'sp') return '<span class="ar-arrow ar-rings" aria-hidden="true"><svg viewBox="0 0 30 18" width="30" height="18"><circle cx="11" cy="9" r="6.2"/><circle cx="19" cy="9" r="6.2"/></svg></span>';
    return '<span class="ar-arrow" aria-hidden="true">' + (t === 'up' ? '↑' : '↓') + '</span>';
  }
  // a long route keeps its two ends and says how many are in between
  function routeHtml(rt, label, stepHtml) {
    var ids = rt.ids, n = ids.length, keep = 7, out = '', i;
    for (i = 0; i < n; i++) {
      if (n > keep * 2 + 2 && i === keep) {
        var skip = n - keep * 2;
        out += '<span class="ar-arrow" aria-hidden="true">…</span><span class="ar-step ar-skip"><b>' + esc(T('y ' + skip + ' más', 'and ' + skip + ' more')) + '</b></span>';
        i = n - keep - 1;
        continue;
      }
      out += (i ? arrowHtml(rt.steps[i - 1]) : '') + stepHtml(ids[i], '');
    }
    return '<div class="ar-path"' + label + '>' + out + '</div>';
  }

  // ---------------------------------------------------------------
  // Quiz
  // ---------------------------------------------------------------
  var QNAMES = { grand: ['Mis abuelos', 'My grandparents'], who: ['¿Quién fue?', 'Who was it?'], where: ['¿Dónde nació?', 'Where born?'], term: ['¿Qué es para ti?', 'What are they to you?'], older: ['¿Quién nació antes?', 'Who was first?'] };

  function quizCtx() {
    var codes = {};
    var d = Kin.up(idx, meId(), 10), id;
    for (id in d) if (cc(id)) codes[cc(id)] = 1;
    return { store: tree, idx: idx, me: meId(), tier: tier, view: V, country: cc, countryName: function(c, l) { return Places.name(c, l); }, alsoCountries: Object.keys(codes) };
  }

  function viewQuiz() {
    var Q = st.q;
    if (!Q) {
      var kinds = Quiz.kindsFor(tier);
      return head() + backBar(T('Inicio', 'Home')) + '<h2 class="ar-h2">' + esc(T('Juego de la familia', 'Family game')) + '</h2>' +
        '<div class="ar-cards">' + kinds.map(function(k) {
          var best = data.q[k] | 0;
          return '<button class="ar-card-btn" data-act="qstart" data-kind="' + k + '" style="--c:#c9892b"><span class="ar-card-ico">⭐</span><span class="ar-card-tx"><b>' + esc(T(QNAMES[k][0], QNAMES[k][1])) + '</b>' +
            '<small>' + esc(T('Mejor: ', 'Best: ') + best + '/5') + '</small></span></button>';
        }).join('') + '</div>' + parentBtn();
    }
    if (Q.done) {
      var score = Q.score, stars = Math.max(0, Math.min(3, score - 2));
      return head() + '<div class="ar-qdone"><h2>' + esc(score >= 4 ? T('¡Muy bien!', 'Well done!') : T('¡Buen intento!', 'Good try!')) + '</h2>' +
        '<p class="ar-qscore">' + score + '/' + Q.list.length + '</p><p class="ar-qstars" aria-label="' + stars + ' ' + esc(T('estrellas', 'stars')) + '">' + '⭐'.repeat(stars) + '☆'.repeat(3 - stars) + '</p>' +
        '<div class="ar-actions"><button class="ar-btn" data-act="qstart" data-kind="' + Q.kind + '">' + esc(T('Otra vez', 'Again')) + '</button><button class="ar-btn alt" data-act="qexit">' + esc(T('Salir', 'Done')) + '</button></div></div>';
    }
    var q = Q.list[Q.i], prompt = T(q.prompt.es, q.prompt.en);
    var opts = q.opts.map(function(o, i) {
      var cls = 'ar-opt' + (Q.picked != null ? (o.correct ? ' right' : i === Q.picked ? ' wrong' : '') : '');
      var inner;
      if (o.id) { var v = V(o.id); inner = pp(o.id, kindOf(v), '#3f8f5a', isLittle() ? 84 : 56) + '<b>' + esc(o.label.es && (isLittle() ? v.first : v.name)) + '</b>' + (!isLittle() && o.sub ? '<small>' + esc(o.sub) + '</small>' : ''); }
      else if (o.code) inner = flagHtml(o.code, 44) + '<b>' + esc(T(o.label.es, o.label.en)) + '</b>';
      else inner = '<b>' + esc(T(o.label.es, o.label.en)) + '</b>';
      return '<button class="' + cls + (o.id ? ' person' : '') + '" data-act="qpick" data-i="' + i + '"' + (Q.picked != null ? ' disabled' : '') + '>' + inner + '</button>';
    }).join('');
    return head() + '<div class="ar-qbar"><button class="ar-back" data-act="qexit" aria-label="' + esc(T('Salir', 'Quit')) + '">✕</button><span>' + (Q.i + 1) + ' / ' + Q.list.length + '</span></div>' +
      '<div class="ar-q"><h2 class="ar-qtext">' + esc(prompt) + ' ' + sayBtn(prompt) + '</h2>' +
      (q.portrait ? '<div class="ar-qpp">' + pp(q.portrait, kindOf(V(q.portrait)), '#3f8f5a', 76) + '</div>' : '') +
      '<div class="ar-opts' + (isLittle() ? ' big' : '') + '">' + opts + '</div>' +
      (Q.picked != null ? '<p class="ar-fb ' + (q.opts[Q.picked].correct ? 'ok' : 'no') + '">' + esc(q.opts[Q.picked].correct ? T('¡Correcto!', 'Correct!') : T('Casi. La respuesta era: ', 'Almost. The answer was: ') + answerText(q)) + '</p>' +
        '<div class="ar-actions"><button class="ar-btn" data-act="qnext">' + esc(Q.i + 1 < Q.list.length ? T('Siguiente', 'Next') : T('Ver resultado', 'See result')) + '</button></div>' : '') + '</div>';
  }
  function answerText(q) {
    var o = q.opts[q.answer];
    if (o.id) return V(o.id).name;
    return T(o.label.es, o.label.en);
  }

  function startQuiz(kind) {
    var list = Quiz.round(kind, quizCtx(), 5, qseed());
    if (list.length < 2) { toast(T('Todavía faltan datos en el árbol para este juego.', 'The tree needs a few more details for this game.')); st.q = null; return; }
    st.q = { kind: kind, list: list, i: 0, score: 0, picked: null, done: false };
    render();
    var q = list[0]; say(T(q.prompt.es, q.prompt.en));
  }
  var _seedN = 0;
  function qseed() {
    var m = /[?&]seed=(\d+)/.exec(location.search);
    return m ? (+m[1] + (_seedN++)) : (Date.now() & 0xffffff) + (_seedN++);
  }
  function pickAnswer(i) {
    var Q = st.q; if (!Q || Q.picked != null) return;
    var q = Q.list[Q.i];
    Q.picked = i;
    if (q.opts[i].correct) { Q.score++; sfx('correct'); } else sfx('wrong');
    render();
  }
  function nextQ() {
    var Q = st.q; if (!Q) return;
    if (Q.i + 1 < Q.list.length) { Q.i++; Q.picked = null; render(); var q = Q.list[Q.i]; say(T(q.prompt.es, q.prompt.en)); return; }
    Q.done = true;
    if (Q.score > (data.q[Q.kind] | 0)) data.q[Q.kind] = Q.score;
    saveData();
    log('Family game: ' + Q.score + '/' + Q.list.length);
    sfx(Q.score >= 4 ? 'levelUp' : 'correct');
    render();
  }

  // ---------------------------------------------------------------
  // Parents: import, link the kids, privacy, help
  // ---------------------------------------------------------------
  var parentOk = false;
  function askParent(then) {
    if (parentOk) { then(); return; }
    if (FAM) {        // the family site: no PIN; admins only
      if (famAdmin()) { parentOk = true; loadPeople(); loadLinks(); then(); }
      else toast(T('Esto lo hace un administrador de la familia.', 'A family admin does this.'));
      return;
    }
    var pin = typeof getParentPin === 'function' ? getParentPin() : null;
    if (!pin || typeof ZsDialog === 'undefined') { parentOk = true; then(); return; }
    ZsDialog.prompt({ title: '🔑 ' + T('Para papás', 'For parents'), message: T('PIN de los papás', 'Parent PIN'), inputType: 'password', inputMode: 'numeric', confirmLabel: T('Entrar', 'Unlock') }).then(function(v) {
      if (v == null) return;
      if (String(v) === String(pin)) { parentOk = true; then(); } else toast(T('PIN incorrecto.', 'Wrong PIN.'));
    });
  }

  // The family site, while Recuerdos is on: how many memories each person in the tree has
  // (GET /api/family/recuerdos/counts, one small request; a 404 while it is off: no link).
  var recCounts = null;
  function loadRecuerdos() {
    if (!FAM || typeof fetch === 'undefined') return;
    fetch('/api/family/recuerdos/counts', { credentials: 'same-origin' }).then(function(r) { return r.ok ? r.json() : null; }).then(function(d) {
      if (!d || !d.tree || typeof d.tree !== 'object') return;
      recCounts = d.tree;
      recStories = {};
      (Array.isArray(d.historias) ? d.historias : []).forEach(function(x) { if (/^I\d{1,7}$/.test(x)) recStories[x] = 1; });
      if (st.view === 'person') render();
    }).catch(function() {});
  }
  // "Su historia": the person's life as the family wrote it in Recuerdos, shown here too. Fetched
  // when their page opens and kept; its words open the memories there. An admin may write one.
  var recStories = null, storyText = {};
  function historiaSection(id) {
    if (!recStories || isLittle() || !/^I\d{1,7}$/.test(id)) return '';
    var page = 'recuerdos.html?persona=' + encodeURIComponent('t:' + id);
    if (!recStories[id]) {
      return famAdmin() ? '<p class="ar-hwrite"><a href="' + page + '">✍️ ' + esc(T('Escribir su historia', 'Write their story')) + '</a></p>' : '';
    }
    var h = storyText[id];
    if (h === undefined) {
      storyText[id] = null;
      fetch('/api/family/recuerdos/historias/' + id, { credentials: 'same-origin' }).then(function(r) { return r.ok ? r.json() : null; }).then(function(d) {
        if (d && d.historia && typeof d.historia.text === 'string') storyText[id] = d.historia; else delete recStories[id];
        if (st.view === 'person' && st.pid === id) render();
      }).catch(function() { delete storyText[id]; });
    }
    if (!h) return '';
    var body = h.text.split(/\n\s*\n/).map(function(par) {
      return '<p>' + esc(par).replace(/\[([^\[\]\n]{1,300})\]\(([avr]-[A-Za-z0-9_-]{1,80})\)/g, '<a href="recuerdos.html#$2">$1</a>').replace(/\n/g, '<br>') + '</p>';
    }).join('');
    return '<section class="ar-historia" aria-labelledby="ar-hish"><h3 class="ar-h3" id="ar-hish">' + esc(T('Su historia', 'Their story')) + '</h3>' +
      (h.draft ? '<p class="ar-hint">' + esc(T('Borrador: solo lo ven los administradores.', 'Draft: only admins see it.')) + '</p>' : '') + body +
      '<p class="ar-hmore"><a href="' + page + '">' + esc(famAdmin() ? T('Editar en Recuerdos', 'Edit in Memories') : T('Corregir un dato en Recuerdos', 'Correct a detail in Memories')) + '</a></p></section>';
  }
  function recuerdosBtn(id) {
    var n = recCounts && /^I\d{1,7}$/.test(id) ? recCounts[id] : 0;
    if (!(n > 0)) return '';
    return '<a class="ar-btn alt ar-recu" href="recuerdos.html?persona=' + encodeURIComponent('t:' + id) + '">🎞️ ' + esc(T('Recuerdos', 'Memories') + ' (' + n + ')') + '</a>';
  }

  // The family site: everyone who has signed in, for "who is each person in the tree"
  // (the roster also has members who never sign in: signsIn false; they are not users here).
  function loadPeople() {
    if (!FAM || typeof fetch === 'undefined') return;
    fetch('/api/family/people', { credentials: 'same-origin' }).then(function(r) { return r.ok ? r.json() : null; }).then(function(d) {
      if (!d || !Array.isArray(d.people)) return;
      st.people = d.people.filter(function(p) { return p && typeof p.id === 'string' && typeof p.name === 'string' && p.signsIn !== false; });
      if (st.view === 'parents') render();
    }).catch(function() {});
  }

  // The family site, admins: links from an email to a person in the tree, for
  // relatives who have not signed in yet (vps/family-site.js, /api/family/links).
  function famEmail(v) {
    var e = String(v || '').trim().toLowerCase();
    return e && e.length <= 254 && /^[^\s@]+@[^\s@]+$/.test(e) ? e : '';
  }
  function loadLinks() {
    if (!famAdmin() || typeof fetch === 'undefined') return;
    fetch('/api/family/links', { credentials: 'same-origin' }).then(function(r) { return r.ok ? r.json() : null; }).then(function(d) {
      st.links = d && Array.isArray(d.links) ? d.links : false;
      if (st.view === 'parents') render();
    }).catch(function() { st.links = false; if (st.view === 'parents') render(); });
  }
  function putLink(email, treeId) {
    return fetch('/api/family/links', {
      method: 'PUT', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: email, treeId: treeId })
    }).then(function(r) { return r.ok ? r.json() : null; }).then(function(d) {
      if (!d || !Array.isArray(d.links)) throw new Error('links');
      st.links = d.links;
      return true;
    }).catch(function() { toast(T('No se pudo guardar. Revisa la conexión e inténtalo otra vez.', 'It could not be saved. Check the connection and try again.')); return false; });
  }
  function linkRows() {
    var L = st.lnk || (st.lnk = { email: '', q: '' });
    var html = '<p class="ar-hint">' + esc(T('Para alguien que todavía no ha entrado: escribe el correo con que va a entrar y elige quién es en el árbol. Cuando entre, el árbol empieza en esa persona. Si después elige a otra persona o la eliges tú arriba, eso vale más.', 'For someone who has not signed in yet: type the email they will sign in with and choose who they are in the tree. When they sign in, the tree starts from that person. If they later pick someone else, or you do above, that wins.')) + '</p>' +
      '<label class="ar-lbl" for="ar-lmail">' + esc(T('Correo', 'Email')) + '</label>' +
      '<input id="ar-lmail" type="email" inputmode="email" autocomplete="off" autocapitalize="off" spellcheck="false" value="' + esc(L.email) + '" placeholder="' + esc(T('nombre@ejemplo.com', 'name@example.com')) + '">' +
      '<label class="ar-lbl" for="ar-lq">' + esc(T('Buscar en el árbol', 'Search the tree')) + '</label>' +
      '<input id="ar-lq" type="search" autocomplete="off" value="' + esc(L.q) + '" placeholder="' + esc(T('Nombre…', 'Name…')) + '">' +
      '<div class="ar-kres" id="ar-lres">' + linkResults() + '</div>';
    if (st.links === undefined || st.links === null) html += '<p class="ar-kno">' + esc(T('Cargando…', 'Loading…')) + '</p>';
    else if (st.links === false) html += '<p class="ar-warn">' + esc(T('No se pudo cargar la lista.', 'The list could not be loaded.')) + '</p>';
    else if (!st.links.length) html += '<p class="ar-kno">' + esc(T('Todavía no hay vínculos por correo.', 'No email links yet.')) + '</p>';
    else html += '<ul class="ar-llist">' + st.links.map(function(l) {
      var v = inTree(l.treeId) ? VP(l.treeId) : null;
      return '<li class="ar-lrow"><span class="ar-lmail">' + esc(l.email) + '</span> → ' +
        (v ? '<b>' + esc(v.name) + '</b>' + (v.years ? ' (' + esc(v.years) + ')' : '') : '<span class="ar-warn">' + esc(T('Esa persona ya no está en el árbol', 'That person is no longer in the tree')) + '</span>') +
        ' <button class="ar-link" data-act="lunlink" data-email="' + esc(l.email) + '">' + esc(T('Quitar', 'Unlink')) + '</button></li>';
    }).join('') + '</ul>';
    return html;
  }
  function linkResults() {
    var q = st.lnk && st.lnk.q;
    if (!q || !tree) return '';
    return famSearch(q, { living: 1, notes: 0 }).map(function(r) {
      return '<button class="ar-kpick" data-act="lpick" data-id="' + esc(r.id) + '"><b>' + esc(r.name) + '</b><small>' + esc((r.years ? r.years + ' · ' : '') + (r.birthPlace || '')) + '</small></button>';
    }).join('');
  }
  // the email link of a signed-in person, shown in "who is each person" while the tree has none
  function emailLinkOf(email) {
    if (!email || !Array.isArray(st.links)) return null;
    for (var i = 0; i < st.links.length; i++) if (st.links[i].email === email) return st.links[i].treeId;
    return null;
  }

  var FS_EXPORT = 'https://www.familysearch.org/innovate/export';
  var FS_GALLERY = 'https://www.familysearch.org/en/innovate/solutions-gallery/';
  var FS_WIKI = 'https://www.familysearch.org/en/wiki/GEDCOM';

  function helpHtml() {
    return '<details class="ar-help"><summary>' + esc(T('¿Cómo saco el archivo GEDCOM de mi árbol?', 'How do I get a GEDCOM file out of my tree?')) + '</summary><div class="ar-helpb">' +
      '<h4>FamilySearch Family Tree</h4><ol>' +
      '<li>' + esc(T('FamilySearch ya no exporta un archivo GEDCOM directamente desde su sitio web. Su página de exportación dice que la exportación GEDCOM «ya no es compatible» ahí, y su wiki dice que un GEDCOM «no se puede exportar directamente» de Family Tree.', 'FamilySearch no longer exports a GEDCOM file straight from its website. Its export page says GEDCOM export is “no longer supported” there, and its wiki says a GEDCOM “cannot be exported directly” from Family Tree.')) + ' <span class="ar-url">' + esc(FS_EXPORT) + '</span> <span class="ar-url">' + esc(FS_WIKI) + '</span></li>' +
      '<li>' + esc(T('Usa un programa de árbol genealógico compatible con FamilySearch (por ejemplo RootsMagic, Family Tree Maker o Legacy; la lista está en la Galería de soluciones). Conéctalo a tu cuenta, baja tu árbol al programa y luego guarda un archivo GEDCOM con su opción de exportar.', 'Use a family-tree program that works with FamilySearch (for example RootsMagic, Family Tree Maker or Legacy; the list is in the Solutions Gallery). Connect it to your account, bring your tree down into the program, then save a GEDCOM file with its export option.')) + ' <span class="ar-url">' + esc(FS_GALLERY) + '</span></li>' +
      '<li>' + esc(T('Se aceptan archivos GEDCOM 5.5.1 y 7.0. Las fotos no vienen en el archivo. FamilySearch puede cambiar estos pasos.', 'GEDCOM 5.5.1 and 7.0 files both work. Photos are not included in the file. FamilySearch can change these steps.')) + '</li></ol>' +
      '<h4>Ancestry, MyHeritage ' + esc(T('y otros', 'and others')) + '</h4><p>' + esc(T('Exporta un archivo GEDCOM desde la configuración del árbol.', 'Export a GEDCOM file from the tree’s settings.')) + '</p>' +
      '<p class="ar-note">' + esc(T('El archivo se lee en este aparato. Solo el árbol se guarda en el servidor de la familia. Las fotos y documentos de cada persona (actas, bautizos, retratos) se agregan desde su página, con el botón 🔒.', 'The file is read on this device. Only the tree is saved to the family server. Photos and documents for each person (records, baptisms, portraits) are added from their page, with the 🔒 button.')) + '</p>' +
      '</div></details><details class="ar-help"><summary>' + esc(T('Grabaciones de voz: ¿dónde quedan y quién las ve?', 'Voice recordings: where are they kept, and who hears them?')) + '</summary><div class="ar-helpb"><p>' + esc(T('En la página de una persona, los niños (desde los 6 años) y los papás pueden grabar una historia: por ejemplo, la abuela contando cómo era su casa. Se guarda en el servidor de la familia, no en este aparato ni en internet. Los niños pueden borrar lo que grabaron ellos; los papás pueden borrar cualquier grabación o dejarla «solo papás» desde el panel 🔒 de esa persona. También se puede subir una nota de voz del teléfono (.m4a o .mp3).', 'On a person’s page, the kids (from age 6) and the parents can record a story: for example, Grandma telling what her house was like. It is kept on the family server, not on this device or the internet. The kids can delete what they recorded; the parents can delete any recording, or make it “parents only”, from that person’s 🔒 panel. A voice memo from a phone (.m4a or .mp3) can be uploaded too.')) + '</p>' +
      '<p class="ar-note">' + esc(T('Si el iPad no deja usar el micrófono: Ajustes › Safari › Micrófono › Permitir (o Ajustes › Apps › Safari, según la versión).', 'If the iPad will not let the app use the microphone: Settings › Safari › Microphone › Allow (or Settings › Apps › Safari, depending on the version).')) + '</p>' +
      '</div></details>';
  }

  function viewParents() {
    var html = head(K('Árbol familiar · Para papás', 'Family Tree · For parents', 'Árbol familiar · Administrar', 'Family Tree · Manage')) + backBar(T('Volver', 'Back'));
    if (!parentOk) return html + '<div class="ar-empty"><p>' + esc(T('Escribe el PIN de los papás.', 'Enter the parent PIN.')) + '</p><button class="ar-btn" data-act="parent">🔒 ' + esc(T('Entrar', 'Unlock')) + '</button></div>';
    var P = st.par || (st.par = {});
    var info = tree ? tree.imp : null, n = tree ? Object.keys(tree.P).filter(function(i) { return !tree.P[i].gone; }).length : 0;
    html += '<section class="ar-psec"><h3>' + esc(T('1. El árbol', '1. The tree')) + '</h3>';
    if (tree) {
      var kb = Math.round(JSON.stringify(tree).length / 1024), sz = kb >= 1024 ? (kb / 1024).toFixed(1) + ' MB' : kb + ' KB';
      html += '<p>' + esc(T(n + ' personas guardadas', n + ' people saved')) + (info ? ' · ' + esc(info.file || 'GEDCOM') + ' · ' + esc(new Date(info.ts).toLocaleDateString(dl() === 'es' ? 'es-CL' : 'en-US')) : '') + ' · ' + sz + '</p>';
      if (info && info.trim) html += '<p class="ar-warn">' + esc(T('El árbol era muy grande: se guardó una versión reducida (' + ['', 'historias más cortas', 'sin las historias y con menos datos', 'solo nacimientos, fallecimientos y matrimonios'][info.trim] + ').', 'The tree was very large, so a smaller version was saved (' + ['', 'shorter stories', 'no stories and fewer details', 'births, deaths and marriages only'][info.trim] + ').')) + '</p>';
    } else html += '<p>' + esc(T('Todavía no hay un árbol.', 'There is no tree yet.')) + '</p>';
    html += '<label class="ar-file"><span class="ar-btn">' + esc(tree ? T('Actualizar con un archivo nuevo', 'Update with a newer file') : T('Elegir archivo GEDCOM (.ged)', 'Choose a GEDCOM file (.ged)')) + '</span>' +
      '<input id="ar-file" type="file" accept=".ged,.gedcom,.txt,text/plain" aria-label="' + esc(T('Elegir archivo GEDCOM', 'Choose a GEDCOM file')) + '"></label>';
    html += importPreview();
    html += helpHtml() + '</section>';
    if (tree) {
      html += '<section class="ar-psec"><h3>' + esc(K('2. ¿Quién es cada niño en el árbol?', '2. Who is each kid in the tree?', '2. ¿Quién es cada persona en el árbol?', '2. Who is each person in the tree?')) + '</h3>' + kidsRows() + '</section>';
      if (FAM) html += '<section class="ar-psec" id="ar-links"><h3>' + esc(T('3. Vincular por correo', '3. Link by email')) + '</h3>' + linkRows() + '</section>';
      html += '<section class="ar-psec"><h3>' + esc(K('3. Privacidad', '3. Privacy', '4. Privacidad', '4. Privacy')) + '</h3>' +
        '<label class="ar-chk"><input type="checkbox" id="ar-live" ' + (tree.cfg.living ? 'checked' : '') + '> <span><b>' + esc(T('Mostrar nombres completos y fechas exactas de personas vivas', 'Show full names and exact dates of living relatives')) + '</b><small>' + esc(K('Apagado: los niños ven solo el primer nombre, el año de nacimiento y el país.', 'Off: kids see a first name, the birth year and the country only.', 'Apagado: la familia ve solo el primer nombre, el año de nacimiento y el país (los administradores lo ven todo).', 'Off: the family sees a first name, the birth year and the country only (admins see everything).')) + '</small></span></label>' +
        '<label class="ar-chk"><input type="checkbox" id="ar-notes" ' + (tree.cfg.notes ? 'checked' : '') + '> <span><b>' + esc(K('Mostrar las notas e historias del archivo a los niños', 'Show the file’s notes and stories to the kids', 'Mostrar las notas e historias del archivo a la familia', 'Show the file’s notes and stories to the family')) + '</b><small>' + esc(T('Apagado por defecto: las notas pueden decir cualquier cosa. Nunca se muestran las de personas vivas, salvo que muestres también sus nombres.', 'Off by default: notes can say anything. Notes about living people are never shown unless their full names are shown too.')) + '</small></span></label>' +
        '</section>';
      html += '<section class="ar-psec"><h3>' + esc(K('4. Quitar el árbol', '4. Remove the tree', '5. Quitar el árbol', '5. Remove the tree')) + '</h3><button class="ar-btn danger" data-act="removetree">' + esc(T('Borrar el árbol de este aparato y del servidor', 'Delete the tree from this device and the server')) + '</button></section>';
    }
    return html;
  }

  function importPreview() {
    var I = st.imp;
    if (!I) return '';
    if (I.error) return '<p class="ar-warn" role="alert">' + esc(I.error) + '</p>';
    if (I.saving) return '<p class="ar-preview" role="status">' + esc(T('Guardando el árbol…', 'Saving the tree…')) + '</p>';
    var s = I.parsed.stats, live = I.liveCount;
    var li = '<li>' + esc(T(s.individuals + ' personas y ' + s.families + ' familias', s.individuals + ' people and ' + s.families + ' families')) + '</li>' +
      '<li>' + esc(T('Versión GEDCOM ' + (I.parsed.version || '?') + (I.parsed.software ? ' · ' + I.parsed.software : ''), 'GEDCOM version ' + (I.parsed.version || '?') + (I.parsed.software ? ' · ' + I.parsed.software : ''))) + '</li>' +
      '<li>' + esc(T(live + ' parecen estar vivas (se protegen)', live + ' look to be living (protected)')) + '</li>' +
      (s.media ? '<li>' + esc(T(s.media + ' archivos de fotos o medios no se importan', s.media + ' photo or media records are not imported')) + '</li>' : '') +
      (I.parsed.warnings || []).slice(0, 5).map(function(w) { return '<li class="ar-warn">' + esc(w) + '</li>'; }).join('');
    var rep = I.report ? '<p>' + esc(T(I.report.added + ' nuevas, ' + I.report.updated + ' actualizadas, ' + I.report.unchanged + ' iguales, ' + I.report.removed + ' quitadas' + (I.report.kept ? ', ' + I.report.kept + ' conservadas' : '') + (I.report.manual ? ', ' + I.report.manual + ' agregadas a mano (se quedan)' : ''),
                                      I.report.added + ' new, ' + I.report.updated + ' updated, ' + I.report.unchanged + ' unchanged, ' + I.report.removed + ' removed' + (I.report.kept ? ', ' + I.report.kept + ' kept' : '') + (I.report.manual ? ', ' + I.report.manual + ' added by hand (they stay)' : ''))) + '</p>' : '';
    return '<div class="ar-preview"><b>' + esc(I.name) + '</b><ul>' + li + '</ul>' + rep +
      '<button class="ar-btn" data-act="doimport">' + esc(tree ? T('Actualizar el árbol', 'Update the tree') : T('Importar el árbol', 'Import the tree')) + '</button></div>';
  }

  function kidsRows() {
    var profiles = FAM ? (st.people || []).map(function(p) { return { name: p.name, key: p.id, avatar: p.name.charAt(0).toUpperCase(), email: p.email, treeId: typeof p.treeId === 'string' ? p.treeId : null }; })
      : typeof getProfiles === 'function' ? getProfiles() : [];
    if (!profiles.length) return '<p>' + esc(K('No hay perfiles de niños.', 'There are no kid profiles.', 'Todavía no ha entrado nadie.', 'Nobody has signed in yet.')) + '</p>';
    return profiles.map(function(p) {
      var key = p.key || p.name.toLowerCase().replace(/\s+/g, '_'), pid = tree.cfg.map[key], ok = pid && tree.P[pid] && !tree.P[pid].gone, v = ok ? VP(pid) : null;
      var q = st.pq[key] || '';
      // while the tree has no link of its own: the admin's email link, else the family roster's (the hub)
      var mailId = !pid && FAM ? emailLinkOf(p.email) : null, byMail = mailId || (!pid && FAM ? p.treeId : null), mv = inTree(byMail) ? VP(byMail) : null;
      var results = '';
      if (q) results = Store.search(tree, q, { cfg: { living: 1, notes: 0 }, living: livingSet, lang: dl(), limit: 8 }).map(function(r) { return personPick(key, r); }).join('');
      else if (!ok && !mv) results = suggestFor(p, key);
      return '<div class="ar-krow"><div class="ar-khead"><span class="ar-kav">' + esc(p.avatar || '🙂') + '</span><b>' + esc(p.name) + '</b></div>' +
        (v ? '<p class="ar-klinked">✔ ' + esc(v.name) + (v.years ? ' (' + esc(v.years) + ')' : '') + ' <button class="ar-link" data-act="unlink" data-key="' + esc(key) + '">' + esc(T('Quitar', 'Unlink')) + '</button></p>'
           : (pid ? '<p class="ar-warn">' + esc(T('La persona guardada ya no está en el árbol.', 'The saved person is no longer in the tree.')) + '</p>'
              : mv ? '<p class="ar-klinked">✉ ' + esc(mv.name) + (mv.years ? ' (' + esc(mv.years) + ')' : '') + ' · ' + esc(mailId ? T('por su correo', 'by their email') : T('por la lista de la familia', 'by the family list')) + '</p>'
              : '<p class="ar-kno">' + esc(T('Sin elegir todavía', 'Not chosen yet')) + '</p>')) +
        '<label class="ar-lbl" for="ar-kq-' + esc(key) + '">' + esc(T('Buscar en el árbol', 'Search the tree')) + '</label>' +
        '<input id="ar-kq-' + esc(key) + '" class="ar-kq" data-key="' + esc(key) + '" type="search" autocomplete="off" value="' + esc(q) + '" placeholder="' + esc(T('Nombre…', 'Name…')) + '">' +
        '<div class="ar-kres">' + results + '</div></div>';
    }).join('');
  }
  function personPick(key, r) {
    return '<button class="ar-kpick" data-act="link" data-key="' + esc(key) + '" data-id="' + esc(r.id) + '"><b>' + esc(r.name) + '</b><small>' + esc((r.years ? r.years + ' · ' : '') + (r.birthPlace || '')) + '</small></button>';
  }
  function suggestFor(p, key) {
    var first = Store.norm(p.name).split(' ')[0], out = [], id, v;
    for (id in tree.P) {
      if (tree.P[id].gone || !livingSet[id]) continue;
      v = VP(id);
      if (Store.norm(v.first) !== first) continue;
      if (!FAM && v.birthYear != null && nowYear() - v.birthYear > 25) continue;
      out.push(v);
      if (out.length >= 4) break;
    }
    if (!out.length) return '';
    return '<p class="ar-hint">' + esc(T('¿Es uno de estos?', 'Is it one of these?')) + '</p>' + out.map(function(r) { return personPick(key, r); }).join('');
  }

  function mountParents() {
    var f = $('#ar-file');
    if (f) f.addEventListener('change', onFile);
    var lv = $('#ar-live'), nt = $('#ar-notes');
    if (lv) lv.addEventListener('change', function() { tree.cfg.living = lv.checked ? 1 : 0; if (!tree.cfg.living) tree.cfg.notes = tree.cfg.notes; saveTree(); loadTreeKeep(); toast(T('Guardado', 'Saved')); });
    if (nt) nt.addEventListener('change', function() { tree.cfg.notes = nt.checked ? 1 : 0; saveTree(); loadTreeKeep(); toast(T('Guardado', 'Saved')); });
    $all('.ar-kq[data-key]').forEach(function(inp) {
      inp.addEventListener('input', function() {
        st.pq[inp.getAttribute('data-key')] = inp.value;
        var key = inp.getAttribute('data-key'), res = inp.parentNode.querySelector('.ar-kres');
        var q = inp.value;
        res.innerHTML = q ? Store.search(tree, q, { cfg: { living: 1, notes: 0 }, living: livingSet, lang: dl(), limit: 8 }).map(function(r) { return personPick(key, r); }).join('') : '';
      });
    });
  }
  function loadTreeKeep() { vcache = {}; ccache = {}; livingSet = Store.livingSet(tree, nowYear()); }

  function onFile(ev) {
    var f = ev.target.files && ev.target.files[0];
    if (!f) return;
    if (f.size > 80 * 1024 * 1024) { st.imp = { error: T('El archivo es demasiado grande (más de 80 MB).', 'The file is too large (over 80 MB).') }; render(); return; }
    readFile(f, function(buf, err) {
      if (err) { st.imp = { error: T('No se pudo leer el archivo.', 'The file could not be read.') }; render(); return; }
      var parsed;
      try { parsed = G.parse(G.decode(buf)); }
      catch (e) { st.imp = { error: T('Este archivo no parece un GEDCOM.', 'This does not look like a GEDCOM file.') }; render(); return; }
      if (!parsed.stats || !parsed.stats.individuals) { st.imp = { error: T('No se encontraron personas en el archivo. ¿Es un archivo GEDCOM?', 'No people were found in this file. Is it a GEDCOM file?') }; render(); return; }
      var tmp = Store.merge(tree, parsed, { file: f.name });
      if (tmp.error) { st.imp = { error: T('El árbol es demasiado grande para guardarlo (' + Math.round(tmp.size / 1048576) + ' MB incluso reducido).', 'The tree is too big to save (' + Math.round(tmp.size / 1048576) + ' MB even when trimmed).') }; render(); return; }
      var tmpLive = Store.livingSet(tmp.store, nowYear());
      st.imp = { name: f.name, parsed: parsed, report: tree ? tmp.report : null, liveCount: Object.keys(tmpLive).length };
      render();
    });
  }
  function readFile(f, cb) {
    if (f.arrayBuffer) { f.arrayBuffer().then(function(b) { cb(b); }, function(e) { cb(null, e); }); return; }
    var r = new FileReader();
    r.onload = function() { cb(r.result); }; r.onerror = function() { cb(null, r.error); };
    r.readAsArrayBuffer(f);
  }

  function doImport() {
    var I = st.imp; if (!I || !I.parsed) return;
    var res = Store.merge(tree, I.parsed, { file: I.name });
    if (res.error) { toast(T('El árbol es demasiado grande.', 'The tree is too big.')); return; }
    var prev = tree;
    tree = res.store;
    if (prev && prev.cfg) tree.cfg = prev.cfg;
    st.imp = { name: I.name, parsed: I.parsed, report: res.report, liveCount: I.liveCount, saving: true };
    render();
    saveTree().then(function(ok) {
      if (!ok) { tree = prev; st.imp = null; render(); toast(T('No hay espacio en este aparato para guardar el árbol.', 'There is not enough space on this device to save the tree.')); return; }
      applyTree(tree);
      st.imp = null;
      toast(T('Árbol guardado: ' + res.report.added + ' nuevas, ' + res.report.updated + ' actualizadas.', 'Tree saved: ' + res.report.added + ' new, ' + res.report.updated + ' updated.'));
      log('Family tree imported');
      render();
    });
  }

  // ---------------------------------------------------------------
  // Clicks
  // ---------------------------------------------------------------
  function onClick(ev) {
    var el = ev.target.closest ? ev.target.closest('[data-act]') : null;
    if (!el || !root.contains(el)) return;
    if (panMoved && el.classList.contains('ar-pcard')) { panMoved = false; return; }
    var act = el.getAttribute('data-act'), id = el.getAttribute('data-id');
    switch (act) {
      case 'back': back(); break;
      case 'open': {
        var to = el.getAttribute('data-to');
        if (to === 'quiz') st.q = null;
        if (to === 'related') st.rel = { a: meId(), b: null, pick: 'b', text: '' };
        if (to === 'map') st.map = { gen: 0, sel: null };
        if (to === 'tree') { st.depth = 0; st.root = null; }
        go(to);
        break;
      }
      case 'person': go('person', { pid: id }); { var v = V(id); if (v && isLittle() && typeof ZsSpeak !== 'undefined' && ZsSpeak.little && ZsSpeak.little()) say(v.name); } break;
      case 'treefrom': st.depth = 0; st.root = id; go('tree'); break;
      case 'zoom': if (pan) pan.zoom(parseFloat(el.getAttribute('data-f'))); break;
      case 'fit': if (pan) pan.fit(); break;
      case 'depth': st.depth = parseInt(el.getAttribute('data-n'), 10); render(); break;
      case 'tmode': st.tm = el.getAttribute('data-m') === 'rel' ? 'rel' : 'anc'; saveTv(); render(); break;
      case 'tlev': st.tl = parseInt(el.getAttribute('data-n'), 10); st.ts = 0; st.tg = 0; saveTv(); render(); break;
      case 'tside': st.ts = parseInt(el.getAttribute('data-n'), 10); saveTv(); render(); break;
      case 'tgen': st.tg = parseInt(el.getAttribute('data-n'), 10); saveTv(); render(); break;
      case 'relwith': st.rel = { a: meId(), b: id, pick: null, text: '' }; data.rel++; saveData(); go('related'); break;
      case 'pick': st.rel.pick = el.getAttribute('data-who'); st.rel.text = ''; render(); break;
      case 'choose': {
        st.rel[st.rel.pick] = id; st.rel.pick = null; st.rel.text = '';
        if (st.rel.b) { data.rel++; saveData(); }
        render(); break;
      }
      case 'mapgen': st.map.gen = parseInt(el.getAttribute('data-n'), 10); st.map.sel = null; render(); break;
      case 'mapsel': { var c = el.getAttribute('data-code'); st.map.sel = st.map.sel === c ? null : c; render(); break; }
      case 'qstart': startQuiz(el.getAttribute('data-kind')); break;
      case 'qpick': pickAnswer(parseInt(el.getAttribute('data-i'), 10)); break;
      case 'qnext': nextQ(); break;
      case 'qexit': st.q = null; render(); break;
      case 'parent': askParent(function() { st.imp = null; go('parents'); }); break;
      case 'link': tree.cfg.map[el.getAttribute('data-key')] = id; st.pq[el.getAttribute('data-key')] = ''; saveTree(); render(); toast(T('Guardado', 'Saved')); break;
      case 'unlink': delete tree.cfg.map[el.getAttribute('data-key')]; saveTree(); render(); break;
      case 'doimport': doImport(); break;
      case 'lpick': {
        var lm = famEmail(st.lnk && st.lnk.email);
        if (!lm) { toast(T('Escribe primero un correo válido.', 'Type a valid email first.')); var me1 = $('#ar-lmail'); if (me1) me1.focus(); break; }
        if (!inTree(id) || !famAdmin()) break;
        putLink(lm, id).then(function(ok) {
          if (!ok) return;
          st.lnk = { email: '', q: '' };
          render(); toast(T('Guardado', 'Saved'));
        });
        break;
      }
      case 'lunlink': {
        var um = el.getAttribute('data-email');
        if (um && famAdmin()) putLink(um, null).then(function(ok) { if (ok) render(); });
        break;
      }
      case 'fileview': st.fview = el.getAttribute('data-fid'); render(); if (typeof window.zsSeen === 'function') window.zsSeen('arbol', 'foto', st.pid); break;
      case 'linkadd': addLink(st.pid); break;
      case 'linkdel': removeLink(st.pid, el.getAttribute('data-u')); break;
      case 'fileclose': st.fview = null; render(); break;
      case 'facepick': st.crop = { pid: st.pid, fid: el.getAttribute('data-fid'), x: 0.5, y: 0.35, z: 2 }; render(); break;
      case 'cropcancel': st.crop = null; render(); break;
      case 'cropsave': saveFace(); break;
      case 'facedel': removeFace(st.pid); break;
      case 'parentdone': parentOk = false; st.fup = null; st.fview = null; render(); break;
      case 'fileunlock': askParent(function() { st.fup = null; render(); }); break;
      case 'fileadd': if (FAM && user) { st.fup = {}; render(); } break;
      case 'fileaddclose': st.fup = null; st.lnk = null; render(); break;
      case 'linkme':
        if (FAM && user && tree && tree.P[id] && !meId()) {
          tree.cfg.map[kidKey] = id; st.meq = '';
          saveTree().then(function() { render(); toast(T('¡Listo! El árbol empieza en ti.', 'Done! The tree starts from you.')); });
        }
        break;
      case 'filedel': deleteFile(st.pid, el.getAttribute('data-fid')); break;
      case 'vplay': playVoice(notePid(el), el.getAttribute('data-vid')); break;
      case 'vdel': deleteVoice(notePid(el), el.getAttribute('data-vid')); break;
      case 'vrec': openRecorder(id || st.pid); break;
      case 'vrecfor': go('person', { pid: id }); openRecorder(id); break;
      case 'vprompt': if (st.rec) { st.rec.q = parseInt(el.getAttribute('data-i'), 10); st.rec.title = null; render(); } break;
      case 'vstart': startRecording(); break;
      case 'vstop': stopRecording(); break;
      case 'vsave': saveRecording(); break;
      case 'vredo': redoRecording(); break;
      case 'vcancel': cancelRecording(); break;
      case 'vpreview': previewTake(); break;
      case 'removetree':
        if (typeof ZsDialog === 'undefined') break;
        ZsDialog.confirm({ title: T('¿Borrar el árbol?', 'Delete the tree?'), message: T('Se borra de este aparato y del servidor de la familia. Se puede volver a importar el archivo.', 'It is deleted from this device and the family server. You can import the file again.'), confirmLabel: T('Borrar', 'Delete') }).then(function(yes) {
          if (!yes) return;
          removeTree();
        });
        break;
    }
  }

  function removeTree() {
    // the server has no delete for household items: an "empty" manifest replaces the tree there
    var ts = Date.now();
    ArbolDB.clear().then(function() {
      treeTs = 0;
      push(null, ts).catch(function() {});
      applyTree(null);
      render();
      toast(T('Árbol borrado.', 'Tree deleted.'));
    });
  }

  function onKey(ev) {
    if (ev.key === 'Escape' && st.rec) { ev.preventDefault(); cancelRecording(); return; }
    if ((ev.key === 'Enter' || ev.key === ' ') && ev.target && ev.target.classList && (ev.target.classList.contains('ar-pcard') || ev.target.classList.contains('ar-dot'))) {
      ev.preventDefault(); ev.target.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    }
  }
  function onInput(ev) {
    if (ev.target && (ev.target.id === 'ar-lmail' || ev.target.id === 'ar-lq')) {
      var L = st.lnk || (st.lnk = { email: '', q: '' });
      if (ev.target.id === 'ar-lmail') L.email = ev.target.value;
      else { L.q = ev.target.value; var lr = $('#ar-lres'); if (lr) lr.innerHTML = linkResults(); }
      return;
    }
    if (ev.target && ev.target.id === 'ar-meq') {
      st.meq = ev.target.value;
      var box = $('#ar-meres'); if (box) box.innerHTML = meResults();
      return;
    }
    if (ev.target && ev.target.id === 'ar-q') {
      st.rel.text = ev.target.value;
      var pos = ev.target.selectionStart;
      render();
      var inp = $('#ar-q'); if (inp) { inp.focus(); try { inp.setSelectionRange(pos, pos); } catch (e) {} }
    }
  }

  // ---------------------------------------------------------------
  // Start
  // ---------------------------------------------------------------
  function init() {
    root = document.getElementById('ar-wrap');
    if (!root) return;
    user = typeof getActiveUser === 'function' ? getActiveUser() : null;
    if (user) {
      age = Number(user.age) || 8;
      tier = typeof getAgeTier === 'function' ? getAgeTier(age) : 'intermediate';
      kidKey = typeof zsUserKey === 'function' ? zsUserKey(user) : user.name.toLowerCase().replace(/\s+/g, '_');
      data = loadData();
      if (data.tv) { st.tm = data.tv.m; st.tl = data.tv.l; st.ts = data.tv.s; st.tg = data.tv.g; }
    }
    root.addEventListener('click', onClick);
    root.addEventListener('keydown', onKey);
    root.addEventListener('input', onInput);
    root.addEventListener('change', function(ev) {
      var t = ev.target;
      if (!t || !tree || st.view !== 'person') return;
      // on the family site everyone may add files; the rest is for the 🔒 area
      if (t.id === 'ar-fup') { if (parentOk || (FAM && user)) uploadFiles(st.pid, t.files); return; }
      if (!parentOk) return;
      if (t.classList && t.classList.contains('ar-vkids')) {
        var ve = voiceEntry(st.pid, t.getAttribute('data-vid'));
        if (ve) {
          var raw = (tree.P[st.pid].a.voice || []).filter(function(x) { return x.id === ve.id; })[0];
          if (raw) { raw.kids = t.checked ? 1 : 0; saveTree(); toast(T('Guardado', 'Saved')); }
        }
      }
      else if (t.classList && t.classList.contains('ar-fkids')) {
        var f = Files.list(tree, st.pid).filter(function(x) { return x.id === t.getAttribute('data-fid'); })[0];
        if (f) {
          f.kids = t.checked ? 1 : 0;
          var pf = tree.P[st.pid].a && tree.P[st.pid].a.face;
          if (pf && pf.src === f.id) pf.kids = f.kids;      // the face is as visible as its photo
          saveTree(); toast(T('Guardado', 'Saved'));
        }
      }
    });
    window.addEventListener('pagehide', function() { stopSpeech(); if (recorder) { recorder.cancel(); recorder = null; } Voice.Player.forget(); });
    window.addEventListener('zs:household-synced', function() { if (ready) syncTree(); });
    render();
    loadRecuerdos();
    loadTree().then(function() {
      // ?person=<id>: opened from another app (the ancestors lane of Línea del Tiempo, the family
      // mission of Misiones de Mapa); home stays one tap back
      var pm = /[?&]person=([^&#]+)/.exec(location.search), pid = null;
      try { pid = pm ? decodeURIComponent(pm[1]) : null; } catch (e) { pid = null; }
      if (pid && user && tree && tree.P[pid] && !tree.P[pid].gone && meId()) { st.hist = [snap()]; st.view = 'person'; st.pid = pid; }
      render();
      syncTree();
      if (/[?&]parent=1/.test(location.search)) { askParent(function() { st.view = 'parents'; render(); }); }
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();

  return {
    state: function() { return { view: st.view, pid: st.pid, tier: tier, me: tree ? meId() : null, depth: st.depth, tree: { m: st.tm || 'anc', l: st.tl || 0, s: st.ts | 0, g: st.tg | 0 }, quiz: st.q ? { kind: st.q.kind, i: st.q.i, score: st.q.score, list: st.q.list } : null }; },
    data: function() { return data; },
    reload: function() { return loadTree().then(function() { render(); }); },
    tree: function() { return tree; },
    sync: function() { return syncTree(); },
    _V: V
  };
})();
