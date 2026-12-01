/* ================================================================
   MEMORIZA — the drawings (js/memoriza-art.js)
   Hand-built SVG, light theme. Every function returns an SVG string
   made only from our own numbers and colours (never from saved text).
   Gradient ids carry a counter so two drawings on one page never
   share an id.
   ================================================================ */

var MemorizaArt = (function () {
  'use strict';

  var uid = 0;
  function id(p) { uid++; return 'mz' + p + uid; }
  function svg(w, h, body, label) {
    return '<svg viewBox="0 0 ' + w + ' ' + h + '" width="100%" height="100%" ' +
      (label ? 'role="img" aria-label="' + label + '"' : 'aria-hidden="true"') + ' focusable="false">' + body + '</svg>';
  }

  // The hero: a wooden card box (the Leitner box) with index cards in
  // five sections, a quill and a ribbon star.
  function hero() {
    var wood = id('w'), wood2 = id('v'), card = id('c');
    var b = '<defs>' +
      '<linearGradient id="' + wood + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#C98B50"/><stop offset="1" stop-color="#8A5527"/></linearGradient>' +
      '<linearGradient id="' + wood2 + '" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#A7692F"/><stop offset=".5" stop-color="#C07D40"/><stop offset="1" stop-color="#9A5F2A"/></linearGradient>' +
      '<linearGradient id="' + card + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="#F3EEE2"/></linearGradient>' +
      '</defs>' +
      '<ellipse cx="80" cy="112" rx="66" ry="6" fill="#1c1b29" opacity=".10"/>';
    // cards sticking out of five sections, each a little higher at the back
    var cols = ['#5B8DEF', '#22A06B', '#F2A93B', '#E5604D', '#8B5CF6'];
    for (var i = 0; i < 5; i++) {
      var x = 26 + i * 22, y = 30 + (i % 2) * 6 - i * 2;
      b += '<g transform="rotate(' + (-6 + i * 3) + ' ' + (x + 9) + ' 70)">' +
        '<rect x="' + x + '" y="' + y + '" width="26" height="46" rx="3" fill="url(#' + card + ')" stroke="#D8CFBD" stroke-width="1.2"/>' +
        '<rect x="' + x + '" y="' + y + '" width="26" height="6" rx="2" fill="' + cols[i] + '"/>' +
        '<path d="M' + (x + 5) + ' ' + (y + 14) + 'h16M' + (x + 5) + ' ' + (y + 20) + 'h12M' + (x + 5) + ' ' + (y + 26) + 'h14" stroke="#B8B2A4" stroke-width="2" stroke-linecap="round"/></g>';
    }
    // the box
    b += '<path d="M16 64h128l-6 42a6 6 0 0 1-6 5H28a6 6 0 0 1-6-5z" fill="url(#' + wood + ')"/>' +
      '<path d="M16 64h128" stroke="#6B3F17" stroke-width="3" stroke-linecap="round"/>' +
      '<path d="M24 76h112M26 90h108" stroke="#7A4A1E" stroke-width="1" opacity=".35"/>' +
      '<rect x="62" y="78" width="36" height="16" rx="3" fill="#FFF8E6" stroke="#6B3F17" stroke-width="1.6"/>' +
      '<path d="M69 86h22" stroke="#9A5F2A" stroke-width="2" stroke-linecap="round"/>' +
      '<rect x="16" y="60" width="128" height="6" rx="3" fill="url(#' + wood2 + ')"/>';
    // the quill, leaning on the box
    b += '<g transform="rotate(28 140 40)">' +
      '<path d="M140 6c10 10 12 30 2 52l-4 2c-6-18-6-36 2-54z" fill="#F7F3EA" stroke="#C9BFA9" stroke-width="1.2"/>' +
      '<path d="M140 8c-1 18-1 34-1 52" stroke="#B5AA92" stroke-width="1.2"/>' +
      '<path d="M139 60l-1 10 3-9z" fill="#3A3A4A"/></g>';
    // a gold star
    b += '<g transform="translate(14 14)">' + starPath(12, '#F5B82E', '#B8860B') + '</g>';
    return svg(160, 120, b);
  }

  function starPath(r, fill, stroke) {
    var pts = [];
    for (var i = 0; i < 10; i++) {
      var a = Math.PI / 5 * i - Math.PI / 2, rr = i % 2 ? r * 0.45 : r;
      pts.push((r + rr * Math.cos(a)).toFixed(1) + ',' + (r + rr * Math.sin(a)).toFixed(1));
    }
    return '<polygon points="' + pts.join(' ') + '" fill="' + fill + '" stroke="' + stroke + '" stroke-width="1.2" stroke-linejoin="round"/>';
  }
  function star(on, size) {
    var r = 12;
    return '<svg viewBox="0 0 24 24" width="' + (size || 18) + '" height="' + (size || 18) + '" aria-hidden="true" focusable="false">' +
      starPath(r, on ? '#F5B82E' : '#E5E2EC', on ? '#B8860B' : '#C9C5D6') + '</svg>';
  }

  // The parent-verified seal: a gold medal on a ribbon with a check.
  function seal(size) {
    var g = id('s');
    return '<svg viewBox="0 0 40 48" width="' + (size || 28) + '" height="' + Math.round((size || 28) * 1.2) + '" aria-hidden="true" focusable="false">' +
      '<defs><radialGradient id="' + g + '" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#FFE38A"/><stop offset="1" stop-color="#D99A12"/></radialGradient></defs>' +
      '<path d="M10 26l-4 20 8-5 5 7 4-18z" fill="#2563EB"/><path d="M30 26l4 20-8-5-5 7-4-18z" fill="#1D4ED8"/>' +
      '<circle cx="20" cy="18" r="15" fill="url(#' + g + ')" stroke="#B07A08" stroke-width="1.6"/>' +
      '<circle cx="20" cy="18" r="11" fill="none" stroke="#FFF3C4" stroke-width="1.2" opacity=".8"/>' +
      '<path d="M13.5 18.5l4.5 4.5 8.5-9" fill="none" stroke="#7A4F00" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  }

  // Pack pictures, 64×64.
  function pack(kind) {
    var b = '', g = id('p'), g2 = id('q');
    if (kind === 'prayers') {
      // a lit candle beside a small wooden cross
      b = '<defs><linearGradient id="' + g + '" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#FFF6E0"/><stop offset=".6" stop-color="#FFFFFF"/><stop offset="1" stop-color="#EFE3C4"/></linearGradient>' +
        '<radialGradient id="' + g2 + '" cx=".5" cy=".6" r=".5"><stop offset="0" stop-color="#FFE9A8" stop-opacity=".9"/><stop offset="1" stop-color="#FFE9A8" stop-opacity="0"/></radialGradient></defs>' +
        '<circle cx="24" cy="16" r="15" fill="url(#' + g2 + ')"/>' +
        '<path d="M24 5c4 5 5 8 5 10a5 5 0 0 1-10 0c0-2 1-5 5-10z" fill="#F59E0B"/><path d="M24 10c2 3 2 4 2 5.5a2 2 0 0 1-4 0c0-1.5 0-2.5 2-5.5z" fill="#FFF1B8"/>' +
        '<path d="M24 20v4" stroke="#3A3A4A" stroke-width="1.5"/>' +
        '<rect x="16" y="24" width="16" height="30" rx="3" fill="url(#' + g + ')" stroke="#D9C9A0" stroke-width="1.2"/>' +
        '<path d="M18 28c2 1 3 4 2 7" stroke="#EFE3C4" stroke-width="2" fill="none" stroke-linecap="round"/>' +
        '<ellipse cx="24" cy="56" rx="13" ry="3.5" fill="#B8860B"/><rect x="11" y="53" width="26" height="3" rx="1.5" fill="#D4A72C"/>' +
        '<rect x="45" y="22" width="5" height="32" rx="1.5" fill="#8A5527"/><rect x="39" y="30" width="17" height="5" rx="1.5" fill="#A7692F"/>' +
        '<ellipse cx="47.5" cy="56" rx="7" ry="2.2" fill="#6B3F17" opacity=".5"/>';
    } else if (kind === 'poems') {
      // a scroll and a quill
      b = '<defs><linearGradient id="' + g + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFBF0"/><stop offset="1" stop-color="#F1E6CC"/></linearGradient></defs>' +
        '<rect x="12" y="12" width="34" height="42" rx="2" fill="url(#' + g + ')" stroke="#CDBB91" stroke-width="1.2"/>' +
        '<rect x="9" y="8" width="40" height="7" rx="3.5" fill="#E7D6AE" stroke="#BFA772" stroke-width="1.2"/>' +
        '<rect x="9" y="51" width="40" height="7" rx="3.5" fill="#E7D6AE" stroke="#BFA772" stroke-width="1.2"/>' +
        '<path d="M18 22h22M18 28h18M18 34h22M18 40h14" stroke="#8C7B57" stroke-width="2" stroke-linecap="round"/>' +
        '<g transform="rotate(30 50 30)"><path d="M50 2c8 8 9 22 2 38l-3 1c-4-13-4-26 1-39z" fill="#FFFFFF" stroke="#9AA3B8" stroke-width="1.2"/>' +
        '<path d="M50 4c-1 13-1 25-1 37" stroke="#9AA3B8" stroke-width="1"/><path d="M49 41l-1 8 3-7z" fill="#1c1b29"/></g>';
    } else if (kind === 'bible') {
      // a closed book with a gold cross and a red ribbon
      b = '<defs><linearGradient id="' + g + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7F1D1D"/><stop offset="1" stop-color="#4C0F0F"/></linearGradient></defs>' +
        '<path d="M14 10h34a4 4 0 0 1 4 4v38a4 4 0 0 1-4 4H14z" fill="#F3EAD7" stroke="#C9B793" stroke-width="1"/>' +
        '<path d="M50 14v38" stroke="#D9C9A6" stroke-width="1.5"/>' +
        '<rect x="10" y="8" width="38" height="46" rx="4" fill="url(#' + g + ')"/>' +
        '<rect x="10" y="8" width="6" height="46" rx="3" fill="#3B0B0B" opacity=".55"/>' +
        '<rect x="13" y="11" width="32" height="40" rx="2" fill="none" stroke="#D4A72C" stroke-width="1" opacity=".7"/>' +
        '<rect x="27.5" y="17" width="5" height="24" rx="1" fill="#E8B931"/><rect x="21" y="23" width="18" height="5" rx="1" fill="#E8B931"/>' +
        '<path d="M38 54v8l3-2.5 3 2.5v-8" fill="#DC2626"/>';
    } else if (kind === 'tables') {
      // a slate with 7 × 8
      b = '<rect x="6" y="10" width="52" height="42" rx="5" fill="#B7793F"/>' +
        '<rect x="10" y="14" width="44" height="34" rx="3" fill="#2F4A3A"/>' +
        '<g fill="none" stroke="#F4F1E8" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">' +
        '<path d="M15 21h7l-4 12"/>' +                                   // 7
        '<path d="M26 24l5 5M31 24l-5 5"/>' +                            // ×
        '<path d="M39 22a3 3 0 1 1 0 6a3.4 3.4 0 1 1 0 7a3.4 3.4 0 1 1 0-7a3 3 0 1 1 0-6z"/>' + // 8
        '<path d="M15 41h34" stroke="#C8D6CC" stroke-width="1.6" opacity=".6"/></g>' +
        '<rect x="44" y="48" width="10" height="4" rx="1" fill="#F4F1E8"/>';
    } else if (kind === 'capitals') {
      // a globe with a red pin
      b = '<defs><radialGradient id="' + g + '" cx=".35" cy=".35" r=".75"><stop offset="0" stop-color="#7CC4F5"/><stop offset="1" stop-color="#2563EB"/></radialGradient></defs>' +
        '<circle cx="30" cy="32" r="22" fill="url(#' + g + ')"/>' +
        '<path d="M18 20c5-2 8 1 7 5s-6 3-7 8 3 8 1 11c-5-4-8-10-7-17 1-3 3-5 6-7zM34 14c5 0 11 4 13 9-3 1-6-1-8 2s1 6-2 8-6-1-7-4 0-6 2-8 0-5 2-7zM36 40c3-1 6 1 7 3-2 3-5 5-8 6 0-3-1-6 1-9z" fill="#4ADE80" stroke="#15803D" stroke-width=".8"/>' +
        '<ellipse cx="30" cy="32" rx="22" ry="22" fill="none" stroke="#1E3A8A" stroke-width="1.4"/>' +
        '<path d="M8 32h44M30 10c-8 8-8 36 0 44M30 10c8 8 8 36 0 44" fill="none" stroke="#DBEAFE" stroke-width=".8" opacity=".6"/>' +
        '<path d="M46 6a7 7 0 0 1 7 7c0 5-7 12-7 12s-7-7-7-12a7 7 0 0 1 7-7z" fill="#DC2626" stroke="#991B1B" stroke-width="1"/>' +
        '<circle cx="46" cy="13" r="2.6" fill="#FFFFFF"/>' +
        '<rect x="20" y="56" width="20" height="3" rx="1.5" fill="#94A3B8"/>';
    } else {
      // custom: a notebook and a pencil
      b = '<rect x="12" y="8" width="36" height="48" rx="3" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.4"/>' +
        '<path d="M18 8v48" stroke="#FCA5A5" stroke-width="1.4"/>' +
        '<path d="M22 20h20M22 27h20M22 34h16M22 41h18" stroke="#93C5FD" stroke-width="1.6" stroke-linecap="round"/>' +
        '<g fill="#64748B"><circle cx="12" cy="16" r="2"/><circle cx="12" cy="28" r="2"/><circle cx="12" cy="40" r="2"/><circle cx="12" cy="52" r="2"/></g>' +
        '<g transform="rotate(40 46 40)"><rect x="42" y="14" width="8" height="34" rx="1" fill="#FBBF24" stroke="#B45309" stroke-width="1"/>' +
        '<rect x="42" y="14" width="8" height="5" fill="#F472B6"/><path d="M42 48l4 8 4-8z" fill="#F5DEB3" stroke="#B45309" stroke-width="1"/><path d="M45 54l1 2 1-2z" fill="#1c1b29"/></g>';
    }
    return svg(64, 64, b);
  }

  // Step icons, 32×32: listen, fill in, first letters, from memory.
  function step(n) {
    var b;
    if (n === 1) {
      b = '<path d="M6 12h5l7-6v20l-7-6H6z" fill="currentColor"/>' +
        '<path d="M22 11c2 2 2 8 0 10M25 8c4 4 4 12 0 16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>';
    } else if (n === 2) {
      b = '<rect x="3" y="9" width="10" height="14" rx="2" fill="none" stroke="currentColor" stroke-width="2.4" stroke-dasharray="3 2.4"/>' +
        '<path d="M17 12h12M17 20h8" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>';
    } else if (n === 3) {
      b = '<path d="M4 24L10 7l6 17M6.5 18h7" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>' +
        '<path d="M19 24h4M25 24h4" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>';
    } else {
      b = '<path d="M16 27s-11-6.5-11-14a6 6 0 0 1 11-3.3A6 6 0 0 1 27 13c0 7.5-11 14-11 14z" fill="currentColor"/>' +
        '<path d="M11 13.5l3.5 3.5 6.5-6.5" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>';
    }
    return '<svg viewBox="0 0 32 32" width="26" height="26" aria-hidden="true" focusable="false">' + b + '</svg>';
  }

  // Small UI icons.
  function icon(name) {
    var b = {
      play: '<path d="M8 5l14 9-14 9z" fill="currentColor"/>',
      stop: '<rect x="7" y="7" width="14" height="14" rx="2" fill="currentColor"/>',
      lock: '<rect x="6" y="12" width="16" height="11" rx="2.5" fill="currentColor"/><path d="M9.5 12V9a4.5 4.5 0 0 1 9 0v3" fill="none" stroke="currentColor" stroke-width="2.4"/>',
      check: '<path d="M6 14.5l5 5 11-11" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>',
      cross: '<path d="M8 8l12 12M20 8L8 20" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>',
      eye: '<path d="M2 14s4.5-8 12-8 12 8 12 8-4.5 8-12 8S2 14 2 14z" fill="none" stroke="currentColor" stroke-width="2.2"/><circle cx="14" cy="14" r="3.6" fill="currentColor"/>',
      keys: '<rect x="2" y="7" width="24" height="15" rx="3" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M6 11h2M10 11h2M14 11h2M18 11h2M7 15h2M11 15h2M15 15h2M19 15h1M9 19h10" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
      mic: '<rect x="10" y="3" width="8" height="14" rx="4" fill="currentColor"/><path d="M6 13a8 8 0 0 0 16 0M14 21v4M10 25h8" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
      plus: '<path d="M14 6v16M6 14h16" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>',
      trash: '<path d="M6 8h16M11 8V5h6v3M8 8l1 15h10l1-15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>',
      edit: '<path d="M5 23l1-5L18 6l4 4-12 12z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/>',
      repeat: '<path d="M6 12a8 8 0 0 1 14-4l2 2M22 16a8 8 0 0 1-14 4l-2-2" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><path d="M22 5v5h-5M6 23v-5h5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>',
      bulb: '<path d="M14 3a8 8 0 0 0-5 14c1 1 1.5 2 1.5 3h7c0-1 .5-2 1.5-3A8 8 0 0 0 14 3z" fill="currentColor"/><path d="M10.5 23h7M11.5 26h5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>'
    }[name] || '';
    return '<svg viewBox="0 0 28 28" width="22" height="22" aria-hidden="true" focusable="false">' + b + '</svg>';
  }

  // The parent and kid at the recital: a medal on a stand, with sound
  // waves from a little speaker figure.
  function recital() {
    var g = id('r');
    var b = '<defs><linearGradient id="' + g + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E0ECFF"/><stop offset="1" stop-color="#F5F8FF"/></linearGradient></defs>' +
      '<rect x="0" y="0" width="160" height="100" rx="16" fill="url(#' + g + ')"/>' +
      // a kid reciting (simple figure)
      '<circle cx="46" cy="38" r="12" fill="#F2C9A0"/><path d="M34 37c-1-11 9-15 15-13 6 1 10 6 9 13-3-5-8-7-12-6-4 0-9 2-12 6z" fill="#6B3F17"/>' +
      '<circle cx="42" cy="39" r="1.4" fill="#3A2A1A"/><circle cx="50" cy="39" r="1.4" fill="#3A2A1A"/>' +
      '<ellipse cx="46" cy="45" rx="3" ry="2.2" fill="#B5523B"/>' +
      '<path d="M30 86c0-18 7-28 16-28s16 10 16 28z" fill="#2563EB"/>' +
      '<path d="M66 34c4 3 4 9 0 12M71 30c6 5 6 15 0 20" fill="none" stroke="#7C9CD6" stroke-width="2.4" stroke-linecap="round"/>' +
      // the medal
      '<g transform="translate(92 18)">' +
      '<path d="M14 30l-6 30 11-7 7 9 5-26z" fill="#2563EB"/><path d="M38 30l6 30-11-7-7 9-5-26z" fill="#1D4ED8"/>' +
      '<circle cx="26" cy="24" r="20" fill="#F5B82E" stroke="#B07A08" stroke-width="2"/>' +
      '<circle cx="26" cy="24" r="14.5" fill="none" stroke="#FFF3C4" stroke-width="1.6" opacity=".8"/>' +
      '<g transform="translate(15 13)">' + starPath(11, '#FFF3C4', '#B07A08') + '</g></g>';
    return svg(160, 100, b);
  }

  // Six drawers of the box, for the home strip: n = items in each box.
  function boxes(counts) {
    var max = Math.max.apply(null, counts.concat([1])), b = '';
    var cols = ['#E5604D', '#F2A93B', '#EAB308', '#22A06B', '#0EA5E9', '#8B5CF6'];
    counts.forEach(function (n, i) {
      var x = 4 + i * 26, h = n ? 6 + Math.round(n / max * 26) : 2;
      b += '<rect x="' + x + '" y="4" width="22" height="34" rx="4" fill="#F7F4EE" stroke="#D8CFBD"/>' +
        '<rect x="' + (x + 3) + '" y="' + (36 - h) + '" width="16" height="' + h + '" rx="2" fill="' + cols[i] + '"/>';
    });
    return svg(162, 42, b);
  }

  return { hero: hero, star: star, seal: seal, pack: pack, step: step, icon: icon, recital: recital, boxes: boxes };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = MemorizaArt;
