// Always uses the newest version when there is internet, and the saved copy when there is none.
const NAME = 'turnsape-9', FILES = ['./', 'index.html', 'style.css', 'config.js', 'rota.js', 'sync.js', 'app.js', 'font.woff2', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png'];
addEventListener('install', e => e.waitUntil(caches.open(NAME).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => skipWaiting())));
addEventListener('activate', e => e.waitUntil(caches.keys().then(all => Promise.all(all.filter(n => n.startsWith('turnsape-') && n !== NAME).map(n => caches.delete(n)))).then(() => clients.claim())));
addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  const plain = url.origin + url.pathname;
  e.respondWith(caches.open(NAME).then(async c => {
    try {
      const fresh = await fetch(plain, { cache: 'no-cache' });
      if (fresh.ok) c.put(plain, fresh.clone());
      return fresh;
    } catch { return (await c.match(plain)) || Response.error() }
  }));
});
