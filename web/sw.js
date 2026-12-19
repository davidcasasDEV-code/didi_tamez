// Service worker de la app instalable.
// Estrategia "red primero": siempre se pide la versión más reciente; la copia guardada solo se usa sin conexión.
// La API (/api/*) y los recursos de otros dominios no pasan por aquí.
// deploy.sh reemplaza __V__ en cada publicación, así el navegador detecta el cambio y activa este SW nuevo.
const VERSION = '__V__';
const CACHE = 'choferes-' + VERSION;

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  if (/\/(version|novedades)\.json$/.test(url.pathname)) return; // siempre directo a la red
  e.respondWith((async () => {
    try {
      const res = await fetch(req, { cache: 'no-cache' });
      if (res.ok) { const c = await caches.open(CACHE); c.put(req, res.clone()); }
      return res;
    } catch {
      const guardada = await caches.match(req) || (req.mode === 'navigate' ? await caches.match('./') || await caches.match('index.html') : null);
      return guardada || new Response('Sin conexión', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    }
  })());
});
