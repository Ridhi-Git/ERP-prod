/*
 * The copy of each master kept on this PC (Ravi, 21 Dec: "Keep on this PC"),
 * so a master opens at once and changes made on screen survive a reload. It is
 * the browser's own store, not the ERP database. Vendor contact details are
 * kept the same way, which is why this is never put in code, tests or logs.
 *
 * Errors: reading and writing fail loudly to their caller, which tells the person: a copy that could not
 * be read is never taken for an empty one, and a change that was not kept is never called saved.
 */
import type { MasterRow } from '../../frontend/modules/masters/shared/masterShape.ts'
import type { Picture } from '../../frontend/modules/masters/sku/pictures/pictures.ts'
import type { MasterList, RowsBefore } from '../../frontend/modules/masters/shared/changes/rowChanges.ts'
import { isSameRow } from '../../frontend/modules/masters/shared/changes/rowChanges.ts'
import { isOldRecipe, withRecipeColumns } from '../../frontend/modules/masters/recipe/recipes.ts'
import { isKeptHereOnly, isMissingPageVendors, isSharedCopy } from './sharedCopy.ts'
import { ACCESSORIES_ID, isOwnList, withDepartment } from './ownLists.ts'
import { withShopAnswers } from '../../frontend/modules/masters/sku/shops/shops.ts'
import { withPackingBoxes, withTagBoxes } from '../../frontend/modules/masters/shared/accessories/packingBoxes.ts'
import { withLabelAnswer } from '../../frontend/modules/masters/shared/accessories/labelBoxes.ts'
import { withAccessoryLines, withFabric2OnRuffle } from '../../frontend/modules/masters/shared/accessories/skuAccessories.ts'

/* `shape` says which version of the rows the copy holds; copies from before 23 Dec have none, 3 brought the printing type,
 * and 4 the printer of each SKU, which recipes do not have. */
/* `before` is how the rows changed here were at the last read; a copy without it is from before 24 Dec, when changes were not told apart, and stays
 * `isUntracked` until a reload. `stamp` is new at every save, so a tab knows when another one has saved. */
export type SavedMaster = { rows: MasterRow[]; loadedAt: string; shape?: number; before?: RowsBefore; isUntracked?: boolean; stamp?: string }
export const COPY_SHAPE = 4
const RECIPES_COMPLETE_SINCE = 3
export type MasterCache = {
  read: (masterId: string) => Promise<SavedMaster | undefined>
  write: (masterId: string, saved: SavedMaster) => Promise<void>
  /* The check and the write in one step: `change` gets the copy as it is now, with what another tab saved since. */
  update: (masterId: string, change: (saved: SavedMaster | undefined) => SavedMaster) => Promise<SavedMaster>
}

export type CopyStatus = { loadedAt: string; isOlderCopy: boolean; isUntracked: boolean }

/* A kept copy made ready for today's screen. SKUs and recipes kept before their details were split are carried over with what they
 * have, and `isOlderCopy` has the list read again by itself, which brings the missing details. */
export function openedCopy(masterId: string, saved: SavedMaster, isShared = isSharedCopy): { list: MasterList; status: CopyStatus } {
  const { rows, isOlderCopy } = rowsForToday(masterId, saved)
  const status = { loadedAt: saved.loadedAt, isOlderCopy: isOlderCopy || isMissingPageVendors(masterId, rows, isShared) || (!isOwnList(masterId) && isBeforeSharedPage(saved)), isUntracked: saved.isUntracked ?? saved.before === undefined }
  const before = beforeForToday(masterId, saved.before ?? {})
  return { list: { rows, before: masterId === 'sku' ? beforeWithShopAnswers(before, rows) : before }, status }
}

/* Packing and tags in today's boxes (26 Dec), Yes for a label that has a brand, and each accessory in its department (28 Dec). The rows as last read get them too, or My changes would tell of boxes nobody touched. */
const withTodaysBoxes = (masterId: string, row: MasterRow): MasterRow => {
  if (masterId === 'recipe') return withPackingBoxes(row)
  if (masterId === ACCESSORIES_ID) return withDepartment(row)
  return masterId === 'sku' ? withLabelAnswer(withTagBoxes(withPackingBoxes(row))) : row
}
const beforeForToday = (masterId: string, before: RowsBefore): RowsBefore =>
  Object.fromEntries(Object.entries(before).map(([id, was]) => [id, was && withTodaysBoxes(masterId, was)]))

/* The rows as last read get the same Yes and No as the rows of today, or My changes would tell of shops nobody touched. A row whose only change
 * was a SKU typed for the closed shop has none left. */
function beforeWithShopAnswers(before: RowsBefore, rows: MasterRow[]): RowsBefore {
  const now = new Map(rows.map((row) => [row.id, row]))
  return Object.fromEntries(Object.entries(before).map(([id, was]) => [id, was && withShopAnswers(was)] as const).filter(([id, was]) => {
    const row = now.get(id)
    return !(was && row?.typedShopSkus && isSameRow(was, row))
  }))
}

/* The shared page cannot read the ERP, so a list kept from an earlier version of the page is read again from the page itself. */
export const isBeforeSharedPage = ({ loadedAt }: Pick<SavedMaster, 'loadedAt'>, madeAt: string | undefined = import.meta.env?.VITE_SHARED_SINCE): boolean =>
  madeAt !== undefined && loadedAt < madeAt

function rowsForToday(masterId: string, saved: SavedMaster): { rows: MasterRow[]; isOlderCopy: boolean } {
  if (masterId === 'recipe') return { rows: saved.rows.map((row) => withTodaysBoxes(masterId, withRecipeColumns(row))), isOlderCopy: saved.rows.some(isOldRecipe) || (saved.shape ?? 0) < RECIPES_COMPLETE_SINCE }
  if (masterId !== 'sku') return { rows: saved.rows.map((row) => withTodaysBoxes(masterId, row)), isOlderCopy: false }
  return { rows: saved.rows.map((row) => withTodaysBoxes(masterId, withShopAnswers(withFabric2OnRuffle(withAccessoryLines(row))))), isOlderCopy: saved.shape !== COPY_SHAPE }
}

/* What to keep: an older copy stays marked as older, even after an edit, until a reload brings the missing details. */
export function copyToKeep({ rows, before }: MasterList, status: Partial<CopyStatus> & { loadedAt: string }): SavedMaster {
  return { rows, before, loadedAt: status.loadedAt, isUntracked: status.isUntracked ?? false, ...(status.isOlderCopy ? {} : { shape: COPY_SHAPE }) }
}

/* What a finished reload leaves in the store: the fresh rows, or the stored copy when it was saved into since the read began. */
export const replacedUnlessChanged = (stored: SavedMaster | undefined, fresh: SavedMaster, stampAtStart: string | undefined): SavedMaster =>
  (stored && stored.stamp !== stampAtStart ? stored : fresh)

/* A picture that only points into an open page (blob:) is dead once the page closes, so it is not kept. Returns new rows. */
export function rowsForSaving(rows: MasterRow[]): MasterRow[] {
  return rows.map((row) => (row.pictures?.some(isPageOnly) ? { ...row, pictures: row.pictures.filter((p) => !isPageOnly(p)) } : row))
}
const isPageOnly = (picture: Picture) => picture.src.startsWith('blob:')

/* Each single HTML page keeps its own rows, so a newer page never opens on the rows of an older one. A list that did not come with
 * the page has only the rows put in here, so every newer page opens on those (Ravi, 25 Dec). */
export const databaseOf = (masterId: string, { pageStamp = import.meta.env?.VITE_PAGE_STAMP ?? '', isShared = isSharedCopy } = {}): string =>
  `erp2-masters${isKeptHereOnly(masterId, isShared) ? '' : pageStamp}`
const STORE = 'masters'

function openDatabase(name: string): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(name, 1)
    request.onupgradeneeded = () => request.result.createObjectStore(STORE)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

/* Runs one piece of work and is done only once the browser has really stored it: a full disk shows up at the very end. */
async function onStore<T>(masterId: string, mode: IDBTransactionMode, work: (store: IDBObjectStore, done: (result: T) => void) => void): Promise<T> {
  const db = await openDatabase(databaseOf(masterId))
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction(STORE, mode)
      let result: T
      transaction.oncomplete = () => resolve(result)
      transaction.onerror = () => reject(transaction.error)
      transaction.onabort = () => reject(transaction.error ?? new Error('The browser stopped the save.'))
      work(transaction.objectStore(STORE), (found) => { result = found })
    })
  } finally {
    db.close()
  }
}

/* A browser short of space clears what its pages keep, changes included, unless it was asked not to (Ravi, 25 Dec). Asked once a visit, at the
 * first change kept; a browser that says no keeps things as before, so it only leaves a console line. */
let isAskedToStay = false
export async function askToStay(storage: Partial<Pick<StorageManager, 'persist'>> | undefined): Promise<void> {
  if (isAskedToStay || !storage?.persist) return
  isAskedToStay = true
  try {
    if (!(await storage.persist())) console.warn('This browser may clear the lists kept on this PC when it runs out of space.')
  } catch (error) {
    console.warn('This browser could not be asked to keep the lists on this PC.', error)
  }
}

const readyToKeep = (saved: SavedMaster): SavedMaster => ({ ...saved, rows: rowsForSaving(saved.rows) })

export const browserMasterCache: MasterCache = {
  read: (masterId) => onStore<SavedMaster | undefined>(masterId, 'readonly', (store, done) => {
    const request = store.get(masterId)
    request.onsuccess = () => done(request.result as SavedMaster | undefined)
  }),
  write: (masterId, saved) => onStore<void>(masterId, 'readwrite', (store) => { store.put(readyToKeep(saved), masterId) }),
  update: (masterId, change) => onStore<SavedMaster>(masterId, 'readwrite', (store, done) => {
    const request = store.get(masterId)
    request.onsuccess = () => {
      const next = readyToKeep(change(request.result as SavedMaster | undefined))
      store.put(next, masterId)
      done(next)
    }
  }),
}
