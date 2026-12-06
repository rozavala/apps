/* ================================================================
   ÁLBUMES — hand-built SVG art (js/albumes-art.js)

   No images, no fonts to fetch: every function returns an SVG string of
   our own static markup.
     logo(px)               the app's picture: two prints on a table
                            (the page, the hub's app card and its
                            "Recuerdos" card)
     placeholder(seed, tags) the cover of an album with no picture yet: a
                            drawn scene by its occasion (Christmas night,
                            a summer beach, a party, or the lake and hills),
                            its colours picked by the album's id
     icon.<name>            small line icons for the buttons
   ================================================================ */
(function (root) {
  'use strict';

  function hash(s) {
    var h = 2166136261;
    s = String(s || '');
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function fold(s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); }

  function ico(body, px) {
    return '<svg class="al-ico" width="' + (px || 22) + '" height="' + (px || 22) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + body + '</svg>';
  }
  var icon = {
    back: ico('<path d="M15 5l-7 7 7 7"/>'),
    plus: ico('<path d="M12 5v14M5 12h14"/>'),
    search: ico('<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>'),
    edit: ico('<path d="M4 20l4-1 11-11-3-3L5 16z"/><path d="M14 6l3 3"/>'),
    trash: ico('<path d="M5 7h14M9 7V5h6v2M7 7l1 13h8l1-13"/>'),
    open: ico('<path d="M14 4h6v6M20 4l-9 9"/><path d="M18 14v5a1 1 0 01-1 1H5a1 1 0 01-1-1V7a1 1 0 011-1h5"/>'),
    refresh: ico('<path d="M20 11a8 8 0 10-2.3 5.7"/><path d="M20 4v7h-7"/>'),
    upload: ico('<path d="M12 16V4M7 9l5-5 5 5M5 20h14"/>'),
    history: ico('<path d="M4 12a8 8 0 108-8 8 8 0 00-6 3"/><path d="M4 4v4h4M12 8v4l3 2"/>'),
    pin: ico('<path d="M12 21s-6-5.6-6-11a6 6 0 0112 0c0 5.4-6 11-6 11z"/><circle cx="12" cy="10" r="2.2"/>'),
    people: ico('<circle cx="9" cy="8" r="3"/><path d="M3.5 19c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5"/><circle cx="17" cy="9" r="2.4"/><path d="M15.5 14.2c2.4-.3 4.4 1.2 5 4.3"/>'),
    link: ico('<path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1"/>'),
    warn: ico('<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17.5v.5"/>')
  };

  function logo(px) {
    px = px || 64;
    return '<svg width="' + px + '" height="' + px + '" viewBox="0 0 84 84" aria-hidden="true" focusable="false">' +
      '<ellipse cx="42" cy="76" rx="30" ry="4.5" fill="#DCE3DF"/>' +
      '<g transform="rotate(-9 34 42)"><rect x="10" y="16" width="46" height="50" rx="3" fill="#FFFDF8" stroke="#24566B" stroke-width="2.2"/>' +
      '<rect x="15" y="21" width="36" height="30" rx="1.5" fill="#CFE6EE"/>' +
      '<path d="M15 44l9-9 7 7 6-5 14 12v2H15z" fill="#5E9C5A"/><circle cx="43" cy="28" r="3.6" fill="#F2B84B"/></g>' +
      '<g transform="rotate(7 52 44)"><rect x="30" y="20" width="44" height="48" rx="3" fill="#FFFDF8" stroke="#24566B" stroke-width="2.2"/>' +
      '<rect x="35" y="25" width="34" height="28" rx="1.5" fill="#24566B"/>' +
      '<path d="M44 49l7-13 7 13z" fill="#2C6B41"/><path d="M51 33.5l1 2.2 2.4.2-1.8 1.6.5 2.3-2.1-1.2-2.1 1.2.5-2.3-1.8-1.6 2.4-.2z" fill="#F2B84B"/>' +
      '<circle cx="39" cy="31" r="0.9" fill="#fff"/><circle cx="64" cy="29" r="0.9" fill="#fff"/><circle cx="62" cy="40" r="0.7" fill="#fff"/>' +
      '<path d="M37 60h20" stroke="#B9A88C" stroke-width="2" stroke-linecap="round"/></g></svg>';
  }

  // ---------------------------------------------------------------
  // Covers to wait for a picture
  // ---------------------------------------------------------------
  function sceneOf(tags) {
    var t = (tags || []).map(fold).join(' | ');
    if (/navidad|ano nuevo|pesebre|villancico|christmas/.test(t)) return 'night';
    if (/verano|playa|paseo|viaje|vacaciones|lago|campo|summer|trip/.test(t)) return 'beach';
    if (/cumpleanos|bautizo|matrimonio|aniversario|comunion|graduacion|fiesta|boda|birthday|wedding/.test(t)) return 'party';
    return 'lake';
  }
  var SKIES = { night: ['#1F3B57', '#24566B', '#2D3E66'], beach: ['#BFE3EE', '#CDE7F2', '#D8E9F5'], party: ['#FBEFE1', '#F6EDF4', '#EEF4E6'], lake: ['#D6EAF0', '#E2EEE6', '#F1E9DA'] };
  /** A drawn cover (160×120, stretched to its box); seed: the album's id. */
  function placeholder(seed, tags, label) {
    var h = hash(seed), sc = sceneOf(tags);
    var sky = SKIES[sc][h % 3], x = 20 + (h >> 3) % 110, s;
    s = '<svg class="al-ph" viewBox="0 0 160 120" preserveAspectRatio="xMidYMid slice" role="img" aria-label="' + String(label || '').replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }) + '">' +
      '<rect width="160" height="120" fill="' + sky + '"/>';
    if (sc === 'night') {
      for (var i = 0; i < 14; i++) {
        var sx = (h >> (i % 24)) % 157 + 2 + i * 7 % 13, sy = (h >> ((i * 3) % 24)) % 55 + 4;
        s += '<circle cx="' + (sx % 158) + '" cy="' + sy + '" r="' + (i % 3 ? 0.8 : 1.2) + '" fill="#fff" opacity=".85"/>';
      }
      s += '<path d="M' + (x % 60 + 90) + ' 16l2.4 5.4 5.9.5-4.5 3.9 1.4 5.8-5.2-3.2-5.2 3.2 1.4-5.8-4.5-3.9 5.9-.5z" fill="#F2C14E"/>' +
        '<path d="M0 96c30-8 60-8 90-2s50 4 70-2v28H0z" fill="#EAF0F4"/>' +
        '<path d="M34 92l14-36 14 36z" fill="#2C6B41"/><path d="M38 78l10-26 10 26z" fill="#357A4B"/><rect x="45" y="92" width="6" height="7" fill="#6B4A2E"/>' +
        '<path d="M96 76l16-13 16 13v22H96z" fill="#B4532A"/><path d="M92 77l20-17 20 17" stroke="#7E3A1D" stroke-width="3" fill="none" stroke-linejoin="round"/>' +
        '<rect x="104" y="82" width="8" height="8" fill="#F7D774"/><rect x="116" y="84" width="6" height="14" fill="#5B2D17"/>';
    } else if (sc === 'beach') {
      s += '<circle cx="' + x + '" cy="30" r="13" fill="#F7C548"/>' +
        '<path d="M0 66c20-5 40 5 60 0s40-5 60 0 30 3 40 0v20H0z" fill="#3E8FB0"/>' +
        '<path d="M0 74c20-4 40 4 60 0s40-4 60 0 30 3 40 0" stroke="#BFE3EE" stroke-width="2" fill="none"/>' +
        '<path d="M0 86h160v34H0z" fill="#EBD3A4"/><path d="M0 86c30 4 70 3 100-1s45-2 60 2" stroke="#F6E6C4" stroke-width="3" fill="none"/>' +
        '<path d="M' + (150 - x % 70) + ' 104l18-30" stroke="#8A5A3B" stroke-width="2"/><path d="M' + (156 - x % 70) + ' 72c10-6 24-4 30 4z" fill="#D9583B"/>';
    } else if (sc === 'party') {
      var cols = ['#D9583B', '#F2B84B', '#2C6B41', '#24566B', '#B4532A'];
      s += '<path d="M-4 20q84 26 168 0" stroke="#8A7A62" stroke-width="1.4" fill="none"/>';
      for (var k = 0; k < 9; k++) {
        var px = 4 + k * 18, py = 21 + Math.sin(k / 8 * Math.PI) * 11;
        s += '<path d="M' + px + ' ' + py + 'l12 1-6 14z" fill="' + cols[(k + h) % 5] + '"/>';
      }
      for (var c = 0; c < 16; c++) s += '<rect x="' + ((h >> (c % 20)) % 150 + 4) + '" y="' + (50 + (c * 37 + (h % 29)) % 40) + '" width="3" height="5" rx="1" transform="rotate(' + (c * 41 % 90) + ' 80 70)" fill="' + cols[c % 5] + '" opacity=".75"/>';
      s += '<path d="M0 104h160v16H0z" fill="#E8DCC4"/><rect x="58" y="78" width="44" height="26" rx="3" fill="#FFFDF8" stroke="#B4532A" stroke-width="2"/>' +
        '<path d="M58 88q11 6 22 0t22 0" stroke="#F2B84B" stroke-width="3" fill="none"/><path d="M80 78v-10" stroke="#24566B" stroke-width="2"/><path d="M80 62c-2 2-2 4 0 6 2-2 2-4 0-6z" fill="#F2B84B"/>';
    } else {
      s += '<circle cx="' + x + '" cy="28" r="10" fill="#F2B84B"/>' +
        '<path d="M-6 74l32-30 22 20 30-36 40 40 24-16 24 22v8H-6z" fill="#9DBFA0"/>' +
        '<path d="M-6 82l40-22 30 18 34-24 36 26 32-12v20H-6z" fill="#5E9C5A"/>' +
        '<path d="M0 88h160v32H0z" fill="#4E8FA8"/><path d="M12 98h30M70 104h40M120 96h26" stroke="#BFE3EE" stroke-width="2" stroke-linecap="round"/>' +
        '<path d="M' + (130 - x % 50) + ' 74l10-8 10 8v10h-20z" fill="#FFFDF8"/><path d="M' + (128 - x % 50) + ' 75l12-10 12 10" stroke="#B4532A" stroke-width="2.6" fill="none" stroke-linejoin="round"/>';
    }
    return s + '</svg>';
  }

  var api = { logo: logo, placeholder: placeholder, sceneOf: sceneOf, icon: icon, hash: hash };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.AlbumesArt = api;
})(typeof window !== 'undefined' ? window : this);
