/*
 * A list as it is when the ERP keeps it (Ravi, 30 Dec): no Active switch, as the ERP has none here, a SKU is deleted with a button,
 * and boxes the ERP has no place for are not offered, so nothing typed is ever dropped.
 *
 * Errors: none.
 */
import { VENDOR_BOOK_TYPES } from '../../../../database/masters/erpStore.ts'
import { COMPANY_PROFILE_ID } from '../../../../database/masters/ownLists.ts'
import type { Master, RowDeleting } from './masterShape.ts'
import { neverAGap, text, wide } from './masterShape.ts'
import { skuInErp } from '../sku/erp-sheet/skuInErp.ts'
import type { SkuKnown } from '../sku/erp-sheet/skuInErp.ts'
import { ERP_GROUPS } from '../masterList.ts'

const SKU_DELETING: RowDeleting = {
  word: 'SKU',
  whatHappens: () => 'It is taken out of the ERP for everybody, and a copy goes to the recycle bin. A SKU that orders, job work, cutting, press or quality records use cannot be deleted.',
}

/* The cloth name the SKUs carry, which the Greige Desk finds this fabric by; the old "+ Add fabric" asked it (review, 30 Dec). */
const APP_FABRIC = neverAGap(wide(text('appFabric', 'App fabric (as SKUs name it)')))

/* the boxes of the ERP's vendor book and of its purchase-order settings */
const BOXES_IN_ERP: Record<string, string[]> = {
  vendors: ['name', 'type', 'work', 'contact', 'phone', 'address', 'city', 'state', 'pincode', 'gstin', 'pan', 'registration', 'tds', 'note'],
  [COMPANY_PROFILE_ID]: ['name', 'address', 'phone', 'email', 'gstin', 'terms'],
}

export function masterInErp(master: Master, known?: SkuKnown): Master {
  /* the word lists and rules are the ERP's own, described as it keeps them: a word can be retired */
  if (ERP_GROUPS.some((group) => group.masters.some((own) => own.id === master.id))) return master
  if (master.id === 'sku') return { ...skuInErp(master, known), hasNoState: true, deleting: SKU_DELETING }
  const boxes = BOXES_IN_ERP[master.id]
  const shown = boxes ? withBoxesOnly(master, boxes) : master
  if (master.id === 'vendors') return { ...withVendorBookTypes(shown), hasNoState: true }
  if (master.id === 'greige-rfd') return { ...shown, fields: [...shown.fields, APP_FABRIC], hasNoState: true }
  return { ...shown, hasNoState: true }
}

function withBoxesOnly(master: Master, boxes: string[]): Master {
  const isHeld = (key: string) => boxes.includes(key)
  return {
    ...master,
    fields: master.fields.filter((field) => isHeld(field.key)),
    formSections: master.formSections?.map((section) => ({ ...section, keys: section.keys.filter(isHeld) })).filter((section) => section.keys.length > 0),
    usualColumns: master.usualColumns?.map((group) => ({ ...group, keys: group.keys.filter(isHeld) })).filter((group) => group.keys.length > 0),
    workedColumns: undefined,
    filterTicks: master.filterTicks?.filter((group) => group.name !== 'Printers'),
  }
}

const withVendorBookTypes = (master: Master): Master => ({
  ...master,
  fields: master.fields.map((field) => (field.key === 'type' ? { ...field, choices: Object.keys(VENDOR_BOOK_TYPES) } : field)),
})
