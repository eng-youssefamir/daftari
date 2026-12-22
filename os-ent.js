/* os-ent.js — entitlements (plans and permissions), prepared for the future and switched OFF.
   Today every feature is free: while ENFORCE is false, can() is always true and limit() is always Infinity, so nothing in the app changes.
   Later, a billing layer (for example Google Play Billing through a Trusted Web Activity) only has to call OS.ent.setPlan('pro')
   after it verifies a purchase on the server; features are gated by asking OS.ent.can('name') and limits by OS.ent.limit('name').
   Nothing here talks to a network or stores anything but the cached plan name ('ya-plan'). */
(function () {
  'use strict';
  var OS = window.OS = window.OS || {};
  var ENFORCE = false;                       /* flip to true only when paid plans exist */
  var KEY = 'ya-plan';                       /* not "ya-os-*": wiping local data must not forget a purchase */
  var PLANS = {
    free: { features: { sync: true, export: true, themes: true, ai: true, widgets: true }, limits: { projects: Infinity, aiMessagesPerDay: Infinity, snapshots: 3 } },
    pro:  { features: { sync: true, export: true, themes: true, ai: true, widgets: true }, limits: { projects: Infinity, aiMessagesPerDay: Infinity, snapshots: 30 } }
  };
  var plan = 'free', subs = [];
  try { var v = localStorage.getItem(KEY); if (v && PLANS[v]) plan = v; } catch (e) { /* ignore */ }
  function def() { return PLANS[plan] || PLANS.free; }
  OS.ent = {
    enforce: ENFORCE,
    plans: Object.keys(PLANS),
    plan: function () { return plan; },
    can: function (feature) { return !ENFORCE || !!def().features[feature]; },
    limit: function (name) { if (!ENFORCE) return Infinity; var l = def().limits[name]; return l == null ? Infinity : l; },
    /* run fn only when allowed; otherwise call denied(feature) so the caller can show an upgrade prompt later */
    gate: function (feature, fn, denied) { if (this.can(feature)) return fn(); if (denied) denied(feature); },
    setPlan: function (p) { if (!PLANS[p] || p === plan) return; plan = p; try { localStorage.setItem(KEY, p); } catch (e) { /* ignore */ } subs.forEach(function (f) { try { f(p); } catch (e) { /* ignore */ } }); },
    onChange: function (f) { if (typeof f === 'function') subs.push(f); }
  };
})();
