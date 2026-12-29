/* ================================================================
   RECETAS ENGINE — the family recipes' text logic (js/recetas-engine.js)

   No DOM, no storage, no network: the family server
   (vps/family-recetas.js) uses it for the list (what is searched, whether
   a recipe still has to be typed in) and the checks on tags; the page
   (js/recetas.js) uses it to draw a recipe, scale it and cook it;
   tests/unit/recetas-engine.spec.js tests it in Node.

   1. Lines. Ingredients and steps are typed one per line. A line that
      ends with ':' ("Para la masa:") or starts with '#' is a heading
      inside the list. A step's own number ("1.", "2)", "Paso 3:") is
      dropped: the page numbers the steps itself.
   2. Scaling (scaleLine). Only a quantity at the very start of a line
      (after a "-" or "•") that reads safely is changed: 2, 1,5 or 1.5,
      1/2, 1 1/2, ½, 1½, a range (2-3, 2 a 3, 2 o 3), a number glued to
      a metric unit (500g, 1kg, 250ml). Anything else (un, una, media, a
      gusto, una pizca, a number followed by °, %, :, x20, a date) is left
      exactly as typed and said so (scaled: false), so the page can mark
      it. After the quantity, the one word right after it may change
      between singular and plural when it is in a short fixed list (taza
      / tazas, huevo / huevos, cup / cups…); nothing else of the line is
      touched.
   3. Numbers come out as a cook writes them: whole numbers when they
      are whole; halves, thirds, quarters and eighths as fractions
      (1 1/2, or ½ when the line used those signs) under 10 of
      anything that is not grams or millilitres; grams and millilitres
      from 10 up as whole numbers; kilos and litres at most three
      decimals, anything else two, with the line's own decimal sign (a
      comma unless it used a point). "1.500 g" is read, and written, as
      thousands.
   4. Search: fold() drops accents and case, so "limon" finds "Limón".
   ================================================================ */
(function (root) {
  'use strict';

  function fold(s) {
    return String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  }

  // ---------------------------------------------------------------
  // Lines
  // ---------------------------------------------------------------
  function splitLines(text) {
    return String(text == null ? '' : text).replace(/\r\n?/g, '\n').split('\n').map(function (l) { return l.replace(/\s+/g, ' ').trim(); }).filter(Boolean);
  }
  var BULLET = /^(?:[-–•*·]\s*)/;
  function isHead(l) { return /^#/.test(l) || (/:$/.test(l) && !QTY_START.test(l.replace(BULLET, ''))); }
  function headText(l) { return l.replace(/^#+\s*/, '').replace(/:$/, '').trim(); }
  /** Ingredients: [{ text, head }] (a heading: "Para la masa"). */
  function ingredientItems(text) {
    return splitLines(text).map(function (l) {
      if (isHead(l)) return { text: headText(l), head: true };
      return { text: l.replace(BULLET, '').trim() || l, head: false };
    }).filter(function (x) { return x.text; });
  }
  /** Steps: [{ text, head }], their own numbers dropped. */
  function stepItems(text) {
    return splitLines(text).map(function (l) {
      if (/^#/.test(l) || (/:$/.test(l) && l.length <= 60 && !/[.!?]/.test(l.slice(0, -1)))) return { text: headText(l), head: true };
      var t = l.replace(BULLET, '').replace(/^(?:paso|step)\s*\d{1,3}\s*[.:)\-–]?\s*/i, '').replace(/^\d{1,3}\s*(?:[.)]\s+|[\-–]\s+(?!\d))/, '').replace(/^\d{1,3}[.)](?!\d)\s*/, '').trim();
      return { text: t || l, head: false };
    }).filter(function (x) { return x.text; });
  }
  /** A recipe with nothing typed in yet: only its photos ("Falta escribirla"). */
  function needsTyping(r) {
    return !!r && !splitLines(r.ingredients).length && !splitLines(r.steps).length;
  }

  // ---------------------------------------------------------------
  // Quantities
  // ---------------------------------------------------------------
  var UNI = { '½': 1 / 2, '¼': 1 / 4, '¾': 3 / 4, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': 1 / 8, '⅜': 3 / 8, '⅝': 5 / 8, '⅞': 7 / 8 };
  var UNI_RE = '[½¼¾⅓⅔⅛⅜⅝⅞]';
  // one amount: 1 1/2 | 1½ | 1/2 | ½ | 1,5 | 1.5 | 2
  var ONE = '(?:\\d{1,4}\\s+\\d{1,2}\\/\\d{1,2}|\\d{1,4}\\s?' + UNI_RE + '|\\d{1,2}\\/\\d{1,2}|' + UNI_RE + '|\\d{1,5}(?:[.,]\\d{1,3})?)';
  var QTY_START = new RegExp('^' + ONE);
  var LEAD = new RegExp('^(' + ONE + ')(?:(\\s*(?:-|–|\\s+a\\s+|\\s+o\\s+|\\s+ó\\s+|\\s+to\\s+|\\s+or\\s+)\\s*)(' + ONE + '))?');
  var METRIC = /^(?:g|gr|grs|gramos?|kg|kgs|kilos?|ml|cc|l|lt|lts|litros?|mg|oz|lb|lbs)\b/i;
  var SMALL_METRIC = /^(?:g|gr|grs|gramos?|ml|cc|mg)\b/i;
  var GLUED = /^(?:g|gr|grs|kg|kgs|ml|cc|l|lt|lts|mg|oz|lb|lbs)(?![\p{L}\p{N}])/iu;

  function readOne(s) {
    var m;
    s = s.trim();
    if ((m = /^(\d{1,4})\s+(\d{1,2})\/(\d{1,2})$/.exec(s))) return +m[3] ? +m[1] + +m[2] / +m[3] : null;
    if ((m = new RegExp('^(\\d{1,4})\\s?(' + UNI_RE + ')$').exec(s))) return +m[1] + UNI[m[2]];
    if ((m = /^(\d{1,2})\/(\d{1,2})$/.exec(s))) return +m[2] ? +m[1] / +m[2] : null;
    if (UNI[s] !== undefined) return UNI[s];
    if (/^\d{1,5}(?:[.,]\d{1,3})?$/.test(s)) return Number(s.replace(',', '.'));
    return null;
  }

  /**
   * The quantity at the start of a line, when it reads safely:
   * { bullet, amounts: [n] or [n, m], sep, text (as typed), rest, style } or null.
   * style: { uni: used ½-like signs, frac: used a fraction, point: used a decimal point }
   */
  function parseQty(line) {
    var s = String(line == null ? '' : line);
    var b = BULLET.exec(s), bullet = b ? b[0] : '';
    var body = s.slice(bullet.length);
    var m = LEAD.exec(body);
    if (!m) return null;
    var text = m[0], rest = body.slice(text.length);
    // a number that is not an amount: 10:30, 180°, 20%, 20x30, 1990-2000, 3/4/2020, 2.500.000
    if (/^\s*(?:[°º%:\/\d]|x\s*\d|[.,]\d)/i.test(rest)) return null;
    if (/^[.,]\S/.test(rest)) return null;
    // glued to letters: only a metric unit (500g, 1kg); "3er", "2da", "1ra" are not amounts
    if (/^\p{L}/u.test(rest) && !GLUED.test(rest)) return null;
    var a = readOne(m[1]), c = m[3] !== undefined ? readOne(m[3]) : null;
    if (a === null || !(a > 0) || (m[3] !== undefined && (c === null || !(c > 0)))) return null;
    if (a > 99999 || (c !== null && c > 99999)) return null;
    // three digits after a point or a comma. "1.500 g" is a thousand and a half grams, as Chile
    // writes it, never 1.5; "0,250 kg" and "1,500 kg" are decimals; anything else ("1.500 kg",
    // "1,500 g", "1.500 tazas") can be read two ways, so it is not touched
    var small = SMALL_METRIC.test(rest.trim()), thousands = false, unclear = false;
    [m[1], m[3]].forEach(function (t) {
      if (t === undefined || !/^\d+[.,]\d{3}$/.test(t) || /^0+[.,]/.test(t)) return;
      if (small && /^[1-9]\d{0,2}\.\d{3}$/.test(t)) thousands = true;
      else if (small || t.indexOf('.') >= 0 || !METRIC.test(rest.trim())) unclear = true;
    });
    if (unclear) return null;
    if (thousands) {
      if (/\d\.\d{3}$/.test(m[1])) a *= 1000;
      if (m[3] !== undefined && /\d\.\d{3}$/.test(m[3])) c *= 1000;
      a = Math.round(a); if (c !== null) c = Math.round(c);
    }
    // years, not amounts: 1990-2000, 2015
    if ([a, c].some(function (v) { return v !== null && Number.isInteger(v) && v >= 1800 && v <= 2100; }) && !/^\s*\p{L}/u.test(rest) && !GLUED.test(rest)) return null;
    return {
      bullet: bullet, amounts: c === null ? [a] : [a, c], sep: m[2] || '', text: text, rest: rest,
      style: { uni: new RegExp(UNI_RE).test(text), frac: /\//.test(text) || new RegExp(UNI_RE).test(text), point: !thousands && /\d\.\d/.test(text), thousands: thousands }
    };
  }

  function gcd(a, b) { return b ? gcd(b, a % b) : a; }
  /** A number as a cook writes it (see 3. above). unit: the word after it (for grams and the like). */
  function formatQty(x, style, unit) {
    style = style || {};
    var u = String(unit || '');
    if (!(x > 0) || !isFinite(x)) return '0';
    if (style.thousands && x >= 1000) return String(Math.round(x)).replace(/\B(?=(\d{3})+$)/g, '.');
    if (Math.abs(x - Math.round(x)) < 0.01 * Math.max(1, x / 10)) return String(Math.round(x));
    var small = SMALL_METRIC.test(u);
    if (small && x >= 10) return String(Math.round(x));
    if (!METRIC.test(u) && x < 10) {
      var whole = Math.floor(x), part = x - whole, best = null;
      [2, 3, 4, 8].forEach(function (d) {
        var n = Math.round(part * d);
        if (n > 0 && n < d && Math.abs(part - n / d) < 0.021 && !best) best = { n: n, d: d };
      });
      if (best) {
        var g = gcd(best.n, best.d), n = best.n / g, d = best.d / g;
        if (style.uni) {
          var sign = null;
          Object.keys(UNI).forEach(function (k) { if (!sign && Math.abs(UNI[k] - n / d) < 1e-9) sign = k; });
          if (sign) return (whole ? String(whole) : '') + sign;
        }
        return (whole ? whole + ' ' : '') + n + '/' + d;
      }
    }
    // kilos and litres keep the grams: 0,125 kg, not 0,13
    var r = x >= 100 ? Math.round(x) : METRIC.test(u) && !small ? Math.round(x * 1000) / 1000 : Math.round(x * 100) / 100;
    var t = String(r);
    return style.point ? t : t.replace('.', ',');
  }

  // the word right after an amount: singular and plural (Spanish and English), a short list
  var PLURAL = {
    taza: 'tazas', tacita: 'tacitas', cucharada: 'cucharadas', cucharadita: 'cucharaditas', cuchara: 'cucharas', cucharita: 'cucharitas',
    diente: 'dientes', huevo: 'huevos', yema: 'yemas', clara: 'claras', lata: 'latas', sobre: 'sobres', pizca: 'pizcas', kilo: 'kilos',
    gramo: 'gramos', litro: 'litros', unidad: 'unidades', paquete: 'paquetes', cebolla: 'cebollas', papa: 'papas', tomate: 'tomates',
    zanahoria: 'zanahorias', zapallo: 'zapallos', zapallito: 'zapallitos', durazno: 'duraznos', 'plátano': 'plátanos', pepino: 'pepinos', 'limón': 'limones', naranja: 'naranjas', manzana: 'manzanas', vaso: 'vasos', trozo: 'trozos', rama: 'ramas',
    ramita: 'ramitas', hoja: 'hojas', rebanada: 'rebanadas', tajada: 'tajadas', marraqueta: 'marraquetas', choclo: 'choclos', palta: 'paltas',
    pimiento: 'pimientos', 'pimentón': 'pimentones', ají: 'ajíes', presa: 'presas', pechuga: 'pechugas', pieza: 'piezas', botella: 'botellas',
    caja: 'cajas', bolsa: 'bolsas', frasco: 'frascos', puñado: 'puñados', atado: 'atados', 'filete': 'filetes', 'galleta': 'galletas',
    cup: 'cups', tablespoon: 'tablespoons', teaspoon: 'teaspoons', egg: 'eggs', clove: 'cloves', can: 'cans', pound: 'pounds', ounce: 'ounces',
    stick: 'sticks', slice: 'slices', pinch: 'pinches', onion: 'onions', potato: 'potatoes', tomato: 'tomatoes', lemon: 'lemons', piece: 'pieces'
  };
  var SINGULAR = {};
  Object.keys(PLURAL).forEach(function (k) { SINGULAR[PLURAL[k]] = k; });
  function agree(rest, many) {
    var m = /^(\s+)([\p{L}]+)/u.exec(rest);
    if (!m) return rest;
    var w = m[2], lw = w.toLowerCase(), to = null;
    if (many && PLURAL[lw]) to = PLURAL[lw];
    else if (!many && SINGULAR[lw]) to = SINGULAR[lw];
    if (!to) return rest;
    if (w.charAt(0) !== lw.charAt(0)) to = to.charAt(0).toUpperCase() + to.slice(1);
    return m[1] + to + rest.slice(m[0].length);
  }

  /**
   * One ingredient line scaled by k: { text, scaled, qty?, rest? } (qty: the new amount as text,
   * rest: the line after it, for the page to draw the amount apart). scaled: false when the line
   * has no amount it can read; text is then the line as typed. k === 1 gives the line as typed.
   */
  function scaleLine(line, k) {
    var s = String(line == null ? '' : line);
    var q = parseQty(s);
    if (!q) return { text: s, scaled: false };
    if (!(k > 0) || Math.abs(k - 1) < 1e-9) return { text: s, scaled: true, qty: q.bullet + q.text, rest: q.rest, same: true };
    var unit = (/^\s*([\p{L}]+)/u.exec(q.rest) || [])[1] || '';
    var vals = q.amounts.map(function (a) { return a * k; });
    var out = vals.map(function (v) { return formatQty(v, q.style, unit); });
    var sep = q.amounts.length > 1 ? (q.sep || '-') : '';
    var qty = out[0] + (out.length > 1 ? sep + out[1] : '');
    var top = vals[vals.length - 1];
    // the word after it agrees with the new amount: more than one is plural ("2 tazas"); one, or
    // a part of one, singular ("1 taza", "1/2 taza")
    var many = top > 1 + 1e-9;
    var rest = GLUED.test(q.rest) ? q.rest : agree(q.rest, many);
    return { text: q.bullet + qty + rest, scaled: true, qty: q.bullet + qty, rest: rest };
  }

  /** The factor for going from `servings` to `want` portions (1 when either is missing). */
  function factor(servings, want) {
    return servings > 0 && want > 0 ? want / servings : 1;
  }

  // ---------------------------------------------------------------
  // Search
  // ---------------------------------------------------------------
  /** Everything a list search looks in, folded. */
  function haystack(r) {
    if (!r) return '';
    var people = (r.members || []).map(function (m) { return m && typeof m === 'object' ? (m.name || '') + ' ' + (m.nick || '') : ''; }).join(' ');
    return fold([r.title, r.from, people, (r.tags || []).join(' '), r.ingredients, r.steps, r.story, r.time].join(' '));
  }
  /** Does the recipe match every word of the query (accents and case ignored)? */
  function matches(r, q) {
    var words = fold(q).split(' ').filter(Boolean);
    if (!words.length) return true;
    var hay = haystack(r);
    return words.every(function (w) { return hay.indexOf(w) >= 0; });
  }

  var api = {
    fold: fold, splitLines: splitLines, ingredientItems: ingredientItems, stepItems: stepItems, needsTyping: needsTyping,
    parseQty: parseQty, formatQty: formatQty, scaleLine: scaleLine, factor: factor, haystack: haystack, matches: matches
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.RecetasEngine = api;
})(typeof window !== 'undefined' ? window : this);
