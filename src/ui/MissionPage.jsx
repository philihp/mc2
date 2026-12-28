import { useState } from 'react'
import { DAY, URGENT_DAYS, kindById, missionFreighterHold, packedHaulers } from '../config.js'
import { cargoLists, cargoText } from '../planner/cargo.js'
import { CopyButton, Gray, Green, Grid, Layout, Red } from './bits.jsx'
import { CynoLine } from './Cyno.jsx'
import { duration, mainRegion, n } from './format.js'
import { INK, MARK } from './ink.js'
import { Counts, TimeLeft } from './MissionCard.jsx'
import { MissionMap } from './PlanMap.jsx'
import { RouteBar } from './RouteBar.jsx'
import { transitionName, withTransition } from './transition.js'
import { useNarrow } from './useNarrow.js'

export const isUrgent = (t, now) =>
  Boolean(t?.expires) && Date.parse(t.expires) - now < URGENT_DAYS * DAY

// The mark of a place, the same as on the map.
export const Marker = ({ kind }) => (
  <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
    {kind === 'home' ? (
      <>
        <circle cx="9" cy="9" r="6.5" fill={INK.page} stroke={INK.text} strokeWidth="1.6" />
        <circle cx="9" cy="9" r="2.4" fill={INK.text} />
      </>
    ) : kind === 'stop' ? (
      <rect x="4.5" y="4.5" width="9" height="9" fill={INK.line} />
    ) : (
      <path d="M9 2.5 15.5 9 9 15.5 2.5 9Z" fill="none" stroke={INK.line} strokeWidth="1.6" />
    )}
  </svg>
)

export const dockLine = (structure) => (structure ? `${structure.name} · ${structure.type}` : null)

// The fuel time that a task has left: red when it is urgent.
export const FuelLeft = ({ task, now, prefix = '' }) => {
  if (!task?.expires) return null
  const text = `${prefix}${duration(Date.parse(task.expires) - now)}`
  return isUrgent(task, now) ? (
    <Red>
      <b>! {text}</b>
    </Red>
  ) : (
    <Gray>{text}</Gray>
  )
}

export const DoNotUse = () => (
  <div>
    <small>
      <Red>
        <b>!</b> “do not use” is in the name. Do not dock there.
      </Red>
    </small>
  </div>
)

function TaskBox({ run, task, names, now, onClaimOne }) {
  return (
    <li>
      <b>{task.name}</b> <FuelLeft task={task} now={now} />
      <br />
      <small>
        <Gray>
          {task.type} · {run.ship} · {run.trips} {run.trips === 1 ? 'trip' : 'trips'}
        </Gray>
      </small>
      {run.gates > 0 && (
        <>
          <br />
          <small>
            <Gray>
              {run.gates} {run.gates === 1 ? 'gate' : 'gates'}:{' '}
            </Gray>
            {run.path.map((id) => names[id] ?? id).join(' › ')}
          </small>
        </>
      )}
      <br />
      <tt>
        {n(task.blocks)} blocks{task.gas > 0 ? ` · ${n(task.gas)} gas` : ''}
      </tt>
      {task.doNotUse && <DoNotUse />}
      {onClaimOne && (
        <div>
          <button type="button" onClick={() => onClaimOne(run.taskId)}>
            claim only this task
          </button>
        </div>
      )}
    </li>
  )
}

// One row of the table of the steps: the mark, the place, the light-years.
const StepRow = ({ kind, name, ly, hot, onHot, id, children }) => (
  <tr
    bgcolor={hot ? MARK : undefined}
    onMouseEnter={onHot && (() => onHot(id))}
    onMouseLeave={onHot && (() => onHot(null))}
  >
    <td valign="top" align="center" width="1">
      <Marker kind={kind} />
    </td>
    <td valign="top">
      <b>{name}</b>
      {children}
    </td>
    <td valign="top" align="right" nowrap="nowrap" width="1">
      {ly != null && (
        <small>
          <tt>{ly.toFixed(3)} LY</tt>
        </small>
      )}
    </td>
  </tr>
)

const Dock = ({ structure }) =>
  structure ? (
    <div>
      <small>
        <Gray>{dockLine(structure)}</Gray>
      </small>
    </div>
  ) : null

function Steps({ mission, tasks, docks, names, now, hot, onHot, onClaimOne }) {
  const home = mission.legs[0]?.from
  const jumps = mission.steps.filter((s) => s.type === 'jump')
  return (
    <section>
      <h2>Steps</h2>
      <Grid>
        <tbody>
          <StepRow
            kind="home"
            name={names[home] ?? home}
            id={home}
            hot={hot === home}
            onHot={onHot}
          >
            <Dock structure={docks.get(home)?.[0]} />
          </StepRow>
          {jumps.map((step, i) => {
            const stop =
              step.kind === 'stop' ? mission.stops.find((s) => s.systemId === step.to) : null
            return (
              <StepRow
                key={i}
                kind={step.kind === 'midpoint' || step.kind === 'return' ? 'mid' : step.kind}
                name={step.toName}
                ly={step.ly}
                id={step.to}
                hot={hot === step.to}
                onHot={onHot}
              >
                <Dock structure={step.cyno} />
                <CynoLine cyno={mission.cynos?.[i]} names={names} />
                {stop && (
                  <ul>
                    {stop.runs.map((run) => (
                      <TaskBox
                        key={run.taskId}
                        run={run}
                        task={tasks.get(run.taskId)}
                        names={names}
                        now={now}
                        onClaimOne={onClaimOne}
                      />
                    ))}
                  </ul>
                )}
              </StepRow>
            )
          })}
        </tbody>
      </Grid>
    </section>
  )
}

function CargoTable({ list, title, hold }) {
  return (
    <>
      {title && (
        <h3>
          {title} <CopyButton text={() => cargoText(list)} label="Copy the cargo list" />
        </h3>
      )}
      <Grid>
        <thead>
          <tr>
            <th align="left">item</th>
            <th align="right">quantity</th>
            <th align="right">m³</th>
          </tr>
        </thead>
        <tbody>
          {list.items.map((x) => (
            <tr key={x.item}>
              <td>{x.item}</td>
              <td align="right">
                <tt>{n(x.quantity)}</tt>
              </td>
              <td align="right">
                <tt>{n(x.m3)}</tt>
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan="2">
              <Gray>of {n(hold)} m³</Gray>
            </td>
            <td align="right">
              <tt>
                <b>{n(list.m3)}</b>
              </tt>
            </td>
          </tr>
        </tfoot>
      </Grid>
    </>
  )
}

export function Cargo({ mission, tasks }) {
  const kind = kindById(mission.kind)
  const deluge = kind?.freighters === 0
  const hold = deluge ? mission.capacity : missionFreighterHold(mission)
  const lists = cargoLists(mission, { hold, packed: packedHaulers(kind) })
  const estimate = mission.tasks.some((id) => tasks.get(id)?.estimate)
  return (
    <section>
      <h2>
        Cargo{' '}
        {lists.length === 1 && !deluge && (
          <CopyButton text={() => cargoText(lists[0])} label="Copy the cargo list" />
        )}
      </h2>
      {estimate && (
        <p>
          <small>
            <Gray>estimate</Gray>
          </small>
        </p>
      )}
      {lists.map((list, i) => (
        <CargoTable
          key={i}
          list={list}
          title={deluge ? 'Deluge' : lists.length > 1 ? `Freighter ${i + 1}` : null}
          hold={hold}
        />
      ))}
    </section>
  )
}

function Load({ mission }) {
  return (
    <p>
      <meter
        min="0"
        max={mission.capacity}
        value={mission.m3}
        aria-label={`${n(mission.m3)} of ${n(mission.capacity)} cubic metres`}
      />{' '}
      <tt>{n(mission.m3)}</tt> of {n(mission.capacity)} m³ ·{' '}
      {Math.round((mission.m3 / mission.capacity) * 100)}% · {mission.haulerGates} hauler gates
    </p>
  )
}

const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`

// The claim of a mission. The extension opens its own window; this page only
// waits for the answer and shows the result for each task.
function Claim({ mission, tasks, claim, onRun, onPlanAgain, disabled }) {
  const nameOf = (id) => tasks.get(id)?.name ?? String(id)
  if (claim.status === 'waiting')
    return (
      <p>
        <progress aria-label="Waiting for the extension" /> Confirm the claim in the extension
        window.
      </p>
    )
  if (claim.status === 'done') {
    const claimed = claim.results.filter((r) => r.ok).length
    return (
      <>
        <ul>
          {claim.results.map((r) => (
            <li key={r.id}>
              {nameOf(r.id)}: {r.ok ? <Green>claimed</Green> : <Red>not claimed · {r.error}</Red>}
            </li>
          ))}
        </ul>
        <p>
          {plural(claimed, 'task', 'tasks')} claimed{' '}
          <button type="button" onClick={onPlanAgain}>
            Plan again
          </button>
          {claimed > 0 && (
            <>
              {' '}
              <a href="#/">Active Mission</a>
            </>
          )}
        </p>
      </>
    )
  }
  return (
    <p>
      {claim.status === 'failed' && (
        <>
          <Red>The claim did not go: {claim.error}</Red>
          <br />
        </>
      )}
      <button type="button" disabled={disabled} onClick={() => onRun(mission.tasks)}>
        Claim {plural(mission.tasks.length, 'task', 'tasks')}
      </button>
    </p>
  )
}

export function MissionPage({
  missions,
  index,
  tasks,
  docks,
  names,
  view,
  now,
  side,
  canClaim,
  onClaim,
  onPlanAgain,
  onHint,
}) {
  const mission = missions[index]
  const list = mission.tasks.map((id) => tasks.get(id)).filter(Boolean)
  const narrow = useNarrow()
  const [hot, setHot] = useState(null)
  const [claim, setClaimState] = useState({ status: 'idle' })
  const setClaim = (next) => withTransition(() => setClaimState(next))
  const run = async (ids) => {
    setClaim({ status: 'waiting' })
    const answer = await onClaim(ids)
    if (answer.ok) return setClaim({ status: 'done', results: answer.data })
    // 499: the pilot closed the window or clicked Cancel.
    setClaim(answer.status === 499 ? { status: 'idle' } : { status: 'failed', error: answer.error })
  }
  const link = (i, label, hint) =>
    missions[i] ? (
      <a href={`#/mission/${missions[i].id}`} onClick={() => onHint(hint)}>
        {label}
      </a>
    ) : (
      <Gray>{label}</Gray>
    )
  const summary = (
    <>
      <nav>
        <a href="#/dispatch">« {missions.length} missions</a> |{' '}
        {link(index - 1, 'previous', 'back')} | {index + 1} of {missions.length} |{' '}
        {link(index + 1, 'next', 'forward')}
      </nav>
      <div style={{ viewTransitionName: transitionName('mission', mission.id) }}>
        <h2>
          {index + 1}. {mainRegion(list)}
        </h2>
        <p>
          <TimeLeft mission={mission} now={now} prefix="first out in " />
        </p>
        <RouteBar mission={mission} tasks={tasks} now={now} />
        <p>
          <Counts mission={mission} />
        </p>
      </div>
      <Load mission={mission} />
      <Claim
        mission={mission}
        tasks={tasks}
        claim={claim}
        onRun={run}
        onPlanAgain={onPlanAgain}
        disabled={!canClaim}
      />
    </>
  )
  const steps = (
    <>
      <Steps
        mission={mission}
        tasks={tasks}
        docks={docks}
        names={names}
        now={now}
        hot={hot}
        onHot={setHot}
        onClaimOne={canClaim && claim.status !== 'waiting' ? (id) => run([id]) : null}
      />
      <Cargo mission={mission} tasks={tasks} />
    </>
  )
  const map = (
    <>
      {side}
      {view && (
        <MissionMap
          view={view}
          mission={mission}
          names={names}
          tasks={tasks}
          now={now}
          hot={hot}
          onHot={setHot}
        />
      )}
    </>
  )
  // Narrow, beside EVE: the summary, the map, then the steps.
  return narrow ? (
    <>
      {summary}
      {map}
      {steps}
    </>
  ) : (
    <Layout cellSpacing="8">
      <tbody>
        <tr>
          <td valign="top" width="40%">
            {summary}
            {steps}
          </td>
          <td valign="top">{map}</td>
        </tr>
      </tbody>
    </Layout>
  )
}
