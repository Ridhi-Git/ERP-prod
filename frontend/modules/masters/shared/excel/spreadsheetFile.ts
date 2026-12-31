/*
 * Reads an uploaded Excel (.xlsx) or CSV file into plain rows of text, without an outside library:
 * an .xlsx is a zip of small XML files, and the browser can already unzip.
 *
 * Errors: fails loudly. A file that is too big, damaged or of the old .xls kind throws a sentence for
 * the person. Only text is taken out: formulas, links and macros in the file are never run.
 */
export type Grid = string[][]
/* A sheet with the name on its tab; a CSV has none. */
export type NamedSheet = { name: string; isHidden: boolean; grid: Grid }

const MAX_FILE_BYTES = 5 * 1024 * 1024
const MAX_UNZIPPED_BYTES = 40 * 1024 * 1024 /* a tiny file can be made to unzip into gigabytes */
const MAX_ROWS = 20000
const MAX_COLUMNS = 200
const DAMAGED = 'This Excel file could not be read. Open it in Excel, save it again and upload that.'

/* Every sheet of the file; a CSV is one sheet. */
export const sheetsOfFile = async (bytes: Uint8Array): Promise<Grid[]> => (await namedSheetsOfFile(bytes)).map((sheet) => sheet.grid)

export async function namedSheetsOfFile(bytes: Uint8Array): Promise<NamedSheet[]> {
  if (bytes.length > MAX_FILE_BYTES) throw new Error('The file is bigger than 5 MB. Keep only the rows you need in it and upload again.')
  if (startsWith(bytes, [0xd0, 0xcf, 0x11, 0xe0])) throw new Error('This is an old .xls file or one with a password. Save it as .xlsx or CSV and upload that.')
  if (startsWith(bytes, [0x50, 0x4b])) return sheetsOfXlsx(bytes)
  return [{ name: '', isHidden: false, grid: gridOfCsv(csvWords(bytes)) }]
}

const startsWith = (bytes: Uint8Array, mark: number[]) => mark.every((byte, i) => bytes[i] === byte)

/* ==== CSV ==== */

/* Excel's plain "CSV" is written in Windows' own letters and its "CSV UTF-8" in the web's; read as the wrong one, the × of 60×90 is lost. */
export function csvWords(bytes: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder('windows-1252').decode(bytes) /* no error to report: this is how a plain CSV is told apart */
  }
}

/* ="6-12" is how our own downloads keep Excel from changing a size (excelFile.ts): the words are what is inside. */
const wordsOfCell = (cell: string) => cell.match(/^="((?:[^"]|"")*)"$/)?.[1].replace(/""/g, '"') ?? cell

export function gridOfCsv(text: string): Grid {
  const rows: Grid = [[]]
  let cell = ''
  let isQuoted = false
  const endCell = () => { rows[rows.length - 1].push(wordsOfCell(cell)); cell = '' }
  const plain = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  for (let i = 0; i < plain.length; i++) {
    const letter = plain[i]
    if (isQuoted && letter === '"' && plain[i + 1] === '"') { cell += '"'; i++ }
    else if (letter === '"' && (isQuoted || cell === '')) isQuoted = !isQuoted
    else if (letter === ',' && !isQuoted) endCell()
    else if (letter === '\n' && !isQuoted) { endCell(); rows.push([]) }
    else cell += letter
  }
  endCell()
  if (rows.length > MAX_ROWS) throw new Error(`The file has more than ${MAX_ROWS.toLocaleString('en-IN')} rows.`)
  return rows
}

/* ==== XLSX ==== */

async function sheetsOfXlsx(bytes: Uint8Array): Promise<NamedSheet[]> {
  const files = zippedFiles(bytes)
  const names = [...files.keys()].filter((name) => /^xl\/worksheets\/[^/]+\.xml$/.test(name)).sort()
  if (names.length === 0) throw new Error(DAMAGED)
  const partOf = async (name: string) => (files.has(name) ? unzipped(bytes, files.get(name)!) : '')
  const book: Book = { shared: sharedTexts(await partOf('xl/sharedStrings.xml')), ...figureStylesOf(await partOf('xl/styles.xml')) }
  const tabs = tabsOf(await partOf('xl/workbook.xml'), await partOf('xl/_rels/workbook.xml.rels'))
  const sheets: NamedSheet[] = []
  for (const name of names) sheets.push({ ...(tabs.get(name) ?? { name: '', isHidden: false }), grid: gridOfSheet(await partOf(name), book) })
  return sheets
}

/* The tab of each sheet's file: the workbook names the tabs, and a second list says which file each one is. */
function tabsOf(workbook: string, links: string): Map<string, Omit<NamedSheet, 'grid'>> {
  const fileOf = new Map([...links.matchAll(/<Relationship\b([^>]*)>/g)].map(([, a]) => [attribute(a, 'Id'), `xl/${attribute(a, 'Target').replace(/^\/?xl\/|^\.\//, '')}`]))
  return new Map([...workbook.matchAll(/<sheet\b([^>]*)>/g)].map(([, a]) =>
    [fileOf.get(attribute(a, 'r:id')) ?? '', { name: plainText(attribute(a, 'name')), isHidden: /hidden/i.test(attribute(a, 'state')) }]))
}

/* What the cells of every sheet point to: the repeated words, and the cell styles that show a number as a date or a percentage. */
type Book = { shared: string[]; dateStyles: Set<number>; percentStyles: Set<number> }

type ZippedFile = { method: number; size: number; start: number }
const END_OF_ZIP = 0x06054b50
const LIST_ENTRY = 0x02014b50
const END_SIZE = 22
const ENTRY_SIZE = 46
const LOCAL_HEADER_SIZE = 30

/* The zip's own list of what is in it, which sits at its end. */
function zippedFiles(bytes: Uint8Array): Map<string, ZippedFile> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const files = new Map<string, ZippedFile>()
  try {
    let end = bytes.length - END_SIZE
    while (view.getUint32(end, true) !== END_OF_ZIP) end--
    let at = view.getUint32(end + 16, true)
    for (let left = view.getUint16(end + 10, true); left > 0 && view.getUint32(at, true) === LIST_ENTRY; left--) {
      const nameLength = view.getUint16(at + 28, true)
      const name = new TextDecoder().decode(bytes.subarray(at + ENTRY_SIZE, at + ENTRY_SIZE + nameLength))
      const local = view.getUint32(at + 42, true)
      const start = local + LOCAL_HEADER_SIZE + view.getUint16(local + 26, true) + view.getUint16(local + 28, true)
      files.set(name, { method: view.getUint16(at + 10, true), size: view.getUint32(at + 20, true), start })
      at += ENTRY_SIZE + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true)
    }
  } catch (cause) {
    throw new Error(DAMAGED, { cause })
  }
  return files
}

const STORED_AS_IS = 0
async function unzipped(bytes: Uint8Array, file: ZippedFile): Promise<string> {
  const packed = bytes.slice(file.start, file.start + file.size)
  if (file.method === STORED_AS_IS) return new TextDecoder().decode(packed)
  const text = new TextDecoder()
  let words = ''
  let size = 0
  try {
    const reader = new Blob([packed]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader()
    for (let part = await reader.read(); !part.done; part = await reader.read()) {
      size += part.value.length
      if (size > MAX_UNZIPPED_BYTES) { await reader.cancel(); break }
      words += text.decode(part.value, { stream: true })
    }
  } catch (cause) {
    throw new Error(DAMAGED, { cause })
  }
  if (size > MAX_UNZIPPED_BYTES) throw new Error('This Excel file is too big once opened. Keep only the rows you need in it and upload again.')
  return words + text.decode()
}

/* Excel keeps repeated words once, in a list the cells point into. The reading aid some Asian files carry is not part of the word. */
const sharedTexts = (xml: string) => [...xml.matchAll(/<si\b[^>]*?(?:\/>|>([\s\S]*?)<\/si>)/g)].map((found) => textIn(found[1] ?? ''))
const textIn = (xml: string) => [...xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, '').matchAll(/<t\b[^>]*?(?:\/>|>([\s\S]*?)<\/t>)/g)].map((found) => plainText(found[1] ?? '')).join('')

const NAMED_MARKS: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }
const plainText = (xml: string) => xml.replace(/&(?:#x([0-9a-f]{1,6})|#(\d{1,7})|(\w+));/gi, (whole, hex?: string, digits?: string, name?: string) => {
  if (name) return NAMED_MARKS[name] ?? whole
  const letter = hex ? parseInt(hex, 16) : Number(digits)
  return letter <= 0x10ffff ? String.fromCodePoint(letter) : whole
})

/* What a cell holding a date is read as. Excel keeps only the date's day number (46362), and what was typed, 6-12 perhaps, is gone. */
export const DATE_CELL = '#DATE!'
/* What a cell holds when its formula failed. */
export const EXCEL_ERROR = /^#(N\/A|REF!|VALUE!|NAME\?|DIV\/0!|NUM!|NULL!|SPILL!|CALC!)$/i
const isExcelsOwnDate = (format: number) => (format >= 14 && format <= 22) || (format >= 27 && format <= 36) || (format >= 45 && format <= 47) || (format >= 50 && format <= 58)
const isExcelsOwnPercent = (format: number) => format === 9 || format === 10
/* a pattern's marks, once the words in quotes, colours and escaped letters are out */
const marksOf = (pattern: string) => pattern.replace(/"[^"]*"|\[[^\]]*\]|\\./g, '')
/* day, month, year, hour or second */
const isDatePattern = (pattern: string) => /[dmyhs]/i.test(marksOf(pattern))

/* The numbers of the cell styles that show a date and of those that show a percentage, from the workbook's list of styles. */
function figureStylesOf(xml: string): Pick<Book, 'dateStyles' | 'percentStyles'> {
  const own = new Map([...xml.matchAll(/<numFmt\b([^>]*)>/g)].map(([, a]) => [Number(attribute(a, 'numFmtId')), plainText(attribute(a, 'formatCode'))]))
  const cellStyles = [...(xml.match(/<cellXfs\b[^>]*>([\s\S]*?)<\/cellXfs>/)?.[1] ?? '').matchAll(/<xf\b([^>]*)>/g)]
  const formats = cellStyles.map(([, a]) => Number(attribute(a, 'numFmtId')))
  const stylesWith = (isPattern: (pattern: string) => boolean, isExcelsOwn: (format: number) => boolean) =>
    new Set(formats.flatMap((format, style) => (isPattern(own.get(format) ?? '') || (!own.has(format) && isExcelsOwn(format)) ? [style] : [])))
  return { dateStyles: stylesWith(isDatePattern, isExcelsOwnDate), percentStyles: stylesWith((pattern) => marksOf(pattern).includes('%'), isExcelsOwnPercent) }
}

function gridOfSheet(xml: string, book: Book): Grid {
  const grid: Grid = []
  let next = 0
  for (const found of xml.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
    const at = Number(attribute(found[1], 'r') || next + 1) - 1
    next = at + 1
    const cells = cellsOfRow(found[2] ?? '', book)
    if (cells.every((cell) => cell === '')) continue /* only its height or colour was set, perhaps far below the last words */
    if (at >= MAX_ROWS) throw new Error(`The sheet has more than ${MAX_ROWS.toLocaleString('en-IN')} rows.`)
    while (grid.length < at) grid.push([])
    grid[at] = cells
  }
  return grid
}

function cellsOfRow(xml: string, book: Book): string[] {
  const cells: string[] = []
  for (const found of xml.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
    const at = columnAt(attribute(found[1], 'r')) ?? cells.length
    if (at >= MAX_COLUMNS) continue
    while (cells.length < at) cells.push('')
    cells[at] = cellText(found[1], found[2] ?? '', book)
  }
  return cells
}

function cellText(attributes: string, xml: string, { shared, dateStyles, percentStyles }: Book): string {
  const kind = attribute(attributes, 't') || 'n'
  if (kind === 'inlineStr') return textIn(xml)
  const value = plainText(xml.match(/<v\b[^>]*>([\s\S]*?)<\/v>/)?.[1] ?? '')
  if (kind === 's') return shared[Number(value)] ?? ''
  const style = Number(attribute(attributes, 's') || 0)
  const isDate = kind === 'd' || (kind === 'n' && dateStyles.has(style))
  if (isDate && value !== '') return DATE_CELL
  if (kind === 'n' && value !== '' && percentStyles.has(style)) return `${asExcelShows(Number(value) * 100)}%` /* 2% is kept as 0.02 */
  return kind === 'n' ? figureText(value) : value
}

/* 2.2 is kept in the file as 2.2000000000000002; Excel itself shows 15 digits. A whole number keeps every digit: it may be a barcode. */
const EXCEL_DIGITS = 15
const figureText = (value: string) => (/[.e]/i.test(value) && Number.isFinite(Number(value)) ? asExcelShows(Number(value)) : value)
const asExcelShows = (figure: number) => String(Number(figure.toPrecision(EXCEL_DIGITS)))

const attribute = (attributes: string, name: string) => attributes.match(new RegExp(`(?:^|\\s)${name}="([^"]*)"`))?.[1] ?? ''

/* "B7" is the second column: 1 */
function columnAt(cellName: string): number | undefined {
  const letters = cellName.match(/^[A-Z]{1,3}/)?.[0]
  return letters ? [...letters].reduce((sum, letter) => sum * 26 + letter.charCodeAt(0) - 64, 0) - 1 : undefined
}
