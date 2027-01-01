// A flat map of New Eden, seen from above, for the drawings of the pilot
// pages. Pure. North is up: x goes right and z goes up.
import { filter, groupBy, join, map, mean, pipe, prop, toPairs } from 'ramda'

export const WIDTH = 640
// The regions at the four edges of the large map (the owner, 2027-01-01).
const EDGES = {
  left: 'Stain',
  top: 'Vale of the Silent',
  right: 'Outer Passage',
  bottom: 'Paragon Soul',
}
const same = (a) => (b) => a.replace(/\s/g, '').toLowerCase() === b.replace(/\s/g, '').toLowerCase()

export const atlas = (m) => {
  const systems = [...m.systems.values()]
  const of = (region, key, pick) =>
    pick(
      ...map(
        prop(key),
        filter((s) => same(region)(s.region), systems),
      ),
    )
  const left = of(EDGES.left, 'x', Math.min)
  const right = of(EDGES.right, 'x', Math.max)
  const top = of(EDGES.top, 'z', Math.max)
  const bottom = of(EDGES.bottom, 'z', Math.min)
  const k = WIDTH / (right - left)
  const at = (s) => [(s.x - left) * k, (top - s.z) * k]
  const atId = (id) => (m.systems.has(id) ? at(m.systems.get(id)) : null)
  const inside = ([x, y]) => x >= 0 && x <= WIDTH && y >= 0 && y <= (top - bottom) * k
  return {
    width: WIDTH,
    height: Math.ceil((top - bottom) * k),
    at,
    atId,
    name: (id) => m.systems.get(id)?.name ?? String(id),
    // One dot for each system, as the data of one path.
    stars: join(
      '',
      map((s) => `M${at(s).map(Math.round).join(' ')}h0`, systems),
    ),
    // The name of each region of the large map, at the middle of its systems.
    regions: pipe(
      groupBy(prop('region')),
      toPairs,
      map(([name, list]) => ({
        name,
        at: [mean(map((s) => at(s)[0], list)), mean(map((s) => at(s)[1], list))],
      })),
      filter((r) => inside(r.at)),
    )(systems),
  }
}
