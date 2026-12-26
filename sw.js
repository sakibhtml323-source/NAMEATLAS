/* NameAtlas service worker. VERSION is stamped from /VERSION by scripts/stamp_version.py - do not edit it by hand. */
const VERSION = '2.1.4';
const STATIC = 'nameatlas-' + VERSION + '-static';    // install-time files; never evicted
const RUNTIME = 'nameatlas-' + VERSION + '-runtime';  // pages/data visited online; trimmed oldest-first
const MAX_RUNTIME = 150;
const PRECACHE = ['./', './index.html', './offline.html', './css/styles.css', './js/core.js', './fonts/inter-latin-wght-normal.woff2', './fonts/cormorant-garamond-latin-600-normal.woff2', './fonts/cormorant-garamond-latin-700-normal.woff2'];

self.addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(STATIC);
  // One missing optional file must not block installation; report it instead of failing silently.
  const res = await Promise.allSettled(PRECACHE.map(u => c.add(u)));
  res.forEach((r, i) => { if (r.status === 'rejected') console.warn('[sw] could not precache', PRECACHE[i]); });
  await self.skipWaiting();
})()));

self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const n of await caches.keys()) if (n.startsWith('nameatlas-') && n !== STATIC && n !== RUNTIME) await caches.delete(n);
  await self.clients.claim();
})()));

async function remember(q, u, r) {
  // Pages that differ only by ?query (name.html?id=...) are the same static file: store them under the bare path.
  const key = q.mode === 'navigate' ? new Request(u.origin + u.pathname) : q;
  if (q.mode !== 'navigate' && u.search) return;   // do not grow the cache with every query-string URL
  const c = await caches.open(RUNTIME);
  try { await c.put(key, r.clone()); }
  catch (err) {
    // Storage full (QuotaExceededError): free the oldest half of the runtime cache once and retry; if it still fails the page simply is not saved for offline use.
    if (!err || err.name !== 'QuotaExceededError') throw err;
    const ks = await c.keys();
    for (const old of ks.slice(0, Math.ceil(ks.length / 2))) await c.delete(old);
    await c.put(key, r.clone());
  }
  const keys = await c.keys();
  for (const old of keys.slice(0, Math.max(0, keys.length - MAX_RUNTIME))) await c.delete(old);
}

self.addEventListener('fetch', e => {
  const q = e.request, u = new URL(q.url);
  if (q.method !== 'GET' || u.origin !== location.origin || q.headers.has('range')) return;
  e.respondWith((async () => {
    try {
      const r = await fetch(q);                         // network first: online visitors always get matching HTML + JS + data
      if (r.ok) e.waitUntil(remember(q, u, r.clone()).catch(() => {}));
      return r;
    } catch (err) {                                     // offline
      const hit = await caches.match(q, { ignoreSearch: q.mode === 'navigate' });
      if (hit) return hit;
      if (q.mode === 'navigate') {
        const page = await caches.match('./offline.html');
        if (!page) return Response.error();
        const html = (await page.text()).replace('<head>', '<head><base href="' + self.registration.scope + '">');
        return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
      }
      return Response.error();
    }
  })());
});
