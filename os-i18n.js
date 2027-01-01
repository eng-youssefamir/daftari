/* os-i18n.js — central translation system for Daftari.
   Loaded first, synchronously, from <head>. It
   1. decides the language (saved choice -> browser language -> English),
   2. sets <html lang dir> before anything is painted,
   3. loads os-lang-<code>.js (and os-lang-en.js as the fallback) with document.write so the dictionaries exist before the app scripts run,
   4. exposes OS.i18n and the global _t(key, params) used by every module.

   Add a language: create os-lang-xx.js (copy os-lang-en.js, translate the values), add ONE line to LANGS below,
   and add the file name to ASSETS in sw.js. Nothing else changes. */
(function () {
  'use strict';
  /* code -> endonym (always shown in its own script), text direction, BCP-47 locale used by Intl */
  var LANGS = {
    ar: { name: 'العربية', dir: 'rtl', loc: 'ar-u-nu-latn' },
    en: { name: 'English', dir: 'ltr', loc: 'en' },
    es: { name: 'Español', dir: 'ltr', loc: 'es' },
    fr: { name: 'Français', dir: 'ltr', loc: 'fr' },
    de: { name: 'Deutsch', dir: 'ltr', loc: 'de' },
    pt: { name: 'Português', dir: 'ltr', loc: 'pt' }
  };
  var KEY = 'ya-lang', FALLBACK = 'en';           /* not "ya-os-*": wiping local data must not reset the language */
  var OS = window.OS = window.OS || {};
  var D = window.OS_LANG = window.OS_LANG || {};   /* dictionaries register themselves here: OS_LANG.es = { key: 'text' } */

  function saved() { try { var v = localStorage.getItem(KEY); return v && LANGS[v] ? v : ''; } catch (e) { return ''; } }
  function detect() {
    var list = (navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || '']);
    for (var i = 0; i < list.length; i++) { var c = String(list[i] || '').toLowerCase().split('-')[0]; if (LANGS[c]) return c; }
    return FALLBACK;
  }
  var lang = saved() || FALLBACK;   /* a fresh install always starts in English; the user picks another language in Settings */
  var meta = LANGS[lang], loc = meta.loc, dir = meta.dir;

  var root = document.documentElement;
  root.lang = lang; root.dir = dir;

  /* the dictionaries: same version tag as this file so a new release never mixes old and new texts */
  var q = ''; try { var me = document.currentScript; q = me && /\?.*$/.test(me.src) ? me.src.replace(/^[^?]*/, '') : ''; } catch (e) { }
  [lang === FALLBACK ? '' : lang, FALLBACK].forEach(function (c) { if (c) document.write('<script src="os-lang-' + c + '.js' + q + '"><\/script>'); });

  /* ---------- translate ---------- */
  var PR = {};
  function plural(code) { try { return PR[code] || (PR[code] = new Intl.PluralRules(LANGS[code].loc.split('-u-')[0])); } catch (e) { return { select: function (n) { return n === 1 ? 'one' : 'other'; } }; } }
  function pick(v, params) {
    if (v && typeof v === 'object') {   /* { p: 'n', one: '…', other: '…' } — chosen by the plural rule of the language */
      var n = params && params[v.p]; n = typeof n === 'number' ? n : parseFloat(n);
      var cat = isNaN(n) ? 'other' : plural(lang).select(n);
      return v[cat] != null ? v[cat] : (v.other != null ? v.other : '');
    }
    return v;
  }
  function t(key, params) {
    var s = D[lang] && D[lang][key]; if (s == null) s = D[FALLBACK] && D[FALLBACK][key];
    if (s == null) return String(key);
    s = pick(s, params);
    if (params) s = String(s).replace(/\{([A-Za-z][A-Za-z0-9_]*)\}/g, function (m, k) { return params[k] == null ? '' : String(params[k]); });
    return s;
  }
  window._t = t;

  /* ---------- Intl helpers ---------- */
  var cache = {};
  function dtf(o) { var k = 'd' + JSON.stringify(o); return cache[k] || (cache[k] = new Intl.DateTimeFormat(loc, o)); }
  function nf(o) { var k = 'n' + JSON.stringify(o || {}); return cache[k] || (cache[k] = new Intl.NumberFormat(loc, o)); }
  function num(n, dec) { if (n == null || isNaN(n)) return ''; return nf(dec == null ? {} : { minimumFractionDigits: dec, maximumFractionDigits: dec }).format(n); }
  function date(d, o) { return dtf(o || { day: 'numeric', month: 'short', year: 'numeric' }).format(d instanceof Date ? d : new Date(d)); }
  var DAYS = [], DAYS_S = [], MONTHS = [], MONTHS_S = [], i;
  for (i = 0; i < 7; i++) { var wd = new Date(2023, 0, 1 + i); DAYS.push(dtf({ weekday: 'long' }).format(wd)); DAYS_S.push(lang === 'ar' ? DAYS[i].replace(/^ال/, '') : dtf({ weekday: 'short' }).format(wd)); }
  for (i = 0; i < 12; i++) { var mo = new Date(2023, i, 1); MONTHS.push(dtf({ month: 'long' }).format(mo)); MONTHS_S.push(dtf({ month: 'short' }).format(mo)); }

  /* ---------- static markup: data-i18n="key" (text), data-i18n-ph (placeholder), data-i18n-title, data-i18n-aria (aria-label) ---------- */
  function apply(scope) {
    var r = scope || document;
    [['data-i18n', function (el, v) { el.textContent = v; }], ['data-i18n-ph', function (el, v) { el.setAttribute('placeholder', v); }],
     ['data-i18n-title', function (el, v) { el.setAttribute('title', v); }], ['data-i18n-aria', function (el, v) { el.setAttribute('aria-label', v); }]
    ].forEach(function (p) { [].forEach.call(r.querySelectorAll('[' + p[0] + ']'), function (el) { p[1](el, t(el.getAttribute(p[0]))); }); });
  }
  function title() { try { document.title = 'Daftari'; } catch (e) { } }
  try { var de = document.documentElement; if (navigator.webdriver || sessionStorage.getItem('ya-splash') || /[?&]nosplash/.test(location.search)) de.classList.add('nosplash'); if (/[?&]splash\b/.test(location.search)) de.classList.remove('nosplash'); } catch (e) { }
  title();                                     /* the tab title always carries the app name of the current language */
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { apply(); title(); }); else { apply(); title(); }

  function setLang(code) {     /* '' or 'auto' = follow the browser again. The page reloads so every module rebuilds its texts. */
    try { if (!code || code === 'auto') localStorage.removeItem(KEY); else if (LANGS[code]) localStorage.setItem(KEY, code); } catch (e) { }
    location.reload();
  }

  OS.i18n = {
    lang: lang, dir: dir, locale: loc, rtl: dir === 'rtl', fallback: FALLBACK, langs: LANGS, auto: !saved(),
    t: t, apply: apply, setLang: setLang, num: num, date: date, DAYS: DAYS, DAYS_S: DAYS_S, MONTHS: MONTHS, MONTHS_S: MONTHS_S,
    dtf: dtf, nf: nf,
    /* a single call for the most common date shapes */
    weekdayOf: function (d) { return DAYS[(d instanceof Date ? d : new Date(d)).getDay()]; }
  };
})();
