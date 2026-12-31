/* Changes this PC could not keep, and what a new fabric, greige or vendor name does to the other lists. Made-up rows; the store is a fake. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { isReplacedCopy, keepChange, keepRead, listAfterEdits, withChangesKept } from '../../../frontend/modules/masters/shared/loading/keptChanges.ts'
import { copyToKeep, openedCopy } from '../../../database/masters/masterCache.ts'
import type { SavedMaster } from '../../../database/masters/masterCache.ts'
import type { MasterRow } from '../../../frontend/modules/masters/shared/masterShape.ts'
import { isOnlyOne, listsWithOldName, nameChangesOf, newNamesText, oldNamesLeft, oldNamesQuestion, withNewNames } from '../../../frontend/modules/masters/shared/changes/nameChanges.ts'
import { listAfterSave, undoOf } from '../../../frontend/modules/masters/shared/changes/rowChanges.ts'
import type { RowEdit, RowSave } from '../../../frontend/modules/masters/shared/changes/rowChanges.ts'
import { accessoriesText, newAccessory } from '../../../frontend/modules/masters/shared/accessories/skuAccessories.ts'

const makeRow = (id: string, values: MasterRow['values'] = {}): MasterRow => ({ id, isActive: true, values })
const save = (...put: MasterRow[]): RowSave => ({ put, remove: [] })

/* ==== CHANGES THAT COULD NOT BE KEPT ==== */

/* This PC's store with room only for so many changed rows; `free` empties the disk. */
function makeStore(rows: MasterRow[], room: number) {
  let saved = copyToKeep({ rows, before: {} }, { loadedAt: '' })
  const store = {
    write: async (edits: RowEdit[]): Promise<SavedMaster> => {
      const next = copyToKeep(listAfterEdits(openedCopy('vendors', saved).list, edits), { loadedAt: '' })
      if (Object.keys(next.before!).length > room) throw new Error('The disk is full.')
      return (saved = next)
    },
    free: () => { room = Infinity },
    said: () => Object.fromEntries(saved.rows.map((row) => [row.id, row.values.note])),
  }
  return store
}
const keep = (store: ReturnType<typeof makeStore>, change: RowSave, waiting?: RowSave) => keepChange({ listId: 'vendors', change, edit: () => change, waiting }, store.write)
const NOTHING_NEW = save()

test('a change that could not be kept goes along with the next save that works', async () => {
  const store = makeStore([makeRow('A'), makeRow('B')], 0)
  const first = await keep(store, save(makeRow('A', { note: 'a' })))
  assert.equal(first.saved, undefined)
  store.free()
  const second = await keep(store, save(makeRow('B', { note: 'b' })), first.waiting)
  assert.equal(second.waiting, undefined)
  assert.deepEqual(store.said(), { A: 'a', B: 'b' })
})

test('when only the new change fits it is kept, and the earlier ones still wait', async () => {
  const store = makeStore([makeRow('A'), makeRow('B'), makeRow('C')], 1)
  const { saved, waiting } = await keep(store, save(makeRow('C', { note: 'c' })), save(makeRow('A', { note: 'a' }), makeRow('B', { note: 'b' })))
  assert.ok(saved)
  assert.deepEqual(waiting!.put.map((row) => row.id), ['A', 'B'])
  store.free()
  assert.equal((await keep(store, NOTHING_NEW, waiting)).waiting, undefined)
  assert.deepEqual(store.said(), { A: 'a', B: 'b', C: 'c' })
})

test('a row changed again and kept alone is not taken back by the older change that waited', async () => {
  const store = makeStore([makeRow('A'), makeRow('B')], 1)
  const { waiting } = await keep(store, save(makeRow('A', { note: 'newer' })), save(makeRow('A', { note: 'older' }), makeRow('B', { note: 'b' })))
  store.free()
  await keep(store, NOTHING_NEW, waiting)
  assert.deepEqual(store.said(), { A: 'newer', B: 'b' })
})

test('while the store is full everything waits, and Try again loses nothing', async () => {
  const store = makeStore([makeRow('A'), makeRow('B')], 0)
  const { waiting: one } = await keep(store, save(makeRow('A', { note: 'a' })))
  const { waiting: both } = await keep(store, save(makeRow('B', { note: 'b' })), one)
  const again = await keep(store, NOTHING_NEW, both)
  assert.equal(again.saved, undefined)
  assert.deepEqual(again.waiting!.put.map((row) => row.id), ['A', 'B'])
})

test('a list just read that finds no room is shown, and said not to be kept', async () => {
  const fresh = { rows: [makeRow('A')], loadedAt: '', stamp: 'fresh' }
  const full = { update: async () => { throw new Error('The disk is full.') } }
  assert.deepEqual(await keepRead(full, 'vendors', { fresh, stampAtStart: 'old' }), { saved: fresh, isKept: false })
  const roomy = { update: async (_id: string, change: (saved?: SavedMaster) => SavedMaster) => change({ ...fresh, stamp: 'old' }) }
  assert.deepEqual(await keepRead(roomy, 'vendors', { fresh, stampAtStart: 'old' }), { saved: fresh, isKept: true })
})

test('after such a read a save goes on the rows on screen, unless another tab has saved since', () => {
  const fresh = { rows: [], loadedAt: '', stamp: 'fresh' }
  const stored = (stamp?: string) => ({ rows: [], loadedAt: '', stamp })
  assert.equal(isReplacedCopy(stored('old'), { fresh, stampAtStart: 'old' }), true)
  assert.equal(isReplacedCopy(undefined, { fresh }), true)
  assert.equal(isReplacedCopy(stored('tab 2'), { fresh, stampAtStart: 'old' }), false)
  assert.equal(isReplacedCopy(stored('old'), undefined), false)
})

/* ==== A NEW NAME ==== */

const FABRICS = 'greige-rfd'
const rfd = (id: string, name: string, greige = '') => makeRow(id, { rfd: name, greige })
const greigeOnly = (id: string, name: string) => makeRow(id, { rfd: '', greige: name })
const ruffled = (id: string, cloth: string, kind = 'Ruffle'): MasterRow => ({ ...makeRow(id, { fabric: 'Poplin' }), accessories: [newAccessory('r', { kind, type: cloth, use: '0.4', unit: 'm' })] })
/* the name changes of one row that stands in a list */
const rename = (masterId: string, before: MasterRow, values: MasterRow['values'], others: MasterRow[] = []) => {
  const after = { ...before, values: { ...before.values, ...values } }
  return { after, changes: nameChangesOf(masterId, { before, after }, [before, ...others]) }
}

test('a renamed fabric finds the SKUs and recipes on the old name, ruffle and piping cloth too', () => {
  const { after, changes } = rename(FABRICS, rfd('f', 'Cambric'), { rfd: 'Cambric 60' })
  const rowsOf = {
    [FABRICS]: [after],
    sku: [makeRow('1', { fabric: 'cambric ' }), ruffled('2', 'Cambric'), ruffled('3', 'Cambric', 'Zip'), makeRow('4', { fabric: 'Poplin' })],
    recipe: [ruffled('5', 'Cambric', 'Piping')],
  }
  const oldNames = oldNamesLeft(FABRICS, changes, rowsOf)
  assert.equal(oldNamesQuestion(oldNames), '2 SKUs and 1 BOM still say Cambric. Change them too?')
  assert.deepEqual(listsWithOldName(oldNames), ['sku', 'recipe'])
  const { put } = withNewNames('sku', rowsOf.sku, changes)
  assert.deepEqual(put.map((row) => [row.id, row.values.fabric]), [['1', 'Cambric 60'], ['2', 'Poplin']])
  assert.equal(accessoriesText(put[1]), 'Ruffle: Cambric 60, 0.4 m')
  assert.equal(accessoriesText(rowsOf.sku[1]), 'Ruffle: Cambric, 0.4 m')
})

test('one row is asked about as one, and the message tells where its Undo is', () => {
  const { after, changes } = rename(FABRICS, rfd('f', 'Cambric'), { rfd: 'Cambric 60' })
  const oldNames = oldNamesLeft(FABRICS, changes, { [FABRICS]: [after], sku: [makeRow('1', { fabric: 'Cambric' })] })
  assert.ok(isOnlyOne(oldNames))
  assert.equal(oldNamesQuestion(oldNames), '1 SKU still says Cambric. Change it too?')
  assert.equal(newNamesText(FABRICS, oldNames, 'on this PC only'),
    '1 SKU now says Cambric 60, on this PC only. Undo is for this list only; for the SKUs, open My changes in their list. The live ERP is not changed.')
})

test('a renamed greige changes the RFD lines made from it, and the SKUs that go by the greige', () => {
  const lines = [rfd('r', 'Sheeting 60', 'Greige 60')]
  const { after, changes } = rename(FABRICS, greigeOnly('g', 'Greige 60'), { greige: 'Greige 63' }, lines)
  const rowsOf = { [FABRICS]: [after, ...lines], sku: [makeRow('1', { fabric: 'Greige 60' })] }
  assert.equal(oldNamesQuestion(oldNamesLeft(FABRICS, changes, rowsOf)), '1 RFD fabric and 1 SKU still say Greige 60. Change them too?')
  assert.deepEqual(withNewNames(FABRICS, rowsOf[FABRICS], changes).put.map((row) => row.values), [{ rfd: 'Sheeting 60', greige: 'Greige 63' }])
})

test('an RFD line that picks another greige renames nothing', () => {
  const others = [greigeOnly('g', 'Greige 60'), greigeOnly('h', 'Greige 63'), rfd('s', 'Sheeting 58', 'Greige 60')]
  assert.deepEqual(rename(FABRICS, rfd('r', 'Sheeting 60', 'Greige 60'), { greige: 'Greige 63' }, others).changes, [])
  assert.deepEqual(rename(FABRICS, rfd('r', 'Sheeting 60', 'Grige 60'), { greige: 'Greige 63' }, others).changes, [])
})

test('a renamed vendor finds the SKUs printed or made by them', () => {
  const { after, changes } = rename('vendors', makeRow('v', { name: 'Made-up Prints' }), { name: 'Made-up Printers' })
  const skus = [makeRow('1', { printer: 'Made-up Prints', maker: 'Made-up Prints' }), makeRow('2', { maker: 'Someone else' })]
  assert.equal(oldNamesLeft('vendors', changes, { vendors: [after], sku: skus })[0].counts[0].count, 1)
  assert.deepEqual(withNewNames('sku', skus, changes).put.map((row) => row.values), [{ printer: 'Made-up Printers', maker: 'Made-up Printers' }])
})

test('nothing is asked for another way of writing, a name filled in or cleared, or one another active row still carries', () => {
  const cambric = rfd('f', 'Cambric')
  assert.deepEqual(rename(FABRICS, cambric, { rfd: ' cambric' }).changes, [])
  assert.deepEqual(rename(FABRICS, cambric, { rfd: '', greige: 'Cambric' }).changes, [])
  assert.deepEqual(rename(FABRICS, cambric, { gsm: 120 }).changes, [])
  assert.deepEqual(rename(FABRICS, cambric, { rfd: 'New' }, [rfd('g', 'Cambric')]).changes, [])
  assert.equal(rename(FABRICS, cambric, { rfd: 'New' }, [{ ...rfd('g', 'Cambric'), isActive: false }]).changes.length, 1)
  assert.deepEqual(rename('vendors', makeRow('v', { name: 'A' }), { name: 'B' }, [makeRow('w', { name: 'A' })]).changes, [])
  assert.deepEqual(rename('sku', makeRow('s', { sku: 'A' }), { sku: 'B' }).changes, [])
})

test('a list that is not on this PC is not asked about, nor is anything once the new name was undone', () => {
  const before = rfd('f', 'Cambric')
  const { after, changes } = rename(FABRICS, before, { rfd: 'Cambric 60' })
  const skus = [makeRow('1', { fabric: 'Cambric' })]
  assert.deepEqual(oldNamesLeft(FABRICS, changes, { [FABRICS]: [after] }), [])
  assert.deepEqual(oldNamesLeft(FABRICS, changes, { [FABRICS]: [before], sku: skus }), [])
})

test('the new name and another change of the same SKU are both kept, whichever is saved first', () => {
  const { changes } = rename(FABRICS, rfd('f', 'Cambric'), { rfd: 'Cambric 60' })
  const start = { rows: [makeRow('1', { fabric: 'Cambric', colour: 'Red' })], before: {} }
  const newName: RowEdit = (now) => withNewNames('sku', now, changes)
  const colour: RowEdit = (now) => save({ ...now[0], values: { ...now[0].values, colour: 'Blue' } })
  for (const order of [[newName, colour], [colour, newName], [newName, colour, newName]]) {
    const { rows, before } = listAfterEdits(start, order)
    assert.deepEqual(rows[0].values, { fabric: 'Cambric 60', colour: 'Blue' })
    assert.deepEqual(before['1'], start.rows[0])
  }
})

test('two new names one after the other end on the last one; a SKU given another fabric meanwhile is left alone', () => {
  const first = rename(FABRICS, rfd('f', 'A'), { rfd: 'B' })
  const second = rename(FABRICS, first.after, { rfd: 'C' })
  const skus = { rows: [makeRow('1', { fabric: 'A' }), makeRow('2', { fabric: 'Poplin' })], before: {} }
  const inLists = (...all: (typeof first)[]) => listAfterEdits(skus, all.map(({ changes }) => (now: MasterRow[]) => withNewNames('sku', now, changes))).rows.map((row) => row.values.fabric)
  assert.deepEqual(inLists(first, second), ['C', 'Poplin'])
  assert.deepEqual(inLists(second, first), ['B', 'Poplin'])
})

test('Undo of the new name leaves the other list, whose own changes can still be undone', () => {
  const before = rfd('f', 'Cambric')
  const { after, changes } = rename(FABRICS, before, { rfd: 'Cambric 60' })
  const fabrics = listAfterSave({ rows: [before], before: {} }, save(after))
  const skus = listAfterEdits({ rows: [makeRow('1', { fabric: 'Cambric' })], before: {} }, [(now) => withNewNames('sku', now, changes)])
  assert.deepEqual(listAfterSave(fabrics, undoOf({ rows: [before], save: save(after) }, fabrics.rows)), { rows: [before], before: {} })
  assert.deepEqual(Object.keys(skus.before), ['1'])
})

/* ==== A LIST READ AGAIN BY ITSELF ==== */

const skuRow = (id: string, values: MasterRow['values']): MasterRow => ({ id, isActive: true, values: { sku: id, brand: 'Ridhi', ...values } })

test('a list read again by itself brings the new details and keeps every change made here', () => {
  const fresh = [skuRow('A', { colour: 'Blue', size: '40', printer: 'One' }), skuRow('B', { colour: 'Green', size: '60', printer: 'Two' })]
  const old = { a: skuRow('A', { colour: 'Blue', size: '30' }), b: skuRow('B', { colour: 'Green', size: '60' }) }
  const kept = { rows: [{ ...old.a, values: { ...old.a.values, asin: 'MINE' } }, old.b, skuRow('N', { colour: 'Green' })], before: { A: old.a, N: null } }

  const list = withChangesKept('sku', fresh, kept)

  assert.deepEqual(list.rows.map(({ id, values: v }) => [id, v.asin ?? '', v.size ?? '', v.printer]), [['A', 'MINE', '40', 'One'], ['B', '', '60', 'Two'], ['N', '', '', 'Two']])
  assert.deepEqual(list.before, { A: fresh[0], N: null })
})

test('a SKU whose colour was changed here gets the printer of its new colour, not the one read for the old', () => {
  const fresh = [skuRow('A', { colour: 'Blue', printer: 'One' }), skuRow('A2', { colour: 'Blue', printer: 'One' }), skuRow('B', { colour: 'Green', printer: 'Two' })]
  const kept = { rows: [skuRow('A', { colour: 'Green' })], before: { A: skuRow('A', { colour: 'Blue' }) } }
  assert.equal(withChangesKept('sku', fresh, kept).rows[0].values.printer, 'Two')
})

test('a change the ERP has too by now is no longer a change', () => {
  const fresh = [skuRow('A', { size: '40' })]
  const kept = { rows: [skuRow('A', { size: '40' })], before: { A: skuRow('A', { size: '30' }) } }
  assert.deepEqual(withChangesKept('sku', fresh, kept), { rows: fresh, before: {} })
})

test('a renamed accessory finds the SKUs and recipes that have it, on a line or in Others; a zip is kept as Zip and asks nothing (26 Dec)', () => {
  const page = (id: string, name: string) => makeRow(id, { name })
  const { after, changes } = rename('accessories', page('accessory-lace', 'Lace'), { name: 'Cotton lace' })
  const rowsOf = { accessories: [after], sku: [ruffled('1', 'Net', 'Lace'), ruffled('2', 'Lace', 'Ruffle'), makeRow('3', { others: 'lace' })], recipe: [ruffled('4', 'Net', 'Lace')] }
  assert.equal(oldNamesQuestion(oldNamesLeft('accessories', changes, rowsOf)), '2 SKUs and 1 BOM still say Lace. Change them too?')
  const { put } = withNewNames('sku', rowsOf.sku, changes)
  assert.deepEqual(put.map((row) => [row.id, row.values.others ?? '', accessoriesText(row)]), [['1', '', 'Cotton lace: Net, 0.4 m'], ['3', 'Cotton lace', '']])
  assert.deepEqual(rename('accessories', page('accessory-zip', 'Zip'), { name: 'Metal zip' }).changes, [])
  assert.equal(rename('accessories', page('added-later', 'Zip'), { name: 'Chain' }).changes.length, 1)
})
