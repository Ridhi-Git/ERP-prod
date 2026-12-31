/* Vendors under their kind of work, and the shorter table of the public copy (Ravi, 28 Dec). Vendors are made up. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { masterById, withOwnLists } from '../../../frontend/modules/masters/masterList.ts'
import { masterAsCsv } from '../../../frontend/modules/masters/shared/excel/excelFile.ts'
import { columnChoices, tableColumnChoices, usuallyHidden } from '../../../frontend/modules/masters/shared/list/columnChoice.ts'
import { groupNameOf, rowsInGroups } from '../../../frontend/modules/masters/shared/list/rowGroups.ts'
import type { MasterRow } from '../../../frontend/modules/masters/shared/masterShape.ts'

const vendorsOn = (isShared: boolean) => withOwnLists(masterById('vendors')!, {}, isShared)
const make = (name: string, type: string): MasterRow => ({ id: name, isActive: true, values: { name, type } })
const shown = (isShared: boolean) => {
  const hidden = usuallyHidden(vendorsOn(isShared))
  return tableColumnChoices(vendorsOn(isShared)).filter((c) => !hidden.includes(c.key)).map((c) => c.label)
}

test('vendors stand under their type, our types first and any other after them, one without a type last', () => {
  const rows = [make('x', 'Broker'), make('e', 'Embroidery'), make('n', ''), make('r', 'Runner job-worker'), make('p', 'Printer'), make('g', 'Greige vendor')]
  const master = vendorsOn(false)
  assert.deepEqual(rowsInGroups(master, rows).map((row) => groupNameOf(master, row)),
    ['Printer', 'Greige vendor', 'Embroidery', 'Runner job-worker', 'Broker', 'No vendor type yet'])
})

test('the type is the heading, not a column, and Excel still has it', () => {
  assert.ok(columnChoices(vendorsOn(false)).some((c) => c.label === 'Vendor type'))
  assert.ok(!shown(false).includes('Vendor type'))
  assert.match(masterAsCsv(vendorsOn(true), []), /"Vendor type"/)
})

test('the public copy opens with only the state beside the name; this PC keeps contacts and tax columns', () => {
  assert.deepEqual(shown(true), ['State'])
  for (const label of ['Phone', 'Email', 'GSTIN', 'State']) assert.ok(shown(false).includes(label), label)
})
