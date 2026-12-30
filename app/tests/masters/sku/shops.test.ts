/* SKUs typed for a shop before every shop was answered Yes or No (Ravi, 25 Dec). */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { masterById } from '../../../frontend/modules/masters/masterList.ts'
import type { MasterRow } from '../../../frontend/modules/masters/shared/masterShape.ts'
import { withChangesKept } from '../../../frontend/modules/masters/shared/loading/keptChanges.ts'
import { copyToKeep, openedCopy } from '../../../database/masters/masterCache.ts'
import { changesOf } from '../../../frontend/modules/masters/shared/changes/rowChanges.ts'
import type { MasterList } from '../../../frontend/modules/masters/shared/changes/rowChanges.ts'
import { copyOfRow } from '../../../frontend/modules/masters/shared/list/rowLinks.ts'
import { platformsListedOn, SHOPS } from '../../../frontend/modules/masters/sku/shops/shops.ts'

const sku = masterById('sku')!

const makeSku = (values: MasterRow['values']): MasterRow => ({ id: '1', isActive: true, accessories: [], values: { sku: 'A-1', ...values } })
const open = (list: MasterList) => openedCopy('sku', copyToKeep(list, { loadedAt: '' })).list
const reopened = (values: MasterRow['values']): MasterRow => open({ rows: [makeSku(values)], before: {} }).rows[0]
const boxesChanged = (list: MasterList) => changesOf(sku, list).map((change) => change.boxes.map((box) => `${box.label}: ${box.before} > ${box.after}`))

test('a SKU typed for a shop before now means Yes there, and what was typed is kept out of the boxes', () => {
  const row = reopened({ 'sku-ridhi-shopify': 'RS-77', 'sku-etsy-linen-shop': ' ' })
  assert.deepEqual([row.values, row.typedShopSkus], [{ sku: 'A-1', 'shop-ridhi-shopify': 'Yes' }, { 'sku-ridhi-shopify': 'RS-77' }])
})

test('an answer given since is never turned back by the old SKU, not even a blank one', () => {
  for (const answer of ['No', '']) assert.equal(reopened({ 'sku-ridhi-shopify': 'RS-77', 'shop-ridhi-shopify': answer }).values['shop-ridhi-shopify'], answer)
})

test('a shop cleared to blank stays blank when the list is read again, and what was typed is still kept', () => {
  const list = open({ rows: [makeSku({ 'sku-ridhi-shopify': 'RS-77', colour: 'Blue' })], before: { 1: makeSku({}) } })
  const cleared = { ...list.rows[0], values: { ...list.rows[0].values, 'shop-ridhi-shopify': '' } }
  const [row] = open(withChangesKept('sku', [makeSku({})], { ...list, rows: [cleared] })).rows
  assert.deepEqual([row.values['shop-ridhi-shopify'] ?? '', row.values.colour, row.typedShopSkus], ['', 'Blue', { 'sku-ridhi-shopify': 'RS-77' }])
})

test('a SKU typed for the closed Whimsicalflow Shopify shop lists it nowhere, goes into no copy and is no change', () => {
  const list = open({ rows: [makeSku({ 'sku-whimsicalflow-shopify': 'WF-1' })], before: { 1: makeSku({}) } })
  assert.deepEqual([platformsListedOn(list.rows[0], SHOPS), list.before, list.rows[0].typedShopSkus], [[], {}, { 'sku-whimsicalflow-shopify': 'WF-1' }])
  assert.ok(!JSON.stringify(copyOfRow(sku, list.rows[0])).includes('WF-1'))
})

test('My changes tells of a shop only when it was changed here', () => {
  const typed = { 'sku-ridhi-shopify': 'RS-77' }
  assert.deepEqual(boxesChanged(open({ rows: [makeSku({ ...typed, colour: 'Blue' })], before: { 1: makeSku({ ...typed, colour: 'Sage' }) } })), [['Colour / Design name: Sage > Blue']])
  assert.deepEqual(boxesChanged(open({ rows: [makeSku(typed)], before: { 1: makeSku({}) } })), [['Ridhi Shopify:  > Yes']])
})

test('Custom is one answer for all brands: Yes where any brand had it, blank where the only answer was No', () => {
  assert.equal(reopened({ 'sku-cpc-custom': 'C-9' }).values['shop-custom'], 'Yes')
  assert.deepEqual(platformsListedOn(reopened({ 'shop-ridhi-custom': 'No', 'shop-cpc-custom': 'Yes' }), SHOPS), ['Custom'])
  assert.deepEqual(reopened({ 'shop-ridhi-custom': 'No', 'shop-cpc-custom': '' }).values, { sku: 'A-1' })
})
