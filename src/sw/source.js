// The source of the service worker, made at build time from the list of the
// built files. Pure, so that the rules have tests.
//
// The worker keeps every file of the site in one cache, named by the version
// (a hash of the files). A new version fills a new cache, then removes the old
// ones, so a new build of the site replaces the kept files. It answers only
// GET requests to the site itself, from the cache first; a page request for
// / or /welcome/ (or another folder, such as /privacy/) gets its index.html, whatever its query (?demo). It
// never touches a request to another origin, so the extension, RC2, ESI and
// Edencom Link are not in it. It keeps no data: the data is in localStorage.

export const serviceWorkerSource = (files, version) => `// Made by the build. Do not edit.
const CACHE = 'mission-control-${version}'
const FILES = ${JSON.stringify(['/', ...files.map((f) => `/${f}`)])}

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)))
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k.startsWith('mission-control-') && k !== CACHE).map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  )
})

const pageOf = (url) =>
  url.pathname === '/' || url.pathname === '/index.html'
    ? '/index.html'
    : url.pathname === '/welcome' || url.pathname.startsWith('/welcome/')
      ? '/welcome/index.html'
      : url.pathname.endsWith('/')
        ? url.pathname + 'index.html'
        : null

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url)
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) return
  const page = event.request.mode === 'navigate' ? pageOf(url) : null
  event.respondWith(
    caches
      .open(CACHE)
      .then((cache) => cache.match(page ?? url.pathname))
      .then((hit) => hit ?? fetch(event.request)),
  )
})
`
