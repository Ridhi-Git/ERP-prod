/* The page for vendors only, and which lists the Masters menu holds (Ravi, 24 Dec). */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ALL_MASTERS, masterById, MASTER_GROUPS } from '../../../frontend/modules/masters/masterList.ts'
import { blankRow, formSectionsFor, formSectionsOf } from '../../../frontend/modules/masters/shared/masterShape.ts'
import type { MasterRow } from '../../../frontend/modules/masters/shared/masterShape.ts'
import { columnChoices, textInColumn, usuallyHidden } from '../../../frontend/modules/masters/shared/list/columnChoice.ts'
import { NO_FILTERS, rowsPassingFilters } from '../../../frontend/modules/masters/shared/list/masterFilters.ts'
import { blankLabels } from '../../../frontend/modules/masters/shared/list/rowDetails.ts'
import { boxesForMany } from '../../../frontend/modules/masters/shared/list/manyRows.ts'
import { withChecks, knownLists } from '../../../frontend/modules/masters/shared/masterChecks.ts'
import { VENDOR_TYPES } from '../../../frontend/modules/masters/vendors/vendorTypes.ts'
import { formProblemsOf } from '../../../frontend/modules/masters/shared/card/formRules.ts'

const vendors = masterById('vendors')!
const makeVendor = (name: string, values: MasterRow['values']): MasterRow =>
  ({ ...blankRow(vendors), id: name, values: { ...blankRow(vendors).values, name, ...values } })
const printer = makeVendor('Made-up Prints', { type: 'Printer', phone: '0000000000', 'rate-block-print': 45, 'rate-cutting': 3 })
const mill = makeVendor('Made-up Mill', { type: 'Greige vendor', usedAsPrinter: false })
const passing = (tick: string) => rowsPassingFilters(vendors, [printer, mill], { ...NO_FILTERS, ticks: [tick] })

test('the Masters menu holds the lists Ravi asked for, in his groups (24 and 26 Dec)', () => {
  assert.deepEqual(MASTER_GROUPS.map((g) => [g.name, g.masters.map((m) => m.name)]), [
    ['Products', ['SKU master', 'BOM']],
    ['Fabric and printing', ['Greige and RFD fabric']],
    ['Vendors', ['Vendors']],
    ['Accessories', ['Accessories']],
    ['Company', ['Company details']],
  ])
  assert.equal(ALL_MASTERS.length, 6)
})

test('the page asks nothing about our own staff', () => {
  const words = [...vendors.fields.map((f) => f.label), ...vendors.filterFields!.map((f) => f.key), vendors.name, vendors.about, vendors.addLabel, vendors.searchHint].join(' ')
  assert.doesNotMatch(words, /staff|people|person,|department|employment|kind/i)
})

test('only what is typed once and rarely read starts hidden or stays in the form, and every box has a named part', () => {
  assert.deepEqual(usuallyHidden(vendors), ['rowState'])
  assert.deepEqual(vendors.fields.filter((f) => f.isFormOnly && !f.key.startsWith('rate-')).map((f) => f.label), ['Number of tables', 'Fabric capacity (metres a month)', 'Pieces a month', 'Rates in the ERP, lowest to highest', 'Address', 'Pincode', 'Note'])
  assert.ok(!formSectionsOf(vendors).some((s) => s.name === 'Other details'))
  assert.ok(columnChoices(vendors).some((c) => c.label === 'GSTIN'))
})

test('a vendor shows each rate of the work its type does, and nothing for work it has no rate for', () => {
  assert.equal(textInColumn(vendors, 'rates', printer), 'Block print ₹45')
  assert.equal(textInColumn(vendors, 'rates', mill), '')
})

test('every kind of work the old ERP pays for has a rate box, and the bar has its three lists', () => {
  assert.deepEqual(vendors.fields.filter((f) => f.key.startsWith('rate-')).map((f) => f.label),
    ['Block print', 'Digital print', 'Screen print', 'Marble print', 'Embroidery', 'Cutting', 'Stitching', 'Filling'].map((w) => `${w} rate (₹)`))
  assert.deepEqual(vendors.filterFields!.map((f) => f.key), ['type', 'work', 'city'])
})

test('a new vendor counts as a printer until the switch is turned off', () => {
  assert.equal(blankRow(vendors).values.usedAsPrinter, true)
  assert.deepEqual(passing('printer'), [printer])
})

test('the To check ticks find a vendor without a phone or a GSTIN', () => {
  assert.deepEqual([passing('noPhone'), passing('noGstin')], [[mill], [printer, mill]])
})

test('a vendor who does not print is not asked for alert contacts, and "no" is an answer', () => {
  assert.ok(blankLabels(vendors, printer).includes('Email for alerts'))
  assert.deepEqual(blankLabels(vendors, mill).filter((l) => ['Email for alerts', 'Phone for alerts', 'Use as printer'].includes(l)), [])
  assert.ok(blankLabels(vendors, mill).includes('GSTIN'))
})

test('a vendor needs a name and a type, and a rate of 0 is refused', () => {
  assert.deepEqual(Object.keys(formProblemsOf(vendors, blankRow(vendors), [])).sort(), ['name', 'type'])
  assert.deepEqual(Object.keys(formProblemsOf(vendors, makeVendor('A', { type: 'Printer', 'rate-filling': '0' }), [])), ['rate-filling'])
  assert.deepEqual(formProblemsOf(vendors, printer, []), {})
})

/* ==== BOXES BY VENDOR TYPE (Ravi, 24 Dec) ==== */

const boxesOf = (row: MasterRow, opened = row) => formSectionsFor(vendors, row, opened).flatMap((s) => s.fields.map((f) => f.label))
const ratesAsked = (type: string) => boxesOf(makeVendor('A', { type })).filter((l) => l.includes('rate (₹)')).map((l) => l.replace(' rate (₹)', ''))
const capacityAsked = (type: string) => boxesOf(makeVendor('A', { type })).filter((l) => /tables|capacity|Pieces/.test(l))

test('a vendor is asked only for the rates of the work its type does', () => {
  const prints = ['Block print', 'Digital print', 'Screen print', 'Marble print']
  assert.deepEqual(Object.fromEntries(VENDOR_TYPES.map((type) => [type, ratesAsked(type)])), {
    Printer: prints, 'Digital printer': ['Digital print'], 'Greige vendor': [], 'RFD vendor': [], 'Quilt filling vendor': ['Filling'], Embroidery: ['Embroidery'],
    Fabricator: ['Cutting', 'Stitching'], 'Cutting job-worker': ['Cutting'], 'Runner job-worker': prints,
  })
  assert.equal(ratesAsked('Some new type').length, 8)
  assert.deepEqual([ratesAsked(''), capacityAsked('')], [[], []])
})

test('a printer counts its tables, an RFD vendor its fabric, the others their pieces', () => {
  assert.deepEqual(['Printer', 'Digital printer', 'RFD vendor', 'Embroidery'].map(capacityAsked), [['Number of tables'], ['Fabric capacity (metres a month)'], ['Fabric capacity (metres a month)'], ['Pieces a month']])
})

test('the Rates part goes when a type has none, and alerts when the vendor does not print', () => {
  const parts = (values: MasterRow['values']) => { const row = makeVendor('A', values); return formSectionsFor(vendors, row, row).map((s) => s.name) }
  assert.deepEqual(parts({ type: 'RFD vendor', usedAsPrinter: false }), ['Vendor and work', 'Contact', 'Tax'])
  assert.deepEqual(parts({ type: 'Printer' }), ['Vendor and work', 'Rates', 'Contact', 'Printer alerts', 'Tax'])
})

test('a figure already there still shows, and clearing it does not take the box away', () => {
  assert.ok(boxesOf(printer).includes('Cutting rate (₹)'))
  assert.ok(boxesOf(makeVendor('A', { type: 'Printer', capacity: 7000 })).includes('Pieces a month'))
  assert.ok(boxesOf(makeVendor('A', { type: 'Printer', 'rate-cutting': '' }), printer).includes('Cutting rate (₹)'))
})

test('capacity reads in one column, whatever it is counted in', () => {
  const says = (values: MasterRow['values']) => textInColumn(vendors, 'capacityInWords', makeVendor('A', values))
  assert.deepEqual([says({ tables: 1 }), says({ tables: 12, capacity: 7000 }), says({ fabricCapacity: 150000 }), says({})],
    ['1 table', '12 tables, 7,000 pieces a month', '1,50,000 m a month', ''])
})

test('half a table is refused, half a metre is not', () => {
  const problems = (values: MasterRow['values']) => Object.keys(formProblemsOf(vendors, makeVendor('A', { type: 'Printer', ...values }), []))
  assert.deepEqual([problems({ tables: '12.5' }), problems({ tables: '12' }), problems({ fabricCapacity: '12.5' })], [['tables'], [], []])
})

test('many ticked vendors are offered only the boxes that suit every one of them', () => {
  const keys = (rows: MasterRow[]) => boxesForMany(vendors, rows).map((f) => f.key)
  assert.ok(!keys([]).includes('type')) /* it tells two lines of a firm apart, so only the card may change it */
  assert.ok(keys([printer]).includes('rate-block-print') && keys([printer]).includes('tables'))
  assert.ok(!keys([printer, mill]).some((k) => k.startsWith('rate-') || k === 'tables' || k === 'alertEmail'))
  assert.ok(keys([printer, mill]).includes('city'))
})

test('a vendor paid by the fabric is not missing any rates', () => {
  const rows = [makeVendor('P', { type: 'Printer' }), makeVendor('M', { type: 'RFD vendor' })]
  const checked = withChecks(vendors, knownLists({ vendors: rows }))
  assert.deepEqual(rowsPassingFilters(checked, rows, { ...NO_FILTERS, ticks: ['noRates'] }).map((r) => r.id), ['P'])
  assert.deepEqual(rows.map((row) => blankLabels(vendors, row).includes('Rates')), [true, false])
})
