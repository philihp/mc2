// Writes the pages of the pilot statistics from a capture of the archived
// tasks. The capture and the pages have real names: keep them in rc2-data/,
// which git ignores.
// Usage: node scripts/pilot-stats.js <capture.json or .json.gz> [year] [folder]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { forEach } from 'ramda'
import { loadMap } from '../src/planner/map.js'
import { report } from '../src/stats/model.js'
import { pages } from '../src/stats/pages.js'

const [file, yearText = '2026', folderText] = process.argv.slice(2)
if (!file) {
  console.error('Usage: node scripts/pilot-stats.js <capture.json or .json.gz> [year] [folder]')
  process.exit(1)
}
const year = Number(yearText)
const folder = folderText ?? join('rc2-data', 'pilot-stats', String(year))
const bytes = readFileSync(file)
const doc = JSON.parse(file.endsWith('.gz') ? gunzipSync(bytes) : bytes)
const map = loadMap(JSON.parse(readFileSync(new URL('../data/map.json', import.meta.url))))

const result = report({ doc, map, year })
mkdirSync(folder, { recursive: true })
forEach(({ file: name, html }) => writeFileSync(join(folder, name), html), pages(result, map))

const hauls = result.pilots.reduce((n, p) => n + p.methods.reduce((k, m) => k + m.tasks, 0), 0)
console.log(
  `${result.tasks} tasks of ${year}, ${result.pilots.length} pilots, ${hauls} tasks with a cargo`,
)
console.log(`${result.pilots.length + 1} pages in ${folder}`)
