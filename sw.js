/* НаталиОТ — офлайн-кэш PWA. Кэшируем только локальные файлы приложения. */
const CACHE = 'nataliot-pwa-1.3.0-r13';
const ASSETS = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './model.js',
  './seed.js',
  './wisdom.js',
  './docdata.js',
  './tutorial.js',
  './tutorial-steps.js',
  './manifest.webmanifest',
  './icons/icon-180.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-1024.png',
  './fonts/GolosText.ttf',
  './fonts/Oswald.ttf',
  './fonts/JetBrainsMono.ttf',
  './vendor/xlsx.full.min.js',
  './vendor/mammoth.browser.min.js',
  './vendor/pdf.min.js',
  './vendor/pdf.worker.min.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((response) => {
        if (response && response.ok) {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(req, copy)).catch(() => {});
        }
        return response;
      }).catch(() => {
        if (req.mode === 'navigate') return caches.match('./index.html');
        throw new Error('offline');
      });
    })
  );
});
