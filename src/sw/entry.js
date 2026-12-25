// The entry of dist/sw.js. The build bundles it with Ramda and replaces
// __VERSION__ and __FILES__ (see vite.config.js).
/* global __VERSION__, __FILES__ */
import { installWorker } from './worker.js'

installWorker(
  { self, caches, fetch: (request) => fetch(request) },
  { version: __VERSION__, files: __FILES__ },
)
