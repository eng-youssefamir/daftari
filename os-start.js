/* os-start.js: a small "get started" checklist at the top of Today for new users. It is built from the user's own data, hides itself when everything is done, and can be dismissed. */
(function () {
  'use strict';
  var OS = window.OS, U = OS.u, h = U.h, doc = document, KEY = 'ya-start-off';
  function off() { try { return localStorage.getItem(KEY) === '1'; } catch (e) { return false; } }
  function setOff() { try { localStorage.setItem(KEY, '1'); } catch (e) { /* ignore */ } }
  function steps() {
    var S = OS.S;
    return [
      ['task', _t('st2.task'), !!S.tasks.length, function () { OS.go('tasks'); }],
      ['habit', _t('st2.habit'), !!S.habits.length, function () { OS.go('habits'); }],
      ['pomo', _t('st2.pomo'), S.sessions.some(function (x) { return x.src === 'pomodoro'; }), function () { OS.go('pomodoro'); }],
      ['page', _t('st2.page'), !!(S.pages || []).length, function () { OS.go('pages'); }],
      ['ai', _t('st2.ai'), !!(OS.ai && OS.ai.ready && OS.ai.ready()), function () { OS.go('assistant'); }]
    ];
  }
  OS.on('rendered', function () {
    if ((location.hash || '#today').replace(/^#/, '').split('/')[0] !== 'today') return;
    var view = doc.getElementById('view'); if (!view || view.querySelector('.start-card') || off()) return;
    var st = steps(), done = st.filter(function (x) { return x[2]; }).length;
    if (done === st.length) { setOff(); return; }
    var list = h('ul', { class: 'start-list' });
    st.forEach(function (x) {
      list.append(h('li', { class: x[2] ? 'done' : '' }, h('button', { type: 'button', class: 'start-b', onclick: x[3] }, h('i', { 'aria-hidden': 'true', text: x[2] ? '✓' : '' }), h('span', { text: x[1] }))));
    });
    var card = h('section', { class: 'card start-card', 'aria-label': _t('st2.title') },
      h('div', { class: 'card-h' }, h('h2', { text: _t('st2.title') }), h('button', { type: 'button', class: 'mini', 'aria-label': _t('st2.hide'), onclick: function () { setOff(); card.remove(); } }, _t('st2.hide'))),
      h('div', { class: 'bar', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(st.length), 'aria-valuenow': String(done) }, h('i', { style: { width: Math.round(done / st.length * 100) + '%' } })),
      h('p', { class: 'muted', text: _t('st2.sub', { n: OS.i18n.num(done), t: OS.i18n.num(st.length) }) }), list);
    var first = view.children[1] || null; view.insertBefore(card, first);
  });
})();
