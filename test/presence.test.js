import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PROBE, extensionPresent, screenOf } from '../src/ui/presence.js'
import { handle } from '../extension/handler.js'

test('the root page shows the app with the extension or in the demo, else the home page', () => {
  assert.equal(screenOf({ demo: false, present: true }), 'app')
  assert.equal(screenOf({ demo: false, present: false }), 'home')
  assert.equal(screenOf({ demo: true, present: false }), 'app')
  assert.equal(screenOf({ demo: false, present: null }), 'wait')
})

const withChrome = async (runtime, fn) => {
  const before = globalThis.chrome
  globalThis.chrome = runtime && { runtime }
  try {
    return await fn()
  } finally {
    globalThis.chrome = before
  }
}

test('no extension: the probe gets no answer', async () => {
  assert.equal(await withChrome(undefined, () => extensionPresent('abc')), false)
  const missing = { sendMessage: (_id, _msg, cb) => cb(undefined), lastError: { message: 'x' } }
  assert.equal(await withChrome(missing, () => extensionPresent('abc')), false)
})

test('an installed extension refuses the probe without a fetch, and that answer means present', async () => {
  const fetched = []
  const deps = { fetch: async (u) => fetched.push(u), allowed: ['https://mc2.example'] }
  const sender = { origin: 'https://mc2.example' }
  const answer = await handle({ op: PROBE }, sender, deps)
  assert.equal(answer.ok, false)
  assert.equal(answer.status, 400)
  assert.deepEqual(fetched, [])
  const runtime = { sendMessage: (_id, msg, cb) => handle(msg, sender, deps).then(cb) }
  assert.equal(await withChrome(runtime, () => extensionPresent('abc')), true)
})
