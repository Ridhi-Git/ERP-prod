/* Words that must reach the master as they were typed (24 Dec): the Excel download and back, the Bulk edit checks,
 * and base codes from an uploaded sheet. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { deflateRawSync } from 'node:zlib'
import { bulkTables, onlyThese } from '../../../frontend/modules/masters/sku/bulk-edit/bulkTables.ts'
import type { BulkTable } from '../../../frontend/modules/masters/sku/bulk-edit/bulkSheet.ts'
import { csvText, masterAsCsv } from '../../../frontend/modules/masters/shared/excel/excelFile.ts'
import { blankRow } from '../../../frontend/modules/masters/shared/masterShape.ts'
import { masterById } from '../../../frontend/modules/masters/masterList.ts'
import type { MasterRow } from '../../../frontend/modules/masters/shared/masterShape.ts'
import { baseCodesFor, codeAfterNaming, wholeSkuFinder } from '../../../frontend/modules/masters/sku/sku-codes/skuCodes.ts'
import { uploadPlan } from '../../../frontend/modules/masters/sku/sku-codes/skuCodesExcel.ts'
import { csvWords, DATE_CELL, gridOfCsv, sheetsOfFile } from '../../../frontend/modules/masters/shared/excel/spreadsheetFile.ts'

const rules = await import('file:///C:/AMAZON/bulk-edit-sheet/src/rules.js')
const master = masterById('sku')!
const makeSku = (sku: string, colour = 'Blue', values: MasterRow['values'] = {}): MasterRow => {
  const blank = blankRow(master)
  return { ...blank, id: `id-${sku}`, accessories: [], pictures: [],
    values: { ...blank.values, sku, colour, brand: 'Ridhi', articleType: 'Tablecloth', subtype: 'Square Tablecloth', size: '60x60', ...values } }
}

/* ==== THE EXCEL DOWNLOAD ==== */

test('a size, code or note that Excel would change is written so that it stays, and is read back as it was', () => {
  const words = ['6-12', '1/2', '1/2/2026', '0012', '12E5', '890123456789', '- plain', '=1+1', 'say "6-12"', '+91 98', '=HYPERLINK("x")']
  const csv = csvText([words])
  for (const kept of ['"=""6-12"""', '"=""1/2"""', '"=""0012"""', '"=""12E5"""', '"=""890123456789"""', '"=""- plain"""']) assert.ok(csv.includes(kept), kept)
  assert.deepEqual(gridOfCsv(csv), [words])
})

test('ordinary words, sizes and the master’s own dates are written plainly', () => {
  const words = ['60x90', '18', '2.5', '0', 'Sage-Green', '2026-09-01', '']
  assert.equal(csvText([words]), words.map((w) => `"${w}"`).join(','))
})

test('words too long for an Excel formula are still never run as one', () => {
  assert.equal(csvText([[`=${'x'.repeat(300)}`]]).slice(0, 4), `"'=x`)
})

/* ==== THE DOWNLOAD PASTED BACK INTO BULK EDIT ==== */

const gridOfRows = (rows: string[][]) => ({ rowCount: rows.length, columnCount: Math.max(...rows.map((r) => r.length)), cellAt: (r: number, c: number) => ({ value: rows[r]?.[c] }) })
const headingsOnly = (table: BulkTable) => [table.columns.map((c) => c.label)]
const reviewOf = (tables: BulkTable[], typed: Record<string, string[][]>) => {
  const { tables: workable } = rules.workableTables(tables)
  return rules.reviewWorkbook(workable, (id: string) => gridOfRows(typed[id] ?? headingsOnly(tables.find((t) => t.id === id)!)))
}

test('a consumption changed in the Excel download is taken back by Bulk edit, whatever capitals its headings have', () => {
  const rows = [makeSku('RD-1', 'Blue', { consumption: 1.5 })]
  const download = gridOfCsv(masterAsCsv(master, rows))
  download[1][download[0].findIndex((heading) => heading.startsWith('Consumption'))] = '3'
  const shouted = [download[0].map((heading) => heading.toUpperCase()), download[1]]
  for (const skus of [download, shouted]) {
    const { changes, problems } = reviewOf(bulkTables(master, rows), { skus })
    assert.deepEqual([changes.map((c: { key: string; after: string }) => [c.key, c.after]), problems], [[['consumption', '3']], []])
  }
})

/* ==== CHECKS ON THE SHEET ==== */

const typedOn = (table: BulkTable, words: Record<string, string>) => [table.columns.map((c) => c.label), table.columns.map((c) => words[c.key] ?? '')]

test('Bulk edit refuses the ASIN the SKU card refuses, and takes a right one', () => {
  const rows = [makeSku('RD-1')]
  const tables = bulkTables(master, rows)
  const withAsin = (asin: string) => reviewOf(tables, { skus: typedOn(tables[0], { ...tables[0].rows[0].cells, sku: 'RD-1', asin }) })
  assert.deepEqual(withAsin('B0ABC').problems.map((p: { say: string }) => p.say), ['RD-1: ASIN does not look right. An ASIN is 10 letters and numbers, such as B0ABCD1234.'])
  assert.deepEqual([withAsin('B0ABCD1234').problems, withAsin('B0ABCD1234').changes.length], [[], 1])
})

test('a box that takes whole numbers only says so on the sheet too', () => {
  const tables = { ...master, fields: [master.fields[0], { key: 'packs', label: 'Packs', kind: 'number' as const, mustBeWhole: true, mustBeAboveZero: true }] }
  const { check } = bulkTables(tables, [])[0].columns.find((c) => c.key === 'packs')!
  assert.deepEqual([check?.('12.5'), check?.('12')], ['must be a whole number, such as 12', undefined])
})

test('with only the ticked SKUs open, another SKU of the master is said to be not ticked', () => {
  const rows = [makeSku('RD-1'), makeSku('RD-2')]
  const tables = onlyThese(bulkTables(master, rows), [rows[0]])
  const { problems } = reviewOf(tables, { skus: typedOn(tables[0], { sku: 'RD-2', size: '1x1' }), accessories: typedOn(tables[1], { sku: 'RD-2', kind: 'Zip' }) })
  assert.equal(problems.length, 2)
  for (const { say } of problems) assert.match(say, /"RD-2" is not one of the ticked SKUs/)
})

/* ==== READING AN UPLOADED FILE ==== */

test('a plain CSV and a UTF-8 CSV from Excel both keep the × of a size', () => {
  const plain = new Uint8Array([0x36, 0x30, 0xd7, 0x39, 0x30, 0x94]) /* 60×90” as Windows writes it */
  assert.equal(csvWords(plain), '60×90”')
  assert.equal(csvWords(new TextEncoder().encode('60×90”')), '60×90”')
})

/* A real .xlsx is a zip; this makes the smallest one, as Excel lays it out. */
function xlsxOf(files: Record<string, string>): Uint8Array {
  const locals: Buffer[] = [], list: Buffer[] = []
  let at = 0
  for (const [name, words] of Object.entries(files)) {
    const packed = deflateRawSync(Buffer.from(words)), local = Buffer.alloc(30), entry = Buffer.alloc(46)
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(8, 8); local.writeUInt16LE(name.length, 26)
    entry.writeUInt32LE(0x02014b50, 0); entry.writeUInt16LE(8, 10); entry.writeUInt32LE(packed.length, 20); entry.writeUInt16LE(name.length, 28); entry.writeUInt32LE(at, 42)
    locals.push(local, Buffer.from(name), packed); list.push(entry, Buffer.from(name))
    at += 30 + name.length + packed.length
  }
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(Object.keys(files).length, 10); end.writeUInt32LE(at, 16)
  return new Uint8Array(Buffer.concat([...locals, ...list, end]))
}

test('in an Excel file a date is marked, a decimal loses its tail, and a barcode keeps every digit', async () => {
  const styles = '<styleSheet><numFmts count="2"><numFmt numFmtId="164" formatCode="dd\\-mmm"/><numFmt numFmtId="165" formatCode="0.0&quot; m day&quot;"/></numFmts>'
    + '<cellStyleXfs><xf numFmtId="14"/></cellStyleXfs><cellXfs><xf numFmtId="0"/><xf numFmtId="14" fontId="0"><alignment/></xf><xf numFmtId="164"/><xf numFmtId="165"/></cellXfs></styleSheet>'
  const cells = '<c r="A1"><v>2.2000000000000002</v></c><c r="B1" s="1"><v>46362</v></c><c r="C1" s="2"><v>46362</v></c><c r="D1" s="3"><v>2.5</v></c><c r="E1"><v>8901234567890</v></c><c r="F1" s="1"/><c r="G1" t="e"><v>#N/A</v></c>'
  const book = xlsxOf({ 'xl/styles.xml': styles, 'xl/worksheets/sheet1.xml': `<worksheet><sheetData><row r="1">${cells}</row></sheetData></worksheet>` })
  assert.deepEqual(await sheetsOfFile(book), [[['2.2', DATE_CELL, DATE_CELL, '2.5', '8901234567890', '', '#N/A']]])
})

/* ==== BASE CODES FROM A SHEET ==== */

const HEAD = ['Brand', 'Category', 'Sub category', 'Size', 'Base code']
const line = (base: string, { brand = '', size = '60x60' } = {}) => [brand, 'Tablecloth', 'Square Tablecloth', size, base]
const SKUS = [makeSku('RTC101-6060'), makeSku('RTC102-6060', 'Red')]
const upload = (lines: string[][], { skus = SKUS, kept = [] as MasterRow[], pickedBrand = 'CPC' } = {}) => uploadPlan([[HEAD, ...lines]], { pickedBrand, skus }, kept)

test('a size Excel has turned into a date or an error is left out with the reason', () => {
  const { added, leftOut } = upload([line('RTC-1', { size: DATE_CELL }), line('RTC-2', { size: '#N/A' }), line('RTC-3')])
  assert.equal(added, 1)
  assert.equal(leftOut[0].why, 'Size is a date in Excel. Set the column to Text and type it again.')
  assert.match(leftOut[1].why, /Size has the Excel error #N\/A/)
})

test('a brand is kept as the window spells it, a blank one is the brand picked, and an unknown one is refused', () => {
  const { rows, leftOut } = upload([line('RTB-1', { brand: 'Ridhi Home' }), line('RTB-2', { brand: 'whimsicalflow' }), line('RTB-3'), line('RTB-4', { brand: 'Ridi' })])
  assert.deepEqual(rows.map((row) => row.values.brand), ['Ridhi', 'Whimsicalflow', 'CPC'])
  assert.deepEqual(leftOut, [{ row: 5, why: 'RTB-4: Brand "Ridi" is not in the list: Ridhi, CPC, Whimsicalflow.' }])
})

test('Ridhi Home does not put a code in twice, nor again beside the one kept', () => {
  const both = [line('RTB-1', { brand: 'Ridhi' }), line('RTB-1', { brand: 'Ridhi Home' })]
  const first = upload(both)
  assert.deepEqual([first.added, first.leftOut.length], [1, 1])
  const again = upload([both[1]], { kept: first.rows })
  assert.deepEqual([again.added, again.unchanged, again.rows.length], [0, 1, 1])
})

test('a brand that only a SKU names is taken too', () => {
  assert.equal(upload([line('X-1', { brand: 'old brand' })], { skus: [makeSku('A1', 'Blue', { brand: 'Old Brand' })] }).rows[0].values.brand, 'Old Brand')
})

test('a whole SKU is refused as a base code and told its own; a right base code that is a SKU as well is taken', () => {
  const skus = [...SKUS, makeSku('RTC-6060', 'White')]
  const { rows, leftOut } = upload([line('rtc102-6060'), line('RTC-6060')], { skus, pickedBrand: 'Ridhi' })
  assert.deepEqual(leftOut.map((l) => l.why), ['RTC102-6060 is a SKU, not a base code. Its base code is RTC-6060.'])
  assert.deepEqual(rows.map((row) => row.values.base), ['RTC-6060'])
  assert.equal(wholeSkuFinder(skus, [])('RTC777-6060', 'Ridhi'), undefined) /* no such SKU */
})

test('a base code stays right even when plain SKUs make its first letters look like one', () => {
  const plain = [makeSku('RTC-4040', 'Blue', { size: '40x40' }), makeSku('RTC-9090', 'Red', { size: '90x90' }), makeSku('RTC-6060', 'White', { size: '40x40' })]
  const skus = [...SKUS, ...plain]
  assert.deepEqual(baseCodesFor('Ridhi', skus, []).map((row) => row.values.base).sort(), ['RTC-', 'RTC-6060'])
  assert.equal(wholeSkuFinder(skus, [])('RTC-6060', 'Ridhi'), undefined)
})

/* ==== THE COLOUR CODE ==== */

test('typing on or correcting the colour name keeps the typed code; emptying it starts afresh', () => {
  assert.deepEqual(['Sage', 'Sage Mist', ' '].map((name) => codeAfterNaming(name, '327')), ['327', '327', null])
})

test('a true base code is taken even when most plain SKUs of its size have no colour number', () => {
  const plain = ['RTC-6060', 'RTC-6090', 'RTC-60120'].map((code) => makeSku(code, 'White'))
  for (const coloured of [[], ['RTC327-6060'], ['RTC327-6060', 'RTC328-6060', 'RTC329-6060']]) {
    assert.equal(wholeSkuFinder([...plain, ...coloured.map((code) => makeSku(code))], [])('RTC-6060', 'Ridhi'), undefined, coloured.join())
  }
})

test('a size that Excel turned into a date in a CSV is left out with the reason; a real size stays', () => {
  const { rows, leftOut } = upload([line('RTC-1', { size: '06-Dec' }), line('RTC-2', { size: 'Jan-02' }), line('RTC-3', { size: '06-12-2026' }), line('RTC-4', { size: '6-12' })])
  assert.deepEqual([leftOut.length, rows.map((row) => row.values.size)], [3, ['6-12']])
  assert.match(leftOut[0].why, /Size is a date in Excel/)
})
