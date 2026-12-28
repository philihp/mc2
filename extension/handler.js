// Message handling for the extension. Pure apart from the injected deps, so
// node:test can check it. The extension is NOT a general proxy: it accepts only
// the named operations below and rejects all others.
//
// No function here names its data. The combinators are in fp.js.

import {
  F,
  T,
  __,
  all,
  allPass,
  always,
  andThen,
  any,
  anyPass,
  append,
  applySpec,
  assoc,
  both,
  call,
  chain,
  complement,
  concat,
  cond,
  constructN,
  converge,
  defaultTo,
  eqProps,
  filter,
  flip,
  gte,
  has,
  head,
  identity,
  ifElse,
  invoker,
  is,
  isEmpty,
  isNotNil,
  juxt,
  lt,
  map,
  mergeLeft,
  mergeRight,
  nth,
  nthArg,
  o,
  objOf,
  otherwise,
  pair,
  path,
  pathEq,
  pathOr,
  pipe,
  prepend,
  prop,
  propEq,
  reduce,
  reject,
  replace,
  tryCatch,
  unapply,
  unary,
  uncurryN,
  uniq,
  unless,
  useWith,
  when,
  zipObj,
} from 'ramda'

import { CHARACTER_OPS } from './characters.js'
import {
  answered,
  fail,
  failing,
  promised,
  railway,
  remember,
  resolved,
  storeAt,
  succeed,
} from './fp.js'

export const RC2 = 'https://rc2.goonfleet.com'

export const READS = {
  listCitadels: '/api/citadels',
  listMetenoxes: '/api/metenoxes',
  listActiveTasks: '/api/tasks/active',
  listMoonExtractions: '/api/moon_extractions',
}

export const CLAIM = '/api/tasks/cit_fuel'

// ---------- origins ----------

// "http://localhost/*" → URL, or null when it is not one.
const parse = tryCatch(pipe(replace('/*', '/'), constructN(1, URL)), always(null))

// origin → pattern → does the pattern let the origin in? A pattern without a
// port matches any port.
const fits = pipe(
  juxt([
    unary(eqProps('protocol')),
    unary(eqProps('hostname')),
    pipe(unary(eqProps('port')), pair(propEq('', 'port')), anyPass),
  ]),
  prepend(isNotNil),
  allPass,
)

// Match an origin such as "http://localhost:5173" against manifest patterns
// such as "http://localhost/*".
export const originAllowed = both(
  pipe(nthArg(1), is(String)),
  useWith(both(pipe(nthArg(1), isNotNil), flip(uncurryN(2, pipe(fits, any)))), [map(parse), parse]),
)

// ---------- ids ----------

export const validIds = allPass([
  is(Array),
  complement(isEmpty),
  pipe(prop('length'), gte(50)),
  all(allPass([Number.isSafeInteger, lt(0)])),
])

// ---------- reads ----------

const GET = { method: 'GET', credentials: 'include', headers: { accept: 'application/json' } }

// (deps, path) → the answer of RC2 to a GET of the path.
const read = pipe(
  unapply(identity),
  promised(converge(invoker(2, 'fetch'), [pipe(nth(1), concat(RC2)), always(GET), head])),
  andThen(answered('not logged in to RC2', 'RC2')),
  otherwise(failing(0, 'cannot reach RC2')),
)

// ---------- claims ----------

// What the confirmation window lists for one structure. The names come from
// RC2 through the extension, not from the site, so that a bug on the site
// cannot show one name and claim another structure.
export const claimItem = applySpec({
  id: prop('item_id'),
  name: pipe(converge(defaultTo, [prop('item_id'), prop('structure_name')]), String),
  type: pipe(pathOr('', ['type', 'type_name']), String),
  region: pipe(pathOr('', ['solar_system', 'region', 'region_name']), String),
})

// id → the request of one claim.
const claimRequest = applySpec({
  method: always('POST'),
  credentials: always('include'),
  headers: always({ accept: 'application/json', 'content-type': 'application/json' }),
  body: pipe(objOf('id'), JSON.stringify),
})

// response → the outcome of one claim, without its id.
const claimed = ifElse(
  prop('ok'),
  applySpec({ ok: T, status: prop('status') }),
  pipe(
    prop('status'),
    applySpec({ ok: F, status: identity, error: pipe(String, concat('RC2 answered ')) }),
  ),
)

// deps → id → the outcome of one claim.
const claimOne = converge(andThen, [
  pipe(nthArg(1), objOf('id'), mergeRight),
  pipe(
    unapply(identity),
    promised(
      converge(invoker(2, 'fetch'), [always(RC2 + CLAIM), pipe(nth(1), claimRequest), head]),
    ),
    andThen(claimed),
    otherwise(always({ ok: false, status: 0, error: 'cannot reach RC2' })),
  ),
])

// fn → id → outcomes → a Promise of the outcomes with fn(id) at the end.
// fn(id) runs only when this is called, so only after the claim before it.
const thenClaim = converge(pipe, [
  always(always),
  unary(o),
  always(pair(unary(flip(append)))),
  always(converge(andThen)),
])

// fn → ids → one fn(id) at a time, in order: a Promise of all the outcomes.
const inSequence = pipe(thenClaim, pair(identity), useWith(flip(andThen)), reduce(__, resolved([])))

// context → id → is it a structure in RC2? / its row.
const knownIn = pipe(prop('rows'), flip(invoker(1, 'has')))
const rowIn = pipe(prop('rows'), flip(invoker(1, 'get')))

// The answer of /api/citadels → the structures by id.
const rowsOf = pipe(
  prop('data'),
  unless(is(Array), always([])),
  map(juxt([prop('item_id'), identity])),
  constructN(1, Map),
)

const NO_SUCH = 'no such structure in RC2'

// (ids, deps) → claim: read the structures from RC2, let the pilot confirm in
// the window of the extension, then send one claim at a time. An id that is
// not a structure in RC2 is not sent.
const claim = railway([
  pipe(unapply(zipObj(['ids', 'deps'])), resolved),
  converge(andThen, [
    pipe(storeAt('rows'), o(__, rowsOf), ifElse(prop('ok'), __, identity)),
    converge(read, [prop('deps'), always(READS.listCitadels)]),
  ]),
  pipe(
    chain(assoc('known'), converge(filter, [knownIn, prop('ids')])),
    when(pipe(prop('known'), isEmpty), failing(404, NO_SUCH)),
  ),
  converge(andThen, [
    pipe(always, ifElse(identity, __, failing(499, 'the pilot cancelled the claim'))),
    promised(
      converge(invoker(1, 'confirm'), [
        converge(map, [pipe(rowIn, o(claimItem)), prop('known')]),
        prop('deps'),
      ]),
    ),
  ]),
  remember('sent', converge(call, [pipe(prop('deps'), claimOne, inSequence), prop('known')])),
  pipe(
    converge(concat, [
      prop('sent'),
      pipe(
        converge(reject, [knownIn, prop('ids')]),
        map(pipe(objOf('id'), mergeLeft(fail(404, NO_SUCH)))),
      ),
    ]),
    succeed,
  ),
])

// ---------- messages ----------

const op = path(['message', 'op'])
const opIn = pipe(flip(has), both(is(String)), o(__, op))
const opFrom = pipe(flip(prop), o(__, op))

// (message, sender, deps) → the answer. message: { op, ids? }. sender: the
// chrome.runtime.MessageSender. deps: { fetch, allowed, confirm, ... } where
// allowed is the list of permitted origin patterns, and confirm(items) opens
// the confirmation window and resolves true only when the pilot clicks Claim
// there.
export const handle = pipe(
  unapply(zipObj(['message', 'sender', 'deps'])),
  promised(
    cond([
      [
        complement(
          converge(originAllowed, [path(['deps', 'allowed']), path(['sender', 'origin'])]),
        ),
        failing(403, 'origin not permitted'),
      ],
      [opIn(READS), converge(read, [prop('deps'), opFrom(READS)])],
      [
        pathEq('claimTasks', ['message', 'op']),
        ifElse(
          pipe(path(['message', 'ids']), validIds),
          converge(claim, [pipe(path(['message', 'ids']), uniq), prop('deps')]),
          failing(400, 'invalid task id'),
        ),
      ],
      [opIn(CHARACTER_OPS), converge(call, [opFrom(CHARACTER_OPS), prop('deps'), prop('message')])],
      [T, failing(400, 'unknown operation')],
    ]),
  ),
)
