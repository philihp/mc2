// The line at the bottom of the home page: when the site was built, and from
// which commit. The build gives both (vite.config.js).
import { applySpec, pipe, prop, replace, slice } from 'ramda'

const REPOSITORY = 'https://github.com/philihp/mc2'

// '2026-12-27T04:48:12.000Z' -> '2026-12-27 04:48' (UTC).
const minuteOf = pipe(slice(0, 16), replace('T', ' '))

export const stamp = applySpec({
  when: pipe(prop('time'), minuteOf),
  short: pipe(prop('sha'), slice(0, 7)),
  href: ({ sha }) => `${REPOSITORY}/commit/${sha}`,
})
