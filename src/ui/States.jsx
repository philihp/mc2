import { useState } from 'react'
import { Refresh, Tri } from './icons.jsx'

const RC2 = 'https://rc2.goonfleet.com/'

const State = ({ title, children }) => (
  <section className="panel state">
    <h2>{title}</h2>
    {children}
  </section>
)

export const InstallHelp = ({ onRetry }) => (
  <State title="Install the extension">
    <ol>
      <li>Get the extension folder from the owner of this site.</li>
      <li>
        Open <code>chrome://extensions</code> and set Developer mode to on.
      </li>
      <li>Click Load unpacked and select the folder.</li>
    </ol>
    <div className="row">
      <button type="button" className="outline" onClick={onRetry}>
        Try again
      </button>
    </div>
  </State>
)

export const LoginHelp = ({ onRetry }) => (
  <State title="Log in to RC2">
    <div className="row">
      <a className="button primary" href={RC2} target="_blank" rel="noreferrer noopener">
        Open RC2 ↗
      </a>
      <button type="button" className="outline" onClick={onRetry}>
        Retry
      </button>
    </div>
  </State>
)

export const Rc2Error = ({ error, onRetry }) => (
  <State title="RC2 did not answer">
    <p className="error mono">{error}</p>
    <div className="row">
      <button type="button" className="outline" onClick={onRetry}>
        Retry
      </button>
    </div>
  </State>
)

export const NoTasks = ({ onRetry }) => (
  <State title="No open fuel tasks">
    <div className="row">
      <button type="button" className="outline" onClick={onRetry}>
        <Refresh /> Refresh
      </button>
    </div>
  </State>
)

export const Planning = ({ count }) => (
  <State title={count ? `Planning ${count} tasks` : 'Planning'}>
    <div className="busy" />
  </State>
)

const WHY = {
  'too large': 'too large for one mission',
  'no dock within 2 gates': 'no dock within 2 gates',
  'no jump route': 'no jump route',
  'more than one Deluge load': 'more than one Deluge load',
  'no system within 2 gates': 'no low or null security system within 2 gates',
}

// More than this many tasks with one cause fold into one row.
const FOLD = 4

function UnplannedRow({ u, tasks }) {
  const t = tasks.get(u.taskId)
  return (
    <li>
      <span className="unplanned-name">
        <Tri hollow />
        <strong>{t?.name ?? u.taskId}</strong>
      </span>
      <span className="muted small">{t ? `${t.type} · ${t.region}` : ''}</span>
      <span className="grow" />
      <span className="muted small">{WHY[u.reason] ?? u.reason}</span>
    </li>
  )
}

function Folded({ reason, list, tasks }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <li>
        <button type="button" className="link" aria-expanded={open} onClick={() => setOpen(!open)}>
          {list.length} tasks
        </button>
        <span className="grow" />
        <span className="muted small">{WHY[reason] ?? reason}</span>
      </li>
      {open && list.map((u) => <UnplannedRow key={u.taskId} u={u} tasks={tasks} />)}
    </>
  )
}

export function Unplanned({ unplanned, tasks }) {
  if (unplanned.length === 0) return null
  const reasons = [...new Set(unplanned.map((u) => u.reason))]
  return (
    <section className="panel unplanned">
      <h2>Not planned</h2>
      <ul>
        {reasons.map((reason) => {
          const list = unplanned.filter((u) => u.reason === reason)
          return list.length > FOLD ? (
            <Folded key={reason} reason={reason} list={list} tasks={tasks} />
          ) : (
            list.map((u) => <UnplannedRow key={u.taskId} u={u} tasks={tasks} />)
          )
        })}
      </ul>
    </section>
  )
}
