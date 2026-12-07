// @ts-check
// js/recuerdos-engine.js: the rules of Recuerdos shared by the page and the
// server: names marked "(revisar)", folding accents, the order of memories
// with partial and unknown dates, the timeline by decade and year, the
// filters (combined, with counts) and their address, and the hub's "Un día
// como hoy". Every memory, person and place is invented.
const { test, expect } = require('@playwright/test');
const R = require('../../js/recuerdos-engine.js');

const mem = (id, kind, date, o = {}) => Object.assign({ id, kind, date, title: id, lead: '', summary: '', place: '', people: [], tags: [], cover: null, open: {} }, o);
const d = (y, m, dd, approx) => ({ y, m: m || null, d: dd || null, approx: !!approx, label: '' });

test('names: "(revisar)" is a marker, not part of the name', () => {
  expect(R.parseName('Diego (revisar)')).toEqual({ name: 'Diego', unsure: true });
  expect(R.parseName('  Tía Marta (REVISAR) ')).toEqual({ name: 'Tía Marta', unsure: true });
  expect(R.parseName('Pedro')).toEqual({ name: 'Pedro', unsure: false });
  expect(R.personKey('José (revisar)')).toBe(R.personKey('jose'));
  expect(R.fold('Ñipas  ÁRBOL')).toBe('nipas arbol');
});

test('order: newest first, a missing month or day sorts as the start of its period, unknown years last', () => {
  const list = [
    mem('v-a', 'video', d(1994)),
    mem('v-b', 'video', d(1994, 3)),
    mem('v-c', 'video', d(1994, 1, 4)),
    mem('v-d', 'video', d(null), { open: { tape: 'cinta-02', start: 50 } }),
    mem('v-e', 'video', d(1994, 1)),
    mem('a-f', 'album', d(2003, 12, 24)),
    mem('v-g', 'video', d(null), { open: { tape: 'cinta-01', start: 900 } }),
    mem('v-h', 'video', d(null), { open: { tape: 'cinta-01', start: 10 } }),
    mem('r-' + 'a'.repeat(32), 'recording', d(1994, 1, 4))
  ];
  expect(R.sortMemories(list).map(m => m.id)).toEqual(['a-f', 'v-b', 'v-c', 'r-' + 'a'.repeat(32), 'v-e', 'v-a', 'v-h', 'v-g', 'v-d']);
  // 1994 (no month) sorts as 1 January 1994: after 4 January, and level with January (video first)
  expect(R.dateKey(d(1994))).toBe(R.dateKey(d(1994, 1, 1)));
  expect(R.dateKey(d(null))).toBeNull();
});

test('timeline: decades and years, newest first; undated apart', () => {
  const tl = R.timeline([mem('v-a', 'video', d(1987, 5)), mem('v-b', 'video', d(1994)), mem('v-c', 'video', d(1999, 2)), mem('v-d', 'video', d(null)), mem('a-e', 'album', d(2021, 1, 2))]);
  expect(tl.decades.map(x => x.decade)).toEqual([2020, 1990, 1980]);
  expect(tl.decades[1].years.map(y => y.y)).toEqual([1999, 1994]);
  expect(tl.undated.map(m => m.id)).toEqual(['v-d']);
});

test('date words', () => {
  expect(R.dateLabel(d(1994, 1, 4), 'es')).toBe('4 de enero de 1994');
  expect(R.dateLabel(d(1994, 1), 'es')).toBe('Enero de 1994');
  expect(R.dateLabel(d(1994), 'es')).toBe('1994');
  expect(R.dateLabel(d(1994, 1, null, true), 'es')).toBe('Hacia enero de 1994');
  expect(R.dateLabel(d(1994, 1, 4), 'en')).toBe('January 4, 1994');
  expect(R.dateLabel(null, 'es')).toBe('Sin fecha');
  expect(R.fromIso('2022-12')).toEqual({ y: 2022, m: 12, d: null, approx: false });
});

test('filters combine; search ignores accents and "(revisar)"; counts are by the other filters', () => {
  const list = [
    mem('v-1', 'video', d(1994), { title: 'Asado en el campo', place: 'Ñipas', people: ['Ana', 'Diego (revisar)'], tags: ['verano'] }),
    mem('v-2', 'video', d(1995), { title: 'Navidad', place: 'Santiago', people: ['Ana', 'Luis'], tags: ['navidad'] }),
    mem('a-3', 'album', d(2010), { title: 'Paseo', place: 'Ñipas', people: ['Diego'], tags: ['verano', 'paseo'] }),
    mem('v-4', 'video', d(1996), { title: 'Cumpleaños', summary: 'La torta de chocolate', place: 'Lago Azul', people: ['Luis'], tags: ['cumpleaños'] })
  ];
  const run = (f) => list.filter(m => R.matches(m, R.normFilters(f))).map(m => m.id);
  expect(run({ q: 'nipas' })).toEqual(['v-1', 'a-3']);
  expect(run({ q: 'CHOCOLATE torta' })).toEqual(['v-4']);
  expect(run({ q: 'revisar' })).toEqual([]);
  expect(run({ person: 'diego' })).toEqual(['v-1', 'a-3']);
  expect(run({ person: 'Diego', tag: 'verano', kind: 'video' })).toEqual(['v-1']);
  expect(run({ place: 'ñipas', tag: 'paseo' })).toEqual(['a-3']);
  const f = R.facets(list, { tag: 'verano' });
  expect(f.kind).toEqual({ video: 1, album: 1, recording: 0 });
  expect(f.person).toEqual([{ key: 'ana', name: 'Ana', n: 1 }, { key: 'diego', name: 'Diego', n: 2 }].sort((a, b) => b.n - a.n));
  // the tag list itself counts as if no tag were picked
  expect(f.tag.map(t => [t.name, t.n])).toEqual([['verano', 2], ['cumpleaños', 1], ['navidad', 1], ['paseo', 1]]);
  expect(f.place.map(t => [t.name, t.n])).toEqual([['Ñipas', 2]]);
});

test('the filters in the address, and back', () => {
  const q = R.writeQuery({ q: ' asado ', kind: 'video', person: 'Diego', place: 'Ñipas', tag: '' });
  expect(q).toBe('?q=asado&tipo=videos&persona=Diego&lugar=%C3%91ipas');
  expect(R.readQuery(q)).toEqual({ q: 'asado', kind: 'video', person: 'Diego', place: 'Ñipas', tag: '' });
  expect(R.readQuery('?tipo=nada&persona=' + 'x'.repeat(200))).toMatchObject({ kind: '', person: 'x'.repeat(80) });
  expect(R.writeQuery({})).toBe('');
});

test('"Un día como hoy": the same day, else the same month, else one of the day', () => {
  const list = [
    mem('v-dia', 'video', d(1994, 12, 7)),
    mem('v-dia-aprox', 'video', d(1990, 12, 7, true)),
    mem('a-mes', 'album', d(2001, 12)),
    mem('v-otro', 'video', d(1999, 6, 1)),
    mem('v-hoy', 'video', d(2026, 12, 7)),     // this year: not a memory of "a day like today"
    mem('v-nada', 'video', d(null))
  ];
  expect(R.pickToday(list, '2026-12-07')).toEqual({ id: 'v-dia', mode: 'day', years: 32 });
  // an approximate day only counts for the month
  const month = R.pickToday(list, '2026-12-08');
  expect(month.mode).toBe('month');
  expect(['v-dia', 'v-dia-aprox', 'a-mes']).toContain(month.id);
  // the same pick all day, another on another day
  const picks = new Set();
  for (let i = 1; i <= 3; i++) picks.add(R.pickToday(list, '2026-12-1' + i).id);
  expect(picks.size).toBeGreaterThan(1);
  expect(R.pickToday(list, '2026-12-08')).toEqual(R.pickToday(list.slice().reverse(), '2026-12-08'));
  // no memory of March: one of the day from all of them
  const any = R.pickToday(list, '2027-03-02');
  expect(any.mode).toBe('any');
  expect(list.map(m => m.id)).toContain(any.id);
  // 29 February is remembered on the 28th in other years
  expect(R.pickToday([mem('v-bis', 'video', d(1996, 2, 29)), mem('v-feb', 'video', d(1997, 2, 10))], '2027-02-28')).toEqual({ id: 'v-bis', mode: 'day', years: 31 });
  expect(R.pickToday([], '2026-12-07')).toBeNull();
});

test('clock and minutes', () => {
  expect(R.clock(4780)).toBe('1:19:40');
  expect(R.clock(245)).toBe('4:05');
  expect(R.clock(0)).toBe('0:00');
  expect(R.minutes(560)).toBe(9);
  expect(R.minutes(10)).toBe(1);
  expect(R.MEMORY_ID.test('v-cinta-04-01')).toBe(true);
  expect(R.MEMORY_ID.test('a-navidad_2022')).toBe(true);
  expect(R.MEMORY_ID.test('r-' + 'f'.repeat(32))).toBe(true);
  for (const bad of ['v-', 'x-abc', 'v-Cinta', 'v-../x', 'r-123', 'a-' + 'a'.repeat(41)]) expect(R.MEMORY_ID.test(bad), bad).toBe(false);
});
