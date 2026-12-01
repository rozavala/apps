/* ================================================================
   BANCO FAMILIA · APRENDE — banco-aprende.js
   The money lessons, games and simulations that used to be their own
   hub cards, Money Master (coins, notes and change) and Invest Quest
   (risk, return and the market), now live under Banco Familia, next to
   the kids' real savings.

   The two apps keep their pages (money-master.html, invest-quest.html)
   and their code; this is the way in, fitted to the kid's age:
     4–5   which coin is it, count it up, give change, the money museum
     6–8   + fewest pieces, the shopping list, pesos and dollars
     9+    + investing: the 10-year market game, the ideas and a quiz,
           and money math (percentages and ROI)
   A mode a kid has already played always shows, whatever the age.

   Progress is read from the apps' own saved data (zs_money_<kid>,
   zs_invest_<kid>), untouched: the stars are the same stars, counted by
   the same rules in js/auth.js, and the Trophy Room badges stay.
   Exposes one global: BancoAprende.
   ================================================================ */
var BancoAprende = (function () {
  'use strict';

  var TIERS = { beginner: 0, intermediate: 1, advanced: 2, expert: 3 };

  // Money Master's modes (same ids and minimum tiers as js/money-master.js).
  var MONEY = [
    { id: 'identify', en: 'Which coin?',      es: '¿Qué moneda es?',   desc: 'Look closely: what is it worth?',           minTier: 0 },
    { id: 'count',    en: 'Count it up',      es: 'Contar',            desc: 'Slide the coins and notes and add them up.', minTier: 0 },
    { id: 'change',   en: 'Give change',      es: 'Dar vuelto',        desc: 'Run the shop till.',                        minTier: 0 },
    { id: 'museum',   en: 'Money museum',     es: 'Museo del dinero',  desc: 'Who is on each coin and note.',             minTier: 0, noStars: true },
    { id: 'fewest',   en: 'Fewest pieces',    es: 'Menos piezas',      desc: 'Make an amount with as few as you can.',     minTier: 1 },
    { id: 'budget',   en: 'Shopping list',    es: 'Lista de compras',  desc: 'Fill the basket and stay on budget.',       minTier: 1 },
    { id: 'compare',  en: 'Pesos and dollars', es: 'Pesos y dólares',  desc: 'Weigh pesos against dollars.',              minTier: 1, cur: 'clp' },
    { id: 'challenge', en: 'Challenge',       es: 'Desafío',           desc: 'Totals, discounts and word problems.',      minTier: 1 }
  ];

  // Invest Quest, for 9 and up (or anyone who has played it before).
  var INVEST = [
    { id: 'play', en: 'Play the market', es: 'Juega a invertir',   desc: 'Grow your money over 10 years: bonds, companies, the S&P 500.' },
    { id: 'learn', en: 'Ideas and quiz', es: 'Ideas y prueba',     desc: 'Risk, return, ROI, diversifying, compounding.' },
    { id: 'math', en: 'Money math',      es: 'Matemática del dinero', desc: 'Percentages, ROI and totals.' }
  ];

  function esc(s) { return typeof escHtml === 'function' ? escHtml(s) : String(s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function user() { return typeof getActiveUser === 'function' ? getActiveUser() : null; }
  function tierIdx() {
    var u = user();
    var t = typeof getAgeTier === 'function' ? getAgeTier(u && u.age) : 'intermediate';
    return TIERS[t] != null ? TIERS[t] : 1;
  }
  function load(prefix) {
    var u = user();
    if (!u || !u.name) return {};
    try { return JSON.parse(localStorage.getItem(prefix + u.name.toLowerCase().replace(/\s+/g, '_'))) || {}; } catch (e) { return {}; }
  }
  function stars(id, d) { return typeof getAppStars === 'function' ? getAppStars(id, d) : 0; }

  // Best stars a Money Master mode has, in either currency.
  function moneyBest(d, m) {
    if (m.noStars) return null;
    var best = 0, played = false;
    (m.cur ? [m.cur] : ['clp', 'usd']).forEach(function (c) {
      var r = d[c] && d[c][m.id];
      if (r && typeof r === 'object') { played = true; best = Math.max(best, r.stars || 0); }
    });
    return { stars: best, played: played };
  }
  function investBest(d, id) {
    if (id === 'play') return { stars: Math.min(3, d.bestStars || 0), played: (d.games || 0) > 0 };
    if (id === 'learn') return { stars: (d.quizBest || 0) >= 7 ? 1 : 0, played: d.quizBest != null };
    var n = Object.keys(d.mathBest || {}).length;
    return { stars: n, played: n > 0 };
  }
  function investShown(d) {
    return tierIdx() >= 2 || (d.games || 0) > 0 || d.quizBest != null || Object.keys(d.mathBest || {}).length > 0;
  }

  // ── art ──
  // Coins and notes from Money Master's own drawings (js/money-master-art.js).
  function moneyArt(id) {
    var A = window.MMArt, D = window.MM_DATA;
    if (!A || !D) return '<span class="bk-ap-fallback" aria-hidden="true">$</span>';
    var c = function (v, px, side) { var sp = D.coinSpec('CLP', v); return sp ? A.coin(sp, { px: px, side: side || 'rev' }) : ''; };
    var n = function (v, px) { var sp = D.noteSpec('CLP', v); return sp ? A.note(sp, { px: px, side: 'obv' }) : ''; };
    switch (id) {
      case 'identify': return c(500, 54, 'obv');
      case 'count': return '<span class="bk-ap-stack">' + c(100, 30) + c(500, 38) + c(50, 28) + '</span>';
      case 'change': return '<span class="bk-ap-stack">' + n(1000, 64) + c(100, 30) + '</span>';
      case 'museum': return n(20000, 78);
      case 'fewest': return '<span class="bk-ap-stack">' + c(500, 40) + c(10, 28) + '</span>';
      case 'budget': return A.item ? '<span class="bk-ap-stack">' + A.item('bread', 40) + A.item('milk', 40) + '</span>' : c(100, 44);
      case 'compare': return '<span class="bk-ap-stack">' + c(100, 40) + (D.coinSpec('USD', 25) ? A.coin(D.coinSpec('USD', 25), { px: 40, side: 'obv' }) : '') + '</span>';
      default: return '<span class="bk-ap-stack">' + n(5000, 64) + c(500, 30) + '</span>';
    }
  }
  function investArt(id) {
    if (id === 'play') {
      return '<svg viewBox="0 0 64 48" width="64" height="48" aria-hidden="true">' +
        '<rect x="1" y="1" width="62" height="46" rx="8" fill="#eef2ff" stroke="#c7d2fe"/>' +
        '<g fill="#a5b4fc"><rect x="9" y="30" width="7" height="12" rx="1.5"/><rect x="20" y="24" width="7" height="18" rx="1.5"/><rect x="31" y="27" width="7" height="15" rx="1.5"/><rect x="42" y="16" width="7" height="26" rx="1.5"/></g>' +
        '<path d="M8 30 L20 22 L31 26 L44 12 L56 8" fill="none" stroke="#059669" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>' +
        '<path d="M50 7 L57 7.5 L56 14" fill="none" stroke="#059669" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    }
    if (id === 'learn') {
      return '<svg viewBox="0 0 64 48" width="64" height="48" aria-hidden="true">' +
        '<path d="M32 12 C24 6 12 6 6 9 V41 C12 38 24 38 32 44 Z" fill="#fef3c7" stroke="#d97706" stroke-width="2" stroke-linejoin="round"/>' +
        '<path d="M32 12 C40 6 52 6 58 9 V41 C52 38 40 38 32 44 Z" fill="#fffbeb" stroke="#d97706" stroke-width="2" stroke-linejoin="round"/>' +
        '<g stroke="#f59e0b" stroke-width="2" stroke-linecap="round"><path d="M12 17 H26"/><path d="M12 23 H26"/><path d="M12 29 H22"/></g>' +
        '<path d="M38 30 L44 22 L48 26 L53 17" fill="none" stroke="#059669" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    }
    return '<svg viewBox="0 0 64 48" width="64" height="48" aria-hidden="true">' +
      '<rect x="14" y="2" width="36" height="44" rx="6" fill="#ecfdf5" stroke="#10b981" stroke-width="2"/>' +
      '<rect x="19" y="7" width="26" height="10" rx="2" fill="#064e3b"/>' +
      '<text x="42" y="15" text-anchor="end" font-family="Nunito, sans-serif" font-size="8" font-weight="900" fill="#a7f3d0">12%</text>' +
      '<g fill="#a7f3d0">' + [0, 1, 2].map(function (r) { return [0, 1, 2].map(function (c) { return '<rect x="' + (19 + c * 9.5) + '" y="' + (21 + r * 8) + '" width="7" height="6" rx="1.5"/>'; }).join(''); }).join('') + '</g></svg>';
  }

  function starRow(n, max) {
    var s = '';
    for (var i = 0; i < max; i++) s += '<span class="bk-ap-star' + (i < n ? ' on' : '') + '" aria-hidden="true">★</span>';
    return '<span class="bk-ap-stars" aria-label="' + n + ' of ' + max + ' stars">' + s + '</span>';
  }

  function tile(href, art, it, prog, maxStars) {
    var little = tierIdx() === 0;
    return '<a class="bk-ap-tile" href="' + esc(href) + '"' + (little ? ' data-speak="' + esc(it.es + ' · ' + it.en) + '"' : '') + '>' +
      '<span class="bk-ap-art">' + art + '</span>' +
      '<span class="bk-ap-txt"><b>' + esc(it.en) + '</b><span class="bk-ap-es" lang="es">' + esc(it.es) + '</span>' +
        (little ? '' : '<span class="bk-ap-desc">' + esc(it.desc) + '</span>') +
        (prog ? (prog.played || prog.stars ? starRow(Math.min(prog.stars, maxStars), maxStars) : '<span class="bk-ap-new">New · Nuevo</span>') : '') +
      '</span></a>';
  }

  // Which Money Master modes this kid sees.
  function moneyModes(d) {
    var t = tierIdx();
    return MONEY.filter(function (m) { var b = moneyBest(d, m); return m.minTier <= t || (b && b.played); });
  }

  // The short card on Banco's home screen.
  function teaser() {
    var md = load('zs_money_'), idd = load('zs_invest_');
    var ms = stars('money', md), is = stars('invest', idd), showInvest = investShown(idd);
    var total = ms + (showInvest ? is : 0);
    return '<button type="button" class="bk-ap-teaser" onclick="Banco.go(\'learn\')">' +
      '<span class="bk-ap-teaser-art">' + moneyArt('count') + '</span>' +
      '<span class="bk-ap-teaser-txt"><b>Learn · Aprende</b>' +
        '<span>' + (showInvest ? 'Coins and change, budgets, and how investing works' : 'Coins, notes and giving change') + '</span>' +
        (total ? '<span class="bk-ap-count">★ ' + total + ' star' + (total === 1 ? '' : 's') + '</span>' : '') +
      '</span><span class="bk-ap-go" aria-hidden="true">›</span></button>';
  }

  // The Learn screen.
  function render() {
    var md = load('zs_money_'), idd = load('zs_invest_');
    var u = user();
    var moneyTiles = moneyModes(md).map(function (m) {
      return tile('money-master.html?mode=' + m.id + '&from=banco', moneyArt(m.id), m, moneyBest(md, m), 3);
    }).join('');
    var invest = investShown(idd) ? (
      '<h2 class="bk-h2">📈 Investing · Invertir <small class="bk-ap-sum">★ ' + stars('invest', idd) + '</small></h2>' +
      '<p class="bk-small bk-ap-intro">Your Banco money is in 🛡️ Bonds and the 📈 S&amp;P 500. Here you can try ten years in a minute, and see why prices go up and down.</p>' +
      '<div class="bk-ap-grid">' + INVEST.map(function (it) {
        return tile('invest-quest.html?go=' + it.id + '&from=banco', investArt(it.id), it, investBest(idd, it.id), it.id === 'math' ? 4 : (it.id === 'play' ? 3 : 1));
      }).join('') + '</div>') : '';
    return '<div class="bk-top"><button type="button" class="bk-ghost" onclick="Banco.go(\'home\')">← Banco Familia</button></div>' +
      '<div class="bk-card bk-ap-head"><h2>📚 Learn · Aprende</h2>' +
        '<p class="bk-small">Practise with money before you use it' + (u && u.name ? ', ' + esc(u.name) : '') + '. Every game here earns stars.</p></div>' +
      '<h2 class="bk-h2">🪙 Coins and notes · Monedas y billetes <small class="bk-ap-sum">★ ' + stars('money', md) + '</small></h2>' +
      '<div class="bk-ap-grid">' + moneyTiles + '</div>' + invest;
  }

  return { render: render, teaser: teaser, MONEY: MONEY, INVEST: INVEST, _investShown: investShown };
})();
