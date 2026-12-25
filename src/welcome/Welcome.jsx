import { useEffect, useState, useSyncExternalStore } from 'react'
import { DEFAULT_EXTENSION_ID } from '../ui/settings.js'
import { LAST_STEP, STEP_MS, nextStep, view } from './view.js'

// The page where a pilot gets the extension. Replace it with the Chrome Web
// Store address when the extension is there.
const EXTENSION_URL =
  import.meta.env.VITE_EXTENSION_URL ??
  `https://chromewebstore.google.com/detail/${DEFAULT_EXTENSION_ID}`

const REDUCED = '(prefers-reduced-motion: reduce)'
const subscribeReduced = (onChange) => {
  const query = window.matchMedia(REDUCED)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}
const readReduced = () => window.matchMedia(REDUCED).matches

const Mark = ({ state }) => <span className="w-mark" data-state={state} aria-hidden="true" />

const Wire = ({ state, up = false, label, size = 'm' }) => (
  <div className="w-wire" aria-hidden="true">
    <div className="w-line" data-state={state} data-size={size}>
      <span className="w-dot" data-dir={up ? 'up' : 'down'} />
    </div>
    {label && <span className="w-wire-label">{label}</span>}
  </div>
)

const Source = ({ state, name, host, what }) => (
  <div className="w-node" data-state={state}>
    <div className="w-node-head">
      <Mark state={state} />
      <span className="w-node-name">{name}</span>
    </div>
    <div className="w-host">{host}</div>
    <div className="w-what">{what}</div>
  </div>
)

const RouteMap = ({ route }) => (
  <svg
    className="w-map"
    viewBox="0 0 300 170"
    role="img"
    aria-label="Map with a planned route from C-J6MT"
  >
    <g className="w-map-gates">
      <path d="M24 132 L62 104 L96 122 L138 96 L176 118 L222 92 L268 110" />
      <path d="M62 104 L78 62 L122 44 L168 58 L138 96" />
      <path d="M168 58 L214 36 L258 52 L222 92" />
      <path d="M96 122 L112 152 L164 148 L176 118" />
      <path d="M24 132 L40 158" />
      <path d="M258 52 L282 28" />
    </g>
    <g className="w-map-systems">
      <circle cx="24" cy="132" r="3" />
      <circle cx="96" cy="122" r="3" />
      <circle cx="78" cy="62" r="3" />
      <circle cx="176" cy="118" r="3" />
      <circle cx="214" cy="36" r="3" />
      <circle cx="268" cy="110" r="3" />
      <circle cx="112" cy="152" r="3" />
      <circle cx="164" cy="148" r="3" />
      <circle cx="40" cy="158" r="3" />
      <circle cx="282" cy="28" r="3" />
      <circle cx="138" cy="96" r="3" />
    </g>
    <path className="w-map-route" data-on={route} d="M62 104 L122 44 L258 52 L222 92 L62 104" />
    <g className="w-map-stops" data-on={route}>
      <rect x="117" y="39" width="10" height="10" />
      <rect x="253" y="47" width="10" height="10" />
      <rect className="urgent" x="217" y="87" width="10" height="10" />
    </g>
    <circle className="w-map-home" cx="62" cy="104" r="5" />
    <text className="w-map-name" x="62" y="126" textAnchor="middle">
      C-J6MT
    </text>
  </svg>
)

const Diagram = ({ v }) => (
  <div className="w-diagram">
    <div className="w-pair">
      <Source state={v.rc2} name="RC2" host="rc2.goonfleet.com" what="fuel tasks" />
      <Source
        state={v.edencom}
        name="Edencom Link"
        host="edencom.link"
        what="characters, clones, skills"
      />
    </div>
    <div className="w-pair" aria-hidden="true">
      <Wire state={v.rc2} label="direct" size="l" />
      <Wire state={v.edencom} label="direct" size="l" />
    </div>

    <div className="w-browser">
      <div className="w-browser-name">YOUR BROWSER</div>
      <div className="w-node w-extension" data-state={v.extension}>
        <span className="w-node-head">
          <Mark state={v.extension} />
          <span className="w-node-name">Extension</span>
        </span>
        <span className="w-what">the only connection to RC2 and Edencom Link</span>
        <span className="grow" />
        <span className="w-host">the Edencom Link token stays here</span>
      </div>
      <Wire state={v.message} size="s" />
      <div className="w-node w-page" data-state={v.page}>
        <div className="w-page-head">
          <span className="w-page-name">MISSION CONTROL</span>
          <span className="w-what">the page</span>
          <span className="grow" />
          <span className="w-what">{v.planner}</span>
        </div>
        <div className="w-page-body">
          <div className="w-page-map">
            <RouteMap route={v.route} />
          </div>
          <div className="w-store">
            <div className="w-host">localStorage</div>
            {v.store.map((row) => (
              <div className="w-store-row" data-state={row.state} key={row.key}>
                <span className="w-store-mark" aria-hidden="true" />
                <span className="w-store-key">{row.key}</span>
                <span className="grow" />
                <span className="w-store-value">{row.value}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="w-worker">
          <Mark state={v.worker} />
          <span>{v.workerText}</span>
        </div>
      </div>
    </div>

    <Wire state={v.host} up />
    <div className="w-site" data-state={v.host}>
      <span className="w-site-host">mc2.edencom.link</span>
      <span className="w-what">static files</span>
      <span className="w-site-note">{v.hostNote}</span>
    </div>
  </div>
)

const Steps = ({ v, playing, canPlay, onPick, onToggle }) => (
  <div className="w-steps">
    <h2>How it works</h2>
    {v.steps.map((s, i) => (
      <button
        type="button"
        className="w-step"
        key={s.n}
        aria-pressed={s.current}
        onClick={() => onPick(i)}
      >
        <span className="w-step-n">{s.n}</span>
        <span className="w-step-text">
          <span className="w-step-title">{s.title}</span>
          <span className="w-step-body">{s.body}</span>
        </span>
      </button>
    ))}
    <div className="w-controls">
      <button type="button" className="outline w-play" onClick={onToggle} disabled={!canPlay}>
        {playing ? 'Pause' : 'Play'}
      </button>
      <span className="w-count" aria-live="polite">
        {v.count}
      </span>
    </div>
  </div>
)

const Welcome = () => {
  const reduced = useSyncExternalStore(subscribeReduced, readReduced, () => false)
  const [{ step, playing, picked }, setState] = useState({
    step: 0,
    playing: true,
    picked: false,
  })
  const running = playing && !reduced

  useEffect(() => {
    if (!running) return undefined
    const timer = setInterval(() => setState((s) => ({ ...s, step: nextStep(s.step) })), STEP_MS)
    return () => clearInterval(timer)
  }, [running])

  // With reduced motion the page shows all connections until the pilot picks a step.
  const v = view(reduced && !picked ? LAST_STEP : step)

  return (
    <div className="welcome" data-running={running}>
      <header className="bar">
        <div className="brand">
          <span className="name">Mission Control</span>
        </div>
        <span className="grow" />
        <nav className="w-nav" aria-label="Page">
          <a href="#how">how it works</a>
          <a href="#start">start</a>
          <a href="https://edencom.link">edencom.link</a>
        </nav>
      </header>

      <section className="w-hero">
        <h1>Fuel missions, planned in your browser.</h1>
        <p>
          Mission Control reads the GSOL fuel tasks from RC2 and your characters from Edencom Link.
          Your browser does all the work. There is no server between you and your data.
        </p>
        <div className="w-actions">
          <a className="w-button solid" href="#start">
            Add the extension
          </a>
          <a className="w-button" href="/">
            Open Mission Control
          </a>
          <a className="w-quiet" href="/?demo">
            See the demo
          </a>
        </div>
      </section>

      <section id="how" className="w-how" aria-label="How it works">
        <Diagram v={v} />
        <Steps
          v={v}
          playing={running}
          canPlay={!reduced}
          onPick={(i) => setState({ step: i, playing: false, picked: true })}
          onToggle={() => setState((s) => ({ ...s, playing: !s.playing }))}
        />
      </section>

      <section id="start" className="w-start" aria-label="Start">
        <h2>Start</h2>
        <div className="w-cards">
          <div className="w-card">
            <span className="w-card-n">1</span>
            <span className="w-card-title">Add the extension</span>
            <span className="w-card-text">
              Chrome only. The extension makes the connections to RC2 and Edencom Link.
            </span>
            <span className="grow" />
            <a className="w-button solid" href={EXTENSION_URL}>
              Add the extension
            </a>
          </div>
          <div className="w-card">
            <span className="w-card-n">2</span>
            <span className="w-card-title">Add your characters</span>
            <span className="w-card-text">
              Add your jump freighter pilot and your cyno characters on edencom.link. Then, in
              Settings, select Edencom Link and connect it.
            </span>
          </div>
          <div className="w-card">
            <span className="w-card-n">3</span>
            <span className="w-card-title">Plan a mission</span>
            <span className="w-card-text">
              Select a mission, claim its tasks, and fly the steps.
            </span>
            <span className="grow" />
            <a className="w-button" href="/">
              Open Mission Control
            </a>
          </div>
        </div>
      </section>

      <footer className="w-foot">
        <span>
          Mission Control is a part of <a href="https://edencom.link">EDENCOM Link</a>.
        </span>
        <span className="grow" />
        <span>For Goonswarm Federation jump freighter pilots.</span>
      </footer>
    </div>
  )
}

export default Welcome
