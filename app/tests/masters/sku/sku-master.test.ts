/* The SKU master's filters, custom SKUs and shops (Ravi, 21 and 25 Dec). */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { masterById } from '../../../frontend/modules/masters/masterList.ts'
import { valuesInUse } from '../../../frontend/modules/masters/shared/masterShape.ts'
import { skuTypeOf } from '../../../frontend/modules/masters/sku/skuMaster.ts'
import { platformsListedOn, SHOPS } from '../../../frontend/modules/masters/sku/shops/shops.ts'
import { boxesForMany } from '../../../frontend/modules/masters/shared/list/manyRows.ts'
import { emptyTableText, fieldFilterOptions, isAnythingPicked, NO_FILTERS, NOT_FILLED, panelPicksMade, pickedOptions, rowsPassingFilters } from '../../../frontend/modules/masters/shared/list/masterFilters.ts'
import { newAccessory } from '../../../frontend/modules/masters/shared/accessories/skuAccessories.ts'

const sku = masterById('sku')!
const makeSku = (id: string, values: Record<string, string | boolean>) => ({ id, isActive: true, values })
const tick = (id: string) => sku.filterTicks!.flatMap((g) => g.ticks).find((t) => t.id === id)!
const keyOf = (seller: string, platform: string) => SHOPS.find((p) => p.seller === seller && p.platform === platform)!.key

const accessory = (kind: string, known = {}) => newAccessory(kind, { kind, ...known })
const rows = [
  { ...makeSku('1', { sku: 'CPC-1', asin: 'B0TEST0001', maker: 'Bagru', skuKind: 'Product',
    [keyOf('Ridhi', 'Amazon')]: 'Yes', [keyOf('Linen Shop', 'Etsy')]: 'Yes', [keyOf('CPC', 'Shopify')]: 'No' }), accessories: [accessory('Zip', { size: '20 in' })] },
  makeSku('2', { sku: 'CPC-2', asin: '', maker: 'Sanganer', skuKind: 'Fabric',
    [keyOf('Ridhi', 'Shopify')]: 'Yes' }),
  makeSku('3', { sku: 'CPC-3', asin: '  ', skuKind: 'Custom order' }),
]
const passing = (id: string) => rows.filter(tick(id).matches).map((r) => r.id)

test('the shops: each brand on Amazon and Shopify, Whimsicalflow without Shopify, then the Etsy shops and one Custom (Ravi, 25 Dec)', () => {
  assert.deepEqual(SHOPS.map((shop) => shop.label), ['Ridhi Amazon', 'Ridhi Shopify', 'CPC Amazon', 'CPC Shopify', 'Whimsicalflow Amazon',
    'Etsy Cotton Print Club', 'Etsy Floral Print Co', 'Etsy Fabric Craft India', 'Etsy Linen Shop', 'Etsy The Timeless Textiles', 'Custom'])
})

test('every shop is answered Yes or No, and no box asks for a SKU of the shop', () => {
  const fields = SHOPS.map(({ key }) => sku.fields.find((field) => field.key === key)!)
  for (const field of fields) assert.deepEqual([field.kind, field.choices], ['choice', ['Yes', 'No']], field.label)
  assert.deepEqual(sku.fields.filter((field) => / SKU$/.test(field.label)), [])
})

test('one shop can be answered for many SKUs at once', () => {
  const offered = boxesForMany(sku, rows).map((field) => field.key)
  assert.ok(SHOPS.every(({ key }) => offered.includes(key)))
  assert.ok(!offered.includes('asin'))
})

test('Listed on names each platform once, the five Etsy shops as one Etsy', () => {
  assert.deepEqual(platformsListedOn(rows[0], SHOPS), ['Amazon', 'Etsy'])
  assert.deepEqual(platformsListedOn(rows[2], SHOPS), [])
})

test('a shop that says No, or nothing, does not list the SKU', () => {
  assert.deepEqual(platformsListedOn(makeSku('no', { [keyOf('CPC', 'Shopify')]: 'No', [keyOf('Linen Shop', 'Etsy')]: '' }), SHOPS), [])
})

test('filter ticks: No ASIN counts blank and space-only ASINs', () => {
  assert.deepEqual(passing('noAsin'), ['2', '3'])
})

const onPlatform = (choice: string) => rowsPassingFilters(sku, rows, { ticks: [], fields: { presence: [choice] } }).map((r) => r.id)

test('a platform keeps the SKUs of the platform picked, or the ones listed nowhere', () => {
  assert.deepEqual(['Amazon', 'Shopify', 'Etsy', 'Custom', 'none'].map(onPlatform), [['1'], ['2'], ['1'], [], ['3']])
  assert.deepEqual(onPlatform('a platform we never had'), [])
})

test('the Amazon jobs are in the Import menu, the only menu', () => {
  assert.deepEqual(sku.menus!.map((m) => m.label), ['Import'])
  assert.deepEqual(sku.menus![0].actions.slice(-2).map((a) => a.label), ['ASIN from Amazon', 'Refresh pictures'])
})

test('filter ticks: each accessory, cutting, ready and missing details keep exactly their own SKUs', () => {
  const list = [
    ...['Zip', 'Ruffle', 'Piping', 'Filler'].map((kind) => ({ ...makeSku(kind, {}), accessories: [accessory(kind, { size: '20 in', use: '1' })] })),
    { ...makeSku('gap', {}), accessories: [accessory('Tag')] },
    makeSku('cutSize', { cutSize: '42x42 in' }), makeSku('cutYes', { cuttingRequired: true }), makeSku('ready', { readyProduct: true }), makeSku('plain', {}),
  ]
  const keeps = (id: string) => list.filter(tick(id).matches).map((r) => r.id)
  assert.deepEqual(['zip', 'ruffle', 'piping', 'filler', 'accessoryGaps', 'ready'].map(keeps), [['Zip'], ['Ruffle'], ['Piping'], ['Filler'], ['gap'], ['ready']])
  assert.deepEqual(keeps('cutting'), ['cutSize', 'cutYes'])
})

test('a SKU with only an ASIN counts as listed on Amazon, not as listed nowhere', () => {
  const row = makeSku('a', { sku: 'A', asin: 'B0TEST0002' })
  assert.deepEqual(platformsListedOn(row, SHOPS), ['Amazon'])
  assert.deepEqual(rowsPassingFilters(sku, [row], { ticks: [], fields: { presence: ['none'] } }), [])
})

/* codes with CUST as a part are made for one order; CUSTARD is only a colour */
const brandRows = [
  makeSku('cpcCustom', { sku: 'TC-CUST-000001-01', brand: 'CPC' }),
  makeSku('ridhiCustom', { sku: 'pc-cust-000001-02', brand: 'Ridhi' }),
  makeSku('byKind', { sku: 'CPC-9', brand: 'CPC', skuKind: 'Custom order' }),
  makeSku('plainCpc', { sku: 'CPC-CUSTARD-1', brand: 'CPC', skuKind: 'Product' }),
  makeSku('noCode', {}),
]
const kept = (filters: Partial<typeof NO_FILTERS>) => rowsPassingFilters(sku, brandRows, { ...NO_FILTERS, ...filters }).map((r) => r.id)

test('Brand offers its three brands, then Custom SKUs', () => {
  assert.deepEqual(fieldFilterOptions(sku, brandRows, NO_FILTERS, 'brand').map((o) => o.label), ['Ridhi', 'CPC', 'Whimsicalflow', 'Custom SKUs', 'Not filled in'])
})

test('Made by offers only the makers in use, then the blanks, no Custom SKUs', () => {
  assert.deepEqual(fieldFilterOptions(sku, rows, NO_FILTERS, 'maker').map((o) => o.value), ['Bagru', 'Sanganer', NOT_FILLED])
})

test('Not filled in keeps the rows with a blank box, together with a picked name', () => {
  const passing = (...maker: string[]) => rowsPassingFilters(sku, rows, { ...NO_FILTERS, fields: { maker } }).length
  assert.equal(passing(NOT_FILLED, 'Bagru', 'Sanganer'), rows.length)
  assert.ok(passing(NOT_FILLED) > 0 && passing(NOT_FILLED) < rows.length)
})

test('Brand counts a custom SKU once, under Custom SKUs, with a blank brand too; ticked under Filters, the brands count theirs', () => {
  const list = [...brandRows, makeSku('blankCustom', { sku: 'TC-CUST-000001-03' })]
  const counts = (ticks: string[]) => fieldFilterOptions(sku, list, { ticks, fields: {} }, 'brand').map((o) => `${o.label} ${o.count}`)
  assert.deepEqual(counts([]), ['Ridhi 0', 'CPC 1', 'Whimsicalflow 0', 'Custom SKUs 4', 'Not filled in 1'])
  assert.deepEqual(counts(['custom']), ['Ridhi 1', 'CPC 2', 'Whimsicalflow 0', 'Custom SKUs 4', 'Not filled in 1'])
  assert.deepEqual(rowsPassingFilters(sku, list, { ticks: [], fields: { brand: [NOT_FILLED] } }).map((row) => row.id), ['noCode'])
})

test('Custom SKUs under Brand keeps the custom SKUs of every brand', () => {
  assert.deepEqual(kept({ fields: { brand: ['custom'] } }), ['cpcCustom', 'ridhiCustom', 'byKind'])
})

test('Custom SKUs under Filters works together with a brand', () => {
  assert.deepEqual(kept({ ticks: ['custom'] }), ['cpcCustom', 'ridhiCustom', 'byKind'])
  assert.deepEqual(kept({ ticks: ['custom'], fields: { brand: ['CPC'] } }), ['cpcCustom', 'byKind'])
})

const usual = { filters: NO_FILTERS, showing: 'active' as const, search: '' }

test('the Filters button counts every tick inside it and Inactive, but not a list that stands on the bar', () => {
  assert.equal(panelPicksMade(sku, usual), 0)
  assert.equal(panelPicksMade(sku, { filters: { ticks: ['zip'], fields: { brand: ['CPC'], colour: ['Red', 'Blue'] } }, showing: 'inactive' }), 4)
})

test('Clear filters is offered as soon as any one thing is picked, and not before', () => {
  assert.equal(isAnythingPicked(usual), false)
  assert.equal(isAnythingPicked({ ...usual, filters: { ticks: [], fields: { brand: [] } } }), false)
  const oneThing = [{ search: 'x' }, { showing: 'all' as const }, { filters: { ticks: ['zip'], fields: {} } }, { filters: { ticks: [], fields: { brand: ['CPC'] } } }]
  assert.deepEqual(oneThing.map((pick) => isAnythingPicked({ ...usual, ...pick })), [true, true, true, true])
})

test('an empty table says when the rows that match are only inactive', () => {
  const list = [makeSku('a', { sku: 'IN-USE', asin: 'B0TEST0003' }), { ...makeSku('b', { sku: 'OLD-1' }), isActive: false }]
  const says = (picks: object) => emptyTableText(sku, list, { ...usual, ...picks })
  assert.match(says({ search: 'old-1' }), /are inactive/)
  assert.match(says({ search: 'nowhere' }), /Clear the search/)
  assert.match(says({ search: 'old-1', filters: { ticks: [], fields: { presence: ['Amazon'] } } }), /Clear the search/)
  assert.match(says({ showing: 'inactive', search: 'in-use' }), /Clear the search/)
  assert.match(says({ filters: { ticks: [], fields: { presence: ['Shopify', 'Etsy'] } } }), /once one of its shops says Yes/)
})

test('a brand leaves its custom SKUs to Custom SKUs, and a cleared one keeps every row (Ravi, 25 Dec)', () => {
  assert.deepEqual(kept({ fields: { brand: ['CPC'] } }), ['plainCpc'])
  assert.deepEqual(kept({ fields: { brand: ['CPC', 'custom'] } }), ['cpcCustom', 'ridhiCustom', 'byKind', 'plainCpc'])
  assert.equal(kept({ fields: { brand: [] } }).length, brandRows.length)
})

/* two categories in three colours, to see lists work together */
const napkins = [
  makeSku('redNapkin', { articleType: 'Napkin', subtype: 'Ruffle Napkin', colour: 'Red', packOf: '10', asin: 'B0TEST0009' }),
  makeSku('blueNapkin', { articleType: 'Napkin', subtype: 'Plain Napkin', colour: 'Blue', packOf: '2' }),
  makeSku('redCurtain', { articleType: 'Curtain', subtype: 'Door Curtain', colour: 'Red ' }),
  makeSku('greenCurtain', { articleType: 'Curtain', subtype: 'Door Curtain', colour: 'Green' }),
]
const pick = (fields: Record<string, string[]>) => ({ ticks: [], fields })
const keptOf = (fields: Record<string, string[]>) => rowsPassingFilters(sku, napkins, pick(fields)).map((r) => r.id)
const offered = (key: string, fields = {}) => fieldFilterOptions(sku, napkins, pick(fields), key).map((o) => `${o.label} ${o.count}`)

test('two ticks in one list keep the rows of either', () => {
  assert.deepEqual(keptOf({ colour: ['Red', 'Blue'] }), ['redNapkin', 'blueNapkin', 'redCurtain'])
  assert.deepEqual(keptOf({ presence: ['Amazon', 'none'] }), ['redNapkin', 'blueNapkin', 'redCurtain', 'greenCurtain'])
})

test('two lists narrow each other', () => {
  assert.deepEqual(keptOf({ colour: ['Red', 'Blue'], articleType: ['Napkin'] }), ['redNapkin', 'blueNapkin'])
})

test('a list offers only what the other picks leave, with its count, and its own ticks do not shrink it', () => {
  assert.deepEqual(offered('subtype', { articleType: ['Napkin'] }), ['Plain Napkin 1', 'Ruffle Napkin 1'])
  assert.deepEqual(offered('articleType', { articleType: ['Napkin'] }), ['Curtain 2', 'Napkin 2'])
  assert.deepEqual(offered('colour'), ['Blue 1', 'Green 1', 'Red 2'])
})

test('a ticked choice the other picks rule out stays in its list, so it can be unticked', () => {
  assert.deepEqual(offered('colour', { colour: ['Green'], articleType: ['Napkin'] }), ['Blue 1', 'Red 1', 'Green 0'])
})

test('Platform offers all its choices with counts, and a ticked one only once', () => {
  assert.deepEqual(offered('presence', { presence: ['none'] }), ['Amazon 1', 'Shopify 0', 'Etsy 0', 'Custom 0', 'Not listed yet 3'])
})

test('a closed list still names what is ticked in it', () => {
  assert.deepEqual(pickedOptions(sku, pick({ presence: ['none', 'Amazon'] }), 'presence').map((o) => o.label), ['Not listed yet', 'Amazon'])
  assert.deepEqual(pickedOptions(sku, pick({ colour: ['Red'] }), 'colour'), [{ value: 'Red', label: 'Red' }])
  assert.deepEqual(pickedOptions(sku, NO_FILTERS, 'colour'), [])
})

test('each list counts only the rows the other lists and the single ticks leave', () => {
  assert.deepEqual(offered('presence', { articleType: ['Curtain'] }), ['Amazon 0', 'Shopify 0', 'Etsy 0', 'Custom 0', 'Not listed yet 2'])
  const withoutAsin = fieldFilterOptions(sku, napkins, { ticks: ['noAsin'], fields: {} }, 'colour')
  assert.deepEqual(withoutAsin.map((o) => `${o.label} ${o.count}`), ['Blue 1', 'Green 1', 'Red 1'])
})

test('an empty table explains a platform only when that platform really has no SKU', () => {
  const listed = [makeSku('a', { colour: 'Red', asin: 'B0TEST0002' })]
  const says = (fields: Record<string, string[]>) => emptyTableText(sku, listed, { search: '', showing: 'active', filters: pick(fields) })
  assert.match(says({ presence: ['Custom'] }), /under Brand or Filters, Custom SKUs/)
  assert.match(says({ presence: ['none'] }), /Clear the search/)
  assert.match(says({ presence: ['Amazon'], colour: ['Blue'] }), /Clear the search/)
})

test('the filters Ravi asked for are all there', () => {
  assert.deepEqual(sku.filterFields!.map((f) => f.key), ['brand', 'bucket', 'printingType', 'maker'])
  assert.deepEqual(sku.panelFields!.map((f) => f.key), ['articleType', 'subtype', 'colour', 'fabric', 'trimFabric', 'size', 'packOf', 'printer', 'presence', 'polybagType', 'polybagSize', 'box', 'boxSize'])
})

test('a list of numbers goes by size, the blanks last', () => {
  assert.deepEqual(offered('packOf'), ['2 1', '10 1', 'Not filled in 2'])
})

test('every filter list names a real field or brings its own choices or values', () => {
  const lists = [...sku.filterFields!, ...sku.panelFields!]
  assert.deepEqual(lists.filter(({ key, valuesOf }) => !valuesOf && !sku.fields.some((f) => f.key === key) && !sku.extraChoices![key]), [])
  assert.equal(new Set(lists.map((l) => l.key)).size, lists.length)
})

test('the Made by list holds each maker once, in order, without blanks', () => {
  assert.deepEqual(valuesInUse([...rows, makeSku('4', { maker: 'Bagru' })], 'maker'), ['Bagru', 'Sanganer'])
})

test('no yes/no box is a table column of the SKU master, so it never shows a tick', () => {
  const inTable = sku.fields.filter((f) => !f.isFormOnly).map((f) => f.key)
  assert.equal(inTable.some((k) => k.startsWith('shop-')), false)
  assert.deepEqual(sku.fields.filter((f) => f.kind === 'yesno' && !f.isFormOnly), [])
})

test('Type names whichever of Printed, Export and Ready apply, or is blank', () => {
  assert.equal(skuTypeOf(makeSku('a', { printed: true, exportDesign: true })), 'Printed, Export')
  assert.equal(skuTypeOf(makeSku('b', { exportDesign: true })), 'Export')
  assert.equal(skuTypeOf(makeSku('d', { readyProduct: true })), 'Ready')
  assert.equal(skuTypeOf(makeSku('e', { printed: true, exportDesign: true, readyProduct: true })), 'Printed, Export, Ready')
  assert.equal(skuTypeOf(makeSku('f', { printed: false, readyProduct: false })), '')
  assert.equal(skuTypeOf(makeSku('c', {})), '')
})

test('the Cutting required filter goes by Printing type; the old box speaks only where that is blank (Ravi, 24 Dec)', () => {
  const rows = [
    makeSku('running', { printingType: 'Running' }), makeSku('cutPieces', { printingType: 'Cutting', cuttingRequired: true, cutSize: '42x42' }),
    makeSku('blankYes', { cuttingRequired: true }), makeSku('blankNo', {}),
  ]
  assert.deepEqual(rowsPassingFilters(sku, rows, { ...NO_FILTERS, ticks: ['cutting'] }).map((r) => r.id), ['running', 'blankYes'])
})

test('Custom says Yes: the SKU stands under Custom SKUs, in Brand and in Filters; No takes it out again, whatever its code (Ravi, 25 Dec)', () => {
  const rows = [makeSku('yes', { sku: 'CPC-1', brand: 'CPC', 'shop-custom': 'Yes' }), makeSku('no', { sku: 'TC-CUST-1-1', brand: 'CPC', 'shop-custom': 'No' }),
    makeSku('codeOnly', { sku: 'TC-CUST-1-2', brand: 'CPC', 'shop-custom': '' }), makeSku('plain', { sku: 'CPC-2', brand: 'CPC' })]
  const kept = (filters: { ticks: string[]; fields: Record<string, string[]> }) => rowsPassingFilters(sku, rows, filters).map((row) => row.id)
  assert.deepEqual([kept({ ticks: [], fields: { brand: ['custom'] } }), kept({ ticks: ['custom'], fields: { brand: ['CPC'] } })], [['yes', 'codeOnly'], ['yes', 'codeOnly']])
})
