import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  assignedTasks,
  assignees,
  heldBy,
  notesById,
  personName,
  pilotChoices,
} from '../src/rc2/held.js'
import { citadelRow } from './fixtures/synthetic.js'

const now = Date.parse('2030-01-01T00:00:00Z')
const soon = '2030-01-03T00:00:00Z'

const rows = [
  citadelRow({
    id: 11,
    name: 'Invented Keep',
    type: 'Astrahus',
    systemId: 1,
    expires: soon,
    taskedTo: 'Ada Pilot',
  }),
  citadelRow({
    id: 12,
    name: 'Invented Drill',
    type: 'Metenox Moon Drill',
    systemId: 1,
    expires: soon,
    taskedTo: { name: 'Bo Hauler' },
  }),
  citadelRow({ id: 13, name: 'Invented Open', type: 'Astrahus', systemId: 1, expires: soon }),
  citadelRow({
    id: 14,
    name: 'Invented Bridge',
    type: 'Ansiblex Jump Bridge',
    systemId: 1,
    expires: soon,
    taskedTo: 'ada pilot',
  }),
]

test('a pilot name comes from a string or an object', () => {
  assert.equal(personName('Ada Pilot'), 'Ada Pilot')
  assert.equal(personName({ character_name: 'Bo' }), 'Bo')
  assert.equal(personName({ main_character: { name: 'Cy' } }), 'Cy')
  assert.equal(personName(null), null)
  assert.equal(personName('  '), null)
})

test('an active row matches its structure by an id, nested or not, or by name in the notes', () => {
  const active = [
    { id: 900, structure_id: 11, notes: 'Place 7352 fuel blocks in Invented Keep' },
    { id: 901, target: { item_id: 12 }, notes: 'Place 4.000 fuel blocks and 459800 Magmatic Gas' },
    { id: 902, notes: 'Place 45,000 fuel blocks in Invented Bridge' },
    { id: 903, structure_id: 999, notes: 'no such structure' },
  ]
  const notes = notesById(active, rows)
  assert.equal(notes.size, 3)
  assert.match(notes.get(11), /7352/)
  assert.match(notes.get(12), /4\.000/)
  assert.match(notes.get(14), /45,000/)
})

test('held tasks take the exact amounts from the notes, else the estimate', () => {
  const active = [{ structure_id: 12, notes: 'Place 4.000 fuel blocks and 459800 Magmatic Gas' }]
  const tasks = assignedTasks(now, rows, [], active)
  assert.deepEqual(
    tasks.map((t) => t.id),
    [11, 12, 14],
  )
  const drill = tasks.find((t) => t.id === 12)
  assert.equal(drill.blocks, 4000)
  assert.equal(drill.gas, 459800)
  assert.equal(drill.estimate, false)
  assert.equal(drill.assignee, 'Bo Hauler')
  assert.equal(tasks.find((t) => t.id === 11).estimate, true)
})

test('heldBy matches the pilot name without case', () => {
  const tasks = assignedTasks(now, rows, [], [])
  assert.deepEqual(
    heldBy(tasks, 'ada pilot').map((t) => t.id),
    [11, 14],
  )
  assert.deepEqual(heldBy(tasks, null), [])
  assert.deepEqual(assignees(tasks), [
    { name: 'Ada Pilot', count: 2 },
    { name: 'Bo Hauler', count: 1 },
  ])
})

test('assignees folds case and leaves out unknown pilots', () => {
  const tasks = [
    { id: 1, assignee: 'Bo Hauler' },
    { id: 2, assignee: 'bo hauler' },
    { id: 3, assignee: '?' },
    { id: 4, assignee: 'Ada Pilot' },
  ]
  assert.deepEqual(assignees(tasks), [
    { name: 'Ada Pilot', count: 1 },
    { name: 'Bo Hauler', count: 2 },
  ])
})

test('pilotChoices keeps the saved pilot when that pilot holds no task now', () => {
  const tasks = [{ id: 1, assignee: 'Bo Hauler' }]
  assert.deepEqual(pilotChoices(tasks, 'Ada Pilot'), [
    { name: 'Ada Pilot', count: 0 },
    { name: 'Bo Hauler', count: 1 },
  ])
  assert.deepEqual(pilotChoices(tasks, 'bo hauler'), [{ name: 'Bo Hauler', count: 1 }])
  assert.deepEqual(pilotChoices(tasks, null), [{ name: 'Bo Hauler', count: 1 }])
})
