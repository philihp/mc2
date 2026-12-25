import { test } from 'node:test'
import assert from 'node:assert/strict'
import { LAST_STEP, STEP_COUNT, nextStep, view } from '../src/welcome/view.js'

const steps = Array.from({ length: STEP_COUNT }, (_, i) => view(i))
const each = (pick) => steps.map(pick)

test('the steps go in a loop', () => {
  assert.deepEqual(
    each((v) => nextStep(v.step)),
    [1, 2, 3, 4, 0],
  )
  assert.equal(LAST_STEP, 4)
})

test('step 1: only the site files move, and the service worker stores them', () => {
  const v = view(0)
  assert.equal(v.host, 'active')
  assert.deepEqual([v.rc2, v.edencom, v.extension, v.message], ['idle', 'idle', 'idle', 'idle'])
  assert.equal(v.worker, 'active')
  assert.equal(v.hostNote, 'first load')
})

test('RC2 comes before Edencom Link, and each stays connected', () => {
  assert.deepEqual(
    each((v) => v.rc2),
    ['idle', 'active', 'done', 'done', 'done'],
  )
  assert.deepEqual(
    each((v) => v.edencom),
    ['idle', 'idle', 'active', 'done', 'done'],
  )
  assert.deepEqual(
    each((v) => v.extension),
    ['idle', 'active', 'active', 'done', 'done'],
  )
})

test('the site host is necessary only for the first load', () => {
  assert.deepEqual(
    each((v) => v.host),
    ['active', 'idle', 'idle', 'idle', 'idle'],
  )
  assert.equal(view(1).workerText, 'service worker: site files stored')
})

test('the route shows from the planner step', () => {
  assert.deepEqual(
    each((v) => v.route),
    [false, false, false, true, true],
  )
  assert.deepEqual(
    each((v) => v.planner),
    ['no data', 'data received', 'data received', 'route ready', 'route ready'],
  )
})

test('one more localStorage row has data at each step', () => {
  assert.deepEqual(
    each((v) => v.store.filter((row) => row.value !== 'empty').length),
    [1, 2, 3, 4, 5],
  )
  assert.deepEqual(
    each((v) => v.store.filter((row) => row.state === 'active').length),
    [1, 1, 1, 1, 1],
  )
})

test('the step list marks one step and counts it', () => {
  steps.forEach((v, i) => {
    assert.deepEqual(
      v.steps.map((s) => s.current),
      [0, 1, 2, 3, 4].map((n) => n === i),
    )
    assert.equal(v.count, `step ${i + 1} of 5`)
  })
})

test('the only system name is the home system', () => {
  const names = JSON.stringify(steps).match(/\b[A-Z0-9]{1,4}-[A-Z0-9]{2,5}\b/g) ?? []
  assert.ok(names.length > 0)
  assert.ok(names.every((name) => name === 'C-J6MT'))
})
