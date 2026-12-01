// @ts-check
// Peques, the toddler corner (no browser): the saved progress and its
// stars (the same rule here and in auth.js), finishing an activity, a day
// played, the words a toddler hears in Spanish, English or both, what to
// ask for next, the pictures, and the toddler age helper (ages 4 and 5
// keep their 'beginner' tier).
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..', '..');
const D = require('../../js/peques-data.js');
const E = require('../../js/peques-engine.js');
const Art = require('../../js/peques-art.js');
const RESTRICTED = /genero|género|identidad|diversidad|inclusi[oó]n|pronombre|trans |gay|lesbiana|queer|pride|diverso|equidad|justicia social|colonialismo|opres|patriarcado|feminis|woke|diversity|equity|inclusion|gender |lgbt|transgender/i;

// auth.js in a sandbox, with a profile of a given age signed in.
function auth(age) {
  const store = {};
  const prof = { name: 'Lila', age };
  store.zs_profiles = JSON.stringify([prof]);
  store.zs_active_user = JSON.stringify(prof);
  /** @type {any} */
  const ctx = { localStorage: { getItem: k => store[k] || null, setItem: (k, v) => { store[k] = v; } }, sessionStorage: { getItem() { return null; } }, console,
    addEventListener() {}, location: { pathname: '/peques.html', search: '' }, navigator: {}, document: { addEventListener() {}, readyState: 'complete' } };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/auth.js'), 'utf8'), ctx);
  return ctx;
}

test.describe('Peques: progress and stars', () => {

  test('an activity is finished once: every animal heard, 5 colors found, counting 1 to 5…', () => {
    const d = E.normalize({});
    let fin = 0;
    for (const a of D.ANIMALS) fin += E.record(d, 'animals', a.id, '2026-12-01').finished ? 1 : 0;
    expect(fin).toBe(1);
    expect(d.done.animals).toBe('2026-12-01');
    // hearing them again does not finish it again
    expect(E.record(d, 'animals', 'cow', '2026-12-02').finished).toBe(false);
    for (let i = 0; i < 4; i++) expect(E.record(d, 'colors', null, '2026-12-01').finished).toBe(false);
    expect(E.record(d, 'colors', null, '2026-12-01').finished).toBe(true);
    for (const n of [1, 2, 3, 4]) E.record(d, 'count', n, '2026-12-01');
    expect(E.progress(d, 'count')).toBe(0.8);
    expect(E.record(d, 'count', 3, '2026-12-01').finished).toBe(false);      // 3 again is no new number
    expect(E.record(d, 'count', 5, '2026-12-01').finished).toBe(true);
    for (let i = 0; i < 19; i++) E.record(d, 'music', null, '2026-12-01');
    expect(d.done.music).toBeUndefined();
    expect(E.record(d, 'music', null, '2026-12-01').finished).toBe(true);
    for (const w of D.WORDS) E.record(d, 'words', w.id, '2026-12-01');
    expect(d.done.words).toBe('2026-12-01');
    // an unknown activity changes nothing
    expect(E.record(d, 'nope', 'x', '2026-12-01')).toEqual({ finished: false, dayStar: false });
  });

  test('a day played is 10 taps, once a day; stars are activities finished plus days, up to 30', () => {
    const d = E.normalize({});
    let dayStars = 0;
    for (let i = 0; i < 25; i++) dayStars += E.record(d, 'bubbles', null, '2026-12-01').dayStar ? 1 : 0;
    expect(dayStars).toBe(1);
    expect(E.stars(d)).toBe(1 + 1);           // a day, and bubbles finished (15 pops)
    for (let i = 0; i < 9; i++) E.record(d, 'music', null, '2026-12-02');
    expect(d.days['2026-12-02']).toBeUndefined();
    E.record(d, 'music', null, '2026-12-02');
    expect(d.days['2026-12-02']).toBe(1);
    const lots = { done: { animals: '2026-11-01', colors: '2026-11-01', junk: '2026-11-01' }, days: {} };
    for (let i = 1; i <= 40; i++) lots.days['2026-10-' + String(i).padStart(2, '0')] = 1;
    expect(E.stars(lots)).toBe(2 + 30);
    expect(E.stars(null)).toBe(0);
    expect(E.stars({ done: 'bad', days: [1, 2] })).toBe(0);
  });

  test('the star rule is the same here and in auth.js, and saved fields are kept', () => {
    const ctx = auth(3);
    const samples = [{}, { v: 1, done: { animals: 'x', music: 'y', words: 'z' }, days: { '2026-12-01': 1, '2026-12-02': 1, bad: 1 } },
      { done: { animals: 1, colors: 1, shapes: 1, count: 1, music: 1, bubbles: 1, peekaboo: 1, words: 1, extra: 1 }, days: {} }, { done: null, days: 'x' }];
    for (const s of samples) expect(ctx.getAppStars('peques', s)).toBe(E.stars(s));
    expect(E.stars(samples[2])).toBe(8);
    const kept = E.normalize({ mine: 'keep', done: { animals: 'd' } });
    expect(kept.mine).toBe('keep');
    expect(kept.done.animals).toBe('d');
  });
});

test.describe('Peques: what a toddler hears', () => {

  test('Spanish, English, or both (Spanish first, then English)', () => {
    const p = E.sayAnimal('cow');
    expect(p).toEqual(['La vaca dice muuu.', 'The cow says moo.']);
    expect(E.lines(p, 'es')).toEqual([{ text: p[0], lang: 'es' }]);
    expect(E.lines(p, 'en')).toEqual([{ text: p[1], lang: 'en' }]);
    expect(E.lines(p, 'both').map(l => l.lang)).toEqual(['es', 'en']);
    expect(E.lines(['Sol', 'Sol'], 'both')).toHaveLength(1);
    expect(E.lines(['', ''], 'es')).toEqual([]);
  });

  test('counting says the right number word, and "una manzana" / "un patito"', () => {
    expect(E.sayNumber(3)).toEqual(['tres', 'three']);
    expect(E.sayTotal(1, 'apple')).toEqual(['¡Una manzana!', 'One apple!']);
    expect(E.sayTotal(1, 'duck')).toEqual(['¡Un patito!', 'One duckling!']);
    expect(E.sayTotal(4, 'flower')).toEqual(['¡Cuatro flores!', 'Four flowers!']);
    expect(E.sayTotal(5, 'ball')).toEqual(['¡Cinco pelotas!', 'Five balls!']);
  });

  test('questions and names for every color, shape, animal, word and key', () => {
    for (const c of D.COLORS) { expect(E.askColor(c.id)[0]).toMatch(/^¿Dónde está el /); expect(E.sayColor(c.id)[1]).toBeTruthy(); }
    for (const s of D.SHAPES) { expect(E.askShape(s.id)[0]).toMatch(/^¿Dónde está (el|la) /); expect(E.askShape(s.id)[1]).toMatch(/^Where is the /); }
    for (const a of D.ANIMALS) { expect(E.sayFound(a.id)[0]).toMatch(/^¡Aquí está (el|la) /); expect(a.s).toHaveLength(2); }
    for (const w of D.WORDS) expect(E.sayWord(w.id)[0]).toMatch(/^(El|La) /);
    for (const k of D.KEYS) expect(E.sayKey(k.m)[1]).toMatch(/^[A-G]$/);
  });

  test('a question is never asked twice in a row; counting goes 1 to 5 first', () => {
    const r = E.rng(42);
    let prev = null;
    for (let i = 0; i < 200; i++) { const n = E.nextAsk(r, D.COLORS.map(c => c.id), prev); expect(n).not.toBe(prev); prev = n; }
    let q = null;
    const firsts = [];
    for (let i = 0; i < 12; i++) { const nq = E.nextCount(r, q, i); if (i < 5) firsts.push(nq.n); else expect(nq.n).not.toBe(q.n); expect(nq.thing).not.toBe(q && q.thing); q = nq; }
    expect(firsts).toEqual([1, 2, 3, 4, 5]);
    const hide = E.hideAnimals(r, []);
    expect(new Set(hide).size).toBe(3);
    const next = E.hideAnimals(r, hide);
    expect(next.filter(id => hide.includes(id))).toEqual([]);
  });
});

test.describe('Peques: pictures, sounds and content', () => {

  test('every activity, animal, shape, thing and color has a hand-built picture', () => {
    for (const a of D.ACTIVITIES) { expect(Art.activity(a.id, 100)).toContain('<svg'); expect(Art.activity(a.id, 100).length).toBeGreaterThan(400); expect(a.t[0] && a.t[1] && a.say[0] && a.say[1]).toBeTruthy(); }
    for (const a of D.ANIMALS) { expect(Art.animal(a.id, 100)).toMatch(/aria-label="/); expect(Art.animal(a.id, 100, { open: true })).not.toBe(Art.animal(a.id, 100)); }
    for (const s of D.SHAPES) expect(Art.shape(s.id, '#f00', '#a00', 100)).toMatch(/<(circle|rect|path) /);
    for (const t of D.WORDS.concat(D.COUNT_THINGS)) expect(Art.thing(t.id, 100).length, t.id).toBeGreaterThan(300);
    for (const c of D.COLORS) expect(Art.balloon(c.hex, c.dark, 100)).toContain(c.dark);
    expect(Art.bush(100)).toContain('<circle');
    expect(Art.bubble(100, 200)).toContain('radialGradient');
  });

  test('every animal has its own synthesised voice (no audio files)', () => {
    const src = fs.readFileSync(path.join(ROOT, 'js/peques-audio.js'), 'utf8');
    for (const a of D.ANIMALS) expect(src, a.sound).toMatch(new RegExp('\\b' + a.sound + ': function'));
    expect(src).not.toMatch(/\.(mp3|wav|ogg|m4a)\b|fetch\(|XMLHttpRequest/);
  });

  test('no restricted words, no emoji as the pictures, no outside links', () => {
    for (const f of ['peques-data.js', 'peques-engine.js', 'peques-art.js', 'peques-audio.js', 'peques.js']) {
      const s = fs.readFileSync(path.join(ROOT, 'js', f), 'utf8');
      expect(RESTRICTED.test(s), f).toBe(false);
      expect(/https?:\/\//.test(s.replace(/http:\/\/www\.w3\.org\/2000\/svg/g, '')), f + ' has a URL').toBe(false);
    }
    expect(RESTRICTED.test(fs.readFileSync(path.join(ROOT, 'peques.html'), 'utf8'))).toBe(false);
    // the art module draws pictures, it does not print emoji
    expect(/\p{Extended_Pictographic}/u.test(fs.readFileSync(path.join(ROOT, 'js/peques-art.js'), 'utf8'))).toBe(false);
  });
});

test.describe('The toddler age', () => {

  test('2 and 3 are toddlers; every app still gets "beginner" up to 5, and the rest is unchanged', () => {
    const want = { 2: 'beginner', 3: 'beginner', 4: 'beginner', 5: 'beginner', 6: 'intermediate', 8: 'intermediate', 9: 'advanced', 12: 'expert' };
    for (const [age, tier] of Object.entries(want)) {
      const ctx = auth(+age);
      expect(ctx.getAgeTier(), 'age ' + age).toBe(tier);
      expect(ctx.getAgeTier(+age)).toBe(tier);
      expect(ctx.isToddler(), 'toddler ' + age).toBe(+age <= 3);
      expect(ctx.getAgeStage()).toBe(+age <= 3 ? 'toddler' : tier);
    }
    const noAge = auth(undefined);
    expect(noAge.isToddler()).toBe(false);
    expect(noAge.getAgeTier()).toBe('intermediate');
    expect(noAge.isToddler(0)).toBe(false);
    // the profile form can now say 2 and 3
    expect(noAge.AGE_OPTIONS.slice(0, 3).map(o => o.age)).toEqual([2, 3, 4]);
  });
});
