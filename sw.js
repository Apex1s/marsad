// Two jobs. First, it asks the browser for an isolated page, which lets the open model use several processor cores.
// Second, it keeps the last version of Marsad for moments without a connection. The network always comes first, so nothing goes stale.
const BOX = 'marsad-2';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((n) => n.startsWith('marsad-') && n !== BOX).map((n) => caches.delete(n)))).then(() => self.clients.claim())));
const alone = (r) => {
  if (!r || r.status === 0 || r.type === 'opaque') return r;
  const h = new Headers(r.headers);
  h.set('Cross-Origin-Opener-Policy', 'same-origin');
  h.set('Cross-Origin-Embedder-Policy', 'credentialless');
  return new Response(r.body, { status: r.status, statusText: r.statusText, headers: h });
};
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then((r) => {
    if (r.ok && !/wllama/.test(u.pathname)) { const copy = r.clone(); e.waitUntil(caches.open(BOX).then((c) => c.put(e.request, copy))); }
    return alone(r);
  }).catch(async () => alone(await caches.match(e.request, { ignoreSearch: true })) ?? Response.error()));
});
