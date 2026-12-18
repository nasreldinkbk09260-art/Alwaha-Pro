// Profile editor and registration layout update 2026-11-17.
const CACHE_NAME = 'alwaha-pro-v3.0.4-four-optional-themes-20261218-v2';
const PRECACHE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icon.png',
  './games.js',
  './production-polish.js',
  './alwaha-profile-editor.js',
  './alwaha-profile-editor.js?v=3.0.4-iphone-pwa-20261118',
  './alwaha-call-feedback.js',
  './compatibility.js',
  './alwaha-local-vault.js',
  './alwaha-local-mesh.js',
  './alwaha-experience.js',
  './alwaha-modal-shell.js',
  './alwaha-runtime-guard.js',
  './alwaha-kids-room.js',
  './alwaha-smart-assistant.js',
  './alwaha-theme-packs.js',
  './alwaha-theme-packs.js?v=3.0.4-four-theme-library-20261218-v5',
  './alwaha-update-checker.js',
  './alwaha-update-checker.js?v=3.0.4-beta-distribution-repo-20261129',
  './alwaha-theme-system.css',
  './alwaha-theme-system.css?v=3.0.4-four-theme-library-20261218-v2',
  './alwaha-theme-reference-layouts.js',
  './alwaha-theme-reference-layouts.js?v=3.0.4-four-world-layouts-20261218-v2',
  './alwaha-theme-reference-layouts.css',
  './alwaha-theme-reference-layouts.css?v=3.0.4-four-world-layouts-20261218-v2',
  './production-polish.js?v=3.0.4-ringtone-default-saffron-20261120',
  './alwaha-profile-editor.js?v=3.0.4-dev',
  './alwaha-call-feedback.js?v=3.0.4-audio-reels-20261120',
  './compatibility.js?v=3.0.4-dev',
  './alwaha-local-vault.js?v=3.0.4-dev',
  './alwaha-local-mesh.js?v=3.0.4-dev',
  './alwaha-experience.js?v=3.0.4-dev',
  './alwaha-modal-shell.js?v=3.0.4-dev',
  './alwaha-runtime-guard.js?v=3.0.4-dev',
  './alwaha-kids-room.js?v=3.0.4-dev',
  './alwaha-smart-assistant.js?v=3.0.4-dev',
  './games.js?v=3.0.4-dev',
  './alwaha-native-back-handler.js?v=3.0.4-dev',
  './alwaha-theme-system.css?v=3.0.4-dev',
  './alwaha-native-back-handler.js',
  './alwaha-push-notifications.js',
  './alwaha-push-config.js',
  './assets/chess.min.js',
  './assets/qr/qrcode-generator.min.js',
  './assets/qr/jsQR.min.js',
  './assets/sounds/saffron_tide.mp3',
  './assets/sounds/marimba_bloom.mp3',
  './assets/sounds/message_chime.wav',
  './assets/sounds/notification_chime.wav',
  './assets/backgrounds/bg-nebula.webp',
  './assets/backgrounds/bg-aurora.webp',
  './assets/backgrounds/bg-underwater.webp',
  './assets/backgrounds/bg-spring.webp',
  './assets/backgrounds/bg-summer.webp',
  './assets/backgrounds/bg-autumn.webp',
  './assets/backgrounds/bg-winter.webp',
  './assets/vendor/fontawesome/css/all.min.css',
  './assets/vendor/supabase/supabase.js',
  './assets/vendor/cairo/300.css',
  './assets/vendor/cairo/400.css',
  './assets/vendor/cairo/600.css',
  './assets/vendor/cairo/700.css',
  './assets/vendor/cairo/900.css',
  './assets/vendor/cairo/files/cairo-arabic-300-normal.woff',
  './assets/vendor/cairo/files/cairo-arabic-300-normal.woff2',
  './assets/vendor/cairo/files/cairo-arabic-400-normal.woff',
  './assets/vendor/cairo/files/cairo-arabic-400-normal.woff2',
  './assets/vendor/cairo/files/cairo-arabic-600-normal.woff',
  './assets/vendor/cairo/files/cairo-arabic-600-normal.woff2',
  './assets/vendor/cairo/files/cairo-arabic-700-normal.woff',
  './assets/vendor/cairo/files/cairo-arabic-700-normal.woff2',
  './assets/vendor/cairo/files/cairo-arabic-900-normal.woff',
  './assets/vendor/cairo/files/cairo-arabic-900-normal.woff2',
  './assets/vendor/cairo/files/cairo-latin-300-normal.woff',
  './assets/vendor/cairo/files/cairo-latin-300-normal.woff2',
  './assets/vendor/cairo/files/cairo-latin-400-normal.woff',
  './assets/vendor/cairo/files/cairo-latin-400-normal.woff2',
  './assets/vendor/cairo/files/cairo-latin-600-normal.woff',
  './assets/vendor/cairo/files/cairo-latin-600-normal.woff2',
  './assets/vendor/cairo/files/cairo-latin-700-normal.woff',
  './assets/vendor/cairo/files/cairo-latin-700-normal.woff2',
  './assets/vendor/cairo/files/cairo-latin-900-normal.woff',
  './assets/vendor/cairo/files/cairo-latin-900-normal.woff2',
  './assets/vendor/cairo/files/cairo-latin-ext-300-normal.woff',
  './assets/vendor/cairo/files/cairo-latin-ext-300-normal.woff2',
  './assets/vendor/cairo/files/cairo-latin-ext-400-normal.woff',
  './assets/vendor/cairo/files/cairo-latin-ext-400-normal.woff2',
  './assets/vendor/cairo/files/cairo-latin-ext-600-normal.woff',
  './assets/vendor/cairo/files/cairo-latin-ext-600-normal.woff2',
  './assets/vendor/cairo/files/cairo-latin-ext-700-normal.woff',
  './assets/vendor/cairo/files/cairo-latin-ext-700-normal.woff2',
  './assets/vendor/cairo/files/cairo-latin-ext-900-normal.woff',
  './assets/vendor/cairo/files/cairo-latin-ext-900-normal.woff2',
  './assets/vendor/fontawesome/webfonts/fa-brands-400.woff2',
  './assets/vendor/fontawesome/webfonts/fa-regular-400.woff2',
  './assets/vendor/fontawesome/webfonts/fa-solid-900.woff2',
  './assets/vendor/fontawesome/webfonts/fa-v4compatibility.woff2',
  './assets/vendor/precache-list.json'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_ASSETS.map(asset => new Request(new URL(asset, self.registration.scope), { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((cacheNames) => Promise.all(
        cacheNames
          .filter((name) => name.startsWith('alwaha-pro-') && name !== CACHE_NAME)
          .map((name) => caches.delete(name))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  // Optional theme atlas files are fetched only after the user explicitly selects
  // Download. The theme manager then stores them in per-device IndexedDB.
  if (url.origin === self.location.origin && url.pathname.startsWith('/assets/themes/theme-')) {
    event.respondWith(fetch(request));
    return;
  }
  // Cache public Supabase images only; never cache signed URLs, API results, or private objects.
  const publicStorageOrigin = 'https://kjuixjdtqwcsnxefftrt.supabase.co';
  const isPublicStorageImage = url.origin === publicStorageOrigin &&
    url.pathname.startsWith('/storage/v1/object/public/') &&
    /\.(?:png|jpe?g|webp|gif|svg|avif)$/i.test(url.pathname) &&
    !/[?&](?:token|access_token|refresh_token|signature|sig|expires|x-amz-credential)=/i.test(url.search);
  if (isPublicStorageImage) {
    event.respondWith((async()=>{
      const cache=await caches.open(CACHE_NAME);
      const cached=await cache.match(request);
      const network=fetch(request).then(async response=>{
        const type=response.headers.get('content-type')||'';
        const size=Number(response.headers.get('content-length')||0);
        if(response.ok && /^image\//i.test(type) && (size>0 && size<=2*1024*1024)) {
          try { await cache.put(request,response.clone()); const keys=await cache.keys(); const media=keys.filter(k=>new URL(k.url).origin===publicStorageOrigin&&new URL(k.url).pathname.startsWith('/storage/v1/object/public/')); for(const old of media.slice(0,Math.max(0,media.length-40)))await cache.delete(old); } catch(e) {}
        }
        return response;
      }).catch(()=>cached);
      return cached||network;
    })());
    return;
  }
  if (url.origin !== self.location.origin) return;
  if (request.headers.has('Authorization')) return;
  if (/[?&](?:token|access_token|refresh_token|signature|sig|expires|x-amz-credential)=/i.test(url.search)) return;
  if (/\/(?:auth|rest\/v1|storage\/v1|functions\/v1)(?:\/|$)/i.test(url.pathname)) return;

  const staticPath = /\.(?:css|js|mjs|json|png|jpe?g|webp|gif|svg|ico|woff2?|ttf|otf|mp3|mp4|webm)$/i.test(url.pathname);
  if (request.mode !== 'navigate' && !staticPath) return;
  const cacheable = (response) => {
    if (!response || !response.ok) return false;
    const policy = response.headers.get('Cache-Control') || '';
    return !/(?:^|,)\s*(?:private|no-store)\b/i.test(policy);
  };

  // HTML/navigation: network first, fallback to cached app shell while offline.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (cacheable(response)) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', copy)).catch(() => {});
          }
          return response;
        })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  // Same-origin static assets: stale-while-revalidate.
  event.respondWith(
    caches.match(request).then((cachedResponse) => {
      const networkPromise = fetch(request)
        .then((response) => {
          if (cacheable(response)) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => {});
          }
          return response;
        })
        .catch(() => cachedResponse);
      return cachedResponse || networkPromise;
    })
  );
});
