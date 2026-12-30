/* The Accessories page (Ravi, 26 Dec): its types and sizes are the drop-downs of the SKU master, the recipe and Bulk edit, each ending in "Others…". */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { formProblemsOf } from '../../../frontend/modules/masters/shared/card/formRules.ts'
import { ACCESSORIES_ID, ACCESSORY_ROWS, startingRows } from '../../../database/masters/ownLists.ts'
import { masterById, withOwnLists } from '../../../frontend/modules/masters/masterList.ts'
import { isWordMissing, OTHERS } from '../../../frontend/modules/masters/shared/accessories/othersWord.ts'
import { picksOfLine, wordsInList } from '../../../frontend/modules/masters/shared/accessories/pickLists.ts'
import { accessoryKindsOf, newAccessory } from '../../../frontend/modules/masters/shared/accessories/skuAccessories.ts'
import { cardProblemsOf, looksProblem } from '../../../frontend/modules/masters/shared/card/formRules.ts'
import { blankRow } from '../../../frontend/modules/masters/shared/masterShape.ts'
import type { MasterRow } from '../../../frontend/modules/masters/shared/masterShape.ts'
import { bulkTables, rowsAfterBulkEdit } from '../../../frontend/modules/masters/sku/bulk-edit/bulkTables.ts'

const started = startingRows(ACCESSORIES_ID)
const withWords = (id: string, words: MasterRow['values'], rows = started) => rows.map((row) => (row.id === id ? { ...row, values: { ...row.values, ...words } } : row))
const added = (name: string, types = '', sizes = ''): MasterRow => ({ id: `new-${name}`, isActive: true, values: { name, types, sizes, note: '' } })
const masterWith = (id: string, rows: MasterRow[]) => withOwnLists(masterById(id)!, { [ACCESSORIES_ID]: rows })
const picksIn = (rows: MasterRow[], key: string, id = 'sku') => masterWith(id, rows).fields.find((field) => field.key === key)!.picks
const columnIn = (rows: MasterRow[], key: string, sheet = 0) => bulkTables(masterWith('sku', rows), [])[sheet].columns.find((column) => column.key === key)!

test('types and sizes are read between commas, each once, and "Others" is no word of its own', () => {
  assert.deepEqual(wordsInList(' LD bag, PP,,ld  BAG ; Zip-lock\nOthers'), ['LD bag', 'PP', 'Zip-lock'])
  assert.deepEqual([wordsInList(''), wordsInList(undefined)], [[], []])
})

test('the polybag, box, label and tags are picked from their accessory, on the SKU master and the recipe', () => {
  const rows = withWords(ACCESSORY_ROWS.tag, { types: 'Price tag, Wash care' })
  assert.deepEqual([picksIn(rows, 'polybagType'), picksIn(rows, 'tag1'), picksIn(rows, 'tag3')],
    [['LD bag', 'PP'], ['Price tag', 'Wash care'], ['Price tag', 'Wash care']])
  assert.deepEqual(picksIn(rows, 'polybagSize', 'recipe'), picksIn(rows, 'polybagSize'))
  assert.ok(picksIn(rows, 'boxSize')!.includes('14x10x5'))
})

test('a type added on the page is in the drop-down of both Bulk edit sheets, with Others… last', () => {
  const rows = withWords(ACCESSORY_ROWS.polybag, { types: 'LD bag, PP, Zip-lock' })
  for (const sheet of [0, 1]) assert.deepEqual(columnIn(rows, 'polybagType', sheet).choices, ['LD bag', 'PP', 'Zip-lock', OTHERS])
  assert.ok(columnIn(rows, 'zipLength').choices!.includes('20 in'))
})

test('with no words on the page the card box is typed in, and every accessory column of the sheet still has its drop-down with Others…', () => {
  for (const key of ['buttonSize', 'tag1', 'tag2', 'tag3']) assert.deepEqual(columnIn(started, key).choices, [OTHERS], key)
  for (const key of ['zipThere', 'hookThere', 'fillerThere', 'laceThere', 'buttonThere']) assert.deepEqual(columnIn(started, key).choices, ['Yes', 'No'], key)
  assert.deepEqual(['fabric2', 'fabric3', 'others'].map((key) => columnIn(started, key).choices), [undefined, undefined, undefined])
  assert.equal(picksIn(started.map((row) => ({ ...row, isActive: false })), 'polybagType'), undefined)
})

test('a word of your own is taken; "Others…" left standing is refused on the card, on an accessory line and on the sheet', () => {
  const sku = masterWith('sku', started)
  const polybag = sku.fields.find((field) => field.key === 'polybagType')!
  assert.equal(looksProblem(polybag, 'Jute bag'), undefined)
  assert.match(looksProblem(polybag, OTHERS)!, /Type the polybag type/)
  const row = { ...blankRow(sku), id: '1', accessories: [newAccessory('z', { kind: 'Zip', size: OTHERS })] }
  assert.match(Object.values(cardProblemsOf(sku, { row, pictureLink: '', unreadDates: [] }, [])).join(), /Type the zip size/)
  const { check } = columnIn(started, 'polybagType')
  assert.equal(check!('Jute bag'), undefined)
  for (const words of ['Others…', 'others', 'Other...', ' OTHERS ']) assert.ok(check!(words), words)
})

test('only the word Others by itself stands for a word still to be typed', () => {
  assert.deepEqual(['Other lace', 'Others 2', 'Mother', ''].map(isWordMissing), [false, false, false, false])
})

test('a word typed on the sheet in other capitals is kept as the drop-down has it', () => {
  const row: MasterRow = { id: '1', isActive: true, accessories: [], values: { sku: 'A-1' } }
  const [saved] = rowsAfterBulkEdit(masterWith('sku', started), [row], { changes: [{ code: 'A-1', key: 'polybagType', label: 'Polybag type', before: '', after: 'ld bag' }], added: [] })
  assert.equal(saved.values.polybagType, 'LD bag')
})

test('a word of the page is never questioned on the sheet', () => {
  const doubtOf = columnIn(withWords(ACCESSORY_ROWS.polybag, { types: 'Poly bag, Polly bag' }), 'polybagType').words!.doubtOf
  assert.deepEqual([doubtOf('Poly bag'), doubtOf('Polly bag')], [undefined, undefined])
  /* even when many SKUs have it written another way */
  const skus = Array.from({ length: 40 }, (_, i): MasterRow => ({ id: String(i), isActive: true, accessories: [], values: { sku: `A-${i}`, polybagType: 'Poly baag' } }))
  const words = bulkTables(masterWith('sku', withWords(ACCESSORY_ROWS.polybag, { types: 'Poly bag' })), skus)[0].columns.find((column) => column.key === 'polybagType')!.words!
  assert.equal(words.doubtOf('Poly bag'), undefined)
})

test('an accessory with no box of its own is offered in Others and on the accessory lines, with its own words', () => {
  const rows = [...started, added('Ribbon', 'Satin', '1 in, 2 in')]
  assert.deepEqual(picksIn(rows, 'others'), ['Lace', 'Button', 'Ribbon'])
  const recipe = masterWith('recipe', rows), sku = masterWith('sku', rows)
  assert.deepEqual(accessoryKindsOf(sku), ['Zip', 'Hook', 'Filler', 'Ruffle', 'Piping', 'Lace', 'Button', 'Ribbon'])
  assert.deepEqual(picksOfLine(recipe, 'Ribbon'), { types: ['Satin'], sizes: ['1 in', '2 in'] })
  assert.deepEqual(picksOfLine(sku, 'Piping'), { types: [], sizes: [] })
})

test('an accessory given another name still fills its boxes', () => {
  assert.deepEqual(picksIn(withWords(ACCESSORY_ROWS.polybag, { name: 'Poly packets' }), 'polybagType'), ['LD bag', 'PP'])
})

test('the same accessory twice is refused', () => {
  const page = masterById(ACCESSORIES_ID)!
  assert.match(Object.values(cardProblemsOf(page, { row: added('polybag'), pictureLink: '', unreadDates: [] }, started)).join(), /already in the list/)
})

test('an old line that says Other does not stop the card or the accessories sheet; the choice Others… left standing does', () => {
  const sku = masterWith('sku', [...started, added('Ribbon', 'Satin', '1 in')])
  const problems = (type: string) => cardProblemsOf(sku, { row: { ...blankRow(sku), id: '1', accessories: [newAccessory('f', { kind: 'Filler', type })] }, pictureLink: '', unreadDates: [] }, []).accessories
  assert.equal(problems('Other'), undefined)
  assert.match(problems(OTHERS)!, /Type the filler type/)
  const { check } = bulkTables(sku, [])[2].columns.find((column) => column.key === 'type')!
  assert.equal(check!('Other'), undefined)
  assert.ok(check!(OTHERS))
})

test('the accessories sheet offers the types and sizes of every accessory, each once, and never questions them', () => {
  const rows = withWords(ACCESSORY_ROWS.lace, { types: 'Cotton, Net', sizes: '20 in, 5 m' })
  const line: MasterRow = { id: '1', isActive: true, values: { sku: 'A-1' }, accessories: [newAccessory('l', { kind: 'Lace', type: 'Cottn' })] }
  const columns = bulkTables(masterWith('sku', rows), [line])[2].columns
  const [type, size] = ['type', 'size'].map((key) => columns.find((column) => column.key === key)!)
  assert.deepEqual(type.choices, ['Cotton', 'Net', OTHERS])
  assert.equal(size.choices!.filter((word) => word === '20 in').length, 1)
  assert.equal(size.choices!.at(-2), '5 m')
  assert.equal(type.words!.doubtOf('Cotton'), undefined)
})

test('a Piping put on the page fills the piping line and Fabric 3, once', () => {
  const sku = masterWith('sku', [...started, added('piping', 'Cord', '5 mm')])
  assert.deepEqual(picksOfLine(sku, 'Piping'), { types: ['Cord'], sizes: ['5 mm'] })
  assert.equal(accessoryKindsOf(sku).filter((kind) => kind.toLowerCase() === 'piping').length, 1)
  assert.deepEqual(columnIn([...started, added('piping', 'Cord')], 'fabric3').choices, ['Cord', OTHERS])
})

/* ==== THE COLUMNS OF BULK EDIT FOLLOW THE PAGE (Ravi, 26 Dec) ==== */

const headingsWith = (rows: MasterRow[]) => bulkTables(masterWith('sku', rows), [])[0].columns.map((column) => column.label)
const deleted = (id: string, rows = started) => rows.map((row) => (row.id === id ? { ...row, isActive: false } : row))
const skuWith = (lines: Parameters<typeof newAccessory>[1][], values: MasterRow['values'] = {}): MasterRow => ({ id: '1', isActive: true, accessories: lines.map((line, i) => newAccessory(`l${i}`, line)), values: { sku: 'A-1', ...values } })
const savedWith = (rows: MasterRow[], row: MasterRow, cells: Record<string, string>) =>
  rowsAfterBulkEdit(masterWith('sku', rows), [row], { changes: Object.entries(cells).map(([key, after]) => ({ code: 'A-1', key, label: key, before: '', after })), added: [] })[0]

test('an accessory added on the page gets its Yes or No, size, quantity and unit columns before Label, and what is typed there is kept', () => {
  const rows = [...started, added('Ribbon', 'Satin', '1 in')], headings = headingsWith(rows)
  assert.deepEqual(headings.slice(headings.indexOf('Button quantity') + 1, headings.indexOf('Label')), ['Ribbon', 'Ribbon size', 'Ribbon quantity', 'Ribbon unit'])
  assert.deepEqual(columnIn(rows, 'new-Ribbon-there').choices, ['Yes', 'No'])
  assert.deepEqual(columnIn(rows, 'new-Ribbon-unit').needsOneOf, ['new-Ribbon-there', 'new-Ribbon-size', 'new-Ribbon-use'])
  const saved = savedWith(rows, skuWith([]), { 'new-Ribbon-there': 'Yes', 'new-Ribbon-use': '2', 'new-Ribbon-unit': 'm' })
  assert.deepEqual(saved.accessories!.map(({ kind, type, size, use, unit }) => [kind, type, size, use, unit]), [['Ribbon', '', '', '2', 'm']])
  assert.equal(bulkTables(masterWith('sku', rows), [saved])[0].rows[0].cells['new-Ribbon-there'], 'Yes')
})

test('a deleted accessory loses its columns, and a SKU that has it keeps it, also when another box is changed', () => {
  const rows = deleted(ACCESSORY_ROWS.zip), sku = skuWith([{ kind: 'Zip', size: '20 in', use: '1', unit: 'pcs' }])
  assert.deepEqual(headingsWith(rows).filter((heading) => /zip/i.test(heading)), [])
  assert.equal(accessoryKindsOf(masterWith('sku', rows)).includes('Zip'), false)
  assert.deepEqual(savedWith(rows, sku, { laceThere: 'Yes' }).accessories!.map(({ kind, type, size }) => [kind, type, size]), [['Zip', '', '20 in'], ['Lace', '', '']])
  assert.equal(bulkTables(masterWith('sku', rows), [sku])[2].rows[0].cells.kind, 'Zip')
})

test('deleting the polybag, box, label or tag takes their columns off the sheet, and the SKU keeps its words', () => {
  const gone = [ACCESSORY_ROWS.polybag, ACCESSORY_ROWS.box, ACCESSORY_ROWS.label, ACCESSORY_ROWS.tag].reduce((rows, id) => deleted(id, rows), started)
  assert.deepEqual(headingsWith(gone).filter((heading) => /^(polybag|box|label|tag)/i.test(heading)), [])
  assert.deepEqual(headingsWith(deleted(ACCESSORY_ROWS.box)).filter((heading) => /^(polybag|box|label)/i.test(heading)), ['Label', 'Label brand', 'Polybag type', 'Polybag size'])
  assert.equal(savedWith(gone, skuWith([], { polybagType: 'PP' }), { size: '18x18' }).values.polybagType, 'PP')
})

test('a renamed accessory gives its columns the new name, and they still hold what the SKUs say', () => {
  const rows = withWords(ACCESSORY_ROWS.zip, { name: 'Chain' }), sku = skuWith([{ kind: 'Zip', size: '20 in', use: '1', unit: 'pcs' }])
  assert.deepEqual(headingsWith(rows).filter((heading) => /^(zip|chain)/i.test(heading)), ['Chain', 'Chain size', 'Chain quantity'])
  assert.equal(bulkTables(masterWith('sku', rows), [sku])[0].rows[0].cells.zipLength, '20 in')
})

test('sizes put on the page for an accessory without a size column give it one', () => {
  assert.equal(headingsWith(started).includes('Hook size'), false)
  const rows = withWords(ACCESSORY_ROWS.hook, { sizes: '10 mm' })
  assert.deepEqual(columnIn(rows, `${ACCESSORY_ROWS.hook}-size`).choices, ['10 mm', OTHERS])
  assert.deepEqual(headingsWith(rows).filter((heading) => /^hook/i.test(heading)), ['Hook', 'Hook size', 'Hook quantity'])
})

test('no two headings of the sheet read the same, whatever an accessory is called', () => {
  const headings = headingsWith([...started, added('printing type')])
  assert.ok(headings.includes('printing type (accessory)'))
  assert.equal(new Set(headings.map((heading) => heading.toLowerCase())).size, headings.length)
})

test('every heading has room to be read in full beside its filter button', () => {
  for (const { label, width } of bulkTables(masterWith('sku', [...started, added('Drawstring cord')]), [])[0].columns) assert.ok(width! >= label.length * 7.5 + 26, `${label} ${width}`)
})

test('a zip added again under a row of its own gets the same three columns, which still fill from like SKUs', () => {
  const rows = [...started.filter((row) => row.id !== ACCESSORY_ROWS.zip), added('zip')], sku = skuWith([{ kind: 'Zip', size: '20 in', use: '1', unit: 'pcs' }])
  assert.deepEqual(headingsWith(rows).filter((heading) => /^zip/i.test(heading)), ['zip', 'zip size', 'zip quantity'])
  assert.equal(bulkTables(masterWith('sku', rows), [sku])[0].rows[0].cells.zipLength, '20 in')
})

test('an accessory written in other capitals is the same accessory', () => {
  const rows = withWords(ACCESSORY_ROWS.lace, { name: 'lace' }), sku = skuWith([{ kind: 'Lace', type: 'Net', use: '2', unit: 'm' }])
  assert.equal(bulkTables(masterWith('sku', rows), [sku])[0].rows[0].cells.laceUse, '2')
  assert.deepEqual(savedWith(rows, sku, { laceUse: '3' }).accessories!.map(({ type, use }) => [type, use]), [['Net', '3']])
})

test('while SKUs keep a renamed zip as Zip, no other accessory can take that name', () => {
  const rows = withWords(ACCESSORY_ROWS.zip, { name: 'Metal zip' }), page = masterWith('accessories', rows)
  assert.match(formProblemsOf(page, { ...added('zip'), id: 'typed' }, rows).name, /keep Metal zip under this name/)
  assert.equal(formProblemsOf(page, { ...added('Cord'), id: 'typed' }, rows).name, undefined)
  assert.equal(page.firstBoxProblem!(added('zip'), deleted(ACCESSORY_ROWS.zip, rows)), undefined)
  for (const list of [rows, started]) assert.equal(formProblemsOf(page, list.find((row) => row.id === ACCESSORY_ROWS.zip)!, list).name, undefined)
})

test('a zip brought back while another accessory goes by Zip is refused, and that other one can still get new sizes', () => {
  const zipTwo = added('Zip', 'Nylon'), rows = [...deleted(ACCESSORY_ROWS.zip, withWords(ACCESSORY_ROWS.zip, { name: 'Metal zip' })), zipTwo], page = masterWith('accessories', rows)
  const metal = rows.find((row) => row.id === ACCESSORY_ROWS.zip)!
  assert.match(page.firstBoxProblem!(metal, rows)!, /called Zip now/)
  assert.equal(page.firstBoxProblem!(metal, rows.filter((row) => row !== zipTwo)), undefined)
  const both = rows.map((row) => ({ ...row, isActive: true }))
  assert.equal(formProblemsOf(page, { ...zipTwo, values: { ...zipTwo.values, sizes: '10 in' } }, both).name, undefined)
})

test('an accessory is not renamed to Ruffle or Piping, which are cloths; one put on the page under that name is fine', () => {
  const page = masterWith('accessories', started), lace = started.find((row) => row.id === ACCESSORY_ROWS.lace)!, piping = added('Piping')
  assert.match(formProblemsOf(page, { ...lace, values: { ...lace.values, name: 'piping' } }, started).name, /cloths/)
  assert.equal(formProblemsOf(page, piping, started).name, undefined)
  assert.equal(page.firstBoxProblem!(piping, [...started, piping]), undefined)
})

test('a new accessory called Tag has its own words, not those of the renamed one', () => {
  const rows = [...withWords(ACCESSORY_ROWS.tag, { name: 'Price tag', types: 'Swing' }), added('Tag', '', 'Metal')]
  assert.deepEqual(columnIn(rows, 'new-Tag-size').choices, ['Metal', OTHERS])
  const small = [...withWords(ACCESSORY_ROWS.tag, { name: 'Price tag', types: 'Swing' }), added('tag', '', 'Metal')]
  assert.deepEqual(columnIn(small, 'new-tag-size').choices, ['Metal', OTHERS])
})
