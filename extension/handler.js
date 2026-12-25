// Message handling for the extension. Pure apart from the injected fetch, so
// node:test can check it. The extension is NOT a general proxy: it accepts only
// the named operations below and rejects all others.

import { CHARACTER_OPS } from './characters.js'

export const RC2 = 'https://rc2.goonfleet.com'

export const READS = {
  listCitadels: '/api/citadels',
  listMetenoxes: '/api/metenoxes',
  listActiveTasks: '/api/tasks/active',
}

// Match an origin such as "http://localhost:5173" against manifest patterns
// such as "http://localhost/*". A pattern without a port matches any port.
export const originAllowed = (patterns, origin) => {
  if (typeof origin !== 'string') return false
  const parse = (text) => {
    try {
      return new URL(text.replace('/*', '/'))
    } catch {
      return null
    }
  }
  const o = parse(origin)
  if (!o) return false
  return patterns.some((pattern) => {
    const p = parse(pattern)
    return (
      p !== null &&
      p.protocol === o.protocol &&
      p.hostname === o.hostname &&
      (p.port === '' || p.port === o.port)
    )
  })
}

export const validIds = (ids) =>
  Array.isArray(ids) &&
  ids.length > 0 &&
  ids.length <= 50 &&
  ids.every((id) => Number.isSafeInteger(id) && id > 0)

const fail = (status, error) => ({ ok: false, status, error })

const read = async (fetchFn, path) => {
  try {
    const res = await fetchFn(RC2 + path, {
      method: 'GET',
      credentials: 'include',
      headers: { accept: 'application/json' },
    })
    if (!res.ok)
      return fail(
        res.status,
        res.status === 401 ? 'not logged in to RC2' : `RC2 answered ${res.status}`,
      )
    return { ok: true, data: await res.json() }
  } catch {
    return fail(0, 'cannot reach RC2')
  }
}

export const CLAIM = '/api/tasks/cit_fuel'

// What the confirmation window lists for one structure. The names come from
// RC2 through the extension, not from the site, so that a bug on the site
// cannot show one name and claim another structure.
export const claimItem = (row) => ({
  id: row.item_id,
  name: String(row.structure_name ?? row.item_id),
  type: String(row.type?.type_name ?? ''),
  region: String(row.solar_system?.region?.region_name ?? ''),
})

const claimOne = async (fetchFn, id) => {
  try {
    const res = await fetchFn(RC2 + CLAIM, {
      method: 'POST',
      credentials: 'include',
      headers: { accept: 'application/json', 'content-type': 'application/json' },
      body: JSON.stringify({ id }),
    })
    return res.ok
      ? { id, ok: true, status: res.status }
      : { id, ok: false, status: res.status, error: `RC2 answered ${res.status}` }
  } catch {
    return { id, ok: false, status: 0, error: 'cannot reach RC2' }
  }
}

// Claim: read the structures from RC2, let the pilot confirm in the window of
// the extension, then send one claim at a time. An id that is not a structure
// in RC2 is not sent.
const claim = async (ids, deps) => {
  const citadels = await read(deps.fetch, READS.listCitadels)
  if (!citadels.ok) return citadels
  const rows = new Map(
    (Array.isArray(citadels.data) ? citadels.data : []).map((row) => [row.item_id, row]),
  )
  const known = ids.filter((id) => rows.has(id))
  if (known.length === 0) return fail(404, 'no such structure in RC2')
  const confirmed = await deps.confirm(known.map((id) => claimItem(rows.get(id))))
  if (!confirmed) return fail(499, 'the pilot cancelled the claim')
  const sent = await known.reduce(
    (prev, id) => prev.then(async (acc) => [...acc, await claimOne(deps.fetch, id)]),
    Promise.resolve([]),
  )
  const missing = ids
    .filter((id) => !rows.has(id))
    .map((id) => ({ id, ok: false, status: 404, error: 'no such structure in RC2' }))
  return { ok: true, data: [...sent, ...missing] }
}

// message: { op, ids? }. sender: the chrome.runtime.MessageSender.
// deps: { fetch, allowed, confirm } where allowed is the list of permitted
// origin patterns, and confirm(items) opens the confirmation window and
// resolves true only when the pilot clicks Claim there.
export const handle = async (message, sender, deps) => {
  if (!originAllowed(deps.allowed, sender?.origin)) return fail(403, 'origin not permitted')
  const op = message?.op
  if (typeof op === 'string' && Object.hasOwn(READS, op)) return read(deps.fetch, READS[op])
  if (op === 'claimTasks') {
    if (!validIds(message.ids)) return fail(400, 'invalid task id')
    return claim([...new Set(message.ids)], deps)
  }
  if (typeof op === 'string' && Object.hasOwn(CHARACTER_OPS, op))
    return CHARACTER_OPS[op](deps, message)
  return fail(400, 'unknown operation')
}
