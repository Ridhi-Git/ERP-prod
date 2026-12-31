/*
 * The printer belongs to the design, which is a brand and a colour (Ravi, 24 Dec). So a SKU that is added, copied
 * or given another colour takes the printer of its own design, never the one it had or was copied with.
 *
 * Errors: nothing throws. Where the design's SKUs name no printer, or more than one, Printer is left
 * blank rather than guessed. A printer typed by a person is never replaced.
 */
import type { MasterRow } from '../shared/masterShape.ts'
import { sameSpelling } from '../recipe/recipes.ts'

const NO_DESIGN = ''

/* Blank without a brand or a colour. The old ERP's allocation says RBP where the SKUs say Ridhi. */
export function designOf(brand: unknown, colour: unknown): string {
  const [brandName, colourName] = [sameSpelling(brand), sameSpelling(colour)]
  if (brandName === '' || colourName === '') return NO_DESIGN
  return `${brandName === 'rbp' ? 'ridhi' : brandName}|${colourName}`
}

const designOfSku = ({ values }: MasterRow): string => designOf(values.brand, values.colour)
const printerOf = ({ values }: MasterRow): string => String(values.printer ?? '').trim()

/* The rows about to be saved, each with its own design's printer. `rows` is the list as it is before the save. */
export function withDesignPrinters(put: MasterRow[], rows: MasterRow[]): MasterRow[] {
  const before = new Map(rows.map((row) => [row.id, row]))
  const needing = new Set(put.filter((row) => needsPrinter(before.get(row.id), row)))
  if (needing.size === 0) return put

  const saving = new Set(put.map((row) => row.id))
  const staying = rows.filter((row) => !saving.has(row.id))
  const settled = [...staying, ...put.filter((row) => !needing.has(row))]
  const printers = printersByDesign(settled)
  const designsLeft = new Set(settled.map(designOfSku))

  return put.map((row) => {
    if (!needing.has(row)) return row
    const was = before.get(row.id)
    const isWholeDesignRenamed = was !== undefined && !designsLeft.has(designOfSku(was)) && !designsLeft.has(designOfSku(row))
    return isWholeDesignRenamed ? row : { ...row, values: { ...row.values, printer: printers.get(designOfSku(row)) ?? '' } }
  })
}

/* a new SKU without a printer, or one that moved to another design while its printer was left as it was */
function needsPrinter(was: MasterRow | undefined, row: MasterRow): boolean {
  if (!was) return printerOf(row) === ''
  return designOfSku(was) !== designOfSku(row) && printerOf(was) === printerOf(row)
}

/* Only designs whose SKUs all name the same printer, or name none. */
function printersByDesign(rows: MasterRow[]): Map<string, string> {
  const named = new Map<string, Set<string>>()
  for (const row of rows) {
    const design = designOfSku(row)
    if (design === NO_DESIGN || printerOf(row) === '') continue
    named.set(design, (named.get(design) ?? new Set()).add(printerOf(row)))
  }
  return new Map([...named].filter(([, printers]) => printers.size === 1).map(([design, printers]) => [design, [...printers][0]]))
}
