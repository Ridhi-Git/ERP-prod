/* Yes or No for each accessory on Bulk edit, and Label with its Label brand (Ravi, 28 Dec). SKUs are made up. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { openedCopy } from '../../../database/masters/masterCache.ts'
import { masterById, withOwnLists } from '../../../frontend/modules/masters/masterList.ts'
import { newAccessory } from '../../../frontend/modules/masters/shared/accessories/skuAccessories.ts'
import { withLabelAnswer } from '../../../frontend/modules/masters/shared/accessories/labelBoxes.ts'
import { rowToKeep } from '../../../frontend/modules/masters/shared/card/formRules.ts'
import { changesOf } from '../../../frontend/modules/masters/shared/changes/rowChanges.ts'
import { blankRow } from '../../../frontend/modules/masters/shared/masterShape.ts'
import type { MasterRow } from '../../../frontend/modules/masters/shared/masterShape.ts'
import { bulkTables, rowsAfterBulkEdit } from '../../../frontend/modules/masters/sku/bulk-edit/bulkTables.ts'

const sku = withOwnLists(masterById('sku')!, {})
type Line = Parameters<typeof newAccessory>[1]
const makeSku = (lines: Line[] = [], values: MasterRow['values'] = {}): MasterRow =>
  ({ ...blankRow(sku), id: '1', values: { ...blankRow(sku).values, sku: 'A-1', ...values }, accessories: lines.map((line, i) => newAccessory(`l${i}`, line)), pictures: [] })
const save = (row: MasterRow, cells: Record<string, string>) =>
  rowsAfterBulkEdit(sku, [row], { changes: Object.entries(cells).map(([key, after]) => ({ code: 'A-1', key, label: key, before: '', after })), added: [] })[0]
const cellsOf = (row: MasterRow) => bulkTables(sku, [row])[0].rows[0].cells
const linesOf = (row: MasterRow) => row.accessories!.map(({ kind, type, colour, size, use }) => [kind, type, colour, size, use])
const zip: Line = { kind: 'Zip', type: 'Invisible', size: '18 in', use: '1', unit: 'pcs' }

test('a SKU with a zip says Yes and keeps the type typed before, also when its size changes', () => {
  const row = makeSku([zip])
  assert.equal(cellsOf(row).zipThere, 'Yes')
  assert.deepEqual(linesOf(save(row, { zipLength: '20 in' })), [['Zip', 'Invisible', '', '20 in', '1']])
})

test('No takes the zip off with its size and number, and the No is still there afterwards', () => {
  const saved = save(makeSku([zip, { kind: 'Lace', use: '2', unit: 'm' }]), { zipThere: 'No' })
  assert.deepEqual(linesOf(saved), [['Lace', '', '', '', '2']])
  assert.deepEqual([cellsOf(saved).zipThere, cellsOf(saved).zipLength, cellsOf(saved).hookThere], ['No', '', ''])
})

test('No also takes off a zip the columns cannot show, which said Yes', () => {
  const row = makeSku([{ kind: 'Zip', colour: 'Red', size: '18 in' }])
  assert.equal(cellsOf(row).zipThere, 'Yes')
  const saved = save(row, { zipThere: 'No' })
  assert.deepEqual([linesOf(saved), cellsOf(saved).zipThere], [[], 'No'])
})

test('a size or number typed with a No, or after it, is believed, and the old No is forgotten', () => {
  for (const [row, cells] of [[makeSku(), { zipThere: 'No', zipLength: '20 in' }], [makeSku([], { zipThere: 'No' }), { zipCount: '2' }]] as const) {
    const saved = save(row, cells)
    assert.equal(saved.accessories!.length, 1)
    assert.equal('zipThere' in saved.values, false)
  }
})

test('Yes alone is an accessory with nothing else known, and clearing the answer takes a kept No away', () => {
  assert.deepEqual(linesOf(save(makeSku(), { hookThere: 'Yes' })), [['Hook', '', '', '', '']])
  assert.equal('hookThere' in save(makeSku([], { hookThere: 'No' }), { hookThere: '' }).values, false)
})

test('a No with nothing else changed is told in My changes', () => {
  const row = makeSku()
  const saved = save(row, { zipThere: 'No' })
  assert.deepEqual(changesOf(sku, { rows: [saved], before: { 1: row } })[0].boxes, [{ label: 'Zip', before: '', after: 'No' }])
})

test('a brand typed before means Label says Yes, on a copy kept on this PC too, and is not told as a change', () => {
  const kept = makeSku([], { label: 'CPC' })
  delete kept.values.hasLabel
  const { list } = openedCopy('sku', { rows: [kept], before: { 1: kept }, loadedAt: '', shape: 99 }, false)
  assert.deepEqual([list.rows[0].values.hasLabel, list.before['1']!.values.hasLabel], ['Yes', 'Yes'])
})

test('Label No takes the brand off; a brand typed now wins over an older No', () => {
  const branded = makeSku([], { label: 'CPC', hasLabel: 'Yes' })
  assert.deepEqual([save(branded, { hasLabel: 'No' }).values.label, save(branded, { hasLabel: 'No' }).values.hasLabel], ['', 'No'])
  const bare = makeSku([], { hasLabel: 'No' })
  assert.equal(save(bare, { label: 'Ridhi' }).values.hasLabel, 'Yes')
  const card = { ...branded, values: { ...branded.values, hasLabel: 'No' } }
  assert.equal(rowToKeep(sku, card, branded).values.label, '')
  assert.equal(withLabelAnswer(branded), branded)
})

test('the sheet refuses a cleared answer beside a size or a brand, and a typed brand or size says Yes', () => {
  const columns = bulkTables(sku, [])[0].columns
  const of = (key: string) => columns.find((column) => column.key === key)!
  assert.deepEqual([of('zipThere').neededWith, of('hasLabel').neededWith], [['zipLength', 'zipCount'], ['label']])
  assert.deepEqual([of('zipLength').fills, of('label').fills], [{ key: 'zipThere', words: 'Yes' }, { key: 'hasLabel', words: 'Yes' }])
})

test('a SKU said to have no zip is offered no zip size', () => {
  const rows = ['A', 'B'].map((code) => ({ ...makeSku([zip], { sku: code, articleType: 'Cushion', subtype: 'Plain', size: '18x18' }), id: code }))
  const { linkedWords } = bulkTables(sku, rows)[0]
  const row = { sku: 'C', articleType: 'Cushion', subtype: 'Plain', size: '18x18' }
  assert.equal(linkedWords!(row, ['size']).zipLength, '18 in')
  assert.equal(linkedWords!({ ...row, zipThere: 'No' }, ['zipThere']).zipLength, '')
})
