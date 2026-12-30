/* The old Masters page's word lists, rules and base codes, read and saved in a pretend ERP (Ravi, 30 Dec). Every record is made up. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fakeErpHost } from '../../database/fakeErpHost.ts'
import { erpSession } from '../../database/masters/erpSession.ts'
import { editRefusal, ERP_LIST_IDS, readErpList } from '../../database/masters/erpStore.ts'
import { allMasters, ERP_GROUPS, masterById, withOwnLists, withSkuRows } from '../../frontend/modules/masters/masterList.ts'
import { masterInErp } from '../../frontend/modules/masters/shared/erpMaster.ts'
import { formNotes } from '../../frontend/modules/masters/shared/masterChecks.ts'
import { skuWordsOf, WORD_MASTERS } from '../../frontend/modules/masters/word-lists/wordLists.ts'
import { importPlan } from '../../frontend/modules/masters/shared/excel/excelImport.ts'
import { gridOfCsv } from '../../frontend/modules/masters/shared/excel/spreadsheetFile.ts'
import type { MasterRow } from '../../frontend/modules/masters/shared/masterShape.ts'

const start = () => ({
  pt_masterDB: {
    mdb_1: { sku: 'DMO101-60', articleType: 'Cushion', subtype: 'Ruffle', color: 'Blue', size: '18 x 18', isRuffle: true },
    mdb_2: { sku: 'DMO102-60', articleType: 'Cushion', subtype: 'ruffle', color: 'blue', size: '18x18', isRuffle: true },
    mdb_3: { sku: 'DEMO-TABLE', articleType: 'Table cover', subtype: 'Printed', color: 'Red', size: '60x90' },
  },
  pt_masters: {
    articleType: { r0: { code: 'CUSHION', desc: 'Cushion', active: true }, r1: { code: 'TABLE', desc: 'Table cover' } },
    articleSubtype: { r0: { code: 'RUFFLE', desc: 'Ruffle', parentCode: 'CUSHION' } },
    colour: { r0: { code: 'BLUE', desc: 'Blue', oldNote: 'kept' }, r4: { code: 'RED', desc: 'Red', noPrint: true } },
    size: [{ code: '18X18', desc: '18x18' }],
    fabricType: { r0: { code: 'SHEET', desc: 'Sheeting', widthIn: 63, greige: 'Grey sheeting' }, r1: { code: 'CAM', desc: 'Cambric' }, r2: { code: 'OLD', desc: 'Old cloth', active: false } },
    ruffleRule: [{ subtype: 'Other', size: '10x10', fabric: 'Cambric', meters: 1 }],
    printRule: [{ articleType: 'Table cover', subtype: 'Printed', print: true, fabric: '*', issueAs: 'cut', panels: 1, extra: 'kept' }],
    skuCode: { skc_1: { article: 'Cushion', subtype: 'Ruffle', size: '18x18', base: 'DMO-60' } },
  },
})

async function open(options: Parameters<typeof fakeErpHost>[1] = {}) {
  const host = fakeErpHost(start(), options)
  const rows: Record<string, MasterRow[]> = {}
  const failed: string[] = []
  const session = erpSession(host, {
    rowsOf: (id) => rows[id] ?? [], show: (id, list) => { rows[id] = list }, status: () => {}, failed: (message) => failed.push(message), note: () => {},
  })
  for (const id of ERP_LIST_IDS) await session.read(id)
  host.writes.length = 0
  const page = () => withSkuRows(Object.fromEntries(Object.entries(rows).map(([id, list]) => [id, { rows: list }])))
  const shown = (listId: string) => page()[listId].rows
  const rowOf = (listId: string, box: string, word: string) => shown(listId).find((row) => row.values[box] === word)!
  const save = (listId: string, ...put: MasterRow[]) => session.save(listId, { put, remove: [] })
  const at = (path: string) => path.split('/').reduce<any>((node, key) => node?.[key], host.tree)
  return { host, rows, failed, shown, rowOf, save, at }
}

const changed = (row: MasterRow, values: MasterRow['values'], more: Partial<MasterRow> = {}): MasterRow => ({ ...row, values: { ...row.values, ...values }, ...more })
const newRow = (values: MasterRow['values']): MasterRow => ({ id: crypto.randomUUID(), isActive: true, values })

test('the word lists come up from the ERP, an array list too, with the SKUs that say each word', async () => {
  const erp = await open()
  assert.equal(erp.rowOf('colour', 'name', 'Blue').values.skus, 2)
  assert.equal(erp.rowOf('colour', 'name', 'Red').values.printed, false)
  assert.equal(erp.rowOf('size', 'name', '18x18').values.code, '18X18')
  assert.equal(erp.rowOf('article-subtype', 'name', 'Ruffle').values.parent, 'CUSHION')
  assert.equal(erp.rowOf('fabric-type', 'name', 'Old cloth').isActive, false)
  assert.deepEqual(skuWordsOf(erp.rows).fabric, ['Cambric', 'Sheeting'])
})

test('a change writes only its own boxes, and retiring keeps the row', async () => {
  const erp = await open()
  const blue = erp.rowOf('colour', 'name', 'Blue')
  assert.equal(await erp.save('colour', changed(blue, { printed: false })), true)
  assert.deepEqual(erp.host.writes, ['patch pt_masters/colour/r0/noPrint pt_masters/colour/r0/modifiedBy pt_masters/colour/r0/modifiedAt'])
  assert.equal(erp.at('pt_masters/colour/r0/oldNote'), 'kept')
  await erp.save('colour', changed(erp.rowOf('colour', 'name', 'Blue'), { printed: true }, { isActive: false }))
  assert.equal(erp.at('pt_masters/colour/r0/noPrint'), undefined)
  assert.equal(erp.at('pt_masters/colour/r0/active'), false)
  assert.equal(erp.at('pt_masters/colour/r0/desc'), 'Blue')
})

test('a new row takes the next key and never writes over one', async () => {
  const erp = await open()
  assert.equal(await erp.save('colour', newRow({ code: 'TEAL', name: 'Teal', printed: true })), true)
  assert.deepEqual(erp.host.writes, ['cas pt_masters/colour/r5'])
  const teal = erp.at('pt_masters/colour/r5')
  assert.deepEqual([teal.code, teal.desc, teal.active, teal.createdBy, teal.noPrint], ['TEAL', 'Teal', true, 'tester@example.com', undefined])
})

test('what the old screen refuses is refused, in words naming the row', async () => {
  const erp = await open()
  const refused = async (listId: string, row: MasterRow, words: RegExp) => {
    assert.equal(await erp.save(listId, row), false)
    assert.match(erp.failed.at(-1)!, words)
  }
  await refused('colour', newRow({ code: 'blue', name: 'Navy', printed: true }), /Navy: the code "blue" is already used by "Blue"/)
  await refused('colour', newRow({ code: '', name: 'Navy', printed: true }), /give it a code/)
  await refused('article-subtype', newRow({ code: 'PLAIN', name: 'Plain', parent: '' }), /Plain: pick which article type/)
  await refused('article-type', changed(erp.rowOf('article-type', 'name', 'Cushion'), {}, { isActive: false }), /Cushion: 1 article subtypes still belong to it \(Ruffle\)/)
  await refused('fabric-type', changed(erp.rowOf('fabric-type', 'name', 'Cambric'), { widthIn: 201 }), /Cambric: a width is in inches/)
  await refused('fabric-type', changed(erp.rowOf('fabric-type', 'name', 'Cambric'), { greige: 'grey  sheeting' }), /already the greige of Sheeting/)
  assert.deepEqual(erp.host.writes, [])
})

test('only an admin changes a word list; rules take production rights and base codes the Master Database', () => {
  const rights = { admin: false, mdbEdit: true, accEdit: true, prodEdit: false }
  assert.match(editRefusal(rights, 'colour')!, /Only an admin/)
  assert.equal(editRefusal(rights, 'base-codes'), undefined)
  assert.match(editRefusal(rights, 'ruffle-rules')!, /printing and ruffle rules/)
  assert.equal(editRefusal({ ...rights, prodEdit: true }, 'print-rules'), undefined)
})

test('there is a ruffle row for every ruffle product of the SKUs, and its rule is added beside the others', async () => {
  const erp = await open()
  assert.equal(erp.shown('ruffle-rules').length, 1)
  const row = erp.shown('ruffle-rules')[0]
  assert.equal(row.values.skus, 2)
  assert.equal(await erp.save('ruffle-rules', changed(row, { fabric: 'Cambric', meters: 0.45678 })), true)
  assert.deepEqual(erp.host.writes, ['cas pt_masters/ruffleRule'])
  const [kept, added] = erp.at('pt_masters/ruffleRule')
  assert.equal(kept.subtype, 'Other')
  assert.deepEqual([added.subtype, added.size, added.fabric, added.meters, added.by], ['Ruffle', '18 x 18', 'Cambric', 0.457, 'tester@example.com'])
  assert.equal(erp.shown('ruffle-rules')[0].values.fabric, 'Cambric')
  await erp.save('ruffle-rules', changed(erp.shown('ruffle-rules')[0], { fabric: '', meters: '' }))
  assert.equal(erp.at('pt_masters/ruffleRule').length, 1)
})

test('a ruffle cloth not in use, no metres, or a change made meanwhile stops the save', async () => {
  const erp = await open()
  const row = erp.shown('ruffle-rules')[0]
  assert.equal(await erp.save('ruffle-rules', changed(row, { fabric: 'Old cloth' })), false)
  assert.match(erp.failed.at(-1)!, /Ruffle 18 x 18: "Old cloth" is not in the Fabric Type list/)
  assert.equal(await erp.save('ruffle-rules', changed(row, { meters: 0 })), false)
  assert.match(erp.failed.at(-1)!, /more than nothing/)
  erp.host.cas = async () => 'changed'
  assert.equal(await erp.save('ruffle-rules', changed(row, { meters: 1 })), false)
  assert.match(erp.failed.at(-1)!, /somebody changed these rules just now/)
})

test('a printing rule keeps the ERP’s own words, and its other fields', async () => {
  const erp = await open()
  const set = erp.rowOf('print-rules', 'subtype', 'Printed')
  assert.deepEqual([set.values.printed, set.values.fabric, set.values.issueAs], ['Printed', 'Whichever wastes least (by width)', 'Cut pieces'])
  await erp.save('print-rules', changed(set, { lay: 'Length across the cloth (always turned)', issueAs: 'Running cloth (metres)', printed: '' }))
  const [rule] = erp.at('pt_masters/printRule')
  assert.deepEqual([rule.lay, rule.issueAs, rule.print, rule.fabric, rule.extra], ['length', 'running', undefined, '*', 'kept'])
  const unset = erp.rowOf('print-rules', 'subtype', 'Ruffle')
  await erp.save('print-rules', changed(unset, { printed: 'No printing' }))
  assert.equal(erp.at('pt_masters/printRule')[1].print, false)
  assert.equal(await erp.save('print-rules', changed(erp.rowOf('print-rules', 'subtype', 'Printed'), { panels: 21 })), false)
  assert.match(erp.failed.at(-1)!, /Table cover Printed: Panels a piece/)
})

test('base codes are saved, refused and deleted as the old screen does', async () => {
  const erp = await open()
  const base = (word: string, more: MasterRow['values'] = {}) => newRow({ base: word, articleType: 'Cushion', subtype: 'Plain', size: '16x16', brand: 'Ridhi', ...more })
  assert.equal(await erp.save('base-codes', base('dmo-pl')), true)
  const added = Object.values(erp.at('pt_masters/skuCode') as Record<string, any>).find((record) => record.base === 'DMO-PL')
  assert.deepEqual([added.article, added.brand, added.by], ['Cushion', undefined, 'tester@example.com'])
  assert.equal(await erp.save('base-codes', base('dmo-60')), false)
  assert.match(erp.failed.at(-1)!, /DMO-60 is already the base code of Cushion · Ruffle · 18x18/)
  assert.equal(await erp.save('base-codes', base('DMO101-60')), false)
  assert.match(erp.failed.at(-1)!, /looks like a full SKU/)
  await erp.save('base-codes', changed(erp.rowOf('base-codes', 'base', 'DMO-60'), {}, { isActive: false }))
  assert.equal(erp.at('pt_masters/skuCode/skc_1'), undefined)
  assert.equal(erp.host.recycleBin[0].path, 'pt_masters/skuCode/skc_1')
})

test('a new colour made with SKU codes joins the colour list in the same write', async () => {
  const erp = await open()
  const sku = newRow({ sku: 'DMO327-60', articleType: 'Cushion', subtype: 'Plain', colour: 'Sage Mist', size: '16x16', maker: 'Ridhi', baseCode: 'DMO-60' })
  assert.equal(await erp.save('sku', sku), true)
  assert.equal(erp.host.writes.length, 1)
  assert.match(erp.host.writes[0], /pt_masters\/colour\/r5/)
  assert.ok(erp.rowOf('colour', 'name', 'Sage Mist'))
  assert.deepEqual([erp.at('pt_masters/colour/r5/code'), erp.at('pt_masters/colour/r5/desc')], ['SAGE MIST', 'Sage Mist'])
  await erp.save('sku', newRow({ ...sku.values, sku: 'DMO327-61' }))
  assert.equal(erp.at('pt_masters/colour/r6'), undefined)
})

test('an old list sheet is imported: a known code changes its row, a new one is added', async () => {
  const erp = await open()
  const master = WORD_MASTERS.colours
  const grid = gridOfCsv(['Code,Name,Printed', 'BLUE,Blue,No', 'TEAL,Teal,Yes', 'MINT,Mint,Yes'].join('\r\n'))
  const plan = importPlan(master, [{ name: '', isHidden: false, grid }], erp.shown('colour'))
  assert.equal(await erp.save('colour', ...plan.save.put), true)
  assert.equal(erp.at('pt_masters/colour/r0/noPrint'), true)
  assert.deepEqual([erp.at('pt_masters/colour/r5/desc'), erp.at('pt_masters/colour/r6/desc')], ['Teal', 'Mint'])
})

test('the new lists show only inside the ERP, keep their Active switch and offer the other lists’ words', async () => {
  assert.equal(masterById('colour'), undefined)
  const erp = await open()
  Object.assign(globalThis, { ridhiErpHost: erp.host })
  try {
    assert.equal(allMasters().filter((master) => ERP_GROUPS.some((group) => group.masters.includes(master))).length, 10)
    const subtypes = withOwnLists(masterById('article-subtype')!, erp.rows)
    assert.deepEqual(subtypes.fields.find((field) => field.key === 'parent')!.choices, ['CUSHION', 'TABLE'])
    assert.equal(masterInErp(subtypes).hasNoState, undefined)
    const prints = withOwnLists(masterById('print-rules')!, erp.rows)
    assert.deepEqual(prints.fields.find((field) => field.key === 'fabric')!.choices, ['Whichever wastes least (by width)', 'Cambric', 'Sheeting'])
    assert.match(formNotes(masterById('colour')!, erp.rowOf('colour', 'name', 'Blue'), erp.rows).name, /2 SKUs carry this name/)
    assert.deepEqual(await readErpList(erp.host, 'pack-of'), [])
  } finally {
    Reflect.deleteProperty(globalThis, 'ridhiErpHost')
  }
})
