// Conversion of RC2 rows to tasks and docking places. Pure: `now` is an argument.
import { ascend, filter, groupBy, map, pipe, prop, sortWith, uniq } from 'ramda'
import {
  DAY,
  DOCKABLE_TYPE,
  DO_NOT_USE,
  FUEL,
  HOUR,
  MAX_SECURITY,
  OPEN_TASK_DAYS,
  VOLUME,
} from '../config.js'

const msUntil = (now, iso) => Date.parse(iso) - now

export const wholeDaysLeft = (now, iso) => Math.trunc(msUntil(now, iso) / DAY)
export const wholeHoursLeft = (now, iso) => Math.trunc(msUntil(now, iso) / HOUR)

export const isOpenTask = (now) => (row) =>
  row.tasked_to === null &&
  row.gsf_data?.hidden !== true &&
  row.fuel_expires != null &&
  wholeDaysLeft(now, row.fuel_expires) < OPEN_TASK_DAYS

const RESEARCH = new Set(FUEL.researchServices)

export const moduleCount = (row) =>
  Math.max(
    1,
    pipe(
      filter((s) => s.online === true),
      map((s) => (RESEARCH.has(s.name) ? 'Research' : s.name)),
      uniq,
    )(row.services ?? []).length,
  )

export const typeName = (row) => row.type?.type_name ?? ''

// Fuel for one row: { blocks, gas }. gasNow is Magmatic Gas in the drill now.
export const fuelFor = (now, row, gasNow = 0) => {
  const type = typeName(row)
  if (type === FUEL.metenox.type) {
    const hours = Math.max(0, wholeHoursLeft(now, row.fuel_expires))
    return {
      blocks: Math.max(0, FUEL.metenox.fullBlocks - FUEL.metenox.blocksPerHour * hours),
      gas: Math.max(0, FUEL.metenox.fullGas - (gasNow ?? 0)),
    }
  }
  if (type in FUEL.fixedBlocks) return { blocks: FUEL.fixedBlocks[type], gas: 0 }
  return { blocks: FUEL.blocksPerModule * moduleCount(row), gas: 0 }
}

export const volumeOf = ({ blocks, gas }) =>
  Math.round((blocks * VOLUME.fuelBlock + gas * VOLUME.magmaticGas) * 100) / 100

// metenoxes: rows from /api/metenoxes. fuel_amount is Magmatic Gas.
export const gasByDrill = (metenoxes) =>
  new Map(map((m) => [m.item_id, Number(m.fuel_amount) || 0], metenoxes ?? []))

export const toTask = (now, gas) => (row) => {
  const fuel = fuelFor(now, row, gas.get(row.item_id) ?? 0)
  return {
    id: row.item_id,
    name: row.structure_name,
    type: typeName(row),
    systemId: row.solar_system.solar_system_id,
    systemName: row.solar_system.solar_system_name,
    region: row.solar_system.region?.region_name ?? '',
    constellation: row.solar_system.constellation?.constellation_name ?? '',
    expires: row.fuel_expires,
    blocks: fuel.blocks,
    gas: fuel.gas,
    m3: volumeOf(fuel),
    estimate: true,
    doNotUse: DO_NOT_USE.test(row.structure_name ?? ''),
  }
}

export const openTasks = (now, citadels, metenoxes) =>
  pipe(
    filter(isOpenTask(now)),
    map(toTask(now, gasByDrill(metenoxes))),
    sortWith([ascend(prop('id'))]),
  )(citadels ?? [])

export const isDockable = (row) =>
  DOCKABLE_TYPE.test(typeName(row)) &&
  !DO_NOT_USE.test(row.structure_name ?? '') &&
  Number(row.solar_system?.security) < MAX_SECURITY

// Permitted docking stops: [{ systemId, structures: [{ id, name, type }] }]
export const dockSystems = (citadels) =>
  pipe(
    filter(isDockable),
    map((row) => ({
      id: row.item_id,
      name: row.structure_name,
      type: typeName(row),
      systemId: row.solar_system.solar_system_id,
    })),
    sortWith([ascend(prop('id'))]),
    groupBy((s) => String(s.systemId)),
    Object.values,
    map((structures) => ({
      systemId: structures[0].systemId,
      structures: map(({ id, name, type }) => ({ id, name, type }), structures),
    })),
    sortWith([ascend(prop('systemId'))]),
  )(citadels ?? [])

// RC2 has written 4,000 as "4.000". Accept "7352", "4.000", "4,000".
const parseCount = (text) => Number(String(text).replace(/[.,\s]/g, ''))

// Exact amounts from a claimed task's notes, or null when the notes have none.
export const parseNotes = (notes) => {
  const blocks = /([\d.,]+)\s+fuel blocks/i.exec(notes ?? '')
  if (!blocks) return null
  const gas = /([\d.,]+)\s+Magmatic Gas/i.exec(notes)
  return { blocks: parseCount(blocks[1]), gas: gas ? parseCount(gas[1]) : 0 }
}
