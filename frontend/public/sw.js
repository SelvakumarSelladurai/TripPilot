const CACHE_NAME = 'trippilot-shell-v1'
const PRECACHE_URLS = ['/index.html', '/favicon.svg']
const STATIC_ASSET_RE = /^\/assets\/[^/]+\.(?:js|css|woff2|svg)$/

function extractShellAssets(html) {
  const assets = new Set(PRECACHE_URLS)
  const matches = html.matchAll(/(?:src|href)=["'](\/assets\/[^"']+\.(?:js|css|woff2|svg))["']/g)
  for (const match of matches) {
    if (match[1]) assets.add(match[1])
  }
  return [...assets]
}

self.addEventListener('install', (event) => {
  self.skipWaiting()
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME)
    try {
      const response = await fetch('/index.html', { cache: 'reload' })
      if (!response.ok) return
      const html = await response.clone().text()
      await cache.put('/index.html', response)
      const assetUrls = extractShellAssets(html).filter((url) => url !== '/index.html')
      await Promise.allSettled(
        assetUrls.map(async (url) => {
          const assetResponse = await fetch(url)
          if (assetResponse.ok) await cache.put(url, assetResponse)
        }),
      )
    } catch {
      // Allow install to complete gracefully if offline during SW registration.
    }
  })())
})

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys()
    await Promise.all(
      keys
        .filter((key) => key.startsWith('trippilot-shell-') && key !== CACHE_NAME)
        .map((key) => caches.delete(key)),
    )
    await self.clients.claim()
  })())
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return

  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  if (url.pathname.startsWith('/api/') || url.pathname === '/api') return
  if (url.pathname.startsWith('/shared-trip')) return

  if (request.mode === 'navigate' && /^\/trips(?:\/|$)/.test(url.pathname)) {
    event.respondWith((async () => {
      try {
        return await fetch(request)
      } catch {
        const cache = await caches.open(CACHE_NAME)
        const cachedShell = await cache.match('/index.html')
        return cachedShell ?? Response.error()
      }
    })())
    return
  }

  if (STATIC_ASSET_RE.test(url.pathname) || url.pathname === '/favicon.svg') {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME)
      const cached = await cache.match(request)
      if (cached) return cached
      const response = await fetch(request)
      if (response.ok) await cache.put(request, response.clone())
      return response
    })())
  }
})
