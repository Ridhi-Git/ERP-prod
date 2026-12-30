/*
 * The ERP's records as rows of this page (Ravi, 30 Dec: read through the ERP when the page runs inside it). Each record is turned
 * into the words the live read already understands (liveData.ts), and the new fields of 30 Dec are laid over that.
 *
 * Errors: nothing throws. A record that is not one (a number, a list of spare names) is left out.
 */
import type { MasterRow } from '../../frontend/modules/masters/shared/masterShape.ts'
import type { Accessory, AccessoryLine } from '../../frontend/modules/masters/shared/accessories/skuAccessories.ts'
import { newAccessory } from '../../frontend/modules/masters/shared/accessories/skuAccessories.ts'
import { pictureLinkProblem } from '../../frontend/modules/masters/sku/pictures/pictures.ts'
import { COMPANY_PROFILE_ID } from './ownLists.ts'
import { greigeRfdRowsOf, recipeRowOf, skuRowOf } from './liveData.ts'
import { packingBoxesFrom, PACKING_KEYS } from '../../frontend/modules/masters/shared/accessories/packingBoxes.ts'
import { vendorRowOf } from './vendorCopy.ts'
import type { VendorRecord } from './vendorCopy.ts'
import { isExtraBox, isReadyMade, packingFields } from './erpSave.ts'
import type { ErpRecord } from '../erpHost.ts'

const text = (value: unknown): string => (value === null || value === undefined ? '' : String(value).trim())
const figureOrBlank = (value: unknown): number | string => (text(value) !== '' && Number.isFinite(Number(value)) ? Number(value) : '')
export const isRecord = (value: unknown): value is ErpRecord => typeof value === 'object' && value !== null && !Array.isArray(value)
const rowId = (key: string): string => `db-${key}`

/* The records of one register, by key. Names starting with _ are the register's own notes, not records. */
export const recordsIn = (node: unknown): [string, ErpRecord][] =>
  /* a register kept as an array, as some old word lists are, is keyed by place */
  Object.entries(typeof node === 'object' && node !== null ? node : {}).filter((entry): entry is [string, ErpRecord] => !entry[0].startsWith('_') && isRecord(entry[1]))

/* ==== SKU AND BOM ==== */

/* Some records keep yes and no as words: the old screen reads them the same as true and false. */
const YES_NO_FIELDS = ['cuttingRequired', 'isZip', 'isRuffle', 'isPiping', 'fillerFabricRequired']
function withTrueFalse(record: ErpRecord): ErpRecord {
  const said = YES_NO_FIELDS.filter((field) => typeof record[field] === 'string')
  return { ...record, ...Object.fromEntries(said.map((field) => [field, /^(yes|y|true|1)$/i.test(text(record[field]))])) }
}
/* an embroidery article is not cut (Ravi, 13 Nov; the old screen reads it so) */
const isEmbroidery = (record: ErpRecord): boolean => /embroid/i.test(`${text(record.articleType)} ${text(record.subtype)}`)

export function skuRowFromRecord(key: string, stored: ErpRecord): MasterRow {
  const record = withTrueFalse(stored)
  const row = skuRowOf({
    ...legacyColumns(record), id: key, legacy_key: key, sku: record.sku, brand: record.brand, color: record.color, manufacturer: record.manufacturer,
    asin: record.asin, filler_fabric_required: record.fillerFabricRequired, print_mode: record.printMode, image_url: record.imageUrl,
    cutting_required: record.cuttingRequired, is_zip: record.isZip, is_ruffle: record.isRuffle, is_piping: record.isPiping,
  })
  const values = { ...row.values, parentAsin: text(record.parentAsin), listingStatus: text(record.listingStatus),
    valuationPrice: figureOrBlank(record.inventoryValuationPrice), embThreadNo: text(record.embThreadNo), ...extraValues(record),
    /* the ERP screens say Cut Piece */
    ...(row.values.printingType === 'Cutting' && { printingType: 'Cut Piece' }),
    ...(isEmbroidery(record) && { cuttingRequired: false }),
    ...(record.isPiping !== true && text(record.pipingFabric) !== '' && { pipingFabric: text(record.pipingFabric) }),
    readyProduct: isReadyMade(text(record.manufacturer)) }
  return { ...row, id: rowId(key), erpKey: key, values: withOldPackingFirst(values, record), accessories: mergedLines(row.accessories ?? [], record), pictures: picturesOf(record, row) }
}

/* the fields a SKU and a BOM name alike */
const legacyColumns = (record: ErpRecord): ErpRecord => ({
  article_type: record.articleType, subtype: record.subtype, size: record.size, fabric: record.fabric, consumption: record.consumption,
  pack_of: record.packOf, zip_qty: record.zipQty, chain_length: record.chainLength, ruffle_fabric: record.ruffleFabric,
  ruffle_meters: record.ruffleMeters, piping_fabric: record.pipingFabric, piping_meters: record.pipingMeters,
  filling_qty: record.standardFillingQty, pack_type: record.packType, pack_material: record.packMaterial,
})

/* a BOM keeps yes and no as words, and says nothing where nobody has answered */
const isSaidYes = (value: unknown): boolean => text(value).toLowerCase() === 'yes'
const answer = (value: unknown): boolean | undefined => (text(value) === '' ? undefined : isSaidYes(value))

export function recipeRowFromRecord(key: string, record: ErpRecord): MasterRow {
  const row = recipeRowOf({
    ...legacyColumns(record), id: key, cutting_required: answer(record.cuttingRequired), is_zip: isSaidYes(record.isZip),
    is_ruffle: isSaidYes(record.isRuffle), is_piping: isSaidYes(record.isPiping), filler: record.fillerFabricRequired,
  })
  return { ...row, id: rowId(key), erpKey: key, values: withOldPackingFirst({ ...row.values, ...extraValues(record) }, record), accessories: mergedLines(row.accessories ?? [], record) }
}

/* The ERP's other screens change only the old packing fields. Where those say something else than this page's boxes, they are
 * the newer word and win, or the page would show, and later write back, a packing that was replaced (review, 30 Dec). */
function withOldPackingFirst(values: MasterRow['values'], record: ErpRecord): MasterRow['values'] {
  if (!PACKING_KEYS.some((key) => key in record)) return values
  const boxes = packingFields({ id: '', isActive: true, values })
  const packType = text(record.packType), packMaterial = text(record.packMaterial)
  if (boxes.packType === packType && boxes.packMaterial === packMaterial) return values
  const old = packingBoxesFrom({ packType, packMaterial })
  /* a polybag inside the box is not something the old fields can deny */
  if (packType === 'Box') return { ...values, box: old.box, boxSize: old.boxSize }
  const polybagType = packType === 'Polythene' && text(values.polybagType) !== '' ? text(values.polybagType) : old.polybagType
  return { ...values, polybagType, polybagSize: old.polybagSize, box: values.box === 'Yes' ? 'No' : values.box ?? '', boxSize: '' }
}

const extraValues = (record: ErpRecord): MasterRow['values'] =>
  Object.fromEntries(Object.entries(record).filter((entry): entry is [string, string | number | boolean] => isExtraBox(entry[0]) && ['string', 'number', 'boolean'].includes(typeof entry[1])))

/* The old fields say whether there is a zip, filler, ruffle or piping and how much, as the ERP's other screens write them;
 * the full lines saved by this page add what those cannot hold (a colour, a unit, a second line, a lace). */
const OLD_KINDS = ['Zip', 'Filler', 'Ruffle', 'Piping']

function mergedLines(fromOld: Accessory[], record: ErpRecord): Accessory[] {
  const stored = Object.values(record.accessoryLines ?? {}).filter(isRecord).map(lineFrom)
  const firstOf = (kind: string) => stored.find((line) => line.kind === kind)
  const old = fromOld.map((line) => {
    const full = firstOf(line.kind)
    return full ? { ...line, type: line.type || full.type, colour: full.colour, unit: line.unit || full.unit } : line
  })
  const more = stored.filter((line) => (OLD_KINDS.includes(line.kind) ? line !== firstOf(line.kind) && fromOld.some((one) => one.kind === line.kind) : true))
  return [...old, ...more.map((line, i) => newAccessory(`erp-${i}`, line))]
}

const lineFrom = (line: ErpRecord): AccessoryLine =>
  ({ kind: text(line.kind), type: text(line.type), colour: text(line.colour), size: text(line.size), use: text(line.use), unit: text(line.unit) })

function picturesOf(record: ErpRecord, row: MasterRow): MasterRow['pictures'] {
  const links = Object.values(record.pictures ?? {}).map(text).filter((link) => link !== '' && pictureLinkProblem(link) === undefined)
  /* the main picture is what the old screen shows: a link changed there wins over the list saved here */
  if (links.length === 0 || links[0] !== text(record.imageUrl)) return row.pictures
  return links.map((src, i) => ({ id: `${row.id}-${i}`, src, from: 'link' }))
}

/* ==== FABRICS, VENDORS AND THE COMPANY ==== */

export function fabricRowFromRecord(key: string, record: ErpRecord): MasterRow {
  const [row] = greigeRfdRowsOf([{ id: key, kind: 'greige', name: record.greige }])
  const figures = { greigeWidth: figureOrBlank(record.gw), rfdWidth: figureOrBlank(record.rw), gsm: figureOrBlank(record.gsm), greigeRate: figureOrBlank(record.gr), rfdRate: figureOrBlank(record.rr) }
  const values = { ...row.values, rfd: text(record.rfd), greige: text(record.greige), count: text(record.count), construction: text(record.constr), hsn: text(record.hsn), ...figures,
    appFabric: Object.values(record.fabrics ?? {}).map(text).filter(Boolean).join(', ') }
  return { id: rowId(key), erpKey: key, isActive: true, values }
}

export function vendorRowFromRecord(key: string, record: ErpRecord): MasterRow {
  const vendor = Object.fromEntries(Object.entries(record).map(([field, value]) => [field, text(value)])) as unknown as VendorRecord
  const { values } = vendorRowOf({ ...vendor, category: text(record.type), piecesPerMonth: undefined, rates: [] })
  /* the vendor book holds nothing on printing, capacity or rates */
  const held = Object.fromEntries(Object.entries(values).filter(([box]) => !['usedAsPrinter', 'capacity', 'rateList', 'email'].includes(box)))
  return { id: rowId(key), erpKey: key, isActive: true, values: held }
}

export const companyRowFromSettings = (settings: unknown): MasterRow => {
  const said = isRecord(settings) ? settings : {}
  return { id: COMPANY_PROFILE_ID, isActive: true, values: { name: text(said.company), address: text(said.address), gstin: text(said.gstin), phone: text(said.phone), email: text(said.email), terms: text(said.terms) } }
}
