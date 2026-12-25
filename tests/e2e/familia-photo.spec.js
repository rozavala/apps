// @ts-check
// The family hub's photo banner and compact greeting, no member list, the events
// in date order, the admins' "Foto de la familia" setting, and Patrón de lancha
// on the family site. The pages are the real files with the tags the family
// server writes into them (vps/family-site.js injectPage); the API is a fake
// inside the test. The photo is made here (a small gradient PNG); names and
// emails are invented. HUB_SHOTS=<folder> also saves screenshots.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const FS = require('../../vps/family-site.js');

const ROOT = path.join(__dirname, '..', '..');
const HUB = fs.readFileSync(path.join(ROOT, 'familia.html'), 'utf8');
const PATRON = fs.readFileSync(path.join(ROOT, 'patron-lancha.html'), 'utf8');
const SHOTS = process.env.HUB_SHOTS || '';
async function shot(page, name, full) {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: path.join(SHOTS, name), fullPage: !!full });
}

// a synthetic "family photo": a 600 x 300 PNG of soft bands (sky, hills, lake)
function crc32(buf) {
  let c, crc = 0xFFFFFFFF;
  for (let n = 0; n < buf.length; n++) { c = (crc ^ buf[n]) & 0xFF; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; crc = (crc >>> 8) ^ c; }
  return (crc ^ 0xFFFFFFFF) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function photoPng(w, h) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  const rows = [];
  for (let y = 0; y < h; y++) {
    const row = Buffer.alloc(1 + w * 3), t = y / h;
    for (let x = 0; x < w; x++) {
      const hill = h * (0.55 + 0.08 * Math.sin(x / 40));
      const c = y < hill ? [150 + 60 * t, 190 + 30 * t, 230] : y < h * 0.8 ? [90, 140 - 20 * t, 80] : [70, 120, 170];
      row[1 + x * 3] = c[0]; row[2 + x * 3] = c[1]; row[3 + x * 3] = c[2];
    }
    rows.push(row);
  }
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(Buffer.concat(rows))), chunk('IEND', Buffer.alloc(0))]);
}
const PHOTO = photoPng(600, 300);

const APP = (id, page, es, en, on) => ({ id, page, title: { es, en }, about: { es: es + '.', en: en + '.' }, enabled: on !== false });
const APPS = [
  APP('arbol', 'arbol-familiar.html', 'Árbol familiar', 'Family tree'),
  APP('tenis', 'tenis.html', 'Campeonato de tenis', 'Tennis tournament'),
  APP('navidad', 'navidad.html', 'Navidad en familia', 'Christmas together'),
  APP('patron', 'patron-lancha.html', 'Patrón de lancha', 'Boat licence')
];
const NAVIDAD = { show: true, id: '2026', title: 'Navidad de prueba', date: '2026-12-24', time: '13:00', place: 'Casa de ejemplo', left: 17, roles: [] };
const TENIS = { show: true, id: '2026', name: 'Campeonato de prueba', place: 'Cancha de ejemplo', first: '2026-12-27', last: '2027-01-01', published: false, next: null };
const ME = { id: 'p0123456789ab', name: 'Ana Prueba', named: true, lang: 'es', isAdmin: false, email: 'abuela@example.com' };
const PEOPLE = [
  { id: 'p0123456789ab', name: 'Ana Prueba', signsIn: true },
  { id: 'p00000000000a', name: 'Tío Ejemplo', signsIn: true },
  { id: 'p00000000000b', name: 'Nieto Inventado', signsIn: false }
];

/**
 * @param {import('@playwright/test').Page} page
 * @param {{ me?: any, photo?: boolean, broken?: boolean, caption?: string, focus?: string, apps?: any[], navidad?: any, tenis?: any }} [o]
 */
async function openHub(page, o = {}) {
  await page.route(/tail57521e\.ts\.net|googleapis|gstatic/, r => r.abort());
  const me = Object.assign({}, ME, o.me || {});
  const api = {
    me, photo: o.photo ? PHOTO : /** @type {Buffer|null} */ (null), v: 1,
    hub: { caption: o.caption || '', focus: o.focus || 'centro' },
    apps: o.apps || APPS,
    calls: /** @type {any[]} */ ([]), photoGets: 0
  };
  const cfg = () => ({ apps: api.apps, links: [{ title: { es: 'Casas', en: 'Houses' }, about: { es: 'Las casas.', en: 'The houses.' }, url: 'https://casas.rozavala.com/' }],
    hub: { photo: api.photo ? '/api/family/hub/photo?v=' + ('00000000000' + api.v).slice(-12) : null, caption: api.hub.caption, focus: api.hub.focus } });
  await page.route('**/familia.html', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: FS.injectPage(HUB, { id: me.id, name: me.name, named: true, lang: me.lang, isAdmin: me.isAdmin }) }));
  await page.route('**/api/**', async (route) => {
    const req = route.request(), u = new URL(req.url()), m = req.method();
    const json = (status, body) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    if (u.pathname === '/api/me') return json(200, api.me);
    if (u.pathname === '/api/family/config' && m === 'GET') return json(200, cfg());
    if (u.pathname === '/api/family/config' && m === 'PUT') {
      const b = JSON.parse(req.postData() || '{}');
      api.calls.push({ m, url: u.pathname, body: b });
      if (b.hub) Object.assign(api.hub, b.hub);
      return json(200, cfg());
    }
    if (u.pathname === '/api/family/people') return json(200, { people: PEOPLE.map(p => api.me.isAdmin ? Object.assign({ isAdmin: p.id === me.id, member: !p.signsIn }, p) : p) });
    if (u.pathname === '/api/family/navidad/next') return json(200, o.navidad || { show: false });
    if (u.pathname === '/api/family/tenis/next') return json(200, o.tenis || { show: false });
    if (u.pathname === '/api/family/hub/photo') {
      if (m === 'GET') {
        api.photoGets++;
        return api.photo && !o.broken ? route.fulfill({ status: 200, contentType: 'image/png', body: api.photo }) : json(404, { error: 'no photo' });
      }
      const body = req.postDataBuffer();
      api.calls.push({ m, url: u.pathname, type: req.headers()['content-type'], size: body ? body.length : 0 });
      if (m === 'PUT') { api.photo = body; api.v++; return json(200, { photo: cfg().hub.photo }); }
      if (m === 'DELETE') { api.photo = null; return json(200, { photo: null }); }
    }
    return json(404, { error: 'not found' });
  });
  await page.goto('/familia.html');
  await expect(page.locator('.fam-greet')).toBeVisible();
  return api;
}

test.describe('the hub', () => {
  test('with a photo: a wide banner with its caption, and the greeting in one line', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-12-07T10:00:00-08:00'));
    await openHub(page, { photo: true, caption: 'Lago de ejemplo, enero de 2020', focus: 'arriba' });
    await expect(page.locator('h1.fam-greet')).toHaveText('Hola, Ana');
    await expect(page.locator('.fam-top h1')).toHaveCount(1);
    const fig = page.locator('figure.fam-photo');
    await expect(fig).toHaveClass(/f-arriba/);
    await expect(fig.locator('figcaption')).toHaveText('Lago de ejemplo, enero de 2020');
    await expect(fig.locator('img')).toHaveAttribute('src', /^\/api\/family\/hub\/photo\?v=/);
    await expect(fig.locator('img')).toHaveAttribute('alt', 'La familia: Lago de ejemplo, enero de 2020');
    expect(await fig.locator('img').evaluate((i) => /** @type {HTMLImageElement} */ (i).naturalWidth)).toBe(600);
    expect(await fig.locator('img').evaluate((i) => getComputedStyle(i).objectFit)).toBe('cover');
    // the old big greeting and its drawn hills are gone
    await expect(page.locator('.fam-hello, .fam-hills')).toHaveCount(0);
    await expect(page.getByText('Qué bueno verte por aquí.')).toHaveCount(0);
    // English
    await page.click('[data-act=lang][data-lang=en]');
    await expect(page.locator('h1.fam-greet')).toHaveText('Hello, Ana');
    await expect(fig.locator('figcaption')).toHaveText('Lago de ejemplo, enero de 2020');
  });

  test('without a photo: just the one-line greeting, no art taking space', async ({ page }) => {
    await openHub(page);
    await expect(page.locator('h1.fam-greet')).toHaveText('Hola, Ana');
    await expect(page.locator('.fam-photo, .fam-hello, .fam-hills')).toHaveCount(0);
    // the three choices come right after the top bar
    const top = await page.locator('.fam-top').boundingBox();
    const first = await page.locator('.fam-door').first().boundingBox();
    expect(first && top && first.y - (top.y + top.height)).toBeLessThan(60);
  });

  test('a photo that fails to load leaves just the greeting', async ({ page }) => {
    // the settings say there is one, the picture itself is not there
    const api = await openHub(page, { photo: true, broken: true });
    await expect.poll(() => api.photoGets).toBeGreaterThan(0);
    await expect(page.locator('figure.fam-photo')).toHaveCount(0);
    await expect(page.locator('h1.fam-greet')).toBeVisible();
  });

  test('no list of the family at the bottom, for anyone; the admins keep the members in the settings', async ({ page }) => {
    await openHub(page);
    await expect(page.locator('.fam-people')).toHaveCount(0);
    await expect(page.getByText('En la familia', { exact: true })).toHaveCount(0);
    await expect(page.getByText('Nieto Inventado')).toHaveCount(0);
    await openHub(page, { me: { isAdmin: true } });
    await expect(page.locator('.fam-people')).toHaveCount(0);
    await page.locator('#fam-admin summary').click();
    await expect(page.locator('.fam-mrow')).toHaveCount(3);
    await expect(page.locator('.fam-mlist')).toContainText('Nieto Inventado');
  });

  test('what is coming, soonest first, right after the three choices; a past one is gone; the photo after them', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-12-07T10:00:00-08:00'));
    await openHub(page, { photo: true, navidad: NAVIDAD, tenis: TENIS });
    await expect(page.locator('.fam-navidad')).toBeVisible();
    await expect(page.locator('a.fam-tenis')).toBeVisible();
    const order = await page.evaluate(() => [...document.querySelectorAll('#fam-root > *')].map(e => e.querySelector('.fam-navidad') ? 'navidad' : e.querySelector('.fam-tenis') ? 'tenis' : e.querySelector('.fam-doors') ? 'doors' : e.matches('.fam-more') ? 'more' : e.matches('figure') ? 'photo' : e.matches('header') ? 'top' : e.className));
    expect(order.slice(0, 6)).toEqual(['top', 'doors', 'navidad', 'tenis', 'photo', 'more']);
    // a tournament before Christmas comes first
    await openHub(page, { navidad: NAVIDAD, tenis: Object.assign({}, TENIS, { first: '2026-12-19', last: '2026-12-21' }) });
    await expect(page.locator('a.fam-tenis')).toBeVisible();
    const sec = await page.evaluate(() => [...document.querySelectorAll('.fam-navidad, .fam-tenis')].map(e => e.className.replace(/^fam-/, '')));
    expect(sec).toEqual(['tenis', 'navidad']);
    // the 25th in California: Christmas is over (even if a page still had it), the tournament is next
    await page.clock.setFixedTime(new Date('2026-12-25T09:00:00-08:00'));
    await openHub(page, { navidad: NAVIDAD, tenis: TENIS });
    await expect(page.locator('a.fam-tenis')).toBeVisible();
    await expect(page.locator('.fam-navidad')).toHaveCount(0);
  });

  test('phone (360 px): the photo is a modest strip; the choices and the next event start on the first screen', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 });
    await page.clock.setFixedTime(new Date('2026-12-07T10:00:00-08:00'));
    await openHub(page, { photo: true, caption: 'Lago de ejemplo, enero de 2020', navidad: NAVIDAD });
    await expect(page.locator('.fam-navidad')).toBeVisible();
    const img = await page.locator('.fam-photo img').boundingBox();
    expect(img && img.height).toBeGreaterThanOrEqual(160);
    expect(img && img.height).toBeLessThanOrEqual(220);
    expect(img && img.width).toBeGreaterThan(300);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    const card = await page.locator('.fam-door').first().boundingBox();
    expect(card && card.y).toBeLessThan(780);
    const next = await page.locator('.fam-navidad').boundingBox();
    expect(next && next.y).toBeLessThan(780);
    const lang = await page.locator('.fam-lang button').first().boundingBox();
    expect(lang && lang.height).toBeGreaterThanOrEqual(44);
    await shot(page, 'hub-phone-photo.png');
    await shot(page, 'hub-phone-photo-full.png', true);
  });

  test('desktop: the photo stays a wide strip', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 860 });
    await page.clock.setFixedTime(new Date('2026-12-07T10:00:00-08:00'));
    await openHub(page, { photo: true, caption: 'Lago de ejemplo, enero de 2020', navidad: NAVIDAD, tenis: TENIS });
    await expect(page.locator('a.fam-tenis')).toBeVisible();
    const img = await page.locator('.fam-photo img').boundingBox();
    expect(img && img.height).toBeLessThanOrEqual(320);
    await shot(page, 'hub-desktop.png');
  });
});

test.describe('the admins\' "Foto de la familia"', () => {
  test('upload, caption and focus, remove', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const api = await openHub(page, { me: { isAdmin: true } });
    await expect(page.locator('.fam-photo')).toHaveCount(0);
    await page.locator('#fam-admin summary').click();
    const set = page.locator('.fam-photoset');
    await expect(set.locator('h3')).toHaveText('Foto de la familia');
    await expect(set.locator('.fam-file')).toContainText('Subir una foto');
    await expect(set.locator('[data-act=photoask]')).toHaveCount(0);
    // not a picture: caught before anything is sent
    await page.setInputFiles('#fam-pfile', { name: 'notas.txt', mimeType: 'text/plain', buffer: Buffer.from('hola') });
    await expect(set.locator('.fam-msg.err')).toHaveText('La foto tiene que ser JPEG, PNG o WebP.');
    expect(api.calls).toHaveLength(0);
    // a picture: sent as it is, shown at once
    await page.setInputFiles('#fam-pfile', { name: 'familia.png', mimeType: 'image/png', buffer: PHOTO });
    await expect(set.locator('.fam-msg.ok')).toHaveText('Foto guardada.');
    expect(api.calls[0]).toEqual({ m: 'PUT', url: '/api/family/hub/photo', type: 'image/png', size: PHOTO.length });
    await expect(page.locator('figure.fam-photo img')).toBeVisible();
    await expect(page.locator('figure.fam-photo figcaption')).toHaveCount(0);
    await expect(set.locator('.fam-pthumb')).toBeVisible();
    await expect(set.locator('.fam-file')).toContainText('Cambiar la foto');
    // caption and focus: saved with the settings
    await page.fill('#fam-pcap', '  Lago de ejemplo, enero de 2020 ');
    await set.locator('label', { hasText: 'Abajo' }).click();
    await expect(set.locator('.fam-pthumb')).toHaveClass(/f-abajo/);
    await page.locator('[data-act=save]').click();
    await expect(page.locator('#fam-admin > .fam-admin-body > .fam-msg.ok')).toHaveText('Ajustes guardados.');
    const put = api.calls.find(c => c.url === '/api/family/config');
    expect(put.body.hub).toEqual({ caption: 'Lago de ejemplo, enero de 2020', focus: 'abajo' });
    await expect(page.locator('figure.fam-photo')).toHaveClass(/f-abajo/);
    await expect(page.locator('figure.fam-photo figcaption')).toHaveText('Lago de ejemplo, enero de 2020');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    for (const sel of ['.fam-file', '.fam-focus span', '[data-act=photoask]']) {
      const b = await page.locator(sel).first().boundingBox();
      expect(b && b.height, sel).toBeGreaterThanOrEqual(44);
    }
    // remove: a second tap to be sure
    await set.locator('[data-act=photoask]').click();
    await expect(set.locator('.fam-mconfirm')).toContainText('¿Quitar la foto?');
    await set.locator('[data-act=photokeep]').click();
    await expect(page.locator('figure.fam-photo')).toHaveCount(1);
    await set.locator('[data-act=photoask]').click();
    await set.locator('[data-act=photodel]').click();
    await expect(set.locator('.fam-msg.ok')).toHaveText('Foto quitada.');
    expect(api.calls.at(-1)).toMatchObject({ m: 'DELETE', url: '/api/family/hub/photo' });
    await expect(page.locator('figure.fam-photo, .fam-pthumb')).toHaveCount(0);
    await expect(page.locator('h1.fam-greet')).toHaveText('Hola, Ana');
  });

  test('a caption over 80 characters is caught before saving; not an admin: no photo setting', async ({ page }) => {
    const api = await openHub(page, { me: { isAdmin: true } });
    await page.locator('#fam-admin summary').click();
    await page.locator('#fam-pcap').evaluate((i) => { /** @type {HTMLInputElement} */ (i).removeAttribute('maxlength'); });
    await page.fill('#fam-pcap', 'x'.repeat(81));
    await page.locator('[data-act=save]').click();
    await expect(page.locator('.fam-admin-body > .fam-msg.err')).toContainText('80');
    expect(api.calls).toHaveLength(0);
    await openHub(page);
    await expect(page.locator('.fam-photoset, #fam-pfile')).toHaveCount(0);
  });
});

test.describe('Patrón de lancha on the family site', () => {
  /**
   * @param {import('@playwright/test').Page} page
   * @param {{ id: string, name: string }} who
   */
  async function openPatron(page, who) {
    await page.route(/tail57521e\.ts\.net|googleapis|gstatic/, r => r.abort());
    const api = { puts: /** @type {any[]} */ ([]), store: /** @type {Record<string, any>} */ ({}), seen: /** @type {any[]} */ ([]) };
    await page.route('**/patron-lancha.html', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: FS.injectPage(PATRON, { id: who.id, name: who.name, named: true, lang: 'es', isAdmin: false }) }));
    await page.route('**/api/**', async (route) => {
      const req = route.request(), u = new URL(req.url()), m = req.method();
      const json = (status, body) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
      if (u.pathname === '/api/ping') return json(200, { status: 'ok' });
      if (u.pathname === '/api/family/seen') { api.seen.push(JSON.parse(req.postData() || '{}')); return route.fulfill({ status: 204 }); }
      const k = /^\/api\/kids\/([^/]+)(?:\/([^/]+))?$/.exec(u.pathname);
      if (k && m === 'GET' && !k[2]) return json(200, api.store[k[1]] || {});
      if (k && m === 'GET') return json(200, (api.store[k[1]] || {})[k[2]] || null);
      if (k && m === 'PUT') {
        const body = JSON.parse(req.postData() || '{}');
        api.puts.push({ kid: k[1], item: k[2] });
        (api.store[k[1]] = api.store[k[1]] || {})[k[2]] = body;
        return json(200, { ok: true });
      }
      return json(404, { error: 'not found' });
    });
    await page.goto('/patron-lancha.html');
    await expect(page.locator('#pl-modules')).not.toBeEmpty();
    return api;
  }

  test('"‹ Familia" back to the hub, no household screens, and the progress is the person\'s own', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 });
    const A = { id: 'p0000000000aa', name: 'Tío Ejemplo' }, B = { id: 'p0000000000bb', name: 'Prima Inventada' };
    const api = await openPatron(page, A);
    const home = page.locator('a.pl-home');
    await expect(home).toHaveAttribute('href', '/');
    await expect(home).toHaveText('Familia');
    await expect(home.locator('svg')).toHaveCount(1);
    await expect(page).toHaveTitle('Patrón de lancha · Familia');
    await expect(page.locator('a[href="index.html"], a[href="/index.html"]')).toHaveCount(0);
    // no profile picker, no PIN, no parents' screens
    await expect(page.locator('#login-screen, .pin-pad, .zs-pin, [data-parent], .profile-picker')).toHaveCount(0);
    await expect(page.getByText('Para papás')).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    await page.evaluate(() => document.getAnimations().forEach(a => { try { a.finish(); } catch (e) {} }));
    await shot(page, 'patron-family-phone.png');

    // answer one practice question: saved under the person's id, and sent to their own item
    await page.getByRole('tab', { name: 'Practicar' }).click();
    await page.locator('#practice-count [data-n="10"]').click();
    await page.locator('#practice-start').click();
    await page.locator('#pl-opts .pl-opt').first().click();
    await expect.poll(() => page.evaluate((id) => !!localStorage.getItem('zs_patron_' + id), A.id)).toBe(true);
    const saved = await page.evaluate((id) => JSON.parse(localStorage.getItem('zs_patron_' + id) || '{}'), A.id);
    expect(saved.answered).toBe(1);
    await expect.poll(() => api.puts.filter(p => p.item === 'patron').map(p => p.kid)).toContain(A.id);
    expect(api.puts.every(p => p.kid === A.id)).toBe(true);
    // the household's Repaso is not used here, and nothing is keyed by a name
    const keys = await page.evaluate(() => Object.keys(localStorage));
    expect(keys.filter(k => /^zs_review_/.test(k))).toEqual([]);
    expect(keys.filter(k => /^zs_patron_/.test(k))).toEqual(['zs_patron_' + A.id]);

    // someone else on the same device starts from nothing, under their own id
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    const api2 = await openPatron(page, B);
    await page.getByRole('tab', { name: 'Progreso' }).click();
    await expect(page.locator('.pl-stat').nth(1).locator('b')).toHaveText('0');
    expect(await page.evaluate((id) => localStorage.getItem('zs_patron_' + id), B.id)).toBeNull();
    expect(api2.puts.filter(p => p.kid === A.id)).toEqual([]);
  });
});
