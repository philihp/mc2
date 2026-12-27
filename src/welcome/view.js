// The diagram of the home page as data. `view(step)` says what the diagram and
// the step list show at one step. No DOM in here.
import { addIndex, includes, map } from 'ramda'

const TEXTS = [
  ['Install the extension.', 'This uses your normal session to rc2.goonfleet.com'],
  ['Extension reads fuel tasks.', "It's just a different interface, but same data."],
  [
    'Pick a mission plan.',
    "Clusters of tasks will be optimized based on jump/gate proximity, and minimize how far you need to burn a cyno pilot based on where you've got clones.",
  ],
]

export const STEP_COUNT = TEXTS.length

// [key, the step that fills it, the value it then shows]. The values are
// invented examples, not RC2 data.
const STORE = [
  ['mission-control.settings', 0, 'home C-J6MT'],
  ['mission-control.rc2', 1, '41 tasks'],
  ['mission-control.characters', 1, '4 characters'],
  ['mission-control.missions', 2, '12 missions'],
  ['mission-control.flight', 2, '0 of 9 steps'],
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
    // No step is about Edencom Link: it is connected from the step that reads.
    edencom: state([], 1),
    extension: state([0, 1], 0),
    message: state([1], 1),
    page: step === 2 ? 'active' : 'idle',
    planner: step >= 2 ? 'route ready' : step >= 1 ? 'data received' : 'no data',
    route: step >= 2,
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
  }
}
