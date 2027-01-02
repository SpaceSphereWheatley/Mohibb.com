/* Keeps the app, the item list and seen photos on the device, so the wardrobe
   can be browsed offline. Online, the network always wins except for photos,
   which never change once stored. */

const SHELL = 'wardrobe-shell-v1';
const DATA = 'wardrobe-data-v1'; // also named in api.js
const SHELL_FILES = [
  '/wardrobe/', '/wardrobe/style.css', '/wardrobe/app.js', '/wardrobe/api.js', '/wardrobe/images.js',
  '/wardrobe/vocabulary.js', '/wardrobe/zip.js', '/wardrobe/manifest.webmanifest', '/wardrobe/icon-192.png',
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(SHELL).then(c => c.addAll(SHELL_FILES.map(f => new Request(f, { cache: 'no-cache' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(names => Promise.all(names.filter(n => n.startsWith('wardrobe-') && n !== SHELL && n !== DATA).map(n => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

const storable = response => response.ok && response.type === 'basic';

async function networkFirst(request, cacheName, key, init) {
  const cache = await caches.open(cacheName);
  try {
    const response = await fetch(request, init);
    if (storable(response)) await cache.put(key, response.clone());
    return response;
  } catch (e) {
    const saved = await cache.match(key);
    if (!saved) throw e;
    const headers = new Headers(saved.headers);
    headers.set('x-from-cache', '1');
    return new Response(saved.body, { status: saved.status, headers });
  }
}

async function photo(request) {
  const cache = await caches.open(DATA);
  const saved = await cache.match(request.url);
  if (saved) return saved;
  const response = await fetch(request);
  if (storable(response)) await cache.put(request.url, response.clone());
  return response;
}

self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin) return;
  if (/^\/api\/wardrobe\/(me|items)$/.test(url.pathname)) {
    event.respondWith(networkFirst(request, DATA, url.pathname));
  } else if (url.pathname.startsWith('/api/wardrobe/photos/')) {
    event.respondWith(photo(request));
  } else if (url.pathname.startsWith('/wardrobe/')) {
    event.respondWith(networkFirst(request, SHELL, url.pathname, request.mode === 'navigate' ? undefined : { cache: 'no-cache' }));
  }
});
