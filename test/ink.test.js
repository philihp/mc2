import { test } from 'node:test'
import assert from 'node:assert/strict'
import { keys } from 'ramda'
import { paletteOf } from '../src/ui/ink.js'

test('the light and the dark palette name the same colors', () => {
  assert.deepEqual(keys(paletteOf(true).ink), keys(paletteOf(false).ink))
})

test('a drawing takes the background and text of the browser in both schemes', () => {
  ;[true, false].forEach((dark) => {
    assert.equal(paletteOf(dark).ink.page, 'Canvas')
    assert.equal(paletteOf(dark).ink.text, 'CanvasText')
  })
})

test('a marked row is dark in the dark scheme', () => {
  assert.notEqual(paletteOf(true).mark, paletteOf(false).mark)
  assert.notEqual(paletteOf(true).done, paletteOf(false).done)
})
