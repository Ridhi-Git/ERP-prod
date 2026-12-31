/*
 * One person's reading and saving of the ERP's lists while the page is open (Ravi, 30 Dec). A list on screen changes only once the
 * ERP has taken the change: it is then read again, so what shows is what the ERP holds. Saves go one after the other, and the same
 * save asked twice (a double press) is made once.
 *
 * Errors: nothing throws. A save or delete the ERP did not take is told through `failed`, naming the SKU or row, and answers false.
 * A list that cannot be read keeps the rows it had and says why in its status.
 */
import type { MasterRow } from '../../frontend/modules/masters/shared/masterShape.ts'
import type { RowEdit, RowSave } from '../../frontend/modules/masters/shared/changes/rowChanges.ts'
import type { ErpHost } from '../erpHost.ts'
import { PartlyDone } from './erpRegister.ts'
import { deleteSkuInErp, readErpList, saveToErp } from './erpStore.ts'

export type ErpListStatus = { isLoading: boolean; isOpening?: boolean; loadedAt?: string; problem?: string }

export type ErpScreen = {
  rowsOf: (listId: string) => MasterRow[]
  show: (listId: string, rows: MasterRow[]) => void
  status: (listId: string, part: ErpListStatus) => void
  failed: (message: string) => void
  note: (message: string) => void
}

export type ErpSession = {
  read: (listId: string) => Promise<void>
  save: (listId: string, asked: RowSave | RowEdit) => Promise<boolean>
  deleteSku: (row: MasterRow) => Promise<boolean>
}

export function erpSession(host: ErpHost, screen: ErpScreen): ErpSession {
  const once = oneAtATime()
  const read = async (listId: string): Promise<void> => {
    screen.status(listId, { isLoading: true, isOpening: false, problem: undefined })
    try {
      screen.show(listId, await readErpList(host, listId))
      screen.status(listId, { isLoading: false, loadedAt: new Date().toISOString() })
    } catch (error) {
      console.warn(`${listId}: reading it from the ERP failed.`, error)
      screen.status(listId, { isLoading: false, problem: `The ERP could not be read: ${reasonOf(error)}` })
    }
  }
  /* answers whether the ERP took it; then the list is read again */
  const take = async (listId: string, notTaken: string, write: () => Promise<void>): Promise<boolean> => {
    try {
      await write()
    } catch (error) {
      console.warn(`${listId}: ${notTaken}`, error)
      screen.failed(`${notTaken} ${reasonOf(error)}`)
      if (error instanceof PartlyDone) await read(listId)
      return false
    }
    await read(listId)
    return true
  }

  const save = (listId: string, asked: RowSave | RowEdit): Promise<boolean> => {
    /* the rows as the person saw them: only what they changed is written, whatever the ERP says by the time it is their turn */
    const before = screen.rowsOf(listId)
    const change = typeof asked === 'function' ? asked(before) : asked
    return once(fingerprint(listId, before, change), () => take(listId, 'Not saved in the ERP.', async () => {
      if (change.remove.length > 0) throw new Error('Rows of this list cannot be removed from here.')
      const saved = await saveToErp(host, listId, { before, put: change.put })
      if (saved.note) screen.note(saved.note)
      for (const other of saved.alsoChanged ?? []) await read(other)
      /* a saved BOM may have filled boxes of its SKUs */
      if (listId === 'recipe' && host.fillSkusFromRecipes) await read('sku')
    }))
  }

  const deleteSku = (row: MasterRow): Promise<boolean> =>
    once(`delete ${row.id}`, () => take('sku', 'Not deleted.', async () => { await deleteSkuInErp(host, row) }))

  return { read, save, deleteSku }
}

const reasonOf = (error: unknown): string => (error instanceof Error && error.message ? error.message : 'the ERP gave no reason.')

/* One write after the other; a second asking of the same one, while the first still runs, gets the first's answer. */
function oneAtATime() {
  const running = new Map<string, Promise<boolean>>()
  let last: Promise<unknown> = Promise.resolve()
  return (name: string, work: () => Promise<boolean>): Promise<boolean> => {
    const same = running.get(name)
    if (same) return same
    const next = last.then(work).finally(() => running.delete(name))
    running.set(name, next)
    last = next
    return next
  }
}

/* A new row gets a fresh id each time it is made, so the id is left out: the same new SKU twice is one save. */
function fingerprint(listId: string, before: MasterRow[], { put, remove }: RowSave): string {
  const known = new Set(before.map((row) => row.id))
  return JSON.stringify([listId, put.map((row) => (known.has(row.id) ? row : { ...row, id: '' })), remove])
}
