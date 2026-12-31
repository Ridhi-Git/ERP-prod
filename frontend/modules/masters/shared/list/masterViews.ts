/*
 * What a person had picked on each list (24 Dec: the search and filters were gone after opening
 * another list or refreshing). Kept until the tab is closed.
 *
 * Errors: views that cannot be read or kept only cost the picks, so a console line is enough.
 */
import type { TableSortState } from '@astryxdesign/core/Table'
import { NO_FILTERS } from './masterFilters.ts'
import type { TablePicks } from './masterFilters.ts'

/* `openId` is the row in the side panel: undefined until someone clicks one, null once they close it. */
export type MasterView = TablePicks & { sort: TableSortState; openId?: string | null }
export type MasterViews = Record<string, MasterView>
export const NEW_VIEW: MasterView = { search: '', showing: 'active', filters: NO_FILTERS, sort: [] }

const STORE_KEY = 'erp2.masterViews'

/* Narrower than this, the side panel lies over the list (index.css, "max-width: 960px"). */
export const ROOM_FOR_PANEL = '(min-width: 961px)'

/* Where the panel would lie over the list, a refresh shows the list and not the card left open (Ravi, 30 Dec). */
export const withCardsPutAway = (views: MasterViews): MasterViews =>
  Object.fromEntries(Object.entries(views).map(([id, view]) => [id, { ...view, openId: undefined }]))

export function readViews(store: Pick<Storage, 'getItem'>): MasterViews {
  try {
    const saved = JSON.parse(store.getItem(STORE_KEY) ?? '{}') as Record<string, Partial<MasterView>>
    return Object.fromEntries(Object.entries(saved).map(([id, view]) => [id, { ...NEW_VIEW, ...view }]))
  } catch (error) {
    console.warn('Masters: the last search and filters could not be read.', error)
    return {}
  }
}

export function saveViews(views: MasterViews, store: Pick<Storage, 'setItem'>): void {
  try {
    store.setItem(STORE_KEY, JSON.stringify(views))
  } catch (error) {
    console.warn('Masters: the search and filters could not be kept.', error)
  }
}
