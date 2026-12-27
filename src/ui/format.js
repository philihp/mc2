import { countBy, head, identity, sortWith, descend, ascend, nth, toPairs, pipe } from 'ramda'

export const n = (x) => Math.round(x).toLocaleString('en-US')

export const duration = (ms) => {
  if (ms <= 0) return 'out of fuel'
  const h = Math.floor(ms / 3600000)
  const d = Math.floor(h / 24)
  const min = String(Math.floor((ms % 3600000) / 60000)).padStart(2, '0')
  return d > 0 ? `${d} d ${h % 24} h` : `${h} h ${min} min`
}

export const age = (ms) => {
  const min = Math.floor(ms / 60000)
  return min < 1
    ? 'less than 1 min'
    : min < 60
      ? `${min} min`
      : `${Math.floor(min / 60)} h ${min % 60} min`
}

// The time until the next clone jump: 'ready' when it is past or not known
// to be later.
export const cloneTimer = (nextAt, now) => {
  const at = nextAt ? Date.parse(nextAt) : NaN
  if (!Number.isFinite(at) || at <= now) return 'ready'
  const min = Math.ceil((at - now) / 60000)
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${min % 60} min`
}

// The region with the most tasks, then the name.
export const mainRegion = (tasks) =>
  pipe(
    (ts) => ts.map((t) => t.region),
    countBy(identity),
    toPairs,
    sortWith([descend(nth(1)), ascend(nth(0))]),
    head,
    (pair) => pair?.[0] ?? '',
  )(tasks)
