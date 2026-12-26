import { map } from 'ramda'
import { KINDS, kindById } from '../config.js'

// The name of a mission kind, as a readout.
export function KindMarks({ kind }) {
  const k = kindById(kind)
  return k ? <span>{k.name}</span> : null
}

// The mission kinds, as radio buttons above the mission list. Each one shows
// the count of its missions. A kind with no planner rules cannot be selected.
export function KindTabs({ kind, counts, onChange }) {
  return (
    <form role="radiogroup" aria-label="Mission kind">
      {map(
        (k) => (
          <div key={k.id}>
            <label>
              <input
                type="radio"
                name="kind"
                checked={k.id === kind}
                disabled={!k.planned}
                onChange={() => onChange(k.id)}
              />{' '}
              {k.name}
              {counts[k.id] != null && ` (${counts[k.id]})`}
            </label>
          </div>
        ),
        KINDS,
      )}
    </form>
  )
}
