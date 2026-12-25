import { ascend, chain, filter, map, pipe, prop, reduce, sortWith, toPairs } from 'ramda'

export const LY = 9460730472580800

// raw: { "<id>": [name, region, security, [x, y, z], [neighbour ids]] }
// Positions are in units of 10^12 metres.
const toSystem = ([key, [name, region, security, [x, y, z], neighbours]]) => {
  const id = Number(key)
  return [
    id,
    {
      id,
      name,
      region,
      security,
      x,
      y,
      z,
      neighbours: [...neighbours].sort((a, b) => a - b),
    },
  ]
}

export const loadMap = (raw) => {
  const systems = new Map(map(toSystem, toPairs(raw)))
  const byName = new Map(map((s) => [s.name.toUpperCase(), s.id], [...systems.values()]))
  return { systems, byName }
}

export const system = (m, id) => m.systems.get(id)
export const systemIdByName = (m, name) => m.byName.get(String(name).trim().toUpperCase())

// Light-years between two systems, rounded up to 3 decimals (spec section 7).
export const distance = (a, b) =>
  Math.ceil(((Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) * 1e12) / LY) * 1000) / 1000

export const distanceById = (m, a, b) => distance(system(m, a), system(m, b))

// Breadth-first search through stargates, out to maxGates gates.
// Returns Map<systemId, path>, where path is [start, ..., systemId].
// Neighbours are visited in id order, so the first shortest path by id wins.
export const gateReach = (m, start, maxGates) => {
  const step = (frontier, seen, depth) => {
    if (depth >= maxGates || frontier.length === 0) return seen
    const next = reduce(
      (acc, from) =>
        reduce(
          (inner, to) => {
            if (seen.has(to)) return inner
            seen.set(to, [...seen.get(from), to])
            inner.push(to)
            return inner
          },
          acc,
          system(m, from)?.neighbours ?? [],
        ),
      [],
      frontier,
    )
    return step(next, seen, depth + 1)
  }
  return step([start], new Map([[start, [start]]]), 0)
}

// Shortest gate path from a to b, or null when it is more than maxGates.
export const gatePath = (m, a, b, maxGates) => gateReach(m, a, maxGates).get(b) ?? null

// Jump graph: nodes are the systems that a ship may jump to. Edges join nodes
// that are maxLy or less apart. Returns { nodes, edges: Map<id, [{ to, ly }]> }.
// A grid of cells maxLy wide finds the near nodes, so that a graph of all
// low and null security systems (more than 4,000) builds quickly.
export const jumpGraph = (m, nodeIds, maxLy) => {
  const nodes = [...new Set(nodeIds)].filter((id) => m.systems.has(id))
  nodes.sort((a, b) => a - b)
  const size = (maxLy * LY) / 1e12
  const cellOf = (s) => [Math.floor(s.x / size), Math.floor(s.y / size), Math.floor(s.z / size)]
  const cells = reduce(
    (acc, id) => {
      const key = cellOf(system(m, id)).join(',')
      if (!acc.has(key)) acc.set(key, [])
      acc.get(key).push(id)
      return acc
    },
    new Map(),
    nodes,
  )
  const OFFSETS = [-1, 0, 1]
  const near = (id) => {
    const [cx, cy, cz] = cellOf(system(m, id))
    return OFFSETS.flatMap((dx) =>
      OFFSETS.flatMap((dy) =>
        OFFSETS.flatMap((dz) => cells.get(`${cx + dx},${cy + dy},${cz + dz}`) ?? []),
      ),
    )
  }
  const edges = new Map(
    map(
      (a) => [
        a,
        pipe(
          filter((b) => b !== a),
          map((b) => ({ to: b, ly: distanceById(m, a, b) })),
          filter((e) => e.ly <= maxLy),
          sortWith([ascend(prop('to'))]),
        )(near(a)),
      ],
      nodes,
    ),
  )
  return { nodes, edges }
}

// Lexicographic cost: fewest jumps, then smallest total LY, then id.
const better = (a, b) =>
  a.jumps !== b.jumps ? a.jumps < b.jumps : a.ly !== b.ly ? a.ly < b.ly - 1e-9 : false

// A binary heap of [id, cost], least first by jumps, then LY, then id.
const before = ([ia, a], [ib, b]) =>
  a.jumps !== b.jumps ? a.jumps < b.jumps : a.ly !== b.ly ? a.ly < b.ly : ia < ib

const heap = () => {
  const items = []
  const swap = (i, j) => ([items[i], items[j]] = [items[j], items[i]])
  const up = (i) => {
    const parent = (i - 1) >> 1
    if (i > 0 && before(items[i], items[parent])) {
      swap(i, parent)
      up(parent)
    }
  }
  const down = (i) => {
    const l = 2 * i + 1
    const r = l + 1
    const least = r < items.length && before(items[r], items[l]) ? r : l < items.length ? l : -1
    if (least !== -1 && before(items[least], items[i])) {
      swap(i, least)
      down(least)
    }
  }
  return {
    push: (item) => {
      items.push(item)
      up(items.length - 1)
    },
    pop: () => {
      const top = items[0]
      const last = items.pop()
      if (items.length > 0) {
        items[0] = last
        down(0)
      }
      return top
    },
    get size() {
      return items.length
    },
  }
}

// Single-source Dijkstra over the jump graph. Returns Map<id, { jumps, ly, prev }>.
export const jumpRoutesFrom = (graph, source) => {
  if (!graph.edges.has(source)) return new Map()
  const best = new Map([[source, { jumps: 0, ly: 0, prev: null }]])
  const done = new Set()
  const queue = heap()
  queue.push([source, best.get(source)])
  // A loop, not recursion: a graph of 4,000 systems pushes more items than
  // the call stack holds.
  while (queue.size > 0) {
    const [id, cost] = queue.pop()
    if (done.has(id) || best.get(id) !== cost) continue
    done.add(id)
    graph.edges.get(id).forEach(({ to, ly }) => {
      const candidate = { jumps: cost.jumps + 1, ly: cost.ly + ly, prev: id }
      const old = best.get(to)
      if (!done.has(to) && (!old || better(candidate, old))) {
        best.set(to, candidate)
        queue.push([to, candidate])
      }
    })
  }
  return best
}

// Memoized route lookups between nodes of one jump graph.
export const jumpRouter = (graph) => {
  const cache = new Map()
  const routesFrom = (source) => {
    if (!cache.has(source)) cache.set(source, jumpRoutesFrom(graph, source))
    return cache.get(source)
  }
  // Path of system ids [a, ..., b], or null when there is no route.
  const path = (a, b) => {
    if (a === b) return [a]
    const routes = routesFrom(a)
    if (!routes.has(b)) return null
    const walk = (id, acc) => (id === null ? acc : walk(routes.get(id).prev, [id, ...acc]))
    return walk(b, [])
  }
  const cost = (a, b) => {
    if (a === b) return { jumps: 0, ly: 0 }
    const r = routesFrom(a).get(b)
    return r ? { jumps: r.jumps, ly: r.ly } : null
  }
  return { path, cost, graph }
}

export const regionsOf = (m, ids) =>
  chain((id) => (m.systems.has(id) ? [system(m, id).region] : []), ids)
