/*
 * The rows of a list under headings, such as the accessories by department and the shops by platform (Ravi, 28 Dec).
 *
 * Errors: nothing throws. A row that does not say its group stands last, under "No department yet".
 */
import type { Master, MasterRow } from '../masterShape.ts'
import { inSentence } from '../masterShape.ts'
import { sameSpelling } from '../../recipe/recipes.ts'

export function groupNameOf({ rowGroups, fields }: Master, row: MasterRow): string {
  if (!rowGroups) return ''
  const said = String(row.values[rowGroups.key] ?? '').trim()
  if (said === '') return `No ${inSentence(fields.find(({ key }) => key === rowGroups.key)?.label ?? 'group')} yet`
  return rowGroups.order.find((name) => sameSpelling(name) === sameSpelling(said)) ?? said
}

/* The whole group is counted, though a page may hold only part of it. */
export function groupCounts(master: Master, rows: MasterRow[]): Map<string, number> {
  const counts = new Map<string, number>()
  for (const name of rows.map((row) => groupNameOf(master, row))) counts.set(name, (counts.get(name) ?? 0) + 1)
  return counts
}

/* The rows group by group, each group in the order it was handed: a page must not hold a scatter of groups. */
export function rowsInGroups(master: Master, rows: MasterRow[]): MasterRow[] {
  const { rowGroups } = master
  if (!rowGroups) return rows
  const placeOf = (row: MasterRow): number => {
    if (String(row.values[rowGroups.key] ?? '').trim() === '') return rowGroups.order.length + 1
    const place = rowGroups.order.indexOf(groupNameOf(master, row))
    return place === -1 ? rowGroups.order.length : place
  }
  return [...rows].sort((a, b) => placeOf(a) - placeOf(b) || groupNameOf(master, a).localeCompare(groupNameOf(master, b), 'en'))
}
