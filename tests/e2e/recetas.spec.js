// @ts-check
// Recetas, the family's recipes (recetas.html on zavalaguzman.com), in a browser. The page is
// the real file with the tags the family server writes into it (vps/family-site.js
// injectPage), and its /api/... calls (JSON and the photos) are answered by a stand-in for the
// site: the real handler on 127.0.0.1 over a temporary folder, with Cloudflare Access played by
// tests/helpers/fake-access.js. Nothing reaches a real server. Every person, email, recipe and
// picture is invented (the pictures are drawn here).
//
// RECETAS_SHOTS=<folder> also saves phone and desktop screenshots there (for a PR); without
// it nothing is written.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const zlib = require('zlib');
const FS = require('../../vps/family-site.js');
const access = require('../../vps/cf-access.js');
const FA = require('../helpers/fake-access.js');

const REPO = path.join(__dirname, '..', '..');
const PAGE = fs.readFileSync(path.join(REPO, 'recetas.html'), 'utf8');
const HUB = fs.readFileSync(path.join(REPO, 'familia.html'), 'utf8');
const ADMIN = 'organiza@example.com';
const ANA = 'ana.prueba@example.com';
const LUIS = 'luis.ejemplo@example.com';
const LIM = 'dora.limitada@example.com';
const SHOTS = process.env.RECETAS_SHOTS || '';
const NOW = new Date('2026-12-20T18:00:00Z');
const key = FA.makeKey('recetas-e2e');
const PHONE = { width: 390, height: 844 };

// ---- invented pictures: a PNG drawn pixel by pixel ----
const CRC = (() => { const t = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(buf) { let c = 0xFFFFFFFF; for (const b of buf) c = CRC[(c ^ b) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
function png(w, h, px) {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 3 + 1)] = 0;
    for (let x = 0; x < w; x++) { const [r, g, b] = px(x, y); const o = y * (w * 3 + 1) + 1 + x * 3; raw[o] = r; raw[o + 1] = g; raw[o + 2] = b; }
  }
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc32(td)); return Buffer.concat([len, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
// a handwritten-looking card: cream paper, blue ruled lines, wavy "writing"
const CARD = png(900, 640, (x, y) => {
  const line = (y - 70) % 56;
  if (y > 70 && line < 2) return [150, 180, 220];
  const row = Math.floor((y - 70) / 56), inRow = (y - 70) % 56;
  const len = 300 + ((row * 137) % 480);
  if (y > 100 && row < 9 && x > 60 && x < 60 + len && Math.abs(inRow - 30 - 6 * Math.sin(x / 9 + row)) < 2.2) return [40, 50, 110];
  return [250, 244, 226];
});
// a dish: a plate with something golden on a wooden table
const DISH = png(1000, 750, (x, y) => {
  const dx = (x - 500) / 360, dy = (y - 390) / 250, d = dx * dx + dy * dy;
  if (d < 0.45) { const k = Math.sin(x / 13) * Math.cos(y / 11); return [214 + 20 * k, 150 + 30 * k, 60]; }
  if (d < 1) return [246, 243, 236];
  const grain = 18 * Math.sin(y / 7 + Math.sin(x / 40) * 3);
  return [150 + grain, 98 + grain / 2, 60];
});

const QUEQUE = {
  title: 'Queque de limón', from: 'La receta de la tía Prueba', servings: 8, time: '1 hora', tags: ['postre', 'once'],
  story: 'Lo hacía los domingos para la once. Siempre decía que el secreto es no abrir el horno antes de tiempo.',
  ingredients: 'Para la masa:\n3 tazas de harina\n1 1/2 taza de azúcar\n4 huevos\n200 g de mantequilla\nRalladura de 2 limones\nUna pizca de sal\nPara el almíbar:\n1/2 taza de jugo de limón',
  steps: '1. Prender el horno a 180°.\n2. Batir la mantequilla con el azúcar hasta que esté cremosa.\n3. Agregar los huevos de a uno.\n4. Incorporar la harina y la ralladura.\n5. Hornear 45 minutos y bañar con el almíbar.'
};

/** @type {any} */ let jwks;
test.beforeAll(async () => { jwks = await FA.jwksServer([key]); });
test.afterAll(async () => { await new Promise(r => jwks.server.close(r)); });

async function shot(page, name, full = true) {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: path.join(SHOTS, name), fullPage: full });
}

async function site(o = {}) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'recetas-e2e-'));
  const verifier = access.createVerifier({ team: FA.TEAM, aud: FA.AUD, certsUrl: jwks.url });
  const server = http.createServer(FS.createHandler({ openDoor: true, dataDir, rootDir: REPO, verifier, admins: [ADMIN], log: () => {}, now: () => NOW, activity: { flushMs: -1 } }));
  await new Promise(r => server.listen(0, '127.0.0.1', () => r(null)));
  const base = 'http://127.0.0.1:' + /** @type {any} */ (server.address()).port;
  async function call(method, url, as, body, type) {
    const headers = { 'cf-access-jwt-assertion': FA.sign(key, { email: as }) };
    if (body !== undefined) headers['content-type'] = type || 'application/json';
    const r = await fetch(base + url, { method, headers, body: body === undefined ? undefined : Buffer.isBuffer(body) ? body : JSON.stringify(body) });
    const out = { status: r.status, body: await r.json().catch(() => null) };
    if (r.status !== 200) throw new Error(method + ' ' + url + ': ' + r.status + ' ' + JSON.stringify(out.body));
    return out;
  }
  await call('GET', '/api/me', ADMIN);
  await call('PUT', '/api/family/config', ADMIN, { apps: { recetas: true } });
  const ids = {};
  ids.ana = (await call('POST', '/api/family/members', ADMIN, { name: 'Ana Prueba', email: ANA })).body.id;
  ids.luis = (await call('POST', '/api/family/members', ADMIN, { name: 'Luis Ejemplo', email: LUIS })).body.id;
  for (const e of [ANA, LUIS]) await call('GET', '/api/me', e);
  const R = {};
  if (o.recipes !== false) {
    const dish = (await call('POST', '/api/family/recetas/photos', ANA, DISH, 'image/png')).body.photo.id;
    const card = (await call('POST', '/api/family/recetas/photos', ANA, CARD, 'image/png')).body.photo.id;
    R.queque = (await call('POST', '/api/family/recetas/recipes', ANA, Object.assign({}, QUEQUE, { members: [ids.luis], photos: [{ id: dish, kind: 'plato' }, { id: card, kind: 'tarjeta' }] }))).body.recipe.id;
    R.porotos = (await call('POST', '/api/family/recetas/recipes', LUIS, { title: 'Porotos granados', from: 'Del campo', tags: ['verano'], ingredients: '1 kg de porotos granados\n2 choclos\n1 zapallo\nAlbahaca a gusto', steps: 'Cocer los porotos.\nAgregar el zapallo y el choclo.' })).body.recipe.id;
    const card2 = (await call('POST', '/api/family/recetas/photos', LUIS, CARD, 'image/png')).body.photo.id;
    R.calzones = (await call('POST', '/api/family/recetas/recipes', LUIS, { title: 'Calzones rotos', tags: ['once'], photos: [{ id: card2, kind: 'tarjeta' }] })).body.recipe.id;
  }
  return {
    dataDir, ids, R, call,
    close: async () => { await new Promise(r => server.close(r)); fs.rmSync(dataDir, { recursive: true, force: true }); },
    // a browser page signed in as `as`: the page gets the injected tags, /api/... goes to the stand-in
    async open(page, as, url = '/recetas.html') {
      await page.route(/tail57521e\.ts\.net/, r => r.abort());
      await page.clock.setFixedTime(NOW);
      await page.addInitScript(() => {
        const w = /** @type {any} */ (window);
        w.__wake = 0; w.__released = 0; w.__printed = 0;
        const lock = { release() { w.__released++; return Promise.resolve(); }, addEventListener() {} };
        Object.defineProperty(Navigator.prototype, 'wakeLock', { configurable: true, get: () => ({ request: () => { w.__wake++; return Promise.resolve(lock); } }) });
        w.print = () => { w.__printed++; };
      });
      const me = (await call('GET', '/api/me', as)).body;
      const tags = { id: me.id, name: me.name, named: me.named, lang: me.lang, isAdmin: me.isAdmin, treeId: me.treeId };
      if (me.limited) tags.limited = true;
      await page.route('**/recetas.html*', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: FS.injectPage(PAGE, tags) }));
      await page.route('**/familia.html*', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: FS.injectPage(HUB, tags) }));
      await page.route('**/api/**', async (route) => {
        const req = route.request(), u = new URL(req.url()), h = req.headers();
        const headers = { 'cf-access-jwt-assertion': FA.sign(key, { email: as }) };
        for (const k of ['content-type']) if (h[k]) headers[k] = h[k];
        const body = req.method() === 'GET' || req.method() === 'HEAD' ? undefined : req.postDataBuffer() || undefined;
        const r = await fetch(base + u.pathname + u.search, { method: req.method(), headers, body });
        const out = {};
        for (const k of ['content-type', 'content-length', 'cache-control']) { const v = r.headers.get(k); if (v) out[k] = v; }
        return route.fulfill({ status: r.status, headers: out, body: Buffer.from(await r.arrayBuffer()) });
      });
      await page.goto(url);
      return me;
    }
  };
}

test.describe('Recetas', () => {
  /** @type {any} */ let S;
  test.afterEach(async () => { if (S) await S.close(); S = null; });

  test('empty at first; on a phone, a photographed card alone is a recipe; someone else types it in', async ({ page, browser }) => {
    S = await site({ recipes: false });
    await page.setViewportSize(PHONE);
    await S.open(page, ANA);
    await expect(page.getByRole('heading', { name: 'Todavía no hay recetas' })).toBeVisible();
    await shot(page, 'recetas-empty-phone.png');
    await page.getByRole('link', { name: 'Agregar la primera receta' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Agregar una receta' })).toBeVisible();
    // nothing yet: it says what is missing
    await page.getByRole('button', { name: 'Guardar la receta' }).click();
    await expect(page.getByRole('alert')).toHaveText('Falta el título.');
    await page.getByLabel('Título').fill('Pan amasado de la tarjeta');
    await page.getByRole('button', { name: 'Guardar la receta' }).click();
    await expect(page.getByRole('alert')).toContainText('agrega una foto de la tarjeta');
    await page.getByLabel('De quién es').fill('Del cuaderno de la cocina');
    // the card's photo: made a JPEG on the phone before it goes
    const sent = [];
    page.on('request', r => { if (r.method() === 'POST' && /\/api\/family\/recetas\/photos$/.test(r.url())) sent.push(r.headers()['content-type']); });
    await page.getByLabel('Agregar una foto de la tarjeta escrita a mano').setInputFiles({ name: 'tarjeta.png', mimeType: 'image/png', buffer: CARD });
    await expect(page.locator('.rt-pcell img')).toHaveCount(1);
    expect(sent).toEqual(['image/jpeg']);
    await expect(page.locator('.rt-pcell [data-v="tarjeta"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByText('Mira la tarjeta mientras escribes')).toBeVisible();
    // what is typed is kept on this device until it is saved (a phone's camera can reload the page)
    await page.reload();
    await expect(page.getByLabel('Título')).toHaveValue('Pan amasado de la tarjeta');
    await expect(page.locator('.rt-pcell img')).toHaveCount(1);
    await shot(page, 'recetas-editor-phone.png');
    await page.getByRole('button', { name: 'Guardar la receta' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Pan amasado de la tarjeta' })).toBeVisible();
    await expect(page.getByRole('status')).toHaveText('¡Guardada! Ya está en las recetas de la familia.');
    await expect(page.getByRole('heading', { name: 'Falta escribirla' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'La tarjeta original' })).toBeVisible();
    const id = /#\/r\/(r[a-f0-9]{10})$/.exec(page.url())[1];
    const stored = JSON.parse(fs.readFileSync(path.join(S.dataDir, '_recetas', 'recipes', id + '.json'), 'utf8'));
    expect(stored).toMatchObject({ title: 'Pan amasado de la tarjeta', from: 'Del cuaderno de la cocina', ingredients: '', photos: [{ kind: 'tarjeta' }] });
    const file = fs.readdirSync(path.join(S.dataDir, '_recetas', 'photos')).find(f => f.startsWith(stored.photos[0].id + '.'));
    expect(file).toMatch(/\.jpg$/);
    // the list says so, and invites someone to type it in
    await page.getByRole('link', { name: 'Recetas', exact: true }).click();
    await expect(page.locator('.rt-item.missing')).toContainText('Falta escribirla');
    await expect(page.locator('.rt-invite')).toContainText('¿La escribes tú?');
    // Luis, on his own phone, types it in with the card above the boxes
    const ctx = await browser.newContext({ viewport: PHONE });
    const p2 = await ctx.newPage();
    await S.open(p2, LUIS, '/recetas.html#/r/' + id);
    await p2.getByRole('link', { name: 'Escribirla ahora' }).click();
    await expect(p2.locator('.rt-cardref img')).toBeVisible();
    await expect(p2.getByLabel('Ingredientes')).toBeFocused();
    await p2.getByLabel('Ingredientes').fill('1 kg de harina\n2 cucharaditas de sal\n1 taza de agua tibia');
    await p2.getByLabel('Preparación').fill('Mezclar todo.\nAmasar hasta que quede suave.\nHornear.');
    // he cannot take out Ana's photo: no button for it
    await expect(p2.locator('.rt-pdel')).toHaveCount(0);
    await p2.getByRole('button', { name: 'Guardar cambios' }).click();
    await expect(p2.getByRole('status')).toHaveText('Cambios guardados.');
    await expect(p2.getByRole('heading', { name: 'Falta escribirla' })).toHaveCount(0);
    await expect(p2.locator('.rt-ings li')).toHaveCount(3);
    await ctx.close();
  });

  test('a recipe: portions scale what reads safely; ticks stay; search ignores accents; tags filter', async ({ page }) => {
    S = await site();
    await page.setViewportSize(PHONE);
    await S.open(page, LUIS);
    await expect(page.locator('.rt-item')).toHaveCount(3);
    await shot(page, 'recetas-list-phone.png');
    // accents and case do not matter; the ingredients are searched too
    await page.getByLabel('Buscar').fill('LIMON');
    await expect(page.locator('.rt-item')).toHaveCount(1);
    await page.getByLabel('Buscar').fill('zapallo');
    await expect(page.locator('.rt-item b')).toHaveText(['Porotos granados']);
    await page.getByLabel('Buscar').fill('');
    await page.getByRole('button', { name: /^once/ }).click();
    await expect(page.locator('.rt-item b')).toHaveText(['Calzones rotos', 'Queque de limón']);
    await page.getByRole('button', { name: /Falta escribirla/ }).click();
    await expect(page.locator('.rt-item b')).toHaveText(['Calzones rotos']);
    await page.getByRole('button', { name: /Falta escribirla/ }).click();
    await page.getByRole('button', { name: /^once/ }).click();
    await page.locator('.rt-item', { hasText: 'Queque de limón' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Queque de limón' })).toBeVisible();
    await expect(page.locator('.rt-fromline')).toHaveText('La receta de la tía Prueba · Luis Ejemplo');
    await expect(page.getByRole('heading', { name: 'La historia' })).toBeVisible();
    const ings = page.locator('#rt-ings .rt-ing');
    await expect(ings).toHaveText(['3 tazas de harina', '1 1/2 taza de azúcar', '4 huevos', '200 g de mantequilla', 'Ralladura de 2 limones', 'Una pizca de sal', '1/2 taza de jugo de limón']);
    await expect(page.locator('.rt-ihead')).toHaveText(['Para la masa', 'Para el almíbar']);
    await expect(page.locator('.rt-steps p')).toHaveText([/^Prender el horno/, /^Batir/, /^Agregar/, /^Incorporar/, /^Hornear/]);
    // half: 4 portions
    for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Menos porciones' }).click();
    await expect(page.locator('#rt-want')).toHaveText('4');
    await expect(ings).toHaveText(['1 1/2 tazas de harina', '3/4 taza de azúcar', '2 huevos', '100 g de mantequilla', 'Ralladura de 2 limones *', 'Una pizca de sal *', '1/4 taza de jugo de limón']);
    await expect(page.locator('.rt-skipnote')).toContainText('quedan como están escritas');
    await page.getByRole('button', { name: 'Como está escrita (8)' }).click();
    await expect(page.locator('#rt-want')).toHaveText('8');
    await expect(page.locator('.rt-noscale')).toHaveCount(0);
    // tick two off; they stay after a reload (on this device, for this person)
    await ings.nth(0).click();
    await ings.nth(2).click();
    await expect(page.locator('.rt-ing.done')).toHaveCount(2);
    await shot(page, 'recetas-recipe-phone.png');
    await page.reload();
    await expect(page.locator('.rt-ing.done')).toHaveCount(2);
    await page.getByRole('button', { name: 'Desmarcar todo' }).click();
    await expect(page.locator('.rt-ing.done')).toHaveCount(0);
    // print
    await page.getByRole('button', { name: 'Imprimir' }).click();
    expect(await page.evaluate(() => /** @type {any} */ (window).__printed)).toBe(1);
    // a recipe with no portions scales by ×½ ×2 ×3
    await page.goto('/recetas.html#/r/' + S.R.porotos);
    await expect(page.getByRole('heading', { level: 1, name: 'Porotos granados' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Más porciones' })).toHaveCount(0);
    await page.getByRole('button', { name: '×2' }).click();
    await expect(page.getByRole('button', { name: '×2' })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#rt-ings .rt-ing')).toHaveText(['2 kg de porotos granados', '4 choclos', '2 zapallos', 'Albahaca a gusto *']);
    await page.getByRole('button', { name: 'La mitad' }).click();
    await expect(page.locator('#rt-ings .rt-ing')).toHaveText(['0,5 kg de porotos granados', '1 choclo', '1/2 zapallo', 'Albahaca a gusto *']);
  });

  test('Cocinar: large, one step at a time, the screen kept awake; Back closes it; a photo opens large', async ({ page }) => {
    S = await site();
    await page.setViewportSize(PHONE);
    await S.open(page, ANA, '/recetas.html#/r/' + S.R.queque);
    await expect(page.getByRole('heading', { level: 1, name: 'Queque de limón' })).toBeVisible();
    await page.getByRole('link', { name: 'Cocinar' }).click();
    const layer = page.locator('dialog.rt-layer.cook');
    await expect(layer).toBeVisible();
    expect(page.url()).toMatch(/#\/r\/r[a-f0-9]{10}\/cocinar$/);
    await expect(layer.locator('#rt-cpos')).toHaveText('Antes de empezar');
    await expect(layer.locator('.rt-ing')).toHaveCount(7);
    await expect(layer.getByText('La pantalla se queda encendida')).toBeVisible();
    expect(await page.evaluate(() => /** @type {any} */ (window).__wake)).toBe(1);
    // ticking here ticks the page too
    await layer.locator('.rt-ing').nth(1).click();
    await layer.getByRole('button', { name: 'Siguiente' }).click();
    await expect(layer.locator('#rt-cpos')).toHaveText('Paso 1 de 5');
    await expect(layer.locator('.rt-cstep')).toHaveText('Prender el horno a 180°.');
    await shot(page, 'recetas-cocinar-phone.png', false);
    await layer.getByRole('button', { name: 'Letra más grande' }).click();
    await page.keyboard.press('ArrowRight');
    await expect(layer.locator('#rt-cpos')).toHaveText('Paso 2 de 5');
    for (let i = 0; i < 3; i++) await layer.getByRole('button', { name: 'Siguiente' }).click();
    await expect(layer.locator('#rt-cpos')).toHaveText('Paso 5 de 5');
    await expect(layer.getByRole('button', { name: '¡Listo!' })).toBeVisible();
    // the phone's Back closes it, and lets go of the screen
    await page.goBack();
    await expect(layer).toBeHidden();
    expect(page.url()).toMatch(/#\/r\/r[a-f0-9]{10}$/);
    expect(await page.evaluate(() => /** @type {any} */ (window).__released)).toBe(1);
    await expect(page.locator('#rt-ings .rt-ing.done')).toHaveCount(1);
    // opened again and closed with ¡Listo!: back where it was, one step back in history
    await page.getByRole('link', { name: 'Cocinar' }).click();
    await expect(layer).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(layer).toBeHidden();
    expect(page.url()).toMatch(/#\/r\/r[a-f0-9]{10}$/);
    // a photo, large; Back closes it
    await page.locator('.rt-dish .rt-photo').click();
    const viewer = page.locator('dialog.rt-layer.viewer');
    await expect(viewer).toBeVisible();
    await expect(viewer.locator('figcaption')).toHaveText('Foto del plato · la subió Ana Prueba');
    await viewer.getByRole('button', { name: 'Siguiente' }).click();
    await expect(viewer.locator('figcaption')).toHaveText('La tarjeta escrita a mano · la subió Ana Prueba');
    await page.goBack();
    await expect(viewer).toBeHidden();
    // a recipe that is only its card: Cocinar shows the card, large
    await page.goto('/recetas.html#/r/' + S.R.calzones + '/cocinar');
    await expect(layer).toBeVisible();
    await expect(layer.locator('img.rt-cphoto')).toBeVisible();
    await layer.getByRole('button', { name: 'Cerrar Cocinar' }).click();
    await expect(layer).toBeHidden();
    await expect(page.getByRole('heading', { level: 1, name: 'Calzones rotos' })).toBeVisible();
  });

  test('who may do what on the page: delete and history; English with one tap', async ({ page }) => {
    S = await site();
    await page.setViewportSize(PHONE);
    await S.open(page, LUIS, '/recetas.html#/r/' + S.R.queque);
    await expect(page.getByRole('heading', { level: 1, name: 'Queque de limón' })).toBeVisible();
    // not his: no delete, no history
    await expect(page.getByRole('button', { name: 'Borrar' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Historial' })).toHaveCount(0);
    await page.getByRole('button', { name: 'EN', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Ingredients' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Cook' })).toBeVisible();
    await page.getByRole('button', { name: 'ES', exact: true }).click();
    // his own: delete it
    await page.goto('/recetas.html#/r/' + S.R.porotos);
    await page.getByRole('button', { name: 'Borrar' }).click();
    await page.getByRole('button', { name: 'Sí, borrar' }).click();
    await expect(page.getByRole('status')).toHaveText('Borrada. Un administrador la puede recuperar.');
    await expect(page.locator('.rt-item')).toHaveCount(2);
  });

  test('an admin brings a deleted recipe back and an earlier version', async ({ page }) => {
    S = await site();
    await S.call('PUT', '/api/family/recetas/recipes/' + S.R.porotos, LUIS, { title: 'Porotos granados del campo' });
    await S.call('DELETE', '/api/family/recetas/recipes/' + S.R.calzones, LUIS);
    await page.setViewportSize({ width: 1200, height: 900 });
    await S.open(page, ADMIN);
    await page.getByText('Administrar: recetas borradas').click();
    await page.locator('.rt-admin').getByRole('button', { name: 'Restaurar' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Calzones rotos' })).toBeVisible();
    await page.goto('/recetas.html#/r/' + S.R.porotos);
    await page.getByRole('button', { name: 'Historial' }).click();
    await page.locator('.rt-hist').getByRole('button', { name: 'Restaurar' }).click();
    await page.getByRole('button', { name: 'Sí, volver a esta' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Porotos granados' })).toBeVisible();
    await expect(page.getByRole('status')).toHaveText('Volvió a la versión anterior.');
  });

  test('desktop: the list and a recipe', async ({ page }) => {
    S = await site();
    await page.setViewportSize({ width: 1280, height: 900 });
    await S.open(page, ANA);
    await expect(page.locator('.rt-item')).toHaveCount(3);
    // the two photos load (the third recipe has none: its drawing)
    await expect.poll(() => page.evaluate(() => Array.from(document.querySelectorAll('.rt-item img')).map(i => i.complete && i.naturalWidth > 0))).toEqual([true, true]);
    await shot(page, 'recetas-list-desktop.png');
    await page.locator('.rt-item', { hasText: 'Queque de limón' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Queque de limón' })).toBeVisible();
    // ingredients and steps side by side
    const a = await page.locator('#rt-ingsec').boundingBox(), b = await page.locator('.rt-steps').boundingBox();
    expect(b.x).toBeGreaterThan(a.x + a.width - 2);
    await shot(page, 'recetas-recipe-desktop.png');
    await page.goto('/recetas.html#/r/' + S.R.queque + '/cocinar');
    await expect(page.locator('dialog.rt-layer.cook')).toBeVisible();
    await shot(page, 'recetas-cocinar-desktop.png', false);
  });

  test('the hub lists it under Más for the family; someone limited to a circle sees no card and gets a 404', async ({ page }) => {
    S = await site();
    await page.setViewportSize(PHONE);
    await S.open(page, ANA, '/familia.html');
    const more = page.locator('.fam-more a.fam-morelink', { hasText: 'Recetas' });
    await expect(more).toHaveAttribute('href', 'recetas.html');
    await expect(more.locator('svg')).toHaveCount(2);   // its own picture and the arrow
    // a person limited to a circle
    const circle = (await S.call('POST', '/api/family/circulos', ADMIN, { name: 'Rama de prueba' })).body.id;
    await S.call('POST', '/api/family/members', ADMIN, { name: 'Dora Limitada', email: LIM, circles: [circle] });
    const ctx = await page.context().browser().newContext({ viewport: PHONE });
    const p2 = await ctx.newPage();
    const me = await S.open(p2, LIM, '/familia.html');
    expect(me.limited).toBe(true);
    await expect(p2.locator('.fam-top')).toBeVisible();
    await expect(p2.getByText('Recetas', { exact: true })).toHaveCount(0);
    const st = await p2.evaluate(async () => [(await fetch('/api/family/recetas')).status, (await fetch('/api/family/recetas/recipes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"title":"x","ingredients":"1"}' })).status]);
    expect(st).toEqual([404, 404]);
    await ctx.close();
  });
});
