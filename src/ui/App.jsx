import { demoClaim } from '../demo/scenario.js'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { KINDS } from '../config.js'
import { edencomCharacters } from '../cyno/characters.js'
import {
  NO_EXTENSION,
  claimTasks,
  connectEdencom,
  disconnectEdencom,
  loadCharacterData,
  loadRc2,
} from '../rc2/client.js'
import { assignedTasks, heldBy } from '../rc2/held.js'
import { dockSystems, openTasks } from '../rc2/tasks.js'
import { Gray, Grid, Layout, Red } from './bits.jsx'
import { characterMark, connectionMarks } from './connections.js'
import { FlyPage } from './FlyPage.jsx'
import { Header } from './Header.jsx'
import { missionCounts } from './kinds.js'
import { KindTabs } from './KindTabs.jsx'
import { MissionCard } from './MissionCard.jsx'
import { MissionPage } from './MissionPage.jsx'
import { PlanMap } from './PlanMap.jsx'
import { SettingsPanel } from './SettingsPanel.jsx'
import {
  cynoCharacters,
  loadCharacters,
  loadPlans,
  loadSettings,
  loadSnapshot,
  plannerSettings,
  removeStored,
  savePlans,
  saveCharacters,
  saveSettings,
  saveSnapshot,
} from './settings.js'
import { InstallHelp, LoginHelp, NoTasks, Planning, Rc2Error, Unplanned } from './States.jsx'
import { routeKind, withTransition } from './transition.js'
import { useNarrow } from './useNarrow.js'

const DEMO = new URLSearchParams(globalThis.location?.search ?? '').has('demo')
const PLANNED_KINDS = KINDS.filter((k) => k.planned).map((k) => k.id)

// One worker for the page. Each request has an id, and only the latest answer
// for each kind counts.
const useWorker = () => {
  const ref = useRef(null)
  const pending = useRef(new Map())
  // Made at the first request: a child's effect can ask before this
  // component's effects run.
  const worker = useCallback(() => {
    if (ref.current) return ref.current
    const w = new Worker(new URL('./planWorker.js', import.meta.url), { type: 'module' })
    w.onmessage = ({ data }) => {
      const done = pending.current.get(data.id)
      pending.current.delete(data.id)
      done?.(data)
    }
    ref.current = w
    return w
  }, [])
  useEffect(
    () => () => {
      ref.current?.terminate()
      ref.current = null
    },
    [],
  )
  return useCallback(
    (message) => {
      const id = crypto.randomUUID()
      return new Promise((resolve) => {
        pending.current.set(id, resolve)
        worker().postMessage({ ...message, id })
      })
    },
    [worker],
  )
}

const useClock = (ms) => {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms)
    return () => clearInterval(t)
  }, [ms])
  return now
}

// The page is in the address: #/fly, or #/mission/<id> for an open mission.
// The browser's back button then goes back to the list.
const routeFromHash = () => {
  const hash = globalThis.location?.hash ?? ''
  if (hash === '#/fly') return { mode: 'fly', mission: null }
  const match = /^#\/mission\/([\w-]+)$/.exec(hash)
  return { mode: 'plan', mission: match ? match[1] : null }
}
// Each change of the address is a transition. A link can set the direction
// of the next one (the previous and the next mission).
const useRoute = () => {
  const [route, setRoute] = useState(routeFromHash)
  const shown = useRef(null)
  const hint = useRef(null)
  useEffect(() => {
    shown.current = routeFromHash()
    const onHash = () => {
      const from = shown.current
      const next = routeFromHash()
      const direction = hint.current
      hint.current = null
      // The same place: no transition.
      if (from.mode === next.mode && from.mission === next.mission) return
      shown.current = next
      withTransition(() => setRoute(next), routeKind(from, next, direction))
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])
  const go = useCallback((id) => {
    window.location.hash = id ? `/mission/${id}` : ''
  }, [])
  const setHint = useCallback((direction) => {
    hint.current = direction
  }, [])
  return [route, go, setHint]
}

export default function App() {
  const [settings, setSettings] = useState(loadSettings)
  const [showSettings, setShowSettings] = useState(false)
  const toggleSettings = () =>
    withTransition(() => setShowSettings((v) => !v), showSettings ? 'up' : 'down')
  const narrow = useNarrow()
  const [data, setData] = useState(() => (DEMO ? null : loadSnapshot()))
  const [conn, setConn] = useState({ status: 'loading' })
  const [lastAnswer, setLastAnswer] = useState(false)
  const [plans, setPlans] = useState(() => (DEMO ? {} : loadPlans()))
  const [characters, setCharacters] = useState(() => (DEMO ? null : loadCharacters()))
  // The tasks that the pilot of the demo claimed. The ref is for refresh.
  const [demoTasksHeld, setDemoTasksHeld] = useState([])
  const demoHeld = useRef([])
  const [charConn, setCharConn] = useState({ status: 'idle' })
  const [selected, setSelected] = useState(null)
  // A count of the selected mission that shows its part on the map.
  const [focus, setFocus] = useState(null)
  const [route, openMission, hintRoute] = useRoute()
  const openId = route.mission
  const runPlanner = useWorker()
  const clock = useClock(30000)
  const kind = settings.kind

  // The cyno characters, from the source that the pilot selected.
  const source = settings.characterSource
  const refreshCharacters = useCallback(async () => {
    if (DEMO || !source || source === 'none') return
    setCharConn({ status: 'loading' })
    const answer = await loadCharacterData(settings.extensionId)
    if (!answer.ok) {
      const status =
        answer.status === NO_EXTENSION ? 'idle' : answer.status === 401 ? 'login' : 'error'
      return setCharConn({ status, code: answer.status, error: answer.error })
    }
    const now = Date.now()
    const list = edencomCharacters(answer.data)
    const errors = []
    const pulls = list.map((c) => Date.parse(c.pulledAt)).filter(Number.isFinite)
    const next = {
      source,
      fetchedAt: now,
      pulledAt: pulls.length ? Math.min(...pulls) : null,
      list,
      errors,
    }
    saveCharacters(next)
    withTransition(() => {
      setCharacters(next)
      setCharConn({ status: 'ok' })
    })
  }, [settings.extensionId, source])

  useEffect(() => {
    Promise.resolve().then(refreshCharacters)
  }, [refreshCharacters])

  const refresh = useCallback(async () => {
    setConn({ status: 'loading' })
    if (DEMO) {
      setData((d) => ({
        ...(d ?? { demo: true, fetchedAt: Date.now(), tasks: [], docks: [] }),
        claimed: demoHeld.current.map((t) => t.id),
      }))
      return setConn({ status: 'ok' })
    }
    const answer = await loadRc2(settings.extensionId)
    if (answer.status !== NO_EXTENSION) setLastAnswer(true)
    if (!answer.ok) {
      const status =
        answer.status === NO_EXTENSION ? 'no-extension' : answer.status === 401 ? 'login' : 'error'
      return withTransition(() => setConn({ status, code: answer.status, error: answer.error }))
    }
    const now = Date.now()
    const snapshot = {
      fetchedAt: now,
      tasks: openTasks(now, answer.data.citadels, answer.data.metenoxes),
      docks: dockSystems(answer.data.citadels),
      assigned: assignedTasks(now, answer.data.citadels, answer.data.metenoxes, answer.data.active),
      warning: answer.data.metenoxError ? 'Magmatic Gas amounts are estimates' : null,
    }
    saveSnapshot(snapshot)
    withTransition(() => {
      setData(snapshot)
      setConn({ status: 'ok' })
    })
  }, [settings.extensionId])

  // Read RC2 when the page opens and when the extension ID changes. Until the
  // answer comes, the stored data shows with its age.
  useEffect(() => {
    Promise.resolve().then(refresh)
  }, [refresh])

  // Plan the selected kind first, then the other kinds that have rules.
  const cynos = useMemo(() => cynoCharacters(characters, settings), [characters, settings])
  const planKey = JSON.stringify([
    data?.fetchedAt,
    data?.demo,
    data?.claimed,
    plannerSettings(settings, ''),
    characters?.fetchedAt,
    cynos.map((c) => c.id),
    settings.cynoCount,
  ])
  useEffect(() => {
    if (!data) return undefined
    let live = true
    const order = [kind, ...PLANNED_KINDS.filter((k) => k !== kind)]
    order.reduce(
      (prev, k) =>
        prev.then(async () => {
          if (!live) return
          if (plans.key === planKey && plans[k] && !plans[k].error) return
          const answer = await runPlanner({
            demo: data.demo === true,
            claimed: data.claimed,
            tasks: data.tasks,
            dockSystems: data.docks,
            settings: plannerSettings(settings, k),
            characters: cynos,
            cynoCount: settings.cynoCount,
            now: data.fetchedAt,
          })
          if (!live) return
          const store = () =>
            setPlans((p) => {
              const next = { ...(p.key === planKey ? p : { key: planKey }), [k]: answer }
              if (!data.demo) savePlans(next)
              return next
            })
          // Only the kind on the screen changes the screen.
          if (k === kind) withTransition(store)
          else store()
        }),
      Promise.resolve(),
    )
    return () => {
      live = false
    }
    // planKey holds every input that changes the plan.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [planKey])

  const current = plans.key === planKey ? plans[kind] : undefined
  const tasks = useMemo(() => {
    const list = current?.tasks ?? data?.tasks ?? []
    return new Map(list.map((t) => [t.id, t]))
  }, [current, data])
  const docks = useMemo(
    () =>
      new Map((current?.dockSystems ?? data?.docks ?? []).map((d) => [d.systemId, d.structures])),
    [current, data],
  )
  const missions = current?.result?.missions ?? []
  const selectedId = missions.some((m) => m.id === selected) ? selected : (missions[0]?.id ?? null)
  const openIndex = missions.findIndex((m) => m.id === openId)

  const update = (next) => {
    setSettings(next)
    saveSettings(next)
  }

  const removeAll = () => {
    removeStored()
    withTransition(() => {
      setPlans({})
      setCharacters(null)
      setData(null)
      setSettings(loadSettings())
    })
    refresh()
  }

  // One click can ask two times (the row and its radio button).
  const asked = useRef(null)
  const select = (id) => {
    if (id === selectedId || id === asked.current) return
    asked.current = id
    withTransition(() => {
      setFocus(null)
      setSelected(id)
    })
  }

  const problem =
    conn.status === 'no-extension' ? (
      <InstallHelp onRetry={refresh} />
    ) : conn.status === 'login' ? (
      <LoginHelp onRetry={refresh} />
    ) : conn.status === 'error' ? (
      <Rc2Error error={conn.error} onRetry={refresh} />
    ) : null

  const held = DEMO ? null : heldBy(data?.assigned ?? [], settings.pilot)

  // A demo claim waits a moment, as the extension window does, and sends nothing.
  const claimDemo = async (ids) => {
    await new Promise((done) => setTimeout(done, 1200))
    const next = [...demoHeld.current, ...ids.map((id) => tasks.get(id)).filter(Boolean)]
    demoHeld.current = next
    setDemoTasksHeld(next)
    return demoClaim(ids)
  }

  const content = (() => {
    if (route.mode === 'fly')
      return (
        <FlyPage
          demo={DEMO}
          demoHeld={demoTasksHeld}
          data={data}
          settings={settings}
          runPlanner={runPlanner}
          characters={cynos}
          now={clock}
          side={problem}
          onPilot={(pilot) => withTransition(() => update({ ...settings, pilot }))}
          onEnd={() => {
            demoHeld.current = []
            setDemoTasksHeld([])
            window.location.hash = ''
            refresh()
          }}
        />
      )
    if (!data) return problem ?? <Planning />
    if (!data.demo && data.tasks.length === 0) return problem ?? <NoTasks onRetry={refresh} />
    if (current?.result && openIndex >= 0)
      return (
        <MissionPage
          key={missions[openIndex].id}
          missions={missions}
          index={openIndex}
          tasks={tasks}
          docks={docks}
          names={current.names}
          view={current.view}
          now={clock}
          side={problem}
          canClaim={DEMO || conn.status !== 'no-extension'}
          onClaim={(ids) => (DEMO ? claimDemo(ids) : claimTasks(settings.extensionId, ids))}
          onPlanAgain={() => {
            openMission(null)
            refresh()
          }}
          onHint={hintRoute}
        />
      )
    const { result, names, view } = current ?? {}
    // The mission list of the selected kind. The kinds stay while a kind plans.
    const list = !current ? (
      <Planning count={data.demo ? null : data.tasks.length} />
    ) : current.error ? (
      <Rc2Error error={`The planner stopped: ${current.error}`} onRetry={refresh} />
    ) : (
      <>
        <h2>
          {missions.length} {missions.length === 1 ? 'mission' : 'missions'}
        </h2>
        <p>
          {tasks.size} tasks · {result.unplanned.length} not planned
          {!result.provenOptimal && (
            <>
              <br />
              <small>
                <Gray>The search stopped at its limit.</Gray>
              </small>
            </>
          )}
          {data.warning && (
            <>
              <br />
              <small>
                <Red>{data.warning}</Red>
              </small>
            </>
          )}
        </p>
        {missions.length > 0 && (
          <Grid>
            {missions.map((m, i) => (
              <MissionCard
                key={m.id}
                mission={m}
                index={i}
                tasks={tasks}
                now={clock}
                selected={m.id === selectedId}
                onSelect={select}
              />
            ))}
          </Grid>
        )}
      </>
    )
    const main = (
      <>
        <KindTabs
          kind={kind}
          counts={missionCounts(plans, planKey)}
          onChange={(k) => withTransition(() => update({ ...settings, kind: k }))}
        />
        {list}
      </>
    )
    const side = (
      <>
        {problem}
        {result && view && (
          <PlanMap
            view={view}
            missions={missions}
            names={names}
            tasks={tasks}
            now={clock}
            home={result.home}
            unplanned={result.unplanned}
            selectedId={selectedId}
            focus={focus}
            onSelect={select}
            onFocus={setFocus}
          />
        )}
      </>
    )
    const rest = result && <Unplanned unplanned={result.unplanned} tasks={tasks} />
    // Narrow, beside EVE: the map comes first, in one column.
    return narrow ? (
      <>
        {side}
        {main}
        {rest}
      </>
    ) : (
      <Layout cellSpacing="8">
        <tbody>
          <tr>
            <td valign="top" width="40%">
              {main}
            </td>
            <td valign="top">
              {side}
              {rest}
            </td>
          </tr>
        </tbody>
      </Layout>
    )
  })()

  return (
    <>
      <Header
        mode={route.mode}
        heldCount={held?.length ?? null}
        marks={[
          ...connectionMarks({ conn, data, clock, demo: DEMO, lastAnswer }),
          characterMark({ source, charConn, characters, clock, demo: DEMO }),
        ].filter(Boolean)}
        busy={conn.status === 'loading'}
        onRefresh={() => {
          refresh()
          refreshCharacters()
        }}
        settingsOpen={showSettings}
        onSettings={toggleSettings}
      />

      {showSettings && (
        <SettingsPanel
          settings={settings}
          onChange={update}
          onClose={toggleSettings}
          onRemoveStored={removeAll}
          characters={DEMO ? null : characters}
          charConn={charConn}
          names={current?.names}
          onCharacters={{
            refresh: refreshCharacters,
            connectEdencom: async () => {
              const a = await connectEdencom(settings.extensionId)
              if (!a.ok && a.status !== 499)
                setCharConn({ status: 'error', code: a.status, error: a.error })
              else refreshCharacters()
            },
            disconnectEdencom: async () => {
              await disconnectEdencom(settings.extensionId)
              withTransition(() => {
                setCharacters(null)
                saveCharacters(null)
                setCharConn({ status: 'idle' })
              })
            },
          }}
        />
      )}

      {content}
    </>
  )
}
