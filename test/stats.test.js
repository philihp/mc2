import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { loadMap, systemIdByName } from '../src/planner/map.js'
import {
  FUEL_TYPES,
  JF_LOAD,
  MISSION_GAP,
  cargoOf,
  kindOf,
  leaderboard,
  missionsOf,
  report,
  routesFrom,
} from '../src/stats/model.js'
import { fileOf, pages } from '../src/stats/pages.js'
import { inventedCapture } from './fixtures/archive.js'

const m = loadMap(JSON.parse(readFileSync(new URL('../data/map.json', import.meta.url))))
const fuel = (notes) => cargoOf({ type: 'Fuel Upwell Structure', notes })

test('cargo: fuel blocks and gas from the notes', () => {
  assert.deepEqual(fuel('Place 15000 fuel blocks in citadel X. Runs out at None'), {
    blocks: 15000,
    gas: 0,
    ozone: 0,
    m3: 75000,
  })
  assert.deepEqual(
    fuel('Pick up drill output. Place 4.000 fuel blocks and 173400 Magmatic Gas in moondrill X'),
    { blocks: 4000, gas: 173400, ozone: 0, m3: 21734 },
  )
})

test('cargo: jump freighter loads', () => {
  assert.equal(
    fuel('Place 1 Full JF load of Fuel blocks in citadel X').blocks,
    Math.floor(JF_LOAD / 5),
  )
  const ozone = cargoOf({
    type: 'Fuel Stargate',
    notes: 'Place 1 JF load of Liquid Ozone in A » B - X',
  })
  assert.equal(ozone.ozone, Math.floor(JF_LOAD / 0.4))
  assert.ok(Math.abs(ozone.m3 - JF_LOAD) < 1)
})

test('cargo: none for other notes and other types', () => {
  assert.equal(fuel('mid\n(3 of 50)').m3, 0)
  assert.equal(cargoOf({ type: 'Special Task', notes: 'Place 15000 fuel blocks' }).m3, 0)
})

test('missions: all tasks are within the limit of the first one', () => {
  const at = (id, time) => ({ id, at: time })
  const lists = missionsOf([
    at(4, MISSION_GAP * 1.5),
    at(1, 0),
    at(3, MISSION_GAP),
    at(2, MISSION_GAP / 2),
    at(5, MISSION_GAP * 3),
  ])
  assert.deepEqual(
    lists.map((list) => list.map((t) => t.id)),
    [[1, 2, 3], [4], [5]],
  )
})

test('kind: the smallest set of ships for the cargo, in one trip', () => {
  assert.equal(kindOf(21734), 'blops-covops')
  assert.equal(kindOf(75000), 'jf1')
  assert.equal(kindOf(JF_LOAD), 'jf1')
  assert.equal(kindOf(JF_LOAD + 1), 'jf2')
  assert.equal(kindOf(JF_LOAD + 373080), 'jf2')
  assert.equal(kindOf(JF_LOAD + 373081), 'jf3')
})

const doc = inventedCapture(m, { seed: 3, tasks: 1500 })
const result = report({ doc, map: m, year: 2026 })

test('report: every fuel task of the year is with one pilot, and no other task', () => {
  const fuelTasks = doc.tasks.filter(([, type]) => FUEL_TYPES.includes(doc.types[type])).length
  assert.ok(fuelTasks > 0 && fuelTasks < 1500)
  assert.equal(result.tasks, fuelTasks)
  assert.equal(
    result.pilots.reduce((n, p) => n + p.tasks, 0),
    fuelTasks,
  )
  result.pilots.forEach((p) => assert.ok(p.byType.every(([type]) => FUEL_TYPES.includes(type))))
  result.pilots.forEach((p) => {
    assert.equal(
      p.byMonth.reduce((a, b) => a + b, 0),
      p.tasks,
    )
    assert.equal(
      p.byHour.reduce((a, b) => a + b, 0),
      p.tasks,
    )
    assert.ok(p.locations.length <= 10)
    assert.ok(p.lykm3 >= 0)
  })
})

test('report: the same input gives the same output', () => {
  assert.deepEqual(report({ doc, map: m, year: 2026 }), result)
})

test('leaderboard: places and the place of the month before', () => {
  const row = (pilotId, month, lykm3) => ({ pilotId, pilot: `p${pilotId}`, month, lykm3 })
  const board = leaderboard([row(1, 0, 5), row(2, 0, 9), row(1, 1, 7), row(3, 1, 8), row(2, 1, 1)])
  assert.deepEqual(
    board[0].map((r) => [r.pilotId, r.from]),
    [
      [2, null],
      [1, null],
    ],
  )
  assert.deepEqual(
    board[1].map((r) => [r.pilotId, r.place, r.from]),
    [
      [3, 0, null],
      [1, 1, 1],
      [2, 2, 0],
    ],
  )
  assert.deepEqual(board[2], [])
})

test('pages: one for each pilot and the index', () => {
  const all = pages(result, m)
  assert.equal(all.length, result.pilots.length + 1)
  assert.equal(new Set(all.map((p) => p.file)).size, all.length)
  assert.ok(all[0].html.includes(fileOf(result.pilots[0])))
  all.forEach((p) => assert.ok(p.html.startsWith('<!doctype html>')))
})

test('distant: three systems, no duplicates, each with a way from home', () => {
  result.pilots.forEach((p) => {
    assert.ok(p.distant.length <= 3)
    assert.equal(new Set(p.distant.map((t) => t.systemId)).size, p.distant.length)
    p.distant.forEach((t) => {
      const ids = [...t.way.jumps, ...t.way.gates]
      // A system with no gate to the rest of the map has no way.
      if (ids.length === 0) return
      assert.equal(ids[0], result.homeId)
      assert.equal(ids[ids.length - 1], t.systemId)
      if (t.way.kind === 'shuttle') assert.equal(t.way.jumps.length, 0)
    })
  })
})

test('the map of a pilot has the days of each visit and the day player', () => {
  const result = report({ doc: inventedCapture(m), map: m, year: 2026 })
  const days = result.pilots[0].visited[0].days
  assert.ok(days.length > 0)
  assert.deepEqual(
    days,
    [...new Set(days)].sort((a, b) => a - b),
  )
  assert.ok(days.every((d) => d >= 0 && d < 365))
  const page = pages(result, m).find((f) => f.file !== 'index.html').html
  assert.match(page, /<g data-days="\d+(,\d+)*">/)
  assert.match(page, /<input type="range" min="0" max="364"/)
  assert.match(page, /<button type="button">Play<\/button>/)
})

test('the leaderboard page lists 50 pilots at most', () => {
  const doc = inventedCapture(m)
  const people = [...Array(60)].map((_, i) => [900 + i, `Invented Pilot ${i}`])
  const many = {
    ...doc,
    people,
    tasks: doc.tasks.map(([id, type, sys, , ...rest], i) => [id, type, sys, i % 60, ...rest]),
  }
  const result = report({ doc: many, map: m, year: 2026 })
  assert.equal(result.pilots.length, 60)
  const all = pages(result, m)
  assert.equal(all.length, 61)
  const index = all[0].html
  const list = index.slice(index.indexOf('<h2>Top 50 pilots</h2>'))
  assert.equal(list.match(/<a href="/g).length, 50)
})

test('no way jumps through a region where no cyno works', () => {
  const pochven = new Set(
    [...m.systems.values()].filter((s) => s.region === 'Pochven').map((s) => s.id),
  )
  assert.ok(pochven.size > 0)
  const routes = routesFrom(m, systemIdByName(m, 'R4N-LD'), [])
  const far = [...m.systems.values()].filter((s) => s.region === 'Aridia').slice(0, 20)
  far.forEach((s) =>
    ['jf1', 'blops-covops'].forEach((kind) =>
      assert.ok(routes.wayTo(kind, s.id).jumps.every((id) => !pochven.has(id))),
    ),
  )
})
