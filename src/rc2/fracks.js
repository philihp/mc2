// The fracks from the RC2 moon extractions: one frack for each extraction that
// is not hidden and has a system. The shuttle visits every frack.
import { ascend, filter, map, path, pathOr, pipe, prop, reject, sortWith } from 'ramda'

const systemOf = path(['citadel', 'solar_system', 'solar_system_id'])
const time = (iso) => {
  const t = Date.parse(iso ?? '')
  return Number.isFinite(t) ? t : null
}

const toFrack = (row) => ({
  id: row.moon_id ?? path(['moon', 'item_id'], row),
  name: pathOr(String(row.moon_id ?? ''), ['moon', 'item_name'], row),
  structure: pathOr(null, ['citadel', 'structure_name'], row),
  systemId: systemOf(row),
  arrival: time(row.arrival_time),
  autofrack: time(row.autofrack_time),
  lastFracked: time(path(['citadel', 'last_fracked_at'], row)),
})

export const fracksFrom = (rows) =>
  Array.isArray(rows)
    ? pipe(
        reject(path(['citadel', 'gsf_data', 'hidden'])),
        filter(systemOf),
        map(toFrack),
        filter(prop('id')),
        sortWith([ascend((f) => f.arrival ?? Infinity), ascend(prop('id'))]),
      )(rows)
    : []
