import { test } from 'node:test'
import assert from 'node:assert/strict'
import { handle, originAllowed, validIds } from '../extension/handler.js'

const allowed = ['https://mc2.example.test/*', 'http://localhost/*']
const site = { origin: 'https://mc2.example.test' }

const fakeFetch = (status, body) => {
  const calls = []
  const fn = async (url, init) => {
    calls.push({ url, init })
    return { ok: status >= 200 && status < 300, status, json: async () => body }
  }
  return { fn, calls }
}

test('origin check', () => {
  assert.equal(originAllowed(allowed, 'https://mc2.example.test'), true)
  assert.equal(originAllowed(allowed, 'http://localhost:5173'), true)
  assert.equal(originAllowed(allowed, 'https://evil.example.test'), false)
  assert.equal(originAllowed(allowed, 'http://mc2.example.test'), false)
  assert.equal(originAllowed(allowed, undefined), false)
})

test('a message from the wrong origin is rejected and sends no request', async () => {
  const f = fakeFetch(200, [])
  const answer = await handle(
    { op: 'listCitadels' },
    { origin: 'https://evil.example.test' },
    { fetch: f.fn, allowed },
  )
  assert.deepEqual(answer, { ok: false, status: 403, error: 'origin not permitted' })
  assert.equal(f.calls.length, 0)
})

test('an unknown operation is rejected, also a path in place of a name', async () => {
  const f = fakeFetch(200, [])
  const messages = [
    { op: 'deleteEverything' },
    { op: '/api/tasks/archived' },
    { op: 'toString' },
    {},
    null,
  ]
  const answers = await Promise.all(
    messages.map((msg) => handle(msg, site, { fetch: f.fn, allowed })),
  )
  answers.forEach((answer) => {
    assert.equal(answer.ok, false)
    assert.equal(answer.error, 'unknown operation')
  })
  assert.equal(f.calls.length, 0)
})

test('read operations send the cookie and return the data', async () => {
  const f = fakeFetch(200, [{ item_id: 1 }])
  const answer = await handle({ op: 'listMetenoxes' }, site, { fetch: f.fn, allowed })
  assert.deepEqual(answer, { ok: true, data: [{ item_id: 1 }] })
  assert.equal(f.calls[0].url, 'https://rc2.goonfleet.com/api/metenoxes')
  assert.equal(f.calls[0].init.credentials, 'include')
  assert.equal(f.calls[0].init.method, 'GET')
})

test('a 401 from RC2 comes back with its status', async () => {
  const f = fakeFetch(401, null)
  const answer = await handle({ op: 'listCitadels' }, site, { fetch: f.fn, allowed })
  assert.deepEqual(answer, { ok: false, status: 401, error: 'not logged in to RC2' })
})

test('invalid task ids are rejected before any request', async () => {
  const f = fakeFetch(200, {})
  ;[[1.5], ['12'], [-3], [], [2 ** 60], 'x', undefined].forEach((ids) =>
    assert.equal(validIds(ids), false),
  )
  const answer = await handle({ op: 'claimTasks', ids: [12, '13'] }, site, { fetch: f.fn, allowed })
  assert.deepEqual(answer, { ok: false, status: 400, error: 'invalid task id' })
  assert.equal(f.calls.length, 0)
})

// RC2 for the claim tests: GET /api/citadels lists structures, and each POST
// answers with the status that `claims` gives for its id.
const fakeRc2 = (claims = {}) => {
  const calls = []
  const citadels = [
    {
      item_id: 101,
      structure_name: 'Invented Keep',
      type: { type_name: 'Astrahus' },
      solar_system: { region: { region_name: 'Nowhere' } },
    },
    { item_id: 102, structure_name: 'Invented Drill', type: { type_name: 'Metenox Moon Drill' } },
  ]
  const fn = async (url, init) => {
    calls.push({ url, init })
    if (init.method === 'GET') return { ok: true, status: 200, json: async () => citadels }
    const status = claims[JSON.parse(init.body).id] ?? 200
    return { ok: status < 300, status, json: async () => ({}) }
  }
  return { fn, calls, posts: () => calls.filter((c) => c.init.method === 'POST') }
}

test('a claim that the pilot cancels sends no claim', async () => {
  const rc2 = fakeRc2()
  const shown = []
  const confirm = async (items) => (shown.push(items), false)
  const answer = await handle({ op: 'claimTasks', ids: [101] }, site, {
    fetch: rc2.fn,
    allowed,
    confirm,
  })
  assert.deepEqual(answer, { ok: false, status: 499, error: 'the pilot cancelled the claim' })
  assert.equal(rc2.posts().length, 0)
  assert.deepEqual(shown[0], [
    { id: 101, name: 'Invented Keep', type: 'Astrahus', region: 'Nowhere' },
  ])
})

test('a confirmed claim sends one POST for each task, in sequence, with the cookie', async () => {
  const rc2 = fakeRc2({ 102: 409 })
  const answer = await handle({ op: 'claimTasks', ids: [101, 102, 101] }, site, {
    fetch: rc2.fn,
    allowed,
    confirm: async () => true,
  })
  assert.deepEqual(answer, {
    ok: true,
    data: [
      { id: 101, ok: true, status: 200 },
      { id: 102, ok: false, status: 409, error: 'RC2 answered 409' },
    ],
  })
  const posts = rc2.posts()
  assert.deepEqual(
    posts.map((c) => [c.url, c.init.body, c.init.credentials]),
    [
      ['https://rc2.goonfleet.com/api/tasks/cit_fuel', '{"id":101}', 'include'],
      ['https://rc2.goonfleet.com/api/tasks/cit_fuel', '{"id":102}', 'include'],
    ],
  )
})

test('an id that is not a structure in RC2 is not sent and not shown', async () => {
  const rc2 = fakeRc2()
  const shown = []
  const answer = await handle({ op: 'claimTasks', ids: [101, 999] }, site, {
    fetch: rc2.fn,
    allowed,
    confirm: async (items) => (shown.push(items.map((i) => i.id)), true),
  })
  assert.deepEqual(shown, [[101]])
  assert.deepEqual(answer.data.at(-1), {
    id: 999,
    ok: false,
    status: 404,
    error: 'no such structure in RC2',
  })
  assert.equal(rc2.posts().length, 1)
})

test('a claim from the wrong origin opens no window', async () => {
  let opened = false
  const answer = await handle(
    { op: 'claimTasks', ids: [101] },
    { origin: 'https://evil.example.test' },
    {
      fetch: fakeRc2().fn,
      allowed,
      confirm: async () => ((opened = true), true),
    },
  )
  assert.equal(answer.status, 403)
  assert.equal(opened, false)
})

// ---------- character operations ----------

const memory = (init = {}) => {
  const data = { ...init }
  return {
    data,
    get: async (k) => data[k],
    set: async (k, v) => {
      data[k] = v
    },
    remove: async (k) => {
      delete data[k]
    },
  }
}

const redirect = (path) => `https://abcdefghijklmnopabcdefghijklmnop.chromiumapp.org/${path}`
const jsonRes = (status, body) => ({ ok: status < 300, status, json: async () => body })

test('Edencom Link connect keeps the token in the extension, and checks the state', async () => {
  const storage = memory()
  const authFlow = async (url) => {
    const u = new URL(url)
    assert.equal(u.origin + u.pathname, 'https://edencom.link/account/connect/mission-control')
    assert.equal(u.searchParams.get('redirect_uri'), redirect('edencom'))
    return `${redirect('edencom')}#token=secret-token&state=${u.searchParams.get('state')}`
  }
  const deps = { allowed, storage, authFlow, redirect, now: () => 5, fetch: async () => null }
  const answer = await handle({ op: 'edencomConnect' }, site, deps)
  assert.deepEqual(answer, { ok: true, data: { connected: true } })
  assert.equal(storage.data.edencom.token, 'secret-token')
  // The page never gets the token.
  assert.equal(JSON.stringify(answer).includes('secret-token'), false)

  const forged = await handle({ op: 'edencomConnect' }, site, {
    ...deps,
    storage: memory(),
    authFlow: async () => `${redirect('edencom')}#token=x&state=wrong`,
  })
  assert.equal(forged.ok, false)
  assert.equal(forged.status, 400)
})

test('Edencom Link characters send the token as a Bearer header', async () => {
  const calls = []
  const fetch = async (url, init) => (calls.push({ url, init }), jsonRes(200, { characters: [] }))
  const storage = memory({ edencom: { token: 't1' } })
  const answer = await handle({ op: 'edencomCharacters' }, site, { allowed, storage, fetch })
  assert.deepEqual(answer, { ok: true, data: { characters: [] } })
  assert.equal(calls[0].url, 'https://edencom.link/api/character/status')
  assert.equal(calls[0].init.headers.authorization, 'Bearer t1')
  const none = await handle({ op: 'edencomCharacters' }, site, {
    allowed,
    storage: memory(),
    fetch,
  })
  assert.equal(none.status, 401)
})

test('an EVE login without a client ID is refused before any window', async () => {
  let opened = false
  const answer = await handle({ op: 'esiLogin' }, site, {
    allowed,
    storage: memory(),
    redirect,
    authFlow: async () => ((opened = true), ''),
    eveClientId: '',
  })
  assert.equal(answer.status, 501)
  assert.equal(opened, false)
})

test('an EVE login with PKCE stores the character, and the page gets only id and name', async () => {
  const storage = memory()
  const payload = btoa(JSON.stringify({ sub: 'CHARACTER:EVE:91', name: 'Invented Alt' }))
  const authFlow = async (url) => {
    const u = new URL(url)
    assert.equal(u.searchParams.get('code_challenge_method'), 'S256')
    assert.ok(u.searchParams.get('code_challenge').length > 20)
    return `${redirect('eve')}?code=abc&state=${u.searchParams.get('state')}`
  }
  const fetch = async (url, init) => {
    assert.equal(url, 'https://login.eveonline.com/v2/oauth/token')
    const body = new URLSearchParams(init.body)
    assert.equal(body.get('grant_type'), 'authorization_code')
    assert.ok(body.get('code_verifier'))
    assert.equal(body.get('client_secret'), null)
    return jsonRes(200, { access_token: `h.${payload}.s`, refresh_token: 'r1', expires_in: 1199 })
  }
  const answer = await handle({ op: 'esiLogin' }, site, {
    allowed,
    storage,
    redirect,
    authFlow,
    fetch,
    eveClientId: 'client-1',
    now: () => 0,
  })
  assert.deepEqual(answer, { ok: true, data: { id: 91, name: 'Invented Alt' } })
  assert.equal(storage.data.eve[91].refresh, 'r1')
})

test('ESI characters refresh an old token, read four endpoints and the clone places', async () => {
  const storage = memory({
    eve: { 91: { id: 91, name: 'Invented Alt', access: 'old', refresh: 'r1', expires: 0 } },
  })
  const seen = []
  const fetch = async (url, init) => {
    seen.push(url.replace('https://esi.evetech.net/latest', ''))
    if (url.includes('/oauth/token'))
      return jsonRes(200, { access_token: 'new', refresh_token: 'r2', expires_in: 1199 })
    if (url.endsWith('/location/')) return jsonRes(200, { solar_system_id: 5 })
    if (url.endsWith('/ship/')) return jsonRes(200, { ship_type_id: 32880 })
    if (url.endsWith('/clones/'))
      return jsonRes(200, {
        home_location: { location_id: 60000001, location_type: 'station' },
        jump_clones: [{ location_id: 1000000000001, location_type: 'structure' }],
      })
    if (url.endsWith('/skills/')) return jsonRes(200, { skills: [] })
    if (url.includes('/universe/stations/')) return jsonRes(200, { system_id: 7 })
    if (url.includes('/universe/structures/')) {
      assert.equal(init.headers.authorization, 'Bearer new')
      return jsonRes(200, { solar_system_id: 9 })
    }
    return jsonRes(404, {})
  }
  const answer = await handle({ op: 'esiCharacters' }, site, {
    allowed,
    storage,
    fetch,
    eveClientId: 'client-1',
    now: () => 1000,
  })
  assert.equal(answer.ok, true)
  const [c] = answer.data
  assert.deepEqual(c.places, { 60000001: 7, 1000000000001: 9 })
  assert.equal(c.location.solar_system_id, 5)
  assert.equal(storage.data.eve[91].refresh, 'r2')
  assert.equal(JSON.stringify(answer).includes('r2'), false)
  assert.equal(JSON.stringify(answer).includes('new'), false)
})

test('esiRemove checks the character id', async () => {
  const storage = memory({ eve: { 91: { id: 91 }, 92: { id: 92 } } })
  const bad = await handle({ op: 'esiRemove', characterId: '91' }, site, { allowed, storage })
  assert.equal(bad.status, 400)
  await handle({ op: 'esiRemove', characterId: 91 }, site, { allowed, storage })
  assert.deepEqual(Object.keys(storage.data.eve), ['92'])
})
