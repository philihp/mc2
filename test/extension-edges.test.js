// The edges of the extension's answers: failures, limits and order. These
// hold the behavior fixed under any rewrite of the handler.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { claimItem, handle, originAllowed, validIds } from '../extension/handler.js'

const allowed = ['https://mc2.example.test/*', 'http://localhost:5173/*']
const site = { origin: 'https://mc2.example.test' }
const citadels = [
  { item_id: 101, structure_name: 'Invented Keep' },
  { item_id: 102, structure_name: 'Invented Drill' },
  { item_id: 103 },
]

const memory = (data = {}) => ({
  data,
  get: async (k) => data[k],
  set: async (k, v) => {
    data[k] = v
  },
  remove: async (k) => {
    delete data[k]
  },
})

test('origins: a port in the pattern must match, and junk is refused', () => {
  assert.equal(originAllowed(allowed, 'http://localhost:5173'), true)
  assert.equal(originAllowed(allowed, 'http://localhost:4000'), false)
  assert.equal(originAllowed(allowed, 'not a url'), false)
  assert.equal(originAllowed(allowed, 42), false)
  assert.equal(originAllowed(['junk', 'https://mc2.example.test/*'], site.origin), true)
  assert.equal(originAllowed([], site.origin), false)
})

test('ids: at most 50 positive safe integers', () => {
  assert.equal(validIds([1, 2, 3]), true)
  assert.equal(validIds(Array.from({ length: 50 }, (_, i) => i + 1)), true)
  assert.equal(validIds(Array.from({ length: 51 }, (_, i) => i + 1)), false)
  assert.equal(validIds([0]), false)
  assert.equal(validIds(null), false)
})

test('claim items name the structure, else its id', () => {
  assert.deepEqual(claimItem({ item_id: 7 }), { id: 7, name: '7', type: '', region: '' })
  assert.deepEqual(
    claimItem({
      item_id: 8,
      structure_name: 'Invented',
      type: { type_name: 'Fortizar' },
      solar_system: { region: { region_name: 'Nowhere' } },
    }),
    { id: 8, name: 'Invented', type: 'Fortizar', region: 'Nowhere' },
  )
})

test('a read that cannot reach RC2, or that RC2 refuses, says so', async () => {
  const down = async () => {
    throw new Error('offline')
  }
  const sync = () => {
    throw new Error('offline')
  }
  const refused = async () => ({ ok: false, status: 500, json: async () => null })
  const ask = (fetch) => handle({ op: 'listActiveTasks' }, site, { fetch, allowed })
  assert.deepEqual(await ask(down), { ok: false, status: 0, error: 'cannot reach RC2' })
  assert.deepEqual(await ask(sync), { ok: false, status: 0, error: 'cannot reach RC2' })
  assert.deepEqual(await ask(refused), { ok: false, status: 500, error: 'RC2 answered 500' })
})

// RC2 whose claims answer only when let go, to see the order of the claims.
const slowRc2 = () => {
  const log = []
  const waiting = []
  const fetch = async (url, init) => {
    if (init.method === 'GET') return { ok: true, status: 200, json: async () => citadels }
    const id = JSON.parse(init.body).id
    log.push(`start ${id}`)
    await new Promise((resolve) => waiting.push(resolve))
    log.push(`end ${id}`)
    if (id === 103) throw new Error('offline')
    return { ok: true, status: 201, json: async () => ({}) }
  }
  return { fetch, log, waiting }
}

test('claims go one at a time, and a lost one says it could not reach RC2', async () => {
  const rc2 = slowRc2()
  const answer = handle({ op: 'claimTasks', ids: [101, 999, 103, 102] }, site, {
    fetch: rc2.fetch,
    allowed,
    confirm: async () => true,
  })
  const release = async () => {
    while (rc2.log.filter((l) => l.startsWith('end')).length < 3) {
      await new Promise((resolve) => setTimeout(resolve, 5))
      rc2.waiting.splice(0).forEach((resolve) => resolve())
    }
  }
  await release()
  assert.deepEqual(rc2.log, [
    'start 101',
    'end 101',
    'start 103',
    'end 103',
    'start 102',
    'end 102',
  ])
  assert.deepEqual(await answer, {
    ok: true,
    data: [
      { id: 101, ok: true, status: 201 },
      { id: 103, ok: false, status: 0, error: 'cannot reach RC2' },
      { id: 102, ok: true, status: 201 },
      { id: 999, ok: false, status: 404, error: 'no such structure in RC2' },
    ],
  })
})

test('a claim of only unknown ids opens no window', async () => {
  let asked = false
  const fetch = async () => ({ ok: true, status: 200, json: async () => citadels })
  const answer = await handle({ op: 'claimTasks', ids: [998, 999] }, site, {
    fetch,
    allowed,
    confirm: async () => (asked = true),
  })
  assert.deepEqual(answer, { ok: false, status: 404, error: 'no such structure in RC2' })
  assert.equal(asked, false)
})

test('a claim when RC2 refuses the list of structures gives that answer', async () => {
  const fetch = async () => ({ ok: false, status: 401, json: async () => null })
  const answer = await handle({ op: 'claimTasks', ids: [101] }, site, {
    fetch,
    allowed,
    confirm: async () => true,
  })
  assert.deepEqual(answer, { ok: false, status: 401, error: 'not logged in to RC2' })
})

test('a list of structures that is not a list means no structures', async () => {
  const fetch = async () => ({ ok: true, status: 200, json: async () => ({ nope: true }) })
  const answer = await handle({ op: 'claimTasks', ids: [101] }, site, {
    fetch,
    allowed,
    confirm: async () => true,
  })
  assert.equal(answer.status, 404)
})

const redirect = (path) => `https://abcdefghijklmnopabcdefghijklmnop.chromiumapp.org/${path}`
const connect = (authFlow, storage = memory()) =>
  handle({ op: 'edencomConnect' }, site, { allowed, storage, authFlow, redirect, now: () => 5 })
const stateOf = (url) => new URL(url).searchParams.get('state')

test('Edencom Link connect: the answers that are not a token', async () => {
  assert.deepEqual(
    await connect(async () => {
      throw new Error('closed')
    }),
    { ok: false, status: 499, error: 'the pilot closed the Edencom Link window' },
  )
  assert.deepEqual(
    await connect(async (url) => `${redirect('edencom')}#error=denied&state=${stateOf(url)}`),
    { ok: false, status: 403, error: 'the pilot did not connect Edencom Link' },
  )
  assert.deepEqual(await connect(async (url) => `${redirect('edencom')}#state=${stateOf(url)}`), {
    ok: false,
    status: 502,
    error: 'Edencom Link sent no token',
  })
  assert.deepEqual(await connect(async () => 'not a url'), {
    ok: false,
    status: 400,
    error: 'the answer of Edencom Link does not match',
  })
})

test('Edencom Link connect: a fresh state of 32 characters each time, and the time', async () => {
  const states = []
  const storage = memory()
  const flow = async (url) => {
    states.push(stateOf(url))
    return `${redirect('edencom')}#token=t&state=${stateOf(url)}`
  }
  await connect(flow, storage)
  await connect(flow, storage)
  assert.equal(states[0].length, 32)
  assert.match(states[0], /^[A-Za-z0-9_-]+$/)
  assert.notEqual(states[0], states[1])
  assert.deepEqual(storage.data.edencom, { token: 't', connectedAt: 5 })
})

test('Edencom Link characters: refused, failed and unreachable', async () => {
  const storage = memory({ edencom: { token: 't1' } })
  const ask = (fetch) => handle({ op: 'edencomCharacters' }, site, { allowed, storage, fetch })
  const status = (code) => async () => ({ ok: false, status: code, json: async () => null })
  assert.deepEqual(await ask(status(401)), {
    ok: false,
    status: 401,
    error: 'Edencom Link refused the token',
  })
  assert.deepEqual(await ask(status(503)), {
    ok: false,
    status: 503,
    error: 'Edencom Link answered 503',
  })
  assert.deepEqual(
    await ask(async () => {
      throw new Error('offline')
    }),
    { ok: false, status: 0, error: 'cannot reach Edencom Link' },
  )
  const calls = []
  await ask(async (url, init) => (calls.push(init), { ok: true, json: async () => ({}) }))
  assert.deepEqual(calls[0], {
    credentials: 'omit',
    headers: { authorization: 'Bearer t1', accept: 'application/json' },
  })
})

test('Edencom Link disconnect forgets the token', async () => {
  const storage = memory({ edencom: { token: 't1' } })
  const answer = await handle({ op: 'edencomDisconnect' }, site, { allowed, storage })
  assert.deepEqual(answer, { ok: true, data: { connected: false } })
  assert.equal(storage.data.edencom, undefined)
})
