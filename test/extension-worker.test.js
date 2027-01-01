// The chrome glue of the extension, against a fake chrome: the worker and the
// confirmation window.
import { test } from 'node:test'
import assert from 'node:assert/strict'

const tick = () => new Promise((resolve) => setTimeout(resolve, 0))

const fakeChrome = () => {
  const listeners = { external: [], internal: [], removed: [], connect: [] }
  const tabMessages = []
  const tabs = { live: true }
  const store = {}
  const windows = []
  const removedWindows = []
  const chrome = {
    runtime: {
      id: 'ext-id',
      getManifest: () => ({ externally_connectable: { matches: ['https://mc2.example.test/*'] } }),
      getURL: (path) => `chrome-extension://ext-id/${path}`,
      onMessageExternal: { addListener: (fn) => listeners.external.push(fn) },
      onMessage: { addListener: (fn) => listeners.internal.push(fn) },
      onConnect: { addListener: (fn) => listeners.connect.push(fn) },
    },
    tabs: {
      sendMessage: async (tabId, message, options) => {
        if (!tabs.live) throw new Error('Could not establish connection.')
        tabMessages.push([tabId, message, options])
        return true
      },
    },
    storage: {
      local: {
        get: async (key) => ({ [key]: store[key] }),
        set: async (items) => Object.assign(store, items),
        remove: async (key) => delete store[key],
      },
    },
    windows: {
      create: async (opts) => (windows.push(opts), { id: 70 + windows.length }),
      remove: async (id) => removedWindows.push(id),
      onRemoved: { addListener: (fn) => listeners.removed.push(fn) },
    },
    identity: {
      launchWebAuthFlow: async () => '',
      getRedirectURL: (path) => `https://ext-id.chromiumapp.org/${path}`,
    },
  }
  return { chrome, listeners, store, windows, removedWindows, tabMessages, tabs }
}

let loads = 0
const loadWorker = async () => {
  const fake = fakeChrome()
  globalThis.chrome = fake.chrome
  await import(`../extension/worker.js?${++loads}`)
  const external = (message, origin = 'https://mc2.example.test', tab) =>
    new Promise((resolve) => {
      const kept = fake.listeners.external[0](message, { origin, tab }, resolve)
      assert.equal(kept, true)
    })
  const internal = (
    message,
    sender = { id: 'ext-id', url: 'chrome-extension://ext-id/confirm.html#x' },
  ) =>
    new Promise((resolve) => {
      const kept = fake.listeners.internal[0](message, sender, resolve)
      assert.equal(kept, false)
      setTimeout(() => resolve('no answer'), 20)
    })
  return { ...fake, external, internal }
}

const rc2 = (claims) => {
  globalThis.fetch = async (url, init) => {
    if (init.method === 'GET')
      return {
        ok: true,
        status: 200,
        json: async () => [{ item_id: 5, structure_name: 'Invented Keep' }],
      }
    claims.push(JSON.parse(init.body).id)
    return { ok: true, status: 200, json: async () => ({}) }
  }
}

test('the worker refuses a foreign origin, and reads for the site', async () => {
  const w = await loadWorker()
  globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => ['row'] })
  assert.deepEqual(await w.external({ op: 'listCitadels' }, 'https://evil.example.test'), {
    ok: false,
    status: 403,
    error: 'origin not permitted',
  })
  assert.deepEqual(await w.external({ op: 'listCitadels' }), { ok: true, data: ['row'] })
})

test('a claim opens the window, which shows it and sends the answer', async () => {
  const w = await loadWorker()
  const claims = []
  rc2(claims)
  const answer = w.external({ op: 'claimTasks', ids: [5] })
  while (w.windows.length === 0) await tick()
  const { url, type, width, height } = w.windows[0]
  assert.deepEqual([type, width, height], ['popup', 460, 560])
  const request = url.split('#')[1]
  assert.ok(url.startsWith('chrome-extension://ext-id/confirm.html#'))
  // Another page of the extension, or another extension, gets nothing.
  assert.equal(await w.internal({ type: 'get', request }, { id: 'other' }), 'no answer')
  assert.deepEqual(await w.internal({ type: 'get', request }), {
    items: [{ id: 5, name: 'Invented Keep', type: '', region: '' }],
    origin: 'https://mc2.example.test',
  })
  await tick()
  assert.equal(await w.internal({ type: 'answer', request, confirmed: true }), true)
  assert.deepEqual(await answer, { ok: true, data: [{ id: 5, ok: true, status: 200 }] })
  assert.deepEqual(claims, [5])
  assert.deepEqual(w.removedWindows, [71])
  // The claim is gone now.
  assert.equal(await w.internal({ type: 'get', request }), null)
})

test('closing the window cancels the claim', async () => {
  const w = await loadWorker()
  const claims = []
  rc2(claims)
  const answer = w.external({ op: 'claimTasks', ids: [5] })
  while (w.windows.length === 0) await tick()
  await tick()
  w.listeners.removed.forEach((fn) => fn(71))
  assert.deepEqual(await answer, { ok: false, status: 499, error: 'the pilot cancelled the claim' })
  assert.deepEqual(claims, [])
})

test('the token goes in the storage of the extension', async () => {
  const w = await loadWorker()
  w.chrome.identity.launchWebAuthFlow = async ({ url, interactive }) => {
    assert.equal(interactive, true)
    const state = new URL(url).searchParams.get('state')
    assert.equal(
      new URL(url).searchParams.get('redirect_uri'),
      'https://ext-id.chromiumapp.org/edencom',
    )
    return `https://ext-id.chromiumapp.org/edencom#token=tok&state=${state}`
  }
  assert.deepEqual(await w.external({ op: 'edencomConnect' }), {
    ok: true,
    data: { connected: true },
  })
  assert.equal(w.store.edencom.token, 'tok')
  assert.equal(typeof w.store.edencom.connectedAt, 'number')
  const seen = []
  globalThis.fetch = async (url, init) => (
    seen.push(init.headers.authorization),
    { ok: true, json: async () => [] }
  )
  assert.deepEqual(await w.external({ op: 'edencomCharacters' }), { ok: true, data: [] })
  assert.deepEqual(seen, ['Bearer tok'])
  await w.external({ op: 'edencomDisconnect' })
  assert.equal(w.store.edencom, undefined)
})

test('the confirmation window lists the items and answers', async () => {
  const nodes = {}
  const element = (tag) => ({
    tag,
    children: [],
    listeners: {},
    append(...kids) {
      this.children.push(...kids)
    },
    addEventListener(type, fn) {
      this.listeners[type] = fn
    },
  })
  ;['origin', 'title', 'items', 'gone', 'claim', 'cancel', 'close'].forEach(
    (id) => (nodes[id] = element('x')),
  )
  const sent = []
  let closed = false
  globalThis.location = { hash: '#req-1' }
  globalThis.window = { close: () => (closed = true) }
  globalThis.window.top = globalThis.window
  globalThis.document = {
    getElementById: (id) => nodes[id],
    createElement: element,
    addEventListener: () => {},
    body: { offsetHeight: 300 },
  }
  globalThis.ResizeObserver = class {
    observe() {}
  }
  const ports = []
  globalThis.chrome = {
    runtime: {
      connect: (info) => ports.push(info),
      sendMessage: async (message) => {
        sent.push(message)
        return message.type === 'get'
          ? {
              origin: 'https://mc2.example.test',
              items: [
                { name: 'Invented Keep', type: 'Astrahus', region: 'Nowhere' },
                { name: 'Invented Drill', type: '', region: 'Nowhere' },
              ],
            }
          : true
      },
    },
  }
  await import(`../extension/confirm.js?${++loads}`)
  await tick()
  assert.equal(nodes.origin.textContent, 'mc2.example.test')
  assert.equal(nodes.title.textContent, 'Claim 2 tasks in RC2')
  assert.equal(nodes.claim.textContent, 'Claim 2 tasks')
  assert.equal(nodes.claim.disabled, false)
  assert.deepEqual(
    nodes.items.children.map((tr) => [tr.tag, ...tr.children.map((c) => [c.tag, c.textContent])]),
    [
      ['tr', ['th', 'Invented Keep'], ['td', 'Astrahus · Nowhere']],
      ['tr', ['th', 'Invented Drill'], ['td', 'Nowhere']],
    ],
  )
  nodes.claim.listeners.click()
  await tick()
  assert.deepEqual(ports, [{ name: 'req-1' }])
  assert.deepEqual(sent, [
    { type: 'get', request: 'req-1' },
    { type: 'resize', request: 'req-1', height: 300 },
    { type: 'answer', request: 'req-1', confirmed: true },
  ])
  assert.equal(closed, true)
})

const CONFIRM = 'chrome-extension://ext-id/confirm.html'

// A port of the confirmation page, as the worker sees it.
const port = (w, name, url = `${CONFIRM}#${name}`) => {
  const gone = []
  w.listeners.connect.forEach((fn) =>
    fn({ name, sender: { id: 'ext-id', url }, onDisconnect: { addListener: (f) => gone.push(f) } }),
  )
  return () => gone.forEach((f) => f())
}

test('a claim shows the panel in the tab, and Claim takes it away', async () => {
  const w = await loadWorker()
  const claims = []
  rc2(claims)
  const answer = w.external({ op: 'claimTasks', ids: [5] }, undefined, { id: 9 })
  while (w.tabMessages.length === 0) await tick()
  const [[tabId, show, options]] = w.tabMessages
  assert.deepEqual([tabId, show.type, options], [9, 'panel-show', { frameId: 0 }])
  assert.equal(w.windows.length, 0)
  const { request } = show
  port(w, request)
  assert.equal(await w.internal({ type: 'resize', request, height: 321 }), 'no answer')
  assert.deepEqual(w.tabMessages[1], [
    9,
    { type: 'panel-resize', request, height: 321 },
    { frameId: 0 },
  ])
  assert.equal(await w.internal({ type: 'answer', request, confirmed: true }), true)
  assert.deepEqual(await answer, { ok: true, data: [{ id: 5, ok: true, status: 200 }] })
  assert.deepEqual(claims, [5])
  assert.deepEqual(w.tabMessages[2], [9, { type: 'panel-hide', request }, { frameId: 0 }])
})

test('a panel that goes away cancels the claim', async () => {
  const w = await loadWorker()
  const claims = []
  rc2(claims)
  const answer = w.external({ op: 'claimTasks', ids: [5] }, undefined, { id: 9 })
  while (w.tabMessages.length === 0) await tick()
  const { request } = w.tabMessages[0][1]
  // A port from another page does not hold a claim.
  port(w, request, 'https://mc2.example.test/')()
  const drop = port(w, request)
  drop()
  assert.deepEqual(await answer, { ok: false, status: 499, error: 'the pilot cancelled the claim' })
  assert.deepEqual(claims, [])
})

test('a tab with no content script gets the window', async () => {
  const w = await loadWorker()
  w.tabs.live = false
  rc2([])
  w.external({ op: 'claimTasks', ids: [5] }, undefined, { id: 9 })
  while (w.windows.length === 0) await tick()
  assert.ok(w.windows[0].url.startsWith(`${CONFIRM}#`))
})
