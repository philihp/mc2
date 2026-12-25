// The route bar of a mission: home, each jump as a segment whose length
// follows its light-years, the stops with their tasks above and their
// excursions below, then home again.
//
// In Fly the bar also shows the progress: the jumps already flown are dim
// (passed), a fueled task is green, and the pointer on a place (or a tap)
// opens a card about it (card).
import { useState } from 'react'
import { DAY, URGENT_DAYS } from '../config.js'

const C = {
  // The color of the mode: Plan or Fly.
  line: 'var(--route)',
  text: '#f4f4f5',
  panel: '#1f2024',
  urgent: '#e3b341',
  ok: '#3ecf7e',
}
const fillOf = (mark) => (mark === 'ok' ? C.ok : mark ? C.urgent : C.text)
const CELL = 14
const H = 41
const Y = 16

const triangle = (cx, top, fill, className) => (
  <path
    key={`${cx}-${top}`}
    className={className}
    d={`M${cx} ${top}L${cx + 4.9} ${top + 8.4}H${cx - 4.9}Z`}
    fill={fill}
    stroke={C.panel}
    strokeWidth="1"
    strokeLinejoin="round"
  />
)

const Home = ({ left, right }) => (
  <svg width={CELL} height={H} viewBox={`0 0 ${CELL} ${H}`} aria-hidden="true">
    <path
      className="r-line"
      d={`M${left ? 0 : 7} ${Y}H${right ? CELL : 7}`}
      stroke={C.line}
      strokeWidth="2"
    />
    <g className="r-node">
      <circle cx="7" cy={Y} r="4.8" fill={C.panel} stroke={C.text} strokeWidth="1.5" />
      <circle cx="7" cy={Y} r="1.7" fill={C.text} />
    </g>
  </svg>
)

const Point = () => (
  <svg width={CELL} height={H} viewBox={`0 0 ${CELL} ${H}`} aria-hidden="true">
    <path className="r-line" d={`M0 ${Y}H${CELL}`} stroke={C.line} strokeWidth="2" />
    <circle
      className="r-node"
      cx="7"
      cy={Y}
      r="2.5"
      fill={C.panel}
      stroke={C.line}
      strokeWidth="1.4"
    />
  </svg>
)

const Stop = ({ above, below }) => {
  const width = CELL * Math.max(1, above.length, below.length)
  const centers = (list) => list.map((_, i) => width / 2 + (i - (list.length - 1) / 2) * CELL)
  const mid = width / 2
  return (
    <svg width={width} height={H} viewBox={`0 0 ${width} ${H}`} aria-hidden="true">
      <path className="r-line" d={`M0 ${Y}H${width}`} stroke={C.line} strokeWidth="2" />
      {centers(above).map((cx, i) => triangle(cx, 1.2, fillOf(above[i]), 'r-top'))}
      {below.length > 0 && (
        <path
          className="r-dash"
          d={`M${mid} 20V${below.length > 1 ? 26 : 31}${
            below.length > 1
              ? `M${centers(below)[0]} 26H${centers(below).at(-1)}${centers(below)
                  .map((cx) => `M${cx} 26V31`)
                  .join('')}`
              : ''
          }`}
          fill="none"
          stroke={C.text}
          strokeWidth="1.5"
          strokeDasharray="2.6 2.4"
        />
      )}
      {centers(below).map((cx, i) => triangle(cx, 30.2, fillOf(below[i]), 'r-bot'))}
      <rect
        className="r-node"
        x={mid - 3.6}
        y="12.4"
        width="7.2"
        height="7.2"
        fill={C.line}
        stroke={C.panel}
        strokeWidth="1"
      />
    </svg>
  )
}

const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`

// A place of the bar that opens its card for the pointer, and for a tap.
function Place({ index, open, setOpen, label, children }) {
  return (
    <button
      type="button"
      className={`route-place${open === index ? ' on' : ''}`}
      aria-label={label}
      aria-expanded={open === index}
      onPointerEnter={(e) => e.pointerType === 'mouse' && setOpen(index)}
      onPointerLeave={(e) => e.pointerType === 'mouse' && setOpen(null)}
      onClick={() => setOpen(open === index ? null : index)}
      onBlur={() => setOpen(null)}
    >
      {children}
    </button>
  )
}

export function RouteBar({
  mission,
  tasks,
  now,
  focus = null,
  passed = 0,
  fueled = null,
  card = null,
}) {
  const [open, setOpen] = useState(null)
  const mark = (taskId) => {
    if (fueled?.has(taskId)) return 'ok'
    const t = tasks.get(taskId)
    return Boolean(t?.expires) && Date.parse(t.expires) - now < URGENT_DAYS * DAY
  }
  const jumps = mission.steps.filter((s) => s.type === 'jump')
  const wrap = (i, step, node) =>
    card ? (
      <Place key={`n${i}`} index={i} open={open} setOpen={setOpen} label={step.toName}>
        {node}
      </Place>
    ) : (
      node
    )
  const parts = jumps.flatMap((step, i) => {
    const seg = `route-seg${i < passed ? ' passed' : ''}`
    const segment = <span key={`s${i}`} className={seg} style={{ flex: `${step.ly ?? 1} 1 0px` }} />
    if (step.kind === 'home') return [segment, wrap(i, step, <Home key={`n${i}`} left />)]
    if (step.kind !== 'stop') return [segment, wrap(i, step, <Point key={`n${i}`} />)]
    const stopIndex = mission.stops.findIndex((s) => s.systemId === step.to)
    const runs = mission.stops[stopIndex]?.runs ?? []
    return [
      segment,
      wrap(
        i,
        step,
        <Stop
          key={`n${i}`}
          above={runs.filter((r) => r.gates === 0).map((r) => mark(r.taskId))}
          below={runs.filter((r) => r.gates > 0).map((r) => mark(r.taskId))}
        />,
      ),
    ]
  })
  const summary = `${plural(mission.jumps, 'jump', 'jumps')}, ${plural(mission.excursions, 'excursion', 'excursions')}, ${plural(mission.tasks.length, 'task', 'tasks')}`
  return (
    <div className="route-wrap">
      <div
        className={`route${focus ? ` focus-${focus}` : ''}`}
        {...(card
          ? { role: 'group', 'aria-label': `Route: ${summary}` }
          : { role: 'img', 'aria-label': summary })}
      >
        <Home right />
        {parts}
      </div>
      {card && open !== null && jumps[open] && (
        <div className="route-card" role="status">
          {card(open, jumps[open])}
        </div>
      )}
    </div>
  )
}
