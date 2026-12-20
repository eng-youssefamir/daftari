/* os-views.js: every page of دفتري, the private life dashboard */
(function () {
  'use strict';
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
  OS.ui = { head: head, card: function () { return card.apply(null, arguments); } };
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
    return h('div', { class: 'inline-add' }, inp, h('button', { class: 'btn primary', type: 'button', onclick: go }, 'إضافة'));
  }
  function taskRow(t, ds) {
    var done = U.isDone(t, ds), proj = U.byId(S().projects, t.projectId), a = U.areaOf(t.areaId);
    var meta = h('span', { class: 'tmeta' });
    if (t.time) meta.append(h('span', { class: 'tag', text: t.time }));
    if (U.isRep(t)) meta.append(h('span', { class: 'tag', text: '↻' }));
    if (t.prio === 2) meta.append(h('span', { class: 'tag hot', text: 'عاجلة' })); else if (t.prio === 1) meta.append(h('span', { class: 'tag warm', text: 'مهمة' }));
    if (t.est || t.spent) meta.append(h('span', { class: 'tag' + (t.est && t.spent > t.est ? ' hot' : ''), text: '⏱ ' + (t.spent || 0) + (t.est ? '/' + t.est : '') + ' د' }));
    if (proj) meta.append(h('span', { class: 'tag', text: proj.name }));
    if (t.date && ds && t.date !== ds && !U.isRep(t)) meta.append(h('span', { class: 'tag', text: U.nice(t.date) }));
    return h('div', { class: 'trow' + (done ? ' done' : ''), style: a ? { '--c': a.color } : {} },
      h('button', { class: 'cb' + (done ? ' on' : ''), type: 'button', 'aria-label': done ? 'إلغاء الإنجاز' : 'إنجاز', onclick: function () { U.toggleTask(t, ds || t.date || U.today()); rerender(); } }, done ? '✓' : ''),
      h('button', { class: 'tmain', type: 'button', onclick: function () { U.editTask(t); } }, h('span', { class: 'ttitle', text: t.title, dir: 'auto' }), meta));
  }
  function barChart(data, opts) {
    opts = opts || {};
    var W = 600, H = opts.h || 150, pad = 22, n = data.length, max = Math.max.apply(null, data.map(function (d) { return d.v; }).concat([opts.min || 1]));
    var bw = (W - pad) / n, g = svg('svg', { viewBox: '0 0 ' + W + ' ' + (H + 22), class: 'chart', role: 'img', 'aria-label': opts.label || 'رسم بياني' });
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
    var end = U.today(), start = U.weekStart(U.addDays(end, -(weeks - 1) * 7)), max = 1, cells = [], lbl = [], dn = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
    Object.keys(map).forEach(function (k) { if (map[k] > max) max = map[k]; });
    var grid = h('div', { class: 'hm-grid', style: { gridTemplateColumns: 'repeat(' + weeks + ', 1fr)' } }), months = h('div', { class: 'hm-months', style: { gridTemplateColumns: 'repeat(' + weeks + ', 1fr)' } }), lastM = -1;
    for (var w = 0; w < weeks; w++) {
      var ws = U.addDays(start, w * 7), mo = U.parse(ws).getMonth();
      months.append(h('span', { style: { gridColumn: String(w + 1) }, text: mo !== lastM ? U.parse(ws).toLocaleDateString('ar', { month: 'short' }) : '' })); lastM = mo;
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
    var legend = h('div', { class: 'hm-legend' }, h('span', { text: 'أقل' }), h('i', { class: 'hmc l0' }), h('i', { class: 'hmc l1' }), h('i', { class: 'hmc l2' }), h('i', { class: 'hmc l3' }), h('i', { class: 'hmc l4' }), h('span', { text: 'أكثر' }));
    return h('div', { class: 'hm', style: { maxWidth: (weeks * 26 + 64) + 'px' } }, h('div', { class: 'hm-body' }, h('div', { class: 'hm-days' }, lbl), h('div', { class: 'hm-main' }, months, grid)), legend);
  }
  function areaDonutList(counts) {
    var total = 0; Object.keys(counts).forEach(function (k) { total += counts[k]; });
    var box = h('div', { class: 'bars-list' });
    S().areas.concat([{ id: '', name: 'بدون مجال', color: '#8EA0B0' }]).forEach(function (a) {
      var v = counts[a.id] || 0; if (!v) return;
      box.append(h('div', { class: 'brow' }, h('span', { class: 'bl' }, h('b', { style: { background: a.color } }), a.name), bar(v / total * 100, a.color), h('span', { class: 'bv', text: v })));
    });
    if (!total) box.append(h('p', { class: 'muted', text: 'لا بيانات بعد.' }));
    return box;
  }


  /* ---------- year / week widgets ---------- */
  function weekStrip(compact) {
    var T = U.timeInfo(), mm = U.minutesByDay(), box = h('div', { class: 'wstrip' + (compact ? ' compact' : '') });
    for (var i = 1; i <= T.weeks; i++) {
      var st = U.addDays(U.isoMonday(T.weekYear, i), -2), m = 0;
      for (var d = 0; d < 7; d++) m += mm[U.addDays(st, d)] || 0;
      var lvl = m ? Math.min(4, Math.ceil(m / 300)) : 0;
      box.append(h('button', { class: 'wc ' + (i < T.week ? 'past' : i === T.week ? 'cur' : 'fut') + ' l' + lvl, type: 'button', title: 'أسبوع ' + i + ' · ' + U.nice(st) + (m ? ' · ' + U.fmtMin(m) : ''), 'aria-label': 'أسبوع ' + i,
        onclick: (function (s) { return function () { OS.go('review/' + s); }; })(st) }, compact ? '' : (i === 1 || i % 4 === 0 || i === T.week ? String(i) : '')));
    }
    return box;
  }
  function miniBar(label, pct) { return h('div', { class: 'mb2' }, h('span', { text: label }), bar(pct), h('b', { text: pct.toFixed(0) + '%' })); }
  function yearCard() {
    var T = U.timeInfo();
    return h('section', { class: 'card yearc' },
      h('div', { class: 'yc-top' },
        h('div', null, h('div', { class: 'yc-big' }, h('b', { text: String(T.year) }), h('span', { text: 'الأسبوع ' + T.week + ' من ' + T.weeks })), h('small', { class: 'muted', text: 'اليوم ' + T.doy + ' من ' + T.days + ' · تبقّى ' + T.left + ' يوماً على نهاية العام' })),
        h('div', { class: 'yc-pct' }, h('b', { text: T.pct.toFixed(1) + '%' }), h('small', { text: 'انقضى من العام' }))),
      h('div', { class: 'bar thick' }, h('i', { style: { width: T.pct.toFixed(1) + '%' } })),
      h('div', { class: 'yc-mini' }, miniBar('هذا الأسبوع', T.weekPct), miniBar(T.month, T.monthPct)),
      weekStrip(true));
  }
  function backupBanner() {
    var st = S().settings, has = S().tasks.length || S().sessions.length || S().notes.length, age = (Date.now() - (st.lastBackup || S().created || Date.now())) / 864e5;
    if (!has || age < 7) return null;
    return h('div', { class: 'banner' }, h('span', { text: 'مرّ ' + Math.floor(age) + ' يوماً على آخر نسخة احتياطية. بياناتك محفوظة في هذا المتصفح فقط.' }), btn('صدّر نسخة الآن', function () { OS.go('settings'); }, 'primary'));
  }
  function pickFocus(td) {
    var cur = (S().focus[td] || []).slice(), seen = {}, cands = [];
    U.tasksOn(td).concat(U.overdue(), S().tasks.filter(function (t) { return !U.isRep(t) && !t.date && t.status !== 'done'; })).forEach(function (t) {
      if (!seen[t.id] && !U.isDone(t, td)) { seen[t.id] = 1; cands.push(t); }
    });
    var box = h('div', { class: 'tlist' });
    if (!cands.length) box.append(h('p', { class: 'muted', text: 'لا مهام مفتوحة. أضف مهمة أولاً.' }));
    cands.forEach(function (t) {
      var cb = h('input', { type: 'checkbox' }); cb.checked = cur.indexOf(t.id) > -1;
      cb.addEventListener('change', function () {
        if (cb.checked) { if (cur.length >= 3) { cb.checked = false; U.toast('الحد الأقصى ثلاث مهام.'); return; } cur.push(t.id); } else cur.splice(cur.indexOf(t.id), 1);
      });
      box.append(h('label', { class: 'pick' }, cb, h('span', { text: t.title, dir: 'auto' })));
    });
    U.modal('أهم 3 أولويات اليوم', box, [{ label: 'تم', cls: 'primary', fn: function () {
      S().focus[td] = cur;
      Object.keys(S().focus).forEach(function (k) { if (k < U.addDays(td, -60)) delete S().focus[k]; });
      save(); rerender();
    } }], { noFocus: true });
  }
  function focusCard(td) {
    var ids = (S().focus[td] || []).filter(function (id) { return U.byId(S().tasks, id); }), box = h('div', { class: 'tlist' });
    ids.forEach(function (id) { box.append(taskRow(U.byId(S().tasks, id), td)); });
    if (!ids.length) box.append(h('p', { class: 'muted', text: 'اختر حتى ثلاث مهام تصنع يومك. ما سواها إضافة.' }));
    return card('أهم 3 أولويات اليوم', box, btn(ids.length ? 'تغيير' : 'اختر', function () { pickFocus(td); }));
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
      q ? h('blockquote', { class: 'quote', dir: 'auto' }, h('p', { text: q }), h('button', { class: 'mini', type: 'button', onclick: function () { S().quoteOff = (S().quoteOff || 0) + 1; save(); rerender(); } }, 'أخرى')) : null,
      h('div', { class: 'fgrid' }, field('نيّتي اليوم', 'intent', 'ما الذي سأجعله يستحق هذا اليوم؟'), field('أشكر اليوم على…', 'grat', 'شيء واحد صغير')),
      h('div', { class: 'purpose' }, h('div', { class: 'ph' }, h('b', { text: 'غايتي' }), h('button', { class: 'mini', type: 'button', onclick: editPurpose }, P.mission ? 'تعديل' : 'اكتب غايتك')),
        P.mission ? h('p', { text: P.mission, dir: 'auto' }) : h('p', { class: 'muted', text: 'جملة واحدة تذكّرك لماذا تفعل كل هذا. تظهر هنا كل يوم.' }),
        vals.length ? h('div', { class: 'vals' }, vals) : null));
  }
  function editPurpose() {
    var P = S().purpose || (S().purpose = { mission: '', values: [] });
    U.form('غايتي وقيمي', [{ k: 'mission', label: 'غايتي (جملة أو اثنتان)', type: 'textarea', rows: 3, full: true, placeholder: 'مثال: أعيش حياة متوازنة، وأتعلّم كل يوم، وأنفع من حولي.' }, { k: 'values', label: 'قيمي (افصل بينها بفاصلة)', full: true, placeholder: 'الصدق، الإتقان، الاستمرار' }],
      { mission: P.mission, values: (P.values || []).join('، ') }, function (o) {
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
    var note = h('input', { type: 'text', dir: 'auto', placeholder: 'سطر واحد عن يومك (اختياري)', value: cur.note || '' });
    note.addEventListener('change', function () { var o = S().mood[td] || (S().mood[td] = {}); o.note = note.value.trim(); save(); });
    return card('كيف حالك اليوم؟', h('div', { class: 'mood' }, row('المزاج', 'mood', ['😞', '😕', '😐', '🙂', '😄']), row('الطاقة', 'energy', ['1', '2', '3', '4', '5']), note));
  }

  /* ================= TODAY ================= */
  V.today = function (root) {
    var td = U.today(), hr = new Date().getHours();
    var greet = hr < 12 ? 'صباح الخير' : 'مساء الخير';
    var tasks = U.tasksOn(td), od = U.overdue();
    var doneN = tasks.filter(function (t) { return U.isDone(t, td); }).length;
    var mins = U.skillMinutes(null, td, td), goal = S().settings.dailyGoal || 120;
    var hb = S().habits, hbDone = hb.filter(function (x) { return x.log[td]; }).length;
    var pomos = S().sessions.filter(function (x) { return x.date === td && x.src === 'pomodoro'; }).length;
    var pf = S().profile || {};
    var hd0 = head(greet + (pf.name ? ' يا ' + pf.name : ''), U.nice(td), [btn('+ مهمة', function () { U.quickAdd('task'); }, 'primary'), btn('سجّل وقت تعلّم', function () { U.openStudy(); })]);
    (function () { var left = hd0.firstChild, inner = h('div', null); while (left.firstChild) inner.append(left.firstChild); left.classList.add('greet'); left.append(avatar(56), inner); })();
    root.append(hd0);
    var bb = backupBanner(); if (bb) root.append(bb);
    root.append(yearCard());
    root.append(h('div', { class: 'stats' },
      stat('مهام اليوم', doneN + ' / ' + tasks.length, od.length ? od.length + ' متأخرة' : 'لا متأخرات', tasks.length ? doneN / tasks.length * 100 : 0),
      stat('العادات', hbDone + ' / ' + hb.length, null, hb.length ? hbDone / hb.length * 100 : 0),
      stat('وقت التعلّم', U.fmtMin(mins), 'الهدف ' + U.fmtMin(goal), mins / goal * 100),
      stat('جلسات التركيز', String(pomos), 'بومودورو اليوم')));

    var left = h('div', { class: 'col' }), right = h('div', { class: 'col' });
    var list = h('div', { class: 'tlist' });
    if (od.length) { list.append(h('h3', { class: 'gh bad', text: 'متأخرة' })); od.forEach(function (t) { list.append(taskRow(t, t.date)); }); list.append(h('h3', { class: 'gh', text: 'اليوم' })); }
    if (!tasks.length) list.append(empty('لا مهام لليوم. أضف أول مهمة من الأسفل.'));
    tasks.forEach(function (t) { list.append(taskRow(t, td)); });
    left.append(soulCard(td));
    left.append(focusCard(td));
    left.append(card('مهام اليوم', h('div', null, list, inlineAdd('أضف مهمة لليوم واضغط Enter', function (v) { U.addTask({ title: v, date: td }); rerender(); }))));

    var hl = h('div', { class: 'hlist' });
    if (!hb.length) hl.append(empty('لا عادات بعد.', btn('إضافة عادة', function () { OS.go('habits'); })));
    hb.forEach(function (x) {
      var on = !!x.log[td];
      hl.append(h('button', { class: 'hpill' + (on ? ' on' : ''), type: 'button', onclick: function () { if (on) delete x.log[td]; else x.log[td] = 1; save(); rerender(); } }, h('i', { text: on ? '✓' : '' }), h('span', { text: x.name, dir: 'auto' }), h('small', { text: U.habitStreak(x) ? '🔥' + U.habitStreak(x) : '' })));
    });
    right.append(moodCard(td));
    right.append(dayCard(td));
    right.append(scoreMini(td));
    right.append(card('عادات اليوم', hl));

    var P = S().pomo, pc = h('div', { class: 'pmini' }, h('div', { class: 'pclock', id: 'mini-clock', text: OS.pomo.clock(OS.pomo.left()) }), h('div', { class: 'pbtns' },
      btn(P.running ? 'إيقاف مؤقت' : 'ابدأ تركيزاً', function () { if (P.running) OS.pomo.pause(); else OS.pomo.start(); rerender(); }, 'primary'), btn('فتح المؤقت', function () { OS.go('pomodoro'); })));
    OS.tickHook = { el: pc, fn: function () { var c = U.$('#mini-clock'); if (c) c.textContent = OS.pomo.clock(OS.pomo.left()); } };
    right.append(card('بومودورو', pc));

    var ta = h('textarea', { rows: 2, dir: 'auto', placeholder: 'فكرة عابرة؟ اكتبها هنا' + (TOUCH ? '' : ' (Ctrl+Enter للحفظ)') });
    function dump() { var v = ta.value.trim(); if (!v) return; S().notes.unshift({ id: U.uid(), kind: 'dump', text: v, at: Date.now() }); save(); ta.value = ''; U.toast('حُفظت في تفريغ الدماغ.'); }
    ta.addEventListener('keydown', function (e) { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); dump(); } });
    right.append(card('تفريغ سريع', h('div', null, ta, h('div', { class: 'row-end' }, btn('حفظ', dump)))));

    var up = [];
    for (var i = 1; i <= 7; i++) { var d = U.addDays(td, i), n = U.tasksOn(d).length; if (n) up.push(h('button', { class: 'uprow', type: 'button', onclick: function (ds) { return function () { OS.go('calendar/' + ds); }; }(d) }, h('span', { text: U.nice(d) }), h('b', { text: n + ' مهمة' }))); }
    right.append(card('الأسبوع القادم', up.length ? h('div', { class: 'uplist' }, up) : h('p', { class: 'muted', text: 'لا مهام مجدولة في الأيام السبعة القادمة.' })));
    root.append(h('div', { class: 'two' }, left, right));
  };

  /* ================= CALENDAR ================= */
  var cal = { mode: 'month', date: null };
  V.calendar = function (root, arg) {
    if (arg && /^\d{4}-\d{2}-\d{2}$/.test(arg)) { cal.date = arg; cal.mode = 'week'; }
    if (!cal.date) cal.date = U.today();
    var td = U.today(), cur = U.parse(cal.date);
    var title = cal.mode === 'month' ? U.MONTHS[cur.getMonth()] + ' ' + cur.getFullYear() : 'أسبوع ' + U.weekNo(cal.date)[1] + ' · ' + U.nice(U.weekStart(cal.date));
    function step(n) {
      var d = U.parse(cal.date);
      if (cal.mode === 'month') { d.setDate(1); d.setMonth(d.getMonth() + n); } else d.setDate(d.getDate() + 7 * n);
      cal.date = U.ymd(d); rerender();
    }
    root.append(head('التقويم', title, [
      h('div', { class: 'seg' }, btn('شهر', function () { cal.mode = 'month'; rerender(); }, cal.mode === 'month' ? 'on' : ''), btn('أسبوع', function () { cal.mode = 'week'; rerender(); }, cal.mode === 'week' ? 'on' : '')),
      btn('›', function () { step(-1); }, 'ic'), btn('اليوم', function () { cal.date = td; rerender(); }), btn('‹', function () { step(1); }, 'ic'), btn('+ مهمة', function () { U.quickAdd('task'); }, 'primary')]));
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
      if (cal.mode === 'month' && i % 7 === 0) cell.append(h('span', { class: 'wk', text: 'أ' + U.weekNo(ds)[1] }));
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
      if (ds <= U.today() && OS.ins) box.append(h('details', { class: 'selfrate', open: ds === U.today() }, h('summary', { text: 'تقييم اليوم (آلي)' }), dayBox(ds)));
      var ts = U.tasksOn(ds);
      var l = h('div', { class: 'tlist' });
      if (!ts.length) l.append(h('p', { class: 'muted', text: 'لا مهام في هذا اليوم.' }));
      ts.forEach(function (t) {
        var done = U.isDone(t, ds);
        l.append(h('div', { class: 'trow' + (done ? ' done' : '') },
          h('button', { class: 'cb' + (done ? ' on' : ''), type: 'button', onclick: function () { U.toggleTask(t, ds); draw(); rerender(); } }, done ? '✓' : ''),
          h('button', { class: 'tmain', type: 'button', onclick: function () { dlg.close(); U.editTask(t); } }, h('span', { class: 'ttitle', text: t.title, dir: 'auto' }), t.time ? h('span', { class: 'tmeta' }, h('span', { class: 'tag', text: t.time })) : null)));
      });
      var m = U.skillMinutes(null, ds, ds);
      box.append(l);
      if (m) box.append(h('p', { class: 'muted', text: 'وقت التعلّم في هذا اليوم: ' + U.fmtMin(m) }));
      box.append(inlineAdd('أضف مهمة لهذا اليوم', function (v) { U.addTask({ title: v, date: ds }); draw(); rerender(); }));
    }
    draw();
    var dlg = U.modal(U.nice(ds), box, [], { noFocus: true });
  }

  /* ================= TASKS ================= */
  var tf = { filter: 'open', area: '', q: '' };
  V.tasks = function (root) {
    root.append(head('المهام', 'كل ما عليك في مكان واحد', [btn('+ مهمة', function () { U.quickAdd('task'); }, 'primary')]));
    var q = h('input', { type: 'search', placeholder: 'بحث في المهام', dir: 'auto', value: tf.q });
    q.addEventListener('input', function () { tf.q = q.value; var pos = q.selectionStart; rerender(); var n = U.$('#view input[type=search]'); if (n) { n.focus(); n.setSelectionRange(pos, pos); } });
    var area = h('select'); U.areaOptions('كل المجالات').forEach(function (o) { area.append(h('option', { value: o[0], text: o[1] })); }); area.value = tf.area;
    area.addEventListener('change', function () { tf.area = area.value; rerender(); });
    var seg = h('div', { class: 'seg' });
    [['open', 'المفتوحة'], ['today', 'اليوم'], ['done', 'المنجزة'], ['all', 'الكل']].forEach(function (f) { seg.append(btn(f[1], function () { tf.filter = f[0]; rerender(); }, tf.filter === f[0] ? 'on' : '')); });
    root.append(h('div', { class: 'toolbar' }, seg, area, q));
    var td = U.today(), all = S().tasks.filter(function (t) {
      if (tf.area && t.areaId !== tf.area) return false;
      if (tf.q && (t.title + ' ' + t.notes).toLowerCase().indexOf(tf.q.toLowerCase()) < 0) return false;
      return true;
    });
    function sec(title, arr, ds, cls) {
      if (!arr.length) return;
      var l = h('div', { class: 'tlist' }); arr.forEach(function (t) { l.append(taskRow(t, ds || t.date || td)); });
      root.append(h('section', { class: 'card' }, h('div', { class: 'card-h' }, h('h2', { class: cls || '', text: title }), h('span', { class: 'muted', text: arr.length })), l));
    }
    var openNR = all.filter(function (t) { return !U.isRep(t) && t.status !== 'done'; });
    if (tf.filter === 'open' || tf.filter === 'all') {
      sec('متأخرة', openNR.filter(function (t) { return t.date && t.date < td; }).sort(function (a, b) { return a.date.localeCompare(b.date); }), null, 'bad');
      sec('اليوم', all.filter(function (t) { return U.occurs(t, td) && !U.isDone(t, td); }).sort(U.byTime), td);
      sec('قادمة', openNR.filter(function (t) { return t.date && t.date > td; }).sort(function (a, b) { return a.date.localeCompare(b.date); }));
      sec('متكررة', all.filter(function (t) { return U.isRep(t) && !U.occurs(t, td); }), td);
      sec('بدون تاريخ', openNR.filter(function (t) { return !t.date; }));
    }
    if (tf.filter === 'today') { sec('اليوم', all.filter(function (t) { return U.occurs(t, td); }).sort(U.byTime), td); }
    if (tf.filter === 'done' || tf.filter === 'all') {
      sec('منجزة', all.filter(function (t) { return !U.isRep(t) && t.status === 'done'; }).sort(function (a, b) { return (b.doneAt || 0) - (a.doneAt || 0); }).slice(0, 60));
    }
    if (!root.querySelector('.card')) root.append(empty('لا توجد مهام هنا.'));
  };

  /* ================= PROJECTS ================= */
  function cols() { var c = S().settings.columns; return c && c.length >= 2 ? c : [['todo', 'للتنفيذ'], ['doing', 'قيد العمل'], ['done', 'منجز']]; }
  V.projects = function (root, arg) {
    var proj = arg && U.byId(S().projects, arg);
    if (proj) return projectBoard(root, proj);
    root.append(head('المشاريع', 'لوحة لكل مشروع بثلاثة أعمدة', [btn('+ مشروع', function () { editProject(); }, 'primary')]));
    if (!S().projects.length) { root.append(empty('لا مشاريع بعد. المشروع هو أي هدف له عدة خطوات.', btn('أنشئ أول مشروع', function () { editProject(); }, 'primary'))); return; }
    var g = h('div', { class: 'cards' });
    S().projects.forEach(function (p) {
      var ts = S().tasks.filter(function (t) { return t.projectId === p.id; }), dn = ts.filter(function (t) { return t.status === 'done'; }).length;
      g.append(h('a', { class: 'pcard', href: '#projects/' + p.id, style: { '--c': p.color || 'var(--accent)' } }, h('h3', { text: p.name, dir: 'auto' }), p.desc ? h('p', { class: 'muted', text: p.desc, dir: 'auto' }) : null, areaChip(p.areaId), bar(ts.length ? dn / ts.length * 100 : 0, p.color), h('small', { class: 'muted', text: dn + ' من ' + ts.length + ' مهمة' })));
    });
    root.append(g);
  };
  function editProject(p) {
    var isNew = !p; p = p || { name: '', desc: '', areaId: '', color: U.AREA_COLORS[S().projects.length % 10] };
    U.form(isNew ? 'مشروع جديد' : 'تعديل المشروع', [
      { k: 'name', label: 'الاسم', full: true }, { k: 'desc', label: 'وصف قصير', type: 'textarea', full: true },
      { k: 'areaId', label: 'المجال', type: 'select', options: U.areaOptions() }, { k: 'color', label: 'اللون', type: 'color' }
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
    root.append(head(p.name, p.desc || 'مشروع', [btn('→ كل المشاريع', function () { OS.go('projects'); }), btn('تعديل', function () { editProject(p); })]));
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
          h('div', { class: 'kmeta' }, t.date ? h('span', { class: 'tag', text: U.nice(t.date) }) : null, t.prio === 2 ? h('span', { class: 'tag hot', text: 'عاجلة' }) : null,
            h('span', { class: 'kmove' }, cols().map(function (m) { return m[0] === c[0] ? null : h('button', { class: 'mini', type: 'button', title: m[1], onclick: function () { t.status = m[0]; t.doneAt = m[0] === 'done' ? Date.now() : 0; save(); rerender(); } }, m[1]); }))));
        k.addEventListener('dragstart', function (e) { e.dataTransfer.setData('text/plain', t.id); e.dataTransfer.effectAllowed = 'move'; });
        list.append(k);
      });
      board.append(h('div', { class: 'kcol' }, h('div', { class: 'kh' }, h('b', { text: c[1] }), h('span', { text: ts.length })), list,
        inlineAdd('مهمة جديدة', function (v) { U.addTask({ title: v, projectId: p.id, areaId: p.areaId, status: c[0] }); rerender(); })));
    });
    root.append(board);
  }

  /* ================= HABITS ================= */
  V.habits = function (root) {
    root.append(head('العادات', 'اضغط على المربع لتسجيل اليوم', [btn('+ عادة', function () { editHabit(); }, 'primary')]));
    if (!S().habits.length) { root.append(empty('ابدأ بعادة واحدة صغيرة. الاستمرار أهم من الحجم.', btn('أضف عادة', function () { editHabit(); }, 'primary'))); return; }
    var td = U.today(), days = []; for (var i = 13; i >= 0; i--) days.push(U.addDays(td, -i));
    var wrap = h('div', { class: 'htable' });
    var hd = h('div', { class: 'hrow hh' }, h('span', { class: 'hn' }), h('span', { class: 'hd' }, days.map(function (d) { return h('i', { class: d === td ? 'tdy' : '', text: U.parse(d).getDate(), title: U.nice(d) }); })), h('span', { class: 'hs', text: 'سلسلة' }), h('span', { class: 'hs', text: '30 يوماً' }));
    wrap.append(hd);
    S().habits.forEach(function (x) {
      var rate = 0; for (var j = 0; j < 30; j++) if (x.log[U.addDays(td, -j)]) rate++;
      wrap.append(h('div', { class: 'hrow' }, h('button', { class: 'hn', type: 'button', onclick: function () { editHabit(x); } }, h('span', { text: x.name, dir: 'auto' }), h('small', { class: 'muted', text: weekHits(x) + ' / ' + (x.target || 7) + ' هذا الأسبوع' }), areaChip(x.areaId)),
        h('span', { class: 'hd' }, days.map(function (d) { return h('button', { class: 'hbox' + (x.log[d] ? ' on' : '') + (d === td ? ' tdy' : ''), type: 'button', 'aria-label': x.name + ' ' + U.nice(d), 'aria-pressed': String(!!x.log[d]), onclick: function () { if (x.log[d]) delete x.log[d]; else x.log[d] = 1; save(); rerender(); } }); })),
        h('span', { class: 'hs', text: U.habitStreak(x) ? '🔥 ' + U.habitStreak(x) : '0' }), h('span', { class: 'hs', text: Math.round(rate / 30 * 100) + '%' })));
    });
    root.append(h('div', { class: 'card' }, wrap));
  };
  function weekHits(x) { var n = 0, ws = U.weekStart(U.today()); for (var i = 0; i < 7; i++) if (x.log[U.addDays(ws, i)]) n++; return n; }
  function editHabit(x) {
    var isNew = !x; x = x || { name: '', areaId: '', target: 7 };
    U.form(isNew ? 'عادة جديدة' : 'تعديل العادة', [{ k: 'name', label: 'اسم العادة', full: true }, { k: 'areaId', label: 'المجال', type: 'select', options: U.areaOptions() }, { k: 'target', label: 'الهدف (أيام في الأسبوع)', type: 'number', min: 1, max: 7, def: 7 }], x, function (o) {
      if (!o.name) return false;
      if (isNew) S().habits.push({ id: U.uid(), name: o.name, areaId: o.areaId, target: U.clamp(+o.target || 7, 1, 7), log: {} }); else Object.assign(x, o, { target: U.clamp(+o.target || 7, 1, 7) });
      save(); rerender();
    }, isNew ? null : function () { S().habits.splice(S().habits.indexOf(x), 1); save(); });
  }

  /* ================= SKILLS & STUDY ================= */
  V.skills = function (root) {
    var td = U.today(), ws = U.weekStart(td), total = U.skillMinutes(), wk = U.skillMinutes(null, ws, td);
    root.append(head('المهارات والتعلّم', 'سجّل كل ساعة تتعلمها وشاهد تقدمك', [btn('+ مهارة', function () { editSkill(); }), btn('سجّل وقت تعلّم', function () { U.openStudy(); }, 'primary')]));
    root.append(h('div', { class: 'stats' }, stat('الإجمالي', U.hours(total) + ' ساعة', S().sessions.length + ' جلسة'), stat('هذا الأسبوع', U.fmtMin(wk), 'الهدف ' + U.fmtMin(S().settings.weeklyGoal || 0), (S().settings.weeklyGoal ? wk / S().settings.weeklyGoal * 100 : null)), stat('اليوم', U.fmtMin(U.skillMinutes(null, td, td)), 'الهدف ' + U.fmtMin(S().settings.dailyGoal), U.skillMinutes(null, td, td) / S().settings.dailyGoal * 100), stat('المهارات', String(S().skills.length))));
    if (!S().skills.length) root.append(empty('أضف مهارة تتعلمها لتبدأ بتسجيل الوقت.', btn('أضف مهارة', function () { editSkill(); }, 'primary')));
    var g = h('div', { class: 'cards' });
    S().skills.forEach(function (s) {
      var m = U.skillMinutes(s.id), tgt = (s.target || 0) * 60, wm = U.skillMinutes(s.id, ws, td);
      var si = OS.ins.skillInfo(s);
      var a = U.areaOf(s.areaId);
      g.append(h('div', { class: 'scard', style: { '--c': a ? a.color : 'var(--accent)' } },
        h('div', { class: 'sh' }, h('h3', { text: s.name, dir: 'auto' }), h('button', { class: 'mini', type: 'button', onclick: function () { editSkill(s); } }, 'تعديل')),
        areaChip(s.areaId),
        h('div', { class: 'srow' }, h('span', { text: 'الوقت المسجّل' }), h('b', { text: U.fmtMin(m) })),
        tgt ? h('div', null, bar(m / tgt * 100, a && a.color), h('small', { class: 'muted', text: Math.round(m / tgt * 100) + '% من هدف ' + s.target + ' ساعة' })) : null,
        h('div', { class: 'srow' }, h('span', { text: 'هذا الأسبوع' }), h('b', { text: U.fmtMin(wm) })),
        h('div', { class: 'srow', title: 'يُحسب تلقائياً من ساعاتك المسجّلة مقابل هدف المهارة' }, h('span', { text: 'المستوى (آلي)' }), h('b', { text: si.level })),
        h('div', { class: 'srow' }, h('span', { text: 'آخر تعلّم' }), h('b', { text: si.last ? (si.since === 0 ? 'اليوم' : 'قبل ' + si.since + ' يوماً') : 'لم تتعلّمها بعد', class: si.since != null && si.since >= 7 ? 'late' : '' })),
        h('div', { class: 'srow' }, h('span', { text: 'وتيرتك (آخر 4 أسابيع)' }), h('b', { text: U.fmtMin(Math.round(si.perWeek)) + ' / أسبوع' })),
        si.etaWeeks != null ? h('p', { class: 'muted fine', text: 'بهذه الوتيرة تبلغ هدفها بعد نحو ' + si.etaWeeks + ' أسبوعاً.' }) : (si.pct != null && si.pct >= 100 ? h('p', { class: 'muted fine', text: 'بلغتَ هدف الساعات لهذه المهارة.' }) : (si.pct != null ? h('p', { class: 'muted fine', text: 'لا وتيرة بعد: تعلّمها لتظهر لك مدة الوصول للهدف.' }) : null)),
        h('div', { class: 'sbtns' }, btn('+ سجّل وقتاً', function () { U.openStudy(s.id); }, 'primary'), btn('ابدأ بومودورو', function () { S().pomo.skillId = s.id; save(); OS.go('pomodoro'); }))));
    });
    root.append(g);
    var days = [], mm = U.minutesByDay();
    for (var i = 13; i >= 0; i--) { var d = U.addDays(td, -i); days.push({ l: U.parse(d).getDate(), v: Math.round((mm[d] || 0) / 6) / 10, hi: d === td, tip: U.nice(d) + ': ' + U.fmtMin(mm[d] || 0) }); }
    root.append(h('div', { class: 'two even' }, card('آخر 14 يوماً (بالساعات)', barChart(days, { label: 'ساعات التعلّم اليومية' })), card('النشاط خلال 20 أسبوعاً', heatmap(mm, 20, 'min'))));
    var log = h('div', { class: 'slog' });
    var rec = S().sessions.slice().sort(function (a, b) { return b.date.localeCompare(a.date) || (b.at || 0) - (a.at || 0); }).slice(0, 40);
    if (!rec.length) log.append(h('p', { class: 'muted', text: 'لا جلسات مسجّلة بعد.' }));
    rec.forEach(function (x) {
      var sk = U.byId(S().skills, x.skillId);
      log.append(h('div', { class: 'logrow' }, h('span', { class: 'ld', text: U.nice(x.date) }), h('b', { text: sk ? sk.name : 'عام', dir: 'auto' }), h('span', { class: 'lm', text: U.fmtMin(x.minutes) }), h('span', { class: 'ln muted', text: (x.src === 'pomodoro' ? '◔ ' : '') + (x.note || ''), dir: 'auto' }),
        h('button', { class: 'mini', type: 'button', 'aria-label': 'حذف الجلسة', onclick: function () { U.confirmBox('حذف هذه الجلسة؟', function () { S().sessions.splice(S().sessions.indexOf(x), 1); save(); rerender(); }); } }, '✕')));
    });
    root.append(card('سجل الجلسات', log));
  };
  function editSkill(s) {
    var isNew = !s; s = s || { name: '', areaId: (S().areas[0] || {}).id || '', target: 50, level: 0 };
    U.form(isNew ? 'مهارة جديدة' : 'تعديل المهارة', [{ k: 'name', label: 'اسم المهارة', full: true }, { k: 'areaId', label: 'المجال', type: 'select', options: U.areaOptions() }, { k: 'target', label: 'هدف الساعات (اختياري)', type: 'number', min: 0 }], s, function (o) {
      if (!o.name) return false;
      if (isNew) S().skills.push({ id: U.uid(), name: o.name, areaId: o.areaId, target: o.target, level: 0 }); else Object.assign(s, o);
      save(); rerender();
    }, isNew ? null : function () { S().skills.splice(S().skills.indexOf(s), 1); S().sessions.forEach(function (x) { if (x.skillId === s.id) x.skillId = ''; }); save(); });
  }

  /* ================= POMODORO ================= */
  V.pomodoro = function (root) {
    var P = S().pomo, PO = OS.pomo, st = S().settings, free = P.mode === 'free';
    root.append(head('المؤقت', 'ضبط كل شيء بنفسك: المدة والاستراحات والتشغيل التلقائي. كل جلسة تُسجَّل في وقت التعلّم'));
    var seg = h('div', { class: 'seg' });
    ['work', 'short', 'long', 'free'].forEach(function (m) { seg.append(btn(PO.MODE_NAME[m], function () { if (P.running) { U.toast('أوقف المؤقت أولاً.'); return; } PO.set(m); }, P.mode === m ? 'on' : '')); });
    var R = 120, C = 2 * Math.PI * R, ring = svg('circle', { cx: 140, cy: 140, r: R, class: 'ring-f', 'stroke-dasharray': C, transform: 'rotate(-90 140 140)' });
    var clock = svg('text', { x: 140, y: 152, 'text-anchor': 'middle', class: 'ring-t' }, PO.clock(PO.left()));
    var big = svg('svg', { viewBox: '0 0 280 280', class: 'ring', role: 'timer', 'aria-label': 'مؤقت' }, svg('circle', { cx: 140, cy: 140, r: R, class: 'ring-b' }), ring, clock);
    function paint() {
      var left = PO.left(), tot = PO.plan();
      clock.textContent = PO.clock(left);
      ring.setAttribute('stroke-dashoffset', free ? (P.running ? C * (1 - (left % 60) / 60) : C) : C * (1 - Math.max(0, tot - left) / Math.max(1, tot)));
    }
    paint();
    OS.tickHook = { el: big, fn: paint };

    var skill = h('select'); U.skillOptions().forEach(function (o) { skill.append(h('option', { value: o[0], text: o[0] ? o[1] : 'بدون مهارة محددة' })); }); skill.value = P.skillId || '';
    skill.addEventListener('change', function () { P.skillId = skill.value; save(); });
    var task = h('select'); task.append(h('option', { value: '', text: 'بدون مهمة' }));
    S().tasks.filter(function (t) { return !U.isRep(t) && t.status !== 'done'; }).forEach(function (t) { task.append(h('option', { value: t.id, text: t.title })); });
    task.value = P.taskId || '';
    task.addEventListener('change', function () { P.taskId = task.value; var t = U.byId(S().tasks, task.value); if (t && !P.label) { P.label = t.title; lab.value = t.title; } save(); });
    var lab = h('input', { type: 'text', dir: 'auto', placeholder: 'على ماذا ستركّز؟ (اختياري)', value: P.label || '' });
    lab.addEventListener('input', function () { P.label = lab.value; save(); });
    var every = Math.max(1, st.longEvery || 4), dots = h('div', { class: 'cyc' }); for (var i = 0; i < every; i++) dots.append(h('i', { class: i < (P.cycle % every) ? 'on' : '' }));
    var adj = h('div', { class: 'adj' }, free ? null : [['−5', -300], ['−1', -60], ['+1', 60], ['+5', 300], ['+15', 900]].map(function (a) { return h('button', { class: 'mini', type: 'button', title: 'تغيير هذه الجلسة فقط', onclick: function () { PO.adjust(a[1]); } }, a[0]); }));
    var ctr = h('div', { class: 'pctrl' }, btn(P.running ? 'إيقاف مؤقت' : (free ? (PO.left() > 0 ? 'متابعة' : 'ابدأ') : (PO.left() < PO.plan() ? 'متابعة' : 'ابدأ')), function () { if (P.running) PO.pause(); else PO.start(); }, 'primary big'),
      btn(free ? 'إنهاء وتسجيل' : (P.mode === 'work' ? 'إنهاء وتسجيل ما مضى' : 'تخطّ الاستراحة'), function () { PO.finishEarly(); }), btn('إعادة', function () { PO.set(P.mode); }), btn('وضع التركيز', function () { OS.focusMode(true); U.toast('اضغط Esc للخروج من وضع التركيز.'); }));

    /* every number is yours to set */
    function num(label, k, a, b, unit) {
      var i = h('input', { type: 'number', min: a, max: b, value: st[k], dir: 'ltr', 'aria-label': label });
      i.addEventListener('change', function () { st[k] = U.clamp(Math.round(+i.value) || a, a, b); i.value = st[k]; save(); if (k === 'work' || k === 'short' || k === 'long') { if (!P.running) PO.resync(); } else rerender(); });
      return h('label', { class: 'field' }, h('span', { text: label + (unit ? ' (' + unit + ')' : '') }), i);
    }
    function chk(label, k) { var i = h('input', { type: 'checkbox' }); i.checked = !!st[k]; i.addEventListener('change', function () { st[k] = i.checked; save(); }); return h('label', { class: 'field chk' }, i, h('span', { text: label })); }
    var presets = h('div', { class: 'seg presets' });
    [[25, 5, 15], [50, 10, 20], [90, 15, 30], [15, 3, 10], [45, 10, 25]].forEach(function (p) {
      presets.append(btn(p[0] + ' / ' + p[1], function () { st.work = p[0]; st.short = p[1]; st.long = p[2]; save(); if (P.running) { U.toast('سيُطبَّق عند الجلسة التالية.'); } else PO.resync(); rerender(); }, st.work === p[0] && st.short === p[1] ? 'on' : ''));
    });
    var cfg = card('الضبط', h('div', null,
      h('p', { class: 'muted', text: 'اختر نمطاً جاهزاً (تركيز / استراحة) أو اكتب أرقامك:' }), presets,
      h('div', { class: 'fgrid cfg' }, num('التركيز', 'work', 1, 240, 'دقيقة'), num('استراحة قصيرة', 'short', 1, 90, 'دقيقة'), num('استراحة طويلة', 'long', 1, 120, 'دقيقة'), num('طويلة كل', 'longEvery', 1, 12, 'جلسات')),
      chk('ابدأ الاستراحة تلقائياً', 'autoBreak'), chk('ابدأ جلسة التركيز التالية تلقائياً', 'autoFocus'), chk('صوت التنبيه', 'sound'),
      h('div', { class: 'fgrid cfg' }, num('شدة الصوت', 'vol', 5, 100, '%')), h('div', { class: 'row-end' }, btn('جرّب الصوت', function () { PO.beep(true); }))));
    root.append(h('div', { class: 'pomo-view two even' },
      h('section', { class: 'card pbig' }, seg, big, adj, dots, ctr),
      h('div', { class: 'col' },
        card('على ماذا تعمل؟', h('div', { class: 'fgrid' }, h('label', { class: 'field full' }, h('span', { text: 'المهارة (يُسجَّل الوقت عليها)' }), skill), h('label', { class: 'field full' }, h('span', { text: 'المهمة (يُحسب الوقت عليها)' }), task), h('label', { class: 'field full' }, h('span', { text: 'التركيز' }), lab))),
        cfg,
        card('جلسات اليوم', todaySessions()))));
  };
  function todaySessions() {
    var td = U.today(), l = h('div', { class: 'slog' }), ss = S().sessions.filter(function (x) { return x.date === td; });
    if (!ss.length) l.append(h('p', { class: 'muted', text: 'لا جلسات اليوم بعد.' }));
    ss.forEach(function (x) { var sk = U.byId(S().skills, x.skillId); l.append(h('div', { class: 'logrow' }, h('b', { text: sk ? sk.name : 'عام', dir: 'auto' }), h('span', { class: 'lm', text: U.fmtMin(x.minutes) }), h('span', { class: 'ln muted', text: x.note || '', dir: 'auto' }))); });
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
    root.append(head('عجلة الحياة', 'تُحسب كل درجة تلقائياً من مهامك وتعلّمك وعاداتك في آخر ' + win + ' يوماً، مقابل أهداف تحددها أنت', [btn('إدارة المجالات', function () { manageAreas(); }), btn('احفظ لقطة اليوم', function () {
      S().wheelHistory.push({ date: U.today(), scores: AS.reduce(function (o, r) { if (r.score != null) o[r.area.id] = r.score; return o; }, {}) }); save(); U.toast('حُفظت اللقطة.'); rerender();
    }, 'primary')]));
    var AS = OS.ins.areaScores(win);
    if (A.length < 3) { root.append(empty('تحتاج 3 مجالات على الأقل.', btn('إدارة المجالات', manageAreas))); return; }
    var wb = h('div', { class: 'seg', role: 'group', 'aria-label': 'نافذة القياس' });
    [7, 14, 30, 90].forEach(function (n) { wb.append(h('button', { type: 'button', class: n === win ? 'on' : '', onclick: function () { S().settings.wheelDays = n; save(); rerender(); } }, n + ' يوماً')); });
    root.append(wb);
    var cx = 200, cy = 200, R = 150, n = A.length, g = svg('svg', { viewBox: '-40 0 480 400', class: 'radar', role: 'img', 'aria-label': 'عجلة الحياة' });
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
        h('div', { class: 'tgs' }, tgt('هدف التعلّم', 'goalH', 0.5, 'س/أسبوع'), tgt('هدف المهام', 'goalT', 1, 'مهمة/أسبوع'))));
    });
    root.append(h('div', { class: 'two even' },
      card('عجلتك الآن', h('div', null, g, h('p', { class: 'muted ctr', text: avgS == null ? 'لا بيانات بعد: حدّد أهدافاً لمجالاتك أو اربط مهامك بها.' : 'المتوسط ' + avgS + ' / 10' + (low && measured.length > 1 ? ' · الأضعف: ' + low.area.name + ' (' + low.score.toFixed(1) + ')' : '') + (top && measured.length > 1 ? ' · الأقوى: ' + top.area.name : '') + (hist.length ? ' · الخط المنقط = آخر لقطة محفوظة' : '') }))),
      card('كيف حُسبت؟', h('div', null, h('p', { class: 'muted', text: 'الدرجة = متوسط نسب: تعلّم المجال مقابل هدفك الأسبوعي، والمهام المنجزة مقابل هدفها (أو المجدولة)، وعادات المجال. ما لا هدف له ولا بيانات يظهر «—» ولا يُخمَّن.' }), rows))));
    var self = h('details', { class: 'selfrate' }, h('summary', { text: 'تقييمي الشخصي للمجالات (اختياري، للمقارنة فقط)' })), sl = h('div', { class: 'sliders' });
    A.forEach(function (a) {
      var v = h('b', { text: a.score }), r = h('input', { type: 'range', min: 1, max: 10, step: 1, value: a.score, 'aria-label': a.name });
      r.addEventListener('input', function () { v.textContent = r.value; });
      r.addEventListener('change', function () { a.score = +r.value; save(); rerender(); });
      var ar = AS.filter(function (x) { return x.area === a; })[0], gap = ar && ar.score != null ? a.score - ar.score : null;
      sl.append(h('div', { class: 'srow2' }, h('span', { class: 'bl' }, h('b', { style: { background: a.color } }), a.name), r, v, gap != null && Math.abs(gap) >= 2 ? h('small', { class: 'muted', text: gap > 0 ? 'أعلى من أرقامك بـ ' + gap.toFixed(1) : 'أقل من أرقامك بـ ' + Math.abs(gap).toFixed(1) }) : null));
    });
    self.append(sl); root.append(self);
    if (hist.length) {
      var hl = h('div', { class: 'slog' });
      hist.slice().reverse().slice(0, 12).forEach(function (hh) {
        var vals = A.map(function (a) { return hh.scores[a.id]; }).filter(function (x) { return x != null; }), av = vals.length ? (vals.reduce(function (s, x) { return s + x; }, 0) / vals.length).toFixed(1) : '-';
        hl.append(h('div', { class: 'logrow' }, h('span', { class: 'ld', text: U.nice(hh.date) }), h('b', { text: 'المتوسط ' + av }), h('span', { class: 'ln muted', text: A.map(function (a) { return a.name + ' ' + (hh.scores[a.id] != null ? hh.scores[a.id] : '-'); }).join(' · ') }),
          h('button', { class: 'mini', type: 'button', 'aria-label': 'حذف', onclick: function () { S().wheelHistory.splice(hist.indexOf(hh), 1); save(); rerender(); } }, '✕')));
      });
      root.append(card('اللقطات السابقة', hl));
    }
  };
  function manageAreas() {
    var box = h('div');
    function draw() {
      box.textContent = '';
      S().areas.forEach(function (a) {
        var nm = h('input', { type: 'text', value: a.name, dir: 'auto', 'aria-label': 'اسم المجال' }), cl = h('input', { type: 'color', value: a.color, 'aria-label': 'اللون' });
        nm.addEventListener('change', function () { if (nm.value.trim()) { a.name = nm.value.trim(); save(); } });
        cl.addEventListener('change', function () { a.color = cl.value; save(); });
        box.append(h('div', { class: 'arow' }, cl, nm, h('button', { class: 'mini', type: 'button', onclick: function () {
          U.confirmBox('حذف المجال "' + a.name + '"؟ لن تُحذف المهام المرتبطة به.', function () { S().areas.splice(S().areas.indexOf(a), 1); save(); draw(); rerender(); });
        } }, '✕')));
      });
      box.append(inlineAdd('اسم مجال جديد', function (v) { S().areas.push({ id: U.uid(), name: v, color: U.AREA_COLORS[S().areas.length % 10], score: 5 }); save(); draw(); rerender(); }));
    }
    draw();
    U.modal('المجالات', box, [], { noFocus: true });
  }

  /* ================= NOTES / BRAIN DUMP ================= */
  var nf = 'all';
  V.notes = function (root) {
    root.append(head('تفريغ الدماغ والملاحظات', 'أفرغ أولاً، ورتّب لاحقاً', [btn('+ ملاحظة', function () { editNote(); }, 'primary')]));
    var ta = h('textarea', { rows: 3, dir: 'auto', placeholder: 'اكتب أي شيء يشغل بالك. كل سطر فكرة مستقلة.' + (TOUCH ? '' : ' (Ctrl+Enter للحفظ)') });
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
      if (!v && !ids.length) { U.toast('اكتب أفكارك في الخانة أولاً.'); return; }
      OS.ai.organizeFlow(v ? { text: v, onDone: function () { ta.value = ''; } } : { ids: ids });
    }
    var ready = OS.ai && OS.ai.ready();
    root.append(card(null, h('div', null, ta, h('div', { class: 'row-end' },
      h('small', { class: 'muted', text: ready ? 'ترتيب الذكاء الاصطناعي يرسل نص الخانة (أو أفكارك المحفوظة إن كانت فارغة) إلى ' + OS.ai.label() + ' عند الضغط فقط.' : 'لترتيب أفكارك تلقائياً اربط مفتاحاً في صفحة المساعد.' }),
      btn('✧ رتّبها بالذكاء الاصطناعي', organizeAI), btn('أفرغ', dump, 'primary')))));
    var seg = h('div', { class: 'seg' });
    [['all', 'الكل'], ['dump', 'أفكار'], ['note', 'ملاحظات']].forEach(function (f) { seg.append(btn(f[1], function () { nf = f[0]; rerender(); }, nf === f[0] ? 'on' : '')); });
    root.append(h('div', { class: 'toolbar' }, seg));
    var items = S().notes.filter(function (n) { return nf === 'all' || n.kind === nf; });
    if (!items.length) root.append(empty('لا شيء هنا بعد.'));
    var g = h('div', { class: 'notes' });
    items.forEach(function (n) {
      var c = h('article', { class: 'note ' + n.kind },
        n.title ? h('h3', { text: n.title, dir: 'auto' }) : null,
        h('p', { text: n.text, dir: 'auto' }),
        h('div', { class: 'nfoot' }, h('small', { class: 'muted', text: new Date(n.at).toLocaleDateString('en-GB') }),
          h('span', { class: 'nbtn' },
            n.kind === 'dump' ? h('button', { class: 'mini', type: 'button', onclick: function () { U.addTask({ title: n.text.slice(0, 140), date: U.today() }); S().notes.splice(S().notes.indexOf(n), 1); save(); U.toast('تحوّلت إلى مهمة لليوم.'); rerender(); } }, '→ مهمة') : null,
            n.kind === 'dump' ? h('button', { class: 'mini', type: 'button', onclick: function () { n.kind = 'note'; n.title = ''; save(); rerender(); } }, '→ ملاحظة') : h('button', { class: 'mini', type: 'button', onclick: function () { editNote(n); } }, 'تعديل'),
            h('button', { class: 'mini', type: 'button', 'aria-label': 'حذف', onclick: function () { S().notes.splice(S().notes.indexOf(n), 1); save(); rerender(); } }, '✕'))));
      g.append(c);
    });
    root.append(g);
  };
  function editNote(n) {
    var isNew = !n; n = n || { title: '', text: '' };
    U.form(isNew ? 'ملاحظة جديدة' : 'تعديل الملاحظة', [{ k: 'title', label: 'العنوان', full: true }, { k: 'text', label: 'النص', type: 'textarea', rows: 8, full: true }], n, function (o) {
      if (!o.title && !o.text) return false;
      if (isNew) S().notes.unshift({ id: U.uid(), kind: 'note', title: o.title, text: o.text, at: Date.now() }); else Object.assign(n, o);
      save(); rerender();
    });
  }

  /* ================= LISTS ================= */
  V.lists = function (root) {
    root.append(head('القوائم', 'قوائم مرنة: مشتريات، كتب للقراءة، أفلام، أي شيء', [btn('+ قائمة', function () {
      U.form('قائمة جديدة', [{ k: 'name', label: 'اسم القائمة', full: true }], {}, function (o) { if (!o.name) return false; S().lists.push({ id: U.uid(), name: o.name, items: [] }); save(); rerender(); });
    }, 'primary')]));
    if (!S().lists.length) { root.append(empty('لا قوائم بعد.')); return; }
    var g = h('div', { class: 'cards lists' });
    S().lists.forEach(function (l) {
      var body = h('div', { class: 'tlist' });
      l.items.forEach(function (it) {
        body.append(h('div', { class: 'trow' + (it.done ? ' done' : '') }, h('button', { class: 'cb' + (it.done ? ' on' : ''), type: 'button', onclick: function () { it.done = !it.done; save(); rerender(); } }, it.done ? '✓' : ''),
          h('span', { class: 'tmain static' }, h('span', { class: 'ttitle', text: it.t, dir: 'auto' })), h('button', { class: 'mini', type: 'button', 'aria-label': 'حذف', onclick: function () { l.items.splice(l.items.indexOf(it), 1); save(); rerender(); } }, '✕')));
      });
      var dn = l.items.filter(function (x) { return x.done; }).length;
      g.append(h('section', { class: 'card' }, h('div', { class: 'card-h' }, h('h2', { text: l.name, dir: 'auto' }), h('span', { class: 'muted', text: dn + '/' + l.items.length })), body,
        inlineAdd('عنصر جديد', function (v) { l.items.push({ t: v, done: false }); save(); rerender(); }),
        h('div', { class: 'row-end' }, dn ? h('button', { class: 'mini', type: 'button', onclick: function () { l.items = l.items.filter(function (x) { return !x.done; }); save(); rerender(); } }, 'امسح المنجز') : null,
          h('button', { class: 'mini', type: 'button', onclick: function () { U.form('تعديل القائمة', [{ k: 'name', label: 'الاسم', full: true }], l, function (o) { if (!o.name) return false; l.name = o.name; save(); rerender(); }, function () { S().lists.splice(S().lists.indexOf(l), 1); save(); }); } }, 'تعديل'))));
    });
    root.append(g);
  };

  /* ================= GOALS + COUNTDOWNS ================= */
  function daysTo(ds) { return Math.round((U.parse(ds) - U.parse(U.today())) / 864e5); }
  function goalProg(g) {
    if (g.type === 'skill') {
      var m = U.skillMinutes(g.skillId), t = (g.targetHours || 0) * 60;
      return { pct: t ? m / t * 100 : 0, text: U.hours(m) + ' من ' + (g.targetHours || 0) + ' ساعة' };
    }
    if (g.type === 'project') {
      var ts = S().tasks.filter(function (x) { return x.projectId === g.projectId; }), dn = ts.filter(function (x) { return x.status === 'done'; }).length;
      return { pct: ts.length ? dn / ts.length * 100 : 0, text: dn + ' من ' + ts.length + ' مهمة' };
    }
    return { pct: g.progress || 0, text: (g.progress || 0) + '%' };
  }
  V.goals = function (root) {
    root.append(head('الأهداف والمواعيد', 'حوّل ما تريده إلى أرقام تراها تتقدم، وعُدّ الأيام نحو ما يهم', [btn('+ موعد', function () { editEvent(); }), btn('+ هدف', function () { editGoal(); }, 'primary')]));
    var ev = S().events.slice().sort(function (a, b) { return a.date.localeCompare(b.date); });
    if (ev.length) {
      var eg = h('div', { class: 'cards evs' });
      ev.forEach(function (e) {
        var d = daysTo(e.date);
        eg.append(h('button', { class: 'evcard' + (d < 0 ? ' past' : ''), type: 'button', onclick: function () { editEvent(e); } },
          h('strong', { text: d < 0 ? '✓' : String(d) }), h('span', { class: 'evl', text: d < 0 ? 'مضى' : d === 0 ? 'اليوم!' : d === 1 ? 'يوم واحد' : 'يوماً' }),
          h('b', { text: e.title, dir: 'auto' }), h('small', { class: 'muted', text: U.nice(e.date) + ' ' + U.parse(e.date).getFullYear() + (d > 30 ? ' · ' + Math.round(d / 7) + ' أسبوعاً' : '') })));
      });
      root.append(eg);
    }
    if (!S().goals.length) root.append(empty('الهدف الجيد له رقم وموعد. مثال: «قراءة 12 كتاباً قبل نهاية العام».', btn('أضف أول هدف', function () { editGoal(); }, 'primary')));
    var g = h('div', { class: 'cards' });
    S().goals.forEach(function (x) {
      var p = goalProg(x), a = U.areaOf(x.areaId), d = x.deadline ? daysTo(x.deadline) : null, done = p.pct >= 100;
      var extra = null;
      if (!x.type || x.type === 'manual') {
        var r = h('input', { type: 'range', min: 0, max: 100, step: 5, value: x.progress || 0, 'aria-label': 'تقدم ' + x.title });
        r.addEventListener('change', function () { x.progress = +r.value; save(); rerender(); });
        extra = r;
      }
      g.append(h('div', { class: 'scard goal' + (done ? ' done' : ''), style: { '--c': a ? a.color : 'var(--accent)' } },
        h('div', { class: 'sh' }, h('h3', { text: x.title, dir: 'auto' }), h('button', { class: 'mini', type: 'button', onclick: function () { editGoal(x); } }, 'تعديل')),
        areaChip(x.areaId), bar(p.pct, a && a.color),
        h('div', { class: 'srow' }, h('span', { text: p.text }), h('b', { text: Math.min(100, Math.round(p.pct)) + '%' })), extra,
        d != null ? h('small', { class: d < 0 && !done ? 'bad' : 'muted', text: done ? 'تحقق ✓' : d < 0 ? 'تأخر ' + (-d) + ' يوماً' : 'تبقّى ' + d + ' يوماً (' + U.nice(x.deadline) + ')' }) : (done ? h('small', { class: 'muted', text: 'تحقق ✓' }) : null)));
    });
    root.append(g);
  };
  function editGoal(x) {
    var isNew = !x; x = x || { title: '', type: 'manual', areaId: '', deadline: '', progress: 0, targetHours: 50, skillId: '', projectId: '' };
    U.form(isNew ? 'هدف جديد' : 'تعديل الهدف', [
      { k: 'title', label: 'الهدف', full: true }, { k: 'areaId', label: 'المجال', type: 'select', options: U.areaOptions() }, { k: 'deadline', label: 'الموعد النهائي', type: 'date' },
      { k: 'type', label: 'كيف يُقاس التقدم؟', type: 'select', full: true, options: [['manual', 'يدوياً (أحرّك الشريط بنفسي)'], ['skill', 'تلقائياً من وقت تعلّم مهارة'], ['project', 'تلقائياً من مهام مشروع']] },
      { k: 'skillId', label: 'المهارة (للقياس من الوقت)', type: 'select', options: U.skillOptions() }, { k: 'targetHours', label: 'الساعات المطلوبة', type: 'number', min: 1 },
      { k: 'projectId', label: 'المشروع (للقياس من المهام)', type: 'select', options: U.projectOptions() }, { k: 'progress', label: 'التقدم اليدوي %', type: 'number', min: 0, max: 100 }
    ], x, function (o) {
      if (!o.title) return false;
      if (isNew) S().goals.push(Object.assign({ id: U.uid() }, o)); else Object.assign(x, o);
      save(); rerender();
    }, isNew ? null : function () { S().goals.splice(S().goals.indexOf(x), 1); save(); });
  }
  function editEvent(e) {
    var isNew = !e; e = e || { title: '', date: '' };
    U.form(isNew ? 'موعد جديد' : 'تعديل الموعد', [{ k: 'title', label: 'ماذا تعدّ له؟ (تخرج، مناقشة، سفر...)', full: true }, { k: 'date', label: 'التاريخ', type: 'date' }], e, function (o) {
      if (!o.title || !o.date) { U.toast('اكتب العنوان والتاريخ.'); return false; }
      if (isNew) S().events.push({ id: U.uid(), title: o.title, date: o.date }); else Object.assign(e, o);
      save(); rerender();
    }, isNew ? null : function () { S().events.splice(S().events.indexOf(e), 1); save(); });
  }

  /* ================= WEEKLY REVIEW ================= */
  function rangeStats(from, to) {
    var days = Math.round((U.parse(to) - U.parse(from)) / 864e5) + 1, done = 0, per = {}, pom = 0, hb = 0, moods = [], sd = {}, planned = 0, byDay = {};
    for (var i = 0; i < days; i++) { var d0 = U.addDays(from, i); planned += U.tasksOn(d0).length; }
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
    return svg('svg', { viewBox: '0 0 140 140', class: 'gauge', role: 'img', 'aria-label': 'التقييم ' + (score == null ? 'غير متاح' : Math.round(score) + ' من 100') },
      svg('circle', { cx: 70, cy: 70, r: R, class: 'g-b' }), svg('circle', { cx: 70, cy: 70, r: R, class: 'g-f', stroke: col, 'stroke-dasharray': C, 'stroke-dashoffset': C * (1 - pct), transform: 'rotate(-90 70 70)' }),
      svg('text', { x: 70, y: 78, 'text-anchor': 'middle', class: 'g-t' }, score == null ? '-' : String(Math.round(score))));
  }
  function scoreCard(ev, prev, rec, setSelf, title) {
    var I = OS.ins;
    if (!ev) return card(title, h('p', { class: 'muted', text: 'هذه الفترة لم تبدأ بعد.' }));
    var left = h('div', { class: 'sc-l' }, gauge(ev.score), h('b', { class: 'grade', text: I.grade(ev.score) }),
      prev && prev.score != null && ev.score != null ? h('span', { class: Math.round(ev.score - prev.score) >= 0 ? 'up' : 'down', text: (Math.round(ev.score - prev.score) >= 0 ? '▲ ' : '▼ ') + Math.abs(Math.round(ev.score - prev.score)) + ' نقطة عن السابق' }) : null,
      h('small', { class: 'muted', text: 'الثقة ' + ev.confidence + '%' }));
    var rows = h('div', { class: 'bars-list sc-rows' });
    Object.keys(I.W).forEach(function (k) {
      var v = ev.comp[k];
      rows.append(h('div', { class: 'brow', title: ev.why[k] || 'لا بيانات كافية لقياس هذا البند' }, h('span', { class: 'bl', text: I.NAMES[k] }), bar(v == null ? 0 : v, v == null ? 'var(--line)' : v >= 70 ? 'var(--good)' : v >= 40 ? '' : 'var(--bad)'), h('span', { class: 'bv', text: v == null ? '-' : Math.round(v) })));
    });
    var list = h('ul', { class: 'ins' });
    var ins = I.insights(ev, prev, rec);
    ins.forEach(function (x) { list.append(h('li', { class: x.type }, h('i', { text: x.type === 'good' ? '✓' : x.type === 'warn' ? '!' : '→' }), h('span', { text: x.text, dir: 'auto' }))); });
    if (!ins.length) list.append(h('li', { class: 'tip' }, h('i', { text: '→' }), h('span', { text: 'لا ملاحظات بعد. سجّل مهامك وتعلّمك ومزاجك لنقرأ نمطك.' })));
    /* what you wrote */
    var tx = ev.tx, tbox = h('div', { class: 'tx' });
    if (tx.words < 12) tbox.append(h('p', { class: 'muted', text: 'كتبتَ القليل في هذه الفترة (' + tx.words + ' كلمة). اكتب نيّتك وملاحظاتك ومراجعتك لنحلّل نبرة كلامك ومواضيعك.' }));
    else {
      var pos = tx.hits ? Math.round((tx.sentiment + 1) / 2 * 100) : 50;
      tbox.append(h('div', { class: 'meter', title: 'من سلبي إلى إيجابي' }, h('span', { text: 'سلبية' }), h('div', { class: 'mt' }, h('i', { style: { insetInlineStart: pos + '%' } })), h('span', { text: 'إيجابية' })),
        h('p', { class: 'muted', text: tx.words + ' كلمة حُلّلت · ' + tx.pos + ' عبارة إيجابية · ' + tx.neg + ' سلبية' + (tx.over ? ' · ' + tx.over + ' عن الإرهاق' : '') + (tx.proc ? ' · ' + tx.proc + ' عن التأجيل' : '') }));
      if (tx.themes.length) tbox.append(h('div', { class: 'vals' }, tx.themes.map(function (t) { return h('span', { class: 'val', title: t.n + ' مرات', text: t.w + ' ×' + t.n, dir: 'auto' }); })));
    }
    var self = null;
    if (setSelf) {
      var gapTxt = rec.rating && ev.score != null ? (rec.rating * 10 >= ev.score ? ' · أعلى من النظام بـ ' : ' · أقل من النظام بـ ') + Math.abs(Math.round(rec.rating * 10 - ev.score)) : '';
      self = h('details', { class: 'selfrate' }, h('summary', { text: 'تقييمي الشخصي (اختياري)' + (rec.rating ? ': ' + rec.rating + '/10' + gapTxt : '') }), ratingBox(rec, setSelf, null, 'قارن شعورك بالأرقام'));
    }
    return h('section', { class: 'card scorecard' }, h('div', { class: 'card-h' }, h('h2', { text: title }), h('small', { class: 'muted', text: 'تقييم آلي من بياناتك' })),
      h('div', { class: 'sc-top' }, left, rows), h('h3', { class: 'gh', text: 'ما لاحظه النظام' }), list, h('h3', { class: 'gh', text: 'ما كتبتَه' }), tbox, self,
      h('p', { class: 'muted fine', text: 'يقيس هذا التقييم ما تسجّله فقط (مهام، تعلّم، عادات، مزاج، نصوص). لا يرى جودة عملك، وتحليل النص تقريبي. اعتبره مرآة لا حكماً.' }));
  }
  function scoreMini(td) {
    var ev = OS.ins.evaluate(U.addDays(td, -6), td), first = ev && OS.ins.insights(ev, null, null)[0];
    return h('section', { class: 'card miniscore' }, h('div', { class: 'card-h' }, h('h2', { text: 'تقييمك آخر 7 أيام' }), h('button', { class: 'mini', type: 'button', onclick: function () { OS.go('review'); } }, 'التفاصيل')),
      h('div', { class: 'ms' }, gauge(ev && ev.score), h('div', null, h('b', { text: OS.ins.grade(ev && ev.score) }), h('p', { class: 'muted', text: first ? first.text : 'سجّل نشاطك ليُحسب تقييمك.', dir: 'auto' }))));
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
      im.onerror = function () { U.toast('تعذّر قراءة هذه الصورة.'); };
      im.src = fr.result;
    };
    fr.readAsDataURL(file);
  }
  function profileCard() {
    var pf = S().profile || (S().profile = { name: '', avatar: '' });
    var nm = h('input', { type: 'text', value: pf.name || '', dir: 'auto', maxlength: 30, placeholder: 'اسمك كما تحب أن نناديك', 'aria-label': 'اسمك' });
    nm.addEventListener('change', function () { pf.name = nm.value.trim().slice(0, 30); save(); U.toast('حُفظ الاسم.'); rerender(); });
    var file = h('input', { type: 'file', accept: 'image/*', hidden: true, 'aria-label': 'اختر صورة' });
    file.addEventListener('change', function () { var f = file.files && file.files[0]; if (!f) return; if (f.size > 15e6) { U.toast('الصورة كبيرة جداً.'); return; } resizePhoto(f, function (d) { pf.avatar = d; save(); rerender(); }); });
    return card('ملفي الشخصي', h('div', { class: 'profrow' }, avatar(84),
      h('div', { class: 'profform' }, h('label', { class: 'field' }, h('span', { text: 'الاسم' }), nm),
        h('div', { class: 'vact' }, h('button', { class: 'btn', type: 'button', onclick: function () { file.click(); } }, pf.avatar ? 'تغيير الصورة' : 'إضافة صورة'), pf.avatar ? h('button', { class: 'btn', type: 'button', onclick: function () { pf.avatar = ''; save(); rerender(); } }, 'إزالة الصورة') : null, file),
        h('p', { class: 'muted fine', text: 'تظهر الصورة والاسم لك أنت فقط. تُصغَّر الصورة تلقائياً وتُحفظ مع بياناتك.' }))));
  }
  OS.avatar = avatar;

  /* ================= DAY EVALUATION + ANALYSIS ================= */
  var CAUSE = { tasks: 'المهام', study: 'التعلّم', habits: 'العادات', focus: 'جودة التركيز', well: 'المزاج' };
  function bandCls(s) { return s == null ? 'nd' : s >= 75 ? 'b4' : s >= 55 ? 'b3' : s >= 35 ? 'b2' : 'b1'; }
  function dayBox(ds) {
    var e = OS.ins.dayEval(ds), box = h('div', { class: 'daybox' });
    if (!e || e.score == null) { box.append(h('p', { class: 'muted', text: 'لا تقييم لهذا اليوم.' })); return box; }
    var top = h('div', { class: 'db-top' }, gauge(e.score), h('div', null, h('b', { class: 'grade', text: e.verdict }), h('small', { class: 'muted', text: U.nice(ds) })));
    box.append(top);
    var comp = h('div', { class: 'bars-list' });
    OS.ins.DAYCOMP.forEach(function (k) { var v = e.comp[k]; if (v == null) return; comp.append(h('div', { class: 'brow', title: e.why[k] || '' }, h('span', { class: 'bl', text: CAUSE[k] }), bar(v, v >= 70 ? 'var(--good)' : v >= 40 ? '' : 'var(--bad)'), h('span', { class: 'bv', text: Math.round(v) + '%' }))); });
    box.append(comp);
    if (e.weak.length) box.append(h('h3', { class: 'gh', text: e.score >= 55 ? 'ما نقص' : 'لماذا ضعف يومك' }), h('ul', { class: 'ins' }, e.weak.map(function (t) { return h('li', { class: 'warn' }, h('i', { text: '!' }), h('span', { text: t, dir: 'auto' })); })));
    if (e.good.length) box.append(h('h3', { class: 'gh', text: e.score >= 55 ? 'لماذا نجح يومك' : 'ما أحسنتَ فيه' }), h('ul', { class: 'ins' }, e.good.map(function (t) { return h('li', { class: 'good' }, h('i', { text: '✓' }), h('span', { text: t, dir: 'auto' })); })));
    return box;
  }
  function dayCard(td) {
    var y = U.addDays(td, -1), e = OS.ins.dayEval(td), ey = OS.ins.dayEval(y);
    var head2 = h('div', { class: 'card-h' }, h('h2', { text: 'تقييم يومك حتى الآن' }), h('button', { class: 'mini', type: 'button', onclick: function () { OS.go('analysis'); } }, 'التحليل'));
    var body = dayBox(td);
    var yl = ey && ey.score != null ? h('p', { class: 'muted fine', text: 'أمس: ' + Math.round(ey.score) + '/100 · ' + ey.verdict + (ey.weak[0] ? ' · ' + ey.weak[0] : '') }) : null;
    return h('section', { class: 'card daycard' }, head2, body, yl);
  }
  var AN = { n: 30 };
  V.analysis = function (root) {
    var I = OS.ins, td = U.today();
    root.append(head('التحليل والأداء', 'أيامك القوية والضعيفة وأسبابها، محسوبة من بياناتك لا من انطباعك'));
    var sg = h('div', { class: 'seg', role: 'group', 'aria-label': 'المدى' });
    [14, 30, 60, 90].forEach(function (n) { sg.append(h('button', { type: 'button', class: n === AN.n ? 'on' : '', onclick: function () { AN.n = n; rerender(); } }, 'آخر ' + n + ' يوماً')); });
    root.append(sg);
    var P = I.profile(AN.n);
    if (P.days.length < 3) { root.append(empty('نحتاج 3 أيام مسجّلة على الأقل لنحلّل نمطك. سجّل مهامك وتعلّمك وعاداتك ومزاجك.', btn('سجّل وقت تعلّم', function () { U.openStudy(); }, 'primary'))); return; }
    var wk = P.worstWd, bw = P.bestWd;
    root.append(h('div', { class: 'stats' },
      stat('متوسط تقييم الأيام', Math.round(P.avg) + ' / 100', I.grade(P.avg), P.avg),
      stat('أيام جيدة (55+)', P.good + ' من ' + P.days.length, Math.round(P.good / P.days.length * 100) + '% من الأيام', P.good / P.days.length * 100),
      stat('أيام ضعيفة (<40)', String(P.weakN), P.weakN ? 'سببها الأكثر: ' + (CAUSE[Object.keys(P.causes).sort(function (a, b) { return P.causes[b] - P.causes[a]; })[0]] || '-') : 'لا أيام ضعيفة'),
      stat('سلسلة أيام جيدة', String(P.streak), 'أطول سلسلة ' + P.bestStreak + ' يوماً')));
    /* daily score chart + colour strip */
    var data = P.days.map(function (e) { return { l: U.parse(e.d).getDate(), v: Math.round(e.score), hi: e.d === td, tip: U.nice(e.d) + ': ' + Math.round(e.score) + ' · ' + e.verdict }; });
    var strip = h('div', { class: 'dstrip', role: 'list' });
    P.days.forEach(function (e) { strip.append(h('button', { type: 'button', role: 'listitem', class: 'dcell ' + bandCls(e.score), title: U.nice(e.d) + ': ' + Math.round(e.score), 'aria-label': U.nice(e.d) + ' ' + Math.round(e.score), onclick: function () { U.modal(U.nice(e.d), dayBox(e.d), []); } })); });
    root.append(card('تقييم كل يوم (اضغط يوماً لترى سببه)', h('div', null, barChart(data, { min: 100, label: 'تقييم الأيام' }), strip, h('div', { class: 'legend' }, ['b1:متعثر', 'b2:ضعيف', 'b3:جيد', 'b4:قوي'].map(function (x) { var q = x.split(':'); return h('span', null, h('i', { class: 'dcell ' + q[0] }), q[1]); })))));
    /* weekday profile */
    var wd = P.byWd.map(function (w) { return { l: U.DAYS[w.dw].replace('ال', ''), v: w.avg == null ? 0 : Math.round(w.avg), tip: U.DAYS[w.dw] + ': ' + (w.avg == null ? 'لا بيانات' : Math.round(w.avg)) + ' (' + w.n + ' أيام)', hi: bw && w === bw }; });
    var wnote = [];
    if (bw) wnote.push('أقوى أيامك ' + U.DAYS[bw.dw] + ' (متوسط ' + Math.round(bw.avg) + ').');
    if (wk && wk !== bw) wnote.push('أضعفها ' + U.DAYS[wk.dw] + ' (متوسط ' + Math.round(wk.avg) + ')' + (wk.cause ? '، وسبب الضعف غالباً: ' + CAUSE[wk.cause] + '.' : '.'));
    var hmax = Math.max.apply(null, P.hours), hrs = P.hours.map(function (v, i) { return { l: i, v: Math.round(v), hi: v === hmax && v > 0, tip: i + ':00 · ' + U.fmtMin(Math.round(v)) }; });
    var bh = hmax ? P.hours.indexOf(hmax) : null;
    root.append(h('div', { class: 'two even' },
      card('متوسط التقييم حسب اليوم', h('div', null, barChart(wd, { min: 100, label: 'حسب اليوم' }), h('p', { class: 'muted', text: wnote.join(' ') || 'تحتاج يومين على الأقل لكل يوم من الأسبوع.' }))),
      card('ساعات إنتاجك (دقائق تعلّم)', h('div', null, barChart(hrs, { label: 'حسب الساعة' }), h('p', { class: 'muted', text: bh == null ? 'سجّل جلسات بالمؤقت ليظهر وقتك الأفضل.' : 'أقوى ساعاتك ' + bh + ':00 (' + U.fmtMin(Math.round(hmax)) + ' في المجموع).' })))));
    /* causes */
    var ck = Object.keys(P.causes).sort(function (a, b) { return P.causes[b] - P.causes[a]; }), cl = h('div', { class: 'bars-list' });
    ck.forEach(function (k) { cl.append(h('div', { class: 'brow' }, h('span', { class: 'bl', text: CAUSE[k] }), bar(P.causes[k] / P.weakN * 100, 'var(--bad)'), h('span', { class: 'bv', text: P.causes[k] + ' أيام' }))); });
    function dlist(arr) {
      var l = h('div', { class: 'dlist' });
      arr.forEach(function (e) { l.append(h('button', { type: 'button', class: 'drow', onclick: function () { U.modal(U.nice(e.d), dayBox(e.d), []); } }, h('b', { class: 'dcell ' + bandCls(e.score), text: Math.round(e.score) }), h('span', { class: 'dd', text: U.nice(e.d) }), h('span', { class: 'dn muted', text: (e.score >= 55 ? e.good[0] : e.weak[0]) || e.verdict, dir: 'auto' }))); });
      return l;
    }
    root.append(h('div', { class: 'two even' }, card('لماذا تضعف أيامك؟', ck.length ? cl : h('p', { class: 'muted', text: 'لا أيام ضعيفة في هذا المدى. استمر.' })), card('أفضل أيامك', dlist(P.best))));
    if (P.worst[0] && P.worst[0].score < 55) root.append(card('أضعف أيامك وأسبابها', dlist(P.worst)));
    root.append(h('p', { class: 'muted fine', text: 'يحسب النظام كل يوم من: مهامه، تعلّمه مقابل هدفك اليومي، عاداته، طول جلسات تركيزه، ومزاجه ونبرة كتابته. أهدافك وأوزانك وأيام الراحة تضبطها من الإعدادات > معايير التقييم. اليوم الذي لم تسجّل فيه شيئاً يُعدّ ضعيفاً لأن النظام لا يرى إلا ما تسجّله.' }));
  };

  function weekStats(ws) { return rangeStats(ws, U.addDays(ws, 6)); }
  function delta(a, b) { if (!b) return a ? 'جديد' : ''; var d = Math.round((a - b) / b * 100); return (d >= 0 ? '▲ ' : '▼ ') + Math.abs(d) + '% عن السابق'; }
  /* 1-10 self rating, shown next to the system's own score */
  function ratingBox(rec, onSet, auto, label) {
    var row = h('div', { class: 'rate' });
    for (var i = 1; i <= 10; i++) row.append(h('button', { class: 'rb' + (rec.rating === i ? ' on' : ''), type: 'button', 'aria-pressed': String(rec.rating === i), onclick: (function (n) { return function () { onSet(rec.rating === n ? 0 : n); }; })(i) }, String(i)));
    return h('div', { class: 'ratebox' }, h('div', { class: 'rh' }, h('b', { text: label }), auto != null ? h('span', { class: 'muted', text: 'تقييم النظام لك: ' + (auto / 10).toFixed(1) + ' / 10' }) : null), row,
      h('small', { class: 'muted', text: 'تقييمك أنت أهم من الرقم الآلي. الرقم الآلي متوسط: إنجاز المهام، وهدف التعلّم، والتزام العادات.' }));
  }
  V.review = function (root, arg) {
    var ws = U.weekStart(arg && /^\d{4}-\d{2}-\d{2}$/.test(arg) ? arg : U.today()), we = U.addDays(ws, 6), wn = U.weekNo(ws), cur = weekStats(ws), prev = weekStats(U.addDays(ws, -7));
    root.append(head('المراجعة الأسبوعية', 'أسبوع ' + wn[1] + ' من ' + wn[0] + ' · ' + U.nice(ws) + ' إلى ' + U.nice(we), [
      btn('›', function () { OS.go('review/' + U.addDays(ws, -7)); }, 'ic'), btn('هذا الأسبوع', function () { OS.go('review'); }), btn('‹', function () { OS.go('review/' + U.addDays(ws, 7)); }, 'ic')]));
    root.append(h('div', { class: 'stats' },
      stat('مهام منجزة', String(cur.done), delta(cur.done, prev.done)), stat('وقت التعلّم', U.fmtMin(cur.mins), delta(cur.mins, prev.mins)),
      stat('أيام تعلّم', cur.studyDays + ' / 7', cur.pom + ' جلسة تركيز', cur.studyDays / 7 * 100), stat('التزام العادات', cur.habit == null ? '-' : cur.habit.toFixed(0) + '%', null, cur.habit),
      stat('متوسط المزاج', cur.mood ? cur.mood.toFixed(1) + ' / 5' : '-', cur.mood ? '' : 'لم تسجّل مزاجاً')));
    var RR = S().reviews[ws] || (S().reviews[ws] = {});
    root.append(scoreCard(OS.ins.evaluate(ws, we), OS.ins.evaluate(U.addDays(ws, -7), U.addDays(ws, -1)), RR, function (n) { RR.rating = n; RR.at = Date.now(); save(); rerender(); }, 'تقييم هذا الأسبوع'));
    var keys = Object.keys(cur.per).sort(function (a, b) { return cur.per[b] - cur.per[a]; }), list = h('div', { class: 'bars-list' });
    if (!keys.length) list.append(h('p', { class: 'muted', text: 'لا وقت تعلّم مسجّلاً في هذا الأسبوع.' }));
    keys.forEach(function (k) { var sk = U.byId(S().skills, k), a = sk && U.areaOf(sk.areaId); list.append(h('div', { class: 'brow' }, h('span', { class: 'bl', text: sk ? sk.name : 'عام', dir: 'auto' }), bar(cur.per[k] / cur.mins * 100, a && a.color), h('span', { class: 'bv', text: U.fmtMin(cur.per[k]) }))); });
    var R = S().reviews[ws] || {};
    function ta(k, label, ph) {
      var t = h('textarea', { rows: 3, dir: 'auto', placeholder: ph, 'aria-label': label }); t.value = R[k] || '';
      t.addEventListener('input', function () { var o = S().reviews[ws] || (S().reviews[ws] = {}); o[k] = t.value; o.at = Date.now(); save(); });
      return h('label', { class: 'field full' }, h('span', { text: label }), t);
    }
    var nextTa = ta('next', 'أولويات الأسبوع القادم (سطر لكل مهمة)', 'مثال:\nإنهاء المهمة الأهم\nمراجعة خطة الأسبوع');
    var reflect = h('div', { class: 'fgrid' }, ta('wins', 'ما الذي أنجزتُه وأفخر به؟', ''), ta('hard', 'ما الذي أعاقني أو أضاع وقتي؟', ''), ta('learn', 'ماذا تعلّمت؟ ماذا أغيّر؟', ''), nextTa);
    root.append(h('div', { class: 'two even' }, card('أين ذهب وقتك؟', list), card('تأمّل الأسبوع', h('div', null, reflect,
      h('div', { class: 'row-end' }, btn('حوّل الأولويات إلى مهام الأسبوع القادم', function () {
        var lines = (S().reviews[ws] && S().reviews[ws].next || '').split('\n').map(function (l) { return l.trim(); }).filter(Boolean);
        if (!lines.length) { U.toast('اكتب الأولويات أولاً.'); return; }
        lines.forEach(function (l) { U.addTask({ title: l, date: U.addDays(ws, 7), prio: 1 }); });
        U.toast('أُنشئت ' + lines.length + ' مهمة ليوم ' + U.nice(U.addDays(ws, 7)) + '.');
      }, 'primary'))))));
    var trend = [], t0 = U.weekStart(U.today());
    for (var w = 11; w >= 0; w--) { var wk = U.addDays(t0, -7 * w), e2 = OS.ins.evaluate(wk, U.addDays(wk, 6)), sv = e2 && e2.score != null ? Math.round(e2.score) : 0; trend.push({ l: U.weekNo(wk)[1], v: sv, hi: wk === ws, tip: 'أسبوع ' + U.weekNo(wk)[1] + ': ' + (e2 && e2.score != null ? sv + ' / 100' : 'لا بيانات') }); }
    root.append(card('تقييم النظام لآخر 12 أسبوعاً (من 100)', barChart(trend, { label: 'تقييم الأسابيع', min: 100 })));
    var keysR = Object.keys(S().reviews).filter(function (k) { return k !== ws && (S().reviews[k].wins || S().reviews[k].hard || S().reviews[k].learn || S().reviews[k].next); }).sort().reverse().slice(0, 10);
    if (keysR.length) {
      var hl = h('div', { class: 'slog' });
      keysR.forEach(function (k) { var r = S().reviews[k]; hl.append(h('button', { class: 'uprow', type: 'button', onclick: function () { OS.go('review/' + k); } }, h('span', { text: 'أسبوع ' + U.weekNo(k)[1] + ' · ' + U.nice(k) }), h('b', { class: 'ln', text: (r.wins || r.learn || r.hard || r.next || '').split('\n')[0].slice(0, 70), dir: 'auto' }))); });
      root.append(card('مراجعات سابقة', hl));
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
    root.append(head('الإحصاءات', 'أرقامك الحقيقية'));
    var diff = lastW ? Math.round((thisW - lastW) / lastW * 100) : null;
    root.append(h('div', { class: 'stats' }, stat('إجمالي التعلّم', U.hours(U.skillMinutes()) + ' ساعة'), stat('آخر 30 يوماً', U.hours(s30) + ' ساعة', 'بمعدل ' + U.fmtMin(s30 / 30) + ' يومياً'),
      stat('هذا الأسبوع', U.fmtMin(thisW), diff == null ? '' : (diff >= 0 ? '▲ ' : '▼ ') + Math.abs(diff) + '% عن الماضي'), stat('جلسات بومودورو', String(pomoN)),
      stat('مهام منجزة', String(doneTasks), done30 + ' في 30 يوماً'), stat('أطول سلسلة عادات', String(best), 'يوم متتالٍ')));
    var days = []; for (var i = 29; i >= 0; i--) { var d = U.addDays(td, -i); days.push({ l: U.parse(d).getDate(), v: Math.round((mm[d] || 0) / 6) / 10, hi: d === td, tip: U.nice(d) + ': ' + U.fmtMin(mm[d] || 0) }); }
    var wd = [0, 0, 0, 0, 0, 0, 0], cnt = [0, 0, 0, 0, 0, 0, 0];
    Object.keys(mm).forEach(function (k) { var x = U.dayIdx(U.parse(k).getDay()); wd[x] += mm[k]; cnt[x]++; });
    var wdata = U.weekOrder().map(function (dw, idx) { return { l: U.DAYS[dw].replace('ال', ''), v: cnt[idx] ? Math.round(wd[idx] / cnt[idx] / 6) / 10 : 0 }; });
    root.append(h('div', { class: 'two even' }, card('التعلّم خلال 30 يوماً (ساعات)', barChart(days)), card('متوسط التعلّم حسب اليوم (ساعات)', barChart(wdata, { h: 130 }))));
    var sk = h('div', { class: 'bars-list' }), tot = U.skillMinutes() || 1;
    S().skills.map(function (s) { return [s, U.skillMinutes(s.id)]; }).sort(function (a, b) { return b[1] - a[1]; }).forEach(function (r) {
      var a = U.areaOf(r[0].areaId);
      sk.append(h('div', { class: 'brow' }, h('span', { class: 'bl', text: r[0].name, dir: 'auto' }), bar(r[1] / tot * 100, a && a.color), h('span', { class: 'bv', text: U.fmtMin(r[1]) })));
    });
    if (!S().skills.length) sk.append(h('p', { class: 'muted', text: 'لا مهارات.' }));
    var ac = {}; S().tasks.forEach(function (t) { var c = U.isRep(t) ? (t.doneDates || []).length : (t.status === 'done' ? 1 : 0); if (c) ac[t.areaId || ''] = (ac[t.areaId || ''] || 0) + c; });
    root.append(h('div', { class: 'two even' }, card('الوقت حسب المهارة', sk), card('المهام المنجزة حسب المجال', areaDonutList(ac))));
    root.append(card('أسابيع العام (اللون = وقت التعلّم)', weekStrip(false)));
    root.append(card('النشاط خلال 26 أسبوعاً', heatmap(mm, 26, 'min')));
    var md = []; for (var q = 29; q >= 0; q--) { var dd = U.addDays(td, -q), mo = S().mood[dd] || {}; md.push({ l: U.parse(dd).getDate(), v: mo.mood || 0, hi: dd === td, tip: U.nice(dd) + ' · مزاج ' + (mo.mood || '-') + ' · طاقة ' + (mo.energy || '-') }); }
    if (md.some(function (x) { return x.v; })) root.append(card('المزاج خلال 30 يوماً', barChart(md, { h: 110, min: 5, label: 'المزاج' })));
    var hb = S().habits.map(function (x) { var r = 0; for (var j = 0; j < 30; j++) if (x.log[U.addDays(td, -j)]) r++; return [x, r]; }).sort(function (a, b) { return b[1] - a[1]; });
    if (hb.length) { var hl = h('div', { class: 'bars-list' }); hb.forEach(function (r) { hl.append(h('div', { class: 'brow' }, h('span', { class: 'bl', text: r[0].name, dir: 'auto' }), bar(r[1] / 30 * 100), h('span', { class: 'bv', text: r[1] + '/30' }))); }); root.append(card('التزام العادات (30 يوماً)', hl)); }
  };


  /* ================= MONTHLY REVIEW ================= */
  V.month = function (root, arg) {
    var ym = arg && /^\d{4}-\d{2}$/.test(arg) ? arg : U.today().slice(0, 7), y = +ym.slice(0, 4), m = +ym.slice(5, 7);
    var from = ym + '-01', last = new Date(y, m, 0).getDate(), to = ym + '-' + U.p2(last);
    function shift(n) { var d = new Date(y, m - 1 + n, 1); return d.getFullYear() + '-' + U.p2(d.getMonth() + 1); }
    var cur = rangeStats(from, to), pv = (function () { var q = shift(-1), d = new Date(+q.slice(0, 4), +q.slice(5, 7), 0).getDate(); return rangeStats(q + '-01', q + '-' + U.p2(d)); })();
    root.append(head('المراجعة الشهرية', U.MONTHS[m - 1] + ' ' + y, [btn('›', function () { OS.go('month/' + shift(-1)); }, 'ic'), btn('هذا الشهر', function () { OS.go('month'); }), btn('‹', function () { OS.go('month/' + shift(1)); }, 'ic')]));
    var goalM = (S().settings.weeklyGoal || 0) * last / 7;
    root.append(h('div', { class: 'stats' },
      stat('مهام منجزة', String(cur.done), delta(cur.done, pv.done)), stat('وقت التعلّم', U.fmtMin(cur.mins), delta(cur.mins, pv.mins), goalM ? cur.mins / goalM * 100 : null),
      stat('أيام تعلّم', cur.studyDays + ' / ' + last, cur.pom + ' جلسة تركيز', cur.studyDays / last * 100), stat('التزام العادات', cur.habit == null ? '-' : cur.habit.toFixed(0) + '%', null, cur.habit),
      stat('متوسط المزاج', cur.mood ? cur.mood.toFixed(1) + ' / 5' : '-')));
    var R = S().monthReviews[ym] || (S().monthReviews[ym] = {});
    var pq = shift(-1), pd = new Date(+pq.slice(0, 4), +pq.slice(5, 7), 0).getDate();
    root.append(scoreCard(OS.ins.evaluate(from, to), OS.ins.evaluate(pq + '-01', pq + '-' + U.p2(pd)), R, function (n) { R.rating = n; R.at = Date.now(); save(); rerender(); }, 'تقييم هذا الشهر'));
    /* per-week bars + weekly ratings */
    var weeks = [], ws0 = U.weekStart(from);
    for (var w = ws0; w <= to; w = U.addDays(w, 7)) { var rr = S().reviews[w] || {}, st = weekStats(w); weeks.push({ l: U.weekNo(w)[1], v: Math.round(st.mins / 6) / 10, tip: 'أسبوع ' + U.weekNo(w)[1] + ': ' + U.fmtMin(st.mins) + (rr.rating ? ' · تقييمك ' + rr.rating + '/10' : '') }); }
    var rated = []; for (var w2 = ws0; w2 <= to; w2 = U.addDays(w2, 7)) { var rv = S().reviews[w2]; if (rv && rv.rating) rated.push(rv.rating); }
    var keys = Object.keys(cur.per).sort(function (a, b) { return cur.per[b] - cur.per[a]; }), list = h('div', { class: 'bars-list' });
    if (!keys.length) list.append(h('p', { class: 'muted', text: 'لا وقت تعلّم مسجّلاً في هذا الشهر.' }));
    keys.forEach(function (k) { var sk = U.byId(S().skills, k), a = sk && U.areaOf(sk.areaId); list.append(h('div', { class: 'brow' }, h('span', { class: 'bl', text: sk ? sk.name : 'عام', dir: 'auto' }), bar(cur.per[k] / cur.mins * 100, a && a.color), h('span', { class: 'bv', text: U.fmtMin(cur.per[k]) }))); });
    root.append(h('div', { class: 'two even' }, card('التعلّم حسب الأسبوع (ساعات)', h('div', null, barChart(weeks), rated.length ? h('p', { class: 'muted ctr', text: 'متوسط تقييمك للأسابيع: ' + (rated.reduce(function (a, b) { return a + b; }, 0) / rated.length).toFixed(1) + ' / 10' }) : null)), card('الوقت حسب المهارة', list)));
    function ta(k, label, ph) {
      var t = h('textarea', { rows: 3, dir: 'auto', placeholder: ph, 'aria-label': label }); t.value = R[k] || '';
      t.addEventListener('input', function () { R[k] = t.value; R.at = Date.now(); save(); });
      return h('label', { class: 'field full' }, h('span', { text: label }), t);
    }
    root.append(card('تأمّل الشهر', h('div', { class: 'fgrid' }, ta('wins', 'أهم ما أنجزته هذا الشهر', ''), ta('hard', 'ما الذي أخّرني أو أرهقني؟', ''), ta('learn', 'ماذا تعلّمت عن نفسي؟', ''), ta('next', 'تركيزي في الشهر القادم (ثلاثة أمور)', ''))));
    var past = Object.keys(S().monthReviews).filter(function (k) { var r = S().monthReviews[k]; return k !== ym && (r.rating || r.wins || r.hard || r.learn || r.next); }).sort().reverse().slice(0, 12);
    if (past.length) {
      var pl = h('div', { class: 'slog' });
      past.forEach(function (k) { var r = S().monthReviews[k]; pl.append(h('button', { class: 'uprow', type: 'button', onclick: function () { OS.go('month/' + k); } }, h('span', { text: U.MONTHS[+k.slice(5, 7) - 1] + ' ' + k.slice(0, 4) }), h('b', { text: r.rating ? r.rating + ' / 10' : '' }))); });
      root.append(card('أشهر سابقة', pl));
    }
  };
  /* ================= SETTINGS ================= */
  V.settings = function (root) {
    var st = S().settings;
    if (!st.studyDays) st.studyDays = 5; if (!st.minSession) st.minSession = 25; if (!st.wheelDays) st.wheelDays = 14; if (!Array.isArray(st.restDays)) st.restDays = [];
    root.append(head('الإعدادات', OS.sync && OS.sync.user() ? 'بياناتك محفوظة في حسابك وفي هذا الجهاز' : 'بياناتك محفوظة في هذا المتصفح فقط'));
    function num(label, k, a, b, unit, after) {
      var i = h('input', { type: 'number', min: a, max: b, value: st[k], dir: 'ltr', 'aria-label': label });
      i.addEventListener('change', function () { st[k] = U.clamp(Math.round(+i.value) || a, a, b); i.value = st[k]; save(); if (after) after(); });
      return h('label', { class: 'field' }, h('span', { text: label + (unit ? ' (' + unit + ')' : '') }), i);
    }
    var nm = h('input', { type: 'text', value: st.name || '', dir: 'auto', maxlength: 24, 'aria-label': 'اسم المنظومة' });
    nm.addEventListener('change', function () { st.name = nm.value.trim() || 'دفتري'; nm.value = st.name; save(); OS.paintBrand(); document.title = st.name; });
    root.append(card('الاسم', h('div', { class: 'fgrid' }, h('label', { class: 'field' }, h('span', { text: 'اسم منظومتك' }), nm), h('p', { class: 'muted', text: 'يظهر في الشريط الجانبي وعنوان التبويب والتنبيهات. غيّره متى شئت.' }))));
    root.append(profileCard());
    if (OS.sync) root.append(OS.sync.card());
    root.append(card('الأهداف', h('div', null, h('p', { class: 'muted', text: 'تُقاس بها شرائط التقدم في اليوم والمهارات والمراجعة الأسبوعية.' }),
      h('div', { class: 'fgrid' }, num('هدف التعلّم اليومي', 'dailyGoal', 10, 1440, 'دقيقة'), num('هدف التعلّم الأسبوعي', 'weeklyGoal', 30, 10080, 'دقيقة')))));
    /* measuring rules: everything the automatic evaluation compares against is yours to set */
    (function () {
      var I = OS.ins, K = I.cfg();
      var rd = h('div', { class: 'chk' });
      U.weekOrder().forEach(function (dw) {
        var on = (st.restDays || []).indexOf(dw) >= 0, cb = h('input', { type: 'checkbox', checked: on, 'aria-label': 'يوم راحة ' + U.DAYS[dw] });
        cb.checked = on;
        cb.addEventListener('change', function () { var s = new Set(st.restDays || []); if (cb.checked) s.add(dw); else s.delete(dw); st.restDays = Array.from(s); save(); });
        rd.append(h('label', null, cb, h('span', { text: U.DAYS[dw] })));
      });
      var wg = h('div', { class: 'fgrid' });
      Object.keys(I.W).forEach(function (k) {
        var i = h('input', { type: 'number', min: 0, max: 100, value: K.weights[k], dir: 'ltr', 'aria-label': 'وزن ' + I.NAMES[k] });
        i.addEventListener('change', function () { st.weights = st.weights || {}; st.weights[k] = U.clamp(Math.round(+i.value) || 0, 0, 100); i.value = st.weights[k]; save(); });
        wg.append(h('label', { class: 'field' }, h('span', { text: I.NAMES[k] }), i));
      });
      root.append(card('معايير التقييم', h('div', null,
        h('p', { class: 'muted', text: 'هذه هي القواعد التي يقيس بها النظام يومك وأسبوعك وشهرك ومجالاتك. حدّدها أنت مرة واحدة، ثم يحسب كل شيء من بياناتك الفعلية دون أن تقيّم نفسك.' }),
        h('div', { class: 'fgrid' }, num('أيام التعلّم المستهدفة في الأسبوع', 'studyDays', 1, 7, 'يوم'), num('أقل مدة لجلسة تركيز عميق', 'minSession', 5, 180, 'دقيقة'), num('نافذة قياس عجلة الحياة', 'wheelDays', 7, 365, 'يوم')),
        h('h3', { class: 'gh', text: 'أيام الراحة (لا تُحسب التعلّم فيها نقصاً)' }), rd,
        h('h3', { class: 'gh', text: 'وزن كل بند في الدرجة النهائية (صفر = لا يُحسب)' }), wg,
        h('div', { class: 'vact' }, btn('أعد الأوزان الافتراضية', function () { delete st.weights; save(); rerender(); }))))); 
    })();
    root.append(card('المؤقت', h('div', null, h('p', { class: 'muted', text: 'مدة التركيز والاستراحات والتشغيل التلقائي والصوت كلها قابلة للضبط من صفحة المؤقت مباشرة (فيها أيضاً زر +5 / −5 لتغيير الجلسة الحالية فقط، ومؤقت حر يعدّ الوقت تصاعدياً).' }), btn('فتح صفحة المؤقت', function () { OS.go('pomodoro'); }))));

    /* look */
    var sw = h('div', { class: 'swatches', role: 'radiogroup', 'aria-label': 'لون المنظومة' });
    function swatch(label, key, col) {
      var on = String(st.accent) === String(key);
      return h('button', { class: 'sw' + (on ? ' on' : ''), type: 'button', role: 'radio', 'aria-checked': String(on), title: label, style: { '--sw': col }, onclick: function () { st.accent = key; save(); OS.applyTheme(); rerender(); } }, h('span', { text: label }));
    }
    sw.append(swatch('الافتراضي', '', 'var(--teal)'));
    U.ACCENTS.forEach(function (a, i) { sw.append(swatch(a[0], String(i), a[1])); });
    var custom = h('input', { type: 'color', value: /^#/.test(st.accent) ? st.accent : '#0F766E', 'aria-label': 'لون مخصص' });
    custom.addEventListener('input', function () { st.accent = custom.value; save(); OS.applyTheme(); });
    custom.addEventListener('change', function () { rerender(); });
    var theme = h('select'); [['dark', 'داكن'], ['light', 'فاتح']].forEach(function (o) { theme.append(h('option', { value: o[0], text: o[1] })); }); theme.value = document.documentElement.dataset.theme;
    theme.addEventListener('change', function () { document.documentElement.dataset.theme = theme.value; try { localStorage.setItem('theme', theme.value); } catch (e) { /* ignore */ } OS.applyTheme(); rerender(); });
    root.append(card('المظهر', h('div', null, h('div', { class: 'field' }, h('span', { text: 'اللون الأساسي' }), sw), h('div', { class: 'fgrid', style: { marginTop: '12px' } }, h('label', { class: 'field' }, h('span', { text: 'أو اختر لوناً بنفسك' }), custom), h('label', { class: 'field' }, h('span', { text: 'السمة' }), theme)))));

    /* calendar */
    var wsSel = h('select'); [[6, 'السبت'], [0, 'الأحد'], [1, 'الاثنين']].forEach(function (o) { wsSel.append(h('option', { value: o[0], text: o[1] })); }); wsSel.value = st.weekStart;
    wsSel.addEventListener('change', function () { st.weekStart = +wsSel.value; save(); rerender(); });
    root.append(card('التقويم', h('div', { class: 'fgrid' }, h('label', { class: 'field' }, h('span', { text: 'أول يوم في الأسبوع' }), wsSel), h('p', { class: 'muted', text: 'يغيّر التقويم والمراجعة الأسبوعية وحساب رقم الأسبوع.' }))));

    /* project columns */
    var colBox = h('div');
    function drawCols() {
      colBox.textContent = '';
      var c = st.columns;
      c.forEach(function (col, i) {
        var inp = h('input', { type: 'text', value: col[1], dir: 'auto', 'aria-label': 'اسم العمود' });
        inp.addEventListener('change', function () { if (inp.value.trim()) { col[1] = inp.value.trim(); save(); } });
        var last = i === c.length - 1;
        colBox.append(h('div', { class: 'arow col' }, h('span', { class: 'muted', text: last ? 'منجز' : String(i + 1) }), inp,
          last ? h('span') : h('button', { class: 'mini', type: 'button', 'aria-label': 'حذف العمود', onclick: function () {
            U.confirmBox('حذف العمود "' + col[1] + '"؟ تنتقل مهامه إلى العمود الأول.', function () { S().tasks.forEach(function (t) { if (t.status === col[0]) t.status = c[0][0] === col[0] ? c[1][0] : c[0][0]; }); c.splice(i, 1); save(); drawCols(); });
          } }, '✕')));
      });
      colBox.append(inlineAdd('اسم عمود جديد، مثلاً: مراجعة', function (v) { c.splice(c.length - 1, 0, [U.uid(), v]); save(); drawCols(); }));
    }
    drawCols();
    root.append(card('أعمدة لوحة المشاريع', h('div', null, h('p', { class: 'muted', text: 'رتّب مراحل عملك كما تريد. العمود الأخير هو "منجز" ولا يُحذف.' }), colBox)));

    var last = st.lastBackup ? new Date(st.lastBackup).toLocaleDateString('en-GB') : 'لم تُنشأ نسخة بعد';
    /* import: size limit, validation, preview with counts, then replace or merge. U.reset stores a safety copy first. */
    var IMP_MAX = 5 * 1024 * 1024, IMP_ROWS = [['المهام', 'tasks'], ['المجالات', 'areas'], ['الجلسات', 'sessions'], ['العادات', 'habits'], ['الأهداف', 'goals'], ['الملاحظات', 'notes']];
    function importFlow(f) {
      if (f.size > IMP_MAX) { U.toast('الملف أكبر من 5MB، فلا يبدو نسخة من هذا التطبيق.'); return; }
      var r = new FileReader();
      r.onerror = function () { U.toast('تعذّرت قراءة الملف.'); };
      r.onload = function () {
        var raw; try { raw = JSON.parse(r.result); } catch (e) { U.toast('الملف ليس JSON صالحاً أو أنه تالف. لم يتغيّر شيء.'); return; }
        var core = ['tasks', 'areas', 'sessions', 'habits'].filter(function (k) { return raw && Array.isArray(raw[k]); }).length, rep = {}, inc = core >= 2 ? U.validate(raw, rep) : null;
        if (!inc) { U.toast('هذا الملف لا يبدو نسخة من التطبيق. لم يتغيّر شيء.'); return; }
        var cur = S(), mg = U.mergeData(cur, inc), has = U.hasUserData(cur), mode = has ? 'merge' : 'replace';
        var tbl = h('table', { class: 'imp-tbl' }, h('thead', null, h('tr', null, h('th', { text: 'العنصر' }), h('th', { text: 'في الملف' }), h('th', { text: 'عندك الآن' }), h('th', { text: 'يُضاف عند الدمج' }))));
        var tb = h('tbody'); IMP_ROWS.forEach(function (x) { tb.append(h('tr', null, h('td', { text: x[0] }), h('td', { text: String(inc[x[1]].length) }), h('td', { text: String(cur[x[1]].length) }), h('td', { text: String(mg.added[x[1]] || 0) }))); }); tbl.append(tb);
        var body = h('div'), go = h('button', { class: 'btn primary', type: 'button' });
        function radio(v, label, note) { var i = h('input', { type: 'radio', name: 'imp-mode', value: v }); i.checked = v === mode; i.addEventListener('change', function () { mode = v; paint(); }); return h('label', { class: 'org-chk' }, i, h('span', null, h('b', { text: label }), h('small', { class: 'muted', text: ' ' + note }))); }
        function paint() { go.textContent = mode === 'merge' ? 'ادمج' : 'استبدل كل شيء'; go.classList.toggle('danger', mode !== 'merge'); }
        body.append(h('p', { class: 'muted', text: f.name + ' · ' + Math.round(f.size / 1024) + ' KB · إصدار البنية ' + (raw.v || 1) + (rep.newer ? ' (أحدث من هذه الصفحة؛ قد تُتجاهل بعض حقوله)' : '') }), tbl);
        if (rep.fixed || rep.dropped) body.append(h('p', { class: 'muted', text: 'أُصلح ' + rep.fixed + ' حقل وتُجوهل ' + rep.dropped + ' عنصر غير صالح في الملف.' }));
        body.append(radio('merge', 'دمج', 'يضيف ما ليس عندك فقط، ولا يغيّر شيئاً موجوداً.'), radio('replace', 'استبدال كامل', 'يحل محل كل بياناتك الحالية.'),
          h('p', { class: 'muted', text: 'قبل التنفيذ تُحفظ نسخة أمان من بياناتك الحالية، وتجدها في الإعدادات ← نسخ الأمان.' }));
        var dlg = U.modal('معاينة الاستيراد', body, [], { wide: true, noFocus: true });
        go.addEventListener('click', function () {
          var d = mode === 'merge' ? mg.data : inc; d.pomo = cur.pomo; d.updated = Date.now();
          dlg.close(); U.reset(d); U.toast(mode === 'merge' ? 'تم الدمج.' : 'تم الاستبدال.'); setTimeout(function () { location.reload(); }, 400);
        });
        body.append(h('div', { class: 'dlg-foot' }, h('button', { class: 'btn', type: 'button', onclick: function () { dlg.close(); } }, 'إلغاء'), go)); paint();
      };
      r.readAsText(f);
    }
    var file = h('input', { type: 'file', accept: 'application/json,.json', hidden: true });
    file.addEventListener('change', function () { var f = file.files[0]; file.value = ''; if (f) importFlow(f); });
    root.append(card('النسخ الاحتياطي', h('div', null,
      h('p', { text: 'كل شيء هنا يُخزَّن في متصفح هذا الجهاز فقط (localStorage)، ولا يُرفع إلى GitHub ولا إلى أي خادم. هذا يعني أن بياناتك خاصة، وأنها لا تظهر على جهاز آخر، وتضيع إن مسحتَ بيانات المتصفح. لذلك صدّر نسخة بين وقت وآخر.' }),
      h('p', { class: 'muted', text: 'آخر نسخة احتياطية: ' + last }),
      h('div', { class: 'row' }, btn('تصدير نسخة (JSON)', function () {
        var blob = new Blob([JSON.stringify(S(), null, 2)], { type: 'application/json' }), a = h('a', { href: URL.createObjectURL(blob), download: 'life-os-' + U.today() + '.json' });
        document.body.append(a); a.click(); a.remove(); st.lastBackup = Date.now(); save(); U.toast('نُزّلت النسخة.'); rerender();
      }, 'primary'), btn('استيراد نسخة', function () { file.click(); }), btn('تصدير سجل التعلّم (CSV)', function () {
        var rows = [['التاريخ', 'المهارة', 'الدقائق', 'ملاحظة', 'المصدر']].concat(S().sessions.slice().sort(function (a, b) { return a.date.localeCompare(b.date); }).map(function (x) { var sk = U.byId(S().skills, x.skillId); return [x.date, sk ? sk.name : '', x.minutes, x.note || '', x.src || '']; }));
        var csv = '\ufeff' + rows.map(function (r) { return r.map(function (c) { return '"' + String(c).replace(/"/g, '""') + '"'; }).join(','); }).join('\r\n');
        var a = h('a', { href: URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })), download: 'study-log-' + U.today() + '.csv' });
        document.body.append(a); a.click(); a.remove();
      }), file))));
    var qBox = h('div');
    function drawQ() {
      qBox.textContent = '';
      (S().quotes || []).forEach(function (q, i) {
        var inp = h('input', { type: 'text', value: q, dir: 'auto', 'aria-label': 'عبارة' });
        inp.addEventListener('change', function () { if (inp.value.trim()) { S().quotes[i] = inp.value.trim(); save(); } });
        qBox.append(h('div', { class: 'arow col' }, h('span', { class: 'muted', text: String(i + 1) }), inp, h('button', { class: 'mini', type: 'button', 'aria-label': 'حذف', onclick: function () { S().quotes.splice(i, 1); save(); drawQ(); } }, '✕')));
      });
      qBox.append(inlineAdd('أضف عبارة تحفّزك أو جملة تؤمن بها', function (t) { (S().quotes = S().quotes || []).push(t); save(); drawQ(); }));
    }
    drawQ();
    root.append(card('عبارات اليوم', h('div', null, h('p', { class: 'muted', text: 'تظهر واحدة منها كل يوم في صفحة اليوم. اكتب ما يشبهك.' }), qBox)));
    root.append(card('غايتي وقيمي', h('div', null, h('p', { class: 'muted', text: 'تظهر في صفحة اليوم لتذكّرك بالسبب.' }), btn('تعديل الغاية والقيم', editPurpose))));
    var snaps = U.snapList(), sb = h('div', { class: 'slog' });
    if (!snaps.length) sb.append(h('p', { class: 'muted', text: 'ستُنشأ أول نسخة تلقائية عندما تتوفر بيانات.' }));
    snaps.forEach(function (sn) { sb.append(h('div', { class: 'logrow snap' }, h('span', { class: 'ld', text: U.nice(sn.date) }), h('span', { class: 'lm', text: sn.kb + ' KB' }), h('span'), h('span'), h('button', { class: 'mini', type: 'button', onclick: function () { U.confirmBox('استعادة نسخة ' + U.nice(sn.date) + '؟ تُحفظ حالتك الحالية احتياطاً قبل الاستعادة.', function () { if (U.snapRestore(sn.key)) location.reload(); }); } }, 'استعادة'))); });
    root.append(card('نسخ تلقائية (آخر 3 أيام)', h('div', null, h('p', { class: 'muted', text: 'تُحفظ نسخة كل يوم داخل المتصفح نفسه، فتستطيع الرجوع إن حذفتَ شيئاً بالخطأ. هذه ليست بديلاً عن التصدير إلى ملف.' }), sb)));
    (function () {
      var pre = U.safety.pre(), cor = U.safety.corrupt(), box = h('div');
      var inf = U.storageInfo(), pct = Math.min(100, inf.total / inf.limit * 100), kb = function (n) { return Math.round(n / 1024) + ' KB'; };
      box.append(h('p', { class: 'muted', text: 'مساحة التخزين المستخدمة في هذا المتصفح (تقريبية): ' + kb(inf.total) + ' من نحو 5 MB.' }),
        h('div', { class: 'bar', role: 'img', 'aria-label': 'نسبة التخزين المستخدم ' + pct.toFixed(0) + '%' }, h('i', { style: { width: Math.max(2, pct).toFixed(1) + '%' } })),
        h('p', { class: 'muted fine', text: 'بياناتك ' + kb(inf.data) + ' · لقطات يومية ' + kb(inf.snaps) + ' · نسخ أمان ' + kb(inf.safety) + ' · أخرى ' + kb(inf.other) + '. ' + (inf.persisted === true ? 'التخزين محميّ من الحذف التلقائي.' : inf.persisted === false ? 'المتصفح لم يضمن حماية التخزين من الحذف التلقائي عند ضيق المساحة، فاحتفظ بنسخة احتياطية.' : '') }));
      if (inf.full || pct > 70) box.append(h('p', { class: 'amsg bad', text: inf.full ? 'التخزين ممتلئ ولا تُحفظ تعديلاتك. صدّر نسخة ثم نظّف.' : 'اقتربت من حد التخزين. صدّر نسخة احتياطية ونظّف اللقطات.' }));
      if (inf.snaps) box.append(h('div', { class: 'row' }, btn('احذف اللقطات اليومية (' + kb(inf.snaps) + ')', function () { U.confirmBox('تُحذف اللقطات اليومية فقط، وتبقى بياناتك كما هي. متابعة؟', function () { U.snapClear(); rerender(); }); })));
      if (pre) box.append(h('div', { class: 'row' }, h('span', { text: 'نسخة ما قبل آخر استبدال: ' + pre.tasks.length + ' مهمة، ' + pre.sessions.length + ' جلسة، ' + pre.habits.length + ' عادة.' }),
        btn('استعادتها', function () { U.confirmBox('تحل هذه النسخة محل بياناتك الحالية (وتُحفظ الحالية كنسخة أمان). متابعة؟', function () { U.reset(pre); location.reload(); }); }),
        btn('حذفها', function () { U.safety.clear('pre'); rerender(); })));
      if (cor) box.append(h('div', { class: 'row' }, h('span', { text: 'نص أصلي لبيانات كانت تالفة أو أُصلحت عند التحميل (' + Math.round(cor.length / 1024) + ' KB).' }),
        btn('تنزيله', function () { U.download('life-os-corrupt-' + U.today() + '.txt', cor, 'text/plain'); }),
        btn('حذفه', function () { U.confirmBox('حذف هذا النص الأصلي نهائياً؟', function () { U.safety.clear('corrupt'); rerender(); }); })));
      root.append(card('نسخ الأمان والتخزين', box));
    })();
    root.append(card('المجالات', h('div', null, h('p', { class: 'muted', text: 'المجالات تربط المهام والمهارات والعجلة معاً.' }), btn('إدارة المجالات', manageAreas))));
    root.append(card('اختصارات', h('ul', { class: 'keys' }, h('li', null, h('kbd', { text: 'N' }), ' أو ', h('kbd', { text: 'Ctrl+K' }), ' إضافة سريعة'), h('li', null, h('kbd', { text: '/' }), ' بحث'), h('li', null, h('kbd', { text: 'Enter' }), ' حفظ أي حقل إضافة سريع'))));
    root.append(card('منطقة الخطر', h('div', null, h('p', { class: 'muted', text: 'مسح كل البيانات والبدء من جديد.' }), btn('مسح كل شيء', function () { U.confirmBox('سيُحذف كل شيء. تبقى نسخة أمان واحدة في المتصفح (الإعدادات ← نسخ الأمان) حتى تُستبدل. هل صدّرت نسخة؟', function () { U.reset(U.seed()); location.reload(); }); }, 'danger'))));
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
    function f(ts) { if (!t0) t0 = ts; var k = Math.min(1, (ts - t0) / dur), e = 1 - Math.pow(1 - k, 3); el.textContent = (to * e).toFixed(dec) + suf; if (k < 1) requestAnimationFrame(f); else el.textContent = m[1] + suf; }
    el.textContent = '0' + suf; requestAnimationFrame(f);
  }
  var lastView = '';
  OS.on('rendered', function () {
    var v = location.hash;
    var tb = document.getElementById('avbtn'), th = document.getElementById('theme');
    if (th) { var nb = h('button', { id: 'avbtn', class: 'avbtn', type: 'button', 'aria-label': 'ملفي الشخصي', title: 'ملفي الشخصي', onclick: function () { OS.go('settings'); } }, OS.avatar(34)); if (tb) tb.replaceWith(nb); else th.after(nb); }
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
  var MAP = { t: ['today', 'اليوم'], c: ['calendar', 'التقويم'], k: ['tasks', 'المهام'], p: ['projects', 'المشاريع'], h: ['habits', 'العادات'], s: ['skills', 'المهارات والتعلّم'], m: ['pomodoro', 'بومودورو'], w: ['wheel', 'عجلة الحياة'], a: ['analysis', 'التحليل والأداء'], r: ['review', 'المراجعة الأسبوعية'], i: ['stats', 'الإحصاءات'], o: ['settings', 'الإعدادات'] };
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
      var l = h('div', { class: 'keys' }, h('p', { class: 'muted', text: 'اضغط g ثم حرفاً للانتقال. المفاتيح بحسب موضعها على لوحة المفاتيح فتعمل مع التخطيط العربي أيضاً:' }));
      Object.keys(MAP).forEach(function (x) { l.append(h('div', { class: 'krow' }, h('kbd', { text: 'g ' + x }), h('span', { text: MAP[x][1] }))); });
      l.append(h('div', { class: 'krow' }, h('kbd', { text: 'n' }), h('span', { text: 'مهمة جديدة' })), h('div', { class: 'krow' }, h('kbd', { text: '/' }), h('span', { text: 'بحث' })), h('div', { class: 'krow' }, h('kbd', { text: 'Ctrl K' }), h('span', { text: 'إضافة سريعة' })));
      U.modal('اختصارات لوحة المفاتيح', l, []);
    }
  });
})();
