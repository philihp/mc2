// Build the unpacked extension into dist-extension/.
// MC_ORIGIN sets the permitted site origin (default https://mc2.edencom.link).
// --dev also permits http://localhost/* for development builds.
// --store makes the package for the Chrome Web Store: no localhost, no "key"
// (the store gives the extension its own ID), and dist-extension.zip.
// panel.js, the content script, has no imports and is copied as it is.
// The two scripts, worker.js and confirm.js, are bundled with Ramda by Vite,
// not minified, so that a reviewer can read them. Ramda goes into a shared
// chunk that both import. The other files are copied as they are.
import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'

const origin = (process.env.MC_ORIGIN ?? 'https://mc2.edencom.link').replace(/\/+$/, '')
const dev = process.argv.includes('--dev')
const store = process.argv.includes('--store')
if (dev && store) throw new Error('use --dev or --store, not both')
const out = new URL('../dist-extension/', import.meta.url)
const src = new URL('../extension/', import.meta.url)

rmSync(out, { recursive: true, force: true })
mkdirSync(out, { recursive: true })
readdirSync(src)
  .filter((file) => file !== 'manifest.json' && (!file.endsWith('.js') || file === 'panel.js'))
  .forEach((file) => cpSync(new URL(file, src), new URL(file, out), { recursive: true }))

const ENTRIES = ['worker', 'confirm']
await build({
  configFile: false,
  logLevel: 'warn',
  build: {
    outDir: fileURLToPath(out),
    emptyOutDir: false,
    minify: false,
    modulePreload: false,
    copyPublicDir: false,
    rollupOptions: {
      input: Object.fromEntries(
        ENTRIES.map((name) => [name, fileURLToPath(new URL(`${name}.js`, src))]),
      ),
      preserveEntrySignatures: 'strict',
      output: {
        format: 'es',
        entryFileNames: '[name].js',
        chunkFileNames: '[name].js',
        manualChunks: (id) => (id.includes('/node_modules/ramda/') ? 'ramda' : undefined),
        comments: false,
      },
    },
  },
})

const manifest = JSON.parse(readFileSync(new URL('manifest.json', src)))
const matches = [`${origin}/*`, ...(dev ? ['http://localhost/*'] : [])]
manifest.externally_connectable.matches = matches
manifest.content_scripts.forEach((script) => (script.matches = matches))
manifest.web_accessible_resources.forEach((resource) => (resource.matches = matches))
if (dev) manifest.name += ' (development)'
if (store) delete manifest.key
writeFileSync(new URL('manifest.json', out), `${JSON.stringify(manifest, null, 2)}\n`)
console.log(`dist-extension/ built for ${manifest.externally_connectable.matches.join(', ')}`)

if (store) {
  const zip = new URL('../dist-extension.zip', import.meta.url)
  rmSync(zip, { force: true })
  execFileSync('zip', ['-r', '-X', '-q', fileURLToPath(zip), '.', '-x', 'icons/icon.svg'], {
    cwd: fileURLToPath(out),
  })
  console.log('dist-extension.zip is ready for the Chrome Web Store')
}
