import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { serviceWorkerSource } from './src/sw/source.js'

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

// After the build: list every file of dist/, hash them for the version, and
// write dist/sw.js. The files are sorted, so the same build makes the same
// worker.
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
    closeBundle: () => {
      const files = walk(outDir)
        .map((path) => relative(outDir, path).split(sep).join('/'))
        .filter((f) => f !== 'sw.js')
        .sort()
      const hash = createHash('sha256')
      files.forEach((f) => hash.update(f).update(readFileSync(join(outDir, f))))
      const version = hash.digest('hex').slice(0, 12)
      writeFileSync(join(outDir, 'sw.js'), serviceWorkerSource(files, version))
    },
  }
}

export default defineConfig({
  plugins: [react(), csp(), serviceWorker()],
  worker: { format: 'es' },
  build: {
    sourcemap: false,
    // Two pages: the app at / and the landing page at /welcome/.
    rollupOptions: { input: { main: 'index.html', welcome: 'welcome/index.html' } },
  },
})
