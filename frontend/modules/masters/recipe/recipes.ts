/*
 * The rules of the BOM page (Ravi, 24 Dec: "make the recipe bucket better"). A recipe, BOM on screen, is what
 * one product (category, sub category and size) takes in every colour: cloth, ruffle, piping, zip and
 * packing. As in the old ERP, brand and colour play no part in which recipe a SKU has.
 *
 * Errors: nothing throws. Where the SKUs of a product disagree on a detail, a new recipe leaves it
 * blank for a person to decide; the bigger group never wins by itself.
 */
import type { Master, MasterRow } from '../shared/masterShape.ts'
import type { Accessory } from '../shared/accessories/skuAccessories.ts'
import { accessoriesOf, newAccessory } from '../shared/accessories/skuAccessories.ts'
import { FABRIC_1_DYEING, PIPING_DYEING, RUFFLE_DYEING } from '../shared/accessories/dyeing.ts'
import { PACKING_KEYS, TAG_KEYS } from '../shared/accessories/packingBoxes.ts'

type Values = MasterRow['values']

/* ==== WHICH RECIPE A SKU HAS ==== */

const PRODUCT_KEYS = ['articleType', 'subtype', 'size']

/* "16x16", "16 X 16" and "16 × 16" are one size: the old ERP's rule since a sheet with the other × filled nothing in (23 Sep).
 * An inch mark after a figure says nothing the other sizes do not mean too: 40" is 40 and 16"x16" is 16x16. */
export const sameSpelling = (value: unknown): string =>
  String(value ?? '').trim().toLowerCase().replace(/\s+/g, ' ').replace(/(\d)\s*["”″]/g, '$1').replace(/\s*[x×]\s*(?=\d)/g, 'x')

/* The same for every colour and brand of a product; blank when one of its three words is missing, as such a SKU has no recipe yet. */
export function productOf({ values }: Pick<MasterRow, 'values'>): string {
  const words = PRODUCT_KEYS.map((key) => sameSpelling(values[key]))
  return words.every(Boolean) ? words.join('|') : ''
}

/* "Round Tablecloth 60 Round": how a recipe is called wherever one line has to name it */
export const recipeNameOf = ({ values }: MasterRow): string => [values.subtype, values.size].filter(Boolean).join(' ')

export function skusByProduct(skus: MasterRow[]): Map<string, MasterRow[]> {
  const products = new Map<string, MasterRow[]>()
  for (const sku of skus.filter((s) => s.isActive)) {
    const product = productOf(sku)
    if (product === '') continue
    const others = products.get(product)
    if (others) others.push(sku)
    else products.set(product, [sku])
  }
  return products
}

export const SKU_COUNT_COLUMN = 'skuCount'

/* The recipe master with a column that says how many SKUs each recipe is for. */
export function withSkuCounts(master: Master, products: Map<string, MasterRow[]>): Master {
  const column = { key: SKU_COUNT_COLUMN, label: 'SKUs', value: (recipe: MasterRow) => products.get(productOf(recipe))?.length ?? 0 }
  return { ...master, workedColumns: [column, ...(master.workedColumns ?? [])] }
}

/* ==== PRODUCTS WITHOUT A RECIPE ==== */

export type ProductWithoutRecipe = { product: string; articleType: string; subtype: string; size: string; skus: MasterRow[] }

/* The ones with the most SKUs first. An inactive recipe still counts as one: adding a second beside it would be refused. */
export function productsWithoutRecipe(products: Map<string, MasterRow[]>, recipes: MasterRow[]): ProductWithoutRecipe[] {
  const have = new Set(recipes.map(productOf))
  return [...products]
    .filter(([product]) => !have.has(product))
    .map(([product, skus]) => {
      const [articleType, subtype, size] = PRODUCT_KEYS.map((key) => String(skus[0].values[key]).trim())
      return { product, articleType, subtype, size, skus }
    })
    .sort((a, b) => b.skus.length - a.skus.length || a.product.localeCompare(b.product, 'en', { numeric: true }))
}

/* ==== A NEW RECIPE FROM ITS SKUS ==== */

const DETAILS_FROM_SKUS = ['fabric', 'consumption', 'packOf']

/* A recipe for the form, not yet in the list (its id is blank), holding what every SKU of the product agrees on. */
export function recipeFromSkus({ articleType, subtype, size, skus }: ProductWithoutRecipe): MasterRow {
  const details = Object.fromEntries(DETAILS_FROM_SKUS.map((key) => [key, agreedValue(skus, key)]))
  const accessories = [...agreedAccessories(skus), ...agreedTags(skus)]
  return {
    id: '',
    isActive: true,
    values: { articleType, subtype, size, ...details, ...agreedPacking(skus), ...agreedDyeing(skus, accessories), cuttingRequired: agreedCutting(skus) },
    accessories,
  }
}

/* A SKU with the box empty has said nothing, so it does not disagree. */
function agreedValue(skus: MasterRow[], key: string): Values[string] {
  const said = new Set(skus.map((sku) => sku.values[key]).filter((value) => value !== undefined && String(value).trim() !== ''))
  return said.size === 1 ? [...said][0] : ''
}

/* One SKU in a polybag and another in a box do not agree, though no single box of theirs differs. */
function agreedPacking(skus: MasterRow[]): Values {
  const isFilled = (sku: MasterRow, key: string) => String(sku.values[key] ?? '').trim() !== ''
  const waysPacked = new Set(skus.filter((sku) => PACKING_KEYS.some((key) => isFilled(sku, key)))
    .map((sku) => `${isFilled(sku, 'polybagType') || isFilled(sku, 'polybagSize')} ${sku.values.box === 'Yes'}`))
  return Object.fromEntries(PACKING_KEYS.map((key) => [key, waysPacked.size > 1 ? '' : agreedValue(skus, key)]))
}

/* The process a ruffle or piping goes through says nothing on a recipe that has none. */
function agreedDyeing(skus: MasterRow[], accessories: Accessory[]): Values {
  const isThere = (kind: string) => accessories.some((line) => line.kind === kind)
  return {
    [FABRIC_1_DYEING]: agreedValue(skus, FABRIC_1_DYEING),
    [RUFFLE_DYEING]: isThere('Ruffle') ? agreedValue(skus, RUFFLE_DYEING) : '',
    [PIPING_DYEING]: isThere('Piping') ? agreedValue(skus, PIPING_DYEING) : '',
  }
}

/* Only a Yes is taken over: on a SKU, "no" and "nobody has said" look the same. */
const agreedCutting = (skus: MasterRow[]): string => (skus.every(needsCutting) ? 'Yes' : '')

/* Printing type decides (Ravi, 24 Dec): running cloth still has to be cut, cut pieces come cut. Only where it is blank
 * does the ERP's old box speak, or a cutting size, which means cutting even with that box not ticked. */
export function needsCutting({ values }: MasterRow): boolean {
  const isFilled = (key: string) => String(values[key] ?? '').trim() !== ''
  return isFilled('printingType') ? values.printingType === 'Running' : values.cuttingRequired === true || isFilled('cutSize')
}

export const yesOrNo = (value: unknown): string => (typeof value === 'boolean' ? (value ? 'Yes' : 'No') : '')

/* The ruffle, zip and so on that every SKU has alike. A line's colour is the design's own, so a recipe leaves it out,
 * and so is the piping's cloth. */
function agreedAccessories(skus: MasterRow[]): Accessory[] {
  const kinds = [...new Set(skus.flatMap(accessoriesOf).map((line) => line.kind))]
  return kinds.flatMap((kind) => {
    const said = new Map(skus.map((sku) => {
      const lines = linesForAnyDesign(sku, kind)
      return [JSON.stringify(lines), lines] as const
    }))
    return said.size === 1 ? [...said.values()][0] : []
  })
}

/* A recipe has no tag boxes: a tag every SKU has becomes one of its lines. */
const agreedTags = (skus: MasterRow[]): Accessory[] => {
  const tagsOf = (sku: MasterRow) => TAG_KEYS.map((key) => String(sku.values[key] ?? '').trim()).filter(Boolean)
  const [first, ...others] = skus.map(tagsOf)
  return first.filter((tag) => others.every((tags) => tags.includes(tag))).map((tag, i) => newAccessory(`Tag-box-${i}`, { kind: 'Tag', type: tag }))
}

const linesForAnyDesign = (sku: MasterRow, kind: string): Accessory[] =>
  accessoriesOf(sku).filter((line) => line.kind === kind)
    .map((line, i) => ({ ...line, id: `${kind}-${i}`, colour: '', type: kind === 'Piping' ? '' : line.type }))

/* ==== COPIES KEPT ON THIS PC BEFORE 24 DEC ==== */

/* A recipe was one line of words ("Tablecloth · Round Tablecloth · 60 Round") with its cloth, packing and zip. */
export const isOldRecipe = (row: MasterRow): boolean => 'article' in row.values

export function withRecipeColumns(row: MasterRow): MasterRow {
  if (!isOldRecipe(row)) return row
  const { article, cloth, packing, zip } = row.values
  const [articleType = '', subtype = '', size = ''] = String(article).split(' · ')
  const zips = String(zip ?? '')
  return {
    ...row,
    values: { articleType, subtype, size, consumption: cloth ?? '', packOf: packing ?? '' },
    accessories: zips === '' ? [] : [newAccessory('zip', { kind: 'Zip', use: zips === 'Yes' ? '' : zips, unit: 'pcs' })],
  }
}
