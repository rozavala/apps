/* ================================================================
   A Google Photos album's cover picture and title, fetched on the
   server (vps/album-cover.js; Álbumes on the family site, see
   vps/family-albums.js)

   What is sent to Google: one anonymous GET of the album's share page
   (the link the family pasted), and one GET of the picture its
   og:image names. No cookies, no account, no API key; the request says
   nothing about who asked. It is what any link preview does (a chat app
   showing a pasted link), and the share link is already public to
   anyone who has it.

   The rules (each checked on every hop):
     - https only, no user name or port in the address;
     - the page only from photos.google.com or photos.app.goo.gl, and its
       redirects (at most 3) only to those two: a sign-in page
       (accounts.google.com) means the album is private;
     - the picture only from googleusercontent.com hosts, redirects (at
       most 3) likewise;
     - a deadline for each fetch; the page is read up to 4 MB (a real
       share page is about 1.3 MB and its og: tags sit near the end of
       it, past 1.1 MB), the picture up to 2 MB and refused past it;
     - the picture must say image/jpeg, image/png or image/webp, and its
       first bytes must be that;
     - no cookie is sent and none is kept; no connection is reused.
   The picture is asked for at about 800×600 (Google's "=w800-h600-p"
   size suffix) when its address has one.

   create({ transport? }) gives fetchAlbum(url) ->
     { title, date, image: { buf, type, ext } | null, finalUrl, reason }
   where reason says why there is no image (private, not-found, host,
   redirects, status, network, timeout, not-html, no-image, image-host,
   image-type, image-size, image-status). It never throws.
   `transport` is the one thing that touches the network (tests give one
   that talks to a stub on 127.0.0.1).
   ================================================================ */
'use strict';

const https = require('https');

const PAGE_HOSTS = new Set(['photos.google.com', 'photos.app.goo.gl']);
const LOGIN_HOSTS = new Set(['accounts.google.com']);
const TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const DEFAULTS = { timeout: 8000, maxPage: 4 * 1024 * 1024, maxImage: 2 * 1024 * 1024, maxRedirects: 3 };
const UA = 'Mozilla/5.0 (compatible; album-cover-preview/1.0)';
const SIZE = 'w800-h600-p';

function pageHostOk(h) { return PAGE_HOSTS.has(h); }
function imageHostOk(h) { return h === 'googleusercontent.com' || h.endsWith('.googleusercontent.com'); }

// An address we may fetch: https, an allowed host, no user name or port.
function safeUrl(s, hostOk) {
  let u;
  try { u = new URL(s); } catch { return null; }
  if (u.protocol !== 'https:' || u.username || u.password || u.port) return null;
  if (!hostOk(u.hostname.toLowerCase())) return null;
  u.hash = '';
  return u;
}

// What a picture's first bytes say it is (or null)
function sniffImage(buf) {
  if (!buf || buf.length < 12) return null;
  if (buf[0] === 0xFF && buf[1] === 0xD8 && buf[2] === 0xFF) return 'image/jpeg';
  if (buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]))) return 'image/png';
  if (buf.slice(0, 4).toString('latin1') === 'RIFF' && buf.slice(8, 12).toString('latin1') === 'WEBP') return 'image/webp';
  return null;
}

// ---------------------------------------------------------------
// The page's meta tags
// ---------------------------------------------------------------
const NAMED = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', hellip: '…', ndash: '–', mdash: '—', laquo: '«', raquo: '»',
  lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', middot: '·', bull: '•', copy: '©', iexcl: '¡', iquest: '¿',
  aacute: 'á', eacute: 'é', iacute: 'í', oacute: 'ó', uacute: 'ú', Aacute: 'Á', Eacute: 'É', Iacute: 'Í', Oacute: 'Ó', Uacute: 'Ú',
  ntilde: 'ñ', Ntilde: 'Ñ', uuml: 'ü', Uuml: 'Ü', agrave: 'à', egrave: 'è', ccedil: 'ç', ouml: 'ö', auml: 'ä'
};
function decodeEntities(s) {
  return String(s).replace(/&(#x[0-9a-f]{1,6}|#[0-9]{1,7}|[a-z][a-z0-9]{1,10});/gi, (all, e) => {
    if (e[0] === '#') {
      const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return n > 0 && n <= 0x10FFFF && !(n >= 0xD800 && n <= 0xDFFF) ? String.fromCodePoint(n) : all;
    }
    return Object.prototype.hasOwnProperty.call(NAMED, e) ? NAMED[e] : all;
  });
}
function attrs(tag) {
  const out = {};
  const re = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;
  let m;
  while ((m = re.exec(tag))) {
    const k = m[1].toLowerCase();
    if (!(k in out)) out[k] = m[2] !== undefined ? m[2] : m[3] !== undefined ? m[3] : m[4];
  }
  return out;
}
/** og:image and og:title from a page's HTML (entities decoded); null for what is not there.
    Google's og:title is "<album> · <its dates> 📸" ("Navidad · martes, 24 dic 2019 📸",
    "Paseo · 14 – 15 de dic de 2019 📸", "Trip · Tuesday, Dec 24, 2019 📸"): the dates are
    taken off the title and given as `date` ('YYYY-MM-DD', 'YYYY-MM', 'YYYY' or null). */
function parseMeta(html) {
  let image = null, title = null;
  const re = /<meta\b[^>]*>/gi;
  let m;
  while ((m = re.exec(html))) {
    const a = attrs(m[0]);
    const k = String(a.property || a.name || '').toLowerCase();
    const v = a.content;
    if (v === undefined) continue;
    if (!image && (k === 'og:image' || k === 'og:image:secure_url' || k === 'og:image:url')) image = decodeEntities(v).trim();
    else if (!title && k === 'og:title') title = decodeEntities(v);
    if (image && title) break;
  }
  const t = title === null ? null : splitTitle(title);
  return { image: image || null, title: t ? t.title : null, date: t ? t.date : null };
}
function cleanTitle(t) {
  return String(t).replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, ' ').replace(/\s+/g, ' ').trim()
    .replace(/\s*[-–—·|]\s*Google\s+(Photos|Fotos)$/i, '').trim().slice(0, 100);
}
// "<album> · <dates> 📸" -> { title, date }; anything else stays the title, with no date.
function splitTitle(raw) {
  const t = String(raw).replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, ' ').replace(/\s+/g, ' ').trim();
  const i = t.lastIndexOf(' · ');
  if (i > 0) {
    const tail = t.slice(i + 3);
    const date = googleDate(tail);
    if (date && /^[^·]*\b(1[89]|20)\d\d\b[^·]*$/.test(tail)) return { title: cleanTitle(t.slice(0, i)), date };
  }
  return { title: cleanTitle(t.replace(/\s*\u{1F4F8}\s*$/u, '')), date: null };
}
const MONTHS = { ene: 1, jan: 1, feb: 2, mar: 3, abr: 4, apr: 4, may: 5, jun: 6, jul: 7, ago: 8, aug: 8,
  sep: 9, set: 9, oct: 10, nov: 11, dic: 12, dec: 12 };
/** The first date in Google's date text ("martes, 24 dic 2019", "17 – 20 de nov de 2017",
    "Dec 30, 2019 – Jan 2, 2020", "2019"): 'YYYY-MM-DD', 'YYYY-MM', 'YYYY' or null. */
function googleDate(s) {
  const txt = String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const y = /\b((?:1[89]|20)\d\d)\b/.exec(txt);
  if (!y) return null;
  // whole month words only, so "martes" is not March
  const mm = /\b(ene|jan|feb|mar|abr|apr|may|jun|jul|ago|aug|sep|set|oct|nov|dic|dec)(?:ero|uary|rero|ruary|zo|ch|il|o|io|e|y|osto|ust|t|tiembre|tember|iembre|ubre|ober|ember)?\b\.?/.exec(txt);
  if (!mm) return y[1];
  const before = txt.slice(0, mm.index).match(/\b\d{1,2}\b/g);
  const after = /^\s*(\d{1,2})\b/.exec(txt.slice(mm.index + mm[0].length).replace(/^\s*de\s+/, ' '));
  let d = before ? Number(before[0]) : after ? Number(after[1]) : null;
  const mo = MONTHS[mm[1]];
  const pad = (n) => String(n).padStart(2, '0');
  if (d && (d < 1 || d > new Date(Date.UTC(Number(y[1]), mo, 0)).getUTCDate())) d = null;
  return y[1] + '-' + pad(mo) + (d ? '-' + pad(d) : '');
}

// Ask Google for about 800×600 when the address ends in a size suffix ("=w1200-h630-p-k-no-nu"),
// or is a bare googleusercontent picture with no suffix and no query.
function sizedImageUrl(s) {
  let u;
  try { u = new URL(s); } catch { return s; }
  const m = /^(.*\/[^/=]+)=([A-Za-z0-9-]+)$/.exec(u.pathname);
  if (m && /(^|-)[wsh]\d+(-|$)/.test(m[2])) { u.pathname = m[1] + '=' + SIZE; return u.href; }
  if (!m && !u.search && !u.pathname.includes('=') && /^lh\d+\.googleusercontent\.com$/.test(u.hostname)) { u.pathname += '=' + SIZE; return u.href; }
  return s;
}

// ---------------------------------------------------------------
// The network
// ---------------------------------------------------------------
// One GET over https: no cookies, no shared connections, no redirects followed (the caller checks each hop).
function httpsTransport(url, o) {
  return new Promise((resolve, reject) => {
    const req = https.request(url, { method: 'GET', headers: o.headers, agent: false, timeout: o.timeout }, (res) => {
      resolve({ status: res.statusCode, headers: res.headers, body: res });
    });
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.on('error', reject);
    req.end();
  });
}

function drain(body) { try { if (body && body.destroy) body.destroy(); } catch {} }

// Read a body: up to `max` bytes; past it, stop (`truncate`) or fail.
function readBody(body, max, truncate, ms) {
  return new Promise((resolve) => {
    const chunks = [];
    let n = 0, done = false;
    const finish = (r) => { if (done) return; done = true; clearTimeout(timer); resolve(r); };
    const timer = setTimeout(() => { drain(body); finish({ error: 'timeout' }); }, ms);
    body.on('data', (c) => {
      if (done) return;
      if (n + c.length > max) {
        if (truncate) chunks.push(c.slice(0, max - n));
        n = max;
        drain(body);
        return finish(truncate ? { buf: Buffer.concat(chunks) } : { error: 'too-big' });
      }
      n += c.length;
      chunks.push(c);
    });
    body.on('end', () => finish({ buf: Buffer.concat(chunks) }));
    body.on('error', () => finish({ error: 'network' }));
    body.on('close', () => finish({ error: 'network' }));   // closed before its end
  });
}

// A response, or 'timeout' after `ms` (a late response is closed).
function within(p, ms) {
  return new Promise((resolve, reject) => {
    let late = false;
    const timer = setTimeout(() => { late = true; reject(new Error('timeout')); }, ms);
    p.then((r) => { clearTimeout(timer); if (late) drain(r && r.body); else resolve(r); },
      (e) => { clearTimeout(timer); if (!late) reject(e); });
  });
}

function create(o = {}) {
  const opt = Object.assign({}, DEFAULTS, o);
  const transport = o.transport || httpsTransport;

  // GET with redirects checked hop by hop. Gives { status, headers, buf, url } or { error }.
  async function get(start, hostOk, max, truncate, accept) {
    const deadline = Date.now() + opt.timeout;
    let cur = start;
    for (let hop = 0; ; hop++) {
      const u = safeUrl(cur, hostOk);
      if (!u) {
        let h = '';
        try { h = new URL(cur).hostname.toLowerCase(); } catch {}
        return { error: hop > 0 && LOGIN_HOSTS.has(h) ? 'private' : 'host' };
      }
      const left = deadline - Date.now();
      if (left <= 0) return { error: 'timeout' };
      let r;
      try { r = await within(transport(u.href, { headers: { 'User-Agent': UA, Accept: accept, 'Accept-Language': 'es-CL,es;q=0.9,en;q=0.6' }, timeout: left }), left); }
      catch (e) { return { error: /timeout/i.test(String(e && e.message)) ? 'timeout' : 'network' }; }
      if ([301, 302, 303, 307, 308].includes(r.status)) {
        drain(r.body);
        const loc = r.headers && r.headers.location;
        if (!loc) return { error: 'status' };
        if (hop >= opt.maxRedirects) return { error: 'redirects' };
        try { cur = new URL(String(loc), u).href; } catch { return { error: 'host' }; }
        continue;
      }
      if (r.status !== 200) { drain(r.body); return { error: r.status === 404 || r.status === 410 ? 'not-found' : 'status', status: r.status }; }
      const len = Number(r.headers && r.headers['content-length']);
      if (!truncate && len > max) { drain(r.body); return { error: 'too-big' }; }
      const b = await readBody(r.body, max, truncate, Math.max(1, deadline - Date.now()));
      if (b.error) return { error: b.error };
      return { status: 200, headers: r.headers || {}, buf: b.buf, url: u.href };
    }
  }

  async function image(src) {
    const r = await get(src, imageHostOk, opt.maxImage, false, 'image/webp,image/jpeg,image/png');
    if (r.error) return { error: r.error === 'host' ? 'image-host' : r.error === 'too-big' ? 'image-size' : r.error === 'not-found' || r.error === 'status' ? 'image-status' : r.error };
    const ct = String(r.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
    if (!TYPES[ct]) return { error: 'image-type' };
    if (!r.buf.length || sniffImage(r.buf) !== ct) return { error: 'image-type' };
    return { image: { buf: r.buf, type: ct, ext: TYPES[ct] } };
  }

  /** The album's title and cover picture. Never throws. */
  async function fetchAlbum(url) {
    try {
      const page = await get(url, pageHostOk, opt.maxPage, true, 'text/html');
      if (page.error) return { title: null, image: null, finalUrl: null, reason: page.error };
      const ct = String(page.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
      if (ct && ct !== 'text/html' && ct !== 'application/xhtml+xml') return { title: null, image: null, finalUrl: page.url, reason: 'not-html' };
      const meta = parseMeta(page.buf.toString('utf8'));
      const out = { title: meta.title || null, date: meta.date || null, image: null, finalUrl: page.url, reason: null };
      if (!meta.image) { out.reason = 'no-image'; return out; }
      let src;
      try { src = new URL(meta.image, page.url).href; } catch { out.reason = 'image-host'; return out; }
      if (!safeUrl(src, imageHostOk)) { out.reason = 'image-host'; return out; }
      const sized = sizedImageUrl(src);
      let img = await image(sized);
      // the size suffix refused: the address as the page gave it
      if (img.error === 'image-status' && sized !== src) img = await image(src);
      if (img.error) { out.reason = img.error; return out; }
      out.image = img.image;
      return out;
    } catch (e) {
      return { title: null, image: null, finalUrl: null, reason: 'network' };
    }
  }

  return { fetchAlbum };
}

module.exports = { create, parseMeta, googleDate, decodeEntities, sizedImageUrl, sniffImage, safeUrl, pageHostOk, imageHostOk, httpsTransport, TYPES, DEFAULTS };
