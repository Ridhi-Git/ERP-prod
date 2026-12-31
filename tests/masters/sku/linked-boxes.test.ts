/* Boxes that fill each other in Bulk edit (Ravi, 26 Dec), read from like SKUs. Made-up SKUs only. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { linkedWordsOf } from '../../../frontend/modules/masters/sku/bulk-edit/linkedBoxes.ts'
import type { SheetBoxes } from '../../../frontend/modules/masters/sku/sku-codes/freeSkus.ts'

const cover: SheetBoxes = { articleType: 'Cushion', subtype: 'Plain cover', size: '18x18', packOf: '2' }
const twice = (boxes: SheetBoxes): SheetBoxes[] => [{ ...cover, ...boxes }, { ...cover, ...boxes }]
/* what is offered; a box that like SKUs have nothing for comes back blank and is left out here */
const after = (skus: SheetBoxes[], typedKeys: string[], row: SheetBoxes = cover) =>
  Object.fromEntries(Object.entries(linkedWordsOf(skus)(row, typedKeys)).filter(([, words]) => words !== ''))

test('the sub category gives the category and who makes it; the design gives the printer', () => {
  const skus = twice({ maker: 'Unit 1', colour: 'Blue leaf', printer: 'Printer A' })
  assert.deepEqual(after(skus, ['subtype'], { subtype: 'plain  COVER' }), { articleType: 'Cushion' })
  assert.deepEqual(after(skus, ['articleType'], { articleType: 'Cushion', subtype: 'plain  COVER' }), { maker: 'Unit 1' })
  assert.deepEqual(after(skus, ['colour'], { colour: 'Blue leaf' }), { printer: 'Printer A' })
})

test('nothing is offered where like SKUs differ, where only one is alike, or where none is', () => {
  assert.deepEqual(after([...twice({ maker: 'Unit 1' }), { ...cover, maker: 'Unit 2' }], ['articleType']), {})
  assert.deepEqual(after([{ ...cover, maker: 'Unit 1' }], ['articleType']), {})
  assert.deepEqual(after(twice({ maker: 'Unit 1' }), ['subtype'], { articleType: 'Cushion', subtype: 'Tie cover' }), {})
})

test('a blank in one like SKU does not stop the others from telling, and one word in other capitals is one word, as most write it', () => {
  assert.deepEqual(after([...twice({ maker: 'Unit 1' }), { ...cover, maker: 'UNIT 1' }, cover], ['articleType']), { maker: 'Unit 1' })
})

test('a zip or filler is offered only when every like SKU has one, as a blank may mean none', () => {
  const skus = twice({ zipLength: '16 in', zipCount: '1', fillerUse: '450' })
  assert.deepEqual(after(skus, ['size']), { zipLength: '16 in', fillerUse: '450' })
  assert.deepEqual(after([...skus, cover], ['size']), {})
  assert.deepEqual(after(skus, ['zipLength'], { zipLength: '16 in' }), { zipCount: '1' })
})

test('consumption goes by the pack too, and that of Fabric 2 and 3 waits for its cloth, whichever is typed last', () => {
  const skus = twice({ consumption: '0.5', fabric2Use: '0.2', fabric3Use: '0.1' })
  assert.deepEqual(after(skus, ['packOf']), { consumption: '0.5' })
  assert.deepEqual(after(skus, ['size'], { articleType: 'Cushion', subtype: 'Plain cover', size: '18x18' }), {})
  assert.deepEqual(after(skus, ['fabric2'], { ...cover, fabric2: 'Cambric' }), { fabric2Use: '0.2' })
  assert.deepEqual(after(skus, ['size'], { ...cover, fabric3: 'Poplin' }), { consumption: '0.5', fabric3Use: '0.1' })
})

test('a polybag size or a box size is offered, never both, and not against what the row says', () => {
  const inPolybag = twice({ polybagSize: '12x10' }), inBox = twice({ box: 'Yes', boxSize: '14x5x5' })
  assert.deepEqual([after(inPolybag, ['packOf']), after(inBox, ['packOf'])], [{ polybagSize: '12x10' }, { boxSize: '14x5x5' }])
  assert.deepEqual(after([...inPolybag, ...inBox], ['packOf']), {})
  assert.deepEqual(after(inPolybag, ['packOf'], { ...cover, box: 'Yes' }), {})
  assert.deepEqual(after(inPolybag, ['packOf'], { ...cover, box: 'No' }), { polybagSize: '12x10' })
  const saidOtherwise: SheetBoxes[] = [{ box: 'No' }, { polybagType: 'PP' }, { polybagSize: '9x9' }]
  for (const said of saidOtherwise) assert.deepEqual(after(inBox, ['packOf'], { ...cover, ...said }), {})
})

test('Fabric 1 and Printing type are never offered, and a box nothing goes by offers nothing', () => {
  const skus = twice({ colour: 'Blue leaf', fabric: 'Sheeting 72', printingType: 'Running' })
  assert.deepEqual(after(skus, ['size', 'packOf', 'colour'], { ...cover, colour: 'Blue leaf' }), {})
  assert.deepEqual(after(twice({ maker: 'Unit 1' }), ['asin']), {})
})

test('a sub category of the same name under another category is another product', () => {
  const skus = twice({ zipLength: '16 in', consumption: '0.5', maker: 'Unit 1' })
  assert.deepEqual(after(skus, ['size', 'packOf'], { ...cover, articleType: 'Napkin' }), {})
  assert.deepEqual(after([...skus, ...twice({ articleType: 'Napkin' })], ['subtype'], { subtype: 'Plain cover' }), {})
})

test('a filler comes with its unit, and like SKUs that count it differently do not agree', () => {
  const inGrams = twice({ fillerUse: '450', fillerUnit: 'g' })
  assert.deepEqual(after(inGrams, ['size']), { fillerUse: '450' })
  assert.deepEqual(after(inGrams, ['fillerUse'], { ...cover, fillerUse: '450' }), { fillerUnit: 'g' })
  assert.deepEqual(after(inGrams, ['fillerUse', 'size'], { ...cover, fillerUse: '2' }), { fillerUse: '450' })
  assert.deepEqual(after([{ ...cover, fillerUse: '1', fillerUnit: 'kg' }, { ...cover, fillerUse: '1', fillerUnit: 'pcs' }], ['size']), {})
})

test('a like SKU packed the other way does not agree, also while its size is not filled in', () => {
  assert.deepEqual(after([...twice({ polybagSize: '9x9' }), { ...cover, box: 'Yes' }], ['packOf']), {})
  assert.deepEqual(after([...twice({ box: 'Yes', boxSize: '9x9x9' }), { ...cover, polybagType: 'PP' }], ['packOf']), {})
})

test('a box that goes with what was typed comes back blank when like SKUs have nothing for it, so an earlier fill does not stay', () => {
  const words = linkedWordsOf(twice({ zipLength: '16 in' }))({ ...cover, size: '24x24' }, ['size'])
  assert.deepEqual([words.zipLength, words.consumption, 'printer' in words], ['', '', false])
})

test('a filler figure is not put beside another unit', () => {
  const inGrams = twice({ fillerUse: '450', fillerUnit: 'g' })
  assert.deepEqual([after(inGrams, ['size'], { ...cover, fillerUnit: 'kg' }), after(inGrams, ['size'], { ...cover, fillerUnit: 'g' })], [{}, { fillerUse: '450' }])
})

test('Box typed after the size counts as much as before it', () => {
  const inBox = linkedWordsOf(twice({ box: 'Yes', boxSize: '14x5x5' })), inPolybag = linkedWordsOf(twice({ polybagSize: '10x8' }))
  assert.equal(inBox({ ...cover, box: 'No', boxSize: '14x5x5' }, ['box']).boxSize, '')
  assert.equal(inPolybag({ ...cover, box: 'Yes', polybagSize: '10x8' }, ['box']).polybagSize, '')
})
