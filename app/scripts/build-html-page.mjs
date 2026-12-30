/*
 * Makes html-page/Ridhi ERP 2.0.html: the whole page with its lists in one file, to send by mail or
 * WhatsApp and open with a double-click (Ravi, 24 Dec). Everything beside the page is packed inside it,
 * and unpacked in the browser before the page starts. Run `npm run html-page`.
 *
 * Errors: a failed step stops it loudly. A page that cannot start, or stops while drawing, says what to do
 * instead of staying blank.
 */
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { APP, makeSharedFolder } from './sharedFolder.mjs'

const FOLDER = join(APP, 'node_modules/.html-page')
const OUT = join(APP, 'html-page')
const EVERYTHING_INSIDE = 100_000_000

await makeSharedFolder({
  out: FOLDER,
  buildSettings: { VITE_PAGE_STAMP: `-${Date.now()}` },
  buildOptions: { assetsInlineLimit: EVERYTHING_INSIDE, rolldownOptions: { output: { codeSplitting: false } } },
})

const files = readdirSync(FOLDER, { recursive: true }).map((name) => name.replaceAll('\\', '/')).filter((name) => statSync(join(FOLDER, name)).isFile())
const read = (name) => readFileSync(join(FOLDER, name), 'utf8')
const only = (ending) => {
  const found = files.filter((name) => name.startsWith('assets/') && name.endsWith(ending))
  if (found.length !== 1) throw new Error(`One ${ending} file was expected in the page, not ${found.length}.`)
  return found[0]
}
const [start, styles] = [only('.js'), only('.css')]
const packed = files.filter((name) => /^(hairline|bulk-edit|shared-data)\//.test(name)).concat(start)
const TYPES = { js: 'text/javascript', css: 'text/css', json: 'application/json', txt: 'text/plain' }

const pack = Object.fromEntries(packed.map((name) => [name, { type: TYPES[name.split('.').pop()], data: gzipSync(read(name), { level: 9 }).toString('base64') }]))
const icon = `data:image/svg+xml;base64,${Buffer.from(read('favicon.svg')).toString('base64')}`

/* runs in the browser */
async function unpackAndStart(start) {
  const pack = JSON.parse(document.getElementById('files').textContent)
  const root = document.getElementById('root')
  const sayHowToOpen = () => { root.textContent = 'This page cannot open in this view. Save the file on your computer, then open it with Chrome or Edge.' }
  const isList = (name) => name.startsWith('shared-data/')
  const unpack = async ({ data }) => {
    const bytes = Uint8Array.from(atob(data), (letter) => letter.charCodeAt(0))
    return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text()
  }
  const run = (src, type) => new Promise((resolve, reject) => {
    document.head.append(Object.assign(document.createElement('script'), { src, type, onload: resolve, onerror: () => reject(new Error('A part of the page did not start.')) }))
  })
  try {
    const files = await Promise.all(Object.entries(pack).map(async ([name, file]) => ({ name, type: file.type, text: await unpack(file) })))
    window.listsInPage = Object.fromEntries(files.filter(({ name }) => isList(name)).map(({ name, text }) => [name.slice('shared-data/'.length, -'.json'.length), text]))
    window.filesInPage = Object.fromEntries(files.filter(({ name }) => !isList(name)).map(({ name, type, text }) => [name, URL.createObjectURL(new Blob([text], { type }))]))
    window.addEventListener('error', () => setTimeout(() => { if (root.childElementCount === 0) sayHowToOpen() }))
    await run(window.filesInPage['hairline/kernel.js'], 'text/javascript')
    await run(window.filesInPage[start], 'module')
  } catch (error) {
    console.error('The page could not start.', error)
    sayHowToOpen()
  }
}

const page = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <link rel="icon" type="image/svg+xml" href="${icon}" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Ridhi Block Print — ERP 2.0</title>
    <style>${read(styles).replaceAll('</style', '<\\/style')}</style>
  </head>
  <body>
    <div id="root"><p style="font:16px sans-serif;padding:24px">Opening ERP 2.0…</p></div>
    <script type="application/json" id="files">${JSON.stringify(pack)}</script>
    <script>(${unpackAndStart})(${JSON.stringify(start)})</script>
  </body>
</html>
`
mkdirSync(OUT, { recursive: true })
writeFileSync(join(OUT, 'Ridhi ERP 2.0.html'), page)
console.log(`Ridhi ERP 2.0.html: ${(Buffer.byteLength(page) / 1e6).toFixed(1)} MB`)
