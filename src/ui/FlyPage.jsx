// Fly: the steps to complete the tasks that the pilot holds, one at a time,
// in a narrow window beside EVE. The flight and its marks stay in
// localStorage until the pilot ends it.
import { useEffect, useMemo, useState } from 'react'
import {
  currentStep,
  flightSteps,
  fueledTasks,
  isDone,
  markDone,
  newFlight,
  position,
  progressText,
  replan,
  skipTask,
  tripShare,
  undo,
} from '../fly/flight.js'
import { heldBy, pilotChoices } from '../rc2/held.js'
import { duration, mainRegion, n } from './format.js'
import { Copy, Tri, Warn } from './icons.jsx'
import { KindMarks } from './KindTabs.jsx'
import { TimeLeft } from './MissionCard.jsx'
import { CynoLine } from './Cyno.jsx'
import { Cargo, Marker, dockLine, isUrgent } from './MissionPage.jsx'
import { MissionMap } from './PlanMap.jsx'
import { RouteBar } from './RouteBar.jsx'
import { clearFlight, loadFlight, plannerSettings, saveFlight } from './settings.js'
import { Planning } from './States.jsx'

const RC2_TASKS = 'https://rc2.goonfleet.com/tasks/active'

// EVE runs on UTC, so the times of the marks are UTC.
const clockTime = (ms) => new Date(ms).toISOString().slice(11, 16)

// The time of a mark. Only event handlers call it.
const stamp = () => Date.now()

const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`

function CopyText({ text, label }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(String(text))
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      setCopied(false)
    }
  }
  return (
    <button
      type="button"
      className={`outline icon copy${copied ? ' on' : ''}`}
      aria-label={label}
      title={copied ? 'copied' : label}
      onClick={copy}
    >
      <Copy />
    </button>
  )
}

const Check = () => (
  <svg className="marker" width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
    <circle cx="9" cy="9" r="6.5" fill="none" stroke="var(--ok)" strokeWidth="1.3" />
    <path d="M6 9.2 8 11.2 12 7" fill="none" stroke="var(--ok)" strokeWidth="1.5" />
  </svg>
)

// What is done, in order, with the time of each mark.
function Done({ entries }) {
  if (entries.length === 0) return null
  return (
    <ol className="fly-done">
      {entries.map((e, i) => (
        <li key={i} className={e.kind === 'trip' || e.kind === 'skip' ? 'nested' : ''}>
          <Check />
          <span className={e.kind === 'trip' ? 'task-name' : ''}>{e.label}</span>
          <span className="grow" />
          <span className="mono muted small">{clockTime(e.at)}</span>
        </li>
      ))}
    </ol>
  )
}

// Before the load: each cyno character goes to the system of its first cyno.
function CynosStep({ mission, names, onDone }) {
  const title = mission.kind === 'blops-covops' ? 'Covert ops in position' : 'Cynos in position'
  const byCharacter = new Map()
  ;(mission.cynos ?? []).filter(Boolean).forEach((c) => {
    if (!byCharacter.has(c.characterId)) byCharacter.set(c.characterId, c)
  })
  return (
    <div className="fly-now">
      <div className="muted small">cynos</div>
      <h2 className="fly-title">{title}</h2>
      {[...byCharacter.values()].map((c) => (
        <div key={c.characterId}>
          <CynoLine cyno={c} names={names} />
          <div className="muted small">first cyno in {names[c.path.at(-1)] ?? c.path.at(-1)}</div>
        </div>
      ))}
      <button type="button" className="primary wide" onClick={onDone}>
        {title}
      </button>
    </div>
  )
}

function LoadStep({ step, mission, tasks, names, onDone }) {
  return (
    <div className="fly-now">
      <div className="muted small">load</div>
      <div className="fly-place">
        <h2>{names[step.systemId] ?? step.systemId}</h2>
        <CopyText text={names[step.systemId] ?? step.systemId} label="Copy the system name" />
      </div>
      <Cargo mission={mission} tasks={tasks} />
      <button type="button" className="primary wide" onClick={onDone}>
        Loaded
      </button>
    </div>
  )
}

function JumpStep({ step, cyno, names, onDone }) {
  const dock = step.leg.cyno
  return (
    <div className="fly-now">
      <div className="muted small">
        jump {step.n} of {step.of}
      </div>
      <div className="fly-place">
        <h2>{step.leg.toName}</h2>
        <CopyText text={step.leg.toName} label="Copy the system name" />
        <span className="grow" />
        {step.leg.ly !== null && <span className="mono">{step.leg.ly.toFixed(3)} LY</span>}
      </div>
      <CynoLine cyno={cyno} names={names} />
      {dock && (
        <div className="fly-dock">
          <div>
            <strong>{dock.name}</strong>
            <div className="muted small">{dock.type}</div>
          </div>
          <span className="grow" />
          <CopyText text={dock.name} label="Copy the structure name" />
        </div>
      )}
      <button type="button" className="primary wide" onClick={onDone}>
        {dock ? 'Docked' : 'Jumped'}
      </button>
    </div>
  )
}

function TripStep({ step, task, names, now, delivered, onDone, onSkip }) {
  const { run } = step
  const blocks = tripShare(task.blocks, step.trip, step.trips)
  const gas = tripShare(task.gas, step.trip, step.trips)
  const urgent = isUrgent(task, now)
  const left = task.expires ? Date.parse(task.expires) - now : null
  const amount = `${n(blocks)} fuel blocks${gas > 0 ? ` · ${n(gas)} Magmatic Gas` : ''}`
  return (
    <div className="fly-now">
      <div className="muted small">
        trip {step.trip} of {step.trips} · {run.ship}
      </div>
      <div className="fly-dock">
        <div>
          <strong className="task-name">{task.name}</strong>
          <div className="muted small">{task.type}</div>
        </div>
        <span className="grow" />
        <CopyText text={task.name} label="Copy the structure name" />
      </div>
      {run.gates > 0 && (
        <div className="small">
          {run.path.map((id) => names[id] ?? id).join(' › ')}{' '}
          <span className="muted">{plural(run.gates, 'gate', 'gates')}</span>
        </div>
      )}
      <div className="fly-amount">
        <span className="mono strong">{amount}</span>
        <CopyText text={blocks} label="Copy the quantity" />
      </div>
      {task.estimate && <div className="muted small">estimate: RC2 notes have no amount</div>}
      {step.trips > 1 && (
        <div
          className="load-bar"
          role="img"
          aria-label={`${n(delivered)} of ${n(task.blocks)} blocks delivered`}
        >
          <span style={{ flex: `0 0 ${(delivered / Math.max(1, task.blocks)) * 100}%` }} />
        </div>
      )}
      <div className="small fly-row">
        {step.trips > 1 && (
          <span className="muted">
            {n(delivered)} of {n(task.blocks)} blocks delivered
          </span>
        )}
        <span className="grow" />
        {left !== null && (
          <span className={`left${urgent ? ' urgent' : ' muted'}`}>
            {urgent && <Warn />}out in {duration(left)}
          </span>
        )}
      </div>
      {task.doNotUse && (
        <div className="warn small">
          <Warn /> “do not use” is in the name. Do not dock there.
        </div>
      )}
      <button type="button" className="primary wide" onClick={onDone}>
        {step.trips > 1 ? `Trip ${step.trip} done` : 'Fueled'}
      </button>
      <button type="button" className="link small" onClick={onSkip}>
        skip this task
      </button>
    </div>
  )
}

// The steps that are not done yet, after the current one: each jump with the
// tasks at its stop.
// The card of one place of the route: the jump number, the cyno, the dock,
// the tasks at the dock and the excursions (canvas board FlyStopNarrow).
export function PlaceCard({ index, leg, mission, tasks, names, now, fueled }) {
  const stop = mission.stops.find((s) => s.systemId === leg.to)
  const runs = leg.kind === 'stop' ? (stop?.runs ?? []) : []
  const cyno = mission.cynos?.[index]
  const left = (task) => (task?.expires ? duration(Date.parse(task.expires) - now) : '')
  return (
    <>
      <div className="fly-place">
        <strong>{leg.toName}</strong>
        <span className="grow" />
        <span className="muted small">
          jump {index + 1} of {mission.legs.length}
        </span>
      </div>
      {cyno !== undefined && (
        <div className="card-row small">
          <span className="muted">cyno</span>
          <CynoLine cyno={cyno} names={names} path={false} />
        </div>
      )}
      {leg.cyno && (
        <div className="card-row small">
          <span className="muted">dock</span>
          <span>{dockLine(leg.cyno)}</span>
        </div>
      )}
      {runs.map((run) => {
        const task = tasks.get(run.taskId)
        return (
          <div key={run.taskId} className="card-row small">
            <span className="muted">{run.gates > 0 ? 'excursion' : 'fuel'}</span>
            <span>
              {run.gates > 0 && `${names[run.path.at(-1)] ?? run.path.at(-1)} » `}
              <strong>{task?.name ?? run.taskId}</strong>
              <div className="muted">
                {[
                  run.ship,
                  run.gates > 0 ? plural(run.gates, 'gate', 'gates') : null,
                  plural(run.trips, 'trip', 'trips'),
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </div>
            </span>
            <span
              className={
                fueled.has(run.taskId) ? 'ok-text' : isUrgent(task, now) ? 'warn' : 'muted'
              }
            >
              {fueled.has(run.taskId) ? 'fueled' : left(task)}
            </span>
          </div>
        )
      })}
      {leg.kind === 'midpoint' && <div className="muted small">no task</div>}
    </>
  )
}

function Next({ steps, tasks, now, cynos, names }) {
  return (
    <ol className="fly-next">
      {steps
        .filter((s) => s.kind === 'jump' || (s.kind === 'trip' && s.trip === 1))
        .map((s) =>
          s.kind === 'jump' ? (
            <li key={s.id} className="step">
              <Marker
                kind={s.leg.kind === 'stop' ? 'stop' : s.leg.kind === 'home' ? 'home' : 'mid'}
              />
              <div className="step-body">
                <div className="step-head">
                  <strong>{s.leg.toName}</strong>
                  <span className="grow" />
                  {s.leg.ly !== null && (
                    <span className="mono muted small">{s.leg.ly.toFixed(3)} LY</span>
                  )}
                </div>
                <div className="muted small">{dockLine(s.leg.cyno)}</div>
                <CynoLine cyno={cynos?.[s.n - 1]} names={names} path={false} />
              </div>
            </li>
          ) : (
            <li key={s.id} className="step nested">
              <Tri urgent={isUrgent(tasks[s.taskId], now)} />
              <div className="step-body">
                <div className="step-head">
                  <span className="task-name">{tasks[s.taskId]?.name ?? s.taskId}</span>
                </div>
                <div className="muted small">
                  {s.run.ship} · {plural(s.trips, 'trip', 'trips')}
                  {s.run.gates > 0 ? ` · ${plural(s.run.gates, 'gate', 'gates')}` : ''}
                </div>
              </div>
            </li>
          ),
        )}
    </ol>
  )
}

// The RC2 name the pilot flies as. It stays the same during a flight, because
// a new name would add that pilot's tasks to the flight.
function PilotPick({ choices, pilot, locked, onPick }) {
  return (
    <div className="pilot-pick">
      <label htmlFor="pilot">Flying as</label>
      <select
        id="pilot"
        value={pilot ?? ''}
        disabled={locked}
        onChange={(e) => onPick(e.target.value || null)}
      >
        {!pilot && <option value="">Select your name</option>}
        {choices.map((c) => (
          <option key={c.name} value={c.name}>
            {c.name} · {plural(c.count, 'task', 'tasks')}
          </option>
        ))}
      </select>
      {locked && <span className="muted small">End the flight to change the pilot.</span>}
    </div>
  )
}

function NoPilot({ pick, nobody }) {
  return (
    <section className="panel state">
      <h2>Which pilot are you?</h2>
      {nobody ? (
        <p className="muted">Nobody holds a citadel fuel task in RC2 now.</p>
      ) : (
        <>
          <p className="muted">Fly shows the citadel fuel tasks that this pilot holds.</p>
          {pick}
        </>
      )}
    </section>
  )
}

function Complete({ flight, held, onEnd }) {
  const all = [...(flight.prior ?? []), ...flight.log]
  const last = all.at(-1)?.at ?? flight.startedAt
  const ids = Object.keys(flight.tasks).map(Number)
  const fueled = new Set(flight.fueled)
  const heldIds = new Set(held.map((t) => t.id))
  const tasks = ids.map((id) => flight.tasks[id]).filter(Boolean)
  return (
    <section className="panel">
      <div className="panel-head">
        <h1>Flight complete</h1>
        <span className="grow" />
        <span className="muted">{duration(last - flight.startedAt)}</span>
      </div>
      <p className="muted">
        {mainRegion(tasks)} · {plural(fueled.size, 'task', 'tasks')} fueled
      </p>
      <div className="panel-head">
        <h2>Tasks</h2>
        <span className="grow" />
        <a href={RC2_TASKS} target="_blank" rel="noreferrer">
          RC2
        </a>
      </div>
      <ul className="fly-result">
        {tasks.map((t) => (
          <li key={t.id}>
            <Tri />
            <span className="task-name">{t.name}</span>
            <span className="grow" />
            <span className="muted small">
              {fueled.has(t.id) ? '' : 'skipped · '}
              {heldIds.has(t.id) ? 'open in RC2' : 'closed in RC2'}
            </span>
          </li>
        ))}
      </ul>
      <p className="muted small">Complete or release each task in RC2.</p>
      <button type="button" className="primary wide" onClick={onEnd}>
        Plan the next mission
      </button>
    </section>
  )
}

export function FlyPage({
  demo,
  data,
  settings,
  runPlanner,
  characters,
  now,
  side,
  onPilot,
  onEnd,
}) {
  const [flight, setFlightState] = useState(() => (demo ? null : loadFlight()))
  const [answer, setAnswer] = useState(null)
  const [mapMode, setMapMode] = useState('route')
  const [hot, setHot] = useState(null)

  const setFlight = (next) => {
    setFlightState(next)
    if (demo) return
    if (next) saveFlight(next)
    else clearFlight()
  }

  const pilot = settings.pilot ?? null
  const held = useMemo(
    () => (demo ? (answer?.tasks ?? []) : heldBy(data?.assigned ?? [], pilot)),
    [demo, answer, data, pilot],
  )
  const choices = pilotChoices(data?.assigned ?? [], pilot)
  const pick = demo ? null : (
    <PilotPick choices={choices} pilot={pilot} locked={Boolean(flight)} onPick={onPilot} />
  )

  const steps = useMemo(
    () => (flight ? flightSteps(flight.mission, { load: !flight.prior?.length }) : null),
    [flight],
  )
  const fueled = flight && steps ? fueledTasks(steps, flight) : []
  const skippedIds = flight
    ? [...(flight.prior ?? []), ...flight.log].filter((e) => e.kind === 'skip').map((e) => e.taskId)
    : []

  // Tasks claimed during the flight: plan the steps that are not done again.
  const added = flight ? held.filter((t) => !(t.id in flight.tasks) && !fueled.includes(t.id)) : []
  const remaining = flight
    ? [
        ...Object.values(flight.tasks).filter(
          (t) => !fueled.includes(t.id) && !skippedIds.includes(t.id),
        ),
        ...added,
      ]
    : held
  const start = flight && steps ? position(steps, flight) : null
  const planInput = flight
    ? added.length > 0
      ? { tasks: remaining, start }
      : null
    : { tasks: held, start: null }

  const key = JSON.stringify([
    planInput?.tasks.map((t) => [t.id, t.blocks, t.gas]),
    planInput?.start,
    data?.fetchedAt,
    plannerSettings(settings, settings.kind),
    (characters ?? []).map((c) => [c.id, c.systemId]),
  ])
  useEffect(() => {
    if (!planInput || (!demo && !data)) return undefined
    if (!demo && planInput.tasks.length === 0) return undefined
    let live = true
    runPlanner({
      fly: true,
      demo,
      tasks: planInput.tasks,
      dockSystems: data?.docks ?? [],
      settings: plannerSettings(settings, settings.kind),
      characters,
      now: data?.fetchedAt ?? now,
      start: planInput.start,
    }).then((a) => {
      if (!live) return
      if (flight && added.length > 0 && !a.error && a.result.missions[0]) {
        const mission = a.result.missions[0]
        const byId = Object.fromEntries(remaining.map((t) => [t.id, t]))
        const next = replan(flight, mission, byId, a.names, steps)
        setFlight({ ...next, view: a.view, notLoaded: added.map((t) => t.id) })
        return
      }
      setAnswer(a)
    })
    return () => {
      live = false
    }
    // key holds every input of the plan.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  if (!demo && !pilot)
    return (
      <div className="single">
        {side}
        <NoPilot pick={pick} nobody={choices.length === 0} />
      </div>
    )

  // Before the first mark the flight is the plan of the held tasks.
  const planned = answer?.result?.missions?.[0] ?? null
  const draft =
    !flight && planned
      ? newFlight({
          key: planned.id,
          mission: planned,
          tasks: Object.fromEntries(
            (answer.tasks ?? held)
              .filter((t) => planned.tasks.includes(t.id))
              .map((t) => [t.id, t]),
          ),
          names: answer.names,
          home: answer.result.home,
          at: now,
        })
      : null
  const shown = flight ?? (draft ? { ...draft, view: answer.view } : null)

  if (!shown) {
    if (!demo && held.length === 0)
      return (
        <div className="single">
          {side}
          <section className="panel state">
            <h2>{pilot} holds no citadel fuel tasks</h2>
            <p className="muted">
              Claim a mission in Plan, or claim tasks in RC2. Fly then shows the steps.
            </p>
            {pick}
          </section>
        </div>
      )
    if (answer?.error) return <div className="single">{`The planner stopped: ${answer.error}`}</div>
    return (
      <div className="single">
        {pick}
        <Planning count={held.length || null} />
      </div>
    )
  }

  const flightSteps_ = steps ?? flightSteps(shown.mission)
  const current = currentStep(flightSteps_, shown)
  const taskMap = new Map(Object.entries(shown.tasks).map(([id, t]) => [Number(id), t]))
  const allDone = [...(shown.prior ?? []), ...shown.log]
  const fueledNow = fueledTasks(flightSteps_, shown)

  const commit = (next) => setFlight({ ...next, view: shown.view })
  const done = () => commit(markDone(shown, current, stamp()))
  const skip = () => commit(skipTask(shown, current.taskId, stamp()))
  const back = () => {
    const next = undo(shown)
    if (next.log.length === 0 && (next.prior ?? []).length === 0) setFlight(null)
    else commit(next)
  }
  const end = () => {
    setFlight(null)
    onEnd()
  }

  const others = answer?.result
    ? [
        ...answer.result.missions.slice(flight ? 0 : 1).flatMap((m) => m.tasks),
        ...answer.result.unplanned.map((u) => u.taskId),
      ].filter((id) => !(id in shown.tasks))
    : []
  const heldById = new Map(held.map((t) => [t.id, t]))
  const reasons = new Map((answer?.result?.unplanned ?? []).map((u) => [u.taskId, u.reason]))

  const later = current ? flightSteps_.slice(flightSteps_.indexOf(current) + 1) : []
  const here = current?.systemId ?? position(flightSteps_, shown)
  const zoom =
    current?.kind === 'trip'
      ? current.run.path
      : current?.kind === 'jump'
        ? [current.leg.from, current.leg.to]
        : [here]
  const delivered =
    current?.kind === 'trip'
      ? Array.from({ length: current.trip - 1 }, (_, i) => i + 1).reduce(
          (sum, t) => sum + tripShare(taskMap.get(current.taskId)?.blocks ?? 0, t, current.trips),
          0,
        )
      : 0

  return (
    <div className="body fly">
      <div className="col-main">
        {pick}
        {!current ? (
          <Complete flight={{ ...shown, fueled: fueledNow }} held={held} onEnd={end} />
        ) : (
          <>
            <section className="panel fly-head">
              <div className="mission-title">
                <h1>{mainRegion([...taskMap.values()])}</h1>
                <span className="muted">{progressText(fueledNow.length, taskMap.size)}</span>
              </div>
              <RouteBar
                mission={shown.mission}
                tasks={taskMap}
                now={now}
                passed={flightSteps_.filter((s) => s.kind === 'jump' && isDone(shown, s)).length}
                fueled={new Set(fueledNow)}
                card={(index, leg) => (
                  <PlaceCard
                    index={index}
                    leg={leg}
                    mission={shown.mission}
                    tasks={taskMap}
                    names={shown.names}
                    now={now}
                    fueled={new Set(fueledNow)}
                  />
                )}
              />
              <div className="fly-row small">
                <KindMarks kind={shown.mission.kind} />
                <span className="grow" />
                <TimeLeft mission={shown.mission} now={now} prefix="next out in " />
              </div>
            </section>
            <section className="panel steps fly-steps">
              <Done entries={allDone} />
              <div className="fly-current">
                {current.kind === 'cynos' ? (
                  <CynosStep mission={shown.mission} names={shown.names} onDone={done} />
                ) : current.kind === 'load' ? (
                  <LoadStep
                    step={current}
                    mission={shown.mission}
                    tasks={taskMap}
                    names={shown.names}
                    onDone={done}
                  />
                ) : current.kind === 'jump' ? (
                  <JumpStep
                    step={current}
                    cyno={shown.mission.cynos?.[current.n - 1]}
                    names={shown.names}
                    onDone={done}
                  />
                ) : (
                  <TripStep
                    step={current}
                    task={taskMap.get(current.taskId)}
                    names={shown.names}
                    now={now}
                    delivered={delivered}
                    onDone={done}
                    onSkip={skip}
                  />
                )}
                {shown.notLoaded?.includes(current.taskId) && (
                  <div className="warn small">
                    <Warn /> Claimed after the load: this fuel is not in the freighter.
                  </div>
                )}
                {allDone.length > 0 && shown.log.length > 0 && (
                  <button type="button" className="link small" onClick={back}>
                    undo the last step
                  </button>
                )}
              </div>
              <Next
                steps={later}
                tasks={shown.tasks}
                now={now}
                cynos={shown.mission.cynos}
                names={shown.names}
              />
            </section>
            {others.length > 0 && (
              <section className="panel">
                <h2>Not in this flight</h2>
                <ul className="fly-result">
                  {others.map((id) => (
                    <li key={id}>
                      <Tri hollow />
                      <span className="task-name">{heldById.get(id)?.name ?? id}</span>
                      <span className="grow" />
                      <span className="muted small">{reasons.get(id) ?? 'next flight'}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {flight && (
              <button type="button" className="link small danger end-flight" onClick={end}>
                end the flight
              </button>
            )}
          </>
        )}
      </div>
      <div className="col-side sticky">
        {side}
        {shown.view && (
          <div className="fly-map">
            <div className="map-modes" role="group" aria-label="Map frame">
              {['route', 'here'].map((mode) => (
                <button
                  key={mode}
                  type="button"
                  className={mapMode === mode ? 'on' : ''}
                  aria-pressed={mapMode === mode}
                  onClick={() => setMapMode(mode)}
                >
                  {mode}
                </button>
              ))}
            </div>
            <MissionMap
              view={shown.view}
              mission={shown.mission}
              names={shown.names}
              tasks={taskMap}
              now={now}
              hot={hot ?? here}
              onHot={setHot}
              zoom={mapMode === 'here' && current ? zoom : null}
            />
          </div>
        )}
      </div>
    </div>
  )
}
