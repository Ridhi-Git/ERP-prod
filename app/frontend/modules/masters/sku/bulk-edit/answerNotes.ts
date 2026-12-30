/*
 * What the check before a save says about Yes and No (review, 28 Dec): what a No takes off a SKU, and where a No is not kept
 * because something is filled in beside it. The list of changes names only the boxes typed in.
 *
 * Errors: nothing throws or saves.
 */
import type { Master, MasterRow } from '../../shared/masterShape.ts'
import { accessoriesOf, accessoryText } from '../../shared/accessories/skuAccessories.ts'
import { linesWithColumns } from '../../shared/accessories/accessoryColumns.ts'
import { LABEL_ANSWER } from '../../shared/accessories/labelBoxes.ts'
import { sameSpelling } from '../../recipe/recipes.ts'
import { rowsAfterBulkEdit } from './bulkTables.ts'
import type { BulkReview } from './bulkSheet.ts'

export function answerNotes(master: Master, rows: MasterRow[], review: Pick<BulkReview, 'changes' | 'added'>): string[] {
  const codeKey = master.codeKey ?? master.fields[0].key
  const codeOf = (row: MasterRow) => String(row.values[codeKey] ?? '')
  const saved = rowsAfterBulkEdit(master, rows, review)
  const asked = [
    ...review.changes.map(({ code, key, after }) => ({ code, key, after })),
    ...review.added.flatMap(({ code, changes }) => changes.map(({ key, after }) => ({ code, key, after }))),
  ]
  const before = new Map(rows.map((row) => [codeOf(row), row]))
  return saved.flatMap((row) => {
    const code = codeOf(row), was = before.get(code)
    if (was === row) return []
    const typed = new Map(asked.filter((change) => change.code === code).map(({ key, after }) => [key, after]))
    const saidNo = (key: string) => typed.get(key) === 'No' || (!typed.has(key) && was?.values[key] === 'No')
    return [...lineNotes(master, { was, row, code, saidNo }), ...labelNotes({ was, row, code, saidNo })]
  })
}

type Saved = { was?: MasterRow; row: MasterRow; code: string; saidNo: (key: string) => boolean }

function lineNotes(master: Master, { was, row, code, saidNo }: Saved): string[] {
  return linesWithColumns(master).flatMap(({ kind, isThereKey, asksYesOrNo, columns }) => {
    if (!asksYesOrNo || !isThereKey || !saidNo(isThereKey)) return []
    const ofKind = (of: MasterRow) => accessoriesOf(of).filter((line) => sameSpelling(line.kind) === sameSpelling(kind))
    const name = columns[0].label
    if (ofKind(row).length > 0) return [`${code}: ${name} is saved as Yes, not No, as something is filled in for it.`]
    const gone = was ? ofKind(was).map(accessoryText) : []
    return gone.length > 0 ? [`${code}: ${name} is No, so this comes off: ${gone.join('; ')}.`] : []
  })
}

function labelNotes({ was, row, code, saidNo }: Saved): string[] {
  if (!saidNo(LABEL_ANSWER)) return []
  if (row.values[LABEL_ANSWER] === 'Yes') return [`${code}: Label is saved as Yes, not No, as a Label brand is filled in.`]
  const brand = String(was?.values.label ?? '')
  return brand && !row.values.label ? [`${code}: Label is No, so the Label brand ${brand} comes off.`] : []
}
