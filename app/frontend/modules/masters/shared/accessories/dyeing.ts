/*
 * The process each cloth of a SKU or BOM goes through (Ravi, 28 Dec): one "process type" box right after the name of Fabric 1, Fabric 2 and
 * Fabric 3. The drop-down starts with Ravi's three and ends in "Others…"; a process typed there once on any of the three is offered from then on.
 * The boxes are still kept under their first names (…Dyeing), so nothing typed before is lost.
 *
 * Errors: nothing throws. Plenty of cloth goes through none, so a blank is never called a gap.
 */
import type { Master, MasterField, MasterRow } from '../masterShape.ts'
import { inListOrder, neverAGap, text } from '../masterShape.ts'
import { withPicksFor, wordsUsedIn } from '../card/picksInUse.ts'

export const FABRIC_1_DYEING = 'fabricDyeing'
export const RUFFLE_DYEING = 'fabric2Dyeing'
export const PIPING_DYEING = 'fabric3Dyeing'
export const DYEING_KEYS = [FABRIC_1_DYEING, RUFFLE_DYEING, PIPING_DYEING]

export const PROCESS_TYPES = ['Dyeing', 'Printing', 'RFD']

export const DYEING_FIELDS: MasterField[] = DYEING_KEYS.map((key, i) =>
  neverAGap({ ...text(key, `Fabric ${i + 1} process type`), arePicksInUse: true, startingPicks: PROCESS_TYPES }))

/* `rows`: the SKUs and the BOMs, which share their processes */
export function withDyeingInUse(master: Master, rows: MasterRow[]): Master {
  const typedOnes = wordsUsedIn(rows, DYEING_KEYS, PROCESS_TYPES).slice(PROCESS_TYPES.length)
  return withPicksFor(master, DYEING_KEYS, [...PROCESS_TYPES, ...inListOrder(typedOnes)])
}
