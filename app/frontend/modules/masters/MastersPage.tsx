/*
 * The Masters section (Ravi, 19 Dec): a front page that says what needs doing in the lists, and a
 * page per list. This file holds what both share: the rows, what was picked on each list, and the
 * window a To do line opens. Rows are never deleted, only made inactive.
 *
 * Errors: inside the ERP (30 Dec) its lists are saved there, and a save it refuses is said in red. Otherwise, and for accessories
 * and shops, added and edited rows are kept on this PC only, and every save says so, so nobody mistakes it for a saved master.
 * What this PC could not keep is said in red for as long as that is so, whichever list is open.
 * Where each list's rows come from is in liveData.ts.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Button } from '@astryxdesign/core/Button'
import { useToast } from '@astryxdesign/core/Toast'
import { masterById, nameOfList, withOwnLists, withSkuRows } from './masterList'
import { skuWordsOf } from './word-lists/wordLists'
import { shopCountText } from './company/companyMaster'
import { CompanyCard } from './company/CompanyCard'
import { COMPANY_ID, COMPANY_PROFILE_ID } from '../../../database/masters/ownLists'
import { knownLists, withChecks } from './shared/masterChecks'
import { visitMemory } from '../../shared/browserMemory'
import type { RowsOf } from './shared/masterChecks'
import { MastersFront } from './MastersFront'
import { MasterTable } from './shared/list/MasterTable'
import type { ListWindow } from './shared/list/MasterTable'
import { FILE_NOT_SAVED } from '../../../database/masters/sharedCopy'
import { NEW_VIEW, readViews, ROOM_FOR_PANEL, saveViews, withCardsPutAway } from './shared/list/masterViews'
import type { MasterView, MasterViews } from './shared/list/masterViews'
import { useMasterLoader } from './shared/loading/useMasterLoader'
import { masterInErp } from './shared/erpMaster'
import { isSavedInErp } from '../../../database/masters/erpStore'

/* `find`: what a link from elsewhere in the ERP wants searched for on this list */
type Props = { screen: string; find?: string; onOpen: (address: string) => void }
/* Opens a list as asked: with these picks, or with a window of its own already up. */
export type OpenList = (masterId: string, asked?: { view?: Partial<MasterView>; window?: ListWindow }) => void

const NO_LIST = { rows: [], before: {} } /* one list, so a screen can tell that nothing was replaced */

export function MastersPage({ screen, find, onOpen }: Props) {
  const master = masterById(screen)
  const { lists: readLists, status, areOwnListsUp, statusById, idsWithoutCopy, reload, save, deleteSku, unkeptIds, keepWaiting } = useMasterLoader(master)
  useUnkeptNotice(unkeptIds, keepWaiting)
  useFileNotSavedNotice()
  const { views, changeView } = useViews()
  const [startWindow, setStartWindow] = useState<ListWindow | undefined>()
  useEffect(() => {
    if (find && master) changeView(master.id, { ...NEW_VIEW, search: find })
  }, [find, master, changeView])

  const lists = useMemo(() => withSkuRows(readLists), [readLists])
  const known = useMemo(() => {
    const rowsOf: RowsOf = Object.fromEntries(Object.entries(lists).map(([id, list]) => [id, list.rows]))
    return knownLists(rowsOf)
  }, [lists])
  const shownMaster = useMemo(() => {
    const checked = master && withChecks(withOwnLists(master, known.rowsOf), known)
    return checked && isSavedInErp(checked.id) ? masterInErp(checked, { words: skuWordsOf(known.rowsOf), recipes: lists.recipe?.rows ?? [] }) : checked
  }, [master, known, lists.recipe])

  const openList: OpenList = (masterId, asked) => {
    if (asked?.view) changeView(masterId, { ...NEW_VIEW, ...asked.view })
    setStartWindow(asked?.window)
    onOpen(`masters/${masterId}`)
  }

  if (!master || !shownMaster) return <MastersFront lists={lists} known={known} statusById={statusById} idsWithoutCopy={idsWithoutCopy} onOpenList={openList} />
  return (
    <MasterTable
      key={master.id} /* a fresh table per master, so one master's columns never carry into the next */
      master={shownMaster}
      known={known}
      list={lists[master.id] ?? NO_LIST}
      view={views[master.id] ?? NEW_VIEW}
      onView={(part) => changeView(master.id, part)}
      startWindow={startWindow}
      onStarted={() => setStartWindow(undefined)}
      onSave={save}
      onDelete={deleteSku}
      /* Bulk edit takes its columns when it opens, so it waits for the shops and accessories */
      loadStatus={areOwnListsUp ? status : { ...status, isLoading: true, isOpening: true }}
      intro={master.id === COMPANY_ID ? {
        card: <CompanyCard profile={lists[COMPANY_PROFILE_ID]?.rows[0]} status={statusById[COMPANY_PROFILE_ID]} onSave={save} />,
        listName: 'Shops', listNote: shopCountText(lists[COMPANY_ID]?.rows ?? []),
      } : undefined}
      onReload={() => void reload()}
      onOpenList={openList}
      onBack={() => onOpen('masters')}
    />
  )
}

/* The red message about changes this PC could not keep: it stays until they are kept, dropped or taken over by a reload. */
function useUnkeptNotice(unkeptIds: string[], keepWaiting: () => Promise<boolean>) {
  const toast = useToast()
  const dismiss = useRef<(() => void) | undefined>(undefined)
  const tryAgain = async () => {
    if (!(await keepWaiting())) return
    dismiss.current?.() /* here too, as the Masters page may have been left by now */
    toast({ body: 'Everything is kept on this PC now. The live ERP is not changed.', uniqueID: 'master-save' })
  }
  useEffect(() => {
    if (unkeptIds.length === 0) {
      dismiss.current?.()
      dismiss.current = undefined
      return
    }
    const names = unkeptIds.map((id) => nameOfList(id)).join(' and ')
    dismiss.current = toast({
      body: `A change in ${names} is on the screen but could not be kept on this PC, so a refresh loses it. Free some space and try again.`,
      type: 'error',
      uniqueID: 'master-unkept',
      endContent: <Button label="Try again" variant="secondary" size="sm" onClick={() => void tryAgain()} />,
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per save: a message the person closed must not come back by itself
  }, [unkeptIds])
}

/* On the public link a visitor without a Claude login cannot save files, so the Excel buttons say so. */
function useFileNotSavedNotice() {
  const toast = useToast()
  useEffect(() => {
    const tell = () => toast({ body: 'This link cannot save files here. Sign in to Claude, open the link again and press the button once more.', type: 'error', uniqueID: 'file-not-saved' })
    window.addEventListener(FILE_NOT_SAVED, tell)
    return () => window.removeEventListener(FILE_NOT_SAVED, tell)
  }, [toast])
}

/* The search and filters of each list, kept while the tab is open. */
function useViews() {
  const [views, setViews] = useState<MasterViews>(() => {
    const kept = readViews(visitMemory)
    return window.matchMedia(ROOM_FOR_PANEL).matches ? kept : withCardsPutAway(kept)
  })
  useEffect(() => saveViews(views, visitMemory), [views])
  const changeView = useCallback((id: string, part: Partial<MasterView>) =>
    setViews((all) => ({ ...all, [id]: { ...(all[id] ?? NEW_VIEW), ...part } })), [])
  return { views, changeView }
}
