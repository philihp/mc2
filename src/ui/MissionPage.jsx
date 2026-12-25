import { useState } from 'react'
import { DAY, FREIGHTER_HOLD, URGENT_DAYS, kindById } from '../config.js'
import { cargoLists, cargoText } from '../planner/cargo.js'
import { duration, mainRegion, n } from './format.js'
import { Chevron, Copy, Tri, Warn } from './icons.jsx'
import { Counts, TimeLeft } from './MissionCard.jsx'
import { MissionMap } from './PlanMap.jsx'
import { CynoLine } from './Cyno.jsx'
import { RouteBar } from './RouteBar.jsx'

export const isUrgent = (t, now) =>
  Boolean(t?.expires) && Date.parse(t.expires) - now < URGENT_DAYS * DAY

export const Marker = ({ kind }) => (
  <svg className="marker" width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
    {kind === 'home' ? (
      <>
        <circle cx="9" cy="9" r="6.5" fill="#1f2024" stroke="#f4f4f5" strokeWidth="1.6" />
        <circle cx="9" cy="9" r="2.4" fill="#f4f4f5" />
      </>
    ) : kind === 'stop' ? (
      <rect x="4.5" y="4.5" width="9" height="9" fill="var(--route)" />
    ) : (
      <path d="M9 2.5 15.5 9 9 15.5 2.5 9Z" fill="none" stroke="var(--route)" strokeWidth="1.6" />
    )}
  </svg>
)

export const dockLine = (structure) => (structure ? `${structure.name} · ${structure.type}` : null)

function TaskBox({ run, task, names, now, onClaimOne }) {
  const urgent = isUrgent(task, now)
  const left = task.expires ? Date.parse(task.expires) - now : null
  return (
    <div className="task">
      <div className="task-head">
        <Tri urgent={urgent} />
        <strong className="task-name">{task.name}</strong>
        <span className="grow" />
        {left !== null && (
          <span className={`left${urgent ? ' urgent' : ' muted'}`}>
            {urgent && <Warn />}
            {duration(left)}
          </span>
        )}
      </div>
      <div className="muted small">
        {task.type} · {run.ship} · {run.trips} {run.trips === 1 ? 'trip' : 'trips'}
      </div>
      {run.gates > 0 && (
        <div className="small">
          <span className="muted">
            {run.gates} {run.gates === 1 ? 'gate' : 'gates'}:{' '}
          </span>
          {run.path.map((id) => names[id] ?? id).join(' › ')}
        </div>
      )}
      <div className="mono">
        {n(task.blocks)} blocks{task.gas > 0 ? ` · ${n(task.gas)} gas` : ''}
      </div>
      {task.doNotUse && (
        <div className="warn small">
          <Warn /> “do not use” is in the name. Do not dock there.
        </div>
      )}
      {onClaimOne && (
        <div>
          <button type="button" className="link small" onClick={() => onClaimOne(run.taskId)}>
            claim only this task
          </button>
        </div>
      )}
    </div>
  )
}

function Steps({ mission, tasks, docks, names, now, hot, onHot, onClaimOne }) {
  const home = mission.legs[0]?.from
  const jumps = mission.steps.filter((s) => s.type === 'jump')
  return (
    <section className="panel steps">
      <h2>Steps</h2>
      <ol>
        <li
          className={`step${hot === home ? ' hot' : ''}`}
          onMouseEnter={() => onHot(home)}
          onMouseLeave={() => onHot(null)}
        >
          <Marker kind="home" />
          <div className="step-body">
            <div className="step-head">
              <strong>{names[home] ?? home}</strong>
            </div>
            <div className="muted small">{dockLine(docks.get(home)?.[0])}</div>
          </div>
        </li>
        {jumps.map((step, i) => {
          const stop =
            step.kind === 'stop' ? mission.stops.find((s) => s.systemId === step.to) : null
          return (
            <li
              key={i}
              className={`step ${step.kind}${hot === step.to ? ' hot' : ''}`}
              onMouseEnter={() => onHot(step.to)}
              onMouseLeave={() => onHot(null)}
            >
              <Marker
                kind={step.kind === 'midpoint' || step.kind === 'return' ? 'mid' : step.kind}
              />
              <div className="step-body">
                <div className="step-head">
                  <strong>{step.toName}</strong>
                  <span className="grow" />
                  {step.ly !== null && (
                    <span className="mono muted small">{step.ly.toFixed(3)} LY</span>
                  )}
                </div>
                <div className="muted small">{dockLine(step.cyno)}</div>
                <CynoLine cyno={mission.cynos?.[i]} names={names} />
                {stop?.runs.map((run) => (
                  <TaskBox
                    key={run.taskId}
                    run={run}
                    task={tasks.get(run.taskId)}
                    names={names}
                    now={now}
                    onClaimOne={onClaimOne}
                  />
                ))}
              </div>
            </li>
          )
        })}
      </ol>
    </section>
  )
}

function CopyButton({ list }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(cargoText(list))
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }
  return (
    <button type="button" className="outline small" onClick={copy}>
      <Copy />
      {copied ? 'copied' : 'copy'}
    </button>
  )
}

function CargoTable({ list, title, hold }) {
  return (
    <div className="cargo-list">
      {title && (
        <div className="panel-head">
          <h3>{title}</h3>
          <span className="grow" />
          <CopyButton list={list} />
        </div>
      )}
      <table>
        <thead>
          <tr>
            <th>item</th>
            <th className="num">quantity</th>
            <th className="num">m³</th>
          </tr>
        </thead>
        <tbody>
          {list.items.map((x) => (
            <tr key={x.item}>
              <td>{x.item}</td>
              <td className="num">{n(x.quantity)}</td>
              <td className="num">{n(x.m3)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td className="muted">of {n(hold)} m³</td>
            <td />
            <td className="num">
              <b>{n(list.m3)}</b>
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  )
}

export function Cargo({ mission, tasks }) {
  const kind = kindById(mission.kind)
  const deluge = kind?.freighters === 0
  const hold = deluge ? mission.capacity : FREIGHTER_HOLD
  const lists = cargoLists(mission, { hold, packed: kind?.packed !== false })
  const estimate = mission.tasks.some((id) => tasks.get(id)?.estimate)
  return (
    <section className="panel cargo">
      <div className="panel-head">
        <h2>Cargo</h2>
        {estimate && <span className="muted small">estimate</span>}
        <span className="grow" />
        {lists.length === 1 && !deluge && <CopyButton list={lists[0]} />}
      </div>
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

function Load({ mission, tasks, now }) {
  return (
    <div className="load">
      <div
        className="load-bar"
        role="img"
        aria-label={`${n(mission.m3)} of ${n(mission.capacity)} cubic metres`}
      >
        {mission.tasks.map((id) => {
          const t = tasks.get(id)
          return (
            <span
              key={id}
              className={isUrgent(t, now) ? 'urgent' : ''}
              style={{ flex: `0 0 ${((t?.m3 ?? 0) / mission.capacity) * 100}%` }}
            />
          )
        })}
      </div>
      <div className="load-text">
        <span>
          <span className="mono strong">{n(mission.m3)}</span> of {n(mission.capacity)} m³ ·{' '}
          {Math.round((mission.m3 / mission.capacity) * 100)}%
        </span>
        <span className="grow" />
        <span>{mission.haulerGates} hauler gates</span>
      </div>
    </div>
  )
}

const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`

// The claim of a mission. The extension opens its own window; this page only
// waits for the answer and shows the result for each task.
function Claim({ mission, tasks, claim, onRun, onPlanAgain, disabled }) {
  const nameOf = (id) => tasks.get(id)?.name ?? String(id)
  if (claim.status === 'waiting')
    return (
      <div className="claim-note">
        <Warn />
        Confirm the claim in the extension window.
      </div>
    )
  if (claim.status === 'done') {
    const claimed = claim.results.filter((r) => r.ok).length
    return (
      <div className="claim-result">
        <ul>
          {claim.results.map((r) => (
            <li key={r.id}>
              <Tri urgent={false} />
              <span className="task-name">{nameOf(r.id)}</span>
              <span className="grow" />
              {r.ok ? (
                <span className="ok-text">claimed</span>
              ) : (
                <span className="bad-text">not claimed · {r.error}</span>
              )}
            </li>
          ))}
        </ul>
        <div className="claim-buttons">
          <span className="muted small">{plural(claimed, 'task', 'tasks')} claimed</span>
          <span className="grow" />
          <button type="button" className="outline" onClick={onPlanAgain}>
            Plan again
          </button>
        </div>
      </div>
    )
  }
  return (
    <>
      {claim.status === 'failed' && (
        <div className="bad-text small">The claim did not go: {claim.error}</div>
      )}
      <button
        type="button"
        className="primary wide"
        disabled={disabled}
        onClick={() => onRun(mission.tasks)}
      >
        Claim {plural(mission.tasks.length, 'task', 'tasks')}
      </button>
    </>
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
  onBack,
  onGo,
}) {
  const mission = missions[index]
  const list = mission.tasks.map((id) => tasks.get(id)).filter(Boolean)
  const [hot, setHot] = useState(null)
  const [claim, setClaim] = useState({ status: 'idle' })
  const run = async (ids) => {
    setClaim({ status: 'waiting' })
    const answer = await onClaim(ids)
    if (answer.ok) return setClaim({ status: 'done', results: answer.data })
    // 499: the pilot closed the window or clicked Cancel.
    setClaim(answer.status === 499 ? { status: 'idle' } : { status: 'failed', error: answer.error })
  }
  return (
    <div className="body mission-body">
      <div className="col-main mission-page">
        <nav className="mission-nav">
          <button type="button" className="link" onClick={onBack}>
            <Chevron left />
            {missions.length} missions
          </button>
          <button
            type="button"
            className="outline icon"
            aria-label="Previous mission"
            disabled={index === 0}
            onClick={() => onGo(index - 1)}
          >
            <Chevron left />
          </button>
          <span className="muted">
            {index + 1} of {missions.length}
          </span>
          <button
            type="button"
            className="outline icon"
            aria-label="Next mission"
            disabled={index === missions.length - 1}
            onClick={() => onGo(index + 1)}
          >
            <Chevron />
          </button>
        </nav>
        <section className="panel summary-card">
          <div className="card-head">
            <span className="badge on big">{index + 1}</span>
            <h1 className="area">{mainRegion(list)}</h1>
            <span className="grow" />
            <TimeLeft mission={mission} now={now} prefix="first out in " />
          </div>
          <RouteBar mission={mission} tasks={tasks} now={now} />
          <Counts mission={mission} />
          <Load mission={mission} tasks={tasks} now={now} />
          <Claim
            mission={mission}
            tasks={tasks}
            claim={claim}
            onRun={run}
            onPlanAgain={onPlanAgain}
            disabled={!canClaim}
          />
        </section>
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
      </div>
      <div className="col-side sticky">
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
      </div>
    </div>
  )
}
