import { test } from 'node:test'
import assert from 'node:assert/strict'
import { isSkuAction, problemOf, rowsMatching, sheetOfFile, sheetOfPair, tableAsCsv } from '../../../frontend/modules/masters/sku/actions/skuActions.ts'
import { SKU_MASTER } from '../../../frontend/modules/masters/sku/skuMaster.ts'
import { skuInErp } from '../../../frontend/modules/masters/sku/erp-sheet/skuInErp.ts'
import { erpHost } from '../../../database/erpHost.ts'
import { fakeErpHost } from '../../../database/fakeErpHost.ts'

const actionsOf = (menus = SKU_MASTER.menus) => (menus ?? []).flatMap((menu) => menu.actions.map((action) => action.does)).filter(isSkuAction)

test('the SKU page offers every old action, inside the ERP too', () => {
  const all = ['changeSku', 'fromBom', 'consumption', 'fabricPrinting', 'customSkus', 'asin', 'pictures']
  assert.deepEqual(actionsOf(), all)
  assert.deepEqual(actionsOf(skuInErp(SKU_MASTER).menus), all)
  assert.equal(isSkuAction('bulkEdit'), false)
})

test('one change typed is the same sheet as a file of one', async () => {
  const typed = sheetOfPair(' RPC1-1818 ', 'RPC1-2020')
  assert.deepEqual(typed, [['Old SKU', 'New SKU'], ['RPC1-1818', 'RPC1-2020']])
  const file = new File(['Old SKU,New SKU\r\nRPC1-1818,RPC1-2020\r\n'], 'rename.csv')
  assert.deepEqual((await sheetOfFile(file)).filter((row) => row.some(Boolean)), typed)
})

test('search and download reach every row of an answer', () => {
  const table = { head: ['SKU', 'Size'], rows: [['A-1', '18x18'], ['B-1', '60x60']] }
  assert.deepEqual(rowsMatching(table, ' 60X '), [['B-1', '60x60']])
  assert.equal(rowsMatching(table, '').length, 2)
  assert.equal(tableAsCsv(table).trim().split(/\r?\n/).length, 3)
})

test('a failure made by the ERP page keeps its words', () => {
  assert.equal(problemOf({ message: 'Nothing was changed.' }), 'Nothing was changed.')
  assert.match(problemOf(undefined), /no reason/)
})

test('a refusal from the ERP around the page keeps its words', async () => {
  const around = { ...fakeErpHost(), skuAction: () => Promise.reject({ message: 'The order book could not be read.' }) }
  const host = erpHost({ parent: { ridhiErpHost: around } })!
  await assert.rejects(host.skuAction!('changeSku', { skus: [] }), new Error('The order book could not be read.', { cause: undefined }))
})
