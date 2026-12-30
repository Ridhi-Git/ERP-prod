/*
 * The Company details page (Ravi, 26 Dec): our own details on top, and our shops as the list below. Each shop is one Yes or No
 * column of the SKU master and Bulk edit, so a shop added, renamed or deleted here is added, renamed or deleted there.
 */
import { BuildingOffice2Icon } from '@heroicons/react/24/outline'
import { COMPANY_ID, COMPANY_PROFILE_ID } from '../../../../database/masters/ownLists.ts'
import { counted } from '../shared/parts/counted.ts'
import { sameSpelling } from '../recipe/recipes.ts'
import { wordsInList } from '../shared/accessories/pickLists.ts'
import { withPicksFor, wordsUsedIn } from '../shared/card/picksInUse.ts'
import type { Master, MasterRow } from '../shared/masterShape.ts'
import { inFormat, own, required, text, tick, isBlank, wide } from '../shared/masterShape.ts'
import { CUSTOM_KEY, newShopKey, shopFromRow, SHOP_PLATFORMS } from '../sku/shops/shops.ts'

/* ==== THE SHOPS ==== */

const headingOf = (row: MasterRow): string => shopFromRow(row).label

export const COMPANY: Master = {
  id: COMPANY_ID,
  name: 'Company details',
  about: 'Our address and tax details, and every shop we sell in.',
  icon: BuildingOffice2Icon,
  addLabel: 'New shop',
  searchHint: 'Search shop, platform, link…',
  hasExcel: true,
  rowKeyOf: (row) => sameSpelling(headingOf(row)),
  rowNameOf: headingOf,
  newRowIdOf: (row, rows) => newShopKey(row, rows),
  fields: [
    own(wide(text('seller', 'Brand or shop name'))),
    own(required({ ...text('platform', 'Platform'), picks: SHOP_PLATFORMS })),
    own(wide(inFormat('web', text('link', 'Shop link')))),
  ],
  workedColumns: [{ key: 'heading', label: 'Column in the SKU master', value: headingOf, isWide: true }],
  rowGroups: { key: 'platform', order: SHOP_PLATFORMS },
  filterFields: [{ key: 'platform', icon: BuildingOffice2Icon, tone: 'mis' }],
  filterTicks: [{ name: 'To check', ticks: [tick('noLink', 'No shop link', (row) => row.id !== CUSTOM_KEY && isBlank('link')(row))] }],
  fixedBoxOf: (row, key) => (row.id === CUSTOM_KEY && key !== 'link' ? 'Custom orders and their SKU codes go by this name.' : undefined),
  deleting: {
    word: 'shop',
    whatHappens: ({ id }, { sku }) => `${soldThere(id, sku)} Its column leaves the SKU master and Bulk edit. The Yes and No answers stay kept, and come back if you add this shop again.`,
    whyNot: (row) => (row.id === CUSTOM_KEY ? 'Custom orders and their SKU codes need this one, so it cannot be deleted.' : undefined),
  },
}

function soldThere(shopKey: string, skus: MasterRow[] | undefined): string {
  if (!skus) return 'The SKU master is not open on this PC yet, so its Yes answers cannot be counted.'
  const count = skus.filter((sku) => sku.isActive && sku.values[shopKey] === 'Yes').length
  return count === 0 ? 'No SKU says Yes for this shop.' : `${counted(count, 'SKU')} ${count === 1 ? 'says' : 'say'} Yes for this shop.`
}

/* The page offering the platforms its shops are on already, so "Meesho" is not typed a second way and counted as two. */
export function withPlatformsInUse(master: Master, rows: MasterRow[]): Master {
  const picks = wordsUsedIn(rows.filter((row) => row.id !== CUSTOM_KEY), ['platform'], SHOP_PLATFORMS)
  return { ...withPicksFor(master, ['platform'], picks), rowGroups: { key: 'platform', order: picks } }
}

/* "10 shops: Amazon 3, Shopify 2, Etsy 5". Custom is no shop but our own orders. */
export function shopCountText(rows: MasterRow[]): string {
  const platforms = rows.filter((row) => row.isActive && row.id !== CUSTOM_KEY).map((row) => shopFromRow(row).platform)
  if (platforms.length === 0) return 'No shops yet'
  const perPlatform = [...new Set(platforms)].map((platform) => `${platform} ${platforms.filter((other) => other === platform).length}`)
  return `${counted(platforms.length, 'shop')}: ${perPlatform.join(', ')}`
}

/* ==== THE COMPANY ITSELF ==== */

/* One row and no table: the card on top of the page. */
export const COMPANY_PROFILE: Master = {
  id: COMPANY_PROFILE_ID,
  name: 'Company details',
  about: 'The company’s own address, contact and tax details.',
  icon: BuildingOffice2Icon,
  addLabel: 'New company details',
  isOneRow: true,
  fields: [
    text('name', 'Company name'), text('address', 'Office address'), text('city', 'City'), text('state', 'State'), inFormat('pincode', text('pincode', 'Pincode')), text('factoryAddress', 'Factory address'),
    inFormat('phone', text('phone', 'Phone')), inFormat('email', text('email', 'Email')), inFormat('web', text('website', 'Website')),
    { ...text('pages', 'Other pages'), isList: true, hint: 'Put a comma between two, such as the Instagram and Facebook pages' },
    inFormat('gstin', text('gstin', 'GSTIN')), inFormat('pan', text('pan', 'PAN')), text('note', 'Note'),
    /* printed at the foot of every purchase order (Ravi, 30 Dec) */
    { ...text('terms', 'Default terms'), isLong: true },
  ],
  formSections: [
    { name: 'Company', keys: ['name', 'address', 'city', 'state', 'pincode', 'factoryAddress'] },
    { name: 'Contact', keys: ['phone', 'email'] },
    { name: 'Tax numbers', keys: ['gstin', 'pan'] },
    { name: 'Website and pages', keys: ['website', 'pages'] },
    { name: 'Purchase orders', keys: ['terms'] },
    { name: 'Note', keys: ['note'] },
  ],
}

export type CompanyFact = { label: string; text: string; links?: string[] }
export type CompanyPart = { name: string; facts: CompanyFact[] }

/* The company's details as its page shows them, blanks too, so everybody sees what is still to be filled in (Ravi, 28 Dec: the page of a company, not a table). */
export function companyParts({ values }: Pick<MasterRow, 'values'>): CompanyPart[] {
  const said = (key: string) => String(values[key] ?? '').trim()
  const fact = (label: string, key: string): CompanyFact => ({ label, text: said(key) })
  const office = ['address', 'city', 'state', 'pincode'].map(said).filter(Boolean).join(', ')
  return [
    { name: 'Address', facts: [{ label: 'Office', text: office }, fact('Factory', 'factoryAddress')] },
    { name: 'Contact', facts: [fact('Phone', 'phone'), fact('Email', 'email')] },
    { name: 'Tax numbers', facts: [fact('GSTIN', 'gstin'), fact('PAN', 'pan')] },
    ...(said('terms') ? [{ name: 'Purchase orders', facts: [fact('Default terms', 'terms')] }] : []),
    { name: 'Website and pages', facts: [{ ...fact('Website', 'website'), links: said('website') ? [said('website')] : [] }, { ...fact('Other pages', 'pages'), links: wordsInList(said('pages')) }] },
    ...(said('note') ? [{ name: 'Note', facts: [fact('Note', 'note')] }] : []),
  ]
}

/* Inside the ERP: the details every purchase order carries (Ravi, 30 Dec), and nothing the ERP does not keep. */
export function poParts({ values }: Pick<MasterRow, 'values'>): CompanyPart[] {
  const fact = (label: string, key: string): CompanyFact => ({ label, text: String(values[key] ?? '').trim() })
  return [
    { name: 'Address', facts: [fact('Office', 'address')] },
    { name: 'Contact', facts: [fact('Phone', 'phone'), fact('Email', 'email')] },
    { name: 'Tax numbers', facts: [fact('GSTIN', 'gstin')] },
    { name: 'Purchase orders', facts: [fact('Default terms', 'terms')] },
  ]
}
