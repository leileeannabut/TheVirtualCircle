// Only shows the owner's donation alerts. It stores no pages and changes nothing else about the site.
self.addEventListener('push', (e) => e.waitUntil(self.registration.showNotification('New donation to check', { body: 'A member says they sent a donation. Tap to see it.', icon: '/icon-192.png', badge: '/icon-192.png', tag: 'donation', renotify: true })));
self.addEventListener('notificationclick', (e) => { e.notification.close(); e.waitUntil(self.clients.openWindow('/admin.html')); });
