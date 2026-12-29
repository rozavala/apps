/* ================================================================
   ¿CUÁNTO SABES DE LA FAMILIA? — the quiz, on the server
   (vps/family-trivia.js; the family site only, see vps/FAMILY_SITE.md "Trivia")

   A quiz made from what the site already holds: the moments of Recuerdos
   (their years, places and tagged people), the dichos (who says them) and
   the family tree (who is whose what). js/familia-trivia-engine.js makes
   the questions (pure, seeded); this reads the data, asks it, and keeps
   the right answers on the server: the page gets a question's options and
   learns which one is right only when it answers.

   It writes nothing. Scores are kept by the page in the person's own
   browser (no ranking of family members, nothing sent).

   Routes (GET only; while the app is on; anyone signed in with full access:
   a person limited to some circles, or an admin previewing one, gets a 404,
   as for a page that is not there):
     GET /api/family/trivia?nivel=normal|peques
         -> { kinds: [{ id, n }], level, recuerdos, arbol }   how many questions each kind can make now
     GET /api/family/trivia/ronda?tipos=anio,lugar,…&nivel=…&n=10&semilla=<1..2^31-1>
         -> { seed, level, questions: [{ id, kind, prompt, hint?, media, context, quote?, pair?,
              options: [{ id, label }] }] }   (no answers); at most 30 rounds a person a minute
     GET /api/family/trivia/respuesta?q=<question id>&r=<option id>
         -> { correct, right, label, say, memory, links }; 410 { code: 'gone' } when the data changed
            and the question cannot be made again (the page moves on), 400 for a choice that is not
            one of its options.
   A question's id says how to make it again (kind, level, subject, seed), so nothing is kept
   between requests and a restart loses nothing.

   Memory kinds need Recuerdos on; kinship needs Árbol on too (the tree is read here, with its own
   small index of parents and marriages, kept until the tree changes).
   ================================================================ */
'use strict';

const FT = require('../js/familia-trivia-engine.js');
const K = require('../js/arbol-kin.js');
const R = require('../js/recuerdos-engine.js');
const N = require('../js/navidad-engine.js');
const familyTree = require('./family-tree.js');
const DICHO = require('./family-recuerdos-dicho.js');
const crypto = require('crypto');

const TZ = 'America/Santiago';
const MAX_N = 30;
const MAX_SEED = 2147483647;

/** The tree trimmed to what kinship needs (sex, families, marriages ended), then indexed by arbol-kin. */
function kinIndex(tree) {
  const P = {}, F = {};
  const srcP = tree && typeof tree.P === 'object' && tree.P ? tree.P : {};
  const srcF = tree && typeof tree.F === 'object' && tree.F ? tree.F : {};
  for (const id of Object.keys(srcP)) {
    const p = srcP[id];
    if (!p || typeof p !== 'object') continue;
    P[id] = { z: p.z === 'M' || p.z === 'F' ? p.z : '', fc: Array.isArray(p.fc) ? p.fc.filter(x => typeof x === 'string') : [] };
    if (p.gone) P[id].gone = 1;
  }
  for (const id of Object.keys(srcF)) {
    const f = srcF[id];
    if (!f || typeof f !== 'object') continue;
    F[id] = {
      h: typeof f.h === 'string' ? f.h : null, w: typeof f.w === 'string' ? f.w : null,
      c: Array.isArray(f.c) ? f.c.filter(x => typeof x === 'string') : [],
      e: Array.isArray(f.e) ? f.e.filter(e => Array.isArray(e) && (e[0] === 'DIV' || e[0] === 'ANUL')).map(e => [e[0]]) : []
    };
  }
  return K.index({ P, F });
}

/**
 * deps: { dataDir, send, log?, now?, enabled: (appId) => bool,
 *         recuerdos: { quizData() -> { memories, dichos, persons, spots } },
 *         roster: () => [{ id, guest? }] }
 */
function create(deps) {
  const send = deps.send, log = deps.log || (() => {});
  const now = deps.now || (() => new Date());
  const allow = DICHO.limiter(now, 30, 60 * 1000);
  let kinCache = { key: null, kin: null };

  function kin() {
    let raw = null;
    try { raw = familyTree.readRaw(deps.dataDir); } catch { raw = null; }
    if (!raw) { kinCache = { key: null, kin: null }; return null; }
    if (kinCache.key === raw.key) return kinCache.kin;
    try {
      kinCache = { key: raw.key, kin: { K, idx: kinIndex(raw.load()) } };
    } catch (e) {
      log('[family] trivia: the tree could not be read (' + (e && e.message) + '); using the last good copy');
    }
    return kinCache.kin;
  }

  /** Everything the questions are made from, as this person may see it (full access only). */
  function ctxFor(me) {
    const on = deps.enabled('recuerdos');
    const data = on && deps.recuerdos && deps.recuerdos.quizData ? deps.recuerdos.quizData() : { memories: [], dichos: [], persons: {}, spots: [] };
    const guests = (deps.roster() || []).filter(r => r && r.guest).map(r => r.id);
    const k = on && deps.enabled('arbol') ? kin() : null;
    const fingerprint = crypto.createHash('sha1').update(JSON.stringify([data, guests, kinCache.key && k ? kinCache.key : ''])).digest('hex');
    const ctx = FT.prepare({
      memories: data.memories, dichos: data.dichos, persons: data.persons, spots: data.spots,
      kin: k, guests, me: me.treeId || null,
      thisYear: Number(N.localDay(TZ, now()).slice(0, 4)),
      dateLabel: (d, lang) => (lang === 'es' && d && d.label) ? d.label : R.dateLabel(Object.assign({}, d, { label: '' }), lang)
    });
    ctx.fingerprint = fingerprint;
    return { on, arbol: deps.enabled('arbol'), ctx };
  }
  // How many each kind can make takes a few hundred milliseconds on a big family: kept a minute for
  // the same data, the same player and level (the data's own fingerprint, so an edit shows at once)
  let countCache = new Map();
  function countsOf(c, me, level) {
    const key = [c.ctx.fingerprint, me.treeId || '', level].join('|');
    const t = now().getTime(), hit = countCache.get(key);
    if (hit && t - hit.at < 60 * 1000) return hit.counts;
    const counts = FT.counts(c.ctx, level);
    if (countCache.size > 50) countCache = new Map();
    countCache.set(key, { at: t, counts });
    return counts;
  }

  function levelOf(v) { return v === 'peques' ? 'peques' : v === 'normal' || v == null || v === '' ? 'normal' : null; }

  async function handle(req, res, segs, me) {
    const method = req.method;
    // not theirs: a person limited to some circles (or an admin's preview) gets what a missing page gets
    if (me.limited) { if (method !== 'GET' && method !== 'HEAD') req.resume(); return send(res, 404, { error: 'not found' }); }
    if (method !== 'GET') { if (method !== 'HEAD') req.resume(); return send(res, 405, { error: 'method not allowed' }); }
    const q = new URL(req.url || '/', 'http://family.invalid').searchParams;
    const [a] = segs;
    const n = segs.length;

    if (n === 0) {
      const level = levelOf(q.get('nivel'));
      if (!level) return send(res, 400, { error: 'nivel is normal or peques' });
      const c = ctxFor(me), counts = countsOf(c, me, level);
      return send(res, 200, { kinds: FT.KINDS.map(id => ({ id, n: counts[id] })), level, recuerdos: c.on, arbol: c.arbol });
    }

    if (n === 1 && a === 'ronda') {
      const level = levelOf(q.get('nivel'));
      if (!level) return send(res, 400, { error: 'nivel is normal or peques' });
      const tipos = (q.get('tipos') === null ? FT.KINDS.join(',') : q.get('tipos')).split(',');
      if (!tipos.length || tipos.length > FT.KINDS.length || tipos.some(t => !FT.KINDS.includes(t))) return send(res, 400, { error: 'tipos: some of ' + FT.KINDS.join(', ') });
      const count = q.get('n') === null ? 10 : Number(q.get('n'));
      if (!Number.isInteger(count) || count < 1 || count > MAX_N) return send(res, 400, { error: 'n is 1-' + MAX_N });
      let seed = q.get('semilla');
      if (seed === null || seed === '') seed = 1 + Math.floor(Math.random() * (MAX_SEED - 1));
      else if (!/^[1-9]\d{0,9}$/.test(seed) || Number(seed) > MAX_SEED) return send(res, 400, { error: 'semilla is 1-' + MAX_SEED });
      seed = Number(seed);
      if (!allow(me.id)) return send(res, 429, { error: 'too many rounds; wait a minute', code: 'limit' });
      const c = ctxFor(me);
      const questions = FT.round(c.ctx, { kinds: tipos, level, n: count, seed }).map(FT.publicQ);
      return send(res, 200, { seed, level, questions });
    }

    if (n === 1 && a === 'respuesta') {
      const id = FT.parseId(q.get('q'));
      const choice = q.get('r');
      if (!id || choice === null || choice.length > 80) return send(res, 400, { error: 'send q (a question id) and r (one of its options)' });
      const c = ctxFor(me);
      const qn = FT.question(c.ctx, id.kind, id.level, id.subject, id.seed);
      if (!qn) return send(res, 410, { error: 'that question cannot be made any more', code: 'gone' });
      if (!qn.options.some(o => o.id === choice)) return send(res, 400, { error: 'not one of its options' });
      return send(res, 200, FT.answer(qn, choice));
    }

    return send(res, 404, { error: 'not found' });
  }

  return { handle, ctxFor };
}

module.exports = { create, kinIndex };
