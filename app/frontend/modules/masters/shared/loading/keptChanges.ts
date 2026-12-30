/*
 * Getting a change, or a list just read, into this PC's store when the store may be full (24 Dec). What
 * could not be kept waits, and goes along with the next save: before, the next save that worked made
 * the page say all was well while the earlier change was gone after a refresh.
 *
 * Errors: nothing throws. A store that refuses is a console line, and the answer says what still waits,
 * so the page can tell the person.
 */
import { withDesignPrinters } from '../../sku/designPrinter.ts'
import type { MasterRow } from '../masterShape.ts'
import type { MasterCache, SavedMaster } from '../../../../../database/masters/masterCache.ts'
import { openedCopy, replacedUnlessChanged } from '../../../../../database/masters/masterCache.ts'
import type { MasterList, RowEdit, RowSave } from '../changes/rowChanges.ts'
import { isEmptySave, listAfterSave, savesTogether, withEditsOf, withoutRowsOf } from '../changes/rowChanges.ts'

/* ==== KEEPING A CHANGE ==== */

/* A change on its way: `change` is what it did to the rows on screen, `edit` works it out afresh on the stored rows. */
export type ChangeToKeep = { listId: string; change: RowSave; edit: RowEdit; waiting?: RowSave }
/* `saved` is there when the change was kept; `waiting` holds what this PC still has not kept. */
export type KeptChange = { saved?: SavedMaster; waiting?: RowSave }
/* Puts edits on the stored rows in one step, in this order. */
export type WriteEdits = (edits: RowEdit[]) => Promise<SavedMaster>

export async function keepChange({ listId, change, edit, waiting }: ChangeToKeep, write: WriteEdits): Promise<KeptChange> {
  const keep = (edits: RowEdit[]) => savedOrRefused(listId, () => write(edits))
  if (!waiting) {
    const saved = await keep([edit])
    return saved ? { saved } : { waiting: change }
  }
  const saved = await keep([() => waiting, edit])
  if (saved) return { saved }
  const all = savesTogether(waiting, change)
  if (isEmptySave(change)) return { waiting: all }
  /* the new change may be small enough to fit alone; its rows already hold what waited for them */
  const savedAlone = await keep([() => change])
  if (!savedAlone) return { waiting: all }
  const left = withoutRowsOf(waiting, change)
  return { saved: savedAlone, ...(!isEmptySave(left) && { waiting: left }) }
}

async function savedOrRefused(listId: string, write: () => Promise<SavedMaster>): Promise<SavedMaster | undefined> {
  try {
    return await write()
  } catch (error) {
    console.warn(`${listId}: a change could not be kept on this PC.`, error)
    return undefined
  }
}

export const listAfterEdits = (list: MasterList, edits: RowEdit[]): MasterList =>
  edits.reduce((now, edit) => listAfterSave(now, edit(now.rows)), list)

/* ==== KEEPING A LIST JUST READ ==== */

/* The rows just read with this PC's own changes put back on them, box by box, so a list can be read again without asking. */
export function withChangesKept(listId: string, fresh: MasterRow[], { rows, before }: MasterList): MasterList {
  const freshById = new Map(fresh.map((row) => [row.id, row]))
  const changed = rows.filter((row) => row.id in before).map((row) => {
    const [original, now] = [before[row.id], freshById.get(row.id)]
    return original && now ? withEditsOf(original, row, now) : row
  })
  const put = listId === 'sku' ? withDesignPrinters(changed, fresh) : changed
  return listAfterSave({ rows: fresh, before: {} }, { put, remove: [] })
}

/* A list that was read but found no room: the store still holds the copy it should have replaced. */
export type UnkeptRead = { fresh: SavedMaster; stampAtStart?: string }

/* The rows just read take the kept copy's place, unless someone saved into it since the read began. */
export async function keepRead(cache: Pick<MasterCache, 'update'>, id: string, { fresh, stampAtStart }: UnkeptRead): Promise<{ saved: SavedMaster; isKept: boolean }> {
  try {
    return { saved: await cache.update(id, (stored) => replacedUnlessChanged(stored, fresh, stampAtStart)), isKept: true }
  } catch (error) {
    console.warn(`${id}: the list just read could not be kept on this PC.`, error)
    return { saved: fresh, isKept: false }
  }
}

/* Whether the store still holds the very copy that the unkept read was to replace: then a save goes on the rows on screen. */
export const isReplacedCopy = (stored: SavedMaster | undefined, unkept: UnkeptRead | undefined): boolean =>
  unkept !== undefined && stored?.stamp === unkept.stampAtStart

export const statusOfRead = (id: string, { fresh }: UnkeptRead) => openedCopy(id, fresh).status
