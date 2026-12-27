// Service worker. Answers messages from the Mission Control site only.
// It never logs RC2 data and never reads or stores cookies or passwords.
//
// The chrome glue, in the same tacit style as the rest of the extension. The
// one mutable thing is the map of claims that wait for the pilot.
import {
  F,
  T,
  __,
  always,
  andThen,
  applySpec,
  applyTo,
  bind,
  both,
  call,
  concat,
  constructN,
  converge,
  curryN,
  filter,
  flip,
  forEach,
  head,
  identity,
  invoker,
  ifElse,
  isNil,
  isNotNil,
  juxt,
  last,
  mergeLeft,
  mergeRight,
  nAry,
  nthArg,
  o,
  objOf,
  otherwise,
  path,
  pathEq,
  pathOr,
  pick,
  pipe,
  prop,
  propEq,
  propOr,
  startsWith,
  tap,
  thunkify,
  unapply,
  unary,
  unless,
  zipObj,
} from 'ramda'

import { handle } from './handler.js'

const allowed = pathOr([], ['externally_connectable', 'matches'], chrome.runtime.getManifest())
const CONFIRM_PAGE = chrome.runtime.getURL('confirm.html')

// The Edencom Link token. Only this worker reads it.
const local = chrome.storage.local
const storage = {
  get: converge(andThen, [unary(prop), invoker(1, 'get')(__, local)]),
  set: pipe(objOf, invoker(1, 'set')(__, local)),
  remove: invoker(1, 'remove')(__, local),
}

// Claims that wait for the pilot: request id → { origin, items, resolve, windowId }.
const pending = new Map()
const lookup = unary(bind(pending.get, pending))
const keep = bind(pending.set, pending)
const forget = unary(bind(pending.delete, pending))

const closeWindow = pipe(invoker(1, 'remove')(__, chrome.windows), otherwise(always(undefined)))

// (request, confirmed) → give the waiting claim its answer, close its window
// and forget it. Nothing when it no longer waits.
const settle = ifElse(
  pipe(nthArg(0), lookup, isNotNil),
  juxt([
    converge(call, [pipe(nthArg(0), lookup, prop('resolve')), nthArg(1)]),
    pipe(nthArg(0), lookup, prop('windowId'), unless(isNil, closeWindow)),
    pipe(nthArg(0), forget),
  ]),
  always(undefined),
)

// (request, window) → remember the window of a claim that still waits.
const noteWindow = ifElse(
  pipe(nthArg(0), lookup, isNotNil),
  converge(keep, [
    nthArg(0),
    converge(flip(mergeRight), [
      pipe(nthArg(1), prop('id'), objOf('windowId')),
      pipe(nthArg(0), lookup),
    ]),
  ]),
  always(undefined),
)

// request → open the confirmation window of the extension for it. A window
// that does not open is a cancel.
const open = converge(otherwise, [
  converge(thunkify(settle), [identity, F]),
  converge(andThen, [
    unary(noteWindow),
    pipe(
      applySpec({
        url: concat(`${CONFIRM_PAGE}#`),
        type: always('popup'),
        width: always(460),
        height: always(560),
      }),
      invoker(1, 'create')(__, chrome.windows),
    ),
  ]),
])

// entry → () → keep it under a new request id and open its window.
const enqueue = converge(pipe, [
  always(nAry(0, bind(crypto.randomUUID, crypto))),
  unary(pipe(flip(keep), tap)),
  always(open),
])

// (origin, items) → opens the confirmation window of the extension. Resolves
// true only when the pilot clicks Claim there. Closing the window is a cancel.
const confirmIn = curryN(
  2,
  pipe(
    unapply(zipObj(['origin', 'items'])),
    mergeRight,
    flip(o)(objOf('resolve')),
    o(pipe(enqueue, call)),
    constructN(1, Promise),
  ),
)

chrome.windows.onRemoved.addListener(
  pipe(
    converge(filter, [
      pipe(unary(propEq(__, 'windowId')), o(__, last)),
      nAry(0, pipe(bind(pending.entries, pending), unary(Array.from))),
    ]),
    forEach(pipe(head, flip(settle)(false))),
  ),
)

// Messages from the confirmation page of this extension only.
const fromConfirmPage = pipe(
  nthArg(1),
  both(propEq(chrome.runtime.id, 'id'), pipe(propOr('', 'url'), startsWith(CONFIRM_PAGE))),
)

// (message, sender, sendResponse) → the items of the claim, or null.
const reply = converge(call, [
  nthArg(2),
  pipe(
    nthArg(0),
    path(['request']),
    lookup,
    ifElse(isNil, always(null), pick(['items', 'origin'])),
  ),
])

// (message, sender, sendResponse) → the pilot's answer to the claim.
const answer = juxt([
  converge(settle, [
    pipe(nthArg(0), path(['request'])),
    pipe(nthArg(0), pathEq(true, ['confirmed'])),
  ]),
  pipe(nthArg(2), applyTo(true)),
])

chrome.runtime.onMessage.addListener(
  pipe(
    ifElse(
      fromConfirmPage,
      juxt([
        ifElse(pipe(nthArg(0), pathEq('get', ['type'])), reply, F),
        ifElse(pipe(nthArg(0), pathEq('answer', ['type'])), answer, F),
      ]),
      F,
    ),
    F,
  ),
)

// sender → what handle may use for a message of that sender.
const depsFor = applySpec({
  fetch: always(invoker(2, 'fetch')(__, __, globalThis)),
  allowed: always(allowed),
  confirm: pipe(prop('origin'), confirmIn),
  storage: always(storage),
  authFlow: always(
    pipe(
      objOf('url'),
      mergeLeft({ interactive: true }),
      invoker(1, 'launchWebAuthFlow')(__, chrome.identity),
    ),
  ),
  redirect: always(invoker(1, 'getRedirectURL')(__, chrome.identity)),
  now: always(thunkify(invoker(0, 'now'))(Date)),
})

chrome.runtime.onMessageExternal.addListener(
  pipe(
    converge(andThen, [
      nthArg(2),
      converge(handle, [nthArg(0), nthArg(1), pipe(nthArg(1), depsFor)]),
    ]),
    T, // the answer comes later
  ),
)
