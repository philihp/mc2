import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { KINDS } from '../config.js'
import { edencomCharacters, esiCharacters } from '../cyno/characters.js'
import {
  NO_EXTENSION,
  addEveCharacter,
  claimTasks,
  connectEdencom,
  disconnectEdencom,
  loadCharacterData,
  loadRc2,
  removeEveCharacter,
} from '../rc2/client.js'
import { assignedTasks, heldBy } from '../rc2/held.js'
import { dockSystems, openTasks } from '../rc2/tasks.js'
import { characterMark, connectionMarks } from './connections.js'
import { FlyPage } from './FlyPage.jsx'
import { Header } from './Header.jsx'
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
const useRoute = () => {
  const [route, setRoute] = useState(routeFromHash)
  useEffect(() => {
    const onHash = () => setRoute(routeFromHash())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])
  const go = useCallback((id) => {
    window.location.hash = id ? `/mission/${id}` : ''
  }, [])
  return [route, go]
}

export default function App() {
  const [settings, setSettings] = useState(loadSettings)
  // null, or { origin: the centre of the settings button, closing }.
  const [settingsState, setSettingsState] = useState(null)
  const showSettings = settingsState !== null && !settingsState.closing
  const closeSettings = () => setSettingsState((v) => (v ? { ...v, closing: true } : v))
  const [data, setData] = useState(() => (DEMO ? null : loadSnapshot()))
  const [conn, setConn] = useState({ status: 'loading' })
  const [lastAnswer, setLastAnswer] = useState(false)
  const [plans, setPlans] = useState(() => (DEMO ? {} : loadPlans()))
  const [characters, setCharacters] = useState(() => (DEMO ? null : loadCharacters()))
  const [charConn, setCharConn] = useState({ status: 'idle' })
  const [selected, setSelected] = useState(null)
  // A count of the selected mission that shows its part on the map.
  const [focus, setFocus] = useState(null)
  const [route, openMission] = useRoute()
  const openId = route.mission
  const runPlanner = useWorker()
  const clock = useClock(30000)
  const kind = settings.kind

  // The cyno characters, from the source that the pilot selected.
  const source = settings.characterSource
  const refreshCharacters = useCallback(async () => {
    if (DEMO || !source || source === 'none') return
    setCharConn({ status: 'loading' })
    const answer = await loadCharacterData(settings.extensionId, source)
    if (!answer.ok) {
      const status =
        answer.status === NO_EXTENSION ? 'idle' : answer.status === 401 ? 'login' : 'error'
      return setCharConn({ status, code: answer.status, error: answer.error })
    }
    const now = Date.now()
    const list =
      source === 'edencom'
        ? edencomCharacters(answer.data)
        : esiCharacters(answer.data.filter((c) => !c.error))
    const errors =
      source === 'edencom'
        ? []
        : answer.data.filter((c) => c.error).map((c) => ({ name: c.name, error: c.error }))
    const pulls = list.map((c) => Date.parse(c.pulledAt)).filter(Number.isFinite)
    const next = {
      source,
      fetchedAt: now,
      pulledAt: pulls.length ? Math.min(...pulls) : null,
      list,
      errors,
    }
    saveCharacters(next)
    setCharacters(next)
    setCharConn({ status: 'ok' })
  }, [settings.extensionId, source])

  useEffect(() => {
    Promise.resolve().then(refreshCharacters)
  }, [refreshCharacters])

  const refresh = useCallback(async () => {
    setConn({ status: 'loading' })
    if (DEMO) {
      setData((d) => d ?? { demo: true, fetchedAt: Date.now(), tasks: [], docks: [] })
      return setConn({ status: 'ok' })
    }
    const answer = await loadRc2(settings.extensionId)
    if (answer.status !== NO_EXTENSION) setLastAnswer(true)
    if (!answer.ok) {
      const status =
        answer.status === NO_EXTENSION ? 'no-extension' : answer.status === 401 ? 'login' : 'error'
      return setConn({ status, code: answer.status, error: answer.error })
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
    setData(snapshot)
    setConn({ status: 'ok' })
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
    plannerSettings(settings, ''),
    characters?.fetchedAt,
    cynos.map((c) => c.id),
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
            tasks: data.tasks,
            dockSystems: data.docks,
            settings: plannerSettings(settings, k),
            characters: cynos,
            now: data.fetchedAt,
          })
          if (!live) return
          setPlans((p) => {
            const next = { ...(p.key === planKey ? p : { key: planKey }), [k]: answer }
            if (!data.demo) savePlans(next)
            return next
          })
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
    setPlans({})
    setCharacters(null)
    setData(null)
    setSettings(loadSettings())
    refresh()
  }

  const select = (id) => {
    if (id !== selectedId) setFocus(null)
    setSelected(id)
  }
  const focusPart = (missionId, part) => {
    setSelected(missionId)
    setFocus(part)
  }

  const problem =
    conn.status === 'no-extension' ? (
      <InstallHelp onRetry={refresh} />
    ) : conn.status === 'login' ? (
      <LoginHelp onRetry={refresh} />
    ) : conn.status === 'error' ? (
      <Rc2Error error={conn.error} onRetry={refresh} />
    ) : null

  const open = (id) => {
    setSelected(id)
    openMission(id)
  }

  const held = DEMO ? null : heldBy(data?.assigned ?? [], settings.rc2Names)

  const content = (() => {
    if (route.mode === 'fly')
      return (
        <FlyPage
          demo={DEMO}
          data={data}
          settings={settings}
          runPlanner={runPlanner}
          characters={cynos}
          now={clock}
          side={problem}
          onNames={(rc2Names) => update({ ...settings, rc2Names })}
          onEnd={() => {
            window.location.hash = ''
            refresh()
          }}
        />
      )
    if (!data) return <div className="single">{problem ?? <Planning />}</div>
    if (!data.demo && data.tasks.length === 0)
      return <div className="single">{problem ?? <NoTasks onRetry={refresh} />}</div>
    if (!current)
      return (
        <div className="single">{<Planning count={data.demo ? null : data.tasks.length} />}</div>
      )
    if (current.error)
      return (
        <div className="single">
          <Rc2Error error={`The planner stopped: ${current.error}`} onRetry={refresh} />
        </div>
      )
    const { result, names, view } = current
    if (openIndex >= 0)
      return (
        <MissionPage
          key={missions[openIndex].id}
          missions={missions}
          index={openIndex}
          tasks={tasks}
          docks={docks}
          names={names}
          view={view}
          now={clock}
          side={problem}
          canClaim={!DEMO && conn.status !== 'no-extension'}
          onClaim={(ids) => claimTasks(settings.extensionId, ids)}
          onPlanAgain={() => {
            openMission(null)
            refresh()
          }}
          onBack={() => openMission(null)}
          onGo={(i) => open(missions[i].id)}
        />
      )
    return (
      <div className="body">
        <div className="col-main">
          <div className="list-head">
            <h1>
              {missions.length} {missions.length === 1 ? 'mission' : 'missions'}
            </h1>
            <span className="muted">
              {tasks.size} tasks · {result.unplanned.length} not planned
            </span>
          </div>
          {!result.provenOptimal && (
            <p className="muted small note">The search stopped at its limit.</p>
          )}
          {data.warning && <p className="warn small note">{data.warning}</p>}
          <div className="cards">
            {missions.map((m, i) => (
              <MissionCard
                key={m.id}
                mission={m}
                index={i}
                tasks={tasks}
                now={clock}
                selected={m.id === selectedId}
                focus={focus}
                onSelect={select}
                onFocus={focusPart}
                onOpen={open}
              />
            ))}
          </div>
        </div>
        <div className="col-side">
          {problem}
          {view && (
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
            />
          )}
          <Unplanned unplanned={result.unplanned} tasks={tasks} />
        </div>
      </div>
    )
  })()

  return (
    <div className="app">
      <Header
        mode={route.mode}
        heldCount={held?.length ?? null}
        kind={kind}
        onKind={(k) => update({ ...settings, kind: k })}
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
        onSettings={(origin) =>
          settingsState && !settingsState.closing
            ? closeSettings()
            : setSettingsState({ origin, closing: false })
        }
      />

      {settingsState && (
        <SettingsPanel
          origin={settingsState.origin}
          closing={settingsState.closing}
          onClosed={() => setSettingsState(null)}
          settings={settings}
          onChange={update}
          onClose={closeSettings}
          onRemoveStored={removeAll}
          characters={DEMO ? null : characters}
          charConn={charConn}
          names={current?.names}
          onCharacters={{
            refresh: refreshCharacters,
            addEve: async () => {
              const a = await addEveCharacter(settings.extensionId)
              if (!a.ok && a.status !== 499)
                setCharConn({ status: 'error', code: a.status, error: a.error })
              refreshCharacters()
            },
            removeEve: async (id) => {
              await removeEveCharacter(settings.extensionId, id)
              refreshCharacters()
            },
            connectEdencom: async () => {
              const a = await connectEdencom(settings.extensionId)
              if (!a.ok && a.status !== 499)
                setCharConn({ status: 'error', code: a.status, error: a.error })
              else refreshCharacters()
            },
            disconnectEdencom: async () => {
              await disconnectEdencom(settings.extensionId)
              setCharacters(null)
              saveCharacters(null)
              setCharConn({ status: 'idle' })
            },
          }}
        />
      )}

      {content}
    </div>
  )
}
