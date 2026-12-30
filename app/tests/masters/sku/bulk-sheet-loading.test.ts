/* Bulk edit's script and styles arriving, or not, on a made-up page. */
import { beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'

type File = { onload: () => void; onerror: () => void; isOnPage: boolean; remove: () => void }
let files: File[] = []
const page = {
  createElement: (): File => ({ onload() {}, onerror() {}, isOnPage: false, remove() { this.isOnPage = false } }),
  head: { append: (...added: File[]) => { added.forEach((file) => { file.isOnPage = true }); files = added } },
}
const sheet = { openSheet() {} }
const fakeWindow: { BulkEditSheet?: unknown } = {}
Object.assign(globalThis, { document: page, window: fakeWindow })

/* a fresh copy of the loader for each test: it remembers what it has loaded */
let loadBulkSheetCode: () => Promise<unknown>
let visit = 0
beforeEach(async () => {
  files = []
  delete fakeWindow.BulkEditSheet
  loadBulkSheetCode = (await import(`../../../frontend/modules/masters/sku/bulk-edit/bulkSheet.ts?visit=${visit++}`)).loadBulkSheetCode
})
const scriptArrives = () => { fakeWindow.BulkEditSheet = sheet; files[1].onload() }
const settled = () => new Promise((resolve) => setTimeout(resolve))

test('the sheet waits for its styles as well as its script, and is fetched once', async () => {
  let isReady = false
  const first = loadBulkSheetCode().then((code) => { isReady = true; return code })
  scriptArrives()
  await settled()
  assert.equal(isReady, false)
  files[0].onload()
  assert.equal(await first, sheet)
  files = []
  assert.equal(await loadBulkSheetCode(), sheet)
  assert.deepEqual(files, [])
})

test('styles that do not arrive are an error, and the next opening fetches both again', async () => {
  const first = loadBulkSheetCode()
  const failed = files
  scriptArrives()
  files[0].onerror()
  await assert.rejects(first, /did not load/)
  assert.deepEqual(failed.map((file) => file.isOnPage), [false, false])
  const second = loadBulkSheetCode()
  assert.notEqual(files, failed)
  files[0].onload()
  scriptArrives()
  assert.equal(await second, sheet)
})

test('a sheet that never arrives ends in an error after three minutes, and can be opened again', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const first = assert.rejects(loadBulkSheetCode(), /no answer within 180 seconds/)
  const failed = files
  t.mock.timers.tick(180_000)
  await first
  assert.deepEqual(failed.map((file) => file.isOnPage), [false, false])
  const second = loadBulkSheetCode()
  files[0].onload()
  scriptArrives()
  assert.equal(await second, sheet)
})
