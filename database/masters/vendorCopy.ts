/*
 * The vendors of the live ERP, read from a private copy on this PC (Ravi, 24 Dec:
 * "fill it from the live data"). Supabase does not hand vendor phones, GSTINs and
 * PANs to a page without a sign-in, and that lock stays; so the copy is a file in
 * private-data/, which is never shared and never part of a build.
 *
 * To make a newer copy, ask Claude to "copy the live vendor list again": it reads core.vendors (reading only) into
 * private-data/vendors.json, shaped as VendorCopy below. Then press Reload on the Vendors page, which until
 * then shows the rows kept in the browser.
 *
 * Errors: a copy that is missing, empty or cannot be read is reported to the screen in
 * plain words; a type the ERP uses that this page does not know is shown as it is.
 */
import type { MasterRow } from '../../frontend/modules/masters/shared/masterShape.ts'
import type { FetchLike } from './liveData.ts'

const VENDOR_COPY_ADDRESS = '/private-data/vendors.json'

export type VendorRate = { work: string; from: number; to: number }
export type VendorRecord = {
  id: number
  name: string
  category: string
  work?: string
  contact?: string
  phone?: string
  email?: string
  address?: string
  city?: string
  state?: string
  pincode?: string
  gstin?: string
  pan?: string
  reg?: string
  tds?: string
  note?: string
  piecesPerMonth?: number
  rates?: VendorRate[]
}
type VendorCopy = { copiedAt: string; vendors: VendorRecord[] }

export async function readVendorCopy(fetchFn: FetchLike): Promise<{ rows: MasterRow[]; copiedAt: string }> {
  const copy = await openCopy(fetchFn)
  if (copy.vendors.length === 0) throw new Error('The copy of the live vendor list has no vendors in it, so nothing was replaced.')
  return { rows: copy.vendors.map(vendorRowOf), copiedAt: copy.copiedAt }
}

/* without the file the preview answers with the app's own page, which is not a vendor list */
async function openCopy(fetchFn: FetchLike): Promise<VendorCopy> {
  try {
    const response = await fetchFn(VENDOR_COPY_ADDRESS, { headers: {} })
    const copy = (await response.json()) as VendorCopy
    if (response.ok && Array.isArray(copy.vendors)) return copy
  } catch (error) {
    console.warn('Vendors: the private copy could not be opened.', error)
  }
  throw new Error('The copy of the live vendor list is not on this PC, or cannot be read.')
}

/* The ERP keeps vendors in separate books, each with its own word for the type. */
const TYPE_OF: Record<string, string> = {
  greige: 'Greige vendor', Supplier: 'Greige vendor',
  rfd: 'RFD vendor', 'RFD Processor': 'RFD vendor',
  quilt: 'Quilt filling vendor', Filling: 'Quilt filling vendor',
  run: 'Runner job-worker', cut: 'Cutting job-worker',
}
const REGISTRATION_OF: Record<string, string> = { 'Unregistered/Consumer': 'Unregistered or consumer' }

export function vendorRowOf(vendor: VendorRecord): MasterRow {
  const { name, work = '', contact = '', phone = '', email = '', address = '', city = '', state = '', pincode = '', gstin = '', pan = '', reg = '', tds = '', note = '' } = vendor
  return {
    id: `db-${vendor.id}`,
    isActive: true,
    values: {
      name, type: TYPE_OF[vendor.category] ?? vendor.category, work, contact, phone, email, address, city, state, pincode, gstin, pan, tds, note,
      registration: REGISTRATION_OF[reg] ?? reg,
      /* the ERP only says it of printers; for the others nothing is claimed */
      usedAsPrinter: vendor.category === 'Printer',
      capacity: vendor.piecesPerMonth ?? '',
      rateList: (vendor.rates ?? []).map(rateInWords).join(', '),
    },
  }
}

/* one kind of work has many rates, by article and size: the lowest and the highest */
const rateInWords = ({ work, from, to }: VendorRate): string => `${work} ₹${from === to ? from : `${from}–${to}`}`
