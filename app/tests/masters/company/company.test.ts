/* The Company details page (Ravi, 26 Dec): a shop added, renamed or deleted there is a column added, renamed or deleted on the SKU master and Bulk edit. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { COMPANY_ID, isOwnList, startingRows } from '../../../database/masters/ownLists.ts'
import { databaseOf } from '../../../database/masters/masterCache.ts'
import { isKeptHereOnly, SHARED_LIST_IDS } from '../../../database/masters/sharedCopy.ts'
import { shopCountText } from '../../../frontend/modules/masters/company/companyMaster.ts'
import { masterById, withOwnLists } from '../../../frontend/modules/masters/masterList.ts'
import { cardProblemsOf, newRowId, newRowOf, rowOfCard, rowToKeep } from '../../../frontend/modules/masters/shared/card/formRules.ts'
import { webAddressOf } from '../../../frontend/modules/masters/shared/card/boxFormats.ts'
import { changesOf, changesToTell } from '../../../frontend/modules/masters/shared/changes/rowChanges.ts'
import { fullTemplateAsCsv } from '../../../frontend/modules/masters/shared/excel/excelFile.ts'
import { columnChoices, textInColumn } from '../../../frontend/modules/masters/shared/list/columnChoice.ts'
import { copyOfRow } from '../../../frontend/modules/masters/shared/list/rowLinks.ts'
import { fieldFilterOptions, NO_FILTERS } from '../../../frontend/modules/masters/shared/list/masterFilters.ts'
import { blankRow } from '../../../frontend/modules/masters/shared/masterShape.ts'
import type { MasterRow } from '../../../frontend/modules/masters/shared/masterShape.ts'
import { bulkTables, rowsAfterBulkEdit } from '../../../frontend/modules/masters/sku/bulk-edit/bulkTables.ts'
import { SHOPS } from '../../../frontend/modules/masters/sku/shops/shops.ts'

const company = masterById(COMPANY_ID)!
const started = startingRows(COMPANY_ID)
const typedShop = (seller: string, platform: string, link = ''): MasterRow => ({ ...blankRow(company), id: newRowId(), values: { seller, platform, link } })
const withShop = (rows: MasterRow[], typed: MasterRow) => {
  const added = newRowOf(company, typed, rows)
  return [...rows.filter((row) => row.id !== added.id), added]
}
const changed = (rows: MasterRow[], id: string, change: Partial<MasterRow>) => rows.map((row) => (row.id === id ? { ...row, ...change } : row))
const deleted = (rows: MasterRow[], id: string) => changed(rows, id, { isActive: false })
const skuMaster = (shops: MasterRow[]) => withOwnLists(masterById('sku')!, { [COMPANY_ID]: shops })
const shopColumns = (shops: MasterRow[]) => skuMaster(shops).fields.filter((field) => field.key.startsWith('shop-')).map((field) => field.label)
const sheetHeadings = (shops: MasterRow[], sheet = 0) => bulkTables(skuMaster(shops), [])[sheet].columns.map((column) => column.label)
const makeSku = (values: MasterRow['values']): MasterRow => ({ id: 's1', isActive: true, accessories: [], values: { sku: 'A-1', ...values } })
const problemsOf = (row: MasterRow, rows: MasterRow[]) => cardProblemsOf(company, { row, pictureLink: '', unreadDates: [] }, rows)

test('the page starts with the shops the SKU master had, under the same keys, so no answer is lost', () => {
  assert.deepEqual(started.map((row) => row.id), SHOPS.map((shop) => shop.key))
  assert.deepEqual(shopColumns(started), SHOPS.map((shop) => shop.label))
})

test('a new shop is a column of the SKU master, both Bulk edit sheets and the Excel template; Custom stays last', () => {
  const shops = withShop(started, typedShop('New Block Prints', 'Etsy'))
  assert.deepEqual(shopColumns(shops).slice(-2), ['Etsy New Block Prints', 'Custom'])
  for (const sheet of [0, 1]) assert.ok(sheetHeadings(shops, sheet).includes('Etsy New Block Prints'))
  assert.match(fullTemplateAsCsv(skuMaster(shops)), /"Etsy New Block Prints"/)
})

test('a deleted shop leaves the SKU master and Bulk edit, and a save there leaves its answer alone', () => {
  const shops = deleted(started, 'shop-etsy-linen-shop')
  assert.ok(!shopColumns(shops).includes('Etsy Linen Shop'))
  for (const sheet of [0, 1]) assert.ok(!sheetHeadings(shops, sheet).includes('Etsy Linen Shop'))
  const row = makeSku({ 'shop-etsy-linen-shop': 'Yes' })
  const [saved] = rowsAfterBulkEdit(skuMaster(shops), [row], { changes: [{ code: 'A-1', key: 'size', label: 'Size', before: '', after: '18x18' }], added: [] })
  assert.deepEqual([saved.values.size, saved.values['shop-etsy-linen-shop']], ['18x18', 'Yes'])
  assert.equal(textInColumn(skuMaster(shops), 'presence', saved), '')
})

test('the same shop added again brings its old answers back, however its name is spaced or written', () => {
  const gone = changed(started, 'shop-etsy-linen-shop', { isActive: false, values: { seller: 'Linen Shop', platform: 'Etsy', link: 'www.example.com' } })
  const typed = typedShop(' linen  shop', 'etsy')
  assert.deepEqual(problemsOf(typed, gone), {})
  const back = newRowOf(company, typed, gone)
  assert.deepEqual([back.id, back.isActive, back.values.link], ['shop-etsy-linen-shop', true, 'www.example.com'])
  assert.equal(textInColumn(skuMaster(withShop(gone, typed)), 'presence', makeSku({ 'shop-etsy-linen-shop': 'Yes' })), 'Etsy')
})

test('a renamed shop keeps its answers under the new heading, and a shop then added under the old name starts blank', () => {
  const renamed = changed(started, 'shop-etsy-linen-shop', { values: { seller: 'Linen House', platform: 'Etsy', link: '' } })
  const field = skuMaster(renamed).fields.find((f) => f.key === 'shop-etsy-linen-shop')!
  assert.equal(field.label, 'Etsy Linen House')
  assert.equal(newRowOf(company, typedShop('Linen Shop', 'Etsy'), renamed).id, 'shop-etsy-linen-shop-2')
})

test('a new shop never takes a key that old SKUs still hold answers under', () => {
  assert.equal(newRowOf(company, typedShop('Ridhi', 'Custom'), started).id, 'shop-ridhi-custom-2')
})

test('a shop that is there already is refused, and so is one without a name or a platform', () => {
  assert.match(Object.values(problemsOf(typedShop('linen shop', 'Etsy'), started)).join(), /Etsy Linen Shop is already in the list/)
  assert.deepEqual(Object.keys(problemsOf(typedShop('', ''), started)).sort(), ['platform', 'seller'])
  assert.match(problemsOf(typedShop('X', 'Others…'), started).platform!, /Type the platform/)
})

test('a shop on a new platform is offered under Platforms on the SKU master', () => {
  const master = skuMaster(withShop(started, typedShop('Ridhi', 'Myntra')))
  const row = makeSku({ 'shop-ridhi-myntra': 'Yes' })
  assert.equal(textInColumn(master, 'presence', row), 'Myntra')
  assert.ok(fieldFilterOptions(master, [row], NO_FILTERS, 'presence').some((option) => option.label === 'Myntra'))
})

test('Custom cannot be deleted or renamed, as custom codes need it; its answers and every other shop can', () => {
  const custom = started.find((row) => row.id === 'shop-custom')!
  assert.match(company.deleting!.whyNot!(custom)!, /cannot be deleted/)
  assert.ok(company.fixedBoxOf!(custom, 'seller') && company.fixedBoxOf!(custom, 'platform'))
  assert.deepEqual(started.filter((row) => company.deleting!.whyNot!(row)).length, 1)
})

test('the question before deleting a shop counts the SKUs in use that say Yes there', () => {
  const linen = started.find((row) => row.id === 'shop-etsy-linen-shop')!
  const says = (...skus: MasterRow[]) => company.deleting!.whatHappens(linen, { sku: skus })
  const yes = makeSku({ 'shop-etsy-linen-shop': 'Yes' })
  assert.match(says(yes, { ...yes, isActive: false }, makeSku({ 'shop-etsy-linen-shop': 'No' })), /^1 SKU says Yes/)
  assert.match(says(yes, yes), /^2 SKUs say Yes/)
  assert.match(says(), /^No SKU says Yes/)
  assert.match(company.deleting!.whatHappens(linen, {}), /cannot be counted/)
})

test('a copy of a SKU takes no shop answer along, not even one of a deleted shop', () => {
  const master = skuMaster(deleted(started, 'shop-etsy-linen-shop'))
  const copy = copyOfRow(master, makeSku({ colour: 'Blue', 'shop-etsy-linen-shop': 'Yes', 'shop-ridhi-amazon': 'Yes' }))
  assert.deepEqual([copy.values.colour, copy.values['shop-etsy-linen-shop'], copy.values['shop-ridhi-amazon']], ['Blue', undefined, ''])
})

test('My changes still names an answer given for a shop that was deleted since', () => {
  const row = makeSku({ 'shop-etsy-linen-shop': 'Yes' })
  const [change] = changesOf(skuMaster(deleted(started, 'shop-etsy-linen-shop')), { rows: [row], before: { s1: makeSku({}) } })
  assert.deepEqual(change.boxes.map((box) => [box.label, box.after]), [['A deleted shop', 'Yes']])
})

test('the shops are counted by platform, without Custom and the deleted ones', () => {
  assert.equal(shopCountText(started), '10 shops: Amazon 3, Shopify 2, Etsy 5')
  assert.equal(shopCountText(deleted(started, 'shop-cpc-shopify')), '9 shops: Amazon 3, Shopify 1, Etsy 5')
  assert.equal(shopCountText([]), 'No shops yet')
})

test('a shop link opens only a web page', () => {
  assert.equal(webAddressOf('www.etsy.com/shop/Name'), 'https://www.etsy.com/shop/Name')
  assert.equal(webAddressOf('https://example.com'), 'https://example.com')
  for (const words of ['javascript:alert(1)', 'data:text/html,x', 'not a link', 'shop', '']) assert.equal(webAddressOf(words), undefined, words)
  assert.match(problemsOf(typedShop('X', 'Etsy', 'my shop'), started).link!, /web address looks like/)
})

test('the site\'s own lists are never read from anywhere, never shared, and stay when a newer page comes', () => {
  for (const id of ['accessories', 'company', 'company-profile']) {
    assert.ok(isOwnList(id) && isKeptHereOnly(id, false) && !SHARED_LIST_IDS.includes(id), id)
    assert.equal(databaseOf(id, { pageStamp: '-9', isShared: true }), 'erp2-masters')
  }
  assert.equal(isKeptHereOnly('sku', false), false)
})

test('the table shows the column heading of each shop', () => {
  assert.ok(columnChoices(company).some((column) => column.label === 'Column in the SKU master'))
  assert.equal(textInColumn(company, 'heading', started[0]), 'Ridhi Amazon')
})

test('a platform on the page already is offered again and kept in that one spelling', () => {
  const shops = withShop(started, typedShop('Ridhi', 'Meesho'))
  const page = withOwnLists(company, { [COMPANY_ID]: shops })
  assert.deepEqual(page.fields.find((field) => field.key === 'platform')!.picks, ['Amazon', 'Shopify', 'Etsy', 'Meesho'])
  assert.equal(rowToKeep(page, typedShop('CPC', 'meesho')).values.platform, 'Meesho')
  assert.equal(shopCountText([...started, typedShop('Zed', 'etsy')]), '11 shops: Amazon 3, Shopify 2, Etsy 6')
})

test('saving a card leaves a box nobody touched in its old spelling', () => {
  const old = { ...started[0], values: { ...started[0].values, platform: 'AMAZON' } }
  const card = (values: MasterRow['values']) => ({ row: { ...old, values: { ...old.values, ...values } }, pictureLink: '', unreadDates: [] })
  assert.equal(rowOfCard(company, card({ link: 'example.com' }), old).values.platform, 'AMAZON')
  assert.equal(rowOfCard(company, card({ platform: 'etsy' }), old).values.platform, 'Etsy')
})

test('the site\'s own lists tell of no changes to undo, as the ERP never had them; every other list still does', () => {
  const before = { a: null }
  assert.deepEqual([changesToTell('company', before), changesToTell('accessories', before), changesToTell('sku', before)], [{}, {}, before])
})
