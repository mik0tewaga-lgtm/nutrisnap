/**
 * NutriSnap Service Worker — オフライン対応 & 高速起動キャッシュ
 */
const CACHE_NAME = 'nutrisnap-cache-v57';
const APP_SHELL = [
  './',
  './index.html',
  './styles.css',
  './manifest.json',
  './js/foodDb.js',
  './js/exerciseDb.js',
  './js/nutrition.js',
  './js/storage.js',
  './js/productSearch.js',
  './js/barcodeScanner.js',
  './js/aiService.js',
  './js/customMenus.js',
  './js/app.js',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.all(
        APP_SHELL.map((url) =>
          fetch(new Request(url, { cache: 'no-cache' }))
            .then((res) => {
              if (res && res.status === 200) {
                return cache.put(url, res);
              }
            })
            .catch(() => {})
        )
      )
    )
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // Gemini API / Open Food Facts API 等への通信は常にネットワーク優先（キャッシュしない）
  if (
    (url.hostname.includes('googleapis.com') && !url.hostname.includes('fonts.')) ||
    url.hostname.includes('openfoodfacts.org')
  ) {
    return;
  }

  // Google Fonts はキャッシュしつつバックグラウンド更新
  if (url.hostname.includes('fonts.googleapis.com') || url.hostname.includes('fonts.gstatic.com')) {
    event.respondWith(
      caches.match(req).then((cached) => {
        const networkFetch = fetch(req)
          .then((res) => {
            if (res && res.status === 200) {
              const copy = res.clone();
              caches.open(CACHE_NAME).then((c) => c.put(req, copy));
            }
            return res;
          })
          .catch(() => cached);
        return cached || networkFetch;
      })
    );
    return;
  }

  // 同一オリジンのアプリ本体: ネットワーク優先（HTTPキャッシュを無視して最新取得）、オフライン時はキャッシュにフォールバック
  if (url.origin === self.location.origin) {
    event.respondWith(
      fetch(req, { cache: 'no-cache' })
        .then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() =>
          caches.match(req).then((cached) => cached || caches.match('./index.html'))
        )
    );
  }
});
