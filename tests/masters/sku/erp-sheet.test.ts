/*
 * The SKU master inside the ERP: the old Master Database screen's rules, and the staff's Excel files coming in and going out
 * (Ravi, 30 Dec). Every record here is made up.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fakeErpHost } from '../../../database/fakeErpHost.ts'
import { erpSession } from '../../../database/masters/erpSession.ts'
import { saveToErp, readErpList } from '../../../database/masters/erpStore.ts'
import { skuWordsOf } from '../../../frontend/modules/masters/word-lists/wordLists.ts'
import { masterById, withOwnLists } from '../../../frontend/modules/masters/masterList.ts'
import { masterInErp } from '../../../frontend/modules/masters/shared/erpMaster.ts'
import { importPlan } from '../../../frontend/modules/masters/shared/excel/excelImport.ts'
import { fullTemplateAsCsv, masterAsCsv } from '../../../frontend/modules/masters/shared/excel/excelFile.ts'
import { gridOfCsv } from '../../../frontend/modules/masters/shared/excel/spreadsheetFile.ts'
import { blankRow } from '../../../frontend/modules/masters/shared/masterShape.ts'
import type { MasterRow } from '../../../frontend/modules/masters/shared/masterShape.ts'
import { newAccessory } from '../../../frontend/modules/masters/shared/accessories/skuAccessories.ts'
import { linesFromWords, linesInWords } from '../../../frontend/modules/masters/sku/erp-sheet/skuSheet.ts'
import { COMPANY_PROFILE } from '../../../frontend/modules/masters/company/companyMaster.ts'

const FULL = { sku: 'DEMO-FULL-1', brand: 'CPC', articleType: 'Cushion', subtype: 'Ruffled', color: 'Blue', size: '16x16', packOf: '2', manufacturer: 'Ridhi',
  cuttingRequired: true, fabric: 'Sheeting', consumption: 0.55, isZip: true, chainLength: 14, zipQty: 2, isRuffle: true, ruffleMeters: 0.4, ruffleFabric: 'Cambric',
  isPiping: true, pipingMeters: 1.6, pipingFabric: 'Sheeting', fillerFabricRequired: true, standardFillingQty: 350, packType: 'Box', packMaterial: '10x10x4',
  inventoryValuationPrice: 120, imageUrl: 'https://example.com/a.jpg', pictures: ['https://example.com/a.jpg', 'https://example.com/b.jpg'],
  asin: 'B0DEMO0001', parentAsin: 'B0DEMO0002', listingStatus: 'Use In Mix', printMode: 'cutpiece', embThreadNo: '0045', box: 'Yes', boxSize: '10x10x4', tag1: 'Wash care',
  accessoryLines: [{ kind: 'Zip', type: 'No 3 | nylon; white', colour: 'White', size: '14 in', use: '2', unit: 'pcs' }, { kind: 'Lace', type: 'Cotton', colour: 'Red', size: '1 in', use: '2', unit: 'm' }],
  hookThere: 'No' }
const PLAIN = { sku: 'DEMO-PLAIN-1', articleType: 'Table cover', subtype: 'Plain', color: 'Red', size: '60x90', cuttingRequired: true, pipingFabric: 'Voile', isPiping: false }
const WORDS_AS_YES = { sku: 'DEMO-OLDWORDS-1', articleType: 'Embroidery cushion', subtype: 'Plain', color: 'Red', size: '12x12', cuttingRequired: true, isZip: 'yes', chainLength: 10, isRuffle: 'no' }

const start = () => ({
  pt_masterDB: { mdb_1: FULL, mdb_2: PLAIN },
  pt_masters: {
    recipe: { 'cushion|ruffled|20x20': { articleType: 'Cushion', subtype: 'Ruffled', size: '20x20', isRuffle: 'yes', ruffleMeters: '0.5' } },
    fabricType: [{ desc: 'Sheeting' }, { code: 'Cambric' }, { desc: 'Old cloth', active: false }],
    articleType: { a: { desc: 'Cushion' } }, size: { a: { desc: '20x20' } },
  },
})

const WORD_LIST_IDS = ['fabric-type', 'article-type', 'article-subtype', 'colour', 'size']
/* a list that cannot be read is simply not up, as on the page */
const skuWords = async (host: ReturnType<typeof fakeErpHost>) => skuWordsOf(Object.fromEntries(await Promise.all(
  WORD_LIST_IDS.map(async (id) => [id, await readErpList(host, id).catch(() => [])]))))

async function open(records: Record<string, unknown> = start()) {
  const host = fakeErpHost(records)
  const words = await skuWords(host)
  const recipes = await readErpList(host, 'recipe')
  const master = masterInErp(withOwnLists(masterById('sku')!, {}), { words, recipes })
  const rows = await readErpList(host, 'sku')
  return { host, words, master, rows }
}
type Open = Awaited<ReturnType<typeof open>>

const planOf = ({ master, rows }: Open, csv: string) => importPlan(master, [{ name: '', isHidden: false, grid: gridOfCsv(csv) }], rows)
const csvOf = (...lines: string[][]) => lines.map((cells) => cells.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(',')).join('\r\n')
const save = async ({ host, rows }: Open, put: MasterRow[]) => saveToErp(host, 'sku', { before: rows, put })
const recordOf = ({ host }: Open, sku: string) => Object.values(host.tree.pt_masterDB as Record<string, any>).find((record) => record.sku === sku)

const EXPORT_HEADINGS = ['SKU', 'Brand', 'Article', 'Subtype', 'Color', 'Size', 'Fabric', 'Consumption', 'Pack of', 'Cutting required', 'Zip', 'Zips per piece', 'Zip size',
  'Ruffle', 'Ruffle metres', 'Ruffle fabric', 'Piping dori', 'Piping dori metres', 'Filler fabric', 'Filling qty', 'Valuation price', 'Image', 'ASIN', 'Parent ASIN',
  'Manufacturer', 'Piping fabric', 'Packing type', 'Packing material', 'Listing status', 'Printing', 'Embroidery thread number']
const OLD_EXPORT_OF_FULL = ['DEMO-FULL-1', 'CPC', 'Cushion', 'Ruffled', 'Blue', '16x16', 'Sheeting', '0.55', '2', 'Yes', 'Yes', '2', '14', 'Yes', '0.4', 'Cambric', 'Yes', '1.6',
  'Yes', '350', '120', 'https://example.com/a.jpg', 'B0DEMO0001', 'B0DEMO0002', 'Ridhi', 'Sheeting', 'Box', '10x10x4', 'Use In Mix', 'Cut Piece', '0045']
const OLD_EXPORT_OF_PLAIN = ['DEMO-PLAIN-1', '', 'Table cover', 'Plain', 'Red', '60x90', '', '', '', 'Yes', 'No', '', '', 'No', '', '', 'No', '', 'No', '', '', '', '', '', '', 'Voile', '', '', '', '', '']

test('an old Export of SKUs the ERP has changes nothing', async () => {
  const erp = await open()
  const plan = planOf(erp, csvOf(EXPORT_HEADINGS, OLD_EXPORT_OF_FULL, OLD_EXPORT_OF_PLAIN))
  assert.deepEqual(plan.leftOut, [])
  assert.deepEqual(plan.unreadColumns, [])
  assert.deepEqual(plan.changes, [])
  assert.equal(plan.unchanged, 2)
})

test('the old template’s example row comes in as a new SKU with every column', async () => {
  const erp = await open()
  const example = ['DEMO-NEW-9', 'Ridhi', 'Pillow Cover', 'Piping Pillow Cover', 'Indigo Blue', '18X18', 'Sheeting 82', '0.28', '2', 'Yes', 'Yes', '1', '18', 'No', '', '',
    'Yes', '2.1', 'No', '', '', '', '', '', 'Ridhi', 'Sheeting 82', 'Polythene', '12x16 polythene', '', 'Running', '']
  const plan = planOf(erp, csvOf(EXPORT_HEADINGS, example))
  assert.deepEqual(plan.leftOut, [])
  await save(erp, plan.save.put)
  const record = recordOf(erp, 'DEMO-NEW-9')
  const { articleType, subtype, color, fabric, consumption, isZip, chainLength, zipQty, isRuffle, isPiping, pipingMeters, pipingFabric, packType, packMaterial, printMode, cuttingRequired } = record
  assert.deepEqual({ articleType, subtype, color, fabric, consumption, isZip, chainLength, zipQty, isRuffle, isPiping, pipingMeters, pipingFabric, packType, packMaterial, printMode, cuttingRequired },
    { articleType: 'Pillow Cover', subtype: 'Piping Pillow Cover', color: 'Indigo Blue', fabric: 'Sheeting 82', consumption: 0.28, isZip: true, chainLength: 18, zipQty: 1,
      isRuffle: false, isPiping: true, pipingMeters: 2.1, pipingFabric: 'Sheeting 82', packType: 'Polythene', packMaterial: '12x16 polythene', printMode: 'running', cuttingRequired: true })
})

test('the old short template adds SKUs, which start with Cutting required on Yes and are filled by the ERP’s recipe', async () => {
  const erp = await open()
  const plan = planOf(erp, csvOf(['SKU', 'Brand', 'Article', 'Subtype', 'Color', 'Size'], ['DEMO-SHORT-1', 'Ridhi', 'Cushion', 'Plain', 'Sage', '18x18']))
  assert.deepEqual(plan.leftOut, [])
  let asked: unknown
  erp.host.fillFromRecipe = async (record) => { asked = record.sku; return { ...record, fabric: 'From the recipe' } }
  await save(erp, plan.save.put)
  assert.equal(asked, 'DEMO-SHORT-1')
  assert.equal(recordOf(erp, 'DEMO-SHORT-1').fabric, 'From the recipe')
  assert.equal(recordOf(erp, 'DEMO-SHORT-1').cuttingRequired, true)
})

test('a file with only the columns to change needs no more than the SKU, and a blank changes nothing', async () => {
  const erp = await open()
  const plan = planOf(erp, csvOf(['SKU', 'Color', 'Zip', 'Listing status', 'Printing'], ['DEMO-FULL-1', 'Teal', '', 'discontinued', 'cutpiece']))
  assert.deepEqual(plan.changes.map((change) => change.boxes.map((box) => box.label)), [['Colour / Design name', 'Listing status']])
  await save(erp, plan.save.put)
  assert.equal(recordOf(erp, 'DEMO-FULL-1').listingStatus, 'Discontinue')
  assert.equal(recordOf(erp, 'DEMO-FULL-1').isZip, true)
})

test('No in an accessory’s column takes it off', async () => {
  const erp = await open()
  await save(erp, planOf(erp, csvOf(['SKU', 'Zip'], ['DEMO-FULL-1', 'No'])).save.put)
  const record = recordOf(erp, 'DEMO-FULL-1')
  assert.equal(record.isZip, false)
  assert.deepEqual(record.accessoryLines.map((line: any) => line.kind).sort(), ['Filler', 'Lace', 'Piping', 'Ruffle'])
})

test('a line the ERP cannot take is left out with its reason, and the others are saved', async () => {
  const erp = await open()
  const head = ['SKU', 'Article', 'Subtype', 'Color', 'Size', 'Zip', 'Zip size', 'Ruffle', 'Ruffle metres', 'Piping dori', 'Filler fabric', 'Packing type']
  const line = (sku: string, ...rest: string[]) => [sku, 'Cushion', 'Plain', 'Red', '16x16', ...rest]
  const plan = planOf(erp, csvOf(head,
    line('NO-ZIP-SIZE', 'Yes'), line('NO-RUFFLE', '', '', 'Yes'), line('NO-PIPING', '', '', '', '', 'Yes'), line('NO-FILL', '', '', '', '', '', 'Yes'),
    line('BAD-PACK', '', '', '', '', '', '', 'Crate'), line('BAD-YES', 'maybe'), line('FINE', 'Yes', '12')))
  assert.deepEqual(plan.leftOut.map((note) => note.where), ['2', '3', '4', '5', '6', '7'])
  assert.match(plan.leftOut[0].why, /zip size/)
  assert.match(plan.leftOut[1].why, /ruffle metres/)
  assert.match(plan.leftOut[2].why, /piping dori metres/)
  assert.match(plan.leftOut[3].why, /filling quantity/)
  assert.match(plan.leftOut[4].why, /Polythene or Box/)
  assert.match(plan.leftOut[5].why, /Yes or No/)
  assert.deepEqual(plan.save.put.map((row) => row.values.sku), ['FINE'])
})

test('a ready product needs no making details, and is not cut', async () => {
  const erp = await open()
  const plan = planOf(erp, csvOf(['SKU', 'Article', 'Subtype', 'Color', 'Size', 'Manufacturer', 'Zip'], ['READY-1', 'Cushion', 'Plain', 'Red', '16x16', 'Other Co', 'Yes']))
  assert.deepEqual(plan.leftOut, [])
  await save(erp, plan.save.put)
  assert.equal(recordOf(erp, 'READY-1').cuttingRequired, false)
  assert.equal(recordOf(erp, 'READY-1').readyProduct, true)
  assert.equal((await readErpList(erp.host, 'sku')).find((row) => row.values.sku === 'READY-1')!.values.readyProduct, true)
})

test('ruffle metres may be left to the recipe, on the card and in a file, and only where the recipe has them', async () => {
  const erp = await open()
  const ruffled = (sku: string, size: string): MasterRow => {
    const blank = blankRow(erp.master)
    return { ...blank, id: sku, values: { ...blank.values, sku, articleType: 'Cushion', subtype: 'Ruffled', colour: 'Red', size }, accessories: [newAccessory('r', { kind: 'Ruffle', unit: 'm' })] }
  }
  await save(erp, [ruffled('WITH-RECIPE', '20x20')])
  assert.ok(recordOf(erp, 'WITH-RECIPE'))
  await assert.rejects(save(erp, [ruffled('NO-RECIPE', '24x24')]), /NO-RECIPE: ruffle metres/)
  const file = csvOf(['SKU', 'Article', 'Subtype', 'Color', 'Size', 'Ruffle'], ['FILE-1', 'Cushion', 'Ruffled', 'Red', '20x20', 'Yes'])
  assert.deepEqual(planOf(erp, file).leftOut, [])
})

test('the download holds everything: read back over the same SKUs it changes nothing', async () => {
  const erp = await open()
  const plan = planOf(erp, masterAsCsv(erp.master, erp.rows))
  assert.deepEqual(plan.leftOut, [])
  assert.deepEqual(plan.unreadColumns, [])
  assert.deepEqual(plan.changes, [])
})

test('the download read into an empty ERP makes the same SKUs, with nothing lost', async () => {
  const from = await open()
  const file = masterAsCsv(from.master, from.rows)
  const to = await open({ ...start(), pt_masterDB: {} })
  const plan = planOf(to, file)
  assert.deepEqual(plan.leftOut, [])
  await save(to, plan.save.put)
  for (const sku of [FULL.sku, PLAIN.sku]) {
    const made = recordOf(to, sku)
    const source: Record<string, unknown> = recordOf(from, sku)
    for (const [field, value] of Object.entries(source)) {
      if (field !== 'accessoryLines') assert.deepEqual(made[field] ?? false, value ?? false, `${sku} ${field}`)
    }
  }
  const lines = recordOf(to, FULL.sku).accessoryLines
  assert.deepEqual(lines.find((line: any) => line.kind === 'Lace'), FULL.accessoryLines[1])
  assert.equal(lines.find((line: any) => line.kind === 'Zip').type, 'No 3 | nylon; white')
  assert.equal(lines.find((line: any) => line.kind === 'Zip').colour, 'White')
})

test('the Template inside the ERP has the headings the import reads', async () => {
  const erp = await open()
  const filled = `${fullTemplateAsCsv(erp.master)}\r\nTEMPLATE-1,,Cushion,Red`
  const plan = planOf(erp, filled)
  assert.deepEqual(plan.unreadColumns, [])
  assert.match(fullTemplateAsCsv(erp.master), /"Zip size"/)
})

test('lines written in words read back, separators and backslashes too', () => {
  const lines = [newAccessory('sheet-0', { kind: 'Other', type: 'a|b;c\\d', colour: '', size: '', use: '1', unit: 'pcs' })]
  assert.deepEqual(linesFromWords(linesInWords(lines)), lines)
})

test('yes kept as a word counts, and an embroidery article is not cut', async () => {
  const erp = await open({ pt_masterDB: { mdb_3: WORDS_AS_YES } })
  const [row] = erp.rows
  assert.deepEqual(row.accessories!.map((line) => line.kind), ['Zip'])
  assert.equal(row.values.cuttingRequired, false)
})

test('the card picks cloth from the Fabric Type list and types or picks the rest', async () => {
  const { master, words } = await open()
  const box = (key: string) => master.fields.find((field) => field.key === key)!
  assert.deepEqual(words.fabric, ['Cambric', 'Sheeting'])
  assert.deepEqual([box('fabric').kind, box('fabric').choices], ['choice', ['Cambric', 'Sheeting']])
  assert.deepEqual([box('articleType').kind, box('articleType').offers, box('articleType').wordsFrom], ['text', ['Cushion'], ['articleType']])
  assert.deepEqual(box('size').offers, ['20x20'])
  assert.deepEqual(box('printingType').choices, ['Cut Piece', 'Running'])
  assert.equal(blankRow(master).values.cuttingRequired, true)
  assert.equal(master.takesExcel, true)
  assert.ok(!master.menus!.flatMap((menu) => menu.actions).some((action) => action.does === 'newSheet'))
  assert.deepEqual([box('brand').kind, box('brand').takesAnyWord], ['choice', true])
  assert.ok(!master.fields.some((field) => field.key === 'readyProduct'))
})

test('a list of words that cannot be read leaves its box to be typed in', async () => {
  const host = fakeErpHost()
  host.get = async () => { throw new Error('refused') }
  const words = await skuWords(host)
  assert.deepEqual(words.fabric, [])
  const fabric = masterInErp(withOwnLists(masterById('sku')!, {}), { words, recipes: [] }).fields.find((field) => field.key === 'fabric')!
  assert.equal(fabric.kind, 'text')
})

test('outside the ERP the SKU master is as it was', () => {
  const sku = masterById('sku')!
  assert.equal(blankRow(sku).values.cuttingRequired, false)
  assert.equal(sku.takesExcel, undefined)
  assert.equal(sku.sheet, undefined)
})

test('default terms keep their lines', async () => {
  const host = fakeErpHost({ pt_poSettings: { company: 'Demo', address: 'x' } })
  const session = erpSession(host, { rowsOf: () => shown, show: (_, rows) => { shown = rows }, status: () => {}, failed: assert.fail, note: () => {} })
  let shown: MasterRow[] = []
  await session.read('company-profile')
  await session.save('company-profile', { put: [{ ...shown[0], values: { ...shown[0].values, terms: 'Line one\nLine two' } }], remove: [] })
  assert.equal((host.tree.pt_poSettings as any).terms, 'Line one\nLine two')
  assert.equal(COMPANY_PROFILE.fields.find((field) => field.key === 'terms')!.isLong, true)
})
