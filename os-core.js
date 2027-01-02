/* os-core.js: state, helpers, UI primitives, pomodoro engine, shell + router for the private دفتري page */
(function () {
  'use strict';
  var OS = window.OS = window.OS || {}; OS.views = {}; OS.listeners = {};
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
  var DAYS = OS.i18n.DAYS, DAYS_S = OS.i18n.DAYS_S, MONTHS = OS.i18n.MONTHS, fnum = OS.i18n.num;   /* localised by Intl (os-i18n.js) */
  function p2(n) { return (n < 10 ? '0' : '') + n; }
  function ymd(d) { return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); }
  function parse(s) { var a = s.split('-'); return new Date(+a[0], +a[1] - 1, +a[2]); }
  function today() { return ymd(new Date()); }
  function addDays(s, n) { var d = parse(s); d.setDate(d.getDate() + n); return ymd(d); }
  /* default first day of the week for new data: Saturday for Arabic, Sunday for English, Monday elsewhere (changeable in Settings) */
  var DEF_WS = OS.i18n.lang === 'ar' ? 6 : OS.i18n.lang === 'en' ? 0 : 1;
  function wsDay() { var v = (typeof S === 'object' && S && S.settings) ? S.settings.weekStart : DEF_WS; return v == null ? DEF_WS : +v; }
  function weekStart(s) { var d = parse(s); d.setDate(d.getDate() - ((d.getDay() - wsDay() + 7) % 7)); return ymd(d); }
  function weekOrder() { var o = [], w = wsDay(); for (var i = 0; i < 7; i++) o.push((w + i) % 7); return o; }
  function dayIdx(dow) { return (dow - wsDay() + 7) % 7; }
  function nice(s) { return OS.i18n.date(parse(s), { weekday: 'long', day: 'numeric', month: 'long' }); }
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
    if (m < 60) return _t('c.0021',{m:m});
    var hh = Math.floor(m / 60), mm = m % 60;
    return _t('c.0024',{hh:hh, v:mm ? ' ' + _t('c.0023',{mm:mm}) : ''});
  }
  function hours(m) { return (Math.round((m || 0) / 6) / 10).toString(); }

  /* ---------- state ---------- */
  var AREA_COLORS = ['#5B8DEF', '#E36A8A', '#2DB88A', '#F2A93B', '#14B8A6', '#38BDF8', '#F0735A', '#84CC16', '#C08A5A', '#7C8CA0'];
  function seed() {
    var areas = [[_t('c.0025'), 1], [_t('c.0026'), 0], [_t('c.0027'), 2], [_t('c.0028'), 6], [_t('c.0029'), 7], [_t('c.0030'), 3], [_t('c.0031'), 5], [_t('c.0032'), 4]];
    var ar = areas.map(function (a, i) { return { id: 'a' + i, name: a[0], color: AREA_COLORS[a[1]], score: 5 }; });
    return {
      v: SCHEMA_V, areas: ar, projects: [], tasks: [], habits: [], skills: [], sessions: [], notes: [], pages: [], books: [], lists: [], wheelHistory: [], goals: [], events: [], reviews: {}, monthReviews: {}, mood: {}, focus: {}, scratch: {},
      purpose: { mission: '', values: [] }, profile: { name: '', avatar: '' },
      quotes: [_t('c.0033'), _t('c.0034'), _t('c.0035'), _t('c.0036'), _t('c.0037'), _t('c.0038'), _t('c.0039'), _t('c.0040'), _t('c.0041'), _t('c.0042')],
      pomo: { mode: 'work', running: false, endsAt: 0, left: 25 * 60, plan: 25 * 60, acc: 0, startAt: 0, skillId: '', taskId: '', label: '', cycle: 0, lost: 0, endedAt: 0 },
      settings: { name: '', work: 25, short: 5, long: 15, longEvery: 4, autoBreak: false, autoFocus: false, sound: true, vol: 70, dailyGoal: 120, weeklyGoal: 600, bookGoal: 12, weekStart: DEF_WS, accent: '', lastBackup: 0, rmOn: true, rmTask: 15, rmEvent: 30, rmHabit: '', rmDaily: '', rmEvening: '',
        columns: [['todo', _t('c.0044')], ['doing', _t('c.0045')], ['done', _t('c.0046')]] },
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
  function vday(x) { return typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x) && !isNaN(parse(x).getTime()) && ymd(parse(x)) === x ? x : ''; }
  var ARR_KEYS = ['areas', 'projects', 'tasks', 'habits', 'skills', 'sessions', 'notes', 'pages', 'books', 'lists', 'wheelHistory', 'goals', 'events', 'quotes'];
  var OBJ_KEYS = ['reviews', 'monthReviews', 'mood', 'focus', 'scratch', 'purpose', 'profile'];
  var MIGRATIONS = {
    /* v1 -> v2: the old single "autoStart" option became autoBreak + autoFocus */
    1: function (d) { var st = d.settings; if (isObj(st) && st.autoBreak === undefined && st.autoStart) { st.autoBreak = true; st.autoFocus = true; } }
  };
  var FIX = {
    areas: function (x) { x.name = str(x.name) || _t('c.0047'); x.color = typeof x.color === 'string' && /^#[0-9a-f]{3,8}$/i.test(x.color) ? x.color : AREA_COLORS[9]; x.score = num(x.score, 5, 0, 10); return x; },
    projects: function (x) { x.name = str(x.name) || _t('c.0048'); x.desc = str(x.desc); x.areaId = str(x.areaId); x.color = str(x.color);
      x.icon = str(x.icon).slice(0, 8); x.status = ['active', 'paused', 'done'].indexOf(x.status) > -1 ? x.status : 'active'; x.due = vday(x.due); x.remind = num(x.remind, -1, -2, 43200); x.view = ['list', 'board', 'week'].indexOf(x.view) > -1 ? x.view : 'list'; x.surface = ['next', 'all', 'none'].indexOf(x.surface) > -1 ? x.surface : 'next'; x.path = !!x.path; x.at = num(x.at, 0, 0);
      x.notes = (Array.isArray(x.notes) ? x.notes : []).filter(function (i) { return i && typeof i === 'object'; }).slice(0, 300).map(function (i) { return { id: str(i.id) || uid(), title: str(i.title).slice(0, 200), text: str(i.text).slice(0, 50000), at: num(i.at, Date.now(), 0), pin: !!i.pin, color: str(i.color).slice(0, 9) }; });
      x.log = (Array.isArray(x.log) ? x.log : []).filter(function (i) { return i && typeof i === 'object'; }).slice(-1000).map(function (i) { return { id: str(i.id) || uid(), at: num(i.at, Date.now(), 0), text: str(i.text).slice(0, 5000), tone: ['good', 'risk', 'block'].indexOf(i.tone) > -1 ? i.tone : '' }; });
      x.links = (Array.isArray(x.links) ? x.links : []).filter(function (i) { return i && typeof i === 'object' && /^https?:\/\//i.test(str(i.url)); }).slice(0, 200).map(function (i) { return { id: str(i.id) || uid(), title: str(i.title).slice(0, 200), url: str(i.url).slice(0, 2000) }; });
      x.items = (Array.isArray(x.items) ? x.items : []).filter(function (i) { return i && typeof i === 'object'; }).slice(0, 500).map(function (i) { return { id: str(i.id) || uid(), type: ['phase', 'h', 'p', 'callout', 'hr'].indexOf(i.type) > -1 ? i.type : 'p', text: str(i.text).slice(0, 20000), open: i.open !== false }; });
      return x; },
    skills: function (x) { x.name = str(x.name) || _t('c.0049'); x.areaId = str(x.areaId); x.target = num(x.target, 0, 0); x.level = num(x.level, 0, 0); return x; },
    tasks: function (x) {
      x.title = str(x.title) || _t('c.0050'); x.date = vday(x.date); x.time = str(x.time); x.repeat = str(x.repeat, 'none') || 'none'; x.status = str(x.status, 'todo') || 'todo';
      x.prio = num(x.prio, 0, 0, 2); x.remind = num(x.remind, -1, -2, 43200); x.est = num(x.est, 0, 0); x.areaId = str(x.areaId); x.projectId = str(x.projectId); x.phaseId = str(x.phaseId); x.parentId = str(x.parentId); x.notes = str(x.notes); x.doneAt = num(x.doneAt, 0, 0); x.pin = !!x.pin;
      if (x.doneDates !== undefined) x.doneDates = Array.isArray(x.doneDates) ? x.doneDates.filter(function (v) { return typeof v === 'string'; }) : [];
      return x;
    },
    habits: function (x) { x.name = str(x.name) || _t('c.0051'); x.remindAt = /^\d{2}:\d{2}$/.test(str(x.remindAt)) ? x.remindAt : ''; x.areaId = str(x.areaId); x.target = num(x.target, 7, 1, 7); x.when = ['any', 'morning', 'afternoon', 'evening'].indexOf(x.when) > -1 ? x.when : 'any'; if (!isObj(x.log)) x.log = {}; return x; },
    sessions: function (x) {
      x.date = vday(x.date); x.minutes = num(x.minutes, -1, 0, 1440); if (!x.date || x.minutes < 0) return null;
      x.skillId = str(x.skillId); x.taskId = str(x.taskId); x.note = str(x.note); x.src = str(x.src); x.at = num(x.at, 0, 0); return x;
    },
    notes: function (x) { x.kind = x.kind === 'dump' ? 'dump' : 'note'; x.text = str(x.text); x.title = str(x.title); x.at = num(x.at, 0, 0); x.seen = num(x.seen, 0, 0); return (x.text || x.title) ? x : null; },
    pages: function (x) {
      x.title = str(x.title).slice(0, 200); x.icon = str(x.icon).slice(0, 8); x.html = str(x.html).slice(0, 300000); x.pin = !!x.pin; x.at = num(x.at, Date.now(), 0); x.upd = num(x.upd, x.at, 0);
      x.topics = (Array.isArray(x.topics) ? x.topics : []).filter(function (t) { return typeof t === 'string' && t.trim(); }).map(function (t) { return t.trim().slice(0, 40); }).filter(function (t, i, a) { return a.indexOf(t) === i; }).slice(0, 8);
      return (x.title || x.html) ? x : null;
    },
    books: function (x) {
      var D = ['want', 'reading', 'done', 'paused', 'dropped'];
      x.title = str(x.title).trim().slice(0, 200); if (!x.title) return null;
      x.author = str(x.author).slice(0, 120); x.pages = Math.round(num(x.pages, 0, 0, 20000)); x.current = Math.round(num(x.current, 0, 0, 20000));
      x.status = D.indexOf(x.status) > -1 ? x.status : 'want'; x.format = ['paper', 'ebook', 'audio'].indexOf(x.format) > -1 ? x.format : 'paper';
      x.cover = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+\/=]+$/.test(str(x.cover)) && x.cover.length < 90000 ? x.cover : '';
      x.coverUrl = /^https:\/\/[^\s"'<>]{4,500}$/.test(str(x.coverUrl)) ? x.coverUrl : '';
      x.qo = Math.round(num(x.qo, 0, 0, 10000000));
      x.desc = str(x.desc).slice(0, 4000); x.rating = Math.round(num(x.rating, 0, 0, 5)); x.fav = !!x.fav;
      x.start = vday(x.start); x.target = vday(x.target); x.end = vday(x.end); x.added = num(x.added, Date.now(), 0); x.upd = num(x.upd, x.added, 0);
      x.genre = (Array.isArray(x.genre) ? x.genre : []).filter(function (t) { return typeof t === 'string' && t.trim(); }).map(function (t) { return t.trim().slice(0, 30); }).filter(function (t, i, a) { return a.indexOf(t) === i; }).slice(0, 8);
      x.notes = (Array.isArray(x.notes) ? x.notes : []).filter(function (i) { return i && typeof i === 'object' && str(i.text); }).slice(0, 300).map(function (i) { return { id: str(i.id) || uid(), at: num(i.at, Date.now(), 0), page: Math.round(num(i.page, 0, 0, 20000)), kind: i.kind === 'quote' ? 'quote' : 'note', text: str(i.text).slice(0, 2000) }; });
      x.log = (Array.isArray(x.log) ? x.log : []).filter(function (i) { return i && typeof i === 'object' && vday(i.d); }).slice(-1500).map(function (i) { return { d: i.d, pages: Math.round(num(i.pages, 0, 0, 20000)), to: Math.round(num(i.to, 0, 0, 20000)) }; });
      return x;
    },
    lists: function (x) {
      x.name = str(x.name) || _t('c.0052');
      x.items = (Array.isArray(x.items) ? x.items : []).map(function (i) { return typeof i === 'string' ? { t: i, done: false } : (isObj(i) ? { t: str(i.t), done: !!i.done } : null); }).filter(Boolean);
      return x;
    },
    goals: function (x) {
      x.title = str(x.title) || _t('c.0053'); x.type = str(x.type, 'manual') || 'manual'; x.areaId = str(x.areaId); x.deadline = vday(x.deadline); x.progress = num(x.progress, 0, 0, 100);
      x.targetHours = num(x.targetHours, 50, 0); x.skillId = str(x.skillId); x.projectId = str(x.projectId);
      x.ms = (Array.isArray(x.ms) ? x.ms : []).filter(function (i) { return i && typeof i === 'object' && str(i.t); }).slice(0, 100).map(function (i) { return { id: str(i.id) || uid(), t: str(i.t).slice(0, 120), done: !!i.done }; });
      return x;
    },
    events: function (x) { x.title = str(x.title) || _t('c.0054'); x.time = /^\d{2}:\d{2}$/.test(str(x.time)) ? x.time : ''; x.remind = num(x.remind, -1, -2, 43200); x.date = vday(x.date); return x.date ? x : null; }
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
      Object.keys(d.scratch).forEach(function (key) { if (typeof d.scratch[key] === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(key)) d.scratch[key] = d.scratch[key].slice(0, 20000); else { delete d.scratch[key]; rep.dropped++; } });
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
    return !!(s && (s.tasks.length || s.sessions.length || s.notes.length || (s.pages || []).length || s.habits.length || s.goals.length || s.projects.length || s.events.length || s.lists.length || Object.keys(s.mood).length || Object.keys(s.reviews).length));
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
    if (rep.fixed || rep.dropped) { quarantine(raw); OS.loadNote = _t('c.0058',{fixed:rep.fixed, dropped:rep.dropped}); }
    return d;
  }
  function download(name, text, type) {
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: type || 'application/json' })); a.download = name;
    document.body.append(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
  }
  /* instant local export (nothing leaves the device): the whole data as JSON, or a readable Markdown file */
  function toMarkdown(o) {
    o = o || {};
    var L = [], d = S, td = today(), nm = appName();
    function esc(x) { return String(x == null ? '' : x).replace(/\r?\n/g, ' ').trim(); }
    L.push('# ' + nm, '', '> ' + _t('exp.date', { date: td }), '');
    var open = d.tasks.filter(function (t) { return t.status !== 'done'; }), done = d.tasks.filter(function (t) { return t.status === 'done'; });
    L.push('## ' + _t('exp.tasks') + ' (' + open.length + ')', '');
    open.forEach(function (t) { L.push('- [ ] ' + esc(t.title) + (t.date ? ' (' + t.date + ')' : '')); });
    if (o.done !== false) { L.push('', '## ' + _t('exp.done') + ' (' + done.length + ')', ''); done.slice(0, 500).forEach(function (t) { L.push('- [x] ' + esc(t.title)); }); }
    L.push('', '## ' + _t('exp.projects'), '');
    d.projects.forEach(function (p) { L.push('- ' + esc(p.name)); });
    L.push('', '## ' + _t('exp.habits'), '');
    d.habits.forEach(function (x) { L.push('- ' + esc(x.name) + ' (' + Object.keys(x.log || {}).length + ')'); });
    L.push('', '## ' + _t('exp.study'), '');
    var by = {}; d.sessions.forEach(function (x) { by[x.date] = (by[x.date] || 0) + x.minutes; });
    Object.keys(by).sort().forEach(function (k) { L.push('- ' + k + ': ' + by[k] + ' ' + _t('exp.min')); });
    L.push('', '## ' + _t('exp.scratch'), '');
    Object.keys(d.scratch || {}).sort().forEach(function (k) { if (String(d.scratch[k]).trim()) L.push('### ' + k, '', d.scratch[k], ''); });
    if (o.notes !== false) { L.push('', '## ' + _t('exp.notes'), ''); d.notes.forEach(function (n) { L.push('- ' + (n.title ? '**' + esc(n.title) + '** ' : '') + esc(n.text)); }); }
    return L.join('\n') + '\n';
  }
  function exportData(kind, o) {
    if (kind === 'md' && OS.pro && !OS.pro.gate('export')) return;
    var st = S.settings;
    if (kind === 'md') download('life-os-' + today() + '.md', toMarkdown(o), 'text/markdown;charset=utf-8');
    else download('life-os-' + today() + '.json', JSON.stringify(S, null, 2), 'application/json');
    st.lastBackup = Date.now(); save(); toast(_t('exp.done2'));
  }
  OS.exportData = exportData;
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
    ['tasks', 'habits', 'sessions', 'notes', 'pages', 'books', 'lists', 'goals', 'events'].forEach(byId);
    inc.wheelHistory.forEach(function (w) { var k = canon(w); if (!out.wheelHistory.some(function (x) { return canon(x) === k; })) { out.wheelHistory.push(w); count('wheelHistory'); } });
    inc.quotes.forEach(function (q) { if (out.quotes.indexOf(q) < 0) { out.quotes.push(q); count('quotes'); } });
    ['reviews', 'monthReviews', 'mood', 'focus', 'scratch'].forEach(function (c) { Object.keys(inc[c]).forEach(function (k) { if (!out[c][k]) { out[c][k] = inc[c][k]; count(c); } }); });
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
    if (!fullWarned) { fullWarned = true; toast(_t('c.0059')); }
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
      if (locked) { if (!lockWarned) { lockWarned = true; toast(_t('c.0060')); } return; }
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
  function snapshot(force) {
    if (locked) return false;
    try {
      var key = SNAP + today();
      trimSnaps();
      if (!force && localStorage.getItem(key)) return false;
      var av = S.profile && S.profile.avatar; if (av) S.profile.avatar = '';
      var json; try { json = JSON.stringify(S); } finally { if (av) S.profile.avatar = av; }
      if (json.length > 2.5e6 || (!S.tasks.length && !S.sessions.length && !S.notes.length)) return false;
      localStorage.setItem(key, json);   /* if the store is full, skip: never fight the real data for space */
      trimSnaps(); return true;
    } catch (e) { /* storage full: skip silently */ }
    return false;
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
  /* Project tasks and the day views: a project shows only its next step (the nearest in time), the steps you pinned, or everything, as you choose */
  function nextMap() {
    var best = {}, idx = {}, ids = {}, cur = {};
    S.tasks.forEach(function (t, i) { ids[t.id] = 1; idx[t.id] = i; });
    S.projects.forEach(function (p) { if (p.path) cur[p.id] = curPhaseOf(p); });
    S.tasks.forEach(function (t) {
      if (!t.projectId || t.status === 'done' || isRep(t) || (t.parentId && ids[t.parentId])) return;
      if (cur[t.projectId] && t.phaseId && t.phaseId !== cur[t.projectId] && (S.projects.filter(function (p) { return p.id === t.projectId; })[0].items || []).some(function (i) { return i.id === t.phaseId; })) return;
      var b = best[t.projectId];
      if (!b || cmpNext(t, b, idx) < 0) best[t.projectId] = t;
    });
    return best;
  }
  /* path mode: only the first stage that still has open steps is "current" */
  function curPhaseOf(p) {
    var phs = (p.items || []).filter(function (i) { return i.type === 'phase'; });
    for (var i = 0; i < phs.length; i++) if (S.tasks.some(function (t) { return t.projectId === p.id && t.phaseId === phs[i].id && !t.parentId && t.status !== 'done'; })) return phs[i].id;
    return '';
  }
  function cmpNext(a, b, idx) { return (a.date || '9999').localeCompare(b.date || '9999') || (b.prio || 0) - (a.prio || 0) || idx[a.id] - idx[b.id]; }
  function nextOf(pid) { return nextMap()[pid] || null; }
  function surfacedWith(t, nm, pm) {
    if (!t.projectId || t.status === 'done' && !isRep(t)) return true;
    var p = pm[t.projectId]; if (!p) return true;
    if (t.pin) return true;
    var m = p.surface || 'next';
    if (m === 'all') return true;
    if (p.status && p.status !== 'active') return false;
    if (m === 'none') return false;
    if (isRep(t)) return true;
    return nm[t.projectId] === t;
  }
  function surfaced(t) { var pm = {}; S.projects.forEach(function (p) { pm[p.id] = p; }); return surfacedWith(t, nextMap(), pm); }
  function togglePin(t) { t.pin = !t.pin; save(); }
  function filt(list) {
    if (!S.projects.length) return list;
    var pm = {}, nm = nextMap(); S.projects.forEach(function (p) { pm[p.id] = p; });
    return list.filter(function (t) { return surfacedWith(t, nm, pm); });
  }
  function tasksOnAll(ds) { return S.tasks.filter(function (t) { return occurs(t, ds); }).sort(byTime); }
  function tasksOn(ds) { return filt(tasksOnAll(ds)); }
  function byTime(a, b) { return (a.time || '99:99').localeCompare(b.time || '99:99') || (b.prio || 0) - (a.prio || 0); }
  function overdue() {
    var td = today();
    return filt(S.tasks.filter(function (t) { return !isRep(t) && t.date && t.date < td && t.status !== 'done'; })).sort(function (a, b) { return a.date.localeCompare(b.date); });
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
  /* The message lives in the browser's top layer (popover), so it shows ABOVE open dialogs instead of behind their backdrop.
     It stays long enough to be read (about 60 ms per character, 4 to 10 seconds) and closes on a click. */
  function toast(msg) {
    var t = $('#toast'); if (!t) return;
    msg = String(msg == null ? '' : msg); if (!msg) return;
    t.textContent = msg; t.hidden = false;
    try { if (t.showPopover) { if (t.matches(':popover-open')) t.hidePopover(); t.showPopover(); } } catch (e) { /* older browsers: the fixed position still works outside dialogs */ }
    clearTimeout(toast.t);
    toast.t = setTimeout(hideToast, Math.max(4000, Math.min(10000, 2200 + msg.length * 60)));
  }
  function hideToast() { var t = $('#toast'); if (!t) return; try { if (t.hidePopover && t.matches(':popover-open')) t.hidePopover(); } catch (e) { /* ignore */ } t.hidden = true; }
  document.addEventListener('click', function (e) { var t = e.target; if (t && t.id === 'toast') { clearTimeout(toast.t); hideToast(); } });
  function modal(title, body, buttons, opts) {
    var dlg = h('dialog', { class: 'dlg' + (opts && opts.wide ? ' wide' : '') });
    var close = function () { dlg.close(); };
    var head = h('div', { class: 'dlg-head' }, h('h2', { text: title }), h('button', { class: 'ic', type: 'button', 'aria-label': _t('c.0061'), onclick: close }, '✕'));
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
    modal(_t('c.0062'), h('p', { text: msg }), [{ label: _t('c.0063'), cls: 'ghost', fn: function () { } }, { label: _t('c.0064'), cls: 'danger', fn: ok }]);
  }
  /* fields: [{k,label,type,options,placeholder,full}] ; obj holds initial values */
  function dfmt(s) { return s ? OS.i18n.date(parse(s), { day: 'numeric', month: 'long', year: 'numeric' }) : ''; }
  /* ---------- calendar date picker (the browser's own date box follows the browser language, not the app's) ---------- */
  function datePick(init, ph0, onChange) {
    var val = init || '', vy, vm, isOpen = false;
    function setView(s) { var d = s ? parse(s) : new Date(); vy = d.getFullYear(); vm = d.getMonth(); }
    setView(val);
    var tg = h('button', { type: 'button', class: 'dp-btn', 'aria-haspopup': 'true', 'aria-expanded': 'false' });
    var panel = h('div', { class: 'dp-panel', hidden: true, role: 'group' });
    var wrap = h('div', { class: 'dp' }, tg, panel);
    function label() { tg.replaceChildren(h('span', { text: val ? dfmt(val) : (ph0 || _t('lib.date.pick')) }), h('i', { 'aria-hidden': 'true', text: '▾' })); tg.classList.toggle('empty', !val); }
    function set(s, close) { var ch = s !== val; val = s; label(); if (s) setView(s); if (close) toggle(false); else draw(); if (ch && onChange) onChange(val); }
    function toggle(v) { isOpen = v == null ? !isOpen : v; panel.hidden = !isOpen; tg.setAttribute('aria-expanded', isOpen ? 'true' : 'false'); if (isOpen) { setView(val); draw(); } }
    function draw() {
      panel.replaceChildren();
      var ws = +(S.settings.weekStart || 0), cy = new Date().getFullYear();
      var ms = h('select', { 'aria-label': _t('lib.date.month') }), ys = h('select', { 'aria-label': _t('lib.date.year') });
      for (var i = 0; i < 12; i++) { var o = h('option', { value: i, text: OS.i18n.date(new Date(2024, i, 1), { month: 'long' }) }); if (i === vm) o.selected = true; ms.append(o); }
      for (var y = cy - 80; y <= cy + 10; y++) { var o2 = h('option', { value: y, text: fnum(y) }); if (y === vy) o2.selected = true; ys.append(o2); }
      if (vy < cy - 80 || vy > cy + 10) { var o3 = h('option', { value: vy, text: fnum(vy) }); o3.selected = true; ys.append(o3); }
      ms.addEventListener('change', function () { vm = +ms.value; draw(); }); ys.addEventListener('change', function () { vy = +ys.value; draw(); });
      function step(dm) { vm += dm; if (vm < 0) { vm = 11; vy--; } if (vm > 11) { vm = 0; vy++; } draw(); }
      panel.append(h('div', { class: 'dp-head' }, h('button', { type: 'button', class: 'dp-nav', 'aria-label': _t('lib.date.prev'), onclick: function () { step(-1); } }, h('span', { 'aria-hidden': 'true', text: '‹' })), ms, ys, h('button', { type: 'button', class: 'dp-nav', 'aria-label': _t('lib.date.next'), onclick: function () { step(1); } }, h('span', { 'aria-hidden': 'true', text: '›' }))));
      var g = h('div', { class: 'dp-grid', role: 'grid' });
      for (var k = 0; k < 7; k++) g.append(h('small', { class: 'dp-wd', text: OS.i18n.date(new Date(2024, 0, 7 + (ws + k) % 7), { weekday: 'short' }) }));
      var first = new Date(vy, vm, 1), off = (first.getDay() - ws + 7) % 7, dim = new Date(vy, vm + 1, 0).getDate(), t0 = today();
      for (var e = 0; e < off; e++) g.append(h('span'));
      for (var d = 1; d <= dim; d++) (function (dd) {
        var s = vy + '-' + p2(vm + 1) + '-' + p2(dd);
        g.append(h('button', { type: 'button', class: 'dp-day' + (s === val ? ' sel' : '') + (s === t0 ? ' today' : ''), 'aria-pressed': s === val ? 'true' : 'false', 'aria-label': dfmt(s), text: fnum(dd), onclick: function () { set(s, true); } }));
      })(d);
      panel.append(g, h('div', { class: 'dp-foot' }, h('button', { type: 'button', class: 'btn ghost', onclick: function () { set(today(), true); } }, _t('lib.date.today')), h('button', { type: 'button', class: 'btn ghost', onclick: function () { set('', true); } }, _t('lib.date.clear'))));
    }
    tg.addEventListener('click', function () { toggle(); });
    wrap.addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && isOpen) { ev.stopPropagation(); ev.preventDefault(); toggle(false); tg.focus(); } });
    Object.defineProperty(wrap, 'value', { get: function () { return val; } });
    label(); return wrap;
  }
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
      } else if (f.type === 'date') {
        el = datePick(val, f.placeholder);
      } else if (f.type === 'color') {
        el = h('input', { type: 'color' });
      } else if (f.type === 'check') {
        el = h('input', { type: 'checkbox' });
      } else {
        el = h('input', { type: f.type || 'text', dir: f.type === 'text' || !f.type ? 'auto' : 'ltr', placeholder: f.placeholder || '', min: f.min, max: f.max, step: f.step });
      }
      if (f.type === 'check') el.checked = !!val; else if (f.type !== 'date') el.value = val;
      inputs[f.k] = el;
      grid.append(h(f.type === 'date' ? 'div' : 'label', { class: 'field' + (f.full ? ' full' : '') + (f.type === 'check' ? ' chk' : '') }, h('span', { text: f.label }), el));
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
    var btns = [{ label: _t('c.0065'), cls: 'primary', fn: function () { submit(); return false; } }];
    if (onDelete) btns.unshift({ label: _t('c.0066'), cls: 'danger', fn: function () { confirmBox(_t('c.0067'), function () { onDelete(); dlg.close(); render(); }); return false; } });
    var dlg = modal(title, form, btns);
    return dlg;
  }

  /* ---------- events between modules ---------- */
  OS.on = function (ev, fn) { (OS.listeners[ev] = OS.listeners[ev] || []).push(fn); };
  OS.emit = function (ev) { (OS.listeners[ev] || []).forEach(function (f) { f(); }); };

  /* ---------- pomodoro engine ---------- */
  var P = S.pomo;
  function appName() { return _t('app.name'); }   /* the app name is fixed: it cannot be changed from Settings or by imported data */
  /* the name shown outside the app (tab title, notifications): Daftari, or the name the user typed */
  function outName() { return 'Daftari'; }
  OS.appName = appName; OS.outName = outName; OS.parseQuick = parseQuick; OS.notifyTo = notifyTo; OS.quickHint = quickHint;
  function paintBrand() { var b = $('.brand b'); if (b) b.textContent = appName(); }
  OS.paintBrand = paintBrand;
  var MODE_NAME = { work: _t('c.0068'), short: _t('c.0069'), long: _t('c.0070'), free: _t('c.0071') };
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
      if (el < 1) { toast(_t('c.0072')); return; }
      logSession(el, 'timer'); toast(_t('c.0074',{fmtMin:fmtMin(el)})); pomoSet('free'); OS.emit('data'); return;
    }
    if (P.mode !== 'work') { pomoSet('work'); return; }
    var elapsed = (planSecs() - pomoLeft() - (P.lost || 0)) / 60;
    if (elapsed < 1) { toast(_t('c.0072')); return; }
    logSession(elapsed, 'pomodoro');
    toast(_t('c.0074',{fmtMin:fmtMin(elapsed)}));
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
  function notify(body) { notifyTo(outName(), body, 'daftari-pomo'); }
  function notifyTo(title, body, tag) {
    try {
      if (!window.Notification || Notification.permission !== 'granted') return;
      var sw = navigator.serviceWorker;
      if (sw && sw.controller) { sw.controller.postMessage({ type: 'notify', title: title, body: body, tag: tag, lang: OS.i18n.lang, dir: OS.i18n.dir }); return; }
      if (OS.swReg && OS.swReg.showNotification) { OS.swReg.showNotification(title, { body: body, tag: tag, lang: OS.i18n.lang, dir: OS.i18n.dir, icon: 'icon-192.png' }); return; }
      new Notification(title, { body: body });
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
    if (was === 'work') msg = mins >= 1 ? (stale || lost > 60 ? _t('c.0077',{mins:mins, ymd:ymd(new Date(endAt))}) : _t('c.0080',{mins:mins})) : _t('c.0081');
    else msg = _t('c.0082');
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
    var T = timeInfo(), chip = null, card = $('#yearcard');
    if (chip) chip.textContent = _t('c.0084',{week:T.week, pct:fnum(T.pct,0)});
    if (card) {
      card.textContent = '';
      card.append(h('div', { class: 'yc-t' }, h('b', { text: T.year }), h('span', { text: _t('c.0086',{week:T.week, weeks:T.weeks}) })),
        h('div', { class: 'bar' }, h('i', { style: { width: T.pct.toFixed(1) + '%' } })),
        h('small', { text: _t('c.0090',{pct:fnum(T.pct,1), left:T.left}) }));
    }
  }
  OS.on('tick', function () {
    if (!paintYear.last || Date.now() - paintYear.last > 30000) { paintYear.last = Date.now(); paintYear(); }
    var left = pomoLeft();
    var pill = $('#pomo-pill');
    if (pill) {
      pill.textContent = (P.running ? '● ' : '') + clock(left);
      pill.classList.toggle('on', P.running);
      var pl = P.mode === 'free' ? 0 : planSecs(), pr = pl ? Math.max(0, Math.min(1, 1 - left / pl)) : 0;
      pill.style.setProperty('--p', (P.running || P.left < pl ? pr * 100 : 0).toFixed(1) + '%');
      var pt = P.taskId ? byId(S.tasks, P.taskId) : null; if (!pill.dataset.t0) pill.dataset.t0 = pill.title; pill.title = pt && P.running ? pt.title : pill.dataset.t0;
    }
    document.title = P.running ? clock(left) + ' · ' + MODE_NAME[P.mode] : outName();
  });
  /* start the work timer on one task: its minutes are logged (and added to the task) when the session ends */
  function pomoFocusTask(taskId) {
    var t = byId(S.tasks, taskId); if (!t) return;
    if (P.running && P.taskId !== taskId) { toast(_t('tm.busy')); OS.go('pomodoro'); return; }
    if (!P.running) { if (P.mode !== 'work') pomoSet('work'); P.taskId = taskId; P.label = t.title; if (t.skillId) P.skillId = t.skillId; pomoStart(); }
    toast(_t('tm.started', { title: t.title }));
  }
  OS.pomo = { focusTask: pomoFocusTask, start: pomoStart, pause: pomoPause, set: pomoSet, left: pomoLeft, finishEarly: pomoFinishEarly, clock: clock, MODE_NAME: MODE_NAME, secs: modeSecs, plan: planSecs, adjust: pomoAdjust, resync: pomoResync, beep: beep };

  /* ---------- accent colour (user-chosen) ---------- */
  var ACCENTS = [[_t('c.0091'), '#0E8F86', '#34DBC0'], [_t('c.0092'), '#2563EB', '#7FB0FF'], [_t('c.0093'), '#D9650B', '#FFB066'], [_t('c.0094'), '#D6336C', '#FF8FB5'], [_t('c.0095'), '#16A34A', '#6EE7A0'], [_t('c.0096'), '#DC2626', '#FF8A80']];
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
    ['today', _t('c.0097'), '◉'], ['calendar', _t('c.0098'), '▦'], ['tasks', _t('c.0099'), '☑'], ['projects', _t('c.0100'), '◧'], ['goals', _t('c.0101'), '◎'],
    ['habits', _t('c.0102'), '↻'], ['skills', _t('c.0103'), '✎'], ['pomodoro', _t('c.0104'), '◔'], ['wheel', _t('c.0105'), '✺'],
    ['assistant', _t('c.0107'), '✧'], ['notes', _t('c.0110'), '✦'], ['lists', _t('c.0111'), '☰'], ['pages', _t('nav.pages'), '¶'], ['library', _t('nav.library'), '❡'], ['widgets', _t('nav.widgets'), '▣'], ['stats', _t('c.0112'), '▤'], ['settings', _t('c.0113'), '⚙']
  ];
  /* sidebar groups: today on top, settings at the bottom, the rest folded into four groups */
  var GROUPS = [
    { id: 'plan', t: _t('c.0114'), v: ['calendar', 'tasks', 'projects', 'goals', 'widgets'] },
    { id: 'grow', t: _t('c.0115'), v: ['habits', 'skills', 'pomodoro'] },
    { id: 'mind', t: _t('c.0116'), v: ['pages', 'library', 'notes', 'lists', 'assistant'] },
    { id: 'rev', t: _t('c.0117'), v: ['wheel', 'stats'] }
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
    /* the old weekly review, monthly review and performance analysis now live inside Statistics */
    var AL = { review: 'week', month: 'month', analysis: 'overview' };
    if (AL[hs[0]] && OS.statsTab) { OS.statsTab(AL[hs[0]]); hs = ['stats']; try { history.replaceState(null, '', '#stats'); } catch (e) { /* ignore */ } }
    current = OS.views[hs[0]] ? hs[0] : 'today';
    arg = hs[1] || null;
    render();
    setNav(false);
  }
  function showRecovery() {
    var snaps = snapList(), kept = false; try { kept = !!localStorage.getItem(CORRUPT_KEY); } catch (e) { /* ignore */ }
    var body = h('div', null,
      h('p', { text: _t('c.0121',{v:kept ? _t('c.0119') : _t('c.0120')}) }),
      h('p', { class: 'muted', text: _t('c.0122') }));
    var dlg, foot = h('div', { class: 'dlg-foot' });
    foot.append(h('button', { class: 'btn', type: 'button', onclick: function () { download('life-os-corrupt-' + today() + '.txt', corruptText(), 'text/plain'); } }, _t('c.0123')));
    if (snaps.length) foot.append(h('button', { class: 'btn', type: 'button', onclick: function () { if (snapRestore(snaps[0].key)) location.reload(); else toast(_t('c.0124')); } }, _t('c.0126',{date:snaps[0].date})));
    foot.append(h('button', { class: 'btn primary', type: 'button', onclick: function () { confirmBox(_t('c.0127'), function () { OS.u.reset(seed()); location.reload(); }); } }, _t('c.0128')));
    body.append(foot);
    dlg = modal(_t('c.0129'), body, [], { noFocus: true });
  }
  function render() {
    var view = $('#view');
    var sy = window.scrollY;
    view.textContent = '';
    try { OS.views[current](view, arg); } catch (e) { view.append(h('p', { class: 'empty', text: _t('c.0131',{message:e.message}) })); }
    $('#side').querySelectorAll('a[data-v]').forEach(function (a) { a.classList.toggle('on', a.dataset.v === current); });
    var onl = $('#nav a.on'), og = onl && onl.closest('details'); if (og) og.open = true;
    var meta = NAV.filter(function (n) { return n[0] === current; })[0];
    $('#crumb').textContent = meta ? meta[1] : '';
    window.scrollTo(0, sy);
    OS.emit('rendered');
  }
  OS.render = render; OS.save = save; OS.go = function (v) { location.hash = '#' + v; };
  OS.on('data', function () { render(); });

  /* one finder for the top search box and the command palette: [kind, title, open, task] */
  function find(q) {
    q = String(q || '').trim().toLowerCase();
    var out = [];
    if (!q) return out;
    function m(s) { return s && s.toLowerCase().indexOf(q) > -1; }
    S.tasks.forEach(function (t) { if (m(t.title) || m(t.notes)) out.push([_t('c.0132'), t.title, function () { editTask(t); }, t]); });
    S.projects.forEach(function (p) { if (m(p.name)) out.push([_t('c.0048'), p.name, function () { OS.go('projects/' + p.id); }]); });
    S.notes.forEach(function (n) { if (m(n.text) || m(n.title)) out.push([n.kind === 'dump' ? _t('c.0133') : _t('c.0134'), (n.title || n.text).slice(0, 80), function () { OS.go('notes'); }]); });
    if (OS.pro && OS.pro.is()) (S.books || []).forEach(function (b) { if (m(b.title) || m(b.author)) out.push([_t('nav.library'), b.title, function () { OS.go('library/' + b.id); }]); });
    (S.pages || []).forEach(function (p) { if (m(p.title) || (OS.pageText && m(OS.pageText(p)))) out.push([_t('nav.pages'), p.title || _t('pg.untitled'), function () { OS.go('pages/' + p.id); }]); });
    S.skills.forEach(function (s) { if (m(s.name)) out.push([_t('c.0049'), s.name, function () { OS.go('skills'); }]); });
    S.habits.forEach(function (x) { if (m(x.name)) out.push([_t('c.0051'), x.name, function () { OS.go('habits'); }]); });
    S.lists.forEach(function (l) { if (m(l.name)) out.push([_t('c.0052'), l.name, function () { OS.go('lists'); }]); });
    return out;
  }
  OS.find = find;
  function search(q) {
    var box = $('#results'); box.textContent = '';
    if (!String(q).trim()) { box.hidden = true; return; }
    var out = find(q);
    if (!out.length) box.append(h('div', { class: 'res none', text: _t('c.0135') }));
    out.slice(0, 12).forEach(function (r) {
      box.append(h('button', { class: 'res', type: 'button', onclick: function () { box.hidden = true; $('#q').value = ''; r[2](); } }, h('em', { text: r[0] }), h('span', { text: r[1], dir: 'auto' })));
    });
    box.hidden = false;
  }

  /* quick capture: one line, Enter saves. A task goes to Today (or the open project, or the Inbox); an idea goes to the ideas inbox. */
  var capKind = 'task';
  /* quick add in plain words: "Call Sam tomorrow @17:30 !" -> title, date, time, priority (any of the six languages) */
  function qnorm(x) { return String(x).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f\u064B-\u065F\u0670]/g, '').replace(/[\u0625\u0623\u0622]/g, '\u0627').replace(/\u0649/g, '\u064A').replace(/\u0629/g, '\u0647'); }
  function qwords(key, extra) { return (String(_t(key)).split('|').concat(extra || [])).map(qnorm).filter(Boolean); }
  function parseQuick(text) {
    var out = { title: String(text || '').trim(), date: '', time: '', prio: 0, chips: [] };
    var toks = out.title.split(/\s+/), keep = [], td = today(), I = OS.i18n;
    var W0 = qwords('nl.today', ['today']), W1 = qwords('nl.tomorrow', ['tomorrow', 'tmrw']), wd = [];
    for (var i = 0; i < 7; i++) wd.push([qnorm(I.DAYS[i] || ''), qnorm(I.DAYS_S[i] || ''), ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'][i]]);
    var rest = toks.filter(function (x) { return !/^(!{1,2}|@\d{1,2}(:\d{2})?(am|pm)?)$/i.test(x); }).length;
    toks.forEach(function (tk) {
      var n = qnorm(tk.replace(/[.,;:!?\u060C\u061B]+$/, '')), m;
      if (/^!{1,2}$/.test(tk) && !out.prio) { out.prio = tk.length === 1 ? 1 : 2; return; }
      if ((m = /^@(\d{1,2})(?::(\d{2}))?(am|pm)?$/i.exec(tk)) && !out.time) {
        var hh = +m[1], mm = +(m[2] || 0), ap = (m[3] || '').toLowerCase();
        if (ap === 'pm' && hh < 12) hh += 12; if (ap === 'am' && hh === 12) hh = 0;
        if (hh < 24 && mm < 60) { out.time = (hh < 10 ? '0' : '') + hh + ':' + (mm < 10 ? '0' : '') + mm; return; }
      }
      if (!out.date && rest > 1) {
        if (W0.indexOf(n) > -1) { out.date = td; return; }
        if (W1.indexOf(n) > -1) { out.date = addDays(td, 1); return; }
        for (var d = 0; d < 7; d++) if (wd[d][0] === n || wd[d][1] === n || wd[d][2] === n) {
          var cur = new Date(td + 'T00:00:00').getDay(), diff = (d - cur + 7) % 7 || 7; out.date = addDays(td, diff); return;
        }
      }
      keep.push(tk);
    });
    if (keep.length) out.title = keep.join(' ');
    if (out.date) out.chips.push(out.date === td ? String(_t('nl.today')).split('|')[0] : out.date === addDays(td, 1) ? String(_t('nl.tomorrow')).split('|')[0] : nice(out.date));
    if (out.time) out.chips.push(out.time);
    if (out.prio) out.chips.push(out.prio === 2 ? _t('v.0002') : _t('v.0003'));
    return out;
  }
  /* shows what was understood while typing */
  function quickHint(input, el) {
    function up() { var p = parseQuick(String(input.value).split('\n')[0]); el.textContent = ''; p.chips.forEach(function (c) { el.append(h('span', { class: 'tag', text: c })); }); }
    input.addEventListener('input', up); up();
  }
  function capture(kind) {
    if (document.querySelector('dialog.cap[open]')) return;
    capKind = kind === 'dump' || kind === 'note' ? 'note' : 'task';   /* every capture starts as a task; Tab switches */
    var ta = h('textarea', { rows: 2, dir: 'auto', class: 'cap-in', placeholder: _t('cap.ph'), 'aria-label': _t('cap.title') });
    var seg = h('div', { class: 'seg' }), where = h('small', { class: 'muted cap-where' });
    function proj() { return current === 'projects' && arg ? S.projects.filter(function (p) { return p.id === arg; })[0] : null; }
    function target() {
      if (capKind === 'note') return { text: _t('cap.toNote') };
      var p = proj(); if (p) return { text: _t('cap.toProject', { name: p.name }), projectId: p.id, date: '' };
      if (current === 'today' || current === 'calendar') return { text: _t('cap.toToday'), date: today() };
      return { text: _t('cap.toInbox'), date: '' };
    }
    function draw() {
      seg.textContent = '';
      [['task', _t('cap.task')], ['note', _t('cap.note')]].forEach(function (k) { seg.append(h('button', { type: 'button', class: k[0] === capKind ? 'on' : '', onclick: function () { capKind = k[0]; draw(); ta.focus(); } }, k[1])); });
      where.textContent = target().text;
    }
    function flip() { capKind = capKind === 'task' ? 'note' : 'task'; draw(); }
    function save() {
      var v = ta.value.trim(); if (!v) { ta.focus(); return; }
      if (capKind === 'note') { S.notes.unshift({ id: uid(), kind: 'dump', text: v, at: Date.now() }); save_(); toast(_t('cap.savedNote')); }
      else { var t = target(), lines = v.split('\n'), q = parseQuick(lines[0]); addTask({ title: q.title.slice(0, 200), notes: lines.slice(1).join('\n').trim(), date: q.date || t.date, time: q.time, prio: q.prio, projectId: t.projectId }); toast(_t('cap.savedTask')); }
      dlg.close(); render();
    }
    function save_() { OS.save(); }
    ta.addEventListener('keydown', function (e) {
      if (e.isComposing) return;
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); save(); }
      else if (e.key === 'Tab' && !e.shiftKey) { e.preventDefault(); flip(); }
    });
    var chips = h('small', { class: 'cap-chips' });
    quickHint(ta, chips);
    var foot = h('div', { class: 'dlg-foot cap-foot' }, chips,
      h('span', { class: 'cap-btns' }, h('button', { class: 'btn', type: 'button', onclick: function () { dlg.close(); quickAdd(capKind === 'note' ? 'dump' : 'task'); } }, _t('cap.more')), h('button', { class: 'btn primary', type: 'button', onclick: save }, _t('cap.save'))));
    var dlg = modal(_t('cap.title'), h('div', { class: 'cap-box' }, seg, ta, where, foot), [], { noFocus: true });
    dlg.classList.add('cap'); draw(); setTimeout(function () { ta.focus(); }, 20);
  }

  /* quick add: one dialog with a type switch */
  function quickAdd(kind) {
    kind = kind || 'task';
    var types = [['task', _t('c.0132')], ['dump', _t('c.0133')], ['study', _t('c.0136')], ['habit', _t('c.0051')]];
    var holder = h('div');
    var tabs = h('div', { class: 'seg' });
    function draw(k) {
      kind = k; holder.textContent = ''; tabs.textContent = '';
      types.forEach(function (t) { tabs.append(h('button', { type: 'button', class: t[0] === k ? 'on' : '', onclick: function () { draw(t[0]); } }, t[1])); });
      if (k === 'task') holder.append(taskFields({ date: today() }, function (o) { addTask(o); dlg.close(); toast(_t('c.0137')); render(); }));
      if (k === 'dump') {
        var ta = h('textarea', { rows: 4, dir: 'auto', placeholder: _t('c.0138') });
        holder.append(ta, h('div', { class: 'dlg-foot' }, h('button', { class: 'btn primary', type: 'button', onclick: function () { if (!ta.value.trim()) return; S.notes.unshift({ id: uid(), kind: 'dump', text: ta.value.trim(), at: Date.now() }); save(); dlg.close(); toast(_t('c.0139')); render(); } }, _t('c.0065'))));
        setTimeout(function () { ta.focus(); }, 30);
      }
      if (k === 'study') holder.append(studyFields(function () { dlg.close(); render(); }));
      if (k === 'habit') {
        var nm = h('input', { type: 'text', dir: 'auto', placeholder: _t('c.0140') });
        holder.append(h('label', { class: 'field full' }, h('span', { text: _t('c.0141') }), nm), h('div', { class: 'dlg-foot' }, h('button', { class: 'btn primary', type: 'button', onclick: function () { if (!nm.value.trim()) return; S.habits.push({ id: uid(), name: nm.value.trim(), areaId: '', log: {} }); save(); dlg.close(); render(); } }, _t('c.0142'))));
      }
    }
    var dlg = modal(_t('c.0143'), h('div', null, tabs, holder), [], { noFocus: true });
    draw(kind);
  }

  /* shared form pieces used by several views */
  function areaOptions(blank) { return [['', blank || _t('c.0144')]].concat(S.areas.map(function (a) { return [a.id, a.name]; })); }
  function projectOptions() { return [['', _t('c.0145')]].concat(S.projects.map(function (p) { return [p.id, p.name]; })); }
  function skillOptions() { return [['', _t('c.0146')]].concat(S.skills.map(function (s) { return [s.id, s.name]; })); }
  /* when to remind: default, off, at the time, or some minutes before */
  function remindOptions() {
    var o = [['-1', _t('rm.default')], ['-2', _t('rm.off')], ['0', _t('rm.atTime')]];
    [5, 10, 15, 30, 60, 120, 1440].forEach(function (m) { o.push([String(m), _t('rm.before', { t: fmtLead(m) })]); });
    return o;
  }
  function fmtLead(m) { return m >= 1440 && m % 1440 === 0 ? _t('rm.days', { n: m / 1440 }) : fmtMin(m); }
  var TASK_FIELDS = function () {
    return [
      { k: 'title', label: _t('c.0147'), full: true },
      { k: 'date', label: _t('c.0148'), type: 'date' },
      { k: 'time', label: _t('c.0149'), type: 'time' },
      { k: 'remind', label: _t('rm.field'), type: 'select', options: remindOptions(), def: '-1' },
      { k: 'repeat', label: _t('c.0150'), type: 'select', options: [['none', _t('c.0151')], ['daily', _t('c.0152')], ['weekly', _t('c.0153')], ['monthly', _t('c.0154')]], def: 'none' },
      { k: 'prio', label: _t('c.0155'), type: 'select', options: [['0', _t('c.0156')], ['1', _t('c.0132')], ['2', _t('c.0157')]], def: '0' },
      { k: 'est', label: _t('c.0158'), type: 'number', def: 0 },
      { k: 'areaId', label: _t('c.0159'), type: 'select', options: areaOptions() },
      { k: 'projectId', label: _t('c.0160'), type: 'select', options: projectOptions() },
      { k: 'notes', label: _t('c.0161'), type: 'textarea', full: true }
    ];
  };
  function addTask(o) {
    if (!o.title) return null;
    var t = { id: uid(), title: o.title, date: o.date || '', time: o.time || '', repeat: o.repeat || 'none', prio: +o.prio || 0, remind: (o.remind === '' || o.remind == null || isNaN(+o.remind)) ? -1 : +o.remind, areaId: o.areaId || '', projectId: o.projectId || '', phaseId: o.phaseId || '', parentId: o.parentId || '', notes: o.notes || '', est: +o.est || 0, spent: 0, status: o.status || 'todo', doneDates: [], created: Date.now() };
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
      else if (f.type === 'date') el = datePick(String(val));
      else el = h('input', { type: f.type || 'text', dir: f.type ? 'ltr' : 'auto', min: f.type === 'number' ? 0 : null });
      if (f.type !== 'date') el.value = String(val); inputs[f.k] = el;
      grid.append(h(f.type === 'date' ? 'div' : 'label', { class: 'field' + (f.full ? ' full' : '') }, h('span', { text: f.label }), el));
    });
    var foot = h('div', { class: 'dlg-foot' });
    if (onDelete) foot.append(h('button', { class: 'btn danger', type: 'button', onclick: onDelete }, _t('c.0066')));
    foot.append(h('button', { class: 'btn primary', type: 'button', onclick: go }, _t('c.0065')));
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
    var dlg = modal(_t('c.0162'), taskFields(t, function (o) {
      Object.assign(t, o, { prio: +o.prio || 0, est: +o.est || 0, remind: (o.remind === '' || isNaN(+o.remind)) ? -1 : +o.remind }); save(); dlg.close(); render();
    }, function () { confirmBox(_t('c.0163'), function () { S.tasks.splice(S.tasks.indexOf(t), 1); save(); dlg.close(); render(); }); }), [], { noFocus: true });
  }
  function studyFields(done, preset) {
    preset = preset || {};
    var f = {};
    f.skill = h('select'); skillOptions().forEach(function (o) { f.skill.append(h('option', { value: o[0], text: o[0] ? o[1] : _t('c.0164') })); });
    f.skill.value = preset.skillId || '';
    f.date = datePick(today());
    f.h = h('input', { type: 'number', min: 0, max: 24, value: 1, dir: 'ltr' });
    f.m = h('input', { type: 'number', min: 0, max: 59, value: 0, dir: 'ltr' });
    f.note = h('input', { type: 'text', dir: 'auto', placeholder: _t('c.0165') });
    var box = h('div', null, h('div', { class: 'fgrid' },
      h('label', { class: 'field' }, h('span', { text: _t('c.0166') }), f.skill),
      h('div', { class: 'field' }, h('span', { text: _t('c.0148') }), f.date),
      h('label', { class: 'field' }, h('span', { text: _t('c.0167') }), f.h),
      h('label', { class: 'field' }, h('span', { text: _t('c.0168') }), f.m),
      h('label', { class: 'field full' }, h('span', { text: _t('c.0134') }), f.note)),
      h('div', { class: 'dlg-foot' }, h('button', { class: 'btn primary', type: 'button', onclick: function () {
        var mins = (+f.h.value || 0) * 60 + (+f.m.value || 0);
        if (mins < 1) { toast(_t('c.0169')); return; }
        S.sessions.push({ id: uid(), date: f.date.value || today(), skillId: f.skill.value, minutes: mins, note: f.note.value.trim(), src: 'manual', at: Date.now() });
        save(); toast(_t('c.0074',{fmtMin:fmtMin(mins)})); done();
      } }, _t('c.0170'))));
    return box;
  }
  function openStudy(skillId) {
    var dlg = modal(_t('c.0171'), studyFields(function () { dlg.close(); }, { skillId: skillId }), [], { noFocus: true });
  }

  /* exports for views */
  OS.u = {
    $: $, h: h, svg: svg, uid: uid, clamp: clamp, DAYS: DAYS, DAYS_S: DAYS_S, MONTHS: MONTHS, num: fnum, ymd: ymd, parse: parse, today: today, addDays: addDays,
    weekStart: weekStart, nice: nice, fmtMin: fmtMin, hours: hours, p2: p2, occurs: occurs, isDone: isDone, toggleTask: toggleTask, isRep: isRep,
    tasksOn: tasksOn, tasksOnAll: tasksOnAll, datePick: datePick, nextOf: nextOf, surfaced: surfaced, surfacedOnly: filt, curPhase: curPhaseOf, togglePin: togglePin, overdue: overdue, byId: byId, areaOf: areaOf, skillMinutes: skillMinutes, minutesByDay: minutesByDay, habitStreak: habitStreak,
    toast: toast, modal: modal, confirmBox: confirmBox, form: form, quickAdd: quickAdd, capture: capture, editTask: editTask, addTask: addTask, taskFields: taskFields,
    openStudy: openStudy, remindOptions: remindOptions, fmtLead: fmtLead, areaOptions: areaOptions, projectOptions: projectOptions, skillOptions: skillOptions, AREA_COLORS: AREA_COLORS,
    weekOrder: weekOrder, dayIdx: dayIdx, isoWeek: isoWeek, weeksInYear: weeksInYear, weekNo: weekNo, isoMonday: isoMonday, timeInfo: timeInfo,
    seed: seed, migrate: migrate, ACCENTS: ACCENTS, snapList: snapList, snapNow: function () { saveNow(); return snapshot(true); }, snapRestore: snapRestore, snapClear: snapClear, storageInfo: storageInfo, appName: appName, saveNow: saveNow, memoryOnly: function () { return memoryOnly; }, byTime: byTime,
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
    document.body.append(h('div', { id: 'updbar', class: 'updbar', role: 'status' },
      h('span', { class: 'ub-t', text: _t('c.0172') }),
      h('button', { class: 'ub-b', type: 'button', onclick: function () { exportData('json'); } }, _t('upd.backup')),
      h('button', { class: 'ub-b go', type: 'button', onclick: function () {
        saveNow(); snapshot(true); var w = OS.swReg && OS.swReg.waiting;
        if (w) w.postMessage({ type: 'SKIP_WAITING' }); else location.reload();
      } }, _t('upd.now'))));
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
    try { if (!document.fonts || !document.fonts.load) return; document.fonts.load('1em Cairo', _t('c.0173')).then(function (f) { if (!f.length && !fontNoted && navigator.onLine === false) { fontNoted = true; toast(_t('c.0174')); } }).catch(function () { /* ignore */ }); } catch (e) { /* ignore */ }
  }

  /* ---------- boot ---------- */
  var booted = false;
  function boot() {
    /* the page scripts are deferred: wait until every one of them has run, even if one is slow to download */
    if (booted) return;
    if (!OS.views || !OS.views.today || !OS.views.assistant || !OS.ins) { setTimeout(boot, 25); return; }
    booted = true;
    applyTheme(); paintBrand(); document.title = outName(); snapshot(); lastDay = today(); writeHb();
    var nav = $('#nav');
    /* an empty name means "use the app name of the current language"; older data stored the default of that day */
    if (S.settings.name) { S.settings.name = ''; save(); paintBrand(); }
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
    $('#add').addEventListener('click', function () { capture(); });
    $('#fab').addEventListener('click', function () { capture(); });
    $('#menu').addEventListener('click', function () { setNav(!$('#side').classList.contains('open')); });
    $('#pomo-pill').addEventListener('click', function () { OS.go('pomodoro'); });
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      if ($('#side').classList.contains('open') && !document.querySelector('dialog[open]')) { setNav(false); var m = $('#menu'); if (m) m.focus(); return; }
      if (document.body.classList.contains('focus')) OS.focusMode(false);
    });
    OS.toggleTheme = function () {
      var t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
      document.documentElement.dataset.theme = t; try { localStorage.setItem('theme', t); } catch (e) { /* ignore */ }
      applyTheme();
    };
    $('#q').addEventListener('input', function (e) { search(e.target.value); });
    document.addEventListener('click', function (e) { if (!e.target.closest('.search-wrap')) $('#results').hidden = true; });
    document.addEventListener('keydown', function (e) {
      if (e.isComposing || e.defaultPrevented) return;
      var t = e.target, typing = !!t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName || '') || t.isContentEditable);
      var mod = e.ctrlKey || e.metaKey;
      if (mod && e.code === 'KeyK') { e.preventDefault(); if (OS.palette) OS.palette(); else capture(); return; }
      if (e.altKey && !mod && e.code === 'KeyN') { e.preventDefault(); capture(); return; }
      if (typing || mod || e.altKey) return;
      if (e.code === 'Slash' && !e.shiftKey) { e.preventDefault(); $('#q').focus(); }
      else if (e.code === 'KeyN' && !document.querySelector('dialog[open]')) { e.preventDefault(); capture(); }
    });
    window.addEventListener('hashchange', route);
    if (memoryOnly) toast(_t('c.0175'));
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
