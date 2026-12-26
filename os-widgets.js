/* os-widgets.js: a customisable widget board (clock, Pomodoro, habits, goals, projects, today, focus week). Pro.
   These are in-app widgets. Android home-screen widgets need a native app and are not part of a web/TWA build. */
(function () {
  'use strict';
  var OS = window.OS, U = OS.u, h = U.h, doc = document, KEY = 'ya-widgets';
  var ALL = ['clock', 'pomo', 'today', 'habits', 'goals', 'projects', 'week'];
  var SIZES = ['s', 'm', 'l'];
  var edit = false;

  function S() { return OS.S; }
  function N(n) { return OS.i18n.num(n); }
  function cfg() {
    var c = null; try { c = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { /* ignore */ }
    if (!c || typeof c !== 'object') c = {};
    var order = (Array.isArray(c.order) ? c.order : []).filter(function (k) { return ALL.indexOf(k) > -1; });
    ALL.forEach(function (k) { if (order.indexOf(k) < 0) order.push(k); });
    c.order = order; c.on = c.on || {}; c.size = c.size || {};
    ALL.forEach(function (k) { if (c.on[k] == null) c.on[k] = true; if (SIZES.indexOf(c.size[k]) < 0) c.size[k] = k === 'clock' || k === 'pomo' ? 'm' : 'm'; });
    c.h24 = c.h24 !== false;
    return c;
  }
  function save(c) { try { localStorage.setItem(KEY, JSON.stringify(c)); } catch (e) { /* ignore */ } }

  /* ---------- widget bodies ---------- */
  var W = {};
  function T2(n) { return n < 10 ? N(0) + N(n) : N(n); }
  function clockTxt(c) {
    var d = new Date(), hh = d.getHours(), m = T2(d.getMinutes()), s = T2(d.getSeconds());
    if (!c.h24) { var ap = hh >= 12 ? 'PM' : 'AM'; hh = hh % 12 || 12; return [N(hh) + ':' + m, s, ap]; }
    return [T2(hh) + ':' + m, s, ''];
  }
  W.clock = function (c) {
    var t = clockTxt(c), pr = (new Date().getHours() * 60 + new Date().getMinutes()) / 1440 * 100;
    var main = h('div', { class: 'wd-time', dir: 'ltr' }, h('b', { 'data-w': 'hm', text: t[0] }), h('small', { 'data-w': 's', text: t[1] }), h('em', { 'data-w': 'ap', text: t[2] }));
    return h('div', { class: 'wd-clock' }, main, h('div', { class: 'wd-date', 'data-w': 'date', text: U.nice(U.today()) }), OS.ui.bar(pr), h('small', { class: 'muted', 'data-w': 'dayp', text: _t('wd.dayPassed', { p: N(Math.round(pr)) }) }),
      h('button', { type: 'button', class: 'mini', onclick: function () { var k = cfg(); k.h24 = !k.h24; save(k); OS.render(); } }, c.h24 ? '24h' : '12h'));
  };
  W.pomo = function () {
    var P = S().pomo, left = OS.pomo.left(), tot = Math.max(1, OS.pomo.secs ? OS.pomo.secs(P.mode) : 1500), r = 44, C = 2 * Math.PI * r, f = Math.max(0, Math.min(1, left / tot));
    var ring = U.svg('svg', { viewBox: '0 0 100 100', class: 'wd-ring', 'aria-hidden': 'true' }, U.svg('circle', { cx: 50, cy: 50, r: r, class: 'pp-rb' }), U.svg('circle', { cx: 50, cy: 50, r: r, class: 'pp-rf', 'data-w': 'rf', 'stroke-dasharray': C.toFixed(1), 'stroke-dashoffset': (C * (1 - f)).toFixed(1) }));
    var n = S().sessions.filter(function (x) { return x.src === 'pomodoro' && x.date === U.today(); }).length;
    return h('div', { class: 'wd-pomo' }, h('div', { class: 'wd-pr' }, ring, h('b', { 'data-w': 'pt', dir: 'ltr', text: OS.pomo.clock(left) })),
      h('div', { class: 'wd-pc' }, h('small', { class: 'muted', 'data-w': 'pm', text: OS.pomo.MODE_NAME[P.mode] }), h('small', { class: 'muted', text: _t('wd.pomosToday', { n: N(n) }) }),
        h('button', { type: 'button', class: 'btn primary', 'data-w': 'pb', onclick: function () { if (S().pomo.running) OS.pomo.pause(); else OS.pomo.start(); } }, S().pomo.running ? '⏸ ' + _t('wd.pause') : '▶ ' + _t('wd.start'))));
  };
  W.today = function () {
    var td = U.today(), ts = U.tasksOn(td).slice(0, 6), box = h('div', { class: 'wd-list' });
    if (!ts.length) box.append(h('p', { class: 'muted', text: _t('wd.noTasks') }));
    ts.forEach(function (t) { var d = U.isDone(t, td); box.append(h('label', { class: 'wd-row' + (d ? ' done' : '') }, h('input', { type: 'checkbox', checked: d, onchange: function () { U.toggleTask(t, td); OS.render(); } }), h('span', { dir: 'auto', text: t.title }), t.time ? h('small', { class: 'muted', text: t.time }) : null)); });
    var all = U.tasksOn(td), dn = all.filter(function (t) { return U.isDone(t, td); }).length;
    return h('div', null, box, all.length ? h('small', { class: 'muted', text: _t('wd.doneOf', { d: N(dn), n: N(all.length) }) }) : null);
  };
  W.habits = function () {
    var td = U.today(), box = h('div', { class: 'wd-list' });
    if (!S().habits.length) box.append(h('p', { class: 'muted', text: _t('wd.noHabits') }));
    S().habits.slice(0, 8).forEach(function (x) { var on = !!x.log[td]; box.append(h('label', { class: 'wd-row' + (on ? ' done' : '') }, h('input', { type: 'checkbox', checked: on, onchange: function () { if (on) delete x.log[td]; else x.log[td] = 1; OS.save(); OS.render(); } }), h('span', { dir: 'auto', text: x.name }), h('small', { class: 'muted', text: '🔥 ' + N(U.habitStreak(x)) }))); });
    var n = S().habits.filter(function (x) { return x.log[td]; }).length;
    return h('div', null, box, S().habits.length ? h('small', { class: 'muted', text: _t('wd.doneOf', { d: N(n), n: N(S().habits.length) }) }) : null);
  };
  function goalPct(g) {
    if (g.type === 'skill') { var t = (g.targetHours || 0) * 60; return t ? U.skillMinutes(g.skillId) / t * 100 : 0; }
    if (g.type === 'project') { var ts = S().tasks.filter(function (x) { return x.projectId === g.projectId; }); return ts.length ? ts.filter(function (x) { return x.status === 'done'; }).length / ts.length * 100 : 0; }
    return g.progress || 0;
  }
  W.goals = function () {
    var box = h('div', { class: 'wd-list' });
    if (!S().goals.length) box.append(h('p', { class: 'muted', text: _t('wd.noGoals') }));
    S().goals.slice(0, 6).forEach(function (g) { var p = Math.round(U.clamp(goalPct(g), 0, 100)); box.append(h('a', { class: 'wd-g', href: '#goals' }, h('span', { dir: 'auto', text: g.title }), OS.ui.bar(p), h('small', { class: 'muted', text: N(p) + '%' }))); });
    return box;
  };
  W.projects = function () {
    var box = h('div', { class: 'wd-list' });
    if (!S().projects.length) box.append(h('p', { class: 'muted', text: _t('wd.noProjects') }));
    S().projects.filter(function (p) { return p.status !== 'done'; }).slice(0, 5).forEach(function (p) {
      var hl = OS.projects ? OS.projects.health(p) : { st: { pct: 0 }, k: 'good' };
      box.append(h('a', { class: 'wd-g', href: '#projects/' + p.id }, h('span', { dir: 'auto', text: (p.icon ? p.icon + ' ' : '') + p.name }), OS.ui.bar(hl.st.pct, p.color), h('small', { class: 'pp-health h-' + hl.k, text: N(hl.st.pct) + '%' })));
    });
    return box;
  };
  W.week = function () {
    var A = OS.statsAgg(), td = U.today(), ds = []; for (var i = 6; i >= 0; i--) ds.push(U.addDays(td, -i));
    var tot = ds.reduce(function (n, d) { return n + (A.D[d] ? A.D[d].min : 0); }, 0);
    return h('div', null, OS.ui.barChart(ds.map(function (d) { return { l: U.DAYS_S[U.parse(d).getDay()], v: A.D[d] ? A.D[d].min : 0, hi: d === td, tip: U.nice(d) + ': ' + U.fmtMin(A.D[d] ? A.D[d].min : 0) }; }), { h: 100, label: _t('wd.t.week') }), h('small', { class: 'muted', text: _t('wd.weekTotal', { t: U.fmtMin(tot) }) }));
  };

  /* ---------- the board ---------- */
  function widget(k, c) {
    var el = h('section', { class: 'card wd wd-' + c.size[k], 'data-wid': k }, h('div', { class: 'wd-h' }, h('h3', { text: _t('wd.t.' + k) })), W[k](c));
    return el;
  }
  function editor(c) {
    var box = h('div', { class: 'wd-edit card' }, h('h3', { text: _t('wd.customize') }));
    c.order.forEach(function (k, i) {
      var on = h('input', { type: 'checkbox', checked: c.on[k], 'aria-label': _t('wd.t.' + k) });
      on.addEventListener('change', function () { c.on[k] = on.checked; save(c); OS.render(); });
      var sz = h('select', { 'aria-label': _t('wd.size') }); SIZES.forEach(function (s) { sz.append(h('option', { value: s, text: _t('wd.s.' + s) })); }); sz.value = c.size[k];
      sz.addEventListener('change', function () { c.size[k] = sz.value; save(c); OS.render(); });
      function mv(d) { var j = i + d; if (j < 0 || j >= c.order.length) return; c.order.splice(j, 0, c.order.splice(i, 1)[0]); save(c); OS.render(); }
      box.append(h('div', { class: 'wd-er' }, h('label', { class: 'chk' }, on, h('span', { text: _t('wd.t.' + k) })), sz, h('button', { type: 'button', class: 'mini', 'aria-label': _t('pp.up'), onclick: function () { mv(-1); } }, '↑'), h('button', { type: 'button', class: 'mini', 'aria-label': _t('pp.down'), onclick: function () { mv(1); } }, '↓')));
    });
    return box;
  }
  OS.views.widgets = function (root) {
    var pro = OS.pro && OS.pro.is(), c = cfg();
    root.append(OS.ui.head(_t('wd.title'), _t('wd.sub'), pro ? [h('button', { type: 'button', class: 'btn' + (edit ? ' primary' : ''), onclick: function () { edit = !edit; OS.render(); } }, edit ? '✓ ' + _t('wd.done') : '⚙ ' + _t('wd.customize'))] : []));
    var grid = h('div', { class: 'wd-grid' + (pro ? '' : ' wd-locked') });
    c.order.filter(function (k) { return c.on[k]; }).forEach(function (k) { grid.append(widget(k, c)); });
    if (!pro) {
      root.append(h('div', { class: 'wd-wrap' }, grid, h('div', { class: 'st-cta wd-cta' }, h('div', { class: 'pro-logo', 'aria-hidden': 'true', text: '✦' }), h('h2', { text: _t('wd.lockTitle') }), h('p', { class: 'muted', text: _t('wd.lockText') }), h('button', { type: 'button', class: 'btn primary', onclick: function () { OS.pro.paywall('widgets'); } }, '✦ ' + _t('pro.upgrade')))));
      grid.setAttribute('aria-hidden', 'true'); grid.querySelectorAll('input,button,a').forEach(function (e) { e.setAttribute('tabindex', '-1'); });
      return;
    }
    if (edit) root.append(editor(c));
    if (!grid.children.length) grid.append(h('p', { class: 'empty', text: _t('wd.none') }));
    root.append(grid);
  };

  /* live parts: the clock and the timer update without re-rendering the board */
  OS.on('tick', function () {
    if (!doc.querySelector('.wd-grid')) return;
    var c = cfg(), ck = doc.querySelector('.wd-clock');
    if (ck) {
      var t = clockTxt(c), q = function (k) { return ck.querySelector('[data-w="' + k + '"]'); };
      if (q('hm')) q('hm').textContent = t[0]; if (q('s')) q('s').textContent = t[1]; if (q('ap')) q('ap').textContent = t[2];
    }
    var pm = doc.querySelector('.wd-pomo');
    if (pm) {
      var P = S().pomo, left = OS.pomo.left(), tot = Math.max(1, OS.pomo.secs ? OS.pomo.secs(P.mode) : 1500), C = 2 * Math.PI * 44;
      pm.querySelector('[data-w="pt"]').textContent = OS.pomo.clock(left);
      pm.querySelector('[data-w="rf"]').setAttribute('stroke-dashoffset', (C * (1 - Math.max(0, Math.min(1, left / tot)))).toFixed(1));
      var b = pm.querySelector('[data-w="pb"]'), want = P.running ? '⏸ ' + _t('wd.pause') : '▶ ' + _t('wd.start'); if (b.textContent !== want) b.textContent = want;
    }
  });
  OS.on('pomo', function () { if (doc.querySelector('.wd-pomo')) OS.render(); });
})();
