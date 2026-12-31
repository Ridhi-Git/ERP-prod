/*
 * What each type of vendor is paid for and how its capacity is counted (Ravi, 24 Dec: "rates are
 * supposed to show from the vendor types", printers by number of tables, RFD vendors by fabric).
 * A new type of vendor is one new line in the table below.
 *
 * Errors: none. A type the ERP has and this list does not gets every box; with no type picked there are none yet.
 */
import type { MasterRow } from '../shared/masterShape.ts'

/* What the old ERP's printer rates are charged for. */
const PRINTING = ['Block print', 'Digital print', 'Screen print', 'Marble print']
export const PAID_WORK = [...PRINTING, 'Embroidery', 'Cutting', 'Stitching', 'Filling']

export type CapacityKind = 'tables' | 'fabric' | 'pieces'

/* Greige and RFD vendors are paid by the fabric they supply, on its purchase order, so they have no rate of work. */
const VENDOR_WORK: Record<string, { paidFor: string[]; capacity: CapacityKind }> = {
  Printer: { paidFor: PRINTING, capacity: 'tables' },
  /* Ravi, 25 Dec; a machine prints by the metre, not on tables */
  'Digital printer': { paidFor: ['Digital print'], capacity: 'fabric' },
  'Greige vendor': { paidFor: [], capacity: 'fabric' },
  'RFD vendor': { paidFor: [], capacity: 'fabric' },
  'Quilt filling vendor': { paidFor: ['Filling'], capacity: 'pieces' },
  Embroidery: { paidFor: ['Embroidery'], capacity: 'pieces' },
  Fabricator: { paidFor: ['Cutting', 'Stitching'], capacity: 'pieces' },
  'Cutting job-worker': { paidFor: ['Cutting'], capacity: 'pieces' },
  /* the ERP's runners print running fabric, tablecloths and napkins */
  'Runner job-worker': { paidFor: PRINTING, capacity: 'tables' },
}
export const VENDOR_TYPES = Object.keys(VENDOR_WORK)

const typeOf = (vendor: MasterRow) => String(vendor.values.type ?? '')
const workOf = (vendor: MasterRow) => VENDOR_WORK[typeOf(vendor)]
export const isTypePicked = (vendor: MasterRow): boolean => typeOf(vendor) !== ''
const isUnknownType = (vendor: MasterRow) => isTypePicked(vendor) && !workOf(vendor)

export const isPaidFor = (work: string) => (vendor: MasterRow): boolean => isUnknownType(vendor) || (workOf(vendor)?.paidFor.includes(work) ?? false)
export const isPaidByWork = (vendor: MasterRow): boolean => PAID_WORK.some((work) => isPaidFor(work)(vendor))
export const isCapacityIn = (kind: CapacityKind) => (vendor: MasterRow): boolean => isUnknownType(vendor) || workOf(vendor)?.capacity === kind
