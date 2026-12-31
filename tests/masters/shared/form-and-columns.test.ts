/* The SKU form in parts and the Columns button (Ravi, 21 Dec). */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { MASTER_GROUPS } from '../../../frontend/modules/masters/masterList.ts'
import { formSectionsOf } from '../../../frontend/modules/masters/shared/masterShape.ts'
import type { Master } from '../../../frontend/modules/masters/shared/masterShape.ts'
import { columnChoices, columnTones, groupStarts, hiddenAfterTick, readHiddenColumns, saveHiddenColumns, usualColumnsHidden, usuallyHidden } from '../../../frontend/modules/masters/shared/list/columnChoice.ts'
import { masterAsCsv } from '../../../frontend/modules/masters/shared/excel/excelFile.ts'

const allMasters = MASTER_GROUPS.flatMap((g) => g.masters)
const skuMaster = allMasters.find((m) => m.id === 'sku')!
const makeStore = (saved: Record<string, string> = {}) => ({
  getItem: (k: string) => saved[k] ?? null,
  setItem: (k: string, v: string) => { saved[k] = v },
})

test('every field of every master is in exactly one part of its form', () => {
  for (const master of allMasters) {
    const placed = formSectionsOf(master).flatMap((s) => s.fields.map((f) => f.key))
    assert.deepEqual([...placed].sort(), master.fields.map((f) => f.key).sort(), master.name)
  }
})

test('the SKU form has its parts in order, with SKU first, accessories as lines and shops as a grid', () => {
  const parts = formSectionsOf(skuMaster)
  assert.deepEqual(parts.map((p) => p.name), ['Basics', 'Fabric and printing', 'Ruffle and accessories', 'Label and tags', 'Packing and making', 'Selling', 'Shops'])
  assert.equal(parts[0].fields[0].key, 'sku')
  assert.equal(parts[2].isAccessories, true)
  assert.equal(parts[6].fields.length, 11)
  assert.equal(parts[6].isPlatformGrid, true)
})

test('a field no part names is not lost: it goes into "Other details"', () => {
  const master: Master = { ...skuMaster, formSections: [{ name: 'Basics', keys: ['sku'] }] }
  const parts = formSectionsOf(master)
  assert.equal(parts.at(-1)!.name, 'Other details')
  assert.equal(parts.at(-1)!.fields.length, master.fields.length - 1)
})

test('the Columns button offers every table column except SKU', () => {
  const keys = columnChoices(skuMaster).map((c) => c.key)
  assert.ok(!keys.includes('sku') && !keys.includes('edit'))
  assert.ok(keys.includes('type') && keys.includes('rowState'))
  assert.ok(!keys.includes('shop-ridhi-amazon'))
})

test("the SKU table opens with Ravi's columns in order (24 and 26 Dec); SKU itself always stands second", () => {
  const hidden = usuallyHidden(skuMaster)
  assert.deepEqual(columnChoices(skuMaster).filter((c) => !hidden.includes(c.key)).map((c) => c.label), ['Image', 'Brand', 'Category', 'Sub category', 'Colour / Design name',
    'Size', 'Pack of', 'Bucket', 'Platforms', 'Fabric 1', 'Fabric 1 process type', 'Consumption', 'Printing type', 'Printer', 'Fabric 2', 'Fabric 2 process type', 'Fabric 2 colour', 'Fabric 2 consumption',
    'Fabric 3', 'Fabric 3 process type', 'Fabric 3 colour', 'Fabric 3 consumption', 'Accessories', 'Filler', 'Label', 'Label brand', 'Others', 'Polybag type', 'Polybag size', 'Box', 'Box size', 'Tag 1', 'Tag 2', 'Tag 3'])
  assert.deepEqual(hidden, ['maker', 'asin', 'type', 'rowState'])
  assert.deepEqual(readHiddenColumns(skuMaster, makeStore()), hidden)
})

test('SKU kind, Base code and Cutting are off the table (Ravi, 24 Dec) but still in the form and the Excel file', () => {
  const offered = columnChoices(skuMaster).map((c) => c.label)
  const inForm = formSectionsOf(skuMaster).flatMap((s) => s.fields.map((f) => f.label))
  const inExcel = masterAsCsv(skuMaster, []).split(',')
  assert.deepEqual(['SKU kind', 'Base code', 'Cutting'].filter((label) => offered.includes(label)), [])
  for (const label of ['SKU kind', 'Base code', 'Cutting required', 'Cutting size']) {
    assert.ok(inForm.includes(label), `${label} in the form`)
    assert.ok(inExcel.includes(`"${label}"`), `${label} in Excel`)
  }
})

test('a group name stands by its first column on screen, moves when that one is hidden, and goes with the last', () => {
  const all = columnChoices(skuMaster).map((c) => c.key)
  assert.deepEqual([...groupStarts(skuMaster, all).keys()], ['picture', 'bucket', 'fabric', 'fabric2', 'fabric3', 'accessories', 'polybagType'])
  assert.equal(groupStarts(skuMaster, all.filter((k) => k !== 'fabric2')).get('fabric2Dyeing'), 'Fabric 2 (ruffle)')
  assert.equal([...groupStarts(skuMaster, all.filter((k) => !k.startsWith('fabric3'))).values()].includes('Fabric 3 (piping)'), false)
  assert.equal(groupStarts(allMasters.find((m) => m.id === 'greige-rfd')!, ['greige']).size, 0)
})

test('a master without usual columns shows every column, its fields in order and State last', () => {
  const fabrics = allMasters.find((m) => m.id === 'greige-rfd')!
  assert.deepEqual(columnChoices(fabrics).map((c) => c.key), [...fabrics.fields.slice(1).map((f) => f.key), 'rowState'])
  assert.deepEqual(readHiddenColumns(fabrics, makeStore()), [])
})

test('no master has two columns of the same name, so a vendor keeps both its Indian state and Active or Inactive', () => {
  for (const master of allMasters) {
    const keys = [master.fields[0].key, ...columnChoices(master).map((c) => c.key)]
    assert.equal(new Set(keys).size, keys.length, master.name)
  }
})

test('columns hidden before 23 Dec stay hidden on the other masters; the SKU master starts from its new usual columns', () => {
  const fabrics = allMasters.find((m) => m.id === 'greige-rfd')!
  const store = makeStore({ 'erp2.hiddenColumns.greige-rfd': '["hsn"]', 'erp2.hiddenColumns2.sku': '["brand"]' })
  assert.deepEqual(readHiddenColumns(fabrics, store), ['hsn'])
  assert.deepEqual(readHiddenColumns(skuMaster, store), usuallyHidden(skuMaster))
})

test('showing every column is a choice too, and is remembered', () => {
  const store = makeStore()
  saveHiddenColumns(skuMaster, [], store)
  assert.deepEqual(readHiddenColumns(skuMaster, store), [])
})

test('hiding and showing a column gives a new list and leaves the old one alone', () => {
  const before = ['zip']
  assert.deepEqual(hiddenAfterTick(before, 'brand', false), ['zip', 'brand'])
  assert.deepEqual(hiddenAfterTick(before, 'zip', true), [])
  assert.deepEqual(hiddenAfterTick(before, 'zip', false), ['zip'])
  assert.deepEqual(before, ['zip'])
})

test('the column choice is kept per master and read back', () => {
  const store = makeStore()
  saveHiddenColumns(skuMaster, ['brand', 'accessories'], store)
  assert.deepEqual(readHiddenColumns(skuMaster, store), ['brand', 'accessories'])
})

test('a broken saved choice shows the usual columns; names no longer in the table are dropped', () => {
  const warn = console.warn
  console.warn = () => {}
  try {
    assert.deepEqual(readHiddenColumns(skuMaster, makeStore({ 'erp2.hiddenColumns3.sku': '{not json' })), usuallyHidden(skuMaster))
    assert.deepEqual(readHiddenColumns(skuMaster, makeStore({ 'erp2.hiddenColumns3.sku': '["size","sku","gone"]' })), ['size'])
  } finally {
    console.warn = warn
  }
})

test('the Columns button counts only columns a person hid, not the ones that start hidden', () => {
  const start = usuallyHidden(skuMaster)
  assert.equal(usualColumnsHidden(skuMaster, start), 0)
  assert.equal(usualColumnsHidden(skuMaster, [...start, 'brand', 'filler']), 2)
  assert.equal(usualColumnsHidden(skuMaster, []), 0)
})

test('every usual column wears its group’s colour, and two groups side by side never share one', () => {
  const tones = columnTones(skuMaster)
  assert.deepEqual(['sku', 'brand', 'bucket', 'printer', 'fabric2Use', 'fabric3'].map((key) => tones.get(key)), ['shipping', 'shipping', 'store', 'corporate', 'masters', 'production'])
  const inOrder = skuMaster.usualColumns!.map((g) => g.tone)
  assert.equal(inOrder.some((tone, i) => tone === inOrder[i - 1]), false)
  assert.equal(tones.has('asin'), false)
})
