// LIFELOG — Progressive Web App Service Worker (Web Push Delivery)
// Privacy-first: handles minimal reminder payloads only and enforces safe same-origin routing.

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

function sanitizeRelativeUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return '/pulse';
  const trimmed = rawUrl.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\')) {
    return '/pulse';
  }
  return trimmed;
}

self.addEventListener('push', (event) => {
  let payload = {
    title: 'LIFELOG · LIFE PULSE',
    body: 'You have a scheduled reminder.',
    tag: 'lifelog-pulse-generic',
    url: '/pulse',
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      if (parsed && typeof parsed === 'object') {
        payload = {
          title:
            typeof parsed.title === 'string' && parsed.title.trim().length > 0
              ? parsed.title.trim().slice(0, 100)
              : payload.title,
          body:
            typeof parsed.body === 'string' && parsed.body.trim().length > 0
              ? parsed.body.trim().slice(0, 180)
              : payload.body,
          tag:
            typeof parsed.tag === 'string' && parsed.tag.trim().length > 0
              ? parsed.tag.trim().slice(0, 120)
              : payload.tag,
          url: sanitizeRelativeUrl(parsed.url),
        };
      }
    } catch {
      // Malformed push payload degrades gracefully to generic safe notification
    }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      tag: payload.tag,
      renotify: false,
      icon: '/icons/lifelog-icon.svg',
      badge: '/icons/lifelog-icon.svg',
      data: { url: payload.url },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetPath = sanitizeRelativeUrl(event.notification?.data?.url);
  const targetUrl = new URL(targetPath, self.location.origin).href;

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((windowClients) => {
        for (const client of windowClients) {
          if (client.url.startsWith(self.location.origin) && 'focus' in client) {
            if ('navigate' in client && typeof client.navigate === 'function') {
              return client.navigate(targetUrl).then(() => client.focus());
            }
            return client.focus();
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
        return undefined;
      })
  );
});
