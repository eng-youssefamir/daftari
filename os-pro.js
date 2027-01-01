/* os-pro.js: Daftari Pro. Plan limits, the paywall, and Google Play Billing (Digital Goods API inside a Trusted Web Activity).
   Prices are NOT set here. They live in Google Play Console; the app only knows the product ids and shows the price Play returns. */
(function () {
  'use strict';
  var OS = window.OS, U = OS.u, h = U.h, doc = document;

  /* ---------- the only things you edit ---------- */
  var CFG = {
    packageId: 'io.github.engyoussefamir.daftari',            /* must equal the Android applicationId in twa-manifest.json */
    ids: { yearly: 'daftari_pro_yearly', monthly: 'daftari_pro_monthly', lifetime: 'daftari_pro_lifetime' },   /* product ids you create in Play Console */
    free: { projects: 3, habits: 6, pages: 12, aiMessages: 3, aiHours: 24, widgets: 3 },
    openOutsidePlay: false,      /* true = the web version is fully unlocked (handy for your own site); false = limits apply everywhere */
    owners: ['eng.youssefamir@gmail.com'],   /* signed-in accounts that always get Pro (the app owner) */
    serverVerify: false,         /* true after you deploy the verify-play function (see SERVER-VERIFY.md): Pro then follows the verified record in Supabase */
    graceDays: 7,                /* keep Pro this long if Google Play cannot be reached */
    billing: 'https://play.google.com/billing',
    manage: 'https://play.google.com/store/account/subscriptions'
  };
  var KEY = 'ya-pro', QKEY = 'ya-ai-q', details = {}, svcP = null;

  function jget(k, d) { try { var v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } }
  function jset(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ignore */ } }
  function st() { return jget(KEY, { on: false, plan: '', at: 0, checked: 0 }); }
  function inPlay() { return 'getDigitalGoodsService' in window; }
  function owner() { var u = OS.sync && OS.sync.user && OS.sync.user(), m = u && u.email && String(u.email).toLowerCase(); return !!m && CFG.owners.indexOf(m) >= 0; }
  function is() {
    if (owner()) return true;
    if (CFG.openOutsidePlay && !inPlay()) return true;
    var s = st(); if (!s.on) return false;
    if (CFG.serverVerify && !s.srv) return false;   /* strict mode: only a record written after the server's answer counts */
    return (Date.now() - (s.checked || s.at || 0)) < CFG.graceDays * 864e5;
  }
  function S() { return OS.S; }

  /* ---------- limits ---------- */
  var FEATURES = {
    project: function () { return S().projects.length < CFG.free.projects; },
    habit: function () { return S().habits.length < CFG.free.habits; },
    page: function () { return (S().pages || []).length < CFG.free.pages; }
  };
  function can(k) { return is() || (FEATURES[k] ? FEATURES[k]() : false); }
  function gate(k) { if (can(k)) return true; paywall(k); return false; }

  /* AI messages: CFG.free.aiMessages per rolling CFG.free.aiHours window, free plan only */
  function aiCheck() {
    if (is()) return { ok: true, left: Infinity };
    var win = CFG.free.aiHours * 36e5, now = Date.now(), q = jget(QKEY, []).filter(function (t) { return t > now - win; });
    if (q.length >= CFG.free.aiMessages) return { ok: false, left: 0, resetAt: q[0] + win };
    return { ok: true, left: CFG.free.aiMessages - q.length, resetAt: q[0] ? q[0] + win : 0 };
  }
  function aiUse() { if (is()) return; var win = CFG.free.aiHours * 36e5, now = Date.now(), q = jget(QKEY, []).filter(function (t) { return t > now - win; }); q.push(now); jset(QKEY, q); }
  function waitText(ms) { var m = Math.max(1, Math.ceil(ms / 60000)); return m >= 60 ? _t('pro.hm', { h: OS.i18n.num(Math.floor(m / 60)), m: OS.i18n.num(m % 60) }) : _t('pro.m', { m: OS.i18n.num(m) }); }
  function aiLeftText() {
    if (is()) return _t('pro.aiUnlimited');
    var c = aiCheck(); return c.ok ? _t('pro.aiLeft', { n: OS.i18n.num(c.left), total: OS.i18n.num(CFG.free.aiMessages) }) : _t('pro.aiWait', { t: waitText(c.resetAt - Date.now()) });
  }

  /* ---------- Google Play Billing ---------- */
  function service() {
    if (!inPlay()) return Promise.reject(new Error('no-play'));
    if (!svcP) svcP = window.getDigitalGoodsService(CFG.billing).catch(function (e) { svcP = null; throw e; });
    return svcP;
  }
  function loadDetails() {
    return service().then(function (s) { return s.getDetails(Object.keys(CFG.ids).map(function (k) { return CFG.ids[k]; })); }).then(function (list) {
      (list || []).forEach(function (d) { details[d.itemId] = d; }); return details;
    }).catch(function () { return details; });
  }
  function priceOf(id) {
    var d = details[id]; if (!d || !d.price) return '';
    try { return new Intl.NumberFormat(OS.i18n.lang, { style: 'currency', currency: d.price.currency }).format(+d.price.value); } catch (e) { return d.price.value + ' ' + d.price.currency; }
  }
  function planOf(itemId) { var k = Object.keys(CFG.ids).filter(function (x) { return CFG.ids[x] === itemId; })[0]; return k || ''; }
  /* optional server check: Google confirms the purchase, Supabase remembers it, so Pro follows the account and ends on refund or expiry */
  function serverSend(p) {
    if (!CFG.serverVerify || !OS.sync || !OS.sync.user || !OS.sync.user() || !p || !p.purchaseToken) return Promise.resolve();
    return OS.sync.call('/functions/v1/verify-play', { method: 'POST', body: { token: p.purchaseToken, productId: p.itemId } }).catch(function () { /* try again next time */ });
  }
  function signed() { return !!(OS.sync && OS.sync.user && OS.sync.user()); }
  /* serverRecheck: asks the server to look at the purchase it already stores, so a refund or an ended subscription is noticed even when Play no longer lists it */
  function serverRecheck() {
    if (!CFG.serverVerify || !signed()) return Promise.resolve();
    return OS.sync.call('/functions/v1/verify-play', { method: 'POST', body: { recheck: true } }).catch(function () { /* try again next time */ });
  }
  function serverPull() {
    if (!CFG.serverVerify || !OS.sync || !OS.sync.user || !OS.sync.user()) return Promise.resolve();
    return OS.sync.call('/rest/v1/pro_entitlements?select=plan,active,expires_at').then(function (rows) {
      var r = rows && rows[0];
      if (!r) { jset(KEY, { on: false, plan: '', at: 0, checked: Date.now(), srv: 1 }); OS.emit && OS.emit('pro'); return; }
      var live = r.active && (!r.expires_at || Date.parse(r.expires_at) > Date.now());
      jset(KEY, live ? { on: true, plan: r.plan, at: st().at || Date.now(), checked: Date.now(), srv: 1 } : { on: false, plan: '', at: 0, checked: Date.now(), srv: 1 });
      OS.emit && OS.emit('pro');
    }).catch(function () { /* offline: keep what we have */ });
  }
  function ack(list) { list.forEach(function (p) { service().then(function (s2) { return s2.acknowledge(p.purchaseToken, 'onetime'); }).catch(function () { /* already acknowledged */ }); }); }
  function refresh() {
    if (CFG.serverVerify) {
      /* strict: Play lists what the user owns, the server asks Google, and only the server's saved answer turns Pro on */
      if (!signed()) return Promise.resolve(is());
      if (!inPlay()) return serverPull().then(is);
      return service().then(function (s) { return s.listPurchases(); }).then(function (list) {
        var mine = (list || []).filter(function (p) { return planOf(p.itemId); });
        return Promise.all(mine.length ? mine.map(serverSend) : [serverRecheck()]).then(serverPull).then(function () { if (is()) ack(mine); return is(); });
      }).catch(function () { return is(); });
    }
    serverPull();
    if (!inPlay()) return Promise.resolve(is());
    return service().then(function (s) { return s.listPurchases(); }).then(function (list) {
      var mine = (list || []).filter(function (p) { return planOf(p.itemId); });
      mine.forEach(serverSend);
      if (mine.length) {
        var best = mine.filter(function (p) { return planOf(p.itemId) === 'lifetime'; })[0] || mine[0];
        jset(KEY, { on: true, plan: planOf(best.itemId), at: (st().at || Date.now()), checked: Date.now() });
        ack(mine);
      } else jset(KEY, { on: false, plan: '', at: 0, checked: Date.now() });
      OS.emit && OS.emit('pro'); return is();
    }).catch(function () { return is(); });
  }
  function buy(plan) {
    var id = CFG.ids[plan];
    if (!inPlay()) { U.toast(_t('pro.onlyPlay')); return Promise.resolve(false); }
    if (CFG.serverVerify && !signed()) { U.toast(_t('pro.needSignIn')); try { OS.sync.signIn(); } catch (e) { /* ignore */ } return Promise.resolve(false); }
    return service().then(function () {
      var req = new PaymentRequest([{ supportedMethods: CFG.billing, data: { sku: id } }], { total: { label: 'Total', amount: { currency: 'USD', value: '0' } } });
      return req.show();
    }).then(function (res) {
      var tok = res.details && res.details.purchaseToken;
      return res.complete('success').then(function () { return service(); }).then(function (s) { return tok ? s.acknowledge(tok, 'onetime') : null; }).catch(function () { /* acknowledged on refresh */ });
    }).then(function () { return refresh(); }).then(function (on) { if (on) { U.toast(_t('pro.thanks')); OS.render(); } return on; })
      .catch(function (e) { if (e && e.name !== 'AbortError') U.toast(_t('pro.buyFail')); return false; });
  }

  /* ---------- paywall ---------- */
  var PERKS = ['pro.p.unlimited', 'pro.p.stats', 'pro.p.pomo', 'pro.p.widgets', 'pro.p.ai', 'pro.p.mind', 'pro.p.pages', 'pro.p.library', 'pro.p.export'];
  function badge() { return h('span', { class: 'pro-b', text: 'PRO' }); }
  function paywall(reason) {
    var why = { project: _t('pro.r.project', { n: OS.i18n.num(CFG.free.projects) }), habit: _t('pro.r.habit', { n: OS.i18n.num(CFG.free.habits) }), stats: _t('pro.r.stats'), pomo: _t('pro.r.pomo'), widgets: _t('pro.r.widgets'), export: _t('pro.r.export'), tpl: _t('pro.r.tpl'), library: _t('pro.r.library'), brain: _t('pro.r.brain'), mind: _t('pro.r.mind'), ai: _t('pro.r.ai'), page: _t('pro.r.page', { n: OS.i18n.num(CFG.free.pages) }), topics: _t('pro.r.topics'), aifmt: _t('pro.r.aifmt') }[reason] || '';
    var box = h('div', { class: 'pro' }), dlg;
    box.append(h('div', { class: 'pro-hero' }, h('div', { class: 'pro-logo', 'aria-hidden': 'true', text: '✦' }), h('h2', { text: _t('pro.title') }), h('p', { class: 'muted', text: why || _t('pro.sub') })));
    var ul = h('ul', { class: 'pro-perks' }); PERKS.forEach(function (k) { ul.append(h('li', {}, h('i', { 'aria-hidden': 'true', text: '✓' }), h('span', { text: _t(k, { p: OS.i18n.num(CFG.free.projects), h: OS.i18n.num(CFG.free.habits), g: OS.i18n.num(CFG.free.pages) }) }))); });
    box.append(ul);
    var plans = h('div', { class: 'pro-plans' });
    function card(k, title, sub, tag) {
      var pr = priceOf(CFG.ids[k]);
      var b = h('button', { type: 'button', class: 'pro-plan' + (k === 'yearly' ? ' best' : ''), onclick: function () { b.disabled = true; buy(k).then(function (on) { b.disabled = false; if (on && dlg) dlg.close(); }); } },
        tag ? h('em', { text: tag }) : null, h('b', { text: title }), h('strong', { class: 'pro-price', text: pr || (inPlay() ? '…' : '—') }), h('small', { class: 'muted', text: sub }));
      return b;
    }
    plans.append(card('yearly', _t('pro.yearly'), _t('pro.yearlySub'), _t('pro.best')), card('monthly', _t('pro.monthly'), _t('pro.monthlySub')), card('lifetime', _t('pro.lifetime'), _t('pro.lifetimeSub')));
    box.append(plans);
    if (!inPlay()) box.append(h('p', { class: 'pro-note' }, _t('pro.web'), ' ', h('a', { href: 'https://play.google.com/store/apps/details?id=' + CFG.packageId, target: '_blank', rel: 'noopener noreferrer', text: 'Google Play' })));
    else loadDetails().then(function () { if (!plans.isConnected) return; var np = h('div', { class: 'pro-plans' }); plans.replaceWith(np); plans = np; np.append(card('yearly', _t('pro.yearly'), _t('pro.yearlySub'), _t('pro.best')), card('monthly', _t('pro.monthly'), _t('pro.monthlySub')), card('lifetime', _t('pro.lifetime'), _t('pro.lifetimeSub'))); });
    box.append(h('div', { class: 'pro-foot' }, h('button', { type: 'button', class: 'btn', onclick: function () { refresh().then(function (on) { U.toast(on ? _t('pro.restored') : _t('pro.noPurchase')); if (on && dlg) { dlg.close(); OS.render(); } }); } }, _t('pro.restore')),
      h('small', { class: 'muted', text: _t('pro.terms') })));
    dlg = U.modal('', box, [], { wide: false });
    return dlg;
  }

  /* ---------- the settings card ---------- */
  function card() {
    var on = is(), s = st(), c = CFG.free, box = h('div', { class: 'pro-card' });
    box.append(h('div', { class: 'pro-state ' + (on ? 'on' : '') }, h('b', { text: on ? '✦ ' + _t('pro.active') + (s.plan ? ' · ' + _t('pro.' + s.plan) : '') : _t('pro.free') }), h('small', { class: 'muted', text: on ? _t('pro.activeSub') : _t('pro.freeSub', { p: OS.i18n.num(c.projects), h: OS.i18n.num(c.habits), a: OS.i18n.num(c.aiMessages), t: OS.i18n.num(c.aiHours) }) })));
    var use = h('div', { class: 'pro-use' });
    use.append(h('span', { class: 'tag', text: _t('pro.useProjects', { n: OS.i18n.num(S().projects.length), max: on ? '∞' : OS.i18n.num(c.projects) }) }), h('span', { class: 'tag', text: _t('pro.useHabits', { n: OS.i18n.num(S().habits.length), max: on ? '∞' : OS.i18n.num(c.habits) }) }), h('span', { class: 'tag', text: aiLeftText() }));
    box.append(use);
    box.append(h('div', { class: 'row' }, on ? (s.plan === 'lifetime' || owner() ? null : h('a', { class: 'btn', href: CFG.manage, target: '_blank', rel: 'noopener noreferrer', text: _t('pro.manage') })) : h('button', { type: 'button', class: 'btn primary', onclick: function () { paywall(); } }, '✦ ' + _t('pro.upgrade')), h('button', { type: 'button', class: 'btn', onclick: function () { refresh().then(function (r) { U.toast(r ? _t('pro.restored') : _t('pro.noPurchase')); OS.render(); }); } }, _t('pro.restore'))));
    return OS.ui.card(_t('pro.title'), box);
  }

  OS.pro = { owner: owner, is: is, can: can, gate: gate, paywall: paywall, badge: badge, card: card, refresh: refresh, aiCheck: aiCheck, aiUse: aiUse, aiLeftText: aiLeftText, waitText: waitText, config: CFG, inPlay: inPlay, locked: function (k, el) { return el; } };
  refresh();
  if (OS.on) OS.on('syncstate', function () { if (CFG.serverVerify) serverPull(); });
  doc.addEventListener('visibilitychange', function () { if (doc.visibilityState === 'visible' && inPlay()) refresh(); });
})();
