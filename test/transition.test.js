import { test } from 'node:test'
import assert from 'node:assert/strict'
import { routeKind, transitionName } from '../src/ui/transition.js'

const list = { mode: 'plan', mission: null }
const mission = { mode: 'plan', mission: 'm1' }
const fly = { mode: 'fly', mission: null }
const settings = { mode: 'settings', mission: null }

test('a panel that opens, closes or changes is a panel transition', () => {
  assert.equal(routeKind(fly, list), 'panel')
  assert.equal(routeKind(mission, fly), 'panel')
  assert.equal(routeKind(fly, settings), 'panel')
  assert.equal(routeKind(settings, list), 'panel')
  assert.equal(routeKind(fly, mission, 'back'), 'panel')
})

test('in Dispatch, a step into a mission goes forward and a step out goes back', () => {
  assert.equal(routeKind(list, mission), 'forward')
  assert.equal(routeKind(mission, list), 'back')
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
