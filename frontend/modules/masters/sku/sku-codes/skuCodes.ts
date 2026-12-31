/*
 * SKU codes for a colour (Ravi, 24 Dec: "put that thing in the ERP 2.0 page", from the old ERP's
 * SKU codes screen). Every category, sub category and size has a BASE CODE; a colour's SKU is that
 * base with the colour's code put in:
 *
 *     RTC-6060 + 327 → RTC327-6060   (in front of the first dash)
 *     R-BB-    + 327 → R-BB-327      (a base ending in a dash takes it at the end)
 *     RTME--8  + 327 → RTME-327-8    (a double dash marks the place)
 *     RCNB     + 327 → RCNB327       (no dash: at the end)
 *
 * Base codes come from the SKUs already in the master; one typed or uploaded here wins over those.
 *
 * Errors: nothing here throws or saves. What cannot be made comes back with the reason, and no SKU
 * that already exists is ever changed.
 */
import type { Master, MasterRow } from '../../shared/masterShape.ts'
import { CUSTOM_KEY, SKU_BRANDS } from '../shops/shops.ts'
import { blankRow, valuesInUse } from '../../shared/masterShape.ts'
import { hasCustomCode, isCustomSku, isOwnToSku, kindInCopy } from '../skuMaster.ts'
import { newRowId } from '../../shared/card/formRules.ts'
import { compareCells } from '../../shared/masterRules.ts'
import { productOf } from '../../recipe/recipes.ts'
import { HashtagIcon } from '@heroicons/react/24/outline'

/* The base code list, kept as rows of a master so the add/edit card and the copy on this PC serve it too.
 * The brand is not a box: it is the one picked in the window. */
export const BASE_CODES: Master = {
  id: 'base-codes',
  name: 'Base code',
  about: 'The code a SKU has before its colour code is put in.',
  icon: HashtagIcon,
  codeKey: 'base',
  fields: [
    { key: 'base', label: 'Base code', kind: 'text' },
    { key: 'articleType', label: 'Category', kind: 'text', isRequired: true },
    { key: 'subtype', label: 'Sub category', kind: 'text', isRequired: true },
    { key: 'size', label: 'Size', kind: 'text', isRequired: true },
  ],
}

export const wordsIn = (row: MasterRow, key: string): string => String(row.values[key] ?? '').trim()
export const sameWords = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()
const skuKey = (sku: string) => sku.trim().toUpperCase()

/* ==== BASE CODE AND SKU ==== */

export function skuFromBase(base: string, colourCode: string): string {
  const b = skuKey(base)
  const c = skuKey(colourCode)
  if (!b || !c) return ''
  if (b.includes('--')) return b.replace('--', `-${c}-`)
  if (b.endsWith('-')) return b + c
  const dash = b.indexOf('-')
  return dash < 0 ? b + c : b.slice(0, dash) + c + b.slice(dash)
}

/* letters, then the colour's number, then the rest */
const SKU_PARTS = /^([A-Z]+(?:-[A-Z]+)*-?)(\d{1,5})(.*)$/

/* The base and colour code a SKU was made from, or undefined when putting them together does not give the SKU back. */
export function partsOfSku(sku: string): { base: string; code: string } | undefined {
  const found = skuKey(sku).match(SKU_PARTS)
  if (!found) return undefined
  const [, start, code, rest] = found
  const base = start + rest
  return skuFromBase(base, code) === skuKey(sku) ? { base, code } : undefined
}

/* What is wrong with a typed colour code, or undefined. */
export function colourCodeProblem(code: string): string | undefined {
  return /^\d{1,5}$/.test(code.trim()) ? undefined : 'A colour code is a number of 1 to 5 digits, such as 327.'
}

/* ==== THE BASE CODES OF A BRAND ==== */

const isWholeProduct = (row: MasterRow) => ['articleType', 'subtype', 'size'].every((key) => wordsIn(row, key) !== '')

/* A SKU made for one order says nothing about how the brand codes its products. */
export const skusOfBrand = (skus: MasterRow[], brand: string) => skus.filter((row) => isOfBrand(row, brand) && !isCustomSku(row))
/* Who has which colour code: a SKU of the brand that was moved to Custom SKUs still holds its own, so no other colour may take it. */
export const colourSkusOfBrand = (skus: MasterRow[], brand: string) => skus.filter((row) => isOfBrand(row, brand) && (!isCustomSku(row) || isMovedToCustom(row)))
/* a one-off order SKU with a code of its own says nothing about the colour; only a SKU somebody answered Custom Yes for was a colour's SKU first */
const isMovedToCustom = (row: MasterRow) => row.values[CUSTOM_KEY] === 'Yes' && !hasCustomCode(row)

/* The old ERP's rule: a SKU with no brand, or any spelling that starts with Ridhi, is Ridhi's. */
export function isOfBrand(row: MasterRow, brand: string): boolean {
  const own = wordsIn(row, 'brand')
  return sameWords(own, brand) || (brand === HOME_BRAND && (own === '' || own.toLowerCase().startsWith(HOME_BRAND.toLowerCase())))
}
export const HOME_BRAND = 'Ridhi'

/* The Brand list of the window: the agreed brands first, then any other the SKUs name; Ridhi's other spellings are Ridhi. */
export const brandsOffered = (skus: MasterRow[]): string[] =>
  [...SKU_BRANDS, ...valuesInUse(skus.filter((row) => !SKU_BRANDS.some((brand) => isOfBrand(row, brand))), 'brand')]

/* The offered brand a typed one means, or undefined: under any other name a base code could not be found again. */
export function offeredBrand(typed: string, brands: string[]): string | undefined {
  return brands.find((brand) => sameWords(brand, typed)) ?? (typed.trim().toLowerCase().startsWith(HOME_BRAND.toLowerCase()) ? HOME_BRAND : undefined)
}

/* One colour alone does not show which number is the colour's: ABC-6060 could be a size. */
const COLOURS_THAT_PROVE_A_BASE = 2

type SeenBase = { base: string; skus: MasterRow[] }

/* Every base code read out of the brand's own SKUs, with those SKUs. A product sold in several packs has one for each. */
export function provenBases(skus: MasterRow[]): { row: MasterRow; skus: MasterRow[] }[] {
  const byBase = new Map<string, SeenBase>()
  for (const row of skus) {
    const base = partsOfSku(wordsIn(row, 'sku'))?.base
    if (!base || !isWholeProduct(row)) continue
    const seen = byBase.get(base) ?? { base, skus: [] }
    seen.skus.push(row)
    byBase.set(base, seen)
  }
  return [...byBase.values()]
    .filter((seen) => new Set(seen.skus.map((row) => wordsIn(row, 'colour').toLowerCase())).size >= COLOURS_THAT_PROVE_A_BASE)
    .map((seen) => ({ row: baseRow(`worked-${seen.base}`, seen.base, mostUsedProduct(seen.skus)), skus: seen.skus }))
}

/* The pack most of these SKUs say in Pack of, or blank when none says it, and how many do. */
export function mostUsedPack(skus: MasterRow[]): { pack: string; count: number } {
  const counts = new Map<string, number>()
  for (const pack of skus.map((row) => wordsIn(row, 'packOf')).filter(Boolean)) counts.set(pack, (counts.get(pack) ?? 0) + 1)
  const [pack, count] = [...counts].sort((a, b) => b[1] - a[1])[0] ?? ['', 0]
  return { pack, count }
}

/* One base code per product, the one most of its SKUs follow. */
function workedOutBases(skus: MasterRow[]): MasterRow[] {
  const byProduct = new Map<string, { row: MasterRow; count: number }>()
  for (const { row, skus: made } of provenBases(skus)) {
    const best = byProduct.get(productOf(row))
    if (!best || made.length > best.count) byProduct.set(productOf(row), { row, count: made.length })
  }
  return [...byProduct.values()].map((best) => best.row)
}

function mostUsedProduct(skus: MasterRow[]): MasterRow {
  const count = new Map<string, number>()
  for (const row of skus) count.set(productOf(row), (count.get(productOf(row)) ?? 0) + 1)
  return skus.reduce((best, row) => (count.get(productOf(row))! > count.get(productOf(best))! ? row : best))
}

function baseRow(id: string, base: string, product: MasterRow): MasterRow {
  return { id, isActive: true, values: { base, articleType: wordsIn(product, 'articleType'), subtype: wordsIn(product, 'subtype'), size: wordsIn(product, 'size') } }
}

export const isWorkedOut = (row: MasterRow): boolean => row.id.startsWith('worked-')

/* The base codes to offer for a brand. One typed or uploaded replaces the worked-out one of the same product or code;
 * made inactive, it takes that product off the list. */
export function baseCodesFor(brand: string, skus: MasterRow[], kept: MasterRow[]): MasterRow[] {
  const own = kept.filter((row) => isOfBrand(row, brand))
  const ownProducts = new Set(own.map(productOf))
  const ownBases = new Set(own.map((row) => skuKey(wordsIn(row, 'base'))))
  const worked = workedOutBases(skusOfBrand(skus, brand)).filter((row) => !ownProducts.has(productOf(row)) && !ownBases.has(wordsIn(row, 'base')))
  return [...own.filter((row) => row.isActive), ...worked].sort((a, b) =>
    compareCells(a.values.articleType, b.values.articleType) || compareCells(a.values.subtype, b.values.subtype) || compareCells(a.values.size, b.values.size))
}

/* Says when a whole SKU is given as a base code: its SKUs would carry two colour codes (RTC327400-6060). A right base code can be a SKU too
 * (RTC-6060), so it is refused only when what is left without the number is a base code of the brand, and no SKU of the brand is made from it.
 * What ends in a dash (RTC-) is only the common start of plain SKUs and proves nothing. A brand's codes are worked out once, as an upload asks for every line. */
export function wholeSkuFinder(skus: MasterRow[], kept: MasterRow[]): (typed: string, brand: string) => string | undefined {
  const inMaster = new Set(skus.map((row) => skuKey(wordsIn(row, 'sku'))))
  const byBrand = new Map<string, { offered: Set<string>; madeFrom: Set<string> }>()
  const basesOf = (brand: string) => ({
    offered: new Set(baseCodesFor(brand, skus, kept).map((row) => skuKey(wordsIn(row, 'base')))),
    madeFrom: new Set(skusOfBrand(skus, brand).flatMap((row) => partsOfSku(wordsIn(row, 'sku'))?.base ?? [])),
  })
  return (typed, brand) => {
    const parts = inMaster.has(skuKey(typed)) ? partsOfSku(typed) : undefined
    if (!parts || parts.base.endsWith('-')) return undefined
    const bases = byBrand.get(brand) ?? basesOf(brand)
    byBrand.set(brand, bases)
    if (!bases.offered.has(parts.base) || bases.madeFrom.has(skuKey(typed))) return undefined
    return `${skuKey(typed)} is a SKU, not a base code. Its base code is ${parts.base}.`
  }
}

/* The kept list with one base code saved. Typing in a code that was taken off the list brings it back, in place of the inactive row. */
export function keptAfterSave(kept: MasterRow[], saved: MasterRow): MasterRow[] {
  const isTakenOffTwin = (row: MasterRow) => !row.isActive && isOfBrand(row, wordsIn(saved, 'brand')) && sameWords(wordsIn(row, 'base'), wordsIn(saved, 'base'))
  const others = kept.filter((row) => row.id === saved.id || !isTakenOffTwin(row))
  return others.some((row) => row.id === saved.id) ? others.map((row) => (row.id === saved.id ? saved : row)) : [...others, saved]
}

/* ==== THE COLOUR AND ITS CODE ==== */

/* The colour as the master spells it, or, for a new one, in Title Case as the master's colours are (Sage Leaf Green). */
export function colourAsKept(typed: string, skus: MasterRow[]): { name: string; isNew: boolean } {
  const name = typed.trim().replace(/\s+/g, ' ')
  /* a colour of the master may hold two spaces, which nobody sees */
  const known = skus.find((row) => sameWords(wordsIn(row, 'colour').replace(/\s+/g, ' '), name))
  if (known) return { name: wordsIn(known, 'colour'), isNew: false }
  return { name: name.toLowerCase().replace(/(^|[\s\-/(])([a-z])/g, (_, before: string, letter: string) => before + letter.toUpperCase()), isNew: name !== '' }
}

/* The typed colour code once the colour's name is typed on or corrected: it stays, as "Sage Mist" passes through "Sage", another colour.
 * Emptying the name starts a new colour. */
export const codeAfterNaming = (name: string, typedCode: string | null): string | null => (name.trim() === '' ? null : typedCode)

/* The code most of this colour's SKUs carry in the brand, or blank. */
export function codeOfColour(colour: string, brand: string, skus: MasterRow[], bases: MasterRow[]): string {
  const known = new Set(bases.map((row) => skuKey(wordsIn(row, 'base'))))
  const count = new Map<string, number>()
  for (const row of colourSkusOfBrand(skus, brand)) {
    if (!sameWords(wordsIn(row, 'colour'), colour)) continue
    const parts = partsOfSku(wordsIn(row, 'sku'))
    if (parts && known.has(parts.base)) count.set(parts.code, (count.get(parts.code) ?? 0) + 1)
  }
  return [...count].sort((a, b) => b[1] - a[1])[0]?.[0] ?? ''
}

/* A code the colour has only under a base code that is not offered, such as another pack's, with a SKU that has it. It is shown and not filled
 * in: Multi Colored's 371 is its colour code, but the 4 of RCNBMIX-4 is a pack. */
export function codeElsewhere(colour: string, brand: string, skus: MasterRow[]): { code: string; sku: string } | undefined {
  const code = codeOfColour(colour, brand, skus, provenBases(skusOfBrand(skus, brand)).map(({ row }) => row))
  const row = code && colourSkusOfBrand(skus, brand).find((one) => sameWords(wordsIn(one, 'colour'), colour) && partsOfSku(wordsIn(one, 'sku'))?.code === code)
  return row ? { code, sku: wordsIn(row, 'sku') } : undefined
}

/* The other colours of this brand whose SKUs already carry this code: two colours under one code would share SKUs. */
export const otherColoursWithCode = (code: string, colour: string, brand: string, skus: MasterRow[]): string[] =>
  (coloursByCode(brand, skus).get(Number(code)) ?? []).filter((name) => !sameWords(name, colour))

/* A colour may not be given a code that is another colour's (Ravi, 25 Dec). One that has SKUs under the code already may go on with it:
 * 199 colours of the master share theirs with another, and could get no new size otherwise. */
export function isCodeTaken(code: string, colour: string, brand: string, skus: MasterRow[]): boolean {
  return isHeldByOthers(coloursByCode(brand, skus).get(Number(code)) ?? [], colour)
}
export const isHeldByOthers = (colours: string[], colour: string): boolean => colours.length > 0 && !colours.some((name) => sameWords(name, colour))

/* The colours under each colour code of a brand; 007 and 7 are one code. */
export function coloursByCode(brand: string, skus: MasterRow[]): Map<number, string[]> {
  const byCode = new Map<number, string[]>()
  for (const row of colourSkusOfBrand(skus, brand)) {
    const code = partsOfSku(wordsIn(row, 'sku'))?.code
    if (!code) continue
    const colours = byCode.get(Number(code)) ?? [], colour = wordsIn(row, 'colour') || 'no colour'
    if (!colours.includes(colour)) byCode.set(Number(code), [...colours, colour])
  }
  return byCode
}
/* "A, B, C and 2 more" */
export const someOf = (colours: string[]): string => colours.slice(0, 3).join(', ') + (colours.length > 3 ? ` and ${colours.length - 3} more` : '')

/* ==== THE SKUS OF THE COLOUR ==== */

/* `new` can be made; `have` is in the master already; `hasOther` means the colour has this product under another code, its `owner`;
 * `taken` is another colour's SKU; `twice` is given by two base codes. */
export type SkuLine = { base: MasterRow; sku: string; state: 'new' | 'have' | 'hasOther' | 'taken' | 'twice'; owner: string; copyFrom?: MasterRow }

export function skuLinesFor({ colour, code, brand, skus, bases }: { colour: string; code: string; brand: string; skus: MasterRow[]; bases: MasterRow[] }): SkuLine[] {
  const inMaster = new Map(skus.map((row) => [skuKey(wordsIn(row, 'sku')), row]))
  const ofBrand = skusOfBrand(skus, brand)
  const brandInUse = skusInUseFirst(ofBrand), sourceFor = copySourceFinder(brandInUse)
  const ofColour = colourSkusOfBrand(skus, brand).filter((row) => colour !== '' && sameWords(wordsIn(row, 'colour'), colour))
  const otherSkuOf = otherSkuFinder(coloursProducts(ofColour, ofBrand, bases), bases, brandInUse.byBase)
  const seen = new Set<string>()
  return bases.map((base) => {
    const sku = colourCodeProblem(code) ? '' : skuFromBase(wordsIn(base, 'base'), code)
    const existing = inMaster.get(sku)
    const copyFrom = sourceFor(base)
    if (existing) {
      const owner = wordsIn(existing, 'colour')
      return { base, sku, owner, copyFrom, state: sameWords(owner, colour) ? 'have' : 'taken' }
    }
    const otherSku = otherSkuOf(base)
    if (sku !== '' && otherSku) return { base, sku, owner: otherSku, copyFrom, state: 'hasOther' }
    const state = sku !== '' && seen.has(sku) ? 'twice' : 'new'
    seen.add(sku)
    return { base, sku, owner: '', copyFrom, state }
  })
}

/* An order SKU answered Custom Yes counts as the colour's own product only when its SKU follows a base code: CUST-1045 was never the colour's normal SKU. */
function coloursProducts(ofColour: MasterRow[], ofBrand: MasterRow[], bases: MasterRow[]): MasterRow[] {
  if (!ofColour.some(isCustomSku)) return ofColour
  const known = new Set([...bases, ...provenBases(ofBrand).map(({ row }) => row)].map((row) => skuKey(wordsIn(row, 'base'))))
  return ofColour.filter((row) => !isCustomSku(row) || known.has(partsOfSku(wordsIn(row, 'sku'))?.base ?? ''))
}

/* The SKU the colour already has for a base code: a slip such as 372 for 327 would make the whole set again (24 Dec). It is found by
 * the base code, else by the product where that has one base code only; a product with several, such as packs of 2 and 4, may lack one.
 * A SKU of the product in another pack than the base code is for does not count. */
function otherSkuFinder(ofColour: MasterRow[], bases: MasterRow[], brandByBase: Map<string, MasterRow[]>): (base: MasterRow) => string | undefined {
  const { byBase, ofProduct } = skusInUseFirst(ofColour)
  const isOnlyBase = (base: MasterRow) => productOf(base) !== '' && bases.filter((b) => productOf(b) === productOf(base)).length === 1
  return (base) => {
    const key = skuKey(wordsIn(base, 'base')), { pack } = mostUsedPack(brandByBase.get(key) ?? [])
    const isSamePack = (row: MasterRow) => pack === '' || ['', pack].includes(wordsIn(row, 'packOf'))
    const found = byBase.get(key)?.[0] ?? (isOnlyBase(base) ? ofProduct(productOf(base)).find(isSamePack) : undefined)
    return found && wordsIn(found, 'sku')
  }
}

/* The SKU to copy cloth, packing and accessories from: one of the same base code, else of the same product. SKUs in use come first, then those
 * of the base code's own product, then those in its usual pack: one SKU filed under a wrong size or pack must not hand that on to every new colour. */
function copySourceFinder({ byBase, ofProduct }: InUseFirst): (base: MasterRow) => MasterRow | undefined {
  return (base) => {
    const made = byBase.get(skuKey(wordsIn(base, 'base')))
    if (!made) return ofProduct(productOf(base))[0]
    const { pack } = mostUsedPack(made.filter((row) => productOf(row) === productOf(base)))
    const inUse = made.filter((row) => row.isActive === made[0].isActive), sameProduct = inUse.filter((row) => productOf(row) === productOf(base))
    return sameProduct.find((row) => wordsIn(row, 'packOf') === pack) ?? sameProduct[0] ?? made[0]
  }
}

/* Finding the product of thousands of SKUs is slow while someone types, so those of one product are looked up only when asked for. */
type InUseFirst = { byBase: Map<string, MasterRow[]>; ofProduct: (product: string) => MasterRow[] }
function skusInUseFirst(skus: MasterRow[]): InUseFirst {
  const sorted = [...skus].sort((a, b) => Number(b.isActive) - Number(a.isActive)), byBase = new Map<string, MasterRow[]>()
  for (const row of sorted) {
    const base = partsOfSku(wordsIn(row, 'sku'))?.base
    if (base) byBase.set(base, byBase.get(base) ?? []).get(base)!.push(row)
  }
  return { byBase, ofProduct: (product) => (product === '' ? [] : sorted.filter((row) => productOf(row) === product)) }
}

/* These belong to the other colour alone: its listings, its sales bucket, its design and printer. Its pictures and the colours of its ruffle, piping and zip are left behind too. */
const isCopied = (key: string) => !isOwnToSku(key)

/* The new SKUs as master rows, each in use, with everything it shares with the SKU it is copied from. */
export function newSkuRows(lines: SkuLine[], { master, colour, brand }: { master: Master; colour: string; brand: string }, makeId = newRowId): MasterRow[] {
  const blank = blankRow(master)
  return lines.filter((line) => line.state === 'new' && line.sku !== '').map(({ base, sku, copyFrom }) => ({
    id: makeId(),
    isActive: true,
    values: {
      ...blank.values,
      ...(copyFrom ? { ...Object.fromEntries(Object.entries(copyFrom.values).filter(([key]) => isCopied(key))), skuKind: kindInCopy(copyFrom) } : { cuttingRequired: true }),
      sku, colour, brand, baseCode: wordsIn(base, 'base'),
      articleType: wordsIn(base, 'articleType'), subtype: wordsIn(base, 'subtype'), size: wordsIn(base, 'size'),
    },
    accessories: (copyFrom?.accessories ?? []).map((line) => ({ ...line, colour: '' })),
    pictures: [],
  }))
}
