// Fly: the steps to complete the tasks that the pilot holds, one at a time,
// in a narrow window beside EVE. The flight and its marks stay in
// localStorage until the pilot ends it.
import { useEffect, useMemo, useState } from 'react'
import { DEFAULT_KIND, kindById } from '../config.js'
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
import { CopyButton, Gray, Green, Grid, Layout, Red } from './bits.jsx'
import { CynoLine } from './Cyno.jsx'
import { duration, mainRegion, n } from './format.js'
import { MARK } from './ink.js'
import { KindMarks } from './KindTabs.jsx'
import { TimeLeft } from './MissionCard.jsx'
import { Cargo, DoNotUse, FuelLeft, Marker, dockLine, isUrgent } from './MissionPage.jsx'
import { MissionMap } from './PlanMap.jsx'
import { RouteBar } from './RouteBar.jsx'
import { clearFlight, loadFlight, plannerSettings, saveFlight } from './settings.js'
import { Planning } from './States.jsx'
import { transitionName, withTransition } from './transition.js'
import { useNarrow } from './useNarrow.js'

// Fly flies the fuel tasks that the pilot holds. With the shuttle selected in
// Dispatch, those tasks plan with the default kind.
const fuelKind = (kind) => (kindById(kind)?.shuttle ? DEFAULT_KIND : kind)

const RC2_TASKS = 'https://rc2.goonfleet.com/tasks/active'

// EVE runs on UTC, so the times of the marks are UTC.
const clockTime = (ms) => new Date(ms).toISOString().slice(11, 16)

// The time of a mark. Only event handlers call it.
const stamp = () => Date.now()

const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`

// What is done, in order, with the time of each mark.
function Done({ entries }) {
  if (entries.length === 0) return null
  return (
    <table border="0" cellPadding="2" cellSpacing="0" width="100%">
      <tbody>
        {entries.map((e, i) => (
          <tr key={i} className="new">
            <td width="1" valign="top">
              <Green>✓</Green>
            </td>
            <td>
              <Gray>
                <s>
                  {e.kind === 'trip' || e.kind === 'skip' ? '— ' : ''}
                  {e.label}
                </s>
              </Gray>
            </td>
            <td align="right" width="1">
              <small>
                <tt>{clockTime(e.at)}</tt>
              </small>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

// The step to do now: a table with a border and one cell.
const Now = ({ id, kicker, children, button, onDone, extra = null }) => (
  <Grid cellPadding="8" bgcolor={MARK} style={{ viewTransitionName: transitionName('step', id) }}>
    <tbody>
      <tr>
        <td>
          <small>{kicker}</small>
          {children}
          <p>
            <button type="button" onClick={onDone}>
              <big>
                <b>{button}</b>
              </big>
            </button>{' '}
            {extra}
          </p>
        </td>
      </tr>
    </tbody>
  </Grid>
)

const Place = ({ name }) => (
  <h2>
    {name} <CopyButton text={name} label="Copy the system name" />
  </h2>
)

// Before the load: each cyno character goes to the system of its first cyno.
function CynosStep({ step, mission, names, onDone }) {
  const title = mission.kind === 'blops-covops' ? 'Covert ops in position' : 'Cynos in position'
  const byCharacter = new Map()
  ;(mission.cynos ?? []).filter(Boolean).forEach((c) => {
    if (!byCharacter.has(c.characterId)) byCharacter.set(c.characterId, c)
  })
  return (
    <Now id={step.id} kicker="cynos" button={title} onDone={onDone}>
      <h2>{title}</h2>
      <ul>
        {[...byCharacter.values()].map((c) => (
          <li key={c.characterId}>
            <CynoLine cyno={c} names={names} />
            <small>
              <Gray>first cyno in {names[c.path.at(-1)] ?? c.path.at(-1)}</Gray>
            </small>
          </li>
        ))}
      </ul>
    </Now>
  )
}

function LoadStep({ step, mission, tasks, names, onDone }) {
  return (
    <Now id={step.id} kicker="load" button="Loaded" onDone={onDone}>
      <Place name={names[step.systemId] ?? step.systemId} />
      <Cargo mission={mission} tasks={tasks} />
    </Now>
  )
}

function JumpStep({ step, cyno, names, onDone }) {
  const dock = step.leg.cyno
  return (
    <Now
      id={step.id}
      kicker={`jump ${step.n} of ${step.of}`}
      button={dock ? 'Docked' : 'Jumped'}
      onDone={onDone}
    >
      <Place name={step.leg.toName} />
      {step.leg.ly !== null && (
        <p>
          <tt>{step.leg.ly.toFixed(3)} LY</tt>
        </p>
      )}
      <CynoLine cyno={cyno} names={names} />
      {dock && (
        <p>
          <b>{dock.name}</b> <CopyButton text={dock.name} label="Copy the structure name" />
          <br />
          <small>
            <Gray>{dock.type}</Gray>
          </small>
        </p>
      )}
    </Now>
  )
}

function TripStep({ step, task, names, now, delivered, onDone, onSkip }) {
  const { run } = step
  const blocks = tripShare(task.blocks, step.trip, step.trips)
  const gas = tripShare(task.gas, step.trip, step.trips)
  const amount = `${n(blocks)} fuel blocks${gas > 0 ? ` · ${n(gas)} Magmatic Gas` : ''}`
  return (
    <Now
      id={step.id}
      kicker={`trip ${step.trip} of ${step.trips} · ${run.ship}`}
      button={step.trips > 1 ? `Trip ${step.trip} done` : 'Fueled'}
      onDone={onDone}
      extra={
        <button type="button" onClick={onSkip}>
          skip this task
        </button>
      }
    >
      <h2>
        {task.name} <CopyButton text={task.name} label="Copy the structure name" />
      </h2>
      <p>
        <small>
          <Gray>{task.type}</Gray>
        </small>
        {run.gates > 0 && (
          <>
            <br />
            <small>
              {run.path.map((id) => names[id] ?? id).join(' › ')}{' '}
              <Gray>{plural(run.gates, 'gate', 'gates')}</Gray>
            </small>
          </>
        )}
      </p>
      <p>
        <tt>
          <b>{amount}</b>
        </tt>{' '}
        <CopyButton text={blocks} label="Copy the quantity" />
        {task.estimate && (
          <>
            <br />
            <small>
              <Gray>estimate: RC2 notes have no amount</Gray>
            </small>
          </>
        )}
      </p>
      {step.trips > 1 && (
        <p>
          <progress
            max={Math.max(1, task.blocks)}
            value={delivered}
            aria-label={`${n(delivered)} of ${n(task.blocks)} blocks delivered`}
          />{' '}
          <small>
            {n(delivered)} of {n(task.blocks)} blocks delivered
          </small>
        </p>
      )}
      <p>
        <FuelLeft task={task} now={now} prefix="out in " />
      </p>
      {task.doNotUse && <DoNotUse />}
    </Now>
  )
}

// The card of one place of the route: the jump number, the cyno, the dock,
// the tasks at the dock and the excursions. Rows of a table.
export function PlaceCard({ index, leg, mission, tasks, names, now, fueled }) {
  const stop = mission.stops.find((s) => s.systemId === leg.to)
  const runs = leg.kind === 'stop' ? (stop?.runs ?? []) : []
  const cyno = mission.cynos?.[index]
  return (
    <tbody>
      <tr>
        <th align="left" colSpan="2">
          {leg.toName}
        </th>
        <td align="right" nowrap="nowrap">
          <small>
            jump {index + 1} of {mission.legs.length}
          </small>
        </td>
      </tr>
      {cyno !== undefined && (
        <tr>
          <td>
            <small>cyno</small>
          </td>
          <td colSpan="2">
            <CynoLine cyno={cyno} names={names} path={false} />
          </td>
        </tr>
      )}
      {leg.cyno && (
        <tr>
          <td>
            <small>dock</small>
          </td>
          <td colSpan="2">
            <small>{dockLine(leg.cyno)}</small>
          </td>
        </tr>
      )}
      {runs.map((run) => {
        const task = tasks.get(run.taskId)
        return (
          <tr key={run.taskId}>
            <td valign="top">
              <small>{run.gates > 0 ? 'excursion' : 'fuel'}</small>
            </td>
            <td>
              <small>
                {run.gates > 0 && `${names[run.path.at(-1)] ?? run.path.at(-1)} » `}
                <b>{task?.name ?? run.taskId}</b>
                <br />
                <Gray>
                  {[
                    run.ship,
                    run.gates > 0 ? plural(run.gates, 'gate', 'gates') : null,
                    plural(run.trips, 'trip', 'trips'),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </Gray>
              </small>
            </td>
            <td align="right" valign="top" nowrap="nowrap">
              <small>
                {fueled.has(run.taskId) ? (
                  <Green>fueled</Green>
                ) : (
                  <FuelLeft task={task} now={now} />
                )}
              </small>
            </td>
          </tr>
        )
      })}
      {leg.kind === 'midpoint' && (
        <tr>
          <td colSpan="3">
            <small>
              <Gray>no task</Gray>
            </small>
          </td>
        </tr>
      )}
    </tbody>
  )
}

// The steps that are not done yet, after the current one: each jump with the
// tasks at its stop.
function Next({ steps, tasks, now, cynos, names }) {
  const rows = steps.filter((s) => s.kind === 'jump' || (s.kind === 'trip' && s.trip === 1))
  if (rows.length === 0) return null
  return (
    <Grid>
      <tbody>
        {rows.map((s) =>
          s.kind === 'jump' ? (
            <tr key={s.id} style={{ viewTransitionName: transitionName('step', s.id) }}>
              <td valign="top" align="center" width="1">
                <Marker
                  kind={s.leg.kind === 'stop' ? 'stop' : s.leg.kind === 'home' ? 'home' : 'mid'}
                />
              </td>
              <td>
                <b>{s.leg.toName}</b>
                {s.leg.cyno && (
                  <div>
                    <small>
                      <Gray>{dockLine(s.leg.cyno)}</Gray>
                    </small>
                  </div>
                )}
                <CynoLine cyno={cynos?.[s.n - 1]} names={names} path={false} />
              </td>
              <td valign="top" align="right" nowrap="nowrap" width="1">
                {s.leg.ly !== null && (
                  <small>
                    <tt>{s.leg.ly.toFixed(3)} LY</tt>
                  </small>
                )}
              </td>
            </tr>
          ) : (
            <tr key={s.id} style={{ viewTransitionName: transitionName('step', s.id) }}>
              <td />
              <td colSpan="2">
                {isUrgent(tasks[s.taskId], now) ? (
                  <Red>
                    <b>!</b> {tasks[s.taskId]?.name ?? s.taskId}
                  </Red>
                ) : (
                  (tasks[s.taskId]?.name ?? s.taskId)
                )}
                <br />
                <small>
                  <Gray>
                    {s.run.ship} · {plural(s.trips, 'trip', 'trips')}
                    {s.run.gates > 0 ? ` · ${plural(s.run.gates, 'gate', 'gates')}` : ''}
                  </Gray>
                </small>
              </td>
            </tr>
          ),
        )}
      </tbody>
    </Grid>
  )
}

// The RC2 name the pilot flies as. It stays the same during a flight, because
// a new name would add that pilot's tasks to the flight.
function PilotPick({ choices, pilot, locked, onPick }) {
  return (
    <p>
      <label htmlFor="pilot">Flying as</label>{' '}
      <select
        id="pilot"
        value={pilot ?? ''}
        disabled={locked}
        onChange={(e) => onPick(e.target.value || null)}
      >
        <option value="">{pilot ? 'Nobody' : 'Select your name'}</option>
        {choices.map((c) => (
          <option key={c.name} value={c.name}>
            {c.name} · {plural(c.count, 'task', 'tasks')}
          </option>
        ))}
      </select>
      {locked && (
        <>
          {' '}
          <small>
            <Gray>End the flight to change the pilot.</Gray>
          </small>
        </>
      )}
    </p>
  )
}

// No pilot selected: an empty mission, with the way to get one.
function NoPilot({ pick }) {
  return (
    <section>
      {pick}
      <h2>
        <Gray>No active mission</Gray>
      </h2>
      <p>
        <Gray>
          Open <a href="#/dispatch">Dispatch</a> and claim a mission.
        </Gray>
      </p>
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
    <section>
      <h2>Flight complete</h2>
      <p>
        {mainRegion(tasks)} · {plural(fueled.size, 'task', 'tasks')} fueled ·{' '}
        {duration(last - flight.startedAt)}
      </p>
      <h3>Tasks</h3>
      <Grid>
        <tbody>
          {tasks.map((t) => (
            <tr key={t.id}>
              <td>{t.name}</td>
              <td align="right">
                <small>
                  {fueled.has(t.id) ? '' : 'skipped · '}
                  {heldIds.has(t.id) ? 'open in RC2' : 'closed in RC2'}
                </small>
              </td>
            </tr>
          ))}
        </tbody>
      </Grid>
      <p>
        Complete or release each task in{' '}
        <a href={RC2_TASKS} target="_blank" rel="noreferrer">
          RC2
        </a>
        .
      </p>
      <p>
        <button type="button" onClick={onEnd}>
          Plan the next mission
        </button>
      </p>
    </section>
  )
}

export function FlyPage({
  demo,
  demoHeld,
  data,
  settings,
  runPlanner,
  characters,
  now,
  side,
  onPilot,
  onEnd,
}) {
  const narrow = useNarrow()
  const [flight, setFlightState] = useState(() => (demo ? null : loadFlight()))
  const [answer, setAnswerState] = useState(null)
  const setAnswer = (next) => withTransition(() => setAnswerState(next))
  const [mapMode, setMapMode] = useState('route')
  const [hot, setHot] = useState(null)

  const setFlight = (next) => {
    withTransition(() => setFlightState(next))
    if (demo) return
    if (next) saveFlight(next)
    else clearFlight()
  }

  const pilot = settings.pilot ?? null
  const held = useMemo(
    () => (demo ? demoHeld : heldBy(data?.assigned ?? [], pilot)),
    [demo, demoHeld, data, pilot],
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
    plannerSettings(settings, fuelKind(settings.kind)),
    (characters ?? []).map((c) => [c.id, c.systemId]),
    settings.cynoCount,
  ])
  useEffect(() => {
    if (!planInput || (!demo && !data)) return undefined
    if (planInput.tasks.length === 0) return undefined
    let live = true
    runPlanner({
      fly: true,
      demo,
      tasks: planInput.tasks,
      dockSystems: data?.docks ?? [],
      settings: plannerSettings(settings, fuelKind(settings.kind)),
      characters,
      cynoCount: settings.cynoCount,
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
      <>
        {side}
        <NoPilot pick={pick} />
      </>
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
    if (held.length === 0)
      return (
        <>
          {side}
          <section>
            <h2>{pilot} holds no citadel fuel tasks</h2>
            <p>Claim a mission in Dispatch, or claim tasks in RC2.</p>
            {pick}
          </section>
        </>
      )
    if (answer?.error)
      return (
        <p>
          <Red>The planner stopped: {answer.error}</Red>
        </p>
      )
    return (
      <>
        {pick}
        <Planning count={held.length || null} />
      </>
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

  const steps_ = (
    <>
      {pick}
      {!current ? (
        <Complete flight={{ ...shown, fueled: fueledNow }} held={held} onEnd={end} />
      ) : (
        <>
          <section>
            <h2>{mainRegion([...taskMap.values()])}</h2>
            <p>
              {progressText(fueledNow.length, taskMap.size)} ·{' '}
              <small>
                <KindMarks kind={shown.mission.kind} />
              </small>{' '}
              <TimeLeft mission={shown.mission} now={now} prefix="next out in " />
            </p>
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
          </section>
          <hr />
          <section>
            <Done entries={allDone} />
            {current.kind === 'cynos' ? (
              <CynosStep step={current} mission={shown.mission} names={shown.names} onDone={done} />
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
              <p>
                <small>
                  <Red>
                    <b>!</b> Claimed after the load: this fuel is not in the freighter.
                  </Red>
                </small>
              </p>
            )}
            {allDone.length > 0 && shown.log.length > 0 && (
              <p>
                <button type="button" onClick={back}>
                  undo the last step
                </button>
              </p>
            )}
            <Next
              steps={later}
              tasks={shown.tasks}
              now={now}
              cynos={shown.mission.cynos}
              names={shown.names}
            />
          </section>
          {others.length > 0 && (
            <section>
              <h3>Not in this flight</h3>
              <ul>
                {others.map((id) => (
                  <li key={id}>
                    {heldById.get(id)?.name ?? id}{' '}
                    <small>
                      <Gray>{reasons.get(id) ?? 'next flight'}</Gray>
                    </small>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {flight && (
            <p>
              <button type="button" onClick={end}>
                End the flight
              </button>
            </p>
          )}
        </>
      )}
    </>
  )
  const map = (
    <>
      {side}
      {shown.view && (
        <MissionMap
          view={shown.view}
          mission={shown.mission}
          names={shown.names}
          tasks={taskMap}
          now={now}
          hot={hot ?? here}
          onHot={setHot}
          zoom={mapMode === 'here' && current ? zoom : null}
          controls={
            <form role="radiogroup" aria-label="Map frame">
              <small>
                Map:{' '}
                {['route', 'here'].map((mode) => (
                  <label key={mode}>
                    <input
                      type="radio"
                      name="map-frame"
                      checked={mapMode === mode}
                      onChange={() => setMapMode(mode)}
                    />
                    {mode}{' '}
                  </label>
                ))}
              </small>
            </form>
          }
        />
      )}
    </>
  )
  // Narrow, beside EVE: the step first, the map after it.
  return narrow ? (
    <>
      {steps_}
      {map}
    </>
  ) : (
    <Layout cellSpacing="8">
      <tbody>
        <tr>
          <td valign="top" width="40%">
            {steps_}
          </td>
          <td valign="top">{map}</td>
        </tr>
      </tbody>
    </Layout>
  )
}
