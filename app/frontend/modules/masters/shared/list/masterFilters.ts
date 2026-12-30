/*
 * Which rows the tick lists and ticks above a master's table keep, and what each list offers.
 * Ticks inside one list mean "any of these"; different lists, and the single ticks, narrow each other.
 * The buttons themselves are in MasterTools.tsx.
 *
 * Errors: nothing throws. A choice nobody knows keeps no rows, so a wrong filter is seen at once.
 */
import type { Master, MasterRow } from '../masterShape.ts'
import { inListOrder } from '../masterShape.ts'
import { NOT_LISTED } from '../../sku/skuMaster.ts'
import { matchesSearch, searchTextOf } from '../masterRules.ts'

/* What a person has picked: the single ticks, and per field the choices ticked in its list. */
export type MasterFilters = { ticks: string[]; fields: Record<string, string[]> }
export const NO_FILTERS: MasterFilters = { ticks: [], fields: {} }

/* Which rows show: the ones in use, the ones switched off, or both. */
export type Showing = 'active' | 'inactive' | 'all'

export type TablePicks = { filters: MasterFilters; showing: Showing; search: string }

const picksIn = (filters: MasterFilters, fieldKey: string): string[] => filters.fields[fieldKey] ?? []

/* How many choices are made inside the Filters panel, for the number on its button. The lists on the bar show their own. */
export function panelPicksMade(master: Master, { filters, showing }: Omit<TablePicks, 'search'>): number {
  const inLists = (master.panelFields ?? []).flatMap(({ key }) => picksIn(filters, key))
  return inLists.length + filters.ticks.length + Number(showing !== 'active')
}

export const isAnythingPicked = ({ search, showing, filters }: TablePicks): boolean =>
  search !== '' || showing !== 'active' || filters.ticks.length > 0 || Object.values(filters.fields).some((picked) => picked.length > 0)

/* The rows the search and the Filters panel's Active / Inactive choice leave. */
export function rowsToShow(master: Master, rows: MasterRow[], search: string, showing: Showing): MasterRow[] {
  return rows
    .filter((r) => showing === 'all' || r.isActive === (showing === 'active'))
    .filter((r) => search.trim() === '' || matchesSearch(searchTextOf(master, r), search))
}

/* Why the table is empty although the master has rows, and what to do about it. */
export function emptyTableText(master: Master, rows: MasterRow[], picks: TablePicks): string {
  const inactive = rowsPassingFilters(master, rowsToShow(master, rows, picks.search, 'inactive'), picks.filters)
  if (picks.showing === 'active' && inactive.length > 0) return 'The rows that match are inactive. Open Filters and pick Inactive or All.'

  const platforms = picksIn(picks.filters, 'presence')
  const isPlatformEmpty = platforms.length > 0 && !platforms.includes(NOT_LISTED)
    && rowsPassingFilters(master, rows, { ticks: [], fields: { presence: platforms } }).length === 0
  if (!isPlatformEmpty) return 'Clear the search or the filters.'

  const howOneGetsThere = 'No SKU is listed there yet. A SKU shows here once one of its shops says Yes, under Edit, Shops.'
  return platforms.includes('Custom') ? `${howOneGetsThere} SKUs made for one order are under Brand or Filters, Custom SKUs.` : howOneGetsThere
}

/* The rows every picked tick and tick list keeps. */
export function rowsPassingFilters(master: Master, rows: MasterRow[], filters: MasterFilters): MasterRow[] {
  const ticks = (master.filterTicks ?? []).flatMap((g) => g.ticks).filter((t) => filters.ticks.includes(t.id))
  const lists = Object.entries(filters.fields).filter(([key, picked]) => picked.length > 0 && isFilterOf(master, key)).map(([key, picked]) => anyOf(master, key, picked, filters.ticks))
  return rows.filter((row) => ticks.every((t) => t.matches(row)) && lists.every((matches) => matches(row)))
}

/* A pick remembered from before a list was taken off the page would empty the table with nothing ticked to show why. */
const isFilterOf = (master: Master, fieldKey: string): boolean => fieldKey === 'presence' || filterListsOf(master).some((list) => list.key === fieldKey)
const filterListsOf = (master: Master) => [...(master.filterFields ?? []), ...(master.panelFields ?? [])]

function anyOf(master: Master, fieldKey: string, picked: string[], ticks: string[]): (row: MasterRow) => boolean {
  const extras = extraChoicesOf(master, fieldKey).filter((choice) => picked.includes(choice.id))
  const values = new Set(picked.map((value) => (value === NOT_FILLED ? '' : value)))
  const valuesOf = valuesReader(master, fieldKey, ticks)
  return (row) => valuesOf(row).some((value) => values.has(value)) || extras.some((choice) => choice.matches(row))
}

/* The choice for rows with nothing in the box; it stands last, and only where there are some. */
export const NOT_FILLED = '(not filled in)'
const NOT_FILLED_LABEL = 'Not filled in'

export type FilterOption = { value: string; label: string; count: number }

/* What one tick list offers, each with how many rows it would keep beside everything picked elsewhere, so
 * picking Napkin leaves only the napkin sub categories. A fixed list (Brand, Bucket) is always offered whole,
 * and a picked choice stays, so it can be unticked; extra choices come last. */
export function fieldFilterOptions(master: Master, rows: MasterRow[], filters: MasterFilters, fieldKey: string): FilterOption[] {
  const picked = picksIn(filters, fieldKey)
  const extras = extraChoicesOf(master, fieldKey)
  const left = rowsPassingFilters(master, rows, { ...filters, fields: { ...filters.fields, [fieldKey]: [] } })
  const valuesOf = valuesReader(master, fieldKey, filters.ticks)
  const counts = new Map<string, number>()
  for (const value of left.flatMap((row) => [...new Set(valuesOf(row))])) counts.set(value, (counts.get(value) ?? 0) + 1)

  const fixed = master.fields.find((f) => f.key === fieldKey)?.choices ?? []
  const pickedValues = picked.filter((value) => value !== NOT_FILLED && !extras.some((choice) => choice.id === value))
  /* a list such as Platform is no box of the row, so nothing in it can be left empty */
  const blanks = master.fields.some((f) => f.key === fieldKey) ? counts.get('') ?? 0 : 0
  const values = new Set([...fixed, ...inListOrder([...counts.keys()]), ...pickedValues])
  return [
    ...[...values].map((value) => ({ value, label: value, count: counts.get(value) ?? 0 })),
    ...extras.map(({ id, label, matches }) => ({ value: id, label, count: left.filter(matches).length })),
    ...(blanks > 0 || picked.includes(NOT_FILLED) ? [{ value: NOT_FILLED, label: NOT_FILLED_LABEL, count: blanks }] : []),
  ]
}

/* The choices already ticked in a list, for its button while the list itself is closed. */
export function pickedOptions(master: Master, filters: MasterFilters, fieldKey: string): { value: string; label: string }[] {
  const extras = extraChoicesOf(master, fieldKey)
  return picksIn(filters, fieldKey).map((value) => ({ value, label: value === NOT_FILLED ? NOT_FILLED_LABEL : extras.find((choice) => choice.id === value)?.label ?? value }))
}

/* What a tick list reads from a row: the one value of its box, or several where the list says so itself, as for ruffle and piping cloth.
 * A row of an extra choice, such as a custom SKU under Brand, has none, unless that choice is ticked under Filters too. */
function valuesReader(master: Master, fieldKey: string, ticks: string[]): (row: MasterRow) => string[] {
  const list = filterListsOf(master).find((field) => field.key === fieldKey)
  const valuesOf = list?.valuesOf ?? ((row: MasterRow) => [String(row.values[fieldKey] ?? '').trim()])
  const extras = extraChoicesOf(master, fieldKey).filter((choice) => !ticks.includes(choice.id))
  return extras.length === 0 ? valuesOf : (row) => (extras.some((choice) => choice.matches(row)) ? [] : valuesOf(row))
}
const extraChoicesOf = (master: Master, fieldKey: string) => master.extraChoices?.[fieldKey] ?? []
