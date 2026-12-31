/* The SKU pictures packed inside the shareable link (Ravi, 24 Dec). Links are made up. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { pictureFinder, PICTURES_IN_PACK } from '../../../frontend/modules/masters/sku/pictures/sharedPictures.ts'

const LINK = 'https://pictures.example.test/1.jpg'
const packOf = (length: number) => Array.from({ length }, (_, n) => `picture${n}`)

test('a picture comes from its own place in its own pack, and a pack is opened once', async () => {
  const asked: string[] = []
  const find = pictureFinder(async (path) => { asked.push(path); return path.endsWith('index.json') ? { [LINK]: 241 } : packOf(200) })
  assert.equal(await find(LINK, 'small'), 'data:image/webp;base64,picture41')
  assert.equal(await find(LINK, 'large'), 'data:image/webp;base64,picture1')
  await find(LINK, 'small')
  assert.deepEqual(asked, ['pictures/index.json', 'pictures/small-1.json', 'pictures/large-6.json'])
})

test('a picture that is not inside gives an empty frame', async () => {
  const find = pictureFinder(async () => ({}))
  assert.equal(await find(LINK, 'small'), '')
})

test('a pack that failed is tried again the next time', async () => {
  let isDown = true
  const find = pictureFinder(async (path) => {
    if (path.endsWith('index.json')) return { [LINK]: 0 }
    if (isDown) throw new Error('no internet')
    return packOf(1)
  })
  assert.equal(await find(LINK, 'small'), '')
  isDown = false
  assert.equal(await find(LINK, 'small'), 'data:image/webp;base64,picture0')
})

test('the page and the script that packs the pictures agree on the size of a pack', () => {
  const script = readFileSync(new URL('../../../hosting/scripts/shared_pictures.py', import.meta.url), 'utf8')
  for (const [size, inPack] of Object.entries(PICTURES_IN_PACK)) assert.match(script, new RegExp(`'${size}': \\(\\d+, \\d+, ${inPack}\\)`))
})
