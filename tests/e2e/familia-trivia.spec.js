// @ts-check
// "¿Cuánto sabes de la familia?" in a browser (trivia.html). The start (modes,
// levels, the kinds with how many questions each can make), a round on a phone
// (a question, an answer: right or wrong marked, the moment's clip, "Ver en
// Recuerdos", "Corregir un dato" in a sheet that Back and Escape close), the end
// and the person's own best on this device; Back out of a round and "Seguir la
// partida"; a round kept across a visit to Recuerdos; "En la mesa" on a big screen
// (teams, whose turn, the score); kids' three options; English; the page away
// from the family site.
// The page is the real file with the tags the family server writes into it;
// /api/... goes to the real handler on 127.0.0.1 over a temporary folder
// (Cloudflare Access played by tests/helpers/fake-access.js). The tapes, people,
// places and words are invented; the pictures are flat colours.
//
// TRIVIA_SHOTS=<folder> also saves screenshots there (for a PR).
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
const PAGE = fs.readFileSync(path.join(REPO, 'trivia.html'), 'utf8');
const ADMIN = 'organiza@example.com';
const ANA = 'ana.prueba@example.com';
const SHOTS = process.env.TRIVIA_SHOTS || '';
const NOW = new Date('2026-12-07T20:00:00Z');
const key = FA.makeKey('trivia-e2e');

const TREE = {
  v: 1, imp: null, cfg: { map: {} },
  P: {
    I1: { g: 'Ana', s: 'Prueba', z: 'F', e: [{ t: 'BIRT', d: '1950' }], fc: [] },
    I2: { g: 'Pedro', s: 'Ejemplo', z: 'M', e: [{ t: 'BIRT', d: '1948' }], fc: ['F0'] },
    I3: { g: 'Rosa', s: 'Ejemplo', z: 'F', e: [{ t: 'BIRT', d: '1975' }], fc: ['F1'] },
    I4: { g: 'Tomás', s: 'Ejemplo', z: 'M', e: [{ t: 'BIRT', d: '1978' }], fc: ['F1'] },
    I5: { g: 'Luis', s: 'Muestra', z: 'M', e: [{ t: 'BIRT', d: '1974' }], fc: [] },
    I6: { g: 'Clara', s: 'Muestra', z: 'F', e: [{ t: 'BIRT', d: '2001' }], fc: ['F2'] },
    I7: { g: 'Marta', s: 'Ejemplo', z: 'F', e: [{ t: 'BIRT', d: '1946' }], fc: ['F0'] },
    I8: { g: 'Gabriel', s: 'Antiguo', z: 'M', e: [], fc: [] },
    I9: { g: 'Inés', s: 'Antigua', z: 'F', e: [], fc: [] }
  },
  F: { F0: { h: 'I8', w: 'I9', c: ['I2', 'I7'] }, F1: { h: 'I2', w: 'I1', c: ['I3', 'I4'] }, F2: { h: 'I5', w: 'I3', c: ['I6'] } }
};
const person = (n, id) => ({ name: n, tree: id });
const seg = (id, i, o) => Object.assign({ id, start: i * 100, end: i * 100 + 100, summary: 'Un rato tranquilo.', clip: id + '.mp4', poster: id + '.jpg' }, o);
const TAPES = [
  { v: 1, id: 'cinta-uno', title: 'Cinta Uno', collection: 'Videos de prueba', segments: [
    seg('cinta-uno-01', 0, { date: { y: 1980, m: 1, d: 5 }, title: 'Paseo al cerro', place: 'Villa Inventada', people: [person('Ana', 'I1'), person('Pedro', 'I2')] }),
    seg('cinta-uno-02', 1, { date: { y: 1986, m: 2, d: 6 }, title: 'El bote', place: 'Pueblo Norte', people: [person('Rosa', 'I3'), person('Tomás', 'I4')] }),
    seg('cinta-uno-03', 2, { date: { y: 1992, m: 3, d: 7 }, title: 'La plaza', place: 'Puerto Lejano', people: [person('Marta', 'I7'), person('Pedro', 'I2')] }),
    seg('cinta-uno-04', 3, { date: { y: 1998, m: 4, d: 8 }, title: 'Castillos de arena', place: 'Caleta Sur', people: [person('Rosa', 'I3'), person('Luis', 'I5')] })
  ] },
  { v: 1, id: 'cinta-dos', title: 'Cinta Dos', collection: 'Videos de prueba', segments: [
    seg('cinta-dos-01', 0, { date: { y: 2004, m: 5, d: 9 }, title: 'Jardín', place: 'Villa Inventada', people: [person('Clara', 'I6'), person('Rosa', 'I3')] }),
    seg('cinta-dos-02', 1, { date: { y: 2010, m: 6, d: 10 }, title: 'Columpios', place: 'Pueblo Norte', people: [person('Clara', 'I6'), person('Luis', 'I5')] }),
    seg('cinta-dos-03', 2, { date: { y: 2016, m: 7, d: 11 }, title: 'Vista al mar', place: 'Caleta Sur', people: [person('Tomás', 'I4')] })
  ] }
];
const LUGARES = {
  v: 1,
  spots: [
    { id: 'villa', name: 'Villa Inventada', lat: -33.0, lng: -71.0 }, { id: 'norte', name: 'Pueblo Norte', lat: -27.0, lng: -70.5 },
    { id: 'sur', name: 'Caleta Sur', lat: -41.5, lng: -73.0 }, { id: 'lejos', name: 'Puerto Lejano', lat: 38.7, lng: -9.1 }
  ],
  places: { 'Villa Inventada': ['villa'], 'Pueblo Norte': ['norte'], 'Caleta Sur': ['sur'], 'Puerto Lejano': ['lejos'] }
};
const DICHOS = { v: 1, dichos: [{ id: 'brindis-uno', seg: 'cinta-uno-03', t0: 1, t1: 5, kind: 'brindis', title: 'Marta brinda', text: 'Por los que vinieron de lejos, salud.', who: [person('Marta', 'I7')] }] };
// pictures and a clip from ffmpeg's test sources (without ffmpeg, made-up bytes: the pictures do not show)
const MEDIA = fs.mkdtempSync(path.join(os.tmpdir(), 'trivia-media-'));
// removed when the worker ends, not in afterAll: a worker may be given more of this file's tests after it
process.on('exit', () => { fs.rmSync(MEDIA, { recursive: true, force: true }); });
let haveMedia = false;
try {
  const ff = (args) => execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y'].concat(args), { stdio: 'ignore', timeout: 20000 });
  ff(['-f', 'lavfi', '-i', 'testsrc=size=320x240:rate=10', '-t', '2', '-pix_fmt', 'yuv420p', '-c:v', 'libx264', '-preset', 'ultrafast', '-movflags', '+faststart', path.join(MEDIA, 'clip.mp4')]);
  ff(['-f', 'lavfi', '-i', 'gradients=size=480x320:c0=0x9CC59A:c1=0x2C6B41:seed=3', '-frames:v', '1', '-q:v', '5', path.join(MEDIA, 'p.jpg')]);
  haveMedia = true;
} catch { haveMedia = false; }

/** @type {any} */ let jwks;
test.beforeAll(async () => { jwks = await FA.jwksServer([key]); });
test.afterAll(async () => { await new Promise(r => jwks.server.close(r)); });

async function shot(page, name, full) {
  if (!SHOTS) return;
  await page.evaluate(async () => { await Promise.all([...document.querySelectorAll('img')].map(i => i.complete ? null : new Promise(r => { i.onload = i.onerror = r; }))); await document.fonts.ready; });
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: path.join(SHOTS, name), fullPage: full !== false });
}

async function site() {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'trivia-e2e-'));
  const put = (rel, data) => { const f = path.join(dataDir, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, Buffer.isBuffer(data) || typeof data === 'string' ? data : JSON.stringify(data, null, 1)); };
  const d = zlib.gzipSync(Buffer.from(JSON.stringify(TREE))).toString('base64');
  put('_household/family_tree_1.json', JSON.stringify({ i: 1, ts: 7, d }));
  put('_household/family_tree.json', JSON.stringify({ v: 2, ts: 7, parts: 1, enc: 'gzip64', len: d.length, people: 9 }));
  for (const t of TAPES) put('_recuerdos/videos/' + t.id + '.json', t);
  put('_recuerdos/lugares.json', LUGARES);
  put('_recuerdos/dichos.json', DICHOS);
  const jpg = haveMedia ? fs.readFileSync(path.join(MEDIA, 'p.jpg')) : Buffer.concat([Buffer.from([0xFF, 0xD8, 0xFF, 0xE0]), Buffer.alloc(200, 9)]);
  const clip = haveMedia ? fs.readFileSync(path.join(MEDIA, 'clip.mp4')) : Buffer.concat([Buffer.from([0, 0, 0, 0x20]), Buffer.from('ftypisom'), Buffer.alloc(400, 1)]);
  for (const t of TAPES) for (const s of t.segments) { put('_recuerdos/posters/' + s.poster, jpg); put('_recuerdos/clips/' + s.clip, clip); }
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
  await call('PUT', '/api/family/config', ADMIN, { apps: { recuerdos: true, arbol: true, trivia: true } });
  await call('POST', '/api/family/members', ADMIN, { treeId: 'I6', email: ANA });
  await call('GET', '/api/me', ANA);
  const sent = /** @type {any[]} */ ([]);
  return {
    sent, call,
    close: async () => { await new Promise(r => server.close(r)); fs.rmSync(dataDir, { recursive: true, force: true }); },
    async open(page, as, url = '/trivia.html') {
      await page.route(/tail57521e\.ts\.net/, r => r.abort());
      await page.context().route(/^https:\/\/([a-z0-9.-]*\.)?(google|googleapis|gstatic|googleusercontent)\.com\//, r => r.abort());
      await page.clock.setFixedTime(NOW);
      const me = (await call('GET', '/api/me', as)).body;
      const tags = { id: me.id, name: me.name, named: me.named, lang: me.lang, isAdmin: me.isAdmin, treeId: me.treeId };
      await page.route('**/trivia.html*', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: FS.injectPage(PAGE, tags) }));
      // Recuerdos stands in as a plain page here (its own suite tests it): a link out and Back again
      await page.route('**/recuerdos.html*', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: '<!DOCTYPE html><title>Recuerdos</title><h1>Recuerdos</h1>' }));
      await page.route('**/api/**', async (route) => {
        const req = route.request(), u = new URL(req.url());
        if (u.pathname === '/api/family/recuerdos/suggestions' && req.method() === 'POST') sent.push(JSON.parse(req.postData() || 'null'));
        const headers = { 'cf-access-jwt-assertion': FA.sign(key, { email: as }) };
        for (const k of ['content-type', 'range']) { const v = req.headers()[k]; if (v) headers[k] = v; }
        const body = req.method() === 'GET' || req.method() === 'HEAD' ? undefined : req.postDataBuffer() || undefined;
        const r = await fetch(base + u.pathname + u.search, { method: req.method(), headers, body });
        const out = {};
        for (const k of ['content-type', 'content-length', 'content-range', 'accept-ranges']) { const v = r.headers.get(k); if (v) out[k] = v; }
        return route.fulfill({ status: r.status, headers: out, body: Buffer.from(await r.arrayBuffer()) });
      });
      await page.goto(url);
      return me;
    }
  };
}

const opts = (page) => page.locator('.ft-opt');
async function answerAll(page) {
  for (let i = 0; i < 40; i++) {
    await opts(page).first().click();
    await expect(page.locator('.ft-verdict')).toBeVisible();
    const next = page.locator('[data-act="next"]');
    const last = (await next.textContent()) === 'Ver el resultado';
    await next.click();
    if (last) return;
  }
}

test.describe('¿Cuánto sabes de la familia?', () => {
  /** @type {any} */ let S;
  test.afterEach(async () => { if (S) await S.close(); S = null; });

  test('on a phone: the start, a question, its answer, the correction sheet, the end and the best score', async ({ page }) => {
    S = await site();
    await page.setViewportSize({ width: 390, height: 844 });
    const me = await S.open(page, ANA);
    await expect(page.locator('h1')).toHaveText('¿Cuánto sabes de la familia?');
    await expect(page).toHaveTitle('¿Cuánto sabes de la familia? · Familia');
    const kinds = page.locator('.ft-kind');
    await expect(kinds).toHaveCount(5);
    await expect(kinds.locator('.ft-kname')).toHaveText(['¿De qué año es?', '¿Dónde fue?', '¿Quién sale aquí?', '¿Quién lo dijo?', '¿Qué son entre ellos?']);
    await expect(kinds.nth(0).locator('.ft-kn')).toHaveText('7 preguntas');
    await expect(page.getByRole('button', { name: 'Jugar', exact: true })).toHaveAttribute('aria-pressed', 'true');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await shot(page, 'trivia-phone-start.png');

    // a kind off and on again (at least one stays on)
    await kinds.nth(3).click();
    await expect(kinds.nth(3)).toHaveAttribute('aria-pressed', 'false');
    await kinds.nth(3).click();
    await expect(kinds.nth(3)).toHaveAttribute('aria-pressed', 'true');

    await page.getByRole('button', { name: 'Empezar' }).click();
    await expect(page.locator('.ft-step')).toHaveText(/^Pregunta 1 de \d+$/);
    await expect(page).toHaveURL(/#jugando$/);
    await expect(page.locator('#ft-qh')).toBeFocused();
    const total = Number((await page.locator('.ft-step').textContent()).split(' de ')[1]);
    expect(total).toBeGreaterThan(5);
    expect(await opts(page).count()).toBeGreaterThanOrEqual(3);
    // nothing on the page says which is right before answering
    expect(await page.locator('.ft-opt.right, .ft-opt.wrong').count()).toBe(0);
    await shot(page, 'trivia-phone-question.png');

    await opts(page).nth(1).click();
    await expect(page.locator('.ft-verdict')).toBeVisible();
    await expect(page.locator('.ft-opt.right')).toHaveCount(1);
    await expect(page.locator('.ft-opt[disabled]')).toHaveCount(await opts(page).count());
    const verdict = await page.locator('.ft-verdict').textContent();
    if (verdict === '¡Bien!') await expect(page.locator('.ft-opt.wrong')).toHaveCount(0);
    else { expect(verdict).toMatch(/^Era: /); await expect(page.locator('.ft-opt.wrong')).toHaveCount(1); }
    await expect(page.getByRole('link', { name: 'Ver en Recuerdos' })).toHaveAttribute('href', /^recuerdos\.html#[av]-/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await shot(page, 'trivia-phone-answer.png');

    // "Corregir un dato": a sheet; Escape closes it, Back closes it, and a note reaches the admins
    await page.getByRole('button', { name: 'Corregir un dato' }).click();
    const sheet = page.locator('dialog.ft-sheet');
    await expect(sheet).toBeVisible();
    await expect(sheet.locator('#ft-fixt')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(sheet).toBeHidden();
    await expect(page.getByRole('button', { name: 'Corregir un dato' })).toBeFocused();
    await page.getByRole('button', { name: 'Corregir un dato' }).click();
    await expect(sheet).toBeVisible();
    await page.goBack();
    await expect(sheet).toBeHidden();
    await expect(page.locator('.ft-verdict')).toBeVisible();    // still in the round, at the answer
    await page.getByRole('button', { name: 'Corregir un dato' }).click();
    await sheet.getByRole('button', { name: 'Enviar' }).click();
    await expect(sheet.locator('.fam-msg.err')).toHaveText('Escribe qué hay que corregir.');
    await sheet.locator('#ft-fixt').fill('El año está mal, fue un verano antes.');
    await shot(page, 'trivia-phone-fix.png', false);
    await sheet.getByRole('button', { name: 'Enviar' }).click();
    await expect(sheet.locator('.ft-thanks')).toHaveText('¡Gracias! Lo verá un administrador de la familia.');
    expect(S.sent).toEqual([expect.objectContaining({ kind: 'note', text: expect.stringMatching(/^Trivia \(.+\): El año está mal, fue un verano antes\.$/), memory: expect.stringMatching(/^[av]-/) })]);
    const queue = (await S.call('GET', '/api/family/recuerdos/suggestions', ADMIN)).body.suggestions;
    expect(queue.map(q => q.text)).toEqual([S.sent[0].text]);
    await sheet.getByRole('button', { name: 'Cerrar' }).click();
    await expect(sheet).toBeHidden();

    // the rest of the round, then the end: the score and the person's own best, on this device only
    await page.locator('[data-act="next"]').click();
    await answerAll(page);
    await expect(page.locator('#ft-endh')).toHaveText(/^Acertaste \d+ de \d+$/);
    await shot(page, 'trivia-phone-end.png');
    const stored = await page.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null'), 'zs_familia_trivia_' + me.id);
    expect(stored.best.normal.n).toBeGreaterThan(5);
    await page.getByRole('button', { name: 'Cambiar preguntas' }).click();
    await expect(page.locator('.ft-best')).toHaveText(/^Tu mejor puntaje: \d+ de \d+$/);
  });

  test('Back leaves a round, "Seguir la partida" brings it back; a visit to Recuerdos and Back goes on where it was', async ({ page }) => {
    S = await site();
    await page.setViewportSize({ width: 390, height: 844 });
    await S.open(page, ANA);
    // kinship questions may have no moment to link to: left out of this round
    await page.locator('.ft-kind[data-v="parentesco"]').click();
    await expect(page.locator('.ft-kind[data-v="parentesco"]')).toHaveAttribute('aria-pressed', 'false');
    await page.getByRole('button', { name: 'Empezar' }).click();
    await opts(page).first().click();
    await page.locator('[data-act="next"]').click();
    await expect(page.locator('.ft-step')).toHaveText(/^Pregunta 2 de/);
    const prompt = await page.locator('#ft-qh').textContent();
    await page.goBack();
    await expect(page.locator('.ft-resume')).toContainText('Tienes una partida a medias: pregunta 2 de');
    await page.getByRole('button', { name: 'Seguir la partida' }).click();
    await expect(page.locator('.ft-step')).toHaveText(/^Pregunta 2 de/);
    await expect(page.locator('#ft-qh')).toHaveText(prompt);
    await opts(page).first().click();
    await page.getByRole('link', { name: 'Ver en Recuerdos' }).click();
    await expect(page.locator('h1')).toHaveText('Recuerdos');
    await page.goBack();
    await expect(page.locator('.ft-step')).toHaveText(/^Pregunta 2 de/);
    await expect(page.locator('.ft-verdict')).toBeVisible();   // the answer it had, still there
    // "Salir": out of the round
    await page.getByRole('button', { name: 'Salir' }).click();
    await expect(page.getByRole('button', { name: 'Seguir la partida' })).toBeVisible();
    await page.getByRole('button', { name: 'Empezar otra' }).click();
    await expect(page.locator('.ft-resume')).toHaveCount(0);
  });

  test('En la mesa on a big screen: teams take turns and the screen keeps the score; kids get three options; English', async ({ page }) => {
    S = await site();
    await page.setViewportSize({ width: 1280, height: 800 });
    await S.open(page, ANA);
    await page.getByRole('button', { name: 'En la mesa' }).click();
    await page.locator('[data-team="0"]').fill('Los Abuelos');
    await page.locator('[data-team="1"]').fill('Los Nietos');
    await page.getByRole('button', { name: 'Otro equipo' }).click();
    await expect(page.locator('[data-team="2"]')).toBeFocused();
    await page.getByRole('button', { name: 'Un equipo menos' }).click();
    await shot(page, 'trivia-mesa-start.png');
    await page.getByRole('button', { name: 'Empezar' }).click();
    await expect(page.locator('.ft-score li')).toHaveCount(2);
    await expect(page.locator('.ft-turn')).toHaveText('Responde: Los Abuelos');
    await expect(page.locator('.ft-score li.now .ft-tname')).toHaveText('Los Abuelos');
    const size = await page.locator('#ft-qh').evaluate(e => parseFloat(getComputedStyle(e).fontSize));
    expect(size).toBeGreaterThanOrEqual(36);
    await shot(page, 'trivia-mesa-question.png', false);
    await opts(page).first().click();
    await expect(page.locator('.ft-verdict')).toBeVisible();
    const right = (await page.locator('.ft-verdict').textContent()) === '¡Bien!';
    await expect(page.locator('.ft-score li').nth(0).locator('b')).toHaveText(right ? '1' : '0');
    await shot(page, 'trivia-mesa-answer.png', false);
    await page.locator('[data-act="next"]').click();
    await expect(page.locator('.ft-turn')).toHaveText('Responde: Los Nietos');
    await answerAll(page);
    await expect(page.locator('#ft-endh')).toHaveText(/^(¡Ganó Los (Abuelos|Nietos)!|¡Empate!)$/);
    await shot(page, 'trivia-mesa-end.png', false);
    // the table keeps no best score of anyone
    await page.getByRole('button', { name: 'Cambiar preguntas' }).click();
    await expect(page.locator('.ft-best')).toHaveCount(0);

    // kids: three options
    await page.getByRole('button', { name: 'Jugar', exact: true }).click();
    await page.getByRole('button', { name: 'Para niños' }).click();
    await expect(page.getByRole('button', { name: 'Para niños' })).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: 'Empezar' }).click();
    await expect(opts(page)).toHaveCount(3);
    await page.getByRole('button', { name: 'Salir' }).click();

    // English, saved with the person
    await page.getByRole('button', { name: 'EN', exact: true }).click();
    await expect(page.locator('h1')).toHaveText('How well do you know the family?');
    await expect(page.locator('.ft-kind .ft-kname').first()).toHaveText('What year is it?');
    await expect.poll(async () => (await S.call('GET', '/api/me', ANA)).body.lang).toBe('en');
  });

  test('away from the family site the page only says where it belongs', async ({ page }) => {
    await page.route(/tail57521e\.ts\.net/, r => r.abort());
    await page.context().route(/^https:\/\/([a-z0-9.-]*\.)?(google|googleapis|gstatic|googleusercontent)\.com\//, r => r.abort());
    await page.goto('/trivia.html');
    await expect(page.locator('.fam-hello p')).toContainText('Esta página es parte del sitio de la familia');
    await expect(page.locator('.ft-kind')).toHaveCount(0);
  });
});
