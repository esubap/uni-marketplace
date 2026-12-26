self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('notificationclick', (event) => {
  const data = event.notification.data || {};
  const notificationId = data.notificationId || null;
  const convId = data.convId || null;
  const baseUrl = data.url || '/';
  const action = event.action || '';
  event.notification.close();

  if (action === 'mark_read') {
    event.waitUntil(
      self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
        for (const client of clients) {
          client.postMessage({
            type: 'UNI_MARK_NOTIFICATION_READ',
            notificationId,
            convId,
          });
        }
      })
    );
    return;
  }

  const targetUrl =
    action === 'reply' && baseUrl.indexOf('/messages') !== -1
      ? baseUrl + (baseUrl.indexOf('?') !== -1 ? '&' : '?') + 'reply=1'
      : baseUrl;

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        client.postMessage({
          type: 'UNI_MARK_NOTIFICATION_READ',
          notificationId,
          convId,
        });
      }
      for (const client of clients) {
        if ('focus' in client) {
          client.focus();
          if ('navigate' in client) {
            client.navigate(targetUrl).catch(() => undefined);
          }
          return;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    })
  );
});
