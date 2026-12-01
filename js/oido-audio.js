/* ================================================================
   OÍDO Y RITMO — sound (js/oido-audio.js)
   Every sound is made here with the Web Audio API: no samples, no
   soundfont, nothing fetched, so it works offline.

     piano   a soft piano-like tone: a few harmonics that fade at
             different speeds, a filter that closes as the note dies,
             and a hammer "tick" at the start
     clap    a hand clap: three quick bursts of filtered noise
     block   a wood block for the count-in (higher on beat one)
     drum    the kid's own taps: a small tom

   Times: OidoAudio.now() is the audio clock in seconds. Things are
   scheduled a little ahead (LEAD) so they never stutter, and
   perfAt(t) turns an audio time into performance.now() time, which
   is what pointer, key and MIDI events are stamped with.
   ================================================================ */

var OidoAudio = (function () {
  'use strict';

  var ctx = null, master = null, comp = null, noise = null, wave = null;
  var LEAD = 0.12;
  var live = [];          // scheduled sources, so stop() can silence them
  var muted = false;

  function ensure() {
    if (!ctx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try { ctx = new AC({ latencyHint: 'interactive' }); } catch (e) { try { ctx = new AC(); } catch (e2) { return null; } }
      comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14; comp.knee.value = 10; comp.ratio.value = 4;
      comp.attack.value = 0.004; comp.release.value = 0.2;
      master = ctx.createGain();
      master.gain.value = 0.9;
      master.connect(comp); comp.connect(ctx.destination);
      // one second of white noise, reused by every clap and click
      noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      var ch = noise.getChannelData(0), seed = 12345;
      for (var i = 0; i < ch.length; i++) { seed = (seed * 1103515245 + 12345) & 0x7fffffff; ch[i] = seed / 0x3fffffff - 1; }
      // the piano's harmonics (a struck string: strong low partials)
      var n = 12, re = new Float32Array(n), im = new Float32Array(n);
      var amps = [0, 1, 0.55, 0.32, 0.22, 0.12, 0.09, 0.05, 0.035, 0.02, 0.012, 0.008];
      for (var k = 1; k < n; k++) im[k] = amps[k];
      wave = ctx.createPeriodicWave(re, im, { disableNormalization: false });
    }
    if (ctx.state === 'suspended') { try { ctx.resume(); } catch (e) {} }
    return ctx;
  }
  // Call from a tap or click: iPad only lets sound start from one.
  function unlock() {
    var c = ensure();
    if (!c) return false;
    try {   // a silent blip wakes the output on iOS
      var b = c.createBuffer(1, 1, 22050), s = c.createBufferSource();
      s.buffer = b; s.connect(c.destination); s.start(0);
    } catch (e) {}
    return true;
  }
  function now() { var c = ensure(); return c ? c.currentTime : 0; }
  function ready() { return !!ctx && ctx.state === 'running'; }
  function perfAt(t) {
    var c = ensure();
    if (!c) return performance.now();
    return performance.now() + (t - c.currentTime) * 1000;
  }
  // How late the speaker is behind the audio clock (seconds).
  function latency() {
    if (!ctx) return 0;
    return (ctx.outputLatency || 0) + (ctx.baseLatency || 0);
  }
  function track(node, end) {
    live.push({ node: node, end: end });
    if (live.length > 200) live = live.filter(function (x) { return x.end > ctx.currentTime; });
  }
  function freq(m) { return 440 * Math.pow(2, (m - 69) / 12); }

  // ── Piano-like note ───────────────────────────────────────────────
  function piano(midi, t, dur, vel) {
    var c = ensure();
    if (!c || muted) return;
    t = Math.max(t || 0, c.currentTime + 0.005);
    dur = dur || 0.9;
    vel = vel == null ? 0.8 : vel;
    var f = freq(midi);
    // lower notes ring longer, high ones are short and bright
    var ring = Math.max(0.6, Math.min(2.6, 2.6 - (midi - 48) * 0.045));
    var peak = 0.32 * vel * (midi < 52 ? 1.25 : midi > 80 ? 0.8 : 1);
    var out = c.createGain();
    // strike, a quick drop, a slow fade while the key is held, and the
    // damper falling when it is let go
    out.gain.setValueAtTime(0.0001, t);
    out.gain.linearRampToValueAtTime(peak, t + 0.005);
    out.gain.setTargetAtTime(peak * 0.5, t + 0.005, 0.05);
    out.gain.setTargetAtTime(0.0001, t + 0.1, ring / 3);
    out.gain.setTargetAtTime(0.0001, t + dur, 0.08);
    var end = t + dur + 0.6;
    var lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 0.6;
    lp.frequency.setValueAtTime(Math.min(16000, f * 9 + 1800), t);
    lp.frequency.exponentialRampToValueAtTime(Math.min(8000, f * 2.5 + 400), t + 0.7);
    lp.connect(out); out.connect(master);
    [[0, 1], [3.5, 0.55]].forEach(function (d) {          // two strings, a hair apart in tune
      var o = c.createOscillator();
      o.setPeriodicWave(wave);
      o.frequency.value = f;
      o.detune.value = d[0];
      var g = c.createGain(); g.gain.value = d[1] * 0.7;
      o.connect(g); g.connect(lp);
      o.start(t); o.stop(end);
      track(o, end);
    });
    // hammer: a very short click of filtered noise
    var nz = c.createBufferSource(); nz.buffer = noise;
    var bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = Math.min(6000, f * 4); bp.Q.value = 1.2;
    var ng = c.createGain();
    ng.gain.setValueAtTime(0.0001, t);
    ng.gain.exponentialRampToValueAtTime(0.05 * vel, t + 0.002);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.03);
    nz.connect(bp); bp.connect(ng); ng.connect(master);
    nz.start(t, Math.random() * 0.5, 0.05);
    track(nz, t + 0.05);
  }

  // ── Percussion ────────────────────────────────────────────────────
  function noiseHit(t, f, q, peak, decay, type) {
    var c = ctx;
    var s = c.createBufferSource(); s.buffer = noise;
    var fl = c.createBiquadFilter(); fl.type = type || 'bandpass'; fl.frequency.value = f; fl.Q.value = q;
    var g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.001);
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    s.connect(fl); fl.connect(g); g.connect(master);
    s.start(t, Math.random() * 0.6, decay + 0.02);
    track(s, t + decay + 0.02);
  }
  function clap(t, vel) {
    var c = ensure();
    if (!c || muted) return;
    t = Math.max(t || 0, c.currentTime + 0.005);
    var v = vel == null ? 1 : vel;
    noiseHit(t, 1200, 1.1, 0.55 * v, 0.012);
    noiseHit(t + 0.011, 1300, 1.1, 0.5 * v, 0.012);
    noiseHit(t + 0.022, 1100, 0.9, 0.7 * v, 0.16);
    noiseHit(t, 2600, 0.7, 0.18 * v, 0.06);
  }
  function block(t, accent, vel) {
    var c = ensure();
    if (!c || muted) return;
    t = Math.max(t || 0, c.currentTime + 0.005);
    var v = (vel == null ? 1 : vel) * (accent ? 1 : 0.7);
    var o = c.createOscillator(), g = c.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(accent ? 1760 : 1180, t);
    o.frequency.exponentialRampToValueAtTime(accent ? 1500 : 1000, t + 0.05);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.35 * v, t + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + 0.09);
    track(o, t + 0.09);
    noiseHit(t, accent ? 3200 : 2500, 3, 0.12 * v, 0.02);
  }
  function drum(t, vel) {
    var c = ensure();
    if (!c || muted) return;
    t = Math.max(t || 0, c.currentTime);
    var v = vel == null ? 1 : vel;
    var o = c.createOscillator(), g = c.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(190, t);
    o.frequency.exponentialRampToValueAtTime(95, t + 0.14);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.7 * v, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + 0.3);
    track(o, t + 0.3);
    noiseHit(t, 900, 0.8, 0.22 * v, 0.06);
  }

  // ── Phrases ───────────────────────────────────────────────────────
  // A tune: notes one after another. Returns { start, times } (audio time).
  function melody(notes, opts) {
    var c = ensure();
    if (!c) return { start: 0, times: [] };
    opts = opts || {};
    var step = opts.step || 0.62, t0 = (opts.at || c.currentTime) + LEAD, times = [];
    notes.forEach(function (m, i) {
      var t = t0 + i * step;
      times.push(t);
      piano(m, t, step * 0.92, opts.vel);
    });
    return { start: t0, times: times, end: t0 + notes.length * step };
  }
  // Notes together (a chord or a harmonic interval).
  function chord(notes, opts) {
    var c = ensure();
    if (!c) return { start: 0, end: 0 };
    opts = opts || {};
    var t = (opts.at || c.currentTime) + LEAD, dur = opts.dur || 1.4;
    notes.forEach(function (m, i) { piano(m, t + i * 0.008, dur, (opts.vel || 0.7) * 0.85); });
    return { start: t, end: t + dur };
  }
  // A count-in and/or a rhythm of claps. beats: number of count-in
  // clicks; onsets: beats (from the end of the count-in) to clap on.
  // pulse: also keep a soft click on every beat of the rhythm.
  function rhythm(opts) {
    var c = ensure();
    if (!c) return { start: 0, beat: 0.75, t0: 0 };
    var beat = 60 / (opts.bpm || 80), count = opts.count || 0;
    var start = (opts.at || c.currentTime) + LEAD;
    for (var i = 0; i < count; i++) block(start + i * beat, i === 0);
    var t0 = start + count * beat;
    (opts.onsets || []).forEach(function (b) { clap(t0 + b * beat); });
    if (opts.pulse) for (var k = 0; k < (opts.beats || 0); k++) block(t0 + k * beat, k % 4 === 0, 0.35);
    return { start: start, t0: t0, beat: beat, end: t0 + (opts.beats || 0) * beat };
  }

  function stop() {
    if (!ctx) return;
    var t = ctx.currentTime;
    live.forEach(function (x) { if (x.end > t) { try { x.node.stop(t + 0.01); } catch (e) {} } });
    live = [];
  }
  function setMuted(m) { muted = !!m; if (muted) stop(); }

  return {
    ensure: ensure, unlock: unlock, now: now, ready: ready, perfAt: perfAt, latency: latency,
    piano: piano, clap: clap, block: block, drum: drum,
    melody: melody, chord: chord, rhythm: rhythm, stop: stop, setMuted: setMuted, LEAD: LEAD
  };
})();
