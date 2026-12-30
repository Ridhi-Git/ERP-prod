/* What Ravi's new SKU columns say (24 Dec): fabric 2 for the ruffle, fabric 3 for the piping, and filler. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { masterById } from '../../../frontend/modules/masters/masterList.ts'
import { valueInColumn } from '../../../frontend/modules/masters/shared/list/columnChoice.ts'
import { newAccessory } from '../../../frontend/modules/masters/shared/accessories/skuAccessories.ts'
import type { Accessory } from '../../../frontend/modules/masters/shared/accessories/skuAccessories.ts'

const sku = masterById('sku')!
const line = (kind: string, known: Partial<Accessory> = {}) => newAccessory(kind, { kind, ...known })
const says = (keys: string[], accessories: Accessory[], values = {}) =>
  keys.map((key) => valueInColumn(sku, key, { id: 'a', isActive: true, values, accessories }))
const FABRIC_2 = ['fabric2', 'fabric2Colour', 'fabric2Use']
const FABRIC_3 = ['fabric3', 'fabric3Colour', 'fabric3Use']

test('a ruffle fills in fabric 2 and leaves fabric 3 blank; a piping does the opposite', () => {
  const ruffle = [line('Ruffle', { type: 'Cambric', colour: 'Sage', use: '0.4', unit: 'm' })]
  assert.deepEqual(says(FABRIC_2, ruffle), ['Cambric', 'Sage', 0.4])
  assert.deepEqual(says(FABRIC_3, ruffle), ['', '', ''])
  const piping = [line('Piping', { type: 'Poplin', colour: 'White', use: '0.05', unit: 'm' })]
  assert.deepEqual(says(FABRIC_3, piping), ['Poplin', 'White', 0.05])
  assert.deepEqual(says(FABRIC_2, piping), ['', '', ''])
})

test('a ruffle with no cloth named says so; a SKU with no ruffle is blank', () => {
  assert.deepEqual(says(FABRIC_2, [line('Ruffle', { unit: 'm' })]), ['Not filled in', '', ''])
  assert.deepEqual(says(FABRIC_2, []), ['', '', ''])
})

test('two ruffles name each cloth once and keep both amounts; an amount in another unit is never called metres', () => {
  const two = [line('Ruffle', { type: 'Cambric', use: '0.4', unit: 'm' }), line('Ruffle', { type: 'Cambric', use: '0.2', unit: 'm' })]
  assert.deepEqual(says(['fabric2', 'fabric2Use'], two), ['Cambric', '0.4 m + 0.2 m'])
  assert.deepEqual(says(['fabric2Use'], [line('Ruffle', { use: '40', unit: 'g' })]), ['40 g'])
})

test('filler has its own column, and Accessories keeps only zips, hooks and the like', () => {
  const all = [line('Zip', { type: 'No. 5', size: '20 in', use: '1', unit: 'pcs' }), line('Hook', { use: '2', unit: 'pcs' }), line('Filler', { use: '1.75' }),
    line('Ruffle', { type: 'Cambric' }), line('Piping', { type: 'Poplin' })]
  assert.deepEqual(says(['accessories', 'filler'], all), ['Zip: No. 5, 20 in, 1 pc; Hook: 2 pcs', '1.75 (unit not set)'])
  assert.deepEqual(says(['filler'], [line('Filler')]), ['Not filled in'])
})
