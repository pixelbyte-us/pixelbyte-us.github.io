const base = new URL('./', self.location.href);
const cacheName = `recording-delay:${base.pathname}:19`;
const assets = [
  'index.html', 'style.css', 'db-labs-logo.png', 'app.js', 'acoustic-math.js',
  'measurement-units.js', 'calculation-display.js', 'catalog.js', 'diagram.js', 'orchestra-view.js',
  'report.js', 'session-memory.js', 'manual.html', '../calculator-dev.js', '../calculator-dev.css',
].map((path) => new URL(path, base).href);
const assetURLs = new Set(assets);

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(cacheName).then((cache) =>
    cache.addAll(assets.map((url) => new Request(url, { cache: 'reload' })))));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys
    .filter((key) => key.startsWith(`recording-delay:${base.pathname}:`) && key !== cacheName)
    .map((key) => caches.delete(key)))));
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  url.search = '';
  const asset = request.mode === 'navigate' && url.href === base.href ? assets[0] : url.href;
  if (!assetURLs.has(asset)) return;
  event.respondWith(caches.open(cacheName).then(async (cache) => (await cache.match(asset)) ?? fetch(request)));
});
