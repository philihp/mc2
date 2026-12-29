// The colors on the screen now: of the drawings (the map, the route marks), of
// the marked table rows, and of the page. The palettes are in schemes.js.
import { useSyncExternalStore } from 'react'
import { forEachObjIndexed } from 'ramda'
import { DEFAULT_MODE, DEFAULT_SCHEME, bodyColors, darkOf, paletteOf } from './schemes.js'

const QUERY = '(prefers-color-scheme: dark)'
const media = globalThis.matchMedia?.(QUERY)

// The choice of the pilot, from the settings.
let choice = { scheme: DEFAULT_SCHEME, schemeMode: DEFAULT_MODE }
const listeners = new Set()

// These change when the pilot selects a scheme, or when the system setting
// changes. A component reads them while it renders; the root calls useScheme,
// so that the whole page renders again.
export let { ink: INK, mark: MARK, done: DONE } = paletteOf(DEFAULT_SCHEME, false)

const isDark = () => darkOf(choice.schemeMode, media?.matches ?? false)

const setAttribute = (value, name) =>
  value === null ? document.body.removeAttribute(name) : document.body.setAttribute(name, value)

// The color-scheme meta gives the default colors, the form controls and the
// scroll bars of the browser.
const paint = (dark) => {
  document.querySelector('meta[name="color-scheme"]').content = dark ? 'dark' : 'light'
  forEachObjIndexed(setAttribute, bodyColors(choice.scheme, dark))
}

const apply = () => {
  const dark = isDark()
  ;({ ink: INK, mark: MARK, done: DONE } = paletteOf(choice.scheme, dark))
  paint(dark)
  listeners.forEach((listener) => listener())
}

// Settings → the page has those colors.
export const chooseScheme = ({ scheme, schemeMode }) => {
  choice = { scheme, schemeMode }
  apply()
}

media?.addEventListener('change', apply)

const subscribe = (listener) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

// Each palette is one object, so a new INK is a new scheme or a new mode.
const current = () => INK

// Call it in the root component of a page.
export const useScheme = () => useSyncExternalStore(subscribe, current, current)
