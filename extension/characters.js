// The character operations of the extension: the pilot's Edencom Link
// account. Edencom Link reads the characters from EVE; the extension never
// talks to EVE itself. The token stays in the storage of the extension. The
// site gets only the character data.
//
// deps: { fetch, storage: { get(key), set(key, value), remove(key) },
//         authFlow(url) → the redirect URL, redirect(path) → the callback URL,
//         now() }

export const EDENCOM = 'https://edencom.link'

const fail = (status, error) => ({ ok: false, status, error })

const b64url = (bytes) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')

const randomText = () => b64url(crypto.getRandomValues(new Uint8Array(32)))

// The answer in the fragment of the Edencom Link callback.
const paramsOf = (url) => {
  try {
    return new URLSearchParams(new URL(url).hash.slice(1))
  } catch {
    return new URLSearchParams()
  }
}

// ---------- Edencom Link ----------

const edencomConnect = async (deps) => {
  const state = randomText().slice(0, 32)
  const url =
    `${EDENCOM}/account/connect/mission-control?` +
    new URLSearchParams({ redirect_uri: deps.redirect('edencom'), state })
  let answer
  try {
    answer = await deps.authFlow(url)
  } catch {
    return fail(499, 'the pilot closed the Edencom Link window')
  }
  const params = paramsOf(answer)
  if (params.get('state') !== state) return fail(400, 'the answer of Edencom Link does not match')
  if (params.get('error')) return fail(403, 'the pilot did not connect Edencom Link')
  const token = params.get('token')
  if (!token) return fail(502, 'Edencom Link sent no token')
  await deps.storage.set('edencom', { token, connectedAt: deps.now() })
  return { ok: true, data: { connected: true } }
}

const edencomCharacters = async (deps) => {
  const saved = await deps.storage.get('edencom')
  if (!saved?.token) return fail(401, 'Edencom Link is not connected')
  try {
    const res = await deps.fetch(`${EDENCOM}/api/character/status`, {
      headers: { authorization: `Bearer ${saved.token}`, accept: 'application/json' },
    })
    if (!res.ok)
      return fail(
        res.status,
        res.status === 401
          ? 'Edencom Link refused the token'
          : `Edencom Link answered ${res.status}`,
      )
    return { ok: true, data: await res.json() }
  } catch {
    return fail(0, 'cannot reach Edencom Link')
  }
}

const edencomDisconnect = async (deps) => {
  await deps.storage.remove('edencom')
  return { ok: true, data: { connected: false } }
}

// op → (deps, message) → answer
export const CHARACTER_OPS = {
  edencomConnect: (deps) => edencomConnect(deps),
  edencomCharacters: (deps) => edencomCharacters(deps),
  edencomDisconnect: (deps) => edencomDisconnect(deps),
}
