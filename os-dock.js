/* os-dock.js: the Now Dock (phones and tablets): what to do now, one tap to act, and a quick sheet with voice add */
(function () {
  'use strict';
  var OS = window.OS, U = OS.u, h = U.h, svg = U.svg, doc = document, body = doc.body;
  var dock = null, sheet = null, sheetOpen = false, ring = null, C = 2 * Math.PI * 15;
  var LOC = { ar: 'ar-SA', en: 'en-US', es: 'es-ES', fr: 'fr-FR', de: 'de-DE', pt: 'pt-BR' };
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;

  function state() {
    var td = U.today(), ts = U.tasksOn(td), done = ts.filter(function (t) { return U.isDone(t, td); }).length;
    var od = U.overdue(), open = od.concat(ts.filter(function (t) { return !U.isDone(t, td); }));
    return { td: td, ts: ts, done: done, open: open, next: open[0] || null };
  }

  function build() {
    if (doc.getElementById('dock')) return;
    ring = svg('circle', { cx: 18, cy: 18, r: 15, class: 'dk-rfg', 'stroke-dasharray': C.toFixed(1), 'stroke-dashoffset': C.toFixed(1), transform: 'rotate(-90 18 18)' });
    var pct = h('b', { class: 'dk-pct' });
    var bRing = h('button', { class: 'dk-ring', type: 'button', 'aria-label': _t('dock.open'), onclick: toggle }, svg('svg', { viewBox: '0 0 36 36', 'aria-hidden': 'true' }, svg('circle', { cx: 18, cy: 18, r: 15, class: 'dk-rbg' }), ring), pct);
    var lab = h('small', { class: 'dk-l' }), ttl = h('b', { class: 'dk-t', dir: 'auto' });
    var bNow = h('button', { class: 'dk-now', type: 'button', 'aria-label': _t('dock.open'), onclick: toggle }, lab, ttl);
    var bAct = h('button', { class: 'dk-act', type: 'button', onclick: act });
    var bAdd = h('button', { class: 'dk-add', type: 'button', 'aria-label': _t('h.add'), onclick: function () { U.capture(); } }, '+');
    dock = h('nav', { id: 'dock', class: 'dock', 'aria-label': _t('mb.label') }, bRing, bNow, bAct, bAdd);
    dock._r = { pct: pct, lab: lab, ttl: ttl, act: bAct };
    body.append(dock); paint();
    doc.addEventListener('focusin', kbd); doc.addEventListener('focusout', function () { setTimeout(kbd, 60); });
  }
  function kbd() {
    var a = doc.activeElement, typing = !!a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && !(a.closest && a.closest('.dk-sheet'));
    body.classList.toggle('kbd', typing);
  }
  function act() {
    var P = OS.S.pomo, st = state();
    if (P.running) { OS.pomo.pause(); } else if (st.next) { OS.pomo.focusTask(st.next.id); } else { U.capture(); }
    paint(); if (sheetOpen) fill();
  }
  function paint() {
    if (!dock) return;
    var st = state(), P = OS.S.pomo, r = dock._r, pr = st.ts.length ? st.done / st.ts.length : 0;
    ring.setAttribute('stroke-dashoffset', (C * (1 - pr)).toFixed(1)); r.pct.textContent = st.ts.length ? Math.round(pr * 100) + '' : '\u2022';
    var cur = P.taskId ? U.byId(OS.S.tasks, P.taskId) : null;
    if (P.running) { r.lab.textContent = _t('dock.now') + ' \u00B7 ' + OS.pomo.clock(OS.pomo.left()); r.ttl.textContent = (cur && cur.title) || P.label || OS.pomo.MODE_NAME[P.mode]; r.act.textContent = '\u23F8'; r.act.setAttribute('aria-label', _t('v.0083')); }
    else if (st.next) { r.lab.textContent = _t('dock.next'); r.ttl.textContent = st.next.title; r.act.textContent = '\u25B6'; r.act.setAttribute('aria-label', _t('tm.start')); }
    else { r.lab.textContent = _t('dock.next'); r.ttl.textContent = _t('dock.none'); r.act.textContent = ''; }
    r.act.hidden = !P.running && !st.next; dock.classList.toggle('idle', r.act.hidden);
    dock.classList.toggle('run', !!P.running);
  }

  /* ---- the sheet ---- */
  function fill() {
    if (!sheet) return;
    var st = state(), box = sheet.querySelector('.dk-body'); box.textContent = '';
    var list = h('div', { class: 'dk-list' });
    st.open.slice(0, 4).forEach(function (t) {
      var ds = t.date || st.td;
      list.append(h('div', { class: 'dk-row' },
        h('button', { class: 'cb', type: 'button', 'aria-label': _t('dock.done'), onclick: function () { U.toggleTask(t, ds); OS.render(); paint(); fill(); } }),
        h('span', { class: 'dk-rt', text: t.title, dir: 'auto' }), t.time ? h('small', { class: 'muted', text: t.time }) : null,
        h('button', { class: 'tplay', type: 'button', style: { opacity: 1 }, 'aria-label': _t('tm.start'), onclick: function () { OS.pomo.focusTask(t.id); close(); paint(); } }, '\u25B6')));
    });
    if (!list.children.length) list.append(h('p', { class: 'muted', text: _t('dock.none') }));
    box.append(h('h4', { text: _t('dock.nextUp') }), list);
    var hb = OS.S.habits;
    if (hb.length) {
      var hp = h('div', { class: 'dk-habits' });
      hb.slice(0, 8).forEach(function (x) {
        var on = !!x.log[st.td];
        hp.append(h('button', { class: 'hpill' + (on ? ' on' : ''), type: 'button', onclick: function () { if (on) delete x.log[st.td]; else x.log[st.td] = 1; OS.save(); OS.render(); fill(); } }, h('i', { text: on ? '\u2713' : '\u25CB' }), ' ' + x.name));
      });
      box.append(h('h4', { text: _t('dock.habits') }), hp);
    }
    var go = h('div', { class: 'dk-go' });
    [['today', '\u25C9'], ['calendar', '\u25A6'], ['notes', '\u270E'], ['pomodoro', '\u25D4'], ['review', '\u2714']].forEach(function (x) {
      var a = doc.querySelector('#nav a[data-v="' + x[0] + '"]'); var tx = a ? (a.querySelector('span') || a).textContent.trim() : x[0];
      go.append(h('button', { class: 'dk-g', type: 'button', onclick: function () { close(); OS.go(x[0]); } }, h('i', { text: x[1], 'aria-hidden': 'true' }), h('span', { text: tx })));
    });
    go.append(h('button', { class: 'dk-g', type: 'button', onclick: function () { close(); OS.zen(); } }, h('i', { text: '\u25CE', 'aria-hidden': 'true' }), h('span', { text: _t('fx.zenTitle') })));
    box.append(h('h4', { text: _t('dock.go') }), go);
  }
  var rec = null;
  function mic(btn, input) {
    if (rec) { try { rec.stop(); } catch (e) { /* ignore */ } return; }
    rec = new SR(); rec.lang = LOC[OS.i18n.lang] || 'en-US'; rec.interimResults = true; rec.maxAlternatives = 1;
    btn.classList.add('on'); btn.setAttribute('aria-pressed', 'true');
    rec.onresult = function (e) { var s = ''; for (var i = 0; i < e.results.length; i++) s += e.results[i][0].transcript; input.value = s; input.dispatchEvent(new Event('input')); };
    var fin = function () { rec = null; btn.classList.remove('on'); btn.setAttribute('aria-pressed', 'false'); };
    rec.onend = fin; rec.onerror = function () { fin(); U.toast(_t('dock.micFail')); };
    try { rec.start(); } catch (e) { fin(); }
  }
  function open() {
    if (sheetOpen) return; sheetOpen = true;
    var input = h('input', { class: 'dk-in', type: 'text', dir: 'auto', maxlength: 140, placeholder: _t('dock.ph'), 'aria-label': _t('dock.ph'), enterkeyhint: 'done' });
    var chips = h('div', { class: 'foc-chips' }); OS.quickHint(input, chips);
    function save() {
      var v = input.value.trim(); if (!v) return; var q = OS.parseQuick(v);
      U.addTask({ title: q.title, date: q.date || U.today(), time: q.time, prio: q.prio }); OS.save(); U.toast(_t('foc.saved')); input.value = ''; input.dispatchEvent(new Event('input')); OS.render(); paint(); fill();
    }
    input.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); save(); } });
    var bMic = SR ? h('button', { class: 'dk-mic', type: 'button', 'aria-label': _t('dock.mic'), 'aria-pressed': 'false', onclick: function () { mic(bMic, input); } }, '\uD83C\uDF99') : null;
    var bSave = h('button', { class: 'btn primary dk-save', type: 'button', onclick: save }, _t('dock.send'));
    var grab = h('div', { class: 'dk-grab', 'aria-hidden': 'true' });
    sheet = h('div', { class: 'dk-sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': _t('dock.sheet') },
      h('div', { class: 'dk-back', onclick: close }),
      h('div', { class: 'dk-panel' }, grab, h('div', { class: 'dk-add-row' }, input, bMic, bSave), chips, h('div', { class: 'dk-body' })));
    body.append(sheet); body.classList.add('dk-open'); fill();
    requestAnimationFrame(function () { sheet.classList.add('in'); });
    var y0 = null, panel = sheet.querySelector('.dk-panel');
    grab.addEventListener('pointerdown', function (e) { y0 = e.clientY; try { grab.setPointerCapture(e.pointerId); } catch (x) { /* ignore */ } });
    grab.addEventListener('pointermove', function (e) { if (y0 === null) return; var d = Math.max(0, e.clientY - y0); panel.style.transform = 'translateY(' + d + 'px)'; });
    grab.addEventListener('pointerup', function (e) { if (y0 === null) return; var d = e.clientY - y0; y0 = null; panel.style.transform = ''; if (d > 80) close(); });
  }
  function close() {
    if (!sheetOpen) return; sheetOpen = false;
    if (rec) { try { rec.stop(); } catch (e) { /* ignore */ } }
    var s = sheet; sheet = null; body.classList.remove('dk-open'); s.classList.remove('in'); setTimeout(function () { s.remove(); }, 260);
  }
  function toggle() { if (sheetOpen) close(); else open(); }
  doc.addEventListener('keydown', function (e) { if (e.key === 'Escape' && sheetOpen) { e.preventDefault(); close(); } });
  OS.dock = { open: open, close: close };
  OS.on('rendered', function () { build(); paint(); if (sheetOpen) fill(); });
  OS.on('tick', paint);
})();
