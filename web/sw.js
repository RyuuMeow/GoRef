// Only built assets are eligible. Never cache sign-in responses, navigation
// tokens, user projects, or arbitrary network requests.
const files = self.GOREF_FILES
const base = new URL(self.registration.scope).pathname
const prefix = 'goref-shell-' + base + ':'
const cacheName = prefix + self.GOREF_VERSION
self.addEventListener('install', (event) =>
  event.waitUntil(
    (async () => {
      const cache = await caches.open(cacheName)
      await Promise.all(
        files.map(async (file) => {
          const response = await fetch(file, { cache: 'reload', redirect: 'error' })
          if (!response.ok || (file !== base && response.headers.get('content-type')?.includes('text/html')))
            throw Error(file)
          await cache.put(file, response)
        }),
      )
    })(),
  ),
)
self.addEventListener('activate', (event) =>
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys())
        if ((key.startsWith(prefix) || (base === '/' && /^goref-shell-\d+$/.test(key))) && key !== cacheName)
          await caches.delete(key)
      await self.clients.claim()
    })(),
  ),
)
self.addEventListener('fetch', (event) => {
  const req = event.request,
    url = new URL(req.url)
  if (
    req.method !== 'GET' ||
    url.origin !== self.location.origin ||
    url.search ||
    !files.includes(url.pathname) ||
    req.headers.has('range')
  )
    return
  event.respondWith(
    (async () => {
      const cache = await caches.open(cacheName)
      // On a live connection always honor the hosting service's authentication.
      if (url.pathname === base) {
        try {
          return await fetch(req)
        } catch {
          return (await cache.match(base)) ?? Response.error()
        }
      }
      return (await cache.match(url.pathname)) ?? fetch(req)
    })(),
  )
})
