/// <reference lib="webworker" />
import { precacheAndRoute, cleanupOutdatedCaches } from 'workbox-precaching';

declare const self: ServiceWorkerGlobalScope & { __WB_MANIFEST: any };

cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST);
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

/* Avisos que llegan de Firebase Cloud Messaging */
self.addEventListener('push', (event) => {
  let p: any = {};
  try { p = event.data?.json() ?? {}; } catch { p = { notification: { title: 'LMDP', body: event.data?.text() } }; }
  const n = p.notification ?? {};
  const d = p.data ?? {};
  const title = n.title ?? d.title ?? 'LMDP';
  const body = n.body ?? d.body ?? '';
  const url = d.url ?? p.fcmOptions?.link ?? '';
  event.waitUntil(self.registration.showNotification(title, {
    body,
    icon: 'icons/icon-192.png',
    badge: 'icons/icon-192.png',
    tag: d.tag || undefined,
    data: { url },
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const hash = (event.notification.data?.url as string) || '#/';
  const target = new URL(self.registration.scope + hash).href;
  event.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of all) {
      if ('focus' in c) { await (c as WindowClient).focus(); (c as WindowClient).navigate(target).catch(() => {}); return; }
    }
    await self.clients.openWindow(target);
  })());
});
