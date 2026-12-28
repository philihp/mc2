import { map } from 'ramda'
import { Gray, Green, Layout, Red } from './bits.jsx'
import { transitionName } from './transition.js'
import { useNarrow } from './useNarrow.js'

// The three screens of the site.
export const MODES = [
  { id: 'plan', href: '#/', label: 'Dispatch' },
  { id: 'fly', href: '#/fly', label: 'Active Mission' },
  { id: 'settings', href: '#/settings', label: 'Settings' },
]

// The main switch. Active Mission shows the count of the held tasks. The demo
// has no mission list.
export function ModeSwitch({ mode, heldCount, demo }) {
  const modes = demo ? MODES.filter((m) => m.id !== 'plan') : MODES
  return (
    <nav aria-label="Mode">
      [{' '}
      {map(
        ({ id, href, label }) => (
          <span key={id}>
            {id !== modes[0].id && ' | '}
            {mode === id ? <b aria-current="page">{label}</b> : <a href={href}>{label}</a>}
            {id === 'fly' && heldCount > 0 && ` (${heldCount})`}
          </span>
        ),
        modes,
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

// The top bar: the mode switch on the left; on the right the extension, the
// Refresh button and the age of each source that Refresh reads. While a refresh reads RC2 or Edencom, a moving bar is in the
// place of the rule under the header.
export function Header({ mode, demo, heldCount, marks, sync, onRefresh, showWelcome }) {
  const busy = sync != null
  const narrow = useNarrow()
  const modes = <ModeSwitch mode={mode} heldCount={heldCount} demo={demo} />
  const controls = (
    <>
      <Connections marks={marks.filter((m) => m.key === 'extension')} />{' '}
      <button type="button" onClick={onRefresh} disabled={busy} aria-busy={busy}>
        {busy ? 'Refreshing' : 'Refresh'}
      </button>{' '}
      <Connections marks={marks.filter((m) => m.key !== 'extension')} />
      {showWelcome && (
        <>
          {' '}
          <a href="/welcome/">how it works</a>
        </>
      )}
    </>
  )
  return (
    <header style={{ viewTransitionName: transitionName('part', 'header') }}>
      <h1>Mission Control</h1>
      <Layout>
        <tbody>
          {narrow ? (
            <>
              <tr>
                <td>{modes}</td>
              </tr>
              <tr>
                <td>{controls}</td>
              </tr>
            </>
          ) : (
            <tr>
              <td valign="middle" nowrap="nowrap">
                {modes}
              </td>
              <td valign="middle" align="right">
                {controls}
              </td>
            </tr>
          )}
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
