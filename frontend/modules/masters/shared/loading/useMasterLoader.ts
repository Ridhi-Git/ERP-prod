/*
 * The rows of every list on this screen (Ravi, 21 Dec): the copy kept on this PC first, so a list
 * opens at once, and its source (Supabase, or the private file for Vendors) only when this PC has no
 * copy, its copy is from before new details were added, or "Reload" is pressed. A save changes only its own rows in the kept copy, so two open tabs add
 * to each other's work instead of writing over it (24 Dec); the other tab then shows it too.
 *
 * A reload takes a moment: if anything was saved here or in another tab meanwhile, that stays and the
 * reload is asked for again.
 *
 * Errors: a failed read leaves the rows as they were and puts the reason in `status.problem`. A kept
 * copy that cannot be opened is said so and never replaced by itself: it may hold changes. A save that
 * could not be kept answers false and waits in `waiting` for the next save or "Try again" (keptChanges.ts);
 * `unkeptIds` names those lists, and the page says so in red until none is left. When the list is read
 * again or another tab's copy comes up, what waited is dropped: kept later, it would bring old rows back.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import type { Master, MasterRow } from '../masterShape'
import { LIVE_MASTER_IDS, loadLiveRows } from '../../../../../database/masters/liveData'
import type { FetchLike, LiveConfig } from '../../../../../database/masters/liveData'
import { isSharedCopy, KEPT_LIST_IDS, loadSharedRows, isKeptHereOnly } from '../../../../../database/masters/sharedCopy'
import { isOwnList, OWN_LIST_IDS, startingRows } from '../../../../../database/masters/ownLists'
import { isReplacedCopy, keepChange, keepRead, listAfterEdits, statusOfRead, withChangesKept } from './keptChanges'
import type { ChangeToKeep, UnkeptRead } from './keptChanges'
import { askToStay, browserMasterCache, copyToKeep, openedCopy } from '../../../../../database/masters/masterCache'
import type { SavedMaster } from '../../../../../database/masters/masterCache'
import { isEmptySave, listAfterSave } from '../changes/rowChanges'
import type { MasterList, RowEdit, RowSave } from '../changes/rowChanges'
import { useToast } from '@astryxdesign/core/Toast'
import { erpHost } from '../../../../../database/erpHost'
import { ERP_LIST_IDS, isSavedInErp } from '../../../../../database/masters/erpStore'
import { erpSession } from '../../../../../database/masters/erpSession'
import type { ErpSession } from '../../../../../database/masters/erpSession'

/* `isOlderCopy`: the rows come from a copy kept before new details were added, such as a SKU's accessories.
 * `isUntracked`: it may hold changes from before changes were told apart. `isOpening`: the kept copy is still coming up.
 * `isNotKept`: the rows were read, but this PC had no room to keep them. */
export type LoadStatus = { isLoading: boolean; isOpening?: boolean; loadedAt?: string; problem?: string; isOlderCopy?: boolean; isUntracked?: boolean; isNotKept?: boolean }
export type MasterLists = Record<string, MasterList>

const NO_LIST: MasterList = { rows: [], before: {} } /* one list, so a screen can tell that nothing was replaced */
const OPENING: LoadStatus = { isLoading: true, isOpening: true }
const NOTHING_NEW: RowSave = { put: [], remove: [] }

/* The database address and public key come from the private .env.local file, never from code. */
function liveConfig(): LiveConfig | undefined {
  const url = import.meta.env.VITE_SUPABASE_URL
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
  return url && key ? { url, key } : undefined
}

/* Without the private settings (a shared design copy, for example) a master is a plain design page. */
export const isLiveMaster = (master: Pick<Master, 'id'>) => isSavedInErp(master.id) || isOwnList(master.id) || (LIST_IDS.includes(master.id) && rowsReader() !== undefined)

/* Where the lists of this page come from: files beside it in the shared copy, the live ERP on this PC. */
const LIST_IDS = isSharedCopy ? KEPT_LIST_IDS : LIVE_MASTER_IDS
type RowsReader = (masterId: string, fetchFn: FetchLike) => ReturnType<typeof loadLiveRows>
function rowsReader(): RowsReader | undefined {
  if (isSharedCopy) return loadSharedRows
  const config = liveConfig()
  return config && ((masterId, fetchFn) => loadLiveRows(masterId, config, fetchFn))
}

/* Kept while the tab is open, not with the page: leaving Masters and coming back must not lose what still waits, nor let an old "Try again"
 * write over a newer change (24 Dec). `seenStamps`: which version of each kept copy this tab shows. */
const waiting: { current: Record<string, RowSave | undefined> } = { current: {} }
const seenStamps: { current: Record<string, string | undefined> } = { current: {} }
const idsWaiting = () => Object.keys(waiting.current).filter((id) => waiting.current[id])

export function useMasterLoader(master: Master | undefined) {
  const [lists, setLists] = useState<MasterLists>({})
  const [statusById, setStatusById] = useState<Record<string, LoadStatus>>({})
  const [idsWithoutCopy, setIdsWithoutCopy] = useState<string[]>([])
  const latest = useRef<MasterLists>({}) /* the rows as they are now, for a save that comes before the next drawing of the page */
  const setList = (id: string, list: MasterList) => {
    latest.current = { ...latest.current, [id]: list }
    setLists(latest.current)
  }
  const setStatus = (id: string, status: LoadStatus) => setStatusById((all) => ({ ...all, [id]: status }))
  /* while a reload runs, and if it fails, the rows on screen are still the earlier ones, so what is known of them stays */
  const changeStatus = (id: string, part: Partial<LoadStatus>) => setStatusById((all) => ({ ...all, [id]: { ...(all[id] ?? { isLoading: false }), ...part } }))

  const timesReplaced = useRef<Record<string, number>>({}) /* how often a whole copy came up, which wipes a save still on its way from the screen */
  const [unkeptIds, setUnkeptIds] = useState<string[]>(idsWaiting)
  const setWaiting = (id: string, save: RowSave | undefined) => {
    waiting.current = { ...waiting.current, [id]: save }
    setUnkeptIds(idsWaiting())
  }
  const unkeptReads = useRef<Record<string, UnkeptRead | undefined>>({})

  const reading = useRef(new Set<string>()) /* another tab's save shows at once, but does not open editing while a read still runs */
  const timesReplacedOf = (id: string) => timesReplaced.current[id] ?? 0
  const showCopy = useCallback((id: string, saved: SavedMaster) => {
    const { list, status } = openedCopy(id, saved)
    seenStamps.current[id] = saved.stamp
    timesReplaced.current[id] = timesReplacedOf(id) + 1
    setList(id, list)
    setStatus(id, { isLoading: reading.current.has(id), ...status })
    setWaiting(id, undefined)
    unkeptReads.current[id] = undefined
  }, [])
  const showOtherTabsCopy = useCallback((id: string, saved: SavedMaster) => {
    if (isSavedInErp(id)) return /* the ERP's list is never replaced by a copy of this PC */
    const isAnyLost = waiting.current[id] !== undefined
    showCopy(id, saved)
    if (isAnyLost) changeStatus(id, { problem: 'Another tab saved this list, so a change that could not be kept here is gone. Look at My changes and make it again.' })
  }, [showCopy])

  /* What still waits from before the page was left goes back on the screen, on the very copy it was made on. */
  const showCopyAtOpening = useCallback((id: string, saved: SavedMaster) => {
    const left = waiting.current[id]
    if (left && saved.stamp !== seenStamps.current[id]) return showOtherTabsCopy(id, saved)
    showCopy(id, saved)
    if (!left) return
    setList(id, listAfterSave(latest.current[id], left))
    setWaiting(id, left)
  }, [showCopy, showOtherTabsCopy])

  /* Inside the ERP its lists are read from it and saved to it, never from or to the copy on this PC (Ravi, 30 Dec). */
  const toast = useToast()
  const [erp] = useState<ErpSession | undefined>(() => {
    const host = erpHost()
    return host && erpSession(host, {
      rowsOf: (listId) => latest.current[listId]?.rows ?? [],
      show: (listId, rows) => setList(listId, { rows, before: {} }),
      status: changeStatus,
      failed: (body) => { toast({ body, type: 'error', uniqueID: 'erp-failed' }) },
      note: (body) => { toast({ body, uniqueID: 'erp-note' }) },
    })
  })
  useEffect(() => {
    for (const erpId of erp ? ERP_LIST_IDS : []) void erp!.read(erpId)
  }, [erp])

  /* every live master's kept copy comes up once, for the front page's counts and To do list */
  useEffect(() => {
    /* a list of the site's own starts from its built-in rows, which are stored only once somebody changes one */
    const openWithoutCopy = (id: string) => (isOwnList(id) ? showCopyAtOpening(id, startingCopy(id)) : setIdsWithoutCopy((ids) => [...ids, id]))
    /* the rows it starts from stand in for the SKU page, but cannot be changed: a save would put them over the person's own */
    const showLocked = (id: string) => {
      setList(id, { rows: startingRows(id), before: {} })
      setStatus(id, { isLoading: false, problem: OWN_LIST_NOT_OPENED })
    }
    for (const id of [...OWN_LIST_IDS, ...(rowsReader() ? LIST_IDS : [])].filter((listId) => !isSavedInErp(listId))) {
      browserMasterCache.read(id)
        .then((saved) => (saved ? showCopyAtOpening(id, saved) : openWithoutCopy(id)))
        .catch((error: unknown) => {
          console.warn(`${id}: the copy kept on this PC could not be opened.`, error)
          if (isOwnList(id)) return showLocked(id)
          /* some phones keep nothing for a page opened from a file; its lists came with it, so they open all the same */
          if (isSharedCopy) return openWithoutCopy(id)
          setStatus(id, { isLoading: false, problem: 'The copy kept on this PC could not be opened, so nothing was replaced. Refresh the page to try again; Reload reads the list afresh.' })
        })
    }
  }, [showCopyAtOpening])

  const tellOtherTabs = useOtherTabs(showOtherTabsCopy)

  /* a read still running when the Masters page is left is dropped: finishing later, it would replace what was changed here since */
  const visit = useRef<AbortController | null>(null)
  useEffect(() => {
    const controller = new AbortController()
    visit.current = controller
    return () => controller.abort()
  }, [])

  /* `listFrom` makes the list to show out of the rows just read. `isEmptyStart`: there was nothing to read, so an empty list never takes the
   * place of a copy found after all, nor of changes still waiting. */
  const readAgain = useCallback(async (listFrom: (fresh: MasterRow[]) => MasterList, { isEmptyStart = false } = {}) => {
    const readRows = rowsReader()
    const signal = visit.current?.signal
    /* a list of the site's own has no source: reading it again would put an empty list in its place */
    if (!master || isSavedInErp(master.id) || isOwnList(master.id) || !isLiveMaster(master) || !readRows || !signal) return
    changeStatus(master.id, { isLoading: true, isOpening: false, problem: undefined })
    reading.current.add(master.id)
    try {
      const stampAtStart = isEmptyStart ? undefined : await storedStamp(master.id)
      const read = await readRows(master.id, (url, init) => fetch(url, { ...init, signal }))
      if (!read || signal.aborted) return
      const fresh = withStamp(copyToKeep(listFrom(read.rows), { loadedAt: read.copiedAt ?? new Date().toISOString() }))
      const { saved, isKept } = await keepRead(browserMasterCache, master.id, { fresh, stampAtStart })
      reading.current.delete(master.id)
      const left = isEmptyStart ? waiting.current[master.id] : undefined
      if (left && saved.stamp !== fresh.stamp) return showOtherTabsCopy(master.id, saved)
      showCopy(master.id, saved)
      if (left) {
        setList(master.id, listAfterSave(latest.current[master.id], left))
        setWaiting(master.id, left)
      }
      if (!isKept) {
        unkeptReads.current[master.id] = { fresh, stampAtStart }
        changeStatus(master.id, { isNotKept: true })
      } else if (saved.stamp === fresh.stamp) tellOtherTabs(master.id)
      else if (!isKeptHereOnly(master.id)) changeStatus(master.id, { isLoading: false, problem: 'Something was changed here while the list was being read, so the changes were kept. Press Reload again.' })
    } catch (error) {
      if (signal.aborted) return
      console.warn(`${master.name}: reading the live rows failed.`, error)
      changeStatus(master.id, { isLoading: false, problem: error instanceof Error ? error.message : 'Reading from Supabase failed.' })
    } finally {
      reading.current.delete(master.id)
    }
  }, [master, showCopy, showOtherTabsCopy, tellOtherTabs])

  const id = master?.id
  const reload = useCallback(() => (erp && id !== undefined && isSavedInErp(id) ? erp.read(id)
    : readAgain((rows) => ({ rows, before: {} }), { isEmptyStart: id !== undefined && isKeptHereOnly(id) })), [erp, id, readAgain])

  /* a master this PC has no copy of is read from its source the first time it is opened */
  const isFirstRead = id !== undefined && idsWithoutCopy.includes(id) && statusById[id] === undefined
  useEffect(() => { if (isFirstRead) void reload() }, [isFirstRead, reload])

  /* A copy from before new details were added is read again by itself, once a visit, and the changes made here stay (Ravi, 24 Dec: no more
   * "Reload needed"). Not a copy that may hold changes nobody can list, or one with a change still waiting: those would be lost. */
  const triedToComplete = useRef(new Set<string>())
  const shownStatus = id === undefined ? undefined : statusById[id]
  const canBeCompleted = shownStatus?.isOlderCopy === true && !shownStatus.isUntracked && !shownStatus.isLoading
  useEffect(() => {
    if (id === undefined || !canBeCompleted || waiting.current[id] || triedToComplete.current.has(id)) return
    triedToComplete.current.add(id)
    void readAgain((fresh) => withChangesKept(id, fresh, latest.current[id]))
  }, [id, canBeCompleted, readAgain])

  /* Puts one change, and what still waits from before, on the kept copy. */
  const keep = useCallback(async (masterId: string, { shown, timesAtStart, ...change }: Omit<ChangeToKeep, 'listId'> & { shown: MasterList; timesAtStart: number }): Promise<boolean> => {
    let isFromAnotherTab = false
    const result = await keepChange({ ...change, listId: masterId, waiting: waiting.current[masterId] }, (edits) => browserMasterCache.update(masterId, (stored) => {
      const unkeptRead = unkeptReads.current[masterId]
      const goesOnScreenRows = !stored || isReplacedCopy(stored, unkeptRead)
      isFromAnotherTab = !goesOnScreenRows && stored.stamp !== seenStamps.current[masterId]
      const shownStatus = unkeptRead ? statusOfRead(masterId, unkeptRead) : { ...statusById[masterId], loadedAt: statusById[masterId]?.loadedAt ?? '' }
      const now = goesOnScreenRows ? { list: shown, status: shownStatus } : openedCopy(masterId, stored)
      return withStamp(copyToKeep(listAfterEdits(now.list, edits), now.status))
    }))
    setWaiting(masterId, result.waiting)
    if (!result.saved) return false

    void askToStay(globalThis.navigator?.storage)
    seenStamps.current[masterId] = result.saved.stamp
    unkeptReads.current[masterId] = undefined
    changeStatus(masterId, { isNotKept: false })
    if (isFromAnotherTab || timesReplacedOf(masterId) !== timesAtStart) showOtherTabsCopy(masterId, result.saved)
    tellOtherTabs(masterId)
    return true
  }, [statusById, showOtherTabsCopy, tellOtherTabs])

  /* Shows the change at once and answers whether this PC kept it. Saves are kept one after the other, so each knows what the one before left waiting. */
  const lastSave = useRef<Promise<unknown>>(Promise.resolve())
  const save = useCallback((masterId: string, asked: RowSave | RowEdit): Promise<boolean> => {
    if (erp && isSavedInErp(masterId)) return erp.save(masterId, asked)
    const edit = typeof asked === 'function' ? asked : () => asked
    const shown = latest.current[masterId] ?? NO_LIST
    const change = edit(shown.rows)
    const timesAtStart = timesReplacedOf(masterId)
    if (!isEmptySave(change)) setList(masterId, listAfterSave(shown, change))
    if (!isLiveMaster({ id: masterId })) return Promise.resolve(true)
    const kept = lastSave.current.then(() => keep(masterId, { change, edit, shown, timesAtStart }))
    lastSave.current = kept
    return kept
  }, [erp, keep])

  /* Tries once more to keep what waits, and answers whether all of it is kept now. */
  const keepWaiting = useCallback(async (): Promise<boolean> => {
    const kept = await Promise.all(idsWaiting().map((masterId) => save(masterId, NOTHING_NEW)))
    return kept.every(Boolean)
  }, [save])

  /* the SKU page needs the shops and accessories; one that cannot be opened has said so, and its starting rows stand in */
  const areOwnListsUp = OWN_LIST_IDS.every((ownId) => isSavedInErp(ownId) || lists[ownId] !== undefined)
  const status = id === undefined || !isLiveMaster({ id }) ? { isLoading: false } : statusById[id] ?? OPENING
  const deleteSku = useCallback((row: MasterRow) => erp?.deleteSku(row) ?? Promise.resolve(false), [erp])
  return { lists, status, areOwnListsUp, statusById, idsWithoutCopy, reload, save, deleteSku, unkeptIds, keepWaiting }
}

const OWN_LIST_NOT_OPENED = 'What this PC keeps of this list could not be opened, so the list it started from is shown and cannot be changed. Nothing is lost. Refresh the page to try again.'
const startingCopy = (id: string): SavedMaster => copyToKeep({ rows: startingRows(id), before: {} }, { loadedAt: new Date().toISOString() })
const withStamp = (saved: SavedMaster): SavedMaster => ({ ...saved, stamp: crypto.randomUUID() })

/* a copy that cannot be opened has no stamp to protect: a reload is how the person gets out of that */
const storedStamp = (id: string): Promise<string | undefined> => browserMasterCache.read(id).then((saved) => saved?.stamp, () => undefined)

const CHANNEL = 'erp2-masters'

/* Undo can be pressed after Masters was left, when the page's own channel is closed. */
function tellOnce(id: string) {
  const channel = new BroadcastChannel(CHANNEL)
  channel.postMessage(id)
  channel.close()
}

/* Another tab that saves names its list here, and this one opens the new copy. */
function useOtherTabs(showCopy: (id: string, saved: SavedMaster) => void): (id: string) => void {
  const channel = useRef<BroadcastChannel | null>(null)
  useEffect(() => {
    const own = new BroadcastChannel(CHANNEL)
    channel.current = own
    own.onmessage = ({ data }: MessageEvent<string>) => {
      browserMasterCache.read(data).then((saved) => { if (saved) showCopy(data, saved) })
        .catch((error: unknown) => console.warn(`${data}: what the other tab saved could not be opened.`, error))
    }
    return () => {
      own.close()
      channel.current = null
    }
  }, [showCopy])
  return useCallback((id) => (channel.current ? channel.current.postMessage(id) : tellOnce(id)), [])
}
