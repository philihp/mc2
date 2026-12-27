// The character operations of the extension: the pilot's Edencom Link
// account. Edencom Link reads the characters from EVE; the extension never
// talks to EVE itself. The token stays in the storage of the extension. The
// site gets only the character data.
//
// deps: { fetch, storage: { get(key), set(key, value), remove(key) },
//         authFlow(url) → the redirect URL, redirect(path) → the callback URL,
//         now() }
//
// No function here names its data. The combinators are in fp.js.

import {
  T,
  __,
  mergeLeft,
  o,
  always,
  andThen,
  applySpec,
  applyTo,
  apply,
  bind,
  complement,
  concat,
  cond,
  constructN,
  converge,
  equals,
  identity,
  invoker,
  nAry,
  not,
  objOf,
  otherwise,
  path,
  pipe,
  prop,
  replace,
  slice,
  tryCatch,
  unary,
  when,
} from 'ramda'

import { answered, attempt, failing, promised, railway, remember, resolved, succeed } from './fp.js'

export const EDENCOM = 'https://edencom.link'

// bytes → base64url text, with no padding.
const b64url = pipe(
  constructN(1, Uint8Array),
  apply(String.fromCharCode),
  btoa,
  replace(/\+/g, '-'),
  replace(/\//g, '_'),
  replace(/=+$/, ''),
)

// () → 32 random characters.
const randomState = pipe(
  always(32),
  constructN(1, Uint8Array),
  bind(crypto.getRandomValues, crypto),
  b64url,
  slice(0, 32),
)

// url → the answer in the fragment of the Edencom Link callback.
const paramsOf = tryCatch(
  pipe(constructN(1, URL), prop('hash'), slice(1, Infinity), constructN(1, URLSearchParams)),
  nAry(0, constructN(0, URLSearchParams)),
)

const param = invoker(1, 'get')
const paramOf = pipe(param, o(__, prop('params')))

// ---------- Edencom Link ----------

// context → the URL of the connect page of Edencom Link.
const connectUrl = pipe(
  applySpec({
    redirect_uri: pipe(path(['deps', 'redirect']), applyTo('edencom')),
    state: prop('state'),
  }),
  constructN(1, URLSearchParams),
  String,
  concat(`${EDENCOM}/account/connect/mission-control?`),
)

const edencomConnect = railway([
  pipe(applySpec({ deps: identity, state: randomState }), resolved),
  attempt(
    'params',
    failing(499, 'the pilot closed the Edencom Link window'),
    pipe(converge(invoker(1, 'authFlow'), [connectUrl, prop('deps')]), andThen(paramsOf)),
  ),
  cond([
    [
      converge(complement(equals), [paramOf('state'), prop('state')]),
      failing(400, 'the answer of Edencom Link does not match'),
    ],
    [paramOf('error'), failing(403, 'the pilot did not connect Edencom Link')],
    [pipe(paramOf('token'), not), failing(502, 'Edencom Link sent no token')],
    [T, identity],
  ]),
  pipe(
    converge(invoker(2, 'set')('edencom'), [
      applySpec({ token: paramOf('token'), connectedAt: pipe(prop('deps'), invoker(0, 'now')) }),
      path(['deps', 'storage']),
    ]),
    resolved,
    andThen(always(succeed({ connected: true }))),
  ),
])

// context → the request for the character data.
const statusRequest = pipe(
  path(['saved', 'token']),
  concat('Bearer '),
  objOf('authorization'),
  mergeLeft({ accept: 'application/json' }),
  objOf('headers'),
)

const edencomCharacters = railway([
  pipe(objOf('deps'), resolved),
  remember('saved', pipe(path(['deps', 'storage']), invoker(1, 'get')('edencom'))),
  when(pipe(path(['saved', 'token']), not), failing(401, 'Edencom Link is not connected')),
  pipe(
    promised(
      converge(invoker(2, 'fetch'), [
        always(`${EDENCOM}/api/character/status`),
        statusRequest,
        prop('deps'),
      ]),
    ),
    andThen(answered('Edencom Link refused the token', 'Edencom Link')),
    otherwise(failing(0, 'cannot reach Edencom Link')),
  ),
])

const edencomDisconnect = pipe(
  prop('storage'),
  invoker(1, 'remove')('edencom'),
  resolved,
  andThen(always(succeed({ connected: false }))),
)

// op → (deps, message) → answer
export const CHARACTER_OPS = {
  edencomConnect: unary(edencomConnect),
  edencomCharacters: unary(edencomCharacters),
  edencomDisconnect: unary(edencomDisconnect),
}
