/*
 * The SKU master as the sheets of Bulk edit, and the agreed changes put back into its
 * rows (Ravi, 23 Dec: "Excel sheet format", "check, then save all", "add new SKUs").
 * What may be saved is decided by the sheet's own rules (C:\AMAZON\bulk-edit-sheet).
 *
 * Errors: nothing here throws or saves. A row nobody changed is handed back as it was,
 * and a changed row is a new one, so another screen's rows never change under it.
 */
import type { Master, MasterField, MasterRow } from '../../shared/masterShape.ts'
import { blankRow, boxLabelOf } from '../../shared/masterShape.ts'
import { asPicked, keptValue, looksProblem, newRowId } from '../../shared/card/formRules.ts'
import { ROW_STATE_COLUMN } from '../../shared/list/columnChoice.ts'
import { ACCESSORY_UNITS, accessoryKindsOf, accessoryText, filledAccessories } from '../../shared/accessories/skuAccessories.ts'
import { freeSkuFinder, usedCodeFinder } from '../sku-codes/freeSkus.ts'
import { knownWordsOf } from './knownWords.ts'
import { linkedWordsOf } from './linkedBoxes.ts'
import { accessoryCellsOf, columnsInPlaceOf, columnsWithLineElsewhere, isAccessoryColumn, isOfFabricLine, lineOfColumn, linesAfter, linesOffColumns, linesWithColumns, valuesAfterAnswers } from '../../shared/accessories/accessoryColumns.ts'
import type { LineColumns } from '../../shared/accessories/accessoryColumns.ts'
import { isChoiceLeft, isWordMissing, OTHERS } from '../../shared/accessories/othersWord.ts'
import { isPickedFromPage, picksOfAnyLine, picksOfLine } from '../../shared/accessories/pickLists.ts'
import { DYEING_KEYS } from '../../shared/accessories/dyeing.ts'
import { TAG_KEYS } from '../../shared/accessories/packingBoxes.ts'
import { BRAND_FILLS_LABEL, LABEL_NEEDS, withLabelAnswer } from '../../shared/accessories/labelBoxes.ts'
import type { BulkChange, BulkColumn, BulkReview, BulkTable } from './bulkSheet.ts'

const ACCESSORY_TABLE = 'accessories'
const CODE_WIDTH = 170
const COLUMN_WIDTH = 140
const WIDE_COLUMN = 190
const LETTER_WIDTH = 8 /* of a heading */
const FILTER_BUTTON = 36 /* beside every heading */

/* ==== WHEN IT MAY OPEN, AND WHERE IT SAVES ==== */

/* A live master opens only on rows that are really up: a sheet opened on none would take codes the master has, and its save is not kept. */
export function canOpenBulkEdit(isLive: boolean, status: { isLoading: boolean; loadedAt?: string }): boolean {
  return !status.isLoading && (!isLive || Boolean(status.loadedAt))
}
/* Only a live master has a copy kept on this PC; any other is gone at the next reload. */
export const savedWhere = (isLive: boolean) => (isLive ? 'on this PC only' : 'on this screen only')

/* ==== THE MASTER AS SHEETS ==== */

/* The SKUs, an empty sheet for new ones, and the accessories the SKU columns cannot show, with one line each. A new SKU is offered a free
 * code from the base codes: the master's own, and those kept on this PC. */
export function bulkTables(master: Master, rows: MasterRow[], keptBases: MasterRow[] = []): BulkTable[] {
  const code = codeFieldOf(master)
  const codeIn = (row: MasterRow) => String(row.values[code.key] ?? '')
  const lineColumns = linesWithColumns(master)
  const skus = rows.map((row) => ({ code: codeIn(row), cells: cellsOf(row, lineColumns) }))
  const lines = rows.flatMap((row) => linesOffColumns(row, lineColumns).map(({ kind, type, colour, size, use, unit }) => ({ code: codeIn(row), cells: { kind, type, colour, size, use, unit } })))
  const columns = [...sheetColumnsOf(master), STATE_COLUMN].map((column) => (isOfWords(column.key) || lineOfColumn(column.key, lineColumns) ? withWordsInUse(column, skus) : column))
  const linked = linkedWordsOf(skus.map(({ cells }) => cells))
  const inMaster = new Map(skus.map((row) => [row.code.trim(), row.cells]))
  const linkedWords: BulkTable['linkedWords'] = (row, typedKeys, linesNow = []) => {
    /* a SKU whose zip stands on the Other accessories sheet has a zip: its blank Zip size must not get it a second one */
    const elsewhere = columnsWithLineElsewhere(linesNow, lineColumns)
    /* a box that is off the sheet, as its accessory is deleted, still says what it says */
    const whole = { ...inMaster.get(String(row[code.key] ?? '').trim()), ...row }
    return Object.fromEntries(Object.entries(linked(whole, typedKeys)).filter(([key]) => !elsewhere.has(key)))
  }
  return [
    { id: 'skus', name: 'SKUs', columns, rows: skus, linkedWords },
    /* a new SKU needs the boxes the SKU form needs; a blank State is Active */
    { id: 'new', name: 'New SKUs', isNew: true, linkedWords, freeSku: freeSkuFinder(rows, keptBases), usedCodes: usedCodeFinder(rows, keptBases), columns: columns.map((column) => (column === STATE_COLUMN ? { ...column, isNeeded: false } : column)), rows: [] },
    { id: ACCESSORY_TABLE, name: 'Other accessories', isLines: true, sayLine: accessoryText,
      columns: [columnOf(code, true), ...accessoryColumnsOf(master, lines.map(({ cells }) => cells.kind)).map((column) => (isOfWords(column.key) ? withWordsInUse(column, lines) : column))], rows: lines },
  ]
}

/* One cloth is one word in all three columns, and so is one process type and one tag. */
const FABRIC_COLUMNS = ['fabric', 'fabric2', 'fabric3']
const COLUMNS_SHARING_WORDS = [FABRIC_COLUMNS, DYEING_KEYS, TAG_KEYS]
/* Columns where a word no SKU has is worth a question by itself; a new colour or size is an everyday thing. */
const FEW_NEW_WORDS = ['articleType', 'subtype', 'printer', ...FABRIC_COLUMNS]
/* Columns whose words repeat from SKU to SKU. The codes are left out: each is its own. */
const COLUMNS_OF_WORDS = [...FEW_NEW_WORDS, 'colour', 'size', 'packOf', 'fabric2Colour', 'fabric3Colour', 'others', 'polybagType', 'polybagSize', 'boxSize', ...DYEING_KEYS, ...TAG_KEYS, 'maker', 'type']

const isOfWords = (key: string): boolean => COLUMNS_OF_WORDS.includes(key)

function withWordsInUse(column: BulkColumn, rows: { cells: Record<string, string> }[]): BulkColumn {
  const keys = COLUMNS_SHARING_WORDS.find((shared) => shared.includes(column.key)) ?? [column.key]
  const inUse = rows.flatMap(({ cells }) => keys.map((key) => cells[key] ?? ''))
  const picks = picksOfColumn(column)
  const words = knownWordsOf([...inUse, ...picks], { hasFewNewWords: FEW_NEW_WORDS.includes(column.key) })
  /* a word of the Accessories page is right as it stands, whatever the SKUs say */
  return { ...column, words: { ...words, doubtOf: (typed) => (picks.includes(typed) ? undefined : words.doubtOf(typed)) } }
}

/* ==== DROP-DOWNS FROM THE ACCESSORIES PAGE ==== */

/* A text column may hold any word, so its drop-down only offers; "Others…" left in a cell is refused until the word is typed over it (Ravi, 26 Dec). */
const withPicks = (column: BulkColumn, picks: string[], isToType = isWordMissing): BulkColumn =>
  ({ ...column, choices: [...picks, OTHERS], check: (words) => (isToType(words) ? TYPE_THE_WORD : undefined) })
const TYPE_THE_WORD = `still says ${OTHERS} Type the word you want over it`
const picksOfColumn = ({ kind, choices = [] }: BulkColumn): string[] => (kind === 'text' ? choices.filter((word) => word !== OTHERS) : [])
/* An accessory's own columns have a drop-down also while the page has no words for them yet, so all of them work alike. The cloth of a
 * ruffle or piping has one only when the page names it. */
function withLinePicks(master: Master, column: BulkColumn): BulkColumn {
  const about = lineOfColumn(column.key, linesWithColumns(master))
  const picks = about ? picksOfLine(master, about.kind)[about.part] : []
  return about && (picks.length > 0 || !isOfFabricLine(column.key)) ? withPicks(column, picks) : column
}

/* The sheets with only these rows on them, and no sheet for new SKUs, whose codes must be checked against every row.
 * A row sharing its code with one of these comes along, as a change goes by the code. */
export function onlyThese(tables: BulkTable[], rows: MasterRow[]): BulkTable[] {
  const codes = new Set(rows.map((row) => String(row.values.sku ?? '')))
  return tables.filter((table) => !table.isNew).map((table) => ({ ...table, isPart: true, rows: table.rows.filter((row) => codes.has(row.code)) }))
}

/* The master's columns in the master's own order (Ravi, 24 Dec: the sheet did not follow the master), the SKU first as it stays in view,
 * then the boxes the table keeps hidden. A box left off the sheet keeps what it says when its SKU is changed there. */
export function sheetColumnsOf(master: Master): BulkColumn[] {
  const code = codeFieldOf(master)
  const fields = new Map(master.fields.filter((field) => !field.isOffSheet).map((field) => [field.key, columnOf(field, field === code)]))
  const inTable = (master.usualColumns ?? []).flatMap((group) => group.keys).flatMap((key) =>
    columnsInPlaceOf(master, key)?.map((column) => withLinePicks(master, wideEnough(column))) ?? fields.get(key) ?? [])
  return [...new Set([...[fields.get(code.key)!], ...inTable, ...fields.values()])]
}
const wideEnough = (column: BulkColumn): BulkColumn => ({ width: widthFor(column.label), ...column })

const STATE_COLUMN: BulkColumn = { key: ROW_STATE_COLUMN, label: 'State', kind: 'choice', choices: ['Active', 'Inactive'], isNeeded: true, width: 100 }
/* the unit may stay blank: the old master never said what the filling is counted in */
/* A kind no longer offered that a SKU still has stays allowed, or its line would stop the whole save. */
const accessoryColumnsOf = (master: Master, kindsInUse: string[], picks = picksOfAnyLine(master)): BulkColumn[] => [
  { key: 'kind', label: 'Accessory', kind: 'choice', choices: [...new Set([...accessoryKindsOf(master), ...kindsInUse.filter(Boolean)])], isNeeded: true },
  withPicks({ key: 'type', label: 'Type or fabric', kind: 'text', width: WIDE_COLUMN }, picks.types, isChoiceLeft),
  { key: 'colour', label: 'Colour', kind: 'text' },
  withPicks({ key: 'size', label: 'Length or size', kind: 'text' }, picks.sizes, isChoiceLeft),
  { key: 'use', label: 'Used per piece', kind: 'number' },
  { key: 'unit', label: 'Unit', kind: 'choice', choices: ACCESSORY_UNITS, width: 90 },
]

/* A box with a size is there. A process type says nothing about the ruffle: that can stand on the Other accessories sheet. */
const FILLS: Record<string, BulkColumn['fills']> = { boxSize: { key: 'box', words: 'Yes' }, ...BRAND_FILLS_LABEL }

const codeFieldOf = (master: Master): MasterField => master.fields.find((f) => f.key === master.codeKey) ?? master.fields[0]

function columnOf(field: MasterField, isCode: boolean): BulkColumn {
  const label = boxLabelOf(field)
  const column: BulkColumn = { key: field.key, label, kind: field.kind, width: isCode ? CODE_WIDTH : widthFor(label), ...(field.choices && { choices: field.choices }), ...(isCode && { isCode }), ...(field.isRequired && { isNeeded: true }), ...(field.key in FILLS && { fills: FILLS[field.key] }), ...(field.key in LABEL_NEEDS && { neededWith: LABEL_NEEDS[field.key] }), ...((field.format || field.mustBeWhole) && { check: (words: string) => columnProblem(field, words) }) }
  /* Others is typed here: every accessory of the page has columns of its own on this sheet */
  return isPickedFromPage(field.key) || DYEING_KEYS.includes(field.key) ? withPicks(column, field.picks ?? []) : column
}

/* The form's own rule for a box, worded to follow the column's name on the sheet, which puts the last full stop itself. A figure of 0
 * or below is refused by the sheet already. */
function columnProblem(field: MasterField, words: string): string | undefined {
  const problem = looksProblem({ ...field, label: '' }, words)?.trim().replace(/\.$/, '')
  return problem && field.format ? `does not look right. ${problem}` : problem
}

/* a heading is read in full */
function widthFor(label: string): number {
  return Math.max(COLUMN_WIDTH, label.length * LETTER_WIDTH + FILTER_BUTTON)
}

function cellsOf(row: MasterRow, lines: LineColumns[]): Record<string, string> {
  const typed = Object.entries(row.values).map(([key, value]) => [key, value === true ? 'Yes' : value === false ? '' : String(value ?? '')])
  return { ...Object.fromEntries(typed), ...accessoryCellsOf(row, lines), [ROW_STATE_COLUMN]: row.isActive ? 'Active' : 'Inactive' }
}

/* ==== THE AGREED CHANGES PUT BACK ==== */

/* Every row with its changes, then the new SKUs at the end, as the New SKU form adds them. */
export function rowsAfterBulkEdit(master: Master, rows: MasterRow[], { changes, added }: Pick<BulkReview, 'changes' | 'added'>, makeId = newRowId): MasterRow[] {
  const codeKey = codeFieldOf(master).key, lineColumns = linesWithColumns(master)
  const isOfLine = ({ key }: BulkChange) => key === ACCESSORY_TABLE || isAccessoryColumn(key, lineColumns)
  const byCode = new Map<string, BulkChange[]>()
  for (const change of changes) byCode.set(change.code, [...(byCode.get(change.code) ?? []), change])
  const withChanges = (row: MasterRow, own: BulkChange[] = []) => {
    if (own.length === 0) return row
    const boxed = own.filter((change) => !isOfLine(change)).reduce((changed, change) => rowWithChange(master, changed, change), row)
    return withLineChanges(withLabelAnswer(boxed, row), own.filter(isOfLine), lineColumns)
  }
  const newRow = (code: string): MasterRow => {
    const blank = blankRow(master)
    return { ...blank, id: makeId(), values: { ...blank.values, [codeKey]: code }, accessories: [] }
  }
  return [
    ...rows.map((row) => withChanges(row, byCode.get(String(row.values[codeKey] ?? '')))),
    ...added.map((sku) => withChanges(newRow(sku.code), sku.changes)),
  ]
}

/* The accessory columns and the Other accessories sheet together make the row's lines, so they are put back in one step. */
function withLineChanges(row: MasterRow, changes: BulkChange[], lines: LineColumns[]): MasterRow {
  if (changes.length === 0) return row
  const cells = Object.fromEntries(changes.filter(({ key }) => key !== ACCESSORY_TABLE).map(({ key, after }) => [key, after]))
  const accessories = filledAccessories(linesAfter(row, cells, { lines, sheetLines: changes.find(({ key }) => key === ACCESSORY_TABLE)?.lines }))
  return { ...row, values: valuesAfterAnswers(row, cells, { lines, after: accessories }), accessories }
}

function rowWithChange(master: Master, row: MasterRow, change: BulkChange): MasterRow {
  if (change.key === ROW_STATE_COLUMN) return { ...row, isActive: change.after === 'Active' }
  return { ...row, values: { ...row.values, [change.key]: keptAs(master.fields.find((f) => f.key === change.key), change.after) } }
}

/* The words of a cell in the form the row keeps them: yes/no as true or false, the rest as the card keeps it. */
function keptAs(field: MasterField | undefined, words: string): string | number | boolean {
  return field?.kind === 'yesno' ? words === 'Yes' : keptValue(asPicked(field, words), field)
}
