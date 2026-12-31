/*
 * A SKU's zip, ruffle, piping, filler, packing and pictures as columns of an Excel file (Ravi, 30 Dec: the staff's existing files,
 * with the old template's, short template's and Export's headings, must import, and a download must read back without loss).
 * A blank cell changes nothing. "Accessory lines" holds every line in full, so a colour, a unit or a lace is not lost; the zip,
 * ruffle, piping and filler columns are put on top of it.
 *
 * Errors: nothing throws. A cell that cannot be used, or a figure the ERP needs, is told as a problem and its line is left out.
 */
import { figureProblems, isReadyMade } from '../../../../../database/masters/erpSave.ts'
import { recipeRuffleFinder } from '../../../../../database/masters/erpStore.ts'
import type { MasterRow, SheetColumn, SheetRules } from '../../shared/masterShape.ts'
import type { Accessory, AccessoryLine } from '../../shared/accessories/skuAccessories.ts'
import { accessoriesOf, newAccessory } from '../../shared/accessories/skuAccessories.ts'
import { POLYBAG_OF_UNKNOWN_TYPE } from '../../shared/accessories/packingBoxes.ts'
import { pictureFromLink, pictureLinkProblem } from '../pictures/pictures.ts'

/* the old files' headings for our boxes, by box */
export const OLD_HEADINGS: Record<string, string[]> = {
  articleType: ['Article', 'Article type', 'articletype'], subtype: ['Subtype', 'Article subtype'], colour: ['Color', 'Colour'],
  packOf: ['packof', 'pack'], fabric: ['Fabric'], consumption: ['Consumption'], cuttingRequired: ['cutting', 'cut required'],
  maker: ['Manufacturer', 'Manufacturer name', 'maker'], asin: ['child asin'], parentAsin: ['parentasin', 'parent'],
  listingStatus: ['india status', 'status'], valuationPrice: ['inventory valuation price'],
  printingType: ['Printing', 'Printing: running / cut piece'], embThreadNo: ['embroidery thread', 'thread number'],
}

/* ==== THE FOUR ACCESSORIES THE OLD FILES HAD COLUMNS FOR ==== */

type Part = { key: string; label: string; alsoHeaded: string[]; part: 'type' | 'size' | 'use' }
type OldAccessory = { kind: string; unit: string; there: { key: string; label: string; alsoHeaded: string[] }; parts: Part[] }

const part = (key: string, lineKind: Part['part'], label: string, ...alsoHeaded: string[]): Part => ({ key, part: lineKind, label, alsoHeaded })

const OLD_ACCESSORIES: OldAccessory[] = [
  { kind: 'Zip', unit: 'pcs', there: { key: 'xZip', label: 'Zip', alsoHeaded: [] },
    parts: [part('xZipQty', 'use', 'Zips per piece', 'zip qty', 'zipqty'), part('xZipSize', 'size', 'Zip size', 'chain length', 'chainlength')] },
  { kind: 'Ruffle', unit: 'm', there: { key: 'xRuffle', label: 'Ruffle', alsoHeaded: [] },
    parts: [part('xRuffleM', 'use', 'Ruffle metres', 'ruffle meters', 'ruffle m'), part('xRuffleFabric', 'type', 'Ruffle fabric')] },
  { kind: 'Piping', unit: 'm', there: { key: 'xPiping', label: 'Piping dori', alsoHeaded: ['piping'] },
    parts: [part('xPipingM', 'use', 'Piping dori metres', 'piping metres', 'piping dori per piece (m)')] },
  { kind: 'Filler', unit: '', there: { key: 'xFiller', label: 'Filler fabric', alsoHeaded: ['filler'] },
    parts: [part('xFillQty', 'use', 'Filling qty', 'standard filling qty')] },
]

const PIPING_FABRIC = 'xPipingFabric'
const PACK_TYPE = 'xPackType'
const PACK_MATERIAL = 'xPackMaterial'
const IMAGE = 'xImage'
const MORE_PICTURES = 'xMorePictures'
const LINES = 'xLines'
const SAID_NO = 'xSaidNo'

const YES = ['yes', 'y', 'true', '1']
const NO = ['no', 'n', 'false', '0']

const lineOf = (row: MasterRow, kind: string): Accessory | undefined => accessoriesOf(row).find((line) => line.kind === kind)
/* "16 in" and "16" are one zip size */
const figureOf = (words: string): string => words.trim().replace(/\s*(in|inch|inches|")$/i, '')
const isSameFigure = (a: string, b: string): boolean => a.trim() !== '' && b.trim() !== '' && Number(figureOf(a)) === Number(figureOf(b))

function columnsOfAccessory({ kind, there, parts }: OldAccessory): SheetColumn[] {
  return [
    { ...there, value: (row) => (lineOf(row, kind) ? 'Yes' : 'No') },
    ...parts.map(({ key, label, alsoHeaded, part: of }) => ({ key, label, alsoHeaded, value: (row: MasterRow) => {
      const words = lineOf(row, kind)?.[of] ?? ''
      return of === 'size' ? figureOf(words) : words
    } })),
  ]
}

/* The cells of one accessory put on the lines. The first line of the kind is the one the columns speak of. */
function withAccessory(lines: Accessory[], { kind, unit, there, parts }: OldAccessory, cells: Record<string, string>, problems: string[]): Accessory[] {
  const answer = (cells[there.key] ?? '').toLowerCase()
  if (answer !== '' && ![...YES, ...NO].includes(answer)) problems.push(`${there.label} must be Yes or No, not “${cells[there.key]}”.`)
  if (NO.includes(answer)) return lines.filter((line) => line.kind !== kind)
  const now = lines.find((line) => line.kind === kind)
  /* a figure beside a blank Zip or Ruffle says nothing, as on the old import */
  if (!now && !YES.includes(answer)) return lines
  const line: Accessory = { ...(now ?? newAccessory(`sheet-${kind}`, { kind, unit, use: kind === 'Zip' ? '1' : '' })) }
  for (const { key, part: of } of parts) {
    const said = cells[key]
    if (said === undefined || (of !== 'type' && isSameFigure(line[of], said))) continue
    line[of] = of === 'size' && /^[\d.]+$/.test(said) ? `${said} in` : said
  }
  return now ? lines.map((other) => (other === now ? line : other)) : [...lines, line]
}

/* ==== EVERY LINE IN FULL ==== */

const LINE_PARTS = ['kind', 'type', 'colour', 'size', 'use', 'unit'] as const
const escaped = (words: string): string => words.replace(/[\\|;]/g, '\\$&')
export const linesInWords = (lines: AccessoryLine[]): string => lines.map((line) => LINE_PARTS.map((key) => escaped(line[key])).join('|')).join(';')

export function linesFromWords(words: string): Accessory[] {
  const lines: string[][] = [['']]
  for (let i = 0; i < words.length; i++) {
    const letter = words[i]
    const line = lines[lines.length - 1]
    if (letter === '\\' && i + 1 < words.length) line[line.length - 1] += words[++i]
    else if (letter === '|') line.push('')
    else if (letter === ';') lines.push([''])
    else line[line.length - 1] += letter
  }
  return lines.filter((line) => line.some((word) => word.trim() !== ''))
    .map((line, i) => newAccessory(`sheet-${i}`, Object.fromEntries(LINE_PARTS.map((key, at) => [key, (line[at] ?? '').trim()]))))
}

/* ==== PACKING, AS THE OLD FILES SAY IT ==== */

function withPacking(values: MasterRow['values'], cells: Record<string, string>, problems: string[]): MasterRow['values'] {
  const type = (cells[PACK_TYPE] ?? '').toLowerCase(), material = cells[PACK_MATERIAL]
  const isBox = /^(box|carton)/.test(type), isPolybag = /^(poly|bag)/.test(type)
  if (type !== '' && !isBox && !isPolybag) problems.push(`Packing type “${cells[PACK_TYPE]}” — write Polythene or Box.`)
  if (type === '' && material === undefined) return values
  if (isBox || (type === '' && values.box === 'Yes')) return { ...values, box: 'Yes', ...(material !== undefined && { boxSize: material }) }
  return {
    ...values, ...(values.box === 'Yes' && { box: 'No' }), ...(material !== undefined && { polybagSize: material }),
    polybagType: values.polybagType || POLYBAG_OF_UNKNOWN_TYPE,
  }
}

/* ==== PICTURES: THE ERP KEEPS WEB LINKS ==== */

const linksOf = (row: MasterRow): string[] => (row.pictures ?? []).filter((picture) => picture.from === 'link').map((picture) => picture.src)

function withPictures(row: MasterRow, cells: Record<string, string>, problems: string[]): MasterRow {
  if (cells[IMAGE] === undefined && cells[MORE_PICTURES] === undefined) return row
  const [main = '', ...more] = linksOf(row)
  const links = [cells[IMAGE] ?? main, ...(cells[MORE_PICTURES]?.split(/\s+/) ?? more)].filter(Boolean)
  const bad = links.find((link) => pictureLinkProblem(link) !== undefined)
  if (bad) problems.push(`Image “${bad}” is not a web link.`)
  if (bad || links.join(' ') === linksOf(row).join(' ')) return row
  return { ...row, pictures: links.map((link) => pictureFromLink(link)) }
}

/* ==== THE FILE'S COLUMNS ==== */

/* accessories somebody answered No for, such as hookThere */
const saidNo = (row: MasterRow): string => Object.keys(row.values).filter((key) => /(There|-there)$/.test(key) && row.values[key] === 'No').join(' ')

const COLUMNS: SheetColumn[] = [
  ...OLD_ACCESSORIES.flatMap(columnsOfAccessory),
  { key: PIPING_FABRIC, label: 'Piping fabric', value: (row) => lineOf(row, 'Piping')?.type ?? String(row.values.pipingFabric ?? '') },
  { key: PACK_TYPE, label: 'Packing type', alsoHeaded: ['packing', 'pack type'] },
  { key: PACK_MATERIAL, label: 'Packing material', alsoHeaded: ['polythene / box used', 'polythene', 'packing item'] },
  { key: IMAGE, label: 'Image', alsoHeaded: ['image url', 'picture'], value: (row) => linksOf(row)[0] ?? '' },
  { key: MORE_PICTURES, label: 'More pictures', value: (row) => linksOf(row).slice(1).join(' ') },
  { key: LINES, label: 'Accessory lines', value: (row) => linesInWords(accessoriesOf(row)) },
  { key: SAID_NO, label: 'Accessories answered No', value: saidNo },
]

export function skuSheet(recipes: MasterRow[]): SheetRules {
  const recipeHasRuffle = recipeRuffleFinder(recipes)
  return {
    columns: COLUMNS,
    fill: (row, cells, before) => {
      const problems: string[] = []
      /* the same lines written again are no change, so the row keeps its own */
      const isNewList = cells[LINES] !== undefined && cells[LINES] !== linesInWords(accessoriesOf(row))
      let lines = isNewList ? linesFromWords(cells[LINES]) : accessoriesOf(row)
      for (const accessory of OLD_ACCESSORIES) lines = withAccessory(lines, accessory, cells, problems)
      const cloth = cells[PIPING_FABRIC]
      const piping = lines.find((line) => line.kind === 'Piping')
      if (cloth !== undefined && piping) lines = lines.map((line) => (line === piping ? { ...line, type: cloth } : line))
      const noAnswers = Object.fromEntries((cells[SAID_NO] ?? '').split(/\s+/).filter((key) => /(There|-there)$/.test(key)).map((key) => [key, 'No']))
      const values = withPacking({ ...row.values, ...noAnswers, ...(cloth !== undefined && !piping && { pipingFabric: cloth }) }, cells, problems)
      const filled = withPictures({ ...row, values, accessories: lines }, cells, problems)
      const facts = { needsNone: isReadyMade(String(values.maker ?? '').trim()), recipeHasRuffle: recipeHasRuffle(filled) }
      return { row: filled, problems: [...problems, ...figureProblems(before, filled, facts).map((what) => `${what}.`)] }
    },
  }
}
