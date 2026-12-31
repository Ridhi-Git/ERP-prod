/* Rules that read a master's rows (Ravi, 21 Dec): one row per SKU, how columns sort, the 3-month bucket review. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { matchesSearch, numberProblem, plainFigure, rowWithSameCode, compareCells, compareCellsFor, searchTextOf, searchWords, addMonths, indiaToday } from '../../../frontend/modules/masters/shared/masterRules.ts'
import { isBucketReviewDue } from '../../../frontend/modules/masters/sku/skuMaster.ts'
import { masterById } from '../../../frontend/modules/masters/masterList.ts'

const makeSku = (id: string, values: Record<string, string | number | boolean>, isActive = true) => ({ id, isActive, values })

test('a new SKU that matches another apart from capitals and spaces is a duplicate', () => {
  const rows = [makeSku('1', { sku: 'CPC-NPHB-007' })]
  assert.equal(rowWithSameCode(rows, makeSku('new', { sku: ' cpc-nphb-007 ' }), 'sku')?.id, '1')
})

test('an inactive SKU still blocks a second one with the same code', () => {
  const rows = [makeSku('1', { sku: 'CPC-1' }, false)]
  assert.equal(rowWithSameCode(rows, makeSku('new', { sku: 'CPC-1' }), 'sku')?.id, '1')
})

test('editing a SKU does not count the SKU itself as a duplicate', () => {
  const row = makeSku('1', { sku: 'CPC-1' })
  assert.equal(rowWithSameCode([row], row, 'sku'), undefined)
})

test('a blank SKU is never called a duplicate', () => {
  assert.equal(rowWithSameCode([makeSku('1', { sku: '' })], makeSku('new', { sku: '  ' }), 'sku'), undefined)
})

test('sorting: blanks last, numbers by size, SKU-2 before SKU-10, yes before no', () => {
  assert.deepEqual(['SKU-10', '', 'SKU-2', undefined, 'sku-1'].sort(compareCells), ['sku-1', 'SKU-2', 'SKU-10', '', undefined])
  assert.deepEqual([9, 100, 20].sort(compareCells), [9, 20, 100])
  assert.deepEqual([false, true, undefined, true].sort(compareCells), [true, true, false, undefined])
  assert.deepEqual(['2026-12-01', '2026-01-15'].sort(compareCells), ['2026-01-15', '2026-12-01'])
  assert.deepEqual(['0.7 (unit not set)', '0.35 (unit not set)'].sort(compareCells), ['0.35 (unit not set)', '0.7 (unit not set)'])
  assert.deepEqual(['72x140', '72x90', '8x8'].sort(compareCells), ['8x8', '72x90', '72x140'])
})

test('sorted Z to A, blanks still come last (the table flips the comparison itself)', () => {
  const zToA = (a: string | number, b: string | number) => -compareCellsFor('descending', a, b)
  assert.deepEqual(['b', '', 'c', 'a'].sort(zToA), ['c', 'b', 'a', ''])
  assert.deepEqual([0.25, '', 0.5, '0.3'].sort(zToA), [0.5, '0.3', 0.25, ''])
  assert.deepEqual([0.5, '', 0.25].sort((a, b) => compareCellsFor('ascending', a, b)), [0.25, 0.5, ''])
})

test('search reads the words on screen, accessories included, and never the hidden true and false', () => {
  const row = { ...makeSku('1', { sku: 'A1', printed: true, readyProduct: false }, false), accessories: [{ id: 'z', kind: 'Zip', type: 'Nylon', colour: '', size: '20 in', use: '1', unit: 'pcs' }] }
  const text = searchTextOf(masterById('sku')!, row)
  for (const word of ['a1', 'printed', 'nylon', '20 in', 'inactive']) assert.ok(text.includes(word), word)
  assert.ok(searchTextOf(masterById('sku')!, makeSku('2', { consumption: 0.95 })).includes(searchWords('0.95 m')))
  assert.ok(text.includes(searchWords('Zip  Nylon, 20 in · 1 pc')))
  assert.ok(!text.includes('true') && !text.includes('false'))
})

test('three months on: same day, or the last day of a shorter month', () => {
  assert.equal(addMonths('2026-09-21', 3), '2026-12-21')
  assert.equal(addMonths('2026-11-30', 3), '2027-02-28')
  assert.equal(addMonths('2027-11-30', 3), '2028-02-29')
  assert.equal(addMonths('2026-10-31', 3), '2027-01-31')
})

test('the bucket review is due on the day three months pass, not the day before', () => {
  const sku = makeSku('1', { bucket: 'Topseller', bucketSince: '2026-09-21' })
  assert.equal(isBucketReviewDue(sku, '2026-12-20'), false)
  assert.equal(isBucketReviewDue(sku, '2026-12-21'), true)
})

test('a SKU with no bucket, no bucket date, or a broken one, is never due', () => {
  assert.equal(isBucketReviewDue(makeSku('0', { bucket: '', bucketSince: '2026-01-01' }), '2030-01-01'), false)
  assert.equal(isBucketReviewDue(makeSku('1', { bucket: 'Topseller' }), '2030-01-01'), false)
  assert.equal(isBucketReviewDue(makeSku('2', { bucket: 'Topseller', bucketSince: '21/09/2026' }), '2030-01-01'), false)
})

test("India's date runs 5 hours 30 minutes ahead of world time", () => {
  assert.equal(indiaToday(new Date('2026-12-21T18:29:00Z')), '2026-12-21')
  assert.equal(indiaToday(new Date('2026-12-21T18:30:00Z')), '2026-12-22')
})

test('only a properly grouped figure loses its commas; one that may be a decimal is refused', () => {
  assert.deepEqual(['1,50,000', ' 12,000.5 ', '1,000,000', '900', ''].map(plainFigure), ['150000', '12000.5', '1000000', '900', ''])
  for (const typed of ['1,5', '12,50', '0,500', '10,12', ',500']) {
    assert.equal(plainFigure(typed), typed)
    assert.match(numberProblem(typed, 'Rate', {})!, /must be a number/, typed)
  }
  assert.equal(numberProblem('50,000', 'Rate', { mustBeAboveZero: true, mustBeWhole: true }), undefined)
})

test('capacities sort by their whole figure, 900 before 1,200 before 1,25,000; a list goes by its first figure', () => {
  const inOrder = ['25 tables', '900 tables', '1,200 tables', '10,000 tables', '1,25,000 tables']
  assert.deepEqual([...inOrder].reverse().sort(compareCells), inOrder)
  assert.deepEqual(['10,12 in', '11 in'].sort(compareCells), ['10,12 in', '11 in'])
})

test('a size is found with or without inch marks, whichever way the list has it', () => {
  const ways = ['60"x90"', '60” × 90”', '60x90', '60 x 90', '60 " X 90 "']
  for (const inList of ways) for (const typed of ways) assert.ok(matchesSearch(`Tablecloth ${inList} Sage`, typed), `${typed} in ${inList}`)
  assert.equal(matchesSearch('Tablecloth 60"x90"', '60x108'), false)
})
