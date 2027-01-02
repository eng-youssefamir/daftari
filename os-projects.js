/* os-projects.js: the project studio. Every project is a small command centre:
   overview (health, forecast, next action), work (stages, tasks, steps), notebook, updates, resources. */
(function () {
  'use strict';
  var OS = window.OS, U = OS.u, h = U.h, doc = document;
  var LENSES = ['overview', 'work', 'notes', 'updates', 'links'];
  var STATUS = ['active', 'paused', 'done'];
  var TONES = [['good', '🟢'], ['risk', '🟡'], ['block', '🔴']];
  var NOTE_COLORS = ['', '#5B8DEF', '#E36A8A', '#2DB88A', '#F2A93B', '#8E7CC3'];
  var lens = {}, openTasks = {}, filter = 'all', search = '', focusId = null, noteOpen = {};

  function S() { return OS.S; }
  function save() { OS.save(); }
  function again() { OS.render(); }
  function N(n) { return OS.i18n.num(n); }
  function colorOf(p) { return p.color || 'var(--accent)'; }
  function dayDiff(a, b) { return Math.round((U.parse(a) - U.parse(b)) / 864e5); }
  function isoOf(ms) { var d = new Date(ms); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function tasksOf(p) { return S().tasks.filter(function (t) { return t.projectId === p.id; }); }
  function kids(p, t) { return tasksOf(p).filter(function (k) { return k.parentId === t.id; }); }
  function topLevel(p) { var all = tasksOf(p), ids = {}; all.forEach(function (t) { ids[t.id] = 1; }); return all.filter(function (t) { return !t.parentId || !ids[t.parentId]; }); }
  function phases(p) { return p.items.filter(function (i) { return i.type === 'phase'; }); }
  function phaseIds(p) { var o = {}; phases(p).forEach(function (i) { o[i.id] = 1; }); return o; }
  function inPhase(p, ph, list) { var ok = phaseIds(p); return (list || topLevel(p)).filter(function (t) { return ph ? t.phaseId === ph.id : (!t.phaseId || !ok[t.phaseId]); }); }
  function stats(list) { var d = list.filter(function (t) { return t.status === 'done'; }).length; return { n: list.length, d: d, pct: list.length ? Math.round(d / list.length * 100) : 0 }; }
  function pstats(p) { return stats(tasksOf(p)); }
  function insertAfter(t, nt) { var a = S().tasks; a.splice(a.indexOf(nt), 1); a.splice(a.indexOf(t) + 1, 0, nt); }
  function makeTask(p, o, after) {
    var t = U.addTask(Object.assign({ areaId: p.areaId, projectId: p.id }, o)); if (!t) return null;
    if (after) { insertAfter(after, t); save(); }
    return t;
  }
  function autosize(el) { el.style.height = 'auto'; el.style.height = Math.max(el.scrollHeight, 30) + 'px'; }
  function auto(el) { el.addEventListener('input', function () { autosize(el); }); setTimeout(function () { autosize(el); }, 0); return el; }
  function ensure(p) {
    if (!Array.isArray(p.items)) p.items = []; if (!Array.isArray(p.notes)) p.notes = []; if (!Array.isArray(p.log)) p.log = []; if (!Array.isArray(p.links)) p.links = [];
    if (p.items.some(function (i) { return i.type !== 'phase'; })) {
      p.items.forEach(function (i) { if (i.type !== 'phase' && (i.text || '').trim()) p.notes.push({ id: U.uid(), title: i.type === 'h' ? i.text : '', text: i.type === 'h' ? '' : i.text, at: Date.now(), pin: false, color: '' }); });
      p.items = p.items.filter(function (i) { return i.type === 'phase'; }); save();
    }
    if (!p.at) { var c = tasksOf(p).map(function (t) { return t.created || 0; }).filter(Boolean); p.at = c.length ? Math.min.apply(null, c) : Date.now(); }
    return p;
  }
  function plain(ph, onAdd, cls, onKey) {
    var inp = h('input', { type: 'text', dir: 'auto', placeholder: ph, 'aria-label': ph, class: 'pp-add-in' });
    function go() { var v = inp.value.trim(); if (!v) return; inp.value = ''; onAdd(v); }
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); go(); } });
    return h('div', { class: 'pp-add ' + (cls || '') }, h('span', { class: 'pp-plus', 'aria-hidden': 'true', text: '+' }), inp);
  }
  function quick(ph, onAdd, cls) {
    var wrap = h('div', { class: 'pp-qa ' + (cls || '') }), chipsEl = h('div', { class: 'foc-chips' });
    var inp = h('input', { type: 'text', dir: 'auto', placeholder: ph, 'aria-label': ph, class: 'pp-add-in' });
    function go() { var v = inp.value.trim(); if (!v) return; var q = OS.parseQuick(v); inp.value = ''; chipsEl.textContent = ''; onAdd(q.title || v, q); }
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); go(); } });
    OS.quickHint(inp, chipsEl);
    wrap.append(h('div', { class: 'pp-add' }, h('span', { class: 'pp-plus', 'aria-hidden': 'true', text: '+' }), inp), chipsEl);
    return wrap;
  }
  function ctl(list, i, onDel) {
    function mv(d) { var j = i + d; if (j < 0 || j >= list.length) return; var x = list.splice(i, 1)[0]; list.splice(j, 0, x); save(); again(); }
    return h('span', { class: 'pp-ctl' },
      h('button', { type: 'button', class: 'mini', 'aria-label': _t('pp.up'), onclick: function () { mv(-1); } }, '↑'),
      h('button', { type: 'button', class: 'mini', 'aria-label': _t('pp.down'), onclick: function () { mv(1); } }, '↓'),
      h('button', { type: 'button', class: 'mini', 'aria-label': _t('pp.del'), onclick: onDel }, '✕'));
  }

  /* ---------- health and forecast ---------- */
  function velocity(p) {
    var from = Date.now() - 14 * 864e5, n = tasksOf(p).filter(function (t) { return t.status === 'done' && t.doneAt >= from; }).length;
    return n / 2;
  }
  function health(p) {
    var st = pstats(p), td = U.today(), left = p.due ? dayDiff(p.due, td) : null, v = velocity(p), rem = st.n - st.d, fin = null;
    if (p.status === 'done' || (st.n && st.d === st.n)) return { k: 'done', st: st, left: left, v: v, fin: null };
    if (v > 0 && rem > 0) fin = U.addDays(td, Math.ceil(rem / v * 7));
    if (left != null && left < 0) return { k: 'late', st: st, left: left, v: v, fin: fin };
    var k = 'good';
    if (p.status === 'paused') k = 'paused';
    else if (left != null && st.n) {
      var total = Math.max(1, Math.round((U.parse(p.due) - p.at) / 864e5)), spent = Math.min(1, Math.max(0, (Date.now() - p.at) / 864e5 / total));
      if (st.pct < spent * 100 - 20 || (fin && fin > p.due)) k = 'risk';
    }
    return { k: k, st: st, left: left, v: v, fin: fin };
  }
  function nextTask(p) {
    var nx = U.nextOf(p.id); if (nx) return nx;
    var open = tasksOf(p).filter(function (t) { return t.status !== 'done'; });
    open.sort(function (a, b) { return ((a.date || '9999') < (b.date || '9999') ? -1 : (a.date || '9999') > (b.date || '9999') ? 1 : 0) || (b.prio || 0) - (a.prio || 0); });
    return open[0] || null;
  }
  function activity(p, days) {
    var out = [], td = U.today(), cnt = {};
    tasksOf(p).forEach(function (t) { if (t.status === 'done' && t.doneAt) { var k = isoOf(t.doneAt); cnt[k] = (cnt[k] || 0) + 1; } });
    for (var i = days - 1; i >= 0; i--) { var d = U.addDays(td, -i); out.push([d, cnt[d] || 0]); }
    return out;
  }

  /* ---------- hero ---------- */
  function iconBtn(p) {
    var b = h('button', { type: 'button', class: 'pp-icon', 'aria-label': _t('pp.icon'), onclick: function () { OS.emojiPicker(function (e) { p.icon = e; save(); again(); }, { clearable: true }); } }, p.icon || (p.name || '?').trim().charAt(0).toUpperCase());
    if (!p.icon) b.classList.add('letter');
    return b;
  }
  function hero(p) {
    var hl = health(p);
    var title = h('input', { type: 'text', class: 'pp-title', dir: 'auto', value: p.name, placeholder: _t('pp.titlePh'), 'aria-label': _t('pp.titlePh') });
    title.addEventListener('change', function () { var v = title.value.trim(); if (v) { p.name = v; save(); } else title.value = p.name; });
    var desc = auto(h('textarea', { class: 'pp-desc', dir: 'auto', rows: 1, placeholder: _t('pp.descPh'), 'aria-label': _t('pp.descPh') }, p.desc || ''));
    desc.addEventListener('change', function () { p.desc = desc.value; save(); });
    var due = hl.left == null ? _t('pp.noDue') : hl.left < 0 ? _t('pp.late', { n: N(-hl.left) }) : hl.left === 0 ? _t('pp.today') : _t('pp.left', { n: N(hl.left) });
    var ring = (function () { var r = 30, c = 2 * Math.PI * r; return U.svg('svg', { viewBox: '0 0 76 76', class: 'pp-ring', 'aria-hidden': 'true' }, U.svg('circle', { cx: 38, cy: 38, r: r, class: 'pp-rb' }), U.svg('circle', { cx: 38, cy: 38, r: r, class: 'pp-rf', 'stroke-dasharray': c.toFixed(1), 'stroke-dashoffset': (c * (1 - hl.st.pct / 100)).toFixed(1) })); })();
    var stat = h('div', { class: 'pp-stats' },
      h('div', { class: 'pp-ringw' }, ring, h('b', { text: N(hl.st.pct) + '%' })),
      h('div', { class: 'pp-sx' }, h('span', { class: 'pp-health h-' + hl.k, text: _t('pp.h.' + hl.k) }), h('small', { class: 'muted', text: _t('pp.steps', { d: N(hl.st.d), n: N(hl.st.n) }) }), h('small', { class: 'muted', text: due })));
    var tabs = h('div', { class: 'pp-tabs', role: 'tablist' });
    var cur = lens[p.id] || 'overview';
    LENSES.forEach(function (k) {
      var c = k === 'notes' ? p.notes.length : k === 'links' ? p.links.length : 0;
      tabs.append(h('button', { type: 'button', role: 'tab', class: 'pp-tab' + (cur === k ? ' on' : ''), 'aria-selected': String(cur === k), onclick: function () { lens[p.id] = k; again(); } }, _t('pp.l.' + k), c ? h('i', { class: 'pp-n', text: N(c) }) : null));
    });
    return h('div', { class: 'pp-hero' }, h('div', { class: 'pp-hr1' }, iconBtn(p), h('div', { class: 'pp-ht' }, title, desc), stat), tabs);
  }
  function settingsCard(p) {
    var sSel = h('select', { class: 'pp-chip st-' + p.status, 'aria-label': _t('pp.status') }); STATUS.forEach(function (k) { sSel.append(h('option', { value: k, text: _t('pp.st.' + k) })); }); sSel.value = p.status;
    sSel.addEventListener('change', function () { p.status = sSel.value; save(); again(); });
    var due = U.datePick(p.due || '', _t('pp.due'), function (v) { p.due = v; save(); again(); });
    var rem = h('select', { class: 'pp-chip', 'aria-label': _t('rm.field') }); U.remindOptions().forEach(function (o) { rem.append(h('option', { value: o[0], text: '🔔 ' + o[1] })); }); rem.value = String(p.remind == null ? -1 : p.remind);
    rem.addEventListener('change', function () { p.remind = +rem.value; save(); });
    var area = h('select', { class: 'pp-chip', 'aria-label': _t('v.0131') }); U.areaOptions().forEach(function (o) { area.append(h('option', { value: o[0], text: o[1] })); }); area.value = p.areaId || '';
    area.addEventListener('change', function () { p.areaId = area.value; tasksOf(p).forEach(function (t) { t.areaId = p.areaId; }); save(); });
    var cols = h('span', { class: 'pp-cols', role: 'group', 'aria-label': _t('v.0132') }); U.AREA_COLORS.forEach(function (c) { cols.append(h('button', { type: 'button', class: 'pp-col' + (p.color === c ? ' on' : ''), style: { background: c }, 'aria-label': c, onclick: function () { p.color = c; save(); again(); } })); });
    var del = h('button', { type: 'button', class: 'btn danger', onclick: function () { U.confirmBox(_t('pp.delProj'), function () { S().tasks = S().tasks.filter(function (t) { return t.projectId !== p.id; }); S().projects.splice(S().projects.indexOf(p), 1); save(); OS.go('projects'); }); } }, _t('pp.delete'));
    var sf = h('select', { class: 'pp-chip', 'aria-label': _t('pp.surface') }); ['next', 'all', 'none'].forEach(function (k) { sf.append(h('option', { value: k, text: _t('pp.sf.' + k) })); }); sf.value = p.surface || 'next';
    sf.addEventListener('change', function () { p.surface = sf.value; save(); again(); });
    var pth = h('input', { type: 'checkbox', 'aria-label': _t('pp.path') }); pth.checked = !!p.path;
    pth.addEventListener('change', function () { p.path = pth.checked; save(); again(); });
    var sfBox = h('div', { class: 'pp-sf' }, h('label', { class: 'pp-sfl' }, h('span', { text: _t('pp.surface') }), sf), h('small', { class: 'muted', text: _t('pp.sf.hint') }),
      h('label', { class: 'pp-sfl chk' }, pth, h('span', { text: _t('pp.path') })), h('small', { class: 'muted', text: _t('pp.path.hint') }));
    return h('details', { class: 'pp-set card' }, h('summary', { text: _t('pp.customize') }), h('div', { class: 'pp-meta' }, sSel, due, rem, area), sfBox, cols, del);
  }

  /* ---------- tasks ---------- */
  function chips(t) {
    var c = [];
    if (t.date) c.push(h('span', { class: 'tag' + (t.status !== 'done' && t.date < U.today() ? ' hot' : ''), text: U.nice(t.date) + (t.time ? ' ' + t.time : '') }));
    if (t.remind !== -2 && t.time) c.push(h('span', { class: 'tag', title: _t('rm.field'), text: '🔔' + (t.remind > 0 ? ' ' + U.fmtLead(t.remind) : '') }));
    if (t.prio === 2) c.push(h('span', { class: 'tag hot', text: _t('v.0002') }));
    return c;
  }
  function matches(t) {
    var td = U.today();
    if (filter === 'open' && t.status === 'done') return false;
    if (filter === 'done' && t.status !== 'done') return false;
    if (filter === 'late' && !(t.status !== 'done' && t.date && t.date < td)) return false;
    if (search && (t.title + ' ' + (t.notes || '')).toLowerCase().indexOf(search) < 0) return false;
    return true;
  }
  function taskRow(p, t, sub) {
    var ks = sub ? [] : kids(p, t), st = stats(ks), exp = !!openTasks[t.id];
    var cb = h('button', { type: 'button', class: 'cb' + (t.status === 'done' ? ' on' : ''), 'aria-pressed': String(t.status === 'done'), 'aria-label': t.title, onclick: function () { U.toggleTask(t, U.today()); if (t.status === 'done' && OS.fx && OS.fx.burst) { try { OS.fx.burst(cb); } catch (e) { /* ignore */ } } again(); } }, t.status === 'done' ? '✓' : '');
    var inp = h('input', { type: 'text', class: 'pp-ti', dir: 'auto', value: t.title, 'aria-label': t.title });
    inp.addEventListener('change', function () { var v = inp.value.trim(); if (v) { t.title = v; save(); } else inp.value = t.title; });
    inp.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); var nt = makeTask(p, { title: _t('pp.newTask'), phaseId: t.phaseId, parentId: t.parentId }, sub ? t : (ks.length ? ks[ks.length - 1] : t)); if (nt) { focusId = nt.id; again(); } }
    });
    var row = h('div', { class: 'pp-t' + (t.status === 'done' ? ' done' : '') + (sub ? ' sub' : ''), 'data-tid': t.id }, cb, inp, h('span', { class: 'pp-chips' }, chips(t)),
      sub ? null : h('button', { type: 'button', class: 'mini pp-exp', 'aria-expanded': String(exp), title: _t('pp.details'), onclick: function () { openTasks[t.id] = !exp; again(); } }, (ks.length ? N(st.d) + '/' + N(st.n) + ' ' : '') + (exp ? '▾' : '▸')),
      sub ? null : h('button', { type: 'button', class: 'mini pp-pin-b' + (t.pin ? ' on' : ''), 'aria-pressed': String(!!t.pin), 'aria-label': _t(t.pin ? 'pp.taskUnpin' : 'pp.taskPin'), title: _t(t.pin ? 'pp.taskUnpin' : 'pp.taskPin'), onclick: function () { U.togglePin(t); again(); } }, '📌'),
      sub ? null : h('button', { type: 'button', class: 'mini', 'aria-label': _t('pp.focus'), title: _t('pp.focus'), onclick: function () { OS.pomo.focusTask(t); } }, '▶'),
      h('button', { type: 'button', class: 'mini', 'aria-label': _t('pp.edit'), title: _t('pp.edit'), onclick: function () { U.editTask(t); } }, '⋯'));
    var wrap = h('div', { class: 'pp-tw' }, row);
    if (exp && !sub) {
      var d = h('div', { class: 'pp-det' });
      ks.forEach(function (k) { d.append(taskRow(p, k, true)); });
      d.append(plain(_t('pp.addStep'), function (v) { var nt = makeTask(p, { title: v, phaseId: t.phaseId, parentId: t.id }, ks.length ? ks[ks.length - 1] : t); if (nt) { focusId = 'step:' + t.id; again(); } }));
      var notes = auto(h('textarea', { class: 'pp-notes', dir: 'auto', rows: 1, placeholder: _t('pp.notesPh'), 'aria-label': _t('pp.notesPh') }, t.notes || ''));
      notes.addEventListener('change', function () { t.notes = notes.value; save(); });
      d.append(notes);
      var phs = phases(p);
      if (phs.length) {
        var sel = h('select', { 'aria-label': _t('pp.section') }, h('option', { value: '', text: _t('pp.noSection') }));
        phs.forEach(function (ph) { sel.append(h('option', { value: ph.id, text: ph.text || _t('pp.section') })); });
        sel.value = t.phaseId && phaseIds(p)[t.phaseId] ? t.phaseId : '';
        sel.addEventListener('change', function () { t.phaseId = sel.value; ks.forEach(function (k) { k.phaseId = sel.value; }); save(); again(); });
        d.append(h('label', { class: 'pp-mv' }, h('small', { class: 'muted', text: _t('pp.moveTo') }), sel));
      }
      wrap.append(d);
    }
    return wrap;
  }
  var peek = {};
  function section(p, ph, i) {
    var all = topLevel(p), list = inPhase(p, ph, all), full = list.concat([].concat.apply([], list.map(function (t) { return kids(p, t); }))), st = stats(full);
    var shown = list.filter(function (t) { return matches(t) || kids(p, t).some(matches); });
    if (!ph && !shown.length && phases(p).length && !search && filter === 'all' && !list.length) return null;
    var name = ph ? h('input', { type: 'text', class: 'pp-sn', dir: 'auto', value: ph.text, placeholder: _t('pp.sectionPh'), 'aria-label': _t('pp.sectionPh') }) : h('b', { class: 'pp-sn', text: _t('pp.tasks') });
    if (ph) { name.addEventListener('change', function () { ph.text = name.value.trim(); save(); }); if (focusId === ph.id) { setTimeout(function () { name.focus(); }, 30); focusId = null; } }
    var cur = p.path ? U.curPhase(p) : null, locked = !!(ph && p.path && ph.id !== cur && st.n), isDoneSec = locked && st.pct >= 100;
    var isOpen = !ph || (locked ? !!peek[ph.id] : ph.open !== false);
    var head = h('div', { class: 'pp-sh' },
      ph ? h('button', { type: 'button', class: 'pp-fold', 'aria-expanded': String(isOpen), 'aria-label': _t('pp.fold'), onclick: function () { if (locked) peek[ph.id] = !isOpen; else { ph.open = !isOpen; save(); } again(); } }, isOpen ? '▾' : '▸') : null,
      locked ? h('span', { class: 'pp-lock', title: _t(isDoneSec ? 'pp.stDone' : 'pp.stLocked'), text: isDoneSec ? '✓' : '🔒' }) : (ph && p.path && ph.id === cur ? h('span', { class: 'pp-cur', text: _t('pp.stCurrent') }) : null),
      name, h('span', { class: 'pp-sc muted', text: st.n ? N(st.d) + '/' + N(st.n) : '' }), st.n ? h('span', { class: 'pp-sb' }, h('i', { style: { width: st.pct + '%' } })) : null,
      ph ? ctl(p.items, i, function () { U.confirmBox(_t('pp.delSec'), function () { tasksOf(p).forEach(function (t) { if (t.phaseId === ph.id) t.phaseId = ''; }); p.items.splice(i, 1); save(); again(); }); }) : null);
    var box = h('section', { class: 'pp-sec' + (locked ? ' locked' : '') }, head);
    if (isOpen) {
      shown.forEach(function (t) { box.append(taskRow(p, t, false)); });
      box.append(quick(_t('pp.addTask'), function (title, q) { var nt = makeTask(p, { title: title, phaseId: ph ? ph.id : '', date: q.date, time: q.time, prio: q.prio }); if (nt) { focusId = 'add:' + (ph ? ph.id : 'root'); again(); } }, 'pp-addtask'));
      if (focusId === 'add:' + (ph ? ph.id : 'root')) { setTimeout(function () { var x = box.querySelector('.pp-addtask input'); if (x) x.focus(); }, 30); focusId = null; }
    }
    return box;
  }
  function boardView(p) {
    var wrap = h('div', { class: 'board' }), c0 = S().settings.columns, C = c0 && c0.length >= 2 ? c0 : [['todo', _t('v.0118')], ['doing', _t('v.0119')], ['done', _t('v.0120')]];
    C.forEach(function (c) {
      var ts = topLevel(p).filter(function (t) { return (t.status || 'todo') === c[0] && matches(t); });
      var list = h('div', { class: 'klist', 'data-col': c[0] });
      list.addEventListener('dragover', function (e) { e.preventDefault(); list.classList.add('over'); });
      list.addEventListener('dragleave', function () { list.classList.remove('over'); });
      list.addEventListener('drop', function (e) { e.preventDefault(); list.classList.remove('over'); var t = U.byId(S().tasks, e.dataTransfer.getData('text/plain')); if (t) { t.status = c[0]; t.doneAt = c[0] === 'done' ? Date.now() : 0; save(); again(); } });
      ts.forEach(function (t) {
        var ks = kids(p, t), st = stats(ks);
        var k = h('div', { class: 'kcard', draggable: 'true' }, h('button', { class: 'kt', type: 'button', text: t.title, dir: 'auto', onclick: function () { U.editTask(t); } }),
          h('div', { class: 'kmeta' }, chips(t), ks.length ? h('span', { class: 'tag', text: N(st.d) + '/' + N(st.n) }) : null,
            h('span', { class: 'kmove' }, C.map(function (m) { return m[0] === c[0] ? null : h('button', { class: 'mini', type: 'button', title: m[1], onclick: function () { t.status = m[0]; t.doneAt = m[0] === 'done' ? Date.now() : 0; save(); again(); } }, m[1]); }))));
        k.addEventListener('dragstart', function (e) { e.dataTransfer.setData('text/plain', t.id); e.dataTransfer.effectAllowed = 'move'; });
        list.append(k);
      });
      wrap.append(h('div', { class: 'kcol' }, h('div', { class: 'kh' }, h('b', { text: c[1] }), h('span', { text: N(ts.length) })), list, plain(_t('v.0135'), function (v) { makeTask(p, { title: v, status: c[0] }); again(); })));
    });
    return wrap;
  }
  function weekView(p) {
    var td = U.today(), wk = U.addDays(td, 7), L = { late: [], week: [], later: [], none: [] };
    tasksOf(p).filter(function (t) { return t.status !== 'done' && matches(t); }).forEach(function (t) {
      if (!t.date) L.none.push(t); else if (t.date < td) L.late.push(t); else if (t.date <= wk) L.week.push(t); else L.later.push(t);
    });
    ['late', 'week', 'later', 'none'].forEach(function (k) { L[k].sort(function (a, b) { return (a.date || '9') < (b.date || '9') ? -1 : 1; }); });
    var wrap = h('div', { class: 'pp-weeks' });
    [['late', _t('pp.w.late')], ['week', _t('pp.w.week')], ['later', _t('pp.w.later')], ['none', _t('pp.w.none')]].forEach(function (x) {
      if (!L[x[0]].length) return;
      var col = h('section', { class: 'pp-sec wk-' + x[0] }, h('div', { class: 'pp-sh' }, h('b', { class: 'pp-sn', text: x[1] }), h('span', { class: 'pp-sc muted', text: N(L[x[0]].length) })));
      L[x[0]].forEach(function (t) { col.append(taskRow(p, t, !!t.parentId)); });
      wrap.append(col);
    });
    if (!wrap.children.length) wrap.append(h('p', { class: 'empty', text: _t('pp.w.empty') }));
    return wrap;
  }
  /* paste an outline: "# stage", then one task per line, indented lines are its steps */
  function outlineDialog(p) {
    var ta = h('textarea', { rows: 10, dir: 'auto', class: 'pp-outline', placeholder: _t('pp.outline.ph'), 'aria-label': _t('pp.outline') });
    U.modal(_t('pp.outline'), h('div', null, h('p', { class: 'muted', text: _t('pp.outline.help') }), ta), [{ label: _t('pp.outline.add'), cls: 'primary', fn: function () {
      var lines = ta.value.split('\n'), ph = null, last = null, n = 0;
      lines.forEach(function (raw) {
        if (!raw.trim()) return;
        var sub = /^\s+\S/.test(raw) && last, txt = raw.trim().replace(/^(?:[-*•]|\d+[.)])\s+/, '').trim();
        if (/^#+\s*/.test(raw.trim())) { var nm = raw.trim().replace(/^#+\s*/, '').slice(0, 120); if (!nm) return; ph = { id: U.uid(), type: 'phase', text: nm, open: true }; p.items.push(ph); last = null; return; }
        if (!txt) return;
        var t = makeTask(p, { title: txt.slice(0, 200), phaseId: ph ? ph.id : '', parentId: sub ? last.id : '' });
        if (t) { n++; if (!sub) last = t; }
      });
      if (!n && !ph) { U.toast(_t('pp.outline.empty')); return false; }
      if (p.items.filter(function (i) { return i.type === 'phase'; }).length > 1 && !p.path) p.path = true;
      save(); U.toast(_t('pp.outline.done', { n: N(n) })); again();
    } }], { wide: true });
  }
  function workLens(p) {
    var box = h('div', { class: 'pp-body' }), v = p.view || 'list';
    var bar = h('div', { class: 'pp-bar' });
    var seg = h('div', { class: 'seg', role: 'group' });
    [['list', _t('pp.v.list')], ['board', _t('pp.v.board')], ['week', _t('pp.v.week')]].forEach(function (x) { seg.append(h('button', { type: 'button', class: v === x[0] ? 'on' : '', 'aria-pressed': String(v === x[0]), onclick: function () { p.view = x[0]; save(); again(); } }, x[1])); });
    var fl = h('div', { class: 'seg', role: 'group' });
    [['all', _t('pp.f.all')], ['open', _t('pp.f.open')], ['late', _t('pp.f.late')], ['done', _t('pp.f.done')]].forEach(function (x) { fl.append(h('button', { type: 'button', class: filter === x[0] ? 'on' : '', 'aria-pressed': String(filter === x[0]), onclick: function () { filter = x[0]; again(); } }, x[1])); });
    var q = h('input', { type: 'search', class: 'pp-find', dir: 'auto', value: search, placeholder: _t('pp.find'), 'aria-label': _t('pp.find') });
    q.addEventListener('input', function () { search = q.value.trim().toLowerCase(); var pos = q.selectionStart; again(); setTimeout(function () { var n = doc.querySelector('.pp-find'); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) { /* ignore */ } } }, 0); });
    var imp = h('button', { type: 'button', class: 'btn', onclick: function () { outlineDialog(p); } }, '⇪ ' + _t('pp.outline'));
    bar.append(seg, fl, q, imp); box.append(bar);
    if (v === 'board') box.append(boardView(p));
    else if (v === 'week') { box.append(quick(_t('pp.addTask'), function (title, qq) { makeTask(p, { title: title, date: qq.date, time: qq.time, prio: qq.prio }); again(); }, 'pp-sec pp-topadd'), weekView(p)); }
    else {
      var root = section(p, null, -1); if (root) box.append(root);
      phases(p).forEach(function (it) { var s2 = section(p, it, p.items.indexOf(it)); if (s2) box.append(s2); });
      box.append(h('div', { class: 'pp-adds' }, h('button', { type: 'button', class: 'btn', onclick: function () { var it = { id: U.uid(), type: 'phase', text: '', open: true }; p.items.push(it); focusId = it.id; save(); again(); } }, '+ ' + _t('pp.addSection'))));
    }
    return box;
  }

  /* ---------- overview ---------- */
  function updateComposer(p) {
    var tone = '', ta = auto(h('textarea', { class: 'pp-p', dir: 'auto', rows: 2, placeholder: _t('pp.updPh'), 'aria-label': _t('pp.updPh') }));
    var tb = h('span', { class: 'pp-tones' });
    function paintT() { tb.textContent = ''; TONES.forEach(function (x) { tb.append(h('button', { type: 'button', class: 'pp-tone' + (tone === x[0] ? ' on' : ''), 'aria-pressed': String(tone === x[0]), title: _t('pp.t.' + x[0]), onclick: function () { tone = tone === x[0] ? '' : x[0]; paintT(); } }, x[1])); }); }
    paintT();
    return h('div', { class: 'pp-comp' }, ta, h('div', { class: 'pp-comp-b' }, tb, h('button', { type: 'button', class: 'btn primary', onclick: function () { var v = ta.value.trim(); if (!v) return; p.log.push({ id: U.uid(), at: Date.now(), text: v, tone: tone }); save(); again(); } }, _t('pp.post'))));
  }
  function when(ms) { return U.nice(isoOf(ms)) + ' · ' + new Date(ms).toLocaleTimeString(OS.i18n.lang, { hour: '2-digit', minute: '2-digit' }); }
  function overview(p) {
    var hl = health(p), box = h('div', { class: 'pp-grid' }), nt = nextTask(p), td = U.today();
    /* next action */
    var next = h('section', { class: 'card pp-next' }, h('h3', { text: _t('pp.next') }));
    if (nt) {
      next.append(h('div', { class: 'pp-nt', dir: 'auto', text: nt.title }), h('div', { class: 'pp-chips' }, chips(nt)),
        h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn primary', onclick: function () { OS.pomo.focusTask(nt); } }, '▶ ' + _t('pp.focus')), h('button', { type: 'button', class: 'btn', onclick: function () { U.toggleTask(nt, td); again(); } }, '✓ ' + _t('pp.markDone')), h('button', { type: 'button', class: 'btn', onclick: function () { U.editTask(nt); } }, _t('pp.edit'))));
    } else next.append(h('p', { class: 'muted', text: hl.st.n ? _t('pp.allDone') : _t('pp.noTasks') }), h('button', { type: 'button', class: 'btn primary', onclick: function () { lens[p.id] = 'work'; again(); } }, _t('pp.startPlan')));
    /* forecast */
    var fc = h('section', { class: 'card pp-fc' }, h('h3', { text: _t('pp.forecast') }));
    fc.append(h('div', { class: 'pp-health big h-' + hl.k, text: _t('pp.h.' + hl.k) }));
    var lines = [];
    lines.push(_t('pp.pace', { n: N(Math.round(hl.v * 10) / 10) }));
    if (hl.fin) lines.push(_t('pp.finish', { date: U.nice(hl.fin) }));
    else if (hl.k !== 'done' && hl.st.n) lines.push(_t('pp.noPace'));
    if (p.due) lines.push(_t('pp.dueOn', { date: U.nice(p.due) }));
    lines.forEach(function (l) { fc.append(h('p', { class: 'muted', text: l })); });
    /* activity */
    var act = activity(p, 14), mx = Math.max.apply(null, act.map(function (x) { return x[1]; }).concat([1]));
    var bars = h('div', { class: 'rg-bars pp-act', role: 'img', 'aria-label': _t('pp.activity') });
    act.forEach(function (x, i) { bars.append(h('div', { class: 'rg-b' + (x[0] === td ? ' cur' : '') }, h('i', { style: { '--h': Math.max(x[1] ? 12 : 0, x[1] / mx * 100) + '%', '--i': i }, title: U.nice(x[0]) + ': ' + x[1] }))); });
    var actC = h('section', { class: 'card' }, h('h3', { text: _t('pp.activity') }), bars, h('small', { class: 'muted', text: _t('pp.activityNote', { n: N(act.reduce(function (a, x) { return a + x[1]; }, 0)) }) }));
    /* stages */
    var stg = h('section', { class: 'card' }, h('h3', { text: _t('pp.stages') }));
    var all = topLevel(p), rows = [[null, _t('pp.tasks')]].concat(phases(p).map(function (ph) { return [ph, ph.text || _t('pp.section')]; }));
    rows.forEach(function (r) {
      var list = inPhase(p, r[0], all), full = list.concat([].concat.apply([], list.map(function (t) { return kids(p, t); }))), st = stats(full);
      if (!st.n) return;
      stg.append(h('button', { type: 'button', class: 'pp-sr', onclick: function () { lens[p.id] = 'work'; p.view = 'list'; again(); } }, h('span', { text: r[1], dir: 'auto' }), h('span', { class: 'pp-sb' }, h('i', { style: { width: st.pct + '%' } })), h('small', { class: 'muted', text: N(st.d) + '/' + N(st.n) })));
    });
    if (stg.children.length === 1) stg.append(h('p', { class: 'muted', text: _t('pp.noStages') }));
    /* coming up */
    var up = tasksOf(p).filter(function (t) { return t.status !== 'done' && t.date && t.date <= U.addDays(td, 7); }).sort(function (a, b) { return a.date < b.date ? -1 : 1; }).slice(0, 6);
    var upC = h('section', { class: 'card' }, h('h3', { text: _t('pp.upcoming') }));
    if (!up.length) upC.append(h('p', { class: 'muted', text: _t('pp.nothingSoon') }));
    up.forEach(function (t) { upC.append(h('button', { type: 'button', class: 'pp-sr', onclick: function () { U.editTask(t); } }, h('span', { text: t.title, dir: 'auto' }), h('small', { class: 'tag' + (t.date < td ? ' hot' : ''), text: U.nice(t.date) + (t.time ? ' ' + t.time : '') }))); });
    /* updates */
    var lg = p.log.slice().sort(function (a, b) { return b.at - a.at; }).slice(0, 3);
    var updC = h('section', { class: 'card pp-wide' }, h('h3', { text: _t('pp.l.updates') }), updateComposer(p));
    lg.forEach(function (x) { updC.append(logRow(p, x)); });
    if (p.log.length > 3) updC.append(h('button', { type: 'button', class: 'btn', onclick: function () { lens[p.id] = 'updates'; again(); } }, _t('pp.allUpdates')));
    box.append(next, fc, actC, upC, stg, updC);
    var pins = p.notes.filter(function (n) { return n.pin; }).slice(0, 2);
    if (pins.length) { var pc = h('section', { class: 'card pp-wide' }, h('h3', { text: '📌 ' + _t('pp.pinned') })); pins.forEach(function (n) { pc.append(h('div', { class: 'pp-pin' }, n.title ? h('b', { text: n.title, dir: 'auto' }) : null, h('p', { text: n.text.slice(0, 280), dir: 'auto' }))); }); box.append(pc); }
    box.append(settingsCard(p));
    return box;
  }
  function logRow(p, x) {
    var t = TONES.filter(function (z) { return z[0] === x.tone; })[0];
    return h('div', { class: 'pp-log' }, h('span', { class: 'pp-lt', text: t ? t[1] : '•' }), h('div', { class: 'pp-lb' }, h('p', { dir: 'auto', text: x.text }), h('small', { class: 'muted', text: when(x.at) })),
      h('button', { type: 'button', class: 'mini', 'aria-label': _t('pp.del'), onclick: function () { p.log.splice(p.log.indexOf(x), 1); save(); again(); } }, '✕'));
  }

  /* ---------- notebook ---------- */
  var noteQ = '';
  function notesLens(p) {
    var box = h('div', { class: 'pp-body' });
    var q = h('input', { type: 'search', class: 'pp-find', dir: 'auto', value: noteQ, placeholder: _t('pp.findNote'), 'aria-label': _t('pp.findNote') });
    q.addEventListener('input', function () { noteQ = q.value.trim().toLowerCase(); var pos = q.selectionStart; again(); setTimeout(function () { var n = doc.querySelector('.pp-find'); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) { /* ignore */ } } }, 0); });
    box.append(h('div', { class: 'pp-bar' }, h('button', { type: 'button', class: 'btn primary', onclick: function () { var n = { id: U.uid(), title: '', text: '', at: Date.now(), pin: false, color: '' }; p.notes.unshift(n); noteOpen[n.id] = true; focusId = n.id; save(); again(); } }, '+ ' + _t('pp.newNote')), q));
    var list = p.notes.filter(function (n) { return !noteQ || (n.title + ' ' + n.text).toLowerCase().indexOf(noteQ) > -1; });
    list.sort(function (a, b) { return (b.pin ? 1 : 0) - (a.pin ? 1 : 0); });
    if (!list.length) box.append(h('p', { class: 'empty', text: p.notes.length ? _t('em.none') : _t('pp.noNotes') }));
    var grid = h('div', { class: 'pp-notes-grid' });
    list.forEach(function (n) { grid.append(noteCard(p, n)); });
    box.append(grid); return box;
  }
  function noteCard(p, n) {
    var open = !!noteOpen[n.id], c = n.color || 'var(--line)';
    var card = h('article', { class: 'pp-note' + (open ? ' open' : '') + (n.pin ? ' pin' : ''), style: { '--nc': c } });
    var title = h('input', { type: 'text', class: 'pp-nt-in', dir: 'auto', value: n.title, placeholder: _t('pp.noteTitle'), 'aria-label': _t('pp.noteTitle') });
    title.addEventListener('change', function () { n.title = title.value; n.at = Date.now(); save(); });
    var ta = auto(h('textarea', { class: 'pp-p', dir: 'auto', rows: open ? 6 : 3, placeholder: _t('pp.textPh'), 'aria-label': _t('pp.textPh') }, n.text));
    ta.addEventListener('change', function () { n.text = ta.value; n.at = Date.now(); save(); });
    if (focusId === n.id) { setTimeout(function () { title.focus(); }, 40); focusId = null; }
    var tools = h('div', { class: 'pp-nbar' },
      h('button', { type: 'button', class: 'mini', 'aria-pressed': String(!!n.pin), title: _t('pp.pin'), onclick: function () { n.pin = !n.pin; save(); again(); } }, '📌'),
      h('span', { class: 'pp-ncols' }, NOTE_COLORS.map(function (col) { return h('button', { type: 'button', class: 'pp-col sm' + (n.color === col ? ' on' : ''), style: { background: col || 'var(--line)' }, 'aria-label': col || '-', onclick: function () { n.color = col; save(); again(); } }); })),
      h('button', { type: 'button', class: 'mini', title: _t('pp.toTasks'), onclick: function () {
        var lines = ta.value.split('\n').map(function (l) { return l.replace(/^\s*(?:[-*•]|\d+[.)]|\[[ xX]?\])\s*/, '').trim(); }).filter(Boolean);
        if (!lines.length) { U.toast(_t('pp.noLines')); return; }
        lines.forEach(function (l) { makeTask(p, { title: l.slice(0, 200) }); }); U.toast(_t('pp.made', { n: N(lines.length) })); lens[p.id] = 'work'; again();
      } }, '☑ ' + _t('pp.toTasks')),
      h('button', { type: 'button', class: 'mini', 'aria-label': _t('pp.del'), onclick: function () { U.confirmBox(_t('pp.delNote'), function () { p.notes.splice(p.notes.indexOf(n), 1); save(); again(); }); } }, '✕'));
    card.append(title, ta, tools, h('small', { class: 'muted', text: when(n.at) }));
    card.addEventListener('focusin', function () { noteOpen[n.id] = true; card.classList.add('open'); });
    return card;
  }

  /* ---------- updates ---------- */
  function updatesLens(p) {
    var box = h('div', { class: 'pp-body' }, h('section', { class: 'card' }, updateComposer(p)));
    var ev = p.log.map(function (x) { return { at: x.at, log: x }; });
    tasksOf(p).forEach(function (t) { if (t.status === 'done' && t.doneAt) ev.push({ at: t.doneAt, task: t }); });
    ev.sort(function (a, b) { return b.at - a.at; });
    if (!ev.length) { box.append(h('p', { class: 'empty', text: _t('pp.noUpdates') })); return box; }
    var feed = h('div', { class: 'pp-feed' }), lastDay = '';
    ev.slice(0, 200).forEach(function (e) {
      var d = isoOf(e.at); if (d !== lastDay) { feed.append(h('h4', { class: 'pp-day', text: U.nice(d) })); lastDay = d; }
      if (e.log) feed.append(logRow(p, e.log));
      else feed.append(h('div', { class: 'pp-log auto' }, h('span', { class: 'pp-lt', text: '✓' }), h('div', { class: 'pp-lb' }, h('p', { dir: 'auto', text: _t('pp.didTask', { t: e.task.title }) }))));
    });
    box.append(feed); return box;
  }

  /* ---------- resources ---------- */
  function linksLens(p) {
    var box = h('div', { class: 'pp-body' });
    var ti = h('input', { type: 'text', dir: 'auto', placeholder: _t('pp.linkTitle'), 'aria-label': _t('pp.linkTitle') }), ur = h('input', { type: 'url', dir: 'ltr', placeholder: 'https://', 'aria-label': 'URL' });
    box.append(h('section', { class: 'card pp-linkform' }, ti, ur, h('button', { type: 'button', class: 'btn primary', onclick: function () {
      var u = ur.value.trim(); if (u && !/^https?:\/\//i.test(u)) u = 'https://' + u;
      if (!/^https?:\/\/[^\s]+\.[^\s]+/i.test(u)) { U.toast(_t('pp.badUrl')); return; }
      p.links.push({ id: U.uid(), title: ti.value.trim() || u.replace(/^https?:\/\//i, '').split('/')[0], url: u }); save(); again();
    } }, _t('pp.addLink'))));
    if (!p.links.length) box.append(h('p', { class: 'empty', text: _t('pp.noLinks') }));
    p.links.forEach(function (l, i) { box.append(h('div', { class: 'pp-link card' }, h('a', { href: l.url, target: '_blank', rel: 'noopener noreferrer', dir: 'auto' }, h('b', { text: l.title }), h('small', { class: 'muted', dir: 'ltr', text: l.url })), ctl(p.links, i, function () { p.links.splice(i, 1); save(); again(); }))); });
    return box;
  }

  /* ---------- the page ---------- */
  function page(root, p) {
    ensure(p);
    var cur = lens[p.id] || 'overview', pp = h('div', { class: 'pp', style: { '--c': colorOf(p) } });
    pp.append(h('div', { class: 'pp-top' }, h('a', { class: 'pp-back', href: '#projects' }, '‹ ' + _t('v.0121'))), hero(p));
    pp.append({ overview: overview, work: workLens, notes: notesLens, updates: updatesLens, links: linksLens }[cur](p));
    root.append(pp);
    if (focusId && focusId.indexOf('step:') === 0) {
      setTimeout(function () { var tw = pp.querySelector('[data-tid="' + focusId.slice(5) + '"]'), x = tw && tw.parentNode.querySelector('.pp-det .pp-add-in'); if (x) x.focus(); focusId = null; }, 40);
    } else if (focusId && focusId.indexOf('add:') !== 0) {
      setTimeout(function () { var r = pp.querySelector('[data-tid="' + focusId + '"] input'); if (r) { r.focus(); r.select(); } focusId = null; }, 40);
    }
  }

  /* ---------- the list of projects ---------- */
  function newProject() {
    if (OS.pro && !OS.pro.gate('project')) return;
    var p = { id: U.uid(), name: _t('pp.untitled'), desc: '', areaId: '', color: U.AREA_COLORS[S().projects.length % U.AREA_COLORS.length], icon: '', status: 'active', due: '', remind: -1, view: 'list', items: [], notes: [], log: [], links: [], at: Date.now() };
    S().projects.push(p); save(); lens[p.id] = 'overview'; OS.go('projects/' + p.id);
    setTimeout(function () { var t = doc.querySelector('.pp-title'); if (t) { t.focus(); t.select(); } }, 300);
  }
  function list(root) {
    root.append(OS.ui.head(_t('v.0121'), _t('v.0122'), [h('button', { class: 'btn primary', type: 'button', onclick: newProject }, _t('v.0123'))]));
    if (!S().projects.length) { root.append(h('div', { class: 'empty' }, h('p', { text: _t('v.0124') }), h('button', { class: 'btn primary', type: 'button', onclick: newProject }, _t('v.0125')))); return; }
    var order = { active: 0, paused: 1, done: 2 };
    var ps = S().projects.slice().sort(function (a, b) { return (order[a.status] || 0) - (order[b.status] || 0); });
    var g = h('div', { class: 'cards' });
    ps.forEach(function (p) {
      ensure(p); var hl = health(p), st = hl.st;
      var ic = h('span', { class: 'pp-ci2' + (p.icon ? '' : ' letter'), text: p.icon || (p.name || '?').trim().charAt(0).toUpperCase() });
      g.append(h('a', { class: 'pcard pp-card st-' + p.status, href: '#projects/' + p.id, style: { '--c': colorOf(p) } },
        h('div', { class: 'pp-ch' }, ic, h('h3', { text: p.name, dir: 'auto' }), h('span', { class: 'pp-health h-' + hl.k, text: _t('pp.h.' + hl.k) })),
        p.desc ? h('p', { class: 'muted', text: p.desc, dir: 'auto' }) : null,
        h('div', { class: 'bar' }, h('i', { style: { width: st.pct + '%', background: colorOf(p) } })),
        h('small', { class: 'muted', text: _t('pp.steps', { d: N(st.d), n: N(st.n) }) + (hl.left != null && p.status !== 'done' ? ' · ' + (hl.left < 0 ? _t('pp.late', { n: N(-hl.left) }) : hl.left === 0 ? _t('pp.today') : _t('pp.left', { n: N(hl.left) })) : '') })));
    });
    root.append(g);
  }

  OS.views.projects = function (root, arg) {
    var p = arg && U.byId(S().projects, arg);
    if (p) return page(root, p);
    list(root);
  };
  OS.projects = { stats: pstats, tasksOf: tasksOf, health: health };
})();
