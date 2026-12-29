import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  inCorporation,
  planShuttle,
  shuttleReach,
  shuttleResult,
  shuttleSystems,
  startsOf,
} from '../src/shuttle/plan.js'
import { gridMap, lineMap } from './fixtures/synthetic.js'

const now = Date.parse('2030-01-01T12:00:00Z')
const CORP = 98000001
const who = (id, systemId, extra = {}) => ({
  id,
  name: `Invented ${id}`,
  corporationId: CORP,
  systemId,
  homeSystemId: null,
  cloneSystemIds: [],
  nextCloneJumpAt: null,
  ...extra,
})
const frack = (id, systemId) => ({ id, name: `Invented Frack ${id}`, systemId })

test('only the characters of the corporation are pilots', () => {
  const pick = inCorporation(CORP)
  assert.deepEqual(
    pick([who(1, 1), who(2, 1, { corporationId: 5 }), who(3, 1, { corporationId: null })]).map(
      (c) => c.id,
    ),
    [1],
  )
  assert.deepEqual(inCorporation(null)([who(1, 1)]), [])
})

test('a clone is a start only when the clone jump is ready', () => {
  const c = who(1, 1, { cloneSystemIds: [5], homeSystemId: 9 })
  assert.deepEqual(startsOf(c, now), [
    { move: 'here', systemId: 1 },
    { move: 'clone', systemId: 5 },
    { move: 'death', systemId: 9 },
  ])
  const waiting = { ...c, nextCloneJumpAt: '2030-01-01T13:00:00Z' }
  assert.deepEqual(
    startsOf(waiting, now).map((s) => s.move),
    ['here', 'death'],
  )
})

test('the pilot with a jump clone near the fracks goes', () => {
  const m = lineMap(40)
  const result = planShuttle({
    map: m,
    fracks: [frack(101, 30), frack(102, 34), frack(103, 30)],
    characters: [who(1, 1, { cloneSystemIds: [31] }), who(2, 2), who(3, 33, { corporationId: 7 })],
    corporationId: CORP,
    now,
    home: 1,
  })
  assert.equal(result.pilot.id, 1)
  assert.deepEqual(result.start, { move: 'clone', systemId: 31 })
  assert.deepEqual(
    result.stops.map((s) => [s.systemId, s.fracks, s.gates]),
    [
      [30, [101, 103], 1],
      [34, [102], 4],
    ],
  )
  assert.deepEqual(result.stops[0].path, [31, 30])
  assert.equal(result.gates, 5)
  assert.deepEqual(result.unreachable, [])
})

test('a clone that is not ready is not used', () => {
  const m = lineMap(40)
  const result = planShuttle({
    map: m,
    fracks: [frack(101, 30)],
    characters: [who(1, 1, { cloneSystemIds: [31], nextCloneJumpAt: '2030-01-02T00:00:00Z' })],
    corporationId: CORP,
    now,
    home: 1,
  })
  assert.deepEqual(result.start, { move: 'here', systemId: 1 })
  assert.equal(result.gates, 29)
})

test('with no pilot in the corporation, a shuttle starts at home', () => {
  const m = lineMap(10)
  const result = planShuttle({
    map: m,
    fracks: [frack(1, 6), frack(2, 3)],
    characters: [who(1, 9, { corporationId: 7 })],
    corporationId: CORP,
    now,
    home: 1,
  })
  assert.equal(result.pilot, null)
  assert.deepEqual(result.start, { move: 'gates', systemId: 1 })
  assert.deepEqual(
    result.stops.map((s) => s.systemId),
    [3, 6],
  )
  assert.equal(result.gates, 5)
})

test('the route is short on a grid', () => {
  // A 6 x 6 grid. Fracks on the four corners; start at one corner.
  const m = gridMap(6, 6)
  const result = planShuttle({
    map: m,
    fracks: [frack(1, 6), frack(2, 31), frack(3, 36)],
    characters: [],
    corporationId: CORP,
    now,
    home: 1,
  })
  assert.equal(result.gates, 15)
})

test('a frack with no gate path is reported', () => {
  const m = lineMap(5)
  const result = planShuttle({
    map: m,
    fracks: [frack(1, 3), frack(2, 99)],
    characters: [],
    corporationId: CORP,
    now,
    home: 1,
  })
  assert.deepEqual(result.unreachable, [2])
  assert.equal(result.stops.length, 1)
})

test('the reach keeps gate counts and one step to each system', () => {
  const reach = shuttleReach(lineMap(10), 5, 3)
  assert.equal(reach.gates.get(8), 3)
  assert.equal(reach.gates.has(9), false)
  assert.equal(reach.next.get(8), 7)
})

test('a long path comes back whole, in the order the shuttle flies it', () => {
  const m = lineMap(40)
  const result = planShuttle({
    map: m,
    fracks: [frack(1, 40)],
    characters: [],
    corporationId: CORP,
    now,
    home: 1,
  })
  assert.equal(result.stops[0].path.length, 40)
  assert.equal(result.stops[0].path[0], 1)
  assert.equal(result.stops[0].path[39], 40)
})

test('the plan becomes one mission, or none with no frack', () => {
  const m = lineMap(5)
  const planned = planShuttle({
    map: m,
    fracks: [frack(1, 3)],
    characters: [],
    corporationId: CORP,
    now,
    home: 1,
  })
  const result = shuttleResult(planned, 1)
  assert.equal(result.missions.length, 1)
  assert.equal(result.missions[0].kind, 'shuttle')
  assert.deepEqual(result.unplanned, [])
  assert.deepEqual(shuttleSystems(planned, 1), [1, 2, 3])
  const none = planShuttle({
    map: m,
    fracks: [],
    characters: [],
    corporationId: CORP,
    now,
    home: 1,
  })
  assert.deepEqual(shuttleResult(none, 1).missions, [])
})
