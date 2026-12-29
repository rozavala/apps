// @ts-check
// js/recetas-engine.js: the family recipes' text logic, in Node. Lines (headings, a step's own
// number dropped), what still has to be typed in, scaling an amount only when it reads safely
// (the rest of the line as typed), numbers as a cook writes them, and the accent-blind search.
// Every recipe line is invented.
const { test, expect } = require('@playwright/test');
const E = require('../../js/recetas-engine.js');

test.describe('Recetas engine', () => {
  test('fold drops accents, case and extra spaces', () => {
    expect(E.fold('  Limón  CON   Azúcar ')).toBe('limon con azucar');
    expect(E.fold('Ñandú')).toBe('nandu');
    expect(E.fold(null)).toBe('');
  });

  test('ingredients: one per line, headings, bullets', () => {
    expect(E.ingredientItems('Para la masa:\n- 2 tazas de harina\n\n• 1 huevo\n# Relleno\n1/2 taza: azúcar\n  ')).toEqual([
      { text: 'Para la masa', head: true },
      { text: '2 tazas de harina', head: false },
      { text: '1 huevo', head: false },
      { text: 'Relleno', head: true },
      { text: '1/2 taza: azúcar', head: false }   // an amount first: not a heading
    ]);
    expect(E.ingredientItems('')).toEqual([]);
    expect(E.ingredientItems(null)).toEqual([]);
  });

  test('steps: their own numbers are dropped, headings kept', () => {
    expect(E.stepItems('1. Prender el horno.\n2) Batir los huevos\nPaso 3: Hornear 40 minutos.\nPara la salsa:\n- Mezclar todo\n10 minutos de reposo')).toEqual([
      { text: 'Prender el horno.', head: false },
      { text: 'Batir los huevos', head: false },
      { text: 'Hornear 40 minutos.', head: false },
      { text: 'Para la salsa', head: true },
      { text: 'Mezclar todo', head: false },
      { text: '10 minutos de reposo', head: false }   // a number that is not a step number stays
    ]);
  });

  test('needsTyping: only photos, nothing typed in', () => {
    expect(E.needsTyping({ ingredients: '', steps: '  \n ' })).toBe(true);
    expect(E.needsTyping({ ingredients: '2 huevos', steps: '' })).toBe(false);
    expect(E.needsTyping({ ingredients: '', steps: 'Batir' })).toBe(false);
  });

  test('scaling: whole numbers, decimals, fractions, mixed, unicode, ranges, glued units', () => {
    const s = (l, k) => E.scaleLine(l, k).text;
    expect(s('2 tazas de harina', 2)).toBe('4 tazas de harina');
    expect(s('1 taza de azúcar', 2)).toBe('2 tazas de azúcar');
    expect(s('2 tazas de leche', 0.5)).toBe('1 taza de leche');
    expect(s('1/2 taza de leche', 3)).toBe('1 1/2 tazas de leche');
    expect(s('1/2 taza de aceite', 2)).toBe('1 taza de aceite');
    expect(s('1 1/2 taza de harina', 2)).toBe('3 tazas de harina');
    expect(s('½ cucharadita de sal', 2)).toBe('1 cucharadita de sal');
    expect(s('1½ taza de agua', 3)).toBe('4½ tazas de agua');
    expect(s('3 huevos', 0.5)).toBe('1 1/2 huevos');
    expect(s('4 papas', 0.25)).toBe('1 papa');
    expect(s('1,5 litros de agua', 2)).toBe('3 litros de agua');
    expect(s('1,5 kg de carne', 3)).toBe('4,5 kg de carne');
    expect(s('1.5 kg de carne', 3)).toBe('4.5 kg de carne');   // the line's own decimal sign
    expect(s('1 kg de papas', 0.5)).toBe('0,5 kg de papas');
    expect(s('500g de carne molida', 1.5)).toBe('750g de carne molida');
    expect(s('250 gr de mantequilla', 1 / 3)).toBe('83 gr de mantequilla');   // grams: whole
    expect(s('200 ml de crema', 0.5)).toBe('100 ml de crema');
    expect(s('2-3 dientes de ajo', 2)).toBe('4-6 dientes de ajo');
    expect(s('2 o 3 dientes de ajo', 2)).toBe('4 o 6 dientes de ajo');
    expect(s('2 a 3 tazas de caldo', 2)).toBe('4 a 6 tazas de caldo');
    expect(s('- 2 huevos', 2)).toBe('- 4 huevos');
    expect(s('1 Taza de harina', 2)).toBe('2 Tazas de harina');
    expect(s('1/3 taza de azúcar', 2)).toBe('2/3 taza de azúcar');
    expect(s('1/4 taza', 3)).toBe('3/4 taza');
  });

  test('scaling: only the amount (and the word right after it) changes; the rest as typed', () => {
    expect(E.scaleLine('1 lata (400 g) de tomates', 2).text).toBe('2 latas (400 g) de tomates');
    expect(E.scaleLine('2 huevos (o 3 si son chicos)', 2).text).toBe('4 huevos (o 3 si son chicos)');
    const r = E.scaleLine('2 tazas de harina cernida', 1.5);
    expect(r).toMatchObject({ scaled: true, qty: '3', rest: ' tazas de harina cernida' });
  });

  test('scaling: what does not read safely is left exactly as typed', () => {
    for (const l of ['una pizca de sal', 'Sal a gusto', 'un huevo', 'media taza de leche', 'Horno a 180°', '180° de horno', '10:30 sacar del horno',
      '20x30 el molde', '3er huevo', '2da capa', '1990-2000', '2015', '20% de grasa', '2.500.000', '3/4/2020', 'Aceite para freír', '']) {
      const r = E.scaleLine(l, 2);
      expect(r, l).toEqual({ text: l, scaled: false });
    }
  });

  test('scaling by one gives the line as typed', () => {
    expect(E.scaleLine('1/2 taza de leche', 1)).toMatchObject({ text: '1/2 taza de leche', scaled: true, same: true });
    expect(E.scaleLine('una pizca', 1)).toEqual({ text: 'una pizca', scaled: false });
  });

  test('formatQty: as a cook writes it', () => {
    expect(E.formatQty(2)).toBe('2');
    expect(E.formatQty(1.5)).toBe('1 1/2');
    expect(E.formatQty(0.75)).toBe('3/4');
    expect(E.formatQty(1 / 3)).toBe('1/3');
    expect(E.formatQty(0.125)).toBe('1/8');
    expect(E.formatQty(1.5, { uni: true })).toBe('1½');
    expect(E.formatQty(0.5, { uni: true })).toBe('½');
    expect(E.formatQty(12.5)).toBe('12,5');
    expect(E.formatQty(12.5, { point: true })).toBe('12.5');
    expect(E.formatQty(1.7)).toBe('1,7');
    expect(E.formatQty(1.5, {}, 'kg')).toBe('1,5');
    expect(E.formatQty(337.5, {}, 'g')).toBe('338');
    expect(E.formatQty(2.5, {}, 'g')).toBe('2,5');
  });

  test('three digits after a point: thousands in grams (as Chile writes them), never a decimal; unclear ones untouched', () => {
    const x = (l, k) => E.scaleLine(l, k).text;
    expect(x('1.500 g de harina', 2)).toBe('3.000 g de harina');
    expect(x('1.500 g de harina', 0.5)).toBe('750 g de harina');
    expect(x('1.000-1.500 cc de leche', 2)).toBe('2.000-3.000 cc de leche');
    expect(x('0,250 kg de queso', 0.5)).toBe('0,125 kg de queso');
    expect(x('1,500 kg de carne', 2)).toBe('3 kg de carne');
    for (const l of ['1.500 kg de carne', '1,500 g de azúcar', '1.500 tazas']) expect(E.scaleLine(l, 2)).toEqual({ text: l, scaled: false });
  });

  test('a step keeps an amount it starts with: only its own number goes', () => {
    const t = (l) => E.stepItems(l)[0].text;
    expect(t('1.5 litros de agua a hervir')).toBe('1.5 litros de agua a hervir');
    expect(t('2 - 3 minutos de reposo')).toBe('2 - 3 minutos de reposo');
    expect(t('1. 2 huevos se baten')).toBe('2 huevos se baten');
    expect(t('2 - Mezclar')).toBe('Mezclar');
    expect(t('1.Batir')).toBe('Batir');
  });

  test('factor between portions', () => {
    expect(E.factor(4, 8)).toBe(2);
    expect(E.factor(6, 3)).toBe(0.5);
    expect(E.factor(null, 3)).toBe(1);
  });

  test('search: every word, accents and case ignored, in the title, whose, people, tags and text', () => {
    const r = { title: 'Queque de Limón', from: 'La receta de la tía Prueba', members: [{ name: 'Ana Ejemplo', nick: 'Anita' }], tags: ['postre', 'once'],
      ingredients: '2 tazas de harina\n3 huevos', steps: 'Batir y hornear', story: 'Se hacía los domingos', time: '1 hora' };
    expect(E.matches(r, 'limon')).toBe(true);
    expect(E.matches(r, 'QUEQUE   limón')).toBe(true);
    expect(E.matches(r, 'tia prueba')).toBe(true);
    expect(E.matches(r, 'anita')).toBe(true);
    expect(E.matches(r, 'once')).toBe(true);
    expect(E.matches(r, 'harina huevos')).toBe(true);
    expect(E.matches(r, 'domingos')).toBe(true);
    expect(E.matches(r, 'chocolate')).toBe(false);
    expect(E.matches(r, 'limon chocolate')).toBe(false);
    expect(E.matches(r, '')).toBe(true);
  });
});
