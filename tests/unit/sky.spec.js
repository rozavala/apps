// @ts-check
// Sky Explorer, part 1 (no browser): the astronomy against known
// events (full moons and eclipses, oppositions, sunsets, Polaris), the
// star catalogue and the constellation figures, "tonight" in two time
// zones, the saved data, the star rule and the content rules.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '../..');
const A = require('../../js/sky-astro.js');
const S = require('../../js/sky-stars.js');
const D = require('../../js/sky-data.js');
const E = require('../../js/sky-engine.js');

const HOME = D.PLACES.home, CHILE = D.PLACES.chile;
const RESTRICTED = /genero|género|identidad|diversidad|inclusi[oó]n|pronombre|trans |gay|lesbiana|queer|pride|diverso|equidad|justicia social|colonialismo|opres|patriarcado|feminis|woke|diversity|equity|inclusion|gender |lgbt|transgender/i;
const ACTIVISM = /cambio clim|climate change|calentamiento global|global warming|salva(r)? el planeta|save the planet|contamina|pollut|light pollution/i;
const jd = (iso) => A.jd(new Date(iso));
const hours = (a, b) => Math.abs(a - b) * 24;

/** @param {any} x @param {string[]} out */
function allStrings(x, out = []) {
  if (typeof x === 'string') out.push(x);
  else if (Array.isArray(x)) x.forEach(v => allStrings(v, out));
  else if (x && typeof x === 'object') Object.values(x).forEach(v => allStrings(v, out));
  return out;
}

test.describe('Sky Explorer astronomy', () => {
  test('sidereal time and the Sun at the solstices', () => {
    expect(A.gmst(2451545.0)).toBeCloseTo(280.46, 2);                     // J2000.0
    expect(A.sun(jd('2026-06-21T08:24:00Z')).dec).toBeCloseTo(23.44, 1);   // June solstice
    expect(A.sun(jd('2026-12-21T20:50:00Z')).dec).toBeCloseTo(-23.44, 1);  // December solstice
    expect(Math.abs(A.sun(jd('2026-03-20T14:46:00Z')).dec)).toBeLessThan(0.1); // March equinox
  });

  test('Polaris stands at the latitude of Santa Clara all night, and never rises in Santiago', () => {
    const i = E.starIndex('Alp UMi');
    for (const iso of ['2026-12-02T05:00:00Z', '2026-12-02T12:00:00Z', '2027-06-15T06:00:00Z']) {
      const sc = E.scene(new Date(iso), HOME);
      const p = sc.stars.find(s => s.i === i);
      expect(p, iso).toBeTruthy();
      expect(Math.abs(/** @type {any} */ (p).alt - HOME.lat), iso).toBeLessThan(1.0);
    }
    const sc = E.scene(new Date('2026-12-02T05:00:00Z'), CHILE, { minAlt: -90 });
    expect(/** @type {any} */ (sc.stars.find(s => s.i === i)).alt).toBeLessThan(-30);
  });

  test('full and new moons land on the known dates (eclipses of 2026), within 2 hours', () => {
    // 3 Jan 2026 full moon 10:03 UT; 17 Feb annular solar eclipse (new
    // moon 12:01 UT); 3 Mar total lunar eclipse (full 11:38 UT); 12 Aug
    // total solar eclipse (new 17:37 UT).
    const cases = [['2026-01-03T10:03:00Z', 180], ['2026-02-17T12:01:00Z', 0], ['2026-03-03T11:38:00Z', 180], ['2026-08-12T17:37:00Z', 0]];
    for (const [iso, angle] of cases) {
      const t = jd(/** @type {string} */ (iso));
      const found = A.nextPhase(t - 3, /** @type {number} */ (angle));
      expect(hours(/** @type {number} */ (found), t), iso + ' ' + angle).toBeLessThan(2);
      const ph = A.moonPhase(t);
      if (angle === 180) expect(ph.fraction).toBeGreaterThan(0.99); else expect(ph.fraction).toBeLessThan(0.01);
    }
    expect(A.moonPhase(jd('2026-01-03T10:03:00Z')).index).toBe(4);   // "Full Moon"
  });

  test('the month of December 2026 at home: new on the 8th, full on the 23rd (local dates)', () => {
    const keys = E.moonMonth(2026, 12, HOME).filter(d => d.key != null).map(d => [d.d, d.key]);
    expect(keys).toEqual(expect.arrayContaining([[8, 0], [23, 180]]));
  });

  test('planets: oppositions and Venus\'s greatest elongation are where they should be', () => {
    expect(A.planet('jupiter', jd('2026-01-10T12:00:00Z')).elong).toBeGreaterThan(176);
    expect(A.planet('mars', jd('2025-01-16T12:00:00Z')).elong).toBeGreaterThan(172);
    expect(A.planet('saturn', jd('2025-09-21T12:00:00Z')).elong).toBeGreaterThan(174);
    const v = A.planet('venus', jd('2025-01-10T12:00:00Z'));
    expect(v.elong).toBeGreaterThan(46); expect(v.elong).toBeLessThan(48.5);
    expect(v.east).toBe(true);                 // an evening star then
    expect(v.mag).toBeLessThan(-4);
    expect(A.planet('mercury', jd('2026-05-01T00:00:00Z')).elong).toBeLessThan(28.5);   // Mercury stays near the Sun
  });

  test('sunsets: Santa Clara in December and June, Santiago in December, within 3 minutes', () => {
    const set = (day, pl) => E.night(day, pl).sunset;
    const minutes = (j, iso) => Math.abs(A.toDate(/** @type {number} */ (j)).getTime() - new Date(iso).getTime()) / 60000;
    expect(minutes(set('2026-12-21', HOME), '2026-12-22T00:53:40Z')).toBeLessThan(3);   // 4:53 PM PST
    expect(minutes(set('2026-06-21', HOME), '2026-06-22T03:31:50Z')).toBeLessThan(3);   // 8:31 PM PDT
    expect(minutes(set('2026-12-21', CHILE), '2026-12-21T23:52:05Z')).toBeLessThan(3);  // 8:52 PM in Santiago
    const n = E.night('2026-12-21', HOME);
    expect(/** @type {number} */ (n.dark)).toBeGreaterThan(/** @type {number} */ (n.sunset));
    expect(/** @type {number} */ (n.dawn)).toBeLessThan(/** @type {number} */ (n.sunrise));
  });

  test('seasons: day length and the noon Sun', () => {
    expect(A.dayLength(0, 0)).toBeGreaterThan(12); expect(A.dayLength(0, 0)).toBeLessThan(12.3);
    expect(A.dayLength(HOME.lat, 23.44)).toBeCloseTo(14.8, 0);
    expect(A.dayLength(HOME.lat, -23.44)).toBeCloseTo(9.6, 0);
    expect(A.dayLength(80, 23.44)).toBe(24);
    expect(A.noonAltitude(HOME.lat, -23.44)).toBeCloseTo(29.2, 1);
    expect(A.noonAltitude(CHILE.lat, -23.44)).toBeCloseTo(80.0, 1);
  });

  test('clocks: the zones and their summer time', () => {
    expect(A.zoneOffset(new Date('2026-12-01T20:00:00Z'), HOME.tz)).toBe(-480);
    expect(A.zoneOffset(new Date('2026-07-01T20:00:00Z'), HOME.tz)).toBe(-420);
    expect(A.zoneOffset(new Date('2026-12-01T20:00:00Z'), CHILE.tz)).toBe(-180);
    expect(A.zoned(2026, 12, 1, 21, 0, HOME.tz).toISOString()).toBe('2026-12-02T05:00:00.000Z');
    expect(A.zoned(2026, 12, 1, 21, 0, CHILE.tz).toISOString()).toBe('2026-12-02T00:00:00.000Z');
    // before 6 in the morning it is still last night
    expect(E.nightOf(new Date('2026-12-02T10:00:00Z'), HOME)).toBe('2026-12-01');   // 2 AM
    expect(E.nightOf(new Date('2026-12-02T20:00:00Z'), HOME)).toBe('2026-12-02');   // noon
    // a daytime default jumps to 9 pm tonight; a dark one stays
    expect(E.defaultTime(new Date('2026-12-01T20:00:00Z'), HOME).toISOString()).toBe('2026-12-02T05:00:00.000Z');
    expect(E.defaultTime(new Date('2026-12-02T07:00:00Z'), HOME).toISOString()).toBe('2026-12-02T07:00:00.000Z');
  });

  test('what each place can see: the Southern Cross from Chile, never from home', () => {
    const home = E.tonightAlt({ t: 'const', id: 'cru' }, '2026-12-01', HOME);
    const chile = E.tonightAlt({ t: 'const', id: 'cru' }, '2026-12-01', CHILE);
    expect(home && home.never).toBe(true);
    expect(chile && chile.best).toBeGreaterThan(20);
    expect(E.tonightAlt({ t: 'const', id: 'uma' }, '2026-12-01', CHILE)?.never).toBe(true);
    expect(E.tonightAlt({ t: 'deep', id: 'lmc' }, '2026-12-01', CHILE)?.best).toBeGreaterThan(40);
    // the brightest star of a December night in Chile is Sirius
    const sc = E.scene(new Date('2026-12-02T05:00:00Z'), CHILE);
    const b = E.brightest(sc);
    expect(b && (b.kind === 'planet' || b.id === E.starIndex('Alp CMa'))).toBe(true);
  });

  test('precession moves stars about 0.36° from J2000 to 2026', () => {
    const p = A.precess(0, 0, jd('2026-01-01T00:00:00Z'));
    expect(A.separation(0, 0, p.ra, p.dec)).toBeGreaterThan(0.3);
    expect(A.separation(0, 0, p.ra, p.dec)).toBeLessThan(0.42);
  });
});

test.describe('Sky Explorer catalogue and figures', () => {
  test('the catalogue: ~900 stars brightest first, Sirius on top', () => {
    expect(S.N).toBeGreaterThan(880);
    expect(S.D.length).toBe(S.N * 4);
    expect(S.K['Alp CMa']).toBe(0);
    expect(S.D[2]).toBeCloseTo(-1.46, 2);
    for (let i = 1; i < S.N; i++) expect(S.D[i * 4 + 2]).toBeGreaterThanOrEqual(S.D[(i - 1) * 4 + 2]);
    for (let i = 0; i < S.N; i++) {
      expect(S.D[i * 4]).toBeGreaterThanOrEqual(0); expect(S.D[i * 4]).toBeLessThan(360);
      expect(Math.abs(S.D[i * 4 + 1])).toBeLessThanOrEqual(90);
    }
  });

  test('every figure, name and checklist star is in the catalogue; figures are compact', () => {
    const keys = new Set();
    D.CONSTELLATIONS.forEach(c => c.lines.forEach(l => { expect(l.length).toBeGreaterThan(1); l.forEach(k => keys.add(k)); }));
    Object.keys(D.STAR_NAMES).forEach(k => keys.add(k));
    D.SPOT.forEach(s => { if (s.target.t === 'star') keys.add(s.target.id); });
    for (const k of keys) expect(S.K[k], k).not.toBeUndefined();
    // no line in a figure spans more than 30° (a wrong star would)
    for (const c of D.CONSTELLATIONS) {
      for (const l of c.lines) for (let i = 1; i < l.length; i++) {
        const a = E.star(S.K[l[i - 1]]), b = E.star(S.K[l[i]]);
        expect(A.separation(a.ra, a.dec, b.ra, b.dec), c.id + ' ' + l[i - 1] + '-' + l[i]).toBeLessThan(30);
      }
    }
  });

  test('the Southern Cross points at the south celestial pole (about 4.5 lengths)', () => {
    const top = E.star(S.K['Gam Cru']), foot = E.star(S.K['Alp1 Cru']);
    const len = A.separation(top.ra, top.dec, foot.ra, foot.dec);
    const toPole = 90 + foot.dec;
    expect(toPole / len).toBeGreaterThan(4); expect(toPole / len).toBeLessThan(5);
  });

  test('the Milky Way band passes through Sagittarius and Cygnus', () => {
    const gc = E.galToEq(0, 0);
    expect(gc.ra).toBeCloseTo(266.4, 0); expect(gc.dec).toBeCloseTo(-28.9, 0);
    const deneb = E.star(S.K['Alp Cyg']);
    let near = 99;
    for (let l = 0; l < 360; l += 1) { const g = E.galToEq(l, 0); near = Math.min(near, A.separation(g.ra, g.dec, deneb.ra, deneb.dec)); }
    expect(near).toBeLessThan(5);
  });
});

test.describe('Sky Explorer content', () => {
  test('every constellation is complete and bilingual', () => {
    const ids = new Set();
    expect(D.CONSTELLATIONS.length).toBeGreaterThanOrEqual(30);
    for (const c of D.CONSTELLATIONS) {
      expect(ids.has(c.id)).toBe(false); ids.add(c.id);
      for (const k of ['name', 'kid', 'find', 'sci', 'story']) {
        expect(c[k].length, c.id + ' ' + k).toBe(2);
        expect(c[k][0].length > 2 && c[k][1].length > 2, c.id + ' ' + k).toBe(true);
      }
    }
    for (const id of ['cru', 'cen', 'car']) expect(D.constellation(id)?.south).toBe(true);
  });

  test('checklist, observatories, the Andean sky and quizzes are complete', () => {
    for (const s of D.SPOT) { expect(s.name.length).toBe(2); expect(s.how.length).toBe(2); }
    for (const id of ['crux', 'pointers', 'lmc', 'smc', 'moon', 'orion']) expect(D.spot(id), id).toBeTruthy();
    for (const id of ['alma', 'paranal', 'lasilla']) expect(D.observatory(id), id).toBeTruthy();
    for (const o of D.OBSERVATORIES) { expect(o.facts.length).toBeGreaterThan(0); expect(o.alt).toBeGreaterThan(1000); }
    for (const q of D.QUIZZES) {
      for (const x of q.qs) { expect(x.q.length).toBe(2); expect(x.a.length).toBeGreaterThanOrEqual(2); x.a.forEach(a => expect(a.length).toBe(2)); }
      for (const tier of q.tiers) expect(E.pickQuestions(q, tier, 6, () => 0.3).length).toBeGreaterThanOrEqual(4);
    }
    // the youngest only get the picture questions and the simple ones
    const little = E.pickQuestions(/** @type {any} */ (D.quiz('moon')), 'beginner', 20, Math.random);
    const older = D.quiz('moon')?.qs.filter(q => q.older).map(q => q.q[1]) || [];
    for (const q of little) if (q.moon == null) expect(older).not.toContain(q.q[1]);
    for (const q of little) expect(q.answers[q.right]).toEqual(D.quiz('moon')?.qs.find(x => x.q[1] === q.q[1] && x.moon === q.moon)?.a[0]);
  });

  test('no restricted words and no activism framing anywhere in the app', () => {
    const strings = allStrings(D);
    for (const f of ['js/sky-explorer.js', 'js/sky-engine.js', 'js/sky-art.js', 'js/sky-astro.js', 'sky-explorer.html']) strings.push(fs.readFileSync(path.join(ROOT, f), 'utf8'));
    for (const s of strings) { expect(RESTRICTED.test(s), s.slice(0, 80)).toBe(false); expect(ACTIVISM.test(s), s.slice(0, 80)).toBe(false); }
  });

  test('offline: no network calls in the app code', () => {
    for (const f of ['js/sky-explorer.js', 'js/sky-engine.js', 'js/sky-art.js', 'js/sky-astro.js', 'js/sky-data.js']) {
      const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
      expect(/fetch\(|XMLHttpRequest|https?:\/\//.test(src), f).toBe(false);
    }
  });
});

test.describe('Sky Explorer saved data and stars', () => {
  test('clean fills what is missing and never drops what is there', () => {
    const d = E.clean({ spotted: { moon: true, crux: { d: '2026-11-01', ok: 'yes', extra: 1 } }, future: { x: 1 }, place: 'mars', facing: 'up', gaze: Object.fromEntries(Array.from({ length: 70 }, (_, i) => ['2026-' + String(1 + Math.floor(i / 28)).padStart(2, '0') + '-' + String(1 + i % 28).padStart(2, '0'), 5])) });
    expect(d.v).toBe(1);
    expect(d.future).toEqual({ x: 1 });
    expect(d.spotted.moon).toMatchObject({ ok: 1, n: 1 });
    expect(d.spotted.crux).toMatchObject({ ok: 1, n: 1, extra: 1 });
    expect(d.place).toBe('home'); expect(d.facing).toBe('S'); expect(d.gazeFree).toBe(true);
    expect(Object.keys(d.gaze).length).toBe(60);
    expect(E.clean(null)).toMatchObject({ v: 1, spotted: {}, found: {}, bright: {}, quiz: {}, place: 'home' });
    expect(E.clean({ gazeFree: false }).gazeFree).toBe(false);
  });

  test('the star rule is the same here and in auth.js', () => {
    /** @type {any} */
    const ctx = { localStorage: { getItem() { return null; } }, sessionStorage: { getItem() { return null; } }, console,
      addEventListener() {}, location: { pathname: '/sky-explorer.html', search: '' }, navigator: {}, document: { addEventListener() {}, readyState: 'complete' } };
    ctx.window = ctx;
    vm.createContext(ctx);
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/auth.js'), 'utf8'), ctx);
    const samples = [
      {},
      { spotted: { moon: { ok: 1 }, venus: { ok: 0 }, crux: { ok: 1, n: 4 } }, found: { ori: 'x', cas: '' }, bright: { a: 1, b: 1 }, quiz: { moon: 3, sky: 7, chile: -2 } },
      { bright: Object.fromEntries(Array.from({ length: 14 }, (_, i) => ['d' + i, 1])) }
    ];
    for (const s of samples) expect(ctx.getAppStars('sky', s)).toBe(E.stars(s));
    expect(E.stars(samples[1])).toBe(4 + 1 + 2 + 3 + 3 + 0);
    expect(E.quizStars(6, 6)).toBe(3); expect(E.quizStars(5, 6)).toBe(2); expect(E.quizStars(4, 6)).toBe(1); expect(E.quizStars(3, 6)).toBe(0);
  });

  test('the next meteor shower', () => {
    const n = E.nextShower(new Date('2026-12-01T20:00:00Z'), HOME.tz);
    expect(n.shower.id).toBe('gem'); expect(n.days).toBe(12);
    const y = E.nextShower(new Date('2026-12-20T20:00:00Z'), HOME.tz);
    expect(y.shower.id).toBe('qua'); expect(y.year).toBe(2027);
  });

  test('distances from Santiago to the observatories are about right', () => {
    const km = (id) => { const o = /** @type {any} */ (D.observatory(id)); return E.distanceKm(CHILE.lat, CHILE.lon, o.lat, o.lon); };
    expect(km('paranal')).toBeGreaterThan(900); expect(km('paranal')).toBeLessThan(1050);
    expect(km('lasilla')).toBeGreaterThan(420); expect(km('lasilla')).toBeLessThan(520);
  });
});
