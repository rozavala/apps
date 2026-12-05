// @ts-check
// js/navidad-engine.js: the Christmas play's logic (Navidad on
// apps.rozavala.com): ages on the day, costume progress, who says what,
// "Mis líneas" and the practice cues. And vps/family-kin.js, the
// "yourself and your own kids" rule shared by Tenis and Navidad. Plain
// Node: no page. Every person, role and line is invented.
const { test, expect } = require('@playwright/test');
const E = require('../../js/navidad-engine.js');
const kin = require('../../vps/family-kin.js');

const ROLES = [
  { id: 'maria', name: 'María', group: 'familia', art: 'maria', member: 'p000000000001', costume: [{ id: 'velo', text: 'velo azul' }, { id: 'tunica', text: 'túnica blanca' }] },
  { id: 'jose', name: 'José', group: 'familia', art: 'jose', member: 'p000000000002', costume: [{ id: 'baston', text: 'bastón' }] },
  { id: 'rey1', name: 'Rey Melchor', group: 'reyes', art: 'rey', member: 'p000000000002', costume: [{ id: 'corona', text: 'corona' }, { id: 'capa', text: 'capa roja' }, { id: 'regalo', text: 'regalo' }] },
  { id: 'pas1', name: 'Pastor 1', group: 'pastores', art: 'pastor', member: 'p000000000003', costume: [] },
  { id: 'pas2', name: 'Pastor 2', group: 'pastores', art: 'pastor', member: null, costume: [{ id: 'baston', text: 'bastón' }] },
  { id: 'ang', name: 'Ángel', group: 'angeles', art: 'angel', member: 'p000000000004', costume: [{ id: 'alas', text: 'alas' }] }
];
// An invented short nativity script.
const SCRIPT = [
  { id: 's1', type: 'scene', roles: [], groups: [], label: '', text: 'Escena 1: El camino', lyrics: '' },
  { id: 'd1', type: 'stage', roles: [], groups: [], label: '', text: 'María y José caminan despacio.', lyrics: '' },
  { id: 'l1', type: 'line', roles: ['jose'], groups: [], label: '', text: 'Ya falta poco para llegar.', lyrics: '' },
  { id: 'l2', type: 'line', roles: ['maria'], groups: [], label: '', text: 'Estoy cansada, José.', lyrics: '' },
  { id: 'l3', type: 'line', roles: ['maria', 'jose'], groups: [], label: '', text: '¡Miren, una estrella!', lyrics: '' },
  { id: 's2', type: 'scene', roles: [], groups: [], label: '', text: 'Escena 2: El campo', lyrics: '' },
  { id: 'l4', type: 'line', roles: ['pas1'], groups: [], label: '', text: '¿Qué es esa luz?', lyrics: '' },
  { id: 'd2', type: 'stage', roles: [], groups: [], label: '', text: 'Entra el ángel.', lyrics: '' },
  { id: 'l5', type: 'line', roles: ['ang'], groups: [], label: '', text: 'No tengan miedo.', lyrics: '' },
  { id: 'l6', type: 'line', roles: [], groups: ['pastores'], label: 'Pastores restantes', text: '¡Vamos a verlo!', lyrics: '' },
  { id: 'c1', type: 'song', roles: [], groups: ['pastores', 'angeles'], label: '', text: 'Canción de los pastores', lyrics: 'La la la' },
  { id: 'l7', type: 'line', roles: ['rey1'], groups: [], label: '', text: 'Traigo un regalo.', lyrics: '' }
];

test.describe('ages on the day of the play', () => {
  test('whole years on the event date; none without a birth year', () => {
    expect(E.ageOn({ m: 12, d: 24, y: 2019 }, '2026-12-24')).toBe(7);     // a birthday on the day counts
    expect(E.ageOn({ m: 12, d: 25, y: 2019 }, '2026-12-24')).toBe(6);     // the day after does not yet
    expect(E.ageOn({ m: 12, d: 30, y: 2010 }, '2026-12-31')).toBe(16);    // the same child, a later date
    expect(E.ageOn({ m: 2, d: 29, y: 2016 }, '2026-12-24')).toBe(10);
    expect(E.ageOn({ m: 3, d: 4 }, '2026-12-24')).toBeNull();
    expect(E.ageOn(null, '2026-12-24')).toBeNull();
    expect(E.ageOn({ m: 3, d: 4, y: 2030 }, '2026-12-24')).toBeNull();    // not born yet
    expect(E.ageOn({ m: 3, d: 4, y: 2019 }, 'soon')).toBeNull();
  });
  test('days and times are checked strictly', () => {
    expect(E.validDay('2026-12-24')).toBe(true);
    expect(E.validDay('2026-02-30')).toBe(false);
    expect(E.validDay('24/12/2026')).toBe(false);
    expect(E.validTime('13:30')).toBe(true);
    expect(E.validTime('24:00')).toBe(false);
    expect(E.validTime('9:30')).toBe(false);
    expect(E.localDay('America/Santiago', new Date('2026-12-24T02:30:00Z'))).toBe('2026-12-23');
  });
});

test.describe('costumes', () => {
  test('progress of one role: ticked items, what is missing, a role with no list is not complete', () => {
    expect(E.progress(ROLES[2], { items: { corona: 'listo', capa: 'falta' } })).toEqual({ done: 1, total: 3, complete: false, missing: ['capa roja', 'regalo'], closet: [] });
    expect(E.progress(ROLES[2], { items: { corona: 'listo', capa: 'listo', regalo: 'listo' } }).complete).toBe(true);
    expect(E.progress(ROLES[2], undefined)).toEqual({ done: 0, total: 3, complete: false, missing: ['corona', 'capa roja', 'regalo'], closet: [] });
    expect(E.progress(ROLES[3], undefined)).toEqual({ done: 0, total: 0, complete: false, missing: [], closet: [] });
    // an item id that is not on the list does not count
    expect(E.progress(ROLES[1], { items: { otro: 'listo' } }).done).toBe(0);
  });
  test('the summary: how many costumes are complete and what each still lacks', () => {
    const costume = {
      maria: { items: { velo: 'listo', tunica: 'listo' } },
      jose: { items: { baston: 'listo' } },
      rey1: { items: { corona: 'listo' } },
      pas2: { items: {} }
    };
    const s = E.summary(ROLES, costume);
    expect(s).toEqual({
      roles: 6, withList: 5, complete: 2,
      missing: [
        { role: 'rey1', name: 'Rey Melchor', items: ['capa roja', 'regalo'] },
        { role: 'pas2', name: 'Pastor 2', items: ['bastón'] },
        { role: 'ang', name: 'Ángel', items: ['alas'] }
      ],
      closet: []
    });
  });
  test('the closet: "Lo saco de …" is not done yet, nor missing; with no closet set it is missing again', () => {
    const entry = { items: { corona: 'closet', capa: 'listo', regalo: 'falta' } };
    expect(E.progress(ROLES[2], entry, true)).toEqual({ done: 1, total: 3, complete: false, missing: ['regalo'], closet: ['corona'] });
    expect(E.progress(ROLES[2], entry, false)).toEqual({ done: 1, total: 3, complete: false, missing: ['corona', 'regalo'], closet: [] });
    // all from the closet: nothing missing, still not complete
    const all = { items: { corona: 'closet', capa: 'closet', regalo: 'closet' } };
    expect(E.progress(ROLES[2], all, true)).toMatchObject({ done: 0, complete: false, missing: [] });
    const costume = {
      maria: { items: { velo: 'listo', tunica: 'listo' } },
      jose: { items: { baston: 'closet' } },
      rey1: all,
      pas2: { items: { baston: 'closet' } }
    };
    expect(E.summary(ROLES, costume, true)).toEqual({
      roles: 6, withList: 5, complete: 1,
      missing: [{ role: 'ang', name: 'Ángel', items: ['alas'] }],
      closet: [
        { role: 'jose', name: 'José', items: ['bastón'] },
        { role: 'rey1', name: 'Rey Melchor', items: ['corona', 'capa roja', 'regalo'] },
        { role: 'pas2', name: 'Pastor 2', items: ['bastón'] }
      ]
    });
    const none = E.summary(ROLES, costume, false);
    expect(none.closet).toEqual([]);
    expect(none.missing.map(m => m.role)).toEqual(['jose', 'rey1', 'pas2', 'ang']);
  });
});

test.describe('my lines and the practice cues', () => {
  test('a member\'s roles; a line of several roles and a group line count for each of them', () => {
    expect(E.rolesOf(ROLES, 'p000000000002')).toEqual(['jose', 'rey1']);
    expect(E.rolesOf(ROLES, 'p999999999999')).toEqual([]);
    expect(E.rolesOf(ROLES, null)).toEqual([]);
    const l3 = SCRIPT[4], l6 = SCRIPT[9], c1 = SCRIPT[10];
    expect(E.isTheirs(l3, ['maria'], ROLES)).toBe(true);
    expect(E.isTheirs(l3, ['jose'], ROLES)).toBe(true);
    expect(E.isTheirs(l3, ['ang'], ROLES)).toBe(false);
    expect(E.isTheirs(l6, ['pas2'], ROLES)).toBe(true);           // every shepherd, by group
    expect(E.isTheirs(l6, ['maria'], ROLES)).toBe(false);
    expect(E.isTheirs(c1, ['ang'], ROLES)).toBe(true);
    expect(E.isTheirs(SCRIPT[0], ['maria'], ROLES)).toBe(false);  // a scene heading is nobody's line
    expect(E.isTheirs(SCRIPT[1], ['maria'], ROLES)).toBe(false);  // nor is a stage direction
  });
  test('who speaks: role names, a group, or the script\'s own label', () => {
    expect(E.whoOf(SCRIPT[4], ROLES)).toEqual({ label: '', names: ['María', 'José'], groups: [] });
    expect(E.whoOf(SCRIPT[9], ROLES)).toEqual({ label: 'Pastores restantes', names: [], groups: ['pastores'] });
    expect(E.whoOf({ type: 'line', roles: ['gone'], groups: [] }, ROLES).names).toEqual([]);
  });
  test('"Pablo tiene 6 líneas": lines and songs counted for one person\'s roles', () => {
    expect(E.count(SCRIPT, ['jose', 'rey1'], ROLES)).toEqual({ lines: 3, songs: 0 });
    expect(E.count(SCRIPT, ['maria'], ROLES)).toEqual({ lines: 2, songs: 0 });
    expect(E.count(SCRIPT, ['pas1'], ROLES)).toEqual({ lines: 2, songs: 1 });
    expect(E.count(SCRIPT, ['ang'], ROLES)).toEqual({ lines: 1, songs: 1 });
    expect(E.count(SCRIPT, [], ROLES)).toEqual({ lines: 0, songs: 0 });
  });
  test('practice: the cue is the line before (whoever says it); the first line of the play has none', () => {
    const jose = E.practice(SCRIPT, ['jose'], ROLES);
    expect(jose.map(c => c.item.id)).toEqual(['l1', 'l3']);
    expect(jose[0].cue).toBeNull();                               // José opens the play
    expect(jose[0].scene).toBe('Escena 1: El camino');
    expect(jose[0].stage).toEqual(['María y José caminan despacio.']);
    expect(jose[1].cue && jose[1].cue.item.id).toBe('l2');        // María says the line before
    const maria = E.practice(SCRIPT, ['maria'], ROLES);
    expect(maria.map(c => [c.item.id, c.cue && c.cue.item.id])).toEqual([['l2', 'l1'], ['l3', 'l2']]);  // her own line can be the cue
    const ang = E.practice(SCRIPT, ['ang'], ROLES);
    expect(ang.map(c => [c.item.id, c.cue && c.cue.item.id])).toEqual([['l5', 'l4'], ['c1', 'l6']]);
    expect(ang[0].stage).toEqual(['Entra el ángel.']);            // the directions between the cue and the line
    expect(ang[0].scene).toBe('Escena 2: El campo');
    // a group line: Pastor 2 has no line of his own, only the shepherds' ones
    expect(E.practice(SCRIPT, ['pas2'], ROLES).map(c => [c.item.id, c.cue && c.cue.item.id])).toEqual([['l6', 'l5'], ['c1', 'l6']]);
    // the cue across a scene heading is still the line before
    expect(E.practice(SCRIPT, ['pas1'], ROLES)[0].cue.item.id).toBe('l3');
    // a song is a cue too
    expect(E.practice(SCRIPT, ['rey1'], ROLES)[0].cue.item.id).toBe('c1');
    expect(E.practice([], ['maria'], ROLES)).toEqual([]);
  });
});

test.describe('yourself and your own kids (vps/family-kin.js, Tenis and Navidad)', () => {
  // Pedro (T2) is the father of Sofía (6), Camila (15, signs in), Martín (18, signs in) and Lucas (25, does not sign in).
  const people = [
    { id: 'pedro', treeId: 'T2', parents: ['T1'], signsIn: true, age: 46 },
    { id: 'sofia', treeId: 'T3', parents: ['T2', 'T5'], signsIn: false, age: 6 },
    { id: 'camila', treeId: 'T9', parents: ['T2'], signsIn: true, age: 15 },
    { id: 'martin', treeId: 'T8', parents: ['T2'], signsIn: true, age: 18 },
    { id: 'lucas', treeId: 'T10', parents: ['T2'], signsIn: false, age: 25 },
    { id: 'sinedad', treeId: 'T11', parents: ['T2'], signsIn: true, age: null },
    { id: 'tomas', treeId: 'T6', parents: ['T5x'], signsIn: false, age: 10 },
    { id: 'suelto', treeId: null, parents: [], signsIn: false, age: 5 }
  ];
  test('self, kids under 18 or who don\'t sign in; not grown kids who sign in, nor anyone else\'s', () => {
    expect([...kin.ownAndKids({ id: 'pedro', treeId: 'T2' }, people)].sort()).toEqual(['camila', 'lucas', 'pedro', 'sofia']);
    // the adult age is the app's (Tenis has its own setting)
    expect([...kin.ownAndKids({ id: 'pedro', treeId: 'T2' }, people, 21)].sort()).toEqual(['camila', 'lucas', 'martin', 'pedro', 'sofia']);
    // without a tree person: only oneself
    expect([...kin.ownAndKids({ id: 'pedro' }, people)]).toEqual(['pedro']);
    // someone not on the roster: nobody
    expect([...kin.ownAndKids({ id: 'nadie', treeId: 'T7' }, people)]).toEqual([]);
    expect(kin.ADULT_AGE).toBe(18);
  });
});
