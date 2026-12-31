/*
 * Our brand label on a SKU (Ravi, 28 Dec): Label says Yes or No, and Label brand says whose name is on it. The brand is still kept
 * under the first name of the box (label), so what was typed before is the Label brand now.
 *
 * Errors: nothing throws.
 */
import type { MasterRow } from '../masterShape.ts'

const BRAND = 'label'
export const LABEL_ANSWER = 'hasLabel'
export const BRAND_FILLS_LABEL = { [BRAND]: { key: LABEL_ANSWER, words: 'Yes' } }
/* On the sheet the answer may not be left blank beside a brand. */
export const LABEL_NEEDS: Record<string, string[]> = { [LABEL_ANSWER]: [BRAND] }

const wordsIn = (row: MasterRow | undefined, key: string): string => String(row?.values[key] ?? '')

/* The two boxes made to agree. A brand means there is a label. No, chosen now, takes the brand off; a brand typed now wins over an
 * older No. `before` is the row as it was, or undefined for one only being read. A row that already agrees is handed back as it is. */
export function withLabelAnswer(row: MasterRow, before?: MasterRow): MasterRow {
  const [brand, answer] = [wordsIn(row, BRAND), wordsIn(row, LABEL_ANSWER)]
  if (brand === '' || answer === 'Yes') return row
  const isBrandNew = before !== undefined && wordsIn(before, BRAND) !== brand
  const isNo = answer === 'No' && !isBrandNew
  return { ...row, values: { ...row.values, ...(isNo ? { [BRAND]: '' } : { [LABEL_ANSWER]: 'Yes' }) } }
}

/* A file downloaded before 28 Dec has the brand under "Label": it is read as the Label brand, not refused. */
export function withOldLabelCell(cells: Record<string, string>): Record<string, string> {
  const { [LABEL_ANSWER]: answer, ...rest } = cells
  const isAnswer = answer === undefined || ['yes', 'y', 'true', '1', 'no', 'n', 'false', '0'].includes(answer.toLowerCase())
  return isAnswer || rest[BRAND] !== undefined ? cells : { ...rest, [BRAND]: answer }
}
