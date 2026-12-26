// The cyno character of a jump: a green star, the name and the move.
import { Gray, Green, Red } from './bits.jsx'

export const Star = () => <Green>★</Green>

const gatesText = (n) => `${n} ${n === 1 ? 'gate' : 'gates'}`

// "in position", "3 gates", "clone jump", "death clone · 2 gates"
export const moveText = (c) =>
  c.move === 'here'
    ? 'in position'
    : c.move === 'gates'
      ? gatesText(c.gates)
      : [c.move === 'clone' ? 'clone jump' : 'death clone', c.gates > 0 ? gatesText(c.gates) : null]
          .filter(Boolean)
          .join(' · ')

export function CynoLine({ cyno, names, path = true }) {
  if (cyno === undefined) return null
  if (cyno === null)
    return (
      <div>
        <small>
          <Star /> <Red>no cyno character reaches this system</Red>
        </small>
      </div>
    )
  return (
    <div>
      <small>
        <Star /> <b>{cyno.name}</b> <Gray>{moveText(cyno)}</Gray>
        {path && cyno.gates > 0 && (
          <>
            <br />
            <Gray>{cyno.path.map((id) => names?.[id] ?? id).join(' › ')}</Gray>
          </>
        )}
      </small>
    </div>
  )
}
