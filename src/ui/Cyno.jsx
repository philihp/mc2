// The cyno character of a jump: a green star, the name and the move.

export const STAR = 'M8 1.5L10.2 5.8L14.5 8L10.2 10.2L8 14.5L5.8 10.2L1.5 8L5.8 5.8Z'

export const Star = () => (
  <svg width="13" height="13" viewBox="0 0 16 16" aria-hidden="true" className="star">
    <path d={STAR} fill="#3ecf7e" />
  </svg>
)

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
      <div className="cyno-line warn small">
        <Star /> no cyno character reaches this system
      </div>
    )
  return (
    <div className="cyno-line small">
      <Star />
      <strong>{cyno.name}</strong>
      <span className="muted">{moveText(cyno)}</span>
      {path && cyno.gates > 0 && (
        <div className="cyno-path muted">
          {cyno.path.map((id) => names?.[id] ?? id).join(' › ')}
        </div>
      )}
    </div>
  )
}
