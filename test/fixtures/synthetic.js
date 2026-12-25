// Invented systems and structures for tests. No real RC2 data here.
import { loadMap, LY } from '../../src/planner/map.js'

const lyUnits = (ly) => (ly * LY) / 1e12

// A line of n systems, ids 1..n, joined by gates, `spacing` LY apart on x.
export const lineMap = (n, spacing = 1) =>
  loadMap(
    Object.fromEntries(
      Array.from({ length: n }, (_, i) => [
        String(i + 1),
        [
          `SYS-${i + 1}`,
          'Testregion',
          -0.5,
          [lyUnits(i * spacing), 0, 0],
          [i, i + 2].filter((k) => k >= 1 && k <= n),
        ],
      ]),
    ),
  )

// A grid of w x h systems with gates between orthogonal neighbours.
// Id = 1 + x + y * w. Systems are `spacing` LY apart.
export const gridMap = (w, h, spacing = 2) =>
  loadMap(
    Object.fromEntries(
      Array.from({ length: w * h }, (_, i) => {
        const x = i % w
        const y = Math.floor(i / w)
        const neighbours = [
          x > 0 ? i - 1 : null,
          x < w - 1 ? i + 1 : null,
          y > 0 ? i - w : null,
          y < h - 1 ? i + w : null,
        ]
          .filter((k) => k !== null)
          .map((k) => k + 1)
        return [
          String(i + 1),
          [
            `G-${x}-${y}`,
            y < h / 2 ? 'North' : 'South',
            -0.3,
            [lyUnits(x * spacing), 0, lyUnits(y * spacing)],
            neighbours,
          ],
        ]
      }),
    ),
  )

// An invented RC2 citadel row.
export const citadelRow = ({
  id,
  name = `Test Structure ${id}`,
  type = 'Astrahus',
  systemId,
  systemName = `SYS-${systemId}`,
  security = -0.5,
  expires = null,
  services = [],
  taskedTo = null,
  hidden = false,
}) => ({
  item_id: id,
  structure_name: name,
  type: { type_name: type },
  solar_system: {
    solar_system_id: systemId,
    solar_system_name: systemName,
    security,
    constellation: { constellation_name: 'Test Constellation' },
    region: { region_name: 'Testregion' },
  },
  fuel_expires: expires,
  services,
  tasked_to: taskedTo,
  gsf_data: { hidden },
})
