import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cargoLists, cargoText } from '../src/planner/cargo.js'

test('one freighter: fuel blocks, gas and the two haulers', () => {
  const [list, more] = cargoLists({ blocks: 59075, gas: 812800 })
  assert.equal(more, undefined)
  assert.deepEqual(
    list.items.map((x) => [x.item, x.quantity]),
    [
      ['Fuel Block', 59075],
      ['Magmatic Gas', 812800],
      ['Torrent', 1],
      ['Deluge', 1],
    ],
  )
  assert.equal(list.m3, 343503)
})

test('two freighters: the first is full, the second has the rest of the blocks', () => {
  const lists = cargoLists({ blocks: 127925, gas: 390400 })
  assert.equal(lists.length, 2)
  assert.equal(lists[0].items[0].quantity, 61219)
  assert.ok(lists[0].m3 <= 350000)
  assert.deepEqual(
    lists[1].items.map((x) => [x.item, x.quantity]),
    [['Fuel Block', 66706]],
  )
})

test('the copy text is a table with tabs', () => {
  const [list] = cargoLists({ blocks: 10, gas: 0 })
  assert.equal(
    cargoText(list),
    'item\tquantity\tm³\nFuel Block\t10\t50\nTorrent\t1\t20000\nDeluge\t1\t20000',
  )
})

test('black ops kinds: no packed haulers, and the hold of the Deluge', () => {
  const [list, more] = cargoLists({ blocks: 7200, gas: 500000 }, { hold: 45000, packed: false })
  assert.deepEqual(
    list.items.map((x) => x.item),
    ['Fuel Block', 'Magmatic Gas'],
  )
  assert.equal(list.m3, 41000)
  assert.equal(more, undefined)
})
