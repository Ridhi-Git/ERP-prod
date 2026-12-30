/* A change saves only the boxes changed (Ravi, 30 Dec). SKUs are made up. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { skuErpChanges } from '../../database/masters/erpSave.ts'
import { SKU_COLUMNS, skuRowOf } from '../../database/masters/liveData.ts'
import { masterById, withOwnLists } from '../../frontend/modules/masters/masterList.ts'
import { newAccessory } from '../../frontend/modules/masters/shared/accessories/skuAccessories.ts'
import { rowToKeep } from '../../frontend/modules/masters/shared/card/formRules.ts'
import type { MasterRow } from '../../frontend/modules/masters/shared/masterShape.ts'
import { copyOfRow } from '../../frontend/modules/masters/shared/list/rowLinks.ts'
import { rowsAfterBulkEdit } from '../../frontend/modules/masters/sku/bulk-edit/bulkTables.ts'

const sku = withOwnLists(masterById('sku')!, {})
const record = { id: 1, legacy_key: 'mdb_5', sku: 'A-1', brand: 'CPC', article_type: 'Cushion', subtype: 'Plain', color: 'Blue', size: '18x18', manufacturer: 'Ridhi',
  cutting_required: true, fabric: 'Sheeting', consumption: 1.2953999999999999, is_zip: true, chain_length: 20, zip_qty: null, is_piping: true, piping_fabric: 'Poplin',
  piping_meters: 0.05, pack_type: 'Polythene', pack_material: '12x10', image_url: 'https://example.com/a.jpg' }
const before = skuRowOf(record)
const edit = (values: MasterRow['values'], more: Partial<MasterRow> = {}): MasterRow => ({ ...before, ...more, values: { ...before.values, ...values } })
const lines = (change: (kind: string) => object) => ({ accessories: before.accessories!.map((line) => ({ ...line, ...change(line.kind) })) })
const path = (field: string) => `pt_masterDB/mdb_5/${field}`
/* the ERP's old fields alone: the full accessory lines saved beside them are checked on their own */
const oldChanges = (was: MasterRow, now: MasterRow) => {
  const { [path('accessoryLines')]: _, ...changes } = skuErpChanges(was, now).changes
  return changes
}
const oldSave = (was: MasterRow, now: MasterRow) => ({ changes: oldChanges(was, now), notSaved: skuErpChanges(was, now).notSaved })

test('the record key is read, and stays with the row through the card and Bulk edit; a copy is a new SKU and has none', () => {
  assert.match(SKU_COLUMNS, /(^|,)legacy_key(,|$)/)
  assert.equal(rowToKeep(sku, before, before).erpKey, 'mdb_5')
  const [sheet] = rowsAfterBulkEdit(sku, [before], { changes: [{ code: 'A-1', key: 'colour', label: 'Colour', before: 'Blue', after: 'Red' }], added: [] })
  assert.equal(sheet.erpKey, 'mdb_5')
  assert.equal(copyOfRow(sku, before).erpKey, undefined)
})

test('nothing changed writes nothing, and one box changed writes that one field', () => {
  assert.deepEqual(skuErpChanges(before, before), { changes: {}, notSaved: [] })
  assert.deepEqual(skuErpChanges(before, edit({ colour: 'Red' })), { changes: { [path('color')]: 'Red' }, notSaved: [] })
  assert.deepEqual(skuErpChanges(before, rowToKeep(sku, before, before)).changes, {})
})

test('a zip taken off, a new size and new piping metres are written in the ERP’s own fields', () => {
  assert.deepEqual(oldChanges(before, edit({}, { accessories: before.accessories!.filter((line) => line.kind !== 'Zip') })),
    { [path('isZip')]: false, [path('chainLength')]: null, [path('zipQty')]: null })
  assert.deepEqual(oldSave(before, edit({}, lines((kind) => (kind === 'Zip' ? { size: '22 in' } : {})))), { changes: { [path('chainLength')]: 22 }, notSaved: [] })
  assert.deepEqual(oldChanges(before, edit({}, lines((kind) => (kind === 'Piping' ? { use: '0.066' } : {})))), { [path('pipingMeters')]: 0.07 })
})

test('piping taken off leaves the cloth of the piping as the ERP has it', () => {
  const changes = oldChanges(before, edit({}, { accessories: before.accessories!.filter((line) => line.kind !== 'Piping') }))
  assert.deepEqual(changes, { [path('isPiping')]: false, [path('pipingMeters')]: null })
})

test('a SKU made by somebody else is not cut here', () => {
  assert.deepEqual(skuErpChanges(before, edit({ maker: 'Other Co' })).changes, { [path('manufacturer')]: 'Other Co', [path('cuttingRequired')]: false, [path('readyProduct')]: true })
})

test('a box instead of a polybag is written; with both, the old fields say the box and the polybag keeps its own field', () => {
  const boxed = skuErpChanges(before, edit({ box: 'Yes', boxSize: '4x4x4', polybagType: '', polybagSize: '' })).changes
  assert.equal(boxed[path('packType')], 'Box')
  assert.equal(boxed[path('packMaterial')], '4x4x4')
  const both = skuErpChanges(before, edit({ box: 'Yes', boxSize: '4x4x4' }))
  assert.deepEqual(both.notSaved, [])
  assert.equal(both.changes[path('packType')], 'Box')
  assert.equal(both.changes[path('box')], 'Yes')
})

test('the boxes the old screen never had are kept in fields of their own, and blanking one empties its field', () => {
  assert.deepEqual(skuErpChanges(before, edit({ label: 'CPC', fabricDyeing: 'Reactive', 'shop-x': 'Yes' })).changes,
    { [path('label')]: 'CPC', [path('fabricDyeing')]: 'Reactive', [path('shop-x')]: 'Yes' })
  const labelled = edit({ label: 'CPC' })
  assert.deepEqual(skuErpChanges(labelled, edit({ label: '' })).changes, { [path('label')]: null })
})

test('the ERP screen’s own words: capitals on SKU and ASINs, Printing, listing, price and thread number', () => {
  const { changes } = skuErpChanges(before, edit({ sku: 'a-2', asin: 'b0abcde123', parentAsin: 'b0abcde999', printingType: 'Cutting', listingStatus: 'Listed', valuationPrice: 120, embThreadNo: '44' }))
  assert.deepEqual(changes, { [path('sku')]: 'A-2', [path('asin')]: 'B0ABCDE123', [path('parentAsin')]: 'B0ABCDE999', [path('printMode')]: 'cutpiece',
    [path('listingStatus')]: 'Listed', [path('inventoryValuationPrice')]: 120, [path('embThreadNo')]: '44' })
})

test('a lace and a zip colour are kept in the full lines, and the old fields stay as they were', () => {
  const lace = newAccessory('t', { kind: 'Lace', use: '2', unit: 'm' })
  for (const after of [edit({}, { accessories: [...before.accessories!, lace] }), edit({}, lines((kind) => (kind === 'Zip' ? { colour: 'Red' } : {})))]) {
    assert.deepEqual(oldSave(before, after), { changes: {}, notSaved: [] })
    assert.ok(path('accessoryLines') in skuErpChanges(before, after).changes)
  }
})

test('a change the ERP cannot hold is named, and nothing at all is written for that SKU', () => {
  for (const [after, said] of [[edit({ colour: 'Red' }, { isActive: false }), /inactive/], [edit({ colour: 'Red', somethingNew: 'x' }), /somethingNew/],
    [edit({ colour: 'Red' }, { pictures: [...before.pictures!, { id: 'u', src: 'data:x', from: 'upload' as never }] }), /web links only/]] as const) {
    const result = skuErpChanges(before, after)
    assert.deepEqual(result.changes, {})
    assert.match(result.notSaved.join(), said)
  }
})

test('what the review of the save found: nothing untouched is written, and no typed figure blanks or misleads the ERP (30 Dec)', () => {
  const spaced = skuRowOf({ ...record, asin: 'B0CHW 5KTPB' })
  assert.deepEqual(skuErpChanges(spaced, rowToKeep(sku, spaced, spaced)), { changes: {}, notSaved: [] })
  assert.deepEqual(skuErpChanges(before, edit({ printed: false })), { changes: {}, notSaved: [] })
  const plain = skuRowOf({ ...record, is_piping: false, is_zip: false })
  const added = (line: Parameters<typeof newAccessory>[1]) => oldSave(plain, { ...plain, accessories: [newAccessory('n', line)] })
  assert.deepEqual(added({ kind: 'Piping', use: '.75', unit: 'm' }), { changes: { [path('isPiping')]: true, [path('pipingMeters')]: 0.75 }, notSaved: [] })
  for (const [line, said] of [[{ kind: 'Zip' }, /zip size: fill it in/], [{ kind: 'Filler' }, /filling quantity: fill it in/], [{ kind: 'Piping', use: '2', unit: 'pcs' }, /counts it in m, not pcs/], [{ kind: 'Zip', size: '50 cm' }, /"50 cm"/]] as const) {
    const result = added(line)
    assert.deepEqual(result.changes, {}, line.kind)
    assert.match(result.notSaved.join(), said)
  }
  for (const [kind, change, said] of [['Zip', { size: '50 cm' }, /"50 cm"/], ['Zip', { size: 'No. 5, 22 in' }, /not a number/], ['Zip', { size: '' }, /fill it in/], ['Zip', { unit: 'm' }, /counts it in pcs/], ['Piping', { unit: 'pcs' }, /counts it in m/]] as const) {
    const result = skuErpChanges(before, edit({}, lines((of) => (of === kind ? change : {}))))
    assert.deepEqual(result.changes, {}, said.source)
    assert.match(result.notSaved.join(), said)
  }
  const bare = skuRowOf({ ...record, chain_length: null })
  assert.deepEqual(oldChanges(bare, { ...bare, accessories: bare.accessories!.map((line) => (line.kind === 'Zip' ? { ...line, use: '2' } : line)) }), { [path('zipQty')]: 2 })
})

test('a SKU whose record is not known, or with a key that could point elsewhere, writes nothing', () => {
  for (const erpKey of [undefined, '', 'a/b', 'a.b']) {
    const result = skuErpChanges(before, edit({ colour: 'Red' }, { erpKey }))
    assert.deepEqual(result.changes, {})
    assert.match(result.notSaved.join(), /record is not known/)
  }
})

test('packing is written whole, so a polybag the old screen replaced does not come back from the stored box', () => {
  /* the page shows the old screen's new polybag over the stale box; only Box is then ticked */
  const shown = edit({ box: 'No', polybagType: 'PP', polybagSize: 'NEW-BAG' })
  const after = { ...shown, values: { ...shown.values, box: 'Yes', boxSize: 'BOX-2' } }
  const { changes } = skuErpChanges(shown, after)
  assert.equal(changes[path('polybagSize')], 'NEW-BAG')
  assert.equal(changes[path('polybagType')], 'PP')
  assert.equal(changes[path('packMaterial')], 'BOX-2')
  assert.equal(path('box') in changes, true)
  assert.equal(path('polybagSize') in skuErpChanges(shown, { ...shown, values: { ...shown.values, colour: 'Red' } }).changes, false)
})
