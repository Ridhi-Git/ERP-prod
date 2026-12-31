/*
 * What a master list is made of: its boxes, columns, filters and rows, and the small words used to describe them.
 * Each list is described in its own folder and all are gathered in masterList.ts.
 */
import type { SkuActionId } from '../../../../database/erpHost.ts'
import type { ComponentType, SVGProps } from 'react'
import type { BoxFormat } from './card/boxFormats.ts'
import type { Picture } from '../sku/pictures/pictures.ts'
import type { Accessory } from './accessories/skuAccessories.ts'
import type { AccessoryPicks } from './accessories/pickLists.ts'
import type { Shop } from '../sku/shops/shops.ts'

type IconType = ComponentType<SVGProps<SVGSVGElement>>

/* How a field is typed in: plain text, a number, a yes/no switch, one of a fixed list, or a date (YYYY-MM-DD). */
export type FieldKind = 'text' | 'number' | 'yesno' | 'choice' | 'date'
/* `choices` lists the options of a choice field; `startsOn` makes a new row's yes/no start on "yes";
 * `isFormOnly` keeps it out of the table; `unit` follows the figure in the table ("0.95 m");
 * `isWide` gives its column room for long names;
 * `mustBeAboveZero` refuses a 0, which would read as a real figure; `isRequired` must be filled in, as the first box always must;
 * `format` is how it must look; `isOwnToRow` differs in every row, so it is never set on many at once;
 * `isGapFor` names the rows where a blank is worth mentioning, when that is not all of them;
 * `isFor` names the rows the box is about, e.g. a cutting rate for those who cut: the others get the box only while it holds something;
 * `mustBeWhole` refuses 12.5 where only whole ones exist, such as tables;
 * `wordsFrom` names the boxes whose words, on any row, are offered in this one, so the same thing is written the same way. */
export type MasterField = {
  key: string
  label: string
  kind: FieldKind
  choices?: string[]
  startsOn?: boolean
  isFormOnly?: boolean
  unit?: string
  mustBeAboveZero?: boolean
  isWide?: boolean
  isRequired?: boolean
  format?: BoxFormat
  isOwnToRow?: boolean
  isGapFor?: (row: MasterRow) => boolean
  isFor?: (row: MasterRow) => boolean
  mustBeWhole?: boolean
  wordsFrom?: string[]
  /* no column of Bulk edit or its template; the card and the Excel download still have it */
  isOffSheet?: boolean
  /* `rowKeyOf` reads it, so it is changed on one row at a time, where the card checks for a twin */
  isPartOfKey?: boolean
  /* a drop-down that ends in "Others…", which lets any other word be typed (Ravi, 26 Dec) */
  picks?: string[]
  /* the picks are only the words typed so far, so one typed in other capitals corrects it and is kept as typed */
  arePicksInUse?: boolean
  /* of those, the ones that are agreed: typed in other capitals they are still written the agreed way */
  startingPicks?: string[]
  /* several words with a comma between, each drawn by itself in the table */
  isList?: boolean
  /* a line beneath the box that says how to fill it in */
  hint?: string
  /* words of several lines, such as the terms of a purchase order */
  isLong?: boolean
  /* words the box offers before any row has them; `wordsFrom` adds the ones in use */
  offers?: string[]
  /* a drop-down on the card, while a filled sheet may bring a word that is not in it, as the old import does */
  takesAnyWord?: boolean
  /* the old Excel files' headings for this box, and their spellings of a word put into ours */
  alsoHeaded?: string[]
  fromSheet?: (cell: string) => string
}

/* What a filled sheet holds that is no box of its own, such as a SKU's zip (Ravi, 30 Dec: the staff's Excel files must import).
 * A column without `value` is only read, from an old file. */
export type SheetColumn = { key: string; label: string; alsoHeaded?: string[]; value?: (row: MasterRow) => string }
/* `fill` puts those cells on the row, and says what stops the line being used. With `sheet`, a file needs only the first box's heading,
 * and a download holds every box and these columns, so that it reads back as it was. */
export type SheetRules = {
  columns: SheetColumn[]
  fill: (row: MasterRow, cells: Record<string, string>, before: MasterRow) => { row: MasterRow; problems: string[] }
}

/* The words above a field's box, with what it is counted in: "Consumption (m per piece)". */
export const boxLabelOf = (field: MasterField): string => (field.unit ? `${field.label} (${field.unit} per piece)` : field.label)

/* A part of the add/edit form, e.g. "Basics". `isPlatformGrid` shows its shops as a brand × platform grid with the Etsy shops below it;
 * `isAccessories` is the list of zips, fillers and so on, which are lines and not boxes. */
export type FormSection = { name: string; keys: string[]; isPlatformGrid?: boolean; isAccessories?: boolean }

/* A tick in a master's Filters panel; ticked, only the rows it matches stay. Ticks in one panel all apply together. */
export type MasterTick = { id: string; label: string; matches: (row: MasterRow) => boolean }
export type MasterTickGroup = { name: string; ticks: MasterTick[] }
/* A column worked out from the row, not typed in, e.g. "Printed, Ready" from the design marks. `unit` follows a figure in the table; `isGapFor` as for a field. */
export type MasterWorkedColumn = { isGapFor?: (row: MasterRow) => boolean; key: string; label: string; value: (row: MasterRow) => string | number; unit?: string; isWide?: boolean }
/* A tick list that filters by one field; `tone` is the section colour it wears. `label` is for a list that is no field of its own,
 * and `valuesOf` what each row holds of it, which may be several: a SKU's ruffle and its piping can be two cloths. */
export type FilterField = { key: string; icon: IconType; tone: string; label?: string; valuesOf?: (row: MasterRow) => string[] }
/* Columns that belong together, e.g. "Fabric 2 (ruffle)": the name stands above the first of them in the table,
 * and all their headings wear the group's `tone`, a section colour (index.css --erp-<tone>-ink).
 * `isFor` names the rows the group is about: for the others its empty columns are no gap, e.g. alert contacts for a vendor that does not print. */
export type ColumnGroup = { name: string; tone: string; keys: string[]; isFor?: (row: MasterRow) => boolean }
/* A button inside one of a master's menus. Templates download and Bulk edit opens, on its New SKUs sheet for `newSheet`; a SKU action
 * is done by the ERP, so it is greyed out without one. */
export type MasterAction = { label: string; icon: IconType; does: 'bulkEdit' | 'newSheet' | 'template' | 'shortTemplate' | SkuActionId }
export type MasterMenu = { label: string; icon: IconType; actions: MasterAction[] }

/* Everything a master's page may show besides its table; each is optional, so short lists stay plain.
 * `hasExcel`: a Download for Excel button (11 Dec meeting); with `takesExcel` it opens a menu that also reads a filled sheet in. `filterFields`: a tick list per field on the bar,
 * `panelFields`: more of them inside the Filters panel, above the `filterTicks`. `shortTemplate`: the fields of the short import template. `addLabel`: the main button's words. */
export type Master = {
  id: string
  name: string
  about: string
  icon: IconType
  fields: MasterField[]
  hasExcel?: boolean
  takesExcel?: boolean
  addLabel?: string
  /* `searchHint`: the grey words in the search box */
  searchHint?: string
  filterTicks?: MasterTickGroup[]
  workedColumns?: MasterWorkedColumn[]
  /* `codeKey`: a field no two rows may share, e.g. the SKU. `cellNotes`: a short warning shown in a field's cell.
   * `cellLines`: a quiet line beneath a field's own words. */
  codeKey?: string
  /* `rowKeyOf`: what no two rows may share when it is several fields together; blank matches nothing. `rowNameOf`: what a row is called when its first field does not say enough. */
  rowKeyOf?: (row: MasterRow) => string
  /* what else is wrong with the first box of a card, or of a deleted row brought back, seen beside the other rows */
  firstBoxProblem?: (row: MasterRow, rows: MasterRow[]) => string | undefined
  rowNameOf?: (row: MasterRow) => string
  /* `firstBoxOr`: a box that may be filled in place of the first one, e.g. the greige of cloth that has no RFD yet */
  firstBoxOr?: string
  /* `hasRecipeGaps`: a button that lists the products without a recipe (BOM page) */
  hasRecipeGaps?: boolean
  /* `hasPictures`: a Pictures section in the form and the main picture as the table's first column */
  hasPictures?: boolean
  /* `formSections`: the form's parts in order; a master without them shows one "Details" part */
  formSections?: FormSection[]
  /* `shops`: a Platforms column and a "Where it is" section in the form, from the shops of the Company details page (SKU master) */
  shops?: Shop[]
  /* `hasAccessories`: an Accessories column and form part (SKU master) */
  hasAccessories?: boolean
  /* `accessoryPicks`: the words of the Accessories page for those lines; without them they are typed */
  accessoryPicks?: AccessoryPicks
  /* `hasSkuCodes`: a button that opens SKU codes, which makes every SKU of a colour from its code (SKU master) */
  hasSkuCodes?: boolean
  /* `usualColumns`: the columns shown until someone changes them, in order and in groups; the others wait behind the Columns button */
  usualColumns?: ColumnGroup[]
  cellNotes?: Record<string, (row: MasterRow) => string | undefined>
  cellLines?: Record<string, (row: MasterRow) => string | undefined>
  menus?: MasterMenu[]
  filterFields?: FilterField[]
  panelFields?: FilterField[]
  /* `extraChoices`: what a tick list offers beside its field's own values, e.g. Custom SKUs under Brand; a row it keeps is under none of those values */
  extraChoices?: Record<string, MasterTick[]>
  shortTemplate?: string[]
  /* `newRowIdOf`: the id of a new row where other lists go by it, such as a shop's */
  newRowIdOf?: (row: MasterRow, rows: MasterRow[]) => string
  /* `fixedBoxOf`: why this box of this row cannot be typed over, or undefined */
  fixedBoxOf?: (row: MasterRow, key: string) => string | undefined
  /* `deleting`: a list whose rows are deleted with a button that asks first, in place of the Active switch */
  deleting?: RowDeleting
  /* `rowGroups`: the rows stand under a heading for each word of this box, in this order (shared/list/rowGroups.ts) */
  rowGroups?: { key: string; order: string[] }
  /* `isOneRow`: no list but one card, so it has no Active switch either */
  isOneRow?: boolean
  /* `hasNoState`: rows are neither active nor inactive, as for a list the ERP keeps */
  hasNoState?: boolean
  /* `takesState`: an imported sheet's State column takes a row out of use or back */
  takesState?: boolean
  /* the rows are the products of the SKUs, so none is added or deleted, such as the printing rules */
  isFromSkus?: boolean
  sheet?: SheetRules
}
/* `word` is what a row is called. A deleted row is kept as inactive and comes back when the same is added again; `whyNot` names one that must stay. */
export type RowDeleting = {
  word: string
  whatHappens: (row: MasterRow, rowsOf: Partial<Record<string, MasterRow[]>>) => string
  whyNot?: (row: MasterRow) => string | undefined
}
/* `tone` is the section colour the group's cards wear (index.css --erp-<tone>-soft). */
export type MasterGroup = { name: string; about: string; tone: string; masters: Master[] }

export const text = (key: string, label: string): MasterField => ({ key, label, kind: 'text' })
export const number = (key: string, label: string): MasterField => ({ key, label, kind: 'number' })
export const yesNo = (key: string, label: string): MasterField => ({ key, label, kind: 'yesno' })
export const yesNoStartingOn = (key: string, label: string): MasterField => ({ key, label, kind: 'yesno', startsOn: true })
export const choice = (key: string, label: string, choices: string[]): MasterField => ({ key, label, kind: 'choice', choices })
export const date = (key: string, label: string): MasterField => ({ key, label, kind: 'date' })
export const required = (field: MasterField): MasterField => ({ ...field, isRequired: true })
export const wide = (field: MasterField): MasterField => ({ ...field, isWide: true })
export const own = (field: MasterField): MasterField => ({ ...field, isOwnToRow: true })
export const inFormat = (format: BoxFormat, field: MasterField): MasterField => ({ ...field, format })
export const offSheet = (field: MasterField): MasterField => ({ ...field, isOffSheet: true })
export const neverAGap = (field: MasterField): MasterField => ({ ...field, isGapFor: () => false })
export const aboveZero = (field: MasterField): MasterField => ({ ...field, mustBeAboveZero: true })

/* Each value a field holds, once, in order, without blanks: the choices of a tick list such as Made by. Numbers go by size, so 2 stands before 10. */
export function valuesInUse(rows: MasterRow[], fieldKey: string): string[] {
  return inListOrder(rows.map((r) => String(r.values[fieldKey] ?? '').trim()))
}
export const inListOrder = (values: string[]): string[] => [...new Set(values.filter(Boolean))].sort(IN_ORDER.compare)
const IN_ORDER = new Intl.Collator('en-IN', { numeric: true })

export const isYes = (key: string) => (row: MasterRow) => row.values[key] === true
export const isBlank = (key: string) => (row: MasterRow) => String(row.values[key] ?? '').trim() === ''
export const tick = (id: string, label: string, matches: (row: MasterRow) => boolean): MasterTick => ({ id, label, matches })

export const formOnly = (field: MasterField): MasterField => ({ ...field, isFormOnly: true })

/* The form's parts with their fields, in order. A field no part names goes in a last
 * "Other details" part, so no box is ever lost from the form. */
export function formSectionsOf(master: Master): (FormSection & { fields: MasterField[] })[] {
  const byKey = new Map(master.fields.map((f) => [f.key, f]))
  const sections = master.formSections ?? [{ name: 'Details', keys: master.fields.map((f) => f.key) }]
  const named = sections.map((s) => ({ ...s, fields: s.keys.flatMap((k) => byKey.get(k) ?? []) }))
  const placed = new Set(sections.flatMap((s) => s.keys))
  const rest = master.fields.filter((f) => !placed.has(f.key))
  return rest.length === 0 ? named : [...named, { name: 'Other details', keys: rest.map((f) => f.key), fields: rest }]
}

/* The form's parts for one row: only the boxes that are about it, and no part left empty. A box that holds something always shows,
 * or it could not be put right; so does one that held something when the card opened, or clearing it to type afresh would take it away. */
export function formSectionsFor(master: Master, row: MasterRow, opened: MasterRow): ReturnType<typeof formSectionsOf> {
  const isShown = (field: MasterField) => !field.isFor || field.isFor(row) || [row, opened].some((r) => !isBlank(field.key)(r))
  return formSectionsOf(master)
    .map((section) => ({ ...section, fields: section.fields.filter(isShown) }))
    .filter((section) => section.fields.length > 0 || section.isAccessories)
}

/* A name for use inside a sentence: ordinary words go lower case, short forms like SKU, RFD, GSM stay in capitals. */
export function inSentence(name: string): string {
  return name
    .split(' ')
    .map((word) => (word.length > 1 && word === word.toUpperCase() ? word : word.toLowerCase()))
    .join(' ')
}

/* A blank row for the Add form: every box empty, every yes/no on "no". */
export function blankRow(master: Master): MasterRow {
  const values: Record<string, string | number | boolean> = {}
  for (const f of master.fields) values[f.key] = f.kind === 'yesno' ? f.startsOn === true : ''
  return { id: '', isActive: true, values }
}

/* One row of a master. Rows are never deleted, only made inactive (the old ERP's rule). */
/* `pictures` and `accessories` only on masters that have them; a row without them has none. */
export type MasterRow = {
  id: string
  /* the SKU's own record in the ERP (pt_masterDB/<erpKey>), so a later save goes to that record and no other (Ravi, 30 Dec) */
  erpKey?: string
  isActive: boolean
  values: Record<string, string | number | boolean>
  /* SKUs typed for single shops before every shop took the master's SKU (25 Dec); kept, but shown nowhere */
  typedShopSkus?: Record<string, string>
  pictures?: Picture[]
  accessories?: Accessory[]
}

/* What the Add and Edit card is headed: "New BOM", "Edit BOM". */
export function formTitleOf(master: Master, isNew: boolean): string {
  return isNew ? addButtonLabel(master) : `Edit ${rowWord(master)}`
}

/* What a row is called where one line has to name it: its first field, unless the master knows better. */
export const rowNameOf = (master: Master, row: MasterRow): string => master.rowNameOf?.(row) ?? String(row.values[master.fields[0].key] ?? '')

/* What a list calls one of its rows: "New SKU" of the SKU master makes it "SKU". */
const rowWord = (master: Master): string => master.addLabel?.replace(/^New /, '') ?? inSentence(master.name)
export const addButtonLabel = (master: Master): string => master.addLabel ?? `Add ${rowWord(master)}`
