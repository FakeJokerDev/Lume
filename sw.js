// Service worker: tiene in cache tutta l'app. Se modifichi un file, aumenta VERSIONE.
const VERSIONE = 'lume-3';
const FILES = ['./', 'index.html', 'manifest.webmanifest', 'css/style.css', 'css/natale.css',
  'js/app.js', 'js/store.js', 'js/timer.js', 'js/audio.js', 'js/music.js', 'js/ui.js', 'js/dial.js', 'js/studio.js', 'js/natale.js', 'js/natale-testi.js', 'js/scena.js', 'js/piano.js', 'js/sync.js', 'js/calendario.js', 'calendario.yml', 'js/spotify.js',
  'fonts/barlow-latin-400-normal.woff2', 'fonts/barlow-latin-500-normal.woff2', 'fonts/barlow-latin-600-normal.woff2', 'fonts/barlow-condensed-latin-500-normal.woff2', 'fonts/grenze-gotisch-latin-500-normal.woff2',
  'fonts/grenze-latin-600-normal.woff2', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png'];

self.addEventListener('install', e => e.waitUntil(caches.open(VERSIONE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('lume-') && k !== VERSIONE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('message', e => { if (e.data === 'aggiorna') self.skipWaiting(); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || !u.href.startsWith(self.registration.scope)) return; // YouTube e Spotify passano dalla rete
  e.respondWith(caches.open(VERSIONE).then(async c =>
    (await c.match(e.request.mode === 'navigate' ? 'index.html' : e.request, { ignoreSearch: true })) || fetch(e.request)));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(l => (l[0] ? l[0].focus() : self.clients.openWindow('./'))));
});
