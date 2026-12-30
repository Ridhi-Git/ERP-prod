/*
 * The shops a SKU is sold in, each answered Yes or No (Ravi, 25 Dec). Every shop uses the SKU of the master: Amazon's cannot be changed
 * once it is set, so the other shops follow it and no shop has a SKU of its own.
 *
 * The shops are the rows of the Company details page (Ravi, 26 Dec); SHOPS is what that list starts from.
 *
 * Errors: none. A shop nobody has answered for is blank, which is not the same as No.
 */
import type { MasterRow } from '../../shared/masterShape.ts'
import { keyPart } from '../../shared/keyPart.ts'
import { sameSpelling } from '../../recipe/recipes.ts'

export const SKU_BRANDS = ['Ridhi', 'CPC', 'Whimsicalflow']
const BRAND_PLATFORMS = ['Amazon', 'Shopify']
/* No Etsy shop belongs to one brand (Ravi, 24 Dec). */
const ETSY_SHOPS = ['Cotton Print Club', 'Floral Print Co', 'Fabric Craft India', 'Linen Shop', 'The Timeless Textiles']
/* Whimsicalflow has no Shopify shop any more (Ravi, 25 Dec). */
const isClosed = (brand: string, platform: string) => brand === 'Whimsicalflow' && platform === 'Shopify'

export const SHOP_ANSWERS = ['Yes', 'No']

/* `seller` is the brand or the Etsy shop. */
export type Shop = { key: string; platform: string; seller: string; label: string }
const SHOP_KEY = 'shop-'
/* "Ridhi Amazon", "Etsy Linen Shop", "Custom": what a shop's column is headed */
function placeOf(platform: string, seller: string): string {
  if (platform === seller) return platform
  return platform === 'Etsy' ? `Etsy ${seller}` : `${seller} ${platform}`
}
const keyOfPlace = (place: string) => `${SHOP_KEY}${keyPart(place)}`
const shopOf = (platform: string, seller: string): Shop => ({ key: keyOfPlace(placeOf(platform, seller)), platform, seller, label: placeOf(platform, seller) })

export const SHOPS: Shop[] = [
  ...SKU_BRANDS.flatMap((brand) => BRAND_PLATFORMS.filter((platform) => !isClosed(brand, platform)).map((platform) => shopOf(platform, brand))),
  ...ETSY_SHOPS.map((shop) => shopOf('Etsy', shop)),
  /* one for all brands, after the Etsy shops (Ravi, 25 Dec) */
  shopOf('Custom', 'Custom'),
]
export const CUSTOM_KEY = 'shop-custom'
/* the shops that belong to no one brand */
export const shopsOfNoBrand = (shops: Shop[]): Shop[] => shops.filter((shop) => !SKU_BRANDS.includes(shop.seller))
export const isShopKey = (key: string): boolean => key.startsWith(SHOP_KEY)

/* ==== THE SHOPS OF THE COMPANY DETAILS PAGE ==== */

/* Offered for a new shop; any other platform is typed. */
export const SHOP_PLATFORMS = [...BRAND_PLATFORMS, 'Etsy']

/* A shop's row carries the key its answers are kept under, so a new name keeps them. */
export function shopFromRow({ id, values }: MasterRow): Shop {
  const typed = String(values.platform ?? '').trim(), seller = String(values.seller ?? '').trim()
  const platform = SHOP_PLATFORMS.find((known) => sameSpelling(known) === sameSpelling(typed)) ?? typed
  return { key: id, platform, seller, label: placeOf(platform, seller) }
}

/* The shops in use, in the order of the list, Custom last as before. */
export function shopsFromRows(rows: MasterRow[]): Shop[] {
  const shops = rows.filter((row) => row.isActive).map(shopFromRow)
  return [...shops.filter(({ key }) => key !== CUSTOM_KEY), ...shops.filter(({ key }) => key === CUSTOM_KEY)]
}

/* The key for a new shop, from its place. One in use, or one old rows still hold answers under, gets a number: two shops must never share answers. */
export function newShopKey(row: MasterRow, rows: MasterRow[]): string {
  const key = keyOfPlace(shopFromRow(row).label)
  const isTaken = (candidate: string) => OLD_BOXES.has(candidate) || rows.some((other) => other.id === candidate)
  if (!isTaken(key)) return key
  let number = 2
  while (isTaken(`${key}-${number}`)) number++
  return `${key}-${number}`
}

/* ==== WHERE A SKU IS LISTED ==== */

/* The platforms of the shops that say Yes: several Etsy shops count as one "Etsy", and an ASIN means Amazon. */
export function platformsListedOn(row: MasterRow, shops: Shop[]): string[] {
  const platforms = shops.filter((shop) => row.values[shop.key] === 'Yes').map((shop) => shop.platform)
  const hasAsin = String(row.values.asin ?? '').trim() !== ''
  return [...new Set([...(hasAsin ? ['Amazon'] : []), ...platforms])]
}

/* Boxes a row may still hold from before 25 Dec, with the shop each one speaks for now: until then a shop's own SKU was typed here, the closed
 * shop's too, and Custom had a box per brand. */
const OLD_BOXES = new Map<string, string | undefined>([
  ...SHOPS.map((shop) => [shop.key.replace(/^shop-/, 'sku-'), shop.key] as const),
  ...SKU_BRANDS.flatMap((brand) => ['sku', 'shop'].map((start) => [`${start}-${keyPart(brand)}-custom`, CUSTOM_KEY] as const)),
  ['sku-whimsicalflow-shopify', undefined],
])

/* A SKU typed for a shop meant it is sold there, so that shop says Yes. What was typed moves out of the row's boxes: left among them, it would
 * bring back a Yes that was cleared since, go along into a copy and count as a change nobody can see. */
export function withShopAnswers(row: MasterRow): MasterRow {
  const old = Object.entries(row.values).filter(([key]) => OLD_BOXES.has(key))
  if (old.length === 0) return row
  const boxes = Object.fromEntries(Object.entries(row.values).filter(([key]) => !OLD_BOXES.has(key)))
  const filled = old.map(([key, value]) => [key, String(value).trim()]).filter(([, typed]) => typed !== '')
  const sold = filled.filter(([, typed]) => typed !== 'No').flatMap(([key]) => OLD_BOXES.get(key) ?? []).filter((key) => !(key in boxes))
  return { ...row, values: { ...boxes, ...Object.fromEntries(sold.map((key) => [key, 'Yes'])) }, ...(filled.length > 0 && { typedShopSkus: Object.fromEntries(filled) }) }
}
