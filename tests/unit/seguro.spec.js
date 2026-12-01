// @ts-check
// Seguro y Listo, part 1 (mostly no browser): the content, the scoring,
// the parent's home details (invented data only), the star rule and the
// pretend phone. The content is the risk here: every text in two
// languages, every picture drawn, the first-aid and safety facts as the
// Red Cross / ready.gov / NFPA teach them, nothing graphic or scary, and
// never a phone link.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '../..');
const D = require('../../js/seguro-data.js');
const E = require('../../js/seguro-engine.js');
const A = require('../../js/seguro-art.js');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

const RESTRICTED = /genero|género|identidad|diversidad|inclusi[oó]n|pronombre|trans |gay|lesbiana|queer|pride|diverso|equidad|justicia social|colonialismo|opres|patriarcado|feminis|woke|diversity|equity|inclusion|gender |lgbt|transgender/i;
// Calm, never graphic or frightening.
const SCARY = /muert|muere|morir|matar|mata\b|asesin|secuestr|sangr[ae] mucho por todas|kill|dead|\bdie\b|\bdies\b|death|murder|kidnap|abduct|bad guy|monster|monstruo|terror|horrible|gore|blood everywhere|predator|depredador/i;
// An invented household, used for every home-details test.
const INVENTED = {
  address: { number: '1450', street: 'Lighthouse Road', unit: 'Apt 2', city: 'Fremont', state: 'ca', zip: '94536' },
  phones: [{ label: 'Mamá', num: '(650) 555-0142' }, { label: 'Papá', num: '1-408-555-0199' }],
  meeting: 'the big oak by the mailbox', hideBody: false
};

/** @param {any} o @param {string[]} out */
function allStrings(o, out = []) {
  if (typeof o === 'string') out.push(o);
  else if (Array.isArray(o)) o.forEach(x => allStrings(x, out));
  else if (o && typeof o === 'object') Object.keys(o).forEach(k => allStrings(o[k], out));
  return out;
}
const pair = (p, what) => {
  expect(Array.isArray(p) && p.length === 2, what + ' is [es, en]').toBe(true);
  expect(p[0].trim().length > 0 && p[1].trim().length > 0, what + ' both languages').toBe(true);
};

test.describe('Seguro y Listo: content', () => {

  test('topics, cards and questions are bilingual, ids unique, every picture drawn', () => {
    expect(new Set(D.TOPICS.map(t => t.id)).size).toBe(D.TOPICS.length);
    for (const tp of D.TOPICS) {
      pair(tp.t, tp.id + '.t'); pair(tp.sub, tp.id + '.sub');
      expect(D.TIERS).toContain(tp.min);
      expect(A.PICS[tp.pic], 'topic pic ' + tp.pic).toBeTruthy();
      if (tp.kind === 'lesson') expect(D.LESSONS[tp.id], 'lesson ' + tp.id).toBeTruthy();
    }
    for (const [id, les] of Object.entries(D.LESSONS)) {
      expect(les.cards.length, id).toBeGreaterThanOrEqual(3);
      for (const c of les.cards) {
        pair(c.t, id + ' card'); if (c.little) pair(c.little, id + ' little');
        expect(A.PICS[c.pic], id + ' card pic ' + c.pic).toBeTruthy();
        // the short version for 4–5 year olds really is shorter
        if (c.little) { expect(c.little[0].length).toBeLessThan(c.t[0].length); expect(c.little[1].length).toBeLessThan(c.t[1].length); }
      }
      for (const q of (les.quiz || [])) {
        pair(q.q, id + ' question'); pair(q.why, id + ' why');
        if (q.type === 'pick') {
          expect(q.opts.length).toBeGreaterThanOrEqual(2);
          expect(q.a).toBeGreaterThanOrEqual(0); expect(q.a).toBeLessThan(q.opts.length);
          q.opts.forEach(o => { pair(o.t, id + ' option'); expect(A.PICS[o.pic], o.pic).toBeTruthy(); });
        } else if (q.type === 'order') {
          expect(q.steps.length).toBeGreaterThanOrEqual(3);
          q.steps.forEach(s => { pair(s.t, id + ' step'); expect(A.PICS[s.pic], s.pic).toBeTruthy(); });
        } else expect(q.type).toBe('pack');
      }
      for (const s of (les.sort || [])) { pair(s.t, s.id); pair(s.why, s.id + '.why'); expect(A.PICS[s.pic], s.pic).toBeTruthy(); }
    }
    for (const x of D.KIT.concat(D.KIT_NOT)) { pair(x.t, x.id); expect(A.PICS[x.pic], x.pic).toBeTruthy(); }
    D.KIT_NOT.forEach(x => pair(x.why, x.id + '.why'));
    for (const dr of D.DRILLS) { pair(dr.t, dr.id); pair(dr.tip, dr.id + '.tip'); dr.steps.forEach(s => { pair(s.t, dr.id + ' step'); expect(A.PICS[s.pic]).toBeTruthy(); }); }
    Object.values(D.CALL).forEach(p => pair(p, 'call line'));
  });

  test('every picture renders as a clean 96×96 SVG, and so do the hero and the countdown ring', () => {
    for (const id of Object.keys(A.PICS)) {
      const svg = A.pic(id, 'x');
      expect(svg, id).toMatch(/^<svg viewBox="0 0 96 96"/);
      expect(svg, id).not.toMatch(/undefined|NaN|\[object/);
      expect(svg, id).not.toMatch(/<image|href=|url\((?!#)/);   // drawn here: no images, no links
    }
    expect(A.hero('x')).toMatch(/^<svg viewBox="0 0 360 180"/);
    expect(A.hero('x') + A.ring(0.5, '30')).not.toMatch(/undefined|NaN/);
  });

  test('every age gets something to play in every topic it sees', () => {
    for (const tier of D.TIERS) {
      for (const tp of D.forTier(D.TOPICS, tier)) {
        if (tp.kind !== 'lesson') continue;
        const les = D.LESSONS[tp.id];
        expect(D.forTier(les.cards, tier).length, tier + ' ' + tp.id + ' cards').toBeGreaterThanOrEqual(2);
        const qs = les.sort ? D.forTier(les.sort, tier) : D.forTier(les.quiz, tier);
        expect(qs.length, tier + ' ' + tp.id + ' questions').toBeGreaterThanOrEqual(1);
        if (les.sort) {   // both answers occur at every age, so it is never "always yes"
          expect(qs.some(s => s.call), tier + ' has emergencies').toBe(true);
          expect(qs.some(s => !s.call), tier + ' has non-emergencies').toBe(true);
        }
      }
    }
    // the youngest see the basics, not first aid or the kit
    const little = D.forTier(D.TOPICS, 'beginner').map(t => t.id);
    expect(little).toEqual(['addr', 'phone', 'when911', 'call', 'lost', 'rules', 'quake', 'fire', 'drills']);
    expect(D.forTier(D.TOPICS, 'intermediate').map(t => t.id)).toContain('firstaid');
    expect(D.forTier(D.TOPICS, 'advanced').length).toBe(D.TOPICS.length);
  });

  test('the facts match mainstream guidance (Red Cross, ready.gov, NFPA, ShakeOut)', () => {
    const en = (id) => allStrings(D.LESSONS[id]).filter((s, i, a) => true).join(' \n');
    const fa = en('firstaid'), quake = en('quake'), fire = en('fire'), kit = en('kit'), lost = en('lost'), w911 = en('when911');
    // nosebleed: sit, lean forward, pinch the soft part ~10 min; never tip the head back
    expect(fa).toMatch(/lean forward and pinch the soft part of your nose for about 10 minutes/);
    expect(fa).toMatch(/Don't tip your head back/);
    // burns: cool running water for at least 10 minutes; no ice, butter or creams
    expect(fa).toMatch(/cool \(not icy\) running water for at least 10 minutes/);
    expect(fa).toMatch(/No ice, butter or creams/);
    // cuts: pressure, rinse, cover; get help if it won't stop after 10 minutes
    expect(fa).toMatch(/press with a clean cloth/i);
    expect(fa).toMatch(/does not stop after pressing for 10 minutes/);
    // cold packs wrapped, never ice on the skin
    expect(fa).toMatch(/never ice straight on the skin/);
    // earthquake: Drop, Cover, Hold On in that order; bed; doorway myth; outside
    const order = D.LESSONS.quake.quiz.find(q => q.type === 'order');
    expect(order.steps.map(s => s.t[1])).toEqual(['Drop', 'Cover', 'Hold on']);
    expect(quake).toMatch(/stay there and cover your head with your pillow/);
    expect(quake).toMatch(/Standing in a doorway is not safer/);
    expect(quake).toMatch(/don't run outside/);
    expect(quake).toMatch(/away from buildings, trees and power lines/);
    expect(quake).toMatch(/third Thursday of October/);
    // fire: stop-drop-roll in order, get low, back of the hand on the door, stay out, 911 from outside
    const sdr = D.LESSONS.fire.quiz.find(q => q.type === 'order');
    expect(sdr.steps.map(s => s.t[1])).toEqual(['Stop', 'Drop', 'Roll']);
    expect(fire).toMatch(/Cover your face with your hands/);
    expect(fire).toMatch(/get low and crawl/);
    expect(fire).toMatch(/back of your hand/);
    expect(fire).toMatch(/Never go back inside/);
    expect(fire).toMatch(/two ways out/);
    expect(fire).toMatch(/Call 911 once you are outside/);
    expect(fire).toMatch(/test the smoke alarms once a month/);
    expect(fire).toMatch(/escape plan twice a year/);
    // kit: a gallon per person per day; a flashlight, not a candle
    expect(kit).toMatch(/one gallon \(almost 4 litres\) per person per day/);
    expect(kit).toMatch(/flashlight with batteries is better than a candle/);
    // lost: stay put, ask a worker or a mum with children, never leave the store
    expect(lost).toMatch(/stop and stay where you are/i);
    expect(lost).toMatch(/name tag/);
    expect(lost).toMatch(/Never leave the store/);
    // 911: only for emergencies; if called by mistake, stay on the line
    expect(w911).toMatch(/911 is never for playing/);
    expect(w911).toMatch(/don't hang up: say it was a mistake/);
    // the pretend call ends with staying on the line until told to hang up
    expect(D.CALL.stay[1]).toMatch(/stay on the phone/);
  });

  test('calm and neutral: restricted words and frightening words never appear', () => {
    const texts = allStrings(D);
    expect(texts.filter(s => RESTRICTED.test(s))).toEqual([]);
    expect(texts.filter(s => SCARY.test(s))).toEqual([]);
    for (const f of ['js/seguro.js', 'js/seguro-data.js', 'js/seguro-engine.js', 'js/seguro-art.js', 'seguro.html', 'css/seguro.css']) {
      expect(RESTRICTED.test(read(f)), f).toBe(false);
    }
    // the body-safety card stays at the calm, general level and can be hidden by a parent
    const body = D.LESSONS.rules.cards.filter(c => c.body);
    expect(body).toHaveLength(1);
    expect(body[0].t[1]).toMatch(/My body belongs to me/);
    expect(body[0].t[1]).toMatch(/tell your mum or dad/);
  });

  test('there is never a phone link: the pretend phone cannot call anyone', () => {
    for (const f of ['seguro.html', 'js/seguro.js', 'js/seguro-data.js', 'js/seguro-engine.js', 'js/seguro-art.js', 'css/seguro.css']) {
      const src = read(f);
      expect(src, f).not.toMatch(/\btel:/i);
      expect(src, f).not.toMatch(/\bsms:|facetime:|callto:/i);
    }
    const ui = read('js/seguro.js');
    expect(ui).not.toMatch(/location\.(href|assign|replace)|window\.open\(/);
    expect(allStrings(D.CALL).join(' ')).toMatch(/never calls anyone/);
  });
});

test.describe('Seguro y Listo: scoring', () => {

  test('quiz stars: all right 3, two thirds 2, finishing 1', () => {
    expect(E.quizStars(6, 6)).toBe(3);
    expect(E.quizStars(4, 6)).toBe(2);
    expect(E.quizStars(2, 3)).toBe(2);
    expect(E.quizStars(3, 6)).toBe(1);
    expect(E.quizStars(0, 4)).toBe(1);
    expect(E.quizStars(0, 0)).toBe(0);
    expect(E.quizStars(9, 3)).toBe(3);
  });

  test('practice stars: copying is 1; from memory 3 / 2 / 1, and a hint counts as a slip', () => {
    expect(E.practiceStars(0, 0, true)).toBe(1);
    expect(E.practiceStars(0, 0, false)).toBe(3);
    expect(E.practiceStars(1, 0, false)).toBe(2);
    expect(E.practiceStars(1, 1, false)).toBe(2);
    expect(E.practiceStars(2, 1, false)).toBe(1);
  });

  test('best keeps the highest stars and reports only what is new', () => {
    const m = {};
    expect(E.best(m, 'quake', 2)).toBe(2);
    expect(E.best(m, 'quake', 1)).toBe(0);
    expect(m.quake).toBe(2);
    expect(E.best(m, 'quake', 3)).toBe(1);
    expect(E.best(m, 'quake', 9)).toBe(0);
    expect(m.quake).toBe(3);
  });

  test('the 911 dialler, the digit games and the order game', () => {
    expect(E.dial911('')).toBe('more');
    expect(E.dial911('9')).toBe('more');
    expect(E.dial911('91')).toBe('more');
    expect(E.dial911('911')).toBe('ok');
    expect(E.dial911('912')).toBe('wrong');
    expect(E.dial911('1')).toBe('wrong');
    expect(E.dial911('9111')).toBe('wrong');
    expect(E.nextDigitOk('1450', '', '1')).toBe(true);
    expect(E.nextDigitOk('1450', '14', '5')).toBe(true);
    expect(E.nextDigitOk('1450', '14', '6')).toBe(false);
    expect(E.nextDigitOk('1450', '1450', '0')).toBe(false);
    expect(E.orderTap(0, 0)).toBe(true);
    expect(E.orderTap(1, 2)).toBe(false);
    expect(E.packCheck('water')).toBe(true);
    expect(E.packCheck('tv')).toBe(false);
    D.KIT.forEach(x => expect(E.packCheck(x.id), x.id).toBe(true));
    D.KIT_NOT.forEach(x => expect(E.packCheck(x.id), x.id).toBe(false));
  });

  test('drills: 2 stars each, at most one earthquake and one fire drill a month', () => {
    const d = E.migrate(null);
    expect(E.addDrill(d, 'quake', '2026-11-03', 1).counted).toBe(true);
    expect(E.addDrill(d, 'quake', '2026-11-20', 2).counted).toBe(false);   // same month
    expect(E.addDrill(d, 'fire', '2026-11-21', 3).counted).toBe(true);      // other kind
    expect(E.addDrill(d, 'quake', '2026-12-01', 4).counted).toBe(true);     // next month
    expect(E.addDrill(d, 'flood', '2026-12-01', 5).ok).toBe(false);
    expect(E.addDrill(d, 'fire', 'yesterday', 6).ok).toBe(false);
    expect(d.drills).toHaveLength(4);                // every drill is kept for the history
    expect(E.drillStars(d.drills)).toBe(6);
    expect(E.lastDrill(d, 'quake').d).toBe('2026-12-01');
    expect(E.lastDrill(d, 'fire').d).toBe('2026-11-21');
  });

  test('kit: a star for every 4 things found, at most 3; unknown things ignored', () => {
    expect(E.kitStars({})).toBe(0);
    expect(E.kitStars({ water: 1, food: 1, opener: 1 })).toBe(0);
    expect(E.kitStars({ water: 1, food: 1, opener: 1, radio: 1 })).toBe(1);
    expect(E.kitStars({ water: 1, food: 1, opener: 1, junk: 1 })).toBe(0);
    const all = {}; D.KIT.forEach(x => { all[x.id] = 1; });
    expect(E.kitStars(all)).toBe(3);
    expect(E.KIT_IDS).toEqual(D.KIT.map(x => x.id));
  });

  test('migrate keeps everything a kid saved and adds what is missing', () => {
    const old = { v: 1, lang: 'en', les: { quake: 2 }, extra: 'keep me', drills: [{ k: 'fire', d: '2026-10-01', t: 5 }, { k: 'x', d: '2026-10-01' }, null] };
    const d = E.migrate(JSON.parse(JSON.stringify(old)));
    expect(d.les).toEqual({ quake: 2 });
    expect(d.lang).toBe('en');
    expect(d.extra).toBe('keep me');
    expect(d.prac).toEqual({}); expect(d.kit).toEqual({});
    expect(d.drills).toEqual([{ k: 'fire', d: '2026-10-01', t: 5 }]);
    expect(E.migrate('garbage')).toMatchObject({ v: 1, lang: 'es', les: {}, prac: {}, kit: {}, drills: [] });
    expect(E.migrate([1, 2])).toMatchObject({ les: {} });
  });

  test('stars add up lessons, games, the kit and drills', () => {
    const d = E.migrate({ les: { when911: 3, quake: 2, junk: 3 }, prac: { addr: 3, call: 9 }, kit: { water: 1, food: 1, opener: 1, flashlight: 1 },
      drills: [{ k: 'quake', d: '2026-11-03' }, { k: 'quake', d: '2026-11-04' }] });
    expect(E.stars(d)).toBe(3 + 2 + 3 + 3 + 1 + 2);
    expect(E.stars({})).toBe(0);
    expect(E.stars(null)).toBe(0);
  });

  test('the multiple-choice options always hold the real answer once, and two others', () => {
    for (let seed = 1; seed < 60; seed++) {
      const rnd = E.rngFrom(seed);
      const o = E.choices('Fremont', D.CITIES, 3, rnd);
      expect(o).toHaveLength(3);
      expect(o.filter(x => x.toLowerCase() === 'fremont')).toHaveLength(1);
      expect(new Set(o.map(x => x.toLowerCase())).size).toBe(3);
      // a street that is also on the made-up list is not offered twice
      const s = E.choices('cedar lane', D.FAKE_STREETS, 3, rnd);
      expect(s.filter(x => x.toLowerCase() === 'cedar lane')).toHaveLength(1);
      const n = E.choices('Tomás', D.FAKE_NAMES, 3, rnd);
      expect(n.filter(x => x === 'Tomás')).toHaveLength(1);
    }
  });
});

test.describe('Seguro y Listo: the parent\'s home details (invented data)', () => {

  test('a full form is cleaned and kept: digits only, state upper-case, phones as 10 digits', () => {
    const r = E.setHome(INVENTED);
    expect(r.ok).toBe(true);
    expect(r.errors).toEqual([]);
    expect(r.home.address).toEqual({ number: '1450', street: 'Lighthouse Road', unit: 'Apt 2', city: 'Fremont', state: 'CA', zip: '94536' });
    expect(r.home.phones).toEqual([{ label: 'Mamá', num: '6505550142' }, { label: 'Papá', num: '4085550199' }]);
    expect(r.home.meeting).toBe('the big oak by the mailbox');
    expect(E.hasAddress(r.home)).toBe(true);
    expect(E.hasPhone(r.home)).toBe(true);
    expect(E.addressLine(r.home)).toBe('1450 Lighthouse Road, Apt 2, Fremont, CA 94536');
    expect(E.formatPhone(r.home.phones[0].num)).toBe('(650) 555-0142');
    expect(E.spaced('1450')).toBe('1 4 5 0');
    // round trip through storage
    expect(E.migrateHome(JSON.parse(JSON.stringify(r.home)))).toEqual(r.home);
  });

  test('nothing set is a valid choice, and the games then ask for a parent', () => {
    const r = E.setHome({});
    expect(r.ok).toBe(true);
    expect(E.hasAddress(r.home)).toBe(false);
    expect(E.hasPhone(r.home)).toBe(false);
    expect(E.addressLine(r.home)).toBe('');
    expect(E.migrateHome(null)).toEqual(E.emptyHome());
  });

  test('mistakes are caught: bad number, zip, state, half an address, a short phone', () => {
    const bad = E.setHome({
      address: { number: '12B', street: 'Cedar Lane', city: '', state: 'Cal', zip: '9453' },
      phones: [{ label: 'Mamá', num: '555-0142' }, { label: 'Papá', num: '(123) 555-0199' }]
    });
    expect(bad.ok).toBe(false);
    expect(bad.errors.sort()).toEqual(['address', 'number', 'phone0', 'phone1', 'state', 'zip']);
    // an empty second phone is fine
    const one = E.setHome({ phones: [{ label: 'Mamá', num: '650 555 0142' }, { label: '', num: '' }] });
    expect(one.ok).toBe(true);
    expect(one.home.phones).toHaveLength(1);
  });

  test('stored text is plain and short: no markup, no control characters, fields capped', () => {
    const h = E.migrateHome({
      address: { number: '12<34', street: '<img src=x onerror=alert(1)>Elm\u0007 Street', city: 'X'.repeat(200), state: 'c1a', zip: '9a4536' },
      phones: [{ label: '<b>Mamá</b>', num: '6505550142' }, { label: 'B', num: '4085550199' }, { label: 'C', num: '4085550100' }, { label: 'D', num: '12' }],
      meeting: 'tree\n\n<script>', hideBody: 'yes'
    });
    expect(allStrings(h).join(' ')).not.toMatch(/[<>\u0000-\u001f]/);
    expect(h.address.number).toBe('1234');
    expect(h.address.city.length).toBe(E.LIMITS.city);
    expect(h.address.state).toBe('CA');
    expect(h.address.zip).toBe('94536');
    expect(h.phones).toHaveLength(E.MAX_PHONES);
    expect(h.hideBody).toBe(false);                   // only a real true hides the card
    expect(E.migrateHome({ hideBody: true }).hideBody).toBe(true);
  });

  test('phone numbers: US 10 digits, a leading 1 dropped, impossible numbers refused', () => {
    expect(E.cleanPhone('(650) 555-0142')).toBe('6505550142');
    expect(E.cleanPhone('+1 650 555 0142')).toBe('6505550142');
    expect(E.cleanPhone('650.555.0142')).toBe('6505550142');
    expect(E.cleanPhone('555-0142')).toBe('');
    expect(E.cleanPhone('050 555 0142')).toBe('');     // area codes do not start with 0 or 1
    expect(E.cleanPhone('650 055 0142')).toBe('');
    expect(E.cleanPhone('911')).toBe('');
    expect(E.formatPhone('123')).toBe('123');
  });

  test('the home details are household data that sync to every device; the kid\'s progress syncs per kid', () => {
    const sync = read('js/sync.js');
    const household = sync.slice(sync.indexOf('var HOUSEHOLD_KEYS'), sync.indexOf('var HOUSEHOLD_KID'));
    expect(household).toContain("'zs_safety_home':");
    const keyMap = sync.slice(sync.indexOf('var KEY_MAP'), sync.indexOf('// Household-shared'));
    expect(keyMap).toContain("'zs_seguro_': 'seguro'");
    expect(E.HOME_KEY).toBe('zs_safety_home');
    // the household key does not start with the per-kid prefix (it would be read as a kid)
    expect(E.HOME_KEY.indexOf(E.PREFIX)).toBe(-1);
  });

  test('nothing personal ships with the app: the practice names and places are invented', () => {
    expect(D.PRETEND_HOME.street).toBe('Practice Street');
    // no app file holds anything shaped like a phone number or a street address of its own
    for (const f of ['js/seguro.js', 'js/seguro-data.js', 'js/seguro-engine.js', 'seguro.html']) {
      expect(read(f), f).not.toMatch(/\(?\b[2-9]\d{2}\)?[ .-]\d{3}[ .-]\d{4}\b/);
    }
  });
});

test.describe('Seguro y Listo: the star rule in auth.js', () => {

  test('getAppStars("seguro") agrees with SeguroEngine.stars', async ({ page }) => {
    await page.route(/tail57521e\.ts\.net/, r => r.abort());
    await page.addInitScript(() => {
      const p = { name: 'Test', color: 'blue', age: 8, avatar: '🦊' };
      localStorage.setItem('zs_profiles', JSON.stringify([p]));
      localStorage.setItem('zs_active_user', JSON.stringify(p));
      localStorage.setItem('zs_tts', JSON.stringify({ test: { mode: 'off', enabled: false } }));
    });
    await page.goto('/seguro.html');
    await page.waitForSelector('.sg-hero');
    const out = await page.evaluate(() => {
      const res = [];
      const r = (() => { let s = 7; return () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; }; })();
      const pick = (a) => a[Math.floor(r() * a.length)];
      for (let i = 0; i < 200; i++) {
        const d = { v: 1, les: {}, prac: {}, kit: {}, drills: [] };
        ['when911', 'lost', 'rules', 'quake', 'fire', 'firstaid', 'kit', 'junk'].forEach(k => { if (r() < 0.6) d.les[k] = Math.floor(r() * 6) - 1; });
        ['addr', 'phone', 'call', 'x'].forEach(k => { if (r() < 0.6) d.prac[k] = Math.floor(r() * 5); });
        // @ts-ignore
        SeguroEngine.KIT_IDS.concat(['tv', 'nope']).forEach(k => { if (r() < 0.5) d.kit[k] = 1; });
        const n = Math.floor(r() * 8);
        for (let j = 0; j < n; j++) d.drills.push({ k: pick(['quake', 'fire', 'flood']), d: pick(['2026-10-02', '2026-10-30', '2026-11-05', '2026-12-01', 'bad']) });
        // @ts-ignore
        res.push([getAppStars('seguro', d), SeguroEngine.stars(d)]);
      }
      return res;
    });
    for (const [a, b] of out) expect(a).toBe(b);
    expect(out.some(([a]) => a > 10)).toBe(true);
  });
});
