/* What the add/edit card does with words still in a box: a picture link nobody added, and a date that cannot be read. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { cardProblemsOf, hasTypedOn, rowOfCard } from '../../../frontend/modules/masters/shared/card/formRules.ts'
import type { CardTyping } from '../../../frontend/modules/masters/shared/card/formRules.ts'
import { masterById } from '../../../frontend/modules/masters/masterList.ts'
import type { MasterRow } from '../../../frontend/modules/masters/shared/masterShape.ts'
import { MAX_PICTURES } from '../../../frontend/modules/masters/sku/pictures/pictures.ts'
import type { Picture } from '../../../frontend/modules/masters/sku/pictures/pictures.ts'
import { PAGE_LOCALE } from '../../../frontend/frame/pageLocale.ts'
/* the date box's own reader, so the test reads a date exactly as the page does */
import { getCalendarDateLexicon, parseCalendarDate } from '../../../node_modules/@astryxdesign/core/dist/utils/calendarDateParser.js'

const sku = masterById('sku')!
const LINK = 'https://example.test/a.jpg'
const makeSku = (pictures?: Picture[]): MasterRow =>
  ({ id: '1', isActive: true, values: { sku: 'A-1', articleType: 'Tablecloth', subtype: 'Round', size: '90 Round', colour: 'Pink' }, ...(pictures && { pictures }) })
const makeCard = (typed: Partial<CardTyping> = {}): CardTyping => ({ row: makeSku(), pictureLink: '', unreadDates: [], ...typed })
const makePictures = (count: number): Picture[] => Array.from({ length: count }, (_, i) => ({ id: String(i), src: `https://example.test/${i}.jpg`, from: 'link' }))
const problems = (card: CardTyping) => cardProblemsOf(sku, card, [])
const sourceOf = (file: string) => readFileSync(new URL(`../../../frontend/${file}`, import.meta.url), 'utf8')

test('a pasted link still in its box is added on Save, after the pictures already there', () => {
  const card = makeCard({ row: makeSku(makePictures(1)), pictureLink: ` ${LINK} ` })
  assert.deepEqual(problems(card), {})
  assert.deepEqual(rowOfCard(sku, card).pictures!.map((p) => p.src), ['https://example.test/0.jpg', LINK])
  assert.equal(card.row.pictures!.length, 1)
})

test('a waiting link that is wrong, or has no place left, stops the save and says so by the pictures', () => {
  assert.match(problems(makeCard({ pictureLink: 'www.example.test/a.jpg' })).pictures, /https/)
  assert.match(problems(makeCard({ row: makeSku(makePictures(MAX_PICTURES)), pictureLink: LINK })).pictures, /Remove a picture, or clear this link/)
})

test('a blank link box stops nothing and adds nothing', () => {
  assert.deepEqual(problems(makeCard({ pictureLink: '  ' })), {})
  assert.equal(rowOfCard(sku, makeCard({ pictureLink: '  ' })).pictures, undefined)
})

test('a date that cannot be read stops the save and says so on its box', () => {
  assert.deepEqual(Object.keys(problems(makeCard({ unreadDates: ['bucketSince'] }))), ['bucketSince'])
  assert.match(problems(makeCard({ unreadDates: ['bucketSince'] })).bucketSince, /cannot be read/)
})

test('closing asks first while a link or an unread date is still in its box, and not on an untouched card', () => {
  const opened = makeSku()
  const asks = [{}, { pictureLink: ' ' }, { pictureLink: 'x' }, { unreadDates: ['bucketSince'] }].map((typed) => hasTypedOn(makeCard(typed), opened))
  assert.deepEqual(asks, [false, false, true, true])
})

test('a date typed the Indian way is read day first: 05/12/2026 is 5 December', () => {
  const read = (typed: string) => parseCalendarDate(typed, getCalendarDateLexicon(PAGE_LOCALE, 'gregory'), { isoIsGregorian: false, isDateDisabled: () => false })
  const dates = ['05/12/2026', '24/12/2026'].map((typed) => { const found = read(typed); return found.kind === 'value' ? found.date : found.kind })
  assert.deepEqual(dates, [{ year: 2026, month: 12, day: 5 }, { year: 2026, month: 12, day: 24 }])
})

/* The screens cannot be drawn in these tests, so this only sees that they are joined to the rules above. */
test('the page passes its locale on, a date box tells its card, and a closed card gets new boxes', () => {
  assert.match(sourceOf('frame/App.tsx'), /<InternationalizationProvider locale=\{PAGE_LOCALE\}>/)
  assert.match(sourceOf('modules/masters/shared/card/FieldInput.tsx'), /onEntryErrorChange=\{\(unread\) => onUnreadChange/)
  assert.match(sourceOf('modules/masters/shared/card/MasterForm.tsx'), /<div key=\{closedCount\} className="erp-form-card">/)
  for (const file of ['modules/masters/shared/card/MasterForm.tsx', 'modules/masters/shared/list/TickedRows.tsx']) assert.match(sourceOf(file), /onUnreadChange=/, file)
})
