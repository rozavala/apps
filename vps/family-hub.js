/* ================================================================
   THE HUB'S FAMILY PHOTO — apps.rozavala.com (vps/family-hub.js)

   One wide photo of the whole family over the hub (familia.html), chosen
   by an admin. Its caption and its vertical focus are settings like the
   others (_config.json, vps/family-site.js); the picture itself is here:

     DATA_DIR/_hub/photo.<jpg|png|webp>       the photo shown
     DATA_DIR/_hub/photo.prev.<jpg|png|webp>  the one before it (a replaced
                                              or removed photo), one only
     DATA_DIR/_hub/photo.json                 { ext, etag, size, at }

   Routes (under /api/family/hub/, every request already carries a valid
   Cloudflare Access login, see vps/family-site.js):
     GET|HEAD /photo   the photo, for anyone signed in: private cache, an
                       ETag, 304 on If-None-Match; 404 when there is none
     PUT      /photo   admins: the picture's bytes (JPEG, PNG or WebP, up to
                       10 MB; the type is read from the bytes, never from
                       the request), written to a temporary file and renamed
                       into place; the old photo becomes photo.prev.<ext>
     DELETE   /photo   admins: back to no photo (kept as photo.prev.<ext>)
   ================================================================ */
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { sniffImage } = require('./album-cover.js');

const MAX_PHOTO = 10 * 1024 * 1024;
const TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const EXT_TYPE = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
// what a browser may say it is sending; what it is comes from the bytes
const UPLOAD_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/octet-stream'];
const ETAG = /^[a-f0-9]{32}$/;

/**
 * opts: { dataDir, send, log }
 * Returns { photoUrl(), handle(req, res, rest, me) }; rest is the path after /api/family/hub/.
 */
function create(opts) {
  const dir = path.join(opts.dataDir, '_hub');
  const metaFile = path.join(dir, 'photo.json');
  const send = opts.send;
  const log = opts.log || (() => {});

  function rm(f) { try { fs.unlinkSync(f); } catch {} }
  function fileOf(ext) { return path.join(dir, 'photo.' + ext); }
  function prevOf(ext) { return path.join(dir, 'photo.prev.' + ext); }

  // The photo shown now: { ext, etag, size, at, file }, or null.
  function info() {
    let m;
    try { m = JSON.parse(fs.readFileSync(metaFile, 'utf8')); } catch { return null; }
    if (!m || typeof m !== 'object' || !EXT_TYPE[m.ext] || typeof m.etag !== 'string' || !ETAG.test(m.etag)) return null;
    const file = fileOf(m.ext);
    let st;
    try { st = fs.statSync(file); } catch { return null; }
    if (!st.isFile()) return null;
    return { ext: m.ext, etag: m.etag, size: st.size, at: typeof m.at === 'string' ? m.at : '', file };
  }
  // The address the hub loads it from; the version changes with the photo, so a
  // browser's copy of the old one is never shown for the new.
  function photoUrl() {
    const i = info();
    return i ? '/api/family/hub/photo?v=' + i.etag.slice(0, 12) : null;
  }

  // Keeps `ext`'s current file as the one before (only one is kept).
  function keepAsPrevious(cur) {
    for (const e of Object.keys(EXT_TYPE)) rm(prevOf(e));
    fs.renameSync(cur.file, prevOf(cur.ext));
  }

  function writeMeta(m) {
    const tmp = metaFile + '.' + process.pid + '.part';
    fs.writeFileSync(tmp, JSON.stringify(m, null, 2));
    fs.renameSync(tmp, metaFile);
  }

  // The upload: read whole (10 MB at most), its type from its first bytes.
  function readPhoto(req) {
    return new Promise((resolve) => {
      const type = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
      if (!UPLOAD_TYPES.includes(type)) { req.resume(); return resolve({ error: 415 }); }
      if (Number(req.headers['content-length'] || 0) > MAX_PHOTO) { req.resume(); return resolve({ error: 413 }); }
      const chunks = []; let n = 0, over = false;
      req.on('data', (c) => { if (over) return; n += c.length; if (n > MAX_PHOTO) { over = true; chunks.length = 0; return; } chunks.push(c); });
      req.on('end', () => {
        if (over) return resolve({ error: 413 });
        const buf = Buffer.concat(chunks);
        const sniffed = buf.length ? sniffImage(buf) : null;
        if (!sniffed || !TYPES[sniffed]) return resolve({ error: 415 });
        resolve({ buf, ext: TYPES[sniffed] });
      });
      req.on('error', () => resolve({ error: 400 }));
    });
  }

  function serve(req, res) {
    const i = info();
    if (!i) return send(res, 404, { error: 'no photo' });
    const tag = '"' + i.etag + '"';
    res.setHeader('ETag', tag);
    // signed-in people only: never a shared cache (Cloudflare's included)
    res.setHeader('Cache-Control', 'private, max-age=86400');
    const inm = String(req.headers['if-none-match'] || '');
    if (inm && inm.split(',').some(t => { t = t.trim(); return t === '*' || t.replace(/^W\//, '') === tag; })) {
      res.statusCode = 304;
      return res.end();
    }
    res.statusCode = 200;
    res.setHeader('Content-Type', EXT_TYPE[i.ext]);
    res.setHeader('Content-Security-Policy', "sandbox; default-src 'none'");
    res.setHeader('Content-Disposition', 'inline');
    res.setHeader('Content-Length', i.size);
    if (req.method === 'HEAD') return res.end();
    const s = fs.createReadStream(i.file);
    s.on('error', () => { try { res.destroy(); } catch {} });
    s.pipe(res);
  }

  async function handle(req, res, rest, me) {
    const method = req.method;
    if (rest.length !== 1 || rest[0] !== 'photo') { if (method !== 'GET' && method !== 'HEAD') req.resume(); return send(res, 404, { error: 'not found' }); }
    if (method === 'GET' || method === 'HEAD') return serve(req, res);
    if (method !== 'PUT' && method !== 'DELETE') { req.resume(); res.setHeader('Allow', 'GET, HEAD, PUT, DELETE'); return send(res, 405, { error: 'method not allowed' }); }
    if (!me.isAdmin) { req.resume(); return send(res, 403, { error: 'only an admin can change the family photo' }); }

    if (method === 'DELETE') {
      const cur = info();
      if (cur) keepAsPrevious(cur);
      rm(metaFile);
      if (cur) log('[family] the hub photo removed by ' + me.id);
      return send(res, 200, { photo: null });
    }

    const r = await readPhoto(req);
    if (r.error) return send(res, r.error, { error: r.error === 413 ? 'the photo is at most 10 MB' : r.error === 415 ? 'the photo is a JPEG, PNG or WebP picture' : 'the upload did not finish' });
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    // From here on, synchronous: the new file whole on disk first, then renamed into place.
    const tmp = path.join(dir, 'photo.' + r.ext + '.' + process.pid + '.part');
    fs.writeFileSync(tmp, r.buf);
    const cur = info();
    if (cur) keepAsPrevious(cur);
    // a stray photo of another type (no record of it) never lingers next to the new one
    for (const e of Object.keys(EXT_TYPE)) if (e !== r.ext) rm(fileOf(e));
    fs.renameSync(tmp, fileOf(r.ext));
    const etag = crypto.createHash('sha256').update(r.buf).digest('hex').slice(0, 32);
    writeMeta({ ext: r.ext, etag, size: r.buf.length, at: new Date().toISOString() });
    log('[family] the hub photo changed by ' + me.id);
    return send(res, 200, { photo: photoUrl() });
  }

  return { photoUrl, handle, info };
}

module.exports = { create, MAX_PHOTO };
