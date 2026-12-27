// The colors of the drawings (the map, the route marks) and of the marked
// table rows. The page itself has no colors of its own: it takes the defaults
// of the browser, light or dark as the system setting is (the color-scheme
// meta of each page).
import { useSyncExternalStore } from 'react'

// page and text are the system colors of the browser, so a drawing has the
// same background and text as the page in both schemes.
const LIGHT = {
  ink: {
    page: 'Canvas',
    text: 'CanvasText',
    muted: '#808080',
    line: '#0000ff',
    urgent: '#ff0000',
    ok: '#008000',
    gate: '#c0c0c0',
    dot: '#808080',
  },
  mark: '#ffff99',
  done: '#ccffcc',
}

const DARK = {
  ink: {
    page: 'Canvas',
    text: 'CanvasText',
    muted: '#808080',
    line: '#6699ff',
    urgent: '#ff6666',
    ok: '#33cc33',
    gate: '#404040',
    dot: '#808080',
  },
  mark: '#555500',
  done: '#003300',
}

export const paletteOf = (dark) => (dark ? DARK : LIGHT)

// These change when the system setting changes. A component reads them while
// it renders; the root calls useScheme, so that the whole page renders again.
export let INK = LIGHT.ink
// The background of a table row or cell that is selected or active.
export let MARK = LIGHT.mark
export let DONE = LIGHT.done

const QUERY = '(prefers-color-scheme: dark)'
const media = () => globalThis.matchMedia?.(QUERY)

const apply = (dark) => {
  const palette = paletteOf(dark)
  INK = palette.ink
  MARK = palette.mark
  DONE = palette.done
}

const isDark = () => media()?.matches ?? false
apply(isDark())

const subscribe = (change) => {
  const list = media()
  if (!list) return () => {}
  const listener = () => {
    apply(list.matches)
    change()
  }
  list.addEventListener('change', listener)
  return () => list.removeEventListener('change', listener)
}

// Call it in the root component of a page.
export const useScheme = () => {
  const dark = useSyncExternalStore(subscribe, isDark, () => false)
  apply(dark)
  return dark
}
