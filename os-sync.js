/* os-sync.js: optional accounts + cloud sync through Supabase (plain fetch, no library).
   Only the PUBLIC project URL and publishable key live here. Row Level Security in the database
   guarantees each user can read and write only their own row. Without an account everything stays in this browser. */
(function () {
  'use strict';
  var OS = window.OS, U = OS.u, h = U.h;
  var URL_ = 'https://kepfauutxpqggejjfqew.supabase.co', KEY_ = 'sb_publishable_0cLsjRyb_tKvQ0_XXWAyvw_AnxxF3L6';
  var AUTH = 'ya-os-auth', META = 'ya-os-sync', GUEST = 'ya-os-guest';
  function S() { return OS.S; }
  function lsGet(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function lsSet(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ignore */ } }
  var pendingName = '';
  var sess = lsGet(AUTH), state = sess ? 'idle' : 'guest', paused = false, pushTimer = 0, pushing = false, dirty = false, chip = null, lastErr = '';

  /* ---------- low-level requests ---------- */
  function api(path, opts) {
    opts = opts || {};
    var hd = { apikey: KEY_, 'Content-Type': 'application/json' };
    if (opts.token) hd.Authorization = 'Bearer ' + opts.token;
    if (opts.prefer) hd.Prefer = opts.prefer;
    return fetch(URL_ + path, { method: opts.method || 'GET', headers: hd, body: opts.body ? JSON.stringify(opts.body) : undefined }).then(function (r) {
      return r.text().then(function (t) { var j = null; try { j = t ? JSON.parse(t) : null; } catch (e) { /* not json */ } if (!r.ok) { var e = new Error((j && (j.msg || j.message || j.error_description || j.error)) || ('HTTP ' + r.status)); e.status = r.status; e.code = j && (j.error_code || j.code); throw e; } return j; });
    });
  }
  var ERR = [[/invalid login/i, 'البريد أو كلمة المرور غير صحيحة.'], [/already registered|already been registered/i, 'هذا البريد مسجّل من قبل. جرّب تسجيل الدخول.'], [/at least \d+ char|weak/i, 'كلمة المرور قصيرة أو ضعيفة. استخدم 8 أحرف فأكثر.'],
    [/not confirmed/i, 'لم تؤكّد بريدك بعد. افتح الرسالة التي أرسلناها واضغط الرابط.'], [/rate limit|too many|over_email/i, 'محاولات كثيرة. انتظر دقائق ثم حاول مجدداً.'], [/valid email|email address.*invalid|unable to validate email/i, 'اكتب بريداً إلكترونياً صحيحاً.'],
    [/failed to fetch|networkerror|load failed/i, 'لا يوجد اتصال بالإنترنت.'], [/signups? not allowed|signup.*disabled/i, 'التسجيل مغلق حالياً.'], [/same password|different from the old/i, 'اختر كلمة مرور مختلفة عن القديمة.']];
  function say(e) { var m = (e && e.message) || String(e); for (var i = 0; i < ERR.length; i++) if (ERR[i][0].test(m)) return ERR[i][1]; return 'تعذّر تنفيذ الطلب: ' + m; }

  function setSession(r) {
    if (!r || !r.access_token) return false;
    sess = { access_token: r.access_token, refresh_token: r.refresh_token, expires_at: r.expires_at || Math.floor(Date.now() / 1000) + (r.expires_in || 3600), user: { id: (r.user && r.user.id) || (sess && sess.user && sess.user.id), email: (r.user && r.user.email) || (sess && sess.user && sess.user.email) } };
    lsSet(AUTH, sess); return true;
  }
  function token() {
    if (!sess) return Promise.reject(new Error('no session'));
    if (sess.expires_at - 60 > Date.now() / 1000) return Promise.resolve(sess.access_token);
    return api('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: sess.refresh_token } }).then(function (r) { setSession(r); return sess.access_token; }).catch(function (e) {
      if (e.status === 400 || e.status === 401) { drop(); U.toast('انتهت جلستك. سجّل الدخول من جديد.'); showAuth(); }
      throw e;
    });
  }
  function drop() { sess = null; lsSet(AUTH, null); lsSet(META, null); state = 'guest'; paint(); }

  /* ---------- sync ---------- */
  function hasData() { var s = S(); return !!(s.tasks.length || s.sessions.length || s.notes.length || s.habits.length || s.goals.length || s.projects.length || s.events.length || s.lists.length || Object.keys(s.mood).length || Object.keys(s.reviews).length); }
  function paint() {
    if (!chip) return;
    var map = { guest: ['محلي', 'البيانات في هذا المتصفح فقط. اضغط لإنشاء حساب ومزامنتها'], idle: ['☁', 'متصل بحسابك'], ok: ['☁ محفوظ', 'بياناتك محفوظة في حسابك'], sync: ['⟳ يحفظ', 'جارٍ الحفظ في حسابك'], off: ['⚠ غير متصل', 'لم تُحفظ آخر التعديلات سحابياً. سنعيد المحاولة'], wait: ['⏸ بانتظارك', 'اختر أي بيانات تعتمد'] };
    var m = map[state] || map.idle; chip.textContent = m[0]; chip.title = m[1]; chip.className = 'pill sync s-' + state;
  }
  function setState(s) { state = s; paint(); OS.emit('syncstate'); }
  /* Edits never wait in a separate queue: they are saved on this device first, and the whole document is what gets uploaded.
     "Pending" = this device has changes the account has not received yet. It survives closing the page, so the next visit uploads them. */
  function pending() {
    if (!sess) return false;
    var m = lsGet(META) || {}, s = S();
    if (m.uid !== sess.user.id) return hasData();
    return (s.updated || 0) > ((legacy ? m.pushed : m.upd) || 0);
  }
  var retryT = 0, retryN = 0;
  function retryLater() {
    clearTimeout(retryT);
    var wait = [5, 15, 45, 120, 300][Math.min(retryN++, 4)] * 1000;
    retryT = setTimeout(function () { if (sess && !paused && state !== 'wait' && pending()) reconcile(); }, wait);
  }
  function retryReset() { retryN = 0; clearTimeout(retryT); }
  /* The server numbers every save (rev, bumped by a trigger) so conflicts are settled by the server, not by device clocks.
     If supabase-phase2.sql has not been run yet, everything below falls back to the old timestamp comparison (legacy = true). */
  var legacy = false;
  function hash(str) { var x = 5381, i; str = str || ''; for (i = 0; i < str.length; i++) x = ((x << 5) + x + str.charCodeAt(i)) | 0; return String(x >>> 0) + ':' + str.length; }
  function noCol(e) { return e && e.status === 400 && /rev|avatar_h|column|schema cache/i.test(e.message || ''); }
  function pull() {
    return token().then(function (t) {
      var base = '/rest/v1/os_data?user_id=eq.' + sess.user.id + '&select=';
      return (legacy ? api(base + 'data,updated_at', { token: t }) : api(base + 'data,updated_at,rev,avatar_h', { token: t }).catch(function (e) { if (noCol(e)) { legacy = true; return api(base + 'data,updated_at', { token: t }); } throw e; }))
        .then(function (rows) { return rows && rows[0] ? rows[0] : null; });
    });
  }
  /* the photo is stored in its own column and fetched only when its hash changed */
  function getAvatar(row) {
    if (legacy || !row || !row.avatar_h) return Promise.resolve(row && row.data && row.data.profile ? row.data.profile.avatar || '' : '');
    var mine = (S().profile && S().profile.avatar) || '';
    if (hash(mine) === row.avatar_h) return Promise.resolve(mine);
    return token().then(function (t) { return api('/rest/v1/os_data?user_id=eq.' + sess.user.id + '&select=avatar', { token: t }); }).then(function (r) { return (r && r[0] && r[0].avatar) || ''; }).catch(function () { return mine; });
  }
  function payload() {
    var d = JSON.parse(JSON.stringify(S()));
    var av = (d.profile && d.profile.avatar) || '';
    if (d.profile) d.profile.avatar = '';
    delete d.pomo;                                   /* the running timer belongs to this device */
    var cmp = JSON.parse(JSON.stringify(d)); delete cmp.updated;
    return { data: d, avatar: av, ah: av ? hash(av) : '', ph: hash(JSON.stringify(cmp)) };
  }
  function push() {
    if (!sess || paused) return Promise.resolve();
    if (pushing) { dirty = true; return Promise.resolve(); }
    pushing = true; dirty = false; setState('sync');
    var s = S(); if (!s.updated) s.updated = Date.now(); var stamp = s.updated, pl = payload(), meta = lsGet(META) || {};
    var known = meta.uid === sess.user.id ? meta : {};
    if (!legacy && known.rev && known.ph === pl.ph && known.ah === pl.ah) {   /* nothing the server stores has changed */
      pushing = false; lsSet(META, { uid: sess.user.id, rev: known.rev, upd: stamp, ah: known.ah, ph: known.ph }); setState('ok'); return Promise.resolve();
    }
    return token().then(function (t) {
      if (legacy) {
        var full = JSON.parse(JSON.stringify(s));
        return api('/rest/v1/os_data?on_conflict=user_id', { method: 'POST', token: t, prefer: 'resolution=merge-duplicates,return=minimal', body: { user_id: sess.user.id, data: full, updated_at: new Date(stamp).toISOString() } }).then(function () { return { ok: true }; });
      }
      var body = { data: pl.data, avatar_h: pl.ah }; if (pl.ah !== known.ah) body.avatar = pl.avatar;
      if (known.rev) return api('/rest/v1/os_data?user_id=eq.' + sess.user.id + '&rev=eq.' + known.rev + '&select=rev', { method: 'PATCH', token: t, prefer: 'return=representation', body: body }).then(function (r) { return r && r[0] ? { ok: true, rev: r[0].rev } : { conflict: true }; });
      body.user_id = sess.user.id; if (!('avatar' in body)) body.avatar = pl.avatar;
      return api('/rest/v1/os_data?on_conflict=user_id&select=rev', { method: 'POST', token: t, prefer: 'resolution=ignore-duplicates,return=representation', body: body }).then(function (r) { return r && r[0] ? { ok: true, rev: r[0].rev } : { conflict: true }; });
    }).then(function (r) {
      pushing = false;
      if (r.conflict) { dirty = false; return reconcile(); }       /* someone saved in between: settle it from the server's numbers */
      lsSet(META, legacy ? { uid: sess.user.id, pushed: stamp } : { uid: sess.user.id, rev: r.rev, upd: stamp, ah: pl.ah, ph: pl.ph });
      retryReset(); if (dirty) schedule(); else setState('ok');
    }).catch(function (e) { pushing = false; if (noCol(e) && !legacy) { legacy = true; return push(); } lastErr = say(e); setState('off'); retryLater(); });
  }
  function schedule() { if (!sess || paused) return; clearTimeout(pushTimer); pushTimer = setTimeout(push, 2000); }
  OS.on('saved', schedule);
  window.addEventListener('online', function () { if (sess && !paused && state !== 'wait' && (state === 'off' || pending())) { retryReset(); reconcile(); } });

  function refresh() { if (OS.softRender) OS.softRender(); else OS.render(); }
  function markSynced(row) {
    var s = S();
    lsSet(META, legacy ? { uid: sess.user.id, pushed: (row.data && row.data.updated) || 0 } : { uid: sess.user.id, rev: row.rev, upd: s.updated || 0, ah: row.avatar_h || '', ph: payload().ph });
  }
  function adopt(row) {
    try { localStorage.setItem('ya-os-prerestore', JSON.stringify(S())); } catch (e) { /* ignore */ }
    return getAvatar(row).then(function (av) {
      var d = U.migrate(row.data); if (!d) { U.toast('بيانات الحساب غير صالحة، فلم أستبدل شيئاً هنا.'); return false; }
      d.profile = d.profile || {}; d.profile.avatar = av || ''; d.pomo = S().pomo; U.reset(d); markSynced(row); refresh(); return true;
    });
  }
  /* what to do given the account's row and what this device last synced */
  function decide(row) {
    var meta = lsGet(META) || {}, bound = meta.uid === sess.user.id, s = S(), remote = row.data || {};
    if (legacy) {
      var rt = remote.updated || Date.parse(row.updated_at) || 0, lt = s.updated || 0;
      if (!hasData() && !bound) return 'adopt';
      if (bound) return rt > lt ? 'adopt' : (lt > rt ? 'push' : 'ok');
      return 'conflict';
    }
    if (!bound || !meta.rev) return hasData() ? 'conflict' : 'adopt';
    var localChanged = (s.updated || 0) > (meta.upd || 0);
    if (row.rev === meta.rev) return localChanged ? 'push' : 'ok';
    return localChanged ? 'conflict' : 'adopt';
  }
  function conflictBox(row) {
    paused = true; setState('wait');
    var remote = row.data || {}, s = S();
    var box = h('div', null, h('p', { text: 'هذا الجهاز وحسابك كلاهما فيه تعديلات. كيف نتعامل معها؟' }),
      h('p', { class: 'muted', text: 'الدمج يجمع الاثنين ولا يحذف شيئاً. وفي كل الحالات نحفظ نسخة من بيانات الجهاز في «نسخ الأمان».' }));
    U.modal('اختر بياناتك', box, [
      { label: 'ادمج الاثنين (' + (remote.tasks ? remote.tasks.length : 0) + ' مهمة في الحساب)', cls: 'primary', fn: function () {
        getAvatar(row).then(function (av) {
          try { localStorage.setItem('ya-os-prerestore', JSON.stringify(s)); } catch (e) { /* ignore */ }
          var inc = U.migrate(remote) || remote, m = U.mergeData(s, inc), d = m.data; d.pomo = s.pomo;
          d.profile = d.profile || {}; if (!d.profile.avatar) d.profile.avatar = av || '';
          U.reset(d); lsSet(META, legacy ? { uid: sess.user.id, pushed: 0 } : { uid: sess.user.id, rev: row.rev, upd: 0, ah: row.avatar_h || '', ph: '' });
          paused = false; refresh(); U.toast('دُمجت البيانات.'); push();
        });
      } },
      { label: 'بيانات حسابي', fn: function () { paused = false; adopt(row).then(function () { setState('ok'); }); } },
      { label: 'بيانات هذا الجهاز (تستبدل الحساب)', fn: function () { s.updated = Date.now(); lsSet(META, legacy ? { uid: sess.user.id, pushed: 0 } : { uid: sess.user.id, rev: row.rev, upd: 0, ah: row.avatar_h || '', ph: '' }); paused = false; push(); } }]);
  }
  function reconcile() {
    if (!sess) return Promise.resolve();
    setState('sync');
    return pull().then(function (row) {
      if (!row) { paused = false; lsSet(META, null); S().updated = S().updated || Date.now(); return push(); }
      var what = decide(row);
      if (what === 'adopt') return adopt(row).then(function () { retryReset(); setState('ok'); });
      if (what === 'push') { paused = false; return push(); }
      if (what === 'conflict') { conflictBox(row); return null; }
      retryReset(); setState('ok'); return null;
    }).catch(function (e) { lastErr = say(e); setState('off'); retryLater(); });
  }

  /* ---------- sign-in screen ---------- */
  var wrap = null;
  function hideAuth() { if (wrap) { wrap.remove(); wrap = null; } document.body.classList.remove('authing'); }
  function showAuth(mode, notice) {
    hideAuth(); mode = mode || 'in'; document.body.classList.add('authing');
    var email = h('input', { type: 'email', autocomplete: 'email', dir: 'ltr', required: true, placeholder: 'البريد الإلكتروني', 'aria-label': 'البريد الإلكتروني' });
    var pass = h('input', { type: 'password', autocomplete: mode === 'up' ? 'new-password' : 'current-password', dir: 'ltr', required: true, minlength: 8, placeholder: 'كلمة المرور (8 أحرف فأكثر)', 'aria-label': 'كلمة المرور' });
    var msg = h('p', { class: 'amsg', role: 'status', text: notice || '' });
    var nameIn = mode === 'up' ? h('input', { type: 'text', autocomplete: 'given-name', dir: 'auto', maxlength: 30, placeholder: 'اسمك (يظهر في التحية)', 'aria-label': 'اسمك' }) : null;
    var go = h('button', { class: 'btn primary', type: 'submit', text: mode === 'up' ? 'إنشاء الحساب' : 'تسجيل الدخول' });
    var form = h('form', { class: 'aform', novalidate: true }, nameIn, email, pass, go);
    form.addEventListener('submit', function (ev) {
      ev.preventDefault(); msg.className = 'amsg'; msg.textContent = '';
      if (!/^\S+@\S+\.\S+$/.test(email.value.trim())) { msg.className = 'amsg bad'; msg.textContent = 'اكتب بريداً إلكترونياً صحيحاً.'; return; }
      if (pass.value.length < 8) { msg.className = 'amsg bad'; msg.textContent = 'كلمة المرور 8 أحرف على الأقل.'; return; }
      go.disabled = true; go.textContent = 'لحظة…';
      var body = { email: email.value.trim(), password: pass.value }, redir = '?redirect_to=' + encodeURIComponent(location.origin + location.pathname);
      var req = mode === 'up' ? api('/auth/v1/signup' + redir, { method: 'POST', body: body }) : api('/auth/v1/token?grant_type=password', { method: 'POST', body: body });
      req.then(function (r) {
        if (r && r.access_token) { pendingName = nameIn ? nameIn.value.trim().slice(0, 30) : ''; setSession(r); try { localStorage.removeItem(GUEST); } catch (e) { /* ignore */ } hideAuth(); U.toast('أهلاً بك'); return reconcile().then(function () { if (pendingName && S().profile && !S().profile.name) { S().profile.name = pendingName; OS.save(); OS.render(); } pendingName = ''; }); }
        msg.className = 'amsg ok'; msg.textContent = 'أرسلنا رسالة تأكيد إلى بريدك. اضغط الرابط فيها ثم عُد وسجّل الدخول.';
      }).catch(function (e) { msg.className = 'amsg bad'; msg.textContent = say(e); }).then(function () { go.disabled = false; go.textContent = mode === 'up' ? 'إنشاء الحساب' : 'تسجيل الدخول'; });
    });
    var swap = h('button', { class: 'linkbtn', type: 'button', text: mode === 'up' ? 'لدي حساب: تسجيل الدخول' : 'ليس لدي حساب: إنشاء حساب', onclick: function () { showAuth(mode === 'up' ? 'in' : 'up'); } });
    var forgot = mode === 'in' ? h('button', { class: 'linkbtn', type: 'button', text: 'نسيت كلمة المرور', onclick: function () {
      if (!/^\S+@\S+\.\S+$/.test(email.value.trim())) { msg.className = 'amsg bad'; msg.textContent = 'اكتب بريدك أولاً ثم اضغط «نسيت كلمة المرور».'; return; }
      api('/auth/v1/recover?redirect_to=' + encodeURIComponent(location.origin + location.pathname), { method: 'POST', body: { email: email.value.trim() } }).then(function () { msg.className = 'amsg ok'; msg.textContent = 'إن كان البريد مسجّلاً فقد أرسلنا إليه رابط إعادة التعيين.'; }).catch(function (e) { msg.className = 'amsg bad'; msg.textContent = say(e); });
    } }) : null;
    var guest = h('button', { class: 'btn', type: 'button', text: 'تجربة بدون حساب', onclick: function () { lsSet(GUEST, 1); hideAuth(); } });
    wrap = h('div', { class: 'authwrap', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'الدخول' },
      h('div', { class: 'authbox' }, h('span', { class: 'logo', 'aria-hidden': 'true' }), h('h1', { text: OS.u.appName ? OS.u.appName() : 'دفتري' }), h('p', { class: 'muted', text: mode === 'up' ? 'أنشئ حساباً لتحفظ بياناتك وتفتحها من أي جهاز.' : 'سجّل الدخول لتجد بياناتك على أي جهاز.' }), form, msg, h('div', { class: 'arow3' }, swap, forgot), h('div', { class: 'adiv', text: 'أو' }), guest,
        h('p', { class: 'muted fine', text: 'بدون حساب تبقى بياناتك في هذا المتصفح فقط، وتضيع إن مسحته. كل مستخدم يرى بياناته وحده.' })));
    document.body.append(wrap); email.focus();
  }

  /* links sent by email (confirm signup / reset password) come back with a token in the URL hash */
  function fromHash() {
    var hs = location.hash || ''; if (hs.indexOf('access_token=') < 0) return Promise.resolve(false);
    var p = new URLSearchParams(hs.replace(/^#/, '')), at = p.get('access_token'), type = p.get('type');
    history.replaceState(null, '', location.pathname + '#today');
    if (!at) return Promise.resolve(false);
    return api('/auth/v1/user', { token: at }).then(function (u) {
      setSession({ access_token: at, refresh_token: p.get('refresh_token'), expires_in: +p.get('expires_in') || 3600, user: u });
      try { localStorage.removeItem(GUEST); } catch (e) { /* ignore */ }
      if (type === 'recovery') newPassword();
      return true;
    }).catch(function () { return false; });
  }
  function newPassword() {
    var pass = h('input', { type: 'password', autocomplete: 'new-password', dir: 'ltr', minlength: 8, placeholder: 'كلمة المرور الجديدة (8 أحرف فأكثر)', 'aria-label': 'كلمة المرور الجديدة' });
    var box = h('div', null, h('p', { text: 'اختر كلمة مرور جديدة لحسابك.' }), pass);
    U.modal('كلمة مرور جديدة', box, [{ label: 'حفظ', cls: 'primary', fn: function () {
      if (pass.value.length < 8) { U.toast('كلمة المرور 8 أحرف على الأقل.'); return false; }
      token().then(function (t) { return api('/auth/v1/user', { method: 'PUT', token: t, body: { password: pass.value } }); }).then(function () { U.toast('تم تغيير كلمة المرور.'); }).catch(function (e) { U.toast(say(e)); });
    } }]);
  }

  /* ---------- account card for the settings page ---------- */
  function card() {
    var c = h('section', { class: 'card' }, h('div', { class: 'card-h' }, h('h2', { text: 'الحساب والمزامنة' })));
    if (!sess) {
      c.append(h('p', { class: 'muted', text: 'أنت تستخدم المنظومة بدون حساب، وبياناتك في هذا المتصفح فقط. أنشئ حساباً لتحفظها سحابياً وتفتحها من أي جهاز.' }),
        h('div', { class: 'vact' }, h('button', { class: 'btn primary', type: 'button', onclick: function () { showAuth('up'); } }, 'إنشاء حساب'), h('button', { class: 'btn', type: 'button', onclick: function () { showAuth('in'); } }, 'تسجيل الدخول')));
      return c;
    }
    var st = { idle: 'متصل', ok: 'محفوظ في حسابك', sync: 'جارٍ الحفظ…', off: 'غير متصل' + (pending() ? ': تعديلاتك محفوظة في هذا الجهاز وسنرفعها تلقائياً عند عودة الاتصال' : ': ' + (lastErr || 'سنعيد المحاولة')), wait: 'بانتظار اختيارك للبيانات', guest: '' }[state] || '';
    c.append(h('p', null, h('b', { text: sess.user.email, dir: 'ltr' }), h('span', { class: 'muted', text: ' · ' + st })),
      h('p', { class: 'muted fine', text: 'تُحفظ بياناتك في حسابك تلقائياً بعد كل تعديل، ولا يراها أحد غيرك. تبقى نسخة محلية في هذا الجهاز فتعمل بدون إنترنت.' }),
      h('div', { class: 'vact' },
        h('button', { class: 'btn', type: 'button', onclick: function () { paused = false; push().then(function () { U.toast(state === 'ok' ? 'تمت المزامنة.' : 'تعذّرت المزامنة.'); OS.render(); }); } }, 'زامن الآن'),
        h('button', { class: 'btn', type: 'button', onclick: function () { newPassword(); } }, 'تغيير كلمة المرور'),
        h('button', { class: 'btn', type: 'button', onclick: signOut }, 'تسجيل الخروج'),
        h('button', { class: 'btn danger', type: 'button', onclick: delAccount }, 'حذف حسابي')));
    if (legacy) c.append(h('p', { class: 'muted fine', text: 'المزامنة تعمل بالطريقة القديمة (مقارنة التوقيت). لتفعيل ترقيم الخادم شغّل ملف supabase-phase2.sql مرة واحدة في Supabase.' }));
    return c;
  }
  function signOut() {
    U.confirmBox('تسجيل الخروج؟ تأكد أن آخر تعديلاتك حُفظت.', function () {
      var go = function () { var t = sess && sess.access_token; if (t) api('/auth/v1/logout', { method: 'POST', token: t }).catch(function () { /* ignore */ }); drop();
        U.confirmBox('هل تمسح بيانات هذا الجهاز أيضاً؟ اختر «نعم» إن كان الجهاز مشتركاً: يُمسح كل ما يخص التطبيق هنا (البيانات واللقطات اليومية ونسخ الأمان ومفتاح الذكاء الاصطناعي). بياناتك باقية في حسابك.', function () { U.reset(U.seed()); U.wipeLocal(); OS.render(); showAuth(); }); setTimeout(function () { if (!wrap && !document.querySelector('dialog[open]')) { OS.render(); } }, 400); };
      var unsynced = false, go2 = function () { if (unsynced) { var t = sess && sess.access_token; if (t) api('/auth/v1/logout', { method: 'POST', token: t }).catch(function () { /* ignore */ }); drop(); U.toast('خرجتَ من الحساب. بقيت بياناتك في هذا الجهاز ولم تُمسح لأن بعض التعديلات لم تُرفع بعد.'); OS.render(); showAuth(); } else go(); };
      if (!pending()) { go(); return; }
      push().then(function () {
        if (!pending()) { go(); return; }
        U.confirmBox('لا يوجد اتصال، وبعض تعديلاتك لم تُرفع إلى حسابك بعد. إن خرجتَ الآن فستبقى في هذا الجهاز ولن تُمسح، لكنها لن تصل إلى حسابك إلا بعد أن تسجّل الدخول مرة أخرى وتتصل. تخرج الآن؟', function () { unsynced = true; go2(); });
      });
    });
  }
  function delAccount() {
    U.confirmBox('حذف حسابك وكل بياناتك المحفوظة سحابياً نهائياً؟ لا يمكن التراجع.', function () {
      token().then(function (t) { return api('/rest/v1/rpc/delete_my_account', { method: 'POST', token: t, body: {} }); }).then(function () { drop(); U.toast('حُذف حسابك. بقيت نسخة في هذا الجهاز فقط.'); OS.render(); showAuth(); }).catch(function (e) { U.toast(say(e)); });
    });
  }

  OS.sync = { legacy: function () { return legacy; }, card: card, signIn: function () { showAuth('in'); }, push: push, user: function () { return sess && sess.user; } };

  /* ---------- start ---------- */
  function start() {
    var anchor = document.getElementById('pomo-pill');
    if (anchor) { chip = h('button', { id: 'syncchip', class: 'pill sync', type: 'button', onclick: function () { if (sess) OS.go('settings'); else showAuth('up'); } }); anchor.before(chip); }
    paint();
    fromHash().then(function () {
      if (sess) { state = 'idle'; paint(); reconcile(); }
      else if (!lsGet(GUEST)) showAuth('in');
    });
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState !== 'visible' || !sess || paused || pushing || state === 'wait' || document.querySelector('dialog[open]') || (OS.editing && OS.editing())) return;
      reconcile();
    });
  }
  if (document.readyState === 'complete') setTimeout(start, 20); else document.addEventListener('DOMContentLoaded', function () { setTimeout(start, 20); });
})();
