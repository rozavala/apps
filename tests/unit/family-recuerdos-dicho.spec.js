// @ts-check
// Recuerdos' "¿Dónde se dice…?" (vps/family-recuerdos-dicho.js, and its route
// GET /api/family/recuerdos/dicho?q= in vps/family-recuerdos.js): a moment
// found by what is said in it, from the tapes' transcripts. The rules alone
// (a transcript line, its moment, the query, the ranking), then the real
// handler on a bare http server (127.0.0.1, a random port) over a temporary
// data folder, with Cloudflare Access played by tests/helpers/fake-access.js.
// The tapes and every transcript line are invented here. The rule above all:
// what is said never reaches the browser (only ids and times do).
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const FS = require('../../vps/family-site.js');
const access = require('../../vps/cf-access.js');
const FA = require('../helpers/fake-access.js');
const D = require('../../vps/family-recuerdos-dicho.js');

const REPO = path.join(__dirname, '..', '..');
const ADMIN = 'organiza@example.com';
const ANA = 'ana.prueba@example.com';
const key = FA.makeKey('dicho');
const R = '/api/family/recuerdos';

// ---------------------------------------------------------------
// The rules
// ---------------------------------------------------------------
test.describe('the transcript rules', () => {
  test('a line: H:MM:SS or M:SS, a fraction, brackets; anything else skipped', () => {
    expect(D.parseLine('0:03:12 Vamos al Lago Azul')).toEqual({ t: 192, text: 'Vamos al Lago Azul' });
    expect(D.parseLine('1:02:03 hola')).toEqual({ t: 3723, text: 'hola' });
    expect(D.parseLine('3:12 hola')).toEqual({ t: 192, text: 'hola' });
    expect(D.parseLine('75:12 sin horas')).toEqual({ t: 4512, text: 'sin horas' });
    expect(D.parseLine('[0:00:07.5] con corchetes')).toEqual({ t: 7.5, text: 'con corchetes' });
    expect(D.parseLine('0:00:07,25 con coma')).toEqual({ t: 7.3, text: 'con coma' });
    for (const bad of ['', 'hola', '0:03:12', '0:03:12   ', '0:60:00 minutos de más', '0:00:61 segundos de más', 'x0:00:01 no', '0:3:1 corto', '101:00:00 demasiado']) {
      expect(D.parseLine(bad), bad).toBeNull();
    }
    expect(D.parseLine('0:00:01 ' + 'a'.repeat(5000)).text.length).toBe(D.LIMITS.line);
  });

  test('a line belongs to the moment whose [start, end) holds its time', () => {
    const tape = { id: 't', duration: 1000, segments: [
      { id: 'c', start: 300, end: 400 }, { id: 'a', start: 0, end: 100 }, { id: 'b', start: 100, end: null }, { id: 'd', start: 500, end: null }
    ] };
    const sp = D.spans(tape);
    expect(sp).toEqual([{ id: 'a', start: 0, end: 100 }, { id: 'b', start: 100, end: 300 }, { id: 'c', start: 300, end: 400 }, { id: 'd', start: 500, end: 1000 }]);
    const at = (t) => (D.momentAt(sp, t) || { id: null }).id;
    expect(at(0)).toBe('a');
    expect(at(99.9)).toBe('a');
    expect(at(100)).toBe('b');      // the end is not in the moment: the next one starts there
    expect(at(299)).toBe('b');      // no end: until the next one starts
    expect(at(300)).toBe('c');
    expect(at(400)).toBeNull();     // between two moments: none
    expect(at(450)).toBeNull();
    expect(at(999)).toBe('d');      // the last without an end: until the tape's end
    expect(at(1000)).toBeNull();
    expect(at(-1)).toBeNull();
    // no duration: the last lasts forever
    expect(D.momentAt(D.spans({ segments: [{ id: 'x', start: 10, end: null }] }), 1e6).id).toBe('x');
    // overlapping moments: the one that holds it
    expect(D.momentAt(D.spans({ segments: [{ id: 'p', start: 0, end: 500 }, { id: 'q', start: 100, end: 200 }] }), 300).id).toBe('p');
  });

  test('a query: 3 letters or more, 60 characters at most; one-letter words left out', () => {
    expect(D.checkQuery('Ñipas')).toEqual({ words: ['nipas'] });
    expect(D.checkQuery('  el   Viejito  PASCUERO ')).toEqual({ words: ['el', 'viejito', 'pascuero'] });
    expect(D.checkQuery('a la playa y al lago')).toEqual({ words: ['la', 'playa', 'al', 'lago'] });
    expect(D.checkQuery('ña').error).toMatch(/3 letters/);
    expect(D.checkQuery('1994').error).toMatch(/3 letters/);
    expect(D.checkQuery('a b').error).toMatch(/3 letters/);
    expect(D.checkQuery('a b c')).toEqual({ words: [] });
    expect(D.checkQuery('x'.repeat(60)).words).toHaveLength(1);
    expect(D.checkQuery('x'.repeat(61)).error).toMatch(/60 characters/);
    expect(D.checkQuery(/** @type {any} */ (null)).error).toBeTruthy();
    expect(D.checkQuery('uno dos tres cuatro cinco seis siete ocho').words).toHaveLength(D.LIMITS.words);
  });

  const TAPE = { id: 'cinta-01', duration: 900, segments: [
    { id: 'cinta-01-01', start: 0, end: 300 }, { id: 'cinta-01-02', start: 300, end: 600 }, { id: 'cinta-01-03', start: 600, end: 900 }
  ] };
  const TEXT = [
    '0:00:10 Hola, ¿están grabando?',
    '0:00:20 Vamos a ÑIPAS mañana temprano.',
    '0:00:22 Sí, a Ñipas.',
    '0:00:40 Ñipas, Ñipas.',
    '0:01:30 El perro se llama Canelo.',
    '0:04:00 El Viejito Pascuero llegó.',
    'una línea sin hora',
    '0:05:10 Abran los regalos.',
    '0:10:00 Paseo al lago.',
    '0:12:00 Después de la medianoche el Viejito ya se fue.',
    '0:16:20 Pascuero otra vez.'
  ].join('\n');
  const idx = D.indexText(TEXT);
  const find = (q) => D.search([TAPE], (id) => id === 'cinta-01' ? idx : null, D.checkQuery(q).words || []);

  test('accents and capitals ignored; a word matches a said word that starts with it; times are in the clip', () => {
    expect(idx.lines).toBe(10);
    expect(idx.skipped).toBe(1);
    expect(find('ñipas')).toEqual([{ id: 'v-cinta-01-01', at: [20, 40] }]);      // 20 and 22 are one place to start
    expect(find('NIPAS')).toEqual(find('ñipas'));
    expect(find('ÑÍPÁS')).toEqual(find('ñipas'));
    expect(find('pasc')).toEqual([{ id: 'v-cinta-01-01', at: [240] }]);          // a prefix; 16:20 is in no moment
    expect(find('regalos')).toEqual([{ id: 'v-cinta-01-02', at: [10] }]);        // 5:10 is 10 s into the moment that starts at 5:00
    expect(find('ascuero')).toEqual([]);                                          // inside a word: no
    expect(find('perros')).toEqual([]);                                           // longer than the word: no
    expect(find('lago paseo')).toEqual([{ id: 'v-cinta-01-03', at: [0] }]);
  });

  test('several words: all said in the same moment; said close together ranks first', () => {
    // "viejito" and "pascuero": both in moment 1 (one line); "viejito" alone in moment 3
    expect(find('viejito pascuero')).toEqual([{ id: 'v-cinta-01-01', at: [240] }]);
    // "el": moments 1 (1:30 and 4:00) and 3; "viejito": 1 and 3
    const r = find('el viejito');
    expect(r.map(x => x.id)).toEqual(['v-cinta-01-01', 'v-cinta-01-03']);
    // words said far apart in a moment still count, after the near ones
    const far = find('hola canelo');
    expect(far).toEqual([{ id: 'v-cinta-01-01', at: [10] }]);
    const tape2 = { id: 'cinta-02', segments: [{ id: 'cinta-02-01', start: 0, end: 600 }, { id: 'cinta-02-02', start: 600, end: 1200 }] };
    const idx2 = D.indexText(['0:00:10 la torta', '0:05:00 las velas', '0:10:10 la torta y las velas'].join('\n'));
    const both = D.search([tape2], () => idx2, ['torta', 'velas']);
    expect(both).toEqual([{ id: 'v-cinta-02-02', at: [10] }, { id: 'v-cinta-02-01', at: [10] }]);
    // words in two different moments only: nothing
    expect(find('hola regalos')).toEqual([]);
  });

  test('a blocked word finds nothing, and no prefix reaches it in what is said', () => {
    // an invented word stands in for the real list (vps/family-recuerdos-dicho.js BLOCK)
    D.BLOCK.words.add('zorbaflux');
    try {
      expect(D.isBlocked('zorbaflux')).toBe(true);
      expect(D.isBlocked('zorbafluxes')).toBe(true);
      for (const ok of ['culpa', 'tetera', 'pensar', 'huevo', 'concha', 'zorbaflu']) expect(D.isBlocked(ok), ok).toBe(false);
      const text = ['0:00:10 Mira el zorbaflux en la plaza.', '0:00:40 Otra vez la plaza.'].join('\n');
      const i2 = D.indexText(text);
      expect(i2.tokens).not.toContain('zorbaflux');
      const q = D.checkQuery('ZÓRBAFLUX');
      expect(q).toEqual({ words: [], blocked: true });
      expect(D.search([TAPE], () => i2, q.words)).toEqual([]);
      expect(D.checkQuery('la plaza zorbaflux').words).toEqual([]);   // anywhere in the query
      // its first letters only reach the other words
      expect(D.search([TAPE], () => i2, D.checkQuery('zorb').words)).toEqual([]);
      expect(D.search([TAPE], () => i2, D.checkQuery('plaza').words)).toEqual([{ id: 'v-cinta-01-01', at: [10, 40] }]);
    } finally { D.BLOCK.words.delete('zorbaflux'); }
  });

  test('at most 3 times a moment, and a limit on moments', () => {
    const lines = [];
    for (let i = 0; i < 30; i++) lines.push('0:0' + Math.floor(i / 6) + ':' + String((i % 6) * 10).padStart(2, '0') + ' la cueca');
    const r = D.search([TAPE], () => D.indexText(lines.join('\n')), ['cueca']);
    expect(r).toEqual([{ id: 'v-cinta-01-01', at: [0, 20, 40] }]);   // 10 s apart: every other one
    const many = { id: 'x', segments: Array.from({ length: 100 }, (_, i) => ({ id: 'x-' + i, start: i * 10, end: i * 10 + 10 })) };
    const text = Array.from({ length: 100 }, (_, i) => '0:' + String(Math.floor(i * 10 / 60)).padStart(2, '0') + ':' + String(i * 10 % 60).padStart(2, '0') + ' fiesta').join('\n');
    expect(D.search([many], () => D.indexText(text), ['fiesta'])).toHaveLength(D.LIMITS.results);
  });
});

// ---------------------------------------------------------------
// The route, on the real handler
// ---------------------------------------------------------------
const TAPE1 = {
  v: 1, id: 'cinta-01', title: 'Cinta 1', duration: 1200,
  segments: [
    { id: 'cinta-01-01', start: 0, end: 300, date: { y: 1994, m: 12, d: 7 }, summary: 'Asado en el campo.', clip: 'cinta-01-01.mp4' },
    { id: 'cinta-01-02', start: 300, end: 600, date: { y: 1994, m: 12, d: 24 }, summary: 'La Nochebuena.', clip: 'cinta-01-02.mp4' },
    { id: 'cinta-01-03', start: 600, date: { y: 1995 }, summary: 'Paseo en bote.' }
  ]
};
const TAPE2 = { v: 1, id: 'cinta-02', title: 'Cinta 2', segments: [{ id: 'cinta-02-01', start: 0, end: 500, summary: 'Un cumpleaños.' }] };
const TAPE3 = { v: 1, id: 'cinta-03', title: 'Cinta 3', segments: [{ id: 'cinta-03-01', start: 0, end: 500, summary: 'Fiestas Patrias.' }] };
// invented lines; a few words only these have, to check they never come back
const SECRET = ['Zapallito', 'Quirquincho', 'Remolacha'];
const T1 = [
  '0:00:12 Miren, el ' + SECRET[0] + ' está en el columpio.',
  '0:03:12 ¡Vamos a Ñipas mañana! dijo el ' + SECRET[1] + '.',
  '0:03:20 Ñipas queda lejos.',
  'esto no tiene hora',
  '0:05:00 Ñipas otra vez, con ' + SECRET[2] + '.',
  '0:12:00 Ñipas al final.',
  '0:25:00 Ñipas pasado el fin de la cinta.'
].join('\n');

/** @type {any} */ let jwks;
test.beforeAll(async () => { jwks = await FA.jwksServer([key]); });
test.afterAll(async () => { await new Promise(r => jwks.server.close(r)); });

async function start() {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'family-dicho-'));
  const clock = { now: new Date('2026-12-07T20:00:00Z') };
  const logs = /** @type {string[]} */ ([]);
  const verifier = access.createVerifier({ team: FA.TEAM, aud: FA.AUD, certsUrl: jwks.url });
  const server = http.createServer(FS.createHandler({ openDoor: true, dataDir, rootDir: REPO, verifier, admins: [ADMIN], log: (m) => logs.push(m), now: () => clock.now, activity: { flushMs: -1 } }));
  await new Promise(r => server.listen(0, '127.0.0.1', () => r(null)));
  const base = 'http://127.0.0.1:' + /** @type {any} */ (server.address()).port;
  function req(method, url, o = {}) {
    const headers = Object.assign({}, o.headers || {});
    if (o.as) headers['cf-access-jwt-assertion'] = FA.sign(key, { email: o.as });
    return fetch(base + url, { method, headers, body: o.body });
  }
  const json = async (method, url, o) => { const r = await req(method, url, o); const text = await r.text(); let body = null; try { body = JSON.parse(text); } catch {} return { status: r.status, text, body }; };
  const put = (rel, data) => {
    const f = path.join(dataDir, rel);
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, typeof data === 'string' || Buffer.isBuffer(data) ? data : JSON.stringify(data, null, 1));
  };
  const close = async () => { await new Promise(r => server.close(r)); fs.rmSync(dataDir, { recursive: true, force: true }); };
  return { dataDir, clock, logs, req, json, put, close };
}
const dicho = (q) => R + '/dicho?q=' + encodeURIComponent(q);

test.describe('GET /api/family/recuerdos/dicho', () => {
  test.describe.configure({ mode: 'serial' });
  /** @type {any} */ let S;
  test.beforeAll(async () => {
    S = await start();
    await S.json('GET', '/api/me', { as: ADMIN });
    await S.json('POST', '/api/family/members', { as: ADMIN, body: JSON.stringify({ email: ANA, name: 'Ana Prueba' }), headers: { 'content-type': 'application/json' } });
    await S.json('GET', '/api/me', { as: ANA });
    S.put('_recuerdos/videos/cinta-01.json', TAPE1);
    S.put('_recuerdos/videos/cinta-02.json', TAPE2);
    S.put('_recuerdos/videos/cinta-03.json', TAPE3);
    S.put('_recuerdos/transcripts/cinta-01.txt', T1);
    // a transcript with no line that has a time; one for a tape that is not there; a bad name
    S.put('_recuerdos/transcripts/cinta-02.txt', 'Ñipas sin hora\nnada más\n');
    S.put('_recuerdos/transcripts/cinta-99.txt', '0:00:01 Ñipas en una cinta que no está');
    S.put('_recuerdos/transcripts/Mala.txt', '0:00:01 Ñipas');
  });
  test.afterAll(async () => { await S.close(); });

  test('while Recuerdos is off it is not there; a token is needed always', async () => {
    expect((await S.req('GET', dicho('ñipas'), { as: ANA })).status).toBe(404);
    expect((await S.req('GET', dicho('ñipas'), { as: ADMIN })).status).toBe(404);
    expect((await S.req('PUT', '/api/family/config', { as: ADMIN, body: JSON.stringify({ apps: { recuerdos: true } }), headers: { 'content-type': 'application/json' } })).status).toBe(200);
    expect((await S.req('GET', dicho('ñipas'))).status).toBe(403);
    const forged = await S.req('GET', dicho('ñipas'), { headers: { 'cf-access-jwt-assertion': FA.sign(FA.makeKey('other'), { email: ANA }) } });
    expect(forged.status).toBe(403);
  });

  test('the moments where it is said, with times in their clips, best first; never what is said', async () => {
    const r = await S.json('GET', dicho('ÑIPAS'), { as: ANA });
    expect(r.status).toBe(200);
    // 3:12 and 3:20 are one place to start; 5:00 is the next moment's start; 12:00: the last moment has no
    // end, so it lasts to the tape's end (20:00); 25:00 is past it; cinta-02's file has no times; cinta-99 is no tape
    expect(r.body).toEqual({ results: [
      { id: 'v-cinta-01-01', at: [192] },
      { id: 'v-cinta-01-02', at: [0] },
      { id: 'v-cinta-01-03', at: [120] }
    ] });
    // THE RULE: nothing said comes back, whatever is asked
    for (const q of ['ñipas', 'zapallito', 'vamos mañana', 'quirquincho ñipas', 'remolacha', 'columpio']) {
      const x = await S.json('GET', dicho(q), { as: ANA });
      expect(x.status, q).toBe(200);
      for (const w of SECRET.concat(['columpio', 'lejos', 'mañana', 'manana', 'Vamos', 'dijo', 'final'])) expect(x.text.toLowerCase(), q + ': ' + w).not.toContain(w.toLowerCase());
      expect(Object.keys(x.body)).toEqual(['results']);
      for (const it of x.body.results) {
        expect(Object.keys(it).sort()).toEqual(['at', 'id']);
        expect(it.at.every(t => typeof t === 'number')).toBe(true);
      }
    }
    expect((await S.json('GET', dicho('quirquincho ñipas'), { as: ANA })).body.results).toEqual([{ id: 'v-cinta-01-01', at: [192] }]);
    expect((await S.json('GET', dicho('zapallito ñipas'), { as: ANA })).body.results).toEqual([{ id: 'v-cinta-01-01', at: [12] }]);   // far apart: still found, at the first word
    expect((await S.json('GET', dicho('nadie dice esto'), { as: ANA })).body.results).toEqual([]);
    // the problems are logged once, by file name, never with a line's text
    const said = S.logs.filter(l => l.includes('transcripts/'));
    expect(said.some(l => l.includes('transcripts/cinta-01.txt: 1 lines without a time skipped'))).toBe(true);
    expect(said.some(l => l.includes('transcripts/cinta-02.txt: no line starts with a time'))).toBe(true);
    for (const l of S.logs) for (const w of SECRET.concat(['Ñipas', 'nipas'])) expect(l).not.toContain(w);
    const n = said.length;
    await S.json('GET', dicho('ñipas'), { as: ANA });
    expect(S.logs.filter(l => l.includes('transcripts/')).length).toBe(n);
  });

  test('the list says how many tapes can be searched by what is said', async () => {
    const r = await S.json('GET', R, { as: ANA });
    expect(r.body.sources).toMatchObject({ tapes: 3, dicho: 2 });   // cinta-01 and cinta-02 (cinta-99 is no tape)
    expect(r.text).not.toContain(SECRET[0]);
  });

  test('a changed transcript is read again; a removed one is gone; a missing one is no search', async () => {
    S.put('_recuerdos/transcripts/cinta-03.txt', '0:01:00 Ñipas en la fonda.\n');
    let r = await S.json('GET', dicho('ñipas'), { as: ANA });
    expect(r.body.results.map(x => x.id)).toEqual(['v-cinta-01-01', 'v-cinta-01-02', 'v-cinta-01-03', 'v-cinta-03-01']);
    S.put('_recuerdos/transcripts/cinta-03.txt', '0:02:00 Ñipas otra vez.\n0:02:30 y otra.\n');
    r = await S.json('GET', dicho('ñipas'), { as: ANA });
    expect(r.body.results.find(x => x.id === 'v-cinta-03-01')).toEqual({ id: 'v-cinta-03-01', at: [120] });
    fs.unlinkSync(path.join(S.dataDir, '_recuerdos', 'transcripts', 'cinta-03.txt'));
    r = await S.json('GET', dicho('ñipas'), { as: ANA });
    expect(r.body.results.map(x => x.id)).not.toContain('v-cinta-03-01');
    expect((await S.json('GET', R, { as: ANA })).body.sources.dicho).toBe(2);
  });

  test('a transcript too large is not searched (logged once)', async () => {
    S.put('_recuerdos/transcripts/cinta-03.txt', Buffer.alloc(D.LIMITS.bytes + 1, 0x41));
    const r = await S.json('GET', dicho('ñipas'), { as: ANA });
    expect(r.body.results.map(x => x.id)).not.toContain('v-cinta-03-01');
    expect(S.logs.some(l => l.includes('transcripts/cinta-03.txt: larger than'))).toBe(true);
    fs.unlinkSync(path.join(S.dataDir, '_recuerdos', 'transcripts', 'cinta-03.txt'));
  });

  test('a blocked word: 200 with nothing found, like a word nobody says', async () => {
    D.BLOCK.words.add('zorbaflux');
    S.put('_recuerdos/transcripts/cinta-03.txt', '0:01:00 el zorbaflux de la fonda\n');
    try {
      for (const q of ['zorbaflux', 'Zorbaflux fonda', 'zorbaf']) {
        const r = await S.json('GET', dicho(q), { as: ANA });
        expect(r.status, q).toBe(200);
        expect(r.body, q).toEqual({ results: [] });
      }
      expect((await S.json('GET', dicho('fonda'), { as: ANA })).body.results).toEqual([{ id: 'v-cinta-03-01', at: [60] }]);
      for (const l of S.logs) expect(l).not.toContain('zorbaflux');
    } finally {
      D.BLOCK.words.delete('zorbaflux');
      fs.unlinkSync(path.join(S.dataDir, '_recuerdos', 'transcripts', 'cinta-03.txt'));
    }
  });

  test('the query: 3 letters to 60 characters; GET only', async () => {
    for (const q of [null, '', 'ña', '12345', '  a  b ', 'x'.repeat(61)]) {
      const r = await S.json('GET', q === null ? R + '/dicho' : dicho(q), { as: ANA });
      expect(r.status, String(q)).toBe(400);
      expect(r.body.error).toMatch(/^q: /);
    }
    expect((await S.json('GET', dicho('ñ'.repeat(60)), { as: ANA })).status).toBe(200);
    expect((await S.json('GET', dicho('x'.repeat(5000)), { as: ANA })).status).toBe(400);
    expect((await S.json('POST', dicho('ñipas'), { as: ANA, body: '{}', headers: { 'content-type': 'application/json' } })).status).toBe(405);
    expect((await S.json('GET', R + '/dicho/x?q=nipas', { as: ANA })).status).toBe(404);
  });

  test('at most 40 searches a minute a person', async () => {
    S.clock.now = new Date('2026-12-08T10:00:00Z');
    let last = 0;
    for (let i = 0; i < 40; i++) last = (await S.req('GET', dicho('ñipas'), { as: ADMIN })).status;
    expect(last).toBe(200);
    expect((await S.req('GET', dicho('ñipas'), { as: ADMIN })).status).toBe(429);
    // someone else is not held up; a minute later it is open again
    expect((await S.req('GET', dicho('ñipas'), { as: ANA })).status).toBe(200);
    S.clock.now = new Date('2026-12-08T10:01:01Z');
    expect((await S.req('GET', dicho('ñipas'), { as: ADMIN })).status).toBe(200);
  });
});
