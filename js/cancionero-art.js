/* ================================================================
   CANCIONERO — hand-built SVG art (js/cancionero-art.js)

   No images, no fonts to fetch: every function returns an SVG string of
   our own static markup (anything from a person goes through esc()).
     keyboard(voicing)   two octaves from C3, the chord's notes marked
                         (the bass in teal, the right hand in coral)
     staff(abc, o)       an ABC tune (js/cancionero-engine.js parseAbc) on
                         treble staves that fit a width, one <svg> per line
     icon.<name>         small line icons for the buttons
     logo(px)            the songbook's picture (the page and the hub card)
   The guitar chord boxes are the household's (GJArt.chordBox in
   js/guitar-jam-art.js).
   ================================================================ */
(function (root) {
  'use strict';

  var INK = '#22261F', CORAL = '#D9583B', TEAL = '#0F7C7C', PAPER = '#FFFDF8', LINE = '#4B4F48', SOFT = '#8A8F86';
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }
  function n1(v) { return Math.round(v * 10) / 10; }

  // ---------------------------------------------------------------
  // Piano keyboard: C3 (48) to B4 (71)
  // ---------------------------------------------------------------
  var WHITE = [0, 2, 4, 5, 7, 9, 11];
  function keyboard(v, o) {
    o = o || {};
    var lo = 48, hi = 71, kw = 14, H = 58, bh = 35, bw = 9;
    var whites = [];
    for (var m = lo; m <= hi; m++) if (WHITE.indexOf(m % 12) >= 0) whites.push(m);
    var W = whites.length * kw + 1;
    var rh = {}, lh = {};
    (v && v.rh || []).forEach(function (x) { rh[x] = 1; });
    (v && v.lh || []).forEach(function (x) { lh[x] = 1; });
    var s = '<svg class="cn-keys" viewBox="0 0 ' + W + ' ' + (H + 2) + '" role="img" aria-label="' + esc(o.label || '') + '">';
    whites.forEach(function (m, i) {
      var on = rh[m] || lh[m];
      s += '<rect x="' + (i * kw + 0.5) + '" y="0.5" width="' + kw + '" height="' + H + '" rx="2" fill="' + (on ? (lh[m] ? '#D7F0EC' : '#FBE3DC') : '#fff') + '" stroke="' + LINE + '" stroke-width="1"/>';
      if (on) s += '<circle cx="' + (i * kw + kw / 2 + 0.5) + '" cy="' + (H - 9) + '" r="4.6" fill="' + (lh[m] ? TEAL : CORAL) + '"/>';
      if (m === 60) s += '<text x="' + (i * kw + kw / 2 + 0.5) + '" y="' + (H - 18) + '" text-anchor="middle" font-size="6.5" font-family="Nunito, sans-serif" font-weight="800" fill="' + SOFT + '">C4</text>';
    });
    whites.forEach(function (m, i) {
      if ([0, 2, 5, 7, 9].indexOf(m % 12) < 0 || m + 1 > hi) return;
      var b = m + 1, x = (i + 1) * kw - bw / 2 + 0.5, on = rh[b] || lh[b];
      s += '<rect x="' + x + '" y="0.5" width="' + bw + '" height="' + bh + '" rx="1.6" fill="' + (on ? (lh[b] ? TEAL : CORAL) : INK) + '"/>';
      if (on) s += '<circle cx="' + (x + bw / 2) + '" cy="' + (bh - 7) + '" r="3" fill="#fff"/>';
    });
    return s + '</svg>';
  }

  // ---------------------------------------------------------------
  // The staff
  // ---------------------------------------------------------------
  var G = 8;                          // space between staff lines
  var TOP = 40;                       // the top line's y (room above for chord names and high notes)
  var SYS_H = TOP + 4 * G + 44;       // one line of music, names under it included
  function yOf(step) { return TOP + (38 - step) * G / 2; }   // step 38 = F5 (top line), 30 = E4 (bottom)
  var SHARP_STEPS = [38, 35, 39, 36, 33, 37, 34];
  var FLAT_STEPS = [34, 37, 33, 36, 32, 35, 31];
  var NAMES = { en: ['C', 'D', 'E', 'F', 'G', 'A', 'B'], latin: ['Do', 'Re', 'Mi', 'Fa', 'Sol', 'La', 'Si'] };
  var ACC = { '2': '\u{1D12A}', '1': '♯', '0': '♮', '-1': '♭', '-2': '\u{1D12B}' };

  function clef(x) {
    var T = TOP;
    return '<path d="M' + (x + 9) + ' ' + (T + 26) + 'C' + (x + 3) + ' ' + (T + 28) + ' ' + (x + 2) + ' ' + (T + 20) + ' ' + (x + 8) + ' ' + (T + 19) +
      'C' + (x + 15) + ' ' + (T + 18) + ' ' + (x + 17) + ' ' + (T + 30) + ' ' + (x + 9) + ' ' + (T + 32) +
      'C' + (x + 1) + ' ' + (T + 34) + ' ' + (x - 2) + ' ' + (T + 24) + ' ' + (x + 3) + ' ' + (T + 16) +
      'C' + (x + 7) + ' ' + (T + 10) + ' ' + (x + 13) + ' ' + (T + 4) + ' ' + (x + 12) + ' ' + (T - 3) +
      'C' + (x + 11) + ' ' + (T - 9) + ' ' + (x + 6) + ' ' + (T - 7) + ' ' + (x + 6) + ' ' + (T + 1) +
      'L' + (x + 10) + ' ' + (T + 41) +
      'C' + (x + 11) + ' ' + (T + 47) + ' ' + (x + 5) + ' ' + (T + 48) + ' ' + (x + 4) + ' ' + (T + 43) + '" fill="none" stroke="' + INK + '" stroke-width="2" stroke-linecap="round"/>' +
      '<circle cx="' + (x + 5) + '" cy="' + (T + 43) + '" r="2.4" fill="' + INK + '"/>';
  }
  function keySig(x, fifths) {
    var s = '', steps = fifths > 0 ? SHARP_STEPS : FLAT_STEPS, sym = fifths > 0 ? '♯' : '♭';
    for (var i = 0; i < Math.abs(fifths); i++) s += '<text x="' + (x + i * 8) + '" y="' + (yOf(steps[i]) + 5) + '" font-size="15" fill="' + INK + '" font-family="serif">' + sym + '</text>';
    return s;
  }
  // The look of a length: { base: beats of the plain note, dots, tuplet }
  var BASES = [4, 2, 1, 0.5, 0.25, 0.125];
  function lookOf(beats, tuplet) {
    for (var i = 0; i < BASES.length; i++) {
      var b = BASES[i];
      if (Math.abs(beats - b) < 0.01) return { base: b, dots: 0 };
      if (Math.abs(beats - b * 1.5) < 0.01) return { base: b, dots: 1 };
      if (Math.abs(beats - b * 1.75) < 0.01) return { base: b, dots: 2 };
    }
    if (tuplet) for (var j = 0; j < BASES.length; j++) if (Math.abs(beats * 1.5 - BASES[j]) < 0.01 || Math.abs(beats * 0.75 - BASES[j]) < 0.01 || Math.abs(beats / 1.5 - BASES[j]) < 0.01) return { base: BASES[j], dots: 0 };
    var best = BASES[0];
    BASES.forEach(function (b) { if (Math.abs(Math.log(beats / b)) < Math.abs(Math.log(beats / best))) best = b; });
    return { base: best, dots: 0 };
  }
  function widthOf(it) {
    if (it.type === 'bar') return it.kind === 'bar' ? 10 : 16;
    if (it.type !== 'note' && it.type !== 'rest') return 0;
    var w = 20 + Math.min(26, Math.max(0, Math.log(it.beats * 4) / Math.LN2) * 7);
    if (it.type === 'note' && it.notes.some(function (n) { return n.acc !== null; })) w += 9;
    return w;
  }
  function rest(x, look) {
    var b = look.base, s = '';
    var mid = yOf(34);
    if (b >= 4) s = '<rect x="' + (x - 5) + '" y="' + yOf(36) + '" width="10" height="4" fill="' + INK + '"/>';
    else if (b >= 2) s = '<rect x="' + (x - 5) + '" y="' + (yOf(34) - 4) + '" width="10" height="4" fill="' + INK + '"/>';
    else if (b >= 1) s = '<path d="M' + (x - 2) + ' ' + (mid - 12) + 'l5 6-4 5 5 6c-4-2-7 0-4 5-5-3-4-8 1-7l-5-5 4-5z" fill="' + INK + '"/>';
    else {
      var flags = b >= 0.5 ? 1 : b >= 0.25 ? 2 : 3;
      for (var k = 0; k < flags; k++) {
        var yy = mid - 6 + k * 7;
        s += '<circle cx="' + (x - 2) + '" cy="' + yy + '" r="2.4" fill="' + INK + '"/><path d="M' + (x - 2) + ' ' + (yy + 1) + 'Q' + (x + 2) + ' ' + (yy + 2) + ' ' + (x + 4) + ' ' + (yy - 2) + 'L' + (x - 1 - k * 2) + ' ' + (yy + 14) + '" stroke="' + INK + '" stroke-width="1.4" fill="none"/>';
      }
    }
    for (var d = 0; d < look.dots; d++) s += '<circle cx="' + (x + 8 + d * 4) + '" cy="' + (mid - 4) + '" r="1.6" fill="' + INK + '"/>';
    return s;
  }
  function note(x, it, look, o) {
    var s = '', steps = it.notes.map(function (n) { return n.step; });
    var lo = Math.min.apply(null, steps), hi = Math.max.apply(null, steps);
    // ledger lines
    for (var l = 28; l >= lo; l -= 2) s += '<line x1="' + (x - 8) + '" x2="' + (x + 8) + '" y1="' + yOf(l) + '" y2="' + yOf(l) + '" stroke="' + LINE + '" stroke-width="1.2"/>';
    for (var u = 40; u <= hi; u += 2) s += '<line x1="' + (x - 8) + '" x2="' + (x + 8) + '" y1="' + yOf(u) + '" y2="' + yOf(u) + '" stroke="' + LINE + '" stroke-width="1.2"/>';
    var hollow = look.base >= 2, up = (lo + hi) / 2 < 34;
    it.notes.forEach(function (n) {
      var y = yOf(n.step);
      s += '<ellipse cx="' + x + '" cy="' + y + '" rx="4.9" ry="3.6" transform="rotate(-22 ' + x + ' ' + y + ')" ' +
        (hollow ? 'fill="' + PAPER + '" stroke="currentColor" stroke-width="1.7"' : 'fill="currentColor"') + '/>';
      if (n.acc !== null && n.acc !== undefined) s += '<text x="' + (x - 15) + '" y="' + (y + 4.5) + '" font-size="14" font-family="serif" fill="currentColor">' + (ACC[String(n.acc)] || '') + '</text>';
      for (var d = 0; d < look.dots; d++) s += '<circle cx="' + (x + 8 + d * 4) + '" cy="' + (y - (n.step % 2 === 0 ? 3 : 0)) + '" r="1.6" fill="currentColor"/>';
    });
    if (look.base < 4) {
      var sx = up ? x + 4.4 : x - 4.4, y0 = yOf(up ? lo : hi), y1 = up ? yOf(hi) - 26 : yOf(lo) + 26;
      s += '<line x1="' + sx + '" x2="' + sx + '" y1="' + y0 + '" y2="' + y1 + '" stroke="currentColor" stroke-width="1.4"/>';
      var flags = look.base <= 0.125 ? 3 : look.base <= 0.25 ? 2 : look.base <= 0.5 ? 1 : 0;
      for (var f = 0; f < flags; f++) {
        var fy = y1 + (up ? f * 6 : -f * 6);
        s += '<path d="M' + sx + ' ' + fy + 'q7 ' + (up ? 6 : -6) + ' 5 ' + (up ? 15 : -15) + '" stroke="currentColor" stroke-width="1.8" fill="none"/>';
      }
    }
    if (it.tuplet) s += '<text x="' + x + '" y="' + (Math.min(yOf(hi) - 28, TOP - 4)) + '" text-anchor="middle" font-size="9" font-style="italic" fill="' + SOFT + '">' + it.tuplet + '</text>';
    if (o.names) {
      s += '<text class="cn-nn" x="' + x + '" y="' + (TOP + 4 * G + 34) + '" text-anchor="middle" font-size="9.5" font-family="Nunito, sans-serif" font-weight="800" fill="currentColor">' +
        it.notes.map(function (n) { return NAMES[o.names][((n.step % 7) + 7) % 7] + (n.acc === 1 ? '♯' : n.acc === -1 ? '♭' : ''); }).join('·') + '</text>';
    }
    return s;
  }
  function bar(x, kind) {
    var t = TOP, b = TOP + 4 * G, s = '';
    var thin = function (xx) { return '<line x1="' + xx + '" x2="' + xx + '" y1="' + t + '" y2="' + b + '" stroke="' + INK + '" stroke-width="1.2"/>'; };
    var thick = function (xx) { return '<rect x="' + (xx - 1.6) + '" y="' + t + '" width="3.2" height="' + (b - t) + '" fill="' + INK + '"/>'; };
    var dots = function (xx) { return '<circle cx="' + xx + '" cy="' + yOf(35) + '" r="1.8" fill="' + INK + '"/><circle cx="' + xx + '" cy="' + yOf(33) + '" r="1.8" fill="' + INK + '"/>'; };
    if (kind === 'bar') return thin(x);
    if (kind === 'double') return thin(x - 3) + thick(x + 2);
    if (kind === 'start') return thick(x - 4) + thin(x) + dots(x + 4);
    if (kind === 'end') return dots(x - 5) + thin(x - 1) + thick(x + 3);
    if (kind === 'both') return dots(x - 7) + thin(x - 3) + thick(x) + thin(x + 3) + dots(x + 7);
    return s;
  }

  /**
   * staff(abc, { width, names: 'latin' | 'en' | null, label }) -> HTML: one <svg> per line of music.
   * Each note or rest is a <g class="cn-ev" data-i="<item index>"> (to light it up while playing).
   */
  function staff(abc, o) {
    o = o || {};
    var width = Math.max(260, Math.min(1400, o.width || 600));
    var items = abc.items;
    // measures: [start, end) item ranges, each ending with its bar line (if any)
    var measures = [], cur = { a: 0, w: 0 };
    items.forEach(function (it, i) {
      cur.w += widthOf(it);
      if (it.type === 'bar') { cur.b = i + 1; measures.push(cur); cur = { a: i + 1, w: 0 }; }
    });
    if (cur.a < items.length) { cur.b = items.length; measures.push(cur); }
    var fifths = abc.key ? abc.key.fifths : 0;
    var head0 = 34 + Math.abs(fifths) * 8 + (abc.meter ? 22 : 0) + 8, headN = 34 + Math.abs(fifths) * 8 + 8;
    var lines = [], line = null;
    measures.forEach(function (m) {
      var head = lines.length || line ? headN : head0;
      if (!line || (line.w + m.w > width - line.head - 6 && line.ms.length)) {
        line = { ms: [], w: 0, head: lines.length || line ? headN : head0 };
        lines.push(line);
      }
      line.ms.push(m); line.w += m.w;
      head = 0;
    });
    var out = '';
    lines.forEach(function (ln, li) {
      var s = '<svg class="cn-staff" viewBox="0 0 ' + width + ' ' + SYS_H + '" role="img" aria-label="' + esc((o.label || '') + (lines.length > 1 ? ' ' + (li + 1) + '/' + lines.length : '')) + '">';
      for (var k = 0; k < 5; k++) s += '<line x1="2" x2="' + (width - 2) + '" y1="' + (TOP + k * G) + '" y2="' + (TOP + k * G) + '" stroke="' + LINE + '" stroke-width="1"/>';
      s += clef(8);
      s += keySig(32, fifths);
      if (li === 0 && abc.meter) {
        var mx = 34 + Math.abs(fifths) * 8 + 6;
        s += '<text x="' + mx + '" y="' + (TOP + 15) + '" text-anchor="middle" font-size="17" font-weight="800" font-family="Georgia, serif" fill="' + INK + '">' + abc.meter.num + '</text>' +
          '<text x="' + mx + '" y="' + (TOP + 31) + '" text-anchor="middle" font-size="17" font-weight="800" font-family="Georgia, serif" fill="' + INK + '">' + abc.meter.den + '</text>';
      }
      var room = width - ln.head - 8, scale = li === lines.length - 1 && ln.w < room * 0.7 ? 1 : room / Math.max(1, ln.w);
      var x = ln.head;
      ln.ms.forEach(function (m) {
        for (var i = m.a; i < m.b; i++) {
          var it = items[i], w = widthOf(it) * scale;
          if (it.type === 'bar') { s += bar(x + w / 2, it.kind); x += w; continue; }
          if (it.type === 'ending') { s += '<text x="' + (x + 2) + '" y="' + (TOP - 26) + '" font-size="10" font-weight="800" fill="' + INK + '">' + it.n + '.</text><path d="M' + x + ' ' + (TOP - 22) + 'v-10h40" stroke="' + INK + '" fill="none"/>'; continue; }
          if (it.type !== 'note' && it.type !== 'rest') continue;
          var cx = x + Math.min(w / 2, it.type === 'note' && it.notes.some(function (n) { return n.acc !== null; }) ? 16 : 11);
          var look = lookOf(it.beats, it.tuplet);
          s += '<g class="cn-ev" data-i="' + i + '">';
          if (it.chord) s += '<text x="' + cx + '" y="' + (TOP - 12) + '" text-anchor="middle" font-size="11" font-weight="800" font-family="Nunito, sans-serif" fill="' + CORAL + '">' + esc(o.chordName ? o.chordName(it.chord) : it.chord) + '</text>';
          s += it.type === 'rest' ? rest(cx, look) : note(cx, it, look, o);
          s += '</g>';
          x += w;
        }
      });
      out += s + '</svg>';
    });
    return out;
  }

  // ---------------------------------------------------------------
  // Icons and the songbook's picture
  // ---------------------------------------------------------------
  function ico(body, px) {
    return '<svg class="cn-ico" width="' + (px || 22) + '" height="' + (px || 22) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + body + '</svg>';
  }
  var icon = {
    back: ico('<path d="M15 5l-7 7 7 7"/>'),
    play: ico('<path d="M7 5l12 7-12 7z" fill="currentColor"/>'),
    stop: ico('<rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor"/>'),
    pause: ico('<path d="M8 5v14M16 5v14"/>'),
    plus: ico('<path d="M12 5v14M5 12h14"/>'),
    minus: ico('<path d="M5 12h14"/>'),
    search: ico('<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>'),
    edit: ico('<path d="M4 20l4-1 11-11-3-3L5 16z"/><path d="M14 6l3 3"/>'),
    trash: ico('<path d="M5 7h14M9 7V5h6v2M7 7l1 13h8l1-13"/>'),
    print: ico('<path d="M7 9V4h10v5"/><rect x="4" y="9" width="16" height="8" rx="2"/><path d="M7 14h10v6H7z"/>'),
    stand: ico('<rect x="5" y="3" width="14" height="10" rx="1.5"/><path d="M12 13v8M8 21h8M9 7h6M9 10h4"/>'),
    close: ico('<path d="M6 6l12 12M18 6L6 18"/>'),
    note: ico('<path d="M9 18V6l10-2v12"/><circle cx="7" cy="18" r="2.5" fill="currentColor"/><circle cx="17" cy="16" r="2.5" fill="currentColor"/>'),
    mic: ico('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0014 0M12 18v3"/>'),
    download: ico('<path d="M12 4v12M7 11l5 5 5-5M5 20h14"/>'),
    upload: ico('<path d="M12 16V4M7 9l5-5 5 5M5 20h14"/>'),
    history: ico('<path d="M4 12a8 8 0 108-8 8 8 0 00-6 3"/><path d="M4 4v4h4M12 8v4l3 2"/>'),
    guitar: ico('<path d="M14 10l6-6M18 3l3 3"/><path d="M13.5 10.5c-2-2-5-1.5-6 .5-.6 1.2-2 1-3.2 2.2-2 2-1.3 5 .8 7.1s5.1 2.8 7.1.8c1.2-1.2 1-2.6 2.2-3.2 2-1 2.5-4 .5-6z"/><circle cx="10" cy="14" r="1.4"/>'),
    piano: ico('<rect x="3" y="5" width="18" height="14" rx="1.5"/><path d="M8 5v14M13 5v14M18 5v14"/><path d="M6.5 5v8M11 5v8M16 5v8" stroke-width="3"/>'),
    big: ico('<path d="M4 18L9 6l5 12M5.8 14h6.4M15 18l3-7 3 7M15.8 16h4.4"/>'),
    small: ico('<path d="M6 17l3-8 3 8M6.8 14.6h4.4M14 17l2.5-6 2.5 6"/>')
  };
  function logo(px) {
    px = px || 64;
    return '<svg width="' + px + '" height="' + px + '" viewBox="0 0 84 84" aria-hidden="true" focusable="false">' +
      '<ellipse cx="42" cy="76" rx="28" ry="4.5" fill="#E8DCC4"/>' +
      '<path d="M14 18c9-3 18-3 28 3v51c-10-6-19-6-28-3z" fill="#FFF8EE" stroke="#8A4B2A" stroke-width="2.4" stroke-linejoin="round"/>' +
      '<path d="M70 18c-9-3-18-3-28 3v51c10-6 19-6 28-3z" fill="#FFFDF8" stroke="#8A4B2A" stroke-width="2.4" stroke-linejoin="round"/>' +
      '<path d="M19 30c6-1.5 12-1 18 1.5M19 37c6-1.5 12-1 18 1.5M19 44c6-1.5 12-1 18 1.5M19 51c6-1.5 12-1 18 1.5" stroke="#C9B48E" stroke-width="1.4" fill="none"/>' +
      '<text x="20" y="28" font-family="Nunito, sans-serif" font-weight="800" font-size="7" fill="#D9583B">Am</text>' +
      '<text x="29" y="35" font-family="Nunito, sans-serif" font-weight="800" font-size="7" fill="#D9583B">E7</text>' +
      '<path d="M52 52V32l11-3v18" stroke="#2C6B41" stroke-width="2.6" fill="none" stroke-linecap="round"/>' +
      '<ellipse cx="49.5" cy="52.5" rx="3.6" ry="2.8" fill="#2C6B41" transform="rotate(-20 49.5 52.5)"/>' +
      '<ellipse cx="60.5" cy="47.5" rx="3.6" ry="2.8" fill="#2C6B41" transform="rotate(-20 60.5 47.5)"/></svg>';
  }

  var api = { keyboard: keyboard, staff: staff, icon: icon, logo: logo, esc: esc, SYS_H: SYS_H };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CancioneroArt = api;
})(typeof window !== 'undefined' ? window : this);
