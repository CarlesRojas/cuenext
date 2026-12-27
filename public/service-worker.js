// Opens the app from the device, without waiting for the network, and updates it in the background.
//
// Every version of the app is saved whole (its pages and all its JavaScript and CSS) in its own
// cache, and only becomes the current one once nothing is missing, so versions never mix. After a
// deployment the app opens one more time with the previous version while it downloads the new one.
// For that reason Convex functions have to keep working for the previous version of the app.
const CACHE_PREFIX = 'cuenext-version-'
const STATE_CACHE = 'cuenext-state'
const CURRENT_VERSION_KEY = '/current-version'

// The pages the app can open on. Any other, like the native sign in ones, comes from the network.
const PAGES = ['/', '/upcoming', '/discover', '/profile']

async function getCurrentVersion() {
  const state = await caches.open(STATE_CACHE)
  const response = await state.match(CURRENT_VERSION_KEY)

  return response?.text()
}

async function savePage(cache, page, version) {
  const response = await fetch(page, { cache: 'no-store' })
  const html = await response.clone().text()

  // A deployment can land between the manifest and the page
  if (!response.ok || !html.includes(version)) throw new Error(`${page} is not from version ${version}`)

  await cache.put(page, response)
}

async function downloadNewVersion() {
  const { version, assets } = await (await fetch('/asset-manifest.json', { cache: 'no-store' })).json()
  const currentVersion = await getCurrentVersion()
  if (version === currentVersion) return

  const cache = await caches.open(CACHE_PREFIX + version)
  await Promise.all([cache.addAll(assets), ...PAGES.map(page => savePage(cache, page, version))])

  const state = await caches.open(STATE_CACHE)
  await state.put(CURRENT_VERSION_KEY, new Response(version))

  // The previous version stays for the windows that are still using it
  const usedCaches = [STATE_CACHE, CACHE_PREFIX + version, CACHE_PREFIX + currentVersion]
  for (const name of await caches.keys()) if (!usedCaches.includes(name)) await caches.delete(name)

  if (!currentVersion) return
  for (const client of await self.clients.matchAll()) client.postMessage('new-version')
}

let download

// If it fails (no network, half way through a deployment) the next opening tries again
function updateInBackground() {
  download ??= downloadNewVersion()
    .catch(() => {})
    .finally(() => {
      download = undefined
    })

  return download
}

async function getPage(request, pathname) {
  const currentVersion = await getCurrentVersion()
  const page = currentVersion && (await caches.match(pathname, { cacheName: CACHE_PREFIX + currentVersion }))

  return page || fetch(request)
}

self.addEventListener('install', event => {
  self.skipWaiting()
  event.waitUntil(updateInBackground())
})

self.addEventListener('activate', event => {
  event.waitUntil(self.clients.claim())
})

self.addEventListener('fetch', event => {
  const { request } = event
  const { origin, pathname, searchParams } = new URL(request.url)

  if (request.method !== 'GET' || origin !== self.location.origin) return

  // Clerk comes back from signing in with parameters of its own
  const isClerkRedirect = [...searchParams.keys()].some(key => key.startsWith('__clerk'))

  if (request.mode === 'navigate' && PAGES.includes(pathname) && !isClerkRedirect) {
    event.respondWith(getPage(request, pathname))
    event.waitUntil(updateInBackground())
  } else if (pathname.startsWith('/assets/')) {
    event.respondWith(caches.match(request).then(asset => asset || fetch(request)))
  }
})
