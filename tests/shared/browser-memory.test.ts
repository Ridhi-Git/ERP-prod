/* The page remembers choices, and still works where a view refuses all memory (24 Dec: the HTML page opened blank). */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { memoryOr } from '../../frontend/shared/browserMemory.ts'

test('a view that refuses memory keeps choices until the page is closed', () => {
  const memory = memoryOr(() => { throw new Error('refused') })
  assert.equal(memory.getItem('mode'), null)
  memory.setItem('mode', 'dark')
  assert.equal(memory.getItem('mode'), 'dark')
})

test('a browser that remembers is used as it is', () => {
  const own = { getItem: () => 'dark', setItem() {} }
  assert.equal(memoryOr(() => own), own)
})
