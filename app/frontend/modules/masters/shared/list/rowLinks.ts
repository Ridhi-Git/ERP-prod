/*
 * Where a row leads: the SKUs of a recipe, the recipe of a SKU, and what uses a fabric (24 Dec), each
 * opening that list already filtered. Also a copy of a row to start a new one from.
 *
 * Errors: nothing throws. A list that is not on this PC yet gives no link.
 */
import type { Master, MasterRow } from '../masterShape.ts'
import { blankRow } from '../masterShape.ts'
import { isOwnToSku, kindInCopy } from '../../sku/skuMaster.ts'
import { TRIM_FABRIC_LIST, trimFabricsOf } from '../accessories/skuColumns.ts'
import type { Accessory } from '../accessories/skuAccessories.ts'
import { NO_FILTERS } from './masterFilters.ts'
import type { MasterFilters } from './masterFilters.ts'
import type { KnownLists } from '../masterChecks.ts'
import { FABRICS_ID } from '../../../../../database/masters/liveData.ts'
import { productOf, sameSpelling } from '../../recipe/recipes.ts'

export type RowLink = { label: string; masterId: string; filters: MasterFilters }

export function linksFrom(master: Master, row: MasterRow, { rowsOf, products }: KnownLists): RowLink[] {
  if (master.id === 'recipe') return linkTo('SKU', 'sku', products?.get(productOf(row)), PRODUCT_BOXES)
  if (master.id === 'sku' && productOf(row) !== '') {
    return linkTo('BOM', 'recipe', rowsOf.recipe?.filter((r) => r.isActive && productOf(r) === productOf(row)), PRODUCT_BOXES)
  }
  if (master.id !== FABRICS_ID) return []
  return linksFromFabric(sameSpelling(row.values.rfd || row.values.greige), rowsOf)
}

const PRODUCT_BOXES = ['articleType', 'subtype', 'size']

/* A fabric that is only a ruffle or piping somewhere is in use too, so it is not retired by mistake. */
function linksFromFabric(cloth: string, rowsOf: KnownLists['rowsOf']): RowLink[] {
  if (cloth === '') return []
  const cutFrom = (rows?: MasterRow[]) => rows?.filter((r) => r.isActive && sameSpelling(r.values.fabric) === cloth)
  return [
    ...linkTo('SKU', 'sku', cutFrom(rowsOf.sku), ['fabric']), ...linkToTrims('SKU', 'sku', rowsOf.sku, cloth),
    ...linkTo('BOM', 'recipe', cutFrom(rowsOf.recipe), ['fabric']), ...linkToTrims('BOM', 'recipe', rowsOf.recipe, cloth),
  ]
}

function linkToTrims(word: string, masterId: string, rows: MasterRow[] = [], cloth: string): RowLink[] {
  const spellingsIn = (row: MasterRow) => trimFabricsOf(row).filter((name) => sameSpelling(name) === cloth)
  const using = rows.filter((row) => row.isActive && spellingsIn(row).length > 0)
  if (using.length === 0) return []
  const spellings = [...new Set(using.flatMap(spellingsIn))]
  return [{ label: `${countOf(using.length, word)} as ruffle or piping`, masterId, filters: { ...NO_FILTERS, fields: { [TRIM_FABRIC_LIST]: spellings } } }]
}

const countOf = (count: number, word: string): string => `${count.toLocaleString('en-IN')} ${word}${count === 1 ? '' : 's'}`

/* The rows as the tick lists would pick them: every spelling these rows have, box by box. */
function linkTo(word: string, masterId: string, rows: MasterRow[] | undefined, keys: string[]): RowLink[] {
  if (!rows || rows.length === 0) return []
  const spellings = (key: string) => [...new Set(rows.map((row) => String(row.values[key] ?? '').trim()))]
  const label = masterId === 'recipe' && rows.length === 1 ? 'Its BOM' : countOf(rows.length, word)
  return [{ label, masterId, filters: { ...NO_FILTERS, fields: Object.fromEntries(keys.map((key) => [key, spellings(key)])) } }]
}

/* ==== A COPY TO START FROM ==== */

/* Which boxes a copy leaves blank; a list that is not here has no Make a copy. Another size takes other cloth and another
 * polybag, so a recipe's consumption and packing sizes go too. */
const IS_LEFT_BLANK: Record<string, (key: string) => boolean> = {
  sku: (key) => key === 'sku' || isOwnToSku(key),
  recipe: (key) => ['size', 'consumption', 'polybagSize', 'boxSize'].includes(key),
}

export const canCopyRow = (master: Master): boolean => master.id in IS_LEFT_BLANK

/* A new row for the form, not in the list yet (its id is blank). Pictures belong to the row they were taken of. */
export function copyOfRow(master: Master, row: MasterRow): MasterRow {
  const blank = blankRow(master)
  const carried = Object.fromEntries(Object.entries(row.values).filter(([key]) => !IS_LEFT_BLANK[master.id]?.(key)))
  const accessories = master.id === 'recipe' ? row.accessories?.map(forAnotherSize) : row.accessories
  return { ...blank, values: { ...blank.values, ...carried, ...(master.id === 'sku' && { skuKind: kindInCopy(row) }) }, ...(accessories && { accessories }) }
}

/* A recipe is copied for another size, which takes other metres, another filling and another zip length; a count such as 1 zip stays true. */
const forAnotherSize = (line: Accessory): Accessory =>
  ({ ...line, use: line.unit === 'pcs' ? line.use : '', size: line.kind === 'Zip' ? '' : line.size })
