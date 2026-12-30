/* Rules that keep the four lists true to each other: copies for another size, bucket dates, vendors with two kinds of work, and where a cloth is used. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { blankRow, formSectionsFor, rowNameOf } from '../../../frontend/modules/masters/shared/masterShape.ts'
import { isBucketReviewDue, withBucketDate } from '../../../frontend/modules/masters/sku/skuMaster.ts'
import { masterById } from '../../../frontend/modules/masters/masterList.ts'
import type { MasterRow } from '../../../frontend/modules/masters/shared/masterShape.ts'
import { bulkTables } from '../../../frontend/modules/masters/sku/bulk-edit/bulkTables.ts'
import { textInColumn } from '../../../frontend/modules/masters/shared/list/columnChoice.ts'
import { formProblemsOf } from '../../../frontend/modules/masters/shared/card/formRules.ts'
import { knownLists, withChecks } from '../../../frontend/modules/masters/shared/masterChecks.ts'
import { fieldFilterOptions, NO_FILTERS, panelPicksMade, rowsPassingFilters } from '../../../frontend/modules/masters/shared/list/masterFilters.ts'
import { productOf, productsWithoutRecipe, sameSpelling, skusByProduct } from '../../../frontend/modules/masters/recipe/recipes.ts'
import { copyOfRow, linksFrom } from '../../../frontend/modules/masters/shared/list/rowLinks.ts'
import { newAccessory } from '../../../frontend/modules/masters/shared/accessories/skuAccessories.ts'
import type { Accessory } from '../../../frontend/modules/masters/shared/accessories/skuAccessories.ts'
import { spellingGroups } from '../../../frontend/modules/masters/sku/spellings/spellings.ts'

const sku = masterById('sku')!
const recipe = masterById('recipe')!
const fabrics = masterById('greige-rfd')!
const vendors = masterById('vendors')!
const makeRow = (id: string, values: MasterRow['values'], accessories: Accessory[] = []): MasterRow => ({ id, isActive: true, values, accessories })
const ruffleOf = (type: string) => newAccessory('r', { kind: 'Ruffle', type, use: '4.8', unit: 'm' })
const pipingOf = (type: string) => newAccessory('p', { kind: 'Piping', type, use: '1.5', unit: 'm' })
const ticked = (masterId: string, tickId: string, rowsOf: Record<string, MasterRow[]>) =>
  rowsPassingFilters(withChecks(masterById(masterId)!, knownLists(rowsOf)), rowsOf[masterId], { ...NO_FILTERS, ticks: [tickId] }).map((r) => r.id)

/* ==== A COPY FOR ANOTHER SIZE ==== */

const ZIP = newAccessory('z', { kind: 'Zip', size: '20 in', use: '1', unit: 'pcs' })
const FILLER = newAccessory('f', { kind: 'Filler', use: '0.6' })
const TAG = newAccessory('t', { kind: 'Tag', size: 'Small', use: '2', unit: 'pcs' })

test('a copy of a recipe leaves behind the metres, the filling, the zip length and the packing size, and keeps cloth and counts', () => {
  const original = makeRow('r', { articleType: 'Tablecloth', size: '60x90', polybagType: 'PP', polybagSize: '12x10', box: 'Yes', boxSize: '13x11x4' }, [ruffleOf('Cambric'), pipingOf(''), ZIP, FILLER, TAG])
  const copy = copyOfRow(recipe, original)
  assert.deepEqual(copy.accessories, [{ ...ruffleOf('Cambric'), use: '' }, { ...pipingOf(''), use: '' }, { ...ZIP, size: '' }, { ...FILLER, use: '' }, TAG])
  assert.deepEqual([copy.values.polybagType, copy.values.polybagSize, copy.values.box, copy.values.boxSize], ['PP', '', 'Yes', ''])
  assert.equal(original.accessories![0].use, '4.8')
})

test('a copy of a SKU keeps its size, so its accessories and packing stay as they are', () => {
  const copy = copyOfRow(sku, makeRow('a', { sku: 'A', size: '60x90', polybagSize: '12x10' }, [ruffleOf('Cambric'), ZIP, FILLER]))
  assert.deepEqual([copy.accessories, copy.values.polybagSize, copy.values.size], [[ruffleOf('Cambric'), ZIP, FILLER], '12x10', '60x90'])
})

/* ==== THE BUCKET'S DATE ==== */

test('a new bucket whose old date was cleared starts today, so it comes up for review; no bucket has no date', () => {
  const before = makeRow('a', { bucket: 'High', bucketSince: '2026-10-01' })
  const saved = (values: MasterRow['values']) => withBucketDate(before, makeRow('a', values), '2026-12-24')
  assert.equal(saved({ bucket: 'Low', bucketSince: '' }).values.bucketSince, '2026-12-24')
  assert.ok(isBucketReviewDue(saved({ bucket: 'Low', bucketSince: '' }), '2027-03-24'))
  assert.equal(saved({ bucket: '', bucketSince: '' }).values.bucketSince, '')
  assert.equal(saved({ bucket: 'Low', bucketSince: '2026-12-01' }).values.bucketSince, '2026-12-01')
})

/* ==== VENDORS ==== */

const makeVendor = (id: string, values: MasterRow['values']): MasterRow => ({ ...blankRow(vendors), id, values: { ...blankRow(vendors).values, name: 'Made-up Asha', ...values } })
const says = (key: string, values: MasterRow['values']) => textInColumn(vendors, key, makeVendor('v', values))

test('one vendor may have a line for each type of work, but not two of the same type', () => {
  const list = [makeVendor('1', { type: 'Embroidery' })]
  assert.deepEqual(formProblemsOf(vendors, makeVendor('', { type: 'Fabricator' }), list), {})
  assert.deepEqual(formProblemsOf(vendors, makeVendor('', { name: 'made-up  ASHA', type: 'Embroidery' }), list),
    { name: 'Made-up Asha (Embroidery) is already in the list. Search for it to change it.' })
})

test('a vendor is called by its name and type, by its name alone without a type, and by nothing without a name', () => {
  const called = (values: MasterRow['values']) => rowNameOf(vendors, makeVendor('v', values))
  assert.deepEqual([called({ type: 'Printer' }), called({}), called({ name: '', type: 'Printer' })], ['Made-up Asha (Printer)', 'Made-up Asha', ''])
})

test('after a change of type, rates and capacity of the old work leave the table and stay in the form', () => {
  const values = { type: 'Cutting job-worker', rateList: 'Digital print ₹20, Cutting ₹2, Washing ₹4', 'rate-block-print': 45, 'rate-cutting': 3, tables: 12, capacity: 7000 }
  assert.equal(says('rates', values), 'Washing ₹4, Cutting ₹3')
  assert.equal(says('capacityInWords', values), '7,000 pieces a month')
  const row = makeVendor('v', values)
  const boxes = formSectionsFor(vendors, row, row).flatMap((s) => s.fields.map((f) => f.key))
  assert.ok(['rate-block-print', 'tables', 'rateList'].every((key) => boxes.includes(key)))
})

test('a printer still shows the pieces the ERP holds, and a vendor without a type or of an unknown one shows everything', () => {
  assert.equal(says('capacityInWords', { type: 'Printer', tables: 12, capacity: 7000 }), '12 tables, 7,000 pieces a month')
  for (const type of ['', 'Some new type']) {
    assert.equal(says('rates', { type, rateList: 'Digital print ₹20', 'rate-cutting': 3 }), 'Digital print ₹20, Cutting ₹3')
    assert.equal(says('capacityInWords', { type, tables: 12, fabricCapacity: 500 }), '12 tables, 500 m a month')
  }
})

test('No rates finds a vendor whose only rates are for work its type does not do', () => {
  const rows = [
    makeVendor('typed', { type: 'Cutting job-worker', 'rate-block-print': 45 }), makeVendor('erp', { type: 'Cutting job-worker', rateList: 'Block print ₹45' }),
    makeVendor('fine', { type: 'Cutting job-worker', 'rate-cutting': 3 }), makeVendor('mill', { type: 'RFD vendor' }),
  ]
  assert.deepEqual(ticked('vendors', 'noRates', { vendors: rows }), ['typed', 'erp'])
})

/* ==== SIZES WRITTEN WITH INCH MARKS ==== */

test('an inch mark after any figure of a size changes nothing', () => {
  assert.deepEqual(['16"x16"', '16" x 16"', '16” × 16″', '16 X 16'].map(sameSpelling), Array(4).fill('16x16'))
  assert.deepEqual([sameSpelling('40 "'), sameSpelling('40"x40" Round'), sameSpelling('16x18')], ['40', '40x40 round', '16x18'])
})

test('a SKU of 16"x16" has the recipe of 16x16, and the two are offered as one word in two spellings', () => {
  const pillow = (id: string, size: string) => makeRow(id, { articleType: 'Cushion', subtype: 'Pillow', size })
  assert.equal(productOf(pillow('a', '16"x16"')), productOf(pillow('b', '16x16')))
  assert.deepEqual(productsWithoutRecipe(skusByProduct([pillow('a', '16"x16"')]), [pillow('r', '16x16')]), [])
  assert.deepEqual(spellingGroups([pillow('a', '16"x16"'), pillow('b', '16x16')]).map((g) => g.label), ['Size'])
})

/* ==== WHERE A CLOTH IS USED ==== */

const cambric = makeRow('c', { rfd: 'Cambric 16x16' })
const CLOTH_SKUS = [
  makeRow('main', { sku: 'main', fabric: 'Cambric 16x16' }), makeRow('ruffle', { sku: 'ruffle', fabric: 'Voile' }, [ruffleOf('cambric 16 x 16')]),
  makeRow('both', { sku: 'both', fabric: 'Cambric 16x16' }, [pipingOf('Cambric 16x16')]), makeRow('other', { sku: 'other', fabric: 'Voile' }, [ruffleOf('Canvas'), pipingOf('')]),
  { ...makeRow('retired', { sku: 'retired' }, [ruffleOf('Cambric 16x16')]), isActive: false },
]

test('a fabric leads to the SKUs and recipes that have it as ruffle or piping, and the list opens on exactly those', () => {
  const recipes = [makeRow('r', { fabric: 'Voile' }, [ruffleOf('Cambric 16x16')])]
  const links = linksFrom(fabrics, cambric, knownLists({ sku: CLOTH_SKUS, recipe: recipes }))
  assert.deepEqual(links.map((l) => [l.masterId, l.label]), [['sku', '2 SKUs'], ['sku', '2 SKUs as ruffle or piping'], ['recipe', '1 BOM as ruffle or piping']])
  const active = CLOTH_SKUS.filter((row) => row.isActive)
  assert.deepEqual(rowsPassingFilters(sku, active, links[1].filters).map((r) => r.id), ['ruffle', 'both'])
  assert.deepEqual(rowsPassingFilters(recipe, recipes, links[2].filters).map((r) => r.id), ['r'])
  assert.equal(panelPicksMade(sku, { filters: links[1].filters, showing: 'active' }), 2)
})

test('a fabric nobody uses has no link, and one without a name does not lead to rows without a cloth', () => {
  const known = knownLists({ sku: [makeRow('blank', { sku: 'blank' }, [ruffleOf('')])] })
  assert.deepEqual([linksFrom(fabrics, cambric, known), linksFrom(fabrics, makeRow('n', {}), known)], [[], []])
})

test('the ruffle or piping list offers each cloth with its rows, a SKU with the same cloth twice counted once', () => {
  const twice = makeRow('twice', {}, [ruffleOf('Canvas'), pipingOf('Canvas')])
  const offered = fieldFilterOptions(sku, [...CLOTH_SKUS.slice(0, 4), twice], NO_FILTERS, 'trimFabric')
  assert.deepEqual(offered.map((o) => [o.value, o.count]), [['cambric 16 x 16', 1], ['Cambric 16x16', 1], ['Canvas', 2]])
})

test('a ruffle or piping cloth nobody has in the fabric list is found; a line without its cloth is not', () => {
  const rows = [makeRow('wrong', { fabric: 'Cambric 16x16' }, [pipingOf('Cambrik')]), makeRow('fine', { fabric: 'Cambric 16x16' }, [ruffleOf('cambric 16 X 16'), pipingOf('')])]
  assert.deepEqual(ticked('sku', 'unknownFabric', { sku: rows, 'greige-rfd': [cambric] }), ['wrong'])
})

test('an RFD fabric whose greige has no line of its own is found, once the list has greige lines', () => {
  const rfds = [makeRow('old name', { rfd: 'Voile', greige: 'Greige 60' }), makeRow('fine', { rfd: 'Cambric', greige: 'greige  62' }), makeRow('blank', { rfd: 'Canvas' })]
  const greige = makeRow('greige', { greige: 'Greige 62' })
  assert.deepEqual(ticked('greige-rfd', 'unknownGreige', { 'greige-rfd': [...rfds, greige] }), ['old name'])
  const labels = (rows: MasterRow[]) => withChecks(fabrics, knownLists({ 'greige-rfd': rows })).filterTicks!.flatMap((g) => g.ticks).map((t) => t.label)
  assert.deepEqual([labels(rfds), labels([...rfds, greige])].map((l) => l.includes('Greige is not in the list')), [false, true])
})

/* ==== THE SHORT TEMPLATE ==== */

test('the short template is the New SKUs sheet from its first column on, so pasted cells land under their own headings', () => {
  const newSkus = bulkTables(sku, []).find((table) => table.isNew)!
  assert.deepEqual(sku.shortTemplate, newSkus.columns.slice(0, sku.shortTemplate!.length).map((c) => c.key))
})
