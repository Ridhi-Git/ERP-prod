/*
 * The Accessories page (Ravi, 26 Dec): each accessory we use once, with its types and its sizes, under the department that
 * puts it on the piece (28 Dec). They fill the drop-downs
 * of the SKU master, the BOM page and Bulk edit (shared/accessories/pickLists.ts), where each accessory also has its own columns.
 */
import { PuzzlePieceIcon } from '@heroicons/react/24/outline'
import { ACCESSORIES_ID, DEPARTMENTS } from '../../../../database/masters/ownLists.ts'
import { sameSpelling } from '../recipe/recipes.ts'
import type { Master, MasterField, MasterRow } from '../shared/masterShape.ts'
import { withPicksFor, wordsUsedIn } from '../shared/card/picksInUse.ts'
import { takenNameProblem } from '../shared/accessories/pickLists.ts'
import { isBlank, neverAGap, own, required, text, tick, wide } from '../shared/masterShape.ts'

const listOf = (field: MasterField, hint: string): MasterField => ({ ...own(wide(field)), isList: true, hint })

export const ACCESSORIES: Master = {
  id: ACCESSORIES_ID,
  name: 'Accessories',
  about: 'Polybags, boxes, zips, labels, tags: the types and sizes we use.',
  icon: PuzzlePieceIcon,
  addLabel: 'New accessory',
  searchHint: 'Search accessory, type, size…',
  hasExcel: true,
  rowKeyOf: ({ values }) => sameSpelling(values.name),
  firstBoxProblem: takenNameProblem,
  fields: [
    own(wide(text('name', 'Accessory'))),
    required({ ...text('department', 'Department'), picks: DEPARTMENTS }),
    listOf(text('types', 'Types'), 'Put a comma between two, such as LD bag, PP'),
    listOf(text('sizes', 'Sizes'), 'Put a comma between two, such as 10x8, 12x10'),
    own(wide(neverAGap(text('note', 'Note')))),
  ],
  rowGroups: { key: 'department', order: DEPARTMENTS },
  filterFields: [{ key: 'department', icon: PuzzlePieceIcon, tone: 'masters' }],
  filterTicks: [{ name: 'To check', ticks: [
    tick('noWords', 'No types or sizes yet', (row) => isBlank('types')(row) && isBlank('sizes')(row)),
  ] }],
  deleting: {
    word: 'accessory',
    whatHappens: () => 'Its columns leave Bulk edit, and its types and sizes leave the drop-downs of the SKU master and the BOM page. SKUs that have it keep what they say.',
  },
}

/* A department typed once is offered again, and gets its own heading. */
export function withDepartmentsInUse(master: Master, rows: MasterRow[]): Master {
  const departments = wordsUsedIn(rows, ['department'], DEPARTMENTS)
  return { ...withPicksFor(master, ['department'], departments), rowGroups: { key: 'department', order: departments } }
}
