// Put the cyno moves on each mission of a plan, and sort the missions again:
// urgent first, then fewest jumps for each task, then fewest cyno gates for
// each task, then fewest hauler gates for each task. Pure.
//
// Who lights the cynos depends on the kind (config.js, KINDS):
//   characters  for each jump, the cyno character with the fewest gates; with
//               no character list, the number of cyno characters the pilot
//               gave in Settings, with no names, each starting at home and
//               taking the gates
//   one         one covert ops pilot does all the cyno moves: the character
//               that needs the fewest gates for the whole mission, or, with
//               no characters, a covert ops that starts at home
//   deluge      the Deluge starts at home and takes the gates to each jump
//               destination; the cyno characters are not used
import { ascend, descend, sortWith } from 'ramda'
import { kindById } from '../config.js'
import { solveCynos } from './solve.js'

// A ship that starts at home and walks the gates: far, so a long walk counts.
export const WALK_GATES = 80

export const sortWithCynos = sortWith([
  descend((x) => x.urgent),
  ascend((x) => x.jumps / x.tasks.length),
  ascend((x) => x.cynoMissing ?? 0),
  ascend((x) => (x.cynoGates ?? 0) / x.tasks.length),
  ascend((x) => x.haulerGates / x.tasks.length),
  ascend((x) => x.tasks[0]),
])

const walker = (name, home) => ({
  id: -1,
  name,
  systemId: home,
  homeSystemId: null,
  cloneSystemIds: [],
  nextCloneJumpAt: null,
})

// The cyno characters that the pilot counted but that have no data: each one
// starts at home, with no jump clone and no death clone, and takes the gates.
export const MAX_UNNAMED_CYNOS = 10
export const unnamedCynos = (count, home) =>
  Array.from(
    { length: Math.max(0, Math.min(MAX_UNNAMED_CYNOS, Math.floor(count) || 0)) },
    (_, i) => ({
      ...walker(`cyno ${i + 1}`, home),
      id: -(i + 2),
    }),
  )

const solveOne = (m, legs, characters, now) =>
  sortWith(
    [ascend((x) => x.missing), ascend((x) => x.gates), ascend((x) => x.name)],
    characters.map((c) => ({ ...solveCynos(m, legs, [c], now), name: c.name })),
  )[0]

export const cynosFor = (m, mission, characters, now, home, cynoCount = 0) => {
  const how = kindById(mission.kind)?.cynos ?? 'characters'
  if (how === 'deluge')
    return solveCynos(m, mission.legs, [walker('Deluge', home)], now, WALK_GATES)
  if (how === 'one')
    return characters.length > 0
      ? solveOne(m, mission.legs, characters, now)
      : solveCynos(m, mission.legs, [walker('covert ops', home)], now, WALK_GATES)
  if (characters.length > 0) return solveCynos(m, mission.legs, characters, now)
  const unnamed = unnamedCynos(cynoCount, home)
  return unnamed.length > 0 ? solveCynos(m, mission.legs, unnamed, now, WALK_GATES) : null
}

export const withCynos = (m, result, characters, now, cynoCount = 0) => {
  const missions = result.missions.map((mission) => {
    const solved = cynosFor(m, mission, characters ?? [], now, result.home, cynoCount)
    return solved
      ? { ...mission, cynos: solved.cynos, cynoGates: solved.gates, cynoMissing: solved.missing }
      : mission
  })
  return { ...result, missions: sortWithCynos(missions) }
}
