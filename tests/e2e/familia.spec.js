// @ts-check
// The extended family's home page (familia.html on zavalaguzman.com). The page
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
    people: o.people || [{ id: me.id, name: me.name, signsIn: true }, { id: 'p00000000000a', name: 'Tío Pedro', signsIn: true }],
    tree: o.tree || [],
    puts: /** @type {any[]} */ ([]),
    memberCalls: /** @type {any[]} */ ([]),
    fail: /** @type {number|null} */ (null)
  };
  const adminView = (p) => Object.assign({ email: p.id === me.id ? me.email : p.signsIn ? 'tio.pedro@example.com' : undefined, isAdmin: p.id === me.id, member: !p.signsIn }, p);
  const roster = () => api.people.map(p => api.me.isAdmin ? adminView(p) : { id: p.id, name: p.name, signsIn: !!p.signsIn, treeId: p.treeId, birthday: p.birthday });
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
      if (b.name !== undefined) return json(400, { error: 'names are set by an admin' });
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
    if (u.pathname === '/api/family/people') return json(200, { people: roster() });
    if (u.pathname === '/api/family/tree-search') {
      const q = (u.searchParams.get('q') || '').toLowerCase();
      return json(200, { tree: true, results: api.tree.filter(t => t.name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes(q)) });
    }
    if (u.pathname.startsWith('/api/family/members')) {
      const body = req.postData() ? JSON.parse(req.postData() || '{}') : null;
      api.memberCalls.push({ method: req.method(), url: u.pathname, body });
      if (api.fail) return json(api.fail, { error: 'that person in the tree is already in the roster' });
      const id = u.pathname.split('/')[4];
      if (req.method() === 'POST') {
        const t = api.tree.find(x => x.id === body.treeId);
        api.people.push({ id: 'p0000000000' + (10 + api.people.length), name: body.name || (t && t.name), signsIn: false, treeId: body.treeId || undefined, treeName: t && t.name, email: body.email || undefined, birthday: t && t.birthday });
      } else if (req.method() === 'PUT') {
        const p = api.people.find(x => x.id === id);
        if (body.name) p.name = body.name;
        if (body.nick !== undefined) p.nick = body.nick || undefined;
        if (body.treeId !== undefined) { const t = api.tree.find(x => x.id === body.treeId); p.treeId = body.treeId || undefined; p.treeName = t && t.name; }
        if (body.email !== undefined) p.email = body.email || undefined;
      } else if (req.method() === 'DELETE') {
        api.people = api.people.filter(x => x.id !== id);
      }
      api.people.sort((a, b) => a.name.localeCompare(b.name, 'es'));
      return json(200, { people: roster() });
    }
    return json(404, { error: 'not found' });
  });
  await page.goto('/familia.html');
  return api;
}

test('greets the person by name, in Spanish; the tree under Personas, a link card under Más', async ({ page }) => {
  await open(page);
  await expect(page.locator('.fam-greet')).toHaveText('Hola, Abuela');
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  // only the tree is on: one choice, Personas (Ver and Escuchar have nothing in them)
  await expect(page.locator('.fam-door')).toHaveCount(1);
  await expect(page.locator('#fam-door-personas .fam-door-txt b')).toHaveText('Personas');
  await page.locator('#fam-door-personas').click();
  const tree = page.locator('#fam-g-personas a.fam-row-go');
  await expect(tree).toHaveCount(1);
  await expect(tree).toHaveAttribute('href', 'arbol-familiar.html');
  await expect(tree).toContainText('Árbol familiar');
  const links = page.locator('.fam-more a.fam-morelink');
  await expect(links).toHaveCount(1);
  await expect(links).toHaveAttribute('href', 'https://casas.rozavala.com/');
  await expect(links).toContainText('Casas');
  await expect(links).toContainText('casas.rozavala.com');
  // hand-drawn art, not emoji
  await expect(page.locator('#fam-door-personas svg')).toHaveCount(2);
  await expect(tree.locator('svg')).toHaveCount(2);
  expect(await page.locator('#fam-root').textContent()).not.toMatch(/\p{Extended_Pictographic}/u);
  // nobody's list of the family on the hub (the admins have it in the settings)
  await expect(page.locator('.fam-people')).toHaveCount(0);
  await expect(page.getByText('Tío Pedro')).toHaveCount(0);
  await expect(page.locator('.fam-foot')).toContainText('abuela@example.com');
  await expect(page.locator('.fam-foot a')).toHaveAttribute('href', '/cdn-cgi/access/logout');
  // not an admin: no settings
  await expect(page.locator('#fam-admin')).toHaveCount(0);
});

test('an app that is turned off is not offered; an unsafe link is never drawn', async ({ page }) => {
  await open(page, { apps: [Object.assign({ enabled: false }, ARBOL)], links: [{ title: { es: 'Malo' }, url: 'javascript:alert(1)' }, { title: { es: 'Fotos' }, url: 'https://example.com/fotos' }] });
  await expect(page.locator('.fam-morelink')).toHaveCount(1);
  await expect(page.locator('.fam-morelink')).toHaveAttribute('href', 'https://example.com/fotos');
  // nothing in any of the three choices (and nobody's birthday known): none drawn
  await expect(page.locator('.fam-door')).toHaveCount(0);
  await expect(page.locator('a[href="arbol-familiar.html"]')).toHaveCount(0);
  await expect(page.locator('a[href^="javascript"]')).toHaveCount(0);
});

test('the first visit greets them by their first given name: no name to type, nothing to rename', async ({ page }) => {
  // the server works the name out (roster member, else linked tree person); this one came from the tree
  const api = await open(page, { me: { name: 'Pedro José Prueba', named: true }, people: [{ id: 'p0123456789ab', name: 'Pedro José Prueba', signsIn: true }, { id: 'p00000000000a', name: 'Tía Carmen', signsIn: true }] });
  await expect(page.locator('.fam-greet')).toHaveText('Hola, Pedro');
  await expect(page.locator('#fam-root')).not.toContainText('Bienvenido');
  await expect(page.locator('#fam-root')).not.toContainText('¿Cómo te llamamos?');
  await expect(page.locator('#fam-name, .fam-top form, .fam-top input')).toHaveCount(0);
  await expect(page.locator('[data-act=rename]')).toHaveCount(0);
  await expect(page.getByText('Cambiar mi nombre')).toHaveCount(0);
  await page.click('[data-act=lang][data-lang=en]');
  await expect(page.locator('.fam-greet')).toHaveText('Hello, Pedro');
  await expect(page.getByText('Change my name')).toHaveCount(0);
  await expect.poll(() => api.puts.length).toBe(1);
  // the page never sends a name
  expect(api.puts).toEqual([{ url: '/api/me', body: { lang: 'en' } }]);
});

test('a family title stays with the name; a name made from the email is greeted as it is', async ({ page }) => {
  await open(page, { me: { name: 'Tía Carmen Prueba' } });
  await expect(page.locator('.fam-greet')).toHaveText('Hola, Tía Carmen');
  await open(page, { me: { name: 'Tio', named: false } });
  await expect(page.locator('.fam-greet')).toHaveText('Hola, Tio');
  await expect(page.locator('#fam-name')).toHaveCount(0);
});

test('English with one tap, saved with the person', async ({ page }) => {
  const api = await open(page);
  await page.click('[data-act=lang][data-lang=en]');
  await expect(page.locator('.fam-greet')).toHaveText('Hello, Abuela');
  await expect(page.locator('#fam-door-personas .fam-door-txt b')).toHaveText('People');
  await page.locator('#fam-door-personas').click();
  await expect(page.locator('#fam-g-personas .fam-row-go')).toContainText('Family tree');
  await expect(page.locator('.fam-morelink')).toContainText('Houses');
  await expect(page.locator('#fam-more-h')).toHaveText('More');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect.poll(() => api.puts.length).toBe(1);
  expect(api.puts[0]).toEqual({ url: '/api/me', body: { lang: 'en' } });
});

test('a name is shown as text, never as markup', async ({ page }) => {
  await open(page, { me: { name: '<img/src=x/onerror=window.__x=1> Prueba' }, people: [{ id: 'p00000000000f', name: '<b>x</b>' }] });
  await expect(page.locator('.fam-greet')).toHaveText('Hola, <img/src=x/onerror=window.__x=1>');
  expect(await page.evaluate(() => /** @type {any} */ (window).__x)).toBeUndefined();
  await expect(page.locator('#fam-root img')).toHaveCount(0);
});

test('an admin turns an app off and edits the link cards; bad addresses are caught first', async ({ page }) => {
  const api = await open(page, { me: { isAdmin: true } });
  const admin = page.locator('#fam-admin');
  await expect(admin).toBeVisible();
  await admin.locator('summary').click();
  await expect(admin.locator('.fam-mlist')).toContainText('tio.pedro@example.com');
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
    hub: { caption: '', focus: 'centro' },
    links: [
      { title: { es: 'Casas', en: 'Houses' }, about: { es: 'Las casas de la familia.', en: 'The family houses.' }, url: 'https://casas.rozavala.com/' },
      { title: { es: 'Fotos del verano', en: '' }, about: { es: '', en: '' }, url: 'https://example.com/fotos' }
    ]
  });
  await expect(page.locator('.fam-morelink')).toHaveCount(2);
  await expect(page.locator('.fam-morelink').nth(1)).toContainText('Fotos del verano');
  await expect(page.locator('a[href="arbol-familiar.html"]')).toHaveCount(0);
  await expect(page.locator('.fam-door')).toHaveCount(0);
  // the panel stays open after the save
  await expect(admin).toHaveAttribute('open', '');
  await admin.locator('[data-act=linkdel][data-i="1"]').click();
  await expect(admin.locator('.fam-linkedit')).toHaveCount(1);
});

test.describe('Actividad (the owner-only dashboard)', () => {
  test('everyone sees the line about what the site records', async ({ page }) => {
    await open(page);
    await expect(page.locator('.fam-privacy')).toHaveText('El sitio anota qué páginas se visitan, para ver cómo se usa. Solo lo ve quien organiza el sitio.');
    await page.click('[data-act=lang][data-lang=en]');
    await expect(page.locator('.fam-privacy')).toContainText('Only the site’s organizer sees it.');
  });

  test('someone who may not see it gets no link: not a member, and not an admin left off the viewers', async ({ page }) => {
    await open(page);
    await expect(page.locator('#fam-admin')).toHaveCount(0);
    await expect(page.locator('a[href="actividad.html"]')).toHaveCount(0);
    await open(page, { me: { isAdmin: true } });
    await page.locator('#fam-admin summary').click();
    await expect(page.locator('#fam-admin .fam-switch').first()).toBeVisible();
    await expect(page.locator('a[href="actividad.html"]')).toHaveCount(0);
    await expect(page.getByText('Actividad del sitio')).toHaveCount(0);
  });

  test('a viewer finds it in the settings; a viewer who is not an admin gets settings with only that', async ({ page }) => {
    await open(page, { me: { isAdmin: true, canSeeActivity: true } });
    await page.locator('#fam-admin summary').click();
    const link = page.locator('#fam-admin a.fam-actlink');
    await expect(link).toHaveAttribute('href', 'actividad.html');
    await expect(link).toContainText('Actividad del sitio');
    await expect(page.locator('#fam-admin .fam-switch').first()).toBeVisible();
    await open(page, { me: { isAdmin: false, canSeeActivity: true } });
    await expect(page.locator('#fam-admin summary')).toContainText('Ajustes');
    await page.locator('#fam-admin summary').click();
    await expect(page.locator('#fam-admin a.fam-actlink')).toBeVisible();
    await expect(page.locator('#fam-admin .fam-switch, #fam-admin .fam-members, [data-act=save]')).toHaveCount(0);
    // only `true` counts
    await open(page, { me: { isAdmin: false, canSeeActivity: 'yes' } });
    await expect(page.locator('#fam-admin')).toHaveCount(0);
  });
});

test('off the family site it only says where it belongs', async ({ page }) => {
  await open(page, { inject: false });
  await expect(page.locator('.fam-hello')).toContainText('zavalaguzman.com');
  await expect(page.locator('.fam-hello a')).toHaveAttribute('href', 'index.html');
  await expect(page.locator('.fam-card')).toHaveCount(0);
  // no greeting, no person, and nothing asked of the API
  await expect(page.locator('.fam-hello h1')).toHaveText('Familia');
  await expect(page.locator('.fam-greet')).toHaveCount(0);
  await expect(page.locator('#fam-name')).toHaveCount(0);
});

test('phone width (390 px): nothing scrolls sideways and the tap targets are big', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, { me: { isAdmin: true } });
  await page.locator('#fam-admin summary').click();
  await page.locator('#fam-door-personas').click();
  await expect(page.locator('.fam-row-go')).toHaveCount(1);
  const sw = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(sw).toBeLessThanOrEqual(390);
  for (const sel of ['.fam-door', '.fam-row-go', '.fam-morelink', '.fam-lang button', '#fam-admin summary', '[data-act=save]']) {
    const b = await page.locator(sel).first().boundingBox();
    expect(b && b.height, sel).toBeGreaterThanOrEqual(44);
  }
});

test.describe('Instalar como app', () => {
  const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
  const IPAD = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15';
  // what Chrome hands the page when it would install the site: a stand-in that records the prompt
  const offerInstall = (page, outcome = 'accepted') => page.evaluate((o) => {
    const e = /** @type {any} */ (new Event('beforeinstallprompt', { cancelable: true }));
    e.prompt = () => { /** @type {any} */ (window).__prompted = ((/** @type {any} */ (window).__prompted) || 0) + 1; };
    e.userChoice = Promise.resolve({ outcome: o });
    window.dispatchEvent(e);
    return e.defaultPrevented;
  }, outcome);
  // an iPadOS Safari: says it is a Mac, has a touch screen
  const ipad = (page) => page.addInitScript(() => Object.defineProperty(Navigator.prototype, 'maxTouchPoints', { get: () => 5 }));
  // opened from the home screen: display-mode standalone (Chrome, Android) and navigator.standalone (iOS)
  const asApp = (page) => page.addInitScript(() => {
    const mm = window.matchMedia.bind(window);
    window.matchMedia = (q) => /display-mode:\s*standalone/.test(q) ? /** @type {any} */ ({ matches: true, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }) : mm(q);
    Object.defineProperty(Navigator.prototype, 'standalone', { get: () => true });
  });

  test('the page carries the family app\'s manifest (fetched with the login cookie) and the iOS tags', async ({ page }) => {
    await open(page);
    const tags = await page.evaluate(() => {
      const man = /** @type {HTMLLinkElement[]} */ ([...document.querySelectorAll('link[rel=manifest]')]);
      const meta = (n) => { const m = document.querySelector('meta[name="' + n + '"]'); return m && m.getAttribute('content'); };
      return {
        manifests: man.map(l => l.getAttribute('href') + ' ' + l.crossOrigin),
        touch: [...document.querySelectorAll('link[rel=apple-touch-icon]')].map(l => l.getAttribute('href')),
        capable: meta('apple-mobile-web-app-capable'), mobile: meta('mobile-web-app-capable'),
        title: meta('apple-mobile-web-app-title'), bar: meta('apple-mobile-web-app-status-bar-style')
      };
    });
    expect(tags).toEqual({ manifests: ['/familia.webmanifest use-credentials'], touch: ['/icons/familia-180.png'], capable: 'yes', mobile: 'yes', title: 'Zavala Guzmán', bar: 'default' });
  });

  test('Chrome: an "Instalar" button once the browser offers it; it opens the browser\'s own prompt', async ({ page }) => {
    await open(page);
    await expect(page.locator('.fam-greet')).toBeVisible();
    // a desktop Chrome that has not offered to install: nothing to say yet
    await expect(page.locator('.fam-install')).toHaveCount(0);
    expect(await offerInstall(page)).toBe(true);
    const hint = page.locator('.fam-install');
    await expect(hint).toBeVisible();
    await expect(hint.locator('h2')).toHaveText('Instalar como app');
    await expect(hint.locator('[data-act=installhide]')).toHaveAttribute('aria-label', 'No mostrar más');
    await page.locator('[data-act=install]').click();
    expect(await page.evaluate(() => /** @type {any} */ (window).__prompted)).toBe(1);
    await expect(hint).toHaveCount(0);
    // bilingual like the rest of the hub
    await offerInstall(page);
    await page.locator('[data-act=lang][data-lang=en]').click();
    await expect(page.locator('.fam-install h2')).toHaveText('Install as an app');
    await expect(page.locator('[data-act=install]')).toHaveText('Install');
  });

  test('iPhone and iPad: the steps (Compartir, then "Agregar a inicio")', async ({ browser }) => {
    for (const [ua, isPad] of [[IPHONE, false], [IPAD, true]]) {
      const ctx = await browser.newContext({ userAgent: /** @type {string} */ (ua), viewport: { width: 390, height: 844 } });
      const page = await ctx.newPage();
      if (isPad) await ipad(page);
      await open(page);
      const hint = page.locator('.fam-install');
      await expect(hint, String(ua)).toBeVisible();
      await expect(hint).toContainText('Compartir');
      await expect(hint).toContainText('“Agregar a inicio”');
      await expect(hint.locator('[data-act=install]')).toHaveCount(0);
      const sw = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(sw).toBeLessThanOrEqual(390);
      const x = await hint.locator('[data-act=installhide]').boundingBox();
      expect(x && x.height).toBeGreaterThanOrEqual(44);
      await ctx.close();
    }
    // a Mac without a touch screen is a Mac: no steps
    const mac = await browser.newContext({ userAgent: IPAD });
    const page = await mac.newPage();
    await open(page);
    await expect(page.locator('.fam-greet')).toBeVisible();
    await expect(page.locator('.fam-install')).toHaveCount(0);
    await mac.close();
  });

  test('"×" hides it for good in this browser; the browser\'s own install is then left alone', async ({ browser }) => {
    const ctx = await browser.newContext({ userAgent: IPHONE });
    const page = await ctx.newPage();
    await open(page);
    await expect(page.locator('.fam-install')).toBeVisible();
    await page.locator('[data-act=installhide]').click();
    await expect(page.locator('.fam-install')).toHaveCount(0);
    expect(await page.evaluate(() => localStorage.getItem('zs_fam_install_hint'))).toBe('hidden');
    await page.reload();
    await expect(page.locator('.fam-greet')).toBeVisible();
    await expect(page.locator('.fam-install')).toHaveCount(0);
    expect(await offerInstall(page)).toBe(false);
    await expect(page.locator('.fam-install')).toHaveCount(0);
    await ctx.close();
  });

  test('opened as the app (standalone): no hint, on Chrome or iOS', async ({ browser }) => {
    for (const ua of [undefined, IPHONE]) {
      const ctx = await browser.newContext(ua ? { userAgent: ua } : {});
      const page = await ctx.newPage();
      await asApp(page);
      await open(page);
      await expect(page.locator('.fam-greet')).toBeVisible();
      expect(await offerInstall(page)).toBe(false);
      await expect(page.locator('.fam-install')).toHaveCount(0);
      await ctx.close();
    }
  });
});

// 2026-12-05, mid-morning in California (the config pins America/Los_Angeles)
const TODAY = '2026-12-05T10:00:00-08:00';
const ROSTER = [
  { id: 'p0123456789ab', name: 'Abuela', signsIn: true, treeId: 'T1', birthday: { m: 12, d: 5, y: 1950 } },
  { id: 'p00000000000b', name: 'Bruno Prueba', signsIn: false, treeId: 'T4', birthday: { m: 1, d: 3 } },
  { id: 'p00000000000c', name: 'Lola Ejemplo', signsIn: true, treeId: 'T5', birthday: { m: 1, d: 5, y: 2001 } },
  { id: 'p00000000000d', name: 'Pablo Ejemplo', signsIn: false },
  { id: 'p00000000000e', name: 'Sofía Prueba', signsIn: false, treeId: 'T3', birthday: { m: 12, d: 6, y: 2018 } }
];

test.describe('upcoming birthdays', () => {
  test('the next 30 days, soonest first, in Spanish, then English; drawn art, no emoji', async ({ page }) => {
    await page.clock.setFixedTime(new Date(TODAY));
    await open(page, { people: ROSTER });
    // today's birthday is said on the Personas button; the list is inside it
    await expect(page.locator('#fam-door-personas small')).toHaveText('Hoy está de cumpleaños Abuela');
    await page.locator('#fam-door-personas').click();
    const card = page.locator('#fam-g-personas .fam-bdays');
    await expect(card.locator('h3')).toHaveText('Próximos cumpleaños');
    await expect(card.locator('h3 svg')).toHaveCount(1);
    const rows = card.locator('.fam-bday');
    // Lola's (5 January) is 31 days away, Pablo has no birthday
    await expect(rows).toHaveCount(3);
    await expect(rows.nth(0)).toContainText('Abuela (tú)');
    await expect(rows.nth(0)).toContainText('5 de diciembre · ¡Hoy! · cumple 76');
    await expect(rows.nth(0)).toHaveClass(/today/);
    await expect(rows.nth(1)).toContainText('Sofía Prueba');
    await expect(rows.nth(1)).toContainText('6 de diciembre · Mañana · cumplirá 8');
    await expect(rows.nth(2)).toContainText('Bruno Prueba');
    await expect(rows.nth(2)).toContainText('3 de enero · En 29 días');
    await expect(rows.nth(2)).not.toContainText('cumpl');      // no year, no age
    await expect(rows.nth(0).locator('.fam-cal')).toHaveText('dic5');
    expect(await card.textContent()).not.toMatch(/\p{Extended_Pictographic}/u);
    await page.click('[data-act=lang][data-lang=en]');
    await expect(card.locator('h3')).toHaveText('Upcoming birthdays');
    await expect(rows.nth(0)).toContainText('Abuela (you)');
    await expect(rows.nth(0)).toContainText('December 5 · Today! · turns 76');
    await expect(rows.nth(1)).toContainText('December 6 · Tomorrow · will turn 8');
    await expect(rows.nth(2)).toContainText('January 3 · In 29 days');
    await expect(rows.nth(0).locator('.fam-cal')).toHaveText('Dec5');
  });

  test('a 29 February is on the 28th in other years', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2027-02-20T10:00:00-08:00'));
    await open(page, { people: [{ id: 'p0123456789ab', name: 'Abuela', signsIn: true }, { id: 'p00000000000f', name: 'Leo Bisiesto', signsIn: false, birthday: { m: 2, d: 29, y: 2008 } }] });
    await page.locator('#fam-door-personas').click();
    await expect(page.locator('.fam-bday')).toHaveCount(1);
    await expect(page.locator('.fam-bday')).toContainText('28 de febrero · En 8 días · cumplirá 19');
  });

  test('nobody soon: a short note; nobody with a birthday: no card at all', async ({ page }) => {
    await page.clock.setFixedTime(new Date(TODAY));
    await open(page, { people: [{ id: 'p0123456789ab', name: 'Abuela', signsIn: true, birthday: { m: 6, d: 1 } }] });
    await page.locator('#fam-door-personas').click();
    await expect(page.locator('.fam-bdays .fam-empty')).toHaveText('Nadie cumple años en los próximos 30 días.');
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await open(page, { people: [{ id: 'p0123456789ab', name: 'Abuela', signsIn: true }] });
    await expect(page.locator('.fam-greet')).toHaveText('Hola, Abuela');
    await page.locator('#fam-door-personas').click();
    await expect(page.locator('#fam-g-personas a.fam-row-go')).toHaveCount(1);
    await expect(page.locator('.fam-bdays')).toHaveCount(0);
    // no tree either, and nobody's birthday: no Personas at all
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await open(page, { apps: [Object.assign({ enabled: false }, ARBOL)], people: [{ id: 'p0123456789ab', name: 'Abuela', signsIn: true }] });
    await expect(page.locator('.fam-greet')).toHaveText('Hola, Abuela');
    await expect(page.locator('.fam-morelink')).toHaveCount(1);
    await expect(page.locator('#fam-door-personas')).toHaveCount(0);
  });

  test('a name in the list is text, never markup', async ({ page }) => {
    await page.clock.setFixedTime(new Date(TODAY));
    await open(page, { people: [{ id: 'p00000000000a', name: '<img src=x onerror="window.__x=1">', signsIn: false, birthday: { m: 12, d: 7 } }] });
    await page.locator('#fam-door-personas').click();
    await expect(page.locator('.fam-bday')).toContainText('<img src=x');
    expect(await page.evaluate(() => /** @type {any} */ (window).__x)).toBeUndefined();
  });
});

test.describe('members (admins)', () => {
  const TREE = [
    { id: 'T3', name: 'Sofía Prueba', by: 2018, dead: false, birthday: { m: 6, d: 12, y: 2018 } },
    { id: 'T7', name: 'Sofía Otra', by: 1990, dead: false, member: 'p00000000000a' },
    { id: 'T8', name: 'Sofía Antigua', by: 1880, dy: 1950, dead: true }
  ];

  test('add a member who never signs in: search the tree, the name comes from it, an email is optional', async ({ page }) => {
    const api = await open(page, { me: { isAdmin: true }, tree: TREE });
    const admin = page.locator('#fam-admin');
    await admin.locator('summary').click();
    const rows = admin.locator('.fam-mrow');
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0)).toContainText('Abuela');
    await expect(rows.nth(0)).toContainText('Entra con su cuenta · abuela@example.com');
    // people who sign in are not removed here
    await expect(rows.nth(0).locator('[data-act=mdel]')).toHaveCount(0);
    await admin.locator('[data-act=madd]').click();
    await expect(page.locator('#fam-mq')).toBeFocused();
    await page.fill('#fam-mq', 'sofia');
    const picks = admin.locator('.fam-mpick');
    await expect(picks).toHaveCount(3);
    await expect(picks.nth(0)).toContainText('Sofía Prueba');
    await expect(picks.nth(0)).toContainText('n. 2018');
    await expect(picks.nth(1)).toContainText('ya está en la lista');
    await expect(picks.nth(1)).toBeDisabled();
    await expect(picks.nth(2)).toContainText('1880–1950');
    await picks.nth(0).click();
    await expect(admin.locator('.fam-mtree')).toContainText('Persona del árbol: Sofía Prueba');
    await expect(page.locator('#fam-mname')).toHaveValue('Sofía Prueba');
    await expect(page.locator('#fam-mname')).toBeFocused();
    // a bad email is caught before anything is sent
    await page.fill('#fam-mmail', 'no es un correo');
    await admin.locator('[data-act=msave]').click();
    await expect(admin.locator('.fam-mform .fam-msg.err')).toHaveText('Ese correo no sirve. Revísalo.');
    expect(api.memberCalls).toHaveLength(0);
    await page.fill('#fam-mmail', '');
    await admin.locator('[data-act=msave]').click();
    await expect(admin.locator('.fam-msg.ok')).toHaveText('Miembro guardado.');
    expect(api.memberCalls).toEqual([{ method: 'POST', url: '/api/family/members', body: { treeId: 'T3', name: 'Sofía Prueba', nick: null, email: null } }]);
    await expect(rows).toHaveCount(3);
    const sofia = rows.filter({ hasText: 'Sofía Prueba' });
    await expect(sofia).toContainText('No entra');
    await expect(sofia).toContainText('Árbol: Sofía Prueba · cumple el 12 de junio');
    await expect(admin).toHaveAttribute('open', '');
  });

  test('rename a member, change their tree person, remove them (after a second tap)', async ({ page }) => {
    const api = await open(page, { me: { isAdmin: true }, tree: TREE, people: [
      { id: 'p0123456789ab', name: 'Abuela', signsIn: true },
      { id: 'p00000000000e', name: 'Sofía Prueba', signsIn: false, treeId: 'T3', treeName: 'Sofía Prueba' }
    ] });
    const admin = page.locator('#fam-admin');
    await admin.locator('summary').click();
    const row = admin.locator('.fam-mrow[data-id=p00000000000e]');
    await row.locator('[data-act=medit]').click();
    await expect(page.locator('#fam-mname')).toHaveValue('Sofía Prueba');
    await expect(row.locator('.fam-mtree')).toContainText('Sofía Prueba');
    await page.fill('#fam-mname', 'Sofi');
    await row.locator('[data-act=mtreeclear]').click();
    await expect(row.locator('.fam-mtree')).toContainText('ninguna todavía');
    await expect(page.locator('#fam-mname')).toHaveValue('Sofi');
    await page.fill('#fam-mmail', 'sofi@example.com');
    // a nickname: what the family calls her (an invented one)
    await expect(page.locator('#fam-mnick')).toHaveValue('');
    await page.fill('#fam-mnick', '  Chispa ');
    await row.locator('[data-act=msave]').click();
    await expect(admin.locator('.fam-msg.ok')).toHaveText('Miembro guardado.');
    expect(api.memberCalls[0]).toEqual({ method: 'PUT', url: '/api/family/members/p00000000000e', body: { treeId: null, name: 'Sofi', nick: 'Chispa', email: 'sofi@example.com' } });
    await expect(row.locator('.fam-nick')).toHaveText('«Chispa»');
    await expect(row).toContainText('Todavía no ha entrado · sofi@example.com');
    await expect(row).toContainText('Sin persona del árbol');
    // a server refusal is said plainly, and the form stays
    api.fail = 409;
    await row.locator('[data-act=medit]').click();
    await page.fill('#fam-mq', 'antigua');
    await admin.locator('.fam-mpick').first().click();
    await row.locator('[data-act=msave]').click();
    await expect(row.locator('.fam-msg.err')).toHaveText('Esa persona del árbol ya está en la lista.');
    await row.locator('[data-act=mcancel]').click();
    api.fail = null;
    // remove: a second tap to be sure
    await row.locator('[data-act=mdel]').click();
    await expect(row.locator('.fam-mconfirm')).toContainText('¿Quitar a Sofi de la lista?');
    await row.locator('[data-act=mdelno]').click();
    await expect(row.locator('.fam-mconfirm')).toHaveCount(0);
    await row.locator('[data-act=mdel]').click();
    await row.locator('[data-act=mdelok]').click();
    await expect(admin.locator('.fam-msg.ok')).toHaveText('Miembro quitado.');
    await expect(admin.locator('.fam-mrow')).toHaveCount(1);
    expect(api.memberCalls.at(-1)).toEqual({ method: 'DELETE', url: '/api/family/members/p00000000000e', body: null });
    // an admin who renames themselves is greeted by the new name at once
    const mine = admin.locator('.fam-mrow[data-id=p0123456789ab]');
    await mine.locator('[data-act=medit]').click();
    await page.fill('#fam-mname', 'Abuela Ana Prueba');
    await mine.locator('[data-act=msave]').click();
    await expect(admin.locator('.fam-msg.ok')).toHaveText('Miembro guardado.');
    await expect(page.locator('.fam-greet')).toHaveText('Hola, Abuela Ana');
  });

  test('not an admin: no member editor, and the roster has no emails to show', async ({ page }) => {
    await open(page, { people: ROSTER });
    await expect(page.locator('#fam-admin')).toHaveCount(0);
    await expect(page.locator('.fam-mlist')).toHaveCount(0);
    await expect(page.locator('.fam-people')).toHaveCount(0);
  });

  test('phone width (390 px): the birthdays and the member editor fit, with big tap targets', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.clock.setFixedTime(new Date(TODAY));
    await open(page, { me: { isAdmin: true }, tree: TREE, people: ROSTER.map(p => p.id === 'p0123456789ab' ? p : Object.assign({ email: 'una.persona.con.un.correo.muy.largo@example.com' }, p)) });
    await page.locator('#fam-door-personas').click();
    await page.locator('#fam-admin summary').click();
    await page.locator('[data-act=madd]').click();
    await page.fill('#fam-mq', 'sofia');
    await expect(page.locator('.fam-mpick')).toHaveCount(3);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    for (const sel of ['.fam-bday', '.fam-mpick', '[data-act=medit]', '[data-act=msave]', '#fam-mq', '#fam-mname']) {
      const b = await page.locator(sel).first().boundingBox();
      expect(b && b.height, sel).toBeGreaterThanOrEqual(44);
    }
  });
});
