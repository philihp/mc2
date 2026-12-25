// Fly: the steps to fly the tasks that the pilot holds, and the marks of a
// flight. Pure. The page keeps the flight in localStorage until it ends.
import { reduce } from 'ramda'
import { kindById } from '../config.js'

const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`

// The steps of a mission in flight order: the load at home (unless the load
// is done in an earlier plan of this flight), then each jump, and after the
// jump to a stop, each trip of each task at that stop.
export const flightSteps = (mission, { load = true } = {}) => {
  const jumps = mission.legs.length
  const home = mission.legs[0]?.from ?? null
  // With cyno characters, the first step puts each one in position. The
  // Deluge that lights the cynos (black ops with a jump freighter) leaves home
  // with the fleet, so it has no step of its own.
  const cynos =
    load && kindById(mission.kind)?.cynos !== 'deluge' && (mission.cynos ?? []).some(Boolean)
  const first = [
    ...(cynos ? [{ id: 'cynos', kind: 'cynos', systemId: home }] : []),
    ...(load ? [{ id: 'load', kind: 'load', systemId: home }] : []),
  ]
  const { steps } = reduce(
    (acc, step) => {
      if (step.type === 'jump') {
        const n = acc.n + 1
        acc.steps.push({
          id: `jump-${n}`,
          kind: 'jump',
          n,
          of: jumps,
          leg: step,
          systemId: step.to,
        })
        return { ...acc, n }
      }
      const stop = mission.stops[step.stopIndex]
      stop.runs.forEach((run) => {
        Array.from({ length: run.trips }, (_, i) => i + 1).forEach((t) =>
          acc.steps.push({
            id: `trip-${run.taskId}-${t}`,
            kind: 'trip',
            taskId: run.taskId,
            trip: t,
            trips: run.trips,
            run,
            systemId: stop.systemId,
          }),
        )
      })
      return acc
    },
    { n: 0, steps: [...first] },
    mission.steps,
  )
  return steps
}

// The fuel of trip t of n, so that the trips add up to the task exactly.
export const tripShare = (total, t, n) =>
  Math.floor((total * t) / n) - Math.floor((total * (t - 1)) / n)

const ids = (flight) => new Set(flight.log.filter((e) => e.kind !== 'skip').map((e) => e.id))
const skipped = (flight) =>
  new Set(flight.log.filter((e) => e.kind === 'skip').map((e) => e.taskId))

// The first step that is not done and not of a skipped task, or null when the
// flight is complete.
export const currentStep = (steps, flight) => {
  const done = ids(flight)
  const skip = skipped(flight)
  return steps.find((s) => !done.has(s.id) && !(s.kind === 'trip' && skip.has(s.taskId))) ?? null
}

export const isDone = (flight, step) =>
  ids(flight).has(step.id) || (step.kind === 'trip' && skipped(flight).has(step.taskId))

// Task ids with every trip done, in this plan and in the earlier ones.
export const fueledTasks = (steps, flight) => {
  const done = ids(flight)
  const trips = steps.filter((s) => s.kind === 'trip')
  const here = [...new Set(trips.map((s) => s.taskId))].filter((id) =>
    trips.filter((s) => s.taskId === id).every((s) => done.has(s.id)),
  )
  return [...new Set([...(flight.fueled ?? []), ...here])]
}

export const label = (step, names, tasks) =>
  step.kind === 'cynos'
    ? 'Cynos in position'
    : step.kind === 'load'
      ? `${names[step.systemId] ?? step.systemId} loaded`
      : step.kind === 'jump'
        ? `${step.leg.toName} docked`
        : step.trips === 1
          ? (tasks[step.taskId]?.name ?? String(step.taskId))
          : `${tasks[step.taskId]?.name ?? step.taskId} · trip ${step.trip} of ${step.trips}`

export const newFlight = ({ key, mission, tasks, names, home, at }) => ({
  key,
  startedAt: at,
  home,
  mission,
  tasks,
  names,
  loaded: false,
  fueled: [],
  prior: [],
  log: [],
})

export const markDone = (flight, step, at) => ({
  ...flight,
  loaded: flight.loaded || step.kind === 'load',
  log: [
    ...flight.log,
    {
      id: step.id,
      kind: step.kind,
      taskId: step.taskId ?? null,
      label: label(step, flight.names, flight.tasks),
      at,
    },
  ],
})

export const skipTask = (flight, taskId, at) => ({
  ...flight,
  log: [
    ...flight.log,
    {
      id: `skip-${taskId}`,
      kind: 'skip',
      taskId,
      label: `${flight.tasks[taskId]?.name ?? taskId} skipped`,
      at,
    },
  ],
})

// Remove the last mark of this plan. Earlier plans of the flight stay.
export const undo = (flight) => {
  const log = flight.log.slice(0, -1)
  return { ...flight, log, loaded: flight.prior.length > 0 || log.some((e) => e.kind === 'load') }
}

// Where the freighter is now: the system of the last jump that is done, or
// home before the first jump.
export const position = (steps, flight) => {
  const done = ids(flight)
  const last = steps.filter((s) => s.kind === 'jump' && done.has(s.id)).at(-1)
  return last ? last.systemId : (flight.mission.legs[0]?.from ?? flight.home)
}

// A plan from a system that is not home goes home through the real home and
// then back to that system. Cut it at the real home.
export const endAtHome = (mission) => {
  const cut = mission.steps.findIndex((s) => s.type === 'jump' && s.kind === 'return')
  if (cut < 0) return mission
  const steps = mission.steps
    .slice(0, cut + 1)
    .map((s, i) => (i === cut ? { ...s, kind: 'home' } : s))
  const legs = steps.filter((s) => s.type === 'jump')
  return { ...mission, steps, legs, jumps: legs.length }
}

// The flight after a new plan of the tasks that are not done: what is done
// stays in the history of the flight.
export const replan = (flight, mission, tasks, names, steps) => ({
  ...flight,
  mission,
  tasks: { ...flight.tasks, ...tasks },
  names: { ...flight.names, ...names },
  fueled: fueledTasks(steps, flight),
  prior: [...flight.prior, ...flight.log],
  log: [],
  loaded: flight.loaded,
})

export const progressText = (fueled, total) =>
  `${fueled} of ${plural(total, 'task', 'tasks')} fueled`
