

const CACHE_PREFIX = 'mo-release-';
const CACHE_NAME = CACHE_PREFIX + 'v12-1';


const CARD_NAMES = [
  '00_fool.png',
  '01_magician.png',
  '02_high_priestess.png',
  '03_empress.png',
  '04_emperor.png',
  '05_hierophant.png',
  '06_lovers.png',
  '07_chariot.png',
  '08_strength.png',
  '09_hermit.png',
  '10_wheel_of_fortune.png',
  '11_justice.png',
  '12_hanged_man.png',
  '13_death.png',
  '14_temperance.png',
  '15_devil.png',
  '16_tower.png',
  '17_star.png',
  '18_moon.png',
  '19_sun.png',
  '20_judgement.png',
  '21_world.png'
];

const OFFLINE_FILES = [
  './',
  './index.html',
  './oracle-data.js',
  './card-guide-data.js',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png',
  ...CARD_NAMES.map(name => './images/' + name),
  ...Array.from({ length: 36 }, (_, i) =>
  './oracle-images/oracle-' + String(i + 1).padStart(2, '0') + '.png')
];


/* Ver.1.2: 事前キャッシュ対象URLの管理 */
const PRECACHE_URLS = new Set(
  OFFLINE_FILES.map(file =>
    new URL(
      file,
      self.registration.scope
    ).href
  )
);

function isPrecachedResource(request) {
  const url = new URL(request.url);

  url.search = '';
  url.hash = '';

  return PRECACHE_URLS.has(url.href);
}



self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache =>
        cache.addAll(
          OFFLINE_FILES.map(url =>
            new Request(url, { cache: 'reload' })
          )
        )
      )
  );
});



/* Ver.1.2: 安全な更新指示受信・複数画面対策 */
self.addEventListener('message', event => {
  if (
    !event.data ||
    event.data.type !== 'SKIP_WAITING'
  ) return;

  event.waitUntil(
    (async () => {
      try {
        const windowClients =
          await self.clients.matchAll({
            type: 'window',
            includeUncontrolled: true
          });

        const appClients = windowClients.filter(
          client =>
            client.url.startsWith(
              self.registration.scope
            )
        );

        const sourceClient = event.source;

        if (
          !sourceClient ||
          !appClients.some(
            client => client.id === sourceClient.id
          )
        ) {
          if (sourceClient) {
            sourceClient.postMessage({
              type: 'UPDATE_FAILED',
              reason: 'INVALID_CLIENT'
            });
          }

          return;
        }

        if (appClients.length > 1) {
          sourceClient.postMessage({
            type: 'UPDATE_BLOCKED',
            reason: 'OTHER_WINDOWS_OPEN',
            clientCount: appClients.length
          });

          return;
        }

        await self.skipWaiting();

      } catch (error) {
        console.warn(
          'PWA update activation failed:',
          error
        );

        if (event.source) {
          event.source.postMessage({
            type: 'UPDATE_FAILED',
            reason: 'ACTIVATION_ERROR'
          });
        }
      }
    })()
  );
});



self.addEventListener('activate', event => {
  event.waitUntil(
    Promise.all([
      caches.keys().then(keys =>
        Promise.all(
          keys            
            .filter(k =>
            k.startsWith(CACHE_PREFIX) &&
            k !== CACHE_NAME
            )
            .map(k => caches.delete(k))
        )
      ),
      self.clients.claim()
    ])
  );
});



/* Ver.1.2: 安全なキャッシュ取得処理 */
self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);

  if (
    request.method !== 'GET' ||
    url.origin !== self.location.origin ||
    !url.href.startsWith(self.registration.scope)
  ) return;

  event.respondWith(
    (async () => {
      let cache = null;

      const cacheKey =
        request.mode === 'navigate'
          ? './index.html'
          : request;

      /* キャッシュを開く */
      try {
        cache = await caches.open(CACHE_NAME);
      } catch (error) {
        console.warn('Cache open failed:', error);
      }

      /* キャッシュから取得する */
      if (cache) {
        try {
          const cachedResponse =
            await cache.match(cacheKey);

          if (cachedResponse) {
            return cachedResponse;
          }
        } catch (error) {
          console.warn('Cache match failed:', error);
        }
      }

      /* ネットワークから取得する */
      try {
        const response = await fetch(request);

       
        /* キャッシュへの保存 */
        /* 事前キャッシュ対象への混在を防止 */
        if (
          cache &&
          response.ok &&
          response.status === 200 &&
          request.mode !== 'navigate' &&
          !isPrecachedResource(request)
        ) {
          try {
            await cache.put(request, response.clone());
          } catch (error) {
            console.warn('Cache write failed:', error);
          }
        }


        return response;

      } catch (error) {
        console.warn('Network fetch failed:', error);

        return new Response(
          'Offline: resource unavailable.',
          {
            status: 503,
            headers: {
              'Content-Type': 'text/plain; charset=utf-8'
            }
          }
        );
      }
    })()
  );
});

