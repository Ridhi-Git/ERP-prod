/*
 * A SKU nobody has yet, for a product and a colour (Ravi, 25 Dec: "add the free sku code suggestion too").
 * The base code of the product in its pack and the code of the colour make it; a new colour gets the next number of
 * the brand's own colour codes. Bulk edit offers it on the New SKUs sheet, SKU codes for a whole colour.
 *
 * Errors: nothing here throws or saves. What cannot be offered comes back as a sentence saying why, and
 * no number is made up where the brand has no colour codes to follow.
 */
import type { MasterRow } from '../../shared/masterShape.ts'
import { productOf } from '../../recipe/recipes.ts'
import { isCustomSku } from '../skuMaster.ts'
import { CUSTOM_KEY, SKU_BRANDS } from '../shops/shops.ts'
import { BASE_CODES, baseCodesFor, codeOfColour, colourCodeProblem, coloursByCode, colourSkusOfBrand, isHeldByOthers, isOfBrand, mostUsedPack, offeredBrand, otherColoursWithCode, partsOfSku, provenBases, sameWords, skuFromBase, skusOfBrand, someOf, HOME_BRAND, wordsIn } from './skuCodes.ts'

/* ==== THE NEXT COLOUR CODE ==== */

/* A brand counts its colours up one by one, with a few far-off numbers beside (1970, 10001). A number belongs to the count when
 * most of the ten up to it are used too. */
const NEIGHBOURS = 10
const USED_NEIGHBOURS = 5

/* The number after the brand's last colour, written as wide as that one (CPC's 067 gives 068), or blank when it has no count to follow.
 * `alsoUsed` are codes given out but not in the master yet. */
export function nextFreeColourCode({ brand, skus, bases, alsoUsed = [] }: { brand: string; skus: MasterRow[]; bases: MasterRow[]; alsoUsed?: string[] }): string {
  const codesOf = (rows: MasterRow[]) => rows.flatMap((row) => partsOfSku(wordsIn(row, 'sku'))?.code ?? [])
  const codes = codesOf(skusOfBrand(skus, brand))
  const heldCodes = codesOf(colourSkusOfBrand(skus, brand))
  const used = new Set(codes.map(Number)), last = lastOfCount(used)
  if (last === undefined) return ''
  const width = Math.max(...codes.filter((code) => Number(code) === last).map((code) => code.length))
  const givenOut = new Set([...used, ...[...heldCodes, ...alsoUsed].map(Number)])
  const inMaster = new Set(skus.map((row) => wordsIn(row, 'sku').toUpperCase()))
  const written = (code: number) => String(code).padStart(width, '0')
  const isFree = (code: number) => !givenOut.has(code) && bases.every((base) => !inMaster.has(skuFromBase(wordsIn(base, 'base'), written(code))))
  let next = last + 1
  while (!isFree(next)) next++
  return written(next)
}

function lastOfCount(used: Set<number>): number | undefined {
  const usedUpTo = (code: number) => Array.from({ length: NEIGHBOURS }, (_, back) => code - back).filter((near) => used.has(near)).length
  return [...used].sort((a, b) => b - a).find((code) => usedUpTo(code) >= USED_NEIGHBOURS)
}

/* ==== THE BASE CODE OF A PRODUCT IN ITS PACK ==== */

/* `pack` is what most of its SKUs say in Pack of, or blank when none says it; `count` is how many do. */
type PackBase = { row: MasterRow; product: string; pack: string; count: number; isKept: boolean }

/* Every base code of a brand. SKU codes shows one per product; here napkins in 4 and in 12 must not be mixed up, as each pack has a code
 * of its own. Those typed or uploaded come first; a product taken off that list stays off. */
function packBasesOf(brand: string, skus: MasterRow[], keptBases: MasterRow[]): PackBase[] {
  const own = keptBases.filter((row) => isOfBrand(row, brand)), kept = own.filter((row) => row.isActive)
  const takenOff = new Set(own.filter((row) => !row.isActive).map(productOf))
  const proven = provenBases(skusOfBrand(skus, brand)).map(({ row, skus: made }) => ({ row, product: productOf(row), ...mostUsedPack(made), isKept: false, skuCount: made.length }))
  const provenAs = (base: MasterRow) => proven.find(({ row }) => sameWords(wordsIn(row, 'base'), wordsIn(base, 'base')))
  /* A new base code typed over the one SKU codes shows stands for the same pack, and that one is no longer offered. */
  const replacedBy = (base: MasterRow) => {
    const isOnlyNewOne = kept.filter((row) => productOf(row) === productOf(base) && !provenAs(row)).length === 1
    return isOnlyNewOne && !provenAs(base) ? proven.filter(({ product }) => product === productOf(base)).sort((a, b) => b.skuCount - a.skuCount)[0] : undefined
  }
  const notOffered = new Set(kept.flatMap((base) => provenAs(base) ?? replacedBy(base) ?? []))
  return [
    ...kept.map((row) => {
      const { pack, count } = provenAs(row) ?? replacedBy(row) ?? mostUsedPack([])
      return { row, product: productOf(row), pack, count, isKept: true }
    }),
    ...proven.filter((base) => !notOffered.has(base) && !takenOff.has(base.product)),
  ]
}

/* The base code for a pack. One whose pack nobody wrote down is used only when it is the product's only one: it may be of another pack. */
function baseForPack(bases: PackBase[], pack: string): PackBase | undefined {
  const [best] = bases.filter((base) => base.pack === pack).sort((a, b) => Number(b.isKept) - Number(a.isKept) || b.count - a.count)
  return best?.pack ? best : bases.length === 1 && bases[0].pack === '' ? bases[0] : undefined
}

/* ==== ONE FREE SKU ==== */

/* the words of one row of the New SKUs sheet, by the master's box names */
export type SheetBoxes = Record<string, string>
export type FreeSku = { say: string; better?: string }
type Brand = { name: string; skus: MasterRow[]; bases: MasterRow[]; packBases: PackBase[] }

/* A brand's base codes are worked out once, as they are asked for again and again while the sheet is open. */
function brandFinder(skus: MasterRow[], keptBases: MasterRow[]): (name: string) => Brand {
  const byName = new Map<string, Brand>()
  return (name) => {
    const brand = byName.get(name) ?? { name, skus, bases: baseCodesFor(name, skus, keptBases), packBases: packBasesOf(name, skus, keptBases) }
    byName.set(name, brand)
    return brand
  }
}

/* Gives the free SKU of a row, looking at the other rows of the sheet too: one new colour keeps one code, and two do not share one. */
export function freeSkuFinder(skus: MasterRow[], keptBases: MasterRow[]): (row: SheetBoxes, others: SheetBoxes[]) => FreeSku {
  const inMaster = new Map(skus.map((row) => [wordsIn(row, 'sku').toUpperCase(), row]))
  const brandNamed = brandFinder(skus, keptBases)

  return (row, others) => {
    if (isCustomSku(asRow(row))) return { say: 'A custom order takes no colour code of the brand. Type its own SKU, such as TC-CUST-260820-09.' }
    const missing = PRODUCT_AND_COLOUR.filter(({ key }) => !row[key]?.trim()).map(({ label }) => label)
    if (missing.length > 0) return askFor(missing)
    const brand = brandNamed(brandOf(row)), product = productOf(asRow(row)), colour = row.colour.trim()
    const bases = brand.packBases.filter((base) => base.product === product), packs = new Set(bases.map((base) => base.pack))
    const typedPack = row.packOf?.trim() ?? ''
    if (typedPack === '' && packs.size > 1) return askFor(['Pack of'])

    const pack = typedPack || bases[0]?.pack || ''
    const base = baseForPack(bases, pack)
    if (!base) return { say: noBaseCode(brand.name, row, { hasOthers: bases.length > 0, pack }) }
    const own = skuOfColour(brand, { colour, product, pack })
    if (own) return { say: `${colour} already has this product: SKU ${own}.` }

    const sheetRows = others.filter((other) => sameWords(brandOf(other), brand.name) && mayHoldCode(other, brand))
    const knownCode = codeInMaster(colour, brand) || codeOnSheet(row, brand, sheetRows.filter((other) => !inMaster.has((other.sku ?? '').trim().toUpperCase())))
    const code = knownCode || nextFreeColourCode({ brand: brand.name, skus, bases: brand.packBases.map((one) => one.row), alsoUsed: sheetRows.flatMap((other) => codeInSku(other.sku ?? '', brand) ?? []) })
    if (!code) return { say: `${brand.name} has no run of colour codes to follow, so no SKU is offered. Type one.` }
    const sku = skuFromBase(wordsIn(base.row, 'base'), code), taken = inMaster.get(sku)
    if (taken && sameWords(wordsIn(taken, 'colour'), colour)) return { say: `${colour} already has SKU ${sku}, as a pack of ${wordsIn(taken, 'packOf')}. Check Pack of.` }
    if (taken) return { say: `${colour} has the colour code ${code}, but SKU ${sku} belongs to ${wordsIn(taken, 'colour') || 'a SKU with no colour'}. Type another code.` }
    return { better: sku, say: knownCode ? `SKU ${sku} is free: ${colour} has the colour code ${code}.` : `SKU ${sku} is free: ${code} is the next colour code of ${brand.name}.` }
  }
}

const PRODUCT_AND_COLOUR = [...BASE_CODES.fields.filter(({ key }) => key !== 'base').map(({ key, label }) => ({ key, label })), { key: 'colour', label: 'Colour' }]
const askFor = (labels: string[]): FreeSku => ({ say: `Fill in ${inWords(labels)}, and a free SKU is offered here.` })
const inWords = (labels: string[]): string => (labels.length === 1 ? labels[0] : `${labels.slice(0, -1).join(', ')} and ${labels.at(-1)}`)
/* SKU codes keeps no pack beside a base code, so a pack without one cannot be put right there. */
function noBaseCode(brand: string, row: SheetBoxes, { hasOthers, pack }: { hasOthers: boolean; pack: string }): string {
  const product = `${row.articleType}, ${row.subtype}, ${row.size}`
  if (!hasOthers) return `${brand} has no base code for ${product}. Add it in SKU codes to be offered a free SKU here.`
  if (pack) return `${brand} has no base code for ${product} in a pack of ${pack}. Type a SKU.`
  return `${brand} has several base codes for ${product}, and the master does not say their packs. Type a SKU.`
}

/* a SKU with no brand is Ridhi's, as everywhere in SKU codes */
const brandOf = (row: SheetBoxes): string => {
  const typed = row.brand?.trim() || HOME_BRAND
  return offeredBrand(typed, SKU_BRANDS) ?? typed
}
/* "yes" typed small is the Yes the sheet will save */
const asRow = (row: SheetBoxes): MasterRow => {
  const custom = ['Yes', 'No'].find((answer) => sameWords(row[CUSTOM_KEY] ?? '', answer))
  return { id: '', isActive: true, values: custom ? { ...row, [CUSTOM_KEY]: custom } : row }
}
/* The number in an order's own SKU (CUST-1045) is the order's, not the colour's; one made from a base code still holds its colour code. */
const mayHoldCode = (row: SheetBoxes, brand: Brand): boolean => !isCustomSku(asRow(row)) || codeByBase(row.sku ?? '', brand) !== undefined

/* The SKU this colour has already for the product in this pack. One that does not say its pack counts too: better asked than made twice. */
function skuOfColour(brand: Brand, { colour, product, pack }: { colour: string; product: string; pack: string }): string | undefined {
  const isSamePack = (row: MasterRow) => pack === '' || ['', pack].includes(wordsIn(row, 'packOf'))
  const own = colourSkusOfBrand(brand.skus, brand.name).find((row) => sameWords(wordsIn(row, 'colour'), colour) && productOf(row) === product && isSamePack(row) && (!isCustomSku(row) || codeByBase(wordsIn(row, 'sku'), brand) !== undefined))
  return own && wordsIn(own, 'sku')
}

/* The colour's code as SKU codes shows it; a colour sold only in packs is known by those. */
const codeInMaster = (colour: string, brand: Brand): string =>
  codeOfColour(colour, brand.name, brand.skus, brand.bases) || codeOfColour(colour, brand.name, brand.skus, brand.packBases.map((base) => base.row))

/* The colour code in a SKU typed on the sheet. The brand's own base codes come first: some have a figure before the colour (R-PF-5X7-),
 * which cannot be told from the SKU alone. */
const codeInSku = (typed: string, brand: Brand): string | undefined => codeByBase(typed, brand) ?? partsOfSku(typed)?.code
function codeByBase(typed: string, brand: Brand): string | undefined {
  const sku = typed.trim().toUpperCase()
  const madeFromBase = brand.packBases.flatMap(({ row }) => {
    const [start, end] = skuFromBase(wordsIn(row, 'base'), PLACE).split(PLACE)
    const code = sku.startsWith(start) && sku.endsWith(end) ? sku.slice(start.length, sku.length - end.length) : ''
    return colourCodeProblem(code) ? [] : [{ code, fit: start.length + end.length }]
  })
  return madeFromBase.sort((a, b) => b.fit - a.fit)[0]?.code
}
const PLACE = '#' /* stands where the colour code goes; no SKU has it */

/* The code a new colour was given on another row of the sheet, or blank. Rows copied from another colour still carry that colour's code. It
 * belongs to the colour that has it on a SKU of its own, else to the first row, and never to a new colour when one of the master has it. */
function codeOnSheet(row: SheetBoxes, brand: Brand, others: SheetBoxes[]): string {
  const colour = row.colour.trim(), skuOf = (one: SheetBoxes) => (one.sku ?? '').trim().toUpperCase()
  const isCopied = (one: SheetBoxes) => [row, ...others].some((other) => skuOf(other) === skuOf(one) && !sameWords(other.colour ?? '', one.colour ?? ''))
  const ownerOf = new Map<number, { code: string; colour: string }>()
  for (const one of [...others.filter((other) => !isCopied(other)), ...others]) {
    const code = codeInSku(one.sku ?? '', brand)
    if (code && !ownerOf.has(Number(code))) ownerOf.set(Number(code), { code, colour: one.colour ?? '' })
  }
  const given = [...ownerOf.values()].filter((owner) => sameWords(owner.colour, colour)).map(({ code }) => code)
  return given.find((code) => otherColoursWithCode(code, colour, brand.name, brand.skus).length === 0) ?? ''
}

/* ==== A CODE THAT IS ANOTHER COLOUR'S ==== */

/* Says of each new row whose SKU carries another colour's code why it is refused (Ravi, 25 Dec), by the same rule as SKU codes. An earlier
 * row of the sheet gives its colour the code too. Only a SKU made from a base code of the brand is judged: in RCNBMIX-12 the 12 is the pack.
 * All rows come at once, as a pasted sheet can hold hundreds. */
export function usedCodeFinder(skus: MasterRow[], keptBases: MasterRow[]): (rows: SheetBoxes[]) => (string | undefined)[] {
  const inMaster = new Set(skus.map((row) => wordsIn(row, 'sku').toUpperCase()))
  const brandNamed = brandFinder(skus, keptBases)
  const heldIn = new Map<string, Map<number, string[]>>()
  const holdersOf = (brand: string) => {
    const holders = heldIn.get(brand) ?? coloursByCode(brand, skus)
    heldIn.set(brand, holders)
    return holders
  }

  return (rows) => {
    const onSheet = new Map<string, string>()
    return rows.map((row) => {
      const sku = row.sku?.trim() ?? '', colour = row.colour?.trim() ?? ''
      if (sku === '' || colour === '' || inMaster.has(sku.toUpperCase())) return undefined
      const brand = brandOf(row)
      /* an order SKU with a code of its own holds no colour code */
      const code = colourSkusOfBrand([asRow(row)], brand).length > 0 ? codeByBase(sku, brandNamed(brand)) : undefined
      if (!code) return undefined
      const holders = holdersOf(brand).get(Number(code)) ?? []
      if (isHeldByOthers(holders, colour)) return `Colour code ${code} is already used by ${someOf(holders)}.`
      const place = `${brand} ${Number(code)}`, first = onSheet.get(place)
      if (holders.length === 0 && first !== undefined && !sameWords(first, colour)) return `Colour code ${code} is given to ${first} higher up on this sheet.`
      if (first === undefined) onSheet.set(place, colour)
      return undefined
    })
  }
}

/* The same for the card of one new SKU, with the free SKU beside it. A SKU of the list may still have its colour's name put right. */
export function usedCodeOnCard(skus: MasterRow[]): (row: MasterRow) => string | undefined {
  const saysOf = usedCodeFinder(skus, []), freeSku = freeSkuFinder(skus, [])
  return (row) => {
    const boxes = Object.fromEntries(Object.entries(row.values).map(([key, value]) => [key, String(value ?? '')]))
    const [says] = saysOf([boxes])
    return says && `${says} ${freeSku(boxes, []).say.replace(' is offered here', ' is offered')}`
  }
}
