/* os-palette.js: the command palette (Ctrl/Cmd+K): instant search and quick commands */
(function () {
  'use strict';
  var OS = window.OS, U = OS.u, h = U.h;
  var root = null, input = null, list = null, items = [], sel = 0, prevFocus = null;

  function commands() {
    var c = [
      { k: 'cmd.newTask', run: function () { U.capture('task'); }, kw: 'task todo add' },
      { k: 'cmd.newIdea', run: function () { U.capture('note'); }, kw: 'idea note inbox' },
      { k: 'cmd.timer', run: function () { OS.pomo.set('work'); OS.pomo.start(); U.toast(_t('cmd.timerOn')); }, kw: 'timer focus pomodoro start' },
      { k: 'cmd.theme', run: function () { OS.toggleTheme(); }, kw: 'theme dark light' },
      { k: 'cmd.export', run: function () { OS.exportData('json'); }, kw: 'export backup json' },
      { k: 'cmd.exportMd', run: function () { OS.exportData('md'); }, kw: 'export backup markdown' }
    ].map(function (x) { return { kind: _t('cmd.kind'), title: _t(x.k), kw: x.kw, run: x.run }; });
    Object.keys(OS.i18n.langs).forEach(function (code) {
      if (code === OS.i18n.lang) return;
      c.push({ kind: _t('cmd.lang'), title: OS.i18n.langs[code].name, kw: 'language ' + code, run: function () { OS.i18n.setLang(code); } });
    });
    var nav = document.querySelectorAll('#nav a[data-v], #navset');
    for (var i = 0; i < nav.length; i++) (function (a) {
      var tx = (a.querySelector('span') || a).textContent.trim(); if (!tx) return;
      c.push({ kind: _t('cmd.go'), title: tx, kw: a.getAttribute('data-v') || '', run: function () { OS.go(a.getAttribute('data-v')); } });
    })(nav[i]);
    return c;
  }

  function build(q) {
    q = String(q || '').trim().toLowerCase();
    var out = [];
    commands().forEach(function (c) { if (!q || c.title.toLowerCase().indexOf(q) > -1 || c.kw.indexOf(q) > -1) out.push(c); });
    if (q) OS.find(q).slice(0, 10).forEach(function (r) { out.push({ kind: r[0], title: r[1], run: r[2], task: r[3] }); });
    return out.slice(0, 14);
  }

  function paint() {
    list.textContent = '';
    if (!items.length) { list.append(h('div', { class: 'cmd-none', text: _t('c.0135') })); return; }
    items.forEach(function (it, i) {
      var b = h('button', { class: 'cmd-row' + (i === sel ? ' on' : ''), type: 'button', role: 'option', 'aria-selected': String(i === sel), onclick: function () { choose(i); } },
        h('em', { text: it.kind }), h('span', { text: it.title, dir: 'auto' }));
      b.addEventListener('mousemove', function () { if (sel !== i) { sel = i; mark(); } });
      list.append(b);
    });
  }
  function mark() {
    var rows = list.children;
    for (var i = 0; i < rows.length; i++) { rows[i].classList.toggle('on', i === sel); rows[i].setAttribute('aria-selected', String(i === sel)); }
    if (rows[sel] && rows[sel].scrollIntoView) rows[sel].scrollIntoView({ block: 'nearest' });
  }
  function close() {
    if (!root) return;
    root.remove(); root = null;
    if (prevFocus && prevFocus.focus) { try { prevFocus.focus(); } catch (e) { /* ignore */ } }
  }
  function choose(i, shift) {
    var it = items[i]; if (!it) return;
    close();
    if (shift && it.task) OS.pomo.focusTask(it.task.id); else it.run();
  }
  function open() {
    if (root) { input.focus(); return; }
    prevFocus = document.activeElement;
    input = h('input', { class: 'cmd-in', type: 'text', dir: 'auto', autocomplete: 'off', spellcheck: 'false', placeholder: _t('cmd.ph'), 'aria-label': _t('cmd.ph'), role: 'combobox', 'aria-expanded': 'true' });
    list = h('div', { class: 'cmd-list', role: 'listbox' });
    root = h('div', { class: 'cmd', role: 'dialog', 'aria-modal': 'true', 'aria-label': _t('cmd.title') },
      h('div', { class: 'cmd-box' }, input, list, h('small', { class: 'cmd-hint muted', text: _t('cmd.hint') })));
    root.addEventListener('mousedown', function (e) { if (e.target === root) close(); });
    input.addEventListener('input', function () { items = build(input.value); sel = 0; paint(); });
    input.addEventListener('keydown', function (e) {
      if (e.isComposing) return;
      if (e.key === 'ArrowDown') { e.preventDefault(); if (items.length) { sel = (sel + 1) % items.length; mark(); } }
      else if (e.key === 'ArrowUp') { e.preventDefault(); if (items.length) { sel = (sel - 1 + items.length) % items.length; mark(); } }
      else if (e.key === 'Enter') { e.preventDefault(); choose(sel, e.shiftKey); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
      else if (e.key === 'Tab') { e.preventDefault(); }
    });
    document.body.append(root);
    items = build(''); sel = 0; paint(); input.focus();
  }
  OS.palette = open;
})();
