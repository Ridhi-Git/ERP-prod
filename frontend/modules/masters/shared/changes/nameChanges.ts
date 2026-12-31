/*
 * When a fabric, greige, vendor or accessory gets a new name, the rows that still say the old one (24 and 26 Dec): SKUs,
 * recipes and RFD lines go by the name, so a rename left them pointing at nothing without a word.
 * The page asks before it changes them; OldNamesDialog.tsx is that question.
 *
 * Errors: nothing throws. A list that is not on this PC is not asked about. Another way of writing the
 * same name ("cambric" for "Cambric") breaks no link, so it is no new name.
 */
import { FABRICS_ID, VENDORS_ID } from '../../../../../database/masters/liveData.ts'
import { ACCESSORIES_ID } from '../../../../../database/masters/ownLists.ts'
import { IN_ERP } from '../../../../../database/erpHost.ts'
import type { RowsOf } from '../masterChecks.ts'
import type { MasterRow } from '../masterShape.ts'
import { sameSpelling } from '../../recipe/recipes.ts'
import type { RowSave } from './rowChanges.ts'
import type { Accessory } from '../accessories/skuAccessories.ts'
import { accessoriesOf } from '../accessories/skuAccessories.ts'
import { isKnownById } from '../accessories/pickLists.ts'

/* Where a name is written in another row: in these boxes, as the cloth of a ruffle or piping, and as the accessory of a line. */
type NameUse = { masterId: string; boxes: string[]; isClothToo?: boolean; isAccessoryToo?: boolean }
export type NameChange = { rowId: string; box: 'rfd' | 'greige' | 'name'; before: string; after: string; uses: NameUse[] }

const CLOTH_USES: NameUse[] = [{ masterId: 'sku', boxes: ['fabric'], isClothToo: true }, { masterId: 'recipe', boxes: ['fabric'], isClothToo: true }]
const GREIGE_USES: NameUse[] = [{ masterId: FABRICS_ID, boxes: ['greige'] }]
const VENDOR_USES: NameUse[] = [{ masterId: 'sku', boxes: ['printer', 'maker'] }]
const ACCESSORY_USES: NameUse[] = ['sku', 'recipe'].map((masterId) => ({ masterId, boxes: ['others'], isAccessoryToo: true }))
const CLOTH_KINDS = ['Ruffle', 'Piping']

const said = (row: MasterRow, box: string) => String(row.values[box] ?? '').trim()
const isNamed = (row: MasterRow, box: string, name: string) => sameSpelling(said(row, box)) === sameSpelling(name)
const isRfdLine = (row: MasterRow) => said(row, 'rfd') !== ''
/* SKUs name an RFD cloth by its own name and cloth that is still greige by the greige's */
const clothNameBox = (row: MasterRow) => (isRfdLine(row) ? 'rfd' : 'greige')

/* ==== WHICH NAMES CHANGED ==== */

/* `rows` are the list's rows; a name that another active row still carries is no old name. */
export function nameChangesOf(masterId: string, { before, after }: { before: MasterRow; after: MasterRow }, rows: MasterRow[]): NameChange[] {
  const others = rows.filter((row) => row.id !== after.id && row.isActive)
  const renamed = (box: NameChange['box'], uses: NameUse[]): NameChange[] =>
    (uses.length > 0 && isRenamed(before, after, box) ? [{ rowId: after.id, box, before: said(before, box), after: said(after, box), uses }] : [])

  if (masterId === VENDORS_ID) return renamed('name', others.some((row) => isNamed(row, 'name', said(before, 'name'))) ? [] : VENDOR_USES)
  /* a zip, hook or filler is kept under the site's own word, whatever the page calls it */
  if (masterId === ACCESSORIES_ID) return renamed('name', isKnownById(before) ? [] : ACCESSORY_USES)
  if (masterId !== FABRICS_ID || isRfdLine(before) !== isRfdLine(after)) return []

  const clothUses = others.some((row) => isNamed(row, clothNameBox(row), said(before, clothNameBox(before)))) ? [] : CLOTH_USES
  const greigeUses = others.some((row) => !isRfdLine(row) && isNamed(row, 'greige', said(before, 'greige'))) ? [] : GREIGE_USES
  if (!isRfdLine(after)) return renamed('greige', [...greigeUses, ...clothUses])
  /* an RFD line that now says a greige other lines know has picked another greige, not renamed one */
  const isGreigePicked = others.some((row) => isNamed(row, 'greige', said(after, 'greige')))
  return [...renamed('rfd', clothUses), ...renamed('greige', isGreigePicked ? [] : greigeUses)]
}

const isRenamed = (before: MasterRow, after: MasterRow, box: string) =>
  said(before, box) !== '' && said(after, box) !== '' && !isNamed(after, box, said(before, box))

/* ==== THE ROWS THAT SAY THE OLD NAME ==== */

/* These rows with the new name in place of the old; a row that says something else by now is left alone. */
export function withNewNames(masterId: string, rows: MasterRow[], changes: NameChange[]): RowSave {
  const put = rows.flatMap((row) => {
    const changed = changes.reduce((now, change) => withNewName(masterId, now, change), row)
    return changed === row ? [] : [changed]
  })
  return { put, remove: [] }
}

function withNewName(masterId: string, row: MasterRow, { before, after, uses }: NameChange): MasterRow {
  const own = uses.filter((use) => use.masterId === masterId)
  const boxes = own.flatMap((use) => use.boxes).filter((box) => isNamed(row, box, before))
  const isOldCloth = (line: Accessory) => own.some((use) => use.isClothToo) && CLOTH_KINDS.includes(line.kind) && sameSpelling(line.type) === sameSpelling(before)
  const isOldAccessory = (line: Accessory) => own.some((use) => use.isAccessoryToo) && sameSpelling(line.kind) === sameSpelling(before)
  const hasOldLine = accessoriesOf(row).some((line) => isOldCloth(line) || isOldAccessory(line))
  if (boxes.length === 0 && !hasOldLine) return row
  return {
    ...row,
    values: { ...row.values, ...Object.fromEntries(boxes.map((box) => [box, after])) },
    ...(hasOldLine && { accessories: accessoriesOf(row).map((line) => ({ ...line, ...(isOldCloth(line) && { type: after }), ...(isOldAccessory(line) && { kind: after }) })) }),
  }
}

export type OldName = { change: NameChange; counts: { masterId: string; count: number }[] }

/* The changes that have rows waiting, counted per list. One that was undone meanwhile has none. */
export function oldNamesLeft(masterId: string, changes: NameChange[], rowsOf: RowsOf): OldName[] {
  const isStillSo = (change: NameChange) => rowsOf[masterId]?.some((row) => row.id === change.rowId && isNamed(row, change.box, change.after))
  return changes.filter(isStillSo).map((change) => ({
    change,
    counts: [...new Set(change.uses.map((use) => use.masterId))]
      .map((id) => ({ masterId: id, count: withNewNames(id, rowsOf[id] ?? [], [change]).put.length }))
      .filter(({ count }) => count > 0),
  })).filter(({ counts }) => counts.length > 0)
}

export const listsWithOldName = (oldNames: OldName[]): string[] => [...new Set(oldNames.flatMap(({ counts }) => counts.map(({ masterId }) => masterId)))]

/* ==== IN WORDS ==== */

const ROW_WORDS: Record<string, [one: string, many: string]> = { sku: ['SKU', 'SKUs'], recipe: ['BOM', 'BOMs'], [FABRICS_ID]: ['RFD fabric', 'RFD fabrics'] }

export const isOnlyOne = (oldNames: OldName[]) => oldNames.flatMap(({ counts }) => counts).reduce((sum, { count }) => sum + count, 0) === 1

/* "12 SKUs and 1 BOM still say Cambric. Change them too?" */
export function oldNamesQuestion(oldNames: OldName[]): string {
  const sentences = oldNames.map((oldName) => `${rowsText(oldName)} still ${sayWord(oldName)} ${oldName.change.before}.`)
  return `${sentences.join(' ')} Change ${isOnlyOne(oldNames) ? 'it' : 'them'} too?`
}

/* What the message says afterwards. Its Undo is for the list that is open; the others keep their own "My changes". */
export function newNamesText(openListId: string, oldNames: OldName[], where: string): string {
  const now = oldNames.map((oldName) => `${rowsText(oldName)} now ${sayWord(oldName)} ${oldName.change.after}`).join(', and ')
  const words = listsWithOldName(oldNames).filter((id) => id !== openListId).map((id) => ROW_WORDS[id][1])
  const others = words.length > 0 ? ` Undo is for this list only; for the ${words.join(' and ')}, open My changes in their list.` : ''
  return `${now}, ${where}.${others}${where === IN_ERP ? '' : ' The live ERP is not changed.'}`
}

function rowsText({ counts }: OldName): string {
  const parts = counts.map(({ masterId, count }) => `${count.toLocaleString('en-IN')} ${ROW_WORDS[masterId][count === 1 ? 0 : 1]}`)
  return parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`
}
const sayWord = ({ counts }: OldName) => (counts.length === 1 && counts[0].count === 1 ? 'says' : 'say')
