// The combinators the extension is made of. No function here names its data.
//
// A "railway" is a pipe of steps over a context object. A step gives the next
// context, or an answer ({ ok, ... }); the first answer goes to the end of the
// line and the steps after it do not run. A context never has an `ok` key.
//
// Look out for the arity of converge: it takes the largest arity of its
// branches, so a curried branch of arity 2 makes the result wait for a second
// argument. Such branches go through unary.

import {
  __,
  always,
  andThen,
  assoc,
  bind,
  concat,
  converge,
  equals,
  flip,
  has,
  identity,
  ifElse,
  invoker,
  mergeRight,
  nthArg,
  o,
  objOf,
  otherwise,
  pair,
  partial,
  pipe,
  pipeWith,
  prop,
  props,
  thunkify,
  toString,
  tryCatch,
  unapply,
  unary,
  useWith,
  zipObj,
} from 'ramda'

// x → Promise of x, and error → rejected Promise.
export const resolved = bind(Promise.resolve, Promise)
export const rejected = bind(Promise.reject, Promise)

// A unary function that can throw, or give a plain value, becomes one that
// always gives a Promise.
export const promised = pipe(o(resolved), flip(tryCatch)(rejected))

// (status, error) → { ok: false, status, error }
export const fail = pipe(unapply(zipObj(['status', 'error'])), mergeRight({ ok: false }))

// The same answer as fail, made fresh each time it is asked for.
export const failing = thunkify(fail)

// data → { ok: true, data }
export const succeed = pipe(objOf('data'), mergeRight({ ok: true }))

// Each step of the railway runs only while the value is not yet an answer.
export const railway = pipeWith(useWith(andThen, [ifElse(has('ok'), identity), identity]))

// key → value → context → the context with value at key.
export const storeAt = pipe(assoc, flip, unary)

// (key, fn) → context → the context with fn(context) at key, once it resolves.
export const remember = useWith(pipe(pair, converge(andThen)), [storeAt, promised])

// (key, onError, fn) → like remember, but a rejection becomes onError's answer.
export const attempt = useWith(
  converge(converge, [
    pipe(nthArg(1), partial(pipe, [andThen])),
    pipe(unapply(identity), props([0, 2])),
  ]),
  [storeAt, otherwise, promised],
)

// (unauthorized, service) → status → the reason for a status that is not ok.
const reasonFor = useWith(ifElse(equals(401)), [
  always,
  pipe(flip(concat)(' answered '), concat, flip(o)(toString)),
])

// (unauthorized, service) → response → the answer of an HTTP service: its
// JSON on success, else its status and a reason. unauthorized is the reason
// for a 401.
export const answered = pipe(
  reasonFor,
  pair(identity),
  converge(fail),
  o(__, prop('status')),
  ifElse(prop('ok'), pipe(invoker(0, 'json'), andThen(succeed))),
)
