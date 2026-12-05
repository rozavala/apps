// @ts-check
// vps/family-tree.js: the family site reads the shared tree on the server for
// birthdays, names and parents. Birthdays in every form a date comes in, and
// the stored tree (manifest + gzip/base64 pieces, as js/arbol-db.js writes it)
// read again only when its ts changes. Invented people only.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const T = require('../../vps/family-tree.js');

test.describe('birthdays from a tree date', () => {
  const cases = [
    ['1986-06-03', { m: 6, d: 3, y: 1986 }],
    ['1986-6-3', { m: 6, d: 3, y: 1986 }],
    ['12 June 2000', { m: 6, d: 12, y: 2000 }],
    ['4 July 2023', { m: 7, d: 4, y: 2023 }],
    ['05 Oct 1990', { m: 10, d: 5, y: 1990 }],
    ['12 JUN 2000', { m: 6, d: 12, y: 2000 }],
    ['5 MAY 1908', { m: 5, d: 5, y: 1908 }],
    ['10 de enero de 1928', { m: 1, d: 10, y: 1928 }],
    ['1 de Septiembre de 1975', { m: 9, d: 1, y: 1975 }],
    ['3 de setiembre del 1950', { m: 9, d: 3, y: 1950 }],
    ['21 diciembre 1999', { m: 12, d: 21, y: 1999 }],
    ['7 Ago. 2001', { m: 8, d: 7, y: 2001 }],
    ['June 12, 2000', { m: 6, d: 12, y: 2000 }],
    ['March 3rd 1960', { m: 3, d: 3, y: 1960 }],
    // a day and a month, no year
    ['12 JUN', { m: 6, d: 12 }],
    ['21 April', { m: 4, d: 21 }],
    ['21 de abril', { m: 4, d: 21 }],
    ['21 APR', { m: 4, d: 21 }],
    ['21 abr.', { m: 4, d: 21 }],
    ['April 21', { m: 4, d: 21 }],
    ['29 February', { m: 2, d: 29 }],
    ['31 April', null],
    ['29 FEB 2000', { m: 2, d: 29, y: 2000 }],
    ['  12   jun   2000 ', { m: 6, d: 12, y: 2000 }],
    ['@#DGREGORIAN@ 12 JUN 2000', { m: 6, d: 12, y: 2000 }],
    ['25/12/1980', { m: 12, d: 25, y: 1980 }],     // only one way to read it
    ['12/25/1980', { m: 12, d: 25, y: 1980 }],
    // "about" keeps the day and month and drops the year
    ['ABT 12 JUN 1950', { m: 6, d: 12 }],
    ['CAL 3 MAR 1901', { m: 3, d: 3 }],
    // no month and day, a range, a bound, nonsense: no birthday
    ['ABT 1950', null],
    ['1950', null],
    ['JUN 1950', null],
    ['', null],
    [null, null],
    [undefined, null],
    ['BEF 12 JUN 1950', null],
    ['AFT 1950', null],
    ['BET 1 JAN 1950 AND 5 JAN 1950', null],
    ['FROM 1930 TO 1950', null],
    ['INT 12 JUN 1950 (on the old calendar)', null],
    ['03/06/1986', null],                           // 3 June or March 6: not a guess
    ['31 FEB 1990', null],
    ['29 FEB 2001', null],
    ['32 JAN 1990', null],
    ['12 Foo 1990', null],
    ['1986-13-03', null],
    ['desconocido', null]
  ];
  for (const [raw, want] of cases) {
    test(JSON.stringify(raw) + ' -> ' + JSON.stringify(want), () => {
      expect(T.parseBirthday(raw)).toEqual(want);
    });
  }
});

// The tree as js/arbol-db.js stores it on the server (kids-store adds _syncedAt)
function writeTree(dataDir, tree, ts, o = {}) {
  const dir = path.join(dataDir, '_household');
  fs.mkdirSync(dir, { recursive: true });
  const text = JSON.stringify(tree);
  const data = o.enc === 'json' ? text : zlib.gzipSync(Buffer.from(text)).toString('base64');
  const size = o.part || 200;
  const parts = [];
  for (let i = 0; i < data.length; i += size) parts.push(data.slice(i, i + size));
  parts.forEach((d, i) => fs.writeFileSync(path.join(dir, 'family_tree_' + (i + 1) + '.json'), JSON.stringify({ i: i + 1, ts: o.pieceTs || ts, d, _syncedAt: new Date().toISOString() })));
  fs.writeFileSync(path.join(dir, 'family_tree.json'), JSON.stringify({ v: 2, ts, parts: parts.length, enc: o.enc || 'gzip64', len: data.length, people: Object.keys(tree.P).length, _syncedAt: new Date().toISOString() }));
}

const TREE = {
  v: 1, imp: null, cfg: { map: {} },
  P: {
    A: { g: 'Ana', s: 'Prueba', z: 'F', e: [['BIRT', '10 de enero de 1950', 'Santiago, Chile']], fs: ['F1'] },
    B: { g: 'Bruno', s: 'Ejemplo', z: 'M', e: [['BIRT', 'ABT 1948'], ['DEAT', '2001']], fs: ['F1'] },
    C: { g: 'Carla', s: 'Ejemplo Prueba', z: 'F', e: [['BIRT', '1986-06-03']], fc: ['F1'], man: 1 },
    D: { g: 'Diego', s: 'Ejemplo', z: 'M', e: [['CHR', '4 JUL 1990']], fc: ['F1|adopted'] },
    G: { g: 'Gone', s: 'Prueba', gone: 1, e: [['BIRT', '1 JAN 1900']] }
  },
  F: { F1: { h: 'B', w: 'A', c: ['C', 'D'] } }
};

test.describe('the stored tree', () => {
  /** @type {string} */ let dir;
  test.beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'family-tree-')); });
  test.afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

  test('no tree, an emptied tree: nothing', () => {
    const t = T.create(dir, { log: () => {} });
    expect(t.get()).toBeNull();
    expect(t.person('A')).toBeNull();
    expect(t.search('Ana')).toEqual([]);
    fs.mkdirSync(path.join(dir, '_household'));
    fs.writeFileSync(path.join(dir, '_household', 'family_tree.json'), JSON.stringify({ v: 2, ts: 5, empty: 1 }));
    expect(t.get()).toBeNull();
  });

  test('reads the compressed pieces: names, birthdays from BIRT only, parents (adoptive too), no hidden people', () => {
    writeTree(dir, TREE, 100);
    const t = T.create(dir, { log: () => {} });
    expect(t.person('A')).toMatchObject({ name: 'Ana Prueba', birthday: { m: 1, d: 10, y: 1950 }, parents: [], dead: false });
    expect(t.person('B')).toMatchObject({ birthday: null, dead: true, dy: 2001 });
    expect(t.person('C')).toMatchObject({ name: 'Carla Ejemplo Prueba', birthday: { m: 6, d: 3, y: 1986 }, parents: ['B', 'A'] });
    expect(t.person('D')).toMatchObject({ birthday: null, parents: ['B', 'A'] });   // a christening is not a birthday
    expect(t.person('G')).toBeNull();
    // search: every word, accents and case aside; the living first
    expect(t.search('prueba').map(r => r.id)).toEqual(['A', 'C']);
    expect(t.search('EJEMPLO').map(r => r.id)).toEqual(['C', 'D', 'B']);
    expect(t.search('carla prueba')).toEqual([{ id: 'C', name: 'Carla Ejemplo Prueba', by: 1986, dy: null, dead: false }]);
    expect(t.search('  ')).toEqual([]);
  });

  test('plain JSON pieces and a whole v1 tree are read too', () => {
    writeTree(dir, TREE, 7, { enc: 'json', part: 50 });
    expect(T.create(dir).person('C').birthday).toEqual({ m: 6, d: 3, y: 1986 });
    fs.rmSync(path.join(dir, '_household'), { recursive: true });
    fs.mkdirSync(path.join(dir, '_household'));
    fs.writeFileSync(path.join(dir, '_household', 'family_tree.json'), JSON.stringify(Object.assign({ _syncedAt: '2026-01-01T00:00:00Z' }, TREE)));
    expect(T.create(dir).person('A').birthday).toEqual({ m: 1, d: 10, y: 1950 });
  });

  test('read again only when the manifest ts changes; mid-upload, the last good copy', () => {
    const logs = [];
    writeTree(dir, TREE, 100);
    const t = T.create(dir, { log: (m) => logs.push(m) });
    const first = t.get();
    expect(t.get()).toBe(first);
    // the same ts with other pieces: not read again
    const changed = JSON.parse(JSON.stringify(TREE));
    changed.P.A.e[0][1] = '2 FEB 1950';
    writeTree(dir, changed, 100);
    expect(t.person('A').birthday).toEqual({ m: 1, d: 10, y: 1950 });
    // a new ts: read again
    writeTree(dir, changed, 200);
    expect(t.person('A').birthday).toEqual({ m: 2, d: 2, y: 1950 });
    // an upload under way (the pieces are still the old ts): the last good copy, and a note in the log
    changed.P.A.e[0][1] = '3 MAR 1950';
    writeTree(dir, changed, 300, { pieceTs: 299 });
    expect(t.person('A').birthday).toEqual({ m: 2, d: 2, y: 1950 });
    expect(logs.join('\n')).toMatch(/pieces do not match/);
    // finished: the new one
    writeTree(dir, changed, 300);
    expect(t.person('A').birthday).toEqual({ m: 3, d: 3, y: 1950 });
  });
});
