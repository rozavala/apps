// @ts-check
// Cancionero, the family's songs and poems (cancionero.html on
// zavalaguzman.com), in a browser. The page is the real file with the tags
// the family server writes into it (vps/family-site.js injectPage), and its
// /api/... calls (JSON, the uploads and the recordings' byte ranges) are
// answered by a stand-in for the site: the real handler on 127.0.0.1 over a
// temporary folder, with Cloudflare Access played by
// tests/helpers/fake-access.js. Nothing reaches a real server. Every person,
// email and verse is invented.
//
// CANCIONERO_SHOTS=<folder> also saves screenshots of the list, a song, the
// music stand and the editor there (for a PR); without it nothing is written.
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
const PAGE = fs.readFileSync(path.join(REPO, 'cancionero.html'), 'utf8');
const HUB = fs.readFileSync(path.join(REPO, 'familia.html'), 'utf8');
const ADMIN = 'organiza@example.com';
const ANA = 'ana.prueba@example.com';
const LUIS = 'luis.ejemplo@example.com';
const SHOTS = process.env.CANCIONERO_SHOTS || '';
const NOW = new Date('2026-12-05T18:00:00Z');
const key = FA.makeKey('canc-e2e');

const TREE = {
  v: 1, imp: null, cfg: { map: {} },
  P: {
    T1: { g: 'Ana', s: 'Prueba', e: [['BIRT', '10 JAN 1950']] },
    T2: { g: 'Luis', s: 'Ejemplo', e: [['BIRT', '4 MAR 1980']] },
    T3: { g: 'Rosa', s: 'Prueba', e: [['BIRT', '9 SEP 2012']] }
  },
  F: {}
};

// invented verses
const RONDA = [
  '{key: G}',
  '[G]Canta la [C]ronda del [D7]patio',
  '[G]todos en [D]rueda a can[G]tar',
  '',
  'Estribillo:',
  '[Em]Gira que [C]gira la [G]tarde',
  '[D7]vuelve a em[G]pezar',
  '',
  '[G]Llega la [C]noche al pa[D7]rrón',
  '[G]y nadie se [D]quiere a[G]costar',
  '',
  'Estribillo',
  '',
  '[C]Gira que [D/F#]gira, [Am7]gira que [D7sus4]gira',
  '[Bm]sigue la [E7]ronda [Am]hasta el [D7]final',
  '{c: más lento}',
  '[G]Fin de la [Cmaj7]ronda, a [G]dormir'
].join('\n');
const RONDA_ABC = 'M:3/4\nL:1/4\nQ:1/4=160\nK:G\nG A B | c2 B | A2 G | D3 |]';
const TANGO = '{key: Am}\n[Am]Calle de tie[E7]rra, farol de la es[Am]quina\n[Dm]bajo la llu[Am]via can[E7]ta el ve[Am]cino';
const POEMA = 'Duerme la casa,\nduerme el jardín,\nsolo la luna\nse queda al fin.';

/** @type {any} */ let jwks;
test.beforeAll(async () => { jwks = await FA.jwksServer([key]); });
test.afterAll(async () => { await new Promise(r => jwks.server.close(r)); });

async function shot(page, name, full = true) {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: path.join(SHOTS, name), fullPage: full });
}

// A tiny WAV, made here: 8 kHz mono 8-bit, a second of a soft square wave.
function wav(seconds = 1) {
  const n = Math.round(8000 * seconds);
  const b = Buffer.alloc(44 + n);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n, 4); b.write('WAVE', 8); b.write('fmt ', 12);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(8000, 24); b.writeUInt32LE(8000, 28);
  b.writeUInt16LE(1, 32); b.writeUInt16LE(8, 34); b.write('data', 36); b.writeUInt32LE(n, 40);
  for (let i = 0; i < n; i++) b[44 + i] = (i >> 4) & 1 ? 140 : 116;
  return b;
}

async function site(o = {}) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cancionero-e2e-'));
  const dir = path.join(dataDir, '_household');
  fs.mkdirSync(dir, { recursive: true });
  const d = zlib.gzipSync(Buffer.from(JSON.stringify(TREE))).toString('base64');
  fs.writeFileSync(path.join(dir, 'family_tree_1.json'), JSON.stringify({ i: 1, ts: 7, d }));
  fs.writeFileSync(path.join(dir, 'family_tree.json'), JSON.stringify({ v: 2, ts: 7, parts: 1, enc: 'gzip64', len: d.length, people: 3 }));
  const verifier = access.createVerifier({ team: FA.TEAM, aud: FA.AUD, certsUrl: jwks.url });
  const server = http.createServer(FS.createHandler({ openDoor: true, dataDir, rootDir: REPO, verifier, admins: [ADMIN], log: () => {}, now: () => NOW }));
  await new Promise(r => server.listen(0, '127.0.0.1', () => r(null)));
  const base = 'http://127.0.0.1:' + /** @type {any} */ (server.address()).port;
  async function call(method, url, as, body) {
    const headers = { 'cf-access-jwt-assertion': FA.sign(key, { email: as }) };
    if (body !== undefined) headers['content-type'] = 'application/json';
    const r = await fetch(base + url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    const out = { status: r.status, body: await r.json() };
    if (r.status !== 200) throw new Error(method + ' ' + url + ': ' + r.status + ' ' + JSON.stringify(out.body));
    return out;
  }
  await call('GET', '/api/me', ADMIN);
  await call('PUT', '/api/family/config', ADMIN, { apps: { cancionero: true } });
  const ids = {};
  ids.ana = (await call('POST', '/api/family/members', ADMIN, { treeId: 'T1', email: ANA })).body.id;
  ids.luis = (await call('POST', '/api/family/members', ADMIN, { treeId: 'T2', email: LUIS })).body.id;
  ids.rosa = (await call('POST', '/api/family/members', ADMIN, { treeId: 'T3' })).body.id;
  for (const e of [ANA, LUIS]) await call('GET', '/api/me', e);
  const S = {};
  if (o.songs !== false) {
    const C = '/api/family/cancionero/songs';
    S.ronda = (await call('POST', C, ANA, { kind: 'cancion', title: 'La ronda del patio', credit: 'Popular (inventada para la prueba)', family: 'La cantan los primos en las sobremesas', members: [ids.rosa], year: 1987, tags: ['sobremesa', 'infantil'], notes: 'Se baila en rueda, tomados de la mano.', body: RONDA, abc: RONDA_ABC })).body.song.id;
    S.tango = (await call('POST', C, LUIS, { kind: 'cancion', title: 'Farol de la esquina', credit: 'Un tango inventado', tags: ['tango', 'sobremesa'], body: TANGO })).body.song.id;
    S.poema = (await call('POST', C, ANA, { kind: 'poema', title: 'Duerme la casa', credit: 'Versos inventados', tags: ['cuna'], body: POEMA })).body.song.id;
  }
  return {
    dataDir, ids, S, call,
    close: async () => { await new Promise(r => server.close(r)); fs.rmSync(dataDir, { recursive: true, force: true }); },
    // a browser page signed in as `as`: the page gets the injected tags, /api/... goes to the stand-in
    async open(page, as, url = '/cancionero.html') {
      await page.route(/tail57521e\.ts\.net/, r => r.abort());
      await page.clock.setFixedTime(NOW);
      const me = (await call('GET', '/api/me', as)).body;
      const tags = { id: me.id, name: me.name, named: me.named, lang: me.lang, isAdmin: me.isAdmin, treeId: me.treeId };
      await page.route('**/cancionero.html*', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: FS.injectPage(PAGE, tags) }));
      await page.route('**/familia.html', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: FS.injectPage(HUB, tags) }));
      await page.route('**/api/**', async (route) => {
        const req = route.request(), u = new URL(req.url()), h = req.headers();
        const headers = { 'cf-access-jwt-assertion': FA.sign(key, { email: as }) };
        for (const k of ['content-type', 'range']) if (h[k]) headers[k] = h[k];
        const body = req.method() === 'GET' || req.method() === 'HEAD' ? undefined : req.postDataBuffer() || undefined;
        const r = await fetch(base + u.pathname + u.search, { method: req.method(), headers, body });
        const out = {};
        for (const k of ['content-type', 'content-range', 'accept-ranges', 'content-length']) { const v = r.headers.get(k); if (v) out[k] = v; }
        return route.fulfill({ status: r.status, headers: out, body: Buffer.from(await r.arrayBuffer()) });
      });
      await page.goto(url);
      return me;
    }
  };
}

// Counts what the page asks the guitar and the piano to play (the sound still plays).
async function listen(page) {
  await page.evaluate(() => {
    const w = /** @type {any} */ (window);
    w.__heard = [];
    // GJAudio and OidoAudio are the household's synths (script-level consts)
    // eslint-disable-next-line no-undef
    const G = /** @type {any} */ (GJAudio), P = /** @type {any} */ (OidoAudio);
    const gs = G.strum, pc = P.chord, pp = P.piano;
    G.strum = (frets, o) => { w.__heard.push({ inst: 'guitar', frets: frets.slice() }); return gs(frets, o); };
    P.chord = (notes, o) => { w.__heard.push({ inst: 'piano', notes: notes.slice() }); return pc(notes, o); };
    P.piano = (m, t, d, v) => { w.__heard.push({ inst: 'piano1', m }); return pp(m, t, d, v); };
  });
}
const heard = (page) => page.evaluate(() => /** @type {any} */ (window).__heard);

test.describe('Cancionero', () => {
  /** @type {any} */ let S;
  test.afterEach(async () => { if (S) await S.close(); S = null; });

  test('empty at first; add a song with chords, see the preview as you type, save it', async ({ page }) => {
    S = await site({ songs: false });
    await page.setViewportSize({ width: 1200, height: 900 });
    await S.open(page, LUIS);
    await expect(page.getByRole('heading', { name: 'Todavía no hay canciones' })).toBeVisible();
    await page.getByRole('link', { name: 'Agregar la primera canción' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Agregar una canción o un poema' })).toBeVisible();
    await page.getByLabel('Título').fill('La ronda del patio');
    await page.getByLabel('De quién es').fill('Popular (inventada para la prueba)');
    await page.getByLabel('En la familia', { exact: true }).fill('La cantan los primos');
    // a person from the roster
    await page.getByLabel('Personas de la familia (opcional)').fill('Rosa');
    await page.getByRole('button', { name: 'Agregar', exact: true }).first().click();
    await expect(page.locator('.cn-mchip')).toHaveText(['Rosa Prueba×']);
    await page.getByLabel('Año en que llegó a la familia').fill('1987');
    await page.getByRole('button', { name: 'sobremesa' }).click();
    await expect(page.getByRole('button', { name: 'sobremesa' })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.cn-help').first()).toContainText('[Am]Que los ma[E7]tices');
    // the live preview: chords over the syllables, a chorus label, a "not a chord" warning
    await page.getByLabel('Letra con acordes').fill(RONDA + '\n[Zz9]raro');
    const prev = page.locator('#cn-preview');
    await expect(prev.locator('.cn-ch').first()).toHaveText('G');
    await expect(prev.locator('.cn-label').first()).toHaveText('Estribillo');
    await expect(prev.locator('.cn-sec.ref')).toHaveCount(1);
    await expect(page.locator('.cn-preview .warn')).toContainText('Zz9');
    // the D7 sits above "patio": its box starts where the syllable starts
    const ch = prev.locator('.cn-ch', { hasText: 'D7' }).first();
    const word = prev.locator('.cn-cell.has', { has: page.locator('.cn-ch', { hasText: 'D7' }) }).first().locator('.cn-txt');
    const a = await ch.boundingBox(), b = await word.boundingBox();
    expect(a && b && a.y + a.height <= b.y + 2 && Math.abs(a.x - b.x) < 6).toBe(true);
    await page.getByLabel('Letra con acordes').fill(RONDA);
    await expect(page.locator('.cn-preview .warn')).toHaveCount(0);
    // the melody, drawn as it is typed
    await page.locator('.cn-abcbox summary').click();
    await page.getByLabel('Melodía (ABC)').fill(RONDA_ABC);
    await expect.poll(() => page.locator('#cn-abcprev svg.cn-staff').count()).toBeGreaterThanOrEqual(1);
    await expect(page.locator('#cn-abcprev .cn-ev')).toHaveCount(8);
    await page.evaluate(() => window.scrollTo(0, 0));
    await shot(page, '4-editor.png');
    await page.getByRole('button', { name: 'Guardar', exact: true }).click();
    // saved: the song page, with who added it
    await expect(page.getByRole('heading', { level: 1, name: 'La ronda del patio' })).toBeVisible();
    await expect(page.locator('.cn-msg')).toHaveText('¡Guardado! Ya está en canciones y poemas.');
    await expect(page.locator('.cn-family')).toContainText('Rosa Prueba');
    await expect(page.locator('.cn-foot')).toContainText('La agregó Luis Ejemplo');
    expect(page.url()).toMatch(/#\/s\/s[a-f0-9]{10}$/);
    const files = fs.readdirSync(path.join(S.dataDir, '_cancionero', 'songs'));
    expect(files).toHaveLength(1);
    const saved = JSON.parse(fs.readFileSync(path.join(S.dataDir, '_cancionero', 'songs', files[0]), 'utf8'));
    expect(saved).toMatchObject({ title: 'La ronda del patio', year: 1987, tags: ['sobremesa'], members: [S.ids.rosa], body: RONDA, abc: RONDA_ABC, addedBy: S.ids.luis });
    // edit it: the form comes back filled in
    await page.getByRole('link', { name: 'Editar' }).click();
    await expect(page.getByLabel('Título')).toHaveValue('La ronda del patio');
    await page.getByLabel('Título').fill('La ronda del patio grande');
    await page.getByRole('button', { name: 'Guardar cambios' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'La ronda del patio grande' })).toBeVisible();
    await expect(page.locator('.cn-msg')).toHaveText('Cambios guardados.');
  });

  test('the list: search, songs or poems, occasions; sorted by title', async ({ page }) => {
    S = await site();
    await page.setViewportSize({ width: 390, height: 844 });
    await S.open(page, ANA);
    const items = page.locator('.cn-item b');
    await expect(items).toHaveText(['Duerme la casa', 'Farol de la esquina', 'La ronda del patio']);
    await expect(page.locator('#cn-count')).toHaveText('3 canciones y poemas');
    await expect(page.locator('.cn-item', { hasText: 'La ronda del patio' }).locator('.cn-first')).toHaveText('Canta la ronda del patio');
    await expect(page.locator('.cn-item', { hasText: 'La ronda del patio' }).locator('.cn-mark')).toHaveText(['acordes', 'melodía']);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await shot(page, '1-list-phone.png');
    // a line of the lyrics, without accents
    await page.getByRole('searchbox').fill('farol esquina');
    await expect(items).toHaveText(['Farol de la esquina']);
    await page.getByRole('searchbox').fill('parron');
    await expect(items).toHaveText(['La ronda del patio']);
    await page.getByRole('searchbox').fill('');
    await page.getByRole('button', { name: 'Poemas' }).click();
    await expect(items).toHaveText(['Duerme la casa']);
    await page.getByRole('button', { name: 'Todo' }).click();
    await page.getByRole('button', { name: /^sobremesa/ }).click();
    await expect(items).toHaveText(['Farol de la esquina', 'La ronda del patio']);
    await expect(page.locator('#cn-count')).toHaveText('2 de 3');
    await page.getByRole('button', { name: /^sobremesa/ }).click();
    await expect(items).toHaveCount(3);
    // English with one tap
    await page.getByRole('button', { name: 'EN', exact: true }).click();
    await expect(page.locator('#cn-count')).toHaveText('3 songs and poems');
  });

  test('a song: chords over the syllables, transpose, capo, sharps or flats, remembered for this reader', async ({ page }) => {
    S = await site();
    await page.setViewportSize({ width: 1100, height: 900 });
    await S.open(page, ANA, '/cancionero.html#/s/' + S.S.ronda);
    await expect(page.getByRole('heading', { level: 1, name: 'La ronda del patio' })).toBeVisible();
    const lyr = page.locator('#cn-lyrics');
    await expect(lyr.locator('.cn-ch').first()).toHaveText('G');
    await expect(lyr.locator('.cn-sec.chorus .cn-label')).toHaveText('Estribillo');
    await expect(lyr.locator('.cn-sec.ref')).toContainText('Estribillo (otra vez)');
    await expect(lyr.locator('.cn-comment')).toHaveText('más lento');
    // a guitar box and piano keys for every chord in the song
    const names = ['G', 'C', 'D7', 'D', 'Em', 'D/F#', 'Am7', 'D7sus4', 'Bm', 'E7', 'Am', 'Cmaj7'];
    await expect(page.locator('.cn-card .cn-cname b')).toHaveText(names);
    await expect(page.locator('.cn-card .cn-gbox svg')).toHaveCount(names.length);
    await expect(page.locator('.cn-card .cn-pkeys svg')).toHaveCount(names.length);
    await expect(page.locator('#cn-staves svg.cn-staff')).toHaveCount(1);
    await shot(page, '2-song.png');
    // up a whole tone: G → A, D/F# → E/G#
    const up = page.getByRole('button', { name: 'Subir medio tono' });
    await up.click(); await up.click();
    await expect(page.locator('.cn-stepper output')).toHaveText('A (+2)');
    await expect(lyr.locator('.cn-ch').first()).toHaveText('A');
    await expect(page.locator('.cn-card .cn-cname b')).toHaveText(['A', 'D', 'E7', 'E', 'F#m', 'E/G#', 'Bm7', 'E7sus4', 'C#m', 'F#7', 'Bm', 'Dmaj7']);
    // flats
    await page.getByRole('button', { name: 'Bemoles' }).click();
    await expect(page.locator('.cn-card .cn-cname b').nth(4)).toHaveText('Gbm');
    await page.getByRole('button', { name: 'Auto' }).click();
    // Spanish names
    await page.getByRole('button', { name: 'Do Re Mi' }).click();
    await expect(lyr.locator('.cn-ch').first()).toHaveText('La');
    await page.getByRole('button', { name: 'Como está' }).click();
    // a capo on 2: the shapes are G again, it still sounds in A
    await page.getByLabel('Cejilla', { exact: true }).selectOption('2');
    await expect(lyr.locator('.cn-ch').first()).toHaveText('G');
    await expect(page.locator('.cn-tnote')).toContainText('suena en A');
    await expect(page.locator('.cn-card').first().locator('.cn-cname small')).toHaveText('suena A');
    await expect(page.locator('.cn-capo-tag').first()).toHaveText('cejilla 2');
    // remembered on this device for this person: a reload keeps it
    await page.reload();
    await expect(page.locator('.cn-stepper output')).toHaveText('A (+2)');
    await expect(page.getByLabel('Cejilla', { exact: true })).toHaveValue('2');
    // back to the original key
    await page.getByRole('button', { name: /Tono original/ }).click();
    await page.getByLabel('Cejilla', { exact: true }).selectOption('0');
    await expect(lyr.locator('.cn-ch').first()).toHaveText('G');
    // lyrics only
    await page.getByRole('button', { name: 'Solo letra' }).click();
    await expect(lyr.locator('.cn-ch')).toHaveCount(0);
    await expect(lyr.locator('.cn-plain').first()).toHaveText('Canta la ronda del patio');
    await expect(page.locator('.cn-card')).toHaveCount(0);
  });

  test('tap a chord: the guitar or the piano plays it; "Tocar acordes" plays the song; the melody plays', async ({ page }) => {
    S = await site();
    await page.setViewportSize({ width: 1100, height: 900 });
    await S.open(page, ANA, '/cancionero.html#/s/' + S.S.ronda);
    await expect(page.locator('.cn-card')).toHaveCount(12);
    await listen(page);
    await page.locator('.cn-card', { hasText: 'D/F#' }).locator('.cn-gbox').click();
    await page.locator('.cn-card').first().locator('.cn-pkeys').click();
    await page.locator('#cn-lyrics .cn-ch', { hasText: 'Em' }).first().click();
    let h = await heard(page);
    expect(h[0]).toEqual({ inst: 'guitar', frets: [2, -1, 0, 2, 3, 2] });
    expect(h[1]).toEqual({ inst: 'piano', notes: [55, 62, 67, 71] });
    expect(h[2]).toEqual({ inst: 'guitar', frets: [0, 2, 2, 0, 0, 0] });
    // with a capo on 2 the song still sounds in G: the shape is F, played 2 frets up
    await page.getByLabel('Cejilla', { exact: true }).selectOption('2');
    await expect(page.locator('.cn-card .cn-cname b').first()).toHaveText('F');
    await page.locator('.cn-card').first().locator('.cn-gbox').click();
    h = await heard(page);
    expect(h[h.length - 1].frets).toEqual([3, 5, 5, 4, 3, 3]);
    await page.getByLabel('Cejilla', { exact: true }).selectOption('0');
    // play along: a waltz, fast, on the piano
    await page.getByRole('button', { name: 'Piano', exact: true }).click();
    await page.locator('#cn-pattern').selectOption('vals');
    await page.locator('#cn-bpm').fill('200');
    await page.evaluate(() => { /** @type {any} */ (window).__heard = []; });
    await page.getByRole('button', { name: 'Tocar', exact: true }).click();
    await expect(page.locator('.cn-now b')).toHaveText('G', { timeout: 5000 });
    await expect(page.locator('#cn-lyrics .cn-ch.now')).toHaveCount(1);
    await expect(page.locator('.cn-now span')).toHaveText('luego C');
    await expect(page.locator('.cn-now b')).toHaveText('C', { timeout: 5000 });
    await page.locator('#cn-player').getByRole('button', { name: 'Parar' }).click();
    await expect(page.locator('.cn-now')).toHaveText('');
    h = await heard(page);
    expect(h.filter(x => x.inst === 'piano1').length).toBeGreaterThan(4);
    // the melody on the staff
    await page.evaluate(() => { /** @type {any} */ (window).__heard = []; });
    await page.getByRole('button', { name: 'Escuchar la melodía' }).click();
    await expect(page.locator('#cn-staves .cn-ev.on')).toHaveCount(1, { timeout: 3000 });
    h = await heard(page);
    expect(h.filter(x => x.inst === 'piano1').map(x => x.m)).toEqual([67, 69, 71, 72, 71, 69, 67, 62]);
    await page.getByRole('button', { name: 'Parar' }).click();
  });

  test('music stand at phone width: big type over the whole screen, bigger or smaller, scrolls by itself', async ({ page }) => {
    S = await site();
    await page.setViewportSize({ width: 390, height: 844 });
    await S.open(page, ANA, '/cancionero.html#/s/' + S.S.ronda);
    await page.getByRole('button', { name: 'Modo atril' }).click();
    const stand = page.getByRole('dialog', { name: 'Modo atril: La ronda del patio' });
    await expect(stand).toBeVisible();
    const box = await stand.boundingBox();
    expect(box).toEqual({ x: 0, y: 0, width: 390, height: 844 });
    await expect(stand.locator('.cn-ch').first()).toHaveText('G');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    const size = () => stand.locator('.cn-lyrics .cn-txt').first().evaluate(e => parseFloat(getComputedStyle(e).fontSize));
    const s0 = await size();
    expect(s0).toBeGreaterThanOrEqual(22);
    await page.getByRole('button', { name: 'Letra más grande' }).click();
    await page.getByRole('button', { name: 'Letra más grande' }).click();
    expect(await size()).toBe(s0 + 4);
    await shot(page, '3-atril-phone.png', false);
    // scrolls by itself, fast for the test
    await stand.getByLabel('Velocidad del desplazamiento').fill('120');
    await page.getByRole('button', { name: 'Desplazar solo' }).click();
    await expect.poll(() => page.locator('#cn-apage').evaluate(e => e.scrollTop), { timeout: 5000 }).toBeGreaterThan(40);
    await page.getByRole('button', { name: 'Parar el desplazamiento' }).click();
    // the size is remembered
    await page.keyboard.press('Escape');
    await expect(stand).toHaveCount(0);
    await page.getByRole('button', { name: 'Modo atril' }).click();
    expect(await page.getByRole('dialog').locator('.cn-lyrics .cn-txt').first().evaluate(e => parseFloat(getComputedStyle(e).fontSize))).toBe(s0 + 4);
    await page.getByRole('button', { name: 'Cerrar el modo atril' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('attach a recording and play it; only who added it deletes it', async ({ page }) => {
    S = await site();
    await page.setViewportSize({ width: 390, height: 844 });
    await S.open(page, LUIS, '/cancionero.html#/s/' + S.S.poema);
    await expect(page.locator('.cn-recs')).toContainText('Todavía no hay grabaciones');
    await page.getByLabel('Audio o video (hasta 95 MB)').setInputFiles({ name: 'abuela.wav', mimeType: 'audio/wav', buffer: wav(1) });
    await page.getByLabel('Qué es (opcional)').fill('La abuela lo recita');
    await page.getByRole('button', { name: 'Subir' }).click();
    await expect(page.locator('.cn-msg')).toHaveText('Grabación agregada.');
    const rec = page.locator('.cn-rec');
    await expect(rec.locator('b')).toHaveText('La abuela lo recita');
    await expect(rec.locator('small')).toContainText('Luis Ejemplo');
    // it plays (muted: a test has no one to hear it), through byte ranges like a phone
    const audio = rec.locator('audio');
    const played = await audio.evaluate((a) => new Promise((resolve) => {
      const el = /** @type {HTMLAudioElement} */ (a);
      el.muted = true;
      const t = setTimeout(() => resolve({ ok: false, t: el.currentTime, d: el.duration, err: el.error && el.error.code }), 8000);
      el.addEventListener('timeupdate', function on() {
        if (el.currentTime > 0.1) { clearTimeout(t); el.pause(); el.removeEventListener('timeupdate', on); resolve({ ok: true, d: el.duration }); }
      });
      el.play().catch(e => { clearTimeout(t); resolve({ ok: false, why: String(e) }); });
    }));
    expect(played).toMatchObject({ ok: true });
    expect(Math.abs(/** @type {any} */ (played).d - 1)).toBeLessThan(0.05);
    const stored = fs.readdirSync(path.join(S.dataDir, '_cancionero', 'files'));
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatch(/^[a-f0-9]{32}\.wav$/);
    // not audio: refused, with a plain message
    await page.getByLabel('Audio o video (hasta 95 MB)').setInputFiles({ name: 'nota.wav', mimeType: 'audio/wav', buffer: Buffer.from('<html>no soy audio</html>') });
    await page.getByRole('button', { name: 'Subir' }).click();
    await expect(page.locator('.cn-msg')).toContainText('no es un audio o video');
    await expect(page.locator('.cn-rec')).toHaveCount(1);
    // someone else sees it, may not delete it
    const other = await page.context().newPage();
    await S.open(other, ANA, '/cancionero.html#/s/' + S.S.poema);
    await expect(other.locator('.cn-rec')).toHaveCount(1);
    await expect(other.getByRole('button', { name: 'Borrar grabación' })).toHaveCount(0);
    await other.close();
    // who added it deletes it
    await page.getByRole('button', { name: 'Borrar grabación' }).click();
    await page.getByRole('button', { name: 'Sí, borrar' }).click();
    await expect(page.locator('.cn-msg')).toHaveText('Grabación borrada.');
    await expect(page.locator('.cn-rec')).toHaveCount(0);
  });

  test('a video recording has "Descargar" and saves under its name; an audio has none', async ({ page }) => {
    S = await site();
    await S.open(page, LUIS, '/cancionero.html#/s/' + S.S.poema);
    const buf = Buffer.concat([Buffer.from([0, 0, 0, 16]), Buffer.from('ftypisom'), Buffer.alloc(400)]);
    for (const [name, mimeType, buffer, title] of [['fiesta.mp4', 'video/mp4', buf, 'En la fiesta: 2007'], ['abuela.wav', 'audio/wav', wav(1), 'Solo la voz']]) {
      await page.getByLabel('Audio o video (hasta 95 MB)').setInputFiles({ name, mimeType, buffer });
      await page.getByLabel('Qué es (opcional)').fill(title);
      await page.getByRole('button', { name: 'Subir' }).click();
      await expect(page.locator('.cn-rec', { hasText: title })).toHaveCount(1);
    }
    await expect(page.locator('.cn-rec', { hasText: 'Solo la voz' }).getByRole('link', { name: 'Descargar' })).toHaveCount(0);
    const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('.cn-rec', { hasText: 'En la fiesta' }).getByRole('link', { name: 'Descargar' }).click()]);
    expect(dl.suggestedFilename()).toMatch(/ - En la fiesta 2007\.mp4$/);
  });

  test('a recording\'s date and place: given when it is uploaded, changed later; a link opens the song at it', async ({ page }) => {
    S = await site();
    await page.setViewportSize({ width: 390, height: 844 });
    await S.open(page, LUIS, '/cancionero.html#/s/' + S.S.poema);
    await page.getByLabel('Audio o video (hasta 95 MB)').setInputFiles({ name: 'abuela.wav', mimeType: 'audio/wav', buffer: wav(1) });
    await page.getByLabel('Qué es (opcional)').fill('La abuela lo recita');
    // a day without a month: said, nothing sent
    await page.locator('#cn-up-y').fill('2003');
    await page.locator('#cn-up-d').selectOption('11');
    await page.getByRole('button', { name: 'Subir' }).click();
    await expect(page.locator('.cn-msg')).toHaveText('Con el día, elige también el mes.');
    await expect(page.locator('.cn-rec')).toHaveCount(0);
    await page.locator('#cn-up-d').selectOption('');
    await page.locator('#cn-up-m').selectOption('5');
    await page.locator('#cn-upplace').fill('Santiago');
    await page.getByRole('button', { name: 'Subir' }).click();
    await expect(page.locator('.cn-msg')).toHaveText('Grabación agregada.');
    const rec = page.locator('.cn-rec');
    await expect(rec.locator('.cn-rmade')).toHaveText('Grabada: mayo de 2003 · Santiago');
    // changed later by who added it: a day that does not exist is refused, then a real one
    await rec.getByRole('button', { name: 'Editar grabación' }).click();
    await expect(page.locator('#cn-re-title')).toBeFocused();
    await expect(page.locator('#cn-re-y')).toHaveValue('2003');
    await expect(page.locator('#cn-re-m')).toHaveValue('5');
    await page.locator('#cn-re-m').selectOption('2');
    await page.locator('#cn-re-d').selectOption('30');
    await page.getByRole('button', { name: 'Guardar' }).click();
    await expect(page.locator('.cn-msg')).toHaveText('Ese día no existe en ese mes.');
    await page.locator('#cn-re-m').selectOption('5');
    await page.locator('#cn-re-d').selectOption('11');
    await page.locator('#cn-re-place').fill('La casa del lago');
    await page.getByRole('button', { name: 'Guardar' }).click();
    await expect(page.locator('.cn-msg')).toHaveText('Grabación guardada.');
    await expect(rec.locator('.cn-rmade')).toHaveText('Grabada: 11 may 2003 · La casa del lago');
    const recId = await rec.getAttribute('data-rec');
    // someone else: no pencil
    const other = await page.context().newPage();
    await S.open(other, ANA, '/cancionero.html#/s/' + S.S.poema + '/g/' + recId);
    // the link from Recuerdos: the song, at that recording, marked
    await expect(other.locator('.cn-rec[data-rec="' + recId + '"]')).toHaveClass(/flash/);
    await expect(other.locator('.cn-rec[data-rec="' + recId + '"]')).toBeInViewport();
    await expect(other.getByRole('button', { name: 'Editar grabación' })).toHaveCount(0);
    await other.close();
    // the date taken away: the line goes
    await rec.getByRole('button', { name: 'Editar grabación' }).click();
    await page.locator('#cn-re-y').fill('');
    await page.locator('#cn-re-m').selectOption('');
    await page.locator('#cn-re-d').selectOption('');
    await page.locator('#cn-re-place').fill('');
    await page.getByRole('button', { name: 'Guardar' }).click();
    await expect(page.locator('.cn-msg')).toHaveText('Grabación guardada.');
    await expect(rec.locator('.cn-rmade')).toHaveCount(0);
  });

  test('delete: the person who added it, or an admin, who sees the history and brings it back', async ({ page }) => {
    S = await site();
    await S.call('PUT', '/api/family/cancionero/songs/' + S.S.tango, ANA, { title: 'Farol de la esquina (versión de Ana)' });
    await page.setViewportSize({ width: 1000, height: 900 });
    // Ana did not add the tango: no delete button
    await S.open(page, ANA, '/cancionero.html#/s/' + S.S.tango);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Farol de la esquina (versión de Ana)');
    await expect(page.getByRole('button', { name: 'Borrar', exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Historial' })).toHaveCount(0);
    await page.close();
    const admin = await (await page.context().browser()).newPage();
    await admin.setViewportSize({ width: 1000, height: 900 });
    await S.open(admin, ADMIN, '/cancionero.html#/s/' + S.S.tango);
    await admin.getByRole('button', { name: 'Historial' }).click();
    await expect(admin.locator('.cn-hist li')).toHaveCount(1);
    await admin.getByRole('button', { name: 'Restaurar' }).click();
    await admin.getByRole('button', { name: 'Sí, volver a esta' }).click();
    await expect(admin.getByRole('heading', { level: 1 })).toHaveText('Farol de la esquina');
    await admin.getByRole('button', { name: 'Borrar', exact: true }).click();
    await admin.getByRole('button', { name: 'Sí, borrar' }).click();
    await expect(admin.locator('.cn-item b')).toHaveText(['Duerme la casa', 'La ronda del patio']);
    await admin.locator('.cn-admin summary').click();
    await expect(admin.locator('.cn-admin .cn-hist li')).toContainText('Farol de la esquina');
    await admin.locator('.cn-admin').getByRole('button', { name: 'Restaurar' }).click();
    await expect(admin.getByRole('heading', { level: 1 })).toHaveText('Farol de la esquina');
    await admin.close();
  });

  test('the hub: a "song of the day" card that opens the song', async ({ page }) => {
    S = await site();
    await page.setViewportSize({ width: 390, height: 844 });
    await S.open(page, ANA, '/familia.html');
    const card = page.locator('.fam-canc');
    await expect(card).toBeVisible();
    await expect(card.locator('.fam-tmeta')).toHaveText(/^(Canción|Poema) del día$/);
    const title = await card.locator('h2').textContent();
    expect(['La ronda del patio', 'Farol de la esquina', 'Duerme la casa']).toContain(title);
    await card.click();
    await expect(page).toHaveURL(/cancionero\.html#\/s\//);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/** @type {string} */ (title));
  });

  test('printing: the page hides the controls; the booklet prints what the list shows', async ({ page }) => {
    S = await site();
    await page.setViewportSize({ width: 1000, height: 900 });
    await S.open(page, ANA, '/cancionero.html#/s/' + S.S.ronda);
    await expect(page.locator('.cn-card')).toHaveCount(12);
    await page.emulateMedia({ media: 'print' });
    await expect(page.locator('.cn-tools')).toBeHidden();
    await expect(page.locator('.cn-recs')).toBeHidden();
    await expect(page.locator('#cn-lyrics .cn-ch').first()).toBeVisible();
    await page.emulateMedia({ media: 'screen' });
    await page.goto('/cancionero.html#/');
    await page.getByRole('button', { name: /^sobremesa/ }).click();
    await page.evaluate(() => { /** @type {any} */ (window).print = () => { /** @type {any} */ (window).__printed = document.getElementById('cn-print') && document.getElementById('cn-print').innerText; }; });
    await page.getByRole('button', { name: 'Imprimir el libro' }).click();
    await expect.poll(() => page.evaluate(() => /** @type {any} */ (window).__printed)).toContain('Farol de la esquina');
    const printed = (await page.evaluate(() => /** @type {any} */ (window).__printed)).replace(/\s+/g, ' ');
    expect(printed).toContain('Canciones y poemas de la familia');
    expect(printed).toMatch(/Canta la C?ronda/);
    expect(printed).not.toContain('Duerme la casa,');
    await expect(page.locator('#cn-print')).toHaveCount(0);
  });

  test('elsewhere (the household site), the page only says where it belongs', async ({ page }) => {
    await page.route(/tail57521e\.ts\.net/, r => r.abort());
    await page.goto('/cancionero.html');
    await expect(page.getByRole('heading', { level: 1, name: 'Canciones y poemas' })).toBeVisible();
    await expect(page.locator('#cn-root')).toContainText('zavalaguzman.com');
  });
});

test.describe('Cancionero: a song\'s photo album', () => {
  /** @type {any} */ let S;
  test.afterEach(async () => { if (S) await S.close(); S = null; });

  test('"Ver fotos en Google Fotos" opens the song\'s album in a new tab; the editor cleans the link', async ({ page }) => {
    S = await site();
    const SH = 'https://photos.google.com/share/AF1QipFakeSongAlbum_0123456789?key=FakeKey-0123456789_abc';
    await page.setViewportSize({ width: 1200, height: 900 });
    await S.open(page, ANA, '/cancionero.html#/s/' + S.S.ronda);
    await expect(page.getByRole('heading', { level: 1, name: 'La ronda del patio' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Ver fotos en Google Fotos' })).toHaveCount(0);   // none yet
    await page.getByRole('link', { name: 'Editar' }).click();
    const field = page.getByLabel('Álbum de fotos (enlace de Google Fotos)');
    await field.fill('https://example.com/fotos');
    await page.getByRole('button', { name: 'Guardar cambios' }).click();
    await expect(page.locator('.cn-msg.err')).toContainText('Solo enlaces de Google Fotos');
    await field.fill(SH + '&obfsgid=118000000000000000001&email=ana.prueba%40example.com');
    await page.getByRole('button', { name: 'Guardar cambios' }).click();
    const btn = page.getByRole('link', { name: 'Ver fotos en Google Fotos' });
    await expect(btn).toHaveAttribute('href', SH);
    await expect(btn).toHaveAttribute('target', '_blank');
    await expect(btn).toHaveAttribute('rel', 'noopener noreferrer');
    expect(await page.content()).not.toMatch(/obfsgid|ana\.prueba%40/);
    await page.getByRole('button', { name: 'EN', exact: true }).click();
    await expect(page.getByRole('link', { name: 'See photos in Google Photos' })).toHaveAttribute('href', SH);
  });
});

test.describe('Cancionero: playing along', () => {
  /** @type {any} */ let S;
  test.afterEach(async () => { if (S) await S.close(); S = null; });
  // An invented tango long enough to scroll: 24 lines, a chord change on each.
  const LONG = '{key: Am}\n' + Array.from({ length: 24 }, (_, i) => '[' + ['Am', 'E7', 'Dm', 'Am', 'E7', 'Am'][i % 6] + ']Verso inventado número ' + (i + 1) + ' de la prueba').join('\n');

  test('a bar at the bottom pauses and resumes; scrolling by hand stops the following; a tango plays as a tango', async ({ page }) => {
    S = await site({ songs: false });
    const id = (await S.call('POST', '/api/family/cancionero/songs', ANA, { kind: 'cancion', title: 'Tango largo', credit: 'Inventado', tags: ['tango'], body: LONG })).body.song.id;
    await page.addInitScript(() => { /** @type {any} */ (navigator).audioSession = { type: 'auto' }; });
    await page.setViewportSize({ width: 390, height: 700 });
    await S.open(page, ANA, '/cancionero.html#/s/' + id);
    await listen(page);
    // the song is tagged tango: it plays as one unless this reader picks another rhythm
    await expect(page.locator('#cn-pattern')).toHaveValue('tango');
    await expect(page.locator('#cn-bpm-out')).toHaveText('64');
    await page.locator('#cn-bpm').fill('200');
    await expect(page.locator('#cn-dock')).toHaveCount(0);
    await page.locator('#cn-player').getByRole('button', { name: 'Tocar', exact: true }).click();
    // an iPhone in silent mode still plays it
    expect(await page.evaluate(() => /** @type {any} */ (navigator).audioSession.type)).toBe('playback');
    const dock = page.locator('#cn-dock');
    await expect(dock.locator('b')).toHaveText('Am', { timeout: 5000 });
    await expect(dock.locator('b')).toHaveText('E7', { timeout: 5000 });
    await expect(dock.getByRole('button', { name: 'Pausa' })).toBeVisible();
    // pause: the sound stops where it was, and "Seguir" goes on from that chord
    await dock.getByRole('button', { name: 'Pausa' }).click();
    const at = await dock.locator('b').textContent();
    const n0 = (await heard(page)).length;
    await page.waitForTimeout(1200);
    expect((await heard(page)).length).toBe(n0);
    await expect(dock.locator('b')).toHaveText(/** @type {string} */ (at));
    await expect(page.locator('#cn-player').getByRole('button', { name: 'Seguir' })).toBeVisible();
    await page.locator('#cn-lyrics .cn-ch.now').scrollIntoViewIfNeeded();
    await shot(page, '7-dock-phone.png', false);
    await dock.getByRole('button', { name: 'Seguir' }).click();
    await expect.poll(async () => (await heard(page)).length).toBeGreaterThan(n0);
    // the page follows the song down...
    await expect.poll(() => page.evaluate(() => window.scrollY), { timeout: 8000 }).toBeGreaterThan(100);
    // ...until the reader scrolls by hand: then it stays where they put it
    await page.mouse.move(200, 300);
    await page.mouse.wheel(0, -5000);
    await expect(dock.getByRole('button', { name: 'Seguir la letra' })).toBeVisible();
    await page.waitForTimeout(400);
    const y = await page.evaluate(() => window.scrollY);
    await page.waitForTimeout(1500);
    expect(await page.evaluate(() => window.scrollY)).toBe(y);
    // "Seguir la letra" brings the chord playing back into view
    await dock.getByRole('button', { name: 'Seguir la letra' }).click();
    await expect(dock.getByRole('button', { name: 'Seguir la letra' })).toHaveCount(0);
    await expect(page.locator('#cn-lyrics .cn-ch.now')).toBeInViewport();
    // stop: the bar goes away
    await dock.getByRole('button', { name: 'Parar' }).click();
    await expect(dock).toHaveCount(0);
    await expect(page.locator('#cn-lyrics .cn-ch.now')).toHaveCount(0);
    // picking another rhythm is kept for this song
    await page.locator('#cn-pattern').selectOption('rasgueo');
    await page.reload();
    await expect(page.locator('#cn-pattern')).toHaveValue('rasgueo');
  });

  test('a poem is read aloud line by line by the device\'s voice, with pause and the text following', async ({ page }) => {
    S = await site();
    await page.addInitScript(() => {
      const w = /** @type {any} */ (window);
      w.__said = [];
      const synth = {
        speaking: false, queue: [],
        getVoices: () => [{ lang: 'en-US', name: 'English' }, { lang: 'es-ES', name: 'Español' }],
        speak(u) { w.__said.push({ text: u.text, lang: u.lang, rate: u.rate }); this.cur = u; this.t = setTimeout(() => { if (this.cur === u) { this.cur = null; u.onend && u.onend({}); } }, 250); },
        cancel() { clearTimeout(this.t); this.cur = null; },
        pause() {}, resume() {}
      };
      Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
      w.SpeechSynthesisUtterance = function (text) { this.text = text; };
    });
    await page.setViewportSize({ width: 390, height: 844 });
    // a song has chords to play, not a reading
    await S.open(page, ANA, '/cancionero.html#/s/' + S.S.tango);
    await expect(page.locator('#cn-player')).toBeVisible();
    await expect(page.locator('#cn-reader')).toHaveCount(0);
    await page.goto('/cancionero.html#/s/' + S.S.poema);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Duerme la casa');
    await expect(page.locator('#cn-player')).toHaveCount(0);
    await page.locator('#cn-reader').getByRole('button', { name: 'Lento' }).click();
    await page.locator('#cn-reader').getByRole('button', { name: 'Leer en voz alta' }).click();
    const dock = page.locator('#cn-dock');
    await expect(dock).toContainText('Verso 1 de 4');
    await expect(page.locator('#cn-lyrics .cn-line.reading')).toHaveText('Duerme la casa,');
    await expect(dock).toContainText('Verso 2 de 4');
    await dock.getByRole('button', { name: 'Pausa' }).click();
    const said = await page.evaluate(() => /** @type {any} */ (window).__said.length);
    await page.waitForTimeout(700);
    expect(await page.evaluate(() => /** @type {any} */ (window).__said.length)).toBe(said);
    await dock.getByRole('button', { name: 'Seguir' }).click();
    await expect(dock).toHaveCount(0, { timeout: 5000 });   // the end: the bar goes away
    const all = await page.evaluate(() => /** @type {any} */ (window).__said);
    expect([...new Set(all.map(x => x.text))]).toEqual(['Duerme la casa,', 'duerme el jardín,', 'solo la luna', 'se queda al fin.']);
    expect(all.every(x => x.lang === 'es-ES' && x.rate === 0.75)).toBe(true);
    await expect(page.locator('.cn-line.reading')).toHaveCount(0);
    await expect(page.locator('#cn-reader').getByRole('button', { name: 'Leer en voz alta' })).toBeVisible();
  });
});
