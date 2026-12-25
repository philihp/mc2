// The character operations of the extension: the EVE logins (ESI) and the
// pilot's Edencom Link account. The tokens stay in the storage of the
// extension. The site gets only the character data.
//
// deps: { fetch, storage: { get(key), set(key, value), remove(key) },
//         authFlow(url) → the redirect URL, redirect(path) → the callback URL,
//         eveClientId, now() }

export const EDENCOM = 'https://edencom.link'
export const EVE_LOGIN = 'https://login.eveonline.com'
export const ESI = 'https://esi.evetech.net/latest'

export const EVE_SCOPES = [
  'esi-location.read_location.v1',
  'esi-location.read_ship_type.v1',
  'esi-clones.read_clones.v1',
  'esi-skills.read_skills.v1',
  'esi-universe.read_structures.v1',
]

const fail = (status, error) => ({ ok: false, status, error })

const b64url = (bytes) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')

const randomText = () => b64url(crypto.getRandomValues(new Uint8Array(32)))

const challengeOf = async (verifier) =>
  b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)))

// The answer in the fragment (Edencom Link) or the query (EVE) of a callback.
const paramsOf = (url, part) => {
  try {
    const u = new URL(url)
    return new URLSearchParams(part === 'hash' ? u.hash.slice(1) : u.search)
  } catch {
    return new URLSearchParams()
  }
}

const jwtPayload = (token) => {
  try {
    const body = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    return JSON.parse(atob(body))
  } catch {
    return null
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
  const params = paramsOf(answer, 'hash')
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

// ---------- EVE logins ----------

const tokenRequest = async (deps, body) => {
  const res = await deps.fetch(`${EVE_LOGIN}/v2/oauth/token`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(body).toString(),
  })
  if (!res.ok) throw new Error(`EVE login answered ${res.status}`)
  return res.json()
}

const esiLogin = async (deps) => {
  if (!deps.eveClientId) return fail(501, 'no EVE application: set EVE_CLIENT_ID in config.js')
  const verifier = randomText()
  const state = randomText().slice(0, 32)
  const url =
    `${EVE_LOGIN}/v2/oauth/authorize?` +
    new URLSearchParams({
      response_type: 'code',
      redirect_uri: deps.redirect('eve'),
      client_id: deps.eveClientId,
      scope: EVE_SCOPES.join(' '),
      code_challenge: await challengeOf(verifier),
      code_challenge_method: 'S256',
      state,
    })
  let answer
  try {
    answer = await deps.authFlow(url)
  } catch {
    return fail(499, 'the pilot closed the EVE login window')
  }
  const params = paramsOf(answer, 'search')
  if (params.get('state') !== state) return fail(400, 'the answer of the EVE login does not match')
  const code = params.get('code')
  if (!code) return fail(403, 'the pilot did not log in')
  try {
    const t = await tokenRequest(deps, {
      grant_type: 'authorization_code',
      code,
      client_id: deps.eveClientId,
      code_verifier: verifier,
    })
    const jwt = jwtPayload(t.access_token)
    const id = Number(/(\d+)$/.exec(jwt?.sub ?? '')?.[1])
    if (!Number.isSafeInteger(id)) return fail(502, 'the EVE login sent no character')
    const eve = (await deps.storage.get('eve')) ?? {}
    await deps.storage.set('eve', {
      ...eve,
      [id]: {
        id,
        name: jwt.name ?? String(id),
        access: t.access_token,
        refresh: t.refresh_token,
        expires: deps.now() + (t.expires_in ?? 1199) * 1000,
      },
    })
    return { ok: true, data: { id, name: jwt.name ?? String(id) } }
  } catch {
    return fail(502, 'the EVE login did not give a token')
  }
}

// A fresh access token. EVE can send a new refresh token; keep it.
const accessFor = async (deps, saved) => {
  if (saved.expires > deps.now() + 60000) return saved
  const t = await tokenRequest(deps, {
    grant_type: 'refresh_token',
    refresh_token: saved.refresh,
    client_id: deps.eveClientId,
  })
  const next = {
    ...saved,
    access: t.access_token,
    refresh: t.refresh_token ?? saved.refresh,
    expires: deps.now() + (t.expires_in ?? 1199) * 1000,
  }
  const eve = (await deps.storage.get('eve')) ?? {}
  await deps.storage.set('eve', { ...eve, [saved.id]: next })
  return next
}

const esiGet = async (deps, path, access) => {
  const res = await deps.fetch(`${ESI}${path}`, {
    headers: {
      accept: 'application/json',
      ...(access ? { authorization: `Bearer ${access}` } : {}),
    },
  })
  if (!res.ok) throw new Error(`ESI answered ${res.status} for ${path.split('/')[1]}`)
  return res.json()
}

const isStructure = (place) =>
  place.location_type === 'structure' || Number(place.location_id) >= 1e12

// The system of a station (public) or a structure (needs the token).
const systemOfPlace = async (deps, place, access) => {
  try {
    if (isStructure(place)) {
      const s = await esiGet(deps, `/universe/structures/${place.location_id}/`, access)
      return s.solar_system_id
    }
    const s = await esiGet(deps, `/universe/stations/${place.location_id}/`)
    return s.system_id
  } catch {
    return null
  }
}

const readCharacter = async (deps, saved) => {
  try {
    const { access, id, name } = await accessFor(deps, saved)
    const get = (what) => esiGet(deps, `/characters/${id}/${what}/`, access)
    const [location, ship, clones, skills] = await Promise.all([
      get('location'),
      get('ship'),
      get('clones'),
      get('skills'),
    ])
    const placeList = [clones.home_location, ...(clones.jump_clones ?? [])].filter(Boolean)
    const systems = await Promise.all(placeList.map((p) => systemOfPlace(deps, p, access)))
    const places = Object.fromEntries(placeList.map((p, i) => [p.location_id, systems[i]]))
    return { id, name, location, ship, clones, skills, places, pulledAt: deps.now() }
  } catch (error) {
    return { id: saved.id, name: saved.name, error: error?.message ?? 'ESI failed' }
  }
}

const esiCharacters = async (deps) => {
  const eve = (await deps.storage.get('eve')) ?? {}
  const list = Object.values(eve)
  const data = await list.reduce(
    (prev, saved) => prev.then(async (acc) => [...acc, await readCharacter(deps, saved)]),
    Promise.resolve([]),
  )
  return { ok: true, data }
}

const esiRemove = async (deps, characterId) => {
  const eve = (await deps.storage.get('eve')) ?? {}
  const { [characterId]: _gone, ...rest } = eve
  await deps.storage.set('eve', rest)
  return { ok: true, data: { removed: characterId } }
}

// op → (deps, message) → answer
export const CHARACTER_OPS = {
  edencomConnect: (deps) => edencomConnect(deps),
  edencomCharacters: (deps) => edencomCharacters(deps),
  edencomDisconnect: (deps) => edencomDisconnect(deps),
  esiLogin: (deps) => esiLogin(deps),
  esiCharacters: (deps) => esiCharacters(deps),
  esiRemove: (deps, message) =>
    Number.isSafeInteger(message.characterId) && message.characterId > 0
      ? esiRemove(deps, message.characterId)
      : Promise.resolve(fail(400, 'invalid character id')),
}
