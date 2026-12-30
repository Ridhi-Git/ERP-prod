/* What the review of the Yes and No columns found (28 Dec). SKUs are made up. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { masterById, withOwnLists } from '../../../frontend/modules/masters/masterList.ts'
import { newAccessory } from '../../../frontend/modules/masters/shared/accessories/skuAccessories.ts'
import { masterAsCsv } from '../../../frontend/modules/masters/shared/excel/excelFile.ts'
import { importPlan } from '../../../frontend/modules/masters/shared/excel/excelImport.ts'
import { withBoxOnMany } from '../../../frontend/modules/masters/shared/list/manyRows.ts'
import { blankRow } from '../../../frontend/modules/masters/shared/masterShape.ts'
import type { MasterRow } from '../../../frontend/modules/masters/shared/masterShape.ts'
import { answerNotes } from '../../../frontend/modules/masters/sku/bulk-edit/answerNotes.ts'
import { rowsAfterBulkEdit } from '../../../frontend/modules/masters/sku/bulk-edit/bulkTables.ts'

const sku = withOwnLists(masterById('sku')!, {})
type Line = Parameters<typeof newAccessory>[1]
const makeSku = (lines: Line[] = [], values: MasterRow['values'] = {}): MasterRow =>
  ({ ...blankRow(sku), id: '1', values: { ...blankRow(sku).values, sku: 'A-1', articleType: 'Cushion', subtype: 'Plain', size: '18x18', colour: 'Blue', ...values }, accessories: lines.map((line, i) => newAccessory(`l${i}`, line)), pictures: [] })
const changes = (cells: Record<string, string>) => Object.entries(cells).map(([key, after]) => ({ code: 'A-1', key, label: key, before: '', after }))
const notes = (row: MasterRow, cells: Record<string, string>) => answerNotes(sku, [row], { changes: changes(cells), added: [] })
const zip: Line = { kind: 'Zip', size: '18 in', use: '1', unit: 'pcs' }
/* the file as a sheet of words */
const sheetOf = (csv: string) => [{ name: 'SKU', isHidden: false, grid: csv.replace(/^\uFEFF/, '').split(/\r?\n/).filter(Boolean).map((line) => [...line.matchAll(/("(?:[^"]|"")*"|[^,]*)(,|$)/g)].map(([, cell]) => cell.replace(/^"|"$/g, '').replace(/""/g, '"'))) }]

test('a brand chosen for many ticked SKUs says Yes, and No chosen for them takes the brand off at once', () => {
  const [brand, answer] = ['label', 'hasLabel'].map((key) => sku.fields.find((field) => field.key === key)!)
  assert.equal(withBoxOnMany([makeSku([], { hasLabel: 'No' })], brand, 'CPC').put[0].values.hasLabel, 'Yes')
  assert.equal(withBoxOnMany([makeSku([], { hasLabel: 'Yes', label: 'CPC' })], answer, 'No').put[0].values.label, '')
})

test('a zip typed on the Other accessories sheet stays, although the Zip column says No in the same save', () => {
  const row = makeSku([zip])
  const sheetLines = [{ kind: 'Zip', type: '', colour: 'Red', size: '7 in', use: '1', unit: 'pcs' }]
  const [saved] = rowsAfterBulkEdit(sku, [row], { changes: [...changes({ zipThere: 'No' }), { code: 'A-1', key: 'accessories', label: 'Accessories', before: '', after: '', lines: sheetLines }], added: [] })
  assert.deepEqual(saved.accessories!.map(({ colour }) => colour), ['Red'])
})

test('the check before saving says what a No takes off, and where a No is not kept', () => {
  assert.match(notes(makeSku([zip]), { zipThere: 'No' }).join(), /A-1: Zip is No, so this comes off: .*18 in/)
  assert.match(notes(makeSku([], { zipThere: 'No' }), { zipCount: '2' }).join(), /Zip is saved as Yes, not No/)
  assert.match(notes(makeSku([], { label: 'CPC', hasLabel: 'Yes' }), { hasLabel: 'No' }).join(), /Label brand CPC comes off/)
  assert.match(notes(makeSku([], { hasLabel: 'No' }), { label: 'CPC' }).join(), /Label is saved as Yes, not No/)
  assert.deepEqual([notes(makeSku([zip]), { zipLength: '20 in' }), notes(makeSku(), { zipThere: 'No' })], [[], []])
})

test('our own download of a SKU with filler and zip reads back with nothing to change and nothing to warn of', () => {
  const rows = [makeSku([zip, { kind: 'Filler', use: '1', unit: 'kg' }])]
  const plan = importPlan(sku, sheetOf(masterAsCsv(sku, rows)), rows)
  assert.deepEqual([plan.save.put, plan.leftOut, plan.notUsed], [[], [], []])
})

test('a file from before, with the brand under Label, is read as the Label brand', () => {
  const rows = [makeSku()]
  const [{ grid }] = sheetOf(masterAsCsv(sku, rows))
  const [at, brandAt] = ['Label', 'Label brand'].map((heading) => grid[0].indexOf(heading))
  grid[1][at] = 'CPC'
  for (const line of grid) line.splice(brandAt, 1)
  const plan = importPlan(sku, [{ name: 'SKU', isHidden: false, grid }], rows)
  assert.deepEqual([plan.leftOut, plan.save.put.map((row) => [row.values.label, row.values.hasLabel])], [[], [['CPC', 'Yes']]])
})
