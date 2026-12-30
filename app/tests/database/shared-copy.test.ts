/* The copy behind the shareable link (Ravi, 24 Dec). Rows are made up. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { databaseOf, isBeforeSharedPage, openedCopy } from '../../database/masters/masterCache.ts'
import { keepRead, withChangesKept } from '../../frontend/modules/masters/shared/loading/keptChanges.ts'
import { KEPT_LIST_IDS, loadSharedRows, saveFromSharedPage, SHARED_LIST_IDS, isKeptHereOnly, sharedVendorRow } from '../../database/masters/sharedCopy.ts'

test('a shared vendor carries name, type and state, and no phone, email, address or tax number', () => {
  const kept = { name: 'Made-up Prints', type: 'Printer', state: 'Testland', usedAsPrinter: true }
  const hidden = { phone: '1', email: 'a@b.test', address: 'x', city: 'y', pincode: '2', contact: 'z', gstin: 'g', pan: 'p', tds: 't', note: 'n', work: 'w', rateList: 'r', capacity: 3 }
  assert.deepEqual(sharedVendorRow({ id: 'db-1', isActive: true, values: { ...kept, ...hidden } }), { id: 'db-1', isActive: true, values: kept })
})

test('a shared page made without vendors opens an empty Vendors list, and one with them shows them', async () => {
  const list = { copiedAt: '', rows: [{ id: 'db-1', isActive: true, values: {} }] }
  assert.deepEqual(await loadSharedRows('vendors', async () => ({ ok: true, status: 200, json: async () => list })), list)
  const { rows, copiedAt } = await loadSharedRows('vendors', async () => { throw new Error('There is no such file.') })
  assert.deepEqual([KEPT_LIST_IDS, rows], [['sku', 'recipe', 'greige-rfd', 'vendors'], []])
  assert.equal(isBeforeSharedPage({ loadedAt: copiedAt }, new Date(Date.now() - 1000).toISOString()), false)
})

test('only a shared copy has a list that cannot be reloaded, and only Vendors', () => {
  assert.deepEqual(KEPT_LIST_IDS.filter((id) => isKeptHereOnly(id, true)), ['vendors'])
  assert.deepEqual(KEPT_LIST_IDS.filter((id) => isKeptHereOnly(id, false)), [])
})

test('an empty first list never takes the place of vendors found in the browser after all', async () => {
  const stored = { rows: [{ id: 'a', isActive: true, values: {} }], loadedAt: '', before: { a: null }, stamp: 'kept' }
  const fresh = { rows: [], loadedAt: '', before: {}, stamp: 'empty' }
  const { saved } = await keepRead({ update: async (_id, change) => change(stored) }, 'vendors', { fresh, stampAtStart: undefined })
  assert.equal(saved, stored)
})

test('a newer HTML page opens on the vendors of the one before, and on its own copy of the other lists', () => {
  const names = (pageStamp: string, isShared = true) => ['sku', 'vendors'].map((id) => databaseOf(id, { pageStamp, isShared }))
  assert.deepEqual([names('-1'), names('-2')], [['erp2-masters-1', 'erp2-masters'], ['erp2-masters-2', 'erp2-masters']])
  assert.deepEqual(names('', false), ['erp2-masters', 'erp2-masters'])
})

test('vendors added here stay when a newer version of the page reads its lists again', () => {
  const added = { id: 'a', isActive: true, values: { name: 'Made-up Prints' } }
  assert.deepEqual(withChangesKept('vendors', [], { rows: [added], before: { a: null } }), { rows: [added], before: { a: null } })
})

test('a visitor whose kept list has none of the page vendors reads them in, and keeps their own', () => {
  const mine = { id: 'a', isActive: true, values: { name: 'Mine' } }
  const theirs = { id: 'db-1', isActive: true, values: { name: 'Ours' } }
  const isRead = (rows: typeof mine[], isShared: boolean) => openedCopy('vendors', { rows, before: {}, loadedAt: '' }, isShared).status.isOlderCopy
  assert.deepEqual([isRead([], true), isRead([mine], true), isRead([mine, theirs], true), isRead([], false)], [true, true, false, false])
  assert.deepEqual(withChangesKept('vendors', [theirs], { rows: [mine], before: { a: null } }).rows.map(({ id }) => id).sort(), ['a', 'db-1'])
})

test('a list kept from an earlier version of the shared page is read again, a newer one is not', () => {
  const madeAt = '2026-01-02T00:00:00.000Z'
  assert.equal(isBeforeSharedPage({ loadedAt: '2026-01-01T23:59:59.000Z' }, madeAt), true)
  assert.equal(isBeforeSharedPage({ loadedAt: madeAt }, madeAt), false)
  assert.equal(isBeforeSharedPage({ loadedAt: '2020-01-01T00:00:00.000Z' }, undefined), false)
})

test('a list opens from the file beside the page, and one that is missing is said so', async () => {
  const asked: string[] = []
  const list = { copiedAt: '2026-01-02T03:04:05Z', rows: [{ id: 'db-1', isActive: true, values: {} }] }
  const answer = (ok: boolean) => async (url: string) => { asked.push(url); return { ok, status: ok ? 200 : 404, json: async () => list } }
  assert.deepEqual(await loadSharedRows('sku', answer(true)), list)
  assert.deepEqual(asked, ['/shared-data/sku.json'])
  await assert.rejects(loadSharedRows('sku', answer(false)), /could not be opened/)
})

test('the single HTML page opens a list from inside itself', async () => {
  const asked: string[] = []
  Object.assign(globalThis, { window: { listsInPage: { sku: '{"copiedAt":"","rows":[]}' } } })
  try {
    const list = await loadSharedRows('sku', async (url) => { asked.push(url); throw new Error('This view refuses requests.') })
    assert.deepEqual(list, { copiedAt: '', rows: [] })
  } finally {
    Reflect.deleteProperty(globalThis, 'window')
  }
  assert.deepEqual(asked, [])
})

test('a visitor whose view cannot save files is told so, and one who can gets the file', async () => {
  const saved: string[] = []
  let timesTold = 0
  const page = globalThis as { claude?: unknown; dispatchEvent?: unknown }
  page.dispatchEvent = () => { timesTold += 1 }
  try {
    page.claude = { use: async () => ({ save: async ({ filename }: { filename: string }) => { saved.push(filename) } }) }
    await saveFromSharedPage('a.csv', new Blob([]))
    assert.deepEqual([saved, timesTold], [['a.csv'], 0])
    page.claude = { use: async () => null }
    await saveFromSharedPage('b.csv', new Blob([]))
    assert.deepEqual([saved, timesTold], [['a.csv'], 1])
  } finally {
    delete page.claude
    delete page.dispatchEvent
  }
})
