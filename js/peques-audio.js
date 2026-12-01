/* ================================================================
   PEQUES — sounds (js/peques-audio.js)
   Every sound is made on the device with the Web Audio API (no files,
   no downloads, so it works offline): soft animal voices, a bubble
   pop, a little chime, and the music toy's keys, played on Oído y
   Ritmo's piano voice (js/oido-audio.js) in the same audio context.
   Kept quiet and short: nothing loud, nothing sudden.
   ================================================================ */

var PequesAudio = (function () {
  'use strict';

  var ctx = null, out = null, noise = null;
  var VOL = 0.5;

  function ensure() {
    if (!ctx) {
      if (typeof OidoAudio !== 'undefined') ctx = OidoAudio.ensure();
      if (!ctx) {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        try { ctx = new AC(); } catch (e) { return null; }
      }
      var comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -18; comp.ratio.value = 4;
      out = ctx.createGain();
      out.gain.value = VOL;
      out.connect(comp); comp.connect(ctx.destination);
      noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      var ch = noise.getChannelData(0), s = 777;
      for (var i = 0; i < ch.length; i++) { s = (s * 1103515245 + 12345) & 0x7fffffff; ch[i] = s / 0x3fffffff - 1; }
    }
    if (ctx.state === 'suspended') { try { ctx.resume(); } catch (e) {} }
    return ctx;
  }
  // Call from a tap: iPad only starts sound from one.
  function unlock() {
    if (typeof OidoAudio !== 'undefined') { try { OidoAudio.unlock(); } catch (e) {} }
    var c = ensure();
    if (!c) return false;
    try { var b = c.createBuffer(1, 1, 22050), src = c.createBufferSource(); src.buffer = b; src.connect(c.destination); src.start(0); } catch (e) {}
    return true;
  }
  function ready() { return !!ctx && ctx.state === 'running'; }
  function now() { var c = ensure(); return c ? c.currentTime : 0; }

  // An envelope on a gain: up in `a` seconds to `peak`, held, then down.
  function env(g, t, a, hold, rel, peak) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.setValueAtTime(peak, t + a + hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + hold + rel);
    return t + a + hold + rel;
  }
  // A voice: an oscillator through a band-pass (the mouth) and a gain.
  // f: [[time, hz], …] for the pitch; bp: [[time, hz], …] for the mouth.
  function voice(t, type, f, bp, q, a, hold, rel, peak) {
    var c = ensure();
    if (!c) return t;
    var o = c.createOscillator(), filt = c.createBiquadFilter(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f[0][1], t);
    for (var i = 1; i < f.length; i++) o.frequency.linearRampToValueAtTime(f[i][1], t + f[i][0]);
    filt.type = 'bandpass'; filt.Q.value = q;
    filt.frequency.setValueAtTime(bp[0][1], t);
    for (var k = 1; k < bp.length; k++) filt.frequency.linearRampToValueAtTime(bp[k][1], t + bp[k][0]);
    o.connect(filt); filt.connect(g); g.connect(out);
    var end = env(g, t, a, hold, rel, peak);
    o.start(t); o.stop(end + 0.05);
    return end;
  }
  function puff(t, hz, q, dur, peak) {
    var c = ensure();
    if (!c) return;
    var s = c.createBufferSource(), filt = c.createBiquadFilter(), g = c.createGain();
    s.buffer = noise;
    filt.type = 'bandpass'; filt.frequency.value = hz; filt.Q.value = q;
    s.connect(filt); filt.connect(g); g.connect(out);
    env(g, t, 0.01, dur * 0.3, dur * 0.7, peak);
    s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
  }
  // A slow wobble on a parameter (a sheep's bleat).
  function wobble(t, param, rate, depth, dur) {
    var c = ensure();
    if (!c) return;
    var l = c.createOscillator(), g = c.createGain();
    l.frequency.value = rate; g.gain.value = depth;
    l.connect(g); g.connect(param);
    l.start(t); l.stop(t + dur);
  }

  // ── The animals ─────────────────────────────────────────────────
  // Each returns how long it lasts (seconds).
  var ANIMALS = {
    moo: function (t) {
      voice(t, 'sawtooth', [[0, 105], [0.35, 128], [1.1, 98]], [[0, 300], [0.4, 520], [1.1, 360]], 2.2, 0.18, 0.7, 0.35, 0.55);
      return 1.3;
    },
    woof: function (t) {
      [0, 0.36].forEach(function (d) {
        voice(t + d, 'sawtooth', [[0, 330], [0.14, 190]], [[0, 900], [0.14, 600]], 1.6, 0.012, 0.05, 0.12, 0.5);
        puff(t + d, 1100, 1.2, 0.12, 0.25);
      });
      return 0.6;
    },
    meow: function (t) {
      voice(t, 'triangle', [[0, 520], [0.25, 760], [0.75, 480]], [[0, 800], [0.25, 1700], [0.75, 900]], 3, 0.06, 0.45, 0.25, 0.6);
      voice(t, 'sawtooth', [[0, 520], [0.25, 760], [0.75, 480]], [[0, 1000], [0.25, 2200], [0.75, 1100]], 5, 0.06, 0.45, 0.25, 0.18);
      return 0.85;
    },
    quack: function (t) {
      [0, 0.3].forEach(function (d) {
        voice(t + d, 'square', [[0, 280], [0.16, 230]], [[0, 1300], [0.16, 1000]], 5, 0.01, 0.08, 0.1, 0.32);
      });
      return 0.55;
    },
    baa: function (t) {
      var c = ensure();
      if (!c) return 1;
      var o = c.createOscillator(), filt = c.createBiquadFilter(), g = c.createGain();
      o.type = 'sawtooth'; o.frequency.setValueAtTime(300, t); o.frequency.linearRampToValueAtTime(270, t + 0.9);
      filt.type = 'bandpass'; filt.Q.value = 3; filt.frequency.setValueAtTime(800, t); filt.frequency.linearRampToValueAtTime(1100, t + 0.3);
      o.connect(filt); filt.connect(g); g.connect(out);
      wobble(t, o.frequency, 7, 14, 1);
      var end = env(g, t, 0.08, 0.55, 0.3, 0.5);
      o.start(t); o.stop(end + 0.05);
      return 1;
    },
    cheep: function (t) {
      [0, 0.18, 0.5, 0.68].forEach(function (d) {
        voice(t + d, 'sine', [[0, 2600], [0.08, 3300]], [[0, 3000], [0.08, 3000]], 0.6, 0.008, 0.04, 0.05, 0.28);
      });
      return 0.8;
    },
    oink: function (t) {
      [0, 0.32].forEach(function (d) {
        voice(t + d, 'square', [[0, 170], [0.2, 135]], [[0, 650], [0.2, 520]], 4, 0.02, 0.1, 0.12, 0.38);
        puff(t + d, 500, 2, 0.2, 0.12);
      });
      return 0.6;
    },
    ribbit: function (t) {
      [0, 0.32].forEach(function (d) {
        var c = ensure();
        if (!c) return;
        var o = c.createOscillator(), filt = c.createBiquadFilter(), g = c.createGain(), trem = c.createGain();
        o.type = 'sawtooth'; o.frequency.setValueAtTime(210, t + d); o.frequency.linearRampToValueAtTime(170, t + d + 0.22);
        filt.type = 'bandpass'; filt.frequency.value = 650; filt.Q.value = 3;
        o.connect(filt); filt.connect(trem); trem.connect(g); g.connect(out);
        trem.gain.value = 0.5;
        wobble(t + d, trem.gain, 32, 0.5, 0.3);
        var end = env(g, t + d, 0.01, 0.14, 0.1, 0.5);
        o.start(t + d); o.stop(end + 0.05);
      });
      return 0.6;
    }
  };
  function animal(sound) {
    var c = ensure();
    if (!c || !ANIMALS[sound]) return 0;
    return ANIMALS[sound](c.currentTime + 0.03);
  }

  // A bubble pops: a soft "plip" and a bell note (pentatonic, so any
  // run of pops sounds pleasant).
  var PENTA = [72, 74, 76, 79, 81, 84];
  function pop(i) {
    var c = ensure();
    if (!c) return;
    var t = c.currentTime + 0.01;
    voice(t, 'sine', [[0, 900], [0.05, 260]], [[0, 700], [0.05, 700]], 0.5, 0.004, 0.01, 0.05, 0.4);
    chime(PENTA[(i == null ? Math.floor(Math.random() * PENTA.length) : i) % PENTA.length], t + 0.02, 0.18);
  }
  // A soft bell.
  function chime(midi, t, vol) {
    var c = ensure();
    if (!c) return;
    t = t || c.currentTime + 0.02;
    var f = 440 * Math.pow(2, (midi - 69) / 12);
    [[1, 1], [2.01, 0.25], [3.02, 0.08]].forEach(function (p) {
      var o = c.createOscillator(), g = c.createGain();
      o.type = 'sine'; o.frequency.value = f * p[0];
      o.connect(g); g.connect(out);
      env(g, t, 0.006, 0.02, 1.1, (vol || 0.2) * p[1]);
      o.start(t); o.stop(t + 1.3);
    });
  }
  // Three rising bells: an activity is finished.
  function yay() {
    var c = ensure();
    if (!c) return;
    var t = c.currentTime + 0.05;
    [72, 76, 79, 84].forEach(function (m, i) { chime(m, t + i * 0.16, 0.2); });
  }
  // A key of the music toy, on Oído y Ritmo's piano.
  function key(midi) {
    if (typeof OidoAudio !== 'undefined') { try { OidoAudio.piano(midi, 0, 0.9, 0.75); return; } catch (e) {} }
    chime(midi, 0, 0.3);
  }
  // Rustle (peekaboo bush).
  function rustle() {
    var c = ensure();
    if (!c) return;
    puff(c.currentTime + 0.01, 3000, 0.8, 0.25, 0.12);
  }

  return { ensure: ensure, unlock: unlock, ready: ready, now: now, animal: animal, pop: pop, chime: chime, yay: yay, key: key, rustle: rustle, SOUNDS: Object.keys(ANIMALS) };
})();
