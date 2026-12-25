// Step 3: run the planner on an invented scenario and print the plan.
// Usage: node scripts/plan-demo.js [taskCount] [700000]
import { readFileSync } from 'node:fs'
import { loadMap } from '../src/planner/map.js'
import { plan } from '../src/planner/plan.js'
import { scenario } from '../src/demo/scenario.js'

const taskCount = Number(process.argv[2] ?? 34)
const kind = process.argv[3] ?? 'jf1'
const now = Date.parse('2026-01-10T12:00:00Z')
const m = loadMap(JSON.parse(readFileSync(new URL('../data/map.json', import.meta.url))))
const { tasks, dockSystems } = scenario(m, { seed: 7, taskCount, now })
const byId = new Map(tasks.map((t) => [t.id, t]))

const started = performance.now()
const result = plan({ tasks, dockSystems, map: m, settings: { kind }, now })
const ms = Math.round(performance.now() - started)

const fmt = (n) => Math.round(n).toLocaleString('en-US')
const days = (iso) => ((Date.parse(iso) - now) / 86400000).toFixed(1)

console.log(`${tasks.length} invented tasks, ${dockSystems.length} docks, kind ${kind}, ${ms} ms`)
console.log(
  `${result.missions.length} missions, ${result.unplanned.length} unplanned, proven optimal: ${result.provenOptimal}\n`,
)

result.missions.forEach((mission, i) => {
  const pct = Math.round((mission.m3 / mission.capacity) * 100)
  console.log(
    `#${i + 1} ${mission.tasks.length} tasks, ${fmt(mission.m3)} m³ (${pct}%), ${mission.jumps} jumps, ` +
      `${mission.excursions} excursions, ${mission.haulerGates} hauler gates, first expiry ${days(mission.earliestExpiry)} d${mission.urgent ? ' URGENT' : ''}`,
  )
  mission.steps.forEach((step) => {
    if (step.type === 'jump')
      return console.log(`   jump ${step.fromName} → ${step.toName} ${step.ly} LY (${step.kind})`)
    const stop = mission.stops[step.stopIndex]
    console.log(`   at ${stop.systemName}:`)
    stop.runs.forEach((run) => {
      const t = byId.get(run.taskId)
      const route = run.path.map((id) => m.systems.get(id).name).join(' → ')
      console.log(
        `      ${run.ship} ×${run.trips}: ${route} (${run.gates} gates) ${t.type}, ${fmt(t.blocks)} blocks${t.gas ? `, ${fmt(t.gas)} gas` : ''}`,
      )
    })
  })
})
result.unplanned.forEach((u) =>
  console.log(`unplanned ${u.taskId} ${byId.get(u.taskId).systemName}: ${u.reason}`),
)
