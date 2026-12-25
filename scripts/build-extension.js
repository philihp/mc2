// Build the unpacked extension into dist-extension/.
// MC_ORIGIN sets the permitted site origin (default https://mc2.edencom.link).
// --dev also permits http://localhost/* for development builds.
// --store makes the package for the Chrome Web Store: no localhost, no "key"
// (the store gives the extension its own ID), and dist-extension.zip.
// MC_EVE_CLIENT_ID sets the client ID of the EVE developer application.
import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const origin = (process.env.MC_ORIGIN ?? 'https://mc2.edencom.link').replace(/\/+$/, '')
const dev = process.argv.includes('--dev')
const store = process.argv.includes('--store')
if (dev && store) throw new Error('use --dev or --store, not both')
const out = new URL('../dist-extension/', import.meta.url)
const src = new URL('../extension/', import.meta.url)

rmSync(out, { recursive: true, force: true })
mkdirSync(out, { recursive: true })
readdirSync(src)
  .filter((file) => file !== 'manifest.json')
  .forEach((file) => cpSync(new URL(file, src), new URL(file, out), { recursive: true }))
if (process.env.MC_EVE_CLIENT_ID)
  writeFileSync(
    new URL('config.js', out),
    `export const EVE_CLIENT_ID = ${JSON.stringify(process.env.MC_EVE_CLIENT_ID)}\n`,
  )

const manifest = JSON.parse(readFileSync(new URL('manifest.json', src)))
manifest.externally_connectable.matches = [`${origin}/*`, ...(dev ? ['http://localhost/*'] : [])]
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
