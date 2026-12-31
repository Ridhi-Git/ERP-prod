/* What a list says about where its rows came from, and who may open the private vendor copy. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { browserListNotice, loadNotice, noRowsText, reloadTip } from '../../../frontend/modules/masters/shared/loading/loadNotices.ts'
import { isPrivateDataAllowed } from '../../../security/privateData.ts'

const copy = { isCopy: true, hasRows: true }
const live = { isCopy: false, hasRows: true }

test('Vendors, filled from a private copy, never say they are read from Supabase', () => {
  const states = [{ isLoading: true }, { isLoading: false }, { isLoading: false, loadedAt: '2026-01-02T03:04:05Z' }, { isLoading: false, problem: 'Not found.' }]
  for (const state of states) assert.doesNotMatch(loadNotice(state, copy) + reloadTip(state, copy), /Supabase/)
  assert.match(loadNotice({ isLoading: true }, live), /Supabase/)
})

test('a failed read speaks of the kept rows only when there are some', () => {
  const failed = { isLoading: false, problem: 'No internet.' }
  assert.equal(loadNotice(failed, live), 'No internet. Showing what is kept on this PC.')
  assert.equal(loadNotice(failed, { ...live, hasRows: false }), 'No internet. Press Reload to try again.')
})

test('a list that was read but not kept says so, and never that the kept rows are showing', () => {
  const says = loadNotice({ isLoading: false, isNotKept: true }, live)
  assert.match(says, /could not be kept on this PC, so a refresh loses it/)
  assert.doesNotMatch(says, /Showing what is kept/)
  assert.match(loadNotice({ isLoading: false, isNotKept: true, problem: 'No internet.' }, live), /^No internet\. The list was read but could not be kept/)
})

test('an empty table says whether it is being read, could not be read, or is empty', () => {
  const says = (status: object) => noRowsText({ isLoading: false, ...status }, 'Vendors', 'New vendor').title
  assert.deepEqual([says({ isLoading: true }), says({ problem: 'No line.' }), says({})], ['Opening Vendors…', 'Vendors could not be read', 'Nothing in Vendors yet'])
})

test('only this PC may open the private vendor copy, however the address is written', () => {
  const addresses = ['/private-data/vendors.json', '/%70rivate-data/vendors.json', '/PRIVATE-DATA/vendors.json', '/@fs/D:/app/private-data/vendors.json', '/%E0%A4%A']
  for (const address of addresses) assert.deepEqual(['::1', '127.0.0.1', '192.168.1.20', undefined].map((sender) => isPrivateDataAllowed(address, sender)), [true, true, false, false], address)
  assert.equal(isPrivateDataAllowed('/frontend/start/main.tsx', '192.168.1.20'), true)
})

test('a list kept only in this browser says when it could not be opened, and speaks of no Reload', () => {
  const says = browserListNotice({ isLoading: false, isNotKept: true })
  assert.match(says, /could not open or keep this list\. Refresh the page/)
  assert.doesNotMatch(says, /Reload/)
  assert.equal(browserListNotice({ isLoading: false }), '')
})

test('a list that comes with the shared page is never said to be lost on a refresh', () => {
  const status = { isLoading: false, isNotKept: true }
  assert.equal(loadNotice(status, { isCopy: true, hasRows: true, comesWithPage: true }), '')
  assert.match(loadNotice(status, { isCopy: true, hasRows: true }), /could not be kept/)
})
