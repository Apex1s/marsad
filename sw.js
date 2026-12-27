// Makes the second visit instant and keeps the last version for moments without a connection.
// The app itself is served from this device and renewed as one block when its version changes. Data always asks the network first.
const VERSION = 'local', FILES = [];
const APP = `marsad-app-${VERSION}`, DATA = 'marsad-data', PICS = 'marsad-pics', PREFS = 'marsad-prefs';
const HOME = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
self.addEventListener('install', (e) => { self.skipWaiting(); if (FILES.length) e.waitUntil(caches.open(APP).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))); });
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((n) => n.startsWith('marsad-') && ![APP, DATA, PICS, PREFS].includes(n)).map((n) => caches.delete(n)))).then(() => self.clients.claim())));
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

// ---------- Alerts ----------
// What to look for is kept on this device. Nothing about it is sent anywhere.
const box = async () => { const r = await (await caches.open(PREFS)).match('prefs'); return r ? r.json() : null; };
const keep = async (p) => (await caches.open(PREFS)).put('prefs', new Response(JSON.stringify(p)));
const flat = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const newsOf = (d, p) => [...d.red.map((r) => ({ id: r.id, title: 'Red disaster alert', body: r.title, url: './#tab=live' })), ...d.stories.filter((s) => s.where.slice(0, 2).some((w) => p.lands.includes(w)) || p.words.some((w) => flat(s.title).includes(flat(w)))).map((s) => ({ id: s.id, title: s.title, body: `${s.n} outlets carry it`, url: `./#story=${s.id}` }))];
const flash = async () => (await fetch('data/flash.json', { cache: 'no-store' })).json();
async function follow(m) {
  const old = await box(), p = { on: m.on, lands: m.lands ?? [], words: m.words ?? [], seen: old?.seen ?? [] };
  // Turning alerts on, or following something new, starts from now: what is already out is not announced.
  if (p.on && (m.fresh || JSON.stringify([old?.lands, old?.words]) !== JSON.stringify([p.lands, p.words]))) try { p.seen = [...new Set([...p.seen, ...newsOf(await flash(), p).map((n) => n.id)])].slice(-400); } catch { /* the next look decides */ }
  await keep(p);
}
async function look() {
  const p = await box(); if (!p?.on || self.Notification?.permission !== 'granted') return;
  const l = newsOf(await flash(), p).filter((n) => !p.seen.includes(n.id)); if (!l.length) return;
  p.seen = [...p.seen, ...l.map((n) => n.id)].slice(-400); await keep(p);
  for (const n of l.slice(0, 2)) await self.registration.showNotification(n.title, { body: n.body, tag: n.id, data: n.url });
  if (l.length > 2) await self.registration.showNotification(`${l.length - 2} more on what you follow`, { body: l.slice(2, 5).map((n) => (n.title.startsWith('Red') ? n.body : n.title)).join('\n'), tag: 'more', data: './#tab=today' });
}
let line = Promise.resolve();
self.addEventListener('message', (e) => { const m = e.data; if (m?.marsad === 'follow') line = line.then(() => follow(m)).catch(() => {}); else if (m?.marsad === 'look') line = line.then(look).catch(() => {}); else return; e.waitUntil(line); });
self.addEventListener('periodicsync', (e) => { if (e.tag === 'marsad') e.waitUntil(look()); });
self.addEventListener('notificationclick', (e) => { e.notification.close(); const url = new URL(e.notification.data ?? './', self.registration.scope).href; e.waitUntil(self.clients.matchAll({ type: 'window' }).then(async (l) => { const w = l.find((x) => x.url.startsWith(self.registration.scope)); if (!w) return self.clients.openWindow(url); await w.focus(); return w.navigate(url).catch(() => self.clients.openWindow(url)); })); });
