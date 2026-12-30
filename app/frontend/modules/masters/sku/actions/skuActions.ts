/*
 * What the SKU action window needs to know about each action (Ravi, 30 Dec: the old Master Database's actions on the new page).
 *
 * Errors: a file that cannot be read is refused in words by the spreadsheet reader; `problemOf` words any failure for the window,
 * including one made by the ERP's own page, which is not this page's kind of Error.
 */
import type { SkuActionId, SkuTable } from '../../../../../database/erpHost.ts'
import { csvText } from '../../shared/excel/excelFile.ts'
import { sheetsOfFile } from '../../shared/excel/spreadsheetFile.ts'

export const SKU_ACTION_TITLES: Record<SkuActionId, string> = {
  changeSku: 'Change SKU', asin: 'ASIN from Amazon', pictures: 'Refresh pictures', fromBom: 'Fill from BOM', consumption: 'Apply consumption',
  fabricPrinting: 'Fabric for printing', customSkus: 'Custom SKUs',
}

export const isSkuAction = (word: string): word is SkuActionId => word in SKU_ACTION_TITLES

/* the headings the ERP's rename reads */
export const RENAME_HEAD = ['Old SKU', 'New SKU']
export const sheetOfPair = (from: string, to: string): string[][] => [RENAME_HEAD, [from.trim(), to.trim()]]

export async function sheetOfFile(file: File): Promise<string[][]> {
  const [first] = await sheetsOfFile(new Uint8Array(await file.arrayBuffer()))
  return first ?? []
}

/* a long list is shown in part; searching and Download reach all of it */
export const ROWS_SHOWN = 200

export function rowsMatching(table: SkuTable, typed: string): string[][] {
  const wanted = typed.trim().toLowerCase()
  return wanted === '' ? table.rows : table.rows.filter((row) => row.some((cell) => cell.toLowerCase().includes(wanted)))
}

export const tableAsCsv = (table: SkuTable): string => csvText([table.head, ...table.rows])

export function problemOf(error: unknown): string {
  const words = (error as { message?: unknown } | null | undefined)?.message
  return typeof words === 'string' && words !== '' ? words : 'The ERP gave no reason. Press Reload and see whether it was saved.'
}
