// The single-file editor stays available even when Pages is temporarily down.
const CACHE = 'polycraft-v26';
const scope = new URL(self.registration.scope);
const shell = new URL('index.html', scope).href;
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll([
    shell, './manifest.webmanifest', './icon-192.png', './icon-512.png', './icon-180.png',
  ])).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys
    .filter(key => key.startsWith('polycraft-v') && key !== CACHE)
    .map(key => caches.delete(key)))).then(() => self.clients.claim()));
});

async function navigate(request) {
  let response;
  try {
    response = await fetch(request);
  } catch (error) {
    const offline = await caches.match(shell, {cacheName:CACHE});
    if (offline) return offline;
    throw error;
  }
  if (!response.ok || !response.headers.get('content-type')?.includes('text/html')) {
    return await caches.match(shell, {cacheName:CACHE}) || response;
  }
  // Storage pressure should never prevent a successful online launch.
  try {
    const cache = await caches.open(CACHE);
    await cache.put(shell, response.clone());
  } catch {}
  return response;
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || !request.url.startsWith(scope.href)) return;
  const path = new URL(request.url).pathname.slice(scope.pathname.length);
  if (request.mode === 'navigate') {
    if (!path || path === 'index.html') event.respondWith(navigate(request));
    return;
  }
  // Don't cache update probes, user imports or unrelated same-origin resources.
  if (!/^(manifest\.webmanifest|icon-(180|192|512)\.png|assets\/[^/]+)$/.test(path)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(request);
    if (hit) return hit;
    const response = await fetch(request);
    if (response.ok) {
      try { await cache.put(request, response.clone()); } catch {}
    }
    return response;
  })());
});
