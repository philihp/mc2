// Statistics of the archived tasks of one year, for each pilot. Pure: no file,
// no clock. The input is the capture that scripts/pilot-stats.js reads.
import {
  both,
  ascend,
  countBy,
  descend,
  filter,
  groupBy,
  indexBy,
  map,
  mean,
  pipe,
  prop,
  reduce,
  sortWith,
  sum,
  take,
  times,
  toPairs,
  uniqBy,
  uniq,
  sortBy,
  identity,
} from 'ramda'
import {
  BLOPS_LY,
  DEFAULT_SETTINGS,
  MAX_SECURITY,
  VOLUME,
  delugeHold,
  freighterHold,
  fuelCapacity,
} from '../config.js'
import {
  distanceById,
  gateReach,
  jumpGraph,
  jumpRoutesFrom,
  systemIdByName,
} from '../planner/map.js'
import { parseNotes } from '../rc2/tasks.js'

export const HOUR = 3600000
// The tasks of one mission are all completed within this time of each other
// (the owner, 2027-01-01): no task is later than this after the first one.
export const MISSION_GAP = 6 * HOUR
export const OZONE_M3 = 0.4
export const TOP = 20

const FUEL_STRUCTURE = 'Fuel Upwell Structure'
const FUEL_GATE = 'Fuel Stargate'

// ---------- the capture → task objects ----------

// doc.tasks rows: [id, type, system, assigned_to, created_by, completed_at, notes, ...]
export const decode = (doc) =>
  map(([id, type, sys, pilot, , completedAt, notes]) => {
    const [systemId, systemName, region] = doc.systems[sys]
    const [pilotId, pilotName] = doc.people[pilot] ?? [0, 'nobody']
    return {
      id,
      type: doc.types[type],
      systemId,
      systemName,
      region,
      pilotId,
      pilot: pilotName,
      at: Date.parse(completedAt),
      notes: doc.notes[notes] ?? '',
    }
  }, doc.tasks)

// The statistics count only the fuel tasks (the owner, 2027-01-01).
export const FUEL_TYPES = [FUEL_STRUCTURE, FUEL_GATE]
export const isFuel = (task) => FUEL_TYPES.includes(task.type)
export const inYear = (year) => (task) => new Date(task.at).getUTCFullYear() === year

// ---------- cargo ----------

const count = (text) => Number(String(text).replace(/[.,\s]/g, ''))
const JF_BLOCKS = /([\d.,]+)\s+Full JF loads? of Fuel blocks/i
const JF_OZONE = /([\d.,]+)\s+JF loads? of Liquid Ozone/i
const NO_CARGO = { blocks: 0, gas: 0, ozone: 0, m3: 0 }

// One jump freighter load: the hold, less the packed hauler.
export const JF_LOAD = fuelCapacity({ ...DEFAULT_SETTINGS, kind: 'jf1' })

const withVolume = ({ blocks = 0, gas = 0, ozone = 0 }) => ({
  blocks,
  gas,
  ozone,
  m3: blocks * VOLUME.fuelBlock + gas * VOLUME.magmaticGas + ozone * OZONE_M3,
})

// What the notes of a task say that the pilot delivered.
export const cargoOf = ({ type, notes }) => {
  if (type === FUEL_STRUCTURE) {
    const exact = parseNotes(notes)
    if (exact) return withVolume(exact)
    const loads = JF_BLOCKS.exec(notes)
    return loads
      ? withVolume({ blocks: Math.floor((count(loads[1]) * JF_LOAD) / VOLUME.fuelBlock) })
      : NO_CARGO
  }
  if (type === FUEL_GATE) {
    const loads = JF_OZONE.exec(notes)
    return loads
      ? withVolume({ ozone: Math.floor((count(loads[1]) * JF_LOAD) / OZONE_M3) })
      : NO_CARGO
  }
  return NO_CARGO
}

// ---------- method: missions, ship kind, route ----------

// Sorted tasks of one pilot → lists of tasks, one list for each mission.
export const missionsOf = (tasks) =>
  reduce(
    (acc, task) => {
      const last = acc[acc.length - 1]
      if (last && task.at - last[0].at <= MISSION_GAP) last.push(task)
      else acc.push([task])
      return acc
    },
    [],
    sortWith([ascend(prop('at')), ascend(prop('id'))], tasks),
  )

// 'blops-covops', or 'jf' with the number of jump freighters: 'jf1', 'jf2', ...
export const freightersOf = (kind) => Number(/^jf(\d+)$/.exec(kind ?? '')?.[1] ?? 0)
export const kindName = (kind) => {
  const n = freightersOf(kind)
  if (n === 0) return 'Blops + Deluge'
  return n === 1 ? '1 Jump Freighter' : `${n} Jump Freighters`
}

// The hold of one more jump freighter. The first one also carries the packed hauler.
const MORE_LOAD = freighterHold(DEFAULT_SETTINGS)

// The smallest set of ships that carries the cargo of a mission in one trip.
// A pilot can have many jump freighters (the owner, 2027-01-01).
export const kindOf = (m3) =>
  m3 <= delugeHold(DEFAULT_SETTINGS.upwellHauler)
    ? 'blops-covops'
    : `jf${1 + Math.max(0, Math.ceil((m3 - JF_LOAD) / MORE_LOAD))}`

// The routes from home. A jump freighter jumps between systems with a dock and
// stops at the dock nearest to the task. A black ops jumps to any low or null
// security system, and stops in the system of the task.
// No cyno works in these regions, so no ship jumps to a system there.
export const NO_CYNO_REGIONS = ['Pochven']
export const routesFrom = (m, home, dockIds, settings = DEFAULT_SETTINGS) => {
  const canCyno = (s) => s.security < MAX_SECURITY && !NO_CYNO_REGIONS.includes(s.region)
  const docks = new Set(filter((id) => m.systems.has(id) && canCyno(m.systems.get(id)), dockIds))
  const open = pipe(filter(canCyno), map(prop('id')))([...m.systems.values()])
  const jf = jumpRoutesFrom(jumpGraph(m, [...docks, home], settings.maxLy), home)
  const blops = jumpRoutesFrom(jumpGraph(m, [...open, home], BLOPS_LY), home)
  const direct = (id) => (m.systems.has(id) ? distanceById(m, home, id) : null)
  // A jump freighter with no dock near the task (the docks of the capture are
  // the docks of today) jumps to a cyno in any low or null security system.
  const cyno = jumpRoutesFrom(jumpGraph(m, [...open, home], settings.maxLy), home)
  // The nearest system by gates that passes the test → { stop, toStop }, where
  // toStop is the gate path from the system to the stop.
  const nearest = (id, gatesOut, test) =>
    pipe(
      filter(([stop]) => test(stop)),
      sortWith([ascend(([, path]) => path.length), ascend(([stop]) => stop)]),
      (near) => (near[0] ? { stop: near[0][0], toStop: near[0][1] } : null),
    )(m.systems.has(id) ? [...gateReach(m, id, gatesOut).entries()] : [])
  // Where the jump freighters stop for a task in a system: a dock of today
  // within the gates of the settings. With none, the pilot found a place to
  // dock then (the owner, 2027-01-01): the system of the task, or, when no
  // ship can jump there, the nearest system by gates where one can.
  const freighterStops = new Map()
  const freighterStop = (id) => {
    if (!freighterStops.has(id)) {
      const dock = nearest(id, settings.maxGates, (stop) => docks.has(stop) && jf.has(stop))
      const far = dock ? null : nearest(id, m.systems.size, (stop) => cyno.has(stop))
      freighterStops.set(id, dock ? { ...dock, routes: jf } : far ? { ...far, routes: cyno } : null)
    }
    return freighterStops.get(id)
  }
  // Where the jumps of a kind end for a task in this system, or null.
  const stopOf = (kind, id) => {
    if (kind === 'shuttle') return null
    if (kind === 'blops-covops')
      return blops.has(id) ? { stop: id, toStop: [id], routes: blops } : freighterStop(id)
    return freighterStop(id)
  }
  // Light-years that the cargo of a task in this system moves, or null.
  const routeLy = (kind, id) => {
    const end = stopOf(kind, id)
    return end ? end.routes.get(end.stop).ly : direct(id)
  }
  const gates = gateReach(m, home, m.systems.size)
  const walk = (routes, id, acc = []) =>
    id === null ? acc : walk(routes, routes.get(id).prev, [id, ...acc])
  // The way to a system: { jumps: [home, ..., stop], gates: [stop, ..., system] }.
  // A shuttle, and a ship with no jump route, takes the gates from home.
  const wayTo = (kind, id) => {
    const end = stopOf(kind, id)
    return end
      ? { jumps: walk(end.routes, end.stop), gates: [...end.toStop].reverse() }
      : { jumps: [], gates: gates.get(id) ?? [] }
  }
  return { direct, routeLy, wayTo }
}

// These tasks need no cargo ship: the pilot goes in a shuttle, through gates.
export const SHUTTLE_TYPES = ['Push Butan', 'Frack Moon']
// These tasks show no way: they are usually done during a war (the owner, 2027-01-01).
export const NO_WAY_TYPES = ['Salvaging']
const hasNoWay = (task) => task.kind === null && NO_WAY_TYPES.includes(task.type)
const wayKind = (task) => task.kind ?? (SHUTTLE_TYPES.includes(task.type) ? 'shuttle' : 'jf1')
const wayOf = (routes) => (task) =>
  hasNoWay(task)
    ? { kind: null, jumps: [], gates: [] }
    : { kind: wayKind(task), ...routes.wayTo(wayKind(task), task.systemId) }
// Which task stands for a system: cargo, then other work, then shuttle, then no way.
const standsFirst = (t) =>
  t.kind !== null ? 0 : hasNoWay(t) ? 3 : SHUTTLE_TYPES.includes(t.type) ? 2 : 1

// ---------- all tasks of the year, with the numbers of each ----------

export const enrich = (tasks, routes) => {
  const cargo = new Map(map((t) => [t.id, cargoOf(t)], tasks))
  const hauls = filter((t) => cargo.get(t.id).m3 > 0, tasks)
  const kinds = new Map(
    pipe(
      groupBy((t) => String(t.pilotId)),
      Object.values,
      (lists) => lists.flatMap(missionsOf),
      (missions) =>
        missions.flatMap((mission, index) => {
          const kind = kindOf(sum(map((t) => cargo.get(t.id).m3, mission)))
          return mission.map((t) => [
            t.id,
            { kind, mission: `${t.pilotId}:${mission[0].id}:${index}` },
          ])
        }),
    )(hauls),
  )
  return map((t) => {
    const c = cargo.get(t.id)
    const how = kinds.get(t.id) ?? { kind: null, mission: null }
    const routeLy = how.kind ? routes.routeLy(how.kind, t.systemId) : null
    return {
      ...t,
      ...c,
      ...how,
      ly: routes.direct(t.systemId),
      routeLy,
      lykm3: routeLy === null ? 0 : (routeLy * c.m3) / 1000,
      month: new Date(t.at).getUTCMonth(),
      hour: new Date(t.at).getUTCHours(),
    }
  }, tasks)
}

// ---------- one pilot ----------

const sumOf = (key) => (xs) => sum(map(prop(key), xs))
const tally = (key, size) => (xs) => {
  const counts = countBy((x) => String(x[key]), xs)
  return times((i) => counts[i] ?? 0, size)
}
const ranked = (f) => pipe(toPairs, sortWith([descend(f), ascend(([key]) => key)]))

// The day of the year (0 = 1 January, UTC) of a task.
const DAY = 86400000
export const dayOfYear = (at) =>
  Math.floor((at - Date.UTC(new Date(at).getUTCFullYear(), 0, 1)) / DAY)
// The days of the year with a task, each day one time, first day first.
const daysOf = pipe(map(pipe(prop('at'), dayOfYear)), uniq, sortBy(identity))

export const pilotStats = (routes) => (tasks) => {
  const located = filter((t) => t.ly !== null, tasks)
  const hauls = filter((t) => t.kind !== null, tasks)
  const bySystem = groupBy(prop('systemName'), tasks)
  return {
    pilotId: tasks[0].pilotId,
    pilot: tasks[0].pilot,
    tasks: tasks.length,
    byMonth: tally('month', 12)(tasks),
    byHour: tally('hour', 24)(tasks),
    byType: ranked(([, n]) => n)(countBy(prop('type'), tasks)),
    locations: pipe(
      ranked(([, list]) => list.length),
      take(10),
      map(([name, list]) => ({ name, region: list[0].region, tasks: list.length, ly: list[0].ly })),
    )(bySystem),
    visited: map(
      (list) => ({ systemId: list[0].systemId, tasks: list.length, days: daysOf(list) }),
      Object.values(bySystem),
    ),
    blocks: sumOf('blocks')(tasks),
    gas: sumOf('gas')(tasks),
    ozone: sumOf('ozone')(tasks),
    m3: sumOf('m3')(tasks),
    lykm3: sumOf('lykm3')(tasks),
    averageLy: located.length ? mean(map(prop('ly'), located)) : null,
    // The three most distant systems, each with one task and the way there.
    // The task that stands for a system: one with a cargo, then one that is
    // not a shuttle task, then the first.
    distant: pipe(
      sortWith([ascend(standsFirst), ascend(prop('at')), ascend(prop('id'))]),
      uniqBy(prop('systemId')),
      sortWith([descend(prop('ly')), ascend(prop('systemName'))]),
      take(3),
      map((t) => ({ ...t, way: wayOf(routes)(t) })),
    )(located),
    methods: pipe(
      groupBy(prop('kind')),
      toPairs,
      map(([kind, list]) => ({
        kind,
        missions: new Set(map(prop('mission'), list)).size,
        tasks: list.length,
        m3: sumOf('m3')(list),
        lykm3: sumOf('lykm3')(list),
      })),
      sortWith([descend(prop('lykm3'))]),
    )(hauls),
  }
}

export const allPilots = (routes) =>
  pipe(
    groupBy((t) => String(t.pilotId)),
    Object.values,
    map(pilotStats(routes)),
    sortWith([descend(prop('lykm3')), descend(prop('tasks')), ascend(prop('pilot'))]),
  )

// ---------- the leaderboard ----------

// For each month, the top pilots by LY·km³. `from` is the place of the pilot
// in the month before, or null when the pilot was not in its list.
export const leaderboard = (tasks, size = TOP) => {
  const months = times(
    (month) =>
      pipe(
        filter((t) => t.month === month && t.lykm3 > 0),
        groupBy((t) => String(t.pilotId)),
        Object.values,
        map((list) => ({
          pilotId: list[0].pilotId,
          pilot: list[0].pilot,
          lykm3: sumOf('lykm3')(list),
        })),
        sortWith([descend(prop('lykm3')), ascend(prop('pilot'))]),
        take(size),
      )(tasks),
    12,
  )
  return months.map((rows, month) => {
    const before = indexBy(
      (r) => String(r.pilotId),
      (months[month - 1] ?? []).map((r, place) => ({ ...r, place })),
    )
    return rows.map((r, place) => ({ ...r, place, from: before[r.pilotId]?.place ?? null }))
  })
}

export const report = ({ doc, map: m, year, home = 'R4N-LD' }) => {
  const homeId = systemIdByName(m, home)
  const routes = routesFrom(m, homeId, doc.dock_systems ?? [])
  const tasks = enrich(filter(both(inYear(year), isFuel), decode(doc)), routes)
  return {
    year,
    home,
    homeId,
    tasks: tasks.length,
    pilots: allPilots(routes)(tasks),
    board: leaderboard(tasks),
  }
}
