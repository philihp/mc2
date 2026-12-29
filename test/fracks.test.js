import test from 'node:test'
import assert from 'node:assert/strict'
import { fracksFrom } from '../src/rc2/fracks.js'

// Invented rows in the shape of the RC2 moon extractions.
const row = (moonId, systemId, arrival, extra = {}) => ({
  moon_id: moonId,
  moon: { item_id: moonId, item_name: `Testmoon ${moonId}` },
  arrival_time: arrival,
  autofrack_time: null,
  tasked_to: null,
  citadel: {
    item_id: 9000 + moonId,
    structure_name: `Test Drill ${moonId}`,
    last_fracked_at: null,
    solar_system: { solar_system_id: systemId, solar_system_name: `SYS-${systemId}` },
    gsf_data: { hidden: false },
    ...extra,
  },
})

test('each extraction becomes a frack, sorted by arrival', () => {
  const fracks = fracksFrom([
    row(2, 31, '2027-01-05T10:00:00+00:00'),
    row(1, 30, '2027-01-02T10:00:00+00:00'),
  ])
  assert.deepEqual(
    fracks.map((f) => [f.id, f.systemId, f.name, f.structure]),
    [
      [1, 30, 'Testmoon 1', 'Test Drill 1'],
      [2, 31, 'Testmoon 2', 'Test Drill 2'],
    ],
  )
  assert.equal(fracks[0].arrival, Date.parse('2027-01-02T10:00:00Z'))
})

test('a hidden extraction or one with no system is not a frack', () => {
  const fracks = fracksFrom([
    row(1, 30, null, { gsf_data: { hidden: true } }),
    row(2, null, null),
    row(3, 32, null),
  ])
  assert.deepEqual(
    fracks.map((f) => f.id),
    [3],
  )
  assert.equal(fracks[0].arrival, null)
})

test('an answer that is not a list gives no fracks', () => {
  assert.deepEqual(fracksFrom(null), [])
  assert.deepEqual(fracksFrom({ error: 'x' }), [])
})
