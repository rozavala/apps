/* ================================================================
   PEQUES — hand-built SVG art (js/peques-art.js)
   Soft, round pictures for 2- and 3-year-olds: eight farm animals,
   balloons, shapes, everyday things, a bush to hide behind, bubbles
   and the activity pictures. Every function returns an SVG string of
   our own static markup (no images, no emoji as the picture).
   ================================================================ */

var PequesArt = (function () {
  'use strict';

  var uid = 0;
  function U(p) { uid++; return 'pq' + p + uid; }
  var INK = '#3b2a20';
  function svg(vb, size, body, label) {
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + vb + '"' + (size ? ' width="' + size + '" height="' + size + '"' : '') +
      (label ? ' role="img" aria-label="' + String(label).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;') + '"' : ' aria-hidden="true" focusable="false"') +
      '>' + body + '</svg>';
  }
  function lin(id, stops, x2, y2) {
    return '<linearGradient id="' + id + '" x1="0" y1="0" x2="' + (x2 == null ? 0 : x2) + '" y2="' + (y2 == null ? 1 : y2) + '">' +
      stops.map(function (s) { return '<stop offset="' + s[0] + '" stop-color="' + s[1] + '"/>'; }).join('') + '</linearGradient>';
  }
  function rad(id, stops) {
    return '<radialGradient id="' + id + '" cx=".38" cy=".32" r=".75">' +
      stops.map(function (s) { return '<stop offset="' + s[0] + '" stop-color="' + s[1] + '"/>'; }).join('') + '</radialGradient>';
  }
  // Friendly eyes: a dark pupil with a white glint.
  function eye(x, y, r) {
    r = r || 4.2;
    return '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + INK + '"/><circle cx="' + (x + r * 0.35) + '" cy="' + (y - r * 0.4) + '" r="' + (r * 0.36) + '" fill="#fff"/>';
  }
  function cheeks(x1, x2, y, c) {
    return '<ellipse cx="' + x1 + '" cy="' + y + '" rx="5" ry="3.2" fill="' + (c || '#f4a6a0') + '" opacity=".7"/><ellipse cx="' + x2 + '" cy="' + y + '" rx="5" ry="3.2" fill="' + (c || '#f4a6a0') + '" opacity=".7"/>';
  }
  function smile(x, y, w, open) {
    if (open) return '<path d="M' + (x - w) + ' ' + y + ' q' + w + ' ' + (w * 1.1) + ' ' + (2 * w) + ' 0 z" fill="#7a2f2a" stroke="' + INK + '" stroke-width="2.2" stroke-linejoin="round"/>';
    return '<path d="M' + (x - w) + ' ' + y + ' q' + w + ' ' + (w * 0.8) + ' ' + (2 * w) + ' 0" fill="none" stroke="' + INK + '" stroke-width="2.6" stroke-linecap="round"/>';
  }
  var S = ' stroke="' + INK + '" stroke-width="2.6" stroke-linejoin="round"';

  // ── Animals (viewBox 0 0 120 120) ─────────────────────────────────
  // opts.open: mouth open (making its sound).
  function animal(id, size, opts) {
    opts = opts || {};
    var o = !!opts.open, b = '', g = U('a');
    switch (id) {
      case 'cow':
        b = '<defs>' + rad(g, [[0, '#ffffff'], [1, '#ece6dc']]) + '</defs>' +
          '<path d="M22 40 q-14 -6 -16 4 q8 8 20 4z" fill="#f3ebe0"' + S + '/><path d="M98 40 q14 -6 16 4 q-8 8 -20 4z" fill="#f3ebe0"' + S + '/>' +
          '<path d="M38 26 q-4 -14 6 -16 q-2 8 2 14z" fill="#e8d6a8"' + S + '/><path d="M82 26 q4 -14 -6 -16 q2 8 -2 14z" fill="#e8d6a8"' + S + '/>' +
          '<ellipse cx="60" cy="56" rx="38" ry="40" fill="url(#' + g + ')"' + S + '/>' +
          '<path d="M30 40 q8 -16 22 -10 q-2 14 -16 18 q-6 -2 -6 -8z" fill="#4a3a33"/><path d="M84 58 q12 -6 12 8 q-6 8 -12 2z" fill="#4a3a33"/>' +
          eye(46, 52) + eye(74, 52) +
          '<ellipse cx="60" cy="84" rx="28" ry="20" fill="#f7b8b0"' + S + '/>' +
          '<ellipse cx="50" cy="82" rx="4" ry="5.5" fill="#b4625a"/><ellipse cx="70" cy="82" rx="4" ry="5.5" fill="#b4625a"/>' +
          (o ? '<ellipse cx="60" cy="96" rx="9" ry="5" fill="#7a2f2a"/>' : '<path d="M52 95 q8 5 16 0" fill="none" stroke="' + INK + '" stroke-width="2.4" stroke-linecap="round"/>');
        break;
      case 'dog':
        b = '<defs>' + rad(g, [[0, '#f2c98c'], [1, '#d89a52']]) + '</defs>' +
          '<path d="M26 34 q-18 4 -16 34 q2 14 14 10 q8 -20 10 -38z" fill="#8a5a33"' + S + '/>' +
          '<path d="M94 34 q18 4 16 34 q-2 14 -14 10 q-8 -20 -10 -38z" fill="#8a5a33"' + S + '/>' +
          '<ellipse cx="60" cy="60" rx="36" ry="38" fill="url(#' + g + ')"' + S + '/>' +
          '<path d="M66 30 q14 -4 18 10 q-6 10 -18 6z" fill="#fbe7c8" opacity=".9"/>' +
          eye(46, 54) + eye(74, 54) +
          '<ellipse cx="60" cy="78" rx="20" ry="15" fill="#fbe7c8"' + S + '/>' +
          '<path d="M52 70 q8 -6 16 0 q-2 8 -8 9 q-6 -1 -8 -9z" fill="' + INK + '"/>' +
          (o ? '<path d="M50 84 q10 14 20 0z" fill="#7a2f2a"' + S + '/><path d="M55 88 q5 8 10 0" fill="#f07c84"/>'
             : '<path d="M60 79 v5 M52 86 q8 6 16 0" fill="none" stroke="' + INK + '" stroke-width="2.4" stroke-linecap="round"/>') +
          cheeks(38, 82, 70);
        break;
      case 'cat':
        b = '<defs>' + rad(g, [[0, '#ffd39a'], [1, '#f0a050']]) + '</defs>' +
          '<path d="M26 50 L22 14 L52 32z" fill="#f0a050"' + S + '/><path d="M94 50 L98 14 L68 32z" fill="#f0a050"' + S + '/>' +
          '<path d="M30 40 L28 24 L44 34z" fill="#f7b8b0"/><path d="M90 40 L92 24 L76 34z" fill="#f7b8b0"/>' +
          '<ellipse cx="60" cy="62" rx="38" ry="34" fill="url(#' + g + ')"' + S + '/>' +
          '<path d="M50 30 q2 8 -2 14 M60 28 v14 M70 30 q-2 8 2 14" stroke="#c97a2e" stroke-width="3" fill="none" stroke-linecap="round"/>' +
          eye(46, 58, 4.8) + eye(74, 58, 4.8) +
          '<path d="M56 70 h8 l-4 5z" fill="#e0707c"' + S.replace('2.6', '1.6') + '/>' +
          (o ? '<path d="M54 78 q6 10 12 0z" fill="#7a2f2a" stroke="' + INK + '" stroke-width="2"/>' : '<path d="M60 75 q-5 6 -10 2 M60 75 q5 6 10 2" fill="none" stroke="' + INK + '" stroke-width="2.2" stroke-linecap="round"/>') +
          '<g stroke="' + INK + '" stroke-width="1.8" stroke-linecap="round"><path d="M36 70 h-18 M36 75 l-16 5 M84 70 h18 M84 75 l16 5"/></g>' +
          cheeks(40, 80, 72);
        break;
      case 'duck':
        b = '<defs>' + rad(g, [[0, '#fff4a8'], [1, '#f3cf2e']]) + '</defs>' +
          '<path d="M20 84 q-6 -26 22 -30 q34 -4 52 8 q10 -8 16 -2 q-4 12 -12 16 q-8 18 -40 20 q-30 2 -38 -12z" fill="url(#' + g + ')"' + S + '/>' +
          '<path d="M44 76 q16 10 34 -2" fill="none" stroke="#d1a91c" stroke-width="3" stroke-linecap="round"/>' +
          '<circle cx="42" cy="38" r="22" fill="url(#' + g + ')"' + S + '/>' +
          eye(48, 34, 4) +
          (o ? '<path d="M60 38 l20 -6 l-4 6 l4 6 l-20 0z" fill="#f08a24"' + S + '/>' : '<path d="M60 38 q14 -4 20 2 q-6 6 -20 4z" fill="#f08a24"' + S + '/>') +
          cheeks(38, 38, 46, '#f6b36a');
        break;
      case 'sheep':
        b = '<defs>' + rad(g, [[0, '#ffffff'], [1, '#e9e6f0']]) + '</defs>' +
          '<g fill="url(#' + g + ')"' + S + '>' +
          '<circle cx="34" cy="44" r="16"/><circle cx="60" cy="34" r="18"/><circle cx="86" cy="44" r="16"/><circle cx="28" cy="68" r="15"/>' +
          '<circle cx="92" cy="68" r="15"/><circle cx="44" cy="88" r="16"/><circle cx="76" cy="88" r="16"/><circle cx="60" cy="62" r="28"/></g>' +
          '<path d="M38 58 q-14 -2 -16 8 q8 4 18 0z" fill="#5c4b47"' + S + '/><path d="M82 58 q14 -2 16 8 q-8 4 -18 0z" fill="#5c4b47"' + S + '/>' +
          '<ellipse cx="60" cy="68" rx="20" ry="24" fill="#5c4b47"' + S + '/>' +
          '<circle cx="51" cy="62" r="4.6" fill="#fff"/><circle cx="69" cy="62" r="4.6" fill="#fff"/>' + eye(52, 62, 2.8) + eye(70, 62, 2.8) +
          (o ? '<ellipse cx="60" cy="82" rx="6" ry="5" fill="#7a2f2a" stroke="#fff" stroke-width="1.4"/>' : '<path d="M54 80 q6 4 12 0" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/>') +
          '<g fill="#fff"' + S + '><circle cx="52" cy="44" r="9"/><circle cx="68" cy="44" r="9"/><circle cx="60" cy="40" r="9"/></g>';
        break;
      case 'chick':
        b = '<defs>' + rad(g, [[0, '#fff6b0'], [1, '#f7d23a']]) + '</defs>' +
          '<path d="M30 70 q-16 -4 -18 8 q10 4 20 0z" fill="#f2c624"' + S + '/><path d="M90 70 q16 -4 18 8 q-10 4 -20 0z" fill="#f2c624"' + S + '/>' +
          '<ellipse cx="60" cy="66" rx="36" ry="38" fill="url(#' + g + ')"' + S + '/>' +
          '<path d="M56 30 q-2 -12 6 -14 M60 30 q4 -12 10 -10" fill="none" stroke="' + INK + '" stroke-width="2.6" stroke-linecap="round"/>' +
          eye(48, 58) + eye(72, 58) +
          (o ? '<path d="M52 68 l8 -4 l8 4 l-8 4z M52 70 l8 8 l8 -8" fill="#f08a24"' + S.replace('2.6', '2') + '/>' : '<path d="M52 68 l8 -4 l8 4 l-8 6z" fill="#f08a24"' + S.replace('2.6', '2') + '/>') +
          cheeks(40, 80, 72, '#f6a06a') +
          '<path d="M48 104 v8 M44 112 h8 M72 104 v8 M68 112 h8" stroke="#e8891e" stroke-width="3" stroke-linecap="round"/>';
        break;
      case 'pig':
        b = '<defs>' + rad(g, [[0, '#ffd6dc'], [1, '#f39aaa']]) + '</defs>' +
          '<path d="M28 40 L20 16 L50 28z" fill="#f39aaa"' + S + '/><path d="M92 40 L100 16 L70 28z" fill="#f39aaa"' + S + '/>' +
          '<ellipse cx="60" cy="62" rx="40" ry="36" fill="url(#' + g + ')"' + S + '/>' +
          eye(44, 52) + eye(76, 52) +
          '<ellipse cx="60" cy="74" rx="18" ry="13" fill="#f7b2bf"' + S + '/>' +
          '<ellipse cx="53" cy="74" rx="3.6" ry="5" fill="#b8566a"/><ellipse cx="67" cy="74" rx="3.6" ry="5" fill="#b8566a"/>' +
          (o ? '<ellipse cx="60" cy="93" rx="7" ry="4.6" fill="#7a2f2a"/>' : '<path d="M52 92 q8 5 16 0" fill="none" stroke="' + INK + '" stroke-width="2.4" stroke-linecap="round"/>') +
          cheeks(34, 86, 68, '#ee7f95');
        break;
      case 'frog':
        b = '<defs>' + rad(g, [[0, '#a6e38c'], [1, '#55b24a']]) + '</defs>' +
          '<ellipse cx="60" cy="72" rx="44" ry="32" fill="url(#' + g + ')"' + S + '/>' +
          '<circle cx="38" cy="40" r="16" fill="url(#' + g + ')"' + S + '/><circle cx="82" cy="40" r="16" fill="url(#' + g + ')"' + S + '/>' +
          '<circle cx="38" cy="40" r="9" fill="#fff"/><circle cx="82" cy="40" r="9" fill="#fff"/>' + eye(39, 41, 5) + eye(83, 41, 5) +
          (o ? '<path d="M34 72 q26 26 52 0z" fill="#7a2f2a"' + S + '/><ellipse cx="60" cy="88" rx="12" ry="4" fill="#f07c84"/>'
             : '<path d="M32 70 q28 20 56 0" fill="none" stroke="' + INK + '" stroke-width="2.8" stroke-linecap="round"/>') +
          cheeks(30, 90, 74, '#f4a6a0') +
          '<ellipse cx="60" cy="100" rx="26" ry="6" fill="#bfe8a8" opacity=".8"/>';
        break;
    }
    var names = { cow: 'vaca', dog: 'perro', cat: 'gato', duck: 'pato', sheep: 'oveja', chick: 'pollito', pig: 'chancho', frog: 'rana' };
    return svg('0 0 120 120', size, b, opts.label === undefined ? names[id] : opts.label);
  }

  // ── A balloon of a color ─────────────────────────────────────────
  function balloon(hex, dark, size, label) {
    var g = U('b');
    var b = '<defs>' + rad(g, [[0, '#ffffff'], [0.18, hex], [1, dark]]) + '</defs>' +
      '<path d="M60 96 q-6 10 2 16 q6 4 0 8" fill="none" stroke="#8b8794" stroke-width="2" stroke-linecap="round"/>' +
      '<ellipse cx="60" cy="50" rx="34" ry="42" fill="url(#' + g + ')" stroke="' + dark + '" stroke-width="2"/>' +
      '<path d="M55 91 l5 -2 l5 2 l-2 5 h-6z" fill="' + dark + '"/>' +
      '<ellipse cx="46" cy="30" rx="7" ry="12" fill="#fff" opacity=".45" transform="rotate(-24 46 30)"/>';
    return svg('0 0 120 124', size, b, label);
  }

  // ── Shapes (in a color) ──────────────────────────────────────────
  function shape(id, hex, dark, size, label) {
    var b = '', st = ' fill="' + hex + '" stroke="' + dark + '" stroke-width="4" stroke-linejoin="round"';
    switch (id) {
      case 'circle': b = '<circle cx="60" cy="60" r="44"' + st + '/>'; break;
      case 'square': b = '<rect x="18" y="18" width="84" height="84" rx="6"' + st + '/>'; break;
      case 'triangle': b = '<path d="M60 14 L106 100 L14 100 Z"' + st + '/>'; break;
      case 'rectangle': b = '<rect x="8" y="32" width="104" height="58" rx="6"' + st + '/>'; break;
      case 'star': b = '<path d="M60 10 L73 44 L110 46 L81 69 L91 106 L60 85 L29 106 L39 69 L10 46 L47 44 Z"' + st + '/>'; break;
      case 'heart': b = '<path d="M60 104 C 20 76 8 56 14 38 C 20 18 46 14 60 34 C 74 14 100 18 106 38 C 112 56 100 76 60 104 Z"' + st + '/>'; break;
    }
    b += '<ellipse cx="44" cy="40" rx="9" ry="5" fill="#fff" opacity=".35" transform="rotate(-30 44 40)"/>';
    return svg('0 0 120 120', size, b, label);
  }

  // ── Everyday things ──────────────────────────────────────────────
  function thing(id, size, label) {
    var b = '', g = U('t'), g2 = U('t');
    switch (id) {
      case 'apple':
        b = '<defs>' + rad(g, [[0, '#ff8a7a'], [1, '#c92a2a']]) + '</defs>' +
          '<path d="M60 36 C 40 22 14 32 16 60 C 18 92 42 110 60 100 C 78 110 102 92 104 60 C 106 32 80 22 60 36 Z" fill="url(#' + g + ')"' + S + '/>' +
          '<path d="M60 36 q-2 -14 6 -24" fill="none" stroke="#6b4423" stroke-width="5" stroke-linecap="round"/>' +
          '<path d="M66 22 q18 -12 28 0 q-14 10 -28 0z" fill="#58a845"' + S.replace('2.6', '2') + '/>' +
          '<ellipse cx="38" cy="54" rx="6" ry="11" fill="#fff" opacity=".4" transform="rotate(20 38 54)"/>';
        break;
      case 'banana':
        b = '<defs>' + lin(g, [[0, '#fff27a'], [1, '#f1c40f']]) + '</defs>' +
          '<path d="M22 34 q-2 50 44 64 q30 8 48 -10 q-30 10 -58 -12 q-20 -18 -22 -44 z" fill="url(#' + g + ')"' + S + '/>' +
          '<path d="M30 46 q8 30 40 44" fill="none" stroke="#d8a90c" stroke-width="3" stroke-linecap="round"/>' +
          '<path d="M18 30 l6 -6 l6 8z" fill="#6b4423"' + S.replace('2.6', '2') + '/>';
        break;
      case 'ball':
        b = '<defs>' + rad(g, [[0, '#ffffff'], [1, '#e8edf5']]) + '</defs>' +
          '<circle cx="60" cy="60" r="44" fill="url(#' + g + ')"' + S + '/>' +
          '<path d="M60 16 A44 44 0 0 1 104 60 L60 60 Z" fill="#e0453a"/><path d="M60 104 A44 44 0 0 1 16 60 L60 60 Z" fill="#2f74d0"/>' +
          '<path d="M16 60 A44 44 0 0 1 60 16 L60 60 Z" fill="#f5c21b"/>' +
          '<circle cx="60" cy="60" r="44" fill="none"' + S + '/><circle cx="60" cy="60" r="8" fill="#fff"' + S.replace('2.6', '2') + '/>' +
          '<ellipse cx="40" cy="38" rx="8" ry="5" fill="#fff" opacity=".55" transform="rotate(-35 40 38)"/>';
        break;
      case 'car':
        b = '<defs>' + lin(g, [[0, '#5aa2ff'], [1, '#1d5fbf']]) + '</defs>' +
          '<path d="M10 78 v-14 q0 -8 10 -10 l16 -4 l14 -18 q4 -4 10 -4 h22 q6 0 10 6 l12 18 q14 2 14 12 v14z" fill="url(#' + g + ')"' + S + '/>' +
          '<path d="M44 50 l10 -14 h12 v14z M72 50 v-14 h8 l8 14z" fill="#d6ecff"' + S.replace('2.6', '2') + '/>' +
          '<rect x="96" y="62" width="10" height="6" rx="2" fill="#ffe27a"/>' +
          '<circle cx="32" cy="82" r="13" fill="#3b3b46"' + S + '/><circle cx="32" cy="82" r="5" fill="#c9ced6"/>' +
          '<circle cx="88" cy="82" r="13" fill="#3b3b46"' + S + '/><circle cx="88" cy="82" r="5" fill="#c9ced6"/>';
        break;
      case 'house':
        b = '<defs>' + lin(g, [[0, '#ffe9c7'], [1, '#f6cf95']]) + '</defs>' +
          '<rect x="24" y="52" width="72" height="56" fill="url(#' + g + ')"' + S + '/>' +
          '<path d="M14 56 L60 16 L106 56 Z" fill="#d9573b"' + S + '/>' +
          '<rect x="52" y="76" width="18" height="32" rx="3" fill="#8a5a33"' + S + '/><circle cx="66" cy="93" r="2" fill="#f5c21b"/>' +
          '<rect x="32" y="64" width="16" height="16" fill="#bfe3ff"' + S.replace('2.6', '2') + '/><rect x="76" y="64" width="16" height="16" fill="#bfe3ff"' + S.replace('2.6', '2') + '/>' +
          '<rect x="78" y="22" width="10" height="20" fill="#b44a33"' + S.replace('2.6', '2') + '/>';
        break;
      case 'tree':
        b = '<defs>' + rad(g, [[0, '#8fd46e'], [1, '#3e8f3a']]) + '</defs>' +
          '<path d="M52 112 l2 -44 h12 l2 44z" fill="#8a5a33"' + S + '/>' +
          '<circle cx="60" cy="40" r="26" fill="url(#' + g + ')"' + S + '/><circle cx="36" cy="60" r="20" fill="url(#' + g + ')"' + S + '/>' +
          '<circle cx="84" cy="60" r="20" fill="url(#' + g + ')"' + S + '/><circle cx="60" cy="64" r="20" fill="url(#' + g + ')"/>' +
          '<circle cx="44" cy="50" r="4" fill="#e0453a"/><circle cx="74" cy="40" r="4" fill="#e0453a"/><circle cx="80" cy="66" r="4" fill="#e0453a"/>';
        break;
      case 'flower':
        b = '<path d="M60 64 q-4 26 0 48" fill="none" stroke="#3e8f3a" stroke-width="5" stroke-linecap="round"/>' +
          '<path d="M60 94 q-22 -10 -26 -24 q18 0 26 18z" fill="#58a845"' + S.replace('2.6', '2') + '/>' +
          [0, 72, 144, 216, 288].map(function (a) { return '<ellipse cx="60" cy="24" rx="13" ry="18" fill="#f48fb1"' + S.replace('2.6', '2') + ' transform="rotate(' + a + ' 60 44)"/>'; }).join('') +
          '<circle cx="60" cy="44" r="12" fill="#f5c21b"' + S + '/>';
        break;
      case 'sun':
        b = '<g stroke="#f0a515" stroke-width="6" stroke-linecap="round">' +
          [0, 45, 90, 135, 180, 225, 270, 315].map(function (d) { var a = d * Math.PI / 180; return '<line x1="' + (60 + Math.cos(a) * 38).toFixed(1) + '" y1="' + (60 + Math.sin(a) * 38).toFixed(1) + '" x2="' + (60 + Math.cos(a) * 52).toFixed(1) + '" y2="' + (60 + Math.sin(a) * 52).toFixed(1) + '"/>'; }).join('') + '</g>' +
          '<defs>' + rad(g, [[0, '#fff3a0'], [1, '#f7c21b']]) + '</defs>' +
          '<circle cx="60" cy="60" r="30" fill="url(#' + g + ')"' + S + '/>' + eye(50, 56, 3.4) + eye(70, 56, 3.4) + smile(60, 68, 8) + cheeks(44, 76, 66);
        break;
      case 'moon':
        b = '<defs>' + rad(g, [[0, '#fff8d0'], [1, '#f3d36b']]) + '</defs>' +
          '<path d="M74 12 A48 48 0 1 0 108 82 A40 40 0 0 1 74 12 Z" fill="url(#' + g + ')"' + S + '/>' +
          '<path d="M44 58 q4 4 8 0" fill="none" stroke="' + INK + '" stroke-width="2.4" stroke-linecap="round"/>' + smile(52, 74, 7) +
          '<path d="M96 22 l2 5 l5 1 l-4 3 l1 5 l-4 -3 l-4 3 l1 -5 l-4 -3 l5 -1z" fill="#f5c21b"/>';
        break;
      case 'cup':
        b = '<defs>' + lin(g, [[0, '#7fc8f0'], [1, '#3e8ed0']]) + '</defs>' +
          '<path d="M86 50 q22 0 20 18 q-2 16 -22 14" fill="none" stroke="' + INK + '" stroke-width="9" stroke-linecap="round"/>' +
          '<path d="M86 50 q22 0 20 18 q-2 16 -22 14" fill="none" stroke="#3e8ed0" stroke-width="4.5" stroke-linecap="round"/>' +
          '<path d="M20 38 h70 l-8 62 q-2 8 -10 8 h-34 q-8 0 -10 -8z" fill="url(#' + g + ')"' + S + '/>' +
          '<ellipse cx="55" cy="38" rx="35" ry="6" fill="#d8eefb"' + S.replace('2.6', '2') + '/>' +
          '<path d="M44 26 q-6 -8 0 -14 M60 24 q-6 -8 0 -14" fill="none" stroke="#b9c3d6" stroke-width="3" stroke-linecap="round"/>' +
          '<circle cx="54" cy="70" r="8" fill="#fff" opacity=".7"/>';
        break;
      case 'shoe':
        b = '<defs>' + lin(g, [[0, '#ff7a6b'], [1, '#d9473a']]) + '</defs>' +
          '<path d="M14 92 v-30 q0 -10 10 -10 h16 l8 10 q20 4 36 10 q26 8 26 20 v6 q0 4 -4 4 h-88 q-4 0 -4 -4z" fill="url(#' + g + ')"' + S + '/>' +
          '<rect x="10" y="92" width="100" height="10" rx="5" fill="#f4f0ea"' + S + '/>' +
          '<path d="M48 64 l10 -4 M56 70 l10 -4 M64 76 l10 -4" stroke="#fff" stroke-width="3" stroke-linecap="round"/>';
        break;
      case 'book':
        b = '<defs>' + lin(g, [[0, '#5aa2ff'], [1, '#2f74d0']]) + lin(g2, [[0, '#ffffff'], [1, '#efe9dc']]) + '</defs>' +
          '<path d="M14 26 q24 -10 46 4 v74 q-22 -14 -46 -4z" fill="url(#' + g2 + ')"' + S + '/>' +
          '<path d="M106 26 q-24 -10 -46 4 v74 q22 -14 46 -4z" fill="url(#' + g2 + ')"' + S + '/>' +
          '<path d="M22 44 q14 -4 28 2 M22 56 q14 -4 28 2 M22 68 q14 -4 28 2 M70 46 q14 -6 28 -2 M70 58 q14 -6 28 -2" fill="none" stroke="#b9c3d6" stroke-width="3" stroke-linecap="round"/>' +
          '<path d="M10 100 q26 -10 50 4 q24 -14 50 -4 v8 q-26 -8 -50 4 q-24 -12 -50 -4z" fill="url(#' + g + ')"' + S + '/>';
        break;
      case 'star':
        b = '<defs>' + rad(g, [[0, '#fff6b0'], [1, '#f3b81b']]) + '</defs>' +
          '<path d="M60 10 L73 44 L110 46 L81 69 L91 106 L60 85 L29 106 L39 69 L10 46 L47 44 Z" fill="url(#' + g + ')"' + S + '/>' +
          eye(50, 58, 3.6) + eye(70, 58, 3.6) + smile(60, 70, 7);
        break;
      case 'duck':        // a duckling (for counting)
        return animal('duck', size, { label: label || null });
    }
    return svg('0 0 120 120', size, b, label);
  }

  // ── Peekaboo: a round bush ───────────────────────────────────────
  function bush(size, rustle) {
    var g = U('bu');
    var b = '<defs>' + rad(g, [[0, '#9ad77a'], [1, '#3f8f3c']]) + '</defs>' +
      '<g' + (rustle ? ' transform="rotate(-3 60 100)"' : '') + '>' +
      '<g fill="url(#' + g + ')"' + S + '>' +
      '<circle cx="28" cy="78" r="24"/><circle cx="92" cy="78" r="24"/><circle cx="46" cy="54" r="26"/><circle cx="76" cy="52" r="26"/><circle cx="60" cy="80" r="30"/></g>' +
      '<g fill="#e0453a"><circle cx="40" cy="62" r="3.4"/><circle cx="80" cy="44" r="3.4"/><circle cx="88" cy="80" r="3.4"/><circle cx="56" cy="88" r="3.4"/></g>' +
      '<path d="M10 104 h100" stroke="#6aa84f" stroke-width="6" stroke-linecap="round"/></g>';
    return svg('0 0 120 112', size, b);
  }

  // ── A soap bubble ─────────────────────────────────────────────────
  function bubble(size, hue) {
    var g = U('bb');
    var c = 'hsl(' + (hue || 190) + ', 80%, 70%)';
    var b = '<defs><radialGradient id="' + g + '" cx=".5" cy=".5" r=".5">' +
      '<stop offset="0" stop-color="#ffffff" stop-opacity="0"/><stop offset=".78" stop-color="' + c + '" stop-opacity=".18"/>' +
      '<stop offset=".96" stop-color="' + c + '" stop-opacity=".75"/><stop offset="1" stop-color="#ffffff" stop-opacity=".9"/></radialGradient></defs>' +
      '<circle cx="50" cy="50" r="46" fill="url(#' + g + ')" stroke="' + c + '" stroke-width="1.5" stroke-opacity=".6"/>' +
      '<ellipse cx="34" cy="30" rx="12" ry="7" fill="#fff" opacity=".85" transform="rotate(-35 34 30)"/>' +
      '<circle cx="66" cy="72" r="4" fill="#fff" opacity=".6"/>';
    return svg('0 0 100 100', size, b);
  }

  // ── A gentle star (for a finished activity) ───────────────────────
  function star(size, filled) {
    var g = U('s');
    return svg('0 0 120 120', size, '<defs>' + rad(g, [[0, '#fff6b0'], [1, '#f3b81b']]) + '</defs>' +
      '<path d="M60 10 L73 44 L110 46 L81 69 L91 106 L60 85 L29 106 L39 69 L10 46 L47 44 Z" fill="' + (filled === false ? '#ece9f2' : 'url(#' + g + ')') + '" stroke="' + (filled === false ? '#c9c4d6' : '#c98b0e') + '" stroke-width="4" stroke-linejoin="round"/>');
  }

  // ── The activity pictures (the big buttons) ───────────────────────
  function activity(id, size) {
    var inner = '';
    function at(x, y, s, svgStr) {
      return '<g transform="translate(' + x + ' ' + y + ') scale(' + s + ')">' + svgStr.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '') + '</g>';
    }
    switch (id) {
      case 'animals': inner = at(4, 4, 0.94, animal('cow', null, { label: null })); break;
      case 'colors':
        inner = at(-2, 14, 0.62, balloon('#E0453A', '#A62A22')) + at(44, 2, 0.62, balloon('#2F74D0', '#1D4F96')) + at(26, 34, 0.62, balloon('#F5C21B', '#C08E00'));
        break;
      case 'shapes':
        inner = at(6, 6, 0.5, shape('circle', '#E0453A', '#A62A22')) + at(60, 8, 0.48, shape('square', '#2F74D0', '#1D4F96')) + at(30, 56, 0.54, shape('triangle', '#F5C21B', '#C08E00'));
        break;
      case 'count':
        inner = at(4, 30, 0.42, thing('apple')) + at(40, 30, 0.42, thing('apple')) + at(76, 30, 0.42, thing('apple')) +
          '<g font-family="Baloo 2, Nunito, sans-serif" font-weight="800" font-size="26" fill="#2b6b35" text-anchor="middle"><text x="25" y="100">1</text><text x="61" y="100">2</text><text x="97" y="100">3</text></g>';
        break;
      case 'music':
        inner = [0, 1, 2, 3, 4].map(function (i) {
          var cols = ['#E0453A', '#F08A24', '#F5C21B', '#3BA557', '#2F74D0'];
          return '<rect x="' + (10 + i * 20.5) + '" y="' + (34 + (i % 2) * 0) + '" width="18" height="70" rx="5" fill="' + cols[i] + '"' + S.replace('2.6', '2') + '/>';
        }).join('') +
          '<g fill="' + INK + '"><ellipse cx="34" cy="22" rx="7" ry="5" transform="rotate(-20 34 22)"/><rect x="39.5" y="2" width="3" height="20"/>' +
          '<ellipse cx="80" cy="18" rx="7" ry="5" transform="rotate(-20 80 18)"/><rect x="85.5" y="-2" width="3" height="20"/></g>';
        break;
      case 'bubbles':
        inner = at(6, 30, 0.6, bubble(null, 190)) + at(56, 8, 0.5, bubble(null, 280)) + at(64, 62, 0.46, bubble(null, 140)) + at(22, 4, 0.3, bubble(null, 40));
        break;
      case 'peekaboo':
        inner = at(28, 10, 0.55, animal('dog', null, { label: null })) + at(4, 44, 0.94, bush());
        break;
      case 'words':
        inner = '<rect x="8" y="14" width="104" height="92" rx="14" fill="#fff"' + S + '/>' + at(14, 22, 0.42, thing('ball')) + at(62, 22, 0.42, thing('apple')) +
          at(14, 62, 0.36, thing('car')) + at(64, 60, 0.38, thing('sun'));
        break;
    }
    return svg('0 0 120 120', size, inner);
  }

  return { animal: animal, balloon: balloon, shape: shape, thing: thing, bush: bush, bubble: bubble, star: star, activity: activity, INK: INK };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = PequesArt;
