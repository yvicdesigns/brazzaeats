// Notifications sur le site (Web Push). Chargé dans le service worker généré par vite-plugin-pwa
// (workbox.importScripts dans vite.config.js). Affiche la notification même page fermée, et
// ouvre la bonne page au toucher.
self.addEventListener('push', (event) => {
  let donnees = {}
  try { donnees = event.data ? event.data.json() : {} } catch { donnees = { title: 'Zandofood', body: event.data?.text() ?? '' } }
  const titre = donnees.title || 'Zandofood'
  const route = donnees.data?.route || '/'
  event.waitUntil(
    self.registration.showNotification(titre, {
      body: donnees.body || '',
      icon: '/icons/icon-192x192.png',
      badge: '/icons/icon-72x72.png',
      tag: route,
      renotify: true,
      requireInteraction: route.startsWith('/restaurant'),
      vibrate: [300, 150, 300, 150, 300],
      data: { route },
    })
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const route = event.notification.data?.route || '/'
  event.waitUntil((async () => {
    const fenetres = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    for (const f of fenetres) {
      if (new URL(f.url).origin === self.location.origin) {
        await f.focus()
        if ('navigate' in f) await f.navigate(route).catch(() => {})
        return
      }
    }
    await self.clients.openWindow(route)
  })())
})
