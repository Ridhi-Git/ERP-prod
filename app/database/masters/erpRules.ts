/*
 * The ruffle and printing rules as the old Masters page keeps them (Ravi, 30 Dec): pt_masters/ruffleRule and pt_masters/printRule,
 * each one list of rules. Only the boxes that were changed move; the list is read fresh and written only if nobody has changed it
 * meanwhile, so two people's rules never write over each other.
 *
 * Errors: a figure or cloth the old screen would refuse is a sentence naming the product, and then nothing is written.
 */
import type { MasterRow } from '../../frontend/modules/masters/shared/masterShape.ts'
import { BY_WIDTH, DIRECTION_WORDS, ISSUE_WORDS, LAY_WORDS, PRINTED_WORDS, PRINT_RULES_ID, RUFFLE_RULES_ID, printKeyOf, ruffleKeyOf, ruleRowId } from '../../frontend/modules/masters/rules/ruleLists.ts'
import type { ErpHost, ErpRecord } from '../erpHost.ts'
import { changedFields } from './erpSave.ts'
import type { ErpFields, ErpValue } from './erpSave.ts'
import { isRecord } from './erpRead.ts'
import type { Change, ErpList, ErpSaved } from './erpRegister.ts'
import { words } from './erpRegister.ts'

type RuleList = {
  node: string
  /* the boxes that name the product */
  product: string[]
  keyOf: (row: Pick<MasterRow, 'values'>) => string
  valuesOf: (rule: ErpRecord) => MasterRow['values']
  fieldsOf: (row: MasterRow) => ErpFields
  /* the rule with the changed boxes, as it is to be kept; null when it says nothing any more */
  ruleAfter: (rule: ErpRecord, cloths: string[]) => ErpRecord | null
}

const text = (value: unknown): string => String(value ?? '').trim()
/* the screen's word for what the ERP keeps, and back; anything not listed, such as a cloth's name, stays as it is */
const shown = (map: Record<string, unknown>, kept: unknown): string => Object.keys(map).find((word) => map[word] === kept) ?? text(kept)
const keptAs = <T>(map: Record<string, T>, word: string): T | string => (word in map ? map[word] : word)
const figure = (typed: string): number | string => (typed === '' || !Number.isFinite(Number(typed)) ? typed : Number(typed))

function clothProblem(cloth: unknown, cloths: string[]): void {
  if (text(cloth) !== '' && !cloths.includes(text(cloth))) throw new Error(`"${text(cloth)}" is not in the Fabric Type list.`)
}

const RUFFLE: RuleList = {
  node: 'pt_masters/ruffleRule',
  product: ['subtype', 'size'],
  keyOf: ruffleKeyOf,
  valuesOf: (rule) => ({ subtype: text(rule.subtype), size: text(rule.size), fabric: text(rule.fabric), meters: figure(text(rule.meters)) }),
  fieldsOf: (row) => ({ fabric: words(row, 'fabric'), meters: figure(words(row, 'meters')) }),
  ruleAfter: (rule, cloths) => {
    const fabric = text(rule.fabric), meters = text(rule.meters)
    clothProblem(fabric, cloths)
    if (meters !== '' && !(Number(meters) > 0)) throw new Error('The metres a piece takes must be more than nothing.')
    if (fabric === '' && meters === '') return null
    return { ...rule, fabric, meters: meters === '' ? '' : Math.round(Number(meters) * 1000) / 1000 }
  },
}

const MOST_PANELS = 20
const PRINT_BOXES = ['print', 'fabric', 'dir', 'issueAs', 'lay', 'panels']

const PRINT: RuleList = {
  node: 'pt_masters/printRule',
  product: ['articleType', 'subtype'],
  keyOf: printKeyOf,
  valuesOf: (rule) => ({
    articleType: text(rule.articleType), subtype: text(rule.subtype), printed: rule.print === undefined ? '' : shown(PRINTED_WORDS, rule.print),
    fabric: shown(BY_WIDTH, rule.fabric), direction: shown(DIRECTION_WORDS, rule.dir), lay: shown(LAY_WORDS, rule.lay),
    issueAs: shown(ISSUE_WORDS, rule.issueAs), panels: figure(text(rule.panels)),
  }),
  fieldsOf: (row) => ({
    print: keptAs<boolean>(PRINTED_WORDS, words(row, 'printed')), fabric: keptAs(BY_WIDTH, words(row, 'fabric')),
    dir: keptAs(DIRECTION_WORDS, words(row, 'direction')), lay: keptAs(LAY_WORDS, words(row, 'lay')),
    issueAs: keptAs(ISSUE_WORDS, words(row, 'issueAs')), panels: figure(words(row, 'panels')),
  }),
  ruleAfter: (rule, cloths) => {
    if (rule.fabric !== '*') clothProblem(rule.fabric, cloths)
    const panels = text(rule.panels)
    if (panels !== '' && !(Number(panels) > 0 && Number(panels) <= MOST_PANELS)) {
      throw new Error('Panels a piece is how many rectangles one piece takes: 1 for a tablecloth, 2 for a quilt.')
    }
    /* an empty box means nothing was said, which is not the same as a rule that says nothing */
    const said = Object.fromEntries(Object.entries(rule).filter(([box, value]) => !PRINT_BOXES.includes(box) || text(value) !== ''))
    if (!PRINT_BOXES.some((box) => box in said)) return null
    return panels === '' ? said : { ...said, panels: Number(panels) }
  },
}

/* the list is stored as one array; an object of the same rules reads the same */
const rulesIn = (node: unknown): ErpRecord[] => Object.values((node ?? {}) as object).filter(isRecord)

async function readRules(host: ErpHost, list: RuleList): Promise<MasterRow[]> {
  return rulesIn(await host.get(list.node)).map((rule) => ({ id: ruleRowId(list.keyOf({ values: list.valuesOf(rule) })), isActive: true, values: list.valuesOf(rule) }))
}

const clothsInUse = async (host: ErpHost): Promise<string[]> =>
  Object.values((await host.get('pt_masters/fabricType')) ?? {}).filter(isRecord).filter((entry) => entry.active !== false).map((entry) => text(entry.desc || entry.code))

async function saveRules(host: ErpHost, list: RuleList, { before, put }: Change): Promise<ErpSaved> {
  const was = new Map(before.map((row) => [row.id, row]))
  const blank: MasterRow = { id: '', isActive: true, values: {} }
  const changed = put.map((row) => ({ row, fields: changedFields(list.fieldsOf(was.get(row.id) ?? blank), list.fieldsOf(row)) }))
    .filter(({ fields }) => Object.keys(fields).length > 0)
  if (changed.length === 0) return { keys: {} }
  const stored = await host.get(list.node)
  const cloths = await clothsInUse(host)
  let rules = rulesIn(stored)
  for (const { row, fields } of changed) rules = withRule(list, rules, { row, fields, cloths, by: host.user.email })
  if (await host.cas(list.node, stored ?? null, rules)) {
    throw new Error(`${words(changed[0].row, list.product[0])} ${words(changed[0].row, list.product[1])}: somebody changed these rules just now, so nothing was saved. Press Reload, then make the change again.`)
  }
  return { keys: {} }
}

type RuleChange = { row: MasterRow; fields: Record<string, ErpValue>; cloths: string[]; by: string }

/* The rules with one product's rule replaced, added or taken away. */
function withRule(list: RuleList, rules: ErpRecord[], { row, fields, cloths, by }: RuleChange): ErpRecord[] {
  const key = list.keyOf(row)
  const isThis = (rule: ErpRecord) => list.keyOf({ values: list.valuesOf(rule) }) === key
  const existing = rules.find(isThis)
  const product = Object.fromEntries(list.product.map((box) => [box, words(row, box)]))
  const name = list.product.map((box) => words(row, box)).filter(Boolean).join(' ')
  let next: ErpRecord | null
  try {
    next = list.ruleAfter({ ...product, ...existing, ...fields, by, at: new Date().toISOString() }, cloths)
  } catch (error) {
    throw new Error(`${name}: ${(error as Error).message}`)
  }
  const rest = rules.filter((rule) => !isThis(rule))
  return next ? [...rest, next] : rest
}

const ruleList = (list: RuleList): ErpList => ({ read: (host) => readRules(host, list), save: (host, change) => saveRules(host, list, change) })

export const RULE_ERP_LISTS: Record<string, ErpList> = { [RUFFLE_RULES_ID]: ruleList(RUFFLE), [PRINT_RULES_ID]: ruleList(PRINT) }
