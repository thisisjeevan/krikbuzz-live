const key = 'krikbuzz-v1'
self.addEventListener('install', (e) =>
  e.waitUntil(
    (async () => {
      const cache = await caches.open(key)
      await cache.addAll(['/', '/mark.svg', '/manifest.webmanifest', '/icon192.png', '/icon512.png'])
      const html = await (await cache.match('/')).text()
      await cache.addAll([...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((m) => m[1]))
      await self.skipWaiting()
    })(),
  ),
)
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url)
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/'))
    return
  e.respondWith(
    (async () => {
      const cache = await caches.open(key)
      try {
        const r = await fetch(e.request)
        if (
          r.ok &&
          ['document', 'script', 'style', 'font', 'image', 'manifest'].includes(e.request.destination)
        )
          await cache.put(e.request, r.clone())
        return r
      } catch {
        return (await cache.match(e.request)) || Response.error()
      }
    })(),
  )
})
self.addEventListener('push', (e) => {
  const m = e.data.json()
  e.waitUntil(
    self.registration.showNotification('Wicket · Krikbuzz Live', {
      body: m.body,
      tag: 'ball-' + m.seq,
      icon: '/icon192.png',
    }),
  )
})
self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  e.waitUntil(self.clients.openWindow('/'))
})
