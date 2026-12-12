/// <reference lib="webworker" />
import { clientsClaim } from 'workbox-core';
import { ExpirationPlugin } from 'workbox-expiration';
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import { CacheFirst, NetworkFirst, StaleWhileRevalidate } from 'workbox-strategies';

declare let self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Array<{ url: string; revision: string | null }>;
};

// Claim open tabs once activated; wait for explicit SKIP_WAITING message so forms aren't disrupted unexpectedly
clientsClaim();
cleanupOutdatedCaches();

precacheAndRoute(self.__WB_MANIFEST || []);

// Handle user-triggered update from AppShell / Settings
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    void self.skipWaiting();
  }
});

// SPA Navigation offline fallback (never intercept /api/*)
try {
  const navHandler = createHandlerBoundToURL('/index.html');
  registerRoute(
    new NavigationRoute(navHandler, {
      denylist: [/^\/api\//],
    })
  );
} catch {
  // In dev mode without precached /index.html, fall back cleanly via NetworkFirst
  registerRoute(
    ({ request, url }) => request.mode === 'navigate' && !url.pathname.startsWith('/api/'),
    new NetworkFirst({
      cacheName: 'naseej-pages-v1',
      networkTimeoutSeconds: 4,
    })
  );
}

// Cache Google Fonts stylesheets & font files
registerRoute(
  ({ url }) => url.origin === 'https://fonts.googleapis.com',
  new StaleWhileRevalidate({
    cacheName: 'naseej-font-css-v1',
    plugins: [new ExpirationPlugin({ maxEntries: 10, maxAgeSeconds: 30 * 24 * 60 * 60 })],
  })
);

registerRoute(
  ({ url }) => url.origin === 'https://fonts.gstatic.com',
  new CacheFirst({
    cacheName: 'naseej-font-files-v1',
    plugins: [new ExpirationPlugin({ maxEntries: 30, maxAgeSeconds: 365 * 24 * 60 * 60 })],
  })
);

// Cache-first for static app icons, unbundled src/assets images, and public branding assets
registerRoute(
  ({ url, request }) =>
    url.origin === self.location.origin &&
    (request.destination === 'image' ||
      request.destination === 'font' ||
      url.pathname.startsWith('/src/assets/') ||
      url.pathname.startsWith('/assets/') ||
      url.pathname.startsWith('/api/files/uploads/school_branding/')),
  new CacheFirst({
    cacheName: 'naseej-static-media-v1',
    plugins: [
      new ExpirationPlugin({
        maxEntries: 80,
        maxAgeSeconds: 30 * 24 * 60 * 60,
        purgeOnQuotaError: true,
      }),
    ],
  })
);

// Web Push Notification listener
self.addEventListener('push', (event) => {
  let payload: {
    title?: string;
    body?: string;
    category?: string;
    section?: string;
    url?: string;
    tag?: string;
    relatedId?: number | null;
  } = {};

  if (event.data) {
    try {
      payload = event.data.json();
    } catch {
      payload = { body: event.data.text() };
    }
  }

  const title = payload.title || 'نسيج مدارس — مدرسة المتميزين';
  const body = payload.body || 'لديك إشعار مدرسي جديد.';
  const section = payload.section || 'dashboard';
  const url = payload.url || `/?section=${section}`;

  event.waitUntil(
    Promise.all([
      self.registration.showNotification(title, {
        body,
        icon: '/pwa-192x192.png',
        badge: '/pwa-192x192.png',
        tag: payload.tag || `naseej-${payload.category || 'general'}-${payload.relatedId || '0'}`,
        dir: 'rtl',
        lang: 'ar',
        data: {
          url,
          section,
          category: payload.category || 'general',
          relatedId: payload.relatedId ?? null,
        },
      }),
      self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
        for (const client of clients) {
          client.postMessage({
            type: 'PUSH_RECEIVED',
            payload,
          });
        }
      }),
    ])
  );
});

// Open or focus app window to the target section on notification click
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = (event.notification.data || {}) as { url?: string; section?: string };
  const targetSection = data.section || 'dashboard';
  const targetUrl = new URL(data.url || `/?section=${targetSection}`, self.location.origin).toString();

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if (client.url.startsWith(self.location.origin)) {
          client.postMessage({
            type: 'NAVIGATE_SECTION',
            section: targetSection,
            url: targetUrl,
          });
          if ('focus' in client) {
            return client.focus();
          }
        }
      }
      return self.clients.openWindow(targetUrl);
    })
  );
});
