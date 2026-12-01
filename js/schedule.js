/* ================================================================
   APP SCHEDULE — Shared Logic
   Manages which apps are visible today based on Smart Schedule.
   ================================================================ */

var AppSchedule = (function() {
  'use strict';

  var ALL_APPS = [
    { id: 'math',    card: '.card-math' },
    // Descubre Chile uses class `card-history` on the hub; the previous
    // .card-chile selector returned null, so the rotation never hid this
    // app on its off-days. Same lesson: keep this list in sync with
    // index.html's class names.
    { id: 'chile',   card: '.card-history' },
    { id: 'chess',   card: '.card-chess' },
    { id: 'piano',   card: '.card-piano' },
    // Guitar Jam has no hub card since Dec 2026: it is part of Oído y Ritmo
    // (Monday to Friday below). 'guitar' stays in LEGACY_KNOWN.
    { id: 'art',     card: '.card-art' },
    { id: 'lab',     card: '.card-lab' },
    { id: 'world',   card: '.card-world' },
    { id: 'atlas',   card: '.card-atlas' },
    { id: 'story',   card: '.card-story' },
    { id: 'quest',   card: '.card-quest' },
    { id: 'guess',   card: '.card-guess' },
    { id: 'bmcheck', card: '.card-bmcheck', alwaysVisible: true },
    { id: 'trophy',  card: '.card-trophy',  alwaysVisible: true },
    { id: 'move',    card: '.card-move',    alwaysVisible: true },
    { id: 'bank',    card: '.card-bank',    alwaysVisible: true },
    // Learn-by-doing apps (two days each, matched to the day's theme)
    { id: 'circuit',    card: '.card-circuit' },
    { id: 'engineer',   card: '.card-engineer' },
    { id: 'negocio',    card: '.card-negocio' },
    { id: 'euclid',     card: '.card-euclid' },
    { id: 'cocina',     card: '.card-cocina' },
    { id: 'marinero',   card: '.card-marinero' },
    { id: 'naturaleza', card: '.card-naturaleza' },
    { id: 'secretos',   card: '.card-secretos' },
    { id: 'clock',      card: '.card-clock' },
    { id: 'dictado',    card: '.card-dictado' },
    { id: 'calculo',    card: '.card-calculo' }
  ];
  ALL_APPS.push({ id: 'lector', card: '.card-lector' });
  ALL_APPS.push({ id: 'linea', card: '.card-linea' });
  ALL_APPS.push({ id: 'mapa', card: '.card-mapa' });
  ALL_APPS.push({ id: 'arbol', card: '.card-arbol' });
  ALL_APPS.push({ id: 'codelab', card: '.card-codelab' });
  ALL_APPS.push({ id: 'escritura', card: '.card-escritura' });
  ALL_APPS.push({ id: 'logica', card: '.card-logica' });
  // Examen y Virtudes is an evening reflection: shown from 18:00 (Off Hours
  // still puts the apps to sleep later on school nights).
  ALL_APPS.push({ id: 'examen', card: '.card-examen', fromHour: 18 });
  ALL_APPS.push({ id: 'typing', card: '.card-typing' });
  ALL_APPS.push({ id: 'huerto', card: '.card-huerto' });
  ALL_APPS.push({ id: 'taller', card: '.card-taller' });
  ALL_APPS.push({ id: 'trivia', card: '.card-trivia' });
  ALL_APPS.push({ id: 'seguro', card: '.card-seguro' });
  ALL_APPS.push({ id: 'oido', card: '.card-oido' });
  ALL_APPS.push({ id: 'memoriza', card: '.card-memoriza' });
  ALL_APPS.push({ id: 'sky', card: '.card-sky' });
  // Sports Arena stays on the hub every day (like Move Quest); its days
  // below are when Today's 3 favours it.
  ALL_APPS.push({ id: 'sports', card: '.card-sports', alwaysVisible: true });
  // Peques (the toddler corner) is on every day; hub-plan.js shows it only
  // to kids aged 2 and 3, so the count of today's apps is unchanged.
  ALL_APPS.push({ id: 'peques', card: '.card-peques', alwaysVisible: true });

  var SMART_SCHEDULE = {
    0: ['piano', 'math', 'art', 'world', 'atlas', 'guess',
        'cocina', 'marinero', 'naturaleza'],                           // Sunday
    1: ['piano', 'math', 'chile', 'lab', 'guess',
        'circuit', 'negocio', 'clock'],                                // Monday
    2: ['piano', 'chess', 'story', 'guess',
        'engineer', 'euclid', 'secretos', 'dictado', 'calculo'],                  // Tuesday
    3: ['piano', 'math', 'art', 'world', 'atlas', 'guess',
        'marinero', 'clock'],                                          // Wednesday
    4: ['piano', 'math', 'chile', 'lab', 'guess',
        'circuit', 'naturaleza', 'dictado'],                           // Thursday
    5: ['piano', 'chess', 'story', 'guess',
        'negocio', 'euclid', 'secretos', 'calculo'],                   // Friday
    6: ['piano', 'math', 'art', 'world', 'atlas', 'guess',
        'cocina', 'engineer']                                          // Saturday
  };

  // Lector (reading practice for the youngest) is offered every day.
  Object.keys(SMART_SCHEDULE).forEach(function(d) { SMART_SCHEDULE[d].push('lector'); });
  // Árbol familiar (the family tree) is a Sunday and Wednesday visit.
  [0, 3].forEach(function(d) { SMART_SCHEDULE[d].push('arbol'); });
  // Escritura (handwriting): a little and often, Monday, Wednesday and Friday.
  [1, 3, 5].forEach(function(d) { SMART_SCHEDULE[d].push('escritura'); });

  // Code Lab (typed coding, age 9 and up) on three days: Tuesday, Thursday and Saturday.
  [2, 4, 6].forEach(function(d) { SMART_SCHEDULE[d].push('codelab'); });

  // Lógica (puzzles, with a daily puzzle) on Monday, Wednesday, Friday and Sunday.
  [0, 1, 3, 5].forEach(function(d) { SMART_SCHEDULE[d].push('logica'); });

  // Línea del Tiempo (history) rides along with the history and world days.
  [1, 3, 4, 6].forEach(function(d) { SMART_SCHEDULE[d].push('linea'); });

  // Type Quest (touch typing): short, frequent practice works best, so Monday, Wednesday and Friday.
  [1, 3, 5].forEach(function(d) { SMART_SCHEDULE[d].push('typing'); });
  // Misiones de Mapa (geography) on Tuesday, Friday and Sunday.
  [0, 2, 5].forEach(function(d) { SMART_SCHEDULE[d].push('mapa'); });

  // Taller de Máquinas (simple machines and gears) on the science days, next to Lab Explorer: Monday and Thursday, plus Saturday.
  [1, 4, 6].forEach(function(d) { SMART_SCHEDULE[d].push('taller'); });

  // Examen y Virtudes (the evening reflection) is offered every day.
  Object.keys(SMART_SCHEDULE).forEach(function(d) { SMART_SCHEDULE[d].push('examen'); });

  // Apps with fromHour are only shown from that hour of the day.
  function _tooEarly(id, now) {
    for (var i = 0; i < ALL_APPS.length; i++) {
      if (ALL_APPS[i].id === id) return !!ALL_APPS[i].fromHour && (now || new Date()).getHours() < ALL_APPS[i].fromHour;
    }
    return false;
  }
  // Huerto (a real garden) every day: plants need their water check daily.
  Object.keys(SMART_SCHEDULE).forEach(function(d) { SMART_SCHEDULE[d].push('huerto'); });
  // Trivia Familiar (family game night) on Friday and Saturday evenings.
  [5, 6].forEach(function(d) { SMART_SCHEDULE[d].push('trivia'); });
  // Seguro y Listo (home safety, family drills) on Wednesday and Saturday, when a drill at home fits.
  [3, 6].forEach(function(d) { SMART_SCHEDULE[d].push('seguro'); });
  // Oído y Ritmo (ear training and rhythm, a short daily session) next to the piano: Monday to Friday.
  [1, 2, 3, 4, 5].forEach(function(d) { SMART_SCHEDULE[d].push('oido'); });
  // Memoriza (learning by heart) every day: spaced repetition needs a little each day.
  Object.keys(SMART_SCHEDULE).forEach(function(d) { SMART_SCHEDULE[d].push('memoriza'); });
  // Sky Explorer (astronomy) on Wednesday, Friday and Saturday: nights a family can stay out to look.
  [3, 5, 6].forEach(function(d) { SMART_SCHEDULE[d].push('sky'); });
  // Moving: Move Quest (indoor workouts and 2-minute breaks) on Tuesday and
  // Thursday, the lightest school days; Sports Arena (outdoor play and
  // today's outdoor challenge) on the weekend. Both cards show every day;
  // a scheduled day is when Today's 3 favours them.
  [2, 4].forEach(function(d) { SMART_SCHEDULE[d].push('move'); });
  [0, 6].forEach(function(d) { SMART_SCHEDULE[d].push('sports'); });

  var OVERRIDE_KEY  = 'zs_schedule_override';
  var MODE_KEY      = 'zs_schedule_mode';

  function getMode() {
    return localStorage.getItem(MODE_KEY) || 'smart';
  }

  function setMode(m) {
    localStorage.setItem(MODE_KEY, m);
  }

  function getOverrides() {
    try {
      return JSON.parse(localStorage.getItem(OVERRIDE_KEY)) || {};
    } catch(e) { return {}; }
  }

  function saveOverrides(o) {
    localStorage.setItem(OVERRIDE_KEY, JSON.stringify(o));
  }

  // A parent's edited day keeps the apps that existed when it was saved
  // ({ apps, known }). Apps added to the suite later are not in `known`,
  // so they still show up on their Smart Schedule days instead of staying
  // hidden for good. Days saved before this (a plain array) knew only the
  // apps below.
  var LEGACY_KNOWN = ['math', 'chile', 'chess', 'piano', 'guitar', 'art', 'lab', 'world', 'atlas',
    'story', 'quest', 'guess', 'money', 'bmcheck', 'trophy', 'move', 'bank', 'circuit', 'engineer',
    'negocio', 'euclid', 'cocina', 'marinero', 'naturaleza', 'secretos', 'clock', 'dictado', 'calculo',
    'lector', 'linea', 'arbol', 'codelab'];   // as of Nov 16, 2026: Examen and later apps flow into edited days

  function _overrideApps(day, saved) {
    if (!saved) return null;
    var apps = Array.isArray(saved) ? saved : (Array.isArray(saved.apps) ? saved.apps : null);
    if (!apps) return null;
    var known = Array.isArray(saved) ? LEGACY_KNOWN : (Array.isArray(saved.known) ? saved.known : LEGACY_KNOWN);
    var out = apps.slice();
    (SMART_SCHEDULE[day] || []).forEach(function(id) {
      if (known.indexOf(id) === -1 && out.indexOf(id) === -1) out.push(id);
    });
    return out;
  }

  // What a parent sees for an app in the schedule: its icon and hub name.
  function appLabel(id) {
    var name = '', icon = '';
    try {
      if (typeof HubPlan !== 'undefined') {
        HubPlan.APPS.forEach(function(a) {
          if (a.id !== id) return;
          var card = document.querySelector('a.app-card[href="' + a.href + '"]');
          var t = card && card.querySelector('.card-title');
          var ic = card && card.querySelector('.card-icon');
          if (t) name = t.textContent.trim();
          if (ic) icon = ic.textContent.trim();
        });
      }
    } catch (e) {}
    if (!name) name = id.charAt(0).toUpperCase() + id.slice(1);
    return (icon ? icon + ' ' : '') + name;
  }

  function _esc(s) {
    return String(s).replace(/[&<>"']/g, function(c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }

  function getTodayApps() {
    var now = new Date();
    var day = now.getDay(); // 0–6
    var mode = getMode();
    var overrides = getOverrides();
    var list;

    var manual = _overrideApps(day, overrides[day]);
    if (manual) list = manual;
    else if (mode === 'all') list = ALL_APPS.map(function(a) { return a.id; });
    else list = SMART_SCHEDULE[day] || [];
    return list.filter(function(id) { return !_tooEarly(id, now); });
  }

  function getScheduleForDay(dayIndex) {
    var overrides = getOverrides();
    var manual = _overrideApps(dayIndex, overrides[dayIndex]);
    if (manual) return { mode: 'manual', apps: manual };
    return { mode: 'smart', apps: SMART_SCHEDULE[dayIndex] || [] };
  }

  function applyToHub(user) {
    var visibleIds = getTodayApps();
    ALL_APPS.forEach(function(app) {
      var el = document.querySelector(app.card);
      if (!el) return;
      var isVisible = !!app.alwaysVisible || visibleIds.indexOf(app.id) !== -1;
      // Faith follows its own per-kid faithVisible toggle (set elsewhere).
      if ((app.id === 'faith' || app.id === 'examen') && user && user.faithVisible === false) isVisible = false;
      // Quest is the always-on world map and Sports is the outdoor logger;
      // keep them visible regardless of the rotation.
      if (app.id === 'sports' || app.id === 'quest' || app.id === 'move') isVisible = true;
      el.style.display = isVisible ? 'flex' : 'none';
    });
  }

  function getTodayMessage() {
    var apps = getTodayApps();
    var day = new Date().getDay();
    var DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    var THEMES = {
      0: 'Relax & Explore 🌈',
      1: 'Discovery Day 🔬',
      2: 'Strategy & Tales 📚',
      3: 'Creative Arts 🎨',
      4: 'Science & World 🌍',
      5: 'Music & Logic 🎵',
      6: 'Weekend Adventure 🚀'
    };

    var DAYS_ES = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
    var THEMES_ES = {
      0: 'Relajo y exploración 🌈',
      1: 'Día de descubrimiento 🔬',
      2: 'Estrategia y cuentos 📚',
      3: 'Artes creativas 🎨',
      4: 'Ciencia y mundo 🌍',
      5: 'Música y lógica 🎵',
      6: 'Aventura de fin de semana 🚀'
    };
    var tr = typeof zsT === 'function' ? zsT : function(es, en) { return en; };

    return {
      day: tr(DAYS_ES[day], DAYS[day]),
      theme: tr(THEMES_ES[day], THEMES[day]),
      count: apps.length
    };
  }

  function renderScheduleConfig() {
    var DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    var mode = getMode();
    var today = new Date().getDay();

    var html = '<div class="pk-section">' +
      '<h3 style="margin-bottom:12px; font-family:var(--font-display);">📅 Weekly Schedule</h3>' +
      '<div style="display:flex; flex-direction:column; gap:8px;">';

    DAYS.forEach(function(dayName, i) {
      var sched = getScheduleForDay(i);
      var isToday = i === today;
      // (A day saved before an app left the hub, e.g. Money Master, may
      // still name it; only apps that are still scheduled are listed.)
      var appNames = sched.apps.filter(function(id) {
        for (var j = 0; j < ALL_APPS.length; j++) if (ALL_APPS[j].id === id) return true;
        return false;
      }).map(appLabel);

      html += '<div onclick="AppSchedule.editDay(' + i + ')" style="display:flex; justify-content:space-between; align-items:center; padding:10px; background:rgba(255,255,255,0.03); border-radius:10px; cursor:pointer; border:1.5px solid ' + (isToday ? 'var(--purple)' : 'transparent') + '">' +
        '<div>' +
          '<div style="font-weight:800; font-size:0.85rem;">' + dayName + (isToday ? ' (Today)' : '') + '</div>' +
          '<div style="font-size:0.75rem; color:var(--text-muted);">' + _esc(appNames.join(', ')) + '</div>' +
        '</div>' +
        '<span style="opacity:0.5;">✏️</span>' +
      '</div>';
    });

    html += '</div></div>';
    return html;
  }

  function editDay(dayIndex) {
    var DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    var sched = getScheduleForDay(dayIndex);
    var selected = sched.apps;
    
    // Editable apps (filter out faith/sports/quest as they have special rules)
    // (always-visible apps are left out: ticking them would change nothing)
    var editableApps = ALL_APPS.filter(function(a) { return !a.alwaysVisible && a.id !== 'faith' && a.id !== 'sports' && a.id !== 'quest' && a.id !== 'move'; });

    var checkboxes = editableApps.map(function(app) {
      var checked = selected.indexOf(app.id) !== -1;
      return '<label style="display:flex; align-items:center; gap:10px; padding:12px; background:rgba(255,255,255,0.03); border-radius:8px; cursor:pointer;">' +
        '<input type="checkbox" value="' + app.id + '" ' + (checked ? 'checked' : '') + '> ' +
        '<span>' + _esc(appLabel(app.id)) + '</span>' +
      '</label>';
    }).join('');

    var overlay = document.createElement('div');
    overlay.id = 'schedule-day-overlay';
    overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.85);backdrop-filter:blur(10px);z-index:11000;display:flex;align-items:center;justify-content:center;padding:20px;';
    overlay.innerHTML = 
      '<div class="dash-panel" style="max-width:520px; width:100%; max-height:90vh; overflow-y:auto;">' +
        '<h2>Edit ' + DAYS[dayIndex] + '</h2>' +
        '<div id="schedule-day-checkboxes" style="display:grid; grid-template-columns:1fr 1fr; gap:8px; margin:20px 0;">' +
          checkboxes +
        '</div>' +
        '<div style="display:flex; gap:10px;">' +
          '<button class="parent-btn" style="flex:1; background:#333;" onclick="document.getElementById(\'schedule-day-overlay\').remove()">Cancel</button>' +
          '<button class="parent-btn" style="flex:1;" onclick="AppSchedule.saveDay(' + dayIndex + ')">Save Changes</button>' +
        '</div>' +
      '</div>';
    
    overlay.onclick = function(e) { if (e.target === overlay) overlay.remove(); };
    document.body.appendChild(overlay);
  }

  function saveDay(dayIndex) {
    var boxes = document.querySelectorAll('#schedule-day-checkboxes input[type="checkbox"]:checked');
    var selected = [];
    for(var i=0; i<boxes.length; i++) { selected.push(boxes[i].value); }
    
    var overrides = getOverrides();
    overrides[dayIndex] = { apps: selected, known: ALL_APPS.map(function(a) { return a.id; }) };
    saveOverrides(overrides);
    
    var overlay = document.getElementById('schedule-day-overlay');
    if (overlay) overlay.remove();
    
    if (typeof renderParentsCorner === 'function') renderParentsCorner();
  }

  return {
    getTodayApps: getTodayApps,
    getScheduleForDay: getScheduleForDay,
    applyToHub: applyToHub,
    getTodayMessage: getTodayMessage,
    renderScheduleConfig: renderScheduleConfig,
    editDay: editDay,
    saveDay: saveDay,
    appLabel: appLabel,
    ALL_APPS: ALL_APPS,
    SMART_SCHEDULE: SMART_SCHEDULE
  };
})();
