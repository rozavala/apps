// @ts-check
// js/familia-trivia-engine.js: the family quiz's questions, made from
// Recuerdos' moments, dichos and the family tree. Truthfulness first: only
// sure data, wrong options that are definitely wrong, nothing in the
// question that gives the answer away, and nothing about deaths, illness or
// living people's ages. Every person, place, date and word is invented.
const { test, expect } = require('@playwright/test');
const FT = require('../../js/familia-trivia-engine.js');
const K = require('../../js/arbol-kin.js');

// ---- an invented family ------------------------------------------------
// Tomás + Rosa -> Pedro, Marta; Pedro + Laura -> Ana, Luis; Marta + Jorge -> Sofía.
// Tío Nico is Tomás's brother (parents Abel + Inés). Carla is no kin. Bruno is born in 2015.
const TREE = {
  P: {
    I1: { z: 'M', fc: ['F0'] }, I2: { z: 'F', fc: [] }, I3: { z: 'M', fc: ['F1'] }, I4: { z: 'F', fc: ['F1'] },
    I5: { z: 'F', fc: [] }, I6: { z: 'F', fc: ['F2'] }, I7: { z: 'M', fc: ['F2'] }, I8: { z: 'M', fc: [] },
    I9: { z: 'F', fc: ['F3'] }, I10: { z: 'F', fc: [] }, I11: { z: 'M', fc: ['F0'] }, I12: { z: 'M', fc: [] }, I13: { z: 'F', fc: [] },
    I14: { z: 'M', fc: ['F2|adopted'] }, I15: { z: 'M', fc: [] }
  },
  F: {
    F0: { h: 'I12', w: 'I13', c: ['I1', 'I11'], e: [] },
    F1: { h: 'I1', w: 'I2', c: ['I3', 'I4'], e: [] },
    F2: { h: 'I3', w: 'I5', c: ['I6', 'I7', 'I14'], e: [] },
    F3: { h: 'I8', w: 'I4', c: ['I9'], e: [] }
  }
};
const P = (name, tree, by, dy) => ({ name, full: name, by, dy, tree, member: null });
const PERSONS = {
  't:I1': P('Tomás Prueba («el Tata», 1920–1990)', 'I1', 1920, 1990),
  't:I2': P('Rosa Ejemplo', 'I2', 1925),
  't:I3': P('Pedro Prueba', 'I3', 1950),
  't:I4': P('Marta Prueba', 'I4', 1952),
  't:I5': P('Laura Inventada', 'I5', 1953),
  't:I6': P('Ana Prueba', 'I6', 1980),
  't:I7': P('Luis Prueba', 'I7', 1982),
  't:I8': P('Jorge Ficticio', 'I8', 1950),
  't:I9': P('Sofía Ficticio', 'I9', 1984),
  't:I10': P('Carla Lejana', 'I10', 1960),
  't:I11': P('Nicolás Prueba («tío Nico»)', 'I11', 1923),
  't:I14': P('Mateo Prueba', 'I14', 1990),
  't:I15': P('Bruno Tardío', 'I15', 2015),
  'm:p0000000001': { name: 'Gaspar Visita', member: 'p0000000001' }
};
const SPOTS = [
  { id: 'villa', name: 'Villa Inventada', lat: -33.0, lng: -71.0 },
  { id: 'norte', name: 'Pueblo Norte', lat: -27.0, lng: -70.5 },
  { id: 'sur', name: 'Caleta Sur', lat: -41.5, lng: -73.0 },
  { id: 'lejos', name: 'Puerto Lejano', lat: 38.7, lng: -9.1 },
  { id: 'cerca', name: 'Villa Vecina', lat: -33.1, lng: -71.1 },      // 13 km from Villa Inventada
  { id: 'lago', name: 'Lago Azul', lat: -39.0, lng: -72.0 },
  { id: 'isla', name: 'Isla Grande', lat: -42.5, lng: -73.8 }
];
const who = (k, unsure) => ({ key: k, name: PERSONS[k].name, unsure: !!unsure });
let n = 0;
function video(id, o) {
  return Object.assign({
    id: 'v-' + id, kind: 'video', date: { y: 1990, m: 1, d: 1 + (n++ % 27), approx: false, label: '' }, title: 'Un día', lead: '', summary: 'Un día tranquilo.',
    place: 'Villa Inventada', spots: ['villa'], people: [], cover: '/api/family/recuerdos/poster/' + id + '.jpg',
    open: { clip: '/api/family/recuerdos/clip/' + id + '.mp4', tape: 'cinta-x', prev: null, next: null }
  }, o);
}
function world(extra = {}) {
  const memories = [
    video('a-01', { date: { y: 1994, m: 2, d: 3, approx: false, label: '3 de febrero de 1994' }, title: 'Paseo en bote', place: 'Pueblo Norte', spots: ['norte'], people: [who('t:I3'), who('t:I6')], open: { clip: '/api/family/recuerdos/clip/a1.mp4', tape: 'cinta-a', prev: null, next: 'v-a-02' } }),
    video('a-02', { date: { y: 1994, m: 2, d: 4, approx: false, label: '4 de febrero de 1994' }, title: 'Castillos de arena', place: 'Caleta Sur', spots: ['sur'], people: [who('t:I7'), who('t:I5', true)], open: { clip: '/api/family/recuerdos/clip/a2.mp4', tape: 'cinta-a', prev: 'v-a-01', next: null } }),
    video('b-01', { date: { y: 2001, m: 5, d: 6, approx: false, label: '6 de mayo de 2001' }, title: 'La plaza', place: 'Puerto Lejano', spots: ['lejos'], people: [who('t:I4'), who('t:I9')], open: { clip: '/api/family/recuerdos/clip/b1.mp4', tape: 'cinta-b', prev: null, next: null } }),
    video('c-01', { date: { y: 1985, m: 7, d: 8, approx: false, label: '8 de julio de 1985' }, title: 'El jardín', place: 'Villa Inventada', spots: ['villa'], people: [who('t:I1'), who('t:I2')], open: { clip: '/api/family/recuerdos/clip/c1.mp4', tape: 'cinta-c', prev: null, next: null } }),
    video('d-01', { date: { y: 1999, m: 9, d: 10, approx: false, label: '10 de septiembre de 1999' }, title: 'Junto al lago', place: 'Lago Azul', spots: ['lago'], people: [who('t:I8')], open: { clip: '/api/family/recuerdos/clip/d1.mp4', tape: 'cinta-d', prev: null, next: null } }),
    video('e-01', { date: { y: 2005, m: 11, d: 12, approx: false, label: '12 de noviembre de 2005' }, title: 'En la isla', place: 'Isla Grande', spots: ['isla'], people: [who('t:I10')], open: { clip: '/api/family/recuerdos/clip/e1.mp4', tape: 'cinta-e', prev: null, next: null } })
  ].concat(extra.memories || []);
  const dichos = extra.dichos || [];
  return FT.prepare({
    memories, dichos, persons: Object.assign({}, PERSONS, extra.persons || {}), spots: SPOTS,
    kin: extra.noKin ? null : { K, idx: K.index(TREE) }, guests: extra.guests || [], me: extra.me || null, thisYear: 2026
  });
}
function q(ctx, kind, subject, o = {}) {
  for (let s = 1; s <= (o.tries || 1); s++) {
    const x = FT.question(ctx, kind, o.level || 'normal', subject, (o.seed || 1) + s - 1);
    if (x || !o.tries) return x;
  }
  return null;
}
const labels = (x) => x.options.map(o => o.label.es);
const allWords = (x) => JSON.stringify([x.prompt, x.hint, x.context, x.quote || '']);

test.describe('¿De qué año es?', () => {
  test('a sure year: the right one among years at least 3 apart, sorted; only the picture before answering', () => {
    const ctx = world();
    for (let seed = 1; seed <= 30; seed++) {
      const x = FT.question(ctx, 'anio', 'normal', 'v-a-01', seed);
      expect(x).not.toBeNull();
      const ys = x.options.map(o => +o.id);
      expect(ys).toContain(1994);
      expect(ys.length).toBe(4);
      expect([...ys].sort((a, b) => a - b)).toEqual(ys);
      for (let i = 1; i < ys.length; i++) expect(ys[i] - ys[i - 1]).toBeGreaterThanOrEqual(3);
      expect(Math.max(...ys)).toBeLessThanOrEqual(2026);
      expect(x.answer).toBe('1994');
      expect(x.media).toEqual({ poster: '/api/family/recuerdos/poster/a-01.jpg' });   // no clip: a date may be on the screen
      expect(x.reveal.memory.clip).toBe('/api/family/recuerdos/clip/a1.mp4');
    }
    // kids: three years, 5 apart
    const k = FT.question(ctx, 'anio', 'peques', 'v-a-01', 3);
    const ky = k.options.map(o => +o.id);
    expect(ky.length).toBe(3);
    for (let i = 1; i < ky.length; i++) expect(ky[i] - ky[i - 1]).toBeGreaterThanOrEqual(5);
  });
  test('no question from an approximate, hedged or disagreeing date, from a date seen on screen, or without a picture', () => {
    const bad = [
      video('x-1', { date: { y: 1990, m: null, d: null, approx: true, label: 'c. 1990' } }),
      video('x-2', { date: { y: 1990, m: null, d: null, approx: false, label: 'Hacia 1990' } }),
      video('x-3', { date: { y: 1990, m: null, d: null, approx: false, label: '1990 o 1991' } }),
      video('x-4', { date: { y: 1990, m: null, d: null, approx: false, label: '1989-1990' } }),
      video('x-5', { date: { y: 1990, m: null, d: null, approx: false, label: 'Enero de 1991' } }),
      video('x-6', { date: { y: 1990, m: null, d: null, approx: false, label: '¿1990?' } }),
      video('x-7', { summary: 'El 3 de enero de 1990 (fecha en pantalla) juegan en el patio.' }),
      video('x-8', { cover: null }),
      { id: 'a-x9', kind: 'album', date: { y: 2024, m: 3, d: 1, approx: false, label: '1 de marzo de 2024', auto: true }, title: 'Fotos del abuelo', place: '', people: [], cover: '/api/family/recuerdos/cover/x9' }
    ];
    const ctx = world({ memories: bad });
    for (const m of bad) expect(q(ctx, 'anio', m.id, { tries: 10 }), m.id).toBeNull();
    // an album's photo date counts when its own title says the same year
    const ok = { id: 'a-y1', kind: 'album', date: { y: 2024, m: 3, d: 1, approx: false, label: '1 de marzo de 2024', auto: true }, title: 'Verano 2024', place: '', people: [], cover: '/api/family/recuerdos/cover/y1' };
    const x = q(world({ memories: [ok] }), 'anio', 'a-y1');
    expect(x && x.answer).toBe('2024');
    expect(x.context.title).toBe('');   // its title says the year: hidden
  });
  test('the title and place are hidden when they say a year', () => {
    const ctx = world({ memories: [video('x-t', { date: { y: 1996, m: 1, d: 2, approx: false, label: '2 de enero de 1996' }, title: 'Verano 96', place: 'Calle 1996' })] });
    const x = q(ctx, 'anio', 'v-x-t');
    expect(x.context).toEqual({ title: '', place: '' });
  });
});

test.describe('¿Dónde fue?', () => {
  test('wrong places are far from the right one, never containing it, never a word of the moment', () => {
    const ctx = world();
    for (let seed = 1; seed <= 30; seed++) {
      const x = FT.question(ctx, 'lugar', 'normal', 'v-c-01', seed);
      expect(x).not.toBeNull();
      expect(x.answer).toBe('villa');
      const ids = x.options.map(o => o.id);
      expect(ids).toContain('villa');
      expect(ids).not.toContain('cerca');   // 13 km away: could be the same day out
      expect(ids).not.toContain('lago');    // an area is never a wrong option
      expect(ids).not.toContain('isla');
      for (const o of x.options) {
        if (o.id === 'villa') continue;
        const s = SPOTS.find(z => z.id === o.id);
        expect(FT.km(SPOTS[0], s)).toBeGreaterThanOrEqual(80);
      }
      expect(x.context.place).toBeUndefined();
      expect(allWords(x)).not.toContain('Villa Inventada');
    }
  });
  test('a moment of several places, or of a place not on the map, makes no question; a title that names an option is hidden', () => {
    const two = video('x-two', { place: 'Pueblo Norte y Caleta Sur', spots: ['norte', 'sur'] });
    const none = video('x-none', { place: 'Un lugar sin mapa', spots: [] });
    const named = video('x-named', { title: 'De Villa Inventada a la playa', place: 'Villa Inventada', spots: ['villa'] });
    const ctx = world({ memories: [two, none, named] });
    expect(q(ctx, 'lugar', 'v-x-two', { tries: 5 })).toBeNull();
    expect(q(ctx, 'lugar', 'v-x-none', { tries: 5 })).toBeNull();
    const x = q(ctx, 'lugar', 'v-x-named');
    expect(x.context.title).toBe('');
  });
});

test.describe('¿Quién sale aquí?', () => {
  test('the right one is tagged for sure; no wrong one is tagged anywhere on the tape, named in its words, or shares a first name', () => {
    const ctx = world();
    let made = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const x = FT.question(ctx, 'quien', 'normal', 'v-a-01', seed);
      if (!x) continue;
      made++;
      expect(['t:I3', 't:I6']).toContain(x.answer);
      const wrong = x.options.map(o => o.id).filter(id => id !== x.answer);
      // on the tape: Pedro, Ana (here), Luis and Laura (unsure) next to it
      for (const id of ['t:I3', 't:I6', 't:I7', 't:I5']) expect(wrong).not.toContain(id);
      expect(x.options.length).toBe(4);
      expect(labels(x).join(' ')).not.toMatch(/\d/);   // never a life year
    }
    expect(made).toBeGreaterThan(30);
  });
  test('someone written in the summary or a free-text name is never offered as absent', () => {
    const m = video('x-sum', { summary: 'Marta y Jorge llegan tarde; también Carla.', people: [who('t:I6')], open: { clip: '/c.mp4', tape: 'cinta-z' } });
    const ctx = world({ memories: [m] });
    let made = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const x = FT.question(ctx, 'quien', 'normal', 'v-x-sum', seed);
      if (!x) continue;
      made++;
      for (const id of ['t:I4', 't:I8', 't:I10']) expect(x.options.map(o => o.id)).not.toContain(id);
    }
    expect(made).toBeGreaterThan(30);
  });
  test('a family occasion or a group: the wrong ones were not born yet or no longer alive', () => {
    const m = video('x-grp', { date: { y: 2000, m: 6, d: 7, approx: false, label: '7 de junio de 2000' }, title: 'Cumpleaños en el jardín', summary: 'Llegan los primos y toda la familia.', people: [who('t:I6')], open: { clip: '/c.mp4', tape: 'cinta-g' } });
    const ctx = world({ memories: [m] });
    let made = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const x = FT.question(ctx, 'quien', 'normal', 'v-x-grp', seed);
      if (!x) continue;
      made++;
      for (const o of x.options) {
        if (o.id === x.answer) continue;
        const p = PERSONS[o.id];
        expect((p.by && p.by > 2000) || (p.dy && p.dy < 2000), o.id).toBeTruthy();
      }
    }
    // only Tomás (d. 1990) and Bruno (b. 2015) qualify: too few for 3 wrong options
    expect(made).toBe(0);
    // with two more who could not be there, it is made, and only with them
    const more = { 't:I20': P('Elena Antigua', null, 1900, 1970), 't:I21': P('Simón Nuevo', null, 2010) };
    const c2 = world({ memories: [m], persons: more });
    const seen = new Set();
    for (let seed = 1; seed <= 20; seed++) {
      const x = FT.question(c2, 'quien', 'normal', 'v-x-grp', seed);
      expect(x).not.toBeNull();
      x.options.filter(o => o.id !== x.answer).forEach(o => seen.add(o.id));
    }
    expect([...seen].sort()).toEqual(['t:I1', 't:I15', 't:I20', 't:I21']);
  });
  test('the one said to be filming is not the answer; an unsure tag is never the answer', () => {
    const m = video('x-cam', { summary: 'Ana sopla las velas mientras Luis filma.', people: [who('t:I7'), who('t:I9', true)], open: { clip: '/c.mp4', tape: 'cinta-f' } });
    const ctx = world({ memories: [m] });
    for (let seed = 1; seed <= 20; seed++) expect(FT.question(ctx, 'quien', 'normal', 'v-x-cam', seed)).toBeNull();
  });
  test('the title and place are hidden when they hold an option\'s name', () => {
    const m = video('x-tit', { date: { y: 2004, m: 1, d: 2, approx: false, label: '2 de enero de 2004' }, title: 'Ana en la playa', place: 'Casa de Carla', people: [who('t:I6')], open: { clip: '/c.mp4', tape: 'cinta-t' } });
    const ctx = world({ memories: [m] });
    let made = 0, withCarla = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const x = FT.question(ctx, 'quien', 'normal', 'v-x-tit', seed);
      if (!x) continue;
      made++;
      expect(x.context.title).toBe('');
      if (x.options.some(o => o.id === 't:I10')) { withCarla++; expect(x.context.place).toBe(''); }
      else expect(x.context.place).toBe('Casa de Carla');
    }
    expect(made).toBe(20);
    expect(withCarla).toBeGreaterThan(0);
  });
});

test.describe('¿Quién lo dijo?', () => {
  const D = (id, o) => Object.assign({ id, memory: 'v-a-01', t0: 1, t1: 4, kind: 'dicho', title: 'El papá brinda', text: 'Que vivan los novios y que viva el sol.', who: [who('t:I3')], date: null, place: 'Pueblo Norte', clip: '/api/family/recuerdos/clip/a1.mp4' }, o);
  test('a checked dicho of one sure speaker: never its title, never the speaker named in it', () => {
    const ctx = world({ dichos: [D('d1')] });
    const x = q(ctx, 'dicho', 'd1');
    expect(x).not.toBeNull();
    expect(x.answer).toBe('t:I3');
    expect(JSON.stringify(x.context)).not.toContain('papá');
    expect(x.context.title).toBeUndefined();
    expect(x.quote).toBe('Que vivan los novios y que viva el sol.');
    expect(x.media.sound).toEqual({ clip: '/api/family/recuerdos/clip/a1.mp4', t0: 1, t1: 4 });
    expect(x.reveal.memory.start).toBe(1);
  });
  test('no question from a dicho to check, of two voices, of an unsure speaker, or that names its speaker', () => {
    const ctx = world({
      dichos: [
        D('r1', { revisar: true }),
        D('r2', { who: [who('t:I3'), who('t:I5')] }),
        D('r3', { who: [who('t:I3', true)] }),
        D('r4', { text: 'Pedro dice que mañana llueve.' }),
        D('r5', { text: 'Bueno, salud.\n—¡Salud, salud!' }),
        D('r6', { who: [{ name: 'Un vecino', unsure: false }] })
      ]
    });
    for (const id of ['r1', 'r2', 'r3', 'r4', 'r5', 'r6']) expect(q(ctx, 'dicho', id, { tries: 5 }), id).toBeNull();
  });
});

test.describe('¿Qué son entre ellos?', () => {
  test('the kinship word is the tree\'s, and no wrong word is also true', () => {
    const ctx = world();
    const subs = FT.subjects(ctx, 'parentesco', 'normal');
    expect(subs.length).toBeGreaterThan(5);
    const truth = {
      'I3:I6': 'padre', 'I6:I3': 'hija', 'I1:I6': 'abuelo', 'I6:I1': 'nieta', 'I6:I7': 'hermana', 'I4:I6': 'tía',
      'I6:I4': 'sobrina', 'I6:I9': 'prima hermana', 'I3:I5': 'esposo', 'I11:I3': 'tío'
    };
    let made = 0;
    for (const s of subs) {
      const x = q(ctx, 'parentesco', s, { tries: 5 });
      if (!x) continue;
      made++;
      const pair = s.split(':').slice(0, 2).join(':');
      const right = x.options.find(o => o.id === x.answer).label.es;
      if (truth[pair]) expect(right, pair).toBe(truth[pair]);
      const rel = K.relate(K.index(TREE), pair.split(':')[0], pair.split(':')[1]);
      expect(right).toBe(K.term(rel, 'es', TREE.P[pair.split(':')[0]].z));
      expect(new Set(labels(x)).size).toBe(x.options.length);
      expect(x.prompt.es).not.toMatch(/\d/);
      for (const o of x.options) if (o.id !== x.answer) expect(o.label.es).not.toBe(right);
    }
    expect(made).toBe(subs.length);
  });
  test('no question about an adopted or half relation (the plain line only); nobody outside the tree', () => {
    const ctx = world();
    const subs = FT.subjects(ctx, 'parentesco', 'normal');
    expect(subs.some(s => /(^|:)I14(:|$)/.test(s.split('.')[0]))).toBe(false);
    expect(subs.some(s => s.includes('p0000000001'))).toBe(false);
  });
  test('without the tree there are no kinship questions', () => {
    expect(FT.subjects(world({ noKin: true }), 'parentesco', 'normal')).toEqual([]);
  });
});

test.describe('What is never asked', () => {
  test('a hospital, a clinic or a funeral: no question at all from that moment or its dichos', () => {
    const sick = [
      video('s-1', { title: 'Visita en la clínica', people: [who('t:I3'), who('t:I6')] }),
      video('s-2', { summary: 'Después del funeral, la familia se reúne.', people: [who('t:I3')] }),
      video('s-3', { title: 'Ana en el hospital', people: [who('t:I6')] })
    ];
    const ctx = world({ memories: sick, dichos: [{ id: 'ds', memory: 'v-s-1', t0: 0, t1: 2, kind: 'dicho', title: 'x', text: 'Que se mejore pronto.', who: [who('t:I3')] }] });
    for (const m of sick) for (const k of ['anio', 'lugar', 'quien']) expect(q(ctx, k, m.id, { tries: 3 }), k + ' ' + m.id).toBeNull();
    expect(q(ctx, 'dicho', 'ds', { tries: 3 })).toBeNull();
    expect(FT.sensitive(['Murió en 1990'])).toBe(true);
    expect(FT.sensitive(['Un paseo al cerro'])).toBe(false);
  });
  test('names never carry life years; set-apart moments and guests outside the tree are left out', () => {
    const ctx = world({
      memories: [video('ap-1', { aparte: 'viaje', people: [who('t:I6')] })],
      guests: ['p0000000001']
    });
    expect(ctx.persons['t:I1'].name).toBe('Tomás Prueba («el Tata»)');
    expect(ctx.persons['m:p0000000001']).toBeUndefined();
    expect(ctx.byId['v-ap-1']).toBeUndefined();
  });
});

test.describe('Rounds and ids', () => {
  test('the same arguments make the same question; its id says how to make it again', () => {
    const ctx = world();
    const a = FT.question(ctx, 'lugar', 'normal', 'v-c-01', 1234);
    const b = FT.question(ctx, 'lugar', 'normal', 'v-c-01', 1234);
    expect(a).toEqual(b);
    expect(FT.parseId(a.id)).toEqual({ kind: 'lugar', level: 'normal', subject: 'v-c-01', seed: 1234 });
    for (const bad of ['', 'lugar.n.v-c-01.0', 'foo.n.x.1', 'lugar.x.v.1', 'lugar.n.v c.1', 'lugar.n.v.99999999999']) expect(FT.parseId(bad), bad).toBeNull();
  });
  test('a round mixes the kinds asked, a moment once at most; the page never sees the answer', () => {
    const ctx = world();
    const r = FT.round(ctx, { kinds: ['anio', 'lugar', 'quien'], level: 'normal', n: 10, seed: 77 });
    expect(r.length).toBeGreaterThan(3);
    expect(new Set(r.map(x => x.kind)).size).toBeGreaterThan(1);
    const mems = r.map(x => x.reveal.memory && x.reveal.memory.id).filter(Boolean);
    expect(new Set(mems).size).toBe(mems.length);
    for (const x of r) {
      expect(['anio', 'lugar', 'quien']).toContain(x.kind);
      const p = FT.publicQ(x);
      expect(Object.keys(p).sort()).toEqual(expect.arrayContaining(['id', 'kind', 'prompt', 'media', 'context', 'options']));
      expect(p.answer).toBeUndefined();
      expect(p.reveal).toBeUndefined();
      expect(FT.answer(x, x.answer).correct).toBe(true);
      expect(FT.answer(x, 'nope').correct).toBe(false);
    }
    expect(FT.round(ctx, { kinds: ['anio'], n: 10, seed: 77 })).toEqual(FT.round(ctx, { kinds: ['anio'], n: 10, seed: 77 }));
  });
  test('kids: three options, and the people are the player\'s close family', () => {
    const ctx = world({ me: 'I6' });
    expect(Object.keys(ctx.close).sort()).toEqual(expect.arrayContaining(['t:I1', 't:I3', 't:I4', 't:I7', 't:I9']));
    expect(ctx.close['t:I10']).toBeUndefined();
    for (const k of FT.KINDS) {
      for (const s of FT.subjects(ctx, k, 'peques')) {
        const x = q(ctx, k, s, { level: 'peques', tries: 3 });
        if (!x) continue;
        expect(x.options.length).toBe(3);
        if (k === 'quien') for (const o of x.options) expect(ctx.close[o.id], o.id).toBe(1);
      }
    }
    const c = FT.counts(ctx, 'peques');
    expect(Object.keys(c)).toEqual(FT.KINDS);
  });
});

test.describe('The page\'s helpers', () => {
  function mem() { const m = new Map(); return { getItem: (k) => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)), m }; }
  test('the best score is the person\'s own, on this device, per level', () => {
    const st = mem();
    expect(FT.readBest(st, 'p0000000001', 'normal')).toBeNull();
    expect(FT.saveBest(st, 'p0000000001', 'normal', 6, 10)).toEqual({ best: { score: 6, n: 10 }, record: true });
    expect(FT.saveBest(st, 'p0000000001', 'normal', 4, 10)).toEqual({ best: { score: 6, n: 10 }, record: false });
    expect(FT.saveBest(st, 'p0000000001', 'peques', 3, 10).record).toBe(true);
    expect(FT.readBest(st, 'p0000000002', 'normal')).toBeNull();
    expect([...st.m.keys()]).toEqual(['zs_familia_trivia_p0000000001']);
  });
  test('the table: teams take turns, a right answer is a point for the team whose turn it is', () => {
    let t = FT.newTable(['Los Abuelos', '', 'x'.repeat(40)]);
    expect(t.teams.map(x => x.name)).toEqual(['Los Abuelos', 'Equipo 2', 'x'.repeat(24)]);
    t = FT.scoreTable(t, true); t = FT.scoreTable(t, false); t = FT.scoreTable(t, true); t = FT.scoreTable(t, true);
    expect(t.teams.map(x => x.score)).toEqual([2, 0, 1]);
    expect(t.turn).toBe(1);
    expect(FT.winners(t).map(x => x.name)).toEqual(['Los Abuelos']);
    expect(FT.newTable([]).teams.length).toBe(2);
  });
});
