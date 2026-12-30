/* The list follows when the typing stops, and nothing waits for the internet without end (Ravi, 25 Dec). */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { inTime } from '../../../frontend/shared/inTime.ts'
import { askToStay } from '../../../database/masters/masterCache.ts'
import { TYPING_PAUSE_MS, typingPause } from '../../../frontend/modules/masters/shared/parts/typingPause.ts'

const searching = () => {
  const searches: string[] = []
  return { searches, box: typingPause((text) => searches.push(text)) }
}

test('a word typed letter by letter is searched once, when the typing stops', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { searches, box } = searching()
  for (const text of ['p', 'pi', 'pin', 'pink']) {
    box.typed(text)
    t.mock.timers.tick(TYPING_PAUSE_MS - 1)
  }
  assert.deepEqual(searches, [])
  t.mock.timers.tick(1)
  assert.deepEqual(searches, ['pink'])
})

test('Enter or leaving the box searches at once, and not a second time after the pause', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { searches, box } = searching()
  box.typed('mist')
  box.handOverNow()
  box.handOverNow()
  t.mock.timers.tick(TYPING_PAUSE_MS)
  assert.deepEqual(searches, ['mist'])
})

test('an emptied box shows every row at once, and a search cleared elsewhere does not come back', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { searches, box } = searching()
  box.typed('')
  assert.deepEqual(searches, [''])
  box.typed('rust')
  box.forget()
  t.mock.timers.tick(TYPING_PAUSE_MS)
  assert.deepEqual(searches, [''])
})

test('work that ends in time gives its answer or its own error, and late work an error in plain words', async (t) => {
  assert.equal(await inTime(Promise.resolve('rows'), 1000), 'rows')
  await assert.rejects(inTime(Promise.reject(new Error('refused')), 1000), /refused/)
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const late = assert.rejects(inTime(new Promise(() => {}), 30_000), /no answer within 30 seconds/)
  t.mock.timers.tick(30_000)
  await late
})

test('the browser is asked once a visit to keep the changes, and one that fails stops nothing', async (t) => {
  const said = t.mock.method(console, 'warn', () => {})
  let asked = 0
  await askToStay(undefined)
  const storage = { persist: async () => { asked++; throw new Error('not here') } }
  await askToStay(storage)
  await askToStay(storage)
  assert.deepEqual([asked, said.mock.callCount()], [1, 1])
})
