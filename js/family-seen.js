/* ================================================================
   FAMILY-SEEN — the family site's small beacon for Actividad (js/family-seen.js)

   On apps.rozavala.com the server records which pages a signed-in person
   opens (vps/family-activity.js). A few things happen inside a page
   without asking the server, so the page says them itself with a
   same-origin POST to /api/family/seen:
     - an album opened in Google Photos, a Navidad tab, a person in the
       tree: zsSeen(app, kind, id), or a [data-seen="app:kind:id"] link;
     - the page used again after a while (a tap, a key or a scroll, at
       most every 5 minutes): "alive", so a long visit counts its time;
     - the page hidden or left: "end".
   Only the app, a fixed kind and an id go out: nothing typed, no
   identifiers of the device, nothing to a third party. Off the family
   site (the household's tree, GitHub Pages) it does nothing at all.
   The page names itself: <script src="js/family-seen.js" data-app="navidad">.
   ================================================================ */
(function() {
  'use strict';
  window.zsSeen = function() {};
  if (typeof zsFamilySite !== 'function' || !zsFamilySite()) return;

  var me = document.currentScript;
  var APP = (me && me.getAttribute('data-app')) || 'hub';
  var ALIVE_MS = 5 * 60 * 1000, SAME_MS = 60 * 1000;
  var last = {}, lastAlive = Date.now(), lastEnd = 0;

  function post(o) {
    try {
      fetch('/api/family/seen', {
        method: 'POST', credentials: 'same-origin', keepalive: true,
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(o)
      }).catch(function() {});
    } catch (e) {}
  }
  // the same thing twice within a minute is one
  function seen(app, kind, id) {
    if (!app || !kind) return;
    var key = app + ':' + kind + ':' + (id || ''), now = Date.now();
    if (last[key] && now - last[key] < SAME_MS) return;
    last[key] = now;
    lastAlive = now;
    var o = { a: app, k: kind };
    if (id) o.i = String(id);
    post(o);
  }
  window.zsSeen = seen;

  document.addEventListener('click', function(ev) {
    var el = ev.target && ev.target.closest ? ev.target.closest('[data-seen]') : null;
    if (!el) return;
    var p = String(el.getAttribute('data-seen') || '').split(':');
    if (p.length === 3) seen(p[0], p[1], p[2]);
  }, true);

  function used() {
    var now = Date.now();
    if (document.visibilityState === 'hidden' || now - lastAlive < ALIVE_MS) return;
    lastAlive = now;
    post({ a: APP, k: 'alive' });
  }
  ['pointerdown', 'keydown'].forEach(function(t) { document.addEventListener(t, used, true); });
  window.addEventListener('scroll', used, { passive: true });

  function left() {
    var now = Date.now();
    if (now - lastEnd < 30000) return;
    lastEnd = now;
    post({ a: APP, k: 'end' });
  }
  document.addEventListener('visibilitychange', function() {
    if (document.visibilityState === 'hidden') left();
    else used();
  });
  window.addEventListener('pagehide', left);
})();
