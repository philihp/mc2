import { test } from 'node:test'
import assert from 'node:assert/strict'
import { routeKind, transitionName } from '../src/ui/transition.js'

const list = { mode: 'plan', mission: null }
const mission = { mode: 'plan', mission: 'm1' }
const fly = { mode: 'fly', mission: null }
const settings = { mode: 'settings', mission: null }

test('a step into a mission or into Fly goes forward', () => {
  assert.equal(routeKind(list, mission), 'forward')
  assert.equal(routeKind(list, fly), 'forward')
  assert.equal(routeKind(mission, fly), 'forward')
  assert.equal(routeKind(fly, settings), 'forward')
})

test('a step out goes back', () => {
  assert.equal(routeKind(mission, list), 'back')
  assert.equal(routeKind(fly, list), 'back')
  assert.equal(routeKind(settings, mission), 'back')
})

test('a change at the same depth dissolves, unless a link gave a direction', () => {
  const other = { mode: 'plan', mission: 'm2' }
  assert.equal(routeKind(mission, other), 'dissolve')
  assert.equal(routeKind(mission, other, 'back'), 'back')
})

test('a transition name has only safe characters', () => {
  assert.equal(transitionName('mission', 'a b:c'), 'mission-a_b_c')
  assert.equal(transitionName('step', 'trip-12-1'), 'step-trip-12-1')
})
