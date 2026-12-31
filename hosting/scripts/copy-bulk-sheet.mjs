/*
 * Copies the built Bulk edit sheet into public/bulk-edit/, where the Masters page
 * loads it the first time Bulk edit is opened. The sheet itself is made, tested and
 * built in C:\AMAZON\bulk-edit-sheet (npm run build there); run `npm run bulk-sheet`
 * here after building a new one.
 *
 * Errors: a missing file stops the copy loudly, so a half copy is never taken for a good one.
 */
import { copyFileSync, mkdirSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const BUILT = pathToFileURL('C:/AMAZON/bulk-edit-sheet/dist/')
const OUT = new URL('../../frontend/public/bulk-edit/', import.meta.url)

mkdirSync(OUT, { recursive: true })
for (const file of ['bulk-edit-sheet.js', 'bulk-edit-sheet.css', 'LICENCES.txt']) {
  copyFileSync(new URL(file, BUILT), new URL(file, OUT))
  console.log(`bulk edit: copied ${file}`)
}
