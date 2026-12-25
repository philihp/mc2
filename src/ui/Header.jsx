import { map } from 'ramda'
import { FlyMark, PlanMark, Refresh } from './icons.jsx'

// The two modes of the site. Each mode has its color.
const MODES = [
  { id: 'plan', href: '#/', label: 'Plan', Icon: PlanMark },
  { id: 'fly', href: '#/fly', label: 'Fly', Icon: FlyMark },
]

// The main switch: Plan or Fly. Fly shows the count of the held tasks.
export function ModeSwitch({ mode, heldCount }) {
  return (
    <nav className="modes" aria-label="Mode">
      {map(
        ({ id, href, label, Icon }) => (
          <a
            key={id}
            href={href}
            className={`mode mode-${id}${mode === id ? ' on' : ''}`}
            aria-current={mode === id ? 'page' : undefined}
          >
            <Icon />
            {label}
            {id === 'fly' && heldCount > 0 && <span className="mode-count">{heldCount}</span>}
          </a>
        ),
        MODES,
      )}
    </nav>
  )
}

export function Connections({ marks }) {
  return (
    <span className="conns" role="status" aria-label="Connections">
      {marks.map((m) => (
        <span key={m.key} className={`conn ${m.tone}`}>
          <span className="dot" aria-hidden="true" />
          {m.text}
        </span>
      ))}
    </span>
  )
}

export function Header({ mode, heldCount, marks, busy, onRefresh, settingsOpen, onSettings }) {
  return (
    <header className="bar">
      <span className="name">Mission Control</span>
      <ModeSwitch mode={mode} heldCount={heldCount} />
      <div className="bar-right">
        <Connections marks={marks} />
        <button
          type="button"
          className="outline icon"
          aria-label="Refresh"
          onClick={onRefresh}
          disabled={busy}
        >
          <Refresh />
        </button>
      </div>
      <div className="bar-links">
        <a href="/welcome/">how it works</a>
        <button
          type="button"
          className="link"
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect()
            onSettings({ x: r.left + r.width / 2, y: r.top + r.height / 2 })
          }}
          aria-expanded={settingsOpen}
        >
          settings
        </button>
      </div>
    </header>
  )
}
