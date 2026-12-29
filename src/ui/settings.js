// What the site keeps in localStorage (the owner, 2026-12-25: store
// everything there). The keys match the diagram of the landing page:
// mission-control.settings, .rc2 and .missions. Later stages add .characters
// and .flight. Nothing here leaves the browser.
import { DEFAULT_KIND, DEFAULT_SETTINGS, kindById } from '../config.js'
import { DEFAULT_MODE, DEFAULT_SCHEME } from './schemes.js'

const PREFIX = 'mission-control.'
const SETTINGS = `${PREFIX}settings`
const RC2 = `${PREFIX}rc2`
const MISSIONS = `${PREFIX}missions`
const FLIGHT = `${PREFIX}flight`
const CHARACTERS = `${PREFIX}characters`
// Keys of the first builds. They are read one time and then removed.
const OLD = { [SETTINGS]: `${PREFIX}settings.v2`, [RC2]: `${PREFIX}rc2.v1` }

// The Chrome Web Store gives the published extension its ID. The development
// build (pnpm build:extension -- --dev) keeps a fixed key, so it has its own
// ID, and the site uses it on localhost.
export const STORE_EXTENSION_ID = 'cklaifblfiabbfkmnpkpmoalaeilpbpo'
export const DEV_EXTENSION_ID = 'ncijhmjnndkpjfchakobbhklpbnjogbp'
const KNOWN_IDS = [STORE_EXTENSION_ID, DEV_EXTENSION_ID]

// The Chrome Web Store page of the published extension.
export const STORE_URL =
  import.meta.env?.VITE_EXTENSION_URL ??
  `https://chromewebstore.google.com/detail/${STORE_EXTENSION_ID}`

const onLocalhost = () => globalThis.location?.hostname === 'localhost'

export const DEFAULT_EXTENSION_ID =
  import.meta.env?.VITE_EXTENSION_ID ?? (onLocalhost() ? DEV_EXTENSION_ID : STORE_EXTENSION_ID)

const read = (key) => {
  try {
    const value = localStorage.getItem(key)
    if (value !== null || !OLD[key]) return JSON.parse(value ?? 'null')
    const old = localStorage.getItem(OLD[key])
    if (old === null) return null
    localStorage.setItem(key, old)
    localStorage.removeItem(OLD[key])
    return JSON.parse(old)
  } catch {
    return null
  }
}

const write = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Storage can be full or off. The value then lasts for this page only.
  }
}

export const defaults = () => ({
  extensionId: DEFAULT_EXTENSION_ID,
  kind: DEFAULT_KIND,
  home: DEFAULT_SETTINGS.home,
  returnVia: DEFAULT_SETTINGS.returnVia,
  // Upwell Hauler of the hauler pilots: an infrastructure hold has 10% more
  // for each level.
  upwellHauler: DEFAULT_SETTINGS.upwellHauler,
  // The jump freighter: its hull, the level of the freighter skill of its
  // race, and the cargo expanders in its low slots.
  freighter: DEFAULT_SETTINGS.freighter,
  freighterLevel: DEFAULT_SETTINGS.freighterLevel,
  expander: DEFAULT_SETTINGS.expander,
  // The RC2 name the pilot flies as, selected on Fly. Fly shows the tasks that
  // this name holds.
  pilot: null,
  // Where the cyno characters come from: 'edencom' (the pilot's Edencom Link
  // account) or 'none'.
  characterSource: 'none',
  // The ids of the characters that do not light cynos.
  cynoOff: [],
  // With no character list: how many characters the pilot can use as cynos.
  // They have no names and take the gates from home.
  cynoCount: 0,
  // The colors of the page (schemes.js), and if they are light, dark or as the
  // system setting is.
  scheme: DEFAULT_SCHEME,
  schemeMode: DEFAULT_MODE,
})

// The first builds kept a size in m³ in place of a kind.
const kindOf = (saved) =>
  kindById(saved.kind)?.planned ? saved.kind : saved.missionSize === 700000 ? 'jf2' : DEFAULT_KIND

export const loadSettings = () => {
  const saved = read(SETTINGS) ?? {}
  const base = defaults()
  // The first builds kept a list of RC2 names; the first one is the pilot.
  // holds and haulerSpace were settings before the holds came from the skill.
  const { missionSize: _old, holds: _holds, haulerSpace: _space, rc2Names, ...rest } = saved
  if (rest.pilot === undefined && Array.isArray(rc2Names)) rest.pilot = rc2Names[0] ?? null
  // The first builds could read characters with EVE logins in the extension.
  if (rest.characterSource === 'esi') rest.characterSource = 'none'
  // A saved ID that is one of the two known IDs follows the default, so the
  // site changes to the store ID without the pilot changing a setting.
  if (KNOWN_IDS.includes(rest.extensionId)) delete rest.extensionId
  return { ...base, ...rest, kind: kindOf(saved) }
}

export const saveSettings = (settings) => write(SETTINGS, settings)

// Only the planner fields go to the worker.
export const plannerSettings = (s, kind) => ({
  kind,
  home: s.home,
  returnVia: s.returnVia,
  upwellHauler: s.upwellHauler ?? 5,
  freighter: s.freighter,
  freighterLevel: s.freighterLevel,
  expander: s.expander,
})

// The last RC2 read, so that the page opens with data.
export const loadSnapshot = () => {
  const saved = read(RC2)
  return saved && Array.isArray(saved.tasks) && Array.isArray(saved.docks) ? saved : null
}

export const saveSnapshot = (snapshot) => write(RC2, snapshot)

// The last plans: { key, [kind]: answer }. The key holds every input of the
// plan, so stored plans show only while they agree with the data.
export const loadPlans = () => {
  const saved = read(MISSIONS)
  return saved && typeof saved.key === 'string' ? saved : {}
}

export const savePlans = (plans) => write(MISSIONS, plans)

// The cyno characters as the last read gave them: { source, fetchedAt, list,
// errors }. The tokens are never here: they stay in the extension.
export const loadCharacters = () => {
  const saved = read(CHARACTERS)
  return saved && Array.isArray(saved.list) ? saved : null
}

export const saveCharacters = (characters) => write(CHARACTERS, characters)

// The characters that the planner may use.
export const cynoCharacters = (characters, settings) =>
  characters && characters.source === settings.characterSource
    ? characters.list.filter((c) => !(settings.cynoOff ?? []).includes(c.id))
    : []

// The flight in progress: its plan and the marks of the steps that are done.
// It stays until the pilot ends the flight.
export const loadFlight = () => {
  const saved = read(FLIGHT)
  return saved && Array.isArray(saved.log) && saved.mission ? saved : null
}

export const saveFlight = (flight) => write(FLIGHT, flight)

export const clearFlight = () => {
  try {
    localStorage.removeItem(FLIGHT)
  } catch {
    // Storage is off.
  }
}

// Settings: "remove the stored data". Removes every key of this site.
export const removeStored = () => {
  try {
    Object.keys(localStorage)
      .filter((key) => key.startsWith(PREFIX))
      .forEach((key) => localStorage.removeItem(key))
  } catch {
    // Storage is off, so nothing is stored.
  }
}
