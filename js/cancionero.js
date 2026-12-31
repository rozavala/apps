/* ================================================================
   CANCIONERO — the family's songs and poems (js/cancionero.js)

   zavalaguzman.com/cancionero.html, a catalog app of the family site (an
   admin turns it on in the hub's settings). The server keeps and checks
   everything (vps/family-songs.js); the music is js/cancionero-engine.js
   (ChordPro, chords, voicings, ABC), the same on both sides; the pictures
   are js/cancionero-art.js and the household's guitar chord boxes
   (GJArt.chordBox, js/guitar-jam-art.js); the sound is the household's
   guitar synth (GJAudio, js/guitar-jam-audio.js) and piano
   (OidoAudio, js/oido-audio.js). Nothing is fetched from elsewhere.

   Pages (the address keeps them, so Back works):
     #/              the list: search, songs or poems, occasions; "Imprimir
                     el cancionero" prints them all as a booklet
     #/s/<id>        a song: lyrics with chords above the syllables (or the
                     lyrics alone), transpose / capo / sharps or flats /
                     English or Spanish chord names (kept per person on this
                     device), the chords' guitar boxes and piano keys (tap to
                     hear), "Tocar acordes" at a tempo (strum 4/4, tango 2/4
                     marcato, vals 3/4; a song tagged tango or vals starts in
                     its rhythm), the melody on a staff, recordings,
                     "Modo atril" (big type, slow auto-scroll), print. A poem
                     is read aloud line by line by the device's voice
                     ("Leer en voz alta", speechSynthesis). While chords play
                     or a poem is read, a bar at the bottom pauses, goes on
                     and stops; the page follows the lyrics until the reader
                     scrolls by hand ("Seguir la letra" brings it back). An
                     iPhone in silent mode still plays (audioSession
                     "playback", or a silent <audio> on older iOS).
     #/s/<id>/g/<recording id>   a song at one of its recordings (Recuerdos
                     links a dated recording here: scrolled to and lit)
     #/s/<id>/editar, #/nueva   the editor, with a live preview
   A recording may say when and where it was recorded (a year, a month or
   a day, and a place): set when it is uploaded, or with "Editar" on it
   (who added it, or an admin). A dated recording is also a memory in
   Recuerdos (vps/family-recuerdos.js).
   A song may link to its Google Photos album ("Ver fotos en Google Fotos",
   a new tab); the link is checked and cleaned as in Álbumes
   (js/albumes-engine.js normalizeUrl, the same on the server).
   Spanish first, English with one tap (saved with the person). Light,
   phone first. Everything from the server or a person is drawn through
   esc().
   ================================================================ */
(function () {
  'use strict';

  var root = document.getElementById('cn-root');
  if (!root) return;
  var E = window.CancioneroEngine, A = window.CancioneroArt;
  var GA = typeof GJAudio !== 'undefined' ? GJAudio : null;            // guitar (js/guitar-jam-audio.js)
  var PA = typeof OidoAudio !== 'undefined' ? OidoAudio : null;         // piano (js/oido-audio.js)
  var GART = typeof GJArt !== 'undefined' ? GJArt : null;               // chord boxes (js/guitar-jam-art.js)
  var AL = window.AlbumesEngine || null;                                 // Google Photos links (js/albumes-engine.js)
  var PHOTO_ICON = '<svg class="cn-ico" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="8.5" cy="10" r="1.6"/><path d="M21 16l-5-5-8 8"/></svg>';
  function albumError(code) {
    return code === 'host' ? T('Solo enlaces de Google Fotos (photos.app.goo.gl o photos.google.com).', 'Only Google Photos links (photos.app.goo.gl or photos.google.com).')
      : code === 'key' ? T('A ese enlace le falta su clave (key=…). Copia otra vez el enlace con Compartir → Copiar enlace.', 'That link is missing its key (key=…). Copy the link again with Share → Copy link.')
      : code === 'scheme' ? T('El enlace del álbum tiene que empezar con https://', 'The album link must start with https://')
      : T('El enlace del álbum no es de un álbum de Google Fotos. Abre el álbum y usa Compartir → Copiar enlace.', 'The album link is not a Google Photos album. Open the album and use Share → Copy link.');
  }

  var MAX_UPLOAD = 95 * 1024 * 1024;
  var TAGS = ['cumpleaños', 'navidad', 'sobremesa', 'misa', 'asado', 'cuna', 'tango', 'vals', 'cueca', 'folclore', 'villancico', 'infantil'];

  var S = {
    me: null, list: null, admin: false, people: [], err: null, loading: true,
    route: { page: 'list' }, q: '', kind: 'all', tag: '',
    song: null, parsed: null, abc: null, msg: null, busy: false, confirm: null,
    form: null, hist: null, deleted: null,
    play: null, mel: null, atril: null, up: null, recEdit: null
  };

  // ---------------------------------------------------------------
  // Words
  // ---------------------------------------------------------------
  function lang() { return (S.me && S.me.lang) || 'es'; }
  function T(es, en) { var l = lang(); return l === 'en' ? en : l === 'both' ? es + ' · ' + en : es; }
  function esc(s) { return typeof escHtml === 'function' ? escHtml(s == null ? '' : s) : String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }
  var MON = [['ene', 'Jan'], ['feb', 'Feb'], ['mar', 'Mar'], ['abr', 'Apr'], ['may', 'May'], ['jun', 'Jun'], ['jul', 'Jul'], ['ago', 'Aug'], ['sep', 'Sep'], ['oct', 'Oct'], ['nov', 'Nov'], ['dic', 'Dec']];
  function when(iso) {
    var d = iso ? new Date(iso) : null;
    if (!d || isNaN(d)) return '';
    var m = MON[d.getMonth()];
    return T(d.getDate() + ' ' + m[0] + ' ' + d.getFullYear(), m[1] + ' ' + d.getDate() + ', ' + d.getFullYear());
  }
  function stamp(iso) {
    var d = iso ? new Date(iso) : null;
    if (!d || isNaN(d)) return '';
    var hh = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    return when(iso) + ' ' + hh;
  }
  function kindName(k) { return k === 'poema' ? T('Poema', 'Poem') : T('Canción', 'Song'); }
  function personName(p) { return p ? p.name + (p.nick ? ' «' + p.nick + '»' : '') : ''; }
  function mb(n) { return (Math.round(n / 104857.6) / 10) + ' MB'; }
  var MONTHS = [['enero', 'January'], ['febrero', 'February'], ['marzo', 'March'], ['abril', 'April'], ['mayo', 'May'], ['junio', 'June'], ['julio', 'July'], ['agosto', 'August'], ['septiembre', 'September'], ['octubre', 'October'], ['noviembre', 'November'], ['diciembre', 'December']];
  // a recording's date: 'YYYY', 'YYYY-MM' or 'YYYY-MM-DD' -> "4 ene 1994" / "enero de 1994" / "1994"
  function recDate(s) {
    var m = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/.exec(String(s || ''));
    if (!m) return '';
    if (m[3]) { var k = MON[+m[2] - 1]; return T(+m[3] + ' ' + k[0] + ' ' + m[1], k[1] + ' ' + (+m[3]) + ', ' + m[1]); }
    if (m[2]) { var n = MONTHS[+m[2] - 1]; return T(n[0] + ' de ' + m[1], n[1] + ' ' + m[1]); }
    return m[1];
  }
  // the year, month and day fields of a recording's date (pre: an id prefix; v: the date now)
  function dateFields(pre, v) {
    var m = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/.exec(String(v || '')) || [];
    var mo = m[2] ? +m[2] : 0, dd = m[3] ? +m[3] : 0, i, h;
    h = '<fieldset class="cn-date"><legend class="cn-lbl">' + esc(T('Cuándo se grabó (opcional)', 'When it was recorded (optional)')) + '</legend>' +
      '<label><span>' + esc(T('Año', 'Year')) + '</span><input id="' + pre + '-y" class="fam-input" type="text" inputmode="numeric" maxlength="4" autocomplete="off" value="' + esc(m[1] || '') + '" placeholder="1994"></label>' +
      '<label><span>' + esc(T('Mes', 'Month')) + '</span><select id="' + pre + '-m" class="fam-input"><option value="">—</option>';
    for (i = 1; i <= 12; i++) h += '<option value="' + i + '"' + (i === mo ? ' selected' : '') + '>' + esc(T(MONTHS[i - 1][0], MONTHS[i - 1][1])) + '</option>';
    h += '</select></label><label><span>' + esc(T('Día', 'Day')) + '</span><select id="' + pre + '-d" class="fam-input"><option value="">—</option>';
    for (i = 1; i <= 31; i++) h += '<option value="' + i + '"' + (i === dd ? ' selected' : '') + '>' + i + '</option>';
    return h + '</select></label></fieldset>';
  }
  // what the date fields say: { date } ('' for none) or { error }
  function readDate(pre) {
    var y = document.getElementById(pre + '-y'), mo = document.getElementById(pre + '-m'), d = document.getElementById(pre + '-d');
    var yv = y ? String(y.value).trim() : '', mv = mo ? mo.value : '', dv = d ? d.value : '';
    if (!yv) return (mv || dv) ? { error: T('Falta el año de la grabación.', 'The recording\'s year is missing.') } : { date: '' };
    if (!/^\d{4}$/.test(yv)) return { error: T('El año va con cuatro cifras, por ejemplo 1994.', 'The year has four digits, for example 1994.') };
    if (dv && !mv) return { error: T('Con el día, elige también el mes.', 'With a day, pick the month too.') };
    var out = yv + (mv ? '-' + (mv.length < 2 ? '0' : '') + mv : '') + (dv ? '-' + (dv.length < 2 ? '0' : '') + dv : '');
    if (dv) { var t = new Date(Date.UTC(+yv, +mv - 1, +dv)); if (t.getUTCDate() !== +dv) return { error: T('Ese día no existe en ese mes.', 'That day is not in that month.') }; }
    return { date: out };
  }

  function api(method, url, body) {
    var o = { method: method, credentials: 'same-origin', headers: {} };
    if (body !== undefined) { o.headers['Content-Type'] = 'application/json'; o.body = JSON.stringify(body); }
    return fetch(url, o).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (d) {
        if (!res.ok) { var e = new Error((d && d.error) || ('http ' + res.status)); e.status = res.status; e.body = d; throw e; }
        return d;
      });
    });
  }
  var BASE = '/api/family/cancionero';
  function errText(e) {
    if (e && e.status === 403) return T('No tienes permiso para eso.', 'You are not allowed to do that.');
    if (e && e.status === 409) return T('Alguien más cambió esta canción mientras la editabas. Tu versión sigue aquí: cópiala si la necesitas y abre la nueva.', 'Someone else changed this song while you were editing it. Your version is still here: copy it if you need it, and open the new one.');
    if (e && e.status === 413) return T('El archivo es demasiado grande (máximo 95 MB).', 'The file is too large (95 MB at most).');
    if (e && e.status === 415) return T('Ese archivo no es un audio o video que se pueda guardar (MP3, M4A, Ogg, WebM, WAV, MP4, MOV).', 'That file is not audio or video that can be kept (MP3, M4A, Ogg, WebM, WAV, MP4, MOV).');
    return T('No se pudo: ', 'It did not work: ') + ((e && e.message) || '');
  }

  // ---------------------------------------------------------------
  // What this reader chose, on this device (per person)
  // ---------------------------------------------------------------
  var PREF_KEY = null;
  var P = { songs: {}, acc: 'auto', notation: 'auto', inst: 'guitar', mode: 'chords', size: 24, speed: 22, pattern: 'rasgueo', bars: 1, names: false, rate: 0.9 };
  function loadPrefs() {
    try {
      var raw = localStorage.getItem(PREF_KEY);
      var d = raw ? JSON.parse(raw) : null;
      if (d && typeof d === 'object') {
        if (d.songs && typeof d.songs === 'object') P.songs = d.songs;
        if (['auto', 'sharp', 'flat'].indexOf(d.acc) >= 0) P.acc = d.acc;
        if (['auto', 'en', 'latin'].indexOf(d.notation) >= 0) P.notation = d.notation;
        if (['guitar', 'piano'].indexOf(d.inst) >= 0) P.inst = d.inst;
        if (['chords', 'lyrics'].indexOf(d.mode) >= 0) P.mode = d.mode;
        if (d.size >= 16 && d.size <= 56) P.size = d.size;
        if (d.speed >= 4 && d.speed <= 120) P.speed = d.speed;
        if (['rasgueo', 'tango', 'vals'].indexOf(d.pattern) >= 0) P.pattern = d.pattern;
        if ([1, 2, 4].indexOf(d.bars) >= 0) P.bars = d.bars;
        P.names = !!d.names;
        if (d.rate === 0.75 || d.rate === 0.9) P.rate = d.rate;
      }
    } catch (e) {}
  }
  function savePrefs() { try { localStorage.setItem(PREF_KEY, JSON.stringify(P)); } catch (e) {} }
  function sp() {
    var id = S.song && S.song.id;
    var o = id && P.songs[id] || {};
    return { t: o.t | 0, capo: o.capo | 0, bpm: o.bpm | 0, pat: PATTERNS[o.pat] ? o.pat : '' };
  }
  // The rhythm: the one picked for this song, else what its tags say (a tango, a waltz), else the last one picked.
  function patFor() {
    var p = sp().pat;
    if (p) return p;
    var tags = S.song ? S.song.tags.map(E.fold) : [];
    if (tags.indexOf('tango') >= 0) return 'tango';
    if (tags.indexOf('vals') >= 0) return 'vals';
    return P.pattern;
  }
  function setSp(k, v) {
    var id = S.song.id, o = P.songs[id] || {};
    o[k] = v;
    if (!o.t && !o.capo && !o.bpm && !o.pat) delete P.songs[id]; else P.songs[id] = o;
    savePrefs();
  }

  // ---------------------------------------------------------------
  // Chords as this reader sees them
  // ---------------------------------------------------------------
  function shift(ch, n) { return Object.assign({}, ch, { root: E.mod12(ch.root + n), bass: ch.bass === null || ch.bass === undefined ? null : E.mod12(ch.bass + n) }); }
  function keyOf() { return S.parsed ? E.songKey(S.parsed) : null; }
  function flatAt(n) { var k = keyOf(); return k ? E.flatKey(shift(k, n)) : false; }
  // the name over the lyrics: the shape the guitar plays (with the capo), as the reader likes it
  function shown(text) {
    var ch = E.parseChord(text);
    if (!ch) return text;
    var p = sp(), n = p.t - p.capo;
    if (!n && P.acc === 'auto' && P.notation === 'auto') return text;
    return E.chordName(ch, { t: n, acc: P.acc, notation: P.notation, flatKey: flatAt(n) });
  }
  // the chord that sounds (the piano's, and the "suena" line)
  function sounding(text) {
    var ch = E.parseChord(text);
    if (!ch) return text;
    var p = sp();
    if (!p.t && P.acc === 'auto' && P.notation === 'auto') return text;
    return E.chordName(ch, { t: p.t, acc: P.acc, notation: P.notation, flatKey: flatAt(p.t) });
  }
  function keyName(n) {
    var k = keyOf();
    return k ? E.chordName(k, { t: n, acc: P.acc, notation: P.notation, flatKey: flatAt(n) }) : '';
  }

  // ---------------------------------------------------------------
  // Sound
  // ---------------------------------------------------------------
  function unlock() {
    // an iPhone in silent mode mutes web sound but not videos: ask for "playback" like a music app
    try { if (navigator.audioSession && navigator.audioSession.type !== 'playback') navigator.audioSession.type = 'playback'; } catch (e) {}
    try { if (GA) GA.unlock(); } catch (e) {} try { if (PA) PA.unlock(); } catch (e) {}
  }
  // Older iPhones (before iOS 17) have no audioSession: a silent sound playing in an <audio>
  // element does the same while the chords play.
  var hush = null;
  function silentSession(on) {
    if (navigator.audioSession) return;
    if (!/iP(hone|ad|od)|Macintosh/.test(navigator.userAgent || '') || !('ontouchend' in document)) return;
    try {
      if (!hush && on) {
        var n = 8000, b = new ArrayBuffer(44 + n * 2), d = new DataView(b), w = function (o, t) { for (var i = 0; i < t.length; i++) d.setUint8(o + i, t.charCodeAt(i)); };
        w(0, 'RIFF'); d.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true);
        d.setUint32(24, 8000, true); d.setUint32(28, 16000, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); w(36, 'data'); d.setUint32(40, n * 2, true);
        hush = new Audio(URL.createObjectURL(new Blob([b], { type: 'audio/wav' })));
        hush.loop = true; hush.setAttribute('playsinline', '');
      }
      if (hush) { if (on) { var pr = hush.play(); if (pr && pr.catch) pr.catch(function () {}); } else hush.pause(); }
    } catch (e) {}
  }
  function shapeFor(text) {
    var ch = E.parseChord(text);
    if (!ch) return null;
    var p = sp();
    return E.guitarShape(shift(ch, p.t - p.capo));
  }
  function voicingFor(text) {
    var ch = E.parseChord(text);
    return ch ? E.pianoVoicing(shift(ch, sp().t)) : null;
  }
  function hear(text, inst) {
    unlock();
    inst = inst || P.inst;
    if (inst === 'guitar' && GA) {
      var sh = shapeFor(text);
      if (sh) GA.strum(sh.frets.map(function (f) { return f < 0 ? -1 : f + sp().capo; }), { dir: 'down', spread: 0.028 });
    } else if (PA) {
      var v = voicingFor(text);
      if (v) PA.chord(v.lh.concat(v.rh), { dur: 1.8, vel: 0.8 });
    }
  }

  // Patterns: per bar, [beat, what, loudness]. what: 'D' down strum, 'U' up strum, 'B' the bass note,
  // 'H' the treble strings (or the right hand). Marcato strokes are short.
  var PATTERNS = {
    rasgueo: { beats: 4, bpm: 92, es: 'Rasgueo 4/4', en: 'Strum 4/4', ev: [[0, 'D', 0.95], [1, 'D', 0.7], [1.5, 'U', 0.55], [2.5, 'U', 0.55], [3, 'D', 0.7], [3.5, 'U', 0.55]] },
    tango: { beats: 2, bpm: 64, es: 'Tango 2/4 (marcato)', en: 'Tango 2/4 (marcato)', short: true, ev: [[0, 'B', 1], [0, 'D', 1], [0.5, 'D', 0.55], [1, 'D', 0.9], [1.5, 'D', 0.55]] },
    vals: { beats: 3, bpm: 132, es: 'Vals 3/4', en: 'Waltz 3/4', ev: [[0, 'B', 1], [1, 'H', 0.6], [2, 'H', 0.6]] }
  };
  function stroke(inst, text, what, when, vel, short, beat) {
    if (inst === 'guitar') {
      var sh = shapeFor(text);
      if (!sh) return;
      var capo = sp().capo;
      var fr = sh.frets.map(function (f) { return f < 0 ? -1 : f + capo; });
      if (what === 'B') {
        var low = fr.findIndex(function (f) { return f >= 0; });
        if (low >= 0) GA.pluck(low, fr[low], { when: when, vel: vel });
        return;
      }
      if (what === 'H') fr = fr.map(function (f, s) { var lowS = sh.frets.findIndex(function (x) { return x >= 0; }); return s <= lowS ? -1 : f; });
      GA.strum(fr, { dir: what === 'U' ? 'up' : 'down', when: when, vel: vel, spread: what === 'D' ? 0.016 : 0.012 });
      if (short) GA.mute(when + Math.min(0.16, beat * 0.3));
    } else {
      var v = voicingFor(text);
      if (!v) return;
      var dur = short ? Math.min(0.2, beat * 0.4) : what === 'U' ? beat * 0.45 : beat * 0.9;
      var notes = what === 'B' ? v.lh : what === 'H' || what === 'U' ? v.rh : v.rh.concat(what === 'D' && vel > 0.8 ? v.lh : []);
      notes.forEach(function (m) { PA.piano(m, when, dur, vel * 0.75); });
    }
  }
  function playingAt() { var st = S.play; return st ? Math.max(0, st.paused ? st.i : st.cur) : -1; }
  function playStart(from) {
    if (!S.parsed || !S.parsed.sequence.length) return;
    readStop();
    unlock();
    var inst = P.inst === 'guitar' && GA ? 'guitar' : PA ? 'piano' : null;
    if (!inst) return;
    var pat = PATTERNS[patFor()], bpm = playBpm(), beat = 60 / bpm;
    var clock = inst === 'guitar' ? GA : PA;
    if (inst === 'guitar') GA.init(); else PA.ensure();
    silentSession(true);
    var seq = S.parsed.sequence.slice();
    var t0 = clock.now() + 0.15;
    // a bar of clicks to count in
    for (var c = 0; c < pat.beats; c++) {
      if (inst === 'guitar') GA.click(t0 + c * beat, c === 0); else PA.block(t0 + c * beat, c === 0);
    }
    var i0 = from > 0 && from < seq.length ? from : 0;
    var st = { inst: inst, seq: seq, i: i0, bar: 0, next: t0 + pat.beats * beat, beat: beat, pat: pat, timers: [], clock: clock, on: true, paused: false, cur: -1 };
    S.play = st; S.follow = true;
    schedule(st);
    renderPlayer(); renderDock();
  }
  function schedule(st) {
    var seq = st.seq, pat = st.pat, beat = st.beat, clock = st.clock, inst = st.inst;
    function tick() {
      if (S.play !== st || !st.on) return;
      var now = clock.now();
      while (st.i < seq.length && st.next < now + 0.35) {
        var at = st.next, text = seq[st.i], idx = st.i;
        pat.ev.forEach(function (e) { stroke(inst, text, e[1], at + e[0] * beat, e[2], pat.short, beat); });
        (function (k, t) {
          st.timers.push(setTimeout(function () { if (S.play === st && st.on) { st.cur = k; showPlaying(); } }, Math.max(0, (t - clock.now()) * 1000)));
        })(idx, at);
        st.next += pat.beats * beat;
        st.bar++;
        if (st.bar >= P.bars) { st.bar = 0; st.i++; }
      }
      if (st.i >= seq.length) {
        st.timers.push(setTimeout(function () { if (S.play === st && st.on) playStop(); }, Math.max(0, (st.next - clock.now()) * 1000)));
        return;
      }
      st.timer = setTimeout(tick, 60);
    }
    tick();
  }
  function hushNow(st) {
    clearTimeout(st.timer);
    st.timers.forEach(clearTimeout);
    st.timers = [];
    try { if (st.inst === 'guitar') { GA.cancelScheduled(); GA.mute(); } else PA.stop(); } catch (e) {}
  }
  // Pause: the sound stops; "Seguir" goes on from the chord that was playing.
  function playPause() {
    var st = S.play;
    if (!st || st.paused) return;
    st.on = false; st.paused = true;
    hushNow(st);
    st.i = Math.max(0, st.cur); st.bar = 0;
    silentSession(false);
    renderPlayer(); renderDock();
  }
  function playResume() {
    var st = S.play;
    if (!st || !st.paused) return;
    unlock(); silentSession(true);
    st.on = true; st.paused = false;
    st.next = st.clock.now() + 0.25;
    S.follow = true;
    schedule(st);
    renderPlayer(); renderDock();
  }
  function playStop() {
    var st = S.play;
    if (!st) return;
    st.on = false;
    hushNow(st);
    S.play = null;
    silentSession(false);
    showPlaying();
    renderPlayer(); renderDock();
  }
  function playBpm() { return sp().bpm || (S.parsed && S.parsed.meta.tempo) || PATTERNS[patFor()].bpm; }

  // ---------------------------------------------------------------
  // Drawing a song's text
  // ---------------------------------------------------------------
  // Cells: a chord over the text it falls on, split at spaces so a line can wrap
  // between words; a word with a chord inside stays on one line.
  function cellsOf(parts) {
    var cells = [];
    parts.forEach(function (p) {
      var pieces = p.t.match(/\S*\s*/g).filter(function (x) { return x; });
      if (!pieces.length) pieces = [''];
      pieces.forEach(function (t, k) { cells.push({ c: k === 0 ? p.c : null, t: t }); });
    });
    var groups = [], g = null;
    cells.forEach(function (c) {
      if (!g || /\s$/.test(g[g.length - 1].t) || g[g.length - 1].t === '') { g = []; groups.push(g); }
      g.push(c);
    });
    return groups;
  }
  // The song's text as HTML. seq: chord cells are numbered in playing order (data-seq).
  function songHtml(parsed, o) {
    o = o || {};
    var withChords = !o.lyricsOnly && parsed.hasChords, n = 0, ln = 0, lastChorusLen = 0, h = '';
    parsed.sections.forEach(function (sec) {
      if (sec.kind === 'ref') {
        h += '<div class="cn-sec ref" data-seq-from="' + n + '" data-seq-to="' + (n + lastChorusLen - 1) + '"><p class="cn-label">' + esc(sec.label || T('Estribillo', 'Chorus')) + ' <span>' + esc(T('(otra vez)', '(again)')) + '</span></p></div>';
        n += lastChorusLen;
        return;
      }
      var start = n;
      h += '<div class="cn-sec ' + sec.kind + '">' + (sec.label ? '<p class="cn-label">' + esc(sec.label) + '</p>' : '');
      sec.lines.forEach(function (l) {
        if (l.type === 'blank') { h += '<div class="cn-gap"></div>'; return; }
        if (l.type === 'comment') { h += '<p class="cn-comment">' + esc(l.text) + '</p>'; return; }
        if (l.type === 'tab') { h += '<pre class="cn-tab">' + esc(l.text) + '</pre>'; return; }
        if (l.type === 'chords') {
          if (!withChords) return;
          h += '<p class="cn-line cn-conly">' + l.parts.map(function (p) {
            var bits = '';
            if (p.c) {
              var isChord = !!E.parseChord(p.c);
              bits += isChord ? '<button type="button" class="cn-ch" data-act="hear" data-c="' + esc(p.c) + '" data-seq="' + (n++) + '">' + esc(shown(p.c)) + '</button>' : '<span class="cn-ann">' + esc(p.c) + '</span>';
            }
            return bits + (p.t.trim() ? '<span class="cn-bar">' + esc(p.t.trim()) + '</span>' : '');
          }).join(' ') + '</p>';
          return;
        }
        if (!withChords || !l.parts.some(function (p) { return p.c; })) {
          h += '<p class="cn-line cn-plain" data-ln="' + (ln++) + '">' + esc(l.parts.map(function (p) { return p.t; }).join('').replace(/\s+/g, ' ').trim()) + '</p>';
          l.parts.forEach(function (p) { if (p.c && E.parseChord(p.c)) n++; });
          return;
        }
        h += '<p class="cn-line" data-ln="' + (ln++) + '">' + cellsOf(l.parts).map(function (g) {
          return '<span class="cn-w">' + g.map(function (c, gi) {
            var top = '';
            if (c.c) {
              top = E.parseChord(c.c) ? '<button type="button" class="cn-ch" data-act="hear" data-c="' + esc(c.c) + '" data-seq="' + (n++) + '">' + esc(shown(c.c)) + '</button>' : '<span class="cn-ann">' + esc(c.c) + '</span>';
            }
            var txt = c.t === '' ? ' ' : c.t;
            var mid = gi < g.length - 1 && c.t !== '' && !/\s$/.test(c.t);
            return '<span class="cn-cell' + (c.c ? ' has' : '') + (mid ? ' mid' : '') + '"><span class="cn-top">' + (top || ' ') + '</span><span class="cn-txt">' + esc(txt) + '</span></span>';
          }).join('') + '</span>';
        }).join('') + '</p>';
      });
      h += '</div>';
      if (sec.kind === 'chorus') lastChorusLen = n - start;
    });
    return h || '<p class="fam-empty">' + esc(T('Todavía no hay letra.', 'No lyrics yet.')) + '</p>';
  }

  // The chords used: a guitar box and piano keys each, tap to hear
  function chordCards() {
    var list = S.parsed ? S.parsed.chords : [];
    if (!list.length) return '';
    var p = sp();
    var h = '<section class="fam-sec cn-chords cn-noprint-keys" aria-labelledby="cn-chords-h"><h2 class="fam-h2" id="cn-chords-h">' + esc(T('Los acordes', 'The chords')) + '</h2>' +
      '<p class="fam-note cn-noprint">' + esc(T('Toca un dibujo para escucharlo: la guitarra o el piano.', 'Tap a picture to hear it: the guitar or the piano.')) + '</p><ul class="cn-cards">';
    list.forEach(function (c) {
      var name = shown(c.text), snd = sounding(c.text), sh = shapeFor(c.text), v = voicingFor(c.text);
      var sch = E.parseChord(c.text);
      var box = sh && GART ? GART.chordBox({ name: esc(name), frets: sh.frets, fingers: sh.fingers }, { title: false, label: esc(T('Guitarra: ', 'Guitar: ') + name + (p.capo ? T(' con cejilla ', ' with capo ') + p.capo : '')) }) : '';
      var q = E.QUALITY_NAMES[sch.q] ? T(E.QUALITY_NAMES[sch.q][0], E.QUALITY_NAMES[sch.q][1]) : '';
      h += '<li class="cn-card"><div class="cn-cname"><b>' + esc(name) + '</b>' + (p.capo && snd !== name ? '<small>' + esc(T('suena ', 'sounds ') + snd) + '</small>' : '<small>' + esc(q) + '</small>') + '</div>' +
        '<button type="button" class="cn-gbox" data-act="hear" data-inst="guitar" data-c="' + esc(c.text) + '" aria-label="' + esc(T('Escuchar ' + name + ' en guitarra', 'Hear ' + name + ' on guitar')) + '">' + box +
        (p.capo ? '<span class="cn-capo-tag">' + esc(T('cejilla ', 'capo ') + p.capo) + '</span>' : '') + '</button>' +
        '<button type="button" class="cn-pkeys" data-act="hear" data-inst="piano" data-c="' + esc(c.text) + '" aria-label="' + esc(T('Escuchar ' + snd + ' en piano', 'Hear ' + snd + ' on piano')) + '">' + A.keyboard(v, { label: T('Piano: ', 'Piano: ') + snd }) + '</button>' +
        (sh && (sh.approx || sh.bassMissing) ? '<small class="cn-approx">' + esc(sh.approx ? T('aproximado', 'approximate') : T('sin el bajo', 'without the bass')) + '</small>' : '') +
        '</li>';
    });
    return h + '</ul></section>';
  }

  // ---------------------------------------------------------------
  // Pages
  // ---------------------------------------------------------------
  function top(back) {
    var l = lang();
    return '<header class="fam-top cn-noprint">' +
      (back ? '<a class="cn-back" href="' + back + '">' + A.icon.back + '<span>' + esc(T('Canciones y poemas', 'Songs & poems')) + '</span></a>'
        : '<a class="cn-back" href="/">' + A.icon.back + '<span>' + esc(T('Familia', 'Family')) + '</span></a>') +
      '<div class="fam-lang" role="group" aria-label="' + esc(T('Idioma', 'Language')) + '">' +
      '<button type="button" data-act="lang" data-lang="es" aria-pressed="' + (l !== 'en') + '">ES</button>' +
      '<button type="button" data-act="lang" data-lang="en" aria-pressed="' + (l === 'en') + '">EN</button></div></header>';
  }
  function message() {
    if (!S.msg) return '';
    return '<p class="fam-msg cn-msg cn-noprint ' + (S.msg.err ? 'err' : 'ok') + '" role="' + (S.msg.err ? 'alert' : 'status') + '">' + esc(S.msg.text) + '</p>';
  }

  // ---- the list ----
  function filtered() {
    var q = E.fold(S.q), words = q ? q.split(/\s+/) : [];
    return (S.list || []).filter(function (s) {
      if (S.kind !== 'all' && s.kind !== S.kind) return false;
      if (S.tag && !s.tags.some(function (t) { return E.fold(t) === E.fold(S.tag); })) return false;
      if (!words.length) return true;
      var hay = E.fold([s.title, s.credit, s.family, s.tags.join(' '), s.members.map(function (m) { return m.name + ' ' + (m.nick || ''); }).join(' '), s.text, s.year || ''].join(' '));
      return words.every(function (w) { return hay.indexOf(w) >= 0; });
    });
  }
  function allTags() {
    var c = {};
    (S.list || []).forEach(function (s) { s.tags.forEach(function (t) { var k = E.fold(t); if (!c[k]) c[k] = { t: t, n: 0 }; c[k].n++; }); });
    return Object.keys(c).map(function (k) { return c[k]; }).sort(function (a, b) { return b.n - a.n || a.t.localeCompare(b.t, 'es'); });
  }
  function listItems() {
    var list = filtered();
    if (!list.length) return '<p class="fam-empty">' + esc(T('Nada con eso. Prueba con otra palabra.', 'Nothing matches. Try another word.')) + '</p>';
    return '<ul class="cn-list">' + list.map(function (s) {
      var meta = [kindName(s.kind), s.credit, s.year].filter(Boolean).join(' · ');
      var marks = (s.chords ? '<span class="cn-mark" title="' + esc(T('Con acordes', 'With chords')) + '">' + esc(T('acordes', 'chords')) + '</span>' : '') +
        (s.melody ? '<span class="cn-mark">' + esc(T('melodía', 'melody')) + '</span>' : '') +
        (s.recordings ? '<span class="cn-mark rec">' + esc(plural(s.recordings, T('grabación', 'recording'), T('grabaciones', 'recordings'))) + '</span>' : '');
      return '<li><a class="cn-item ' + s.kind + '" href="#/s/' + encodeURIComponent(s.id) + '"><b>' + esc(s.title) + '</b>' +
        '<small>' + esc(meta) + '</small>' + (s.firstLine ? '<span class="cn-first">' + esc(s.firstLine) + '</span>' : '') +
        '<span class="cn-marks">' + s.tags.map(function (t) { return '<span class="cn-tag">' + esc(t) + '</span>'; }).join('') + marks + '</span></a></li>';
    }).join('') + '</ul>';
  }
  function pageList() {
    var list = S.list || [];
    var h = '<section class="cn-hero cn-noprint">' + A.logo(76) + '<div><h1>' + esc(T('Canciones y poemas de la familia', 'The family\'s songs and poems')) + '</h1>' +
      '<p>' + esc(T('Las canciones y poemas de siempre, con acordes para guitarra y piano.', 'Our songs and poems, with chords for guitar and piano.')) + '</p></div></section>';
    if (!list.length) {
      h += '<section class="fam-sec cn-empty"><h2 class="fam-h2">' + esc(T('Todavía no hay canciones', 'No songs yet')) + '</h2>' +
        '<p>' + esc(T('Agrega la primera: un tango de las fiestas, el verso de los cumpleaños, una canción de cuna. Escribe la letra con los acordes entre corchetes y la página los pone sobre la sílaba.', 'Add the first one: a party tango, the birthday verse, a lullaby. Type the lyrics with the chords in brackets and the page puts them over the syllable.')) + '</p>' +
        '<a class="fam-btn" href="#/nueva">' + esc(T('Agregar la primera canción', 'Add the first song')) + '</a></section>';
      return h + adminDeleted();
    }
    h += '<div class="cn-listbar cn-noprint"><label class="cn-search"><span class="cn-sr">' + esc(T('Buscar', 'Search')) + '</span>' + A.icon.search +
      '<input id="cn-q" type="search" data-act="q" value="' + esc(S.q) + '" placeholder="' + esc(T('Título, autor o letra…', 'Title, author or lyrics…')) + '" autocomplete="off"></label>' +
      '<a class="fam-btn small" href="#/nueva">' + A.icon.plus + '<span>' + esc(T('Agregar', 'Add')) + '</span></a></div>';
    h += '<div class="cn-filters cn-noprint" role="group" aria-label="' + esc(T('Mostrar', 'Show')) + '">' +
      [['all', T('Todo', 'All')], ['cancion', T('Canciones', 'Songs')], ['poema', T('Poemas', 'Poems')]].map(function (k) {
        return '<button type="button" class="cn-chip" data-act="kind" data-v="' + k[0] + '" aria-pressed="' + (S.kind === k[0]) + '">' + esc(k[1]) + '</button>';
      }).join('') + '</div>';
    var tags = allTags();
    if (tags.length) {
      h += '<div class="cn-filters cn-tags cn-noprint" role="group" aria-label="' + esc(T('Ocasión', 'Occasion')) + '">' + tags.map(function (t) {
        return '<button type="button" class="cn-chip tag" data-act="tag" data-v="' + esc(t.t) + '" aria-pressed="' + (E.fold(S.tag) === E.fold(t.t)) + '">' + esc(t.t) + ' <span>' + t.n + '</span></button>';
      }).join('') + '</div>';
    }
    h += '<p class="cn-count cn-noprint" id="cn-count">' + esc(countText()) + '</p><div id="cn-items">' + listItems() + '</div>';
    h += '<div class="fam-row cn-noprint cn-booklet"><button class="fam-btn ghost small" type="button" data-act="booklet">' + A.icon.print + '<span>' + esc(T('Imprimir el libro', 'Print the book')) + '</span></button>' +
      '<span class="fam-note">' + esc(T('Imprime lo que se ve en la lista (por ejemplo, solo Navidad).', 'Prints what the list shows (for example, only Christmas).')) + '</span></div>';
    return h + adminDeleted();
  }
  function countText() {
    var n = filtered().length, all = (S.list || []).length;
    return n === all ? plural(all, T('canción o poema', 'song or poem'), T('canciones y poemas', 'songs and poems')) : T(n + ' de ' + all, n + ' of ' + all);
  }
  function adminDeleted() {
    if (!S.admin) return '';
    var h = '<details class="cn-admin cn-noprint" data-more="deleted"' + (S.deleted ? ' open' : '') + '><summary>' + esc(T('Administrar: canciones borradas', 'Admin: deleted songs')) + '</summary>';
    if (!S.deleted) return h + '<p class="fam-note">' + esc(T('Cargando…', 'Loading…')) + '</p></details>';
    if (!S.deleted.length) return h + '<p class="fam-note">' + esc(T('No hay canciones borradas.', 'No deleted songs.')) + '</p></details>';
    return h + '<ul class="cn-hist">' + S.deleted.map(function (d) {
      return '<li><span><b>' + esc(d.title) + '</b><small>' + esc(kindName(d.kind) + (d.addedBy ? T(' · la agregó ', ' · added by ') + personName(d.addedBy) : '')) + '</small></span>' +
        '<button class="fam-btn small ghost" type="button" data-act="undelete" data-id="' + esc(d.id) + '" data-ver="' + esc(d.ver) + '">' + esc(T('Restaurar', 'Restore')) + '</button></li>';
    }).join('') + '</ul></details>';
  }

  // ---- a song ----
  function tools() {
    var p = sp(), k = keyOf(), cap = S.parsed.chords.length ? E.bestCapo(S.parsed.chords.map(function (c) { return shift(c.chord, p.t); })) : null;
    var h = '<div class="cn-tools cn-noprint" id="cn-tools">';
    if (S.parsed.hasChords) {
      h += '<div class="cn-tool"><span class="cn-tl">' + esc(T('Tono', 'Key')) + '</span><div class="cn-stepper">' +
        '<button type="button" data-act="t" data-v="-1" aria-label="' + esc(T('Bajar medio tono', 'Down a semitone')) + '">' + A.icon.minus + '</button>' +
        '<output aria-live="polite">' + esc((k ? keyName(p.t) : '') + (p.t ? ' (' + (p.t > 0 ? '+' : '') + p.t + ')' : '')) + '</output>' +
        '<button type="button" data-act="t" data-v="1" aria-label="' + esc(T('Subir medio tono', 'Up a semitone')) + '">' + A.icon.plus + '</button></div>' +
        (p.t ? '<button type="button" class="cn-link" data-act="t0">' + esc(T('Tono original', 'Original key')) + (k ? ' (' + esc(keyName(0)) + ')' : '') + '</button>' : '') + '</div>';
      h += '<div class="cn-tool"><label class="cn-tl" for="cn-capo">' + esc(T('Cejilla', 'Capo')) + '</label><select id="cn-capo" data-act="capo">' +
        [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(function (c) { return '<option value="' + c + '"' + (c === p.capo ? ' selected' : '') + '>' + (c ? T('traste ', 'fret ') + c : T('sin cejilla', 'no capo')) + '</option>'; }).join('') + '</select>' +
        (cap && cap.capo !== p.capo && cap.capo > 0 ? '<button type="button" class="cn-link" data-act="capo-best" data-v="' + cap.capo + '">' + esc(T('Sugerida: traste ' + cap.capo + ' (formas más fáciles)', 'Suggested: fret ' + cap.capo + ' (easier shapes)')) + '</button>' : '') +
        (p.capo ? '<small class="cn-tnote">' + esc(T('Los acordes son las formas que tocas; suena en ', 'The chords are the shapes you play; it sounds in ') + keyName(p.t)) + '</small>' : '') + '</div>';
      h += '<div class="cn-tool"><span class="cn-tl">' + esc(T('Alteraciones', 'Accidentals')) + '</span><div class="cn-seg" role="group">' +
        [['auto', T('Auto', 'Auto')], ['sharp', '♯'], ['flat', '♭']].map(function (o) {
          return '<button type="button" data-act="acc" data-v="' + o[0] + '" aria-pressed="' + (P.acc === o[0]) + '"' + (o[0] !== 'auto' ? ' aria-label="' + esc(o[0] === 'sharp' ? T('Sostenidos', 'Sharps') : T('Bemoles', 'Flats')) + '"' : '') + '>' + esc(o[1]) + '</button>';
        }).join('') + '</div></div>';
      h += '<div class="cn-tool"><span class="cn-tl">' + esc(T('Nombres', 'Names')) + '</span><div class="cn-seg" role="group">' +
        [['auto', T('Como está', 'As written')], ['en', 'C D E'], ['latin', 'Do Re Mi']].map(function (o) {
          return '<button type="button" data-act="notation" data-v="' + o[0] + '" aria-pressed="' + (P.notation === o[0]) + '">' + esc(o[1]) + '</button>';
        }).join('') + '</div></div>';
    }
    h += '<div class="cn-tool cn-actions">' +
      (S.parsed.hasChords ? '<div class="cn-seg" role="group" aria-label="' + esc(T('Ver', 'Show')) + '"><button type="button" data-act="mode" data-v="chords" aria-pressed="' + (P.mode === 'chords') + '">' + esc(T('Con acordes', 'With chords')) + '</button>' +
        '<button type="button" data-act="mode" data-v="lyrics" aria-pressed="' + (P.mode === 'lyrics') + '">' + esc(T('Solo letra', 'Lyrics only')) + '</button></div>' : '') +
      '<button type="button" class="fam-btn small" data-act="atril">' + A.icon.stand + '<span>' + esc(T('Modo atril', 'Music stand')) + '</span></button>' +
      '<button type="button" class="fam-btn small ghost" data-act="print">' + A.icon.print + '<span>' + esc(T('Imprimir', 'Print')) + '</span></button></div>';
    return h + '</div>';
  }
  function playerHtml() {
    if (!S.parsed || !S.parsed.sequence.length) return '';
    var st = S.play, bpm = playBpm();
    var cur = st && st.cur >= 0 ? st.seq[st.cur] : null, nxt = st && st.cur >= 0 ? st.seq[st.cur + 1] : null;
    return '<section class="fam-sec cn-player cn-noprint" id="cn-player" aria-labelledby="cn-play-h"><h2 class="fam-h2" id="cn-play-h">' + esc(T('Tocar acordes', 'Play the chords')) + '</h2>' +
      '<p class="fam-note">' + esc(T('La guitarra o el piano tocan los acordes de la canción a un tempo, para practicar encima.', 'The guitar or the piano plays the song\'s chords at a tempo, to practise along.')) + '</p>' +
      '<div class="cn-prow"><div class="cn-seg" role="group" aria-label="' + esc(T('Instrumento', 'Instrument')) + '">' +
      '<button type="button" data-act="inst" data-v="guitar" aria-pressed="' + (P.inst === 'guitar') + '">' + A.icon.guitar + '<span>' + esc(T('Guitarra', 'Guitar')) + '</span></button>' +
      '<button type="button" data-act="inst" data-v="piano" aria-pressed="' + (P.inst === 'piano') + '">' + A.icon.piano + '<span>' + esc(T('Piano', 'Piano')) + '</span></button></div>' +
      '<label class="cn-sel"><span class="cn-sr">' + esc(T('Ritmo', 'Rhythm')) + '</span><select data-act="pattern" id="cn-pattern">' + Object.keys(PATTERNS).map(function (k) {
        return '<option value="' + k + '"' + (patFor() === k ? ' selected' : '') + '>' + esc(T(PATTERNS[k].es, PATTERNS[k].en)) + '</option>';
      }).join('') + '</select></label>' +
      '<label class="cn-sel"><span class="cn-sr">' + esc(T('Compases por acorde', 'Bars per chord')) + '</span><select data-act="bars" id="cn-bars">' + [1, 2, 4].map(function (b) {
        return '<option value="' + b + '"' + (P.bars === b ? ' selected' : '') + '>' + esc(b === 1 ? T('1 compás por acorde', '1 bar a chord') : T(b + ' compases por acorde', b + ' bars a chord')) + '</option>';
      }).join('') + '</select></label></div>' +
      '<div class="cn-prow"><label class="cn-tempo" for="cn-bpm"><span>' + esc(T('Tempo', 'Tempo')) + '</span><input id="cn-bpm" type="range" min="40" max="200" step="2" value="' + bpm + '" data-act="bpm"><output id="cn-bpm-out">' + bpm + '</output></label>' +
      (st ? (st.paused ? '<button type="button" class="fam-btn" data-act="dresume">' + A.icon.play + '<span>' + esc(T('Seguir', 'Resume')) + '</span></button>'
          : '<button type="button" class="fam-btn" data-act="dpause">' + A.icon.pause + '<span>' + esc(T('Pausa', 'Pause')) + '</span></button>') +
          '<button type="button" class="fam-btn ghost" data-act="pstop">' + A.icon.stop + '<span>' + esc(T('Parar', 'Stop')) + '</span></button>'
        : '<button type="button" class="fam-btn" data-act="pstart">' + A.icon.play + '<span>' + esc(T('Tocar', 'Play')) + '</span></button>') + '</div>' +
      '<div class="cn-now" aria-live="polite">' + (cur ? '<b>' + esc(shown(cur)) + '</b>' + (nxt ? '<span>' + esc(T('luego ', 'then ') + shown(nxt)) + '</span>' : '') : st ? '<span>' + esc(T('Cuenta…', 'Count-in…')) + '</span>' : '') + '</div></section>';
  }
  function renderPlayer() { var el = document.getElementById('cn-player'); if (el) el.outerHTML = playerHtml(); }
  // Keep what is playing (or being read) in view, in the page or in the music stand,
  // unless the reader scrolled away (S.follow false until "Seguir la letra").
  function bringIntoView(el) {
    if (!el || !el.getBoundingClientRect) return;
    var pg = S.atril ? document.getElementById('cn-apage') : null;
    var rc = el.getBoundingClientRect(), top = pg ? pg.getBoundingClientRect().top : 0;
    var bottom = window.innerHeight - (document.getElementById('cn-dock') ? 110 : 60);
    if (rc.top < top + 90 || rc.bottom > bottom) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }
  function followAgain() {
    S.follow = true;
    var box = S.atril ? document.getElementById('cn-atril') : root;
    var el = box && box.querySelector('.cn-ch.now, .cn-sec.ref.now, .cn-line.reading');
    if (el) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    renderDock();
  }
  // The bar at the bottom of the screen while something plays: pause, go on, stop, back to the lyrics.
  function dockHtml() {
    var st = S.play, r = S.read;
    if (!st && !r) return '';
    var paused = st ? st.paused : r.paused, h = '<div class="cn-dock cn-noprint" id="cn-dock" role="region" aria-label="' + esc(T('Reproducción', 'Playback')) + '"><div class="cn-dnow" aria-hidden="true">';
    if (st) {
      var k = st.paused ? st.i : st.cur, cur = k >= 0 ? st.seq[k] : null, nxt = k >= 0 ? st.seq[k + 1] : null;
      h += cur ? '<b>' + esc(shown(cur)) + '</b>' + (nxt ? '<span>' + esc(T('luego ', 'then ') + shown(nxt)) + '</span>' : '') : '<span>' + esc(T('Cuenta…', 'Count-in…')) + '</span>';
    } else {
      h += '<span>' + esc(T('Verso ', 'Line ') + (r.i + 1) + T(' de ', ' of ') + r.n) + '</span>';
    }
    h += '</div><div class="cn-dbtns">' +
      (paused ? '<button type="button" class="fam-btn small" data-act="dresume">' + A.icon.play + '<span>' + esc(T('Seguir', 'Resume')) + '</span></button>'
        : '<button type="button" class="fam-btn small" data-act="dpause">' + A.icon.pause + '<span>' + esc(T('Pausa', 'Pause')) + '</span></button>') +
      '<button type="button" class="fam-btn small ghost" data-act="dstop">' + A.icon.stop + '<span>' + esc(T('Parar', 'Stop')) + '</span></button>' +
      (!S.follow && !paused ? '<button type="button" class="fam-btn small ghost" data-act="dfollow">' + esc(T('Seguir la letra', 'Follow the lyrics')) + '</button>' : '') +
      '</div></div>';
    return h;
  }
  function renderDock() {
    var html = dockHtml(), old = document.getElementById('cn-dock');
    var focused = old && old.contains(document.activeElement) ? document.activeElement.getAttribute('data-act') : null;
    if (!html) { if (old) old.remove(); document.documentElement.classList.remove('cn-dock-on'); return; }
    if (old) { if (old.outerHTML === html) return; old.outerHTML = html; } else document.body.insertAdjacentHTML('beforeend', html);
    document.documentElement.classList.add('cn-dock-on');
    if (focused) {
      var swap = { dpause: 'dresume', dresume: 'dpause' };
      var b = document.querySelector('#cn-dock [data-act="' + focused + '"]') || document.querySelector('#cn-dock [data-act="' + (swap[focused] || 'dstop') + '"]');
      if (b) b.focus();
    }
  }
  function showPlaying() {
    var on = document.querySelectorAll('.cn-ch.now, .cn-sec.now');
    for (var i = 0; i < on.length; i++) on[i].classList.remove('now');
    var st = S.play;
    var box = S.atril ? document.getElementById('cn-atril') : root;
    if (st && st.cur >= 0 && box) {
      var el = box.querySelector('.cn-ch[data-seq="' + st.cur + '"]');
      if (!el) {
        var refs = box.querySelectorAll('.cn-sec.ref');
        for (var r = 0; r < refs.length; r++) if (+refs[r].getAttribute('data-seq-from') <= st.cur && st.cur <= +refs[r].getAttribute('data-seq-to')) el = refs[r];
      }
      if (el) {
        el.classList.add('now');
        if (S.follow) bringIntoView(el);
      }
    }
    renderDock();
    var now = root.querySelector('.cn-now');
    if (now) {
      var cur = st && st.cur >= 0 ? st.seq[st.cur] : null, nxt = st && st.cur >= 0 ? st.seq[st.cur + 1] : null;
      now.innerHTML = cur ? '<b>' + esc(shown(cur)) + '</b>' + (nxt ? '<span>' + esc(T('luego ', 'then ') + shown(nxt)) + '</span>' : '') : st ? '<span>' + esc(T('Cuenta…', 'Count-in…')) + '</span>' : '';
    }
  }

  // ---- a poem read aloud by the device's voice, line by line ----
  var SY = typeof window.speechSynthesis !== 'undefined' && typeof window.SpeechSynthesisUtterance !== 'undefined' ? window.speechSynthesis : null;
  function canRead() { return !!(SY && S.song && S.song.kind === 'poema' && S.parsed && S.parsed.sections.some(function (sec) { return sec.lines && sec.lines.some(function (l) { return l.type === 'lyrics' && l.parts.some(function (p) { return p.t.trim(); }); }); })); }
  function spanishVoice() {
    var vs = [];
    try { vs = SY.getVoices() || []; } catch (e) {}
    var pick = function (re) { for (var i = 0; i < vs.length; i++) if (re.test(vs[i].lang)) return vs[i]; return null; };
    return pick(/^es[-_]CL/i) || pick(/^es[-_](419|US|MX|AR|CO)/i) || pick(/^es[-_]ES/i) || pick(/^es\b/i);
  }
  function readerHtml() {
    if (!canRead()) return '';
    var r = S.read;
    return '<section class="fam-sec cn-reader cn-noprint" id="cn-reader" aria-labelledby="cn-read-h"><h2 class="fam-h2" id="cn-read-h">' + esc(T('Escuchar el poema', 'Hear the poem')) + '</h2>' +
      '<p class="fam-note">' + esc(T('La voz del teléfono o del computador lo lee verso a verso, y la letra lo sigue.', 'The phone\'s or computer\'s voice reads it line by line, and the text follows.')) + '</p>' +
      '<div class="cn-prow"><div class="cn-seg" role="group" aria-label="' + esc(T('Velocidad', 'Speed')) + '">' +
      '<button type="button" data-act="rrate" data-v="0.9" aria-pressed="' + (P.rate !== 0.75) + '">' + esc(T('Normal', 'Normal')) + '</button>' +
      '<button type="button" data-act="rrate" data-v="0.75" aria-pressed="' + (P.rate === 0.75) + '">' + esc(T('Lento', 'Slow')) + '</button></div>' +
      (r ? (r.paused ? '<button type="button" class="fam-btn" data-act="rresume">' + A.icon.play + '<span>' + esc(T('Seguir', 'Resume')) + '</span></button>'
          : '<button type="button" class="fam-btn" data-act="rpause">' + A.icon.pause + '<span>' + esc(T('Pausa', 'Pause')) + '</span></button>') +
          '<button type="button" class="fam-btn ghost" data-act="rstop">' + A.icon.stop + '<span>' + esc(T('Parar', 'Stop')) + '</span></button>'
        : '<button type="button" class="fam-btn" data-act="rstart">' + A.icon.play + '<span>' + esc(T('Leer en voz alta', 'Read aloud')) + '</span></button>') + '</div></section>';
  }
  function renderReader() { var el = document.getElementById('cn-reader'); if (el) el.outerHTML = readerHtml(); }
  function readLines() {
    return [].slice.call(root.querySelectorAll('#cn-lyrics .cn-line[data-ln]')).map(function (el) {
      var c = el.cloneNode(true), b = c.querySelectorAll('.cn-ch, .cn-ann');
      for (var i = 0; i < b.length; i++) b[i].remove();
      return { ln: el.getAttribute('data-ln'), text: c.textContent.replace(/\s+/g, ' ').trim(), stanzaEnd: !!(el.nextElementSibling && el.nextElementSibling.classList.contains('cn-gap')) };
    }).filter(function (x) { return x.text; });
  }
  function showReading() {
    var on = document.querySelectorAll('.cn-line.reading');
    for (var i = 0; i < on.length; i++) on[i].classList.remove('reading');
    var r = S.read;
    if (r && r.lines[r.i]) {
      var els = document.querySelectorAll('.cn-line[data-ln="' + r.lines[r.i].ln + '"]'), mine = null;
      for (var j = 0; j < els.length; j++) { els[j].classList.add('reading'); if (S.atril ? els[j].closest('#cn-atril') : !els[j].closest('#cn-atril')) mine = els[j]; }
      if (S.follow && mine) bringIntoView(mine);
    }
    renderDock();
  }
  function speakLine(r) {
    if (S.read !== r || !r.on) return;
    if (r.i >= r.lines.length) { readStop(); return; }
    var line = r.lines[r.i], u = new SpeechSynthesisUtterance(line.text), v = spanishVoice();
    u.lang = v ? v.lang : 'es-CL';
    if (v) u.voice = v;
    u.rate = P.rate === 0.75 ? 0.75 : 0.9;
    var token = r.token = (r.token || 0) + 1;
    u.onend = function () {
      if (S.read !== r || !r.on || r.token !== token) return;
      r.i++;
      showReading();
      r.timer = setTimeout(function () { speakLine(r); }, line.stanzaEnd ? 700 : 180);
    };
    u.onerror = function () { if (S.read === r && r.on && r.token === token) { r.i++; showReading(); r.timer = setTimeout(function () { speakLine(r); }, 180); } };
    showReading();
    try { SY.speak(u); } catch (e) { readStop(); }
  }
  function readStart() {
    if (!canRead()) return;
    playStop();
    readStop();
    var lines = readLines();
    if (!lines.length) return;
    try { SY.cancel(); } catch (e) {}
    S.read = { lines: lines, n: lines.length, i: 0, on: true, paused: false };
    S.follow = true;
    renderReader();
    speakLine(S.read);
  }
  // Pause stops the voice; "Seguir" reads the same line again (phones do not resume a line reliably).
  function readPause() {
    var r = S.read;
    if (!r || r.paused) return;
    r.on = false; r.paused = true; clearTimeout(r.timer);
    try { SY.cancel(); } catch (e) {}
    renderReader(); renderDock();
  }
  function readResume() {
    var r = S.read;
    if (!r || !r.paused) return;
    r.on = true; r.paused = false; S.follow = true;
    if (r.i >= r.n) r.i = 0;
    renderReader();
    speakLine(r);
  }
  function readStop() {
    var r = S.read;
    if (!r) return;
    r.on = false; clearTimeout(r.timer);
    S.read = null;
    try { SY.cancel(); } catch (e) {}
    showReading();
    renderReader(); renderDock();
  }

  function melodyHtml() {
    if (!S.abc) return '';
    var m = S.mel;
    return '<section class="fam-sec cn-melody" id="cn-melody" aria-labelledby="cn-mel-h"><h2 class="fam-h2" id="cn-mel-h">' + esc(T('La melodía', 'The melody')) + '</h2>' +
      '<div class="cn-prow cn-noprint">' + (m ? '<button type="button" class="fam-btn small" data-act="mstop">' + A.icon.stop + '<span>' + esc(T('Parar', 'Stop')) + '</span></button>'
        : '<button type="button" class="fam-btn small" data-act="mplay">' + A.icon.play + '<span>' + esc(T('Escuchar la melodía', 'Hear the melody')) + '</span></button>') +
      '<label class="fam-switch"><input type="checkbox" data-act="names"' + (P.names ? ' checked' : '') + '><span>' + esc(T('Nombres de las notas', 'Note names')) + '</span></label></div>' +
      '<div class="cn-staves" id="cn-staves">' + stavesHtml() + '</div>' +
      (S.abc.errors.length ? '<p class="fam-note">' + esc(T('Partes que no se pudieron leer: ', 'Parts that could not be read: ') + S.abc.errors.slice(0, 8).join(' ')) + '</p>' : '') + '</section>';
  }
  function stavesHtml() {
    var box = document.getElementById('cn-staves');
    var w = box && box.clientWidth ? box.clientWidth : Math.min(940, (root.clientWidth || 360) - 8);
    return A.staff(S.abc, { width: w, names: P.names ? (lang() === 'en' ? 'en' : 'latin') : null, label: T('La melodía en el pentagrama', 'The melody on the staff') });
  }
  function melPlay() {
    if (!PA || !S.abc || !S.abc.play.length) return;
    unlock();
    melStop();
    var bpm = S.abc.tempo || 96, beat = 60 / bpm, t = PA.now() + 0.2, st = { timers: [] };
    S.mel = st;
    S.abc.play.forEach(function (n) {
      var at = t, dur = n.beats * beat;
      n.midi.forEach(function (m) { PA.piano(m, at, dur * 0.92, 0.8); });
      st.timers.push(setTimeout(function () {
        var on = root.querySelectorAll('.cn-ev.on');
        for (var i = 0; i < on.length; i++) on[i].classList.remove('on');
        var el = root.querySelector('.cn-ev[data-i="' + n.i + '"]');
        if (el) el.classList.add('on');
      }, Math.max(0, (at - PA.now()) * 1000)));
      t += dur;
    });
    st.timers.push(setTimeout(function () { if (S.mel === st) melStop(); }, Math.max(0, (t - PA.now()) * 1000 + 300)));
    renderMelody();
  }
  function melStop() {
    var st = S.mel;
    if (!st) return;
    st.timers.forEach(clearTimeout);
    try { PA.stop(); } catch (e) {}
    S.mel = null;
    var on = root.querySelectorAll('.cn-ev.on');
    for (var i = 0; i < on.length; i++) on[i].classList.remove('on');
    renderMelody();
  }
  function renderMelody() { var el = document.getElementById('cn-melody'); if (el) el.outerHTML = melodyHtml(); }

  // the name a saved video gets: the song's title and what the recording is, without what a file name cannot hold
  function videoFileName(r) {
    var t = [S.song.title, r.title].filter(Boolean).join(' - ').replace(/[\u0000-\u001f\u007f\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 110).replace(/^[. ]+|[. ]+$/g, '');
    return (t || 'video') + (r.type === 'video/quicktime' ? '.mov' : r.type === 'video/webm' ? '.webm' : '.mp4');
  }
  function recsHtml() {
    var s = S.song;
    var h = '<section class="fam-sec cn-recs cn-noprint" id="cn-recs" aria-labelledby="cn-recs-h"><h2 class="fam-h2" id="cn-recs-h">' + esc(T('Grabaciones', 'Recordings')) + '</h2>';
    if (!s.recordings.length) h += '<p class="fam-note">' + esc(T('Todavía no hay grabaciones. ¿Alguien la canta? ¿Hay un video de una fiesta?', 'No recordings yet. Does someone sing it? Is there a video from a party?')) + '</p>';
    else {
      h += '<ul class="cn-reclist">' + s.recordings.map(function (r) {
        var src = BASE + '/files/' + encodeURIComponent(r.id);
        var media = /^video\//.test(r.type)
          ? '<video controls playsinline preload="metadata" src="' + src + '" aria-label="' + esc(r.title || T('Video', 'Video')) + '"></video>' +
            '<p class="cn-save"><a class="fam-btn small ghost" href="' + src + '?descargar=1" download="' + esc(videoFileName(r)) + '">' + A.icon.download + '<span>' + esc(T('Descargar', 'Download')) + '</span></a></p>'
          : '<audio controls preload="metadata" src="' + src + '" aria-label="' + esc(r.title || T('Grabación', 'Recording')) + '"></audio>';
        var who = [r.by ? personName(r.by) : '', when(r.at), r.size ? mb(r.size) : ''].filter(Boolean).join(' · ');
        var made = [r.date ? T('Grabada: ', 'Recorded: ') + recDate(r.date) : '', r.place || ''].filter(Boolean).join(' · ');
        var del = '';
        if (r.canDelete && S.recEdit === r.id) {
          return '<li class="cn-rec" data-rec="' + esc(r.id) + '"><form class="cn-recedit" data-act="recsave" data-id="' + esc(r.id) + '">' +
            '<label class="cn-lbl" for="cn-re-title">' + esc(T('Qué es', 'What it is')) + '</label>' +
            '<input id="cn-re-title" class="fam-input" type="text" maxlength="80" value="' + esc(r.title || '') + '">' +
            dateFields('cn-re', r.date) +
            '<label class="cn-lbl" for="cn-re-place">' + esc(T('Dónde (opcional)', 'Where (optional)')) + '</label>' +
            '<input id="cn-re-place" class="fam-input" type="text" maxlength="80" value="' + esc(r.place || '') + '">' +
            '<div class="fam-row"><button class="fam-btn small" type="submit">' + esc(T('Guardar', 'Save')) + '</button> <button class="fam-btn small ghost" type="button" data-act="recedit-no">' + esc(T('Cancelar', 'Cancel')) + '</button></div></form>' + media + '</li>';
        }
        if (r.canDelete) del += '<button class="cn-icon" type="button" data-act="recedit" data-id="' + esc(r.id) + '" aria-label="' + esc(T('Editar grabación', 'Edit recording')) + '">' + A.icon.edit + '</button>';
        if (r.canDelete) {
          del += S.confirm === 'rec:' + r.id
            ? '<span class="cn-confirm">' + esc(T('¿Borrar esta grabación?', 'Delete this recording?')) + ' <button class="fam-btn small danger" type="button" data-act="recdel" data-id="' + esc(r.id) + '">' + esc(T('Sí, borrar', 'Yes, delete')) + '</button> <button class="fam-btn small ghost" type="button" data-act="unconfirm">' + esc(T('No', 'No')) + '</button></span>'
            : '<button class="cn-icon" type="button" data-act="recconfirm" data-id="' + esc(r.id) + '" aria-label="' + esc(T('Borrar grabación', 'Delete recording')) + '">' + A.icon.trash + '</button>';
        }
        return '<li class="cn-rec" data-rec="' + esc(r.id) + '"><div class="cn-rhead"><b>' + esc(r.title || (/^video/.test(r.type) ? T('Video', 'Video') : T('Grabación', 'Recording'))) + '</b>' +
          (made ? '<span class="cn-rmade">' + esc(made) + '</span>' : '') + '<small>' + esc(who) + '</small>' + del + '</div>' + media + '</li>';
      }).join('') + '</ul>';
    }
    if (s.recordings.length < 12) {
      var U = S.up || {};
      h += '<div class="cn-upload"><h3 class="cn-h3">' + esc(T('Agregar una grabación', 'Add a recording')) + '</h3>' +
        '<label class="cn-lbl" for="cn-upfile">' + esc(T('Audio o video (hasta 95 MB)', 'Audio or video (up to 95 MB)')) + '</label>' +
        '<input id="cn-upfile" class="fam-input" type="file" accept="audio/*,video/*,.m4a,.mp3,.mov,.mp4,.ogg,.webm,.wav">' +
        '<label class="cn-lbl" for="cn-uptitle">' + esc(T('Qué es (opcional)', 'What it is (optional)')) + '</label>' +
        '<input id="cn-uptitle" class="fam-input" type="text" maxlength="80" value="' + esc(U.title || '') + '" placeholder="' + esc(T('Por ejemplo: el tío en la fiesta de 2007', 'For example: an uncle at the 2007 party')) + '">' +
        dateFields('cn-up', U.date) +
        '<label class="cn-lbl" for="cn-upplace">' + esc(T('Dónde (opcional)', 'Where (optional)')) + '</label>' +
        '<input id="cn-upplace" class="fam-input" type="text" maxlength="80" value="' + esc(U.place || '') + '">' +
        '<p class="fam-note">' + esc(T('Con la fecha, la grabación aparece también en Recuerdos.', 'With a date, the recording also shows in Memories.')) + '</p>' +
        '<div class="fam-row"><button class="fam-btn small" type="button" data-act="upload"' + (U.busy ? ' disabled' : '') + '>' + A.icon.upload + '<span>' + esc(U.busy ? T('Subiendo… ', 'Uploading… ') + (U.pct || 0) + '%' : T('Subir', 'Upload')) + '</span></button></div>' +
        (U.busy ? '<div class="cn-upbar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + (U.pct || 0) + '"><i style="width:' + (U.pct || 0) + '%"></i></div>' : '') + '</div>';
    }
    return h + '</section>';
  }
  function renderRecs() { var el = document.getElementById('cn-recs'); if (el) el.outerHTML = recsHtml(); }

  function songHead() {
    var s = S.song;
    var h = '<section class="cn-songhead"><p class="cn-kind ' + s.kind + '">' + esc(kindName(s.kind)) + (s.year ? ' · ' + esc(T('en la familia desde ', 'in the family since ') + s.year) : '') + '</p>' +
      '<h1>' + esc(s.title) + '</h1>';
    if (s.credit) h += '<p class="cn-credit">' + esc(s.credit) + '</p>';
    if (s.family || s.members.length) {
      h += '<p class="cn-family">' + (s.family ? esc(s.family) : '') + (s.members.length ? (s.family ? ' · ' : '') + '<span class="cn-who">' + s.members.map(function (m) { return esc(personName(m)); }).join(', ') + '</span>' : '') + '</p>';
    }
    var mc = S.parsed && S.parsed.meta.capo;
    if (mc) h += '<p class="cn-family">' + esc(T('Escrita para tocar con cejilla en el traste ' + mc + ' (los acordes son las formas).', 'Written to play with a capo on fret ' + mc + ' (the chords are the shapes).')) + '</p>';
    if (s.tags.length) h += '<p class="cn-marks">' + s.tags.map(function (t) { return '<a class="cn-tag" href="#/?tag=' + encodeURIComponent(t) + '">' + esc(t) + '</a>'; }).join('') + '</p>';
    if (s.notes) h += '<div class="cn-notes">' + s.notes.split('\n').map(function (l) { return '<p>' + esc(l) + '</p>'; }).join('') + '</div>';
    if (s.album && /^https:\/\/photos\.(google\.com|app\.goo\.gl)\//.test(s.album)) {
      h += '<p class="cn-album cn-noprint"><a class="fam-btn small ghost" href="' + esc(s.album) + '" target="_blank" rel="noopener noreferrer">' + PHOTO_ICON + '<span>' + esc(T('Ver fotos en Google Fotos', 'See photos in Google Photos')) + '</span></a></p>';
    }
    return h + '</section>';
  }
  function songFoot() {
    var s = S.song;
    var by = [s.addedBy ? T('La agregó ', 'Added by ') + personName(s.addedBy) + ' · ' + when(s.addedAt) : '',
      s.updatedBy && s.rev > 1 ? T('Último cambio: ', 'Last change: ') + personName(s.updatedBy) + ' · ' + stamp(s.updatedAt) : ''].filter(Boolean);
    var h = '<section class="cn-foot cn-noprint"><p class="fam-note">' + by.map(esc).join('<br>') + '</p><div class="fam-row">' +
      '<a class="fam-btn small ghost" href="#/s/' + encodeURIComponent(s.id) + '/editar">' + A.icon.edit + '<span>' + esc(T('Editar', 'Edit')) + '</span></a>';
    if (s.canDelete) {
      h += S.confirm === 'song'
        ? '<span class="cn-confirm">' + esc(T('¿Borrar «' + s.title + '»?', 'Delete "' + s.title + '"?')) + ' <button class="fam-btn small danger" type="button" data-act="songdel">' + esc(T('Sí, borrar', 'Yes, delete')) + '</button> <button class="fam-btn small ghost" type="button" data-act="unconfirm">' + esc(T('No', 'No')) + '</button></span>'
        : '<button class="fam-btn small danger ghost" type="button" data-act="songconfirm">' + A.icon.trash + '<span>' + esc(T('Borrar', 'Delete')) + '</span></button>';
    }
    if (S.admin) h += '<button class="fam-btn small ghost" type="button" data-act="hist">' + A.icon.history + '<span>' + esc(T('Historial', 'History')) + '</span></button>';
    h += '</div>';
    if (S.admin && S.hist) {
      h += '<div class="cn-admin"><h3 class="cn-h3">' + esc(T('Versiones anteriores', 'Earlier versions')) + '</h3>';
      if (!S.hist.length) h += '<p class="fam-note">' + esc(T('Todavía no hay versiones anteriores.', 'No earlier versions yet.')) + '</p>';
      else h += '<ul class="cn-hist">' + S.hist.map(function (v) {
        return '<li><span><b>' + esc(v.title) + '</b><small>' + esc(T('versión ', 'version ') + v.rev + ' · ' + stamp(v.at) + (v.by ? ' · ' + personName(v.by) : '') + ' · ' + T(v.size + ' caracteres', v.size + ' characters')) + '</small></span>' +
          (S.confirm === 'ver:' + v.ver ? '<span class="cn-confirm"><button class="fam-btn small danger" type="button" data-act="restore" data-ver="' + esc(v.ver) + '">' + esc(T('Sí, volver a esta', 'Yes, go back to it')) + '</button> <button class="fam-btn small ghost" type="button" data-act="unconfirm">' + esc(T('No', 'No')) + '</button></span>'
            : '<button class="fam-btn small ghost" type="button" data-act="verconfirm" data-ver="' + esc(v.ver) + '">' + esc(T('Restaurar', 'Restore')) + '</button>') + '</li>';
      }).join('') + '</ul>';
      h += '</div>';
    }
    return h + '</section>';
  }
  function lyricsHtml() {
    return '<section class="cn-lyrics' + (P.mode === 'lyrics' ? ' only' : '') + '" id="cn-lyrics" style="--cn-size:' + Math.max(16, Math.min(22, P.size - 4)) + 'px">' +
      songHtml(S.parsed, { lyricsOnly: P.mode === 'lyrics' }) + '</section>';
  }
  function pageSong() {
    var s = S.song;
    var h = songHead() + tools() + message() + lyricsHtml();
    if (P.mode !== 'lyrics' || !S.parsed.hasChords) h += chordCards();
    else h += '<div class="cn-chords-slot"></div>';
    h += playerHtml() + readerHtml() + melodyHtml() + recsHtml() + songFoot();
    return h;
  }
  // after a transpose or a setting: what depends on it, not the recordings (they may be playing)
  function refreshSong() {
    var a = document.getElementById('cn-tools'), b = document.getElementById('cn-lyrics');
    if (!a || !b) return renderAll();
    a.outerHTML = tools();
    b.outerHTML = lyricsHtml();
    var c = root.querySelector('.cn-chords, .cn-chords-slot');
    if (c) c.outerHTML = P.mode !== 'lyrics' || !S.parsed.hasChords ? chordCards() || '<div class="cn-chords-slot"></div>' : '<div class="cn-chords-slot"></div>';
    renderPlayer();
    var st = document.getElementById('cn-staves');
    if (st) st.innerHTML = stavesHtml();
    showPlaying();
    if (S.atril) renderAtril();
  }

  // ---- music stand ----
  function atrilHtml() {
    var s = S.song, a = S.atril;
    return '<div class="cn-atril' + (P.mode === 'lyrics' ? ' only' : '') + '" id="cn-atril" role="dialog" aria-modal="true" aria-label="' + esc(T('Modo atril: ', 'Music stand: ') + s.title) + '">' +
      '<div class="cn-abar"><button type="button" class="cn-icon" data-act="atril-close" aria-label="' + esc(T('Cerrar el modo atril', 'Close the music stand')) + '">' + A.icon.close + '</button>' +
      '<b class="cn-atitle">' + esc(s.title) + '</b>' +
      '<button type="button" class="cn-icon" data-act="size" data-v="-2" aria-label="' + esc(T('Letra más chica', 'Smaller text')) + '"><span class="cn-aa" aria-hidden="true">A−</span></button>' +
      '<button type="button" class="cn-icon" data-act="size" data-v="2" aria-label="' + esc(T('Letra más grande', 'Bigger text')) + '"><span class="cn-aa big" aria-hidden="true">A+</span></button>' +
      '<button type="button" class="cn-icon' + (a.scroll ? ' on' : '') + '" data-act="scroll" aria-pressed="' + !!a.scroll + '" aria-label="' + esc(a.scroll ? T('Parar el desplazamiento', 'Stop scrolling') : T('Desplazar solo', 'Scroll by itself')) + '">' + (a.scroll ? A.icon.pause : A.icon.play) + '</button>' +
      '<label class="cn-aspeed"><span class="cn-sr">' + esc(T('Velocidad', 'Speed')) + '</span><input type="range" min="4" max="120" step="2" value="' + P.speed + '" data-act="speed" aria-label="' + esc(T('Velocidad del desplazamiento', 'Scrolling speed')) + '"></label></div>' +
      '<div class="cn-apage" id="cn-apage" style="--cn-size:' + P.size + 'px"><h1>' + esc(s.title) + '</h1>' + (s.credit ? '<p class="cn-credit">' + esc(s.credit) + '</p>' : '') +
      (sp().capo ? '<p class="cn-credit">' + esc(T('Cejilla en el traste ', 'Capo on fret ') + sp().capo) + '</p>' : '') +
      '<div class="cn-lyrics">' + songHtml(S.parsed, { lyricsOnly: P.mode === 'lyrics' }) + '</div><div class="cn-aend"></div></div></div>';
  }
  function renderAtril() {
    var old = document.getElementById('cn-atril'), keep = old ? old.querySelector('.cn-apage').scrollTop : 0;
    if (old) old.outerHTML = atrilHtml(); else document.body.insertAdjacentHTML('beforeend', atrilHtml());
    var pg = document.getElementById('cn-apage');
    if (pg) pg.scrollTop = keep;
  }
  function atrilOpen() {
    S.atril = { scroll: false, last: 0, raf: 0, lock: null, acc: 0 };
    document.documentElement.classList.add('cn-atril-on');
    renderAtril();
    var b = document.querySelector('#cn-atril [data-act="atril-close"]'); if (b) b.focus();
    try { if (navigator.wakeLock) navigator.wakeLock.request('screen').then(function (l) { if (S.atril) S.atril.lock = l; else l.release(); }, function () {}); } catch (e) {}
  }
  function atrilClose() {
    var a = S.atril;
    if (!a) return;
    cancelAnimationFrame(a.raf);
    try { if (a.lock) a.lock.release(); } catch (e) {}
    S.atril = null;
    document.documentElement.classList.remove('cn-atril-on');
    var el = document.getElementById('cn-atril'); if (el) el.remove();
    var b = root.querySelector('[data-act="atril"]'); if (b) b.focus();
  }
  function scrollLoop(ts) {
    var a = S.atril;
    if (!a || !a.scroll) return;
    var pg = document.getElementById('cn-apage');
    if (a.last && pg) {
      a.acc += (ts - a.last) / 1000 * P.speed;
      var step = Math.floor(a.acc);
      if (step >= 1) { pg.scrollTop += step; a.acc -= step; }
      if (pg.scrollTop + pg.clientHeight >= pg.scrollHeight - 2) { a.scroll = false; renderAtril(); return; }
    }
    a.last = ts;
    a.raf = requestAnimationFrame(scrollLoop);
  }

  // ---- the editor ----
  function formFrom(s) {
    return s ? { id: s.id, rev: s.rev, kind: s.kind, title: s.title, credit: s.credit, family: s.family, members: s.members.filter(function (m) { return !m.gone; }).map(function (m) { return m.id; }),
      year: s.year ? String(s.year) : '', tags: s.tags.slice(), notes: s.notes, body: s.body, abc: s.abc, album: s.album || '', newTag: '', who: '' }
      : { id: null, rev: 0, kind: 'cancion', title: '', credit: '', family: '', members: [], year: '', tags: [], notes: '', body: '', abc: '', album: '', newTag: '', who: '' };
  }
  function previewHtml() {
    var F = S.form;
    var parsed = E.parseSong(F.body);
    var keep = { parsed: S.parsed, song: S.song };
    S.parsed = parsed; S.song = null;   // as written: no one's transposition
    var h = F.body.trim() ? songHtml(parsed, { lyricsOnly: F.kind === 'poema' && !parsed.hasChords }) : '<p class="fam-note">' + esc(T('Aquí se verá la letra con los acordes.', 'The lyrics with the chords will show here.')) + '</p>';
    S.parsed = keep.parsed; S.song = keep.song;
    if (parsed.chords.length) h += '<p class="fam-note cn-pchords">' + esc(T('Acordes: ', 'Chords: ') + parsed.chords.map(function (c) { return c.text; }).join(' · ')) + '</p>';
    var bad = [];
    parsed.sections.forEach(function (s) { s.lines.forEach(function (l) { (l.parts || []).forEach(function (p) { if (p.c && !E.parseChord(p.c) && !/^\*/.test(p.c) && !/^(N\.?C\.?|x\s*\d+|\d+\s*x|bis|\|+|%)$/i.test(p.c)) bad.push(p.c); }); }); });
    if (bad.length) h += '<p class="fam-note warn">' + esc(T('Esto entre corchetes no parece un acorde (se muestra tal cual): ', 'This in brackets does not look like a chord (shown as it is): ') + bad.slice(0, 6).join(', ')) + '</p>';
    return h;
  }
  function abcPreviewHtml() {
    var F = S.form;
    if (!F.abc.trim()) return '';
    var abc = E.parseAbc(F.abc);
    if (!abc.play.length) return '<p class="fam-note warn">' + esc(T('No encuentro notas. Ejemplo: K:G  y luego  G2 A B | c2 B A |', 'No notes found. Example: K:G  then  G2 A B | c2 B A |')) + '</p>';
    // the box is hidden while empty: measure the panel around it
    var box = document.querySelector('.cn-abcbox');
    return A.staff(abc, { width: box && box.clientWidth > 60 ? box.clientWidth - 40 : 340, label: T('Vista previa de la melodía', 'Melody preview') }) +
      (abc.errors.length ? '<p class="fam-note warn">' + esc(T('No se pudo leer: ', 'Could not read: ') + abc.errors.slice(0, 8).join(' ')) + '</p>' : '');
  }
  function memberChips() {
    var F = S.form;
    return F.members.map(function (id) {
      var p = null;
      S.people.forEach(function (x) { if (x.id === id) p = x; });
      return '<span class="cn-mchip">' + esc(p ? personName(p) : '?') + (p && p.guest ? ' <span class="fam-guest">' + esc(T('invitado', 'guest')) + '</span>' : '') + '<button type="button" data-act="mdel" data-id="' + esc(id) + '" aria-label="' + esc(T('Quitar ', 'Remove ') + (p ? p.name : '')) + '">&times;</button></span>';
    }).join('');
  }
  function pageEdit() {
    var F = S.form;
    var inp = function (k, label, extra, help) {
      return '<div class="cn-field"><label class="cn-lbl" for="cn-f-' + k + '">' + esc(label) + '</label><input class="fam-input" id="cn-f-' + k + '" type="text" data-f="' + k + '" value="' + esc(F[k]) + '"' + (extra || '') + '>' + (help ? '<p class="fam-note">' + esc(help) + '</p>' : '') + '</div>';
    };
    var h = '<section class="fam-sec cn-edit"><h1 class="cn-etitle">' + esc(F.id ? T('Editar', 'Edit') + ': ' + F.title : T('Agregar una canción o un poema', 'Add a song or a poem')) + '</h1>' + message();
    h += '<div class="cn-seg cn-kindsel" role="group" aria-label="' + esc(T('Es una…', 'It is a…')) + '">' + [['cancion', T('Canción', 'Song')], ['poema', T('Poema', 'Poem')]].map(function (k) {
      return '<button type="button" data-act="fkind" data-v="' + k[0] + '" aria-pressed="' + (F.kind === k[0]) + '">' + esc(k[1]) + '</button>';
    }).join('') + '</div>';
    h += inp('title', T('Título', 'Title'), ' maxlength="100" required');
    h += inp('credit', T('De quién es', 'Who it is by'), ' maxlength="120" placeholder="' + esc(T('Letra y música; quién la hizo conocida', 'Words and music; who made it known')) + '"');
    h += inp('family', T('En la familia', 'In the family'), ' maxlength="300" placeholder="' + esc(T('Quién la canta, de dónde viene, cuándo se canta', 'Who sings it, where it comes from, when it is sung')) + '"');
    h += '<div class="cn-field"><label class="cn-lbl" for="cn-f-who">' + esc(T('Personas de la familia (opcional)', 'People in the family (optional)')) + '</label>' +
      '<div class="cn-mchips">' + memberChips() + '</div>' +
      '<div class="cn-inline"><input class="fam-input" id="cn-f-who" type="text" list="cn-people" data-f="who" value="' + esc(F.who) + '" placeholder="' + esc(T('Escribe un nombre', 'Type a name')) + '" autocomplete="off">' +
      '<button class="fam-btn small ghost" type="button" data-act="madd">' + esc(T('Agregar', 'Add')) + '</button></div>' +
      '<datalist id="cn-people">' + S.people.map(function (p) { return '<option value="' + esc(personName(p)) + '"' + (p.guest ? ' label="' + esc(T('invitado', 'guest')) + '"' : '') + '></option>'; }).join('') + '</datalist></div>';
    h += '<div class="cn-grid2">' + inp('year', T('Año en que llegó a la familia', 'Year it came into the family'), ' inputmode="numeric" maxlength="4" placeholder="' + esc(T('por ejemplo 1987', 'for example 1987')) + '"') + '</div>';
    h += '<div class="cn-field"><span class="cn-lbl" id="cn-tags-l">' + esc(T('Ocasiones y etiquetas', 'Occasions and tags')) + '</span><div class="cn-filters" role="group" aria-labelledby="cn-tags-l">' +
      TAGS.concat(F.tags.filter(function (t) { return TAGS.map(E.fold).indexOf(E.fold(t)) < 0; })).map(function (t) {
        var on = F.tags.some(function (x) { return E.fold(x) === E.fold(t); });
        return '<button type="button" class="cn-chip tag" data-act="ftag" data-v="' + esc(t) + '" aria-pressed="' + on + '">' + esc(t) + '</button>';
      }).join('') + '</div><div class="cn-inline"><input class="fam-input" type="text" maxlength="30" data-f="newTag" value="' + esc(F.newTag) + '" placeholder="' + esc(T('Otra etiqueta', 'Another tag')) + '" aria-label="' + esc(T('Otra etiqueta', 'Another tag')) + '">' +
      '<button class="fam-btn small ghost" type="button" data-act="tagadd">' + esc(T('Agregar', 'Add')) + '</button></div></div>';
    h += '<div class="cn-field"><label class="cn-lbl" for="cn-f-body">' + esc(F.kind === 'poema' ? T('El poema (con acordes si se canta)', 'The poem (with chords if it is sung)') : T('Letra con acordes', 'Lyrics with chords')) + '</label>' +
      '<p class="fam-note cn-help">' + esc(T('Pon el acorde entre corchetes justo antes de la sílaba: [Am]Que los ma[E7]tices. Una línea «Estribillo:» antes de una estrofa la marca; {c: lento} es una nota. Acordes en inglés (Am, F#7, Bb/D) o en español (Lam, Fa#7).', 'Put the chord in brackets right before the syllable: [Am]Que los ma[E7]tices. A line "Chorus:" before a stanza labels it; {c: slowly} is a note. Chords in English (Am, F#7, Bb/D) or Spanish (Lam, Fa#7).')) + '</p>' +
      '<div class="cn-editor"><textarea class="fam-input cn-ta" id="cn-f-body" data-f="body" rows="16" spellcheck="false" maxlength="20000">' + esc(F.body) + '</textarea>' +
      '<div class="cn-preview" aria-live="off"><p class="cn-ptitle">' + esc(T('Así se verá', 'How it will look')) + '</p><div class="cn-lyrics" id="cn-preview">' + previewHtml() + '</div></div></div></div>';
    h += '<details class="cn-field cn-abcbox"' + (F.abc ? ' open' : '') + '><summary>' + esc(T('Melodía en notación ABC (opcional)', 'Melody in ABC notation (optional)')) + '</summary>' +
      '<p class="fam-note cn-help">' + esc(T('Cabecera: M:3/4 (compás), L:1/8 (la nota base), Q:1/4=90 (tempo), K:G (tonalidad). Notas: C D E F G A B y c d e … una octava arriba; 2 dura el doble, /2 la mitad; z es silencio; | separa compases; ^ sostenido, _ bemol; |: :| repite.', 'Header: M:3/4 (meter), L:1/8 (the base note), Q:1/4=90 (tempo), K:G (key). Notes: C D E F G A B and c d e … an octave up; 2 is twice as long, /2 half; z is a rest; | separates bars; ^ sharp, _ flat; |: :| repeats.')) + '</p>' +
      '<label class="cn-sr" for="cn-f-abc">' + esc(T('Melodía (ABC)', 'Melody (ABC)')) + '</label><textarea class="fam-input cn-ta mono" id="cn-f-abc" data-f="abc" rows="6" spellcheck="false" maxlength="6000" placeholder="M:3/4&#10;L:1/8&#10;K:G&#10;G2 B2 d2 | c2 A2 F2 | G6 |]">' + esc(F.abc) + '</textarea>' +
      '<div class="cn-staves" id="cn-abcprev">' + abcPreviewHtml() + '</div></details>';
    h += '<div class="cn-field"><label class="cn-lbl" for="cn-f-album">' + esc(T('Álbum de fotos (enlace de Google Fotos)', 'Photo album (Google Photos link)')) + '</label>' +
      '<input class="fam-input" id="cn-f-album" type="url" inputmode="url" data-f="album" value="' + esc(F.album) + '" placeholder="https://photos.app.goo.gl/…" autocomplete="off" spellcheck="false">' +
      '<p class="fam-note">' + esc(T('Opcional. En Google Fotos abre el álbum compartido y toca Compartir → Copiar enlace. Un enlace que llegó por correo también sirve: se guarda sin los datos de quien lo recibió.', 'Optional. In Google Photos open the shared album and tap Share → Copy link. A link that came by email works too: it is kept without the recipient\'s details.')) + '</p></div>';
    h += '<div class="cn-field"><label class="cn-lbl" for="cn-f-notes">' + esc(T('Notas', 'Notes')) + '</label><textarea class="fam-input" id="cn-f-notes" data-f="notes" rows="3" maxlength="2000" placeholder="' + esc(T('Una historia, cómo se baila, quién la enseñó…', 'A story, how it is danced, who taught it…')) + '">' + esc(F.notes) + '</textarea></div>';
    h += '<div class="fam-row cn-esave"><button class="fam-btn" type="button" data-act="save"' + (S.busy ? ' disabled' : '') + '>' + esc(F.id ? T('Guardar cambios', 'Save changes') : T('Guardar', 'Save')) + '</button>' +
      '<a class="fam-btn ghost" href="' + (F.id ? '#/s/' + encodeURIComponent(F.id) : '#/') + '">' + esc(T('Cancelar', 'Cancel')) + '</a>' +
      (S.conflict ? '<button class="fam-btn ghost" type="button" data-act="opennew">' + esc(T('Abrir la versión nueva', 'Open the new version')) + '</button>' : '') + '</div>';
    return h + '</section>';
  }

  // ---- the booklet (print) ----
  function bookletHtml(songs) {
    var keep = { song: S.song, parsed: S.parsed };
    var h = '<div class="cn-book"><section class="cn-cover"><h1>' + esc(T('Canciones y poemas de la familia', 'The family\'s songs and poems')) + '</h1>' + A.logo(160) +
      '<ol class="cn-toc">' + songs.map(function (s) { return '<li>' + esc(s.title) + (s.credit ? ' <small>' + esc(s.credit) + '</small>' : '') + '</li>'; }).join('') + '</ol></section>';
    songs.forEach(function (s) {
      S.song = s; S.parsed = E.parseSong(s.body);
      h += '<article class="cn-bsong"><h2>' + esc(s.title) + '</h2>' + (s.credit ? '<p class="cn-credit">' + esc(s.credit) + '</p>' : '') +
        (sp().capo ? '<p class="cn-credit">' + esc(T('Cejilla: traste ', 'Capo: fret ') + sp().capo) + '</p>' : '') +
        '<div class="cn-lyrics">' + songHtml(S.parsed, {}) + '</div></article>';
    });
    S.song = keep.song; S.parsed = keep.parsed;
    return h + '</div>';
  }
  function printBooklet() {
    var ids = filtered().map(function (s) { return s.id; });
    if (!ids.length) return;
    S.busy = true;
    api('GET', BASE + '?full=1').then(function (d) {
      S.busy = false;
      var byId = {};
      (d.songs || []).forEach(function (s) { byId[s.id] = s; });
      var songs = ids.map(function (id) { return byId[id]; }).filter(function (s) { return s && typeof s.body === 'string'; });
      var old = document.getElementById('cn-print');
      if (old) old.remove();
      document.body.insertAdjacentHTML('beforeend', '<div id="cn-print" class="cn-print">' + bookletHtml(songs) + '</div>');
      document.documentElement.classList.add('cn-printing');
      var done = function () { document.documentElement.classList.remove('cn-printing'); var el = document.getElementById('cn-print'); if (el) el.remove(); window.removeEventListener('afterprint', done); };
      window.addEventListener('afterprint', done);
      window.print();
      if (navigator.webdriver) done();
    }, function (e) { S.busy = false; S.msg = { err: 1, text: errText(e) }; renderAll(); });
  }

  // ---------------------------------------------------------------
  // Render and routes
  // ---------------------------------------------------------------
  function renderAll() {
    document.documentElement.lang = lang() === 'en' ? 'en' : 'es';
    if (S.err) {
      root.innerHTML = top() + '<section class="fam-hello"><h1>' + esc(T('No se pudieron cargar las canciones y poemas', 'The songs and poems could not be loaded')) + '</h1><p>' + esc(T('Revisa la conexión y vuelve a intentarlo.', 'Check the connection and try again.')) + '</p><button class="fam-btn" type="button" data-act="reload">' + esc(T('Recargar', 'Reload')) + '</button></section>';
      return;
    }
    if (S.loading) { root.innerHTML = top() + '<p class="fam-loading">' + esc(T('Cargando…', 'Loading…')) + '</p>'; return; }
    var r = S.route;
    if (r.page === 'song' && S.song) {
      document.title = S.song.title + ' · ' + T('Canciones y poemas', 'Songs & poems');
      root.innerHTML = top('#/') + pageSong();
    } else if (r.page === 'edit' && S.form) {
      document.title = T('Editar · Canciones y poemas', 'Edit · Songs & poems');
      root.innerHTML = top(S.form.id ? '#/s/' + encodeURIComponent(S.form.id) : '#/') + pageEdit();
    } else if (r.page === 'missing') {
      root.innerHTML = top('#/') + '<section class="fam-sec"><p class="fam-empty">' + esc(T('Esa canción ya no está.', 'That song is not here any more.')) + '</p><a class="fam-btn" href="#/">' + esc(T('Volver a canciones y poemas', 'Back to songs and poems')) + '</a></section>';
    } else {
      document.title = T('Canciones y poemas · Familia', 'Songs & poems · Family');
      root.innerHTML = top() + message() + pageList();
    }
  }
  function parseRoute() {
    var h = location.hash.replace(/^#/, '');
    var m;
    if ((m = /^\/s\/([a-z0-9_-]{1,40})\/editar$/.exec(h))) return { page: 'edit', id: m[1] };
    if ((m = /^\/s\/([a-z0-9_-]{1,40})$/.exec(h))) return { page: 'song', id: m[1] };
    if ((m = /^\/s\/([a-z0-9_-]{1,40})\/g\/([a-f0-9]{32})$/.exec(h))) return { page: 'song', id: m[1], rec: m[2] };
    if (h === '/nueva') return { page: 'edit', id: null };
    m = /^\/\?tag=(.*)$/.exec(h);
    return { page: 'list', tag: m ? decodeURIComponent(m[1]) : null };
  }
  function leaveSong() { playStop(); readStop(); melStop(); atrilClose(); S.hist = null; S.confirm = null; S.up = null; S.recEdit = null; }
  function route() {
    var r = parseRoute(), prev = S.route;
    if (prev.page === 'song' && (r.page !== 'song' || r.id !== prev.id)) leaveSong();
    S.route = r; S.msg = r.page === prev.page ? S.msg : null; S.conflict = false;
    if (r.page === 'list') {
      if (r.tag !== null) S.tag = r.tag;
      S.song = null; S.parsed = null; S.abc = null;
      loadList().then(function () { renderAll(); window.scrollTo(0, 0); });
      return;
    }
    if (r.page === 'edit' && !S.list) {
      // the editor's people picker needs the roster (it comes with the list)
      S.loading = true; renderAll();
      loadList().then(function () { if (S.err) return renderAll(); S.route = { page: 'list' }; route(); });
      return;
    }
    if (r.page === 'edit' && !r.id) {
      S.form = formFrom(null); S.song = null;
      renderAll(); window.scrollTo(0, 0);
      var t = document.getElementById('cn-f-title'); if (t) t.focus();
      return;
    }
    S.loading = !S.song || S.song.id !== r.id;
    if (S.loading) renderAll();
    api('GET', BASE + '/songs/' + encodeURIComponent(r.id)).then(function (d) {
      if (parseRoute().id !== r.id) return;
      S.loading = false;
      setSong(d);
      if (r.page === 'edit') S.form = formFrom(S.song);
      renderAll();
      // a link to one recording (from Recuerdos): to it, lit for a moment
      var rec = r.rec ? root.querySelector('[data-rec="' + r.rec + '"]') : null;
      if (rec) { rec.classList.add('flash'); if (rec.scrollIntoView) rec.scrollIntoView({ block: 'center' }); }
      else if (prev.page !== r.page || prev.id !== r.id) window.scrollTo(0, 0);
    }, function (e) {
      S.loading = false;
      if (e && e.status === 404) { S.route = { page: 'missing' }; renderAll(); return; }
      S.err = 1; renderAll();
    });
  }
  function setSong(d) {
    S.song = d.song; S.admin = !!d.admin;
    S.parsed = E.parseSong(S.song.body);
    var abc = S.song.abc ? E.parseAbc(S.song.abc) : null;
    S.abc = abc && abc.play.length ? abc : null;
  }
  function loadList() {
    return api('GET', BASE).then(function (d) {
      S.loading = false; S.list = d.songs || []; S.admin = !!d.admin; S.people = d.people || [];
    }, function () { S.loading = false; S.err = 1; });
  }
  function loadDeleted() {
    api('GET', BASE + '/deleted').then(function (d) { S.deleted = d.deleted || []; if (S.route.page === 'list') renderAll(); }, function () { S.deleted = []; });
  }

  // ---------------------------------------------------------------
  // Actions
  // ---------------------------------------------------------------
  function save() {
    var F = S.form;
    if (S.busy) return;
    var title = String(F.title || '').trim();
    if (!title) { S.msg = { err: 1, text: T('Falta el título.', 'The title is missing.') }; renderAll(); var t = document.getElementById('cn-f-title'); if (t) t.focus(); return; }
    var year = String(F.year || '').trim();
    if (year && !/^\d{4}$/.test(year)) { S.msg = { err: 1, text: T('El año va con cuatro cifras, por ejemplo 1987.', 'The year has four digits, for example 1987.') }; renderAll(); return; }
    var tags = F.tags.slice();
    if (F.newTag && F.newTag.trim()) tags.push(F.newTag.trim().toLowerCase());
    var album = String(F.album || '').trim();
    if (album && AL) {
      var u = AL.normalizeUrl(album);
      if (u.error) { S.msg = { err: 1, text: albumError(u.error) }; renderAll(); var ai = document.getElementById('cn-f-album'); if (ai) ai.focus(); return; }
      album = u.url;
    }
    var body = { kind: F.kind, title: title, credit: F.credit, family: F.family, members: F.members, year: year ? Number(year) : null, tags: tags, notes: F.notes, body: F.body, abc: F.abc, album: album };
    if (F.id) body.rev = F.rev;
    S.busy = true; S.msg = null;
    var req = F.id ? api('PUT', BASE + '/songs/' + encodeURIComponent(F.id), body) : api('POST', BASE + '/songs', body);
    req.then(function (d) {
      S.busy = false; S.form = null; setSong(d);
      S.msg = { text: F.id ? T('Cambios guardados.', 'Changes saved.') : T('¡Guardado! Ya está en canciones y poemas.', 'Saved! It is in songs and poems now.') };
      S.list = null;
      var target = '#/s/' + encodeURIComponent(d.song.id);
      S.route = { page: 'song', id: d.song.id };
      if (location.hash !== target) history.replaceState(null, '', target);
      renderAll(); window.scrollTo(0, 0);
    }, function (e) {
      S.busy = false;
      S.conflict = e && e.status === 409;
      S.msg = { err: 1, text: e && e.status === 400 && e.body && e.body.code ? albumError(e.body.code) : e && e.status === 400 ? T('Revisa: ', 'Check: ') + e.message : errText(e) };
      renderAll();
    });
  }
  function upload() {
    var input = document.getElementById('cn-upfile'), title = document.getElementById('cn-uptitle'), place = document.getElementById('cn-upplace');
    var f = input && input.files && input.files[0];
    var dt = readDate('cn-up');
    S.up = { title: title ? title.value : '', place: place ? place.value : '', date: dt.date || '' };
    if (dt.error) { S.msg = { err: 1, text: dt.error }; refreshMsg(); return; }
    if (!f) { S.msg = { err: 1, text: T('Elige un archivo de audio o video.', 'Choose an audio or video file.') }; refreshMsg(); return; }
    if (f.size > MAX_UPLOAD) { S.msg = { err: 1, text: errText({ status: 413 }) }; refreshMsg(); return; }
    var type = f.type;
    if (!type) {
      var ext = (/\.([a-z0-9]+)$/i.exec(f.name) || [])[1] || '';
      type = { mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', ogg: 'audio/ogg', opus: 'audio/ogg', wav: 'audio/wav', weba: 'audio/webm', mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm' }[ext.toLowerCase()] || '';
    }
    S.up.busy = true; S.up.pct = 0; S.msg = null;
    renderRecs(); refreshMsg();
    var x = new XMLHttpRequest();
    x.open('POST', BASE + '/songs/' + encodeURIComponent(S.song.id) + '/recordings?title=' + encodeURIComponent(S.up.title || '') +
      (S.up.date ? '&date=' + encodeURIComponent(S.up.date) : '') + (String(S.up.place || '').trim() ? '&place=' + encodeURIComponent(String(S.up.place).trim()) : ''));
    x.setRequestHeader('Content-Type', type || 'application/octet-stream');
    x.upload.onprogress = function (ev) {
      if (!ev.lengthComputable || !S.up) return;
      S.up.pct = Math.round(ev.loaded / ev.total * 100);
      var b = root.querySelector('.cn-upbar i'); if (b) b.style.width = S.up.pct + '%';
      var t = root.querySelector('[data-act="upload"] span'); if (t) t.textContent = T('Subiendo… ', 'Uploading… ') + S.up.pct + '%';
    };
    x.onload = function () {
      var d = null;
      try { d = JSON.parse(x.responseText); } catch (e) {}
      S.up = null;
      if (x.status === 200 && d && d.song) {
        S.song = d.song;
        S.msg = { text: T('Grabación agregada.', 'Recording added.') };
      } else S.msg = { err: 1, text: errText({ status: x.status, message: d && d.error }) };
      renderRecs(); refreshMsg();
    };
    x.onerror = function () { S.up = null; S.msg = { err: 1, text: T('No se pudo subir: revisa la conexión.', 'The upload failed: check the connection.') }; renderRecs(); refreshMsg(); };
    x.send(f);
  }
  function refreshMsg() {
    var old = root.querySelector('.cn-msg');
    var html = message();
    if (old) { if (html) old.outerHTML = html; else old.remove(); }
    else if (html) {
      var anchor = document.getElementById('cn-tools') || root.querySelector('.cn-songhead');
      if (anchor) anchor.insertAdjacentHTML('afterend', html);
    }
    var m = root.querySelector('.cn-msg'); if (m && m.scrollIntoView && S.msg && S.msg.err) m.scrollIntoView({ block: 'center' });
  }
  function setLang(l) {
    if (!S.me || (l !== 'es' && l !== 'en') || S.me.lang === l) return;
    S.me.lang = l;
    if (S.route.page === 'song' && S.song) { renderAll(); if (S.atril) renderAtril(); } else renderAll();
    api('PUT', '/api/me', { lang: l }).then(function () {}, function () {});
  }
  var previewTimer = null, abcTimer = null;

  root.addEventListener('click', function (ev) {
    var el = ev.target.closest ? ev.target.closest('[data-act]') : null;
    if (!el || !root.contains(el) || el.tagName === 'SELECT' || el.tagName === 'INPUT') return;
    var a = el.getAttribute('data-act'), id = el.getAttribute('data-id'), v = el.getAttribute('data-v');
    if (a === 'lang') return setLang(el.getAttribute('data-lang'));
    if (a === 'reload') return location.reload();
    if (a === 'unconfirm') { S.confirm = null; if (S.route.page === 'song') { renderRecs(); var f = root.querySelector('.cn-foot'); if (f) f.outerHTML = songFoot(); } return; }
    // list
    if (a === 'kind') { S.kind = v; renderAll(); refocus('[data-act="kind"][data-v="' + v + '"]'); return; }
    if (a === 'tag') { S.tag = E.fold(S.tag) === E.fold(v) ? '' : v; renderAll(); refocus('[data-act="tag"][data-v="' + cssq(v) + '"]'); return; }
    if (a === 'booklet') return printBooklet();
    if (a === 'undelete') {
      api('POST', BASE + '/songs/' + encodeURIComponent(id) + '/restore', { ver: el.getAttribute('data-ver') }).then(function (d) {
        S.deleted = null; S.msg = { text: T('Restaurada.', 'Restored.') }; location.hash = '#/s/' + encodeURIComponent(d.song.id);
      }, function (e) { S.msg = { err: 1, text: errText(e) }; renderAll(); });
      return;
    }
    // a song
    if (a === 'hear') { hear(el.getAttribute('data-c'), el.getAttribute('data-inst')); el.classList.add('hit'); setTimeout(function () { el.classList.remove('hit'); }, 350); return; }
    if (a === 't') { var p = sp(), t = p.t + Number(v); if (t > 11) t -= 12; if (t < -11) t += 12; setSp('t', t); refreshSong(); refocus('[data-act="t"][data-v="' + v + '"]'); return; }
    if (a === 't0') { setSp('t', 0); refreshSong(); refocus('[data-act="t"][data-v="1"]'); return; }
    if (a === 'capo-best') { setSp('capo', Number(v)); refreshSong(); refocus('#cn-capo'); return; }
    if (a === 'acc') { P.acc = v; savePrefs(); refreshSong(); refocus('[data-act="acc"][data-v="' + v + '"]'); return; }
    if (a === 'notation') { P.notation = v; savePrefs(); refreshSong(); refocus('[data-act="notation"][data-v="' + v + '"]'); return; }
    if (a === 'mode') { P.mode = v; savePrefs(); refreshSong(); refocus('[data-act="mode"][data-v="' + v + '"]'); return; }
    if (a === 'inst') { var at = playingAt(); playStop(); P.inst = v; savePrefs(); renderPlayer(); if (at >= 0) playStart(at); refocus('[data-act="inst"][data-v="' + v + '"]'); return; }
    if (a === 'pstart') { playStart(); refocus('#cn-player [data-act="dpause"]'); return; }
    if (a === 'dpause') { playPause(); refocus('#cn-player [data-act="dresume"]'); return; }
    if (a === 'dresume') { playResume(); refocus('#cn-player [data-act="dpause"]'); return; }
    if (a === 'rrate') { P.rate = Number(v) === 0.75 ? 0.75 : 0.9; savePrefs(); renderReader(); refocus('#cn-reader [data-act="rrate"][data-v="' + v + '"]'); return; }
    if (a === 'rstart') { readStart(); refocus('#cn-reader [data-act="rpause"]'); return; }
    if (a === 'rpause') { readPause(); refocus('#cn-reader [data-act="rresume"]'); return; }
    if (a === 'rresume') { readResume(); refocus('#cn-reader [data-act="rpause"]'); return; }
    if (a === 'rstop') { readStop(); refocus('#cn-reader [data-act="rstart"]'); return; }
    if (a === 'pstop') { playStop(); refocus('[data-act="pstart"]'); return; }
    if (a === 'mplay') { melPlay(); refocus('[data-act="mstop"]'); return; }
    if (a === 'mstop') { melStop(); refocus('[data-act="mplay"]'); return; }
    if (a === 'atril') { atrilOpen(); return; }
    if (a === 'print') { window.print(); return; }
    if (a === 'upload') return upload();
    if (a === 'recconfirm') { S.confirm = 'rec:' + id; renderRecs(); refocus('[data-act="recdel"]'); return; }
    if (a === 'recedit') { S.recEdit = id; S.confirm = null; renderRecs(); refocus('#cn-re-title'); return; }
    if (a === 'recedit-no') { var was = S.recEdit; S.recEdit = null; renderRecs(); refocus('[data-act="recedit"][data-id="' + was + '"]'); return; }
    if (a === 'recdel') {
      S.confirm = null;
      api('DELETE', BASE + '/songs/' + encodeURIComponent(S.song.id) + '/recordings/' + encodeURIComponent(id)).then(function (d) {
        S.song = d.song; S.msg = { text: T('Grabación borrada.', 'Recording deleted.') }; renderRecs(); refreshMsg();
      }, function (e) { S.msg = { err: 1, text: errText(e) }; renderRecs(); refreshMsg(); });
      return;
    }
    if (a === 'songconfirm') { S.confirm = 'song'; var ft = root.querySelector('.cn-foot'); if (ft) ft.outerHTML = songFoot(); refocus('[data-act="songdel"]'); return; }
    if (a === 'songdel') {
      S.confirm = null;
      api('DELETE', BASE + '/songs/' + encodeURIComponent(S.song.id)).then(function () {
        leaveSong();
        S.msg = { text: T('Borrada. Un administrador la puede recuperar.', 'Deleted. An admin can bring it back.') }; S.song = null; S.list = null;
        S.route = { page: 'list' }; location.hash = '#/';
      }, function (e) { S.msg = { err: 1, text: errText(e) }; refreshMsg(); });
      return;
    }
    if (a === 'hist') {
      api('GET', BASE + '/songs/' + encodeURIComponent(S.song.id) + '/history').then(function (d) {
        S.hist = d.history || []; var f2 = root.querySelector('.cn-foot'); if (f2) f2.outerHTML = songFoot();
      }, function (e) { S.msg = { err: 1, text: errText(e) }; refreshMsg(); });
      return;
    }
    if (a === 'verconfirm') { S.confirm = 'ver:' + el.getAttribute('data-ver'); var f3 = root.querySelector('.cn-foot'); if (f3) f3.outerHTML = songFoot(); return; }
    if (a === 'restore') {
      S.confirm = null;
      api('POST', BASE + '/songs/' + encodeURIComponent(S.song.id) + '/restore', { ver: el.getAttribute('data-ver') }).then(function (d) {
        setSong(d); S.hist = null; S.msg = { text: T('Volvió a la versión anterior.', 'Back to the earlier version.') }; renderAll();
      }, function (e) { S.msg = { err: 1, text: errText(e) }; refreshMsg(); });
      return;
    }
    // the editor
    if (a === 'fkind') { S.form.kind = v; renderAll(); refocus('[data-act="fkind"][data-v="' + v + '"]'); return; }
    if (a === 'ftag') {
      var F = S.form, has = F.tags.some(function (x) { return E.fold(x) === E.fold(v); });
      F.tags = has ? F.tags.filter(function (x) { return E.fold(x) !== E.fold(v); }) : F.tags.concat([v]);
      el.setAttribute('aria-pressed', String(!has));
      return;
    }
    if (a === 'tagadd') {
      var nt = String(S.form.newTag || '').trim().toLowerCase();
      if (nt && !S.form.tags.some(function (x) { return E.fold(x) === E.fold(nt); }) && S.form.tags.length < 10) S.form.tags.push(nt);
      S.form.newTag = ''; renderAll(); refocus('[data-f="newTag"]'); return;
    }
    if (a === 'madd') {
      var w = E.fold(S.form.who), hit = null;
      S.people.forEach(function (p) { if (!hit && (E.fold(personName(p)) === w || E.fold(p.name) === w)) hit = p; });
      if (!hit) S.people.forEach(function (p) { if (!hit && w && (E.fold(p.name).indexOf(w) >= 0 || E.fold(p.nick || '') === w)) hit = p; });
      if (hit && S.form.members.indexOf(hit.id) < 0 && S.form.members.length < 30) S.form.members.push(hit.id);
      S.form.who = hit ? '' : S.form.who;
      if (!hit) S.msg = { err: 1, text: T('No encuentro a esa persona en la familia.', 'That person is not in the family list.') }; else S.msg = null;
      renderAll(); refocus('#cn-f-who'); return;
    }
    if (a === 'mdel') { S.form.members = S.form.members.filter(function (x) { return x !== id; }); renderAll(); refocus('#cn-f-who'); return; }
    if (a === 'save') return save();
    if (a === 'opennew') { S.form = null; S.song = null; S.conflict = false; route(); return; }
  });
  function cssq(s) { return String(s).replace(/["\\]/g, '\\$&'); }
  function refocus(sel) { var el = root.querySelector(sel); if (el) el.focus(); }

  root.addEventListener('input', function (ev) {
    var t = ev.target;
    if (!t || !t.getAttribute) return;
    var a = t.getAttribute('data-act');
    if (a === 'q') {
      S.q = t.value;
      var box = document.getElementById('cn-items'); if (box) box.innerHTML = listItems();
      var c = document.getElementById('cn-count'); if (c) c.textContent = countText();
      return;
    }
    if (a === 'bpm') {
      setSp('bpm', Number(t.value) === ((S.parsed && S.parsed.meta.tempo) || PATTERNS[patFor()].bpm) ? 0 : Number(t.value));
      var o = document.getElementById('cn-bpm-out'); if (o) o.textContent = t.value;
      if (S.play) { var keep = S.play.cur; playStop(); playStart(); if (keep >= 0) { /* starts again from the top */ } }
      return;
    }
    var f = t.getAttribute('data-f');
    if (f && S.form) {
      S.form[f] = t.value;
      if (f === 'body') { clearTimeout(previewTimer); previewTimer = setTimeout(function () { var p = document.getElementById('cn-preview'); if (p) p.innerHTML = previewHtml(); }, 120); }
      if (f === 'abc') { clearTimeout(abcTimer); abcTimer = setTimeout(function () { var p = document.getElementById('cn-abcprev'); if (p) p.innerHTML = abcPreviewHtml(); }, 200); }
      if (f === 'title') { var h = root.querySelector('.cn-etitle'); if (h && S.form.id) h.textContent = T('Editar', 'Edit') + ': ' + t.value; }
    }
  });
  root.addEventListener('change', function (ev) {
    var t = ev.target;
    if (!t || !t.getAttribute) return;
    var a = t.getAttribute('data-act');
    if (a === 'capo') { setSp('capo', Number(t.value) || 0); refreshSong(); refocus('#cn-capo'); return; }
    if (a === 'pattern' && PATTERNS[t.value]) { var at = playingAt(); playStop(); P.pattern = t.value; setSp('pat', t.value); renderPlayer(); if (at >= 0) playStart(at); refocus('#cn-pattern'); return; }
    if (a === 'bars') { P.bars = Number(t.value) || 1; savePrefs(); refocus('#cn-bars'); return; }
    if (a === 'names') { P.names = !!t.checked; savePrefs(); var st = document.getElementById('cn-staves'); if (st) st.innerHTML = stavesHtml(); return; }
  });
  // a recording's title, date and place (who added it, or an admin)
  root.addEventListener('submit', function (ev) {
    var f = ev.target;
    if (!f || !f.getAttribute || f.getAttribute('data-act') !== 'recsave') return;
    ev.preventDefault();
    var id = f.getAttribute('data-id'), dt = readDate('cn-re');
    if (dt.error) { S.msg = { err: 1, text: dt.error }; refreshMsg(); return; }
    var t = document.getElementById('cn-re-title'), pl = document.getElementById('cn-re-place');
    api('PUT', BASE + '/songs/' + encodeURIComponent(S.song.id) + '/recordings/' + encodeURIComponent(id), { title: t ? t.value : '', date: dt.date || null, place: pl ? pl.value : '' }).then(function (d) {
      S.song = d.song; S.recEdit = null; S.msg = { text: T('Grabación guardada.', 'Recording saved.') }; renderRecs(); refreshMsg();
      refocus('[data-act="recedit"][data-id="' + id + '"]');
    }, function (e) { S.msg = { err: 1, text: errText(e) }; refreshMsg(); });
  });
  root.addEventListener('keydown', function (ev) {
    var t = ev.target;
    if (ev.key !== 'Enter' || !t || !t.getAttribute) return;
    var f = t.getAttribute('data-f');
    if (f === 'newTag') { ev.preventDefault(); var b = root.querySelector('[data-act="tagadd"]'); if (b) b.click(); }
    else if (f === 'who') { ev.preventDefault(); var c = root.querySelector('[data-act="madd"]'); if (c) c.click(); }
  });
  root.addEventListener('toggle', function (ev) {
    var t = ev.target;
    if (t && t.getAttribute && t.getAttribute('data-more') === 'deleted' && t.open && !S.deleted) loadDeleted();
  }, true);

  // the music stand lives outside the page's root (a full-screen layer)
  document.addEventListener('click', function (ev) {
    var box = document.getElementById('cn-atril');
    var el = ev.target.closest ? ev.target.closest('[data-act]') : null;
    if (!box || !el || !box.contains(el)) return;
    var a = el.getAttribute('data-act');
    if (a === 'atril-close') return atrilClose();
    if (a === 'size') { P.size = Math.max(16, Math.min(56, P.size + Number(el.getAttribute('data-v')))); savePrefs(); var pg = document.getElementById('cn-apage'); if (pg) pg.style.setProperty('--cn-size', P.size + 'px'); return; }
    if (a === 'scroll') {
      S.atril.scroll = !S.atril.scroll; S.atril.last = 0; S.atril.acc = 0;
      renderAtril();
      if (S.atril.scroll) S.atril.raf = requestAnimationFrame(scrollLoop);
      var b = document.querySelector('#cn-atril [data-act="scroll"]'); if (b) b.focus();
      return;
    }
    if (a === 'hear') { hear(el.getAttribute('data-c')); return; }
  });
  document.addEventListener('input', function (ev) {
    var t = ev.target;
    if (t && t.getAttribute && t.getAttribute('data-act') === 'speed' && S.atril) { P.speed = Number(t.value); savePrefs(); }
  });
  document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && S.atril) atrilClose(); });
  // the bottom bar lives outside the page's root too
  document.addEventListener('click', function (ev) {
    var box = document.getElementById('cn-dock');
    var el = ev.target.closest ? ev.target.closest('[data-act]') : null;
    if (!box || !el || !box.contains(el)) return;
    var a = el.getAttribute('data-act');
    if (a === 'dpause') { if (S.play) playPause(); else readPause(); }
    else if (a === 'dresume') { if (S.play) playResume(); else readResume(); }
    else if (a === 'dstop') { playStop(); readStop(); var b = root.querySelector('[data-act="pstart"], [data-act="rstart"]'); if (b) b.focus(); }
    else if (a === 'dfollow') followAgain();
  });
  // Scrolling by hand while something plays: the page stops following it (until "Seguir la letra").
  function handScroll(ev) {
    if (!S.follow || !((S.play && !S.play.paused) || (S.read && !S.read.paused))) return;
    if (ev.type === 'keydown') {
      var t = ev.target, k = ev.key;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].indexOf(k) < 0) return;
      if (k === ' ' && t && t.closest && t.closest('button, a')) return;
    }
    S.follow = false;
    renderDock();
  }
  window.addEventListener('wheel', handScroll, { passive: true });
  window.addEventListener('touchmove', handScroll, { passive: true });
  window.addEventListener('keydown', handScroll);
  var resizeTimer = null;
  window.addEventListener('resize', function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () {
      var st = document.getElementById('cn-staves'); if (st && S.abc) st.innerHTML = stavesHtml();
      var ap = document.getElementById('cn-abcprev'); if (ap && S.form) ap.innerHTML = abcPreviewHtml();
    }, 200);
  });
  window.addEventListener('hashchange', route);

  function elsewhere() {
    root.innerHTML = '<section class="fam-hello"><h1>Canciones y poemas</h1>' +
      '<p>Esta página es parte del sitio de la familia en zavalaguzman.com. · This page belongs to the family site at zavalaguzman.com.</p>' +
      '<a class="fam-btn" href="index.html">Ir a las apps · Go to the apps</a></section>';
  }

  // ---------------------------------------------------------------
  // Start
  // ---------------------------------------------------------------
  if (typeof zsFamilySite !== 'function' || !zsFamilySite() || !E || !A) { elsewhere(); return; }
  var me = typeof zsFamilyMe === 'function' ? zsFamilyMe() : null;
  if (!me) { S.err = 1; S.loading = false; renderAll(); return; }
  S.me = { id: me.id, name: me.name, lang: me.lang || 'es', isAdmin: !!me.isAdmin };
  PREF_KEY = 'zs_cancionero_' + me.id;
  loadPrefs();
  S.route = { page: 'start' };
  renderAll();
  route();
})();
