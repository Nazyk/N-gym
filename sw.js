// Мінімальний сервісний воркер: застосунок відкривається навіть без мережі.
// Дані — спершу з мережі (щоб бачити свіже), а якщо мережі немає — з кешу.
const CACHE = 'n-gym-v6';
const SHELL = [
  './',
  'index.html',
  'style.css',
  'app.js',
  'manifest.webmanifest',
  'lib/constants.js',
  'lib/dates.js',
  'lib/data.js',
  'lib/data-json.js',
  'lib/data-supabase.js',
  'lib/enrich.js',
  'config.js',
  'vendor/supabase.js',
  'lib/stats.js',
  'lib/payments.js',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/apple-touch-icon.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.addAll(SHELL))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  // Мережа першою, кеш як запасний варіант: код і дані завжди свіжі, коли є інтернет.
  e.respondWith(
    fetch(req)
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copy));
        return res;
      })
      .catch(() => caches.match(req).then((hit) => hit || caches.match('index.html'))),
  );
});
