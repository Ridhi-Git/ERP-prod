/*
 * The Vendors list's description: its boxes, columns and filters, with the rates and capacity worked out for a row.
 */
import { PaintBrushIcon, BuildingStorefrontIcon, MapPinIcon } from '@heroicons/react/24/outline'
import { sameSpelling } from '../recipe/recipes.ts'
import { keyPart } from '../shared/keyPart.ts'
import { isCapacityIn, isPaidByWork, isPaidFor, isTypePicked, PAID_WORK, VENDOR_TYPES } from './vendorTypes.ts'
import type { CapacityKind } from './vendorTypes.ts'
import type { MasterField, Master, MasterRow } from '../shared/masterShape.ts'
import { text, number, yesNoStartingOn, choice, required, wide, own, inFormat, aboveZero, isYes, isBlank, tick, formOnly } from '../shared/masterShape.ts'

/* ==== VENDORS ==== */

const GST_REGISTRATIONS = ['Regular', 'Composition', 'Unregistered or consumer']

/* One vendor may do several kinds of work, each at its own rate. */
const RATES = PAID_WORK.map((work) => ({ work, key: `rate-${keyPart(work)}` }))
const RATE_FIELDS: MasterField[] = RATES.map(({ work, key }) => ({ ...formOnly(aboveZero(number(key, `${work} rate (₹)`))), isFor: isPaidFor(work) }))

/* Capacity is counted by the vendor's type (Ravi, 24 Dec). The ERP kept pieces a month for its printers: a printer that has them still shows them. */
const CAPACITIES: { key: string; kind: CapacityKind; label: string; inWords: string; mustBeWhole?: boolean }[] = [
  { key: 'tables', kind: 'tables', label: 'Number of tables', inWords: 'tables', mustBeWhole: true },
  { key: 'fabricCapacity', kind: 'fabric', label: 'Fabric capacity (metres a month)', inWords: 'm a month' },
  { key: 'capacity', kind: 'pieces', label: 'Pieces a month', inWords: 'pieces a month', mustBeWhole: true },
]
const CAPACITY_FIELDS: MasterField[] = CAPACITIES.map(({ key, kind, label, mustBeWhole }) =>
  ({ ...formOnly(aboveZero(number(key, label))), isFor: isCapacityIn(kind), mustBeWhole }))
/* Tables or metres left behind by another type are not this vendor's capacity. The figure stays in the row, and in the form to be cleared. */
const isAboutType = (kind: CapacityKind, row: MasterRow): boolean => kind === 'pieces' || !isTypePicked(row) || isCapacityIn(kind)(row)
const capacityOf = (row: MasterRow): string =>
  CAPACITIES.filter(({ key, kind }) => !isBlank(key)(row) && isAboutType(kind, row)).map(({ key, inWords }) => capacityInWords(Number(row.values[key]), inWords)).join(', ')
const capacityInWords = (figure: number, inWords: string) => `${figure.toLocaleString('en-IN')} ${figure === 1 ? inWords.replace(/^(table|piece)s/, '$1') : inWords}`

/* Every rate for the work a vendor's type does, in one cell, e.g. "Cutting ₹3, Stitching ₹5": those of the ERP first, then those typed here.
 * A rate typed here stands in place of the ERP's for the same work, so one work never shows two rates. Work of the ERP that this page
 * does not know still shows. */
export const ratesOf = (row: MasterRow): string => {
  const isDone = (work: string) => !isTypePicked(row) || isPaidFor(work)(row)
  const typedHere = RATES.filter(({ work, key }) => isDone(work) && !isBlank(key)(row))
  const leftOut = PAID_WORK.filter((work) => !isDone(work) || typedHere.some((typed) => typed.work === work))
  const fromErp = String(row.values.rateList ?? '').split(', ').filter((rate) => rate !== '' && !leftOut.some((work) => rate.startsWith(`${work} ₹`)))
  return[...fromErp, ...typedHere.map(({ work, key }) => `${work} ₹${row.values[key]}`)].join(', ')
}

/* One line per vendor (Ravi, 24 Dec: "make this page specific for vendor"). The old separate lists for printer
 * contacts and printer rates are columns here. */
const forPrinters = (field: MasterField): MasterField => ({ ...field, isFor: isYes('usedAsPrinter') })
export const VENDORS: Master = {
  id: 'vendors',
  name: 'Vendors',
  about: 'Every printer, fabric vendor and job-worker, with contacts, rates and tax details.',
  icon: BuildingStorefrontIcon,
  addLabel: 'New vendor',
  searchHint: 'Search vendor, work, city, GSTIN…',
  hasExcel: true,
  takesExcel: true,
  /* a firm that does two kinds of work has a line for each, as in the ERP's separate books */
  rowKeyOf: ({ values }) => sameSpelling(values.name) && `${sameSpelling(values.name)}|${sameSpelling(values.type)}`,
  rowNameOf: ({ values }) => (values.name && values.type ? `${values.name} (${values.type})` : String(values.name ?? '')),
  fields: [
    own(wide(text('name', 'Vendor'))), { ...wide(required(choice('type', 'Vendor type', VENDOR_TYPES))), isPartOfKey: true }, text('work', 'Work'),
    /* 11 Dec meeting: every vendor can run production as a printer, so the switch starts on */
    yesNoStartingOn('usedAsPrinter', 'Use as printer'), ...CAPACITY_FIELDS,
    /* what the ERP holds is shown where there is some; a new rate is typed in its own box */
    { ...own(formOnly(text('rateList', 'Rates in the ERP, lowest to highest'))), isFor: () => false }, ...RATE_FIELDS,
    own(text('contact', 'Contact person')), own(inFormat('phone', wide(text('phone', 'Phone')))), own(inFormat('email', wide(text('email', 'Email')))), own(formOnly(text('address', 'Address'))),
    text('city', 'City'), text('state', 'State'), inFormat('pincode', formOnly(text('pincode', 'Pincode'))),
    forPrinters(inFormat('email', wide(text('alertEmail', 'Email for alerts')))), forPrinters(inFormat('phone', wide(text('alertPhone', 'Phone for alerts')))),
    own(inFormat('gstin', wide(text('gstin', 'GSTIN')))), own(inFormat('pan', wide(text('pan', 'PAN')))), choice('registration', 'GST registration', GST_REGISTRATIONS), wide(text('tds', 'TDS')), formOnly(text('note', 'Note')),
  ],
  workedColumns: [
    { key: 'capacityInWords', label: 'Capacity', value: capacityOf, isWide: true },
    { key: 'rates', label: 'Rates', value: ratesOf, isWide: true, isGapFor: isPaidByWork },
  ],
  /* under a heading for each kind of work (Ravi, 28 Dec) */
  rowGroups: { key: 'type', order: VENDOR_TYPES },
  usualColumns: [
    { name: 'Work and rates', tone: 'production', keys: ['type', 'work', 'usedAsPrinter', 'capacityInWords', 'rates'] },
    { name: 'Contact', tone: 'corporate', keys: ['contact', 'phone', 'email', 'city', 'state'] },
    { name: 'Alerts', tone: 'shipping', keys: ['alertEmail', 'alertPhone'], isFor: isYes('usedAsPrinter') },
    { name: 'Tax', tone: 'masters', keys: ['gstin', 'pan', 'registration', 'tds'] },
  ],
  formSections: [
    { name: 'Vendor and work', keys: ['name', 'type', 'work', ...CAPACITIES.map(({ key }) => key), 'usedAsPrinter'] },
    { name: 'Rates', keys: ['rateList', ...RATES.map(({ key }) => key)] },
    { name: 'Contact', keys: ['contact', 'phone', 'email', 'address', 'city', 'state', 'pincode', 'note'] },
    { name: 'Printer alerts', keys: ['alertEmail', 'alertPhone'] },
    { name: 'Tax', keys: ['gstin', 'pan', 'registration', 'tds'] },
  ],
  filterFields: [
    { key: 'type', icon: BuildingStorefrontIcon, tone: 'corporate' },
    { key: 'work', icon: PaintBrushIcon, tone: 'production' },
    { key: 'city', icon: MapPinIcon, tone: 'store' },
  ],
  filterTicks: [
    { name: 'Printers', ticks: [tick('printer', 'Used as printer', isYes('usedAsPrinter'))] },
    { name: 'To check', ticks: [tick('noPhone', 'No phone', isBlank('phone')), tick('noGstin', 'No GSTIN', isBlank('gstin'))] },
  ],
}

/* The public copy holds only name, type and state of each vendor, so it opens without the columns that would all stand blank (Ravi, 28 Dec). */
export const vendorsInSharedCopy = (master: Master): Master =>
  ({ ...master, about: 'Every printer, fabric vendor and job-worker, by the kind of work.', usualColumns: [{ name: 'Place', tone: 'corporate', keys: ['state'] }] })
