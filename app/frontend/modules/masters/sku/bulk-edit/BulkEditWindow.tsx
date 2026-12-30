/*
 * Bulk edit: the whole SKU master as an Excel-like sheet over the page (Ravi, 23 Dec:
 * "full Excel engine", "check, then save all", "add new SKUs"). It opens the sheet,
 * shows one review of everything that would change, and hands the agreed review to the
 * page to save.
 *
 * Errors: fails loudly. A sheet that cannot open says so and nothing is changed; one
 * wrong cell stops the whole save; closing, reloading or going Back with something not
 * saved asks first.
 *
 * It is not a modal pop-up on purpose: the sheet draws its own menus beside the window,
 * and a modal would hide them. The page behind is made unreachable instead.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import type { RefObject } from 'react'
import { createPortal, flushSync } from 'react-dom'
import { Heading } from '@astryxdesign/core/Heading'
import { Button } from '@astryxdesign/core/Button'
import { Icon } from '@astryxdesign/core/Icon'
import { PlusIcon } from '@heroicons/react/24/outline'
import { holdPage } from '../../../../shared/pageHold'
import type { Master, MasterRow } from '../../shared/masterShape'
import { AskDialog } from '../../shared/parts/AskDialog'
import { bulkTables, onlyThese } from './bulkTables'
import { answerNotes } from './answerNotes'
import { loadBulkSheetCode } from './bulkSheet'
import type { BulkDoubtGroup, BulkProblem, BulkReview, BulkSheetCode, BulkTable, OpenBulkSheet } from './bulkSheet'
import { BulkReviewBody } from './BulkReviewBody'
import type { WordPut } from './BulkReviewBody'
import { counted } from '../../shared/parts/counted'
import { browserMasterCache } from '../../../../../database/masters/masterCache'
import { BASE_CODES } from '../sku-codes/skuCodes'

type Props = {
  master: Master
  rows: MasterRow[]
  /* the ticked rows, when only those are to be edited; new SKUs are added in the whole sheet */
  only?: MasterRow[]
  /* opened from Import from Excel: on the empty New SKUs sheet, ready to paste into */
  startsOnNew?: boolean
  savedWhere: string
  /* `saving` says what was agreed in words: "2 new SKUs and 5 changes in 3 SKUs" */
  /* `openedMaster`: the master as the sheet had it. Its columns may have changed since in another tab, and a change must land where it was typed. */
  onSave: (review: BulkReview, saving: string, openedMaster: Master) => void
  onClose: () => void
}
/* The sheet while it is open, with the rules that came with it. */
type OpenedSheet = { sheet: OpenBulkSheet; code: BulkSheetCode; notes: string[] }

const RECOUNT_WAIT_MS = 500 /* the running count waits until typing stops */

export function BulkEditWindow({ master, rows, only, startsOnNew = false, savedWhere, onSave, onClose }: Props) {
  const [openedRows] = useState(rows)
  const [openedMaster] = useState(master)
  const windowRef = useRef<HTMLElement>(null)
  const boxRef = useRef<HTMLDivElement>(null)
  const [message, setMessage] = useState('Opening the sheet…')
  const [isBusy, setIsBusy] = useState(false)
  const [review, setReview] = useState<BulkReview | null>(null)
  const [wordPut, setWordPut] = useState<WordPut | null>(null)
  const [leavingText, setLeavingText] = useState('')
  const isAskedToLeave = useRef(false) /* for a check that ends after the question came up: one question at a time */
  const opened = useOpenedSheet(boxRef, (keptBases) => (only ? onlyThese(bulkTables(openedMaster, openedRows), only) : bulkTables(openedMaster, openedRows, keptBases)), setMessage)

  /* A pop-up closed and the keyboard given to the sheet in one step: with a button still holding it, what is typed next is lost. */
  const backToSheet = () => {
    flushSync(() => { setReview(null); setLeavingText('') })
    isAskedToLeave.current = false
    opened?.sheet.takeKeyboard()
  }

  const addNewSkus = () => {
    if (!opened) return
    const { isThere } = opened.sheet.startNewSku()
    opened.sheet.takeKeyboard()
    setMessage(isThere ? 'Type or paste one new SKU per row. SKU, Category, Sub category, Size and Colour are needed; the rest can stay blank.' : 'The New SKUs sheet was removed. Press Ctrl+Z until it is back.')
  }

  useEffect(() => {
    if (opened && startsOnNew) addNewSkus()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the sheet is up
  }, [opened])

  /* Works every cell out afresh and gives what a save would do, or null after saying that it could not. */
  const checkSheet = async (): Promise<BulkReview | null> => {
    if (!opened) return null
    setIsBusy(true)
    setMessage('Checking…')
    try {
      await opened.sheet.settle()
      const found = opened.sheet.review()
      setMessage(opened.code.countText(found))
      return { ...found, leftOut: [...found.leftOut, ...answerNotes(openedMaster, openedRows, found)] }
    } catch (error) {
      console.error('Bulk edit could not be checked.', error)
      setMessage('The sheet could not be checked, so nothing was saved. Press Review and save again.')
      return null
    } finally {
      setIsBusy(false)
    }
  }

  const openReview = async () => {
    setWordPut(null)
    const found = await checkSheet()
    if (isAskedToLeave.current) return
    if (found) setReview(found)
    else opened?.sheet.takeKeyboard()
  }

  const showCell = (problem: BulkProblem) => {
    backToSheet()
    const isFilterCleared = opened?.sheet.goTo(problem).isFilterCleared
    setMessage(problem.say + (isFilterCleared ? ' The filter was cleared to show it.' : ''))
  }

  /* The likely word goes in every cell of the slip, and the review is worked out again. Ctrl+Z on the sheet takes it back.
   * Someone who has gone back to the sheet meanwhile is not pulled out of it, and a review that could not be worked out is not left to be saved. */
  const putWordRight = async (doubt: BulkDoubtGroup, better: string) => {
    opened?.sheet.putWords(doubt.cells, better)
    const found = await checkSheet()
    if (isAskedToLeave.current) return
    if (!found) return backToSheet()
    setReview((shown) => shown && found)
    setWordPut({ say: `“${better}” is now in ${counted(doubt.cells.length, 'cell')}.` })
  }

  const askToClose = useCallback(async () => {
    if (!opened) return onClose()
    await opened.sheet.endTyping()
    const typed = opened.sheet.review()
    if (!opened.code.hasTyped(typed)) return onClose()
    isAskedToLeave.current = true
    setReview(null) /* Back pressed over the review */
    setLeavingText(`Not saved yet: ${opened.code.countText(typed)}. It will be thrown away, and the master stays as it is.`)
  }, [opened, onClose])

  usePageBehindOff(windowRef)
  useLeavingGuard(opened, askToClose)

  /* the review speaks of the rows the sheet was opened on: put on top of others it could lose a change or add a SKU twice */
  const isOutOfDate = rows !== openedRows
  const saving = review && opened && !isOutOfDate ? opened.code.savableText(review) : ''
  return createPortal(
    <section ref={windowRef} className="erp-bulk" role="dialog" aria-modal="true" aria-labelledby="bulk-title">
      <header className="erp-bulk-head">
        <Heading level={2} id="bulk-title">{only ? `Bulk edit, ${only.length.toLocaleString('en-IN')} ticked` : 'Bulk edit'}</Heading>
        <span className="erp-bulk-key">Changed</span>
        <span className="erp-bulk-key erp-bulk-key-doubt">Check the word</span>
        <span className="erp-bulk-key erp-bulk-key-wrong">Wrong</span>
        <span className="erp-bulk-message" role="status">{message}</span>
        {!only && <Button label="Add new SKUs" variant="secondary" icon={<Icon icon={PlusIcon} size="sm" color="inherit" />} isDisabled={!opened || isBusy} onClick={addNewSkus} />}
        <Button label="Close" variant="ghost" isDisabled={isBusy} onClick={() => void askToClose()} />
        <Button label="Review and save" variant="primary" isDisabled={!opened || isBusy} onClick={() => void openReview()} />
      </header>
      <div ref={boxRef} className="erp-bulk-sheet" />

      <AskDialog title="Check before saving" isOpen={review !== null} width={REVIEW_WIDTH} onBack={backToSheet} backLabel="Back to the sheet"
        goLabel={saving ? `Save ${saving}` : 'Save'} isGoOff={isBusy || saving === ''} onGo={() => review && onSave(review, saving, openedMaster)}>
        {review && opened && <BulkReviewBody review={review} savedWhere={savedWhere} isOutOfDate={isOutOfDate} notes={opened.notes} code={opened.code} isBusy={isBusy} wordPut={wordPut} onShowCell={showCell} onUseWord={(doubt, better) => void putWordRight(doubt, better)} />}
      </AskDialog>
      <AskDialog title="Close without saving?" isOpen={leavingText !== ''} onBack={backToSheet} backLabel="Keep editing"
        goLabel="Throw changes away" onGo={onClose}>
        {leavingText}
      </AskDialog>
    </section>,
    document.querySelector(PAGE) ?? document.body,
  )
}

/* The app's frame: inside it the window keeps the theme and the section's colours. */
const PAGE = '.erp-palette'
const REVIEW_WIDTH = 'min(860px, calc(100vw - 24px))'

/* ==== WHILE THE WINDOW IS OPEN ==== */

/* Opens the sheet in the box once, on the rows as they are at that moment, and closes it with the window. */
function useOpenedSheet(boxRef: RefObject<HTMLDivElement | null>, tablesToOpen: (keptBases: MasterRow[]) => BulkTable[], say: (text: string) => void): OpenedSheet | null {
  const [opened, setOpened] = useState<OpenedSheet | null>(null)
  useEffect(() => {
    const box = boxRef.current
    if (!box) return
    let isClosed = false
    let sheet: OpenBulkSheet | undefined
    let recount = 0
    const open = async ([code, keptBases]: [BulkSheetCode, MasterRow[]]) => {
      if (isClosed) return
      const { tables, notes } = code.workableTables(tablesToOpen(keptBases))
      const countSoon = () => {
        window.clearTimeout(recount)
        recount = window.setTimeout(() => { if (sheet && !isClosed) say(code.countText(sheet.review())) }, RECOUNT_WAIT_MS)
      }
      sheet = code.openSheet({ container: box, tables, onChange: countSoon,
        onCodeEdit: () => say(`SKU codes are not typed over here. ${tables.some((table) => table.isNew) ? 'For a new SKU press Add new SKUs.' : 'For a new SKU, close this and open Bulk edit for all SKUs.'}`) })
      await sheet.whenDrawn
      if (isClosed) return
      setOpened({ sheet, code, notes })
      say(notes.join(' ') || 'No changes yet.')
      sheet.takeKeyboard()
    }
    Promise.all([loadBulkSheetCode(), keptBaseCodes()]).then(open).catch((error: unknown) => {
      console.error('Bulk edit could not open.', error)
      if (!isClosed) say('The sheet could not open, and nothing was changed. Close this window and try again.')
    })
    return () => {
      isClosed = true
      window.clearTimeout(recount)
      sheet?.close()
      box.textContent = ''
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once: opening again would throw away what is typed
  }, [])
  return opened
}

/* The base codes typed or uploaded in SKU codes. The sheet opens without them too: then a free SKU is offered from the master's own codes. */
async function keptBaseCodes(): Promise<MasterRow[]> {
  try {
    return (await browserMasterCache.read(BASE_CODES.id))?.rows ?? []
  } catch (error) {
    console.warn('Bulk edit: the base codes kept on this PC could not be read, so a free SKU is offered without them.', error)
    return []
  }
}

/* The page behind can be neither clicked nor reached with Tab. */
function usePageBehindOff(windowRef: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const behind = [...(windowRef.current?.parentElement?.children ?? [])]
      .filter((part): part is HTMLElement => part instanceof HTMLElement && part !== windowRef.current && !part.inert)
    behind.forEach((part) => { part.inert = true })
    return () => behind.forEach((part) => { part.inert = false })
  }, [windowRef])
}

/* Reload or closing the tab: the browser asks. Back or a changed address: the window stays and asks itself, or what was typed would be gone. */
function useLeavingGuard(opened: OpenedSheet | null, askToClose: () => Promise<void>) {
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (opened && (opened.sheet.isTyping() || opened.code.hasTyped(opened.sheet.review()))) event.preventDefault()
    }
    window.addEventListener('beforeunload', warn)
    const letGo = holdPage(() => void askToClose())
    return () => {
      window.removeEventListener('beforeunload', warn)
      letGo()
    }
  }, [opened, askToClose])
}
