/* Reading and saving the Masters lists in a pretend ERP (Ravi, 30 Dec). Every record here is made up. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { runInNewContext } from 'node:vm'
import { erpHost } from '../../database/erpHost.ts'
import { fakeErpHost } from '../../database/fakeErpHost.ts'
import type { FakeErp } from '../../database/fakeErpHost.ts'
import { erpSession } from '../../database/masters/erpSession.ts'
import type { ErpListStatus } from '../../database/masters/erpSession.ts'
import { editRefusal } from '../../database/masters/erpStore.ts'
import { skuRowFromRecord } from '../../database/masters/erpRead.ts'
import { masterInErp } from '../../frontend/modules/masters/shared/erpMaster.ts'
import { newAccessory } from '../../frontend/modules/masters/shared/accessories/skuAccessories.ts'
import type { MasterRow } from '../../frontend/modules/masters/shared/masterShape.ts'
import { masterById, withOwnLists } from '../../frontend/modules/masters/masterList.ts'
import { demoRecords, demoUsage } from '../demo/erpDemoData.ts'

async function openErp(options: Parameters<typeof fakeErpHost>[1] = {}, start = demoRecords()) {
  const host = fakeErpHost(start, { usage: demoUsage, ...options })
  const rows: Record<string, MasterRow[]> = {}
  const status: Record<string, ErpListStatus> = {}
  const failed: string[] = []
  const notes: string[] = []
  const session = erpSession(host, {
    rowsOf: (id) => rows[id] ?? [], show: (id, list) => { rows[id] = list }, status: (id, part) => { status[id] = { ...status[id], ...part } },
    failed: (message) => failed.push(message), note: (message) => notes.push(message),
  })
  for (const id of ['sku', 'recipe', 'greige-rfd', 'vendors', 'company-profile']) await session.read(id)
  host.writes.length = 0
  return { host, session, rows, status, failed, notes }
}
type Erp = Awaited<ReturnType<typeof openErp>>

const at = (host: FakeErp, path: string) => path.split('/').reduce<any>((node, key) => node?.[key], host.tree)
const rowNamed = ({ rows }: Erp, listId: string, box: string, word: string) => rows[listId].find((row) => row.values[box] === word)!
const changed = (row: MasterRow, values: MasterRow['values']): MasterRow => ({ ...row, values: { ...row.values, ...values } })
const newRow = (values: MasterRow['values'], more: Partial<MasterRow> = {}): MasterRow => ({ id: crypto.randomUUID(), isActive: true, values, ...more })
const putting = (...put: MasterRow[]) => ({ put, remove: [] })
const newSku = (sku = ' demo-new-1 ') => newRow({ sku, articleType: 'Cushion', subtype: 'Plain', colour: 'Green', size: '16x16', asin: 'b0demo0001', maker: 'Ridhi', cuttingRequired: true, label: 'CPC' })

test('the host is found on the page or the page around it, and a page that may not be looked at is not one', () => {
  const host = fakeErpHost()
  assert.equal(erpHost({}), undefined)
  assert.equal(erpHost({ ridhiErpHost: host }), host)
  assert.deepEqual(erpHost({ parent: { ridhiErpHost: host } })?.user, host.user)
  const closed = { get parent(): never { throw new Error('another site') } }
  assert.equal(erpHost(closed), undefined)
})

test('the ERP’s records come up as rows of the page', async () => {
  const erp = await openErp()
  const sku = rowNamed(erp, 'sku', 'sku', 'DEMO-CUSHION-1')
  assert.equal(sku.id, 'db-mdb_1')
  assert.equal(sku.values.colour, 'Blue')
  assert.equal(sku.accessories!.find((line) => line.kind === 'Zip')!.size, '16 in')
  assert.equal(erp.rows.recipe[0].values.cuttingRequired, 'Yes')
  assert.equal(erp.rows['greige-rfd'][0].values.construction, '60x60')
  assert.equal(erp.rows.vendors[0].values.type, 'Greige vendor')
  assert.equal(erp.rows['company-profile'][0].values.terms, 'Delivery in 15 days.')
  assert.ok(erp.status.sku.loadedAt)
})

test('a changed SKU writes only that box, and fields the page does not know stay', async () => {
  const erp = await openErp()
  const sku = rowNamed(erp, 'sku', 'sku', 'DEMO-CUSHION-1')
  assert.equal(await erp.session.save('sku', putting(changed(sku, { colour: 'Teal' }))), true)
  assert.deepEqual(erp.host.writes, ['patch pt_masterDB/mdb_1/color'])
  assert.equal(at(erp.host, 'pt_masterDB/mdb_1/mergedFrom'), 'DEMO-OLD')
  assert.equal(rowNamed(erp, 'sku', 'sku', 'DEMO-CUSHION-1').values.colour, 'Teal')
})

test('a new SKU is stored as the old screen stores one, and its new boxes come back when read', async () => {
  const erp = await openErp()
  const lace = newAccessory('l', { kind: 'Lace', use: '2', unit: 'm' })
  assert.equal(await erp.session.save('sku', putting({ ...newSku(), accessories: [lace] })), true)
  const [key, record] = Object.entries(at(erp.host, 'pt_masterDB')).find(([, one]: any) => one.sku === 'DEMO-NEW-1') as [string, any]
  assert.match(key, /^mdb_\d+_[a-z0-9]+$/)
  assert.equal(record.asin, 'B0DEMO0001')
  assert.equal(record.color, 'Green')
  assert.equal(record.label, 'CPC')
  assert.equal(record.isCustom, false)
  assert.match(record.addedAt, /^\d{4}-\d\d-\d\dT/)
  const row = skuRowFromRecord(key, record)
  assert.equal(row.values.label, 'CPC')
  assert.equal(row.accessories![0].kind, 'Lace')
})

test('a new SKU takes its blanks from the recipe when the ERP offers that', async () => {
  const erp = await openErp()
  erp.host.fillFromRecipe = async (record) => ({ ...record, fabric: 'From recipe' })
  await erp.session.save('sku', putting(newSku()))
  assert.ok(Object.values(at(erp.host, 'pt_masterDB')).some((one: any) => one.sku === 'DEMO-NEW-1' && one.fabric === 'From recipe'))
})

test('a code the ERP already has is not added again, even when this page has not read it yet', async () => {
  const erp = await openErp()
  await erp.host.put('pt_masterDB/mdb_9', { sku: 'DEMO-NEW-1' })
  erp.host.writes.length = 0
  assert.equal(await erp.session.save('sku', putting(newSku())), false)
  assert.deepEqual(erp.host.writes, [])
  assert.match(erp.failed[0], /DEMO-NEW-1: the ERP already has this SKU/)
})

test('a refused save is said with the SKU’s name, and nothing on screen changes', async () => {
  const erp = await openErp()
  const sku = rowNamed(erp, 'sku', 'sku', 'DEMO-CUSHION-1')
  erp.host.failNext('No permission.')
  assert.equal(await erp.session.save('sku', putting(changed(sku, { colour: 'Teal' }))), false)
  assert.match(erp.failed[0], /Not saved in the ERP\. No permission\./)
  assert.equal(rowNamed(erp, 'sku', 'sku', 'DEMO-CUSHION-1').values.colour, 'Blue')
  assert.equal(await erp.session.save('sku', putting(changed(sku, { isActiveWord: 'x' }))), false)
  assert.match(erp.failed[1], /DEMO-CUSHION-1: isActiveWord/)
})

test('the same save pressed twice is made once, a new SKU too', async () => {
  const erp = await openErp({ waitMs: 5 })
  const both = await Promise.all([erp.session.save('sku', putting(newSku())), erp.session.save('sku', putting(newSku()))])
  assert.deepEqual(both, [true, true])
  assert.equal(erp.host.writes.length, 1)
  assert.equal(erp.rows.sku.length, 3)
})

test('two saves made one after the other both stay, each writing only what it changed', async () => {
  const erp = await openErp({ waitMs: 5 })
  const sku = rowNamed(erp, 'sku', 'sku', 'DEMO-CUSHION-1')
  await Promise.all([erp.session.save('sku', putting(changed(sku, { colour: 'Teal' }))), erp.session.save('sku', putting(changed(sku, { size: '20x20' })))])
  assert.equal(at(erp.host, 'pt_masterDB/mdb_1/color'), 'Teal')
  assert.equal(at(erp.host, 'pt_masterDB/mdb_1/size'), '20x20')
})

test('a SKU in use is not deleted; one that is not goes, with every record of its code, to the recycle bin', async () => {
  const erp = await openErp()
  assert.equal(await erp.session.deleteSku(rowNamed(erp, 'sku', 'sku', 'DEMO-TABLE-1')), false)
  assert.match(erp.failed[0], /DEMO-TABLE-1 cannot be deleted — it is used in Order Book: 2, Cutting: 1/)
  assert.deepEqual(erp.host.writes, [])
  await erp.host.put('pt_masterDB/mdb_3', { sku: 'demo-cushion-1' })
  await erp.session.read('sku')
  assert.equal(await erp.session.deleteSku(rowNamed(erp, 'sku', 'sku', 'DEMO-CUSHION-1')), true)
  assert.deepEqual(erp.host.recycleBin.map((one) => one.path), ['pt_masterDB/mdb_1', 'pt_masterDB/mdb_3'])
  assert.deepEqual(erp.rows.sku.map((row) => row.values.sku), ['DEMO-TABLE-1'])
})

test('a person without the right writes nothing, and is told why', async () => {
  const erp = await openErp({ rights: { admin: false, mdbEdit: false } })
  const sku = rowNamed(erp, 'sku', 'sku', 'DEMO-CUSHION-1')
  assert.equal(await erp.session.save('sku', putting(changed(sku, { colour: 'Teal' }))), false)
  assert.equal(await erp.session.deleteSku(sku), false)
  assert.equal(await erp.session.save('vendors', putting(changed(erp.rows.vendors[0], { city: 'Delhi' }))), false)
  assert.deepEqual(erp.host.writes, [])
  assert.match(erp.failed[0], /ask an admin/)
  const editor = { admin: false, mdbEdit: true, accEdit: false, prodEdit: false }
  assert.equal(editRefusal(editor, 'sku'), undefined)
  assert.equal(editRefusal(editor, 'recipe'), undefined)
  for (const adminOnly of ['greige-rfd', 'vendors', 'company-profile', 'company']) assert.match(editRefusal(editor, adminOnly)!, /Only an admin/)
  assert.match(editRefusal(editor, 'accessories')!, /accessories record/)
})

test('a new BOM is claimed under the old screen’s key, in words, and its SKUs are filled', async () => {
  const erp = await openErp()
  const filled: string[][] = []
  erp.host.fillSkusFromRecipes = async (keys) => { filled.push(keys); return 2 }
  const bom = newRow({ articleType: 'Curtain', subtype: 'Sheer', size: '4 x 7', consumption: 2.5, cuttingRequired: 'No' })
  assert.equal(await erp.session.save('recipe', putting(bom)), true)
  const record = at(erp.host, 'pt_masters/recipe/curtain|sheer|4x7')
  assert.equal(record.consumption, '2.5')
  assert.equal(record.cuttingRequired, 'no')
  assert.equal(record.editedBy, 'tester@example.com')
  assert.ok(!('isZip' in record))
  assert.deepEqual(filled, [['curtain|sheer|4x7']])
  assert.match(erp.notes[0], /2 SKUs/)
})

test('a BOM whose size changes moves to its new key with its other fields, never over another one', async () => {
  const erp = await openErp()
  await erp.host.patch({ 'pt_masters/recipe/cushion|plain|18x18/seededBy': 'demo' })
  await erp.session.read('recipe')
  assert.equal(await erp.session.save('recipe', putting(changed(erp.rows.recipe[0], { size: '20x20' }))), true)
  assert.equal(at(erp.host, 'pt_masters/recipe/cushion|plain|18x18'), undefined)
  assert.equal(at(erp.host, 'pt_masters/recipe/cushion|plain|20x20/seededBy'), 'demo')
  await erp.host.put('pt_masters/recipe/cushion|plain|22x22', { articleType: 'Cushion', subtype: 'Plain', size: '22x22' })
  await erp.session.read('recipe')
  const moved = erp.rows.recipe.find((row) => row.values.size === '20x20')!
  assert.equal(await erp.session.save('recipe', putting(changed(moved, { size: '22x22' }))), false)
  assert.match(erp.failed[0], /already has one/)
})

test('a fabric is changed field by field, and a new one takes the next number', async () => {
  const erp = await openErp()
  await erp.session.save('greige-rfd', putting(changed(erp.rows['greige-rfd'][0], { rfdWidth: 58 })))
  assert.deepEqual(erp.host.writes, ['patch pt_masters/greigeRfd/g01/rw'])
  await erp.session.save('greige-rfd', putting(newRow({ rfd: 'Demo voile', greige: 'Demo grey voile', gsm: 90 })))
  const added = at(erp.host, 'pt_masters/greigeRfd/g02')
  assert.deepEqual([added.order, added.greige, added.gsm, added.gw, added.fabrics], [2, 'Demo grey voile', '90', '', []])
})

test('a new fabric somebody else numbered first is not written over', async () => {
  const erp = await openErp()
  const cas = erp.host.cas
  erp.host.cas = async (path, expect, next) => {
    await erp.host.put(path, { greige: 'Theirs' })
    return cas(path, expect, next)
  }
  assert.equal(await erp.session.save('greige-rfd', putting(newRow({ greige: 'Mine' }))), false)
  assert.equal(at(erp.host, 'pt_masters/greigeRfd/g02/greige'), 'Theirs')
  assert.match(erp.failed[0], /added one there just now/)
})

test('a vendor goes into the vendor book in its words; a kind the book has not is refused', async () => {
  const erp = await openErp()
  await erp.session.save('vendors', putting(newRow({ name: 'Demo Stitchers', type: 'Cutting job-worker', phone: '+91 90000-00002', gstin: '08abcde1234f1z5' })))
  const added = at(erp.host, 'pt_masters/vendorBook/v02')
  assert.deepEqual([added.type, added.phone, added.gstin, added.pan], ['cut', '9000000002', '08ABCDE1234F1Z5', 'ABCDE1234F'])
  assert.equal(await erp.session.save('vendors', putting(newRow({ name: 'Demo Printer', type: 'Printer' }))), false)
  assert.match(erp.failed[0], /Vendor Demo Printer: the ERP's vendor book has only/)
})

test('company details are the purchase order settings, and only what changed is written with who and when', async () => {
  const erp = await openErp()
  await erp.session.save('company-profile', putting(changed(erp.rows['company-profile'][0], { terms: 'Delivery in 10 days.' })))
  assert.deepEqual(erp.host.writes, ['patch pt_poSettings/terms pt_poSettings/modifiedBy pt_poSettings/modifiedAt'])
  assert.equal(at(erp.host, 'pt_poSettings/company'), 'Demo Block Prints')
  assert.equal(await erp.session.save('company-profile', putting(changed(erp.rows['company-profile'][0], { name: '' }))), false)
})

test('a list the ERP will not give says so and is not shown as read', async () => {
  const erp = await openErp()
  erp.host.get = async () => { throw new Error('Signed out.') }
  await erp.session.read('sku')
  assert.match(erp.status.sku.problem!, /could not be read: Signed out/)
  assert.equal(erp.rows.sku.length, 2)
})

test('inside the ERP there is no active switch, and no box the ERP would drop', () => {
  const sku = masterInErp(withOwnLists(masterById('sku')!, {}))
  assert.equal(sku.hasNoState, true)
  assert.equal(sku.deleting!.word, 'SKU')
  const vendors = masterInErp(withOwnLists(masterById('vendors')!, {}))
  assert.ok(!vendors.fields.some((field) => ['usedAsPrinter', 'capacity', 'email'].includes(field.key)))
  assert.deepEqual(vendors.fields.find((field) => field.key === 'type')!.choices, ['Greige vendor', 'RFD vendor', 'Quilt filling vendor', 'Cutting job-worker', 'Runner job-worker'])
  assert.equal(vendors.deleting, undefined)
})

test('an error made in the ERP window keeps its words in the pages own window', async () => {
  const theirs = runInNewContext('({ user: {}, get: async () => { throw new Error("The production database refused the change.") }, put: async () => "done" })')
  const host = erpHost({ parent: { ridhiErpHost: theirs } })!
  await assert.rejects(host.get('pt_masters'), (error) => error instanceof Error && error.message === 'The production database refused the change.')
  assert.equal(await host.put('pt_poSettings', {}), 'done')
})

test('deleting a record with no code leaves the other records with no code alone', async () => {
  const erp = await openErp()
  await erp.host.put('pt_masterDB/mdb_8', { sku: '', articleType: 'Cushion' })
  await erp.host.put('pt_masterDB/mdb_9', { sku: '', articleType: 'Towel' })
  await erp.session.read('sku')
  assert.equal(await erp.session.deleteSku(rowNamed(erp, 'sku', 'articleType', 'Towel')), true)
  assert.equal(at(erp.host, 'pt_masterDB/mdb_9'), undefined)
  assert.equal(at(erp.host, 'pt_masterDB/mdb_8')?.articleType, 'Cushion')
})
