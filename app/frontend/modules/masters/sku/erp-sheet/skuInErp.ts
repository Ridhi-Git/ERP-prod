/*
 * The SKU master inside the ERP, by the old Master Database screen's rules (Ravi, 30 Dec): Cutting required starts on Yes, a
 * manufacturer other than Ridhi makes a ready product, printing is Running or Cut Piece, cloth is picked from the Fabric Type
 * list, category, sub category, colour and size are typed or picked, and the staff's old Excel files import.
 *
 * Errors: nothing throws. A list of words that is not up leaves its box as typed words.
 */
import type { SkuWords } from '../../word-lists/wordLists.ts'
import type { Master, MasterField, MasterRow } from '../../shared/masterShape.ts'
import { OLD_HEADINGS, skuSheet } from './skuSheet.ts'

export type SkuKnown = { words?: SkuWords; recipes: MasterRow[] }

export const ERP_PRINTING_TYPES = ['Cut Piece', 'Running']
const READY_HINT = 'Anyone but Ridhi makes it a ready product: it is not cut here and needs no making details.'

const typedOrPicked = (field: MasterField, offers: string[] = []): MasterField => ({ ...field, kind: 'text', choices: undefined, offers, wordsFrom: [field.key] })

/* the card picks a cloth from the list; with no list it is typed */
const pickedCloth = (field: MasterField, cloths: string[]): MasterField =>
  (cloths.length > 0 ? { ...field, kind: 'choice', choices: cloths, takesAnyWord: true } : field)

function boxInErp(field: MasterField, words: SkuWords | undefined): MasterField {
  switch (field.key) {
    case 'fabric': return pickedCloth(field, words?.fabric ?? [])
    case 'articleType': case 'subtype': case 'colour': case 'size': return typedOrPicked(field, words?.[field.key])
    case 'brand': return { ...field, takesAnyWord: true }
    case 'maker': return { ...typedOrPicked(field, ['Ridhi']), hint: READY_HINT }
    case 'cuttingRequired': return { ...field, startsOn: true }
    case 'printingType': return { ...field, choices: ERP_PRINTING_TYPES, fromSheet: printingWord }
    case 'listingStatus': return { ...field, fromSheet: listingWord }
    default: return field
  }
}

/* the old import's own reading of these two words */
function printingWord(cell: string): string {
  const word = cell.toLowerCase().replace(/[^a-z]/g, '')
  if (word === 'running') return 'Running'
  return word === 'cutpiece' || word === 'cutting' ? 'Cut Piece' : cell
}
function listingWord(cell: string): string {
  const word = cell.toLowerCase().replace(/\s+/g, ' ')
  if (word.includes('discontinu')) return 'Discontinue'
  if (/use ?in ?mix/.test(word)) return 'Use In Mix'
  if (word.includes('need')) return 'Need Listing'
  return word.includes('list') ? 'Listed' : cell
}

/* ruffle and piping cloth come from the same Fabric Type list */
function clothLines(picks: Master['accessoryPicks'], cloths: string[]): Master['accessoryPicks'] {
  if (!picks || cloths.length === 0) return picks
  const ofCloth = (kind: string) => ({ types: cloths, sizes: picks.wordsOf[kind]?.sizes ?? [] })
  return { ...picks, wordsOf: { ...picks.wordsOf, Ruffle: ofCloth('Ruffle'), Piping: ofCloth('Piping') } }
}

export function skuInErp(master: Master, known: SkuKnown = { recipes: [] }): Master {
  const fields = master.fields.filter((field) => field.key !== 'readyProduct')
    .map((field) => ({ ...boxInErp(field, known.words), ...(OLD_HEADINGS[field.key] && { alsoHeaded: OLD_HEADINGS[field.key] }) }))
  return {
    ...master,
    fields,
    formSections: master.formSections?.map((section) => ({ ...section, keys: section.keys.filter((key) => key !== 'readyProduct') })),
    accessoryPicks: clothLines(master.accessoryPicks, known.words?.fabric ?? []),
    takesExcel: true,
    menus: master.menus?.map((menu) => ({ ...menu, actions: menu.actions.filter((action) => action.does !== 'newSheet') })),
    sheet: skuSheet(known.recipes),
  }
}
