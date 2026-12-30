/*
 * What a SKU or recipe is packed in, and a SKU's tags (Ravi, 26 Dec: polythene is a polybag, LD or PP, with its
 * size; the box has a Yes or No and a size of its own; Tag 1, Tag 2 and Tag 3).
 * Rows from the ERP, and those kept on a PC, still say it the old way and are read into these boxes here.
 *
 * Errors: nothing throws, and no old word is lost: one with no box of its own stays where it was or stands as it was typed.
 */
import type { MasterField, MasterRow } from '../masterShape.ts'
import { choice, isBlank, neverAGap, text } from '../masterShape.ts'
import type { Accessory } from './skuAccessories.ts'
import { accessoriesOf, accessoryDetails, accessoryUse } from './skuAccessories.ts'

/* ==== THE BOXES ==== */

/* Their types and sizes are picked from the Accessories page (pickLists.ts). */
/* what an old "Polythene" reads as until somebody picks LD bag or PP: a blank would say there is no polybag */
export const POLYBAG_OF_UNKNOWN_TYPE = 'Polybag'

const isBoxed = (row: MasterRow): boolean => row.values.box === 'Yes'
/* a SKU may have both, a polybag inside a box */
const isInPolybag = (row: MasterRow): boolean => !isBoxed(row) || !isBlank('polybagType')(row) || !isBlank('polybagSize')(row)

export const PACKING_FIELDS: MasterField[] = [
  { ...text('polybagType', 'Polybag type'), isGapFor: isInPolybag },
  { ...text('polybagSize', 'Polybag size'), isGapFor: isInPolybag },
  neverAGap(choice('box', 'Box', ['Yes', 'No'])),
  { ...text('boxSize', 'Box size'), isGapFor: isBoxed },
]
export const PACKING_KEYS = PACKING_FIELDS.map((field) => field.key)

export const TAG_KEYS = ['tag1', 'tag2', 'tag3']
export const TAG_FIELDS: MasterField[] = [
  { ...text('tag1', 'Tag 1'), wordsFrom: TAG_KEYS },
  neverAGap({ ...text('tag2', 'Tag 2'), wordsFrom: TAG_KEYS }),
  neverAGap({ ...text('tag3', 'Tag 3'), wordsFrom: TAG_KEYS }),
]

/* ==== PACKING SAID THE OLD WAY ==== */

type OldPacking = { packType: string; polytheneType?: string; packMaterial: string }

/* The old ERP has one size for either packing. Where it does not say which, the size is a polybag's: a box has three measures and those have two. */
export function packingBoxesFrom({ packType, polytheneType = '', packMaterial }: OldPacking): Record<string, string> {
  if (packType === 'Box') return { polybagType: polytheneType, polybagSize: '', box: 'Yes', boxSize: packMaterial }
  const unknownPacking = packType === 'Polythene' ? '' : packType
  const polybagType = [unknownPacking, polytheneType].filter(Boolean).join(', ') || (packType && POLYBAG_OF_UNKNOWN_TYPE)
  return { polybagType, polybagSize: packMaterial, box: '', boxSize: '' }
}

export function withPackingBoxes(row: MasterRow): MasterRow {
  if (!('packType' in row.values || 'packMaterial' in row.values)) return row
  const { packType, polytheneType, packMaterial, ...values } = row.values
  const words = (value: unknown) => String(value ?? '').trim()
  return { ...row, values: { ...packingBoxesFrom({ packType: words(packType), polytheneType: words(polytheneType), packMaterial: words(packMaterial) }), ...values } }
}

/* ==== TAGS THAT WERE ACCESSORY LINES ==== */

/* Each named tag goes to a tag box; a fourth one, or one without a name, stays among the accessories. Done once for a row: later, a tag
 * left over must not slide into a box somebody has cleared. */
export function withTagBoxes(row: MasterRow): MasterRow {
  if (TAG_KEYS.some((key) => key in row.values)) return row
  const moved = accessoriesOf(row).filter((line) => line.kind === 'Tag' && accessoryDetails(line) !== '').slice(0, TAG_KEYS.length)
  if (moved.length === 0) return row
  const boxes = Object.fromEntries(moved.map((line, i) => [TAG_KEYS[i], tagWords(line)]))
  return { ...row, values: { ...row.values, ...boxes }, accessories: accessoriesOf(row).filter((line) => !moved.includes(line)) }
}

/* "Wash care", or "Wash care, 2 pcs": one tag is what a tag box means, so only another number is said */
const tagWords = (line: Accessory): string => {
  const isOne = Number(line.use) === 1 && (line.unit === 'pcs' || line.unit === '')
  return [accessoryDetails(line), isOne ? '' : accessoryUse(line)].filter(Boolean).join(', ')
}
