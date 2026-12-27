import { map } from 'ramda'
import { Gray, Green, Layout, Red } from './bits.jsx'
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

// The top bar: the mode switch on the left, the connections and the controls
// on the right. While a refresh reads RC2 or Edencom, a moving bar is in the
// place of the rule under the header.
export function Header({ mode, heldCount, marks, sync, onRefresh, settingsOpen, onSettings }) {
  const busy = sync != null
  return (
    <header style={{ viewTransitionName: transitionName('part', 'header') }}>
      <h1>Mission Control</h1>
      <Layout>
        <tbody>
          <tr>
            {mode && (
              <td valign="middle" nowrap="nowrap">
                <ModeSwitch mode={mode} heldCount={heldCount} />
              </td>
            )}
            <td valign="middle" align={mode ? 'right' : 'left'}>
              <Connections marks={marks} />{' '}
              <button type="button" onClick={onRefresh} disabled={busy} aria-busy={busy}>
                {busy ? 'Refreshing' : 'Refresh'}
              </button>{' '}
              <button type="button" onClick={onSettings} aria-expanded={settingsOpen}>
                {settingsOpen ? 'Close the settings' : 'Settings'}
              </button>{' '}
              <a href="/welcome/">how it works</a>
            </td>
          </tr>
        </tbody>
      </Layout>
      {busy ? <SyncBar sources={sync} /> : <hr />}
    </header>
  )
}

// A bar with no end value: the browser moves it while the refresh runs.
export function SyncBar({ sources }) {
  const label = `Reading ${sources.join(' and ')}`
  return (
    <progress
      aria-label={label}
      title={label}
      className="new"
      style={{ display: 'block', width: '100%', margin: '0.5em 0' }}
    />
  )
}
