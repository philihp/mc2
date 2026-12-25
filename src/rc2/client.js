// The site side of the extension. Sends named operations to the extension and
// never touches RC2 directly (RC2 blocks cross-origin requests with cookies).

export const NO_EXTENSION = -1

export const call = (extensionId, op, extra = {}) =>
  new Promise((resolve) => {
    const runtime = globalThis.chrome?.runtime
    const none = { ok: false, status: NO_EXTENSION, error: 'no extension' }
    if (!runtime?.sendMessage || !extensionId) return resolve(none)
    try {
      runtime.sendMessage(extensionId, { op, ...extra }, (answer) => {
        // Read lastError so that Chrome does not report it as unchecked.
        const failed = runtime.lastError !== undefined && runtime.lastError !== null
        resolve(failed || answer === undefined ? none : answer)
      })
    } catch {
      resolve(none)
    }
  })

// Everything the planner needs, read in parallel.
export const loadRc2 = async (extensionId) => {
  const [citadels, metenoxes, active] = await Promise.all([
    call(extensionId, 'listCitadels'),
    call(extensionId, 'listMetenoxes'),
    call(extensionId, 'listActiveTasks'),
  ])
  if (!citadels.ok) return citadels
  return {
    ok: true,
    data: {
      citadels: citadels.data,
      metenoxes: metenoxes.ok ? metenoxes.data : [],
      metenoxError: metenoxes.ok ? null : metenoxes.error,
      // The held tasks with their notes. Fly needs them; Plan does not.
      active: active.ok ? active.data : [],
      activeError: active.ok ? null : active.error,
    },
  }
}

// Claim: the extension opens its own window, and sends the claims only after
// the pilot confirms there. Answer: { ok: true, data: [{ id, ok, status }] }.
export const claimTasks = (extensionId, ids) => call(extensionId, 'claimTasks', { ids })

// The cyno characters. The extension keeps the tokens and returns only data.
// source: 'esi' (the EVE logins in the extension) or 'edencom' (Edencom Link).
export const loadCharacterData = (extensionId, source) =>
  call(extensionId, source === 'edencom' ? 'edencomCharacters' : 'esiCharacters')

export const addEveCharacter = (extensionId) => call(extensionId, 'esiLogin')
export const removeEveCharacter = (extensionId, characterId) =>
  call(extensionId, 'esiRemove', { characterId })
export const connectEdencom = (extensionId) => call(extensionId, 'edencomConnect')
export const disconnectEdencom = (extensionId) => call(extensionId, 'edencomDisconnect')
