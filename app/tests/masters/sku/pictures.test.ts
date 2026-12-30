/* A SKU's pictures (Ravi, 21 Dec): up to 6, first is main, from a file or a web link. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  MAX_PICTURES, pictureFileProblem, pictureLinkProblem, picturesLeft,
  withMainPicture, withPictureRemoved, withPicturesAdded,
} from '../../../frontend/modules/masters/sku/pictures/pictures.ts'
import type { Picture } from '../../../frontend/modules/masters/sku/pictures/pictures.ts'

const makePicture = (id: string): Picture => ({ id, src: `https://example.test/${id}.jpg`, from: 'link' })
const ids = (pictures: Picture[]) => pictures.map((p) => p.id)

test('a web link is accepted', () => {
  assert.equal(pictureLinkProblem(' https://m.media-amazon.com/images/I/abc.jpg '), undefined)
})

test('an empty link, a link without https, or one that runs code is refused', () => {
  assert.match(pictureLinkProblem('  ')!, /Paste/)
  assert.match(pictureLinkProblem('www.example.test/a.jpg')!, /https/)
  assert.match(pictureLinkProblem('javascript:alert(1)')!, /https/)
  assert.match(pictureLinkProblem('data:image/png;base64,AAAA')!, /https/)
})

test('a phone photo up to 25 MB is accepted; a bigger one or a non-picture is refused', () => {
  assert.equal(pictureFileProblem({ name: 'a.jpg', type: 'image/jpeg', size: 25 * 1024 * 1024 }), undefined)
  assert.match(pictureFileProblem({ name: 'b.jpg', type: 'image/jpeg', size: 25 * 1024 * 1024 + 1 })!, /over 25 MB/)
  assert.match(pictureFileProblem({ name: 'c.pdf', type: 'application/pdf', size: 10 })!, /not a picture/)
})

test('only as many pictures are added as fit in the 6 places', () => {
  const five = ['1', '2', '3', '4', '5'].map(makePicture)
  const added = withPicturesAdded(five, [makePicture('6'), makePicture('7')])
  assert.equal(added.length, MAX_PICTURES)
  assert.deepEqual(ids(added).slice(-1), ['6'])
  assert.equal(picturesLeft(added), 0)
})

test('making a picture main moves it to the front and keeps the others in order', () => {
  const list = ['a', 'b', 'c'].map(makePicture)
  assert.deepEqual(ids(withMainPicture(list, 'c')), ['c', 'a', 'b'])
  assert.deepEqual(ids(withMainPicture(list, 'missing')), ['a', 'b', 'c'])
})

test('removing the main picture makes the next one main; the list handed in is not changed', () => {
  const list = ['a', 'b'].map(makePicture)
  assert.deepEqual(ids(withPictureRemoved(list, 'a')), ['b'])
  assert.deepEqual(ids(list), ['a', 'b'])
})
