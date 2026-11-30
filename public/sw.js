const BASE = new URL(self.registration.scope).pathname;
const CACHE_NAME = 'smart-table-shell-v2';
const SHELL = [BASE, BASE + 'manifest.webmanifest', BASE + 'icons/smart-table.svg'];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/functions/') || url.pathname.startsWith('/rest/')) return;
  event.respondWith(fetch(request).then(response => {
    if (response.ok && (request.mode === 'navigate' || url.pathname.startsWith(BASE + 'assets/'))) {
      const copy = response.clone();
      event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.put(request, copy)));
    }
    return response;
  }).catch(() => request.mode === 'navigate' ? caches.match(BASE) : caches.match(request)));
});
self.addEventListener('push', event => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = { body: event.data?.text() || '' }; }
  event.waitUntil(self.registration.showNotification(data.title || 'SMART TABLE', {
    body: data.body || 'Your order has an update.',
    icon: BASE + 'icons/smart-table.svg',
    badge: BASE + 'icons/smart-table.svg',
    tag: data.tag || 'smart-table-order',
    data: { url: data.url || BASE },
    vibrate: [180, 70, 180]
  }));
});
self.addEventListener('notificationclick', event => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || BASE, self.location.origin).href;
  event.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(windows => {
    const existing = windows.find(client => client.url.startsWith(self.location.origin));
    return existing ? existing.focus().then(client => client.navigate(target)) : clients.openWindow(target);
  }));
});
