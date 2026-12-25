import { map } from 'ramda'
import { KINDS, kindById } from '../config.js'
import { ShipMark } from './icons.jsx'

const marks = (ships) => ships.map((ship, i) => <ShipMark key={i} ship={ship} />)

// The marks of the three ship types of a kind, as a readout.
export function KindMarks({ kind }) {
  const k = kindById(kind)
  return k ? (
    <span className="kind-ships" role="img" aria-label={k.name} title={k.name}>
      {marks(k.ships)}
    </span>
  ) : null
}

// The mission kinds, as the tabs of the mission list. Each tab shows the marks
// of its three ship types and the count of its missions. A kind with no
// planner rules cannot be selected.
export function KindTabs({ kind, counts, onChange }) {
  return (
    <div className="kind-tabs" role="tablist" aria-label="Mission kind">
      {map(
        (k) => (
          <button
            key={k.id}
            type="button"
            role="tab"
            id={`kind-${k.id}`}
            className={k.id === kind ? 'on' : ''}
            aria-selected={k.id === kind}
            aria-controls="kind-panel"
            aria-label={k.name}
            title={k.name}
            disabled={!k.planned}
            onClick={() => onChange(k.id)}
          >
            <span className="kind-ships">{marks(k.ships)}</span>
            {counts[k.id] != null && <span className="kind-count">{counts[k.id]}</span>}
          </button>
        ),
        KINDS,
      )}
    </div>
  )
}
