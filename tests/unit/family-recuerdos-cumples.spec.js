// @ts-check
// Recuerdos: a person's birthdays on tape ("Sus cumpleaños") and their first
// moment on tape ("Primera vez en cinta"). The rules (js/recuerdos-engine.js:
// what reads as a birthday, the 10-day window around the birthday, across
// 1 January, month-only dates, split moments, an admin's birthdayOf, moments
// set apart, ages only from an exact birth year), the tape check of
// birthdayOf, what buildAll gives each person, and the server through
// vps/family-site.js on a bare http server (127.0.0.1, a random port) over a
// temporary folder: the list and the admin's moment editor. Every person,
// tree id, date, tape and place is invented.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const zlib = require('zlib');
const FS = require('../../vps/family-site.js');
const access = require('../../vps/cf-access.js');
const FA = require('../helpers/fake-access.js');
const RC = require('../../vps/family-recuerdos.js');
const TREE_MOD = require('../../vps/family-tree.js');
const E = require('../../js/recuerdos-engine.js');

const REPO = path.join(__dirname, '..', '..');
const ADMIN = 'organiza@example.com';
const ANA = 'ana.prueba@example.com';
const key = FA.makeKey('cumples');
const R = '/api/family/recuerdos';

// I1 born 3 January 1988 (birthdays across New Year), I2 a birthday without a year (ABT),
// I3 only a birth year, I4 born 29 February 1992, I5 a guest in the tree, I6 born 15 July 1960
const TREE = {
  v: 1, imp: null, cfg: { map: {} },
  P: {
    I1: { g: 'Tomás', s: 'Inventado', e: [['BIRT', '3 JAN 1988']] },
    I2: { g: 'Clara', s: 'Ejemplo', e: [['BIRT', 'ABT 12 MAY 1950']] },
    I3: { g: 'Bruno', s: 'Muestra', e: [['BIRT', '1990']] },
    I4: { g: 'Lía', s: 'Prueba', e: [['BIRT', '29 FEB 1992']] },
    I5: { g: 'Otto', s: 'Visita', e: [['BIRT', '10 OCT 1985']] },
    I6: { g: 'Marta', s: 'Ficticia', e: [['BIRT', '15 JUL 1960']] }
  },
  F: {}
};
const tomas = { name: 'Tomás', tree: 'I1' };
const seg = (id, start, date, o) => Object.assign({ id, start, end: start + 100, date, people: [tomas], tags: ['cumpleaños'], summary: 'Una fiesta inventada.' }, o || {});
const TAPE = {
  v: 1, id: 'cinta-07', title: 'Cinta 7', duration: 9000,
  segments: [
    // 28 December 1994: near his 3 January 1995 birthday (7 years), across New Year
    seg('cinta-07-01', 0, { y: 1994, m: 12, d: 28 }),
    // the same party in two parts: one card (the first part)
    seg('cinta-07-02', 100, { y: 1996, m: 1, d: 5 }),
    seg('cinta-07-02-b', 200, { y: 1996, m: 1, d: 5 }),
    // month only, same month: counts
    seg('cinta-07-03', 300, { y: 1999, m: 1 }),
    // a birthday tag but far from his birthday: not his
    seg('cinta-07-04', 400, { y: 1997, m: 3, d: 20 }),
    // near, but not a birthday (no tag, no word in the title)
    seg('cinta-07-05', 500, { y: 1998, m: 1, d: 2 }, { tags: ['verano'] }),
    // the title says so, no tag
    seg('cinta-07-06', 600, { y: 2000, m: 1, d: 8 }, { tags: [], title: 'El cumple de Tomás' }),
    // an admin says it is nobody's birthday
    seg('cinta-07-07', 700, { y: 2001, m: 1, d: 3 }, { birthdayOf: [] }),
    // an admin says it is his, though nothing else says so
    seg('cinta-07-08', 800, { y: 2002, m: 6, d: 1 }, { tags: [], birthdayOf: ['I1'] }),
    // set apart: still a card, carrying its group
    seg('cinta-07-09', 900, { y: 2003, m: 1, d: 4 }, { aparte: 'viajes-papas' }),
    // not sure it is him: not counted by the rule
    seg('cinta-07-10', 1000, { y: 2004, m: 1, d: 3 }, { people: [{ name: 'Tomás', tree: 'I1', unsure: true }] }),
    // his earliest moment: 10 August 1990 (he is 2), no birthday
    seg('cinta-07-11', 1100, { y: 1990, m: 8, d: 10 }, { tags: ['playa'] }),
    // Lía (29 February) on 1 March 1995 and Clara (no birth year) on 14 May 1980
    seg('cinta-07-12', 1200, { y: 1995, m: 3, d: 1 }, { people: [{ name: 'Lía', tree: 'I4' }] }),
    seg('cinta-07-13', 1300, { y: 1980, m: 5, d: 14 }, { people: [{ name: 'Clara', tree: 'I2' }] }),
    // Bruno (a birth year only) and the guest Otto at a birthday-tagged party
    seg('cinta-07-14', 1400, { y: 1995, m: 10, d: 10 }, { people: [{ name: 'Bruno', tree: 'I3' }, { name: 'Otto', tree: 'I5' }] }),
    // Marta: only an approximate year-only date, then a month-level one in July
    seg('cinta-07-15', 1500, { y: 1965, approx: true }, { people: [{ name: 'Marta', tree: 'I6' }], tags: [] }),
    seg('cinta-07-16', 1600, { y: 1970, m: 7 }, { people: [{ name: 'Marta', tree: 'I6' }], tags: [] })
  ]
};

function build(tape, roster) {
  const ix = TREE_MOD.indexTree(TREE);
  const r = RC.checkTape(tape, tape.id, 2026);
  return RC.buildAll({ tapes: [r.tape], roster: roster || [], person: (id) => ix.people.get(id) || null });
}

test('what reads as a birthday: a tag (cumpleaños, cumple, birthday) or the title; not the summary alone', () => {
  const m = (o) => Object.assign({ title: '', tags: [], summary: '' }, o);
  expect(E.isBirthdayMoment(m({ tags: ['Cumpleaños'] }))).toBe(true);
  expect(E.isBirthdayMoment(m({ tags: ['cumpleanos'] }))).toBe(true);
  expect(E.isBirthdayMoment(m({ tags: ['cumple'] }))).toBe(true);
  expect(E.isBirthdayMoment(m({ tags: ['cumpleaños de la abuela'] }))).toBe(true);
  expect(E.isBirthdayMoment(m({ tags: ['Birthday'] }))).toBe(true);
  expect(E.isBirthdayMoment(m({ title: 'Cumpleaños número 7' }))).toBe(true);
  expect(E.isBirthdayMoment(m({ title: 'El cumple de Tomás' }))).toBe(true);
  expect(E.isBirthdayMoment(m({ title: 'Se cumplen los planes' }))).toBe(false);
  expect(E.isBirthdayMoment(m({ tags: ['verano'], summary: 'Hablan de un cumpleaños.' }))).toBe(false);
  expect(E.isBirthdayMoment(null)).toBe(false);
});

test('the window: 10 days either side, across 1 January, a month-only date in the same month, 29 February', () => {
  const b = { m: 1, d: 3 };
  expect(E.birthdayNear({ y: 1994, m: 12, d: 24 }, b)).toBe(1995);   // 10 days before
  expect(E.birthdayNear({ y: 1994, m: 12, d: 23 }, b)).toBe(null);   // 11 days before
  expect(E.birthdayNear({ y: 1995, m: 1, d: 13 }, b)).toBe(1995);    // 10 days after
  expect(E.birthdayNear({ y: 1995, m: 1, d: 14 }, b)).toBe(null);
  expect(E.birthdayNear({ y: 1995, m: 1 }, b)).toBe(1995);
  expect(E.birthdayNear({ y: 1994, m: 12 }, b)).toBe(null);          // a month-only date: only its own month
  expect(E.birthdayNear({ y: 1995 }, b)).toBe(null);
  expect(E.birthdayNear(null, b)).toBe(null);
  // a 25 December birthday seen on 2 January: last year's
  expect(E.birthdayNear({ y: 1996, m: 1, d: 2 }, { m: 12, d: 25 })).toBe(1995);
  // 29 February: 28 February in a year without one; 1 March 1995 is a day after
  expect(E.birthdayNear({ y: 1995, m: 3, d: 1 }, { m: 2, d: 29 })).toBe(1995);
  expect(E.birthdayNear({ y: 1996, m: 3, d: 10 }, { m: 2, d: 29 })).toBe(1996);
  expect(E.birthdayNear({ y: 1996, m: 3, d: 11 }, { m: 2, d: 29 })).toBe(null);
  expect(E.birthdayNear({ y: 1995, m: 3, d: 1 }, null)).toBe(null);
  expect(E.BDAY_WINDOW).toBe(10);
});

test('ages: only from an exact birth date, never from an unknown year', () => {
  const b = { m: 1, d: 3, y: 1988 };
  expect(E.ageAt({ y: 1990, m: 8, d: 10 }, b)).toBe(2);
  expect(E.ageAt({ y: 1991, m: 1, d: 2 }, b)).toBe(2);
  expect(E.ageAt({ y: 1991, m: 1, d: 3 }, b)).toBe(3);
  expect(E.ageAt({ y: 1991, m: 1 }, b)).toBe(null);   // the birthday's month without a day: not sure
  expect(E.ageAt({ y: 1991, m: 2 }, b)).toBe(3);
  expect(E.ageAt({ y: 1991 }, b)).toBe(null);
  expect(E.ageAt({ y: 1991, m: 8, d: 1 }, { m: 1, d: 3 })).toBe(null);
  expect(E.ageAt({ y: 1980, m: 8, d: 1 }, b)).toBe(null);   // before they were born
});

test('the tape check: birthdayOf kept as tree ids; anything else logged and left out', () => {
  const one = (v) => RC.checkTape({ v: 1, segments: [{ id: 's-1', start: 0, birthdayOf: v }] }, 't', 2026);
  expect(one(['I1', 'I2', 'I1']).tape.segments[0].birthdayOf).toEqual(['I1', 'I2']);
  expect(one([]).tape.segments[0].birthdayOf).toEqual([]);
  expect(one(undefined).tape.segments[0].birthdayOf).toBe(null);
  expect(one(null).tape.segments[0].birthdayOf).toBe(null);
  const bad = one(['I1', 'p0123456789ab', 7]);
  expect(bad.tape.segments[0].birthdayOf).toEqual(['I1']);
  expect(bad.problems.length).toBe(2);
  const notList = one('I1');
  expect(notList.tape.segments[0].birthdayOf).toBe(null);
  expect(notList.problems).toEqual(['segment 1 (s-1): birthdayOf is not a list of tree ids; ignored']);
});

test('a person\'s birthdays: the rule, split parts, the override, set apart, ages', () => {
  const b = build(TAPE);
  const t = b.persons['t:I1'];
  expect(t.cumples).toEqual([
    { id: 'v-cinta-07-01', y: 1995, age: 7 },
    { id: 'v-cinta-07-02', y: 1996, age: 8 },
    { id: 'v-cinta-07-03', y: 1999, age: 11 },
    { id: 'v-cinta-07-06', y: 2000, age: 12 },
    { id: 'v-cinta-07-08', y: 2002, age: 14 },
    { id: 'v-cinta-07-09', y: 2003, age: 15, aparte: 'viajes-papas' }
  ]);
  // his first moment on tape, and how old he was
  expect(t.first).toEqual({ id: 'v-cinta-07-11', y: 1990, age: 2 });
  // the birthday itself is never sent
  expect(JSON.stringify(b.persons)).not.toMatch(/bday|"m":|"d":/);
  // 29 February: a day after, in a year without one; an age
  expect(b.persons['t:I4'].cumples).toEqual([{ id: 'v-cinta-07-12', y: 1995, age: 3 }]);
  // a birthday without a birth year: the card, no age; and no age on the first line
  expect(b.persons['t:I2'].cumples).toEqual([{ id: 'v-cinta-07-13', y: 1980 }]);
  expect(b.persons['t:I2'].first).toEqual({ id: 'v-cinta-07-13', y: 1980 });
  // only a birth year: no birthday, no list; the first line without an age
  expect(b.persons['t:I3'].cumples).toBe(undefined);
  expect(b.persons['t:I3'].first).toEqual({ id: 'v-cinta-07-14', y: 1995 });
  // an approximate year-only date is still the earliest one; marked, no age
  expect(b.persons['t:I6'].first).toEqual({ id: 'v-cinta-07-15', y: 1965, approx: true });
  expect(b.persons['t:I6'].cumples).toBe(undefined);   // no birthday tag
});

test('guests and roster-only people: no birthdays, no error', () => {
  const roster = [
    { id: 'p0000000000a1', name: 'Otto Visita', treeId: 'I5', guest: true },
    { id: 'p0000000000b2', name: 'Vecina Inventada' }
  ];
  const tape = JSON.parse(JSON.stringify(TAPE));
  tape.segments.push(seg('cinta-07-17', 1700, { y: 1996, m: 10, d: 12 }, { people: [{ name: 'Vecina', member: 'p0000000000b2' }, { name: 'Otto', tree: 'I5' }] }));
  const b = build(tape, roster);
  expect(b.persons['t:I5']).toMatchObject({ tree: 'I5' });
  expect(b.persons['t:I5'].cumples).toBe(undefined);
  expect(b.persons['t:I5'].first).toEqual({ id: 'v-cinta-07-14', y: 1995 });
  expect(b.persons['m:p0000000000b2'].cumples).toBe(undefined);
  expect(b.persons['m:p0000000000b2'].first).toEqual({ id: 'v-cinta-07-17', y: 1996 });
  // a key that is not a tree person's never has a list
  expect(E.cumplesOf(b.memories, 'm:p0000000000b2', { m: 10, d: 12 }, {})).toEqual([]);
  expect(E.firstOnTape(b.memories, 'nadie', null)).toBe(null);
});

test('an override for someone without a birthday in the tree still shows, without an age', () => {
  const tape = { v: 1, id: 'cinta-08', segments: [seg('cinta-08-01', 0, { y: 1997, m: 4, d: 2 }, { people: [{ name: 'Bruno', tree: 'I3' }], birthdayOf: ['I3'] })] };
  expect(build(tape).persons['t:I3'].cumples).toEqual([{ id: 'v-cinta-08-01', y: 1997 }]);
});

test.describe('the server', () => {
  test.describe.configure({ mode: 'serial' });
  /** @type {any} */ let jwks;
  /** @type {any} */ let S;
  test.beforeAll(async () => {
    jwks = await FA.jwksServer([key]);
    const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'family-cumples-'));
    const put = (rel, data) => { const f = path.join(dataDir, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, typeof data === 'string' ? data : JSON.stringify(data, null, 1)); };
    const d = zlib.gzipSync(Buffer.from(JSON.stringify(TREE))).toString('base64');
    put('_household/family_tree_1.json', JSON.stringify({ i: 1, ts: 7, d }));
    put('_household/family_tree.json', JSON.stringify({ v: 2, ts: 7, parts: 1, enc: 'gzip64', len: d.length, people: 6 }));
    put('_recuerdos/videos/cinta-07.json', TAPE);
    const verifier = access.createVerifier({ team: FA.TEAM, aud: FA.AUD, certsUrl: jwks.url });
    const server = http.createServer(FS.createHandler({ openDoor: true, dataDir, rootDir: REPO, verifier, admins: [ADMIN], log: () => {}, now: () => new Date('2026-12-07T20:00:00Z'), activity: { flushMs: -1 } }));
    await new Promise(r => server.listen(0, '127.0.0.1', () => r(null)));
    const base = 'http://127.0.0.1:' + /** @type {any} */ (server.address()).port;
    const json = async (method, url, as, body) => {
      const h = { 'cf-access-jwt-assertion': FA.sign(key, { email: as }) };
      if (body !== undefined) h['content-type'] = 'application/json';
      const r = await fetch(base + url, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
      return { status: r.status, body: await r.json().catch(() => null) };
    };
    S = { json, dataDir, close: async () => { await new Promise(r => server.close(r)); fs.rmSync(dataDir, { recursive: true, force: true }); } };
    await json('GET', '/api/me', ADMIN);
    await json('PUT', '/api/family/config', ADMIN, { apps: { recuerdos: true } });
    await json('POST', '/api/family/members', ADMIN, { treeId: 'I1', email: ANA });
    await json('GET', '/api/me', ANA);
  });
  test.afterAll(async () => { await S.close(); await new Promise(r => jwks.server.close(r)); });

  test('the list gives each person their birthdays and first moment (never the birthday itself)', async () => {
    const r = await S.json('GET', R, ANA);
    expect(r.status).toBe(200);
    expect(r.body.persons['t:I1'].cumples.map(c => c.id)).toEqual(['v-cinta-07-01', 'v-cinta-07-02', 'v-cinta-07-03', 'v-cinta-07-06', 'v-cinta-07-08', 'v-cinta-07-09']);
    expect(r.body.persons['t:I1'].first).toEqual({ id: 'v-cinta-07-11', y: 1990, age: 2 });
    for (const p of Object.values(r.body.persons)) expect(Object.keys(p)).not.toContain('bday');
    for (const m of r.body.memories) expect(Object.keys(m)).not.toContain('birthdayOf');
  });

  test('the moment editor: birthdayOf read, set, emptied and taken away; checked; admins only', async () => {
    let r = await S.json('GET', R + '/moments/cinta-07-08', ADMIN);
    expect(r.body.moment.birthdayOf).toEqual(['I1']);
    expect((await S.json('GET', R + '/moments/cinta-07-01', ADMIN)).body.moment.birthdayOf).toBe(null);
    // nobody's: the card goes
    r = await S.json('PUT', R + '/moments/cinta-07-01', ADMIN, { birthdayOf: [] });
    expect(r.status).toBe(200);
    expect(r.body.persons['t:I1'].cumples.map(c => c.id)).not.toContain('v-cinta-07-01');
    let file = JSON.parse(fs.readFileSync(path.join(S.dataDir, '_recuerdos/videos/cinta-07.json'), 'utf8'));
    expect(file.segments[0].birthdayOf).toEqual([]);
    // back to the rule
    r = await S.json('PUT', R + '/moments/cinta-07-01', ADMIN, { birthdayOf: null });
    expect(r.body.persons['t:I1'].cumples[0].id).toBe('v-cinta-07-01');
    file = JSON.parse(fs.readFileSync(path.join(S.dataDir, '_recuerdos/videos/cinta-07.json'), 'utf8'));
    expect('birthdayOf' in file.segments[0]).toBe(false);
    // Lía's moment is Tomás's too, an admin says: his 1995 birthday has a card already (one a birthday)
    r = await S.json('PUT', R + '/moments/cinta-07-12', ADMIN, { birthdayOf: ['I1', 'I4', 'I1'] });
    expect(r.status).toBe(200);
    expect(r.body.moment.birthdayOf).toEqual(['I1', 'I4']);
    expect(r.body.persons['t:I4'].cumples).toEqual([{ id: 'v-cinta-07-12', y: 1995, age: 3 }]);
    expect(r.body.persons['t:I1'].cumples.filter(c => c.y === 1995)).toEqual([{ id: 'v-cinta-07-01', y: 1995, age: 7 }]);
    // a moment far from his birthday made his: a card of its own year
    r = await S.json('PUT', R + '/moments/cinta-07-04', ADMIN, { birthdayOf: ['I1'] });
    expect(r.body.persons['t:I1'].cumples.find(c => c.id === 'v-cinta-07-04')).toEqual({ id: 'v-cinta-07-04', y: 1997, age: 9 });
    // checked
    for (const bad of ['I1', [7], ['x'], ['I99'], new Array(41).fill('I1')]) {
      const b = await S.json('PUT', R + '/moments/cinta-07-12', ADMIN, { birthdayOf: bad });
      expect(b.status, JSON.stringify(bad).slice(0, 20)).toBe(400);
    }
    // a moment's other fields keep it
    r = await S.json('PUT', R + '/moments/cinta-07-12', ADMIN, { place: 'Plaza Inventada' });
    expect(r.body.moment.birthdayOf).toEqual(['I1', 'I4']);
    // not an admin
    expect((await S.json('PUT', R + '/moments/cinta-07-12', ANA, { birthdayOf: [] })).status).toBe(404);
  });
});
