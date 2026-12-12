/* ONKUR service worker: keeps the app and the offline scanner's files on the phone, so a farmer who
   opened the site once can still diagnose a photo without internet. Server API calls are never cached. */
const SHELL = 'onkur-shell-' + (new URL(self.location.href).searchParams.get('v') || '0');
const OFFLINE = 'onkur-offline';           // models, result cards, WebAssembly (URLs carry a content hash)
const FONTS = 'onkur-fonts';
// Some servers answer with "Vary: Origin"; a module script asks with an Origin header, so ignore Vary when matching
const MATCH = { ignoreVary: true };

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const res = await fetch('/precache.json', { cache: 'no-store' });
    const list = await res.json();
    const cache = await caches.open(SHELL);
    await cache.addAll(list.shell);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith('onkur-shell-') && name !== SHELL) await caches.delete(name);
    }
    try {   // drop model / card versions the current app no longer asks for
      const list = await (await fetch('/precache.json', { cache: 'no-store' })).json();
      const keep = new Set(list.offline.map((u) => new URL(u, self.location.origin).href));
      const cache = await caches.open(OFFLINE);
      for (const req of await cache.keys()) if (!keep.has(req.url)) await cache.delete(req, MATCH);
    } catch { /* offline right now: prune next time */ }
    await self.clients.claim();
  })());
});

async function cacheFirst(cacheName, request) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(request, MATCH);
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok && !(res.headers.get('content-type') || '').includes('text/html')) await cache.put(request, res.clone());
  return res;
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (url.origin === 'https://fonts.googleapis.com' || url.origin === 'https://fonts.gstatic.com') {
    event.respondWith(cacheFirst(FONTS, req).catch(() => Response.error()));
    return;
  }
  if (url.origin !== self.location.origin) return;              // the API server: always live

  if (req.mode === 'navigate') {                                // fresh page when online, saved copy when not
    event.respondWith(fetch(req).catch(async () => (await caches.match('/', { ignoreSearch: true, ignoreVary: true })) || Response.error()));
    return;
  }
  if (url.pathname.startsWith('/offline/')) {
    event.respondWith(cacheFirst(OFFLINE, req));
    return;
  }
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith((async () => (await caches.match(req, MATCH)) || cacheFirst(SHELL, req))());
    return;
  }
  event.respondWith((async () => {                              // other site files: saved copy, refreshed when online
    const cached = await caches.match(req, MATCH);
    const fresh = fetch(req).then(async (res) => {
      if (res.ok) await (await caches.open(SHELL)).put(req, res.clone());
      return res;
    }).catch(() => cached || Response.error());
    return cached || fresh;
  })());
});

/* Disease alerts: the server sends a notification when the weather favours a disease in the
   farmer's area (see backend/routes/alert_routes.py). Tapping it opens the weather tab. */
self.addEventListener('push', (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = { body: event.data && event.data.text() }; }
  event.waitUntil(self.registration.showNotification(data.title || 'অঙ্কুর সতর্কবার্তা', {
    body: data.body || '',
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    tag: data.tag || 'onkur-alert',
    renotify: true,
    lang: 'bn',
    data: { url: data.url || '/?tab=task3' },
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || '/', self.location.origin).href;
  event.waitUntil((async () => {
    const open = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of open) {
      if (new URL(c.url).origin === self.location.origin && 'focus' in c) {
        await c.focus();
        if ('navigate' in c) await c.navigate(target);
        return;
      }
    }
    await self.clients.openWindow(target);
  })());
});
