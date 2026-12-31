/*
 * What the SKU master's worked-out columns say (Ravi, 24 Dec: his list of 26 columns).
 * Fabric 2 is the ruffle's cloth and Fabric 3 the piping's: both are read from the SKU's
 * accessory lines, as filler is, so each fact is kept in one place only.
 *
 * Errors: nothing throws. A SKU without the thing is blank; one that has it with a detail
 * nobody has filled in says so, so a gap is never read as "none".
 */
import { Bars3BottomLeftIcon } from '@heroicons/react/24/outline'
import type { FilterField, Master, MasterRow } from '../masterShape.ts'
import type { Accessory } from './skuAccessories.ts'
import { accessoriesOf, accessoryDetails, accessoryUse, hasAccessory } from './skuAccessories.ts'

export const NOT_FILLED_IN = 'Not filled in'

const linesOf = (kind: string, row: MasterRow): Accessory[] => accessoriesOf(row).filter((line) => line.kind === kind)
const eachOnce = (words: string[]): string => [...new Set(words.map((w) => w.trim()).filter(Boolean))].join(', ')

/* ==== FABRIC 2 (RUFFLE) AND FABRIC 3 (PIPING) ==== */

export const yesWhenIn = (kind: string) => (row: MasterRow): string => (hasAccessory(kind)(row) ? 'Yes' : '')

/* The cloth's name alone (Ravi, 26 Dec: no Yes); a ruffle whose cloth nobody has named says so. */
export const extraFabricOf = (kind: string) => (row: MasterRow): string => {
  const lines = linesOf(kind, row)
  if (lines.length === 0) return ''
  return eachOnce(lines.map((line) => line.type)) || NOT_FILLED_IN
}

export const extraFabricColourOf = (kind: string) => (row: MasterRow): string => eachOnce(linesOf(kind, row).map((line) => line.colour))

/* Metres as a figure, so it sorts and adds up in Excel; words when there are several lines or another unit. */
export const extraFabricUseOf = (kind: string) => (row: MasterRow): string | number => {
  const lines = linesOf(kind, row).filter((line) => line.use.trim() !== '')
  if (lines.length === 1 && lines[0].unit === 'm') return Number(lines[0].use)
  return lines.map(accessoryUse).join(' + ')
}

/* The cloths of a row's ruffles and pipings, by name; a line whose cloth is not filled in names none. */
export const trimFabricsOf = (row: MasterRow): string[] =>
  ['Ruffle', 'Piping'].flatMap((kind) => linesOf(kind, row)).map((line) => line.type.trim()).filter(Boolean)

/* Every cloth a SKU or recipe is made of: Fabric 1, the ruffle's and the piping's. */
export const clothNamesOf = (row: MasterRow): string[] => [String(row.values.fabric ?? '').trim(), ...trimFabricsOf(row)].filter(Boolean)

/* ==== FILLER ==== */

export function fillerOf(row: MasterRow): string {
  return linesOf('Filler', row).map((line) => [accessoryDetails(line), accessoryUse(line)].filter(Boolean).join(', ') || NOT_FILLED_IN).join('; ')
}

/* ==== WHAT IS LEFT FOR THE ACCESSORIES COLUMN ==== */

const OWN_COLUMN_OF: Record<string, string> = { Ruffle: 'fabric2', Piping: 'fabric3', Filler: 'filler' }

/* Zips, hooks, laces, buttons: the lines no other column of this master shows. */
export function otherAccessoriesOf(master: Master, row: MasterRow): Accessory[] {
  const columns = new Set((master.workedColumns ?? []).map((c) => c.key))
  return accessoriesOf(row).filter((line) => !columns.has(OWN_COLUMN_OF[line.kind]))
}

/* ==== CHOICES THE SKU MASTER AND THE RECIPE BUCKET SHARE ==== */

/* The cloths of ruffles and pipings stand in accessory lines and not in a box, so they have a tick list of their own; a fabric's panel opens it. */
export const TRIM_FABRIC_LIST = 'trimFabric'
export const TRIM_FABRICS: FilterField = { key: TRIM_FABRIC_LIST, label: 'Ruffle or piping fabric', icon: Bars3BottomLeftIcon, tone: 'masters', valuesOf: trimFabricsOf }
