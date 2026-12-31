/*
 * App shell only. API calls are cross-origin POSTs to Apps Script and are never cached.
 * Paths are relative to the service worker scope, so the same files work at the
 * site root and under a subpath such as GitHub Pages /jpr-staff-pwa/.
 * Bump CACHE when a shell file changes so open phones pick up the new files.
 */
var CACHE = 'jpr-staff-shell-v5';
var RELATIVE = [
  './',
  'index.html',
  'styles.css',
  'config.js',
  'app.js',
  'manifest.json',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-512-maskable.png',
  'icons/apple-touch-icon.png'
];

function shellUrl(path) {
  return new URL(path, self.registration.scope).href;
}

var SHELL = RELATIVE.map(shellUrl);
var SHELL_SET = {};
SHELL.forEach(function (href) { SHELL_SET[href] = true; });

// The staff worker's scope is the whole GitHub Pages site (/jpr-staff-pwa/),
// so it also sees the customer booking page at /book/. That page is not part
// of the staff shell. Leave those requests to the network.
function isBookingRequest(url) {
  var scopePath = '/';
  try { scopePath = new URL(self.registration.scope).pathname; } catch (e) {}
  if (scopePath.charAt(scopePath.length - 1) !== '/') scopePath += '/';
  var book = scopePath + 'book';
  return url.pathname === book || url.pathname.indexOf(book + '/') === 0;
}

function shellHref(url) {
  if (url.origin !== self.location.origin) return '';
  if (isBookingRequest(url)) return '';
  var bare = url.origin + url.pathname;
  if (SHELL_SET[bare]) return bare;
  var scope = new URL(self.registration.scope);
  var scopePath = scope.pathname.replace(/\/$/, '');
  if (scopePath && url.pathname === scopePath && SHELL_SET[scope.href]) return scope.href;
  return '';
}

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      return cache.addAll(SHELL);
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) {
        return caches.delete(k);
      }));
    }).then(function () {
      return self.clients.claim();
    })
  );
});

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;
  var url;
  try { url = new URL(req.url); } catch (e) { return; }
  if (url.origin !== self.location.origin) return;
  if (isBookingRequest(url)) return;
  var key = shellHref(url);
  if (!key) return;
  event.respondWith(
    caches.open(CACHE).then(function (cache) {
      return cache.match(key).then(function (hit) {
        var fresh = fetch(req).then(function (res) {
          if (res && res.ok) cache.put(key, res.clone());
          return res;
        }).catch(function () {
          return hit || new Response('Offline', { status: 503, headers: { 'Content-Type': 'text/plain' } });
        });
        return hit || fresh;
      });
    })
  );
});
