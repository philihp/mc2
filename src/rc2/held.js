// The tasks that pilots hold: citadel rows where `tasked_to` is set, with the
// exact amounts from the notes of /api/tasks/active. Pure: `now` is an argument.
//
// The shape of an active task row is not in the specification. So the match
// is tolerant: it takes the first id in the row that is a structure in the
// citadel list, and else a structure whose name is in the notes.
import { ascend, countBy, equals, filter, map, pipe, prop, reject, sortWith, toPairs } from 'ramda'
import { gasByDrill, parseNotes, toTask, volumeOf } from './tasks.js'

// A pilot name from a string, a number or an object such as { name }.
export const personName = (value) => {
  if (value === null || value === undefined) return null
  if (typeof value === 'string') return value.trim() || null
  if (typeof value === 'number') return String(value)
  if (typeof value === 'object')
    return (
      personName(value.name) ??
      personName(value.character_name) ??
      personName(value.username) ??
      personName(value.main_character?.name) ??
      personName(value.character?.name) ??
      null
    )
  return null
}

const ID_KEY = /item_id|structure|citadel|target|object/i

// Every safe integer in the row at a key that names an id, depth 3 or less.
const idsIn = (row, depth = 0) =>
  row === null || typeof row !== 'object' || depth > 3
    ? []
    : Object.entries(row).flatMap(([key, value]) =>
        Number.isSafeInteger(value) && ID_KEY.test(key)
          ? [value]
          : typeof value === 'object'
            ? idsIn(value, depth + 1)
            : [],
      )

const fold = (s) => s.trim().toLowerCase()

const notesOf = (row) =>
  [row?.notes, row?.note, row?.description].find((x) => typeof x === 'string') ?? ''

// structure id → notes, for the active rows that match a structure.
export const notesById = (active, citadels) => {
  const ids = new Set(map(prop('item_id'), citadels ?? []))
  const named = (citadels ?? []).filter((c) => (c.structure_name ?? '').length > 3)
  return new Map(
    (Array.isArray(active) ? active : []).flatMap((row) => {
      const notes = notesOf(row)
      const byId = idsIn(row).find((id) => ids.has(id))
      const byName =
        byId === undefined ? named.find((c) => notes.includes(c.structure_name))?.item_id : byId
      return byName === undefined ? [] : [[byName, notes]]
    }),
  )
}

// All held citadel tasks, with the pilot who holds each. Exact amounts from
// the notes when the notes have them, else the estimate.
export const assignedTasks = (now, citadels, metenoxes, active) => {
  const notes = notesById(active, citadels)
  const gas = gasByDrill(metenoxes)
  return pipe(
    filter((row) => row.tasked_to !== null && row.tasked_to !== undefined),
    filter((row) => row.fuel_expires != null && row.solar_system?.solar_system_id),
    map((row) => {
      const task = toTask(now, gas)(row)
      const exact = parseNotes(notes.get(row.item_id))
      return {
        ...task,
        assignee: personName(row.tasked_to) ?? '?',
        ...(exact ? { ...exact, m3: volumeOf(exact), estimate: false } : {}),
      }
    }),
    sortWith([ascend(prop('id'))]),
  )(citadels ?? [])
}

const assigneeKey = pipe(prop('assignee'), fold)

// The tasks that this pilot holds. No pilot holds nothing.
export const heldBy = (assigned, pilot) =>
  pilot ? filter(pipe(assigneeKey, equals(fold(pilot))), assigned ?? []) : []

// The pilots who hold a task now, with their count of tasks, in name order:
// [{ name, count }]. RC2 writes one pilot with different case at times; they
// are one pilot, with the first spelling.
export const assignees = (assigned) => {
  const tasks = reject(pipe(prop('assignee'), equals('?')), assigned ?? [])
  const spelling = Object.fromEntries([...tasks].reverse().map((t) => [assigneeKey(t), t.assignee]))
  return pipe(
    countBy(assigneeKey),
    toPairs,
    map(([key, count]) => ({ name: spelling[key], count })),
    sortWith([ascend(pipe(prop('name'), fold))]),
  )(tasks)
}

// The choices for "Flying as": the pilots who hold tasks, and the saved pilot
// with no tasks when RC2 does not show that pilot now.
export const pilotChoices = (assigned, pilot) => {
  const choices = assignees(assigned)
  const known = !pilot || choices.some((c) => fold(c.name) === fold(pilot))
  return known
    ? choices
    : sortWith([ascend(pipe(prop('name'), fold))], [...choices, { name: pilot, count: 0 }])
}
