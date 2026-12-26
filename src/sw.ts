/* Offline support. The build replaces the two placeholders with the published files and a version made from their contents. */
import { CACHE_PREFIX, staleCaches } from './offline';

declare const self: ServiceWorkerGlobalScope;
const FILES = JSON.parse('__OFFLINE_FILES__') as string[];
const CACHE = CACHE_PREFIX + '__OFFLINE_VERSION__';

self.addEventListener('install', (event) => {
  const keep = async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(FILES.map((file) => new Request(file, { cache: 'reload' })));
    await self.skipWaiting();
  };
  event.waitUntil(keep());
});

self.addEventListener('activate', (event) => {
  const tidy = async () => {
    await Promise.all(staleCaches(await caches.keys(), CACHE).map((name) => caches.delete(name)));
    await self.clients.claim();
  };
  event.waitUntil(tidy());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  const answer = async () => {
    const cache = await caches.open(CACHE);
    /* Servers may mark files as different for each origin, but here they never are */
    const kept = await cache.match(request.mode === 'navigate' ? './' : request, {
      ignoreSearch: true,
      ignoreVary: true,
    });
    return kept ?? fetch(request);
  };
  event.respondWith(answer());
});
