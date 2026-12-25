import { test } from 'node:test'
import assert from 'node:assert/strict'
import { serviceWorkerSource } from '../src/sw/source.js'

test('the service worker keeps the files of the build, in a cache named by the version', () => {
  const src = serviceWorkerSource(['index.html', 'welcome/index.html', 'assets/app-x.js'], 'abc123')
  assert.match(src, /const CACHE = 'mission-control-abc123'/)
  const files = JSON.parse(/const FILES = (\[.*\])/.exec(src)[1])
  assert.deepEqual(files, ['/', '/index.html', '/welcome/index.html', '/assets/app-x.js'])
})

test('the service worker answers only GET requests to its own origin', () => {
  const src = serviceWorkerSource([], 'v')
  assert.match(src, /event\.request\.method !== 'GET' \|\| url\.origin !== self\.location\.origin/)
  // It keeps no data and names no other host.
  assert.doesNotMatch(src, /rc2|esi\.evetech|edencom\.link|localStorage/)
})

// Run the worker source with a stand-in for the service worker scope.
const runWorker = (src, cachesStart = {}) => {
  const listeners = {}
  const store = new Map(Object.entries(cachesStart).map(([k, v]) => [k, new Map(v)]))
  const caches = {
    open: async (name) => {
      if (!store.has(name)) store.set(name, new Map())
      const c = store.get(name)
      return {
        addAll: async (urls) => urls.forEach((u) => c.set(u, `body of ${u}`)),
        match: async (u) => c.get(u),
      }
    },
    keys: async () => [...store.keys()],
    delete: async (name) => store.delete(name),
  }
  const self = {
    location: { origin: 'https://mc2.example' },
    addEventListener: (type, fn) => (listeners[type] = fn),
    skipWaiting: () => {},
    clients: { claim: async () => {} },
  }
  const fetched = []
  const fetch = async (req) => (fetched.push(req.url), `network ${req.url}`)
  new Function('self', 'caches', 'fetch', 'URL', src)(self, caches, fetch, URL)
  const fire = async (type, extra = {}) => {
    const waits = []
    const event = { ...extra, waitUntil: (p) => waits.push(p), respondWith: (p) => waits.push(p) }
    listeners[type](event)
    return Promise.all(waits)
  }
  return { fire, store, fetched }
}

test('install keeps the files; activate removes the caches of older versions', async () => {
  const w = runWorker(serviceWorkerSource(['index.html'], 'new'), {
    'mission-control-old': [['/index.html', 'old']],
  })
  await w.fire('install')
  assert.deepEqual([...w.store.get('mission-control-new').keys()], ['/', '/index.html'])
  await w.fire('activate')
  assert.deepEqual([...w.store.keys()], ['mission-control-new'])
})

test('a page request with a query gets the kept page; another origin goes to the network', async () => {
  const w = runWorker(serviceWorkerSource(['index.html', 'welcome/index.html'], 'v'))
  await w.fire('install')
  const [page] = await w.fire('fetch', {
    request: { url: 'https://mc2.example/?demo', method: 'GET', mode: 'navigate' },
  })
  assert.equal(page, 'body of /index.html')
  const [welcome] = await w.fire('fetch', {
    request: { url: 'https://mc2.example/welcome/', method: 'GET', mode: 'navigate' },
  })
  assert.equal(welcome, 'body of /welcome/index.html')
  const other = await w.fire('fetch', {
    request: { url: 'https://rc2.example/api/citadels', method: 'GET', mode: 'cors' },
  })
  assert.deepEqual(other, [])
  assert.deepEqual(w.fetched, [])
})

test('a folder page such as /privacy/ gets its kept index.html', async () => {
  const w = runWorker(serviceWorkerSource(['privacy/index.html'], 'v'))
  await w.fire('install')
  const [page] = await w.fire('fetch', {
    request: { url: 'https://mc2.example/privacy/', method: 'GET', mode: 'navigate' },
  })
  assert.equal(page, 'body of /privacy/index.html')
})
