// The numbers that the tabs of the mission kinds show.
import { fromPairs, map, pipe } from 'ramda'
import { KINDS } from '../config.js'

// The count of missions of one kind, or null while its plan is not ready.
const countOf = (plans, key) => (id) => {
  const answer = plans?.key === key ? plans[id] : null
  return answer && !answer.error ? (answer.result?.missions?.length ?? null) : null
}

// { kind id: count of missions, or null }, for the plans that have this key.
export const missionCounts = (plans, key) =>
  pipe(
    map(({ id }) => [id, countOf(plans, key)(id)]),
    fromPairs,
  )(KINDS)
