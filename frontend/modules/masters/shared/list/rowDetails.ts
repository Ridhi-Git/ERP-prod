/*
 * What the panel beside a master's table says about one row (Ravi, 24 Dec: the table alone was
 * "really simple"): its filled-in facts under the same group names as the columns, what is still
 * blank, and the other sizes of the same design. Drawn by RowPanel.tsx.
 *
 * Errors: none; a row with nothing filled in gives empty groups and a longer blank list.
 */
import type { ColumnGroup, Master, MasterRow } from '../masterShape.ts'
import { columnChoices, ROW_STATE_COLUMN, textInColumn } from './columnChoice.ts'

export type RowFact = { key: string; label: string; text: string }
export type FactGroup = { name: string; tone?: string; facts: RowFact[] }

/* The panel's top already shows these: the picture, the platforms, and the title with its line of brand, kind and size. */
const SHOWN_AT_THE_TOP = ['picture', 'presence', 'brand', 'colour', 'subtype', 'size']
/* Columns that are drawn, not typed, so they can never be "not filled in". */
const NEVER_BLANK = ['picture', 'presence', ROW_STATE_COLUMN]

/* Plenty of SKUs have no ruffle, second or third fabric, filler or accessories, so a blank there is no gap. */
const MAY_BE_BLANK = /^(fabric[23].*|filler|accessories)$/

export function factGroups(master: Master, row: MasterRow): FactGroup[] {
  return [...groupsOf(master), { name: 'More', keys: keysOutsideGroups(master) }]
    .map(({ keys, ...group }) => ({ ...group, facts: factsOf(master, row, keys).filter((f) => f.text !== '' && !SHOWN_AT_THE_TOP.includes(f.key)) }))
    .filter((group) => group.facts.length > 0)
}

/* The usual columns this row has nothing in, leaving out groups that are not about it. A yes/no column is never blank: no tick means no. */
export function blankLabels(master: Master, row: MasterRow): string[] {
  const yesNoKeys = master.fields.filter((f) => f.kind === 'yesno').map((f) => f.key)
  const noGapHere = [...master.fields, ...(master.workedColumns ?? [])].filter((f) => f.isGapFor && !f.isGapFor(row)).map((f) => f.key)
  const leftOut = [...NEVER_BLANK, ...yesNoKeys, ...noGapHere]
  const keys = groupsOf(master).filter((g) => !g.isFor || g.isFor(row)).flatMap((g) => g.keys).filter((key) => !leftOut.includes(key) && !MAY_BE_BLANK.test(key))
  return factsOf(master, row, keys).filter((f) => f.text === '').map((f) => f.label)
}

function groupsOf(master: Master): (Omit<ColumnGroup, 'tone'> & { tone?: string })[] {
  if (master.usualColumns) return master.usualColumns
  return [{ name: 'Details', keys: columnChoices(master).map((c) => c.key) }]
}

/* What a master with usual columns keeps out of its table, such as a SKU's ASIN: filled in, it still belongs in the panel. */
function keysOutsideGroups(master: Master): string[] {
  const inGroups = new Set([...(master.usualColumns ?? []).flatMap((group) => group.keys), ROW_STATE_COLUMN, master.fields[0].key, ...SAID_IN_WORDS])
  const all = [...columnChoices(master).map((c) => c.key), ...master.fields.map((f) => f.key)]
  return master.usualColumns ? [...new Set(all)].filter((key) => !inGroups.has(key) && !IS_RATE_BOX.test(key)) : []
}
/* the design marks, the capacity and the rates each read as one worked-out column */
const SAID_IN_WORDS = ['printed', 'exportDesign', 'readyProduct', 'rateList', 'tables', 'fabricCapacity', 'capacity']
const IS_RATE_BOX = /^rate-/

function factsOf(master: Master, row: MasterRow, keys: string[]): RowFact[] {
  const labels = new Map([...master.fields.map((f) => [f.key, f.label] as const), ...columnChoices(master).map((c) => [c.key, c.label] as const)])
  return keys
    .filter((key) => labels.has(key))
    .map((key) => ({ key, label: labels.get(key) ?? key, text: textInColumn(master, key, row) }))
}

/* Every SKU of the same brand, colour and sub category, smallest size first; none when one of the three is blank. */
export function sizesOfDesign(rows: MasterRow[], row: MasterRow): MasterRow[] {
  const design = designOf(row)
  if (!design) return []
  return rows.filter((r) => designOf(r) === design)
    .sort((a, b) => String(a.values.size ?? '').localeCompare(String(b.values.size ?? ''), 'en', { numeric: true }))
}

function designOf(row: MasterRow): string | undefined {
  const parts = ['brand', 'subtype', 'colour'].map((key) => String(row.values[key] ?? '').trim())
  return parts.every(Boolean) ? parts.join(' | ') : undefined
}
