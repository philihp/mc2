// The claim panel. The worker shows it at the top of the site's page, as a
// frame of the extension (or, if it cannot, in a window of its own). The site
// cannot read or press anything in a frame of the extension. RC2 text goes in
// as text, never as HTML.
//
// In a frame, Claim is on only while Chrome says that the frame is fully
// visible (IntersectionObserver v2) and has been for VISIBLE_MS, so that the
// site cannot hide the panel under something and get a click through it.
//
// The DOM glue, in the same tacit style as the rest of the extension. The two
// mutable flags are whether the claim is shown and whether the frame is seen.
import {
  __,
  all,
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
  not,
  partial,
  objOf,
  path,
  pipe,
  prop,
  propEq,
  propOr,
  props,
  tap,
  thunkify,
  unapply,
  useWith,
  values,
  when,
} from 'ramda'

const VISIBLE_MS = 500

const request = location.hash.slice(1)
const $ = bind(document.getElementById, document)
const element = bind(document.createElement, document)
const send = bind(chrome.runtime.sendMessage, chrome.runtime)
const later = bind(setTimeout, globalThis)

// While this page is open the claim waits. When it goes (the pilot closes the
// window, or the site takes the frame away), the worker cancels the claim.
chrome.runtime.connect({ name: request })

// (id, props) → the element with that id, with the props set on it.
const setOn = useWith(binary(Object.assign), [$, identity])

// confirmed → tell the worker, then close the window. A frame has no window
// of its own to close: the worker takes it away.
const answer = pipe(
  objOf('confirmed'),
  mergeRight({ type: 'answer', request }),
  send,
  invoker(1, 'finally')(bind(window.close, window)),
)
const cancel = thunkify(answer)(false)

// ---------- Claim on or off ----------

// Claim is on when both are true. A window of its own is always seen.
const state = { shown: false, seen: window.top === window }
const gate = pipe(always(state), values, all(Boolean), not, objOf('disabled'), setOn('claim'))
const mark = (key) => pipe(objOf(key), partial(Object.assign, [state]), gate)

// What Chrome said last: is the frame fully visible? A Chrome with no
// isVisible counts as visible.
const visible = { now: false }
const visibleIn = pipe(last, propOr(true, 'isVisible'), equals(true))

// visible → seen at once when hidden, VISIBLE_MS later when still visible.
const onVisible = ifElse(
  identity,
  thunkify(later)(pipe(always(visible), prop('now'), mark('seen')), VISIBLE_MS),
  mark('seen'),
)

// Chrome checks the Claim button itself: all of it in view, nothing over it,
// no opacity, filter or transform from the page.
const seenBy = pipe(
  visibleIn,
  tap(pipe(objOf('now'), partial(Object.assign, [visible]))),
  onVisible,
)
const watch = () =>
  new IntersectionObserver(seenBy, { trackVisibility: true, delay: 100, threshold: [1] }).observe(
    $('claim'),
  )
when(always(window.top !== window && typeof IntersectionObserver !== 'undefined'), watch)(null)

// ---------- height ----------

// Tell the worker how tall the panel is, so that the frame fits it. The first
// height also slides the panel in, so it goes out after the list is complete.
const resize = pipe(
  always(document.body),
  prop('offsetHeight'),
  objOf('height'),
  mergeRight({ type: 'resize', request }),
  send,
)
// Chrome does not run observers in a frame that is out of view, so the first
// height goes out by itself.
const fit = () => {
  resize()
  new ResizeObserver(resize).observe(document.body)
}

// ---------- the claim ----------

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
    thunkify(mark('shown'))(true),
  ]),
)

send({ type: 'get', request }).then(show).then(fit)

$('claim').addEventListener('click', thunkify(answer)(true))
$('cancel').addEventListener('click', cancel)
$('close').addEventListener('click', cancel)
document.addEventListener('keydown', when(propEq('Escape', 'key'), cancel))
