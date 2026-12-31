/*
 * What goes on a SKU besides its cloth (Ravi, 23 Dec: no ticks). A SKU with no
 * accessory is blank; one with a zip, filler, ruffle or piping says its type,
 * its length or size, and how much one piece uses. A line with only its
 * name, or a zip with no length, says "details missing", so a gap in the master is never read as "none".
 *
 * Errors: a line that cannot be saved gives a message naming the accessory;
 * nothing here throws.
 */
import type { Master, MasterRow } from '../masterShape.ts'
import { numberProblem, plainFigure } from '../masterRules.ts'
import { isChoiceLeft } from './othersWord.ts'

/* `type` is the cloth of a ruffle or piping, and the number or make of a zip or hook. `use` is how much one piece takes, as typed; `unit` is blank when the master does not say what it is counted in. */
export type Accessory = { id: string; kind: string; type: string; colour: string; size: string; use: string; unit: string }

/* A line without the id the form needs to tell its rows apart. */
export type AccessoryLine = Omit<Accessory, 'id'>

const ACCESSORY_KINDS = ['Zip', 'Hook', 'Filler', 'Ruffle', 'Piping', 'Lace', 'Button', 'Tag', 'Other']
/* The accessories of the Accessories page, once it is up. A tag or anything else has a box of its own on the SKU master (Ravi, 26 Dec), so it is not offered as a line there too. */
export const accessoryKindsOf = (master: Pick<Master, 'fields' | 'accessoryPicks'>): string[] =>
  master.accessoryPicks?.kinds ?? (master.fields.some((field) => field.key === 'tag1') ? ACCESSORY_KINDS.filter((kind) => kind !== 'Tag' && kind !== 'Other') : ACCESSORY_KINDS)
export const ACCESSORY_UNITS = ['pcs', 'm', 'kg', 'g']

export const accessoriesOf = (row: MasterRow): Accessory[] => row.accessories ?? []

export function newAccessory(id: string, known: Partial<Accessory> = {}): Accessory {
  return { id, kind: '', type: '', colour: '', size: '', use: '', unit: '', ...known }
}

/* ==== HOW A LINE READS ==== */

/* "Nylon, White, 20 in" */
export function accessoryDetails(line: AccessoryLine): string {
  return [line.type, line.colour, line.size].map((part) => part.trim()).filter(Boolean).join(', ')
}

/* "1 pc", "0.4 m", or the bare amount with a note when nobody has said what it is counted in */
export function accessoryUse(line: AccessoryLine): string {
  const use = line.use.trim()
  if (use === '') return ''
  if (line.unit === '') return `${use} (unit not set)`
  return `${use} ${line.unit === 'pcs' && Number(use) === 1 ? 'pc' : line.unit}`
}

/* A zip without its length cannot be bought, so it counts as missing even when the amount is known. */
export function isMissingDetails(line: AccessoryLine): boolean {
  if (line.kind === 'Zip') return line.size.trim() === ''
  return accessoryDetails(line) === '' && accessoryUse(line) === ''
}

/* "Zip: 20 in, 1 pc" */
export function accessoryText(line: AccessoryLine): string {
  return `${line.kind}: ${[accessoryDetails(line), accessoryUse(line), isMissingDetails(line) ? 'details missing' : ''].filter(Boolean).join(', ')}`
}

/* Every accessory in one line of text, for search, sorting and Excel: "Zip: 20 in, 1 pc; Ruffle: Cambric, 0.4 m". */
export function accessoriesText(row: MasterRow): string {
  return accessoriesOf(row).map(accessoryText).join('; ')
}

export const hasAccessory = (kind: string) => (row: MasterRow): boolean => accessoriesOf(row).some((line) => line.kind === kind)

/* ==== SAVING ==== */

/* The lines worth keeping, trimmed, the amount without commas: a line nobody filled in is dropped (a unit alone is not filled in). */
export function filledAccessories(lines: Accessory[]): Accessory[] {
  return lines
    .map((line) => ({ ...line, type: line.type.trim(), colour: line.colour.trim(), size: line.size.trim(), use: plainFigure(line.use) }))
    .filter((line) => line.kind || line.type || line.colour || line.size || line.use)
}

/* What stops these lines being saved, or undefined. The amount may be blank: it may not be known yet. */
export function accessoriesProblem(lines: Accessory[]): string | undefined {
  for (const line of filledAccessories(lines)) {
    if (line.kind === '') return `Choose which accessory "${[line.type, line.colour, line.size, line.use].filter(Boolean).join(', ')}" is, such as Zip or Filler.`
    if (isChoiceLeft(line.type)) return `Type the ${line.kind.toLowerCase()} type, or pick one from its list.`
    if (isChoiceLeft(line.size)) return `Type the ${line.kind.toLowerCase()} size, or pick one from its list.`
    const problem = numberProblem(line.use, `${line.kind} consumption`, { mustBeAboveZero: true })
    if (problem) return problem
  }
  return undefined
}

/* ==== COPIES KEPT ON THIS PC BEFORE A CHANGE ==== */

/* A SKU kept on this PC before accessories had details holds only yes/no marks. Each yes becomes a line with its name,
 * so nothing that was marked turns blank; the details come with the next reload. */
export function withAccessoryLines(row: MasterRow): MasterRow {
  if (row.accessories) return { ...row, accessories: row.accessories.map((line) => ({ ...line, colour: line.colour ?? '' })) }
  const { zip, ruffle, ruffleColour, needsFiller, ...values } = row.values
  const colour = String(ruffleColour ?? '').trim()
  const accessories = [
    ...(zip === true ? [newAccessory('zip', { kind: 'Zip' })] : []),
    ...(needsFiller === true ? [newAccessory('filler', { kind: 'Filler' })] : []),
    ...(ruffle === true || colour ? [newAccessory('ruffle', { kind: 'Ruffle', colour })] : []),
  ]
  return { ...row, values, accessories }
}

/* Fabric 2 was a box of its own until 24 Dec; it is now the ruffle's cloth. What was typed there moves to the ruffle line,
 * unless that already names another cloth: then the typed words stay in the row, so nothing is written over. */
export function withFabric2OnRuffle(row: MasterRow): MasterRow {
  const { fabric2, ...values } = row.values
  const typed = String(fabric2 ?? '').trim()
  if (typed === '') return row
  const lines = accessoriesOf(row)
  const ruffle = lines.find((line) => line.kind === 'Ruffle')
  if (!ruffle) return { ...row, values, accessories: [...lines, newAccessory('ruffle', { kind: 'Ruffle', type: typed, unit: 'm' })] }
  if (ruffle.type.trim() !== '' && ruffle.type.trim() !== typed) return row
  return { ...row, values, accessories: lines.map((line) => (line === ruffle ? { ...line, type: typed } : line)) }
}
