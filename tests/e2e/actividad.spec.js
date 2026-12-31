// @ts-check
// Actividad (actividad.html on zavalaguzman.com): the owner-only dashboard of
// who uses the family site. The page is the real file with the tags the family
// server writes into it (vps/family-site.js injectPage); the API is a fake one in
// the test, whose answers are made by the server's own vps/family-activity.js
// from invented events. People, songs and albums are invented.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const FS = require('../../vps/family-site.js');
const ACT = require('../../vps/family-activity.js');

const PAGE = fs.readFileSync(path.join(__dirname, '..', '..', 'actividad.html'), 'utf8');
const SHOTS = process.env.ACT_SHOTS || '';
const NOW = Date.parse('2026-12-05T20:00:00Z');   // noon in California
const H = 3600000, D = 864e5, MIN = 60000;

const ME = { id: 'p0123456789ab', name: 'Organiza Prueba', named: true, lang: 'es', isAdmin: true, canSeeActivity: true };
const ROSTER = [
  { id: 'p0123456789ab', name: 'Organiza Prueba', signsIn: true, canSignIn: true },
  { id: 'p0000000000a1', name: 'Abuela Rosa', nick: 'Yaya', signsIn: true, canSignIn: true },
  { id: 'p0000000000b2', name: 'Tío Pedro Ejemplo', signsIn: true, canSignIn: true },
  { id: 'p0000000000c3', name: 'Prima Ana Prueba', signsIn: true, canSignIn: true },
  { id: 'p0000000000d4', name: 'Luis Ejemplo', signsIn: true, canSignIn: true },
  { id: 'p0000000000e5', name: 'Carmen Prueba', signsIn: false, canSignIn: true },
  { id: 'p0000000000f6', name: 'Tito Prueba', nick: 'Tito', signsIn: false, canSignIn: false }
];
const TITLES = { 'song:s0000000001': 'La ronda del patio', 'song:s0000000002': 'Canción de cuna del sur', 'album:verano-2019': 'Verano en el lago', 'album:navidad-2023': 'Navidad 2023', 'person:T7': 'Tomás Prueba Ejemplo' };

// invented events: Rosa most days on her phone, Pedro on a computer, Ana on a tablet, Luis once long ago
function makeEvents() {
  const E = [];
  const add = (m, t, a, k, i, d, c) => E.push(Object.assign({ t, m, a, k, d }, i ? { i } : {}, c ? { c } : {}));
  for (let day = 0; day < 60; day++) {
    const base = NOW - day * D - 2 * H;
    if (day % 3 !== 2) {
      add('p0000000000a1', base, 'hub', 'page', null, 'phone', 'CL');
      add('p0000000000a1', base + 2 * MIN, 'cancionero', 'page', null, 'phone', 'CL');
      add('p0000000000a1', base + 3 * MIN, 'cancionero', 'song', day % 2 ? 's0000000001' : 's0000000002', 'phone', 'CL');
      add('p0000000000a1', base + 14 * MIN, 'cancionero', 'end', null, 'phone', 'CL');
    }
    if (day % 4 === 0) {
      add('p0000000000b2', base - 5 * H, 'hub', 'page', null, 'desktop', 'US');
      add('p0000000000b2', base - 5 * H + MIN, 'albumes', 'page', null, 'desktop', 'US');
      add('p0000000000b2', base - 5 * H + 4 * MIN, 'albumes', 'album', 'verano-2019', 'desktop', 'US');
      add('p0000000000b2', base - 5 * H + 9 * MIN, 'arbol', 'person', 'T7', 'desktop', 'US');
    }
    if (day % 9 === 1) {
      add('p0000000000c3', base + 3 * H, 'navidad', 'page', null, 'tablet');
      add('p0000000000c3', base + 3 * H + MIN, 'navidad', 'tab', 'guion', 'tablet');
      add('p0000000000c3', base + 3 * H + 6 * MIN, 'albumes', 'album', 'navidad-2023', 'tablet');
    }
  }
  add('p0000000000d4', NOW - 45 * D, 'hub', 'page', null, 'phone');
  add('p0000000000d4', NOW - 45 * D + MIN, 'albumes', 'album', 'borrado', 'phone');
  return E.sort((a, b) => a.t - b.t);
}
const EVENTS = makeEvents();
const store = {
  read: (from, to) => EVENTS.filter(e => { const d = ACT.dayOf(e.t); return d >= from && d <= to; }),
  firstDay: () => ACT.dayOf(EVENTS[0].t)
};
const title = (a, k, i) => TITLES[k + ':' + i] || null;

/**
 * @param {import('@playwright/test').Page} page
 * @param {{ me?: any, deny?: boolean, fail?: boolean }} [o]
 */
async function open(page, o = {}) {
  await page.route(/tail57521e\.ts\.net/, r => r.abort());
  const me = Object.assign({}, ME, o.me || {});
  const calls = /** @type {string[]} */ ([]);
  await page.route('**/actividad.html', (route) => route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: FS.injectPage(PAGE, me) }));
  await page.route('**/api/**', async (route) => {
    const req = route.request(), u = new URL(req.url());
    const json = (status, body) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    calls.push(req.method() + ' ' + u.pathname + u.search);
    if (u.pathname === '/api/me' && req.method() === 'GET') return json(200, me);
    if (u.pathname === '/api/me' && req.method() === 'PUT') { me.lang = JSON.parse(req.postData() || '{}').lang || me.lang; return json(200, me); }
    if (u.pathname.startsWith('/api/family/activity')) {
      if (o.deny) return json(404, { error: 'not found' });
      if (o.fail) return json(500, { error: 'server error' });
      const range = u.searchParams.get('range') || '30';
      if (u.pathname === '/api/family/activity') return json(200, ACT.summary({ store, range, now: NOW, roster: ROSTER, title }));
      const m = /^\/api\/family\/activity\/people\/(p[a-f0-9]{12})$/.exec(u.pathname);
      const who = m && ROSTER.find(p => p.id === m[1]);
      if (!who) return json(404, { error: 'no such person' });
      const out = /** @type {any} */ (ACT.personVisits({ store, range, now: NOW, id: who.id, title }));
      out.person = who;
      return json(200, out);
    }
    return json(404, { error: 'not found' });
  });
  await page.goto('/actividad.html');
  return { calls };
}

test('the overview: totals, the per-day chart, people, who never came, apps and the most opened things', async ({ page }) => {
  const { calls } = await open(page);
  await expect(page.locator('.act-head h1')).toHaveText('Actividad');
  await expect(page.locator('[data-act=range][aria-pressed=true]')).toHaveText('30 días');
  expect(calls).toContain('GET /api/family/activity?range=30');
  const want = ACT.summary({ store, range: '30', now: NOW, roster: ROSTER, title });
  const tiles = page.locator('.act-tile b');
  await expect(tiles).toHaveText([String(want.totals.people), String(want.totals.visits), /\d+ h( \d+ min)?/]);
  await expect(page.locator('.act-note').first()).toContainText('Los tiempos son estimados');
  // the chart: a bar for each day with a visit, the people line, a legend, a table with the same numbers
  const busy = want.days.filter(d => d.visits).length;
  await expect(page.locator('.act-svg .act-bar')).toHaveCount(busy);
  await expect(page.locator('.act-svg polyline.act-line')).toHaveCount(1);
  await expect(page.locator('.act-legend')).toContainText('Visitas');
  await expect(page.locator('.act-legend')).toContainText('Personas');
  await page.locator('.act-table summary').first().click();
  await expect(page.locator('.act-table').first().locator('tbody tr')).toHaveCount(busy);
  // hover a day: a tooltip with its numbers
  const last = want.days[want.days.length - 1];
  await page.locator('.act-hit').last().hover();
  await expect(page.locator('.act-tip')).toContainText(last.visits + ' visita');
  // people, most recent first; the organizer never "came in" by looking at this
  const rows = page.locator('.act-people tbody tr');
  await expect(rows.first().locator('th')).toHaveText('Abuela Rosa «Yaya»');
  await expect(rows.first()).toContainText('Teléfono');
  await expect(rows.first()).toContainText('Canciones y poemas');
  await expect(page.locator('.act-people')).toContainText('Tío Pedro Ejemplo');
  await expect(page.locator('.act-people')).toContainText('Computador');
  // Luis came 45 days ago: listed, quiet, with no visits in these 30 days
  await expect(page.locator('.act-people tr.quiet')).toContainText('Luis Ejemplo');
  await expect(page.locator('ul.act-never:not(.quiet) li')).toHaveText(['Carmen Prueba', 'Organiza Prueba']);
  await expect(page.getByRole('heading', { name: /Todavía no ha entrado/ })).toBeVisible();
  await expect(page.locator('details.act-table', { hasText: 'sin correo' })).toContainText('(1)');
  // apps and items, with their titles
  const names = { hub: 'Inicio', arbol: 'Árbol familiar', navidad: 'Navidad', cancionero: 'Canciones y poemas', albumes: 'Álbumes', tenis: 'Tenis' };
  await expect(page.locator('.act-apps .act-aname')).toHaveText(want.apps.map(a => names[a.app]));
  await expect(page.locator('.act-apps li').first()).toContainText(want.apps[0].visits + ' visitas');
  await expect(page.locator('.act-items')).toContainText('La ronda del patio');
  await expect(page.locator('.act-items')).toContainText('Verano en el lago');
  await expect(page.locator('.act-items')).toContainText('Tomás Prueba Ejemplo');
  await expect(page.locator('.act-items')).toContainText('Guion');
  if (SHOTS) {
    await page.locator('.act-table summary').first().click();
    await page.locator('.act-hit').nth(want.days.length - 3).hover();
    await page.screenshot({ path: path.join(SHOTS, 'actividad-overview.png'), fullPage: true });
  }
});

test('the latest visits with what was opened, and the time per app, for everyone and for one person', async ({ page }) => {
  await open(page);
  const rec = page.locator('.act-recent li');
  await expect(rec).toHaveCount(8);
  await expect(rec.first()).toContainText('Abuela Rosa');
  await expect(rec.first()).toContainText('Canción o poema: Canción de cuna del sur');
  await expect(page.locator('.act-apps li').first()).toContainText('min');
  await rec.first().locator('a').click();
  await expect(page.locator('#act-time-h')).toBeVisible();
  await expect(page.locator('.act-apps li').first()).toContainText('Canciones y poemas');
});

test('the range: 7 days, 90 days, everything', async ({ page }) => {
  const { calls } = await open(page);
  await expect(page.locator('.act-tile b').first()).toBeVisible();
  for (const [range, label] of [['7', '7 días'], ['90', '90 días'], ['all', 'Todo']]) {
    await page.click('[data-act=range][data-range="' + range + '"]');
    await expect(page.locator('[data-act=range][aria-pressed=true]')).toHaveText(label);
    const want = ACT.summary({ store, range, now: NOW, roster: ROSTER, title });
    await expect(page.locator('.act-tile b').nth(1)).toHaveText(String(want.totals.visits));
    await expect.poll(() => calls).toContain('GET /api/family/activity?range=' + range);
  }
  // in 90 days Luis has a visit, with the album that is gone
  await expect(page.locator('.act-people tr:not(.quiet)', { hasText: 'Luis Ejemplo' })).toHaveCount(1);
  await expect(page.locator('.act-top li.gone')).toContainText('(ya no está)');
  // English with one tap
  await page.click('[data-act=lang][data-lang=en]');
  await expect(page.locator('.act-head h1')).toHaveText('Activity');
  await expect(page.locator('[data-act=range][aria-pressed=true]')).toHaveText('All');
  await expect(page.locator('.act-note').first()).toContainText('Times are estimates');
});

test("one person's recent visits: when, how long, the device, and what they opened", async ({ page }) => {
  const { calls } = await open(page);
  await page.locator('.act-people .act-who', { hasText: 'Abuela Rosa' }).click();
  await expect(page).toHaveURL(/#\/p\/p0000000000a1$/);
  await expect.poll(() => calls).toContain('GET /api/family/activity/people/p0000000000a1?range=30');
  await expect(page.locator('.act-head h1')).toHaveText('Abuela Rosa «Yaya»');
  const first = page.locator('.act-visit').first();
  await expect(first.locator('.act-vhead small')).toHaveText('14 min · Teléfono · CL');
  await expect(first.locator('.act-steps li')).toHaveText(['10:00Inicio', '10:02Canciones y poemas', /10:03Canción o poema: (La ronda del patio|Canción de cuna del sur)/]);
  await expect(page.locator('.act-note')).toContainText('estimados');
  // a range here too
  await page.click('[data-act=range][data-range="7"]');
  await expect(page.locator('.act-visit')).toHaveCount(5);
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'actividad-person.png'), fullPage: true });
  // back to the overview
  await page.locator('.act-back').click();
  await expect(page.locator('.act-head h1')).toHaveText('Actividad');
  await expect(page.locator('[data-act=range][aria-pressed=true]')).toHaveText('7 días');
});

test('phone width (390 px): nothing scrolls sideways, people are cards, the tap targets are big', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  await expect(page.locator('.act-svg')).toBeVisible();
  const sw = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(sw).toBeLessThanOrEqual(390);
  const svg = await page.locator('.act-svg').boundingBox();
  expect(svg && svg.width).toBeLessThanOrEqual(390);
  await expect(page.locator('.act-people thead')).toBeHidden();
  for (const sel of ['[data-act=range]', '.fam-lang button', '.act-back']) {
    const b = await page.locator(sel).first().boundingBox();
    expect(b && b.height, sel).toBeGreaterThanOrEqual(44);
  }
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'actividad-phone.png'), fullPage: true });
  await page.locator('.act-people .act-who', { hasText: 'Tío Pedro' }).click();
  await expect(page.locator('.act-visit').first()).toContainText('Verano en el lago');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test('someone the server does not let in sees "not available", and nothing else', async ({ page }) => {
  await open(page, { deny: true, me: { canSeeActivity: undefined } });
  await expect(page.locator('.fam-hello h1')).toHaveText('No está disponible');
  await expect(page.locator('.act-tile, .act-people')).toHaveCount(0);
});

test('a server error says so', async ({ page }) => {
  await open(page, { fail: true });
  await expect(page.locator('.fam-msg.err')).toContainText('No se pudo cargar');
});
