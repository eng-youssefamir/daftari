/* os-stats.js: weekly, monthly and yearly statistics, full Pomodoro statistics and computed insights (Pro).
   The 30-day overview stays free. Everything here is computed on the device from your own data. */
(function () {
  'use strict';
  var OS = window.OS, U = OS.u, h = U.h, doc = document;
  var base = OS.views.stats, tab = 'overview', off = { week: 0, month: 0, year: 0 };
  var TABS = ['overview', 'week', 'month', 'year', 'pomo'], LOCKED = ['week', 'month', 'year', 'pomo'];

  function N(n) { return OS.i18n.num(n); }
  function isoOf(ms) { return U.ymd(new Date(ms)); }
  function S() { return OS.S; }

  /* ---------- data ---------- */
  function agg() {
    var D = {};
    function g(d) { return D[d] || (D[d] = { min: 0, tasks: 0, habits: 0, pomos: 0, pmin: 0 }); }
    var hours = new Array(24).fill(0), phours = new Array(24).fill(0);
    S().sessions.forEach(function (x) {
      var r = g(x.date); r.min += x.minutes;
      var hr = x.at ? new Date(x.at).getHours() : -1; if (hr >= 0) hours[hr] += x.minutes;
      if (x.src === 'pomodoro') { r.pomos++; r.pmin += x.minutes; if (hr >= 0) phours[hr] += x.minutes; }
    });
    S().tasks.forEach(function (t) {
      if (U.isRep(t)) (t.doneDates || []).forEach(function (d) { g(d).tasks++; });
      else if (t.status === 'done' && t.doneAt) g(isoOf(t.doneAt)).tasks++;
    });
    S().habits.forEach(function (x) { Object.keys(x.log || {}).forEach(function (d) { if (x.log[d]) g(d).habits++; }); });
    return { D: D, hours: hours, phours: phours };
  }
  function sum(D, from, to, k) { var n = 0, d = from, guard = 0; while (d <= to && guard++ < 800) { if (D[d]) n += D[d][k]; d = U.addDays(d, 1); } return n; }
  function days(from, to) { var o = [], d = from, guard = 0; while (d <= to && guard++ < 800) { o.push(d); d = U.addDays(d, 1); } return o; }
  function pct(a, b) { return b ? Math.round((a - b) / b * 100) : null; }
  function delta(a, b) { var p = pct(a, b); return p == null ? '' : (p >= 0 ? '▲ ' : '▼ ') + N(Math.abs(p)) + '%'; }
  function monthEdges(o) { var t = U.parse(U.today()), f = new Date(t.getFullYear(), t.getMonth() + o, 1), l = new Date(t.getFullYear(), t.getMonth() + o + 1, 0); return { from: U.ymd(f), to: U.ymd(l), date: f }; }

  /* ---------- pieces ---------- */
  function kpis(items) { var w = h('div', { class: 'stats' }); items.forEach(function (x) { w.append(OS.ui.stat(x[0], x[1], x[2])); }); return w; }
  function nav(key, label) {
    return h('div', { class: 'st-nav' },
      h('button', { type: 'button', class: 'btn', 'aria-label': _t('st.prev'), onclick: function () { off[key]--; OS.render(); } }, '‹'),
      h('b', { text: label }),
      h('button', { type: 'button', class: 'btn', 'aria-label': _t('st.next'), disabled: off[key] >= 0, onclick: function () { off[key]++; OS.render(); } }, '›'),
      off[key] ? h('button', { type: 'button', class: 'btn', onclick: function () { off[key] = 0; OS.render(); } }, _t('st.now')) : null);
  }
  function skillsCard(from, to) {
    var tot = U.skillMinutes(null, from, to) || 0, box = h('div', { class: 'bars-list' });
    S().skills.map(function (s) { return [s, U.skillMinutes(s.id, from, to)]; }).filter(function (r) { return r[1] > 0; }).sort(function (a, b) { return b[1] - a[1]; }).slice(0, 8).forEach(function (r) {
      var a = U.areaOf(r[0].areaId); box.append(h('div', { class: 'brow' }, h('span', { class: 'bl', text: r[0].name, dir: 'auto' }), OS.ui.bar(r[1] / (tot || 1) * 100, a && a.color), h('span', { class: 'bv', text: U.fmtMin(r[1]) })));
    });
    if (!box.children.length) box.append(h('p', { class: 'muted', text: _t('st.noData') }));
    return OS.ui.card(_t('st.bySkill'), box);
  }
  function habitsCard(from, to) {
    var ds = days(from, to > U.today() ? U.today() : to), box = h('div', { class: 'bars-list' });
    S().habits.forEach(function (x) { var n = ds.filter(function (d) { return x.log[d]; }).length; box.append(h('div', { class: 'brow' }, h('span', { class: 'bl', text: x.name, dir: 'auto' }), OS.ui.bar(ds.length ? n / ds.length * 100 : 0), h('span', { class: 'bv', text: N(n) + '/' + N(ds.length) }))); });
    if (!S().habits.length) box.append(h('p', { class: 'muted', text: _t('st.noData') }));
    return OS.ui.card(_t('st.habits'), box);
  }
  function weekdayCard(D, from, to) {
    var tot = [0, 0, 0, 0, 0, 0, 0], cnt = [0, 0, 0, 0, 0, 0, 0];
    days(from, to > U.today() ? U.today() : to).forEach(function (d) { var i = U.dayIdx(U.parse(d).getDay()); tot[i] += D[d] ? D[d].min : 0; cnt[i]++; });
    return OS.ui.card(_t('st.avgWeekday'), OS.ui.barChart(U.weekOrder().map(function (dw, i) { return { l: U.DAYS_S[dw], v: cnt[i] ? Math.round(tot[i] / cnt[i]) : 0, tip: U.fmtMin(cnt[i] ? Math.round(tot[i] / cnt[i]) : 0) }; }), { h: 120, label: _t('st.avgWeekday') }));
  }
  function insights(A, from, to) {
    var D = A.D, out = [], td = U.today();
    var bestH = A.hours.indexOf(Math.max.apply(null, A.hours));
    if (A.hours[bestH] > 0) out.push(['⏰', _t('st.i.hour', { h: N(bestH) + ':00 - ' + N((bestH + 1) % 24) + ':00' })]);
    var wd = [0, 0, 0, 0, 0, 0, 0]; Object.keys(D).forEach(function (d) { wd[U.parse(d).getDay()] += D[d].min; });
    var bw = wd.indexOf(Math.max.apply(null, wd)); if (wd[bw] > 0) out.push(['📅', _t('st.i.day', { d: U.DAYS[bw] })]);
    var rec = Object.keys(D).sort(function (a, b) { return D[b].min - D[a].min; })[0];
    if (rec && D[rec].min > 0) out.push(['🏆', _t('st.i.record', { t: U.fmtMin(D[rec].min), d: U.nice(rec) })]);
    var streak = 0, d = D[td] && D[td].min ? td : U.addDays(td, -1); while (D[d] && D[d].min > 0) { streak++; d = U.addDays(d, -1); }
    if (streak > 1) out.push(['🔥', _t('st.i.streak', { n: N(streak) })]);
    var ws = U.weekStart(td), tw = sum(D, ws, td, 'min'), lw = sum(D, U.addDays(ws, -7), U.addDays(ws, -1), 'min');
    if (lw) out.push([tw >= lw ? '📈' : '📉', _t(tw >= lw ? 'st.i.up' : 'st.i.down', { p: N(Math.abs(pct(tw, lw))) })]);
    return out;
  }
  function insightsCard(A) {
    var list = insights(A), box = h('div', { class: 'st-ins' });
    list.forEach(function (x) { box.append(h('div', { class: 'st-in' }, h('i', { 'aria-hidden': 'true', text: x[0] }), h('span', { text: x[1] }))); });
    if (!list.length) box.append(h('p', { class: 'muted', text: _t('st.noData') }));
    return OS.ui.card(_t('st.insights'), box);
  }


  /* ---------- reflection (moved here from the old weekly / monthly review pages; same saved data) ---------- */
  function reflectCard(rec, from, to, prevFrom, prevTo, kind, nextDate) {
    var box = h('div', null), ev = OS.ins && OS.ins.evaluate ? OS.ins.evaluate(from, to) : null, auto = ev && ev.score != null ? ev.score : null;
    function save() { rec.at = Date.now(); OS.save(); }
    var rb = h('div', { class: 'rate' });
    function paintRate() { rb.innerHTML = ''; for (var i = 1; i <= 10; i++) rb.append(h('button', { type: 'button', class: 'rb' + (rec.rating === i ? ' on' : ''), 'aria-pressed': String(rec.rating === i), onclick: (function (n) { return function () { rec.rating = rec.rating === n ? 0 : n; save(); paintRate(); }; })(i) }, N(i))); }
    paintRate();
    box.append(h('div', { class: 'ratebox' }, h('div', { class: 'rh' }, h('b', { text: _t(kind === 'w' ? 'v.0459' : 'v.0505') }), auto != null ? h('span', { class: 'muted', text: _t('v.0447', { auto: N((auto / 10).toFixed(1)) }) }) : null), rb, h('small', { class: 'muted', text: _t('v.0448') })));
    function ta(k, label, ph) {
      var t = h('textarea', { rows: 3, dir: 'auto', placeholder: ph || '', 'aria-label': label }); t.value = rec[k] || '';
      t.addEventListener('input', function () { rec[k] = t.value; save(); });
      return h('label', { class: 'field full' }, h('span', { text: label }), t);
    }
    var f = kind === 'w'
      ? [ta('wins', _t('v.0463')), ta('hard', _t('v.0464')), ta('learn', _t('v.0465')), ta('next', _t('v.0461'), _t('v.0462'))]
      : [ta('wins', _t('v.0514')), ta('hard', _t('v.0515')), ta('learn', _t('v.0516')), ta('next', _t('v.0517'))];
    box.append(h('div', { class: 'fgrid' }, f));
    if (kind === 'w') box.append(h('div', { class: 'row-end' }, h('button', { type: 'button', class: 'btn primary', onclick: function () {
      var lines = (rec.next || '').split('\n').map(function (l) { return l.trim(); }).filter(Boolean);
      if (!lines.length) { U.toast(_t('v.0469')); return; }
      lines.forEach(function (l) { U.addTask({ title: l, date: nextDate, prio: 1 }); });
      U.toast(_t('v.0472', { linesCount: N(lines.length), nice: U.nice(nextDate) }));
    } }, _t('v.0468'))));
    return OS.ui.card(_t(kind === 'w' ? 'v.0467' : 'v.0513'), box);
  }

  /* ---------- week / month / year ---------- */
  function weekPane(root, A) {
    var ws = U.addDays(U.weekStart(U.today()), off.week * 7), we = U.addDays(ws, 6), pws = U.addDays(ws, -7), pwe = U.addDays(ws, -1), D = A.D;
    root.append(nav('week', U.nice(ws).replace(/^[^,،]*[,،]\s*/, '') + ' – ' + U.nice(we).replace(/^[^,،]*[,،]\s*/, '')));
    var m = sum(D, ws, we, 'min'), pm = sum(D, pws, pwe, 'min'), t = sum(D, ws, we, 'tasks'), pt = sum(D, pws, pwe, 'tasks'), hb = sum(D, ws, we, 'habits'), pp = sum(D, ws, we, 'pomos');
    root.append(kpis([[_t('st.focus'), U.fmtMin(m), delta(m, pm)], [_t('st.tasks'), N(t), delta(t, pt)], [_t('st.habitChecks'), N(hb)], [_t('st.pomos'), N(pp)]]));
    var ds = days(ws, we);
    root.append(h('div', { class: 'two even' }, OS.ui.card(_t('st.focusByDay'), OS.ui.barChart(ds.map(function (d) { return { l: U.DAYS_S[U.parse(d).getDay()], v: D[d] ? D[d].min : 0, hi: d === U.today(), tip: U.nice(d) + ': ' + U.fmtMin(D[d] ? D[d].min : 0) }; }), { h: 140, label: _t('st.focusByDay') })),
      OS.ui.card(_t('st.tasksByDay'), OS.ui.barChart(ds.map(function (d) { return { l: U.DAYS_S[U.parse(d).getDay()], v: D[d] ? D[d].tasks : 0, hi: d === U.today(), tip: U.nice(d) + ': ' + (D[d] ? D[d].tasks : 0) }; }), { h: 140, label: _t('st.tasksByDay') }))));
    root.append(h('div', { class: 'two even' }, skillsCard(ws, we), habitsCard(ws, we)));
    root.append(insightsCard(A));
    root.append(reflectCard(S().reviews[ws] || (S().reviews[ws] = {}), ws, we, pws, pwe, 'w', U.addDays(ws, 7)));
  }
  function weekReflectFree(root) {
    var ws = U.addDays(U.weekStart(U.today()), off.week * 7), we = U.addDays(ws, 6), pws = U.addDays(ws, -7), pwe = U.addDays(ws, -1);
    root.append(nav('week', U.nice(ws).replace(/^[^,،]*[,،]\s*/, '') + ' – ' + U.nice(we).replace(/^[^,،]*[,،]\s*/, '')));
    root.append(reflectCard(S().reviews[ws] || (S().reviews[ws] = {}), ws, we, pws, pwe, 'w', U.addDays(ws, 7)));
  }
  /* the monthly written review stays free; only the numbers around it are Pro */
  function monthReflectFree(root) {
    var E = monthEdges(off.month), P = monthEdges(off.month - 1), ym = E.from.slice(0, 7);
    root.append(nav('month', OS.i18n.date(E.date, { month: 'long', year: 'numeric' })));
    root.append(reflectCard(S().monthReviews[ym] || (S().monthReviews[ym] = {}), E.from, E.to, P.from, P.to, 'm'));
  }
  function monthPane(root, A) {
    var E = monthEdges(off.month), P = monthEdges(off.month - 1), D = A.D;
    root.append(nav('month', OS.i18n.date(E.date, { month: 'long', year: 'numeric' })));
    var m = sum(D, E.from, E.to, 'min'), pm = sum(D, P.from, P.to, 'min'), t = sum(D, E.from, E.to, 'tasks'), pt = sum(D, P.from, P.to, 'tasks');
    var act = days(E.from, E.to).filter(function (d) { return D[d] && (D[d].min || D[d].tasks || D[d].habits); }).length;
    root.append(kpis([[_t('st.focus'), U.fmtMin(m), delta(m, pm)], [_t('st.tasks'), N(t), delta(t, pt)], [_t('st.activeDays'), N(act)], [_t('st.avgActive'), U.fmtMin(act ? Math.round(m / act) : 0)]]));
    var ds = days(E.from, E.to);
    root.append(OS.ui.card(_t('st.focusByDay'), OS.ui.barChart(ds.map(function (d) { return { l: U.parse(d).getDate(), v: D[d] ? D[d].min : 0, hi: d === U.today(), tip: U.nice(d) + ': ' + U.fmtMin(D[d] ? D[d].min : 0) }; }), { h: 150, label: _t('st.focusByDay') })));
    root.append(h('div', { class: 'two even' }, weekdayCard(D, E.from, E.to), skillsCard(E.from, E.to)));
    root.append(habitsCard(E.from, E.to));
    var ym = E.from.slice(0, 7);
    root.append(reflectCard(S().monthReviews[ym] || (S().monthReviews[ym] = {}), E.from, E.to, P.from, P.to, 'm'));
  }
  function yearPane(root, A) {
    var y = new Date().getFullYear() + off.year, from = y + '-01-01', to = y + '-12-31', D = A.D;
    root.append(nav('year', OS.i18n.num(y).replace(/[,٬.،]/g, '')));
    var m = sum(D, from, to, 'min'), t = sum(D, from, to, 'tasks'), hb = sum(D, from, to, 'habits'), pp = sum(D, from, to, 'pomos');
    var all = days(from, to), act = all.filter(function (d) { return D[d] && D[d].min > 0; });
    var pm = sum(D, (y - 1) + '-01-01', (y - 1) + '-12-31', 'min');
    root.append(kpis([[_t('st.focus'), U.hours(m) + ' ' + _t('st.hUnit'), delta(m, pm)], [_t('st.tasks'), N(t)], [_t('st.habitChecks'), N(hb)], [_t('st.pomos'), N(pp)], [_t('st.activeDays'), N(act.length)], [_t('st.avgActive'), U.fmtMin(act.length ? Math.round(m / act.length) : 0)]]));
    var months = [], i;
    for (i = 0; i < 12; i++) { var f = y + '-' + U.p2(i + 1) + '-01', l = U.ymd(new Date(y, i + 1, 0)); months.push({ i: i, f: f, l: l, min: sum(D, f, l, 'min'), tasks: sum(D, f, l, 'tasks'), habits: sum(D, f, l, 'habits') }); }
    function lbl(mo) { return OS.i18n.date(new Date(y, mo.i, 1), { month: 'short' }); }
    root.append(OS.ui.card(_t('st.focusByMonth'), OS.ui.barChart(months.map(function (mo) { return { l: lbl(mo), v: Math.round(mo.min / 6) / 10, tip: lbl(mo) + ': ' + U.fmtMin(mo.min) }; }), { h: 150, label: _t('st.focusByMonth') })));
    root.append(h('div', { class: 'two even' },
      OS.ui.card(_t('st.tasksByMonth'), OS.ui.barChart(months.map(function (mo) { return { l: lbl(mo), v: mo.tasks, tip: lbl(mo) + ': ' + mo.tasks }; }), { h: 130, label: _t('st.tasksByMonth') })),
      OS.ui.card(_t('st.habitsByMonth'), OS.ui.barChart(months.map(function (mo) { return { l: lbl(mo), v: mo.habits, tip: lbl(mo) + ': ' + mo.habits }; }), { h: 130, label: _t('st.habitsByMonth') }))));
    var mm = {}; Object.keys(D).forEach(function (d) { mm[d] = D[d].min; });
    root.append(OS.ui.card(_t('st.heat'), OS.ui.heatmap(mm, 53, 'min')));
    var bestM = months.slice().sort(function (a, b) { return b.min - a.min; })[0], lines = [];
    if (bestM && bestM.min) lines.push(['🌟', _t('st.i.bestMonth', { m: OS.i18n.date(new Date(y, bestM.i, 1), { month: 'long' }), t: U.fmtMin(bestM.min) })]);
    var run = 0, bestRun = 0; all.forEach(function (d) { if (D[d] && (D[d].min || D[d].tasks || D[d].habits)) { run++; if (run > bestRun) bestRun = run; } else run = 0; });
    if (bestRun > 1) lines.push(['🔥', _t('st.i.longest', { n: N(bestRun) })]);
    var wd = [0, 0, 0, 0, 0, 0, 0]; all.forEach(function (d) { if (D[d]) wd[U.parse(d).getDay()] += D[d].min; });
    var bw = wd.indexOf(Math.max.apply(null, wd)); if (wd[bw] > 0) lines.push(['📅', _t('st.i.day', { d: U.DAYS[bw] })]);
    if (lines.length) { var box = h('div', { class: 'st-ins' }); lines.forEach(function (x) { box.append(h('div', { class: 'st-in' }, h('i', { 'aria-hidden': 'true', text: x[0] }), h('span', { text: x[1] }))); }); root.append(OS.ui.card(_t('st.insights'), box)); }
    root.append(h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn', onclick: function () { csv(y, A); } }, '⬇ ' + _t('st.csv'))));
  }
  function csv(y, A) {
    var rows = ['date,focus_minutes,tasks_done,habit_checks,pomodoros'];
    days(y + '-01-01', y + '-12-31').forEach(function (d) { var r = A.D[d]; if (r) rows.push([d, r.min, r.tasks, r.habits, r.pomos].join(',')); });
    U.download('daftari-' + y + '.csv', rows.join('\n'), 'text/csv;charset=utf-8');
  }

  /* ---------- pomodoro ---------- */
  function pomoPane(root, A, compact) {
    var D = A.D, td = U.today(), ss = S().sessions.filter(function (x) { return x.src === 'pomodoro'; });
    var total = ss.length, tmin = ss.reduce(function (n, x) { return n + x.minutes; }, 0), avg = total ? Math.round(tmin / total) : 0;
    var ws = U.weekStart(td), tw = sum(D, ws, td, 'pomos'), lw = sum(D, U.addDays(ws, -7), U.addDays(ws, -1), 'pomos');
    var best = Object.keys(D).sort(function (a, b) { return D[b].pomos - D[a].pomos; })[0];
    var streak = 0, d = D[td] && D[td].pomos ? td : U.addDays(td, -1); while (D[d] && D[d].pomos) { streak++; d = U.addDays(d, -1); }
    root.append(kpis([[_t('st.pomosTotal'), N(total)], [_t('st.pomoTime'), U.fmtMin(tmin)], [_t('st.pomoAvg'), U.fmtMin(avg)], [_t('st.pomoWeek'), N(tw), delta(tw, lw)], [_t('st.pomoStreak'), N(streak)], [_t('st.pomoBest'), best && D[best].pomos ? N(D[best].pomos) : '0', best && D[best].pomos ? U.nice(best) : '']]));
    var span = compact ? 14 : 30, ds = days(U.addDays(td, -(span - 1)), td);
    root.append(OS.ui.card(_t('st.pomoByDay', { n: N(span) }), OS.ui.barChart(ds.map(function (x) { return { l: U.parse(x).getDate(), v: D[x] ? D[x].pomos : 0, hi: x === td, tip: U.nice(x) + ': ' + (D[x] ? D[x].pomos : 0) }; }), { h: 130, label: _t('st.pomoByDay', { n: N(span) }) })));
    if (compact) return;
    var hrs = A.phours.map(function (v, i) { return { l: i % 3 === 0 ? String(i) : '', v: Math.round(v), tip: N(i) + ':00 · ' + U.fmtMin(Math.round(v)) }; });
    var wd = [0, 0, 0, 0, 0, 0, 0]; ss.forEach(function (x) { wd[U.dayIdx(U.parse(x.date).getDay())]++; });
    root.append(h('div', { class: 'two even' }, OS.ui.card(_t('st.pomoHours'), OS.ui.barChart(hrs, { h: 120, label: _t('st.pomoHours') })), OS.ui.card(_t('st.pomoWeekday'), OS.ui.barChart(U.weekOrder().map(function (dw, i) { return { l: U.DAYS_S[dw], v: wd[i] }; }), { h: 120, label: _t('st.pomoWeekday') }))));
    var byTask = {}; ss.forEach(function (x) { var k = x.taskId || ('s:' + (x.skillId || '')); byTask[k] = (byTask[k] || 0) + x.minutes; });
    var rows = Object.keys(byTask).sort(function (a, b) { return byTask[b] - byTask[a]; }).slice(0, 8), box = h('div', { class: 'bars-list' }), top = byTask[rows[0]] || 1;
    rows.forEach(function (k) {
      var t = U.byId(S().tasks, k), sk = k.indexOf('s:') === 0 ? U.byId(S().skills, k.slice(2)) : null, name = t ? t.title : sk ? sk.name : _t('st.noTask');
      box.append(h('div', { class: 'brow' }, h('span', { class: 'bl', text: name, dir: 'auto' }), OS.ui.bar(byTask[k] / top * 100), h('span', { class: 'bv', text: U.fmtMin(byTask[k]) })));
    });
    if (!rows.length) box.append(h('p', { class: 'muted', text: _t('st.noData') }));
    root.append(OS.ui.card(_t('st.pomoTasks'), box));
  }

  /* ---------- locked teaser ---------- */
  function locked(root, reason) {
    var fake = h('div', { class: 'st-fake', 'aria-hidden': 'true' }, h('div', { class: 'stats' }, [1, 2, 3, 4].map(function () { return h('div', { class: 'stat' }, h('span', { class: 'sl', text: '— — —' }), h('strong', { text: '00' })); })),
      OS.ui.barChart([5, 9, 4, 12, 8, 14, 7, 11, 6, 13, 10, 15].map(function (v, i) { return { l: i + 1, v: v }; }), { h: 150 }));
    root.append(h('div', { class: 'st-lock' }, fake, h('div', { class: 'st-cta' }, h('div', { class: 'pro-logo', 'aria-hidden': 'true', text: '✦' }), h('h2', { text: _t('st.lockTitle') }), h('p', { class: 'muted', text: _t('st.lockText') }), h('button', { type: 'button', class: 'btn primary', onclick: function () { OS.pro.paywall(reason); } }, '✦ ' + _t('pro.upgrade')))));
  }

  /* ---------- the view ---------- */
  OS.views.stats = function (root) {
    var pro = OS.pro && OS.pro.is();
    base(root);
    var bar = h('div', { class: 'st-tabs seg', role: 'tablist' });
    TABS.forEach(function (k) { bar.append(h('button', { type: 'button', role: 'tab', class: tab === k ? 'on' : '', 'aria-selected': String(tab === k), onclick: function () { tab = k; OS.render(); } }, _t('st.t.' + k), LOCKED.indexOf(k) >= 0 && !pro ? h('span', { class: 'pro-b sm', text: 'PRO' }) : null)); });
    if (tab === 'overview') { root.insertBefore(bar, root.children[1] || null); return; }
    while (root.children.length > 1) root.lastChild.remove();
    root.append(bar);
    if (!pro && LOCKED.indexOf(tab) >= 0) {
      if (tab === 'month') monthReflectFree(root); else if (tab === 'week') weekReflectFree(root);
      locked(root, tab === 'pomo' ? 'pomo' : 'stats'); return;
    }
    var A = agg();
    ({ week: weekPane, month: monthPane, year: yearPane, pomo: pomoPane }[tab])(root, A);
  };

  /* a Pomodoro statistics card under the timer itself */
  OS.on('rendered', function () {
    if ((location.hash || '').indexOf('#pomodoro') !== 0) return;
    var view = doc.querySelector('.view'); if (!view || view.querySelector('.pomo-stats')) return;
    var box = h('div', { class: 'pomo-stats' }), pro = OS.pro && OS.pro.is();
    if (pro) { var A = agg(); pomoPane(box, A, true); box.append(h('button', { type: 'button', class: 'btn', onclick: function () { tab = 'pomo'; OS.go('stats'); } }, _t('st.fullStats'))); }
    else {
      var td = U.today(), n = S().sessions.filter(function (x) { return x.src === 'pomodoro' && x.date === td; }).length;
      box.append(kpis([[_t('st.pomoToday'), N(n)]]), h('div', { class: 'st-teaser' }, h('span', { class: 'pro-b', text: 'PRO' }), h('p', { class: 'muted', text: _t('st.pomoLock') }), h('button', { type: 'button', class: 'btn primary', onclick: function () { OS.pro.paywall('pomo'); } }, '✦ ' + _t('pro.upgrade'))));
    }
    view.append(h('section', { class: 'card' }, h('div', { class: 'card-h' }, h('h2', { text: _t('st.pomoStats') })), box));
  });
  OS.statsAgg = agg;
  OS.statsTab = function (k) { if (TABS.indexOf(k) >= 0) tab = k; };
})();
