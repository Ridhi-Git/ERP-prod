/* The vendors page filled from the private copy of the live list (Ravi, 24 Dec). Every vendor here is made up. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { loadLiveRows } from '../../database/masters/liveData.ts'
import { masterById } from '../../frontend/modules/masters/masterList.ts'
import { textInColumn } from '../../frontend/modules/masters/shared/list/columnChoice.ts'
import { formProblemsOf } from '../../frontend/modules/masters/shared/card/formRules.ts'
import { vendorRowOf } from '../../database/masters/vendorCopy.ts'

const vendors = masterById('vendors')!
const config = { url: 'https://db.example.test', key: 'made-up' }
const answer = (body: unknown) => ({ ok: true, status: 200, json: async () => body })
const printer = {
  id: 1, name: 'Made-up Prints', category: 'Printer', phone: '0000000000', email: 'a@example.test', piecesPerMonth: 280,
  rates: [{ work: 'Block print', from: 50, to: 515 }, { work: 'Digital print', from: 3, to: 3 }],
}

test('the page takes its vendors from the copy on this PC and never asks Supabase for them', async () => {
  const asked: string[] = []
  const read = await loadLiveRows('vendors', config, async (url) => { asked.push(url); return answer({ copiedAt: '2026-01-02T03:04:05Z', vendors: [printer] }) })
  assert.deepEqual(asked, ['/private-data/vendors.json'])
  assert.equal(read!.copiedAt, '2026-01-02T03:04:05Z')
  assert.deepEqual(read!.rows.map((r) => [r.id, r.values.name]), [['db-1', 'Made-up Prints']])
})

test('a missing copy is reported in plain words', async () => {
  const appPage = { ok: true, status: 200, json: async () => { throw new SyntaxError('not a list') } }
  await assert.rejects(loadLiveRows('vendors', config, async () => appPage), /copy of the live vendor list is not on this PC/)
  await assert.rejects(loadLiveRows('vendors', config, async () => answer({})), /copy of the live vendor list/)
})

test('a copy without a single vendor replaces nothing', async () => {
  await assert.rejects(loadLiveRows('vendors', config, async () => answer({ copiedAt: '2026-01-02T03:04:05Z', vendors: [] })), /has no vendors in it, so nothing was replaced/)
})

test('a vendor shows the lowest and highest rate of each work, one figure when they are the same', () => {
  assert.equal(textInColumn(vendors, 'rates', vendorRowOf(printer)), 'Block print ₹50–515, Digital print ₹3')
  assert.equal(textInColumn(vendors, 'rates', vendorRowOf({ id: 2, name: 'B', category: 'rfd' })), '')
})

test('each book’s word for a type becomes the page’s own, and an unknown one is shown as it is', () => {
  const typeOf = (category: string) => vendorRowOf({ id: 1, name: 'A', category }).values.type
  assert.deepEqual(['greige', 'rfd', 'RFD Processor', 'quilt', 'Filling', 'run', 'Embroidery', 'New kind'].map(typeOf),
    ['Greige vendor', 'RFD vendor', 'RFD vendor', 'Quilt filling vendor', 'Quilt filling vendor', 'Runner job-worker', 'Embroidery', 'New kind'])
})

test('only a printer is marked as used for printing, and what the ERP does not know stays blank', () => {
  const mill = vendorRowOf({ id: 2, name: 'Mill', category: 'greige', reg: 'Unregistered/Consumer' }).values
  assert.equal(vendorRowOf(printer).values.usedAsPrinter, true)
  assert.deepEqual([mill.usedAsPrinter, mill.capacity, mill.phone, mill.registration], [false, '', '', 'Unregistered or consumer'])
})

test('a vendor from the ERP can be opened and saved without a complaint', () => {
  assert.deepEqual(formProblemsOf(vendors, vendorRowOf(printer), []), {})
})

test('the private copy can never be shared with the code', () => {
  assert.match(readFileSync('.gitignore', 'utf8'), /^private-data$/m)
})

test('a rate typed here stands in place of the ERP’s for the same work, so one work never shows two', () => {
  const row = vendorRowOf(printer)
  const typed = { ...row, values: { ...row.values, 'rate-block-print': 60 } }
  assert.equal(textInColumn(vendors, 'rates', typed), 'Digital print ₹3, Block print ₹60')
})
