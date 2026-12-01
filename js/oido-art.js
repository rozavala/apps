/* ================================================================
   OÍDO Y RITMO — hand-built SVG art (js/oido-art.js)
   Trino the songbird, the game pictures, the drum, the answer
   pictures, and the music itself: a rhythm on a one-line staff (with
   the kid's taps under it) and notes on a treble staff. Every
   function returns an SVG string of our own static markup.
   ================================================================ */

var OidoArt = (function () {
  'use strict';

  var uid = 0;
  function U(p) { uid++; return p + uid; }
  function svg(vb, w, h, body, label) {
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + vb + '"' + (w ? ' width="' + w + '"' : '') + (h ? ' height="' + h + '"' : '') +
      (label ? ' role="img" aria-label="' + String(label).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;') + '"' : ' aria-hidden="true" focusable="false"') + '>' + body + '</svg>';
  }
  function lin(id, x1, y1, x2, y2, stops) {
    return '<linearGradient id="' + id + '" x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '">' +
      stops.map(function (s) { return '<stop offset="' + s[0] + '" stop-color="' + s[1] + '"/>'; }).join('') + '</linearGradient>';
  }
  function rad(id, cx, cy, r, stops) {
    return '<radialGradient id="' + id + '" cx="' + cx + '" cy="' + cy + '" r="' + r + '">' +
      stops.map(function (s) { return '<stop offset="' + s[0] + '" stop-color="' + s[1] + '"/>'; }).join('') + '</radialGradient>';
  }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

  var INK = '#1e2a4a', CORAL = '#e8664a', TEAL = '#0f8a8a', GOLD = '#d99a1e';
  var OK = '#15803d', NEAR = '#c26a06', BAD = '#c62828';

  // A small eighth note (decoration), head at (x, y).
  function noteGlyph(x, y, s, color, flag) {
    var r = 'rotate(-22 ' + x + ' ' + y + ')';
    return '<g fill="' + color + '" stroke="' + color + '">' +
      '<ellipse cx="' + x + '" cy="' + y + '" rx="' + 5.2 * s + '" ry="' + 3.8 * s + '" transform="' + r + '" stroke="none"/>' +
      '<line x1="' + (x + 4.6 * s) + '" y1="' + (y - 1 * s) + '" x2="' + (x + 4.6 * s) + '" y2="' + (y - 22 * s) + '" stroke-width="' + 1.8 * s + '" stroke-linecap="round"/>' +
      (flag === false ? '' : '<path d="M' + (x + 4.6 * s) + ' ' + (y - 22 * s) + ' c ' + 2 * s + ' ' + 5 * s + ' ' + 9 * s + ' ' + 6 * s + ' ' + 6 * s + ' ' + 15 * s + '" fill="none" stroke-width="' + 2 * s + '" stroke-linecap="round"/>') +
      '</g>';
  }

  // ── Trino, the songbird ────────────────────────────────────────────
  function bird(size, opts) {
    opts = opts || {};
    var b = U('bb'), w = U('bw'), be = U('bbe');
    var sing = opts.sing !== false;
    var body =
      '<defs>' + lin(b, 0, 0, 0, 1, [[0, '#6f95ea'], [1, '#3d63c9']]) + lin(w, 0, 0, 1, 1, [[0, '#4a6fd6'], [1, '#2a4aa6']]) +
      rad(be, 0.45, 0.35, 0.7, [[0, '#fff3e0'], [1, '#ffc98f']]) + '</defs>' +
      '<ellipse cx="58" cy="108" rx="30" ry="5" fill="#1e2a4a" opacity=".12"/>' +
      // tail
      '<path d="M30 70 L8 58 L12 72 L6 82 L32 80 Z" fill="' + '#2f52b3' + '"/>' +
      // legs
      '<g stroke="#e0892e" stroke-width="3.2" stroke-linecap="round" fill="none"><path d="M52 92 L50 105 M50 105 l-6 2 M50 105 l5 2"/><path d="M66 92 L66 105 M66 105 l-6 2 M66 105 l6 1"/></g>' +
      // body and belly
      '<ellipse cx="56" cy="70" rx="32" ry="27" fill="url(#' + b + ')"/>' +
      '<ellipse cx="66" cy="78" rx="21" ry="17" fill="url(#' + be + ')"/>' +
      // head
      '<circle cx="76" cy="44" r="21" fill="url(#' + b + ')"/>' +
      '<path d="M66 26 q4 -10 12 -6 q-6 2 -5 8 Z" fill="#3d63c9"/>' +
      // wing
      '<path d="M34 62 C 44 52 62 56 64 70 C 60 84 44 86 34 78 Z" fill="url(#' + w + ')"/>' +
      '<path d="M40 70 q10 -4 18 2 M40 76 q9 -3 16 2" stroke="#9fb6f2" stroke-width="1.6" fill="none" stroke-linecap="round"/>' +
      // eye and cheek
      '<circle cx="81" cy="40" r="6.4" fill="#fff"/><circle cx="82.5" cy="40.5" r="3.6" fill="' + INK + '"/><circle cx="83.8" cy="39" r="1.2" fill="#fff"/>' +
      '<circle cx="80" cy="52" r="3.6" fill="#ff9aa2" opacity=".75"/>' +
      // beak (open when singing)
      (sing
        ? '<path d="M94 42 L110 38 L95 47 Z" fill="#f29a2e"/><path d="M95 48 L108 53 L93 52 Z" fill="#d97a14"/>'
        : '<path d="M94 43 L109 46 L94 50 Z" fill="#f29a2e"/>') +
      (sing ? noteGlyph(112, 26, 0.75, CORAL) + noteGlyph(100, 14, 0.6, TEAL) : '');
    return svg('0 0 124 116', size, Math.round(size * 116 / 124), body, opts.label);
  }

  // ── The elephant (low sounds) ─────────────────────────────────────
  function elephant(size) {
    var g = U('el');
    var body = '<defs>' + lin(g, 0, 0, 0, 1, [[0, '#a7b0bf'], [1, '#7d8799']]) + '</defs>' +
      '<ellipse cx="60" cy="104" rx="40" ry="5" fill="#1e2a4a" opacity=".12"/>' +
      '<ellipse cx="54" cy="66" rx="36" ry="26" fill="url(#' + g + ')"/>' +
      '<g fill="#7d8799"><rect x="26" y="78" width="12" height="24" rx="5"/><rect x="44" y="80" width="12" height="22" rx="5"/><rect x="62" y="80" width="12" height="22" rx="5"/><rect x="76" y="76" width="12" height="26" rx="5"/></g>' +
      '<path d="M18 62 q-8 4 -6 14" stroke="#7d8799" stroke-width="3" fill="none" stroke-linecap="round"/>' +
      '<circle cx="88" cy="48" r="20" fill="url(#' + g + ')"/>' +
      '<path d="M100 56 C 110 66 108 84 112 92 q4 4 -2 6 C 100 92 98 72 92 64 Z" fill="#8b95a7"/>' +
      '<path d="M76 34 C 60 30 56 56 70 64 C 78 66 82 56 80 46 Z" fill="#b9c1cf" stroke="#8b95a7" stroke-width="1.5"/>' +
      '<circle cx="94" cy="44" r="3.2" fill="' + INK + '"/><circle cx="95" cy="43" r="1" fill="#fff"/>' +
      '<path d="M98 60 q6 2 7 -2" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round"/>';
    return svg('0 0 124 112', size, Math.round(size * 112 / 124), body);
  }

  // ── The drum the kid taps ─────────────────────────────────────────
  function drum(size) {
    var head = U('dh'), rim = U('dr');
    var lugs = '';
    for (var i = 0; i < 10; i++) {
      var a = i * Math.PI * 2 / 10, x = 100 + Math.cos(a) * 93, y = 100 + Math.sin(a) * 93;
      lugs += '<rect x="' + (x - 5).toFixed(1) + '" y="' + (y - 9).toFixed(1) + '" width="10" height="18" rx="3" fill="#c7cdd8" stroke="#8d96a8" stroke-width="1.2" transform="rotate(' + (a * 180 / Math.PI + 90).toFixed(1) + ' ' + x.toFixed(1) + ' ' + y.toFixed(1) + ')"/>';
    }
    var body = '<defs>' + rad(head, 0.42, 0.38, 0.65, [[0, '#fffdf6'], [0.7, '#f6ecd6'], [1, '#e6d5b1']]) +
      lin(rim, 0, 0, 1, 1, [[0, '#f04f4f'], [1, '#a61b2b']]) + '</defs>' +
      '<circle cx="100" cy="100" r="96" fill="url(#' + rim + ')"/>' + lugs +
      '<circle cx="100" cy="100" r="84" fill="#e9eef5" stroke="#9aa3b5" stroke-width="2"/>' +
      '<circle cx="100" cy="100" r="78" fill="url(#' + head + ')"/>' +
      '<circle cx="100" cy="100" r="22" fill="none" stroke="#d9c69c" stroke-width="2" stroke-dasharray="3 5" opacity=".8"/>';
    return svg('0 0 200 200', size, size, body);
  }

  // ── Game pictures (home cards) ────────────────────────────────────
  function staffLines(x, y, w, gap, color) {
    var s = '';
    for (var i = 0; i < 5; i++) s += '<line x1="' + x + '" y1="' + (y + i * gap) + '" x2="' + (x + w) + '" y2="' + (y + i * gap) + '" stroke="' + (color || '#9aa3b5') + '" stroke-width="1.2"/>';
    return s;
  }
  function head(x, y, color, rx) {
    return '<ellipse cx="' + x + '" cy="' + y + '" rx="' + (rx || 5.4) + '" ry="' + ((rx || 5.4) * 0.74) + '" transform="rotate(-20 ' + x + ' ' + y + ')" fill="' + color + '"/>';
  }
  function game(id, size) {
    var b = '', g1 = U('g');
    switch (id) {
      case 'rhythm':
        b = '<defs>' + lin(g1, 0, 0, 0, 1, [[0, '#f26b5b'], [1, '#b8323a']]) + '</defs>' +
          '<ellipse cx="32" cy="50" rx="22" ry="7" fill="#1e2a4a" opacity=".12"/>' +
          '<path d="M10 26 v16 c0 6 10 9 22 9 s22 -3 22 -9 v-16 Z" fill="url(#' + g1 + ')"/>' +
          '<path d="M12 30 l8 16 l8 -16 l8 16 l8 -16 l8 16" stroke="#fde7c2" stroke-width="1.6" fill="none"/>' +
          '<ellipse cx="32" cy="26" rx="22" ry="8" fill="#fbf4e4" stroke="#c9b48a" stroke-width="1.5"/>' +
          '<g stroke="#8a5a2b" stroke-width="3.4" stroke-linecap="round"><line x1="14" y1="6" x2="30" y2="22"/><line x1="52" y1="4" x2="38" y2="21"/></g>' +
          '<circle cx="14" cy="6" r="3.2" fill="#c98b4b"/><circle cx="52" cy="4" r="3.2" fill="#c98b4b"/>';
        break;
      case 'highlow':
        b = '<path d="M6 32 H58" stroke="#c9d2e3" stroke-width="2" stroke-dasharray="3 4"/>' +
          '<g transform="translate(30 0) scale(.26)">' + birdBody() + '</g>' +
          '<g transform="translate(2 34) scale(.24)">' + elephantBody() + '</g>';
        break;
      case 'same':
        b = '<rect x="4" y="12" width="56" height="40" rx="10" fill="#eef6f6"/>' +
          head(18, 36, TEAL, 6) + '<line x1="23.5" y1="35" x2="23.5" y2="18" stroke="' + TEAL + '" stroke-width="2"/>' +
          '<g stroke="' + INK + '" stroke-width="3" stroke-linecap="round"><line x1="28" y1="29" x2="36" y2="29"/><line x1="28" y1="35" x2="36" y2="35"/></g>' +
          head(44, 36, CORAL, 6) + '<line x1="49.5" y1="35" x2="49.5" y2="18" stroke="' + CORAL + '" stroke-width="2"/>';
        break;
      case 'direction':
        b = '<path d="M6 54 H20 V42 H34 V30 H48 V18 H58" fill="none" stroke="#c9d2e3" stroke-width="3" stroke-linejoin="round"/>' +
          head(13, 49, TEAL, 5) + head(27, 37, TEAL, 5) + head(41, 25, TEAL, 5) +
          '<path d="M10 30 L40 8" stroke="' + CORAL + '" stroke-width="3.2" stroke-linecap="round"/><path d="M33 7 L42 7 L39 15" fill="none" stroke="' + CORAL + '" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>';
        break;
      case 'echo':
        b = keysMini(6, 28, 52, 26) +
          '<path d="M22 20 q10 -10 20 0" stroke="' + CORAL + '" stroke-width="2.6" fill="none" stroke-linecap="round"/>' +
          '<path d="M16 14 q16 -14 32 0" stroke="' + CORAL + '" stroke-width="2.6" fill="none" stroke-linecap="round" opacity=".55"/>';
        break;
      case 'interval':
        b = staffLines(4, 16, 56, 7) + head(22, 44, INK, 5) + head(40, 30, INK, 5) +
          '<line x1="10" y1="51" x2="16" y2="51" stroke="#9aa3b5" stroke-width="1.2"/>' +
          '<path d="M50 44 h4 v-14 h-4" fill="none" stroke="' + CORAL + '" stroke-width="2.4"/>' +
          '<text x="56" y="13" font-family="Baloo 2, Nunito, sans-serif" font-weight="800" font-size="13" fill="' + CORAL + '" text-anchor="middle">5</text>';
        break;
      case 'chord':
        b = staffLines(4, 16, 56, 7) + head(30, 37, TEAL, 5.2) + head(30, 30, TEAL, 5.2) + head(30, 23, TEAL, 5.2) +
          '<line x1="35" y1="36" x2="35" y2="6" stroke="' + TEAL + '" stroke-width="2"/>' +
          '<circle cx="50" cy="52" r="8" fill="#ffd54a"/><path d="M46 53 q4 4 8 0" stroke="' + INK + '" stroke-width="1.6" fill="none" stroke-linecap="round"/>' +
          '<circle cx="47.3" cy="50" r="1" fill="' + INK + '"/><circle cx="52.7" cy="50" r="1" fill="' + INK + '"/>';
        break;
      case 'strum':
        b = '<g transform="translate(-6 2) scale(.27)">' + guitarBody(U('gw')) + '</g>' +
          '<path d="M46 10 v18 M40 22 l6 6 6 -6" stroke="' + CORAL + '" stroke-width="3.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>' +
          '<path d="M56 54 v-18 M50 42 l6 -6 6 6" stroke="' + TEAL + '" stroke-width="3.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>';
        break;
      case 'gchange':
        b = miniBox(3, 12, [3, 2, 0, 0, 0, 3], TEAL) + miniBox(37, 12, [-1, 3, 2, 0, 1, 0], CORAL) +
          '<path d="M27 6 q5 -4 10 0" stroke="' + INK + '" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M34 3 l3 3 -4 1.5" stroke="' + INK + '" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>';
        break;
    }
    return svg('0 0 64 64', size, size, b);
  }
  // A tiny chord box (frets: low E to high E) for the game picture.
  function miniBox(x, y, frets, color) {
    var w = 24, rh = 9, s = '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + (rh * 4) + '" rx="2" fill="#fffdf6" stroke="#c9b48a" stroke-width="1"/>' +
      '<rect x="' + x + '" y="' + (y - 1.5) + '" width="' + w + '" height="3" fill="' + INK + '"/>';
    for (var r = 1; r < 4; r++) s += '<line x1="' + x + '" y1="' + (y + r * rh) + '" x2="' + (x + w) + '" y2="' + (y + r * rh) + '" stroke="#9aa3b5" stroke-width=".8"/>';
    for (var i = 0; i < 6; i++) s += '<line x1="' + (x + i * w / 5) + '" y1="' + y + '" x2="' + (x + i * w / 5) + '" y2="' + (y + rh * 4) + '" stroke="#8a6a3c" stroke-width=".9"/>';
    frets.forEach(function (f, i) { if (f > 0) s += '<circle cx="' + (x + i * w / 5) + '" cy="' + (y + (f - 0.5) * rh) + '" r="3" fill="' + color + '"/>'; });
    return s;
  }

  // ── The guitar (the strum pad) ───────────────────────────────────
  // A steel-string acoustic seen from the front: spruce top with a
  // binding, rosette and sound hole, pickguard, bridge, and six strings
  // (bronze-wound basses, plain trebles) over the sound hole.
  function guitarBody(gid, withStrings) {
    var s = '<defs>' + lin(gid, 0, 0, 1, 1, [[0, '#f6dca6'], [0.6, '#e2b46b'], [1, '#b97a35']]) + '</defs>' +
      // neck and fretboard
      '<rect x="84" y="0" width="32" height="80" rx="3" fill="#7a4a2a"/>' +
      '<rect x="87" y="0" width="26" height="80" fill="#3a2418"/>' +
      [16, 34, 50, 64].map(function (y) { return '<rect x="87" y="' + y + '" width="26" height="1.6" fill="#c9ced6"/>'; }).join('') +
      '<circle cx="100" cy="42" r="2.2" fill="#efe9dc"/>' +
      // body: binding (dark), then the top
      '<ellipse cx="100" cy="112" rx="61" ry="52" fill="#5a321a"/><ellipse cx="100" cy="182" rx="79" ry="58" fill="#5a321a"/>' +
      '<ellipse cx="100" cy="112" rx="57" ry="48" fill="url(#' + gid + ')"/><ellipse cx="100" cy="182" rx="75" ry="54" fill="url(#' + gid + ')"/>' +
      // rosette and sound hole
      '<circle cx="100" cy="128" r="31" fill="none" stroke="#c98b4b" stroke-width="1.6"/>' +
      '<circle cx="100" cy="128" r="27.5" fill="none" stroke="#6b3d1e" stroke-width="3"/>' +
      '<circle cx="100" cy="128" r="23" fill="#24150d"/>' +
      // pickguard
      '<path d="M118 146 c14 0 24 10 22 22 c-2 10 -14 14 -22 8 c-6 -4 -4 -12 -2 -18 z" fill="#3a2418" opacity=".85"/>' +
      // bridge and saddle
      '<rect x="68" y="196" width="64" height="12" rx="4" fill="#3b2416"/>' +
      '<rect x="78" y="199" width="44" height="2.4" rx="1" fill="#efe6d2"/>' +
      [0, 1, 2, 3, 4, 5].map(function (i) { return '<circle cx="' + (85 + i * 6) + '" cy="204" r="1.6" fill="#efe6d2"/>'; }).join('');
    if (withStrings !== false) {
      for (var i = 0; i < 6; i++) {
        var w = (2.2 - i * 0.3).toFixed(2), col = i < 4 ? '#b48a4c' : '#c9ced6';
        s += '<line class="or-gstr" x1="' + (90 + i * 4) + '" y1="0" x2="' + (85 + i * 6) + '" y2="200" stroke="' + col + '" stroke-width="' + w + '"/>';
      }
    }
    return s;
  }
  function guitar(size, opts) {
    opts = opts || {};
    var h = Math.round(size * 250 / 200);
    return svg('0 0 200 250', size, h, guitarBody(U('gb'), opts.strings), opts.label);
  }

  // ── A piano keyboard with notes marked (two octaves from C4) ─────
  // notes: MIDI numbers to mark. Used to show a guitar chord's notes
  // on the piano.
  function keys(notes, opts) {
    opts = opts || {};
    var lo = 60, whites = [], kw = 16, H = 64, s = '';
    for (var m = lo; m < lo + 24; m++) if ([0, 2, 4, 5, 7, 9, 11].indexOf(m % 12) >= 0) whites.push(m);
    var W = whites.length * kw;
    var on = {};
    (notes || []).forEach(function (m) { on[m] = 1; });
    whites.forEach(function (m, i) {
      s += '<rect x="' + (i * kw + 0.5) + '" y="0.5" width="' + (kw - 1) + '" height="' + (H - 1) + '" rx="2" fill="#fff" stroke="' + INK + '" stroke-width="1"/>';
      if (on[m]) s += '<circle cx="' + (i * kw + kw / 2) + '" cy="' + (H - 12) + '" r="5.4" fill="' + CORAL + '"/>';
    });
    whites.forEach(function (m, i) {
      if ([0, 2, 5, 7, 9].indexOf(m % 12) < 0) return;
      var b = m + 1, x = (i + 1) * kw - kw * 0.32;
      s += '<rect x="' + x + '" y="0.5" width="' + (kw * 0.64) + '" height="' + (H * 0.6) + '" rx="1.6" fill="' + INK + '"/>';
      if (on[b]) s += '<circle cx="' + (x + kw * 0.32) + '" cy="' + (H * 0.6 - 7) + '" r="4.4" fill="' + CORAL + '"/>';
    });
    return svg('0 0 ' + W + ' ' + H, null, null, s, opts.label);
  }
  // bodies reused inside the small game picture
  function birdBody() {
    return '<ellipse cx="56" cy="70" rx="32" ry="27" fill="#4f75d8"/><ellipse cx="66" cy="78" rx="21" ry="17" fill="#ffd3a1"/>' +
      '<circle cx="76" cy="44" r="21" fill="#4f75d8"/><path d="M30 70 L8 58 L12 72 L6 82 L32 80 Z" fill="#2f52b3"/>' +
      '<circle cx="82" cy="40" r="5" fill="#fff"/><circle cx="83" cy="40.5" r="3" fill="' + INK + '"/>' +
      '<path d="M94 42 L110 38 L95 47 Z" fill="#f29a2e"/><path d="M95 48 L108 53 L93 52 Z" fill="#d97a14"/>';
  }
  function elephantBody() {
    return '<ellipse cx="54" cy="66" rx="36" ry="26" fill="#95a0b2"/>' +
      '<g fill="#7d8799"><rect x="26" y="78" width="12" height="24" rx="5"/><rect x="76" y="76" width="12" height="26" rx="5"/></g>' +
      '<circle cx="88" cy="48" r="20" fill="#95a0b2"/><path d="M100 56 C 110 66 108 84 112 92 q4 4 -2 6 C 100 92 98 72 92 64 Z" fill="#8b95a7"/>' +
      '<path d="M76 34 C 60 30 56 56 70 64 C 78 66 82 56 80 46 Z" fill="#b9c1cf"/><circle cx="94" cy="44" r="3.2" fill="' + INK + '"/>';
  }
  function keysMini(x, y, w, h) {
    var s = '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="3" fill="#fff" stroke="' + INK + '" stroke-width="1.6"/>';
    var kw = w / 7;
    for (var i = 1; i < 7; i++) s += '<line x1="' + (x + i * kw) + '" y1="' + y + '" x2="' + (x + i * kw) + '" y2="' + (y + h) + '" stroke="' + INK + '" stroke-width="1.1"/>';
    [1, 2, 4, 5, 6].forEach(function (i) { s += '<rect x="' + (x + i * kw - kw * 0.3) + '" y="' + y + '" width="' + kw * 0.6 + '" height="' + h * 0.58 + '" rx="1.2" fill="' + INK + '"/>'; });
    return s;
  }

  // ── Answer pictures ───────────────────────────────────────────────
  function choice(kind, size) {
    var b = '';
    switch (kind) {
      case 'high': return bird(size, { sing: true });
      case 'low': return elephant(size);
      case 'same':
        b = head(26, 44, TEAL, 10) + '<line x1="35" y1="42" x2="35" y2="10" stroke="' + TEAL + '" stroke-width="3"/>' +
          '<g stroke="' + INK + '" stroke-width="4" stroke-linecap="round"><line x1="48" y1="34" x2="62" y2="34"/><line x1="48" y1="44" x2="62" y2="44"/></g>' +
          head(80, 44, TEAL, 10) + '<line x1="89" y1="42" x2="89" y2="10" stroke="' + TEAL + '" stroke-width="3"/>';
        return svg('0 0 104 60', size, Math.round(size * 60 / 104), b);
      case 'diff':
        b = head(26, 48, TEAL, 10) + '<line x1="35" y1="46" x2="35" y2="14" stroke="' + TEAL + '" stroke-width="3"/>' +
          '<g stroke="' + INK + '" stroke-width="4" stroke-linecap="round"><line x1="48" y1="30" x2="62" y2="30"/><line x1="48" y1="40" x2="62" y2="40"/><line x1="60" y1="22" x2="50" y2="48"/></g>' +
          head(80, 24, CORAL, 10) + '<line x1="89" y1="22" x2="89" y2="-4" stroke="' + CORAL + '" stroke-width="3"/>';
        return svg('0 -6 104 66', size, Math.round(size * 66 / 104), b);
      case 'up': case 'down': case 'hill': case 'valley': {
        var ys = { up: [50, 38, 26, 14], down: [14, 26, 38, 50], hill: [48, 22, 22, 48], valley: [16, 42, 42, 16] }[kind];
        if (kind === 'hill') ys = [48, 28, 14, 30, 48];
        if (kind === 'valley') ys = [14, 34, 48, 32, 14];
        var n = ys.length, xs = ys.map(function (_, i) { return 14 + i * (76 / (n - 1)); });
        var path = 'M' + xs.map(function (x, i) { return x + ' ' + ys[i]; }).join(' L');
        b = '<path d="' + path + '" fill="none" stroke="#c9d2e3" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>' +
          xs.map(function (x, i) { return head(x, ys[i], i === n - 1 ? CORAL : TEAL, 7); }).join('');
        // arrow on the last segment
        var x1 = xs[n - 2], y1 = ys[n - 2], x2 = xs[n - 1], y2 = ys[n - 1], a = Math.atan2(y2 - y1, x2 - x1);
        var tx = x2 + Math.cos(a) * 14, ty = y2 + Math.sin(a) * 14;
        b += '<path d="M' + (tx - Math.cos(a - 0.5) * 9).toFixed(1) + ' ' + (ty - Math.sin(a - 0.5) * 9).toFixed(1) + ' L' + tx.toFixed(1) + ' ' + ty.toFixed(1) + ' L' + (tx - Math.cos(a + 0.5) * 9).toFixed(1) + ' ' + (ty - Math.sin(a + 0.5) * 9).toFixed(1) + '" fill="none" stroke="' + CORAL + '" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>';
        return svg('0 0 112 64', size, Math.round(size * 64 / 112), b);
      }
      case 'major':
        b = '<g stroke="#f0a71a" stroke-width="4" stroke-linecap="round">' +
          [0, 45, 90, 135, 180, 225, 270, 315].map(function (d) { var a = d * Math.PI / 180; return '<line x1="' + (40 + Math.cos(a) * 26).toFixed(1) + '" y1="' + (40 + Math.sin(a) * 26).toFixed(1) + '" x2="' + (40 + Math.cos(a) * 35).toFixed(1) + '" y2="' + (40 + Math.sin(a) * 35).toFixed(1) + '"/>'; }).join('') + '</g>' +
          '<circle cx="40" cy="40" r="20" fill="#ffd54a" stroke="#f0a71a" stroke-width="2"/>' +
          '<circle cx="33" cy="36" r="2.4" fill="' + INK + '"/><circle cx="47" cy="36" r="2.4" fill="' + INK + '"/>' +
          '<path d="M30 45 q10 10 20 0" stroke="' + INK + '" stroke-width="2.6" fill="none" stroke-linecap="round"/>';
        return svg('0 0 80 80', size, size, b);
      case 'minor':
        b = '<path d="M18 46 a14 14 0 0 1 8 -25 a18 18 0 0 1 32 4 a12 12 0 0 1 4 23 Z" fill="#c6d3ea" stroke="#8ea2c6" stroke-width="2" stroke-linejoin="round"/>' +
          '<circle cx="33" cy="34" r="2.2" fill="' + INK + '"/><circle cx="47" cy="34" r="2.2" fill="' + INK + '"/>' +
          '<path d="M33 44 q7 -6 14 0" stroke="' + INK + '" stroke-width="2.4" fill="none" stroke-linecap="round"/>' +
          '<g fill="#5b8bd9"><path d="M26 56 q-3 6 0 8 q3 -2 0 -8 Z"/><path d="M40 60 q-3 6 0 8 q3 -2 0 -8 Z"/><path d="M54 56 q-3 6 0 8 q3 -2 0 -8 Z"/></g>';
        return svg('0 0 80 80', size, size, b);
    }
    return '';
  }

  // ── Stars, flame, check ───────────────────────────────────────────
  function star(on, size) {
    var g = U('st');
    return svg('0 0 24 24', size, size,
      (on ? '<defs>' + lin(g, 0, 0, 0, 1, [[0, '#ffe27a'], [1, '#f2a81d']]) + '</defs>' : '') +
      '<path d="M12 2.2l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17l-5.9 3.3 1.3-6.6L2.5 9.1l6.6-.8z" fill="' + (on ? 'url(#' + g + ')' : '#e5e7ee') + '" stroke="' + (on ? '#c98a10' : '#c9ccd8') + '" stroke-width="1.2" stroke-linejoin="round"/>');
  }
  function flame(size, lit) {
    var g = U('fl');
    return svg('0 0 40 48', size, Math.round(size * 1.2),
      '<defs>' + lin(g, 0, 0, 0, 1, lit ? [[0, '#ffd166'], [0.6, '#f77f2a'], [1, '#e0482e']] : [[0, '#d9dce5'], [1, '#b8bdcb']]) + '</defs>' +
      '<path d="M20 2 C 26 12 36 18 34 31 C 32 42 26 46 20 46 C 12 46 6 40 6 31 C 6 22 12 20 14 12 C 17 17 18 20 20 22 C 22 16 22 9 20 2 Z" fill="url(#' + g + ')"/>' +
      (lit ? '<path d="M20 24 C 24 30 27 33 26 38 C 25 43 22 44 20 44 C 16 44 14 41 14 38 C 14 33 18 31 20 24 Z" fill="#fff2b3" opacity=".9"/>' : ''));
  }

  // ── A rhythm on a one-line staff ──────────────────────────────────
  // pattern: from OidoEngine.buildPattern. opts:
  //   marks: per onset 'ok'|'early'|'late'|'miss' (colours the notes)
  //   taps:  the kid's taps in beats, drawn as dots under the staff
  //          ({ t, extra } — extra taps are red)
  //   now:   index of the note being played (a glow), or -1
  //   syl:   true to write ta / ti-ti under the notes
  //   hidden: true for grey boxes in place of the notes (before a try),
  //           'blank' for an empty staff
  //   rowBeats: beats per line (4 puts each bar on its own line, for a
  //           phone); the default is all on one line
  function rhythm(p, opts) {
    opts = opts || {};
    var beats = p.beats, rb = Math.min(beats, opts.rowBeats || beats), rows = Math.ceil(beats / rb);
    var unit = rb > 4 ? 46 : 64, x0 = 52, rowH = opts.taps ? 126 : 104;
    var W = x0 + rb * unit + 18, H = rows * rowH + 4;
    var s = '';
    function rowOf(at) { return Math.min(rows - 1, Math.max(0, Math.floor(at / rb))); }
    function xOf(at, r) { return x0 + (at - r * rb) * unit + 10; }
    for (var r = 0; r < rows; r++) {
      var Y = 58 + r * rowH, last = r === rows - 1;
      for (var b = 0; b < rb && r * rb + b < beats; b++) {
        s += '<text x="' + (x0 + b * unit + 6) + '" y="' + (Y - 44) + '" font-size="11" font-weight="700" fill="#9aa3b5" font-family="Nunito, sans-serif">' + ((r * rb + b) % 4 + 1) + '</text>';
      }
      s += '<line x1="' + (x0 - 40) + '" y1="' + Y + '" x2="' + (W - 8) + '" y2="' + Y + '" stroke="#5b6479" stroke-width="1.6"/>';
      if (r === 0) s += '<g font-family="Georgia, \'Times New Roman\', serif" font-weight="700" font-size="22" fill="' + INK + '" text-anchor="middle">' +
        '<text x="' + (x0 - 26) + '" y="' + (Y - 4) + '">4</text><text x="' + (x0 - 26) + '" y="' + (Y + 18) + '">4</text></g>';
      for (var bl = 4; bl < rb; bl += 4) s += '<line x1="' + (x0 + bl * unit - 6) + '" y1="' + (Y - 20) + '" x2="' + (x0 + bl * unit - 6) + '" y2="' + (Y + 20) + '" stroke="#5b6479" stroke-width="1.6"/>';
      s += '<line x1="' + (W - 14) + '" y1="' + (Y - 20) + '" x2="' + (W - 14) + '" y2="' + (Y + 20) + '" stroke="#5b6479" stroke-width="1.6"/>';
      if (last) s += '<line x1="' + (W - 9) + '" y1="' + (Y - 20) + '" x2="' + (W - 9) + '" y2="' + (Y + 20) + '" stroke="#5b6479" stroke-width="4"/>';
    }

    var onsetIdx = -1;
    var rs = p.toks.map(function (t) { return rowOf(t.at); });
    var xs = p.toks.map(function (t, i) { return xOf(t.at, rs[i]); });
    p.toks.forEach(function (t, i) {
      var x = xs[i], Y = 58 + rs[i] * rowH, stemTop = Y - 34, color = INK, glow = false;
      if (!t.rest) {
        onsetIdx++;
        var mk = opts.marks && opts.marks[onsetIdx];
        if (mk) color = mk === 'ok' ? OK : mk === 'miss' ? BAD : NEAR;
        if (opts.now === onsetIdx) glow = true;
      }
      if (opts.hidden) {
        if (!t.rest && opts.hidden !== 'blank') s += '<rect x="' + (x - 9) + '" y="' + (Y - 14) + '" width="18" height="22" rx="5" fill="' + (glow ? '#ffd9cf' : '#e9ecf3') + '"/>';
        return;
      }
      var g = '';
      if (glow) g += '<circle cx="' + x + '" cy="' + (Y - 10) + '" r="20" fill="#ffd9cf" opacity=".85"/>';
      if (t.rest) {
        g += restGlyph(t.t, x, Y, color);
      } else {
        var hollow = t.t === 'h' || t.t === 'hd' || t.t === 'w';
        g += '<ellipse cx="' + x + '" cy="' + Y + '" rx="7.2" ry="5.2" transform="rotate(-20 ' + x + ' ' + Y + ')" fill="' + (hollow ? '#fff' : color) + '" stroke="' + color + '" stroke-width="' + (hollow ? 2.4 : 0) + '"/>';
        if (t.t !== 'w') g += '<line x1="' + (x + 6.4) + '" y1="' + (Y - 2) + '" x2="' + (x + 6.4) + '" y2="' + stemTop + '" stroke="' + color + '" stroke-width="2"/>';
        if (t.t === 'qd' || t.t === 'hd') g += '<circle cx="' + (x + 14) + '" cy="' + (Y - 3) + '" r="2.6" fill="' + color + '"/>';
        if (t.t === 'e' && !t.beam) g += '<path d="M' + (x + 6.4) + ' ' + stemTop + ' c 1 6 10 8 8 18" fill="none" stroke="' + color + '" stroke-width="2.6" stroke-linecap="round"/>';
        if (t.beam === 'start' && p.toks[i + 1]) {
          var x2 = xs[i + 1] + 6.4;
          g += '<path d="M' + (x + 5.4) + ' ' + stemTop + ' H' + (x2 + 1) + ' v6 H' + (x + 5.4) + ' Z" fill="' + INK + '"/>';
        }
      }
      if (opts.syl && t.syl) {
        g += '<text x="' + x + '" y="' + (Y + 30) + '" font-size="12" font-weight="800" text-anchor="middle" fill="' + (t.rest ? '#9aa3b5' : '#5b6479') + '" font-family="Nunito, sans-serif">' + esc(t.syl) + '</text>';
      }
      s += g;
    });
    // the kid's taps, on a time line under the music
    if (opts.taps) {
      for (var tr = 0; tr < rows; tr++) {
        var ty0 = 58 + tr * rowH + 50;
        s += '<line x1="' + (x0 + 10 - unit * 0.5) + '" y1="' + ty0 + '" x2="' + (W - 14) + '" y2="' + ty0 + '" stroke="#d6dbe6" stroke-width="2" stroke-linecap="round"/>';
      }
      p.onsets.forEach(function (at) {
        var r = rowOf(at), x = xOf(at, r), ty = 58 + r * rowH + 50;
        s += '<line x1="' + x + '" y1="' + (ty - 6) + '" x2="' + x + '" y2="' + (ty + 6) + '" stroke="#b5bccb" stroke-width="2"/>';
      });
      opts.taps.forEach(function (tp) {
        var r = rowOf(tp.t + 0.3), tx = xOf(tp.t, r), ty = 58 + r * rowH + 50;
        if (tx < 4 || tx > W - 4) return;
        s += '<circle cx="' + tx.toFixed(1) + '" cy="' + ty + '" r="5.2" fill="' + (tp.extra ? BAD : TEAL) + '" stroke="#fff" stroke-width="1.5"/>';
      });
    }
    return svg('0 0 ' + W + ' ' + H, null, null, s, opts.label);
  }
  function restGlyph(t, x, Y, color) {
    if (t === 'Rq') return '<path d="M' + (x - 3) + ' ' + (Y - 22) + ' l7 9 l-6 7 l7 9 c-6 -3 -10 0 -6 6 c-8 -4 -6 -12 2 -9 l-6 -8 l6 -7 Z" fill="' + color + '" stroke="' + color + '" stroke-width="1.2" stroke-linejoin="round"/>';
    if (t === 'Re') return '<circle cx="' + (x - 2) + '" cy="' + (Y - 10) + '" r="3.2" fill="' + color + '"/><path d="M' + (x - 2) + ' ' + (Y - 8) + ' q6 1 8 -3 L' + (x + 1) + ' ' + (Y + 10) + '" fill="none" stroke="' + color + '" stroke-width="2.2" stroke-linecap="round"/>';
    if (t === 'Rh') return '<rect x="' + (x - 8) + '" y="' + (Y - 7) + '" width="16" height="7" fill="' + color + '"/>';
    return '';
  }

  // ── Notes on a treble staff ───────────────────────────────────────
  // notes: [{ m: midi, color, label }] spaced evenly; spell: optional
  // [{ letter, oct, acc }] to write a note with a sharp or a flat.
  // E4 sits on the bottom line; each letter step is half a space.
  var LETTER_OF_PC = { 0: [0, 0], 1: [0, 1], 2: [1, 0], 3: [1, 1], 4: [2, 0], 5: [3, 0], 6: [3, 1], 7: [4, 0], 8: [4, 1], 9: [5, 0], 10: [5, 1], 11: [6, 0] };
  function stepOf(letter, oct) { return (oct * 7 + letter) - (4 * 7 + 2); }  // 0 = E4
  function clef(x, top, gap) {
    // a hand-drawn G clef; its curl wraps the G line (second from bottom)
    var k = gap / 10;
    return '<path transform="translate(' + x + ' ' + (top - 12 * k) + ') scale(' + k + ')" d="M14 92 C 9 93 6 88 10 85 C 14 82 18 87 15 90 M15 90 L 19 14 C 20 5 28 4 27 14 C 26 24 12 32 8 44 C 4 56 10 66 19 66 C 28 66 30 55 23 51 C 16 47 9 54 14 60" fill="none" stroke="' + INK + '" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>';
  }
  function sharpGlyph(x, y, color) {
    return '<g stroke="' + color + '" stroke-linecap="round"><line x1="' + (x - 2) + '" y1="' + (y - 9) + '" x2="' + (x - 2) + '" y2="' + (y + 9) + '" stroke-width="1.4"/><line x1="' + (x + 2) + '" y1="' + (y - 10) + '" x2="' + (x + 2) + '" y2="' + (y + 8) + '" stroke-width="1.4"/>' +
      '<line x1="' + (x - 5) + '" y1="' + (y - 2) + '" x2="' + (x + 5) + '" y2="' + (y - 5) + '" stroke-width="2.6"/><line x1="' + (x - 5) + '" y1="' + (y + 5) + '" x2="' + (x + 5) + '" y2="' + (y + 2) + '" stroke-width="2.6"/></g>';
  }
  function flatGlyph(x, y, color) {
    return '<path d="M' + (x - 2) + ' ' + (y - 14) + ' V' + (y + 5) + ' c 4 -2 9 -5 7 -8 c -2 -3 -6 -1 -7 1" fill="none" stroke="' + color + '" stroke-width="1.8" stroke-linecap="round"/>';
  }
  function staff(notes, opts) {
    opts = opts || {};
    var gap = 10, top = 34, n = notes.length, step = opts.step || 46, x0 = 58;
    var W = x0 + n * step + 10, H = opts.labels ? 150 : 128;
    var bottom = top + 4 * gap;   // E4 line
    var s = staffLines(8, top, W - 16, gap, '#5b6479') + clef(10, top, gap);
    notes.forEach(function (nt, i) {
      var letter, oct, acc = 0;
      if (nt.spell) { letter = nt.spell.letter; oct = nt.spell.oct; acc = nt.spell.acc; }
      else {
        var pc = ((nt.m % 12) + 12) % 12, lo = LETTER_OF_PC[pc];
        letter = lo[0]; acc = lo[1]; oct = Math.floor(nt.m / 12) - 1;
      }
      var st = stepOf(letter, oct), y = bottom - st * gap / 2, x = x0 + i * step + step / 2;
      var color = nt.color || INK;
      // ledger lines below (C4 and lower) and above (A5 and higher)
      for (var ly = bottom + gap; ly <= y + 0.1; ly += gap) s += '<line x1="' + (x - 11) + '" y1="' + ly + '" x2="' + (x + 11) + '" y2="' + ly + '" stroke="#5b6479" stroke-width="1.4"/>';
      for (var uy = top - gap; uy >= y - 0.1; uy -= gap) s += '<line x1="' + (x - 11) + '" y1="' + uy + '" x2="' + (x + 11) + '" y2="' + uy + '" stroke="#5b6479" stroke-width="1.4"/>';
      if (acc > 0) s += sharpGlyph(x - 16, y, color);
      if (acc < 0) s += flatGlyph(x - 16, y, color);
      s += '<ellipse cx="' + x + '" cy="' + y + '" rx="6.6" ry="4.8" transform="rotate(-20 ' + x + ' ' + y + ')" fill="' + color + '"/>';
      var up = st < 4;   // below the middle line: stem up
      if (!opts.noStems) {
        s += up ? '<line x1="' + (x + 5.8) + '" y1="' + (y - 1.5) + '" x2="' + (x + 5.8) + '" y2="' + (y - 33) + '" stroke="' + color + '" stroke-width="1.8"/>'
                : '<line x1="' + (x - 5.8) + '" y1="' + (y + 1.5) + '" x2="' + (x - 5.8) + '" y2="' + (y + 33) + '" stroke="' + color + '" stroke-width="1.8"/>';
      }
      if (opts.labels && nt.label) s += '<text x="' + x + '" y="' + (H - 8) + '" font-size="14" font-weight="800" text-anchor="middle" fill="' + color + '" font-family="Nunito, sans-serif">' + esc(nt.label) + '</text>';
    });
    if (opts.harmonic && n === 2) { /* drawn as two notes; the caller says "together" */ }
    return svg('0 0 ' + W + ' ' + H, null, null, s, opts.label);
  }

  return {
    bird: bird, elephant: elephant, drum: drum, game: game, choice: choice, star: star, flame: flame, guitar: guitar, keys: keys,
    rhythm: rhythm, staff: staff, noteGlyph: noteGlyph, COLORS: { INK: INK, CORAL: CORAL, TEAL: TEAL, GOLD: GOLD, OK: OK, NEAR: NEAR, BAD: BAD }
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = OidoArt;
