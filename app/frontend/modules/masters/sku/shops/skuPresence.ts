/*
 * What the SKU form says about where a SKU is (Ravi, 21 Dec). Figures this page
 * cannot read yet say so in words: made-up samples looked like real stock beside
 * a real SKU (Ravi, 23 Dec). The live look-up replaces NOT_CONNECTED here.
 */
import type { MasterRow } from '../../shared/masterShape.ts'
import { platformsListedOn } from './shops.ts'
import type { Shop } from './shops.ts'

export type PresenceLine = { label: string; value: string }

export const NOT_CONNECTED = 'Not connected yet'
const READ_FROM_THE_ERP_LATER = ['Sales class', 'In production', 'FG store', 'Amazon FBA']

export function whereItIs(row: MasterRow, shops: Shop[]): PresenceLine[] {
  return [
    ...READ_FROM_THE_ERP_LATER.map((label) => ({ label, value: NOT_CONNECTED })),
    { label: 'Listed on', value: platformsListedOn(row, shops).join(', ') || 'No ASIN, and no shop says Yes' },
  ]
}
