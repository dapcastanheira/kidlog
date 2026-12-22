// KIDLOG service worker. It only shows notifications and opens the right
// screen when one is tapped; it never intercepts or caches page loads.

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

// Only in-app paths; a payload can never send someone to another site.
function inAppPath(url) {
  return typeof url === 'string' && /^\/(?![/\\])/.test(url) ? url : '/';
}

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    // Fall through: iPhone revokes permission if a push shows nothing.
  }
  event.waitUntil(
    self.registration.showNotification(data.title || 'KIDLOG', {
      body: data.body || '',
      icon: '/icon-192.png',
      badge: '/badge-96.png',
      tag: data.id,
      data: { url: inAppPath(data.url) },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = inAppPath(event.notification.data && event.notification.data.url);
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const open = windows.find((w) => w.visibilityState === 'visible') || windows[0];
      if (!open) return self.clients.openWindow(url);
      open.postMessage({ type: 'kidlog:open', url });
      return open.focus();
    })(),
  );
});
