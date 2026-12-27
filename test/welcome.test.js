import { test } from 'node:test'
import assert from 'node:assert/strict'
import { STEP_COUNT, view } from '../src/welcome/view.js'
import { stamp } from '../src/welcome/stamp.js'

const steps = Array.from({ length: STEP_COUNT }, (_, i) => view(i))
const each = (pick) => steps.map(pick)

test('there are three steps, each with a title and a text', () => {
  assert.equal(STEP_COUNT, 3)
  assert.deepEqual(
    view(0).steps.map((s) => s.title),
    ['Install the extension.', 'Extension reads fuel tasks.', 'Pick a mission plan.'],
  )
  assert.ok(view(0).steps.every((s) => s.body.length > 0))
})

test('step 1 marks only the extension', () => {
  const v = view(0)
  assert.equal(v.extension, 'active')
  assert.deepEqual([v.rc2, v.edencom, v.message, v.page], ['idle', 'idle', 'idle', 'idle'])
})

test('step 2 reads from RC2, and the connections stay', () => {
  assert.deepEqual(
    each((v) => v.rc2),
    ['idle', 'active', 'done'],
  )
  assert.deepEqual(
    each((v) => v.extension),
    ['active', 'active', 'done'],
  )
  assert.deepEqual(
    each((v) => v.edencom),
    ['idle', 'done', 'done'],
  )
})

test('step 3 marks the page and shows the route', () => {
  assert.deepEqual(
    each((v) => v.page),
    ['idle', 'idle', 'active'],
  )
  assert.deepEqual(
    each((v) => v.route),
    [false, false, true],
  )
  assert.deepEqual(
    each((v) => v.planner),
    ['no data', 'data received', 'route ready'],
  )
})

test('the localStorage rows fill as the steps go', () => {
  assert.deepEqual(
    each((v) => v.store.filter((row) => row.value !== 'empty').length),
    [1, 3, 5],
  )
})

test('the step list marks one step', () => {
  steps.forEach((v, i) => {
    assert.deepEqual(
      v.steps.map((s) => s.current),
      [0, 1, 2].map((n) => n === i),
    )
  })
})

test('the only system name is the home system', () => {
  const names = JSON.stringify(steps).match(/\b[A-Z0-9]{1,4}-[A-Z0-9]{2,5}\b/g) ?? []
  assert.ok(names.length > 0)
  assert.ok(names.every((name) => name === 'C-J6MT'))
})

test('the stamp shows the build minute and the short commit, with a link', () => {
  assert.deepEqual(
    stamp({ time: '2026-12-27T04:48:12.000Z', sha: 'ba72f7420d602add1d0c343674f26c68e28dbf46' }),
    {
      when: '2026-12-27 04:48',
      short: 'ba72f74',
      href: 'https://github.com/philihp/mc2/commit/ba72f7420d602add1d0c343674f26c68e28dbf46',
    },
  )
})
