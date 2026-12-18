/* ================================================================
   ZAVALA SERRA APPS — Shared Auth & Stats (auth.js)
   
   Handles:
   - Profile management (localStorage 'zs_profiles')
   - Active user session ('zs_active_user')
   - Cross-app star aggregation (getTotalStars)
   - Explorer Ranks (getExplorerRank)
   ================================================================ */

var AVATARS = ['🦊','🐱','🐶','🦋','🐰','🐸','🦄','🐨','🦁','🐧','🦖','🐬'];
var COLORS  = ['#7C3AED','#EF4444','#F59E0B','#10B981','#0EA5E9','#EC4899','#F97316','#14B8A6'];
// 2 and 3 are for the toddler corner (Peques); every other app treats
// them like 4 and 5 (getAgeTier: 'beginner').
var AGE_OPTIONS = [
  { age: 2,  label: '2' },
  { age: 3,  label: '3' },
  { age: 4,  label: '4' },
  { age: 5,  label: '5' },
  { age: 6,  label: '6' },
  { age: 7,  label: '7' },
  { age: 8,  label: '8' },
  { age: 9,  label: '9' },
  { age: 10, label: '10' },
  { age: 11, label: '11+' }
];

// ── Birthdays ─────────────────────────────────────────────────────
// A profile may carry a birthday ('YYYY-MM-DD', with the year). Then its age
// is worked out from it each time profiles are read, so it goes up by itself
// on the birthday and works for grown-ups too. Without one, the age picked by
// hand (4 to 11+) is used, as before.
function ageFromBirthday(bday, now) {
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(bday || ''));
  if (!m) return null;
  var y = +m[1], mo = +m[2], d = +m[3];
  if (y < 1900 || mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  now = now || new Date();
  var age = now.getFullYear() - y;
  if (now.getMonth() + 1 < mo || (now.getMonth() + 1 === mo && now.getDate() < d)) age--;
  return age >= 0 && age < 130 ? age : null;
}
function isBirthdayToday(p, now) {
  var m = p && /^\d{4}-(\d{2})-(\d{2})$/.exec(String(p.birthday || ''));
  if (!m) return false;
  now = now || new Date();
  return now.getMonth() + 1 === +m[1] && now.getDate() === +m[2];
}
function _withBirthdayAge(p) {
  if (p && p.birthday) {
    var a = ageFromBirthday(p.birthday);
    if (a != null) p.age = a;
  }
  return p;
}

var STORAGE_KEY = 'zs_profiles';
var ACTIVE_KEY  = 'zs_active_user';

var _cachedProfiles = null;
var _profilesCached = false;
var _cachedActiveUser = null;
var _activeUserCached = false;

// ── Profiles ──────────────────────────────────────────────────────

function getProfiles() {
  if (_profilesCached) return _cachedProfiles || [];
  try {
    var raw = localStorage.getItem(STORAGE_KEY);
    var parsed = raw ? JSON.parse(raw) : [];
    
    // Fix for corrupted array-to-object serialization
    if (parsed && !Array.isArray(parsed)) {
      var keys = [];
      for (var prop in parsed) { if (/^\d+$/.test(prop)) keys.push(prop); }
      parsed = keys.sort(function(a, b){ return Number(a) - Number(b); })
                   .map(function(k){ return parsed[k]; })
                   .filter(function(x){ return !!x; });
    }
    
    (parsed || []).forEach(_withBirthdayAge);
    _cachedProfiles = parsed || [];
    _profilesCached = true;
    return _cachedProfiles;
  } catch (e) {
    if (typeof Debug !== 'undefined') Debug.error('[Auth] Failed to parse profiles', e.message);
    return [];
  }
}

function saveProfiles(profiles) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(profiles));
    _cachedProfiles = profiles;
    _profilesCached = true;
  } catch (e) {
    if (typeof Debug !== 'undefined') Debug.error('[Auth] Failed to save profiles', e.message);
  }
}

// ── Active User ───────────────────────────────────────────────────

function setActiveUser(user) {
  // On the family site the signed-in person is the only user (see below)
  if (zsFamilySite()) return;
  if (typeof Debug !== 'undefined') Debug.log('[Auth] setActiveUser: ' + (user ? user.name : 'null'));
  if (!user) {
    localStorage.removeItem(ACTIVE_KEY);
    try { sessionStorage.removeItem(ACTIVE_KEY); } catch(e) {}
    _cachedActiveUser = null;
    _activeUserCached = true;
  } else {
    var json = JSON.stringify(user);
    _cachedActiveUser = user;
    _activeUserCached = true;
    
    try {
      localStorage.setItem(ACTIVE_KEY, json);
      if (typeof Debug !== 'undefined') Debug.log('[Auth] setActiveUser saved to localStorage');
    } catch (e) {
      if (typeof Debug !== 'undefined') Debug.warn('[Auth] localStorage FULL, falling back to sessionStorage');
      try {
        sessionStorage.setItem(ACTIVE_KEY, json);
      } catch (e2) {
        if (typeof Debug !== 'undefined') Debug.error('[Auth] ALL STORAGE FAILED', e2.message);
      }
    }
  }
}

function getActiveUser() {
  if (zsFamilySite()) return _zsFamilyUser();
  if (_activeUserCached && _cachedActiveUser) return _cachedActiveUser;
  try {
    var raw = localStorage.getItem(ACTIVE_KEY) || sessionStorage.getItem(ACTIVE_KEY);
    _cachedActiveUser = raw ? _withBirthdayAge(JSON.parse(raw)) : null;
    _activeUserCached = true;
    return _cachedActiveUser;
  } catch (e) {
    return null;
  }
}

function getGreeting() {
  var h = new Date().getHours();
  if (h < 12) return zsT('¡Buenos días!', 'Good morning!');
  if (h < 17) return zsT('¡Buenas tardes!', 'Good afternoon!');
  return zsT('¡Buenas noches!', 'Good evening!');
}

// ── Language ──────────────────────────────────────────────────────
// Each kid has a language for the shared screens: 'es', 'en' or 'both'
// (Spanish first, English beside or under it). It lives on the profile,
// so it syncs with the profile. A profile with no setting reads as
// English, which is what the shared screens always were; nothing changes
// until a parent picks one.

// ── The extended-family site (zavalaguzman.com) ─────────────────
// There, vps/family-site.js writes two tags into every page it serves:
//   <meta name="zs-site" content="family">
//   <meta name="zs-family" content='{"id":"p…","name":…,"lang":…,"isAdmin":…}'>
// (the person from their verified Cloudflare Access login). The active
// user is that person: no profile picker, no kid PIN, no local profiles.
// Their data is keyed by their id (zsUserKey), not by their name, so a
// new name keeps everything. On the household site none of this applies.
var ZS_FAMILY_HOSTS = ['zavalaguzman.com', 'www.zavalaguzman.com', 'apps.rozavala.com'];
var ZS_FAMILY_ID = /^p[a-f0-9]{12}$/;
var _zsFam;   // undefined until read; null off the family site

function _zsFamilyRead() {
  if (_zsFam !== undefined) return _zsFam;
  _zsFam = null;
  try {
    var site = document.querySelector('meta[name="zs-site"]');
    if ((site && site.getAttribute('content') === 'family') || ZS_FAMILY_HOSTS.indexOf(location.hostname) >= 0) {
      _zsFam = { me: null, user: null };
      var tag = document.querySelector('meta[name="zs-family"]'), me = null;
      try { me = tag ? JSON.parse(tag.getAttribute('content')) : null; } catch (e) { me = null; }
      zsFamilySetMe(me);
    }
  } catch (e) {}
  return _zsFam;
}

// Is this the extended-family site?
function zsFamilySite() { return !!_zsFamilyRead(); }

// The signed-in person ({ id, name, lang, isAdmin, named }), or null.
function zsFamilyMe() { var f = _zsFamilyRead(); return f ? f.me : null; }

// After /api/me answers (or the person renamed themselves).
function zsFamilySetMe(me) {
  var f = _zsFam;
  if (!f || !me || typeof me !== 'object' || !ZS_FAMILY_ID.test(String(me.id))) return;
  f.me = {
    id: me.id,
    name: String(me.name || '').slice(0, 40) || 'Familia',
    lang: KID_LANGS.indexOf(me.lang) >= 0 ? me.lang : 'es',
    isAdmin: !!me.isAdmin,
    named: !!me.named,
    // an admin's link from this person's email to someone in the tree (Árbol)
    treeId: typeof me.treeId === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(me.treeId) ? me.treeId : null
  };
  f.user = {
    name: f.me.name,
    familyId: f.me.id,
    age: 40,                       // grown-ups' level in every app
    avatar: f.me.name.charAt(0).toUpperCase(),
    color: '#2C6B41',
    lang: f.me.lang,
    isAdmin: f.me.isAdmin,
    family: true
  };
}

function _zsFamilyUser() { var f = _zsFamilyRead(); return f ? f.user : null; }

// The key a user's data is saved under: zs_<app>_<key>. The family site uses
// the person's id; the household, the profile name as it always has.
function zsUserKey(u) {
  if (!u) return null;
  if (u.familyId) return u.familyId;
  return u.name.toLowerCase().replace(/\s+/g, '_');
}

var KID_LANGS = ['es', 'en', 'both'];

function _kidLangFrom(p) {
  return p && KID_LANGS.indexOf(p.lang) >= 0 ? p.lang : null;
}

// 'es' | 'en' | 'both' as set on the profile, or null when nobody chose.
function getKidLangChoice(userName) {
  var name = userName;
  var active = getActiveUser();
  if (!name && active) name = active.name;
  var lang = null;
  if (name) {
    var profiles = getProfiles();
    for (var i = 0; i < profiles.length; i++) {
      if (profiles[i] && profiles[i].name === name) { lang = _kidLangFrom(profiles[i]); break; }
    }
    // A guest is not in the profile list; use the signed-in copy.
    if (!lang && active && active.name === name) lang = _kidLangFrom(active);
  }
  return lang;
}

function getKidLang(userName) {
  return getKidLangChoice(userName) || 'en';
}

// For an app that keeps its own English/Spanish switch: when a parent has
// set Spanish or English for this kid, the app opens in it; otherwise (not
// set, or 'both') the app keeps the language it saved. The app's switch
// still works while it is open.
function zsAppLang(saved) {
  var choice = getKidLangChoice();
  return choice === 'es' || choice === 'en' ? choice : saved;
}

function setKidLang(userName, lang) {
  if (KID_LANGS.indexOf(lang) < 0) return false;
  var profiles = getProfiles();
  var hit = false;
  for (var i = 0; i < profiles.length; i++) {
    if (profiles[i] && profiles[i].name === userName) { profiles[i].lang = lang; hit = true; }
  }
  if (!hit) return false;
  saveProfiles(profiles);
  var active = getActiveUser();
  if (active && active.name === userName) { active.lang = lang; setActiveUser(active); }
  if (typeof CloudSync !== 'undefined' && CloudSync.overwriteProfiles) {
    try { CloudSync.overwriteProfiles(profiles); } catch (e) {}
  }
  return true;
}

// For short things where saying it twice is clutter (a count, a timer):
// Spanish when the kid has Spanish or both, English otherwise.
function zsShort(es, en) {
  return getKidLang() === 'en' ? en : es;
}

// The text in this kid's language. 'both' gives "Spanish · English".
// (Some apps have their own local t(en, es) with the arguments the other
// way round; this one is zsT(es, en).)
function zsT(es, en) {
  var lang = getKidLang();
  return lang === 'es' ? es : lang === 'both' ? es + ' · ' + en : en;
}

function escHtml(s) { return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;'); }

function getParentPin() {
  try {
    var idxRaw = localStorage.getItem('littlemaestro__index');
    var idx = idxRaw ? JSON.parse(idxRaw) : [];
    if (idx && idx.length > 0 && idx[0]) {
      var nameKey = idx[0].toLowerCase().replace(/\s+/g, '_');
      var dataRaw = localStorage.getItem('littlemaestro_' + nameKey);
      var data = dataRaw ? JSON.parse(dataRaw) : null;
      if (data && data.settings && data.settings.parentPin) return data.settings.parentPin;
    }
  } catch(e) {}
  try {
    var pin = localStorage.getItem('zs_parent_pin');
    if (pin) return pin;
  } catch(e) {}
  return '1234'; // default
}

function saveParentPin(pin) {
  try {
    localStorage.setItem('zs_parent_pin', pin);
  } catch(e) {
    console.warn('[Auth] Failed to save PIN:', e);
  }
}

function safeColor(c) {
  return /^#[0-9a-fA-F]{6}$/.test(c) ? c : '#7C3AED';
}

function getUserAppKey(prefix) {
  var u = getActiveUser();
  if (!u) return null;
  return prefix + zsUserKey(u);
}

// ── Legacy un-prefixed storage keys ───────────────────────────────
//
// getUserAppKey just concatenates, so getUserAppKey('world') saves to
// `worlddiego`, not `zs_world_diego`. Five apps shipped that way —
// World Explorer, Story Explorer, Lab Explorer, Quest Adventure and
// the vacation quiz — while everything that reads across apps looks
// for the zs_ form: getPlayerStats below (so their stars never counted
// toward the Explorer Rank or lit a Trophy Room badge), CloudSync's
// KEY_MAP (so they never synced between devices), Quest Adventure's
// own tour goals, and Parents Corner's Progress Manager.
//
// The apps now ask for the right prefix and call this on load to carry
// any old blob across. It is safe to call on every read: the common
// case costs one localStorage lookup that finds nothing, and it only
// moves data when the new key holds nothing worth keeping, so a re-run
// can never overwrite real progress.
var LEGACY_ARCHIVE_PREFIX = 'zs_premigration_';

function adoptLegacyAppKey(legacyPrefix, prefix, userName) {
  var name = userName;
  if (!name) {
    var u = getActiveUser();
    name = u ? u.name : null;
  }
  if (!name) return false;

  var suffix = name.toLowerCase().replace(/\s+/g, '_');
  var legacyKey = legacyPrefix + suffix;

  try {
    var legacy = localStorage.getItem(legacyKey);
    if (!legacy) return false;
    if (!_isEmptyRecord(localStorage.getItem(prefix + suffix))) return false;

    // Stamp the recovered blob as fresh before storing it. A legacy key
    // was never in CloudSync's KEY_MAP, so what it holds has never been
    // stamped — and CloudSync.pull keeps whichever side is newer, with
    // an unstamped record reading as epoch 0. That let a stale server
    // copy overwrite the progress we just rescued, including the empty
    // {_syncedAt} husk a Progress Manager reset had pushed up.
    var stamped = legacy;
    try {
      var parsed = JSON.parse(legacy);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        parsed._syncedAt = Date.now();
        stamped = JSON.stringify(parsed);
      }
    } catch (e) { /* not JSON — store it back untouched */ }

    localStorage.setItem(prefix + suffix, stamped);

    // Keep a copy rather than dropping the only one. This migration
    // moves a kid's real progress; the first version of it deleted the
    // legacy key and a stale cloud pull then overwrote the new one,
    // which lost the lot. The archive is never read back automatically
    // — restoring it on an empty record would undo a deliberate reset
    // from Parents Corner — it is here so the data can be recovered by
    // hand if anything else goes wrong.
    try { localStorage.setItem(LEGACY_ARCHIVE_PREFIX + legacyKey, legacy); } catch (e) {}
    localStorage.removeItem(legacyKey);
    if (typeof Debug !== 'undefined') Debug.log('[Auth] Adopted ' + legacyKey + ' as ' + prefix + suffix);

    // Replace whatever the server is holding for this app, so the other
    // devices stop pulling the record this one just superseded.
    if (typeof CloudSync !== 'undefined' && CloudSync.online) {
      try { CloudSync.push(prefix + suffix); } catch (e) {}
    }
    return true;
  } catch (e) {
    if (typeof Debug !== 'undefined') Debug.error('[Auth] Key adoption failed', legacyKey + ': ' + e.message);
    return false;
  }
}

// A missing record, or one carrying nothing but sync bookkeeping — the
// shape Progress Manager's reset leaves behind. Either way there is no
// progress here to protect.
function _isEmptyRecord(raw) {
  if (!raw) return true;
  try {
    var d = JSON.parse(raw);
    if (!d || typeof d !== 'object') return true;
    var keys = Object.keys(d);
    return keys.length === 0 || (keys.length === 1 && keys[0] === '_syncedAt');
  } catch (e) { return false; }
}

// ── Player Stats ──────────────────────────────────────────────────

// Sum one numeric field across a map of records — the shape most apps
// use for "how did they do on each unit". `skip` names sibling keys in
// the same object that are not units (Descubre Chile keeps its visited
// list and memory best in there too).
function _sumField(field, skip) {
  return function(map) {
    var n = 0;
    for (var k in map) {
      if (skip && skip.indexOf(k) !== -1) continue;
      var rec = map[k];
      if (rec && typeof rec === 'object') n += rec[field] || 0;
    }
    return n;
  };
}

// Each app says how many stars a kid has earned in it. The rule is
// the app's own: where an app records stars, we sum those; where it
// only records what got finished, we count completed units. Anything
// without a `stars` function falls back to a plain totalStars field.
//
// `legacy` names the bare, un-prefixed key an app used to save to —
// see adoptLegacyAppKey above.
var APP_STAR_CONFIGS = [
  { id: 'math',   prefix: 'zs_mathgalaxy_', stars: _sumField('bestStars') },
  { id: 'chile',  prefix: 'zs_chile_',      stars: _sumField('bestStars', ['vr', 'memBest']) },
  { id: 'chess',  prefix: 'zs_chess_', stars: function(d) {
      return (d.puzzlesSolved || 0) + (d.wins || 0);
    } },
  { id: 'piano',  prefix: 'littlemaestro_', stars: function(d) {
      return _sumField('stars')(d.progress || {});
    } },
  { id: 'faith',  prefix: 'zs_fe_' },
  // Guitar Jam (opened from Oído y Ritmo since Dec 2026, no hub card):
  // its saved totalStars keep counting.
  { id: 'guitar', prefix: 'zs_guitar_' },
  { id: 'art',    prefix: 'zs_art_' },
  { id: 'sports', prefix: 'zs_sports_' },
  { id: 'move',   prefix: 'zs_move_' },
  { id: 'guess',  prefix: 'zs_guess_' },
  { id: 'lab',    prefix: 'zs_lab_',   legacy: 'lab' },
  { id: 'world',  prefix: 'zs_world_', legacy: 'world' },
  { id: 'atlas',  prefix: 'zs_atlas_' },
  { id: 'story',  prefix: 'zs_story_', legacy: 'story' },
  { id: 'quest',  prefix: 'zs_quest_', legacy: 'quest' },
  { id: 'bmcheck', prefix: 'zs_bmcheck_' },
  { id: 'worldcup', prefix: 'zs_worldcup_' },

  // Repaso (the daily review) earns one star for each day it was finished.
  { id: 'review', prefix: 'zs_review_', stars: function(d) {
      return Object.keys((d && d.done) || {}).length;
    } },

  // Money Master keeps {currency: {mode: {score, stars}}}.
  { id: 'money', prefix: 'zs_money_', stars: function(d) {
      var n = 0;
      for (var cur in d) {
        if (!d[cur] || typeof d[cur] !== 'object') continue;
        for (var mode in d[cur]) n += (d[cur][mode] && d[cur][mode].stars) || 0;
      }
      return n;
    } },

  // Invest Quest scores its portfolio game out of 3, then one
  // concept-quiz round (9 questions drawn from a larger bank)
  // and each math topic practised. A strong round is still 7 of 9.
  { id: 'invest', prefix: 'zs_invest_', stars: function(d) {
      return (d.bestStars || 0) +
             ((d.quizBest || 0) >= 7 ? 1 : 0) +
             Object.keys(d.mathBest || {}).length;
    } },

  // Bible Explorer stars stories, memorised verses and book quizzes.
  { id: 'bible', prefix: 'zs_bible_', stars: function(d) {
      var n = 0;
      for (var s1 in (d.storyStars || {})) n += d.storyStars[s1] || 0;
      return n + _sumField('stars')(d.verses || {}) + _sumField('stars')(d.books || {});
    } },

  // Civics Lab records no stars, only what was finished: each branch
  // and institution quiz cleared, the law walkthrough, and a strong
  // comparative round (8+ of 10).
  { id: 'civics', prefix: 'zs_civics_', stars: function(d) {
      return (d.branches || []).length +
             (d.institutions || []).length +
             (d.lawCompleted ? 1 : 0) +
             ((d.comparativeBest || 0) >= 8 ? 1 : 0);
    } },

  // Code Cadet stars every solved puzzle out of 3.
  { id: 'codecadet', prefix: 'zs_codecadet_', stars: _sumField('stars') },

  // Vocabulario Vivo: the match and dictation games are scored, and
  // each word build is a finished exercise. Browsing a root is not an
  // achievement, so seenRoots does not count.
  // Detective (spot the root) and Cognados joined later; blobs without
  // them score exactly as before.
  { id: 'vocab', prefix: 'zs_vocab_', stars: function(d) {
      return (d.matchStars || 0) + (d.dictationStars || 0) + (d.builds || []).length +
             (d.spotStars || 0) + (d.cogStars || 0);
    } },

  // ── Learn-by-doing apps ─────────────────────────────────────────
  // Circuit Lab stars each of its 16 challenges out of 3.
  { id: 'circuit', prefix: 'zs_circuit_', stars: function(d) {
      var n = 0, L = d.levels || {};
      for (var k in L) n += Math.min(3, (L[k] && L[k].stars) || 0);
      return n;
    } },
  // Little Engineer stars each of its 12 bridges out of 3, plus one for
  // the real spaghetti bridge a parent confirmed.
  { id: 'engineer', prefix: 'zs_engineer_', stars: function(d) {
      var n = 0, L = d.levels || {};
      for (var k in L) n += Math.min(3, Math.max(0, (L[k] && L[k].stars) | 0));
      return n + (d.realBuild ? 1 : 0);
    } },
  // Mi Negocio stars each product's best season out of 3, plus one for
  // a strong concept quiz (5+ of 6).
  { id: 'negocio', prefix: 'zs_negocio_', stars: function(d) {
      var n = 0, b = d.best || {};
      for (var k in b) if (b[k]) n += Math.min(3, b[k].stars || 0);
      return n + ((d.quizBest || 0) >= 5 ? 1 : 0);
    } },
  // Mensajes Secretos stars each of its 19 missions out of 3. Opening a
  // tool or reading a history card is not an achievement.
  { id: 'secretos', prefix: 'zs_secretos_', stars: function(d) {
      var n = 0, m = d.missions || {};
      for (var k in m) n += Math.min(3, (m[k] && m[k].stars) || 0);
      return n;
    } },
  // ¿Qué Hora Es? stars each of its 29 levels out of 3.
  { id: 'clock', prefix: 'zs_clock_', stars: function(d) {
      var n = 0, L = d.levels || {};
      for (var k in L) n += Math.min(3, (L[k] && L[k].stars) || 0);
      return n;
    } },
  // Cálculo Rápido: one star for every two sprint levels mastered (up to 6),
  // one for each Estimate-it question landed within double or half (2+ of 3,
  // up to 12), each unit topic's quiz out of 3, and each engineer topic by
  // problems solved (1, 3 and 6 solved give 1, 2 and 3 stars).
  { id: 'calculo', prefix: 'zs_calculo_', stars: function(d) {
      var n = 0, k, sp = d.sprint || {}, e = d.est || {}, u = d.units || {}, g = d.eng || {}, hit = 0, s;
      n += Math.min(6, Math.floor(Math.max(0, Math.min(12, sp.mastered | 0)) / 2));
      for (k in e) if ((e[k] | 0) >= 2) hit++;
      n += Math.min(12, hit);
      for (k in u) n += Math.max(0, Math.min(3, u[k] | 0));
      for (k in g) { s = g[k] | 0; n += s >= 6 ? 3 : s >= 3 ? 2 : s >= 1 ? 1 : 0; }
      return n;
    } },
  // Explorador de Naturaleza: each seasonal Spot it! card scores by how
  // much of it was found outdoors (3/6/9 of 9 squares → 1/2/3 stars), and
  // each quiz mode is starred out of 3. Opening a plate does not score.
  { id: 'naturaleza', prefix: 'zs_naturaleza_', stars: function(d) {
      var n = 0, c, f;
      for (c in (d.cards || {})) { f = ((d.cards[c] || {}).found || []).length; n += f >= 9 ? 3 : f >= 6 ? 2 : f >= 3 ? 1 : 0; }
      for (c in (d.quiz || {})) n += Math.max(0, Math.min(3, d.quiz[c] || 0));
      return n;
    } },
  // Euclid's Workshop stars each of its 18 constructions out of 3.
  { id: 'euclid', prefix: 'zs_euclid_', stars: function(d) {
      var n = 0, L = d.levels || {};
      for (var k in L) n += Math.min(3, (L[k] && L[k].stars) || 0);
      return n;
    } },
  // Cocina Lab: each recipe cooked (confirmed by a grown-up's PIN) and
  // each Measuring Lab task is starred out of 3, plus the safety quiz and
  // the egg-cracking drill.
  { id: 'cocina', prefix: 'zs_cocina_', stars: function(d) {
      var n = 0, k;
      for (k in (d.cooked || {})) n += Math.min(3, (d.cooked[k] && d.cooked[k].stars) || 0);
      for (k in (d.measure || {})) n += Math.min(3, d.measure[k] || 0);
      return n + Math.min(3, d.safetyStars || 0) + Math.min(3, d.eggStars || 0);
    } },
  // Marinero: each knot earns up to 3 (watched the whole animation, quick
  // check right, tied with a real rope and confirmed with the parent PIN),
  // each quiz is starred out of 3, plus up to 3 backyard treasure hunts.
  { id: 'marinero', prefix: 'zs_marinero_', stars: function(d) {
      var n = 0, k, q;
      for (k in (d.knots || {})) { q = d.knots[k] || {}; n += (q.w ? 1 : 0) + (q.c ? 1 : 0) + (q.r ? 1 : 0); }
      for (k in (d.best || {})) n += Math.min(3, d.best[k] || 0);
      return n + Math.min(3, d.hunts || 0);
    } },
  // Dictado: the best round of each list and level, up to 3 stars each
  // (typed from dictation; a round written on paper stops at 2).
  { id: 'dictado', prefix: 'zs_dictado_', stars: function(d) {
      var n = 0, b = (d && d.best) || {};
      for (var k in b) n += Math.min(3, Math.max(0, Number(b[k]) || 0));
      return n;
    } },
  // Lector: each level activity (sounds, syllables or blending, build, read)
  // is starred out of 3 by first-try answers, and each book earns up to 3:
  // listened to it, read it by tapping every word, and read it aloud to a
  // grown-up who confirmed with the PIN.
  { id: 'lector', prefix: 'zs_lector_', stars: function(d) {
      var n = 0, k, q, acts = ['sounds', 'syll', 'blend', 'build', 'read'];
      for (k in (d.lv || {})) { q = d.lv[k] || {}; for (var i = 0; i < acts.length; i++) n += Math.min(3, Math.max(0, q[acts[i]] | 0)); }
      for (k in (d.books || {})) { q = d.books[k] || {}; n += (q.l ? 1 : 0) + (q.r ? 1 : 0) + (q.p ? 1 : 0); }
      return n;
    } },
  // Escritura: each letter of each style is starred out of 3 (traced,
  // traced with less help, written alone), each word out of 3 (traced,
  // copied, copied well), and each letter dictation by its best round.
  { id: 'escritura', prefix: 'zs_escritura_', stars: function(d) {
      var n = 0, k, parts = [d.L, d.W, d.dict];
      for (var i = 0; i < parts.length; i++) for (k in (parts[i] || {})) n += Math.min(3, Math.max(0, Number(parts[i][k]) || 0));
      return n;
    } },
  // Misiones de Mapa: the best of each mission (0 to 3 stars: mystery
  // places, each trip, each map skill and each Chile mission), one star
  // for every 5 different mystery places found (up to 6) and one per trip
  // saved in the free planner (up to 3).
  { id: 'mapa', prefix: 'zs_mapa_', stars: function(d) {
      var n = 0, k, found = 0, b = d.best || {};
      for (k in b) n += Math.min(3, Math.max(0, b[k] | 0));
      for (k in (d.found || {})) found++;
      return n + Math.min(6, Math.floor(found / 5)) + Math.min(3, Math.max(0, d.plans | 0));
    } },
  // Línea del Tiempo: one star for every 10 events opened (up to 15) and
  // the best round (0 to 3 stars) of each game: put in order (one per
  // number of cards), who lived at the same time, before or after, and
  // time-travel trivia for each era.
  { id: 'linea', prefix: 'zs_linea_', stars: function(d) {
      var n = 0, k, seen = 0, g = d.g || {};
      for (k in (d.seen || {})) seen++;
      n += Math.min(15, Math.floor(seen / 10));
      for (k in g) n += Math.min(3, Math.max(0, g[k] | 0));
      return n;
    } },
  // Huerto: for each plant (up to 10) one star for marking it sprouted, one
  // for 3 journal entries and one for flowers or a harvest; one for every 7
  // days with a watering (up to 10); one for each close guess in "predict,
  // then measure" (within 1 cm or 20 %, up to 10); and for each experiment one
  // for the hypothesis, one for 3 observations and one for finishing it.
  // (The same rule as HuertoEngine.stars; a test checks they agree.)
  { id: 'huerto', prefix: 'zs_huerto_', stars: function(d) {
      var n = 0, wd = {}, close = 0, k, i, pls = Array.isArray(d.plants) ? d.plants : [];
      for (i = 0; i < pls.length; i++) {
        var pl = pls[i];
        if (!pl) continue;
        if (i < 10) {
          var logs = (pl.log || []).filter(function(e) { return e && (typeof e.h === 'number' || e.n || e.ph || e.dr || e.w || e.lv); }).length;
          n += (pl.sprouted ? 1 : 0) + (logs >= 3 ? 1 : 0) + (pl.flowered || pl.harvested ? 1 : 0);
        }
        (pl.water || []).forEach(function(x) { wd[x] = 1; });
        (pl.pred || []).forEach(function(p) {
          if (p && typeof p.got === 'number' && p.got >= 0 && typeof p.h === 'number' && Math.abs(p.h - p.got) <= Math.max(1, p.got * 0.2)) close++;
        });
      }
      n += Math.min(10, Math.floor(Object.keys(wd).length / 7)) + Math.min(10, close);
      for (k in (d.exp || {})) {
        var e = d.exp[k];
        if (e && typeof e === 'object') n += (e.guess ? 1 : 0) + ((e.obs || []).length >= 3 ? 1 : 0) + (e.done ? 1 : 0);
      }
      return n;
    } },
  // Árbol familiar: each family game is starred by its best score out of 5
  // (3 right = 1 star, 4 = 2, 5 = 3), one star for every 3 relatives whose page
  // was opened (up to 3), one for 1, 5 and 10 "How are we related?" answers, and
  // one for opening the family map. The tree itself is household data and never scores.
  { id: 'arbol', prefix: 'zs_arbol_', stars: function(d) {
      var n = 0, k, q = d.q || {}, seen = 0, rel = d.rel | 0;
      for (k in q) n += Math.max(0, Math.min(3, (q[k] | 0) - 2));
      for (k in (d.seen || {})) seen++;
      n += Math.min(3, Math.floor(seen / 3));
      n += rel >= 10 ? 3 : rel >= 5 ? 2 : rel >= 1 ? 1 : 0;
      n += d.map ? 1 : 0;
      return n;
    } },
  // Taller de Máquinas: one star for each simple machine, the gear lab and
  // the bicycle tried (seen: { lever: 1, … }), plus the best 0–3 of every
  // challenge (ch) and every chain-reaction level (cr).
  { id: 'taller', prefix: 'zs_taller_', stars: function(d) {
      var n = 0, k, seen = d.seen || {}, ids = ['lever', 'pulley', 'incline', 'wedge', 'wheel', 'screw', 'gears', 'bike'];
      for (k = 0; k < ids.length; k++) if (seen[ids[k]]) n++;
      for (k in (d.ch || {})) n += Math.min(3, Math.max(0, d.ch[k] | 0));
      for (k in (d.cr || {})) n += Math.min(3, Math.max(0, d.cr[k] | 0));
      return n;
    } },
  // Code Lab: each mission is worth up to 3 stars (solved, no hints, a
  // short program), kept in { m: { '<missionId>': { s: 0..3, ... } } }.
  { id: 'codelab', prefix: 'zs_codelab_', stars: function(d) {
      var n = 0, m = d.m && typeof d.m === 'object' ? d.m : {};
      for (var k in m) if (m[k] && typeof m[k] === 'object') n += Math.min(3, Math.max(0, m[k].s | 0));
      return n;
    } },
  // Lógica: the best stars (0 to 3) of each puzzle level, plus one star for
  // every 3 daily puzzles solved (up to 10).
  { id: 'logica', prefix: 'zs_logica_', stars: function(d) {
      var n = 0, lv = d.lv && typeof d.lv === 'object' ? d.lv : {};
      for (var k in lv) n += Math.min(3, Math.max(0, lv[k] | 0));
      var dd = d.daily && typeof d.daily === 'object' ? d.daily : {};
      return n + Math.min(10, Math.floor(Math.max(0, dd.n | 0) / 3));
    } },
  // Examen y Virtudes: one star for each evening with a finished
  // reflection ({ entries: { 'YYYY-MM-DD': { done: true, ... } } }), so at
  // most one a day. What the kid wrote never scores.
  { id: 'examen', prefix: 'zs_examen_', stars: function(d) {
      var n = 0, e = d.entries && typeof d.entries === 'object' ? d.entries : {};
      for (var k in e) if (/^\d{4}-\d\d-\d\d$/.test(k) && e[k] && e[k].done) n++;
      return n;
    } },
  // Type Quest: each key lesson and each passage scores its best run (up to
  // 3), Letter Hunt up to 3, Words 1 star per 10 words a minute (at 90%+,
  // up to 3 per language), and one star per typing rank reached (up to 7).
  { id: 'typing', prefix: 'zs_typing_', stars: function(d) {
      var n = 0, k, o = function(x) { return x && typeof x === 'object' && !Array.isArray(x) ? x : {}; };
      var ls = o(d.ls), ps = o(d.ps), wd = o(d.wd);
      for (k in ls) n += Math.max(0, Math.min(3, o(ls[k]).s | 0));
      for (k in ps) n += Math.max(0, Math.min(3, o(ps[k]).s | 0));
      for (k in wd) n += Math.max(0, Math.min(3, Math.floor((+o(wd[k]).w || 0) / 10)));
      n += Math.max(0, Math.min(3, o(d.hunt).s | 0));
      n += Math.max(0, Math.min(7, d.rk | 0));
      return n;
    } },
  // Trivia Familiar: one star for every full game night a kid plays (to the
  // end of the final round), up to 40. Winning earns nothing extra, so the
  // youngest are never behind. Kept in { games: n, ... }.
  { id: 'trivia', prefix: 'zs_trivia_', stars: function(d) {
      return Math.min(40, Math.max(0, d.games | 0));
    } },
  // Seguro y Listo (same rule as SeguroEngine.stars): the best 0–3 of each
  // lesson (les) and practice game (prac), one star for every 4 kit things
  // found at home (at most 3), and 2 for each parent-checked drill, counting
  // at most one earthquake and one fire drill a month (drills: [{ k, d }]).
  { id: 'seguro', prefix: 'zs_seguro_', stars: function(d) {
      var n = 0, k, les = d.les || {}, prac = d.prac || {}, kit = d.kit || {}, seen = {}, found = 0;
      var L = ['when911', 'lost', 'rules', 'quake', 'fire', 'firstaid', 'kit'], P = ['addr', 'phone', 'call'];
      var K = ['water', 'food', 'opener', 'flashlight', 'batteries', 'radio', 'firstaid', 'whistle', 'meds', 'charger', 'blanket', 'shoes'];
      for (k = 0; k < L.length; k++) n += Math.min(3, Math.max(0, les[L[k]] | 0));
      for (k = 0; k < P.length; k++) n += Math.min(3, Math.max(0, prac[P[k]] | 0));
      for (k = 0; k < K.length; k++) if (kit[K[k]]) found++;
      n += Math.min(3, Math.floor(found / 4));
      (Array.isArray(d.drills) ? d.drills : []).forEach(function(x) {
        if (x && (x.k === 'quake' || x.k === 'fire') && /^\d{4}-\d\d-\d\d$/.test(String(x.d))) seen[x.k + ':' + String(x.d).slice(0, 7)] = 1;
      });
      return n + 2 * Object.keys(seen).length;
    } },
  // Oído y Ritmo: the best round (0 to 3 stars) of each ear and rhythm
  // game (g: { rhythm: 2, … }), plus one star for each day with a finished
  // daily session (daily.n), up to 30. (The same rule as OidoEngine.stars;
  // a test checks they agree.) strum and gchange came from Guitar Jam in
  // Dec 2026; Guitar Jam's own stars still count under 'guitar' above.
  { id: 'oido', prefix: 'zs_oido_', stars: function(d) {
      var n = 0, g = d.g && typeof d.g === 'object' ? d.g : {};
      ['rhythm', 'highlow', 'same', 'direction', 'echo', 'interval', 'chord', 'strum', 'gchange'].forEach(function(id) {
        n += Math.min(3, Math.max(0, g[id] | 0));
      });
      var dd = d.daily && typeof d.daily === 'object' ? d.daily : {};
      return n + Math.min(30, Math.max(0, dd.n | 0));
    } },
  // Memoriza: per text, at most 3 stars: learned by heart (it is in a
  // Leitner box), kept to box 4 (remembered after 1, 2 and 4 days), and
  // recited to a parent who confirmed it with the PIN (ver). Kept in
  // { it: { id: { box, ver, ... } } } (js/memoriza-engine.js).
  { id: 'memoriza', prefix: 'zs_memoriza_', stars: function(d) {
      var n = 0, it = d.it && typeof d.it === 'object' ? d.it : {};
      for (var k in it) {
        var r = it[k];
        if (!r || typeof r !== 'object') continue;
        n += ((r.box | 0) > 0 ? 1 : 0) + ((r.box | 0) >= 4 ? 1 : 0) + (r.ver ? 1 : 0);
      }
      return n;
    } },
  // Sky Explorer: 2 for each thing seen in the real sky that a parent
  // confirmed with the PIN (spotted: { id: { ok: 1 } }), 1 for each
  // constellation found on the map, 1 for each night the brightest star
  // or planet was found (up to 10), and the best 0-3 of each quiz.
  { id: 'sky', prefix: 'zs_sky_', stars: function(d) {
      var n = 0, k, sp = d.spotted || {}, q = d.quiz || {};
      for (k in sp) if (sp[k] && sp[k].ok) n += 2;
      for (k in (d.found || {})) if (d.found[k]) n += 1;
      n += Math.min(10, Object.keys(d.bright || {}).length);
      for (k in q) n += Math.min(3, Math.max(0, q[k] | 0));
      return n;
    } },
  // Sibling challenges: one star for each challenge solved, to the kid who
  // set it and the kid who solved it. The record is { stars: { id: 'YYYY-MM-DD' } }
  // (a cache of the household log, see challenge-engine.js); at most 3 a
  // day, so a pile of easy challenges cannot farm stars.
  { id: 'challenge', prefix: 'zs_challenge_', stars: function(d) {
      var per = {}, n = 0, s = d.stars && typeof d.stars === 'object' ? d.stars : {};
      for (var id in s) per[String(s[id])] = (per[String(s[id])] || 0) + 1;
      for (var day in per) n += Math.min(3, per[day]);
      return n;
    } },
  // Peques (the toddler corner, ages 2 and 3): one star for each activity
  // finished once (done: { animals: 'YYYY-MM-DD', … }, up to 8) and one for
  // each day played (days: { 'YYYY-MM-DD': 1 }, up to 30). The same rule as
  // PequesEngine.stars; a test checks they agree.
  { id: 'peques', prefix: 'zs_peques_', stars: function(d) {
      var n = 0, done = d.done && typeof d.done === 'object' ? d.done : {}, days = d.days && typeof d.days === 'object' ? d.days : {};
      ['animals', 'colors', 'shapes', 'count', 'music', 'bubbles', 'peekaboo', 'words'].forEach(function(id) { if (done[id]) n++; });
      var k = 0;
      for (var day in days) if (days[day] && /^\d{4}-\d\d-\d\d$/.test(day)) k++;
      return n + Math.min(30, k);
    } }
];

var _starConfigById = {};
for (var _c = 0; _c < APP_STAR_CONFIGS.length; _c++) {
  _starConfigById[APP_STAR_CONFIGS[_c].id] = APP_STAR_CONFIGS[_c];
}

// How many stars one app's saved blob is worth. The single place that
// answers this — getPlayerStats and the Trophy Room both call it, so a
// new app's rule cannot land in one and go missing from the other.
function getAppStars(appId, data) {
  var cfg = _starConfigById[appId];
  var d = data || {};
  try {
    return (cfg && cfg.stars) ? (cfg.stars(d) || 0) : (d.totalStars || 0);
  } catch (e) { return 0; }
}

function getPlayerStats(userName) {
  var name = userName, key = null;
  if (!name) {
    var user = getActiveUser();
    name = user ? user.name : null;
    key = zsUserKey(user);
  }
  if (!name) return { totalStars: 0, appsWithStars: 0, appStats: {} };

  if (!key) key = name.toLowerCase().replace(/\s+/g, '_');
  var totalStars = 0;
  var appsWithStars = 0;
  var appStats = {};

  for (var i = 0; i < APP_STAR_CONFIGS.length; i++) {
    var cfg = APP_STAR_CONFIGS[i];
    try {
      if (cfg.legacy) adoptLegacyAppKey(cfg.legacy, cfg.prefix, name);
      var raw = localStorage.getItem(cfg.prefix + key);
      var data = raw ? JSON.parse(raw) : {};
      appStats[cfg.id] = data;

      var appStars = getAppStars(cfg.id, data);

      if (appStars > 0) {
        totalStars += appStars;
        appsWithStars++;
      }
    } catch (e) {}
  }

  return { totalStars: totalStars, appsWithStars: appsWithStars, appStats: appStats };
}

// The kid's total stars across every app — the same number the Explorer
// Rank uses. nav.js shows it in every app's top bar; it was called for
// years but never defined, so that counter always read 0.
function getTotalStars(userName) {
  try { return getPlayerStats(userName).totalStars || 0; } catch (e) { return 0; }
}

// Toddlers (2 and 3) get the Peques corner instead of the full hub. Only
// a known age counts: a profile with no age is never a toddler. Apps keep
// using getAgeTier, which stays 'beginner' for every age up to 5.
function isToddler(age) {
  var a = age;
  if (a == null) {
    var u = getActiveUser();
    a = u ? u.age : null;
  }
  a = Number(a);
  return !!a && a > 0 && a <= 3;
}
// getAgeTier, with 'toddler' for 2 and 3 (for the toddler corner only).
function getAgeStage(age) {
  return isToddler(age) ? 'toddler' : getAgeTier(age);
}

function getAgeTier(age) {
  var a = age;
  if (!a) {
    var u = getActiveUser();
    a = u ? u.age : null;
  }
  if (!a) return 'intermediate';
  if (a <= 5) return 'beginner';
  if (a <= 8) return 'intermediate';
  if (a <= 11) return 'advanced';
  return 'expert';
}

function getExplorerRank(userName, precalculatedStats) {
  var name = userName;
  if (!name) {
    var user = getActiveUser();
    name = user ? user.name : null;
  }
  if (!name) return { icon: '🛸', name: 'Cadet' };

  var stats = precalculatedStats || getPlayerStats(name);
  var totalStars = stats.totalStars;
  var appsWithStars = stats.appsWithStars;

  var RANKS = [
    { minStars: 500, icon: '👑', name: 'Grand Master' },
    { minStars: 250, icon: '💎', name: 'Elite' },
    { minStars: 150, icon: '🌌', name: 'Astronaut' },
    { minStars: 100, icon: '🚀', name: 'Pilot' },
    { minStars: 60,  icon: '🌍', name: 'Explorer' },
    { minStars: 30,  icon: '🛡️', name: 'Veteran' },
    { minStars: 15,  icon: '🌟', name: 'Apprentice' },
    { minStars: 0,   icon: '🛸', name: 'Cadet' }
  ];

  for (var i = 0; i < RANKS.length; i++) {
    var rank = RANKS[i];
    if (totalStars >= rank.minStars) return rank;
  }
  return RANKS[RANKS.length - 1];
}

// ── Chess Limits ──

function getChessPlaysThisWeek(userName) {
  var name = userName;
  if (!name) {
    var u = getActiveUser();
    name = u ? u.name : null;
  }
  if (!name) return 0;
  var key = 'zs_chess_plays_' + name.toLowerCase().replace(/\s+/g, '_');
  try {
    var playsRaw = localStorage.getItem(key);
    var plays = playsRaw ? JSON.parse(playsRaw) : [];
    var weekAgo = Date.now() - (7 * 24 * 60 * 60 * 1000);
    var count = 0;
    for (var i = 0; i < plays.length; i++) {
      if (new Date(plays[i]).getTime() > weekAgo) count++;
    }
    return count;
  } catch (e) { return 0; }
}

function getChessLimit(userName) {
  var profiles = getProfiles();
  var name = userName;
  if (!name) {
    var u = getActiveUser();
    name = u ? u.name : null;
  }
  if (!name) return 2;
  var profile = null;
  for (var i = 0; i < profiles.length; i++) {
    if (profiles[i].name.toLowerCase() === name.toLowerCase()) {
      profile = profiles[i];
      break;
    }
  }
  if (!profile || profile.chessPlaysPerWeek === undefined) return 2;
  return profile.chessPlaysPerWeek;
}

function recordChessPlay(userName) {
  var name = userName;
  if (!name) {
    var u = getActiveUser();
    name = u ? u.name : null;
  }
  if (!name) return;
  var key = 'zs_chess_plays_' + name.toLowerCase().replace(/\s+/g, '_');
  try {
    var playsRaw = localStorage.getItem(key);
    var plays = playsRaw ? JSON.parse(playsRaw) : [];
    var monthAgo = Date.now() - (30 * 24 * 60 * 60 * 1000);
    var filtered = [];
    for (var i = 0; i < plays.length; i++) {
      if (new Date(plays[i]).getTime() > monthAgo) filtered.push(plays[i]);
    }
    filtered.push(new Date().toISOString());
    localStorage.setItem(key, JSON.stringify(filtered));
  } catch (e) {}
}

function canPlayChess(userName) {
  var limit = getChessLimit(userName);
  if (limit >= 7) return true; // Daily/Unlimited
  if (limit === 0) return false;
  var current = getChessPlaysThisWeek(userName);
  return current < limit;
}

// ── Initialization ──

window.addEventListener('storage', function(e) {
  if (e.key === STORAGE_KEY) { _profilesCached = false; }
  if (e.key === ACTIVE_KEY) { _activeUserCached = false; }
});
