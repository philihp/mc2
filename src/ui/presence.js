// Is the extension installed? The root page shows the home page without it,
// and the Plan and Fly modes with it.
//
// The probe sends an operation that the extension does not have. An installed
// extension refuses it with an answer (400 or 403) and fetches nothing; with no
// extension there is no answer. So the probe needs no new operation in the
// extension and reads no RC2 data.
import { NO_EXTENSION, call } from '../rc2/client.js'

const KEY = 'mission-control.extension'

export const PROBE = 'present'

export const extensionPresent = (extensionId) =>
  call(extensionId, PROBE).then((answer) => answer.status !== NO_EXTENSION)

// The last probe result, so that the page opens on the same screen with no
// flash: true, false, or null before the first probe.
export const rememberedPresence = () => {
  try {
    const saved = localStorage.getItem(KEY)
    return saved === null ? null : saved === 'true'
  } catch {
    return null
  }
}

export const rememberPresence = (present) => {
  try {
    localStorage.setItem(KEY, String(present))
  } catch {
    // Storage can be off. The probe then runs again on the next visit.
  }
}

// 'app', 'home', or 'wait' while the first probe runs.
export const screenOf = ({ demo, present }) =>
  demo || present === true ? 'app' : present === false ? 'home' : 'wait'
