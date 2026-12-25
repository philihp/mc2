import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  distanceById,
  gatePath,
  gateReach,
  jumpGraph,
  jumpRouter,
  loadMap,
  systemIdByName,
} from '../src/planner/map.js'
import { lineMap } from './fixtures/synthetic.js'

const real = loadMap(JSON.parse(readFileSync(new URL('../data/map.json', import.meta.url))))
const id = (name) => systemIdByName(real, name)

test('map loads every system', () => {
  assert.equal(real.systems.size, 5432)
  assert.equal(real.systems.get(id('C-J6MT')).region, 'Insmother')
})

test('light-year distances agree with the spec (section 7)', () => {
  assert.equal(distanceById(real, id('C-J6MT'), id('27-HP0')), 5.895)
  assert.equal(distanceById(real, id('C-J6MT'), id('MJ-LGH')), 1.219)
  assert.equal(distanceById(real, id('C-J6MT'), id('ROJ-B0')), 7.61)
})

test('gate reach walks out to the limit and no farther', () => {
  const m = lineMap(6) // 1 - 2 - 3 - 4 - 5 - 6
  const reach = gateReach(m, 1, 2)
  assert.deepEqual([...reach.keys()].sort(), [1, 2, 3])
  assert.deepEqual(reach.get(3), [1, 2, 3])
  assert.deepEqual(gatePath(m, 1, 3, 2), [1, 2, 3])
  assert.equal(gatePath(m, 1, 4, 2), null)
})

test('gate reach on the real map uses real neighbours', () => {
  const start = id('C-J6MT')
  const reach = gateReach(real, start, 1)
  assert.deepEqual(
    [...reach.keys()].filter((k) => k !== start).sort(),
    [...real.systems.get(start).neighbours].sort(),
  )
})

test('jump graph routes with fewest jumps, then least LY', () => {
  const m = lineMap(5, 6) // systems 6 LY apart in a line
  const g = jumpGraph(m, [1, 2, 3, 4, 5], 10)
  const r = jumpRouter(g)
  assert.deepEqual(r.path(1, 5), [1, 2, 3, 4, 5])
  assert.equal(r.cost(1, 5).jumps, 4)
  const far = jumpRouter(jumpGraph(m, [1, 2, 3, 4, 5], 13))
  assert.equal(far.cost(1, 5).jumps, 2)
  assert.equal(r.path(1, 1).length, 1)
})

test('no route when a gap is wider than the jump range', () => {
  const m = lineMap(3, 11)
  const r = jumpRouter(jumpGraph(m, [1, 2, 3], 10))
  assert.equal(r.path(1, 3), null)
  assert.equal(r.cost(1, 2), null)
})
