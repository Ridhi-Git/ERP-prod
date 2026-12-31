/*
 * A SKU's ruffle, piping and accessories as columns of Bulk edit, in the
 * words of the SKU master's own columns (Ravi, 24 Dec: the sheet did not follow the master).
 * Every accessory of the Accessories page has its own columns under its own name: a Yes or No, then size, quantity and
 * unit (Ravi, 28 Dec: Yes or No instead of the type). One put on that page gets them, and those of a deleted one are
 * gone (Ravi, 26 Dec). A type typed before stays on the SKU's line, though no column shows it.
 * Each kind has one line in its columns. What they cannot show (a second line of a kind,
 * a zip's colour) stays on the Other accessories sheet, so each line is in one place only.
 *
 * Errors: nothing throws. A line no column was changed for is handed back as it was.
 */
import type { Master, MasterRow } from '../masterShape.ts'
import { ACCESSORY_ROWS } from '../../../../../database/masters/ownLists.ts'
import type { Accessory, AccessoryLine } from './skuAccessories.ts'
import { ACCESSORY_UNITS, accessoriesOf, accessoryText, newAccessory } from './skuAccessories.ts'
import { sameSpelling } from '../../recipe/recipes.ts'
import type { BulkColumn } from '../../sku/bulk-edit/bulkSheet.ts'

type Part = 'type' | 'colour' | 'size' | 'use' | 'unit'
type PartKeys = Partial<Record<Part, string>>
/* `parts` gives the key of each part's column. `unit` is what the kind is counted in, or undefined where a column asks for it. `isThereKey` is
 * the Yes column of the kind. `asksYesOrNo`: an accessory of the page, whose No is kept and whose type has no column. `columns` are its
 * columns on the sheet. */
export type LineColumns = { kind: string; unit?: string; isThereKey?: string; asksYesOrNo?: boolean; parts: PartKeys; columns: BulkColumn[] }
const PARTS: Part[] = ['type', 'colour', 'size', 'use', 'unit']

const words = (key: string, label: string): BulkColumn => ({ key, label, kind: 'text' })
const figure = (key: string, label: string): BulkColumn => ({ key, label, kind: 'number' })

/* ==== THE RUFFLE AND THE PIPING ==== */

const RUFFLE_BOXES = ['fabric2', 'fabric2Colour', 'fabric2Use']
const ofRuffle = (column: BulkColumn): BulkColumn => ({ ...column, fills: { key: 'ruffle', words: 'Yes' } })

/* The table shows no Yes column for the ruffle (Ravi, 26 Dec); the sheet keeps it, before Fabric 2. */
const FABRIC_COLUMNS: Record<string, BulkColumn[]> = {
  fabric2: [{ key: 'ruffle', label: 'Ruffle', kind: 'yesno', neededWith: RUFFLE_BOXES }, ofRuffle(words('fabric2', 'Fabric 2'))],
  fabric2Colour: [ofRuffle(words('fabric2Colour', 'Fabric 2 colour'))],
  fabric2Use: [ofRuffle(figure('fabric2Use', 'Fabric 2 consumption (m per piece)'))],
  fabric3: [words('fabric3', 'Fabric 3')],
  fabric3Colour: [words('fabric3Colour', 'Fabric 3 colour')],
  fabric3Use: [figure('fabric3Use', 'Fabric 3 consumption (m per piece)')],
}
const fabricLine = (kind: string, fabric: string, isThereKey?: string): LineColumns => {
  const parts = { type: fabric, colour: `${fabric}Colour`, use: `${fabric}Use` }
  return { kind, unit: 'm', isThereKey, parts, columns: Object.values(parts).flatMap((key) => FABRIC_COLUMNS[key]) }
}
const FABRIC_LINES = [fabricLine('Ruffle', 'fabric2', 'ruffle'), fabricLine('Piping', 'fabric3')]
export const isOfFabricLine = (columnKey: string): boolean => FABRIC_LINES.some(({ columns }) => columns.some(({ key }) => key === columnKey))

/* ==== THE ACCESSORIES OF THE PAGE ==== */

/* The accessories the site began with, and which columns Ravi agreed for each (26 Dec); a new one has all three. */
const AGREED_PARTS: Record<string, { unit?: string; isThereKey: string; parts: PartKeys }> = {
  [ACCESSORY_ROWS.zip]: { unit: 'pcs', isThereKey: 'zipThere', parts: { size: 'zipLength', use: 'zipCount' } },
  [ACCESSORY_ROWS.hook]: { unit: 'pcs', isThereKey: 'hookThere', parts: { use: 'hookCount' } },
  [ACCESSORY_ROWS.filler]: { isThereKey: 'fillerThere', parts: { use: 'fillerUse', unit: 'fillerUnit' } },
  [ACCESSORY_ROWS.lace]: { isThereKey: 'laceThere', parts: { use: 'laceUse', unit: 'laceUnit' } },
  [ACCESSORY_ROWS.button]: { unit: 'pcs', isThereKey: 'buttonThere', parts: { size: 'buttonSize', use: 'buttonCount' } },
}
const YES_OR_NO = ['Yes', 'No']

/* `startingRow`: the site's own row for this kind, when another row of the page now stands for it */
type PageLine = { row: MasterRow; kind: string; hasSizes: boolean; startingRow?: string }
/* `takenHeadings`: those of the master's boxes, in small letters. The sheet finds a column by its heading, so no two may read the same. */
export function lineColumnsFor({ row, kind, hasSizes, startingRow = row.id }: PageLine, takenHeadings: Set<string>): LineColumns {
  const keyOf = (part: Part) => `${row.id}-${part}`
  const agreed = AGREED_PARTS[startingRow] ?? { isThereKey: `${row.id}-there`, parts: { size: keyOf('size'), use: keyOf('use'), unit: keyOf('unit') } }
  const parts: PartKeys = hasSizes ? { size: keyOf('size'), ...agreed.parts } : agreed.parts
  const name = String(row.values.name ?? '').trim().replace(/\s+/g, ' ') || kind
  const freeHeading = (words: string) => (takenHeadings.has(words.toLowerCase()) ? `${words} (accessory)` : words)
  const { size, use, unit } = parts, { isThereKey } = agreed
  const details = [size, use].filter((key) => key !== undefined)
  const fills = { key: isThereKey, words: 'Yes' }
  const columns: BulkColumn[] = [
    { key: isThereKey, label: freeHeading(name), kind: 'choice', choices: YES_OR_NO, neededWith: details },
    ...(size ? [{ ...words(size, freeHeading(`${name} size`)), fills }] : []),
    ...(use ? [{ ...figure(use, freeHeading(`${name} quantity`)), fills }] : []),
    ...(unit ? [{ key: unit, label: freeHeading(`${name} unit`), kind: 'choice' as const, choices: ACCESSORY_UNITS, needsOneOf: [isThereKey, ...details] }] : []),
  ]
  return { kind, unit: agreed.unit, isThereKey, asksYesOrNo: true, parts, columns }
}

/* Every kind of line that has columns on this master's sheet. */
export const linesWithColumns = (master: Pick<Master, 'accessoryPicks'>): LineColumns[] => [...FABRIC_LINES, ...(master.accessoryPicks?.lines ?? [])]

/* The sheet's columns that stand where the table has the column of this name, or undefined where the sheet has the same one.
 * The filler stands among the other accessories there. */
export function columnsInPlaceOf(master: Pick<Master, 'accessoryPicks'>, tableKey: string): BulkColumn[] | undefined {
  if (tableKey === 'accessories') return (master.accessoryPicks?.lines ?? []).flatMap(({ columns }) => columns)
  return tableKey === 'filler' ? [] : FABRIC_COLUMNS[tableKey]
}
export const isAccessoryColumn = (key: string, lines: LineColumns[]): boolean => lines.some(({ columns }) => columns.some((column) => column.key === key))

/* Which accessory a column is about, and whether it holds its type or its size, for the words it offers. */
export function lineOfColumn(columnKey: string, lines: LineColumns[]): { kind: string; part: 'types' | 'sizes' } | undefined {
  const about = lines.find(({ parts }) => parts.type === columnKey || parts.size === columnKey)
  return about && { kind: about.kind, part: about.parts.type === columnKey ? 'types' : 'sizes' }
}

/* ==== A ROW'S LINES AS CELLS ==== */

export function accessoryCellsOf(row: MasterRow, lines: LineColumns[]): Record<string, string> {
  return Object.assign({}, ...lines.map((columns) => cellsOfRow(columns, row)))
}

/* A line the columns cannot show, such as a coloured zip, still says Yes; a No is kept in the row, as there is no line to say it. */
function cellsOfRow(columns: LineColumns, row: MasterRow): Record<string, string> {
  const cells = cellsOfLine(columns, lineInColumns(columns, row))
  const { isThereKey, asksYesOrNo } = columns
  if (!asksYesOrNo || !isThereKey) return cells
  const said = row.values[isThereKey] === 'No' ? 'No' : ''
  return { ...cells, [isThereKey]: accessoriesOf(row).some((line) => isOfKind(columns, line)) ? 'Yes' : said }
}

/* No chosen now, and nothing typed with it that says there is one: a size or number typed at the same time is believed over the No. */
const isSaidNo = ({ isThereKey, asksYesOrNo, parts }: LineColumns, changed: Record<string, string>): boolean =>
  Boolean(asksYesOrNo && isThereKey && changed[isThereKey] === 'No') && !Object.entries(parts).some(([part, key]) => part !== 'unit' && changed[key])

/* The row's kept No answers after these cells: one is kept while the SKU has no line of the kind, and dropped when it has. */
export function valuesAfterAnswers(row: MasterRow, changed: Record<string, string>, { lines, after }: { lines: LineColumns[]; after: AccessoryLine[] }): MasterRow['values'] {
  const values = { ...row.values }
  for (const columns of lines) {
    const { isThereKey, asksYesOrNo, parts } = columns
    if (!asksYesOrNo || !isThereKey || ![isThereKey, ...Object.values(parts)].some((key) => key in changed)) continue
    if (after.some((line) => isOfKind(columns, line))) delete values[isThereKey]
    else if (changed[isThereKey] === 'No') values[isThereKey] = 'No'
    else if (isThereKey in changed) delete values[isThereKey]
  }
  return values
}

/* The lines no column shows: they go on the Other accessories sheet. */
export function linesOffColumns(row: MasterRow, lines: LineColumns[]): Accessory[] {
  const shown = new Set(lines.map((columns) => lineInColumns(columns, row)))
  return accessoriesOf(row).filter((line) => !shown.has(line))
}

/* The columns whose accessory a SKU has on the Other accessories sheet: blank here, yet the SKU is not without a zip. */
export function columnsWithLineElsewhere(elsewhere: AccessoryLine[], lines: LineColumns[]): Set<string> {
  return new Set(lines.filter((columns) => elsewhere.some((line) => isOfKind(columns, line) && !isWaiting(columns, line))).flatMap(({ parts }) => Object.values(parts)))
}

const isOfKind = ({ kind }: LineColumns, line: AccessoryLine): boolean => sameSpelling(line.kind) === sameSpelling(kind)
const lineInColumns = (columns: LineColumns, row: MasterRow) => accessoriesOf(row).find((line) => isOfKind(columns, line) && canShow(columns, line))

/* Nothing the line says may be lost: each part has its column (an accessory's type stays on the line without one), the unit is the kind's
 * own, and a line that says nothing needs a Yes column. */
function canShow({ unit, isThereKey, asksYesOrNo, parts }: LineColumns, line: AccessoryLine): boolean {
  const isFilled = (part: Part) => line[part].trim() !== ''
  const isUnitTold = unit === undefined || line.unit === unit || (line.unit === '' && !isFilled('use'))
  const isSeen = isThereKey !== undefined || PARTS.some((part) => part !== 'unit' && isFilled(part))
  return isUnitTold && isSeen && PARTS.every((part) => part === 'unit' || (part === 'type' && asksYesOrNo) || part in parts || !isFilled(part))
}

function cellsOfLine({ isThereKey, parts }: LineColumns, line: Accessory | undefined): Record<string, string> {
  const cells = Object.fromEntries(Object.entries(parts).map(([part, key]) => [key, line?.[part as Part] ?? '']))
  return isThereKey ? { ...cells, [isThereKey]: line ? 'Yes' : '' } : cells
}

/* ==== THE CHANGED CELLS BACK AS LINES ==== */

/* The row's lines with these cells changed, and `sheetLines`, when that sheet was changed, in place of the lines no column shows. */
export function linesAfter(row: MasterRow, changed: Record<string, string>, { lines, sheetLines }: { lines: LineColumns[]; sheetLines?: AccessoryLine[] }): Accessory[] {
  const inColumns = lines.map((columns) => ({ line: lineInColumns(columns, row), after: lineAfter(columns, row, changed) }))
  const afterOf = new Map(inColumns.map(({ line, after }) => [line, after]))
  const offColumns: AccessoryLine[] = sheetLines ?? linesOffColumns(row, lines)
  /* a zip or filler kept without details is the one the columns now describe, not a second one beside it */
  const filled = new Map(lines.flatMap((columns, i): [AccessoryLine, AccessoryLine][] => {
    const { line, after } = inColumns[i], waiting = !line && after ? offColumns.find((off) => isWaiting(columns, off)) : undefined
    return waiting && after ? [[waiting, withDetails(waiting, after)]] : []
  }))
  const kept = accessoriesOf(row).flatMap((line): AccessoryLine[] => {
    if (!afterOf.has(line)) return sheetLines ? [] : [filled.get(line) ?? line]
    const after = afterOf.get(line)
    return after ? [after] : []
  })
  const refused = lines.filter((columns) => isSaidNo(columns, changed))
  const added = inColumns.flatMap(({ line, after }) => (!line && after && ![...filled.keys()].some((off) => sameSpelling(off.kind) === sameSpelling(after.kind)) ? [after] : []))
  const isRefused = (line: AccessoryLine) => refused.some((columns) => isOfKind(columns, line))
  /* a line typed on the Other accessories sheet in this same save is news, not the accessory the No is about */
  const wereThere = new Set(linesOffColumns(row, lines).map(accessoryText))
  const fromSheet = (sheetLines ?? []).map((line) => filled.get(line) ?? line).filter((line) => !(isRefused(line) && wereThere.has(accessoryText(line))))
  const all = [...[...kept, ...added].filter((line) => !isRefused(line)), ...fromSheet]
  return all.map((line, i) => newAccessory(`bulk-${i}`, { ...line, id: `bulk-${i}` } as Accessory))
}

/* A line of the kind whose own columns are all blank; it may still have a colour the columns do not show. */
const isWaiting = (columns: LineColumns, line: AccessoryLine): boolean =>
  isOfKind(columns, line) && PARTS.every((part) => part === 'unit' || !(part in columns.parts) || line[part].trim() === '')
const withDetails = (line: AccessoryLine, after: AccessoryLine): AccessoryLine =>
  ({ ...line, ...Object.fromEntries(PARTS.filter((part) => after[part] !== '').map((part) => [part, after[part]])) })

function lineAfter(columns: LineColumns, row: MasterRow, changed: Record<string, string>): AccessoryLine | undefined {
  const { kind, unit, isThereKey, asksYesOrNo, parts } = columns
  const line = lineInColumns(columns, row)
  const keys = [...Object.values(parts), ...(isThereKey ? [isThereKey] : [])]
  if (!keys.some((key) => key in changed)) return line
  if (isSaidNo(columns, changed)) return undefined
  const cells = { ...cellsOfRow(columns, row), ...changed }
  const said = Object.fromEntries(Object.entries(parts).map(([part, key]) => [part, cells[key]])) as Partial<Record<Part, string>>
  const isThere = (isThereKey !== undefined && cells[isThereKey] === 'Yes') || PARTS.some((part) => part !== 'unit' && Boolean(said[part]))
  const unshownType = asksYesOrNo && line ? { type: line.type } : {}
  return isThere ? { ...newAccessory('', { kind, ...unshownType, ...said }), unit: unit ?? said.unit ?? '' } : undefined
}
