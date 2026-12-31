/*
 * Download a master's rows as a file Excel opens (11 Dec meeting: "All Greige
 * and RFD information should be exportable to Excel"). It writes CSV, which
 * Excel opens directly, so no extra library is needed.
 */
import type { Master, MasterRow } from '../masterShape.ts'
import { boxLabelOf } from '../masterShape.ts'
import { accessoryCellsOf, columnsInPlaceOf, linesOffColumns, linesWithColumns } from '../accessories/accessoryColumns.ts'
import { sheetColumnsOf } from '../../sku/bulk-edit/bulkTables.ts'
import { accessoryText } from '../accessories/skuAccessories.ts'
import { columnChoices, ROW_STATE_COLUMN, valueInColumn } from '../list/columnChoice.ts'
import { isOnClaude, saveFromSharedPage } from '../../../../../database/masters/sharedCopy.ts'

/* Excel runs a cell that starts with one of these as a formula. */
const FORMULA_START = /^[=+\-@\t\r]/
/* What Excel changes by itself on opening the file: 6-12 and 1/2 become dates, 0012 loses its zeros, 12E5 and a long code become figures.
 * A date as the master keeps it (2026-09-01) is left alone: in Excel it should be a date. */
const CHANGED_BY_EXCEL = /^(?!\d{4}-\d{2}-\d{2}$)(\d{1,4}[-/]\d{1,2}([-/]\d{1,4})?|0\d+|\d+E\d+|\d{12,})$/i
const LONGEST_FORMULA_TEXT = 255 /* Excel refuses longer words inside a formula */

/* The file's text: one heading row, then one line per row. The columns stand as in the table (Ravi's order, 24 Dec), hidden ones too;
 * then the boxes only the form shows, and the state last. A box is headed as on the Bulk edit sheet, so the rows can be pasted back there. */
export function masterAsCsv(master: Master, rows: MasterRow[]): string {
  if (master.sheet) return everythingAsCsv(master, rows)
  const columns = [
    master.fields[0],
    ...columnChoices(master).filter((c) => c.key !== 'picture' && c.key !== ROW_STATE_COLUMN),
    ...master.fields.slice(1).filter((f) => f.isFormOnly),
  ]
  const boxHeadings = new Map(master.fields.map((f) => [f.key, boxLabelOf(f)]))
  const fileColumns: FileColumn[] = columns.flatMap((c) => (master.hasSkuCodes && columnsInPlaceOf(master, c.key) ? accessoryFileColumns(master, c.key) :
    { heading: boxHeadings.get(c.key) ?? c.label, value: (row: MasterRow) => valueInColumn(master, c.key, row) }))
  const headings = [...fileColumns.map((c) => c.heading), 'State']
  const lines = rows.map((row) => [
    ...fileColumns.map((c) => cellForExcel(c.value(row))),
    row.isActive ? 'Active' : 'Inactive',
  ])
  return linesOfCsv([headings, ...lines])
}

type FileColumn = { heading: string; value: (row: MasterRow) => string | number | boolean | undefined }

/* Every box as it is held, then the columns that are no box, so the import reads the file back without losing anything. */
function everythingAsCsv(master: Master, rows: MasterRow[]): string {
  const columns: FileColumn[] = [
    ...master.fields.map((field) => ({ heading: boxLabelOf(field), value: (row: MasterRow) => row.values[field.key] })),
    ...master.sheet!.columns.flatMap(({ label, value }) => (value ? [{ heading: label, value }] : [])),
  ]
  return linesOfCsv([columns.map((column) => column.heading), ...rows.map((row) => columns.map((column) => cellForExcel(column.value(row))))])
}

/* On the SKU master the cloths, zips and tags stand as Bulk edit has them: "Yes · Cambric" pasted back there would be taken for the cloth's name.
 * What has no column there stays in words under Accessories. */
function accessoryFileColumns(master: Master, key: string): FileColumn[] {
  const lines = linesWithColumns(master)
  const columns = (columnsInPlaceOf(master, key) ?? []).map((column) => ({ heading: column.label, value: (row: MasterRow) => figureOrWords(accessoryCellsOf(row, lines)[column.key], column.kind) }))
  return key === 'accessories' ? [...columns, { heading: 'Other accessories', value: (row) => linesOffColumns(row, lines).map(accessoryText).join('; ') }] : columns
}
const figureOrWords = (words: string, kind: string) => (kind === 'number' && words !== '' && Number.isFinite(Number(words)) ? Number(words) : words)

const linesOfCsv = (lines: string[][]) => lines.map((cells) => cells.map(quoted).join(',')).join('\r\n')

/* Any lines of words as the file's text, each cell made safe for Excel. */
export const csvText = (lines: string[][]): string => linesOfCsv(lines.map((cells) => cells.map(cellForExcel)))

/* An empty sheet with the headings of the chosen fields, in the words of Bulk edit's New SKUs sheet, where it is pasted once filled in. */
export function templateAsCsv(master: Master, fieldKeys: string[]): string {
  return fieldKeys.flatMap((key) => master.fields.find((f) => f.key === key) ?? []).map((field) => quoted(boxLabelOf(field))).join(',')
}

export function downloadMasterForExcel(master: Master, rows: MasterRow[], today: string): void {
  downloadCsv(`${master.name} ${today}.csv`, masterAsCsv(master, rows))
}

/* The template with every column of the master, those of Bulk edit's New SKUs sheet, where it is pasted. */
export const fullTemplateAsCsv = (master: Master): string =>
  (master.sheet ? everythingAsCsv(master, []) : sheetColumnsOf(master).map((column) => quoted(column.label)).join(','))

export function downloadFullTemplateForExcel(master: Master): void {
  downloadCsv(`${master.name} template.csv`, fullTemplateAsCsv(master))
}

export function downloadTemplateForExcel(master: Master, fieldKeys: string[], kind: string): void {
  downloadCsv(`${master.name} ${kind}.csv`, templateAsCsv(master, fieldKeys))
}

export function downloadCsv(fileName: string, csv: string): void {
  /* the byte-order mark tells Excel the file is UTF-8, so ₹ and Hindi names show correctly */
  const file = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' })
  if (isOnClaude()) return void saveFromSharedPage(fileName, file)
  const link = document.createElement('a')
  link.href = URL.createObjectURL(file)
  link.download = fileName
  link.click()
  URL.revokeObjectURL(link.href)
}

function cellForExcel(value: string | number | boolean | undefined): string {
  if (typeof value === 'boolean') return value ? 'Yes' : 'No'
  if (typeof value === 'number') return String(value)
  const text = value ?? ''
  if (!FORMULA_START.test(text) && !CHANGED_BY_EXCEL.test(text)) return text
  return text.length > LONGEST_FORMULA_TEXT ? `'${text}` : asExcelText(text)
}

/* A formula that gives only these words: Excel shows them as they are, runs nothing in them, and copies them back unchanged. */
const asExcelText = (text: string) => `="${text.replace(/"/g, '""')}"`

/* The words of a cell as they were before `cellForExcel` put a mark in front of a long one. */
export const withoutExcelMark = (text: string): string =>
  (text.startsWith("'") && text.length > LONGEST_FORMULA_TEXT && FORMULA_START.test(text.slice(1)) ? text.slice(1) : text)

function quoted(cell: string): string {
  return `"${cell.replace(/"/g, '""')}"`
}
