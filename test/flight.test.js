import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  currentStep,
  endAtHome,
  flightSteps,
  fueledTasks,
  markDone,
  newFlight,
  position,
  replan,
  skipTask,
  tripShare,
  undo,
} from '../src/fly/flight.js'

const jump = (from, to, kind) => ({ type: 'jump', from, to, toName: `S${to}`, ly: 5, kind })
const run = (taskId, trips) => ({ taskId, trips, gates: 0, path: [2], ship: 'Torrent', m3: 1 })

// Home 1 → stop 2 (tasks 21 in 1 trip, 22 in 2 trips) → midpoint 3 → home 1.
const mission = {
  steps: [
    jump(1, 2, 'stop'),
    { type: 'stop', stopIndex: 0 },
    jump(2, 3, 'midpoint'),
    jump(3, 1, 'home'),
  ],
  legs: [jump(1, 2, 'stop'), jump(2, 3, 'midpoint'), jump(3, 1, 'home')],
  stops: [{ systemId: 2, runs: [run(21, 1), run(22, 2)] }],
  tasks: [21, 22],
}
const tasks = { 21: { name: 'Invented A' }, 22: { name: 'Invented B' } }
const names = { 1: 'S1', 2: 'S2', 3: 'S3' }
const fresh = () => newFlight({ key: 'k', mission, tasks, names, home: 1, at: 0 })

test('steps: load, each jump, and each trip after the jump to its stop', () => {
  assert.deepEqual(
    flightSteps(mission).map((s) => s.id),
    ['load', 'jump-1', 'trip-21-1', 'trip-22-1', 'trip-22-2', 'jump-2', 'jump-3'],
  )
  assert.equal(flightSteps(mission, { load: false })[0].id, 'jump-1')
  const j = flightSteps(mission).find((s) => s.id === 'jump-3')
  assert.deepEqual([j.n, j.of], [3, 3])
})

test('with cyno characters the first step puts them in position', () => {
  const withCynos = { ...mission, cynos: [null, { name: 'Invented Alt' }, null] }
  assert.deepEqual(
    flightSteps(withCynos)
      .slice(0, 2)
      .map((s) => s.id),
    ['cynos', 'load'],
  )
  assert.equal(flightSteps(withCynos, { load: false })[0].id, 'jump-1')
})

test('the trips of a task add up to the task exactly', () => {
  const shares = [1, 2, 3].map((t) => tripShare(45001, t, 3))
  assert.equal(
    shares.reduce((a, b) => a + b),
    45001,
  )
  assert.ok(Math.max(...shares) - Math.min(...shares) <= 1)
})

test('marks move the current step, undo takes back the last one', () => {
  const steps = flightSteps(mission)
  const f1 = markDone(fresh(), steps[0], 10)
  assert.equal(currentStep(steps, f1).id, 'jump-1')
  assert.equal(f1.loaded, true)
  const f2 = markDone(f1, steps[1], 20)
  assert.equal(position(steps, f2), 2)
  assert.equal(f2.log.at(-1).label, 'S2 docked')
  const f3 = undo(f2)
  assert.equal(currentStep(steps, f3).id, 'jump-1')
  assert.equal(position(steps, f3), 1)
  assert.equal(undo(f1).loaded, false)
})

test('skip a task jumps over its trips and does not count it as fueled', () => {
  const steps = flightSteps(mission)
  const f = [steps[0], steps[1], steps[2]].reduce((acc, s, i) => markDone(acc, s, i), fresh())
  const skipped = skipTask(f, 22, 5)
  assert.equal(currentStep(steps, skipped).id, 'jump-2')
  assert.deepEqual(fueledTasks(steps, skipped), [21])
  assert.equal(currentStep(steps, undo(skipped)).id, 'trip-22-1')
})

test('the flight is complete when every step is done', () => {
  const steps = flightSteps(mission)
  const done = steps.reduce((acc, s, i) => markDone(acc, s, i), fresh())
  assert.equal(currentStep(steps, done), null)
  assert.deepEqual(fueledTasks(steps, done).sort(), [21, 22])
})

test('a plan from a system that is not home ends at the real home', () => {
  // Planned from 2 with the real home 1 as the return point: 2 → 4 → 1 → 2.
  const from2 = {
    steps: [
      jump(2, 4, 'stop'),
      { type: 'stop', stopIndex: 0 },
      jump(4, 1, 'return'),
      jump(1, 2, 'home'),
    ],
    legs: [],
    stops: [{ systemId: 4, runs: [run(23, 1)] }],
  }
  const cut = endAtHome(from2)
  assert.deepEqual(
    cut.legs.map((l) => [l.to, l.kind]),
    [
      [4, 'stop'],
      [1, 'home'],
    ],
  )
  assert.equal(cut.jumps, 2)
  assert.equal(endAtHome(mission), mission)
})

test('a new plan keeps what is done in the history of the flight', () => {
  const steps = flightSteps(mission)
  const f = [steps[0], steps[1], steps[2]].reduce((acc, s, i) => markDone(acc, s, i), fresh())
  const next = replan(f, mission, { 30: { name: 'Invented C' } }, {}, steps)
  assert.equal(next.log.length, 0)
  assert.equal(next.prior.length, 3)
  assert.deepEqual(next.fueled, [21])
  assert.equal(next.loaded, true)
  assert.equal(next.tasks[30].name, 'Invented C')
  assert.equal(undo(next).loaded, true)
})

test('black ops with a jump freighter: the Deluge leaves with the fleet, so no cynos step', () => {
  const blops = { ...mission, kind: 'blops-jf', cynos: [{ name: 'Deluge' }, null, null] }
  assert.equal(flightSteps(blops)[0].id, 'load')
})
