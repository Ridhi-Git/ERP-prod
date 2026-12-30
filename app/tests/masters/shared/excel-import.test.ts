/* A filled vendor sheet read in from Excel (Ravi, 25 Dec). Every name, phone and tax number here is made up. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { changeInWords, importPlan } from '../../../frontend/modules/masters/shared/excel/excelImport.ts'
import { masterAsCsv } from '../../../frontend/modules/masters/shared/excel/excelFile.ts'
import { blankRow, boxLabelOf } from '../../../frontend/modules/masters/shared/masterShape.ts'
import { masterById } from '../../../frontend/modules/masters/masterList.ts'
import type { MasterRow } from '../../../frontend/modules/masters/shared/masterShape.ts'
import { listAfterSave } from '../../../frontend/modules/masters/shared/changes/rowChanges.ts'
import { DATE_CELL, gridOfCsv, namedSheetsOfFile } from '../../../frontend/modules/masters/shared/excel/spreadsheetFile.ts'
import type { NamedSheet } from '../../../frontend/modules/masters/shared/excel/spreadsheetFile.ts'

const vendors = masterById('vendors')!
const makeVendor = (name: string, values: MasterRow['values'], isActive = true): MasterRow =>
  ({ ...blankRow(vendors), id: `id-${name}`, isActive, values: { ...blankRow(vendors).values, name, ...values } })
const tab = (name: string, lines: Record<string, string>[], isHidden = false): NamedSheet => {
  const headings = [...new Set(['Vendor *', 'Vendor type *', ...lines.flatMap((line) => Object.keys(line))])]
  return { name, isHidden, grid: [headings, ...lines.map((line) => headings.map((heading) => line[heading] ?? ''))] }
}
const vendorLine = (name: string, type: string, more: Record<string, string> = {}) => ({ 'Vendor *': name, 'Vendor type *': type, ...more })
const readIn = (lines: Record<string, string>[], rows: MasterRow[] = []) => {
  let made = 0
  return importPlan(vendors, [tab('Vendors', lines)], rows, () => `new-${++made}`)
}
const whyLeftOut = (lines: Record<string, string>[], rows: MasterRow[] = []) => readIn(lines, rows).leftOut

/* ==== NEW AND KNOWN VENDORS ==== */

test('a new vendor comes in with its figures as numbers, its codes clean and Use as printer as answered', () => {
  const { save, count, leftOut } = readIn([vendorLine('Made-up Prints', 'printer', { 'Number of tables': '1,200', 'Block print rate (₹)': '18.5', GSTIN: '08 ABCDE1234F1Z5', 'Use as printer': 'No', City: ' Jaipur ' })])
  const { name, type, tables, gstin, usedAsPrinter, city } = save.put[0].values
  assert.deepEqual([name, type, tables, save.put[0].values['rate-block-print'], gstin, usedAsPrinter, city], ['Made-up Prints', 'Printer', 1200, 18.5, '08ABCDE1234F1Z5', false, 'Jaipur'])
  assert.deepEqual([count, leftOut, save.put[0].isActive, save.remove], ['1 new', [], true, []])
})

test('Use as printer left blank starts on, as on the New vendor card', () => {
  assert.equal(readIn([vendorLine('A', 'Printer')]).save.put[0].values.usedAsPrinter, true)
})

test('a vendor already in the list gets the filled cells, and a blank cell empties nothing', () => {
  const kept = makeVendor('Made-up Prints', { type: 'Printer', city: 'Jaipur', phone: '0000000000', usedAsPrinter: false })
  const plan = readIn([vendorLine('  made-up   prints', 'PRINTER', { City: 'Ajmer', Phone: '', 'Use as printer': '' })], [kept])
  assert.deepEqual(plan.save.put, [{ ...kept, values: { ...kept.values, city: 'Ajmer' } }])
  assert.deepEqual([plan.count, plan.changes.map(changeInWords)], ['1 changed', ['City: Jaipur → Ajmer']])
})

test('the same firm doing another kind of work is a vendor of its own', () => {
  const plan = readIn([vendorLine('A', 'Fabricator')], [makeVendor('A', { type: 'Printer' })])
  assert.equal(plan.count, '1 new')
})

test('importing the same sheet twice changes nothing the second time', () => {
  const lines = [vendorLine('A', 'Printer', { 'Number of tables': '12', Phone: '0000000000', Pincode: '302001', 'Use as printer': 'Yes' }), vendorLine('B', 'RFD vendor')]
  const rows = listAfterSave({ rows: [], before: {} }, readIn(lines).save).rows
  const again = readIn(lines, rows)
  assert.deepEqual([again.count, again.unchanged, again.save.put], ['', 2, []])
})

test('our own download comes back in without changing a thing, even where the ERP holds something odd', () => {
  const rows = [makeVendor('A', { type: 'Printer', phone: '12', rateList: 'Block print ₹4–9', capacity: 7000, usedAsPrinter: true }), makeVendor('B', { type: 'Some ERP type', state: 'Rajasthan', usedAsPrinter: false, pincode: '302001' })]
  const plan = importPlan(vendors, [{ name: '', isHidden: false, grid: gridOfCsv(masterAsCsv(vendors, rows)) }], rows)
  assert.deepEqual([plan.save.put, plan.unchanged, plan.leftOut, plan.notUsed, plan.unreadColumns], [[], 2, [], [], []])
})

/* ==== LINES THAT CANNOT BE USED ==== */

test('a wrong line is left out with its Excel row and every reason, and the good ones still come in', () => {
  const plan = readIn([vendorLine('A', 'Printer'), vendorLine('B', 'Printer', { Phone: '123', 'Number of tables': '2.5', 'Use as printer': 'maybe' }), vendorLine('C', 'Printer')])
  assert.deepEqual(plan.save.put.map((row) => row.values.name), ['A', 'C'])
  assert.equal(plan.leftOut.length, 1)
  assert.equal(plan.leftOut[0].where, '3')
  for (const reason of [/^B \(Printer\):/, /Phone: A phone number has 10 digits/, /Number of tables must be a whole number/, /Use as printer must be Yes or No, not “maybe”/]) assert.match(plan.leftOut[0].why, reason)
})

test('a line without its name or type, or with a type nobody knows, is left out', () => {
  assert.match(whyLeftOut([{ City: 'Jaipur' }])[0].why, /Fill in the vendor\. Fill in the vendor type\./)
  assert.match(whyLeftOut([vendorLine('A', 'Dyer')])[0].why, /Vendor type “Dyer” is not in the list: Printer, Digital printer/)
})

test('the second line of the same vendor and type is left out', () => {
  const plan = readIn([vendorLine('A', 'Printer', { City: 'Jaipur' }), vendorLine('a ', 'Printer', { City: 'Ajmer' })])
  assert.deepEqual([plan.save.put.map((row) => row.values.city), plan.leftOut.map((l) => l.where)], [['Jaipur'], ['3']])
})

test('an inactive vendor, or one the list has twice, is not touched', () => {
  assert.match(whyLeftOut([vendorLine('A', 'Printer', { City: 'X' })], [makeVendor('A', { type: 'Printer' }, false)])[0].why, /inactive/)
  const twins = [makeVendor('A', { type: 'Printer' }), { ...makeVendor('A', { type: 'Printer' }), id: 'twin' }]
  assert.match(whyLeftOut([vendorLine('A', 'Printer', { City: 'X' })], twins)[0].why, /2 times/)
})

test('a cell Excel turned into a date or an error is refused, not saved as it reads', () => {
  assert.match(whyLeftOut([vendorLine('A', 'Printer', { Note: DATE_CELL })])[0].why, /Note is a date in Excel/)
  assert.match(whyLeftOut([vendorLine('A', 'Printer', { City: '#N/A' })])[0].why, /City has the Excel error #N\/A/)
})

/* ==== CELLS THAT ARE NOT ABOUT THE VENDOR ==== */

test('a rate for work the vendor does not do is not used, and it is said', () => {
  const plan = readIn([vendorLine('A', 'Printer', { 'Cutting rate (₹)': '3', 'Block print rate (₹)': '18' }), vendorLine('B', 'Printer', { 'Use as printer': 'No', 'Phone for alerts': '0000000000' })])
  assert.deepEqual(plan.save.put.map(({ values }) => [values['rate-cutting'], values['rate-block-print'], values.alertPhone]), [['', 18, ''], ['', '', '']])
  assert.deepEqual(plan.notUsed, [{ where: '2', why: 'A (Printer): Cutting rate (₹) (not asked for this vendor)' }, { where: '3', why: 'B (Printer): Phone for alerts (not asked for this vendor)' }])
})

test('a column nobody knows is named', () => {
  assert.deepEqual(readIn([vendorLine('A', 'Printer', { 'Bank account': '1' })]).unreadColumns, ['Bank account'])
})

test('a second Phone column and words without a heading are named, not lost unseen', () => {
  const grid = [['Vendor', 'Vendor type', 'Phone', 'Phone', '', 'Remark'], ['A', 'Printer', '', '0000000000', 'call first', '']]
  assert.deepEqual(importPlan(vendors, [{ name: '', isHidden: false, grid }], []).unreadColumns, ['the second Phone (column D)', 'column E, which has no heading'])
})

/* ==== OUR OWN DOWNLOAD, EDITED ==== */

const editedDownload = (rows: MasterRow[], edit: (cells: string[], columnsOf: (heading: string) => number[]) => string[]) => {
  const grid = gridOfCsv(masterAsCsv(vendors, rows))
  const columnsOf = (heading: string) => grid[0].flatMap((cell, i) => (cell === heading ? [i] : []))
  return importPlan(vendors, [{ name: '', isHidden: false, grid: grid.map((cells) => edit([...cells], columnsOf)) }], rows)
}

test('Rates, Capacity or Active typed over in the download are said not to be read', () => {
  const rows = [makeVendor('A', { type: 'Printer', 'rate-block-print': 18, tables: 4 })]
  const plan = editedDownload(rows, (cells, columnsOf) => cells.map((cell, i) => {
    if (columnsOf('Rates').includes(i)) return cell.replace('18', '25')
    if (columnsOf('Capacity').includes(i)) return cell.replace('4', '9')
    return cell === 'Active' ? 'Inactive' : cell
  }))
  assert.deepEqual([plan.unchanged, plan.notUsed.length], [1, 1])
  for (const said of [/Rates \(/, /Capacity \(/, /Inactive \(/]) assert.match(plan.notUsed[0].why, said)
})

test('with the address State taken out of the download, Active is not taken for it', () => {
  const plan = editedDownload([makeVendor('A', { type: 'Printer', state: 'Rajasthan' })], (cells, columnsOf) => { cells.splice(columnsOf('State')[0], 1); return cells })
  assert.deepEqual([plan.unchanged, plan.changes], [1, []])
})

test('stray spaces the ERP has, and a long note that starts with a dash, are no change', () => {
  const plan = editedDownload([makeVendor('A', { type: 'Printer', city: 'Jaipur ', gstin: '08 ABCDE1234F1Z5', note: `- ${'word '.repeat(60)}end` })], (cells) => cells)
  assert.deepEqual([plan.unchanged, plan.changes], [1, []])
})

test('a plain Excel CSV, which has no ₹, still brings the rates in', () => {
  assert.equal(readIn([vendorLine('A', 'Printer', { 'Block print rate (?)': '18' })]).save.put[0].values['rate-block-print'], 18)
})

test('Use as printer changed to No is said as No', () => {
  assert.deepEqual(readIn([vendorLine('A', 'Printer', { 'Use as printer': 'No' })], [makeVendor('A', { type: 'Printer' })]).changes.map(changeInWords), ['Use as printer: Yes → No'])
})

/* ==== THE SHEETS OF THE FILE ==== */

test('the Example sheet and hidden sheets are never read, and rows on two sheets are told apart', () => {
  const example = tab('Example', [vendorLine('Example Prints', 'Printer')])
  const lists = tab('Lists', [vendorLine('1', '1')], true)
  assert.throws(() => importPlan(vendors, [example, tab('Vendors', []), lists], []), /Nothing is filled in/)
  const plan = importPlan(vendors, [example, tab('Vendors', [vendorLine('A', 'Printer')]), tab('More', [vendorLine('B', 'Dyer')]), lists], [])
  assert.deepEqual([plan.count, plan.leftOut.map((l) => l.where)], ['1 new', ['More, 2']])
})

test('a title above the headings and empty lines between vendors keep Excel’s row numbers', () => {
  const sheet = tab('Vendors', [vendorLine('A', 'Printer'), {}, vendorLine('B', 'Dyer')])
  const plan = importPlan(vendors, [{ ...sheet, grid: [['Our vendors'], [], ...sheet.grid] }], [])
  assert.deepEqual([plan.count, plan.leftOut.map((l) => l.where)], ['1 new', ['6']])
})

test('a file without the headings is refused with what it needs', () => {
  assert.throws(() => importPlan(vendors, [{ name: 'Sheet1', isHidden: false, grid: [['Name', 'Phone']] }], []), /“Vendor” and “Vendor type”/)
})

/* ==== THE SHEET THE TEAM FILLS ==== */

test('every box of the New vendor card is a heading the import knows, with or without its star', () => {
  const headings = vendors.fields.map((field) => `${boxLabelOf(field)} *`)
  const plan = importPlan(vendors, [{ name: 'Vendors', isHidden: false, grid: [headings, headings.map((h) => (h === 'Vendor *' ? 'A' : h === 'Vendor type *' ? 'Printer' : ''))] }], [])
  assert.deepEqual([plan.unreadColumns, plan.count], [[], '1 new'])
})

/* a zip whose files are stored as they are, enough for a workbook */
function workbookOf(files: Record<string, string>): Uint8Array {
  const parts: Buffer[] = []
  const list: Buffer[] = []
  let at = 0
  for (const [name, words] of Object.entries(files)) {
    const [title, body] = [Buffer.from(name), Buffer.from(words)]
    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt32LE(body.length, 18); local.writeUInt32LE(body.length, 22); local.writeUInt16LE(title.length, 26)
    const entry = Buffer.alloc(46)
    entry.writeUInt32LE(0x02014b50, 0); entry.writeUInt32LE(body.length, 20); entry.writeUInt32LE(body.length, 24); entry.writeUInt16LE(title.length, 28); entry.writeUInt32LE(at, 42)
    parts.push(local, title, body); list.push(entry, title)
    at += 30 + title.length + body.length
  }
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(list.length / 2, 10); end.writeUInt32LE(at, 16)
  return new Uint8Array(Buffer.concat([...parts, ...list, end]))
}

test('each sheet of a workbook is read under the name on its tab, whatever its file is called', async () => {
  const cell = (words: string) => `<sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>${words}</t></is></c></row></sheetData>`
  const sheets = await namedSheetsOfFile(workbookOf({
    'xl/workbook.xml': '<sheets><sheet name="Prints &amp; more" sheetId="7" r:id="rId9"/><sheet name="Lists" sheetId="8" state="hidden" r:id="rId3"/></sheets>',
    'xl/_rels/workbook.xml.rels': '<Relationship Id="rId3" Target="worksheets/sheet1.xml"/><Relationship Target="/xl/worksheets/sheet2.xml" Id="rId9"/>',
    'xl/worksheets/sheet1.xml': cell('one'), 'xl/worksheets/sheet2.xml': cell('two'),
  }))
  assert.deepEqual(sheets, [{ name: 'Lists', isHidden: true, grid: [['one']] }, { name: 'Prints & more', isHidden: false, grid: [['two']] }])
})

test('a percentage is read as it is shown, and an empty row far below the words refuses nothing', async () => {
  const [sheet] = await namedSheetsOfFile(workbookOf({
    'xl/styles.xml': '<numFmts><numFmt numFmtId="170" formatCode="0.0%"/><numFmt numFmtId="171" formatCode="0&quot;%&quot;"/></numFmts><cellXfs><xf numFmtId="0"/><xf numFmtId="9"/><xf numFmtId="170"/><xf numFmtId="171"/></cellXfs>',
    'xl/worksheets/sheet1.xml': '<sheetData><row r="1"><c r="A1" s="1"><v>0.02</v></c><c r="B1" s="2"><v>7.0000000000000007E-2</v></c><c r="C1" s="1"><v>1</v></c><c r="D1" s="3"><v>5</v></c><c r="E1"><v>0.02</v></c></row><row r="1048576" ht="20"/></sheetData>',
  }))
  assert.deepEqual(sheet.grid, [['2%', '7%', '100%', '5', '0.02']])
})
