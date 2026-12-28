// The marks in the header: one for each connection, with the age of its data
// or its fault. Pure, so that the rules have tests.
// The age of a read, short: 2m, 1h 0m.
export const shortAge = (ms) => {
  const min = Math.max(0, Math.floor(ms / 60000))
  return min < 60 ? `${min}m` : `${Math.floor(min / 60)}h ${min % 60}m`
}

// The names of the two sources, as the header shows them.
const RC2 = 'goonfleet.com'
const EDENCOM = 'edencom.link'

// RC2 data older than this gets a yellow mark.
export const OLD_RC2_MS = 30 * 60000

// conn.status: loading | ok | no-extension | login | error.
// lastAnswer: the extension answered at least one time since the page opened.
export const connectionMarks = ({ conn, data, clock, demo, lastAnswer }) => {
  if (demo)
    return [
      { key: 'extension', tone: 'off', text: 'Extension' },
      { key: 'rc2', tone: 'off', text: 'demo data' },
    ]
  const extension =
    conn.status === 'no-extension'
      ? { key: 'extension', tone: 'bad', text: 'No extension' }
      : conn.status === 'loading' && !lastAnswer
        ? { key: 'extension', tone: 'off', text: 'Extension' }
        : { key: 'extension', tone: 'ok', text: 'Extension Loaded' }
  const stored = data?.fetchedAt
    ? {
        tone: clock - data.fetchedAt > OLD_RC2_MS ? 'old' : 'ok',
        text: `${RC2} ${shortAge(clock - data.fetchedAt)} ago`,
      }
    : null
  const rc2 =
    conn.status === 'login'
      ? { tone: 'bad', text: `${RC2} 401` }
      : conn.status === 'error'
        ? { tone: 'bad', text: `${RC2} ${conn.code > 0 ? conn.code : 'error'}` }
        : conn.status === 'no-extension'
          ? { tone: 'off', text: stored ? stored.text : RC2 }
          : (stored ?? { tone: 'off', text: RC2 })
  return [extension, { key: 'rc2', ...rc2 }]
}

// Edencom Link pulls the character data from EVE each 6 hours.
export const OLD_EDENCOM_MS = 6 * 3600000

// The mark of the character data from Edencom Link. No mark when the pilot
// uses no source. charConn.status: idle | loading | ok |
// login | error. For Edencom Link, the age is of the oldest position.
export const characterMark = ({ source, charConn, characters, clock, demo }) => {
  if (demo) return { key: 'chars', tone: 'off', text: 'demo cynos' }
  if (!source || source === 'none') return null
  const label = EDENCOM
  if (charConn?.status === 'login') return { key: 'chars', tone: 'bad', text: `${label} 401` }
  if (charConn?.status === 'error')
    return {
      key: 'chars',
      tone: 'bad',
      text: `${label} ${charConn.code > 0 ? charConn.code : 'error'}`,
    }
  const at = characters?.source === source ? (characters.pulledAt ?? characters.fetchedAt) : null
  if (!at) return { key: 'chars', tone: 'off', text: label }
  return {
    key: 'chars',
    tone: clock - at > OLD_EDENCOM_MS ? 'old' : 'ok',
    text: `${label} ${shortAge(clock - at)} ago`,
  }
}

// What a refresh is reading now, or null when nothing is. The header shows a
// moving bar while this is not null.
export const syncing = ({ conn, charConn, demo }) => {
  if (demo) return null
  const parts = [
    conn?.status === 'loading' && RC2,
    charConn?.status === 'loading' && EDENCOM,
  ].filter(Boolean)
  return parts.length ? parts : null
}
