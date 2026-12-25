import { DAY, SHOW_LEFT_DAYS, URGENT_DAYS } from '../config.js'
import { duration, mainRegion } from './format.js'
import { Chevron, Warn } from './icons.jsx'
import { RouteBar } from './RouteBar.jsx'

// A mission is urgent when one of its structures has only a few days of fuel.
const isUrgent = (mission, now) =>
  Boolean(mission.earliestExpiry) && Date.parse(mission.earliestExpiry) - now < URGENT_DAYS * DAY

export function TimeLeft({ mission, now, prefix = '' }) {
  if (!mission.earliestExpiry) return null
  const left = Date.parse(mission.earliestExpiry) - now
  if (left >= SHOW_LEFT_DAYS * DAY) return null
  const urgent = isUrgent(mission, now)
  return (
    <span className={`left${urgent ? ' urgent' : ''}`}>
      {urgent && <Warn />}
      {prefix}
      {duration(left)}
    </span>
  )
}

// A count. With onFocus, it is a button that shows its part on the map.
export const Count = ({ value, one, many, part, focus, onFocus }) => {
  const className = `count part-${part}${value === 0 ? ' zero' : ''}${focus === part ? ' on' : ''}`
  const body = (
    <>
      <b>{value}</b>
      {value === 1 ? one : many}
    </>
  )
  return onFocus && value > 0 ? (
    <button
      type="button"
      className={className}
      aria-pressed={focus === part}
      onClick={() => onFocus(focus === part ? null : part)}
    >
      {body}
    </button>
  ) : (
    <span className={className}>{body}</span>
  )
}

export function Counts({ mission, focus = null, onFocus = null }) {
  const props = { focus, onFocus }
  // The kind with a covert ops: one Deluge load to one system. Its card shows
  // the excursions and the tasks only when there are some.
  const short = mission.kind === 'blops-covops'
  return (
    <div className="counts">
      <Count value={mission.jumps} one="jump" many="jumps" part="jumps" {...props} />
      {(!short || mission.excursions > 0) && (
        <Count
          value={mission.excursions}
          one="excursion"
          many="excursions"
          part="excursions"
          {...props}
        />
      )}
      {(!short || mission.tasks.length > 1) && (
        <Count value={mission.tasks.length} one="task" many="tasks" part="tasks" {...props} />
      )}
      {mission.cynos && (
        <Count
          value={mission.cynoGates}
          one="cyno gate"
          many="cyno gates"
          part="cynos"
          {...props}
        />
      )}
      {mission.cynoMissing > 0 && (
        <span className="count warn">
          <b>{mission.cynoMissing}</b>
          {mission.cynoMissing === 1 ? 'jump with no cyno' : 'jumps with no cyno'}
        </span>
      )}
    </div>
  )
}

export function MissionCard({
  mission,
  index,
  tasks,
  now,
  selected,
  focus,
  onSelect,
  onFocus,
  onOpen,
}) {
  const list = mission.tasks.map((id) => tasks.get(id)).filter(Boolean)
  return (
    <article
      className={`card${selected ? ' selected' : ''}${isUrgent(mission, now) ? ' urgent' : ''}`}
    >
      <button
        type="button"
        className="card-main"
        aria-pressed={selected}
        onClick={() => onSelect(mission.id)}
        onDoubleClick={() => onOpen(mission.id)}
      >
        <span className="card-head">
          <span className="badge">{index + 1}</span>
          <span className="area">{mainRegion(list)}</span>
          <span className="grow" />
          <TimeLeft mission={mission} now={now} />
        </span>
        <RouteBar mission={mission} tasks={tasks} now={now} focus={selected ? focus : null} />
      </button>
      <Counts
        mission={mission}
        focus={selected ? focus : null}
        onFocus={(part) => onFocus(mission.id, part)}
      />
      {selected && (
        <div className="card-foot">
          <button type="button" className="outline" onClick={() => onOpen(mission.id)}>
            Open mission
            <Chevron />
          </button>
        </div>
      )}
    </article>
  )
}
