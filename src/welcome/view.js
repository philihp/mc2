// The intro animation of the landing page as data. `view(step)` says what the
// diagram and the step list show at one step. No DOM and no clock in here.
import { addIndex, includes, map } from 'ramda'

export const STEP_COUNT = 5
export const STEP_MS = 4000
// The step that shows all connections. The page stays on it with reduced motion.
export const LAST_STEP = STEP_COUNT - 1

export const nextStep = (step) => (step + 1) % STEP_COUNT

const TEXTS = [
  ['Load the page one time.', 'This app runs in a service worker on your browser.'],
  [
    'The extension reads the fuel tasks from RC2.',
    'It uses your own RC2 login, in your own browser.',
  ],
  [
    'The extension reads your cyno characters from Edencom Link.',
    'Optional. Edencom Link keeps a copy of your characters from EVE. Mission Control never connects to EVE.',
  ],
  [
    'Plan and Fly run in the page.',
    'Plan makes missions with the routes, the cargo and the cyno positions. Fly shows each step for the pilot that you select.',
  ],
  [
    'All data stays in localStorage.',
    'No Mission Control server gets your tasks, your characters, your pilot or your plans.',
  ],
]

// [key, the step that fills it, the value it then shows]. The values are
// invented examples, not RC2 data.
const STORE = [
  ['mission-control.settings', 0, 'home C-J6MT'],
  ['mission-control.rc2', 1, '41 tasks'],
  ['mission-control.characters', 2, '4 characters'],
  ['mission-control.missions', 3, '12 missions'],
  ['mission-control.flight', 4, '0 of 9 steps'],
]

const mapIndexed = addIndex(map)

// A part of the diagram is 'active' at its own steps, 'done' after its first
// step, and 'idle' before.
const stateAt = (step) => (active, from) =>
  includes(step, active) ? 'active' : step >= from ? 'done' : 'idle'

export const view = (step) => {
  const state = stateAt(step)
  const filled = (from) => step >= from
  return {
    step,
    rc2: state([1], 1),
    edencom: state([2], 2),
    extension: state([1, 2], 1),
    message: state([1, 2], 1),
    page: includes(step, [0, 3, 4]) ? 'active' : 'idle',
    host: step === 0 ? 'active' : 'idle',
    planner: step >= 3 ? 'route ready' : step >= 1 ? 'data received' : 'no data',
    route: step >= 3,
    worker: step >= 1 ? 'done' : 'active',
    workerText:
      step >= 1 ? 'service worker: site files stored' : 'service worker: storing the site files',
    hostNote: step === 0 ? 'first load' : 'not necessary after the first load',
    store: map(
      ([key, from, value]) => ({
        key,
        value: filled(from) ? value : 'empty',
        state: step === from ? 'active' : filled(from) ? 'done' : 'idle',
      }),
      STORE,
    ),
    steps: mapIndexed(
      ([title, body], i) => ({ n: i + 1, title, body, current: i === step }),
      TEXTS,
    ),
    count: `step ${step + 1} of ${STEP_COUNT}`,
  }
}
