/*
 * The Excel side of SKU codes (Ravi, 24 Dec: "including the excel feature"): the base code template,
 * an uploaded sheet read into base codes, and the list on screen as a file.
 *
 * Errors: an upload never saves by itself. A line that cannot be used is named with its row number,
 * the good lines can still be saved, and a sheet without the needed headings is refused as a whole.
 */
import type { MasterRow } from '../../shared/masterShape.ts'
import { csvText } from '../../shared/excel/excelFile.ts'
import { newRowId } from '../../shared/card/formRules.ts'
import type { Grid } from '../../shared/excel/spreadsheetFile.ts'
import { DATE_CELL, EXCEL_ERROR } from '../../shared/excel/spreadsheetFile.ts'
import type { SkuLine } from './skuCodes.ts'
import { brandsOffered, isOfBrand, offeredBrand, wholeSkuFinder, wordsIn } from './skuCodes.ts'

/* ==== TEMPLATE AND DOWNLOAD ==== */

const TEMPLATE_HEADINGS = ['Brand', 'Category', 'Sub category', 'Size', 'Base code']
export const baseCodeTemplate = (): string => csvText([TEMPLATE_HEADINGS])

const SAY_STATE: Record<SkuLine['state'], string> = { new: 'New', have: 'In master', hasOther: 'Has another SKU', taken: 'Taken', twice: 'Given twice' }

/* What the "In master" column says about a line, on screen and in the file. */
export function stateText({ sku, state, owner }: SkuLine): string {
  if (sku === '') return ''
  if (state === 'taken') return `Taken by ${owner || 'a SKU with no colour'}`
  return state === 'hasOther' ? `Already has ${owner}` : SAY_STATE[state]
}

export function skuLinesAsCsv(lines: SkuLine[], { brand, colour, code }: { brand: string; colour: string; code: string }): string {
  return csvText([
    ['Brand', 'Colour code', 'Colour', 'Category', 'Sub category', 'Size', 'Base code', 'SKU', 'In master'],
    ...lines.map((line) => ({ ...line, says: stateText(line) })).map(({ base, sku, says }) => [
      brand, code, colour, wordsIn(base, 'articleType'), wordsIn(base, 'subtype'), wordsIn(base, 'size'), wordsIn(base, 'base'), sku,
      says,
    ]),
  ])
}

/* ==== UPLOAD ==== */

/* each box under the headings people use; the old ERP's own sheet says Article and Subtype */
const HEADINGS: Record<string, string[]> = {
  base: ['base code'], articleType: ['category', 'article', 'article type'], subtype: ['sub category', 'subcategory', 'subtype', 'sub type'], size: ['size'], brand: ['brand'],
}
const NEEDED = [['articleType', 'Category'], ['subtype', 'Sub category'], ['size', 'Size']]

export type UploadPlan = { rows: MasterRow[]; added: number; changed: number; unchanged: number; leftOut: { row: number; why: string }[] }

const asHeading = (cell: string) => cell.trim().toLowerCase().replace(/\s+/g, ' ')

/* The SKU codes window as an upload finds it: the brand picked there, and the SKUs of the master. */
export type UploadWindow = { pickedBrand: string; skus: MasterRow[] }

/* What the sheet would do to the base codes kept here: `rows` is the whole list after it. */
export function uploadPlan(sheets: Grid[], { pickedBrand, skus }: UploadWindow, kept: MasterRow[], makeId = newRowId): UploadPlan {
  const { grid, at } = sheetWithBaseCodes(sheets)
  const plan: UploadPlan = { rows: [...kept], added: 0, changed: 0, unchanged: 0, leftOut: [] }
  const seen = new Set<string>()
  const rules: LineRules = { seen, brands: brandsOffered(skus), wholeSkuProblem: wholeSkuFinder(skus, kept) }
  grid.slice(at + 1).forEach((cells, i) => {
    const row = at + i + 2 /* as Excel numbers it */
    const typed = valuesOfLine(grid[at], cells)
    if (Object.entries(typed).every(([key, value]) => key === 'brand' || value === '')) return
    const values: Record<string, string> = { ...typed, brand: typed.brand === '' ? pickedBrand : offeredBrand(typed.brand, rules.brands) ?? typed.brand }
    const why = lineProblem(values, rules)
    if (why) { plan.leftOut.push({ row, why }); return }
    seen.add(seenKey(values))
    const place = kept.findIndex((own) => isOfBrand(own, values.brand) && same(wordsIn(own, 'base'), values.base))
    if (place < 0) {
      plan.rows.push({ id: makeId(), isActive: true, values })
      plan.added++
    } else if (kept[place].isActive && Object.entries(values).every(([k, v]) => wordsIn(kept[place], k) === v)) {
      plan.unchanged++
    } else {
      plan.rows[place] = { ...kept[place], isActive: true, values }
      plan.changed++
    }
  })
  return plan
}

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()
/* two brands may use the same base code, each for its own product */
const seenKey = (values: Record<string, string>) => `${values.brand}|${values.base}`.toLowerCase()

/* The old ERP's sheet has a "Manual / Auto" line above its headings, so the heading row is the one naming the base code. */
function sheetWithBaseCodes(sheets: Grid[]): { grid: Grid; at: number } {
  for (const grid of sheets) {
    const at = grid.findIndex((cells) => (cells ?? []).some((cell) => HEADINGS.base.includes(asHeading(cell))))
    if (at < 0) continue
    const missing = NEEDED.filter(([key]) => columnOf(grid[at], key) < 0).map(([, label]) => label)
    if (missing.length > 0) throw new Error(`The sheet needs these headings too: ${missing.join(', ')}. The template has them all.`)
    return { grid, at }
  }
  throw new Error('No "Base code" heading was found in the file. Start from the base code template.')
}

const columnOf = (headings: string[], key: string) => headings.findIndex((cell) => HEADINGS[key].includes(asHeading(cell ?? '')))

function valuesOfLine(headings: string[], cells: string[]): Record<string, string> {
  const read = (key: string) => (cells[columnOf(headings, key)] ?? '').trim()
  return { base: read('base').toUpperCase(), articleType: read('articleType'), subtype: read('subtype'), size: read('size'), brand: read('brand') }
}

/* letters, digits and dashes, starting with a letter */
const BASE_CODE = /^[A-Z][A-Z0-9-]*$/

export function baseCodeProblem(base: string): string | undefined {
  return BASE_CODE.test(base.trim().toUpperCase()) ? undefined : `"${base}" is not a base code. Use letters, digits and dashes, such as RTC-6060.`
}

/* What a line is checked against: the codes on the lines above it, the brands of the window, and the SKUs of the master. */
type LineRules = { seen: Set<string>; brands: string[]; wholeSkuProblem: ReturnType<typeof wholeSkuFinder> }

function lineProblem(values: Record<string, string>, { seen, brands, wholeSkuProblem }: LineRules): string | undefined {
  const spoilt = excelProblem(values)
  if (spoilt) return spoilt
  if (values.base === '') return 'No base code.'
  const blank = NEEDED.find(([key]) => values[key] === '')
  if (blank) return `${values.base}: ${blank[1]} is blank.`
  if (!brands.includes(values.brand)) return `${values.base}: Brand "${values.brand}" is not in the list: ${brands.join(', ')}.`
  if (seen.has(seenKey(values))) return `${values.base} is on the sheet twice; the first is used.`
  return baseCodeProblem(values.base) ?? wholeSkuProblem(values.base, values.brand)
}

/* What Excel writes in a CSV for a size it took for a date: 06-Dec, Jan-02, 06-12-2026. No size or category reads like that. */
const MONTH = '(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*'
const DATE_IN_CSV = new RegExp(`^(\\d{1,2}-${MONTH}(-\\d{2,4})?|${MONTH}-\\d{2,4}|\\d{1,2}[-/]\\d{1,2}[-/]\\d{4})$`, 'i')

/* A box that Excel itself has spoilt: a failed look-up, or a size such as 6-12 turned into a date. */
function excelProblem(values: Record<string, string>): string | undefined {
  for (const [key, label] of [...NEEDED, ['base', 'Base code'], ['brand', 'Brand']]) {
    if (values[key] === DATE_CELL || (key !== 'base' && DATE_IN_CSV.test(values[key]))) return `${label} is a date in Excel. Set the column to Text and type it again.`
    if (EXCEL_ERROR.test(values[key])) return `${label} has the Excel error ${values[key]}. Put it right in Excel and upload again.`
  }
  return undefined
}
