/* os-views.js: every page of دفتري, the private life dashboard */
(function () {
  'use strict';
  var PREV = window.OS.i18n.rtl ? '›' : '‹', NEXT = window.OS.i18n.rtl ? '‹' : '›';   /* previous/next arrows follow the reading direction */
  var TOUCH = !!(window.matchMedia && matchMedia('(pointer: coarse)').matches);
  var OS = window.OS, U = OS.u, h = U.h, svg = U.svg, V = OS.views;
  function S() { return OS.S; }
  var save = function () { OS.save(); };
  var rerender = function () { OS.render(); };

  /* ---------- shared bits ---------- */
  function areaChip(id) {
    var a = U.areaOf(id);
    return a ? h('span', { class: 'chip', style: { '--c': a.color } }, h('b'), a.name) : null;
  }
  function head(title, sub, actions) {
    return h('div', { class: 'vhead' }, h('div', null, h('h1', { text: title }), sub ? h('p', { class: 'sub', text: sub }) : null), h('div', { class: 'vact' }, actions || []));
  }
  function btn(label, fn, cls) { return h('button', { class: 'btn ' + (cls || ''), type: 'button', onclick: fn }, label); }
  OS.ui = { head: head, card: function () { return card.apply(null, arguments); }, stat: function () { return stat.apply(null, arguments); }, bar: function () { return bar.apply(null, arguments); }, barChart: function () { return barChart.apply(null, arguments); }, heatmap: function () { return heatmap.apply(null, arguments); } };
  function empty(msg, action) { return h('div', { class: 'empty' }, h('p', { text: msg }), action || null); }
  function card(title, body, extra) {
    return h('section', { class: 'card' }, title ? h('div', { class: 'card-h' }, h('h2', { text: title }), extra || null) : null, body);
  }
  function bar(pct, color) {
    return h('div', { class: 'bar' }, h('i', { style: { width: U.clamp(pct, 0, 100) + '%', background: color || '' } }));
  }
  function stat(label, value, sub, pct) {
    return h('div', { class: 'stat' }, h('span', { class: 'sl', text: label }), h('strong', { text: value }), sub ? h('small', { text: sub }) : null, pct != null ? bar(pct) : null);
  }
  function inlineAdd(placeholder, onAdd) {
    var inp = h('input', { type: 'text', dir: 'auto', placeholder: placeholder, 'aria-label': placeholder });
    function go() { var v = inp.value.trim(); if (!v) return; onAdd(v); }
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); go(); } });
    return h('div', { class: 'inline-add' }, inp, h('button', { class: 'btn primary', type: 'button', onclick: go }, _t('v.0001')));
  }
  function taskRow(t, ds) {
    var done = U.isDone(t, ds), proj = U.byId(S().projects, t.projectId), a = U.areaOf(t.areaId);
    var meta = h('span', { class: 'tmeta' });
    if (t.time) meta.append(h('span', { class: 'tag', text: t.time }));
    if (U.isRep(t)) meta.append(h('span', { class: 'tag', text: '↻' }));
    if (t.prio === 2) meta.append(h('span', { class: 'tag hot', text: _t('v.0002') })); else if (t.prio === 1) meta.append(h('span', { class: 'tag warm', text: _t('v.0003') }));
    if (t.est || t.spent) meta.append(h('span', { class: 'tag' + (t.est && t.spent > t.est ? ' hot' : ''), text: _t('v.0005',{spent:t.spent || 0, v:t.est ? '/' + t.est : ''}) }));
    if (proj) meta.append(h('span', { class: 'tag', text: proj.name }));
    if (t.date && ds && t.date !== ds && !U.isRep(t)) meta.append(h('span', { class: 'tag', text: U.nice(t.date) }));
    return h('div', { class: 'trow' + (done ? ' done' : ''), 'data-tid': t.id, 'data-ds': ds || t.date || '', style: a ? { '--c': a.color } : {} },
      h('button', { class: 'cb' + (done ? ' on' : ''), type: 'button', 'aria-label': done ? _t('v.0006') : _t('v.0007'), onclick: function () { U.toggleTask(t, ds || t.date || U.today()); rerender(); } }, done ? '✓' : ''),
      h('button', { class: 'tmain', type: 'button', onclick: function () { U.editTask(t); } }, h('span', { class: 'ttitle', text: t.title, dir: 'auto' }), meta),
      done ? null : h('button', { class: 'tplay', type: 'button', title: _t('tm.start'), 'aria-label': _t('tm.start'), onclick: function () { OS.pomo.focusTask(t.id); } }, '\u25B6'));
  }
  function barChart(data, opts) {
    opts = opts || {};
    var W = 600, H = opts.h || 150, pad = 22, n = data.length, max = Math.max.apply(null, data.map(function (d) { return d.v; }).concat([opts.min || 1]));
    var bw = (W - pad) / n, g = svg('svg', { viewBox: '0 0 ' + W + ' ' + (H + 22), class: 'chart', role: 'img', 'aria-label': opts.label || _t('v.0008') });
    [0.5, 1].forEach(function (f) { g.append(svg('line', { x1: 0, x2: W, y1: H - H * f * 0.9, y2: H - H * f * 0.9, class: 'grid' })); });
    data.forEach(function (d, i) {
      var bh = Math.max(d.v ? 3 : 0, (d.v / max) * H * 0.9), x = i * bw + 4;
      var r = svg('rect', { x: x, y: H - bh, width: Math.max(2, bw - 8), height: bh, rx: 3, class: 'bar-r' + (d.hi ? ' hi' : '') });
      r.append(svg('title', null, d.tip || (d.l + ': ' + d.v)));
      g.append(r);
      if (d.l != null && (n <= 16 || i % Math.ceil(n / 12) === 0)) g.append(svg('text', { x: x + (bw - 8) / 2, y: H + 15, class: 'ax', 'text-anchor': 'middle' }, d.l));
    });
    return g;
  }
  /* activity grid: one column per week, one row per weekday, so every row has the same number of cells; days that have not happened yet stay as faint placeholders */
  function heatmap(map, weeks, unit) {
    var end = U.today(), start = U.weekStart(U.addDays(end, -(weeks - 1) * 7)), max = 1, cells = [], lbl = [], dn = [_t('v.0009'), _t('v.0010'), _t('v.0011'), _t('v.0012'), _t('v.0013'), _t('v.0014'), _t('v.0015')];
    Object.keys(map).forEach(function (k) { if (map[k] > max) max = map[k]; });
    var grid = h('div', { class: 'hm-grid', style: { gridTemplateColumns: 'repeat(' + weeks + ', 1fr)' } }), months = h('div', { class: 'hm-months', style: { gridTemplateColumns: 'repeat(' + weeks + ', 1fr)' } }), lastM = -1;
    for (var w = 0; w < weeks; w++) {
      var ws = U.addDays(start, w * 7), mo = U.parse(ws).getMonth();
      months.append(h('span', { style: { gridColumn: String(w + 1) }, text: mo !== lastM ? OS.i18n.date(U.parse(ws), { month: 'short' }) : '' })); lastM = mo;
      for (var d = 0; d < 7; d++) {
        var ds = U.addDays(start, w * 7 + d), c;
        if (ds > end) c = h('i', { class: 'hmc fut', style: { gridColumn: String(w + 1), gridRow: String(d + 1) } });
        else {
          var v = map[ds] || 0, lvl = v ? Math.min(4, Math.ceil(v / max * 4)) : 0;
          c = h('i', { class: 'hmc l' + lvl + (ds === end ? ' today' : ''), title: U.nice(ds) + ': ' + (unit === 'min' ? U.fmtMin(v) : v), style: { gridColumn: String(w + 1), gridRow: String(d + 1) } });
        }
        grid.append(c);
      }
    }
    for (var r = 0; r < 7; r++) lbl.push(h('span', { text: r % 2 === 0 ? dn[U.parse(U.addDays(start, r)).getDay()] : '' }));
    var legend = h('div', { class: 'hm-legend' }, h('span', { text: _t('v.0016') }), h('i', { class: 'hmc l0' }), h('i', { class: 'hmc l1' }), h('i', { class: 'hmc l2' }), h('i', { class: 'hmc l3' }), h('i', { class: 'hmc l4' }), h('span', { text: _t('v.0017') }));
    return h('div', { class: 'hm', style: { maxWidth: (weeks * 26 + 64) + 'px' } }, h('div', { class: 'hm-body' }, h('div', { class: 'hm-days' }, lbl), h('div', { class: 'hm-main' }, months, grid)), legend);
  }
  function areaDonutList(counts) {
    var total = 0; Object.keys(counts).forEach(function (k) { total += counts[k]; });
    var box = h('div', { class: 'bars-list' });
    S().areas.concat([{ id: '', name: _t('v.0018'), color: '#8EA0B0' }]).forEach(function (a) {
      var v = counts[a.id] || 0; if (!v) return;
      box.append(h('div', { class: 'brow' }, h('span', { class: 'bl' }, h('b', { style: { background: a.color } }), a.name), bar(v / total * 100, a.color), h('span', { class: 'bv', text: v })));
    });
    if (!total) box.append(h('p', { class: 'muted', text: _t('v.0019') }));
    return box;
  }


  /* ---------- year / week widgets ---------- */
  function weekStrip(compact) {
    var T = U.timeInfo(), mm = U.minutesByDay(), box = h('div', { class: 'wstrip' + (compact ? ' compact' : '') });
    box.style.setProperty('--n', T.weeks); box.style.setProperty('--m', Math.ceil(T.weeks / 2)); box.style.setProperty('--q', Math.ceil(T.weeks / 4));
    for (var i = 1; i <= T.weeks; i++) {
      var st = U.addDays(U.isoMonday(T.weekYear, i), -2), m = 0;
      for (var d = 0; d < 7; d++) m += mm[U.addDays(st, d)] || 0;
      var lvl = m ? Math.min(4, Math.ceil(m / 300)) : 0;
      box.append(h('button', { class: 'wc ' + (i < T.week ? 'past' : i === T.week ? 'cur' : 'fut') + ' l' + lvl, type: 'button', title: _t('v.0021',{i:i, nice:U.nice(st), v:m ? ' · ' + U.fmtMin(m) : ''}), 'aria-label': _t('v.0022',{i:i}),
        onclick: (function (s) { return function () { OS.go('review/' + s); }; })(st) }, compact ? '' : (i === 1 || i % 4 === 0 || i === T.week ? String(i) : '')));
    }
    return box;
  }
  function miniBar(label, pct) { return h('div', { class: 'mb2' }, h('span', { text: label }), bar(pct), h('b', { text: U.num(pct, 0) + '%' })); }
  function yearCard() {
    var T = U.timeInfo();
    return h('section', { class: 'card yearc' },
      h('div', { class: 'yc-top' },
        h('div', null, h('div', { class: 'yc-big' }, h('b', { text: String(T.year) }), h('span', { text: _t('v.0025',{week:T.week, weeks:T.weeks}) })), h('small', { class: 'muted', text: _t('v.0029',{doy:T.doy, days:T.days, left:T.left}) })),
        h('div', { class: 'yc-pct' }, h('b', { text: U.num(T.pct, 1) + '%' }), h('small', { text: _t('v.0030') }))),
      h('div', { class: 'bar thick' }, h('i', { style: { width: T.pct.toFixed(1) + '%' } })),
      h('div', { class: 'yc-mini' }, miniBar(_t('v.0031'), T.weekPct), miniBar(T.month, T.monthPct)),
      weekStrip(true));
  }
  function backupBanner() {
    var st = S().settings, has = S().tasks.length || S().sessions.length || S().notes.length, age = (Date.now() - (st.lastBackup || S().created || Date.now())) / 864e5;
    var local = !(OS.sync && OS.sync.user && OS.sync.user());
    if (!has || age < (local ? 3 : 7)) return null;
    return h('div', { class: 'banner' }, h('span', { text: local ? _t('bk.local', { age: OS.i18n.num(Math.floor(age)) }) : _t('v.0034',{age:Math.floor(age)}) }), btn(_t('v.0035'), function () { OS.go('settings'); }, 'primary'));
  }
  function pickFocus(td) {
    var cur = (S().focus[td] || []).slice(), seen = {}, cands = [];
    U.tasksOn(td).concat(U.overdue(), S().tasks.filter(function (t) { return !U.isRep(t) && !t.date && t.status !== 'done' && U.surfaced(t); })).forEach(function (t) {
      if (!seen[t.id] && !U.isDone(t, td)) { seen[t.id] = 1; cands.push(t); }
    });
    var box = h('div', { class: 'tlist' });
    if (!cands.length) box.append(h('p', { class: 'muted', text: _t('v.0036') }));
    cands.forEach(function (t) {
      var cb = h('input', { type: 'checkbox' }); cb.checked = cur.indexOf(t.id) > -1;
      cb.addEventListener('change', function () {
        if (cb.checked) { if (cur.length >= 3) { cb.checked = false; U.toast(_t('v.0037')); return; } cur.push(t.id); } else cur.splice(cur.indexOf(t.id), 1);
      });
      box.append(h('label', { class: 'pick' }, cb, h('span', { text: t.title, dir: 'auto' })));
    });
    U.modal(_t('v.0038'), box, [{ label: _t('v.0039'), cls: 'primary', fn: function () {
      S().focus[td] = cur;
      Object.keys(S().focus).forEach(function (k) { if (k < U.addDays(td, -60)) delete S().focus[k]; });
      save(); rerender();
    } }], { noFocus: true });
  }
  function focusCard(td) {
    var ids = (S().focus[td] || []).filter(function (id) { return U.byId(S().tasks, id); }), box = h('div', { class: 'tlist' });
    ids.forEach(function (id) { box.append(taskRow(U.byId(S().tasks, id), td)); });
    if (!ids.length) box.append(h('p', { class: 'muted', text: _t('v.0040') }));
    return card(_t('v.0038'), box, btn(ids.length ? _t('v.0041') : _t('v.0042'), function () { pickFocus(td); }));
  }
  /* ---------- the "spirit" of the day: a line, an intention, a thank-you, and your purpose ---------- */
  function soulCard(td) {
    var Q = S().quotes || [], cur = S().mood[td] || {}, off = (S().quoteOff || 0);
    var doy = Math.floor((U.parse(td) - new Date(U.parse(td).getFullYear(), 0, 0)) / 864e5);
    var q = Q.length ? Q[(doy + off) % Q.length] : '';
    function field(label, key, ph) {
      var i = h('input', { type: 'text', dir: 'auto', placeholder: ph, value: cur[key] || '', 'aria-label': label });
      i.addEventListener('change', function () { var o = S().mood[td] || (S().mood[td] = {}); o[key] = i.value.trim(); save(); });
      return h('label', { class: 'field' }, h('span', { text: label }), i);
    }
    var P = S().purpose || {}, vals = (P.values || []).map(function (x) { return h('span', { class: 'val', text: x, dir: 'auto' }); });
    return h('section', { class: 'card soul' },
      q ? h('blockquote', { class: 'quote', dir: 'auto' }, h('p', { text: q }), h('button', { class: 'mini', type: 'button', onclick: function () { S().quoteOff = (S().quoteOff || 0) + 1; save(); rerender(); } }, _t('v.0043'))) : null,
      h('div', { class: 'fgrid' }, field(_t('v.0044'), 'intent', _t('v.0045')), field(_t('v.0046'), 'grat', _t('v.0047'))),
      h('div', { class: 'purpose' }, h('div', { class: 'ph' }, h('b', { text: _t('v.0048') }), h('button', { class: 'mini', type: 'button', onclick: editPurpose }, P.mission ? _t('v.0049') : _t('v.0050'))),
        P.mission ? h('p', { text: P.mission, dir: 'auto' }) : h('p', { class: 'muted', text: _t('v.0051') }),
        vals.length ? h('div', { class: 'vals' }, vals) : null));
  }
  function editPurpose() {
    var P = S().purpose || (S().purpose = { mission: '', values: [] });
    U.form(_t('v.0052'), [{ k: 'mission', label: _t('v.0053'), type: 'textarea', rows: 3, full: true, placeholder: _t('v.0054') }, { k: 'values', label: _t('v.0055'), full: true, placeholder: _t('v.0056') }],
      { mission: P.mission, values: (P.values || []).join(_t('v.0057') + ' ') }, function (o) {
        P.mission = o.mission; P.values = o.values.split(/[،,]/).map(function (x) { return x.trim(); }).filter(Boolean); save(); rerender();
      });
  }
  function moodCard(td) {
    var cur = S().mood[td] || {};
    function row(label, key, icons) {
      var g = h('div', { class: 'mbtns' });
      icons.forEach(function (ic, i) {
        g.append(h('button', { class: 'mb' + (cur[key] === i + 1 ? ' on' : ''), type: 'button', 'aria-label': label + ' ' + (i + 1), 'aria-pressed': String(cur[key] === i + 1), onclick: function () {
          var o = S().mood[td] || (S().mood[td] = {}); o[key] = o[key] === i + 1 ? 0 : i + 1; save(); rerender();
        } }, ic));
      });
      return h('div', { class: 'mrow' }, h('span', { text: label }), g);
    }
    var note = h('input', { type: 'text', dir: 'auto', placeholder: _t('v.0058'), value: cur.note || '' });
    note.addEventListener('change', function () { var o = S().mood[td] || (S().mood[td] = {}); o.note = note.value.trim(); save(); });
    return card(_t('v.0059'), h('div', { class: 'mood' }, row(_t('v.0060'), 'mood', ['😞', '😕', '😐', '🙂', '😄']), row(_t('v.0061'), 'energy', ['1', '2', '3', '4', '5']), note));
  }

  /* ================= TODAY ================= */
  /* ---- Today focus: the few things that matter first, with calm progress ---- */
  var todayAll = false;
  function focusTop(td, tasks, od) {
    var open = od.concat(tasks.filter(function (t) { return !U.isDone(t, td); }));
    var rank = function (t) { return (t.prio || 0) * 10 + (t.date && t.date < td ? 5 : 0); };
    var top = open.map(function (t, i) { return { t: t, i: i }; }).sort(function (a, b) { return rank(b.t) - rank(a.t) || a.i - b.i; }).slice(0, 3).map(function (x) { return x.t; });
    var total = tasks.length, done = tasks.filter(function (t) { return U.isDone(t, td); }).length;
    var body = h('div', { class: 'focus-top' });
    if (!top.length) {
      body.append(h('p', { class: 'muted', text: total ? _t('foc.allDone') : _t('foc.empty') }));
    } else {
      var list = h('div', { class: 'tlist' }); top.forEach(function (t) { list.append(taskRow(t, t.date && t.date < td ? t.date : td)); }); body.append(list);
    }
    if (total) body.append(h('div', { class: 'calm' }, bar(total ? done / total * 100 : 0), h('small', { class: 'muted', text: _t('foc.progress', { done: done, total: total }) })));
    var qin = h('input', { class: 'foc-in', type: 'text', maxlength: 140, dir: 'auto', placeholder: _t('foc.add'), 'aria-label': _t('foc.add'), enterkeyhint: 'done' });
    qin.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' || e.isComposing) return;
      var v = qin.value.trim(); if (!v) return;
      e.preventDefault(); var q = OS.parseQuick(v); U.addTask({ title: q.title, date: q.date || td, time: q.time, prio: q.prio }); save(); U.toast(_t('foc.saved')); rerender();
    });
    var qh = h('div', { class: 'foc-chips' }); OS.quickHint(qin, qh);
    body.append(h('div', { class: 'foc-add' }, qin), qh);
    return card(_t('foc.title'), body, h('small', { class: 'muted', text: _t('foc.sub') }));
  }
  /* ---- Today's scratchpad: free text tied to the date; any line becomes a task ---- */
  function scratchCard(td) {
    var sc = S().scratch, ta = h('textarea', { class: 'scratch', rows: 5, dir: 'auto', maxlength: 20000, placeholder: _t('sc.ph'), 'aria-label': _t('sc.title') });
    ta.value = sc[td] || '';
    var tpls = h('div', { class: 'tpls' });
    [['meeting', _t('sc.tMeeting'), _t('sc.bMeeting')], ['review', _t('sc.tReview'), _t('sc.bReview')], ['idea', _t('sc.tIdea'), _t('sc.bIdea')]].forEach(function (x) {
      tpls.append(h('button', { class: 'mini', type: 'button', onclick: function () {
        var v = ta.value, add = x[2]; ta.value = v && !/\n$/.test(v) ? v + '\n' + add : v + add;
        ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); ta.dispatchEvent(new Event('input'));
      } }, '+ ' + x[1]));
    });
    var lines = h('div', { class: 'nlines' });
    function paintLines() {
      lines.textContent = '';
      String(ta.value || '').split('\n').forEach(function (l) {
        if (!l.trim()) return;
        lines.append(h('div', { class: 'nline' }, h('span', { text: l, dir: 'auto' }),
          h('button', { class: 'mini nl-btn', type: 'button', title: _t('nl.title'), 'aria-label': _t('nl.title'), onclick: function () { lineToTask(l); } }, '+ ' + _t('nl.toTask'))));
      });
    }
    var tm = 0;
    function commit() { clearTimeout(tm); var v = ta.value; if ((sc[td] || '') === v) return; if (v.trim()) sc[td] = v; else delete sc[td]; save(); }
    ta.addEventListener('input', function () { clearTimeout(tm); tm = setTimeout(commit, 600); });
    ta.addEventListener('blur', function () { commit(); paintLines(); });
    ta.addEventListener('focus', function () { lines.textContent = ''; });
    paintLines();
    return card(_t('sc.title'), h('div', null, ta, tpls, lines), h('small', { class: 'muted', text: _t('sc.sub') }));
  }
  /* ---- overdue tasks: one tap moves each to today or next week ---- */
  function triageCard(td, od) {
    var list = h('div', { class: 'triage' }), nextWeek = U.addDays(U.weekStart(td), 7);
    function move(t, to) { if (U.isRep(t)) return; t.date = to; save(); U.toast(_t('tg.moved')); rerender(); }
    od.filter(function (t) { return !U.isRep(t); }).slice(0, 8).forEach(function (t) {
      list.append(h('div', { class: 'tg-row' }, h('span', { class: 'tg-t', text: t.title, dir: 'auto' }),
        h('span', { class: 'tg-b' }, h('button', { class: 'mini', type: 'button', onclick: function () { move(t, td); } }, _t('tg.today')),
          h('button', { class: 'mini', type: 'button', onclick: function () { move(t, nextWeek); } }, _t('tg.next')))));
    });
    if (!list.children.length) return h('span');
    return card(_t('tg.title', { n: od.length }), list, h('small', { class: 'muted', text: _t('tg.sub') }));
  }
  /* ---- Recall queue: a calm look at older notes that were not opened lately ---- */
  var RECALL_DAYS = 14;
  function recallCard() {
    var now = Date.now(), old = S().notes.filter(function (n) { return n.kind === 'note' && now - (n.seen || n.at || 0) > RECALL_DAYS * 864e5; })
      .sort(function (a, b) { return (a.seen || a.at) - (b.seen || b.at); }).slice(0, 2);
    if (!old.length) return null;
    var box = h('div', { class: 'recall' });
    old.forEach(function (n) {
      var text = String(n.text || '').replace(/\s+/g, ' ').trim().slice(0, 160);
      box.append(h('div', { class: 'rc-row' },
        h('div', { class: 'rc-t' }, n.title ? h('b', { text: n.title, dir: 'auto' }) : null, h('p', { text: text, dir: 'auto' })),
        h('span', { class: 'rc-b' },
          h('button', { class: 'mini', type: 'button', onclick: function () { readNote(n); } }, _t('rc.read')),
          h('button', { class: 'mini', type: 'button', onclick: function () { n.seen = Date.now(); save(); rerender(); } }, _t('rc.done')))));
    });
    return card(_t('rc.title'), box, h('small', { class: 'muted', text: _t('rc.sub') }));
  }
  /* ---- Focus reader: one note, large and quiet ---- */
  function readNote(n) {
    if (document.querySelector('.reader')) return;
    n.seen = Date.now(); save();
    var prev = document.activeElement;
    var close = h('button', { class: 'btn', type: 'button', 'aria-label': _t('rd.close') }, _t('rd.close'));
    var el = h('div', { class: 'reader', role: 'dialog', 'aria-modal': 'true', 'aria-label': _t('rd.title') },
      h('div', { class: 'rd-box' }, h('div', { class: 'rd-bar' }, h('small', { class: 'muted', text: OS.i18n.date(n.at) }), close),
        n.title ? h('h1', { text: n.title, dir: 'auto' }) : null, h('div', { class: 'rd-body', dir: 'auto', text: n.text })));
    function end() { el.remove(); document.removeEventListener('keydown', onKey, true); if (prev && prev.focus) { try { prev.focus(); } catch (e) { /* ignore */ } } }
    function onKey(e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); end(); } }
    close.addEventListener('click', end); el.addEventListener('mousedown', function (e) { if (e.target === el) end(); });
    document.addEventListener('keydown', onKey, true);
    document.body.append(el); close.focus();
  }
  OS.readNote = readNote;
  var TAG_RE = /(^|[\s(])#([\p{L}\p{N}_-]{2,30})/gu;
  function tagsOf(n) {
    var out = [], seen = {}, m; TAG_RE.lastIndex = 0;
    var txt = (n.title || '') + ' ' + (n.text || '');
    while ((m = TAG_RE.exec(txt))) { var k = m[2].toLowerCase(); if (!seen[k]) { seen[k] = 1; out.push(k); } }
    return out;
  }
  /* ---- a note line becomes a task (choose date and area) ---- */
  function lineToTask(line) {
    var title = line.replace(/^\s*(?:[-*\u2022]|\[[ xX]?\]|\d+[.)])\s*/, '').trim().slice(0, 140);
    var areas = [['', _t('c.0144')]].concat(S().areas.map(function (a) { return [a.id, a.name]; }));
    U.form(_t('nl.title'), [{ k: 'title', label: _t('c.0147'), full: true }, { k: 'date', label: _t('nl.date'), type: 'date' }, { k: 'areaId', label: _t('nl.area'), type: 'select', options: areas }],
      { title: title, date: U.today(), areaId: '' }, function (o) {
        if (!String(o.title || '').trim()) return false;
        U.addTask({ title: o.title.trim(), date: o.date || '', areaId: o.areaId || '' }); save(); U.toast(_t('nl.created')); rerender();
      });
  }
  function noteBody(n) {
    var lines = String(n.text || '').split('\n');
    if (n.kind === 'dump' || lines.filter(function (l) { return l.trim(); }).length < 2) return h('p', { text: n.text, dir: 'auto' });
    var box = h('div', { class: 'nlines' });
    lines.forEach(function (l) {
      if (!l.trim()) { box.append(h('div', { class: 'nline gap' })); return; }
      box.append(h('div', { class: 'nline' }, h('span', { text: l, dir: 'auto' }),
        h('button', { class: 'mini nl-btn', type: 'button', title: _t('nl.title'), 'aria-label': _t('nl.title'), onclick: function () { lineToTask(l); } }, '+ ' + _t('nl.toTask'))));
    });
    return box;
  }

  /* ---- three rings: tasks, habits and learning time for today ---- */
  function ringsCard(td, tasksDone, tasksAll, habDone, habAll, mins, goal, pomos, od) {
    var R = [[54, tasksAll ? tasksDone / tasksAll : 0, 'rg1'], [41, habAll ? habDone / habAll : 0, 'rg2'], [28, goal ? Math.min(1, mins / goal) : 0, 'rg3']];
    var anim = !(OS.fx && !OS.fx.fresh()), g = svg('svg', { viewBox: '0 0 120 120', class: 'rings', role: 'img', 'aria-label': _t('rg.title') });
    R.forEach(function (r) {
      var C = 2 * Math.PI * r[0], off = C * (1 - Math.min(1, r[1]));
      var fg = svg('circle', { cx: 60, cy: 60, r: r[0], class: 'rg-fg ' + r[2], 'stroke-dasharray': C.toFixed(1), 'stroke-dashoffset': (anim ? C : off).toFixed(1), transform: 'rotate(-90 60 60)' });
      g.append(svg('circle', { cx: 60, cy: 60, r: r[0], class: 'rg-bg' }), fg);
      if (anim) setTimeout(function () { fg.setAttribute('stroke-dashoffset', off.toFixed(1)); }, 60);
    });
    var avg = Math.round((R[0][1] + R[1][1] + R[2][1]) / 3 * 100);
    var wrap = h('div', { class: 'rg-dial' }, g, h('div', { class: 'rg-c' }, h('b', { text: OS.i18n.num(avg) + '%' })));
    function row(cls, label, val, sub) { return h('div', { class: 'rg-row' }, h('i', { class: 'rg-dot ' + cls }), h('div', null, h('span', { class: 'rg-l', text: label }), h('b', { class: 'rg-v', text: val }), sub ? h('small', { class: 'muted rg-s', text: sub }) : null)); }
    var legend = h('div', { class: 'rg-leg' },
      row('rg1', _t('v.0068'), tasksDone + ' / ' + tasksAll, od ? _t('v.0070', { odCount: od }) : _t('v.0071')),
      row('rg2', _t('v.0072'), habDone + ' / ' + habAll),
      row('rg3', _t('v.0073'), U.fmtMin(mins), _t('v.0075', { fmtMin: U.fmtMin(goal) })),
      h('small', { class: 'muted rg-pomo', text: _t('v.0076') + ': ' + OS.i18n.num(pomos) }));
    var mm = U.minutesByDay(), days = [], mx = Math.max(goal || 1, 1);
    for (var i = 6; i >= 0; i--) { var d = U.addDays(td, -i); days.push([d, mm[d] || 0]); days.forEach(function (x) { mx = Math.max(mx, x[1]); }); }
    var wk = h('div', { class: 'rg-week', role: 'img', 'aria-label': _t('rg.week') }, h('small', { class: 'muted', text: _t('rg.week') }), h('div', { class: 'rg-bars' }));
    days.forEach(function (x, i) {
      var dow = new Date(x[0] + 'T00:00:00').getDay();
      wk.lastChild.append(h('div', { class: 'rg-b' + (x[0] === td ? ' cur' : '') }, h('i', { style: { '--h': Math.max(4, Math.round(x[1] / mx * 100)) + '%', '--i': i }, title: U.fmtMin(x[1]) }), h('span', { text: (OS.i18n.DAYS_S[dow] || '').slice(0, 3) })));
    });
    return h('div', { class: 'card rg-card' }, h('div', { class: 'rg-body' }, wrap, legend, wk));
  }
  function activityDays() {
    var A = {}, D = S();
    function m(d) { if (d) A[String(d).slice(0, 10)] = 1; }
    D.tasks.forEach(function (t) { if (t.doneAt) m(typeof t.doneAt === 'number' ? new Date(t.doneAt).toISOString().slice(0, 10) : t.doneAt); (t.doneDates || []).forEach(m); });
    D.habits.forEach(function (x) { Object.keys(x.log || {}).forEach(m); });
    D.sessions.forEach(function (x) { m(x.date); });
    (D.notes || []).forEach(function (n) { if (n.at) m(new Date(n.at).toISOString().slice(0, 10)); });
    Object.keys(D.scratch || {}).forEach(function (k) { if (D.scratch[k]) m(k); });
    return A;
  }
  function streakCard(td) {
    var A = activityDays(), cur = 0, best = 0, run = 0, i, d, all = Object.keys(A).sort();
    d = A[td] ? td : U.addDays(td, -1);
    while (A[d]) { cur++; d = U.addDays(d, -1); }
    all.forEach(function (k, j) { run = (j && U.addDays(all[j - 1], 1) === k) ? run + 1 : 1; if (run > best) best = run; });
    var cells = h('div', { class: 'sk-grid', role: 'img', 'aria-label': _t('sk.last28') });
    for (i = 27; i >= 0; i--) { d = U.addDays(td, -i); cells.append(h('i', { class: (A[d] ? 'on ' : '') + (d === td ? 'cur' : ''), style: { '--i': 27 - i }, title: U.nice(d) })); }
    var act28 = 0; for (i = 0; i < 28; i++) if (A[U.addDays(td, -i)]) act28++;
    var msg = A[td] ? (cur >= 7 ? _t('sk.m7') : _t('sk.mDone')) : (cur > 0 ? _t('sk.mKeep', { n: OS.i18n.num(cur) }) : _t('sk.mStart'));
    var flame = h('div', { class: 'sk-flame' + (cur > 0 ? ' lit' : ''), 'aria-hidden': 'true' }, h('b', { text: OS.i18n.num(cur) }), h('small', { text: _t('sk.days') }));
    return h('div', { class: 'card sk-card' }, flame,
      h('div', { class: 'sk-mid' }, h('h3', { text: _t('sk.title') }), h('p', { class: 'sk-msg', text: msg }), h('small', { class: 'muted', text: _t('sk.best', { n: OS.i18n.num(best) }) + ' \u00B7 ' + _t('sk.act', { n: OS.i18n.num(act28) }) })),
      cells,
      A[td] ? null : btn(_t('sk.write'), function () { var el = document.querySelector('.scratch textarea, .scr textarea, textarea'); if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); el.focus(); } else U.capture(); }, 'primary'));
  }
  V.today = function (root) {
    var td = U.today(), hr = new Date().getHours();
    var greet = hr < 12 ? _t('v.0062') : _t('v.0063');
    var tasks = U.tasksOn(td), od = U.overdue();
    var doneN = tasks.filter(function (t) { return U.isDone(t, td); }).length;
    var mins = U.skillMinutes(null, td, td), goal = S().settings.dailyGoal || 120;
    var hb = S().habits, hbDone = hb.filter(function (x) { return x.log[td]; }).length;
    var pomos = S().sessions.filter(function (x) { return x.date === td && x.src === 'pomodoro'; }).length;
    var pf = S().profile || {};
    var hd0 = head(greet + (pf.name ? ' ' + _t('v.0065',{name:pf.name}) : ''), U.nice(td), [btn(_t('v.0067'), function () { U.openStudy(); }, 'primary')]);
    (function () { var left = hd0.firstChild, inner = h('div', null); while (left.firstChild) inner.append(left.firstChild); left.classList.add('greet'); left.append(avatar(56), inner); })();
    root.append(hd0);
    var bb = backupBanner(); if (bb) root.append(bb);
    root.append(focusTop(td, tasks, od));
    if (od.length) root.append(triageCard(td, od));
    root.append(ringsCard(td, doneN, tasks.length, hbDone, hb.length, mins, goal, pomos, od.length));
    root.append(streakCard(td));

    var left = h('div', { class: 'col' }), right = h('div', { class: 'col' });
    var list = h('div', { class: 'tlist' });
    if (od.length) { list.append(h('h3', { class: 'gh bad', text: _t('v.0069') })); od.forEach(function (t) { list.append(taskRow(t, t.date)); }); list.append(h('h3', { class: 'gh', text: _t('v.0026') })); }
    if (!tasks.length) list.append(empty(_t('v.0078')));
    (todayAll ? tasks : tasks.slice(0, 6)).forEach(function (t) { list.append(taskRow(t, td)); });
    if (tasks.length > 6) list.append(btn(todayAll ? _t('foc.showLess') : _t('foc.showAll', { n: tasks.length }), function () { todayAll = !todayAll; rerender(); }));
    left.append(soulCard(td));
    left.append(focusCard(td));
    left.append(card(_t('v.0068'), h('div', null, list, inlineAdd(_t('v.0079'), function (v) { var q = OS.parseQuick(v); U.addTask({ title: q.title, date: q.date || td, time: q.time, prio: q.prio }); rerender(); }))));

    var hl = h('div', { class: 'hlist' });
    if (!hb.length) hl.append(empty(_t('v.0080'), btn(_t('v.0081'), function () { OS.go('habits'); })));
    hb.forEach(function (x) {
      var on = !!x.log[td];
      hl.append(h('button', { class: 'hpill' + (on ? ' on' : ''), type: 'button', onclick: function () { if (on) delete x.log[td]; else x.log[td] = 1; save(); rerender(); } }, h('i', { text: on ? '✓' : '' }), h('span', { text: x.name, dir: 'auto' }), h('small', { text: U.habitStreak(x) ? '🔥' + U.habitStreak(x) : '' })));
    });
    right.append(moodCard(td));
    right.append(dayCard(td));
    right.append(scoreMini(td));
    right.append(card(_t('v.0082'), hl));

    var P = S().pomo, pc = h('div', { class: 'pmini' }, h('div', { class: 'pclock', id: 'mini-clock', text: OS.pomo.clock(OS.pomo.left()) }), h('div', { class: 'pbtns' },
      btn(P.running ? _t('v.0083') : _t('v.0084'), function () { if (P.running) OS.pomo.pause(); else OS.pomo.start(); rerender(); }, 'primary'), btn(_t('v.0085'), function () { OS.go('pomodoro'); })));
    OS.tickHook = { el: pc, fn: function () { var c = U.$('#mini-clock'); if (c) c.textContent = OS.pomo.clock(OS.pomo.left()); } };
    right.append(card(_t('v.0086'), pc));

    right.append(scratchCard(td));
    var rq = recallCard(); if (rq) right.append(rq);
    var ta = h('textarea', { rows: 2, dir: 'auto', placeholder: _t('v.0089',{v:''}) });
    function dump() { var v = ta.value.trim(); if (!v) return; S().notes.unshift({ id: U.uid(), kind: 'dump', text: v, at: Date.now() }); save(); ta.value = ''; U.toast(_t('v.0090')); }
    ta.addEventListener('keydown', function (e) { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); dump(); } });
    right.append(card(_t('v.0091'), h('div', null, ta, h('div', { class: 'row-end' }, btn(_t('v.0092'), dump)))));

    var up = [];
    for (var i = 1; i <= 7; i++) { var d = U.addDays(td, i), n = U.tasksOn(d).length; if (n) up.push(h('button', { class: 'uprow', type: 'button', onclick: function (ds) { return function () { OS.go('calendar/' + ds); }; }(d) }, h('span', { text: U.nice(d) }), h('b', { text: _t('v.0093',{n:n}) }))); }
    right.append(card(_t('v.0094'), up.length ? h('div', { class: 'uplist' }, up) : h('p', { class: 'muted', text: _t('v.0095') })));
    root.append(h('div', { class: 'two' }, left, right));
  };

  /* ================= CALENDAR ================= */
  var cal = { mode: 'month', date: null };
  V.calendar = function (root, arg) {
    if (arg && /^\d{4}-\d{2}-\d{2}$/.test(arg)) { cal.date = arg; cal.mode = 'week'; }
    if (!cal.date) cal.date = U.today();
    var td = U.today(), cur = U.parse(cal.date);
    var title = cal.mode === 'month' ? U.MONTHS[cur.getMonth()] + ' ' + cur.getFullYear() : _t('v.0096',{v:U.weekNo(cal.date)[1], nice:U.nice(U.weekStart(cal.date))});
    function step(n) {
      var d = U.parse(cal.date);
      if (cal.mode === 'month') { d.setDate(1); d.setMonth(d.getMonth() + n); } else d.setDate(d.getDate() + 7 * n);
      cal.date = U.ymd(d); rerender();
    }
    root.append(head(_t('v.0097'), title, [
      h('div', { class: 'seg' }, btn(_t('v.0098'), function () { cal.mode = 'month'; rerender(); }, cal.mode === 'month' ? 'on' : ''), btn(_t('v.0020'), function () { cal.mode = 'week'; rerender(); }, cal.mode === 'week' ? 'on' : '')),
      btn(PREV, function () { step(-1); }, 'ic'), btn(_t('v.0026'), function () { cal.date = td; rerender(); }), btn(NEXT, function () { step(1); }, 'ic'), btn(_t('v.0066'), function () { U.quickAdd('task'); }, 'primary')]));
    var hdr = h('div', { class: 'cal-h' });
    U.weekOrder().forEach(function (d) { hdr.append(h('span', { text: U.DAYS[d] })); });
    var grid = h('div', { class: 'cal-g ' + cal.mode });
    var start, count;
    if (cal.mode === 'month') { var f = U.parse(cal.date); f.setDate(1); start = U.weekStart(U.ymd(f)); var last = new Date(f.getFullYear(), f.getMonth() + 1, 0); count = Math.ceil((Math.round((last - U.parse(start)) / 864e5) + 1) / 7) * 7; }
    else { start = U.weekStart(cal.date); count = 7; }
    var mins = U.minutesByDay();
    for (var i = 0; i < count; i++) {
      var ds = U.addDays(start, i), d = U.parse(ds), ts = U.tasksOn(ds);
      var out = cal.mode === 'month' && d.getMonth() !== cur.getMonth();
      var cell = h('div', { class: 'cell' + (ds === td ? ' today' : '') + (out ? ' out' : ''), tabindex: 0, role: 'button', 'aria-label': U.nice(ds), onclick: function (x) { return function () { dayModal(x); }; }(ds), onkeydown: function (x) { return function (e) { if (e.key === 'Enter') dayModal(x); }; }(ds) },
        h('div', { class: 'cn' }, h('b', { text: d.getDate() }), mins[ds] ? h('small', { text: U.fmtMin(mins[ds]) }) : null));
      if (cal.mode === 'month' && i % 7 === 0) cell.append(h('span', { class: 'wk', text: _t('v.0100',{v:U.weekNo(ds)[1]}) }));
      var max = cal.mode === 'week' ? 12 : 3;
      ts.slice(0, max).forEach(function (t) {
        var a = U.areaOf(t.areaId);
        cell.append(h('div', { class: 'cchip' + (U.isDone(t, ds) ? ' done' : ''), style: { '--c': a ? a.color : 'var(--accent)' } }, (t.time ? t.time + ' ' : '') + t.title));
      });
      if (ts.length > max) cell.append(h('div', { class: 'more', text: '+' + (ts.length - max) }));
      grid.append(cell);
    }
    root.append(h('div', { class: 'calwrap' }, hdr, grid));
  };
  function dayModal(ds) {
    var box = h('div');
    function draw() {
      box.textContent = '';
      if (ds <= U.today() && OS.ins) box.append(h('details', { class: 'selfrate', open: ds === U.today() }, h('summary', { text: _t('v.0101') }), dayBox(ds)));
      var ts = U.tasksOn(ds);
      var l = h('div', { class: 'tlist' });
      if (!ts.length) l.append(h('p', { class: 'muted', text: _t('v.0102') }));
      ts.forEach(function (t) {
        var done = U.isDone(t, ds);
        l.append(h('div', { class: 'trow' + (done ? ' done' : '') },
          h('button', { class: 'cb' + (done ? ' on' : ''), type: 'button', onclick: function () { U.toggleTask(t, ds); draw(); rerender(); } }, done ? '✓' : ''),
          h('button', { class: 'tmain', type: 'button', onclick: function () { dlg.close(); U.editTask(t); } }, h('span', { class: 'ttitle', text: t.title, dir: 'auto' }), t.time ? h('span', { class: 'tmeta' }, h('span', { class: 'tag', text: t.time })) : null)));
      });
      var m = U.skillMinutes(null, ds, ds);
      box.append(l);
      if (m) box.append(h('p', { class: 'muted', text: _t('v.0104',{fmtMin:U.fmtMin(m)}) }));
      box.append(inlineAdd(_t('v.0105'), function (v) { U.addTask({ title: v, date: ds }); draw(); rerender(); }));
    }
    draw();
    var dlg = U.modal(U.nice(ds), box, [], { noFocus: true });
  }

  /* ================= TASKS ================= */
  var tf = { filter: 'open', area: '', q: '' };
  V.tasks = function (root) {
    root.append(head(_t('v.0106'), _t('v.0107'), [btn(_t('v.0066'), function () { U.quickAdd('task'); }, 'primary')]));
    var q = h('input', { type: 'search', placeholder: _t('v.0108'), dir: 'auto', value: tf.q });
    q.addEventListener('input', function () { tf.q = q.value; var pos = q.selectionStart; rerender(); var n = U.$('#view input[type=search]'); if (n) { n.focus(); n.setSelectionRange(pos, pos); } });
    var area = h('select'); U.areaOptions(_t('v.0109')).forEach(function (o) { area.append(h('option', { value: o[0], text: o[1] })); }); area.value = tf.area;
    area.addEventListener('change', function () { tf.area = area.value; rerender(); });
    var seg = h('div', { class: 'seg' });
    [['open', _t('v.0110')], ['today', _t('v.0026')], ['done', _t('v.0111')], ['all', _t('v.0112')]].forEach(function (f) { seg.append(btn(f[1], function () { tf.filter = f[0]; rerender(); }, tf.filter === f[0] ? 'on' : '')); });
    root.append(h('div', { class: 'toolbar' }, seg, area, q));
    var td = U.today(), base = S().tasks.filter(function (t) {
      if (tf.area && t.areaId !== tf.area) return false;
      if (tf.q && (t.title + ' ' + t.notes).toLowerCase().indexOf(tf.q.toLowerCase()) < 0) return false;
      return true;
    });
    var all = tf.showAll ? base : U.surfacedOnly(base), hid = base.length - all.length;
    if (hid > 0 || tf.showAll) root.append(h('div', { class: 'tk-hid' }, h('span', { class: 'muted', text: tf.showAll ? _t('tk.allShown') : _t('tk.hidden', { n: OS.i18n.num(hid) }) }),
      btn(tf.showAll ? _t('tk.hideBtn') : _t('tk.showBtn'), function () { tf.showAll = !tf.showAll; rerender(); })));
    function sec(title, arr, ds, cls) {
      if (!arr.length) return;
      var l = h('div', { class: 'tlist' }); arr.forEach(function (t) { l.append(taskRow(t, ds || t.date || td)); });
      root.append(h('section', { class: 'card' }, h('div', { class: 'card-h' }, h('h2', { class: cls || '', text: title }), h('span', { class: 'muted', text: arr.length })), l));
    }
    var openNR = all.filter(function (t) { return !U.isRep(t) && t.status !== 'done'; });
    if (tf.filter === 'open' || tf.filter === 'all') {
      sec(_t('v.0069'), openNR.filter(function (t) { return t.date && t.date < td; }).sort(function (a, b) { return a.date.localeCompare(b.date); }), null, 'bad');
      sec(_t('v.0026'), all.filter(function (t) { return U.occurs(t, td) && !U.isDone(t, td); }).sort(U.byTime), td);
      sec(_t('v.0113'), openNR.filter(function (t) { return t.date && t.date > td; }).sort(function (a, b) { return a.date.localeCompare(b.date); }));
      sec(_t('v.0114'), all.filter(function (t) { return U.isRep(t) && !U.occurs(t, td); }), td);
      sec(_t('v.0115'), openNR.filter(function (t) { return !t.date; }));
    }
    if (tf.filter === 'today') { sec(_t('v.0026'), all.filter(function (t) { return U.occurs(t, td); }).sort(U.byTime), td); }
    if (tf.filter === 'done' || tf.filter === 'all') {
      sec(_t('v.0116'), all.filter(function (t) { return !U.isRep(t) && t.status === 'done'; }).sort(function (a, b) { return (b.doneAt || 0) - (a.doneAt || 0); }).slice(0, 60));
    }
    if (!root.querySelector('.card')) root.append(empty(_t('v.0117')));
  };

  /* ================= PROJECTS ================= */
  function cols() { var c = S().settings.columns; return c && c.length >= 2 ? c : [['todo', _t('v.0118')], ['doing', _t('v.0119')], ['done', _t('v.0120')]]; }
  V.projects = function (root, arg) {
    var proj = arg && U.byId(S().projects, arg);
    if (proj) return projectBoard(root, proj);
    root.append(head(_t('v.0121'), _t('v.0122'), [btn(_t('v.0123'), function () { editProject(); }, 'primary')]));
    if (!S().projects.length) { root.append(empty(_t('v.0124'), btn(_t('v.0125'), function () { editProject(); }, 'primary'))); return; }
    var g = h('div', { class: 'cards' });
    S().projects.forEach(function (p) {
      var ts = S().tasks.filter(function (t) { return t.projectId === p.id; }), dn = ts.filter(function (t) { return t.status === 'done'; }).length;
      g.append(h('a', { class: 'pcard', href: '#projects/' + p.id, style: { '--c': p.color || 'var(--accent)' } }, h('h3', { text: p.name, dir: 'auto' }), p.desc ? h('p', { class: 'muted', text: p.desc, dir: 'auto' }) : null, areaChip(p.areaId), bar(ts.length ? dn / ts.length * 100 : 0, p.color), h('small', { class: 'muted', text: _t('v.0126',{dn:dn, tsCount:ts.length}) })));
    });
    root.append(g);
  };
  function editProject(p) {
    var isNew = !p; p = p || { name: '', desc: '', areaId: '', color: U.AREA_COLORS[S().projects.length % 10] };
    U.form(isNew ? _t('v.0127') : _t('v.0128'), [
      { k: 'name', label: _t('v.0129'), full: true }, { k: 'desc', label: _t('v.0130'), type: 'textarea', full: true },
      { k: 'areaId', label: _t('v.0131'), type: 'select', options: U.areaOptions() }, { k: 'color', label: _t('v.0132'), type: 'color' }
    ], p, function (o) {
      if (!o.name) return false;
      if (isNew) { var np = { id: U.uid(), name: o.name, desc: o.desc, areaId: o.areaId, color: o.color }; S().projects.push(np); save(); OS.go('projects/' + np.id); }
      else { Object.assign(p, o); save(); rerender(); }
    }, isNew ? null : function () {
      S().tasks = S().tasks.filter(function (t) { return t.projectId !== p.id; });
      S().projects.splice(S().projects.indexOf(p), 1); save(); OS.go('projects');
    });
  }
  function projectBoard(root, p) {
    root.append(head(p.name, p.desc || _t('v.0133'), [btn(_t('v.0134'), function () { OS.go('projects'); }), btn(_t('v.0049'), function () { editProject(p); })]));
    var board = h('div', { class: 'board' });
    cols().forEach(function (c) {
      var ts = S().tasks.filter(function (t) { return t.projectId === p.id && (t.status || 'todo') === c[0]; });
      var list = h('div', { class: 'klist', 'data-col': c[0] });
      list.addEventListener('dragover', function (e) { e.preventDefault(); list.classList.add('over'); });
      list.addEventListener('dragleave', function () { list.classList.remove('over'); });
      list.addEventListener('drop', function (e) {
        e.preventDefault(); list.classList.remove('over');
        var t = U.byId(S().tasks, e.dataTransfer.getData('text/plain'));
        if (t) { t.status = c[0]; t.doneAt = c[0] === 'done' ? Date.now() : 0; save(); rerender(); }
      });
      ts.forEach(function (t) {
        var k = h('div', { class: 'kcard', draggable: 'true' }, h('button', { class: 'kt', type: 'button', text: t.title, dir: 'auto', onclick: function () { U.editTask(t); } }),
          h('div', { class: 'kmeta' }, t.date ? h('span', { class: 'tag', text: U.nice(t.date) }) : null, t.prio === 2 ? h('span', { class: 'tag hot', text: _t('v.0002') }) : null,
            h('span', { class: 'kmove' }, cols().map(function (m) { return m[0] === c[0] ? null : h('button', { class: 'mini', type: 'button', title: m[1], onclick: function () { t.status = m[0]; t.doneAt = m[0] === 'done' ? Date.now() : 0; save(); rerender(); } }, m[1]); }))));
        k.addEventListener('dragstart', function (e) { e.dataTransfer.setData('text/plain', t.id); e.dataTransfer.effectAllowed = 'move'; });
        list.append(k);
      });
      board.append(h('div', { class: 'kcol' }, h('div', { class: 'kh' }, h('b', { text: c[1] }), h('span', { text: ts.length })), list,
        inlineAdd(_t('v.0135'), function (v) { U.addTask({ title: v, projectId: p.id, areaId: p.areaId, status: c[0] }); rerender(); })));
    });
    root.append(board);
  }

  /* ================= HABITS ================= */
  function bestStreak(x) {
    var ks = Object.keys(x.log).filter(function (k) { return x.log[k]; }).sort(), best = 0, run = 0, prev = '';
    ks.forEach(function (k) { run = prev && U.addDays(prev, 1) === k ? run + 1 : 1; if (run > best) best = run; prev = k; });
    return best;
  }
  var hf = { when: 'all' };
  V.habits = function (root) {
    root.append(head(_t('v.0072'), _t('v.0136'), [btn(_t('v.0137'), function () { editHabit(); }, 'primary')]));
    if (!S().habits.length) { root.append(empty(_t('v.0138'), btn(_t('v.0139'), function () { editHabit(); }, 'primary'))); return; }
    var td = U.today(), N = OS.i18n.num, hb = S().habits;
    var done = hb.filter(function (x) { return x.log[td]; }).length;
    var rate = 0; hb.forEach(function (x) { for (var j = 0; j < 30; j++) if (x.log[U.addDays(td, -j)]) rate++; });
    var top = Math.max.apply(null, hb.map(function (x) { return U.habitStreak(x); }).concat([0]));
    root.append(h('div', { class: 'stats hb-stats' }, stat(_t('v.0026'), N(done) + '/' + N(hb.length), null, hb.length ? done / hb.length * 100 : null), stat(_t('hb.rate30'), N(Math.round(rate / (hb.length * 30) * 100)) + '%'), stat(_t('hb.topStreak'), '🔥 ' + N(top))));
    var seg = h('div', { class: 'seg' });
    [['all', _t('v.0112')], ['morning', _t('hb.w.morning')], ['afternoon', _t('hb.w.afternoon')], ['evening', _t('hb.w.evening')], ['any', _t('hb.w.any')]].forEach(function (f) { seg.append(btn(f[1], function () { hf.when = f[0]; rerender(); }, hf.when === f[0] ? 'on' : '')); });
    root.append(h('div', { class: 'toolbar' }, seg));
    var days = []; for (var i = 13; i >= 0; i--) days.push(U.addDays(td, -i));
    var list = hb.filter(function (x) { return hf.when === 'all' || (x.when || 'any') === hf.when; });
    if (!list.length) root.append(empty(_t('hb.none')));
    var g = h('div', { class: 'hb-cards' });
    list.forEach(function (x) {
      var r30 = 0; for (var j = 0; j < 30; j++) if (x.log[U.addDays(td, -j)]) r30++;
      var wk = weekHits(x), tg = x.target || 7, st = U.habitStreak(x), on = !!x.log[td];
      var tick = h('button', { class: 'hb-tick' + (on ? ' on' : ''), type: 'button', 'aria-pressed': String(on), 'aria-label': x.name + ' ' + U.nice(td), onclick: function () { if (on) delete x.log[td]; else x.log[td] = 1; save(); rerender(); } }, on ? '✓' : '');
      g.append(h('div', { class: 'hb-card' + (on ? ' done' : '') },
        h('div', { class: 'hb-h' }, tick, h('div', { class: 'hb-t' }, h('b', { text: x.name, dir: 'auto' }), h('div', { class: 'hb-tags' }, areaChip(x.areaId), x.when && x.when !== 'any' ? h('span', { class: 'tag', text: _t('hb.w.' + x.when) }) : null)),
          h('button', { class: 'mini', type: 'button', onclick: function () { editHabit(x); } }, _t('v.0049'))),
        h('div', { class: 'hb-w' }, bar(Math.min(100, wk / tg * 100)), h('small', { class: 'muted', text: _t('v.0142', { weekHits: wk, target: tg }) })),
        h('div', { class: 'hb-days' }, days.map(function (d) { return h('button', { class: 'hbox' + (x.log[d] ? ' on' : '') + (d === td ? ' tdy' : ''), type: 'button', title: U.nice(d), 'aria-label': x.name + ' ' + U.nice(d), 'aria-pressed': String(!!x.log[d]), onclick: function () { if (x.log[d]) delete x.log[d]; else x.log[d] = 1; save(); rerender(); } }, U.parse(d).getDate()); })),
        h('div', { class: 'hb-f' }, h('span', { text: '🔥 ' + N(st) }), h('span', { class: 'muted', text: _t('hb.best', { n: N(bestStreak(x)) }) }), h('span', { class: 'muted', text: N(Math.round(r30 / 30 * 100)) + '%' }))));
    });
    root.append(g);
  };
  function weekHits(x) { var n = 0, ws = U.weekStart(U.today()); for (var i = 0; i < 7; i++) if (x.log[U.addDays(ws, i)]) n++; return n; }
  function editHabit(x) {
    var isNew = !x; if (isNew && OS.pro && !OS.pro.gate('habit')) return; x = x || { name: '', areaId: '', target: 7 };
    U.form(isNew ? _t('v.0143') : _t('v.0144'), [{ k: 'name', label: _t('v.0145'), full: true }, { k: 'areaId', label: _t('v.0131'), type: 'select', options: U.areaOptions() }, { k: 'target', label: _t('v.0146'), type: 'number', min: 1, max: 7, def: 7 }, { k: 'when', label: _t('hb.when'), type: 'select', options: [['any', _t('hb.w.any')], ['morning', _t('hb.w.morning')], ['afternoon', _t('hb.w.afternoon')], ['evening', _t('hb.w.evening')]], def: 'any' }, { k: 'remindAt', label: _t('rm.habitAt'), type: 'time' }], x, function (o) {
      if (!o.name) return false;
      if (isNew) S().habits.push({ id: U.uid(), name: o.name, areaId: o.areaId, when: o.when || 'any', remindAt: o.remindAt || '', target: U.clamp(+o.target || 7, 1, 7), log: {} }); else Object.assign(x, o, { remindAt: o.remindAt || '', target: U.clamp(+o.target || 7, 1, 7) });
      save(); rerender();
    }, isNew ? null : function () { S().habits.splice(S().habits.indexOf(x), 1); save(); });
  }

  /* ================= SKILLS & STUDY ================= */
  V.skills = function (root) {
    var td = U.today(), ws = U.weekStart(td), total = U.skillMinutes(), wk = U.skillMinutes(null, ws, td);
    root.append(head(_t('v.0147'), _t('v.0148'), [btn(_t('v.0149'), function () { editSkill(); }), btn(_t('v.0067'), function () { U.openStudy(); }, 'primary')]));
    root.append(h('div', { class: 'stats' }, stat(_t('v.0150'), _t('v.0152',{hours:U.hours(total)}), _t('v.0154',{count:S().sessions.length})), stat(_t('v.0031'), U.fmtMin(wk), _t('v.0075',{fmtMin:U.fmtMin(S().settings.weeklyGoal || 0)}), (S().settings.weeklyGoal ? wk / S().settings.weeklyGoal * 100 : null)), stat(_t('v.0026'), U.fmtMin(U.skillMinutes(null, td, td)), _t('v.0075',{fmtMin:U.fmtMin(S().settings.dailyGoal)}), U.skillMinutes(null, td, td) / S().settings.dailyGoal * 100), stat(_t('v.0155'), String(S().skills.length))));
    if (!S().skills.length) root.append(empty(_t('v.0156'), btn(_t('v.0157'), function () { editSkill(); }, 'primary')));
    var g = h('div', { class: 'cards' });
    S().skills.forEach(function (s) {
      var m = U.skillMinutes(s.id), tgt = (s.target || 0) * 60, wm = U.skillMinutes(s.id, ws, td);
      var si = OS.ins.skillInfo(s);
      var a = U.areaOf(s.areaId);
      g.append(h('div', { class: 'scard', style: { '--c': a ? a.color : 'var(--accent)' } },
        h('div', { class: 'sh' }, h('h3', { text: s.name, dir: 'auto' }), h('button', { class: 'mini', type: 'button', onclick: function () { editSkill(s); } }, _t('v.0049'))),
        areaChip(s.areaId),
        h('div', { class: 'srow' }, h('span', { text: _t('v.0158') }), h('b', { text: U.fmtMin(m) })),
        tgt ? h('div', null, bar(m / tgt * 100, a && a.color), h('small', { class: 'muted', text: _t('v.0160',{m:Math.round(m / tgt * 100), target:s.target}) })) : null,
        h('div', { class: 'srow' }, h('span', { text: _t('v.0031') }), h('b', { text: U.fmtMin(wm) })),
        h('div', { class: 'srow', title: _t('v.0161') }, h('span', { text: _t('v.0162') }), h('b', { text: si.level })),
        h('div', { class: 'srow' }, h('span', { text: _t('v.0163') }), h('b', { text: si.last ? (si.since === 0 ? _t('v.0026') : _t('v.0166',{since:si.since})) : _t('v.0167'), class: si.since != null && si.since >= 7 ? 'late' : '' })),
        h('div', { class: 'srow' }, h('span', { text: _t('v.0168') }), h('b', { text: _t('v.0170',{fmtMin:U.fmtMin(Math.round(si.perWeek))}) })),
        si.etaWeeks != null ? h('p', { class: 'muted fine', text: _t('v.0173',{etaWeeks:si.etaWeeks}) }) : (si.pct != null && si.pct >= 100 ? h('p', { class: 'muted fine', text: _t('v.0174') }) : (si.pct != null ? h('p', { class: 'muted fine', text: _t('v.0175') }) : null)),
        h('div', { class: 'sbtns' }, btn(_t('v.0176'), function () { U.openStudy(s.id); }, 'primary'), btn(_t('v.0177'), function () { S().pomo.skillId = s.id; save(); OS.go('pomodoro'); }))));
    });
    root.append(g);
    var days = [], mm = U.minutesByDay();
    for (var i = 13; i >= 0; i--) { var d = U.addDays(td, -i); days.push({ l: U.parse(d).getDate(), v: Math.round((mm[d] || 0) / 6) / 10, hi: d === td, tip: U.nice(d) + ': ' + U.fmtMin(mm[d] || 0) }); }
    root.append(h('div', { class: 'two even' }, card(_t('v.0178'), barChart(days, { label: _t('v.0179') })), card(_t('v.0180'), heatmap(mm, 20, 'min'))));
    var log = h('div', { class: 'slog' });
    var rec = S().sessions.slice().sort(function (a, b) { return b.date.localeCompare(a.date) || (b.at || 0) - (a.at || 0); }).slice(0, 40);
    if (!rec.length) log.append(h('p', { class: 'muted', text: _t('v.0181') }));
    rec.forEach(function (x) {
      var sk = U.byId(S().skills, x.skillId);
      log.append(h('div', { class: 'logrow' }, h('span', { class: 'ld', text: U.nice(x.date) }), h('b', { text: sk ? sk.name : _t('v.0182'), dir: 'auto' }), h('span', { class: 'lm', text: U.fmtMin(x.minutes) }), h('span', { class: 'ln muted', text: (x.src === 'pomodoro' ? '◔ ' : '') + (x.note || ''), dir: 'auto' }),
        h('button', { class: 'mini', type: 'button', 'aria-label': _t('v.0183'), onclick: function () { U.confirmBox(_t('v.0184'), function () { S().sessions.splice(S().sessions.indexOf(x), 1); save(); rerender(); }); } }, '✕')));
    });
    root.append(card(_t('v.0185'), log));
  };
  function editSkill(s) {
    var isNew = !s; s = s || { name: '', areaId: (S().areas[0] || {}).id || '', target: 50, level: 0 };
    U.form(isNew ? _t('v.0186') : _t('v.0187'), [{ k: 'name', label: _t('v.0188'), full: true }, { k: 'areaId', label: _t('v.0131'), type: 'select', options: U.areaOptions() }, { k: 'target', label: _t('v.0189'), type: 'number', min: 0 }], s, function (o) {
      if (!o.name) return false;
      if (isNew) S().skills.push({ id: U.uid(), name: o.name, areaId: o.areaId, target: o.target, level: 0 }); else Object.assign(s, o);
      save(); rerender();
    }, isNew ? null : function () { S().skills.splice(S().skills.indexOf(s), 1); S().sessions.forEach(function (x) { if (x.skillId === s.id) x.skillId = ''; }); save(); });
  }

  /* ================= POMODORO ================= */
  V.pomodoro = function (root) {
    var P = S().pomo, PO = OS.pomo, st = S().settings, free = P.mode === 'free';
    root.append(head(_t('v.0190'), _t('v.0191')));
    var seg = h('div', { class: 'seg' });
    ['work', 'short', 'long', 'free'].forEach(function (m) { seg.append(btn(PO.MODE_NAME[m], function () { if (P.running) { U.toast(_t('v.0192')); return; } PO.set(m); }, P.mode === m ? 'on' : '')); });
    var R = 120, C = 2 * Math.PI * R, ring = svg('circle', { cx: 140, cy: 140, r: R, class: 'ring-f', 'stroke-dasharray': C, transform: 'rotate(-90 140 140)' });
    var clock = svg('text', { x: 140, y: 152, 'text-anchor': 'middle', class: 'ring-t' }, PO.clock(PO.left()));
    var big = svg('svg', { viewBox: '0 0 280 280', class: 'ring', role: 'timer', 'aria-label': _t('v.0193') }, svg('circle', { cx: 140, cy: 140, r: R, class: 'ring-b' }), ring, clock);
    function paint() {
      var left = PO.left(), tot = PO.plan();
      clock.textContent = PO.clock(left);
      ring.setAttribute('stroke-dashoffset', free ? (P.running ? C * (1 - (left % 60) / 60) : C) : C * (1 - Math.max(0, tot - left) / Math.max(1, tot)));
    }
    paint();
    OS.tickHook = { el: big, fn: paint };

    var skill = h('select'); U.skillOptions().forEach(function (o) { skill.append(h('option', { value: o[0], text: o[0] ? o[1] : _t('v.0194') })); }); skill.value = P.skillId || '';
    skill.addEventListener('change', function () { P.skillId = skill.value; save(); });
    var task = h('select'); task.append(h('option', { value: '', text: _t('v.0195') }));
    S().tasks.filter(function (t) { return !U.isRep(t) && t.status !== 'done'; }).forEach(function (t) { task.append(h('option', { value: t.id, text: t.title })); });
    task.value = P.taskId || '';
    task.addEventListener('change', function () { P.taskId = task.value; var t = U.byId(S().tasks, task.value); if (t && !P.label) { P.label = t.title; lab.value = t.title; } save(); });
    var lab = h('input', { type: 'text', dir: 'auto', placeholder: _t('v.0196'), value: P.label || '' });
    lab.addEventListener('input', function () { P.label = lab.value; save(); });
    var every = Math.max(1, st.longEvery || 4), dots = h('div', { class: 'cyc' }); for (var i = 0; i < every; i++) dots.append(h('i', { class: i < (P.cycle % every) ? 'on' : '' }));
    var adj = h('div', { class: 'adj' }, free ? null : [['−5', -300], ['−1', -60], ['+1', 60], ['+5', 300], ['+15', 900]].map(function (a) { return h('button', { class: 'mini', type: 'button', title: _t('v.0197'), onclick: function () { PO.adjust(a[1]); } }, a[0]); }));
    var ctr = h('div', { class: 'pctrl' }, btn(P.running ? _t('v.0083') : (free ? (PO.left() > 0 ? _t('v.0198') : _t('v.0199')) : (PO.left() < PO.plan() ? _t('v.0198') : _t('v.0199'))), function () { if (P.running) PO.pause(); else PO.start(); }, 'primary big'),
      btn(free ? _t('v.0200') : (P.mode === 'work' ? _t('v.0201') : _t('v.0202')), function () { PO.finishEarly(); }), btn(_t('v.0203'), function () { PO.set(P.mode); }), btn(_t('v.0204'), function () { OS.zen(); }));

    /* every number is yours to set */
    function num(label, k, a, b, unit) {
      var i = h('input', { type: 'number', min: a, max: b, value: st[k], dir: 'ltr', 'aria-label': label });
      i.addEventListener('change', function () { st[k] = U.clamp(Math.round(+i.value) || a, a, b); i.value = st[k]; save(); if (k === 'work' || k === 'short' || k === 'long') { if (!P.running) PO.resync(); } else rerender(); });
      return h('label', { class: 'field' }, h('span', { text: label + (unit ? ' (' + unit + ')' : '') }), i);
    }
    function chk(label, k) { var i = h('input', { type: 'checkbox' }); i.checked = !!st[k]; i.addEventListener('change', function () { st[k] = i.checked; save(); }); return h('label', { class: 'field chk' }, i, h('span', { text: label })); }
    var presets = h('div', { class: 'seg presets' });
    [[25, 5, 15], [50, 10, 20], [90, 15, 30], [15, 3, 10], [45, 10, 25]].forEach(function (p) {
      presets.append(btn(p[0] + ' / ' + p[1], function () { st.work = p[0]; st.short = p[1]; st.long = p[2]; save(); if (P.running) { U.toast(_t('v.0206')); } else PO.resync(); rerender(); }, st.work === p[0] && st.short === p[1] ? 'on' : ''));
    });
    var cfg = card(_t('v.0207'), h('div', null,
      h('p', { class: 'muted', text: _t('v.0208') }), presets,
      h('div', { class: 'fgrid cfg' }, num(_t('v.0209'), 'work', 1, 240, _t('v.0210')), num(_t('v.0211'), 'short', 1, 90, _t('v.0210')), num(_t('v.0212'), 'long', 1, 120, _t('v.0210')), num(_t('v.0213'), 'longEvery', 1, 12, _t('v.0214'))),
      chk(_t('v.0215'), 'autoBreak'), chk(_t('v.0216'), 'autoFocus'), chk(_t('v.0217'), 'sound'),
      h('div', { class: 'fgrid cfg' }, num(_t('v.0218'), 'vol', 5, 100, '%')), h('div', { class: 'row-end' }, btn(_t('v.0219'), function () { PO.beep(true); }))));
    root.append(h('div', { class: 'pomo-view two even' },
      h('section', { class: 'card pbig' }, seg, big, adj, dots, ctr),
      h('div', { class: 'col' },
        card(_t('v.0220'), h('div', { class: 'fgrid' }, h('label', { class: 'field full' }, h('span', { text: _t('v.0221') }), skill), h('label', { class: 'field full' }, h('span', { text: _t('v.0222') }), task), h('label', { class: 'field full' }, h('span', { text: _t('v.0209') }), lab))),
        cfg,
        card(_t('v.0223'), todaySessions()))));
  };
  function todaySessions() {
    var td = U.today(), l = h('div', { class: 'slog' }), ss = S().sessions.filter(function (x) { return x.date === td; });
    if (!ss.length) l.append(h('p', { class: 'muted', text: _t('v.0224') }));
    ss.forEach(function (x) { var sk = U.byId(S().skills, x.skillId); l.append(h('div', { class: 'logrow' }, h('b', { text: sk ? sk.name : _t('v.0182'), dir: 'auto' }), h('span', { class: 'lm', text: U.fmtMin(x.minutes) }), h('span', { class: 'ln muted', text: x.note || '', dir: 'auto' }))); });
    return l;
  }
  OS.on('pomo', function () { if (U.$('.pomo-view') || U.$('#mini-clock')) OS.render(); });
  OS.on('tick', function () {
    var t = OS.tickHook;
    if (!t) return;
    if (!t.el.isConnected) { OS.tickHook = null; return; }
    t.fn();
  });

  /* ================= WHEEL ================= */
  V.wheel = function (root) {
    var A = S().areas, win = OS.ins.cfg().win;
    root.append(head(_t('v.0225'), _t('v.0228',{win:win}), [btn(_t('v.0229'), function () { manageAreas(); }), btn(_t('v.0230'), function () {
      S().wheelHistory.push({ date: U.today(), scores: AS.reduce(function (o, r) { if (r.score != null) o[r.area.id] = r.score; return o; }, {}) }); save(); U.toast(_t('v.0231')); rerender();
    }, 'primary')]));
    var AS = OS.ins.areaScores(win);
    if (A.length < 3) { root.append(empty(_t('v.0232'), btn(_t('v.0229'), manageAreas))); return; }
    var wb = h('div', { class: 'seg', role: 'group', 'aria-label': _t('v.0233') });
    [7, 14, 30, 90].forEach(function (n) { wb.append(h('button', { type: 'button', class: n === win ? 'on' : '', onclick: function () { S().settings.wheelDays = n; save(); rerender(); } }, _t('v.0234',{n:n}))); });
    root.append(wb);
    var cx = 200, cy = 200, R = 150, n = A.length, g = svg('svg', { viewBox: '-40 0 480 400', class: 'radar', role: 'img', 'aria-label': _t('v.0225') });
    function pt(i, v) { var ang = -Math.PI / 2 + i * 2 * Math.PI / n, r = R * v / 10; return [cx + r * Math.cos(ang), cy + r * Math.sin(ang)]; }
    for (var k = 2; k <= 10; k += 2) g.append(svg('polygon', { points: A.map(function (a, i) { return pt(i, k).join(','); }).join(' '), class: 'rg' }));
    A.forEach(function (a, i) { var p = pt(i, 10), l = pt(i, 11.8); g.append(svg('line', { x1: cx, y1: cy, x2: p[0], y2: p[1], class: 'rg' })); g.append(svg('text', { x: l[0], y: l[1] + 4, 'text-anchor': 'middle', class: 'rl' }, a.name.length > 14 ? a.name.slice(0, 13) + '…' : a.name)); });
    var hist = S().wheelHistory;
    if (hist.length) { var last = hist[hist.length - 1]; g.append(svg('polygon', { points: A.map(function (a, i) { return pt(i, last.scores[a.id] || 0).join(','); }).join(' '), class: 'rprev' })); }
    g.append(svg('polygon', { points: AS.map(function (r, i) { return pt(i, r.score || 0).join(','); }).join(' '), class: 'rpoly' }));
    AS.forEach(function (r, i) { var p = pt(i, r.score || 0); g.append(svg('circle', { cx: p[0], cy: p[1], r: 4.5, fill: r.score == null ? 'var(--muted)' : r.area.color, class: 'rdot' })); });
    var measured = AS.filter(function (r) { return r.score != null; }), avgS = measured.length ? (measured.reduce(function (s, r) { return s + r.score; }, 0) / measured.length).toFixed(1) : null;
    var low = measured.slice().sort(function (a, b) { return a.score - b.score; })[0], top = measured.slice().sort(function (a, b) { return b.score - a.score; })[0];
    var rows = h('div', { class: 'arows' });
    AS.forEach(function (r) {
      var a = r.area;
      function tgt(label, key, step, unit) {
        var i = h('input', { type: 'number', min: 0, max: 200, step: step, value: a[key] || '', placeholder: '0', dir: 'ltr', 'aria-label': label + ' ' + a.name });
        i.addEventListener('change', function () { a[key] = Math.max(0, +i.value || 0); save(); rerender(); });
        return h('label', { class: 'tg' }, h('span', { text: label }), i, h('small', { text: unit }));
      }
      rows.append(h('div', { class: 'arow2' },
        h('div', { class: 'ah' }, h('span', { class: 'bl' }, h('b', { style: { background: a.color } }), a.name), h('strong', { class: r.score == null ? 'na' : r.score >= 7 ? 'hi' : r.score >= 4 ? '' : 'lo', text: r.score == null ? '—' : r.score.toFixed(1) })),
        bar(r.score == null ? 0 : r.score * 10, r.score == null ? 'var(--line)' : a.color),
        h('small', { class: 'muted', text: r.why, dir: 'auto' }),
        h('div', { class: 'tgs' }, tgt(_t('v.0235'), 'goalH', 0.5, _t('v.0236')), tgt(_t('v.0237'), 'goalT', 1, _t('v.0238')))));
    });
    root.append(h('div', { class: 'two even' },
      card(_t('v.0239'), h('div', null, g, h('p', { class: 'muted ctr', text: avgS == null ? _t('v.0240') : _t('v.0247',{avgS:avgS, v:low && measured.length > 1 ? ' ' + _t('v.0243',{name:low.area.name, score:low.score.toFixed(1)}) : '', v2:top && measured.length > 1 ? ' ' + _t('v.0245',{name:top.area.name}) : '', v3:hist.length ? ' ' + _t('v.0246') : ''}) }))),
      card(_t('v.0248'), h('div', null, h('p', { class: 'muted', text: _t('v.0249') }), rows))));
    var self = h('details', { class: 'selfrate' }, h('summary', { text: _t('v.0250') })), sl = h('div', { class: 'sliders' });
    A.forEach(function (a) {
      var v = h('b', { text: a.score }), r = h('input', { type: 'range', min: 1, max: 10, step: 1, value: a.score, 'aria-label': a.name });
      r.addEventListener('input', function () { v.textContent = r.value; });
      r.addEventListener('change', function () { a.score = +r.value; save(); rerender(); });
      var ar = AS.filter(function (x) { return x.area === a; })[0], gap = ar && ar.score != null ? a.score - ar.score : null;
      sl.append(h('div', { class: 'srow2' }, h('span', { class: 'bl' }, h('b', { style: { background: a.color } }), a.name), r, v, gap != null && Math.abs(gap) >= 2 ? h('small', { class: 'muted', text: gap > 0 ? _t('v.0252',{gap:gap.toFixed(1)}) : _t('v.0254',{gap:Math.abs(gap).toFixed(1)}) }) : null));
    });
    self.append(sl); root.append(self);
    if (hist.length) {
      var hl = h('div', { class: 'slog' });
      hist.slice().reverse().slice(0, 12).forEach(function (hh) {
        var vals = A.map(function (a) { return hh.scores[a.id]; }).filter(function (x) { return x != null; }), av = vals.length ? (vals.reduce(function (s, x) { return s + x; }, 0) / vals.length).toFixed(1) : '-';
        hl.append(h('div', { class: 'logrow' }, h('span', { class: 'ld', text: U.nice(hh.date) }), h('b', { text: _t('v.0255',{av:av}) }), h('span', { class: 'ln muted', text: A.map(function (a) { return a.name + ' ' + (hh.scores[a.id] != null ? hh.scores[a.id] : '-'); }).join(' · ') }),
          h('button', { class: 'mini', type: 'button', 'aria-label': _t('v.0256'), onclick: function () { S().wheelHistory.splice(hist.indexOf(hh), 1); save(); rerender(); } }, '✕')));
      });
      root.append(card(_t('v.0257'), hl));
    }
  };
  function manageAreas() {
    var box = h('div');
    function draw() {
      box.textContent = '';
      S().areas.forEach(function (a) {
        var nm = h('input', { type: 'text', value: a.name, dir: 'auto', 'aria-label': _t('v.0258') }), cl = h('input', { type: 'color', value: a.color, 'aria-label': _t('v.0132') });
        nm.addEventListener('change', function () { if (nm.value.trim()) { a.name = nm.value.trim(); save(); } });
        cl.addEventListener('change', function () { a.color = cl.value; save(); });
        box.append(h('div', { class: 'arow' }, cl, nm, h('button', { class: 'mini', type: 'button', onclick: function () {
          U.confirmBox(_t('v.0261',{name:a.name}), function () { S().areas.splice(S().areas.indexOf(a), 1); save(); draw(); rerender(); });
        } }, '✕')));
      });
      box.append(inlineAdd(_t('v.0262'), function (v) { S().areas.push({ id: U.uid(), name: v, color: U.AREA_COLORS[S().areas.length % 10], score: 5 }); save(); draw(); rerender(); }));
    }
    draw();
    U.modal(_t('v.0263'), box, [], { noFocus: true });
  }

  /* ================= NOTES / BRAIN DUMP ================= */
  var nf = 'all', nq = '', ntag = '';
  V.notes = function (root) {
    root.append(head(_t('v.0264'), _t('v.0265'), [btn(_t('v.0266'), function () { editNote(); }, 'primary')]));
    var ta = h('textarea', { rows: 3, dir: 'auto', placeholder: _t('v.0268',{v:''}) });
    function dump() {
      var lines = ta.value.split('\n').map(function (x) { return x.trim(); }).filter(Boolean);
      if (!lines.length) return;
      lines.reverse().forEach(function (l) { S().notes.unshift({ id: U.uid(), kind: 'dump', text: l, at: Date.now() }); });
      save(); rerender();
    }
    ta.addEventListener('keydown', function (e) { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); dump(); } });
    function organizeAI() {
      if (!OS.ai) return;
      var v = ta.value.trim(), ids = S().notes.filter(function (n) { return n.kind === 'dump'; }).slice(0, 80).reverse().map(function (n) { return n.id; });
      if (!v && !ids.length) { U.toast(_t('v.0269')); return; }
      OS.ai.organizeFlow(v ? { text: v, onDone: function () { ta.value = ''; } } : { ids: ids });
    }
    var ready = OS.ai && OS.ai.ready();
    root.append(card(null, h('div', null, ta, h('div', { class: 'row-end' },
      h('small', { class: 'muted', text: ready ? _t('v.0272',{label:OS.ai.label()}) : _t('v.0273') }),
      btn(_t('v.0274'), organizeAI), btn('✦ ' + _t('mm.btn'), function () { var v = ta.value.trim(), ids = S().notes.filter(function (n) { return n.kind === 'dump'; }).slice(0, 80).reverse().map(function (n) { return n.id; }); if (OS.mind) OS.mind.open(v ? { text: v } : { ids: ids }); }), btn(_t('v.0275'), dump, 'primary')))));
    var seg = h('div', { class: 'seg' });
    [['all', _t('v.0112')], ['dump', _t('v.0276')], ['note', _t('v.0277')]].forEach(function (f) { seg.append(btn(f[1], function () { nf = f[0]; rerender(); }, nf === f[0] ? 'on' : '')); });
    var qs = h('input', { class: 'nsearch', type: 'search', dir: 'auto', value: nq, placeholder: _t('nt.search'), 'aria-label': _t('nt.search') });
    qs.addEventListener('input', function () { nq = qs.value; clearTimeout(qs._t); qs._t = setTimeout(function () { rerender(); var q2 = document.querySelector('.nsearch'); if (q2) { q2.focus(); q2.setSelectionRange(q2.value.length, q2.value.length); } }, 250); });
    root.append(h('div', { class: 'toolbar' }, seg, qs));
    var allTags = {}; S().notes.forEach(function (n) { tagsOf(n).forEach(function (t) { allTags[t] = (allTags[t] || 0) + 1; }); });
    var tagKeys = Object.keys(allTags).sort(function (a, b) { return allTags[b] - allTags[a] || a.localeCompare(b); }).slice(0, 14);
    if (tagKeys.length) { var tb = h('div', { class: 'tagbar' }); tagKeys.forEach(function (t) { tb.append(h('button', { class: 'tagchip' + (ntag === t ? ' on' : ''), type: 'button', 'aria-pressed': String(ntag === t), onclick: function () { ntag = ntag === t ? '' : t; rerender(); } }, '#' + t)); }); root.append(tb); }
    var ql = nq.trim().toLowerCase();
    var items = S().notes.filter(function (n) {
      if (!(nf === 'all' || n.kind === nf)) return false;
      if (ntag && tagsOf(n).indexOf(ntag) < 0) return false;
      return !ql || ((n.title || '') + ' ' + (n.text || '')).toLowerCase().indexOf(ql) > -1;
    });
    if (!items.length) root.append(empty(_t('v.0278')));
    var g = h('div', { class: 'notes' });
    items.forEach(function (n) {
      var c = h('article', { class: 'note ' + n.kind },
        n.title ? h('h3', { text: n.title, dir: 'auto' }) : null,
        noteBody(n),
        h('div', { class: 'nfoot' }, h('small', { class: 'muted', text: OS.i18n.date(n.at) }),
          h('span', { class: 'nbtn' },
            h('button', { class: 'mini', type: 'button', onclick: function () { readNote(n); } }, _t('rc.read')),
            n.kind === 'dump' ? h('button', { class: 'mini', type: 'button', onclick: function () { U.addTask({ title: n.text.slice(0, 140), date: U.today() }); S().notes.splice(S().notes.indexOf(n), 1); save(); U.toast(_t('v.0279')); rerender(); } }, _t('v.0280')) : null,
            n.kind === 'dump' ? h('button', { class: 'mini', type: 'button', onclick: function () { n.kind = 'note'; n.title = ''; save(); rerender(); } }, _t('v.0281')) : h('button', { class: 'mini', type: 'button', onclick: function () { editNote(n); } }, _t('v.0049')),
            h('button', { class: 'mini', type: 'button', 'aria-label': _t('v.0256'), onclick: function () { S().notes.splice(S().notes.indexOf(n), 1); save(); rerender(); } }, '✕'))));
      g.append(c);
    });
    root.append(g);
  };
  function editNote(n) {
    var isNew = !n; n = n || { title: '', text: '' };
    U.form(isNew ? _t('v.0282') : _t('v.0283'), [{ k: 'title', label: _t('v.0284'), full: true }, { k: 'text', label: _t('v.0285'), type: 'textarea', rows: 8, full: true }], n, function (o) {
      if (!o.title && !o.text) return false;
      if (isNew) S().notes.unshift({ id: U.uid(), kind: 'note', title: o.title, text: o.text, at: Date.now() }); else Object.assign(n, o);
      save(); rerender();
    });
  }

  /* ================= LISTS ================= */
  V.lists = function (root) {
    root.append(head(_t('v.0286'), _t('v.0287'), [btn(_t('v.0288'), function () {
      U.form(_t('v.0289'), [{ k: 'name', label: _t('v.0290'), full: true }], {}, function (o) { if (!o.name) return false; S().lists.push({ id: U.uid(), name: o.name, items: [] }); save(); rerender(); });
    }, 'primary')]));
    if (!S().lists.length) { root.append(empty(_t('v.0291'))); return; }
    var g = h('div', { class: 'cards lists' });
    S().lists.forEach(function (l) {
      var body = h('div', { class: 'tlist' });
      l.items.forEach(function (it) {
        body.append(h('div', { class: 'trow' + (it.done ? ' done' : '') }, h('button', { class: 'cb' + (it.done ? ' on' : ''), type: 'button', onclick: function () { it.done = !it.done; save(); rerender(); } }, it.done ? '✓' : ''),
          h('span', { class: 'tmain static' }, h('span', { class: 'ttitle', text: it.t, dir: 'auto' })), h('button', { class: 'mini', type: 'button', 'aria-label': _t('v.0256'), onclick: function () { l.items.splice(l.items.indexOf(it), 1); save(); rerender(); } }, '✕')));
      });
      var dn = l.items.filter(function (x) { return x.done; }).length;
      g.append(h('section', { class: 'card' }, h('div', { class: 'card-h' }, h('h2', { text: l.name, dir: 'auto' }), h('span', { class: 'muted', text: dn + '/' + l.items.length })), body,
        inlineAdd(_t('v.0292'), function (v) { l.items.push({ t: v, done: false }); save(); rerender(); }),
        h('div', { class: 'row-end' }, dn ? h('button', { class: 'mini', type: 'button', onclick: function () { l.items = l.items.filter(function (x) { return !x.done; }); save(); rerender(); } }, _t('v.0293')) : null,
          h('button', { class: 'mini', type: 'button', onclick: function () { U.form(_t('v.0294'), [{ k: 'name', label: _t('v.0129'), full: true }], l, function (o) { if (!o.name) return false; l.name = o.name; save(); rerender(); }, function () { S().lists.splice(S().lists.indexOf(l), 1); save(); }); } }, _t('v.0049')))));
    });
    root.append(g);
  };

  /* ================= GOALS + COUNTDOWNS ================= */
  function daysTo(ds) { return Math.round((U.parse(ds) - U.parse(U.today())) / 864e5); }
  function goalProg(g) {
    if (g.type === 'skill') {
      var m = U.skillMinutes(g.skillId), t = (g.targetHours || 0) * 60;
      return { pct: t ? m / t * 100 : 0, text: _t('v.0295',{hours:U.hours(m), targetHours:g.targetHours || 0}) };
    }
    if (g.type === 'project') {
      var ts = S().tasks.filter(function (x) { return x.projectId === g.projectId; }), dn = ts.filter(function (x) { return x.status === 'done'; }).length;
      return { pct: ts.length ? dn / ts.length * 100 : 0, text: _t('v.0126',{dn:dn, tsCount:ts.length}) };
    }
    if (g.ms && g.ms.length) { var md = g.ms.filter(function (m) { return m.done; }).length; return { pct: md / g.ms.length * 100, text: _t('gl.msOf', { d: md, n: g.ms.length }) }; }
    return { pct: g.progress || 0, text: (g.progress || 0) + '%' };
  }
  var gf = { f: 'active' };
  function goalDone(x) { return goalProg(x).pct >= 100; }
  function ringSvg(pct, color) {
    var R = 26, C = 2 * Math.PI * R, v = U.clamp(pct, 0, 100) / 100;
    return svg('svg', { viewBox: '0 0 64 64', class: 'gl-ring', 'aria-hidden': 'true' }, svg('circle', { cx: 32, cy: 32, r: R, class: 'gl-rb' }),
      svg('circle', { cx: 32, cy: 32, r: R, class: 'gl-rf', stroke: color || 'var(--accent)', 'stroke-dasharray': C.toFixed(1), 'stroke-dashoffset': (C * (1 - v)).toFixed(1), transform: 'rotate(-90 32 32)' }),
      svg('text', { x: 32, y: 37, 'text-anchor': 'middle', class: 'gl-rt' }, Math.min(100, Math.round(pct)) + ''));
  }
  function nextStepRow(x) {
    var p = U.byId(S().projects, x.projectId); if (!p) return null;
    var t = U.nextOf(p.id);
    if (!t) return h('div', { class: 'gl-next none' }, h('span', { text: S().tasks.some(function (k) { return k.projectId === p.id; }) ? _t('gl.allDone') : _t('gl.noSteps') }), btn(_t('gl.open'), function () { OS.go('projects/' + p.id); }));
    var cb = h('button', { type: 'button', class: 'cb', 'aria-label': t.title, onclick: function () { U.toggleTask(t, U.today()); rerender(); } });
    return h('div', { class: 'gl-next' }, h('small', { class: 'muted', text: _t('gl.next') }), h('div', { class: 'gl-nr' }, cb, h('b', { text: t.title, dir: 'auto' }), t.date ? h('span', { class: 'tag' + (t.date < U.today() ? ' hot' : ''), text: U.nice(t.date) }) : null),
      btn(_t('gl.open'), function () { OS.go('projects/' + p.id); }));
  }
  function milestones(x) {
    x.ms = x.ms || [];
    var box = h('div', { class: 'gl-ms' });
    x.ms.forEach(function (m) {
      var cb = h('button', { type: 'button', class: 'cb' + (m.done ? ' on' : ''), 'aria-pressed': String(!!m.done), 'aria-label': m.t, onclick: function () { m.done = !m.done; save(); rerender(); } }, m.done ? '✓' : '');
      box.append(h('div', { class: 'gl-m' + (m.done ? ' done' : '') }, cb, h('span', { text: m.t, dir: 'auto' }),
        h('button', { type: 'button', class: 'mini', 'aria-label': _t('v.0183'), onclick: function () { x.ms.splice(x.ms.indexOf(m), 1); save(); rerender(); } }, '✕')));
    });
    var inp = h('input', { type: 'text', dir: 'auto', placeholder: _t('gl.addMs'), 'aria-label': _t('gl.addMs'), maxlength: '120' });
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); var v = inp.value.trim(); if (!v) return; x.ms.push({ id: U.uid(), t: v, done: false }); save(); rerender(); } });
    box.append(h('div', { class: 'gl-add' }, inp));
    return box;
  }
  V.goals = function (root) {
    root.append(head(_t('v.0296'), _t('v.0297'), [btn(_t('v.0298'), function () { editEvent(); }), btn(_t('v.0299'), function () { editGoal(); }, 'primary')]));
    var ev = S().events.slice().sort(function (a, b) { return a.date.localeCompare(b.date); });
    if (ev.length) {
      var eg = h('div', { class: 'cards evs' });
      ev.forEach(function (e) {
        var d = daysTo(e.date);
        eg.append(h('button', { class: 'evcard' + (d < 0 ? ' past' : ''), type: 'button', onclick: function () { editEvent(e); } },
          h('strong', { text: d < 0 ? '✓' : String(d) }), h('span', { class: 'evl', text: d < 0 ? _t('v.0300') : d === 0 ? _t('v.0301') : d === 1 ? _t('v.0302') : _t('v.0165') }),
          h('b', { text: e.title, dir: 'auto' }), h('small', { class: 'muted', text: U.nice(e.date) + ' ' + U.parse(e.date).getFullYear() + (d > 30 ? ' ' + _t('v.0304',{d:Math.round(d / 7)}) : '') })));
      });
      root.append(eg);
    }
    if (!S().goals.length) { root.append(empty(_t('v.0305'), btn(_t('v.0306'), function () { editGoal(); }, 'primary'))); return; }
    var nd = S().goals.filter(goalDone).length, na = S().goals.length - nd;
    var late = S().goals.filter(function (x) { return !goalDone(x) && x.deadline && daysTo(x.deadline) < 0; }).length;
    var seg = h('div', { class: 'seg' });
    [['active', _t('gl.f.active') + ' ' + OS.i18n.num(na)], ['done', _t('gl.f.done') + ' ' + OS.i18n.num(nd)], ['all', _t('v.0112')]].forEach(function (f) { seg.append(btn(f[1], function () { gf.f = f[0]; rerender(); }, gf.f === f[0] ? 'on' : '')); });
    root.append(h('div', { class: 'toolbar' }, seg, late ? h('span', { class: 'tag hot', text: _t('gl.late', { n: OS.i18n.num(late) }) }) : null));
    var list = S().goals.filter(function (x) { return gf.f === 'all' || (gf.f === 'done') === goalDone(x); });
    list.sort(function (a, b) { return (a.deadline || '9999').localeCompare(b.deadline || '9999'); });
    if (!list.length) root.append(empty(_t('gl.none')));
    var g = h('div', { class: 'cards gl-cards' });
    list.forEach(function (x) {
      var p = goalProg(x), a = U.areaOf(x.areaId), d = x.deadline ? daysTo(x.deadline) : null, done = p.pct >= 100, col = a ? a.color : 'var(--accent)';
      var extra = null;
      if ((!x.type || x.type === 'manual') && !(x.ms && x.ms.length)) {
        var r = h('input', { type: 'range', min: 0, max: 100, step: 5, value: x.progress || 0, 'aria-label': _t('v.0308',{title:x.title}) });
        r.addEventListener('change', function () { x.progress = +r.value; save(); rerender(); });
        extra = r;
      }
      var dl = d == null ? null : h('span', { class: 'tag' + (d < 0 && !done ? ' hot' : ''), text: done ? _t('v.0309') : d < 0 ? _t('v.0311',{v:-d}) : _t('v.0314',{d:d, nice:U.nice(x.deadline)}) });
      g.append(h('div', { class: 'scard goal gl' + (done ? ' done' : ''), style: { '--c': col } },
        h('div', { class: 'gl-top' }, ringSvg(p.pct, col), h('div', { class: 'gl-tt' }, h('h3', { text: x.title, dir: 'auto' }), h('small', { class: 'muted', text: p.text }), h('div', { class: 'gl-tags' }, areaChip(x.areaId), dl)),
          h('button', { class: 'mini', type: 'button', onclick: function () { editGoal(x); } }, _t('v.0049'))),
        x.type === 'project' ? nextStepRow(x) : null,
        (!x.type || x.type === 'manual') ? milestones(x) : null, extra));
    });
    root.append(g);
  };
  function editGoal(x) {
    var isNew = !x; x = x || { title: '', type: 'manual', areaId: '', deadline: '', progress: 0, targetHours: 50, skillId: '', projectId: '' };
    U.form(isNew ? _t('v.0315') : _t('v.0316'), [
      { k: 'title', label: _t('v.0074'), full: true }, { k: 'areaId', label: _t('v.0131'), type: 'select', options: U.areaOptions() }, { k: 'deadline', label: _t('v.0317'), type: 'date' },
      { k: 'type', label: _t('v.0318'), type: 'select', full: true, options: [['manual', _t('v.0319')], ['skill', _t('v.0320')], ['project', _t('v.0321')]] },
      { k: 'skillId', label: _t('v.0322'), type: 'select', options: U.skillOptions() }, { k: 'targetHours', label: _t('v.0323'), type: 'number', min: 1 },
      { k: 'projectId', label: _t('v.0324'), type: 'select', options: U.projectOptions() }, { k: 'progress', label: _t('v.0325'), type: 'number', min: 0, max: 100 }
    ], x, function (o) {
      if (!o.title) return false;
      if (isNew) S().goals.push(Object.assign({ id: U.uid() }, o)); else Object.assign(x, o);
      save(); rerender();
    }, isNew ? null : function () { S().goals.splice(S().goals.indexOf(x), 1); save(); });
  }
  function editEvent(e) {
    var isNew = !e; e = e || { title: '', date: '' };
    U.form(isNew ? _t('v.0326') : _t('v.0327'), [{ k: 'title', label: _t('v.0328'), full: true }, { k: 'date', label: _t('v.0329'), type: 'date' }, { k: 'time', label: _t('c.0149'), type: 'time' }, { k: 'remind', label: _t('rm.field'), type: 'select', options: U.remindOptions(), def: '-1' }], e, function (o) {
      var rem = (o.remind === '' || o.remind == null || isNaN(+o.remind)) ? -1 : +o.remind;
      if (!o.title || !o.date) { U.toast(_t('v.0330')); return false; }
      if (isNew) S().events.push({ id: U.uid(), title: o.title, date: o.date, time: o.time || '', remind: rem }); else Object.assign(e, o, { time: o.time || '', remind: rem });
      save(); rerender();
    }, isNew ? null : function () { S().events.splice(S().events.indexOf(e), 1); save(); });
  }

  /* ================= WEEKLY REVIEW ================= */
  function rangeStats(from, to) {
    var days = Math.round((U.parse(to) - U.parse(from)) / 864e5) + 1, done = 0, per = {}, pom = 0, hb = 0, moods = [], sd = {}, planned = 0, byDay = {};
    for (var i = 0; i < days; i++) { var d0 = U.addDays(from, i); planned += U.tasksOnAll(d0).length; }
    S().tasks.forEach(function (t) {
      if (U.isRep(t)) (t.doneDates || []).forEach(function (d) { if (d >= from && d <= to) { done++; byDay[d] = (byDay[d] || 0) + 1; } });
      else if (t.status === 'done' && t.doneAt) { var d = U.ymd(new Date(t.doneAt)); if (d >= from && d <= to) { done++; byDay[d] = (byDay[d] || 0) + 1; } }
    });
    S().sessions.forEach(function (x) {
      if (x.date < from || x.date > to) return;
      per[x.skillId] = (per[x.skillId] || 0) + x.minutes; sd[x.date] = 1;
      if (x.src === 'pomodoro') pom++;
    });
    S().habits.forEach(function (x) { for (var i = 0; i < days; i++) if (x.log[U.addDays(from, i)]) hb++; });
    for (var j = 0; j < days; j++) { var m = S().mood[U.addDays(from, j)]; if (m && m.mood) moods.push(m.mood); }
    var tot = 0; Object.keys(per).forEach(function (k) { tot += per[k]; });
    var st = { days: days, done: done, planned: planned, mins: tot, per: per, pom: pom, studyDays: Object.keys(sd).length,
      habit: S().habits.length ? hb / (S().habits.length * days) * 100 : null, mood: moods.length ? moods.reduce(function (a, b) { return a + b; }, 0) / moods.length : 0, byDay: byDay };
    var goal = (S().settings.weeklyGoal || 0) * days / 7, parts = [];
    if (planned) parts.push(Math.min(100, done / planned * 100));
    if (goal) parts.push(Math.min(100, tot / goal * 100));
    if (st.habit != null) parts.push(st.habit);
    st.auto = parts.length ? parts.reduce(function (a, b) { return a + b; }, 0) / parts.length : null;
    st.parts = { tasks: planned ? Math.min(100, done / planned * 100) : null, study: goal ? Math.min(100, tot / goal * 100) : null, habit: st.habit };
    return st;
  }
  /* ---------- automatic evaluation card ---------- */
  function gauge(score) {
    var R = 54, C = 2 * Math.PI * R, pct = score == null ? 0 : U.clamp(score, 0, 100) / 100;
    var col = score == null ? 'var(--muted)' : score >= 70 ? 'var(--good)' : score >= 40 ? 'var(--accent)' : 'var(--bad)';
    return svg('svg', { viewBox: '0 0 140 140', class: 'gauge', role: 'img', 'aria-label': _t('v.0335',{v:score == null ? _t('v.0332') : _t('v.0334',{score:Math.round(score)})}) },
      svg('circle', { cx: 70, cy: 70, r: R, class: 'g-b' }), svg('circle', { cx: 70, cy: 70, r: R, class: 'g-f', stroke: col, 'stroke-dasharray': C, 'stroke-dashoffset': C * (1 - pct), transform: 'rotate(-90 70 70)' }),
      svg('text', { x: 70, y: 78, 'text-anchor': 'middle', class: 'g-t' }, score == null ? '-' : String(Math.round(score))));
  }
  function scoreCard(ev, prev, rec, setSelf, title) {
    var I = OS.ins;
    if (!ev) return card(title, h('p', { class: 'muted', text: _t('v.0336') }));
    var left = h('div', { class: 'sc-l' }, gauge(ev.score), h('b', { class: 'grade', text: I.grade(ev.score) }),
      prev && prev.score != null && ev.score != null ? h('span', { class: Math.round(ev.score - prev.score) >= 0 ? 'up' : 'down', text: _t('v.0338',{v:(Math.round(ev.score - prev.score) >= 0 ? '▲ ' : '▼ ') + Math.abs(Math.round(ev.score - prev.score))}) }) : null,
      h('small', { class: 'muted', text: _t('v.0340',{confidence:ev.confidence}) }));
    var rows = h('div', { class: 'bars-list sc-rows' });
    Object.keys(I.W).forEach(function (k) {
      var v = ev.comp[k];
      rows.append(h('div', { class: 'brow', title: ev.why[k] || _t('v.0341') }, h('span', { class: 'bl', text: I.NAMES[k] }), bar(v == null ? 0 : v, v == null ? 'var(--line)' : v >= 70 ? 'var(--good)' : v >= 40 ? '' : 'var(--bad)'), h('span', { class: 'bv', text: v == null ? '-' : Math.round(v) })));
    });
    var list = h('ul', { class: 'ins' });
    var ins = I.insights(ev, prev, rec);
    ins.forEach(function (x) { list.append(h('li', { class: x.type }, h('i', { text: x.type === 'good' ? '✓' : x.type === 'warn' ? '!' : '→' }), h('span', { text: x.text, dir: 'auto' }))); });
    if (!ins.length) list.append(h('li', { class: 'tip' }, h('i', { text: '→' }), h('span', { text: _t('v.0342') })));
    /* what you wrote */
    var tx = ev.tx, tbox = h('div', { class: 'tx' });
    if (tx.words < 12) tbox.append(h('p', { class: 'muted', text: _t('v.0345',{words:tx.words}) }));
    else {
      var pos = tx.hits ? Math.round((tx.sentiment + 1) / 2 * 100) : 50;
      tbox.append(h('div', { class: 'meter', title: _t('v.0346') }, h('span', { text: _t('v.0347') }), h('div', { class: 'mt' }, h('i', { style: { insetInlineStart: pos + '%' } })), h('span', { text: _t('v.0348') })),
        h('p', { class: 'muted', text: _t('v.0355',{words:tx.words, pos:tx.pos, neg:tx.neg, v:tx.over ? ' ' + _t('v.0352',{over:tx.over}) : '', v2:tx.proc ? ' ' + _t('v.0354',{proc:tx.proc}) : ''}) }));
      if (tx.themes.length) tbox.append(h('div', { class: 'vals' }, tx.themes.map(function (t) { return h('span', { class: 'val', title: _t('v.0357',{n:t.n}), text: t.w + ' ×' + t.n, dir: 'auto' }); })));
    }
    var self = null;
    if (setSelf) {
      var gapTxt = rec.rating && ev.score != null ? (rec.rating * 10 >= ev.score ? ' ' + _t('v.0358') + ' ' : ' ' + _t('v.0359') + ' ') + Math.abs(Math.round(rec.rating * 10 - ev.score)) : '';
      self = h('details', { class: 'selfrate' }, h('summary', { text: _t('v.0361',{v:rec.rating ? ': ' + rec.rating + '/10' + gapTxt : ''}) }), ratingBox(rec, setSelf, null, _t('v.0362')));
    }
    return h('section', { class: 'card scorecard' }, h('div', { class: 'card-h' }, h('h2', { text: title }), h('small', { class: 'muted', text: _t('v.0363') })),
      h('div', { class: 'sc-top' }, left, rows), h('h3', { class: 'gh', text: _t('v.0364') }), list, h('h3', { class: 'gh', text: _t('v.0365') }), tbox, self,
      h('p', { class: 'muted fine', text: _t('v.0366') }));
  }
  function scoreMini(td) {
    var ev = OS.ins.evaluate(U.addDays(td, -6), td), first = ev && OS.ins.insights(ev, null, null)[0];
    return h('section', { class: 'card miniscore' }, h('div', { class: 'card-h' }, h('h2', { text: _t('v.0367') }), h('button', { class: 'mini', type: 'button', onclick: function () { OS.go('stats'); } }, _t('v.0368'))),
      h('div', { class: 'ms' }, gauge(ev && ev.score), h('div', null, h('b', { text: OS.ins.grade(ev && ev.score) }), h('p', { class: 'muted', text: first ? first.text : _t('v.0369'), dir: 'auto' }))));
  }


  /* ================= PROFILE (name + photo) ================= */
  function avatar(size) {
    var p = S().profile || {}, nm = (p.name || '').trim(), ini = nm ? Array.from(nm)[0].toUpperCase() : '';
    var el = h('span', { class: 'av', style: { '--s': size + 'px' }, 'aria-hidden': 'true' });
    if (p.avatar) el.append(h('img', { src: p.avatar, alt: '' })); else el.append(h('b', { text: ini || '◔' }));
    return el;
  }
  function resizePhoto(file, cb) {
    var fr = new FileReader();
    fr.onload = function () {
      var im = new Image();
      im.onload = function () {
        var n = 192, c = document.createElement('canvas'), s = Math.min(im.width, im.height);
        c.width = c.height = n; c.getContext('2d').drawImage(im, (im.width - s) / 2, (im.height - s) / 2, s, s, 0, 0, n, n);
        cb(c.toDataURL('image/jpeg', 0.82));
      };
      im.onerror = function () { U.toast(_t('v.0370')); };
      im.src = fr.result;
    };
    fr.readAsDataURL(file);
  }
  function profileCard() {
    var pf = S().profile || (S().profile = { name: '', avatar: '' });
    var nm = h('input', { type: 'text', value: pf.name || '', dir: 'auto', maxlength: 30, placeholder: _t('v.0371'), 'aria-label': _t('v.0372') });
    nm.addEventListener('change', function () { pf.name = nm.value.trim().slice(0, 30); save(); U.toast(_t('v.0373')); rerender(); });
    var file = h('input', { type: 'file', accept: 'image/*', hidden: true, 'aria-label': _t('v.0374') });
    file.addEventListener('change', function () { var f = file.files && file.files[0]; if (!f) return; if (f.size > 15e6) { U.toast(_t('v.0375')); return; } resizePhoto(f, function (d) { pf.avatar = d; save(); rerender(); }); });
    return card(_t('v.0376'), h('div', { class: 'profrow' }, avatar(84),
      h('div', { class: 'profform' }, h('label', { class: 'field' }, h('span', { text: _t('v.0129') }), nm),
        h('div', { class: 'vact' }, h('button', { class: 'btn', type: 'button', onclick: function () { file.click(); } }, pf.avatar ? _t('v.0377') : _t('v.0378')), pf.avatar ? h('button', { class: 'btn', type: 'button', onclick: function () { pf.avatar = ''; save(); rerender(); } }, _t('v.0379')) : null, file),
        h('p', { class: 'muted fine', text: _t('v.0380') }))));
  }
  OS.avatar = avatar;

  /* ================= DAY EVALUATION + ANALYSIS ================= */
  var CAUSE = { tasks: _t('v.0106'), study: _t('v.0381'), habits: _t('v.0072'), focus: _t('v.0382'), well: _t('v.0060') };
  function bandCls(s) { return s == null ? 'nd' : s >= 75 ? 'b4' : s >= 55 ? 'b3' : s >= 35 ? 'b2' : 'b1'; }
  function dayBox(ds) {
    var e = OS.ins.dayEval(ds), box = h('div', { class: 'daybox' });
    if (!e || e.score == null) { box.append(h('p', { class: 'muted', text: _t('v.0383') })); return box; }
    var top = h('div', { class: 'db-top' }, gauge(e.score), h('div', null, h('b', { class: 'grade', text: e.verdict }), h('small', { class: 'muted', text: U.nice(ds) })));
    box.append(top);
    var comp = h('div', { class: 'bars-list' });
    OS.ins.DAYCOMP.forEach(function (k) { var v = e.comp[k]; if (v == null) return; comp.append(h('div', { class: 'brow', title: e.why[k] || '' }, h('span', { class: 'bl', text: CAUSE[k] }), bar(v, v >= 70 ? 'var(--good)' : v >= 40 ? '' : 'var(--bad)'), h('span', { class: 'bv', text: Math.round(v) + '%' }))); });
    box.append(comp);
    if (e.weak.length) box.append(h('h3', { class: 'gh', text: e.score >= 55 ? _t('v.0384') : _t('v.0385') }), h('ul', { class: 'ins' }, e.weak.map(function (t) { return h('li', { class: 'warn' }, h('i', { text: '!' }), h('span', { text: t, dir: 'auto' })); })));
    if (e.good.length) box.append(h('h3', { class: 'gh', text: e.score >= 55 ? _t('v.0386') : _t('v.0387') }), h('ul', { class: 'ins' }, e.good.map(function (t) { return h('li', { class: 'good' }, h('i', { text: '✓' }), h('span', { text: t, dir: 'auto' })); })));
    return box;
  }
  function dayCard(td) {
    var y = U.addDays(td, -1), e = OS.ins.dayEval(td), ey = OS.ins.dayEval(y);
    var head2 = h('div', { class: 'card-h' }, h('h2', { text: _t('v.0388') }), h('button', { class: 'mini', type: 'button', onclick: function () { OS.go('stats'); } }, _t('v.0389')));
    var body = dayBox(td);
    var yl = ey && ey.score != null ? h('p', { class: 'muted fine', text: _t('v.0391',{score:Math.round(ey.score), verdict:ey.verdict, v:ey.weak[0] ? ' · ' + ey.weak[0] : ''}) }) : null;
    return h('section', { class: 'card daycard' }, head2, body, yl);
  }
  var AN = { n: 30 };
  V.analysis = function (root) {
    var I = OS.ins, td = U.today();
    root.append(head(_t('v.0392'), _t('v.0393')));
    var sg = h('div', { class: 'seg', role: 'group', 'aria-label': _t('v.0394') });
    [14, 30, 60, 90].forEach(function (n) { sg.append(h('button', { type: 'button', class: n === AN.n ? 'on' : '', onclick: function () { AN.n = n; rerender(); } }, _t('v.0396',{n:n}))); });
    root.append(sg);
    var P = I.profile(AN.n);
    if (P.days.length < 3) { root.append(empty(_t('v.0397'), btn(_t('v.0067'), function () { U.openStudy(); }, 'primary'))); return; }
    var wk = P.worstWd, bw = P.bestWd;
    root.append(h('div', { class: 'stats' },
      stat(_t('v.0398'), Math.round(P.avg) + ' / 100', I.grade(P.avg), P.avg),
      stat(_t('v.0399'), _t('v.0400',{good:P.good, count:P.days.length}), _t('v.0402',{good:Math.round(P.good / P.days.length * 100)}), P.good / P.days.length * 100),
      stat(_t('v.0403') + '<40)', String(P.weakN), P.weakN ? _t('v.0405',{v:CAUSE[Object.keys(P.causes).sort(function (a, b) { return P.causes[b] - P.causes[a]; })[0]] || '-'}) : _t('v.0406')),
      stat(_t('v.0407'), String(P.streak), _t('v.0409',{bestStreak:P.bestStreak}))));
    /* daily score chart + colour strip */
    var data = P.days.map(function (e) { return { l: U.parse(e.d).getDate(), v: Math.round(e.score), hi: e.d === td, tip: U.nice(e.d) + ': ' + Math.round(e.score) + ' · ' + e.verdict }; });
    var strip = h('div', { class: 'dstrip', role: 'list' });
    P.days.forEach(function (e) { strip.append(h('button', { type: 'button', role: 'listitem', class: 'dcell ' + bandCls(e.score), title: U.nice(e.d) + ': ' + Math.round(e.score), 'aria-label': U.nice(e.d) + ' ' + Math.round(e.score), onclick: function () { U.modal(U.nice(e.d), dayBox(e.d), []); } })); });
    root.append(card(_t('v.0410'), h('div', null, barChart(data, { min: 100, label: _t('v.0411') }), strip, h('div', { class: 'legend' }, [_t('v.0412'), _t('v.0413'), _t('v.0414'), _t('v.0415')].map(function (x) { var q = x.split(':'); return h('span', null, h('i', { class: 'dcell ' + q[0] }), q[1]); })))));
    /* weekday profile */
    var wd = P.byWd.map(function (w) { return { l: U.DAYS_S[w.dw], v: w.avg == null ? 0 : Math.round(w.avg), tip: _t('v.0419',{v:U.DAYS[w.dw], v2:w.avg == null ? _t('v.0417') : Math.round(w.avg), n:w.n}), hi: bw && w === bw }; });
    var wnote = [];
    if (bw) wnote.push(_t('v.0422',{v:U.DAYS[bw.dw], avg:Math.round(bw.avg)}));
    if (wk && wk !== bw) wnote.push(_t('v.0426',{v:U.DAYS[wk.dw], avg:Math.round(wk.avg), v2:wk.cause ? _t('v.0425',{v:CAUSE[wk.cause]}) : '.'}));
    var hmax = Math.max.apply(null, P.hours), hrs = P.hours.map(function (v, i) { return { l: i, v: Math.round(v), hi: v === hmax && v > 0, tip: i + ':00 · ' + U.fmtMin(Math.round(v)) }; });
    var bh = hmax ? P.hours.indexOf(hmax) : null;
    root.append(h('div', { class: 'two even' },
      card(_t('v.0427'), h('div', null, barChart(wd, { min: 100, label: _t('v.0428') }), h('p', { class: 'muted', text: wnote.join(' ') || _t('v.0429') }))),
      card(_t('v.0430'), h('div', null, barChart(hrs, { label: _t('v.0431') }), h('p', { class: 'muted', text: bh == null ? _t('v.0432') : _t('v.0435',{bh:bh, fmtMin:U.fmtMin(Math.round(hmax))}) })))));
    /* causes */
    var ck = Object.keys(P.causes).sort(function (a, b) { return P.causes[b] - P.causes[a]; }), cl = h('div', { class: 'bars-list' });
    ck.forEach(function (k) { cl.append(h('div', { class: 'brow' }, h('span', { class: 'bl', text: CAUSE[k] }), bar(P.causes[k] / P.weakN * 100, 'var(--bad)'), h('span', { class: 'bv', text: _t('v.0437',{v:P.causes[k]}) }))); });
    function dlist(arr) {
      var l = h('div', { class: 'dlist' });
      arr.forEach(function (e) { l.append(h('button', { type: 'button', class: 'drow', onclick: function () { U.modal(U.nice(e.d), dayBox(e.d), []); } }, h('b', { class: 'dcell ' + bandCls(e.score), text: Math.round(e.score) }), h('span', { class: 'dd', text: U.nice(e.d) }), h('span', { class: 'dn muted', text: (e.score >= 55 ? e.good[0] : e.weak[0]) || e.verdict, dir: 'auto' }))); });
      return l;
    }
    root.append(h('div', { class: 'two even' }, card(_t('v.0438'), ck.length ? cl : h('p', { class: 'muted', text: _t('v.0439') })), card(_t('v.0440'), dlist(P.best))));
    if (P.worst[0] && P.worst[0].score < 55) root.append(card(_t('v.0441'), dlist(P.worst)));
    root.append(h('p', { class: 'muted fine', text: _t('v.0442') }));
  };

  function weekStats(ws) { return rangeStats(ws, U.addDays(ws, 6)); }
  function delta(a, b) { if (!b) return a ? _t('v.0443') : ''; var d = Math.round((a - b) / b * 100); return _t('v.0445',{v:(d >= 0 ? '▲ ' : '▼ ') + Math.abs(d)}); }
  /* 1-10 self rating, shown next to the system's own score */
  function ratingBox(rec, onSet, auto, label) {
    var row = h('div', { class: 'rate' });
    for (var i = 1; i <= 10; i++) row.append(h('button', { class: 'rb' + (rec.rating === i ? ' on' : ''), type: 'button', 'aria-pressed': String(rec.rating === i), onclick: (function (n) { return function () { onSet(rec.rating === n ? 0 : n); }; })(i) }, String(i)));
    return h('div', { class: 'ratebox' }, h('div', { class: 'rh' }, h('b', { text: label }), auto != null ? h('span', { class: 'muted', text: _t('v.0447',{auto:(auto / 10).toFixed(1)}) }) : null), row,
      h('small', { class: 'muted', text: _t('v.0448') }));
  }
  V.review = function (root, arg) {
    var ws = U.weekStart(arg && /^\d{4}-\d{2}-\d{2}$/.test(arg) ? arg : U.today()), we = U.addDays(ws, 6), wn = U.weekNo(ws), cur = weekStats(ws), prev = weekStats(U.addDays(ws, -7));
    root.append(head(_t('v.0449'), _t('v.0451',{v:wn[1], v2:wn[0], nice:U.nice(ws), nice2:U.nice(we)}), [
      btn(PREV, function () { OS.go('review/' + U.addDays(ws, -7)); }, 'ic'), btn(_t('v.0031'), function () { OS.go('review'); }), btn(NEXT, function () { OS.go('review/' + U.addDays(ws, 7)); }, 'ic')]));
    root.append(yearCard());
    root.append(h('div', { class: 'stats' },
      stat(_t('v.0452'), String(cur.done), delta(cur.done, prev.done)), stat(_t('v.0073'), U.fmtMin(cur.mins), delta(cur.mins, prev.mins)),
      stat(_t('v.0453'), cur.studyDays + ' / 7', _t('v.0455',{pom:cur.pom}), cur.studyDays / 7 * 100), stat(_t('v.0456'), cur.habit == null ? '-' : cur.habit.toFixed(0) + '%', null, cur.habit),
      stat(_t('v.0457'), cur.mood ? U.num(cur.mood, 1) + ' / 5' : '-', cur.mood ? '' : _t('v.0458'))));
    var RR = S().reviews[ws] || (S().reviews[ws] = {});
    root.append(scoreCard(OS.ins.evaluate(ws, we), OS.ins.evaluate(U.addDays(ws, -7), U.addDays(ws, -1)), RR, function (n) { RR.rating = n; RR.at = Date.now(); save(); rerender(); }, _t('v.0459')));
    var keys = Object.keys(cur.per).sort(function (a, b) { return cur.per[b] - cur.per[a]; }), list = h('div', { class: 'bars-list' });
    if (!keys.length) list.append(h('p', { class: 'muted', text: _t('v.0460') }));
    keys.forEach(function (k) { var sk = U.byId(S().skills, k), a = sk && U.areaOf(sk.areaId); list.append(h('div', { class: 'brow' }, h('span', { class: 'bl', text: sk ? sk.name : _t('v.0182'), dir: 'auto' }), bar(cur.per[k] / cur.mins * 100, a && a.color), h('span', { class: 'bv', text: U.fmtMin(cur.per[k]) }))); });
    var R = S().reviews[ws] || {};
    function ta(k, label, ph) {
      var t = h('textarea', { rows: 3, dir: 'auto', placeholder: ph, 'aria-label': label }); t.value = R[k] || '';
      t.addEventListener('input', function () { var o = S().reviews[ws] || (S().reviews[ws] = {}); o[k] = t.value; o.at = Date.now(); save(); });
      return h('label', { class: 'field full' }, h('span', { text: label }), t);
    }
    var nextTa = ta('next', _t('v.0461'), _t('v.0462'));
    var reflect = h('div', { class: 'fgrid' }, ta('wins', _t('v.0463'), ''), ta('hard', _t('v.0464'), ''), ta('learn', _t('v.0465'), ''), nextTa);
    root.append(h('div', { class: 'two even' }, card(_t('v.0466'), list), card(_t('v.0467'), h('div', null, reflect,
      h('div', { class: 'row-end' }, btn(_t('v.0468'), function () {
        var lines = (S().reviews[ws] && S().reviews[ws].next || '').split('\n').map(function (l) { return l.trim(); }).filter(Boolean);
        if (!lines.length) { U.toast(_t('v.0469')); return; }
        lines.forEach(function (l) { U.addTask({ title: l, date: U.addDays(ws, 7), prio: 1 }); });
        U.toast(_t('v.0472',{linesCount:lines.length, nice:U.nice(U.addDays(ws, 7))}));
      }, 'primary'))))));
    var trend = [], t0 = U.weekStart(U.today());
    for (var w = 11; w >= 0; w--) { var wk = U.addDays(t0, -7 * w), e2 = OS.ins.evaluate(wk, U.addDays(wk, 6)), sv = e2 && e2.score != null ? Math.round(e2.score) : 0; trend.push({ l: U.weekNo(wk)[1], v: sv, hi: wk === ws, tip: _t('v.0473',{v:U.weekNo(wk)[1], v2:e2 && e2.score != null ? sv + ' / 100' : _t('v.0417')}) }); }
    root.append(card(_t('v.0474'), barChart(trend, { label: _t('v.0475'), min: 100 })));
    var keysR = Object.keys(S().reviews).filter(function (k) { return k !== ws && (S().reviews[k].wins || S().reviews[k].hard || S().reviews[k].learn || S().reviews[k].next); }).sort().reverse().slice(0, 10);
    if (keysR.length) {
      var hl = h('div', { class: 'slog' });
      keysR.forEach(function (k) { var r = S().reviews[k]; hl.append(h('button', { class: 'uprow', type: 'button', onclick: function () { OS.go('review/' + k); } }, h('span', { text: _t('v.0096',{v:U.weekNo(k)[1], nice:U.nice(k)}) }), h('b', { class: 'ln', text: (r.wins || r.learn || r.hard || r.next || '').split('\n')[0].slice(0, 70), dir: 'auto' }))); });
      root.append(card(_t('v.0476'), hl));
    }
  };

  /* ================= STATS ================= */
  V.stats = function (root) {
    var td = U.today(), mm = U.minutesByDay(), s30 = U.skillMinutes(null, U.addDays(td, -29), td), ws = U.weekStart(td), lw = U.addDays(ws, -7);
    var thisW = U.skillMinutes(null, ws, td), lastW = U.skillMinutes(null, lw, U.addDays(ws, -1));
    var doneTasks = S().tasks.reduce(function (n, t) { return n + (U.isRep(t) ? (t.doneDates || []).length : (t.status === 'done' ? 1 : 0)); }, 0);
    var done30 = S().tasks.reduce(function (n, t) {
      if (U.isRep(t)) return n + (t.doneDates || []).filter(function (d) { return d >= U.addDays(td, -29); }).length;
      return n + (t.status === 'done' && t.doneAt >= Date.now() - 30 * 864e5 ? 1 : 0);
    }, 0);
    var best = S().habits.reduce(function (m, x) { return Math.max(m, U.habitStreak(x)); }, 0);
    var pomoN = S().sessions.filter(function (x) { return x.src === 'pomodoro'; }).length;
    root.append(head(_t('v.0477'), _t('v.0478')));
    var diff = lastW ? Math.round((thisW - lastW) / lastW * 100) : null;
    root.append(h('div', { class: 'stats' }, stat(_t('v.0479'), _t('v.0152',{hours:U.hours(U.skillMinutes())})), stat(_t('v.0480'), _t('v.0152',{hours:U.hours(s30)}), _t('v.0483',{fmtMin:U.fmtMin(s30 / 30)})),
      stat(_t('v.0031'), U.fmtMin(thisW), diff == null ? '' : _t('v.0485',{v:(diff >= 0 ? '▲ ' : '▼ ') + Math.abs(diff)})), stat(_t('v.0486'), String(pomoN)),
      stat(_t('v.0452'), String(doneTasks), _t('v.0488',{done30:done30})), stat(_t('v.0489'), String(best), _t('v.0490'))));
    var days = []; for (var i = 29; i >= 0; i--) { var d = U.addDays(td, -i); days.push({ l: U.parse(d).getDate(), v: Math.round((mm[d] || 0) / 6) / 10, hi: d === td, tip: U.nice(d) + ': ' + U.fmtMin(mm[d] || 0) }); }
    var wd = [0, 0, 0, 0, 0, 0, 0], cnt = [0, 0, 0, 0, 0, 0, 0];
    Object.keys(mm).forEach(function (k) { var x = U.dayIdx(U.parse(k).getDay()); wd[x] += mm[k]; cnt[x]++; });
    var wdata = U.weekOrder().map(function (dw, idx) { return { l: U.DAYS_S[dw], v: cnt[idx] ? Math.round(wd[idx] / cnt[idx] / 6) / 10 : 0 }; });
    root.append(h('div', { class: 'two even' }, card(_t('v.0491'), barChart(days)), card(_t('v.0492'), barChart(wdata, { h: 130 }))));
    var sk = h('div', { class: 'bars-list' }), tot = U.skillMinutes() || 1;
    S().skills.map(function (s) { return [s, U.skillMinutes(s.id)]; }).sort(function (a, b) { return b[1] - a[1]; }).forEach(function (r) {
      var a = U.areaOf(r[0].areaId);
      sk.append(h('div', { class: 'brow' }, h('span', { class: 'bl', text: r[0].name, dir: 'auto' }), bar(r[1] / tot * 100, a && a.color), h('span', { class: 'bv', text: U.fmtMin(r[1]) })));
    });
    if (!S().skills.length) sk.append(h('p', { class: 'muted', text: _t('v.0493') }));
    var ac = {}; S().tasks.forEach(function (t) { var c = U.isRep(t) ? (t.doneDates || []).length : (t.status === 'done' ? 1 : 0); if (c) ac[t.areaId || ''] = (ac[t.areaId || ''] || 0) + c; });
    root.append(h('div', { class: 'two even' }, card(_t('v.0494'), sk), card(_t('v.0495'), areaDonutList(ac))));
    root.append(card(_t('v.0496'), weekStrip(false)));
    root.append(card(_t('v.0497'), heatmap(mm, 26, 'min')));
    var md = []; for (var q = 29; q >= 0; q--) { var dd = U.addDays(td, -q), mo = S().mood[dd] || {}; md.push({ l: U.parse(dd).getDate(), v: mo.mood || 0, hi: dd === td, tip: _t('v.0500',{nice:U.nice(dd), mood:mo.mood || '-', energy:mo.energy || '-'}) }); }
    if (md.some(function (x) { return x.v; })) root.append(card(_t('v.0501'), barChart(md, { h: 110, min: 5, label: _t('v.0060') })));
    var hb = S().habits.map(function (x) { var r = 0; for (var j = 0; j < 30; j++) if (x.log[U.addDays(td, -j)]) r++; return [x, r]; }).sort(function (a, b) { return b[1] - a[1]; });
    if (hb.length) { var hl = h('div', { class: 'bars-list' }); hb.forEach(function (r) { hl.append(h('div', { class: 'brow' }, h('span', { class: 'bl', text: r[0].name, dir: 'auto' }), bar(r[1] / 30 * 100), h('span', { class: 'bv', text: r[1] + '/30' }))); }); root.append(card(_t('v.0502'), hl)); }
  };


  /* ================= MONTHLY REVIEW ================= */
  V.month = function (root, arg) {
    var ym = arg && /^\d{4}-\d{2}$/.test(arg) ? arg : U.today().slice(0, 7), y = +ym.slice(0, 4), m = +ym.slice(5, 7);
    var from = ym + '-01', last = new Date(y, m, 0).getDate(), to = ym + '-' + U.p2(last);
    function shift(n) { var d = new Date(y, m - 1 + n, 1); return d.getFullYear() + '-' + U.p2(d.getMonth() + 1); }
    var cur = rangeStats(from, to), pv = (function () { var q = shift(-1), d = new Date(+q.slice(0, 4), +q.slice(5, 7), 0).getDate(); return rangeStats(q + '-01', q + '-' + U.p2(d)); })();
    root.append(head(_t('v.0503'), U.MONTHS[m - 1] + ' ' + y, [btn(PREV, function () { OS.go('month/' + shift(-1)); }, 'ic'), btn(_t('v.0504'), function () { OS.go('month'); }), btn(NEXT, function () { OS.go('month/' + shift(1)); }, 'ic')]));
    var goalM = (S().settings.weeklyGoal || 0) * last / 7;
    root.append(h('div', { class: 'stats' },
      stat(_t('v.0452'), String(cur.done), delta(cur.done, pv.done)), stat(_t('v.0073'), U.fmtMin(cur.mins), delta(cur.mins, pv.mins), goalM ? cur.mins / goalM * 100 : null),
      stat(_t('v.0453'), cur.studyDays + ' / ' + last, _t('v.0455',{pom:cur.pom}), cur.studyDays / last * 100), stat(_t('v.0456'), cur.habit == null ? '-' : cur.habit.toFixed(0) + '%', null, cur.habit),
      stat(_t('v.0457'), cur.mood ? U.num(cur.mood, 1) + ' / 5' : '-')));
    var R = S().monthReviews[ym] || (S().monthReviews[ym] = {});
    var pq = shift(-1), pd = new Date(+pq.slice(0, 4), +pq.slice(5, 7), 0).getDate();
    root.append(scoreCard(OS.ins.evaluate(from, to), OS.ins.evaluate(pq + '-01', pq + '-' + U.p2(pd)), R, function (n) { R.rating = n; R.at = Date.now(); save(); rerender(); }, _t('v.0505')));
    /* per-week bars + weekly ratings */
    var weeks = [], ws0 = U.weekStart(from);
    for (var w = ws0; w <= to; w = U.addDays(w, 7)) { var rr = S().reviews[w] || {}, st = weekStats(w); weeks.push({ l: U.weekNo(w)[1], v: Math.round(st.mins / 6) / 10, tip: _t('v.0508',{v:U.weekNo(w)[1], fmtMin:U.fmtMin(st.mins), v2:rr.rating ? ' ' + _t('v.0507',{rating:rr.rating}) : ''}) }); }
    var rated = []; for (var w2 = ws0; w2 <= to; w2 = U.addDays(w2, 7)) { var rv = S().reviews[w2]; if (rv && rv.rating) rated.push(rv.rating); }
    var keys = Object.keys(cur.per).sort(function (a, b) { return cur.per[b] - cur.per[a]; }), list = h('div', { class: 'bars-list' });
    if (!keys.length) list.append(h('p', { class: 'muted', text: _t('v.0509') }));
    keys.forEach(function (k) { var sk = U.byId(S().skills, k), a = sk && U.areaOf(sk.areaId); list.append(h('div', { class: 'brow' }, h('span', { class: 'bl', text: sk ? sk.name : _t('v.0182'), dir: 'auto' }), bar(cur.per[k] / cur.mins * 100, a && a.color), h('span', { class: 'bv', text: U.fmtMin(cur.per[k]) }))); });
    root.append(h('div', { class: 'two even' }, card(_t('v.0510'), h('div', null, barChart(weeks), rated.length ? h('p', { class: 'muted ctr', text: _t('v.0512',{reduce:(rated.reduce(function (a, b) { return a + b; }, 0) / rated.length).toFixed(1)}) }) : null)), card(_t('v.0494'), list)));
    function ta(k, label, ph) {
      var t = h('textarea', { rows: 3, dir: 'auto', placeholder: ph, 'aria-label': label }); t.value = R[k] || '';
      t.addEventListener('input', function () { R[k] = t.value; R.at = Date.now(); save(); });
      return h('label', { class: 'field full' }, h('span', { text: label }), t);
    }
    root.append(card(_t('v.0513'), h('div', { class: 'fgrid' }, ta('wins', _t('v.0514'), ''), ta('hard', _t('v.0515'), ''), ta('learn', _t('v.0516'), ''), ta('next', _t('v.0517'), ''))));
    var past = Object.keys(S().monthReviews).filter(function (k) { var r = S().monthReviews[k]; return k !== ym && (r.rating || r.wins || r.hard || r.learn || r.next); }).sort().reverse().slice(0, 12);
    if (past.length) {
      var pl = h('div', { class: 'slog' });
      past.forEach(function (k) { var r = S().monthReviews[k]; pl.append(h('button', { class: 'uprow', type: 'button', onclick: function () { OS.go('month/' + k); } }, h('span', { text: U.MONTHS[+k.slice(5, 7) - 1] + ' ' + k.slice(0, 4) }), h('b', { text: r.rating ? r.rating + ' / 10' : '' }))); });
      root.append(card(_t('v.0518'), pl));
    }
  };
  /* ================= SETTINGS ================= */
  V.settings = function (root) {
    var st = S().settings;
    if (!st.studyDays) st.studyDays = 5; if (!st.minSession) st.minSession = 25; if (!st.wheelDays) st.wheelDays = 14; if (!Array.isArray(st.restDays)) st.restDays = [];
    root.append(head(_t('v.0519'), OS.sync && OS.sync.user() ? _t('v.0520') : _t('v.0521')));
    function num(label, k, a, b, unit, after) {
      var i = h('input', { type: 'number', min: a, max: b, value: st[k], dir: 'ltr', 'aria-label': label });
      i.addEventListener('change', function () { st[k] = U.clamp(Math.round(+i.value) || a, a, b); i.value = st[k]; save(); if (after) after(); });
      return h('label', { class: 'field' }, h('span', { text: label + (unit ? ' (' + unit + ')' : '') }), i);
    }
    root.append(profileCard());
    if (OS.sync) root.append(OS.sync.card());
    if (OS.pro) root.append(OS.pro.card());
    root.append(card(_t('v.0526'), h('div', null, h('p', { class: 'muted', text: _t('v.0527') }),
      h('div', { class: 'fgrid' }, num(_t('v.0528'), 'dailyGoal', 10, 1440, _t('v.0210')), num(_t('v.0529'), 'weeklyGoal', 30, 10080, _t('v.0210'))))));
    /* measuring rules: everything the automatic evaluation compares against is yours to set */
    (function () {
      var I = OS.ins, K = I.cfg();
      var rd = h('div', { class: 'chk' });
      U.weekOrder().forEach(function (dw) {
        var on = (st.restDays || []).indexOf(dw) >= 0, cb = h('input', { type: 'checkbox', checked: on, 'aria-label': _t('v.0531',{v:U.DAYS[dw]}) });
        cb.checked = on;
        cb.addEventListener('change', function () { var s = new Set(st.restDays || []); if (cb.checked) s.add(dw); else s.delete(dw); st.restDays = Array.from(s); save(); });
        rd.append(h('label', null, cb, h('span', { text: U.DAYS[dw] })));
      });
      var wg = h('div', { class: 'fgrid' });
      Object.keys(I.W).forEach(function (k) {
        var i = h('input', { type: 'number', min: 0, max: 100, value: K.weights[k], dir: 'ltr', 'aria-label': _t('v.0533',{v:I.NAMES[k]}) });
        i.addEventListener('change', function () { st.weights = st.weights || {}; st.weights[k] = U.clamp(Math.round(+i.value) || 0, 0, 100); i.value = st.weights[k]; save(); });
        wg.append(h('label', { class: 'field' }, h('span', { text: I.NAMES[k] }), i));
      });
      root.append(card(_t('v.0534'), h('div', null,
        h('p', { class: 'muted', text: _t('v.0535') }),
        h('div', { class: 'fgrid' }, num(_t('v.0536'), 'studyDays', 1, 7, _t('v.0537')), num(_t('v.0538'), 'minSession', 5, 180, _t('v.0210')), num(_t('v.0539'), 'wheelDays', 7, 365, _t('v.0537'))),
        h('h3', { class: 'gh', text: _t('v.0540') }), rd,
        h('h3', { class: 'gh', text: _t('v.0541') }), wg,
        h('div', { class: 'vact' }, btn(_t('v.0542'), function () { delete st.weights; save(); rerender(); }))))); 
    })();
    root.append(card(_t('v.0190'), h('div', null, h('p', { class: 'muted', text: _t('v.0543') }), btn(_t('v.0544'), function () { OS.go('pomodoro'); }))));

    /* look */
    var sw = h('div', { class: 'swatches', role: 'radiogroup', 'aria-label': _t('v.0545') });
    function swatch(label, key, col) {
      var on = String(st.accent) === String(key);
      return h('button', { class: 'sw' + (on ? ' on' : ''), type: 'button', role: 'radio', 'aria-checked': String(on), title: label, style: { '--sw': col }, onclick: function () { st.accent = key; save(); OS.applyTheme(); rerender(); } }, h('span', { text: label }));
    }
    sw.append(swatch(_t('v.0546'), '', 'var(--teal)'));
    U.ACCENTS.forEach(function (a, i) { sw.append(swatch(a[0], String(i), a[1])); });
    var custom = h('input', { type: 'color', value: /^#/.test(st.accent) ? st.accent : '#0F766E', 'aria-label': _t('v.0547') });
    custom.addEventListener('input', function () { st.accent = custom.value; save(); OS.applyTheme(); });
    custom.addEventListener('change', function () { rerender(); });
    var theme = h('select'); [['dark', _t('v.0548')], ['light', _t('v.0549')]].forEach(function (o) { theme.append(h('option', { value: o[0], text: o[1] })); }); theme.value = document.documentElement.dataset.theme;
    theme.addEventListener('change', function () { document.documentElement.dataset.theme = theme.value; try { localStorage.setItem('theme', theme.value); } catch (e) { /* ignore */ } OS.applyTheme(); rerender(); });
    var I18 = OS.i18n, langSel = h('select', { 'aria-label': _t('v.langLabel') });
    langSel.append(h('option', { value: 'auto', text: _t('v.langAuto') }));
    Object.keys(I18.langs).forEach(function (c) { langSel.append(h('option', { value: c, text: I18.langs[c].name, lang: c })); });
    langSel.value = I18.auto ? 'auto' : I18.lang;
    langSel.addEventListener('change', function () { I18.setLang(langSel.value); });
    root.append(card(_t('v.0550'), h('div', null, h('div', { class: 'field' }, h('span', { text: _t('v.0551') }), sw), h('div', { class: 'fgrid', style: { marginTop: '12px' } }, h('label', { class: 'field' }, h('span', { text: _t('v.0552') }), custom), h('label', { class: 'field' }, h('span', { text: _t('v.0553') }), theme), h('label', { class: 'field' }, h('span', { text: _t('v.langLabel') }), langSel)))));

    /* calendar */
    var wsSel = h('select'); [[6, _t('v.0015')], [0, _t('v.0009')], [1, _t('v.0010')]].forEach(function (o) { wsSel.append(h('option', { value: o[0], text: o[1] })); }); wsSel.value = st.weekStart;
    wsSel.addEventListener('change', function () { st.weekStart = +wsSel.value; save(); rerender(); });
    root.append(card(_t('v.0097'), h('div', { class: 'fgrid' }, h('label', { class: 'field' }, h('span', { text: _t('v.0554') }), wsSel), h('p', { class: 'muted', text: _t('v.0555') }))));

    /* project columns */
    var colBox = h('div');
    function drawCols() {
      colBox.textContent = '';
      var c = st.columns;
      c.forEach(function (col, i) {
        var inp = h('input', { type: 'text', value: col[1], dir: 'auto', 'aria-label': _t('v.0556') });
        inp.addEventListener('change', function () { if (inp.value.trim()) { col[1] = inp.value.trim(); save(); } });
        var last = i === c.length - 1;
        colBox.append(h('div', { class: 'arow col' }, h('span', { class: 'muted', text: last ? _t('v.0120') : String(i + 1) }), inp,
          last ? h('span') : h('button', { class: 'mini', type: 'button', 'aria-label': _t('v.0557'), onclick: function () {
            U.confirmBox(_t('v.0560',{v:col[1]}), function () { S().tasks.forEach(function (t) { if (t.status === col[0]) t.status = c[0][0] === col[0] ? c[1][0] : c[0][0]; }); c.splice(i, 1); save(); drawCols(); });
          } }, '✕')));
      });
      colBox.append(inlineAdd(_t('v.0561'), function (v) { c.splice(c.length - 1, 0, [U.uid(), v]); save(); drawCols(); }));
    }
    drawCols();
    root.append(card(_t('v.0562'), h('div', null, h('p', { class: 'muted', text: _t('v.0563') }), colBox)));

    var last = st.lastBackup ? OS.i18n.date(st.lastBackup) : _t('v.0564');
    /* import: size limit, validation, preview with counts, then replace or merge. U.reset stores a safety copy first. */
    var IMP_MAX = 5 * 1024 * 1024, IMP_ROWS = [[_t('v.0106'), 'tasks'], [_t('v.0263'), 'areas'], [_t('v.0565'), 'sessions'], [_t('v.0072'), 'habits'], [_t('v.0526'), 'goals'], [_t('v.0566'), 'notes']];
    function importFlow(f) {
      if (f.size > IMP_MAX) { U.toast(_t('v.0567')); return; }
      var r = new FileReader();
      r.onerror = function () { U.toast(_t('v.0568')); };
      r.onload = function () {
        var raw; try { raw = JSON.parse(r.result); } catch (e) { U.toast(_t('v.0569')); return; }
        var core = ['tasks', 'areas', 'sessions', 'habits'].filter(function (k) { return raw && Array.isArray(raw[k]); }).length, rep = {}, inc = core >= 2 ? U.validate(raw, rep) : null;
        if (!inc) { U.toast(_t('v.0570')); return; }
        var cur = S(), mg = U.mergeData(cur, inc), has = U.hasUserData(cur), mode = has ? 'merge' : 'replace';
        var tbl = h('table', { class: 'imp-tbl' }, h('thead', null, h('tr', null, h('th', { text: _t('v.0571') }), h('th', { text: _t('v.0572') }), h('th', { text: _t('v.0573') }), h('th', { text: _t('v.0574') }))));
        var tb = h('tbody'); IMP_ROWS.forEach(function (x) { tb.append(h('tr', null, h('td', { text: x[0] }), h('td', { text: String(inc[x[1]].length) }), h('td', { text: String(cur[x[1]].length) }), h('td', { text: String(mg.added[x[1]] || 0) }))); }); tbl.append(tb);
        var body = h('div'), go = h('button', { class: 'btn primary', type: 'button' });
        function radio(v, label, note) { var i = h('input', { type: 'radio', name: 'imp-mode', value: v }); i.checked = v === mode; i.addEventListener('change', function () { mode = v; paint(); }); return h('label', { class: 'org-chk' }, i, h('span', null, h('b', { text: label }), h('small', { class: 'muted', text: ' ' + note }))); }
        function paint() { go.textContent = mode === 'merge' ? _t('v.0575') : _t('v.0576'); go.classList.toggle('danger', mode !== 'merge'); }
        body.append(h('p', { class: 'muted', text: _t('v.0579',{name:f.name, size:Math.round(f.size / 1024), v:raw.v || 1, v2:rep.newer ? ' ' + _t('v.0578') : ''}) }), tbl);
        if (rep.fixed || rep.dropped) body.append(h('p', { class: 'muted', text: _t('v.0583',{fixed:rep.fixed, dropped:rep.dropped}) }));
        body.append(radio('merge', _t('v.0584'), _t('v.0585')), radio('replace', _t('v.0586'), _t('v.0587')),
          h('p', { class: 'muted', text: _t('v.0588') }));
        var dlg = U.modal(_t('v.0589'), body, [], { wide: true, noFocus: true });
        go.addEventListener('click', function () {
          var d = mode === 'merge' ? mg.data : inc; d.pomo = cur.pomo; d.updated = Date.now();
          dlg.close(); U.reset(d); U.toast(mode === 'merge' ? _t('v.0590') : _t('v.0591')); setTimeout(function () { location.reload(); }, 400);
        });
        body.append(h('div', { class: 'dlg-foot' }, h('button', { class: 'btn', type: 'button', onclick: function () { dlg.close(); } }, _t('v.0592')), go)); paint();
      };
      r.readAsText(f);
    }
    var incDone = h('input', { type: 'checkbox', checked: true }), incNotes = h('input', { type: 'checkbox', checked: true });
    var file = h('input', { type: 'file', accept: 'application/json,.json', hidden: true });
    file.addEventListener('change', function () { var f = file.files[0]; file.value = ''; if (f) importFlow(f); });
    root.append(card(_t('v.0593'), h('div', null,
      h('p', { text: _t('v.0594') }),
      h('p', { class: 'muted', text: _t('v.0596',{last:last}) }),
      (OS.sync && OS.sync.user && OS.sync.user()) ? null : h('p', { class: 'banner', text: _t('bk.note') }),
      h('div', { class: 'row' }, btn(_t('v.0597'), function () { OS.exportData('json'); rerender(); }, 'primary'), btn(_t('exp.md'), function () { OS.exportData('md', { done: incDone.checked, notes: incNotes.checked }); rerender(); }), btn(_t('v.0599'), function () { file.click(); }), btn(_t('v.0600'), function () {
        var rows = [[_t('v.0329'), _t('v.0601'), _t('v.0602'), _t('v.0603'), _t('v.0604')]].concat(S().sessions.slice().sort(function (a, b) { return a.date.localeCompare(b.date); }).map(function (x) { var sk = U.byId(S().skills, x.skillId); return [x.date, sk ? sk.name : '', x.minutes, x.note || '', x.src || '']; }));
        var csv = '\ufeff' + rows.map(function (r) { return r.map(function (c) { return '"' + String(c).replace(/"/g, '""') + '"'; }).join(','); }).join('\r\n');
        var a = h('a', { href: URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })), download: 'study-log-' + U.today() + '.csv' });
        document.body.append(a); a.click(); a.remove();
      }), file),
      h('div', { class: 'row exp-opts' }, h('label', { class: 'chk' }, incDone, h('span', { text: _t('exp.optDone') })), h('label', { class: 'chk' }, incNotes, h('span', { text: _t('exp.optNotes') }))))));
    var qBox = h('div');
    function drawQ() {
      qBox.textContent = '';
      (S().quotes || []).forEach(function (q, i) {
        var inp = h('input', { type: 'text', value: q, dir: 'auto', 'aria-label': _t('v.0605') });
        inp.addEventListener('change', function () { if (inp.value.trim()) { S().quotes[i] = inp.value.trim(); save(); } });
        qBox.append(h('div', { class: 'arow col' }, h('span', { class: 'muted', text: String(i + 1) }), inp, h('button', { class: 'mini', type: 'button', 'aria-label': _t('v.0256'), onclick: function () { S().quotes.splice(i, 1); save(); drawQ(); } }, '✕')));
      });
      qBox.append(inlineAdd(_t('v.0606'), function (t) { (S().quotes = S().quotes || []).push(t); save(); drawQ(); }));
    }
    drawQ();
    root.append(card(_t('v.0607'), h('div', null, h('p', { class: 'muted', text: _t('v.0608') }), qBox)));
    root.append(card(_t('v.0052'), h('div', null, h('p', { class: 'muted', text: _t('v.0609') }), btn(_t('v.0610'), editPurpose))));
    var snaps = U.snapList(), sb = h('div', { class: 'slog' });
    if (!snaps.length) sb.append(h('p', { class: 'muted', text: _t('v.0611') }));
    snaps.forEach(function (sn) { sb.append(h('div', { class: 'logrow snap' }, h('span', { class: 'ld', text: U.nice(sn.date) }), h('span', { class: 'lm', text: sn.kb + ' KB' }), h('span'), h('span'), h('button', { class: 'mini', type: 'button', onclick: function () { U.confirmBox(_t('v.0614',{nice:U.nice(sn.date)}), function () { if (U.snapRestore(sn.key)) location.reload(); }); } }, _t('v.0615')))); });
    root.append(card(_t('v.0616'), h('div', null, h('p', { class: 'muted', text: _t('v.0617') }), sb, h('div', { class: 'row' }, btn(_t('snap.now'), function () { U.toast(U.snapNow() ? _t('snap.done') : _t('snap.fail')); rerender(); })))));
    (function () {
      var pre = U.safety.pre(), cor = U.safety.corrupt(), box = h('div');
      var inf = U.storageInfo(), pct = Math.min(100, inf.total / inf.limit * 100), kb = function (n) { return Math.round(n / 1024) + ' KB'; };
      box.append(h('p', { class: 'muted', text: _t('v.0620',{kb:kb(inf.total)}) }),
        h('div', { class: 'bar', role: 'img', 'aria-label': _t('v.0622',{pct:U.num(pct, 0)}) }, h('i', { style: { width: Math.max(2, pct).toFixed(1) + '%' } })),
        h('p', { class: 'muted fine', text: _t('v.0629',{kb:kb(inf.data), kb2:kb(inf.snaps), kb3:kb(inf.safety), kb4:kb(inf.other), v:inf.persisted === true ? _t('v.0627') : inf.persisted === false ? _t('v.0628') : ''}) }));
      if (inf.full || pct > 70) box.append(h('p', { class: 'amsg bad', text: inf.full ? _t('v.0630') : _t('v.0631') }));
      if (inf.snaps) box.append(h('div', { class: 'row' }, btn(_t('v.0633',{kb:kb(inf.snaps)}), function () { U.confirmBox(_t('v.0634'), function () { U.snapClear(); rerender(); }); })));
      if (pre) box.append(h('div', { class: 'row' }, h('span', { text: _t('v.0639',{count:pre.tasks.length, count2:pre.sessions.length, count3:pre.habits.length}) }),
        btn(_t('v.0640'), function () { U.confirmBox(_t('v.0641'), function () { U.reset(pre); location.reload(); }); }),
        btn(_t('v.0642'), function () { U.safety.clear('pre'); rerender(); })));
      if (cor) box.append(h('div', { class: 'row' }, h('span', { text: _t('v.0644',{corCount:Math.round(cor.length / 1024)}) }),
        btn(_t('v.0645'), function () { U.download('life-os-corrupt-' + U.today() + '.txt', cor, 'text/plain'); }),
        btn(_t('v.0646'), function () { U.confirmBox(_t('v.0647'), function () { U.safety.clear('corrupt'); rerender(); }); })));
      root.append(card(_t('v.0648'), box));
    })();
    root.append(card(_t('v.0263'), h('div', null, h('p', { class: 'muted', text: _t('v.0649') }), btn(_t('v.0229'), manageAreas))));
    if (OS.remind) root.append(OS.remind.card());
    root.append(card(_t('v.0655'), h('div', null, h('p', { class: 'muted', text: _t('v.0656') }), btn(_t('v.0657'), function () { U.confirmBox(_t('v.0658'), function () { U.reset(U.seed()); location.reload(); }); }, 'danger'))));
  };
})();

/* ---------- gestures, shortcuts and motion (small, no dependencies) ---------- */
(function () {
  'use strict';
  var OS = window.OS, U = OS.u, h = U.h, reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  function countUp(el) {
    var m = /^(\d+(?:\.\d+)?)(%?)$/.exec((el.textContent || '').trim());
    if (!m || reduce) return;
    var to = parseFloat(m[1]), dec = (m[1].split('.')[1] || '').length, suf = m[2], t0 = 0, dur = 650;
    function f(ts) { if (!t0) t0 = ts; var k = Math.min(1, (ts - t0) / dur), e = 1 - Math.pow(1 - k, 3); el.textContent = U.num(to * e, dec) + suf; if (k < 1) requestAnimationFrame(f); else el.textContent = m[1] + suf; }
    el.textContent = '0' + suf; requestAnimationFrame(f);
  }
  var lastView = '';
  OS.on('rendered', function () {
    var v = location.hash;
    var tb = document.getElementById('avbtn'), th = document.getElementById('add');
    if (th) { var nb = h('button', { id: 'avbtn', class: 'avbtn', type: 'button', 'aria-label': _t('v.0376'), title: _t('v.0376'), onclick: function () { OS.go('settings'); } }, OS.avatar(34)); if (tb) tb.replaceWith(nb); else th.after(nb); }
    var els = document.querySelectorAll('#view .stat strong, #view .g-t');
    /* animate numbers only when the page changes, not on every small edit */
    var view = document.getElementById('view');
    view.classList.toggle('enter', v !== lastView);
    if (v !== lastView) els.forEach(countUp);
    lastView = v;
  });
  /* spotlight that follows the pointer over cards + gentle background parallax */
  var raf = 0, px = 0, py = 0, tgt = null;
  document.addEventListener('pointermove', function (e) {
    if (e.pointerType !== 'mouse' || reduce) return;
    px = e.clientX; py = e.clientY; tgt = e.target;
    if (raf) return;
    raf = requestAnimationFrame(function () {
      raf = 0;
      var c = tgt && tgt.closest && tgt.closest('.card, .stat, .scard');
      if (c) { var r = c.getBoundingClientRect(); c.style.setProperty('--mx', (px - r.left) + 'px'); c.style.setProperty('--my', (py - r.top) + 'px'); }
      var rs = document.documentElement.style;
      rs.setProperty('--px', ((px / innerWidth - .5) * -26).toFixed(1) + 'px'); rs.setProperty('--py', ((py / innerHeight - .5) * -26).toFixed(1) + 'px');
    });
  }, { passive: true });
  /* press feedback */
  document.addEventListener('pointerdown', function (e) {
    var b = e.target.closest && e.target.closest('.btn, .mini, .cb, .rb');
    if (b && !reduce) { b.classList.remove('press'); void b.offsetWidth; b.classList.add('press'); }
  }, { passive: true });
  /* keyboard: g then a letter jumps to a page, ? shows the list */
  var MAP = { t: ['today', _t('v.0026')], c: ['calendar', _t('v.0097')], k: ['tasks', _t('v.0106')], p: ['projects', _t('v.0121')], h: ['habits', _t('v.0072')], s: ['skills', _t('v.0147')], m: ['pomodoro', _t('v.0086')], w: ['wheel', _t('v.0225')], i: ['stats', _t('v.0477')], o: ['settings', _t('v.0519')] };
  var armed = 0;
  document.addEventListener('keydown', function (e) {
    var t = e.target;
    if (e.isComposing || e.ctrlKey || e.metaKey || e.altKey || (t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName || '') || t.isContentEditable)) || document.querySelector('dialog[open]')) return;
    /* by physical key (e.code) so it works on the Arabic layout too */
    var m = /^Key([A-Z])$/.exec(e.code || ''), k = m ? m[1].toLowerCase() : '';
    if (armed && Date.now() - armed < 1500 && k && MAP[k]) { armed = 0; e.preventDefault(); OS.go(MAP[k][0]); return; }
    armed = k === 'g' ? Date.now() : 0;
    if (e.code === 'Slash' && e.shiftKey || e.key === '?' || e.key === '\u061F') {
      e.preventDefault();
      var l = h('div', { class: 'keys' }, h('p', { class: 'muted', text: _t('v.0659') }));
      Object.keys(MAP).forEach(function (x) { l.append(h('div', { class: 'krow' }, h('kbd', { text: 'g ' + x }), h('span', { text: MAP[x][1] }))); });
      l.append(h('div', { class: 'krow' }, h('kbd', { text: 'n' }), h('span', { text: _t('v.0135') })), h('div', { class: 'krow' }, h('kbd', { text: '/' }), h('span', { text: _t('v.0653') })), h('div', { class: 'krow' }, h('kbd', { text: 'Ctrl K' }), h('span', { text: _t('v.0652') })));
      U.modal(_t('v.0660'), l, []);
    }
  });
})();
