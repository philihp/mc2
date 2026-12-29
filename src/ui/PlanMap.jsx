// The map of the Plan screen: all missions, or one mission. The worker sends
// the view (positions, gates, region labels); this file only draws it.
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { DAY, URGENT_DAYS } from '../config.js'
import { fitBox } from '../planner/view.js'
import { Grid } from './bits.jsx'
import { INK } from './ink.js'
import { countParts } from './MissionCard.jsx'
import { canTransition, transitionName } from './transition.js'

// Getters: INK changes with the system color scheme.
const C = {
  get gate() {
    return INK.gate
  },
  get dot() {
    return INK.dot
  },
  get region() {
    return INK.muted
  },
  get line() {
    return INK.line
  },
  get text() {
    return INK.text
  },
  get muted() {
    return INK.muted
  },
  get panel() {
    return INK.page
  },
  get urgent() {
    return INK.urgent
  },
  get cyno() {
    return INK.ok
  },
}

// The frame of the map moves from the old box to the new box.
const TWEEN_MS = 450
const useTween = (target) => {
  const [box, setBox] = useState(target)
  const shown = useRef(target)
  const key = `${target.x} ${target.y} ${target.w} ${target.h}`
  useEffect(() => {
    const from = shown.current
    if (['x', 'y', 'w', 'h'].every((f) => from[f] === target[f])) return undefined
    const ms = canTransition() ? TWEEN_MS : 0
    const start = performance.now()
    let frame = 0
    const tick = (time) => {
      const p = ms === 0 ? 1 : Math.min(1, (time - start) / ms)
      const ease = 1 - (1 - p) ** 3
      const at = (f) => from[f] + (target[f] - from[f]) * ease
      const next = { x: at('x'), y: at('y'), w: at('w'), h: at('h') }
      shown.current = next
      setBox(next)
      if (p < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
    // key holds the four numbers of the target.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return box
}

const isUrgent = (task, now) =>
  Boolean(task?.expires) && Date.parse(task.expires) - now < URGENT_DAYS * DAY

// k = view units for one CSS pixel, so that marks and text keep their size
// when the map gets narrower.
const useScale = (width) => {
  const ref = useRef(null)
  const [k, setK] = useState(1.5)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return undefined
    const update = () => setK(width / Math.max(el.clientWidth, 1))
    update()
    const observer = new ResizeObserver(update)
    observer.observe(el)
    return () => observer.disconnect()
  }, [width])
  return [ref, k]
}

// The systems between the first stop and the last stop of a mission.
const stopSpan = (mission) => {
  const first = mission.legs.findIndex((l) => l.kind === 'stop')
  const last = mission.legs.findLastIndex((l) => l.kind === 'stop')
  return first < 0 ? [] : mission.legs.slice(first, last + 1).map((l) => l.to)
}

const runsOf = (mission) => mission.stops.flatMap((s) => s.runs.map((r) => ({ ...r, stop: s })))

const poly = (points) => points.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join('')

function Base({ view, k }) {
  return (
    <g aria-hidden="true">
      <path
        d={view.edges
          .map(([a, b]) => `M${view.systems[a].join(' ')}L${view.systems[b].join(' ')}`)
          .join('')}
        stroke={C.gate}
        strokeWidth={k}
        fill="none"
      />
      {Object.entries(view.systems).map(([id, [x, y]]) => (
        <circle key={id} cx={x} cy={y} r={1.4 * k} fill={C.dot} />
      ))}
      {view.regions.map((r) => (
        <text
          key={r.name}
          x={r.x}
          y={r.y}
          textAnchor="middle"
          fill={C.region}
          fontSize={10.5 * k}
          fontWeight="700"
          letterSpacing={2 * k}
        >
          {r.name.toUpperCase()}
        </text>
      ))}
    </g>
  )
}

const Tri = ({ at: [x, y], k, urgent = false, hollow = false }) => (
  <path
    d={`M${x} ${y - 5.5 * k}L${x + 5 * k} ${y + 3.5 * k}H${x - 5 * k}Z`}
    fill={hollow ? 'none' : urgent ? C.urgent : C.text}
    stroke={hollow ? C.muted : C.panel}
    strokeWidth={(hollow ? 1.2 : 1) * k}
    strokeDasharray={hollow ? `${2 * k} ${1.6 * k}` : undefined}
    strokeLinejoin="round"
  />
)

const HomeMark = ({ at: [x, y], k }) => (
  <g>
    <circle cx={x} cy={y} r={6 * k} fill={C.panel} stroke={C.text} strokeWidth={1.5 * k} />
    <circle cx={x} cy={y} r={2.2 * k} fill={C.text} />
  </g>
)

const Diamond = ({ at: [x, y], k }) => (
  <path
    d={`M${x} ${y - 5 * k}L${x + 5 * k} ${y}L${x} ${y + 5 * k}L${x - 5 * k} ${y}Z`}
    fill={C.panel}
    stroke={C.line}
    strokeWidth={1.4 * k}
  />
)

const Square = ({ at: [x, y], k }) => (
  <rect
    x={x - 4 * k}
    y={y - 4 * k}
    width={8 * k}
    height={8 * k}
    fill={C.line}
    stroke={C.panel}
    strokeWidth={k}
  />
)

const Label = ({ at: [x, y], k, text, strong = false, dx = 10 }) => (
  <text
    x={x + dx * k}
    y={y + 4 * k}
    fill={strong ? C.text : C.muted}
    fontSize={(strong ? 11.5 : 10.5) * k}
    fontWeight={strong ? 700 : 400}
    stroke={C.panel}
    strokeWidth={3 * k}
    paintOrder="stroke"
  >
    {text}
  </text>
)

const Badge = ({ at: [x, y], k, n, on }) => {
  const w = (n > 9 ? 22 : 17) * k
  const h = 16 * k
  return (
    <g>
      <rect
        x={x - w / 2}
        y={y - 24 * k}
        width={w}
        height={h}
        rx={3 * k}
        fill={on ? C.line : C.panel}
        stroke={on ? C.line : C.line}
        strokeWidth={k}
      />
      <text
        x={x}
        y={y - 12.4 * k}
        textAnchor="middle"
        fill={on ? C.panel : C.text}
        fontSize={10.5 * k}
        fontWeight="700"
      >
        {n}
      </text>
    </g>
  )
}

// A task beside its dock moves aside, so that the square stays visible.
const taskPoint = (view, run, k) => {
  const target = run.path.at(-1)
  const [x, y] = view.systems[target] ?? [0, 0]
  return run.gates === 0 ? [x + 9 * k, y - 7 * k] : [x, y]
}

function Excursions({ view, mission, k, bright = false }) {
  return runsOf(mission)
    .filter((r) => r.gates > 0)
    .map((r) => (
      <path
        key={r.taskId}
        d={poly(r.path.map((id) => view.systems[id]).filter(Boolean))}
        fill="none"
        stroke={C.text}
        strokeWidth={(bright ? 1.6 : 1.1) * k}
        strokeDasharray={`${3 * k} ${2.6 * k}`}
        opacity={bright ? 1 : 0.8}
      />
    ))
}

function Tasks({ view, mission, tasks, now, k }) {
  return runsOf(mission).map((r) => (
    <Tri
      key={r.taskId}
      at={taskPoint(view, r, k)}
      k={k}
      urgent={isUrgent(tasks.get(r.taskId), now)}
    />
  ))
}

const Legend = ({ items }) => (
  <small>
    {items.map(([mark, label]) => (
      <span key={label}>
        <svg width="16" height="16" viewBox="-8 -8 16 16" aria-hidden="true">
          {mark}
        </svg>{' '}
        {label}
        {'   '}
      </span>
    ))}
  </small>
)

// The frame of a map: a table with a border, the drawing, then the legend.
const Frame = ({ children, legend, controls = null }) => (
  <section style={{ viewTransitionName: transitionName('part', 'map') }}>
    <Grid>
      <tbody>
        {controls && (
          <tr>
            <td>{controls}</td>
          </tr>
        )}
        <tr>
          <td>{children}</td>
        </tr>
        <tr>
          <td>
            <Legend items={legend} />
          </td>
        </tr>
      </tbody>
    </Grid>
  </section>
)

// The part of the selected mission that the map shows alone.
function FocusPick({ mission, focus, onFocus }) {
  const parts = countParts(mission).filter((c) => c.value > 0)
  return (
    <form role="radiogroup" aria-label="Part of the mission on the map">
      <small>
        Show:{' '}
        {[{ part: null, many: 'all' }, ...parts].map((c) => (
          <label key={c.part ?? 'all'}>
            <input
              type="radio"
              name="focus"
              checked={focus === c.part}
              onChange={() => onFocus(c.part)}
            />
            {c.many}{' '}
          </label>
        ))}
      </small>
    </form>
  )
}

// The cyno moves: the gates of each cyno character as a green dotted line,
// and a green star where it lights the cyno.
const CynoStar = ({ at: [x, y], k }) => (
  <path
    transform={`translate(${x + 8 * k} ${y - 8 * k}) scale(${0.62 * k}) translate(-8 -8)`}
    d="M8 1.5L10.2 5.8L14.5 8L10.2 10.2L8 14.5L5.8 10.2L1.5 8L5.8 5.8Z"
    fill={C.cyno}
    stroke={C.panel}
    strokeWidth={1.2}
  />
)

function Cynos({ view, mission, k, names = null }) {
  const at = (id) => view.systems[id]
  const cynos = (mission.cynos ?? []).filter(Boolean)
  return (
    <g>
      {cynos
        .filter((c) => c.gates > 0)
        .map((c, i) => {
          const points = c.path.map(at).filter(Boolean)
          return (
            <g key={`p${i}`}>
              <path
                d={poly(points)}
                stroke={C.cyno}
                strokeWidth={1.8 * k}
                strokeDasharray={`${0.1 * k} ${4 * k}`}
                strokeLinecap="round"
                fill="none"
              />
              {names && points[0] && <Label at={points[0]} k={k} text={`${c.name}`} dx={8} />}
            </g>
          )
        })}
      {cynos.map((c, i) => {
        const p = at(c.path.at(-1))
        return p ? <CynoStar key={`s${i}`} at={p} k={k} /> : null
      })}
    </g>
  )
}

const L = 1
// A function: the colors must be read at each render.
const legendMarks = () => ({
  home: <HomeMark at={[0, 0]} k={L} />,
  task: <Tri at={[0, 1]} k={L} />,
  urgent: <Tri at={[0, 1]} k={L} urgent />,
  unplanned: <Tri at={[0, 1]} k={L} hollow />,
  hauler: (
    <path d="M-7 0H7" stroke={C.text} strokeWidth="1.5" strokeDasharray="3 2.4" fill="none" />
  ),
  midpoint: <Diamond at={[0, 0]} k={L} />,
  stop: <Square at={[0, 0]} k={L} />,
  jump: <path d="M-7 4Q0 -6 7 4" stroke={C.line} strokeWidth="1.8" fill="none" />,
  cyno: (
    <path
      transform="scale(0.8) translate(-8 -8)"
      d="M8 1.5L10.2 5.8L14.5 8L10.2 10.2L8 14.5L5.8 10.2L1.5 8L5.8 5.8Z"
      fill={C.cyno}
    />
  ),
  cynoGates: (
    <path
      d="M-7 0H7"
      stroke={C.cyno}
      strokeWidth="2"
      strokeDasharray="0.1 3.5"
      strokeLinecap="round"
      fill="none"
    />
  ),
})

// All missions. The selected mission is bright and names its stops. A count
// that is on (focus) shows only that part of the selected mission.
export function PlanMap({
  view,
  missions,
  names,
  tasks,
  now,
  home,
  unplanned,
  selectedId,
  focus,
  onSelect,
  onFocus,
}) {
  const marks = legendMarks()
  const [ref, k] = useScale(view.width)
  const at = (id) => view.systems[id]
  const selected = missions.find((m) => m.id === selectedId)
  const dim = focus && selected ? 0.18 : 1
  const order = [...missions].sort((a, b) => (a.id === selectedId) - (b.id === selectedId))
  return (
    <Frame
      controls={selected && <FocusPick mission={selected} focus={focus} onFocus={onFocus} />}
      legend={[
        [marks.home, 'home'],
        [marks.task, 'task'],
        [marks.urgent, 'under 4 days'],
        [marks.unplanned, 'not planned'],
        [marks.hauler, 'hauler'],
      ]}
    >
      <svg
        ref={ref}
        width="100%"
        style={{ display: 'block' }}
        viewBox={`0 0 ${view.width} ${view.height}`}
        role="img"
        aria-label="Map"
      >
        <Base view={view} k={k} />
        <g opacity={dim}>
          {order.map((m) => {
            const pts = stopSpan(m).map(at).filter(Boolean)
            const on = m.id === selectedId
            return (
              <path
                key={m.id}
                cursor="pointer"
                d={poly(pts)}
                fill="none"
                stroke={C.line}
                strokeWidth={(on ? 11 : 9) * k}
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity={on ? 0.62 : 0.3}
                onClick={() => onSelect(m.id)}
              />
            )
          })}
          {missions.map((m) => (
            <Excursions key={m.id} view={view} mission={m} k={k} />
          ))}
          {missions.map((m) => (
            <Tasks key={m.id} view={view} mission={m} tasks={tasks} now={now} k={k} />
          ))}
          {unplanned.map((u) => {
            const p = at(tasks.get(u.taskId)?.systemId)
            return p ? <Tri key={u.taskId} at={p} k={k} hollow /> : null
          })}
        </g>
        {selected && !focus && (
          <g>
            {selected.stops.map((s) =>
              at(s.systemId) ? (
                <Label key={s.systemId} at={at(s.systemId)} k={k} text={s.systemName} strong />
              ) : null,
            )}
          </g>
        )}
        {selected && focus && (
          <Focus
            view={view}
            mission={selected}
            part={focus}
            k={k}
            tasks={tasks}
            now={now}
            names={names}
          />
        )}
        {at(home) && (
          <g>
            <HomeMark at={at(home)} k={k} />
            <Label at={at(home)} k={k} text={names[home] ?? home} strong />
          </g>
        )}
        <g opacity={dim}>
          {missions.map((m, i) => {
            const p = at(stopSpan(m)[0] ?? m.stops[0]?.systemId)
            return p ? (
              <g key={m.id} cursor="pointer" onClick={() => onSelect(m.id)}>
                <Badge at={p} k={k} n={i + 1} on={m.id === selectedId} />
              </g>
            ) : null
          })}
        </g>
      </svg>
    </Frame>
  )
}

// One part of the selected mission, bright on a dim map.
function Focus({ view, mission, part, k, tasks, now, names }) {
  const at = (id) => view.systems[id]
  if (part === 'cynos') return <Cynos view={view} mission={mission} k={k} names={names} />
  if (part === 'jumps')
    return (
      <g>
        {mission.legs.map((l, i) => {
          const a = at(l.from)
          const b = at(l.to)
          if (!a || !b) return null
          const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
          return (
            <g key={i}>
              <path d={poly([a, b])} stroke={C.line} strokeWidth={2.2 * k} fill="none" />
              {l.ly !== null && <Label at={mid} k={k} text={`${l.ly.toFixed(3)} LY`} dx={6} />}
            </g>
          )
        })}
        {mission.legs.map((l, i) =>
          at(l.to) && l.kind !== 'home' ? (
            l.kind === 'stop' ? (
              <Square key={i} at={at(l.to)} k={k} />
            ) : (
              <Diamond key={i} at={at(l.to)} k={k} />
            )
          ) : null,
        )}
      </g>
    )
  const runs = runsOf(mission).filter((r) => part === 'tasks' || r.gates > 0)
  return (
    <g>
      {part === 'excursions' && <Excursions view={view} mission={mission} k={k} bright />}
      {runs.map((r) => {
        const p = taskPoint(view, r, k)
        return (
          <g key={r.taskId}>
            {part === 'excursions' && (
              <circle
                cx={p[0]}
                cy={p[1]}
                r={10 * k}
                fill="none"
                stroke={C.text}
                strokeWidth={1.2 * k}
              />
            )}
            <Tri at={p} k={k} urgent={isUrgent(tasks.get(r.taskId), now)} />
            <Label at={p} k={k} text={names[r.path.at(-1)] ?? r.path.at(-1)} strong dx={12} />
          </g>
        )
      })}
    </g>
  )
}

// One mission: each jump as an arc with its light-years, the midpoints,
// stops and tasks. A place and its step highlight each other (hot).
// zoom: a list of system ids. The map then shows only the part around them
// (the "here" view of Fly).
export function MissionMap({
  view,
  mission,
  names,
  tasks,
  now,
  hot,
  onHot,
  zoom = null,
  controls = null,
}) {
  const marks = legendMarks()
  const at = (id) => view.systems[id]
  const near = (zoom ?? []).map(at).filter(Boolean)
  const R = 45
  const target =
    near.length > 0
      ? fitBox(
          near.flatMap(([x, y]) => [
            [x - R, y - R],
            [x + R, y + R],
          ]),
          view,
          0.05,
        )
      : fitBox(
          [
            ...mission.legs.flatMap((l) => [at(l.from), at(l.to)]),
            ...runsOf(mission).flatMap((r) => r.path.map(at)),
          ].filter(Boolean),
          view,
          // More margin than the overview: the names of the places need room.
          0.18,
        )
  const box = useTween(target)
  const [ref, k] = useScale(box.w)
  const arrow = useId().replace(/:/g, '')
  const home = mission.legs[0]?.from
  const arcs = mission.legs.map((l) => {
    const a = at(l.from)
    const b = at(l.to)
    if (!a || !b) return null
    const dx = b[0] - a[0]
    const dy = b[1] - a[1]
    const bow = 0.12
    const c = [(a[0] + b[0]) / 2 - dy * bow, (a[1] + b[1]) / 2 + dx * bow]
    const label = [(a[0] + b[0]) / 2 - dy * bow * 0.55, (a[1] + b[1]) / 2 + dx * bow * 0.55]
    return { l, d: `M${a.join(' ')}Q${c.join(' ')} ${b.join(' ')}`, label }
  })
  const places = [
    ...new Map(
      [{ id: home, kind: 'home' }, ...mission.legs.map((l) => ({ id: l.to, kind: l.kind }))]
        .filter((p) => at(p.id))
        .map((p) => [p.id, p]),
    ).values(),
  ]
  const hover = (id) => ({
    onMouseEnter: () => onHot(id),
    onMouseLeave: () => onHot(null),
    onClick: () => onHot(id),
  })
  return (
    <Frame
      controls={controls}
      legend={[
        [marks.home, 'home'],
        [marks.midpoint, 'midpoint'],
        [marks.stop, 'stop'],
        [marks.task, 'task'],
        [marks.urgent, 'under 4 days'],
        [marks.jump, 'jump'],
        [marks.hauler, 'hauler'],
        ...(mission.cynos
          ? [
              [marks.cyno, 'cyno'],
              [marks.cynoGates, 'cyno gates'],
            ]
          : []),
      ]}
    >
      <svg
        ref={ref}
        width="100%"
        style={{ display: 'block' }}
        viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`}
        role="img"
        aria-label="Map of the mission"
      >
        <defs>
          <marker
            id={arrow}
            viewBox="0 0 10 10"
            refX="9"
            refY="5"
            markerWidth="5"
            markerHeight="5"
            orient="auto"
          >
            <path d="M0 0L10 5L0 10Z" fill={C.line} />
          </marker>
        </defs>
        <Base view={view} k={k} />
        {arcs.map((arc, i) =>
          arc ? (
            <g key={i}>
              <path
                d={arc.d}
                fill="none"
                stroke={C.line}
                strokeWidth={1.8 * k}
                markerEnd={`url(#${arrow})`}
              />
              {arc.l.ly !== null && (
                <Label at={arc.label} k={k} text={`${arc.l.ly.toFixed(3)} LY`} dx={4} />
              )}
            </g>
          ) : null,
        )}
        <Excursions view={view} mission={mission} k={k} />
        <Cynos view={view} mission={mission} k={k} names={names} />
        {places.map((p) =>
          p.kind === 'home' ? (
            <HomeMark key={p.id} at={at(p.id)} k={k} />
          ) : p.kind === 'stop' ? (
            <Square key={p.id} at={at(p.id)} k={k} />
          ) : (
            <Diamond key={p.id} at={at(p.id)} k={k} />
          ),
        )}
        <Tasks view={view} mission={mission} tasks={tasks} now={now} k={k} />
        {runsOf(mission)
          .filter((r) => r.gates > 0)
          .map((r) => (
            <Label key={r.taskId} at={at(r.path.at(-1))} k={k} text={names[r.path.at(-1)]} strong />
          ))}
        {places.map((p) => (
          <Label
            key={p.id}
            at={at(p.id)}
            k={k}
            text={names[p.id] ?? p.id}
            strong={p.kind !== 'midpoint' || p.id === hot}
            dx={p.kind === 'stop' ? 18 : 10}
          />
        ))}
        {at(hot) && (
          <circle
            cx={at(hot)[0]}
            cy={at(hot)[1]}
            r={11 * k}
            fill="none"
            stroke={C.text}
            strokeWidth={1.5 * k}
          />
        )}
        {places.map((p) => (
          <circle
            key={p.id}
            cursor="pointer"
            cx={at(p.id)[0]}
            cy={at(p.id)[1]}
            r={12 * k}
            fill="transparent"
            {...hover(p.id)}
          />
        ))}
      </svg>
    </Frame>
  )
}
