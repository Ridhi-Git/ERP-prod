/*
 * The Excel-like sheet of Bulk edit, as the Masters page sees it. The sheet is a
 * separate script (C:\AMAZON\bulk-edit-sheet, copied in by `npm run bulk-sheet`) of
 * about 12 MB, so it is fetched only when Bulk edit is opened, once per visit.
 *
 * Errors: when the script or its styles do not load, or take too long, the window gets an error to show,
 * and the next opening tries again.
 */
import { fileBeside } from '../../../../shared/fileBeside.ts'
import { FILE_LIMIT_MS, inTime } from '../../../../shared/inTime.ts'
import type { FreeSku, SheetBoxes } from '../sku-codes/freeSkus.ts'
import type { KnownWords } from './knownWords.ts'
import type { AccessoryLine } from '../../shared/accessories/skuAccessories.ts'

export type BulkColumn = {
  key: string
  label: string
  kind: 'text' | 'number' | 'yesno' | 'choice' | 'date'
  width?: number
  choices?: string[]
  isCode?: boolean
  isNeeded?: boolean
  /* words typed here put these words in a blank cell of another column */
  fills?: { key: string; words: string }
  /* may not be blank while one of these columns is filled in */
  neededWith?: string[]
  /* means nothing by itself: refused while all of these columns are blank */
  needsOneOf?: string[]
  /* what is wrong with words typed here, to follow the column's name ("must be a whole number"), or undefined */
  check?: (words: string) => string | undefined
  /* the words the master uses here: offered while typing, and a word unlike them is asked about */
  words?: KnownWords
}
/* `isNew` starts empty and takes SKUs to add; `isLines` holds any number of lines per SKU, each said in words by `sayLine`;
 * `isPart` holds only the ticked SKUs, so another SKU typed there is said to be not ticked. */
export type BulkTable = {
  id: string
  name: string
  columns: BulkColumn[]
  rows: { code: string; cells: Record<string, string> }[]
  isNew?: boolean
  isLines?: boolean
  isPart?: boolean
  sayLine?: (line: AccessoryLine) => string
  /* the words other boxes of a row usually have, by column key, given the row and the columns just typed in; blank where like SKUs have none to
   * offer. The sheet puts them in blank cells, and in those it filled itself. `linesNow`: what the row's SKU has on the Other accessories sheet */
  linkedWords?: (row: SheetBoxes, typedKeys: string[], linesNow?: AccessoryLine[]) => Record<string, string>
  /* of the new SKUs: a SKU nobody has for this row, given the other rows of the sheet, or why there is none to offer */
  freeSku?: (row: SheetBoxes, others: SheetBoxes[]) => FreeSku
  /* of all the new SKUs, top down: why a row's SKU is refused for carrying another colour's code, or undefined */
  usedCodes?: (rows: SheetBoxes[]) => (string | undefined)[]
}

/* One box to be saved. The accessories of a SKU come as one change holding all its `lines`. */
export type BulkChange = { code: string; key: string; label: string; before: string; after: string; lines?: AccessoryLine[] }
export type BulkNewSku = { code: string; changes: BulkChange[] }
export type BulkProblem = { tableId: string; row: number; column: number; say: string }
/* Words that may be a slip: they do not stop the save. `better` is the word to put there, when one is likely. */
export type BulkDoubt = BulkProblem & { code: string; label: string; words: string; better?: string }
/* one word in one column, with every cell it was typed in */
export type BulkDoubtGroup = Pick<BulkDoubt, 'label' | 'words' | 'say' | 'better'> & { key: string; cells: BulkDoubt[] }
export type BulkReview = { changes: BulkChange[]; added: BulkNewSku[]; problems: BulkProblem[]; doubts: BulkDoubt[]; leftOut: string[]; skuCount: number }

export type OpenBulkSheet = {
  /* taking the person to a cell before this throws an error */
  whenDrawn: Promise<void>
  review: () => BulkReview
  endTyping: () => Promise<unknown>
  isTyping: () => boolean
  settle: () => Promise<void>
  goTo: (problem: BulkProblem) => { isFilterCleared: boolean }
  /* puts these words in all these cells, as one step to undo */
  putWords: (cells: BulkProblem[], words: string) => void
  startNewSku: () => { isThere: boolean }
  takeKeyboard: () => void
  close: () => void
}
export type BulkSheetCode = {
  workableTables: (tables: BulkTable[]) => { tables: BulkTable[]; notes: string[] }
  openSheet: (options: { container: HTMLElement; tables: BulkTable[]; onChange: () => void; onCodeEdit: () => void }) => OpenBulkSheet
  countText: (review: BulkReview) => string
  /* what the Save button may save, in words, or blank: one wrong cell stops the whole save */
  savableText: (review: BulkReview) => string
  /* whether closing the sheet would throw work away */
  hasTyped: (review: BulkReview) => boolean
  doubtsByWord: (doubts: BulkDoubt[]) => BulkDoubtGroup[]
  changesByColumn: (changes: BulkChange[]) => { label: string; count: number }[]
}

declare global {
  interface Window { BulkEditSheet?: BulkSheetCode }
}

const SHEET_FILE = 'bulk-edit/bulk-edit-sheet'
let loading: Promise<BulkSheetCode> | undefined

export function loadBulkSheetCode(): Promise<BulkSheetCode> {
  loading ??= fetchSheetCode().catch((error: unknown) => {
    loading = undefined
    throw error
  })
  return loading
}

/* Both files or nothing: without its styles the sheet opens as a heap of loose buttons. */
async function fetchSheetCode(): Promise<BulkSheetCode> {
  const css = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: fileBeside(`${SHEET_FILE}.css`) })
  const script = Object.assign(document.createElement('script'), { src: fileBeside(`${SHEET_FILE}.js`) })
  const arrived = Promise.all([css, script].map(arrival))
  document.head.append(css, script)
  try {
    await inTime(arrived, FILE_LIMIT_MS)
    if (!window.BulkEditSheet) throw new Error(`Bulk edit: ${SHEET_FILE}.js loaded without the sheet in it.`)
    return window.BulkEditSheet
  } catch (error) {
    css.remove()
    script.remove()
    throw error
  }
}

function arrival(file: HTMLLinkElement | HTMLScriptElement): Promise<void> {
  return new Promise((resolve, reject) => {
    file.onload = () => resolve()
    file.onerror = () => reject(new Error(`Bulk edit: ${'src' in file ? file.src : file.href} did not load. Run "npm run bulk-sheet" if it is missing.`))
  })
}
