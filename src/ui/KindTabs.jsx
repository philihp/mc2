import { map } from 'ramda'
import { KINDS, kindById } from '../config.js'

// The name of a mission kind, as a readout.
export function KindMarks({ kind }) {
  const k = kindById(kind)
  return k ? <span>{k.name}</span> : null
}

// The mission list in a fieldset. The legend holds a drop-down list of the
// mission kinds, each with the count of its missions. A kind with no planner
// rules cannot be selected.
export function KindFieldset({ kind, counts, onChange, children }) {
  return (
    <fieldset>
      <legend>
        <select aria-label="Mission kind" value={kind} onChange={(e) => onChange(e.target.value)}>
          {map(
            (k) => (
              <option key={k.id} value={k.id} disabled={!k.planned}>
                {k.name}
                {counts[k.id] != null && ` (${counts[k.id]})`}
              </option>
            ),
            KINDS,
          )}
        </select>
      </legend>
      {children}
    </fieldset>
  )
}
