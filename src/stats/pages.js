// The pages of the pilot statistics, as HTML text. The look is the default
// look of the site: the HTML of 1999, with tables, HR and the colors of the
// browser. The drawings are SVG with the colors of the default scheme.
import { addIndex, join, map, pipe, times } from 'ramda'
import { KIND_NAMES } from './model.js'

const mapIndexed = addIndex(map)
const MUTED = '#808080'
const UP = '#008000'
const DOWN = '#ff0000'
const BAR = '#6699ff'
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }
export const esc = (text) => String(text).replace(/[&<>"]/g, (c) => ENTITIES[c])
const int = (n) => Math.round(n).toLocaleString('en-US')
const ly = (n) => (n === null ? '' : n.toFixed(1))
const day = (ms) => new Date(ms).toISOString().slice(0, 10)

export const slug = (name) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
export const fileOf = (pilot) => `${slug(pilot.pilot)}-${pilot.pilotId}.html`

const page = (title, body) => `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="color-scheme" content="light dark">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="referrer" content="no-referrer">
<title>${esc(title)}</title>
</head>
<body>
${body}
</body>
</html>
`

const cells = (tag, row) =>
  pipe(
    mapIndexed(
      (cell, i) =>
        `<${tag}${i > 0 && typeof cell === 'number' ? ' align="right"' : ''}>${typeof cell === 'number' ? int(cell) : cell}</${tag}>`,
    ),
    join(''),
  )(row)
const table = (head, rows) =>
  `<table border="1" cellpadding="4" cellspacing="0">
<tr>${cells('th', head)}</tr>
${join(
  '\n',
  map((row) => `<tr>${cells('td', row)}</tr>`, rows),
)}
</table>`

// ---------- drawings ----------

const text = (x, y, label, anchor = 'middle') =>
  `<text x="${x}" y="${y}" text-anchor="${anchor}" font-size="12" fill="currentColor">${esc(label)}</text>`

// Upright bars, one for each label.
export const bars = (values, labels) => {
  const top = Math.max(1, ...values)
  const step = 46
  const height = 160
  return `<svg width="${step * values.length}" height="${height + 40}" role="img">
${join(
  '\n',
  mapIndexed((value, i) => {
    const h = Math.round((value / top) * height)
    const x = i * step
    return `<rect x="${x + 6}" y="${20 + height - h}" width="${step - 12}" height="${h}" fill="${BAR}"/>${text(x + step / 2, 14 + height - h, int(value))}${text(x + step / 2, height + 36, labels[i])}`
  }, values),
)}
<line x1="0" y1="${height + 20.5}" x2="${step * values.length}" y2="${height + 20.5}" stroke="currentColor"/>
</svg>`
}

// Level bars with the label on the left.
export const levelBars = (pairs) => {
  const top = Math.max(1, ...map(([, value]) => value, pairs))
  const row = 22
  const left = 240
  const width = 360
  return `<svg width="${left + width + 70}" height="${row * pairs.length}" role="img">
${join(
  '\n',
  mapIndexed(([label, value], i) => {
    const w = Math.max(1, Math.round((value / top) * width))
    return `${text(left - 8, i * row + 15, label, 'end')}<rect x="${left}" y="${i * row + 3}" width="${w}" height="${row - 6}" fill="${BAR}"/>${text(left + w + 6, i * row + 15, int(value), 'start')}`
  }, pairs),
)}
</svg>`
}

// A clock of 24 hours. The length of each wedge is the number of tasks.
export const clock = (values) => {
  const top = Math.max(1, ...values)
  const c = 170
  const r = 130
  const point = (hour, length) => {
    const angle = (hour / 24) * 2 * Math.PI - Math.PI / 2
    return `${(c + Math.cos(angle) * length).toFixed(1)},${(c + Math.sin(angle) * length).toFixed(1)}`
  }
  const wedge = (value, hour) => {
    const length = (value / top) * r
    return value === 0
      ? ''
      : `<path d="M${c},${c} L${point(hour, length)} A${length.toFixed(1)},${length.toFixed(1)} 0 0 1 ${point(hour + 1, length)} Z" fill="${BAR}" stroke="currentColor" stroke-width="0.5"><title>${String(hour).padStart(2, '0')}:00 ${int(value)}</title></path>`
  }
  const rings = map(
    (f) =>
      `<circle cx="${c}" cy="${c}" r="${r * f}" fill="none" stroke="${MUTED}" stroke-width="0.5"/>`,
    [0.25, 0.5, 0.75, 1],
  )
  const spokes = times(
    (i) =>
      `<line x1="${c}" y1="${c}" x2="${point(i * 3, r).replace(',', '" y2="')}" stroke="${MUTED}" stroke-width="0.5"/>`,
    8,
  )
  const labels = times((i) => {
    const [x, y] = point(i * 3, r + 16).split(',')
    return text(x, Number(y) + 4, String(i * 3).padStart(2, '0'))
  }, 8)
  return `<svg width="${c * 2}" height="${c * 2}" role="img">
${join('\n', [...rings, ...spokes, ...mapIndexed(wedge, values), ...labels])}
</svg>`
}

// ---------- one pilot ----------

export const pilotPage = (p, { year, home, place, pilots }) =>
  page(
    `${p.pilot} ${year}`,
    `<p><a href="index.html">Leaderboard ${year}</a></p>
<h1>${esc(p.pilot)}</h1>
<p><b>${int(p.tasks)}</b> tasks in ${year}. Place <b>${place}</b> of ${pilots} by LY&middot;km&sup3;.</p>
<hr>
<h2>Tasks by month</h2>
${bars(p.byMonth, MONTHS)}
<h2>Delivered</h2>
${table(
  ['Fuel blocks', 'Magmatic Gas', 'Liquid Ozone', 'm&sup3;', 'LY&middot;km&sup3;'],
  [[int(p.blocks), p.gas, p.ozone, p.m3, p.lykm3]].map((r) =>
    r.map((v, i) => (i === 0 ? `<div align="right">${v}</div>` : v)),
  ),
)}
<h2>How</h2>
${
  p.methods.length
    ? table(
        ['Ships', 'Missions', 'Tasks', 'm&sup3;', 'LY&middot;km&sup3;'],
        map((m) => [KIND_NAMES[m.kind], m.missions, m.tasks, m.m3, m.lykm3], p.methods),
      )
    : `<p><font color="${MUTED}">No task with a cargo in its notes.</font></p>`
}
<hr>
<h2>Types of task</h2>
${levelBars(p.byType)}
<h2>Time of day (EVE time)</h2>
${clock(p.byHour)}
<hr>
<h2>Top locations</h2>
${table(
  ['System', 'Region', 'Tasks', `LY from ${esc(home)}`],
  map(
    (l) => [esc(l.name), esc(l.region), l.tasks, `<div align="right">${ly(l.ly)}</div>`],
    p.locations,
  ),
)}
<h2>Most distant tasks</h2>
<p>Average distance of a task from ${esc(home)}: <b>${p.averageLy === null ? 'unknown' : `${ly(p.averageLy)} LY`}</b></p>
${table(
  ['Date', 'System', 'Region', 'Type', 'LY'],
  map(
    (t) => [
      day(t.at),
      esc(t.systemName),
      esc(t.region),
      esc(t.type),
      `<div align="right">${ly(t.ly)}</div>`,
    ],
    p.distant,
  ),
)}`,
  )

// ---------- the leaderboard ----------

const ROW = 26

// The lines from the places of one month to the places of the next month.
const moves = (rows) => {
  const width = 44
  const y = (place) => place * ROW + ROW / 2
  return `<svg width="${width}" height="${ROW * 20}" role="img">
${join(
  '\n',
  map((r) => {
    if (r.from === null)
      return `<text x="${width - 2}" y="${y(r.place) + 4}" text-anchor="end" font-size="10" fill="${UP}">new</text>`
    const color = r.place < r.from ? UP : r.place > r.from ? DOWN : MUTED
    const x2 = width - 8
    const angle = Math.atan2(y(r.place) - y(r.from), x2 - 2)
    const head = (turn) =>
      `${(x2 - 7 * Math.cos(angle + turn)).toFixed(1)},${(y(r.place) - 7 * Math.sin(angle + turn)).toFixed(1)}`
    return `<line x1="2" y1="${y(r.from)}" x2="${x2}" y2="${y(r.place)}" stroke="${color}" stroke-width="1.5"/><polygon points="${x2 + 1},${y(r.place)} ${head(0.45)} ${head(-0.45)}" fill="${color}"/>`
  }, rows),
)}
</svg>`
}

const column = (files) => (rows) =>
  `<table border="1" cellpadding="0" cellspacing="0" width="230">
${join(
  '\n',
  times((place) => {
    const r = rows[place]
    return `<tr height="${ROW}">${r ? `<td nowrap>&nbsp;<a href="${files.get(r.pilotId)}">${esc(r.pilot)}</a></td><td align="right" nowrap>${int(r.lykm3)}&nbsp;</td>` : '<td colspan="2">&nbsp;</td>'}</tr>`
  }, 20),
)}
</table>`

export const indexPage = ({ year, home, pilots, board }) => {
  const files = new Map(map((p) => [p.pilotId, fileOf(p)], pilots))
  const places = `<table border="1" cellpadding="0" cellspacing="0">
${join(
  '\n',
  times(
    (place) => `<tr height="${ROW}"><td align="right">&nbsp;<b>${place + 1}</b>&nbsp;</td></tr>`,
    20,
  ),
)}
</table>`
  return page(
    `Pilots ${year}`,
    `<h1>Pilots ${year}</h1>
<h2>LY&middot;km&sup3; moved from ${esc(home)}, top 20 of each month</h2>
<table border="0" cellpadding="0" cellspacing="0">
<tr><th></th>${join(
      '',
      mapIndexed((name, i) => `${i > 0 ? '<th></th>' : ''}<th>${name}</th>`, MONTHS),
    )}</tr>
<tr valign="top"><td>${places}</td>${join(
      '',
      mapIndexed(
        (rows, i) => `${i > 0 ? `<td>${moves(rows)}</td>` : ''}<td>${column(files)(rows)}</td>`,
        board,
      ),
    )}</tr>
</table>
<hr>
<h2>All pilots</h2>
${table(
  [
    '',
    'Pilot',
    'Tasks',
    'Fuel blocks',
    'Magmatic Gas',
    'Liquid Ozone',
    'LY&middot;km&sup3;',
    'Average LY',
  ],
  mapIndexed(
    (p, i) => [
      i + 1,
      `<a href="${fileOf(p)}">${esc(p.pilot)}</a>`,
      p.tasks,
      p.blocks,
      p.gas,
      p.ozone,
      p.lykm3,
      `<div align="right">${ly(p.averageLy)}</div>`,
    ],
    pilots,
  ),
)}`,
  )
}

// report → [{ file, html }]
export const pages = (report) => [
  { file: 'index.html', html: indexPage(report) },
  ...mapIndexed(
    (p, i) => ({
      file: fileOf(p),
      html: pilotPage(p, { ...report, place: i + 1, pilots: report.pilots.length }),
    }),
    report.pilots,
  ),
]
