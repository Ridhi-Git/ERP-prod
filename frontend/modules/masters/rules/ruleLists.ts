/*
 * The old Masters page's two sets of rules (Ravi, 30 Dec): the ruffle cloth by sub category and size, and the printing rule by
 * category and sub category. Their rows come from the SKUs, so a product nobody remembered is still on the list; there is
 * nothing to add or delete, and emptying every box takes a rule away.
 *
 * Errors: nothing throws. Until the SKUs are up, only the rules already set show.
 */
import { PrinterIcon, QueueListIcon } from '@heroicons/react/24/outline'
import type { Master, MasterRow } from '../shared/masterShape.ts'
import { aboveZero, choice, isBlank, neverAGap, number, own, text, tick, wide } from '../shared/masterShape.ts'
import { accessoriesOf } from '../shared/accessories/skuAccessories.ts'
import { compareCells } from '../shared/masterRules.ts'
import { FABRIC_TYPES_ID, namesInUse, SKU_COUNT } from '../word-lists/wordLists.ts'

export const RUFFLE_RULES_ID = 'ruffle-rules'
export const PRINT_RULES_ID = 'print-rules'

/* The words on screen, and behind each what the ERP keeps. */
export const PRINTED_WORDS = { Printed: true, 'No printing': false }
export const BY_WIDTH = { 'Whichever wastes least (by width)': '*' }
export const DIRECTION_WORDS = { Horizontal: 'Horizontal', Vertical: 'Vertical' }
export const LAY_WORDS = { 'Width across the cloth (never turned)': 'width', 'Length across the cloth (always turned)': 'length' }
export const ISSUE_WORDS = { 'Running cloth (metres)': 'running', 'Cut pieces': 'cut' }

const words = (row: MasterRow, key: string): string => String(row.values[key] ?? '').trim()

/* ==== WHICH PRODUCT A RULE IS FOR, spelled as the old ERP matches it ==== */

export const ruffleKeyOf = ({ values }: Pick<MasterRow, 'values'>): string =>
  `${String(values.subtype ?? '').trim().toLowerCase()}|${String(values.size ?? '').trim().toLowerCase().replace(/\s+/g, '')}`
export const printKeyOf = ({ values }: Pick<MasterRow, 'values'>): string =>
  `${String(values.articleType ?? '').trim().toLowerCase()}|${String(values.subtype ?? '').trim().toLowerCase()}`
export const ruleRowId = (key: string): string => `rule-${key}`

/* ==== THE LISTS ==== */

/* the boxes that say which product the rule is for come from the SKUs */
const product = (key: string, label: string) => ({ ...own(wide(text(key, label))), isPartOfKey: true })
const FROM_SKUS = 'This comes from the SKUs.'
const fixedProduct = (...keys: string[]) => (_: MasterRow, key: string) => (keys.includes(key) ? FROM_SKUS : undefined)

export const RUFFLE_RULES: Master = {
  id: RUFFLE_RULES_ID,
  name: 'Ruffle fabric',
  about: 'What a ruffle piece takes: the fabric its ruffle is cut from, and the metres per piece. One rule covers every colour.',
  icon: QueueListIcon,
  hasExcel: true,
  hasNoState: true,
  isFromSkus: true,
  firstBoxOr: 'size',
  rowNameOf: (row) => `${words(row, 'subtype')} ${words(row, 'size')}`.trim(),
  fields: [product('subtype', 'Sub category'), product('size', 'Size'), choice('fabric', 'Ruffle fabric', []), aboveZero(number('meters', 'Metres per piece'))],
  fixedBoxOf: fixedProduct('subtype', 'size'),
  workedColumns: [SKU_COUNT],
  filterTicks: [{ name: 'To check', ticks: [tick('noRule', 'No fabric or metres yet', (row) => isBlank('fabric')(row) || isBlank('meters')(row))] }],
}

export const PRINT_RULES: Master = {
  id: PRINT_RULES_ID,
  name: 'Printing rules',
  about: 'Whether an article is printed at all, on which cloth, which way round, and whether the printer is given running cloth or cut pieces.',
  icon: PrinterIcon,
  hasExcel: true,
  hasNoState: true,
  isFromSkus: true,
  firstBoxOr: 'subtype',
  rowNameOf: (row) => `${words(row, 'articleType')} ${words(row, 'subtype')}`.trim(),
  fields: [
    product('articleType', 'Category'), product('subtype', 'Sub category'),
    choice('printed', 'Printed?', Object.keys(PRINTED_WORDS)),
    neverAGap(choice('fabric', 'On which cloth', Object.keys(BY_WIDTH))),
    neverAGap(choice('direction', 'Direction', Object.keys(DIRECTION_WORDS))),
    neverAGap(choice('lay', 'Which way it is laid', Object.keys(LAY_WORDS))),
    neverAGap(choice('issueAs', 'Given to the printer as', Object.keys(ISSUE_WORDS))),
    neverAGap(aboveZero(number('panels', 'Panels a piece'))),
  ],
  fixedBoxOf: fixedProduct('articleType', 'subtype'),
  workedColumns: [SKU_COUNT],
  filterTicks: [{ name: 'To check', ticks: [tick('noRule', 'No rule yet', (row) => ['printed', 'fabric', 'issueAs'].every((key) => isBlank(key)(row)))] }],
}

/* The fabric drop-downs offer the Fabric Type list. */
export function withRuleFabrics(master: Master, rowsOf: Partial<Record<string, MasterRow[]>>): Master {
  if (master.id !== RUFFLE_RULES_ID && master.id !== PRINT_RULES_ID) return master
  const cloths = namesInUse(rowsOf[FABRIC_TYPES_ID])
  const first = master.id === PRINT_RULES_ID ? Object.keys(BY_WIDTH) : []
  return { ...master, fields: master.fields.map((field) => (field.key === 'fabric' ? { ...field, choices: [...first, ...cloths] } : field)) }
}

/* ==== A ROW FOR EVERY PRODUCT OF THE SKUS ==== */

/* the subtype says so on most ruffle SKUs, the SKU's own ruffle line on the rest */
const isRuffleSku = (sku: MasterRow): boolean => /ruffle/i.test(words(sku, 'subtype')) || accessoriesOf(sku).some((line) => line.kind === 'Ruffle')

type Products = { isOf: (sku: MasterRow) => boolean; keyOf: (row: MasterRow) => string; boxes: string[] }
const PRODUCTS: Record<string, Products> = {
  [RUFFLE_RULES_ID]: { isOf: isRuffleSku, keyOf: ruffleKeyOf, boxes: ['subtype', 'size'] },
  [PRINT_RULES_ID]: { isOf: (sku) => words(sku, 'articleType') !== '' || words(sku, 'subtype') !== '', keyOf: printKeyOf, boxes: ['articleType', 'subtype'] },
}

export const isRuleList = (listId: string): boolean => listId in PRODUCTS

/* One row for each product of the SKUs, with its rule where one is set. */
export function ruleRowsOf(listId: string, set: MasterRow[], skus: MasterRow[]): MasterRow[] {
  const { isOf, keyOf, boxes } = PRODUCTS[listId]
  const ruleOf = new Map(set.map((row) => [row.id, row]))
  const rows = new Map<string, MasterRow>()
  for (const sku of skus.filter(isOf)) {
    const id = ruleRowId(keyOf(sku))
    const row = rows.get(id) ?? ruleOf.get(id) ?? { id, isActive: true, values: Object.fromEntries(boxes.map((box) => [box, words(sku, box)])) }
    rows.set(id, { ...row, values: { ...row.values, skus: Number(rows.get(id)?.values.skus ?? 0) + 1 } })
  }
  return [...rows.values()].sort((a, b) => boxes.reduce((order, box) => order || compareCells(a.values[box], b.values[box]), 0))
}
