/* A SKU saved on this PC gets the printer of its own design (Ravi, 24 Dec). Every SKU and printer here is made up. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { withDesignPrinters } from '../../../frontend/modules/masters/sku/designPrinter.ts'
import { masterById } from '../../../frontend/modules/masters/masterList.ts'
import { copyOfRow } from '../../../frontend/modules/masters/shared/list/rowLinks.ts'
import type { MasterRow } from '../../../frontend/modules/masters/shared/masterShape.ts'

const sku = (id: string, colour: string, printer: string, brand = 'Ridhi'): MasterRow => ({ id, isActive: true, values: { sku: id, brand, colour, printer } })
const blue = [sku('B1', 'Blue', 'One'), sku('B2', 'Blue', 'One')]
const green = [sku('G1', 'Green', 'Two')]
const rows = [...blue, ...green]
const printersAfter = (...put: MasterRow[]) => withDesignPrinters(put, rows).map((row) => row.values.printer)

test('a new SKU gets its design’s printer, and none where the design is new, of another brand or unknown', () => {
  assert.deepEqual(printersAfter(sku('N', ' green ', ''), sku('N2', 'Red', ''), sku('N3', 'Green', '', 'CPC'), sku('N4', '', '')), ['Two', '', '', ''])
})

test('a SKU given another colour or brand leaves its old printer behind', () => {
  assert.deepEqual(printersAfter(sku('B1', 'Green', 'One')), ['Two'])
  assert.deepEqual(printersAfter(sku('B1', 'Red', 'One')), [''])
  assert.deepEqual(printersAfter(sku('B1', 'Blue', 'One', 'CPC')), [''])
})

test('a printer typed by a person stays, and so does one taken off', () => {
  assert.deepEqual(printersAfter(sku('B1', 'Green', 'Three'), sku('N', 'Green', 'Three'), sku('B2', 'Blue', '')), ['Three', 'Three', ''])
})

test('a save that leaves the design alone changes no row', () => {
  const put = [sku('B1', 'BLUE', 'One')]
  assert.equal(withDesignPrinters(put, rows), put)
})

test('a design renamed as a whole keeps its printer', () => {
  assert.deepEqual(printersAfter(sku('B1', 'Navy', 'One'), sku('B2', 'Navy', 'One')), ['One', 'One'])
})

test('two printers on one design are not chosen between', () => {
  const mixed = [...rows, sku('G2', 'Green', 'Three')]
  assert.equal(withDesignPrinters([sku('N', 'Green', '')], mixed)[0].values.printer, '')
})

test('the rows handed in are not changed', () => {
  const moved = sku('B1', 'Green', 'One')
  withDesignPrinters([moved], rows)
  assert.equal(moved.values.printer, 'One')
})

test('a copy of a SKU starts without a printer, so another colour never carries the old one', () => {
  assert.equal(copyOfRow(masterById('sku')!, blue[0]).values.printer, '')
})
