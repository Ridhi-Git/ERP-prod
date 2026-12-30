/*
 * What needs doing in the lists (Ravi, 24 Dec: "more actionable"). Checks that look across rows or
 * lists, such as a fabric nobody has in the fabric list, join each list's "To check" ticks; the To do
 * list on the front page names the ones worth a person's time, each opening its rows.
 *
 * Errors: nothing throws. A check that needs another list stays away until that list is on this PC, so
 * a list nobody has opened never makes good rows look wrong. Blanks that may be right (no ASIN) are a
 * tick only, never a job.
 */
import { isPaidByWork } from '../vendors/vendorTypes.ts'
import type { Master, MasterRow, MasterTick } from './masterShape.ts'
import { allMasters } from '../masterList.ts'
import { fabricKeyOf } from '../greige-rfd/greigeRfdMaster.ts'
import { isBlank, tick } from './masterShape.ts'
import { ratesOf } from '../vendors/vendorsMaster.ts'
import { SKU_BRANDS } from '../sku/shops/shops.ts'
import { clothNamesOf } from './accessories/skuColumns.ts'
import { DYEING_KEYS } from './accessories/dyeing.ts'
import { PACKING_KEYS } from './accessories/packingBoxes.ts'
import { FABRICS_ID, VENDORS_ID } from '../../../../database/masters/liveData.ts'
import { productOf, productsWithoutRecipe, sameSpelling, skusByProduct, withSkuCounts } from '../recipe/recipes.ts'
import { spellingGroups } from '../sku/spellings/spellings.ts'
import { renameNote } from '../word-lists/wordLists.ts'

export type RowsOf = Partial<Record<string, MasterRow[]>>
/* What the lists say together, worked out once per change of rows. */
export type KnownLists = { rowsOf: RowsOf; products?: Map<string, MasterRow[]> }

export function knownLists(rowsOf: RowsOf): KnownLists {
  return { rowsOf, products: rowsOf.sku && skusByProduct(rowsOf.sku) }
}

/* ==== THE TICKS ==== */

const words = (row: MasterRow, key: string) => String(row.values[key] ?? '').trim()

/* The master with its cross-list checks under "To check", and the recipes' SKU count. */
export function withChecks(master: Master, known: KnownLists): Master {
  const counted = master.id === 'recipe' && known.products ? withSkuCounts(master, known.products) : master
  const checks = CHECKS_OF[master.id]?.(known) ?? []
  if (checks.length === 0) return counted
  const groups = counted.filterTicks ?? []
  const own = groups.find((group) => group.name === TO_CHECK)?.ticks ?? []
  return { ...counted, filterTicks: [...groups.filter((group) => group.name !== TO_CHECK), { name: TO_CHECK, ticks: [...checks, ...own] }] }
}
const TO_CHECK = 'To check'

const CHECKS_OF: Record<string, (known: KnownLists) => MasterTick[]> = {
  sku: ({ rowsOf }) => [
    tick('sameSku', 'Same SKU twice', repeatedIn(rowsOf.sku, (row) => words(row, 'sku').toLowerCase())),
    ...fabricTicks(rowsOf),
    tick('noFabric', 'No Fabric 1', isBlank('fabric')),
    tick('noConsumption', 'No consumption', isBlank('consumption')),
    tick('otherBrand', 'No brand, or not one of ours', (row) => !SKU_BRANDS.includes(words(row, 'brand'))),
    tick('noProduct', 'No category, sub category or size', (row) => productOf(row) === ''),
    tick('noPicture', 'No picture', (row) => (row.pictures ?? []).length === 0),
    tick('sameAsin', 'Same ASIN on two SKUs', repeatedIn(rowsOf.sku, (row) => words(row, 'asin').toLowerCase())),
    tick('twoSpellings', 'Spelled in two ways', spelledUnusually(rowsOf.sku)),
    ...(rowsOf.recipe ? [tick('unlikeRecipe', 'Differs from its BOM', differsFromRecipe(rowsOf.recipe))] : []),
  ],
  recipe: ({ rowsOf, products }) => [
    ...fabricTicks(rowsOf),
    tick('noCutting', 'Cutting not told', isBlank('cuttingRequired')),
    tick('noPacking', 'No packaging', (row) => PACKING_KEYS.every((key) => isBlank(key)(row))),
    ...(products ? [tick('noSkus', 'No SKUs of this product', (row: MasterRow) => !products.has(productOf(row)))] : []),
  ],
  [FABRICS_ID]: ({ rowsOf }) => [
    tick('sameFabric', 'Same fabric twice', repeatedIn(rowsOf[FABRICS_ID], fabricKeyOf)),
    tick('noGreige', 'RFD fabric without its greige', (row) => !isBlank('rfd')(row) && isBlank('greige')(row)),
    ...greigeTicks(rowsOf[FABRICS_ID]),
    tick('noWidth', 'RFD fabric without its width', (row) => !isBlank('rfd')(row) && isBlank('rfdWidth')(row)),
    tick('noGsm', 'No GSM', isBlank('gsm')),
    tick('noHsn', 'No HSN', isBlank('hsn')),
  ],
  [VENDORS_ID]: () => [
    tick('noRates', 'No rates', (row) => isPaidByWork(row) && ratesOf(row) === ''),
  ],
}

/* `rows` that share a key with another active row; a blank key is shared with nobody. */
function repeatedIn(rows: MasterRow[] = [], keyOf: (row: MasterRow) => string): (row: MasterRow) => boolean {
  const seen = new Map<string, number>()
  for (const row of rows.filter((r) => r.isActive)) seen.set(keyOf(row), (seen.get(keyOf(row)) ?? 0) + 1)
  return (row) => keyOf(row) !== '' && (seen.get(keyOf(row)) ?? 0) > 1
}

/* SKUs and recipes may name the RFD cloth or its greige, so either is a known name. */
export function fabricNames(rowsOf: RowsOf): Set<string> | undefined {
  const fabrics = rowsOf[FABRICS_ID]
  if (!fabrics || fabrics.length === 0) return undefined
  return new Set(fabrics.flatMap((row) => [sameSpelling(row.values.rfd), sameSpelling(row.values.greige)]).filter(Boolean))
}

function fabricTicks(rowsOf: RowsOf): MasterTick[] {
  const names = fabricNames(rowsOf)
  if (!names) return []
  return [tick('unknownFabric', 'Fabric not in the fabric list', (row) => clothNamesOf(row).some((cloth) => !names.has(sameSpelling(cloth))))]
}

/* An RFD fabric names its greige in words, so a greige written anew leaves it on the old name. A list without any
 * greige lines of its own cannot say which names are right. */
function greigeTicks(fabrics: MasterRow[] = []): MasterTick[] {
  const greiges = new Set(fabrics.filter(isBlank('rfd')).map((row) => sameSpelling(row.values.greige)).filter(Boolean))
  if (greiges.size === 0) return []
  return [tick('unknownGreige', 'Greige is not in the list', (row) => !isBlank('rfd')(row) && !isBlank('greige')(row) && !greiges.has(sameSpelling(row.values.greige)))]
}

/* The rows that do not follow the most used spelling. */
function spelledUnusually(rows: MasterRow[] = []): (row: MasterRow) => boolean {
  const unusual = new Set(spellingGroups(rows).flatMap((group) => group.spellings.slice(1).map((s) => `${group.key}|${s.value}`)))
  const keys = [...new Set([...unusual].map((entry) => entry.split('|')[0]))]
  return (row) => keys.some((key) => unusual.has(`${key}|${words(row, key)}`))
}

/* Only where both say something: a blank on either side is another job. */
function differsFromRecipe(recipes: MasterRow[]): (row: MasterRow) => boolean {
  const recipeOf = new Map(recipes.filter((recipe) => recipe.isActive).map((recipe) => [productOf(recipe), recipe]))
  recipeOf.delete('')
  return (sku) => {
    const recipe = recipeOf.get(productOf(sku))
    return recipe !== undefined && ['fabric', 'consumption', ...DYEING_KEYS].some((key) =>
      !isBlank(key)(sku) && !isBlank(key)(recipe) && sameSpelling(sku.values[key]) !== sameSpelling(recipe.values[key]))
  }
}

/* ==== THE TO DO LIST ==== */

/* `opens`: the tick whose rows the button shows, or a window of its own. */
export type ToDo = { masterId: string; opens: { tickId: string } | 'recipeGaps' | 'spellings'; count: number; say: string; button: string }
type Job = { tickId: string; one: string; many: string }

/* In the order worth doing: what stops the SKUs of a list being trusted first. */
const JOBS: Record<string, Job[]> = {
  sku: [
    { tickId: 'sameSku', one: 'SKU is in the list twice', many: 'rows share a SKU code with another row' },
    { tickId: 'unknownFabric', one: 'SKU uses a fabric that is not in the fabric list', many: 'SKUs use a fabric that is not in the fabric list' },
    { tickId: 'noFabric', one: 'SKU has no fabric', many: 'SKUs have no fabric' },
    { tickId: 'noConsumption', one: 'SKU has no consumption', many: 'SKUs have no consumption' },
    { tickId: 'otherBrand', one: 'SKU has no brand, or one that is not ours', many: 'SKUs have no brand, or one that is not ours' },
    { tickId: 'accessoryGaps', one: 'SKU has a zip or other accessory without its details', many: 'SKUs have a zip or other accessory without its details' },
    { tickId: 'noProduct', one: 'SKU has no category, sub category or size', many: 'SKUs have no category, sub category or size' },
    { tickId: 'sameAsin', one: 'SKU shares its ASIN with another', many: 'SKUs share an ASIN with another SKU' },
    { tickId: 'unlikeRecipe', one: 'SKU differs from its BOM', many: 'SKUs differ from their BOM' },
    { tickId: 'bucketReview', one: 'SKU is due for its bucket review', many: 'SKUs are due for their bucket review' },
  ],
  recipe: [
    { tickId: 'noCloth', one: 'BOM has no fabric or consumption', many: 'BOMs have no fabric or consumption' },
    { tickId: 'unknownFabric', one: 'BOM uses a fabric that is not in the fabric list', many: 'BOMs use a fabric that is not in the fabric list' },
    { tickId: 'noCutting', one: 'BOM does not say if cutting is needed', many: 'BOMs do not say if cutting is needed' },
    { tickId: 'noSkus', one: 'BOM has no SKUs', many: 'BOMs have no SKUs' },
  ],
  [FABRICS_ID]: [
    { tickId: 'sameFabric', one: 'fabric is in the list twice', many: 'rows name the same fabric as another row' },
    { tickId: 'noGreige', one: 'RFD fabric does not say its greige', many: 'RFD fabrics do not say their greige' },
    { tickId: 'noWidth', one: 'RFD fabric has no width', many: 'RFD fabrics have no width' },
  ],
  [VENDORS_ID]: [
    { tickId: 'noPhone', one: 'vendor has no phone number', many: 'vendors have no phone number' },
    { tickId: 'noGstin', one: 'vendor has no GSTIN', many: 'vendors have no GSTIN' },
  ],
}

/* Every job that has rows waiting, list by list. A list not on this PC yet has none. */
export function toDoList(known: KnownLists): ToDo[] {
  return allMasters().flatMap((master) => {
    const rows = known.rowsOf[master.id]?.filter((row) => row.isActive)
    if (!rows) return []
    const ticks = new Map((withChecks(master, known).filterTicks ?? []).flatMap((group) => group.ticks).map((t) => [t.id, t]))
    const jobs = (JOBS[master.id] ?? []).map(({ tickId, one, many }): ToDo => {
      const found = ticks.get(tickId)
      const count = found ? rows.filter(found.matches).length : 0
      return { masterId: master.id, opens: { tickId }, count, say: count === 1 ? one : many, button: 'Show' }
    })
    return [...jobs, ...windowJobs(master, known)].filter((job) => job.count > 0)
  })
}

/* The jobs that have a window of their own. */
function windowJobs(master: Master, { rowsOf, products }: KnownLists): ToDo[] {
  if (master.id === 'sku') {
    const count = spellingGroups(rowsOf.sku ?? []).length
    return [{ masterId: 'sku', opens: 'spellings', count, say: count === 1 ? 'word is spelled in two ways' : 'words are spelled in two ways', button: 'Write alike' }]
  }
  if (master.id !== 'recipe' || !products) return []
  const count = productsWithoutRecipe(products, rowsOf.recipe ?? []).length
  return [{ masterId: 'recipe', opens: 'recipeGaps', count, say: count === 1 ? 'product has no BOM' : 'products have no BOM', button: 'Add BOMs' }]
}

/* A quiet word under a box of the form; it never stops a save. */
export function formNotes(master: Master, row: MasterRow, rowsOf: RowsOf): Record<string, string> {
  const notes: Record<string, string> = {}
  const names = 'fabric' in row.values ? fabricNames(rowsOf) : undefined
  if (names && !isBlank('fabric')(row) && !names.has(sameSpelling(row.values.fabric))) notes.fabric = 'Not in the fabric list. Check the spelling.'
  const asin = words(row, 'asin').toLowerCase()
  const twin = master.id === 'sku' && asin !== '' ? rowsOf.sku?.find((other) => other.id !== row.id && words(other, 'asin').toLowerCase() === asin) : undefined
  if (twin) notes.asin = `SKU ${words(twin, 'sku')} has this ASIN too.`
  const renamed = master.workedColumns?.some((column) => column.key === 'skus') ? renameNote(row) : undefined
  if (renamed && 'name' in row.values) notes.name = renamed
  return notes
}
