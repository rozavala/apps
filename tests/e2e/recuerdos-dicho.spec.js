// @ts-check
// Recuerdos' "¿Dónde se dice…?" in a browser: the search box also finds the
// moments where something is said (the tapes' transcripts, on the server),
// a card says «ñipas» se dice en 0:12, and a tap on the time opens the
// moment's sheet with its clip playing from there. The page is the real file
// with the tags the family server writes into it, and its /api/... calls are
// answered by the real handler on 127.0.0.1 over a temporary folder (as in
// tests/e2e/recuerdos.spec.js). The tapes and the transcript lines are
// invented; the clip is ffmpeg's test pattern (20 seconds, made here; without
// ffmpeg, made-up bytes and the playing is not checked). Nothing reaches
// Google: the browser cannot resolve any outside host.
//
// DICHO_SHOTS=<folder> also saves screenshots (a phone: the search, the sheet).
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const zlib = require('zlib');
const { execFileSync } = require('child_process');
const FS = require('../../vps/family-site.js');
const access = require('../../vps/cf-access.js');
const FA = require('../helpers/fake-access.js');
const D = require('../../vps/family-recuerdos-dicho.js');

const REPO = path.join(__dirname, '..', '..');
const PAGE = fs.readFileSync(path.join(REPO, 'recuerdos.html'), 'utf8');
const ADMIN = 'organiza@example.com';
const ANA = 'ana.prueba@example.com';
const SHOTS = process.env.DICHO_SHOTS || '';
const NOW = new Date('2026-12-07T20:00:00Z');
const key = FA.makeKey('dicho-e2e');

const TREE = { v: 1, imp: null, cfg: { map: {} }, P: { I1: { g: 'Ana', s: 'Prueba', e: [] } }, F: {} };
const TAPES = {
  'cinta-01': {
    v: 1, id: 'cinta-01', title: 'Cinta 1', collection: 'Videos de prueba', duration: 900,
    segments: [
      { id: 'cinta-01-01', start: 0, end: 300, date: { y: 1994, m: 12, d: 7 }, place: 'Ñipas',
        summary: 'Asado de verano en el campo. Los primos juegan a la pelota.', people: [{ name: 'Ana', tree: 'I1' }, 'Luis'], tags: ['verano'], clip: 'cinta-01-01.mp4', poster: 'cinta-01-01.jpg' },
      { id: 'cinta-01-02', start: 300, end: 600, date: { y: 1994, m: 12, d: 24, label: 'Nochebuena de 1994' }, place: 'Santiago',
        summary: 'La Nochebuena en casa de los abuelos. Llega el Viejito Pascuero.', people: ['Abuela Rosa'], tags: ['navidad'], clip: 'cinta-01-02.mp4', poster: 'cinta-01-02.jpg' },
      { id: 'cinta-01-03', start: 600, end: 900, date: { y: 1995, m: 1 }, place: 'Lago Azul',
        summary: 'Paseo en bote por el lago.', people: ['Luis'], tags: ['paseo'], clip: 'cinta-01-03.mp4' }
    ]
  }
};
// invented lines: "Ñipas" is said in the second and third moments (the first is in Ñipas by its place)
const SECRET = 'Quirquincho';
const TRANSCRIPT = [
  '0:00:05 Hola, hola, ¿está grabando?',
  '0:00:09 Saluden a la cámara.',
  '0:05:12 Mañana nos vamos a Ñipas, dijo el ' + SECRET + '.',
  '0:05:16 A Ñipas, sí.',
  '0:05:18 ¿Quién trae la torta?',
  '0:10:03 Desde aquí se ve Ñipas.',
  '0:10:15 Y ahí está el ' + SECRET + ' remando.'
].join('\n');

const MEDIA = fs.mkdtempSync(path.join(os.tmpdir(), 'dicho-media-'));
// removed when the worker ends, not in afterAll: a worker may be given more of this file's tests after it
process.on('exit', () => { fs.rmSync(MEDIA, { recursive: true, force: true }); });
let haveMedia = false;
try {
  const ff = (args) => execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y'].concat(args), { stdio: 'ignore', timeout: 20000 });
  ff(['-f', 'lavfi', '-i', 'testsrc=size=160x120:rate=5', '-t', '20', '-pix_fmt', 'yuv420p', '-c:v', 'libx264', '-preset', 'ultrafast', '-movflags', '+faststart', path.join(MEDIA, 'clip.mp4')]);
  ff(['-f', 'lavfi', '-i', 'gradients=size=320x240:c0=0xF2C14E:c1=0x7A3B26:seed=4', '-frames:v', '1', '-q:v', '5', path.join(MEDIA, 'p0.jpg')]);
  ff(['-f', 'lavfi', '-i', 'smptehdbars=size=320x240', '-frames:v', '1', '-q:v', '5', path.join(MEDIA, 'p1.jpg')]);
  haveMedia = true;
} catch { haveMedia = false; }

/** @type {any} */ let jwks;
test.beforeAll(async () => { jwks = await FA.jwksServer([key]); });
test.afterAll(async () => { await new Promise(r => jwks.server.close(r)); });

async function shot(page, name) {
  if (!SHOTS) return;
  await page.evaluate(async () => { await document.fonts.ready; });
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: path.join(SHOTS, name) });
}

async function site(o = {}) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dicho-e2e-'));
  const put = (rel, data) => { const f = path.join(dataDir, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, Buffer.isBuffer(data) || typeof data === 'string' ? data : JSON.stringify(data, null, 1)); };
  const d = zlib.gzipSync(Buffer.from(JSON.stringify(TREE))).toString('base64');
  put('_household/family_tree_1.json', JSON.stringify({ i: 1, ts: 7, d }));
  put('_household/family_tree.json', JSON.stringify({ v: 2, ts: 7, parts: 1, enc: 'gzip64', len: d.length, people: 1 }));
  for (const id of Object.keys(TAPES)) put('_recuerdos/videos/' + id + '.json', TAPES[id]);
  const clip = haveMedia ? fs.readFileSync(path.join(MEDIA, 'clip.mp4')) : Buffer.concat([Buffer.from([0, 0, 0, 0x20]), Buffer.from('ftypisom'), Buffer.alloc(400, 1)]);
  for (const s of TAPES['cinta-01'].segments) put('_recuerdos/clips/' + s.clip, clip);
  if (haveMedia) { put('_recuerdos/posters/cinta-01-01.jpg', fs.readFileSync(path.join(MEDIA, 'p0.jpg'))); put('_recuerdos/posters/cinta-01-02.jpg', fs.readFileSync(path.join(MEDIA, 'p1.jpg'))); }
  if (o.transcripts !== false) put('_recuerdos/transcripts/cinta-01.txt', TRANSCRIPT);

  const verifier = access.createVerifier({ team: FA.TEAM, aud: FA.AUD, certsUrl: jwks.url });
  const server = http.createServer(FS.createHandler({ openDoor: true, dataDir, rootDir: REPO, verifier, admins: [ADMIN], log: () => {}, now: () => NOW, activity: { flushMs: -1 } }));
  await new Promise(r => server.listen(0, '127.0.0.1', () => r(null)));
  const base = 'http://127.0.0.1:' + /** @type {any} */ (server.address()).port;
  async function call(method, url, as, body) {
    const h = { 'cf-access-jwt-assertion': FA.sign(key, { email: as }) };
    if (body !== undefined) h['content-type'] = 'application/json';
    const r = await fetch(base + url, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
    const out = { status: r.status, body: await r.json() };
    if (r.status !== 200) throw new Error(method + ' ' + url + ': ' + r.status + ' ' + JSON.stringify(out.body));
    return out;
  }
  await call('GET', '/api/me', ADMIN);
  await call('PUT', '/api/family/config', ADMIN, { apps: { recuerdos: true } });
  await call('POST', '/api/family/members', ADMIN, { treeId: 'I1', email: ANA });
  await call('GET', '/api/me', ANA);
  const asked = /** @type {string[]} */ ([]);
  const answers = /** @type {string[]} */ ([]);
  return {
    asked, answers,
    close: async () => { await new Promise(r => server.close(r)); fs.rmSync(dataDir, { recursive: true, force: true }); },
    async open(page, as, url = '/recuerdos.html') {
      await page.route(/tail57521e\.ts\.net/, r => r.abort());
      await page.context().route(/^https:\/\/([a-z0-9.-]*\.)?(google|googleapis|gstatic|googleusercontent)\.com\//, r => r.abort());
      await page.clock.setFixedTime(NOW);
      const me = (await call('GET', '/api/me', as)).body;
      const tags = { id: me.id, name: me.name, named: me.named, lang: me.lang, isAdmin: me.isAdmin, treeId: me.treeId };
      await page.route('**/recuerdos.html*', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: FS.injectPage(PAGE, tags) }));
      await page.route('**/api/**', async (route) => {
        const req = route.request(), u = new URL(req.url()), h = req.headers();
        if (u.pathname.endsWith('/recuerdos/dicho')) asked.push(u.searchParams.get('q') || '');
        const headers = { 'cf-access-jwt-assertion': FA.sign(key, { email: as }) };
        for (const k of ['content-type', 'range', 'if-range', 'if-none-match']) if (h[k]) headers[k] = h[k];
        const body = req.method() === 'GET' || req.method() === 'HEAD' ? undefined : req.postDataBuffer() || undefined;
        const r = await fetch(base + u.pathname + u.search, { method: req.method(), headers, body });
        const buf = Buffer.from(await r.arrayBuffer());
        if (u.pathname.startsWith('/api/family/recuerdos') && !u.pathname.includes('/clip/') && !u.pathname.includes('/poster/')) answers.push(buf.toString('utf8'));
        const out = {};
        for (const k of ['content-type', 'content-length', 'content-range', 'accept-ranges', 'etag']) { const v = r.headers.get(k); if (v) out[k] = v; }
        return route.fulfill({ status: r.status, headers: out, body: buf });
      });
      await page.goto(url);
      return me;
    }
  };
}

test.describe('Recuerdos: ¿dónde se dice…?', () => {
  /** @type {any} */ let S;
  test.afterEach(async () => { if (S) await S.close(); S = null; });

  test('a phone: the search finds what is said; a time opens the clip playing from there', async ({ page }) => {
    S = await site();
    await page.setViewportSize({ width: 360, height: 780 });
    await S.open(page, ANA);
    await expect(page.locator('.rc-card')).toHaveCount(3);
    // two letters: no search by what is said
    await page.locator('#rc-q').fill('ñz');
    await expect(page.locator('.rc-none')).toBeVisible();
    await page.waitForTimeout(500);
    expect(S.asked).toEqual([]);
    await page.locator('#rc-q').fill('ÑIPAS');
    // the place matches first, in the timeline; then the moments where it is said, best first
    const said = page.locator('#rc-d-said');
    await expect(said.locator('.rc-dh span')).toHaveText('Se dice en estos videos');
    await expect(page.locator('#rc-d-1990 .rc-card .rc-title')).toHaveText(['Asado de verano en el campo']);
    await expect(said.locator('.rc-card .rc-title')).toHaveText(['La Nochebuena en casa de los abuelos', 'Paseo en bote por el lago']);
    await expect(page.locator('#rc-count')).toHaveText('1 de 3 recuerdos · 2 más por lo que se dice');
    // the line repeats what was typed, never what is said
    const noche = said.locator('.rc-card', { hasText: 'Nochebuena' }).locator('.rc-said');
    await expect(noche).toHaveText('«ÑIPAS» se dice en 0:12');
    await expect(said.locator('.rc-card', { hasText: 'Paseo' }).locator('.rc-said')).toHaveText('«ÑIPAS» se dice en 0:03');
    await expect(page.locator('#rc-d-1990 .rc-said')).toHaveCount(0);
    expect(S.asked).toEqual(['ÑIPAS']);
    await expect(page.locator('body')).not.toContainText(SECRET);
    await expect(page.locator('body')).not.toContainText('Mañana nos vamos');
    for (const a of S.answers) expect(a).not.toContain(SECRET);
    // phone-sized: nothing sideways, a big target
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    const t = noche.getByRole('button', { name: 'Ver desde 0:12' });
    expect(await t.evaluate(e => e.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
    await said.scrollIntoViewIfNeeded();
    await shot(page, 'dicho-phone-search.png');
    // the time: the sheet, the clip from 0:12, playing; the address has the moment
    await t.click();
    const sheet = page.locator('dialog.rc-sheet');
    await expect(sheet).toBeVisible();
    await expect(page).toHaveURL(/#v-cinta-01-02$/);
    await expect(sheet.locator('h2')).toHaveText('La Nochebuena en casa de los abuelos');
    const video = sheet.locator('video');
    await expect(video).toHaveAttribute('src', '/api/family/recuerdos/clip/cinta-01-02.mp4#t=12');
    await expect(sheet.locator('.rc-said')).toHaveText('«ÑIPAS» se dice en 0:12');
    if (haveMedia) {
      await expect.poll(() => video.evaluate(v => /** @type {HTMLVideoElement} */ (v).currentTime)).toBeGreaterThanOrEqual(12);
      await expect.poll(() => video.evaluate(v => !(/** @type {HTMLVideoElement} */ (v).paused))).toBe(true);
      expect(await video.evaluate(v => /** @type {HTMLVideoElement} */ (v).currentTime)).toBeLessThan(18);
      await video.evaluate(v => { /** @type {HTMLVideoElement} */ (v).pause(); /** @type {HTMLVideoElement} */ (v).currentTime = 1; });
      // the time on the sheet moves the clip back there
      await sheet.getByRole('button', { name: 'Ver desde 0:12' }).click();
      await expect.poll(() => video.evaluate(v => /** @type {HTMLVideoElement} */ (v).currentTime)).toBeGreaterThanOrEqual(12);
      await video.evaluate(v => /** @type {HTMLVideoElement} */ (v).pause());
    }
    const box = await sheet.boundingBox();
    expect(box && Math.round(box.width)).toBe(360);
    await shot(page, 'dicho-phone-sheet.png');
    // Back closes it, to the card it came from
    await page.goBack();
    await expect(sheet).toBeHidden();
    await expect(page).toHaveURL(/\/recuerdos\.html\?q=[^#]+$/);
    // a card opened by its title: from the start, with the times on the sheet
    await said.locator('.rc-card', { hasText: 'Paseo' }).locator('.rc-open').click();
    await expect(sheet.locator('video')).toHaveAttribute('src', '/api/family/recuerdos/clip/cinta-01-03.mp4');
    await expect(sheet.locator('.rc-said')).toHaveText('«ÑIPAS» se dice en 0:03');
    await sheet.getByRole('button', { name: 'Cerrar' }).click();
    // the same words again: asked once
    await page.locator('#rc-q').fill('ñipas');
    await expect(said.locator('.rc-card')).toHaveCount(2);
    await expect(noche).toHaveText('«ñipas» se dice en 0:12');
    expect(S.asked).toEqual(['ÑIPAS']);
    // English, with one tap
    await page.getByRole('button', { name: 'EN' }).click();
    await expect(said.locator('.rc-dh span')).toHaveText('Said in these videos');
    await expect(noche).toHaveText('“ñipas” is said at 0:12');
    await expect(page.locator('#rc-count')).toHaveText('1 of 3 memories · 2 more by what is said');
    // the other filters still apply: a place leaves out the moments said elsewhere
    await page.locator('#rc-place').selectOption('Ñipas');
    await expect(said).toHaveCount(0);
    await expect(page.locator('.rc-card .rc-title')).toHaveText(['Asado de verano en el campo']);
  });

  test('only what is said matches: no "nothing found"; a word said in no moment: the usual message', async ({ page }) => {
    S = await site();
    await page.setViewportSize({ width: 1000, height: 900 });
    await S.open(page, ANA, '/recuerdos.html?q=torta');
    await expect(page.locator('#rc-d-said .rc-card .rc-title')).toHaveText(['La Nochebuena en casa de los abuelos']);
    await expect(page.locator('#rc-d-said .rc-said')).toHaveText('«torta» se dice en 0:18');
    await expect(page.locator('.rc-none')).toHaveCount(0);
    await expect(page.locator('#rc-count')).toHaveText('0 de 3 recuerdos · 1 más por lo que se dice');
    await page.locator('#rc-q').fill('elefante');
    await expect(page.locator('.rc-none')).toBeVisible();
    await expect(page.locator('#rc-d-said')).toHaveCount(0);
    // words said in two different moments only: none
    await page.locator('#rc-q').fill('torta remando');
    await expect(page.locator('.rc-none')).toBeVisible();
    // a blocked word (an invented one here): the usual "nothing" and no reason given
    D.BLOCK.words.add('torta');
    try {
      await page.locator('#rc-q').fill('la torta');
      await expect.poll(() => S.asked.includes('la torta')).toBe(true);
      await expect(page.locator('.rc-none')).toBeVisible();
      await expect(page.locator('.rc-none p')).toHaveText('Ningún recuerdo con eso. Prueba con otra palabra, otra persona u otro lugar.');
      await expect(page.locator('#rc-d-said')).toHaveCount(0);
    } finally { D.BLOCK.words.delete('torta'); }
  });

  test('no transcripts on the server: the search never asks', async ({ page }) => {
    S = await site({ transcripts: false });
    await page.setViewportSize({ width: 1000, height: 900 });
    await S.open(page, ANA);
    await page.locator('#rc-q').fill('torta');
    await expect(page.locator('.rc-none')).toBeVisible();
    await page.locator('#rc-q').press('Enter');
    await expect(page.locator('.rc-none')).toBeVisible();
    expect(S.asked).toEqual([]);
  });
});
