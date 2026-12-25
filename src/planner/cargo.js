// The cargo of a mission, as lists for one or more freighters. Pure.
// Freighter 1 carries the two haulers, the gas and as many fuel blocks as fit.
// The next freighters carry the rest of the fuel blocks. With packed: false
// (the black ops kinds) no hauler goes in the hold, and hold is the hold of
// the ship that carries the fuel (the Deluge, or the jump freighter).
import { sum, map, prop } from 'ramda'
import { FREIGHTER_HOLD, PACKAGED, VOLUME } from '../config.js'

const line = (item, quantity, m3each) => ({ item, quantity, m3: quantity * m3each })

export const cargoLists = (mission, { hold = FREIGHTER_HOLD, packed = true } = {}) => {
  const haulers = packed ? map(([ship, m3]) => line(ship, 1, m3), Object.entries(PACKAGED)) : []
  const gas = mission.gas > 0 ? [line('Magmatic Gas', mission.gas, VOLUME.magmaticGas)] : []
  const fixed = sum(map(prop('m3'), [...haulers, ...gas]))
  const fill = (left, room, acc) => {
    if (left <= 0) return acc
    const blocks = Math.min(left, Math.floor(room / VOLUME.fuelBlock))
    return blocks <= 0
      ? acc
      : fill(left - blocks, hold, [...acc, [line('Fuel Block', blocks, VOLUME.fuelBlock)]])
  }
  const [first = [], ...rest] = fill(mission.blocks, hold - fixed, [])
  const lists = [[...first, ...gas, ...haulers], ...rest]
  return lists.map((items) => ({ items, m3: Math.round(sum(map(prop('m3'), items))) }))
}

// Tab-separated text for the copy button: a header row, then one row each.
export const cargoText = (list) =>
  [
    ['item', 'quantity', 'm³'],
    ...list.items.map((x) => [x.item, String(x.quantity), String(Math.round(x.m3))]),
  ]
    .map((row) => row.join('\t'))
    .join('\n')
