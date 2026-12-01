// @ts-check
// Memoriza, part 1 (no browser): the texts, the cloze, first letters,
// the spaced-repetition schedule, the star rule (the same as auth.js),
// the Repaso del día items (through the real js/review.js) and the
// parent's own texts.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..', '..');
const D = require('../../js/memoriza-data.js');
const E = require('../../js/memoriza-engine.js');
const Art = require('../../js/memoriza-art.js');

const RESTRICTED = /genero|género|identidad|diversidad|inclusi[oó]n|pronombre|trans |gay|lesbiana|queer|pride|diverso|equidad|justicia social|colonialismo|opres|patriarcado|feminis|woke|diversity|equity|inclusion|gender |lgbt|transgender/i;

/** Runs plain browser scripts in a sandbox and returns it. */
function sandbox(files, store) {
  const ls = store || {};
  /** @type {any} */
  const ctx = {
    localStorage: { getItem: k => (k in ls ? ls[k] : null), setItem: (k, v) => { ls[k] = String(v); }, removeItem: k => { delete ls[k]; } },
    sessionStorage: { getItem() { return null; }, setItem() {} }, console,
    addEventListener() {}, location: { pathname: '/memoriza.html', search: '' }, navigator: {},
    document: { addEventListener() {}, readyState: 'complete' }
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  for (const f of files) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx);
  ctx.__ls = ls;
  return ctx;
}
const atlas = (() => { const c = sandbox(['js/world-atlas-data.js']); return vm.runInContext('WORLD_ATLAS_DATA', c); })();
const ALL = E.catalog({ custom: [] }, atlas);
const TEXTS = [].concat(D.PRAYERS, D.POEMS, D.VERSES);

test.describe('Memoriza texts', () => {

  test('every text has an id, a language, a tier and lines; ids are unique', () => {
    const ids = new Set();
    for (const x of TEXTS) {
      expect(ids.has(x.id), x.id).toBe(false);
      ids.add(x.id);
      expect(['es', 'en']).toContain(x.lang);
      expect(x.tier).toBeGreaterThanOrEqual(0);
      expect(x.tier).toBeLessThanOrEqual(3);
      expect((x.title || x.ref).length).toBeGreaterThan(1);
      expect(E.linesOf(x.text).length, x.id).toBeGreaterThan(0);
      expect(x.text, x.id).not.toMatch(/\n\n\n|^\s|\s$|[ \t]\n/);
    }
  });

  test('a paired text exists in both languages', () => {
    const pairs = {};
    for (const x of TEXTS) if (x.pair) (pairs[x.pair] = pairs[x.pair] || []).push(x.lang);
    for (const k of Object.keys(pairs)) expect(pairs[k].sort(), k).toEqual(['en', 'es']);
  });

  test('poems: a named author and a year before 1929 (public domain)', () => {
    for (const p of D.POEMS) {
      expect(p.by, p.id).toBeTruthy();
      if (p.era) { expect(p.year, p.id).toBeUndefined(); continue; }   // undated (Santa Teresa, 16th century)
      expect(p.year, p.id).toBeGreaterThan(1500);
      expect(p.year, p.id).toBeLessThan(1929);
    }
  });

  test('verses: only Douay-Rheims (English) and Reina-Valera 1909 (Spanish), with a reference', () => {
    for (const v of D.VERSES) {
      expect(v.src, v.id).toBe(v.lang === 'en' ? 'dr' : 'rv');
      expect(v.ref, v.id).toMatch(/\d+:\d+/);
    }
    // Reina-Valera spelling brought up to date: no lone á, ó or é.
    for (const v of D.VERSES.filter(v => v.lang === 'es')) expect(v.text, v.id).not.toMatch(/(^|[\s,;:])[áóé](?=[\s,;:.]|$)/m);
    // Douay-Rheims Psalm numbers are the Vulgate's: the other number is shown too.
    for (const v of D.VERSES.filter(v => v.lang === 'en' && /^Psalm/.test(v.ref))) expect(v.ref).toMatch(/\(\d+:\d+\)/);
  });

  test('the Spanish prayers are word for word the ones in Fe Explorador', () => {
    const fe = sandbox(['js/fe-explorador.js']);
    const get = id => vm.runInContext('FeManager.getPrayer(' + JSON.stringify(id) + ')', fe);
    const map = { 'pr-cruz-es': 'senalcruz', 'pr-padre-es': 'padrenuestro', 'pr-ave-es': 'avemaria', 'pr-gloria-es': 'gloria',
      'pr-angel-es': 'angelguarda', 'pr-mesa-es': 'bendicionmesa', 'pr-salve-es': 'salve', 'pr-credo-es': 'credo' };
    for (const x of D.PRAYERS.filter(p => p.lang === 'es')) {
      expect(map[x.id], x.id + ' has a Fe Explorador twin').toBeTruthy();
      expect(x.text.split('\n'), x.id).toEqual(Array.from(get(map[x.id]).lines));
    }
  });

  test('no restricted words anywhere in the content', () => {
    for (const f of ['js/memoriza-data.js', 'js/memoriza.js', 'js/memoriza-engine.js']) {
      expect(fs.readFileSync(path.join(ROOT, f), 'utf8'), f).not.toMatch(RESTRICTED);
    }
  });

  test('every text survives tokenizing: the words put back give the same line', () => {
    for (const it of ALL) {
      for (const l of ['es', 'en']) {
        for (const ln of it.lines(l)) {
          expect(ln.toks.map(t => t.pre + t.w + t.post).join(''), it.id).toBe(ln.text);
          expect(ln.toks.length).toBeGreaterThan(0);
        }
      }
    }
  });
});

test.describe('Memoriza catalog', () => {

  test('times tables 2 to 12, ten facts each, the product is the answer', () => {
    const tt = ALL.filter(i => i.pack === 'tables');
    expect(tt.map(i => i.num)).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    for (const it of tt) {
      const ls = it.lines('es');
      expect(ls.length).toBe(10);
      ls.forEach((ln, k) => {
        expect(ln.text).toBe(it.num + ' × ' + (k + 1) + ' = ' + it.num * (k + 1));
        expect(ln.toks[ln.ans].w).toBe(String(it.num * (k + 1)));
      });
      expect(it.lines('en')[2].say).toBe(it.num + ' times 3 is ' + it.num * 3);
      expect(it.lines('es')[2].say).toBe(it.num + ' por 3, ' + it.num * 3);
    }
  });

  test('capitals: every country of the World Atlas once, at most 8 to an item, the capital is the answer', () => {
    const caps = ALL.filter(i => i.pack === 'capitals');
    const seen = {};
    for (const it of caps) {
      const ls = it.lines('en');
      expect(ls.length).toBeGreaterThan(1);
      expect(ls.length).toBeLessThanOrEqual(8);
      for (const ln of ls) {
        expect(seen[ln.country], ln.country).toBeUndefined();
        seen[ln.country] = 1;
        const c = atlas.find(x => x.iso2 === ln.country);
        expect(ln.toks[ln.ans].w).toBe(c.capital);
        const es = it.lines('es')[ls.indexOf(ln)];
        expect(es.toks[es.ans].w).toBe(c.capitalEs || c.capital);
      }
    }
    expect(Object.keys(seen).length).toBe(atlas.filter(c => c.capital).length);
    expect(E.capitalItems(null)).toEqual([]);
  });

  test('a kid sees their language; both languages see both', () => {
    const en = E.forLang(ALL, 'en'), es = E.forLang(ALL, 'es'), both = E.forLang(ALL, 'both');
    expect(en.every(i => !i.lang || i.lang === 'en')).toBe(true);
    expect(es.every(i => !i.lang || i.lang === 'es')).toBe(true);
    expect(both.length).toBe(ALL.length);
    expect(en.some(i => i.id === 'pr-padre-en')).toBe(true);
    expect(es.some(i => i.id === 'pr-padre-es')).toBe(true);
  });
});

test.describe('Memoriza cloze and first letters', () => {
  const padre = ALL.find(i => i.id === 'pr-padre-es').lines();
  const seven = ALL.find(i => i.id === 'tt-7').lines('es');

  test('the same seed hides the same words; another seed hides others', () => {
    expect(E.clozePick(padre, 2, 42)).toEqual(E.clozePick(padre, 2, 42));
    const runs = new Set([1, 2, 3, 4, 5, 6].map(s => JSON.stringify(E.clozePick(padre, 2, s))));
    expect(runs.size).toBeGreaterThan(1);
  });

  test('more blanks at each level; every line with a key word gets one; only key words are hidden', () => {
    for (const seed of [3, 17, 99, 1234]) {
      const n = [1, 2, 3].map(l => E.clozePick(padre, l, seed).length);
      expect(n[0]).toBeLessThan(n[1]);
      expect(n[1]).toBeLessThan(n[2]);
      const all = E.clozePick(padre, 3, seed);
      expect(all.length).toBe(padre.reduce((s, ln) => s + ln.toks.filter(E.keyWord).length, 0));
      for (const lv of [1, 2, 3]) {
        const picks = E.clozePick(padre, lv, seed);
        padre.forEach((ln, li) => { if (ln.toks.some(E.keyWord)) expect(picks.some(p => p.li === li), 'line ' + li).toBe(true); });
        for (const p of picks) expect(E.keyWord(padre[p.li].toks[p.ti])).toBe(true);
        // reading order
        const order = picks.map(p => p.li * 100 + p.ti);
        expect(order).toEqual(order.slice().sort((a, b) => a - b));
      }
    }
  });

  test('the youngest get one blank per line', () => {
    const picks = E.clozePick(padre, 3, 7, 1);
    expect(picks.length).toBe(padre.length);
  });

  test('tables and capitals hide exactly the answer', () => {
    expect(E.clozePick(seven, 1, 5)).toEqual(seven.map((ln, li) => ({ li, ti: ln.ans })));
  });

  test('choices: the right word once, the others different words of the same text', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      for (const p of E.clozePick(padre, 2, seed)) {
        const right = padre[p.li].toks[p.ti].w;
        const ch = E.choicesFor(padre, p.li, p.ti, 4, seed);
        expect(ch.length).toBe(4);
        expect(ch.filter(w => E.wordMatches(w, right)).length).toBe(1);
        expect(new Set(ch.map(E.norm)).size).toBe(4);
        const words = new Set(padre.flatMap(ln => ln.toks.map(t => t.w)));
        for (const w of ch) expect(words.has(w)).toBe(true);
      }
    }
  });

  test('number choices are nearby positive numbers', () => {
    const li = 7, ch = E.choicesFor(seven, li, seven[li].ans, 4, 9);   // 7 × 8 = 56
    expect(ch).toContain('56');
    expect(new Set(ch).size).toBe(4);
    for (const c of ch) { expect(+c).toBeGreaterThan(0); expect(Math.abs(+c - 56)).toBeLessThanOrEqual(14); }
  });

  test('first letters and matching ignore accents and case', () => {
    expect(E.initial('Padre')).toBe('P____');
    expect(E.initial('Buenos Aires')).toBe('B_____ A____');
    expect(E.initial('sleepy-head')).toBe('s_____-h___');
    expect(E.initial('56')).toBe('5_');
    expect(E.letterMatches('a', 'Ángel')).toBe(true);
    expect(E.letterMatches('A', 'árbol')).toBe(true);
    expect(E.letterMatches('n', 'ñandú')).toBe(true);
    expect(E.letterMatches('b', 'Ángel')).toBe(false);
    expect(E.wordMatches('LIBRANOS', 'líbranos')).toBe(true);
    expect(E.wordMatches('cielo', 'cielos')).toBe(false);
  });
});

test.describe('Memoriza spaced repetition', () => {
  const DAY = 20000;

  test('steps 1 to 3 do not learn it; step 4 puts it in box 1, due tomorrow', () => {
    const d = E.migrate({});
    for (const s of [1, 2, 3]) expect(E.stepDone(d, 'x', s, DAY)).toBe(false);
    expect(d.it.x).toMatchObject({ st: 3, box: 0 });
    expect(E.status(d.it.x, DAY)).toBe('learning');
    expect(E.stepDone(d, 'x', 4, DAY)).toBe(true);
    expect(d.it.x).toMatchObject({ st: 4, box: 1, due: DAY + 1 });
    expect(E.stepDone(d, 'x', 4, DAY + 3)).toBe(false);          // already learned: no reset
    expect(d.it.x.box).toBe(1);
  });

  test('a good recital when due moves up a box: 1, 2, 4, 8, 16, then 32 days and it stays there', () => {
    const d = E.migrate({});
    E.stepDone(d, 'x', 4, DAY);
    let day = DAY + 1;
    const gaps = [];
    for (let i = 0; i < 7; i++) {
      const r = E.review(d, 'x', true, day);
      expect(r.early).toBe(false);
      gaps.push(d.it.x.due - day);
      day = d.it.x.due;
    }
    expect(gaps).toEqual([2, 4, 8, 16, 32, 32, 32]);
    expect(d.it.x.box).toBe(6);
    expect(d.it.x.ok).toBe(7);
  });

  test('saying it early changes nothing; a poor recital goes back to box 1, due tomorrow', () => {
    const d = E.migrate({ it: { x: { st: 4, box: 3, due: DAY + 4 } } });
    expect(E.review(d, 'x', true, DAY)).toEqual({ was: 3, now: 3, early: true });
    expect(d.it.x).toMatchObject({ box: 3, due: DAY + 4 });
    expect(E.review(d, 'x', false, DAY + 2)).toEqual({ was: 3, now: 1, early: false });
    expect(d.it.x).toMatchObject({ box: 1, due: DAY + 3, miss: 1 });
    expect(E.review(d, 'new', true, DAY)).toEqual({ was: 0, now: 0, early: false });   // not learned yet
  });

  test('due items: the longest waiting first, then the lowest box', () => {
    const d = E.migrate({ it: {
      a: { box: 2, due: DAY - 1 }, b: { box: 1, due: DAY - 3 }, c: { box: 4, due: DAY + 1 },
      e: { box: 1, due: DAY - 1 }, f: { st: 2, box: 0 } } });
    expect(E.dueIds(d, DAY)).toEqual(['b', 'e', 'a']);
    expect(E.dueIds(d, DAY, ['a', 'c'])).toEqual(['a']);
    expect(E.isDue(d.it.c, DAY + 1)).toBe(true);
    expect(E.status(d.it.c, DAY)).toBe('strong');
    expect(E.status(d.it.a, DAY)).toBe('due');
    expect(E.status(undefined, DAY)).toBe('new');
  });

  test('a parent hearing it gives the seal, and counts as learned', () => {
    const d = E.migrate({});
    E.verify(d, 'x', DAY, '2026-12-01');
    expect(d.it.x).toMatchObject({ ver: '2026-12-01', st: 4, box: 1, due: DAY + 1 });
    const d2 = E.migrate({ it: { y: { st: 4, box: 5, due: DAY + 9 } } });
    E.verify(d2, 'y', DAY, '2026-12-01');
    expect(d2.it.y).toMatchObject({ box: 5, due: DAY + 9, ver: '2026-12-01' });   // the schedule stays
  });

  test('migrate keeps everything it does not know and fixes junk', () => {
    const d = E.migrate({ it: { a: { st: 9, box: 99, extra: 1 }, b: 'junk', c: [] }, custom: 'no', future: { x: 1 }, lf: 'en' });
    expect(d.it.a).toMatchObject({ st: 4, box: 6, extra: 1 });
    expect(d.it.b).toEqual({ st: 0, box: 0 });
    expect(d.custom).toEqual([]);
    expect(d.future).toEqual({ x: 1 });
    expect(d.lf).toBe('en');
    expect(E.migrate(null)).toEqual({ v: 1, it: {}, custom: [] });
  });

  test('day numbers follow the local calendar across the DST change', () => {
    expect(E.dayNum(new Date(2026, 10, 2, 0, 30)) - E.dayNum(new Date(2026, 10, 1, 23, 30))).toBe(1);
    expect(E.dayNum(new Date(2026, 2, 9, 0, 10)) - E.dayNum(new Date(2026, 2, 8, 23, 50))).toBe(1);
    expect(E.dateKey(new Date(2026, 0, 5))).toBe('2026-01-05');
  });
});

test.describe('Memoriza stars', () => {

  test('per text: learned 1, kept to box 4 another, the parent seal another', () => {
    expect(E.itemStars({ st: 3, box: 0 })).toBe(0);
    expect(E.itemStars({ box: 1 })).toBe(1);
    expect(E.itemStars({ box: 4 })).toBe(2);
    expect(E.itemStars({ box: 6, ver: '2026-12-01' })).toBe(3);
    expect(E.itemStars({ box: 0, ver: '2026-12-01' })).toBe(1);
    expect(E.itemStars('junk')).toBe(0);
  });

  test('the star rule is the same here and in auth.js', () => {
    const ctx = sandbox(['js/auth.js']);
    const samples = [
      {}, { it: {} }, { it: 'junk' },
      { it: { a: { box: 1 }, b: { box: 4, ver: '2026-11-30' }, c: { st: 2 }, d: null, e: { box: 6 } } },
      { it: Object.fromEntries(Array.from({ length: 50 }, (_, i) => ['x' + i, { box: i % 7, ver: i % 3 ? '' : '2026-12-01' }])) }
    ];
    for (const s of samples) expect(ctx.getAppStars('memoriza', s)).toBe(E.stars(s));
    expect(E.stars(samples[3])).toBe(1 + 3 + 0 + 2);
  });
});

test.describe('Memoriza and Repaso del día', () => {
  const item = ALL.find(i => i.id === 'pr-padre-es');
  const lines = item.lines();

  test('a missed word becomes a Repaso item the real review.js accepts, with the word among four choices', () => {
    const ctx = sandbox(['js/review.js']);
    const ti = 0, li = 1;                                   // «santificado» sea tu Nombre;
    const r = E.reviewItem(item, 'es', lines, li, ti, 11);
    expect(r).toMatchObject({ app: 'memoriza', id: 'memoriza:pr-padre-es.es.1', answer: 'santificado' });
    expect(r.prompt).toBe('Padre Nuestro: «____ sea tu Nombre;»');
    const added = ctx.Review.add('Test', r);
    expect(added.id).toBe(r.id);
    expect(added.app).toBe('memoriza');
    expect(added.choices).toContain('santificado');
    expect(added.choices.length).toBe(4);
    expect(added.box).toBe(1);
    // the same line missed again: the same item, back in box 1
    ctx.Review.add('Test', E.reviewItem(item, 'es', lines, li, 2, 12));
    expect(ctx.Review.all('Test').length).toBe(1);
    expect(ctx.Review.get('Test', r.id).misses).toBe(2);
    expect(JSON.parse(ctx.__ls.zs_review_test).items[r.id].prompt).toContain('Padre Nuestro');
    expect(ctx.Review.drop('Test', r.id)).toBe(true);
  });

  test('tables and capitals ask for the answer of the line', () => {
    const t = ALL.find(i => i.id === 'tt-8'), ls = t.lines('en');
    const r = E.reviewItem(t, 'en', ls, 6, E.lineKeyToken(ls[6]), 3);
    expect(r.prompt).toBe('8 times table: «8 × 7 = ____»');
    expect(r.answer).toBe('56');
    const c = ALL.find(i => i.id === 'cap-sa'), cl = c.lines('es');
    const rc = E.reviewItem(c, 'es', cl, 3, E.lineKeyToken(cl[3]), 3);
    expect(rc.prompt).toBe('Sudamérica 1: «Chile — ____»');
    expect(rc.answer).toBe('Santiago');
    expect(rc.choices).toContain('Santiago');
  });

  test('a whole missed line asks about its longest word', () => {
    expect(lines[9].toks[E.lineKeyToken(lines[9])].w).toBe('tentación');
  });
});

test.describe('Memoriza parent texts', () => {

  test('cleaned: plain text, single stanza gaps, bounded, an id that starts with cu-', () => {
    const c = E.cleanCustom({ id: 'abc', title: '  Mi   poema \u0007', by: 'Colegio', lang: 'fr', text: 'Línea uno\r\n\r\n\r\n\tLínea   dos\n\n', added: 'nope' });
    expect(c).toEqual({ id: 'cu-abc', title: 'Mi poema', by: 'Colegio', lang: 'es', text: 'Línea uno\n\nLínea dos', added: '' });
    expect(E.cleanCustom({ title: 'x', text: '   ' })).toBe(null);
    expect(E.cleanCustom({ title: '', text: 'hola' })).toBe(null);
    expect(E.cleanCustom('junk')).toBe(null);
    const long = E.cleanCustom({ title: 'L', text: Array.from({ length: 200 }, (_, i) => 'verso ' + i).join('\n') });
    expect(E.linesOf(long.text).length).toBe(E.LIM.lines);
    expect(E.cleanCustom({ title: 'T'.repeat(500), text: 'a' }).title.length).toBe(E.LIM.title);
    expect(E.cleanCustom({ title: '<b>x</b>', text: '<script>1</script>' }).text).toBe('<script>1</script>');  // kept as text, shown as text
  });

  test('a parent text joins the catalog in its own pack', () => {
    const cat = E.catalog({ custom: [{ id: 'cu-1', title: 'Discurso', lang: 'en', text: 'Four score\nand seven' }, 'junk'] }, atlas);
    const mine = cat.filter(i => i.pack === 'custom');
    expect(mine.length).toBe(1);
    expect(mine[0]).toMatchObject({ id: 'cu-1', lang: 'en', custom: true, title: 'Discurso' });
    expect(mine[0].lines().map(l => l.text)).toEqual(['Four score', 'and seven']);
  });
});

test.describe('Memoriza art', () => {
  test('drawings are SVG with unique gradient ids and no script', () => {
    const all = [Art.hero(), Art.hero(), Art.seal(), Art.recital(), Art.boxes([1, 2, 0, 0, 3, 1]), Art.star(true), Art.star(false)]
      .concat(['prayers', 'poems', 'bible', 'tables', 'capitals', 'custom'].map(Art.pack))
      .concat([1, 2, 3, 4].map(Art.step)).concat(['play', 'lock', 'check', 'eye', 'keys', 'mic', 'trash'].map(Art.icon));
    const ids = [];
    for (const s of all) {
      expect(s).toMatch(/^<svg[\s\S]*<\/svg>$/);
      expect(s).not.toMatch(/<script|on\w+=/i);
      for (const m of s.matchAll(/ id="([^"]+)"/g)) ids.push(m[1]);
    }
    expect(new Set(ids).size).toBe(ids.length);
  });
});
