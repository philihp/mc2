import { KINDS } from '../config.js'
import { Refresh, ShipMark } from './icons.jsx'

// The mission kinds, each shown by the marks of its three ship types. A kind
// with no planner rules yet cannot be selected.
export function KindSwitch({ kind, onChange }) {
  return (
    <div className="kinds" role="group" aria-label="Mission kind">
      {KINDS.map((k) => (
        <button
          key={k.id}
          type="button"
          className={k.id === kind ? 'on' : ''}
          aria-pressed={k.id === kind}
          aria-label={k.name}
          title={k.name}
          disabled={!k.planned}
          onClick={() => onChange(k.id)}
        >
          {k.ships.map((ship, i) => (
            <ShipMark key={i} ship={ship} />
          ))}
        </button>
      ))}
    </div>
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

export function Header({
  mode,
  heldCount,
  kind,
  onKind,
  marks,
  busy,
  onRefresh,
  settingsOpen,
  onSettings,
}) {
  return (
    <header className="bar">
      <div className="bar-row">
        <div className="brand">
          <span className="name">Mission Control</span>
          <span className="tabs" aria-label="Mode">
            <span className="bracket">[</span>
            <a
              href="#/"
              className={`tab${mode === 'plan' ? ' on' : ' off'}`}
              aria-current={mode === 'plan' ? 'page' : undefined}
            >
              plan
            </a>
            <a
              href="#/fly"
              className={`tab${mode === 'fly' ? ' on' : ' off'}`}
              aria-current={mode === 'fly' ? 'page' : undefined}
            >
              fly
              {heldCount > 0 && <span className="tab-count">{heldCount}</span>}
            </a>
            <span className="bracket">]</span>
          </span>
        </div>
        <span className="grow" />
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
      <div className="bar-row">
        <KindSwitch kind={kind} onChange={onKind} />
        <span className="grow" />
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
      </div>
    </header>
  )
}
