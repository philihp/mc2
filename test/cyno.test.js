import { test } from 'node:test'
import assert from 'node:assert/strict'
import { edencomCharacters, fromEdencom } from '../src/cyno/characters.js'
import { cloneTimer } from '../src/ui/format.js'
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
    corporationId: null,
    systemId: 5,
    systemName: null,
    docked: 'Invented Dock',
    shipType: 'Venture',
    homeSystemId: 7,
    cloneSystemIds: [9],
    cloneSystemNames: [null],
    nextCloneJumpAt: '2030-01-01T00:00:00Z',
    pulledAt: 'x',
  })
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

test('with no character list, the counted cyno characters take the gates from home', async () => {
  const { cynosFor, unnamedCynos } = await import('../src/cyno/apply.js')
  const legs = [{ to: 10 }, { to: 12 }]
  const two = cynosFor(m, { kind: 'jf1', legs }, [], now, 1, 2)
  // On a line, cyno 1 walks on from the first jump: fewer gates than cyno 2.
  assert.deepEqual(
    two.cynos.map((c) => c.name),
    ['cyno 1', 'cyno 1'],
  )
  assert.equal(two.gates, 9 + 2)
  const back = cynosFor(m, { kind: 'jf1', legs: [{ to: 10 }, { to: 2 }] }, [], now, 1, 2)
  assert.deepEqual(
    back.cynos.map((c) => c.name),
    ['cyno 1', 'cyno 2'],
  )
  assert.equal(two.cynos[0].move, 'gates')
  assert.equal(two.cynos[0].path[0], 1)
  assert.equal(two.missing, 0)
  // A list of characters wins over the count.
  const named = cynosFor(m, { kind: 'jf1', legs }, [who(1, 10)], now, 1, 2)
  assert.equal(named.cynos[0].characterId, 1)
  // No names, no clones, distinct ids, and a sane count.
  const u = unnamedCynos(3, 1)
  assert.deepEqual(
    u.map((c) => c.id),
    [-2, -3, -4],
  )
  assert.ok(
    u.every((c) => c.systemId === 1 && c.cloneSystemIds.length === 0 && c.homeSystemId === null),
  )
  assert.equal(unnamedCynos(-1, 1).length, 0)
  assert.equal(unnamedCynos(99, 1).length, 10)
  assert.equal(unnamedCynos('x', 1).length, 0)
})

test('the clone jump timer and the jump clone names', () => {
  const now = Date.parse('2026-12-27T12:00:00Z')
  assert.equal(cloneTimer(null, now), 'ready')
  assert.equal(cloneTimer('2026-12-27T11:00:00Z', now), 'ready')
  assert.equal(cloneTimer('2026-12-27T12:20:30Z', now), '21 min')
  assert.equal(cloneTimer('2026-12-27T15:05:00Z', now), '3 h 5 min')
  const c = fromEdencom({
    character_id: 1,
    clones: {
      jump_clones: [{ system_id: 5, system_name: 'Alpha' }, { system_id: null }, { system_id: 7 }],
    },
  })
  assert.deepEqual(c.cloneSystemIds, [5, 7])
  assert.deepEqual(c.cloneSystemNames, ['Alpha', null])
})
