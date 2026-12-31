/* Going Back with Bulk edit open must ask first, not throw away what was typed (found in the browser check, 23 Dec). */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { holdPage, isPageKept } from '../../frontend/shared/pageHold.ts'

function browserAt(href: string) {
  const location = { href }
  Object.assign(globalThis, { window: { location, history: { pushState: (_state: unknown, _title: string, to: string) => { location.href = to } } } })
  return location
}

test('with nothing held the address is followed', () => {
  const location = browserAt('/#store')
  assert.equal(isPageKept(), false)
  assert.equal(location.href, '/#store')
})

test('a held page puts its address back and asks; let go, the address is followed again', () => {
  const location = browserAt('/#masters/sku')
  let asked = 0
  const letGo = holdPage(() => { asked++ })
  location.href = '/#store'
  assert.deepEqual([isPageKept(), location.href, asked], [true, '/#masters/sku', 1])
  letGo()
  location.href = '/#store'
  assert.deepEqual([isPageKept(), location.href, asked], [false, '/#store', 1])
})

test('letting go late does not let go of the next hold', () => {
  browserAt('/#masters/sku')
  const letFirstGo = holdPage(() => {})
  const letSecondGo = holdPage(() => {})
  letFirstGo()
  assert.equal(isPageKept(), true)
  letSecondGo()
  assert.equal(isPageKept(), false)
})
