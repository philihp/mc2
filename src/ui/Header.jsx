import { map } from 'ramda'
import { Gray, Green, Red } from './bits.jsx'
import { transitionName } from './transition.js'

// The two modes of the site.
const MODES = [
  { id: 'plan', href: '#/', label: 'Plan' },
  { id: 'fly', href: '#/fly', label: 'Fly' },
]

// The main switch: Plan or Fly. Fly shows the count of the held tasks.
export function ModeSwitch({ mode, heldCount }) {
  return (
    <nav aria-label="Mode">
      [{' '}
      {map(
        ({ id, href, label }) => (
          <span key={id}>
            {id !== MODES[0].id && ' | '}
            {mode === id ? <b aria-current="page">{label}</b> : <a href={href}>{label}</a>}
            {id === 'fly' && heldCount > 0 && ` (${heldCount})`}
          </span>
        ),
        MODES,
      )}{' '}
      ]
    </nav>
  )
}

const TONES = { ok: Green, bad: Red, old: Red, off: Gray }

export function Connections({ marks }) {
  return (
    <span role="status" aria-label="Connections">
      {marks.map((m, i) => {
        const Tone = TONES[m.tone] ?? Gray
        return (
          <span key={m.key}>
            {i > 0 && ' · '}
            <Tone>{m.text}</Tone>
          </span>
        )
      })}
    </span>
  )
}

export function Header({ mode, heldCount, marks, busy, onRefresh, settingsOpen, onSettings }) {
  return (
    <header style={{ viewTransitionName: transitionName('part', 'header') }}>
      <h1>Mission Control</h1>
      {mode && <ModeSwitch mode={mode} heldCount={heldCount} />}
      <p>
        <Connections marks={marks} />{' '}
        <button type="button" onClick={onRefresh} disabled={busy}>
          Refresh
        </button>{' '}
        <button type="button" onClick={onSettings} aria-expanded={settingsOpen}>
          {settingsOpen ? 'Close the settings' : 'Settings'}
        </button>{' '}
        <a href="/welcome/">how it works</a>
      </p>
      <hr />
    </header>
  )
}
