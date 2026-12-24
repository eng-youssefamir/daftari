/* os-fx.js: motion and touch: opening intro, completion burst, swipe on task rows, count-up, Zen focus screen */
(function () {
  'use strict';
  var OS = window.OS, U = OS.u, h = U.h, doc = document, body = doc.body;
  var REDUCED = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  function vib(ms) { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { /* ignore */ } }

  /* ---- opening intro ---- */
  var sp = doc.getElementById('splash');
  if (sp) {
    var gone = false, tm = 0;
    var end = function () {
      if (gone) return; gone = true; clearTimeout(tm);
      try { sessionStorage.setItem('ya-splash', '1'); } catch (e) { /* ignore */ }
      sp.classList.add('out'); body.classList.add('app-in');
      setTimeout(function () { sp.remove(); }, REDUCED ? 80 : 620);
    };
    if (doc.documentElement.classList.contains('nosplash')) { sp.remove(); gone = true; }
    else { tm = setTimeout(end, REDUCED ? 900 : 2900); sp.addEventListener('click', end); doc.addEventListener('keydown', end, { once: true }); }
  }

  /* ---- route freshness: animations that should play when a page opens, not on every refresh ---- */
  var lastRoute = '';
  OS.fx = { fresh: function () { var r = location.hash; var f = r !== lastRoute; lastRoute = r; return f; }, burst: burst };

  /* ---- confetti burst ---- */
  function burst(x, y, n, big) {
    if (REDUCED) return;
    var box = h('div', { class: 'burst', 'aria-hidden': 'true', style: { left: x + 'px', top: y + 'px' } });
    var cols = ['#6CC4B8', '#E0A458', '#8E7CC3', '#E57B7B', '#7CB86B'];
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2, d = (big ? 90 : 46) + Math.random() * (big ? 150 : 56);
      box.append(h('i', { style: { '--dx': Math.cos(a) * d + 'px', '--dy': Math.sin(a) * d - (big ? 40 : 10) + 'px', '--r': Math.round(Math.random() * 540 - 270) + 'deg', '--c': cols[i % cols.length], '--s': (4 + Math.random() * 5).toFixed(1) + 'px' } }));
    }
    body.append(box); setTimeout(function () { box.remove(); }, 1100);
  }
  doc.addEventListener('click', function (e) {
    var cb = e.target.closest && e.target.closest('.cb');
    if (!cb || cb.classList.contains('on')) return;
    var r = cb.getBoundingClientRect(); burst(r.left + r.width / 2, r.top + r.height / 2, 12, false); vib(14);
  }, true);

  /* ---- everything done today: a small celebration, once per transition ---- */
  var lastLeft = null;
  OS.on('rendered', function () {
    var cur = (location.hash || '#today').replace('#', '').split('/')[0];
    if (cur !== 'today') { lastLeft = null; return; }
    var td = U.today(), ts = U.tasksOn(td), left = ts.filter(function (t) { return !U.isDone(t, td); }).length;
    if (lastLeft !== null && lastLeft > 0 && left === 0 && ts.length) {
      burst(innerWidth / 2, Math.min(220, innerHeight / 3), 34, true); vib([20, 40, 20]); U.toast(_t('fx.allDone'));
    }
    lastLeft = left;
    /* count-up and bar growth when a page is opened */
    if (!(OS.fx._route2 !== location.hash)) return;
  });
  OS.fx._route2 = '';
  OS.on('rendered', function () {
    if (OS.fx._route2 === location.hash) return; OS.fx._route2 = location.hash;
    if (REDUCED) return;
    var view = doc.getElementById('view'); if (!view) return;
    view.querySelectorAll('.stat strong, .big').forEach(function (el) {
      var m = /^(\d+)(.*)$/.exec(el.textContent.trim()); if (!m) return;
      var to = +m[1], rest = m[2]; if (to < 1 || to > 99999 || el.children.length) return;
      var t0 = performance.now(), dur = 650;
      (function step(t) { var k = Math.min(1, (t - t0) / dur), v = Math.round(to * (1 - Math.pow(1 - k, 3))); el.textContent = v + rest; if (k < 1) requestAnimationFrame(step); })(t0);
    });
  });

  /* ---- swipe on task rows (touch only): toward the end side completes, toward the start side moves to tomorrow ---- */
  var sw = null, view0 = doc.getElementById('view');
  function rtl() { return doc.documentElement.dir === 'rtl'; }
  view0.addEventListener('pointerdown', function (e) {
    if (e.pointerType === 'mouse') return;
    var row = e.target.closest('.trow'); if (!row || !row.dataset.tid || e.target.closest('.cb,.tplay')) return;
    sw = { row: row, x: e.clientX, y: e.clientY, dx: 0, on: false };
  });
  view0.addEventListener('pointermove', function (e) {
    if (!sw) return;
    var dx = e.clientX - sw.x, dy = e.clientY - sw.y;
    if (!sw.on) {
      if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) { sw = null; return; }
      if (Math.abs(dx) < 12 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
      sw.on = true; sw.row.classList.add('swiping'); try { sw.row.setPointerCapture(e.pointerId); } catch (x) { /* ignore */ }
    }
    var s = rtl() ? -1 : 1, v = Math.max(-150, Math.min(150, dx));
    sw.dx = v; sw.row.style.transform = 'translateX(' + v + 'px)';
    var kind = v * s > 0 ? 'done' : 'later';
    sw.row.dataset.sw = kind; sw.row.dataset.swl = kind === 'done' ? _t('fx.swDone') : _t('fx.swLater');
    sw.row.style.setProperty('--sw', Math.min(1, Math.abs(v) / 90).toFixed(2));
    if (Math.abs(v) >= 90 && !sw.hit) { sw.hit = true; vib(8); } else if (Math.abs(v) < 90) sw.hit = false;
  });
  function swEnd() {
    if (!sw) return; var o = sw; sw = null;
    if (!o.on) return;
    var row = o.row, s = rtl() ? -1 : 1, kind = o.dx * s > 0 ? 'done' : 'later', ok = Math.abs(o.dx) >= 90;
    row.classList.remove('swiping'); row.style.transform = ''; row.style.removeProperty('--sw'); delete row.dataset.sw;
    var click = function (ev) { ev.stopPropagation(); ev.preventDefault(); };
    row.addEventListener('click', click, { capture: true, once: true }); setTimeout(function () { row.removeEventListener('click', click, true); }, 60);
    if (!ok) return;
    var t = U.byId(OS.S.tasks, row.dataset.tid), ds = row.dataset.ds || U.today(); if (!t) return;
    if (kind === 'done') { if (!U.isDone(t, ds)) { var r = row.getBoundingClientRect(); burst(r.left + 30, r.top + r.height / 2, 12, false); vib(14); U.toggleTask(t, ds); OS.render(); } }
    else if (U.isRep(t)) U.toast(_t('fx.noMove'));
    else { t.date = U.addDays(U.today(), 1); OS.save(); U.toast(_t('tg.moved')); OS.render(); }
  }
  view0.addEventListener('pointerup', swEnd); view0.addEventListener('pointercancel', swEnd);

  /* ---- Zen: one task, one timer, nothing else ---- */
  var zen = null;
  function zenClose() { if (!zen) return; zen.el.remove(); zen = null; body.classList.remove('zen-on'); }
  function zenOpen() {
    if (zen) return;
    var PO = OS.pomo, P = OS.S.pomo, R = 118, C = 2 * Math.PI * R;
    var ring = U.svg('svg', { viewBox: '0 0 260 260', class: 'zn-ring', 'aria-hidden': 'true' },
      U.svg('circle', { cx: 130, cy: 130, r: R, class: 'zn-track' }), U.svg('circle', { cx: 130, cy: 130, r: R, class: 'zn-fg', 'stroke-dasharray': C.toFixed(1), 'stroke-dashoffset': C.toFixed(1), transform: 'rotate(-90 130 130)' }));
    var clock = h('div', { class: 'zn-clock', 'aria-live': 'off' }), mode = h('div', { class: 'zn-mode' }), what = h('div', { class: 'zn-task', dir: 'auto' });
    var bPause = h('button', { class: 'btn primary zn-b', type: 'button' }), bDone = h('button', { class: 'btn zn-b', type: 'button' }, _t('v.0201')), bExit = h('button', { class: 'btn zn-b', type: 'button' }, _t('fx.zenExit'));
    var el = h('div', { class: 'zen', role: 'dialog', 'aria-modal': 'true', 'aria-label': _t('fx.zenTitle') },
      h('div', { class: 'zn-breath', 'aria-hidden': 'true' }), h('div', { class: 'zn-stage' }, h('div', { class: 'zn-dial' }, ring, h('div', { class: 'zn-in' }, mode, clock)), what, h('div', { class: 'zn-btns' }, bPause, bDone, bExit)));
    function paint() {
      var left = PO.left(), plan = PO.plan(), pr = plan ? Math.max(0, Math.min(1, 1 - left / plan)) : 0;
      clock.textContent = PO.clock(left); mode.textContent = PO.MODE_NAME[P.mode] || '';
      el.querySelector('.zn-fg').setAttribute('stroke-dashoffset', (C * (1 - pr)).toFixed(1));
      var t = P.taskId ? U.byId(OS.S.tasks, P.taskId) : null; what.textContent = (t && t.title) || P.label || '';
      bPause.textContent = P.running ? _t('v.0083') : (PO.left() < PO.plan() ? _t('v.0198') : _t('v.0199'));
      el.classList.toggle('run', !!P.running);
    }
    bPause.addEventListener('click', function () { if (P.running) PO.pause(); else PO.start(); paint(); });
    bDone.addEventListener('click', function () { PO.finishEarly(); paint(); });
    bExit.addEventListener('click', zenClose);
    zen = { el: el, paint: paint }; body.append(el); body.classList.add('zen-on'); paint(); bPause.focus();
  }
  OS.on('tick', function () { if (zen) zen.paint(); });
  doc.addEventListener('keydown', function (e) { if (e.key === 'Escape' && zen) { e.preventDefault(); zenClose(); } });
  OS.zen = function (on) { if (on === false) zenClose(); else zenOpen(); };
  OS.focusMode = function (on) { if (on) zenOpen(); else zenClose(); };
  /* phase 12: page accent, card spotlight, button ripple */
  function pageAttr() { doc.body.dataset.page = (location.hash || '#today').slice(1).split('/')[0]; }
  OS.on('rendered', pageAttr); pageAttr();
  doc.addEventListener('pointermove', function (e) {
    var c = e.target.closest && e.target.closest('.card'); if (!c) return;
    var r = c.getBoundingClientRect(); c.style.setProperty('--mx', (e.clientX - r.left) + 'px'); c.style.setProperty('--my', (e.clientY - r.top) + 'px');
  }, { passive: true });
  doc.addEventListener('pointerdown', function (e) {
    var b = e.target.closest && e.target.closest('.btn'); if (!b || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var r = b.getBoundingClientRect(), d = Math.max(r.width, r.height) * 2, i = doc.createElement('i');
    i.className = 'rip'; i.style.cssText = 'width:' + d + 'px;height:' + d + 'px;left:' + (e.clientX - r.left - d / 2) + 'px;top:' + (e.clientY - r.top - d / 2) + 'px';
    b.append(i); setTimeout(function () { i.remove(); }, 650);
  }, { passive: true });
})();
