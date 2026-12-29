// 網站版的離線快取：一律先抓最新版，沒有網路時才用上次存下來的檔案
const C = 'formosa-v1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x.startsWith('formosa-') && x !== C).map((x) => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const r = e.request, u = new URL(r.url); if (r.method !== 'GET' || u.origin !== location.origin || r.headers.has('range')) return;
  e.respondWith(fetch(r).then((x) => { if (x.ok && x.status === 200) { const y = x.clone(); e.waitUntil(caches.open(C).then((c) => c.put(u.origin + u.pathname, y)).catch(() => {})); } return x; }).catch(async () => (await caches.match(u.origin + u.pathname)) || (r.mode === 'navigate' ? (await caches.match(new URL('index.html', self.registration.scope).href)) : null) || Response.error()));
});
