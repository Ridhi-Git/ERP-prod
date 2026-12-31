/* The panel beside a master's table (24 Dec): its facts, its "Not filled in" line and the design's other sizes. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { masterById } from '../../../frontend/modules/masters/masterList.ts'
import type { MasterRow } from '../../../frontend/modules/masters/shared/masterShape.ts'
import { blankLabels, factGroups, sizesOfDesign } from '../../../frontend/modules/masters/shared/list/rowDetails.ts'

const skuMaster = masterById('sku')!
const makeSku = (sku: string, values: MasterRow['values'] = {}): MasterRow =>
  ({ id: sku, isActive: true, values: { sku, brand: 'Ridhi', subtype: 'Round Tablecloth', colour: 'Sage Green', ...values } })

test('the facts stand under the table’s own group names, with their units', () => {
  const groups = factGroups(skuMaster, makeSku('A-1', { fabric: 'Canvas', consumption: 1.17 }))
  const fabric = groups.find((g) => g.name === 'Fabric 1 and printing')
  assert.deepEqual(fabric?.facts.map((f) => f.text), ['Canvas', '1.17 m'])
})

test('a group with nothing filled in is left out', () => {
  assert.ok(!factGroups(skuMaster, makeSku('A-1')).some((g) => g.name === 'Fabric 1 and printing'))
})

test('what the panel’s title says is not said again below it', () => {
  const keys = factGroups(skuMaster, makeSku('A-1', { size: '60x90', packOf: '2' })).flatMap((g) => g.facts.map((f) => f.key))
  assert.ok(keys.includes('packOf'))
  assert.ok(!['brand', 'colour', 'subtype', 'size'].some((key) => keys.includes(key)))
})

test('a blank fabric is a gap; a SKU without ruffle or piping is not', () => {
  const blanks = blankLabels(skuMaster, makeSku('A-1'))
  assert.ok(blanks.includes('Fabric 1'))
  assert.ok(blanks.includes('Size'))
  assert.ok(!blanks.some((label) => /Ruffle|Fabric [23]|Filler|Image|Platforms/.test(label)))
})

test('a filled-in fabric is no gap', () => {
  assert.ok(!blankLabels(skuMaster, makeSku('A-1', { fabric: 'Canvas' })).includes('Fabric 1'))
})

test('a design’s SKUs come smallest size first, without other colours or brands', () => {
  const small = makeSku('A-60', { size: '60 Round' })
  const large = makeSku('A-110', { size: '110 Round' })
  const others = [makeSku('B-60', { colour: 'Red', size: '60 Round' }), makeSku('C-60', { brand: 'CPC', size: '60 Round' })]
  assert.deepEqual(sizesOfDesign([large, ...others, small], large).map((r) => r.id), ['A-60', 'A-110'])
})

test('SKUs without a colour are not taken for one design', () => {
  const rows = [makeSku('A-1', { colour: '' }), makeSku('A-2', { colour: '' })]
  assert.deepEqual(sizesOfDesign(rows, rows[0]), [])
})

test('a master without column groups lists its facts under Details', () => {
  const fabrics = masterById('greige-rfd')!
  const [, second] = fabrics.fields
  const row: MasterRow = { id: 'v1', isActive: true, values: { [second.key]: 2.5 } }
  assert.equal(factGroups(fabrics, row)[0].name, 'Details')
})
