// Keeps a copy of the whole site on the device, so it also works in a field without signal.
// Fresh files win when the network answers quickly; otherwise the saved copy is used.
const CACHE = 'stargazer-16';
const FILES = [
  './', 'manifest.webmanifest', 'css/style.css', 'fonts/atkinson-400.woff2', 'fonts/atkinson-700.woff2',
  'icons/icon.svg', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png',
  'img/welcome.webp', 'img/scope-side.webp', 'img/scope-bent.webp', 'img/scope-straight.webp', 'img/scope-upright.webp', 'img/finder-scope.webp', 'img/finder-dot.webp', 'img/finder-none.webp',
  'js/vendor/astronomy.browser.min.js', 'js/data/sky-data.js', 'js/data/towns.js', 'js/data/north.js',
  'js/astro.js', 'js/places.js', 'js/catalog.js', 'js/deep.js', 'js/stars.js', 'js/skymap.js', 'js/eyepiece.js', 'js/deepview.js', 'js/photo.js', 'js/aim.js', 'js/sheet.js', 'js/finder.js', 'js/diary.js', 'js/app.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  // Other sites can share this address, so only clear away our own old copies.
  e.waitUntil(caches.keys().then((all) => Promise.all(all.filter((k) => k.startsWith('stargazer-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const { request } = e, url = new URL(request.url);
  // The weather service and anything else from elsewhere goes straight to the network.
  if (request.method !== 'GET' || url.origin !== location.origin) return;
  const key = request.mode === 'navigate' ? './' : request;
  const saved = caches.open(CACHE).then((c) => c.match(key, { ignoreSearch: true }));
  const fresh = fetch(request).then((r) => {
    if (r.ok && r.type === 'basic') { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put(key, copy))); }
    return r;
  });
  e.waitUntil(fresh.catch(() => {}));
  e.respondWith(saved.then((hit) => (!hit ? fresh : Promise.race([
    fresh.then((r) => (r.ok ? r : hit), () => hit),
    new Promise((done) => setTimeout(() => done(hit), 2500)),
  ]))));
});
