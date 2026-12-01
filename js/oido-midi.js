/* ================================================================
   OÍDO Y RITMO — a piano over USB (js/oido-midi.js)
   Web MIDI input, after Little Maestro's MIDIManager: the same guards
   for iOS MIDI shims (requestMIDIAccess that throws, returns nothing
   or a thenable that does not chain), inputs listed in any of the
   shapes hosts use, and hot-plug. Every input is listened to, so it
   does not matter which one the piano shows up as.

   It never asks for MIDI by itself on page load (that would pop a
   permission prompt for every kid): it connects at once when the
   browser already has permission, and otherwise when the kid taps
   "Connect piano".

   OidoMidi.on(fn)        fn({ note, vel, t }) on every key pressed
                          (t: performance.now() time of the press)
   OidoMidi.onStatus(fn)  fn(status, names) status: 'unsupported' |
                          'idle' | 'none' | 'connected' | 'denied'
   ================================================================ */

var OidoMidi = (function () {
  'use strict';

  var access = null, status = 'idle', names = [], noteFns = [], statusFns = [];

  function supported() { return typeof navigator !== 'undefined' && typeof navigator.requestMIDIAccess === 'function'; }

  function setStatus(s) {
    status = s;
    statusFns.forEach(function (fn) { try { fn(status, names.slice()); } catch (e) {} });
  }
  function emit(note, vel, t) {
    var ev = { note: note, vel: vel, t: t };
    noteFns.forEach(function (fn) { try { fn(ev); } catch (e) {} });
  }
  function onMessage(e) {
    var d = e && e.data;
    if (!d || d.length < 3) return;
    var cmd = d[0] & 0xF0;
    if (cmd === 0x90 && d[2] > 0) {
      var now = performance.now(), ts = e.timeStamp;
      // the event's own time when it is on the page clock, else now
      var t = typeof ts === 'number' && ts > 0 && ts <= now + 50 && ts > now - 2000 ? ts : now;
      emit(d[1], d[2], t);
    }
  }
  function inputsOf(acc) {
    var out = [], inputs = acc && acc.inputs;
    if (!inputs) return out;
    if (typeof inputs.forEach === 'function') inputs.forEach(function (i) { if (i) out.push(i); });
    else if (typeof inputs.values === 'function') { try { var it = inputs.values(), x; while (!(x = it.next()).done) if (x.value) out.push(x.value); } catch (e) {} }
    else if (typeof inputs === 'object') Object.keys(inputs).forEach(function (k) { if (inputs[k] && typeof inputs[k] === 'object') out.push(inputs[k]); });
    return out;
  }
  function scan() {
    try {
      var ins = inputsOf(access).filter(function (i) { return !i.state || i.state === 'connected'; });
      ins.forEach(function (i) { try { i.onmidimessage = onMessage; } catch (e) {} });
      names = ins.map(function (i) { return String(i.name || 'MIDI'); });
      setStatus(ins.length ? 'connected' : 'none');
    } catch (e) { setStatus('none'); }
  }

  function connect() {
    if (!supported()) { setStatus('unsupported'); return Promise.resolve(false); }
    if (access) { scan(); return Promise.resolve(status === 'connected'); }
    var p;
    try { p = navigator.requestMIDIAccess({ sysex: false }); }
    catch (e) { setStatus('unsupported'); return Promise.resolve(false); }
    if (!p || typeof p.then !== 'function') { setStatus('unsupported'); return Promise.resolve(false); }
    return Promise.resolve(p).then(function (acc) {
      if (!acc || typeof acc !== 'object') throw new Error('no MIDIAccess');
      access = acc;
      scan();
      try { access.onstatechange = function (ev) { if (!ev || !ev.port || ev.port.type === 'input') setTimeout(scan, 300); }; } catch (e) {}
      return status === 'connected';
    }).catch(function (err) {
      setStatus(err && (err.name === 'SecurityError' || err.name === 'NotAllowedError') ? 'denied' : 'none');
      return false;
    });
  }

  // On load: connect only if the browser already allows MIDI here.
  function auto() {
    if (!supported()) { setStatus('unsupported'); return; }
    try {
      if (navigator.permissions && navigator.permissions.query) {
        navigator.permissions.query({ name: 'midi' }).then(function (r) {
          if (r && r.state === 'granted') connect();
        }).catch(function () {});
      }
    } catch (e) {}
  }

  return {
    supported: supported, connect: connect, auto: auto,
    on: function (fn) { noteFns.push(fn); },
    onStatus: function (fn) { statusFns.push(fn); },
    status: function () { return status; },
    names: function () { return names.slice(); },
    _emit: emit
  };
})();
