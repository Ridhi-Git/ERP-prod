/* The Recipe bucket: which recipe a SKU has, which products have none, and what a new one starts with (Ravi, 24 Dec). */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { formSectionsOf, formTitleOf, rowNameOf } from '../../../frontend/modules/masters/shared/masterShape.ts'
import { masterById } from '../../../frontend/modules/masters/masterList.ts'
import type { MasterRow } from '../../../frontend/modules/masters/shared/masterShape.ts'
import { columnChoices, readHiddenColumns, textInColumn, usuallyHidden } from '../../../frontend/modules/masters/shared/list/columnChoice.ts'
import { NO_FILTERS, rowsPassingFilters } from '../../../frontend/modules/masters/shared/list/masterFilters.ts'
import { blankLabels } from '../../../frontend/modules/masters/shared/list/rowDetails.ts'
import { formProblemsOf } from '../../../frontend/modules/masters/shared/card/formRules.ts'
import { COPY_SHAPE, openedCopy } from '../../../database/masters/masterCache.ts'
import { accessoriesText, newAccessory } from '../../../frontend/modules/masters/shared/accessories/skuAccessories.ts'
import type { Accessory } from '../../../frontend/modules/masters/shared/accessories/skuAccessories.ts'
import { productOf, productsWithoutRecipe, recipeFromSkus, skusByProduct, withSkuCounts } from '../../../frontend/modules/masters/recipe/recipes.ts'

const recipes = masterById('recipe')!
const makeRow = (id: string, values: MasterRow['values'], accessories: Accessory[] = [], isActive = true): MasterRow =>
  ({ id, isActive, accessories, values: { articleType: 'Pillow Cover', subtype: 'Ruffle Pillow Cover', size: '16x16', ...values } })
const ruffle = (colour: string, use = '0.4') => newAccessory(colour, { kind: 'Ruffle', type: 'Cambric', colour, use, unit: 'm' })
const newRecipeFrom = (skus: MasterRow[]) => recipeFromSkus(productsWithoutRecipe(skusByProduct(skus), [])[0])

test('one size in any spelling is one product; a different size is another', () => {
  const product = productOf(makeRow('a', {}))
  for (const size of ['16X16', '16 x 16', ' 16 × 16 ']) assert.equal(productOf(makeRow('b', { size })), product, size)
  assert.notEqual(productOf(makeRow('c', { size: '18x18' })), product)
  assert.equal(productOf(makeRow('d', { size: ' ' })), '')
})

test('a recipe counts the active SKUs of its product, in every brand and colour', () => {
  const skus = [makeRow('1', { brand: 'CPC', colour: 'Red' }), makeRow('2', { brand: 'Ridhi', size: '16 X 16' }), makeRow('3', {}, [], false), makeRow('4', { size: '18x18' })]
  const counted = withSkuCounts(recipes, skusByProduct(skus))
  assert.equal(textInColumn(counted, 'skuCount', makeRow('r', {})), '2')
  assert.equal(textInColumn(counted, 'skuCount', makeRow('r', { size: '99x99' })), '0')
  assert.ok(!recipes.workedColumns!.some((c) => c.key === 'skuCount'))
})

test('products without a recipe come with the most SKUs first; an inactive recipe still counts as one', () => {
  const skus = [makeRow('1', { size: '18x18' }), makeRow('2', { size: '20x20' }), makeRow('3', { size: '20x20' }), makeRow('4', {}), makeRow('5', { size: '' })]
  const missing = productsWithoutRecipe(skusByProduct(skus), [makeRow('r', {}, [], false)])
  assert.deepEqual(missing.map((p) => [p.size, p.skus.length]), [['20x20', 2], ['18x18', 1]])
})

test('a new recipe holds what all its SKUs agree on, and leaves blank what they do not', () => {
  const recipe = newRecipeFrom([
    makeRow('1', { fabric: 'Canvas', consumption: 0.5, packOf: '1', cuttingRequired: true }, [ruffle('Red')]),
    makeRow('2', { fabric: 'Canvas', consumption: 0.6, packOf: '', cuttingRequired: true }, [ruffle('Blue')]),
  ])
  const { fabric, consumption, packOf, cuttingRequired, subtype } = recipe.values
  assert.deepEqual([fabric, consumption, packOf, cuttingRequired, subtype], ['Canvas', '', '1', 'Yes', 'Ruffle Pillow Cover'])
  assert.equal(accessoriesText(recipe), 'Ruffle: Cambric, 0.4 m')
  assert.equal(recipe.id, '')
})

test('a ruffle only some SKUs have, or with another length, is left out of the new recipe; so is a mixed cutting', () => {
  assert.deepEqual(newRecipeFrom([makeRow('1', {}, [ruffle('Red')]), makeRow('2', {})]).accessories, [])
  assert.deepEqual(newRecipeFrom([makeRow('1', {}, [ruffle('Red')]), makeRow('2', {}, [ruffle('Red', '0.5')])]).accessories, [])
  assert.equal(newRecipeFrom([makeRow('1', { cuttingRequired: true }), makeRow('2', { cuttingRequired: false })]).values.cuttingRequired, '')
})

test('a second recipe for the same product is refused by name, however its size is written', () => {
  const have = makeRow('r', {})
  assert.deepEqual(formProblemsOf(recipes, makeRow('new', { size: '16 X 16' }), [have]), { subtype: 'Ruffle Pillow Cover 16x16 is already in the list. Search for it to change it.' })
  assert.deepEqual(formProblemsOf(recipes, have, [have]), {})
  assert.deepEqual(Object.keys(formProblemsOf(recipes, makeRow('new', { articleType: '', subtype: '', size: '' }), [have])).sort(), ['articleType', 'size', 'subtype'])
})

test('a recipe is called by its sub category and size, and says what is still to fill in', () => {
  const recipe = makeRow('r', { fabric: 'Canvas', cuttingRequired: 'No' })
  assert.equal(rowNameOf(recipes, recipe), 'Ruffle Pillow Cover 16x16')
  assert.deepEqual(blankLabels(recipes, recipe), ['Consumption', 'Pack of', 'Polybag type', 'Polybag size'])
})

test('the card is headed by what one row is', () => {
  assert.deepEqual([formTitleOf(recipes, true), formTitleOf(recipes, false)], ['New BOM', 'Edit BOM'])
  assert.equal(formTitleOf(masterById('greige-rfd')!, true), 'New fabric')
})

test('the ticks find the recipes with cutting, and those whose fabric or consumption is missing', () => {
  const rows = [makeRow('1', { fabric: 'Canvas', consumption: 0.5, cuttingRequired: 'Yes' }), makeRow('2', { fabric: 'Canvas', cuttingRequired: 'No' })]
  const passing = (tick: string) => rowsPassingFilters(recipes, rows, { ...NO_FILTERS, ticks: [tick] }).map((r) => r.id)
  assert.deepEqual([passing('cutting'), passing('noCloth')], [['1'], ['2']])
})

test('only Active / Inactive starts hidden, and every box has a named part in the form', () => {
  assert.deepEqual(usuallyHidden(recipes), ['rowState'])
  assert.ok(!formSectionsOf(recipes).some((s) => s.name === 'Other details'))
  assert.ok(columnChoices(recipes).some((c) => c.label === 'Fabric 2'))
})

test('a copy kept before 24 Dec keeps its words in the new columns and asks for a reload, still so after it is kept again', () => {
  const old = { id: 'db-1', isActive: true, values: { article: 'Tablecloth · Round Tablecloth · 60 Round', cloth: 1.9, packing: '1', zip: '2' } }
  const opened = openedCopy('recipe', { rows: [old], loadedAt: '', shape: COPY_SHAPE })
  assert.deepEqual(opened.list.rows[0].values, { articleType: 'Tablecloth', subtype: 'Round Tablecloth', size: '60 Round', consumption: 1.9, packOf: '1' })
  assert.equal(accessoriesText(opened.list.rows[0]), 'Zip: 2 pcs, details missing')
  assert.equal(opened.status.isOlderCopy, true)
  assert.equal(openedCopy('recipe', { rows: opened.list.rows, loadedAt: '' }).status.isOlderCopy, true)
  assert.equal(openedCopy('recipe', { rows: opened.list.rows, loadedAt: '', shape: COPY_SHAPE }).status.isOlderCopy, false)
})

test('a new recipe takes over cutting only when every SKU has it; a "no" may only mean nobody said', () => {
  const cuttingFrom = (...said: boolean[]) => newRecipeFrom(said.map((cuttingRequired, i) => makeRow(`s${i}`, { cuttingRequired }))).values.cuttingRequired
  assert.deepEqual([cuttingFrom(true, true), cuttingFrom(true, false), cuttingFrom(false, false)], ['Yes', '', ''])
})

test('piping every SKU has stays in the new recipe although each design has its own cloth', () => {
  const piping = (cloth: string, use = '1.5') => newAccessory(cloth, { kind: 'Piping', type: cloth, use, unit: 'm' })
  const same = newRecipeFrom([makeRow('a', {}, [piping('Red')]), makeRow('b', {}, [piping('Blue')])])
  assert.equal(accessoriesText(same), 'Piping: 1.5 m')
  assert.deepEqual(newRecipeFrom([makeRow('a', {}, [piping('Red')]), makeRow('b', {}, [piping('Red', '2')])]).accessories, [])
})

test('a new recipe takes the packing its SKUs agree on, and none when one is in a polybag and another in a box', () => {
  const packingOf = (...skus: MasterRow['values'][]) => {
    const { polybagType, polybagSize, box, boxSize } = newRecipeFrom(skus.map((values, i) => makeRow(String(i), values))).values
    return [polybagType, polybagSize, box, boxSize]
  }
  assert.deepEqual(packingOf({ polybagType: 'PP', polybagSize: '12x10' }, { polybagType: 'PP' }, {}), ['PP', '12x10', '', ''])
  assert.deepEqual(packingOf({ polybagType: 'PP', polybagSize: '12x10' }, { box: 'Yes', boxSize: '16x11x5' }), ['', '', '', ''])
  assert.deepEqual(packingOf({ polybagType: 'PP', box: 'Yes' }, { polybagType: 'PP', box: 'Yes', boxSize: '4x4x4' }), ['PP', '', 'Yes', '4x4x4'])
})

test('a tag every SKU has, in whichever tag box, becomes a line of the new recipe', () => {
  const recipe = newRecipeFrom([makeRow('1', { tag1: 'Wash care', tag2: 'Price tag' }), makeRow('2', { tag2: 'Wash care' })])
  assert.equal(accessoriesText(recipe), 'Tag: Wash care')
})

test('a tag kept as an accessory line shows under Accessories', () => {
  const row = makeRow('a', {}, [newAccessory('t', { kind: 'Tag', type: 'Wash care', use: '1', unit: 'pcs' })])
  assert.equal(textInColumn(recipes, 'accessories', row), 'Tag: Wash care, 1 pc')
  assert.equal(textInColumn(masterById('sku')!, 'accessories', row), 'Tag: Wash care, 1 pc')
})

test('hiding the SKUs column is remembered although the column only comes once the SKUs are read', () => {
  const store = { getItem: () => '["rowState","skuCount"]', setItem: () => {} }
  assert.deepEqual(readHiddenColumns(recipes, store), ['rowState', 'skuCount'])
})

test('cut pieces do not make a new recipe ask for cutting, whatever the old box says; running cloth does (Ravi, 24 Dec)', () => {
  const ofType = (printingType: string, cuttingRequired: boolean) => [1, 2].map((i) => makeRow(`t${i}`, { articleType: 'Tablecloth', subtype: 'Round', size: '60 Round', printingType, cuttingRequired }))
  assert.equal(newRecipeFrom(ofType('Cutting', true)).values.cuttingRequired, '')
  assert.equal(newRecipeFrom(ofType('Running', false)).values.cuttingRequired, 'Yes')
})
