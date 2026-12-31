// @ts-check
// Recuerdos' "Lo que recuerda la familia" in a browser: under a moment anyone
// signed in tells a memory the whole family then reads there, with a time in
// the clip when the video was at a point (a chip that plays from there); its
// author edits or deletes it; an admin hides anyone's in one tap; a card says
// how many; the front shows the latest few (a set-apart moment's only with its
// switch on); "Corregir un dato" stays the private suggestion. The page is the
// real file with the tags the family server writes into it, and its /api/...
// calls are answered by the real handler on 127.0.0.1 over a temporary folder
// (as in tests/e2e/recuerdos-dicho.spec.js). People, tapes and words are
// invented; the clip is ffmpeg's test pattern (made here; without ffmpeg,
// made-up bytes and the time chip's playing is not checked). Nothing reaches
// Google or the sync server: those hosts are aborted.
//
// NOTAS_SHOTS=<folder> also saves screenshots (a phone, 360 px wide).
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

const REPO = path.join(__dirname, '..', '..');
const PAGE = fs.readFileSync(path.join(REPO, 'recuerdos.html'), 'utf8');
const ADMIN = 'organiza@example.com';
const ANA = 'ana.prueba@example.com';
const LUIS = 'luis.ejemplo@example.com';
const SHOTS = process.env.NOTAS_SHOTS || '';
const NOW = new Date('2026-12-07T20:00:00Z');
const key = FA.makeKey('notas-e2e');
const R = '/api/family/recuerdos';

const TREE = { v: 1, imp: null, cfg: { map: {} }, P: { I1: { g: 'Ana', s: 'Prueba', e: [] }, I2: { g: 'Luis', s: 'Ejemplo', e: [] } }, F: {} };
const TAPE = {
  v: 1, id: 'cinta-01', title: 'Cinta 1', collection: 'Videos de prueba', duration: 900,
  segments: [
    { id: 'cinta-01-01', start: 0, end: 300, date: { y: 1994, m: 12, d: 7 }, place: 'Ñipas',
      summary: 'Asado de verano en el campo. Los primos juegan a la pelota.', people: [{ name: 'Ana', tree: 'I1' }, 'Tío Beto'], tags: ['verano'], clip: 'cinta-01-01.mp4', poster: 'cinta-01-01.jpg' },
    { id: 'cinta-01-02', start: 300, end: 600, date: { y: 1995, m: 2, d: 3 }, place: 'Lago Azul', summary: 'Paseo en bote por el lago.', people: ['Luis'], tags: ['paseo'], clip: 'cinta-01-02.mp4' },
    { id: 'cinta-01-03', start: 600, end: 900, date: { y: 1991, m: 3, d: 2 }, place: 'Puerto Ejemplo', summary: 'Los papás en el puerto.', people: [], tags: ['viaje'], clip: 'cinta-01-03.mp4', aparte: 'viajes-papas' }
  ]
};

const MEDIA = fs.mkdtempSync(path.join(os.tmpdir(), 'notas-media-'));
// removed when the worker ends, not in afterAll: a worker may be given more of this file's tests after it
process.on('exit', () => { fs.rmSync(MEDIA, { recursive: true, force: true }); });
let haveMedia = false;
try {
  const ff = (args) => execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y'].concat(args), { stdio: 'ignore', timeout: 20000 });
  ff(['-f', 'lavfi', '-i', 'testsrc=size=160x120:rate=5', '-t', '20', '-pix_fmt', 'yuv420p', '-c:v', 'libx264', '-preset', 'ultrafast', '-movflags', '+faststart', path.join(MEDIA, 'clip.mp4')]);
  ff(['-f', 'lavfi', '-i', 'gradients=size=320x240:c0=0xF2C14E:c1=0x7A3B26:seed=4', '-frames:v', '1', '-q:v', '5', path.join(MEDIA, 'p0.jpg')]);
  haveMedia = true;
} catch { haveMedia = false; }

/** @type {any} */ let jwks;
test.beforeAll(async () => { jwks = await FA.jwksServer([key]); });
test.afterAll(async () => { await new Promise(r => jwks.server.close(r)); });

async function shot(page, name, el) {
  if (!SHOTS) return;
  await page.evaluate(async () => { await document.fonts.ready; });
  fs.mkdirSync(SHOTS, { recursive: true });
  if (el) await el.screenshot({ path: path.join(SHOTS, name) });
  else await page.screenshot({ path: path.join(SHOTS, name) });
}

async function site() {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'notas-e2e-'));
  const put = (rel, data) => { const f = path.join(dataDir, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, Buffer.isBuffer(data) || typeof data === 'string' ? data : JSON.stringify(data, null, 1)); };
  const d = zlib.gzipSync(Buffer.from(JSON.stringify(TREE))).toString('base64');
  put('_household/family_tree_1.json', JSON.stringify({ i: 1, ts: 7, d }));
  put('_household/family_tree.json', JSON.stringify({ v: 2, ts: 7, parts: 1, enc: 'gzip64', len: d.length, people: 2 }));
  put('_recuerdos/videos/cinta-01.json', TAPE);
  const clip = haveMedia ? fs.readFileSync(path.join(MEDIA, 'clip.mp4')) : Buffer.concat([Buffer.from([0, 0, 0, 0x20]), Buffer.from('ftypisom'), Buffer.alloc(400, 1)]);
  for (const s of TAPE.segments) put('_recuerdos/clips/' + s.clip, clip);
  if (haveMedia) put('_recuerdos/posters/cinta-01-01.jpg', fs.readFileSync(path.join(MEDIA, 'p0.jpg')));

  const clock = { now: NOW };
  const verifier = access.createVerifier({ team: FA.TEAM, aud: FA.AUD, certsUrl: jwks.url });
  const server = http.createServer(FS.createHandler({ openDoor: true, dataDir, rootDir: REPO, verifier, admins: [ADMIN], log: () => {}, now: () => clock.now, activity: { flushMs: -1 } }));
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
  await call('POST', '/api/family/members', ADMIN, { treeId: 'I2', email: LUIS });
  await call('GET', '/api/me', ANA);
  await call('GET', '/api/me', LUIS);
  return {
    call, clock, dataDir,
    close: async () => { await new Promise(r => server.close(r)); fs.rmSync(dataDir, { recursive: true, force: true }); },
    async open(page, as, url = '/recuerdos.html') {
      await page.route(/tail57521e\.ts\.net/, r => r.abort());
      await page.context().route(/^https:\/\/([a-z0-9.-]*\.)?(google|googleapis|gstatic|googleusercontent)\.com\//, r => r.abort());
      await page.clock.setFixedTime(clock.now);
      const me = (await call('GET', '/api/me', as)).body;
      const tags = { id: me.id, name: me.name, named: me.named, lang: me.lang, isAdmin: me.isAdmin, treeId: me.treeId };
      await page.route('**/recuerdos.html*', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: FS.injectPage(PAGE, tags) }));
      await page.route('**/api/**', async (route) => {
        const req = route.request(), u = new URL(req.url()), h = req.headers();
        const headers = { 'cf-access-jwt-assertion': FA.sign(key, { email: as }) };
        for (const k of ['content-type', 'range', 'if-range', 'if-none-match']) if (h[k]) headers[k] = h[k];
        const body = req.method() === 'GET' || req.method() === 'HEAD' ? undefined : req.postDataBuffer() || undefined;
        const r = await fetch(base + u.pathname + u.search, { method: req.method(), headers, body });
        const buf = Buffer.from(await r.arrayBuffer());
        const out = {};
        for (const k of ['content-type', 'content-length', 'content-range', 'accept-ranges', 'etag']) { const v = r.headers.get(k); if (v) out[k] = v; }
        return route.fulfill({ status: r.status, headers: out, body: buf });
      });
      await page.goto(url);
      return me;
    }
  };
}

test.describe('Recuerdos: lo que recuerda la familia', () => {
  /** @type {any} */ let S;
  test.afterEach(async () => { if (S) await S.close(); S = null; });

  test('a phone: tell a memory at a point of the video, read it, play from its time; edit it, delete it', async ({ page }) => {
    S = await site();
    await page.setViewportSize({ width: 360, height: 780 });
    await S.open(page, ANA, '/recuerdos.html#v-cinta-01-01');
    const sheet = page.locator('dialog.rc-sheet');
    await expect(sheet.locator('h2')).toHaveText('Asado de verano en el campo');
    const notas = sheet.locator('.rc-notas');
    await expect(notas.locator('h3')).toHaveText('Lo que recuerda la familia');
    await expect(notas.locator('.rc-hnote')).toContainText('Nadie ha contado nada todavía');
    // two different things, said plainly: a memory for all, a correction for an admin
    await expect(notas.getByRole('button', { name: 'Contar un recuerdo' })).toBeVisible();
    await expect(notas.locator('.rc-nwho')).toHaveText('Lo verá toda la familia.');
    const help = sheet.locator('.rc-help');
    await expect(help.getByRole('button', { name: 'Corregir un dato' })).toBeVisible();
    await expect(help.locator('.rc-hnote')).toContainText('solo lo ve un administrador');
    // the video at a point: the form offers that time
    const video = sheet.locator('video');
    if (haveMedia) {
      await video.evaluate(v => new Promise(res => { const el = /** @type {HTMLVideoElement} */ (v); if (el.readyState >= 1) res(null); else el.addEventListener('loadedmetadata', () => res(null), { once: true }); }));
      await video.evaluate(v => { /** @type {HTMLVideoElement} */ (v).currentTime = 7.4; });
      await expect.poll(() => video.evaluate(v => Math.floor(/** @type {HTMLVideoElement} */ (v).currentTime))).toBe(7);
    }
    await notas.getByRole('button', { name: 'Contar un recuerdo' }).click();
    const ta = notas.locator('#rc-ntext');
    await expect(ta).toBeFocused();
    await expect(notas.getByText('Lo verá toda la familia, con tu nombre.')).toBeVisible();
    // nothing typed: said
    await notas.getByRole('button', { name: 'Publicar' }).click();
    await expect(notas.locator('.fam-msg.err')).toHaveText('Escribe tu recuerdo.');
    const words = 'Ese perro se llamaba Canela.\nEra de la vecina y siempre se metía al asado. <b>no es negrita</b>';
    await ta.fill(words);
    await expect(notas.locator('#rc-ncount')).toHaveText(words.length + ' de 1000');
    await expect(notas.locator('.fam-msg.err')).toHaveCount(0);
    if (haveMedia) await expect(notas.getByLabel('En el minuto 0:07 del video')).toBeChecked();
    await shot(page, 'notas-phone-form.png');
    await notas.getByRole('button', { name: 'Publicar' }).click();
    await expect(notas.locator('.rc-nmsg')).toHaveText('Gracias. Ya lo puede leer toda la familia.');
    const item = notas.locator('.rc-nota');
    await expect(item).toHaveCount(1);
    await expect(item.locator('.rc-nby')).toHaveText('Ana Prueba · 7 dic 2026');
    // plain text: line breaks kept, nothing taken as HTML
    await expect(item.locator('.rc-ntext')).toHaveText(words);
    await expect(item.locator('.rc-ntext b')).toHaveCount(0);
    expect(await item.locator('.rc-ntext').evaluate(e => getComputedStyle(e).whiteSpace)).toBe('pre-line');
    await expect(item.getByRole('button', { name: 'Editar' })).toBeVisible();
    await expect(item.getByRole('button', { name: 'Ocultar' })).toHaveCount(0);   // not an admin
    if (haveMedia) {
      // the time chip plays the clip from there
      const chip = item.getByRole('button', { name: 'Ver desde 0:07' });
      await expect(chip).toHaveText('0:07');
      await video.evaluate(v => { /** @type {HTMLVideoElement} */ (v).pause(); /** @type {HTMLVideoElement} */ (v).currentTime = 1; });
      await chip.click();
      await expect.poll(() => video.evaluate(v => /** @type {HTMLVideoElement} */ (v).currentTime)).toBeGreaterThanOrEqual(7);
      await video.evaluate(v => /** @type {HTMLVideoElement} */ (v).pause());
      expect(await chip.evaluate(e => e.getBoundingClientRect().height)).toBeGreaterThanOrEqual(36);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    await notas.scrollIntoViewIfNeeded();
    await shot(page, 'notas-phone-sheet.png');

    // edit: its words (the time kept), "editado"
    S.clock.now = new Date(NOW.getTime() + 3600000);
    await item.getByRole('button', { name: 'Editar' }).click();
    const et = notas.locator('#rc-netext');
    await expect(et).toBeFocused();
    await et.fill('Ese perro se llamaba Canela. Era de la vecina.');
    await notas.getByRole('button', { name: 'Guardar' }).click();
    await expect(notas.locator('.rc-nmsg')).toHaveText('Guardado.');
    await expect(item.locator('.rc-ntext')).toHaveText('Ese perro se llamaba Canela. Era de la vecina.');
    await expect(item.locator('.rc-nby')).toHaveText('Ana Prueba · 7 dic 2026 · editado');
    if (haveMedia) await expect(item.locator('.rc-ntime')).toHaveText('0:07');

    // the card says how many; the front, the latest
    await sheet.getByRole('button', { name: 'Cerrar' }).click();
    await expect(sheet).toBeHidden();
    const card = page.locator('.rc-card[data-id="v-cinta-01-01"]');
    await expect(card.locator('.rc-ncount')).toHaveText('1 recuerdo de la familia');
    await shot(page, 'notas-phone-card.png', card);
    const latest = page.locator('.rc-latest');
    await expect(latest.locator('h2')).toHaveText('Lo último que contó la familia');
    await expect(latest.locator('.rc-ltext')).toHaveText(['«Ese perro se llamaba Canela. Era de la vecina.»']);
    await expect(latest.locator('.rc-lby')).toHaveText(['Ana Prueba · Asado de verano en el campo']);
    await latest.scrollIntoViewIfNeeded();
    await shot(page, 'notas-phone-front.png');

    // delete: asked first; then gone, here and on the card
    await latest.locator('.rc-lnote').first().click();
    await expect(sheet).toBeVisible();
    await notas.getByRole('button', { name: 'Borrar', exact: true }).click();
    await expect(notas.locator('.rc-nq')).toHaveText('¿Borrar tu recuerdo?');
    await expect(notas.getByRole('button', { name: 'No', exact: true })).toBeFocused();
    await notas.getByRole('button', { name: 'No', exact: true }).click();
    await expect(notas.locator('.rc-nota')).toHaveCount(1);
    await expect(notas.locator('.rc-nq')).toHaveCount(0);
    await expect(notas.getByRole('button', { name: 'Borrar', exact: true })).toBeFocused();
    await notas.getByRole('button', { name: 'Borrar', exact: true }).click();
    await notas.getByRole('button', { name: 'Sí, borrar' }).click();
    await expect(notas.locator('.rc-nmsg')).toHaveText('Borrado.');
    await expect(notas.locator('.rc-nota')).toHaveCount(0);
    await sheet.getByRole('button', { name: 'Cerrar' }).click();
    await expect(card.locator('.rc-ncount')).toHaveCount(0);
    await expect(page.locator('.rc-latest')).toHaveCount(0);
    // a copy of the file before each write
    expect(fs.readdirSync(path.join(S.dataDir, '_recuerdos', 'history', '_notas', 'v-cinta-01-01')).length).toBe(2);
  });

  test('someone else\'s: read only; an admin hides it in one tap, and then the family no longer sees it', async ({ page, browser }) => {
    S = await site();
    const luis = await S.call('POST', R + '/notas/v-cinta-01-02', LUIS, { text: 'Ese día llovió toda la tarde y volvimos empapados.' });
    const id = luis.body.id;
    await S.call('POST', R + '/notas/v-cinta-01-02', LUIS, { text: 'El bote era del tío Beto.' });
    await page.setViewportSize({ width: 360, height: 780 });
    // Ana: reads Luis's, cannot change it
    await S.open(page, ANA, '/recuerdos.html#v-cinta-01-02');
    const notas = page.locator('dialog.rc-sheet .rc-notas');
    await expect(notas.locator('.rc-nota')).toHaveCount(2);
    await expect(notas.locator('.rc-nota').first().locator('.rc-nby b')).toHaveText('Luis Ejemplo');
    await expect(notas.locator('.rc-nbtn')).toHaveCount(0);
    await expect(notas.locator('.rc-ntime')).toHaveCount(0);   // written with no time

    // the admin: Ocultar, one tap
    const ctx = await browser.newContext({ viewport: { width: 360, height: 780 } });
    const ap = await ctx.newPage();
    await S.open(ap, ADMIN, '/recuerdos.html#v-cinta-01-02');
    const an = ap.locator('dialog.rc-sheet .rc-notas');
    const first = an.locator('.rc-nota[data-nota="' + id + '"]');
    await expect(first.getByRole('button', { name: 'Ocultar' })).toBeVisible();
    await expect(first.getByRole('button', { name: 'Editar' })).toHaveCount(0);   // an admin does not change someone's words
    await first.getByRole('button', { name: 'Ocultar' }).click();
    await expect(an.locator('.rc-nmsg')).toHaveText('Oculto: ya no lo ve la familia.');
    await expect(first.locator('.rc-nhid')).toHaveText('Oculto: solo lo ven los administradores');
    await expect(first.getByRole('button', { name: 'Mostrar' })).toBeVisible();
    await an.scrollIntoViewIfNeeded();
    await shot(ap, 'notas-phone-admin.png');
    await ctx.close();

    // the family: gone (and its count with it)
    await page.reload();
    await expect(notas.locator('.rc-nota')).toHaveCount(1);
    await expect(notas.locator('.rc-ntext')).toHaveText('El bote era del tío Beto.');
    await page.locator('dialog.rc-sheet').getByRole('button', { name: 'Cerrar' }).click();
    await expect(page.locator('.rc-card[data-id="v-cinta-01-02"] .rc-ncount')).toHaveText('1 recuerdo de la familia');
  });

  test('a set-apart moment\'s notes stay with it: on the front only with its switch on', async ({ page }) => {
    S = await site();
    await S.call('POST', R + '/notas/v-cinta-01-03', LUIS, { text: 'En ese puerto compraron el mantel azul.' });
    S.clock.now = new Date(NOW.getTime() + 60000);
    await S.call('POST', R + '/notas/v-cinta-01-02', LUIS, { text: 'El bote era del tío Beto.' });
    await page.setViewportSize({ width: 360, height: 780 });
    await S.open(page, ANA);
    const latest = page.locator('.rc-latest');
    await expect(latest.locator('.rc-ltext')).toHaveText(['«El bote era del tío Beto.»']);
    await page.getByLabel(/Incluir viajes de los papás/).check();
    await expect(latest.locator('.rc-ltext')).toHaveText(['«El bote era del tío Beto.»', '«En ese puerto compraron el mantel azul.»']);
    await expect(page.locator('.rc-card[data-id="v-cinta-01-03"] .rc-ncount')).toHaveText('1 recuerdo de la familia');
    await page.getByLabel(/Incluir viajes de los papás/).uncheck();
    await expect(latest.locator('.rc-ltext')).toHaveCount(1);
  });
});
