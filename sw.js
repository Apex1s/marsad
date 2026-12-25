// Makes the second visit instant and keeps the last version for moments without a connection.
// The app itself is served from this device and renewed as one block when its version changes. Data always asks the network first.
const VERSION = 'local', FILES = [];
const APP = `marsad-app-${VERSION}`, DATA = 'marsad-data', PICS = 'marsad-pics';
const HOME = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
self.addEventListener('install', (e) => { self.skipWaiting(); if (FILES.length) e.waitUntil(caches.open(APP).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))); });
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((n) => n.startsWith('marsad-') && ![APP, DATA, PICS].includes(n)).map((n) => caches.delete(n)))).then(() => self.clients.claim())));
const network = (box, e) => fetch(e.request).then((r) => { if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(box).then((c) => c.put(e.request, copy))); } return r; });
// True while the page on screen is newer than the app files kept here. They are then read from the network.
let behind = false;
async function picture(req) {
  const c = await caches.open(PICS), hit = await c.match(req); if (hit) return hit;
  const r = await fetch(req); if (r.ok) { await c.put(req, r.clone()); const all = await c.keys(); for (const old of all.slice(0, Math.max(0, all.length - 240))) await c.delete(old); }
  return r;
}
self.addEventListener('fetch', (e) => {
  const req = e.request, u = new URL(req.url);
  if (req.method !== 'GET' || u.origin !== location.origin) return;
  if (/\/data\/pics\//.test(u.pathname)) return e.respondWith(picture(req));
  if (/\/data\//.test(u.pathname)) return e.respondWith(network(DATA, e).catch(async () => await caches.match(req, { ignoreSearch: true }) ?? Response.error()));
  if (HOME) return e.respondWith(network(APP, e).catch(async () => await caches.match(req, { ignoreSearch: true }) ?? Response.error()));
  // The page carries the latest headlines, so the network gets a short head start before the kept copy is used.
  if (req.mode === 'navigate') return e.respondWith((async () => {
    const fresh = network(APP, e).then(async (r) => { const newer = r.ok && !(await r.clone().text()).includes(VERSION); return [r, newer]; }), kept = await caches.match(req, { ignoreSearch: true });
    const old = [kept, false], age = kept ? Date.now() - new Date(kept.headers.get('date') ?? 0) : 0;
    if (kept) e.waitUntil(fresh.catch(() => {}));
    const [page, newer] = kept ? await Promise.race([fresh.catch(() => old), new Promise((ok) => setTimeout(() => ok(old), age < 3 * 36e5 ? 0 : 350))]) : await fresh;
    behind = newer;
    return page;
  })());
  if (behind) return e.respondWith(fetch(req).catch(async () => await caches.match(req) ?? Response.error()));
  e.respondWith(caches.open(APP).then(async (c) => await c.match(req) ?? network(APP, e)));
});
