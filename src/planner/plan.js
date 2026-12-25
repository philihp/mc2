// The mission planner. Pure and deterministic: no DOM, no clock, no extension.
// plan({ tasks, dockSystems, map, settings, now }) → { missions, unplanned, provenOptimal }
import {
  all,
  ascend,
  descend,
  filter,
  head,
  map,
  minBy,
  pipe,
  prop,
  reduce,
  sortWith,
  sum,
  uniq,
} from 'ramda'
import {
  DAY,
  DEFAULT_SETTINGS,
  MAX_SECURITY,
  URGENT_DAYS,
  fuelCapacity,
  haulerHolds,
  kindById,
} from '../config.js'
import { distanceById, gateReach, jumpGraph, jumpRouter, system, systemIdByName } from './map.js'

// ---------- small helpers ----------

const keyOf = (ids) => [...ids].sort((a, b) => a - b).join(',')
const idsOf = (key) => (key === '' ? [] : key.split(',').map(Number))
const sumBy = (k) => (xs) => sum(map(prop(k), xs))

const resolveSystem = (m, value) =>
  typeof value === 'number' ? value : (systemIdByName(m, value) ?? null)

export const mergeSettings = (settings = {}) => ({
  ...DEFAULT_SETTINGS,
  ...settings,
  holds: { ...DEFAULT_SETTINGS.holds, ...settings.holds },
})

// The planner has no time model. A mission costs, in this sequence of
// importance: jumps, then hauler gates, then stops, then one for the mission
// itself. The weights keep the sum lexicographic, so the cost of a set of
// missions is still the sum of their costs, which the exact cover needs.
const JUMP_WEIGHT = 1e6
const GATE_WEIGHT = 1e3
const STOP_WEIGHT = 10
const MISSION_WEIGHT = 1

// All orderings of a short list (used for 6 stops or fewer).
const permutations = (xs) =>
  xs.length <= 1
    ? [xs]
    : xs.flatMap((x, i) =>
        permutations([...xs.slice(0, i), ...xs.slice(i + 1)]).map((p) => [x, ...p]),
      )

// Cartesian product of lists.
const product = (lists) =>
  reduce((acc, list) => acc.flatMap((prefix) => list.map((x) => [...prefix, x])), [[]], lists)

// ---------- hauler runs ----------

// The hauler that needs fewer trips. Ties go to the first ship in settings.holds.
export const bestRun = (settings) => (task, option) =>
  pipe(
    map(([ship, hold]) => ({
      taskId: task.id,
      ship,
      trips: Math.ceil(task.m3 / hold),
      gates: option.gates,
      path: option.path,
      m3: task.m3,
    })),
    reduce((best, run) => (best === null || run.trips < best.trips ? run : best), null),
  )(Object.entries(settings.holds))

// Gates that a hauler flies for one run: out and back, for each trip.
const haulerGates = (run) => 2 * run.gates * run.trips

// ---------- context ----------

// The jump destinations of a kind that may jump to any covert cyno: every low
// and null security system that is no farther from home than the farthest
// task and two jumps more. Farther systems cannot make a route shorter, and
// leaving them out keeps the graph small.
const coverNodes = (m, home, tasks, maxLy) => {
  const far = Math.max(
    0,
    ...tasks.map((t) => (m.systems.has(t.systemId) ? distanceById(m, home, t.systemId) : 0)),
  )
  return [...m.systems.values()]
    .filter((s) => s.security < MAX_SECURITY && distanceById(m, home, s.id) <= far + 2 * maxLy)
    .map((s) => s.id)
}

export const prepare = ({ tasks, dockSystems, map: m, settings: raw }) => {
  const settings = mergeSettings(raw)
  const kind = kindById(settings.kind)
  const capacity = fuelCapacity(settings)
  const maxLy = kind.maxLy ?? settings.maxLy
  const home = resolveSystem(m, settings.home)
  // The return point is optional. With none, the route ends at home.
  const via = settings.returnVia ? resolveSystem(m, settings.returnVia) : null
  const returnVia = via === home ? null : via
  const back = returnVia ?? home

  const docks = new Map(map((d) => [d.systemId, d.structures], dockSystems))
  const dockIds = [...docks.keys()].filter((id) => m.systems.has(id))
  const destinations =
    kind.midpoints === 'any' && home !== null
      ? [...dockIds, ...coverNodes(m, home, tasks, maxLy)]
      : dockIds
  const graph = jumpGraph(
    m,
    [...destinations, home, returnVia].filter((x) => x !== null),
    maxLy,
  )
  // A stop: a system with a friendly dock, or, with a covert cyno, any system
  // of the graph.
  const isStop = (id) => (kind.anywhere ? graph.edges.has(id) : docks.has(id))
  const router = jumpRouter(graph)
  const run = bestRun({ holds: haulerHolds(settings) })

  const sorted = sortWith([ascend(prop('id'))], tasks)
  const byId = new Map(map((t) => [t.id, t], sorted))

  const reachesHome = (stop) =>
    home !== null && router.cost(home, stop) !== null && router.cost(stop, back) !== null

  // Options: the docking stops within maxGates gates of each task.
  const classify = (task) => {
    if (task.m3 > capacity)
      return { task, reason: kind.freighters === 0 ? 'more than one Deluge load' : 'too large' }
    const near = pipe(
      filter(([stop]) => isStop(stop)),
      map(([stop, path]) => ({ stop, path: [...path].reverse(), gates: path.length - 1 })),
      sortWith([ascend(prop('gates')), ascend(prop('stop'))]),
    )([...gateReach(m, task.systemId, settings.maxGates).entries()])
    if (near.length === 0)
      return { task, reason: kind.anywhere ? 'no system within 2 gates' : 'no dock within 2 gates' }
    const reachable = filter((o) => reachesHome(o.stop), near)
    if (reachable.length === 0) return { task, reason: 'no jump route' }
    return { task, options: reachable }
  }
  const classified = map(classify, sorted)
  const unplanned = pipe(
    filter((c) => c.reason),
    map((c) => ({ taskId: c.task.id, reason: c.reason })),
  )(classified)
  const options = new Map(
    pipe(
      filter((c) => c.options),
      map((c) => [c.task.id, c.options]),
    )(classified),
  )

  return {
    m,
    settings,
    kind,
    capacity,
    home,
    returnVia,
    docks,
    router,
    run,
    byId,
    options: reduceStops(router, home, returnVia, options),
    unplanned,
  }
}

// ---------- reduce: drop stops that another stop dominates ----------

// Stop t dominates stop s when t serves every task of s with no more gates,
// and t is no farther by jumps than s from home, the return point and every
// other candidate stop. Ties keep the lower system id. This never makes a
// mission cost more, because the cost counts jumps and gates, not LY.
export const reduceStops = (router, home, returnVia, options) => {
  const served = reduce(
    (acc, [taskId, opts]) =>
      reduce(
        (inner, o) => {
          if (!inner.has(o.stop)) inner.set(o.stop, new Map())
          inner.get(o.stop).set(taskId, o.gates)
          return inner
        },
        acc,
        opts,
      ),
    new Map(),
    [...options.entries()],
  )
  const stops = [...served.keys()].sort((a, b) => a - b)
  const anchors = uniq([home, returnVia ?? home, ...stops])
  const jumps = (a, b) => router.cost(a, b)?.jumps ?? Infinity

  const dominates = (t, s) => {
    if (t === s) return false
    const covers = all(
      ([taskId, g]) => served.get(t).has(taskId) && served.get(t).get(taskId) <= g,
      [...served.get(s).entries()],
    )
    if (!covers) return false
    const others = anchors.filter((u) => u !== s && u !== t)
    if (!all((u) => jumps(t, u) <= jumps(s, u) && jumps(u, t) <= jumps(u, s), others)) return false
    const strict =
      [...served.get(s).entries()].some(([taskId, g]) => served.get(t).get(taskId) < g) ||
      served.get(t).size > served.get(s).size ||
      others.some((u) => jumps(t, u) < jumps(s, u))
    return strict || t < s
  }

  // Remove in id order, and only against stops that remain.
  const removed = reduce(
    (gone, s) =>
      stops.some((t) => !gone.has(t) && dominates(t, s)) ? new Set([...gone, s]) : gone,
    new Set(),
    stops,
  )
  return new Map(
    map(
      ([taskId, opts]) => [taskId, opts.filter((o) => !removed.has(o.stop))],
      [...options.entries()],
    ),
  )
}

// ---------- stop order ----------

const routePoints = (ctx, order) =>
  ctx.returnVia === null
    ? [ctx.home, ...order, ctx.home]
    : [ctx.home, ...order, ctx.returnVia, ctx.home]

const routeCost = (ctx, order) => {
  const points = routePoints(ctx, order)
  return reduce(
    (acc, i) => {
      if (acc === null) return null
      const c = ctx.router.cost(points[i], points[i + 1])
      return c === null ? null : { jumps: acc.jumps + c.jumps, ly: acc.ly + c.ly }
    },
    { jumps: 0, ly: 0 },
    points.slice(0, -1).map((_, i) => i),
  )
}

const cheaper = (a, b) =>
  b === null ||
  a.cost.jumps < b.cost.jumps ||
  (a.cost.jumps === b.cost.jumps && a.cost.ly < b.cost.ly - 1e-9)

// Nearest neighbour from home, then 2-opt, for more than 6 stops.
const heuristicOrder = (ctx, stops) => {
  const jumpsTo = (a, b) => ctx.router.cost(a, b)?.jumps ?? Infinity
  const greedy = (from, left, acc) =>
    left.length === 0
      ? acc
      : (() => {
          const next = reduce(
            minBy((s) => jumpsTo(from, s) * 1e6 + s),
            left[0],
            left,
          )
          return greedy(
            next,
            left.filter((s) => s !== next),
            [...acc, next],
          )
        })()
  const improve = (order) => {
    const current = { order, cost: routeCost(ctx, order) }
    const swaps = order.flatMap((_, i) => order.slice(i + 1).map((__, k) => [i, i + 1 + k]))
    const better = reduce(
      (best, [i, j]) => {
        const candidate = [
          ...order.slice(0, i),
          ...order.slice(i, j + 1).reverse(),
          ...order.slice(j + 1),
        ]
        const c = { order: candidate, cost: routeCost(ctx, candidate) }
        return c.cost && cheaper(c, best) ? c : best
      },
      current,
      swaps,
    )
    return better === current ? order : improve(better.order)
  }
  return improve(greedy(ctx.home, stops, []))
}

const bestOrder = (ctx, cache) => (stops) => {
  const key = keyOf(stops)
  if (cache.has(key)) return cache.get(key)
  const sorted = [...stops].sort((a, b) => a - b)
  const result =
    sorted.length <= 6
      ? reduce(
          (best, order) => {
            const cost = routeCost(ctx, order)
            return cost && cheaper({ order, cost }, best) ? { order, cost } : best
          },
          null,
          permutations(sorted),
        )
      : (() => {
          const order = heuristicOrder(ctx, sorted)
          return { order, cost: routeCost(ctx, order) }
        })()
  cache.set(key, result)
  return result
}

// ---------- mission evaluation ----------

const ASSIGNMENT_LIMIT = 256

// The cheapest way to fly one set of tasks: which stop serves each task,
// the stop order, and the cost. Returns null when it is not feasible.
export const evaluator = (ctx) => {
  const orderCache = new Map()
  const order = bestOrder(ctx, orderCache)
  const cache = new Map()

  const costOf = (taskIds, choice) => {
    const runs = taskIds.map((id, i) => ({
      ...ctx.run(ctx.byId.get(id), choice[i]),
      stop: choice[i].stop,
    }))
    const stops = uniq(runs.map(prop('stop')))
    const route = order(stops)
    if (!route || !route.cost) return null
    const cost =
      route.cost.jumps * JUMP_WEIGHT +
      sum(runs.map(haulerGates)) * GATE_WEIGHT +
      stops.length * STOP_WEIGHT +
      MISSION_WEIGHT
    return { cost, route, runs }
  }

  // When the choices are too many, give each task the stop that serves the
  // most tasks of the set, then fewest gates, then lowest id.
  const greedyChoice = (taskIds) => {
    const counts = reduce(
      (acc, id) =>
        reduce(
          (inner, o) => inner.set(o.stop, (inner.get(o.stop) ?? 0) + 1),
          acc,
          ctx.options.get(id),
        ),
      new Map(),
      taskIds,
    )
    return taskIds.map((id) =>
      head(
        sortWith(
          [descend((o) => counts.get(o.stop)), ascend(prop('gates')), ascend(prop('stop'))],
          ctx.options.get(id),
        ),
      ),
    )
  }

  return (taskIds) => {
    const key = keyOf(taskIds)
    if (cache.has(key)) return cache.get(key)
    const ids = idsOf(key)
    const m3 = sum(ids.map((id) => ctx.byId.get(id).m3))
    const lists = ids.map((id) => ctx.options.get(id))
    const count = reduce((n, l) => n * l.length, 1, lists)
    const result =
      m3 > ctx.capacity
        ? null
        : reduce(
            (best, choice) => {
              const c = costOf(ids, choice)
              return c && (best === null || c.cost < best.cost) ? c : best
            },
            null,
            count <= ASSIGNMENT_LIMIT ? product(lists) : [greedyChoice(ids)],
          )
    const value = result && { key, ids, m3, ...result }
    cache.set(key, value)
    return value
  }
}

// ---------- candidate missions: beam search ----------

export const candidates = (ctx, evaluate) => {
  const taskIds = [...ctx.options.keys()]
  const singles = taskIds.map((id) => evaluate([id])).filter(Boolean)
  const single = new Map(singles.map((e) => [e.ids[0], e.cost]))
  const found = new Map(singles.map((e) => [e.key, e]))
  const perTask = (e) => e.cost / e.ids.length
  const rank = sortWith([ascend(perTask), ascend(prop('key'))])

  const grow = (beam, size) => {
    if (beam.length === 0 || size >= ctx.settings.maxMissionTasks) return
    const next = new Map()
    beam.forEach((base) =>
      taskIds.forEach((id) => {
        if (base.ids.includes(id)) return
        const key = keyOf([...base.ids, id])
        if (next.has(key)) return
        const e = evaluate([...base.ids, id])
        if (!e) return
        next.set(key, e)
        // A set that costs no less than flying its last task alone is never
        // needed: the split costs as little. Keep it in the beam only.
        if (e.cost < base.cost + single.get(id)) found.set(key, e)
      }),
    )
    grow(rank([...next.values()]).slice(0, ctx.settings.beamWidth), size + 1)
  }
  grow(rank(singles).slice(0, ctx.settings.beamWidth), 1)
  return [...found.values()]
}

// ---------- selection: exact cover by branch and bound ----------

// Cover each task exactly once at the lowest total cost. The node limit
// (not the clock) stops the search, so the result is deterministic.
// Returns { chosen, provenOptimal }.
export const select = (taskIds, cands, nodeLimit) => {
  const bit = new Map(taskIds.map((id, i) => [id, 1n << BigInt(i)]))
  const items = cands
    .filter((c) => c.ids.every((id) => bit.has(id)))
    .map((c) => ({
      c,
      mask: reduce((acc, id) => acc | bit.get(id), 0n, c.ids),
      share: c.cost / c.ids.length,
    }))
  const byShare = (a, b) =>
    a.share - b.share || (a.c.key < b.c.key ? -1 : a.c.key > b.c.key ? 1 : 0)
  const containing = new Map(taskIds.map((id) => [id, []]))
  items.forEach((it) => it.c.ids.forEach((id) => containing.get(id).push(it)))
  containing.forEach((list) => list.sort(byShare))
  const order = [...taskIds].sort(
    (a, b) => containing.get(a).length - containing.get(b).length || a - b,
  )
  const full = reduce((acc, id) => acc | bit.get(id), 0n, taskIds)

  // Lower bound: each uncovered task pays the smallest per-task cost of
  // any candidate that still fits.
  const bound = (covered) =>
    reduce(
      (acc, id) => {
        if (covered & bit.get(id)) return acc
        const fit = containing.get(id).find((it) => (it.mask & covered) === 0n)
        return acc + (fit ? fit.share : Infinity)
      },
      0,
      order,
    )

  const greedy = reduce(
    (acc, it) =>
      (it.mask & acc.covered) !== 0n
        ? acc
        : { covered: acc.covered | it.mask, chosen: [...acc.chosen, it.c] },
    { covered: 0n, chosen: [] },
    [...items].sort(byShare),
  )
  const state = {
    best: greedy.covered === full ? greedy.chosen : [],
    bestCost: greedy.covered === full ? sumBy('cost')(greedy.chosen) : Infinity,
    nodes: 0,
    stopped: false,
    seen: new Map(),
  }

  const search = (covered, chosen, cost) => {
    if (state.stopped) return
    if (covered === full) {
      if (cost < state.bestCost - 1e-9) {
        state.best = chosen
        state.bestCost = cost
      }
      return
    }
    state.nodes += 1
    if (state.nodes > nodeLimit) {
      state.stopped = true
      return
    }
    const prior = state.seen.get(covered)
    if (prior !== undefined && prior <= cost + 1e-9) return
    state.seen.set(covered, cost)
    if (cost + bound(covered) >= state.bestCost - 1e-9) return
    const next = order.find((id) => (covered & bit.get(id)) === 0n)
    containing.get(next).forEach((it) => {
      if ((it.mask & covered) === 0n) search(covered | it.mask, [...chosen, it.c], cost + it.c.cost)
    })
  }
  search(0n, [], 0)
  return { chosen: state.best, provenOptimal: !state.stopped, nodes: state.nodes }
}

// ---------- output ----------

const toMission = (ctx, now) => (e) => {
  const tasks = e.ids.map((id) => ctx.byId.get(id))
  const stopOrder = e.route.order
  const points = routePoints(ctx, stopOrder)
  const name = (id) => system(ctx.m, id)?.name ?? String(id)
  // With a covert cyno the ships do not dock at a stop: only at home.
  const cynoAt = (id) =>
    ctx.kind.anywhere && id !== ctx.home ? null : (ctx.docks.get(id)?.[0] ?? null)
  const endKind = (i) =>
    i < stopOrder.length
      ? 'stop'
      : i === stopOrder.length && ctx.returnVia !== null
        ? 'return'
        : 'home'

  // Flight order: each segment is its jumps (with midpoints), then the stop.
  const steps = points.slice(0, -1).flatMap((from, i) => {
    const path = ctx.router.path(from, points[i + 1]) ?? [from, points[i + 1]]
    const jumps = path.slice(0, -1).map((a, k) => {
      const b = path[k + 1]
      return {
        type: 'jump',
        from: a,
        to: b,
        fromName: name(a),
        toName: name(b),
        ly: ctx.router.graph.edges.get(a)?.find((x) => x.to === b)?.ly ?? null,
        kind: k === path.length - 2 ? endKind(i) : 'midpoint',
        cyno: cynoAt(b),
      }
    })
    return i < stopOrder.length ? [...jumps, { type: 'stop', stopIndex: i }] : jumps
  })
  const legs = steps.filter((s) => s.type === 'jump')

  const byStop = (stop) =>
    sortWith(
      [
        ascend(prop('gates')),
        ascend((r) => ctx.byId.get(r.taskId).expires ?? ''),
        ascend(prop('taskId')),
      ],
      e.runs.filter((r) => r.stop === stop),
    ).map(({ taskId, path, gates, ship, trips, m3 }) => ({
      taskId,
      path,
      gates,
      ship,
      trips,
      m3,
    }))

  const stops = stopOrder.map((systemId) => ({
    systemId,
    systemName: name(systemId),
    structures: ctx.docks.get(systemId) ?? [],
    runs: byStop(systemId),
  }))
  const expiries = tasks
    .map((t) => t.expires)
    .filter(Boolean)
    .sort()
  return {
    id: `m-${e.key.replaceAll(',', '-')}`,
    kind: ctx.kind.id,
    stops,
    legs,
    steps,
    tasks: e.ids,
    m3: Math.round(e.m3 * 100) / 100,
    capacity: ctx.capacity,
    blocks: sumBy('blocks')(tasks),
    gas: sumBy('gas')(tasks),
    cost: e.cost,
    jumps: e.route.cost.jumps,
    ly: Math.round(e.route.cost.ly * 1000) / 1000,
    // An excursion is a task that the hauler reaches through 1 or 2 gates.
    excursions: e.runs.filter((r) => r.gates > 0).length,
    haulerGates: sum(e.runs.map(haulerGates)),
    trips: sum(e.runs.map((r) => r.trips)),
    earliestExpiry: expiries[0] ?? null,
    urgent: expiries.length > 0 && Date.parse(expiries[0]) - now < URGENT_DAYS * DAY,
  }
}

// Urgent first, then fewest jumps for each task, then fewest hauler gates
// for each task. (Fewest cyno gates comes in with the cyno characters.)
export const sortMissions = sortWith([
  descend(prop('urgent')),
  ascend((x) => x.jumps / x.tasks.length),
  ascend((x) => x.haulerGates / x.tasks.length),
  ascend((x) => x.tasks[0]),
])

export const plan = ({ tasks, dockSystems, map: m, settings, now }) => {
  const ctx = prepare({ tasks, dockSystems, map: m, settings })
  const evaluate = evaluator(ctx)
  const taskIds = [...ctx.options.keys()]
  const cands = candidates(ctx, evaluate)
  const { chosen, provenOptimal } = select(taskIds, cands, ctx.settings.nodeLimit)
  return {
    missions: sortMissions(chosen.map(toMission(ctx, now))),
    unplanned: sortWith([ascend(prop('taskId'))], ctx.unplanned),
    provenOptimal,
    capacity: ctx.capacity,
    home: ctx.home,
  }
}
