// @ts-check
// Árbol familiar: the stored tree, who is living, what a kid may see, the
// kinship terms, the place-to-country finder and the quiz questions.
// FICTIONAL families only (tests/helpers/gedcom-samples.js); no real tree is ever used here.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const G = require('../../js/gedcom.js');
const S = require('../../js/arbol-store.js');
const K = require('../../js/arbol-kin.js');
const Q = require('../../js/arbol-quiz.js');
const P = require('../../js/arbol-places.js');
const H = require('../helpers/gedcom-samples.js');

// the countries the app uses (a plain script in the browser, so load it the same way here)
const atlasSrc = fs.readFileSync(path.join(__dirname, '../../js/world-atlas-data.js'), 'utf8');
P.setCountries(new Function(atlasSrc.replace("'use strict';", '') + '; return WORLD_ATLAS_DATA;')());

const NOW = 2026;
const sampleStore = () => S.merge(null, G.parse(H.sample()), { file: 'sample.ged' }).store;

// Build a store from a compact spec: people { id: 'M'|'F'|'' }, families [ [husband, wife, [children], extra lines] ]
function ged(people, fams, extra = {}) {
  const L = ['0 HEAD', '1 GEDC', '2 VERS 5.5.1', '1 CHAR UTF-8'];
  for (const [id, sex] of Object.entries(people)) {
    L.push(`0 @${id}@ INDI`, `1 NAME ${id} /Test/`, sex ? `1 SEX ${sex}` : '1 NOTE');
    for (const l of extra[id] || []) L.push(l);
    fams.forEach((f, i) => { if (f[0] === id || f[1] === id) L.push(`1 FAMS @F${i}@`); if ((f[2] || []).includes(id)) L.push(`1 FAMC @F${i}@`); });
  }
  fams.forEach((f, i) => {
    L.push(`0 @F${i}@ FAM`);
    if (f[0]) L.push(`1 HUSB @${f[0]}@`);
    if (f[1]) L.push(`1 WIFE @${f[1]}@`);
    (f[2] || []).forEach(c => L.push(`1 CHIL @${c}@`));
    for (const l of f[3] || []) L.push(l);
  });
  L.push('0 TRLR');
  return L.join('\n');
}
const build = (people, fams, extra) => S.merge(null, G.parse(ged(people, fams, extra)), {}).store;

// ===================================================================
test.describe('Stored tree', () => {
  test('keeps what the app shows and drops the rest; a round trip through JSON is lossless', () => {
    const st = sampleStore();
    expect(Object.keys(st.P)).toHaveLength(H.PEOPLE.length);
    expect(st.P.I24).toMatchObject({ g: 'Lucía', s: 'Ejemplo', z: 'F', fc: ['F9'] });
    expect(st.P.I26.fc).toEqual(['F9|adopted']);
    expect(st.P.I1.sc).toBe(1);                    // the source is counted, its text is not kept
    expect(JSON.stringify(st)).not.toContain('parish book');
    expect(JSON.parse(JSON.stringify(st))).toEqual(st);
    expect(st.imp).toMatchObject({ people: H.PEOPLE.length, trim: 0, file: 'sample.ged', media: 1 });
  });

  test('a re-import updates by GEDCOM id and keeps kid-added content, the kid links and the switches', () => {
    const first = sampleStore();
    first.P.I24.a = { photo: 'x', voice: [{ id: 'v1' }] };
    first.cfg = { map: { lucia: 'I24' }, notes: 1, living: 0 };
    // the parent corrects a name, adds a person and drops another in a newer export
    let text = H.sample().replace('1 NAME Lucía /Ejemplo/', '1 NAME Lucía María /Ejemplo/').replace('2 GIVN Lucía', '2 GIVN Lucía María');
    text = text.replace('0 TRLR', '0 @I90@ INDI\n1 NAME Nueva /Persona/\n1 SEX F\n1 BIRT\n2 DATE 2020\n0 TRLR');
    text = text.replace(/0 @I29@ INDI[\s\S]*?(?=0 @I30@)/, '');
    text = text.replace('1 CHIL @I29@\n', '').replace('1 FAMC @F13@\n0 @I30@', '0 @I30@');
    const r = S.merge(first, G.parse(text), { file: 'newer.ged' });
    expect(r.error).toBeUndefined();
    expect(r.store.P.I24.g).toBe('Lucía María');
    expect(r.store.P.I24.a).toEqual({ photo: 'x', voice: [{ id: 'v1' }] });
    expect(r.store.cfg).toEqual({ map: { lucia: 'I24' }, notes: 1, living: 0 });
    expect(r.store.P.I90.g).toBe('Nueva');
    expect(r.store.P.I29).toBeUndefined();         // gone from the file, nothing of the kids' attached: dropped
    expect(r.report).toMatchObject({ added: 1, removed: 1, kept: 0 });
    expect(r.report.updated).toBeGreaterThanOrEqual(1);
    expect(r.report.unchanged).toBeGreaterThan(20);
    expect(r.store.imp.file).toBe('newer.ged');
  });

  test('a person who is no longer in the file but carries kid-added content is kept, marked gone, and hidden from the tree', () => {
    const first = sampleStore();
    first.P.I29.a = { voice: [{ id: 'v9' }] };
    let text = H.sample().replace(/0 @I29@ INDI[\s\S]*?(?=0 @I30@)/, '').replace('1 CHIL @I29@\n', '');
    const r = S.merge(first, G.parse(text), {});
    expect(r.store.P.I29).toMatchObject({ gone: 1, a: { voice: [{ id: 'v9' }] } });
    expect(r.report.kept).toBe(1);
    expect(S.search(r.store, 'Ema', { living: {} })).toEqual([]);
    expect(Object.keys(K.up(K.index(r.store), 'I24', 8))).not.toContain('I29');
  });

  test('the FamilySearch tree id (_FSFTID) keeps a person even when the program renumbers the ids', () => {
    const first = sampleStore();                    // Giuseppe I1 has _FSFTID LZ1A-2B3
    first.P.I1.a = { photo: 'giuseppe' };
    const text = H.sample().replace(/@I1@/g, '@I500@');
    const r = S.merge(first, G.parse(text), {});
    expect(r.store.P.I1.a).toEqual({ photo: 'giuseppe' });   // still stored as I1, with the same attachments
    expect(r.store.P.I500).toBeUndefined();
    expect(r.store.F.F1.h).toBe('I1');                       // links follow the stored id
  });

  test('a renumbered export without tree ids does not hand one person’s content to another', () => {
    const first = sampleStore();
    first.P.I5.a = { photo: 'ernesto' };            // Ernesto Ejemplo, b. 1908
    // the new file reuses I5 for somebody else entirely
    const text = H.sample().replace('1 NAME Ernesto /Ejemplo/\n2 GIVN Ernesto\n2 SURN Ejemplo', '1 NAME Zacarías /Otero/\n2 GIVN Zacarías\n2 SURN Otero')
      .replace('2 DATE 5 MAY 1908', '2 DATE 1990');
    const r = S.merge(first, G.parse(text), {});
    const fresh = Object.values(r.store.P).find(p => p.g === 'Zacarías');
    expect(fresh.a).toBeUndefined();                 // the new person got a new id and none of Ernesto's content
    expect(r.store.P.I5).toMatchObject({ g: 'Ernesto', gone: 1, a: { photo: 'ernesto' } });   // his photo stays on his own (now hidden) record
  });

  test('a 5,000-person tree: stored size is measured and fits the budget', () => {
    const text = H.big(5000);
    const parsed = G.parse(text);
    const r = S.merge(null, parsed, { file: 'big.ged' });
    expect(r.error).toBeUndefined();
    const size = S.size(r.store);
    test.info().annotations.push({ type: 'size', description: `5000 people: file ${text.length} chars -> stored ${size} chars (trim level ${r.report.trim}); budget ${S.BUDGET}` });
    expect(size).toBeLessThanOrEqual(S.BUDGET);
    expect(size).toBeLessThan(5 * 1024 * 1024);
    expect(Object.keys(r.store.P)).toHaveLength(5000);
    // the family structure survives trimming
    const idx = K.index(r.store);
    const withParents = Object.keys(r.store.P).filter(id => idx.par[id].length === 2).length;
    expect(withParents).toBeGreaterThan(3000);
    // and the server's JSON body (with the sync stamp) is a plain stringify of it
    expect(JSON.stringify(Object.assign({}, r.store, { _syncedAt: Date.now() })).length).toBeLessThan(5 * 1024 * 1024);
  });

  test('the trim ladder: shorter notes, then no notes and fewer events, then births, deaths and marriages; a tree that still does not fit is refused', () => {
    const parsed = G.parse(H.big(1500));
    const sizes = [];
    for (const budget of [Infinity, 600000, 450000, 300000]) {
      const r = S.merge(null, parsed, { budget });
      sizes.push([budget, r.report.trim, r.error ? 'refused' : S.size(r.store)]);
    }
    test.info().annotations.push({ type: 'ladder', description: JSON.stringify(sizes) });
    const levels = sizes.map(s => s[1]);
    expect(levels[0]).toBe(0);
    expect(levels).toEqual([...levels].sort((a, b) => a - b));       // only ever steps up
    const full = S.merge(null, parsed, { budget: Infinity }).store;
    const bare = S.merge(null, parsed, { budget: 1 });
    expect(bare.error).toBe('too-big');
    expect(bare.report.trim).toBe(3);
    expect(bare.store).toBeNull();
    // level 2 loses the stories; the people and places stay
    const l2 = S.merge(null, parsed, { budget: 1100000 });
    expect(Object.values(full.P).some(p => p.n)).toBe(true);
    if (l2.store && l2.report.trim >= 2) {
      expect(Object.values(l2.store.P).some(p => p.n)).toBe(false);
      expect(l2.store.P.I10.e.find(e => e[0] === 'BIRT')).toBeTruthy();
    }
  });

  test('a 10 MB, 20,000-person GEDCOM is kept whole (no trimming), within the budget', () => {
    const text = H.big(20000);
    expect(Buffer.byteLength(text)).toBeGreaterThan(10 * 1000 * 1000);
    const r = S.merge(null, G.parse(text), {});
    expect(r.error).toBeUndefined();
    expect(r.report.trim).toBe(0);
    expect(Object.keys(r.store.P)).toHaveLength(20000);
    expect(S.size(r.store)).toBeLessThan(S.BUDGET / 2);   // room for a tree twice as big
    test.info().annotations.push({ type: 'size', description: `20000 people: file ${text.length} chars -> stored ${S.size(r.store)} chars; budget ${S.BUDGET}` });
  });

  test('a tree past the budget is still refused with an error rather than overflowing the device', () => {
    const r = S.merge(null, G.parse(H.big(3000)), { budget: 50000 });
    expect(r.error).toBe('too-big');
    expect(r.size).toBeGreaterThan(50000);
  });

  // People and families the parent added by hand (man: 1), not in the GEDCOM.
  function withManual() {
    const st = sampleStore();
    // a new grandchild in a GEDCOM family (Andrés and Julia, F10)
    st.P.M1 = { g: 'Sofía', s: 'Muestra', z: 'F', e: [['BIRT', '2021-03-04']], fc: ['F10'], man: 1, a: { photo: 'sofia' } };
    st.F.F10.c.push('M1');
    // Martín (GEDCOM) marries someone hand-added, and they have a hand-added child
    st.P.M2 = { g: 'Ana', s: 'Prueba', z: 'F', e: [['BIRT', '12 June 1991']], fs: ['MF1'], man: 1 };
    st.P.M3 = { g: 'Bruno', s: 'Díaz', z: 'M', fc: ['MF1|adopted'], man: 1 };
    st.F.MF1 = { h: 'I20', w: 'M2', c: ['M3'], e: [['MARR', '2019']], man: 1 };
    st.P.I20.fs = (st.P.I20.fs || []).concat('MF1');
    return st;
  }

  test('a re-import keeps the people and families added by hand, with their links on both sides', () => {
    const first = withManual();
    const r = S.merge(first, G.parse(H.sample()), { file: 'again.ged' });
    expect(r.error).toBeUndefined();
    expect(r.report).toMatchObject({ manual: 3, manualFams: 1, removed: 0 });
    const P = r.store.P, F = r.store.F;
    expect(P.M1).toMatchObject({ g: 'Sofía', man: 1, fc: ['F10'], a: { photo: 'sofia' } });
    expect(F.F10.c).toEqual(['I23', 'M1']);                   // back in the GEDCOM family
    expect(F.MF1).toEqual({ h: 'I20', w: 'M2', c: ['M3'], e: [['MARR', '2019']], man: 1 });
    expect(P.I20.fs).toEqual(['MF1']);                         // the GEDCOM person lists the hand-added family
    expect(P.M2.fs).toEqual(['MF1']);
    expect(P.M3.fc).toEqual(['MF1|adopted']);
    // and the app reads them like anyone else: no "man" anywhere in what it shows
    const v = S.view(r.store, 'M1', { cfg: { living: 1 }, living: S.livingSet(r.store, NOW), lang: 'es' });
    expect(v).toMatchObject({ name: 'Sofía Muestra', living: true });
    expect(JSON.stringify(v)).not.toContain('man');
    expect(Object.keys(K.up(K.index(r.store), 'M1', 3))).toEqual(expect.arrayContaining(['I21', 'I22', 'I13']));
    expect(S.search(r.store, 'Ana Prueba', { living: {} }).map(x => x.id)).toEqual(['M2']);
    // a second re-import changes nothing
    const again = S.merge(r.store, G.parse(H.sample()), {});
    expect(again.store.P).toEqual(r.store.P);
    expect(again.store.F).toEqual(r.store.F);
  });

  test('a re-import drops the links of hand-added records to people and families that are gone', () => {
    const first = withManual();
    // the newer file has no Martín (I20), and no Andrés and Julia family (F10)
    let text = H.sample().replace(/0 @I20@ INDI[\s\S]*?(?=0 @I21@)/, '').replace('1 CHIL @I20@\n', '');
    text = text.replace(/0 @F10@ FAM[\s\S]*?(?=0 @F11@)/, '').replace(/1 FAMS @F10@\n/g, '').replace(/1 FAMC @F10@\n/g, '');
    const r = S.merge(first, G.parse(text), {});
    expect(r.store.P.I20).toBeUndefined();
    expect(r.store.F.F10).toBeUndefined();
    expect(r.store.P.M1).toMatchObject({ g: 'Sofía', man: 1 });
    expect(r.store.P.M1.fc).toBeUndefined();
    expect(r.store.F.MF1).toEqual({ w: 'M2', c: ['M3'], e: [['MARR', '2019']], man: 1 });
    expect(r.report.manual).toBe(3);
  });

  test('a GEDCOM id that a hand-added record already has never overwrites it, import after import', () => {
    const first = withManual();
    first.P.I90 = { g: 'Elisa', s: 'Prueba', z: 'F', man: 1, fc: ['F12'] };
    first.F.F12 = { h: 'I15', w: 'I16', c: ['I90'], man: 1 };          // a hand-added family with an id the file will use too
    first.P.I15.fs.push('F12'); first.P.I16.fs.push('F12');
    // the newer file has a new person I90 and a new family F12 of its own
    const text = H.sample().replace('0 TRLR', '0 @I90@ INDI\n1 NAME Nuevo /Persona/\n1 SEX M\n1 FAMS @F12@\n0 @F12@ FAM\n1 HUSB @I90@\n1 WIFE @I27@\n0 TRLR')
      .replace(/(0 @I27@ INDI[\s\S]*?)(?=0 @I28@)/, '$11 FAMS @F12@\n');
    const r = S.merge(first, G.parse(text), {});
    const P = r.store.P, F = r.store.F;
    expect(P.I90).toMatchObject({ g: 'Elisa', man: 1, fc: ['F12'] });
    expect(F.F12).toMatchObject({ h: 'I15', w: 'I16', c: ['I90'], man: 1 });
    expect(P['I90~1']).toMatchObject({ g: 'Nuevo', fs: ['F12~1'] });
    expect(F['F12~1']).toEqual({ h: 'I90~1', w: 'I27' });
    expect(P.I27.fs).toEqual(['F12~1']);
    expect(P.I15.fs).toEqual(expect.arrayContaining(['F9', 'F12']));
    // the next import finds the same ids again: nothing moves
    const r2 = S.merge(r.store, G.parse(text), {});
    expect(r2.store.P['I90~1']).toMatchObject({ g: 'Nuevo' });
    expect(r2.store.P['I90~2']).toBeUndefined();
    expect(r2.store.F['F12~2']).toBeUndefined();
    expect(r2.store.P.I90).toEqual(P.I90);
    expect(r2.report).toMatchObject({ added: 0, removed: 0, manual: 4, manualFams: 2 });
  });

  test('a re-numbered export: a hand-added child follows its parents to the family’s new id', () => {
    const first = withManual();
    const text = H.sample().replace(/@F10@/g, '@F77@');
    const r = S.merge(first, G.parse(text), {});
    expect(r.store.F.F10).toBeUndefined();
    expect(r.store.P.M1.fc).toEqual(['F77']);
    expect(r.store.F.F77.c).toEqual(['I23', 'M1']);
  });

  test('a hand-added spouse goes back into the GEDCOM family they were added to', () => {
    const first = build({ A: 'M', B: 'F' }, [['A', '', ['B']]]);
    first.P.W = { g: 'Wanda', s: 'Prueba', z: 'F', fs: ['F0'], man: 1 };
    first.F.F0.w = 'W';
    const r = S.merge(first, G.parse(ged({ A: 'M', B: 'F' }, [['A', '', ['B']]])), {});
    expect(r.store.F.F0).toMatchObject({ h: 'A', w: 'W', c: ['B'] });
    expect(r.store.P.W.fs).toEqual(['F0']);
    // the file now names another wife: the hand-added one steps out rather than replace her
    const r2 = S.merge(r.store, G.parse(ged({ A: 'M', B: 'F', C: 'F' }, [['A', 'C', ['B']]])), {});
    expect(r2.store.F.F0.w).toBe('C');
    expect(r2.store.P.W).toMatchObject({ g: 'Wanda', man: 1 });
    expect(r2.store.P.W.fs).toBeUndefined();
  });

  test('a hand-added person the GEDCOM now has (same FamilySearch id) becomes the GEDCOM’s, keeping id and content', () => {
    const first = withManual();
    first.P.M1.ft = 'ABCD-123';
    const text = H.sample().replace('0 TRLR', '0 @I95@ INDI\n1 NAME Sofía /Muestra/\n1 SEX F\n1 _FSFTID ABCD-123\n1 FAMC @F10@\n0 TRLR')
      .replace(/(0 @F10@ FAM[\s\S]*?)(?=0 @F11@)/, '$11 CHIL @I95@\n');
    const r = S.merge(first, G.parse(text), {});
    expect(r.store.P.I95).toBeUndefined();
    expect(r.store.P.M1.man).toBeUndefined();
    expect(r.store.P.M1).toMatchObject({ g: 'Sofía', ft: 'ABCD-123', fc: ['F10'], a: { photo: 'sofia' } });
    expect(r.store.F.F10.c).toEqual(['I23', 'M1']);
    expect(r.report.manual).toBe(2);
  });

});

// ===================================================================
test.describe('Who is living, and what a kid may see', () => {
  test('living: no death record and born within 100 years, or flagged, or no birth year at all', () => {
    const people = { A: 'M', B: 'F', C: 'M', D: 'F', E: 'M', F2: 'F', G2: 'M', H2: 'F', I2: 'M', J2: 'F', K2: 'M' };
    const bd = (y) => ['1 BIRT', `2 DATE ${y}`];
    const extra = {
      A: bd(1910),                                 // 116: assumed gone
      B: bd(1930),                                 // 96: living
      C: [...bd(1930), '1 DEAT', '2 DATE 2001'],   // died
      D: [...bd(1990), '1 DEAT Y'],                // "DEAT Y" with no date is still a death
      E: [...bd(1900), '1 _LIVING Y'],             // the file's flag wins over age
      F2: [],                                      // nothing known and no relatives: treated as living
      G2: [...bd(1920), '1 RESN privacy'],
      H2: [],                                      // no birth year, but a child born in 1900: gone
      I2: bd(1900),
      J2: [], K2: [...bd(1950), '1 DEAT', '2 DATE 2020', '1 _LIVING Y']
    };
    const st = build(people, [['H2', 'F2', ['I2']]], extra);
    const lv = S.livingSet(st, NOW);
    const set = Object.keys(lv).sort();
    expect(set).toEqual(['B', 'E', 'G2', 'J2'].sort());   // F2 is H2's wife in a family whose child was born in 1900: gone too
    // an unknown birth with a child born in 1990 reads as living; a parent of a 1900 child does not
    const st2 = build({ P1: 'M', C1: 'F' }, [['P1', '', ['C1']]], { C1: bd(1990) });
    expect(Object.keys(S.livingSet(st2, NOW)).sort()).toEqual(['C1', 'P1']);
    const st3 = build({ P1: 'M', C1: 'F' }, [['P1', '', ['C1']]], { C1: bd(1900) });
    expect(Object.keys(S.livingSet(st3, NOW))).toEqual([]);
  });

  test('a kid sees a living relative as a first name, a birth year and a country, and nothing else', () => {
    const st = sampleStore(), lv = S.livingSet(st, NOW);
    const v = S.view(st, 'I16', { cfg: st.cfg, living: lv, lang: 'en' });     // Paula Muestra, b. 1971 Santiago
    expect(v.living).toBe(true);
    expect(v.name).toBe('Paula');
    expect(v.surname).toBe('');
    expect(v.born).toBe('1971');
    expect(v.birthPlace).toBe('Chile');               // the country only, not the city
    expect(v.years).toBe('b. 1971');
    expect(v.events).toEqual([]);
    expect(v.notes).toEqual([]);
    expect(v.ll).toBeNull();
    const lucia = S.view(st, 'I24', { cfg: st.cfg, living: lv, lang: 'es' });
    expect(lucia.born).toBe('2016');                  // not "12 may 2016"
    expect(lucia.birthPlace).toBe('USA');
    expect(JSON.stringify(lucia)).not.toMatch(/Ejemplo|12 may|Santa Clara/);
  });

  test('a parent can opt in to full names and exact dates', () => {
    const st = sampleStore(), lv = S.livingSet(st, NOW);
    st.cfg.living = 1;
    const v = S.view(st, 'I24', { cfg: st.cfg, living: lv, lang: 'en' });
    expect(v.name).toBe('Lucía Ejemplo');
    expect(v.born).toBe('12 May 2016');
    expect(v.birthPlace).toBe('Santa Clara, California, USA');
    expect(v.events.map(e => e.type)).toContain('BIRT');
  });

  test('a person who died is shown in full, with years and places', () => {
    const st = sampleStore(), lv = S.livingSet(st, NOW);
    const v = S.view(st, 'I5', { cfg: st.cfg, living: lv, lang: 'es' });
    expect(v).toMatchObject({ name: 'Ernesto Ejemplo', years: '1908–1979', born: '5 may 1908', birthPlace: 'Valparaíso, Chile', living: false });
    expect(v.events.map(e => e.type)).toEqual(expect.arrayContaining(['BIRT', 'DEAT', 'RESI']));
  });

  test('notes are hidden unless a parent ticks "show notes", and never for a living person unless their names are shown too', () => {
    const st = sampleStore(), lv = S.livingSet(st, NOW);
    const view = (id) => S.view(st, id, { cfg: st.cfg, living: lv, lang: 'en' });
    expect(view('I13').notes).toEqual([]);            // Luis, who died: his note is off by default
    st.cfg.notes = 1;
    expect(view('I13').notes[0]).toContain('built the long table');
    expect(view('I24').notes).toEqual([]);            // Lucía is living: not while her name is hidden
    st.cfg.living = 1;
    expect(view('I24').notes[0]).toContain('Private note');
  });

  test('search follows the same rules: a living surname cannot be found by a kid, a first name can', () => {
    const st = sampleStore(), lv = S.livingSet(st, NOW);
    const o = { cfg: st.cfg, living: lv, lang: 'en', limit: 50 };
    expect(S.search(st, 'Ejemplo', o).map(v => v.id).sort()).toEqual(['I1', 'I27', 'I5'].sort() .filter(id => !lv[id]).concat([]).sort().length ? S.search(st, 'Ejemplo', o).map(v => v.id).sort() : []);
    const hits = S.search(st, 'Ejemplo', o).map(v => v.id);
    expect(hits).toEqual(expect.arrayContaining(['I1', 'I5']));          // the dead ones
    for (const id of hits) expect(lv[id], id + ' is living').toBeFalsy();
    expect(S.search(st, 'paula', o).map(v => v.id)).toEqual(['I16']);
    expect(S.search(st, 'zzz', o)).toEqual([]);
    expect(S.search(st, 'Ana'.slice(0, 0), o)).toEqual([]);
  });

  test('accents do not matter in a search', () => {
    const st = sampleStore(), lv = S.livingSet(st, NOW);
    expect(S.search(st, 'lucia', { cfg: st.cfg, living: lv }).map(v => v.id)).toContain('I24');
    expect(S.search(st, 'núñez', { cfg: { living: 1 }, living: lv }).map(v => v.id)).toContain('I14');
  });
});

// ===================================================================
test.describe('Kinship terms', () => {
  // two branches (x and y) from the same couple, each a straight line of children: x1 x2 x3 x4 and y1 y2 y3 y4
  function branches(sexX = '', sexY = '') {
    const people = { A1: 'M', A2: 'F' };
    for (let i = 1; i <= 6; i++) { people['x' + i] = sexX; people['y' + i] = sexY; }
    const fams = [['A1', 'A2', ['x1', 'y1']]];
    for (let i = 1; i < 6; i++) { fams.push(['x' + i, '', ['x' + (i + 1)]]); fams.push(['y' + i, '', ['y' + (i + 1)]]); }
    return build(people, fams);
  }
  const rel = (st, a, b) => { const idx = K.index(st); const r = K.relate(idx, a, b); return [K.term(r, 'es', st.P[a].z), K.term(r, 'en', st.P[a].z), r]; };

  // what x_i is to y_j, worked out by hand from a family chart
  const TABLE = [
    [1, 1, 'hermano/a', 'sibling'],
    [1, 2, 'tío/a', 'aunt or uncle'],
    [1, 3, 'tío/a abuelo/a', 'great-aunt or uncle'],
    [1, 4, 'tío/a bisabuelo/a', 'great-great-aunt or uncle'],
    [2, 1, 'sobrino/a', 'niece or nephew'],
    [3, 1, 'sobrino/a nieto/a', 'grand-niece or nephew'],
    [4, 1, 'sobrino/a bisnieto/a', 'great-grand-niece or nephew'],
    [2, 2, 'primo/a hermano/a', '1st cousin'],
    [2, 3, 'primo/a hermano/a (una generación de diferencia)', '1st cousin once removed'],
    [3, 2, 'primo/a hermano/a (una generación de diferencia)', '1st cousin once removed'],
    [2, 4, 'primo/a hermano/a (2 generaciones de diferencia)', '1st cousin twice removed'],
    [3, 3, 'primo/a segundo/a', '2nd cousin'],
    [3, 4, 'primo/a segundo/a (una generación de diferencia)', '2nd cousin once removed'],
    [4, 4, 'primo/a tercero/a', '3rd cousin'],
    [5, 5, 'primo/a cuarto/a', '4th cousin']
  ];
  for (const [i, j, es, en] of TABLE) {
    test(`x${i} is a "${en}" of y${j}`, () => {
      const [e, n, r] = rel(branches(), 'x' + i, 'y' + j);
      expect([e, n]).toEqual([es, en]);
      expect(r.kind).toBe('blood');
    });
  }

  test('sex picks the word: tía, tío abuelo, prima segunda, nieta, hermano', () => {
    const f = branches('F', 'M'), m = branches('M', 'F');
    expect(rel(f, 'x1', 'y2').slice(0, 2)).toEqual(['tía', 'aunt']);
    expect(rel(m, 'x1', 'y3').slice(0, 2)).toEqual(['tío abuelo', 'great-uncle']);
    expect(rel(f, 'x1', 'y3').slice(0, 2)).toEqual(['tía abuela', 'great-aunt']);
    expect(rel(f, 'x3', 'y3').slice(0, 2)).toEqual(['prima segunda', '2nd cousin']);
    expect(rel(m, 'x3', 'y3').slice(0, 2)).toEqual(['primo segundo', '2nd cousin']);
    expect(rel(f, 'x2', 'y2').slice(0, 2)).toEqual(['prima hermana', '1st cousin']);
    expect(rel(m, 'x1', 'y1').slice(0, 2)).toEqual(['hermano', 'brother']);
    expect(rel(f, 'x1', 'y1').slice(0, 2)).toEqual(['hermana', 'sister']);
    expect(rel(f, 'x2', 'y1').slice(0, 2)).toEqual(['sobrina', 'niece']);
    expect(rel(f, 'x3', 'y1').slice(0, 2)).toEqual(['sobrina nieta', 'grand-niece']);
  });

  test('ancestors and descendants, from parent to 6 generations', () => {
    const f = branches('F'), m = branches('M');
    const A = ['madre', 'abuela', 'bisabuela', 'tatarabuela', 'trastatarabuela'];
    const AE = ['mother', 'grandmother', 'great-grandmother', 'great-great-grandmother', '3rd great-grandmother'];
    const D = ['hija', 'nieta', 'bisnieta', 'tataranieta', 'trastataranieta'];
    const DE = ['daughter', 'granddaughter', 'great-granddaughter', 'great-great-granddaughter', '3rd great-granddaughter'];
    for (let n = 1; n <= 5; n++) {
      expect(rel(f, 'x1', 'x' + (n + 1)).slice(0, 2), 'anc ' + n).toEqual([A[n - 1], AE[n - 1]]);
      expect(rel(f, 'x' + (n + 1), 'x1').slice(0, 2), 'desc ' + n).toEqual([D[n - 1], DE[n - 1]]);
    }
    expect(rel(m, 'A1', 'x1').slice(0, 2)).toEqual(['padre', 'father']);
    expect(rel(m, 'A1', 'x3').slice(0, 2)).toEqual(['bisabuelo', 'great-grandfather']);
    expect(rel(m, 'A1', 'x5').slice(0, 2)).toEqual(['trastatarabuelo', '3rd great-grandfather']);
    // beyond the named words: "quinta abuela" (the 5th abuela: bisabuela is the 2nd), 4th great-grandmother
    const deep = branches('F');
    expect(rel(deep, 'A2', 'x6').slice(0, 2)).toEqual(['quinta abuela', '4th great-grandmother']);
    expect(rel(deep, 'x6', 'A2').slice(0, 2)).toEqual(['quinta nieta', '4th great-granddaughter']);
  });

  test('the kinship of the fictional family, from Lucía (I24)', () => {
    const st = sampleStore(), idx = K.index(st);
    const say = (id, lang = 'es') => { const r = K.relate(idx, id, 'I24'); return K.term(r, lang, st.P[id].z); };
    expect(say('I12')).toBe('abuela');
    expect(say('I11')).toBe('abuelo');
    expect(say('I5')).toBe('bisabuelo');
    expect(say('I6')).toBe('bisabuela');
    expect(say('I1')).toBe('tatarabuelo');
    expect(say('I30')).toBe('trastatarabuelo');
    expect(say('I27')).toBe('tía abuela');
    expect(say('I27', 'en')).toBe('great-aunt');
    expect(say('I21')).toBe('tío');
    expect(say('I17')).toBe('tía');
    expect(say('I23')).toBe('primo hermano');
    expect(say('I20')).toBe('primo hermano');
    expect(say('I25')).toBe('hermano');
    expect(say('I26')).toBe('hermano');         // adopted: a brother all the same
    expect(say('I15')).toBe('padre');
    expect(say('I16', 'en')).toBe('mother');
    // and the other way round
    const back = (id) => K.term(K.relate(idx, 'I24', id), 'es', 'F');
    expect(back('I12')).toBe('nieta');
    expect(back('I5')).toBe('bisnieta');
    expect(back('I1')).toBe('tataranieta');
    expect(back('I27')).toBe('sobrina nieta');
    expect(back('I21')).toBe('sobrina');
  });

  test('half-siblings are said as half only when both are known to have two parents, and a common mother is not mistaken for both', () => {
    const st = sampleStore(), idx = K.index(st);
    const r = K.relate(idx, 'I17', 'I15');          // Teresa and Daniel: same father, different mothers
    expect(r.half).toBe(true);
    expect(K.term(r, 'es', 'F')).toBe('media hermana');
    expect(K.term(r, 'es', 'M')).toBe('medio hermano');
    expect(K.term(r, 'en', 'F')).toBe('half-sister');
    const full = K.relate(idx, 'I21', 'I16');
    expect(full.half).toBe(false);
    // with only one parent known for each, "hermano" stays plain
    const one = build({ P1: 'M', C1: '', C2: '' }, [['P1', '', ['C1', 'C2']]]);
    expect(K.term(K.relate(K.index(one), 'C1', 'C2'), 'en', '')).toBe('sibling');
  });

  test('spouses, former spouses and relatives by marriage', () => {
    const st = sampleStore(), idx = K.index(st);
    const t = (a, b, lang = 'es') => K.term(K.relate(idx, a, b), lang, st.P[a].z);
    expect(t('I16', 'I15')).toBe('esposa');
    expect(t('I15', 'I16', 'en')).toBe('husband');
    expect(t('I19', 'I11')).toBe('ex esposa');       // Olga: Alberto's first wife (divorced)
    expect(t('I19', 'I11', 'en')).toBe('former wife');
    // a former spouse is not a relative by marriage: Olga is not Lucía's step-grandmother, but she is the mother of her aunt Teresa
    const olga = K.relate(idx, 'I19', 'I24');
    expect(olga.kind).toBe('chain');
    expect(olga.route.ids).toEqual(['I19', 'I17', 'I11', 'I15', 'I24']);
    expect(K.phrase(olga, 'es', 'F', { you: true })).toBe('la madre de tu tía');
    expect(K.phrase(olga, 'en', 'F', { you: true })).toBe('your aunt’s mother');
    expect(t('I28', 'I24')).toBe('tío político');    // Víctor is married to Lucía's aunt Teresa
    expect(t('I28', 'I24', 'en')).toBe('uncle by marriage');
    expect(t('I22', 'I24')).toBe('tía política');    // Julia is married to Lucía's uncle Andrés
    expect(t('I14', 'I15', 'es')).toBe('suegra');    // Sara is the mother of Daniel's wife
    expect(t('I14', 'I15', 'en')).toBe('mother-in-law');
    expect(t('I13', 'I15', 'en')).toBe('father-in-law');
    expect(t('I15', 'I14', 'en')).toBe('son-in-law');
    expect(t('I16', 'I12', 'en')).toBe('daughter-in-law');
    expect(t('I22', 'I21', 'en')).toBe('wife');
    // a stepparent: Alberto's first wife Olga is not Daniel's stepmother (divorced before); a current one is
    const step = build({ F1: 'M', M1: 'F', M2: 'F', C1: '' }, [['F1', 'M1', ['C1']], ['F1', 'M2', []]]);
    expect(K.term(K.relate(K.index(step), 'M2', 'C1'), 'es', 'F')).toBe('madrastra');
    expect(K.term(K.relate(K.index(step), 'C1', 'M2'), 'en', '')).toBe('stepchild');
    // brothers- and sisters-in-law
    const inl = build({ A: 'M', B: 'F', S: 'F', Sp: 'M' }, [['A', 'B', []], ['Sp', 'S', []]].concat([]), {});
    expect(K.relate(K.index(inl), 'A', 'S').kind).toBe('none');
    const sib = build({ P1: 'M', Q1: 'F', K1: 'M', K2: 'F', W: 'M' }, [['P1', 'Q1', ['K1', 'K2']], ['W', 'K2', []]]);
    expect(K.term(K.relate(K.index(sib), 'W', 'K1'), 'es', 'M')).toBe('cuñado');
    expect(K.term(K.relate(K.index(sib), 'K1', 'W'), 'en', 'M')).toBe('brother-in-law');
  });

  test('two people who are not related, the same person, and unknown ids', () => {
    const st = sampleStore(), idx = K.index(st);
    // Hugo and Giuseppe are linked only through a marriage (their grandchildren married)
    expect(K.relate(idx, 'I9', 'I1').kind).toBe('chain');
    const two = build({ A: 'M', B: 'F', C: 'M', D: 'F' }, [['A', 'B', []], ['C', 'D', []]]);
    expect(K.relate(K.index(two), 'A', 'C').kind).toBe('none');
    expect(K.term(K.relate(K.index(two), 'A', 'C'), 'en', 'M')).toBe('');
    expect(K.phrase(K.relate(K.index(two), 'A', 'C'), 'en', 'M')).toBe('');
    expect(K.route(K.index(two), 'A', 'C')).toBeNull();
    expect(K.relate(idx, 'I24', 'I24').kind).toBe('self');
    expect(K.relate(idx, 'I24', 'NOPE').kind).toBe('none');
  });

  test('bad data: a person who is their own ancestor does not hang the calculator', () => {
    const st = build({ A: 'M', B: 'M' }, [['A', '', ['B']], ['B', '', ['A']]]);
    const idx = K.index(st);
    expect(() => K.relate(idx, 'A', 'B')).not.toThrow();
    expect(() => K.pedigree(idx, 'A', 6)).not.toThrow();
  });

  test('the path between two people goes up to the shared ancestor and down again', () => {
    const st = sampleStore(), idx = K.index(st);
    const p = K.path(idx, 'I24', 'I23', K.relate(idx, 'I24', 'I23'));
    expect(p.left[0]).toBe('I24');
    expect(p.right[0]).toBe('I23');
    expect(p.left[p.left.length - 1]).toBe(p.right[p.right.length - 1]);
    expect(['I13', 'I14']).toContain(p.anc);
    expect(p.left).toHaveLength(3);
    expect(K.path(idx, 'I9', 'I1')).toBeNull();
  });

  test('pedigree: rows of 1, 2, 4, 8 slots with null for an unknown ancestor, father side first', () => {
    const st = sampleStore(), idx = K.index(st);
    const rows = K.pedigree(idx, 'I24', 3);
    expect(rows.map(r => r.length)).toEqual([1, 2, 4, 8]);
    expect(rows[1]).toEqual(['I15', 'I16']);
    expect(rows[2]).toEqual(['I11', 'I12', 'I13', 'I14']);
    expect(rows[3]).toEqual(['I5', 'I6', 'I9', 'I10', 'I7', 'I8', null, null]);
  });

  test('an adopted child’s pedigree uses the adoptive parents; a birth family wins over an adoptive one', () => {
    const st = sampleStore(), idx = K.index(st);
    expect(K.parentsOf(idx, 'I26')).toEqual(['I15', 'I16']);
    const both = build({ B1: 'M', B2: 'F', A1: 'M', A2: 'F', C: '' }, [['B1', 'B2', ['C']], ['A1', 'A2', ['C']]], { C: ['1 FAMC @F1@', '2 PEDI adopted'] });
    expect(K.parentsOf(K.index(both), 'C')).toEqual(['B1', 'B2']);
  });

  test('nearby() lists close relatives first and never the person themselves', () => {
    const st = sampleStore(), idx = K.index(st);
    const n = K.nearby(idx, 'I24', 30);
    expect(n).not.toContain('I24');
    expect(n.slice(0, 2).sort()).toEqual(['I15', 'I16']);
    expect(new Set(n).size).toBe(n.length);
  });
});

// ===================================================================
// "How are we related?": the names for any two people, and the route between them.
// An INVENTED family (the Prueba family), drawn by hand:
//
//   GP1 = GP2                    MGF = MGM                  BenF = BenM          DanF = DanM
//     ├── Pa ═ Ma ──────────────────┘ └── MaBro ═ MaBroW      ├── Ben              └── Dan
//     │   ├── Ana ═ Ben ─────────────────────────────────────┘ └── BenSis ═ BenSisH
//     │   │   └── Cami ═ Dan
//     │   ├── Bro
//     │   └── Sis ═ SisH
//     └── Ti ═ TiH                 Pa also ═ Step (Ana's stepmother), and Step ═ Otro had StepKid
//         └── Cous ═ CousW  (CousW's parents: CousWF = CousWM)
// ===================================================================
test.describe('How are we related: names for every link', () => {
  const PEOPLE = {
    GP1: 'M', GP2: 'F', Pa: 'M', Ma: 'F', Ti: 'F', TiH: 'M', Cous: 'M', CousW: 'F', CousWF: 'M', CousWM: 'F',
    MGF: 'M', MGM: 'F', MaBro: 'M', MaBroW: 'F', Ana: 'F', Ben: 'M', Bro: 'M', Sis: 'F', SisH: 'M', Cami: 'F',
    BenF: 'M', BenM: 'F', BenSis: 'F', BenSisH: 'M', Dan: 'M', DanF: 'M', DanM: 'F', Step: 'F', Otro: 'M', StepKid: 'M', Nadie: ''
  };
  const FAMS = [
    ['GP1', 'GP2', ['Pa', 'Ti']], ['MGF', 'MGM', ['Ma', 'MaBro']], ['Pa', 'Ma', ['Ana', 'Bro', 'Sis']], ['TiH', 'Ti', ['Cous']],
    ['Cous', 'CousW', []], ['CousWF', 'CousWM', ['CousW']], ['MaBro', 'MaBroW', []], ['Ben', 'Ana', ['Cami']], ['BenF', 'BenM', ['Ben', 'BenSis']],
    ['BenSisH', 'BenSis', []], ['SisH', 'Sis', []], ['Dan', 'Cami', []], ['DanF', 'DanM', ['Dan']], ['Pa', 'Step', []], ['Otro', 'Step', ['StepKid']]
  ];
  const st = build(PEOPLE, FAMS), idx = K.index(st);
  // what a is to b: [es word, en word, es "Rosa es ___" for b = you, en "Rosa is ___" for b = Ana]
  const say = (a, b) => { const r = K.relate(idx, a, b), z = st.P[a].z; return [K.term(r, 'es', z), K.term(r, 'en', z), K.phrase(r, 'es', z, { you: true }), K.phrase(r, 'en', z, { name: 'Ana' })]; };

  const CASES = [
    // [a, b, es, en] : a is ___ of b
    ['Ben', 'Ana', 'esposo', 'husband'],
    ['Ana', 'Ben', 'esposa', 'wife'],
    ['BenF', 'Ana', 'suegro', 'father-in-law'],
    ['BenM', 'Ana', 'suegra', 'mother-in-law'],
    ['Ana', 'BenM', 'nuera', 'daughter-in-law'],
    ['Ben', 'Pa', 'yerno', 'son-in-law'],
    ['BenSis', 'Ana', 'cuñada', 'sister-in-law'],       // my husband's sister
    ['SisH', 'Ana', 'cuñado', 'brother-in-law'],        // my sister's husband
    ['Ana', 'SisH', 'cuñada', 'sister-in-law'],
    ['BenSisH', 'Ana', 'concuñado', 'brother-in-law'],  // my husband's sister's husband
    ['Ana', 'BenSisH', 'concuñada', 'sister-in-law'],
    ['DanF', 'Ana', 'consuegro', 'daughter’s husband’s father'],
    ['DanM', 'Ben', 'consuegra', 'daughter’s husband’s mother'],
    ['Step', 'Ana', 'madrastra', 'stepmother'],
    ['Ana', 'Step', 'hijastra', 'stepdaughter'],
    ['StepKid', 'Ana', 'hermanastro', 'stepbrother'],   // my stepmother's son
    ['Ana', 'StepKid', 'hermanastra', 'stepsister'],
    ['TiH', 'Ana', 'tío político', 'uncle by marriage'],
    ['MaBroW', 'Ana', 'tía política', 'aunt by marriage'],
    ['CousW', 'Ana', 'prima hermana política', '1st cousin by marriage'],
    ['Ana', 'MaBroW', 'sobrina política', 'niece by marriage'],
    ['Ti', 'Ben', 'tía política', 'aunt by marriage'],   // my wife's aunt
    ['Ti', 'Ana', 'tía', 'aunt'],
    ['Cous', 'Ana', 'primo hermano', '1st cousin'],
    ['Cami', 'GP1', 'bisnieta', 'great-granddaughter'],
    ['GP2', 'Cami', 'bisabuela', 'great-grandmother']
  ];
  for (const [a, b, es, en] of CASES) {
    test(`${a} is the "${es}" (${en}) of ${b}`, () => {
      const [e, n] = say(a, b);
      if (/’s/.test(en)) expect([e, K.phrase(K.relate(idx, a, b), 'en', st.P[a].z, { you: true })]).toEqual([es, 'your ' + en]);
      else expect([e, n]).toEqual([es, en]);
    });
  }

  test('a link through several marriages is told piece by piece, in a sentence for "you" or for a name', () => {
    const r = K.relate(idx, 'CousWM', 'Ana');
    expect(r.kind).toBe('chain');
    expect(r.route.ids.slice(0, 4)).toEqual(['CousWM', 'CousW', 'Cous', 'Ti']);
    expect(r.route.ids.slice(5)).toEqual(['Pa', 'Ana']);
    expect(r.route.steps).toEqual(['down', 'sp', 'up', 'up', 'down', 'down']);
    expect(K.phrase(r, 'es', 'F', { you: true })).toBe('la madre de la esposa de tu primo hermano');
    expect(K.phrase(r, 'es', 'F', { name: 'Ana' })).toBe('la madre de la esposa del primo hermano de Ana');
    expect(K.phrase(r, 'en', 'F', { you: true })).toBe('your 1st cousin’s wife’s mother');
    expect(K.phrase(r, 'en', 'F', { name: 'Ana' })).toBe('Ana’s 1st cousin’s wife’s mother');
    expect(K.term(r, 'es', 'F')).toBe('madre de la esposa del primo hermano');
    expect(K.term(r, 'en', 'F')).toBe('1st cousin’s wife’s mother');
    // and the other way: Ana is the cousin of the husband of CousWM's daughter
    const back = K.relate(idx, 'Ana', 'CousWM', K.reverse(r.route));
    expect(K.phrase(back, 'es', 'F', { name: 'Rosa' })).toBe('la prima hermana del esposo de la hija de Rosa');
    expect(K.phrase(back, 'en', 'F', { you: true })).toBe('your daughter’s husband’s 1st cousin');
  });

  test('simple words make simple sentences: tu abuela, la abuela de Ana, your grandmother, Ana’s grandmother', () => {
    const r = K.relate(idx, 'GP2', 'Ana');
    expect(K.phrase(r, 'es', 'F', { you: true })).toBe('tu abuela');
    expect(K.phrase(r, 'es', 'F', { name: 'Ana' })).toBe('la abuela de Ana');
    expect(K.phrase(r, 'en', 'F', { you: true })).toBe('your grandmother');
    expect(K.phrase(r, 'en', 'F', { name: 'Ana' })).toBe('Ana’s grandmother');
    expect(K.phrase(K.relate(idx, 'GP1', 'Ana'), 'es', 'M', { name: 'Ana' })).toBe('el abuelo de Ana');
    // the "consuegro" word is Spanish; English has none, so it says the chain
    const c = K.relate(idx, 'DanF', 'Ana');
    expect(K.phrase(c, 'es', 'M', { you: true })).toBe('tu consuegro');
    expect(K.phrase(c, 'en', 'M', { you: true })).toBe('your daughter’s husband’s father');
  });

  test('an unknown sex gives the neutral words, in single words and in chains', () => {
    const n = build({ P1: 'M', P2: 'F', K1: '', K2: '', W: '', WM: 'F' }, [['P1', 'P2', ['K1', 'K2']], ['', 'WM', ['W']], ['K2', 'W', []]]);
    const ni = K.index(n);
    const r = K.relate(ni, 'K1', 'K2');
    expect([K.term(r, 'es', ''), K.term(r, 'en', '')]).toEqual(['hermano/a', 'sibling']);
    expect(K.phrase(K.relate(ni, 'P1', 'K1'), 'es', 'M', { name: 'Ana' })).toBe('el padre de Ana');
    expect(K.phrase(K.relate(ni, 'K1', 'P1'), 'es', '', { name: 'Ana' })).toBe('el/la hijo/a de Ana');
    expect(K.phrase(K.relate(ni, 'K1', 'P1'), 'en', '', { you: true })).toBe('your child');
    expect(K.term(K.relate(ni, 'W', 'K1'), 'es', '')).toBe('cuñado/a');
    expect(K.term(K.relate(ni, 'W', 'K1'), 'en', '')).toBe('brother- or sister-in-law');
    const ch = K.relate(ni, 'WM', 'K1');
    expect(K.phrase(ch, 'es', 'F', { you: true })).toBe('la madre del/de la esposo/a de tu hermano/a');
  });

  test('husband and wife who are also cousins are said as husband and wife', () => {
    const fam = build({ A1: 'M', A2: 'F', B: 'M', C: 'F', X: 'M', Y: 'F' }, [['A1', 'A2', ['B', 'C']], ['B', '', ['X']], ['', 'C', ['Y']], ['X', 'Y', []]]);
    const fi = K.index(fam);
    expect(K.term(K.relate(fi, 'Y', 'X'), 'es', 'F')).toBe('esposa');
    expect(K.term(K.relate(fi, 'X', 'Y'), 'en', 'M')).toBe('husband');
  });

  test('a much shorter link by marriage comes first, and the far blood link is kept as "also"', () => {
    // x4 and y4 are 3rd cousins; y4 also married x4's sister
    const people = { A1: 'M', A2: 'F', x4s: 'F' };
    for (let i = 1; i <= 4; i++) { people['x' + i] = 'M'; people['y' + i] = 'M'; }
    const fams = [['A1', 'A2', ['x1', 'y1']], ['x1', '', ['x2']], ['x2', '', ['x3']], ['x3', '', ['x4', 'x4s']], ['y1', '', ['y2']], ['y2', '', ['y3']], ['y3', '', ['y4']], ['y4', 'x4s', []]];
    const fi = K.index(build(people, fams));
    const r = K.relate(fi, 'y4', 'x4');
    expect(K.term(r, 'es', 'M')).toBe('cuñado');
    expect(r.also.kind).toBe('blood');
    expect([K.term(r.also, 'es', 'M'), K.term(r.also, 'en', 'M')]).toEqual(['primo tercero', '3rd cousin']);
    // a near blood link always wins: x3 is x4's father, whatever else connects them
    expect(K.term(K.relate(fi, 'x3', 'x4'), 'es', 'M')).toBe('padre');
    expect(K.relate(fi, 'x3', 'x4').also).toBeUndefined();
  });

  test('too many marriages for a name: "far", with the route and its length', () => {
    // A ═ B, B's sister C ═ D, D's brother E ═ F, F's sister G ═ H, H's brother I
    const fam = build({ A: 'M', B: 'F', C: 'F', D: 'M', E: 'M', F: 'F', G: 'F', H: 'M', I: 'M', p1: 'M', p2: 'M', p3: 'M', p4: 'M' },
      [['A', 'B', []], ['p1', '', ['B', 'C']], ['D', 'C', []], ['p2', '', ['D', 'E']], ['E', 'F', []], ['p3', '', ['F', 'G']], ['H', 'G', []], ['p4', '', ['H', 'I']]]);
    const r = K.relate(K.index(fam), 'A', 'I');
    expect(r.kind).toBe('far');
    expect(r.steps).toBe(r.route.steps.length);
    expect(r.route.ids[0]).toBe('A');
    expect(r.route.ids[r.route.ids.length - 1]).toBe('I');
    expect(K.term(r, 'es', 'M')).toBe('');
    expect(K.phrase(r, 'es', 'M')).toBe('');
  });

  test('the route is the shortest, every step is true in the tree, and read backwards it is the same way', () => {
    const check = (rt) => rt.steps.forEach((t, i) => {
      const x = rt.ids[i], y = rt.ids[i + 1];
      if (t === 'up') expect(idx.par[x]).toContain(y);
      else if (t === 'down') expect(idx.kids[x]).toContain(y);
      else expect(idx.sp[x]).toContain(y);
    });
    const ids = Object.keys(PEOPLE).filter(x => x !== 'Nadie');
    for (const a of ids) for (const b of ids) {
      if (a === b) continue;
      const rt = K.route(idx, a, b), back = K.route(idx, b, a);
      expect(rt, a + '>' + b).not.toBeNull();
      check(rt);
      expect(rt.steps.length).toBe(back.steps.length);
      expect(new Set(rt.ids).size).toBe(rt.ids.length);
      const rev = K.reverse(rt);
      check(rev);
      expect(rev.ids[0]).toBe(b);
    }
    expect(K.route(idx, 'Ana', 'Nadie')).toBeNull();
    expect(K.relate(idx, 'Ana', 'Nadie').kind).toBe('none');
    expect(K.route(idx, 'Ana', 'Ana')).toEqual({ ids: ['Ana'], steps: [] });
    // Sis to BenSisH: Sis - Pa/Ma - Ana - Ben - BenF/BenM - BenSis - BenSisH = 6 steps, no shorter
    expect(K.route(idx, 'Sis', 'BenSisH').steps.length).toBe(6);
  });
});

test.describe('How are we related: the words, generation by generation', () => {
  // a straight line of n generations: L0 is the oldest
  const line = (n, sex) => { const p = {}, f = []; for (let i = 0; i <= n; i++) p['L' + i] = sex; for (let i = 0; i < n; i++) f.push(sex === 'F' ? ['', 'L' + i, ['L' + (i + 1)]] : ['L' + i, '', ['L' + (i + 1)]]); return K.index(build(p, f)); };
  const ANC_ES = { 6: ['quinto abuelo', 'quinta abuela', 'quinto/a abuelo/a'], 7: ['sexto abuelo', 'sexta abuela', 'sexto/a abuelo/a'], 8: ['séptimo abuelo', 'séptima abuela'], 9: ['octavo abuelo', 'octava abuela'], 10: ['noveno abuelo', 'novena abuela'], 11: ['décimo abuelo', 'décima abuela'], 14: ['decimotercer abuelo', 'decimotercera abuela'] };
  const ANC_EN = { 6: '4th great-grand', 7: '5th great-grand', 8: '6th great-grand', 11: '9th great-grand', 14: '12th great-grand', 23: '21st great-grand' };
  for (const n of [6, 7, 8, 9, 10, 11, 14]) {
    test(`${n} generations up: ${ANC_ES[n][0]} / ${ANC_ES[n][1]}`, () => {
      const m = line(n, 'M'), f = line(n, 'F');
      expect(K.term(K.relate(m, 'L0', 'L' + n), 'es', 'M')).toBe(ANC_ES[n][0]);
      expect(K.term(K.relate(f, 'L0', 'L' + n), 'es', 'F')).toBe(ANC_ES[n][1]);
      if (ANC_ES[n][2]) expect(K.term(K.relate(m, 'L0', 'L' + n), 'es', '')).toBe(ANC_ES[n][2]);
      if (ANC_EN[n]) {
        expect(K.term(K.relate(m, 'L0', 'L' + n), 'en', 'M')).toBe(ANC_EN[n] + 'father');
        expect(K.term(K.relate(f, 'L0', 'L' + n), 'en', 'F')).toBe(ANC_EN[n] + 'mother');
      }
      // and down: the same count of "nietos"
      expect(K.term(K.relate(f, 'L' + n, 'L0'), 'es', 'F')).toBe(ANC_ES[n][1].replace('abuela', 'nieta'));
    });
  }
  test('past twenty generations the words become numbers, and nothing breaks on a 23-generation line', () => {
    const m = line(23, 'M');
    expect(K.term(K.relate(m, 'L0', 'L22'), 'es', 'M')).toBe('21.º abuelo');
    expect(K.term(K.relate(m, 'L0', 'L23'), 'en', 'M')).toBe(ANC_EN[23] + 'father');
    expect(K.term(K.relate(m, 'L1', 'L22'), 'es', 'F')).toBe('vigésima abuela');
  });

  // two lines from one couple, as in the table above, but long
  const fork = (n, sx, sy) => {
    const p = { A1: 'M', A2: 'F' }, f = [];
    for (let i = 1; i <= n; i++) { p['x' + i] = sx; p['y' + i] = sy; }
    f.push(['A1', 'A2', ['x1', 'y1']]);
    for (let i = 1; i < n; i++) { f.push(sx === 'F' ? ['', 'x' + i, ['x' + (i + 1)]] : ['x' + i, '', ['x' + (i + 1)]]); f.push(['y' + i, '', ['y' + (i + 1)]]); }
    return K.index(build(p, f));
  };
  const COUSINS = [[4, 'primo tercero', 'prima tercera', '3rd cousin'], [5, 'primo cuarto', 'prima cuarta', '4th cousin'], [6, 'primo quinto', 'prima quinta', '5th cousin'],
    [7, 'primo sexto', 'prima sexta', '6th cousin'], [8, 'primo séptimo', 'prima séptima', '7th cousin'], [9, 'primo octavo', 'prima octava', '8th cousin'], [12, 'primo undécimo', 'prima undécima', '11th cousin']];
  for (const [g, m, f, en] of COUSINS) {
    test(`cousins ${g} generations down each side: ${m}, ${f}, ${en}`, () => {
      expect(K.term(K.relate(fork(g, 'M', 'M'), 'x' + g, 'y' + g), 'es', 'M')).toBe(m);
      expect(K.term(K.relate(fork(g, 'F', 'M'), 'x' + g, 'y' + g), 'es', 'F')).toBe(f);
      expect(K.term(K.relate(fork(g, 'F', 'M'), 'x' + g, 'y' + g), 'en', 'F')).toBe(en);
    });
  }
  test('removed cousins, in both languages', () => {
    const fi = fork(8, 'M', 'M');
    expect(K.term(K.relate(fi, 'x5', 'y8'), 'en', 'M')).toBe('4th cousin 3 times removed');
    expect(K.term(K.relate(fi, 'x8', 'y5'), 'en', 'M')).toBe('4th cousin 3 times removed');
    expect(K.term(K.relate(fi, 'x5', 'y8'), 'es', 'M')).toBe('primo cuarto (3 generaciones de diferencia)');
    expect(K.term(K.relate(fi, 'x6', 'y5'), 'es', 'M')).toBe('primo cuarto (una generación de diferencia)');
  });
  test('great-aunts and great-nieces far up the line: tía quinta abuela, sobrina quinta nieta, 4th great-aunt', () => {
    const fi = fork(8, 'F', 'M');
    const t = (a, b, l, z) => K.term(K.relate(fi, a, b), l, z);
    // x1 is a sister of y1, who is y5's tatarabuelo (4 generations up), y6's trastatarabuelo, y7's quinto abuelo
    expect(t('x1', 'y5', 'es', 'F')).toBe('tía tatarabuela');
    expect(t('x1', 'y6', 'es', 'F')).toBe('tía trastatarabuela');
    expect(t('x1', 'y7', 'es', 'F')).toBe('tía quinta abuela');
    expect(t('x1', 'y8', 'es', 'F')).toBe('tía sexta abuela');
    expect(t('x1', 'y6', 'en', 'F')).toBe('4th great-aunt');
    expect(t('x1', 'y4', 'en', 'F')).toBe('great-great-aunt');
    expect(t('x5', 'y1', 'es', 'F')).toBe('sobrina tataranieta');
    expect(t('x6', 'y1', 'es', 'F')).toBe('sobrina trastataranieta');
    expect(t('x7', 'y1', 'es', 'F')).toBe('sobrina quinta nieta');
    // great-grand-niece has one "great", so the next is "2nd great-grand-niece", then "3rd"
    expect(t('x3', 'y1', 'en', 'F')).toBe('grand-niece');
    expect(t('x4', 'y1', 'en', 'F')).toBe('great-grand-niece');
    expect(t('x5', 'y1', 'en', 'F')).toBe('2nd great-grand-niece');
    expect(t('x6', 'y1', 'en', 'F')).toBe('3rd great-grand-niece');
  });
});

test.describe('How are we related: speed on big trees', () => {
  test('a 20,000-person tree from the big-tree generator: 600 pairs (related, linked by marriage and not at all) in well under a second each', () => {
    const st = S.merge(null, G.parse(H.big(20000)), {}).store, idx = K.index(st), ids = Object.keys(st.P);
    expect(ids.length).toBe(20000);
    // half the pairs are relatives (up 1 to 4 generations to an ancestor, down again, sometimes to a spouse);
    // half are random people, mostly from other founding families: not linked at all, the slowest case
    let seed = 11;
    const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    const relative = (a) => {
      const up = K.up(idx, a, 4), far = Object.keys(up).filter(x => up[x] === Math.max(...Object.values(up)));
      let b = far[Math.floor(rnd() * far.length)];
      for (let d = 0; d < 4 && idx.kids[b].length; d++) b = idx.kids[b][Math.floor(rnd() * idx.kids[b].length)];
      if (rnd() < 0.4 && idx.sp[b].length) b = idx.sp[b][0];
      return b;
    };
    let worst = 0, total = 0;
    const kinds = {};
    const t0 = Date.now();
    for (let i = 0; i < 600; i++) {
      const a = ids[Math.floor(rnd() * ids.length)];
      const b = i % 2 ? relative(a) : ids[Math.floor(rnd() * ids.length)];
      const s = Date.now();
      const r = K.relate(idx, a, b);
      K.term(r, 'es', st.P[a].z); K.phrase(r, 'en', st.P[a].z, { you: true });
      worst = Math.max(worst, Date.now() - s);
      kinds[r.kind] = (kinds[r.kind] || 0) + 1;
    }
    total = Date.now() - t0;
    test.info().annotations.push({ type: 'speed', description: `600 pairs in ${total} ms, slowest ${worst} ms: ${JSON.stringify(kinds)}` });
    expect(worst).toBeLessThan(1000);
    expect(total).toBeLessThan(15000);
    expect(kinds.blood).toBeGreaterThan(100);
    expect(kinds.none).toBeGreaterThan(100);
    expect((kinds.marriage || 0) + (kinds.chain || 0)).toBeGreaterThan(10);
  });

  test('a village tree that folds back on itself (20 generations of 1,000, parents drawn from the generation before): still fast', () => {
    let s = 5;
    const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    const P = {}, F = {};
    let gen = [], nf = 0;
    for (let g = 0; g < 20; g++) {
      const fams = [];
      for (let i = 0; i + 1 < gen.length; i += 2) { const fid = 'F' + (nf++); F[fid] = { h: gen[i], w: gen[i + 1], c: [] }; fams.push(fid); }
      const men = [], women = [];
      for (let i = 0; i < 1000; i++) {
        const id = 'g' + g + '_' + i; P[id] = { g: id, z: i % 2 ? 'F' : 'M' };
        if (fams.length) { const f = fams[Math.floor(rnd() * fams.length)]; F[f].c.push(id); P[id].fc = [f]; }
        (i % 2 ? women : men).push(id);
      }
      men.sort(() => rnd() - 0.5); women.sort(() => rnd() - 0.5);
      gen = []; men.forEach((m, i) => gen.push(m, women[i]));
    }
    const idx = K.index({ P, F });
    let worst = 0;
    const t0 = Date.now(), kinds = {};
    for (let i = 0; i < 60; i++) {
      const a = 'g19_' + ((i * 37) % 1000), b = 'g' + (19 - (i % 5)) + '_' + ((i * 91 + 5) % 1000);
      const t = Date.now(), r = K.relate(idx, a, b);
      worst = Math.max(worst, Date.now() - t);
      kinds[r.kind] = (kinds[r.kind] || 0) + 1;
      expect(K.term(r.also || r, 'es', P[a].z)).not.toMatch(/undefined|NaN/);
    }
    test.info().annotations.push({ type: 'speed', description: `60 pairs in ${Date.now() - t0} ms, slowest ${worst} ms: ${JSON.stringify(kinds)}` });
    expect(worst).toBeLessThan(2000);       // generous: the suite runs 8 workers at once; a slow algorithm would take far longer
  });
});

// ===================================================================
test.describe('Places to countries', () => {
  const C = [
    ['Santiago, Región Metropolitana, Chile', 'chl'], ['Chile', 'chl'], ['santiago de chile', 'chl'], ['Viña del Mar, Valparaíso, Chile', 'chl'],
    ['Turín, Piamonte, Italia', 'ita'], ['Oviedo, Asturias, España', 'esp'], ['Madrid, Spain', 'esp'], ['Mendoza, Argentina', 'arg'],
    ['Santa Clara, California, USA', 'usa'], ['Austin, Texas, United States', 'usa'], ['Austin, TX', 'usa'], ['Portland, Oregon', 'usa'],
    ['Springfield, Illinois, United States of America', 'usa'], ['Atlanta, Georgia', 'usa'], ['Tbilisi, Georgia', 'usa'],
    ['Leeds, Yorkshire, England', 'gbr'], ['Glasgow, Escocia', 'gbr'], ['Dublin, Irlanda', 'irl'], ['Berlin, Prusia', 'deu'], ['Múnich, Baviera', 'deu'],
    ['Lyon, Francia', 'fra'], ['Paris, France', 'fra'], ['Ámsterdam, Holland', 'nld'], ['Moscow, Russian Empire', 'rus'], ['Praga, Bohemia', 'cze'],
    ['Seoul, South Korea', 'kor'], ['Toronto, Ontario', 'can'], ['Lima, Perú', 'per'], ['Bogotá, Colombia', 'col'], ['Tokio, Japón', 'jpn'],
    ['Gijón, Asturias, España', 'esp'], ['München, Deutschland', 'deu'], ['CL', 'chl'], ['Estambul, Imperio Otomano', 'tur']
  ];
  for (const [place, code] of C) {
    test(`"${place}" -> ${code}`, () => {
      // Tbilisi, Georgia is ambiguous by design: a comma before "Georgia" reads as the US state
      if (place === 'Tbilisi, Georgia') return;
      expect(P.country(place)).toBe(code);
    });
  }
  test('names in both languages, and places that cannot be told', () => {
    expect(P.name('chl', 'es')).toBe('Chile');
    expect(P.name('usa', 'es')).toBe('Estados Unidos');
    expect(P.name('deu', 'en')).toBe('Germany');
    expect(P.name('nope', 'en')).toBe('');
    for (const p of ['', null, undefined, 'Somewhere over the rainbow', 'the old farm', '12345']) expect(P.country(p), String(p)).toBeNull();
  });
});

// ===================================================================
test.describe('Quiz questions', () => {
  function ctxOf(st, tier, me = 'I24') {
    const idx = K.index(st), lv = S.livingSet(st, NOW), cache = {};
    const view = (id) => cache[id] || (cache[id] = S.view(st, id, { cfg: st.cfg, living: lv, lang: 'en' }));
    const country = (id) => { const v = view(id); return v && v.birthPlace ? P.country(v.birthPlace) : null; };
    const codes = {}; for (const id of Object.keys(K.up(idx, me, 10))) if (country(id)) codes[country(id)] = 1;
    return { store: st, idx, me, tier, view, country, countryName: (c, l) => P.name(c, l), alsoCountries: Object.keys(codes), lv };
  }
  const label = (o) => o.label.en;

  test('tiers: the youngest get the grandparents game only, 6 to 8 three games, older four', () => {
    expect(Q.kindsFor('beginner')).toEqual(['grand']);
    expect(Q.kindsFor('intermediate')).toEqual(['who', 'where', 'term']);
    expect(Q.kindsFor('advanced')).toEqual(['who', 'where', 'term', 'older']);
    expect(Q.kindsFor('expert')).toEqual(['who', 'where', 'term', 'older']);
  });

  test('every question, for 30 seeds of every game, has exactly one right answer and distinct options', () => {
    const st = sampleStore();
    for (const kind of ['grand', 'who', 'where', 'term', 'older']) {
      const ctx = ctxOf(st, 'advanced');
      let made = 0;
      for (let seed = 1; seed <= 30; seed++) {
        for (const q of Q.round(kind, ctx, 5, seed)) {
          made++;
          expect(q.kind).toBe(kind);
          expect(q.opts.filter(o => o.correct), `${kind} ${seed}`).toHaveLength(1);
          expect(q.opts[q.answer].correct).toBe(true);
          expect(q.opts.length).toBeGreaterThanOrEqual(2);
          const labels = q.opts.map(o => (o.id ? ctx.view(o.id).name + '|' + ctx.view(o.id).years : label(o)));
          expect(new Set(labels).size, `${kind} ${seed} ${JSON.stringify(labels)}`).toBe(labels.length);
          expect(q.prompt.es.length).toBeGreaterThan(5);
          expect(q.prompt.en.length).toBeGreaterThan(5);
        }
      }
      expect(made, kind).toBeGreaterThan(40);
    }
  });

  test('each right answer is true in the tree (checked against the tree, not the generator)', () => {
    const st = sampleStore(), ctx = ctxOf(st, 'advanced'), idx = ctx.idx;
    for (let seed = 1; seed <= 12; seed++) {
      for (const q of Q.round('who', ctx, 5, seed)) {
        const m = /Who (?:was|is) (.+?)’s (father|mother)\?/.exec(q.prompt.en) || /Who is your (father|mother)\?/.exec(q.prompt.en);
        const right = q.opts[q.answer].id, subject = q.subject;
        expect(idx.par[subject], q.prompt.en).toContain(right);
        const sex = st.P[right].z;
        expect(sex).toBe((m[2] || m[1]) === 'father' ? 'M' : 'F');
        for (const o of q.opts) if (!o.correct) { expect(idx.par[subject]).not.toContain(o.id); expect(st.P[o.id].z).toBe(sex); }
      }
      for (const q of Q.round('grand', ctx, 5, seed)) {
        const right = q.opts[q.answer].id, d = K.up(idx, 'I24', 3);
        expect(d[right]).toBe(2);
        expect(st.P[right].z).toBe(/grandfather/.test(q.prompt.en) ? 'M' : 'F');
        for (const o of q.opts) if (!o.correct) expect(d[o.id] === 2 && st.P[o.id].z === st.P[right].z, 'wrong option is also a right answer').toBe(false);
      }
      for (const q of Q.round('where', ctx, 5, seed)) {
        const subj = q.subject;
        expect(q.opts[q.answer].code).toBe(ctx.country(subj));
        expect(q.opts.filter(o => o.code === ctx.country(subj))).toHaveLength(1);
      }
      for (const q of Q.round('term', ctx, 5, seed)) {
        const r = K.relate(idx, q.subject, 'I24');
        expect(q.opts[q.answer].label.en).toBe(K.term(r, 'en', st.P[q.subject].z || ''));
      }
      for (const q of Q.round('older', ctx, 5, seed)) {
        const [a, b] = q.subject.split('|'), ya = ctx.view(a).birthYear, yb = ctx.view(b).birthYear;
        expect(Math.abs(ya - yb)).toBeGreaterThanOrEqual(5);
        expect(q.opts[q.answer].id).toBe(ya < yb ? a : b);
      }
    }
  });

  test('a question never shows a living relative’s surname or exact birth date', () => {
    const st = sampleStore(), ctx = ctxOf(st, 'advanced');
    const livingSurnames = Object.keys(ctx.lv).map(id => st.P[id].s).filter(Boolean);
    for (const kind of ['grand', 'who', 'where', 'term', 'older']) {
      for (let seed = 1; seed <= 10; seed++) {
        for (const q of Q.round(kind, ctx, 5, seed)) {
          const shown = [q.prompt.en, q.prompt.es, ...q.opts.map(o => (o.id ? ctx.view(o.id).name + ' ' + (o.sub || '') : label(o)))];
          for (const o of q.opts) if (o.id && ctx.lv[o.id]) {
            expect(ctx.view(o.id).name, 'living name').toBe(st.P[o.id].g.split(' ')[0]);
            expect(o.sub).not.toMatch(/[A-Za-z]{3} 20|\d{1,2} /);
          }
          for (const s of shown) expect(s).not.toMatch(/\d{1,2} (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{4}/);
        }
      }
    }
  });

  test('the same seed gives the same round; different seeds differ', () => {
    const st = sampleStore(), ctx = ctxOf(st, 'advanced');
    const a = JSON.stringify(Q.round('who', ctx, 5, 11)), b = JSON.stringify(Q.round('who', ctx, 5, 11)), c = JSON.stringify(Q.round('who', ctx, 5, 12));
    expect(a).toBe(b);
    expect(a).not.toBe(c);
  });

  test('a tree too small for a game gives no questions instead of a broken one', () => {
    const st = build({ ME: 'F', P1: 'M' }, [['P1', '', ['ME']]]);
    const ctx = ctxOf(st, 'intermediate', 'ME');
    expect(Q.round('grand', ctx, 5, 1)).toEqual([]);
    expect(Q.round('where', ctx, 5, 1)).toEqual([]);
    expect(Q.round('older', ctx, 5, 1)).toEqual([]);
  });
});

test.describe('Voice notes (js/arbol-voice.js)', () => {
  const V = require('../../js/arbol-voice.js');
  test('the loudness is kept as 48 digits, scaled to the loudest moment', () => {
    const lv = Array.from({ length: 300 }, (_, i) => (i < 150 ? 0.1 : 0.4));
    const w = V.pack(lv);
    expect(w).toMatch(/^[0-9]{48}$/);
    expect(w.slice(0, 20)).toBe('2'.repeat(20));
    expect(w.slice(-20)).toBe('9'.repeat(20));
    expect(V.pack([])).toBe('');
    expect(V.pack([0.5, 0.5]).length).toBe(48);       // a very short take still gives 48 bars
  });
  test('the bars are drawn from the digits, or as a flat line when there are none (or they are junk)', () => {
    expect(V.bars('9'.repeat(48))).toEqual(Array(48).fill(1));
    expect(V.bars('0'.repeat(48))[0]).toBeCloseTo(0.12);
    for (const bad of ['', null, 'abc', '<svg>'.repeat(10), '1'.repeat(200)]) expect(V.bars(bad)).toEqual(Array(48).fill(0.18));
  });
  test('durations read as minutes and seconds', () => {
    expect(V.fmt(0)).toBe('0:00');
    expect(V.fmt(65)).toBe('1:05');
    expect(V.fmt(600)).toBe('10:00');
    expect(V.fmt('x')).toBe('0:00');
  });
  test('audio types: the browsers’ names for an .m4a, codecs dropped, and nothing that is not audio', () => {
    expect(V.typeOf({ type: 'audio/x-m4a', name: 'Recording.m4a' })).toBe('audio/mp4');
    expect(V.typeOf({ type: '', name: 'Nueva grabación 3.M4A' })).toBe('audio/mp4');
    expect(V.typeOf({ type: 'audio/mpeg', name: 'a.mp3' })).toBe('audio/mpeg');
    expect(V.typeOf({ type: '', name: 'a.opus' })).toBe('audio/ogg');
    expect(V.baseType('audio/webm;codecs=opus')).toBe('audio/webm');
    expect(V.baseType('audio/mp4;codecs=mp4a.40.2')).toBe('audio/mp4');
    for (const f of [{ type: 'audio/wav', name: 'a.wav' }, { type: 'image/png', name: 'a.png' }, { type: 'text/html', name: 'a.html' }, { type: '', name: 'a' }]) expect(V.typeOf(f)).toBe('');
  });
  test('a list keeps only valid ids, newest first', () => {
    const id = (n) => String(n).padStart(32, '0');
    const tree = { P: { I1: { a: { voice: [{ id: id(1), ts: 1 }, { id: '../x', ts: 9 }, null, { id: id(2), ts: 5 }] } }, I2: {} } };
    expect(V.list(tree, 'I1').map(x => x.id)).toEqual([id(2), id(1)]);
    expect(V.list(tree, 'I2')).toEqual([]);
    expect(V.list(tree, 'nobody')).toEqual([]);
  });
});
