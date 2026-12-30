/* What the add/edit card checks and keeps (Ravi, 23 Dec: accessories with type, length and amount). */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { formProblemsOf, rowToKeep } from '../../../frontend/modules/masters/shared/card/formRules.ts'
import { firstEmailIn, formatProblem } from '../../../frontend/modules/masters/shared/card/boxFormats.ts'
import { manyRowsText, withBoxOnMany } from '../../../frontend/modules/masters/shared/list/manyRows.ts'
import { masterById } from '../../../frontend/modules/masters/masterList.ts'
import type { MasterRow } from '../../../frontend/modules/masters/shared/masterShape.ts'
import { accessoriesText, newAccessory } from '../../../frontend/modules/masters/shared/accessories/skuAccessories.ts'

const sku = masterById('sku')!
/* the boxes every SKU must have (Ravi, 23 Dec: as the live ERP asks) */
const NEEDED = { sku: 'NEW-1', articleType: 'Tablecloth', subtype: 'Round', size: '90 Round', colour: 'Pink' }
const makeSku = (values: MasterRow['values'], accessories?: MasterRow['accessories']): MasterRow => ({ id: '', isActive: true, values: { ...NEEDED, ...values }, accessories })
const problems = (row: MasterRow, rows: MasterRow[] = []) => formProblemsOf(sku, row, rows)
const zip = newAccessory('z', { kind: 'Zip', type: 'Nylon', size: '20 in', use: '1', unit: 'pcs' })

test('a SKU is asked for, and one already in the list is refused, saying when it is inactive', () => {
  assert.match(problems(makeSku({ sku: ' ' })).sku, /Fill in the SKU/)
  const taken = { ...makeSku({}), id: '7', isActive: false }
  assert.match(problems(makeSku({ sku: 'new-1' }), [taken]).sku, /NEW-1 is already in the list \(inactive\)\. Pick All under Filters/)
  assert.deepEqual(problems(makeSku({})), {})
})

test('category, sub category, size and colour must be filled in, each saying which; spaces do not count', () => {
  const says = problems(makeSku({ articleType: '', subtype: ' ', size: '', colour: '' }))
  assert.deepEqual(says, { articleType: 'Fill in the category.', subtype: 'Fill in the sub category.', size: 'Fill in the size.', colour: 'Fill in the colour / design name.' })
  assert.deepEqual(Object.keys(problems(makeSku({ size: '' }))), ['size'])
})

test('consumption may be blank or a decimal; a word, a 0 or a minus is refused', () => {
  for (const fine of ['', '0.95', '.5', '2.', 3]) assert.deepEqual(problems(makeSku({ consumption: fine })), {}, String(fine))
  for (const bad of ['abc', '1,5', '1e3', '0', '-1']) assert.match(problems(makeSku({ consumption: bad })).consumption, /^Consumption must be/, bad)
})

test('an ordinary number box may hold a 0 or a minus, but not a word', () => {
  const list = { ...sku, codeKey: undefined, fields: [{ key: 'name', label: 'Name', kind: 'text' as const }, { key: 'change', label: 'Change', kind: 'number' as const }] }
  const row = (change: string) => ({ id: '', isActive: true, values: { name: 'Stock', change } })
  assert.deepEqual([formProblemsOf(list, row('0'), []), formProblemsOf(list, row('-5'), [])], [{}, {}])
  assert.match(formProblemsOf(list, row('heavy'), []).change, /Change must be a number/)
})

const fabrics = masterById('greige-rfd')!
const makeFabric = (id: string, values: object) => ({ id, isActive: true, values: { ...values } })

test('cloth that is still greige needs no RFD name, but a line with neither is refused', () => {
  assert.deepEqual(formProblemsOf(fabrics, makeFabric('', { greige: 'Greige 60' }), []), {})
  assert.match(formProblemsOf(fabrics, makeFabric('', {}), []).rfd, /RFD fabric or the greige/)
  assert.match(formProblemsOf(fabrics, makeFabric('', { rfd: 'Sheeting', gsm: '0' }), []).gsm, /more than 0/)
})

test('a new fabric or vendor already in the list is refused, however it is spelled; an old pair can still be edited', () => {
  const list = [makeFabric('1', { rfd: 'Sheeting 16 x 16' }), makeFabric('2', { rfd: 'Sheeting 16x16' }), makeFabric('3', { rfd: 'Cambric' })]
  assert.ok(formProblemsOf(fabrics, makeFabric('', { rfd: 'sheeting 16X16' }), list).rfd)
  assert.ok(formProblemsOf(fabrics, makeFabric('3', { rfd: 'Sheeting 16x16' }), list).rfd)
  assert.deepEqual(formProblemsOf(fabrics, makeFabric('2', { rfd: 'Sheeting 16x16', gsm: '120' }), list), {})
  assert.ok(formProblemsOf(masterById('vendors')!, makeFabric('', { name: 'bagru  prints' }), [makeFabric('1', { name: 'Bagru Prints' })]).name)
})

test('a phone or GSTIN must look like one, but an odd one already kept does not stop another change', () => {
  const vendors = masterById('vendors')!
  const kept = makeFabric('1', { name: 'Bagru Prints', type: 'Printer', phone: '123', gstin: 'x' })
  assert.deepEqual(Object.keys(formProblemsOf(vendors, { ...kept, id: '' }, [])), ['phone', 'gstin'])
  assert.deepEqual(formProblemsOf(vendors, { ...kept, values: { ...kept.values, city: 'Jaipur' } }, [kept]), {})
})

test('an accessory needs its name, and its amount must be a number above 0 or blank', () => {
  assert.deepEqual(problems(makeSku({}, [zip, newAccessory('t', { kind: 'Tag' }), newAccessory('empty')])), {})
  assert.match(problems(makeSku({}, [newAccessory('x', { size: '16 in' })])).accessories, /Choose which accessory "16 in"/)
  assert.match(problems(makeSku({}, [{ ...zip, use: '0' }])).accessories, /Zip consumption must be more than 0/)
})

test('what is kept: text trimmed, numbers as numbers, empty accessory lines dropped, the typed row left alone', () => {
  const typed = makeSku({ maker: ' Ridhi ', consumption: '0.95', printed: true }, [{ ...zip, type: ' Nylon ' }, newAccessory('empty', { unit: 'm' })])
  const kept = rowToKeep(sku, typed)
  assert.deepEqual(kept.values, { ...NEEDED, maker: 'Ridhi', consumption: 0.95, printed: true })
  assert.deepEqual(kept.accessories, [zip])
  assert.equal(typed.values.maker, ' Ridhi ')
})

test('amounts read properly, and a unit nobody gave is said, not guessed', () => {
  const says = (use: string, unit: string) => accessoriesText(makeSku({}, [newAccessory('b', { kind: 'Button', use, unit })]))
  assert.deepEqual([says('4', 'pcs'), says('1', 'pcs'), says('1', 'm'), says('0.5', '')],
    ['Button: 4 pcs', 'Button: 1 pc', 'Button: 1 m', 'Button: 0.5 (unit not set)'])
  assert.equal(accessoriesText(makeSku({})), '')
})

test('a SKU with an old blank in a needed box can still be changed or retired; a filled box cannot be emptied', () => {
  const kept = { ...makeSku({ subtype: '' }), id: '1' }
  assert.deepEqual(problems({ ...kept, isActive: false }, [kept]), {})
  assert.deepEqual(problems({ ...kept, values: { ...kept.values, maker: 'Bagru' } }, [kept]), {})
  assert.deepEqual(Object.keys(problems({ ...kept, values: { ...kept.values, size: '' } }, [kept])), ['size'])
})

test('a phone number with an extra digit is refused, with or without +91', () => {
  for (const wrong of ['98765432101', '9876543210123', '+91 98765432101']) assert.ok(formatProblem(wrong, 'phone'), wrong)
  for (const fine of ['9876543210', '+919876543210', '919876543210', '09876543210', '+44 7911123456', '+971 5012345678']) assert.equal(formatProblem(fine, 'phone'), undefined, fine)
})

test('a number copied with hidden marks or spaces is taken, and kept without them', () => {
  const vendors = masterById('vendors')!
  const typed = makeFabric('', { name: 'Bagru Prints', type: 'Printer', phone: '\u202A+91 98765 43210\u202C', pincode: '302 001', gstin: '08ABCDE 1234F1Z5\u200B' })
  assert.deepEqual(formProblemsOf(vendors, typed, []), {})
  assert.deepEqual(rowToKeep(vendors, typed).values, { name: 'Bagru Prints', type: 'Printer', phone: '+91 98765 43210', pincode: '302001', gstin: '08ABCDE1234F1Z5' })
  const pincode = vendors.fields.find((f) => f.key === 'pincode')!
  assert.equal(withBoxOnMany([typed], pincode, '302 004').put[0].values.pincode, '302004')
})

test('a figure typed with commas is kept as that figure: on the card, on many rows and for an accessory', () => {
  const vendors = masterById('vendors')!
  const typed = makeFabric('', { name: 'Bagru Prints', type: 'Printer', fabricCapacity: '1,50,000' })
  assert.deepEqual(formProblemsOf(vendors, typed, []), {})
  assert.equal(rowToKeep(vendors, typed).values.fabricCapacity, 150000)
  assert.equal(withBoxOnMany([typed], vendors.fields.find((f) => f.key === 'fabricCapacity')!, '12,000').put[0].values.fabricCapacity, 12000)
  const withFiller = makeSku({}, [newAccessory('f', { kind: 'Filler', use: '1,200', unit: 'g' })])
  assert.deepEqual(problems(withFiller), {})
  assert.equal(rowToKeep(sku, withFiller).accessories![0].use, '1200')
})

test('many rows: a 0 is not a blank, so one can be changed to the other', () => {
  const consumption = sku.fields.find((f) => f.key === 'consumption')!
  const rows = [{ ...makeSku({ consumption: 0 }), id: '1' }, { ...makeSku({}), id: '2' }]
  assert.deepEqual(withBoxOnMany(rows, consumption, '').put.map((r) => [r.id, r.values.consumption]), [['1', '']])
  assert.deepEqual(withBoxOnMany(rows, consumption, '0').put.map((r) => [r.id, r.values.consumption]), [['2', 0]])
  assert.match(manyRowsText(rows, consumption, ''), /^1 row changes\. 1 of them says something else/)
})

test('the Email button writes to the first email, however two are kept apart', () => {
  assert.deepEqual(['a@x.com / b@y.com', ', a@x.com, b@y.com', 'a@x.com;b@y.com', ' '].map(firstEmailIn), ['a@x.com', 'a@x.com', 'a@x.com', undefined])
})
