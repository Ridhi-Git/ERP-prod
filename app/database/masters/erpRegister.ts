/*
 * The ERP's lists of records, saved one way (Ravi, 30 Dec): only the changed fields of a row are written, all in one step, and a
 * new row alone is claimed, so two people adding at once never write over each other. A row somebody else has removed since the
 * page read it is not written to, or a part-record would be left in its place (review, 30 Dec).
 *
 * Errors: a save throws with a plain sentence naming the row, and then nothing was written.
 */
import type { MasterRow } from '../../frontend/modules/masters/shared/masterShape.ts'
import type { ErpHost, ErpRecord } from '../erpHost.ts'
import { changedFields, isRecordKey } from './erpSave.ts'
import type { ErpFields } from './erpSave.ts'
import { recordsIn } from './erpRead.ts'

/* What a finished save leaves behind: the ERP's key of each new row, and anything the person should know besides. */
export type ErpSaved = { keys: Record<string, string>; note?: string; /* other lists the save wrote to, to be read again */ alsoChanged?: string[] }
/* `before` holds the rows as the page had them, `put` the new and changed ones. */
export type Change = { before: MasterRow[]; put: MasterRow[] }
export type ErpList = {
  read: (host: ErpHost) => Promise<MasterRow[]>
  save: (host: ErpHost, change: Change) => Promise<ErpSaved>
}
/* a row as it was and as it is to be, under the key it goes to */
export type RowPair = { key: string; before: MasterRow; after: MasterRow }

/* ==== LISTS OF RECORDS: BOM, FABRICS, VENDORS ==== */

export type Register = {
  node: string
  listId: string
  rowOf: (key: string, record: ErpRecord) => MasterRow
  fieldsOf: (row: MasterRow) => ErpFields
  problemsOf: (before: MasterRow, after: MasterRow) => string[]
  /* what only the other records can say, such as a code used twice; `there` is the list as it is now */
  check?: (host: ErpHost, pairs: RowPair[], there: [string, ErpRecord][]) => Promise<string[]>
  /* rows can be retired: `fieldsOf` then holds whether the row is in use */
  hasState?: boolean
  nameOf: (row: MasterRow) => string
  /* the record of a new row and the key it asks for, among the records there are */
  newRecord: (row: MasterRow, there: [string, ErpRecord][], host: ErpHost) => { key: string; record: ErpRecord; problem?: string }
  /* what every change is stamped with */
  stamp?: (host: ErpHost) => ErpRecord
  /* the key a changed row belongs under now, where the key is made of its own boxes */
  keyOf?: (row: MasterRow) => string
}

export const readRegister = async (host: ErpHost, { node, rowOf }: Register): Promise<MasterRow[]> => recordsIn(await host.get(node)).map(([key, record]) => rowOf(key, record))

export async function saveRegister(host: ErpHost, register: Register, { before, put }: Change): Promise<ErpSaved> {
  const was = new Map(before.map((row) => [row.id, row]))
  const changed = put.filter((row) => was.has(row.id))
  const added = put.filter((row) => !was.has(row.id))
  refuseIfAny(register, [...changed.map((row) => ({ before: was.get(row.id)!, after: row })), ...added.map((row) => ({ before: BLANK, after: row }))])
  const there = put.length > 0 ? recordsIn(await host.get(register.node)) : []
  const updates: Record<string, unknown> = {}
  for (const row of changed) Object.assign(updates, updatesOf(register, host, there, { before: was.get(row.id)!, after: row }))
  const claimed: [string, ErpRecord][] = []
  const pairs: RowPair[] = changed.filter((row) => Object.keys(changedFields(register.fieldsOf(was.get(row.id)!), register.fieldsOf(row))).length > 0)
    .map((row) => ({ key: row.erpKey ?? '', before: was.get(row.id)!, after: row }))
  const keys: Record<string, string> = {}
  for (const row of added) {
    const { key, record, problem } = register.newRecord(row, [...there, ...claimed], host)
    if (problem) throw new Error(`${register.nameOf(row)}: ${problem}`)
    claimed.push([key, record])
    pairs.push({ key, before: BLANK, after: row })
    keys[row.id] = key
  }
  const found = await register.check?.(host, pairs, there) ?? []
  if (found.length > 0) throw new Error(found.join(' '))
  /* one new row alone is claimed, so two people adding at once never write over each other; more go in the one step */
  if (claimed.length === 1 && changed.length === 0) await claim(host, register, claimed[0], added[0])
  else Object.assign(updates, Object.fromEntries(claimed.map(([key, record]) => [`${register.node}/${key}`, record])))
  if (Object.keys(updates).length > 0) await host.patch(updates)
  return { keys }
}

const BLANK: MasterRow = { id: '', isActive: true, values: {} }

function refuseIfAny(register: Register, pairs: { before: MasterRow; after: MasterRow }[]): void {
  const problems = pairs.flatMap(({ before, after }) => {
    const state = register.hasState || before === BLANK || before.isActive === after.isActive ? [] : ['the ERP has no active or inactive for this list']
    return [...register.problemsOf(before, after), ...state].map((what) => `${register.nameOf(after)}: ${what}`)
  })
  if (problems.length > 0) throw new Error(problems.join(' '))
}

/* The fields of one changed row. A row whose own boxes name its key moves to the new key, its other fields with it. */
function updatesOf(register: Register, host: ErpHost, there: [string, ErpRecord][], { before, after }: { before: MasterRow; after: MasterRow }): Record<string, unknown> {
  const fields = changedFields(register.fieldsOf(before), register.fieldsOf(after))
  if (Object.keys(fields).length === 0) return {}
  const name = register.nameOf(after)
  const key = after.erpKey ?? ''
  if (!isRecordKey(key)) throw new Error(`${name}: its ERP record is not known. Press Reload, then make the change again.`)
  const records = new Map(there)
  if (!records.has(key)) throw new Error(goneWords(name))
  const written: ErpRecord = { ...fields, ...register.stamp?.(host) }
  const moved = register.keyOf && register.keyOf(before) !== register.keyOf(after) ? register.keyOf(after) : key
  if (moved === key) return Object.fromEntries(Object.entries(written).map(([field, value]) => [`${register.node}/${key}/${field}`, value]))
  if (records.has(moved)) throw new Error(`${name}: the ERP already has one for it.`)
  return { [`${register.node}/${key}`]: null, [`${register.node}/${moved}`]: withoutBlanks({ ...records.get(key), ...written }) }
}

export const goneWords = (name: string): string => `${name}: somebody has removed it from the ERP since this page read it, so nothing was saved. Press Reload.`

/* A save or delete that stopped with some of it already done: the page must read the list again to show what is there. */
export class PartlyDone extends Error {}

async function claim(host: ErpHost, register: Register, [key, record]: [string, ErpRecord], row: MasterRow): Promise<void> {
  if (await host.cas(`${register.node}/${key}`, null, record)) {
    throw new Error(`${register.nameOf(row)}: somebody added one there just now, so nothing was saved. Press Reload and look before adding it again.`)
  }
}

const withoutBlanks = (record: ErpRecord): ErpRecord => Object.fromEntries(Object.entries(record).filter(([, value]) => value !== null && value !== undefined))
export const words = (row: MasterRow, key: string): string => String(row.values[key] ?? '').trim()
