/*
 * The drop-downs filled from the Accessories page (Ravi, 26 Dec: the types and sizes we use, and "Others" for a word that is not there).
 * The SKU master, the BOM page and Bulk edit take them from here, so a type added on that page is in all three.
 *
 * Errors: nothing throws. On the card, the box of an accessory whose types or sizes are blank or deleted has no drop-down and is typed in as
 * before. On Bulk edit a blank list still offers "Others", and a deleted accessory has no columns.
 */
import type { Master, MasterField, MasterRow } from '../masterShape.ts'
import { boxLabelOf, offSheet } from '../masterShape.ts'
import { ACCESSORY_ROWS } from '../../../../../database/masters/ownLists.ts'
import { sameSpelling } from '../../recipe/recipes.ts'
import { lineColumnsFor } from './accessoryColumns.ts'
import type { LineColumns } from './accessoryColumns.ts'
import { isWordMissing } from './othersWord.ts'
import { TAG_KEYS } from './packingBoxes.ts'
import { LABEL_ANSWER } from './labelBoxes.ts'

/* ==== WORDS OF THE PAGE ==== */

export type AccessoryWords = { types: string[]; sizes: string[] }
/* `kinds`: the accessories a line may be; `wordsOf`: the types and sizes of each kind; `lines`: those with columns of their own on Bulk edit */
export type AccessoryPicks = { kinds: string[]; wordsOf: Record<string, AccessoryWords>; lines: LineColumns[] }

/* "LD bag, PP" as its words, each once. "Others" is no word: every drop-down ends in it anyway. */
export function wordsInList(typed: unknown): string[] {
  const words = String(typed ?? '').split(/[,;\n]/).map((word) => word.trim().replace(/\s+/g, ' ')).filter((word) => word !== '' && !isWordMissing(word))
  return words.filter((word, i) => words.findIndex((other) => sameSpelling(other) === sameSpelling(word)) === i)
}

const NO_WORDS: AccessoryWords = { types: [], sizes: [] }
const wordsOfRow = (row: MasterRow | undefined): AccessoryWords =>
  (row ? { types: wordsInList(row.values.types), sizes: wordsInList(row.values.sizes) } : NO_WORDS)

/* Which row of the page fills which box. */
const BOXES: Record<string, { row: string; part: keyof AccessoryWords }> = {
  polybagType: { row: ACCESSORY_ROWS.polybag, part: 'types' },
  polybagSize: { row: ACCESSORY_ROWS.polybag, part: 'sizes' },
  boxSize: { row: ACCESSORY_ROWS.box, part: 'sizes' },
  ...Object.fromEntries(TAG_KEYS.map((key) => [key, { row: ACCESSORY_ROWS.tag, part: 'types' as const }])),
}
/* A box of a deleted accessory leaves Bulk edit; the SKU keeps what it says (Ravi, 26 Dec). */
const ROW_OF_BOX: Record<string, string> = { ...Object.fromEntries(Object.entries(BOXES).map(([key, { row }]) => [key, row])), box: ACCESSORY_ROWS.box, label: ACCESSORY_ROWS.label, [LABEL_ANSWER]: ACCESSORY_ROWS.label }
const ROWS_WITH_BOXES = new Set(Object.values(ROW_OF_BOX))
export const isPickedFromPage = (boxKey: string): boolean => boxKey in BOXES
/* The kinds the site knows by name. A zip, hook or filler is offered while the page has it, the ruffle and piping always: they are the cloths Fabric 2 and Fabric 3. */
const KNOWN_KINDS: { kind: string; row?: string }[] = [
  { kind: 'Zip', row: ACCESSORY_ROWS.zip }, { kind: 'Hook', row: ACCESSORY_ROWS.hook }, { kind: 'Filler', row: ACCESSORY_ROWS.filler }, { kind: 'Ruffle' }, { kind: 'Piping' },
]

/* The master with the page's words in its boxes and accessory lines. */
export function withAccessoryPicks(master: Master, accessories: MasterRow[]): Master {
  const inUse = new Map(accessories.filter((row) => row.isActive).map((row) => [row.id, row]))
  const others = [...inUse.values()].filter(isWithoutPlace)
  const nameOf = (row: MasterRow) => String(row.values.name).trim()
  const picksFor = ({ key }: MasterField): string[] => {
    if (key === 'others') return others.map(nameOf)
    return key in BOXES ? wordsOfRow(inUse.get(BOXES[key].row))[BOXES[key].part] : []
  }
  /* a ruffle or piping has no row to start with; one put on the page is found by its name */
  const rowOfLine = ({ kind, row = '' }: { kind: string; row?: string }) => inUse.get(row) ?? [...inUse.values()].find(({ values }) => sameSpelling(values.name) === sameSpelling(kind))
  const known = KNOWN_KINDS.filter((line) => !line.row || rowOfLine(line))
  const headings = new Set(master.fields.map((field) => boxLabelOf(field).toLowerCase()))
  const columnsFor = (row: MasterRow, kind: string, startingRow?: string) => lineColumnsFor({ row, kind, hasSizes: wordsOfRow(row).sizes.length > 0, startingRow }, headings)
  const hasTagBoxes = master.fields.some((field) => field.key === TAG_KEYS[0])
  return {
    ...master,
    fields: master.fields.map((field) => {
      const picks = picksFor(field), isDeleted = field.key in ROW_OF_BOX && !inUse.has(ROW_OF_BOX[field.key])
      if (isDeleted) return offSheet(field)
      return picks.length > 0 ? { ...field, picks } : field
    }),
    accessoryPicks: {
      kinds: [...known.map(({ kind }) => kind), ...others.map(nameOf), ...(hasTagBoxes ? [] : ['Tag', 'Other'])],
      wordsOf: Object.fromEntries([
        ['Tag', wordsOfRow(inUse.get(ACCESSORY_ROWS.tag))] as const,
        ...known.map((line) => [line.kind, wordsOfRow(rowOfLine(line))] as const),
        ...others.map((row) => [nameOf(row), wordsOfRow(row)] as const),
      ]),
      lines: [
        ...known.filter(({ row }) => row).map((line) => columnsFor(rowOfLine(line)!, line.kind, line.row)),
        ...others.map((row) => columnsFor(row, nameOf(row))),
      ],
    },
  }
}

/* An accessory such as lace, which no box or column of the site is about: it goes on a line, or in Others. */
const isWithoutPlace = (row: MasterRow): boolean =>
  !ROWS_WITH_BOXES.has(row.id) && wordsInList(row.values.name).length > 0 && !KNOWN_KINDS.some(({ kind, row: own }) => own === row.id || sameSpelling(kind) === sameSpelling(row.values.name))

/* The rows the site knows by their id, so that SKUs keep their zip as Zip whatever the page calls it. */
export const isKnownById = ({ id }: MasterRow): boolean => ROWS_WITH_BOXES.has(id) || KNOWN_KINDS.some(({ row }) => row === id)

/* A name that would mix two accessories up on the SKUs, whether typed on a card or brought back with a deleted row. */
export function takenNameProblem(row: MasterRow, rows: MasterRow[]): string | undefined {
  const isNamed = ({ values }: MasterRow, kind: string) => sameSpelling(values.name) === sameSpelling(kind)
  const others = rows.filter((other) => other.isActive && other.id !== row.id)
  const keeper = others.find((other) => KNOWN_KINDS.some(({ kind, row: own }) => own === other.id && isNamed(row, kind)))
  if (keeper) return `The SKUs keep ${String(keeper.values.name)} under this name. Give the new accessory another name.`
  const rival = others.find((other) => KNOWN_KINDS.some(({ kind, row: own }) => own === row.id && isNamed(other, kind)))
  if (rival) return `The SKUs go by the other accessory called ${String(rival.values.name)} now. Rename or delete that one first.`
  const before = rows.find(({ id }) => id === row.id)
  const isMadeCloth = before && KNOWN_KINDS.some(({ kind, row: own }) => !own && isNamed(row, kind) && !isNamed(before, kind))
  return isMadeCloth ? 'Ruffle and Piping are the cloths of Fabric 2 and Fabric 3. Give this accessory another name.' : undefined
}

export function picksOfLine(master: Pick<Master, 'accessoryPicks'>, kind: string): AccessoryWords {
  const wordsOf = master.accessoryPicks?.wordsOf ?? {}
  return wordsOf[kind] ?? Object.entries(wordsOf).find(([name]) => sameSpelling(name) === sameSpelling(kind))?.[1] ?? NO_WORDS
}

/* The words of every accessory a line may be, for the sheet where one column holds them all. */
export function picksOfAnyLine(master: Pick<Master, 'accessoryPicks'>): AccessoryWords {
  const all = (master.accessoryPicks?.kinds ?? []).map((kind) => picksOfLine(master, kind))
  const each = (part: keyof AccessoryWords) => wordsInList(all.flatMap((words) => words[part]).join(','))
  return { types: each('types'), sizes: each('sizes') }
}
