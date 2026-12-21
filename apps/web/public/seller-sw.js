/*
 * Keeps the seller app itself openable without a connection. It stores only the
 * page shell and hashed build files: never API responses, sessions or sales.
 */
const CACHE = 'mystore-seller-app-v1';
const SHELL = '/seller';
const MAX_FILES = 80;

async function keepShell(response) {
  const cache = await caches.open(CACHE);
  const html = await response.clone().text();
  const files = [...new Set(html.match(/\/assets\/[^"'\s)]+/g) || [])];
  // Files first: a stored shell must never point to files we do not have.
  await Promise.all(
    files.map(async (file) => {
      if (!(await cache.match(file))) await cache.add(file);
    }),
  );
  await cache.put(SHELL, response);
  const stored = (await cache.keys()).filter(
    (r) => new URL(r.url).pathname !== SHELL,
  );
  for (const old of stored.slice(0, Math.max(0, stored.length - MAX_FILES)))
    if (!files.includes(new URL(old.url).pathname)) await cache.delete(old);
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    fetch(SHELL, { cache: 'no-store' })
      .then((response) => {
        if (!response.ok) throw new Error('Shell unavailable');
        return keepShell(response);
      })
      .then(() => self.skipWaiting()),
  );
});
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names
            .filter((n) => n.startsWith('mystore-seller-app-') && n !== CACHE)
            .map((n) => caches.delete(n)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});
self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (request.mode === 'navigate') {
    // Links with one-time tokens always go to the network.
    if (!/^\/seller(?:\/(?!staff\/|reset-password)|$)/.test(url.pathname))
      return;
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok)
            event.waitUntil(keepShell(response.clone()).catch(() => {}));
          return response;
        })
        .catch(async (error) => {
          const shell = await caches.match(SHELL);
          if (shell) return shell;
          throw error;
        }),
    );
  } else if (url.pathname.startsWith('/assets/')) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request).then((response) => {
            if (response.ok) {
              const copy = response.clone();
              event.waitUntil(
                caches.open(CACHE).then((cache) => cache.put(request, copy)),
              );
            }
            return response;
          }),
      ),
    );
  }
});
