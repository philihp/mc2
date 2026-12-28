import { Gray, Green, Layout, Red } from './bits.jsx'
import { transitionName } from './transition.js'
import { useNarrow } from './useNarrow.js'

// The two panels. Active Mission is the page under them and has no link. A
// link of an open panel closes it. The link keeps its width when it opens,
// so that it does not move under the pointer.
export const PANELS = [
  { id: 'plan', href: '#/dispatch', label: 'Dispatch' },
  { id: 'settings', href: '#/settings', label: 'Settings' },
]

export function PanelLink({ id, mode, count }) {
  const { href, label } = PANELS.find((p) => p.id === id)
  const open = mode === id
  return (
    <nav aria-label={label}>
      [{' '}
      <a href={open ? '#/' : href} aria-current={open ? 'page' : undefined}>
        {label}
      </a>
      {count != null && ` (${count})`} ]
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

// The top bar: Dispatch on the left and Settings on the right; between them
// the extension, the Refresh button and the age of each source that Refresh
// reads. While a refresh reads RC2 or Edencom, a moving bar is in the place of
// the rule under the header. The demo has no mission list.
export function Header({ mode, demo, dispatchCount, marks, sync, onRefresh, showWelcome }) {
  const busy = sync != null
  const narrow = useNarrow()
  const dispatch = !demo && <PanelLink id="plan" mode={mode} count={dispatchCount} />
  const settings = <PanelLink id="settings" mode={mode} />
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
                <td nowrap="nowrap">{dispatch}</td>
                <td nowrap="nowrap" align="right">
                  {settings}
                </td>
              </tr>
              <tr>
                <td colSpan="2">{controls}</td>
              </tr>
            </>
          ) : (
            <tr>
              <td valign="middle" nowrap="nowrap">
                {dispatch}
              </td>
              <td valign="middle" align="right">
                {controls}
              </td>
              <td
                valign="middle"
                align="right"
                nowrap="nowrap"
                width="1%"
                style={{ paddingLeft: '1em' }}
              >
                {settings}
              </td>
            </tr>
          )}
        </tbody>
      </Layout>
      {/* The rule and the bar take the same place, so the page does not move. */}
      <div style={{ display: 'flex', alignItems: 'center', height: '1em', margin: '0.5em 0' }}>
        {busy ? <SyncBar sources={sync} /> : <hr style={{ flex: 1, margin: 0 }} />}
      </div>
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
      style={{ flex: 1, height: '1em', margin: 0 }}
    />
  )
}
