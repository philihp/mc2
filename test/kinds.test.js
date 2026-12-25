import test from 'node:test'
import assert from 'node:assert/strict'
import { KINDS } from '../src/config.js'
import { missionCounts } from '../src/ui/kinds.js'

const answer = (count) => ({
  result: { missions: Array.from({ length: count }, (_, i) => ({ id: `m${i}` })) },
})

test('the tabs show the count of missions of each planned kind', () => {
  const counts = missionCounts({ key: 'k', jf1: answer(3), jf2: answer(0) }, 'k')
  assert.equal(counts.jf1, 3)
  assert.equal(counts.jf2, 0)
  assert.equal(counts['blops-jf'], null)
  assert.deepEqual(
    Object.keys(counts),
    KINDS.map((k) => k.id),
  )
})

test('no count for a plan with an error, or for plans with a different key', () => {
  assert.equal(missionCounts({ key: 'k', jf1: { error: 'stop' } }, 'k').jf1, null)
  assert.equal(missionCounts({ key: 'old', jf1: answer(3) }, 'k').jf1, null)
  assert.equal(missionCounts({}, 'k').jf1, null)
})
