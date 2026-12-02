// a service worker

// Caches pages and assets
// Can allow limited offline loading
// Updates cached files
// Intercepts browser requests
// Helps support PWA behavior
const CACHE_NAME = 'webtalk-v11';
const ASSETS = [
  '/',
  '/index.html',
  '/create.html',
  '/homePage.html',
  '/forgot.html',
  '/reset.html',
  '/privacy.html',
  '/terms.html',
  '/404.html',
  '/site.webmanifest',
  // '/css/homepage.css',
  // '/css/LoginCreate.css',
  '/images/favicon_io/favicon.ico',
  '/images/favicon_io/android-chrome-192x192.png',
  '/images/favicon_io/android-chrome-512x512.png'

  // '/src/homePage.js',
  // '/src/account/account.js',
  // '/src/account/loginEmail.js',
  // '/src/account/loginGoogle.js',
  // '/src/account/registerEmail.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => Promise.all(
      cacheNames
        .filter((cacheName) => cacheName !== CACHE_NAME)
        .map((cacheName) => caches.delete(cacheName))
    )).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') {
    return;
  }

  const requestUrl = new URL(event.request.url);

  // leaves supbase and signed file requests to the normal network
  if(requestUrl.origin !== self.location.origin) {
    return;
  }

  // cache only pages and static frontend assets.
  const cacheableDestinations = [ 'document', 'style', 'script', 'image', 'font'];

  if(!cacheableDestinations.includes(event.request.destination)) {
    return;
  }

  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if(response && response.ok) {
          const responseClone = response.clone();

          caches.open(CACHE_NAME).then((cache) => {
            cache.put(event.request, responseClone);
          });
        }

        return response;
      })
      .catch(() => caches.match(event.request))
  );
});
