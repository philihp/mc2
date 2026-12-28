import { test } from 'node:test'
import assert from 'node:assert/strict'
import { connectionMarks, shortAge, syncing } from '../src/ui/connections.js'

const clock = 10 * 3600000
const fresh = { fetchedAt: clock - 2 * 60000 }
const marks = (args) => connectionMarks({ clock, demo: false, lastAnswer: true, ...args })
const text = (args) => marks(args).map((m) => `${m.tone}:${m.text}`)

test('a good read shows the age of the RC2 data', () => {
  assert.deepEqual(text({ conn: { status: 'ok' }, data: fresh }), [
    'ok:Extension Loaded',
    'ok:goonfleet.com 2m ago',
  ])
})

test('old RC2 data is yellow', () => {
  assert.deepEqual(
    text({ conn: { status: 'ok' }, data: { fetchedAt: clock - 100 * 60000 } })[1],
    'old:goonfleet.com 1h 40m ago',
  )
})

test('a 401 from RC2 shows on the RC2 mark, and the extension is good', () => {
  assert.deepEqual(text({ conn: { status: 'login', code: 401 }, data: fresh }), [
    'ok:Extension Loaded',
    'bad:goonfleet.com 401',
  ])
})

test('an RC2 fault shows its status code', () => {
  assert.equal(
    text({ conn: { status: 'error', code: 503 }, data: null })[1],
    'bad:goonfleet.com 503',
  )
})

test('no extension is red, and the RC2 mark keeps the age of the stored data', () => {
  assert.deepEqual(text({ conn: { status: 'no-extension' }, data: fresh }), [
    'bad:No extension',
    'off:goonfleet.com 2m ago',
  ])
})

test('while the first read runs, the stored data shows with its age', () => {
  assert.deepEqual(text({ conn: { status: 'loading' }, data: fresh, lastAnswer: false }), [
    'off:Extension',
    'ok:goonfleet.com 2m ago',
  ])
})

test('the character mark: Edencom with its age, yellow when old', async () => {
  const { characterMark } = await import('../src/ui/connections.js')
  const at = (ms) => clock - ms
  assert.equal(characterMark({ source: 'none', clock }), null)
  const edencom = (pulledAgo) => ({
    source: 'edencom',
    fetchedAt: at(1000),
    pulledAt: at(pulledAgo),
  })
  assert.equal(
    characterMark({ source: 'edencom', clock, characters: edencom(3 * 3600000) }).tone,
    'ok',
  )
  assert.deepEqual(characterMark({ source: 'edencom', clock, characters: edencom(7 * 3600000) }), {
    key: 'chars',
    tone: 'old',
    text: 'edencom.link 7h 0m ago',
  })
  assert.equal(
    characterMark({ source: 'edencom', clock, charConn: { status: 'login' } }).text,
    'edencom.link 401',
  )
  // Before the first read there is no age.
  assert.equal(characterMark({ source: 'edencom', clock }).tone, 'off')
})

test('a short age is in minutes, then hours and minutes', () => {
  assert.equal(shortAge(20000), '0m')
  assert.equal(shortAge(2 * 60000), '2m')
  assert.equal(shortAge(60 * 60000), '1h 0m')
})

test('a refresh names each source that it reads', () => {
  assert.equal(syncing({ conn: { status: 'ok' }, charConn: { status: 'idle' } }), null)
  assert.deepEqual(syncing({ conn: { status: 'loading' }, charConn: { status: 'ok' } }), [
    'goonfleet.com',
  ])
  assert.deepEqual(syncing({ conn: { status: 'loading' }, charConn: { status: 'loading' } }), [
    'goonfleet.com',
    'edencom.link',
  ])
  assert.deepEqual(syncing({ conn: { status: 'ok' }, charConn: { status: 'loading' } }), [
    'edencom.link',
  ])
  assert.equal(syncing({ conn: { status: 'loading' }, demo: true }), null)
})
