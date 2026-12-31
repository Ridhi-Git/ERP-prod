/* Bulk edit on the SKU master (Ravi, 23 Dec): the master as sheets, and the agreed changes and new SKUs put back.
 * The sheet's own rules (C:\AMAZON\bulk-edit-sheet) are run on this master's columns, so the two never drift apart. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { accessoryCellsOf, linesAfter, linesWithColumns } from '../../../frontend/modules/masters/shared/accessories/accessoryColumns.ts'
import { bulkTables, canOpenBulkEdit, onlyThese, rowsAfterBulkEdit } from '../../../frontend/modules/masters/sku/bulk-edit/bulkTables.ts'
import { blankRow, boxLabelOf } from '../../../frontend/modules/masters/shared/masterShape.ts'
import { isCustomSku } from '../../../frontend/modules/masters/sku/skuMaster.ts'
import { masterById, withOwnLists } from '../../../frontend/modules/masters/masterList.ts'
import { platformsListedOn, SHOPS } from '../../../frontend/modules/masters/sku/shops/shops.ts'
import type { MasterRow } from '../../../frontend/modules/masters/shared/masterShape.ts'
import { fullTemplateAsCsv } from '../../../frontend/modules/masters/shared/excel/excelFile.ts'
import { newAccessory } from '../../../frontend/modules/masters/shared/accessories/skuAccessories.ts'
import type { BulkTable } from '../../../frontend/modules/masters/sku/bulk-edit/bulkSheet.ts'

const SHEET = 'file:///C:/AMAZON/bulk-edit-sheet/src/'
const rules = await import(`${SHEET}rules.js`)
const cells = await import(`${SHEET}cells.js`)

/* with the shops and accessories the site starts from */
const sku = withOwnLists(masterById('sku')!, {})
const makeSku = (code: string, values: MasterRow['values'] = {}, more: Partial<MasterRow> = {}): MasterRow => {
  const blank = blankRow(sku)
  return { ...blank, id: `id-${code}`, values: { ...blank.values, sku: code, ...values }, accessories: [], pictures: [], ...more }
}
const NEEDED_BOXES = ['Category', 'Sub category', 'Colour / Design name', 'Size']
const neededCells = { Category: 'Cushion', 'Sub category': 'Plain', Size: '18x18', 'Colour / Design name': 'Blue' }
const neededValues = { articleType: 'Cushion', subtype: 'Plain', size: '18x18', colour: 'Blue' }
const zip = newAccessory('zip', { kind: 'Zip', size: '20 in', use: '1', unit: 'pcs' })
const filler = newAccessory('filler', { kind: 'Filler', use: '450' }) /* the old master never says its unit */
const cushion = makeSku('RD-1', { size: '18x18', brand: 'Ridhi', exportDesign: true, consumption: 0.95, bucketSince: '2026-09-01' }, { accessories: [zip, filler] })

/* The master opened on the sheet; `type` puts words in the box of one heading. */
function openedSheet(rows: MasterRow[]) {
  const { tables, notes }: { tables: BulkTable[]; notes: string[] } = rules.workableTables(bulkTables(sku, rows))
  const sheets = Object.fromEntries(tables.map((t) => [t.id, cells.sheetDataOf(t)]))
  const gridOf = (id: string) => cells.gridOf({ spilledAt: () => undefined, patternOf: () => undefined, showNumber: String, worksheet: {
    getCellMatrix: () => ({ getMatrix: () => sheets[id].cellData }), getRowCount: () => sheets[id].rowCount, getColumnCount: () => sheets[id].columnCount } })
  const type = (id: string, row: number, words: Record<string, string | number>) => {
    for (const [label, v] of Object.entries(words)) {
      const at = tables.find((t) => t.id === id)!.columns.findIndex((c) => c.label === label)
      assert.notEqual(at, -1, `no heading ${label}`)
      sheets[id].cellData[row][at] = { ...sheets[id].cellData[row][at], v }
    }
  }
  return { notes, type, review: () => rules.reviewWorkbook(tables, gridOf) }
}
const says = (review: { problems: { say: string }[] }) => review.problems.map((p) => p.say)

test('every box of the SKU form is a column once, with State; a list box has its list', () => {
  const [skus, fresh] = bulkTables(sku, [])
  const labels = skus.columns.map((c) => c.label)
  for (const field of sku.fields) assert.equal(labels.includes(boxLabelOf(field)), !field.isOffSheet, field.label)
  assert.equal(new Set(skus.columns.map((c) => c.label)).size, skus.columns.length)
  assert.equal(skus.columns.filter((c) => c.kind === 'choice' && !c.choices?.length).length, 0)
  assert.deepEqual([skus, fresh].map((t) => t.columns.filter((c) => c.isNeeded).map((c) => c.label)), [[...NEEDED_BOXES, 'State'], NEEDED_BOXES])
})

test('a SKU goes on the sheet and comes back with nothing changed, a filler without a unit and an old brand included', () => {
  const rows = [cushion, makeSku('RD-2', { brand: 'Old brand', packOf: '2' }, { isActive: false })]
  assert.deepEqual(openedSheet(rows).review(), { changes: [], added: [], problems: [], doubts: [], leftOut: [], skuCount: 0 })
})

test('changes land on their own SKU, each kept in its own form; the old rows are not touched', () => {
  const rows = [cushion, makeSku('RD-2')], before = JSON.stringify(rows)
  const { type, review } = openedSheet(rows)
  type('skus', 1, { Size: '40x40', 'Export design': '', 'Consumption (m per piece)': 1.2, State: 'Inactive' })
  type('skus', 1, { 'Zip size': '16 in' })
  const [first, second] = rowsAfterBulkEdit(sku, rows, review())
  assert.deepEqual([first.values.size, first.values.exportDesign, first.values.consumption, first.isActive], ['40x40', false, 1.2, false])
  assert.deepEqual(first.accessories?.map((a) => [a.kind, a.size, a.use, a.unit]), [['Zip', '16 in', '1', 'pcs'], ['Filler', '', '450', '']])
  assert.equal(new Set(first.accessories?.map((a) => a.id)).size, 2)
  assert.equal(second, rows[1])
  assert.equal(JSON.stringify(rows), before)
})

test('the colour of a ruffle goes on the sheet and comes back', () => {
  const ruffle = newAccessory('ruffle', { kind: 'Ruffle', type: 'Cambric', colour: 'Sage', use: '0.4', unit: 'm' })
  const rows = [makeSku('RD-1', {}, { accessories: [ruffle] })]
  assert.deepEqual(openedSheet(rows).review().changes, [])
  const { type, review } = openedSheet(rows)
  type('skus', 1, { 'Fabric 2 colour': 'Rust' })
  assert.deepEqual(rowsAfterBulkEdit(sku, rows, review())[0].accessories?.map((a) => [a.type, a.colour, a.use]), [['Cambric', 'Rust', '0.4']])
})

test('new SKUs are added at the end with only what was typed, their accessories with them', () => {
  const { type, review } = openedSheet([cushion])
  type('new', 1, { ...neededCells, SKU: 'RD-9', Brand: 'cpc', 'Consumption (m per piece)': 0.5, 'Export design': 'yes' })
  type('new', 2, { ...neededCells, SKU: '000124', State: 'inactive' })
  type('accessories', 1, { SKU: 'RD-9', Accessory: 'Zip', 'Length or size': '16 in' })
  const rows = rowsAfterBulkEdit(sku, [cushion], review())
  assert.deepEqual(rows.map((r) => r.values.sku), ['RD-1', 'RD-9', '000124'])
  assert.equal(rows[0], cushion)
  assert.deepEqual(rows[1].values, { ...blankRow(sku).values, ...neededValues, sku: 'RD-9', brand: 'CPC', consumption: 0.5, exportDesign: true })
  assert.deepEqual(rows[1].accessories?.map((a) => [a.kind, a.size]), [['Zip', '16 in']])
  assert.deepEqual([rows[1].isActive, rows[2].isActive, rows[2].accessories], [true, false, []])
  assert.equal(new Set(rows.map((r) => r.id)).size, 3)
})

test('a new SKU without its size stops the save, and clearing one on a SKU does too', () => {
  const { type, review } = openedSheet([makeSku('RD-1', neededValues)])
  type('new', 1, { ...neededCells, SKU: 'RD-9', Size: '' })
  type('skus', 1, { 'Sub category': '' })
  const problems = says(review())
  assert.equal(problems.length, 2)
  assert.ok(problems.some((p) => /RD-9.*Size.*must be filled in/.test(p)) && problems.some((p) => /RD-1.*Sub category.*must be filled in/.test(p)), problems.join())
})

test('an old SKU with a gap does not stop other changes to it', () => {
  const { type, review } = openedSheet([makeSku('RD-1')])
  type('skus', 1, { Printer: 'Test printer' })
  assert.deepEqual([says(review()), review().changes.length], [[], 1])
})

test('a .5 kept by the SKU form does not block a change to another accessory line', () => {
  const ruffle = newAccessory('ruffle', { kind: 'Ruffle', use: '.5' })
  const { type, review } = openedSheet([makeSku('RD-1', {}, { accessories: [zip, ruffle] })])
  type('accessories', 1, { 'Length or size': '16 in' })
  assert.deepEqual([says(review()), review().changes.length], [[], 1])
})

test('a live master opens for Bulk edit only once its rows are up, a failed reload included; a design page always', () => {
  const live = [{ isLoading: true }, { isLoading: false }, { isLoading: false, problem: 'No line' }, { isLoading: true, loadedAt: 'x' }, { isLoading: false, loadedAt: 'x', problem: 'No line' }]
  assert.deepEqual(live.map((status) => canOpenBulkEdit(true, status)), [false, false, false, false, true])
  assert.equal(canOpenBulkEdit(false, { isLoading: false }), true)
})

test('a new SKU with a code the master has, or a wrong figure, stops the save', () => {
  const { type, review } = openedSheet([cushion])
  type('new', 1, { ...neededCells, SKU: 'rd-1' })
  type('new', 2, { ...neededCells, SKU: 'RD-9', 'Consumption (m per piece)': 'half' })
  assert.match(says(review())[0], /rd-1 is already in the master/)
  assert.match(says(review())[1], /RD-9: Consumption \(m per piece\) must be a number/)
})

test('a SKU the master has twice is kept off the sheet, is named, and cannot be added a third time', () => {
  const { notes, type, review } = openedSheet([cushion, makeSku('rd-1 '), makeSku('RD-2')])
  assert.match(notes[0], /RD-1, rd-1/)
  type('new', 1, { ...neededCells, SKU: 'Rd-1' })
  assert.match(says(review())[0], /already in the master/)
})

test('clearing a figure keeps it blank, not 0', () => {
  const { type, review } = openedSheet([cushion])
  type('skus', 1, { 'Consumption (m per piece)': '' })
  assert.equal(rowsAfterBulkEdit(sku, [cushion], review())[0].values.consumption, '')
})

test('each Etsy shop is one column under its real name, tied to no brand (Ravi, 24 Dec), on both SKU sheets', () => {
  const shopsOn = (table: BulkTable) => table.columns.map((c) => c.label).filter((label) => /etsy/i.test(label))
  const [skus, newSkus] = bulkTables(sku, [cushion])
  const shops = ['Etsy Cotton Print Club', 'Etsy Floral Print Co', 'Etsy Fabric Craft India', 'Etsy Linen Shop', 'Etsy The Timeless Textiles']
  assert.deepEqual([shopsOn(skus), shopsOn(newSkus)], [shops, shops])
})

test('Yes under a shop is saved for that shop and lists the SKU there; No is saved too, and is not the same as blank (Ravi, 25 Dec)', () => {
  const sheet = openedSheet([cushion])
  sheet.type('skus', 1, { 'Etsy Linen Shop': 'yes', 'Ridhi Shopify': 'No' })
  const [row] = rowsAfterBulkEdit(sku, [cushion], sheet.review())
  assert.deepEqual([row.values['shop-etsy-linen-shop'], row.values['shop-ridhi-shopify'], row.values['shop-cpc-shopify']], ['Yes', 'No', cushion.values['shop-cpc-shopify']])
  assert.deepEqual(platformsListedOn(row, SHOPS), ['Etsy'])
})

test('a SKU typed under a shop is refused with the two answers it takes', () => {
  const sheet = openedSheet([cushion])
  sheet.type('skus', 1, { 'Ridhi Shopify': 'RS-77' })
  const { problems, changes } = sheet.review()
  assert.equal(changes.length, 0)
  assert.match(says({ problems })[0], /Ridhi Shopify must be one of: Yes, No/)
})

test('a box size fills a blank Box with a word its list has, on both SKU sheets', () => {
  for (const { columns } of bulkTables(sku, [cushion]).slice(0, 2)) {
    const { fills } = columns.find((c) => c.key === 'boxSize')!
    assert.ok(columns.find((c) => c.key === fills!.key)!.choices!.includes(fills!.words))
    assert.deepEqual(columns.filter((c) => c.fills).map((c) => c.key), ['fabric2', 'fabric2Colour', 'fabric2Use', 'zipLength', 'zipCount', 'hookCount', 'fillerUse', 'laceUse', 'buttonSize', 'buttonCount', 'label', 'boxSize'])
  }
})

test('Printed and Cutting required are no columns of the sheet or its template, and a save leaves what they say alone (Ravi, 24 Dec)', () => {
  const row = { ...blankRow(sku), id: '1', values: { ...blankRow(sku).values, sku: 'A1', cuttingRequired: true } }
  const labels = bulkTables(sku, [row]).flatMap((table) => table.columns.map((column) => column.label))
  assert.deepEqual([labels.includes('Printed'), labels.includes('Cutting required'), labels.includes('Printing type')], [false, false, true])
  assert.doesNotMatch(fullTemplateAsCsv(sku), /Printed|Cutting required/)
  const [saved] = rowsAfterBulkEdit(sku, [row], { changes: [{ code: 'A1', key: 'size', label: 'Size', before: '', after: '18x18' }], added: [] })
  assert.deepEqual([saved.values.size, saved.values.cuttingRequired], ['18x18', true])
})

/* ==== THE SAME COLUMNS AS THE MASTER ==== */

test("both SKU sheets and the template stand in the master's own column order, and say nothing the master dropped (Ravi, 24 Dec)", () => {
  const [skus, fresh] = bulkTables(sku, [])
  const labels = skus.columns.map((c) => c.label)
  assert.deepEqual(labels.slice(0, 48), ['SKU', 'Brand', 'Category', 'Sub category', 'Colour / Design name', 'Size', 'Pack of', 'Bucket',
    'Fabric 1', 'Fabric 1 process type', 'Consumption (m per piece)', 'Printing type', 'Printer', 'Ruffle', 'Fabric 2', 'Fabric 2 process type', 'Fabric 2 colour', 'Fabric 2 consumption (m per piece)',
    'Fabric 3', 'Fabric 3 process type', 'Fabric 3 colour', 'Fabric 3 consumption (m per piece)', 'Zip', 'Zip size', 'Zip quantity', 'Hook', 'Hook quantity',
    'Filler', 'Filler quantity', 'Filler unit', 'Lace', 'Lace quantity', 'Lace unit', 'Button', 'Button size', 'Button quantity', 'Label', 'Label brand', 'Others',
    'Polybag type', 'Polybag size', 'Box', 'Box size', 'Tag 1', 'Tag 2', 'Tag 3', 'Made by', 'ASIN'])
  assert.deepEqual(fresh.columns.map((c) => c.label), labels)
  assert.deepEqual(fullTemplateAsCsv(sku).slice(1, -1).split('","'), labels.slice(0, -1))
})

test('label, others, polybag, box and tags are typed on the sheet and saved in their boxes; an old polybag stays until its type is picked (Ravi, 26 Dec)', () => {
  const rows = [makeSku('A', { polybagType: 'Polybag', polybagSize: '12x10' }), makeSku('B', { polybagType: 'Polybag' })]
  const { type, review } = openedSheet(rows)
  assert.deepEqual(review().changes, [])
  type('skus', 1, { 'Label brand': 'cpc', Label: 'Yes', Others: 'Ribbon', 'Polybag type': 'ld bag', Box: 'Yes', 'Box size': '13x11x4', 'Tag 1': 'Price tag', 'Tag 3': 'Wash care' })
  assert.deepEqual(says(review()), [])
  const [a, b] = rowsAfterBulkEdit(sku, rows, review())
  assert.deepEqual(['hasLabel', 'label', 'others', 'polybagType', 'polybagSize', 'box', 'boxSize', 'tag1', 'tag2', 'tag3'].map((key) => a.values[key]),
    ['Yes', 'CPC', 'Ribbon', 'LD bag', '12x10', 'Yes', '13x11x4', 'Price tag', '', 'Wash care'])
  assert.equal(b, rows[1])
})

test('an old Other line does not stop a save of the SKU that has it', () => {
  const rows = [makeSku('A', {}, { accessories: [newAccessory('o', { kind: 'Other', type: 'Bow' })] })]
  const kinds = (of: typeof rows) => bulkTables(sku, of).find((table) => table.id === 'accessories')!.columns.find((c) => c.key === 'kind')!.choices!
  assert.deepEqual([kinds(rows).includes('Other'), kinds([makeSku('B', {})]).includes('Other')], [true, false])
})

test('Bucket since is no column of the sheet, and a tag used in one tag column is offered in all three', () => {
  const [skus] = bulkTables(sku, [makeSku('A', { tag2: 'Wash care', bucket: 'Topseller', bucketSince: '2026-12-01' })])
  assert.equal(skus.columns.some((c) => c.label === 'Bucket since'), false)
  assert.deepEqual(['tag1', 'tag2', 'tag3'].map((key) => skus.columns.find((c) => c.key === key)!.words?.inUse), [['Wash care'], ['Wash care'], ['Wash care']])
})

const ruffleLine = newAccessory('r', { kind: 'Ruffle', type: 'Cambric', use: '4.7', unit: 'm' })
const linesIn = (row: MasterRow) => row.accessories!.map((a) => [a.kind, a.type, a.colour, a.size, a.use, a.unit].join('/'))

test('each accessory is in one place: its own columns, or the Accessories sheet when they cannot show all of it', () => {
  const second = newAccessory('r2', { kind: 'Ruffle', type: 'Poplin', use: '1', unit: 'm' })
  const redZip = newAccessory('z', { kind: 'Zip', colour: 'Red', size: '20 in' })
  const rows = [makeSku('A', {}, { accessories: [ruffleLine, second, redZip, newAccessory('l', { kind: 'Lace' })] }), makeSku('B', {}, { accessories: [newAccessory('bare', { kind: 'Ruffle', unit: 'm' })] })]
  const [skus, , lines] = bulkTables(sku, rows)
  assert.deepEqual([skus.rows[0].cells.fabric2, skus.rows[0].cells.zipLength, skus.rows[1].cells.ruffle, skus.rows[1].cells.fabric2], ['Cambric', '', 'Yes', ''])
  assert.deepEqual(lines.rows.map((r) => [r.code, r.cells.kind, r.cells.type]), [['A', 'Ruffle', 'Poplin'], ['A', 'Zip', '']])
  assert.deepEqual([skus.rows[0].cells.laceThere, skus.rows[0].cells.zipThere], ['Yes', 'Yes'])
  assert.deepEqual(openedSheet(rows).review().changes, [])
})

test('ruffle, piping, zip and filler typed in their columns become lines, and the other lines stay', () => {
  const lace = newAccessory('l', { kind: 'Lace', use: '2', unit: 'm' })
  const rows = [makeSku('A', {}, { accessories: [ruffleLine, lace] })]
  const { type, review } = openedSheet(rows)
  type('skus', 1, { 'Fabric 2 colour': 'Rust', 'Fabric 3': 'Poplin', 'Fabric 3 consumption (m per piece)': 0.5, Zip: 'Yes', 'Zip size': '20 in', 'Zip quantity': 1, Filler: 'Yes', 'Filler quantity': 450, 'Filler unit': 'g' })
  assert.deepEqual(says(review()), [])
  assert.deepEqual(linesIn(rowsAfterBulkEdit(sku, rows, review())[0]),
    ['Ruffle/Cambric/Rust//4.7/m', 'Lace////2/m', 'Piping/Poplin///0.5/m', 'Zip///20 in/1/pcs', 'Filler////450/g'])
})

test('a ruffle is taken off by clearing its columns; Ruffle cleared alone is refused, as it would say yes and no', () => {
  const rows = [makeSku('A', {}, { accessories: [ruffleLine, zip] })]
  const { type, review } = openedSheet(rows)
  type('skus', 1, { Ruffle: '' })
  assert.match(says(review())[0], /A: Ruffle is blank, but Fabric 2, Fabric 2 consumption \(m per piece\) are filled in/)
  type('skus', 1, { 'Fabric 2': '', 'Fabric 2 consumption (m per piece)': '' })
  assert.deepEqual(says(review()), [])
  assert.deepEqual(linesIn(rowsAfterBulkEdit(sku, rows, review())[0]), ['Zip///20 in/1/pcs'])
})

test('a line changed on the Accessories sheet and one in the columns are both kept, also on a new SKU', () => {
  const rows = [makeSku('A', {}, { accessories: [ruffleLine, newAccessory('l', { kind: 'Lace', colour: 'White', use: '2', unit: 'm' })] })]
  const { type, review } = openedSheet(rows)
  type('skus', 1, { 'Fabric 2': 'Poplin' })
  type('accessories', 1, { 'Used per piece': 3 })
  type('new', 1, { ...neededCells, SKU: 'N1', Ruffle: 'yes', 'Fabric 2': 'Cambric' })
  const [old, added] = rowsAfterBulkEdit(sku, rows, review())
  assert.deepEqual([linesIn(old), linesIn(added)], [['Ruffle/Poplin///4.7/m', 'Lace//White//3/m'], ['Ruffle/Cambric////m']])
  assert.equal('fabric2' in added.values, false)
})

test('an ASIN pasted with a hidden mark or a space is kept clean, as on the card', () => {
  const rows = [makeSku('A'), makeSku('B')]
  const { type, review } = openedSheet(rows)
  type('skus', 1, { ASIN: 'B0ABCD123\u200B4' })
  type('skus', 2, { ASIN: '\u200EB0AB CD1234' })
  assert.deepEqual(rowsAfterBulkEdit(sku, rows, review()).map((r) => r.values.asin), ['B0ABCD1234', 'B0ABCD1234'])
})

test('a misspelt cloth is asked about in all three fabric columns, and never stops the save (Ravi, 24 Dec)', () => {
  const rows = [cushion, ...Array.from({ length: 10 }, (_, i) => makeSku(`RS-${i}`, { ...neededValues, fabric: 'Sheeting 72' }))]
  const { type, review } = openedSheet(rows)
  type('skus', 1, { 'Fabric 1': 'Shetting 72' })
  type('new', 1, { SKU: 'RD-9', ...neededCells, 'Fabric 3': 'Shetting 72', 'Colour / Design name': 'Bright Red' })
  const { doubts, problems, changes, added } = review()
  assert.deepEqual(doubts.map((d: { code: string; label: string; better?: string }) => [d.code, d.label, d.better]), [['RD-1', 'Fabric 1', 'Sheeting 72'], ['RD-9', 'Fabric 3', 'Sheeting 72']])
  assert.deepEqual([problems.length, changes.length, added.length], [0, 1, 1])
})

test('words are offered on every sheet, from all the SKUs; the codes, which are never repeated, are not', () => {
  const tables = onlyThese(bulkTables(sku, [cushion, makeSku('RD-2', { size: '20x20' })]), [cushion])
  const [skus, fresh] = [tables[0], bulkTables(sku, [cushion])[1]]
  const offered = (table: BulkTable, key: string) => table.columns.find((c) => c.key === key)!.words?.inUse
  assert.deepEqual([offered(skus, 'size'), offered(fresh, 'size')], [['18x18', '20x20'], ['18x18']])
  for (const key of ['sku', 'asin', 'brand', 'shop-ridhi-amazon']) assert.equal(offered(skus, key), undefined, key)
})

test('a printer, category or cloth no SKU has is asked about without a guess; a new colour or size is not', () => {
  const { type, review } = openedSheet([makeSku('RD-1', { ...neededValues, printer: 'Mohan Prints', fabric: 'Canvas' })])
  type('skus', 1, { Printer: 'Sundar Arts', Category: 'Lampshade', 'Fabric 1': 'Linen', 'Colour / Design name': 'Marigold Trellis', Size: '33x33' })
  const { doubts } = review()
  assert.deepEqual(doubts.map((d: { label: string }) => d.label).sort(), ['Category', 'Fabric 1', 'Printer'])
  assert.ok(doubts.every((d: { better?: string }) => d.better === undefined))
})

test('the accessories sheet offers the words of its own lines', () => {
  const accessories = bulkTables(sku, [makeSku('RD-1', {}, { accessories: [newAccessory('r', { kind: 'Ruffle', type: 'Cambric', colour: 'Rust', size: '4 in', unit: 'm', use: '0.45' }), newAccessory('l', { kind: 'Lace', type: 'Cotton', colour: 'Ivory' })] })]).find((t) => t.id === 'accessories')!
  const offered = accessories.columns.find((c) => c.key === 'colour')!.words!.inUse
  assert.ok(offered.length > 0 && offered.every((word) => ['Rust', 'Ivory'].includes(word)))
})

test('the sheets have one Custom column, straight after the last Etsy shop, and Yes there makes a custom SKU (Ravi, 25 Dec)', () => {
  for (const { columns } of bulkTables(sku, [cushion]).slice(0, 2)) {
    const labels = columns.map((column) => column.label)
    assert.deepEqual(labels.filter((label) => /custom/i.test(label)), ['Custom'])
    assert.equal(labels[labels.indexOf('Custom') - 1], 'Etsy The Timeless Textiles')
  }
  const sheet = openedSheet([cushion])
  sheet.type('skus', 1, { Custom: 'Yes' })
  assert.deepEqual([isCustomSku(cushion), isCustomSku(rowsAfterBulkEdit(sku, [cushion], sheet.review())[0])], [false, true])
})

/* ---- details filled in for an accessory that had none (25 Dec) ---- */
const after = (lines: Parameters<typeof newAccessory>[1][], changed: Record<string, string>, sheetLines?: Parameters<typeof linesAfter>[2]['sheetLines']) =>
  linesIn({ ...cushion, accessories: linesAfter({ ...cushion, accessories: lines.map((line, i) => newAccessory(`l${i}`, line)) }, changed, { lines: linesWithColumns(sku), sheetLines }) })

test('a zip or filler without details is completed, not joined by a second one', () => {
  assert.deepEqual(after([{ kind: 'Zip' }], { zipLength: '20 in', zipCount: '1' }), ['Zip///20 in/1/pcs'])
  assert.deepEqual(after([{ kind: 'Filler' }, { kind: 'Lace', type: 'Net' }], { fillerUse: '450' }), ['Filler////450/', 'Lace/Net////'])
  assert.deepEqual(after([{ kind: 'Zip', colour: 'White' }], { zipLength: '20 in' }), ['Zip//White/20 in//pcs'])
})

test('it is completed also when the Accessories sheet was changed, and a zip with details of its own stays beside the new one', () => {
  const white = newAccessory('b', { kind: 'Zip', colour: 'White' }), lace = newAccessory('c', { kind: 'Lace', type: 'Net' })
  assert.equal(after([{ kind: 'Zip', colour: 'White' }], { zipLength: '20 in' }, [white, lace]).filter((line) => line.startsWith('Zip')).length, 1)
  assert.equal(after([{ kind: 'Zip', colour: 'White', size: '16 in' }], { zipLength: '20 in' }).length, 2)
})

test('a filler unit alone is refused, on a new SKU too, as it would not be kept', () => {
  const [table] = bulkTables(sku, [cushion])
  assert.deepEqual(table.columns.find((column) => column.key === 'fillerUnit')?.needsOneOf, ['fillerThere', 'fillerUse'])
  assert.equal(accessoryCellsOf({ ...cushion, accessories: linesAfter({ ...cushion, accessories: [] }, { fillerUnit: 'kg' }, { lines: linesWithColumns(sku) }) }, linesWithColumns(sku)).fillerUnit, '')
})

test('the SKUs and the New SKUs sheet both fill the boxes that like SKUs have, a zip and its number included (Ravi, 26 Dec)', () => {
  const rows = ['A', 'B'].map((code) => makeSku(code, { ...neededValues, maker: 'Unit 1' }, { accessories: [zip] }))
  for (const table of bulkTables(sku, rows).slice(0, 2)) {
    const headings = table.columns.map((column) => column.label), typed: Record<string, string> = { 'Sub category': 'Plain', Size: '18x18' }
    const grid = [headings, headings.map((heading) => typed[heading] ?? '')]
    const asGrid = { rowCount: 2, columnCount: headings.length, cellAt: (row: number, column: number) => ({ value: grid[row][column] }) }
    const fills: { column: number; words: string }[] = rules.linkedFills(table, asGrid, Object.keys(typed).map((heading) => ({ row: 1, column: headings.indexOf(heading) })))
    assert.deepEqual(Object.fromEntries(fills.map(({ column, words }) => [headings[column], words])), { Category: 'Cushion', 'Made by': 'Unit 1', Zip: 'Yes', 'Zip size': '20 in', 'Zip quantity': '1' }, table.name)
  }
})

test('a slip in an accessory size of the sheet is asked about, as in the other columns of words', () => {
  const rows = Array.from({ length: 10 }, (_, i) => makeSku(`L-${i}`, {}, { accessories: [newAccessory('z', { kind: 'Zip', size: 'Twenty inch' })] }))
  const { words } = bulkTables(sku, rows)[0].columns.find((column) => column.key === 'zipLength')!
  assert.equal(words?.doubtOf('Twenty inc')?.better, 'Twenty inch')
})

test('a SKU with a zip on the Other accessories sheet at this moment is not offered a second one; one kept without details is (review, 26 Dec)', () => {
  const [skus, newSkus] = bulkTables(sku, ['A', 'B'].map((code) => makeSku(code, { ...neededValues }, { accessories: [zip] })))
  const row = { sku: 'C', ...neededValues } as Record<string, string>
  const lineOf = (line: Parameters<typeof newAccessory>[1]) => [newAccessory('z', { kind: 'zip', ...line })]
  for (const { linkedWords } of [skus, newSkus]) {
    assert.equal(linkedWords!(row, ['size'], lineOf({ colour: 'White', size: '14 in', use: '1', unit: 'pcs' })).zipLength, undefined)
    assert.equal(linkedWords!(row, ['size'], lineOf({ colour: 'White' })).zipLength, '20 in')
    assert.equal(linkedWords!(row, ['size']).zipLength, '20 in')
  }
})

test('a box size that is off the sheet, as Box was deleted, still keeps a polybag from being offered', () => {
  const packed = (code: string, values: MasterRow['values']) => makeSku(code, { ...neededValues, packOf: 1, ...values })
  const [skus] = bulkTables(sku, [packed('P1', { polybagSize: '10x8' }), packed('P2', { polybagSize: '10x8' }), packed('A', { size: '10x10', box: 'Yes', boxSize: '14x5x5' }), packed('B', { size: '10x10' })])
  const offered = (code: string) => skus.linkedWords!({ sku: code, ...neededValues, packOf: '1' } as Record<string, string>, ['size']).polybagSize
  assert.deepEqual([offered('A'), offered('B')], ['', '10x8'])
})

test('with only ticked SKUs open, boxes still fill from the SKUs that were not ticked', () => {
  const rows = ['A', 'B', 'C'].map((code) => makeSku(code, { ...neededValues }, { accessories: code === 'C' ? [] : [zip] })).slice(0, 2)
  const ticked = makeSku('T', { ...neededValues, size: '30x30' })
  const [skus] = onlyThese(bulkTables(sku, [...rows, ticked]), [ticked])
  assert.equal(skus.rows.length, 1)
  assert.equal(skus.linkedWords!({ ...skus.rows[0].cells, size: String(neededValues.size) }, ['size']).zipLength, '20 in')
})

test('hooks and buttons are counted in pieces, in their own columns', () => {
  const row = makeSku('H-1', {}, { accessories: [newAccessory('h', { kind: 'Hook', type: 'Metal', use: '4', unit: 'pcs' }), newAccessory('b', { kind: 'Button', use: '3', unit: 'pcs' })] })
  const { cells } = bulkTables(sku, [row])[0].rows[0]
  assert.deepEqual([cells.hookThere, cells.hookCount, cells.buttonCount], ['Yes', '4', '3'])
  const typed = linesAfter({ ...row, accessories: [] }, { hookCount: '2', buttonCount: '5' }, { lines: linesWithColumns(sku) })
  assert.deepEqual(typed.map(({ kind, use, unit }) => [kind, use, unit]), [['Hook', '2', 'pcs'], ['Button', '5', 'pcs']])
})
