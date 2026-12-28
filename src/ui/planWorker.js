// Runs the planner off the main thread so that the page keeps responding.
import raw from '../../data/map.json'
import { endAtHome } from '../fly/flight.js'
import { loadMap, systemIdByName } from '../planner/map.js'
import { plan } from '../planner/plan.js'
import { mapView, planSystems } from '../planner/view.js'
import { withCynos } from '../cyno/apply.js'
import { demoCharacters, demoTasks, scenario } from '../demo/scenario.js'
import { SHUTTLE_CORPORATION } from '../config.js'
import { planShuttle, shuttleResult, shuttleSystems } from '../shuttle/plan.js'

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

// Demo mode plans an invented scenario. It never uses RC2 data. Fly plans the
// tasks of the first mission.
const demoInput = (data) => {
  const input = scenario(m, { seed: 7, taskCount: 34, now: data.now })
  return { ...input, tasks: demoTasks(input.tasks, data) }
}

// The frack reset shuttle: one route through every frack. Fly does not plan
// it; the fuel tasks of Fly use the default kind.
const shuttleAnswer = ({ id, fracks, characters, settings, now }) => {
  const home = homeOf(settings)
  const planned = planShuttle({
    map: m,
    fracks: fracks ?? [],
    characters: characters ?? [],
    corporationId: SHUTTLE_CORPORATION,
    now,
    home,
  })
  return { id, result: shuttleResult(planned, home), names: namesOf(shuttleSystems(planned, home)) }
}

self.onmessage = ({ data }) => {
  const { id, demo, settings, now } = data
  try {
    if (settings.kind === 'shuttle' && !data.fly) return self.postMessage(shuttleAnswer(data))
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
