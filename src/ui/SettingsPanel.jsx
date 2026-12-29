import { MAX_UNNAMED_CYNOS } from '../cyno/apply.js'
import {
  DEFAULT_FREIGHTER,
  EXPANDERS,
  FREIGHTERS,
  LOW_SLOTS,
  freighterHold,
  haulerHold,
} from '../config.js'
import { Gray, Red } from './bits.jsx'
import { cloneTimer } from './format.js'
import { MODES, SCHEMES, modeById, schemeById } from './schemes.js'
import { STORE_URL, defaults } from './settings.js'

const n = (x) => Math.round(x).toLocaleString('en-US')
const LEVELS = [0, 1, 2, 3, 4, 5]
// A jump freighter needs the freighter skill of its race at level 4.
const FREIGHTER_LEVELS = [4, 5]

// One row of a settings table: the label, then the input.
const Row = ({ id, label, children }) => (
  <tr>
    <td>
      <label htmlFor={id}>{label}</label>
    </td>
    <td>{children}</td>
  </tr>
)

const Group = ({ title, children }) => (
  <fieldset>
    <legend>{title}</legend>
    <table border="0" cellPadding="2">
      <tbody>{children}</tbody>
    </table>
  </fieldset>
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

// Character data from Edencom Link, the only source: the characters with a
// check box for each one that lights cynos. The token stays in the extension.
function CharacterData({ s, set, characters, charConn, names, now, on }) {
  const list = characters?.source === s.characterSource ? characters.list : []
  const off = new Set(s.cynoOff ?? [])
  const toggle = (id) =>
    set({ cynoOff: off.has(id) ? [...off].filter((x) => x !== id) : [...off, id] })
  return (
    <fieldset>
      <legend>Character data</legend>
      {list.length === 0 && (
        <p>
          <label htmlFor="cyno-count">Cyno characters gating from {s.home}:</label>{' '}
          <input
            id="cyno-count"
            type="number"
            min="0"
            max={MAX_UNNAMED_CYNOS}
            step="1"
            value={s.cynoCount ?? 0}
            onChange={(e) =>
              set({
                cynoCount: Math.max(
                  0,
                  Math.min(MAX_UNNAMED_CYNOS, Math.floor(Number(e.target.value)) || 0),
                ),
              })
            }
          />
        </p>
      )}
      {s.characterSource !== 'edencom' && (
        <p>
          <button type="button" onClick={on.connectEdencom}>
            Connect Edencom Link
          </button>
        </p>
      )}
      {s.characterSource === 'edencom' && (
        <div className="new">
          {charConn?.status === 'login' && (
            <p>
              <Red>
                Sign in at <a href="https://edencom.link/account/login">edencom.link</a>, or connect
                Edencom Link.
              </Red>
            </p>
          )}
          {charConn?.status === 'error' && (
            <p>
              <Red>{charConn.error}</Red>
            </p>
          )}
          {characters?.errors?.map((e) => (
            <p key={e.name}>
              <Red>
                {e.name}: {e.error}
              </Red>
            </p>
          ))}
          {list.length > 0 && (
            <table border="1" cellPadding="4" cellSpacing="0">
              <thead>
                <tr>
                  <th>cyno</th>
                  <th align="left">character</th>
                  <th align="left">system</th>
                  <th align="left">clone jump</th>
                  <th align="left">jump clones</th>
                </tr>
              </thead>
              <tbody>
                {list.map((c) => (
                  <tr key={c.id}>
                    <td align="center">
                      <input
                        type="checkbox"
                        id={`cyno-${c.id}`}
                        checked={!off.has(c.id)}
                        onChange={() => toggle(c.id)}
                      />
                    </td>
                    <td>
                      <label htmlFor={`cyno-${c.id}`}>
                        <b>{c.name}</b>
                      </label>
                    </td>
                    <td>
                      {c.systemName ??
                        names?.[c.systemId] ??
                        (c.systemId ? `system ${c.systemId}` : '')}
                    </td>
                    <td>{cloneTimer(c.nextCloneJumpAt, now)}</td>
                    <td>
                      {c.cloneSystemIds
                        .map((id, i) => c.cloneSystemNames?.[i] ?? names?.[id] ?? `system ${id}`)
                        .join(' ')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <p>
            {list.length === 0 ? (
              <button type="button" onClick={on.connectEdencom}>
                Connect Edencom Link
              </button>
            ) : (
              <button type="button" onClick={on.disconnectEdencom}>
                Disconnect Edencom Link
              </button>
            )}{' '}
            <button type="button" onClick={on.refresh}>
              Read again
            </button>
          </p>
          <p>
            <small>
              <Gray>Edencom Link reads EVE each 6 hours. The positions can be that old.</Gray>
            </small>
          </p>
        </div>
      )}
    </fieldset>
  )
}

// The settings, as a part of the page below the header.
export function SettingsPanel({
  settings: s,
  onChange,
  onRemoveStored,
  characters,
  charConn,
  onCharacters,
  names,
  now,
}) {
  const set = (patch) => onChange({ ...s, ...patch })
  const freighter = s.freighter in FREIGHTERS ? s.freighter : DEFAULT_FREIGHTER.freighter
  return (
    <section aria-label="Settings">
      <h2>Settings</h2>
      <form onSubmit={(e) => e.preventDefault()}>
        <Group title="Route">
          <Text id="home" label="Home system" value={s.home} onChange={(home) => set({ home })} />
          <Text
            id="ret"
            label="Return through"
            value={s.returnVia}
            onChange={(returnVia) => set({ returnVia })}
          />
        </Group>
        <Group title="Ships">
          <Row id="freighter-level" label="Jump Freighter">
            <select
              id="freighter-level"
              value={Math.max(4, s.freighterLevel ?? 5)}
              onChange={(e) => set({ freighterLevel: Number(e.target.value) })}
            >
              {FREIGHTER_LEVELS.map((level) => (
                <option key={level} value={level}>
                  level {level}
                </option>
              ))}
            </select>
          </Row>
          <Row id="upwell" label="Upwell Hauler">
            <select
              id="upwell"
              value={s.upwellHauler ?? 5}
              onChange={(e) => set({ upwellHauler: Number(e.target.value) })}
            >
              {LEVELS.map((level) => (
                <option key={level} value={level}>
                  level {level}
                </option>
              ))}
            </select>{' '}
            <Gray>
              Torrent {n(haulerHold('Torrent', s.upwellHauler ?? 5))} m³ · Deluge{' '}
              {n(haulerHold('Deluge', s.upwellHauler ?? 5))} m³
            </Gray>
          </Row>
          <Row id="freighter" label="Hull">
            <select
              id="freighter"
              value={freighter}
              onChange={(e) => set({ freighter: e.target.value })}
            >
              {Object.keys(FREIGHTERS).map((ship) => (
                <option key={ship} value={ship}>
                  {ship}
                </option>
              ))}
            </select>{' '}
            <Gray>{n(freighterHold(s))} m³</Gray>
          </Row>
          <Row id="expander" label="Cargo expanders">
            <select
              id="expander"
              value={s.expander ?? 't2'}
              onChange={(e) => set({ expander: e.target.value })}
            >
              {Object.entries(EXPANDERS).map(([id, { name }]) => (
                <option key={id} value={id}>
                  {id === 'none' ? name : `${LOW_SLOTS} × ${name}`}
                </option>
              ))}
            </select>
          </Row>
        </Group>
        {onCharacters && (
          <CharacterData
            s={s}
            set={set}
            characters={characters}
            charConn={charConn}
            names={names}
            now={now}
            on={onCharacters}
          />
        )}
        <Group title="Colors">
          <Row id="scheme" label="Color scheme">
            <select
              id="scheme"
              value={schemeById(s.scheme).id}
              onChange={(e) => set({ scheme: e.target.value })}
            >
              {SCHEMES.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </Row>
          <Row id="scheme-mode" label="Light or dark">
            <select
              id="scheme-mode"
              value={modeById(s.schemeMode).id}
              onChange={(e) => set({ schemeMode: e.target.value })}
            >
              {MODES.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </Row>
        </Group>
        <Group title="Extension">
          <Row id="ext" label="Extension ID">
            <input
              id="ext"
              type="text"
              value={s.extensionId}
              spellCheck="false"
              onChange={(e) => set({ extensionId: e.target.value })}
            />{' '}
            <a href={STORE_URL} target="_blank" rel="noreferrer">
              Chrome Web Store
            </a>
          </Row>
        </Group>
        <p>
          <button type="button" onClick={() => onChange({ ...defaults(), kind: s.kind })}>
            Reset to the defaults
          </button>{' '}
          <button type="button" onClick={onRemoveStored}>
            Remove the stored data
          </button>
        </p>
      </form>
    </section>
  )
}
