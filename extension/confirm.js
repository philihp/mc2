// The confirmation window of a claim. It belongs to the extension, so the site
// cannot press Claim for the pilot. RC2 text goes in as text, never as HTML.
//
// The DOM glue, in the same tacit style as the rest of the extension.
import {
  __,
  always,
  apply,
  binary,
  bind,
  concat,
  constructN,
  converge,
  equals,
  filter,
  identity,
  ifElse,
  invoker,
  isNil,
  join,
  juxt,
  last,
  map,
  mergeRight,
  objOf,
  path,
  pipe,
  prop,
  props,
  tap,
  thunkify,
  unapply,
  useWith,
} from 'ramda'

const request = location.hash.slice(1)
const $ = bind(document.getElementById, document)
const element = bind(document.createElement, document)
const send = bind(chrome.runtime.sendMessage, chrome.runtime)

// (id, props) → the element with that id, with the props set on it.
const setOn = useWith(binary(Object.assign), [$, identity])

// confirmed → tell the worker, then close the window.
const answer = pipe(
  objOf('confirmed'),
  mergeRight({ type: 'answer', request }),
  send,
  invoker(1, 'finally')(bind(window.close, window)),
)

// (tag, text) → a new element with the text in it.
const cell = useWith(binary(Object.assign), [element, objOf('textContent')])

// item → its row in the table.
const row = pipe(
  juxt([
    pipe(prop('name'), cell('th')),
    pipe(props(['type', 'region']), filter(Boolean), join(' · '), cell('td')),
    pipe(always('tr'), element),
  ]),
  tap(apply(invoker(2, 'append'))),
  last,
)

// entry → "Claim 3 tasks"
const label = pipe(
  path(['items', 'length']),
  converge(unapply(join(' ')), [
    always('Claim'),
    identity,
    ifElse(equals(1), always('task'), always('tasks')),
  ]),
)

const text = objOf('textContent')
const items = $('items')

const show = ifElse(
  isNil,
  juxt([thunkify(setOn)('gone', { hidden: false }), thunkify(setOn)('claim', { hidden: true })]),
  juxt([
    pipe(prop('origin'), constructN(1, URL), prop('host'), text, setOn('origin')),
    pipe(label, concat(__, ' in RC2'), text, setOn('title')),
    pipe(label, text, setOn('claim')),
    pipe(prop('items'), map(row), apply(bind(items.append, items))),
    thunkify(setOn)('claim', { disabled: false }),
  ]),
)

send({ type: 'get', request }).then(show)

$('claim').addEventListener('click', thunkify(answer)(true))
$('cancel').addEventListener('click', thunkify(answer)(false))
