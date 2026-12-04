// @ts-check
// The extended family's home page (familia.html on apps.rozavala.com). The page
// is the real file with the two tags the family server writes into it
// (vps/family-site.js injectPage); the API is a fake one inside the test.
// People and emails are invented.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const FS = require('../../vps/family-site.js');

const HUB = fs.readFileSync(path.join(__dirname, '..', '..', 'familia.html'), 'utf8');
const ARBOL = { id: 'arbol', page: 'arbol-familiar.html', title: { es: 'Árbol familiar', en: 'Family tree' }, about: { es: 'Abuelos y bisabuelos.', en: 'Grandparents and great-grandparents.' } };

/**
 * @param {import('@playwright/test').Page} page
 * @param {{ me?: any, apps?: any[], links?: any[], people?: any[], inject?: boolean }} [o]
 */
async function open(page, o = {}) {
  await page.route(/tail57521e\.ts\.net/, r => r.abort());
  const me = Object.assign({ id: 'p0123456789ab', name: 'Abuela', named: true, lang: 'es', isAdmin: false, email: 'abuela@example.com' }, o.me || {});
  const api = {
    me,
    cfg: { apps: o.apps || [Object.assign({ enabled: true }, ARBOL)], links: o.links || [{ title: { es: 'Casas', en: 'Houses' }, about: { es: 'Las casas de la familia.', en: 'The family houses.' }, url: 'https://casas.rozavala.com/' }] },
    people: o.people || [{ id: me.id, name: me.name }, { id: 'p00000000000a', name: 'Tío Pedro' }],
    puts: /** @type {any[]} */ ([])
  };
  await page.route('**/familia.html', (route) => {
    const body = o.inject === false ? HUB : FS.injectPage(HUB, { id: me.id, name: me.name, named: me.named, lang: me.lang, isAdmin: me.isAdmin });
    return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body });
  });
  await page.route('**/api/**', async (route) => {
    const req = route.request(), u = new URL(req.url());
    const json = (status, body) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    if (u.pathname === '/api/me' && req.method() === 'GET') return json(200, api.me);
    if (u.pathname === '/api/me' && req.method() === 'PUT') {
      const b = JSON.parse(req.postData() || '{}');
      api.puts.push({ url: u.pathname, body: b });
      if (b.name !== undefined) { api.me.name = b.name; api.me.named = true; }
      if (b.lang) api.me.lang = b.lang;
      return json(200, api.me);
    }
    if (u.pathname === '/api/family/config' && req.method() === 'GET') return json(200, api.cfg);
    if (u.pathname === '/api/family/config' && req.method() === 'PUT') {
      const b = JSON.parse(req.postData() || '{}');
      api.puts.push({ url: u.pathname, body: b });
      if (!api.me.isAdmin) return json(403, { error: 'only an admin can change the settings' });
      api.cfg = { apps: api.cfg.apps.map(a => Object.assign({}, a, { enabled: !!b.apps[a.id] })), links: b.links };
      return json(200, api.cfg);
    }
    if (u.pathname === '/api/family/people') return json(200, { people: api.me.isAdmin ? api.people.map(p => Object.assign({ email: p.id === me.id ? me.email : 'tio.pedro@example.com', isAdmin: p.id === me.id }, p)) : api.people });
    return json(404, { error: 'not found' });
  });
  await page.goto('/familia.html');
  return api;
}

test('greets the person by name, in Spanish, with a card for each app and link', async ({ page }) => {
  await open(page);
  await expect(page.locator('.fam-hello h1')).toHaveText('Hola, Abuela');
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  const cards = page.locator('.fam-card');
  await expect(cards).toHaveCount(2);
  await expect(cards.nth(0)).toHaveAttribute('href', 'arbol-familiar.html');
  await expect(cards.nth(0)).toContainText('Árbol familiar');
  await expect(cards.nth(1)).toHaveAttribute('href', 'https://casas.rozavala.com/');
  await expect(cards.nth(1)).toContainText('Casas');
  await expect(cards.nth(1)).toContainText('casas.rozavala.com');
  // hand-drawn art, not emoji
  await expect(cards.nth(0).locator('svg')).toHaveCount(2);
  await expect(page.locator('.fam-people li')).toHaveText(['AAbuela', 'TTío Pedro']);
  await expect(page.locator('.fam-foot')).toContainText('abuela@example.com');
  await expect(page.locator('.fam-foot a')).toHaveAttribute('href', '/cdn-cgi/access/logout');
  // not an admin: no settings
  await expect(page.locator('#fam-admin')).toHaveCount(0);
});

test('an app that is turned off has no card; an unsafe link is never drawn', async ({ page }) => {
  await open(page, { apps: [Object.assign({ enabled: false }, ARBOL)], links: [{ title: { es: 'Malo' }, url: 'javascript:alert(1)' }, { title: { es: 'Fotos' }, url: 'https://example.com/fotos' }] });
  await expect(page.locator('.fam-card')).toHaveCount(1);
  await expect(page.locator('.fam-card')).toHaveAttribute('href', 'https://example.com/fotos');
  await expect(page.locator('a[href^="javascript"]')).toHaveCount(0);
});

test('on the first visit it asks for a name, and saves it', async ({ page }) => {
  const api = await open(page, { me: { name: 'Tio', named: false } });
  await expect(page.locator('.fam-hello h1')).toHaveText('¡Bienvenido a la familia!');
  await page.click('.fam-hello button[type=submit]');
  await expect(page.locator('.fam-msg.err')).toHaveText('Escribe un nombre.');
  await page.fill('#fam-name', '  Tío   Pedro ');
  await page.click('.fam-hello button[type=submit]');
  await expect(page.locator('.fam-hello h1')).toHaveText('Hola, Tío Pedro');
  expect(api.puts).toEqual([{ url: '/api/me', body: { name: 'Tío Pedro' } }]);
  // and can change it later
  await page.click('[data-act=rename]');
  await expect(page.locator('#fam-name')).toHaveValue('Tío Pedro');
  await page.click('[data-act=nocancel]');
  await expect(page.locator('.fam-hello h1')).toHaveText('Hola, Tío Pedro');
});

test('English with one tap, saved with the person', async ({ page }) => {
  const api = await open(page);
  await page.click('[data-act=lang][data-lang=en]');
  await expect(page.locator('.fam-hello h1')).toHaveText('Hello, Abuela');
  await expect(page.locator('.fam-card').nth(0)).toContainText('Family tree');
  await expect(page.locator('.fam-card').nth(1)).toContainText('Houses');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect.poll(() => api.puts.length).toBe(1);
  expect(api.puts[0]).toEqual({ url: '/api/me', body: { lang: 'en' } });
});

test('a name is shown as text, never as markup', async ({ page }) => {
  await open(page, { me: { name: '<img src=x onerror="window.__x=1">' }, people: [{ id: 'p0123456789ab', name: '<b>x</b>' }] });
  await expect(page.locator('.fam-hello h1')).toHaveText('Hola, <img src=x onerror="window.__x=1">');
  await expect(page.locator('.fam-people li').first()).toContainText('<b>x</b>');
  expect(await page.evaluate(() => /** @type {any} */ (window).__x)).toBeUndefined();
  await expect(page.locator('#fam-root img')).toHaveCount(0);
});

test('an admin turns an app off and edits the link cards; bad addresses are caught first', async ({ page }) => {
  const api = await open(page, { me: { isAdmin: true } });
  const admin = page.locator('#fam-admin');
  await expect(admin).toBeVisible();
  await admin.locator('summary').click();
  await expect(admin.locator('.fam-table')).toContainText('tio.pedro@example.com');
  await admin.locator('input[data-app=arbol]').uncheck();
  await admin.locator('[data-act=linkadd]').click();
  await admin.locator('#fam-l1es').fill('Fotos del verano');
  await admin.locator('#fam-l1u').fill('http://example.com/fotos');
  await admin.locator('[data-act=save]').click();
  await expect(admin.locator('.fam-msg.err')).toContainText('https://');
  expect(api.puts).toHaveLength(0);
  await admin.locator('#fam-l1u').fill('https://example.com/fotos');
  await admin.locator('[data-act=save]').click();
  await expect(admin.locator('.fam-msg.ok')).toHaveText('Ajustes guardados.');
  expect(api.puts[0].body).toEqual({
    apps: { arbol: false },
    links: [
      { title: { es: 'Casas', en: 'Houses' }, about: { es: 'Las casas de la familia.', en: 'The family houses.' }, url: 'https://casas.rozavala.com/' },
      { title: { es: 'Fotos del verano', en: '' }, about: { es: '', en: '' }, url: 'https://example.com/fotos' }
    ]
  });
  await expect(page.locator('.fam-card')).toHaveCount(2);
  await expect(page.locator('.fam-card').nth(1)).toContainText('Fotos del verano');
  await expect(page.locator('.fam-card[href="arbol-familiar.html"]')).toHaveCount(0);
  // the panel stays open after the save
  await expect(admin).toHaveAttribute('open', '');
  await admin.locator('[data-act=linkdel][data-i="1"]').click();
  await expect(admin.locator('.fam-linkedit')).toHaveCount(1);
});

test('off the family site it only says where it belongs', async ({ page }) => {
  await open(page, { inject: false });
  await expect(page.locator('.fam-hello')).toContainText('apps.rozavala.com');
  await expect(page.locator('.fam-hello a')).toHaveAttribute('href', 'index.html');
  await expect(page.locator('.fam-card')).toHaveCount(0);
});

test('phone width (390 px): nothing scrolls sideways and the tap targets are big', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, { me: { isAdmin: true } });
  await page.locator('#fam-admin summary').click();
  await expect(page.locator('.fam-card')).toHaveCount(2);
  const sw = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(sw).toBeLessThanOrEqual(390);
  for (const sel of ['.fam-card', '.fam-lang button', '[data-act=rename]', '#fam-admin summary', '[data-act=save]']) {
    const b = await page.locator(sel).first().boundingBox();
    expect(b && b.height, sel).toBeGreaterThanOrEqual(44);
  }
});
