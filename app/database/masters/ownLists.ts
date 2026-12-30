/*
 * The lists this site holds by itself (Ravi, 26 Dec): our accessories, our shops and the company's own details. The ERP has none of
 * them, so they start from the rows below and are kept on this PC only. Nothing can be read again for them, so they have no Reload.
 *
 * Errors: nothing here throws. Until somebody changes one of these lists nothing is stored, and its starting rows show.
 */
import type { MasterRow } from '../../frontend/modules/masters/shared/masterShape.ts'
import { SHOPS } from '../../frontend/modules/masters/sku/shops/shops.ts'

export const ACCESSORIES_ID = 'accessories'
export const COMPANY_ID = 'company'
export const COMPANY_PROFILE_ID = 'company-profile'
export const OWN_LIST_IDS = [ACCESSORIES_ID, COMPANY_ID, COMPANY_PROFILE_ID]
export const isOwnList = (listId: string): boolean => OWN_LIST_IDS.includes(listId)

/* The accessories the site itself knows, by the id of their row: a new name on the page does not cut them off from their boxes. */
export const ACCESSORY_ROWS = {
  polybag: 'accessory-polybag', box: 'accessory-box', label: 'accessory-label', tag: 'accessory-tag',
  zip: 'accessory-zip', hook: 'accessory-hook', filler: 'accessory-filler', lace: 'accessory-lace', button: 'accessory-button',
}

/* Which department puts each accessory on the piece (Ravi, 28 Dec): labels are sewn on, tags go on at packing. */
export const DEPARTMENTS = ['Packing', 'Stitching', 'Filling']
const [PACKING, STITCHING, FILLING] = DEPARTMENTS
const STARTING_DEPARTMENT: Record<string, string> = {
  [ACCESSORY_ROWS.polybag]: PACKING, [ACCESSORY_ROWS.box]: PACKING, [ACCESSORY_ROWS.tag]: PACKING,
  [ACCESSORY_ROWS.label]: STITCHING, [ACCESSORY_ROWS.zip]: STITCHING, [ACCESSORY_ROWS.hook]: STITCHING, [ACCESSORY_ROWS.lace]: STITCHING, [ACCESSORY_ROWS.button]: STITCHING,
  [ACCESSORY_ROWS.filler]: FILLING,
}
/* A row kept on a PC before 28 Dec does not say its department. */
export const withDepartment = (row: MasterRow): MasterRow =>
  ('department' in row.values ? row : { ...row, values: { ...row.values, department: STARTING_DEPARTMENT[row.id] ?? '' } })

/* The words the SKUs and recipes used on 26 Dec. A blank is what nobody has told yet. */
const accessory = (id: string, name: string, types = '', sizes = ''): MasterRow => withDepartment({ id, isActive: true, values: { name, types, sizes, note: '' } })
const startingAccessories = (): MasterRow[] => [
  accessory(ACCESSORY_ROWS.polybag, 'Polybag', 'LD bag, PP', '6x6, 9x9, 10x6, 10x8, 10x10, 12x10, 12x16, 14x10, 14x12, 16x28'),
  accessory(ACCESSORY_ROWS.box, 'Box', '', '4.3x4.3x2.2, 6x4.5x4.5, 14x5x5, 14x10x5, 15.5x4.5x4.5, 15.5x9x4.5, 15.5x18x4.5, 16x10x5, 16x11x5.25, 16x13x6.5'),
  accessory(ACCESSORY_ROWS.label, 'Label'),
  accessory(ACCESSORY_ROWS.tag, 'Tag'),
  accessory(ACCESSORY_ROWS.zip, 'Zip', '', '16 in, 18 in, 20 in, 24 in, 30 in, 40 in'),
  accessory(ACCESSORY_ROWS.hook, 'Hook'),
  accessory(ACCESSORY_ROWS.filler, 'Filler'),
  accessory(ACCESSORY_ROWS.lace, 'Lace'),
  accessory(ACCESSORY_ROWS.button, 'Button'),
]

/* A shop's row goes by the key its Yes and No answers are kept under. */
const startingShops = (): MasterRow[] => SHOPS.map(({ key, platform, seller }) => ({ id: key, isActive: true, values: { seller, platform, link: '' } }))

export function startingRows(listId: string): MasterRow[] {
  if (listId === ACCESSORIES_ID) return startingAccessories()
  return listId === COMPANY_ID ? startingShops() : []
}
