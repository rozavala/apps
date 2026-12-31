// @ts-check
// Recuerdos in a browser: "Voces", the family's voices as audio. The view
// (?voces=1: a card a person, "Escuchar todas", "Escuchar todo"), a person's
// "Su voz", the bar at the bottom (one <audio> for the page, the Media
// Session's title and buttons, prev / next, the progress), an entry without
// its own audio playing its clip's stretch in a hidden <video> and stopping at
// t1, "Escuchar" next to "Ver" on "Dichos y brindis", a `voz` never in that
// list, and Actividad (a listen counts as its moment played, once a session).
// An admin's "Por revisar" (?voces=1&revisar=1): the entries to check, played in
// the bar, with "Confirmar", "Cambiar persona" (the tree's search), "Editar"
// (title, kind, ±1 s on t0/t1: the cut audio goes stale and the clip plays) and
// "Quitar" (a history copy first); the family sees none of it.
// The pages are the real files with the tags the family server writes into
// them; /api/... goes to the real handler on 127.0.0.1 over a temporary folder
// (Cloudflare Access played by tests/helpers/fake-access.js). The tapes,
// people and words are invented; the clip is ffmpeg's 2-second test pattern
// and the voices 2-second tones (without ffmpeg, made-up bytes, and the
// playing is not checked).
//
// VOCES_SHOTS=<folder> also saves screenshots there (for a PR).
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
const SHOTS = process.env.VOCES_SHOTS || '';
const NOW = new Date('2026-12-07T20:00:00Z');
const R = '/api/family/recuerdos';
const key = FA.makeKey('voces-e2e');

const TREE = { v: 1, imp: null, cfg: { map: {} }, P: { I1: { g: 'Ana', s: 'Prueba', e: [] }, I2: { g: 'Pedro', s: 'Ejemplo', e: [] } }, F: {} };
const TAPE = {
  v: 1, id: 'cinta-01', title: 'Cinta 1', collection: 'Videos de prueba', duration: 3000,
  segments: [
    { id: 'cinta-01-01', start: 0, end: 300, date: { y: 1994, m: 12, d: 7, label: '7 de diciembre de 1994' }, place: 'Ñipas',
      title: 'La cena de los abuelos', summary: 'La familia cena en el patio.', people: [{ name: 'Ana', tree: 'I1' }, 'Tío Lucho'], clip: 'cinta-01-01.mp4', poster: 'cinta-01-01.jpg' },
    { id: 'cinta-01-02', start: 300, end: 600, date: { y: 2001, m: 3, d: 2 }, place: 'Lago Azul',
      title: 'Paseo en bote', summary: 'El bote da vueltas por el lago.', people: [{ name: 'Pedro', tree: 'I2' }, { name: 'Ana', tree: 'I1' }], clip: 'cinta-01-02.mp4' },
    { id: 'cinta-01-03', start: 600, end: 900, date: { y: 1991, m: 12, d: 9 }, place: 'Lisboa',
      title: 'Los papás en el puerto', summary: 'Un paseo por el puerto.', people: [{ name: 'Pedro', tree: 'I2' }], aparte: 'viajes-papas', clip: 'cinta-01-03.mp4' }
  ]
};
const DICHOS = {
  v: 1,
  dichos: [
    { id: 'brindis-cena', seg: 'cinta-01-01', t0: 0.2, t1: 1.2, kind: 'brindis', title: 'El brindis de la cena', text: 'Salud por los que están.', who: [{ name: 'Ana', tree: 'I1' }] },
    { id: 'cuento-lucho', seg: 'cinta-01-01', t0: 0.5, t1: 1.5, kind: 'voz', title: 'El cuento del zorro', text: '', who: ['Tío Lucho'], revisar: true },
    { id: 'dicho-lucho', seg: 'cinta-01-01', t0: 1, t1: 1.8, kind: 'dicho', title: 'Más vale tarde', text: 'Más vale llegar tarde que nunca.', who: ['Tío Lucho'] },
    { id: 'saludo-bote', seg: 'cinta-01-02', t0: 0.1, t1: 1.9, kind: 'voz', title: 'Un saludo desde el bote', text: '', who: [{ name: 'Ana', tree: 'I1' }, { name: 'Pedro', tree: 'I2', unsure: true }], revisar: true },
    { id: 'voz-puerto', seg: 'cinta-01-03', t0: 0.1, t1: 1, kind: 'voz', title: 'Hola desde el puerto', text: '', who: [{ name: 'Pedro', tree: 'I2' }] }
  ]
};
// the entries with their own audio (the rest play their clip's stretch)
const AUDIO = ['saludo-bote', 'cuento-lucho'];

const MEDIA = fs.mkdtempSync(path.join(os.tmpdir(), 'voces-media-'));
// removed when the worker ends, not in afterAll: a worker may be given more of this file's tests after it
process.on('exit', () => { fs.rmSync(MEDIA, { recursive: true, force: true }); });
let haveMedia = false;
try {
  const ff = (args) => execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y'].concat(args), { stdio: 'ignore', timeout: 20000 });
  ff(['-f', 'lavfi', '-i', 'testsrc=size=320x240:rate=10', '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=22050', '-t', '2', '-pix_fmt', 'yuv420p', '-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'aac', '-shortest', '-movflags', '+faststart', path.join(MEDIA, 'clip.mp4')]);
  ff(['-f', 'lavfi', '-i', 'sine=frequency=330:sample_rate=22050', '-t', '2', '-ac', '1', '-c:a', 'aac', '-b:a', '48k', '-movflags', '+faststart', path.join(MEDIA, 'voz.m4a')]);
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
  if (el === 'view') await page.screenshot({ path: path.join(SHOTS, name) });   // the window as it is (the bar fixed at its bottom)
  else if (el) await el.screenshot({ path: path.join(SHOTS, name) });
  else await page.screenshot({ path: path.join(SHOTS, name), fullPage: true });
}

async function site() {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'voces-e2e-'));
  const put = (rel, data) => { const f = path.join(dataDir, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, Buffer.isBuffer(data) || typeof data === 'string' ? data : JSON.stringify(data, null, 1)); };
  const d = zlib.gzipSync(Buffer.from(JSON.stringify(TREE))).toString('base64');
  put('_household/family_tree_1.json', JSON.stringify({ i: 1, ts: 7, d }));
  put('_household/family_tree.json', JSON.stringify({ v: 2, ts: 7, parts: 1, enc: 'gzip64', len: d.length, people: 2 }));
  put('_recuerdos/videos/cinta-01.json', TAPE);
  put('_recuerdos/dichos.json', DICHOS);
  const clip = haveMedia ? fs.readFileSync(path.join(MEDIA, 'clip.mp4')) : Buffer.concat([Buffer.from([0, 0, 0, 0x20]), Buffer.from('ftypisom'), Buffer.alloc(400, 1)]);
  const voz = haveMedia ? fs.readFileSync(path.join(MEDIA, 'voz.m4a')) : Buffer.concat([Buffer.from([0, 0, 0, 0x20]), Buffer.from('ftypM4A '), Buffer.alloc(400, 1)]);
  for (const s of TAPE.segments) put('_recuerdos/clips/' + s.clip, clip);
  for (const id of AUDIO) {
    const e = DICHOS.dichos.find(x => x.id === id);
    put('_recuerdos/voces/' + id + '.m4a', voz);
    put('_recuerdos/voces/' + id + '.json', { v: 1, t0: e && e.t0, t1: e && e.t1 });   // the sidecar the tool writes: cut for this stretch
  }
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
  const seen = /** @type {any[]} */ ([]);
  return {
    seen,
    file: () => JSON.parse(fs.readFileSync(path.join(dataDir, '_recuerdos/dichos.json'), 'utf8')),
    hist: () => { try { return fs.readdirSync(path.join(dataDir, '_recuerdos/history/_dichos')); } catch { return []; } },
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
        if (u.pathname === '/api/family/seen') { try { seen.push(JSON.parse(req.postData() || 'null')); } catch { seen.push(null); } }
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

const media = (loc) => loc.evaluate(e => { const m = /** @type {HTMLMediaElement} */ (e); return { src: m.getAttribute('src') || '', paused: m.paused, t: m.currentTime }; });

test.describe('Voces', () => {
  /** @type {any} */ let S;
  test.afterEach(async () => { if (S) await S.close(); S = null; });

  test('the view: a card a person (count, years), from the top; set apart follows the switch; a voz is not in Dichos', async ({ page }) => {
    S = await site();
    await page.setViewportSize({ width: 360, height: 780 });
    await S.open(page, ANA);
    // "Dichos y brindis" has the two sayings only (the voices are not sayings; the trip is set apart)
    await expect(page.getByRole('link', { name: 'Dichos y brindis (2)' })).toBeVisible();
    await page.getByRole('link', { name: 'Voces (3)' }).click();
    await expect(page).toHaveURL(/\/recuerdos\.html\?voces=1$/);
    await expect(page.locator('h1')).toHaveText('Voces');
    await expect(page).toHaveTitle('Voces · Recuerdos');
    const cards = page.locator('.rc-voz');
    await expect(cards.locator('.rc-vname')).toHaveText(['Ana Prueba', 'Tío Lucho', 'Pedro Ejemplo']);
    await expect(cards.locator('.rc-vnum')).toHaveText(['2 grabaciones · 1994–2001', '2 grabaciones · 1994', '1 grabación · 2001']);
    await expect(cards.locator('.rc-vava')).toHaveText(['AP', 'TL', 'PE']);
    await expect(cards.nth(0).getByRole('button', { name: 'Escuchar todas: Ana Prueba' })).toBeVisible();
    await expect(cards.nth(2).getByRole('button', { name: 'Escuchar: Pedro Ejemplo' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Escuchar todo (4)' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    for (const b of await page.locator('[data-act="vplay"]').all()) expect((await b.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    await shot(page, 'voces-grid-360.png');
    // the trip set apart: with the switch, Pedro's voice from the port too
    await page.getByRole('checkbox', { name: /Incluir viajes/ }).check();
    await expect(cards.filter({ hasText: 'Pedro Ejemplo' }).locator('.rc-vnum')).toHaveText('2 grabaciones · 1991–2001');
    await page.getByRole('checkbox', { name: /Incluir viajes/ }).uncheck();
    // a linked name leads to their page; reload keeps the view
    await page.reload();
    await expect(cards).toHaveCount(3);
    await cards.nth(0).getByRole('link', { name: 'Ana Prueba' }).click();
    await expect(page).toHaveURL(/\?persona=t%3AI1$/);
    // the Dichos list: never a voz, even asked for by the address
    await page.goto('/recuerdos.html?dichos=1');
    await expect(page.locator('.rc-dicho .rc-dtitle')).toHaveText(['El brindis de la cena', 'Más vale tarde']);
    await expect(page.getByRole('button', { name: /^Voz/ })).toHaveCount(0);
    await page.goto('/recuerdos.html?dichos=1&clase=voz');
    await expect(page.locator('.rc-dicho')).toHaveCount(2);
  });

  test('a person\'s page: "Su voz", oldest first, unsure marked; "Ver el video" opens the moment at its start', async ({ page }) => {
    S = await site();
    await page.setViewportSize({ width: 360, height: 780 });
    await S.open(page, ANA, '/recuerdos.html?persona=t%3AI2');
    const box = page.locator('.rc-pvoz');
    // all of theirs on a person's page, set apart or not
    await expect(box.locator('.rc-dsh')).toHaveText('Su voz2');
    await expect(box.locator('.rc-vrtitle')).toHaveText(['Hola desde el puerto', 'Un saludo desde el bote (¿?)']);
    await expect(box.locator('.rc-vrmeta')).toHaveText(['9 de diciembre de 1991 · 1 s', '2 de marzo de 2001 · 2 s']);
    await expect(box.getByRole('button', { name: 'Escuchar: Un saludo desde el bote (¿?)' })).toBeVisible();
    // Ana: her voice and her toast; "Sus dichos y brindis" has only the toast
    await page.goto('/recuerdos.html?persona=t%3AI1');
    await expect(box.locator('.rc-vrtitle')).toHaveText(['El brindis de la cena', 'Un saludo desde el bote']);
    await expect(page.locator('.rc-pdichos .rc-dtitle')).toHaveText(['El brindis de la cena']);
    // one player for the page
    expect(await page.locator('audio').count()).toBeLessThanOrEqual(1);
    for (const b of await box.locator('button').all()) expect((await b.boundingBox())?.height).toBeGreaterThanOrEqual(40);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    await shot(page, 'persona-su-voz-360.png', box);
    await box.getByRole('button', { name: 'Ver el video' }).nth(1).click();
    await expect(page).toHaveURL(/#v-cinta-01-02$/);
    const sheet = page.locator('dialog.rc-sheet');
    await expect(sheet.locator('h2')).toHaveText('Paseo en bote');
    if (haveMedia) await expect.poll(async () => (await media(sheet.locator('.rc-player video'))).t).toBeGreaterThan(0.05);
    await page.goBack();
    await expect(sheet).toBeHidden();
  });

  test('the bar: a person\'s voices one after another (the clip\'s stretch, then the audio), Media Session, prev / next; Actividad once', async ({ page }) => {
    S = await site();
    await page.setViewportSize({ width: 360, height: 780 });
    await S.open(page, ANA, '/recuerdos.html?voces=1');
    const bar = page.locator('#rc-vbar');
    await expect(bar).toHaveCount(0);
    await page.getByRole('button', { name: 'Escuchar todas: Ana Prueba' }).click();
    await expect(bar).toBeVisible();
    await expect(bar.locator('#rc-vtitle')).toHaveText('El brindis de la cena');
    await expect(bar.locator('#rc-vmeta')).toHaveText('Ana Prueba · 7 de diciembre de 1994');
    await expect(bar.locator('#rc-vnum')).toHaveText('1 de 2 · Ana Prueba');
    const audio = bar.locator('audio'), video = bar.locator('video');
    // the toast has no audio of its own: its clip's stretch, in the hidden video
    expect((await media(video)).src).toBe(R + '/clip/cinta-01-01.mp4#t=0.2');
    expect((await media(audio)).src).toBe('');
    await expect(video).toBeHidden();
    // the media session says what plays
    expect(await page.evaluate(() => { const m = navigator.mediaSession && navigator.mediaSession.metadata; return m ? [m.title, m.artist, m.album] : null; }))
      .toEqual(['El brindis de la cena', 'Ana Prueba', 'Recuerdos']);
    if (haveMedia) {
      await expect(bar.getByRole('button', { name: 'Pausa' })).toBeVisible();
      await shot(page, 'player-bar-360.png', bar);
      // at t1 it goes on to the next: Ana's greeting, its own audio
      await expect(bar.locator('#rc-vtitle')).toHaveText('Un saludo desde el bote', { timeout: 8000 });
      await expect(bar.locator('#rc-vnum')).toHaveText('2 de 2 · Ana Prueba');
      await expect.poll(async () => (await media(audio)).src).toBe(R + '/voz/saludo-bote.m4a');
      expect((await media(video)).src).toBe('');
      await expect.poll(async () => (await media(audio)).t, { timeout: 8000 }).toBeGreaterThan(0.2);
      expect(await page.evaluate(() => navigator.mediaSession.metadata && navigator.mediaSession.metadata.artist)).toBe('Ana Prueba, Pedro Ejemplo');
      // the end: stopped on the last one
      await expect(bar.getByRole('button', { name: 'Reproducir' })).toBeVisible({ timeout: 8000 });
      await expect(bar.getByRole('button', { name: 'Siguiente' })).toBeDisabled();
      // previous: the toast again
      await bar.getByRole('button', { name: 'Anterior' }).click();
      await expect(bar.locator('#rc-vtitle')).toHaveText('El brindis de la cena');
      await bar.getByRole('button', { name: 'Pausa' }).click();
      await expect(bar.getByRole('button', { name: 'Reproducir' })).toBeVisible();
      expect((await media(video)).paused).toBe(true);
      // Actividad: each heard once, as its moment played
      const plays = S.seen.filter(e => e && e.k === 'play').map(e => e.i);
      expect(plays.sort()).toEqual(['v-cinta-01-01', 'v-cinta-01-02']);
      expect(await page.evaluate(() => JSON.parse(sessionStorage.getItem('zs_recuerdos_voces') || '[]'))).toEqual(['brindis-cena', 'saludo-bote']);
    }
    // closing it: gone, the page's padding back
    await bar.getByRole('button', { name: 'Cerrar' }).click();
    await expect(bar).toBeHidden();
    expect(await page.evaluate(() => document.documentElement.classList.contains('rc-vopen'))).toBe(false);
  });

  test('"Escuchar todo" plays everyone\'s, oldest first; the bar stays while moving around the page', async ({ page }) => {
    S = await site();
    await page.setViewportSize({ width: 1280, height: 900 });
    await S.open(page, ANA, '/recuerdos.html?voces=1');
    await page.getByRole('button', { name: 'Escuchar todo (4)' }).click();
    const bar = page.locator('#rc-vbar');
    await expect(bar.locator('#rc-vnum')).toHaveText('1 de 4 · Voces de la familia');
    await expect(bar.locator('#rc-vtitle')).toHaveText('El brindis de la cena');
    await bar.getByRole('button', { name: 'Siguiente' }).click();
    await expect(bar.locator('#rc-vtitle')).toHaveText('El cuento del zorro');
    await expect.poll(async () => (await media(bar.locator('audio'))).src).toBe(R + '/voz/cuento-lucho.m4a');
    await bar.getByRole('button', { name: 'Siguiente' }).click();
    await expect(bar.locator('#rc-vtitle')).toHaveText('Más vale tarde');
    await bar.getByRole('button', { name: 'Siguiente' }).click();
    await expect(bar.locator('#rc-vtitle')).toHaveText('Un saludo desde el bote');
    await shot(page, 'player-bar-1280.png', bar);
    // the page changes under it (a person's page): the bar goes on
    await page.locator('.rc-voz').filter({ hasText: 'Pedro Ejemplo' }).getByRole('link', { name: 'Pedro Ejemplo' }).click();
    await expect(page.locator('.rc-pvoz')).toBeVisible();
    await expect(bar).toBeVisible();
    await expect(bar.locator('#rc-vtitle')).toHaveText('Un saludo desde el bote');
    // its row says it is the one playing (while it plays)
    if (haveMedia) {
      await page.locator('#rc-vbar audio').evaluate(e => { const a = /** @type {HTMLAudioElement} */ (e); a.currentTime = 0; return a.play(); });
      await expect(page.locator('.rc-vrow[data-did="saludo-bote"] .rc-vrplay')).toHaveAttribute('aria-pressed', 'true');
    }
  });

  test('"Dichos y brindis": "Escuchar" next to "Ver"; the bar plays the list on from there; "Ver" pauses it', async ({ page }) => {
    S = await site();
    await page.setViewportSize({ width: 1280, height: 900 });
    await S.open(page, ANA, '/recuerdos.html?dichos=1');
    const cards = page.locator('.rc-dicho');
    await expect(cards.locator('.rc-dtitle')).toHaveText(['El brindis de la cena', 'Más vale tarde']);
    for (const c of await cards.all()) {
      await expect(c.locator('.rc-dacts .fam-btn')).toHaveText([/^Escuchar · \d s$/, 'Ver']);
    }
    await shot(page, 'dichos-escuchar-1280.png');
    const card = cards.filter({ hasText: 'Más vale tarde' });
    await card.getByRole('button', { name: 'Escuchar: Más vale tarde' }).click();
    const bar = page.locator('#rc-vbar');
    await expect(bar.locator('#rc-vtitle')).toHaveText('Más vale tarde');
    await expect(bar.locator('#rc-vnum')).toHaveText('2 de 2 · Dichos y brindis');
    expect((await media(bar.locator('video'))).src).toBe(R + '/clip/cinta-01-01.mp4#t=1');
    if (haveMedia) {
      await expect(card.getByRole('button', { name: 'Escuchar: Más vale tarde' })).toHaveAttribute('aria-pressed', 'true');
      // the fallback stops at t1 (1.8 s, before the clip's end) and, the last of the list, stays there
      await expect(bar.getByRole('button', { name: 'Reproducir' })).toBeVisible({ timeout: 8000 });
      const v = await media(bar.locator('video'));
      expect(v.paused).toBe(true);
      expect(v.t).toBeLessThanOrEqual(1.3);   // back at its start, ready to play again
      // "Ver" on another card: the inline video plays and the bar pauses
      await bar.getByRole('button', { name: 'Reproducir' }).click();
      await expect(bar.getByRole('button', { name: 'Pausa' })).toBeVisible();
      await cards.filter({ hasText: 'El brindis de la cena' }).getByRole('button', { name: 'Ver: El brindis de la cena' }).click();
      await expect(bar.getByRole('button', { name: 'Reproducir' })).toBeVisible();
    }
  });

  test('English: the words follow the language', async ({ page }) => {
    S = await site();
    await page.setViewportSize({ width: 360, height: 780 });
    await S.open(page, ANA, '/recuerdos.html?voces=1');
    await page.getByRole('button', { name: 'EN' }).click();
    await expect(page.locator('h1')).toHaveText('Voices');
    await expect(page.locator('.rc-vnum').first()).toHaveText('2 recordings · 1994–2001');
    await page.getByRole('button', { name: 'Listen to all: Ana Prueba' }).click();
    await expect(page.locator('#rc-vbar #rc-vnum')).toHaveText('1 of 2 · Ana Prueba');
  });

  test('an admin\'s "Por revisar": the pending ones in the bar; Confirmar, Cambiar persona, Editar (stale audio: the clip plays), Quitar', async ({ page }) => {
    S = await site();
    await page.setViewportSize({ width: 360, height: 780 });
    await S.open(page, ADMIN, '/recuerdos.html?voces=1');
    await page.getByRole('link', { name: 'Por revisar (2)' }).click();
    await expect(page).toHaveURL(/\?voces=1&revisar=1$/);
    await expect(page.locator('h1')).toHaveText('Por revisar');
    const rows = page.locator('.rc-vrevlist .rc-vrow');
    await expect(rows.locator('.rc-vrtitle')).toHaveText(['El cuento del zorro Por revisar', 'Un saludo desde el bote (¿?) Por revisar']);
    await expect(rows.locator('.rc-vrmeta')).toHaveText(['Tío Lucho · 7 de diciembre de 1994 · 1 s', 'Ana Prueba, Pedro Ejemplo (¿?) · 2 de marzo de 2001 · 2 s']);
    await expect(rows.nth(0).getByRole('button', { name: 'Confirmar: El cuento del zorro' })).toBeVisible();
    await page.getByRole('button', { name: 'Escuchar todas (2)' }).click();
    const bar = page.locator('#rc-vbar');
    await expect(bar.locator('#rc-vnum')).toHaveText('1 de 2 · Por revisar');
    await expect(bar.locator('#rc-vtitle')).toHaveText('El cuento del zorro');
    const adm = bar.locator('#rc-vadm');
    await expect(adm.locator('.rc-vrev')).toHaveText('Por revisar');
    await expect(adm.locator('.rc-vop')).toHaveText(['Confirmar', 'Cambiar persona', 'Editar', 'No es voz / Quitar']);
    for (const b of await adm.locator('.rc-vop').all()) expect((await b.boundingBox())?.height).toBeGreaterThanOrEqual(40);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    await shot(page, 'revisar-player-360.png', 'view');
    // Confirmar: revisar and the unsure marks gone, in the file; the bar goes on playing
    await adm.getByRole('button', { name: 'Confirmar: El cuento del zorro' }).click();
    await expect(adm.locator('.rc-vmsg')).toHaveText('Confirmado.');
    await expect(adm.locator('.rc-vrev')).toHaveCount(0);
    expect(S.file().dichos.find(d => d.id === 'cuento-lucho')).toEqual(expect.objectContaining({ who: ['Tío Lucho'] }));
    expect(S.file().dichos.find(d => d.id === 'cuento-lucho')).not.toHaveProperty('revisar');
    await expect(rows).toHaveCount(1);
    expect(S.hist().length).toBe(1);
    // Cambiar persona, from the row: it plays that one and opens the picker in the bar
    await rows.nth(0).getByRole('button', { name: 'Cambiar persona: Un saludo desde el bote' }).click();
    await expect(bar.locator('#rc-vtitle')).toHaveText('Un saludo desde el bote');
    const panel = adm.locator('.rc-vpanel');
    await expect(panel.locator('.rc-vpicked li')).toHaveText(['Ana Prueba', 'Pedro Ejemplo']);
    await expect(page.locator('#rc-vrq')).toBeFocused();
    await panel.getByRole('button', { name: 'Quitar a Ana Prueba' }).click();
    await page.locator('#rc-vrq').fill('pedro');
    await expect(panel.locator('.fam-mpick')).toHaveCount(1);
    await panel.locator('.fam-mpick').click();   // already there: still once
    await expect(panel.locator('.rc-vpicked li')).toHaveText(['Pedro Ejemplo']);
    await page.locator('#rc-vrq').fill('ana');
    await panel.locator('.fam-mpick', { hasText: 'Ana Prueba' }).click();
    await expect(panel.locator('.rc-vpicked li')).toHaveText(['Pedro Ejemplo', 'Ana Prueba']);
    await panel.getByRole('button', { name: 'Guardar' }).click();
    await expect(adm.locator('.rc-vmsg')).toHaveText('Guardado.');
    let e = S.file().dichos.find(d => d.id === 'saludo-bote');
    expect(e.who).toEqual([{ name: 'Pedro Ejemplo', tree: 'I2' }, { name: 'Ana Prueba', tree: 'I1' }]);
    expect(e.revisar).toBe(true);   // still to confirm
    // its own audio plays (cut for 0.1-1.9)
    await expect.poll(async () => (await media(bar.locator('audio'))).src).toBe(R + '/voz/saludo-bote.m4a');
    // Editar: the title, the kind, the start one second later: the cut audio is stale, the clip plays from there
    await adm.getByRole('button', { name: 'Editar: Un saludo desde el bote' }).click();
    await expect(page.locator('#rc-vrtitle')).toBeFocused();
    await page.locator('#rc-vrtitle').fill('Un saludo desde el lago');
    await page.locator('#rc-vrkind').selectOption('dicho');
    await adm.getByRole('button', { name: 'Inicio +1 s' }).click();
    await expect(adm.locator('#rc-vrt0')).toHaveText('0:01.1');
    await adm.getByRole('button', { name: 'Fin −1 s' }).click();
    await expect(adm.locator('#rc-vrt1')).toHaveText('0:01.6');   // never closer than half a second to the start
    await adm.getByRole('button', { name: 'Fin +1 s' }).click();
    await expect(adm.locator('#rc-vrt1')).toHaveText('0:02.6');
    await adm.getByRole('button', { name: 'Fin −1 s' }).click();
    await expect(adm.locator('#rc-vrt1')).toHaveText('0:01.6');
    await page.setViewportSize({ width: 1280, height: 900 });
    await shot(page, 'revisar-player-1280.png', 'view');
    await adm.getByRole('button', { name: 'Guardar' }).click();
    await expect(adm.locator('.rc-vmsg')).toHaveText('Guardado.');
    e = S.file().dichos.find(d => d.id === 'saludo-bote');
    expect([e.title, e.kind, e.t0, e.t1]).toEqual(['Un saludo desde el lago', 'dicho', 1.1, 1.6]);
    await expect(bar.locator('#rc-vtitle')).toHaveText('Un saludo desde el lago');
    await expect.poll(async () => (await media(bar.locator('video'))).src).toBe(R + '/clip/cinta-01-02.mp4#t=1.1');
    expect((await media(bar.locator('audio'))).src).toBe('');
    await expect(adm.locator('.rc-vnote b')).toHaveText('Este audio está por recortar.');
    // Quitar: asked once, then gone (a history copy first); the bar closes with nothing left
    const n = S.hist().length;
    await adm.getByRole('button', { name: 'No es voz / Quitar: Un saludo desde el lago' }).click();
    await adm.getByRole('button', { name: 'Sí, quitar' }).click();
    await expect(bar).toBeHidden();
    expect(S.file().dichos.map(d => d.id)).not.toContain('saludo-bote');
    expect(S.hist().length).toBe(n + 1);
    await expect(page.locator('.rc-none')).toHaveText('Nada por revisar.');
  });

  test('the family: no "Por revisar", no badge, no actions; the unsure still "(¿?)"', async ({ page }) => {
    S = await site();
    await page.setViewportSize({ width: 360, height: 780 });
    await S.open(page, ANA, '/recuerdos.html?voces=1&revisar=1');
    await expect(page.locator('h1')).toHaveText('Voces');
    await expect(page.getByRole('link', { name: /Por revisar/ })).toHaveCount(0);
    await page.goto('/recuerdos.html?persona=t%3AI2');
    await expect(page.locator('.rc-pvoz .rc-vrtitle')).toHaveText(['Hola desde el puerto', 'Un saludo desde el bote (¿?)']);
    await expect(page.locator('.rc-vrev, [data-act="vadm"]')).toHaveCount(0);
    await page.getByRole('button', { name: 'Escuchar: Un saludo desde el bote (¿?)' }).click();
    await expect(page.locator('#rc-vbar')).toBeVisible();
    await expect(page.locator('#rc-vadm')).toBeHidden();
  });
});

