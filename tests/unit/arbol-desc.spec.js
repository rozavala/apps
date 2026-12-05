// @ts-check
// Árbol familiar, the Relatives view (js/arbol-desc.js): the chart from an ancestor couple
// down, its layout and the relations on its cards.
// FICTIONAL families only (tests/helpers/relatives-sample.js, gedcom-samples.js); no real tree is ever used here.
const { test, expect } = require('@playwright/test');
const G = require('../../js/gedcom.js');
const S = require('../../js/arbol-store.js');
const K = require('../../js/arbol-kin.js');
const D = require('../../js/arbol-desc.js');
const R = require('../helpers/relatives-sample.js');
const H = require('../helpers/gedcom-samples.js');

const store = () => S.merge(null, G.parse(R.relatives()), {}).store;
const LUCAS = R.LUCAS, VALENTINA = R.VALENTINA;
const DIMS = { w: 124, h: 148, sg: 30, gx: 18, gy: 62 };

// Build a store from a compact spec: people { id: 'M'|'F' }, families [ [husband, wife, [children]] ]
function ged(people, fams) {
  const L = ['0 HEAD', '1 GEDC', '2 VERS 5.5.1', '1 CHAR UTF-8'];
  for (const [id, sex] of Object.entries(people)) {
    L.push(`0 @${id}@ INDI`, `1 NAME ${id} /Test/`, `1 SEX ${sex}`);
    fams.forEach((f, i) => { if (f[0] === id || f[1] === id) L.push(`1 FAMS @F${i}@`); if ((f[2] || []).includes(id)) L.push(`1 FAMC @F${i}@`); });
  }
  fams.forEach((f, i) => {
    L.push(`0 @F${i}@ FAM`);
    if (f[0]) L.push(`1 HUSB @${f[0]}@`);
    if (f[1]) L.push(`1 WIFE @${f[1]}@`);
    (f[2] || []).forEach(c => L.push(`1 CHIL @${c}@`));
  });
  L.push('0 TRLR');
  return S.merge(null, G.parse(L.join('\n')), {}).store;
}

const word = (st, c, lang = 'es') => c.rel ? K.term(c.rel, lang, st.P[c.id].z) : '';
const cardOf = (L, id) => L.cards.find(c => c.id === id && !c.dup);
function overlaps(L) {
  const out = [];
  for (let i = 0; i < L.cards.length; i++) for (let j = i + 1; j < L.cards.length; j++) {
    const a = L.cards[i], b = L.cards[j];
    if (a.x < b.x + L.cw && b.x < a.x + L.cw && a.y < b.y + L.ch && b.y < a.y + L.ch) out.push([a.id, b.id]);
  }
  return out;
}

test.describe('Where the chart starts', () => {
  test('parents, grandparents and great-grandparents, father’s side first; an unknown ancestor gives no side', () => {
    const st = store(), idx = K.index(st);
    expect(D.starts(idx, LUCAS, 1)).toEqual([{ fid: 'G13', h: 'R2', w: 'R3', via: LUCAS }]);
    expect(D.starts(idx, LUCAS, 2).map(s => [s.fid, s.h, s.w])).toEqual([['G5', 'R10', 'R12'], ['G14', 'R40', 'R41']]);
    // Inés's and Rosa's parents are not in the tree, and Benito's wife is not either: two sides, one of them half known
    expect(D.starts(idx, LUCAS, 3).map(s => [s.fid, s.h, s.w])).toEqual([['G1', 'R50', 'R51'], ['G16', 'R46', null]]);
    expect(D.starts(idx, 'R50', 1)).toEqual([]);              // no parents at all
    expect(D.starts(idx, 'nobody', 2)).toEqual([]);
  });

  test('the same couple reached by two lines (cousins who married) is one side, not two', () => {
    // P and M are first cousins: their grandparents GA and GB are the same couple
    const st = ged({ GA: 'M', GB: 'F', X: 'M', Y: 'F', XW: 'F', YH: 'M', P: 'M', M: 'F', K: 'F' },
      [['GA', 'GB', ['X', 'Y']], ['X', 'XW', ['P']], ['YH', 'Y', ['M']], ['P', 'M', ['K']]]);
    const s = D.starts(K.index(st), 'K', 3);
    expect(s.map(x => x.fid)).toEqual(['F0']);
  });
});

test.describe('The chart', () => {
  test('from the grandparents: their children, grandchildren and great-grandchildren, each with their spouses beside them', () => {
    const st = store(), idx = K.index(st);
    const ch = D.build(idx, 'G5', { gens: 3, root: LUCAS });
    // the top couple, with Ramón’s first wife on his side
    expect(ch.top.cards.map(c => c.id)).toEqual(['R11', 'R10', 'R12']);
    expect(ch.top.cards.map(c => c.blood)).toEqual([false, true, true]);
    // Hernán (first marriage) hangs from Elvira and Ramón; the three from the second marriage from Ramón and Inés
    const byFam = Object.fromEntries(ch.top.fams.map(f => [f.fid, f.kids.map(k => k.id)]));
    expect(byFam).toEqual({ G4: ['R13'], G5: ['R20', 'R28', 'R2'] });
    expect(ch.top.fams.map(f => f.fid)).toEqual(['G4', 'G5']);           // left to right, as drawn
    // Rocío married twice: one husband on each side of her, each with his children
    const rocio = ch.nodes.find(n => n.id === 'R28');
    expect(rocio.cards.map(c => c.id)).toEqual(['R29', 'R28', 'R32']);
    expect(rocio.cards[0].ex).toBe(true);                                 // divorced
    expect(rocio.fams.map(f => [f.fid, f.kids.map(k => k.id)])).toEqual([['G10', ['R30', 'R31']], ['G11', ['R33']]]);
    // Camila’s son has no father in the tree: he hangs from her alone
    const camila = ch.nodes.find(n => n.id === 'R25');
    expect(camila.cards.map(c => c.id)).toEqual(['R25']);
    expect(camila.fams).toHaveLength(1);
    expect(camila.fams[0].b).toBeNull();
    expect(camila.fams[0].kids.map(k => k.id)).toEqual(['R26']);
    // 2 grandparents, 4 children, 10 grandchildren, Bruno and Leo; spouses are not counted
    expect(ch.count).toBe(18);
    expect(ch.cut).toBe(false);
  });

  test('children are in birth order, whatever the file’s order', () => {
    const st = store();
    st.F.G5.c = ['R2', 'R28', 'R20'];
    const ch = D.build(K.index(st), 'G5', { gens: 1 });
    expect(ch.top.fams.find(f => f.fid === 'G5').kids.map(k => k.id)).toEqual(['R20', 'R28', 'R2']);
  });

  test('the generations below the couple are limited, 1 to 4', () => {
    const st = store(), idx = K.index(st);
    const depth = (ch) => Math.max(...ch.nodes.map(n => n.depth));
    expect(depth(D.build(idx, 'G5', { gens: 1 }))).toBe(1);
    expect(depth(D.build(idx, 'G5', { gens: 2 }))).toBe(2);
    expect(depth(D.build(idx, 'G1', { gens: 4 }))).toBe(4);
    expect(depth(D.build(idx, 'G1', { gens: 9 }))).toBe(4);
    expect(D.build(idx, 'G5', { gens: 1 }).count).toBe(2 + 4);
    // a chart that stops above the reader does not find them
    expect(D.build(idx, 'G5', { gens: 1, root: LUCAS }).rootNode).toBeNull();
    expect(D.build(idx, 'G5', { gens: 2, root: LUCAS }).rootNode.id).toBe(LUCAS);
  });

  test('a family with no one left, or an unknown family, gives no chart', () => {
    const st = store();
    expect(D.build(K.index(st), 'nope', {})).toBeNull();
    st.P.R50.gone = 1; st.P.R51.gone = 1;
    expect(D.build(K.index(st), 'G1', {})).toBeNull();
  });

  test('bad data does not loop: a person who is their own ancestor, a child in two families, a child listed twice', () => {
    // A is B's child and B is A's child; C is in both of X's families; D is listed twice
    const st = ged({ A: 'M', B: 'F', X: 'M', Y: 'F', Z: 'F', C: 'M', D: 'F' },
      [['A', 'B', ['A', 'B', 'C']], ['B', 'A', ['A']], ['X', 'Y', ['C', 'D', 'D']], ['X', 'Z', ['C']]]);
    st.F.F0.c.push('F0');                                // a family id where a person should be
    const idx = K.index(st);
    const one = D.build(idx, 'F0', { gens: 4 });
    expect(one.count).toBeLessThan(10);
    expect(one.top.fams.flatMap(f => f.kids.map(k => k.id))).not.toContain('A');
    const two = D.build(idx, 'F2', { gens: 4 });
    const ids = two.nodes.map(n => n.cards.map(c => c.id + (c.dup ? '*' : ''))).flat();
    expect(ids.filter(x => x === 'D')).toHaveLength(1);    // listed twice, drawn once
    expect(ids).toContain('C');
    expect(ids).toContain('C*');                           // the second line of descent: a plain card, not expanded again
  });

  test('a huge family stops at the limit and says so', () => {
    const st = S.merge(null, G.parse(H.big(3000)), {}).store, idx = K.index(st);
    const ch = D.build(idx, 'F1', { gens: 4, max: 25 });
    expect(ch.count).toBe(25);
    expect(ch.cut).toBe(true);
  });
});

test.describe('Relations on the cards', () => {
  test('from Lucas: you, your parents, grandparents, aunts and uncles, cousins and their children', () => {
    const st = store(), idx = K.index(st);
    const L = D.layout(D.build(idx, 'G5', { gens: 3, root: LUCAS }), DIMS);
    const w = (id, lang) => word(st, cardOf(L, id), lang);
    expect(cardOf(L, LUCAS).me).toBe(true);
    expect(L.cards.filter(c => c.me)).toHaveLength(1);
    expect([w('R10'), w('R12'), w('R2'), w('R3')]).toEqual(['abuelo', 'abuela', 'padre', 'madre']);
    expect(cardOf(L, 'R3').blood).toBe(true);              // his mother is a spouse in the chart, and on his own line
    expect([w('R4'), w('R20'), w('R28'), w('R13')]).toEqual(['hermana', 'tío', 'tía', 'tío']);
    expect([w('R22'), w('R25'), w('R30'), w('R33'), w('R15'), w('R16')]).toEqual(['primo hermano', 'prima hermana', 'prima hermana', 'prima hermana', 'primo hermano', 'prima hermana']);
    expect(w('R24', 'en')).toBe('1st cousin once removed');
    expect([w('R21'), w('R32'), w('R11'), w('R23')]).toEqual(['tía política', 'tío político', 'abuela política', 'prima hermana política']);
    expect(cardOf(L, 'R29').rel).toBeNull();               // Rocío’s former husband: no word
    // each relation is the one "How are we related?" gives, for every blood relative here
    for (const c of L.cards.filter(c => c.blood && !c.me)) {
      expect(word(st, c), c.id).toBe(K.term(K.relate(idx, c.id, LUCAS), 'es', st.P[c.id].z));
    }
  });

  test('half-siblings: the children of a parent’s other marriage', () => {
    const st = store(), idx = K.index(st);
    // Valentina's parents' family; her mother's second marriage is on her mother's side
    const L = D.layout(D.build(idx, 'G10', { gens: 2, root: VALENTINA }), DIMS);
    expect(L.cards.slice(0, 3).map(c => c.id)).toEqual(['R29', 'R28', 'R32']);
    expect(cardOf(L, 'R31').rel).toMatchObject({ key: 'sib', half: false });
    expect(cardOf(L, 'R33').rel).toMatchObject({ key: 'sib', half: true });
    expect(word(st, cardOf(L, 'R33'))).toBe('media hermana');
    expect(word(st, cardOf(L, 'R32'))).toBe('padrastro');
    // Pablo and Hernán: the same father, different mothers
    const P = D.layout(D.build(idx, 'G5', { gens: 1, root: 'R2' }), DIMS);
    expect(word(st, cardOf(P, 'R13'))).toBe('medio hermano');
    expect(word(st, cardOf(P, 'R20'))).toBe('hermano');
  });

  test('great-grandparents: second cousins and their parents', () => {
    const st = store(), idx = K.index(st);
    const L = D.layout(D.build(idx, 'G1', { gens: 4, root: LUCAS }), DIMS);
    expect(word(st, cardOf(L, 'R50'))).toBe('bisabuelo');
    expect(word(st, cardOf(L, 'R52'))).toBe('tía abuela');
    expect(word(st, cardOf(L, 'R54'), 'en')).toBe('1st cousin once removed');
    expect(word(st, cardOf(L, 'R55'), 'en')).toBe('2nd cousin');
    expect(word(st, cardOf(L, 'R55'))).toBe('primo segundo');
  });
});

test.describe('Layout', () => {
  test('no two cards overlap, on the sample family and on a generated one', () => {
    const st = store(), idx = K.index(st);
    for (const [fid, g] of [['G5', 3], ['G1', 4], ['G14', 2], ['G10', 2], ['G16', 3]]) {
      const L = D.layout(D.build(idx, fid, { gens: g, root: LUCAS }), DIMS);
      expect(overlaps(L), fid).toEqual([]);
      for (const c of L.cards) { expect(c.x).toBeGreaterThanOrEqual(0); expect(c.x + L.cw).toBeLessThanOrEqual(L.w + 0.01); }
    }
    const big = S.merge(null, G.parse(H.big(3000)), {}).store, bidx = K.index(big);
    for (const fid of ['F1', 'F2', 'F7', 'F30']) {
      const L = D.layout(D.build(bidx, fid, { gens: 4 }), DIMS);
      expect(L.cards.length).toBeGreaterThan(10);
      expect(overlaps(L), fid).toEqual([]);
    }
  });

  test('generations are rows, children below their parents, and every child is joined to the line', () => {
    const st = store();
    const ch = D.build(K.index(st), 'G5', { gens: 3, root: LUCAS }), L = D.layout(ch, DIMS);
    for (const c of L.cards) expect(c.y).toBe(c.depth * (DIMS.h + DIMS.gy));
    expect(L.h).toBe(4 * DIMS.h + 3 * DIMS.gy);
    // one marriage ring between each pair side by side, one line per family with children (and one per marriage)
    expect(L.rings).toHaveLength(ch.nodes.reduce((n, nd) => n + nd.fams.filter(f => f.b != null).length, 0));
    for (const c of L.cards.filter(c => c.blood && c.depth > 0 && c.id !== 'R3')) {
      expect(L.conn.some(d => d.includes('V' + c.y) && d.includes('M' + Math.round((c.x + DIMS.w / 2) * 10) / 10 + ' ')), c.id).toBe(true);
    }
  });

  test('the width grows with the leaves: each subtree is as wide as its widest row', () => {
    const people = { A: 'M', B: 'F' }, fams = [['A', 'B', []]];
    const widths = [];
    for (let n = 1; n <= 6; n++) {
      people['C' + n] = n % 2 ? 'M' : 'F'; fams[0][2].push('C' + n);
      const L = D.layout(D.build(K.index(ged(people, fams)), 'F0', { gens: 2 }), DIMS);
      widths.push(L.w);
    }
    // two children are narrower than the couple; from three on, each child adds a card and a gap
    expect(widths[0]).toBe(2 * DIMS.w + DIMS.sg);
    for (let n = 3; n <= 6; n++) expect(widths[n - 1]).toBe(n * DIMS.w + (n - 1) * DIMS.gx);
    // a grandchild under one child widens only that branch when it is wider than the child
    people.S = 'F'; people.GC = 'M'; fams.push(['C1', 'S', ['GC']]);
    const L = D.layout(D.build(K.index(ged(people, fams)), 'F0', { gens: 2 }), DIMS);
    expect(L.w).toBe(widths[5] + DIMS.w + DIMS.sg);
    expect(overlaps(L)).toEqual([]);
  });

  test('the reader’s card is where the view starts', () => {
    const st = store(), L = D.layout(D.build(K.index(st), 'G5', { gens: 3, root: LUCAS }), DIMS), me = cardOf(L, LUCAS);
    expect(L.rootAt).toEqual({ x: me.x + DIMS.w / 2, y: me.y + DIMS.h / 2 });
    expect(D.layout(D.build(K.index(st), 'G5', { gens: 1, root: LUCAS }), DIMS).rootAt).toBeNull();
  });

  test('a 20,000-person tree: the chart and its layout in well under a second', () => {
    const st = S.merge(null, G.parse(H.big(20000)), {}).store, idx = K.index(st);
    const t0 = Date.now();
    let cards = 0;
    for (let i = 1; i <= 40; i++) { const L = D.layout(D.build(idx, 'F' + i, { gens: 4 }), DIMS); cards += L.cards.length; }
    expect(cards).toBeGreaterThan(400);
    expect((Date.now() - t0) / 40).toBeLessThan(100);
  });
});

test.describe('Privacy', () => {
  test('the chart and the layout carry ids and positions only: every name, date and photo comes from the person’s view()', () => {
    const st = store(), idx = K.index(st);
    const L = D.layout(D.build(idx, 'G5', { gens: 3, root: LUCAS }), DIMS);
    const json = JSON.stringify(L);
    for (const [, g, s, , by] of R.PEOPLE) {
      expect(json).not.toContain(g);
      expect(json).not.toContain(s);
      expect(json).not.toContain(String(by));
    }
    expect(json).not.toContain('Valparaíso');
    expect(Object.keys(L.cards[0]).sort()).toEqual(['blood', 'depth', 'dup', 'ex', 'id', 'me', 'rel', 'x', 'y']);
  });

  test('side names come from what the reader may see: a living couple with the switch off has no surname to show', () => {
    // (js/arbol.js names a side by the surname in Store.view(), then by first names)
    const st = store(), living = S.livingSet(st, 2026);
    const v = (id) => S.view(st, id, { cfg: { living: 0 }, living, lang: 'es' });
    expect(living.R41).toBe(1);
    expect(v('R41').surname).toBe('');
    expect(v('R41').first).toBe('Rosa');
    expect(v('R40').surname).toBe('Ejemplar');                // Arturo died: his surname shows
  });
});
