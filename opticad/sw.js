/* optiCAD – funzionamento offline.
 * Prima prova internet (così gli aggiornamenti arrivano subito), se manca usa la copia salvata. */
const CACHE = 'opticad-v0.1.0';
const FILE = ['./', 'index.html', 'app.css', 'js/auth.js', 'js/vista.js', 'js/app.js',
  'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png',
  'fonts/texgyreadventor-400.woff2', 'fonts/texgyreadventor-700.woff2'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('opticad-') && n !== CACHE).map(n => caches.delete(n))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || !u.pathname.includes('/opticad/')) return;
  const chiave = u.pathname.endsWith('chiavi.json') ? new Request(u.origin + u.pathname) : e.request;
  e.respondWith(
    fetch(e.request).then(r => {
      if (r.ok) { const copia = r.clone(); caches.open(CACHE).then(c => c.put(chiave, copia)); }
      return r;
    }).catch(() => caches.match(chiave, { ignoreSearch: true }).then(r => r || Response.error()))
  );
});
