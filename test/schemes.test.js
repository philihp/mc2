import { test } from 'node:test'
import assert from 'node:assert/strict'
import { keys, map, pluck, uniq, values, without } from 'ramda'
import {
  DEFAULT_MODE,
  DEFAULT_SCHEME,
  MODES,
  SCHEMES,
  bodyColors,
  darkOf,
  modeById,
  paletteOf,
  schemeById,
} from '../src/ui/schemes.js'
import { defaults } from '../src/ui/settings.js'

const ids = pluck('id', SCHEMES)
const named = without([DEFAULT_SCHEME], ids)
const palettes = SCHEMES.flatMap(({ light, dark }) => [light, dark])

test('each scheme has its own id, and the default is the first', () => {
  assert.deepEqual(uniq(ids), ids)
  assert.equal(ids[0], DEFAULT_SCHEME)
})

test('all palettes name the same colors, and each color has a value', () => {
  const names = keys(palettes[0].ink)
  palettes.forEach(({ ink, mark, done }) => {
    assert.deepEqual(keys(ink), names)
    ;[...values(ink), mark, done].forEach((color) =>
      assert.match(color, /^(#[0-9a-f]{6}|Canvas|CanvasText)$/),
    )
  })
})

test('only the default scheme takes the background and text of the browser', () => {
  ;[true, false].forEach((dark) => {
    assert.equal(paletteOf(DEFAULT_SCHEME, dark).ink.page, 'Canvas')
    assert.equal(paletteOf(DEFAULT_SCHEME, dark).ink.text, 'CanvasText')
    assert.deepEqual(uniq(values(bodyColors(DEFAULT_SCHEME, dark))), [null])
    named.forEach((id) =>
      values(bodyColors(id, dark)).forEach((color) => assert.match(color, /^#[0-9a-f]{6}$/)),
    )
  })
})

const channel = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
const luminance = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => channel(parseInt(hex.slice(i, i + 2), 16) / 255))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a, b) => {
  const [low, high] = map(luminance, [a, b]).sort((x, y) => x - y)
  return (high + 0.05) / (low + 0.05)
}

test('the page of a light palette is lighter than its text, and of a dark one darker', () => {
  named.map(schemeById).forEach(({ light, dark }) => {
    assert.ok(luminance(light.ink.page) > luminance(light.ink.text))
    assert.ok(luminance(dark.ink.page) < luminance(dark.ink.text))
  })
})

test('the text of each scheme has a contrast of 4.5 on the page', () => {
  named.forEach((id) =>
    [true, false].forEach((dark) => {
      const { page, text } = paletteOf(id, dark).ink
      assert.ok(contrast(page, text) >= 4.5, `${id} ${contrast(page, text)}`)
    }),
  )
})

test('auto follows the system; light and dark do not', () => {
  assert.deepEqual(
    pluck('id', MODES).map((mode) => [mode, darkOf(mode, false), darkOf(mode, true)]),
    [
      ['auto', false, true],
      ['light', false, false],
      ['dark', true, true],
    ],
  )
})

test('an unknown scheme or mode is the default', () => {
  assert.equal(schemeById('gone').id, DEFAULT_SCHEME)
  assert.equal(schemeById(undefined).id, DEFAULT_SCHEME)
  assert.equal(modeById('gone').id, DEFAULT_MODE)
  assert.equal(darkOf('gone', true), true)
})

test('the settings start with the default scheme, as the system setting is', () => {
  assert.equal(defaults().scheme, DEFAULT_SCHEME)
  assert.equal(defaults().schemeMode, DEFAULT_MODE)
})
