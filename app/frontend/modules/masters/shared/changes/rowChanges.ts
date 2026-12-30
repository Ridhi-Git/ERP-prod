/*
 * What was changed on this PC (Ravi, 24 Dec: "make this tab more actionable"). Beside each list stands
 * how every changed row was at the last read, so changes can be listed, downloaded and undone one by
 * one, and Reload can ask before it replaces them. Every save on a Masters page is a `RowSave`.
 *
 * Errors: nothing throws. A row put back to what it was is no longer a change.
 */
import type { Master, MasterField, MasterRow } from '../masterShape.ts'
import { boxLabelOf, rowNameOf } from '../masterShape.ts'
import { isOwnList } from '../../../../../database/masters/ownLists.ts'
import { accessoriesOf, accessoriesText } from '../accessories/skuAccessories.ts'

/* By row id: the row as last read, or null for one added here. */
export type RowsBefore = Record<string, MasterRow | null>
export type MasterList = { rows: MasterRow[]; before: RowsBefore }
/* `put` holds new rows and the changed versions of old ones; `remove` takes out rows that were only ever added here. */
export type RowSave = { put: MasterRow[]; remove: string[] }
/* A save worked out from the rows as they are at that moment, so it never writes over what another tab saved in between. */
export type RowEdit = (now: MasterRow[]) => RowSave
/* A save and the rows from before it, which is all that Undo needs. */
export type DoneSave = { rows: MasterRow[]; save: RowSave }

export function listAfterSave({ rows, before }: MasterList, { put, remove }: RowSave): MasterList {
  const putById = new Map(put.map((row) => [row.id, row]))
  const removed = new Set(remove.filter((id) => before[id] === null))
  const known = new Map(rows.map((row) => [row.id, row]))

  const beforeNow = { ...before }
  for (const row of put) {
    const original = row.id in before ? before[row.id] : known.get(row.id) ?? null
    if (original && isSameRow(original, row)) delete beforeNow[row.id]
    else beforeNow[row.id] = original
  }
  for (const id of removed) delete beforeNow[id]

  return {
    rows: [...rows.filter((row) => !removed.has(row.id)).map((row) => putById.get(row.id) ?? row), ...put.filter((row) => !known.has(row.id))],
    before: beforeNow,
  }
}

export const isEmptySave = ({ put, remove }: RowSave): boolean => put.length + remove.length === 0

/* Two saves as one: a row in both is as the later one has it, which was made on top of the earlier. */
export function savesTogether(first: RowSave, then: RowSave): RowSave {
  const left = withoutRowsOf(first, then)
  return { put: [...left.put, ...then.put], remove: [...left.remove, ...then.remove] }
}

/* What is left of a save once a later one has taken over some of its rows. */
export function withoutRowsOf(save: RowSave, later: RowSave): RowSave {
  const taken = idsOf(later)
  return { put: save.put.filter((row) => !taken.has(row.id)), remove: save.remove.filter((id) => !taken.has(id)) }
}
const idsOf = ({ put, remove }: RowSave) => new Set([...put.map((row) => row.id), ...remove])

/* Two saves that one Undo takes back, each row to how it was before the first of them touched it. */
export function doneTogether(first: DoneSave, then: DoneSave): DoneSave {
  const inFirst = idsOf(first.save)
  return {
    rows: [...first.rows.filter((row) => inFirst.has(row.id)), ...then.rows.filter((row) => !inFirst.has(row.id))],
    save: savesTogether(first.save, then.save),
  }
}

/* The save that takes a save back. Only the boxes it changed go back, as another tab may have changed others of the same row
 * since; a row it added is taken out, and one it took out comes back. */
export function undoOf({ rows, save }: DoneSave, now: MasterRow[]): RowSave {
  const before = new Map(rows.map((row) => [row.id, row]))
  const current = new Map(now.map((row) => [row.id, row]))
  const putBack = save.put.flatMap((saved) => {
    const [was, is] = [before.get(saved.id), current.get(saved.id)]
    return was && is ? [withEditsOf(saved, was, is)] : []
  })
  const broughtBack = save.remove.filter((id) => !current.has(id)).flatMap((id) => before.get(id) ?? [])
  const added = save.put.filter((row) => !before.has(row.id) && current.has(row.id))
  return { put: [...putBack, ...broughtBack], remove: added.map((row) => row.id) }
}

/* What an Undo did, for the message about it. */
export function undoneText({ put, remove }: RowSave): string {
  if (remove.length === 0) return 'Put back'
  return put.length === 0 ? 'Taken out' : 'Put back, and the new rows taken out,'
}

/* The save that takes changed rows back to the last read. */
export function undoToLastRead(before: RowsBefore, ids: string[]): RowSave {
  const known = ids.filter((id) => id in before)
  return { put: known.flatMap((id) => before[id] ?? []), remove: known.filter((id) => before[id] === null) }
}

/* What a save that hands back the whole list really changed: an untouched row comes back as the very same one. */
export function changedRowsOf(rows: MasterRow[], after: MasterRow[]): RowSave {
  const known = new Set(rows)
  return { put: after.filter((row) => !known.has(row)), remove: [] }
}

/* What the card changed, put on the row as it is now: another tab may have saved other boxes of it since the card opened. */
export function withEditsOf(opened: MasterRow, typed: MasterRow, now: MasterRow): MasterRow {
  return {
    ...now,
    values: valuesWithEdits(opened.values, typed.values, now.values),
    isActive: typed.isActive === opened.isActive ? now.isActive : typed.isActive,
    ...(accessoriesIn(typed) !== accessoriesIn(opened) && { accessories: typed.accessories }),
    ...(picturesIn(typed) !== picturesIn(opened) && { pictures: typed.pictures }),
    ...(typed.typedShopSkus && { typedShopSkus: typed.typedShopSkus }),
  }
}

/* a box in only one of the two rows counts too: Undo empties a box that was filled in for the first time */
function valuesWithEdits(opened: MasterRow['values'], typed: MasterRow['values'], now: MasterRow['values']): MasterRow['values'] {
  const edited = keysOf(opened, typed).filter((key) => !sameValue(opened[key], typed[key]))
  const untouched = Object.entries(now).filter(([key]) => !edited.includes(key))
  return Object.fromEntries([...untouched, ...edited.filter((key) => key in typed).map((key) => [key, typed[key]])])
}

/* ==== THE CHANGES IN WORDS ==== */

export type BoxChange = { label: string; before: string; after: string }
export type RowChange = { row: MasterRow; name: string; isNew: boolean; boxes: BoxChange[] }

export function changesOf(master: Master, { rows, before }: MasterList): RowChange[] {
  return rows.filter((row) => row.id in before).map((row) => {
    const original = before[row.id]
    return { row, name: rowNameOf(master, row), isNew: original === null, boxes: original ? boxesChanged(master, original, row) : [] }
  })
}

/* The changes a list tells about. The site's own lists were never in the ERP, so none of their rows waits to be typed there or can go "back to
 * the last read": undoing them all would empty the only copy (26 Dec). */
export const changesToTell = (masterId: string, before: RowsBefore): RowsBefore => (isOwnList(masterId) ? NOTHING_CHANGED : before)
const NOTHING_CHANGED: RowsBefore = {}

/* "2 new and 5 changed" */
export function changeCountText(before: RowsBefore): string {
  const all = Object.values(before)
  const added = all.filter((row) => row === null).length
  const changed = all.length - added
  return [added > 0 && `${added.toLocaleString('en-IN')} new`, changed > 0 && `${changed.toLocaleString('en-IN')} changed`].filter(Boolean).join(' and ')
}

/* What "Undo all" would do, with its count. */
export function undoAllText(master: Master, changes: RowChange[]): string {
  const added = changes.filter((change) => change.isNew).length
  const changed = changes.length - added
  return [
    changed > 0 && `${changed.toLocaleString('en-IN')} changed ${changed === 1 ? 'row goes' : 'rows go'} back to what the ERP said at the last read.`,
    added > 0 && `${added.toLocaleString('en-IN')} new ${added === 1 ? 'row is' : 'rows are'} taken out of ${master.name}.`,
  ].filter(Boolean).join(' ')
}

/* One line per box, and a new row as one line per box filled in. */
export function changeLines(master: Master, list: MasterList): string[][] {
  const blank = { id: '', isActive: true, values: {} }
  return [
    [master.fields[0].label, 'What', 'Box', 'Before', 'After'],
    ...changesOf(master, list).flatMap(({ row, name, isNew, boxes }) =>
      (isNew ? boxesChanged(master, blank, row) : boxes).map((box) => [name, isNew ? 'New' : 'Changed', box.label, box.before, box.after])),
  ]
}

function boxesChanged(master: Master, before: MasterRow, after: MasterRow): BoxChange[] {
  const boxes = master.fields.map((field) => ({ label: boxLabelOf(field), before: wordsOf(field, before), after: wordsOf(field, after) }))
  return [
    ...boxes,
    ...hiddenBoxesChanged(master, before, after),
    ...answersChanged(master, before, after),
    accessoriesChanged(before, after),
    picturesChanged(before, after),
    { label: 'State', before: stateOf(before), after: stateOf(after) },
  ].filter((box) => box.before !== box.after)
}

/* An answer given for a shop that was deleted since: no box shows it, and without a line here the row would stand among the changes with nothing said. */
/* A No said for an accessory is kept in the row but is no box of the card, so it is told here (Ravi, 28 Dec). */
function answersChanged(master: Master, before: MasterRow, after: MasterRow): BoxChange[] {
  return (master.accessoryPicks?.lines ?? []).flatMap(({ isThereKey = '', columns }) => {
    const [was, is] = [before, after].map((row) => saidOf(row.values[isThereKey]))
    return was === is ? [] : [{ label: columns[0].label, before: was, after: is }]
  })
}

function hiddenBoxesChanged(master: Master, before: MasterRow, after: MasterRow): BoxChange[] {
  if (!master.shops) return []
  const shown = new Set(master.fields.map((field) => field.key))
  return keysOf(before.values, after.values).filter((key) => key.startsWith('shop-') && !shown.has(key))
    .map((key) => ({ label: 'A deleted shop', before: saidOf(before.values[key]), after: saidOf(after.values[key]) }))
}

/* Two lines can read the same and still differ, such as "White" as the type or as the colour: then every box is named. */
function accessoriesChanged(before: MasterRow, after: MasterRow): BoxChange {
  const readAlike = accessoriesText(before) === accessoriesText(after)
  const inWords = readAlike && accessoriesIn(before) !== accessoriesIn(after) ? everyAccessoryBox : accessoriesText
  return { label: 'Accessories', before: inWords(before), after: inWords(after) }
}
const everyAccessoryBox = (row: MasterRow): string => accessoriesOf(row).map(({ kind, ...line }) =>
  `${kind}: ${ACCESSORY_BOXES.filter((box) => line[box]).map((box) => `${box} ${line[box]}`).join(', ')}`).join('; ')
const ACCESSORY_BOXES = ['type', 'colour', 'size', 'use', 'unit'] as const

/* As many pictures as before can still be other pictures, or the same in another order. */
function picturesChanged(before: MasterRow, after: MasterRow): BoxChange {
  const [was, is] = [pictureCount(before), pictureCount(after)]
  const looksAlike = was === is && picturesIn(before) !== picturesIn(after)
  return { label: 'Pictures', before: was, after: looksAlike ? `${is} (changed or in another order)` : is }
}

function wordsOf(field: MasterField, row: MasterRow): string {
  const value = row.values[field.key] ?? ''
  return typeof value === 'boolean' ? (value ? 'Yes' : '') : String(value)
}
const stateOf = (row: MasterRow) => (row.isActive ? 'Active' : 'Inactive')
const pictureCount = (row: MasterRow) => (row.pictures?.length ? String(row.pictures.length) : '')

export function isSameRow(a: MasterRow, b: MasterRow): boolean {
  return a.isActive === b.isActive && sameValues(a.values, b.values)
    && accessoriesIn(a) === accessoriesIn(b) && picturesIn(a) === picturesIn(b)
}
const accessoriesIn = (row: MasterRow) => JSON.stringify(accessoriesOf(row).map((line) => [line.kind, ...ACCESSORY_BOXES.map((box) => line[box])]))
/* What a box says: one never filled in, one left empty and a "no" all say nothing, but a 0 says 0, so it can be cleared. */
export const saidOf = (value: MasterRow['values'][string] | undefined): string => (value === undefined || value === false ? '' : String(value))
const sameValue = (a: MasterRow['values'][string] | undefined, b: MasterRow['values'][string] | undefined) => saidOf(a) === saidOf(b)
const sameValues = (a: MasterRow['values'], b: MasterRow['values']) =>
  keysOf(a, b).every((key) => sameValue(a[key], b[key]))
const keysOf = (a: MasterRow['values'], b: MasterRow['values']): string[] => [...new Set([...Object.keys(a), ...Object.keys(b)])]
const picturesIn = (row: MasterRow) => (row.pictures ?? []).map((picture) => picture.src).join(' ')
