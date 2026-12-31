/*
 * Rules that read a master's rows, the same for every master: which row
 * already holds a code, how two values sort, and what today's business
 * date is. Kept apart from masterList, which only describes the masters.
 */
import type { Master, MasterRow } from './masterShape.ts'
import { SKU_COUNT_COLUMN } from '../recipe/recipes.ts'
import { accessoriesText } from './accessories/skuAccessories.ts'

type CellValue = string | number | boolean | undefined

/* ==== ONE ROW PER CODE ==== */

/* The other row for the same thing, when several fields together say what a row is for, e.g. a recipe's product. */
export function rowWithSameKey(rows: MasterRow[], row: MasterRow, keyOf: (row: MasterRow) => string): MasterRow | undefined {
  const key = keyOf(row)
  if (key === '') return undefined
  return rows.find((other) => other.id !== row.id && keyOf(other) === key)
}

/* The other row that already holds this code (capitals and spaces ignored), so a SKU is never added twice.
 * A blank code matches nothing: the form asks for it separately. */
export function rowWithSameCode(rows: MasterRow[], row: MasterRow, codeKey: string): MasterRow | undefined {
  const code = codeOf(row, codeKey)
  if (code === '') return undefined
  return rows.find((other) => other.id !== row.id && codeOf(other, codeKey) === code)
}

function codeOf(row: MasterRow, codeKey: string): string {
  return String(row.values[codeKey] ?? '').trim().toLowerCase()
}

/* ==== SORTING ==== */

/* made once: making these for each of 9,000 SKUs froze the search for half a second */
const readingOrder = new Intl.Collator('en', { numeric: true, sensitivity: 'base' })
/* "26 Dec 2026" of a date kept as 2026-12-26 */
export const dayInWords = (isoDay: string): string => DAY_IN_WORDS.format(new Date(`${isoDay}T00:00:00Z`))
const DAY_IN_WORDS = new Intl.DateTimeFormat('en-IN', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' })
const indiaDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' })

/* How two cells of one column sort: blanks (and "no") always last, so "yes" comes first; numbers by size;
 * dates (YYYY-MM-DD) and text in reading order with numbers inside text read as numbers (SKU-2 before SKU-10). */
export function compareCells(a: CellValue, b: CellValue): number {
  const aBlank = isBlankCell(a)
  const bBlank = isBlankCell(b)
  if (aBlank || bBlank) return Number(aBlank) - Number(bBlank)
  if (isPlainNumber(a) && isPlainNumber(b)) return Number(a) - Number(b)
  const [aLead, bLead] = [LEADING_NUMBER.exec(String(a)), LEADING_NUMBER.exec(String(b))]
  if (aLead && bLead && figureOf(aLead) !== figureOf(bLead)) return figureOf(aLead) - figureOf(bLead)
  return readingOrder.compare(String(a), String(b))
}

/* the figure a cell starts with, so "0.35 kg" sorts before "0.7 kg" and "900 tables" before "1,200 tables"; in a list such as "10,12" it is only the 10 */
const LEADING_NUMBER = /^(\d{1,3}(,\d{2})*,\d{3}|\d+)(\.\d+)?/
const figureOf = (lead: RegExpExecArray): number => Number(lead[0].replaceAll(',', ''))

/* The table flips an ascending comparison for Z to A; a blank must stay last both ways, so it is flipped here first. */
export type SortDirection = 'ascending' | 'descending'
export function compareCellsFor(direction: SortDirection, a: CellValue, b: CellValue): number {
  const order = compareCells(a, b)
  const hasBlank = isBlankCell(a) || isBlankCell(b)
  return hasBlank && direction === 'descending' ? -order : order
}

/* "0.95" and 0.95 alike, so a typed decimal sorts by size: 0.25 before 0.5 */
const PLAIN_NUMBER = /^-?(\d+\.?\d*|\.\d+)$/
function isPlainNumber(value: CellValue): boolean {
  return typeof value === 'number' || (typeof value === 'string' && PLAIN_NUMBER.test(value.trim()))
}

/* The figure as typed, without the commas the page itself writes: "1,50,000" is 150000. Only a properly grouped figure
 * loses them: "1,5" and "0,500" may mean a decimal, so they stay as typed and are refused. */
const GROUPED_FIGURE = /^[1-9]\d{0,2}(,\d{2,3})*,\d{3}(\.\d+)?$/
export function plainFigure(typed: string): string {
  const text = typed.trim()
  return GROUPED_FIGURE.test(text) ? text.replaceAll(',', '') : text
}

/* What is wrong with a typed number, or undefined. Blank is allowed: it may not be known yet. */
export function numberProblem(typed: string, name: string, rule: { mustBeAboveZero?: boolean; mustBeWhole?: boolean }): string | undefined {
  const text = plainFigure(typed)
  if (text === '') return undefined
  if (!PLAIN_NUMBER.test(text)) return `${name} must be a number, such as 2.5.`
  if (rule.mustBeAboveZero && Number(text) <= 0) return `${name} must be more than 0. Leave it blank if it is not known.`
  if (rule.mustBeWhole && !Number.isInteger(Number(text))) return `${name} must be a whole number, such as 12.`
  return undefined
}

function isBlankCell(value: CellValue): boolean {
  return value === undefined || value === false || String(value).trim() === ''
}

/* ==== DATES ==== */

/* Business dates are India dates, written YYYY-MM-DD. */
export function indiaToday(now: Date = new Date()): string {
  return indiaDate.format(now)
}

/* The same day some months later; a day the month lacks moves back to its last day (30 Nov + 3 months = 28 Feb). */
export function addMonths(isoDate: string, months: number): string {
  const [year, month, day] = isoDate.split('-').map(Number)
  const firstOfTarget = new Date(Date.UTC(year, month - 1 + months, 1))
  const daysInTarget = new Date(Date.UTC(firstOfTarget.getUTCFullYear(), firstOfTarget.getUTCMonth() + 1, 0)).getUTCDate()
  firstOfTarget.setUTCDate(Math.min(day, daysInTarget))
  return firstOfTarget.toISOString().slice(0, 10)
}

/* ==== SEARCH ==== */

/* Everything a row says on screen, in small letters. A yes/no counts only through the words the table shows for it,
 * so searching "true" does not bring up half the list. How many SKUs a recipe has is no word of it: "16" means the size. */
export function searchTextOf(master: Master, row: MasterRow): string {
  const unitOf = new Map(master.fields.map((f) => [f.key, f.unit ?? '']))
  const typed = Object.entries(row.values)
    .filter(([, v]) => typeof v !== 'boolean' && v !== '')
    .map(([key, v]) => `${v} ${unitOf.get(key) ?? ''}`)
  const worked = (master.workedColumns ?? []).filter((c) => c.key !== SKU_COUNT_COLUMN).map((c) => c.value(row))
  return searchWords([...typed, ...worked, accessoriesText(row), row.isActive ? '' : 'Inactive'].join(' '))
}

/* Small letters, single spaces, no : ; , · and one way of writing a size (60x90, with or without inch marks) so "zip 20 in" typed as the table shows it finds "Zip: 20 in, 1 pc". */
export function searchWords(text: string): string {
  return text.toLowerCase().replace(/(\d)\s*["”″]/g, '$1').replace(/[:;,·\s]+/g, ' ').replace(/(\d) ?[x×] ?(?=\d)/g, '$1x').trim()
}

/* Every word typed must be there, in any order: "sage tablecloth 60x90" finds "Tablecloth 60 × 90 Sage Green". */
export function matchesSearch(text: string, search: string): boolean {
  const said = searchWords(text)
  return searchWords(search).split(' ').every((word) => said.includes(word))
}
