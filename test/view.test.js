import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { loadMap, systemIdByName } from '../src/planner/map.js'
import { VIEW_WIDTH, fitBox, mapView, planSystems } from '../src/planner/view.js'

const real = loadMap(JSON.parse(readFileSync(new URL('../data/map.json', import.meta.url))))
const id = (name) => systemIdByName(real, name)
const ids = ['C-J6MT', 'MJ-LGH', 'ZH-GKG', 'NI-J0B'].map(id)

test('the view shows each named system inside its frame', () => {
  const view = mapView(real, ids)
  assert.equal(view.width, VIEW_WIDTH)
  assert.ok(view.height / view.width >= 0.6 && view.height / view.width <= 1.11)
  ids.forEach((s) => {
    const [x, y] = view.systems[s]
    assert.ok(x > 0 && x < view.width && y > 0 && y < view.height, `${s} at ${x},${y}`)
  })
})

test('the view draws only gates between systems that it shows, each one time', () => {
  const view = mapView(real, ids)
  const seen = new Set()
  view.edges.forEach(([a, b]) => {
    assert.ok(a < b)
    assert.ok(view.systems[a] && view.systems[b])
    assert.ok(!seen.has(`${a}-${b}`))
    seen.add(`${a}-${b}`)
  })
  assert.ok(view.edges.length > 0)
  assert.ok(view.regions.some((r) => r.name === 'Insmother'))
})

test('the view is the same for the same systems in a different sequence', () => {
  assert.deepEqual(mapView(real, ids), mapView(real, [...ids].reverse()))
})

test('the systems of a plan include home, the jumps, the hauler paths and the tasks not planned', () => {
  const result = {
    missions: [{ legs: [{ from: 1, to: 2 }], stops: [{ runs: [{ path: [2, 5] }] }] }],
    unplanned: [{ taskId: 't' }],
  }
  const tasks = new Map([['t', { systemId: 9 }]])
  assert.deepEqual(planSystems(result, tasks, 1), [1, 2, 5, 9])
})

test('a box around some points of the view holds them and stays inside the view', () => {
  const view = { width: 1000, height: 800 }
  const box = fitBox(
    [
      [10, 20],
      [200, 120],
    ],
    view,
  )
  assert.ok(box.x >= 0 && box.y >= 0)
  assert.ok(box.x <= 10 && box.x + box.w >= 200)
  assert.ok(box.y <= 20 && box.y + box.h >= 120)
  assert.ok(box.h / box.w >= 0.6 && box.h / box.w <= 1.11)
})
