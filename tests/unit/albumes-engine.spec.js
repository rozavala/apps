// @ts-check
// js/albumes-engine.js: the rules the Álbumes page and server share. Google
// Photos links cleaned (personal tracking parameters out, the key kept,
// anything that is not a Google Photos album refused), dates of a day, a
// month or a year, the order of the list, and the hub's "Recuerdos" choice.
// Every album id and key is made up.
const { test, expect } = require('@playwright/test');
const E = require('../../js/albumes-engine.js');

const ID = 'AF1QipFakeAlbumId_0123456789abcdefXYZ';
const KEY = 'FakeKey-0123456789_abcdefghij';

test.describe('normalizeUrl', () => {
  test('a share link keeps only its key: tracking parameters from an email never stay', () => {
    const r = E.normalizeUrl('https://photos.google.com/share/' + ID + '?key=' + KEY + '&obfsgid=123456789012345678901&email=tia.prueba%40example.com&pli=1&authuser=0#photo');
    expect(r).toEqual({ url: 'https://photos.google.com/share/' + ID + '?key=' + KEY, kind: 'share', id: ID, key: 'share:' + ID, warn: null });
    expect(r.url).not.toMatch(/obfsgid|email|pli|authuser|#/);
    // the key may come anywhere among the parameters
    expect(E.normalizeUrl('https://photos.google.com/share/' + ID + '?email=x%40example.com&key=' + KEY).url).toBe('https://photos.google.com/share/' + ID + '?key=' + KEY);
  });
  test('a second account (/u/1/), a photo inside the album, upper-case host, no scheme, words around it', () => {
    const want = 'https://photos.google.com/share/' + ID + '?key=' + KEY;
    expect(E.normalizeUrl('https://photos.google.com/u/1/share/' + ID + '?key=' + KEY).url).toBe(want);
    expect(E.normalizeUrl('https://photos.google.com/share/' + ID + '/photo/AF1QipFakePhoto_987654321?key=' + KEY).url).toBe(want);
    expect(E.normalizeUrl('https://PHOTOS.Google.com/share/' + ID + '?key=' + KEY).url).toBe(want);
    expect(E.normalizeUrl('photos.google.com/share/' + ID + '?key=' + KEY).url).toBe(want);
    expect(E.normalizeUrl('Miren las fotos: ' + want + '&obfsgid=1 ¡qué lindo!').url).toBe(want);
    expect(E.normalizeUrl('  (' + want + ').').url).toBe(want);
  });
  test('short links: the code only', () => {
    expect(E.normalizeUrl('https://photos.app.goo.gl/FakeCode12345?_imcp=1&utm_source=mail')).toEqual({ url: 'https://photos.app.goo.gl/FakeCode12345', kind: 'short', id: 'FakeCode12345', key: 'short:FakeCode12345', warn: null });
    expect(E.normalizeUrl('photos.app.goo.gl/FakeCode12345').url).toBe('https://photos.app.goo.gl/FakeCode12345');
    expect(E.normalizeUrl('https://photos.app.goo.gl/').error).toBe('path');
    expect(E.normalizeUrl('https://photos.app.goo.gl/a/b').error).toBe('path');
  });
  test('an /album/ link is taken with a warning (it may be private to its owner)', () => {
    expect(E.normalizeUrl('https://photos.google.com/album/' + ID + '?key=whatever')).toEqual({ url: 'https://photos.google.com/album/' + ID, kind: 'album', id: ID, key: 'album:' + ID, warn: 'private' });
  });
  test('refused: other hosts, other schemes, user names, ports, no key, not an album', () => {
    const err = (u) => E.normalizeUrl(u).error;
    expect(err('')).toBe('empty');
    expect(err('   ')).toBe('empty');
    expect(err('hola')).toBe('not-url');
    expect(err('http://photos.google.com/share/' + ID + '?key=' + KEY)).toBe('scheme');
    expect(err('javascript:alert(1)')).toBe('scheme');
    expect(err('data:text/html,hi')).toBe('scheme');
    expect(err('ftp://photos.google.com/share/' + ID)).toBe('scheme');
    expect(err('https://evil.example/share/' + ID + '?key=' + KEY)).toBe('host');
    expect(err('https://photos.google.com.evil.example/share/' + ID + '?key=' + KEY)).toBe('host');
    expect(err('https://www.photos.google.com/share/' + ID + '?key=' + KEY)).toBe('host');
    expect(err('https://drive.google.com/drive/folders/abc')).toBe('host');
    expect(err('https://lh3.googleusercontent.com/pw/abc')).toBe('host');
    expect(err('https://someone@photos.google.com/share/' + ID + '?key=' + KEY)).toBe('userinfo');
    expect(err('https://photos.google.com:8443/share/' + ID + '?key=' + KEY)).toBe('port');
    expect(err('https://photos.google.com/share/' + ID)).toBe('key');
    expect(err('https://photos.google.com/share/' + ID + '?key=<b>')).toBe('key');
    expect(err('https://photos.google.com/photo/AF1QipFakePhoto_987654321')).toBe('path');
    expect(err('https://photos.google.com/')).toBe('path');
    expect(err('https://photos.google.com/share/short?key=' + KEY)).toBe('path');
    expect(err('https://photos.google.com/share/' + ID + '%2F..%2F?key=' + KEY)).toBe('path');
    expect(err('x'.repeat(2001))).toBe('not-url');
  });
  test('duplicates: the same album by any of its links has the same key', () => {
    const a = E.normalizeUrl('https://photos.google.com/share/' + ID + '?key=' + KEY + '&obfsgid=1');
    const b = E.normalizeUrl('https://photos.google.com/u/2/share/' + ID + '/photo/AF1QipOther_1234567?key=' + KEY);
    expect(a.key).toBe(b.key);
    expect(E.normalizeUrl('https://photos.app.goo.gl/FakeCode12345').key).not.toBe(a.key);
    // a short link's last redirect names the share id it leads to
    expect(E.aliasOf('https://photos.google.com/share/' + ID + '?key=' + KEY)).toBe(a.key);
    expect(E.aliasOf('https://accounts.google.com/ServiceLogin')).toBeNull();
  });
});

test('dates: a day, a month or a year, real ones only', () => {
  expect(E.checkDate('2022', 2026)).toBe('2022');
  expect(E.checkDate('2022-12', 2026)).toBe('2022-12');
  expect(E.checkDate('2024-02-29', 2026)).toBe('2024-02-29');
  for (const bad of ['2023-02-29', '2022-13', '2022-00', '2022-12-32', '1849', '2027', '22-12-25', '2022/12/25', '', null, '2022-1-5']) expect(E.checkDate(bad, 2026), String(bad)).toBeNull();
  expect(E.dateLabel('2022-12-25', 'es')).toBe('25 dic 2022');
  expect(E.dateLabel('2022-12-25', 'en')).toBe('Dec 25, 2022');
  expect(E.dateLabel('2022-02', 'es')).toBe('febrero de 2022');
  expect(E.dateLabel('2022-02', 'en')).toBe('February 2022');
  expect(E.dateLabel('1985', 'es')).toBe('1985');
  expect(E.dateLabel(null, 'es')).toBe('');
});

test('the list: newest first, a year-only album after the dated ones of its year, no date last', () => {
  const list = [
    { id: 'a1', date: '2019-01-05', addedAt: '1' },
    { id: 'a2', date: '2022', addedAt: '2' },
    { id: 'a3', date: '2022-12-25', addedAt: '3' },
    { id: 'a4', date: null, addedAt: '4' },
    { id: 'a5', date: '2022-12', addedAt: '5' },
    { id: 'a6', date: '2023-01-01', addedAt: '6' },
    { id: 'a7', date: '2022-12-25', addedAt: '9' }
  ];
  expect(E.sortAlbums(list).map(a => a.id)).toEqual(['a6', 'a7', 'a3', 'a5', 'a2', 'a1', 'a4']);
});

test.describe('the hub card (Recuerdos)', () => {
  const albums = [
    { id: 'navidad22', date: '2022-12-24' },
    { id: 'navidad19', date: '2019-12-28' },
    { id: 'verano21', date: '2021-02-10' },
    { id: 'bautizo', date: '2020-12' },
    { id: 'viejo', date: '1985' },
    { id: 'hoy', date: '2026-12-20' }
  ];
  test('an album from around this date in a past year, the closest day first', () => {
    expect(E.pickMemory(albums, '2026-12-23')).toEqual({ id: 'navidad22', mode: 'ago', years: 4 });
    expect(E.pickMemory(albums, '2026-12-29')).toEqual({ id: 'navidad19', mode: 'ago', years: 7 });
    // a month-only album counts in its month, after the days within a week
    expect(E.pickMemory(albums, '2026-12-08')).toEqual({ id: 'bautizo', mode: 'ago', years: 6 });
    // across New Year: 28 Dec is 7 days before 4 Jan
    expect(E.pickMemory(albums, '2027-01-04')).toEqual({ id: 'navidad19', mode: 'ago', years: 8 });
    // this year's albums are not memories yet
    expect(E.pickMemory([{ id: 'hoy', date: '2026-12-20' }], '2026-12-21').mode).toBe('day');
  });
  test('ties: one of them, the same all day, another the next', () => {
    const two = [{ id: 'x1', date: '2020-07-10' }, { id: 'x2', date: '2018-07-10' }];
    const a = E.pickMemory(two, '2026-07-10'), b = E.pickMemory(two, '2026-07-10'), c = E.pickMemory(two, '2026-07-11');
    expect(a).toEqual(b);
    expect(a && a.mode).toBe('ago');
    expect(c && c.id).not.toBe(a && a.id);
  });
  test('nothing near today: the album of the day, the same all day', () => {
    const d1 = E.pickMemory(albums, '2026-06-15'), d2 = E.pickMemory(albums, '2026-06-15'), d3 = E.pickMemory(albums, '2026-06-16');
    expect(d1 && d1.mode).toBe('day');
    expect(d1).toEqual(d2);
    expect(d3 && d3.id).not.toBe(d1 && d1.id);
    expect(E.pickMemory([], '2026-06-15')).toBeNull();
  });
  test('29 February: a leap-day album is a memory on 28 Feb and 1 Mar', () => {
    const leap = [{ id: 'l', date: '2024-02-29' }];
    expect(E.pickMemory(leap, '2026-02-28')).toEqual({ id: 'l', mode: 'ago', years: 2 });
    expect(E.pickMemory(leap, '2026-03-01')).toEqual({ id: 'l', mode: 'ago', years: 2 });
  });
});
