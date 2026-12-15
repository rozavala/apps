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
  const ana = { key: 't:I1', name: 'Ana', unsure: false }, diego = { key: 't:I4', name: 'Diego', unsure: false }, luis = { key: 'm:p0000000000aa', name: 'Luis', unsure: false };
  const list = [
    mem('v-1', 'video', d(1994), { title: 'Asado en el campo', place: 'Ñipas', people: [ana, { name: 'Diego', unsure: true }, { name: 'Tía Marta', unsure: false }], tags: ['verano'] }),
    mem('v-2', 'video', d(1995), { title: 'Navidad', place: 'Santiago', people: [ana, luis], tags: ['navidad'] }),
    mem('a-3', 'album', d(2010), { title: 'Paseo', place: 'Ñipas', people: [diego], tags: ['verano', 'paseo'] }),
    mem('v-4', 'video', d(1996), { title: 'Cumpleaños', summary: 'La torta de chocolate', place: 'Lago Azul', people: [luis], tags: ['cumpleaños'] }),
    // an older list's plain names still read
    mem('v-5', 'video', d(1997), { title: 'Vieja', people: ['Pedro (revisar)'] })
  ];
  const run = (f) => list.filter(m => R.matches(m, R.normFilters(f))).map(m => m.id);
  expect(run({ q: 'nipas' })).toEqual(['v-1', 'a-3']);
  expect(run({ q: 'CHOCOLATE torta' })).toEqual(['v-4']);
  expect(run({ q: 'revisar' })).toEqual([]);
  // free-text names are found by the search
  expect(run({ q: 'tia marta' })).toEqual(['v-1']);
  expect(run({ q: 'pedro' })).toEqual(['v-5']);
  // a person is a key: the linked Diego only (the unsure free-text "Diego" is someone else until linked)
  expect(run({ person: 't:I4' })).toEqual(['a-3']);
  expect(run({ person: 't:I1', tag: 'verano', kind: 'video' })).toEqual(['v-1']);
  expect(run({ person: 'm:p0000000000aa' })).toEqual(['v-2', 'v-4']);
  // an older address with a name still finds that name
  expect(run({ person: 'diego' })).toEqual(['v-1', 'a-3']);
  expect(run({ place: 'ñipas', tag: 'paseo' })).toEqual(['a-3']);
  expect(R.normFilters({ person: 't:I1' }).person).toBe('t:I1');
  expect(R.normFilters({ person: 'T:i1' }).person).toBe('t:i1');
  const f = R.facets(list, { tag: 'verano' });
  expect(f.kind).toEqual({ video: 1, album: 1, recording: 0 });
  // only linked people, most memories first
  expect(f.person).toEqual([{ key: 't:I1', name: 'Ana', n: 1 }, { key: 't:I4', name: 'Diego', n: 1 }]);
  expect(R.facets(list, {}).person).toEqual([{ key: 't:I1', name: 'Ana', n: 2 }, { key: 'm:p0000000000aa', name: 'Luis', n: 2 }, { key: 't:I4', name: 'Diego', n: 1 }]);
  // the tag list itself counts as if no tag were picked
  expect(f.tag.map(t => [t.name, t.n])).toEqual([['verano', 2], ['cumpleaños', 1], ['navidad', 1], ['paseo', 1]]);
  expect(f.place.map(t => [t.name, t.n])).toEqual([['Ñipas', 2]]);
});

test('people: an entry is linked (a key) or free text; two people with one name are told apart by their birth year', () => {
  expect(R.personOf({ key: 't:I12', name: 'Fernando', unsure: true })).toEqual({ key: 't:I12', name: 'Fernando', unsure: true });
  expect(R.personOf({ key: 'x:1', name: 'Rosa' })).toEqual({ name: 'Rosa', unsure: false });
  expect(R.personOf('Rosa (revisar)')).toEqual({ name: 'Rosa', unsure: true });
  for (const k of ['t:I1', 't:I1234567', 'm:p0123456789ab']) expect(R.PERSON_KEY.test(k), k).toBe(true);
  for (const k of ['t:I12345678', 't:X1', 'm:p0123', 'I1', 't:I1 ', 'm:P0123456789AB']) expect(R.PERSON_KEY.test(k), k).toBe(false);
  const fer = (k) => ({ key: k, name: 'Fernando Ejemplo', unsure: false });
  const list = [mem('v-1', 'video', d(1960), { people: [fer('t:I1'), fer('t:I2')] }), mem('v-2', 'video', d(1990), { people: [fer('t:I2'), fer('t:I3')] })];
  const persons = { 't:I1': { name: 'Fernando Ejemplo', by: 1931 }, 't:I2': { name: 'Fernando Ejemplo', by: 1958 }, 't:I3': { name: 'Fernando Ejemplo', by: null } };
  expect(R.facets(list, {}, persons).person).toEqual([
    { key: 't:I2', name: 'Fernando Ejemplo (1958)', n: 2 }, { key: 't:I1', name: 'Fernando Ejemplo (1931)', n: 1 }, { key: 't:I3', name: 'Fernando Ejemplo', n: 1 }
  ]);
  expect(R.hasPerson(list[0], 't:I1')).toBe(true);
  expect(R.hasPerson(list[1], 't:I1')).toBe(false);
});

test('the filters in the address, and back', () => {
  const q = R.writeQuery({ q: ' asado ', kind: 'video', person: 'Diego', place: 'Ñipas', tag: '' });
  expect(q).toBe('?q=asado&tipo=videos&persona=Diego&lugar=%C3%91ipas');
  expect(R.readQuery(q)).toEqual({ q: 'asado', kind: 'video', person: 'Diego', place: 'Ñipas', tag: '', day: '', spot: '' });
  expect(R.readQuery('?tipo=nada&persona=' + 'x'.repeat(200))).toMatchObject({ kind: '', person: 'x'.repeat(80) });
  expect(R.writeQuery({})).toBe('');
});

test('"Un día como hoy": an exact date on this day in an earlier year, else the nearest within 3 days, else the month, else one of the day', () => {
  const list = [
    mem('v-dia', 'video', d(1994, 12, 7)),
    mem('v-dia-aprox', 'video', d(1990, 12, 7, true)),   // approximate: never
    mem('a-mes', 'album', d(2001, 12)),                  // no day: never
    mem('v-otro', 'video', d(1999, 6, 1)),
    mem('v-hoy', 'video', d(2026, 12, 7)),               // this year: not a memory of "a day like today"
    mem('v-nada', 'video', d(null))
  ];
  expect(R.pickToday(list, '2026-12-07')).toEqual({ id: 'v-dia', mode: 'day', offset: 0, years: 32, day: '2026-12-07', md: '12-07', count: 1 });
  // the nearest day within 3, said as such: the day before (8 Dec), 3 days before (10 Dec), the day after (6 Dec)
  expect(R.pickToday(list, '2026-12-08')).toMatchObject({ id: 'v-dia', mode: 'near', offset: -1, years: 32, day: '2026-12-07', md: '12-07' });
  expect(R.pickToday(list, '2026-12-10')).toMatchObject({ id: 'v-dia', offset: -3 });
  expect(R.pickToday(list, '2026-12-06')).toMatchObject({ id: 'v-dia', offset: 1 });
  expect(R.pickToday(list, '2026-12-04')).toMatchObject({ id: 'v-dia', offset: 3 });
  // 4 days off, and nothing else near: one of this month in a past year (an approximate day or a month counts here)
  for (const day of ['2026-12-11', '2026-12-03']) {
    const month = R.pickToday(list, day);
    expect(month, day).toMatchObject({ mode: 'month', offset: null, count: 3 });
    expect(['v-dia', 'v-dia-aprox', 'a-mes']).toContain(month.id);
    expect(month.years).toBe(2026 - list.find(m => m.id === month.id).date.y);
  }
  // no memory of March: one of the day from all of them, so there is always a card
  const any = R.pickToday(list, '2027-03-02');
  expect(any).toMatchObject({ mode: 'any', offset: null, count: list.length });
  expect(list.map(m => m.id)).toContain(any.id);
  // the day before wins over the day after, and both lose to the day itself
  const near = [mem('v-ayer', 'video', d(1990, 5, 9)), mem('v-manana', 'video', d(1991, 5, 11))];
  expect(R.pickToday(near, '2026-05-10')).toMatchObject({ id: 'v-ayer', offset: -1 });
  expect(R.pickToday(near.concat([mem('v-hoy2', 'video', d(2000, 5, 10))]), '2026-05-10')).toMatchObject({ id: 'v-hoy2', offset: 0 });
  // several of the day: one, the same all day whatever the order, another on another day; the count of that day
  const many = ['v-a', 'v-b', 'v-c', 'v-d'].map((id, i) => mem(id, 'video', d(1990 + i, 8, 15)));
  const first = R.pickToday(many, '2026-08-15');
  expect(first).toMatchObject({ offset: 0, count: 4 });
  expect(R.pickToday(many.slice().reverse(), '2026-08-15')).toEqual(first);
  const picks = new Set([2026, 2027, 2028, 2029, 2030].map(y => R.pickToday(many, y + '-08-15').id));
  expect(picks.size).toBeGreaterThan(1);
  expect(R.pickToday([], '2026-12-07')).toBeNull();
  for (const bad of ['', '2026-13-01', '2026-02-30', '7/12/2026', null]) expect(R.pickToday(list, bad), String(bad)).toBeNull();
});

test('"Un día como hoy" across the year\'s end and on 29 February', () => {
  // 1 January looks back at 31 December of the year before; that December's memory must be of an earlier year still
  const eve = [mem('v-31', 'video', d(1995, 12, 31)), mem('v-anio', 'video', d(2026, 12, 31))];
  expect(R.pickToday(eve, '2027-01-01')).toEqual({ id: 'v-31', mode: 'near', offset: -1, years: 31, day: '2026-12-31', md: '12-31', count: 1 });
  // 30 December looks ahead to 2 January of the next year
  expect(R.pickToday([mem('v-2', 'video', d(1999, 1, 2))], '2026-12-30')).toEqual({ id: 'v-2', mode: 'near', offset: 3, years: 28, day: '2027-01-02', md: '01-02', count: 1 });
  // 29 February: on the 28th in a year without one; on its own day in a leap year
  const bis = [mem('v-bis', 'video', d(1996, 2, 29)), mem('v-feb', 'video', d(1997, 2, 10))];
  expect(R.pickToday(bis, '2027-02-28')).toEqual({ id: 'v-bis', mode: 'day', offset: 0, years: 31, day: '2027-02-28', md: '02-28', count: 1 });
  expect(R.pickToday(bis, '2028-02-29')).toMatchObject({ id: 'v-bis', offset: 0, years: 32, md: '02-29' });
  expect(R.pickToday(bis, '2028-02-28')).toMatchObject({ id: 'v-bis', offset: 1, md: '02-29' });
  expect(R.pickToday(bis, '2027-03-01')).toMatchObject({ id: 'v-bis', offset: -1, md: '02-28' });
  // the device's own day
  expect(R.localDay(new Date(2026, 11, 7, 23, 59))).toBe('2026-12-07');
  expect(R.localDay(new Date(2027, 0, 1, 0, 0))).toBe('2027-01-01');
});

test('the day filter (?dia=MM-DD): exact dates of that day in any year', () => {
  const list = [mem('v-a', 'video', d(1994, 12, 7)), mem('v-b', 'video', d(1990, 12, 7, true)), mem('v-c', 'video', d(1994, 12)), mem('v-bis', 'video', d(1996, 2, 29)), mem('v-d', 'video', d(2001, 12, 7))];
  const of = (day) => list.filter(m => R.matches(m, R.normFilters({ day }))).map(m => m.id);
  expect(of('12-07')).toEqual(['v-a', 'v-d']);
  expect(of('02-28')).toEqual(['v-bis']);
  expect(of('02-29')).toEqual(['v-bis']);
  expect(of('13-01')).toEqual(list.map(m => m.id));   // not a day: no filter
  expect(R.readQuery('?dia=12-07')).toMatchObject({ day: '12-07' });
  expect(R.readQuery('?dia=12-32').day).toBe('');
  expect(R.writeQuery({ day: '12-07', q: 'x' })).toBe('?q=x&dia=12-07');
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
