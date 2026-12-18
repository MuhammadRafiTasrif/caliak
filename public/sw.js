// Service worker CALIAK: hanya untuk notifikasi web. Halaman tidak disimpan
// di cache, jadi setiap deploy langsung terpakai tanpa perlu membersihkan apa pun.

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

// Isi dari server: { judul, isi, url, tag }.
self.addEventListener('push', (event) => {
  let data = {}
  try {
    data = event.data ? event.data.json() : {}
  } catch {
    data = { isi: event.data ? event.data.text() : '' }
  }
  event.waitUntil(
    self.registration.showNotification(data.judul || 'CALIAK', {
      body: data.isi || '',
      icon: '/icon-192.png',
      badge: '/badge-96.png',
      lang: 'id',
      // Notifikasi dengan tag sama (misalnya permintaan yang sama) saling menggantikan.
      tag: data.tag,
      data: { url: data.url || '/' },
    }),
  )
})

// Mengetuk notifikasi membuka halaman terkait, memakai tab CALIAK yang sudah terbuka bila ada.
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const tujuan = new URL(event.notification.data?.url || '/', self.location.origin).href
  event.waitUntil(
    (async () => {
      const daftar = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      const tab = daftar.find((c) => new URL(c.url).origin === self.location.origin)
      if (tab) {
        await tab.focus()
        return tab.navigate(tujuan).catch(() => self.clients.openWindow(tujuan))
      }
      return self.clients.openWindow(tujuan)
    })(),
  )
})
