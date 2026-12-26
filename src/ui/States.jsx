import { Gray, Red } from './bits.jsx'

const RC2 = 'https://rc2.goonfleet.com/'

const State = ({ title, children }) => (
  <section>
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
    <p>
      <button type="button" onClick={onRetry}>
        Try again
      </button>
    </p>
  </State>
)

export const LoginHelp = ({ onRetry }) => (
  <State title="Log in to RC2">
    <p>
      <a href={RC2} target="_blank" rel="noreferrer noopener">
        Open RC2
      </a>{' '}
      <button type="button" onClick={onRetry}>
        Retry
      </button>
    </p>
  </State>
)

export const Rc2Error = ({ error, onRetry }) => (
  <State title="RC2 did not answer">
    <p>
      <Red>
        <tt>{error}</tt>
      </Red>
    </p>
    <p>
      <button type="button" onClick={onRetry}>
        Retry
      </button>
    </p>
  </State>
)

export const NoTasks = ({ onRetry }) => (
  <State title="No open fuel tasks">
    <p>
      <button type="button" onClick={onRetry}>
        Refresh
      </button>
    </p>
  </State>
)

export const Planning = ({ count }) => (
  <State title={count ? `Planning ${count} tasks` : 'Planning'}>
    <p>
      <progress aria-label="Planning" />
    </p>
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
      <b>{t?.name ?? u.taskId}</b>{' '}
      <small>
        <Gray>{t ? `${t.type} · ${t.region} · ` : ''}</Gray>
        {WHY[u.reason] ?? u.reason}
      </small>
    </li>
  )
}

const Folded = ({ reason, list, tasks }) => (
  <li>
    <details>
      <summary>
        {list.length} tasks: {WHY[reason] ?? reason}
      </summary>
      <ul>
        {list.map((u) => (
          <UnplannedRow key={u.taskId} u={u} tasks={tasks} />
        ))}
      </ul>
    </details>
  </li>
)

export function Unplanned({ unplanned, tasks }) {
  if (unplanned.length === 0) return null
  const reasons = [...new Set(unplanned.map((u) => u.reason))]
  return (
    <section>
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
