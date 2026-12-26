// Service worker mínimo: permite instalar o Painel da Lepra como aplicação no ambiente de
// trabalho e mostra uma página própria quando o servidor não responde.
// Os dados do SISC nunca são guardados em cache: vêm sempre do servidor em tempo real.
const CACHE = 'painel-lepra-offline-v3'
const OFFLINE = ['/offline.html', '/icons/icon-192x192.png', '/icons/favicon-32x32.png']

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.addAll(OFFLINE))
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url)
  if (e.request.mode === 'navigate') {
    // páginas: rede primeiro; sem ligação, a página "Sem ligação"
    e.respondWith(fetch(e.request).catch(() => caches.match('/offline.html')))
  } else if (url.origin === location.origin && OFFLINE.includes(url.pathname)) {
    // recursos da página offline (emblema): rede primeiro, cache se falhar
    e.respondWith(fetch(e.request).catch(() => caches.match(url.pathname)))
  }
})
