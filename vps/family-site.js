/* ================================================================
   THE EXTENDED-FAMILY SITE — apps.rozavala.com (vps/family-site.js)

   The same server code as the household sync server, run a second time
   with ZS_SITE=family (port 3360, its own DATA_DIR) behind a Cloudflare
   Tunnel and Cloudflare Access (Google login). Grandparents, aunts,
   uncles and cousins sign in with their own Google account and share
   one space: a family tree of their own (not the household's), and a
   hub page with the apps an admin turned on. See vps/FAMILY_SITE.md.

   Security model
     - Every request, static files included, must carry a valid Cloudflare
       Access JWT (vps/cf-access.js). Anything else gets a 403, before
       any routing. The person is the verified email, never a header.
     - Only what the family site needs is here: sync (/api/kids…), the
       tree's photos and voice notes (/api/files/arbol/…), /api/ping,
       /api/me and /api/family/…. Nothing else of the household server
       (media, photo reading, diag, calendars, scores, market, /private,
       profiles) exists in this mode.
     - Writes: a person writes only their own bucket (their id), plus the
       shared items of an enabled catalog app (the tree's pieces in
       _household). Deleting the whole tree, changing the settings and
       deleting someone else's photo or recording are for admins
       (FAMILY_ADMINS), and so are the email -> tree person links
       (_links.json): only admins see them, each person gets only their own. Reads are open to everyone signed in (shared stats).
     - Static files: an exact list, worked out at start from the hub page
       and the catalog pages' own <script>/<link> tags (js/, css/, icons/
       only). No directory listings, no dotfiles, nothing from vps/ or
       any data folder; a path is never joined from the request.
     - Listens on 127.0.0.1 only; cloudflared is the way in.
   ================================================================ */
'use strict';

const fs = require('fs');
const path = require('path');
const http = require('http');
const crypto = require('crypto');
const kids = require('./kids-store');
const familyFiles = require('./family-files');
const access = require('./cf-access');

const ROOT = path.join(__dirname, '..');
const HOUSEHOLD_DATA = path.join(__dirname, '..', 'data');
const HUB = 'familia.html';
const MAX_JSON = 5 * 1024 * 1024;
const MAX_ITEMS = 300;          // app items per person
const FILE_ID = /^[a-f0-9]{32}$/;
const LANGS = ['es', 'en', 'both'];

// The apps the family site can offer. An admin turns them on or off (/api/family/config);
// `shared` lists the household items the app may write, `on` is the default.
const CATALOG = [
  {
    id: 'arbol',
    page: 'arbol-familiar.html',
    title: { es: 'Árbol familiar', en: 'Family tree' },
    about: { es: 'Abuelos, bisabuelos y de dónde venimos. Fotos, documentos y voces.', en: 'Grandparents, great-grandparents and where we come from. Photos, records and voices.' },
    shared: [/^family_tree(?:_[1-9]\d{0,2})?$/],   // js/arbol-db.js: the manifest and its pieces
    on: true
  }
];

const DEFAULT_LINKS = [
  {
    title: { es: 'Casas', en: 'Houses' },
    about: { es: 'Las casas de la familia.', en: 'The family houses.' },
    url: 'https://casas.rozavala.com/'
  }
];

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2'
};
const ASSET_RE = /^(?:js|css|icons)\/[A-Za-z0-9_-][A-Za-z0-9._-]*(?:\/[A-Za-z0-9_-][A-Za-z0-9._-]*)*\.(?:js|css|svg|png|webp|woff2)$/;

// ---------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------
function cleanText(v, max) {
  return String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}
function escAttr(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; }
}
function writeJson(file, data) {
  const tmp = file + '.' + process.pid + '.part';
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, file);
}
function send(res, status, body) {
  const s = JSON.stringify(body);
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(s);
}
function readJsonBody(req) {
  return new Promise((resolve) => {
    const type = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
    if (type !== 'application/json') { req.resume(); return resolve({ error: 415 }); }
    if (Number(req.headers['content-length'] || 0) > MAX_JSON) { req.resume(); return resolve({ error: 413 }); }
    const chunks = []; let n = 0, over = false;
    req.on('data', (c) => { if (over) return; n += c.length; if (n > MAX_JSON) { over = true; chunks.length = 0; return; } chunks.push(c); });
    req.on('end', () => {
      if (over) return resolve({ error: 413 });
      try { resolve({ body: JSON.parse(Buffer.concat(chunks).toString('utf8')) }); }
      catch { resolve({ error: 400 }); }
    });
    req.on('error', () => resolve({ error: 400 }));
  });
}
function isPlainObject(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }

// ---------------------------------------------------------------
// People: the account is the verified email
// ---------------------------------------------------------------
function defaultName(email) {
  const first = String(email.split('@')[0] || '').split(/[._+\-0-9]+/).filter(Boolean)[0] || 'Familia';
  return cleanText(first.charAt(0).toUpperCase() + first.slice(1), 40);
}

function peopleStore(dataDir) {
  const file = path.join(dataDir, '_people.json');
  let db = null;
  function load() {
    if (db) return db;
    db = readJson(file, null);
    if (!isPlainObject(db) || !isPlainObject(db.people)) db = { v: 1, people: {} };
    return db;
  }
  function save() { writeJson(file, db); }
  function ids() { const s = new Set(); for (const e in load().people) s.add(db.people[e].id); return s; }
  // The person for a verified email, made on the first visit.
  function touch(email) {
    const d = load();
    let p = d.people[email];
    if (!p) {
      const taken = ids();
      let id;
      do { id = 'p' + crypto.randomBytes(6).toString('hex'); } while (taken.has(id));
      p = d.people[email] = { id, name: defaultName(email), named: false, lang: 'es', createdAt: new Date().toISOString() };
      save();
    }
    return p;
  }
  function update(email, patch) {
    const p = touch(email);
    if (patch.name !== undefined) { p.name = patch.name; p.named = true; }
    if (patch.lang !== undefined) p.lang = patch.lang;
    save();
    return p;
  }
  function all() { const d = load(); return Object.keys(d.people).map(email => Object.assign({ email }, d.people[email])); }
  return { touch, update, all };
}

// ---------------------------------------------------------------
// Settings: which catalog apps are on, and the link cards
// ---------------------------------------------------------------
function cleanLink(l) {
  if (!isPlainObject(l) || typeof l.url !== 'string' || l.url.length > 300) return null;
  let u;
  try { u = new URL(l.url); } catch { return null; }
  if (u.protocol !== 'https:' || u.username || u.password) return null;
  const t = isPlainObject(l.title) ? l.title : {}, a = isPlainObject(l.about) ? l.about : {};
  const es = cleanText(t.es, 40) || cleanText(t.en, 40);
  if (!es) return null;
  return {
    title: { es, en: cleanText(t.en, 40) || es },
    about: { es: cleanText(a.es, 90), en: cleanText(a.en, 90) || cleanText(a.es, 90) },
    url: u.href
  };
}

function configStore(dataDir) {
  const file = path.join(dataDir, '_config.json');
  function get() {
    const c = readJson(file, null);
    const apps = {};
    for (const app of CATALOG) apps[app.id] = isPlainObject(c) && isPlainObject(c.apps) && typeof c.apps[app.id] === 'boolean' ? c.apps[app.id] : app.on;
    const links = isPlainObject(c) && Array.isArray(c.links) ? c.links.map(cleanLink).filter(Boolean) : DEFAULT_LINKS.map(cleanLink);
    return { apps, links };
  }
  // Returns { config } or { error }.
  function put(body) {
    if (!isPlainObject(body)) return { error: 'bad settings' };
    const cur = get();
    if (body.apps !== undefined) {
      if (!isPlainObject(body.apps)) return { error: 'bad apps' };
      for (const app of CATALOG) if (typeof body.apps[app.id] === 'boolean') cur.apps[app.id] = body.apps[app.id];
    }
    if (body.links !== undefined) {
      if (!Array.isArray(body.links) || body.links.length > 8) return { error: 'at most 8 links' };
      const links = body.links.map(cleanLink);
      if (links.some(l => !l)) return { error: 'every link needs a title and an https:// address' };
      cur.links = links;
    }
    writeJson(file, cur);
    return { config: cur };
  }
  function enabled(id) { return !!get().apps[id]; }
  return { get, put, enabled };
}

// Who uploaded each photo or recording, so its uploader (or an admin) may delete it.
function ownersStore(dataDir) {
  const file = path.join(dataDir, '_file_owners.json');
  let db = null;
  function load() { if (!db) { db = readJson(file, {}); if (!isPlainObject(db)) db = {}; } return db; }
  return {
    get: (id) => load()[id] || null,
    set: (id, who) => { load()[id] = who; writeJson(file, db); },
    drop: (id) => { if (load()[id]) { delete db[id]; writeJson(file, db); } }
  };
}

// Admins' links from an email to a person in the tree, made before that
// person ever signs in, so the tree starts from them on their first visit.
// Only admins see the list; a person gets only their own link (treeId in
// /api/me and the page's zs-family meta).
const TREE_ID = /^[A-Za-z0-9_-]{1,40}$/;
const MAX_LINKS = 500;
function linksStore(dataDir) {
  const file = path.join(dataDir, '_links.json');
  let db = null;
  function load() {
    if (db) return db;
    const d = readJson(file, null);
    db = { v: 1, links: {} };
    if (isPlainObject(d) && isPlainObject(d.links)) {
      for (const e of Object.keys(d.links)) {
        const l = d.links[e];
        if (access.normEmail(e) === e && isPlainObject(l) && typeof l.treeId === 'string' && TREE_ID.test(l.treeId)) {
          db.links[e] = { treeId: l.treeId, at: typeof l.at === 'string' ? l.at : '' };
        }
      }
    }
    return db;
  }
  function get(email) { const l = load().links[email]; return l ? l.treeId : null; }
  function all() {
    const d = load();
    return Object.keys(d.links).sort().map(email => ({ email, treeId: d.links[email].treeId, at: d.links[email].at }));
  }
  // Returns { ok } or { error }. A null/'' treeId removes the link.
  function set(rawEmail, treeId) {
    const email = access.normEmail(rawEmail);
    if (!email) return { error: 'that is not an email address' };
    const d = load();
    if (treeId === null || treeId === '') {
      if (d.links[email]) { delete d.links[email]; writeJson(file, d); }
      return { ok: true };
    }
    if (typeof treeId !== 'string' || !TREE_ID.test(treeId)) return { error: 'bad tree person' };
    if (!d.links[email] && Object.keys(d.links).length >= MAX_LINKS) return { error: 'at most ' + MAX_LINKS + ' links' };
    d.links[email] = { treeId, at: new Date().toISOString() };
    writeJson(file, d);
    return { ok: true };
  }
  return { get, all, set };
}

// ---------------------------------------------------------------
// Static files: an exact list
// ---------------------------------------------------------------
// The local js/, css/ and icons/ files a page's own tags load.
function pageAssets(html) {
  const out = new Set();
  const re = /\b(?:src|href)\s*=\s*["']([^"'#]+)["']/gi;
  let m;
  while ((m = re.exec(html))) {
    const ref = m[1].split('?')[0].replace(/^\.\//, '');
    if (ASSET_RE.test(ref) && ref.indexOf('..') === -1) out.add(ref);
  }
  return out;
}

function staticIndex(rootDir) {
  const realRoot = fs.realpathSync(rootDir);
  // url path -> { file, owners: Set('hub' | app id), html }
  const files = new Map();
  function fileIn(rel) {
    const abs = path.join(realRoot, rel);
    try {
      const real = fs.realpathSync(abs);
      if (!real.startsWith(realRoot + path.sep) || !fs.statSync(real).isFile()) return null;
      return real;
    } catch { return null; }
  }
  function add(urlPath, rel, owner, html) {
    const file = fileIn(rel);
    if (!file) return false;
    const e = files.get(urlPath) || { file, owners: new Set(), html: !!html };
    e.owners.add(owner);
    files.set(urlPath, e);
    return true;
  }
  function addPage(rel, owner, urls) {
    const file = fileIn(rel);
    if (!file) { console.warn('[family] page missing: ' + rel); return; }
    for (const u of urls) add(u, rel, owner, true);
    for (const a of pageAssets(fs.readFileSync(file, 'utf8'))) {
      if (!add('/' + a, a, owner, false)) console.warn('[family] ' + rel + ' loads ' + a + ', which is not here (add it to the sparse checkout)');
    }
  }
  addPage(HUB, 'hub', ['/', '/' + HUB]);
  for (const app of CATALOG) addPage(app.page, app.id, ['/' + app.page]);
  return files;
}

// The person and the site flag go into every page, so the scripts know at once
// who is signed in (js/auth.js reads them). The manifest link goes: it points at
// the household's start page.
function injectPage(html, me) {
  const tags = '<meta name="zs-site" content="family"><meta name="zs-family" content="' + escAttr(JSON.stringify(me)) + '">';
  html = html.replace(/<link\b[^>]*\brel=["']manifest["'][^>]*>\s*/i, '');
  const m = /<head\b[^>]*>/i.exec(html);
  return m ? html.slice(0, m.index + m[0].length) + tags + html.slice(m.index + m[0].length) : tags + html;
}

// ---------------------------------------------------------------
// The request handler
// ---------------------------------------------------------------
/**
 * opts: { dataDir, rootDir?, verifier, admins: string[], log? }
 * Returns a plain Node (req, res) handler.
 */
function createHandler(opts) {
  const dataDir = opts.dataDir;
  const rootDir = opts.rootDir || ROOT;
  const verifier = opts.verifier;
  const admins = new Set((opts.admins || []).map(e => String(e).trim().toLowerCase()).filter(Boolean));
  const log = opts.log || ((m) => console.warn(m));
  if (!verifier) throw new Error('a verifier is required');

  if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
  const people = peopleStore(dataDir);
  const config = configStore(dataDir);
  const owners = ownersStore(dataDir);
  const links = linksStore(dataDir);
  const files = staticIndex(rootDir);
  const fileHandlers = familyFiles.handlers(familyFiles.create(dataDir));
  const history = { dir: path.join(dataDir, '.history'), keep: 10 };
  const catalogById = Object.fromEntries(CATALOG.map(a => [a.id, a]));

  function meOf(email) {
    const p = people.touch(email);
    const me = { id: p.id, name: p.name, named: !!p.named, lang: LANGS.includes(p.lang) ? p.lang : 'es', email, isAdmin: admins.has(email) };
    const treeId = links.get(email);
    if (treeId) me.treeId = treeId;
    return me;
  }

  function sharedItemApp(item) {
    for (const app of CATALOG) if (app.shared.some(re => re.test(item))) return app;
    return null;
  }

  function serveStatic(req, res, pathname, me) {
    const e = files.get(pathname);
    // a catalog page or file is there only while one of its owners is on
    const on = e && [...e.owners].some(o => o === 'hub' || config.enabled(o));
    if (!on) return send(res, 404, { error: 'not found' });
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.setHeader('Allow', 'GET, HEAD'); return send(res, 405, { error: 'method not allowed' }); }
    let stat;
    try { stat = fs.statSync(e.file); } catch { return send(res, 404, { error: 'not found' }); }
    res.statusCode = 200;
    res.setHeader('Content-Type', MIME[path.extname(e.file)] || 'application/octet-stream');
    if (e.html) {
      const body = Buffer.from(injectPage(fs.readFileSync(e.file, 'utf8'), { id: me.id, name: me.name, named: me.named, lang: me.lang, isAdmin: me.isAdmin, treeId: me.treeId }), 'utf8');
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Permissions-Policy', 'microphone=(self), camera=(), geolocation=()');
      res.setHeader('Content-Length', body.length);
      return res.end(req.method === 'HEAD' ? undefined : body);
    }
    const lm = stat.mtime.toUTCString();
    res.setHeader('Cache-Control', 'private, no-cache');
    res.setHeader('Last-Modified', lm);
    const ims = req.headers['if-modified-since'];
    if (ims && Date.parse(ims) >= Math.floor(stat.mtimeMs / 1000) * 1000) { res.statusCode = 304; return res.end(); }
    const body = fs.readFileSync(e.file);
    res.setHeader('Content-Length', body.length);
    res.end(req.method === 'HEAD' ? undefined : body);
  }

  async function api(req, res, segs, me) {
    const method = req.method;
    const [, a, b, c, d] = segs;   // segs[0] is 'api'
    const n = segs.length;

    if (a === 'ping' && n === 2 && method === 'GET') return send(res, 200, { status: 'ok', time: new Date().toISOString() });

    if (a === 'me' && n === 2) {
      if (method === 'GET') return send(res, 200, me);
      if (method === 'PUT') {
        const r = await readJsonBody(req);
        if (r.error) return send(res, r.error, { error: 'bad request' });
        if (!isPlainObject(r.body)) return send(res, 400, { error: 'bad request' });
        const patch = {};
        if (r.body.name !== undefined) {
          const name = cleanText(r.body.name, 40);
          if (!name) return send(res, 400, { error: 'a name is needed' });
          patch.name = name;
        }
        if (r.body.lang !== undefined) {
          if (!LANGS.includes(r.body.lang)) return send(res, 400, { error: 'bad language' });
          patch.lang = r.body.lang;
        }
        people.update(me.email, patch);
        return send(res, 200, meOf(me.email));
      }
      return send(res, 405, { error: 'method not allowed' });
    }

    if (a === 'family' && n === 3 && b === 'people' && method === 'GET') {
      const list = people.all().map(p => me.isAdmin
        ? { id: p.id, name: p.name, email: p.email, isAdmin: admins.has(p.email), createdAt: p.createdAt }
        : { id: p.id, name: p.name });
      list.sort((x, y) => x.name.localeCompare(y.name, 'es'));
      return send(res, 200, { people: list });
    }

    // email -> tree person, set by an admin before someone's first visit
    if (a === 'family' && n === 3 && b === 'links') {
      if (method !== 'GET' && method !== 'PUT') return send(res, 405, { error: 'method not allowed' });
      if (!me.isAdmin) return send(res, 403, { error: 'only an admin can see or change the links' });
      if (method === 'PUT') {
        const r = await readJsonBody(req);
        if (r.error) return send(res, r.error, { error: 'bad request' });
        if (!isPlainObject(r.body) || r.body.treeId === undefined) return send(res, 400, { error: 'send { email, treeId } (treeId null removes the link)' });
        const out = links.set(r.body.email, r.body.treeId);
        if (out.error) return send(res, 400, { error: out.error });
        log('[family] a tree link changed by ' + me.id);
      }
      return send(res, 200, { links: links.all() });
    }

    if (a === 'family' && n === 3 && b === 'config') {
      const view = (cfg) => ({
        apps: CATALOG.map(app => ({ id: app.id, page: app.page, title: app.title, about: app.about, enabled: !!cfg.apps[app.id] })),
        links: cfg.links
      });
      if (method === 'GET') return send(res, 200, view(config.get()));
      if (method === 'PUT') {
        if (!me.isAdmin) return send(res, 403, { error: 'only an admin can change the settings' });
        const r = await readJsonBody(req);
        if (r.error) return send(res, r.error, { error: 'bad request' });
        const out = config.put(r.body);
        if (out.error) return send(res, 400, { error: out.error });
        log('[family] settings changed by ' + me.id);
        return send(res, 200, view(out.config));
      }
      return send(res, 405, { error: 'method not allowed' });
    }

    if (a === 'kids') {
      if (n === 2 && method === 'GET') return send(res, 200, { kids: kids.list(dataDir, true) });
      if (!kids.validName(b) || (n === 4 && !kids.validName(c)) || n > 4) return send(res, 400, { error: 'bad name' });
      if (n === 3 && method === 'GET') {
        try { return send(res, 200, kids.readKid(dataDir, b)); }
        catch { return send(res, 500, { error: 'could not read' }); }
      }
      if (n === 4 && method === 'GET') return send(res, 200, kids.readItem(dataDir, b, c));
      if (n === 4 && method === 'PUT') {
        let opts = {};
        if (b === me.id) {
          const dir = path.join(dataDir, b);
          if (!fs.existsSync(path.join(dir, c + '.json')) && fs.existsSync(dir) &&
              fs.readdirSync(dir).filter(f => f.endsWith('.json')).length >= MAX_ITEMS) {
            return send(res, 507, { error: 'too many items' });
          }
        } else if (b === '_household') {
          const app = sharedItemApp(c);
          if (!app || !config.enabled(app.id)) return send(res, 403, { error: 'not a shared item' });
          opts = { history };
        } else {
          return send(res, 403, { error: 'you can only save your own data' });
        }
        const r = await readJsonBody(req);
        if (r.error) return send(res, r.error, { error: 'bad request' });
        if (!isPlainObject(r.body)) return send(res, 400, { error: 'bad request' });
        // emptying the whole tree is for an admin (anyone can add to it)
        if (b === '_household' && c === 'family_tree' && r.body.empty && !me.isAdmin) {
          return send(res, 403, { error: 'only an admin can delete the tree' });
        }
        const w = kids.writeItem(dataDir, b, c, r.body, opts);
        return send(res, w.status, w.body);
      }
      return send(res, 405, { error: 'method not allowed' });
    }

    if (a === 'files' && b === 'arbol' && n === 4) {
      // the tree's photos and recordings are there only while Árbol is turned on
      if (!config.enabled('arbol')) return send(res, 404, { error: 'not found' });
      if (!FILE_ID.test(c || '')) return send(res, 400, { error: 'bad id' });
      req.params = { id: c };
      if (method === 'GET' || method === 'HEAD') return fileHandlers.get(req, res);
      if (method === 'PUT') {
        await fileHandlers.put(req, res);
        if (res.statusCode === 200) owners.set(c, me.id);
        return;
      }
      if (method === 'DELETE') {
        if (!me.isAdmin && owners.get(c) !== me.id) return send(res, 403, { error: 'only an admin or the person who added it can delete it' });
        fileHandlers.del(req, res);
        owners.drop(c);
        return;
      }
      return send(res, 405, { error: 'method not allowed' });
    }

    return send(res, 404, { error: 'not found' });
  }

  return async function handle(req, res) {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'same-origin');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    let pathname = '/';
    try {
      // 1. Who is asking: a valid Cloudflare Access token, or nothing at all.
      let who;
      try { who = await verifier.verifyRequest(req); }
      catch (e) {
        log('[access] refused ' + String(req.method).slice(0, 8) + ' ' + String(req.url || '').slice(0, 120).replace(/[^\x20-\x7e]/g, '?') + ': ' + (e && e.message));
        return send(res, 403, { error: 'forbidden' });
      }
      const me = meOf(who.email);

      // 2. Writes only from our own pages (a browser always says where a PUT or DELETE comes
      //    from; cloudflared passes the public host on, as Host or X-Forwarded-Host).
      if (req.method !== 'GET' && req.method !== 'HEAD' && req.headers.origin) {
        let ok = false;
        try {
          const from = new URL(req.headers.origin).host;
          ok = from === req.headers.host || from === req.headers['x-forwarded-host'];
        } catch {}
        if (!ok) return send(res, 403, { error: 'forbidden' });
      }

      // 3. Route.
      try { pathname = new URL(req.url || '/', 'http://family.invalid').pathname; }
      catch { return send(res, 400, { error: 'bad request' }); }
      if (pathname === '/api' || pathname.startsWith('/api/')) {
        let segs;
        try { segs = pathname.slice(1).split('/').map(decodeURIComponent); }
        catch { return send(res, 400, { error: 'bad request' }); }
        if (segs[segs.length - 1] === '') segs.pop();
        return await api(req, res, segs, me);
      }
      return serveStatic(req, res, pathname, me);
    } catch (e) {
      log('[family] error on ' + pathname + ': ' + (e && e.message));
      if (!res.headersSent) return send(res, 500, { error: 'server error' });
      try { res.end(); } catch {}
    }
  };
}

// ---------------------------------------------------------------
// Start (vps/server.js calls this when ZS_SITE=family)
// ---------------------------------------------------------------
function main({ port, dataDir, env, fail }) {
  const team = env.CLOUDFLARE_ACCESS_TEAM, aud = env.CLOUDFLARE_ACCESS_AUD;
  if (!team || !aud) return fail('ZS_SITE=family needs CLOUDFLARE_ACCESS_TEAM and CLOUDFLARE_ACCESS_AUD.');
  if (!access.teamName(team)) return fail('CLOUDFLARE_ACCESS_TEAM is not a Cloudflare Access team name.');
  // never the household's data: it must be a folder of its own, named on purpose
  if (!env.DATA_DIR) return fail('ZS_SITE=family needs DATA_DIR (the family data folder).');
  if (path.resolve(dataDir) === path.resolve(HOUSEHOLD_DATA)) return fail('DATA_DIR is the household data folder; the family site needs its own.');
  if (port === 3333) return fail('PORT 3333 is the household server; the family site needs its own port.');

  let verifier;
  try {
    verifier = access.createVerifier({ team, aud, certsUrl: env.CLOUDFLARE_ACCESS_CERTS_URL || undefined, log: (m) => console.warn(m) });
  } catch (e) { return fail(e.message); }
  if (env.CLOUDFLARE_ACCESS_CERTS_URL) console.warn('[family] signing keys from ' + verifier.certsUrl + ' (CLOUDFLARE_ACCESS_CERTS_URL override)');

  const admins = String(env.FAMILY_ADMINS || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
  if (!admins.length) console.warn('[family] FAMILY_ADMINS is empty: nobody can change the settings or delete the tree.');

  let handler;
  try { handler = createHandler({ dataDir, verifier, admins }); }
  catch (e) { return fail(e.message); }
  const server = http.createServer(handler);
  server.on('error', (e) => fail(e.message));
  // Loopback only: cloudflared (and Cloudflare Access in front of it) is the way in.
  server.listen(port, '127.0.0.1', () => {
    console.log('Zavala family site running on 127.0.0.1:' + port + ' (Cloudflare Access team ' + access.teamName(team) + ', ' + admins.length + ' admin(s))');
    verifier.preload();
  });
  return server;
}

module.exports = { main, createHandler, injectPage, pageAssets, cleanLink, defaultName, CATALOG, HUB };
