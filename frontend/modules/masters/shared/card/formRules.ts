/*
 * What the add/edit card checks before a row is kept, and how the typed boxes
 * become the row: text trimmed, number boxes turned into numbers, empty
 * accessory lines dropped, a picture link still in its box added. While the card is open a number box holds exactly
 * what was typed, so a decimal such as 0.95 can be typed one key at a time.
 *
 * Errors: every problem is a sentence for the person, kept under the box it belongs to.
 */
import type { Master, MasterField, MasterRow } from '../masterShape.ts'
import { inSentence, rowNameOf } from '../masterShape.ts'
import { cleanedFor, formatProblem } from './boxFormats.ts'
import { numberProblem, plainFigure, rowWithSameCode, rowWithSameKey } from '../masterRules.ts'
import { accessoriesOf, accessoriesProblem, filledAccessories } from '../accessories/skuAccessories.ts'
import { isWordMissing } from '../accessories/othersWord.ts'
import { pictureFromLink, waitingLinkProblem, withPicturesAdded } from '../../sku/pictures/pictures.ts'
import { isSameRow } from '../changes/rowChanges.ts'
import { sameSpelling } from '../../recipe/recipes.ts'
import { withLabelAnswer } from '../accessories/labelBoxes.ts'

/* Problems by field key; the accessories and pictures parts have their own keys. */
export type FormProblems = Record<string, string>
export const ACCESSORIES_KEY = 'accessories'
export const PICTURES_KEY = 'pictures'

/* ==== THE CARD AS IT STANDS ==== */

/* All that is typed on a card: the row, and what a box still holds that is not in the row yet. */
export type CardTyping = { row: MasterRow; pictureLink: string; unreadDates: string[] }

export const UNREAD_DATE = 'This date cannot be read. Type it like 24/12/2026, or clear the box.'

export function cardProblemsOf(master: Master, card: CardTyping, rows: MasterRow[]): FormProblems {
  const link = waitingLinkProblem(card.pictureLink, card.row.pictures ?? [])
  return {
    ...formProblemsOf(master, card.row, rows),
    ...Object.fromEntries(card.unreadDates.map((key) => [key, UNREAD_DATE])),
    ...(link && { [PICTURES_KEY]: link }),
  }
}

/* The row as it is kept, once the card has no problems: a pasted link nobody pressed Add link for is added too. */
export function rowOfCard(master: Master, { row, pictureLink }: CardTyping, before?: MasterRow): MasterRow {
  const kept = rowToKeep(master, row, before)
  if (pictureLink.trim() === '') return kept
  return { ...kept, pictures: withPicturesAdded(row.pictures ?? [], [pictureFromLink(pictureLink)]) }
}

/* Whether closing the card now would lose anything. */
export const hasTypedOn = (card: CardTyping, opened: MasterRow): boolean =>
  card.pictureLink.trim() !== '' || card.unreadDates.length > 0 || !isSameRow(card.row, opened)

/* ==== THE ROW ==== */

export function formProblemsOf(master: Master, row: MasterRow, rows: MasterRow[]): FormProblems {
  const problems: FormProblems = {}
  const kept = rows.find((other) => other.id === row.id)
  for (const field of master.fields.filter((f) => f.isRequired && isEmptyBox(row, f) && isBoxTouched(f, row, kept))) problems[field.key] = fillInMessage(field)
  const first = firstFieldProblem(master, row, rows) ?? (isBoxTouched(master.fields[0], row, kept) ? master.firstBoxProblem?.(row, rows) : undefined)
  if (first) problems[master.fields[0].key] = first
  for (const field of master.fields.filter((f) => isBoxTouched(f, row, kept))) {
    const problem = looksProblem(field, String(row.values[field.key] ?? ''))
    if (problem) problems[field.key] = problem
  }
  const accessories = accessoriesProblem(accessoriesOf(row))
  if (accessories) problems[ACCESSORIES_KEY] = accessories
  return problems
}

/* Something odd or blank that was in the ERP already must not stop a person changing another box. */
const isBoxTouched = (field: MasterField, row: MasterRow, kept: MasterRow | undefined): boolean =>
  !kept || String(kept.values[field.key] ?? '') !== String(row.values[field.key] ?? '')

/* A number that is none, or a phone, pincode and the like that does not look like one. */
export function looksProblem(field: MasterField, typed: string): string | undefined {
  if (field.kind === 'number') return numberProblem(typed, field.label, field)
  if (field.picks && isWordMissing(typed)) return `Type the ${inSentence(field.label)}, or pick one from the list.`
  return field.format ? formatProblem(typed, field.format) : undefined
}

/* The row as it is kept, once it has no problems. Returns a new row. `before`: the row as it was, whose untouched boxes keep their spelling. */
export function rowToKeep(master: Master, row: MasterRow, before?: MasterRow): MasterRow {
  const fieldOf = new Map(master.fields.map((f) => [f.key, f]))
  const wordsOf = (key: string, value: string | number | boolean) => {
    const field = fieldOf.get(key)
    return field && isBoxTouched(field, row, before) ? asPicked(field, value) : value
  }
  const values = Object.fromEntries(Object.entries(row.values).map(([key, value]) => [key, keptValue(wordsOf(key, value), fieldOf.get(key))]))
  return withLabelAnswer({ ...row, values, ...(row.accessories && { accessories: filledAccessories(row.accessories) }) }, before)
}

/* A stable id per row, so a double click on Add never makes two rows edit each other. */
export function newRowId(): string {
  return crypto.randomUUID()
}

/* "ld bag" typed where the drop-down has "LD bag" is that same word. */
export const asPicked = (field: MasterField | undefined, typed: string | number | boolean): string | number | boolean =>
  (field?.arePicksInUse ? field.startingPicks : field?.picks)?.find((pick) => sameSpelling(pick) === sameSpelling(typed)) ?? typed

/* What one box holds as it is kept. */
export function keptValue(value: string | number | boolean, field: MasterField | undefined): string | number | boolean {
  if (typeof value !== 'string') return value
  if (field?.format) return cleanedFor(value, field.format)
  const text = value.trim()
  return field?.kind === 'number' && text !== '' ? Number(plainFigure(text)) : text
}

const isEmptyBox = (row: MasterRow, field: MasterField) => String(row.values[field.key] ?? '').trim() === ''
const fillInMessage = (field: MasterField) => `Fill in the ${inSentence(field.label)}.`

/* What stops the first box being saved: left empty, or a code another row already has. */
function firstFieldProblem(master: Master, row: MasterRow, rows: MasterRow[]): string | undefined {
  const field: MasterField = master.fields[0]
  const instead = master.fields.find((f) => f.key === master.firstBoxOr)
  if (isEmptyBox(row, field)) {
    if (!instead) return fillInMessage(field)
    if (isEmptyBox(row, instead)) return `Fill in the ${inSentence(field.label)} or the ${inSentence(instead.label)}.`
  }
  const same = rowForTheSame(master, row, rows)
  /* two rows that were alike before can still be edited: it is a new pair that is refused */
  const kept = rows.find((other) => other.id === row.id)
  if (!same || (kept && isForTheSame(master, kept, row)) || deletedTwinOf(master, row, rows)) return undefined
  const name = master.rowNameOf ? rowNameOf(master, same) : `${field.label} ${rowNameOf(master, same)}`
  return same.isActive
    ? `${name} is already in the list. Search for it to change it.`
    : `${name} is already in the list (inactive). Pick All under Filters, then search for it to change it.`
}

/* Where rows are deleted, a new row for the same thing brings the deleted one back, with what other lists keep under it. */
export function deletedTwinOf(master: Master, row: MasterRow, rows: MasterRow[]): MasterRow | undefined {
  if (!master.deleting || rows.some((other) => other.id === row.id)) return undefined
  const twins = rows.filter((other) => rowForTheSame(master, { ...row, id: '' }, [other]))
  return twins.some((twin) => twin.isActive) ? undefined : twins[0]
}

/* The new row as it is kept: under the deleted row's id when it brings one back. A box left blank keeps what that row said. */
export function newRowOf(master: Master, typed: MasterRow, rows: MasterRow[]): MasterRow {
  const deleted = deletedTwinOf(master, typed, rows)
  if (!deleted) return { ...typed, id: master.newRowIdOf?.(typed, rows) ?? typed.id }
  const filled = Object.entries(typed.values).filter(([, value]) => value !== '')
  return { ...deleted, isActive: true, values: { ...deleted.values, ...Object.fromEntries(filled) } }
}

const isForTheSame = (master: Master, a: MasterRow, b: MasterRow): boolean =>
  rowForTheSame(master, { ...a, id: '' }, [b]) !== undefined

function rowForTheSame(master: Master, row: MasterRow, rows: MasterRow[]): MasterRow | undefined {
  if (master.rowKeyOf) return rowWithSameKey(rows, row, master.rowKeyOf)
  return master.codeKey ? rowWithSameCode(rows, row, master.codeKey) : undefined
}
