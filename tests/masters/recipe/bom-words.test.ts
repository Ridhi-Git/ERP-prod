/* The Recipe bucket is called BOM (Ravi, 28 Dec: "change them all"): no screen says recipe any more, while rows kept under the old name still open. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { ALL_MASTERS, masterById } from '../../../frontend/modules/masters/masterList.ts'
import { addButtonLabel } from '../../../frontend/modules/masters/shared/masterShape.ts'
import { knownLists, toDoList } from '../../../frontend/modules/masters/shared/masterChecks.ts'
import type { MasterRow } from '../../../frontend/modules/masters/shared/masterShape.ts'

test('the page is BOM, and is still kept under its old name so nothing saved is lost', () => {
  const bom = masterById('recipe')!
  assert.deepEqual([bom.name, addButtonLabel(bom)], ['BOM', 'New BOM'])
  assert.ok(ALL_MASTERS.every(({ name, about }) => !/recipe/i.test(`${name} ${about}`)))
})

test('the To do list speaks of BOMs, one or many', () => {
  const makeRow = (id: string, size: string): MasterRow => ({ id, isActive: true, accessories: [], values: { sku: id, articleType: 'Pillow', subtype: 'Cover', size } })
  const says = (sizes: string[]) => toDoList(knownLists({ sku: sizes.map((size) => makeRow(size, size)), recipe: [] })).find(({ opens }) => opens === 'recipeGaps')!
  assert.deepEqual([says(['16']).say, says(['16', '18']).say, says(['16']).button], ['product has no BOM', 'products have no BOM', 'Add BOMs'])
})

/* Words a person reads: text with a space or capital in quotes, or between tags. Names in the code (recipe, recipeGaps, erp-recipe-gaps) and comments are not. */
test('no screen file has the word recipe in anything a person reads', () => {
  const folder = join(import.meta.dirname, '../../../frontend')
  const files = readdirSync(folder, { recursive: true, encoding: 'utf8' }).filter((name) => /\.tsx?$/.test(name))
  assert.ok(files.length > 50)
  const shown = files.flatMap((name) => {
    const code = readFileSync(join(folder, name), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^import .*$/gm, '')
    const words = [...code.matchAll(/'([^'\n]*)'|"([^"\n]*)"|`([^`]*)`|>([^<>{}\n]+)</g)].map((found) => found.slice(1).find(Boolean) ?? '')
    return words.filter((said) => /\brecipes?\b/i.test(said.replace(/\$\{[^}]*\}/g, '')) && /\s|Recipe/.test(said) && !/^erp-/.test(said)).map((said) => `${name}: ${said}`)
  })
  assert.deepEqual(shown, [])
})
