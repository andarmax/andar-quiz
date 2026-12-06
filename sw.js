const CACHE_NAME = 'andar-quiz-shell-v12';
const CORE_ASSETS = [
  './',
  './index.html',
  './css/styles.css',
  './js/app.js',
  './js/builder.js',
  './js/evaluator.js',
  './js/quiz-engine.js',
  './js/sound.js',
  './js/storage.js',
  './js/unlockables.js',
  './sw.js',
  './data/questions-sd.json',
  './data/questions-smp.json',
  './data/questions-sma.json',
  './manifest.webmanifest',
  './assets/icons/icon-192.svg',
  './assets/icons/icon-512.svg',
  './assets/images/brand-mark.svg',
  './assets/images/sd/akar-tumbuhan.svg',
  './assets/images/sd/buah.svg',
  './assets/images/sd/legenda-peta.svg',
  './assets/images/sd/pecahan-20.svg',
  './assets/images/sd/pecahan.svg',
  './assets/images/sd/waktu.svg',
  './assets/images/smp/alveolus.svg',
  './assets/images/smp/kelajuan.svg',
  './assets/images/smp/persamaan.svg',
  './assets/images/smp/persegi.svg',
  './assets/images/smp/segitiga.svg',
  './assets/images/smp/termometer.svg',
  './assets/images/sma/akar-kuadrat.svg',
  './assets/images/sma/fungsi.svg',
  './assets/images/sma/hukum-ohm.svg',
  './assets/images/sma/kimia.svg',
  './assets/images/sma/lingkaran.svg',
  './assets/images/sma/natrium.svg',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(CORE_ASSETS))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys
        .filter((key) => key.startsWith('andar-quiz-shell-') && key !== CACHE_NAME)
        .map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request);
    }),
  );
});
