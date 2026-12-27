// A deterministic, invented scenario on the real map geography. The structures,
// names, ids and fuel states are all made up. No RC2 data here.
import { distanceById, systemIdByName } from '../planner/map.js'

// mulberry32: a small seeded random number generator.
export const rng = (seed) => {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const TYPES = [
  ['Astrahus', 75000, 0.4],
  ['Metenox Moon Drill', 41000, 0.25],
  ['Ansiblex Jump Bridge', 225000, 0.1],
  ['Raitaru', 150000, 0.15],
  ['Pharolux Cyno Beacon', 75000, 0.1],
]

const pickType = (r) => {
  const x = r()
  const hit = TYPES.reduce(
    (acc, [type, m3, p]) =>
      acc.found ? acc : acc.left < p ? { found: [type, m3] } : { left: acc.left - p },
    { left: x },
  )
  return hit.found ?? TYPES[0].slice(0, 2)
}

export const scenario = (m, { seed = 1, taskCount = 34, dockCount = 120, radius = 25, now }) => {
  const r = rng(seed)
  const home = systemIdByName(m, 'C-J6MT')
  const pool = [...m.systems.values()]
    .filter((s) => s.security < 0.45 && distanceById(m, home, s.id) <= radius)
    .map((s) => s.id)
    .sort((a, b) => a - b)
  const take = (n) => Array.from({ length: n }, () => pool[Math.floor(r() * pool.length)])
  const dockIds = [...new Set([home, ...take(dockCount)])].sort((a, b) => a - b)
  const dockSystems = dockIds.map((systemId, i) => ({
    systemId,
    structures: [{ id: 9000000 + i, name: `Invented Dock ${i}`, type: 'Astrahus' }],
  }))
  // Most real tasks have a dock in the same system; the rest are random.
  const taskSystems = Array.from({ length: taskCount }, () =>
    r() < 0.8 ? dockIds[Math.floor(r() * dockIds.length)] : pool[Math.floor(r() * pool.length)],
  )
  const tasks = taskSystems.map((systemId, i) => {
    const [type, m3] = pickType(r)
    const days = r() * 7
    return {
      id: 1000 + i,
      name: `Invented ${type} ${i}`,
      type,
      systemId,
      systemName: m.systems.get(systemId).name,
      region: m.systems.get(systemId).region,
      expires: new Date(now + days * 86400000).toISOString(),
      blocks: type === 'Metenox Moon Drill' ? 7200 : m3 / 5, // a drill: 36,000 m³ of blocks
      gas: type === 'Metenox Moon Drill' ? 500000 : 0, // and 5,000 m³ of gas
      m3,
      estimate: true,
      doNotUse: false,
    }
  })
  return { tasks, dockSystems }
}

// Invented cyno characters for the demo: each in a task system, as pilots
// park cynos where the work is, with a home station and a jump clone. No real
// character data.
export const demoCharacters = (m, { seed = 3, count = 6, now, tasks = [] } = {}) => {
  const r = rng(seed)
  const home = systemIdByName(m, 'C-J6MT')
  const near = [...new Set(tasks.map((t) => t.systemId))].sort((a, b) => a - b)
  const pick = () => near[Math.floor(r() * near.length)]
  const names = ['Pell Arrow', 'Nim Harbor', 'Juno Vale', 'Rook Tallow', 'Oda Marsh', 'Tavi Marrow']
  return Array.from({ length: count }, (_, i) => ({
    id: 95000000 + i,
    name: names[i % names.length],
    systemId: pick(),
    docked: null,
    shipType: 'Venture',
    homeSystemId: i === 0 ? home : pick(),
    cloneSystemIds: [pick()],
    nextCloneJumpAt: i === 1 ? new Date(now + 6 * 3600000).toISOString() : null,
    pulledAt: new Date(now - 20 * 60000).toISOString(),
  }))
}

// The tasks of a demo plan. In Fly these are the tasks that the pilot of the
// demo claimed. In Plan these are all the tasks less the claimed ones.
export const demoTasks = (all, { fly, tasks = [], claimed = [] }) =>
  fly ? tasks : all.filter((t) => !claimed.includes(t.id))

// The answer of a demo claim: each task is claimed. Nothing goes to RC2.
export const demoClaim = (ids) => ({ ok: true, data: ids.map((id) => ({ id, ok: true })) })
