/* os-projects.js: a Notion-style page for every project (sections, tasks, sub-steps, notes, reminders) plus a board view */
(function () {
  'use strict';
  var OS = window.OS, U = OS.u, h = U.h, doc = document;
  var ICONS = ['📁', '🚀', '🎯', '💡', '📚', '✍️', '🛠️', '💼', '🏠', '🎨', '📈', '🌱', '🧪', '🎬', '✈️', '❤️'];
  var STATUS = ['active', 'paused', 'done'];
  var focusId = null;

  function S() { return OS.S; }
  function save() { OS.save(); }
  function again() { OS.render(); }
  function colorOf(p) { return p.color || 'var(--accent)'; }
  function mk(type, text) { return { id: U.uid(), type: type, text: text || '', open: true }; }
  function tasksOf(p) { return S().tasks.filter(function (t) { return t.projectId === p.id; }); }
  function kids(p, t) { return tasksOf(p).filter(function (k) { return k.parentId === t.id; }); }
  function topLevel(p) { var all = tasksOf(p), ids = {}; all.forEach(function (t) { ids[t.id] = 1; }); return all.filter(function (t) { return !t.parentId || !ids[t.parentId]; }); }
  function phaseIds(p) { var o = {}; p.items.forEach(function (i) { if (i.type === 'phase') o[i.id] = 1; }); return o; }
  function inPhase(p, ph) { var ok = phaseIds(p); return topLevel(p).filter(function (t) { return ph ? t.phaseId === ph.id : (!t.phaseId || !ok[t.phaseId]); }); }
  function stats(p, list) { list = list || tasksOf(p); var d = list.filter(function (t) { return t.status === 'done'; }).length; return { n: list.length, d: d, pct: list.length ? Math.round(d / list.length * 100) : 0 }; }
  function insertAfter(t, nt) { var a = S().tasks, i = a.indexOf(t); a.splice(i + 1, 0, nt); }
  function makeTask(p, o, after) {
    var t = U.addTask(Object.assign({ areaId: p.areaId, projectId: p.id }, o)); if (!t) return null;
    if (after) { var a = S().tasks; a.splice(a.indexOf(t), 1); insertAfter(after, t); save(); }
    return t;
  }
  function autosize(el) { el.style.height = 'auto'; el.style.height = Math.max(el.scrollHeight, 28) + 'px'; }
  function auto(el) { el.addEventListener('input', function () { autosize(el); }); setTimeout(function () { autosize(el); }, 0); return el; }
  function ensure(p) { if (!Array.isArray(p.items)) p.items = []; return p; }

  /* ---------- small pieces ---------- */
  function ctl(list, i, onChange) {
    function mv(d) { var j = i + d; if (j < 0 || j >= list.length) return; var x = list.splice(i, 1)[0]; list.splice(j, 0, x); save(); again(); }
    return h('span', { class: 'pp-ctl' },
      h('button', { type: 'button', class: 'mini', 'aria-label': _t('pp.up'), onclick: function () { mv(-1); } }, '↑'),
      h('button', { type: 'button', class: 'mini', 'aria-label': _t('pp.down'), onclick: function () { mv(1); } }, '↓'),
      h('button', { type: 'button', class: 'mini', 'aria-label': _t('pp.del'), onclick: function () { onChange(); } }, '✕'));
  }
  function inline(ph, onAdd, cls) {
    var inp = h('input', { type: 'text', dir: 'auto', placeholder: ph, 'aria-label': ph, class: 'pp-add-in' });
    function go() { var v = inp.value.trim(); if (!v) return; inp.value = ''; onAdd(v); }
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); go(); } });
    return h('div', { class: 'pp-add ' + (cls || '') }, h('span', { class: 'pp-plus', 'aria-hidden': 'true', text: '+' }), inp);
  }

  /* ---------- tasks ---------- */
  function chips(t) {
    var c = [];
    if (t.date) c.push(h('span', { class: 'tag' + (t.status !== 'done' && t.date < U.today() ? ' hot' : ''), text: U.nice(t.date) + (t.time ? ' ' + t.time : '') }));
    if (t.remind !== -2 && t.time) c.push(h('span', { class: 'tag', title: _t('rm.field'), text: '🔔' + (t.remind > 0 ? ' ' + U.fmtLead(t.remind) : '') }));
    if (t.prio === 2) c.push(h('span', { class: 'tag hot', text: _t('v.0002') }));
    return c;
  }
  function taskRow(p, t, sub, open) {
    var ks = sub ? [] : kids(p, t), st = stats(p, ks), exp = !!open[t.id];
    var cb = h('button', { type: 'button', class: 'cb' + (t.status === 'done' ? ' on' : ''), 'aria-pressed': String(t.status === 'done'), 'aria-label': t.title, onclick: function () { U.toggleTask(t, U.today()); if (t.status === 'done' && OS.fx && OS.fx.burst) { try { OS.fx.burst(cb); } catch (e) { /* ignore */ } } again(); } }, t.status === 'done' ? '✓' : '');
    var inp = h('input', { type: 'text', class: 'pp-ti', dir: 'auto', value: t.title, 'aria-label': t.title });
    inp.addEventListener('change', function () { var v = inp.value.trim(); if (v) { t.title = v; save(); } else inp.value = t.title; });
    inp.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); var nt = makeTask(p, { title: _t('pp.newTask'), phaseId: t.phaseId, parentId: t.parentId }, sub ? t : (ks.length ? ks[ks.length - 1] : t)); if (nt) { focusId = nt.id; again(); } }
      if (e.key === 'Backspace' && !inp.value) { e.preventDefault(); }
    });
    var row = h('div', { class: 'pp-t' + (t.status === 'done' ? ' done' : '') + (sub ? ' sub' : ''), 'data-tid': t.id }, cb, inp, h('span', { class: 'pp-chips' }, chips(t)),
      sub ? null : h('button', { type: 'button', class: 'mini pp-exp', 'aria-expanded': String(exp), title: _t('pp.details'), onclick: function () { open[t.id] = !exp; again(); } }, (ks.length ? st.d + '/' + st.n + ' ' : '') + (exp ? '▾' : '▸')),
      h('button', { type: 'button', class: 'mini', 'aria-label': _t('pp.edit'), title: _t('pp.edit'), onclick: function () { U.editTask(t); } }, '⋯'));
    var wrap = h('div', { class: 'pp-tw' }, row);
    if (exp && !sub) {
      var d = h('div', { class: 'pp-det' });
      ks.forEach(function (k) { d.append(taskRow(p, k, true, open)); });
      d.append(inline(_t('pp.addStep'), function (v) { var nt = makeTask(p, { title: v, phaseId: t.phaseId, parentId: t.id }, ks.length ? ks[ks.length - 1] : t); if (nt) { focusId = 'add:' + t.id; again(); } }));
      var notes = auto(h('textarea', { class: 'pp-notes', dir: 'auto', rows: 1, placeholder: _t('pp.notesPh'), 'aria-label': _t('pp.notesPh') }, t.notes || ''));
      notes.addEventListener('change', function () { t.notes = notes.value; save(); });
      d.append(notes);
      var phs = p.items.filter(function (i) { return i.type === 'phase'; });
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

  /* ---------- page blocks ---------- */
  function textBlock(p, it, i) {
    var el;
    if (it.type === 'hr') return h('div', { class: 'pp-blk' }, h('hr', { class: 'pp-hr' }), ctl(p.items, i, function () { p.items.splice(i, 1); save(); again(); }));
    if (it.type === 'h') { el = h('input', { type: 'text', class: 'pp-h', dir: 'auto', value: it.text, placeholder: _t('pp.headPh'), 'aria-label': _t('pp.headPh') }); }
    else { el = auto(h('textarea', { class: it.type === 'callout' ? 'pp-p pp-call' : 'pp-p', dir: 'auto', rows: 1, placeholder: it.type === 'callout' ? _t('pp.callPh') : _t('pp.textPh'), 'aria-label': _t('pp.textPh') }, it.text)); }
    el.addEventListener('change', function () { it.text = el.value; save(); });
    if (focusId === it.id) { setTimeout(function () { el.focus(); }, 30); focusId = null; }
    return h('div', { class: 'pp-blk ' + it.type }, it.type === 'callout' ? h('span', { class: 'pp-ci', 'aria-hidden': 'true', text: '💡' }) : null, el, ctl(p.items, i, function () { p.items.splice(i, 1); save(); again(); }));
  }
  function section(p, ph, i, open) {
    var list = inPhase(p, ph), st = stats(p, list.concat([].concat.apply([], list.map(function (t) { return kids(p, t); }))));
    var name = ph ? h('input', { type: 'text', class: 'pp-sn', dir: 'auto', value: ph.text, placeholder: _t('pp.sectionPh'), 'aria-label': _t('pp.sectionPh') }) : h('b', { class: 'pp-sn', text: _t('pp.tasks') });
    if (ph) { name.addEventListener('change', function () { ph.text = name.value.trim(); save(); }); if (focusId === ph.id) { setTimeout(function () { name.focus(); }, 30); focusId = null; } }
    var isOpen = !ph || ph.open !== false;
    var head = h('div', { class: 'pp-sh' },
      ph ? h('button', { type: 'button', class: 'pp-fold', 'aria-expanded': String(isOpen), 'aria-label': _t('pp.fold'), onclick: function () { ph.open = !isOpen; save(); again(); } }, isOpen ? '▾' : '▸') : null,
      name, h('span', { class: 'pp-sc muted', text: st.n ? st.d + '/' + st.n : '' }), st.n ? h('span', { class: 'pp-sb' }, h('i', { style: { width: st.pct + '%' } })) : null,
      ph ? ctl(p.items, i, function () { U.confirmBox ? U.confirmBox(_t('pp.delSec'), function () { delPhase(p, ph, i); }) : delPhase(p, ph, i); }) : null);
    var box = h('section', { class: 'pp-sec' }, head);
    if (isOpen) {
      list.forEach(function (t) { box.append(taskRow(p, t, false, open)); });
      box.append(inline(_t('pp.addTask'), function (v) { var nt = makeTask(p, { title: v, phaseId: ph ? ph.id : '' }); if (nt) { focusId = 'add:' + (ph ? ph.id : 'root'); again(); } }, 'pp-addtask'));
      if (focusId === 'add:' + (ph ? ph.id : 'root')) { setTimeout(function () { var x = box.querySelector('.pp-addtask input'); if (x) x.focus(); }, 30); focusId = null; }
    }
    return box;
  }
  function delPhase(p, ph, i) { tasksOf(p).forEach(function (t) { if (t.phaseId === ph.id) t.phaseId = ''; }); p.items.splice(i, 1); save(); again(); }

  /* ---------- hero ---------- */
  function popIcons(p, anchor) {
    var box = h('div', { class: 'pp-icons' });
    ICONS.forEach(function (ic) { box.append(h('button', { type: 'button', class: 'pp-ic', onclick: function () { p.icon = ic; save(); again(); } }, ic)); });
    box.append(h('button', { type: 'button', class: 'pp-ic', 'aria-label': _t('pp.noIcon'), onclick: function () { p.icon = ''; save(); again(); } }, '∅'));
    return box;
  }
  function hero(p, tab) {
    var st = stats(p), icoOpen = false, icoBox = null;
    var ico = h('button', { type: 'button', class: 'pp-icon', 'aria-label': _t('pp.icon'), onclick: function () { if (icoBox) { icoBox.remove(); icoBox = null; } else { icoBox = popIcons(p); hr.after(icoBox); } } }, p.icon || '📁');
    var title = h('input', { type: 'text', class: 'pp-title', dir: 'auto', value: p.name, placeholder: _t('pp.titlePh'), 'aria-label': _t('pp.titlePh') });
    title.addEventListener('change', function () { var v = title.value.trim(); if (v) { p.name = v; save(); } else title.value = p.name; });
    var desc = auto(h('textarea', { class: 'pp-desc', dir: 'auto', rows: 1, placeholder: _t('pp.descPh'), 'aria-label': _t('pp.descPh') }, p.desc || ''));
    desc.addEventListener('change', function () { p.desc = desc.value; save(); });
    var hr = h('div', { class: 'pp-hr1' }, ico, title);
    var sSel = h('select', { class: 'pp-chip st-' + p.status, 'aria-label': _t('pp.status') }); STATUS.forEach(function (k) { sSel.append(h('option', { value: k, text: _t('pp.st.' + k) })); }); sSel.value = p.status;
    sSel.addEventListener('change', function () { p.status = sSel.value; save(); again(); });
    var due = h('input', { type: 'date', dir: 'ltr', value: p.due || '', class: 'pp-chip', 'aria-label': _t('pp.due') });
    due.addEventListener('change', function () { p.due = due.value; save(); again(); });
    var rem = h('select', { class: 'pp-chip', 'aria-label': _t('rm.field') }); U.remindOptions().forEach(function (o) { rem.append(h('option', { value: o[0], text: '🔔 ' + o[1] })); }); rem.value = String(p.remind == null ? -1 : p.remind);
    rem.addEventListener('change', function () { p.remind = +rem.value; save(); });
    var area = h('select', { class: 'pp-chip', 'aria-label': _t('v.0131') }); U.areaOptions().forEach(function (o) { area.append(h('option', { value: o[0], text: o[1] })); }); area.value = p.areaId || '';
    area.addEventListener('change', function () { p.areaId = area.value; save(); });
    var cols = h('span', { class: 'pp-cols', role: 'group', 'aria-label': _t('v.0132') }); U.AREA_COLORS.forEach(function (c) { cols.append(h('button', { type: 'button', class: 'pp-col' + (p.color === c ? ' on' : ''), style: { background: c }, 'aria-label': c, onclick: function () { p.color = c; save(); again(); } })); });
    var left = p.due ? Math.round((U.parse(p.due) - U.parse(U.today())) / 864e5) : null;
    var dueTxt = left == null ? '' : left < 0 ? _t('pp.late', { n: OS.i18n.num(-left) }) : left === 0 ? _t('pp.today') : _t('pp.left', { n: OS.i18n.num(left) });
    var prog = h('div', { class: 'pp-prog' }, h('div', { class: 'pp-pt' }, h('b', { text: OS.i18n.num(st.pct) + '%' }), h('small', { class: 'muted', text: _t('pp.steps', { d: OS.i18n.num(st.d), n: OS.i18n.num(st.n) }) + (dueTxt ? ' \u00B7 ' + dueTxt : '') })), h('div', { class: 'bar' }, h('i', { style: { width: st.pct + '%', background: colorOf(p) } })));
    var tabs = h('div', { class: 'pp-tabs', role: 'tablist' });
    [['page', _t('pp.tabPage')], ['board', _t('pp.tabBoard')]].forEach(function (x) { tabs.append(h('button', { type: 'button', role: 'tab', class: 'pp-tab' + (tab === x[0] ? ' on' : ''), 'aria-selected': String(tab === x[0]), onclick: function () { p.view = x[0]; save(); again(); } }, x[1])); });
    return h('div', { class: 'pp-hero' }, hr, desc, h('div', { class: 'pp-meta' }, sSel, due, rem, area), cols, prog, tabs);
  }

  /* ---------- board ---------- */
  function boardCols() { var c = S().settings.columns; return c && c.length >= 2 ? c : [['todo', _t('v.0118')], ['doing', _t('v.0119')], ['done', _t('v.0120')]]; }
  function board(p) {
    var wrap = h('div', { class: 'board' }), C = boardCols();
    C.forEach(function (c) {
      var ts = topLevel(p).filter(function (t) { return (t.status || 'todo') === c[0]; });
      var list = h('div', { class: 'klist', 'data-col': c[0] });
      list.addEventListener('dragover', function (e) { e.preventDefault(); list.classList.add('over'); });
      list.addEventListener('dragleave', function () { list.classList.remove('over'); });
      list.addEventListener('drop', function (e) { e.preventDefault(); list.classList.remove('over'); var t = U.byId(S().tasks, e.dataTransfer.getData('text/plain')); if (t) { t.status = c[0]; t.doneAt = c[0] === 'done' ? Date.now() : 0; save(); again(); } });
      ts.forEach(function (t) {
        var ks = kids(p, t), st = stats(p, ks);
        var k = h('div', { class: 'kcard', draggable: 'true' }, h('button', { class: 'kt', type: 'button', text: t.title, dir: 'auto', onclick: function () { U.editTask(t); } }),
          h('div', { class: 'kmeta' }, chips(t), ks.length ? h('span', { class: 'tag', text: st.d + '/' + st.n }) : null,
            h('span', { class: 'kmove' }, C.map(function (m) { return m[0] === c[0] ? null : h('button', { class: 'mini', type: 'button', title: m[1], onclick: function () { t.status = m[0]; t.doneAt = m[0] === 'done' ? Date.now() : 0; save(); again(); } }, m[1]); }))));
        k.addEventListener('dragstart', function (e) { e.dataTransfer.setData('text/plain', t.id); e.dataTransfer.effectAllowed = 'move'; });
        list.append(k);
      });
      wrap.append(h('div', { class: 'kcol' }, h('div', { class: 'kh' }, h('b', { text: c[1] }), h('span', { text: ts.length })), list, inline(_t('v.0135'), function (v) { makeTask(p, { title: v, status: c[0] }); again(); })));
    });
    return wrap;
  }

  /* ---------- the page ---------- */
  var openTasks = {};
  function page(root, p) {
    ensure(p);
    var tab = p.view === 'board' ? 'board' : 'page';
    var back = h('a', { class: 'pp-back', href: '#projects' }, '‹ ' + _t('v.0121'));
    var del = h('button', { type: 'button', class: 'btn danger', onclick: function () { U.confirmBox(_t('pp.delProj'), function () { S().tasks = S().tasks.filter(function (t) { return t.projectId !== p.id; }); S().projects.splice(S().projects.indexOf(p), 1); save(); OS.go('projects'); }); } }, _t('pp.delete'));
    root.append(h('div', { class: 'pp', style: { '--c': colorOf(p) } }, h('div', { class: 'pp-top' }, back, del), hero(p, tab)));
    var pp = root.querySelector('.pp');
    if (tab === 'board') { pp.append(board(p)); return; }
    var body = h('div', { class: 'pp-body' });
    var any = topLevel(p).length;
    if (!p.items.some(function (i) { return i.type === 'phase'; }) || inPhase(p, null).length || !any) body.append(section(p, null, -1, openTasks));
    p.items.forEach(function (it, i) { body.append(it.type === 'phase' ? section(p, it, i, openTasks) : textBlock(p, it, i)); });
    function add(type, label) { return h('button', { type: 'button', class: 'btn', onclick: function () { var it = mk(type); p.items.push(it); focusId = it.id; save(); again(); } }, label); }
    body.append(h('div', { class: 'pp-adds' }, h('span', { class: 'muted', text: _t('pp.addBlock') }), add('phase', '+ ' + _t('pp.section')), add('h', '+ ' + _t('pp.heading')), add('p', '+ ' + _t('pp.text')), add('callout', '+ ' + _t('pp.callout')), add('hr', '+ ' + _t('pp.divider'))));
    pp.append(body);
    if (focusId && focusId.indexOf('add:') !== 0) {
      setTimeout(function () { var r = pp.querySelector('[data-tid="' + focusId + '"] input'); if (r) { r.focus(); r.select(); } focusId = null; }, 40);
    } else if (focusId && focusId.indexOf('add:') === 0) {
      setTimeout(function () { var id = focusId.slice(4), tw = pp.querySelector('[data-tid="' + id + '"]'), x = tw && tw.parentNode.querySelector('.pp-det .pp-add-in'); if (x) x.focus(); focusId = null; }, 40);
    }
  }

  /* ---------- the list of projects ---------- */
  function newProject() {
    var p = { id: U.uid(), name: _t('pp.untitled'), desc: '', areaId: '', color: U.AREA_COLORS[S().projects.length % U.AREA_COLORS.length], icon: '', status: 'active', due: '', remind: -1, view: 'page', items: [] };
    S().projects.push(p); save(); OS.go('projects/' + p.id);
    setTimeout(function () { var t = doc.querySelector('.pp-title'); if (t) { t.focus(); t.select(); } }, 250);
  }
  function list(root) {
    root.append(OS.ui.head(_t('v.0121'), _t('v.0122'), [h('button', { class: 'btn primary', type: 'button', onclick: newProject }, _t('v.0123'))]));
    if (!S().projects.length) { root.append(h('div', { class: 'empty' }, h('p', { text: _t('v.0124') }), h('button', { class: 'btn primary', type: 'button', onclick: newProject }, _t('v.0125')))); return; }
    var order = { active: 0, paused: 1, done: 2 };
    var ps = S().projects.slice().sort(function (a, b) { return (order[a.status] || 0) - (order[b.status] || 0); });
    var g = h('div', { class: 'cards' });
    ps.forEach(function (p) {
      var st = stats(p), left = p.due ? Math.round((U.parse(p.due) - U.parse(U.today())) / 864e5) : null;
      g.append(h('a', { class: 'pcard pp-card st-' + p.status, href: '#projects/' + p.id, style: { '--c': colorOf(p) } },
        h('div', { class: 'pp-ch' }, h('span', { class: 'pp-ci2', text: p.icon || '📁' }), h('h3', { text: p.name, dir: 'auto' }), h('span', { class: 'tag', text: _t('pp.st.' + p.status) })),
        p.desc ? h('p', { class: 'muted', text: p.desc, dir: 'auto' }) : null,
        h('div', { class: 'bar' }, h('i', { style: { width: st.pct + '%', background: colorOf(p) } })),
        h('small', { class: 'muted', text: _t('pp.steps', { d: OS.i18n.num(st.d), n: OS.i18n.num(st.n) }) + (left != null && p.status !== 'done' ? ' \u00B7 ' + (left < 0 ? _t('pp.late', { n: OS.i18n.num(-left) }) : left === 0 ? _t('pp.today') : _t('pp.left', { n: OS.i18n.num(left) })) : '') })));
    });
    root.append(g);
  }

  OS.views.projects = function (root, arg) {
    var p = arg && U.byId(S().projects, arg);
    if (p) return page(root, p);
    list(root);
  };
  OS.projects = { stats: stats, tasksOf: tasksOf };
})();
