/*
 * A filled Excel sheet read into a list (Ravi, 25 Dec: the team fills vendor details in Excel). The sheet has the
 * list's own boxes as headings; each line is a new row, or fills in the row that is already there.
 *
 * Errors: an import never saves by itself. A line passes the same checks as the add/edit card, or it is left out
 * with its row number and the reason, and the good lines can still be saved. A blank cell never empties a box.
 */
import type { Master, MasterField, MasterRow } from '../masterShape.ts'
import { blankRow, boxLabelOf, rowNameOf, valuesInUse } from '../masterShape.ts'
import { formProblemsOf, newRowId, rowToKeep } from '../card/formRules.ts'
import { withoutExcelMark } from './excelFile.ts'
import { counted } from '../parts/counted.ts'
import { sameSpelling } from '../../recipe/recipes.ts'
import type { RowChange, RowSave } from '../changes/rowChanges.ts'
import { changeCountText, changesOf, isSameRow, listAfterSave } from '../changes/rowChanges.ts'
import type { Grid, NamedSheet } from './spreadsheetFile.ts'
import { DATE_CELL, EXCEL_ERROR } from './spreadsheetFile.ts'
import { withOldLabelCell } from '../accessories/labelBoxes.ts'

export type SheetNote = { where: string; why: string }
/* `count` is what a save would do, "2 new and 5 changed", and empty when that is nothing. `leftOut`: lines that cannot be used. `notUsed`: single cells that were not taken, of a line that is used all the same. */
export type ImportPlan = { save: RowSave; count: string; changes: RowChange[]; unchanged: number; leftOut: SheetNote[]; notUsed: SheetNote[]; unreadColumns: string[] }

type Cells = Record<string, string>
/* `pageCells`: columns of our own download that the page works out or keeps elsewhere, by their heading */
type SheetLine = { where: string; cells: Cells; pageCells: Cells }

/* What the file would do to the list as it is now. */
export function importPlan(master: Master, sheets: NamedSheet[], rows: MasterRow[], makeId = newRowId): ImportPlan {
  const filled = sheetsToRead(master, sheets)
  const lines = filled.flatMap((sheet) => linesOf(master, sheet, filled.length > 1))
  if (lines.length === 0) throw new Error(`Nothing is filled in under the headings. Fill the ${master.name} sheet; the ${EXAMPLE_SHEET} sheet is not read.`)

  const readLine = lineReader(master, rows, makeId)
  const plan: Omit<ImportPlan, 'changes' | 'count'> = { save: { put: [], remove: [] }, unchanged: 0, leftOut: [], notUsed: [], unreadColumns: [...new Set(filled.flatMap((sheet) => unreadColumnsOf(master, sheet)))] }
  for (const { where, ...line } of lines) {
    const read = readLine(line)
    if ('why' in read) { plan.leftOut.push({ where, why: read.why }); continue }
    if (read.isChanged) plan.save.put.push(read.row)
    else plan.unchanged++
    if (read.notUsed.length > 0) plan.notUsed.push({ where, why: `${rowNameOf(master, read.row)}: ${read.notUsed.join(', ')}` })
  }
  const after = listAfterSave({ rows, before: {} }, plan.save)
  return { ...plan, count: changeCountText(after.before), changes: changesOf(master, after) }
}

/* What happens to one row, in words. A blank cell changes nothing, so a box that says nothing afterwards was answered No. */
export const changeInWords = ({ isNew, boxes, row }: RowChange): string =>
  (isNew ? `New, ${counted(Object.values(row.values).filter((value) => value !== '' && value !== false).length, 'detail')} filled in`
    : boxes.map((box) => `${box.label}: ${box.before || 'blank'} → ${box.after || 'No'}`).join('; '))

/* ==== THE SHEETS AND THEIR HEADINGS ==== */

const EXAMPLE_SHEET = 'Example'

/* The headings may stand below a title. A heading row names every box a row cannot do without. */
type FoundSheet = { name: string; grid: Grid; at: number }

function sheetsToRead(master: Master, sheets: NamedSheet[]): FoundSheet[] {
  const open = sheets.filter((sheet) => !sheet.isHidden && sameSpelling(sheet.name) !== sameSpelling(EXAMPLE_SHEET))
  const found = open.map(({ name, grid }) => ({ name, grid, at: grid.findIndex((cells) => hasNeededHeadings(master, cells ?? [])) })).filter(({ at }) => at >= 0)
  if (found.length > 0) return found
  throw new Error(`No sheet with the headings ${neededFields(master).map((field) => `“${field.label}”`).join(' and ')} was found in the file.`)
}

/* where old files that only change a few columns must still be taken, the first box's heading is enough */
const neededFields = (master: Master) => master.fields.filter((field, i) => i === 0 || (field.isRequired && !master.sheet))
const hasNeededHeadings = (master: Master, cells: string[]) => neededFields(master).every((field) => columnOf(cells, field) >= 0)

/* The blank sheet marks the boxes that must be filled with a star, and Excel's plain CSV writes ₹ as a question mark. */
const asHeading = (cell = '') => sameSpelling(cell.replace(/\*\s*$/, '').replace(/\([₹?]\)/, ''))
const columnOf = (headings: string[], field: MasterField) => headedBy(Array.from(headings, asHeading), { label: boxLabelOf(field), alsoHeaded: field.alsoHeaded })
/* the column under our heading, or under one the old files used */
const headedBy = (headings: string[], { label, alsoHeaded = [] }: { label: string; alsoHeaded?: string[] }): number =>
  [label, ...alsoHeaded].map((words) => headings.indexOf(asHeading(words))).find((column) => column >= 0) ?? -1

function linesOf(master: Master, sheet: FoundSheet, isOneOfMany: boolean): SheetLine[] {
  const { boxes, page } = columnsOf(master, sheet)
  const cellsAt = (words: string[], columns: Column[]): Cells =>
    Object.fromEntries(columns.map(({ key, column }) => [key, withoutExcelMark((words[column] ?? '').trim())]).filter(([, cell]) => cell !== ''))
  return sheet.grid.slice(sheet.at + 1).flatMap((words = [], i) => {
    const cells = withOldLabelCell(cellsAt(words, boxes))
    const row = sheet.at + i + 2 /* as Excel numbers it */
    return Object.keys(cells).length === 0 ? [] : [{ where: isOneOfMany ? `${sheet.name}, ${row}` : String(row), cells, pageCells: cellsAt(words, page) }]
  })
}

type Column = { key: string; column: number }
/* The heading of our own download for active or inactive. A vendor's address has a State too, so its words tell the two apart. */
const ROW_STATE = 'State'
const ROW_STATES = ['active', 'inactive']
/* the old Masters page's lists of words said it this way, and its sheets set it (review, 30 Dec) */
const IN_USE = ['active', 'in use']
const RETIRED = ['inactive', 'retired']
const statesOf = (master: Master): string[] => (master.takesState ? [...IN_USE, ...RETIRED] : ROW_STATES)

/* Which column holds which box, and which ones only our own download has. */
function columnsOf(master: Master, sheet: FoundSheet): { boxes: Column[]; page: Column[] } {
  const headings = Array.from(sheet.grid[sheet.at], asHeading)
  const rowState = headings.findIndex((heading, column) => {
    const words = wordsUnder(sheet, column).map((cell) => cell.toLowerCase())
    return heading === asHeading(ROW_STATE) && words.length > 0 && words.every((word) => statesOf(master).includes(word))
  })
  const others = headings.map((heading, column) => (column === rowState ? '' : heading))
  const placed = (keys: { key: string; label: string; alsoHeaded?: string[] }[]) => keys.map((one) => ({ key: one.key, column: headedBy(others, one) })).filter(({ column }) => column >= 0)
  /* a heading that our download gives to an accessory's Yes or No, such as Filler, is not the worked-out column of that name */
  const ofAccessories = new Set((master.accessoryPicks?.lines ?? []).flatMap(({ columns }) => columns.map(({ label }) => asHeading(label))))
  const worked = (master.sheet ? [] : master.workedColumns ?? []).filter(({ label }) => !ofAccessories.has(asHeading(label))).map(({ label }) => ({ key: label, label }))
  return {
    boxes: placed([...master.fields.map((field) => ({ key: field.key, label: boxLabelOf(field), alsoHeaded: field.alsoHeaded })), ...(master.sheet?.columns ?? [])]),
    page: [...placed(worked), ...(rowState < 0 ? [] : [{ key: ROW_STATE, column: rowState }])],
  }
}

const wordsUnder = ({ grid, at }: FoundSheet, column: number): string[] => grid.slice(at + 1).map((cells) => (cells?.[column] ?? '').trim()).filter(Boolean)

/* Columns with words in them that nobody reads, such as one the team added or a second Phone: said, so its words are not lost unseen. */
function unreadColumnsOf(master: Master, sheet: FoundSheet): string[] {
  const { boxes, page } = columnsOf(master, sheet)
  const read = new Set([...boxes, ...page].map(({ column }) => column))
  const widest = sheet.grid.reduce((most, cells) => Math.max(most, cells?.length ?? 0), 0)
  return Array.from({ length: widest }, (_, column) => column)
    .filter((column) => !read.has(column) && wordsUnder(sheet, column).length > 0)
    .map((column) => {
      const heading = (sheet.grid[sheet.at][column] ?? '').trim()
      if (heading === '') return `column ${columnLetters(column)}, which has no heading`
      return boxes.some((box) => asHeading(sheet.grid[sheet.at][box.column]) === asHeading(heading)) ? `the second ${heading} (column ${columnLetters(column)})` : heading
    })
}
/* 0 is A, 26 is AA, as Excel names them */
const columnLetters = (column: number): string => (column < 26 ? '' : columnLetters(Math.floor(column / 26) - 1)) + String.fromCharCode(65 + (column % 26))

/* ==== ONE LINE ==== */

type ReadLine = { why: string } | { row: MasterRow; isChanged: boolean; notUsed: string[] }

/* Reads the lines one after another, as a line may not repeat one above it. */
function lineReader(master: Master, rows: MasterRow[], makeId: () => string): (line: Omit<SheetLine, 'where'>) => ReadLine {
  const keyOf = (row: MasterRow) => master.rowKeyOf?.(row) ?? sameSpelling(row.values[master.fields[0].key])
  const boxes = new Map(master.fields.map((field) => [field.key, { field, read: cellReader(field, rows) }]))
  const seen = new Set<string>()

  return ({ cells, pageCells }) => {
    const read = Object.entries(cells).filter(([key]) => boxes.has(key)).map(([key, cell]) => ({ key, ...boxes.get(key)!.read(cell) }))
    const otherCells = Object.fromEntries(Object.entries(cells).filter(([key]) => !boxes.has(key)))
    const values = Object.fromEntries(read.flatMap(({ key, value }) => (value === undefined ? [] : [[key, value]])))
    const problems = Object.fromEntries(read.flatMap(({ key, problem }) => (problem === undefined ? [] : [[key, problem]])))

    const blank = blankRow(master)
    const typed: MasterRow = { ...blank, id: makeId(), values: { ...blank.values, ...values } }
    const name = rowNameOf(master, typed)
    const key = keyOf(typed)
    const there = key === '' ? [] : rows.filter((row) => keyOf(row) === key)
    if (there.length > 1) return { why: `${name} is in the list ${there.length} times, so it is not clear which one to change.` }
    const isInUse = stateSaid(master, pageCells[ROW_STATE])
    if (there[0]?.isActive === false && isInUse === undefined) return { why: `${name} is in the list as inactive. Make it active there first.` }

    const now = there[0]
    const boxed = now ? withFilledBoxes(master, now, values) : typed
    const sheet = master.sheet?.fill(boxed, otherCells, now ?? blank) ?? { row: boxed, problems: [] }
    const stated = isInUse === undefined ? sheet.row : { ...sheet.row, isActive: isInUse }
    const { row, notUsed } = withoutOtherBoxes(master, stated, now ?? blank)
    const why = { ...formProblemsOf(master, row, rows), ...problems }
    if (Object.keys(why).length > 0 || sheet.problems.length > 0) return { why: [problemsInWords(master, name, why), ...sheet.problems].join(' ') }
    if (key !== '' && seen.has(key)) return { why: `${name} is on the sheet twice; the first is used.` }
    seen.add(key)

    const kept = rowToKeep(master, row, now)
    /* stray spaces the ERP has in a box are no change of ours */
    const isChanged = !now || !isSameRow(rowToKeep(master, now, now), kept)
    return { row: kept, isChanged, notUsed: [...notUsed, ...pageCellsChanged(master, now, pageCells)] }
  }
}

/* The list keeps its own spelling of a name it already has. A cell that says what the box says is no change, however old or odd. */
function withFilledBoxes(master: Master, now: MasterRow, values: MasterRow['values']): MasterRow {
  const isName = (key: string) => master.fields.some((field, i) => field.key === key && (i === 0 || field.isPartOfKey))
  const isNews = (key: string) => String(values[key]) !== String(now.values[key] ?? '').trim()
  return { ...now, values: { ...now.values, ...Object.fromEntries(Object.entries(values).filter(([key]) => !isName(key) && isNews(key))) } }
}

/* A cutting rate typed for a printer is about work this vendor does not do: the box stays as it was, and it is said. */
function withoutOtherBoxes(master: Master, filled: MasterRow, before: MasterRow): { row: MasterRow; notUsed: string[] } {
  const other = master.fields.filter((field) => field.isFor && !field.isFor(filled) && String(filled.values[field.key] ?? '') !== String(before.values[field.key] ?? ''))
  const asBefore = Object.fromEntries(other.map(({ key }) => [key, before.values[key] ?? '']))
  return { row: { ...filled, values: { ...filled.values, ...asBefore } }, notUsed: other.map((field) => `${boxLabelOf(field)} (not asked for this vendor)`) }
}

/* Rates, Capacity and Active or Inactive typed over in our own download: they are not read, so it is said. A new row has none of them yet. */
function pageCellsChanged(master: Master, now: MasterRow | undefined, pageCells: Cells): string[] {
  const isTypedOver = (label: string, said: string | number) => label in pageCells && sameSpelling(pageCells[label]) !== sameSpelling(said)
  const worked = (master.workedColumns ?? []).filter((column) => isTypedOver(column.label, now ? column.value(now) : ''))
  return [
    ...worked.map((column) => `${column.label} (fill in its own boxes instead)`),
    ...(!master.takesState && isTypedOver(ROW_STATE, 'active') ? ['Inactive (turn the vendor off on the page instead)'] : []),
  ]
}

/* What the State cell says of a list whose sheet may set it; undefined where it says nothing. */
const stateSaid = (master: Master, cell: string | undefined): boolean | undefined =>
  (master.takesState && cell ? IN_USE.includes(cell.toLowerCase()) : undefined)

/* A phone's own words do not say which box they are about. */
function problemsInWords(master: Master, name: string, problems: Record<string, string>): string {
  const says = master.fields.filter((field) => field.key in problems).map((field) => (field.format ? `${field.label}: ${problems[field.key]}` : problems[field.key]))
  return [name && `${name}:`, ...says].filter(Boolean).join(' ')
}

/* ==== ONE CELL ==== */

type ReadCell = { value?: string | boolean; problem?: string }
const YES = ['yes', 'y', 'true', '1']
const NO = ['no', 'n', 'false', '0']

function cellReader(field: MasterField, rows: MasterRow[]): (cell: string) => ReadCell {
  const choices = field.kind === 'choice' ? [...new Set([...(field.choices ?? []), ...valuesInUse(rows, field.key)])] : []
  return (cell) => {
    if (cell === DATE_CELL) return { problem: `${field.label} is a date in Excel. Set the column to Text and type it again.` }
    if (EXCEL_ERROR.test(cell)) return { problem: `${field.label} has the Excel error ${cell}. Put it right in Excel and import again.` }
    if (field.kind === 'yesno') return yesOrNo(field, cell)
    const said = field.fromSheet?.(cell) ?? cell
    return field.kind === 'choice' ? choiceFor(field, choices, said) : { value: said }
  }
}

function yesOrNo(field: MasterField, cell: string): ReadCell {
  const word = cell.toLowerCase()
  if (YES.includes(word)) return { value: true }
  return NO.includes(word) ? { value: false } : { problem: `${field.label} must be Yes or No, not “${cell}”.` }
}

function choiceFor(field: MasterField, choices: string[], cell: string): ReadCell {
  const value = choices.find((choice) => sameSpelling(choice) === sameSpelling(cell))
  if (!value && field.takesAnyWord) return { value: cell }
  return value ? { value } : { problem: `${field.label} “${cell}” is not in the list: ${(field.choices ?? []).join(', ')}.` }
}
