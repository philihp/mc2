// The cyno moves of a mission. Pure. For each jump, in flight order, the
// character that can be at the destination with the fewest gates. Moves:
//   here   the character is in that system now
//   gates  it takes the gates from where it is
//   clone  it does its daily clone jump to a jump clone, then takes the gates
//   death  it goes to its home station by the death clone, then takes the gates
// A character can light more than one cyno in a mission: after a jump, it
// takes the gates on to a later destination. It does one clone jump and one
// death clone at most in a mission.
import { gateReach } from '../planner/map.js'

export const MAX_CYNO_GATES = 30

const MOVE_RANK = { here: 0, gates: 1, clone: 2, death: 3 }

// The best way for one character in its state to reach a destination, or null.
const bestMove = (state, reach, now) => {
  const via = (move, from) => {
    const path = from === null || from === undefined ? undefined : reach.get(from)
    return path ? { move, from, path: [...path].reverse(), gates: path.length - 1 } : null
  }
  const options = [
    via('gates', state.systemId),
    ...(state.cloneUsed ||
    (state.nextCloneJumpAt !== null && Date.parse(state.nextCloneJumpAt) > now)
      ? []
      : state.cloneSystemIds.map((id) => via('clone', id))),
    ...(state.deathUsed ? [] : [via('death', state.homeSystemId)]),
  ]
    .filter(Boolean)
    .map((o) => (o.gates === 0 && o.move === 'gates' ? { ...o, move: 'here' } : o))
  return (
    options.sort((a, b) => a.gates - b.gates || MOVE_RANK[a.move] - MOVE_RANK[b.move])[0] ?? null
  )
}

// legs: the jumps of a mission ({ to }). characters: the enabled ones.
// Returns { cynos: [{ leg, characterId, name, move, gates, path } | null], gates, missing }.
export const solveCynos = (m, legs, characters, now, maxGates = MAX_CYNO_GATES) => {
  const reaches = new Map()
  const reachOf = (to) => {
    if (!reaches.has(to)) reaches.set(to, gateReach(m, to, maxGates))
    return reaches.get(to)
  }
  const start = new Map(characters.map((c) => [c.id, { ...c, cloneUsed: false, deathUsed: false }]))
  const { cynos } = legs.reduce(
    (acc, leg, i) => {
      const reach = reachOf(leg.to)
      const best = [...acc.states.values()]
        .map((s) => ({ s, move: bestMove(s, reach, now) }))
        .filter((x) => x.move !== null)
        .sort(
          (a, b) =>
            a.move.gates - b.move.gates ||
            MOVE_RANK[a.move.move] - MOVE_RANK[b.move.move] ||
            String(a.s.name).localeCompare(String(b.s.name)) ||
            a.s.id - b.s.id,
        )[0]
      if (!best) return { ...acc, cynos: [...acc.cynos, null] }
      const states = new Map(acc.states)
      states.set(best.s.id, {
        ...best.s,
        systemId: leg.to,
        cloneUsed: best.s.cloneUsed || best.move.move === 'clone',
        deathUsed: best.s.deathUsed || best.move.move === 'death',
      })
      return {
        states,
        cynos: [
          ...acc.cynos,
          {
            leg: i,
            characterId: best.s.id,
            name: best.s.name,
            move: best.move.move,
            gates: best.move.gates,
            path: best.move.path,
          },
        ],
      }
    },
    { cynos: [], states: start },
  )
  return {
    cynos,
    gates: cynos.reduce((sum, c) => sum + (c?.gates ?? 0), 0),
    missing: cynos.filter((c) => c === null).length,
  }
}
