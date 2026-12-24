/* os-remind.js: reminders for tasks, events, habits and the day itself, with a lead time you choose */
(function () {
  'use strict';
  var OS = window.OS, U = OS.u, h = U.h, doc = document;
  var LOG = 'ya-rm-log', FIRED = 'ya-rm-fired', SEEN = 'ya-rm-seen', GRACE = 120 * 60000, MAXDAYS = 8;
  function jget(k, d) { try { return JSON.parse(localStorage.getItem(k) || '') || d; } catch (e) { return d; } }
  function jset(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ignore */ } }
  function st() { return OS.S.settings; }
  function at(date, time) { var p = date.split('-'), t = String(time || '').split(':'); return new Date(+p[0], +p[1] - 1, +p[2], +t[0] || 0, +t[1] || 0).getTime(); }
  function lead(item, def) { var r = item.remind; if (r == null || r === -1) return def; if (r === -2) return null; return r; }

  function fire(key, title, body, type, go) {
    var fired = jget(FIRED, {}); if (fired[key]) return; fired[key] = Date.now();
    Object.keys(fired).forEach(function (k) { if (Date.now() - fired[k] > 3 * 864e5) delete fired[k]; }); jset(FIRED, fired);
    var log = jget(LOG, []); log.unshift({ at: Date.now(), title: title, body: body, type: type, go: go || '' }); jset(LOG, log.slice(0, 30));
    if (doc.visibilityState === 'visible') { U.toast(title + (body ? ' \u00B7 ' + body : '')); try { OS.pomo.beep(); } catch (e) { /* ignore */ } }
    OS.notifyTo(title, body, 'daftari-rm-' + type); badge();
  }
  function leadText(m, time) { return m > 0 ? _t('rm.in', { t: U.fmtLead(m), time: time }) : _t('rm.now', { time: time }); }

  function check() {
    var s = st(); if (!s.rmOn) return;
    var n = Date.now(), td = U.today(), i, d;
    for (i = 0; i < MAXDAYS; i++) {
      d = U.addDays(td, i);
      U.tasksOn(d).forEach(function (t) {
        if (!t.time || U.isDone(t, d)) return; var L = lead(t, s.rmTask); if (L == null) return;
        var due = at(d, t.time); if (n >= due - L * 60000 && n < due + GRACE) fire('t:' + t.id + ':' + d + ':' + L, t.title, leadText(L, t.time), 'task', 'task:' + t.id);
      });
    }
    (OS.S.events || []).forEach(function (e) {
      var L = lead(e, s.rmEvent); if (L == null || e.date < td) return; if (e.date > U.addDays(td, MAXDAYS)) return;
      var tm = e.time || '09:00', due = at(e.date, tm);
      if (n >= due - L * 60000 && n < due + GRACE) fire('e:' + e.id + ':' + L, e.title, leadText(L, e.time || ''), 'event', 'calendar/' + e.date);
    });
    (OS.S.projects || []).forEach(function (pr) {
      if (!pr.due || pr.status === 'done') return; var L = lead(pr, 1440); if (L == null || pr.due < td) return;
      var due = at(pr.due, '09:00'); if (n >= due - L * 60000 && n < due + GRACE) fire('p:' + pr.id + ':' + L, pr.name, leadText(L, pr.due), 'project', 'projects/' + pr.id);
    });
    var hm = new Date(n), nowMin = hm.getHours() * 60 + hm.getMinutes();
    function when(t) { var p = String(t).split(':'); return (+p[0]) * 60 + (+p[1] || 0); }
    OS.S.habits.forEach(function (x) {
      var t = x.remindAt || s.rmHabit; if (!t || x.log[td]) return;
      if (nowMin >= when(t) && nowMin < when(t) + 180) fire('h:' + x.id + ':' + td, x.name, _t('rm.habit'), 'habit', 'habits');
    });
    var open = U.tasksOn(td).filter(function (t) { return !U.isDone(t, td); });
    if (s.rmDaily && nowMin >= when(s.rmDaily) && nowMin < when(s.rmDaily) + 180) {
      var ev = (OS.S.events || []).filter(function (e) { return e.date === td; }).length;
      if (open.length || ev) fire('d:' + td, _t('rm.dailyT'), _t('rm.dailyB', { n: open.length, e: ev }), 'daily', 'today');
    }
    if (s.rmEvening && nowMin >= when(s.rmEvening) && nowMin < when(s.rmEvening) + 180 && open.length) fire('v:' + td, _t('rm.eveT'), _t('rm.eveB', { n: open.length }), 'evening', 'today');
  }

  /* ---- the bell ---- */
  var bell = null;
  function unseen() { var seen = +localStorage.getItem(SEEN) || 0; return jget(LOG, []).filter(function (x) { return x.at > seen; }).length; }
  function badge() { if (!bell) return; var n = unseen(); bell.classList.toggle('has', n > 0); bell.querySelector('b').textContent = n > 9 ? '9+' : String(n || ''); }
  function openLog() {
    var log = jget(LOG, []), box = h('div', { class: 'rm-log' });
    try { localStorage.setItem(SEEN, String(Date.now())); } catch (e) { /* ignore */ } badge();
    if (!log.length) box.append(h('p', { class: 'muted', text: _t('rm.empty') }));
    var dlg;
    log.forEach(function (x) {
      box.append(h('button', { class: 'rm-item', type: 'button', onclick: function () { if (dlg) dlg.close(); go(x.go); } }, h('b', { text: x.title, dir: 'auto' }), h('small', { class: 'muted', text: x.body }), h('small', { class: 'rm-t', text: OS.i18n.date(x.at, { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' }) })));
    });
    dlg = U.modal(_t('rm.title'), box, []);
  }
  function go(g) {
    if (!g) return;
    if (g.indexOf('task:') === 0) { var t = U.byId(OS.S.tasks, g.slice(5)); if (t) { U.editTask(t); return; } OS.go('today'); return; }
    OS.go(g);
  }
  function mount() {
    if (bell || !doc.getElementById('add')) return;
    bell = h('button', { id: 'bell', class: 'ic bell', type: 'button', 'aria-label': _t('rm.title'), title: _t('rm.title'), onclick: openLog }, h('i', { text: '\uD83D\uDD14', 'aria-hidden': 'true' }), h('b'));
    doc.getElementById('add').before(bell); badge();
  }

  /* ---- settings card ---- */
  var PRESETS = [0, 5, 10, 15, 30, 60, 120, 1440];
  function leadControl(key, label) {
    var sel = h('select', { 'aria-label': label }), num = h('input', { type: 'number', min: 0, max: 43200, dir: 'ltr', class: 'rm-num', 'aria-label': label });
    PRESETS.forEach(function (m) { sel.append(h('option', { value: String(m), text: m === 0 ? _t('rm.atTime') : _t('rm.before', { t: U.fmtLead(m) }) })); });
    sel.append(h('option', { value: 'c', text: _t('rm.custom') }));
    var u = h('span', { class: 'rm-u' }, num, h('small', { class: 'muted', text: _t('rm.min') })), v = +st()[key]; if (PRESETS.indexOf(v) > -1) { sel.value = String(v); u.hidden = true; } else { sel.value = 'c'; num.value = String(v); }
    sel.addEventListener('change', function () { if (sel.value === 'c') { u.hidden = false; num.focus(); } else { u.hidden = true; st()[key] = +sel.value; OS.save(); } });
    num.addEventListener('change', function () { var m = Math.max(0, Math.min(43200, Math.round(+num.value || 0))); num.value = String(m); st()[key] = m; OS.save(); });
    return h('label', { class: 'field' }, h('span', { text: label }), h('div', { class: 'rm-lead' }, sel, u));
  }
  function timeControl(key, label) {
    var inp = h('input', { type: 'time', dir: 'ltr', value: st()[key] || '', 'aria-label': label });
    inp.addEventListener('change', function () { st()[key] = inp.value || ''; OS.save(); });
    return h('label', { class: 'field' }, h('span', { text: label }), h('div', { class: 'rm-lead' }, inp, h('button', { class: 'mini', type: 'button', onclick: function () { inp.value = ''; st()[key] = ''; OS.save(); } }, _t('rm.clear'))));
  }
  function card() {
    var perm = window.Notification ? Notification.permission : 'unsupported', box = h('div', { class: 'rm-card' });
    var on = h('input', { type: 'checkbox', checked: !!st().rmOn });
    on.addEventListener('change', function () { st().rmOn = on.checked; OS.save(); });
    box.append(h('label', { class: 'chk' }, on, h('span', { text: _t('rm.on') })));
    var row = h('div', { class: 'row' });
    if (perm === 'unsupported') row.append(h('small', { class: 'muted', text: _t('rm.unsupported') }));
    else if (perm === 'granted') row.append(h('small', { class: 'rm-ok', text: '\u2713 ' + _t('rm.granted') }), h('button', { class: 'btn', type: 'button', onclick: function () { OS.notifyTo(OS.outName(), _t('rm.testB'), 'daftari-rm-test'); U.toast(_t('rm.testB')); } }, _t('rm.test')));
    else if (perm === 'denied') row.append(h('small', { class: 'muted', text: _t('rm.denied') }));
    else row.append(h('button', { class: 'btn primary', type: 'button', onclick: function () { Notification.requestPermission().then(function () { OS.render(); }); } }, _t('rm.allow')));
    box.append(row);
    var g = h('div', { class: 'fgrid' }, leadControl('rmTask', _t('rm.tasks')), leadControl('rmEvent', _t('rm.events')), timeControl('rmHabit', _t('rm.habits')), timeControl('rmDaily', _t('rm.daily')), timeControl('rmEvening', _t('rm.evening')));
    box.append(g, h('p', { class: 'muted fine', text: _t('rm.note') }), h('div', { class: 'row' }, h('button', { class: 'btn', type: 'button', onclick: openLog }, _t('rm.recent'))));
    return OS.ui.card(_t('rm.title'), box);
  }

  OS.remind = { check: check, card: card, log: openLog };
  OS.on('rendered', mount);
  setInterval(check, 20000);
  doc.addEventListener('visibilitychange', function () { if (doc.visibilityState === 'visible') check(); });
  window.addEventListener('focus', check);
  setTimeout(check, 2500);
})();
