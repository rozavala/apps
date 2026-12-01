/* ================================================================
   SEGURO Y LISTO — art (js/seguro-art.js)
   Hand-built SVG, no images and no network: a hero scene of a home
   with its meeting-place tree, and a 96 × 96 picture tile for every
   card, answer and kit item (SeguroArt.PICS). Calm and friendly:
   no injuries are drawn, only the helpful action.
   ================================================================ */

var SeguroArt = (function() {
  'use strict';

  var OL = '#2b3444';                                   // outline ink
  var SKIN = ['#f6d2b4', '#e9b48f', '#c98d64'];
  var HAIR = ['#5a3a22', '#2d2320', '#a8642c', '#e0b25c'];
  var S = 'stroke="' + OL + '" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"';
  var Sf = 'stroke="' + OL + '" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"';
  var _n = 0;
  function uid(p) { return (p || 'sg') + (++_n); }
  function esc(s) { return String(s).replace(/[&<>"']/g, function(c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function svg(vb, body, cls, label) {
    return '<svg viewBox="' + vb + '" class="' + (cls || '') + '" ' +
      (label ? 'role="img" aria-label="' + esc(label) + '"' : 'aria-hidden="true" focusable="false"') +
      ' xmlns="http://www.w3.org/2000/svg">' + body + '</svg>';
  }
  function lin(id, c1, c2) {
    return '<linearGradient id="' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + c1 + '"/><stop offset="1" stop-color="' + c2 + '"/></linearGradient>';
  }
  function r(x, y, w, h, fill, rx, st) { return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '"' + (rx ? ' rx="' + rx + '"' : '') + ' fill="' + fill + '" ' + (st === undefined ? S : st) + '/>'; }
  function c(x, y, rr, fill, st) { return '<circle cx="' + x + '" cy="' + y + '" r="' + rr + '" fill="' + fill + '" ' + (st === undefined ? S : st) + '/>'; }
  function p(d, fill, st) { return '<path d="' + d + '" fill="' + (fill || 'none') + '" ' + (st === undefined ? S : st) + '/>'; }
  function t(x, y, txt, size, fill, w) { return '<text x="' + x + '" y="' + y + '" text-anchor="middle" font-family="Nunito, Arial, sans-serif" font-weight="' + (w || 900) + '" font-size="' + size + '" fill="' + (fill || OL) + '">' + txt + '</text>'; }

  // ── people ───────────────────────────────────────────────────
  // A face: head at (x, y), radius rr. o.skin/hair/long/eyes ('open' | 'closed')
  function head(x, y, rr, o) {
    o = o || {};
    var skin = o.skin || SKIN[0], hair = o.hair || HAIR[0];
    var s = c(x, y, rr, skin);
    if (o.long) s += p('M' + (x - rr * 1.05) + ' ' + (y + rr * 0.9) + ' Q' + (x - rr * 1.3) + ' ' + (y - rr * 1.3) + ' ' + x + ' ' + (y - rr * 1.12) +
      ' Q' + (x + rr * 1.3) + ' ' + (y - rr * 1.3) + ' ' + (x + rr * 1.05) + ' ' + (y + rr * 0.9) + ' Q' + (x + rr * 0.6) + ' ' + (y - rr * 0.5) + ' ' + x + ' ' + (y - rr * 0.55) +
      ' Q' + (x - rr * 0.6) + ' ' + (y - rr * 0.5) + ' ' + (x - rr * 1.05) + ' ' + (y + rr * 0.9) + 'Z', hair, Sf);
    else s += p('M' + (x - rr * 0.98) + ' ' + (y - rr * 0.1) + ' Q' + (x - rr) + ' ' + (y - rr * 1.15) + ' ' + x + ' ' + (y - rr * 1.08) +
      ' Q' + (x + rr) + ' ' + (y - rr * 1.15) + ' ' + (x + rr * 0.98) + ' ' + (y - rr * 0.1) + ' Q' + (x + rr * 0.3) + ' ' + (y - rr * 0.6) + ' ' + (x - rr * 0.98) + ' ' + (y - rr * 0.1) + 'Z', hair, Sf);
    var ey = y + rr * 0.1, ex = rr * 0.36;
    if (o.eyes === 'closed') {
      s += p('M' + (x - ex - 3) + ' ' + ey + ' q3 2.5 6 0', 'none', Sf) + p('M' + (x + ex - 3) + ' ' + ey + ' q3 2.5 6 0', 'none', Sf);
    } else {
      s += c(x - ex, ey, rr * 0.11, OL, '') + c(x + ex, ey, rr * 0.11, OL, '');
    }
    if (o.mouth === 'o') s += c(x, y + rr * 0.5, rr * 0.13, '#8a3b3b', Sf);
    else if (o.mouth === 'flat') s += p('M' + (x - rr * 0.25) + ' ' + (y + rr * 0.5) + ' h' + (rr * 0.5), 'none', Sf);
    else if (o.mouth !== 'none') s += p('M' + (x - rr * 0.3) + ' ' + (y + rr * 0.42) + ' Q' + x + ' ' + (y + rr * 0.72) + ' ' + (x + rr * 0.3) + ' ' + (y + rr * 0.42), 'none', Sf);
    if (o.cheeks !== false) s += c(x - rr * 0.58, y + rr * 0.38, rr * 0.13, '#f2a1a1', '') + c(x + rr * 0.58, y + rr * 0.38, rr * 0.13, '#f2a1a1', '');
    return s;
  }
  // Head and shoulders.
  function bust(x, y, rr, o) {
    o = o || {};
    var shirt = o.shirt || '#4d7fd0', w = rr * 2.1;
    var s = p('M' + (x - w) + ' ' + (y + rr * 3.2) + ' Q' + (x - w) + ' ' + (y + rr * 1.15) + ' ' + x + ' ' + (y + rr * 1.15) +
      ' Q' + (x + w) + ' ' + (y + rr * 1.15) + ' ' + (x + w) + ' ' + (y + rr * 3.2) + 'Z', shirt);
    return s + head(x, y, rr, o);
  }
  // A standing person, feet at (x, y), height h. o.arms: 'down' | 'up' | 'wave' | 'out'
  function kid(x, y, h, o) {
    o = o || {};
    var rr = h * 0.15, hy = y - h + rr, shirt = o.shirt || '#4d7fd0', pants = o.pants || '#38507a';
    var sh = hy + rr * 1.1, hip = y - h * 0.38, w = rr * 1.05;
    var s = '';
    s += p('M' + (x - w * 0.55) + ' ' + hip + ' L' + (x - w * 0.6) + ' ' + y + ' M' + (x + w * 0.55) + ' ' + hip + ' L' + (x + w * 0.6) + ' ' + y, 'none',
      'stroke="' + pants + '" stroke-width="' + (rr * 0.75) + '" stroke-linecap="round"');
    var arm = 'stroke="' + (o.skin || SKIN[0]) + '" stroke-width="' + (rr * 0.5) + '" stroke-linecap="round" fill="none"';
    var ay = sh + rr * 0.5;
    if (o.arms === 'up') s += p('M' + (x - w) + ' ' + ay + ' L' + (x - w * 1.7) + ' ' + (hy - rr * 0.6) + ' M' + (x + w) + ' ' + ay + ' L' + (x + w * 1.7) + ' ' + (hy - rr * 0.6), 'none', arm);
    else if (o.arms === 'wave') s += p('M' + (x - w) + ' ' + ay + ' L' + (x - w * 1.4) + ' ' + (hip + rr * 0.3) + ' M' + (x + w) + ' ' + ay + ' L' + (x + w * 1.9) + ' ' + (hy - rr * 0.3), 'none', arm);
    else if (o.arms === 'out') s += p('M' + (x - w) + ' ' + ay + ' L' + (x - w * 2.2) + ' ' + (ay + rr * 0.4) + ' M' + (x + w) + ' ' + ay + ' L' + (x + w * 2.2) + ' ' + (ay + rr * 0.4), 'none', arm);
    else s += p('M' + (x - w) + ' ' + ay + ' L' + (x - w * 1.4) + ' ' + (hip + rr * 0.4) + ' M' + (x + w) + ' ' + ay + ' L' + (x + w * 1.4) + ' ' + (hip + rr * 0.4), 'none', arm);
    s += p('M' + (x - w) + ' ' + (hip + rr * 0.2) + ' L' + (x - w) + ' ' + (sh + rr * 0.3) + ' Q' + x + ' ' + (sh - rr * 0.2) + ' ' + (x + w) + ' ' + (sh + rr * 0.3) + ' L' + (x + w) + ' ' + (hip + rr * 0.2) + 'Z', shirt);
    return s + head(x, hy, rr, o);
  }
  // On hands and knees, facing right (Drop / crawl). (x, y) = ground under the knees.
  function onKnees(x, y, s, o) {
    o = o || {};
    var shirt = o.shirt || '#4d7fd0', skin = o.skin || SKIN[0], pants = o.pants || '#38507a';
    var g = '';
    // shin flat on the floor, thigh up to the hip
    g += p('M' + x + ' ' + (y - 2 * s) + ' L' + (x - 13 * s) + ' ' + (y - 2 * s), 'none', 'stroke="' + pants + '" stroke-width="' + (5.5 * s) + '" stroke-linecap="round"');
    g += p('M' + x + ' ' + (y - 3 * s) + ' L' + (x - 1 * s) + ' ' + (y - 14 * s), 'none', 'stroke="' + pants + '" stroke-width="' + (7 * s) + '" stroke-linecap="round"');
    // the arm straight down to the hand on the floor
    g += p('M' + (x + 19 * s) + ' ' + (y - 17 * s) + ' L' + (x + 21 * s) + ' ' + (y - 2 * s), 'none', 'stroke="' + skin + '" stroke-width="' + (4.5 * s) + '" stroke-linecap="round"');
    // back, hip to shoulders
    g += p('M' + (x - 5 * s) + ' ' + (y - 12 * s) + ' Q' + (x - 4 * s) + ' ' + (y - 23 * s) + ' ' + (x + 8 * s) + ' ' + (y - 23 * s) + ' L' + (x + 21 * s) + ' ' + (y - 22 * s) +
      ' Q' + (x + 25 * s) + ' ' + (y - 21 * s) + ' ' + (x + 23 * s) + ' ' + (y - 15 * s) + ' L' + (x + 3 * s) + ' ' + (y - 11 * s) + 'Z', shirt);
    g += c(x + 21 * s, y - 1.5 * s, 2.4 * s, skin, Sf);
    g += head(x + 28 * s, y - 21 * s, 7 * s, o);
    return g;
  }
  // Lying down (resting), head on the left.
  function lying(x, y, s, o) {
    o = o || {};
    return p('M' + (x + 8 * s) + ' ' + (y - 6 * s) + ' h' + (30 * s) + ' a5 5 0 0 1 0 10 h-' + (30 * s) + 'Z', o.shirt || '#7a8fb5') +
      p('M' + (x + 38 * s) + ' ' + (y - 3 * s) + ' h' + (18 * s), 'none', 'stroke="#38507a" stroke-width="' + (6 * s) + '" stroke-linecap="round"') +
      head(x, y - 4 * s, 8 * s, { skin: o.skin, hair: o.hair || '#9a9a9a', eyes: 'closed', mouth: 'flat', cheeks: false });
  }

  // ── things ───────────────────────────────────────────────────
  function house(x, y, w, o) {
    o = o || {};
    var h = w * 0.8, id = uid('hw');
    return '<defs>' + lin(id, o.wall || '#fff1d8', o.wall2 || '#f3d9ae') + '</defs>' +
      r(x, y - h * 0.62, w, h * 0.62, 'url(#' + id + ')', 2) +
      p('M' + (x - w * 0.08) + ' ' + (y - h * 0.6) + ' L' + (x + w / 2) + ' ' + (y - h) + ' L' + (x + w * 1.08) + ' ' + (y - h * 0.6) + 'Z', o.roof || '#c4553f') +
      r(x + w * 0.4, y - h * 0.34, w * 0.2, h * 0.34, '#8a5a3a', 1.5) +
      r(x + w * 0.1, y - h * 0.48, w * 0.2, h * 0.17, o.light ? '#ffe28a' : '#bfe0f5', 1) +
      r(x + w * 0.7, y - h * 0.48, w * 0.2, h * 0.17, o.light ? '#ffe28a' : '#bfe0f5', 1);
  }
  function tree(x, y, s) {
    return r(x - 3 * s, y - 18 * s, 6 * s, 18 * s, '#8a5a3a', 1) +
      c(x - 9 * s, y - 24 * s, 11 * s, '#4f9a4a') + c(x + 9 * s, y - 24 * s, 11 * s, '#4f9a4a') + c(x, y - 34 * s, 13 * s, '#5bb055');
  }
  function flame(x, y, s, cls) {
    return '<g class="' + (cls || 'sg-flame') + '">' + p('M' + x + ' ' + y + ' c' + (-10 * s) + ' 0 ' + (-13 * s) + ' ' + (-9 * s) + ' ' + (-8 * s) + ' ' + (-17 * s) +
      ' c' + (2 * s) + ' ' + (5 * s) + ' ' + (5 * s) + ' ' + (5 * s) + ' ' + (5 * s) + ' ' + (5 * s) + ' c0 ' + (-7 * s) + ' ' + (3 * s) + ' ' + (-12 * s) + ' ' + (7 * s) + ' ' + (-16 * s) +
      ' c' + (-1 * s) + ' ' + (8 * s) + ' ' + (9 * s) + ' ' + (12 * s) + ' ' + (9 * s) + ' ' + (21 * s) + ' c0 ' + (5 * s) + ' ' + (-4 * s) + ' ' + (7 * s) + ' ' + (-8 * s) + ' ' + (7 * s) + 'Z', '#f39a2b') +
      p('M' + x + ' ' + (y - 2 * s) + ' c' + (-4 * s) + ' 0 ' + (-5 * s) + ' ' + (-5 * s) + ' ' + (-2 * s) + ' ' + (-9 * s) + ' c' + (1 * s) + ' ' + (3 * s) + ' ' + (4 * s) + ' ' + (4 * s) + ' ' + (5 * s) + ' ' + (9 * s) + 'Z', '#ffd84d', Sf) + '</g>';
  }
  function puff(x, y, s) { return '<g opacity=".85">' + c(x, y, 6 * s, '#c9ced6', Sf) + c(x + 7 * s, y - 4 * s, 7 * s, '#d5d9e0', Sf) + c(x + 14 * s, y, 5 * s, '#c9ced6', Sf) + '</g>'; }
  function table(x, y, w, h) {
    return r(x, y, w, 6, '#b07a4a', 2) + r(x + 4, y + 6, 5, h, '#8a5a3a', 1) + r(x + w - 9, y + 6, 5, h, '#8a5a3a', 1);
  }
  function phone(x, y, s, screen) {
    return r(x, y, 26 * s, 46 * s, '#2f3a4f', 5 * s) + r(x + 3 * s, y + 5 * s, 20 * s, 32 * s, screen || '#cfe8ff', 2 * s, Sf) + c(x + 13 * s, y + 41.5 * s, 2 * s, '#8fa0b8', '');
  }
  function bubble(x, y, w, h, txt, size) {
    return p('M' + x + ' ' + y + ' h' + w + ' a6 6 0 0 1 6 6 v' + (h - 12) + ' a6 6 0 0 1 -6 6 h-' + (w - 14) + ' l-8 7 l1 -7 h-' + 7 + ' a6 6 0 0 1 -6 -6 v-' + (h - 12) + ' a6 6 0 0 1 6 -6Z', '#fff') +
      (txt ? t(x + w / 2, y + h / 2 + size * 0.35, txt, size) : '');
  }
  function check(x, y, s, col) { return c(x, y, 9 * s, col || '#2f9e57') + p('M' + (x - 4 * s) + ' ' + y + ' l3 ' + (3.5 * s) + ' l' + (6 * s) + ' -' + (7 * s), 'none', 'stroke="#fff" stroke-width="' + (2.6 * s) + '" stroke-linecap="round" stroke-linejoin="round"'); }
  function cross(x, y, s) { return c(x, y, 9 * s, '#d9534a') + p('M' + (x - 4 * s) + ' ' + (y - 4 * s) + ' l' + (8 * s) + ' ' + (8 * s) + ' M' + (x + 4 * s) + ' ' + (y - 4 * s) + ' l-' + (8 * s) + ' ' + (8 * s), 'none', 'stroke="#fff" stroke-width="' + (2.6 * s) + '" stroke-linecap="round"'); }
  function water(x, y, s) { return p('M' + x + ' ' + y + ' q' + (-5 * s) + ' ' + (7 * s) + ' 0 ' + (10 * s) + ' q' + (5 * s) + ' ' + (-3 * s) + ' 0 ' + (-10 * s) + 'Z', '#5fb0ea', Sf); }
  function hand(x, y, s, rot) {
    return '<g transform="translate(' + x + ' ' + y + ') rotate(' + (rot || 0) + ') scale(' + s + ')">' +
      p('M-7 6 v-10 a2.5 2.5 0 0 1 5 0 v-4 a2.5 2.5 0 0 1 5 0 v1 a2.5 2.5 0 0 1 5 0 v9 q0 8 -8 8 h-2 q-5 0 -5 -4Z', SKIN[0], Sf) + '</g>';
  }
  function cloth(x, y, w, h, col) { return r(x, y, w, h, col || '#ffffff', 3) + p('M' + (x + 3) + ' ' + (y + h / 3) + ' h' + (w - 6) + ' M' + (x + 3) + ' ' + (y + 2 * h / 3) + ' h' + (w - 6), 'none', 'stroke="#c8d3e0" stroke-width="1.4"'); }

  // ── the 96 × 96 picture tiles ────────────────────────────────
  var BG = {
    warm: ['#fff6e8', '#ffe7c4'], sky: ['#eef6ff', '#d6e9fb'], mint: ['#eefaf2', '#d3f0dd'], rose: ['#fff0ef', '#fbd9d6'],
    lilac: ['#f5f0ff', '#e4dafb'], sand: ['#fbf6ec', '#efe3cc'], night: ['#e9eefb', '#cfd9f2']
  };
  function tile(bg, body) {
    var id = uid('bg'), g = BG[bg] || BG.sky;
    return '<defs>' + lin(id, g[0], g[1]) + '</defs><rect x="2" y="2" width="92" height="92" rx="20" fill="url(#' + id + ')"/>' + body;
  }

  var PICS = {
    // topics
    house: function() { return tile('sky', c(76, 22, 9, '#ffd84d', Sf) + house(18, 82, 60, {}) + p('M6 84 h84', 'none')); },
    phone: function() { return tile('mint', phone(34, 18, 1.2) + '<g transform="translate(39.5 32) scale(.62)"><path d="M6.6 10.8a15 15 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.6a1 1 0 0 1-.25 1z" fill="#23824a"/></g>'); },
    n911: function() { return tile('rose', c(48, 46, 30, '#e0453a') + t(48, 56, '911', 24, '#fff')); },
    callphone: function() { return tile('rose', phone(30, 16, 1.25, '#ffe1de') + t(46, 46, '911', 12, '#c0352b') + p('M70 26 q8 8 0 16 M76 20 q14 14 0 28', 'none', 'stroke="#c0352b" stroke-width="2.4" stroke-linecap="round"')); },
    store: function() {
      return tile('warm', r(10, 34, 76, 50, '#fff', 3) + p('M8 34 l8 -14 h64 l8 14Z', '#2f8a6a') +
        p('M16 20 l4 14 M28 20 l2 14 M40 20 l1 14 M56 20 l-1 14 M68 20 l-2 14 M80 20 l-4 14', 'none', 'stroke="#fff" stroke-width="3"') +
        r(18, 46, 26, 38, '#bfe0f5', 2) + r(52, 46, 26, 20, '#bfe0f5', 2) + p('M31 46 v38', 'none'));
    },
    shield: function() { return tile('lilac', p('M48 12 L78 22 V46 C78 66 64 78 48 86 C32 78 18 66 18 46 V22Z', '#6d5bd0') + p('M48 22 L68 29 V46 C68 60 59 69 48 75Z', '#8b7ce0', '') + check(48, 48, 1.4, '#2f9e57')); },
    quake: function() { return tile('sand', table(18, 52, 60, 26) + onKnees(32, 82, 0.95, {}) + p('M8 20 l6 6 -6 6 6 6 M88 20 l-6 6 6 6 -6 6', 'none', 'stroke="#c08a2b" stroke-width="2.4" stroke-linecap="round"')); },
    fire: function() { return tile('warm', r(22, 56, 52, 26, '#8a5a3a', 4) + p('M24 64 h48 M24 72 h48', 'none', 'stroke="#6b4428" stroke-width="2"') + flame(48, 58, 1.5)); },
    aidkit: function() { return tile('rose', r(16, 30, 64, 46, '#fff', 8) + r(38, 22, 20, 10, '#fff', 3) + r(42, 38, 12, 30, '#e0453a', 2, '') + r(33, 47, 30, 12, '#e0453a', 2, '')); },
    backpack: function() { return tile('sand', r(24, 22, 48, 62, '#e07b39', 14) + r(32, 50, 32, 24, '#c96a2c', 6) + p('M36 22 q12 -14 24 0', 'none') + r(42, 58, 12, 4, '#fff', 2, '') + r(46, 54, 4, 12, '#fff', 2, '')); },
    clipboard: function() { return tile('mint', r(22, 16, 52, 70, '#c99a5e', 6) + r(28, 24, 40, 56, '#fff', 3) + r(38, 12, 20, 10, '#9aa6b8', 3) + check(36, 38, 0.6) + p('M44 38 h18', 'none') + check(36, 56, 0.6) + p('M44 56 h18', 'none') + c(36, 72, 5, '#fff', Sf) + p('M44 72 h18', 'none')); },

    // 911 and helpers
    helpers: function() {
      return tile('sky', r(8, 50, 40, 26, '#fff', 4) + p('M48 56 h14 l8 10 v10 h-22Z', '#fff') + r(22, 56, 10, 14, '#e0453a', 1, '') + r(20, 58, 14, 10, '#e0453a', 1, '') +
        c(18, 78, 6, '#2b3444', '') + c(60, 78, 6, '#2b3444', '') + r(24, 44, 10, 6, '#3a7bd5', 2) + kid(80, 86, 40, { shirt: '#2a4a8a', pants: '#2a3a5a', hair: '#2d2320' }));
    },
    grownup: function() { return tile('mint', kid(34, 88, 64, { shirt: '#3f8f6b', hair: '#5a3a22', arms: 'down' }) + kid(66, 88, 40, { shirt: '#e07b39', hair: '#a8642c', long: true, arms: 'up' })); },
    nojoke: function() { return tile('rose', phone(32, 20, 1.2) + t(47.5, 46, '911', 11, '#c0352b') + '<circle cx="48" cy="46" r="34" fill="none" stroke="#d9534a" stroke-width="5"/><path d="M24 22 L72 70" stroke="#d9534a" stroke-width="5"/>'); },
    smoke: function() { return tile('warm', house(20, 84, 56, {}) + puff(52, 24, 1.1) + puff(40, 14, 0.8) + flame(64, 40, 0.7)); },
    asleep: function() { return tile('lilac', p('M6 74 h84', 'none') + lying(22, 72, 1) + bubble(56, 18, 28, 26, '', 0) + t(70, 38, '?', 18, '#6d5bd0')); },
    knee: function() { return tile('mint', p('M20 18 Q30 46 48 52 Q62 56 72 84', 'none', 'stroke="' + SKIN[1] + '" stroke-width="18" stroke-linecap="round"') + r(36, 40, 22, 11, '#f4c98a', 3, Sf) + c(43, 45.5, 1, OL, '') + c(51, 45.5, 1, OL, '')); },
    teddy: function() {
      return tile('warm', c(34, 30, 8, '#b5793f') + c(62, 30, 8, '#b5793f') + c(48, 64, 20, '#c48a4e') + c(48, 38, 16, '#c48a4e') +
        c(48, 43, 6, '#e8c49a', Sf) + c(42, 35, 1.8, OL, '') + c(54, 35, 1.8, OL, '') + c(48, 41, 1.8, OL, '') + c(32, 66, 6, '#b5793f') + c(64, 66, 6, '#b5793f'));
    },
    breath: function() { return tile('sky', bust(46, 40, 15, { shirt: '#7a8fb5', mouth: 'o' }) + hand(46, 76, 0.9, 0) + p('M72 30 q6 4 0 8 q-6 4 0 8 M80 26 q6 4 0 8 q-6 4 0 8', 'none', 'stroke="#5fa0d8" stroke-width="2.4" stroke-linecap="round"')); },
    tv: function() { return tile('night', r(14, 22, 68, 46, '#3a4256', 6) + r(20, 28, 56, 34, '#1f2532', 3) + p('M38 76 l10 -8 10 8', 'none') + t(48, 52, 'z', 14, '#8fa0b8')); },
    cat: function() {
      return tile('mint', tree(48, 92, 1.7) + '<g transform="translate(50 30)">' + c(0, 0, 9, '#f0a04b') + p('M-8 -4 l2 -9 5 6 M8 -4 l-2 -9 -5 6', '#f0a04b', Sf) + c(-3, 0, 1.3, OL, '') + c(3, 0, 1.3, OL, '') + '</g>');
    },
    pool: function() {
      return tile('sky', r(6, 46, 84, 44, '#7cc5f0', 6) + p('M10 58 q8 -5 16 0 t16 0 t16 0 t16 0 t16 0', 'none', 'stroke="#fff" stroke-width="2.4"') +
        head(48, 52, 9, { hair: '#2d2320', mouth: 'o' }) + hand(30, 36, 0.8, -20) + hand(66, 36, 0.8, 20) + p('M6 46 h84', 'none'));
    },
    power: function() { return tile('night', r(30, 70, 36, 8, '#8a5a3a', 3) + p('M48 70 V44', 'none') + p('M32 44 L40 22 H56 L64 44Z', '#cfd6e2') + t(76, 30, 'z', 12, '#8fa0b8')); },
    crash: function() {
      return tile('sand', p('M6 78 h84', 'none') + p('M8 70 v-12 l8 -10 h16 l8 10 v12Z', '#3a7bd5') + c(16, 72, 5, '#2b3444', '') + c(32, 72, 5, '#2b3444', '') +
        p('M50 70 v-12 l8 -10 h16 l8 10 v12Z', '#e0a53a') + c(58, 72, 5, '#2b3444', '') + c(74, 72, 5, '#2b3444', '') + p('M44 42 l-4 -8 M48 40 v-10 M52 42 l4 -8', 'none', 'stroke="#d9534a" stroke-width="2.4" stroke-linecap="round"'));
    },
    bee: function() {
      return tile('warm', '<ellipse cx="44" cy="52" rx="20" ry="14" fill="#ffcc33" ' + S + '/>' + p('M38 39 v26 M48 38 v28', 'none', 'stroke="' + OL + '" stroke-width="4"') +
        '<ellipse cx="42" cy="32" rx="10" ry="7" fill="#e6f4ff" ' + Sf + '/><ellipse cx="54" cy="33" rx="9" ry="6" fill="#e6f4ff" ' + Sf + '/>' + c(66, 50, 8, '#2b3444') + c(68, 48, 1.6, '#fff', '') + p('M24 54 l-6 2', 'none'));
    },
    nose: function() { return tile('rose', bust(44, 42, 16, { shirt: '#e07b39', eyes: 'closed', mouth: 'none' }) + hand(46, 50, 0.75, -10) + p('M62 18 l10 -6 M66 30 l10 0', 'none', 'stroke="#6d7a90" stroke-width="2" stroke-linecap="round"') + t(74, 82, '10′', 12, '#c0352b')); },

    // lost
    stop: function() { return tile('rose', p('M36 14 h24 l17 17 v24 l-17 17 h-24 l-17 -17 v-24Z', '#e0453a') + t(48, 50, 'STOP', 15, '#fff') + p('M48 72 v18', 'none', 'stroke="#8a95a8" stroke-width="5"')); },
    worker: function() { return tile('mint', r(6, 62, 84, 26, '#c99a5e', 3) + bust(48, 34, 13, { shirt: '#2f8a6a', hair: '#2d2320' }) + r(54, 50, 14, 9, '#fff', 2, Sf) + p('M57 54.5 h8', 'none', 'stroke="#2b3444" stroke-width="1.4"')); },
    talk: function() { return tile('lilac', bust(30, 48, 14, { shirt: '#4d7fd0' }) + bubble(46, 12, 42, 30, '123', 13)); },
    nodoor: function() { return tile('warm', r(24, 16, 48, 72, '#bfe0f5', 3) + p('M48 16 v72', 'none') + '<circle cx="48" cy="52" r="30" fill="none" stroke="#d9534a" stroke-width="5"/><path d="M27 31 L69 73" stroke="#d9534a" stroke-width="5"/>'); },
    meet: function() { return tile('sky', p('M48 84 V22', 'none', 'stroke="#6b7487" stroke-width="4"') + p('M48 22 h28 l-6 8 6 8 h-28Z', '#ffcc33') + kid(26, 86, 40, { arms: 'wave' }) + kid(74, 86, 44, { shirt: '#3f8f6b', long: true, hair: '#a8642c', arms: 'wave' })); },
    run: function() { return tile('sand', kid(46, 86, 60, { arms: 'out', mouth: 'o' }) + p('M10 40 h14 M6 52 h14 M12 64 h12', 'none', 'stroke="#c08a2b" stroke-width="2.4" stroke-linecap="round"')); },
    car: function() { return tile('sky', p('M6 76 h84', 'none') + p('M12 68 v-14 l12 -14 h32 l14 14 h10 v14Z', '#3a7bd5') + r(28, 44, 14, 10, '#d8efff', 1, Sf) + r(46, 44, 14, 10, '#d8efff', 1, Sf) + c(26, 70, 7, '#2b3444', '') + c(70, 70, 7, '#2b3444', '')); },
    hide: function() { return tile('night', r(8, 40, 80, 22, '#8a7ad0', 4) + r(12, 62, 6, 20, '#6d5bd0', 1) + r(78, 62, 6, 20, '#6d5bd0', 1) + c(48, 72, 7, SKIN[0]) + c(45, 72, 1.2, OL, '') + c(51, 72, 1.2, OL, '')); },
    shh: function() { return tile('lilac', bust(48, 40, 16, { mouth: 'none' }) + p('M48 40 v20', 'none', 'stroke="' + SKIN[1] + '" stroke-width="5" stroke-linecap="round"')); },

    // rules
    check: function() { return tile('mint', bust(30, 44, 13, {}) + bust(68, 36, 15, { shirt: '#3f8f6b', hair: '#2d2320' }) + bubble(10, 8, 34, 22, '?', 15)); },
    body: function() { return tile('lilac', kid(48, 88, 70, { arms: 'out', shirt: '#6d5bd0' }) + p('M14 20 q6 -10 12 0 q6 -10 12 0 q0 8 -12 16 q-12 -8 -12 -16Z', '#e0453a', Sf)); },
    gift: function() { return tile('rose', r(22, 40, 52, 42, '#e0453a', 4) + r(18, 32, 60, 12, '#f06a5c', 3) + r(44, 32, 8, 50, '#ffcc33', 0) + p('M48 32 q-14 -16 -18 -4 q4 6 18 4 q14 2 18 -4 q-4 -12 -18 4Z', '#ffcc33')); },
    family: function() { return tile('warm', kid(22, 88, 62, { shirt: '#3a7bd5', hair: '#2d2320' }) + kid(48, 88, 58, { shirt: '#e07b39', long: true, hair: '#5a3a22' }) + kid(74, 88, 40, { shirt: '#3f8f6b', arms: 'up', hair: '#a8642c' })); },
    tablet: function() { return tile('sky', r(18, 16, 60, 70, '#2f3a4f', 8) + r(24, 24, 48, 50, '#e8f3ff', 3, Sf) + r(30, 34, 36, 8, '#fff', 2, Sf) + r(30, 50, 36, 8, '#fff', 2, Sf) + cross(70, 22, 0.8)); },

    // earthquake
    drop: function() { return tile('sand', p('M6 84 h84', 'none') + onKnees(36, 84, 1.1, {}) + p('M48 20 v14 m-6 -6 l6 6 6 -6', 'none', 'stroke="#c08a2b" stroke-width="3" stroke-linecap="round"')); },
    cover: function() { return tile('sand', p('M6 86 h84', 'none') + table(14, 46, 68, 34) + onKnees(30, 86, 0.95, {})); },
    hold: function() { return tile('sand', p('M6 86 h84', 'none') + table(14, 46, 68, 34) + onKnees(30, 86, 0.95, {}) + c(70, 66, 4, SKIN[0], Sf) + p('M62 66 h6', 'none') + p('M86 24 l-6 6 6 6 -6 6', 'none', 'stroke="#c08a2b" stroke-width="2.4" stroke-linecap="round"')); },
    bed: function() { return tile('night', r(8, 56, 80, 14, '#8a5a3a', 3) + r(8, 44, 10, 36, '#8a5a3a', 2) + r(18, 46, 68, 12, '#9cc3e8', 3) + r(22, 36, 26, 14, '#fff', 6) + c(34, 46, 7, SKIN[0]) + p('M8 88 h80', 'none')); },
    window: function() { return tile('sky', r(18, 14, 60, 64, '#bfe0f5', 3) + p('M48 14 v64 M18 46 h60', 'none') + cross(76, 76, 1.1)); },
    outside: function() { return tile('mint', p('M6 84 h84', 'none') + r(64, 30, 24, 54, '#cfd6e2', 1) + p('M14 26 V84', 'none', 'stroke="#6b7487" stroke-width="3"') + p('M6 30 h20', 'none', 'stroke="#6b7487" stroke-width="2"') + onKnees(34, 84, 0.9, {})); },
    shoes: function() { return tile('warm', p('M12 70 v-18 q0 -6 8 -6 q6 0 8 6 l10 6 q10 4 10 12 v4 h-36Z', '#3a7bd5') + p('M50 74 v-18 q0 -6 8 -6 q6 0 8 6 l10 6 q10 4 10 12 v4 h-36Z', '#3a7bd5') + p('M10 76 h40 M48 80 h40', 'none')); },
    bay: function() {
      return tile('sky', p('M2 60 Q30 50 48 62 T94 58 V94 H2Z', '#7cc5f0', '') + p('M8 60 q8 -30 26 -26 q10 2 14 26', '#7fb26a', Sf) + p('M50 62 q14 -26 38 -18 v18', '#7fb26a', Sf) +
        p('M20 82 q20 -10 40 -2 q14 6 30 -6', 'none', 'stroke="#c0352b" stroke-width="2.4" stroke-dasharray="5 4"'));
    },
    calendar: function() { return tile('lilac', r(16, 20, 64, 62, '#fff', 6) + r(16, 20, 64, 16, '#6d5bd0', 6) + p('M30 14 v12 M66 14 v12', 'none') + t(48, 32, 'OCT', 10, '#fff') + t(48, 72, '3', 30, '#6d5bd0') + p('M64 48 l3 6 6 1 -4.5 4 1 6 -5.5 -3 -5.5 3 1 -6 -4.5 -4 6 -1Z', '#ffcc33', Sf)); },
    shelf: function() { return tile('sand', r(26, 10, 44, 80, '#b07a4a', 2) + p('M26 34 h44 M26 58 h44', 'none') + r(32, 18, 8, 16, '#e07b39', 1) + r(42, 22, 8, 12, '#3a7bd5', 1) + r(34, 44, 24, 14, '#e8c49a', 1) + cross(76, 76, 1.1)); },
    hat: function() { return tile('sky', p('M24 62 q0 -30 24 -30 q24 0 24 30Z', '#e07b39') + r(16, 60, 64, 8, '#c96a2c', 4) + c(48, 30, 6, '#fff')); },
    gloves: function() { return tile('mint', hand(34, 50, 2.2, -10).replace(SKIN[0], '#7fb26a') + hand(64, 52, 2.2, 10).replace(SKIN[0], '#7fb26a')); },

    // fire
    sdr: function() { return tile('warm', p('M6 84 h84', 'none') + '<g transform="rotate(-90 48 72)">' + kid(48, 98, 44, { arms: 'up' }) + '</g>' + p('M18 50 a12 12 0 1 1 6 10', 'none', 'stroke="#c08a2b" stroke-width="2.6" stroke-linecap="round"') + p('M22 62 l2 -4 4 3', 'none', 'stroke="#c08a2b" stroke-width="2.6" stroke-linecap="round"')); },
    alarm: function() { return tile('sky', c(48, 40, 24, '#f4f6fa') + c(48, 40, 14, '#e3e8ef', Sf) + c(48, 40, 3, '#e0453a', '') + p('M18 70 q-6 -6 0 -12 M78 70 q6 -6 0 -12 M12 76 q-10 -12 0 -24 M84 76 q10 -12 0 -24', 'none', 'stroke="#e0453a" stroke-width="2.4" stroke-linecap="round"')); },
    crawl: function() { return tile('warm', p('M6 84 h84', 'none') + '<rect x="4" y="10" width="88" height="34" rx="16" fill="#c9ced6" opacity=".8"/>' + onKnees(30, 84, 1.05, {}) + p('M76 64 h12 m-5 -5 l5 5 -5 5', 'none', 'stroke="#2f9e57" stroke-width="3" stroke-linecap="round"')); },
    tree: function() { return tile('mint', p('M6 84 h84', 'none') + tree(32, 86, 1.25) + kid(64, 86, 40, { arms: 'wave' }) + kid(80, 86, 30, { shirt: '#e07b39', long: true, hair: '#a8642c' })); },
    firefighter: function() {
      return tile('rose', bust(48, 46, 15, { shirt: '#3a3f4b', hair: '#2d2320' }) + p('M28 40 q0 -22 20 -22 q20 0 20 22 h6 v4 h-52 v-4Z', '#e0453a') + r(42, 22, 12, 10, '#ffcc33', 2) +
        p('M30 76 h36', 'none', 'stroke="#ffcc33" stroke-width="4"'));
    },
    matches: function() { return tile('warm', r(22, 40, 52, 30, '#e07b39', 3) + r(22, 48, 52, 14, '#fff', 0, Sf) + p('M60 40 l14 -20', 'none', 'stroke="#c99a5e" stroke-width="4" stroke-linecap="round"') + c(75, 19, 4, '#c0352b', Sf)); },
    twoways: function() {
      return tile('sky', r(10, 12, 76, 74, '#fff', 3) + r(16, 54, 16, 32, '#c99a5e', 1) + r(60, 22, 20, 18, '#bfe0f5', 1) +
        p('M44 62 L24 70', 'none', 'stroke="#2f9e57" stroke-width="3" stroke-linecap="round"') + p('M28 64 l-4 6 6 2', 'none', 'stroke="#2f9e57" stroke-width="3" stroke-linecap="round"') +
        p('M50 54 L66 40', 'none', 'stroke="#2f9e57" stroke-width="3" stroke-linecap="round"') + p('M60 40 h6 v6', 'none', 'stroke="#2f9e57" stroke-width="3" stroke-linecap="round"') + t(24, 48, '1', 12, '#2f9e57') + t(70, 54, '2', 12, '#2f9e57'));
    },
    door: function() { return tile('warm', r(26, 12, 40, 76, '#c99a5e', 2) + c(58, 52, 3, '#ffcc33', Sf) + hand(48, 40, 1.5, 90) + p('M76 30 q4 6 0 12 M82 26 q6 10 0 20', 'none', 'stroke="#e07b39" stroke-width="2.4" stroke-linecap="round"')); },
    dropflat: function() { return tile('warm', p('M6 80 h84', 'none') + lying(20, 78, 1.05) + p('M48 18 v16 m-6 -6 l6 6 6 -6', 'none', 'stroke="#c08a2b" stroke-width="3" stroke-linecap="round"')); },
    roll: function() { return tile('warm', p('M6 84 h84', 'none') + c(48, 62, 18, '#4d7fd0') + head(48, 62, 9, { eyes: 'closed' }) + p('M18 40 a32 32 0 0 1 60 0', 'none', 'stroke="#c08a2b" stroke-width="2.6" stroke-linecap="round"') + p('M74 34 l4 6 6 -4', 'none', 'stroke="#c08a2b" stroke-width="2.6" stroke-linecap="round"')); },

    // first aid
    wash: function() { return tile('sky', p('M30 18 h30 v10 h-8 v6', '#cfd6e2') + water(52, 40, 1) + hand(40, 66, 1.6, -20) + hand(58, 66, 1.6, 20) + c(30, 52, 4, '#fff', Sf) + c(70, 50, 3, '#fff', Sf) + c(66, 40, 2.5, '#fff', Sf)); },
    bandage: function() { return tile('mint', '<g transform="rotate(-30 48 48)">' + r(14, 36, 68, 24, '#f4c98a', 10) + r(36, 36, 24, 24, '#e8b878', 2, Sf) + c(42, 44, 1.2, OL, '') + c(54, 44, 1.2, OL, '') + c(42, 52, 1.2, OL, '') + c(54, 52, 1.2, OL, '') + '</g>'); },
    tap: function() { return tile('sky', p('M22 20 h40 v12 h-12 v8', '#cfd6e2') + r(18, 14, 10, 18, '#aab4c4', 2) + p('M54 44 v30', 'none', 'stroke="#5fb0ea" stroke-width="7" stroke-linecap="round"') + hand(56, 76, 1.5, -80) + t(78, 34, '10′', 12, '#3a7bd5')); },
    icepack: function() { return tile('sky', r(20, 30, 56, 40, '#7fc0ea', 10) + p('M34 42 l6 6 M52 40 l6 6 M42 54 l6 6', 'none', 'stroke="#fff" stroke-width="2.4" stroke-linecap="round"') + cloth(14, 62, 68, 16, '#fff')); },
    press: function() { return tile('mint', cloth(24, 40, 48, 24) + hand(48, 46, 1.6, 0)); },
    rinse: function() { return tile('sky', water(40, 18, 1.3) + water(56, 26, 1) + p('M30 50 v16 a18 10 0 0 0 36 0 v-16', '#7cc5f0') + '<ellipse cx="48" cy="50" rx="18" ry="6" fill="#b9e0f7" ' + S + '/>'); },
    tipback: function() { return tile('rose', '<g transform="rotate(-25 40 50)">' + bust(40, 44, 15, { mouth: 'flat' }) + '</g>' + cross(76, 24, 1.1)); },
    ice: function() { return tile('sky', r(30, 32, 34, 34, '#d8f0ff', 6) + p('M38 40 l8 0 M38 46 l14 0', 'none', 'stroke="#fff" stroke-width="2.4" stroke-linecap="round"') + cross(74, 74, 1.1)); },
    butter: function() { return tile('warm', r(16, 58, 64, 10, '#cfd6e2', 4) + r(28, 40, 40, 20, '#ffe48a', 3) + cross(74, 26, 1.1)); },

    // kit
    water: function() { return tile('sky', r(30, 26, 36, 58, '#bfe3fb', 8) + r(38, 16, 20, 12, '#3a7bd5', 3) + p('M30 52 h36', 'none', 'stroke="#7fc0ea" stroke-width="2"') + water(48, 58, 1)); },
    cans: function() { return tile('warm', r(16, 40, 26, 40, '#e0453a', 4) + p('M16 50 h26 M16 70 h26', 'none') + r(48, 30, 30, 50, '#ffcc33', 3) + p('M54 44 h18 M54 52 h12', 'none')); },
    opener: function() { return tile('sand', p('M24 74 L56 42', 'none', 'stroke="#8fa0b8" stroke-width="8" stroke-linecap="round"') + c(64, 34, 12, '#cfd6e2') + c(64, 34, 4, '#8fa0b8', Sf)); },
    flashlight: function() { return tile('night', '<path d="M60 30 L92 14 V58 Z" fill="#fff6b0" opacity=".9"/>' + r(16, 32, 34, 18, '#3a7bd5', 4) + p('M50 30 l12 -4 v30 l-12 -4Z', '#5b8fe0') + r(26, 38, 8, 6, '#ffcc33', 2, Sf)); },
    batteries: function() { return tile('mint', r(22, 26, 18, 50, '#2b3444', 3) + r(22, 26, 18, 18, '#e0a53a', 3) + r(27, 21, 8, 5, '#cfd6e2', 1, Sf) + r(54, 26, 18, 50, '#2b3444', 3) + r(54, 26, 18, 18, '#e0a53a', 3) + r(59, 21, 8, 5, '#cfd6e2', 1, Sf)); },
    radio: function() { return tile('sand', r(14, 34, 68, 44, '#e07b39', 6) + p('M24 34 L60 14', 'none') + c(36, 56, 12, '#2b3444') + c(36, 56, 6, '#555e70', '') + r(56, 46, 20, 8, '#fff6b0', 2, Sf) + c(66, 66, 4, '#fff', Sf)); },
    whistle: function() { return tile('lilac', p('M22 48 a16 16 0 1 0 30 8 h22 v-14 h-36Z', '#ffcc33') + c(36, 54, 4, '#2b3444', '') + p('M74 40 v-12', 'none') + p('M80 36 q6 -4 0 -10', 'none', 'stroke="#6d5bd0" stroke-width="2" stroke-linecap="round"')); },
    meds: function() { return tile('rose', r(30, 30, 36, 50, '#fff', 6) + r(32, 18, 32, 14, '#e07b39', 3) + r(36, 46, 24, 18, '#fbd9d6', 2, Sf) + r(45, 49, 6, 12, '#e0453a', 1, '') + r(42, 52, 12, 6, '#e0453a', 1, '')); },
    charger: function() { return tile('mint', r(20, 30, 40, 44, '#2f3a4f', 6) + p('M44 40 l-8 12 h8 l-6 12', 'none', 'stroke="#ffcc33" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"') + p('M60 52 h10 q8 0 8 -8 v-14', 'none') + r(72, 22, 12, 10, '#cfd6e2', 2)); },
    blanket: function() { return tile('lilac', p('M14 34 h68 v40 q-34 10 -68 0Z', '#8b7ce0') + p('M14 46 h68 M14 58 h68', 'none', 'stroke="#fff" stroke-width="2" stroke-dasharray="6 4"')); },
    candle: function() { return tile('warm', r(38, 44, 20, 40, '#fff6e8', 3) + p('M48 44 v-6', 'none') + flame(48, 38, 0.8)); },
    cup: function() { return tile('sky', p('M32 34 h32 l-4 44 h-24Z', '#fff') + p('M34 46 h28', 'none', 'stroke="#7fc0ea" stroke-width="2"')); },
    icecream: function() { return tile('rose', p('M36 50 L48 86 L60 50Z', '#e8b878') + c(42, 44, 10, '#fbd0e0') + c(54, 44, 10, '#fff1c4') + c(48, 34, 10, '#c48a4e')); },
    skate: function() { return tile('sky', r(12, 48, 72, 10, '#e07b39', 5) + c(26, 64, 6, '#2b3444', '') + c(70, 64, 6, '#2b3444', '')); }
  };

  // A picture tile. label: an accessible name (otherwise hidden from readers).
  function pic(id, label) {
    var fn = PICS[id];
    var body = fn ? fn() : tile('sky', '');
    return svg('0 0 96 96', body, 'sg-pic', label);
  }

  // The hero: home, the meeting-place tree, a family together.
  function hero(label) {
    var id = uid('sky'), g = uid('gr');
    var b = '<defs>' + lin(id, '#dff0ff', '#fdf6ea') + lin(g, '#9fd27f', '#6fae55') + '</defs>' +
      '<rect width="360" height="180" fill="url(#' + id + ')"/>' +
      c(310, 40, 18, '#ffd84d', Sf) +
      p('M0 140 Q90 118 180 132 T360 126 V180 H0Z', 'url(#' + g + ')', '') +
      house(150, 146, 92, { light: true }) +
      tree(76, 150, 1.5) +
      p('M60 150 h40', 'none', 'stroke="#c99a5e" stroke-width="3"') +
      kid(262, 156, 54, { shirt: '#3a7bd5', hair: '#2d2320', arms: 'down' }) +
      kid(290, 156, 50, { shirt: '#e07b39', long: true, hair: '#5a3a22', arms: 'down' }) +
      kid(238, 158, 34, { shirt: '#3f8f6b', hair: '#a8642c', arms: 'wave' }) +
      kid(314, 158, 30, { shirt: '#8b7ce0', long: true, hair: '#e0b25c', arms: 'up' }) +
      '<g transform="translate(176 24)">' + p('M20 0 L38 6 V20 C38 32 30 39 20 44 C10 39 2 32 2 20 V6Z', '#6d5bd0') + check(20, 21, 0.9, '#2f9e57') + '</g>';
    return svg('0 0 360 180', b, 'sg-hero-art', label);
  }

  // A ring that fills as a countdown goes (drill "hold on").
  function ring(frac, label) {
    var R = 44, C = 2 * Math.PI * R, f = Math.max(0, Math.min(1, frac));
    return svg('0 0 100 100', '<circle cx="50" cy="50" r="' + R + '" fill="#fff" stroke="#efe3cc" stroke-width="8"/>' +
      '<circle cx="50" cy="50" r="' + R + '" fill="none" stroke="#e0453a" stroke-width="8" stroke-linecap="round" stroke-dasharray="' + (C * f).toFixed(1) + ' ' + C.toFixed(1) + '" transform="rotate(-90 50 50)"/>' +
      t(50, 60, label || '', 26, OL), 'sg-ring');
  }

  return { PICS: PICS, pic: pic, hero: hero, ring: ring };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = SeguroArt;
