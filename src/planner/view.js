// The part of the map that the page draws. Pure: the same ids give the same
// view. The page has no copy of the map, so the worker sends this with a plan.
import { filter, groupBy, map, pipe, prop, reduce, sortBy, toPairs, uniq, values } from 'ramda'

export const VIEW_WIDTH = 1000
// The view is between this flat and this tall, so that it fits a panel.
const MIN_ASPECT = 0.62
const MAX_ASPECT = 1.1
const PAD = 0.08
// A region gets a label when the view shows this many of its systems.
const REGION_LABEL_MIN = 6

// Top-down: x to the right, z to the top of the screen.
const flat = (s) => [s.x, -s.z]
const round1 = (v) => Math.round(v * 10) / 10

const bounds = (points) =>
  reduce(
    ([x0, y0, x1, y1], [x, y]) => [
      Math.min(x0, x),
      Math.min(y0, y),
      Math.max(x1, x),
      Math.max(y1, y),
    ],
    [Infinity, Infinity, -Infinity, -Infinity],
    points,
  )

// Make the box wider or taller so that its aspect is in range, and add a margin.
const frame = ([x0, y0, x1, y1], pad = PAD) => {
  const w0 = Math.max(x1 - x0, 1)
  const h0 = Math.max(y1 - y0, 1)
  const aspect = Math.min(Math.max(h0 / w0, MIN_ASPECT), MAX_ASPECT)
  const w = Math.max(w0, h0 / aspect) * (1 + 2 * pad)
  const h = w * aspect
  const cx = (x0 + x1) / 2
  const cy = (y0 + y1) / 2
  return { x: cx - w / 2, y: cy - h / 2, w, h }
}

// A box around some points of a view, in view units, with the same aspect
// limits and margin. It stays inside the view where it can, because the view
// has no systems outside it.
export const fitBox = (points, view, pad = PAD) => {
  const box = frame(bounds(points), pad)
  const shift = (start, size, limit) =>
    size >= limit ? (limit - size) / 2 : Math.min(Math.max(start, 0), limit - size)
  return {
    x: round1(shift(box.x, box.w, view.width)),
    y: round1(shift(box.y, box.h, view.height)),
    w: round1(box.w),
    h: round1(box.h),
  }
}

// mapView(m, ids) → { width, height, systems: { id: [x, y] }, edges, regions }
// ids are the systems that must show: home, the routes, the tasks.
export const mapView = (m, ids) => {
  const shown = uniq(ids).filter((id) => m.systems.has(id))
  if (shown.length === 0)
    return { width: VIEW_WIDTH, height: VIEW_WIDTH, systems: {}, edges: [], regions: [] }
  const box = frame(bounds(shown.map((id) => flat(m.systems.get(id)))))
  const scale = VIEW_WIDTH / box.w
  const inBox = ([x, y]) => x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h
  const place = ([x, y]) => [round1((x - box.x) * scale), round1((y - box.y) * scale)]

  const inside = pipe(
    filter((s) => inBox(flat(s))),
    sortBy(prop('id')),
  )([...m.systems.values()])
  const ids2 = new Set(inside.map((s) => s.id))
  const systems = Object.fromEntries(inside.map((s) => [s.id, place(flat(s))]))
  // Each gate one time, from the lower id.
  const edges = inside.flatMap((s) =>
    s.neighbours.filter((n) => n > s.id && ids2.has(n)).map((n) => [s.id, n]),
  )
  const regions = pipe(
    groupBy(prop('region')),
    toPairs,
    filter(([, list]) => list.length >= REGION_LABEL_MIN),
    map(([name, list]) => {
      const pts = list.map((s) => systems[s.id])
      const avg = (i) => round1(pts.reduce((a, p) => a + p[i], 0) / pts.length)
      return { name, x: avg(0), y: avg(1) }
    }),
    sortBy(prop('name')),
  )(inside)
  return {
    width: VIEW_WIDTH,
    height: round1(box.h * scale),
    systems,
    edges,
    regions,
  }
}

// Every system that a plan names, and home.
export const planSystems = (result, tasks, home) =>
  uniq([
    ...(home ? [home] : []),
    ...result.missions.flatMap((mission) => [
      ...mission.legs.flatMap((l) => [l.from, l.to]),
      ...mission.stops.flatMap((s) => s.runs.flatMap((r) => r.path)),
      ...(mission.cynos ?? []).flatMap((c) => c?.path ?? []),
    ]),
    ...values(result.unplanned)
      .map((u) => tasks.get(u.taskId)?.systemId)
      .filter(Boolean),
  ])
