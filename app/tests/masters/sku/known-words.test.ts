/* The words Bulk edit offers in a column, and the slips it asks about (Ravi, 24 Dec). The words are made up after the master's own kinds. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { knownWordsOf } from '../../../frontend/modules/masters/sku/bulk-edit/knownWords.ts'

const times = (count: number, word: string) => Array.from({ length: count }, () => word)
const fabrics = [...times(40, 'Sheeting 72'), ...times(30, 'Sheeting 62'), ...times(50, 'Canvas'), ...times(9, 'CANVAS'), ...times(5, 'Duck'), 'Sheeitng 72', 'Giza', '', '  ']
const likely = (values: string[], typed: string) => knownWordsOf(values).doubtOf(typed)?.better

test('each word is offered once, in its usual spelling, the most used first; blanks and old slips are not', () => {
  assert.deepEqual(knownWordsOf(fabrics).inUse, ['Canvas', 'Sheeting 72', 'Sheeting 62', 'Duck', 'Giza'])
})

test('a letter missed, added, changed or swapped, or a lost space, leads to the word that was meant', () => {
  for (const slip of ['Shetting 72', 'Sheeting72', 'Sheeitng 72', 'Sheetinng 72', 'Sheting72']) assert.equal(likely(fabrics, slip), 'Sheeting 72', slip)
  for (const slip of ['Canvs', 'Canvsa']) assert.equal(likely(fabrics, slip), 'Canvas', slip)
})

test('a word in use is never asked about, and another way of writing it leads to the usual one', () => {
  const { doubtOf } = knownWordsOf(fabrics)
  assert.deepEqual(['Canvas', 'Sheeting 62', 'Giza'].map(doubtOf), [undefined, undefined, undefined])
  assert.deepEqual(doubtOf('CANVAS'), { say: 'Usually written “Canvas”.', better: 'Canvas' })
  assert.equal(likely(times(3, '18x18'), '18 X 18'), '18x18')
})

test('one figure is never a slip of another: Sheeting 73 is not Sheeting 72, nor 18x20 an 18x18', () => {
  assert.equal(likely(fabrics, 'Sheeting 73'), undefined)
  assert.equal(likely(times(20, '18x18'), '18x20'), undefined)
  assert.deepEqual(knownWordsOf([...times(50, '60 Round'), '66 Round']).inUse, ['60 Round', '66 Round'])
})

test('a figure keeps its decimals: 14x10.5 is flat, 14x10x5 is a box, and neither is the other', () => {
  const boxes = times(40, '14x10x5')
  assert.equal(knownWordsOf(boxes).doubtOf('14x10.5'), undefined)
  assert.equal(likely(times(40, '14x10.5'), '14x10x5'), undefined)
  assert.equal(likely(times(40, 'Poly 14x10.5'), 'Polly 14x10.5'), 'Poly 14x10.5')
})

test('a word few SKUs have may be the slip itself: it is named, but never put in place of what was typed', () => {
  const kinds = [...times(90, 'Rectangular Tablecloth'), ...times(9, 'Ractangle Tablecloth')]
  const doubt = knownWordsOf(kinds).doubtOf('Rectangle Tablecloth')
  assert.deepEqual(doubt, { say: 'Close to “Ractangle Tablecloth”, which few SKUs have. Check which is right.' })
  assert.equal(likely([...kinds, 'Ractangle Tablecloth'], 'Rectangle Tablecloth'), 'Ractangle Tablecloth')
})

test('the × of an old size and the x of the keyboard are the same: no question either way', () => {
  assert.equal(knownWordsOf(times(20, '72×72')).doubtOf('72x72'), undefined)
  assert.equal(knownWordsOf(times(20, '72x72')).doubtOf('72×72'), undefined)
  assert.equal(likely(times(20, '72×72'), '72 X 72'), '72×72')
})

test('a thousand long new names pasted at once are looked through while the person waits, not minutes', () => {
  const name = (i: number) => `Hand Block ${'abcdefghij'[i % 10]}${'klmnopqrst'[(i / 10) % 10 | 0]}${'uvwxyzabcd'[(i / 100) % 10 | 0]} Floral Tablecloth`
  const { doubtOf } = knownWordsOf(Array.from({ length: 400 }, (_, i) => name(i)))
  const started = performance.now()
  for (let i = 0; i < 1000; i++) doubtOf(`${name(i)} In A Very Long Title ${'x'.repeat(i % 40)}`)
  assert.ok(performance.now() - started < 1500)
})

test('different colours that share letters are not slips of each other', () => {
  const colours = [...times(20, 'Pink Stripe'), ...times(20, 'Navy Blue Stripe'), ...times(20, 'Red')]
  for (const colour of ['Mint Stripe', 'Sky Blue Stripe', 'Rad', 'Stripe']) assert.equal(likely(colours, colour), undefined, colour)
})

test('two long words with several letters apart are two words', () => {
  assert.equal(likely(times(20, 'Curtain'), 'Cushion'), undefined)
})

test('the closest word is meant, not the most used one', () => {
  assert.equal(likely([...times(90, 'Embroidery'), ...times(10, 'Embroidered')], 'Embroidred'), 'Embroidered')
})

test('a word no SKU has is asked about only where new words are few, and never in a column still empty', () => {
  assert.equal(knownWordsOf(fabrics).doubtOf('Linen'), undefined)
  const doubt = knownWordsOf(fabrics, { hasFewNewWords: true }).doubtOf('Linen')
  assert.match(doubt!.say, /No SKU has “Linen” here yet/)
  assert.equal(doubt!.better, undefined)
  assert.equal(knownWordsOf([], { hasFewNewWords: true }).doubtOf('Linen'), undefined)
})

test('a rare word stays on offer unless a word like it is used ten times more', () => {
  assert.deepEqual(knownWordsOf([...times(29, 'Ruffle Green'), ...times(3, 'Raffle Green')]).inUse.length, 2)
  assert.deepEqual(knownWordsOf([...times(30, 'Ruffle Green'), ...times(3, 'Raffle Green')]).inUse, ['Ruffle Green'])
  assert.deepEqual(knownWordsOf([...times(90, 'Ruffle Green'), ...times(4, 'Raffle Green')]).inUse.length, 2)
})

test('a short size that only lost its space is asked about: 16in is 16 in, 17in is not', () => {
  const lengths = [...times(98, '16 in'), ...times(197, '20 in')]
  assert.deepEqual([likely(lengths, '16in'), likely(lengths, '17in')], ['16 in', undefined])
})
