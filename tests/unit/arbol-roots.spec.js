// @ts-check
// A kid's ancestors for other apps (js/arbol-roots.js), and the "My ancestors" lane
// packing of Línea del Tiempo (LineaEngine.packLives).
// FICTIONAL families only (tests/helpers/gedcom-samples.js); no real tree is ever used here.
const { test, expect } = require('@playwright/test');
const G = require('../../js/gedcom.js');
const S = require('../../js/arbol-store.js');
const R = require('../../js/arbol-roots.js');
const LE = require('../../js/linea-engine.js');
const H = require('../helpers/gedcom-samples.js');

const NOW = 2026;
const sample = (cfg = {}) => { const st = S.merge(null, G.parse(H.sample()), {}).store; st.cfg = Object.assign({ map: { lucia: 'I24' }, notes: 0, living: 0 }, cfg); return st; };
const ancestry = (gens, o) => { const st = S.merge(null, G.parse(H.ancestry(gens, o)), {}).store; st.cfg.map = { lucia: 'I1' }; return st; };

test.describe('ArbolRoots.extract: the kid’s ancestors', () => {
  test('nothing without a tree, for a kid who is not linked, or linked to someone no longer in the tree', () => {
    expect(R.extract(null, 'lucia')).toBeNull();
    expect(R.extract(S.empty(), 'lucia')).toBeNull();
    expect(R.extract(sample(), 'mateo')).toBeNull();
    expect(R.extract(sample({ map: { lucia: 'NOPE' } }), 'lucia')).toBeNull();
    const st = sample(); st.P.I24.gone = 1;
    expect(R.extract(st, 'lucia')).toBeNull();
  });

  test('parents, grandparents and further up, each once, with their generation and side', () => {
    const r = R.extract(sample(), 'lucia', { nowYear: NOW });
    expect(r.me).toBe('I24');
    expect(r.by).toBe(2016);
    const g = Object.fromEntries(r.list.map(x => [x.id, x.g]));
    expect(g).toMatchObject({ I15: 1, I16: 1, I11: 2, I12: 2, I13: 2, I14: 2, I5: 3, I6: 3, I1: 4, I30: 5 });
    expect(Object.keys(g)).not.toContain('I24');
    expect(Object.keys(g)).not.toContain('I21');      // an uncle is not an ancestor
    expect(Object.keys(g)).not.toContain('I19');      // nor a grandfather's first wife
    expect(r.list.find(x => x.id === 'I1').side).toBe('p');
    expect(r.list.find(x => x.id === 'I8').side).toBe('m');
    expect(r.gens).toBe(5);
    expect(r.n).toBe(r.list.length);
    // nearest generations first, oldest birth first within one
    for (let i = 1; i < r.list.length; i++) {
      const a = r.list[i - 1], b = r.list[i];
      expect(a.g < b.g || (a.g === b.g && a.by <= b.by)).toBe(true);
    }
  });

  test('a living grandparent is a first name, a birth year and a country, with no map point', () => {
    const r = R.extract(sample(), 'lucia', { nowYear: NOW });
    const marta = r.list.find(x => x.id === 'I12');
    expect(marta).toMatchObject({ first: 'Marta', name: 'Marta', by: 1941, dy: null, lv: 1, place: 'Argentina', ll: null, bq: 'yr' });
    expect(JSON.stringify(marta)).not.toContain('Soto');
    // a parent can opt in to full names
    const open = R.extract(sample({ living: 1 }), 'lucia', { nowYear: NOW }).list.find(x => x.id === 'I12');
    expect(open.name).toBe('Marta Soto');
    expect(open.place).toBe('Mendoza, Argentina');
    // someone who died is shown in full
    const ernesto = r.list.find(x => x.id === 'I5');
    expect(ernesto).toMatchObject({ name: 'Ernesto Ejemplo', by: 1908, bq: 'ex', dy: 1979, dq: 'yr', lv: 0, place: 'Valparaíso, Chile' });
  });

  test('map points are [lon, lat], only from the tree, and never for the living', () => {
    const st = ancestry(6, { noCoords: 0 });
    const r = R.extract(st, 'lucia', { nowYear: NOW });
    const withLL = r.list.filter(x => x.ll);
    expect(withLL.length).toBeGreaterThan(30);
    for (const x of withLL) {
      const town = H.TOWNS.find(t => x.place === t[0]);
      expect(town, x.place).toBeTruthy();
      expect(x.ll).toEqual([town[2], town[1]]);
      expect(x.lv).toBe(0);
    }
    // the parents and grandparents of a 2016 kid are living: no point, only a country
    for (const x of r.list.filter(x => x.lv)) { expect(x.ll).toBeNull(); expect(x.place).not.toContain(','); }
    const none = R.extract(ancestry(6, { noCoords: 1 }), 'lucia', { nowYear: NOW });
    expect(none.list.filter(x => x.ll)).toHaveLength(0);
  });

  test('dates: exact, a year or "about", and worked out when the tree has none', () => {
    const r = R.extract(ancestry(10), 'lucia', { nowYear: NOW });
    const q = (k, v) => r.list.filter(x => x[k] === v).length;
    expect(q('bq', 'ex')).toBeGreaterThan(20);
    expect(q('bq', 'yr')).toBeGreaterThan(20);
    expect(q('bq', 'est')).toBeGreaterThan(5);
    for (const x of r.list) {
      expect(typeof x.by).toBe('number');
      if (!x.lv) { expect(typeof x.dy).toBe('number'); expect(x.dy).toBeGreaterThanOrEqual(x.by); }
      if (x.dq === 'est' && !x.lv) expect(x.dy - x.by).toBeLessThanOrEqual(R.SPAN);
    }
    // a missing birth year comes from a death year, else from the child: 30 years earlier
    const st = sample();
    st.P.I13.e = st.P.I13.e.filter(e => e[0] !== 'BIRT');                 // Luis: death 2020, no birth
    st.P.I7.e = [['DEAT', '', '']];                                       // Tomás: died, but no dates at all
    const s2 = R.extract(st, 'lucia', { nowYear: NOW });
    expect(s2.list.find(x => x.id === 'I13')).toMatchObject({ by: 2020 - R.SPAN, bq: 'est', dy: 2020 });
    expect(s2.list.find(x => x.id === 'I7')).toMatchObject({ by: 2020 - R.SPAN - R.GAP, bq: 'est', dy: 2020 - R.GAP, dq: 'est', lv: 0 });
    // with no dates and no death record at all, a person counts as living: a first name and a birth year only
    st.P.I7.e = [];
    expect(R.extract(st, 'lucia', { nowYear: NOW }).list.find(x => x.id === 'I7')).toMatchObject({ lv: 1, dy: null, name: 'Tomás' });
  });

  test('a couple reached by two routes (cousins who married) is counted once, at the nearest generation', () => {
    const st = ancestry(12, { collapse: 5 });
    const r = R.extract(st, 'lucia', { nowYear: NOW });
    const ids = r.list.map(x => x.id);
    expect(new Set(ids).size).toBe(ids.length);
    const per = {};
    r.list.forEach(x => { per[x.g] = (per[x.g] || 0) + 1; });
    expect(per[1]).toBe(2);
    expect(per[4]).toBe(16);
    expect(per[8]).toBeLessThan(128);          // fewer than 2^8: some were reached already
    expect(r.gens).toBe(12);
  });

  test('a big ancestry (14 generations, about 3,000 ancestors) is worked out quickly and stays small', () => {
    const st = ancestry(14);
    const t0 = Date.now();
    const r = R.extract(st, 'lucia', { nowYear: NOW });
    const ms = Date.now() - t0;
    test.info().annotations.push({ type: 'speed', description: `${r.n} ancestors in ${ms} ms, ${JSON.stringify(r).length} characters` });
    expect(r.n).toBeGreaterThan(2500);
    expect(ms).toBeLessThan(5000);
    expect(JSON.stringify(r).length).toBeLessThan(r.n * 260);
    expect(R.extract(st, 'lucia', { nowYear: NOW, maxGen: 3 }).gens).toBe(3);
  });

  test('a brief view gives the same names, years and places as the full one, without the rest', () => {
    const st = sample(), living = S.livingSet(st, NOW);
    for (const id of Object.keys(st.P)) {
      const a = S.view(st, id, { cfg: st.cfg, living, lang: 'es' }), b = S.view(st, id, { cfg: st.cfg, living, lang: 'es', brief: true });
      for (const k of ['name', 'first', 'birthYear', 'deathYear', 'birthPlace', 'hidden', 'living', 'years']) expect(b[k], id + ' ' + k).toEqual(a[k]);
      expect(b.events).toEqual([]);
      expect(b.notes).toEqual([]);
    }
  });
});

test.describe('Línea del Tiempo: packing the ancestors lane', () => {
  // lives in years; lw is the label width in px
  const life = (id, g, by, dy, lw = 40) => ({ id, g, by, dy, lw });

  test('a row holds lives that do not overlap; whole generations are added while they fit', () => {
    const list = [life('a', 1, 1980, null), life('b', 1, 1982, null), life('c', 2, 1950, 2010), life('d', 2, 1952, 2015), life('e', 2, 1955, 2020), life('f', 2, 1957, 2001),
      life('g', 3, 1920, 1990), life('h', 3, 1922, 1985)];
    const p = LE.packLives(list, 1, 6, 4, 2026);           // 4 px a year: a 40 px label is 10 years
    expect(p).toMatchObject({ g0: 1, g1: 2, rows: 6, hidden: 0, maxG: 3 });
    expect(p.place.g).toBeUndefined();                      // generation 3 would need more rows: left for the next page
    // more rows: all three generations (g and h lived at the same time as everyone else: two more rows)
    const all = LE.packLives(list, 1, 8, 4, 2026);
    expect(all).toMatchObject({ g1: 3, rows: 8 });
    // lives that ended before the others began use the room to their left instead of new rows
    const early = list.slice(0, 6).concat([life('g', 3, 1890, 1940), life('h', 3, 1892, 1945)]);
    expect(LE.packLives(early, 1, 6, 4, 2026)).toMatchObject({ g1: 3, rows: 6, hidden: 0 });
    // no two lives in a row overlap (with the label and a gap)
    const byRow = {};
    for (const x of list) if (all.place[x.id] !== undefined) (byRow[all.place[x.id]] = byRow[all.place[x.id]] || []).push(x);
    for (const row of Object.values(byRow)) {
      row.sort((a, b) => a.by - b.by);
      for (let i = 1; i < row.length; i++) expect(row[i].by).toBeGreaterThanOrEqual(Math.max(row[i - 1].dy ?? 2026, row[i - 1].by + 10));
    }
  });

  test('a generation too big for the rows shows what fits and counts the rest; the next page starts after it', () => {
    const list = [life('p', 1, 1980, null), life('q', 1, 1981, null)];
    for (let i = 0; i < 16; i++) list.push(life('g' + i, 2, 1940 + i, 2000 + i));
    for (let i = 0; i < 4; i++) list.push(life('h' + i, 3, 1900 + i, 1960));
    const p = LE.packLives(list, 2, 10, 4, 2026);
    expect(p).toMatchObject({ g0: 2, g1: 2, rows: 10, hidden: 6 });
    const next = LE.packLives(list, p.g1 + 1, 10, 4, 2026);
    expect(next).toMatchObject({ g0: 3, g1: 3, rows: 4, hidden: 0 });
    expect(Object.keys(next.place).sort()).toEqual(['h0', 'h1', 'h2', 'h3']);
  });

  test('zoomed far out a label needs more years, so fewer generations fit; nothing breaks with no lives', () => {
    const list = [];
    for (let g = 1; g <= 4; g++) for (let i = 0; i < 2 ** (g - 1); i++) list.push(life(g + '_' + i, g, 2000 - g * 30 + i, 2000 - g * 30 + i + 20));
    const near = LE.packLives(list, 1, 8, 10, 2026), far = LE.packLives(list, 1, 8, 0.05, 2026);
    expect(near.g1).toBeGreaterThanOrEqual(far.g1);
    expect(LE.packLives([], 1, 8, 1, 2026)).toMatchObject({ rows: 0, hidden: 0, maxG: 0 });
  });
});
