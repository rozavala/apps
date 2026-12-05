/* ================================================================
   NAVIDAD ART — hand-drawn costume avatars and small pictures for the
   Christmas play (js/navidad-art.js; the page and the hub's card)

   NavidadArt.avatar(art, { group, v }) gives an SVG string: a child in
   the costume of a role kind (js/navidad-engine.js ARTS), on a soft
   background of the role's group. `v` (0, 1, 2…) varies the colours of
   repeated kinds (three kings, many shepherds and angels). A gentle
   storybook style: rounded shapes, soft colours, one warm outline. The
   page rounds it (a poster's portrait circle) with CSS.
   ================================================================ */
(function (root) {
  'use strict';

  var INK = '#5A4636';
  var SKIN = '#F4D3B8';
  var HAIR = '#6B4A33';
  var BG = { familia: '#DDE8F4', reyes: '#F6E8C8', pastores: '#E5EDD5', angeles: '#EEE8F5', animales: '#F2E6D6', posaderos: '#F4E1D5', otros: '#ECE7DE' };

  function pick(list, v) { return list[((v || 0) % list.length + list.length) % list.length]; }
  function body(fill) { return '<path d="M24 124c2-24 16-37 36-37s34 13 36 37z" fill="' + fill + '"/>'; }
  function head(r) { return '<circle cx="60" cy="58" r="' + (r || 19) + '" fill="' + SKIN + '"/>'; }
  function face(y) {
    y = y || 59;
    return '<g stroke="none"><circle cx="53" cy="' + y + '" r="2.1" fill="#3A2A22"/><circle cx="67" cy="' + y + '" r="2.1" fill="#3A2A22"/>' +
      '<circle cx="48.5" cy="' + (y + 6) + '" r="3.6" fill="#F0A493" opacity=".55"/><circle cx="71.5" cy="' + (y + 6) + '" r="3.6" fill="#F0A493" opacity=".55"/></g>' +
      '<path d="M55.5 ' + (y + 7) + 'q4.5 4 9 0" fill="none" stroke-width="1.8" stroke-linecap="round"/>';
  }
  function fringe(c) { return '<path d="M41 57c0-12 8-20 19-20s19 8 19 20c-4-5-10-8-19-8s-15 3-19 8z" fill="' + (c || HAIR) + '"/>'; }
  function wrap(group, inner) {
    return '<svg class="nav-av" viewBox="0 0 120 120" aria-hidden="true" focusable="false">' +
      '<rect width="120" height="120" fill="' + (BG[group] || BG.otros) + '"/>' +
      '<g transform="translate(-6 -5) scale(1.1)" stroke="' + INK + '" stroke-width="1.5" stroke-linejoin="round">' + inner + '</g></svg>';
  }
  // a cloth headscarf with a band (José, shepherds, innkeepers)
  function scarf(cloth, band, stripes) {
    return '<path d="M37 66c-1-21 9-33 23-33s24 12 23 33l5 18H32z" fill="' + cloth + '"/>' +
      (stripes ? '<path d="M44 40v40M76 40v40" stroke="' + stripes + '" stroke-width="3" fill="none"/>' : '') +
      '<path d="M40 47c10-6 30-6 40 0" stroke="' + band + '" stroke-width="4.5" fill="none" stroke-linecap="round"/>';
  }
  // a hood that frames the face (animal costumes)
  function hood(c) { return '<path d="M36 66c-3-23 8-37 24-37s27 14 24 37c-1 8-4 16-4 16H40s-3-8-4-16z" fill="' + c + '"/>'; }

  var DRAW = {
    maria: function () {
      return '<path d="M35 72c-2-27 9-42 25-42s27 15 25 42l7 52H28z" fill="#8FB4DE"/>' +
        '<path d="M44 124c0-19 6-31 16-31s16 12 16 31z" fill="#F8F3EA"/>' +
        head() + '<path d="M44 52c3-6 9-9 16-9s13 3 16 9c-5-2-10-3-16-3s-11 1-16 3z" fill="' + HAIR + '" stroke="none"/>' +
        '<path d="M41 62c-1-15 7-24 19-24s20 9 19 24" stroke="#FFFFFF" stroke-width="4" fill="none" stroke-linecap="round"/>' + face();
    },
    jose: function () {
      return body('#9B6B45') + '<path d="M51 88h18l3 36H48z" fill="#D9B98A"/>' +
        scarf('#C9A36B', '#7A5638') + head() +
        '<path d="M46 66c2 11 26 11 28 0-3 5-8 7-14 7s-11-2-14-7z" fill="#7A5638"/>' + face(58);
    },
    bebe: function () {
      return '<circle cx="60" cy="66" r="26" fill="#FCEBB0" stroke="none" opacity=".7"/>' +
        '<path d="M18 98c10-6 74-6 84 0" stroke="#E2B54F" stroke-width="5" fill="none" stroke-linecap="round"/>' +
        '<ellipse cx="60" cy="88" rx="30" ry="15" fill="#FFFDF7"/>' +
        '<path d="M38 84c10 6 34 6 44 0M42 94c8 4 28 4 36 0" fill="none" stroke-width="1.3"/>' +
        '<circle cx="60" cy="70" r="13" fill="' + SKIN + '"/>' +
        '<path d="M49 66c2-6 6-9 11-9s9 3 11 9c-3-2-7-3-11-3s-8 1-11 3z" fill="#FFFDF7"/>' +
        '<path d="M54 71q2.5 2 5 0M61 71q2.5 2 5 0" fill="none" stroke-width="1.5" stroke-linecap="round"/>' +
        '<g stroke="none"><circle cx="51" cy="75" r="2.6" fill="#F0A493" opacity=".55"/><circle cx="69" cy="75" r="2.6" fill="#F0A493" opacity=".55"/></g>' +
        '<path d="M22 102h76l-9 22H31z" fill="#A0714B"/><path d="M30 108h60" stroke="#7A5638" stroke-width="1.4" fill="none"/>' +
        '<path d="M26 100l6-7M40 99l3-8M80 99l-3-8M94 100l-6-7M60 98v-6" stroke="#E2B54F" stroke-width="2.2" fill="none" stroke-linecap="round"/>';
    },
    rey: function (v) {
      var cape = pick(['#8E3B46', '#3E5C9A', '#2F7A5A'], v), gem = pick(['#3E5C9A', '#8E3B46', '#B4532A'], v);
      return body(cape) + '<path d="M50 89h20l4 35H46z" fill="#F3E6C4"/><path d="M60 92v32" stroke="#E9B949" stroke-width="2.5" fill="none"/>' +
        '<path d="M37 94c8 7 38 7 46 0" stroke="#FFFFFF" stroke-width="7" fill="none" stroke-linecap="round"/>' +
        '<g stroke="none" fill="' + INK + '"><circle cx="45" cy="97" r="1.1"/><circle cx="55" cy="99" r="1.1"/><circle cx="65" cy="99" r="1.1"/><circle cx="75" cy="97" r="1.1"/></g>' +
        head() + fringe() + face() +
        '<path d="M42 45l2-16 8 8 8-12 8 12 8-8 2 16z" fill="#E9B949"/>' +
        '<g stroke="none"><circle cx="52" cy="41" r="2.2" fill="' + gem + '"/><circle cx="60" cy="40" r="2.6" fill="#D9493C"/><circle cx="68" cy="41" r="2.2" fill="' + gem + '"/></g>';
    },
    pastor: function (v) {
      var robe = pick(['#B79E74', '#9C8A6A', '#A7865E'], v), band = pick(['#7C9A5A', '#B4532A', '#5D7A9C'], v);
      return body(robe) + '<path d="M46 93v31M74 93v31" stroke="#8C7350" stroke-width="3" fill="none"/>' +
        scarf('#EFE4CC', band, '#D8C7A2') + head() + face(58) +
        '<path d="M101 124V50c0-10-13-10-13 0" stroke="#8A5A3B" stroke-width="5" fill="none" stroke-linecap="round"/>' +
        '<circle cx="99" cy="96" r="5" fill="' + SKIN + '"/>';
    },
    angel: function (v) {
      var trim = pick(['#E9B949', '#8FB4DE', '#E6A0A8'], v);
      return '<path d="M46 94c-19-3-32-21-29-36 11 2 23 13 31 28z" fill="#FFFFFF"/><path d="M74 94c19-3 32-21 29-36-11 2-23 13-31 28z" fill="#FFFFFF"/>' +
        '<path d="M26 66c6 4 11 9 15 16M94 66c-6 4-11 9-15 16" stroke-width="1.2" fill="none"/>' +
        body('#FBF8F1') + '<path d="M44 92c8 5 24 5 32 0" stroke="' + trim + '" stroke-width="3.5" fill="none" stroke-linecap="round"/>' +
        head() + fringe('#B07E46') + face() +
        '<ellipse cx="60" cy="32" rx="14" ry="4.6" fill="none" stroke="#E9B949" stroke-width="3.6"/>';
    },
    burro: function () {
      return body('#A3A3A8') +
        '<path d="M44 40c-7-14-7-27-1-31 7 4 10 16 8 29z" fill="#A3A3A8"/><path d="M76 40c7-14 7-27 1-31-7 4-10 16-8 29z" fill="#A3A3A8"/>' +
        '<g stroke="none" fill="#E8B4B0"><path d="M45 34c-3-9-3-17-1-20 3 3 5 11 4 18z"/><path d="M75 34c3-9 3-17 1-20-3 3-5 11-4 18z"/></g>' +
        hood('#A3A3A8') + '<path d="M51 33c3-5 6-5 9 0 3-5 6-5 9 0" stroke="#5E5E63" stroke-width="3" fill="none" stroke-linecap="round"/>' +
        head(17) + face();
    },
    vaca: function () {
      return body('#FBF8F2') + '<g stroke="none" fill="#3F3A36"><ellipse cx="38" cy="108" rx="7" ry="5"/><ellipse cx="80" cy="112" rx="8" ry="5"/></g>' +
        '<path d="M42 38c-6-3-8-9-6-13 4 3 7 6 10 9zM78 38c6-3 8-9 6-13-4 3-7 6-10 9z" fill="#EADCB8"/>' +
        '<ellipse cx="33" cy="52" rx="10" ry="5.5" fill="#FBF8F2" transform="rotate(-22 33 52)"/><ellipse cx="87" cy="52" rx="10" ry="5.5" fill="#FBF8F2" transform="rotate(22 87 52)"/>' +
        '<g stroke="none" fill="#E8B4B0"><ellipse cx="33" cy="52" rx="5" ry="2.6" transform="rotate(-22 33 52)"/><ellipse cx="87" cy="52" rx="5" ry="2.6" transform="rotate(22 87 52)"/></g>' +
        hood('#FBF8F2') + '<g stroke="none" fill="#3F3A36"><ellipse cx="72" cy="38" rx="7" ry="5"/><ellipse cx="43" cy="76" rx="4" ry="5"/></g>' +
        head(17) + face();
    },
    oveja: function () {
      var h = body('#FFFDF8');
      for (var i = 0; i < 12; i++) {
        var a = i / 12 * Math.PI * 2;
        h += '<circle cx="' + (60 + Math.cos(a) * 22).toFixed(1) + '" cy="' + (57 + Math.sin(a) * 22).toFixed(1) + '" r="8.5" fill="#FFFDF8"/>';
      }
      return h + '<circle cx="60" cy="57" r="22" fill="#FFFDF8" stroke="none"/>' +
        '<ellipse cx="31" cy="60" rx="8" ry="4.5" fill="#6E6259" transform="rotate(-18 31 60)"/><ellipse cx="89" cy="60" rx="8" ry="4.5" fill="#6E6259" transform="rotate(18 89 60)"/>' +
        '<circle cx="44" cy="102" r="7" fill="#FFFDF8"/><circle cx="76" cy="102" r="7" fill="#FFFDF8"/>' +
        head(16) + face();
    },
    gallina: function () {
      return body('#FFF9EC') + '<path d="M34 106c6-6 12-6 18 0M68 106c6-6 12-6 18 0M40 116c6-6 12-6 18 0M62 116c6-6 12-6 18 0" stroke="#E7B36A" stroke-width="3" fill="none" stroke-linecap="round"/>' +
        hood('#FFF9EC') + '<path d="M49 34c-3-8 3-12 7-7 1-8 10-8 10 0 4-5 10-1 7 6z" fill="#D9493C"/>' +
        head(17) + face() + '<path d="M56 42l4 6 4-6z" fill="#F2B33D"/>';
    },
    posadero: function (v) {
      var robe = pick(['#7A8C6E', '#8C6E7A', '#6E7A8C'], v);
      return body(robe) + '<path d="M46 96h28l3 28H43z" fill="#FFFDF6"/><path d="M44 97c-4-2-6-4-6-7M76 97c4-2 6-4 6-7" stroke="#FFFDF6" stroke-width="2.4" fill="none"/>' +
        head() + fringe() + '<path d="M40 50c0-12 9-19 20-19s20 7 20 19c-6-3-13-5-20-5s-14 2-20 5z" fill="#B4532A"/>' + face() +
        '<path d="M96 80v6" stroke-width="2" fill="none"/><rect x="90" y="86" width="12" height="17" rx="3" fill="#F2C14E"/><path d="M90 92h12M90 98h12" stroke-width="1.2" fill="none"/>';
    },
    arbol: function () {
      return '<path d="M60 20L22 124h76z" fill="#4E8F55"/>' +
        '<path d="M60 20L36 82c14 5 34 5 48 0z" fill="#5FA463"/><path d="M34 96c16 7 36 7 52 0" stroke="#3E7A45" stroke-width="2.5" fill="none"/>' +
        head(15) + face(60) +
        '<g stroke="none"><circle cx="38" cy="106" r="4" fill="#D9493C"/><circle cx="60" cy="112" r="4" fill="#E9B949"/><circle cx="82" cy="106" r="4" fill="#8FB4DE"/><circle cx="46" cy="88" r="3.4" fill="#E9B949"/><circle cx="76" cy="88" r="3.4" fill="#D9493C"/></g>' +
        '<path d="M60 8l3.2 6.6 7.3 1-5.3 5.1 1.3 7.2L60 24.5l-6.5 3.4 1.3-7.2-5.3-5.1 7.3-1z" fill="#F2C14E"/>';
    },
    estrella: function () {
      var pts = [];
      for (var i = 0; i < 10; i++) {
        var a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 25 : 54;
        pts.push((60 + Math.cos(a) * r).toFixed(1) + ' ' + (64 + Math.sin(a) * r).toFixed(1));
      }
      return '<g stroke="none" fill="#FFFFFF" opacity=".8"><circle cx="18" cy="20" r="1.6"/><circle cx="100" cy="16" r="1.3"/><circle cx="108" cy="96" r="1.5"/><circle cx="14" cy="98" r="1.2"/></g>' +
        '<path d="M' + pts.join('L') + 'z" fill="#F2C14E"/>' + head(17) + fringe() + face();
    },
    narrador: function () {
      return body('#5D7A9C') + '<path d="M50 88l10 8 10-8" fill="none" stroke="#F3E6C4" stroke-width="3"/>' + head() + fringe() + face() +
        '<path d="M34 101l26 5 26-5v19l-26 5-26-5z" fill="#FFFDF6"/><path d="M60 106v19" fill="none"/>' +
        '<path d="M40 107l14 3M40 112l14 3M66 110l14-3M66 115l14-3" stroke="#B9A88E" stroke-width="1.4" fill="none"/>';
    },
    otro: function (v) {
      return body(pick(['#C98B6B', '#7FA38A', '#8FA0C9'], v)) + '<path d="M50 89l10 7 10-7" fill="none" stroke="#FFFDF6" stroke-width="3"/>' + head() + fringe() + face();
    }
  };

  function avatar(art, opts) {
    opts = opts || {};
    var draw = DRAW[art] || DRAW.otro;
    return wrap(opts.group, draw(opts.v || 0));
  }

  // ---- small pictures ----
  var ICON = {
    // the page's emblem: a star over a stable
    emblem: '<svg width="40" height="40" viewBox="0 0 40 40" aria-hidden="true" focusable="false"><rect width="40" height="40" rx="11" fill="#2C4F7C"/>' +
      '<path d="M8 33V21l12-9 12 9v12z" fill="#B4532A"/><path d="M15 33v-8h10v8z" fill="#F2C14E"/>' +
      '<path d="M20 3.5l1.6 3.4 3.7.5-2.7 2.6.7 3.7L20 12l-3.3 1.7.7-3.7-2.7-2.6 3.7-.5z" fill="#F6E7B0"/></svg>',
    // the hero and the hub card: a stable under the star
    stable: function (px) {
      return '<svg width="' + px + '" height="' + px + '" viewBox="0 0 84 84" aria-hidden="true" focusable="false">' +
        '<ellipse cx="42" cy="74" rx="30" ry="5" fill="#E6D8BF"/>' +
        '<path d="M42 4l2.6 5.6 6 .8-4.4 4.2 1.1 6L42 17.8l-5.3 2.8 1.1-6-4.4-4.2 6-.8z" fill="#F2C14E"/>' +
        '<path d="M42 22v4M30 14l3 3M54 14l-3 3" stroke="#F2C14E" stroke-width="2" stroke-linecap="round"/>' +
        '<path d="M12 46l30-18 30 18" stroke="#7A4A2B" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" fill="none"/>' +
        '<path d="M18 44v28M66 44v28" stroke="#8A5A3B" stroke-width="5" stroke-linecap="round"/>' +
        '<path d="M24 72c2-6 8-9 18-9s16 3 18 9z" fill="#E2B54F"/>' +
        '<ellipse cx="42" cy="62" rx="10" ry="5.5" fill="#FFFDF7" stroke="#C9B48E" stroke-width="1.2"/><circle cx="42" cy="57" r="4.6" fill="' + SKIN + '"/></svg>';
    },
    note: '<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M9 18V5l11-2v13" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linejoin="round"/><circle cx="6.5" cy="18" r="3" fill="currentColor"/><circle cx="17.5" cy="16" r="3" fill="currentColor"/></svg>',
    speaker: '<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/></svg>',
    check: '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 12.5l4.5 4.5L19 7.5" stroke="currentColor" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    up: '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6 15l6-6 6 6" stroke="currentColor" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    down: '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6 9l6 6 6-6" stroke="currentColor" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    pin: '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 22s7-7.2 7-12.5a7 7 0 0 0-14 0C5 14.8 12 22 12 22z" fill="currentColor"/><circle cx="12" cy="9.5" r="2.6" fill="#fff"/></svg>'
  };

  root.NavidadArt = { avatar: avatar, icon: ICON, BG: BG };
})(typeof window !== 'undefined' ? window : this);
