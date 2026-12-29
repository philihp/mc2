import { execSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { build, defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// A strict Content Security Policy for the built site. No third-party scripts,
// fonts or analytics, and no network connections at all: the site talks to RC2
// only through the extension. The dev server needs inline scripts for hot
// reload, so the policy goes into the build only.
const CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self'",
  "worker-src 'self'",
  "manifest-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ')

const csp = () => ({
  name: 'mission-control-csp',
  apply: 'build',
  transformIndexHtml: (html) =>
    html.replace(
      '<head>',
      `<head>\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />`,
    ),
})

// The page stays blank until its script has set the saved colors, so that a
// dark scheme does not open with a white flash. Vite removes this attribute
// from the script tag of the source, so it goes in after Vite.
const blockRender = () => ({
  name: 'mission-control-block-render',
  apply: 'build',
  transformIndexHtml: {
    order: 'post',
    handler: (html) =>
      html.replace('<script type="module"', '<script type="module" blocking="render"'),
  },
})

// After the build: list every file of dist/, hash them for the version, and
// bundle src/sw/entry.js with Ramda into dist/sw.js. The files are sorted, so
// the same build makes the same worker.
const walk = (dir) =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    return statSync(path).isDirectory() ? walk(path) : [path]
  })

const serviceWorker = () => {
  let outDir = 'dist'
  return {
    name: 'mission-control-service-worker',
    apply: 'build',
    configResolved: (config) => {
      outDir = config.build.outDir
    },
    closeBundle: async () => {
      const files = walk(outDir)
        .map((path) => relative(outDir, path).split(sep).join('/'))
        .filter((f) => f !== 'sw.js')
        .sort()
      const hash = createHash('sha256')
      files.forEach((f) => hash.update(f).update(readFileSync(join(outDir, f))))
      const version = hash.digest('hex').slice(0, 12)
      const [bundle] = [].concat(
        await build({
          configFile: false,
          logLevel: 'warn',
          define: { __VERSION__: JSON.stringify(version), __FILES__: JSON.stringify(files) },
          build: {
            write: false,
            minify: true,
            lib: { entry: 'src/sw/entry.js', formats: ['iife'], name: 'missionControlWorker' },
          },
        }),
      )
      writeFileSync(join(outDir, 'sw.js'), bundle.output[0].code)
    },
  }
}

// The commit of this build: Vercel gives it, and a local build asks git. A
// build with neither (a copy of the files with no git) has no commit.
const gitSha = () => {
  try {
    return execSync('git rev-parse HEAD', {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim()
  } catch {
    return 'unknown'
  }
}
const commitSha = () => process.env.VERCEL_GIT_COMMIT_SHA ?? gitSha()

export default defineConfig({
  // The home page shows when it was built and from which commit.
  define: {
    __BUILD_TIME__: JSON.stringify(new Date().toISOString()),
    __COMMIT_SHA__: JSON.stringify(commitSha()),
  },
  plugins: [react(), csp(), blockRender(), serviceWorker()],
  worker: { format: 'es' },
  build: {
    sourcemap: false,
    // Two pages: the app at / and the landing page at /welcome/.
    rollupOptions: { input: { main: 'index.html', welcome: 'welcome/index.html' } },
  },
})
