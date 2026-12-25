import { useLayoutEffect, useRef, useState } from 'react'
import { delugeHold } from '../config.js'
import { defaults } from './settings.js'

const n = (x) => Math.round(x).toLocaleString('en-US')

const Row = ({ id, label, children }) => (
  <div className="field">
    <label htmlFor={id}>{label}</label>
    <span className="field-input">{children}</span>
  </div>
)

const Text = ({ id, label, value, onChange }) => (
  <Row id={id} label={label}>
    <input
      id={id}
      type="text"
      value={value}
      spellCheck="false"
      onChange={(e) => onChange(e.target.value)}
    />
  </Row>
)

// The text stays as typed; the list changes when the field loses focus.
function Names({ value, onChange }) {
  const [text, setText] = useState(value.join(', '))
  const commit = () =>
    onChange(
      text
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean),
    )
  return (
    <Row id="names" label="RC2 names, with commas">
      <input
        id="names"
        type="text"
        value={text}
        spellCheck="false"
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
      />
    </Row>
  )
}

const Volume = ({ id, label, value, onChange }) => (
  <Row id={id} label={label}>
    <input
      id={id}
      className="num"
      type="number"
      min="0"
      step="1000"
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
    />
    <span className="muted">m³</span>
  </Row>
)

const SOURCES = [
  ['none', 'none'],
  ['esi', 'EVE login'],
  ['edencom', 'Edencom Link'],
]

// Character data: the source, and the characters with a switch for each one
// that lights cynos. The tokens stay in the extension.
function CharacterData({ s, set, characters, charConn, names, on }) {
  const list = characters?.source === s.characterSource ? characters.list : []
  const off = new Set(s.cynoOff ?? [])
  const toggle = (id) =>
    set({ cynoOff: off.has(id) ? [...off].filter((x) => x !== id) : [...off, id] })
  return (
    <fieldset>
      <legend>Character data</legend>
      <div className="field">
        <span>Source</span>
        <span className="field-input seg" role="group" aria-label="Source of the character data">
          {SOURCES.map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={s.characterSource === id ? 'on' : ''}
              aria-pressed={s.characterSource === id}
              onClick={() => set({ characterSource: id })}
            >
              {label}
            </button>
          ))}
        </span>
      </div>
      {s.characterSource !== 'none' && (
        <>
          {charConn?.status === 'login' && (
            <p className="warn small">
              {s.characterSource === 'edencom'
                ? 'Edencom Link refused the token. Connect again.'
                : 'The EVE login has ended. Add the character again.'}
            </p>
          )}
          {charConn?.status === 'error' && <p className="warn small">{charConn.error}</p>}
          {characters?.errors?.map((e) => (
            <p key={e.name} className="warn small">
              {e.name}: {e.error}
            </p>
          ))}
          <ul className="char-list">
            {list.map((c) => (
              <li key={c.id}>
                <label>
                  <input type="checkbox" checked={!off.has(c.id)} onChange={() => toggle(c.id)} />
                  <span>
                    <strong>{c.name}</strong>
                    <span className="muted small">
                      {' '}
                      {[
                        c.systemName ??
                          names?.[c.systemId] ??
                          (c.systemId ? `system ${c.systemId}` : null),
                        c.shipType,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  </span>
                </label>
                {s.characterSource === 'esi' && (
                  <button type="button" className="link small" onClick={() => on.removeEve(c.id)}>
                    remove
                  </button>
                )}
              </li>
            ))}
          </ul>
          {list.length > 0 && <p className="muted small">On: the character lights cynos.</p>}
          <div className="settings-row">
            {s.characterSource === 'esi' ? (
              <button type="button" className="outline" onClick={on.addEve}>
                Add a character
              </button>
            ) : list.length === 0 ? (
              <button type="button" className="outline" onClick={on.connectEdencom}>
                Connect Edencom Link
              </button>
            ) : (
              <button type="button" className="link small" onClick={on.disconnectEdencom}>
                disconnect Edencom Link
              </button>
            )}
            <button type="button" className="link small" onClick={on.refresh}>
              read again
            </button>
          </div>
          {s.characterSource === 'edencom' && (
            <p className="muted small">
              Edencom Link reads EVE each 6 hours. The positions can be that old.
            </p>
          )}
        </>
      )}
    </fieldset>
  )
}

// The panel grows out of the settings button, and goes back into it when it
// closes. Ease-in, as the owner asked. No movement for a pilot who asks the
// system for reduced motion.
const GROW_MS = 260

const reduced = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

const grow = (sheet, panel, origin, out) => {
  if (!panel?.animate || reduced()) return null
  // Measure the panel at its full size: stop a grow that still runs (React
  // runs the open effect two times in development).
  ;[panel, sheet].forEach((el) => el.getAnimations().forEach((x) => x.cancel()))
  const r = panel.getBoundingClientRect()
  const x = origin ? origin.x - r.left : r.width
  const y = origin ? origin.y - r.top : 0
  panel.style.transformOrigin = `${x}px ${y}px`
  const frames = [
    { transform: 'scale(0.02)', opacity: 0 },
    { transform: 'scale(1)', opacity: 1 },
  ]
  const options = { duration: GROW_MS, easing: 'ease-in', fill: 'both' }
  sheet.animate([{ opacity: 0 }, { opacity: 1 }], {
    ...options,
    direction: out ? 'reverse' : 'normal',
  })
  return panel.animate(frames, { ...options, direction: out ? 'reverse' : 'normal' })
}

export function SettingsPanel({
  origin = null,
  closing = false,
  onClosed = () => {},
  settings: s,
  onChange,
  onClose,
  onRemoveStored,
  characters,
  charConn,
  onCharacters,
  names,
}) {
  const set = (patch) => onChange({ ...s, ...patch })
  const hold = (ship) => (v) => set({ holds: { ...s.holds, [ship]: v } })
  const sheetRef = useRef(null)
  const panelRef = useRef(null)
  useLayoutEffect(() => {
    grow(sheetRef.current, panelRef.current, origin, false)
    // Only when the panel opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  // The page draws again while the panel closes (the clock ticks), so the
  // close runs one time, keyed on closing alone.
  const closedRef = useRef(onClosed)
  useLayoutEffect(() => {
    closedRef.current = onClosed
  })
  useLayoutEffect(() => {
    if (!closing) return
    let ended = false
    const done = () => {
      if (ended) return
      ended = true
      closedRef.current()
    }
    const run = grow(sheetRef.current, panelRef.current, origin, true)
    if (!run) return done()
    run.onfinish = done
    // A page in the background draws no frames, so the animation can stop
    // and never say it ended. Close it at the end of the time anyway.
    const timer = setTimeout(done, GROW_MS + 50)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [closing])
  return (
    <div className="sheet" role="dialog" aria-label="Settings" ref={sheetRef}>
      <section className="panel settings" ref={panelRef}>
        <div className="panel-head">
          <h1>Settings</h1>
          <span className="grow" />
          <button type="button" className="outline" onClick={onClose}>
            close
          </button>
        </div>
        <fieldset>
          <legend>Route</legend>
          <Text id="home" label="Home system" value={s.home} onChange={(home) => set({ home })} />
          <Text
            id="ret"
            label="Return through"
            value={s.returnVia}
            onChange={(returnVia) => set({ returnVia })}
          />
        </fieldset>
        <fieldset>
          <legend>Ships</legend>
          <Volume
            id="torrent"
            label="Torrent hold"
            value={s.holds.Torrent}
            onChange={hold('Torrent')}
          />
          <Volume
            id="deluge"
            label="Deluge hold"
            value={s.holds.Deluge}
            onChange={hold('Deluge')}
          />
          <Volume
            id="space"
            label="Space for the two haulers"
            value={s.haulerSpace}
            onChange={(haulerSpace) => set({ haulerSpace })}
          />
          <Row id="upwell" label="Upwell Hauler (black ops kinds)">
            <select
              id="upwell"
              value={s.upwellHauler ?? 5}
              onChange={(e) => set({ upwellHauler: Number(e.target.value) })}
            >
              {[0, 1, 2, 3, 4, 5].map((level) => (
                <option key={level} value={level}>
                  level {level} · {n(delugeHold(level))} m³
                </option>
              ))}
            </select>
          </Row>
        </fieldset>
        {onCharacters && (
          <CharacterData
            s={s}
            set={set}
            characters={characters}
            charConn={charConn}
            names={names}
            on={onCharacters}
          />
        )}
        <fieldset>
          <legend>Pilot</legend>
          <Names value={s.rc2Names ?? []} onChange={(rc2Names) => set({ rc2Names })} />
        </fieldset>
        <fieldset>
          <legend>Extension</legend>
          <Text
            id="ext"
            label="Extension ID"
            value={s.extensionId}
            onChange={(extensionId) => set({ extensionId })}
          />
        </fieldset>
        <div className="settings-foot">
          <button
            type="button"
            className="link"
            onClick={() => onChange({ ...defaults(), kind: s.kind })}
          >
            reset to the defaults
          </button>
          <button type="button" className="link danger" onClick={onRemoveStored}>
            remove the stored data
          </button>
        </div>
      </section>
    </div>
  )
}
