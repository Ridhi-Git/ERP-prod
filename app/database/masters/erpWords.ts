/*
 * The old Masters page's lists of words (pt_masters/<list>) and the SKU base codes (pt_masters/skuCode), in the record shapes and
 * by the checks of the old screens (Ravi, 30 Dec): masters.js and sku-codes.js. A row keeps its key; only changed fields are
 * written, and a retired row stays.
 *
 * Errors: a change the old screen would refuse is a sentence naming the row, and then nothing is written.
 */
import type { MasterRow } from '../../frontend/modules/masters/shared/masterShape.ts'
import { ARTICLE_TYPES_ID, COLOURS_ID, DEPARTMENTS_ID, EMPLOYMENT_TYPES_ID, FABRIC_TYPES_ID, PACKS_ID, SIZES_ID, SUBTYPES_ID } from '../../frontend/modules/masters/word-lists/wordLists.ts'
import { HOME_BRAND, partsOfSku } from '../../frontend/modules/masters/sku/sku-codes/skuCodes.ts'
import type { ErpHost, ErpRecord } from '../erpHost.ts'
import { isRecordKey } from './erpSave.ts'
import type { ErpFields } from './erpSave.ts'
import { isRecord, recordsIn } from './erpRead.ts'
import { PartlyDone, readRegister, saveRegister, words } from './erpRegister.ts'
import type { Change, ErpList, Register, RowPair } from './erpRegister.ts'

const text = (value: unknown): string => String(value ?? '').trim()

/* ==== WORD LISTS ==== */

export const WORD_NODES: Record<string, string> = {
  [ARTICLE_TYPES_ID]: 'articleType', [SUBTYPES_ID]: 'articleSubtype', [COLOURS_ID]: 'colour', [SIZES_ID]: 'size',
  [FABRIC_TYPES_ID]: 'fabricType', [PACKS_ID]: 'packOf', [EMPLOYMENT_TYPES_ID]: 'employmentType', [DEPARTMENTS_ID]: 'department',
}
const nodeOf = (listId: string): string => `pt_masters/${WORD_NODES[listId]}`
const WIDEST_INCHES = 200

function wordRowOf(listId: string, key: string, record: ErpRecord): MasterRow {
  const values = {
    code: text(record.code), name: text(record.desc),
    ...(listId === SUBTYPES_ID && { parent: text(record.parentCode) }),
    ...(listId === COLOURS_ID && { printed: record.noPrint !== true }),
    ...(listId === FABRIC_TYPES_ID && { widthIn: Number(record.widthIn) > 0 ? Number(record.widthIn) : '', greige: text(record.greige) }),
  }
  return { id: `db-${key}`, erpKey: key, isActive: record.active !== false, values }
}

const oneSpaced = (value: string): string => value.replace(/\s+/g, ' ')
function wordFieldsOf(listId: string, row: MasterRow): ErpFields {
  return {
    code: words(row, 'code'), desc: words(row, 'name'), active: row.isActive,
    ...(listId === SUBTYPES_ID && { parentCode: words(row, 'parent') }),
    ...(listId === COLOURS_ID && { noPrint: row.values.printed === false ? true : null }),
    ...(listId === FABRIC_TYPES_ID && {
      widthIn: words(row, 'widthIn') === '' ? null : Number(words(row, 'widthIn')),
      greige: oneSpaced(words(row, 'greige')) || null,
    }),
  }
}

/* r0, r1, r2 ... one past the highest, as the old screen numbers them; a list keyed otherwise gets a key of the moment */
export function nextWordKey(there: [string, ErpRecord][]): string {
  const numbers = there.map(([key]) => Number(/^r(\d+)$/.exec(key)?.[1] ?? -1))
  if (numbers.every((number) => number >= 0)) return `r${Math.max(-1, ...numbers) + 1}`
  return `m_${Date.now().toString(36)}_${there.length}`
}

const same = (a: unknown, b: unknown): boolean => text(a).toLowerCase() === text(b).toLowerCase()
const isInUse = (record: ErpRecord): boolean => record.active !== false
const nameIn = (record: ErpRecord): string => text(record.desc) || text(record.code)

/* What the list will hold, key by key, once the changes are in. */
function listAfter(listId: string, pairs: RowPair[], there: [string, ErpRecord][]): Map<string, ErpRecord> {
  const after = new Map(there)
  for (const { key, after: row } of pairs) after.set(key, { ...after.get(key), ...wordFieldsOf(listId, row) })
  return after
}

async function wordProblems(listId: string, host: ErpHost, pairs: RowPair[], there: [string, ErpRecord][]): Promise<string[]> {
  const after = listAfter(listId, pairs, there)
  const subtypes = listId === ARTICLE_TYPES_ID ? recordsIn(await host.get(nodeOf(SUBTYPES_ID))).map(([, record]) => record) : []
  return pairs.flatMap(({ key, before, after: row }) => {
    const fields = wordFieldsOf(listId, row)
    const others = [...after].filter(([other]) => other !== key).map(([, record]) => record)
    const problems = [
      ...codeProblems(fields, others),
      ...(listId === SUBTYPES_ID && !fields.parentCode ? ['pick which article type this belongs to'] : []),
      ...(listId === FABRIC_TYPES_ID ? fabricProblems(fields, others) : []),
      ...(before.isActive && !row.isActive ? retireProblems(subtypes, before) : []),
    ]
    return problems.map((what) => `${words(row, 'name') || words(row, 'code')}: ${what}`)
  })
}

function codeProblems(fields: ErpFields, others: ErpRecord[]): string[] {
  if (!fields.code) return ['give it a code']
  if (!fields.desc) return ['give it a name']
  const clash = others.find((other) => same(other.code, fields.code))
  return clash ? [`the code "${fields.code}" is already used by "${nameIn(clash)}"`] : []
}

function fabricProblems({ widthIn, greige }: ErpFields, others: ErpRecord[]): string[] {
  const isWidthWrong = widthIn !== null && !(Number(widthIn) > 0 && Number(widthIn) <= WIDEST_INCHES)
  /* one greige name, one fabric, or cloth received as greige would not know what it became */
  const owner = greige ? others.find((other) => isInUse(other) && same(other.greige, greige)) : undefined
  return [
    ...(isWidthWrong ? [`a width is in inches, between 1 and ${WIDEST_INCHES}, or left empty`] : []),
    ...(owner ? [`${greige} is already the greige of ${nameIn(owner)}`] : []),
  ]
}

/* retiring a type would leave its subtypes pointing at something no form offers */
function retireProblems(subtypes: ErpRecord[], type: MasterRow): string[] {
  const kids = subtypes.filter((kid) => isInUse(kid) && text(kid.parentCode) === words(type, 'code'))
  if (kids.length === 0) return []
  return [`${kids.length} article subtypes still belong to it (${kids.slice(0, 4).map(nameIn).join(', ')}${kids.length > 4 ? ' and more' : ''}). Retire those first`]
}

const stampOfWord = (host: ErpHost): ErpRecord => ({ modifiedBy: host.user.email, modifiedAt: new Date().toISOString() })
const createdBy = (host: ErpHost): ErpRecord => ({ createdBy: host.user.email, createdAt: new Date().toISOString() })
const withoutBlanks = (record: ErpRecord): ErpRecord => Object.fromEntries(Object.entries(record).filter(([, value]) => value !== null && value !== ''))

const wordRegister = (listId: string): Register => ({
  node: nodeOf(listId),
  listId,
  rowOf: (key, record) => wordRowOf(listId, key, record),
  fieldsOf: (row) => wordFieldsOf(listId, row),
  nameOf: (row) => words(row, 'name') || words(row, 'code'),
  problemsOf: () => [],
  check: (host, pairs, there) => wordProblems(listId, host, pairs, there),
  hasState: true,
  newRecord: (row, there, host) => ({ key: nextWordKey(there), record: { ...withoutBlanks(wordFieldsOf(listId, row)), ...createdBy(host), ...stampOfWord(host) } }),
  stamp: stampOfWord,
})

const registerList = (register: Register): ErpList => ({ read: (host) => readRegister(host, register), save: (host, change) => saveRegister(host, register, change) })

/* ==== A NEW COLOUR FROM SKU CODES ==== */

/* SKUs made from base codes may name a colour the list has not got: it joins the list in the same write, as on the old screen. */
export async function newColourUpdates(host: ErpHost, added: MasterRow[]): Promise<Record<string, ErpRecord>> {
  const made = added.filter((row) => words(row, 'baseCode') !== '' && words(row, 'colour') !== '')
  if (made.length === 0) return {}
  const there = recordsIn(await host.get(nodeOf(COLOURS_ID)))
  const updates: Record<string, ErpRecord> = {}
  for (const row of made) {
    const colour = words(row, 'colour')
    if (there.some(([, record]) => same(record.desc || record.code, colour))) continue
    const code = partsOfSku(words(row, 'sku'))?.code ?? ''
    const isCodeTaken = there.some(([, record]) => same(record.code, colour))
    const record = {
      code: (isCodeTaken ? `${colour} ${code}` : colour).toUpperCase(), desc: colour, active: true,
      addedFrom: `SKU codes — colour code ${code}`, ...createdBy(host), ...stampOfWord(host),
    }
    const key = nextWordKey(there)
    there.push([key, record])
    updates[`${nodeOf(COLOURS_ID)}/${key}`] = record
  }
  return updates
}

/* ==== SKU BASE CODES ==== */

const BASE_CODE_NODE = 'pt_masters/skuCode'
/* Ridhi's base codes carry no brand, as the old screen keeps them */
const isHomeBrand = (brand: string): boolean => brand === '' || brand.toLowerCase().startsWith(HOME_BRAND.toLowerCase())

const baseRowOf = (key: string, record: ErpRecord): MasterRow => ({
  id: `db-${key}`, erpKey: key, isActive: true,
  values: { base: text(record.base), articleType: text(record.article), subtype: text(record.subtype), size: text(record.size), brand: text(record.brand) || HOME_BRAND },
})

const baseFieldsOf = (row: MasterRow): ErpFields => ({
  base: words(row, 'base').toUpperCase(), article: words(row, 'articleType'), subtype: words(row, 'subtype'), size: words(row, 'size'),
  brand: isHomeBrand(words(row, 'brand')) ? null : words(row, 'brand'),
})

function baseProblems(pairs: RowPair[], there: [string, ErpRecord][]): string[] {
  const after = new Map(there)
  for (const { key, after: row } of pairs) after.set(key, { ...after.get(key), ...baseFieldsOf(row) })
  return pairs.flatMap(({ key, after: row }) => {
    const base = words(row, 'base').toUpperCase()
    if (base === '') return ['A base code line has no base code.']
    if (words(row, 'articleType') === '' || words(row, 'subtype') === '') return [`${base}: category and sub category are both needed.`]
    if (/\d{3}/.test(base.split('-')[0]) && !base.includes('--')) return [`${base} looks like a full SKU: a base code has no colour code in it, such as RTC-6060.`]
    const twin = [...after].find(([other, record]) => other !== key && same(record.base, base))?.[1]
    return twin ? [`${base} is already the base code of ${[twin.article, twin.subtype, twin.size].map(text).filter(Boolean).join(' · ')}.`] : []
  })
}

const stampOfBase = (host: ErpHost): ErpRecord => ({ by: host.user.email, at: new Date().toISOString() })

const BASE_CODE_REGISTER: Register = {
  node: BASE_CODE_NODE,
  listId: 'base-codes',
  rowOf: baseRowOf,
  fieldsOf: baseFieldsOf,
  nameOf: (row) => `Base code ${words(row, 'base')}`,
  problemsOf: () => [],
  check: async (_, pairs, there) => baseProblems(pairs, there),
  newRecord: (row, there, host) => ({
    key: `skc_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}_${there.length}`,
    record: { ...withoutBlanks(baseFieldsOf(row)), ...stampOfBase(host) },
  }),
  stamp: stampOfBase,
}

/* A base code taken off the list is deleted, as the old screen deletes it; a copy goes to the recycle bin. */
async function saveBaseCodes(host: ErpHost, { before, put }: Change): Promise<{ keys: Record<string, string> }> {
  const gone = put.filter((row) => !row.isActive && before.some((old) => old.id === row.id))
  const saved = await saveRegister(host, BASE_CODE_REGISTER, { before, put: put.filter((row) => row.isActive) })
  const unknown = gone.find((row) => !isRecordKey(row.erpKey ?? ''))
  if (unknown) throw new PartlyDone(`Base code ${words(unknown, 'base')}: its ERP record is not known. Press Reload, then try again.`)
  /* removed one at a time, as only a single removal puts a copy of a base code in the recycle bin */
  for (const [done, row] of gone.entries()) {
    try {
      await host.remove(`${BASE_CODE_NODE}/${row.erpKey}`)
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'the ERP gave no reason.'
      throw new PartlyDone(`${done} of ${gone.length} base codes were removed, then: ${reason}`, { cause: error })
    }
  }
  return saved
}

export const WORD_ERP_LISTS: Record<string, ErpList> = {
  ...Object.fromEntries(Object.keys(WORD_NODES).map((listId) => [listId, registerList(wordRegister(listId))])),
  'base-codes': {
    read: async (host) => (await readRegister(host, BASE_CODE_REGISTER)).filter((row) => isRecord(row.values) && row.values.base !== ''),
    save: saveBaseCodes,
  },
}
