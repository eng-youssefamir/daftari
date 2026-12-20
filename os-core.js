/* os-core.js: state, helpers, UI primitives, pomodoro engine, shell + router for the private دفتري page */
(function () {
  'use strict';
  var OS = window.OS = { views: {}, listeners: {} };
  var KEY = 'ya-os-v1';

  /* ---------- dom helpers ---------- */
  function $(s, r) { return (r || document).querySelector(s); }
  function add(el, kid) {
    if (Array.isArray(kid)) { kid.forEach(function (k) { add(el, k); }); return; }
    if (kid == null || kid === false) return;
    el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  }
  function h(tag, props) {
    var el = document.createElement(tag);
    props = props || {};
    Object.keys(props).forEach(function (k) {
      var v = props[k];
      if (v == null || v === false) return;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k === 'style' && typeof v === 'object') Object.keys(v).forEach(function (sk) { if (sk.indexOf('--') === 0) el.style.setProperty(sk, v[sk]); else el.style[sk] = v[sk]; });
      else if (k.indexOf('on') === 0) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    });
    for (var i = 2; i < arguments.length; i++) add(el, arguments[i]);
    return el;
  }
  var NS = 'http://www.w3.org/2000/svg';
  function svg(tag, attrs) {
    var el = document.createElementNS(NS, tag);
    Object.keys(attrs || {}).forEach(function (k) { if (attrs[k] != null) el.setAttribute(k, attrs[k]); });
    for (var i = 2; i < arguments.length; i++) add(el, arguments[i]);
    return el;
  }
  function uid() { return Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4); }
  function clamp(n, a, b) { return Math.max(a, Math.min(b, n)); }

  /* ---------- dates (week starts Saturday) ---------- */
  var DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  var MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  function p2(n) { return (n < 10 ? '0' : '') + n; }
  function ymd(d) { return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); }
  function parse(s) { var a = s.split('-'); return new Date(+a[0], +a[1] - 1, +a[2]); }
  function today() { return ymd(new Date()); }
  function addDays(s, n) { var d = parse(s); d.setDate(d.getDate() + n); return ymd(d); }
  function wsDay() { var v = (typeof S === 'object' && S && S.settings) ? S.settings.weekStart : 6; return v == null ? 6 : +v; }
  function weekStart(s) { var d = parse(s); d.setDate(d.getDate() - ((d.getDay() - wsDay() + 7) % 7)); return ymd(d); }
  function weekOrder() { var o = [], w = wsDay(); for (var i = 0; i < 7; i++) o.push((w + i) % 7); return o; }
  function dayIdx(dow) { return (dow - wsDay() + 7) % 7; }
  function nice(s) { var d = parse(s); return DAYS[d.getDay()] + ' ' + d.getDate() + ' ' + MONTHS[d.getMonth()]; }
  function isoWeek(d) {
    var t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())), dn = t.getUTCDay() || 7;
    t.setUTCDate(t.getUTCDate() + 4 - dn);
    var y = t.getUTCFullYear();
    return [y, Math.ceil((((t - Date.UTC(y, 0, 1)) / 864e5) + 1) / 7)];
  }
  function weeksInYear(y) { return isoWeek(new Date(y, 11, 28))[1]; }
  /* our week runs Saturday to Friday; its number is the ISO number of the Monday inside it */
  function weekNo(ds) { return isoWeek(parse(addDays(weekStart(ds), (4 - wsDay() + 7) % 7))); }
  function isoMonday(y, n) { var j4 = new Date(y, 0, 4), dn = (j4.getDay() + 6) % 7; return ymd(new Date(y, 0, 4 - dn + (n - 1) * 7)); }
  function timeInfo() {
    var now = new Date(), y = now.getFullYear(), s = new Date(y, 0, 1), e = new Date(y + 1, 0, 1);
    var days = Math.round((e - s) / 864e5), doy = Math.round((new Date(y, now.getMonth(), now.getDate()) - s) / 864e5) + 1;
    var wn = weekNo(ymd(now)), ws = parse(weekStart(ymd(now)));
    return { year: y, pct: (now - s) / (e - s) * 100, days: days, doy: doy, left: days - doy, week: wn[1], weekYear: wn[0], weeks: weeksInYear(wn[0]),
      weekPct: Math.min(100, (now - ws) / (7 * 864e5) * 100), monthPct: (now.getDate() - 1 + now.getHours() / 24) / new Date(y, now.getMonth() + 1, 0).getDate() * 100, month: MONTHS[now.getMonth()] };
  }
  function fmtMin(m) {
    m = Math.round(m || 0);
    if (m < 60) return m + ' د';
    var hh = Math.floor(m / 60), mm = m % 60;
    return hh + ' س' + (mm ? ' ' + mm + ' د' : '');
  }
  function hours(m) { return (Math.round((m || 0) / 6) / 10).toString(); }

  /* ---------- state ---------- */
  var AREA_COLORS = ['#5B8DEF', '#E36A8A', '#2DB88A', '#F2A93B', '#14B8A6', '#38BDF8', '#F0735A', '#84CC16', '#C08A5A', '#7C8CA0'];
  function seed() {
    var areas = [['العمل', 1], ['التعلّم', 0], ['الصحة', 2], ['العلاقات', 6], ['المال', 7], ['الهوايات', 3], ['الراحة', 5], ['التطوير الشخصي', 4]];
    var ar = areas.map(function (a, i) { return { id: 'a' + i, name: a[0], color: AREA_COLORS[a[1]], score: 5 }; });
    return {
      v: SCHEMA_V, areas: ar, projects: [], tasks: [], habits: [], skills: [], sessions: [], notes: [], lists: [], wheelHistory: [], goals: [], events: [], reviews: {}, monthReviews: {}, mood: {}, focus: {},
      purpose: { mission: '', values: [] }, profile: { name: '', avatar: '' },
      quotes: ['خطوة صغيرة اليوم أثمن من خطة كاملة غداً.', 'لا تنتظر الدافع؛ ابدأ بدقيقتين وسيأتي.', 'ما تفعله كل يوم يصنع منك من تكون.', 'الراحة جزء من العمل، وليست عدوّاً له.', 'رتّب يومك قبل أن يرتّبك.', 'اجعل المهمّ أولاً، والعاجل ثانياً، والباقي ينتظر.', 'الأرقام تخبرك أين أنت، والغاية تخبرك إلى أين.', 'تقدّمك الحقيقي هو ما يتراكم حين لا يراه أحد.', 'أنجز ما أمامك بإتقان؛ فغدك يُبنى على ما أنهيتَه اليوم.', 'الاستمرار الهادئ يغلب الحماس العابر.'],
      pomo: { mode: 'work', running: false, endsAt: 0, left: 25 * 60, plan: 25 * 60, acc: 0, startAt: 0, skillId: '', taskId: '', label: '', cycle: 0, lost: 0, endedAt: 0 },
      settings: { name: 'دفتري', work: 25, short: 5, long: 15, longEvery: 4, autoBreak: false, autoFocus: false, sound: true, vol: 70, dailyGoal: 120, weeklyGoal: 600, weekStart: 6, accent: '', lastBackup: 0,
        columns: [['todo', 'للتنفيذ'], ['doing', 'قيد العمل'], ['done', 'منجز']] },
      created: Date.now()
    };
  }
  var memoryOnly = false, locked = false, lockWarned = false, corruptRaw = '';
  var SCHEMA_V = 2, CORRUPT_KEY = 'ya-os-corrupt', PRE_KEY = 'ya-os-prerestore';

  /* ---------- validation + migration: one function for load, import, sync and snapshots; it repairs and never throws ---------- */
  function isObj(x) { return !!x && typeof x === 'object' && !Array.isArray(x); }
  function str(x, d) { return typeof x === 'string' ? x : (typeof x === 'number' && isFinite(x) ? String(x) : (d || '')); }
  function num(x, d, lo, hi) {
    if (typeof x === 'string' && x.trim() !== '') x = +x;
    if (typeof x !== 'number' || !isFinite(x)) return d;
    if (lo != null && x < lo) return lo;
    if (hi != null && x > hi) return hi;
    return x;
  }
  function vday(x) { return typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x) && !isNaN(parse(x).getTime()) ? x : ''; }
  var ARR_KEYS = ['areas', 'projects', 'tasks', 'habits', 'skills', 'sessions', 'notes', 'lists', 'wheelHistory', 'goals', 'events', 'quotes'];
  var OBJ_KEYS = ['reviews', 'monthReviews', 'mood', 'focus', 'purpose', 'profile'];
  var MIGRATIONS = {
    /* v1 -> v2: the old single "autoStart" option became autoBreak + autoFocus */
    1: function (d) { var st = d.settings; if (isObj(st) && st.autoBreak === undefined && st.autoStart) { st.autoBreak = true; st.autoFocus = true; } }
  };
  var FIX = {
    areas: function (x) { x.name = str(x.name) || 'مجال'; x.color = typeof x.color === 'string' && /^#[0-9a-f]{3,8}$/i.test(x.color) ? x.color : AREA_COLORS[9]; x.score = num(x.score, 5, 0, 10); return x; },
    projects: function (x) { x.name = str(x.name) || 'مشروع'; x.desc = str(x.desc); x.areaId = str(x.areaId); x.color = str(x.color); return x; },
    skills: function (x) { x.name = str(x.name) || 'مهارة'; x.areaId = str(x.areaId); x.target = num(x.target, 0, 0); x.level = num(x.level, 0, 0); return x; },
    tasks: function (x) {
      x.title = str(x.title) || 'بلا عنوان'; x.date = vday(x.date); x.time = str(x.time); x.repeat = str(x.repeat, 'none') || 'none'; x.status = str(x.status, 'todo') || 'todo';
      x.prio = num(x.prio, 0, 0, 2); x.est = num(x.est, 0, 0); x.areaId = str(x.areaId); x.projectId = str(x.projectId); x.notes = str(x.notes); x.doneAt = num(x.doneAt, 0, 0);
      if (x.doneDates !== undefined) x.doneDates = Array.isArray(x.doneDates) ? x.doneDates.filter(function (v) { return typeof v === 'string'; }) : [];
      return x;
    },
    habits: function (x) { x.name = str(x.name) || 'عادة'; x.areaId = str(x.areaId); x.target = num(x.target, 7, 1, 7); if (!isObj(x.log)) x.log = {}; return x; },
    sessions: function (x) {
      x.date = vday(x.date); x.minutes = num(x.minutes, -1, 0, 1440); if (!x.date || x.minutes < 0) return null;
      x.skillId = str(x.skillId); x.taskId = str(x.taskId); x.note = str(x.note); x.src = str(x.src); x.at = num(x.at, 0, 0); return x;
    },
    notes: function (x) { x.kind = x.kind === 'dump' ? 'dump' : 'note'; x.text = str(x.text); x.title = str(x.title); x.at = num(x.at, 0, 0); return (x.text || x.title) ? x : null; },
    lists: function (x) {
      x.name = str(x.name) || 'قائمة';
      x.items = (Array.isArray(x.items) ? x.items : []).map(function (i) { return typeof i === 'string' ? { t: i, done: false } : (isObj(i) ? { t: str(i.t), done: !!i.done } : null); }).filter(Boolean);
      return x;
    },
    goals: function (x) {
      x.title = str(x.title) || 'هدف'; x.type = str(x.type, 'manual') || 'manual'; x.areaId = str(x.areaId); x.deadline = vday(x.deadline); x.progress = num(x.progress, 0, 0, 100);
      x.targetHours = num(x.targetHours, 50, 0); x.skillId = str(x.skillId); x.projectId = str(x.projectId); return x;
    },
    events: function (x) { x.title = str(x.title) || 'حدث'; x.date = vday(x.date); return x.date ? x : null; }
  };
  function fixList(list, name, rep) {
    var seen = {}, out = [];
    (Array.isArray(list) ? list : []).forEach(function (it) {
      if (!isObj(it)) { rep.dropped++; return; }
      var f = FIX[name](it); if (!f) { rep.dropped++; return; }
      if (typeof f.id !== 'string' || !f.id) { f.id = typeof f.id === 'number' ? String(f.id) : uid(); rep.fixed++; }
      if (seen[f.id]) { f.id = uid(); rep.fixed++; }
      seen[f.id] = 1; out.push(f);
    });
    if (Array.isArray(list) && out.length !== list.length) rep.fixed++;
    return out;
  }
  function fillTyped(dst, def, rep, skip) {
    Object.keys(def).forEach(function (k) {
      if (skip && skip.indexOf(k) >= 0) return;
      var dv = def[k], v = dst[k], t = typeof dv;
      if (v === undefined || v === null) { dst[k] = dv; return; }
      if (t === 'number') { var n = num(v, null); if (n === null) { dst[k] = dv; rep.fixed++; } else dst[k] = n; }
      else if (t === 'boolean') { if (typeof v !== 'boolean') { dst[k] = dv; rep.fixed++; } }
      else if (t === 'string') { if (typeof v !== 'string' && typeof v !== 'number') { dst[k] = dv; rep.fixed++; } }
    });
  }
  /* rep (optional) collects {fixed, dropped, newer}. Returns the repaired object, or null when the input is not an object at all. */
  function validateAndMigrate(raw, rep) {
    rep = rep || {}; rep.fixed = 0; rep.dropped = 0; rep.newer = false;
    try {
      if (!isObj(raw)) return null;
      var d = raw, sd = seed(), v = num(d.v, 1, 0);
      if (v > SCHEMA_V) rep.newer = true;
      else for (var i = Math.floor(v); i < SCHEMA_V; i++) { if (MIGRATIONS[i]) MIGRATIONS[i](d); }
      ARR_KEYS.forEach(function (k) {
        if (k === 'quotes') { d.quotes = Array.isArray(d.quotes) ? d.quotes.filter(function (q) { return typeof q === 'string' && q.trim(); }) : sd.quotes; if (!d.quotes.length) d.quotes = sd.quotes; }
        else if (k === 'wheelHistory') { d.wheelHistory = (Array.isArray(d.wheelHistory) ? d.wheelHistory : []).filter(isObj); }
        else { if (d[k] != null && !Array.isArray(d[k])) rep.fixed++; d[k] = fixList(d[k], k, rep); }
      });
      if (!d.areas.length) d.areas = sd.areas;
      OBJ_KEYS.forEach(function (k) { if (!isObj(d[k])) { if (d[k] != null) rep.fixed++; d[k] = sd[k] !== undefined && isObj(sd[k]) ? JSON.parse(JSON.stringify(sd[k])) : {}; } });
      ['reviews', 'monthReviews', 'mood'].forEach(function (k) { Object.keys(d[k]).forEach(function (key) { if (!isObj(d[k][key])) { delete d[k][key]; rep.dropped++; } }); });
      Object.keys(d.focus).forEach(function (key) { if (Array.isArray(d.focus[key])) d.focus[key] = d.focus[key].filter(function (x) { return typeof x === 'string'; }); else { delete d.focus[key]; rep.dropped++; } });
      d.purpose.mission = str(d.purpose.mission); d.purpose.values = Array.isArray(d.purpose.values) ? d.purpose.values.filter(function (x) { return typeof x === 'string'; }) : [];
      d.profile.name = str(d.profile.name); d.profile.avatar = str(d.profile.avatar);
      if (!isObj(d.settings)) { if (d.settings != null) rep.fixed++; d.settings = {}; }
      fillTyped(d.settings, sd.settings, rep, ['columns']);
      var cols = Array.isArray(d.settings.columns) ? d.settings.columns.filter(function (c) { return Array.isArray(c) && typeof c[0] === 'string' && c[0] && typeof c[1] === 'string'; }) : [];
      d.settings.columns = cols.length ? cols : sd.settings.columns;
      if (!isObj(d.pomo)) { if (d.pomo != null) rep.fixed++; d.pomo = {}; }
      fillTyped(d.pomo, sd.pomo, rep);
      if (['work', 'short', 'long', 'free'].indexOf(d.pomo.mode) < 0) d.pomo.mode = 'work';
      if (d.pomo.running && !(d.pomo.endsAt > 0) && d.pomo.mode !== 'free') d.pomo.running = false;
      d.created = num(d.created, Date.now(), 0);
      if (d.updated !== undefined) d.updated = num(d.updated, 0, 0);
      d.v = Math.max(SCHEMA_V, v);
      return d;
    } catch (e) { return null; }
  }
  var migrate = validateAndMigrate;
  function hasUserData(s) {
    return !!(s && (s.tasks.length || s.sessions.length || s.notes.length || s.habits.length || s.goals.length || s.projects.length || s.events.length || s.lists.length || Object.keys(s.mood).length || Object.keys(s.reviews).length));
  }
  /* the original text is kept in 'ya-os-corrupt' (and in memory) before anything can overwrite it */
  function quarantine(text) { corruptRaw = text; try { localStorage.setItem(CORRUPT_KEY, text); return true; } catch (e) { return false; } }
  function corruptText() { var t = ''; try { t = localStorage.getItem(CORRUPT_KEY) || ''; } catch (e) { /* ignore */ } return t || corruptRaw; }
  function load() {
    var raw = null;
    try { raw = localStorage.getItem(KEY); } catch (e) { memoryOnly = true; return seed(); }
    if (!raw) return seed();
    var rep = {}, d = null;
    try { d = validateAndMigrate(JSON.parse(raw), rep); } catch (e) { d = null; }
    if (!d) { quarantine(raw); locked = true; return seed(); }
    if (rep.fixed || rep.dropped) { quarantine(raw); OS.loadNote = 'أُصلح ' + rep.fixed + ' حقل وتُجوهل ' + rep.dropped + ' عنصر غير صالح في بياناتك. النص الأصلي محفوظ (الإعدادات ← نسخ الأمان).'; }
    return d;
  }
  function download(name, text, type) {
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: type || 'application/json' })); a.download = name;
    document.body.append(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
  }
  /* removes every key this app owns in this browser (used when signing out on a shared device) */
  function wipeLocal() {
    try { var ks = []; for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k && k.indexOf('ya-os-') === 0) ks.push(k); } ks.forEach(function (k) { localStorage.removeItem(k); }); } catch (e) { /* ignore */ }
    corruptRaw = '';
  }
  /* merge: adds what the file has and the current data lacks. Areas, projects and skills match by name; everything else by id,
     and an id that clashes with different content gets a new id with references updated. Nothing existing is overwritten. */
  function canon(x) { return JSON.stringify(x, function (k, v) { if (v && typeof v === 'object' && !Array.isArray(v)) { var o = {}; Object.keys(v).sort().forEach(function (q) { o[q] = v[q]; }); return o; } return v; }); }
  function mergeData(cur, inc) {
    var out = validateAndMigrate(JSON.parse(JSON.stringify(cur))) || JSON.parse(JSON.stringify(cur)), added = {}, maps = { areas: {}, projects: {}, skills: {}, tasks: {} };
    function count(c) { added[c] = (added[c] || 0) + 1; }
    function remap(it) {
      [['areaId', 'areas'], ['projectId', 'projects'], ['skillId', 'skills'], ['taskId', 'tasks']].forEach(function (r) { var m = maps[r[1]]; if (it[r[0]] && m[it[r[0]]]) it[r[0]] = m[it[r[0]]]; });
      return it;
    }
    function byName(c) {
      inc[c].forEach(function (src) {
        var it = remap(JSON.parse(JSON.stringify(src))), nm = String(it.name || '').trim().toLowerCase();
        var ex = out[c].filter(function (x) { return String(x.name || '').trim().toLowerCase() === nm; })[0];
        if (ex) { maps[c][src.id] = ex.id; return; }
        if (out[c].some(function (x) { return x.id === it.id; })) it.id = uid();
        maps[c][src.id] = it.id; out[c].push(it); count(c);
      });
    }
    function byId(c) {
      inc[c].forEach(function (src) {
        var it = remap(JSON.parse(JSON.stringify(src))), ex = out[c].filter(function (x) { return x.id === it.id; })[0];
        if (ex && canon(ex) === canon(it)) return;
        if (ex) { it.id = uid(); if (maps[c]) maps[c][src.id] = it.id; }
        out[c].push(it); count(c);
      });
    }
    byName('areas'); byName('projects'); byName('skills');
    ['tasks', 'habits', 'sessions', 'notes', 'lists', 'goals', 'events'].forEach(byId);
    inc.wheelHistory.forEach(function (w) { var k = canon(w); if (!out.wheelHistory.some(function (x) { return canon(x) === k; })) { out.wheelHistory.push(w); count('wheelHistory'); } });
    inc.quotes.forEach(function (q) { if (out.quotes.indexOf(q) < 0) { out.quotes.push(q); count('quotes'); } });
    ['reviews', 'monthReviews', 'mood', 'focus'].forEach(function (c) { Object.keys(inc[c]).forEach(function (k) { if (!out[c][k]) { out[c][k] = inc[c][k]; count(c); } }); });
    return { data: out, added: added };
  }

  var S = OS.S = load();
  var saveTimer = null, lastRaw = '', dirty = false;
  try { lastRaw = localStorage.getItem(KEY) || ''; } catch (e) { lastRaw = ''; }

  /* ---------- several tabs: three-way merge by id, so an older tab never overwrites a newer one ---------- */
  function stable(x) { return canon(x); }
  function hasIds(a) { return a.length > 0 && a.every(function (x) { return isObj(x) && typeof x.id === 'string'; }); }
  function mergeCol(base, loc, rem) {
    base = Array.isArray(base) ? base : []; loc = Array.isArray(loc) ? loc : []; rem = Array.isArray(rem) ? rem : [];
    if (hasIds(loc) || hasIds(rem) || hasIds(base)) {
      var bm = {}, lm = {}, rm = {};
      base.forEach(function (x) { if (x && x.id) bm[x.id] = stable(x); });
      loc.forEach(function (x) { if (x && x.id) lm[x.id] = x; });
      rem.forEach(function (x) { if (x && x.id) rm[x.id] = x; });
      var out = [];
      rem.forEach(function (x) {
        if (!x || !x.id) { out.push(x); return; }
        var l = lm[x.id];
        if (!l) { if (bm[x.id] !== undefined && bm[x.id] === stable(x)) return; out.push(x); return; }   /* deleted here: drop it unless the other tab changed it */
        out.push(bm[x.id] === undefined || stable(l) !== bm[x.id] ? l : x);                              /* changed here: ours wins; else theirs */
      });
      loc.forEach(function (x) { if (x && x.id && rm[x.id] === undefined && bm[x.id] === undefined) out.push(x); });   /* added here */
      return out;
    }
    var seen = {}, res = [], bs = base.map(stable), ls = loc.map(stable);
    rem.forEach(function (x) { var k = stable(x); if (bs.indexOf(k) >= 0 && ls.indexOf(k) < 0) return; if (!seen[k]) { seen[k] = 1; res.push(x); } });
    loc.forEach(function (x) { var k = stable(x); if (!seen[k]) { seen[k] = 1; res.push(x); } });
    return res;
  }
  function mergeDict(base, loc, rem) {
    base = isObj(base) ? base : {}; loc = isObj(loc) ? loc : {}; rem = isObj(rem) ? rem : {};
    var out = {}, keys = {}; [base, loc, rem].forEach(function (o) { Object.keys(o).forEach(function (k) { keys[k] = 1; }); });
    Object.keys(keys).forEach(function (k) {
      var lc = stable(loc[k]) !== stable(base[k]);
      var v = lc ? loc[k] : rem[k];
      if (v !== undefined) out[k] = v;
    });
    return out;
  }
  function merge3(base, loc, rem) {
    var out = JSON.parse(JSON.stringify(rem));
    Object.keys(loc).forEach(function (k) {
      if (k === 'updated' || k === 'v' || k === 'created') return;
      var b = base ? base[k] : undefined, l = loc[k], r = rem[k];
      if (stable(l) === stable(r)) return;
      if (k === 'pomo') { if (stable(l) !== stable(b)) out[k] = l; return; }
      if (Array.isArray(l) || Array.isArray(r)) out[k] = mergeCol(b, l, r);
      else if (isObj(l)) out[k] = mergeDict(b, l, r);
      else if (stable(l) !== stable(b)) out[k] = l;
    });
    return out;
  }
  function readStored() { var raw = null; try { raw = localStorage.getItem(KEY); } catch (e) { return null; } if (!raw || raw === lastRaw) return null; try { var d = validateAndMigrate(JSON.parse(raw)); return d ? { raw: raw, data: d } : null; } catch (e) { return null; } }
  var baseSnap = null;   /* the data as of lastRaw */
  function setBase() { try { baseSnap = lastRaw ? validateAndMigrate(JSON.parse(lastRaw)) : null; } catch (e) { baseSnap = null; } }
  setBase();
  /* returns true if another tab's newer data was folded in */
  function foldRemote() {
    var st = readStored(); if (!st) return false;
    var dirtyNow = dirty;
    var nd = dirtyNow ? validateAndMigrate(merge3(baseSnap, JSON.parse(JSON.stringify(S)), st.data)) : st.data;
    if (!nd) return false;
    var wasRunning = P.running;
    OS.S = S = nd; P = S.pomo; lastRaw = st.raw; setBase();
    return true;
  }
  /* a full browser store is handled in order: drop old daily snapshots and retry; only if that is not enough, warn once */
  var storageFull = false, fullWarned = false;
  function setItemSafe(key, txt) {
    try { localStorage.setItem(key, txt); storageFull = false; fullWarned = false; return true; } catch (e) { /* maybe full */ }
    var ks = snapKeys().reverse();   /* oldest first */
    while (ks.length) {
      try { localStorage.removeItem(ks.shift()); localStorage.setItem(key, txt); storageFull = false; fullWarned = false; return true; } catch (e) { /* keep freeing */ }
    }
    storageFull = true;
    if (!fullWarned) { fullWarned = true; toast('امتلأ تخزين المتصفح فلم يُحفظ آخر تعديل. صدّر نسخة من الإعدادات ← النسخ الاحتياطي، ثم احذف ما لا تحتاجه.'); }
    return false;
  }
  function writeNow() {
    var rem = readStored();
    if (rem) { foldRemote(); }
    S.updated = Math.max(Date.now(), (rem ? rem.data.updated || 0 : 0) + 1);
    var txt = JSON.stringify(S);
    if (!setItemSafe(KEY, txt)) { memoryOnly = true; return false; }
    lastRaw = txt; setBase(); dirty = false; memoryOnly = false; return rem;
  }
  function save() {
    dirty = true;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      if (locked) { if (!lockWarned) { lockWarned = true; toast('لم يُحفظ أي تعديل: بياناتك السابقة تالفة ولم أكتب فوقها. اختر حلاً من نافذة الاستعادة أو من الإعدادات.'); } return; }
      var merged = writeNow(); if (merged !== false) { OS.emit('saved'); snapshot(); }
      if (merged) softRender();
    }, 60);
  }
  /* writes at once (leaving the page, finishing a timer, replacing data). Only writes if something changed. */
  function saveNow(force) {
    if (locked) return;
    clearTimeout(saveTimer);
    if (!force && !dirty) { try { if (JSON.stringify(S) === lastRaw) return; } catch (e) { return; } }
    if (force) { S.updated = Math.max(Date.now(), S.updated || 0, (readStored() || { data: {} }).data.updated + 1 || 0); var t = JSON.stringify(S); if (setItemSafe(KEY, t)) { lastRaw = t; setBase(); dirty = false; } else memoryOnly = true; return; }
    writeNow();
  }
  window.addEventListener('beforeunload', function () { saveNow(); });
  window.addEventListener('pagehide', function () { saveNow(); tabBye(); writeHb(); });

  /* ---------- rendering that never interrupts typing ---------- */
  var softPending = false;
  function editing() {
    if (document.querySelector('dialog[open]')) return true;
    var a = document.activeElement, v = document.getElementById('view');
    return !!(a && a !== document.body && v && v.contains(a) && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable));
  }
  function softRender() {
    if (editing()) { softPending = true; return false; }
    softPending = false; render(); return true;
  }
  OS.softRender = softRender; OS.editing = editing;
  function flushSoft() { if (softPending) softRender(); }
  document.addEventListener('focusout', function () { setTimeout(flushSoft, 250); });
  /* when another tab saved */
  window.addEventListener('storage', function (e) {
    if (e.key !== KEY || !e.newValue) return;
    if (foldRemote()) { if (dirty) save(); softRender(); }
  });
  /* a tab that was frozen or in the background: look at storage again when it wakes */
  function wake() { if (foldRemote()) { if (dirty) save(); softRender(); } catchUp(); }
  document.addEventListener('visibilitychange', function () { if (!document.hidden) wake(); else { saveNow(); writeHb(); } });
  window.addEventListener('focus', wake);
  window.addEventListener('pageshow', wake);

  /* ---------- tab election: one tab (the visible one, else the oldest) completes the timer ---------- */
  var TAB = Math.random().toString(36).slice(2, 10), BORN = Date.now(), peers = {}, bc = null, TABK = 'ya-os-tab-';
  try { if (window.BroadcastChannel) { bc = new BroadcastChannel('ya-os-tabs'); bc.onmessage = function (m) { var d = m.data; if (!d || !d.id || d.id === TAB) return; if (d.bye) delete peers[d.id]; else peers[d.id] = { born: d.born, vis: d.vis, seen: Date.now() }; }; } } catch (e) { bc = null; }
  function tabBeat() {
    var msg = { id: TAB, born: BORN, vis: !document.hidden };
    if (bc) { try { bc.postMessage(msg); } catch (e) { /* ignore */ } }
    else { try { localStorage.setItem(TABK + TAB, JSON.stringify({ born: BORN, vis: msg.vis, seen: Date.now() })); } catch (e) { /* ignore */ } }
  }
  function tabBye() { if (bc) { try { bc.postMessage({ id: TAB, bye: 1 }); } catch (e) { /* ignore */ } } else { try { localStorage.removeItem(TABK + TAB); } catch (e) { /* ignore */ } } }
  function livePeers() {
    var now = Date.now(), list = [{ id: TAB, born: BORN, vis: !document.hidden }];
    if (bc) Object.keys(peers).forEach(function (id) { if (now - peers[id].seen < 12000) list.push({ id: id, born: peers[id].born, vis: peers[id].vis }); });
    else { try { for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k && k.indexOf(TABK) === 0 && k !== TABK + TAB) { var v = JSON.parse(localStorage.getItem(k)); if (v && now - v.seen < 12000) list.push({ id: k.slice(TABK.length), born: v.born, vis: v.vis }); else if (v) localStorage.removeItem(k); } } } catch (e) { /* ignore */ } }
    return list;
  }
  function isLeader() {
    var l = livePeers().sort(function (a, b) { return (b.vis - a.vis) || (a.born - b.born) || (a.id < b.id ? -1 : 1); });
    return l[0].id === TAB;
  }
  OS.tabs = { id: TAB, isLeader: isLeader, peers: function () { return livePeers().length; } };
  tabBeat(); setInterval(tabBeat, 3000);

  /* ---------- liveness mark: used to tell a sleeping device or a closed page from real work time ---------- */
  var HB = 'ya-os-hb', GAP = 180000, hbWrote = 0, ownLast = 0;
  function readHb() { try { return +localStorage.getItem(HB) || 0; } catch (e) { return 0; } }
  function writeHb(t) { try { localStorage.setItem(HB, String(t || Date.now())); hbWrote = Date.now(); } catch (e) { /* ignore */ } }
  ownLast = readHb() || Date.now();   /* if the page was closed, the last mark from before it closed is where the gap starts */
  var lastDay = '';

  /* ---------- automatic daily snapshots (kept in this browser, last 3 days, without the profile photo) ---------- */
  var SNAP = 'ya-os-snap-', SNAP_KEEP = 3;
  function snapKeys() { var k = []; try { for (var i = 0; i < localStorage.length; i++) { var n = localStorage.key(i); if (n && /^ya-os-snap-\d{4}-\d{2}-\d{2}$/.test(n)) k.push(n); } } catch (e) { /* ignore */ } return k.sort().reverse(); }
  function trimSnaps() { try { snapKeys().slice(SNAP_KEEP).forEach(function (k) { localStorage.removeItem(k); }); } catch (e) { /* ignore */ } }
  function snapshot() {
    if (locked) return;
    try {
      var key = SNAP + today();
      trimSnaps();
      if (localStorage.getItem(key)) return;
      var av = S.profile && S.profile.avatar; if (av) S.profile.avatar = '';
      var json; try { json = JSON.stringify(S); } finally { if (av) S.profile.avatar = av; }
      if (json.length > 2.5e6 || (!S.tasks.length && !S.sessions.length && !S.notes.length)) return;
      localStorage.setItem(key, json);   /* if the store is full, skip: never fight the real data for space */
      trimSnaps();
    } catch (e) { /* storage full: skip silently */ }
  }
  function snapClear() { try { snapKeys().forEach(function (k) { localStorage.removeItem(k); }); } catch (e) { /* ignore */ } }
  /* rough picture of what this browser store holds (UTF-16 characters, close to the usual ~5 MB limit) */
  var persistState = null;
  function storageInfo() {
    var o = { data: 0, snaps: 0, safety: 0, other: 0, total: 0, limit: 5 * 1024 * 1024, persisted: persistState, full: storageFull };
    try { for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i), n = (k || '').length + (localStorage.getItem(k) || '').length;
      if (k === KEY) o.data += n; else if (/^ya-os-snap-/.test(k)) o.snaps += n; else if (k === PRE_KEY || k === CORRUPT_KEY) o.safety += n; else o.other += n; o.total += n; } } catch (e) { /* ignore */ }
    return o;
  }
  function askPersist() {
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persisted().then(function (p) { if (p) { persistState = true; return; } return navigator.storage.persist().then(function (r) { persistState = !!r; }); }).catch(function () { /* ignore */ }); } catch (e) { /* ignore */ }
  }
  function snapList() { return snapKeys().map(function (k) { var v = ''; try { v = localStorage.getItem(k) || ''; } catch (e) { /* ignore */ } return { key: k, date: k.slice(SNAP.length), kb: Math.round(v.length / 1024) }; }); }
  function snapRestore(key) {
    var raw = null, d = null; try { raw = localStorage.getItem(key); d = raw ? validateAndMigrate(JSON.parse(raw)) : null; } catch (e) { d = null; }
    if (!d) return false;
    if (!(d.profile && d.profile.avatar) && S.profile && S.profile.avatar) { d.profile = d.profile || {}; d.profile.avatar = S.profile.avatar; }   /* snapshots carry no photo: keep the current one */
    OS.u.reset(d); return true;
  }

  /* ---------- tasks logic ---------- */
  function isRep(t) { return t.repeat && t.repeat !== 'none'; }
  function occurs(t, ds) {
    if (!t.date) return false;
    if (!isRep(t)) return t.date === ds;
    if (ds < t.date) return false;
    if (t.until && ds > t.until) return false;
    var a = parse(t.date), b = parse(ds);
    if (t.repeat === 'daily') return true;
    if (t.repeat === 'weekly') return a.getDay() === b.getDay();
    if (t.repeat === 'monthly') return a.getDate() === b.getDate();
    return false;
  }
  function isDone(t, ds) { return isRep(t) ? (t.doneDates || []).indexOf(ds) > -1 : t.status === 'done'; }
  function toggleTask(t, ds) {
    if (isRep(t)) {
      t.doneDates = t.doneDates || [];
      var i = t.doneDates.indexOf(ds);
      if (i > -1) t.doneDates.splice(i, 1); else t.doneDates.push(ds);
    } else {
      if (t.status === 'done') { t.status = 'todo'; t.doneAt = 0; } else { t.status = 'done'; t.doneAt = Date.now(); }
    }
    save();
  }
  function tasksOn(ds) { return S.tasks.filter(function (t) { return occurs(t, ds); }).sort(byTime); }
  function byTime(a, b) { return (a.time || '99:99').localeCompare(b.time || '99:99') || (b.prio || 0) - (a.prio || 0); }
  function overdue() {
    var td = today();
    return S.tasks.filter(function (t) { return !isRep(t) && t.date && t.date < td && t.status !== 'done'; }).sort(function (a, b) { return a.date.localeCompare(b.date); });
  }
  function byId(list, id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]; return null; }
  function areaOf(id) { return byId(S.areas, id); }
  function skillMinutes(id, from, to) {
    return S.sessions.reduce(function (n, x) { return n + ((!id || x.skillId === id) && (!from || x.date >= from) && (!to || x.date <= to) ? x.minutes : 0); }, 0);
  }
  function minutesByDay() {
    var m = {};
    S.sessions.forEach(function (x) { m[x.date] = (m[x.date] || 0) + x.minutes; });
    return m;
  }
  function habitStreak(hb) {
    var n = 0, d = today();
    if (!hb.log[d]) d = addDays(d, -1);
    while (hb.log[d]) { n++; d = addDays(d, -1); }
    return n;
  }

  /* ---------- UI primitives ---------- */
  function toast(msg) {
    var t = $('#toast');
    t.textContent = msg; t.hidden = false;
    clearTimeout(toast.t);
    toast.t = setTimeout(function () { t.hidden = true; }, 3200);
  }
  function modal(title, body, buttons, opts) {
    var dlg = h('dialog', { class: 'dlg' + (opts && opts.wide ? ' wide' : '') });
    var close = function () { dlg.close(); };
    var head = h('div', { class: 'dlg-head' }, h('h2', { text: title }), h('button', { class: 'ic', type: 'button', 'aria-label': 'إغلاق', onclick: close }, '✕'));
    var foot = h('div', { class: 'dlg-foot' });
    (buttons || []).forEach(function (b) {
      foot.append(h('button', { class: 'btn ' + (b.cls || ''), type: 'button', onclick: function () { if (b.fn() !== false) close(); } }, b.label));
    });
    dlg.append(head, h('div', { class: 'dlg-body' }, body));
    if (buttons && buttons.length) dlg.append(foot);
    dlg.addEventListener('close', function () { dlg.remove(); });
    dlg.addEventListener('click', function (e) { if (e.target === dlg) close(); });
    document.body.append(dlg);
    dlg.showModal();
    var first = dlg.querySelector('input,textarea,select');
    if (first && !(opts && opts.noFocus)) first.focus();
    return dlg;
  }
  function confirmBox(msg, ok) {
    modal('تأكيد', h('p', { text: msg }), [{ label: 'إلغاء', cls: 'ghost', fn: function () { } }, { label: 'نعم، تابع', cls: 'danger', fn: ok }]);
  }
  /* fields: [{k,label,type,options,placeholder,full}] ; obj holds initial values */
  function form(title, fields, obj, onSave, onDelete) {
    var inputs = {};
    var grid = h('div', { class: 'fgrid' });
    fields.forEach(function (f) {
      var el;
      var val = obj[f.k] == null ? (f.def == null ? '' : f.def) : obj[f.k];
      if (f.type === 'textarea') el = h('textarea', { rows: f.rows || 3, dir: 'auto', placeholder: f.placeholder || '' });
      else if (f.type === 'select') {
        el = h('select');
        f.options.forEach(function (o) { el.append(h('option', { value: o[0], text: o[1] })); });
      } else if (f.type === 'color') {
        el = h('input', { type: 'color' });
      } else if (f.type === 'check') {
        el = h('input', { type: 'checkbox' });
      } else {
        el = h('input', { type: f.type || 'text', dir: f.type === 'text' || !f.type ? 'auto' : 'ltr', placeholder: f.placeholder || '', min: f.min, max: f.max, step: f.step });
      }
      if (f.type === 'check') el.checked = !!val; else el.value = val;
      inputs[f.k] = el;
      grid.append(h('label', { class: 'field' + (f.full ? ' full' : '') + (f.type === 'check' ? ' chk' : '') }, h('span', { text: f.label }), el));
    });
    var form = h('form', { class: 'form', onsubmit: function (e) { e.preventDefault(); submit(); } }, grid, h('button', { type: 'submit', hidden: true }));
    function submit() {
      var out = {};
      fields.forEach(function (f) {
        var el = inputs[f.k];
        var v = f.type === 'check' ? el.checked : el.value;
        if (f.type === 'number') v = v === '' ? 0 : +v;
        if (typeof v === 'string') v = v.trim();
        out[f.k] = v;
      });
      if (onSave(out) !== false) dlg.close();
    }
    var btns = [{ label: 'حفظ', cls: 'primary', fn: function () { submit(); return false; } }];
    if (onDelete) btns.unshift({ label: 'حذف', cls: 'danger', fn: function () { confirmBox('سيُحذف نهائياً. متأكد؟', function () { onDelete(); dlg.close(); render(); }); return false; } });
    var dlg = modal(title, form, btns);
    return dlg;
  }

  /* ---------- events between modules ---------- */
  OS.on = function (ev, fn) { (OS.listeners[ev] = OS.listeners[ev] || []).push(fn); };
  OS.emit = function (ev) { (OS.listeners[ev] || []).forEach(function (f) { f(); }); };

  /* ---------- pomodoro engine ---------- */
  var P = S.pomo;
  function appName() { return (S.settings.name || 'دفتري'); }
  OS.appName = appName;
  function paintBrand() { var b = $('.brand b'); if (b) b.textContent = appName(); }
  OS.paintBrand = paintBrand;
  var MODE_NAME = { work: 'تركيز', short: 'استراحة قصيرة', long: 'استراحة طويلة', free: 'مؤقت حر' };
  function modeSecs(m) { return m === 'free' ? 0 : S.settings[m] * 60; }
  function freeElapsed() { return P.acc + (P.running ? (Date.now() - P.startAt) / 1000 : 0); }
  function planSecs() { return P.mode === 'free' ? 0 : (P.plan || modeSecs(P.mode)); }
  function pomoLeft() {
    if (P.mode === 'free') return Math.floor(freeElapsed());
    return P.running ? Math.max(0, Math.round((P.endsAt - Date.now()) / 1000)) : P.left;
  }
  function askNotify() { if (window.Notification && Notification.permission === 'default') { try { Notification.requestPermission(); } catch (e) { /* ignore */ } } }
  function pomoStart() {
    if (!P.running) {
      if (P.mode === 'free') P.startAt = Date.now(); else { P.endsAt = Date.now() + P.left * 1000; if (P.left >= planSecs()) P.lost = 0; }
      P.endedAt = 0; P.running = true; askNotify(); writeHb();
    }
    save(); OS.emit('pomo');
  }
  function pomoPause() {
    if (!P.running) return;
    if (P.mode === 'free') P.acc = freeElapsed(); else P.left = pomoLeft();
    P.running = false; save(); OS.emit('pomo');
  }
  function pomoSet(mode) { P.mode = mode; P.running = false; P.acc = 0; P.lost = 0; P.endedAt = 0; P.left = modeSecs(mode); P.plan = P.left; save(); OS.emit('pomo'); }
  /* change this session only: +/- seconds */
  function pomoAdjust(sec) {
    if (P.mode === 'free') return;
    if (P.running) { P.endsAt = Math.max(Date.now() + 5000, P.endsAt + sec * 1000); P.plan = Math.max(60, planSecs() + sec); }
    else { P.left = Math.max(60, P.left + sec); P.plan = Math.max(P.left, 60); }
    save(); OS.emit('pomo');
  }
  /* apply a changed duration setting to an idle timer */
  function pomoResync() { if (!P.running && P.mode !== 'free' && P.left === P.plan) { P.left = P.plan = modeSecs(P.mode); } else if (!P.running && P.mode !== 'free') { P.left = P.plan = modeSecs(P.mode); } save(); OS.emit('pomo'); }
  function logSession(min, src, atMs) {
    if (min < 1) return;
    var m = Math.round(min), t = P.taskId ? byId(S.tasks, P.taskId) : null, when = atMs || Date.now();
    S.sessions.push({ id: uid(), date: ymd(new Date(when)), skillId: P.skillId || '', taskId: P.taskId || '', minutes: m, note: P.label || (t ? t.title : ''), src: src || 'pomodoro', at: when });
    if (t) t.spent = (t.spent || 0) + m;
  }
  function pomoFinishEarly() {
    if (P.mode === 'free') {
      var el = freeElapsed() / 60;
      if (el < 1) { toast('لم يمضِ دقيقة بعد.'); return; }
      logSession(el, 'timer'); toast('سُجّل ' + fmtMin(el) + '.'); pomoSet('free'); OS.emit('data'); return;
    }
    if (P.mode !== 'work') { pomoSet('work'); return; }
    var elapsed = (planSecs() - pomoLeft() - (P.lost || 0)) / 60;
    if (elapsed < 1) { toast('لم يمضِ دقيقة بعد.'); return; }
    logSession(elapsed, 'pomodoro');
    toast('سُجّل ' + fmtMin(elapsed) + '.');
    pomoSet('work'); OS.emit('data');
  }
  function beep(test) {
    if (!S.settings.sound && !test) return;
    try {
      var c = new (window.AudioContext || window.webkitAudioContext)(), peak = Math.max(0.02, (S.settings.vol == null ? 70 : S.settings.vol) / 100 * 0.45);
      [0, 0.28, 0.56].forEach(function (t, i) {
        var o = c.createOscillator(), g = c.createGain();
        o.frequency.value = 660 + i * 110; o.connect(g); g.connect(c.destination);
        g.gain.setValueAtTime(0.0001, c.currentTime + t);
        g.gain.exponentialRampToValueAtTime(peak, c.currentTime + t + 0.03);
        g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + t + 0.24);
        o.start(c.currentTime + t); o.stop(c.currentTime + t + 0.26);
      });
    } catch (e) { /* ignore */ }
  }
  function due() { return P.running && P.mode !== 'free' && pomoLeft() <= 0; }
  /* what happened while the page was asleep, closed or frozen: that time is not work time */
  function applyGap(last, now) {
    if (!P.running) return;
    if (P.mode === 'free') { P.startAt += (now - last); save(); return; }
    var until = Math.min(now, P.endsAt);
    if (until > last) P.lost = (P.lost || 0) + (until - last) / 1000;
    if (P.endsAt <= now) P.endedAt = last;
    save();
  }
  function guard() {
    var now = Date.now(), last = Math.max(ownLast, readHb());
    if (now - last > GAP) applyGap(last, now);
    ownLast = now;
    if (now - hbWrote > 4000 || now - last > GAP) writeHb(now);
    var d = today();
    if (lastDay && d !== lastDay) { lastDay = d; paintYear.last = 0; snapshot(); softRender(); OS.emit('daychange'); }
    lastDay = d;
  }
  function catchUp() { guard(); if (due()) pomoComplete(); }
  /* shown by the service worker (the only way on Chrome for Android); falls back to a page notification */
  function notify(body) {
    try {
      if (!window.Notification || Notification.permission !== 'granted') return;
      var sw = navigator.serviceWorker;
      if (sw && sw.controller) { sw.controller.postMessage({ type: 'notify', title: appName(), body: body, tag: 'daftari-pomo' }); return; }
      if (OS.swReg && OS.swReg.showNotification) { OS.swReg.showNotification(appName(), { body: body, tag: 'daftari-pomo', lang: 'ar', dir: 'rtl', icon: 'icon-192.png' }); return; }
      new Notification(appName(), { body: body });
    } catch (e) { /* ignore */ }
  }
  function pomoComplete() {
    /* another tab may already have finished this timer */
    if (foldRemote()) { if (!due()) { softRender(); return; } }
    var key = 'ya-os-done', token = P.endsAt + ':' + P.cycle + ':' + P.mode;
    try { if (localStorage.getItem(key) === token) return; localStorage.setItem(key, token); } catch (e) { /* ignore */ }
    var was = P.mode, now = Date.now(), endAt = P.endedAt && P.endedAt < P.endsAt ? P.endedAt : Math.min(now, P.endsAt);
    var stale = now - P.endsAt > 120000, lost = P.lost || 0;
    var worked = Math.max(0, planSecs() - lost) / 60, mins = Math.round(worked);
    if (was === 'work') { logSession(worked, 'pomodoro', endAt); P.cycle++; }
    var msg;
    if (was === 'work') msg = mins >= 1 ? (stale || lost > 60 ? 'انتهت جلسة التركيز أثناء غيابك. سُجّلت ' + mins + ' دقيقة فعلية في ' + ymd(new Date(endAt)) + '.' : 'انتهت جلسة التركيز. سُجّلت ' + mins + ' دقيقة.') : 'انتهت جلسة التركيز ولم يُسجَّل شيء لأن الصفحة كانت مغلقة أو الجهاز نائماً معظم المدة.';
    else msg = 'انتهت الاستراحة. جاهز للجلسة التالية؟';
    if (!stale) { beep(); notify(msg); }
    toast(msg);
    var every = Math.max(1, S.settings.longEvery || 4);
    var next = was === 'work' ? (P.cycle % every === 0 ? 'long' : 'short') : 'work';
    P.mode = next; P.left = modeSecs(next); P.plan = P.left; P.running = false; P.lost = 0; P.endedAt = 0;
    if (!stale && (next === 'work' ? S.settings.autoFocus : S.settings.autoBreak)) { P.endsAt = Date.now() + P.left * 1000; P.running = true; }
    save(); saveNow(); OS.emit('pomo'); OS.emit('data');
  }
  setInterval(function () {
    guard();
    if (due() && (isLeader() || Date.now() - P.endsAt > 4000)) pomoComplete();
    else if (!P.running && softPending) flushSoft();
    OS.emit('tick');
  }, 500);
  function clock(sec) { return sec >= 3600 ? Math.floor(sec / 3600) + ':' + p2(Math.floor(sec % 3600 / 60)) + ':' + p2(sec % 60) : p2(Math.floor(sec / 60)) + ':' + p2(sec % 60); }
  function paintYear() {
    var T = timeInfo(), chip = $('#yearchip'), card = $('#yearcard');
    if (chip) chip.textContent = 'أسبوع ' + T.week + ' · ' + T.pct.toFixed(0) + '%';
    if (card) {
      card.textContent = '';
      card.append(h('div', { class: 'yc-t' }, h('b', { text: T.year }), h('span', { text: 'أسبوع ' + T.week + ' من ' + T.weeks })),
        h('div', { class: 'bar' }, h('i', { style: { width: T.pct.toFixed(1) + '%' } })),
        h('small', { text: 'انقضى ' + T.pct.toFixed(1) + '% · تبقّى ' + T.left + ' يوماً' }));
    }
  }
  OS.on('tick', function () {
    if (!paintYear.last || Date.now() - paintYear.last > 30000) { paintYear.last = Date.now(); paintYear(); }
    var left = pomoLeft();
    var pill = $('#pomo-pill');
    if (pill) {
      pill.textContent = (P.running ? '● ' : '') + clock(left);
      pill.classList.toggle('on', P.running);
    }
    document.title = P.running ? clock(left) + ' · ' + MODE_NAME[P.mode] : appName();
  });
  OS.pomo = { start: pomoStart, pause: pomoPause, set: pomoSet, left: pomoLeft, finishEarly: pomoFinishEarly, clock: clock, MODE_NAME: MODE_NAME, secs: modeSecs, plan: planSecs, adjust: pomoAdjust, resync: pomoResync, beep: beep };

  /* ---------- accent colour (user-chosen) ---------- */
  var ACCENTS = [['لاجون', '#0E8F86', '#34DBC0'], ['أزرق', '#2563EB', '#7FB0FF'], ['برتقالي', '#D9650B', '#FFB066'], ['وردي', '#D6336C', '#FF8FB5'], ['أخضر', '#16A34A', '#6EE7A0'], ['أحمر', '#DC2626', '#FF8A80']];
  function lum(hex) {
    var n = parseInt(hex.slice(1), 16), c = [n >> 16, (n >> 8) & 255, n & 255].map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  }
  function applyTheme() {
    var root = document.documentElement, st = root.style, dark = root.dataset.theme === 'dark', a = S.settings.accent, col = '';
    ['--accent', '--accent2', '--on-accent', '--teal', '--h1', '--h2', '--h3', '--h4'].forEach(function (k) { st.removeProperty(k); });
    if (!a) return;
    if (/^#[0-9a-f]{6}$/i.test(a)) col = a;
    else { var pr = ACCENTS[+a]; if (pr) col = dark ? pr[2] : pr[1]; }
    if (!col) return;
    st.setProperty('--accent', col); st.setProperty('--teal', col); st.setProperty('--accent2', 'color-mix(in srgb, ' + col + ' 45%, ' + (dark ? '#FF9B63' : '#F08A4B') + ')');
    st.setProperty('--on-accent', lum(col) > 0.38 ? '#10161A' : '#FFFFFF');
    st.setProperty('--h4', col);
    st.setProperty('--h3', 'color-mix(in srgb, ' + col + ' 70%, var(--h0))');
    st.setProperty('--h2', 'color-mix(in srgb, ' + col + ' 45%, var(--h0))');
    st.setProperty('--h1', 'color-mix(in srgb, ' + col + ' 22%, var(--h0))');
  }
  OS.applyTheme = applyTheme;

  /* ---------- shell + router ---------- */
  var NAV = [
    ['today', 'اليوم', '◉'], ['calendar', 'التقويم', '▦'], ['tasks', 'المهام', '☑'], ['projects', 'المشاريع', '◧'], ['goals', 'الأهداف والمواعيد', '◎'],
    ['habits', 'العادات', '↻'], ['skills', 'المهارات والتعلّم', '✎'], ['pomodoro', 'بومودورو', '◔'], ['wheel', 'عجلة الحياة', '✺'],
    ['analysis', 'التحليل والأداء', '◈'], ['assistant', 'المساعد', '✧'], ['review', 'المراجعة الأسبوعية', '✔'], ['month', 'المراجعة الشهرية', '❖'], ['notes', 'تفريغ الدماغ والملاحظات', '✦'], ['lists', 'القوائم', '☰'], ['stats', 'الإحصاءات', '▤'], ['settings', 'الإعدادات', '⚙']
  ];
  /* sidebar groups: today on top, settings at the bottom, the rest folded into four groups */
  var GROUPS = [
    { id: 'plan', t: 'التخطيط', v: ['calendar', 'tasks', 'projects', 'goals'] },
    { id: 'grow', t: 'العادات والتعلّم', v: ['habits', 'skills', 'pomodoro'] },
    { id: 'mind', t: 'الدفتر والمساعد', v: ['notes', 'lists', 'assistant'] },
    { id: 'rev', t: 'المراجعة والأداء', v: ['analysis', 'wheel', 'stats', 'review', 'month'] }
  ];
  var GKEY = 'ya-os-navg';
  function gstate() { try { return JSON.parse(localStorage.getItem(GKEY) || '{}') || {}; } catch (e) { return {}; } }
  function setNav(open) {
    var s = $('#side'), m = $('#menu'), sc = $('#scrim');
    if (!s) return;
    s.classList.toggle('open', !!open); document.body.classList.toggle('navopen', !!open);
    if (m) m.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (sc) sc.hidden = !open;
  }
  function navLink(id) { var n = NAV.filter(function (x) { return x[0] === id; })[0]; return h('a', { href: '#' + id, 'data-v': id }, h('i', { text: n[2], 'aria-hidden': 'true' }), h('span', { text: n[1] })); }
  var current = 'today', arg = null;
  function route() {
    var hs = (location.hash || '#today').slice(1).split('/');
    current = OS.views[hs[0]] ? hs[0] : 'today';
    arg = hs[1] || null;
    render();
    setNav(false);
  }
  function showRecovery() {
    var snaps = snapList(), kept = false; try { kept = !!localStorage.getItem(CORRUPT_KEY); } catch (e) { /* ignore */ }
    var body = h('div', null,
      h('p', { text: 'تعذّرت قراءة البيانات المحفوظة في هذا المتصفح. لم أكتب فوقها ولم أمسح شيئاً، والنص الأصلي ' + (kept ? 'محفوظ كما هو في المتصفح.' : 'في ذاكرة هذه الصفحة فقط (تعذّر حفظه)، فنزّله الآن قبل أي خطوة أخرى.') }),
      h('p', { class: 'muted', text: 'ما دمتَ لم تختر أحد الحلول أدناه فلن يُحفظ أي تعديل جديد.' }));
    var dlg, foot = h('div', { class: 'dlg-foot' });
    foot.append(h('button', { class: 'btn', type: 'button', onclick: function () { download('life-os-corrupt-' + today() + '.txt', corruptText(), 'text/plain'); } }, 'تنزيل النسخة التالفة'));
    if (snaps.length) foot.append(h('button', { class: 'btn', type: 'button', onclick: function () { if (snapRestore(snaps[0].key)) location.reload(); else toast('اللقطة نفسها غير صالحة.'); } }, 'استعادة آخر لقطة (' + snaps[0].date + ')'));
    foot.append(h('button', { class: 'btn primary', type: 'button', onclick: function () { confirmBox('ستبدأ ببيانات فارغة. النسخة التالفة تبقى محفوظة وتستطيع تنزيلها من الإعدادات. متابعة؟', function () { OS.u.reset(seed()); location.reload(); }); } }, 'ابدأ ببيانات جديدة'));
    body.append(foot);
    dlg = modal('بياناتك المحفوظة تالفة', body, [], { noFocus: true });
  }
  function render() {
    var view = $('#view');
    var sy = window.scrollY;
    view.textContent = '';
    try { OS.views[current](view, arg); } catch (e) { view.append(h('p', { class: 'empty', text: 'حدث خطأ في عرض هذه الصفحة: ' + e.message })); }
    $('#side').querySelectorAll('a[data-v]').forEach(function (a) { a.classList.toggle('on', a.dataset.v === current); });
    var onl = $('#nav a.on'), og = onl && onl.closest('details'); if (og) og.open = true;
    var meta = NAV.filter(function (n) { return n[0] === current; })[0];
    $('#crumb').textContent = meta ? meta[1] : '';
    window.scrollTo(0, sy);
    OS.emit('rendered');
  }
  OS.render = render; OS.save = save; OS.go = function (v) { location.hash = '#' + v; };
  OS.on('data', function () { render(); });

  function search(q) {
    q = q.trim().toLowerCase();
    var box = $('#results'); box.textContent = '';
    if (!q) { box.hidden = true; return; }
    var out = [];
    function m(s) { return s && s.toLowerCase().indexOf(q) > -1; }
    S.tasks.forEach(function (t) { if (m(t.title) || m(t.notes)) out.push(['مهمة', t.title, function () { editTask(t); }]); });
    S.projects.forEach(function (p) { if (m(p.name)) out.push(['مشروع', p.name, function () { OS.go('projects/' + p.id); }]); });
    S.notes.forEach(function (n) { if (m(n.text) || m(n.title)) out.push([n.kind === 'dump' ? 'فكرة' : 'ملاحظة', (n.title || n.text).slice(0, 80), function () { OS.go('notes'); }]); });
    S.skills.forEach(function (s) { if (m(s.name)) out.push(['مهارة', s.name, function () { OS.go('skills'); }]); });
    S.habits.forEach(function (x) { if (m(x.name)) out.push(['عادة', x.name, function () { OS.go('habits'); }]); });
    S.lists.forEach(function (l) { if (m(l.name)) out.push(['قائمة', l.name, function () { OS.go('lists'); }]); });
    if (!out.length) box.append(h('div', { class: 'res none', text: 'لا نتائج.' }));
    out.slice(0, 12).forEach(function (r) {
      box.append(h('button', { class: 'res', type: 'button', onclick: function () { box.hidden = true; $('#q').value = ''; r[2](); } }, h('em', { text: r[0] }), h('span', { text: r[1], dir: 'auto' })));
    });
    box.hidden = false;
  }

  /* quick add: one dialog with a type switch */
  function quickAdd(kind) {
    kind = kind || 'task';
    var types = [['task', 'مهمة'], ['dump', 'فكرة'], ['study', 'وقت تعلّم'], ['habit', 'عادة']];
    var holder = h('div');
    var tabs = h('div', { class: 'seg' });
    function draw(k) {
      kind = k; holder.textContent = ''; tabs.textContent = '';
      types.forEach(function (t) { tabs.append(h('button', { type: 'button', class: t[0] === k ? 'on' : '', onclick: function () { draw(t[0]); } }, t[1])); });
      if (k === 'task') holder.append(taskFields({ date: today() }, function (o) { addTask(o); dlg.close(); toast('أُضيفت المهمة.'); render(); }));
      if (k === 'dump') {
        var ta = h('textarea', { rows: 4, dir: 'auto', placeholder: 'أفرغ ما في رأسك. نظّمه لاحقاً.' });
        holder.append(ta, h('div', { class: 'dlg-foot' }, h('button', { class: 'btn primary', type: 'button', onclick: function () { if (!ta.value.trim()) return; S.notes.unshift({ id: uid(), kind: 'dump', text: ta.value.trim(), at: Date.now() }); save(); dlg.close(); toast('حُفظت الفكرة.'); render(); } }, 'حفظ')));
        setTimeout(function () { ta.focus(); }, 30);
      }
      if (k === 'study') holder.append(studyFields(function () { dlg.close(); render(); }));
      if (k === 'habit') {
        var nm = h('input', { type: 'text', dir: 'auto', placeholder: 'اسم العادة، مثلاً: قراءة 20 دقيقة' });
        holder.append(h('label', { class: 'field full' }, h('span', { text: 'العادة' }), nm), h('div', { class: 'dlg-foot' }, h('button', { class: 'btn primary', type: 'button', onclick: function () { if (!nm.value.trim()) return; S.habits.push({ id: uid(), name: nm.value.trim(), areaId: '', log: {} }); save(); dlg.close(); render(); } }, 'إضافة')));
      }
    }
    var dlg = modal('إضافة سريعة', h('div', null, tabs, holder), [], { noFocus: true });
    draw(kind);
  }

  /* shared form pieces used by several views */
  function areaOptions(blank) { return [['', blank || 'بدون مجال']].concat(S.areas.map(function (a) { return [a.id, a.name]; })); }
  function projectOptions() { return [['', 'بدون مشروع']].concat(S.projects.map(function (p) { return [p.id, p.name]; })); }
  function skillOptions() { return [['', 'بدون مهارة']].concat(S.skills.map(function (s) { return [s.id, s.name]; })); }
  var TASK_FIELDS = function () {
    return [
      { k: 'title', label: 'العنوان', full: true },
      { k: 'date', label: 'التاريخ', type: 'date' },
      { k: 'time', label: 'الوقت (اختياري)', type: 'time' },
      { k: 'repeat', label: 'التكرار', type: 'select', options: [['none', 'بدون'], ['daily', 'يومياً'], ['weekly', 'أسبوعياً'], ['monthly', 'شهرياً']], def: 'none' },
      { k: 'prio', label: 'الأولوية', type: 'select', options: [['0', 'عادية'], ['1', 'مهمة'], ['2', 'عاجلة']], def: '0' },
      { k: 'est', label: 'الوقت المقدَّر (دقائق)', type: 'number', def: 0 },
      { k: 'areaId', label: 'المجال', type: 'select', options: areaOptions() },
      { k: 'projectId', label: 'المشروع', type: 'select', options: projectOptions() },
      { k: 'notes', label: 'ملاحظات', type: 'textarea', full: true }
    ];
  };
  function addTask(o) {
    if (!o.title) return null;
    var t = { id: uid(), title: o.title, date: o.date || '', time: o.time || '', repeat: o.repeat || 'none', prio: +o.prio || 0, areaId: o.areaId || '', projectId: o.projectId || '', notes: o.notes || '', est: +o.est || 0, spent: 0, status: o.status || 'todo', doneDates: [], created: Date.now() };
    S.tasks.push(t); save(); return t;
  }
  function taskFields(initial, onSave, onDelete) {
    var box = h('div');
    var inputs = {}, grid = h('div', { class: 'fgrid' });
    TASK_FIELDS().forEach(function (f) {
      var val = initial[f.k] == null ? (f.def == null ? '' : f.def) : initial[f.k];
      var el;
      if (f.type === 'textarea') el = h('textarea', { rows: 2, dir: 'auto' });
      else if (f.type === 'select') { el = h('select'); f.options.forEach(function (o) { el.append(h('option', { value: o[0], text: o[1] })); }); }
      else el = h('input', { type: f.type || 'text', dir: f.type ? 'ltr' : 'auto', min: f.type === 'number' ? 0 : null });
      el.value = String(val); inputs[f.k] = el;
      grid.append(h('label', { class: 'field' + (f.full ? ' full' : '') }, h('span', { text: f.label }), el));
    });
    var foot = h('div', { class: 'dlg-foot' });
    if (onDelete) foot.append(h('button', { class: 'btn danger', type: 'button', onclick: onDelete }, 'حذف'));
    foot.append(h('button', { class: 'btn primary', type: 'button', onclick: go }, 'حفظ'));
    function go() {
      var o = {}; Object.keys(inputs).forEach(function (k) { o[k] = inputs[k].value.trim(); });
      if (!o.title) { inputs.title.focus(); return; }
      onSave(o);
    }
    inputs.title.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); go(); } });
    box.append(grid, foot);
    setTimeout(function () { inputs.title.focus(); }, 30);
    return box;
  }
  function editTask(t) {
    var dlg = modal('تعديل المهمة', taskFields(t, function (o) {
      Object.assign(t, o, { prio: +o.prio || 0, est: +o.est || 0 }); save(); dlg.close(); render();
    }, function () { confirmBox('حذف هذه المهمة؟', function () { S.tasks.splice(S.tasks.indexOf(t), 1); save(); dlg.close(); render(); }); }), [], { noFocus: true });
  }
  function studyFields(done, preset) {
    preset = preset || {};
    var f = {};
    f.skill = h('select'); skillOptions().forEach(function (o) { f.skill.append(h('option', { value: o[0], text: o[0] ? o[1] : 'بدون مهارة محددة' })); });
    f.skill.value = preset.skillId || '';
    f.date = h('input', { type: 'date', value: today(), dir: 'ltr' });
    f.h = h('input', { type: 'number', min: 0, max: 24, value: 1, dir: 'ltr' });
    f.m = h('input', { type: 'number', min: 0, max: 59, value: 0, dir: 'ltr' });
    f.note = h('input', { type: 'text', dir: 'auto', placeholder: 'ماذا تعلّمت أو أنجزت؟' });
    var box = h('div', null, h('div', { class: 'fgrid' },
      h('label', { class: 'field' }, h('span', { text: 'المهارة' }), f.skill),
      h('label', { class: 'field' }, h('span', { text: 'التاريخ' }), f.date),
      h('label', { class: 'field' }, h('span', { text: 'ساعات' }), f.h),
      h('label', { class: 'field' }, h('span', { text: 'دقائق' }), f.m),
      h('label', { class: 'field full' }, h('span', { text: 'ملاحظة' }), f.note)),
      h('div', { class: 'dlg-foot' }, h('button', { class: 'btn primary', type: 'button', onclick: function () {
        var mins = (+f.h.value || 0) * 60 + (+f.m.value || 0);
        if (mins < 1) { toast('اكتب مدة أكبر من صفر.'); return; }
        S.sessions.push({ id: uid(), date: f.date.value || today(), skillId: f.skill.value, minutes: mins, note: f.note.value.trim(), src: 'manual', at: Date.now() });
        save(); toast('سُجّل ' + fmtMin(mins) + '.'); done();
      } }, 'تسجيل')));
    return box;
  }
  function openStudy(skillId) {
    var dlg = modal('تسجيل وقت تعلّم', studyFields(function () { dlg.close(); }, { skillId: skillId }), [], { noFocus: true });
  }

  /* exports for views */
  OS.u = {
    $: $, h: h, svg: svg, uid: uid, clamp: clamp, DAYS: DAYS, MONTHS: MONTHS, ymd: ymd, parse: parse, today: today, addDays: addDays,
    weekStart: weekStart, nice: nice, fmtMin: fmtMin, hours: hours, p2: p2, occurs: occurs, isDone: isDone, toggleTask: toggleTask, isRep: isRep,
    tasksOn: tasksOn, overdue: overdue, byId: byId, areaOf: areaOf, skillMinutes: skillMinutes, minutesByDay: minutesByDay, habitStreak: habitStreak,
    toast: toast, modal: modal, confirmBox: confirmBox, form: form, quickAdd: quickAdd, editTask: editTask, addTask: addTask, taskFields: taskFields,
    openStudy: openStudy, areaOptions: areaOptions, projectOptions: projectOptions, skillOptions: skillOptions, AREA_COLORS: AREA_COLORS,
    weekOrder: weekOrder, dayIdx: dayIdx, isoWeek: isoWeek, weeksInYear: weeksInYear, weekNo: weekNo, isoMonday: isoMonday, timeInfo: timeInfo,
    seed: seed, migrate: migrate, ACCENTS: ACCENTS, snapList: snapList, snapRestore: snapRestore, snapClear: snapClear, storageInfo: storageInfo, appName: appName, saveNow: saveNow, memoryOnly: function () { return memoryOnly; }, byTime: byTime,
    validate: validateAndMigrate, hasUserData: hasUserData, mergeData: mergeData, wipeLocal: wipeLocal, download: download,
    safety: { corrupt: corruptText, pre: function () { try { var t = localStorage.getItem(PRE_KEY); return t ? validateAndMigrate(JSON.parse(t)) : null; } catch (e) { return null; } }, clear: function (k) { try { localStorage.removeItem(k === 'corrupt' ? CORRUPT_KEY : PRE_KEY); } catch (e) { /* ignore */ } if (k === 'corrupt') corruptRaw = ''; } },
    /* every replacement first stores the current data in 'ya-os-prerestore' */
    reset: function (d) {
      d = validateAndMigrate(d) || seed();
      if (hasUserData(S)) { try { localStorage.setItem(PRE_KEY, JSON.stringify(S)); } catch (e) { /* storage full: the replacement still goes ahead */ } }
      locked = false; lockWarned = false; OS.S = S = d; P = S.pomo; OS.u.S = S; saveNow(true);
    }
  };
  Object.defineProperty(OS.u, 'S', { get: function () { return S; }, set: function () { }, configurable: true });
  Object.defineProperty(OS, 'S', { get: function () { return S; }, set: function () { }, configurable: true });

  /* ---------- installable app: service worker, update notice, offline fonts ---------- */
  function showUpdate() {
    if (document.getElementById('updbar')) return;
    document.body.append(h('button', { id: 'updbar', class: 'updbar', type: 'button', onclick: function () {
      saveNow(); var w = OS.swReg && OS.swReg.waiting;
      if (w) w.postMessage({ type: 'SKIP_WAITING' }); else location.reload();
    } }, 'يوجد تحديث جديد — اضغط للتحديث'));
  }
  function assetVer(html) { var m = /os-core\.js\?v=([0-9A-Za-z._-]+)/.exec(html || ''); return m ? m[1] : ''; }
  function checkNewDeploy() {
    var el = document.querySelector('script[src^="os-core.js"]'), cur = el ? assetVer(el.getAttribute('src')) : '';
    if (!cur || navigator.onLine === false) return;
    fetch('os.html', { cache: 'no-store' }).then(function (r) { return r.ok ? r.text() : ''; }).then(function (t) { var v = assetVer(t); if (v && v !== cur) showUpdate(); }).catch(function () { /* offline */ });
  }
  function registerSW() {
    if (!('serviceWorker' in navigator) || !(location.protocol === 'https:' || /^(localhost|127\.0\.0\.1)$/.test(location.hostname))) return;
    /* earlier versions registered a worker on the main site's root: remove that, so it can never touch the public pages */
    try { navigator.serviceWorker.getRegistrations().then(function (rs) { rs.forEach(function (r) { try { var sp = new URL(r.scope).pathname; if (sp === '/' || sp === '/os.html') r.unregister();   /* old registrations from when the app lived in the main site */ } catch (e) { /* ignore */ } }); }); } catch (e) { /* ignore */ }
    var hadCtl = !!navigator.serviceWorker.controller, reloading = false;
    navigator.serviceWorker.addEventListener('controllerchange', function () { if (!hadCtl || reloading) { hadCtl = true; return; } reloading = true; location.reload(); });
    navigator.serviceWorker.register('sw.js', { scope: './os.html' }).then(function (reg) {
      OS.swReg = reg;
      if (reg.waiting && navigator.serviceWorker.controller) showUpdate();
      reg.addEventListener('updatefound', function () { var w = reg.installing; if (w) w.addEventListener('statechange', function () { if (w.state === 'installed' && navigator.serviceWorker.controller) showUpdate(); }); });
      function check() { reg.update().catch(function () { /* offline */ }); checkNewDeploy(); }
      document.addEventListener('visibilitychange', function () { if (!document.hidden) check(); });
      setInterval(check, 30 * 60000); setTimeout(checkNewDeploy, 5000);
    }).catch(function () { /* the app works without it */ });
  }
  var fontNoted = false;
  function fontCheck() {
    try { if (!document.fonts || !document.fonts.load) return; document.fonts.load('1em Cairo', 'ع').then(function (f) { if (!f.length && !fontNoted && navigator.onLine === false) { fontNoted = true; toast('لم تُحمَّل خطوط الموقع (لا اتصال). نعرض خطوط جهازك مؤقتاً ولا يتأثر شيء.'); } }).catch(function () { /* ignore */ }); } catch (e) { /* ignore */ }
  }

  /* ---------- boot ---------- */
  var booted = false;
  function boot() {
    /* the page scripts are deferred: wait until every one of them has run, even if one is slow to download */
    if (booted) return;
    if (!OS.views || !OS.views.today || !OS.views.assistant || !OS.ins) { setTimeout(boot, 25); return; }
    booted = true;
    applyTheme(); paintBrand(); snapshot(); lastDay = today(); writeHb();
    var nav = $('#nav');
    if (/^نَ?سَ?ق$/.test(S.settings.name || '')) { S.settings.name = 'دفتري'; save(); paintBrand(); }   /* the old default name */
    var gs = gstate();
    nav.append(navLink('today'));
    GROUPS.forEach(function (g) {
      var d = h('details', { class: 'ngrp', 'data-g': g.id }, h('summary', { text: g.t }), h('div', { class: 'ngrp-b' }));
      g.v.forEach(function (id) { d.lastChild.append(navLink(id)); });
      if (gs[g.id]) d.open = true;
      d.addEventListener('toggle', function () { var st = gstate(); st[g.id] = d.open; try { localStorage.setItem(GKEY, JSON.stringify(st)); } catch (e) { /* ignore */ } });
      nav.append(d);
    });
    document.body.append(h('div', { id: 'scrim', class: 'scrim', hidden: true, onclick: function () { setNav(false); } }));
    $('#side').addEventListener('click', function (e) { if (e.target.closest('a[href^="#"]')) setNav(false); });   /* also when it is the page you are already on */
    var cur = $('#nav a[data-v="' + current + '"]'), cg = cur && cur.closest('details'); if (cg) cg.open = true;
    $('#add').addEventListener('click', function () { quickAdd(); });
    $('#fab').addEventListener('click', function () { quickAdd(); });
    $('#menu').addEventListener('click', function () { setNav(!$('#side').classList.contains('open')); });
    $('#pomo-pill').addEventListener('click', function () { OS.go('pomodoro'); });
    $('#yearchip').addEventListener('click', function () { OS.go('today'); });
    OS.focusMode = function (on) { document.body.classList.toggle('focus', on); };
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      if ($('#side').classList.contains('open') && !document.querySelector('dialog[open]')) { setNav(false); var m = $('#menu'); if (m) m.focus(); return; }
      if (document.body.classList.contains('focus')) OS.focusMode(false);
    });
    $('#theme').addEventListener('click', function () {
      var t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
      document.documentElement.dataset.theme = t; try { localStorage.setItem('theme', t); } catch (e) { /* ignore */ }
      applyTheme();
    });
    $('#q').addEventListener('input', function (e) { search(e.target.value); });
    document.addEventListener('click', function (e) { if (!e.target.closest('.search-wrap')) $('#results').hidden = true; });
    document.addEventListener('keydown', function (e) {
      if (e.isComposing || e.defaultPrevented) return;
      var t = e.target, typing = !!t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName || '') || t.isContentEditable);
      var mod = e.ctrlKey || e.metaKey;
      if (mod && e.code === 'KeyK') { e.preventDefault(); quickAdd(); return; }
      if (typing || mod || e.altKey) return;
      if (e.code === 'Slash' && !e.shiftKey) { e.preventDefault(); $('#q').focus(); }
      else if (e.code === 'KeyN' && !document.querySelector('dialog[open]')) { e.preventDefault(); quickAdd(); }
    });
    window.addEventListener('hashchange', route);
    if (memoryOnly) toast('المتصفح يمنع التخزين المحلي. ستضيع البيانات عند الإغلاق، فصدّر نسخة احتياطية.');
    route();
    OS.emit('tick');
    if (OS.loadNote) toast(OS.loadNote);
    if (locked) showRecovery();
    registerSW(); setTimeout(askPersist, 4000); setTimeout(fontCheck, 3000);
    window.addEventListener('offline', function () { setTimeout(fontCheck, 500); });
  }
  if (document.readyState === 'complete') setTimeout(boot, 0);
  else document.addEventListener('DOMContentLoaded', function () { setTimeout(boot, 0); });
})();
