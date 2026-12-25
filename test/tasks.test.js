import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  dockSystems,
  fuelFor,
  isOpenTask,
  moduleCount,
  openTasks,
  parseNotes,
} from '../src/rc2/tasks.js'
import { citadelRow } from './fixtures/synthetic.js'

const now = Date.parse('2026-01-10T12:00:00Z')
const inHours = (h) => new Date(now + h * 3600000).toISOString()
const inDays = (d) => inHours(d * 24)

test('open task rule: boundary at exactly 7 days', () => {
  const open = isOpenTask(now)
  assert.equal(open(citadelRow({ id: 1, systemId: 1, expires: inDays(7) })), false)
  assert.equal(open(citadelRow({ id: 1, systemId: 1, expires: inHours(7 * 24 - 1) })), true)
  assert.equal(open(citadelRow({ id: 1, systemId: 1, expires: inDays(2) })), true)
})

test('open task rule: claimed, hidden and low power rows are not open', () => {
  const open = isOpenTask(now)
  assert.equal(
    open(citadelRow({ id: 1, systemId: 1, expires: inDays(2), taskedTo: 'Someone' })),
    false,
  )
  assert.equal(open(citadelRow({ id: 1, systemId: 1, expires: inDays(2), hidden: true })), false)
  assert.equal(open(citadelRow({ id: 1, systemId: 1, expires: null })), false)
})

const svc = (name, online = true) => ({ name, online })

test('module count: research services are one module, offline ones do not count', () => {
  const row = citadelRow({
    id: 1,
    systemId: 1,
    services: [
      svc('Blueprint Copying'),
      svc('Material Efficiency Research'),
      svc('Time Efficiency Research'),
      svc('Manufacturing (Standard)'),
      svc('Reprocessing', false),
    ],
  })
  assert.equal(moduleCount(row), 2)
  assert.equal(moduleCount(citadelRow({ id: 2, systemId: 1 })), 1)
})

test('fuel for each row of the table in section 5', () => {
  const drill = citadelRow({
    id: 1,
    systemId: 1,
    type: 'Metenox Moon Drill',
    expires: inHours(100.5),
  })
  assert.deepEqual(fuelFor(now, drill, 40200), { blocks: 8000 - 5 * 100, gas: 500000 - 40200 })
  assert.deepEqual(
    fuelFor(
      now,
      citadelRow({ id: 2, systemId: 1, type: 'Ansiblex Jump Bridge', expires: inDays(3) }),
    ),
    { blocks: 45000, gas: 0 },
  )
  assert.deepEqual(
    fuelFor(
      now,
      citadelRow({ id: 3, systemId: 1, type: 'Pharolux Cyno Beacon', expires: inDays(3) }),
    ),
    { blocks: 15000, gas: 0 },
  )
  assert.deepEqual(
    fuelFor(now, citadelRow({ id: 4, systemId: 1, type: 'Astrahus', expires: inDays(3) })),
    { blocks: 15000, gas: 0 },
  )
  const azbel = citadelRow({
    id: 5,
    systemId: 1,
    type: 'Azbel',
    expires: inDays(3),
    services: [
      svc('Manufacturing (Standard)'),
      svc('Blueprint Copying'),
      svc('Time Efficiency Research'),
    ],
  })
  assert.deepEqual(fuelFor(now, azbel), { blocks: 30000, gas: 0 })
})

test('open tasks carry volume and the "do not use" warning', () => {
  const rows = [
    citadelRow({ id: 9, systemId: 1, name: 'Staging - DO NOT USE', expires: inDays(1) }),
    citadelRow({ id: 3, systemId: 2, type: 'Ansiblex Jump Bridge', expires: inDays(1) }),
  ]
  const tasks = openTasks(now, rows, [])
  assert.deepEqual(
    tasks.map((t) => t.id),
    [3, 9],
  )
  assert.equal(tasks[0].m3, 225000)
  assert.equal(tasks[1].doNotUse, true)
})

test('dock systems: dockable types only, never "do not use", never high security', () => {
  const rows = [
    citadelRow({ id: 1, systemId: 10, type: 'Astrahus' }),
    citadelRow({ id: 2, systemId: 10, type: "'Moreau' Fortizar" }),
    citadelRow({ id: 3, systemId: 11, type: 'Astrahus', name: 'Do Not Use - old' }),
    citadelRow({ id: 4, systemId: 12, type: 'Pharolux Cyno Beacon' }),
    citadelRow({ id: 5, systemId: 13, type: 'Raitaru', security: 0.5 }),
    citadelRow({ id: 6, systemId: 14, type: 'Tatara', security: 0.4 }),
  ]
  const docks = dockSystems(rows)
  assert.deepEqual(
    docks.map((d) => d.systemId),
    [10, 14],
  )
  assert.deepEqual(
    docks[0].structures.map((s) => s.id),
    [1, 2],
  )
})

test('notes parser accepts 7352 and 4.000', () => {
  assert.deepEqual(
    parseNotes(
      'Pick up drill output. Place 7352 fuel blocks and 459800 Magmatic Gas in moondrill X. Runs out at 2026-12-29 06:00:00',
    ),
    { blocks: 7352, gas: 459800 },
  )
  assert.deepEqual(parseNotes('Place 4.000 fuel blocks and 165800 Magmatic Gas'), {
    blocks: 4000,
    gas: 165800,
  })
  assert.deepEqual(parseNotes('Place 15000 fuel blocks in Astrahus Y'), { blocks: 15000, gas: 0 })
  assert.equal(parseNotes('Nothing here'), null)
})
