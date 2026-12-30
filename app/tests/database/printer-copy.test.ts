/* The SKU master's Printer, filled from the copy of the printer allocation (Ravi, 24 Dec). Every design and printer here is made up. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { FetchLike } from '../../database/masters/liveData.ts'
import { loadLiveRows } from '../../database/masters/liveData.ts'
import { openedCopy } from '../../database/masters/masterCache.ts'

const config = { url: 'https://db.example.test', key: 'made-up' }
const answer = (body: unknown, ok = true) => ({ ok, status: ok ? 200 : 404, json: async () => body })
const allocations = [
  { brand: 'RBP', colour: 'Test Blue', printer: 'Printer One' },
  { brand: 'CPC', colour: 'Test Blue', printer: 'Printer Two' },
]

/* the printer each SKU opens with, when the printer copy answers `copy` */
async function printersShown(skus: { brand: string; color: string }[], copy: () => ReturnType<FetchLike>): Promise<unknown[]> {
  const server: FetchLike = async (url) => (url.startsWith('/private-data/') ? copy() : answer(skus.map((sku, i) => ({ id: i + 1, sku: `T${i}`, ...sku }))))
  return (await loadLiveRows('sku', config, server, 0))!.rows.map((row) => row.values.printer)
}
const allocated = async () => answer({ copiedAt: '', allocations })

test('a SKU gets the printer its brand and colour is allocated to', async () => {
  assert.deepEqual(await printersShown([{ brand: 'Ridhi', color: 'Test Blue' }, { brand: 'CPC', color: 'Test Blue' }], allocated), ['Printer One', 'Printer Two'])
})

test('capitals and spaces do not lose the printer', async () => {
  assert.deepEqual(await printersShown([{ brand: 'RIDHI', color: ' test  BLUE ' }], allocated), ['Printer One'])
})

test('no printer is guessed for a design without one, another brand or no brand', async () => {
  const skus = [{ brand: 'Ridhi', color: 'Test Blue Vine' }, { brand: 'WC', color: 'Test Blue' }, { brand: '', color: 'Test Blue' }, { brand: 'Ridhi', color: '' }]
  assert.deepEqual(await printersShown(skus, allocated), ['', '', '', ''])
})

test('without the copy the SKUs still open, with no printer', async (t) => {
  const warned = t.mock.method(console, 'warn', () => {})
  const sku = [{ brand: 'CPC', color: 'Test Blue' }]
  assert.deepEqual(await printersShown(sku, async () => { throw new TypeError('no answer') }), [''])
  assert.deepEqual(await printersShown(sku, async () => answer({ allocations }, false)), [''])
  assert.deepEqual(await printersShown(sku, async () => answer({})), [''])
  assert.equal(warned.mock.callCount(), 3)
})

test('SKUs kept from before the printers ask for a reload, recipes do not', () => {
  const kept = { rows: [], loadedAt: '', shape: 3 }
  assert.equal(openedCopy('sku', kept).status.isOlderCopy, true)
  assert.equal(openedCopy('recipe', kept).status.isOlderCopy, false)
  assert.equal(openedCopy('recipe', { ...kept, shape: 2 }).status.isOlderCopy, true)
})

test('an unfinished line in the copy gives no SKU a printer and stops nothing', async () => {
  const copy = async () => answer({ allocations: [null, { colour: 'Test Blue', printer: 'P' }, { brand: 'WC', printer: 'P' }, ...allocations, { brand: 'CPC', colour: 'Test Blue', printer: '' }] })
  assert.deepEqual(await printersShown([{ brand: '', color: 'Test Blue' }, { brand: 'WC', color: '' }, { brand: 'CPC', color: 'Test Blue' }], copy), ['', '', 'Printer Two'])
})
