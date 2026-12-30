/* Master data read from Supabase and kept on this PC (Ravi, 21 Dec). Made-up records only; no real server is called. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { accessoriesText } from '../../frontend/modules/masters/shared/accessories/skuAccessories.ts'
import { fetchTable, greigeRfdRowsOf, loadLiveRows, recipeRowOf, skuRowOf } from '../../database/masters/liveData.ts'
import type { FetchLike } from '../../database/masters/liveData.ts'
import { COPY_SHAPE, copyToKeep, openedCopy, replacedUnlessChanged, rowsForSaving } from '../../database/masters/masterCache.ts'

const config = { url: 'https://example.test', key: 'test-key' }
const makeRecords = (count: number, from = 1) => Array.from({ length: count }, (_, i) => ({ id: from + i }))
const answer = (body: unknown, status = 200) => ({ ok: status < 300, status, json: async () => body })

test('a table is read a request at a time until a short page ends it', async () => {
  const offsets: string[] = []
  const fetchFn: FetchLike = async (url) => {
    const offset = Number(new URL(url).searchParams.get('offset'))
    offsets.push(String(offset))
    return answer(offset === 0 ? makeRecords(1000) : offset === 1000 ? makeRecords(1000, 1001) : makeRecords(7, 2001))
  }
  const rows = await fetchTable('skus', 'id', config, fetchFn, 0)
  assert.equal(rows.length, 2007)
  assert.deepEqual(offsets, ['0', '1000', '2000'])
})

test('the public key and the core schema are sent, never anything else', async () => {
  let sent: Record<string, string> = {}
  await fetchTable('skus', 'id', config, async (_url, init) => { sent = init.headers; return answer([]) }, 0)
  assert.deepEqual(sent, { apikey: 'test-key', 'Accept-Profile': 'core' })
})

test('a failed request is tried again, then reported by table name', async () => {
  let tries = 0
  const failing: FetchLike = async () => { tries++; return answer({}, 503) }
  await assert.rejects(fetchTable('fabrics', 'id', config, failing, 0), /Could not read fabrics.*503/)
  assert.equal(tries, 3)
  let attempts = 0
  const flaky: FetchLike = async () => { attempts++; return attempts < 2 ? answer({}, 500) : answer(makeRecords(2)) }
  assert.equal((await fetchTable('fabrics', 'id', config, flaky, 0)).length, 2)
})

test('a SKU record becomes a SKU row, with blanks trimmed and yes/no kept as yes/no', () => {
  const row = skuRowOf({ id: 7, sku: ' RTC1-72140 ', brand: ' ', article_type: 'Tablecloth', subtype: 'Rectangular Tablecloth', color: 'Meca Orange',
    size: '72x140', fabric: 'Sheeting 72', pack_of: '1', manufacturer: 'Ridhi', asin: null, cutting_required: true, is_zip: false, is_ruffle: null, filler_fabric_required: false, image_url: '' })
  assert.equal(row.id, 'db-7')
  assert.equal('erpKey' in row, false)
  assert.equal(skuRowOf({ id: 7, legacy_key: 'mdb_1' }).erpKey, 'mdb_1')
  assert.equal(row.values.sku, 'RTC1-72140')
  assert.equal(row.values.brand, '')
  assert.equal(row.values.colour, 'Meca Orange')
  assert.equal(row.values.asin, '')
  assert.equal(row.values.cuttingRequired, true)
  assert.deepEqual(row.accessories, [])
  assert.deepEqual(row.pictures, [])
})

test('a SKU record brings its zip, filler, ruffle and piping with their sizes and amounts, and its cloth and packing', () => {
  const row = skuRowOf({ id: 1, sku: 'A', consumption: 0.95, pack_type: 'Polythene', pack_material: '12x10', is_zip: true, zip_qty: 1, chain_length: 20,
    filler_fabric_required: true, filling_qty: '1.75', is_ruffle: true, ruffle_fabric: 'Cambric', ruffle_meters: 0.4, is_piping: true, piping_fabric: 'Poplin', piping_meters: 0.05 })
  assert.equal(accessoriesText(row), 'Zip: 20 in, 1 pc; Filler: 1.75 (unit not set); Ruffle: Cambric, 0.4 m; Piping: Poplin, 0.05 m')
  assert.deepEqual([row.values.consumption, row.values.polybagType, row.values.polybagSize], [0.95, 'Polybag', '12x10'])
})

test('a mark of "no" wins over a fabric left behind, a 0 is blank, and a yes with nothing else says details missing', () => {
  assert.deepEqual(skuRowOf({ id: 1, sku: 'A', is_piping: false, piping_fabric: 'Poplin', is_ruffle: null, ruffle_fabric: 'Cambric' }).accessories, [])
  const row = skuRowOf({ id: 2, sku: 'B', consumption: 0, is_zip: true, zip_qty: 0, chain_length: null })
  assert.equal(row.values.consumption, '')
  assert.equal(accessoriesText(row), 'Zip: 1 pc, details missing')
})

test('a zip with no quantity means one zip, as in the old ERP', () => {
  assert.equal(accessoriesText(skuRowOf({ id: 1, sku: 'A', is_zip: true, chain_length: 20, zip_qty: null })), 'Zip: 20 in, 1 pc')
  assert.equal(accessoriesText(skuRowOf({ id: 1, sku: 'A', is_zip: true, chain_length: 20, zip_qty: 2 })), 'Zip: 20 in, 2 pcs')
})

test('metres stored with a long tail are shown to the centimetre', () => {
  const row = skuRowOf({ id: 1, sku: 'A', consumption: 1.2953999999999999, is_ruffle: true, ruffle_meters: 0.35559999999999997, is_piping: true, piping_meters: 0.1200001 })
  assert.equal(row.values.consumption, 1.3)
  assert.equal(accessoriesText(row), 'Ruffle: 0.36 m; Piping: 0.12 m')
})

test('the SKU request asks Supabase for every detail the row needs', async () => {
  const stored: Record<string, unknown> = { id: 1, sku: 'A', consumption: 0.95, pack_type: 'Box', pack_material: '12x10', is_zip: true, zip_qty: 2, chain_length: 20,
    filler_fabric_required: true, 'firebase->>standardFillingQty': '1.75', is_ruffle: true, ruffle_fabric: 'Cambric', ruffle_meters: 0.4,
    is_piping: true, piping_fabric: 'Poplin', piping_meters: 0.12, cutting_required: true, 'firebase->>printMode': 'running' }
  /* answers with only the columns asked for, renamed as asked, the way Supabase does */
  const server: FetchLike = async (url) => {
    const asked = (new URL(url).searchParams.get('select') ?? '').split(',').map((part) => part.match(/^(?:(\w+):)?(.+)$/)!)
    return answer([Object.fromEntries(asked.map(([, alias, column]) => [alias ?? column, stored[column] ?? null]))])
  }
  const [row] = (await loadLiveRows('sku', config, server, 0))!.rows
  assert.equal(accessoriesText(row), 'Zip: 20 in, 2 pcs; Filler: 1.75 (unit not set); Ruffle: Cambric, 0.4 m; Piping: Poplin, 0.12 m')
  assert.deepEqual([row.values.consumption, row.values.box, row.values.boxSize, row.values.cuttingRequired, row.values.printingType], [0.95, 'Yes', '12x10', true, 'Running'])
})

test('printing type comes from the Printing box of the old ERP, never from "cutting required"; anything else is blank', () => {
  const printing = (record: object) => skuRowOf({ id: 1, sku: 'A', ...record }).values.printingType
  assert.equal(printing({ print_mode: 'cutpiece', cutting_required: false }), 'Cutting')
  assert.equal(printing({ print_mode: 'running', cutting_required: true }), 'Running')
  assert.deepEqual([printing({ print_mode: '', cutting_required: true }), printing({}), printing({ print_mode: 'other' })], ['', '', ''])
})

test('a fabric 2 typed before 24 Dec becomes the ruffle cloth, and never writes over another cloth', () => {
  const makeKept = (accessories: object[]) => ({ id: 'k', isActive: true, values: { sku: 'K', fabric2: 'Cambric' }, accessories }) as never
  const opened = (accessories: object[]) => openedCopy('sku', { rows: [makeKept(accessories)], loadedAt: '' }).list.rows[0]
  const ruffle = (type: string) => ({ id: 'r', kind: 'Ruffle', type, size: '', use: '0.4', unit: 'm' })
  assert.equal(accessoriesText(opened([])), 'Ruffle: Cambric')
  assert.equal(accessoriesText(opened([ruffle('')])), 'Ruffle: Cambric, 0.4 m')
  assert.deepEqual(opened([ruffle('')]).values, { sku: 'K' })
  assert.deepEqual([accessoriesText(opened([ruffle('Poplin')])), opened([ruffle('Poplin')]).values.fabric2], ['Ruffle: Poplin, 0.4 m', 'Cambric'])
})

test('an older copy still asks for a reload after an edit is kept; a reloaded one does not', () => {
  const rows = [{ id: 'a', isActive: true, values: { sku: 'A' }, accessories: [] }]
  const reopened = (isOlderCopy: boolean) => openedCopy('sku', copyToKeep({ rows, before: {} }, { loadedAt: '', isOlderCopy })).status.isOlderCopy
  assert.deepEqual([reopened(true), reopened(false)], [true, false])
})

test('a copy kept before accessory details keeps every yes as a line and asks for a reload; edited lines are left alone', () => {
  const old = { id: 'o', isActive: true, values: { sku: 'O', zip: true, needsFiller: true, ruffle: false, ruffleColour: 'Sage' } }
  const plainRuffle = { id: 'r', isActive: true, values: { sku: 'R', ruffle: true } }
  assert.equal(accessoriesText(openedCopy('sku', { rows: [plainRuffle], loadedAt: '' }).list.rows[0]), 'Ruffle: details missing')
  const edited = { id: 'e', isActive: true, values: { sku: 'E' }, accessories: [] }
  const opened = openedCopy('sku', { rows: [old, edited], loadedAt: '' })
  assert.equal(opened.status.isOlderCopy, true)
  assert.equal(accessoriesText(opened.list.rows[0]), 'Zip: details missing; Filler: details missing; Ruffle: Sage')
  assert.deepEqual(opened.list.rows[0].values, { sku: 'O' })
  assert.deepEqual(opened.list.rows[1], edited)
  assert.equal(openedCopy('sku', { rows: [edited], loadedAt: '', shape: COPY_SHAPE }).status.isOlderCopy, false)
  assert.deepEqual(openedCopy('greige-rfd', { rows: [old], loadedAt: '' }), { list: { rows: [old], before: {} }, status: { loadedAt: '', isOlderCopy: false, isUntracked: true } })
})

test('only a web link becomes the main picture; anything else is left out', () => {
  const picture = (image_url: string) => skuRowOf({ id: 1, sku: 'A', image_url }).pictures
  assert.equal(picture('https://m.media-amazon.com/images/I/x.jpg')![0].src, 'https://m.media-amazon.com/images/I/x.jpg')
  assert.deepEqual(picture('javascript:alert(1)'), [])
  assert.deepEqual(picture('data:image/png;base64,AAAA'), [])
})

test('a recipe record reads as its product, cloth, cutting, packing and accessories', () => {
  const row = recipeRowOf({ id: 3, article_type: 'Quilt', subtype: 'King Quilt', size: '96x106', fabric: 'Cambric', consumption: 1.2953999, pack_of: '1',
    cutting_required: false, is_zip: true, zip_qty: 2, chain_length: 30, is_ruffle: true, ruffle_fabric: 'Cambric', ruffle_meters: 0.4, pack_type: 'Polythene', pack_material: '10x8', active: false })
  assert.deepEqual(row.values, { articleType: 'Quilt', subtype: 'King Quilt', size: '96x106', fabric: 'Cambric', consumption: 1.3, cuttingRequired: 'No', packOf: '1', polybagType: 'Polybag', polybagSize: '10x8', box: '', boxSize: '' })
  assert.equal(accessoriesText(row), 'Zip: 30 in, 2 pcs; Ruffle: Cambric, 0.4 m')
  assert.equal(row.isActive, false)
  const untold = recipeRowOf({ id: 4, is_zip: false })
  assert.deepEqual([untold.values.cuttingRequired, untold.accessories], ['', []])
})

test('an RFD fabric shows the greige it is made from; a greige fabric shows only itself', () => {
  const fabrics = [
    { id: 1, kind: 'greige', name: 'Greige 60', width_in: 60, active: true },
    { id: 2, kind: 'rfd', name: 'Sheeting 60', width_in: 58, rfd_of_greige_id: 1, active: true },
    { id: 3, kind: 'printed', name: 'Floral', width_in: 58, rfd_of_greige_id: 2, active: true },
  ]
  const rows = greigeRfdRowsOf(fabrics)
  assert.equal(rows.length, 2)
  assert.deepEqual([rows[1].values.rfd, rows[1].values.greige, rows[1].values.rfdWidth], ['Sheeting 60', 'Greige 60', 58])
  assert.deepEqual([rows[0].values.rfd, rows[0].values.greige, rows[0].values.greigeWidth], ['', 'Greige 60', 60])
})

test('a master with no readable table gives nothing, so it stays an empty design page', async () => {
  assert.equal(await loadLiveRows('no-such-list', config, async () => answer([{ id: 1 }]), 0), undefined)
})

test('a picture that points into an open page is not kept, but links and small copies are; the rows handed in are not changed', () => {
  const rows = [{ id: 'a', isActive: true, values: {}, pictures: [
    { id: 'f', src: 'blob:x', from: 'file' as const }, { id: 'l', src: 'https://example.test/a.jpg', from: 'link' as const },
    { id: 'd', src: 'data:image/jpeg;base64,AAAA', from: 'file' as const }] }]
  const kept = rowsForSaving(rows)
  assert.deepEqual(kept[0].pictures!.map((p) => p.id), ['l', 'd'])
  assert.equal(rows[0].pictures.length, 3)
})

test('a copy from before changes were told apart stays so when kept again, until a reload', () => {
  const reopened = (saved: object) => openedCopy('vendors', { rows: [], loadedAt: '', ...saved }).status.isUntracked
  assert.deepEqual([reopened({}), reopened(copyToKeep({ rows: [], before: {} }, { loadedAt: '', isUntracked: true })), reopened(copyToKeep({ rows: [], before: {} }, { loadedAt: '' }))], [true, true, false])
})

test('a recipe that needs filler says how much, however its yes is written', () => {
  const says = (filler: string) => accessoriesText(recipeRowOf({ id: 5, filler, filling_qty: 0.6 }))
  assert.deepEqual(['yes', 'Yes ', 'no'].map(says), ['Filler: 0.6 (unit not set)', 'Filler: 0.6 (unit not set)', ''])
})

test('a reload takes the kept copy’s place only if nothing was saved while it was reading', () => {
  const [stored, fresh] = ['one', 'fresh'].map((stamp) => ({ rows: [], loadedAt: '', stamp }))
  assert.equal(replacedUnlessChanged(stored, fresh, 'one'), fresh)
  assert.equal(replacedUnlessChanged(stored, fresh, 'older'), stored)
  assert.equal(replacedUnlessChanged(undefined, fresh, undefined), fresh)
})

test('an answer without a single row is a failed read, so it never empties a list that has rows', async () => {
  for (const id of ['sku', 'recipe', 'greige-rfd']) await assert.rejects(loadLiveRows(id, config, async () => answer([]), 0), /sent no rows for this list, so nothing was replaced/)
  await assert.rejects(loadLiveRows('greige-rfd', config, async () => answer([{ id: 1, kind: 'printed', name: 'Floral' }]), 0), /sent no rows/)
})

test('a fabric width or GSM of 0 in the old master is blank, so it shows as missing', () => {
  const [rfd, greige] = greigeRfdRowsOf([{ id: 1, kind: 'rfd', name: 'A', width_in: 0, gsm: 0 }, { id: 2, kind: 'greige', name: 'B', width_in: 0, gsm: 120 }])
  assert.deepEqual([rfd.values.rfdWidth, rfd.values.gsm, greige.values.greigeWidth, greige.values.gsm], ['', '', '', 120])
})

test('a server that never answers is asked three times, then the list says so', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  let tries = 0
  const silent: FetchLike = () => { tries++; return new Promise(() => {}) }
  const reading = assert.rejects(fetchTable('skus', 'id', config, silent, 0), /Could not read skus.*no answer within 30 seconds/)
  for (let i = 0; i < 6; i++) {
    t.mock.timers.tick(30_000)
    await new Promise((resolve) => setImmediate(resolve))
  }
  await reading
  assert.equal(tries, 3)
})

test('a list whose rows stop coming halfway is given up too', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const stuck: FetchLike = async () => ({ ok: true, status: 200, json: () => new Promise(() => {}) })
  const reading = assert.rejects(fetchTable('skus', 'id', config, stuck, 0), /no answer within 30 seconds/)
  for (let i = 0; i < 6; i++) {
    await new Promise((resolve) => setImmediate(resolve))
    t.mock.timers.tick(30_000)
  }
  await reading
})
