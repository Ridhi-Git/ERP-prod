/*
 * Master data read live from the ERP's Supabase (Ravi, 21 Dec: "put our master
 * data in this page"). Only masters whose table already allows a public read
 * are listed in LIVE_SOURCES; the rest stay empty design pages until their
 * read rules are decided. Vendors come from a private copy on this PC instead
 * (vendorCopy.ts). Nothing here writes to Supabase.
 *
 * Errors: a read that fails or gives no answer in time is tried again (RETRIES, growing waits) and then
 * reported to the screen by name, which keeps what is already on this PC.
 * A row that cannot be understood is left out and counted, never guessed at.
 * An answer without a single row is a failed read too: it would wipe the list and
 * every change kept in it.
 */
import { ANSWER_LIMIT_MS, inTime } from '../../frontend/shared/inTime.ts'
import type { MasterRow } from '../../frontend/modules/masters/shared/masterShape.ts'
import { pictureLinkProblem } from '../../frontend/modules/masters/sku/pictures/pictures.ts'
import type { Accessory } from '../../frontend/modules/masters/shared/accessories/skuAccessories.ts'
import { newAccessory } from '../../frontend/modules/masters/shared/accessories/skuAccessories.ts'
import { packingBoxesFrom } from '../../frontend/modules/masters/shared/accessories/packingBoxes.ts'
import { yesOrNo } from '../../frontend/modules/masters/recipe/recipes.ts'
import { printerFinder } from './printerCopy.ts'
import { readVendorCopy } from './vendorCopy.ts'

export type LiveConfig = { url: string; key: string }
export type FetchLike = (url: string, init: { headers: Record<string, string> }) => Promise<{
  ok: boolean
  status: number
  json: () => Promise<unknown>
}>
type Record_ = Record<string, unknown>

/* Supabase hands out at most 1,000 rows per request. */
const ROWS_PER_REQUEST = 1000
const RETRIES = 2
const RETRY_WAIT_MS = 500

/* ==== READING A TABLE ==== */

/* Every row of one table of the ERP's `core` schema, a request at a time, in id order. */
export async function fetchTable(
  table: string,
  columns: string,
  config: LiveConfig,
  fetchFn: FetchLike,
  waitMs = RETRY_WAIT_MS,
): Promise<Record_[]> {
  const rows: Record_[] = []
  for (let offset = 0; ; offset += ROWS_PER_REQUEST) {
    const page = await fetchPage({ table, columns, offset }, config, fetchFn, waitMs)
    rows.push(...page)
    if (page.length < ROWS_PER_REQUEST) return rows
  }
}

async function fetchPage(
  { table, columns, offset }: { table: string; columns: string; offset: number },
  config: LiveConfig,
  fetchFn: FetchLike,
  waitMs: number,
): Promise<Record_[]> {
  const url = `${config.url}/rest/v1/${table}?select=${columns}&order=id&limit=${ROWS_PER_REQUEST}&offset=${offset}`
  const headers = { apikey: config.key, 'Accept-Profile': 'core' }
  let lastProblem = ''
  for (let attempt = 0; attempt <= RETRIES; attempt++) {
    if (attempt > 0) await new Promise((resolve) => setTimeout(resolve, waitMs * attempt))
    try {
      return await inTime(readPage(fetchFn, url, headers), ANSWER_LIMIT_MS)
    } catch (error) {
      lastProblem = error instanceof Error ? error.message : 'no answer'
    }
  }
  throw new Error(`Could not read ${table} from Supabase: ${lastProblem}.`)
}

async function readPage(fetchFn: FetchLike, url: string, headers: Record<string, string>): Promise<Record_[]> {
  const response = await fetchFn(url, { headers })
  if (!response.ok) throw new Error(`the server answered ${response.status}`)
  return (await response.json()) as Record_[]
}

/* ==== TURNING RECORDS INTO ROWS ==== */

const text = (value: unknown): string => (value === null || value === undefined ? '' : String(value).trim())
const isYes = (value: unknown): boolean => value === true
const dbId = (record: Record_): string => `db-${String(record.id)}`

/* a figure that means something, or blank: a 0 in the old master stands for "not filled in" */
const aboveZero = (value: unknown): number | string => (Number(value) > 0 ? Number(value) : '')

/* metres to the centimetre, as the old screen shows them: some are stored as 1.2953999999999999 */
const metres = (value: unknown): number | string => aboveZero(Math.round(Number(value) * 100) / 100)

/* A zip with no quantity means one zip: the old ERP's own rule, as 157 SKUs were kept that way. */
const ZIPS_WHEN_BLANK = 1

/* The filling quantity and the printing type never got a column of their own, so they are read out of the old record kept beside the row. */
export const SKU_COLUMNS = 'id,legacy_key,sku,brand,article_type,subtype,color,size,fabric,consumption,pack_of,manufacturer,asin,cutting_required,' +
  'is_zip,zip_qty,chain_length,is_ruffle,ruffle_fabric,ruffle_meters,is_piping,piping_fabric,piping_meters,' +
  'filler_fabric_required,filling_qty:firebase->>standardFillingQty,print_mode:firebase->>printMode,pack_type,pack_material,image_url'

/* The zip, filler, ruffle and piping of one SKU. The yes/no mark decides, as on the old screen: a fabric left behind on a
 * SKU marked "no piping" is not an accessory. The old master has no zip type or filler type, and never says what the
 * filling quantity is counted in, so those stay blank rather than guessed. Zip lengths are in inches. */
function accessoriesFrom(record: Record_): Accessory[] {
  const zipLength = aboveZero(record.chain_length)
  return [
    ...(isYes(record.is_zip) ? [newAccessory('zip', { kind: 'Zip', size: zipLength === '' ? '' : `${zipLength} in`, use: String(aboveZero(record.zip_qty) || ZIPS_WHEN_BLANK), unit: 'pcs' })] : []),
    ...(isYes(record.filler_fabric_required) ? [newAccessory('filler', { kind: 'Filler', use: String(aboveZero(record.filling_qty)) })] : []),
    ...(isYes(record.is_ruffle) ? [newAccessory('ruffle', { kind: 'Ruffle', type: text(record.ruffle_fabric), use: String(metres(record.ruffle_meters)), unit: 'm' })] : []),
    ...(isYes(record.is_piping) ? [newAccessory('piping', { kind: 'Piping', type: text(record.piping_fabric), use: String(metres(record.piping_meters)), unit: 'm' })] : []),
  ]
}

/* The old ERP's "Printing" words in Ravi's (24 Dec). Not to be read from "cutting required", which most often says the opposite:
 * running cloth is the one that still has to be cut. */
const PRINTING_TYPE_OF: Record<string, string> = { cutpiece: 'Cutting', running: 'Running' }

export function skuRowOf(record: Record_): MasterRow {
  const image = text(record.image_url)
  return {
    id: dbId(record),
    ...(text(record.legacy_key) !== '' && { erpKey: text(record.legacy_key) }),
    isActive: true,
    values: {
      sku: text(record.sku), brand: text(record.brand), articleType: text(record.article_type), subtype: text(record.subtype),
      size: text(record.size), colour: text(record.color), packOf: text(record.pack_of), maker: text(record.manufacturer),
      asin: text(record.asin), cuttingRequired: isYes(record.cutting_required), fabric: text(record.fabric),
      consumption: metres(record.consumption), printingType: PRINTING_TYPE_OF[text(record.print_mode)] ?? '',
      ...packingBoxesFrom({ packType: text(record.pack_type), packMaterial: text(record.pack_material) }),
    },
    accessories: accessoriesFrom(record),
    /* the picture link is kept only when it is a web link: it is shown as a picture and never as page code */
    pictures: image !== '' && pictureLinkProblem(image) === undefined ? [{ id: `db-${String(record.id)}-main`, src: image, from: 'link' }] : [],
  }
}

/* the packing and the filler never got a column of their own here either */
export const RECIPE_COLUMNS = 'id,article_type,subtype,size,fabric,consumption,pack_of,cutting_required,is_zip,zip_qty,chain_length,is_ruffle,ruffle_fabric,ruffle_meters,' +
  'is_piping,piping_meters,filler:firebase->>fillerFabricRequired,filling_qty:firebase->>standardFillingQty,pack_type:firebase->>packType,pack_material:firebase->>packMaterial,active'

export function recipeRowOf(record: Record_): MasterRow {
  return {
    id: dbId(record),
    isActive: record.active !== false,
    values: {
      articleType: text(record.article_type), subtype: text(record.subtype), size: text(record.size), fabric: text(record.fabric),
      consumption: metres(record.consumption), cuttingRequired: yesOrNo(record.cutting_required), packOf: text(record.pack_of),
      ...packingBoxesFrom({ packType: text(record.pack_type), packMaterial: text(record.pack_material) }),
    },
    accessories: accessoriesFrom({ ...record, filler_fabric_required: text(record.filler).toLowerCase() === 'yes' }),
  }
}

export const FABRIC_COLUMNS = 'id,code,name,kind,width_in,gsm,construction,yarn_count,hsn,rfd_of_greige_id,active'

/* The greige each RFD fabric is made from, found by id in the same list. */
function greigeNameOf(record: Record_, all: Record_[]): string {
  const greige = all.find((f) => f.id === record.rfd_of_greige_id)
  return greige ? text(greige.name) : ''
}

/* "Greige and RFD fabric": one line per greige or RFD fabric, the RFD one showing the greige behind it. */
export function greigeRfdRowsOf(records: Record_[]): MasterRow[] {
  return records.filter((r) => r.kind === 'rfd' || r.kind === 'greige').map((r) => {
    const isRfd = r.kind === 'rfd'
    return {
      id: dbId(r),
      isActive: r.active !== false,
      values: {
        rfd: isRfd ? text(r.name) : '', greige: isRfd ? greigeNameOf(r, records) : text(r.name),
        count: text(r.yarn_count), construction: text(r.construction),
        greigeWidth: isRfd ? '' : aboveZero(r.width_in), rfdWidth: isRfd ? aboveZero(r.width_in) : '',
        gsm: aboveZero(r.gsm), hsn: text(r.hsn),
      },
    }
  })
}

/* ==== WHICH MASTERS COME FROM WHICH TABLE ==== */

export const VENDORS_ID = 'vendors'
export const FABRICS_ID = 'greige-rfd'

/* `complete` adds what the table itself does not say, such as a SKU's printer */
type LiveSource = {
  table: string
  columns: string
  toRows: (records: Record_[]) => MasterRow[]
  complete?: (rows: MasterRow[], fetchFn: FetchLike) => Promise<MasterRow[]>
}

/* The printer of a SKU is the one its brand and colour is allocated to (Ravi, 24 Dec); blank where none is. */
async function withPrinters(rows: MasterRow[], fetchFn: FetchLike): Promise<MasterRow[]> {
  const printerOf = await printerFinder(fetchFn)
  return rows.map((row) => ({ ...row, values: { ...row.values, printer: printerOf(row) } }))
}

const LIVE_SOURCES: Record<string, LiveSource> = {
  sku: { table: 'skus', columns: SKU_COLUMNS, toRows: (records) => records.map(skuRowOf), complete: withPrinters },
  recipe: { table: 'recipes', columns: RECIPE_COLUMNS, toRows: (records) => records.map(recipeRowOf) },
  [FABRICS_ID]: { table: 'fabrics', columns: FABRIC_COLUMNS, toRows: greigeRfdRowsOf },
}

export const LIVE_MASTER_IDS = [...Object.keys(LIVE_SOURCES), VENDORS_ID]

/* `copiedAt` is there when the rows come from a copy of the live list, which can be older than this moment. */
export async function loadLiveRows(
  masterId: string,
  config: LiveConfig,
  fetchFn: FetchLike,
  waitMs?: number,
): Promise<{ rows: MasterRow[]; copiedAt?: string } | undefined> {
  if (masterId === VENDORS_ID) return readVendorCopy(fetchFn)
  const source = LIVE_SOURCES[masterId]
  if (!source) return undefined
  const rows = source.toRows(await fetchTable(source.table, source.columns, config, fetchFn, waitMs))
  if (rows.length === 0) throw new Error('Supabase sent no rows for this list, so nothing was replaced.')
  return { rows: source.complete ? await source.complete(rows, fetchFn) : rows }
}
