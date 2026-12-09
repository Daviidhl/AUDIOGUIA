const CACHE_NAME = 'santpatrici-v1';
const LANGS = ['es','cat','en','fr','de','it'];
const STOPS = ['punto-1','punto-2','punto-2b','punto-3','punto-4','punto-5','punto-6'];

// Recursos estáticos (HTML, fuentes, logo)
const STATIC_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './img/logo-santpatrici.png',
  'https://fonts.googleapis.com/css2?family=Montserrat:wght@300;400;500;600;700&display=swap'
];

// 36 audios (6 idiomas x 6 paradas + variante 2b)
const AUDIO_ASSETS = [];
LANGS.forEach(l => STOPS.forEach(s => {
  AUDIO_ASSETS.push(`./audio/${l}/${s}.mp3`);
}));

const ALL_ASSETS = [...STATIC_ASSETS, ...AUDIO_ASSETS];

// Al instalar, no bloqueamos: la descarga grande la haremos por mensaje
self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(STATIC_ASSETS).catch(()=>{}))
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

// Estrategia: Cache First (offline primero), con fallback a red
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  
  event.respondWith(
    caches.match(event.request).then(cached => {
      if (cached) return cached;
      return fetch(event.request).then(response => {
        if (response && response.status === 200) {
          const url = event.request.url;
          // Solo cacheamos nuestros propios recursos
          if (url.includes('/audio/') || url.includes('/img/') || 
              url.includes('/fonts/') || url.endsWith('.html') || 
              url.endsWith('.json') || url.endsWith('/')) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then(c => c.put(event.request, clone));
          }
        }
        return response;
      }).catch(() => {
        return new Response('Offline', { status: 503 });
      });
    })
  );
});

// Mensaje desde la app: descargar TODO con notificación de progreso
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'CACHE_ALL') {
    event.waitUntil((async () => {
      const cache = await caches.open(CACHE_NAME);
      let done = 0;
      const total = ALL_ASSETS.length;
      
      for (const url of ALL_ASSETS) {
        try {
          const existing = await cache.match(url);
          if (!existing) {
            const resp = await fetch(url, { cache: 'reload' });
            if (resp && resp.status === 200) {
              await cache.put(url, resp.clone());
            }
          }
        } catch (e) {
          console.warn('No se pudo cachear:', url);
        }
        done++;
        const clients = await self.clients.matchAll();
        clients.forEach(c => c.postMessage({ type: 'PROGRESS', done, total }));
      }
      
      const clients = await self.clients.matchAll();
      clients.forEach(c => c.postMessage({ type: 'DONE' }));
    })());
  }
});