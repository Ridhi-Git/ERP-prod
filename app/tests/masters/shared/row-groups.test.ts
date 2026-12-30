/* Accessories under their department and shops under their platform (Ravi, 28 Dec), and the company's own page. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { openedCopy } from '../../../database/masters/masterCache.ts'
import { ACCESSORIES_ID, ACCESSORY_ROWS, COMPANY_ID, startingRows } from '../../../database/masters/ownLists.ts'
import { companyParts } from '../../../frontend/modules/masters/company/companyMaster.ts'
import { masterById, withOwnLists } from '../../../frontend/modules/masters/masterList.ts'
import { formProblemsOf } from '../../../frontend/modules/masters/shared/card/formRules.ts'
import { masterAsCsv } from '../../../frontend/modules/masters/shared/excel/excelFile.ts'
import { columnChoices, readHiddenColumns, tableColumnChoices } from '../../../frontend/modules/masters/shared/list/columnChoice.ts'
import { groupCounts, groupNameOf, rowsInGroups } from '../../../frontend/modules/masters/shared/list/rowGroups.ts'
import type { MasterRow } from '../../../frontend/modules/masters/shared/masterShape.ts'

const accessories = startingRows(ACCESSORIES_ID), shops = startingRows(COMPANY_ID)
const made = (id: string, values: MasterRow['values']): MasterRow => ({ id, isActive: true, values })
const groupsOf = (id: string, rows: MasterRow[]) => {
  const master = withOwnLists(masterById(id)!, { [id]: rows })
  const groups: Record<string, string[]> = {}
  for (const row of rowsInGroups(master, rows)) (groups[groupNameOf(master, row)] ??= []).push(String(row.values.name ?? row.values.seller))
  return groups
}

test('the accessories stand under the departments Ravi agreed', () => {
  assert.deepEqual(Object.entries(groupsOf(ACCESSORIES_ID, accessories)), [
    ['Packing', ['Polybag', 'Box', 'Tag']], ['Stitching', ['Label', 'Zip', 'Hook', 'Lace', 'Button']], ['Filling', ['Filler']],
  ])
})

test('a department of your own gets a heading and is offered again; an accessory without one stands last', () => {
  const rows = [made('n', { name: 'Net' }), made('t', { name: 'Tape', department: 'Ironing' }), made('p', { name: 'Pouch', department: ' packing' }), ...accessories]
  assert.deepEqual(Object.keys(groupsOf(ACCESSORIES_ID, rows)), ['Packing', 'Stitching', 'Filling', 'Ironing', 'No department yet'])
  assert.deepEqual(groupsOf(ACCESSORIES_ID, rows).Packing[0], 'Pouch')
  const page = withOwnLists(masterById(ACCESSORIES_ID)!, { [ACCESSORIES_ID]: rows })
  assert.deepEqual(page.fields.find(({ key }) => key === 'department')!.picks, ['Packing', 'Stitching', 'Filling', 'Ironing'])
})

test('a new accessory needs its department', () => {
  const page = withOwnLists(masterById(ACCESSORIES_ID)!, {})
  assert.deepEqual(Object.keys(formProblemsOf(page, made('n', { name: 'Net', department: '' }), accessories)), ['department'])
})

test('a list kept on a PC from before gets its departments, without a change nobody made; one moved since stays moved', () => {
  const old = accessories.map((row) => ({ ...row, values: Object.fromEntries(Object.entries(row.values).filter(([key]) => key !== 'department')) }))
  const { list } = openedCopy(ACCESSORIES_ID, { rows: old, before: { [ACCESSORY_ROWS.zip]: old[4] }, loadedAt: '' })
  assert.deepEqual(list.rows, accessories)
  assert.equal(list.before[ACCESSORY_ROWS.zip]!.values.department, 'Stitching')
  const moved = accessories.map((row) => (row.id === ACCESSORY_ROWS.label ? { ...row, values: { ...row.values, department: 'Packing' } } : row))
  assert.deepEqual(openedCopy(ACCESSORIES_ID, { rows: moved, before: {}, loadedAt: '' }).list.rows, moved)
})

test('the shops stand under their platform, a new platform after ours and Custom last', () => {
  const rows = [...shops, made('m', { seller: 'Ridhi', platform: 'Amaze' }), made('z', { seller: 'Ridhi', platform: 'Zepto' })]
  const groups = groupsOf(COMPANY_ID, rows)
  assert.deepEqual(Object.keys(groups), ['Amazon', 'Shopify', 'Etsy', 'Amaze', 'Zepto', 'Custom'])
  assert.deepEqual(groups.Amazon, ['Ridhi', 'CPC', 'Whimsicalflow'])
})

test('the heading takes the place of the column on screen; Excel still has it', () => {
  for (const [id, label] of [[ACCESSORIES_ID, 'Department'], [COMPANY_ID, 'Platform']]) {
    const master = masterById(id)!
    assert.deepEqual([columnChoices(master), tableColumnChoices(master)].map((all) => all.some((c) => c.label === label)), [true, false])
    assert.match(masterAsCsv(master, []), new RegExp(`"${label}"`))
  }
})

test('a column hidden before it became a heading no longer counts as hidden', () => {
  const store = { getItem: () => JSON.stringify(['platform', 'link']), setItem: () => {} }
  assert.deepEqual(readHiddenColumns(masterById(COMPANY_ID)!, store), ['link'])
})

test('a heading counts its whole group, not the part on this page', () => {
  assert.deepEqual([...groupCounts(masterById(ACCESSORIES_ID)!, accessories)], [['Packing', 3], ['Stitching', 5], ['Filling', 1]])
})

test('a list without groups keeps the order it was given', () => {
  const rows = [made('b', { sku: 'B' }), made('a', { sku: 'A' })]
  assert.equal(rowsInGroups(masterById('sku')!, rows), rows)
})

test('a web address with commas stays one link', () => {
  const website = 'https://maps.example.com/@26.9,75.8'
  assert.deepEqual(companyParts({ values: { website } }).at(-1)!.facts[0].links, [website])
})

test('the company page shows every detail in its part, blank ones too', () => {
  const parts = companyParts({ values: { name: 'Test Prints', address: '1 Test Road', city: 'Jaipur', pincode: '302001', gstin: 'X', pages: 'instagram.com/test, facebook.com/test' } })
  assert.deepEqual(parts.map(({ name }) => name), ['Address', 'Contact', 'Tax numbers', 'Website and pages'])
  assert.deepEqual(parts[0].facts.map(({ text }) => text), ['1 Test Road, Jaipur, 302001', ''])
  assert.deepEqual(parts[3].facts.map(({ links }) => links), [[], ['instagram.com/test', 'facebook.com/test']])
  assert.equal(companyParts({ values: { note: 'Closed on Sunday' } }).at(-1)!.name, 'Note')
})
