/* os-library.js: "My library" (Pro). Books you want to read, are reading, finished, paused or left behind,
   with cover, author, pages, progress, dates, a reading log, notes and quotes, yearly goal, sorting by date and export.
   Data lives in OS.S.books (validated in os-core.js, so backup, restore, merge and sync already include it).
   Free accounts see a locked page; their saved books are kept untouched. */
(function () {
  'use strict';
  var OS = window.OS, U = OS.u, h = U.h, doc = document, UI = OS.ui;
  var VK = 'ya-lib-view', ORDER = ['reading', 'want', 'done', 'paused', 'dropped'];
  var q = { text: '', status: 'all', genre: '', sort: 'added', fav: false };

  function S() { return OS.S; }
  function books() { if (!S().books) S().books = []; return S().books; }
  function pro() { return !OS.pro || OS.pro.is(); }
  function find(id) { return books().filter(function (b) { return b.id === id; })[0] || null; }
  function n(x) { return OS.i18n.num(x); }
  function fd(s, short) { return s ? OS.i18n.date(U.parse(s), { day: 'numeric', month: short ? 'short' : 'long', year: 'numeric' }) : ''; }
  function days(a, b) { return Math.round((U.parse(a) - U.parse(b)) / 864e5); }   /* a minus b, in days */
  function btn(label, fn, cls) { return h('button', { type: 'button', class: 'btn ' + (cls || ''), onclick: fn }, label); }
  function nextQ() { return books().reduce(function (m, x) { return Math.max(m, x.qo || 0); }, 0) + 1; }
  function queue() { return books().filter(function (b) { return b.status === 'want'; }).sort(function (a, b) { return (a.qo || 1e9) - (b.qo || 1e9) || a.added - b.added; }); }
  function renumber(list) { list.forEach(function (b, i) { b.qo = i + 1; }); }
  function moveQ(b, dir) { var l = queue(), i = l.indexOf(b), j = i + dir; if (i < 0 || j < 0 || j >= l.length) return; l.splice(i, 1); l.splice(j, 0, b); renumber(l); OS.save(); OS.render(); }
  function makeNext(b) { var l = queue().filter(function (x) { return x !== b; }); l.unshift(b); renumber(l); OS.save(); OS.render(); }
  function touch(b) { b.upd = Date.now(); OS.save(); }
  function pct(b) { if (b.status === 'done') return 100; return b.pages > 0 ? Math.min(100, Math.round(b.current / b.pages * 100)) : 0; }
  function stars(v) { var s = ''; for (var i = 1; i <= 5; i++) s += i <= v ? '★' : '☆'; return s; }

  /* ---------- cover ---------- */
  function hue(t) { var x = 0; for (var i = 0; i < t.length; i++) x = (x * 31 + t.charCodeAt(i)) % 360; return x; }
  function ph(b, cls) {
    var c = hue(b.title || '?');
    return h('div', { class: 'lib-cv lib-cv0 ' + (cls || ''), 'aria-hidden': 'true', style: { background: 'linear-gradient(145deg,hsl(' + c + ',42%,38%),hsl(' + ((c + 40) % 360) + ',46%,26%))' } }, h('span', { text: Array.from((b.title || '?').trim())[0] || '?' }));
  }
  function coverEl(b, cls) {
    var src = b.cover || b.coverUrl;
    if (!src) return ph(b, cls);
    var im = h('img', { class: 'lib-cv ' + (cls || ''), src: src, alt: '', loading: 'lazy', decoding: 'async', referrerpolicy: 'no-referrer' });
    im.addEventListener('error', function () { if (im.parentNode) im.replaceWith(ph(b, cls)); });   /* a dead link falls back to the lettered cover */
    return im;
  }
  /* a link to an image: embed it when the site allows (works offline, nothing else is loaded later), otherwise keep the link */
  function fromUrl(url) {
    return new Promise(function (ok, bad) {
      if (!/^https:\/\/[^\s"'<>]{4,500}$/.test(url)) { bad(new Error('url')); return; }
      var a = new Image(); a.crossOrigin = 'anonymous'; a.referrerPolicy = 'no-referrer';
      a.onload = function () {
        try {
          var w = a.naturalWidth, hh = a.naturalHeight, k = Math.min(1, 300 / w, 450 / hh), c = doc.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(hh * k));
          var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(a, 0, 0, c.width, c.height);
          var out = c.toDataURL('image/jpeg', 0.74); if (out.length > 80000) out = c.toDataURL('image/jpeg', 0.5);
          out.length < 89000 ? ok({ cover: out, coverUrl: '' }) : ok({ cover: '', coverUrl: url });
        } catch (e) { ok({ cover: '', coverUrl: url }); }
      };
      a.onerror = function () {
        var b2 = new Image(); b2.referrerPolicy = 'no-referrer';
        b2.onload = function () { ok({ cover: '', coverUrl: url }); }; b2.onerror = function () { bad(new Error('img')); }; b2.src = url;
      };
      a.src = url;
    });
  }
  /* any image -> small JPEG data URL (about 15 to 30 KB) so the library stays light in backups and sync */
  function readCover(file) {
    return new Promise(function (ok, bad) {
      if (!file || !/^image\//.test(file.type) || file.size > 15 * 1024 * 1024) { bad(new Error('img')); return; }
      var url = URL.createObjectURL(file), im = new Image();
      im.onload = function () {
        var w = im.naturalWidth, hh = im.naturalHeight; if (!w || !hh) { URL.revokeObjectURL(url); bad(new Error('img')); return; }
        var k = Math.min(1, 300 / w, 450 / hh), c = doc.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(hh * k));
        var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        var out = c.toDataURL('image/jpeg', 0.74); if (out.length > 80000) out = c.toDataURL('image/jpeg', 0.5);
        out.length < 89000 ? ok(out) : bad(new Error('big'));
      };
      im.onerror = function () { URL.revokeObjectURL(url); bad(new Error('img')); };
      im.src = url;
    });
  }

  /* ---------- rules ---------- */
  function setStatus(b, s) {
    var t = U.today(); b.status = s;
    if (s === 'reading') { if (!b.start) b.start = t; b.end = ''; }
    if (s === 'done') { if (!b.start) b.start = t; if (!b.end) b.end = t; if (b.pages) b.current = b.pages; }
    if (s === 'want') { b.end = ''; b.qo = nextQ(); }
    if (s !== 'done' && b.end) b.end = '';
  }
  function logPages(b, k) {
    k = Math.round(+k); if (!(k > 0)) return false;
    var t = U.today(), cap = b.pages > 0 ? b.pages : 20000;
    var to = Math.min(cap, b.current + k), real = to - b.current; if (real <= 0) return false;
    b.current = to; if (b.status !== 'reading' && b.status !== 'done') setStatus(b, 'reading');
    var last = b.log[b.log.length - 1];
    if (last && last.d === t) { last.pages += real; last.to = to; } else b.log.push({ d: t, pages: real, to: to });
    touch(b); return true;
  }
  function pace(b) {
    var t = U.today(), from = U.addDays(t, -13), sum = 0;
    b.log.forEach(function (e) { if (e.d >= from && e.d <= t) sum += e.pages; });
    if (sum > 0) return sum / 14;
    if (b.start && b.current > 0) return b.current / Math.max(1, days(t, b.start) + 1);
    return 0;
  }
  function streak() {
    var set = {}; books().forEach(function (b) { b.log.forEach(function (e) { set[e.d] = 1; }); });
    var d = U.today(), c = 0; if (!set[d]) d = U.addDays(d, -1);
    while (set[d]) { c++; d = U.addDays(d, -1); }
    return c;
  }
  function pagesRead(b) { return b.status === 'done' ? Math.max(b.pages, b.current) : b.current; }
  function finishedIn(y) { return books().filter(function (b) { return b.status === 'done' && b.end && b.end.slice(0, 4) === String(y); }); }

  /* ---------- locked page (free accounts) ---------- */
  function locked(root) {
    root.append(UI.head(_t('nav.library'), _t('lib.lock.title')));
    var ul = h('ul', { class: 'pro-perks' });
    ['lib.f1', 'lib.f2', 'lib.f3', 'lib.f4', 'lib.f5', 'lib.f6', 'lib.f7'].forEach(function (k) { ul.append(h('li', {}, h('i', { 'aria-hidden': 'true', text: '✓' }), h('span', { text: _t(k) }))); });
    var kept = books().length;
    root.append(h('section', { class: 'card lib-lock' }, h('div', { class: 'pro-logo', 'aria-hidden': 'true', text: '❡' }), h('h2', { text: _t('lib.lock.title') }), h('p', { class: 'muted', text: _t('lib.lock.text') }), ul,
      kept ? h('p', { class: 'note', text: _t('lib.lock.kept', { n: n(kept) }) }) : null,
      h('div', { class: 'row' }, btn(_t('lib.lock.btn'), function () { OS.pro.paywall('library'); }, 'primary'))));
  }

  /* ---------- calendar date picker (the browser's own date box follows the browser language, not the app's) ---------- */
  function p2(x) { return (x < 10 ? '0' : '') + x; }
  function datePick(init, ph0) {
    var val = init || '', vy, vm, isOpen = false;
    function setView(s) { var d = s ? U.parse(s) : new Date(); vy = d.getFullYear(); vm = d.getMonth(); }
    setView(val);
    var tg = h('button', { type: 'button', class: 'dp-btn', 'aria-haspopup': 'true', 'aria-expanded': 'false' });
    var panel = h('div', { class: 'dp-panel', hidden: true, role: 'group' });
    var wrap = h('div', { class: 'dp' }, tg, panel);
    function label() { tg.replaceChildren(h('span', { text: val ? fd(val) : (ph0 || _t('lib.date.pick')) }), h('i', { 'aria-hidden': 'true', text: '▾' })); tg.classList.toggle('empty', !val); }
    function set(s, close) { val = s; label(); if (s) setView(s); if (close) toggle(false); else draw(); }
    function toggle(v) { isOpen = v == null ? !isOpen : v; panel.hidden = !isOpen; tg.setAttribute('aria-expanded', isOpen ? 'true' : 'false'); if (isOpen) { setView(val); draw(); } }
    function draw() {
      panel.replaceChildren();
      var ws = +(S().settings.weekStart || 0), cy = new Date().getFullYear();
      var ms = h('select', { 'aria-label': _t('lib.date.month') }), ys = h('select', { 'aria-label': _t('lib.date.year') });
      for (var i = 0; i < 12; i++) { var o = h('option', { value: i, text: OS.i18n.date(new Date(2024, i, 1), { month: 'long' }) }); if (i === vm) o.selected = true; ms.append(o); }
      for (var y = cy - 80; y <= cy + 10; y++) { var o2 = h('option', { value: y, text: n(y) }); if (y === vy) o2.selected = true; ys.append(o2); }
      if (vy < cy - 80 || vy > cy + 10) { var o3 = h('option', { value: vy, text: n(vy) }); o3.selected = true; ys.append(o3); }
      ms.addEventListener('change', function () { vm = +ms.value; draw(); }); ys.addEventListener('change', function () { vy = +ys.value; draw(); });
      function step(dm) { vm += dm; if (vm < 0) { vm = 11; vy--; } if (vm > 11) { vm = 0; vy++; } draw(); }
      panel.append(h('div', { class: 'dp-head' }, h('button', { type: 'button', class: 'dp-nav', 'aria-label': _t('lib.date.prev'), onclick: function () { step(-1); } }, h('span', { 'aria-hidden': 'true', text: '‹' })), ms, ys, h('button', { type: 'button', class: 'dp-nav', 'aria-label': _t('lib.date.next'), onclick: function () { step(1); } }, h('span', { 'aria-hidden': 'true', text: '›' }))));
      var g = h('div', { class: 'dp-grid', role: 'grid' });
      for (var k = 0; k < 7; k++) g.append(h('small', { class: 'dp-wd', text: OS.i18n.date(new Date(2024, 0, 7 + (ws + k) % 7), { weekday: 'short' }) }));
      var first = new Date(vy, vm, 1), off = (first.getDay() - ws + 7) % 7, dim = new Date(vy, vm + 1, 0).getDate(), t0 = U.today();
      for (var e = 0; e < off; e++) g.append(h('span'));
      for (var d = 1; d <= dim; d++) (function (dd) {
        var s = vy + '-' + p2(vm + 1) + '-' + p2(dd);
        g.append(h('button', { type: 'button', class: 'dp-day' + (s === val ? ' sel' : '') + (s === t0 ? ' today' : ''), 'aria-pressed': s === val ? 'true' : 'false', 'aria-label': fd(s), text: n(dd), onclick: function () { set(s, true); } }));
      })(d);
      panel.append(g, h('div', { class: 'dp-foot' }, h('button', { type: 'button', class: 'btn ghost', onclick: function () { set(U.today(), true); } }, _t('lib.date.today')), h('button', { type: 'button', class: 'btn ghost', onclick: function () { set('', true); } }, _t('lib.date.clear'))));
    }
    tg.addEventListener('click', function () { toggle(); });
    wrap.addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && isOpen) { ev.stopPropagation(); ev.preventDefault(); toggle(false); tg.focus(); } });
    Object.defineProperty(wrap, 'value', { get: function () { return val; } });
    label(); return wrap;
  }

  /* ---------- add / edit ---------- */
  function editDialog(b) {
    var isNew = !b, cover = b ? b.cover : '', coverUrl = b ? b.coverUrl : '', dlg;
    var X = b || { title: '', author: '', pages: 0, status: 'want', format: 'paper', genre: [], start: '', target: '', end: '', desc: '' };
    var f = {};
    function inp(k, type, val, extra) { var e = h('input', Object.assign({ type: type, dir: type === 'text' ? 'auto' : null, value: val == null ? '' : val }, extra || {})); f[k] = e; return e; }
    function fldD(label, el) { return h('div', { class: 'fld' }, h('span', { text: label }), el); }
    function fld(label, el, full) { return h('label', { class: 'fld' + (full ? ' full' : '') }, h('span', { text: label }), el); }
    function sel(k, opts, val) { var e = h('select'); opts.forEach(function (o) { var op = h('option', { value: o[0], text: o[1] }); if (o[0] === val) op.selected = true; e.append(op); }); f[k] = e; return e; }
    var urlIn = h('input', { type: 'url', dir: 'ltr', inputmode: 'url', placeholder: 'https://…', value: b && b.coverUrl ? b.coverUrl : '', 'aria-label': _t('lib.f.coverUrl') });
    function useUrl() {
      var u = urlIn.value.trim(); if (!u) return;
      fromUrl(u).then(function (r) { cover = r.cover; coverUrl = r.coverUrl; drawPrev(); }).catch(function () { U.toast(_t('lib.coverUrlErr')); });
    }
    urlIn.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); useUrl(); } });
    var prev = h('div', { class: 'lib-cvprev' }), fileIn = h('input', { type: 'file', accept: 'image/*', hidden: true });
    function drawPrev() { prev.replaceChildren(coverEl({ title: f.title.value || X.title || '?', cover: cover, coverUrl: coverUrl }, 'sm')); }
    fileIn.addEventListener('change', function () {
      var file = fileIn.files[0]; fileIn.value = ''; if (!file) return;
      readCover(file).then(function (d) { cover = d; coverUrl = ''; drawPrev(); }).catch(function () { U.toast(_t('lib.coverErr')); });
    });
    var grid = h('div', { class: 'lib-form' },
      fld(_t('lib.f.title'), inp('title', 'text', X.title, { maxlength: '200' }), true),
      fld(_t('lib.f.author'), inp('author', 'text', X.author, { maxlength: '120' })),
      fld(_t('lib.f.pages'), inp('pages', 'number', X.pages || '', { min: '0', max: '20000', inputmode: 'numeric' })),
      fld(_t('lib.f.status'), sel('status', ORDER.map(function (s) { return [s, _t('lib.s.' + s)]; }), X.status)),
      fld(_t('lib.f.format'), sel('format', [['paper', _t('lib.f.paper')], ['ebook', _t('lib.f.ebook')], ['audio', _t('lib.f.audio')]], X.format || 'paper')),
      fldD(_t('lib.f.start'), (f.start = datePick(X.start))),
      fldD(_t('lib.f.target'), (f.target = datePick(X.target))),
      fldD(_t('lib.f.end'), (f.end = datePick(X.end))),
      fld(_t('lib.f.genre'), inp('genre', 'text', (X.genre || []).join(', ')), true),
      h('div', { class: 'fld full' }, h('span', { text: _t('lib.f.cover') }), h('div', { class: 'lib-cvrow' }, prev, h('div', { class: 'row' }, btn(_t('lib.f.coverPick'), function () { fileIn.click(); }), btn(_t('lib.f.coverDel'), function () { cover = ''; coverUrl = ''; urlIn.value = ''; drawPrev(); }, 'ghost')), fileIn),
        h('div', { class: 'lib-urlrow' }, urlIn, btn(_t('lib.f.coverUse'), useUrl)), h('small', { class: 'muted', text: _t('lib.f.coverHint') })),
      h('div', { class: 'fld full' }, h('div', { class: 'lib-dlab' }, h('span', { text: _t('lib.f.desc') }), btn('✨ ' + _t('lib.ai.desc'), function () { aiDesc(f); }, 'ghost mini-b')), (function () { var t = h('textarea', { rows: 4, dir: 'auto', maxlength: '4000' }); t.value = X.desc || ''; f.desc = t; return t; })()));
    drawPrev(); f.title.addEventListener('input', function () { if (!cover) drawPrev(); });
    function save() {
      var title = f.title.value.trim(); if (!title) { U.toast(_t('lib.needTitle')); f.title.focus(); return false; }
      var o = b || { id: U.uid(), added: Date.now(), current: 0, log: [], notes: [], rating: 0, fav: false };
      var oldStatus = b ? b.status : '';
      o.title = title; o.author = f.author.value.trim(); o.pages = Math.max(0, Math.round(+f.pages.value || 0)); o.format = f.format.value; o.cover = cover; o.coverUrl = coverUrl; o.desc = f.desc.value.trim();
      o.genre = f.genre.value.split(/[,،]/).map(function (t) { return t.trim(); }).filter(Boolean);
      o.start = f.start.value; o.target = f.target.value; o.end = f.end.value;
      if (o.pages && o.current > o.pages) o.current = o.pages;
      var ns = f.status.value;
      if (ns !== oldStatus) { var ks = { start: o.start, end: o.end }; setStatus(o, ns); if (ks.start) o.start = ks.start; if (ks.end && ns === 'done') o.end = ks.end; }
      else o.status = ns;
      if (o.start && o.end && o.end < o.start) o.end = o.start;
      if (o.status === 'want' && (!o.qo || ns !== oldStatus)) o.qo = nextQ();
      if (isNew) books().push(o); touch(o); OS.render(); return true;
    }
    dlg = U.modal(_t(isNew ? 'lib.add' : 'lib.edit'), grid, [{ label: _t('c.0063'), cls: 'ghost', fn: function () { } }, { label: _t('c.0065'), cls: 'primary', fn: save }], { wide: true });
    return dlg;
  }

  /* ---------- export ---------- */
  function exportCsv() {
    var head = ['title', 'author', 'status', 'pages', 'current_page', 'rating', 'favourite', 'format', 'genres', 'start', 'expected_finish', 'finished', 'description'];
    function esc(v) { v = String(v == null ? '' : v); return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
    var rows = [head.join(',')];
    books().forEach(function (b) { rows.push([b.title, b.author, b.status, b.pages, b.current, b.rating, b.fav ? 1 : 0, b.format, b.genre.join('; '), b.start, b.target, b.end, b.desc].map(esc).join(',')); });
    U.download('daftari-library.csv', '\ufeff' + rows.join('\r\n'), 'text/csv;charset=utf-8'); U.toast(_t('lib.exp.done'));
  }
  function exportMd() {
    var out = ['# ' + _t('nav.library'), ''];
    ORDER.forEach(function (s) {
      var list = books().filter(function (b) { return b.status === s; }); if (!list.length) return;
      out.push('## ' + _t('lib.s.' + s), '');
      list.sort(function (a, b) { return (b.end || b.start || '').localeCompare(a.end || a.start || ''); }).forEach(function (b) {
        out.push('- **' + b.title + '**' + (b.author ? ' - ' + b.author : '') + (b.pages ? ' (' + b.pages + ')' : '') + (b.rating ? ' ' + stars(b.rating) : '') + (b.start || b.end ? ' [' + (b.start || '') + ' > ' + (b.end || '') + ']' : ''));
        b.notes.filter(function (x) { return x.kind === 'quote'; }).forEach(function (x) { out.push('  > ' + x.text.replace(/\n+/g, ' ')); });
      });
      out.push('');
    });
    U.download('daftari-library.md', out.join('\n'), 'text/markdown;charset=utf-8'); U.toast(_t('lib.exp.done'));
  }

  /* ---------- list view ---------- */
  function cmp(key) {
    var dn = function (f) { return function (a, b) { return String(b[f] || '').localeCompare(String(a[f] || '')); }; };
    return ({
      added: function (a, b) { return b.added - a.added; }, queue: function (a, b) { var wa = a.status === 'want', wb = b.status === 'want'; return wa !== wb ? (wa ? -1 : 1) : wa ? ((a.qo || 1e9) - (b.qo || 1e9) || a.added - b.added) : b.added - a.added; }, start: dn('start'), end: dn('end'),
      title: function (a, b) { return a.title.localeCompare(b.title); }, author: function (a, b) { return (a.author || '\uffff').localeCompare(b.author || '\uffff'); },
      rating: function (a, b) { return b.rating - a.rating; }, progress: function (a, b) { return pct(b) - pct(a); }, pages: function (a, b) { return b.pages - a.pages; }
    })[key] || function () { return 0; };
  }
  function filtered() {
    var t = q.text.trim().toLowerCase();
    return books().filter(function (b) {
      if (q.status !== 'all' && b.status !== q.status) return false;
      if (q.fav && !b.fav) return false;
      if (q.genre && b.genre.indexOf(q.genre) < 0) return false;
      if (t && (b.title + ' ' + b.author).toLowerCase().indexOf(t) < 0) return false;
      return true;
    }).sort(cmp(q.sort));
  }
  function card(b, asList) {
    var a = h('a', { href: '#library/' + b.id, class: asList ? 'lib-row' : 'lib-card', 'data-id': b.id },
      coverEl(b, asList ? 'xs' : ''),
      h('div', { class: 'lib-meta' },
        h('b', { class: 'lib-t', dir: 'auto', text: b.title }),
        b.author ? h('small', { class: 'muted', dir: 'auto', text: b.author }) : null,
        h('div', { class: 'lib-line' }, h('span', { class: 'lib-st s-' + b.status, text: _t('lib.s.' + b.status) }), b.fav ? h('span', { class: 'lib-fav', 'aria-hidden': 'true', text: '♥' }) : null, b.rating ? h('span', { class: 'lib-stars', text: stars(b.rating) }) : null),
        (b.status === 'reading' || b.status === 'paused' || (b.status === 'dropped' && b.current)) ? UI.bar(pct(b)) : null,
        asList ? h('small', { class: 'muted', text: [b.start ? fd(b.start, true) : '', b.end ? '→ ' + fd(b.end, true) : (b.target ? '→ ' + fd(b.target, true) : '')].filter(Boolean).join(' ') }) : null));
    return a;
  }
  function groupKey(b) {
    var d = q.sort === 'end' ? b.end : b.start; return d ? d.slice(0, 7) : '';
  }
  function monthLabel(k) { return k ? OS.i18n.date(U.parse(k + '-01'), { month: 'long', year: 'numeric' }) : _t('lib.noDate'); }

  function listView(root) {
    var all = books(), y = new Date().getFullYear(), done = finishedIn(y), goal = S().settings.bookGoal || 0;
    var rated = all.filter(function (b) { return b.rating > 0; }), avg = rated.length ? rated.reduce(function (s, b) { return s + b.rating; }, 0) / rated.length : 0;
    var pagesAll = all.reduce(function (s, b) { return s + pagesRead(b); }, 0);
    root.append(UI.head(_t('nav.library'), _t('lib.sub'), [btn('+ ' + _t('lib.add'), function () { editDialog(null); }, 'primary'), btn('🎲 ' + _t('lib.pick'), function () { pickDialog(); }), btn('✨ ' + _t('lib.ai'), function () { libAI(); }), btn('⬇ CSV', exportCsv, 'ghost'), btn('⬇ MD', exportMd, 'ghost')]));
    if (!all.length) {
      root.append(h('div', { class: 'empty' }, h('p', { text: _t('lib.empty') }), btn('+ ' + _t('lib.add'), function () { editDialog(null); }, 'primary')));
      return;
    }
    root.append(h('div', { class: 'lib-stats' },
      UI.stat(_t('lib.st.books'), n(all.length), null, null),
      UI.stat(_t('lib.st.reading'), n(all.filter(function (b) { return b.status === 'reading'; }).length), null, null),
      UI.stat(_t('lib.st.year', { y: n(y) }), n(done.length) + (goal ? ' / ' + n(goal) : ''), null, goal ? done.length / goal * 100 : null),
      UI.stat(_t('lib.st.pages'), n(pagesAll), null, null),
      UI.stat(_t('lib.st.rating'), rated.length ? n(Math.round(avg * 10) / 10) + ' ★' : '-', null, null),
      UI.stat(_t('lib.st.streak'), n(streak()), null, null)));

    /* up next: the top of the reading queue */
    var qn = queue();
    if (qn.length) {
      var un = h('div', { class: 'lib-next' });
      qn.slice(0, 3).forEach(function (b, i) { un.append(h('a', { href: '#library/' + b.id, class: 'lib-nx' }, h('b', { class: 'lib-pos', text: n(i + 1) }), coverEl(b, 'xs'), h('span', { class: 'lib-meta' }, h('b', { class: 'lib-t', dir: 'auto', text: b.title }), b.author ? h('small', { class: 'muted', dir: 'auto', text: b.author }) : null))); });
      root.append(UI.card(_t('lib.q.next'), un, h('div', { class: 'row' }, btn(_t('lib.q.all', { n: n(qn.length) }), function () { q.status = 'want'; q.sort = 'queue'; OS.render(); }, 'ghost'), btn('🎲 ' + _t('lib.pick'), function () { pickDialog(); }, 'ghost'))));
    }
    /* continue reading: log pages without opening the book */
    var cur = all.filter(function (b) { return b.status === 'reading'; });
    if (cur.length) {
      var box = h('div', { class: 'lib-cont' });
      cur.forEach(function (b) {
        var ip = h('input', { type: 'number', min: '1', inputmode: 'numeric', placeholder: _t('lib.pr.pages'), 'aria-label': _t('lib.logPages') });
        box.append(h('div', { class: 'lib-crow' }, h('a', { href: '#library/' + b.id }, coverEl(b, 'xs')),
          h('div', { class: 'lib-cmeta' }, h('a', { href: '#library/' + b.id, class: 'lib-t', dir: 'auto', text: b.title }), UI.bar(pct(b)), h('small', { class: 'muted', text: b.pages ? _t('lib.pr.of', { c: n(b.current), p: n(b.pages) }) : _t('lib.pr.at', { c: n(b.current) }) })),
          h('div', { class: 'row' }, ip, btn('+', function () { if (logPages(b, ip.value)) { afterLog(b); OS.render(); } }, 'primary'))));
      });
      root.append(UI.card(_t('lib.continue'), box));
    }
    /* goal + months */
    var months = []; for (var m = 0; m < 12; m++) months.push(0);
    done.forEach(function (b) { months[+b.end.slice(5, 7) - 1]++; });
    var mx = Math.max.apply(null, months.concat([1])), mb = h('div', { class: 'lib-months', role: 'img', 'aria-label': _t('lib.byMonth') });
    months.forEach(function (c, i) { mb.append(h('div', { class: 'lib-mcol' }, h('i', { style: { height: Math.round(c / mx * 100) + '%' }, title: n(c) }), h('small', { text: OS.i18n.date(new Date(y, i, 1), { month: 'short' }) }))); });
    root.append(UI.card(_t('lib.byMonth'), mb, btn(_t('lib.goalSet'), goalDialog, 'ghost')));

    /* filters */
    var bar = h('div', { class: 'lib-bar' });
    var segs = h('div', { class: 'seg', role: 'tablist' });
    [['all', _t('lib.all')]].concat(ORDER.map(function (s) { return [s, _t('lib.s.' + s)]; })).forEach(function (s) {
      var c = s[0] === 'all' ? all.length : all.filter(function (b) { return b.status === s[0]; }).length;
      segs.append(h('button', { type: 'button', role: 'tab', class: q.status === s[0] ? 'on' : '', 'aria-selected': q.status === s[0] ? 'true' : 'false', onclick: function () { q.status = s[0]; if (s[0] === 'want' && q.sort === 'added') q.sort = 'queue'; OS.render(); } }, s[1] + ' ' + n(c)));
    });
    var search = h('input', { type: 'search', dir: 'auto', placeholder: _t('lib.search'), value: q.text, 'aria-label': _t('lib.search') });
    search.addEventListener('input', function () { q.text = search.value; drawItems(); });
    var genres = {}; all.forEach(function (b) { b.genre.forEach(function (g) { genres[g] = 1; }); });
    var gs = h('select', { 'aria-label': _t('lib.f.genre') }, h('option', { value: '', text: _t('lib.genreAll') }));
    Object.keys(genres).sort().forEach(function (g) { var o = h('option', { value: g, text: g }); if (g === q.genre) o.selected = true; gs.append(o); });
    gs.addEventListener('change', function () { q.genre = gs.value; drawItems(); });
    var ss = h('select', { 'aria-label': _t('lib.sortBy') });
    ['added', 'queue', 'start', 'end', 'title', 'author', 'rating', 'progress', 'pages'].forEach(function (k) { var o = h('option', { value: k, text: _t('lib.sortBy') + ': ' + _t('lib.sort.' + k) }); if (k === q.sort) o.selected = true; ss.append(o); });
    ss.addEventListener('change', function () { q.sort = ss.value; drawItems(); });
    var favB = h('button', { type: 'button', class: 'btn ghost' + (q.fav ? ' on' : ''), 'aria-pressed': q.fav ? 'true' : 'false', onclick: function () { q.fav = !q.fav; OS.render(); } }, '♥ ' + _t('lib.fav'));
    var mode = localStorage.getItem(VK) === 'list' ? 'list' : 'grid';
    var vb = h('div', { class: 'seg' }, ['grid', 'list'].map(function (k) { return h('button', { type: 'button', class: mode === k ? 'on' : '', onclick: function () { try { localStorage.setItem(VK, k); } catch (e) { /* ignore */ } OS.render(); } }, _t('lib.view.' + k)); }));
    bar.append(segs, h('div', { class: 'lib-tools' }, search, gs, ss, favB, vb));
    root.append(bar);
    var items = h('div', { class: 'lib-items' }); root.append(items);
    function drawItems() {
      items.replaceChildren(); var list = filtered();
      if (!list.length) { items.append(h('p', { class: 'empty', text: _t('lib.noMatch') })); return; }
      var qm = q.status === 'want' && q.sort === 'queue', eff = qm ? 'list' : mode;
      var grouped = q.sort === 'start' || q.sort === 'end', last = null, wrap = null;
      if (qm) items.append(h('p', { class: 'muted lib-qhint', text: _t('lib.q.hint') }));
      function newWrap() { wrap = h('div', { class: eff === 'list' ? 'lib-list' : 'lib-grid' }); items.append(wrap); }
      newWrap();
      list.forEach(function (b, idx) {
        if (qm) { wrap.append(h('div', { class: 'lib-qrow' }, h('b', { class: 'lib-pos', text: n(idx + 1) }), card(b, true), h('div', { class: 'lib-qctl' },
          h('button', { type: 'button', class: 'mini', title: _t('lib.q.top'), 'aria-label': _t('lib.q.top'), disabled: idx === 0, onclick: function () { makeNext(b); } }, '⤒'),
          h('button', { type: 'button', class: 'mini', title: _t('lib.q.up'), 'aria-label': _t('lib.q.up'), disabled: idx === 0, onclick: function () { moveQ(b, -1); } }, '▲'),
          h('button', { type: 'button', class: 'mini', title: _t('lib.q.down'), 'aria-label': _t('lib.q.down'), disabled: idx === list.length - 1, onclick: function () { moveQ(b, 1); } }, '▼')))); return; }
        if (grouped) { var k = groupKey(b); if (k !== last) { last = k; items.append(h('h3', { class: 'lib-gh', text: monthLabel(k) })); newWrap(); } }
        wrap.append(card(b, eff === 'list'));
      });
    }
    drawItems();
  }
  function goalDialog() {
    var ip = h('input', { type: 'number', min: '0', max: '999', inputmode: 'numeric', value: S().settings.bookGoal || 0 });
    U.modal(_t('lib.goal'), h('label', { class: 'fld' }, h('span', { text: _t('lib.goalAsk') }), ip), [{ label: _t('c.0063'), cls: 'ghost', fn: function () { } }, { label: _t('c.0065'), cls: 'primary', fn: function () { S().settings.bookGoal = Math.max(0, Math.min(999, Math.round(+ip.value || 0))); OS.save(); OS.render(); } }]);
  }
  function afterLog(b) {
    U.toast(_t('lib.logged'));
    if (b.pages > 0 && b.current >= b.pages && b.status !== 'done') {
      U.modal(_t('lib.pr.title'), h('p', { text: _t('lib.pr.finishAsk') }), [{ label: _t('lib.pr.no'), cls: 'ghost', fn: function () { } }, { label: _t('lib.pr.yes'), cls: 'primary', fn: function () { setStatus(b, 'done'); touch(b); OS.render(); } }]);
    }
  }

  /* ---------- book page ---------- */
  function detail(root, b) {
    root.append(UI.head(b.title, b.author, [btn('‹ ' + _t('nav.library'), function () { OS.go('library'); }, 'ghost'), btn('✨ ' + _t('lib.ai'), function () { bookAI(b); }), btn(_t('lib.edit'), function () { editDialog(b); }), btn(_t('lib.del'), function () { U.confirmBox(_t('lib.delAsk'), function () { S().books = books().filter(function (x) { return x !== b; }); OS.save(); OS.go('library'); }); }, 'ghost danger')]));
    var left = h('div', { class: 'lib-dl' }, coverEl(b, 'lg'));
    /* status */
    var st = h('div', { class: 'seg', role: 'group', 'aria-label': _t('lib.f.status') });
    ORDER.forEach(function (s) { st.append(h('button', { type: 'button', class: b.status === s ? 'on' : '', 'aria-pressed': b.status === s ? 'true' : 'false', onclick: function () { if (b.status === s) return; setStatus(b, s); touch(b); OS.render(); } }, _t('lib.s.' + s))); });
    /* rating, favourite */
    var rate = h('div', { class: 'lib-rate', role: 'radiogroup', 'aria-label': _t('lib.rate') });
    for (var i = 1; i <= 5; i++) (function (v) { rate.append(h('button', { type: 'button', class: 'lib-star' + (v <= b.rating ? ' on' : ''), 'aria-label': String(v), onclick: function () { b.rating = b.rating === v ? 0 : v; touch(b); OS.render(); } }, v <= b.rating ? '★' : '☆')); })(i);
    var fav = h('button', { type: 'button', class: 'btn ghost' + (b.fav ? ' on' : ''), 'aria-pressed': b.fav ? 'true' : 'false', onclick: function () { b.fav = !b.fav; touch(b); OS.render(); } }, '♥ ' + _t('lib.fav'));
    var info = h('div', { class: 'lib-info' }, st, h('div', { class: 'row lib-rr' }, rate, fav));
    var dl = [[_t('lib.f.format'), _t('lib.f.' + b.format)], [_t('lib.f.pages'), b.pages ? n(b.pages) : ''], [_t('lib.f.start'), fd(b.start)], [_t('lib.f.target'), fd(b.target)], [_t('lib.f.end'), fd(b.end)]]
      .filter(function (x) { return x[1]; });
    if (b.status === 'done' && b.start && b.end) dl.push([_t('lib.pr.took', { n: n(Math.max(1, days(b.end, b.start) + 1)) }), '']);
    var dls = h('dl', { class: 'lib-dl2' }); dl.forEach(function (x) { if (x[1]) dls.append(h('dt', { text: x[0] }), h('dd', { text: x[1] })); else dls.append(h('dd', { class: 'full', text: x[0] })); });
    info.append(dls);
    if (b.genre.length) info.append(h('div', { class: 'lib-tags' }, b.genre.map(function (g) { return h('span', { class: 'lib-tag', text: g }); })));
    root.append(h('div', { class: 'lib-d' }, left, info));
    if (b.desc) root.append(UI.card(_t('lib.f.desc'), h('p', { class: 'lib-desc', dir: 'auto', text: b.desc })));

    /* progress */
    var pb = h('div');
    pb.append(UI.bar(pct(b)), h('p', { class: 'lib-pnum' }, h('b', { text: pct(b) + '%' }), ' ', h('span', { class: 'muted', text: b.pages ? _t('lib.pr.of', { c: n(b.current), p: n(b.pages) }) : _t('lib.pr.at', { c: n(b.current) }) })));
    var rem = b.pages ? Math.max(0, b.pages - b.current) : 0, pc = pace(b), t = U.today();
    if (b.status === 'reading' || b.status === 'paused' || b.status === 'want') {
      var ip = h('input', { type: 'number', min: '1', inputmode: 'numeric', placeholder: _t('lib.pr.pages'), 'aria-label': _t('lib.pr.log') });
      var go = function (k) { if (logPages(b, k)) { afterLog(b); OS.render(); } };
      pb.append(h('div', { class: 'row lib-log' }, ip, btn(_t('lib.logPages'), function () { go(ip.value); }, 'primary'), btn('+10', function () { go(10); }, 'ghost'), btn('+25', function () { go(25); }, 'ghost')));
      var cp = h('input', { type: 'number', min: '0', inputmode: 'numeric', value: b.current || '', 'aria-label': _t('lib.pr.set') });
      pb.append(h('div', { class: 'row lib-log' }, h('label', { class: 'muted', text: _t('lib.pr.set') }), cp, btn('OK', function () {
        var v = Math.max(0, Math.round(+cp.value || 0)); if (b.pages) v = Math.min(v, b.pages); b.current = v; if (v > 0 && b.status === 'want') setStatus(b, 'reading'); touch(b); if (b.pages && v >= b.pages) afterLog(b); OS.render();
      }, 'ghost')));
      var facts = h('ul', { class: 'lib-facts' });
      if (pc > 0) facts.append(h('li', { text: _t('lib.pr.pace', { n: n(Math.round(pc * 10) / 10) }) }));
      if (pc > 0 && rem > 0) facts.append(h('li', { text: _t('lib.pr.est', { d: fd(U.addDays(t, Math.ceil(rem / pc))) }) }));
      var need = 0;
      if (b.target && rem > 0) {
        var left2 = days(b.target, t) + 1;
        if (left2 < 1) facts.append(h('li', { class: 'bad', text: _t('lib.pr.over') }));
        else { need = Math.ceil(rem / left2); facts.append(h('li', { text: _t('lib.pr.need', { d: fd(b.target), n: n(need) }) })); }
      }
      if (facts.children.length) pb.append(facts);
      if (b.status === 'reading') pb.append(h('div', { class: 'row' }, btn('+ ' + _t('lib.pr.task'), function () {
        var k = need || Math.max(5, Math.round(pc) || 10); U.addTask({ title: _t('lib.pr.taskTitle', { t: b.title, n: n(k) }), date: t }); U.toast(_t('lib.pr.taskDone'));
      }, 'ghost')));
    }
    root.append(UI.card(_t('lib.pr.title'), pb));

    /* notes and quotes */
    var nb = h('div');
    var kind = h('select', { 'aria-label': _t('lib.n.title') }, h('option', { value: 'note', text: _t('lib.n.note') }), h('option', { value: 'quote', text: _t('lib.n.quote') }));
    var pg = h('input', { type: 'number', min: '0', inputmode: 'numeric', placeholder: _t('lib.n.page'), 'aria-label': _t('lib.n.page') });
    var tx = h('textarea', { rows: 3, dir: 'auto', maxlength: '2000', placeholder: _t('lib.n.text') });
    nb.append(h('div', { class: 'lib-nform' }, h('div', { class: 'row' }, kind, pg), tx, h('div', { class: 'row' }, btn(_t('lib.n.add'), function () {
      var v = tx.value.trim(); if (!v) return; b.notes.unshift({ id: U.uid(), at: Date.now(), page: Math.max(0, Math.round(+pg.value || 0)), kind: kind.value, text: v.slice(0, 2000) }); touch(b); OS.render();
    }, 'primary'))));
    if (!b.notes.length) nb.append(h('p', { class: 'muted', text: _t('lib.n.empty') }));
    b.notes.forEach(function (x) {
      nb.append(h('div', { class: 'lib-note ' + x.kind }, h('div', { class: 'lib-nt', dir: 'auto', text: x.text }),
        h('small', { class: 'muted', text: [_t('lib.n.' + x.kind), x.page ? _t('lib.n.pg', { p: n(x.page) }) : '', OS.i18n.date(new Date(x.at), { day: 'numeric', month: 'short', year: 'numeric' })].filter(Boolean).join(' · ') }),
        h('button', { type: 'button', class: 'mini', 'aria-label': _t('lib.del'), onclick: function () { b.notes = b.notes.filter(function (y) { return y !== x; }); touch(b); OS.render(); } }, '✕')));
    });
    root.append(UI.card(_t('lib.n.title'), nb));

    /* log */
    if (b.log.length) {
      var lg = h('ul', { class: 'lib-logl' });
      b.log.slice(-15).reverse().forEach(function (e) { lg.append(h('li', {}, h('span', { text: fd(e.d, true) }), h('b', { text: '+' + n(e.pages) }), h('small', { class: 'muted', text: _t('lib.pr.at', { c: n(e.to) }) }))); });
      root.append(UI.card(_t('lib.log'), lg));
    }
  }

  /* ---------- pick an envelope (random choice from the want-to-read list) ---------- */
  function pickDialog() {
    var want = books().filter(function (b) { return b.status === 'want'; });
    if (!want.length) { U.toast(_t('lib.pick.none')); return; }
    var genres = {}; want.forEach(function (b) { b.genre.forEach(function (g) { genres[g] = 1; }); });
    var gs = h('select', { 'aria-label': _t('lib.f.genre') }, h('option', { value: '', text: _t('lib.genreAll') }));
    Object.keys(genres).sort().forEach(function (g) { gs.append(h('option', { value: g, text: g })); });
    var body = h('div', { class: 'lib-pick' }), dlg;
    function pool() { return want.filter(function (b) { return !gs.value || b.genre.indexOf(gs.value) > -1; }); }
    function show() {
      body.replaceChildren();
      if (Object.keys(genres).length) body.append(h('div', { class: 'lib-pickf' }, h('span', { class: 'muted', text: _t('lib.pick.from') }), gs));
      body.append(h('p', { class: 'muted', text: _t('lib.pick.sub') }));
      var P = pool(); if (!P.length) { body.append(h('p', { class: 'empty', text: _t('lib.pick.none') })); return; }
      var row = h('div', { class: 'lib-envs' }), chosen = P[Math.floor(Math.random() * P.length)];
      var cnt = Math.min(4, Math.max(2, P.length));
      for (var i = 0; i < cnt; i++) (function () {
        var e = h('button', { type: 'button', class: 'lib-env', 'aria-label': _t('lib.pick.env') }, h('span', { class: 'lib-env-f', 'aria-hidden': 'true', text: '✉' }));
        e.addEventListener('click', function () { row.classList.add('done'); e.classList.add('open'); setTimeout(function () { reveal(chosen); }, 650); });
        row.append(e);
      })();
      body.append(row);
    }
    function reveal(b) {
      body.replaceChildren(h('div', { class: 'lib-reveal' }, coverEl(b, 'sm'), h('div', { class: 'lib-meta' }, h('small', { class: 'muted', text: _t('lib.pick.yours') }), h('b', { class: 'lib-t', dir: 'auto', text: b.title }), b.author ? h('span', { class: 'muted', dir: 'auto', text: b.author }) : null, b.pages ? h('small', { class: 'muted', text: _t('lib.f.pages') + ': ' + n(b.pages) }) : null, b.desc ? h('p', { class: 'lib-rd', dir: 'auto', text: b.desc.slice(0, 220) + (b.desc.length > 220 ? '…' : '') }) : null)),
        h('div', { class: 'row lib-ract' }, btn(_t('lib.pick.start'), function () { setStatus(b, 'reading'); touch(b); dlg.close(); OS.go('library/' + b.id); OS.render(); }, 'primary'), btn(_t('lib.pick.open'), function () { dlg.close(); OS.go('library/' + b.id); }), btn(_t('lib.pick.again'), show, 'ghost')));
    }
    gs.addEventListener('change', show); show();
    dlg = U.modal('🎲 ' + _t('lib.pick.title'), body, [{ label: _t('lib.close'), cls: 'ghost', fn: function () { } }]);
  }

  /* ---------- AI (your own key; only what you ask is sent to your provider) ---------- */
  var LANGN = { ar: 'Arabic', en: 'English', es: 'Spanish', fr: 'French', de: 'German', pt: 'Portuguese' };
  function clip(s, k) { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > k ? s.slice(0, k) + '…' : s; }
  function libContext() {
    var rank = { reading: 0, want: 1, done: 2, paused: 3, dropped: 4 }, out = [];
    books().slice().sort(function (a, b) { return rank[a.status] - rank[b.status] || (a.status === 'want' ? (a.qo || 1e9) - (b.qo || 1e9) : (b.end || b.upd + '').localeCompare(a.end || a.upd + '')); }).slice(0, 150).forEach(function (b) {
      out.push('- ' + clip(b.title, 80) + (b.author ? ' | ' + clip(b.author, 50) : '') + ' | ' + b.status + (b.pages ? ' | ' + b.pages + 'p' : '') + (b.status === 'reading' ? ' | ' + pct(b) + '%' : '') + (b.rating ? ' | ' + b.rating + '/5' : '') + (b.genre.length ? ' | ' + b.genre.join('/') : ''));
    });
    return out.join('\n').slice(0, 9000);
  }
  function bookContext(b) {
    var o = ['Title: ' + b.title, b.author ? 'Author: ' + b.author : '', 'Status: ' + b.status + (b.pages ? ', page ' + b.current + ' of ' + b.pages : ''), b.rating ? 'My rating: ' + b.rating + '/5' : '', b.genre.length ? 'Genres: ' + b.genre.join(', ') : '', b.desc ? 'Description: ' + clip(b.desc, 700) : ''];
    if (b.notes.length) { o.push('My notes and quotes:'); b.notes.slice(0, 14).forEach(function (x) { o.push('- (' + x.kind + (x.page ? ', p.' + x.page : '') + ') ' + clip(x.text, 300)); }); }
    return o.filter(Boolean).join('\n');
  }
  function mdLite(text) {
    var box = h('div', { class: 'md', dir: 'auto' }), ul = null;
    String(text).split('\n').forEach(function (line) {
      var m = /^\s*(?:[*\-•]|\d+[.)])\s+(.*)$/.exec(line), tgt;
      if (m) { if (!ul) { ul = h('ul'); box.append(ul); } tgt = h('li'); ul.append(tgt); line = m[1]; }
      else { ul = null; if (!line.trim()) return; tgt = h('p'); box.append(tgt); line = line.replace(/^#+\s*/, ''); }
      line.split(/(\*\*[^*]+\*\*)/).forEach(function (p) { if (/^\*\*[^*]+\*\*$/.test(p)) tgt.append(h('b', { text: p.slice(2, -2) })); else if (p) tgt.append(doc.createTextNode(p)); });
    });
    return box;
  }
  function aiReady() { if (!OS.ai || !OS.ai.ready()) { if (OS.ai) OS.ai.noKey(); return false; } return true; }
  function aiChat(title, system, starters, sub) {
    if (!aiReady()) return;
    var msgs = [], log = h('div', { class: 'lib-ailog', 'aria-live': 'polite' }), busy = false;
    var tx = h('textarea', { rows: 2, dir: 'auto', maxlength: '1500', placeholder: _t('lib.ai.ph'), 'aria-label': _t('lib.ai.ph') });
    var chips = h('div', { class: 'lib-chips' });
    function draw() {
      log.replaceChildren();
      if (!msgs.length) log.append(h('p', { class: 'muted', text: sub || _t('lib.ai.warn') }));
      msgs.forEach(function (m) { log.append(m.r === 'u' ? h('div', { class: 'ai-m u' }, h('p', { dir: 'auto', text: m.t })) : m.r === 'err' ? h('div', { class: 'ai-m err' }, h('p', { text: m.t })) : h('div', { class: 'ai-m a' }, mdLite(m.t))); });
      if (busy) log.append(h('div', { class: 'ai-m a' }, h('p', { class: 'muted', text: _t('lib.ai.thinking') })));
      log.scrollTop = log.scrollHeight;
    }
    function send(text) {
      text = (text || tx.value).trim(); if (!text || busy) return;
      if (!aiReady()) return;
      tx.value = ''; msgs.push({ r: 'u', t: text }); busy = true; draw();
      var hist = msgs.filter(function (m) { return m.r !== 'err'; }).slice(-9, -1).map(function (m) { return (m.r === 'u' ? 'Reader: ' : 'Assistant: ') + clip(m.t, 1200); }).join('\n');
      OS.ai.raw(system, (hist ? 'Conversation so far:\n' + hist + '\n\n' : '') + 'Reader: ' + text, { max: 1800, temp: 0.6 }).then(function (r) {
        msgs.push({ r: 'a', t: String(r || '').trim() || '...' });
      }).catch(function (e) {
        if (e && e.message === 'no provider') { busy = false; draw(); OS.ai.noKey(); return; }
        if (e && e.message === 'quota') { msgs.pop(); return; }
        msgs.push({ r: 'err', t: _t('lib.ai.err') });
      }).then(function () { busy = false; draw(); tx.focus(); });
    }
    (starters || []).forEach(function (s) { chips.append(h('button', { type: 'button', class: 'lib-chip', onclick: function () { send(s[1]); } }, s[0])); });
    tx.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing) { ev.preventDefault(); send(); } });
    draw();
    U.modal('✨ ' + title, h('div', { class: 'lib-ai' }, chips, log, h('div', { class: 'lib-aiin' }, tx, btn(_t('lib.ai.send'), function () { send(); }, 'primary'))), [{ label: _t('lib.close'), cls: 'ghost', fn: function () { } }], { wide: true });
  }
  function sysBase() { return 'You are a warm, concise reading advisor inside a personal reading tracker. Reply in ' + (LANGN[OS.i18n.lang] || 'English') + '. Use plain text with short lists; no tables and no headings. Never claim to know details of a book you are not sure about: say you are not sure instead of inventing. '; }
  function libAI() {
    if (!books().length) { U.toast(_t('lib.ai.needBooks')); return; }
    var sys = sysBase() + 'The reader\'s library follows (title | author | status | pages | progress or rating | genres; "want" books are listed in their own queue order). When asked what to read next, choose ONLY from the "want" books and give one clear first choice with a short reason, then up to two alternatives. When asked for NEW books, suggest only real, well-known books by real authors (title and author), never invented ones, based on what the reader finished and rated highly.\n\nLIBRARY:\n' + libContext();
    aiChat(_t('lib.ai.title'), sys, [[_t('lib.ai.p.next'), _t('lib.ai.q.next')], [_t('lib.ai.p.mood'), _t('lib.ai.q.mood')], [_t('lib.ai.p.new'), _t('lib.ai.q.new')], [_t('lib.ai.p.review'), _t('lib.ai.q.review')]]);
  }
  function bookAI(b) {
    var sys = sysBase() + 'You are discussing one book with the reader: «' + b.title + '»' + (b.author ? ' by ' + b.author : '') + '. If you do not recognise this book well, say so honestly and work from the reader\'s notes. ' + (b.status === 'reading' && b.pages ? 'The reader is at page ' + b.current + ' of ' + b.pages + ': do not reveal plot beyond that point unless asked. ' : '') + 'Use the reader\'s own notes and quotes when relevant.\n\nBOOK:\n' + bookContext(b);
    aiChat(b.title, sys, [[_t('lib.ai.b.ideas'), _t('lib.ai.q.ideas')], [_t('lib.ai.b.questions'), _t('lib.ai.q.questions')], [_t('lib.ai.b.quiz'), _t('lib.ai.q.quiz')], [_t('lib.ai.b.notes'), _t('lib.ai.q.notes')], [_t('lib.ai.b.similar'), _t('lib.ai.q.similar')]], _t('lib.ai.bookSub'));
  }
  function aiDesc(f) {
    var t = f.title.value.trim(); if (!t) { U.toast(_t('lib.needTitle')); return; } if (!aiReady()) return;
    var sys = 'You write neutral book blurbs. Write 2 to 4 sentences in ' + (LANGN[OS.i18n.lang] || 'English') + ' describing what the book is about, without spoilers, as plain text. If you do not clearly recognise this exact book, answer with the single word UNKNOWN and nothing else.';
    U.toast(_t('lib.ai.thinking'));
    OS.ai.raw(sys, 'Title: ' + t + (f.author.value.trim() ? '\nAuthor: ' + f.author.value.trim() : ''), { max: 400, temp: 0.3 }).then(function (r) {
      r = String(r || '').trim(); if (!r || /^UNKNOWN\b/i.test(r)) { U.toast(_t('lib.ai.unknown')); return; }
      f.desc.value = r.slice(0, 1200); U.toast(_t('lib.ai.descNote'));
    }).catch(function (e) { if (e && e.message === 'no provider') OS.ai.noKey(); else if (!e || e.message !== 'quota') U.toast(_t('lib.ai.err')); });
  }

  /* ---------- route ---------- */
  OS.views.library = function (root, arg) {
    root.classList.add('lib-view');
    if (!pro()) return locked(root);
    var b = arg && find(arg);
    if (arg && !b) { OS.go('library'); return; }
    if (b) return detail(root, b);
    listView(root);
  };
  OS.library = { setStatus: setStatus, logPages: logPages, pace: pace, exportCsv: exportCsv, exportMd: exportMd };

  /* sidebar badge: a small PRO mark while the account is free */
  function badge() {
    var a = doc.querySelector('#side a[data-v="library"]'); if (!a) return;
    var has = a.querySelector('.pro-b');
    if (!pro() && !has) a.append(h('span', { class: 'pro-b', text: 'PRO' })); else if (pro() && has) has.remove();
  }
  OS.on('rendered', function () {
    badge();
    var v = doc.getElementById('view'); if (v && !(location.hash || '').startsWith('#library')) v.classList.remove('lib-view');
  });
  OS.on('pro', badge);
})();
