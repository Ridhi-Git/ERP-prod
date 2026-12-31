/*
 * One box changed on many ticked rows at once (24 Dec): 40 SKUs given a printer meant opening 40 cards.
 *
 * Errors: a value the box cannot take is a sentence for the person, and nothing is changed.
 */
import type { Master, MasterField, MasterRow } from '../masterShape.ts'
import { boxLabelOf, inSentence } from '../masterShape.ts'
import { asPicked, keptValue, looksProblem } from '../card/formRules.ts'
import { saidOf } from '../changes/rowChanges.ts'
import type { RowSave } from '../changes/rowChanges.ts'
import { withLabelAnswer } from '../accessories/labelBoxes.ts'

export type BoxValue = string | number | boolean

/* The boxes that can say the same for all these rows. A SKU code cannot, nor a vendor's type, which tells two lines of a firm apart, nor the greige that greige cloth is called by, nor a box
 * that is not about every one of them, such as a cutting rate when a printer is ticked too. */
export const boxesForMany = (master: Master, rows: MasterRow[]): MasterField[] =>
  master.fields.filter((field) => !field.isOwnToRow && !field.isPartOfKey && field.key !== master.firstBoxOr && (!field.isFor || rows.every(field.isFor)))

export function manyRowsProblem(field: MasterField, value: BoxValue): string | undefined {
  const typed = String(value).trim()
  if (field.isRequired && typed === '') return `Fill in the ${inSentence(field.label)}: it cannot be blank.`
  return looksProblem(field, typed)
}

export function withBoxOnMany(rows: MasterRow[], field: MasterField, value: BoxValue): RowSave {
  const kept = keptValue(asPicked(field, value), field)
  return { put: rows.filter((row) => saidOf(row.values[field.key]) !== saidOf(kept)).map((row) => withLabelAnswer({ ...row, values: { ...row.values, [field.key]: kept } }, row)), remove: [] }
}

export const withStateOnMany = (rows: MasterRow[], isActive: boolean): RowSave =>
  ({ put: rows.filter((row) => row.isActive !== isActive).map((row) => ({ ...row, isActive })), remove: [] })

/* What the change would do, so nobody writes over 40 different values unseen. */
export function manyRowsText(rows: MasterRow[], field: MasterField, value: BoxValue): string {
  const { put } = withBoxOnMany(rows, field, value)
  if (put.length === 0) return 'Every ticked row says this already.'
  const filled = put.filter((row) => saidOf(rows.find((r) => r.id === row.id)?.values[field.key]) !== '').length
  const changes = `${put.length.toLocaleString('en-IN')} ${put.length === 1 ? 'row changes' : 'rows change'}.`
  return filled > 0 ? `${changes} ${filled.toLocaleString('en-IN')} of them ${filled === 1 ? 'says' : 'say'} something else in ${boxLabelOf(field)} now.` : changes
}
