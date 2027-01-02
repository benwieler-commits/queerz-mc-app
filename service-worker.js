const CACHE_PREFIX = 'queerz-mc-v';
const CACHE_NAME = CACHE_PREFIX + '2.2.0-r19';
const urlsToCache = [
  './',
  './index.html',
  './arc.js',
  './dashboard.js',
  './desk.js',
  './downtime.js',
  './encounters.js',
  './round.js',
  './rulings.js',
  './weakness.js',
  './shared/inbox.js',
  './shared/chapters.js',
  './shared/chapter-library.js',
  './shared/actions.js',
  './shared/burnout.js',
  './shared/downtime.js',
  './shared/evolution.js',
  './shared/jump.js',
  './shared/move-rewards.js',
  './shared/online.css',
  './shared/progression.js',
  './campaigns/catalog.json',
  './campaigns/campaign-chapter1-kaylin-vale.json',
  './campaigns/jesters-last-laugh-campaign.json',
  './campaigns/the-champions-last-stand-campaign.json',
  './campaigns/the-moguls-empire-campaign.json',
  './campaigns/the-professors-prescription-campaign.json',
  './campaigns/the-titans-domain-campaign.json',

  './app.js',
  './styles.css',
  './campaign-manager-mc.js',
  './table-session.js',
  './firebase-config.js',
  './firebase-broadcast.js',
  './quick-awards.js',
  './music-cue.js',
  './sound.js',
  './stage.js',
  './manifest.json'
];

// Install event - cache resources
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => {
        console.log('Opened cache');
        // Install matching HTML and modules even with a warm HTTP cache.
        return cache.addAll(urlsToCache.map(path =>
          new Request(new URL(path, self.registration.scope), { cache: 'reload' })));
      })
  );
  // Force the waiting service worker to become the active service worker
  self.skipWaiting();
});

// Fetch event - serve from cache, fallback to network
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || !url.href.startsWith(self.registration.scope)) return;
  // Campaign data may be revised without an app release.
  if(url.href.startsWith(self.registration.scope+'campaigns/') && url.pathname.endsWith('.json')){
    event.respondWith((async()=>{
      const cache=await caches.open(CACHE_NAME);
      try{
        const fresh=await fetch(event.request,{cache:'no-cache'});
        if(fresh.ok && fresh.type==='basic')await cache.put(event.request,fresh.clone()).catch(()=>{});
        return fresh;
      }catch{return (await cache.match(event.request))||Response.error();}
    })());
    return;
  }
  event.respondWith(
    caches.open(CACHE_NAME).then(cache => cache.match(event.request))
      .then((response) => {
        // Cache hit - return response
        if (response) {
          return response;
        }

        // Clone the request
        const fetchRequest = event.request.clone();

        return fetch(fetchRequest).then((response) => {
          // Check if valid response
          if (!response || response.status !== 200 || response.type !== 'basic') {
            return response;
          }

          // Clone the response
          const responseToCache = response.clone();

          // Cache the fetched resource
          caches.open(CACHE_NAME)
            .then((cache) => {
              // Don't cache Firebase requests, external URLs, or large media files
              const url = event.request.url;
              if (!url.includes('firebase') &&
                  !url.includes('firebaseio') &&
                  !url.includes('.mp3') &&
                  !url.includes('.wav') &&
                  !url.includes('.ogg') &&
                  url.startsWith(self.location.origin)) {
                cache.put(event.request, responseToCache);
              }
            });

          return response;
        }).catch(() => {
          // Network request failed, try to return cached version
          if (event.request.mode === 'navigate') return caches.match('./index.html', { cacheName: CACHE_NAME });
          return Response.error();
        });
      })
  );
});

// Activate event - clean up old caches
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((cacheName) => {
          if (cacheName.startsWith(CACHE_PREFIX) && cacheName !== CACHE_NAME) {
            return caches.delete(cacheName);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

// Background sync for offline campaign changes
self.addEventListener('sync', (event) => {
  if (event.tag === 'sync-campaign-data') {
    event.waitUntil(syncCampaignData());
  }
});

async function syncCampaignData() {
  // Placeholder for syncing campaign data when back online
  console.log('Syncing campaign data...');
}

// Push notification support for MC alerts
self.addEventListener('push', (event) => {
  const data = event.data.json();
  const options = {
    body: data.body,
    icon: 'icons/icon-192x192.png',
    badge: 'icons/icon-72x72.png',
    vibrate: [100, 50, 100],
    data: {
      dateOfArrival: Date.now(),
      primaryKey: 1
    },
    actions: [
      {
        action: 'open',
        title: 'Open App'
      }
    ]
  };
  event.waitUntil(
    self.registration.showNotification(data.title, options)
  );
});

// Handle notification clicks
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    clients.openWindow('./')
  );
});
