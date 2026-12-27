// A change of the screen, with a transition from the old screen to the new
// one (the View Transitions API). `kind` selects the animation in motion.css.
// With no API, or for a pilot who asks the system for reduced motion, the
// change is immediate.
import { flushSync } from 'react-dom'

export const KINDS = ['dissolve', 'forward', 'back', 'down', 'up', 'box']

const reduced = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

export const canTransition = () =>
  typeof document !== 'undefined' && Boolean(document.startViewTransition) && !reduced()

export const withTransition = (change, kind = 'dissolve') => {
  if (!canTransition()) return change()
  const root = document.documentElement
  root.dataset.transition = kind
  const run = document.startViewTransition(() => flushSync(change))
  const clear = () => {
    if (root.dataset.transition === kind) delete root.dataset.transition
  }
  run.finished.then(clear, clear)
  return undefined
}

// The direction of a change of the address: a step into a mission or into Fly
// goes forward, a step out goes back. `hint` is the direction that a link set
// (the previous and the next mission).
export const routeKind = (from, to, hint = null) => {
  if (hint) return hint
  const depth = (r) => (r.mode === 'settings' ? 3 : r.mode === 'fly' ? 2 : r.mission ? 1 : 0)
  const [a, b] = [depth(from), depth(to)]
  return b > a ? 'forward' : b < a ? 'back' : 'dissolve'
}

// The name that joins an element of the old screen to one of the new screen.
// Only letters, digits, - and _ are safe in the name.
export const transitionName = (prefix, id) => `${prefix}-${String(id).replace(/[^\w-]/g, '_')}`
