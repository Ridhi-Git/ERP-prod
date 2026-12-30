/*
 * Every master list of the Ridhi ERP, in the groups the new Masters page
 * shows them (Ravi, 19 Dec: "show all the masters of our site"). Each list is
 * described in its own folder; a new list is added here as one line.
 * The SKU master and the BOM page take their shops and drop-downs from the last two lists, as those are now (26 Dec), and share the process types used so far (28 Dec).
 */
import type { Master, MasterGroup, MasterRow } from './shared/masterShape.ts'
import { SKU_MASTER, skuMasterWith } from './sku/skuMaster.ts'
import { shopsFromRows } from './sku/shops/shops.ts'
import { RECIPE_BUCKET } from './recipe/recipeMaster.ts'
import { VENDORS, vendorsInSharedCopy } from './vendors/vendorsMaster.ts'
import { FABRICS } from './greige-rfd/greigeRfdMaster.ts'
import { ACCESSORIES, withDepartmentsInUse } from './accessories/accessoriesMaster.ts'
import { COMPANY, COMPANY_PROFILE, withPlatformsInUse } from './company/companyMaster.ts'
import { withDyeingInUse } from './shared/accessories/dyeing.ts'
import { withAccessoryPicks } from './shared/accessories/pickLists.ts'
import { ACCESSORIES_ID, COMPANY_ID, startingRows } from '../../../database/masters/ownLists.ts'
import { isSharedCopy } from '../../../database/masters/sharedCopy.ts'
import { erpHost } from '../../../database/erpHost.ts'
import { WORD_MASTERS, withParentChoices, withSkuUse, isCountedList } from './word-lists/wordLists.ts'
import { PRINT_RULES, RUFFLE_RULES, isRuleList, ruleRowsOf, withRuleFabrics } from './rules/ruleLists.ts'

export const MASTER_GROUPS: MasterGroup[] = [
  {
    name: 'Products',
    about: 'What we sell and how each piece is named.',
    tone: 'production',
    masters: [
      /* One table for everything that builds a SKU (Ravi, 21 Dec: "merge the things of SKU in one"):
       * the old separate lists for SKU codes, article type and subtype, size, colour and pack of are columns here. */
      SKU_MASTER,
      RECIPE_BUCKET,
    ],
  },
  {
    name: 'Fabric and printing',
    about: 'Cloth from greige to RFD, and how it is printed.',
    tone: 'store',
    masters: [
      FABRICS,
    ],
  },
  {
    name: 'Vendors',
    about: 'Who prints, supplies and does job work for us.',
    tone: 'corporate',
    masters: [VENDORS],
  },
  {
    name: 'Accessories',
    about: 'What goes on and around each piece.',
    tone: 'masters',
    masters: [ACCESSORIES],
  },
  {
    name: 'Company',
    about: 'Our own details and the shops we sell in.',
    tone: 'mis',
    masters: [COMPANY],
  },
]

export const ALL_MASTERS: Master[] = MASTER_GROUPS.flatMap((g) => g.masters)

/* The old Masters page's other lists, which only the ERP keeps (Ravi, 30 Dec), so they show only inside it. */
export const ERP_GROUPS: MasterGroup[] = [
  {
    name: 'Words the forms accept',
    about: 'Every entry form is checked against these.',
    tone: 'masters',
    masters: [WORD_MASTERS.articleTypes, WORD_MASTERS.subtypes, WORD_MASTERS.colours, WORD_MASTERS.sizes, WORD_MASTERS.fabricTypes,
      WORD_MASTERS.packs, WORD_MASTERS.employmentTypes, WORD_MASTERS.departments],
  },
  { name: 'Rules', about: 'What a ruffle takes, and what is printed on what.', tone: 'production', masters: [RUFFLE_RULES, PRINT_RULES] },
]

/* asked when needed, as the ERP hands itself over at sign-in */
export const masterGroups = (): MasterGroup[] => (erpHost() ? [...MASTER_GROUPS, ...ERP_GROUPS] : MASTER_GROUPS)
export const allMasters = (): Master[] => masterGroups().flatMap((g) => g.masters)

export function masterById(id: string): Master | undefined {
  return allMasters().find((m) => m.id === id)
}

/* What a list is called in a message; the company's own details have no page of their own. */
export const nameOfList = (id: string): string => [...allMasters(), COMPANY_PROFILE].find((m) => m.id === id)?.name ?? id

/* The master with the shops and accessories of today. Until those lists are up, or if one cannot be opened, the ones they start from stand in. */
export function withOwnLists(master: Master, rowsOf: Partial<Record<string, MasterRow[]>>, isShared = isSharedCopy): Master {
  if (master.id === VENDORS.id) return isShared ? vendorsInSharedCopy(master) : master
  const rowsIn = (id: string) => rowsOf[id] ?? startingRows(id)
  const withDyeing = (list: Master) => withDyeingInUse(list, [...rowsIn('sku'), ...rowsIn('recipe')])
  if (master.id === 'sku') return withDyeing(withAccessoryPicks(skuMasterWith(shopsFromRows(rowsIn(COMPANY_ID))), rowsIn(ACCESSORIES_ID)))
  if (master.id === COMPANY_ID) return withPlatformsInUse(master, rowsIn(COMPANY_ID))
  if (master.id === ACCESSORIES_ID) return withDepartmentsInUse(master, rowsIn(ACCESSORIES_ID))
  if (master.id === 'recipe') return withDyeing(withAccessoryPicks(master, rowsIn(ACCESSORIES_ID)))
  return withRuleFabrics(withParentChoices(master, rowsOf), rowsOf)
}

/* The lists as the page shows them: a rule row for every product of the SKUs, and beside each word the SKUs that say it. */
export function withSkuRows<List extends { rows: MasterRow[] }>(lists: Partial<Record<string, List>>): Record<string, List> {
  const skus = lists.sku?.rows
  const rowsFor = (id: string, rows: MasterRow[]) => {
    if (!skus) return rows
    if (isRuleList(id)) return ruleRowsOf(id, rows, skus)
    return isCountedList(id) ? withSkuUse(id, rows, skus) : rows
  }
  return Object.fromEntries(Object.entries(lists).map(([id, list]) => [id, { ...list!, rows: rowsFor(id, list!.rows) }])) as Record<string, List>
}
