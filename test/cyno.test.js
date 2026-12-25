import { test } from 'node:test'
import assert from 'node:assert/strict'
import { edencomCharacters, fromEsi } from '../src/cyno/characters.js'
import { solveCynos } from '../src/cyno/solve.js'
import { lineMap } from './fixtures/synthetic.js'

const now = Date.parse('2030-01-01T12:00:00Z')
const m = lineMap(30)
const who = (id, systemId, extra = {}) => ({
  id,
  name: `Invented ${id}`,
  systemId,
  homeSystemId: null,
  cloneSystemIds: [],
  nextCloneJumpAt: null,
  ...extra,
})

test('an Edencom Link answer becomes characters', () => {
  const [c] = edencomCharacters({
    characters: [
      {
        character_id: 91,
        name: 'Invented Alt',
        position: { system_id: 5, docked: { location_name: 'Invented Dock' }, pulled_at: 'x' },
        ship: { type_name: 'Venture' },
        clones: {
          home: { system_id: 7 },
          jump_clones: [{ system_id: 9 }, { system_id: null }],
          next_clone_jump_at: '2030-01-01T00:00:00Z',
        },
      },
    ],
  })
  assert.deepEqual(c, {
    id: 91,
    name: 'Invented Alt',
    systemId: 5,
    systemName: null,
    docked: 'Invented Dock',
    shipType: 'Venture',
    homeSystemId: 7,
    cloneSystemIds: [9],
    nextCloneJumpAt: '2030-01-01T00:00:00Z',
    pulledAt: 'x',
  })
})

test('ESI answers become a character, with the clone jump time from the skill', () => {
  const c = fromEsi({
    id: 92,
    name: 'Invented Esi',
    location: { solar_system_id: 4 },
    clones: {
      home_location: { location_id: 600 },
      jump_clones: [{ location_id: 601 }],
      last_clone_jump_date: '2030-01-01T00:00:00Z',
    },
    skills: { skills: [{ skill_id: 33399, active_skill_level: 4 }] },
    places: { 600: 8, 601: 12 },
  })
  assert.equal(c.systemId, 4)
  assert.equal(c.homeSystemId, 8)
  assert.deepEqual(c.cloneSystemIds, [12])
  assert.equal(c.nextCloneJumpAt, '2030-01-01T20:00:00.000Z')
})

test('each jump gets the character with the fewest gates, and it moves on', () => {
  const legs = [{ to: 10 }, { to: 12 }, { to: 20 }]
  const { cynos, gates, missing } = solveCynos(m, legs, [who(1, 9), who(2, 21)], now)
  assert.deepEqual(
    cynos.map((c) => [c.characterId, c.move, c.gates]),
    [
      [1, 'gates', 1],
      [1, 'gates', 2],
      [2, 'gates', 1],
    ],
  )
  assert.deepEqual(cynos[1].path, [10, 11, 12])
  assert.equal(gates, 4)
  assert.equal(missing, 0)
})

test('a character in the system needs no gates', () => {
  const { cynos } = solveCynos(m, [{ to: 10 }], [who(1, 10)], now)
  assert.equal(cynos[0].move, 'here')
  assert.equal(cynos[0].gates, 0)
})

test('the clone jump and the death clone, each one time, and not before the clone is ready', () => {
  const alt = who(1, 1, { cloneSystemIds: [20], homeSystemId: 25 })
  const { cynos } = solveCynos(m, [{ to: 20 }, { to: 26 }, { to: 21 }], [alt], now)
  assert.deepEqual(
    cynos.map((c) => [c.move, c.gates]),
    [
      ['clone', 0],
      ['death', 1],
      ['gates', 5],
    ],
  )
  const tired = { ...alt, nextCloneJumpAt: '2030-01-02T00:00:00Z' }
  assert.equal(solveCynos(m, [{ to: 20 }], [tired], now).cynos[0].move, 'death')
})

test('a jump that no character reaches has no cyno', () => {
  const { cynos, missing } = solveCynos(m, [{ to: 30 }], [who(1, 1)], now, 5)
  assert.equal(cynos[0], null)
  assert.equal(missing, 1)
})

test('the black ops kinds: one covert ops pilot, or the Deluge from home', async () => {
  const { cynosFor } = await import('../src/cyno/apply.js')
  const legs = [{ to: 10 }, { to: 12 }, { to: 1 }]
  const covops = cynosFor(m, { kind: 'blops-covops', legs }, [who(1, 9), who(2, 11)], now, 1)
  // One pilot does all: the one with fewest gates for the whole mission.
  assert.deepEqual(new Set(covops.cynos.map((c) => c.characterId)).size, 1)
  assert.equal(covops.cynos[0].characterId, 1)
  const alone = cynosFor(m, { kind: 'blops-covops', legs }, [], now, 1)
  assert.equal(alone.cynos[0].name, 'covert ops')
  assert.equal(alone.gates, 9 + 2 + 11)
  const deluge = cynosFor(m, { kind: 'blops-jf', legs }, [who(1, 10)], now, 1)
  assert.equal(deluge.cynos[0].name, 'Deluge')
  assert.equal(cynosFor(m, { kind: 'jf1', legs }, [], now, 1), null)
})
