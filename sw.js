/* sw.js — Service Worker for Daftari (os.html) only.
   Lives in its own repository and is registered with scope /daftari/os.html, so it never controls the public site's pages at all.
   It handles ONLY these files of this site: os.html, os.css, os-*.js, manifest.json, the app icons (icon-*.png, maskable-*.png, apple-touch-icon.png).
   Everything else (data.js, posts/*, admin.html, the public pages, Supabase, AI providers, fonts) is never touched:
   the worker does not call respondWith for it, so the browser fetches it normally and you always see your latest live edits.
   To force every device to update: change CACHE_NAME below (and redeploy). */
const CACHE_NAME = 'daftari-v10';
/* dictionaries are loaded by os-i18n.js with document.write, so they are not visible in os.html: list them here (add a code when you add os-lang-xx.js) */
const LANGS = ['ar', 'en', 'es', 'fr', 'de', 'pt'];
/* works from any folder (a project site such as /daftari/ or the domain root): every path is relative to where sw.js lives */
const BASE = new URL('./', self.location).pathname;
const OWN = /^(os\.html|os\.css|os-[a-z0-9-]+\.js|manifest\.json|(?:icon|maskable)-\d+\.png|apple-touch-icon\.png)$/;
const PAGE = BASE + 'os.html';

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE_NAME);
    const res = await fetch(PAGE, { cache: 'reload' });
    if (!res.ok) throw new Error('os.html ' + res.status);
    const html = await res.clone().text();
    const urls = new Set([BASE + 'manifest.json', BASE + 'icon-192.png', BASE + 'icon-512.png']);
    (html.match(/(?:src|href)="([^"]+)"/g) || []).forEach(m => {
      const v = m.replace(/^(?:src|href)="/, '').replace(/"$/, '');
      if (/^(os\.css|os-[a-z0-9-]+\.js)(\?|$)/.test(v)) urls.add(BASE + v);
      const q = /^os-i18n\.js(\?.*)$/.exec(v);
      if (q) LANGS.forEach(l => urls.add(BASE + 'os-lang-' + l + '.js' + q[1]));   /* same ?v= as the engine, which appends it to every dictionary */
    });
    await c.put(PAGE, res);
    await Promise.all([...urls].map(u => c.add(new Request(u, { cache: 'reload' })).catch(() => { })));
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.startsWith('daftari-') && k !== CACHE_NAME).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', e => {
  const d = e.data || {};
  if (d.type === 'SKIP_WAITING') self.skipWaiting();
  else if (d.type === 'notify') {
    e.waitUntil(self.registration.showNotification(d.title || 'Daftari', {
      body: d.body || '', tag: d.tag || 'daftari-pomo', renotify: true, lang: d.lang || 'en', dir: d.dir || 'auto',
      icon: BASE + 'icon-192.png', badge: BASE + 'icon-192.png', data: { url: d.url || PAGE + '#pomodoro' }
    }));
  }
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || PAGE + '#pomodoro';
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of all) { if (new URL(c.url).pathname === PAGE) { try { await c.focus(); } catch (x) { /* ignore */ } return; } }
    await self.clients.openWindow(url);
  })());
});

function withTimeout(p, ms) { return Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('timeout')), ms))]); }

self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (u.origin !== self.location.origin || u.pathname.indexOf(BASE) !== 0 || !OWN.test(u.pathname.slice(BASE.length))) return;   // not ours: leave it to the browser
  if (u.pathname === PAGE) {
    /* network first; the cached copy is only a fallback when offline or very slow */
    e.respondWith((async () => {
      const c = await caches.open(CACHE_NAME);
      try {
        const res = await withTimeout(fetch(PAGE, { cache: 'no-cache', credentials: 'same-origin' }), 6000);   /* revalidate: never serve a copy from the browser's HTTP cache */
        if (res && res.ok) c.put(PAGE, res.clone());
        return res;
      } catch (err) {
        return (await c.match(PAGE)) || new Response('<meta charset="utf-8"><body dir="auto" style="font-family:sans-serif;padding:2rem">Daftari is offline and this page is not saved on this device yet. Connect once and reload.</body>', { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
      }
    })());
    return;
  }
  /* versioned assets (?v=...): cache first, since a new version has a new URL */
  e.respondWith((async () => {
    const c = await caches.open(CACHE_NAME);
    const hit = await c.match(r);
    if (hit) return hit;
    try {
      const res = await fetch(r);
      if (res && res.ok) c.put(r, res.clone());
      return res;
    } catch (err) {
      const any = await c.match(r, { ignoreSearch: true });
      if (any) return any;
      throw err;
    }
  })());
});
