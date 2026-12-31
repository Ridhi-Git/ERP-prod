/*
 * Copies the Hairline drawing engine and the six section drawings into
 * public/hairline/, where the page loads them. The drawings are made and
 * checked in ../drawings (one .js file each); run `npm run drawings` after
 * changing one.
 */
import { copyFileSync, mkdirSync, readdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const SKILL_KERNEL = join(homedir(), '.claude', 'skills', 'hairline-create', 'kernel.js')
const DRAWINGS = new URL('../../drawings/', import.meta.url)
const OUT = new URL('../../frontend/public/hairline/', import.meta.url)
const SECTION_DRAWINGS = ['cabinet', 'pegboard', 'dock', 'rack', 'cardindex', 'columns']

mkdirSync(OUT, { recursive: true })
copyFileSync(SKILL_KERNEL, new URL('kernel.js', OUT))

const present = new Set(readdirSync(DRAWINGS))
for (const name of SECTION_DRAWINGS) {
  const file = `${name}.js`
  if (!present.has(file)) {
    console.warn(`drawings: ${file} is not in ../drawings yet; that section keeps its plain icon`)
    continue
  }
  copyFileSync(new URL(file, DRAWINGS), new URL(file, OUT))
  console.log(`drawings: copied ${file}`)
}
