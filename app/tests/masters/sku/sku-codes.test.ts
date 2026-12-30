/* SKU codes for a colour (Ravi, 24 Dec): the SKUs a colour code gives, what is copied to them, and the Excel sheets.
 * sku-codes-327.tsv is the base code sheet of colour 327 the old ERP is tested with, so both make the same SKUs. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { deflateRawSync } from 'node:zlib'
import { blankRow } from '../../../frontend/modules/masters/shared/masterShape.ts'
import { masterById } from '../../../frontend/modules/masters/masterList.ts'
import type { MasterRow } from '../../../frontend/modules/masters/shared/masterShape.ts'
import { newAccessory } from '../../../frontend/modules/masters/shared/accessories/skuAccessories.ts'
import { baseCodesFor, codeElsewhere, codeOfColour, colourAsKept, colourCodeProblem, isCodeTaken, keptAfterSave, newSkuRows, otherColoursWithCode, partsOfSku, skuFromBase, skuLinesFor } from '../../../frontend/modules/masters/sku/sku-codes/skuCodes.ts'
import { baseCodeTemplate, skuLinesAsCsv, uploadPlan } from '../../../frontend/modules/masters/sku/sku-codes/skuCodesExcel.ts'
import { gridOfCsv, sheetsOfFile } from '../../../frontend/modules/masters/shared/excel/spreadsheetFile.ts'

const master = masterById('sku')!
const makeSku = (sku: string, colour: string, size = '60x60', values: MasterRow['values'] = {}, more: Partial<MasterRow> = {}): MasterRow => {
  const blank = blankRow(master)
  return { ...blank, id: `id-${sku}`, values: { ...blank.values, sku, colour, size, brand: 'Ridhi', articleType: 'Tablecloth', subtype: 'Square Tablecloth', ...values }, ...more }
}
const makeBase = (base: string, size: string, brand = 'Ridhi'): MasterRow =>
  ({ id: `kept-${brand}-${base}`, isActive: true, values: { base, articleType: 'Tablecloth', subtype: 'Square Tablecloth', size, brand } })
let made = 0
const makeId = () => `new-${++made}`
const basesIn = (rows: MasterRow[]) => rows.map((row) => row.values.base)

const BLUE = makeSku('RTC101-6060', 'Blue')
const RED = makeSku('RTC102-6060', 'Red')
const BLUE_SMALL = makeSku('RTC101-4040', 'Blue', '40x40')
const RED_SMALL = makeSku('RTC102-4040', 'Red', '40x40')
const SKUS = [BLUE, RED, BLUE_SMALL, RED_SMALL]
const linesOf = (colour: string, code: string, skus = SKUS, kept: MasterRow[] = [], brand = 'Ridhi') =>
  skuLinesFor({ colour, code, brand, skus, bases: baseCodesFor(brand, skus, kept) })

/* ==== THE CODE IN THE SKU ==== */

test('all 90 base codes of the 327 sheet give the SKU written beside them', () => {
  const rows = readFileSync(new URL('./sku-codes-327.tsv', import.meta.url), 'utf8').trim().split(/\r?\n/).slice(1).map((line) => line.split('\t'))
  assert.equal(rows.length, 90)
  assert.deepEqual(rows.map((cells) => skuFromBase(cells[3], '327')), rows.map((cells) => cells[4]))
})

test('the code goes before the first dash, after a last dash, in a double dash, or at the end', () => {
  assert.deepEqual(['rtc-6060', 'R-BB-', 'RTME--8', 'RCNB', ''].map((base) => skuFromBase(base, '327')), ['RTC327-6060', 'R-BB-327', 'RTME-327-8', 'RCNB327', ''])
  assert.equal(skuFromBase('RTC-6060', ' '), '')
})

test('a SKU is taken apart only when its parts make it again', () => {
  assert.deepEqual(partsOfSku('RTC101-6060'), { base: 'RTC-6060', code: '101' })
  assert.equal(partsOfSku('B2B/77'), undefined)
})

test('a colour code is 1 to 5 digits', () => {
  assert.deepEqual(['1', '00327', '', '123456', '32A', '3.5'].map((code) => colourCodeProblem(code) === undefined), [true, true, false, false, false, false])
})

/* ==== BASE CODES ==== */

test('base codes are read out of the brand’s own SKUs, in order of size', () => {
  assert.deepEqual(basesIn(baseCodesFor('Ridhi', SKUS, [])), ['RTC-4040', 'RTC-6060'])
  assert.deepEqual(baseCodesFor('CPC', SKUS, []), [])
})

test('one colour alone, a custom order or a product with a blank size gives no base code', () => {
  assert.deepEqual(baseCodesFor('Ridhi', [BLUE], []), [])
  const custom = { skuKind: 'Custom order' }
  assert.deepEqual(baseCodesFor('Ridhi', [makeSku('X1-9', 'Blue', '9x9', custom), makeSku('X2-9', 'Red', '9x9', custom)], []), [])
  assert.deepEqual(baseCodesFor('Ridhi', [makeSku('X1-9', 'Blue', ''), makeSku('X2-9', 'Red', '')], []), [])
})

test('a kept base code wins over the one worked out, and an inactive one takes the product off the list', () => {
  assert.deepEqual(basesIn(baseCodesFor('Ridhi', SKUS, [makeBase('RTX-6060', '60x60')])), ['RTC-4040', 'RTX-6060'])
  assert.deepEqual(basesIn(baseCodesFor('Ridhi', SKUS, [{ ...makeBase('RTC-6060', '60x60'), isActive: false }])), ['RTC-4040'])
})

test('a base code taken off the list comes back when it is typed in again; another brand’s stays as it is', () => {
  const off = { ...makeBase('RTC-6060', '60x60'), isActive: false }, cpcOff = { ...makeBase('RTC-6060', '60x60', 'CPC'), isActive: false }
  const again = { ...makeBase('RTC-6060', '60x60'), id: 'again' }
  assert.deepEqual(keptAfterSave([off, cpcOff], again), [cpcOff, again])
  assert.deepEqual(keptAfterSave([makeBase('RTC-6060', '60x60')], off), [off])
})

test('a SKU with no brand, or Ridhi spelled longer, is Ridhi’s and nobody else’s', () => {
  const skus = [makeSku('A1-1', 'Blue', '1x1', { brand: '' }), makeSku('A2-1', 'Red', '1x1', { brand: 'Ridhi Home' })]
  assert.deepEqual([baseCodesFor('Ridhi', skus, []).length, baseCodesFor('CPC', skus, []).length], [1, 0])
})

/* ==== THE COLOUR ==== */

test('a known colour keeps its spelling and brings its code; a new one is written in Title Case', () => {
  assert.deepEqual(colourAsKept(' bLUE ', SKUS), { name: 'Blue', isNew: false })
  assert.deepEqual(colourAsKept('ocean  mist', SKUS), { name: 'Ocean Mist', isNew: true })
  assert.deepEqual(colourAsKept(' ', SKUS), { name: '', isNew: false })
  assert.equal(codeOfColour('blue', 'Ridhi', SKUS, baseCodesFor('Ridhi', SKUS, [])), '101')
  assert.equal(codeOfColour('Ocean Mist', 'Ridhi', SKUS, baseCodesFor('Ridhi', SKUS, [])), '')
})

test('a code another colour of the brand uses is named, 0101 too; another brand’s is not', () => {
  assert.deepEqual(otherColoursWithCode('0101', 'Ocean Mist', 'Ridhi', SKUS), ['Blue'])
  assert.deepEqual(otherColoursWithCode('101', 'Blue', 'Ridhi', SKUS), [])
  assert.deepEqual(otherColoursWithCode('101', 'Ocean Mist', 'CPC', SKUS), [])
})

test('another colour’s code cannot be given to a colour, new or known; a free one can (Ravi, 25 Dec)', () => {
  const isTakenFor = (colour: string, code: string, brand = 'Ridhi') => isCodeTaken(code, colour, brand, SKUS)
  assert.deepEqual([isTakenFor('Ocean Mist', '101'), isTakenFor('Ocean Mist', '0101'), isTakenFor('Red', '101')], [true, true, true])
  assert.deepEqual([isTakenFor('Ocean Mist', '103'), isTakenFor('Blue', '101'), isTakenFor('Ocean Mist', '101', 'CPC')], [false, false, false])
})

test('two colours that share a code already can both go on with it, but no third may join them', () => {
  const skus = [...SKUS, makeSku('RTC101-9090', 'Sky', '90x90')]
  assert.deepEqual(['Blue', ' sky ', 'Ocean Mist'].map((colour) => isCodeTaken('101', colour, 'Ridhi', skus)), [false, false, true])
})

test('each SKU is new, in the master, or another colour’s; an inactive or other brand’s SKU still holds its code', () => {
  assert.deepEqual(linesOf('Ocean Mist', '327').map((l) => [l.sku, l.state]), [['RTC327-4040', 'new'], ['RTC327-6060', 'new']])
  assert.deepEqual(linesOf('Blue', '101').map((l) => l.state), ['have', 'have'])
  const held = { ...makeSku('rtc327-6060', 'Green', '60x60', { brand: 'CPC' }), isActive: false }
  assert.deepEqual(linesOf('Ocean Mist', '327', [...SKUS, held]).map((l) => [l.state, l.owner]), [['new', ''], ['taken', 'Green']])
})

test('a colour typed with another code does not get the products it has a second time; the ones it lacks can still be made', () => {
  const half = [BLUE, RED, RED_SMALL, makeSku('RTC103-4040', 'Green', '40x40')]
  assert.deepEqual(linesOf('Blue', '110', half).map((l) => [l.sku, l.state, l.owner]), [['RTC110-4040', 'new', ''], ['RTC110-6060', 'hasOther', 'RTC101-6060']])
  assert.deepEqual(linesOf('Blue', '0101', half).map((l) => l.state), ['new', 'hasOther'])
})

test('a product typed in under a new base code is not made again for a colour that has it; a product with two base codes can be', () => {
  const kept = [makeBase('RTX-6060', '60x60')]
  assert.deepEqual(linesOf('Blue', '101', [BLUE, RED], kept).map((l) => [l.sku, l.state, l.owner]), [['RTX101-6060', 'hasOther', 'RTC101-6060']])
  const packs = [makeBase('RTC-6060', '60x60'), makeBase('RTC-6060-4', '60x60')]
  assert.deepEqual(linesOf('Blue', '101', [BLUE, RED], packs).map((l) => l.state).sort(), ['have', 'new'])
})

test('a SKU two base codes give is made once, and without a good code there is no SKU', () => {
  const kept = [makeBase('AB-CD', '1x1'), makeBase('AB--CD', '2x2'), makeBase('AB', '3x3'), makeBase('ab', '4x4')]
  assert.deepEqual(linesOf('Ocean Mist', '327', [], kept).map((l) => l.state), ['new', 'new', 'new', 'twice'])
  assert.deepEqual(linesOf('Ocean Mist', '32A').map((l) => l.sku), ['', ''])
})

/* ==== NEW SKUS ==== */

test('a new SKU copies cloth and accessories, never the listing, bucket, design or picture of the other colour', () => {
  const full = makeSku('RTC101-6060', 'Blue', '60x60',
    { fabric: 'Cambric', consumption: 1.6, packType: 'Box', asin: 'B0BLUE', bucket: 'Topseller', bucketSince: '2026-10-01', printed: true, 'shop-ridhi-amazon': 'Yes' },
    { accessories: [newAccessory('zip', { kind: 'Zip', colour: 'Blue', size: '20 in' })], pictures: [{ id: 'p', src: 'https://example.com/p.jpg', from: 'link' }] })
  const skus = [full, RED], before = JSON.stringify(skus)
  const [row] = newSkuRows(linesOf('Ocean Mist', '327', skus), { master, colour: 'Ocean Mist', brand: 'Ridhi' }, makeId)
  const { sku, colour, baseCode, fabric, consumption, packType, asin, bucket, bucketSince, printed } = row.values
  assert.deepEqual({ sku, colour, baseCode, fabric, consumption, packType, asin, bucket, bucketSince, printed, amazon: row.values['shop-ridhi-amazon'] },
    { sku: 'RTC327-6060', colour: 'Ocean Mist', baseCode: 'RTC-6060', fabric: 'Cambric', consumption: 1.6, packType: 'Box', asin: '', bucket: '', bucketSince: '', printed: false, amazon: '' })
  assert.deepEqual([row.isActive, row.pictures, row.accessories?.[0].size, row.accessories?.[0].colour], [true, [], '20 in', ''])
  row.accessories![0].size = '9 in'
  assert.equal(JSON.stringify(skus), before)
})

test('a SKU in use is copied before an inactive one, and only new SKUs are made', () => {
  const old = { ...makeSku('RTC100-6060', 'Old', '60x60', { fabric: 'Old cloth' }), isActive: false }
  const skus = [old, makeSku('RTC101-6060', 'Blue', '60x60', { fabric: 'Cambric' })]
  const [row] = newSkuRows(linesOf('Ocean Mist', '327', skus), { master, colour: 'Ocean Mist', brand: 'Ridhi' }, makeId)
  assert.equal(row.values.fabric, 'Cambric')
  assert.deepEqual(newSkuRows(linesOf('Blue', '101'), { master, colour: 'Blue', brand: 'Ridhi' }, makeId), [])
})

/* ==== EXCEL ==== */

const HEAD = ['Article', 'Subtype', 'Size', 'Base Code']
const line = (base: string, size = '60x60') => ['Tablecloth', 'Square Tablecloth', size, base]

test('the old ERP’s sheet is read, its Manual line stepped over; the template too', () => {
  const plan = uploadPlan([[['notes']], [['Manual', '', '', 'Auto'], HEAD, line('rtc-6060'), ['', '', '', '']]], { pickedBrand: 'Ridhi', skus: [] }, [], makeId)
  assert.deepEqual([plan.added, plan.changed, plan.leftOut], [1, 0, []])
  assert.deepEqual(plan.rows[0].values, { base: 'RTC-6060', articleType: 'Tablecloth', subtype: 'Square Tablecloth', size: '60x60', brand: 'Ridhi' })
  assert.equal(uploadPlan([gridOfCsv(baseCodeTemplate())], { pickedBrand: 'Ridhi', skus: [] }, [], makeId).rows.length, 0)
})

test('a row that cannot be used is named with its Excel row number and the rest still go in', () => {
  const plan = uploadPlan([[HEAD, line(''), line('RTC-1'), line('rtc-1'), line('RTC-2', ''), line('=A1'), line('RTC-3')]], { pickedBrand: 'Ridhi', skus: [] }, [], makeId)
  assert.deepEqual([plan.added, plan.leftOut.map((l) => l.row)], [2, [2, 4, 5, 6]])
})

test('uploading the same sheet twice changes nothing; one brand’s code never replaces another’s', () => {
  const first = uploadPlan([[HEAD, line('RTC-1')]], { pickedBrand: 'Ridhi', skus: [] }, [], makeId)
  const again = uploadPlan([[HEAD, line('RTC-1')]], { pickedBrand: 'Ridhi', skus: [] }, first.rows, makeId)
  assert.deepEqual([again.added, again.changed, again.unchanged], [0, 0, 1])
  const cpc = uploadPlan([[HEAD, line('RTC-1', '9x9')]], { pickedBrand: 'CPC', skus: [] }, first.rows, makeId)
  assert.deepEqual(cpc.rows.map((r) => [r.values.brand, r.values.size]), [['Ridhi', '60x60'], ['CPC', '9x9']])
  const changed = uploadPlan([[HEAD, line('RTC-1', '9x9')]], { pickedBrand: 'Ridhi', skus: [] }, first.rows, makeId)
  assert.deepEqual([changed.changed, changed.rows.length, changed.rows[0].id, first.rows[0].values.size], [1, 1, first.rows[0].id, '60x60'])
})

test('a sheet without the headings is refused in words', () => {
  assert.throws(() => uploadPlan([[['SKU', 'Size']]], { pickedBrand: 'Ridhi', skus: [] }, []), /No "Base code" heading/)
  assert.throws(() => uploadPlan([[['Base code', 'Size']]], { pickedBrand: 'Ridhi', skus: [] }, []), /Category, Sub category/)
})

test('the download says each SKU’s state, and a cell that starts like a formula stays words', () => {
  const lines = linesOf('Ocean Mist', '327', [...SKUS, makeSku('RTC327-6060', 'Green')])
  const [head, small, big] = gridOfCsv(skuLinesAsCsv(lines, { brand: 'Ridhi', colour: '=Ocean', code: '327' }))
  assert.equal(head.length, 9)
  assert.deepEqual(small, ['Ridhi', '327', '=Ocean', 'Tablecloth', 'Square Tablecloth', '40x40', 'RTC-4040', 'RTC327-4040', 'New'])
  assert.equal(big[8], 'Taken by Green')
})

test('a CSV cell may hold commas, quotes and line ends', () => {
  assert.deepEqual(gridOfCsv('\uFEFF"a, ""b""","c\r\nd"\r\ne,'), [['a, "b"', 'c\nd'], ['e', '']])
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

test('an Excel file is read: shared words, typed words, numbers, gaps and special marks', async () => {
  const book = xlsxOf({
    'xl/sharedStrings.xml': '<sst><si><t>Base Code</t></si><si><r><t>Bed </t></r><r><t xml:space="preserve">&amp; Bath</t></r></si></sst>',
    'xl/worksheets/sheet1.xml': '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="s"><v>1</v></c></row>' +
      '<row r="3"><c r="B3"><v>18</v></c><c r="C3" s="1"/><c r="D3" t="inlineStr"><is><t>x</t></is></c></row></sheetData></worksheet>',
  })
  assert.deepEqual(await sheetsOfFile(book), [[['Base Code', '', 'Bed & Bath'], [], ['', '18', '', 'x']]])
})

test('a damaged, old or huge file is refused in words', async () => {
  await assert.rejects(sheetsOfFile(new Uint8Array([0x50, 0x4b, 3, 4, 0, 0])), /could not be read/)
  await assert.rejects(sheetsOfFile(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0])), /old \.xls/)
  await assert.rejects(sheetsOfFile(new Uint8Array(6 * 1024 * 1024)), /bigger than 5 MB/)
})

/* ==== HOW A NEW SKU IS FILLED IN (Ravi, 25 Dec: "the process of filling") ==== */

const sourceOf = (skus: MasterRow[], sku: string) => linesOf('Green', '109', skus).find((line) => line.sku === sku)?.copyFrom?.values.sku

test('a new SKU is copied from one of its own size, not from one filed under another size', () => {
  const wrongSize = makeSku('RTC100-6060', 'Odd', '48x60')
  assert.equal(sourceOf([wrongSize, ...SKUS], 'RTC109-6060'), 'RTC101-6060')
  assert.equal(sourceOf([wrongSize, { ...BLUE, isActive: false }, { ...RED, isActive: false }], 'RTC109-6060'), 'RTC100-6060', 'one in use still comes first')
})

test('a new SKU is copied from one in the usual pack, not from a slip in Pack of', () => {
  const inPack = (code: number, packOf: string) => makeSku(`RTC${code}-6060`, `Colour ${code}`, '60x60', { packOf })
  assert.equal(sourceOf([inPack(101, '2'), inPack(102, '8'), inPack(103, '8')], 'RTC109-6060'), 'RTC102-6060')
})

test('a base code no SKU follows yet is filled from a SKU of the same product', () => {
  const line = linesOf('Green', '109', SKUS, [makeBase('RNEW-6060', '60x60')]).find((one) => one.sku === 'RNEW109-6060')
  assert.equal(line?.copyFrom?.values.sku, 'RTC101-6060')
})

test('another pack of the product does not hold up the usual one; the same pack or an unknown one does', () => {
  const four = [101, 102, 103].map((code) => makeSku(`RCN${code}`, `Colour ${code}`, '20x20', { packOf: '4' }))
  const stateWith = (packOf: string) => linesOf('Sky', '109', [...four, makeSku('RCNB109-12', 'Sky', '20x20', { packOf })]).find((line) => line.sku === 'RCN109')?.state
  assert.deepEqual([stateWith('12'), stateWith('4'), stateWith('')], ['new', 'hasOther', 'hasOther'])
})

test('an order SKU answered Custom Yes does not hold the normal SKU; one made from a base code does', () => {
  const stateWith = (sku: string) => linesOf('Sky', '109', [...SKUS, makeSku(sku, 'Sky', '60x60', { 'shop-custom': 'Yes' })]).find((line) => line.sku === 'RTC109-6060')?.state
  assert.deepEqual([stateWith('CUST-1045'), stateWith('RTC108-6060')], ['new', 'hasOther'])
})

test('a base code typed with x takes the place of the one worked out from a size with ×', () => {
  const skus = [makeSku('RSC101-7272', 'Blue', '72×72'), makeSku('RSC102-7272', 'Red', '72×72')]
  assert.deepEqual(basesIn(baseCodesFor('Ridhi', skus, [makeBase('RSCN-7272', '72x72')])), ['RSCN-7272'])
})

test('a colour kept with two spaces is that colour, in its own spelling', () => {
  assert.deepEqual(colourAsKept('brown scalloped', [makeSku('RTC104-6060', 'Brown  Scalloped')]), { name: 'Brown  Scalloped', isNew: false })
})

test('a code the colour has only under a base code that is not offered is shown with its SKU', () => {
  const twelve = [101, 102].map((code) => makeSku(`RTCP${code}-12`, `Pack ${code}`))
  const skus = [...SKUS, makeSku('RTC103-6060', 'Green'), ...twelve]
  assert.equal(codeOfColour('Pack 102', 'Ridhi', skus, baseCodesFor('Ridhi', skus, [])), '')
  assert.deepEqual(codeElsewhere('pack 102', 'Ridhi', skus), { code: '102', sku: 'RTCP102-12' })
  assert.equal(codeElsewhere('Nobody', 'Ridhi', skus), undefined)
})
