import { useEffect, useState, useSyncExternalStore } from 'react'
import { DEFAULT_EXTENSION_ID } from '../ui/settings.js'
import { Gray, Layout } from '../ui/bits.jsx'
import { DONE, INK, MARK } from '../ui/ink.js'
import { useNarrow } from '../ui/useNarrow.js'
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

// The background of a part of the diagram: yellow while it works, green when
// it is done, none before.
const tone = (state) => (state === 'active' ? MARK : state === 'done' ? DONE : undefined)
const sign = (state) => (state === 'active' ? '[*]' : state === 'done' ? '[x]' : '[ ]')

const Box = ({ state, children, ...rest }) => (
  <table border="1" cellPadding="6" cellSpacing="0" width="100%" bgcolor={tone(state)} {...rest}>
    <tbody>
      <tr>
        <td>{children}</td>
      </tr>
    </tbody>
  </table>
)

const Wire = ({ state, up = false, label }) => (
  <center aria-hidden="true">
    <tt>
      {state === 'active' ? <b>{up ? '^' : 'v'}</b> : '|'}
      {label && <Gray> {label}</Gray>}
    </tt>
  </center>
)

const Source = ({ state, name, host, what }) => (
  <Box state={state}>
    <tt>{sign(state)}</tt> <b>{name}</b>
    <br />
    <tt>{host}</tt>
    <br />
    <small>{what}</small>
  </Box>
)

const GATES = [
  'M24 132 L62 104 L96 122 L138 96 L176 118 L222 92 L268 110',
  'M62 104 L78 62 L122 44 L168 58 L138 96',
  'M168 58 L214 36 L258 52 L222 92',
  'M96 122 L112 152 L164 148 L176 118',
  'M24 132 L40 158',
  'M258 52 L282 28',
]
const SYSTEMS = [
  [24, 132],
  [96, 122],
  [78, 62],
  [176, 118],
  [214, 36],
  [268, 110],
  [112, 152],
  [164, 148],
  [40, 158],
  [282, 28],
  [138, 96],
]
const STOPS = [
  [122, 44, 'line'],
  [258, 52, 'line'],
  [222, 92, 'urgent'],
]

const RouteMap = ({ route }) => (
  <svg
    width="100%"
    viewBox="0 0 300 170"
    role="img"
    aria-label="Map with a planned route from C-J6MT"
  >
    {GATES.map((d) => (
      <path key={d} d={d} fill="none" stroke={INK.gate} />
    ))}
    {SYSTEMS.map(([x, y]) => (
      <circle key={`${x} ${y}`} cx={x} cy={y} r="3" fill={INK.dot} />
    ))}
    {route && (
      <>
        <path
          className="draw"
          pathLength="1"
          d="M62 104 L122 44 L258 52 L222 92 L62 104"
          fill="none"
          stroke={INK.line}
          strokeWidth="2"
        />
        {STOPS.map(([x, y, ink]) => (
          <rect key={`${x} ${y}`} x={x - 5} y={y - 5} width="10" height="10" fill={INK[ink]} />
        ))}
      </>
    )}
    <circle cx="62" cy="104" r="5" fill={INK.page} stroke={INK.text} strokeWidth="1.5" />
    <text x="62" y="126" textAnchor="middle" fontSize="11" fill={INK.text}>
      C-J6MT
    </text>
  </svg>
)

const Diagram = ({ v }) => (
  <div>
    <Layout cellSpacing="4">
      <tbody>
        <tr>
          <td width="50%" valign="top">
            <Source state={v.rc2} name="RC2" host="rc2.goonfleet.com" what="fuel tasks" />
            <Wire state={v.rc2} label="direct" />
          </td>
          <td width="50%" valign="top">
            <Source
              state={v.edencom}
              name="Edencom Link"
              host="edencom.link"
              what="cyno characters (optional)"
            />
            <Wire state={v.edencom} label="direct" />
          </td>
        </tr>
      </tbody>
    </Layout>

    <table border="1" cellPadding="8" cellSpacing="0" width="100%">
      <caption>
        <b>YOUR BROWSER</b>
      </caption>
      <tbody>
        <tr>
          <td>
            <Box state={v.extension}>
              <tt>{sign(v.extension)}</tt> <b>Extension</b>
              <br />
              <small>
                the only connection to RC2 and Edencom Link
                <br />
                <Gray>the Edencom Link token stays here</Gray>
              </small>
            </Box>
            <Wire state={v.message} />
            <Box state={v.page}>
              <b>MISSION CONTROL</b> <small>the page · {v.planner}</small>
              <Layout cellSpacing="4">
                <tbody>
                  <tr>
                    <td width="45%" valign="top">
                      <RouteMap route={v.route} />
                    </td>
                    <td valign="top">
                      <table border="1" cellPadding="3" cellSpacing="0" width="100%">
                        <caption>
                          <tt>localStorage</tt>
                        </caption>
                        <tbody>
                          {v.store.map((row) => (
                            <tr key={row.key} bgcolor={tone(row.state)}>
                              <td>
                                <small>
                                  <tt>{row.key}</tt>
                                </small>
                              </td>
                              <td align="right" nowrap="nowrap">
                                <small>{row.value}</small>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </td>
                  </tr>
                </tbody>
              </Layout>
              <small>
                <tt>{sign(v.worker)}</tt> {v.workerText}
              </small>
            </Box>
          </td>
        </tr>
      </tbody>
    </table>

    <Wire state={v.host} up />
    <Box state={v.host}>
      <tt>mc2.edencom.link</tt> <small>static files · {v.hostNote}</small>
    </Box>
  </div>
)

const Steps = ({ v, playing, canPlay, onPick, onToggle }) => (
  <div>
    <table border="1" cellPadding="6" cellSpacing="0" width="100%">
      <tbody>
        {v.steps.map((s, i) => (
          <tr key={s.n} bgcolor={s.current ? MARK : undefined}>
            <td valign="top" align="center">
              <button type="button" aria-pressed={s.current} onClick={() => onPick(i)}>
                {s.n}
              </button>
            </td>
            <td>
              <b>{s.title}</b>
              <br />
              <small>{s.body}</small>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
    <p>
      <button type="button" onClick={onToggle} disabled={!canPlay}>
        {playing ? 'Pause' : 'Play'}
      </button>{' '}
      <span aria-live="polite">{v.count}</span>
    </p>
  </div>
)

const Welcome = () => {
  const reduced = useSyncExternalStore(subscribeReduced, readReduced, () => false)
  const narrow = useNarrow()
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
  const diagram = <Diagram v={v} />
  const steps = (
    <Steps
      v={v}
      playing={running}
      canPlay={!reduced}
      onPick={(i) => setState({ step: i, playing: false, picked: true })}
      onToggle={() => setState((s) => ({ ...s, playing: !s.playing }))}
    />
  )

  return (
    <>
      <header>
        <h1>Mission Control</h1>
        <nav aria-label="Page">
          [ <a href="#how">how it works</a> | <a href="#start">start</a> |{' '}
          <a href="https://edencom.link">edencom.link</a> ]
        </nav>
        <hr />
      </header>

      <section>
        <h2>Fuel missions, planned in your browser.</h2>
        <p>
          Mission Control reads the GSOL fuel tasks from RC2, and your cyno characters from Edencom
          Link if you connect it. Your browser does all the work. There is no server between you and
          your data.
        </p>
        <p>
          <a href="#start">Add the extension</a> | <a href="/">Open Mission Control</a> |{' '}
          <a href="/?demo">See the demo</a>
        </p>
      </section>
      <hr />

      <section id="how" aria-label="How it works">
        <h2>How it works</h2>
        {narrow ? (
          <>
            {diagram}
            <br />
            {steps}
          </>
        ) : (
          <Layout cellSpacing="8">
            <tbody>
              <tr>
                <td valign="top" width="58%">
                  {diagram}
                </td>
                <td valign="top">{steps}</td>
              </tr>
            </tbody>
          </Layout>
        )}
      </section>
      <hr />

      <section id="start" aria-label="Start">
        <h2>Start</h2>
        <ol>
          <li>
            <b>Add the extension</b>
            <br />
            Chrome only. The extension makes the connections to RC2 and Edencom Link. After you add
            it, mc2.edencom.link opens Plan and Fly in place of this page.
            <br />
            <a href={EXTENSION_URL}>Add the extension</a>
          </li>
          <li>
            <b>Plan a mission</b>
            <br />
            In Plan, select a mission and claim its tasks. In Fly, select the pilot that you fly as,
            and do the steps one at a time.
            <br />
            <a href="/">Open Mission Control</a>
          </li>
          <li>
            <b>Profit</b>
          </li>
        </ol>
      </section>
      <hr />

      <address>
        Mission Control is a part of <a href="https://edencom.link">EDENCOM Link</a>. For Goonswarm
        Federation jump freighter pilots.
      </address>
    </>
  )
}

export default Welcome
