// @ts-check
// Círculos in a browser, on a phone (360 px): a limited person's hub, Recuerdos and Árbol;
// someone waiting; an admin making a circle, giving it to someone, seeing what it sees and
// taking a memory out; the admin's preview as a circle. Every page and every /api/... call is
// answered by the real handler (vps/family-site.js) on 127.0.0.1 over a temporary folder, so the
// pages are exactly what the server sends to that person (Access played by
// tests/helpers/fake-access.js). People, tapes and places are invented. Nothing reaches Google
// or the sync server: those hosts are aborted.
//
// CIRCULOS_SHOTS=<folder> also saves screenshots.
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
const ADMIN = 'organiza@example.com';
const TIA = 'tia.rama@example.com';
const PRIMO = 'primo.nuevo@example.com';
const OTRO = 'otro.lejano@example.com';
const SHOTS = process.env.CIRCULOS_SHOTS || '';
const NOW = new Date('2026-12-07T20:00:00Z');
const key = FA.makeKey('circulos-e2e');

const TREE = {
  v: 1, imp: null, cfg: { map: {} },
  P: { I1: { g: 'Ana', s: 'Prueba', e: [] }, I2: { g: 'Beto', s: 'Ejemplo', e: [] }, I3: { g: 'Carla', s: 'Muestra', e: [] }, I4: { g: 'Dora', s: 'Prueba', e: [] } },
  F: { F1: { h: 'I2', w: 'I3', c: ['I1'] } }
};
const seg = (id, start, y, title, place, people) => ({ id, start, end: start + 300, date: { y, m: 12, d: 7 }, title, place, summary: title + '.', people, clip: id + '.mp4', poster: id + '.jpg' });
const TAPE = {
  v: 1, id: 'cinta-01', title: 'Cinta de los veranos', collection: 'Videos de prueba', duration: 1500,
  segments: [
    seg('cinta-01-01', 0, 1994, 'Asado en el campo', 'Ñipas', [{ name: 'Ana', tree: 'I1' }]),
    seg('cinta-01-02', 300, 1995, 'Paseo en bote', 'Lago Azul', [{ name: 'Ana', tree: 'I1' }, { name: 'Beto', tree: 'I2' }]),
    seg('cinta-01-03', 600, 1996, 'Cumpleaños de Carla', 'Puerto Ejemplo', [{ name: 'Carla', tree: 'I3' }]),
    seg('cinta-01-04', 900, 1997, 'Navidad en la casa grande', 'Ñipas', [{ name: 'Beto', tree: 'I2' }]),
    seg('cinta-01-05', 1200, 1998, 'La playa con Ana', 'Playa Ejemplo', [{ name: 'Ana', tree: 'I1' }])
  ]
};

const MEDIA = fs.mkdtempSync(path.join(os.tmpdir(), 'circulos-media-'));
let haveMedia = false;
try {
  const ff = (args) => execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y'].concat(args), { stdio: 'ignore', timeout: 20000 });
  ff(['-f', 'lavfi', '-i', 'testsrc=size=160x120:rate=5', '-t', '4', '-pix_fmt', 'yuv420p', '-c:v', 'libx264', '-preset', 'ultrafast', '-movflags', '+faststart', path.join(MEDIA, 'clip.mp4')]);
  ['0xF2C14E:0x7A3B26', '0x6FA8DC:0x1F4E79', '0x93C47D:0x274E13', '0xE06666:0x660000', '0xFFD966:0xB45F06'].forEach((c, i) => {
    const [a, b] = c.split(':');
    ff(['-f', 'lavfi', '-i', 'gradients=size=320x240:c0=' + a + ':c1=' + b + ':seed=' + (i + 3), '-frames:v', '1', '-q:v', '5', path.join(MEDIA, 'p' + i + '.jpg')]);
  });
  haveMedia = true;
} catch { haveMedia = false; }

/** @type {any} */ let jwks;
test.beforeAll(async () => { jwks = await FA.jwksServer([key]); });
// the media folder lives as long as the worker: one worker may come back to this file after its afterAll
process.on('exit', () => { try { fs.rmSync(MEDIA, { recursive: true, force: true }); } catch {} });
test.afterAll(async () => { await new Promise(r => jwks.server.close(r)); });

async function shot(page, name, el) {
  if (!SHOTS) return;
  await page.evaluate(async () => { await document.fonts.ready; });
  fs.mkdirSync(SHOTS, { recursive: true });
  if (el) await el.screenshot({ path: path.join(SHOTS, name) });
  else await page.screenshot({ path: path.join(SHOTS, name) });
}

async function site() {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'circulos-e2e-'));
  const put = (rel, data) => { const f = path.join(dataDir, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, Buffer.isBuffer(data) || typeof data === 'string' ? data : JSON.stringify(data, null, 1)); };
  const d = zlib.gzipSync(Buffer.from(JSON.stringify(TREE))).toString('base64');
  put('_household/family_tree_1.json', JSON.stringify({ i: 1, ts: 7, d }));
  put('_household/family_tree.json', JSON.stringify({ v: 2, ts: 7, parts: 1, enc: 'gzip64', len: d.length, people: 4 }));
  put('_recuerdos/videos/cinta-01.json', TAPE);
  const clip = haveMedia ? fs.readFileSync(path.join(MEDIA, 'clip.mp4')) : Buffer.concat([Buffer.from([0, 0, 0, 0x20]), Buffer.from('ftypisom'), Buffer.alloc(400, 1)]);
  TAPE.segments.forEach((s, i) => { put('_recuerdos/clips/' + s.clip, clip); if (haveMedia) put('_recuerdos/posters/' + s.poster, fs.readFileSync(path.join(MEDIA, 'p' + i + '.jpg'))); });

  const verifier = access.createVerifier({ team: FA.TEAM, aud: FA.AUD, certsUrl: jwks.url });
  const server = http.createServer(FS.createHandler({ dataDir, rootDir: REPO, verifier, admins: [ADMIN], log: () => {}, now: () => NOW, activity: { flushMs: -1 } }));
  await new Promise(r => server.listen(0, '127.0.0.1', () => r(null)));
  const base = 'http://127.0.0.1:' + /** @type {any} */ (server.address()).port;
  async function call(method, url, as, body) {
    const h = { 'cf-access-jwt-assertion': FA.sign(key, { email: as }) };
    if (body !== undefined) h['content-type'] = 'application/json';
    const r = await fetch(base + url, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
    const out = { status: r.status, body: await r.json().catch(() => null) };
    if (r.status !== 200) throw new Error(method + ' ' + url + ': ' + r.status + ' ' + JSON.stringify(out.body));
    return out.body;
  }
  await call('GET', '/api/me', ADMIN);
  await call('PUT', '/api/family/config', ADMIN, { apps: { recuerdos: true, arbol: true, tenis: true, navidad: true, cancionero: true } });
  return {
    call, dataDir,
    close: async () => { await new Promise(r => server.close(r)); fs.rmSync(dataDir, { recursive: true, force: true }); },
    /** Every request of the page goes to the real handler as `as` (its cookies too). */
    async open(page, as, url = '/') {
      await page.route(/tail57521e\.ts\.net/, r => r.abort());
      await page.context().route(/^https:\/\/([a-z0-9.-]*\.)?(google|googleapis|gstatic|googleusercontent)\.com\//, r => r.abort());
      await page.clock.setFixedTime(NOW);
      await page.route(/^http:\/\/127\.0\.0\.1:\d+\//, async (route) => {
        const req = route.request(), u = new URL(req.url()), h = req.headers();
        const headers = { 'cf-access-jwt-assertion': FA.sign(key, { email: as }) };
        for (const k of ['content-type', 'range', 'if-range', 'cookie', 'x-forwarded-proto']) if (h[k]) headers[k] = h[k];
        const body = req.method() === 'GET' || req.method() === 'HEAD' ? undefined : req.postDataBuffer() || undefined;
        const r = await fetch(base + u.pathname + u.search, { method: req.method(), headers, body, redirect: 'manual' });
        const buf = Buffer.from(await r.arrayBuffer());
        const out = {};
        for (const k of ['content-type', 'content-length', 'content-range', 'accept-ranges', 'location', 'cache-control']) { const v = r.headers.get(k); if (v) out[k] = v; }
        // the preview cookie: kept in the browser as the server set it
        const sc = r.headers.get('set-cookie');
        if (sc) {
          const m = /^zs_circulo=([^;]*);.*Max-Age=(\d+)/.exec(sc);
          if (m && m[2] !== '0') await page.context().addCookies([{ name: 'zs_circulo', value: m[1], url: u.origin, httpOnly: true, sameSite: 'Strict' }]);
          else await page.context().clearCookies({ name: 'zs_circulo' });
        }
        return route.fulfill({ status: r.status, headers: out, body: buf });
      });
      await page.goto(url);
    }
  };
}

async function circleWith(S, name, people, members) {
  const c = await S.call('POST', '/api/family/circulos', ADMIN, { name });
  await S.call('PUT', '/api/family/circulos/' + c.id, ADMIN, { add: { people } });
  for (const m of members) await S.call('POST', '/api/family/members', ADMIN, Object.assign({ circles: [c.id] }, m));
  return c.id;
}

test.describe('Círculos in a browser', () => {
  /** @type {any} */ let S;
  test.afterEach(async () => { if (S) await S.close(); S = null; });

  test('a limited person on a phone: their hub, their Recuerdos only, the tree to look at', async ({ page }) => {
    S = await site();
    await circleWith(S, 'Rama de Ana', ['I1'], [{ name: 'Tía Rama', treeId: 'I4', email: TIA }]);
    await page.setViewportSize({ width: 360, height: 780 });
    await S.open(page, TIA, '/');
    await expect(page.locator('.fam-hello h1, .fam-top h1').first()).toBeVisible();
    // the hub: Recuerdos and its choices; no other app, no settings
    await expect(page.locator('.fam-dia')).toContainText(/Asado en el campo|Paseo en bote|La playa con Ana/);
    await expect(page.getByRole('button', { name: /Ver/ }).first()).toBeVisible();
    for (const href of ['tenis.html', 'navidad.html', 'cancionero.html', 'actividad.html']) await expect(page.locator('a[href="' + href + '"]')).toHaveCount(0);
    await expect(page.locator('#fam-admin')).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    await shot(page, 'circulos-limited-hub.png');

    // Recuerdos: Ana's three moments; Carla's and Beto's alone are not there at all
    await page.goto('/recuerdos.html');
    const cards = page.locator('.rc-card');
    await expect(cards.first()).toBeVisible();
    const text = await page.locator('#rc-root, main').first().innerText();
    for (const t of ['Asado en el campo', 'Paseo en bote', 'La playa con Ana']) expect(text).toContain(t);
    for (const t of ['Cumpleaños de Carla', 'Navidad en la casa grande', 'Puerto Ejemplo']) expect(text).not.toContain(t);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    await shot(page, 'circulos-limited-recuerdos.png');
    // a moment: "1 de 3" of their own, the family's notes, no editor; nothing hidden reachable by its address
    await page.goto('/recuerdos.html#v-cinta-01-02');
    const sheet = page.locator('dialog.rc-sheet');
    await expect(sheet.locator('h2')).toHaveText('Paseo en bote');
    await expect(sheet).toContainText('2 de 3');
    await expect(sheet.getByRole('button', { name: 'Contar un recuerdo' })).toBeVisible();
    await expect(sheet.getByRole('button', { name: 'Editar este momento' })).toHaveCount(0);
    await expect(sheet.locator('.rc-circ')).toHaveCount(0);
    await shot(page, 'circulos-limited-moment.png');
    // the clip of a hidden moment, asked for directly: not there
    expect(await page.evaluate(async () => (await fetch('/api/family/recuerdos/clip/cinta-01-03.mp4')).status)).toBe(404);
    expect(await page.evaluate(async () => (await fetch('/tenis.html')).status)).toBe(404);

    // Árbol: to look at, with a clear notice; no upload or recording controls
    await page.goto('/arbol-familiar.html');
    await expect(page.locator('.ar-ro')).toContainText('Puedes mirar el árbol');
    await shot(page, 'circulos-limited-arbol.png');
  });

  test('someone nobody expected waits on a friendly page; an admin lets them in from Ajustes', async ({ browser }) => {
    S = await site();
    const A = await circleWith(S, 'Rama de Beto', ['I2'], []);
    const ctx = await browser.newContext({ viewport: { width: 360, height: 780 } });
    const page = await ctx.newPage();
    await S.open(page, PRIMO, '/');
    await expect(page.locator('h1')).toHaveText('Falta que te den acceso');
    await expect(page.locator('body')).toContainText(PRIMO);
    await shot(page, 'circulos-waiting.png');
    await ctx.close();

    const adm = await browser.newContext({ viewport: { width: 360, height: 780 } });
    const ap = await adm.newPage();
    await S.open(ap, ADMIN, '/');
    await ap.locator('#fam-admin > summary').click();
    const wait = ap.locator('#fam-waiting');
    await expect(wait).toContainText('Esperando acceso');
    await expect(wait).toContainText(PRIMO);
    await wait.scrollIntoViewIfNeeded();
    await shot(ap, 'circulos-admin-waiting.png', wait);
    await wait.getByRole('button', { name: 'Dar acceso' }).click();
    const form = ap.locator('.fam-mform');
    await expect(form.locator('.fam-scope')).toContainText('Está esperando');
    await form.locator('#fam-mname').fill('Primo Nuevo');
    // saving without choosing: said, nothing sent
    await form.getByRole('button', { name: 'Guardar' }).click();
    await expect(form.locator('.fam-msg.err[role=alert]')).toHaveText('Elige qué puede ver para dejarlo entrar.');
    await form.getByLabel(/Solo lo de algunos círculos/).check();
    await form.getByLabel('Rama de Beto').check();
    await form.locator('.fam-scope').scrollIntoViewIfNeeded();
    await shot(ap, 'circulos-admin-member-scope.png', form);
    await form.getByRole('button', { name: 'Guardar' }).click();
    await expect(ap.locator('.fam-msg.ok')).toHaveText('Listo: ya puede entrar.');
    await expect(ap.locator('#fam-waiting')).toHaveCount(0);
    await expect(ap.locator('.fam-mrow', { hasText: 'Primo Nuevo' }).locator('.fam-mcirc')).toHaveText('Ve: Rama de Beto');
    await adm.close();
    // in, with Beto's moments only
    const list = (await S.call('GET', '/api/family/recuerdos', PRIMO)).memories.map(m => m.title).sort();
    expect(list).toEqual(['Navidad en la casa grande', 'Paseo en bote']);
    expect(A).toBeTruthy();
  });

  test('an admin on a phone: makes a circle, adds people from the tree, sees what it sees and why, takes one out; then previews it', async ({ page }) => {
    S = await site();
    await S.call('POST', '/api/family/members', ADMIN, { name: 'Otro Lejano', email: OTRO });
    await page.setViewportSize({ width: 360, height: 780 });
    await S.open(page, ADMIN, '/');
    await page.locator('#fam-admin > summary').click();
    const box = page.locator('#fam-circles');
    await box.scrollIntoViewIfNeeded();
    await expect(box).toContainText('Todavía no hay círculos.');
    await box.locator('#fam-cnew').fill('Rama de Carla');
    await box.getByRole('button', { name: 'Crear' }).click();
    await expect(box.locator('.fam-msg.ok')).toHaveText('Círculo creado. Agrégale personas del árbol.');
    // people from the tree
    await box.locator('#fam-cq').fill('Carla');
    await box.locator('.fam-mpick', { hasText: 'Carla Muestra' }).click();
    await expect(box.locator('.fam-cppl')).toContainText('Carla Muestra');
    await box.locator('#fam-cq').fill('Ana');
    await box.locator('.fam-mpick', { hasText: 'Ana Prueba' }).click();
    await expect(box.locator('.fam-cppl li')).toHaveCount(2);
    await shot(page, 'circulos-admin-people.png', box);
    await box.getByRole('button', { name: 'Listo' }).click();
    // what it sees, and why
    await box.getByRole('button', { name: 'Qué ve' }).click();
    const rep = box.locator('.fam-creport');
    await expect(rep.locator('h4')).toHaveText('Qué ve este círculo: 4 recuerdos');
    const row = rep.locator('.fam-cmem', { hasText: 'Paseo en bote' });
    await expect(row).toContainText('sale Ana');
    await row.getByRole('button', { name: 'Quitar' }).click();
    await expect(rep.locator('h4')).toHaveText('Qué ve este círculo: 3 recuerdos');
    await expect(rep.locator('.fam-cmem', { hasText: 'Paseo en bote' })).toContainText('Quitado de este círculo');
    await expect(rep.locator('.fam-cmem', { hasText: 'Paseo en bote' }).getByRole('button', { name: 'Volver a poner' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    await shot(page, 'circulos-admin-que-ve.png', box);
    // rename
    await box.getByRole('button', { name: 'Cambiar nombre' }).click();
    await box.locator('#fam-cren').fill('Rama Muestra');
    await box.getByRole('button', { name: 'Guardar' }).click();
    await expect(box.locator('.fam-crow b').first()).toHaveText('Rama Muestra');
    // give it to someone: then it cannot be deleted
    await page.locator('.fam-mrow', { hasText: 'Otro Lejano' }).getByRole('button', { name: 'Editar' }).click();
    const form = page.locator('.fam-mform').first();
    await form.getByLabel(/Solo lo de algunos círculos/).check();
    await form.getByLabel('Rama Muestra').check();
    await form.getByRole('button', { name: 'Guardar' }).click();
    await expect(page.locator('.fam-mrow', { hasText: 'Otro Lejano' }).locator('.fam-mcirc')).toHaveText('Ve: Rama Muestra');
    await expect(box.locator('.fam-crow')).toContainText('Lo ven: Otro Lejano');
    await expect(box.getByRole('button', { name: 'Borrar' })).toHaveCount(0);
    await shot(page, 'circulos-admin-circles.png', box);

    // the preview: the site as that circle, a clear bar, nothing to change, an easy way back
    await box.getByRole('button', { name: 'Ver como este círculo' }).click();
    const bar = page.locator('#zs-preview-bar');
    await expect(bar).toContainText('Vista previa: así lo ve el círculo «Rama Muestra». Solo para mirar.');
    await expect(page.locator('#fam-admin')).toHaveCount(0);
    await expect(page.locator('a[href="tenis.html"]')).toHaveCount(0);
    await shot(page, 'circulos-preview-hub.png');
    await page.goto('/recuerdos.html');
    await expect(page.locator('#zs-preview-bar')).toBeVisible();
    await expect(page.locator('.rc-card').first()).toBeVisible();
    const text = await page.locator('#rc-root, main').first().innerText();
    for (const t of ['Asado en el campo', 'Cumpleaños de Carla', 'La playa con Ana']) expect(text).toContain(t);
    for (const t of ['Paseo en bote', 'Navidad en la casa grande']) expect(text).not.toContain(t);
    await shot(page, 'circulos-preview-recuerdos.png');
    await page.getByRole('link', { name: 'Salir de la vista previa' }).click();
    // the server's 302 to "/" clears the cookie; Playwright does not route the redirect's own
    // request, so the hub is asked for again here
    await page.waitForURL(/127\.0\.0\.1:\d+\/$/);
    expect((await page.context().cookies()).some(c => c.name === 'zs_circulo')).toBe(false);
    await page.goto('/');
    await expect(page.locator('#zs-preview-bar')).toHaveCount(0);
    await expect(page.locator('#fam-admin')).toBeVisible();
  });

  test('an admin, from a memory in Recuerdos: which circles see it, and puts it in one by hand', async ({ page }) => {
    S = await site();
    const A = await circleWith(S, 'Rama de Ana', ['I1'], []);
    await page.setViewportSize({ width: 360, height: 780 });
    await S.open(page, ADMIN, '/recuerdos.html#v-cinta-01-03');
    const sheet = page.locator('dialog.rc-sheet');
    await expect(sheet.locator('h2')).toHaveText('Cumpleaños de Carla');
    await sheet.getByRole('button', { name: 'Quién lo ve (círculos)' }).click();
    const c = sheet.locator('.rc-circ');
    await expect(c.locator('li', { hasText: 'Rama de Ana' })).toContainText('No lo ve');
    await c.getByRole('button', { name: 'Poner a mano' }).click();
    await expect(c.locator('li', { hasText: 'Rama de Ana' })).toContainText('Lo ve: puesto a mano');
    await c.scrollIntoViewIfNeeded();
    await shot(page, 'circulos-admin-memory.png', c);
    const file = JSON.parse(fs.readFileSync(path.join(S.dataDir, '_circulos.json'), 'utf8'));
    expect(file.circles[A].include).toEqual(['v-cinta-01-03']);
  });
});
