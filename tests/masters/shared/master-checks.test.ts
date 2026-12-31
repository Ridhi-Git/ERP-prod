/* What needs doing in the four lists, the spellings, the links between lists, and the search. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { formNotes, knownLists, toDoList, withChecks } from '../../../frontend/modules/masters/shared/masterChecks.ts'
import { spellingGroups, writtenAlike } from '../../../frontend/modules/masters/sku/spellings/spellings.ts'
import { copyOfRow, linksFrom } from '../../../frontend/modules/masters/shared/list/rowLinks.ts'
import { formatProblem, mobileIn, numberToCall } from '../../../frontend/modules/masters/shared/card/boxFormats.ts'
import { NO_FILTERS, rowsPassingFilters } from '../../../frontend/modules/masters/shared/list/masterFilters.ts'
import { matchesSearch, searchTextOf } from '../../../frontend/modules/masters/shared/masterRules.ts'
import { masterById } from '../../../frontend/modules/masters/masterList.ts'
import { rowNameOf } from '../../../frontend/modules/masters/shared/masterShape.ts'
import type { MasterRow } from '../../../frontend/modules/masters/shared/masterShape.ts'
import { blankLabels, factGroups } from '../../../frontend/modules/masters/shared/list/rowDetails.ts'
import { NEW_VIEW, readViews, saveViews, withCardsPutAway } from '../../../frontend/modules/masters/shared/list/masterViews.ts'

const sku = masterById('sku')!
const recipe = masterById('recipe')!
const fabrics = masterById('greige-rfd')!
const makeRow = (id: string, values: MasterRow['values'], isActive = true): MasterRow => ({ id, isActive, values })
const product = { articleType: 'Tablecloth', subtype: 'Round', size: '60 Round' }
const makeSku = (id: string, values: MasterRow['values'] = {}) => makeRow(id, { sku: id, brand: 'CPC', fabric: 'Cambric', consumption: 1, ...product, ...values })
const jobs = (rowsOf: Record<string, MasterRow[]>) => Object.fromEntries(toDoList(knownLists(rowsOf)).map((job) => [typeof job.opens === 'string' ? job.opens : job.opens.tickId, job.count]))

test('a job counts only active rows, and opens exactly those', () => {
  const rows = [makeSku('A', { fabric: '' }), makeSku('B'), { ...makeSku('C', { fabric: '' }), isActive: false }]
  const known = knownLists({ sku: rows })
  assert.equal(jobs({ sku: rows }).noFabric, 1)
  assert.deepEqual(rowsPassingFilters(withChecks(sku, known), rows.filter((r) => r.isActive), { ...NO_FILTERS, ticks: ['noFabric'] }).map((r) => r.id), ['A'])
})

test('fabric names are checked only once the fabric list is here, by RFD or greige name, however spaced', () => {
  const rows = [makeSku('A', { fabric: 'Sheeting 16 x 16' }), makeSku('B', { fabric: 'Greige 60' }), makeSku('C', { fabric: 'Parcale' })]
  assert.equal(jobs({ sku: rows }).unknownFabric, undefined)
  assert.equal(jobs({ sku: rows, 'greige-rfd': [] }).unknownFabric, undefined)
  assert.equal(jobs({ sku: rows, 'greige-rfd': [makeRow('1', { rfd: 'Sheeting 16x16', greige: 'Greige 60' })] }).unknownFabric, 1)
})

test('the same SKU twice counts both rows; an inactive twin does not count', () => {
  assert.equal(jobs({ sku: [makeSku('A'), makeRow('A2', { ...makeSku('A').values })] }).sameSku, 2)
  assert.equal(jobs({ sku: [makeSku('A'), makeRow('A2', { ...makeSku('A').values }, false)] }).sameSku, undefined)
})

test('a product without a recipe is a job of the recipe list, and a recipe differing from its SKU of the SKU list', () => {
  assert.equal(jobs({ sku: [makeSku('A')], recipe: [] }).recipeGaps, 1)
  const found = jobs({ sku: [makeSku('A'), makeSku('B', { consumption: '' })], recipe: [makeRow('r', { ...product, fabric: 'cambric', consumption: 1.2 })] })
  assert.deepEqual([found.recipeGaps, found.unlikeRecipe], [undefined, 1])
})

test('nothing waits where nothing is wrong', () => {
  assert.deepEqual(toDoList(knownLists({})), [])
})

test('one word in two spellings: the most used stands first, and all rows follow the one picked', () => {
  const rows = [makeSku('A', { size: '18x18' }), makeSku('B', { size: '18X18' }), makeSku('C', { size: '18 x 18' }), makeSku('D', { size: '18x18' })]
  const [group, ...others] = spellingGroups(rows)
  assert.deepEqual([group.label, group.spellings[0], others.length], ['Size', { value: '18x18', count: 2 }, 0])
  assert.deepEqual(writtenAlike(rows, group, '18x18').put.map((r) => [r.id, r.values.size]), [['B', '18x18'], ['C', '18x18']])
})

test('a recipe leads to its SKUs and a SKU to its recipe; a list that is not here gives no link', () => {
  const theRecipe = makeRow('r', { ...product })
  const known = knownLists({ sku: [makeSku('A'), makeSku('B')], recipe: [theRecipe] })
  const [toSkus] = linksFrom(recipe, theRecipe, known)
  assert.equal(toSkus.label, '2 SKUs')
  assert.equal(rowsPassingFilters(sku, known.rowsOf.sku!, toSkus.filters).length, 2)
  assert.equal(linksFrom(sku, makeSku('A'), known)[0].label, 'Its BOM')
  assert.deepEqual(linksFrom(sku, makeSku('A'), knownLists({})), [])
})

test('a copy leaves behind what is one SKU alone: its code, ASIN, listings and bucket', () => {
  const copy = copyOfRow(sku, makeSku('A', { asin: 'B0ABCD1234', bucket: 'High', bucketSince: '2026-10-01' }))
  assert.deepEqual([copy.id, copy.values.sku, copy.values.asin, copy.values.bucket, copy.values.bucketSince, copy.values.fabric], ['', '', '', '', '', 'Cambric'])
})

test('a repeated ASIN and an unknown fabric are a quiet note in the form', () => {
  const rowsOf = { sku: [makeSku('A', { asin: 'B0ABCD1234' })], 'greige-rfd': [makeRow('1', { rfd: 'Cambric' })] }
  assert.deepEqual(Object.keys(formNotes(sku, makeSku('B', { asin: 'b0abcd1234', fabric: 'Parcale' }), rowsOf)).sort(), ['asin', 'fabric'])
  assert.deepEqual(formNotes(sku, rowsOf.sku[0], rowsOf), {})
})

test('phone, GSTIN, PAN, email, pincode and ASIN must look right; blank is fine', () => {
  const fine = { phone: '+91 90000 00000, 0141-4000000', gstin: '08ABCDE1234F1Z5', pan: 'ABCDE1234F', email: 'a@b.in; c@d.in', pincode: '302001', asin: 'B0ABCD1234' } as const
  const wrong = { phone: '12345', gstin: '08ABCDE1234', pan: 'ABCDE12345', email: 'a@b', pincode: '012345', asin: 'B0ABC' } as const
  for (const format of Object.keys(fine) as (keyof typeof fine)[]) {
    assert.equal(formatProblem(fine[format], format), undefined, format)
    assert.equal(formatProblem('', format), undefined, format)
    assert.ok(formatProblem(wrong[format], format), format)
  }
})

test('search finds every typed word in any order, and a size however it is written', () => {
  const text = 'Round Tablecloth 60 × 90 Sage Green'
  assert.ok(matchesSearch(text, 'sage tablecloth 60x90'))
  assert.ok(matchesSearch(text, '60 X 90'))
  assert.ok(matchesSearch(text, ''))
  assert.ok(!matchesSearch(text, 'sage 60x108'))
})

test('greige cloth goes by its greige name, and its RFD boxes are no gaps', () => {
  const greige = makeRow('1', { greige: 'Greige 60' })
  assert.equal(rowNameOf(fabrics, greige), 'Greige 60 (greige)')
  assert.ok(!blankLabels(fabrics, greige).some((label) => /RFD|rate/i.test(label)))
})

test('the search and filters come back after a refresh, and a broken store starts afresh', () => {
  const kept = new Map<string, string>()
  const store = { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value) }
  saveViews({ sku: { ...NEW_VIEW, search: 'sage' } }, store)
  assert.deepEqual(readViews(store), { sku: { ...NEW_VIEW, search: 'sage' } })
  assert.deepEqual(readViews({ getItem: () => 'not json' }), {})
})

test('with the card put away, the list keeps its search and no card is open', () => {
  const put = withCardsPutAway({ sku: { ...NEW_VIEW, search: 'sage', openId: 'A' }, recipe: { ...NEW_VIEW, openId: null } })
  assert.deepEqual(put, { sku: { ...NEW_VIEW, search: 'sage', openId: undefined }, recipe: { ...NEW_VIEW, openId: undefined } })
})

test('a landline can be called, but WhatsApp goes to the first mobile', () => {
  const both = (typed: string) => [numberToCall(typed), mobileIn(typed)]
  assert.deepEqual(both('0141-4000000, 90000 00000'), ['1414000000', '9000000000'])
  assert.deepEqual(both('+91 90000-00000'), ['9000000000', '9000000000'])
  assert.deepEqual(both('0141'), [undefined, undefined])
})

/* One row each tick must pick out, and one it must leave alone. */
const TICKS: [masterId: string, tickId: string, rowsOf: Record<string, MasterRow[]>, picked: string[]][] = [
  ['sku', 'sameAsin', { sku: [makeSku('A', { asin: 'B0ABCD1234' }), makeSku('B', { asin: 'b0abcd1234' }), makeSku('C', { asin: 'B0ABCD9999' }), makeSku('D')] }, ['A', 'B']],
  ['sku', 'twoSpellings', { sku: [makeSku('A', { size: '18x18' }), makeSku('B', { size: '18x18' }), makeSku('C', { size: '18 X 18' })] }, ['C']],
  ['recipe', 'noSkus', { sku: [makeSku('A')], recipe: [makeRow('used', { ...product }), makeRow('unused', { ...product, size: '90 Round' })] }, ['unused']],
  ['greige-rfd', 'sameFabric', { 'greige-rfd': [makeRow('1', { rfd: 'Cambric 16x16' }), makeRow('2', { rfd: 'cambric 16 x 16' }), makeRow('3', { rfd: 'Voile' })] }, ['1', '2']],
  ['greige-rfd', 'noGreige', { 'greige-rfd': [makeRow('1', { rfd: 'Voile' }), makeRow('2', { rfd: 'Cambric', greige: 'Greige 60' }), makeRow('3', { greige: 'Greige 40' })] }, ['1']],
  ['vendors', 'noRates', { vendors: [makeRow('1', { name: 'Made-up Prints', type: 'Printer', rateList: '' }), makeRow('2', { name: 'Test Dyers', type: 'Printer', rateList: '12' })] }, ['1']],
]
for (const [masterId, tickId, rowsOf, picked] of TICKS) {
  test(`the ${masterId} tick ${tickId} picks out its own rows and leaves the others`, () => {
    const checked = withChecks(masterById(masterId)!, knownLists(rowsOf))
    assert.deepEqual(rowsPassingFilters(checked, rowsOf[masterId], { ...NO_FILTERS, ticks: [tickId] }).map((r) => r.id), picked)
  })
}

test('a fabric leads to the active SKUs and recipes that use it', () => {
  const cloth = makeRow('1', { rfd: 'Cambric 16x16' })
  const known = knownLists({ sku: [makeSku('A', { fabric: 'cambric 16 x 16' }), makeSku('B', { fabric: 'Voile' }), { ...makeSku('C', { fabric: 'Cambric 16x16' }), isActive: false }], recipe: [makeRow('r', { ...product, fabric: 'Cambric 16x16' })] })
  assert.deepEqual(linksFrom(fabrics, cloth, known).map((l) => [l.masterId, l.label]), [['sku', '1 SKU'], ['recipe', 'Its BOM']])
})

test('a copy of a recipe asks for its own size and consumption, and keeps the cloth', () => {
  const { values } = copyOfRow(recipe, makeRow('r', { ...product, fabric: 'Cambric', consumption: 1.2 }))
  assert.deepEqual([values.articleType, values.fabric, values.size, values.consumption], ['Tablecloth', 'Cambric', '', ''])
})

test('the panel shows what the table leaves out, such as an ASIN', () => {
  const more = factGroups(sku, makeSku('A', { asin: 'B0ABCD1234' })).find((group) => group.name === 'More')
  assert.ok(more?.facts.some((fact) => fact.text === 'B0ABCD1234'))
})

test('60" and 60 are one size: writing them alike keeps a SKU with its recipe, inactive SKUs follow, and an inactive one alone is no job', () => {
  const rows = [makeSku('A', { size: '60"' }), makeSku('B', { size: '60' }), makeSku('C', { size: '60' }), { ...makeSku('D', { size: '60 "' }), isActive: false }]
  const theRecipe = makeRow('r', { ...product, size: '60"', fabric: 'Cambric', consumption: 1 })
  const [group] = spellingGroups(rows)
  assert.deepEqual(group.spellings.map((s) => s.value), ['60', '60"'])
  assert.deepEqual(writtenAlike(rows, group, '60').put.map((r) => r.id), ['A', 'D'])
  assert.equal(jobs({ sku: rows.map((row) => ({ ...row, values: { ...row.values, size: '60' } })), recipe: [theRecipe] }).noSkus, undefined)
  assert.deepEqual(spellingGroups([rows[1], rows[3]]), [])
})

test('searching 16 finds the size, not a recipe that has 16 SKUs', () => {
  const rowsOf = { sku: Array.from({ length: 16 }, (_, i) => makeSku(`S${i}`, { size: '20x20' })), recipe: [makeRow('r', { ...product, size: '20x20' })] }
  assert.ok(!searchTextOf(withChecks(recipe, knownLists(rowsOf)), rowsOf.recipe[0]).includes('16'))
})
