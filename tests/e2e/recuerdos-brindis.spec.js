// @ts-check
// Recuerdos in a browser: the hub's "Un día como hoy" (the viewer's own day,
// the nearest day within 3 when nothing is of this very day, then this month,
// then one of the day; "y N más" to Recuerdos filtered to that day) and "Dichos y
// brindis" (the list with its filters, a stretch played in place, a person's
// page, "En este momento" on a moment's sheet, an admin adding, changing and
// deleting one from there). The pages are the real files with the tags the
// family server writes into them; /api/... goes to the real handler on
// 127.0.0.1 over a temporary folder (Cloudflare Access played by
// tests/helpers/fake-access.js). The tapes, people, toasts and words are
// invented; the clip is ffmpeg's 2-second test pattern (without ffmpeg,
// made-up bytes, and the playing is not checked).
//
// BRINDIS_SHOTS=<folder> also saves 360 px screenshots there (for a PR).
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
const HUB = fs.readFileSync(path.join(REPO, 'familia.html'), 'utf8');
const ADMIN = 'organiza@example.com';
const ANA = 'ana.prueba@example.com';
const SHOTS = process.env.BRINDIS_SHOTS || '';
const NOW = new Date('2026-12-07T20:00:00Z');   // the server's clock: 7 December (12:00 in California)
const key = FA.makeKey('brindis-e2e');

const TREE = { v: 1, imp: null, cfg: { map: {} }, P: { I1: { g: 'Ana', s: 'Prueba', e: [] }, I2: { g: 'Pedro', s: 'Ejemplo', e: [] } }, F: {} };
const TAPE = {
  v: 1, id: 'cinta-01', title: 'Cinta 1', collection: 'Videos de prueba', duration: 3000,
  segments: [
    { id: 'cinta-01-01', start: 0, end: 300, date: { y: 1994, m: 12, d: 7, label: '7 de diciembre de 1994' }, place: 'Ñipas',
      title: 'La cena de los abuelos', summary: 'La familia cena en el patio. El abuelo levanta la copa.', people: [{ name: 'Ana', tree: 'I1' }, 'Tío Lucho'], tags: ['cena'], clip: 'cinta-01-01.mp4', poster: 'cinta-01-01.jpg' },
    { id: 'cinta-01-02', start: 300, end: 600, date: { y: 2001, m: 12, d: 7 }, place: 'Santiago',
      title: 'Cumpleaños en la plaza', summary: 'Una torta con muchas velas.', people: ['Tío Lucho'], clip: 'cinta-01-02.mp4' },
    { id: 'cinta-01-03', start: 600, end: 900, date: { y: 1991, m: 12, d: 9 }, place: 'Lisboa',
      title: 'Los papás en el puerto', summary: 'Un paseo por el puerto.', people: [{ name: 'Pedro', tree: 'I2' }], aparte: 'viajes-papas', clip: 'cinta-01-03.mp4' },
    { id: 'cinta-01-04', start: 900, end: 1200, date: { y: 1998, m: 3, d: 15 }, place: 'Lago Azul',
      title: 'Paseo en bote', summary: 'El bote da vueltas por el lago.', people: [{ name: 'Pedro', tree: 'I2' }], clip: 'cinta-01-04.mp4' }
  ]
};
const DICHOS = {
  v: 1,
  dichos: [
    { id: 'brindis-abuelo', seg: 'cinta-01-01', t0: 0.4, t1: 1.4, kind: 'brindis', title: 'El brindis de la cena', text: 'Salud por los que están\ny por los que vendrán.\n¡Salud!', who: [{ name: 'Ana', tree: 'I1' }], note: 'Antes del postre.' },
    { id: 'dicho-lucho', seg: 'cinta-01-01', t0: 120, t1: 135, kind: 'dicho', title: 'Más vale tarde', text: 'Más vale llegar tarde que nunca.', who: ['Tío Lucho'] },
    { id: 'discurso-plaza', seg: 'cinta-01-02', t0: 30, t1: 90, kind: 'discurso', title: 'Unas palabras en la plaza', text: 'Gracias a todos por venir.', who: ['Tío Lucho'] },
    { id: 'poema-puerto', seg: 'cinta-01-03', t0: 10, t1: 40, kind: 'poema', title: 'Versos del puerto', text: 'El mar es ancho\ny el puerto chico.', who: [{ name: 'Pedro', tree: 'I2' }] }
  ]
};

const MEDIA = fs.mkdtempSync(path.join(os.tmpdir(), 'brindis-media-'));
// removed when the worker ends, not in afterAll: a worker may be given more of this file's tests after it
process.on('exit', () => { fs.rmSync(MEDIA, { recursive: true, force: true }); });
let haveMedia = false;
try {
  const ff = (args) => execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y'].concat(args), { stdio: 'ignore', timeout: 20000 });
  ff(['-f', 'lavfi', '-i', 'testsrc=size=320x240:rate=10', '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=22050', '-t', '2', '-pix_fmt', 'yuv420p', '-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'aac', '-shortest', '-movflags', '+faststart', path.join(MEDIA, 'clip.mp4')]);
  ff(['-f', 'lavfi', '-i', 'gradients=size=320x240:c0=0xF2C14E:c1=0x7A3B26:seed=4', '-frames:v', '1', '-q:v', '5', path.join(MEDIA, 'p.jpg')]);
  haveMedia = true;
} catch { haveMedia = false; }

/** @type {any} */ let jwks;
test.beforeAll(async () => { jwks = await FA.jwksServer([key]); });
test.afterAll(async () => { await new Promise(r => jwks.server.close(r)); });

async function shot(page, name, el) {
  if (!SHOTS) return;
  await page.evaluate(async () => { await Promise.all([...document.querySelectorAll('img')].map(i => i.complete ? null : new Promise(r => { i.onload = i.onerror = r; }))); await document.fonts.ready; });
  fs.mkdirSync(SHOTS, { recursive: true });
  if (el) await el.screenshot({ path: path.join(SHOTS, name) });
  else await page.screenshot({ path: path.join(SHOTS, name), fullPage: true });
}

async function site(o = {}) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'brindis-e2e-'));
  const put = (rel, data) => { const f = path.join(dataDir, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, Buffer.isBuffer(data) || typeof data === 'string' ? data : JSON.stringify(data, null, 1)); };
  const d = zlib.gzipSync(Buffer.from(JSON.stringify(TREE))).toString('base64');
  put('_household/family_tree_1.json', JSON.stringify({ i: 1, ts: 7, d }));
  put('_household/family_tree.json', JSON.stringify({ v: 2, ts: 7, parts: 1, enc: 'gzip64', len: d.length, people: 2 }));
  put('_recuerdos/videos/cinta-01.json', o.tape || TAPE);
  if (o.dichos !== false) put('_recuerdos/dichos.json', DICHOS);
  const clip = haveMedia ? fs.readFileSync(path.join(MEDIA, 'clip.mp4')) : Buffer.concat([Buffer.from([0, 0, 0, 0x20]), Buffer.from('ftypisom'), Buffer.alloc(400, 1)]);
  for (const s of TAPE.segments) put('_recuerdos/clips/' + s.clip, clip);
  if (haveMedia) put('_recuerdos/posters/cinta-01-01.jpg', fs.readFileSync(path.join(MEDIA, 'p.jpg')));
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
  return {
    dataDir, asked, call,
    file: () => JSON.parse(fs.readFileSync(path.join(dataDir, '_recuerdos/dichos.json'), 'utf8')),
    close: async () => { await new Promise(r => server.close(r)); fs.rmSync(dataDir, { recursive: true, force: true }); },
    async open(page, as, url = '/recuerdos.html', when = NOW) {
      await page.route(/tail57521e\.ts\.net/, r => r.abort());
      await page.context().route(/^https:\/\/([a-z0-9.-]*\.)?(google|googleapis|gstatic|googleusercontent)\.com\//, r => r.abort());
      await page.clock.setFixedTime(when);
      const me = (await call('GET', '/api/me', as)).body;
      const tags = { id: me.id, name: me.name, named: me.named, lang: me.lang, isAdmin: me.isAdmin, treeId: me.treeId };
      await page.route('**/recuerdos.html*', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: FS.injectPage(PAGE, tags) }));
      await page.route('**/familia.html', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: FS.injectPage(HUB, tags) }));
      await page.route('**/api/**', async (route) => {
        const req = route.request(), u = new URL(req.url()), h = req.headers();
        if (u.pathname.startsWith('/api/family/recuerdos/')) asked.push(u.pathname.slice('/api/family/recuerdos/'.length) + u.search);
        const headers = { 'cf-access-jwt-assertion': FA.sign(key, { email: as }) };
        for (const k of ['content-type', 'range', 'if-range', 'if-none-match']) if (h[k]) headers[k] = h[k];
        const body = req.method() === 'GET' || req.method() === 'HEAD' ? undefined : req.postDataBuffer() || undefined;
        const r = await fetch(base + u.pathname + u.search, { method: req.method(), headers, body });
        const out = {};
        for (const k of ['content-type', 'content-length', 'content-range', 'accept-ranges', 'etag']) { const v = r.headers.get(k); if (v) out[k] = v; }
        return route.fulfill({ status: r.status, headers: out, body: Buffer.from(await r.arrayBuffer()) });
      });
      await page.goto(url);
      return me;
    }
  };
}

test.describe('the hub: "Un día como hoy"', () => {
  /** @type {any} */ let S;
  test.afterEach(async () => { if (S) await S.close(); S = null; });

  test('this very day: one memory, "y 1 más de ese día" opens Recuerdos filtered to it', async ({ page }) => {
    S = await site();
    await page.setViewportSize({ width: 360, height: 780 });
    await S.open(page, ANA, '/familia.html');
    const card = page.locator('a.fam-dia');
    await expect(card).toBeVisible();
    expect(S.asked).toContain('today?date=2026-12-07');
    await expect(card.locator('.fam-tmeta')).toHaveText(/^Un día como hoy · hace (32|25) años$/);
    await expect(card.locator('h2')).toHaveText(/^(La cena de los abuelos|Cumpleaños en la plaza)$/);
    const more = page.locator('.fam-dmore a');
    await expect(more).toHaveText('y 1 más de ese día');
    await expect(more).toHaveAttribute('href', 'recuerdos.html?dia=12-07');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    expect((await more.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    await shot(page, 'hub-un-dia-como-hoy-360.png', page.locator('section.fam-sec', { has: card }));
    await more.click();
    await expect(page).toHaveURL(/\/recuerdos\.html\?dia=12-07$/);
    await expect(page.locator('.rc-card .rc-title')).toHaveText(['Cumpleaños en la plaza', 'La cena de los abuelos']);
    await expect(page.locator('.rc-daychip')).toHaveText('Del 7 de diciembre, todos los años');
    await page.getByRole('button', { name: 'Quitar el día' }).click();
    await expect(page).toHaveURL(/\/recuerdos\.html$/);
    await expect(page.locator('.rc-card .rc-title')).toHaveCount(3);   // the trip is set apart
  });

  test('the nearest day within 3, said honestly; then this month; then one of the day', async ({ page }) => {
    S = await site();
    await page.setViewportSize({ width: 360, height: 780 });
    // 8 December in California: yesterday's memories
    await S.open(page, ANA, '/familia.html', new Date('2026-12-08T20:00:00Z'));
    const card = page.locator('a.fam-dia');
    await expect(card.locator('.fam-tmeta')).toHaveText(/^Un día como ayer · hace (32|25) años$/);
    // "y N más" only on this very day
    await expect(page.locator('.fam-dmore')).toHaveCount(0);
    // 17 March: the boat ride of 15 March 1998
    await page.clock.setFixedTime(new Date('2026-03-17T20:00:00Z'));
    await page.goto('/familia.html');
    await expect(card.locator('.fam-tmeta')).toHaveText('Por estas fechas, el 15 de marzo de 1998');
    await expect(card.locator('h2')).toHaveText('Paseo en bote');
    await expect(card.locator('.fam-rmeta')).toHaveText('Lago Azul · hace 28 años');
    await expect(page.locator('.fam-dmore')).toHaveCount(0);
    await shot(page, 'hub-por-estas-fechas-360.png', page.locator('section.fam-sec', { has: card }));
    // 19 March: 4 days off: the month's memory, as the card always did
    await page.clock.setFixedTime(new Date('2026-03-19T20:00:00Z'));
    await page.goto('/familia.html');
    await expect(card.locator('.fam-tmeta')).toHaveText('Un mes como este · hace 28 años');
    await expect(card.locator('h2')).toHaveText('Paseo en bote');
    expect(S.asked).toContain('today?date=2026-03-19');
    // June: nothing of the month either: a memory of the day, so the card still shows
    await page.clock.setFixedTime(new Date('2026-06-10T20:00:00Z'));
    await page.goto('/familia.html');
    await expect(card.locator('.fam-tmeta')).toHaveText('Un recuerdo de la familia');
    await expect(page.locator('.fam-dmore')).toHaveCount(0);
  });

  test('"today" is the device\'s own day: 23:30 of the 6th in California is still the 6th there', async ({ page }) => {
    S = await site({ tape: Object.assign({}, TAPE, { segments: [TAPE.segments[0], TAPE.segments[3]] }) });
    // 07:30 UTC on 7 December: the 6th in California (the server's Santiago is already on the 7th)
    await S.open(page, ANA, '/familia.html', new Date('2026-12-07T07:30:00Z'));
    await expect(page.locator('a.fam-dia .fam-tmeta')).toHaveText('Un día como mañana · hace 32 años');
    expect(S.asked).toContain('today?date=2026-12-06');
    // a minute after midnight there: the 7th
    await page.clock.setFixedTime(new Date('2026-12-07T08:01:00Z'));
    await page.goto('/familia.html');
    await expect(page.locator('a.fam-dia .fam-tmeta')).toHaveText('Un día como hoy · hace 32 años');
    expect(S.asked).toContain('today?date=2026-12-07');
  });
});

test.describe('the hub in Chile', () => {
  test.use({ timezoneId: 'America/Santiago' });
  /** @type {any} */ let S;
  test.afterEach(async () => { if (S) await S.close(); S = null; });
  test('the same instant is the 7th in Santiago: "Un día como hoy" there', async ({ page }) => {
    S = await site({ tape: Object.assign({}, TAPE, { segments: [TAPE.segments[0], TAPE.segments[3]] }) });
    await S.open(page, ANA, '/familia.html', new Date('2026-12-07T07:30:00Z'));
    await expect(page.locator('a.fam-dia .fam-tmeta')).toHaveText('Un día como hoy · hace 32 años');
    expect(S.asked).toContain('today?date=2026-12-07');
  });
});

test.describe('Dichos y brindis', () => {
  /** @type {any} */ let S;
  test.afterEach(async () => { if (S) await S.close(); S = null; });

  test('the list: kind, who, date, the words; filters; a stretch played in place; to the whole moment', async ({ page }) => {
    S = await site();
    await page.setViewportSize({ width: 360, height: 780 });
    await S.open(page, ANA);
    // reachable from the top, like the other views (the trip's poem is set apart: not counted)
    await page.getByRole('link', { name: 'Dichos y brindis (3)' }).click();
    await expect(page).toHaveURL(/\/recuerdos\.html\?dichos=1$/);
    await expect(page.locator('h1')).toHaveText('Dichos y brindis');
    const cards = page.locator('.rc-dicho');
    await expect(cards.locator('.rc-dtitle')).toHaveText(['Unas palabras en la plaza', 'El brindis de la cena', 'Más vale tarde']);
    const brindis = cards.filter({ hasText: 'El brindis de la cena' });
    await expect(brindis.locator('.rc-dbadge')).toHaveText('Brindis');
    await expect(brindis.locator('.rc-when')).toHaveText('7 de diciembre de 1994 · Ñipas');
    await expect(brindis.locator('.rc-dwho')).toHaveText('Ana Prueba');
    expect(await brindis.locator('.rc-dtext').innerText()).toBe('Salud por los que están\ny por los que vendrán.\n¡Salud!');
    await expect(brindis.locator('.rc-dnote')).toHaveText('Antes del postre.');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    for (const sel of ['.rc-dplay', '.rc-dmom']) expect((await brindis.locator(sel).boundingBox())?.height, sel).toBeGreaterThanOrEqual(44);
    await shot(page, 'dichos-list-360.png');
    // the filters, in the address
    await page.getByRole('button', { name: /^Dicho \d/ }).click();
    await expect(cards.locator('.rc-dtitle')).toHaveText(['Más vale tarde']);
    await expect(page).toHaveURL(/\?dichos=1&clase=dicho$/);
    await page.getByRole('button', { name: /^Todo/ }).click();
    await page.getByLabel('Quién lo dice').selectOption({ label: 'Tío Lucho (2)' });
    await expect(cards.locator('.rc-dtitle')).toHaveText(['Unas palabras en la plaza', 'Más vale tarde']);
    await page.reload();
    await expect(cards.locator('.rc-dtitle')).toHaveText(['Unas palabras en la plaza', 'Más vale tarde']);
    await page.getByRole('button', { name: 'Quitar filtros' }).click();
    await expect(cards).toHaveCount(3);
    // the moments set apart: with the switch
    await page.getByRole('checkbox', { name: /Incluir viajes/ }).check();
    await expect(cards).toHaveCount(4);
    await page.getByRole('checkbox', { name: /Incluir viajes/ }).uncheck();
    // "Ver": the moment's clip, just that stretch, in the card ("Escuchar" plays it in the bar: recuerdos-voces.spec.js)
    await expect(brindis.getByRole('button', { name: 'Escuchar: El brindis de la cena' })).toContainText('Escuchar · 1 s');
    const play = brindis.getByRole('button', { name: 'Ver: El brindis de la cena' });
    await expect(play).toHaveText('Ver');
    await play.click();
    const v = brindis.locator('.rc-dplayer video');
    await expect(v).toHaveAttribute('src', '/api/family/recuerdos/clip/cinta-01-01.mp4#t=0.4,1.4');
    if (haveMedia) {
      await expect(play).toHaveAttribute('aria-pressed', 'true');
      // it stops at t1 (1.4 s), before the clip's end (2 s)
      await expect.poll(() => v.evaluate(e => /** @type {HTMLVideoElement} */ (e).paused), { timeout: 8000 }).toBe(true);
      const t = await v.evaluate(e => /** @type {HTMLVideoElement} */ (e).currentTime);
      expect(t).toBeGreaterThanOrEqual(1.3);
      expect(t).toBeLessThan(1.9);
      await expect(play).toHaveAttribute('aria-pressed', 'false');
    }
    // the whole moment: its sheet
    await brindis.getByRole('link', { name: 'Ver el momento completo' }).click();
    await expect(page).toHaveURL(/\?dichos=1#v-cinta-01-01$/);
    const sheet = page.locator('dialog.rc-sheet');
    await expect(sheet.locator('h2')).toHaveText('La cena de los abuelos');
    // no editing for anyone but an admin
    await expect(sheet.getByRole('button', { name: 'Agregar dicho' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Editar' })).toHaveCount(0);
  });

  test('a moment\'s sheet: "En este momento", each a time that moves the clip; a person\'s page lists theirs', async ({ page }) => {
    S = await site();
    await page.setViewportSize({ width: 360, height: 780 });
    await S.open(page, ANA, '/recuerdos.html#v-cinta-01-01');
    const sheet = page.locator('dialog.rc-sheet');
    const box = sheet.locator('.rc-dichos');
    await expect(box.locator('.rc-dsh')).toHaveText('En este momento2');
    await expect(box.locator('.rc-dtitle')).toHaveText(['El brindis de la cena', 'Más vale tarde']);
    const go = box.getByRole('button', { name: 'Ver desde 0:00: El brindis de la cena' });
    await expect(go).toHaveText('0:00 – 0:01');
    if (haveMedia) {
      await go.click();
      await expect.poll(() => sheet.locator('.rc-player video').evaluate(e => /** @type {HTMLVideoElement} */ (e).currentTime)).toBeGreaterThan(0.3);
      await sheet.locator('.rc-player video').evaluate(e => /** @type {HTMLVideoElement} */ (e).pause());
    }
    expect(await sheet.locator('.rc-sbox').evaluate(e => e.scrollWidth <= e.clientWidth + 1)).toBe(true);
    await box.scrollIntoViewIfNeeded();
    await shot(page, 'dichos-in-a-moment-360.png', sheet.locator('.rc-sbox'));
    // Tío Lucho is free text (no page); Ana's page has her toast
    await box.getByRole('link', { name: 'Ana Prueba' }).click();
    await expect(page).toHaveURL(/\?persona=t%3AI1$/);
    const mine = page.locator('.rc-pdichos');
    await expect(mine.locator('.rc-dsh')).toHaveText('Sus dichos y brindis1');
    await expect(mine.locator('.rc-dtitle')).toHaveText(['El brindis de la cena']);
    // a person's page shows what is set apart too
    await page.goto('/recuerdos.html?persona=t:I2');
    await expect(page.locator('.rc-pdichos .rc-dtitle')).toHaveText(['Versos del puerto']);
  });

  test('an admin adds one from a moment (the time where the video is), changes it, deletes it', async ({ page }) => {
    S = await site();
    await page.setViewportSize({ width: 390, height: 844 });
    await S.open(page, ADMIN, '/recuerdos.html#v-cinta-01-04');
    const sheet = page.locator('dialog.rc-sheet');
    await expect(sheet.locator('h2')).toHaveText('Paseo en bote');
    const video = sheet.locator('.rc-player video');
    if (haveMedia) {
      await video.evaluate(v => new Promise(r => { const e = /** @type {HTMLVideoElement} */ (v); if (e.readyState >= 1) r(null); else e.addEventListener('loadedmetadata', () => r(null), { once: true }); e.load(); }));
      await video.evaluate(v => { /** @type {HTMLVideoElement} */ (v).currentTime = 1.2; });
      await expect.poll(() => video.evaluate(v => /** @type {HTMLVideoElement} */ (v).currentTime)).toBeGreaterThan(1.1);
    }
    await sheet.getByRole('button', { name: 'Agregar dicho' }).click();
    const form = sheet.locator('form.rc-dform');
    await expect(form.getByLabel('Qué es')).toBeFocused();
    await expect(form.getByLabel('Empieza', { exact: true })).toHaveValue(haveMedia ? '0:01.2' : '0:00');
    await expect(form.getByLabel('Termina', { exact: true })).toHaveValue(haveMedia ? '0:31.2' : '0:30');
    await form.getByLabel('Qué es').selectOption('poema');
    await form.getByLabel('Título').fill('Los versos del bote');
    await form.getByLabel('Empieza', { exact: true }).fill('0:05');
    await form.getByLabel('Termina', { exact: true }).fill('0:20');
    await form.getByLabel('Las palabras').fill('Rema que rema\nel bote se va.');
    await form.getByRole('checkbox', { name: 'Pedro Ejemplo' }).check();
    await form.getByLabel('Otros nombres, separados por comas').fill('Una vecina');
    await form.getByRole('button', { name: 'Guardar' }).click();
    const box = sheet.locator('.rc-dichos');
    await expect(box.locator('.rc-dsaved')).toHaveText('Guardado.');
    await expect(box.locator('.rc-dtitle')).toHaveText(['Los versos del bote']);
    await expect(box.locator('.rc-dwho')).toHaveText('Pedro EjemploUna vecina');
    let f = S.file();
    const added = f.dichos[f.dichos.length - 1];
    expect(added).toMatchObject({ seg: 'cinta-01-04', t0: 5, t1: 20, kind: 'poema', title: 'Los versos del bote', text: 'Rema que rema\nel bote se va.', who: [{ name: 'Pedro Ejemplo', tree: 'I2' }, 'Una vecina'] });
    // a mistake is said, nothing saved
    await box.getByRole('button', { name: 'Editar' }).click();
    await expect(form.getByLabel('Título')).toHaveValue('Los versos del bote');
    await form.getByLabel('Termina', { exact: true }).fill('0:02');
    await form.getByRole('button', { name: 'Guardar' }).click();
    await expect(form.locator('.fam-msg.err')).toHaveText('«Termina» tiene que ser después de «Empieza».');
    await form.getByLabel('Termina', { exact: true }).fill('9:00');
    await form.getByRole('button', { name: 'Guardar' }).click();
    await expect(form.locator('.fam-msg.err')).toHaveText('No se pudo guardar: the stretch is not inside the moment\'s clip (0:00 – 5:00)');
    await form.getByLabel('Termina', { exact: true }).fill('0:25');
    await form.getByLabel('Título').fill('Los versos del bote (2)');
    await form.getByRole('button', { name: 'Guardar' }).click();
    await expect(box.locator('.rc-dtitle')).toHaveText(['Los versos del bote (2)']);
    f = S.file();
    expect(f.dichos.find(x => x.id === added.id)).toMatchObject({ t1: 25, title: 'Los versos del bote (2)' });
    // the list behind the sheet has it too
    await sheet.getByRole('button', { name: 'Cerrar' }).click();
    await page.goto('/recuerdos.html?dichos=1');
    await expect(page.locator('.rc-dicho .rc-dtitle')).toContainText(['Los versos del bote (2)']);
    // "Editar" on a card: its moment's sheet with the form
    await page.locator('.rc-dicho', { hasText: 'Los versos del bote (2)' }).getByRole('button', { name: 'Editar' }).click();
    await expect(sheet.locator('h2')).toHaveText('Paseo en bote');
    await expect(form.getByLabel('Título')).toBeFocused();
    page.once('dialog', d => d.accept());
    await form.getByRole('button', { name: 'Borrar' }).click();
    await expect(sheet.locator('.rc-dsaved')).toHaveText('Borrado.');
    await expect(sheet.locator('.rc-dichos .rc-dtitle')).toHaveCount(0);
    expect(S.file().dichos.map(x => x.id)).toEqual(DICHOS.dichos.map(x => x.id));
    expect(fs.readdirSync(path.join(S.dataDir, '_recuerdos/history/_dichos')).length).toBe(3);
  });
});
