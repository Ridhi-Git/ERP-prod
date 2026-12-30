/*
 * The old Masters page's lists of words (Ravi, 30 Dec: the new pages have every list the live page has): article types and
 * subtypes, colours, sizes, fabric types, pack of, employment types and departments. Inside the ERP only, as that is where they are
 * kept. Each is a code and a name; a row is retired (made inactive), never deleted.
 *
 * Errors: nothing throws. What a list needs from another one that is not up leaves that drop-down or count empty.
 */
import { BriefcaseIcon, BuildingOfficeIcon, CubeIcon, Square2StackIcon, SwatchIcon, TagIcon, ArrowsPointingOutIcon, Squares2X2Icon } from '@heroicons/react/24/outline'
import type { Master, MasterField, MasterRow, MasterWorkedColumn } from '../shared/masterShape.ts'
import { aboveZero, choice, neverAGap, number, own, required, text, wide, yesNoStartingOn, inListOrder } from '../shared/masterShape.ts'
import { sameSpelling } from '../recipe/recipes.ts'
import { clothNamesOf } from '../shared/accessories/skuColumns.ts'

export const ARTICLE_TYPES_ID = 'article-type'
export const SUBTYPES_ID = 'article-subtype'
export const COLOURS_ID = 'colour'
export const SIZES_ID = 'size'
export const FABRIC_TYPES_ID = 'fabric-type'
export const PACKS_ID = 'pack-of'
export const EMPLOYMENT_TYPES_ID = 'employment-type'
export const DEPARTMENTS_ID = 'staff-department'

const words = (row: MasterRow, key: string): string => String(row.values[key] ?? '').trim()

/* how many SKUs a row is about; blank until the SKUs are up */
export const SKU_COUNT: MasterWorkedColumn = { key: 'skus', label: 'SKUs', value: (row) => (row.values.skus === undefined ? '' : Number(row.values.skus)) }

/* `singular` is what one row is called; `more` are the boxes besides the code and the name. */
type WordList = { id: string; name: string; singular: string; about: string; icon: Master['icon']; more?: MasterField[]; isCounted?: boolean }

const wordList = ({ id, name, singular, about, icon, more = [], isCounted }: WordList): Master => ({
  id, name, about, icon,
  addLabel: `New ${singular}`,
  searchHint: 'Search code or name',
  hasExcel: true,
  takesExcel: true,
  takesState: true,
  /* not `codeKey`: the old screen lets a code be typed over */
  rowKeyOf: ({ values }) => sameSpelling(values.code),
  rowNameOf: (row) => words(row, 'name') || words(row, 'code'),
  fields: [own(text('code', 'Code')), required(own(wide(text('name', 'Name')))), ...more],
  ...(isCounted && { workedColumns: [SKU_COUNT] }),
})

export const WORD_MASTERS = {
  articleTypes: wordList({ id: ARTICLE_TYPES_ID, name: 'Article types', singular: 'article type', icon: TagIcon, isCounted: true,
    about: 'What kind of thing it is: Tablecloth, Pillow Cover, Table Runner.' }),
  subtypes: wordList({ id: SUBTYPES_ID, name: 'Article subtypes', singular: 'article subtype', icon: Square2StackIcon, isCounted: true,
    about: 'The shape within a type. Belongs to one article type.', more: [required(choice('parent', 'Belongs to', []))] }),
  colours: wordList({ id: COLOURS_ID, name: 'Colours', singular: 'colour', icon: SwatchIcon, isCounted: true,
    about: 'Every print and colour name the factory uses, and whether it is printed.', more: [yesNoStartingOn('printed', 'Printed')] }),
  sizes: wordList({ id: SIZES_ID, name: 'Sizes', singular: 'size', icon: ArrowsPointingOutIcon, isCounted: true,
    about: 'Every size, written the way the SKUs write it.' }),
  fabricTypes: wordList({ id: FABRIC_TYPES_ID, name: 'Fabric types', singular: 'fabric type', icon: Squares2X2Icon, isCounted: true,
    about: 'Used by cutting and the SKU master. The width turns pieces into cloth.',
    more: [neverAGap(aboveZero(number('widthIn', 'Width (inches)'))), neverAGap(text('greige', 'Greige name'))] }),
  packs: wordList({ id: PACKS_ID, name: 'Pack of', singular: 'pack size', icon: CubeIcon, isCounted: true, about: 'How many pieces go in a pack.' }),
  employmentTypes: wordList({ id: EMPLOYMENT_TYPES_ID, name: 'Employment types', singular: 'employment type', icon: BriefcaseIcon,
    about: 'Drives the contractor or employee split in job work and payout.' }),
  departments: wordList({ id: DEPARTMENTS_ID, name: 'Departments', singular: 'department', icon: BuildingOfficeIcon, about: 'Used by the employee list.' }),
}

/* ==== WHAT THE OTHER PAGES TAKE FROM THESE LISTS ==== */

type RowsOf = Partial<Record<string, MasterRow[]>>

/* The names a list offers: its rows in use, by name, or by code where a row has none (the old forms accept either). */
export const namesInUse = (rows: MasterRow[] = []): string[] => inListOrder(rows.filter((row) => row.isActive).map((row) => words(row, 'name') || words(row, 'code')))

/* The words the SKU page's boxes offer, under the box they are for. */
export type SkuWords = { fabric: string[]; articleType: string[]; subtype: string[]; colour: string[]; size: string[] }
export const skuWordsOf = (rowsOf: RowsOf): SkuWords => ({
  fabric: namesInUse(rowsOf[FABRIC_TYPES_ID]), articleType: namesInUse(rowsOf[ARTICLE_TYPES_ID]), subtype: namesInUse(rowsOf[SUBTYPES_ID]),
  colour: namesInUse(rowsOf[COLOURS_ID]), size: namesInUse(rowsOf[SIZES_ID]),
})

/* A subtype points at its article type by the type's code. */
export function withParentChoices(master: Master, rowsOf: RowsOf): Master {
  if (master.id !== SUBTYPES_ID) return master
  const codes = inListOrder((rowsOf[ARTICLE_TYPES_ID] ?? []).filter((row) => row.isActive).map((row) => words(row, 'code')))
  return { ...master, fields: master.fields.map((field) => (field.key === 'parent' ? { ...field, choices: codes } : field)) }
}

/* ==== HOW MANY SKUS SAY EACH WORD ==== */

const SKU_WORDS_OF: Record<string, (sku: MasterRow) => string[]> = {
  [ARTICLE_TYPES_ID]: (sku) => [words(sku, 'articleType')],
  [SUBTYPES_ID]: (sku) => [words(sku, 'subtype')],
  [COLOURS_ID]: (sku) => [words(sku, 'colour')],
  [SIZES_ID]: (sku) => [words(sku, 'size')],
  [FABRIC_TYPES_ID]: clothNamesOf,
  [PACKS_ID]: (sku) => [words(sku, 'packOf')],
}

export const isCountedList = (listId: string): boolean => listId in SKU_WORDS_OF

/* Each row with the number of SKUs that say its name, so a rename is made knowing what keeps the old word. */
export function withSkuUse(listId: string, rows: MasterRow[], skus: MasterRow[]): MasterRow[] {
  const counts = new Map<string, number>()
  for (const sku of skus) {
    for (const word of new Set(SKU_WORDS_OF[listId](sku).map((said) => said.trim().toLowerCase()).filter(Boolean))) counts.set(word, (counts.get(word) ?? 0) + 1)
  }
  return rows.map((row) => ({ ...row, values: { ...row.values, skus: counts.get((words(row, 'name') || words(row, 'code')).toLowerCase()) ?? 0 } }))
}

/* The quiet word under the name, as the old edit box says before a rename. */
export function renameNote(row: MasterRow): string | undefined {
  const count = Number(row.values.skus ?? 0)
  if (count === 0) return undefined
  return `${count.toLocaleString('en-IN')} SKUs carry this name, and job work, cutting and press records may too. Renaming does not change them: retiring this row and adding a new one is usually safer.`
}
