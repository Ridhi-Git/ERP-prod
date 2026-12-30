/*
 * One list's page: its bar, its table with the side panel, and the windows opened from them. Every
 * save goes through `keep` below, which says where it was kept and offers Undo.
 *
 * Errors: a change this PC could not keep is never called saved: MastersPage says so in red. Rows cannot be added
 * or changed before the list has been read, as they could not be checked or kept. Inside the ERP nothing is called saved until
 * the ERP has taken it, a card or window keeps what was typed until then, and a person without the right is told why.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Button } from '@astryxdesign/core/Button'
import { Icon } from '@astryxdesign/core/Icon'
import { EmptyState } from '@astryxdesign/core/EmptyState'
import { useToast } from '@astryxdesign/core/Toast'
import { VisuallyHidden } from '@astryxdesign/core/VisuallyHidden'
import { AskDialog } from '../parts/AskDialog'
import { BulkEditWindow } from '../../sku/bulk-edit/BulkEditWindow'
import { canOpenBulkEdit, rowsAfterBulkEdit, savedWhere } from '../../sku/bulk-edit/bulkTables'
import { withDesignPrinters } from '../../sku/designPrinter'
import { ChangesDialog } from '../changes/ChangesDialog'
import { readHiddenColumns, saveHiddenColumns } from './columnChoice'
import { csvText, downloadCsv, downloadMasterForExcel } from '../excel/excelFile'
import { ImportDialog } from '../excel/ImportDialog'
import { usedCodeOnCard } from '../../sku/sku-codes/freeSkus'
import { noRowsText } from '../loading/loadNotices'
import { MasterBar } from './MasterBar'
import type { ListIntro } from './MasterBar'
import { formNotes } from '../masterChecks'
import { lastingMemory } from '../../../../shared/browserMemory'
import type { KnownLists } from '../masterChecks'
import { emptyTableText, NO_FILTERS, rowsPassingFilters, rowsToShow } from './masterFilters'
import { MasterForm } from '../card/MasterForm'
import type { Master, MasterRow } from '../masterShape'
import { addButtonLabel, rowNameOf } from '../masterShape'
import { withStateOnMany } from './manyRows'
import { withBucketDate } from '../../sku/skuMaster'
import { indiaToday } from '../masterRules'
import { MasterRowsTable } from './MasterRowsTable'
import type { OpenList } from '../../MastersPage'
import { ROOM_FOR_PANEL } from './masterViews'
import type { MasterView } from './masterViews'
import { listsWithOldName, nameChangesOf, newNamesText, oldNamesLeft, withNewNames } from '../changes/nameChanges'
import type { NameChange } from '../changes/nameChanges'
import { OldNamesDialog } from '../changes/OldNamesDialog'
import { productOf, productsWithoutRecipe, recipeFromSkus } from '../../recipe/recipes'
import { RecipeGapsDialog } from '../../recipe/RecipeGapsDialog'
import { changeCountText, changedRowsOf, changesToTell, changeLines, doneTogether, isEmptySave, undoneText, undoOf, undoToLastRead, withEditsOf } from '../changes/rowChanges'
import type { DoneSave, MasterList, RowEdit, RowSave } from '../changes/rowChanges'
import { canCopyRow, copyOfRow, linksFrom } from './rowLinks'
import { RowPanel } from './RowPanel'
import { SkuCodesPanel } from '../../sku/sku-codes/SkuCodesPanel'
import { writtenAlike } from '../../sku/spellings/spellings'
import { SpellingsDialog } from '../../sku/spellings/SpellingsDialog'
import { TickedRows } from './TickedRows'
import { isLiveMaster } from '../loading/useMasterLoader'
import type { LoadStatus } from '../loading/useMasterLoader'
import { erpHost, IN_ERP } from '../../../../../database/erpHost'
import { editRefusal, isSavedInErp } from '../../../../../database/masters/erpStore'
import type { SkuActionId } from '../../../../../database/erpHost'
import { SkuActionDialog } from '../../sku/actions/SkuActionDialog'
import { isSkuAction } from '../../sku/actions/skuActions'

/* wide enough for the table and its side panel; matches where index.css lays the panel over the table */
const UNDO_SHOWS_MS = 10_000

/* What can stand open over or in place of the table; one at a time. */
export type ListWindow = 'new' | 'recipeGaps' | 'spellings' | 'changes' | 'skuCodes' | 'askReload' | 'bulkEdit' | 'bulkEditTicked' | 'bulkEditNew' | SkuActionId

/* Saves in any of the lists, as a new name can change rows of another one, and answers whether this PC kept it. */
type SaveInList = (masterId: string, change: RowSave | RowEdit) => Promise<boolean>

export function MasterTable({ master, known, list, intro, view, onView, startWindow, onStarted, onSave, onDelete, loadStatus, onReload, onOpenList, onBack }: {
  master: Master
  known: KnownLists
  list: MasterList
  intro?: ListIntro
  view: MasterView
  onView: (part: Partial<MasterView>) => void
  /* the window a To do line asked for; `onStarted` forgets it, so it does not open again next time */
  startWindow?: ListWindow
  onStarted: () => void
  onSave: SaveInList
  /* takes a row out of the ERP, for a list saved there */
  onDelete: (row: MasterRow) => Promise<boolean>
  loadStatus: LoadStatus
  onReload: () => void
  onOpenList: OpenList
  onBack: () => void
}) {
  const { rows } = list
  const changedHere = changesToTell(master.id, list.before)
  const { search, showing, filters } = view
  const [open, setOpen] = useState<ListWindow | undefined>(startWindow)
  const [editing, setEditing] = useState<MasterRow | 'new' | null>(null)
  const [deletingId, setDeletingId] = useState<string | undefined>()
  const [filledSheet, setFilledSheet] = useState<File | undefined>()
  const [hiddenColumns, setHiddenColumns] = useState(() => readHiddenColumns(master, lastingMemory))
  const closeWindow = useCallback(() => setOpen(undefined), [])
  // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the list opens
  useEffect(onStarted, [])

  const isLive = isLiveMaster(master)
  const isInErp = isSavedInErp(master.id)
  const host = erpHost()
  const refusal = host && editRefusal(host.user.rights, master.id)
  const canEdit = canOpenBulkEdit(isLive, loadStatus) && !refusal
  const where = isInErp ? IN_ERP : savedWhere(isLive)
  const { keep, keepAsItIs, say, isSaving } = useKeep({ master, rows, where, onSave })
  /* what closes a card or window runs once the ERP has taken the save; the copy on this PC shows a change at once */
  const onceTaken = (isKept: Promise<boolean>, close: () => void) => {
    if (!isInErp) return close()
    void isKept.then((isTaken) => { if (isTaken) close() })
  }
  const [renamed, setRenamed] = useState<{ changes: NameChange[]; done: DoneSave } | undefined>()
  const oldNames = useMemo(() => (renamed ? oldNamesLeft(master.id, renamed.changes, known.rowsOf) : []), [renamed, master.id, known])

  const found = useMemo(() => rowsToShow(master, rows, search, showing), [master, rows, search, showing])
  const shown = useMemo(() => rowsPassingFilters(master, found, filters), [master, found, filters])
  const picksKey = JSON.stringify([search, showing, filters])
  const [ticks, setTicks] = useState<{ picksKey: string; ids: Set<string> }>({ picksKey, ids: new Set() })
  /* other picks show other rows, and a row nobody can see must not be changed with the rest */
  const tickedIds = ticks.picksKey === picksKey ? ticks.ids : NOTHING_TICKED
  const ticked = shown.filter((row) => tickedIds.has(row.id))
  const tick = (ids: Set<string>) => setTicks({ picksKey, ids })

  /* a master with pictures starts with its first row open, so the page opens on a photo and not on a bare list;
   * once sorted, the first row of the list is no longer the first in the table */
  const opensFirst = view.openId === undefined && view.sort.length === 0 && master.hasPictures && window.matchMedia(ROOM_FOR_PANEL).matches
  const openRow = opensFirst ? shown[0] : rows.find((row) => row.id === view.openId)

  const usedCode = useMemo(() => (master.id === 'sku' ? usedCodeOnCard(rows) : undefined), [master, rows])
  /* the row as it is now, not as it was when the question opened: another tab may have saved it since */
  const deleting = rows.find((row) => row.id === deletingId)
  const cardProblems = (row: MasterRow): Record<string, string> => {
    const says = usedCode?.(row)
    return says ? { sku: says } : {}
  }
  const saveForm = (typed: MasterRow) => {
    const now = rows.find((r) => r.id === typed.id)
    /* a deleted row that a new one brings back is there already */
    const isNew = now === undefined || (!now.isActive && editing === 'new')
    const row = now && editing && editing !== 'new' ? withEditsOf(editing, typed, now) : typed
    const { done, isKept } = keep({ put: [row], remove: [] }, isNew ? 'Added' : 'Changed')
    const changes = now ? nameChangesOf(master.id, { before: now, after: row }, rows) : []
    const rowsAfter = rows.map((r) => (r.id === row.id ? row : r))
    const isOldNameLeft = oldNamesLeft(master.id, changes, { ...known.rowsOf, [master.id]: rowsAfter }).length > 0
    onceTaken(isKept, () => {
      setEditing(null)
      closeWindow()
      if (isNew && !isInErp) onView({ openId: row.id })
      setRenamed(isOldNameLeft ? { changes, done } : undefined)
    })
  }
  const deleteRow = async (row: MasterRow) => {
    if (!isInErp) return void setIsActive(row, false)
    if (await onDelete(row)) say(`Deleted ${rowNameOf(master, row)} ${where}.`)
  }

  /* the rows of this list are undone together with the new name; those of the other lists in their own My changes */
  const changeOldNames = async (changes: NameChange[], first: DoneSave) => {
    setRenamed(undefined)
    const done = doneTogether(first, { rows, save: withNewNames(master.id, rows, changes) })
    const kept = await Promise.all(listsWithOldName(oldNames).map((id) => onSave(id, (now) => withNewNames(id, now, changes))))
    if (kept.every(Boolean)) say(newNamesText(master.id, oldNames, where), done)
  }

  if (open === 'skuCodes') {
    return (
      <div className="erp-master-table-page">
        <SkuCodesPanel master={master} skus={rows} savedWhere={where} onBack={closeWindow}
          inErp={isInErp ? { rows: known.rowsOf['base-codes'], isRefused: !canEdit, save: (save) => onSave('base-codes', save) } : undefined}
          onAdd={(added, colour) => keep({ put: added, remove: [] }, `Added ${added.length.toLocaleString('en-IN')} SKUs of ${colour}`)} />
      </div>
    )
  }

  const setIsActive = (row: MasterRow, isActive: boolean) => keep(withStateOnMany([row], isActive), `${isActive ? 'Brought back' : 'Deleted'} ${rowNameOf(master, row)}`)
  const undoChanges = (back: RowSave) => keepAsItIs(back, undoneText(back))
  const askReload = () => (loadStatus.isUntracked || Object.keys(list.before).length > 0 ? setOpen('askReload') : onReload())
  const downloadChanges = () => downloadCsv(`${master.name} changes ${indiaToday()}.csv`, csvText(changeLines(master, list)))
  const showOnly = (tickId: string) => onOpenList('sku', { view: { filters: { ...NO_FILTERS, ticks: [tickId] } } })
  const empty = rows.length === 0 ? noRowsText(loadStatus, master.name, addButtonLabel(master))
    : { title: 'No rows match', description: emptyTableText(master, rows, { search, showing, filters }) }
  const only = open === 'bulkEditTicked' ? withSameCode(rows, ticked) : undefined

  return (
    <div className="erp-master-table-page">
      <MasterBar
        master={master}
        intro={intro}
        status={loadStatus}
        canEdit={canEdit}
        rows={{ found, shown }}
        hasRows={rows.length > 0}
        changes={changeCountText(changedHere)}
        picks={{ search, onSearch: (typed) => onView({ search: typed }), filters, onFilters: (picked) => onView({ filters: picked }),
          hiddenColumns, onHiddenColumns: (hidden) => { setHiddenColumns(hidden); saveHiddenColumns(master, hidden, lastingMemory) },
          showing, onShowing: (picked) => onView({ showing: picked }) }}
        work={{ onAdd: () => setEditing('new'), onOpen: setOpen, onDownload: () => downloadMasterForExcel(master, shown, indiaToday()), onImport: setFilledSheet, onReload: askReload, onBack }}
      />
      <VisuallyHidden><span role="status">{`${shown.length.toLocaleString('en-IN')} rows shown`}</span></VisuallyHidden>
      {refusal && <p className="erp-form-problem" role="note">{refusal}</p>}

      <TickedRows master={master} ticked={ticked} shownCount={shown.length} canEdit={canEdit}
        onTickAll={() => tick(new Set(shown.map((row) => row.id)))} onUntick={() => tick(new Set())} onSave={keep}
        onBulkEdit={master.menus ? () => setOpen('bulkEditTicked') : undefined} onDownload={() => downloadMasterForExcel(master, ticked, indiaToday())} />

      <div className="erp-master-work">
        <div className="erp-master-table">
          {/* the message stands in the table's place, not inside it: in a wide master it would sit off screen to the right */}
          {shown.length === 0 && <EmptyState icon={<Icon icon={master.icon} size="lg" color="secondary" />} headingLevel={2} {...empty} />}
          {shown.length > 0 && (
            <MasterRowsTable master={master} rows={shown} openId={openRow?.id} onOpen={(row) => onView({ openId: row.id })}
              hiddenColumns={hiddenColumns} pageResetKey={picksKey} sorting={{ sort: view.sort, onSort: (sort) => onView({ sort }) }}
              ticking={{ ids: tickedIds, onTick: tick }} changedIds={changedHere} />
          )}
        </div>
        {openRow && (
          <RowPanel master={master} row={openRow} rows={rows} isOpenedByUser={!opensFirst} canEdit={canEdit}
            isChanged={openRow.id in changedHere} isHidden={!shown.includes(openRow)} links={linksFrom(master, openRow, known)}
            onOpen={(row) => onView({ openId: row.id })} onEdit={setEditing} onOpenLink={({ masterId, filters: picked }) => onOpenList(masterId, { view: { filters: picked } })}
            onCopy={canCopyRow(master) ? () => setEditing(copyOfRow(master, openRow)) : undefined}
            {...(master.deleting && { onDelete: () => setDeletingId(openRow.id), onBringBack: () => setIsActive(openRow, true) })} onClose={() => onView({ openId: null })} />
        )}
      </div>

      {/* a new row asked for from the front page waits until the list is up */}
      <MasterForm master={master} editing={editing ?? (open === 'new' && canEdit ? 'new' : null)} rows={rows} notesOf={(row) => formNotes(master, row, known.rowsOf)} moreProblemsOf={cardProblems}
        onSave={saveForm} isSaving={isSaving} onClose={() => { setEditing(null); if (open === 'new') closeWindow() }} />
      {filledSheet && (
        <ImportDialog master={master} rows={rows} file={filledSheet} savedWhere={where} isKept={isLive} onClose={() => setFilledSheet(undefined)}
          onSave={(save, said) => onceTaken(keep(save, `Imported ${said}`).isKept, () => setFilledSheet(undefined))} />
      )}
      {renamed && oldNames.length > 0 && (
        <OldNamesDialog oldNames={oldNames} onLeave={() => setRenamed(undefined)} onChange={() => void changeOldNames(renamed.changes, renamed.done)} />
      )}
      {open === 'recipeGaps' && (
        <RecipeGapsDialog products={known.products && productsWithoutRecipe(known.products, rows)} onAdd={(product) => { closeWindow(); setEditing(recipeFromSkus(product)) }}
          unplaced={(known.rowsOf.sku ?? []).filter((sku) => sku.isActive && productOf(sku) === '').length} onShowUnplaced={() => showOnly('noProduct')} onClose={closeWindow} />
      )}
      {open === 'spellings' && canEdit && <SpellingsDialog rows={rows} onClose={closeWindow} onChoose={(group, spelling) => keep(writtenAlike(rows, group, spelling), `Written “${spelling}”`)} />}
      {open && isSkuAction(open) && <SkuActionDialog key={open} id={open} skus={(ticked.length > 0 ? ticked : shown).map((row) => String(row.values.sku ?? ''))} onClose={closeWindow} onSaved={onReload} />}
      {open === 'changes' && <ChangesDialog master={master} list={list} onUndo={(ids) => undoChanges(undoToLastRead(list.before, ids))} onDownload={downloadChanges} onClose={closeWindow} />}
      {master.deleting && deleting && (
        <AskDialog title={`Delete ${rowNameOf(master, deleting)}?`} isOpen backLabel={`Keep this ${master.deleting.word}`} onBack={() => setDeletingId(undefined)} goLabel={`Delete ${master.deleting.word}`}
          onGo={() => { setDeletingId(undefined); void deleteRow(deleting) }}>
          {master.deleting.whatHappens(deleting, known.rowsOf)}
        </AskDialog>
      )}
      <AskDialog title="Reload and lose your changes?" isOpen={open === 'askReload'} backLabel="Keep my changes" onBack={closeWindow} goLabel="Reload" onGo={() => { closeWindow(); onReload() }}>
        <ReloadQuestion changes={changeCountText(list.before)} isUntracked={loadStatus.isUntracked === true} onDownload={downloadChanges} />
      </AskDialog>
      {(open === 'bulkEdit' || open === 'bulkEditTicked' || open === 'bulkEditNew') && (
        <BulkEditWindow master={master} rows={rows} only={only} startsOnNew={open === 'bulkEditNew'} savedWhere={where} onClose={closeWindow}
          onSave={(review, saving, openedMaster) => onceTaken(keep(changedRowsOf(rows, rowsAfterBulkEdit(openedMaster, rows, review)), `Saved ${saving}`).isKept, closeWindow)} />
      )}
    </div>
  )
}

const NOTHING_TICKED = new Set<string>()

/* What a save of SKUs brings along by itself. */
function completedSkus(save: RowSave, rows: MasterRow[]): RowSave {
  const known = new Map(rows.map((row) => [row.id, row]))
  const dated = save.put.map((row) => withBucketDate(known.get(row.id), row, indiaToday()))
  return { ...save, put: withDesignPrinters(dated, rows) }
}

/* A change goes by the SKU code, so a row sharing its code with a ticked one is on the sheet too. */
function withSameCode(rows: MasterRow[], ticked: MasterRow[]): MasterRow[] {
  const codes = new Set(ticked.map((row) => row.values.sku))
  return rows.filter((row) => codes.has(row.values.sku))
}

function ReloadQuestion({ changes, isUntracked, onDownload }: { changes: string; isUntracked: boolean; onDownload: () => void }) {
  return (
    <div className="erp-change-column">
      {changes && <p>{`Your changes on this PC (${changes}) are replaced by what the ERP says.`}</p>}
      {isUntracked && <p>This list may also hold changes made before today, which cannot be listed. If you made none, press Reload.</p>}
      {changes && <Button label="Download my changes first" className="erp-button-excel" onClick={onDownload} />}
    </div>
  )
}

/* Saves, then says so with an Undo (the ERP keeps its own history, so there none is offered); a new bucket starts its three months, and a SKU gets its design's printer. */
function useKeep({ master, rows, where, onSave }: { master: Master; rows: MasterRow[]; where: string; onSave: SaveInList }) {
  const toast = useToast()
  const latestRows = useRef(rows)
  useEffect(() => { latestRows.current = rows }, [rows])

  const isInErp = where === IN_ERP
  const [savesOnTheWay, setSavesOnTheWay] = useState(0)
  const say = (body: string, done?: DoneSave) => {
    const dismiss = toast({
      body,
      uniqueID: 'master-save',
      autoHideDuration: UNDO_SHOWS_MS,
      ...(done && !isInErp && { endContent: <Button label="Undo" variant="secondary" size="sm" onClick={() => { dismiss(); undo(done) }} /> }),
    })
  }
  const saveAndSay = async (change: RowSave | RowEdit, said: string, done: DoneSave): Promise<boolean> => {
    setSavesOnTheWay((count) => count + 1)
    const isKept = await onSave(master.id, change)
    setSavesOnTheWay((count) => count - 1)
    if (isKept) say(isInErp ? `${said} ${where}.` : `${said} ${where}. The live ERP is not changed.`, done)
    return isKept
  }
  /* worked out when it is pressed: the same rows may have been changed again since, here or in another tab */
  const undo = (done: DoneSave) => {
    const now = latestRows.current
    const back = undoOf(done, now)
    if (!isEmptySave(back)) void saveAndSay((stored) => undoOf(done, stored), undoneText(back), { rows: now, save: back })
  }
  const keepAsItIs = (save: RowSave, said: string) => {
    const done: DoneSave = { rows, save }
    return { done, isKept: isEmptySave(save) ? Promise.resolve(true) : saveAndSay(save, said, done) }
  }
  const keep = (save: RowSave, said: string) => keepAsItIs(master.id === 'sku' ? completedSkus(save, rows) : save, said)
  return { keep, keepAsItIs, say, isSaving: isInErp && savesOnTheWay > 0 }
}
