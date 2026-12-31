/* Where a SKU is (Ravi, 23 Dec): platforms from the SKU's own row, and no made-up figures for the rest. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { NOT_CONNECTED, whereItIs } from '../../../frontend/modules/masters/sku/shops/skuPresence.ts'
import { platformsListedOn, SHOPS } from '../../../frontend/modules/masters/sku/shops/shops.ts'

const makeSku = (values: Record<string, string | boolean>) => ({ id: 'r', isActive: true, values })
const keyOf = (seller: string, platform: string) => SHOPS.find((p) => p.seller === seller && p.platform === platform)!.key
const valueOf = (row: ReturnType<typeof makeSku>, label: string) => whereItIs(row, SHOPS).find((line) => line.label === label)?.value

test('a SKU with no ASIN and no shop says so', () => {
  assert.deepEqual(platformsListedOn(makeSku({ sku: 'X-1' }), SHOPS), [])
  assert.equal(valueOf(makeSku({ sku: 'X-1' }), 'Listed on'), 'No ASIN, and no shop says Yes')
})

test('an ASIN alone counts as listed on Amazon', () => {
  assert.equal(valueOf(makeSku({ sku: 'X-1', asin: 'B0TEST0001' }), 'Listed on'), 'Amazon')
})

test('a SKU in any Etsy shop counts as listed on Etsy, beside its other platforms', () => {
  const row = makeSku({ sku: 'X-1', [keyOf('Floral Print Co', 'Etsy')]: 'Yes', [keyOf('CPC', 'Shopify')]: 'Yes' })
  assert.deepEqual([...platformsListedOn(row, SHOPS)].sort(), ['Etsy', 'Shopify'])
})

test('production, stock and sales class say they are not connected, and no line shows a figure', () => {
  for (const sku of ['CPC-NPHB-007', 'X-1', '']) {
    const lines = whereItIs(makeSku({ sku, asin: 'B0TEST0001' }), SHOPS)
    assert.deepEqual(lines.map((l) => l.label), ['Sales class', 'In production', 'FG store', 'Amazon FBA', 'Listed on'])
    assert.deepEqual(lines.slice(0, 4).map((l) => l.value), Array(4).fill(NOT_CONNECTED))
    assert.ok(lines.every((l) => !/\d/.test(l.value)), sku)
  }
})
