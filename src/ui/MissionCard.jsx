import { DAY, SHOW_LEFT_DAYS, URGENT_DAYS } from '../config.js'
import { Gray, Red } from './bits.jsx'
import { duration, mainRegion } from './format.js'
import { MARK } from './ink.js'
import { RouteBar } from './RouteBar.jsx'
import { transitionName } from './transition.js'

// A mission is urgent when one of its structures has only a few days of fuel.
const isUrgent = (mission, now) =>
  Boolean(mission.earliestExpiry) && Date.parse(mission.earliestExpiry) - now < URGENT_DAYS * DAY

export function TimeLeft({ mission, now, prefix = '' }) {
  if (!mission.earliestExpiry) return null
  const left = Date.parse(mission.earliestExpiry) - now
  if (left >= SHOW_LEFT_DAYS * DAY) return null
  const text = `${prefix}${duration(left)}`
  return isUrgent(mission, now) ? (
    <Red>
      <b>! {text}</b>
    </Red>
  ) : (
    <Gray>{text}</Gray>
  )
}

const Count = ({ value, one, many }) => (
  <>
    <b>{value}</b> {value === 1 ? one : many}
  </>
)

// The parts of a mission that have a count: the map can show each one alone.
export const countParts = (mission) => {
  // The kind with a covert ops: one Deluge load to one system. It shows the
  // excursions and the tasks only when there are some.
  const short = mission.kind === 'blops-covops'
  return [
    { part: 'jumps', value: mission.jumps, one: 'jump', many: 'jumps' },
    (!short || mission.excursions > 0) && {
      part: 'excursions',
      value: mission.excursions,
      one: 'excursion',
      many: 'excursions',
    },
    (!short || mission.tasks.length > 1) && {
      part: 'tasks',
      value: mission.tasks.length,
      one: 'task',
      many: 'tasks',
    },
    mission.cynos && {
      part: 'cynos',
      value: mission.cynoGates,
      one: 'cyno gate',
      many: 'cyno gates',
    },
  ].filter(Boolean)
}

export function Counts({ mission }) {
  return (
    <span>
      {countParts(mission).map((c, i) => (
        <span key={c.part}>
          {i > 0 && ' · '}
          <Count {...c} />
        </span>
      ))}
      {mission.cynoMissing > 0 && (
        <Red>
          {' · '}
          <Count value={mission.cynoMissing} one="jump with no cyno" many="jumps with no cyno" />
        </Red>
      )}
    </span>
  )
}

// One mission of the list: two rows of the table. The radio button selects
// the mission (the map then shows it); the name opens it.
export function MissionCard({ mission, index, tasks, now, selected, onSelect }) {
  const list = mission.tasks.map((id) => tasks.get(id)).filter(Boolean)
  const id = `mission-${mission.id}`
  const bgcolor = selected ? MARK : undefined
  return (
    <tbody
      onClick={() => onSelect(mission.id)}
      style={{ viewTransitionName: transitionName('mission', mission.id) }}
    >
      <tr bgcolor={bgcolor}>
        <td rowSpan="2" valign="top" align="center" width="1">
          <input
            type="radio"
            name="mission"
            id={id}
            checked={selected}
            onChange={() => onSelect(mission.id)}
          />
          <br />
          <label htmlFor={id}>{index + 1}</label>
        </td>
        <td>
          <a href={`#/mission/${mission.id}`}>
            <b>{mainRegion(list)}</b>
          </a>
        </td>
        <td align="right" nowrap="nowrap">
          <TimeLeft mission={mission} now={now} />
        </td>
      </tr>
      <tr bgcolor={bgcolor}>
        <td colSpan="2">
          <RouteBar mission={mission} tasks={tasks} now={now} />
          <small>
            <Counts mission={mission} />
          </small>
        </td>
      </tr>
    </tbody>
  )
}
