/*
 * The boxes of a SKU that go together, so Bulk edit can fill one from another (Ravi, 26 Dec: "does it also auto fill the
 * interrelated boxes"). What goes with what is read from the SKUs of the master: a box is offered only words that every like
 * SKU has. Fabric 1 and Printing type are left out on purpose, as one design comes in several of each.
 *
 * Errors: nothing throws or saves. Where like SKUs differ, or there are too few of them, nothing is offered and the box stays blank.
 */
import { sameSpelling } from '../../recipe/recipes.ts'
import type { SheetBoxes } from '../sku-codes/freeSkus.ts'

/* `to` is filled from the SKUs that are alike in all of `from`. */
type Link = {
  to: string
  from: string[]
  /* a blank may mean the SKU has none, so every like SKU must have one; elsewhere a blank only says nobody has filled it in */
  mayBeNone?: boolean
  /* the row says this in another way (packed in a box, not a polybag): such a like SKU does not agree, and such a row is offered nothing */
  isOtherwise?: (row: SheetBoxes) => boolean
  /* the boxes that say so: typed last, they count too */
  otherwiseIn?: string[]
  /* filled only once this box is, and also when it is typed last */
  needs?: string
  /* a figure means nothing without its unit: like SKUs must have the same one, and the row no other */
  unit?: string
}

/* A sub category of the same name may stand under two categories, so the category counts too. */
const SAME_SUBTYPE = ['articleType', 'subtype']
const SAME_PRODUCT = [...SAME_SUBTYPE, 'size']
const SAME_PACK = [...SAME_PRODUCT, 'packOf']
const isInBox = (row: SheetBoxes): boolean => wordsIn(row, 'box') === 'Yes' || !isBlankIn(row, 'boxSize')
const isWithoutBox = (row: SheetBoxes): boolean => wordsIn(row, 'box') === 'No' || !isBlankIn(row, 'polybagType') || !isBlankIn(row, 'polybagSize')
const wordsIn = (row: SheetBoxes, key: string): string => String(row[key] ?? '').trim()
/* A SKU said to have no zip or filler is offered nothing of it, and does not agree with those that have one (Ravi, 28 Dec). */
const unlessNo = (answerKey: string): Pick<Link, 'isOtherwise' | 'otherwiseIn'> => ({ isOtherwise: (row) => wordsIn(row, answerKey) === 'No', otherwiseIn: [answerKey] })
const LINKS: Link[] = [
  { to: 'articleType', from: ['subtype'] },
  { to: 'maker', from: SAME_SUBTYPE },
  { to: 'printer', from: ['colour'] },
  { to: 'consumption', from: SAME_PACK },
  { to: 'fabric2Use', from: SAME_PRODUCT, needs: 'fabric2' },
  { to: 'fabric3Use', from: SAME_PRODUCT, needs: 'fabric3' },
  { to: 'zipLength', from: SAME_PRODUCT, mayBeNone: true, ...unlessNo('zipThere') },
  { to: 'zipCount', from: ['zipLength'], ...unlessNo('zipThere') },
  { to: 'fillerUse', from: SAME_PRODUCT, mayBeNone: true, unit: 'fillerUnit', ...unlessNo('fillerThere') },
  { to: 'fillerUnit', from: [...SAME_PRODUCT, 'fillerUse'], mayBeNone: true, ...unlessNo('fillerThere') },
  { to: 'polybagSize', from: SAME_PACK, isOtherwise: isInBox, otherwiseIn: ['box', 'boxSize'] },
  { to: 'boxSize', from: SAME_PACK, isOtherwise: isWithoutBox, otherwiseIn: ['box', 'polybagType', 'polybagSize'] },
]
/* One SKU alone may be a slip. */
const ENOUGH_SKUS = 2

const isBlankIn = (row: SheetBoxes, key: string): boolean => wordsIn(row, key) === ''

/* What the other boxes of a row should say, by column key, when `typedKeys` have just been typed in: blank where like SKUs have nothing to offer,
 * so that a box the sheet filled for the size before is not left standing. The master is read through once, the first time it is asked. */
export function linkedWordsOf(skus: SheetBoxes[]): (row: SheetBoxes, typedKeys: string[]) => Record<string, string> {
  let agreed: Map<Link, Map<string, Said>> | undefined
  return (row, typedKeys) => {
    agreed ??= new Map(LINKS.map((link) => [link, agreedWords(link, skus)]))
    const touched = LINKS.filter((link) => [...link.from, ...(link.otherwiseIn ?? []), link.needs].some((key) => key !== undefined && typedKeys.includes(key)))
    const offered = (link: Link): string => {
      const said = isOpen(link, row) ? agreed!.get(link)!.get(likenessOf(link, row)) : undefined
      return said && isInUnit(link, row, said) ? said.words : ''
    }
    return Object.fromEntries(touched.map((link) => [link.to, offered(link)]))
  }
}

const isOpen = ({ needs, isOtherwise }: Link, row: SheetBoxes): boolean => (!needs || !isBlankIn(row, needs)) && !isOtherwise?.(row)
/* 450 of like SKUs in g must not stand beside a kg of this row. */
const isInUnit = ({ unit }: Link, row: SheetBoxes, said: Said): boolean => !unit || isBlankIn(row, unit) || wordsIn(row, unit) === said.unit

/* What makes two SKUs alike for this link, or blank when the row does not say all of it. */
const likenessOf = ({ from }: Link, row: SheetBoxes): string => (from.some((key) => isBlankIn(row, key)) ? '' : from.map((key) => sameSpelling(wordsIn(row, key))).join('\n'))

/* The words that all SKUs of one likeness have. */
function agreedWords(link: Link, skus: SheetBoxes[]): Map<string, Said> {
  const saidBy = new Map<string, Said[]>()
  for (const sku of skus) {
    const likeness = likenessOf(link, sku), isOtherwise = Boolean(link.isOtherwise?.(sku))
    if (likeness === '' || !(link.mayBeNone || isOtherwise || !isBlankIn(sku, link.to))) continue
    const said = saidBy.get(likeness) ?? []
    said.push(isOtherwise ? NOTHING_SAID : { words: wordsIn(sku, link.to), unit: link.unit ? wordsIn(sku, link.unit) : '' })
    saidBy.set(likeness, said)
  }
  return new Map([...saidBy].filter(([, said]) => isAgreed(said)).map(([likeness, said]) => [likeness, { words: mostUsed(said.map(({ words }) => words)), unit: said[0].unit }]))
}
type Said = { words: string; unit: string }
const NOTHING_SAID: Said = { words: '', unit: '' }
const isAgreed = (said: Said[]): boolean =>
  said.length >= ENOUGH_SKUS && said[0].words !== '' && said.every(({ words, unit }) => sameSpelling(words) === sameSpelling(said[0].words) && unit === said[0].unit)

/* "CANVAS" and "Canvas" are one word: the spelling most SKUs have. */
function mostUsed(said: string[]): string {
  const counts = new Map<string, number>()
  for (const words of said) counts.set(words, (counts.get(words) ?? 0) + 1)
  return [...counts].reduce((most, next) => (next[1] > most[1] ? next : most))[0]
}
