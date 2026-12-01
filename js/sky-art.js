/* ================================================================
   SKY EXPLORER — the drawings (js/sky-art.js)

   chart(canvas, scene, o)  the all-sky map on a canvas: the dome of
       the sky seen from below, horizon at the rim, straight up in the
       middle, the direction you face at the bottom (hold the screen
       over your head). Returns what was drawn where, for tapping.
   moon(angle, size, o)     SVG of the Moon at a phase angle (0 new,
       180 full); o.south flips it the way it looks from Chile.
   constellation(c, o)      SVG of a constellation, north up.
   observatory(kind)        SVG drawings of the observatories.
   seasons(o)               SVG of the tilted Earth around the Sun.
   orbits(o)                SVG of the planets around the Sun (top view).
   icon(name)               small SVG icons.

   Canvases go through ZsCanvas (js/zs-canvas.js): pixel ratio capped
   at 2 and a retry when iPad memory is short.
   ================================================================ */
var SkyArt = (function() {
  'use strict';

  var A = typeof SkyAstro !== 'undefined' ? SkyAstro : null;
  var _uid = 0;
  function uid(p) { _uid++; return (p || 'sk') + _uid; }
  function esc(s) { return String(s).replace(/[&<>"']/g, function(c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function f1(n) { return Math.round(n * 10) / 10; }

  // B-V colour index to a star colour (blue-white to orange-red).
  function starColor(bv, red) {
    if (red) return '#ff5a4a';
    var stops = [[-0.4, [155, 178, 255]], [0.0, [202, 216, 255]], [0.4, [248, 247, 255]], [0.65, [255, 244, 232]], [1.0, [255, 214, 165]], [1.5, [255, 178, 122]], [2.0, [255, 150, 100]]];
    if (bv <= stops[0][0]) bv = stops[0][0];
    for (var i = 1; i < stops.length; i++) {
      if (bv <= stops[i][0]) {
        var a = stops[i - 1], b = stops[i], t = (bv - a[0]) / (b[0] - a[0]);
        return 'rgb(' + Math.round(a[1][0] + (b[1][0] - a[1][0]) * t) + ',' + Math.round(a[1][1] + (b[1][1] - a[1][1]) * t) + ',' + Math.round(a[1][2] + (b[1][2] - a[1][2]) * t) + ')';
      }
    }
    return 'rgb(255,150,100)';
  }

  // The skyline at the rim, in degrees above the horizon, by azimuth.
  function skyline(place, az) {
    var r = A ? A.RAD : Math.PI / 180;
    var bump = function(c, w, h) { var d = Math.abs(((az - c + 540) % 360) - 180); return d < w ? h * (0.5 + 0.5 * Math.cos(d / w * Math.PI)) : 0; };
    var ripple = 0.35 * Math.sin(az * 7 * r) + 0.25 * Math.sin(az * 13 * r + 1) + 0.15 * Math.sin(az * 29 * r + 2);
    if (place === 'chile') {
      // the Andes to the east of Santiago, the coastal hills to the west
      return 1.2 + bump(90, 75, 5.5) + bump(70, 18, 1.6) + bump(115, 14, 1.3) + bump(270, 55, 1.6) + ripple * 0.9;
    }
    // Santa Clara: Santa Cruz Mountains to the west and southwest, the
    // Diablo Range to the east, with Mount Hamilton (Lick) almost due east
    return 1.0 + bump(250, 55, 2.4) + bump(85, 55, 1.8) + bump(91, 4, 0.6) + ripple * 0.6;
  }

  // ---------------- the sky map ----------------
  var FACING = { N: 0, E: 90, S: 180, W: 270 };
  function chart(canvas, sc, o) {
    o = o || {};
    var css = o.size || canvas.clientWidth || 360;
    var dpr = typeof ZsCanvas !== 'undefined' ? ZsCanvas.dpr() : (window.devicePixelRatio || 1);
    var W = Math.round(css * dpr);
    if (canvas.width !== W) { canvas.width = W; canvas.height = W; }
    var ctx = typeof ZsCanvas !== 'undefined' ? ZsCanvas.get2d(canvas) : canvas.getContext('2d');
    var hits = { objs: [], figs: {}, size: css };
    if (!ctx) return hits;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var red = !!o.red, lang = o.lang === 'en' ? 1 : 0, tier = o.tier || 'intermediate';
    var little = tier === 'beginner', older = tier === 'advanced' || tier === 'expert';
    var cx = css / 2, cy = css / 2, R = css / 2 - (o.pad == null ? 22 : o.pad);
    var rot = 180 - (FACING[o.facing] != null ? FACING[o.facing] : 180);
    var DR = Math.PI / 180;
    function proj(alt, az) {
      var r = (90 - alt) / 90 * R, a = (az + rot) * DR;
      return [cx - r * Math.sin(a), cy - r * Math.cos(a)];
    }
    hits.proj = proj; hits.cx = cx; hits.cy = cy; hits.R = R;

    ctx.clearRect(0, 0, css, css);
    // the sky: darker toward the zenith, a glow at the rim; twilight is bluer
    var sunAlt = sc.sun.alt, tw = Math.max(0, Math.min(1, (sunAlt + 18) / 18));
    var g = ctx.createRadialGradient(cx, cy, R * 0.1, cx, cy, R);
    if (red) { g.addColorStop(0, '#080000'); g.addColorStop(1, '#1a0303'); }
    else if (sc.state === 'day') { g.addColorStop(0, '#3d7bd6'); g.addColorStop(1, '#a9cdf2'); }
    else {
      g.addColorStop(0, mix('#070b1e', '#1d3a74', tw));
      g.addColorStop(0.75, mix('#0d1736', '#2f5a9a', tw));
      g.addColorStop(1, mix('#1b2a52', '#6b8fc6', tw));
    }
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fillStyle = g; ctx.fill();
    ctx.clip();

    var night = sc.state !== 'day';
    // the Milky Way, faint and only when it is dark enough
    if (night && sc.milky && sc.milky.length && o.milky !== false) {
      var vis = Math.max(0, Math.min(1, (-sunAlt - 12) / 6)) * (o.moonGlow ? 0.6 : 1);
      if (vis > 0.05) {
        // one stroke per stretch of 24°, so the band has no overlapping caps
        ctx.lineCap = 'butt'; ctx.lineJoin = 'round';
        var M = sc.milky, n = M.length;
        for (var pass = 0; pass < 2; pass++) {
          for (var k0 = 0; k0 < n; k0 += 6) {
            var wsum = 0, cnt = 0, started = false;
            ctx.beginPath();
            for (var k = k0; k <= k0 + 6; k++) {
              var p = M[k % n];
              if (p.alt < -12) { started = false; continue; }
              var xy0 = proj(p.alt, p.az);
              if (!started) { ctx.moveTo(xy0[0], xy0[1]); started = true; } else ctx.lineTo(xy0[0], xy0[1]);
              wsum += p.w; cnt++;
            }
            if (cnt < 2) continue;
            var w = wsum / cnt;
            ctx.strokeStyle = red ? 'rgba(160,30,30,' + (0.07 * vis * w) + ')' : 'rgba(190,205,255,' + ((pass ? 0.07 : 0.05) * vis * w) + ')';
            ctx.lineWidth = (pass ? 7 : 16) * R / 90 * (0.7 + w * 0.5);
            ctx.stroke();
          }
        }
      }
    }

    // altitude rings and compass lines for the older kids
    if (older && o.grid !== false) {
      ctx.strokeStyle = red ? 'rgba(255,60,60,.18)' : 'rgba(170,195,255,.16)';
      ctx.lineWidth = 1; ctx.setLineDash([3, 4]);
      [30, 60].forEach(function(alt) { ctx.beginPath(); ctx.arc(cx, cy, (90 - alt) / 90 * R, 0, Math.PI * 2); ctx.stroke(); });
      for (var az = 0; az < 360; az += 45) { var e = proj(0, az); ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(e[0], e[1]); ctx.stroke(); }
      ctx.setLineDash([]);
      ctx.fillStyle = red ? 'rgba(255,90,90,.5)' : 'rgba(190,210,255,.55)';
      ctx.font = '600 ' + Math.max(9, R / 22) + 'px Nunito, sans-serif'; ctx.textAlign = 'left';
      [30, 60].forEach(function(alt) { var pp = proj(alt, (360 - rot + 200) % 360); ctx.fillText(alt + '°', pp[0] + 3, pp[1]); });
    }

    // constellation figures
    var showLines = o.lines !== false && night;
    if (showLines) {
      sc.figures.forEach(function(fg) {
        var hl = o.highlight === fg.id, segsXY = [];
        ctx.strokeStyle = red ? (hl ? 'rgba(255,90,70,.9)' : 'rgba(200,40,40,.45)') : (hl ? 'rgba(255,214,102,.95)' : 'rgba(140,175,255,.42)');
        ctx.lineWidth = hl ? 2.4 : 1.2;
        ctx.beginPath();
        fg.segs.forEach(function(s) {
          var a = proj(s[0].alt, s[0].az), b = proj(s[1].alt, s[1].az);
          ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]);
          segsXY.push([a[0], a[1], b[0], b[1]]);
        });
        ctx.stroke();
        hits.figs[fg.id] = segsXY;
      });
    }

    // deep-sky patches (the Magellanic Clouds, the Pleiades…)
    if (night) {
      sc.deep.forEach(function(d) {
        if (d.alt < -2) return;
        var c = proj(d.alt, d.az), rr = Math.max(3, d.r / 90 * R);
        if (d.kind === 'galaxy' || d.kind === 'nebula') {
          var gg = ctx.createRadialGradient(c[0], c[1], 0, c[0], c[1], rr * 1.3);
          var col = red ? '200,60,60' : d.kind === 'nebula' ? '210,190,255' : '215,225,255';
          gg.addColorStop(0, 'rgba(' + col + ',' + (d.id === 'lmc' || d.id === 'smc' ? 0.38 : 0.28) + ')');
          gg.addColorStop(1, 'rgba(' + col + ',0)');
          ctx.fillStyle = gg;
          ctx.save(); ctx.translate(c[0], c[1]); ctx.scale(1.25, 0.85);
          ctx.beginPath(); ctx.arc(0, 0, rr * 1.3, 0, Math.PI * 2); ctx.fill(); ctx.restore();
        }
        hits.objs.push({ kind: 'deep', id: d.id, x: c[0], y: c[1], r: Math.max(10, rr), alt: d.alt, az: d.az, mag: d.mag });
      });
    }

    // stars (brightest last, so they sit on top)
    var scale = R / 170, magLimit = o.magLimit != null ? o.magLimit : (sc.state === 'dark' ? 4.6 : sc.state === 'twilight' ? 2.2 + (1 - tw) * 1.8 : 1.2);
    if (sc.state === 'day' && !red) magLimit = -2;
    var list = sc.stars;
    for (var i = list.length - 1; i >= 0; i--) {
      var s = list[i];
      if (s.mag > magLimit || s.alt < -1) continue;
      var xy = proj(s.alt, s.az), rad = Math.max(0.55, (4.9 - s.mag) * 0.62) * scale * (little ? 1.15 : 1);
      var col2 = starColor(s.bv, red);
      if (s.mag < 1.6) {
        var gl = ctx.createRadialGradient(xy[0], xy[1], 0, xy[0], xy[1], rad * 3.2);
        gl.addColorStop(0, red ? 'rgba(255,80,70,.45)' : 'rgba(255,255,255,.42)'); gl.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(xy[0], xy[1], rad * 3.2, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = col2; ctx.beginPath(); ctx.arc(xy[0], xy[1], rad, 0, Math.PI * 2); ctx.fill();
      if (s.mag < 3.6) hits.objs.push({ kind: 'star', id: s.i, x: xy[0], y: xy[1], r: Math.max(8, rad * 2), alt: s.alt, az: s.az, mag: s.mag });
    }

    // planets
    sc.planets.forEach(function(p) {
      if (p.alt < -1) return;
      if (sc.state === 'day' && p.id !== 'venus') return;
      var xy = proj(p.alt, p.az), rad = Math.max(2.2, (3.2 - p.mag) * 0.9) * scale;
      var colr = red ? '#ff6b5a' : (o.planetColors && o.planetColors[p.id]) || '#fff';
      ctx.fillStyle = red ? 'rgba(255,80,70,.35)' : 'rgba(255,240,200,.3)';
      ctx.beginPath(); ctx.arc(xy[0], xy[1], rad * 2.4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = colr; ctx.beginPath(); ctx.arc(xy[0], xy[1], rad, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = red ? '#300' : 'rgba(30,30,60,.5)'; ctx.lineWidth = 0.8; ctx.stroke();
      hits.objs.push({ kind: 'planet', id: p.id, x: xy[0], y: xy[1], r: Math.max(12, rad * 3), alt: p.alt, az: p.az, mag: p.mag });
    });

    // the Moon, lit on the side that faces the Sun
    var mo = sc.moon;
    if (mo.alt > -1) {
      var mxy = proj(mo.alt, mo.az), sxy = proj(sc.sun.alt, sc.sun.az);
      var mr = Math.max(7, R * 0.045) * (little ? 1.3 : 1);
      var toward = Math.atan2(sxy[1] - mxy[1], sxy[0] - mxy[0]);
      drawMoon(ctx, mxy[0], mxy[1], mr, mo.phase.angle, toward, red);
      hits.objs.push({ kind: 'moon', id: 'moon', x: mxy[0], y: mxy[1], r: mr + 8, alt: mo.alt, az: mo.az, mag: -10 });
    }
    // the Sun (daytime only)
    if (sc.sun.alt > -1 && !red) {
      var sx = proj(sc.sun.alt, sc.sun.az), sg = ctx.createRadialGradient(sx[0], sx[1], 0, sx[0], sx[1], R * 0.16);
      sg.addColorStop(0, 'rgba(255,250,220,1)'); sg.addColorStop(0.25, 'rgba(255,236,160,.9)'); sg.addColorStop(1, 'rgba(255,236,160,0)');
      ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(sx[0], sx[1], R * 0.16, 0, Math.PI * 2); ctx.fill();
    }

    // the skyline along the rim
    var place = sc.place;
    ctx.beginPath();
    for (var a2 = 0; a2 <= 360; a2 += 2) { var hp = proj(skyline(place, a2), a2); if (a2 === 0) ctx.moveTo(hp[0], hp[1]); else ctx.lineTo(hp[0], hp[1]); }
    for (var a3 = 360; a3 >= 0; a3 -= 2) { var rp = proj(-3, a3); ctx.lineTo(rp[0], rp[1]); }
    ctx.closePath();
    ctx.fillStyle = red ? '#120000' : sc.state === 'day' ? '#4b6b3d' : '#0a0f1c';
    ctx.fill();
    ctx.restore();

    // rim and compass letters
    ctx.strokeStyle = red ? '#5a0e0e' : '#2d3d66'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();
    var CL = lang ? ['N', 'E', 'S', 'W'] : ['N', 'E', 'S', 'O'];
    ctx.font = '800 ' + Math.max(12, R / 13) + 'px Nunito, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    [0, 90, 180, 270].forEach(function(az, k) {
      var r2 = R + 12, aa = (az + rot) * DR, x = cx - r2 * Math.sin(aa), y = cy - r2 * Math.cos(aa);
      ctx.fillStyle = red ? '#ff6b5a' : (k === 0 ? '#c2410c' : '#334155');
      ctx.fillText(CL[k], x, y);
    });

    // labels
    if (o.labels !== false && night) {
      ctx.textBaseline = 'alphabetic';
      var fs = Math.max(10, R / 17);
      var used = [];
      var put = function(text, x, y, color, weight, size) {
        var w = text.length * size * 0.52;
        for (var u = 0; u < used.length; u++) { var b = used[u]; if (Math.abs(b[0] - x) < (b[2] + w) / 2 && Math.abs(b[1] - y) < size) return; }
        used.push([x, y, w]);
        ctx.font = weight + ' ' + size + 'px Nunito, sans-serif';
        ctx.lineWidth = 3; ctx.strokeStyle = red ? 'rgba(0,0,0,.8)' : 'rgba(5,10,30,.75)'; ctx.strokeText(text, x, y);
        ctx.fillStyle = color; ctx.fillText(text, x, y);
      };
      ctx.textAlign = 'center';
      if (mo.alt > 2) { var ml = proj(mo.alt, mo.az); put(o.names.moon, ml[0], ml[1] - Math.max(12, R * 0.07), red ? '#ff8a7a' : '#fff3c4', '800', fs); }
      sc.planets.forEach(function(p) {
        if (p.alt < 2) return;
        var pl = proj(p.alt, p.az);
        put(o.names.planets[p.id], pl[0], pl[1] - 9, red ? '#ff8a7a' : '#ffe08a', '800', fs);
      });
      if (!little && o.figNames) {
        sc.figures.forEach(function(fg) {
          if (fg.alt < 8 || fg.up < 0.5 || !o.figNames[fg.id]) return;
          var fl = proj(fg.alt, fg.az);
          put(o.figNames[fg.id], fl[0], fl[1] + fs * 1.6, red ? 'rgba(255,110,100,.8)' : o.highlight === fg.id ? '#ffd666' : 'rgba(170,195,255,.85)', '700', fs * 0.92);
        });
      }
      if (o.starNames) {
        for (var n2 = 0; n2 < sc.stars.length; n2++) {
          var st = sc.stars[n2];
          if (st.mag > (little ? 0.6 : 1.6) || st.alt < 4) continue;
          var nm = o.starNames[st.i];
          if (!nm) continue;
          var sl = proj(st.alt, st.az);
          ctx.textAlign = 'left';
          put(nm, sl[0] + 6, sl[1] - 5, red ? 'rgba(255,120,110,.85)' : 'rgba(255,255,255,.85)', '700', fs * 0.88);
          ctx.textAlign = 'center';
        }
      }
    }

    // a ring around what was tapped
    if (o.sel && o.sel.x != null) {
      ctx.strokeStyle = red ? '#ff6b5a' : '#ffd666'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(o.sel.x, o.sel.y, Math.max(12, o.sel.r || 12), 0, Math.PI * 2); ctx.stroke();
    }
    return hits;
  }

  function mix(a, b, t) {
    var pa = [parseInt(a.substr(1, 2), 16), parseInt(a.substr(3, 2), 16), parseInt(a.substr(5, 2), 16)];
    var pb = [parseInt(b.substr(1, 2), 16), parseInt(b.substr(3, 2), 16), parseInt(b.substr(5, 2), 16)];
    return 'rgb(' + Math.round(pa[0] + (pb[0] - pa[0]) * t) + ',' + Math.round(pa[1] + (pb[1] - pa[1]) * t) + ',' + Math.round(pa[2] + (pb[2] - pa[2]) * t) + ')';
  }

  // A small Moon on the canvas: dark disc, lit part toward the Sun.
  function drawMoon(ctx, x, y, r, angle, toward, red) {
    ctx.save();
    ctx.translate(x, y); ctx.rotate(toward);
    ctx.fillStyle = red ? '#2a0606' : '#2a3150';
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
    // lit side is +x (toward the Sun); the terminator ellipse
    var c = Math.cos(angle * Math.PI / 180);           // 1 new … -1 full
    ctx.fillStyle = red ? '#ff6b5a' : '#f4ecd2';
    ctx.beginPath();
    ctx.arc(0, 0, r, -Math.PI / 2, Math.PI / 2, false);
    ctx.ellipse(0, 0, Math.max(0.01, Math.abs(c) * r), r, 0, Math.PI / 2, -Math.PI / 2, c > 0);
    ctx.fill();
    ctx.restore();
  }

  // ---------------- the Moon (SVG) ----------------
  // angle: 0 new, 90 first quarter, 180 full, 270 last quarter.
  function moonPath(angle, r, south) {
    var waxing = angle % 360 < 180;
    var a = waxing ? angle : 360 - angle;               // 0..180
    var s = (waxing ? 1 : -1) * (south ? -1 : 1);       // lit limb on the right (+1) or left
    var tx = Math.cos(a * Math.PI / 180) * r;           // terminator half-width (signed)
    var pts = [], k, th;
    for (k = 0; k <= 32; k++) { th = -Math.PI / 2 + Math.PI * k / 32; pts.push([s * r * Math.cos(th), r * Math.sin(th)]); }
    for (k = 32; k >= 0; k--) { th = -Math.PI / 2 + Math.PI * k / 32; pts.push([s * tx * Math.cos(th), r * Math.sin(th)]); }
    return 'M' + pts.map(function(p) { return f1(p[0]) + ',' + f1(p[1]); }).join('L') + 'Z';
  }
  function moon(angle, size, o) {
    o = o || {};
    var r = 46, id = uid('mn'), path = moonPath(angle, r, o.south);
    var maria = '<g opacity=".22" fill="#7a7466"><ellipse cx="-12" cy="-16" rx="13" ry="10"/><ellipse cx="8" cy="-10" rx="10" ry="8"/>' +
      '<ellipse cx="-20" cy="6" rx="9" ry="12"/><ellipse cx="14" cy="12" rx="12" ry="9"/><ellipse cx="2" cy="26" rx="7" ry="5"/><circle cx="-6" cy="34" r="3"/></g>';
    var label = o.label ? ' role="img" aria-label="' + esc(o.label) + '"' : ' aria-hidden="true"';
    return '<svg class="sk-moon" viewBox="-50 -50 100 100" width="' + size + '" height="' + size + '"' + label + '>' +
      '<defs><radialGradient id="' + id + 'g" cx="40%" cy="35%" r="75%"><stop offset="0" stop-color="#fffbea"/><stop offset=".7" stop-color="#efe6c8"/><stop offset="1" stop-color="#cfc4a2"/></radialGradient>' +
      '<clipPath id="' + id + 'c"><path d="' + path + '"/></clipPath></defs>' +
      '<circle r="' + r + '" fill="' + (o.dark || '#2b3253') + '"/>' +
      '<g transform="' + (o.south ? 'rotate(180)' : '') + '"><g opacity=".35">' + maria + '</g></g>' +
      '<g clip-path="url(#' + id + 'c)"><circle r="' + r + '" fill="url(#' + id + 'g)"/><g transform="' + (o.south ? 'rotate(180)' : '') + '">' + maria + '</g></g>' +
      '<circle r="' + r + '" fill="none" stroke="rgba(255,255,255,.18)" stroke-width="1"/></svg>';
  }

  // ---------------- a constellation (SVG) ----------------
  // o: { stars: SkyStars, starIndex(name), size, names {name: label},
  //      context: true to add other bright stars nearby }
  function constellation(c, o) {
    var S = o.stars, R = Math.PI / 180, keys = [], seen = {};
    c.lines.forEach(function(l) { l.forEach(function(k) { if (!seen[k]) { seen[k] = 1; keys.push(k); } }); });
    var pos = {}, x0 = 0, y0 = 0, z0 = 0;
    keys.forEach(function(k) {
      var i = o.starIndex(k); if (i < 0) return;
      var ra = S.D[i * 4] * R, dec = S.D[i * 4 + 1] * R;
      pos[k] = { i: i, ra: ra, dec: dec, mag: S.D[i * 4 + 2], bv: S.D[i * 4 + 3] };
      x0 += Math.cos(dec) * Math.cos(ra); y0 += Math.cos(dec) * Math.sin(ra); z0 += Math.sin(dec);
    });
    var ra0 = Math.atan2(y0, x0), dec0 = Math.atan2(z0, Math.sqrt(x0 * x0 + y0 * y0));
    function gn(ra, dec) {
      var cc = Math.sin(dec0) * Math.sin(dec) + Math.cos(dec0) * Math.cos(dec) * Math.cos(ra - ra0);
      return [-(Math.cos(dec) * Math.sin(ra - ra0)) / cc, (Math.cos(dec0) * Math.sin(dec) - Math.sin(dec0) * Math.cos(dec) * Math.cos(ra - ra0)) / cc, cc];
    }
    var minx = 1e9, maxx = -1e9, miny = 1e9, maxy = -1e9;
    keys.forEach(function(k) { var p = pos[k]; if (!p) return; var g = gn(p.ra, p.dec); p.x = g[0]; p.y = -g[1];
      minx = Math.min(minx, p.x); maxx = Math.max(maxx, p.x); miny = Math.min(miny, p.y); maxy = Math.max(maxy, p.y); });
    var span = Math.max(maxx - minx, maxy - miny, 0.08), pad = span * 0.18;
    var W = 200, sc = (W - 24) / (span + pad * 2), mx = (minx + maxx) / 2, my = (miny + maxy) / 2;
    function X(x) { return f1(W / 2 + (x - mx) * sc); }
    function Y(y) { return f1(W / 2 + (y - my) * sc); }
    var extra = '';
    if (o.context) {
      for (var i = 0; i < S.N; i++) {
        var mag = S.D[i * 4 + 2];
        if (mag > 4.3) break;
        var ra = S.D[i * 4] * R, dec = S.D[i * 4 + 1] * R, g = gn(ra, dec);
        if (g[2] < 0.5) continue;
        var px = g[0], py = -g[1];
        if (Math.abs(px - mx) > (span / 2 + pad) || Math.abs(py - my) > (span / 2 + pad)) continue;
        var inFig = false;
        for (var k in pos) if (pos[k].i === i) { inFig = true; break; }
        if (inFig) continue;
        extra += '<circle cx="' + X(px) + '" cy="' + Y(py) + '" r="' + f1(Math.max(0.7, (4.8 - mag) * 0.75)) + '" fill="' + starColor(S.D[i * 4 + 3]) + '" opacity=".5"/>';
      }
    }
    var lines = '';
    c.lines.forEach(function(l) {
      var pts = l.map(function(k) { return pos[k]; }).filter(Boolean);
      lines += '<polyline points="' + pts.map(function(p) { return X(p.x) + ',' + Y(p.y); }).join(' ') + '" fill="none" stroke="#8fb0ff" stroke-opacity=".75" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/>';
    });
    var dots = '', names = '';
    keys.forEach(function(k) {
      var p = pos[k]; if (!p) return;
      var r = Math.max(1.4, (5 - p.mag) * 1.25);
      if (p.mag < 1.8) dots += '<circle cx="' + X(p.x) + '" cy="' + Y(p.y) + '" r="' + f1(r * 2.6) + '" fill="url(#' + (o.glowId || 'skglow') + ')"/>';
      dots += '<circle cx="' + X(p.x) + '" cy="' + Y(p.y) + '" r="' + f1(r) + '" fill="' + starColor(p.bv) + '"/>';
      if (o.names && o.names[k]) names += '<text x="' + X(p.x) + '" y="' + f1(+Y(p.y) - r - 4) + '" class="sk-cname">' + esc(o.names[k]) + '</text>';
    });
    var gid = o.glowId || 'skglow';
    return '<svg class="sk-csvg" viewBox="0 0 ' + W + ' ' + W + '"' + (o.label ? ' role="img" aria-label="' + esc(o.label) + '"' : ' aria-hidden="true"') + '>' +
      '<defs><radialGradient id="' + gid + '"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>' +
      '<radialGradient id="' + gid + 'bg" cx="50%" cy="40%" r="75%"><stop offset="0" stop-color="#16244d"/><stop offset="1" stop-color="#0a1130"/></radialGradient></defs>' +
      '<rect width="' + W + '" height="' + W + '" rx="18" fill="url(#' + gid + 'bg)"/>' + extra + lines + dots + names + '</svg>';
  }

  // ---------------- observatories ----------------
  function observatory(kind) {
    var sky = '<defs><linearGradient id="obsk' + kind + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1b2a5a"/><stop offset=".65" stop-color="#5b5f9a"/><stop offset="1" stop-color="#e7a46b"/></linearGradient>' +
      '<linearGradient id="obgr' + kind + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b8734a"/><stop offset="1" stop-color="#7a4a2e"/></linearGradient>' +
      '<linearGradient id="obdm' + kind + '" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#f4f6fa"/><stop offset="1" stop-color="#b9c2d3"/></linearGradient></defs>' +
      '<rect width="320" height="170" rx="14" fill="url(#obsk' + kind + ')"/>';
    var stars = '';
    var pts = [[24, 18], [62, 34], [98, 12], [140, 28], [182, 16], [226, 30], [268, 14], [300, 40], [44, 52], [120, 50], [250, 56], [205, 44]];
    pts.forEach(function(p, i) { stars += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="' + (i % 3 ? 1 : 1.6) + '" fill="#fff" opacity=".85"/>'; });
    var body = '';
    if (kind === 'dishes') {
      body += '<path d="M0 118 L40 96 L78 108 L120 80 L160 100 L210 74 L262 98 L320 86 L320 170 L0 170Z" fill="#8c5a3c" opacity=".7"/>' +
        '<path d="M0 130 L320 124 L320 170 L0 170Z" fill="url(#obgr' + kind + ')"/>';
      [[48, 132, 1], [104, 128, 1.15], [166, 131, 0.9], [222, 127, 1.1], [280, 130, 0.85]].forEach(function(d) {
        var x = d[0], y = d[1], s = d[2];
        body += '<g transform="translate(' + x + ' ' + y + ') scale(' + s + ')">' +
          '<rect x="-6" y="-14" width="12" height="16" rx="2" fill="#dfe4ec"/><rect x="-9" y="0" width="18" height="5" rx="1" fill="#b9c2d3"/>' +
          '<g transform="rotate(-28 0 -18)"><path d="M-22 -26 Q0 -2 22 -26 Z" fill="url(#obdm' + kind + ')" stroke="#9aa6ba" stroke-width="1"/>' +
          '<line x1="0" y1="-14" x2="0" y2="-38" stroke="#9aa6ba" stroke-width="1.4"/><line x1="-14" y1="-22" x2="0" y2="-38" stroke="#9aa6ba" stroke-width="1"/><line x1="14" y1="-22" x2="0" y2="-38" stroke="#9aa6ba" stroke-width="1"/></g></g>';
      });
    } else if (kind === 'refractor') {
      body += '<path d="M0 150 L60 120 L120 96 L160 72 L200 92 L260 118 L320 140 L320 170 L0 170Z" fill="#4f6b45"/>' +
        '<path d="M0 158 L320 150 L320 170 L0 170Z" fill="#3d5636"/>' +
        '<rect x="132" y="56" width="52" height="22" fill="#efe9df"/><path d="M128 58 Q158 18 188 58Z" fill="url(#obdm' + kind + ')" stroke="#a7afbf"/>' +
        '<rect x="155" y="27" width="6" height="18" fill="#2f3a52" transform="rotate(25 158 36)"/>' +
        '<rect x="186" y="62" width="48" height="16" fill="#efe9df"/><rect x="90" y="64" width="40" height="14" fill="#e6dfd2"/>' +
        '<path d="M98 64 Q110 46 122 64Z" fill="url(#obdm' + kind + ')"/>';
    } else if (kind === 'big') {
      // one very large dome (the ELT) next to a small one
      body += '<path d="M0 128 L60 106 L120 92 L170 70 L230 74 L280 100 L320 108 L320 170 L0 170Z" fill="#a0643f"/>' +
        '<path d="M0 140 L320 134 L320 170 L0 170Z" fill="url(#obgr' + kind + ')"/>' +
        '<rect x="120" y="58" width="96" height="18" fill="#e9edf3"/><path d="M116 60 Q168 -4 220 60Z" fill="url(#obdm' + kind + ')" stroke="#9aa6ba" stroke-width="1"/>' +
        '<path d="M158 12 Q168 9 178 12 L178 58 L158 58Z" fill="#3b4664" opacity=".55"/>' +
        '<rect x="236" y="72" width="22" height="10" fill="#e9edf3"/><path d="M234 73 Q247 58 260 73Z" fill="url(#obdm' + kind + ')"/>';
    } else if (kind === 'survey') {
      // a single boxy building with a wide slit (Rubin)
      body += '<path d="M0 126 L70 100 L130 84 L190 80 L250 98 L320 104 L320 170 L0 170Z" fill="#9a6040"/>' +
        '<path d="M0 140 L320 134 L320 170 L0 170Z" fill="url(#obgr' + kind + ')"/>' +
        '<rect x="120" y="58" width="84" height="24" fill="#e9edf3"/><rect x="132" y="36" width="60" height="24" rx="4" fill="url(#obdm' + kind + ')" stroke="#9aa6ba"/>' +
        '<rect x="152" y="36" width="20" height="24" fill="#3b4664" opacity=".6"/><rect x="204" y="66" width="36" height="16" fill="#dfe4ec"/>';
    } else {
      body += '<path d="M0 124 L50 104 L100 112 L150 78 L200 76 L250 104 L320 96 L320 170 L0 170Z" fill="#a0643f"/>' +
        '<path d="M0 138 L320 132 L320 170 L0 170Z" fill="url(#obgr' + kind + ')"/>';
      [[126, 80, 1], [158, 76, 1.05], [190, 77, 1], [222, 84, 0.95]].forEach(function(d) {
        var x = d[0], y = d[1], s = d[2];
        body += '<g transform="translate(' + x + ' ' + y + ') scale(' + s + ')"><rect x="-12" y="-14" width="24" height="16" fill="#e9edf3"/>' +
          '<path d="M-13 -13 Q0 -34 13 -13Z" fill="url(#obdm' + kind + ')" stroke="#9aa6ba" stroke-width=".8"/><rect x="-2" y="-30" width="4" height="12" fill="#3b4664" opacity=".7"/></g>';
      });
      body += '<line x1="158" y1="50" x2="96" y2="8" stroke="#ffd166" stroke-width="1.6" opacity=".85"/>';
    }
    return '<svg class="sk-obs-svg" viewBox="0 0 320 170" aria-hidden="true">' + sky + stars + body + '</svg>';
  }

  // ---------------- seasons ----------------
  // o: { lon: Earth's heliocentric longitude (degrees), places: [{name,
  //   lat, noon, hours}], dec: Sun's declination, lang }
  function seasons(o) {
    var W = 340, H = 200, cx = 170, cy = 92, rx = 128, ry = 54, R = Math.PI / 180;
    var a = o.lon * R, ex = cx + rx * Math.cos(a), ey = cy + ry * Math.sin(a) * -1;
    // the axis tilts toward the top-right always (pointing at Polaris)
    var tilt = 23.4 * R, er = 16;
    var axx = Math.sin(tilt) * 26, axy = -Math.cos(tilt) * 26;
    var toSun = Math.atan2(cy - ey, cx - ex), away = toSun + Math.PI, dk = [];
    for (var q = 0; q <= 20; q++) { var th = away - Math.PI / 2 + Math.PI * q / 20; dk.push(f1(ex + er * Math.cos(th)) + ',' + f1(ey + er * Math.sin(th))); }
    var dark = 'M' + dk.join('L') + 'Z';
    var marks = '';
    [[0, o.labels[0]], [90, o.labels[1]], [180, o.labels[2]], [270, o.labels[3]]].forEach(function(m) {
      var mx = cx + (rx + 20) * Math.cos(m[0] * R), my = cy - (ry + 16) * Math.sin(m[0] * R);
      marks += '<text x="' + f1(mx) + '" y="' + f1(my + 4) + '" class="sk-svg-sm" text-anchor="middle">' + esc(m[1]) + '</text>';
    });
    return '<svg class="sk-seasons-svg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(o.aria || '') + '">' +
      '<defs><radialGradient id="sksun"><stop offset="0" stop-color="#fff7c2"/><stop offset=".55" stop-color="#ffc83d"/><stop offset="1" stop-color="#ff9f1c" stop-opacity="0"/></radialGradient>' +
      '<linearGradient id="skearth" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#6fb7ff"/><stop offset="1" stop-color="#1f5fbf"/></linearGradient></defs>' +
      '<rect width="' + W + '" height="' + H + '" rx="16" fill="#0f1a3d"/>' +
      '<ellipse cx="' + cx + '" cy="' + cy + '" rx="' + rx + '" ry="' + ry + '" fill="none" stroke="#7d93c9" stroke-dasharray="4 5" stroke-opacity=".7"/>' +
      '<circle cx="' + cx + '" cy="' + cy + '" r="34" fill="url(#sksun)"/><circle cx="' + cx + '" cy="' + cy + '" r="15" fill="#ffd54a"/>' +
      marks +
      '<line x1="' + f1(ex - axx) + '" y1="' + f1(ey - axy) + '" x2="' + f1(ex + axx) + '" y2="' + f1(ey + axy) + '" stroke="#e2e8f0" stroke-width="1.6"/>' +
      '<circle cx="' + f1(ex) + '" cy="' + f1(ey) + '" r="' + er + '" fill="url(#skearth)"/>' +
      '<path d="' + dark + '" fill="#04081a" opacity=".6"/>' +
      '<line x1="' + f1(ex - Math.cos(tilt) * er) + '" y1="' + f1(ey - Math.sin(tilt) * er) + '" x2="' + f1(ex + Math.cos(tilt) * er) + '" y2="' + f1(ey + Math.sin(tilt) * er) + '" stroke="#bde0ff" stroke-width="1" stroke-dasharray="2 2"/>' +
      '<text x="' + f1(ex + axx + 4) + '" y="' + f1(ey + axy) + '" class="sk-svg-sm">N</text>' +
      '<text x="12" y="' + (H - 12) + '" class="sk-svg-sm" fill="#a9b8de">' + esc(o.note || '') + '</text></svg>';
  }

  // The noon Sun over a horizon for one place.
  function noonSun(alt, o) {
    var W = 160, H = 100, gx = 20, gy = 82, R = Math.PI / 180, r = 62;
    var sx = gx + 10 + r * Math.cos(alt * R), sy = gy - r * Math.sin(alt * R);
    return '<svg class="sk-noon" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(o.aria || '') + '">' +
      '<rect width="' + W + '" height="' + H + '" rx="12" fill="#dff0ff"/>' +
      '<path d="M' + (gx + 10 + r) + ' ' + gy + ' A' + r + ' ' + r + ' 0 0 0 ' + (gx + 10) + ' ' + (gy - r) + '" fill="none" stroke="#9db6d6" stroke-dasharray="3 4"/>' +
      '<line x1="' + (gx + 10) + '" y1="' + gy + '" x2="' + f1(sx) + '" y2="' + f1(sy) + '" stroke="#f59e0b" stroke-width="1.5" stroke-dasharray="4 3"/>' +
      '<circle cx="' + f1(sx) + '" cy="' + f1(sy) + '" r="9" fill="#ffd54a" stroke="#f59e0b"/>' +
      '<rect x="0" y="' + gy + '" width="' + W + '" height="' + (H - gy) + '" rx="0" fill="#7bb45d"/>' +
      '<rect x="' + (gx + 4) + '" y="' + (gy - 14) + '" width="12" height="14" fill="#8a5a3c"/><path d="M' + (gx + 1) + ' ' + (gy - 14) + ' L' + (gx + 10) + ' ' + (gy - 22) + ' L' + (gx + 19) + ' ' + (gy - 14) + 'Z" fill="#b4472e"/>' +
      '<text x="' + (W - 8) + '" y="16" class="sk-svg-sm" text-anchor="end" fill="#1e3a5f">' + Math.round(alt) + '°</text></svg>';
  }

  // ---------------- the planets around the Sun ----------------
  // o: { planets: [{id, lon (heliocentric), color, label}] } — distances
  // are not to scale (each orbit one step out), the directions are.
  function orbits(o) {
    var W = 320, c = W / 2, R = Math.PI / 180, out = '';
    var order = ['mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn'];
    order.forEach(function(id, k) {
      var r = 26 + k * 22;
      out += '<circle cx="' + c + '" cy="' + c + '" r="' + r + '" fill="none" stroke="#a7b4d6" stroke-opacity=".45" stroke-width="1"/>';
    });
    var earth = null;
    o.planets.forEach(function(p) {
      var k = order.indexOf(p.id); if (k < 0) return;
      var r = 26 + k * 22, x = c + r * Math.cos(p.lon * R), y = c - r * Math.sin(p.lon * R);
      if (p.id === 'earth') earth = [x, y];
      p._xy = [x, y];
    });
    o.planets.forEach(function(p) {
      if (!p._xy) return;
      if (earth && p.id !== 'earth') out += '<line x1="' + f1(earth[0]) + '" y1="' + f1(earth[1]) + '" x2="' + f1(p._xy[0]) + '" y2="' + f1(p._xy[1]) + '" stroke="' + p.color + '" stroke-opacity=".35" stroke-dasharray="2 3"/>';
    });
    o.planets.forEach(function(p) {
      if (!p._xy) return;
      var rr = p.id === 'jupiter' ? 7 : p.id === 'saturn' ? 6 : p.id === 'earth' ? 5.5 : 4.5;
      if (p.id === 'saturn') out += '<ellipse cx="' + f1(p._xy[0]) + '" cy="' + f1(p._xy[1]) + '" rx="10" ry="3.2" fill="none" stroke="#e8d08a" stroke-width="1.4"/>';
      out += '<circle cx="' + f1(p._xy[0]) + '" cy="' + f1(p._xy[1]) + '" r="' + rr + '" fill="' + p.color + '" stroke="#0b1430" stroke-width=".8"/>' +
        '<text x="' + f1(p._xy[0]) + '" y="' + f1(p._xy[1] - rr - 4) + '" class="sk-svg-sm" text-anchor="middle" fill="#e5ecff">' + esc(p.label) + '</text>';
    });
    return '<svg class="sk-orbits" viewBox="0 0 ' + W + ' ' + W + '" role="img" aria-label="' + esc(o.aria || '') + '">' +
      '<defs><radialGradient id="skosun"><stop offset="0" stop-color="#fff7c2"/><stop offset=".6" stop-color="#ffc83d"/><stop offset="1" stop-color="#ff9f1c" stop-opacity="0"/></radialGradient></defs>' +
      '<rect width="' + W + '" height="' + W + '" rx="18" fill="#0c1536"/>' + out +
      '<circle cx="' + c + '" cy="' + c + '" r="16" fill="url(#skosun)"/><circle cx="' + c + '" cy="' + c + '" r="8" fill="#ffd54a"/></svg>';
  }

  // ---------------- icons ----------------
  var ICONS = {
    moon: '<path d="M15 3a9 9 0 1 0 6 15A8 8 0 0 1 15 3z" fill="#f4d35e" stroke="#b7891b" stroke-width="1.2"/>',
    planet: '<circle cx="12" cy="12" r="6" fill="#f2b880" stroke="#9a5b2a" stroke-width="1.2"/><ellipse cx="12" cy="12" rx="11" ry="3.4" fill="none" stroke="#9a5b2a" stroke-width="1.3" transform="rotate(-18 12 12)"/>',
    star: '<path d="M12 2.5l2.6 6.1 6.6.6-5 4.4 1.5 6.5L12 16.7 6.3 20.1l1.5-6.5-5-4.4 6.6-.6z" fill="#ffd54a" stroke="#b7791f" stroke-width="1.1" stroke-linejoin="round"/>',
    'const': '<g stroke="#5b7bd5" stroke-width="1.3" fill="none"><path d="M3 18L8 11L13 13L18 5L21 9"/></g><g fill="#2b3f8f"><circle cx="3" cy="18" r="1.8"/><circle cx="8" cy="11" r="2.1"/><circle cx="13" cy="13" r="1.6"/><circle cx="18" cy="5" r="2.3"/><circle cx="21" cy="9" r="1.5"/></g>',
    cluster: '<g fill="#5b7bd5"><circle cx="8" cy="9" r="2.2"/><circle cx="13" cy="7" r="1.8"/><circle cx="16" cy="11" r="2"/><circle cx="11" cy="13" r="1.6"/><circle cx="7" cy="15" r="1.4"/><circle cx="14" cy="16" r="1.5"/></g>',
    galaxy: '<ellipse cx="12" cy="12" rx="10" ry="4.2" fill="#c7d2fe" transform="rotate(-25 12 12)"/><ellipse cx="12" cy="12" rx="5" ry="2.2" fill="#6366f1" transform="rotate(-25 12 12)"/><circle cx="12" cy="12" r="1.7" fill="#fff"/>',
    meteor: '<path d="M4 4L15 15" stroke="#f59e0b" stroke-width="2.4" stroke-linecap="round"/><path d="M7 3L14 10M3 8L10 14" stroke="#fcd34d" stroke-width="1.2" stroke-linecap="round"/><circle cx="17" cy="17" r="3.4" fill="#fff4c2" stroke="#d97706" stroke-width="1.2"/>',
    scope: '<path d="M4 15l11-6 2 4-11 6z" fill="#64748b"/><path d="M15 9l4-2 2 4-4 2z" fill="#334155"/><path d="M9 17l-3 5M10 17l3 5" stroke="#475569" stroke-width="1.6" stroke-linecap="round"/>',
    map: '<circle cx="12" cy="12" r="10" fill="#14214a"/><g fill="#fff"><circle cx="8" cy="9" r="1.2"/><circle cx="14" cy="7" r="1"/><circle cx="16" cy="13" r="1.4"/><circle cx="10" cy="15" r=".9"/></g><path d="M8 9L14 7L16 13" stroke="#8fb0ff" stroke-width=".9" fill="none"/>',
    check: '<circle cx="12" cy="12" r="10" fill="#16a34a"/><path d="M7 12.5l3.2 3.2L17 9" stroke="#fff" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
    wait: '<circle cx="12" cy="12" r="10" fill="#f59e0b"/><path d="M12 6.5V12l3.5 2.2" stroke="#fff" stroke-width="2.2" fill="none" stroke-linecap="round"/>',
    sun: '<circle cx="12" cy="12" r="5" fill="#fbbf24"/><g stroke="#f59e0b" stroke-width="1.8" stroke-linecap="round"><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/></g>',
    quiz: '<rect x="3" y="3" width="18" height="18" rx="5" fill="#7c3aed"/><path d="M9.5 9a2.5 2.5 0 1 1 3.6 2.2c-.7.4-1.1.9-1.1 1.8" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round"/><circle cx="12" cy="16.6" r="1.2" fill="#fff"/>',
    eye: '<path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6S2 12 2 12z" fill="#fee2e2" stroke="#b91c1c" stroke-width="1.4"/><circle cx="12" cy="12" r="3.2" fill="#b91c1c"/>',
    chile: '<rect x="2" y="5" width="20" height="14" rx="2" fill="#fff" stroke="#cbd5e1"/><rect x="2" y="12" width="20" height="7" fill="#d52b1e"/><rect x="2" y="5" width="7" height="7" fill="#0039a6"/><path d="M5.5 6.8l.5 1.4h1.4l-1.1.9.4 1.4-1.2-.9-1.2.9.4-1.4-1.1-.9H5z" fill="#fff"/>',
    seasons: '<circle cx="12" cy="12" r="4" fill="#fbbf24"/><ellipse cx="12" cy="12" rx="10" ry="4.5" fill="none" stroke="#64748b" stroke-dasharray="2 2"/><circle cx="21" cy="11" r="2.4" fill="#3b82f6"/>'
  };
  function icon(name, cls) {
    return '<svg class="' + (cls || 'sk-ico') + '" viewBox="0 0 24 24" aria-hidden="true">' + (ICONS[name] || ICONS.star) + '</svg>';
  }

  return { chart: chart, starColor: starColor, skyline: skyline, moon: moon, moonPath: moonPath, constellation: constellation,
    observatory: observatory, seasons: seasons, noonSun: noonSun, orbits: orbits, icon: icon, FACING: FACING };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = SkyArt;
