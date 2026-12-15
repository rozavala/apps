/* ================================================================
   RECUERDOS — hand-built SVG art (js/recuerdos-art.js)

   No images, no fonts to fetch: every function returns an SVG string of
   our own static markup.
     logo(px)                 the app's picture: a home-video tape in front
                              of a print (the page, the hub's app card and
                              its "Un día como hoy" card)
     placeholder(kind, seed, label)  the picture of a memory with none: an
                              old television showing hills (a video), a
                              cassette (a recording), or a print (an album;
                              js/albumes-art.js draws those when it is
                              loaded); its colours picked by the memory's id
     icon.<name>              small line icons for the buttons
   ================================================================ */
(function (root) {
  'use strict';

  function hash(s) {
    var h = 2166136261;
    s = String(s || '');
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function escAttr(s) { return String(s || '').replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }

  function ico(body, px) {
    return '<svg class="rc-ico" width="' + (px || 22) + '" height="' + (px || 22) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + body + '</svg>';
  }
  var icon = {
    back: ico('<path d="M15 5l-7 7 7 7"/>'),
    search: ico('<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>'),
    close: ico('<path d="M6 6l12 12M18 6L6 18"/>'),
    prev: ico('<path d="M14 6l-6 6 6 6"/>'),
    next: ico('<path d="M10 6l6 6-6 6"/>'),
    open: ico('<path d="M14 4h6v6M20 4l-9 9"/><path d="M18 14v5a1 1 0 01-1 1H5a1 1 0 01-1-1V7a1 1 0 011-1h5"/>'),
    pin: ico('<path d="M12 21s-6-5.6-6-11a6 6 0 0112 0c0 5.4-6 11-6 11z"/><circle cx="12" cy="10" r="2.2"/>'),
    people: ico('<circle cx="9" cy="8" r="3"/><path d="M3.5 19c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5"/><circle cx="17" cy="9" r="2.4"/><path d="M15.5 14.2c2.4-.3 4.4 1.2 5 4.3"/>'),
    video: ico('<rect x="3" y="6" width="13" height="12" rx="2"/><path d="M16 10l5-3v10l-5-3"/>', 18),
    album: ico('<rect x="4" y="5" width="16" height="14" rx="1.5"/><path d="M4 15l4.5-4.5 4 4 3-3L20 15"/><circle cx="15.5" cy="9" r="1.4"/>', 18),
    recording: ico('<path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>', 18),
    play: ico('<path d="M8 5v14l11-7z"/>'),
    plus: ico('<path d="M12 5v14M5 12h14"/>'),
    clear: ico('<path d="M5 12h14"/>', 18),
    tree: ico('<path d="M12 21v-6"/><path d="M12 15c-4.5 0-7-2.3-7-5.2C5 6.6 8.1 3 12 3s7 3.6 7 6.8c0 2.9-2.5 5.2-7 5.2z"/><path d="M12 11l-2.5-2M12 12.5l3-3"/>'),
    edit: ico('<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>'),
    ask: ico('<path d="M4 5h16v11H9l-5 4z"/><path d="M10 9a2 2 0 113 1.7c-.6.4-1 .8-1 1.5"/><path d="M12 14.3v.1"/>'),
    check: ico('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
    inbox: ico('<path d="M4 13l2.5-7h11L20 13v6H4z"/><path d="M4 13h5l1 2h4l1-2h5"/>'),
    quote: ico('<path d="M5 18c2.5-1 4-3.2 4-6V7H4v5h4"/><path d="M15 18c2.5-1 4-3.2 4-6V7h-5v5h4"/>'),
    stop: ico('<rect x="7" y="7" width="10" height="10" rx="1"/>'),
    time: ico('<circle cx="12" cy="12" r="8"/><path d="M12 8v4.5l3 2"/>'),
    cake: ico('<path d="M4 20h16M5 20v-7h14v7"/><path d="M5 16c1.5 1 3 1 4.5 0s3-1 4.5 0 3 1 4.5 0"/><path d="M12 13V9"/><path d="M12 7c-.8-.8-.8-1.8 0-3 .8 1.2.8 2.2 0 3z"/>'),
    first: ico('<path d="M6 21V4"/><path d="M6 4h11l-2.5 4L17 12H6"/>')
  };

  function logo(px) {
    px = px || 64;
    return '<svg width="' + px + '" height="' + px + '" viewBox="0 0 84 84" aria-hidden="true" focusable="false">' +
      '<ellipse cx="42" cy="76" rx="30" ry="4.5" fill="#E6D9CC"/>' +
      // a print behind
      '<g transform="rotate(-8 36 34)"><rect x="12" y="10" width="44" height="40" rx="3" fill="#FFFDF8" stroke="#7A3B26" stroke-width="2.2"/>' +
      '<rect x="17" y="15" width="34" height="24" rx="1.5" fill="#F6D9B8"/>' +
      '<path d="M17 34l8-8 6 6 5-4 15 11v0H17z" fill="#B8664A"/><circle cx="44" cy="21" r="3.4" fill="#F2B84B"/></g>' +
      // a home-video tape in front
      '<g transform="rotate(5 46 56)"><rect x="18" y="38" width="56" height="34" rx="4" fill="#3B2A26" stroke="#24180F" stroke-width="1.5"/>' +
      '<rect x="24" y="42" width="44" height="12" rx="2" fill="#F6EFE3"/>' +
      '<path d="M28 48h26" stroke="#B4532A" stroke-width="2" stroke-linecap="round"/>' +
      '<rect x="30" y="57" width="32" height="11" rx="5.5" fill="#1C1311"/>' +
      '<circle cx="37" cy="62.5" r="3.6" fill="#EFE4D4"/><circle cx="55" cy="62.5" r="3.6" fill="#EFE4D4"/>' +
      '<circle cx="37" cy="62.5" r="1.3" fill="#3B2A26"/><circle cx="55" cy="62.5" r="1.3" fill="#3B2A26"/></g></svg>';
  }

  // ---------------------------------------------------------------
  // Pictures for memories without one (160 x 120, stretched to their box)
  // ---------------------------------------------------------------
  var SCREENS = [['#BFE0EA', '#7FB27A', '#4E8A55'], ['#F7D9B5', '#C98B5B', '#8E5A3A'], ['#D9E4F2', '#8FB0C9', '#4F7A9A'], ['#EFE3C6', '#A9B86A', '#6E8A43']];
  var WALLS = ['#F3E6D8', '#EDE3EE', '#E5EDE1', '#F1E9D6'];
  function tv(h, label) {
    var sc = SCREENS[h % SCREENS.length], wall = WALLS[(h >>> 3) % WALLS.length], sun = 52 + (h >>> 5) % 50;
    return '<svg class="rc-ph" viewBox="0 0 160 120" preserveAspectRatio="xMidYMid slice" role="img" aria-label="' + escAttr(label) + '">' +
      '<rect width="160" height="120" fill="' + wall + '"/>' +
      '<rect x="0" y="96" width="160" height="24" fill="#D9C3A8"/><path d="M0 96h160" stroke="#C4A985" stroke-width="2"/>' +
      '<path d="M66 20l14 12 14-12" stroke="#5A3A2A" stroke-width="2" stroke-linecap="round" fill="none"/>' +
      '<rect x="34" y="30" width="92" height="64" rx="8" fill="#6B4A35"/>' +
      '<rect x="41" y="36" width="64" height="52" rx="7" fill="' + sc[0] + '"/>' +
      '<circle cx="' + (sun / 1.8 + 30) + '" cy="50" r="5" fill="#F2C14E"/>' +
      '<path d="M41 74c10-10 20-12 32-4 9-6 20-8 32-1v12a7 7 0 01-7 7H48a7 7 0 01-7-7z" fill="' + sc[1] + '"/>' +
      '<path d="M41 80c14-7 30-8 64 0v1a7 7 0 01-7 7H48a7 7 0 01-7-7z" fill="' + sc[2] + '"/>' +
      '<path d="M44 41c6-3 12-4 18-4" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".55"/>' +
      '<circle cx="115" cy="46" r="4.2" fill="#E8D7C0"/><circle cx="115" cy="60" r="4.2" fill="#E8D7C0"/>' +
      '<rect x="111" y="72" width="8" height="12" rx="1.5" fill="#4A3224"/>' +
      '<path d="M46 94l-4 8M114 94l4 8" stroke="#4A3224" stroke-width="3" stroke-linecap="round"/></svg>';
  }
  var SHELLS = ['#2F4F6B', '#7A3B26', '#3E5E3A', '#5B3B66'];
  function cassette(h, label) {
    var shell = SHELLS[h % SHELLS.length], bg = WALLS[(h >>> 4) % WALLS.length];
    return '<svg class="rc-ph" viewBox="0 0 160 120" preserveAspectRatio="xMidYMid slice" role="img" aria-label="' + escAttr(label) + '">' +
      '<rect width="160" height="120" fill="' + bg + '"/>' +
      '<g transform="rotate(-4 80 62)"><rect x="26" y="30" width="108" height="66" rx="7" fill="' + shell + '"/>' +
      '<rect x="34" y="36" width="92" height="30" rx="3" fill="#FFF8EE"/>' +
      '<path d="M40 44h56M40 52h44" stroke="#C9B49A" stroke-width="2.4" stroke-linecap="round"/>' +
      '<rect x="50" y="70" width="60" height="18" rx="9" fill="#1E1714"/>' +
      '<circle cx="62" cy="79" r="6" fill="#EFE4D4"/><circle cx="98" cy="79" r="6" fill="#EFE4D4"/>' +
      '<circle cx="62" cy="79" r="2.2" fill="' + shell + '"/><circle cx="98" cy="79" r="2.2" fill="' + shell + '"/>' +
      '<path d="M44 96l6-6h60l6 6" fill="none" stroke="#1E1714" stroke-width="2"/></g>' +
      '<path d="M128 20v16a4 4 0 11-2.6-3.7V22l12-3v13a4 4 0 11-2.6-3.7V22" fill="#B4532A" opacity=".8"/></svg>';
  }
  var PRINTS = [['#CFE6EE', '#5E9C5A'], ['#F6D9B8', '#B8664A'], ['#E2E6F3', '#5F7FA8'], ['#EAF0D8', '#7A9A4A']];
  function print(h, label) {
    var p = PRINTS[h % PRINTS.length];
    return '<svg class="rc-ph" viewBox="0 0 160 120" preserveAspectRatio="xMidYMid slice" role="img" aria-label="' + escAttr(label) + '">' +
      '<rect width="160" height="120" fill="#EFE6DA"/>' +
      '<g transform="rotate(-5 80 60)"><rect x="34" y="16" width="92" height="88" rx="3" fill="#FFFDF8" stroke="#D8CBB8"/>' +
      '<rect x="42" y="24" width="76" height="58" fill="' + p[0] + '"/>' +
      '<path d="M42 70l18-18 14 13 10-8 34 22v3H42z" fill="' + p[1] + '"/><circle cx="104" cy="38" r="6" fill="#F2B84B"/></g></svg>';
  }
  /** kind: 'video' | 'album' | 'recording'; seed: the memory's id; tags: an album's occasions. */
  function placeholder(kind, seed, label, tags) {
    var h = hash(seed);
    if (kind === 'album') return root.AlbumesArt && root.AlbumesArt.placeholder ? root.AlbumesArt.placeholder(seed, tags || [], label) : print(h, label);
    if (kind === 'recording') return cassette(h, label);
    return tv(h, label);
  }

  var api = { logo: logo, placeholder: placeholder, icon: icon };
  root.RecuerdosArt = api;
})(typeof window !== 'undefined' ? window : this);
