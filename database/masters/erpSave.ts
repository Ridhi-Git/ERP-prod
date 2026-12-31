/*
 * A SKU as the ERP keeps it (pt_masterDB/<key>), and what a change on this page writes there (Ravi, 30 Dec: save only the boxes
 * that were changed). The old ERP's fields are filled as its own screen fills them, so its other screens keep working; the boxes it
 * never had are new optional fields of the same record (Ravi, 30 Dec). A save names single fields, so what this page does not read
 * (merged and renamed marks) stays as it is.
 *
 * Errors: nothing throws. What the ERP cannot hold is named in `notSaved`, and then nothing at all is to be written.
 */
import type { MasterRow } from '../../frontend/modules/masters/shared/masterShape.ts'
import type { Accessory, AccessoryLine } from '../../frontend/modules/masters/shared/accessories/skuAccessories.ts'
import { accessoriesOf } from '../../frontend/modules/masters/shared/accessories/skuAccessories.ts'
import { cleanedFor } from '../../frontend/modules/masters/shared/card/boxFormats.ts'
import { saidOf } from '../../frontend/modules/masters/shared/changes/rowChanges.ts'
import { DYEING_KEYS } from '../../frontend/modules/masters/shared/accessories/dyeing.ts'
import { LABEL_ANSWER } from '../../frontend/modules/masters/shared/accessories/labelBoxes.ts'
import { PACKING_KEYS, TAG_KEYS } from '../../frontend/modules/masters/shared/accessories/packingBoxes.ts'

export type ErpValue = string | number | boolean | null | string[] | AccessoryLine[]
export type ErpFields = Record<string, ErpValue>
export type ErpChanges = { changes: ErpFields; notSaved: string[] }

/* a database key can hold none of these, and a slash would point the save somewhere else */
const RECORD_KEY = /^[^.#$[\]/]+$/
export const isRecordKey = (key: string): boolean => RECORD_KEY.test(key)

/* `recipeHasRuffle`: the SKU's recipe says the ruffle metres, so the SKU may leave them blank, as on the old screen */
export type SkuFacts = { recipeHasRuffle?: boolean }

export function skuErpChanges(before: MasterRow, after: MasterRow, facts: SkuFacts = {}): ErpChanges {
  const key = after.erpKey ?? ''
  if (!isRecordKey(key)) return { changes: {}, notSaved: [`${words(after, 'sku')}: its ERP record is not known. Press Reload, then make the change again.`] }
  const notSaved = problemsOf(before, after, facts)
  if (notSaved.length > 0) return { changes: {}, notSaved }
  const changed = changedFields(skuFieldsOf(before), skuFieldsOf(after))
  return { changes: Object.fromEntries(Object.entries(changed).map(([field, value]) => [`pt_masterDB/${key}/${field}`, value])), notSaved }
}

/* A new SKU as the old screen stores one, the day it was added included (it starts the new-product shoot pieces). */
export function skuErpRecord(row: MasterRow, addedAt: string, facts: SkuFacts = {}): { record: ErpFields; notSaved: string[] } {
  const blank: MasterRow = { id: '', isActive: true, values: {} }
  const notSaved = problemsOf(blank, row, facts)
  const filled = Object.entries(skuFieldsOf(row)).filter(([field, value]) => value !== null || !isExtraBox(field))
  return { record: { pipingFabric: '', ...Object.fromEntries(filled), isCustom: false, addedAt }, notSaved }
}

export function changedFields(was: ErpFields, now: ErpFields): ErpFields {
  /* a field that is missing, emptied or blank says the same */
  const isSame = (field: string) => JSON.stringify(was[field] ?? '') === JSON.stringify(now[field] ?? '')
  const changed = Object.entries(now).filter(([field]) => !isSame(field))
  return Object.fromEntries(changed.some(([field]) => isPacking(field)) ? [...changed, ...Object.entries(now).filter(([field]) => isPacking(field))] : changed)
}

/* Packing is written whole: the page may be showing what an old screen wrote over a stored box, and writing only what
 * differs from the screen would bring the replaced polybag or box back (review, 30 Dec). */
const isPacking = (field: string): boolean => field === 'packType' || field === 'packMaterial' || PACKING_KEYS.includes(field)

function problemsOf(before: MasterRow, after: MasterRow, facts: SkuFacts): string[] {
  const all = [...figureProblems(before, after, { needsNone: isReadyMade(words(after, 'maker')), ...facts }), ...notHeldOf(before, after)]
  return all.map((what) => `${words(after, 'sku')}: ${what}`)
}

/* ==== A ROW IN THE ERP'S OWN FIELDS ==== */

const words = (row: MasterRow, key: string): string => String(row.values[key] ?? '').trim()
/* Only a whole figure is read, never the first number out of other words: "50 cm" is not 50 inches. */
const FIGURE = /^(\d+(\.\d*)?|\.\d+)$/
const figure = (value: string): number | null => (FIGURE.test(value.trim()) ? Number(value.trim()) : null)
const inches = (value: string): number | null => figure(value.trim().replace(/\s*(in|inch|inches|")$/i, ''))
const metres = (value: string): number | null => {
  const number = figure(value)
  return number === null ? null : Math.round(number * 100) / 100
}
/* a SKU made by somebody else is bought finished, so it is not cut here (the ERP's own rule) */
export const isReadyMade = (maker: string): boolean => maker !== '' && !/^ridhi\b/i.test(maker)
const lineOf = (row: MasterRow, kind: string): Accessory | undefined => accessoriesOf(row).find((line) => line.kind.toLowerCase() === kind.toLowerCase())

export function skuFieldsOf(row: MasterRow): ErpFields {
  return {
    sku: words(row, 'sku').toUpperCase(), brand: words(row, 'brand'), articleType: words(row, 'articleType'), subtype: words(row, 'subtype'),
    color: words(row, 'colour'), size: words(row, 'size'), packOf: words(row, 'packOf'), manufacturer: words(row, 'maker'),
    asin: asinOf(row, 'asin'), parentAsin: asinOf(row, 'parentAsin'), listingStatus: words(row, 'listingStatus'),
    inventoryValuationPrice: figure(words(row, 'valuationPrice')), printMode: PRINT_MODE_OF[words(row, 'printingType')] ?? '',
    embThreadNo: words(row, 'embThreadNo'), fabric: words(row, 'fabric'),
    cuttingRequired: !isReadyMade(words(row, 'maker')) && row.values.cuttingRequired === true,
    consumption: metres(words(row, 'consumption')),
    ...lineFields(row), ...looseClothFields(row), ...packingFields(row), ...pictureFields(row), ...extraFields(row),
    /* follows the manufacturer, so it is not a box anybody ticks here */
    readyProduct: isReadyMade(words(row, 'maker')) || null,
  }
}

/* the piping's cloth of a SKU without piping, which the ERP keeps all the same and an old Excel file may bring */
const looseClothFields = (row: MasterRow): ErpFields =>
  (!lineOf(row, 'Piping') && words(row, 'pipingFabric') !== '' ? { pipingFabric: words(row, 'pipingFabric') } : {})

/* The ERP's own "Printing" words. Inside the ERP the box says Cut Piece, as the old screen does; Cutting is the word kept on a PC. */
const PRINT_MODE_OF: Record<string, string> = { 'Cut Piece': 'cutpiece', Cutting: 'cutpiece', Running: 'running' }
const asinOf = (row: MasterRow, key: string): string => cleanedFor(words(row, key), 'asin').toUpperCase()

export const lineFields = (row: MasterRow): ErpFields =>
  ({ ...zipFields(lineOf(row, 'Zip')), ...fillerFields(lineOf(row, 'Filler')), ...ruffleFields(lineOf(row, 'Ruffle')), ...pipingFields(lineOf(row, 'Piping')) })

const zipFields = (line: Accessory | undefined): ErpFields =>
  ({ isZip: !!line, chainLength: line ? inches(line.size) : null, zipQty: line ? figure(line.use) || 1 : null })
const fillerFields = (line: Accessory | undefined): ErpFields =>
  ({ fillerFabricRequired: !!line, standardFillingQty: line ? figure(line.use) : null })
const ruffleFields = (line: Accessory | undefined): ErpFields =>
  ({ isRuffle: !!line, ruffleFabric: line ? line.type.trim() : '', ruffleMeters: line ? metres(line.use) : null })
/* the ERP keeps the piping's cloth also when there is no piping, so taking the piping off leaves the cloth alone */
const pipingFields = (line: Accessory | undefined): ErpFields =>
  ({ isPiping: !!line, pipingMeters: line ? metres(line.use) : null, ...(line && { pipingFabric: line.type.trim() }) })

/* ==== FIGURES THE ERP CANNOT TAKE ==== */

type Figure = { kind: string; part: 'size' | 'use'; what: string; read: (value: string) => number | null; unit?: string; isRequired: boolean }
const FIGURES: Figure[] = [
  { kind: 'Zip', part: 'size', what: 'zip size', read: inches, isRequired: true },
  /* a blank number of zips is one zip */
  { kind: 'Zip', part: 'use', what: 'zip quantity', read: figure, unit: 'pcs', isRequired: false },
  { kind: 'Filler', part: 'use', what: 'filling quantity', read: figure, isRequired: true },
  { kind: 'Ruffle', part: 'use', what: 'ruffle metres', read: metres, unit: 'm', isRequired: true },
  { kind: 'Piping', part: 'use', what: 'piping dori metres', read: metres, unit: 'm', isRequired: true },
]
function figureProblem({ part, what, read, unit, isRequired }: Figure, line: Accessory, isReady: boolean): string | undefined {
  const typed = line[part].trim()
  if (unit && part === 'use' && line.unit !== '' && line.unit !== unit) return `${what}: the ERP counts it in ${unit}, not ${line.unit}`
  if (typed !== '') return read(typed) === null ? `${what}: "${typed}" is not a number the ERP can hold` : undefined
  return isRequired && !isReady ? `${what}: fill it in, the ERP needs it` : undefined
}

/* A figure newly typed or cleared that the ERP cannot take. `needsNone`: a BOM, or a SKU bought ready made, may leave any blank. */
export function figureProblems(before: MasterRow, after: MasterRow, { needsNone = false, recipeHasRuffle = false }: SkuFacts & { needsNone?: boolean }): string[] {
  return FIGURES.flatMap((rule) => {
    const line = lineOf(after, rule.kind), was = lineOf(before, rule.kind)
    if (!line || (was && was[rule.part] === line[rule.part] && was.unit === line.unit)) return []
    return figureProblem(rule, line, needsNone || (recipeHasRuffle && rule.kind === 'Ruffle')) ?? []
  })
}

/* The ERP's old fields hold one packing, a polythene or a box, with one size; the box wins, and the polybag stays in the new fields. */
const hasBox = (row: MasterRow): boolean => words(row, 'box') === 'Yes'
const hasPolybag = (row: MasterRow): boolean => words(row, 'polybagType') !== '' || words(row, 'polybagSize') !== ''
export function packingFields(row: MasterRow): ErpFields {
  if (hasBox(row)) return { packType: 'Box', packMaterial: words(row, 'boxSize') }
  return { packType: hasPolybag(row) ? 'Polythene' : '', packMaterial: words(row, 'polybagSize') }
}

/* the ERP keeps web links only: the first is the picture its own screens show */
const linksOf = (row: MasterRow): string[] => (row.pictures ?? []).filter((picture) => picture.from === 'link').map((picture) => picture.src)
function pictureFields(row: MasterRow): ErpFields {
  const links = linksOf(row)
  return { imageUrl: links[0] ?? '', pictures: links.length > 1 ? links : null }
}

/* ==== THE NEW OPTIONAL FIELDS ==== */

/* The boxes the old ERP never had (Ravi, 30 Dec). */
const EXTRA_BOXES = [LABEL_ANSWER, 'label', 'others', ...TAG_KEYS, ...DYEING_KEYS, 'bucket', 'bucketSince', 'skuKind', 'baseCode',
  'printed', 'cutSize', 'readyProduct', 'exportDesign', 'printer', ...PACKING_KEYS]
/* besides those: each shop's Yes or No, and a No said for an accessory */
export const isExtraBox = (key: string): boolean => EXTRA_BOXES.includes(key) || key.startsWith('shop-') || /(There|-there)$/.test(key)

/* A box that says nothing has no field. */
export function extraFields(row: MasterRow): ErpFields {
  const boxes = Object.entries(row.values).filter(([key]) => isExtraBox(key))
    .map(([key, value]) => [key, saidOf(value).trim() === '' ? null : typeof value === 'string' ? value.trim() : value])
  return { ...Object.fromEntries(boxes), accessoryLines: storedLines(row) }
}

/* every line in full, as the old fields keep only part of a zip, filler, ruffle and piping */
function storedLines(row: MasterRow): AccessoryLine[] | null {
  const lines = accessoriesOf(row).map(({ kind, type, colour, size, use, unit }) => ({ kind, type, colour, size, use, unit }))
  return lines.length > 0 ? lines : null
}

/* ==== WHAT THE ERP HAS NO PLACE FOR ==== */

const OLD_BOXES = ['sku', 'brand', 'articleType', 'subtype', 'colour', 'size', 'packOf', 'maker', 'asin', 'parentAsin', 'listingStatus',
  'valuationPrice', 'printingType', 'embThreadNo', 'fabric', 'cuttingRequired', 'consumption', 'pipingFabric']

function notHeldOf(before: MasterRow, after: MasterRow): string[] {
  /* the page's own idea of a change: a box never answered and one answered No say the same */
  const changed = (key: string) => saidOf(before.values[key]).trim() !== saidOf(after.values[key]).trim()
  const uploaded = (row: MasterRow) => (row.pictures ?? []).filter((picture) => picture.from !== 'link').map((picture) => picture.id).join()
  return [
    ...Object.keys(after.values).filter((key) => !OLD_BOXES.includes(key) && !isExtraBox(key) && changed(key)).map((key) => `${key}: the ERP has no place for it`),
    ...(before.isActive === after.isActive ? [] : ['the ERP has no active or inactive SKUs. Delete the SKU instead.']),
    ...(uploaded(before) === uploaded(after) ? [] : ['pictures: the ERP keeps web links only']),
  ]
}
