// Runs the planner off the main thread so that the page keeps responding.
import raw from '../../data/map.json'
import { endAtHome } from '../fly/flight.js'
import { loadMap, systemIdByName } from '../planner/map.js'
import { plan } from '../planner/plan.js'
import { mapView, planSystems } from '../planner/view.js'
import { withCynos } from '../cyno/apply.js'
import { demoCharacters, scenario } from '../demo/scenario.js'

const m = loadMap(raw)

const namesFor = (result) => {
  const ids = new Set()
  result.missions.forEach((mission) => {
    mission.legs.forEach((l) => ids.add(l.from).add(l.to))
    mission.stops.forEach((s) => s.runs.forEach((r) => r.path.forEach((id) => ids.add(id))))
    ;(mission.cynos ?? []).forEach((c) => c?.path.forEach((id) => ids.add(id)))
  })
  return Object.fromEntries([...ids].map((id) => [id, m.systems.get(id)?.name ?? String(id)]))
}

const namesOf = (ids) =>
  Object.fromEntries(ids.map((id) => [id, m.systems.get(id)?.name ?? String(id)]))

const homeOf = (settings) =>
  typeof settings.home === 'number' ? settings.home : systemIdByName(m, settings.home)

// Fly plans only the tasks that the pilot holds. In the middle of a flight it
// plans from where the freighter is, and the route ends at home.
const flyPlan = ({ tasks, dockSystems, settings, now, start }) => {
  const home = homeOf(settings)
  const away = start !== null && start !== undefined && start !== home
  const result = plan({
    tasks,
    dockSystems,
    map: m,
    settings: away ? { ...settings, home: start, returnVia: home } : settings,
    now,
  })
  return away ? { ...result, missions: result.missions.map(endAtHome), home } : result
}

// Demo mode plans an invented scenario. It never uses RC2 data. In Fly, the
// pilot of the demo holds the tasks of the first mission.
const demoInput = (data) => {
  const input = scenario(m, { seed: 7, taskCount: 34, now: data.now })
  if (!data.fly) return input
  const first = plan({ ...input, map: m, settings: data.settings, now: data.now }).missions[0]
  const held = new Set(first?.tasks ?? [])
  const skip = new Set(data.done ?? [])
  return { ...input, tasks: input.tasks.filter((t) => held.has(t.id) && !skip.has(t.id)) }
}

self.onmessage = ({ data }) => {
  const { id, demo, settings, now } = data
  try {
    const input = demo ? demoInput(data) : data
    const args = { tasks: input.tasks, dockSystems: input.dockSystems, settings, now }
    const planned = data.fly ? flyPlan({ ...args, start: data.start }) : plan({ ...args, map: m })
    const characters = demo
      ? demoCharacters(m, { now, tasks: input.tasks })
      : (data.characters ?? [])
    const result = withCynos(m, planned, characters, now, demo ? 0 : (data.cynoCount ?? 0))
    const tasks = new Map(input.tasks.map((t) => [t.id, t]))
    const shown = planSystems(result, tasks, result.home)
    self.postMessage({
      id,
      result,
      names: {
        ...namesFor(result),
        ...namesOf(shown),
        ...namesOf(characters.map((c) => c.systemId).filter(Boolean)),
      },
      view: mapView(m, shown),
      ...(demo ? { tasks: input.tasks, dockSystems: input.dockSystems, characters } : {}),
    })
  } catch (error) {
    self.postMessage({ id, error: error?.message ?? 'planner failed' })
  }
}
