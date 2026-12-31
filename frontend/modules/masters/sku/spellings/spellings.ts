/*
 * The same word written in two ways in the SKU master, such as "18x18" and "18X18", which splits one
 * product into two in every filter and recipe (found 24 Dec). The most used spelling stands first; a
 * person decides which one stays.
 *
 * Errors: nothing throws, and nothing is changed until someone picks a spelling.
 */
import type { MasterRow } from '../../shared/masterShape.ts'
import type { RowSave } from '../../shared/changes/rowChanges.ts'
import { sameSpelling } from '../../recipe/recipes.ts'

export type SpellingGroup = { key: string; label: string; spellings: { value: string; count: number }[] }

const FIELDS: [key: string, label: string][] = [
  ['articleType', 'Category'], ['subtype', 'Sub category'], ['colour', 'Colour'], ['size', 'Size'], ['fabric', 'Fabric 1'], ['maker', 'Made by'],
]

export function spellingGroups(rows: MasterRow[]): SpellingGroup[] {
  return FIELDS.flatMap(([key, label]) => {
    const counts = new Map<string, number>()
    for (const row of rows) {
      const word = wordIn(row, key)
      if (row.isActive && word !== '') counts.set(word, (counts.get(word) ?? 0) + 1)
    }
    const alike = new Map<string, { value: string; count: number }[]>()
    for (const [value, count] of counts) {
      const same = sameSpelling(value)
      alike.set(same, [...(alike.get(same) ?? []), { value, count }])
    }
    return [...alike.values()].filter((spellings) => spellings.length > 1)
      .map((spellings) => ({ key, label, spellings: spellings.sort((a, b) => b.count - a.count || a.value.localeCompare(b.value)) }))
  })
}

/* Every row of the group written the chosen way, inactive ones too, so the word does not come back with them. */
export function writtenAlike(rows: MasterRow[], { key }: SpellingGroup, chosen: string): RowSave {
  const isOtherSpelling = (word: string) => word !== chosen && sameSpelling(word) === sameSpelling(chosen)
  return { put: rows.filter((row) => isOtherSpelling(wordIn(row, key))).map((row) => ({ ...row, values: { ...row.values, [key]: chosen } })), remove: [] }
}

const wordIn = (row: MasterRow, key: string) => String(row.values[key] ?? '').trim()
