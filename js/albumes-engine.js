/* ================================================================
   ÁLBUMES — the rules shared by the page and the server
   (js/albumes-engine.js; the family site's photo albums, see
   vps/family-albums.js)

     normalizeUrl(text)   a Google Photos share link, cleaned: only
                          https://photos.google.com/share/<id>?key=<key>,
                          https://photos.app.goo.gl/<code> and (with a
                          warning: it may be private to its owner)
                          https://photos.google.com/album/<id>. Every
                          query parameter but `key` goes (links that came
                          by email carry personal tracking ones like
                          obfsgid= and email=), and so do /u/<n>/ and a
                          photo inside the album. Gives { url, kind, id,
                          key, warn } or { error }.
     checkDate(s, maxYear) 'YYYY', 'YYYY-MM' or 'YYYY-MM-DD' (a real day)
     dateLabel(d, lang)   "25 dic 2022" / "diciembre de 2022" / "2022"
     sortAlbums(list)     newest first (an album with only a year after
                          the ones with a month or day in that year)
     pickMemory(albums, today)   the hub's "Recuerdos" card: an album from
                          around this date in a past year, else the album
                          of the day (the same all day)
     fold(s)              lower case without accents, for search
   Nothing here touches the network.
   ================================================================ */
(function (root) {
  'use strict';

  var ID_RE = /^[A-Za-z0-9_-]{8,200}$/;
  var KEY_RE = /^[A-Za-z0-9_-]{8,200}$/;
  var CODE_RE = /^[A-Za-z0-9_-]{4,64}$/;
  var SHORT_HOST = 'photos.app.goo.gl';
  var PHOTOS_HOST = 'photos.google.com';

  function fold(s) {
    return String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  }

  // ---------------------------------------------------------------
  // Links
  // ---------------------------------------------------------------
  // A link pasted with words around it ("Mira el álbum: https://…") gives its link.
  function pickLink(s) {
    if (!/\s/.test(s)) return s;
    var parts = s.split(/\s+/);
    for (var i = 0; i < parts.length; i++) {
      if (/^(https?:\/\/|photos\.(app\.goo\.gl|google\.com)\/)/i.test(parts[i])) return parts[i];
    }
    return s;
  }
  /**
   * @returns {{ url: string, kind: 'share'|'short'|'album', id: string, key: string, warn: string|null } | { error: string }}
   *   key: the album's identity for duplicates ('share:<id>', 'short:<code>', 'album:<id>').
   *   error: empty | not-url | scheme | userinfo | port | host | path | key
   */
  function normalizeUrl(input) {
    var s = String(input == null ? '' : input).trim();
    if (!s) return { error: 'empty' };
    if (s.length > 2000) return { error: 'not-url' };
    s = pickLink(s).replace(/^[(\[<"'«“]+/, '').replace(/[)\]>.,;:"'»”!?]+$/, '');
    if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) {
      if (/^(photos\.app\.goo\.gl|photos\.google\.com)(\/|$)/i.test(s)) s = 'https://' + s;
      else return { error: 'not-url' };
    }
    var u;
    try { u = new URL(s); } catch (e) { return { error: 'not-url' }; }
    if (u.protocol !== 'https:') return { error: 'scheme' };
    if (u.username || u.password) return { error: 'userinfo' };
    if (u.port) return { error: 'port' };
    var host = u.hostname.toLowerCase();
    var segs = u.pathname.split('/').filter(function (x) { return x !== ''; });
    if (host === SHORT_HOST) {
      if (segs.length !== 1 || !CODE_RE.test(segs[0])) return { error: 'path' };
      return { url: 'https://' + SHORT_HOST + '/' + segs[0], kind: 'short', id: segs[0], key: 'short:' + segs[0], warn: null };
    }
    if (host !== PHOTOS_HOST) return { error: 'host' };
    // a second Google account in the browser adds /u/1/
    if (segs[0] === 'u' && /^\d{1,2}$/.test(segs[1] || '')) segs = segs.slice(2);
    if (segs[0] === 'share' && ID_RE.test(segs[1] || '')) {
      // a link to one photo of the album (/share/<id>/photo/<photo id>) is the album
      var key = u.searchParams.get('key') || '';
      if (!KEY_RE.test(key)) return { error: 'key' };
      return { url: 'https://' + PHOTOS_HOST + '/share/' + segs[1] + '?key=' + key, kind: 'share', id: segs[1], key: 'share:' + segs[1], warn: null };
    }
    if (segs[0] === 'album' && ID_RE.test(segs[1] || '')) {
      return { url: 'https://' + PHOTOS_HOST + '/album/' + segs[1], kind: 'album', id: segs[1], key: 'album:' + segs[1], warn: 'private' };
    }
    return { error: 'path' };
  }
  // The share id a short link leads to (its last redirect), for duplicates: 'share:<id>' or null.
  function aliasOf(finalUrl) {
    var r = normalizeUrl(finalUrl);
    return r.error || r.kind !== 'share' ? null : r.key;
  }

  // ---------------------------------------------------------------
  // Dates: a day, a month or a year
  // ---------------------------------------------------------------
  var DATE_RE = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/;
  var MIN_YEAR = 1850;
  function checkDate(s, maxYear) {
    var m = DATE_RE.exec(String(s == null ? '' : s).trim());
    if (!m) return null;
    var y = +m[1];
    if (y < MIN_YEAR || y > maxYear) return null;
    if (!m[2]) return m[1];
    var mo = +m[2];
    if (mo < 1 || mo > 12) return null;
    if (!m[3]) return m[1] + '-' + m[2];
    var d = +m[3];
    var t = new Date(Date.UTC(y, mo - 1, d));
    if (t.getUTCMonth() !== mo - 1 || t.getUTCDate() !== d) return null;
    return m[1] + '-' + m[2] + '-' + m[3];
  }
  function dateParts(s) {
    var m = DATE_RE.exec(String(s || ''));
    return m ? { y: +m[1], m: m[2] ? +m[2] : 0, d: m[3] ? +m[3] : 0 } : null;
  }
  var MONTHS = {
    es: ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'],
    en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
  };
  var SHORT = {
    es: ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'],
    en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  };
  function dateLabel(s, lang) {
    var p = dateParts(s);
    if (!p) return '';
    var en = lang === 'en';
    if (p.d) return en ? SHORT.en[p.m - 1] + ' ' + p.d + ', ' + p.y : p.d + ' ' + SHORT.es[p.m - 1] + ' ' + p.y;
    if (p.m) return en ? MONTHS.en[p.m - 1] + ' ' + p.y : MONTHS.es[p.m - 1] + ' de ' + p.y;
    return String(p.y);
  }
  function yearOf(s) { var p = dateParts(s); return p ? p.y : null; }

  // Newest first; the same date: the one added last first.
  function sortAlbums(list) {
    return list.slice().sort(function (a, b) {
      var x = a.date || '', y = b.date || '';
      if (x !== y) {
        var ya = yearOf(x) || 0, yb = yearOf(y) || 0;
        if (ya !== yb) return yb - ya;
        return x < y ? 1 : -1;
      }
      var p = a.addedAt || '', q = b.addedAt || '';
      return p === q ? (a.id < b.id ? -1 : 1) : (p < q ? 1 : -1);
    });
  }

  // ---------------------------------------------------------------
  // The hub's "Recuerdos"
  // ---------------------------------------------------------------
  function dayNum(y, m, d) { return Math.round(Date.UTC(y, m - 1, d) / 864e5); }
  // the place of a month and day in a (leap) year, so 29 Feb has one too
  function ordinal(m, d) { return dayNum(2000, m, d) - dayNum(2000, 1, 1); }
  function ofTheDay(ids, n) {
    if (!ids.length) return null;
    var list = ids.slice().sort();
    return list[((n % list.length) + list.length) % list.length];
  }
  /**
   * albums: [{ id, date }]; today 'YYYY-MM-DD'.
   * An album from a past year whose day is at most `win` days from today's (by distance,
   * across New Year too), then one of this month (month only); among equals, one per day.
   * None: the album of the day. Gives { id, mode: 'ago'|'day', years } or null.
   */
  function pickMemory(albums, today, win) {
    if (!albums || !albums.length) return null;
    var t = dateParts(today);
    if (!t || !t.d) return null;
    win = win === undefined ? 7 : win;
    var tn = dayNum(t.y, t.m, t.d), to = ordinal(t.m, t.d);
    var best = null, ties = [];
    albums.forEach(function (a) {
      var p = dateParts(a.date);
      if (!p || p.y >= t.y || !p.m) return;
      var score;
      if (p.d) {
        var diff = Math.abs(ordinal(p.m, p.d) - to);
        diff = Math.min(diff, 366 - diff);
        if (diff > win) return;
        score = diff;
      } else if (p.m === t.m) score = win + 1;
      else return;
      if (best === null || score < best) { best = score; ties = [a]; } else if (score === best) ties.push(a);
    });
    if (ties.length) {
      var id = ofTheDay(ties.map(function (a) { return a.id; }), tn);
      var a = ties.filter(function (x) { return x.id === id; })[0];
      return { id: id, mode: 'ago', years: t.y - yearOf(a.date) };
    }
    var any = ofTheDay(albums.map(function (a) { return a.id; }), tn);
    var b = albums.filter(function (x) { return x.id === any; })[0];
    var yb = yearOf(b.date);
    return { id: any, mode: 'day', years: yb && yb < t.y ? t.y - yb : 0 };
  }

  // Occasion tags offered when adding an album (any other lower-case word is fine too)
  var TAGS = ['navidad', 'año nuevo', 'verano', 'cumpleaños', 'bautizo', 'primera comunión', 'matrimonio', 'aniversario', 'viaje', 'paseo', 'fiestas patrias', 'graduación'];

  var api = {
    normalizeUrl: normalizeUrl, aliasOf: aliasOf, checkDate: checkDate, dateParts: dateParts, dateLabel: dateLabel, yearOf: yearOf,
    sortAlbums: sortAlbums, pickMemory: pickMemory, ofTheDay: ofTheDay, fold: fold, TAGS: TAGS, MIN_YEAR: MIN_YEAR
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.AlbumesEngine = api;
})(typeof window !== 'undefined' ? window : this);
