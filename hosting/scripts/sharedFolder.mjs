/*
 * Makes a folder with this page for other people: the SKUs, BOMs and fabrics as the live ERP has them now
 * (reading only), the vendors' names, types and states from the private copy, and no database address or key.
 *
 * Errors: anything that fails, or a private detail found in the finished folder, stops it loudly and
 * the folder is not to be given to anyone.
 */
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'
import { loadLiveRows } from '../../database/masters/liveData.ts'
import { SHARED_LIST_IDS, sharedVendorRow } from '../../database/masters/sharedCopy.ts'

export const APP = fileURLToPath(new URL('../..', import.meta.url))
const ABOUT = 'An ERP for a block-print home textile maker. The Masters section lists SKUs, BOMs and fabrics in filterable tables with an edit card, an Excel-like bulk edit sheet and Excel downloads. Changes stay in the viewer’s own browser. White with soft colours.'

const settings = Object.fromEntries(readFileSync(join(APP, '.env.local'), 'utf8').split(/\r?\n/).filter((line) => line.includes('='))
  .map((line) => [line.slice(0, line.indexOf('=')).trim(), line.slice(line.indexOf('=') + 1).trim().replace(/^["']|["']$/g, '')]))
const config = { url: settings.VITE_SUPABASE_URL, key: settings.VITE_SUPABASE_PUBLISHABLE_KEY }

/* `out`: the folder to make. `buildSettings` and `buildOptions` go to Vite. */
export async function makeSharedFolder({ out, buildSettings = {}, buildOptions = {} }) {
  const lists = await Promise.all(SHARED_LIST_IDS.map(async (id) => [id, (await loadLiveRows(id, config, fetchOrPrivateFile)).rows]))
  const vendors = (await loadLiveRows('vendors', config, fetchOrPrivateFile)).rows.map(sharedVendorRow)
  await buildPage(out, buildSettings, buildOptions)
  writeLists(out, [...lists, ['vendors', vendors]])
  stopIfPrivate(out)
}

function fetchOrPrivateFile(url, init) {
  if (!url.startsWith('/private-data/')) return fetch(url, init)
  return Promise.resolve({ ok: true, status: 200, json: async () => JSON.parse(readFileSync(join(APP, url), 'utf8')) })
}

/* the empty address and key take the place of those in .env.local */
async function buildPage(out, buildSettings, buildOptions) {
  Object.assign(process.env, { VITE_SHARED_COPY: 'yes', VITE_SHARED_SINCE: new Date().toISOString(), VITE_SUPABASE_URL: '', VITE_SUPABASE_PUBLISHABLE_KEY: '', ...buildSettings })
  await build({ root: APP, base: './', logLevel: 'warn', build: { chunkSizeWarningLimit: 5000, ...buildOptions, outDir: out, emptyOutDir: true } })
  const page = join(out, 'index.html')
  writeFileSync(page, readFileSync(page, 'utf8').replace('</title>', `</title>\n    <meta name="claude:search" content="${ABOUT}" />`))
}

function writeLists(out, lists) {
  mkdirSync(join(out, 'shared-data'), { recursive: true })
  const copiedAt = new Date().toISOString()
  for (const [id, rows] of lists) {
    writeFileSync(join(out, 'shared-data', `${id}.json`), `{"copiedAt":"${copiedAt}","rows":[\n${rows.map((row) => JSON.stringify(row)).join(',\n')}\n]}`)
    console.log(`${id}: ${rows.length} rows`)
  }
}

/* The last look before anything leaves this PC. */
function stopIfPrivate(out) {
  const { vendors } = JSON.parse(readFileSync(join(APP, 'private-data/vendors.json'), 'utf8'))
  const details = vendors.flatMap((v) => [v.phone, v.email, v.gstin, v.pan, v.address]).flatMap((d) => [d, String(d ?? '').replace(/\D/g, '')])
  const secrets = [config.key, new URL(config.url).host, ...details].filter((secret) => String(secret ?? '').length >= 8)
  const files = readdirSync(out, { recursive: true }).map((name) => join(out, name)).filter((file) => statSync(file).isFile())
  for (const file of files) {
    const text = readFileSync(file, 'utf8')
    if (secrets.some((secret) => text.includes(secret))) throw new Error(`${file} holds a private detail. Do not publish this folder.`)
  }
  console.log(`${files.length} files checked against ${secrets.length} private details: none found`)
}
