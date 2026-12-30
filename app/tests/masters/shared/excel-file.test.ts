/* The Excel download of a master (11 Dec meeting): headings, Yes/No, state, and no cell Excel would run as a formula. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fullTemplateAsCsv, masterAsCsv } from '../../../frontend/modules/masters/shared/excel/excelFile.ts'
import { boxLabelOf } from '../../../frontend/modules/masters/shared/masterShape.ts'
import { masterById } from '../../../frontend/modules/masters/masterList.ts'
import { newAccessory } from '../../../frontend/modules/masters/shared/accessories/skuAccessories.ts'

const fabric = {
  id: 'greige-rfd', name: 'Greige and RFD fabric', about: '', icon: () => null,
  fields: [
    { key: 'rfd', label: 'RFD fabric', kind: 'text' as const },
    { key: 'gsm', label: 'GSM', kind: 'number' as const },
    { key: 'printed', label: 'Printed', kind: 'yesno' as const },
  ],
}
const row = (values: Record<string, string | number | boolean>, isActive = true) => ({ id: 'r1', isActive, values })

test('an empty master still gives the heading row', () => {
  assert.equal(masterAsCsv(fabric, []), '"RFD fabric","GSM","Printed","State"')
})

test('a row shows its values, Yes/No and its state', () => {
  const lines = masterAsCsv(fabric, [row({ rfd: 'Waffle 58', gsm: 140, printed: true }, false)]).split('\r\n')
  assert.equal(lines[1], '"Waffle 58","140","Yes","Inactive"')
})

test('a name starting with = is kept as text, not run as a formula', () => {
  const lines = masterAsCsv(fabric, [row({ rfd: '=HYPERLINK("x")', gsm: 0, printed: false })]).split('\r\n')
  assert.equal(lines[1], `"=""=HYPERLINK(""""x"""")""","0","No","Active"`)
})

test('a negative number stays a number', () => {
  const lines = masterAsCsv(fabric, [row({ rfd: 'Cambric', gsm: -5, printed: false })]).split('\r\n')
  assert.equal(lines[1], '"Cambric","-5","No","Active"')
})

test('a master with accessories gives them one column in the download and the template', () => {
  const withAccessories = { ...fabric, hasAccessories: true }
  const zip = { id: 'z', kind: 'Zip', type: '', colour: '', size: '20 in', use: '1', unit: 'pcs' }
  const lines = masterAsCsv(withAccessories, [{ ...row({ rfd: 'A' }), accessories: [zip] }]).split('\r\n')
  assert.equal(lines[0], '"RFD fabric","GSM","Printed","Accessories","State"')
  assert.equal(lines[1], '"A","","","Zip: 20 in, 1 pc","Active"')
  assert.equal(fullTemplateAsCsv(withAccessories), '"RFD fabric","GSM","Printed"')
  assert.equal(fullTemplateAsCsv(fabric), '"RFD fabric","GSM","Printed"')
})

test("the SKU download stands in Ravi's column order, with fabric 2 as a figure and no box lost", () => {
  const sku = masterById('sku')!
  const ruffle = newAccessory('r', { kind: 'Ruffle', type: 'Cambric', use: '0.4', unit: 'm' })
  const cells = masterAsCsv(sku, [{ ...row({ sku: 'A', asin: 'B0TEST0001' }), accessories: [ruffle] }]).split('\r\n').map((line) => line.slice(1, -1).split('","'))
  const valueUnder = (heading: string) => cells[1][cells[0].indexOf(heading)]
  assert.deepEqual(cells[0].slice(0, 9), ['SKU', 'Brand', 'Category', 'Sub category', 'Colour / Design name', 'Size', 'Pack of', 'Bucket', 'Platforms'])
  assert.deepEqual(['Platforms', 'Ruffle', 'Fabric 2', 'Fabric 2 consumption (m per piece)', 'Other accessories'].map(valueUnder), ['Amazon', 'Yes', 'Cambric', '0.4', ''])
  assert.equal(new Set(cells[0]).size, cells[0].length)
  for (const field of sku.fields) assert.ok(cells[0].includes(boxLabelOf(field)), field.label)
})
