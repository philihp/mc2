import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { distanceById, loadMap, systemIdByName } from '../src/planner/map.js'
import { evaluator, plan, prepare, sortMissions } from '../src/planner/plan.js'
import {
  DEFAULT_SETTINGS,
  freighterHold,
  fuelCapacity,
  haulerHolds,
  missionFreighterHold,
} from '../src/config.js'
import { dockSystems, openTasks } from '../src/rc2/tasks.js'
import { citadelRow, gridMap, lineMap } from './fixtures/synthetic.js'
import { demoTasks, rng, scenario } from '../src/demo/scenario.js'

const now = Date.parse('2026-01-10T12:00:00Z')
const real = loadMap(JSON.parse(readFileSync(new URL('../data/map.json', import.meta.url))))
const inDays = (d) => new Date(now + d * 86400000).toISOString()

const task = (id, systemId, m3 = 75000, days = 3) => ({
  id,
  name: `Task ${id}`,
  type: 'Astrahus',
  systemId,
  systemName: `SYS-${systemId}`,
  region: 'Testregion',
  expires: inDays(days),
  blocks: m3 / 5,
  gas: 0,
  m3,
  estimate: true,
  doNotUse: false,
})
const dock = (systemId) => ({
  systemId,
  structures: [{ id: 900 + systemId, name: `Dock ${systemId}`, type: 'Astrahus' }],
})
const local = { home: 1 }

test('a task 2 gates from a dock is planned; a task 3 gates away is unplanned', () => {
  const m = lineMap(6, 1)
  const result = plan({
    tasks: [task(10, 3), task(11, 4)],
    dockSystems: [dock(1)],
    map: m,
    settings: local,
    now,
  })
  assert.deepEqual(
    result.missions.flatMap((x) => x.tasks),
    [10],
  )
  assert.deepEqual(result.unplanned, [{ taskId: 11, reason: 'no dock within 2 gates' }])
  const run = result.missions[0].stops[0].runs[0]
  assert.equal(run.gates, 2)
  assert.deepEqual(run.path, [1, 2, 3])
})

test('too large and no jump route are reported', () => {
  const m = lineMap(4, 12) // docks 36 LY apart: no jump between them
  const result = plan({
    tasks: [task(1, 1, 400000), task(2, 4)],
    dockSystems: [dock(1), dock(4)],
    map: m,
    settings: local,
    now,
  })
  assert.deepEqual(result.unplanned, [
    { taskId: 1, reason: 'too large' },
    { taskId: 2, reason: 'no jump route' },
  ])
})

const realCase = scenario(real, { seed: 3, taskCount: 30, now })
const realPlan = plan({ ...realCase, map: real, settings: {}, now })

test('every leg is 10 LY or less and joins permitted docking systems', () => {
  // The default "return through" system is a permitted stop too.
  const permitted = new Set([
    ...realCase.dockSystems.map((d) => d.systemId),
    systemIdByName(real, DEFAULT_SETTINGS.returnVia),
  ])
  realPlan.missions.forEach((mission) =>
    mission.legs.forEach((leg) => {
      assert.ok(leg.ly <= 10, `${leg.fromName} → ${leg.toName} is ${leg.ly} LY`)
      assert.equal(leg.ly, distanceById(real, leg.from, leg.to))
      assert.ok(permitted.has(leg.from) && permitted.has(leg.to))
      assert.ok(real.systems.get(leg.to).security < 0.45)
    }),
  )
})

test('no mission is over its fuel capacity, for both jump freighter kinds', () => {
  ;[
    ['jf1', fuelCapacity({ kind: 'jf1' })],
    ['jf2', fuelCapacity({ kind: 'jf2' })],
  ].forEach(([kind, capacity]) => {
    const result =
      kind === 'jf1' ? realPlan : plan({ ...realCase, map: real, settings: { kind }, now })
    result.missions.forEach((mission) => assert.ok(mission.m3 <= capacity))
  })
})

test('each task is in exactly one mission or in unplanned', () => {
  const placed = [
    ...realPlan.missions.flatMap((x) => x.tasks),
    ...realPlan.unplanned.map((u) => u.taskId),
  ].sort()
  assert.deepEqual(placed, realCase.tasks.map((t) => t.id).sort())
  assert.ok(realPlan.missions.length > 1)
})

test('hauler runs stay within 2 gates and every stop is a dock', () => {
  const permitted = new Set(realCase.dockSystems.map((d) => d.systemId))
  realPlan.missions.forEach((mission) =>
    mission.stops.forEach((stop) => {
      assert.ok(permitted.has(stop.systemId))
      stop.runs.forEach((run) => {
        assert.ok(run.gates <= 2)
        assert.equal(run.path[0], stop.systemId)
      })
    }),
  )
})

test('a "do not use" structure is never a stop', () => {
  // System 2 has only a "do not use" dock and a task. System 1 has a good dock.
  const rows = [
    citadelRow({ id: 1, systemId: 1, type: 'Fortizar' }),
    citadelRow({
      id: 2,
      systemId: 2,
      type: 'Astrahus',
      name: 'Old stuff - DO NOT USE',
      expires: inDays(2),
    }),
  ]
  const m = lineMap(3, 1)
  const result = plan({
    tasks: openTasks(now, rows, []),
    dockSystems: dockSystems(rows),
    map: m,
    settings: local,
    now,
  })
  const stops = result.missions.flatMap((x) => x.stops.map((s) => s.systemId))
  assert.ok(!stops.includes(2))
  assert.deepEqual(stops, [1])
  assert.equal(result.missions[0].stops[0].runs[0].gates, 1)
})

test('the same input in a different order gives the same plan', () => {
  const shuffle = (xs, seed) => {
    const r = rng(seed)
    return [...xs]
      .map((x) => [r(), x])
      .sort((a, b) => a[0] - b[0])
      .map(([, x]) => x)
  }
  const again = plan({
    tasks: shuffle(realCase.tasks, 99),
    dockSystems: shuffle(realCase.dockSystems, 98),
    map: real,
    settings: {},
    now,
  })
  assert.deepEqual(again, realPlan)
})

// All partitions of a list into non-empty blocks.
const partitions = (xs) =>
  xs.length === 0
    ? [[]]
    : partitions(xs.slice(1)).flatMap((p) => [
        [[xs[0]], ...p],
        ...p.map((_, i) => p.map((block, k) => (k === i ? [xs[0], ...block] : block))),
      ])

test('small random cases have the same cost as a brute-force search', () => {
  const m = gridMap(6, 6, 3)
  Array.from({ length: 12 }, (_, i) => i + 1).forEach((seed) => {
    const r = rng(seed)
    const n = 3 + Math.floor(r() * 6) // 3 to 8 tasks
    const pick = () => 1 + Math.floor(r() * 36)
    const docks = [...new Set([1, ...Array.from({ length: 12 }, pick)])].map(dock)
    const sizes = [41000, 75000, 150000, 225000]
    const tasks = Array.from({ length: n }, (_, k) =>
      task(100 + k, pick(), sizes[Math.floor(r() * 4)], r() * 7),
    )
    const settings = { ...local, beamWidth: 1000, maxMissionTasks: 8 }
    const result = plan({ tasks, dockSystems: docks, map: m, settings, now })
    const planned = result.missions.reduce((s, x) => s + x.cost, 0)

    const ctx = prepare({ tasks, dockSystems: docks, map: m, settings })
    const evaluate = evaluator(ctx)
    const best = partitions([...ctx.options.keys()]).reduce((acc, p) => {
      const costs = p.map((block) => evaluate(block))
      return costs.some((c) => c === null)
        ? acc
        : Math.min(
            acc,
            costs.reduce((s, c) => s + c.cost, 0),
          )
    }, Infinity)
    assert.ok(result.provenOptimal, `seed ${seed}`)
    assert.ok(
      Math.abs(planned - (best === Infinity ? 0 : best)) < 1e-6,
      `seed ${seed}: plan ${planned}, brute force ${best}`,
    )
  })
})

test('a mission counts its excursions and hauler gates; no minutes', () => {
  const m = lineMap(6, 1)
  const result = plan({
    tasks: [task(10, 1), task(11, 3, 50000)],
    dockSystems: [dock(1)],
    map: m,
    settings: local,
    now,
  })
  const [mission] = result.missions
  assert.equal(mission.excursions, 1) // task 11 is 2 gates away; task 10 is at the dock
  assert.equal(mission.haulerGates, 4) // one Torrent trip: 2 gates out, 2 back
  assert.equal(mission.minutes, undefined)
})

test('the list puts urgent missions first, then fewest jumps for each task', () => {
  const missions = [
    { id: 'a', urgent: false, jumps: 6, haulerGates: 0, tasks: [1, 2, 3] },
    { id: 'b', urgent: false, jumps: 4, haulerGates: 0, tasks: [4] },
    { id: 'c', urgent: true, jumps: 9, haulerGates: 0, tasks: [5] },
    { id: 'd', urgent: false, jumps: 6, haulerGates: 4, tasks: [6, 7, 8] },
  ]
  assert.deepEqual(
    sortMissions(missions).map((x) => x.id),
    ['c', 'a', 'd', 'b'],
  )
})

test('with a return point the route goes through it; without one it ends at home', () => {
  const m = lineMap(3, 4) // systems 4 LY apart, all within jump range
  const args = { tasks: [task(10, 2)], dockSystems: [dock(1), dock(2), dock(3)], map: m, now }
  const direct = plan({ ...args, settings: { home: 1 } }).missions[0]
  const via = plan({ ...args, settings: { home: 1, returnVia: 3 } }).missions[0]
  assert.deepEqual(
    direct.legs.map((l) => [l.from, l.to]),
    [
      [1, 2],
      [2, 1],
    ],
  )
  assert.deepEqual(
    via.legs.map((l) => [l.from, l.to, l.kind]),
    [
      [1, 2, 'stop'],
      [2, 3, 'return'],
      [3, 1, 'home'],
    ],
  )
})

test('black ops with a covert ops: a jump ends in any system, with no dock, and one Deluge load', () => {
  // Systems 3 LY apart in a line; home 1 has the only dock.
  const m = lineMap(12, 3)
  const result = plan({
    tasks: [task(10, 7, 40000), task(11, 9, 50000)],
    dockSystems: [dock(1)],
    map: m,
    settings: { home: 1, kind: 'blops-covops' },
    now,
  })
  assert.equal(result.capacity, 45000)
  assert.deepEqual(result.unplanned, [{ taskId: 11, reason: 'more than one Deluge load' }])
  const [mission] = result.missions
  assert.equal(mission.kind, 'blops-covops')
  // The Deluge takes 2 gates from system 5 (12 LY) to save the jumps to
  // system 7 (18 LY). 12 LY is more than the 8 LY of a black ops: one
  // midpoint each way, in a system with no dock.
  assert.deepEqual(
    mission.stops.map((s) => s.systemId),
    [5],
  )
  assert.equal(mission.stops[0].runs[0].ship, 'Deluge')
  assert.equal(mission.stops[0].runs[0].gates, 2)
  assert.equal(mission.jumps, 4)
  assert.ok(mission.legs.every((l) => l.ly <= 8))
  // No dock at the stop or the midpoints, only at home.
  assert.deepEqual(
    mission.legs.map((l) => l.cyno?.name ?? null),
    [null, null, null, 'Dock 1'],
  )
})

test('the Upwell Hauler level sets the Deluge load of the black ops kind', () => {
  const m = lineMap(4, 1)
  const args = { tasks: [task(10, 3, 40000)], dockSystems: [dock(1)], map: m, now }
  const low = plan({ ...args, settings: { home: 1, kind: 'blops-covops', upwellHauler: 2 } })
  assert.equal(low.capacity, 36000)
  assert.equal(low.unplanned[0].reason, 'more than one Deluge load')
})

test('black ops with a jump freighter: one freighter hold, stops at docks, Deluge trips of 45,000 m³', () => {
  const m = lineMap(12, 3)
  const result = plan({
    tasks: [task(10, 5, 100000), task(11, 6, 200000)],
    dockSystems: [dock(1), dock(3), dock(5)],
    map: m,
    settings: { home: 1, kind: 'blops-jf' },
    now,
  })
  assert.equal(result.capacity, 373080)
  const [mission] = result.missions
  assert.deepEqual(mission.tasks, [10, 11])
  assert.ok(mission.legs.every((l) => l.ly <= 8))
  // The jump freighter docks at each stop; a midpoint can be any system.
  assert.ok(mission.legs.filter((l) => l.kind !== 'midpoint').every((l) => l.cyno !== null))
  const runs = mission.stops.flatMap((s) => s.runs)
  assert.ok(runs.every((r) => r.ship === 'Deluge'))
  assert.deepEqual(
    runs.map((r) => [r.taskId, r.trips]),
    [
      [10, 3],
      [11, 5],
    ],
  )
})

test('the haulers of each kind, with Upwell Hauler at level 5 and below', () => {
  assert.deepEqual(haulerHolds({ kind: 'jf1', upwellHauler: 5 }), { Torrent: 90000 })
  assert.deepEqual(haulerHolds({ kind: 'jf2', upwellHauler: 0 }), { Torrent: 60000 })
  assert.deepEqual(haulerHolds({ kind: 'blops-jf', upwellHauler: 5 }), { Deluge: 45000 })
  assert.deepEqual(haulerHolds({ kind: 'blops-covops', upwellHauler: 4 }), { Deluge: 42000 })
})

test('a jump freighter kind gives up the space of one packed Torrent', () => {
  assert.equal(fuelCapacity({ kind: 'jf1' }), 353080)
  assert.equal(fuelCapacity({ kind: 'jf2' }), 726160)
  assert.equal(fuelCapacity({ kind: 'blops-jf' }), 373080)
})

test('a jump freighter mission flies Torrent trips of 90,000 m³', () => {
  const m = lineMap(6, 1)
  const result = plan({
    tasks: [task(10, 3, 100000)],
    dockSystems: [dock(1), dock(2)],
    map: m,
    settings: { home: 1, kind: 'jf1' },
    now,
  })
  const [run] = result.missions[0].stops.flatMap((s) => s.runs)
  assert.deepEqual([run.ship, run.trips], ['Torrent', 2])
})

test('the demo: Plan has all the tasks, and Fly has the tasks of its one mission', () => {
  const all = [{ id: 1 }, { id: 2 }, { id: 3 }]
  assert.deepEqual(demoTasks(all, {}), all)
  assert.deepEqual(demoTasks(all, { fly: true, tasks: [{ id: 2 }] }), [{ id: 2 }])
})

test('the freighter hold: the hull, 5% for each skill level, and three expanders that multiply', () => {
  assert.equal(freighterHold(), 373080)
  assert.equal(freighterHold({ freighter: 'Ark', freighterLevel: 5, expander: 't2' }), 349763)
  assert.equal(freighterHold({ freighter: 'Rhea', freighterLevel: 5, expander: 'ore' }), 386404)
  assert.equal(freighterHold({ freighter: 'Nomad', freighterLevel: 4, expander: 'none' }), 158400)
  assert.equal(freighterHold({ freighter: 'Anshar', freighterLevel: 0, expander: 't2' }), 284992)
  assert.equal(freighterHold({ freighter: undefined, expander: 'unknown' }), 373080)
  const rhea = { kind: 'jf2', freighter: 'Rhea', freighterLevel: 5, expander: 'ore' }
  assert.equal(fuelCapacity(rhea), 2 * 386404 - 20000)
  assert.equal(missionFreighterHold({ kind: 'jf2', capacity: fuelCapacity(rhea) }), 386404)
  assert.equal(missionFreighterHold({ kind: 'blops-covops', capacity: 45000 }), null)
})
