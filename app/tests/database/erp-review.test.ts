/* What two reviewers found on 30 Dec before the switch is turned on: a stale screen must never delete or half-write a record,
 * the old packing fields are the newer word, and nothing the old screens did may be lost. Every record here is made up. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fakeErpHost } from '../../database/fakeErpHost.ts'
import { erpSession } from '../../database/masters/erpSession.ts'
import { recipeRowFromRecord, skuRowFromRecord } from '../../database/masters/erpRead.ts'
import { oldToolsFor } from '../../frontend/modules/masters/shared/oldTools.ts'
import { masterInErp } from '../../frontend/modules/masters/shared/erpMaster.ts'
import { importPlan } from '../../frontend/modules/masters/shared/excel/excelImport.ts'
import { masterById } from '../../frontend/modules/masters/masterList.ts'
import { WORD_MASTERS } from '../../frontend/modules/masters/word-lists/wordLists.ts'
import type { MasterRow } from '../../frontend/modules/masters/shared/masterShape.ts'

const SKU = { sku: 'DEMO-A', articleType: 'Cushion', subtype: 'Plain', size: '16x16', color: 'Blue', brand: 'X', cuttingRequired: true }
const BOM = { articleType: 'Cushion', subtype: 'Plain', size: '16x16', fabric: 'Cotton' }
const demoTree = () => ({
  pt_masterDB: { k1: { ...SKU } },
  pt_masters: {
    recipe: { 'cushion|plain|16x16': { ...BOM } }, vendorBook: { v01: { name: 'Demo Vendor', type: 'greige' } },
    greigeRfd: { g01: { greige: 'Demo greige', fabrics: ['Cotton', 'Cotton 2'] } },
  },
})

async function open(tree: Record<string, unknown> = demoTree(), usage: Record<string, Record<string, number>> = {}) {
  const host = fakeErpHost(tree, { usage })
  const rows: Record<string, MasterRow[]> = {}
  const failed: string[] = []
  const session = erpSession(host, { rowsOf: (id) => rows[id] ?? [], show: (id, list) => { rows[id] = list }, status: () => {}, failed: (message) => failed.push(message), note: () => {} })
  for (const id of ['sku', 'recipe', 'vendors', 'greige-rfd', 'base-codes']) await session.read(id)
  host.writes.length = 0
  return { host, session, rows, failed }
}
const at = (tree: Record<string, unknown>, path: string) => path.split('/').reduce<any>((node, key) => node?.[key], tree)
const changed = (row: MasterRow, values: MasterRow['values']): MasterRow => ({ ...row, values: { ...row.values, ...values } })
const putting = (...put: MasterRow[]) => ({ put, remove: [] })

test('a record given another code since the page read it is not deleted by the old code', async () => {
  const erp = await open(demoTree(), { 'DEMO-B': { 'Order Book': 7 } })
  at(erp.host.tree, 'pt_masterDB/k1').sku = 'DEMO-B'
  assert.equal(await erp.session.deleteSku(erp.rows.sku[0]), false)
  assert.equal(at(erp.host.tree, 'pt_masterDB/k1').sku, 'DEMO-B')
  assert.deepEqual(erp.host.writes, [])
  assert.match(erp.failed[0], /DEMO-A.*Reload/)
})

test('every record of a code, one added since included, goes in one step and into the recycle bin', async () => {
  const erp = await open()
  at(erp.host.tree, 'pt_masterDB').k2 = { ...SKU, sku: 'demo-a' }
  assert.equal(await erp.session.deleteSku(erp.rows.sku[0]), true)
  assert.deepEqual(erp.host.writes, ['patch pt_masterDB/k1 pt_masterDB/k2'])
  assert.deepEqual(erp.host.recycleBin.map((item) => item.path), ['pt_masterDB/k1', 'pt_masterDB/k2'])
  assert.deepEqual(erp.rows.sku, [])
})

test('a SKU, BOM or vendor somebody removed is not written back in part', async () => {
  for (const [list, path, values] of [['sku', 'pt_masterDB/k1', { colour: 'Red' }], ['recipe', 'pt_masters/recipe/cushion|plain|16x16', { fabric: 'Linen' }],
    ['recipe', 'pt_masters/recipe/cushion|plain|16x16', { size: '18x18' }], ['vendors', 'pt_masters/vendorBook/v01', { city: 'Jaipur' }]] as const) {
    const erp = await open()
    const [parent, key] = [path.slice(0, path.lastIndexOf('/')), path.slice(path.lastIndexOf('/') + 1)]
    delete at(erp.host.tree, parent)[key]
    assert.equal(await erp.session.save(list, putting(changed(erp.rows[list][0], values))), false, `${list} ${key}`)
    assert.deepEqual(erp.host.writes, [])
    assert.match(erp.failed[0], /Reload/)
  }
})

test('many SKUs saved at once are checked too, and one that is gone stops them all', async () => {
  const many = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`k${i}`, { ...SKU, sku: `DEMO-${i}` }]))
  const erp = await open({ pt_masterDB: many })
  const edits = erp.rows.sku.map((row) => changed(row, { colour: 'Red' }))
  delete at(erp.host.tree, 'pt_masterDB').k11
  assert.equal(await erp.session.save('sku', putting(...edits)), false)
  assert.match(erp.failed[0], /^Not saved in the ERP\. DEMO-11:/)
  assert.deepEqual(erp.host.writes, [])
  assert.equal(await erp.session.save('sku', putting(...edits.slice(0, 11))), true)
  assert.equal(at(erp.host.tree, 'pt_masterDB/k10').color, 'Red')
})

test('a removal of base codes that stops halfway says so and shows what is left', async () => {
  const code = (base: string) => ({ base, article: 'Cushion', subtype: 'Plain', size: '16x16' })
  const erp = await open({ pt_masters: { skuCode: { a: code('RC-1616'), b: code('RC-1818') } } })
  const remove = erp.host.remove
  let asked = 0
  erp.host.remove = async (path) => { if (++asked === 2) throw new Error('No network.'); await remove(path) }
  const gone = erp.rows['base-codes'].map((row) => ({ ...row, isActive: false }))
  assert.equal(await erp.session.save('base-codes', putting(...gone)), false)
  assert.match(erp.failed[0], /1 of 2 base codes were removed, then: No network/)
  assert.equal(erp.rows['base-codes'].length, 1)
})

const packed = (stored: Record<string, unknown>) => {
  const { values } = skuRowFromRecord('k1', { ...SKU, ...stored })
  return [values.box, values.boxSize, values.polybagType, values.polybagSize].map((value) => value ?? '')
}

test('where an old screen changed the packing, the old fields are shown', () => {
  assert.deepEqual(packed({ box: 'Yes', boxSize: 'BOX-OLD', packType: 'Polythene', packMaterial: 'POLY-NEW' }), ['No', '', 'Polybag', 'POLY-NEW'])
  assert.deepEqual(packed({ box: 'Yes', boxSize: 'BOX-OLD', polybagType: 'PP', polybagSize: '12x12', packType: 'Box', packMaterial: 'BOX-NEW' }), ['Yes', 'BOX-NEW', 'PP', '12x12'])
  assert.deepEqual(packed({ polybagType: 'LD bag', polybagSize: '10x10', packType: 'Polythene', packMaterial: '14x14' }), ['', '', 'LD bag', '14x14'])
  assert.deepEqual(packed({ box: 'Yes', boxSize: 'BOX-OLD', packType: '', packMaterial: '' }), ['No', '', '', ''])
})

test('where both say the same, the page’s own boxes stand', () => {
  assert.deepEqual(packed({ box: 'Yes', boxSize: '9x9x3', polybagType: 'PP', polybagSize: '12x12', packType: 'Box', packMaterial: '9x9x3' }), ['Yes', '9x9x3', 'PP', '12x12'])
  assert.equal(recipeRowFromRecord('r', { ...BOM, box: 'Yes', boxSize: 'BOX-OLD', packType: 'Polythene', packMaterial: 'P' }).values.box, 'No')
})

test('a fabric keeps the cloth names the SKUs carry, on a new one and a changed one', async () => {
  const erp = await open()
  assert.equal(erp.rows['greige-rfd'][0].values.appFabric, 'Cotton, Cotton 2')
  await erp.session.save('greige-rfd', putting(changed(erp.rows['greige-rfd'][0], { appFabric: 'Cotton, Voile ' })))
  assert.deepEqual(at(erp.host.tree, 'pt_masters/greigeRfd/g01').fabrics, ['Cotton', 'Voile'])
  await erp.session.save('greige-rfd', putting({ id: 'new', isActive: true, values: { greige: 'Demo linen', appFabric: 'Linen' } }))
  assert.deepEqual(at(erp.host.tree, 'pt_masters/greigeRfd/g02').fabrics, ['Linen'])
  assert.ok(masterInErp(masterById('greige-rfd')!).fields.some((field) => field.key === 'appFabric'))
})

const sheet = (...lines: string[][]) => [{ name: 'Colours', isHidden: false, grid: [['Code', 'Name', 'State'], ...lines] }]
const colour = (code: string, isActive: boolean): MasterRow => ({ id: code, isActive, values: { code, name: `${code} name`, printed: true } })

test('the State column of an old word-list sheet retires a row and brings one back', () => {
  const rows = [colour('RED', true), colour('BLU', false), colour('GRN', false)]
  const plan = importPlan(WORD_MASTERS.colours, sheet(['RED', 'RED name', 'retired'], ['BLU', 'BLU name', 'in use'], ['GRN', 'GRN name', 'retired']), rows)
  assert.deepEqual(plan.save.put.map((row) => [row.id, row.isActive]), [['RED', false], ['BLU', true]])
  assert.deepEqual([plan.unreadColumns, plan.leftOut, plan.notUsed], [[], [], []])
})

test('a retired row stays put where the sheet says nothing of its state', () => {
  const plan = importPlan(WORD_MASTERS.colours, sheet(['BLU', 'BLU name', '']), [colour('BLU', false)])
  assert.match(plan.leftOut[0].why, /inactive/)
})

test('the old screen is offered for what is not rebuilt, printer logins to an admin only', () => {
  const admin = { ...fakeErpHost(), openOld: async () => {} }
  assert.deepEqual(oldToolsFor('vendors', admin).map((choice) => choice.tool), ['printers'])
  assert.deepEqual(oldToolsFor('vendors', { ...fakeErpHost({}, { rights: { admin: false } }), openOld: async () => {} }), [])
  assert.deepEqual(oldToolsFor('sku', admin).map((choice) => choice.tool), ['customSkus', 'customCodes', 'fabricPrinting'])
  assert.deepEqual(oldToolsFor('sku', fakeErpHost()), [])
  assert.deepEqual(oldToolsFor('sku', undefined), [])
})
