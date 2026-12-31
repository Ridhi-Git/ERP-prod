/* A SKU nobody has yet, offered for a product and a colour (Ravi, 25 Dec). All SKUs here are made up. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { freeSkuFinder, nextFreeColourCode, usedCodeFinder, usedCodeOnCard } from '../../../frontend/modules/masters/sku/sku-codes/freeSkus.ts'
import type { SheetBoxes } from '../../../frontend/modules/masters/sku/sku-codes/freeSkus.ts'
import { bulkTables } from '../../../frontend/modules/masters/sku/bulk-edit/bulkTables.ts'
import { blankRow } from '../../../frontend/modules/masters/shared/masterShape.ts'
import { isCustomSku } from '../../../frontend/modules/masters/sku/skuMaster.ts'
import { masterById } from '../../../frontend/modules/masters/masterList.ts'
import type { MasterRow } from '../../../frontend/modules/masters/shared/masterShape.ts'
import { copyOfRow } from '../../../frontend/modules/masters/shared/list/rowLinks.ts'
import { baseCodesFor, codeOfColour, newSkuRows, otherColoursWithCode, skuLinesFor } from '../../../frontend/modules/masters/sku/sku-codes/skuCodes.ts'

const master = masterById('sku')!
const makeSku = (sku: string, colour: string, size = '60x60', brand = 'Ridhi', packOf = ''): MasterRow => {
  const blank = blankRow(master)
  return { ...blank, id: `id-${sku}`, values: { ...blank.values, sku, colour, size, brand, packOf, articleType: 'Tablecloth', subtype: 'Square' } }
}
/* colours 101 to 106 in one size, two of them in a second, and a far-off number beside the count */
const COUNTED = [101, 102, 103, 104, 105, 106].map((code) => makeSku(`RTC${code}-6060`, `Colour ${code}`))
const SKUS = [...COUNTED, makeSku('RTC101-4040', 'Colour 101', '40x40'), makeSku('RTC102-4040', 'Colour 102', '40x40'), makeSku('RTC1970-6060', 'Stray')]
const nextCode = (skus: MasterRow[], brand = 'Ridhi', alsoUsed: string[] = []) => nextFreeColourCode({ brand, skus, bases: baseCodesFor(brand, skus, []), alsoUsed })
const boxes = (more: SheetBoxes = {}): SheetBoxes => ({ sku: '', brand: 'Ridhi', articleType: 'Tablecloth', subtype: 'Square', size: '60x60', colour: 'Sage Mist', ...more })
const offer = (row: SheetBoxes, others: SheetBoxes[] = [], skus = SKUS, kept: MasterRow[] = []) => freeSkuFinder(skus, kept)(row, others)

test('the next colour code follows the brand’s count, not a far-off number', () => {
  assert.equal(nextCode(SKUS), '107')
})

test('a number given out already is passed over', () => {
  assert.equal(nextCode(SKUS, 'Ridhi', ['107', '0108']), '109')
})

test('a number whose SKU another brand has is passed over', () => {
  assert.equal(nextCode([...SKUS, makeSku('RTC107-6060', 'Rust', '60x60', 'CPC')]), '108')
})

test('no number is made up for a brand with no count to follow', () => {
  assert.equal(nextCode(SKUS, 'CPC'), '')
  assert.equal(nextCode(COUNTED.slice(0, 4)), '')
  assert.equal(nextCode(COUNTED.slice(0, 5)), '106')
})

test('a new colour is offered the next code in the product’s own base code', () => {
  assert.deepEqual(offer(boxes()), { better: 'RTC107-6060', say: 'SKU RTC107-6060 is free: 107 is the next colour code of Ridhi.' })
})

test('a colour of the master keeps its own code for a product it does not have yet', () => {
  assert.equal(offer(boxes({ colour: 'colour 105', size: '40x40' })).better, 'RTC105-4040')
})

test('a colour that has the product is not given a second SKU for it', () => {
  assert.deepEqual(offer(boxes({ colour: 'Colour 103' })), { say: 'Colour 103 already has this product: SKU RTC103-6060.' })
})

test('a SKU of another colour is never offered', () => {
  const skus = [...SKUS, makeSku('RTC105-4040', 'Rust', '40x40')]
  assert.deepEqual(offer(boxes({ colour: 'Colour 105', size: '40x40' }), [], skus), { say: 'Colour 105 has the colour code 105, but SKU RTC105-4040 belongs to Rust. Type another code.' })
})

test('on the sheet one new colour keeps one code, and two new colours do not share one', () => {
  const given = boxes({ sku: 'RTC107-6060' })
  assert.equal(offer(boxes({ size: '40x40' }), [given]).better, 'RTC107-4040')
  assert.equal(offer(boxes({ colour: 'Rust' }), [given]).better, 'RTC108-6060')
})

test('another brand’s row on the sheet says nothing about this brand’s codes', () => {
  assert.equal(offer(boxes({ colour: 'Rust' }), [boxes({ brand: 'CPC', colour: 'Rust', sku: 'CPC68-6060' })]).better, 'RTC107-6060')
})

test('it says which boxes are still needed, and when the product has no base code', () => {
  assert.equal(offer(boxes({ size: '', colour: ' ' })).say, 'Fill in Size and Colour, and a free SKU is offered here.')
  assert.equal(offer(boxes({ size: '90x90' })).say, 'Ridhi has no base code for Tablecloth, Square, 90x90. Add it in SKU codes to be offered a free SKU here.')
})

test('a base code kept on this PC is used, and a blank brand is Ridhi', () => {
  const kept: MasterRow = { id: 'kept', isActive: true, values: { base: 'RTC-9090', articleType: 'Tablecloth', subtype: 'Square', size: '90x90', brand: 'Ridhi' } }
  assert.equal(offer(boxes({ size: '90x90', brand: '' }), [], SKUS, [kept]).better, 'RTC107-9090')
})

test('only the New SKUs sheet offers a free SKU, with the base codes of this PC', () => {
  const tables = bulkTables(master, SKUS)
  assert.deepEqual(tables.map((table) => Boolean(table.freeSku)), [false, true, false])
  assert.equal(tables[1].freeSku!(boxes(), []).better, 'RTC107-6060')
})

/* ---- packs: one product, a base code for each pack ---- */
const napkins = (base: (code: number) => string, packOf: string) => [101, 102, 103].map((code) => makeSku(base(code), `Colour ${code}`, '20x20', 'Ridhi', packOf))
const PACKS = [...SKUS, ...napkins((code) => `RCN${code}`, '4'), ...napkins((code) => `RCN${code}-12`, '12'), makeSku('RCN104', 'Colour 104', '20x20', 'Ridhi', '4')]
const napkin = (packOf: string, more: SheetBoxes = {}) => offer(boxes({ size: '20x20', packOf, ...more }), [], PACKS)

test('each pack is offered its own base code', () => {
  assert.deepEqual([napkin('4').better, napkin('12').better], ['RCN107', 'RCN107-12'])
})

test('a product in several packs asks for the pack; a pack nobody has is not given another one’s code', () => {
  assert.deepEqual(napkin(''), { say: 'Fill in Pack of, and a free SKU is offered here.' })
  assert.deepEqual(napkin('8'), { say: 'Ridhi has no base code for Tablecloth, Square, 20x20 in a pack of 8. Type a SKU.' })
})

test('a colour that has the product in 4 can still get it in 12, but not in 4 again under another base code', () => {
  assert.equal(napkin('12', { colour: 'Colour 104' }).better, 'RCN104-12')
  const alsoInFour = [...PACKS, ...napkins((code) => `RCNX${code}-4`, '4'), makeSku('RCNX105-4', 'Colour 105', '20x20', 'Ridhi', '4')]
  assert.equal(offer(boxes({ size: '20x20', packOf: '4', colour: 'Colour 105' }), [], alsoInFour).say, 'Colour 105 already has this product: SKU RCNX105-4.')
})

test('base codes whose pack nobody wrote down are not guessed between', () => {
  const skus = [...SKUS, ...napkins((code) => `RCN${code}`, ''), ...napkins((code) => `RCN${code}-12`, '')]
  assert.equal(offer(boxes({ size: '20x20', packOf: '12' }), [], skus).better, undefined)
})

/* ---- rows copied from another colour, on the sheet ---- */
test('rows copied from a colour of the master do not hand its code to the new colour', () => {
  const copied = boxes({ sku: 'RTC101-4040', size: '40x40' })
  assert.equal(offer(boxes({ sku: 'RTC101-6060' }), [copied]).better, 'RTC107-6060')
})

test('a free SKU typed under another colour’s code does not make that code the new colour’s', () => {
  assert.equal(offer(boxes(), [boxes({ sku: 'RTC105-4040', size: '40x40' })]).better, 'RTC107-6060')
})

test('rows copied from a new colour for the next new colour get the next code, and both of them the same one', () => {
  const sage = [boxes({ sku: 'RTC107-6060' }), boxes({ sku: 'RTC107-4040', size: '40x40' })]
  const rust = sage.map((row) => ({ ...row, colour: 'Rust' }))
  assert.deepEqual([offer(rust[0], [...sage, rust[1]]).better, offer(rust[1], [...sage, rust[0]]).better], ['RTC108-6060', 'RTC108-4040'])
})

test('a size is one size with x or ×', () => {
  const skus = [...SKUS, makeSku('RCU101-84', 'Colour 101', '52×84'), makeSku('RCU102-84', 'Colour 102', '52×84')]
  assert.equal(offer(boxes({ size: '52 X 84' }), [], skus).better, 'RCU107-84')
})

/* ---- which base code wins ---- */
const keptNapkin = (more: Partial<MasterRow> = {}): MasterRow => ({ id: 'kept', isActive: true, values: { base: 'RKN-', articleType: 'Tablecloth', subtype: 'Square', size: '20x20', brand: 'Ridhi' }, ...more })
const OTHER_FOUR = [101, 102, 103, 105, 106].map((code) => makeSku(`RCNX${code}-4`, `Colour ${code}`, '20x20', 'Ridhi', '4'))

test('of two base codes for one pack, the one more SKUs follow is offered', () => {
  assert.equal(offer(boxes({ size: '20x20', packOf: '4' }), [], [...PACKS, ...OTHER_FOUR]).better, 'RCNX107-4')
})

test('a base code kept on this PC wins over one more SKUs follow', () => {
  const kept = keptNapkin({ values: { ...keptNapkin().values, base: 'RCN' } })
  assert.equal(offer(boxes({ size: '20x20', packOf: '4' }), [], [...PACKS, ...OTHER_FOUR], [kept]).better, 'RCN107')
})

test('a product taken off the base code list in SKU codes is not offered a SKU', () => {
  assert.equal(offer(boxes({ size: '20x20', packOf: '4' }), [], PACKS, [keptNapkin({ isActive: false })]).better, undefined)
})

test('a colour the master has only in one pack keeps its code for another product', () => {
  const skus = [...PACKS, ...OTHER_FOUR, makeSku('RCN555-12', 'Dune', '20x20', 'Ridhi', '12')]
  assert.equal(offer(boxes({ colour: 'Dune' }), [], skus).better, 'RTC555-6060')
})

test('a SKU another brand has, typed on the sheet, gives the new colour no code', () => {
  const skus = [...SKUS, makeSku('RTC107-6060', 'Rust', '60x60', 'CPC')]
  assert.equal(offer(boxes({ size: '40x40' }), [boxes({ sku: 'RTC107-6060' })], skus).better, 'RTC108-4040')
})

/* ---- found by the second check, 25 Dec ---- */
test('the next code is written as wide as the brand writes its own: 067 gives 068, 099 gives 100', () => {
  const upTo = (last: number) => Array.from({ length: 6 }, (_, back) => makeSku(`CPC${String(last - back).padStart(3, '0')}-6060`, `C ${back}`, '60x60', 'CPC'))
  assert.deepEqual([nextCode(upTo(67), 'CPC'), nextCode(upTo(99), 'CPC')], ['068', '100'])
  assert.equal(nextCode([...upTo(67), makeSku('CPC068-6060', 'Theirs')], 'CPC'), '069')
})

test('a base code changed in SKU codes takes the place of the old one, for its pack only', () => {
  const kept = { ...keptNapkin(), values: { ...keptNapkin().values, base: 'RTCN-6060', size: '60x60' } }
  assert.deepEqual(['', '1'].map((packOf) => offer(boxes({ packOf }), [], SKUS.map((row) => ({ ...row, values: { ...row.values, packOf: '1' } })), [kept]).better), ['RTCN107-6060', 'RTCN107-6060'])
  assert.deepEqual(['4', '12'].map((packOf) => offer(boxes({ size: '20x20', packOf }), [], PACKS, [keptNapkin()]).better), ['RKN-107', 'RCN107-12'])
})

test('a code is read from a SKU whose base code has a figure before the colour', () => {
  const frame = (base: string, size: string): MasterRow => ({ id: base, isActive: true, values: { base, articleType: 'Tablecloth', subtype: 'Square', size, brand: 'Ridhi' } })
  const kept = [frame('R-PF-5X7-', '5x7'), frame('R-PF-8X10-', '8x10')], sage = boxes({ size: '5x7', sku: 'R-PF-5X7-107' })
  assert.equal(offer(boxes({ size: '8x10', colour: 'Rust' }), [sage], SKUS, kept).better, 'R-PF-8X10-108')
  assert.equal(offer(boxes({ size: '8x10' }), [sage], SKUS, kept).better, 'R-PF-8X10-107')
})

test('a colour’s own SKU under another pack is not called another colour’s', () => {
  const skus = [...PACKS, makeSku('RCN104-12', 'Colour 104', '20x20', 'Ridhi', '6')]
  assert.equal(offer(boxes({ size: '20x20', packOf: '12', colour: 'Colour 104' }), [], skus).say, 'Colour 104 already has SKU RCN104-12, as a pack of 6. Check Pack of.')
})

test('several base codes that do not say their pack are named as that, not as missing', () => {
  const skus = [...SKUS, ...napkins((code) => `RCN${code}`, ''), ...napkins((code) => `RCN${code}-12`, '')]
  assert.match(offer(boxes({ size: '20x20' }), [], skus).say, /has several base codes .* does not say their packs/)
})

test('copies put above the rows they came from do not take the code with them', () => {
  const sage = [boxes({ sku: 'RTC107-6060' }), boxes({ sku: 'RTC107-9090', size: '90x90' })], rustCopy = boxes({ sku: 'RTC107-6060', colour: 'Rust' })
  assert.equal(offer(boxes({ colour: 'Rust', size: '40x40' }), [rustCopy, ...sage]).better, 'RTC108-4040')
  assert.equal(offer(sage[0], [rustCopy, sage[1]]).better, 'RTC107-6060')
})

/* ---- custom orders (Ravi, 25 Dec) ---- */
test('a row whose Custom says Yes is offered no colour code; No changes nothing', () => {
  assert.equal(offer(boxes({ 'shop-custom': 'yes' })).better, undefined)
  assert.match(offer(boxes({ 'shop-custom': 'Yes', size: '' })).say, /Type its own SKU/)
  assert.equal(offer(boxes({ 'shop-custom': 'No' })).better, 'RTC107-6060')
})

test('a colour moved to Custom SKUs keeps its code: no other colour is offered it', () => {
  const moved = makeSku('RTC107-4040', 'Mist', '40x40')
  const ownBase = { ...moved, values: { ...moved.values, sku: 'RQQ107-4040' } } /* no base code of the brand would find this one */
  assert.equal(nextCode([...SKUS, { ...ownBase, values: { ...ownBase.values, 'shop-custom': 'Yes' } }]), '108')
})

test('a colour moved to Custom SKUs is still known by its code, on the sheet and in SKU codes (25 Dec)', () => {
  const custom = makeSku('RTC106-4040', 'Mist', '40x40')
  const skus = [...COUNTED.slice(0, 5), makeSku('RTC101-4040', 'Colour 101', '40x40'), makeSku('RTC102-4040', 'Colour 102', '40x40'),
    { ...custom, values: { ...custom.values, 'shop-custom': 'Yes' } }]
  assert.deepEqual(otherColoursWithCode('106', 'Sage', 'Ridhi', skus), ['Mist'])
  assert.equal(codeOfColour('Mist', 'Ridhi', skus, baseCodesFor('Ridhi', skus, [])), '106')
  assert.equal(offer(boxes({ colour: 'Mist' }), [], skus).better, 'RTC106-6060')
  assert.match(offer(boxes({ colour: 'Mist', size: '40x40' }), [], skus).say, /already has this product: SKU RTC106-4040/)
  assert.equal(offer(boxes({ colour: 'Sage', size: '40x40', sku: 'RTC106-6060' }), [], skus).better, 'RTC107-4040')
  const lines = skuLinesFor({ colour: 'Mist', code: '110', brand: 'Ridhi', skus, bases: baseCodesFor('Ridhi', skus, []) })
  assert.equal(lines.find((line) => line.sku === 'RTC110-4040')?.state, 'hasOther')
})

test('a copy of a SKU whose Custom says No does not turn custom by its kind', () => {
  const [source] = SKUS
  const notCustom = { ...source, values: { ...source.values, skuKind: 'Custom order', 'shop-custom': 'No' } }
  const bases = baseCodesFor('Ridhi', SKUS, [])
  const lines = skuLinesFor({ colour: 'Sage', code: '110', brand: 'Ridhi', skus: [notCustom, ...SKUS.slice(1)], bases }).map((line) => ({ ...line, copyFrom: notCustom }))
  assert.deepEqual([copyOfRow(master, notCustom), ...newSkuRows(lines, { master, colour: 'Sage', brand: 'Ridhi' })].filter(isCustomSku), [])
  const custom = { ...source, values: { ...source.values, skuKind: 'Custom order' } }
  assert.equal(isCustomSku(copyOfRow(master, custom)), true)
})

test('a one-off order SKU with a code of its own does not hold the colour’s normal SKU', () => {
  const oneOff = makeSku('RTC900-4040', 'Colour 101', '40x40')
  const skus = [...COUNTED, makeSku('RTC102-4040', 'Colour 102', '40x40'), makeSku('RTC103-4040', 'Colour 103', '40x40'), { ...oneOff, values: { ...oneOff.values, skuKind: 'Custom order' } }]
  const lines = skuLinesFor({ colour: 'Colour 101', code: '101', brand: 'Ridhi', skus, bases: baseCodesFor('Ridhi', skus, []) })
  assert.equal(lines.find((line) => line.sku === 'RTC101-4040')?.state, 'new')
})

/* ---- another colour's code is refused (Ravi, 25 Dec: "block there too") ---- */
const refused = (rows: SheetBoxes[], skus = SKUS) => usedCodeFinder(skus, [])(rows)
const newRow = (sku: string, colour: string, more: SheetBoxes = {}) => boxes({ sku, colour, size: '40x40', ...more })

test('on the sheet a new SKU under another colour’s code is refused, naming the colour; its own code or a free one is not', () => {
  assert.deepEqual(refused([newRow('RTC103-4040', 'Sage Mist'), newRow('rtc103-4040', 'colour 103'), newRow('RTC107-4040', 'Sage Mist')]),
    ['Colour code 103 is already used by Colour 103.', undefined, undefined])
})

test('a colour that shares a code already may get a new SKU under it, a third may not', () => {
  const shared = [...SKUS, makeSku('RTC103-9090', 'Twin', '90x90')]
  assert.deepEqual(refused([newRow('RTC103-4040', 'Twin'), newRow('RTC103-4040', 'Third')], shared), [undefined, 'Colour code 103 is already used by Colour 103, Twin.'])
})

test('two new colours on one sheet cannot have one code: the lower row is refused, in one brand only', () => {
  const rows = [newRow('RTC107-6060', 'Sage Mist'), newRow('RTC107-4040', 'Sky'), newRow('RTC107-4040', 'sage mist')]
  assert.deepEqual(refused(rows), [undefined, 'Colour code 107 is given to Sage Mist higher up on this sheet.', undefined])
  const cpc = COUNTED.map((row) => makeSku(String(row.values.sku).replace('RTC', 'CTC'), String(row.values.colour), '60x60', 'CPC'))
  assert.deepEqual(refused([rows[0], newRow('CTC107-6060', 'Sky', { brand: 'CPC' })], [...SKUS, ...cpc]), [undefined, undefined])
})

test('a row that has no colour yet, an order SKU, or a number that is no colour code is left alone', () => {
  assert.deepEqual(refused([newRow('RTC103-4040', ''), newRow('', 'Sky'), newRow('RTC103-4040', 'Sky', { skuKind: 'Custom order' }), newRow('RCNBMIX-103', 'Mix')]), [undefined, undefined, undefined, undefined])
  assert.deepEqual(refused([newRow('RTC103-6060', 'Sky')]), [undefined], 'a SKU of the master is refused as that already')
})

test('Custom Yes does not let a SKU take another colour’s code, and Ridhi spelled otherwise is Ridhi', () => {
  const custom = { ...newRow('RTC103-4040', 'Sky'), 'shop-custom': 'Yes' }
  assert.deepEqual(refused([custom, newRow('RTC103-4040', 'Sky', { brand: '' }), newRow('RTC103-4040', 'Sky', { brand: 'Ridhi Block Print' })]).map(Boolean), [true, true, true])
})

test('the card of a new SKU is refused the same way and says the free SKU; a SKU of the list may have its colour put right', () => {
  const says = usedCodeOnCard(SKUS)
  const card = { ...makeSku('RTC103-4040', 'Sage Mist', '40x40'), id: '' }
  assert.equal(says(card), 'Colour code 103 is already used by Colour 103. SKU RTC107-4040 is free: 107 is the next colour code of Ridhi.')
  assert.equal(says({ ...card, values: { ...card.values, sku: 'RTC107-4040' } }), undefined)
  assert.equal(says({ ...SKUS[7], values: { ...SKUS[7].values, colour: 'Colour One' } }), undefined)
  const added = makeSku('RTC107-4040', 'Sage Mist', '40x40')
  assert.match(usedCodeOnCard([...SKUS, added])({ ...added, values: { ...added.values, sku: 'RTC103-4040' } }) ?? '', /already used by Colour 103/)
})

test('the New SKUs sheet is given the rule', () => {
  const [skusSheet, newSheet] = bulkTables(master, SKUS)
  assert.equal(skusSheet.usedCodes, undefined)
  assert.deepEqual(newSheet.usedCodes!([newRow('RTC103-4040', 'Sky')]), ['Colour code 103 is already used by Colour 103.'])
})

/* ---- order SKUs and the brand's spelling, while filling in ---- */
test('the number of an order SKU on the sheet is not given to its colour; a custom SKU made from a base code gives its code', () => {
  const custom = (sku: string, answer = 'Yes') => [boxes({ sku, 'shop-custom': answer })]
  assert.equal(offer(boxes(), custom('CUST-1045')).better, 'RTC107-6060')
  assert.equal(offer(boxes(), custom('CUST-1045', 'yes')).better, 'RTC107-6060')
  assert.equal(offer(boxes(), custom('RTC120-4040')).better, 'RTC120-6060')
})

test('a TC-CUST code is a custom order while Custom is blank, so no colour SKU is offered for it; Custom No allows it', () => {
  assert.match(offer(boxes({ sku: 'TC-CUST-260820-09' })).say, /A custom order takes no colour code/)
  assert.equal(offer(boxes({ sku: 'TC-CUST-260820-09', 'shop-custom': 'No' })).better, 'RTC107-6060')
})

test('an order SKU of the master answered Custom Yes does not stop the colour’s normal SKU', () => {
  const order = makeSku('CUST-1045', 'Sage Mist')
  assert.equal(offer(boxes(), [], [...SKUS, { ...order, values: { ...order.values, 'shop-custom': 'Yes' } }]).better, 'RTC107-6060')
})

test('ridhi typed small is Ridhi, whose SKUs may have no brand', () => {
  const noBrand = SKUS.map((row) => ({ ...row, values: { ...row.values, brand: '' } }))
  assert.equal(offer(boxes({ brand: 'ridhi' }), [], noBrand).better, 'RTC107-6060')
})
