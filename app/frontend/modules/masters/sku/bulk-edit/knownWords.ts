/*
 * The words the master already uses in a column (its fabrics, sizes, colours), so Bulk edit can offer
 * them while someone types and ask about a word that looks like a slip of one of them (Ravi, 24 Dec:
 * "does it help in fixing", "does it also auto recommend according to the column").
 *
 * A figure is never a slip of another figure: Sheeting 62 and Sheeting 72 are two cloths.
 *
 * Errors: nothing throws, and nothing is refused. A doubt is a question, as a new cloth or colour is
 * also a word the master does not have.
 */
import { sameSpelling } from '../../recipe/recipes.ts'

export type WordDoubt = { say: string; better?: string }
export type KnownWords = {
  /* one spelling of each word, the most used first */
  inUse: string[]
  /* what to ask about words typed in this column, or undefined when there is nothing to ask */
  doubtOf: (typed: string) => WordDoubt | undefined
}
type Word = { spelling: string; same: string; count: number; letters: Letters }

/* A word this rare, beside one like it used this many times more, is an old slip: it is not offered. */
const RARE = 3
const TIMES_MORE = 10
/* Fewer SKUs than this, and a word may be a slip itself: it is never put in place of what someone typed. */
const WELL_USED = 10

export function knownWordsOf(values: string[], { hasFewNewWords = false } = {}): KnownWords {
  const words = wordsByUse(values)
  const inUse = words.filter((word) => !isOldSlip(word, words))
  const known = new Map(inUse.map((word) => [word.same, word.spelling]))
  const doubtAbout = (typed: string): WordDoubt | undefined => {
    const usual = known.get(sameSpelling(typed))
    if (usual !== undefined) return withPlainX(usual) === withPlainX(typed) ? undefined : { say: `Usually written “${usual}”.`, better: usual }
    const meant = closestTo(typed, inUse)
    if (meant && meant.count < WELL_USED) return { say: `Close to “${meant.spelling}”, which few SKUs have. Check which is right.` }
    if (meant) return { say: `Did you mean “${meant.spelling}”?`, better: meant.spelling }
    return hasFewNewWords && inUse.length > 0 ? { say: `No SKU has “${typed}” here yet. Check the spelling, or keep it if it is new.` } : undefined
  }
  return { inUse: inUse.map((word) => word.spelling), doubtOf: answeredOnce(doubtAbout) }
}

/* Old sizes have the × of a print shop, which no keyboard has; 72x72 needs no question. */
const withPlainX = (text: string) => text.replaceAll('×', 'x')

/* The sheet asks again each time it draws a cell, and comparing with hundreds of colours each time would slow the scrolling. */
function answeredOnce(doubtAbout: (typed: string) => WordDoubt | undefined) {
  const answers = new Map<string, WordDoubt | undefined>()
  return (typed: string) => {
    if (!answers.has(typed)) answers.set(typed, doubtAbout(typed))
    return answers.get(typed)
  }
}

/* "CANVAS" and "Canvas" are one word, in the spelling most SKUs have. */
function wordsByUse(values: string[]): Word[] {
  const spellings = new Map<string, number>()
  for (const value of values.map((v) => v.trim()).filter(Boolean)) spellings.set(value, (spellings.get(value) ?? 0) + 1)
  const words = new Map<string, Word>()
  for (const [spelling, count] of [...spellings].sort(([a, x], [b, y]) => y - x || a.localeCompare(b))) {
    const same = sameSpelling(spelling)
    const usual = words.get(same)
    words.set(same, { spelling: usual?.spelling ?? spelling, same, count: count + (usual?.count ?? 0), letters: usual?.letters ?? lettersOf(same) })
  }
  return [...words.values()].sort((a, b) => b.count - a.count)
}

const isOldSlip = (word: Word, words: Word[]): boolean =>
  word.count <= RARE && words.some((other) => other.count >= word.count * TIMES_MORE && lettersApart(word.letters, other.letters) !== undefined)

function closestTo(typed: string, words: Word[]): Word | undefined {
  const letters = lettersOf(sameSpelling(typed))
  let closest: { word: Word; apart: number } | undefined
  for (const word of words) {
    const apart = lettersApart(letters, word.letters)
    if (apart !== undefined && (!closest || apart < closest.apart)) closest = { word, apart }
  }
  return closest?.word
}

/* ==== HOW FAR APART TWO WORDS ARE ==== */

const SHORT_TEXT = 5 /* "Red" and "Rad" say too little to tell a slip from another word */
const LONG_WORD = 7

/* A text taken apart once, as it is compared with hundreds of others. */
type Letters = { figures: string; run: string; parts: string[] }
function lettersOf(same: string): Letters {
  return {
    figures: (same.match(/\d+(?:\.\d+)?/g) ?? []).join(' ') /* with its decimals: 14x10.5 is not 14x10x5 */,
    run: same.replaceAll(' ', '') /* "Sheeting72" is no further away than "Sheeting 72" */,
    parts: same.split(' '),
  }
}

/* How many letters were missed, added, changed or swapped, or undefined when the two are simply different words. */
function lettersApart(a: Letters, b: Letters): number | undefined {
  if (a.figures !== b.figures) return undefined
  const apart = editsWithin(1, a.run, b.run)
  if (apart === 0) return 0 /* only a space is missing: 16in is 16 in, however short */
  if (apart !== undefined) return Math.min(a.run.length, b.run.length) >= SHORT_TEXT ? apart : undefined
  if (a.parts.length !== b.parts.length) return undefined
  const partsApart = a.parts.map((part, i) => editsWithin(slipsAllowed(part, b.parts[i]), part, b.parts[i]))
  return partsApart.reduce<number | undefined>((sum, part) => (sum === undefined || part === undefined ? undefined : sum + part), 0)
}

function slipsAllowed(a: string, b: string): number {
  const length = Math.min(a.length, b.length)
  if (length >= LONG_WORD) return 2
  return length >= SHORT_TEXT ? 1 : 0
}

/* The fewest single-letter slips that turn one text into the other, or undefined past the limit; two neighbours swapped ("Sheeitng") are
 * one slip. It stops as soon as the limit is passed: a pasted column of long new names is compared with every word in use. */
function editsWithin(limit: number, a: string, b: string): number | undefined {
  if (Math.abs(a.length - b.length) > limit) return undefined
  let beforeLast: number[] = []
  let last = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const now = [i]
    for (let j = 1; j <= b.length; j++) {
      const isSame = a[i - 1] === b[j - 1]
      now[j] = Math.min(last[j] + 1, now[j - 1] + 1, last[j - 1] + (isSame ? 0 : 1))
      const isSwap = i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]
      if (isSwap) now[j] = Math.min(now[j], beforeLast[j - 2] + 1)
    }
    const isPastLimit = now.every((edits) => edits > limit) && last.every((edits) => edits > limit)
    if (isPastLimit) return undefined
    beforeLast = last
    last = now
  }
  return last[b.length] <= limit ? last[b.length] : undefined
}
