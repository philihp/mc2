// The service worker, with its scope given as arguments so that tests can run
// it with stand-ins. It keeps no data: the data is in localStorage.
//
// A new version fills a new cache, then removes the old ones, so a new build of
// the site replaces the kept files. Requests are answered from the cache first.
import { andThen, map, pipe } from 'ramda'
import { cacheName, isOurs, keptPaths, keyOf, staleCaches } from './rules.js'

export const installWorker = ({ self, caches, fetch }, { version, files }) => {
  const cache = cacheName(version)
  const open = () => caches.open(cache)
  const ours = isOurs(self.location.origin)

  const keep = pipe(
    open,
    andThen((kept) => kept.addAll(keptPaths(files))),
  )

  const prune = pipe(
    () => caches.keys(),
    andThen(
      pipe(
        staleCaches(cache),
        map((name) => caches.delete(name)),
        (all) => Promise.all(all),
      ),
    ),
    andThen(() => self.clients.claim()),
  )

  const answer = (request) =>
    pipe(
      open,
      andThen((kept) => kept.match(keyOf(request))),
      andThen((hit) => hit ?? fetch(request)),
    )()

  self.addEventListener('install', (event) => {
    event.waitUntil(keep())
    self.skipWaiting()
  })
  self.addEventListener('activate', (event) => event.waitUntil(prune()))
  self.addEventListener('fetch', (event) => {
    if (ours(event.request)) event.respondWith(answer(event.request))
  })
}
