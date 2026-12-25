import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { cacheName, isOurs, keptPaths, keyOf, pageOf, staleCaches } from '../src/sw/rules.js'
import { installWorker } from '../src/sw/worker.js'

const req = (url, mode = 'navigate', method = 'GET') => ({ url, mode, method })

test('the cache is named by the version and keeps the root and every built file', () => {
  assert.equal(cacheName('abc123'), 'mission-control-abc123')
  assert.deepEqual(keptPaths(['index.html', 'welcome/index.html', 'assets/app-x.js']), [
    '/',
    '/index.html',
    '/welcome/index.html',
    '/assets/app-x.js',
  ])
})

test('only the caches of other versions of this site are stale', () => {
  assert.deepEqual(
    staleCaches('mission-control-new')(['mission-control-old', 'mission-control-new', 'other']),
    ['mission-control-old'],
  )
})

test('a page path gets its kept index.html; a file path is not a page', () => {
  const page = (path) => pageOf(new URL(path, 'https://mc2.example'))
  assert.equal(page('/'), '/index.html')
  assert.equal(page('/index.html'), '/index.html')
  assert.equal(page('/welcome'), '/welcome/index.html')
  assert.equal(page('/welcome/x'), '/welcome/index.html')
  assert.equal(page('/privacy/'), '/privacy/index.html')
  assert.equal(page('/assets/app.js'), null)
})

test('the worker answers only GET requests to its own origin', () => {
  const ours = isOurs('https://mc2.example')
  assert.equal(ours(req('https://mc2.example/assets/a.js', 'cors')), true)
  assert.equal(ours(req('https://mc2.example/', 'navigate', 'POST')), false)
  assert.equal(ours(req('https://rc2.example/api/citadels', 'cors')), false)
})

test('the key is the kept page for a page request, else the path', () => {
  assert.equal(keyOf(req('https://mc2.example/?demo')), '/index.html')
  assert.equal(keyOf(req('https://mc2.example/assets/a.js?x', 'cors')), '/assets/a.js')
  assert.equal(keyOf(req('https://mc2.example/assets/a.js')), '/assets/a.js')
})

test('the worker keeps no data and names no other host', () => {
  const src = ['rules.js', 'worker.js', 'entry.js']
    .map((f) => readFileSync(new URL(`../src/sw/${f}`, import.meta.url), 'utf8'))
    .join('\n')
    .replace(/\/\/.*$/gm, '')
  assert.doesNotMatch(src, /rc2\.goonfleet|esi\.evetech|edencom\.link|localStorage/)
})

// Run the worker with a stand-in for the service worker scope.
const runWorker = (files, version, cachesStart = {}) => {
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
  const fetch = async (r) => (fetched.push(r.url), `network ${r.url}`)
  installWorker({ self, caches, fetch }, { version, files })
  const fire = async (type, extra = {}) => {
    const waits = []
    const event = { ...extra, waitUntil: (p) => waits.push(p), respondWith: (p) => waits.push(p) }
    listeners[type](event)
    return Promise.all(waits)
  }
  return { fire, store, fetched }
}

test('install keeps the files; activate removes the caches of older versions', async () => {
  const w = runWorker(['index.html'], 'new', { 'mission-control-old': [['/index.html', 'old']] })
  await w.fire('install')
  assert.deepEqual([...w.store.get('mission-control-new').keys()], ['/', '/index.html'])
  await w.fire('activate')
  assert.deepEqual([...w.store.keys()], ['mission-control-new'])
})

test('a page request gets the kept page; a miss goes to the network; another origin is not answered', async () => {
  const w = runWorker(['index.html', 'welcome/index.html', 'privacy/index.html'], 'v')
  await w.fire('install')
  const [page] = await w.fire('fetch', { request: req('https://mc2.example/?demo') })
  assert.equal(page, 'body of /index.html')
  const [privacy] = await w.fire('fetch', { request: req('https://mc2.example/privacy/') })
  assert.equal(privacy, 'body of /privacy/index.html')
  const [miss] = await w.fire('fetch', { request: req('https://mc2.example/new.js', 'cors') })
  assert.equal(miss, 'network https://mc2.example/new.js')
  const other = await w.fire('fetch', { request: req('https://rc2.example/api/citadels', 'cors') })
  assert.deepEqual(other, [])
  assert.deepEqual(w.fetched, ['https://mc2.example/new.js'])
})
