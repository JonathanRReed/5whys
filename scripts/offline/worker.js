/* Routing functions and the content-versioned precache are inlined at build time. */
self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      const existed = names.includes(CACHE_NAME);
      const cache = await caches.open(CACHE_NAME);
      try {
        const previous = await Promise.all(
          names
            .filter((name) => name.startsWith(SHELL_CACHE_PREFIX))
            .map((name) => caches.open(name))
        );
        for (let at = 0; at < PRECACHE.length; at += 6) {
          await Promise.all(
            PRECACHE.slice(at, at + 6).map(async (url) => {
              // HTML always checks the server. Assets with the same URL and
              // revision can be copied without a request, including older Vite caches.
              const html = url.endsWith('/') || url.endsWith('.html');
              if (!html) {
                for (const old of previous) {
                  const saved = await old.match(url, { ignoreVary: true });
                  if (
                    saved &&
                    (immutableAsset(url) ||
                      saved.headers.get('x-studio-revision') === REVISIONS[url])
                  ) {
                    await cache.put(url, saved);
                    return;
                  }
                }
              }
              const response = await fetch(
                new Request(url, { cache: 'no-cache', priority: 'low' })
              );
              const expected =
                url === OFFLINE_NOT_FOUND_URL ? response.status === 404 : response.ok;
              if (!expected || response.redirected) throw new Error(`Could not cache ${url}`);
              const headers = new Headers(response.headers);
              headers.set('x-studio-revision', REVISIONS[url]);
              await cache.put(
                url,
                new Response(response.body, { status: response.status, headers })
              );
            })
          );
        }
      } catch (error) {
        if (!existed) await caches.delete(CACHE_NAME);
        throw error;
      }
      // Take over at once. A waiting worker never activates while any tab of
      // the site stays open, so visitors were asked to update after every deploy.
      // Nothing reloads: HTML is network-first, so pages already open move to the
      // new version on their next navigation, and activation carries old assets over.
      await self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) {
        if (!obsoleteShellCache(name, CACHE_NAME)) continue;
        // Keep previously used lazy features available after an update too.
        const old = await caches.open(name);
        const current = await caches.open(CACHE_NAME);
        for (const request of await old.keys()) {
          const path = new URL(request.url).pathname;
          if (
            requestStrategy(
              { url: request.url, method: 'GET', mode: 'cors' },
              self.location.origin
            ) === null ||
            path.endsWith('/') ||
            path.endsWith('.html') ||
            PRECACHE.includes(path)
          )
            continue;
          if (!(await current.match(request, { ignoreVary: true }))) {
            const saved = await old.match(request);
            if (saved) await current.put(request, saved);
          }
        }
        await caches.delete(name);
      }
      await self.clients.claim();
    })()
  );
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'CACHE_USED' && Array.isArray(event.data.urls)) {
    event.waitUntil(
      (async () => {
        const cache = await caches.open(CACHE_NAME);
        for (const url of new Set(event.data.urls)) {
          if (
            typeof url !== 'string' ||
            !requestStrategy({ url, method: 'GET', mode: 'cors' }, self.location.origin)
          )
            continue;
          if (await cache.match(url, { ignoreVary: true })) continue;
          await fetchAndCache(new Request(url, { priority: 'low' }), cache).catch(() => {});
        }
      })()
    );
  }
});

async function fetchAndCache(request, cache) {
  const response = await fetch(request);
  if (response.ok && response.type === 'basic' && !response.redirected) {
    // A full disk must not prevent a successful online response from opening.
    await cache.put(request, response.clone()).catch(() => {});
  }
  return response;
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  let strategy = requestStrategy(
    {
      url: request.url,
      method: request.method,
      mode: request.mode,
      range: request.headers.has('range'),
    },
    self.location.origin
  );
  if (!strategy) return;
  // The next install checks revisions for public shell assets too. Avoid
  // overwriting that metadata with a background refresh between deploys.
  const path = new URL(request.url).pathname;
  if (
    strategy !== 'network-first' &&
    !path.endsWith('/') &&
    !path.endsWith('.html') &&
    PRECACHE.includes(path)
  ) {
    strategy = 'cache-first';
  }

  if (strategy === 'network-first') {
    event.respondWith(
      (async () => {
        try {
          const response = await fetch(request);
          if (response.status < 500) return response;
          const saved = await (await caches.open(CACHE_NAME)).match(navigationKey(request.url));
          return saved ?? response;
        } catch (error) {
          const cache = await caches.open(CACHE_NAME);
          const saved = await cache.match(navigationKey(request.url));
          const fallback = saved ?? (await cache.match(OFFLINE_NOT_FOUND_URL));
          if (fallback) return fallback;
          throw error;
        }
      })()
    );
    return;
  }

  const cache = caches.open(CACHE_NAME);
  // Static shell bytes do not vary by Origin. Module requests add that header;
  // install-time fetches do not, and development previews send Vary: Origin.
  const matchOptions = { ignoreVary: true };
  if (strategy === 'cache-first') {
    event.respondWith(
      cache.then(
        async (store) => (await store.match(request, matchOptions)) ?? fetchAndCache(request, store)
      )
    );
    return;
  }

  // Extend the event synchronously so the background refresh can finish after responding.
  const refresh = cache.then((store) => fetchAndCache(request, store));
  event.waitUntil(refresh.catch(() => {}));
  event.respondWith(
    cache.then(async (store) => (await store.match(request, matchOptions)) ?? refresh)
  );
});
