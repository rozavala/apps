// @ts-check
// vps/family-activity.js and its routes in vps/family-site.js: Actividad, the
// owner-only dashboard of who uses zavalaguzman.com. The event store on its
// own (what is kept, day files in Pacific time, the size guard, retention, a
// failing disk), visits and time from events, and the real handler on a bare
// http server (127.0.0.1, a random port) over a temporary data folder, with
// Cloudflare Access played by tests/helpers/fake-access.js: what is recorded and
// what is not, the beacon, who may see the dashboard (404 for everyone else),
// and the titles it shows. Every person, email, song and album is invented.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const zlib = require('zlib');
const FS = require('../../vps/family-site.js');
const ACT = require('../../vps/family-activity.js');
const access = require('../../vps/cf-access.js');
const FA = require('../helpers/fake-access.js');

const REPO = path.join(__dirname, '..', '..');
const ORGANIZER = 'organiza@example.com';     // a viewer (FAMILY_STATS_VIEWERS)
const ADMIN = 'admin.dos@example.com';        // an admin who is not on the viewers' list
const ANA = 'ana.prueba@example.com';
const LUIS = 'luis.ejemplo@example.com';
const key = FA.makeKey('act');
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const IPAD = 'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
const ANDROID_TAB = 'Mozilla/5.0 (Linux; Android 14; SM-X200) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36';
const ANDROID_PHONE = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36';
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36';

const M1 = 'p0000000000a1', M2 = 'p0000000000b2';
const at = (iso) => Date.parse(iso);
const MIN = 60000;

// ---------------------------------------------------------------
// Pure pieces
// ---------------------------------------------------------------
test.describe('the pieces', () => {
  test('a coarse device from the User-Agent, and only two letters of country', () => {
    expect(ACT.deviceOf(IPHONE)).toBe('phone');
    expect(ACT.deviceOf(ANDROID_PHONE)).toBe('phone');
    expect(ACT.deviceOf(IPAD)).toBe('tablet');
    expect(ACT.deviceOf(ANDROID_TAB)).toBe('tablet');
    expect(ACT.deviceOf(MAC)).toBe('desktop');
    expect(ACT.deviceOf('')).toBe('desktop');
    expect(ACT.deviceOf(undefined)).toBe('desktop');
    expect(ACT.countryOf('cl')).toBe('CL');
    expect(ACT.countryOf(' US ')).toBe('US');
    for (const bad of ['', 'XX', 'T1', 'USA', '1A', 'C', '<s>', undefined]) expect(ACT.countryOf(bad), String(bad)).toBe('');
  });

  test('an event keeps only fixed values and checked ids', () => {
    const t = at('2026-12-05T20:00:00Z');
    expect(ACT.cleanEvent({ t, m: M1, a: 'hub', k: 'page', d: 'phone', c: 'CL', ip: '10.0.0.1', ua: IPHONE, q: 'x=1', body: 'hola' }))
      .toEqual({ t, m: M1, a: 'hub', k: 'page', d: 'phone', c: 'CL' });
    expect(ACT.cleanEvent({ t, m: M1, a: 'hub', k: 'page', i: 'anything', d: 'toaster' })).toEqual({ t, m: M1, a: 'hub', k: 'page', d: 'desktop' });
    expect(ACT.cleanEvent({ t, m: M1, a: 'cancionero', k: 'song', i: 'la-ronda' })).toMatchObject({ i: 'la-ronda' });
    expect(ACT.cleanEvent({ t, m: M1, a: 'navidad', k: 'tab', i: 'guion' })).toMatchObject({ i: 'guion' });
    expect(ACT.cleanEvent({ t, m: M1, a: 'arbol', k: 'person', i: 'I12' })).toMatchObject({ i: 'I12' });
    const bad = [
      { t, m: 'nobody', a: 'hub', k: 'page' }, { t, m: M1, a: 'banco', k: 'page' }, { t, m: M1, a: 'hub', k: 'typed' },
      { t: 'now', m: M1, a: 'hub', k: 'page' }, { t, m: M1, a: 'cancionero', k: 'song' },
      { t, m: M1, a: 'cancionero', k: 'song', i: 'Mi canción favorita' }, { t, m: M1, a: 'navidad', k: 'tab', i: 'secret' },
      { t, m: M1, a: 'arbol', k: 'person', i: '../../x' }, null, 'x'
    ];
    for (const b of bad) expect(ACT.cleanEvent(b), JSON.stringify(b)).toBeNull();
  });

  test('days are Pacific days, across midnight and daylight saving', () => {
    expect(ACT.dayOf(at('2026-12-06T07:59:59Z'))).toBe('2026-12-05');   // 23:59 PST
    expect(ACT.dayOf(at('2026-12-06T08:00:00Z'))).toBe('2026-12-06');   // 00:00 PST
    expect(ACT.dayOf(at('2026-07-04T06:59:00Z'))).toBe('2026-07-03');   // 23:59 PDT
    expect(ACT.dayOf(at('2026-07-04T07:00:00Z'))).toBe('2026-07-04');
    expect(ACT.addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(ACT.addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(ACT.rangeDays('7', '2026-12-06', null)).toEqual({ from: '2026-11-30', to: '2026-12-06' });
    expect(ACT.rangeDays('all', '2026-12-06', '2026-10-01')).toEqual({ from: '2026-10-01', to: '2026-12-06' });
    expect(ACT.rangeDays('365', '2026-12-06', null)).toBeNull();
  });
});

test.describe('visits and time', () => {
  const ev = (m, iso, k = 'page', a = 'hub', d = 'phone') => ({ t: at(iso), m, a, k, d });

  test('a gap over 30 minutes starts a new visit; within it, the same visit', () => {
    const v = ACT.deriveVisits([
      ev(M1, '2026-12-05T18:00:00Z'), ev(M1, '2026-12-05T18:29:00Z', 'song', 'cancionero'),   // 29 min later: same visit
      ev(M1, '2026-12-05T19:00:00Z'),                                                          // 31 min later: a new one
      ev(M1, '2026-12-05T19:30:00Z')                                                           // exactly 30: same
    ]);
    expect(v.length).toBe(2);
    const [late, early] = v;   // newest first
    expect(early.ms).toBe(29 * MIN);
    expect(early.events.length).toBe(2);
    expect(late.ms).toBe(30 * MIN);
  });

  test('a single event counts a minute; people are kept apart; order does not matter', () => {
    const v = ACT.deriveVisits([ev(M2, '2026-12-05T18:10:00Z'), ev(M1, '2026-12-05T18:05:00Z'), ev(M1, '2026-12-05T18:00:00Z')]);
    expect(v.map(x => [x.m, x.ms])).toEqual([[M2, MIN], [M1, 5 * MIN]]);
  });

  test('the time of a visit splits between its apps and adds up to the visit', () => {
    const m = 'p0123456789ab', t = Date.parse('2026-12-05T20:00:00Z'), MIN = 60000;
    const e = (min, a, k) => ({ t: t + min * MIN, m, a, k, d: 'phone' });
    const [v] = ACT.deriveVisits([e(0, 'hub', 'page'), e(2, 'recuerdos', 'page'), e(12, 'recuerdos', 'end'), e(13, 'arbol', 'page'), e(18, 'arbol', 'end')]);
    expect(ACT.appTimes(v)).toEqual({ hub: 2 * MIN, recuerdos: 11 * MIN, arbol: 5 * MIN });
    expect(ACT.cleanEvent({ t, m, a: 'arbol', k: 'foto', i: 'I12', d: 'phone' })).toMatchObject({ k: 'foto', i: 'I12' });
    expect(ACT.cleanEvent({ t, m, a: 'arbol', k: 'fotos', i: 'https://photos.app.goo.gl/x', d: 'phone' })).toBeNull();
    const [one] = ACT.deriveVisits([e(0, 'hub', 'page')]);
    expect(ACT.appTimes(one)).toEqual({ hub: MIN });
  });

  test('"end" closes an open visit, but after a long gap it starts nothing', () => {
    const v = ACT.deriveVisits([ev(M1, '2026-12-05T18:00:00Z'), ev(M1, '2026-12-05T18:20:00Z', 'end'), ev(M1, '2026-12-05T21:00:00Z', 'end')]);
    expect(v.length).toBe(1);
    expect(v[0].ms).toBe(20 * MIN);
    // "alive" (the page used again) does start one
    expect(ACT.deriveVisits([ev(M1, '2026-12-05T18:00:00Z'), ev(M1, '2026-12-05T21:00:00Z', 'alive')]).length).toBe(2);
  });

  test('a visit across Pacific midnight counts once, on the day it started; the most used device wins', () => {
    const v = ACT.deriveVisits([
      { t: at('2026-12-06T07:50:00Z'), m: M1, a: 'hub', k: 'page', d: 'tablet', c: 'US' },   // 23:50 PST on the 5th
      { t: at('2026-12-06T08:10:00Z'), m: M1, a: 'arbol', k: 'page', d: 'phone' },            // 00:10 on the 6th
      { t: at('2026-12-06T08:15:00Z'), m: M1, a: 'arbol', k: 'person', i: 'I1', d: 'phone' }
    ]);
    expect(v.length).toBe(1);
    expect(v[0]).toMatchObject({ day: '2026-12-05', ms: 25 * MIN, device: 'phone', country: 'US' });
  });
});

// ---------------------------------------------------------------
// The store
// ---------------------------------------------------------------
test.describe('the store', () => {
  let tmp = '';
  test.beforeEach(() => { tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'family-activity-')); });
  test.afterEach(() => { fs.rmSync(tmp, { recursive: true, force: true }); });

  test('events wait in memory and go to one JSONL file per Pacific day', async () => {
    const clock = { t: at('2026-12-06T08:30:00Z') };
    const s = ACT.create({ dataDir: tmp, now: () => clock.t, flushMs: -1, log: () => {} });
    expect(s.record({ t: at('2026-12-06T07:59:00Z'), m: M1, a: 'hub', k: 'page', d: 'phone' })).toBe(true);
    expect(s.record({ t: at('2026-12-06T08:01:00Z'), m: M1, a: 'navidad', k: 'tab', i: 'dia', d: 'phone' })).toBe(true);
    expect(s.record({ t: at('2026-12-06T08:01:00Z'), m: M1, a: 'hub', k: 'typed', i: 'hola' })).toBe(false);
    expect(fs.existsSync(path.join(tmp, '_activity'))).toBe(false);   // nothing on disk until the write
    await s.flush();
    const dir = path.join(tmp, '_activity');
    expect(fs.readdirSync(dir).sort()).toEqual(['2026-12-05.jsonl', '2026-12-06.jsonl']);
    const lines = fs.readFileSync(path.join(dir, '2026-12-06.jsonl'), 'utf8').trim().split('\n');
    expect(lines.map(l => JSON.parse(l))).toEqual([{ t: at('2026-12-06T08:01:00Z'), m: M1, a: 'navidad', k: 'tab', i: 'dia', d: 'phone' }]);
    expect(s.read('2026-12-05', '2026-12-06').length).toBe(2);
    expect(s.read('2026-12-06', '2026-12-06').length).toBe(1);
    expect(s.firstDay()).toBe('2026-12-05');
    // appends, never rewrites
    s.record({ t: at('2026-12-06T09:00:00Z'), m: M2, a: 'hub', k: 'page', d: 'desktop' });
    await s.flush();
    expect(fs.readFileSync(path.join(dir, '2026-12-06.jsonl'), 'utf8').trim().split('\n').length).toBe(2);
    expect(s.read('2026-12-06', '2026-12-06').length).toBe(2);
  });

  test('a day file stops growing at its size limit, and says so once', async () => {
    const logs = [];
    const s = ACT.create({ dataDir: tmp, now: () => at('2026-12-06T20:00:00Z'), flushMs: -1, maxDayBytes: 400, log: (m) => logs.push(m) });
    for (let i = 0; i < 20; i++) s.record({ t: at('2026-12-06T20:00:00Z') + i, m: M1, a: 'hub', k: 'page', d: 'phone' });
    await s.flush();
    for (let i = 0; i < 5; i++) s.record({ t: at('2026-12-06T21:00:00Z') + i, m: M1, a: 'hub', k: 'page', d: 'phone' });
    await s.flush();
    expect(fs.statSync(path.join(tmp, '_activity', '2026-12-06.jsonl')).size).toBeLessThanOrEqual(400);
    expect(logs.filter(l => /is full/.test(l)).length).toBe(1);
    expect(s.stats().dropped).toBeGreaterThan(0);
  });

  test('files older than about 400 days are deleted, at start and once a day', async () => {
    const dir = path.join(tmp, '_activity');
    fs.mkdirSync(dir);
    for (const d of ['2025-10-01', '2025-11-01', '2025-11-02', '2026-12-01']) fs.writeFileSync(path.join(dir, d + '.jsonl'), '');
    fs.writeFileSync(path.join(dir, 'notes.txt'), 'not ours');
    const clock = { t: at('2026-12-06T20:00:00Z') };   // 400 days before the 6th: 2025-11-01
    const s = ACT.create({ dataDir: tmp, now: () => clock.t, flushMs: -1, log: () => {} });
    expect(fs.readdirSync(dir).sort()).toEqual(['2025-11-01.jsonl', '2025-11-02.jsonl', '2026-12-01.jsonl', 'notes.txt']);
    clock.t = at('2026-12-08T20:00:00Z');   // two days on: the next write prunes again
    s.record({ t: clock.t, m: M1, a: 'hub', k: 'page', d: 'phone' });
    await s.flush();
    expect(fs.readdirSync(dir).sort()).toEqual(['2026-12-01.jsonl', '2026-12-08.jsonl', 'notes.txt']);
  });

  test('a disk that fails never throws: it is logged, and the store keeps going', async () => {
    fs.writeFileSync(path.join(tmp, '_activity'), 'a file where the folder should be');
    const logs = [];
    const s = ACT.create({ dataDir: tmp, now: () => at('2026-12-06T20:00:00Z'), flushMs: -1, log: (m) => logs.push(m) });
    expect(s.record({ t: at('2026-12-06T20:00:00Z'), m: M1, a: 'hub', k: 'page', d: 'phone' })).toBe(true);
    await s.flush();   // resolves, never rejects
    expect(logs.some(l => /\[activity\] could not write/.test(l))).toBe(true);
    expect(s.read('2026-12-01', '2026-12-31')).toEqual([]);
    expect(s.stats().failed).toBeGreaterThan(0);
  });

  test('a hand-edited line that is not a clean event is skipped when read', async () => {
    const dir = path.join(tmp, '_activity');
    fs.mkdirSync(dir);
    const good = { t: at('2026-12-06T20:00:00Z'), m: M1, a: 'hub', k: 'page', d: 'phone' };
    fs.writeFileSync(path.join(dir, '2026-12-06.jsonl'), JSON.stringify(good) + '\nnot json\n' + JSON.stringify({ t: 1, m: 'x' }) + '\n' + JSON.stringify(Object.assign({}, good, { ip: '10.0.0.9' })) + '\n');
    const s = ACT.create({ dataDir: tmp, now: () => at('2026-12-06T20:00:00Z'), flushMs: -1, log: () => {} });
    expect(s.read('2026-12-06', '2026-12-06')).toEqual([good, good]);
  });
});

// ---------------------------------------------------------------
// On the family site
// ---------------------------------------------------------------
const TREE = {
  v: 1, imp: null, cfg: { map: {} },
  P: { T1: { g: 'Ana', s: 'Prueba', e: [['BIRT', '10 JAN 1950']] }, T2: { g: 'Luis', s: 'Ejemplo' }, T3: { g: 'Rosa', s: 'Prueba' } },
  F: {}
};
function writeTree(dataDir) {
  const dir = path.join(dataDir, '_household');
  fs.mkdirSync(dir, { recursive: true });
  const d = zlib.gzipSync(Buffer.from(JSON.stringify(TREE))).toString('base64');
  fs.writeFileSync(path.join(dir, 'family_tree_1.json'), JSON.stringify({ i: 1, ts: 1000, d }));
  fs.writeFileSync(path.join(dir, 'family_tree.json'), JSON.stringify({ v: 2, ts: 1000, parts: 1, enc: 'gzip64', len: d.length, people: 3 }));
}

/** @type {any} */ let jwks;
test.beforeAll(async () => { jwks = await FA.jwksServer([key]); });
test.afterAll(async () => { await new Promise(r => jwks.server.close(r)); });

/** @param {{ viewers?: string[], admins?: string[], logs?: string[] }} [o] */
async function start(o = {}) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'family-act-site-'));
  writeTree(dataDir);
  const clock = { now: new Date('2026-12-05T20:00:00Z') };
  const verifier = access.createVerifier({ team: FA.TEAM, aud: FA.AUD, certsUrl: jwks.url });
  const logs = o.logs || [];
  const server = http.createServer(FS.createHandler({ openDoor: true,
    dataDir, rootDir: REPO, verifier, admins: o.admins || [ORGANIZER, ADMIN], statsViewers: o.viewers,
    log: (m) => logs.push(m), now: () => clock.now, activity: { flushMs: -1 }
  }));
  await new Promise(r => server.listen(0, '127.0.0.1', () => r(null)));
  const base = 'http://127.0.0.1:' + /** @type {any} */ (server.address()).port;
  function req(method, url, x = {}) {
    const headers = Object.assign({}, x.headers || {});
    if (x.as) headers['cf-access-jwt-assertion'] = FA.sign(key, { email: x.as });
    let body = x.body;
    if (body !== undefined) { body = typeof body === 'string' ? body : JSON.stringify(body); headers['content-type'] = headers['content-type'] || 'application/json'; }
    return fetch(base + url, { method, headers, body });
  }
  const json = async (method, url, x) => { const r = await req(method, url, x); return { status: r.status, body: await r.json().catch(() => null) }; };
  const raw = () => {
    const dir = path.join(dataDir, '_activity');
    if (!fs.existsSync(dir)) return '';
    return fs.readdirSync(dir).filter(f => f.endsWith('.jsonl')).sort().map(f => fs.readFileSync(path.join(dir, f), 'utf8')).join('');
  };
  const events = () => raw().split('\n').filter(Boolean).map(l => JSON.parse(l));
  const close = async () => { await new Promise(r => server.close(r)); fs.rmSync(dataDir, { recursive: true, force: true }); };
  return { dataDir, clock, req, json, raw, events, close, logs };
}

test.describe('recording on the family site', () => {
  test.describe.configure({ mode: 'serial' });
  /** @type {any} */ let S;
  const ids = /** @type {Record<string, string>} */ ({});

  test.beforeAll(async () => {
    S = await start({ viewers: [ORGANIZER] });
    ids.org = (await S.json('GET', '/api/me', { as: ORGANIZER })).body.id;
    ids.ana = (await S.json('GET', '/api/me', { as: ANA })).body.id;
    await S.json('PUT', '/api/family/config', { as: ADMIN, body: { apps: { cancionero: true, navidad: true, albumes: true } } });
    // a song (through the app) and an album (a file, as the app keeps it)
    const r = await S.json('POST', '/api/family/cancionero/songs', { as: ANA, body: { kind: 'cancion', title: 'La ronda del patio', body: '[G]Canta la [C]ronda' } });
    expect(r.status).toBe(200);
    ids.song = r.body.song.id;
    fs.mkdirSync(path.join(S.dataDir, '_albumes', 'albums'), { recursive: true });
    fs.writeFileSync(path.join(S.dataDir, '_albumes', 'albums', 'verano-2019.json'), JSON.stringify({ v: 1, id: 'verano-2019', title: 'Verano en el lago' }));
  });
  test.afterAll(async () => { await S.close(); });

  test('a page load is one small event: who, which page, device and country, nothing else', async () => {
    await S.json('GET', '/api/family/activity', { as: ORGANIZER });   // writes out what came before
    const before = S.events().length;
    const r = await S.req('GET', '/?utm_source=correo&q=Mi+secreto', { as: ANA, headers: { 'user-agent': IPHONE, 'cf-ipcountry': 'CL', 'x-forwarded-for': '203.0.113.7', 'cf-connecting-ip': '203.0.113.7' } });
    expect(r.status).toBe(200);
    await S.req('GET', '/cancionero.html', { as: ANA, headers: { 'user-agent': IPAD } });
    await S.json('GET', '/api/family/activity', { as: ORGANIZER });
    const evs = S.events().slice(before);
    expect(evs).toEqual([
      { t: S.clock.now.getTime(), m: ids.ana, a: 'hub', k: 'page', d: 'phone', c: 'CL' },
      { t: S.clock.now.getTime(), m: ids.ana, a: 'cancionero', k: 'page', d: 'tablet' }
    ]);
    const text = S.raw();
    for (const never of ['203.0.113.7', '127.0.0.1', 'iPhone', 'Mozilla', 'utm_source', 'secreto', ANA, 'ana.prueba']) expect(text, never).not.toContain(never);
  });

  test('not recorded: files, health checks, the service worker, HEAD, other API calls, the dashboard itself', async () => {
    await S.json('GET', '/api/family/activity', { as: ORGANIZER });
    const before = S.events().length;
    for (const u of ['/js/auth.js', '/css/familia.css', '/js/familia.js', '/icons/icon.svg', '/api/ping', '/sw.js', '/manifest.json', '/api/me',
      '/api/family/config', '/api/family/people', '/api/family/cancionero', '/api/family/cancionero/today', '/nope.html']) {
      await S.req('GET', u, { as: ANA });
    }
    await S.req('HEAD', '/', { as: ANA });
    await S.req('GET', '/actividad.html', { as: ORGANIZER });
    await S.req('GET', '/js/actividad.js', { as: ORGANIZER });
    await S.req('GET', '/api/family/activity/people/' + ids.ana, { as: ORGANIZER });
    await S.req('GET', '/actividad.html', { as: ANA });   // a 404 for her, and not recorded either
    await S.json('GET', '/api/family/activity', { as: ORGANIZER });
    expect(S.events().slice(before)).toEqual([]);
  });

  test('an opened song is recorded by its id; a missing one is not', async () => {
    await S.json('GET', '/api/family/activity', { as: ORGANIZER });
    const before = S.events().length;
    expect((await S.req('GET', '/api/family/cancionero/songs/' + ids.song, { as: ANA })).status).toBe(200);
    expect((await S.req('GET', '/api/family/cancionero/songs/no-such-song', { as: ANA })).status).toBe(404);
    expect((await S.req('GET', '/api/family/cancionero/songs/' + ids.song + '/history', { as: ORGANIZER })).status).toBe(200);
    await S.json('GET', '/api/family/activity', { as: ORGANIZER });
    expect(S.events().slice(before)).toEqual([{ t: S.clock.now.getTime(), m: ids.ana, a: 'cancionero', k: 'song', i: ids.song, d: 'desktop' }]);
  });

  test('the beacon takes an album, a Navidad tab, a person in the tree, alive and end: fixed values only', async () => {
    await S.json('GET', '/api/family/activity', { as: ORGANIZER });
    const before = S.events().length;
    const ok = [{ a: 'albumes', k: 'album', i: 'verano-2019' }, { a: 'hub', k: 'album', i: 'verano-2019', extra: 'dropped' },
      { a: 'navidad', k: 'tab', i: 'guion' }, { a: 'arbol', k: 'person', i: 'T1' }, { a: 'cancionero', k: 'alive' }, { a: 'hub', k: 'end', i: 'ignored' }];
    for (const b of ok) expect((await S.req('POST', '/api/family/seen', { as: ANA, body: b, headers: { 'user-agent': ANDROID_PHONE } })).status, JSON.stringify(b)).toBe(204);
    const bad = [{ a: 'navidad', k: 'tab', i: 'Mi texto' }, { a: 'banco', k: 'alive' }, { a: 'hub', k: 'page' }, { a: 'arbol', k: 'song', i: 'x' },
      { a: 'albumes', k: 'album', i: 'Álbum con espacios' }, { a: 'hub', k: 'typed', i: 'hola' }, [], 'texto'];
    for (const b of bad) expect((await S.req('POST', '/api/family/seen', { as: ANA, body: b })).status, JSON.stringify(b)).toBe(400);
    expect((await S.req('GET', '/api/family/seen', { as: ANA })).status).toBe(405);
    expect((await S.req('POST', '/api/family/seen', { body: ok[0] })).status).toBe(403);   // signed out: nothing
    expect((await S.req('POST', '/api/family/seen', { as: ANA, body: ok[0], headers: { origin: 'https://elsewhere.example' } })).status).toBe(403);
    await S.json('GET', '/api/family/activity', { as: ORGANIZER });
    const t = S.clock.now.getTime();
    expect(S.events().slice(before)).toEqual([
      { t, m: ids.ana, a: 'albumes', k: 'album', i: 'verano-2019', d: 'phone' },
      { t, m: ids.ana, a: 'albumes', k: 'album', i: 'verano-2019', d: 'phone' },   // from the hub's "Recuerdos": counts for Álbumes
      { t, m: ids.ana, a: 'navidad', k: 'tab', i: 'guion', d: 'phone' },
      { t, m: ids.ana, a: 'arbol', k: 'person', i: 'T1', d: 'phone' },
      { t, m: ids.ana, a: 'cancionero', k: 'alive', d: 'phone' },
      { t, m: ids.ana, a: 'hub', k: 'end', d: 'phone' }
    ]);
    expect(S.raw()).not.toContain('dropped');
  });

  test('an app that is off records nothing from the beacon', async () => {
    await S.json('PUT', '/api/family/config', { as: ADMIN, body: { apps: { navidad: false } } });
    await S.json('GET', '/api/family/activity', { as: ORGANIZER });
    const before = S.events().length;
    expect((await S.req('POST', '/api/family/seen', { as: ANA, body: { a: 'navidad', k: 'tab', i: 'dia' } })).status).toBe(204);
    await S.json('GET', '/api/family/activity', { as: ORGANIZER });
    expect(S.events().slice(before)).toEqual([]);
    await S.json('PUT', '/api/family/config', { as: ADMIN, body: { apps: { navidad: true } } });
  });

  test('the dashboard: totals, days, people (and who never came), apps, items with their titles', async () => {
    // Luis signs in later; Rosa is on the roster with an email and never comes; Tito has no email
    await S.json('POST', '/api/family/members', { as: ADMIN, body: { name: 'Rosa Prueba', email: 'rosa@example.com' } });
    await S.json('POST', '/api/family/members', { as: ADMIN, body: { name: 'Tito Prueba', nick: 'Tito' } });
    S.clock.now = new Date('2026-12-05T21:00:00Z');
    ids.luis = (await S.json('GET', '/api/me', { as: LUIS })).body.id;
    await S.req('GET', '/albumes.html', { as: LUIS, headers: { 'user-agent': MAC, 'cf-ipcountry': 'US' } });
    await S.req('POST', '/api/family/seen', { as: LUIS, body: { a: 'albumes', k: 'album', i: 'verano-2019' } });
    await S.req('POST', '/api/family/seen', { as: LUIS, body: { a: 'albumes', k: 'album', i: 'borrado' } });   // an album no longer there
    const r = await S.json('GET', '/api/family/activity?range=7', { as: ORGANIZER });
    expect(r.status).toBe(200);
    const d = r.body;
    expect(d).toMatchObject({ range: '7', from: '2026-11-29', to: '2026-12-05', tz: 'America/Los_Angeles' });
    expect(d.days.length).toBe(7);
    expect(d.days[6]).toEqual({ day: '2026-12-05', visits: 2, people: 2 });
    expect(d.totals).toEqual({ people: 2, visits: 2, minutes: 2 });   // two one-moment visits: a minute each
    const ana = d.people.find(p => p.id === ids.ana), luis = d.people.find(p => p.id === ids.luis);
    expect(luis).toMatchObject({ visits: 1, minutes: 1, apps: ['albumes'], device: 'desktop', lastSeen: Date.parse('2026-12-05T21:00:00Z') });
    expect(ana.apps).toEqual(['hub', 'arbol', 'navidad', 'cancionero', 'albumes']);
    const rosa = d.people.find(p => p.name === 'Rosa Prueba'), tito = d.people.find(p => p.name === 'Tito Prueba');
    expect(rosa).toMatchObject({ never: true, canSignIn: true, visits: 0, lastSeen: null });
    expect(tito).toMatchObject({ never: true, canSignIn: false, nick: 'Tito' });
    expect(d.people.find(p => p.id === ids.org)).toMatchObject({ never: true });   // looking at the dashboard is not coming in
    expect(d.apps[0]).toMatchObject({ app: 'albumes', visits: 2, people: 2 });
    // titles resolved from their stores; the tab has none; a gone album says so
    expect(d.items.song).toEqual([{ app: 'cancionero', kind: 'song', id: ids.song, opens: 1, people: 1, title: 'La ronda del patio' }]);
    expect(d.items.album[0]).toEqual({ app: 'albumes', kind: 'album', id: 'verano-2019', opens: 3, people: 2, title: 'Verano en el lago' });
    expect(d.items.album[1]).toMatchObject({ id: 'borrado', gone: true });
    expect(d.items.person).toEqual([{ app: 'arbol', kind: 'person', id: 'T1', opens: 1, people: 1, title: 'Ana Prueba' }]);
    expect(d.items.tab).toEqual([{ app: 'navidad', kind: 'tab', id: 'guion', opens: 1, people: 1 }]);
    // no emails in the dashboard's answer
    expect(JSON.stringify(d)).not.toContain('@');
    for (const bad of ['365', 'x']) expect((await S.req('GET', '/api/family/activity?range=' + bad, { as: ORGANIZER })).status).toBe(400);
  });

  test("one person's visits: newest first, what they opened, titles, duplicates folded", async () => {
    S.clock.now = new Date('2026-12-05T21:20:00Z');
    await S.req('GET', '/api/family/cancionero/songs/' + ids.song, { as: LUIS });
    await S.req('GET', '/api/family/cancionero/songs/' + ids.song, { as: LUIS });   // a reload
    const r = await S.json('GET', '/api/family/activity/people/' + ids.luis + '?range=30', { as: ORGANIZER });
    expect(r.status).toBe(200);
    expect(r.body.person).toMatchObject({ id: ids.luis, signsIn: true });
    expect(r.body.visits.length).toBe(1);
    const v = r.body.visits[0];
    expect(v).toMatchObject({ minutes: 20, device: 'desktop', country: 'US' });
    expect(v.steps.map(s => [s.a, s.k, s.title || s.i || ''])).toEqual([
      ['albumes', 'page', ''], ['albumes', 'album', 'Verano en el lago'], ['albumes', 'album', 'borrado'], ['cancionero', 'song', 'La ronda del patio']
    ]);
    expect(v.steps[2].gone).toBe(true);
    expect((await S.req('GET', '/api/family/activity/people/p999999999999', { as: ORGANIZER })).status).toBe(404);
    expect((await S.req('GET', '/api/family/activity/people/../../_people', { as: ORGANIZER })).status).toBe(404);
  });

  test('a failing disk never fails a request', async () => {
    // the folder becomes a file: every write fails from now on
    await S.json('GET', '/api/family/activity', { as: ORGANIZER });
    const dir = path.join(S.dataDir, '_activity');
    fs.rmSync(dir, { recursive: true, force: true });
    fs.writeFileSync(dir, 'not a folder');
    for (const u of ['/', '/cancionero.html', '/api/family/cancionero/songs/' + ids.song]) expect((await S.req('GET', u, { as: ANA })).status, u).toBe(200);
    expect((await S.req('POST', '/api/family/seen', { as: ANA, body: { a: 'hub', k: 'alive' } })).status).toBe(204);
    const r = await S.json('GET', '/api/family/activity', { as: ORGANIZER });
    expect(r.status).toBe(200);
    expect(r.body.totals.visits).toBe(0);
    expect(S.logs.some(l => /\[activity\] could not write/.test(l))).toBe(true);
    fs.rmSync(dir);
  });
});

test.describe('who may see Actividad', () => {
  test('FAMILY_STATS_VIEWERS set: only those; everyone else, admins included, gets 404 everywhere', async () => {
    const S = await start({ viewers: [' Organiza@Example.com '] });
    try {
      for (const who of [ADMIN, ANA]) {
        for (const [m, u] of [['GET', '/actividad.html'], ['GET', '/js/actividad.js'], ['GET', '/css/actividad.css'], ['GET', '/api/family/activity'],
          ['GET', '/api/family/activity?range=all'], ['GET', '/api/family/activity/people/p0000000000a1'], ['POST', '/api/family/activity'], ['DELETE', '/api/family/activity'], ['GET', '/api/family/activity/x']]) {
          expect((await S.req(m, u, { as: who })).status, who + ' ' + m + ' ' + u).toBe(404);
        }
        const me = (await S.json('GET', '/api/me', { as: who })).body;
        expect(me.canSeeActivity, who).toBeUndefined();
        const hub = await (await S.req('GET', '/', { as: who })).text();
        expect(hub).not.toContain('canSeeActivity');
      }
      expect((await S.req('GET', '/actividad.html', { as: ORGANIZER })).status).toBe(200);
      expect((await S.req('GET', '/js/actividad.js', { as: ORGANIZER })).status).toBe(200);
      expect((await S.req('GET', '/api/family/activity', { as: ORGANIZER })).status).toBe(200);
      expect((await S.req('POST', '/api/family/activity', { as: ORGANIZER, body: {} })).status).toBe(405);
      expect((await S.json('GET', '/api/me', { as: ORGANIZER })).body.canSeeActivity).toBe(true);
      const page = await (await S.req('GET', '/actividad.html', { as: ORGANIZER })).text();
      expect(page).toContain('canSeeActivity');
      // signed out: 403 before anything, like every other page
      expect((await S.req('GET', '/actividad.html')).status).toBe(403);
    } finally { await S.close(); }
  });

  test('FAMILY_STATS_VIEWERS unset or empty: the admins', async () => {
    for (const viewers of [undefined, [], ['', ' ']]) {
      const S = await start({ viewers, admins: [ADMIN] });
      try {
        expect((await S.req('GET', '/api/family/activity', { as: ADMIN })).status).toBe(200);
        expect((await S.req('GET', '/actividad.html', { as: ADMIN })).status).toBe(200);
        expect((await S.req('GET', '/api/family/activity', { as: ANA })).status).toBe(404);
        expect((await S.req('GET', '/actividad.html', { as: ANA })).status).toBe(404);
      } finally { await S.close(); }
    }
  });

  test('main() reads FAMILY_STATS_VIEWERS; the household server knows nothing of it', () => {
    const src = fs.readFileSync(path.join(REPO, 'vps', 'family-site.js'), 'utf8');
    expect(src).toMatch(/env\.FAMILY_STATS_VIEWERS/);
    // the household server (ZS_SITE unset) never loads the family site or its recording
    const server = fs.readFileSync(path.join(REPO, 'vps', 'server.js'), 'utf8');
    expect(server).not.toMatch(/family-activity|activity/);
    const household = server.slice(server.indexOf('function startHousehold'));
    expect(household).not.toContain('family-site');
  });
});
