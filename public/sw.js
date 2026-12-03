/**
 * OneNexium service worker — migration cleanup only (no fetch interception).
 *
 * Earlier versions intercepted /_next/static and could return non-OK responses (404 /
 * error pages as text/plain or text/html) when hashes changed after deploy. Together
 * with X-Content-Type-Options: nosniff, that broke stylesheets and scripts and could
 * surface as RSC / flight errors.
 *
 * Next.js already uses content-hashed filenames; HTTP caching is sufficient.
 */
self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting())
})

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})
