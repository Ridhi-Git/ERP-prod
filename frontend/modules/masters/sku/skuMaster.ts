/*
 * The SKU master's description: its boxes, columns, filters and menus. The names and fields come from the
 * old ERP's Master Database screen.
 */
import { TagIcon, RectangleStackIcon, UserIcon, ArrowUpTrayIcon, DocumentArrowDownIcon, ArrowsRightLeftIcon, MagnifyingGlassCircleIcon, PhotoIcon, Squares2X2Icon, PaintBrushIcon, PrinterIcon, RectangleGroupIcon, TableCellsIcon, SwatchIcon, Bars3BottomLeftIcon, ArrowsPointingOutIcon, GlobeAltIcon, ArchiveBoxIcon, CubeIcon, BeakerIcon, CalculatorIcon } from '@heroicons/react/24/outline'
import { CUSTOM_KEY, isShopKey, platformsListedOn, SHOP_ANSWERS, SHOPS, SKU_BRANDS } from './shops/shops.ts'
import type { Shop } from './shops/shops.ts'
import { needsCutting } from '../recipe/recipes.ts'
import { addMonths, dayInWords, indiaToday } from '../shared/masterRules.ts'
import { accessoriesOf, hasAccessory, isMissingDetails } from '../shared/accessories/skuAccessories.ts'
import { extraFabricColourOf, extraFabricOf, extraFabricUseOf, fillerOf, TRIM_FABRICS } from '../shared/accessories/skuColumns.ts'
import { DYEING_FIELDS, FABRIC_1_DYEING, PIPING_DYEING, RUFFLE_DYEING } from '../shared/accessories/dyeing.ts'
import { LABEL_ANSWER } from '../shared/accessories/labelBoxes.ts'
import { PACKING_FIELDS, PACKING_KEYS, TAG_FIELDS, TAG_KEYS } from '../shared/accessories/packingBoxes.ts'
import type { MasterField, MasterTick, Master, MasterRow } from '../shared/masterShape.ts'
import { text, number, yesNo, choice, date, required, own, inFormat, offSheet, isYes, isBlank, tick, formOnly, neverAGap } from '../shared/masterShape.ts'

/* ==== SKU MASTER ==== */

/* The five buckets agreed in the 11 Dec meeting; a product moves New launch → Opportunistic → Topseller,
 * and buckets are reviewed every 3 months. */
export const SKU_BUCKETS = ['Bestsellers', 'Topseller', 'New launch', 'Season-wise', 'Opportunistic']
/* what the printer is given: cut pieces, or cloth from the roll (the old ERP's "Printing" box: Cut Piece or Running) */
export const PRINTING_TYPES = ['Cutting', 'Running']

/* what a SKU is: an ordinary product, a fabric, or made for one custom order */
export const SKU_KINDS = ['Product', 'Fabric', 'Custom order']

/* not `own`: one answer is often given for many SKUs at once */
const shopFields = (shops: Shop[]): MasterField[] => shops.map(({ key, label }) => ({ key, label, kind: 'choice', choices: SHOP_ANSWERS, isFormOnly: true }))

/* Our brand label (Ravi, 28 Dec): whether the SKU has one, and whose name is on it. */
const LABEL_FIELDS: MasterField[] = [
  neverAGap(choice(LABEL_ANSWER, 'Label', ['Yes', 'No'])),
  { ...choice('label', 'Label brand', SKU_BRANDS), isGapFor: (row) => row.values[LABEL_ANSWER] !== 'No' },
  /* any other accessory, in a person's own words */
  neverAGap({ ...text('others', 'Others'), wordsFrom: ['others'] }),
]

export const LISTING_STATUSES = ['Listed', 'Need Listing', 'Discontinue', 'Use In Mix']

const ERP_SCREEN_FIELDS: MasterField[] = [
  inFormat('asin', text('parentAsin', 'Parent ASIN')), choice('listingStatus', 'Listing status', LISTING_STATUSES),
  number('valuationPrice', 'Valuation price (₹)'), text('embThreadNo', 'Embroidery thread number'),
].map((field) => neverAGap(offSheet(formOnly(field))))

/* What belongs to one colour of one product alone: its listings, its sales bucket, its design and the printer of that design. A copy of a SKU leaves these behind. */
const OWN_KEYS = ['printer', 'asin', 'parentAsin', 'bucket', 'bucketSince', 'printed', 'exportDesign']
/* a deleted shop's answers too, though no box shows them */
export const isOwnToSku = (key: string): boolean => OWN_KEYS.includes(key) || isShopKey(key)

/* The Platform tick list; NOT_LISTED is its choice for a SKU no platform has yet. A SKU listed on two platforms is found under both. */
export const NOT_LISTED = 'none'
const platformTicks = (shops: Shop[]): MasterTick[] => [
  /* an ASIN alone lists a SKU on Amazon, so it is there without a shop too */
  ...[...new Set(['Amazon', ...shops.map((shop) => shop.platform)])].map((platform) => tick(platform, platform, (row) => platformsListedOn(row, shops).includes(platform))),
  tick(NOT_LISTED, 'Not listed yet', (row) => platformsListedOn(row, shops).length === 0),
]

/* Buckets are reviewed every 3 months (11 Dec meeting): a SKU is due once its bucket is that old. */
export const BUCKET_REVIEW_MONTHS = 3

export function isBucketReviewDue(row: MasterRow, today: string): boolean {
  if (isBlank('bucket')(row)) return false
  const since = String(row.values.bucketSince ?? '')
  if (!ISO_DATE.test(since)) return false
  return addMonths(since, BUCKET_REVIEW_MONTHS) <= today
}

/* A new bucket starts its three months today, unless the date was given with it; clearing the old date gives none, and without
 * a date the SKU would never come up for review. Returns the row it was handed when nothing has to change. */
export function withBucketDate(before: MasterRow | undefined, after: MasterRow, today: string): MasterRow {
  const said = (row: MasterRow | undefined, key: string) => String(row?.values[key] ?? '')
  const isNewBucket = said(before, 'bucket') !== said(after, 'bucket')
  const isDateGiven = said(after, 'bucketSince') !== '' && said(before, 'bucketSince') !== said(after, 'bucketSince')
  if (!isNewBucket || isDateGiven) return after
  return { ...after, values: { ...after.values, bucketSince: said(after, 'bucket') === '' ? '' : today } }
}

/* "Since 26 Dec 2026"; a date nobody can read stands as it was typed */
export function bucketSinceText(row: MasterRow): string | undefined {
  const since = String(row.values.bucketSince ?? '').trim()
  return since === '' ? undefined : `Since ${ISO_DATE.test(since) ? dayInWords(since) : since}`
}
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

/* Printed, Export design and Ready product read as one Type column in the table (Ravi, 21 and 24 Dec), e.g. "Printed, Ready". */
export function skuTypeOf(row: MasterRow): string {
  const { printed, exportDesign, readyProduct } = row.values
  return [printed === true && 'Printed', exportDesign === true && 'Export', readyProduct === true && 'Ready'].filter(Boolean).join(', ')
}

/* A SKU made for one customer's order: Custom says Yes (Ravi, 25 Dec). Until somebody answers there, its code (TC-CUST-260820-09) or its SKU kind tells. */
export function isCustomSku(row: MasterRow): boolean {
  const answer = row.values[CUSTOM_KEY]
  return answer ? answer === 'Yes' : hasCustomCode(row) || row.values.skuKind === 'Custom order'
}
/* A SKU whose Custom says No keeps that answer to itself, so its copy must not take the kind alone and turn custom. */
export const kindInCopy = (row: MasterRow) => (row.values.skuKind === 'Custom order' && !isCustomSku(row) ? '' : row.values.skuKind ?? '')
export const hasCustomCode = (row: MasterRow): boolean => /-CUST-/i.test(String(row.values.sku ?? ''))
/* Ravi, 24 Dec: found under Brand and under Filters, in place of the tab that stood above the table.
 * Under Filters it works together with a brand, e.g. CPC's custom SKUs only. Without that tick no brand holds them (Ravi, 25 Dec). */
const CUSTOM_SKUS = tick('custom', 'Custom SKUs', isCustomSku)

/* The old Master Database screen, rebuilt (Ravi, 21 Dec: "add this in the masters also but better"):
 * its figures as ticks in one Filters panel (21 Dec), and its 13 buttons grouped into two menus. */
const WITHOUT_SHOPS: Master = {
  id: 'sku',
  name: 'SKU master',
  about: 'Every SKU with its article, size, colour, pack, cloth and listings.',
  icon: TagIcon,
  addLabel: 'New SKU',
  searchHint: 'Search SKU, colour, fabric, ASIN…',
  hasExcel: true,
  hasPictures: true,
  hasAccessories: true,
  hasSkuCodes: true,
  /* Ravi's list of columns in its order (24 Dec; label, polybag, box and tags 26 Dec; process type beside each cloth's name 28 Dec); the SKU itself always stands second */
  usualColumns: [
    { name: 'Product', tone: 'shipping', keys: ['picture', 'sku', 'brand', 'articleType', 'subtype', 'colour', 'size', 'packOf'] },
    { name: 'Selling', tone: 'store', keys: ['bucket', 'presence'] },
    { name: 'Fabric 1 and printing', tone: 'corporate', keys: ['fabric', FABRIC_1_DYEING, 'consumption', 'printingType', 'printer'] },
    { name: 'Fabric 2 (ruffle)', tone: 'masters', keys: ['fabric2', RUFFLE_DYEING, 'fabric2Colour', 'fabric2Use'] },
    { name: 'Fabric 3 (piping)', tone: 'production', keys: ['fabric3', PIPING_DYEING, 'fabric3Colour', 'fabric3Use'] },
    { name: 'Accessories', tone: 'shipping', keys: ['accessories', 'filler', LABEL_ANSWER, 'label', 'others'] },
    { name: 'Packaging and tags', tone: 'store', keys: [...PACKING_KEYS, ...TAG_KEYS] },
  ],
  fields: [
    /* the four required boxes are the ones the live ERP asks for too (Ravi, 23 Dec) */
    own(text('sku', 'SKU')), choice('brand', 'Brand', SKU_BRANDS), required(text('articleType', 'Category')), { ...required(text('subtype', 'Sub category')), isWide: true },
    { ...required(text('colour', 'Colour / Design name')), isWide: true }, required(text('size', 'Size')), text('packOf', 'Pack of'), choice('bucket', 'Bucket', SKU_BUCKETS),
    /* the cloth and who prints it: Printer is the printer this SKU's design normally goes to */
    text('fabric', 'Fabric 1'), { ...number('consumption', 'Consumption'), unit: 'm', mustBeAboveZero: true }, ...DYEING_FIELDS,
    choice('printingType', 'Printing type', PRINTING_TYPES), text('printer', 'Printer'),
    /* Ravi took these two and Cutting out of the table, and then off Bulk edit (24 Dec); the form and the download keep them */
    offSheet(formOnly(choice('skuKind', 'SKU kind', SKU_KINDS))), offSheet(formOnly(text('baseCode', 'Base code'))),
    text('maker', 'Made by'), own(inFormat('asin', text('asin', 'ASIN'))),
    /* the table shows it beneath the bucket (Ravi, 26 Dec), and a bucket changed on Bulk edit starts it by itself */
    offSheet(formOnly(date('bucketSince', 'Bucket since'))),
    /* Printing type already tells how the cloth comes (Ravi, 24 Dec), so its two look-alikes are kept off Bulk edit */
    offSheet(formOnly(yesNo('printed', 'Printed'))),
    /* these read as words in the worked-out columns below, never as ticks */
    offSheet(formOnly(yesNo('cuttingRequired', 'Cutting required'))), offSheet(formOnly(text('cutSize', 'Cutting size'))),
    ...LABEL_FIELDS, ...PACKING_FIELDS, ...TAG_FIELDS,
    formOnly(yesNo('readyProduct', 'Ready product')), formOnly(yesNo('exportDesign', 'Export design')),
    /* the old Master Database screen's boxes that were missing here (Ravi, 30 Dec) */
    ...ERP_SCREEN_FIELDS,
  ],
  /* the form in parts (Ravi, 21 Dec), so its many boxes read as short lists */
  formSections: [
    { name: 'Basics', keys: ['sku', 'skuKind', 'brand', 'articleType', 'subtype', 'size', 'colour', 'packOf', 'baseCode'] },
    { name: 'Fabric and printing', keys: ['fabric', FABRIC_1_DYEING, 'consumption', RUFFLE_DYEING, PIPING_DYEING, 'printingType', 'printer', 'cuttingRequired', 'cutSize', 'printed', 'exportDesign', 'embThreadNo'] },
    { name: 'Ruffle and accessories', keys: [], isAccessories: true },
    { name: 'Label and tags', keys: [...LABEL_FIELDS.map((field) => field.key), ...TAG_KEYS] },
    { name: 'Packing and making', keys: [...PACKING_KEYS, 'maker', 'readyProduct'] },
    { name: 'Selling', keys: ['asin', 'parentAsin', 'listingStatus', 'valuationPrice', 'bucket', 'bucketSince'] },
  ],
  workedColumns: [
    { key: 'fabric2', label: 'Fabric 2', value: extraFabricOf('Ruffle') },
    { key: 'fabric2Colour', label: 'Fabric 2 colour', value: extraFabricColourOf('Ruffle') },
    { key: 'fabric2Use', label: 'Fabric 2 consumption', value: extraFabricUseOf('Ruffle'), unit: 'm' },
    { key: 'fabric3', label: 'Fabric 3', value: extraFabricOf('Piping') },
    { key: 'fabric3Colour', label: 'Fabric 3 colour', value: extraFabricColourOf('Piping') },
    { key: 'fabric3Use', label: 'Fabric 3 consumption', value: extraFabricUseOf('Piping'), unit: 'm' },
    { key: 'filler', label: 'Filler', value: fillerOf },
    { key: 'type', label: 'Type', value: skuTypeOf },
  ],
  codeKey: 'sku',
  cellNotes: { bucket: (row) => (isBucketReviewDue(row, indiaToday()) ? 'Review due' : undefined) },
  cellLines: { bucket: bucketSinceText },
  filterTicks: [
    { name: 'Made for', ticks: [CUSTOM_SKUS] },
    { name: 'Needs', ticks: [
      tick('cutting', 'Cutting required', needsCutting), tick('zip', 'With zip', hasAccessory('Zip')),
      tick('ruffle', 'Ruffle', hasAccessory('Ruffle')), tick('piping', 'Piping', hasAccessory('Piping')), tick('filler', 'Needs filler', hasAccessory('Filler')),
      tick('ready', 'Ready product', isYes('readyProduct')),
    ] },
    { name: 'To check', ticks: [
      tick('accessoryGaps', 'Accessory details missing', (row) => accessoriesOf(row).some(isMissingDetails)),
      tick('noAsin', 'No ASIN', isBlank('asin')),
      tick('bucketReview', 'Bucket review due', (row) => isBucketReviewDue(row, indiaToday())),
    ] },
  ],
  filterFields: [
    { key: 'brand', icon: TagIcon, tone: 'corporate' },
    { key: 'bucket', icon: RectangleStackIcon, tone: 'production' },
    { key: 'printingType', icon: PaintBrushIcon, tone: 'mis' },
    { key: 'maker', icon: UserIcon, tone: 'store' },
  ],
  /* Ravi, 24 Dec: "in filter add color fabric category subcategory and other things" */
  panelFields: [
    { key: 'articleType', icon: Squares2X2Icon, tone: 'shipping' },
    { key: 'subtype', icon: RectangleGroupIcon, tone: 'shipping' },
    { key: 'colour', icon: SwatchIcon, tone: 'mis' },
    { key: 'fabric', icon: Bars3BottomLeftIcon, tone: 'corporate' },
    TRIM_FABRICS,
    { key: 'size', icon: ArrowsPointingOutIcon, tone: 'production' },
    { key: 'packOf', icon: RectangleStackIcon, tone: 'production' },
    { key: 'printer', icon: PrinterIcon, tone: 'corporate' },
    { key: 'presence', label: 'Platform', icon: GlobeAltIcon, tone: 'store' },
    { key: 'polybagType', icon: ArchiveBoxIcon, tone: 'masters' },
    { key: 'polybagSize', icon: CubeIcon, tone: 'masters' },
    { key: 'box', icon: ArchiveBoxIcon, tone: 'store' },
    { key: 'boxSize', icon: CubeIcon, tone: 'store' },
  ],
  extraChoices: { brand: [CUSTOM_SKUS] },
  /* the New SKUs sheet's first columns, none left out: cells are pasted by place, so a gap or another order puts sizes under Colour */
  shortTemplate: ['sku', 'brand', 'articleType', 'subtype', 'colour', 'size', 'packOf', 'bucket', 'fabric'],
  menus: [
    { label: 'Import', icon: ArrowUpTrayIcon, actions: [
      { label: 'Bulk edit', icon: TableCellsIcon, does: 'bulkEdit' },
      { label: 'Template', icon: DocumentArrowDownIcon, does: 'template' },
      { label: 'Short template', icon: DocumentArrowDownIcon, does: 'shortTemplate' },
      { label: 'Import from Excel', icon: ArrowUpTrayIcon, does: 'newSheet' },
      { label: 'Change SKU', icon: ArrowsRightLeftIcon, does: 'changeSku' },
      { label: 'Fill from BOM', icon: BeakerIcon, does: 'fromBom' },
      { label: 'Apply consumption', icon: CalculatorIcon, does: 'consumption' },
      { label: 'Fabric for printing', icon: SwatchIcon, does: 'fabricPrinting' },
      { label: 'Custom SKUs', icon: TagIcon, does: 'customSkus' },
      { label: 'ASIN from Amazon', icon: MagnifyingGlassCircleIcon, does: 'asin' },
      { label: 'Refresh pictures', icon: PhotoIcon, does: 'pictures' },
    ] },
  ],
}

/* The master with one Yes or No column for each of these shops (Ravi, 26 Dec: a shop added or deleted under Company details comes and goes here and on Bulk edit). */
export const skuMasterWith = (shops: Shop[]): Master => ({
  ...WITHOUT_SHOPS,
  shops,
  fields: [...WITHOUT_SHOPS.fields, ...shopFields(shops)],
  formSections: [...WITHOUT_SHOPS.formSections!, { name: 'Shops', keys: shops.map((shop) => shop.key), isPlatformGrid: true }],
  extraChoices: { ...WITHOUT_SHOPS.extraChoices, presence: platformTicks(shops) },
})
export const SKU_MASTER = skuMasterWith(SHOPS)
