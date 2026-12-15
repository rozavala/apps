// @ts-check
// Recuerdos, part 2, in a browser: the people linked to real persons (chips
// that lead to a person's page, the page's header and "Ver en el Árbol"),
// "¿Sabes quién es?" from a name nobody has confirmed, an admin's queue of
// suggestions and an admin's moment editor, on a phone too. The page is the
// real recuerdos.html with the tags the family server writes into it; its
// /api/... calls are answered by a stand-in for the site (the real handler
// on 127.0.0.1 over a temporary folder, Cloudflare Access played by
// tests/helpers/fake-access.js). People, tree ids, tapes and places are
// invented; no clips (the sheets show drawn pictures). Nothing reaches
// Google or the live sync server.
//
// RECUERDOS_SHOTS=<folder> also saves screenshots of a person's page, the
// suggestion sheet and the admin's queue there; without it nothing is written.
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
const PAGE = fs.readFileSync(path.join(REPO, 'recuerdos.html'), 'utf8');
const ADMIN = 'organiza@example.com';
const ANA = 'ana.prueba@example.com';
const SHOTS = process.env.RECUERDOS_SHOTS || '';
const NOW = new Date('2026-12-07T20:00:00Z');
const key = FA.makeKey('rec-people-e2e');

const TREE = {
  v: 1, imp: null, cfg: { map: {} },
  P: {
    I1: { g: 'Fernando José', s: 'Ejemplo Prueba', e: [['BIRT', '3 MAR 1931'], ['DEAT', '2010']] },
    I2: { g: 'Fernando Andrés', s: 'Ejemplo Muestra', e: [['BIRT', '1958']] },
    I4: { g: 'Rosa', s: 'Muestra', e: [['BIRT', '1935'], ['DEAT', '2001']] },
    I5: { g: 'Ana', s: 'Prueba', e: [['BIRT', '1990']] },
    I9: { g: 'Diego', s: 'Inventado', e: [['BIRT', '1988']] }
  },
  F: {}
};
const TAPE = {
  v: 1, title: 'Cinta 1', collection: 'Videos de la familia (prueba)',
  segments: [
    { id: 'c1-01', start: 0, end: 245, date: { y: 1994, m: 12, d: 7 }, place: 'Ñipas', summary: 'Asado de verano en el campo. Los primos juegan a la pelota junto al estero.',
      people: [{ name: 'el Tata', tree: 'I1' }, 'Diego (revisar)', 'Tía Marta', { name: 'la Ita', tree: 'I4' }], tags: ['verano', 'asado'] },
    { id: 'c1-02', start: 245, end: 610, date: { y: 1994, m: 12, d: 24, label: 'Nochebuena de 1994' }, place: 'Santiago',
      summary: 'La Nochebuena en casa de los abuelos.', people: [{ name: 'Fer', tree: 'I1' }, { name: 'Fernando chico', tree: 'I2', unsure: true }], tags: ['navidad'] },
    { id: 'c1-03', start: 610, end: 900, date: { y: 2001, m: 9, d: 18 }, place: 'Santiago', summary: 'Fiestas Patrias: cueca en el patio.', people: [{ name: 'Anita', tree: 'I5' }, 'Luis'], tags: ['fiestas patrias'] }
  ]
};

/** @type {any} */ let jwks;
test.beforeAll(async () => { jwks = await FA.jwksServer([key]); });
test.afterAll(async () => { await new Promise(r => jwks.server.close(r)); });

async function shot(page, name, full = true) {
  if (!SHOTS) return;
  await page.evaluate(async () => { await document.fonts.ready; });
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: path.join(SHOTS, name), fullPage: full });
}

async function site(o = {}) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'recuerdos-people-e2e-'));
  const put = (rel, data) => { const f = path.join(dataDir, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, typeof data === 'string' ? data : JSON.stringify(data, null, 2)); };
  const d = zlib.gzipSync(Buffer.from(JSON.stringify(TREE))).toString('base64');
  put('_household/family_tree_1.json', JSON.stringify({ i: 1, ts: 7, d }));
  put('_household/family_tree.json', JSON.stringify({ v: 2, ts: 7, parts: 1, enc: 'gzip64', len: d.length, people: 5 }));
  put('_recuerdos/videos/cinta-01.json', TAPE);
  const verifier = access.createVerifier({ team: FA.TEAM, aud: FA.AUD, certsUrl: jwks.url });
  const server = http.createServer(FS.createHandler({ dataDir, rootDir: REPO, verifier, admins: [ADMIN], log: () => {}, now: () => NOW, activity: { flushMs: -1 } }));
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
  await call('PUT', '/api/family/config', ADMIN, { apps: { recuerdos: true, albumes: true, arbol: o.arbol !== false } });
  const ids = {};
  ids.ana = (await call('POST', '/api/family/members', ADMIN, { treeId: 'I5', email: ANA, nick: 'Anita' })).body.id;
  ids.fer = (await call('POST', '/api/family/members', ADMIN, { treeId: 'I2', nick: 'Feña' })).body.id;
  await call('GET', '/api/me', ANA);
  put('_albumes/albums/navidad-2022.json', { url: 'https://photos.google.com/share/AF1QipFakeNavidad_0123456789abcdef?key=FakeKey-0123456789_abcdef', title: 'Navidad 2022', date: '2022-12-24', place: 'Lago Azul', members: [ids.ana], tags: ['navidad'] });
  return {
    dataDir, ids, call,
    suggestions: () => { try { return fs.readdirSync(path.join(dataDir, '_recuerdos', 'suggestions')).filter(f => f.endsWith('.json')).map(f => JSON.parse(fs.readFileSync(path.join(dataDir, '_recuerdos', 'suggestions', f), 'utf8'))); } catch { return []; } },
    tape: () => JSON.parse(fs.readFileSync(path.join(dataDir, '_recuerdos', 'videos', 'cinta-01.json'), 'utf8')),
    close: async () => { await new Promise(r => server.close(r)); fs.rmSync(dataDir, { recursive: true, force: true }); },
    async open(page, as, url = '/recuerdos.html') {
      await page.route(/tail57521e\.ts\.net/, r => r.abort());
      await page.context().route(/^https:\/\/([a-z0-9.-]*\.)?(google\.com|goo\.gl|googleusercontent\.com|googleapis\.com|gstatic\.com)\//, r => r.abort());
      await page.clock.setFixedTime(NOW);
      const me = (await call('GET', '/api/me', as)).body;
      const tags = { id: me.id, name: me.name, named: me.named, lang: me.lang, isAdmin: me.isAdmin, treeId: me.treeId };
      await page.route('**/recuerdos.html*', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: FS.injectPage(PAGE, tags) }));
      await page.route('**/api/**', async (route) => {
        const req = route.request(), u = new URL(req.url()), h = req.headers();
        const headers = { 'cf-access-jwt-assertion': FA.sign(key, { email: as }) };
        if (h['content-type']) headers['content-type'] = h['content-type'];
        const body = req.method() === 'GET' || req.method() === 'HEAD' ? undefined : req.postDataBuffer() || undefined;
        const r = await fetch(base + u.pathname + u.search, { method: req.method(), headers, body });
        const out = {};
        for (const k of ['content-type', 'content-length']) { const v = r.headers.get(k); if (v) out[k] = v; }
        return route.fulfill({ status: r.status, headers: out, body: Buffer.from(await r.arrayBuffer()) });
      });
      await page.goto(url);
      return me;
    }
  };
}

test.describe('Recuerdos: people, suggestions, the admins\' review', () => {
  /** @type {any} */ let S;
  test.afterEach(async () => { if (S) await S.close(); S = null; });

  test('a linked name leads to the person\'s page: who they are, "Ver en el Árbol", their memories; Back returns', async ({ page }) => {
    S = await site();
    await page.setViewportSize({ width: 1100, height: 900 });
    await S.open(page, ANA);
    const seen = [];
    page.on('request', r => { if (r.url().endsWith('/api/family/seen')) seen.push(r.postDataJSON()); });
    const asado = page.locator('.rc-card', { hasText: 'Asado' });
    // linked people are links; names nobody has linked are not
    await expect(asado.locator('.rc-chip')).toHaveText(['Fernando José Ejemplo', 'Diego por confirmar', 'Tía Marta', 'Rosa Muestra']);
    await expect(asado.locator('a.rc-chip')).toHaveCount(2);
    await expect(asado.locator('a.rc-chip').first()).toHaveAttribute('href', 'recuerdos.html?persona=t%3AI1');
    await expect(asado.locator('span.rc-chip', { hasText: 'Tía Marta' })).toHaveCount(1);
    // the person filter lists the linked people only, by how many memories
    await expect(page.getByLabel('Persona').locator('option')).toHaveText(['Todas las personas', 'Anita (2)', 'Fernando José Ejemplo (2)', 'Feña (1)', 'Rosa Muestra (1)']);
    await asado.locator('a.rc-chip', { hasText: 'Fernando José Ejemplo' }).click();
    await expect(page).toHaveURL(/\/recuerdos\.html\?persona=t%3AI1$/);
    const hero = page.locator('.rc-phero');
    await expect(hero.locator('h1')).toHaveText('Fernando José Ejemplo');
    await expect(hero.locator('.rc-full')).toHaveText('Fernando José Ejemplo Prueba');
    await expect(hero.locator('.rc-years')).toHaveText('1931 – 2010');
    await expect(hero).toContainText('2 recuerdos');
    await expect(hero.getByRole('link', { name: 'Ver en el Árbol' })).toHaveAttribute('href', 'arbol-familiar.html?person=I1');
    await expect(page.locator('.rc-card .rc-title')).toHaveText(['La Nochebuena en casa de los abuelos', 'Asado de verano en el campo']);
    await expect(page.getByLabel('Persona')).toHaveValue('t:I1');
    await expect(page).toHaveTitle('Fernando José Ejemplo · Recuerdos');
    await expect.poll(() => seen.some(b => b.a === 'recuerdos' && b.k === 'persona' && b.i === 't:I1')).toBe(true);
    // the other filters still work on their page
    await page.getByLabel('Buscar').fill('nochebuena');
    await expect(page.locator('.rc-card .rc-title')).toHaveText(['La Nochebuena en casa de los abuelos']);
    await page.getByLabel('Buscar').fill('');
    await expect(page.locator('.rc-card')).toHaveCount(2);
    await shot(page, 'recuerdos-persona.png');
    // Back: the timeline again
    await page.goBack();
    await expect(page).toHaveURL(/\/recuerdos\.html$/);
    await expect(page.locator('.rc-hero h1')).toHaveText('Recuerdos');
    await expect(page.locator('.rc-card')).toHaveCount(4);
    // from a sheet: the person's page replaces the sheet
    await page.locator('.rc-card', { hasText: 'Nochebuena' }).locator('.rc-open').click();
    const sheet = page.locator('dialog.rc-sheet');
    await expect(sheet.locator('.rc-chip')).toHaveText(['Fernando José Ejemplo', 'Feña por confirmar']);
    await sheet.getByRole('link', { name: /Feña/ }).click();
    await expect(sheet).toBeHidden();
    await expect(page).toHaveURL(/\?persona=t%3AI2$/);
    await expect(page.locator('.rc-phero h1')).toHaveText('Feña');
    await expect(page.locator('.rc-phero .rc-years')).toHaveText('n. 1958');
    await page.goBack();
    await expect(page.locator('.rc-hero h1')).toHaveText('Recuerdos');
    await expect(sheet).toBeHidden();
    // "Todos los recuerdos" from a person's page
    await page.goto('/recuerdos.html?persona=t:I5');
    await expect(page.locator('.rc-phero h1')).toHaveText('Anita');
    await expect(page.locator('.rc-card .rc-title')).toHaveText(['Navidad 2022', 'Fiestas Patrias: cueca en el patio']);
    await page.getByRole('link', { name: 'Todos los recuerdos' }).click();
    await expect(page).toHaveURL(/\/recuerdos\.html$/);
    await expect(page.locator('.rc-card')).toHaveCount(4);
  });

  test('a display name: by hand in people.json, or an admin\'s "Cambiar nombre" on the person\'s page; a nickname still first', async ({ page }) => {
    S = await site();
    await page.setViewportSize({ width: 1000, height: 900 });
    // the tree's name is wrong for Rosa: the family's file says how she is called
    fs.writeFileSync(path.join(S.dataDir, '_recuerdos', 'people.json'), JSON.stringify({ v: 1, names: { I4: 'Abuela Rosa' } }));
    await S.open(page, ANA, '/recuerdos.html?persona=t:I4');
    await expect(page.locator('.rc-phero h1')).toHaveText('Abuela Rosa');
    await expect(page.locator('.rc-phero .rc-full')).toHaveCount(0);   // the tree's name is not repeated under it
    await expect(page.locator('.rc-card', { hasText: 'Asado' }).locator('a.rc-chip').nth(1)).toHaveText('Abuela Rosa');
    await expect(page.getByRole('button', { name: 'Cambiar nombre' })).toHaveCount(0);   // admins only
    // an admin changes another one from the page
    const admin = await page.context().newPage();
    await admin.setViewportSize({ width: 1000, height: 900 });
    await S.open(admin, ADMIN, '/recuerdos.html?persona=t:I1');
    await expect(admin.locator('.rc-phero h1')).toHaveText('Fernando José Ejemplo');
    await admin.getByRole('button', { name: 'Cambiar nombre' }).click();
    const box = admin.locator('.rc-rbox');
    const input = box.getByLabel('Nombre que se muestra en Recuerdos');
    await expect(input).toBeFocused();
    await expect(input).toHaveValue('Fernando José Ejemplo');
    await expect(input).toHaveAttribute('maxlength', '60');
    await expect(box.locator('.rc-rhint')).toContainText('En el árbol: Fernando José Ejemplo Prueba');
    await input.fill('Fernando Ejemplo');
    await shot(admin, 'recuerdos-cambiar-nombre.png', false);
    await input.press('Enter');
    await expect(admin.locator('.rc-phero h1')).toHaveText('Fernando Ejemplo');
    await expect(box).toHaveCount(0);
    await expect(admin.getByRole('button', { name: 'Cambiar nombre' })).toBeFocused();
    await expect(admin).toHaveTitle('Fernando Ejemplo · Recuerdos');
    await expect(admin.locator('.rc-card', { hasText: 'Asado' }).locator('a.rc-chip').first()).toHaveText('Fernando Ejemplo');
    await expect(admin.getByLabel('Persona').locator('option:checked')).toHaveText('Fernando Ejemplo (2)');
    expect(JSON.parse(fs.readFileSync(path.join(S.dataDir, '_recuerdos', 'people.json'), 'utf8'))).toEqual({ v: 1, names: { I4: 'Abuela Rosa', I1: 'Fernando Ejemplo' } });
    expect(fs.readdirSync(path.join(S.dataDir, '_recuerdos', 'history', '_people'))).toHaveLength(1);
    // back to the tree's name
    await admin.getByRole('button', { name: 'Cambiar nombre' }).click();
    await admin.getByRole('button', { name: 'Volver al nombre del árbol' }).click();
    await expect(admin.locator('.rc-phero h1')).toHaveText('Fernando José Ejemplo');
    await expect(admin.locator('.rc-phero .rc-full')).toHaveText('Fernando José Ejemplo Prueba');
    // someone with a nickname on the roster: the nickname shows first, and the admin is told
    await admin.goto('/recuerdos.html?persona=t:I2');
    await admin.getByRole('button', { name: 'Cambiar nombre' }).click();
    await expect(admin.locator('.rc-rnick')).toContainText('el apodo se ve primero');
    await admin.getByRole('button', { name: 'Cancelar' }).click();
    await expect(admin.locator('.rc-rbox')).toHaveCount(0);
    await admin.close();
  });

  test('a person\'s page without Árbol, and one nobody is', async ({ page }) => {
    S = await site({ arbol: false });
    await page.setViewportSize({ width: 1000, height: 900 });
    await S.open(page, ANA, '/recuerdos.html?persona=t:I4');
    await expect(page.locator('.rc-phero h1')).toHaveText('Rosa Muestra');
    await expect(page.locator('.rc-phero .rc-years')).toHaveText('1935 – 2001');
    await expect(page.getByRole('link', { name: 'Ver en el Árbol' })).toHaveCount(0);
    await page.goto('/recuerdos.html?persona=t:I777');
    await expect(page.locator('.rc-phero h1')).toHaveText('No encontramos a esa persona');
    await expect(page.locator('.rc-card')).toHaveCount(0);
  });

  test('"¿Sabes quién es?": a name to confirm, found in the tree and sent; a typed name; a note', async ({ page }) => {
    S = await site();
    await page.setViewportSize({ width: 1000, height: 900 });
    await S.open(page, ANA);
    await page.locator('.rc-card', { hasText: 'Asado' }).locator('.rc-open').click();
    const sheet = page.locator('dialog.rc-sheet');
    const help = sheet.locator('.rc-help');
    await expect(help.locator('h3')).toHaveText('¿Nos ayudas?');
    // the names nobody has confirmed (free text or "por confirmar"), and a note
    await expect(help.locator('.rc-ask')).toHaveText(['¿Sabes quién es «Diego»?', '¿Sabes quién es «Tía Marta»?', 'Corregir la fecha, el lugar u otra cosa']);
    await help.getByRole('button', { name: '¿Sabes quién es «Diego»?' }).click();
    const find = help.getByLabel('Búscalo en el árbol o en la familia');
    await expect(find).toBeFocused();
    await expect(find).toHaveValue('Diego');
    await expect(help.locator('.fam-mpick')).toHaveText(['Diego Inventadon. 1988']);
    await help.locator('.fam-mpick').click();
    await expect(help.locator('.rc-hq')).toHaveText('«Diego» es Diego Inventado, n. 1988');
    await shot(page, 'recuerdos-sugerencia.png', false);
    await help.getByRole('button', { name: 'Enviar' }).click();
    await expect(help.locator('.rc-thanks')).toHaveText('Gracias, un administrador lo revisará.');
    expect(S.suggestions().map(s => [s.memory, s.kind, s.payload])).toEqual([['v-c1-01', 'person', { name: 'Diego', who: { tree: 'I9' } }]]);
    // a name typed in
    await help.getByRole('button', { name: 'Sugerir otra cosa' }).click();
    await help.getByRole('button', { name: '¿Sabes quién es «Tía Marta»?' }).click();
    await help.getByLabel('¿No está? Escribe quién es').fill('Marta Muestra');
    await help.getByRole('button', { name: 'Enviar' }).click();
    await expect(help.locator('.rc-thanks')).toBeVisible();
    // a note, at most 300 characters
    await help.getByRole('button', { name: 'Sugerir otra cosa' }).click();
    await help.getByRole('button', { name: 'Corregir la fecha, el lugar u otra cosa' }).click();
    const note = help.getByLabel('¿Qué hay que corregir?');
    await expect(note).toHaveAttribute('maxlength', '300');
    await help.getByRole('button', { name: 'Enviar' }).click();
    await expect(help.locator('.fam-msg.err')).toHaveText('Escribe qué hay que corregir.');
    await note.fill('Fue en el verano de 1995.');
    await expect(help.locator('#rc-hcount')).toHaveText('25 de 300');
    await help.getByRole('button', { name: 'Enviar' }).click();
    await expect(help.locator('.rc-thanks')).toBeVisible();
    const all = S.suggestions().map(s => s.kind + ':' + JSON.stringify(s.payload)).sort();
    expect(all).toEqual(['note:{"text":"Fue en el verano de 1995."}', 'person:{"name":"Diego","who":{"tree":"I9"}}', 'person:{"name":"Tía Marta","who":{"text":"Marta Muestra"}}']);
    // an album: who else was there (people of the tree or the roster)
    await page.goto('/recuerdos.html#a-navidad-2022');
    await sheet.getByRole('button', { name: '¿Quién más estaba?' }).click();
    await sheet.getByLabel('Búscalo en el árbol o en la familia').fill('feña');
    await sheet.locator('.fam-mpick', { hasText: 'Feña' }).click();
    await sheet.getByRole('button', { name: 'Enviar' }).click();
    await expect(sheet.locator('.rc-thanks')).toBeVisible();
    // no editing for someone who is not an admin
    await expect(sheet.getByRole('button', { name: 'Editar este momento' })).toHaveCount(0);
  });

  test('the admin\'s queue: "Sugerencias (N)", approve links the name, dismiss archives; nobody else sees it', async ({ page }) => {
    S = await site();
    await page.setViewportSize({ width: 1000, height: 900 });
    await S.call('POST', '/api/family/recuerdos/suggestions', ANA, { memory: 'v-c1-01', kind: 'person', name: 'Diego', who: { tree: 'I9' } });
    await S.call('POST', '/api/family/recuerdos/suggestions', ANA, { memory: 'v-c1-03', kind: 'note', text: 'Fue en 2002.' });
    await S.call('POST', '/api/family/recuerdos/suggestions', ANA, { memory: 'a-navidad-2022', kind: 'album', who: { tree: 'I4' } });
    await S.open(page, ADMIN);
    const entry = page.getByRole('link', { name: 'Sugerencias (3)' });
    await expect(entry).toBeVisible();
    await entry.click();
    await expect(page).toHaveURL(/\?sugerencias=1$/);
    await expect(page.locator('.rc-qhero h1')).toHaveText('Sugerencias');
    const items = page.locator('.rc-sug');
    await expect(items).toHaveCount(3);
    const diego = items.filter({ hasText: '«Diego»' });
    await expect(diego.locator('.rc-sug-what')).toHaveText('«Diego» es Diego Inventado (n. 1988)');
    await expect(diego.locator('.rc-sug-by')).toHaveText('Enviada por Anita · 7 dic');
    const rosa = items.filter({ hasText: 'Rosa Muestra' });
    await expect(rosa.locator('.rc-sug-state')).toContainText('un álbum solo lleva personas de la lista');
    await expect(rosa.getByRole('button', { name: 'Aprobar' })).toHaveCount(0);
    await expect(items.filter({ hasText: 'Fue en 2002.' }).getByRole('button', { name: 'Hecho' })).toBeVisible();
    await shot(page, 'recuerdos-sugerencias.png');
    await diego.getByRole('button', { name: 'Aprobar' }).click();
    await expect(page.locator('.rc-qmsg')).toHaveText('Aprobada: el cambio está hecho.');
    await expect(items).toHaveCount(2);
    expect(S.tape().segments[0].people[1]).toEqual({ name: 'Diego', tree: 'I9' });
    // the tree-only album person: kept as a note, then dismissed
    await rosa.getByRole('button', { name: 'Guardar como nota' }).click();
    await expect(page.locator('.rc-qmsg')).toHaveText('Guardada como nota.');
    await expect(items.filter({ hasText: 'Estaba en el álbum: Rosa Muestra (1935)' }).locator('.rc-sug-kind')).toHaveText('Nota');
    await items.filter({ hasText: 'Rosa Muestra' }).getByRole('button', { name: 'Descartar' }).click();
    await expect(items).toHaveCount(1);
    // the memory from the queue opens in its sheet; back to the timeline, Diego is linked now
    await page.getByRole('link', { name: 'Recuerdos', exact: true }).click();
    await expect(page.locator('.rc-sugs')).toHaveText('Sugerencias (1)');
    await expect(page.locator('.rc-card', { hasText: 'Asado' }).locator('a.rc-chip', { hasText: 'Diego Inventado' })).toBeVisible();
    // someone else: no entry, and the address shows the timeline
    await page.goto('about:blank');
    const p2 = await page.context().newPage();
    await S.open(p2, ANA, '/recuerdos.html?sugerencias=1');
    await expect(p2.locator('.rc-hero h1')).toHaveText('Recuerdos');
    await expect(p2.locator('.rc-sugs')).toHaveCount(0);
    await p2.close();
  });

  test('the admin\'s moment editor: title, date, place, tags and people linked or not, saved to the tape', async ({ page }) => {
    S = await site();
    await page.setViewportSize({ width: 1000, height: 900 });
    await S.open(page, ADMIN, '/recuerdos.html#v-c1-03');
    const sheet = page.locator('dialog.rc-sheet');
    await sheet.getByRole('button', { name: 'Editar este momento' }).click();
    const form = sheet.locator('.rc-edit');
    await expect(form.getByLabel(/^Título/)).toBeFocused();
    await expect(form.getByLabel('Año', { exact: true })).toHaveValue('2001');
    await expect(form.getByLabel('Mes')).toHaveValue('9');
    await expect(form.getByLabel('Día')).toHaveValue('18');
    await expect(form.locator('.rc-eperson')).toHaveCount(2);
    await expect(form.locator('.rc-eperson').first().locator('small')).toHaveText('vinculado: Anita (Ana Prueba)');
    await expect(form.locator('.rc-eperson').nth(1).locator('small')).toHaveText('sin vincular');
    await form.getByLabel(/^Título/).fill('Cueca en el patio');
    await form.getByLabel('Año', { exact: true }).fill('2002');
    await form.getByLabel(/^Cómo decirla/).fill('Fiestas Patrias de 2002');
    await form.getByLabel('Lugar').fill('La casa del lago');
    await form.getByLabel('Temas, separados por comas').fill('fiestas patrias, cueca');
    // "Luis" linked to someone in the tree, marked to confirm
    await form.locator('.rc-eperson').nth(1).getByRole('button', { name: 'Vincular' }).click();
    const find = form.getByLabel(/^Vincular a «Luis» con/);
    await expect(find).toBeFocused();
    await find.fill('fernando');
    await form.locator('.fam-mpick', { hasText: 'Fernando José Ejemplo' }).click();
    await expect(form.locator('.rc-eperson').nth(1).locator('small')).toHaveText('vinculado: Fernando José Ejemplo (Fernando José Ejemplo Prueba)');
    await form.locator('.rc-eperson').nth(1).getByLabel('por confirmar').check();
    // a name without a link
    await form.getByLabel('O agregar un nombre sin vincular').fill('Tío Pepe');
    await form.getByRole('button', { name: 'Agregar', exact: true }).click();
    await expect(form.locator('.rc-eperson')).toHaveCount(3);
    // a bad date is refused by the server, said, and nothing written
    await form.getByLabel('Día').fill('31');
    await form.getByLabel('Mes').selectOption('2');
    await form.getByRole('button', { name: 'Guardar' }).click();
    await expect(form.locator('.fam-msg.err')).toContainText('No se pudo guardar');
    expect(S.tape().segments[2].title).toBeUndefined();
    await form.getByLabel('Mes').selectOption('9');
    await form.getByLabel('Día').fill('18');
    await form.getByRole('button', { name: 'Guardar' }).click();
    await expect(sheet.locator('.rc-saved')).toHaveText('Guardado.');
    await expect(sheet.locator('h2')).toHaveText('Cueca en el patio');
    await expect(sheet.locator('.rc-when')).toHaveText('Fiestas Patrias de 2002 · La casa del lago');
    await expect(sheet.locator('.rc-chip')).toHaveText(['Anita', 'Fernando José Ejemplo por confirmar', 'Tío Pepe']);
    expect(S.tape().segments[2]).toEqual({
      id: 'c1-03', start: 610, end: 900, title: 'Cueca en el patio', date: { y: 2002, m: 9, d: 18, label: 'Fiestas Patrias de 2002' }, place: 'La casa del lago',
      summary: 'Fiestas Patrias: cueca en el patio.', tags: ['fiestas patrias', 'cueca'],
      people: [{ name: 'Anita', tree: 'I5' }, { name: 'Luis', tree: 'I1', unsure: true }, 'Tío Pepe']
    });
    expect(fs.readdirSync(path.join(S.dataDir, '_recuerdos', 'history', 'cinta-01'))).toHaveLength(1);
    // the timeline under it has it too
    await sheet.getByRole('button', { name: 'Cerrar' }).click();
    await expect(page.locator('.rc-card', { hasText: 'Cueca en el patio' }).locator('.rc-when')).toHaveText('Fiestas Patrias de 2002 · La casa del lago');
  });

  test('a phone 360 px wide: the person\'s page, the help and the editor fit, with big targets', async ({ page }) => {
    S = await site();
    await page.setViewportSize({ width: 360, height: 780 });
    await S.open(page, ADMIN, '/recuerdos.html?persona=t:I1');
    await expect(page.locator('.rc-phero h1')).toHaveText('Fernando José Ejemplo');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    for (const sel of ['.rc-totree', '.rc-allback a', '.rc-sugs', '.rc-rename', '#rc-person']) {
      const h = await page.locator(sel).first().evaluate(e => e.getBoundingClientRect().height);
      expect(h, sel).toBeGreaterThanOrEqual(40);
    }
    await page.locator('.rc-card', { hasText: 'Asado' }).locator('.rc-open').click();
    const sheet = page.locator('dialog.rc-sheet');
    await expect(sheet).toBeVisible();
    for (const sel of ['.rc-ask', '.rc-speople a.rc-chip']) {
      const h = await sheet.locator(sel).first().evaluate(e => e.getBoundingClientRect().height);
      expect(h, sel).toBeGreaterThanOrEqual(44);
    }
    await sheet.getByRole('button', { name: '¿Sabes quién es «Diego»?' }).click();
    await expect(sheet.locator('.fam-mpick')).toHaveCount(1);
    expect(await sheet.evaluate(e => e.scrollWidth <= e.clientWidth + 1)).toBe(true);
    expect(await sheet.locator('.rc-sbox').evaluate(e => e.scrollWidth <= e.clientWidth + 1)).toBe(true);
    await shot(page, 'recuerdos-sugerencia-telefono.png', false);
    await sheet.getByRole('button', { name: 'Cancelar' }).click();
    await sheet.getByRole('button', { name: 'Editar este momento' }).click();
    await expect(sheet.locator('.rc-edit')).toBeVisible();
    expect(await sheet.locator('.rc-sbox').evaluate(e => e.scrollWidth <= e.clientWidth + 1)).toBe(true);
    for (const sel of ['#rc-e-y', '#rc-e-m', '.rc-eperson .fam-btn', '[data-act="esave"]']) {
      const h = await sheet.locator(sel).first().evaluate(e => e.getBoundingClientRect().height);
      expect(h, sel).toBeGreaterThanOrEqual(44);
    }
  });
});
