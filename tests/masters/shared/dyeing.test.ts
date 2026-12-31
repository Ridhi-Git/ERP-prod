/* The process type of Fabric 1, 2 and 3 (Ravi, 28 Dec): on Bulk edit, the SKU card, the SKU table and the BOM page, picked from Dyeing, Printing, RFD and the ones typed so far. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { masterById, withOwnLists } from '../../../frontend/modules/masters/masterList.ts'
import { looksProblem, rowToKeep } from '../../../frontend/modules/masters/shared/card/formRules.ts'
import { DYEING_KEYS } from '../../../frontend/modules/masters/shared/accessories/dyeing.ts'
import { OTHERS } from '../../../frontend/modules/masters/shared/accessories/othersWord.ts'
import { newAccessory } from '../../../frontend/modules/masters/shared/accessories/skuAccessories.ts'
import { isSameRow } from '../../../frontend/modules/masters/shared/changes/rowChanges.ts'
import { masterAsCsv } from '../../../frontend/modules/masters/shared/excel/excelFile.ts'
import { columnChoices, textInColumn, usuallyHidden } from '../../../frontend/modules/masters/shared/list/columnChoice.ts'
import { blankLabels } from '../../../frontend/modules/masters/shared/list/rowDetails.ts'
import { copyOfRow } from '../../../frontend/modules/masters/shared/list/rowLinks.ts'
import { knownLists, withChecks } from '../../../frontend/modules/masters/shared/masterChecks.ts'
import { formSectionsOf } from '../../../frontend/modules/masters/shared/masterShape.ts'
import type { MasterRow } from '../../../frontend/modules/masters/shared/masterShape.ts'
import { productsWithoutRecipe, recipeFromSkus, skusByProduct } from '../../../frontend/modules/masters/recipe/recipes.ts'
import { bulkTables, rowsAfterBulkEdit } from '../../../frontend/modules/masters/sku/bulk-edit/bulkTables.ts'

const LABELS = ['Fabric 1 process type', 'Fabric 2 process type', 'Fabric 3 process type']
const product = { articleType: 'Pillow', subtype: 'Ruffle Pillow Cover', size: '16x16' }
const makeSku = (sku: string, values: MasterRow['values'] = {}, kinds: string[] = []): MasterRow =>
  ({ id: sku, isActive: true, accessories: kinds.map((kind) => newAccessory(kind, { kind, type: 'Cambric', use: '0.4', unit: 'm' })), values: { sku, ...product, ...values } })
const pageOf = (id: string, sku: MasterRow[] = [], recipe: MasterRow[] = []) => withOwnLists(masterById(id)!, { sku, recipe })
const picksOf = (id: string, sku: MasterRow[], recipe: MasterRow[] = []) => DYEING_KEYS.map((key) => pageOf(id, sku, recipe).fields.find((field) => field.key === key)!.picks)
const sheetOf = (sheet: number, skus: MasterRow[] = []) => bulkTables(pageOf('sku', skus), skus)[sheet].columns
const nextTo = (labels: string[], label: string) => labels[labels.indexOf(label) - 1]

test('on both Bulk edit sheets each process type stands right after the name of its fabric', () => {
  for (const sheet of [0, 1]) {
    const labels = sheetOf(sheet).map((column) => column.label)
    assert.deepEqual(LABELS.map((label) => nextTo(labels, label)), ['Fabric 1', 'Fabric 2', 'Fabric 3'])
    assert.equal(new Set(labels).size, labels.length)
  }
})

test('the SKU table and the BOM table show them in the same places, and nothing starts hidden', () => {
  for (const id of ['sku', 'recipe']) {
    const keys = columnChoices(pageOf(id)).map((column) => column.key)
    assert.deepEqual(DYEING_KEYS.map((key) => nextTo(keys, key)), ['fabric', 'fabric2', 'fabric3'], id)
    assert.ok(!usuallyHidden(pageOf(id)).some((key) => DYEING_KEYS.includes(key)))
  }
})

test('the cards of a SKU and of a BOM have the three boxes among the cloth', () => {
  for (const id of ['sku', 'recipe']) {
    const cloth = formSectionsOf(pageOf(id)).find((section) => section.keys.includes('fabric'))!
    assert.deepEqual(cloth.fields.map((field) => field.label).filter((label) => LABELS.includes(label)), LABELS, id)
    assert.equal(nextTo(cloth.fields.map((field) => field.key), 'fabricDyeing'), 'fabric', id)
  }
})

test('the drop-down starts with Dyeing, Printing, RFD and Others…; a process typed once on any fabric, SKU or BOM is offered in all three', () => {
  const agreed = ['Dyeing', 'Printing', 'RFD']
  assert.deepEqual(picksOf('sku', []), [agreed, agreed, agreed])
  assert.deepEqual(DYEING_KEYS.map((key) => sheetOf(0).find((column) => column.key === key)!.choices), [[...agreed, OTHERS], [...agreed, OTHERS], [...agreed, OTHERS]])
  const skus = [makeSku('A', { fabric2Dyeing: 'Vat' }), makeSku('B', { fabricDyeing: 'vat ' }), makeSku('C', { fabricDyeing: 'rfd' })], boms = [makeSku('r', { fabric3Dyeing: 'Pigment' })]
  const offered = [...agreed, 'Pigment', 'Vat']
  for (const id of ['sku', 'recipe']) assert.deepEqual(picksOf(id, skus, boms), [offered, offered, offered])
  assert.deepEqual(sheetOf(1, skus).find((column) => column.key === 'fabric3Dyeing')!.choices, [...agreed, 'Vat', OTHERS])
})

test('one of the agreed three typed in small letters is written the agreed way', () => {
  const row = makeSku('A')
  assert.equal(rowToKeep(pageOf('sku', [row]), { ...row, values: { ...row.values, fabricDyeing: 'rfd' } }, row).values.fabricDyeing, 'RFD')
})

test('Others… left standing is refused on the card and on the sheet', () => {
  const field = pageOf('sku').fields.find(({ key }) => key === 'fabric2Dyeing')!
  assert.match(looksProblem(field, OTHERS)!, /Type the fabric 2 process type/)
  const { check } = sheetOf(0).find((column) => column.key === 'fabric2Dyeing')!
  assert.deepEqual([check!(OTHERS) !== undefined, check!('Vat')], [true, undefined])
})

test('a process typed in other capitals is corrected, not turned back to the old spelling', () => {
  const row = makeSku('A', { fabricDyeing: 'vat' })
  assert.equal(rowToKeep(pageOf('sku', [row]), { ...row, values: { ...row.values, fabricDyeing: 'Vat' } }, row).values.fabricDyeing, 'Vat')
})

test('a process saved on Bulk edit stays on the SKU and leaves its cloth alone', () => {
  const row = makeSku('A', { fabric: 'Voile' }, ['Ruffle'])
  const changes = [{ code: 'A', key: 'fabric2Dyeing', label: LABELS[1], before: '', after: 'Vat' }]
  const [saved] = rowsAfterBulkEdit(pageOf('sku', [row]), [row], { changes, added: [] })
  assert.deepEqual([saved.values.fabric2Dyeing, saved.values.fabric, saved.accessories], ['Vat', 'Voile', row.accessories])
})

/* Seen in review, 28 Dec: one such SKU stopped every save on Bulk edit, and a ruffle from the Other accessories sheet got an empty twin. */
test('a Fabric 2 process without a Yes under Ruffle is neither refused nor given a ruffle', () => {
  const columns = sheetOf(0)
  assert.equal(columns.find((column) => column.key === 'fabric2Dyeing')!.fills, undefined)
  assert.ok(!columns.find((column) => column.key === 'ruffle')!.neededWith!.includes('fabric2Dyeing'))
})

test('a SKU from before the boxes is not shown as changed, and a blank process is no gap', () => {
  const old = makeSku('A', { fabric: 'Voile' })
  assert.ok(isSameRow(old, makeSku('A', { fabric: 'Voile', fabricDyeing: '', fabric2Dyeing: '', fabric3Dyeing: '' })))
  for (const id of ['sku', 'recipe']) assert.ok(!blankLabels(pageOf(id), old).some((label) => LABELS.includes(label)), id)
})

test('the Excel download heads them as Bulk edit does, so they can be pasted back', () => {
  const row = makeSku('A', { fabricDyeing: 'Vat', fabric3Dyeing: 'Pigment' })
  const [headings, cells] = masterAsCsv(pageOf('sku', [row]), [row]).split('\r\n').map((line) => line.split(','))
  assert.deepEqual(LABELS.map((label) => cells[headings.indexOf(`"${label}"`)]), ['"Vat"', '""', '"Pigment"'])
})

test('a new BOM takes the process all its SKUs agree on, and none for a ruffle it does not have', () => {
  const bomFrom = (skus: MasterRow[]) => recipeFromSkus(productsWithoutRecipe(skusByProduct(skus), [])[0]).values
  const dyed = { fabricDyeing: 'Vat', fabric2Dyeing: 'Pigment' }
  const both = bomFrom([makeSku('A', dyed, ['Ruffle']), makeSku('B', dyed, ['Ruffle'])])
  assert.deepEqual(DYEING_KEYS.map((key) => both[key]), ['Vat', 'Pigment', ''])
  assert.equal(bomFrom([makeSku('A', dyed, ['Ruffle']), makeSku('B')]).fabric2Dyeing, '')
  assert.equal(bomFrom([makeSku('A', dyed), makeSku('B', { fabricDyeing: 'Reactive' })]).fabricDyeing, '')
})

test('a SKU dyed another way than its BOM is found under "Differs from its BOM"; a blank is not', () => {
  const skus = [makeSku('same', { fabric3Dyeing: 'vat' }), makeSku('other', { fabric3Dyeing: 'Pigment' }), makeSku('blank')]
  const recipe = [makeSku('r', { fabric3Dyeing: 'Vat' })]
  const tick = withChecks(pageOf('sku', skus, recipe), knownLists({ sku: skus, recipe })).filterTicks!.flatMap((group) => group.ticks).find(({ label }) => label === 'Differs from its BOM')!
  assert.deepEqual(skus.filter(tick.matches).map((row) => row.id), ['other'])
})

test('a copy of a SKU or BOM keeps how its cloth is dyed', () => {
  for (const id of ['sku', 'recipe']) assert.equal(textInColumn(pageOf(id), 'fabricDyeing', copyOfRow(pageOf(id), makeSku('A', { fabricDyeing: 'Vat' }))), 'Vat')
})
