// Service worker: open the app instantly from the on-device copy, refresh it in the background.
// A page edit needs no change here: the next open after an edit shows the new version.
// Change CACHE only if the list of files below changes.
const CACHE = 'training-v2';
const CORE = [
  'index.html', 'walk/index.html', 'manifest.json',
  'icon.svg', 'favicon-32.png', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png',
  'fonts/alexandria-arabic.woff2', 'fonts/alexandria-latin.woff2', 'fonts/plex-arabic-400.woff2', 'fonts/plex-arabic-600.woff2'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll(CORE.map((u) => new Request(u, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// One cache entry per file: drop ?query and #hash, and map "folder/" to "folder/index.html".
function keyFor(href) {
  const u = new URL(href);
  u.search = ''; u.hash = '';
  if (u.pathname.endsWith('/')) u.pathname += 'index.html';
  return u.href;
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;   // e.g. Google Fonts: left to the browser
  if (url.searchParams.has('check')) return;     // version check: always the network

  const isPage = req.mode === 'navigate' || req.destination === 'document';
  const key = keyFor(req.url);

  const fromNet = () =>
    fetch(isPage ? new Request(key, { cache: 'no-cache', credentials: 'same-origin' }) : req)
      .then((r) => {
        if (!r || !r.ok || r.type !== 'basic' || r.redirected) return r;
        const copy = r.clone();
        return caches.open(CACHE).then((c) => c.put(key, copy)).then(() => r);
      });

  // "?v=" (refresh button, or an update found while the app was open): network first.
  if (isPage && url.searchParams.has('v')) {
    e.respondWith(fromNet().catch(() => caches.match(key)));
    return;
  }

  // Everything else: the saved copy at once, and a fresh copy saved in the background.
  e.respondWith(
    caches.match(key).then((hit) => {
      if (hit) { e.waitUntil(fromNet().catch(() => {})); return hit; }
      return fromNet();
    })
  );
});
