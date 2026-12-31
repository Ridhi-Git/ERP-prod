/*
 * Which printer each design is given to, from the ERP's Printer Allocation page (Ravi, 24 Dec: the
 * SKU master's Printer "can be looked from the page where we set the printer with design").
 * Supabase does not hand that list to a page without a sign-in, and that lock stays; so, like the
 * vendors, it is a private copy on this PC, never shared and never part of a build.
 *
 * To make a newer copy, ask Claude to "copy the printer allocation again": it reads
 * production.print_blocks (reading only) into private-data/printers.json, shaped as PrinterCopy
 * below. Then press Reload on the SKU master.
 *
 * Errors: without the copy the SKUs still open, with Printer blank and a console line saying why.
 * An entry without a brand, colour or printer says nothing about any SKU, so it is left out.
 */
import { designOf } from '../../frontend/modules/masters/sku/designPrinter.ts'
import type { FetchLike } from './liveData.ts'
import type { MasterRow } from '../../frontend/modules/masters/shared/masterShape.ts'

const PRINTER_COPY_ADDRESS = '/private-data/printers.json'

type Allocation = { brand: string; colour: string; printer: string }
type PrinterCopy = { copiedAt: string; allocations: Allocation[] }

export async function printerFinder(fetchFn: FetchLike): Promise<(sku: MasterRow) => string> {
  const allocations = await readAllocations(fetchFn)
  const printers = new Map(allocations.map(({ brand, colour, printer }) => [designOf(brand, colour), printer]))
  return ({ values }) => printers.get(designOf(values.brand, values.colour)) ?? ''
}

const isComplete = (entry: Partial<Allocation> | null): boolean => designOf(entry?.brand, entry?.colour) !== '' && Boolean(entry?.printer)

async function readAllocations(fetchFn: FetchLike): Promise<Allocation[]> {
  try {
    const response = await fetchFn(PRINTER_COPY_ADDRESS, { headers: {} })
    const copy = (await response.json()) as PrinterCopy
    if (response.ok && Array.isArray(copy.allocations)) return copy.allocations.filter(isComplete)
    console.warn('SKU master: the copy of the printer allocation is not on this PC, so Printer stays blank.')
  } catch (error) {
    console.warn('SKU master: the copy of the printer allocation could not be opened, so Printer stays blank.', error)
  }
  return []
}
