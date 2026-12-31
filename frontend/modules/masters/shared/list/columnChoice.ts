/*
 * Which columns a master's table has, in what order, and which of them a person
 * has hidden with the Columns button (Ravi, 21 Dec). A master may name its usual
 * columns (the SKU master follows Ravi's list, 24 Dec); its other columns
 * come after them and start hidden. The code column (e.g. SKU) always stays,
 * so a row can always be found and opened. The choice is kept on this PC per master.
 *
 * Errors: a saved choice that cannot be read is ignored with a console line,
 * and the usual columns show. Saving the choice never stops the screen.
 */
import type { Master, MasterRow } from '../masterShape.ts'
import { platformsListedOn } from '../../sku/shops/shops.ts'
import { otherAccessoriesOf } from '../accessories/skuColumns.ts'
import { accessoryText } from '../accessories/skuAccessories.ts'

export type ColumnChoice = { key: string; label: string }
export type ChoiceStore = Pick<Storage, 'getItem' | 'setItem'>

/* The Active/Inactive column. Vendors have a State box of their own (the Indian state), so this needs another name. */
export const ROW_STATE_COLUMN = 'rowState'

/* A master with usual columns starts from them: a choice made before they last changed (24 Dec) no longer fits, so it is
 * kept under a new name. The other masters keep the choice people already made. */
const storeKey = (master: Master) => `erp2.${master.usualColumns ? 'hiddenColumns3' : 'hiddenColumns'}.${master.id}`

/* The columns that can be hidden, in table order. */
export function columnChoices(master: Master): ColumnChoice[] {
  const all = everyColumn(master)
  if (!master.usualColumns) return all
  const usual = usualKeys(master).flatMap((key) => all.find((c) => c.key === key) ?? [])
  return [...usual, ...all.filter((c) => !usual.includes(c))]
}

/* What the table can show: a box its rows are grouped by stands in the headings already. */
export const tableColumnChoices = (master: Master): ColumnChoice[] => columnChoices(master).filter((c) => c.key !== master.rowGroups?.key)

const usualKeys = (master: Master): string[] => (master.usualColumns ?? []).flatMap((group) => group.keys)

function everyColumn(master: Master): ColumnChoice[] {
  const [, ...fields] = master.fields.filter((f) => !f.isFormOnly)
  return [
    ...(master.hasPictures ? [{ key: 'picture', label: 'Image' }] : []),
    ...fields.map((f) => ({ key: f.key, label: f.label })),
    ...(master.hasAccessories ? [{ key: 'accessories', label: 'Accessories' }] : []),
    ...(master.workedColumns ?? []).map((c) => ({ key: c.key, label: c.label })),
    ...(master.shops ? [{ key: 'presence', label: 'Platforms' }] : []),
    { key: ROW_STATE_COLUMN, label: 'Active / Inactive' },
  ]
}

/* What a column holds for one row, for sorting and for Excel; the cell on screen may draw more than this. */
export function valueInColumn(master: Master, key: string, row: MasterRow): string | number | boolean | undefined {
  const worked = master.workedColumns?.find((c) => c.key === key)
  if (worked) return worked.value(row)
  if (key === 'accessories') return otherAccessoriesOf(master, row).map(accessoryText).join('; ')
  if (key === 'presence') return platformsListedOn(row, master.shops ?? []).join(', ')
  return row.values[key]
}

/* The same, as words with the column's unit; "no" and nothing are both blank (Ravi, 23 Dec). */
export function textInColumn(master: Master, key: string, row: MasterRow): string {
  const value = valueInColumn(master, key, row)
  if (value === undefined || value === '' || value === false) return ''
  if (value === true) return 'Yes'
  const unit = master.fields.find((f) => f.key === key)?.unit
    ?? (typeof value === 'number' ? master.workedColumns?.find((c) => c.key === key)?.unit : undefined)
  return unit ? `${value} ${unit}` : String(value)
}

/* The group's name by the first of its columns on screen, so hiding a column never hides the name. */
export function groupStarts(master: Master, shownKeys: string[]): Map<string, string> {
  return new Map((master.usualColumns ?? []).flatMap(({ name, keys }) => {
    const first = shownKeys.find((key) => keys.includes(key))
    return first ? [[first, name] as const] : []
  }))
}

/* The colour each column's heading wears: its group's. A master without groups has none. */
export function columnTones(master: Master): Map<string, string> {
  return new Map((master.usualColumns ?? []).flatMap(({ tone, keys }) => keys.map((key) => [key, tone] as const)))
}

/* The columns that wait behind the Columns button until someone asks for them. */
export function usuallyHidden(master: Master): string[] {
  if (!master.usualColumns) return []
  return columnChoices(master).map((c) => c.key).filter((key) => !usualKeys(master).includes(key))
}

/* How many of the usual columns a person has hidden: the ones that start hidden are nobody's choice, so they are not counted. */
export function usualColumnsHidden(master: Master, hidden: string[]): number {
  const usuallyAway = usuallyHidden(master)
  return hidden.filter((key) => !usuallyAway.includes(key)).length
}

export function readHiddenColumns(master: Master, store: ChoiceStore): string[] {
  const saved = store.getItem(storeKey(master))
  if (saved === null) return usuallyHidden(master)
  try {
    const keys: unknown = JSON.parse(saved)
    /* a usual column can arrive after the page opens, as the BOM page's SKUs column does, so it counts as known */
    const known = new Set([...tableColumnChoices(master).map((c) => c.key), ...usualKeys(master).filter((key) => key !== master.fields[0].key)])
    if (Array.isArray(keys)) return keys.filter((k): k is string => typeof k === 'string' && known.has(k))
  } catch { /* falls through to the console line below */ }
  console.warn(`${master.name}: the saved column choice could not be read, so the usual columns show.`)
  return usuallyHidden(master)
}

export function saveHiddenColumns(master: Master, hidden: string[], store: ChoiceStore): void {
  try {
    store.setItem(storeKey(master), JSON.stringify(hidden))
  } catch (error) {
    console.warn(`${master.name}: the column choice could not be kept on this PC.`, error)
  }
}

/* The hidden list after one tick is changed. Returns a new list. */
export function hiddenAfterTick(hidden: string[], key: string, isShown: boolean): string[] {
  const others = hidden.filter((k) => k !== key)
  return isShown ? others : [...others, key]
}
