// The rules of the service worker, as pure functions so that they have tests.
//
// The worker keeps every file of the site in one cache, named by the version
// (a hash of the files). It answers only GET requests to the site itself. A
// page request for / or /welcome/ (or another folder, such as /privacy/) gets
// its index.html, whatever its query (?demo).
import {
  __,
  T,
  always,
  anyPass,
  both,
  complement,
  concat,
  cond,
  endsWith,
  equals,
  filter,
  includes,
  map,
  pipe,
  prepend,
  prop,
  propEq,
  startsWith,
} from 'ramda'

export const PREFIX = 'mission-control-'

// 'abc123' → 'mission-control-abc123'
export const cacheName = concat(PREFIX)

// The paths to keep: the site root, then every built file.
export const keptPaths = pipe(map(concat('/')), prepend('/'))

// The caches of other versions of this site. Caches of other names stay.
export const staleCaches = (current) =>
  filter(both(startsWith(PREFIX), complement(equals(current))))

const isWelcome = anyPass([equals('/welcome'), startsWith('/welcome/')])

// The kept page for a page request, or null when the path is not a page.
export const pageOf = pipe(
  prop('pathname'),
  cond([
    [includes(__, ['/', '/index.html']), always('/index.html')],
    [isWelcome, always('/welcome/index.html')],
    [endsWith('/'), concat(__, 'index.html')],
    [T, always(null)],
  ]),
)

const urlOf = pipe(prop('url'), (url) => new URL(url))

// Only GET requests to the site itself. Never RC2, Edencom Link or the
// extension.
export const isOurs = (origin) =>
  both(propEq('GET', 'method'), pipe(urlOf, propEq(origin, 'origin')))

// The cache key for a request: the kept page for a page request, else the path.
export const keyOf = (request) => {
  const url = urlOf(request)
  return (propEq('navigate', 'mode', request) && pageOf(url)) || url.pathname
}
