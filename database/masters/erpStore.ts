/*
 * Reading and saving the Masters lists in the ERP, one entry per list (Ravi, 30 Dec): the same paths and record shapes as the old
 * screens, the same rights, and only the fields changed are written, in one all-or-none step. Accessories and shops have no place
 * in the ERP and stay in the browser.
 *
 * Errors: a save or delete throws with a plain sentence naming the SKU or row, and then nothing was written (a PartlyDone says
 * when some of it was). What comes after a
 * BOM save (filling its SKUs) is told as a note, as the BOM itself is saved by then.
 */
import type { MasterRow } from '../../frontend/modules/masters/shared/masterShape.ts'
import { erpHost } from '../erpHost.ts'
import type { ErpHost, ErpRecord, ErpRights } from '../erpHost.ts'
import { COMPANY_ID, COMPANY_PROFILE_ID, ACCESSORIES_ID } from './ownLists.ts'
import { changedFields, extraFields, figureProblems, isRecordKey, lineFields, packingFields, skuErpChanges, skuErpRecord } from './erpSave.ts'
import type { ErpFields, ErpValue } from './erpSave.ts'
import { companyRowFromSettings, fabricRowFromRecord, isRecord, recipeRowFromRecord, recordsIn, skuRowFromRecord, vendorRowFromRecord } from './erpRead.ts'
import { goneWords, readRegister, saveRegister, words } from './erpRegister.ts'
import type { Change, ErpList, ErpSaved, Register } from './erpRegister.ts'
import { newColourUpdates, WORD_ERP_LISTS } from './erpWords.ts'
import { RULE_ERP_LISTS } from './erpRules.ts'
import { COLOURS_ID } from '../../frontend/modules/masters/word-lists/wordLists.ts'
import { PRINT_RULES_ID, RUFFLE_RULES_ID } from '../../frontend/modules/masters/rules/ruleLists.ts'

export type { ErpSaved } from './erpRegister.ts'

/* ==== WHO MAY CHANGE WHAT ==== */

const MASTER_DATABASE = { has: (rights: ErpRights) => rights.admin || rights.mdbEdit, words: 'the Master Database' }
const ADMIN = { has: (rights: ErpRights) => rights.admin, words: 'this list, which only an admin can' }
const RULES = { has: (rights: ErpRights) => rights.admin || rights.prodEdit, words: 'printing and ruffle rules' }
const ACCESSORY_RECORD = { has: (rights: ErpRights) => rights.admin || rights.accEdit, words: 'the accessories record' }
const RIGHT_OF: Record<string, typeof ADMIN> = {
  sku: MASTER_DATABASE, recipe: MASTER_DATABASE, 'base-codes': MASTER_DATABASE, [RUFFLE_RULES_ID]: RULES, [PRINT_RULES_ID]: RULES, 'greige-rfd': ADMIN, vendors: ADMIN, [COMPANY_PROFILE_ID]: ADMIN, [COMPANY_ID]: ADMIN, [ACCESSORIES_ID]: ACCESSORY_RECORD,
}

/* Why this person cannot change the list, or undefined when they can. */
export function editRefusal(rights: ErpRights, listId: string): string | undefined {
  const right = RIGHT_OF[listId] ?? ADMIN
  if (right.has(rights)) return undefined
  return right === ADMIN ? 'Only an admin can change this list.' : `You can look, but not change: ask an admin for the right to change ${right.words}.`
}

function mayChange(host: ErpHost, listId: string): void {
  const refusal = editRefusal(host.user.rights, listId)
  if (refusal) throw new Error(refusal)
}

/* ==== SKU ==== */

const SKUS = 'pt_masterDB'

const readSkus = async (host: ErpHost): Promise<MasterRow[]> => recordsIn(await host.get(SKUS)).map(([key, record]) => skuRowFromRecord(key, record))

const newSkuKey = (): string => `mdb_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`

async function saveSkus(host: ErpHost, { before, put }: Change): Promise<ErpSaved> {
  const was = new Map(before.map((row) => [row.id, row]))
  const updates: Record<string, unknown> = {}
  const problems: string[] = []
  const keys: Record<string, string> = {}
  const addedAt = new Date().toISOString()
  const recipeHasRuffle = recipeRuffleFinder(put.length > 0 ? recordsIn(await host.get(RECIPES.node)).map(([key, record]) => recipeRowFromRecord(key, record)) : [])
  if (put.some((row) => !was.has(row.id))) problems.push(...takenCodes(await readSkus(host), put.filter((row) => !was.has(row.id))))
  problems.push(...await goneSkus(host, put.filter((row) => was.has(row.id))))
  for (const row of put) {
    const old = was.get(row.id)
    if (old) {
      const { changes, notSaved } = skuErpChanges(old, row, { recipeHasRuffle: recipeHasRuffle(row) })
      problems.push(...notSaved)
      Object.assign(updates, changes)
    } else {
      const { record, notSaved } = skuErpRecord(row, addedAt, { recipeHasRuffle: recipeHasRuffle(row) })
      problems.push(...notSaved)
      keys[row.id] = newSkuKey()
      /* the old screen's recipe filling takes only the blanks; what was typed stays */
      updates[`${SKUS}/${keys[row.id]}`] = host.fillFromRecipe ? await host.fillFromRecipe(record) : record
    }
  }
  if (problems.length > 0) throw new Error(problems.join(' '))
  const colours = await newColourUpdates(host, put.filter((row) => !was.has(row.id)))
  Object.assign(updates, colours)
  if (Object.keys(updates).length > 0) await host.patch(updates)
  return { keys, ...(Object.keys(colours).length > 0 && { alsoChanged: [COLOURS_ID] }) }
}

/* a few records are asked for one by one; more than this, and one read of the whole master is the lighter way */
const ONE_BY_ONE = 10

/* The changed SKUs that are no longer in the ERP. A row whose key is not known is named by skuErpChanges. */
async function goneSkus(host: ErpHost, changed: MasterRow[]): Promise<string[]> {
  const known = changed.filter((row) => isRecordKey(row.erpKey ?? ''))
  if (known.length === 0) return []
  const whole = known.length > ONE_BY_ONE ? new Map(recordsIn(await host.get(SKUS))) : undefined
  const there = await Promise.all(known.map(async (row) => (whole ? whole.has(row.erpKey!) : isRecord(await host.get(`${SKUS}/${row.erpKey}`)))))
  return known.filter((_, i) => !there[i]).map((row) => goneWords(words(row, 'sku')))
}

/* A new code is checked against the ERP as it is now, not only the rows this page read: somebody else may have added it since. */
function takenCodes(inErp: MasterRow[], added: MasterRow[]): string[] {
  const taken = new Set(inErp.map(codeOf))
  return added.filter((row) => taken.has(codeOf(row))).map((row) => `${codeOf(row)}: the ERP already has this SKU. Press Reload, then change that one.`)
}
const codeOf = (sku: MasterRow): string => words(sku, 'sku').toUpperCase()

/* As on the old screen (master-database-edit.js): a SKU in use stays, and every record of the same code goes, all in one step
 * (each to the recycle bin). The ERP is read afresh first: the record on screen may have been given another code since, and then
 * the use of the old code says nothing about it (review, 30 Dec). Answers the ids of the rows taken out. */
export async function deleteSkuInErp(host: ErpHost, row: MasterRow): Promise<string[]> {
  mayChange(host, 'sku')
  const code = codeOf(row)
  const inErp = await readSkus(host)
  if (!inErp.some((other) => other.erpKey === row.erpKey && codeOf(other) === code)) {
    throw new Error(`${code}: the ERP's record has changed or gone since this page read it. Press Reload, then delete it again.`)
  }
  const use = await host.skuUsage(code)
  if (use.total > 0) {
    const where = Object.entries(use.breakdown).filter(([, count]) => count > 0).map(([name, count]) => `${name}: ${count}`).join(', ')
    throw new Error(`${code} cannot be deleted — it is used in ${where}. Remove or reassign those ${use.total} row(s) first.`)
  }
  /* records with no code are not copies of each other: only the one picked goes */
  const same = inErp.filter((other) => (code === '' ? other.erpKey === row.erpKey : codeOf(other) === code))
  if (same.length === 1) await host.remove(`${SKUS}/${same[0].erpKey}`)
  else await host.patch(Object.fromEntries(same.map((other) => [`${SKUS}/${other.erpKey}`, null])))
  return same.map((other) => other.id)
}

/* ==== BOM (pt_masters/recipe) ==== */

/* Does the SKU's recipe say its ruffle metres? */
export function recipeRuffleFinder(recipes: MasterRow[]): (sku: MasterRow) => boolean {
  const withMetres = new Set(recipes.filter((row) => (row.accessories ?? []).some((line) => line.kind === 'Ruffle' && Number(line.use) > 0)).map(recipeKeyOf))
  return (sku) => withMetres.has(recipeKeyOf(sku))
}

/* the old screen's own spelling of a product, and the key made of it (inventory/store.js recKey and recPath) */
const recipeWord = (value: unknown): string => String(value ?? '').trim().toLowerCase().replace(/\s+/g, ' ').replace(/\s*[x×]\s*/g, 'x')
export const recipeKeyOf = ({ values }: Pick<MasterRow, 'values'>): string => [values.articleType, values.subtype, values.size].map(recipeWord).join('|')
const recipePath = (row: MasterRow): string => recipeKeyOf(row).replace(/[.#$[\]/]/g, '_')

/* what the old screen keeps of a BOM, every figure and answer as words */
const RECIPE_LINE_FIELDS = ['isZip', 'zipQty', 'chainLength', 'isRuffle', 'ruffleMeters', 'ruffleFabric', 'isPiping', 'pipingMeters', 'fillerFabricRequired', 'standardFillingQty']
const inRecipeWords = (value: ErpValue | undefined): ErpValue => {
  if (typeof value === 'boolean') return value ? 'yes' : 'no'
  return value === null || value === undefined || value === '' ? null : String(value)
}

function recipeFieldsOf(row: MasterRow): ErpFields {
  const lines = lineFields(row)
  const consumption = Number(words(row, 'consumption'))
  const fields: ErpFields = {
    articleType: words(row, 'articleType'), subtype: words(row, 'subtype'), size: words(row, 'size'), fabric: words(row, 'fabric'),
    consumption: words(row, 'consumption') === '' ? '' : String(Math.round(consumption * 100) / 100), packOf: words(row, 'packOf'),
    cuttingRequired: words(row, 'cuttingRequired').toLowerCase(), ...Object.fromEntries(RECIPE_LINE_FIELDS.map((field) => [field, lines[field] ?? null])), ...packingFields(row),
  }
  return { ...Object.fromEntries(Object.entries(fields).map(([field, value]) => [field, inRecipeWords(value)])), ...extraFields(row) }
}

const stampOfRecipe = (host: ErpHost): ErpRecord => ({ editedBy: host.user.email, editedAt: new Date().toISOString() })

const RECIPES: Register = {
  node: 'pt_masters/recipe',
  listId: 'recipe',
  rowOf: recipeRowFromRecord,
  fieldsOf: recipeFieldsOf,
  keyOf: recipePath,
  nameOf: (row) => `BOM ${words(row, 'subtype') || words(row, 'articleType')} ${words(row, 'size')}`,
  problemsOf: (before, after) => [
    ...(recipeKeyOf(after) === '||' ? ['a BOM needs a category, a sub category and a size'] : []),
    ...figureProblems(before, after, { needsNone: true }),
  ],
  newRecord: (row, there, host) => {
    const key = recipePath(row)
    /* a "no" nobody gave is not written: a BOM stays silent where nothing was said */
    const said = Object.entries(recipeFieldsOf(row)).filter(([, value]) => value !== null && value !== 'no')
    const answered = words(row, 'cuttingRequired') === 'No' ? { cuttingRequired: 'no' } : {}
    const record = { ...Object.fromEntries(said), ...answered, ...stampOfRecipe(host) }
    return { key, record, ...(there.some(([other]) => other === key) && { problem: 'the ERP already has one for it' }) }
  },
  stamp: stampOfRecipe,
}

/* A saved BOM fills the blank boxes of its SKUs, as the old screen does at once (inventory/store.js recipeSave). */
async function saveRecipes(host: ErpHost, change: Change): Promise<ErpSaved> {
  const saved = await saveRegister(host, RECIPES, change)
  if (!host.fillSkusFromRecipes || change.put.length === 0) return saved
  try {
    const filled = await host.fillSkusFromRecipes(change.put.map(recipeKeyOf))
    return filled > 0 ? { ...saved, note: `${filled.toLocaleString('en-IN')} SKUs had blank boxes filled from it.` } : saved
  } catch (error) {
    console.warn('BOM saved, but its SKUs could not be filled from it.', error)
    return { ...saved, note: `The SKUs could not be filled from it: ${error instanceof Error ? error.message : 'no answer'}` }
  }
}

/* ==== FABRICS (pt_masters/greigeRfd) AND VENDORS (pt_masters/vendorBook) ==== */

/* g01, g02 … and v01, v02 …: one past the highest, and the place in the list after the last (masters/fabric-master.js). */
function nextPlace(there: [string, ErpRecord][], letter: string): { key: string; order: number } {
  const numbers = there.map(([key]) => Number(new RegExp(`^${letter}(\\d+)$`).exec(key)?.[1] ?? 0))
  return { key: letter + String(Math.max(0, ...numbers) + 1).padStart(2, '0'), order: there.length + 1 }
}
const addedBy = (host: ErpHost): ErpRecord => ({ addedBy: host.user.email, addedAt: new Date().toISOString() })

const figureOrBlank = (row: MasterRow, key: string): number | string => (words(row, key) === '' ? '' : Number(words(row, key)))

const fabricFieldsOf = (row: MasterRow): ErpFields => ({
  rfd: words(row, 'rfd'), greige: words(row, 'greige'), count: words(row, 'count'), constr: words(row, 'construction'), gsm: words(row, 'gsm'), hsn: words(row, 'hsn'),
  gw: figureOrBlank(row, 'greigeWidth'), rw: figureOrBlank(row, 'rfdWidth'), gr: figureOrBlank(row, 'greigeRate'), rr: figureOrBlank(row, 'rfdRate'),
  /* the cloth names the SKUs carry: the Greige Desk finds this fabric's cloth by them */
  fabrics: words(row, 'appFabric').split(',').map((name) => name.trim()).filter(Boolean),
})

const FABRIC_LIST: Register = {
  node: 'pt_masters/greigeRfd',
  listId: 'greige-rfd',
  rowOf: fabricRowFromRecord,
  fieldsOf: fabricFieldsOf,
  nameOf: (row) => `Fabric ${words(row, 'rfd') || words(row, 'greige')}`,
  problemsOf: (_, after) => (words(after, 'greige') === '' ? ['give the greige fabric name'] : []),
  newRecord: (row, there, host) => {
    const { key, order } = nextPlace(there, 'g')
    return { key, record: { order, ...fabricFieldsOf(row), ...addedBy(host) } }
  },
}

/* the five kinds of vendor the ERP's vendor book has, by the word it keeps for each */
export const VENDOR_BOOK_TYPES: Record<string, string> = {
  'Greige vendor': 'greige', 'RFD vendor': 'rfd', 'Quilt filling vendor': 'quilt', 'Cutting job-worker': 'cut', 'Runner job-worker': 'run',
}
const VENDOR_BOOK_REGISTRATION: Record<string, string> = { 'Unregistered or consumer': 'Unregistered/Consumer' }

/* the old screen keeps ten digits, without spaces or the country code */
const phoneKept = (typed: string): string => typed.replace(/[\s-]/g, '').replace(/^\+?91(?=\d{10}$)/, '')

const vendorFieldsOf = (row: MasterRow): ErpFields => ({
  name: words(row, 'name'), type: VENDOR_BOOK_TYPES[words(row, 'type')] ?? words(row, 'type'), work: words(row, 'work'), contact: words(row, 'contact'),
  phone: phoneKept(words(row, 'phone')), city: words(row, 'city'), state: words(row, 'state'), address: words(row, 'address'), pincode: words(row, 'pincode'),
  gstin: words(row, 'gstin').toUpperCase(), pan: words(row, 'pan').toUpperCase(), reg: VENDOR_BOOK_REGISTRATION[words(row, 'registration')] ?? words(row, 'registration'),
  tds: words(row, 'tds'), note: words(row, 'note'),
})

const VENDOR_BOOK: Register = {
  node: 'pt_masters/vendorBook',
  listId: 'vendors',
  rowOf: vendorRowFromRecord,
  fieldsOf: vendorFieldsOf,
  nameOf: (row) => `Vendor ${words(row, 'name')}`,
  problemsOf: (before, after) => [
    ...(words(after, 'name') === '' ? ['a vendor needs a name'] : []),
    /* a type the book already holds stays as it is; a new one must be one of its five */
    ...(before.values.type !== after.values.type && !VENDOR_BOOK_TYPES[words(after, 'type')] ? [`the ERP's vendor book has only ${Object.keys(VENDOR_BOOK_TYPES).join(', ')}`] : []),
  ],
  newRecord: (row, there, host) => {
    const { key, order } = nextPlace(there, 'v')
    const fields = vendorFieldsOf(row)
    /* a GSTIN holds the PAN, so a blank PAN is read off it, as the old screen does */
    const pan = fields.pan || String(fields.gstin).slice(2, 12)
    return { key, record: { order, ...fields, pan, ...addedBy(host) } }
  },
}

/* ==== THE COMPANY: THE DETAILS EVERY PURCHASE ORDER CARRIES (pt_poSettings) ==== */

const PO_SETTINGS = 'pt_poSettings'
const PO_FIELDS: Record<string, string> = { name: 'company', address: 'address', gstin: 'gstin', phone: 'phone', email: 'email', terms: 'terms' }

const poFieldsOf = (row: MasterRow): ErpFields => Object.fromEntries(Object.entries(PO_FIELDS).map(([box, field]) => [field, words(row, box)]))

const readCompany = async (host: ErpHost): Promise<MasterRow[]> => [companyRowFromSettings(await host.get(PO_SETTINGS))]

async function saveCompany(host: ErpHost, { before, put: [after] }: Change): Promise<ErpSaved> {
  if (!after) return { keys: {} }
  const fields = changedFields(poFieldsOf(before[0] ?? companyRowFromSettings(null)), poFieldsOf(after))
  if (Object.keys(fields).length === 0) return { keys: {} }
  if (words(after, 'name') === '') throw new Error('Company details: the company name goes at the top of every purchase order.')
  const written = { ...fields, modifiedBy: host.user.email, modifiedAt: new Date().toISOString() }
  await host.patch(Object.fromEntries(Object.entries(written).map(([field, value]) => [`${PO_SETTINGS}/${field}`, value])))
  return { keys: {} }
}

/* ==== THE LISTS THE ERP HOLDS ==== */

const registerList = (register: Register): ErpList => ({ read: (host) => readRegister(host, register), save: (host, change) => saveRegister(host, register, change) })

const ERP_LISTS: Record<string, ErpList> = {
  sku: { read: readSkus, save: saveSkus },
  recipe: { read: (host) => readRegister(host, RECIPES), save: saveRecipes },
  'greige-rfd': registerList(FABRIC_LIST),
  vendors: registerList(VENDOR_BOOK),
  [COMPANY_PROFILE_ID]: { read: readCompany, save: saveCompany },
  ...WORD_ERP_LISTS,
  ...RULE_ERP_LISTS,
}

export const ERP_LIST_IDS = Object.keys(ERP_LISTS)
export const isErpList = (listId: string): boolean => listId in ERP_LISTS
/* Is this list saved in the ERP here? Asked when needed, as the host comes with sign-in. */
export const isSavedInErp = (listId: string): boolean => erpHost() !== undefined && isErpList(listId)

export async function readErpList(host: ErpHost, listId: string): Promise<MasterRow[]> {
  const rows = await ERP_LISTS[listId].read(host)
  if (rows.some((row) => !isRecord(row.values))) throw new Error('The ERP answered with something that is not a list.')
  return rows
}

export async function saveToErp(host: ErpHost, listId: string, change: Change): Promise<ErpSaved> {
  mayChange(host, listId)
  return ERP_LISTS[listId].save(host, change)
}
