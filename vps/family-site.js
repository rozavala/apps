/* ================================================================
   THE EXTENDED-FAMILY SITE — zavalaguzman.com (vps/family-site.js)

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
       /api/me and /api/family/… (the tennis tournament's own routes,
       /api/family/tenis/…, in vps/family-tennis.js; the Christmas play's,
       /api/family/navidad/…, in vps/family-navidad.js; the songbook's,
       /api/family/cancionero/…, in vps/family-songs.js; the photo albums'
       (part of Recuerdos), /api/family/albumes/…, in vps/family-albums.js; the timeline of memories,
       its suggestions and an admin's edits, /api/family/recuerdos/…, in
       vps/family-recuerdos.js; the hub's family photo, /api/family/hub/photo, in
       vps/family-hub.js; the family's recipes, /api/family/recetas/…, in
       vps/family-recetas.js). Nothing else of the household server
       (media, photo reading, diag, calendars, scores, market, /private,
       profiles) exists in this mode.
     - Writes: a person writes only their own bucket (their id), plus the
       shared items of an enabled catalog app (the tree's pieces in
       _household). Deleting the whole tree, changing the settings and
       deleting someone else's photo or recording are for admins
       (FAMILY_ADMINS), and so are the email -> tree person links
       (_links.json): only admins see them, each person gets only their own.
       Reads are open to everyone signed in (shared stats), except:
     - Círculos (vps/family-circulos.js, DATA_DIR/_circulos.json): a member an
       admin limited to some circles sees the hub, Recuerdos (their memories
       only) and the tree to read; everything else is refused (LIMITED_API,
       default-deny; Recuerdos' own table is LIMITED_ROUTES). Someone nobody
       expected (no member, no email link, not an admin) waits for an admin and
       gets nothing. An admin may preview a circle (read-only, the zs_circulo
       cookie). Any doubt (a broken file, an unknown circle): nothing.
     - The roster (/api/family/people) is everyone: who signed in, and the
       members an admin added (_members.json), the grandchildren who never
       will included. Only admins add, change or remove members; nobody
       writes a member's data but the member (see mayActFor, off by
       default). Emails reach admins only.
     - Names come from the family's own data (see nameOf): the roster
       member's, else the tree person the email is linked to. Only admins
       change them; PUT /api/me refuses a name.
     - Static files: an exact list, worked out at start from the hub page
       and the catalog pages' own <script>/<link> tags (js/, css/, icons/
       only), plus the app's manifest and icons (familia.webmanifest, the
       site installed as an app; behind the login like the rest). No directory listings, no dotfiles, nothing from vps/ or
       any data folder; a path is never joined from the request.
     - Actividad (vps/family-activity.js): each signed-in person's page loads
       and a few things opened in them are recorded (fixed values and checked
       ids only: never an IP, a User-Agent, a query or a body) in
       DATA_DIR/_activity; the dashboard (actividad.html, /api/family/activity…)
       is for FAMILY_STATS_VIEWERS (else FAMILY_ADMINS) only: a 404 for anyone else.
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
const familyTree = require('./family-tree');
const familyTennis = require('./family-tennis');
const familyNavidad = require('./family-navidad');
const familySongs = require('./family-songs');
const familyAlbums = require('./family-albums');
const familyActivity = require('./family-activity');
const familyRecuerdos = require('./family-recuerdos');
const familyHub = require('./family-hub');
const familyCirculos = require('./family-circulos');
const familyRecetas = require('./family-recetas');
const familyTrivia = require('./family-trivia');

const ROOT = path.join(__dirname, '..');
const HOUSEHOLD_DATA = path.join(__dirname, '..', 'data');
const HUB = 'familia.html';
// the owner-only dashboard of who uses the site (vps/family-activity.js): only for
// FAMILY_STATS_VIEWERS (else FAMILY_ADMINS); everyone else gets a 404
const STATS_PAGE = 'actividad.html';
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
  },
  {
    // the summer doubles tournament: its data is its own, checked field by field (vps/family-tennis.js)
    id: 'tenis',
    page: 'tenis.html',
    title: { es: 'Campeonato de tenis', en: 'Tennis tournament' },
    about: { es: 'Inscripciones, parejas equilibradas, grupos, horarios y resultados.', en: 'Sign-ups, balanced pairs, groups, the schedule and the results.' },
    shared: [],
    on: false
  },
  {
    // the Christmas play and lunch: its data is its own, checked field by field (vps/family-navidad.js)
    id: 'navidad',
    page: 'navidad.html',
    title: { es: 'Navidad en familia', en: 'Christmas together' },
    about: { es: 'El pesebre viviente: el afiche, reparto y disfraces, el guion para ensayar, y el día: el programa y quién trae qué.', en: 'The nativity play: the poster, cast and costumes, the script to practise, and the day: the program and who brings what.' },
    shared: [],
    on: false
  },
  {
    // the family songbook: songs and poems with chords, melodies and recordings (vps/family-songs.js)
    id: 'cancionero',
    page: 'cancionero.html',
    title: { es: 'Canciones y poemas', en: 'Songs & poems' },
    about: { es: 'Las canciones y poemas de la familia, con acordes para guitarra y piano, y grabaciones.', en: 'The family\'s songs and poems, with chords for guitar and piano, and recordings.' },
    shared: [],
    on: false
  },
  {
    // the whole family's Google Photos albums: links and covers, never the photos (vps/family-albums.js).
    // They live in Recuerdos: while Recuerdos is on, albums are on with it and this entry is not
    // offered as an app of its own; 'albumes' is kept as a legacy switch for a site with Recuerdos
    // off (see ALIAS and configStore below)
    id: 'albumes',
    page: 'albumes.html',
    title: { es: 'Álbumes de fotos', en: 'Photo albums' },
    about: { es: 'Los álbumes de Google Fotos de cuando estuvimos todos juntos: Navidades, veranos, bautizos y matrimonios.', en: 'The Google Photos albums of the days we were all together: Christmases, summers, christenings and weddings.' },
    shared: [],
    on: false
  },
  {
    // one timeline of the family's memories: the home-video tapes' moments, the albums and
    // the dated recordings, read-only (vps/family-recuerdos.js)
    id: 'recuerdos',
    page: 'recuerdos.html',
    title: { es: 'Recuerdos', en: 'Memories' },
    about: { es: 'Los videos de la familia, los álbumes y las grabaciones en una sola línea del tiempo, con búsqueda.', en: 'The family\'s home videos, albums and recordings on one timeline you can search.' },
    shared: [],
    on: false
  },
  {
    // the household's boating-licence study app (ZS Apps): each person's progress is their
    // own synced item (zs_patron_<id> -> /api/kids/<id>/patron), like any app's data here
    id: 'patron',
    page: 'patron-lancha.html',
    title: { es: 'Patrón de lancha', en: 'Boat licence' },
    about: { es: 'Para el examen de patrón deportivo de bahía: aprender, practicar y un examen de prueba. Para la lancha en Panguipulli.', en: 'For Chile\'s recreational boat licence exam: learn, practise and a mock exam. For the boat at Panguipulli.' },
    shared: [],
    on: false
  },
  {
    // the family's recipes: typed in, or a photo of the handwritten card to type in later (vps/family-recetas.js)
    id: 'recetas',
    page: 'recetas.html',
    title: { es: 'Recetas', en: 'Recipes' },
    about: { es: 'Las recetas de la familia: los ingredientes, la preparación, la historia y la foto de la tarjeta escrita a mano.', en: 'The family\'s recipes: the ingredients, the steps, the story and a photo of the handwritten card.' },
    shared: [],
    on: false
  },
  {
    // "¿Cuánto sabes de la familia?": a quiz made from Recuerdos and the tree, the answers kept on
    // the server (vps/family-trivia.js); not for a person limited to some circles (not in LIMITED_APPS)
    id: 'trivia',
    page: 'trivia.html',
    title: { es: '¿Cuánto sabes de la familia?', en: 'How well do you know the family?' },
    about: { es: 'Preguntas de los recuerdos y del árbol: ¿de qué año es?, ¿dónde fue?, ¿quién lo dijo? Para jugar solo o en la mesa.', en: 'Questions from the memories and the tree: what year?, where?, who said it? Play alone or at the table.' },
    shared: [],
    on: false
  }
];

// An app that is now part of another: on whenever that one is on (its API, its files), and not
// listed on its own while it is (the hub's cards, the admin's switches). Its own switch still
// counts while the other is off, so a site that never turned the other on keeps it as it was.
const ALIAS = { albumes: 'recuerdos' };
// ...and its page, which sends you to the host's (see serveStatic)
const MOVED = { '/albumes.html': { app: 'recuerdos', to: '/recuerdos.html?tipo=albumes' } };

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
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json; charset=utf-8'
};
// The site as an app on a phone, an iPad or a computer ("Agregar a inicio", "Instalar app"):
// its own manifest, icons and iOS tags (see injectPage and vps/FAMILY_SITE.md "Instalar como
// app"). Served like every other file: only with a login. No service worker: online-only.
const APP_MANIFEST = 'familia.webmanifest';
const APP_TOUCH_ICON = 'icons/familia-180.png';
const APP_FAVICON = 'icons/familia.svg';
const APP_TITLE = 'Zavala Guzmán';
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
  // The person for a verified email, made on the first visit. `claim(email)` may
  // name a roster member they already are ({ id, name }); `reserved(id)` says an
  // id is taken by a member who has not signed in; `waits(email)` says a newcomer
  // nobody expected (no member, no email link, not an admin) waits for an admin
  // (`waiting: true`, see "Círculos"): decided here, in the same step that makes the
  // entry, so there is never a request in between with full access.
  function touch(email, claim, reserved, waits) {
    const d = load();
    let p = d.people[email];
    if (!p) {
      const taken = ids();
      const pre = claim ? claim(email, taken) : null;
      if (pre) {
        p = d.people[email] = { id: pre.id, name: pre.name || defaultName(email), named: !!pre.name, lang: 'es', createdAt: new Date().toISOString() };
      } else {
        let id;
        do { id = 'p' + crypto.randomBytes(6).toString('hex'); } while (taken.has(id) || (reserved && reserved(id)));
        p = d.people[email] = { id, name: defaultName(email), named: false, lang: 'es', createdAt: new Date().toISOString() };
        if (waits && waits(email)) p.waiting = true;
      }
      save();
    }
    return p;
  }
  function byId(id) { const d = load(); for (const e in d.people) if (d.people[e].id === id) return Object.assign({ email: e }, d.people[e]); return null; }
  function rename(id, name) {
    const d = load();
    for (const e in d.people) if (d.people[e].id === id) { d.people[e].name = name; save(); return true; }
    return false;
  }
  // a person changes only their language here: names are an admin's (see nameOf)
  function update(email, patch) {
    const p = load().people[email];
    if (!p) return null;
    if (patch.lang !== undefined) p.lang = patch.lang;
    save();
    return p;
  }
  function all() { const d = load(); return Object.keys(d.people).map(email => Object.assign({ email }, d.people[email])); }
  // an admin let a waiting person in (with what they may see: their member's circles, or all)
  function admit(id) {
    const d = load();
    for (const e in d.people) if (d.people[e].id === id && d.people[e].waiting) { delete d.people[e].waiting; save(); return true; }
    return false;
  }
  return { touch, update, all, byId, rename, admit };
}

// ---------------------------------------------------------------
// Settings: which catalog apps are on, the link cards, and the hub's
// family photo's caption and focus (the picture: vps/family-hub.js)
// ---------------------------------------------------------------
const CAPTION_MAX = 80;
const FOCUS = ['arriba', 'centro', 'abajo'];
function cleanHub(h) {
  const o = isPlainObject(h) ? h : {};
  return { caption: typeof o.caption === 'string' ? cleanText(o.caption, CAPTION_MAX) : '', focus: FOCUS.includes(o.focus) ? o.focus : 'centro' };
}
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
    return { apps, links, hub: cleanHub(isPlainObject(c) ? c.hub : null) };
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
    if (body.hub !== undefined) {
      const h = body.hub;
      if (!isPlainObject(h)) return { error: 'bad hub settings' };
      if (h.caption !== undefined) {
        if (typeof h.caption !== 'string' || cleanText(h.caption, 1000).length > CAPTION_MAX) return { error: 'a caption is at most ' + CAPTION_MAX + ' characters' };
        cur.hub.caption = cleanText(h.caption, CAPTION_MAX);
      }
      if (h.focus !== undefined) {
        if (!FOCUS.includes(h.focus)) return { error: 'focus is arriba, centro or abajo' };
        cur.hub.focus = h.focus;
      }
    }
    writeJson(file, cur);
    return { config: cur };
  }
  // enabled: the switch itself. on: whether the app works now (an alias: its own switch, or its host's)
  function enabled(id) { return !!get().apps[id]; }
  function on(id) { const a = get().apps; return !!a[id] || (ALIAS.hasOwnProperty(id) && !!a[ALIAS[id]]); }
  /** The apps as the hub and the admin see them: an alias whose host is on is not listed. */
  function listed(cfg) { return CATALOG.filter(app => !(ALIAS.hasOwnProperty(app.id) && cfg.apps[ALIAS[app.id]])); }
  return { get, put, enabled, on, listed };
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

// The family roster's own entries, added by an admin: the people who will
// never sign in (the grandchildren), and anyone an admin ties to a person in
// the tree. Keyed by the same stable id a person gets when they sign in
// (p + 12 hex digits), so an app can key its data by member id whether or
// not that member ever signs in. When a member's email (or an email an
// admin linked to the member's tree person) signs in for the first time,
// that account takes the member's id: one member, never two.
//   _members.json  { v:1, members: { <id>: { name, nick?, treeId?, email?, guest?, host?, circles?, createdAt } } }
// `circles` (admins only, to set and to read): the circles they see (vps/family-circulos.js);
// none: everything.
// `nick` is what the family calls them ("Sofi"), at most 20 characters; an
// admin sets it, everyone signed in sees it.
// `guest: true` marks a guest ("invitado"): someone an event invites who is
// not of the family itself (the dad's cousins at the Christmas lunch, say).
// A guest is picked like anyone else in the apps, after the family, and is
// left out of the family-only views (birthdays, person pages). `host` is the
// roster id of who invited them and is responsible for them (it may be a
// guest too: a cousin's kids -> the cousin); only on a guest, never the entry
// itself, and only someone on the roster (a member, or someone who signs in).
const MEMBER_ID = /^p[a-f0-9]{12}$/;
const MAX_MEMBERS = 1000;
const NICK_MAX = 20;
// known(id): is this roster id someone who signs in (they need no member entry)
function membersStore(dataDir, known) {
  const file = path.join(dataDir, '_members.json');
  const isKnown = typeof known === 'function' ? known : () => false;
  let db = null;
  // A guest's host, checked against the roster as it is now: an existing
  // member or account, not the entry itself; anything else is dropped.
  function hostOk(id, host, members) {
    return typeof host === 'string' && MEMBER_ID.test(host) && host !== id && (!!members[host] || isKnown(host));
  }
  function clean(id, m, members) {
    if (!MEMBER_ID.test(id) || !isPlainObject(m)) return null;
    const name = cleanText(m.name, 40);
    if (!name) return null;
    const rec = { name, createdAt: typeof m.createdAt === 'string' ? m.createdAt : '' };
    const nick = typeof m.nick === 'string' ? cleanText(m.nick, NICK_MAX) : '';
    if (nick) rec.nick = nick;
    if (typeof m.treeId === 'string' && TREE_ID.test(m.treeId)) rec.treeId = m.treeId;
    if (typeof m.email === 'string' && access.normEmail(m.email) === m.email) rec.email = m.email;
    if (m.guest === true) {
      rec.guest = true;
      if (hostOk(id, m.host, members)) rec.host = m.host;
    }
    // Círculos: what they may see (vps/family-circulos.js). Fails closed: anything but a list of
    // circle ids is read as [] (limited to nothing), never as "everything"
    if (m.circles !== undefined) {
      const ids = familyCirculos.idList(m.circles, familyCirculos.CIRCLE_ID, familyCirculos.LIMITS.perMember);
      rec.circles = ids || [];
    }
    return rec;
  }
  // What the file said that could not be read (Círculos: who is limited is written here, so a
  // doubt about it must never read as "everything"): state 'ok' | 'missing' | 'broken', and the
  // ids of the entries that did not check.
  let state = 'ok';
  const bad = new Set();
  function load() {
    if (db) return db;
    const d = readJson(file, null);
    db = { v: 1, members: {} };
    state = isPlainObject(d) && isPlainObject(d.members) ? 'ok' : fs.existsSync(file) ? 'broken' : 'missing';
    if (state === 'ok') {
      for (const id of Object.keys(d.members)) {
        const rec = clean(id, d.members[id], d.members);
        if (rec) db.members[id] = rec;
        else bad.add(id);
      }
      // a host that was dropped above (a bad entry) is dropped from its guests too
      for (const id of Object.keys(db.members)) {
        const m = db.members[id];
        if (m.host && !hostOk(id, m.host, db.members)) delete m.host;
      }
    }
    return db;
  }
  // never over a file that did not read: that would erase the roster, and who is limited
  function save() {
    if (state === 'broken') { db = null; throw new Error('_members.json does not read: fix it by hand first'); }
    writeJson(file, db);
    state = 'ok';
  }
  return {
    // is it unknown what this person may see? The whole file, or their own entry, did not read
    doubt: (id) => { load(); return state === 'broken' || bad.has(id); },
    missing: () => { load(); return state === 'missing'; },
    get: (id) => load().members[id] || null,
    all: () => load().members,
    count: () => Object.keys(load().members).length,
    put: (id, rec) => {
      const members = load().members;
      const out = clean(id, rec, members);
      if (!out) return;
      members[id] = out;
      save();
      bad.delete(id);
    },
    // a removed member's guests keep their place on the roster, without a host
    drop: (id) => {
      if (!load().members[id]) return;
      delete db.members[id];
      for (const k of Object.keys(db.members)) if (db.members[k].host === id) delete db.members[k].host;
      save();
    }
  };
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
  // the app's manifest and the icons it and the pages' head tags name: with the hub, always on
  if (add('/' + APP_MANIFEST, APP_MANIFEST, 'hub', false)) {
    let icons = [];
    try { icons = JSON.parse(fs.readFileSync(files.get('/' + APP_MANIFEST).file, 'utf8')).icons || []; }
    catch { console.warn('[family] ' + APP_MANIFEST + ' is not valid JSON'); }
    for (const i of icons) {
      const rel = String((i && i.src) || '').replace(/^\//, '');
      if (!ASSET_RE.test(rel) || rel.indexOf('..') !== -1 || !add('/' + rel, rel, 'hub', false)) console.warn('[family] ' + APP_MANIFEST + ' names an icon that is not here: ' + rel);
    }
  } else console.warn('[family] ' + APP_MANIFEST + ' is missing: the site cannot be installed as an app');
  for (const rel of [APP_TOUCH_ICON, APP_FAVICON]) if (!add('/' + rel, rel, 'hub', false)) console.warn('[family] ' + rel + ' is missing');
  for (const app of CATALOG) addPage(app.page, app.id, ['/' + app.page]);
  addPage(STATS_PAGE, 'stats', ['/' + STATS_PAGE]);
  return files;
}

// The person and the site flag go into every page, so the scripts know at once
// who is signed in (js/auth.js reads them). The page's own manifest and icon tags go
// (they are the household's: its manifest points at the household's start page, and
// iOS ignores an SVG touch icon); the family app's go in instead, at the end of the
// head. The manifest is fetched with credentials: without the Access cookie it is a 403.
const APP_TAGS =
  '<link rel="manifest" href="/' + APP_MANIFEST + '" crossorigin="use-credentials">' +
  '<link rel="icon" type="image/svg+xml" href="/' + APP_FAVICON + '">' +
  '<link rel="apple-touch-icon" href="/' + APP_TOUCH_ICON + '">' +
  '<meta name="apple-mobile-web-app-capable" content="yes">' +
  '<meta name="mobile-web-app-capable" content="yes">' +
  '<meta name="apple-mobile-web-app-title" content="' + escAttr(APP_TITLE) + '">' +
  '<meta name="apple-mobile-web-app-status-bar-style" content="default">' +
  '<meta name="application-name" content="' + escAttr(APP_TITLE) + '">';
function injectPage(html, me) {
  const tags = '<meta name="zs-site" content="family"><meta name="zs-family" content="' + escAttr(JSON.stringify(me)) + '">';
  html = html.replace(/<link\b[^>]*\brel=["'](?:manifest|icon|shortcut icon|apple-touch-icon(?:-precomposed)?)["'][^>]*>[ \t]*\r?\n?/gi, '');
  html = html.replace(/<meta\b[^>]*\bname=["'](?:apple-mobile-web-app-[a-z-]+|mobile-web-app-capable|application-name)["'][^>]*>[ \t]*\r?\n?/gi, '');
  const end = html.search(/<\/head\s*>/i);
  if (end !== -1) html = html.slice(0, end) + APP_TAGS + html.slice(end);
  const m = /<head\b[^>]*>/i.exec(html);
  return m ? html.slice(0, m.index + m[0].length) + tags + html.slice(m.index + m[0].length) : tags + APP_TAGS + html;
}

// ---------------------------------------------------------------
// Círculos: what a limited person may reach (vps/family-circulos.js)
// ---------------------------------------------------------------
// The catalog apps a limited person gets (while they are on): Recuerdos (their slice) and
// Árbol (to read). The hub is theirs too. Any other app, one added later included, is not.
const LIMITED_APPS = ['recuerdos', 'arbol'];
const PREVIEW_COOKIE = 'zs_circulo';
const READ = ['GET', 'HEAD'];
function sharedItemApp(item) {
  for (const app of CATALOG) if (app.shared.some(re => re.test(item))) return app;
  return null;
}
/**
 * Every route of the API, by its first segments (/api/<a>, or /api/family/<b> as 'family/<b>'),
 * and what a limited person may do there: null, refused (403); else allow(method, segs, me) says
 * whether this request may go on, to a handler that filters it to them where it needs to. A route
 * that is not in this table is refused (default-deny): a new route or app stays closed to them
 * until someone decides here, and tests/unit/family-circulos-server.spec.js fails while a route
 * of api() is missing from it.
 */
const LIMITED_API = {
  'ping': { what: 'ping', allow: (m, s) => s.length === 2 && m === 'GET' },
  'me': { what: 'themselves; PUT only their language', allow: (m, s) => s.length === 2 && (m === 'GET' || m === 'PUT') },
  'kids': {
    what: 'their own bucket; the tree\'s items to read (Árbol), never to write',
    allow: (m, s, me) => {
      if (s.length < 3 || s.length > 4) return false;
      // s: ['api', 'kids', <bucket>, <item>?]
      if (s[2] === me.id) return READ.includes(m) || (m === 'PUT' && s.length === 4);
      if (s[2] === '_household' && s.length === 4 && READ.includes(m)) { const app = sharedItemApp(s[3]); return !!app && LIMITED_APPS.includes(app.id); }
      return false;
    }
  },
  'files': { what: 'the tree\'s photos and recordings, to read', allow: (m, s) => s[2] === 'arbol' && s.length === 4 && READ.includes(m) },
  'family/people': { what: 'themselves, and the names of who wrote the notes they read', allow: (m, s) => s.length === 3 && m === 'GET' },
  'family/config': { what: 'their apps (Recuerdos, Árbol); no link cards, no family photo', allow: (m, s) => s.length === 3 && m === 'GET' },
  'family/recuerdos': { what: 'their memories (each route: LIMITED_ROUTES in vps/family-recuerdos.js)', allow: () => true },
  'family/albumes': { what: 'the covers of their albums only', allow: (m, s) => s.length === 5 && s[3] === 'covers' && READ.includes(m) },
  'family/seen': { what: 'the pages\' beacon (Actividad)', allow: (m, s) => s.length === 3 && m === 'POST' },
  'family/preview': { what: 'leaving a preview (salir)', allow: (m, s) => s.length === 4 && s[3] === 'salir' && READ.includes(m) },
  'family/members': null, 'family/tree-search': null, 'family/links': null, 'family/circulos': null,
  'family/tenis': null, 'family/navidad': null, 'family/cancionero': null, 'family/hub': null, 'family/activity': null,
  // an app that is not theirs and answers as if it were off: a 404, like its page (hidden)
  'family/recetas': { what: 'nothing: not theirs (a 404, like its page)', allow: () => false, hidden: true },
  'family/trivia': { what: 'nothing: not theirs (a 404, like its page)', allow: () => false, hidden: true }
};
function limitedRule(segs) {
  const key = segs[1] === 'family' ? 'family/' + segs[2] : segs[1];
  return Object.prototype.hasOwnProperty.call(LIMITED_API, key) ? LIMITED_API[key] : null;
}
function limitedAllowed(method, segs, me) {
  const rule = limitedRule(segs);
  return !!rule && rule.allow(method, segs, me);
}
function cookieOf(req, name) {
  for (const part of String(req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return null;
}
// The page for someone Cloudflare Access let in whom nobody expected yet (see "Círculos"):
// nothing of the site, just who they are and what to do. Self-contained (no other file).
function waitingPage(email) {
  return '<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<title>Falta que te den acceso</title><style>' +
    'body{margin:0;font:18px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif;background:#F6EFE3;color:#22261F}' +
    'main{max-width:34rem;margin:0 auto;padding:12vh 1.25rem 2rem}h1{font-size:1.6rem;line-height:1.25;margin:0 0 .75rem;color:#2C6B41}' +
    'p{margin:0 0 1rem}.en{color:#5B5F55;font-size:.95rem}a{color:#2C6B41;font-weight:700}' +
    '</style></head><body><main>' +
    '<h1>Falta que te den acceso</h1>' +
    '<p>Ya entraste con tu cuenta' + (email ? ' (<b>' + escAttr(email) + '</b>)' : '') + ', pero todavía nadie de la familia te ha dado acceso a este sitio.</p>' +
    '<p>Avísale a quien te invitó. Cuando te den acceso, vuelve a abrir esta página.</p>' +
    '<p class="en">You are signed in, but nobody in the family has given you access to this site yet. Tell whoever invited you; once they do, open this page again.</p>' +
    '<p><a href="/cdn-cgi/access/logout">Salir · Sign out</a></p>' +
    '</main></body></html>';
}
// An admin previewing a circle: a bar on every page saying so, with the way out.
function previewBar(name) {
  return '<div role="status" id="zs-preview-bar" style="position:fixed;left:0;right:0;bottom:0;z-index:2147483000;display:flex;flex-wrap:wrap;gap:.25rem .75rem;align-items:center;justify-content:center;' +
    'padding:.6rem 1rem calc(.6rem + env(safe-area-inset-bottom));background:#7A3B26;color:#fff;font:600 16px/1.35 system-ui,-apple-system,sans-serif;box-shadow:0 -2px 10px rgba(0,0,0,.25)">' +
    '<span>Vista previa: así lo ve el círculo «' + escAttr(name) + '». Solo para mirar.</span>' +
    '<a href="/api/family/preview/salir" style="color:#fff;background:rgba(255,255,255,.18);border-radius:999px;padding:.35rem .9rem;text-decoration:underline">Salir de la vista previa</a></div>' +
    '<style>body{padding-bottom:5.5rem!important}</style>';
}

// ---------------------------------------------------------------
// The request handler
// ---------------------------------------------------------------
/**
 * opts: { dataDir, rootDir?, verifier, admins: string[], statsViewers?: string[], log?,
 *         parentsActForKids?, now?, songsMaxFile?, albumsFetch?, albumsGap?, activity?
 *         (the last four for tests: activity is { flushMs?, keepDays?, maxDayBytes? }) }
 * statsViewers: who may see Actividad (FAMILY_STATS_VIEWERS); empty or missing: the admins.
 * openDoor: a newcomer nobody expected (no member, no email link, not an admin) gets everything
 * on their first visit, as before Círculos; unset (main() never sets it), they wait for an admin.
 * Only the tests of other features set it, so their invented people need no member entry.
 * Returns a plain Node (req, res) handler.
 */
// The family site's address, and the older ones that still reach it (the same
// Cloudflare Access application, the same tunnel). A page opened on an older
// one is sent to the same page here; the API answers on all of them, so a
// page still open on an old address keeps working until it is reloaded.
const FAMILY_HOST = 'zavalaguzman.com';
const FAMILY_OLD_HOSTS = ['apps.rozavala.com', 'www.zavalaguzman.com'];

function createHandler(opts) {
  const dataDir = opts.dataDir;
  const canonicalHost = opts.canonicalHost === undefined ? FAMILY_HOST : opts.canonicalHost;
  const oldHosts = new Set(opts.oldHosts || FAMILY_OLD_HOSTS);
  const rootDir = opts.rootDir || ROOT;
  const verifier = opts.verifier;
  const admins = new Set((opts.admins || []).map(e => String(e).trim().toLowerCase()).filter(Boolean));
  // who may see Actividad: FAMILY_STATS_VIEWERS when it names anyone, else the admins
  const listed = (opts.statsViewers || []).map(e => String(e).trim().toLowerCase()).filter(Boolean);
  const viewers = listed.length ? new Set(listed) : admins;
  const log = opts.log || ((m) => console.warn(m));
  if (!verifier) throw new Error('a verifier is required');

  if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
  const people = peopleStore(dataDir);
  const config = configStore(dataDir);
  const owners = ownersStore(dataDir);
  const links = linksStore(dataDir);
  const members = membersStore(dataDir, (id) => !!people.byId(id));
  const tree = familyTree.create(dataDir, { log });
  // the hook for "a parent may act for their own kids" (see mayActFor); off unless asked for
  const parentsActForKids = !!opts.parentsActForKids;
  const files = staticIndex(rootDir);
  const fileHandlers = familyFiles.handlers(familyFiles.create(dataDir));
  // the tennis tournament: the roster as everyone sees it, and the tree's parents (see vps/family-tennis.js)
  const tennis = familyTennis.create({
    dataDir, send, readJsonBody, log, now: opts.now,
    roster: () => roster(false),
    person: (treeId) => tree.person(treeId)
  });
  // the Christmas play: the same roster and tree parents (see vps/family-navidad.js)
  const navidad = familyNavidad.create({
    dataDir, send, readJsonBody, log, now: opts.now,
    roster: () => roster(false),
    person: (treeId) => tree.person(treeId)
  });
  // the songbook: the roster for names and birthdays (see vps/family-songs.js)
  const songs = familySongs.create({ dataDir, send, readJsonBody, log, now: opts.now, maxFile: opts.songsMaxFile, roster: () => roster(false) });
  // the photo albums: the roster for "quiénes estaban"; covers fetched from Google by
  // vps/album-cover.js (tests give their own fetchAlbum, so they never reach Google)
  const albums = familyAlbums.create({ dataDir, send, readJsonBody, log, now: opts.now, roster: () => roster(false), fetchAlbum: opts.albumsFetch, gap: opts.albumsGap });
  // the timeline of memories: the tapes' moments, and the albums and dated recordings of the
  // apps that are on, with their people linked to the tree and the roster; the family's
  // suggestions and an admin's edits of a moment (see vps/family-recuerdos.js)
  const recuerdos = familyRecuerdos.create({
    dataDir, send, readJsonBody, log, now: opts.now, roster: () => roster(false), enabled: (id) => config.on(id),
    person: (treeId) => tree.person(treeId),
    searchTree: (text, limit) => tree.search(text, limit),
    addAlbumMember: (id, memberId, byId) => albums.addMember(id, memberId, byId),
    onSuggest: (req, me, memoryId) => seen(req, me, 'recuerdos', 'suggest', memoryId),
    onNote: (req, me, memoryId) => seen(req, me, 'recuerdos', 'nota', memoryId)
  });
  // the quiz: its questions from Recuerdos and the tree, nothing written (see vps/family-trivia.js)
  const trivia = familyTrivia.create({ dataDir, send, log, now: opts.now, enabled: (id) => config.enabled(id), recuerdos, roster: () => roster(false) });
  // the hub's family photo (see vps/family-hub.js)
  const hubPhoto = familyHub.create({ dataDir, send, log });
  // the family's recipes: the roster for "de quién es" (see vps/family-recetas.js)
  const recetas = familyRecetas.create({ dataDir, send, readJsonBody, log, now: opts.now, maxPhoto: opts.recetasMaxPhoto, roster: () => roster(false) });
  // Círculos: who sees what (vps/family-circulos.js). openDoor: a newcomer nobody expected gets
  // everything, as before Círculos (only tests of other features ask for it; never main())
  const circles = familyCirculos.store(dataDir, log);
  const openDoor = !!opts.openDoor;
  const history = { dir: path.join(dataDir, '.history'), keep: 10 };
  const catalogById = Object.fromEntries(CATALOG.map(a => [a.id, a]));
  // Actividad: what each signed-in person opens, kept in DATA_DIR/_activity (vps/family-activity.js)
  const clock = () => { const t = opts.now ? opts.now() : Date.now(); return typeof t === 'number' ? t : +t; };
  const ao = opts.activity || {};
  const activity = familyActivity.create({ dataDir, log, now: clock, flushMs: ao.flushMs, keepDays: ao.keepDays, maxDayBytes: ao.maxDayBytes });
  // the page a URL path is, for the record: the hub and the catalog pages (never Actividad itself)
  const pageApp = new Map([['/', 'hub'], ['/' + HUB, 'hub']].concat(CATALOG.map(a => ['/' + a.page, a.id])));
  // Record one event; never throws, never slows the request (it waits in memory).
  function seen(req, me, a, k, i) {
    // an app that is part of another now counts for that one while it is on (Álbumes → Recuerdos)
    if (ALIAS.hasOwnProperty(a) && config.enabled(ALIAS[a])) a = ALIAS[a];
    try {
      activity.record({ t: clock(), m: me.id, a, k, i, d: familyActivity.deviceOf(req.headers['user-agent']), c: familyActivity.countryOf(req.headers['cf-ipcountry']) || undefined });
    } catch {}
  }
  // the page's beacon (POST /api/family/seen): at most 120 in 10 minutes a person
  const beacons = new Map();
  function beaconOk(id) {
    const t = clock();
    let b = beacons.get(id);
    if (!b || t - b.from > 600000) { b = { from: t, n: 0 }; beacons.set(id, b); if (beacons.size > 2000) beacons.clear(); }
    return ++b.n <= 120;
  }
  // The title of something opened, for the dashboard (only its viewers see it).
  // titleFn(): one for each dashboard request (the memories are read once for it).
  function titleFn() {
    const memory = recuerdos.titles();
    return (a, k, i) => (k === 'memory' || k === 'play' || k === 'suggest' || k === 'nota') ? memory(i) : k === 'persona' ? recuerdos.personName(i) : titleOf(a, k, i);
  }
  // the dashboard counts an app that moved into another (Álbumes) under it while that one is on,
  // the days before the move included
  function activityAlias() {
    const out = {};
    for (const id of Object.keys(ALIAS)) if (config.enabled(ALIAS[id])) out[id] = ALIAS[id];
    return out;
  }
  function titleOf(a, k, i) {
    if (k === 'song' && /^[a-z0-9][a-z0-9_-]{0,39}$/.test(i)) { const d = readJson(path.join(dataDir, '_cancionero', 'songs', i + '.json'), null); return d && typeof d.title === 'string' ? cleanText(d.title, 120) : null; }
    if (k === 'album' && /^[a-z0-9][a-z0-9_-]{0,39}$/.test(i)) { const d = readJson(path.join(dataDir, '_albumes', 'albums', i + '.json'), null); return d && typeof d.title === 'string' ? cleanText(d.title, 120) : null; }
    if ((k === 'person' || k === 'foto' || k === 'fotos') && TREE_ID.test(i)) { const p = tree.person(i); return p && p.name ? cleanText(p.name, 120) : null; }
    return null;
  }
  // the roster as the dashboard lists it: everyone, and whether they could sign in at all
  function activityRoster() {
    const ix = tree.get();
    return entries().map(e => {
      const o = { id: e.id, name: nameOf(e, ix).name, signsIn: !!e.account, canSignIn: !!e.account || !!(e.member && e.member.email) };
      if (e.member && e.member.nick) o.nick = e.member.nick;
      if (e.member && e.member.guest) o.guest = true;
      return o;
    });
  }

  // ---- the roster: everyone who has signed in, plus the members an admin added ----
  // A first sign-in becomes a member who has not signed in yet: the one with
  // this email, else the one whose tree person this email is linked to.
  function claim(email, taken) {
    const all = members.all();
    for (const id of Object.keys(all)) if (all[id].email === email && !taken.has(id)) return { id, name: all[id].name };
    const t = links.get(email);
    if (t) for (const id of Object.keys(all)) if (all[id].treeId === t && !all[id].email && !taken.has(id)) return { id, name: all[id].name };
    return null;
  }
  // The tree person of a roster id: what an admin set on the member, else the email link.
  function treeIdOf(id, email) {
    const m = members.get(id);
    if (m && m.treeId) return m.treeId;
    return email ? links.get(email) : null;
  }
  // The name everyone sees for a roster entry ({ id, account?, member? }), from
  // the family's own data, worked out on every request so an admin's rename
  // shows on the person's next load:
  //   1. the roster member's (an admin set it, or it came from the tree person
  //      the admin picked);
  //   2. else the tree person the account's email is linked to (_links.json),
  //      as the tree has it (given names and surnames);
  //   3. else what the account has stored: a name chosen on the old hub's
  //      "what should we call you?", or one made from the email.
  // _people.json is never rewritten for this: a stored self-chosen name is
  // still there, and shows only while neither 1 nor 2 does.
  // Returns { name, named }; named is false only for a name made from the email.
  // ix: the tree's index, if the caller has it already.
  function nameOf(e, ix) {
    const m = e.member || members.get(e.id);
    if (m && m.name) return { name: m.name, named: true };
    const a = e.account;
    if (!a) return { name: '?', named: false };
    const t = links.get(a.email);
    if (t && ix === undefined) ix = tree.get();   // read only when there is a link to read
    const tp = t && ix ? ix.people.get(t) : null;
    const tn = tp ? cleanText(tp.name, 40) : '';
    if (tn && tn !== '?') return { name: tn, named: true };
    if (a.name) return { name: a.name, named: !!a.named };
    return { name: defaultName(a.email), named: false };
  }
  function birthdayOf(treeId, ix) {
    const p = treeId && ix ? ix.people.get(treeId) : null;
    return p && p.birthday ? Object.assign({}, p.birthday) : null;
  }

  // The person asking, worked out on every request from what is stored now (no cache of its
  // own: an admin's change takes effect on the next request). Círculos: an admin sees
  // everything; someone who waits (see people.touch) gets nothing (me.waiting); a member with
  // `circles` gets their slice (me.limited, and me.scope: not enumerable, never sent); an admin
  // with the preview cookie (req) sees as that circle, read-only (me.preview, me.readOnly).
  function meOf(email, req) {
    const isAdmin = admins.has(email);
    const p = people.touch(email, claim, (id) => !!members.get(id), (e) => !openDoor && !isAdmin && !links.get(e));
    const n = nameOf({ id: p.id, account: Object.assign({ email }, p) });
    const me = { id: p.id, name: n.name, named: n.named, lang: LANGS.includes(p.lang) ? p.lang : 'es', email, isAdmin };
    if (viewers.has(email)) me.canSeeActivity = true;
    const treeId = treeIdOf(p.id, email);
    if (treeId) me.treeId = treeId;
    const m = members.get(p.id);
    if (m && m.nick) me.nick = m.nick;
    if (!isAdmin) {
      if (p.waiting) me.waiting = true;
      else if (m && m.circles !== undefined) limit(me, m.circles);
      // the roster says who is limited: if it (or their entry) did not read, or it is gone while
      // there are circles, nobody is taken for someone with full access
      else if (!m && (members.doubt(p.id) || (members.missing() && !circles.none()))) limit(me, []);
    } else if (req) {
      const pv = cookieOf(req, PREVIEW_COOKIE);
      if (pv !== null) {
        // only ever narrower than the admin's own access: no admin, no Actividad, nothing written
        const file = circles.get(), id = familyCirculos.CIRCLE_ID.test(pv) ? pv : '';
        me.isAdmin = false;
        delete me.canSeeActivity;
        me.readOnly = true;
        me.preview = { id, name: file.ok && id && Object.prototype.hasOwnProperty.call(file.circles, id) ? file.circles[id].name : '?' };
        limit(me, [id]);
      }
    }
    return me;
  }
  function limit(me, ids) {
    me.limited = true;
    Object.defineProperty(me, 'scope', { value: familyCirculos.scope(ids, circles.get()), enumerable: false });
  }
  // /api/me's answer: the person, with their birthday from the tree
  function meView(me) {
    const out = Object.assign({}, me);
    delete out.readOnly;
    const b = me.treeId ? birthdayOf(me.treeId, tree.get()) : null;
    if (b) out.birthday = b;
    return out;
  }

  // One entry per id: { id, account, member, treeId }
  function entries() {
    const byId = new Map();
    for (const a of people.all()) byId.set(a.id, { id: a.id, account: a, member: members.get(a.id) });
    const all = members.all();
    for (const id of Object.keys(all)) if (!byId.has(id)) byId.set(id, { id, account: null, member: all[id] });
    const out = [...byId.values()];
    for (const e of out) e.treeId = treeIdOf(e.id, e.account && e.account.email);
    return out;
  }
  // Everyone, one entry per id. Emails, admin flags and dates only for admins.
  function roster(forAdmin) {
    const ix = tree.get();
    const list = [];
    for (const e of entries()) {
      // someone waiting for an admin is not on the family's roster yet (admins see them, marked)
      if (!forAdmin && e.account && e.account.waiting) continue;
      const treeId = e.treeId;
      const o = { id: e.id, name: nameOf(e, ix).name, signsIn: !!e.account };
      if (e.member && e.member.nick) o.nick = e.member.nick;
      // a guest ("invitado"): not of the family itself; who invited them, if an admin said
      if (e.member && e.member.guest) { o.guest = true; if (e.member.host) o.host = e.member.host; }
      if (treeId) o.treeId = treeId;
      const b = birthdayOf(treeId, ix);
      if (b) o.birthday = b;
      if (forAdmin) {
        const email = e.account ? e.account.email : e.member && e.member.email;
        if (email) o.email = email;
        o.isAdmin = !!(e.account && admins.has(e.account.email));
        o.member = !!e.member;
        o.createdAt = (e.account && e.account.createdAt) || (e.member && e.member.createdAt) || '';
        if (treeId && ix) { const tp = ix.people.get(treeId); if (tp) o.treeName = tp.name; else o.treeMissing = true; }
        // Círculos: what they may see (none: everything), and who waits to be let in
        if (e.member && e.member.circles !== undefined) o.circles = e.member.circles.slice();
        if (e.account && e.account.waiting) o.waiting = true;
      }
      list.push(o);
    }
    // the family first, then the guests; by name within each
    list.sort((x, y) => (x.guest ? 1 : 0) - (y.guest ? 1 : 0) || x.name.localeCompare(y.name, 'es'));
    return list;
  }

  // Checks an admin's member edit. Returns { rec } or { status, error }.
  function memberEdit(id, body, cur) {
    if (!isPlainObject(body)) return { status: 400, error: 'send { name?, nick?, treeId?, email?, guest?, host? }' };
    const account = id ? people.byId(id) : null;
    const rec = Object.assign({}, cur || { createdAt: new Date().toISOString() });
    if (body.treeId !== undefined) {
      if (body.treeId === null || body.treeId === '') delete rec.treeId;
      else if (typeof body.treeId !== 'string' || !TREE_ID.test(body.treeId)) return { status: 400, error: 'bad tree person' };
      else {
        if (tree.get() && !tree.person(body.treeId)) return { status: 400, error: 'that person is not in the tree' };
        rec.treeId = body.treeId;
      }
    }
    if (body.email !== undefined) {
      if (body.email === null || body.email === '') delete rec.email;
      else {
        const email = access.normEmail(body.email);
        if (!email) return { status: 400, error: 'that is not an email address' };
        if (account) { if (email !== account.email) return { status: 400, error: 'they already sign in with their own email' }; }
        else rec.email = email;
      }
    }
    if (account) delete rec.email;
    if (body.nick !== undefined) {
      if (body.nick === null || body.nick === '') delete rec.nick;
      else if (typeof body.nick !== 'string' || cleanText(body.nick, 1000).length > NICK_MAX) return { status: 400, error: 'a nickname is at most ' + NICK_MAX + ' characters' };
      else { const nick = cleanText(body.nick, NICK_MAX); if (nick) rec.nick = nick; else delete rec.nick; }
    }
    if (body.name !== undefined) {
      const name = cleanText(body.name, 40);
      if (!name) return { status: 400, error: 'a name is needed' };
      rec.name = name;
    }
    // a guest ("invitado") and who invited them; back to the family drops the host
    if (body.guest !== undefined) {
      if (typeof body.guest !== 'boolean') return { status: 400, error: 'guest is true or false' };
      if (body.guest) rec.guest = true; else { delete rec.guest; delete rec.host; }
    }
    if (body.host !== undefined) {
      if (body.host === null || body.host === '') delete rec.host;
      else if (!rec.guest) return { status: 400, error: 'only a guest has a host' };
      else if (typeof body.host !== 'string' || !MEMBER_ID.test(body.host)) return { status: 400, error: 'bad host' };
      else if (body.host === id) return { status: 400, error: 'a guest is not their own host' };
      else if (!members.get(body.host) && !people.byId(body.host)) return { status: 400, error: 'that host is not on the roster' };
      else rec.host = body.host;
    }
    // Círculos: null, everything; a list of circle ids, only those circles
    if (body.circles !== undefined) {
      if (body.circles === null) delete rec.circles;
      else {
        const file = circles.get();
        if (!file.ok) return { status: 409, error: 'the circles file does not read: fix it first' };
        const ids = familyCirculos.idList(body.circles, familyCirculos.CIRCLE_ID, familyCirculos.LIMITS.perMember);
        if (!ids) return { status: 400, error: 'circles is null (everything) or a list of circle ids' };
        if (ids.some(x => !Object.prototype.hasOwnProperty.call(file.circles, x))) return { status: 400, error: 'no such circle' };
        rec.circles = ids;
      }
    }
    if (!rec.name) {
      const t = rec.treeId ? tree.person(rec.treeId) : null;
      // someone who signs in keeps the name they are seen by now
      rec.name = account ? nameOf({ id, account }).name : t ? cleanText(t.name, 40) : '';
      if (!rec.name) return { status: 400, error: 'a name is needed' };
    }
    // one member per tree person and per email
    if (rec.treeId) {
      const other = entries().find(o => o.treeId === rec.treeId && o.id !== id);
      if (other) return { status: 409, error: 'that person in the tree is already in the roster' };
    }
    if (rec.email) {
      if (people.all().some(a => a.email === rec.email)) return { status: 409, error: 'that email has already signed in: edit their own entry' };
      const all = members.all();
      if (Object.keys(all).some(k => k !== id && all[k].email === rec.email)) return { status: 409, error: 'that email belongs to another member' };
    }
    return { rec };
  }

  // HOOK, off by default (FAMILY_PARENTS_ACT_FOR_KIDS=1 turns it on): may `me`
  // write the data of member `id`? Only a member who does not sign in, whose
  // tree person has me's tree person as a parent. Both tree people come from
  // what an admin set (the roster or an email link), but the parent-child
  // link itself comes from the tree, which everyone signed in can change:
  // that is why it stays off until the tree is admin-only to write.
  function mayActFor(me, id) {
    if (!parentsActForKids || !me.treeId) return false;
    const m = members.get(id);
    if (!m || !m.treeId || people.byId(id)) return false;
    const kid = tree.person(m.treeId);
    return !!kid && kid.parents.includes(me.treeId);
  }

  function serveStatic(req, res, pathname, me) {
    // someone waiting for an admin: the page that says so, for any address (nothing of the site)
    if (me.waiting) {
      if (!READ.includes(req.method)) req.resume();
      const body = Buffer.from(waitingPage(me.email), 'utf8');
      res.statusCode = 403;
      res.setHeader('Content-Type', MIME['.html']);
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Content-Length', body.length);
      return res.end(req.method === 'HEAD' ? undefined : body);
    }
    const e = files.get(pathname);
    // a catalog page or file is there only while one of its owners is on; Actividad's only for its
    // viewers; for a limited person, only the hub's and their apps' (LIMITED_APPS)
    const on = e && [...e.owners].some(o => o === 'hub' || (o === 'stats' ? !!me.canSeeActivity && !me.limited : config.on(o) && (!me.limited || LIMITED_APPS.includes(o))));
    if (!on) return send(res, 404, { error: 'not found' });
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.setHeader('Allow', 'GET, HEAD'); return send(res, 405, { error: 'method not allowed' }); }
    // an app that moved into another: its page sends you there while that one is on. The browser
    // keeps the address's #, so albumes.html#/nuevo lands on recuerdos.html?tipo=albumes#/nuevo
    // and js/recuerdos.js opens the matching view
    if (MOVED.hasOwnProperty(pathname) && config.enabled(MOVED[pathname].app)) {
      res.statusCode = 302;
      res.setHeader('Location', MOVED[pathname].to);
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Content-Length', 0);
      return res.end();
    }
    let stat;
    try { stat = fs.statSync(e.file); } catch { return send(res, 404, { error: 'not found' }); }
    res.statusCode = 200;
    res.setHeader('Content-Type', MIME[path.extname(e.file)] || 'application/octet-stream');
    if (e.html) {
      const tag = { id: me.id, name: me.name, named: me.named, lang: me.lang, isAdmin: me.isAdmin, treeId: me.treeId };
      if (me.canSeeActivity) tag.canSeeActivity = true;
      // Círculos: the page shows a limited person no edit controls it would refuse anyway
      if (me.limited) tag.limited = true;
      if (me.preview) tag.preview = me.preview;
      let html = injectPage(fs.readFileSync(e.file, 'utf8'), tag);
      if (me.preview) html = html.replace(/<body\b[^>]*>/i, (b) => b + previewBar(me.preview.name));
      const body = Buffer.from(html, 'utf8');
      if (req.method === 'GET' && pageApp.has(pathname) && !me.preview) seen(req, me, pageApp.get(pathname), 'page');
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

  // ---- Círculos: an admin's circles, and an admin's preview of one ----
  const hasOwn = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  /** A circle as the admin sees it: its people with their tree names, and the members who see it. */
  function circleView(id, c) {
    const ix = tree.get();
    const using = entries().filter(e => e.member && Array.isArray(e.member.circles) && e.member.circles.includes(id));
    return {
      id, name: c.name,
      people: c.people.map(t => { const tp = ix ? ix.people.get(t) : null; return { id: t, name: tp ? cleanText(tp.name, 120) : '?', gone: !!ix && !tp }; }),
      include: c.include.slice(), exclude: c.exclude.slice(), albums: c.albums.slice(),
      members: using.map(e => ({ id: e.id, name: nameOf(e, ix).name }))
    };
  }
  async function circulosRoute(req, res, segs, me) {
    const method = req.method, n = segs.length, id = segs[3], what = segs[4];
    if (!me.isAdmin) { if (!READ.includes(method)) req.resume(); return send(res, 403, { error: 'only an admin can see or change the circles' }); }
    const file = circles.get();
    const all = () => file.ok ? Object.keys(file.circles).map(k => circleView(k, file.circles[k])).sort((x, y) => x.name.localeCompare(y.name, 'es')) : [];
    if (n === 3 && method === 'GET') {
      const out = { ok: file.ok, circles: all() };
      if (!file.ok) out.problem = file.problem;
      // one memory's place in each circle (its admin menu in Recuerdos)
      const mem = new URL(req.url || '/', 'http://family.invalid').searchParams.get('memory');
      if (mem !== null && file.ok) {
        if (!familyCirculos.MEMORY_ID.test(mem)) return send(res, 400, { error: 'a bad memory' });
        const rep = recuerdos.circleReport(Object.keys(file.circles).map(k => familyCirculos.entryOf(k, file.circles[k])));
        out.memory = {};
        for (const k of Object.keys(file.circles)) {
          const row = (rep.get(k) || []).find(x => x.id === mem);
          out.memory[k] = row ? { in: row.in, hand: row.hand, album: row.album, people: row.people, excluded: row.excluded } : { in: false, hand: false, album: false, people: [], excluded: false };
        }
      }
      return send(res, 200, out);
    }
    if (n === 5 && what === 'recuerdos' && method === 'GET') {
      if (!file.ok || !hasOwn(file.circles, id)) return send(res, 404, { error: 'no such circle' });
      const rows = recuerdos.circleReport([familyCirculos.entryOf(id, file.circles[id])]).get(id) || [];
      return send(res, 200, { circle: circleView(id, file.circles[id]), memories: rows });
    }
    if (!(n === 3 && method === 'POST') && !(n === 4 && (method === 'PUT' || method === 'DELETE'))) {
      if (!READ.includes(method)) req.resume();
      return (n === 3 || n === 4) ? send(res, 405, { error: 'method not allowed' }) : send(res, 404, { error: 'not found' });
    }
    if (!file.ok) { req.resume(); return send(res, 409, { error: 'the circles file does not read (' + file.problem + '): fix it by hand first; nothing was changed' }); }
    const next = Object.assign(Object.create(null), file.circles);
    if (n === 4 && !hasOwn(next, id)) { req.resume(); return send(res, 404, { error: 'no such circle' }); }
    let body = null;
    if (method !== 'DELETE') {
      const r = await readJsonBody(req);
      if (r.error) return send(res, r.error, { error: 'bad request' });
      body = r.body;
      if (!isPlainObject(body)) return send(res, 400, { error: 'send { name } or { name?, add?, remove? }' });
    }
    let cid = id, did;
    if (method === 'DELETE') {
      const users = entries().filter(e => e.member && Array.isArray(e.member.circles) && e.member.circles.includes(id));
      if (users.length) return send(res, 409, { error: 'someone sees this circle: take it from them first', code: 'in-use', members: users.map(e => e.id) });
      delete next[id];
      did = 'deleted';
    } else {
      const cur = method === 'POST' ? { name: '', people: [], include: [], exclude: [], albums: [] } : next[id];
      const c = { name: cur.name, people: cur.people.slice(), include: cur.include.slice(), exclude: cur.exclude.slice(), albums: cur.albums.slice() };
      if (body.name !== undefined || method === 'POST') {
        const name = typeof body.name === 'string' ? cleanText(body.name, 1000) : '';
        if (!name || name.length > familyCirculos.LIMITS.name) return send(res, 400, { error: 'a circle\'s name is 1-' + familyCirculos.LIMITS.name + ' characters' });
        if (Object.keys(next).some(k => k !== id && next[k].name.toLowerCase() === name.toLowerCase())) return send(res, 409, { error: 'there is a circle with that name already', code: 'name' });
        c.name = name;
      }
      const LISTS = { people: familyCirculos.TREE_ID, include: familyCirculos.MEMORY_ID, exclude: familyCirculos.MEMORY_ID, albums: familyCirculos.ALBUM_ID };
      for (const op of ['add', 'remove']) {
        if (body[op] === undefined) continue;
        if (!isPlainObject(body[op])) return send(res, 400, { error: op + ' is { people?, include?, exclude?, albums? }' });
        for (const k of Object.keys(LISTS)) {
          const ids = familyCirculos.idList(body[op][k], LISTS[k], 500);
          if (!ids) return send(res, 400, { error: op + '.' + k + ': a list of ids' });
          if (op === 'add' && k === 'people' && tree.get()) { const gone = ids.find(t => !tree.person(t)); if (gone) return send(res, 400, { error: 'that person is not in the tree' }); }
          if (op === 'add') { for (const x of ids) if (!c[k].includes(x)) c[k].push(x); }
          else c[k] = c[k].filter(x => !ids.includes(x));
        }
      }
      // putting a memory in by hand brings it back if it was taken out
      if (body.add && Array.isArray(body.add.include)) c.exclude = c.exclude.filter(x => !body.add.include.includes(x));
      if (body.add && Array.isArray(body.add.albums)) c.exclude = c.exclude.filter(x => !body.add.albums.includes(x.slice(2)) || !x.startsWith('a-'));
      // taking one out leaves the lists as they were (excluded wins), so "Volver a poner" restores just that
      const chk = familyCirculos.checkCircle(c);
      if (!chk) return send(res, 400, { error: 'too many people or memories in one circle' });
      if (method === 'POST') {
        if (Object.keys(next).length >= familyCirculos.LIMITS.circles) return send(res, 409, { error: 'at most ' + familyCirculos.LIMITS.circles + ' circles' });
        cid = familyCirculos.newId(new Set(Object.keys(next)));
      }
      next[cid] = chk;
      did = method === 'POST' ? 'created' : 'changed';
    }
    try { circles.write(next); } catch (e) {
      log('[family] circulos: _circulos.json could not be written: ' + (e && e.code || e));
      return send(res, 500, { error: 'the circles file could not be written' });
    }
    log('[family] circulos: circle ' + cid + ' ' + did + ' by ' + me.id);
    const now = circles.get();
    return send(res, 200, { id: cid, ok: now.ok, circles: now.ok ? Object.keys(now.circles).map(k => circleView(k, now.circles[k])).sort((x, y) => x.name.localeCompare(y.name, 'es')) : [] });
  }
  /** POST /api/family/preview { circle }: an admin sees the site as that circle (a cookie); GET …/salir: back. */
  async function previewRoute(req, res, segs, me) {
    const method = req.method, n = segs.length;
    const secure = String(req.headers['x-forwarded-proto'] || '').toLowerCase() === 'https' ? '; Secure' : '';
    if (n === 4 && segs[3] === 'salir') {
      if (!READ.includes(method)) { req.resume(); return send(res, 405, { error: 'method not allowed' }); }
      res.statusCode = 302;
      res.setHeader('Set-Cookie', PREVIEW_COOKIE + '=; Path=/; Max-Age=0; HttpOnly; SameSite=Strict' + secure);
      res.setHeader('Location', '/');
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Content-Length', 0);
      return res.end();
    }
    if (n !== 3) { if (!READ.includes(method)) req.resume(); return send(res, 404, { error: 'not found' }); }
    if (method !== 'POST') { if (!READ.includes(method)) req.resume(); return send(res, 405, { error: 'method not allowed' }); }
    // the admin themselves (an admin already previewing may switch circles); for anyone else, nothing
    if (!admins.has(me.email)) { req.resume(); return send(res, 403, { error: 'only an admin can preview a circle' }); }
    const r = await readJsonBody(req);
    if (r.error) return send(res, r.error, { error: 'bad request' });
    const file = circles.get(), id = isPlainObject(r.body) && typeof r.body.circle === 'string' ? r.body.circle : '';
    if (!file.ok || !familyCirculos.CIRCLE_ID.test(id) || !hasOwn(file.circles, id)) return send(res, 404, { error: 'no such circle' });
    res.setHeader('Set-Cookie', PREVIEW_COOKIE + '=' + id + '; Path=/; Max-Age=43200; HttpOnly; SameSite=Strict' + secure);
    log('[family] circulos: ' + me.id + ' previews circle ' + id);
    return send(res, 200, { ok: true, preview: { id, name: file.circles[id].name } });
  }

  async function api(req, res, segs, me) {
    const method = req.method;
    const [, a, b, c, d] = segs;   // segs[0] is 'api'
    const n = segs.length;

    // Círculos, before any route: someone waiting gets nothing; a preview is read-only (leaving
    // it is a GET); a limited person only what LIMITED_API allows (default-deny)
    if (me.waiting) { if (!READ.includes(method)) req.resume(); return send(res, 403, { error: 'waiting for an admin to let you in', code: 'waiting' }); }
    if (a === 'family' && b === 'preview') return previewRoute(req, res, segs, me);
    if (me.readOnly && !READ.includes(method)) { req.resume(); return send(res, 403, { error: 'a preview is read-only', code: 'preview' }); }
    if (me.limited && !limitedAllowed(method, segs, me)) {
      if (!READ.includes(method)) req.resume();
      const rule = limitedRule(segs);
      return rule && rule.hidden ? send(res, 404, { error: 'not found' }) : send(res, 403, { error: 'not available', code: 'limited' });
    }

    if (a === 'ping' && n === 2 && method === 'GET') return send(res, 200, { status: 'ok', time: new Date().toISOString() });

    if (a === 'me' && n === 2) {
      if (method === 'GET') return send(res, 200, meView(me));
      if (method === 'PUT') {
        const r = await readJsonBody(req);
        if (r.error) return send(res, r.error, { error: 'bad request' });
        if (!isPlainObject(r.body)) return send(res, 400, { error: 'bad request' });
        // names come from the roster and the tree, and only an admin changes them
        // (PUT /api/family/members/<id>): a name here is refused, not ignored, so an
        // old page that still sends one says it was not saved
        if (r.body.name !== undefined) return send(res, 400, { error: 'names are set by an admin' });
        const patch = {};
        if (r.body.lang !== undefined) {
          if (!LANGS.includes(r.body.lang)) return send(res, 400, { error: 'bad language' });
          patch.lang = r.body.lang;
        }
        people.update(me.email, patch);
        return send(res, 200, meView(meOf(me.email)));
      }
      return send(res, 405, { error: 'method not allowed' });
    }

    // the whole roster: who signs in and who never will
    if (a === 'family' && n === 3 && b === 'people' && method === 'GET') {
      // a limited person: themselves, and the names of who wrote the notes they read; nobody
      // else's email, circles, tree person or birthday
      if (me.limited) {
        const need = config.enabled('recuerdos') ? recuerdos.noteAuthors(me) : new Set();
        const out = roster(false).filter(o => o.id === me.id || need.has(o.id)).map(o => {
          if (o.id === me.id) return o;
          const x = { id: o.id, name: o.name, signsIn: o.signsIn };
          if (o.nick) x.nick = o.nick;
          if (o.guest) x.guest = true;
          return x;
        });
        return send(res, 200, { people: out });
      }
      return send(res, 200, { people: roster(me.isAdmin) });
    }

    // Círculos: an admin's circles (vps/family-circulos.js)
    if (a === 'family' && b === 'circulos') return circulosRoute(req, res, segs, me);

    // admins add, rename, tie to the tree and remove members
    if (a === 'family' && b === 'members' && (n === 3 || n === 4)) {
      if (n === 3 && method !== 'POST') return send(res, 405, { error: 'method not allowed' });
      if (n === 4 && method !== 'PUT' && method !== 'DELETE') return send(res, 405, { error: 'method not allowed' });
      if (!me.isAdmin) return send(res, 403, { error: 'only an admin can change the members' });
      if (n === 4 && !MEMBER_ID.test(c)) return send(res, 404, { error: 'no such member' });
      if (method === 'DELETE') {
        if (people.byId(c)) return send(res, 409, { error: 'they sign in: take them out of Cloudflare Access instead' });
        if (!members.get(c)) return send(res, 404, { error: 'no such member' });
        members.drop(c);
        log('[family] a member removed by ' + me.id);
        return send(res, 200, { people: roster(true) });
      }
      const r = await readJsonBody(req);
      if (r.error) return send(res, r.error, { error: 'bad request' });
      let id = c;
      if (method === 'POST') {
        if (members.count() >= MAX_MEMBERS) return send(res, 400, { error: 'at most ' + MAX_MEMBERS + ' members' });
        const taken = new Set(people.all().map(p => p.id));
        do { id = 'p' + crypto.randomBytes(6).toString('hex'); } while (taken.has(id) || members.get(id));
      } else if (!members.get(id) && !people.byId(id)) return send(res, 404, { error: 'no such member' });
      const out = memberEdit(method === 'POST' ? null : id, r.body, members.get(id));
      if (out.error) return send(res, out.status, { error: out.error });
      members.put(id, out.rec);
      if (method === 'PUT' && r.body.name !== undefined) people.rename(id, out.rec.name);
      // what they may see is set (their circles, or everything): someone waiting is let in, after
      // the member is written, so they are never in without it
      if (method === 'PUT' && r.body.circles !== undefined && people.admit(id)) log('[family] circulos: ' + id + ' let in by ' + me.id);
      if (r.body.circles !== undefined) log('[family] circulos: what ' + id + ' may see changed by ' + me.id);
      log('[family] a member ' + (method === 'POST' ? 'added' : 'changed') + ' by ' + me.id);
      return send(res, 200, { id, people: roster(true) });
    }

    // admins pick a member's tree person by name
    if (a === 'family' && n === 3 && b === 'tree-search' && method === 'GET') {
      if (!me.isAdmin) return send(res, 403, { error: 'only an admin can search here' });
      const q = cleanText(new URL(req.url || '/', 'http://family.invalid').searchParams.get('q'), 80);
      const all = entries();
      const taken = new Map(all.filter(o => o.treeId).map(o => [o.treeId, o.id]));
      const results = tree.search(q, 20);
      // a nickname ("Sofi") finds the member's tree person too
      const fold = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
      const fq = fold(q);
      if (fq) {
        for (const o of all) {
          if (results.length >= 20 || !o.treeId || !o.member || !o.member.nick || !fold(o.member.nick).includes(fq) || results.some(r => r.id === o.treeId)) continue;
          const tp = tree.person(o.treeId);
          if (tp) results.push({ id: o.treeId, name: tp.name, by: tp.by, dy: tp.dy, dead: tp.dead, nick: o.member.nick });
        }
      }
      return send(res, 200, { tree: !!tree.get(), results: results.map(t => Object.assign(t, taken.has(t.id) ? { member: taken.get(t.id) } : {})) });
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
        apps: config.listed(cfg).map(app => ({ id: app.id, page: app.page, title: app.title, about: app.about, enabled: !!cfg.apps[app.id] })),
        links: cfg.links,
        hub: { photo: hubPhoto.photoUrl(), caption: cfg.hub.caption, focus: cfg.hub.focus }
      });
      if (method === 'GET') {
        const cfg = config.get();
        // a limited person: their apps alone; no link cards, no family photo
        if (me.limited) return send(res, 200, {
          apps: config.listed(cfg).filter(app => LIMITED_APPS.includes(app.id)).map(app => ({ id: app.id, page: app.page, title: app.title, about: app.about, enabled: !!cfg.apps[app.id] })),
          links: [], hub: { photo: null, caption: '', focus: cfg.hub.focus }
        });
        return send(res, 200, view(cfg));
      }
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
        if (b === me.id || mayActFor(me, b)) {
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

    // the tennis tournament, there only while the app is turned on
    if (a === 'family' && b === 'tenis') {
      if (!config.enabled('tenis')) return send(res, 404, { error: 'not found' });
      return tennis.handle(req, res, segs.slice(3), me);
    }
    // the Christmas play, likewise
    if (a === 'family' && b === 'navidad') {
      if (!config.enabled('navidad')) return send(res, 404, { error: 'not found' });
      return navidad.handle(req, res, segs.slice(3), me);
    }
    // the songbook, likewise
    if (a === 'family' && b === 'cancionero') {
      if (!config.enabled('cancionero')) { if (method !== 'GET' && method !== 'HEAD') req.resume(); return send(res, 404, { error: 'not found' }); }
      await songs.handle(req, res, segs.slice(3), me);
      // a song opened (or opened to edit): recorded for Actividad
      if (method === 'GET' && n === 5 && c === 'songs' && res.statusCode === 200) seen(req, me, 'cancionero', 'song', d);
      return;
    }
    // the photo albums, likewise
    if (a === 'family' && b === 'albumes') {
      if (!config.on('albumes')) { if (method !== 'GET' && method !== 'HEAD') req.resume(); return send(res, 404, { error: 'not found' }); }
      // a limited person: the covers of their albums (LIMITED_API lets only covers through); any other is not there
      if (me.limited && !recuerdos.coverAllowed(me, String(d || ''))) return send(res, 404, { error: 'not found' });
      return albums.handle(req, res, segs.slice(3), me);
    }
    // the recipes, likewise; never for a limited person (the gate above answered them already)
    if (a === 'family' && b === 'recetas') {
      if (!config.enabled('recetas') || me.limited) { if (method !== 'GET' && method !== 'HEAD') req.resume(); return send(res, 404, { error: 'not found' }); }
      return recetas.handle(req, res, segs.slice(3), me);
    }
    // the timeline of memories and its clips, likewise
    if (a === 'family' && b === 'recuerdos') {
      if (!config.enabled('recuerdos')) { if (method !== 'GET' && method !== 'HEAD') req.resume(); return send(res, 404, { error: 'not found' }); }
      return recuerdos.handle(req, res, segs.slice(3), me);
    }

    // the quiz, there only while the app is on (a limited person never gets here: LIMITED_API, hidden)
    if (a === 'family' && b === 'trivia') {
      if (!config.enabled('trivia')) { if (method !== 'GET' && method !== 'HEAD') req.resume(); return send(res, 404, { error: 'not found' }); }
      return trivia.handle(req, res, segs.slice(3), me);
    }

    // the hub's family photo: everyone signed in sees it, admins change it
    if (a === 'family' && b === 'hub') return hubPhoto.handle(req, res, segs.slice(3), me);

    // Actividad, the owner-only dashboard: for anyone else it is not there at all (404, never 403)
    if (a === 'family' && b === 'activity') {
      if (method !== 'GET' && method !== 'HEAD') req.resume();
      if (!me.canSeeActivity) return send(res, 404, { error: 'not found' });
      if (method !== 'GET') return send(res, 405, { error: 'method not allowed' });
      const range = new URL(req.url || '/', 'http://family.invalid').searchParams.get('range') || '30';
      if (!familyActivity.RANGES.hasOwnProperty(range)) return send(res, 400, { error: 'range is 7, 30, 90 or all' });
      await activity.flush();
      if (n === 3) return send(res, 200, familyActivity.summary({ store: activity, range, now: clock(), roster: activityRoster(), title: titleFn(), alias: activityAlias() }));
      if (n === 5 && c === 'people') {
        if (!MEMBER_ID.test(d || '')) return send(res, 404, { error: 'no such person' });
        const who = activityRoster().find(p => p.id === d) || null;
        const out = familyActivity.personVisits({ store: activity, range, now: clock(), id: d, title: titleFn(), alias: activityAlias() });
        if (!who && !out.visits.length) return send(res, 404, { error: 'no such person' });
        out.person = who ? { id: who.id, name: who.name, nick: who.nick, signsIn: who.signsIn, canSignIn: who.canSignIn } : { id: d, name: '?', gone: true };
        return send(res, 200, out);
      }
      return send(res, 404, { error: 'not found' });
    }

    // the pages' small beacon for Actividad: an album opened, a Navidad tab, a person in
    // the tree, a memory opened or its clip played, the page used again or left. Only
    // fixed values and checked ids are kept.
    if (a === 'family' && b === 'seen' && n === 3) {
      if (method !== 'POST') { if (method !== 'GET' && method !== 'HEAD') req.resume(); return send(res, 405, { error: 'method not allowed' }); }
      if (Number(req.headers['content-length'] || 0) > 1024) { req.resume(); return send(res, 413, { error: 'too large' }); }
      const r = await readJsonBody(req);
      if (r.error) return send(res, r.error, { error: 'bad request' });
      const v = r.body;
      const BEACON = { album: ['albumes', 'hub', 'recuerdos'], tab: ['navidad'], person: ['arbol'], foto: ['arbol'], fotos: ['arbol'], memory: ['recuerdos', 'hub'], play: ['recuerdos'], persona: ['recuerdos'], alive: familyActivity.APPS, end: familyActivity.APPS };
      if (!isPlainObject(v) || !BEACON.hasOwnProperty(v.k) || !BEACON[v.k].includes(v.a)) return send(res, 400, { error: 'bad beacon' });
      // an album opened (from the hub, Recuerdos or the old Álbumes page) and a memory from the hub's
      // "Un día como hoy" count for Recuerdos (an album: for Álbumes while Recuerdos is off, see seen())
      const app = v.k === 'album' ? 'albumes' : v.k === 'memory' ? 'recuerdos' : v.a;
      const ev = familyActivity.cleanEvent({ t: clock(), m: me.id, a: app, k: v.k, i: v.i, d: 'desktop' });
      if (!ev) return send(res, 400, { error: 'bad beacon' });
      if ((app === 'hub' || config.on(app)) && beaconOk(me.id)) seen(req, me, app, v.k, ev.i);
      res.statusCode = 204;
      res.setHeader('Cache-Control', 'no-store');
      return res.end();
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
      const me = meOf(who.email, req);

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
      // A page asked for on an older address: the same page on the site's own address
      // (a fixed host, never one taken from the request).
      if (canonicalHost && (req.method === 'GET' || req.method === 'HEAD') && !(pathname === '/api' || pathname.startsWith('/api/'))) {
        const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').toLowerCase().replace(/:\d+$/, '');
        if (oldHosts.has(host)) {
          const url = String(req.url || '/');
          res.writeHead(302, { Location: 'https://' + canonicalHost + (url.startsWith('/') ? url : '/'), 'Cache-Control': 'no-store' });
          return res.end();
        }
      }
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
  // who sees Actividad (the dashboard of who uses the site); unset: the admins
  const statsViewers = String(env.FAMILY_STATS_VIEWERS || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);

  let handler;
  const parentsActForKids = env.FAMILY_PARENTS_ACT_FOR_KIDS === '1';
  if (parentsActForKids) console.warn('[family] FAMILY_PARENTS_ACT_FOR_KIDS=1: a parent in the tree may save their own kids\' data.');
  try { handler = createHandler({ dataDir, verifier, admins, statsViewers, parentsActForKids }); }
  catch (e) { return fail(e.message); }
  const server = http.createServer(handler);
  server.on('error', (e) => fail(e.message));
  // Loopback only: cloudflared (and Cloudflare Access in front of it) is the way in.
  server.listen(port, '127.0.0.1', () => {
    console.log('Zavala family site running on 127.0.0.1:' + port + ' (Cloudflare Access team ' + access.teamName(team) + ', ' + admins.length + ' admin(s), Actividad for ' + (statsViewers.length ? statsViewers.length + ' viewer(s)' : 'the admins') + ')');
    verifier.preload();
  });
  return server;
}

module.exports = { LIMITED_API, LIMITED_APPS, main, createHandler, APP_MANIFEST, FAMILY_HOST, FAMILY_OLD_HOSTS, injectPage, pageAssets, cleanLink, defaultName, membersStore, CATALOG, HUB, STATS_PAGE };
