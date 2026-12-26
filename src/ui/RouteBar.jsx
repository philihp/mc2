// The route bar of a mission: home, each jump as a horizontal rule whose
// length follows its light-years, the stops with their tasks above and their
// excursions below, then home again. It is one table row.
//
// In Fly the bar also shows the progress: the jumps already flown are green,
// a fueled task is green, and a click on a place opens a card about it (card).
import { useState } from 'react'
import { DAY, URGENT_DAYS } from '../config.js'
import { Grid } from './bits.jsx'
import { INK, MARK } from './ink.js'

const fillOf = (mark) => (mark === 'ok' ? INK.ok : mark ? INK.urgent : INK.text)
const CELL = 14
const H = 46
const Y = 23

const triangle = (cx, top, fill) => (
  <path
    key={`${cx}-${top}`}
    d={`M${cx} ${top}L${cx + 4.9} ${top + 8.4}H${cx - 4.9}Z`}
    fill={fill}
    stroke={INK.page}
    strokeWidth="1"
    strokeLinejoin="round"
  />
)

const Svg = ({ width, children }) => (
  <svg
    width={width}
    height={H}
    viewBox={`0 0 ${width} ${H}`}
    aria-hidden="true"
    style={{ display: 'block' }}
  >
    {children}
  </svg>
)

const Home = ({ left, right }) => (
  <Svg width={CELL}>
    <path d={`M${left ? 0 : 7} ${Y}H${right ? CELL : 7}`} stroke={INK.muted} strokeWidth="2" />
    <circle cx="7" cy={Y} r="4.8" fill={INK.page} stroke={INK.text} strokeWidth="1.5" />
    <circle cx="7" cy={Y} r="1.7" fill={INK.text} />
  </Svg>
)

const Point = () => (
  <Svg width={CELL}>
    <path d={`M0 ${Y}H${CELL}`} stroke={INK.muted} strokeWidth="2" />
    <circle cx="7" cy={Y} r="2.5" fill={INK.page} stroke={INK.line} strokeWidth="1.4" />
  </Svg>
)

const Stop = ({ above, below }) => {
  const width = CELL * Math.max(1, above.length, below.length)
  const centers = (list) => list.map((_, i) => width / 2 + (i - (list.length - 1) / 2) * CELL)
  const mid = width / 2
  return (
    <Svg width={width}>
      <path d={`M0 ${Y}H${width}`} stroke={INK.muted} strokeWidth="2" />
      {centers(above).map((cx, i) => triangle(cx, Y - 14.8, fillOf(above[i])))}
      {below.length > 0 && (
        <path
          d={`M${mid} ${Y + 4}V${Y + (below.length > 1 ? 10 : 15)}${
            below.length > 1
              ? `M${centers(below)[0]} ${Y + 10}H${centers(below).at(-1)}${centers(below)
                  .map((cx) => `M${cx} ${Y + 10}V${Y + 15}`)
                  .join('')}`
              : ''
          }`}
          fill="none"
          stroke={INK.text}
          strokeWidth="1.5"
          strokeDasharray="2.6 2.4"
        />
      )}
      {centers(below).map((cx, i) => triangle(cx, Y + 14.2, fillOf(below[i])))}
      <rect
        x={mid - 3.6}
        y={Y - 3.6}
        width="7.2"
        height="7.2"
        fill={INK.line}
        stroke={INK.page}
        strokeWidth="1"
      />
    </Svg>
  )
}

const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`

// The cell of a place. With a card, a click (or Enter) opens the card.
function Place({ index, open, setOpen, label, children }) {
  const toggle = setOpen ? () => setOpen(open === index ? null : index) : null
  return (
    <td
      width="1"
      title={label}
      {...(toggle
        ? {
            role: 'button',
            tabIndex: 0,
            'aria-label': label,
            'aria-expanded': open === index,
            bgcolor: open === index ? MARK : undefined,
            onClick: toggle,
            onKeyDown: (e) => {
              if (e.key !== 'Enter' && e.key !== ' ') return
              e.preventDefault()
              toggle()
            },
          }
        : {})}
    >
      {children}
    </td>
  )
}

export function RouteBar({ mission, tasks, now, passed = 0, fueled = null, card = null }) {
  const [open, setOpen] = useState(null)
  const mark = (taskId) => {
    if (fueled?.has(taskId)) return 'ok'
    const t = tasks.get(taskId)
    return Boolean(t?.expires) && Date.parse(t.expires) - now < URGENT_DAYS * DAY
  }
  const jumps = mission.steps.filter((s) => s.type === 'jump')
  const total = jumps.reduce((sum, step) => sum + (step.ly ?? 1), 0) || 1
  const place = (i, step, node) => (
    <Place key={`n${i}`} index={i} open={open} setOpen={card ? setOpen : null} label={step.toName}>
      {node}
    </Place>
  )
  const parts = jumps.flatMap((step, i) => {
    const segment = (
      <td key={`s${i}`} width={`${(((step.ly ?? 1) / total) * 100).toFixed(1)}%`}>
        {i < passed ? <hr noshade="noshade" color={INK.ok} /> : <hr />}
      </td>
    )
    if (step.kind === 'home') return [segment, place(i, step, <Home left />)]
    if (step.kind !== 'stop') return [segment, place(i, step, <Point />)]
    const runs = mission.stops.find((s) => s.systemId === step.to)?.runs ?? []
    return [
      segment,
      place(
        i,
        step,
        <Stop
          above={runs.filter((r) => r.gates === 0).map((r) => mark(r.taskId))}
          below={runs.filter((r) => r.gates > 0).map((r) => mark(r.taskId))}
        />,
      ),
    ]
  })
  const summary = `${plural(mission.jumps, 'jump', 'jumps')}, ${plural(mission.excursions, 'excursion', 'excursions')}, ${plural(mission.tasks.length, 'task', 'tasks')}`
  return (
    <>
      <table
        border="0"
        cellPadding="0"
        cellSpacing="0"
        width="100%"
        {...(card
          ? { role: 'group', 'aria-label': `Route: ${summary}` }
          : { role: 'img', 'aria-label': summary })}
      >
        <tbody>
          <tr>
            <td width="1">
              <Home right />
            </td>
            {parts}
          </tr>
        </tbody>
      </table>
      {card && open !== null && jumps[open] && (
        <Grid key={open} className="new" role="status">
          {card(open, jumps[open])}
        </Grid>
      )}
    </>
  )
}
