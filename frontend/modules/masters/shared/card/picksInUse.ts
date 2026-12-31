/*
 * Drop-downs that offer the words typed so far, such as the platforms our shops are on or a process type used once
 * (Ravi, 26 and 28 Dec), so the same thing is not typed a second way and counted as two.
 *
 * Errors: nothing throws; a box nobody has filled in offers only "Others…".
 */
import type { Master, MasterRow } from '../masterShape.ts'
import { sameSpelling } from '../../recipe/recipes.ts'
import { isWordMissing } from '../accessories/othersWord.ts'

/* Every word these boxes hold, in the order of the rows; the ones that differ only in capitals or spaces once. */
export function wordsUsedIn(rows: MasterRow[], keys: string[], startingWith: string[] = []): string[] {
  const wordOf = new Map(startingWith.map((word) => [sameSpelling(word), word]))
  for (const word of rows.flatMap(({ values }) => keys.map((key) => String(values[key] ?? '').trim()))) {
    if (word !== '' && !isWordMissing(word) && !wordOf.has(sameSpelling(word))) wordOf.set(sameSpelling(word), word)
  }
  return [...wordOf.values()]
}

export const withPicksFor = (master: Master, keys: string[], picks: string[]): Master =>
  ({ ...master, fields: master.fields.map((field) => (keys.includes(field.key) ? { ...field, picks } : field)) })
