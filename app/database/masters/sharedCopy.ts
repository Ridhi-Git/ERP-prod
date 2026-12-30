/*
 * The copy of this page for other people (Ravi, 24 Dec: "create a sherable link"), as a shareable link (`npm run
 * shared-copy`) or as one HTML page (`npm run html-page`). It does not read Supabase: its lists come as files
 * with it. Of the vendors only name, type and state come along, printers included (Ravi, 28 Dec): never a phone,
 * email, address, contact person or tax number. What a visitor adds or imports there is kept in their own browser
 * only (Ravi, 25 Dec: "keep them").
 *
 * Errors: a list that cannot be opened is reported to the screen in plain words; a page made without vendors opens
 * an empty Vendors list and says so in the console.
 */
import { fileBeside } from '../../frontend/shared/fileBeside.ts'
import { FILE_LIMIT_MS, inTime } from '../../frontend/shared/inTime.ts'
import { VENDORS_ID } from './liveData.ts'
import { isOwnList } from './ownLists.ts'
import type { FetchLike } from './liveData.ts'
import type { MasterRow } from '../../frontend/modules/masters/shared/masterShape.ts'

export const SHARED_LIST_IDS = ['sku', 'recipe', 'greige-rfd']
export const isSharedCopy = import.meta.env?.VITE_SHARED_COPY === 'yes'
/* Every list a shared copy keeps in the browser. Vendors is the one a visitor fills further, so it has no Reload. */
export const KEPT_LIST_IDS = [...SHARED_LIST_IDS, VENDORS_ID]
/* A list with nothing to read it from again: the site's own ones always, and Vendors in a shared copy. */
export const isKeptHereOnly = (masterId: string, isShared = isSharedCopy): boolean => isOwnList(masterId) || (isShared && !SHARED_LIST_IDS.includes(masterId))

export type SharedList = { copiedAt: string; rows: MasterRow[] }

export async function loadSharedRows(masterId: string, fetchFn: FetchLike): Promise<SharedList> {
  if (isOwnList(masterId)) return nothingYet()
  const inside = globalThis.window?.listsInPage?.[masterId]
  if (inside) return JSON.parse(inside) as SharedList
  const list = inTime(readListFile(masterId, fetchFn), FILE_LIMIT_MS)
  return masterId === VENDORS_ID ? list.catch(withoutVendors) : list
}

const nothingYet = (): SharedList => ({ copiedAt: new Date().toISOString(), rows: [] })

function withoutVendors(error: unknown): SharedList {
  console.warn('Vendors: this page came without a vendor list.', error)
  return nothingYet()
}

/* The only boxes of a vendor that may leave this PC. A new row, so nothing else can ride along. */
export function sharedVendorRow({ id, isActive, values: { name, type, state, usedAsPrinter } }: MasterRow): MasterRow {
  return { id, isActive, values: { name, type, state, usedAsPrinter } }
}

/* A visitor who opened the page before it carried vendors keeps a list with none of them in it. */
export const isMissingPageVendors = (masterId: string, rows: MasterRow[], isShared = isSharedCopy): boolean =>
  isShared && masterId === VENDORS_ID && !rows.some(({ id }) => id.startsWith('db-'))

async function readListFile(masterId: string, fetchFn: FetchLike): Promise<SharedList> {
  const response = await fetchFn(fileBeside(`shared-data/${masterId}.json`), { headers: {} })
  if (!response.ok) throw new Error('This list could not be opened. Refresh the page to try again.')
  return (await response.json()) as SharedList
}

/* ==== SAVING A FILE FROM A SHARED PAGE ==== */

type Downloads = { save: (file: { filename: string; data: Blob }) => Promise<unknown> }
type ClaudePage = { use: (name: 'downloads') => Promise<Downloads | null> }

/* Only a page opened on claude.ai has this; the single HTML page saves files like any other page. */
export const isOnClaude = (): boolean => isSharedCopy && 'claude' in globalThis

/* The page is told through this event when a file cannot be saved, to say so to the person. */
export const FILE_NOT_SAVED = 'erp2-file-not-saved'
const LONGEST_WAIT_MS = 5000

/* A shared page may not save a file by itself: Claude asks the person first, and only one who is signed in. */
export async function saveFromSharedPage(filename: string, data: Blob): Promise<void> {
  try {
    const tooLate = new Promise<null>((resolve) => setTimeout(resolve, LONGEST_WAIT_MS, null))
    const downloads = await Promise.race([(globalThis as { claude?: ClaudePage }).claude?.use('downloads'), tooLate])
    if (downloads) await downloads.save({ filename, data })
    else globalThis.dispatchEvent(new Event(FILE_NOT_SAVED))
  } catch (error) {
    console.warn(`${filename}: the file was not saved.`, error)
  }
}
