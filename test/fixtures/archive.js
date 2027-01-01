// An invented capture of archived tasks, in the shape that the statistics
// read. Names, places and amounts are invented; only the map is real.
import { map, times } from 'ramda'
import { distanceById, systemIdByName } from '../../src/planner/map.js'

// A small deterministic generator (mulberry32).
const random = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0
  const t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  const u = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((u ^ (u >>> 14)) >>> 0) / 4294967296
}

const NAMES = [
  'Ada',
  'Brook',
  'Cato',
  'Dune',
  'Eos',
  'Fenn',
  'Gale',
  'Hob',
  'Ione',
  'Jax',
  'Kit',
  'Lark',
  'Moss',
  'Nox',
  'Orin',
  'Pax',
  'Quill',
  'Rue',
  'Sol',
  'Tarn',
  'Ula',
  'Vey',
  'Wren',
  'Xan',
  'Yew',
  'Zed',
]
const TYPES = [
  'Fuel Upwell Structure',
  'Fuel Stargate',
  'Jump Freighter Run / Hauler Run',
  'Special Task',
  'Salvaging',
  'Frack Moon',
]
const NOTES = [
  (r) =>
    `Place ${r() < 0.5 ? 15000 : 45000} fuel blocks in citadel Invented Keep. Runs out at 2026-01-01 00:00:00`,
  () => 'Place 1 JF load of Liquid Ozone in Here » There - Invented Gate',
  () => 'invented haul\n(1 of 4)',
  () => 'invented work\n(2 of 9)',
  () => '',
  () => 'Fracking Moon Invented',
]
const DRILL = (r) =>
  `Pick up drill output. Place 4.000 fuel blocks and ${150000 + Math.floor(r() * 50000)} Magmatic Gas in moondrill Invented Drill`

export const inventedCapture = (
  m,
  { seed = 1, pilots = 26, tasks = 4000, year = 2026, home = 'R4N-LD' } = {},
) => {
  const r = random(seed)
  const homeId = systemIdByName(m, home)
  const near = [...m.systems.values()]
    .filter((s) => s.security < 0.45 && distanceById(m, homeId, s.id) < 40)
    .sort((a, b) => a.id - b.id)
  const systems = map((s) => [s.id, s.name, `region ${s.region}`, 'invented', s.security], near)
  const people = times(
    (i) => [100 + i, `${NAMES[i % NAMES.length]} Invented${i >= NAMES.length ? ` ${i}` : ''}`],
    pilots,
  )
  const start = Date.UTC(year, 0, 1)
  const rows = times((i) => {
    const type = Math.floor(r() * r() * TYPES.length)
    // A pilot with a low number does more tasks, and at one part of the day.
    const pilot = Math.floor(r() * r() * pilots)
    const dayOfYear = Math.floor(r() * 365)
    const hour = (pilot * 5 + Math.floor(r() * r() * 12)) % 24
    const at = start + dayOfYear * 86400000 + hour * 3600000 + Math.floor(r() * 3600000)
    const note = type === 0 && r() < 0.5 ? DRILL(r) : NOTES[type](r)
    return [
      1000 + i,
      type,
      Math.floor(r() * systems.length),
      pilot,
      pilot,
      new Date(at).toISOString(),
      note,
    ]
  }, tasks)
  const notes = [...new Set(map((row) => row[6], rows))]
  const noteIndex = new Map(notes.map((n, i) => [n, i]))
  return {
    types: TYPES,
    systems,
    people,
    notes,
    dock_systems: near.filter((_, i) => i % 3 === 0).map((s) => s.id),
    tasks: map((row) => [...row.slice(0, 6), noteIndex.get(row[6])], rows),
  }
}
