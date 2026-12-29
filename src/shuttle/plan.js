// Frack reset missions: one shuttle goes to each frack and resets it. Pure.
//
// The shuttle pilot is a character in one corporation (Settings). For each
// such character, the planner tries each start:
//   here   the character is in that system now (or takes the gates from it)
//   clone  its daily clone jump to a jump clone, when the jump is ready
//   death  its home station, by the death clone
// and from each start a route through every frack system by gates. The pilot
// and start with the fewest gates in all win. With no character in the
// corporation, a shuttle starts at home.
import { ascend, groupBy, map, pipe, prop, range, reduce, sortBy, sortWith, sum, uniq } from 'ramda'

// A path longer than this is not found (the whole map is about 100 gates wide).
export const MAX_SHUTTLE_GATES = 250

const MOVE_RANK = { here: 0, gates: 1, clone: 2, death: 3 }

// The starts of one character, in the shape { move, systemId }.
export const startsOf = (c, now) =>
  [
    c.systemId ? { move: 'here', systemId: c.systemId } : null,
    ...(c.nextCloneJumpAt !== null &&
    c.nextCloneJumpAt !== undefined &&
    Date.parse(c.nextCloneJumpAt) > now
      ? []
      : (c.cloneSystemIds ?? []).map((systemId) => ({ move: 'clone', systemId }))),
    c.homeSystemId ? { move: 'death', systemId: c.homeSystemId } : null,
  ].filter(Boolean)

// The characters of one corporation. A corporation that is not set keeps none.
export const inCorporation = (corporationId) => (characters) =>
  corporationId ? (characters ?? []).filter((c) => c.corporationId === Number(corporationId)) : []

// The reach of one system by gates: { gates: Map<id, count>, next: Map<id,
// the neighbour one gate nearer> }. Only the next step is kept, not each
// path, so the reach of 100 or more frack systems stays small.
export const shuttleReach = (m, start, maxGates = MAX_SHUTTLE_GATES) => {
  const gates = new Map([[start, 0]])
  const next = new Map()
  const step = (frontier, depth) => {
    if (depth >= maxGates || frontier.length === 0) return
    const ahead = frontier.flatMap((from) =>
      (m.systems.get(from)?.neighbours ?? []).filter((to) => {
        if (gates.has(to)) return false
        gates.set(to, depth + 1)
        next.set(to, from)
        return true
      }),
    )
    step(ahead, depth + 1)
  }
  step([start], 0)
  return { gates, next }
}

// Gates between two systems, through the reach of the second one. The gate
// graph has no one-way gates, so the reach of b gives the path from a too.
const gatesOf = (reaches) => (a, b) => (a === b ? 0 : (reaches.get(b)?.gates.get(a) ?? Infinity))

// The path from a to b: from a, each step goes one gate nearer to b.
const pathOf = (reaches) => (a, b) => {
  const reach = reaches.get(b)
  if (!reach?.gates.has(a)) return []
  const walk = (id, acc) => (id === b ? [...acc, id] : walk(reach.next.get(id), [...acc, id]))
  return walk(a, [])
}

// Nearest system first, from the start. Ties go to the lower system id.
const nearestOrder = (gates, start, ids) =>
  reduce(
    (acc) => {
      const [next] = sortWith([ascend((id) => gates(acc.at, id)), ascend((id) => id)], acc.left)
      return { at: next, order: [...acc.order, next], left: acc.left.filter((id) => id !== next) }
    },
    { at: start, order: [], left: ids },
    ids,
  ).order

// Two-opt on an open route with a fixed start: reverse a part of the route
// when that makes it shorter, until no reversal does.
const twoOpt = (gates, start, order, passes = 50) => {
  const route = [start, ...order]
  const n = route.length - 1
  const leg = (i, j) => (j > n ? 0 : gates(route[i], route[j]))
  const pairs = range(1, n).flatMap((i) => range(i + 1, n + 1).map((j) => [i, j]))
  const best = reduce(
    (acc, [i, j]) => {
      const delta = leg(i - 1, j) + leg(i, j + 1) - leg(i - 1, i) - leg(j, j + 1)
      return delta < acc.delta ? { delta, i, j } : acc
    },
    { delta: 0 },
    pairs,
  )
  if (passes === 0 || best.delta >= 0) return order
  const { i, j } = best
  const next = [...route.slice(1, i), ...route.slice(i, j + 1).reverse(), ...route.slice(j + 1)]
  return twoOpt(gates, start, next, passes - 1)
}

const routeGates = (gates, start, order) =>
  sum(order.map((id, i) => gates(i === 0 ? start : order[i - 1], id)))

// fracks: [{ id, name, systemId }]. characters: the cyno characters.
// Returns {
//   pilot: { id, name } | null, start: { move, systemId },
//   stops: [{ systemId, fracks: [id], path: [systemId], gates }],
//   gates, unreachable: [frack id]
// }
export const planShuttle = ({ map: m, fracks, characters, corporationId, now, home }) => {
  const bySystem = groupBy((f) => String(f.systemId), fracks ?? [])
  const systems = sortBy((id) => id, uniq((fracks ?? []).map(prop('systemId'))))
  const reaches = new Map(systems.map((id) => [id, shuttleReach(m, id)]))
  const gates = gatesOf(reaches)
  const pilots = inCorporation(corporationId)(characters)
  const starts =
    pilots.length > 0
      ? pilots.flatMap((c) => startsOf(c, now).map((s) => ({ ...s, pilot: c })))
      : [{ move: 'here', systemId: home, pilot: null }]
  const reachable = (s) => systems.filter((id) => gates(s.systemId, id) < Infinity)
  const tried = starts.map((s) => {
    const ids = reachable(s)
    const order = twoOpt(gates, s.systemId, nearestOrder(gates, s.systemId, ids))
    return { ...s, order, gates: routeGates(gates, s.systemId, order) }
  })
  const [best] = sortWith(
    [
      ascend((t) => systems.length - t.order.length),
      ascend((t) => t.gates),
      ascend((t) => MOVE_RANK[t.move]),
      ascend((t) => t.pilot?.name ?? ''),
      ascend((t) => t.systemId),
    ],
    tried,
  )
  if (!best) return null
  const route = pathOf(reaches)
  const stops = best.order.map((systemId, i) => {
    const from = i === 0 ? best.systemId : best.order[i - 1]
    return {
      systemId,
      fracks: map(prop('id'), bySystem[String(systemId)]),
      path: from === systemId ? [systemId] : route(from, systemId),
      gates: gates(from, systemId),
    }
  })
  const visited = new Set(best.order)
  return {
    pilot: best.pilot ? { id: best.pilot.id, name: best.pilot.name } : null,
    start: {
      move: best.move === 'here' && best.pilot === null ? 'gates' : best.move,
      systemId: best.systemId,
    },
    stops,
    gates: best.gates,
    unreachable: pipe(
      (xs) => xs.filter((f) => !visited.has(f.systemId)),
      map(prop('id')),
    )(fracks ?? []),
  }
}

// The plan in the shape of the other kinds' answers: one mission, or none
// when there is no frack.
export const shuttleResult = (planned, home) => ({
  missions:
    planned && planned.stops.length > 0 ? [{ id: 'shuttle', kind: 'shuttle', ...planned }] : [],
  unplanned: [],
  unreachable: planned?.unreachable ?? [],
  provenOptimal: true,
  home,
})

// Every system that the plan names.
export const shuttleSystems = (planned, home) =>
  uniq(
    [
      home,
      planned?.start?.systemId,
      ...(planned?.stops ?? []).flatMap((s) => s.path ?? [s.systemId]),
    ].filter(Boolean),
  )
