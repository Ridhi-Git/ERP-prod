/* What was changed on this PC: listed, undone, and changed on many rows at once. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { changeCountText, changedRowsOf, changeLines, changesOf, listAfterSave, doneTogether, isEmptySave, saidOf, savesTogether, undoAllText, undoneText, undoOf, undoToLastRead, withEditsOf, withoutRowsOf } from '../../../frontend/modules/masters/shared/changes/rowChanges.ts'
import type { MasterList } from '../../../frontend/modules/masters/shared/changes/rowChanges.ts'
import { boxesForMany, manyRowsProblem, manyRowsText, withBoxOnMany, withStateOnMany } from '../../../frontend/modules/masters/shared/list/manyRows.ts'
import { masterById } from '../../../frontend/modules/masters/masterList.ts'
import { withBucketDate } from '../../../frontend/modules/masters/sku/skuMaster.ts'
import type { MasterRow } from '../../../frontend/modules/masters/shared/masterShape.ts'
import { newAccessory } from '../../../frontend/modules/masters/shared/accessories/skuAccessories.ts'

const sku = masterById('sku')!
const makeSku = (id: string, values: MasterRow['values'] = {}): MasterRow => ({ id, isActive: true, values: { sku: id, ...values } })
const read = (...rows: MasterRow[]): MasterList => ({ rows, before: {} })
const save = (...put: MasterRow[]) => ({ put, remove: [] })
const boxNamed = (key: string) => sku.fields.find((f) => f.key === key)!

test('a changed row remembers how it was at the last read, however often it is changed', () => {
  const twice = listAfterSave(listAfterSave(read(makeSku('A', { maker: 'Bagru' })), save(makeSku('A', { maker: 'Sanganer' }))), save(makeSku('A', { maker: 'Jaipur' })))
  assert.deepEqual(changesOf(sku, twice)[0].boxes, [{ label: 'Made by', before: 'Bagru', after: 'Jaipur' }])
})

test('a row put back by hand is no longer a change', () => {
  const changed = listAfterSave(read(makeSku('A')), save(makeSku('A', { maker: 'Bagru' })))
  assert.deepEqual(listAfterSave(changed, save(makeSku('A', { maker: '' }))).before, {})
})

test('Undo takes a change back and a new row out again; a row that was read is never taken out', () => {
  const start = read(makeSku('A'))
  const change = save(makeSku('A', { maker: 'Bagru' }), makeSku('B'))
  const after = listAfterSave(start, change)
  assert.equal(changeCountText(after.before), '1 new and 1 changed')
  assert.deepEqual(listAfterSave(after, undoOf({ rows: start.rows, save: change }, after.rows)), start)
  assert.deepEqual(listAfterSave(after, undoToLastRead(after.before, ['A', 'B', 'nobody'])), start)
  assert.deepEqual(listAfterSave(start, { put: [], remove: ['A'] }), start)
})

test('Undo of one row leaves the other changes', () => {
  const after = listAfterSave(read(makeSku('A'), makeSku('B')), save(makeSku('A', { maker: 'Bagru' }), makeSku('B', { maker: 'Bagru' })))
  assert.deepEqual(Object.keys(listAfterSave(after, undoToLastRead(after.before, ['A'])).before), ['B'])
})

test('the file of changes has a line per box, for new rows too', () => {
  const list = listAfterSave(read(makeSku('A')), save({ ...makeSku('A'), isActive: false }, makeSku('B', { maker: 'Bagru' })))
  assert.deepEqual(changeLines(sku, list).slice(1), [['A', 'Changed', 'State', 'Active', 'Inactive'], ['B', 'New', 'SKU', '', 'B'], ['B', 'New', 'Made by', '', 'Bagru']])
})

test('after Bulk edit only the rows it touched count as saved', () => {
  const [a, b] = [makeSku('A'), makeSku('B')]
  const changed = makeSku('B', { maker: 'Bagru' })
  assert.deepEqual(changedRowsOf([a, b], [a, changed]).put, [changed])
})

test('many rows: only the ones that differ change, and it is told how many said something else', () => {
  const rows = [makeSku('A'), makeSku('B', { maker: 'Bagru' }), makeSku('C', { maker: 'Sanganer' })]
  assert.deepEqual(withBoxOnMany(rows, boxNamed('maker'), ' Bagru ').put.map((r) => [r.id, r.values.maker]), [['A', 'Bagru'], ['C', 'Bagru']])
  assert.match(manyRowsText(rows, boxNamed('maker'), 'Bagru'), /^2 rows change\. 1 of them says something else/)
  assert.deepEqual(withStateOnMany([rows[0], { ...rows[1], isActive: false }], false).put.map((r) => r.id), ['A'])
  assert.equal(rows[0].values.maker, undefined)
})

test('many rows: numbers are kept as numbers, and a word in a number box or a blank size is refused', () => {
  assert.equal(withBoxOnMany([makeSku('A')], boxNamed('consumption'), '0.95').put[0].values.consumption, 0.95)
  assert.ok(manyRowsProblem(boxNamed('consumption'), 'many'))
  assert.ok(manyRowsProblem(boxNamed('size'), ' '))
  assert.equal(manyRowsProblem(boxNamed('maker'), ''), undefined)
})

test('a SKU code, an ASIN or a GSTIN is never offered for many rows at once', () => {
  const offered = (id: string) => boxesForMany(masterById(id)!, []).map((f) => f.key)
  assert.deepEqual(['sku', 'asin'].filter((key) => offered('sku').includes(key)), [])
  assert.deepEqual(['name', 'phone', 'gstin'].filter((key) => offered('vendors').includes(key)), [])
  assert.ok(offered('sku').includes('maker'))
})

test('a new bucket starts today, unless its date was given; other changes leave the date alone', () => {
  const before = makeSku('A', { bucket: 'High', bucketSince: '2026-10-01' })
  const since = (values: MasterRow['values']) => withBucketDate(before, makeSku('A', { ...before.values, ...values }), '2026-12-24').values.bucketSince
  assert.deepEqual([since({ bucket: 'Low' }), since({ bucket: 'Low', bucketSince: '2026-12-01' }), since({ maker: 'Bagru' }), since({ bucket: '' })], ['2026-12-24', '2026-12-01', '2026-10-01', ''])
})

test('many vendors: a pincode, phone or email that looks wrong is refused, as in the card', () => {
  const vendorBox = (key: string) => masterById('vendors')!.fields.find((f) => f.key === key)!
  assert.ok(manyRowsProblem(vendorBox('pincode'), '12'))
  assert.equal(manyRowsProblem(vendorBox('pincode'), '302001'), undefined)
})

test('the one name greige cloth has is never offered for many rows at once', () => {
  assert.ok(!boxesForMany(masterById('greige-rfd')!, []).some((f) => f.key === 'greige'))
})

test('an accessory word moved to another box, or a unit alone, is a change and is said in words', () => {
  const withLine = (line: object): MasterRow => ({ ...makeSku('A'), accessories: [newAccessory('1', { kind: 'Zip', size: '20 in', use: '1', unit: 'pcs', ...line })] })
  const pairs = [[{ type: 'White' }, { colour: 'White' }], [{ use: '', unit: '' }, { use: '', unit: 'kg' }]]
  for (const [was, is] of pairs) {
    const list = listAfterSave(read(withLine(was)), save(withLine(is)))
    assert.deepEqual(Object.keys(list.before), ['A'])
    const [box] = changesOf(sku, list)[0].boxes
    assert.notEqual(box.before, box.after)
  }
})

test('a card saved after another tab changed the same row keeps both changes', () => {
  const opened = makeSku('A', { colour: 'Red', size: '10' })
  const typed = makeSku('A', { colour: 'Red', size: '20' })
  const now: MasterRow = { ...makeSku('A', { colour: 'Blue', size: '10' }), isActive: false }
  const saved = withEditsOf(opened, typed, now)
  assert.deepEqual([saved.values.colour, saved.values.size, saved.isActive], ['Blue', '20', false])
})

/* ==== A 0, AND PICTURES ==== */

test('a 0 can be cleared: it is not the same as blank, while a "no" still is', () => {
  assert.deepEqual([0, '', undefined, false, true, 'x'].map(saidOf), ['0', '', '', '', 'true', 'x'])
  const opened = makeSku('A', { gsm: 0 })
  assert.equal(withEditsOf(opened, makeSku('A', { gsm: '' }), opened).values.gsm, '')
  assert.deepEqual(Object.keys(listAfterSave(read(opened), save(makeSku('A', { gsm: '' }))).before), ['A'])
})

test('another picture in place of the old one is said in words and is in the file', () => {
  const withPictures = (...links: string[]): MasterRow => ({ ...makeSku('A'), pictures: links.map((src) => ({ id: src, src, from: 'link' as const })) })
  const boxes = (was: MasterRow, is: MasterRow) => changesOf(sku, listAfterSave(read(was), save(is)))[0].boxes
  assert.deepEqual(boxes(withPictures('one'), withPictures('two')), [{ label: 'Pictures', before: '1', after: '1 (changed or in another order)' }])
  assert.deepEqual(boxes(withPictures('one', 'two'), withPictures('two', 'one'))[0].after, '2 (changed or in another order)')
  assert.deepEqual(boxes(withPictures('one'), withPictures('one', 'two')), [{ label: 'Pictures', before: '1', after: '2' }])
  assert.equal(changeLines(sku, listAfterSave(read(withPictures('one')), save(withPictures('two')))).length, 2)
})

/* ==== UNDO ==== */

test('Undo puts back only the boxes its save changed; what another tab changed on the row since stays', () => {
  const rows = [makeSku('A', { printer: 'Bagru', colour: 'Red' })]
  const change = save(makeSku('A', { printer: 'Sanganer', colour: 'Red', maker: 'Jaipur' }))
  const now = [{ ...makeSku('A', { printer: 'Sanganer', colour: 'Blue', maker: 'Jaipur' }), isActive: false }]
  const [back] = undoOf({ rows, save: change }, now).put
  assert.deepEqual([back.values, back.isActive], [{ sku: 'A', printer: 'Bagru', colour: 'Blue' }, false])
})

test('a new row taken out can be brought back, whole, and then taken out again', () => {
  const typed = { ...makeSku('N', { maker: 'Bagru' }), pictures: [{ id: 'p', src: 'data:x', from: 'file' as const }] }
  const list = listAfterSave(read(makeSku('A')), save(typed))
  const takeOut = undoToLastRead(list.before, ['N'])
  const without = listAfterSave(list, takeOut)
  assert.deepEqual(without.rows.map((row) => row.id), ['A'])
  const back = undoOf({ rows: list.rows, save: takeOut }, without.rows)
  assert.deepEqual(listAfterSave(without, back), list)
  assert.deepEqual(undoOf({ rows: without.rows, save: back }, list.rows), { put: [], remove: ['N'] })
})

test('the message says what Undo did, and Undo of rows that are gone does nothing', () => {
  assert.equal(undoneText({ put: [makeSku('A')], remove: [] }), 'Put back')
  assert.equal(undoneText({ put: [], remove: ['N'] }), 'Taken out')
  assert.match(undoneText({ put: [makeSku('A')], remove: ['N'] }), /Put back, and the new rows taken out/)
  assert.ok(isEmptySave(undoOf({ rows: [makeSku('A')], save: save(makeSku('A', { maker: 'x' }), makeSku('N')) }, [])))
})

test('Undo all says how many rows go back and how many new ones are taken out, and can itself be undone', () => {
  const start = read(makeSku('A'), makeSku('B'))
  const list = listAfterSave(start, save(makeSku('A', { maker: 'x' }), makeSku('B', { maker: 'x' }), makeSku('N')))
  assert.equal(undoAllText(sku, changesOf(sku, list)), '2 changed rows go back to what the ERP said at the last read. 1 new row is taken out of SKU master.')
  const all = undoToLastRead(list.before, changesOf(sku, list).map((change) => change.row.id))
  const undone = listAfterSave(list, all)
  assert.deepEqual(undone, start)
  assert.deepEqual(listAfterSave(undone, undoOf({ rows: list.rows, save: all }, undone.rows)), list)
})

/* ==== TWO SAVES AS ONE ==== */

test('two saves as one do what they do one after the other', () => {
  const first = save(makeSku('A', { maker: 'one' }), makeSku('N'))
  const then = { put: [makeSku('A', { maker: 'two' }), makeSku('B', { maker: 'two' })], remove: ['N'] }
  const start = read(makeSku('A'), makeSku('B'))
  assert.deepEqual(listAfterSave(start, savesTogether(first, then)), listAfterSave(listAfterSave(start, first), then))
  assert.deepEqual(withoutRowsOf(first, then), { put: [], remove: [] })
})

test('one Undo takes back two saves, and leaves what another tab changed between them', () => {
  const start = [makeSku('A', { maker: 'old' }), makeSku('B', { maker: 'old' })]
  const first = { rows: start, save: save(makeSku('A', { maker: 'new' })) }
  const between = [makeSku('A', { maker: 'new' }), makeSku('B', { maker: 'old', colour: 'Blue' })]
  const then = { rows: between, save: save(makeSku('B', { maker: 'new', colour: 'Blue' })) }
  const now = [first.save.put[0], then.save.put[0]]
  assert.deepEqual(undoOf(doneTogether(first, then), now).put.map((row) => row.values), [{ sku: 'A', maker: 'old' }, { sku: 'B', maker: 'old', colour: 'Blue' }])
})
