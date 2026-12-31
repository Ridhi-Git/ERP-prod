/*
 * What a list says about where its rows came from: the line beside its name while something needs
 * saying, and the words on the Reload button. Vendors come from a private copy on this PC, so
 * they never claim to be read from Supabase.
 *
 * Errors: none; a failed read arrives here as `status.problem`, already in plain words. A read that
 * worked but found no room on this PC is `status.isNotKept`: its rows show, but a refresh loses them.
 */
import type { LoadStatus } from './useMasterLoader.ts'
import { erpHost } from '../../../../../database/erpHost.ts'

/* inside the ERP the rows are read through it, and it is named so */
const sourceName = () => (erpHost() ? 'the ERP' : 'Supabase')

/* `comesWithPage`: the rows are inside the shared page itself, so a refresh always has them. */
type Source = { isCopy: boolean; hasRows: boolean; comesWithPage?: boolean }

const NOT_KEPT = 'The list was read but could not be kept on this PC, so a refresh loses it. Free some space and press Reload again.'

export function loadNotice(status: LoadStatus, { isCopy, hasRows, comesWithPage }: Source): string {
  const isLostOnRefresh = status.isNotKept && !comesWithPage
  if (status.isOpening) return ''
  if (status.isLoading) return `${isCopy ? 'Opening the copy of the live list…' : `Reading from ${sourceName()}…`} Editing opens again when it is done.`
  if (status.problem && isLostOnRefresh) return `${status.problem} ${NOT_KEPT}`
  if (status.problem) return hasRows ? `${status.problem} Showing ${erpHost() ? 'the rows read before' : 'what is kept on this PC'}.` : `${status.problem} Press Reload to try again.`
  if (isLostOnRefresh) return NOT_KEPT
  return ''
}

/* A list kept only in this browser has no Reload: a refresh of the page is what tries again. */
export const browserListNotice = ({ problem, isNotKept }: LoadStatus): string =>
  problem ?? (isNotKept ? 'This browser could not open or keep this list. Refresh the page before you add anything.' : '')

export function reloadTip({ loadedAt }: LoadStatus, { isCopy }: Pick<Source, 'isCopy'>): string {
  if (isCopy) return loadedAt ? `Copied from the live ERP ${inIndiaTime(loadedAt)}. Press to open the copy again.` : 'Open the copy of the live list'
  return loadedAt ? `Last read ${inIndiaTime(loadedAt)}. Press to read again.` : `Read the rows from ${sourceName()}`
}

/* What an empty table says, so a list that was never read is not taken for an empty one (24 Dec). */
export function noRowsText(status: LoadStatus, name: string, addLabel: string): { title: string; description: string } {
  if (status.isLoading) return { title: `Opening ${name}…`, description: 'The rows come up in a moment.' }
  if (status.problem) return { title: `${name} could not be read`, description: `${status.problem} Press Reload beside the name.` }
  return { title: `Nothing in ${name} yet`, description: `Use the ${addLabel} button to put in the first one.` }
}

const inIndiaTime = (moment: string) => new Date(moment).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' })
