/*
 * The Greige and RFD fabric list's description: its boxes and filters.
 */
import { Squares2X2Icon, Bars3BottomLeftIcon } from '@heroicons/react/24/outline'
import { sameSpelling } from '../recipe/recipes.ts'
import type { Master, MasterRow } from '../shared/masterShape.ts'
import { text, number, own, aboveZero, isBlank, neverAGap, tick } from '../shared/masterShape.ts'

/* ==== GREIGE AND RFD FABRIC ==== */

const isRfd = (row: MasterRow): boolean => !isBlank('rfd')(row)
const isGreigeOnly = (row: MasterRow): boolean => !isRfd(row)

/* An RFD cloth goes by its own name, cloth that is still greige by the greige's. */
export const fabricKeyOf = ({ values }: Pick<MasterRow, 'values'>): string => {
  if (sameSpelling(values.rfd)) return sameSpelling(values.rfd)
  return sameSpelling(values.greige) && `greige ${sameSpelling(values.greige)}`
}

export const FABRICS: Master = {
  id: 'greige-rfd',
  name: 'Greige and RFD fabric',
  about: 'Each RFD fabric with its greige, width and GSM.',
  icon: Squares2X2Icon,
  searchHint: 'Search fabric, greige, count…',
  addLabel: 'New fabric',
  hasExcel: true,
  /* a line of cloth that is greige only has no RFD name (24 Dec: such a line could not be edited at all) */
  firstBoxOr: 'greige',
  rowKeyOf: fabricKeyOf,
  rowNameOf: ({ values }) => String(values.rfd || (values.greige ? `${values.greige} (greige)` : '')),
  fields: [
    own(text('rfd', 'RFD fabric')), text('greige', 'Greige'), text('count', 'Count'), text('construction', 'Construction'),
    { ...aboveZero(number('greigeWidth', 'Greige width')), isGapFor: isGreigeOnly }, { ...aboveZero(number('rfdWidth', 'RFD width')), isGapFor: isRfd },
    aboveZero(number('gsm', 'GSM')), text('hsn', 'HSN'),
    /* the ERP's fabric list has no rates, so a blank one is nobody's gap */
    neverAGap(aboveZero(number('greigeRate', 'Greige rate'))), neverAGap(aboveZero(number('rfdRate', 'RFD rate'))),
  ],
  filterFields: [
    { key: 'greige', icon: Squares2X2Icon, tone: 'store' },
    { key: 'count', icon: Bars3BottomLeftIcon, tone: 'corporate' },
  ],
  filterTicks: [{ name: 'Kind', ticks: [tick('rfdOnly', 'RFD fabrics', isRfd), tick('greigeOnly', 'Greige only', isGreigeOnly)] }],
}
