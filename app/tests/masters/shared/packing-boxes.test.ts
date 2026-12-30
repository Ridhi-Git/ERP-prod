/* Polybag, box and tags in boxes of their own (Ravi, 26 Dec), and the old words read into them without losing any. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { openedCopy } from '../../../database/masters/masterCache.ts'
import { masterById } from '../../../frontend/modules/masters/masterList.ts'
import { withPackingBoxes, withTagBoxes } from '../../../frontend/modules/masters/shared/accessories/packingBoxes.ts'
import { accessoryKindsOf, accessoriesText, newAccessory } from '../../../frontend/modules/masters/shared/accessories/skuAccessories.ts'
import type { Accessory } from '../../../frontend/modules/masters/shared/accessories/skuAccessories.ts'
import { rowsPassingFilters } from '../../../frontend/modules/masters/shared/list/masterFilters.ts'
import { blankLabels } from '../../../frontend/modules/masters/shared/list/rowDetails.ts'
import { changesOf } from '../../../frontend/modules/masters/shared/changes/rowChanges.ts'
import type { MasterRow } from '../../../frontend/modules/masters/shared/masterShape.ts'
import { bucketSinceText } from '../../../frontend/modules/masters/sku/skuMaster.ts'

const sku = masterById('sku')!, recipe = masterById('recipe')!
const makeRow = (values: MasterRow['values'], accessories: Accessory[] = []): MasterRow => ({ id: 'a', isActive: true, values, accessories })
const tag = (name: string, use = '1') => newAccessory(`tag-${name}`, { kind: 'Tag', type: name, use, unit: 'pcs' })
const packedAs = (packType: string, packMaterial: string, more = {}) => {
  const { polybagType, polybagSize, box, boxSize } = withPackingBoxes(makeRow({ packType, packMaterial, ...more })).values
  return [polybagType, polybagSize, box, boxSize]
}

test('an old polythene is a polybag of a type still to pick, and an old box says Yes; each keeps its size', () => {
  assert.deepEqual(packedAs('Polythene', '12x10'), ['Polybag', '12x10', '', ''])
  assert.deepEqual(packedAs('Polythene', ''), ['Polybag', '', '', ''])
  assert.deepEqual(packedAs('Box', '16x11x5.25'), ['', '', 'Yes', '16x11x5.25'])
  assert.deepEqual(packedAs('', ''), ['', '', '', ''])
})

test('a size without its packing, a polythene type and a packing we do not know all keep their words', () => {
  assert.deepEqual(packedAs('', '14x12'), ['', '14x12', '', ''])
  assert.deepEqual(packedAs('Polythene', '12x10', { polytheneType: 'Zip lock' }), ['Zip lock', '12x10', '', ''])
  assert.deepEqual(packedAs('Jute sack', '20x30'), ['Jute sack', '20x30', '', ''])
  assert.deepEqual(packedAs('Jute sack', '', { polytheneType: 'Zip lock' }), ['Jute sack, Zip lock', '', '', ''])
  assert.deepEqual(packedAs('Box', '4x4x4', { polytheneType: 'Zip lock' }), ['Zip lock', '', 'Yes', '4x4x4'])
})

test('a row already in the new boxes is left as it is', () => {
  const row = makeRow({ polybagType: 'PP', polybagSize: '9x9', box: 'Yes', boxSize: '10x10x4' }, [])
  assert.equal(withPackingBoxes(row), row)
  assert.equal(withTagBoxes(row), row)
})

test('named tags move to Tag 1, 2 and 3; a fourth and one without a name stay, and never slide into a box cleared later', () => {
  const zip = newAccessory('z', { kind: 'Zip', size: '20 in' })
  const moved = withTagBoxes(makeRow({}, [zip, tag('Price tag'), tag('Wash care', '2'), tag(''), { ...tag('Brand tag'), unit: '' }, tag('Barcode')]))
  assert.deepEqual([moved.values.tag1, moved.values.tag2, moved.values.tag3], ['Price tag', 'Wash care, 2 pcs', 'Brand tag'])
  assert.equal(accessoriesText(moved), 'Zip: 20 in; Tag: 1 pc; Tag: Barcode, 1 pc')
  const cleared = { ...moved, values: { ...moved.values, tag1: '' } }
  assert.equal(withTagBoxes(cleared), cleared)
})

test('a copy kept on this PC opens in the new boxes, and My changes tells only of what was changed', () => {
  const was = makeRow({ sku: 'A', size: '18x18', packType: 'Polythene', packMaterial: '12x10' }, [tag('Wash care')])
  const now = { ...was, values: { ...was.values, size: '20x20' } }
  const { list } = openedCopy('sku', { rows: [now], before: { a: was }, loadedAt: '', shape: 4 })
  assert.deepEqual([list.rows[0].values.polybagSize, list.rows[0].values.tag1], ['12x10', 'Wash care'])
  assert.deepEqual(changesOf(sku, list)[0].boxes, [{ label: 'Size', before: '18x18', after: '20x20' }])
  const recipes = openedCopy('recipe', { rows: [was], before: { a: was }, loadedAt: '', shape: 4 }).list
  assert.deepEqual([recipes.rows[0].values.polybagSize, recipes.before.a!.values.polybagSize, accessoriesText(recipes.rows[0])], ['12x10', '12x10', 'Tag: Wash care, 1 pc'])
})

test('a SKU in a box is not asked for a polybag, nor one in a polybag for a box; a box without its size is a gap', () => {
  const asked = (values: MasterRow['values']) => blankLabels(sku, makeRow(values)).filter((label) => /^(Polybag|Box|Label brand|Tag|Others)/.test(label))
  assert.deepEqual(asked({ box: 'Yes' }), ['Label brand', 'Box size', 'Tag 1'])
  assert.deepEqual(asked({ polybagType: 'PP' }), ['Label brand', 'Polybag size', 'Tag 1'])
  assert.deepEqual(asked({ box: 'Yes', boxSize: '4x4x4', polybagType: 'PP', label: 'CPC', tag1: 'Price' }), ['Polybag size'])
})

test('tags and other things are no accessory lines on a SKU, which has boxes for them; a recipe has none and keeps the lines', () => {
  assert.deepEqual(['Tag', 'Other', 'Zip'].map((kind) => accessoryKindsOf(sku).includes(kind)), [false, false, true])
  assert.deepEqual(['Tag', 'Other', 'Zip'].map((kind) => accessoryKindsOf(recipe).includes(kind)), [true, true, true])
})

test('the line beneath a bucket says since when, a date nobody can read as it was typed, and nothing without one', () => {
  assert.deepEqual([bucketSinceText(makeRow({ bucketSince: '2026-12-01' })), bucketSinceText(makeRow({ bucketSince: '21/09/2026' })), bucketSinceText(makeRow({}))],
    ['Since 1 Dec 2026', 'Since 21/09/2026', undefined])
  assert.equal(sku.cellLines!.bucket, bucketSinceText)
})

test('a pick remembered on a filter the page no longer has hides nothing; one it has still does', () => {
  const rows = [makeRow({ box: 'Yes' }), makeRow({ box: '' })]
  const kept = (fields: Record<string, string[]>) => rowsPassingFilters(sku, rows, { ticks: [], fields }).length
  assert.deepEqual([kept({ packType: ['Box'] }), kept({ box: ['Yes'] })], [2, 1])
})
