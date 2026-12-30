/*
 * SKU codes for a colour (Ravi, 24 Dec: the old ERP's screen brought here, Excel included). Pick the
 * brand, type the colour and its code, see every SKU it gives, and add the new ones to the SKU master.
 * The rules are in skuCodes.ts, the Excel side in skuCodesExcel.ts.
 *
 * Errors: nothing is added or changed without a box that shows it first. New SKUs go through the SKU
 * master's own rows. Base codes typed or uploaded are kept in this browser, or, inside the ERP (30 Dec), saved in its own base code
 * list; a save the ERP refuses is said in red and the card stays. A file that cannot be read says why and changes nothing.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { Text } from '@astryxdesign/core/Text'
import { Icon } from '@astryxdesign/core/Icon'
import { Button } from '@astryxdesign/core/Button'
import { Banner } from '@astryxdesign/core/Banner'
import { EmptyState } from '@astryxdesign/core/EmptyState'
import { TextInput } from '@astryxdesign/core/TextInput'
import { Selector } from '@astryxdesign/core/Selector'
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl'
import { useToast } from '@astryxdesign/core/Toast'
import { ArrowDownTrayIcon, ArrowUpTrayIcon, DocumentArrowDownIcon, MagnifyingGlassIcon, PlusIcon, SwatchIcon } from '@heroicons/react/24/outline'
import type { Master, MasterRow } from '../../shared/masterShape'
import { nextFreeColourCode } from './freeSkus'
import { MasterHeader } from '../../shared/list/MasterHeader'
import { valuesInUse } from '../../shared/masterShape'
import { SKU_BRANDS } from '../shops/shops'
import { MasterForm } from '../../shared/card/MasterForm'
import { MasterRowsTable } from '../../shared/list/MasterRowsTable'
import { ROW_STATE_COLUMN } from '../../shared/list/columnChoice'
import { IN_ERP } from '../../../../../database/erpHost'
import type { RowSave } from '../../shared/changes/rowChanges'
import { browserMasterCache } from '../../../../../database/masters/masterCache'
import { downloadCsv } from '../../shared/excel/excelFile'
import { indiaToday, matchesSearch, searchTextOf, searchWords } from '../../shared/masterRules'
import type { SkuLine } from './skuCodes'
import { BASE_CODES, baseCodesFor, brandsOffered, codeAfterNaming, codeElsewhere, codeOfColour, colourAsKept, colourCodeProblem, isCodeTaken, isOfBrand, isWorkedOut, keptAfterSave, newSkuRows, otherColoursWithCode, skuLinesFor, someOf, wholeSkuFinder } from './skuCodes'
import type { UploadPlan } from './skuCodesExcel'
import { baseCodeProblem, baseCodeTemplate, skuLinesAsCsv, stateText, uploadPlan } from './skuCodesExcel'
import { sheetsOfFile } from '../../shared/excel/spreadsheetFile'
import { NewSkusDialog, UploadDialog } from './SkuCodesDialogs'

type UploadSheets = Parameters<typeof uploadPlan>[0]
type Showing = 'all' | 'new' | 'have' | 'taken'
const codeToUse = (code: string) => (code ? `Use ${code} for this colour.` : 'Type a code no other colour has.')
const COLOURS_OFFERED = 6

export function SkuCodesPanel({ master, skus, savedWhere, inErp, onAdd, onBack }: {
  master: Master
  skus: MasterRow[]
  savedWhere: string
  /* inside the ERP: its base codes, and how they are saved; left out, they are kept in this browser */
  inErp?: ErpBaseCodes
  onAdd: (rows: MasterRow[], colour: string) => void
  onBack: () => void
}) {
  const toast = useToast()
  const { kept, keep, where } = useBaseCodes(inErp, () => toast({ body: 'The browser could not keep this, so it is gone at the next reload. Free some space on this PC and save again.', type: 'error', uniqueID: 'base-code' }))
  const [brand, setBrand] = useState(SKU_BRANDS[0])
  const [typedColour, setTypedColour] = useState('')
  const [typedCode, setTypedCode] = useState<string | null>(null) /* null until someone types one: a known colour's code fills itself in */
  const [search, setSearch] = useState('')
  const [showing, setShowing] = useState<Showing>('all')
  const [editing, setEditing] = useState<MasterRow | 'new' | null>(null)
  const [isAdding, setIsAdding] = useState(false)
  const [upload, setUpload] = useState<{ sheets: UploadSheets; plan: UploadPlan } | null>(null)
  const [uploadProblem, setUploadProblem] = useState('')
  const fileInput = useRef<HTMLInputElement>(null)

  const bases = useMemo(() => baseCodesFor(brand, skus, kept ?? []), [brand, skus, kept])
  const colour = useMemo(() => colourAsKept(typedColour, skus), [typedColour, skus])
  const knownCode = useMemo(() => (colour.isNew || !colour.name ? '' : codeOfColour(colour.name, brand, skus, bases)), [colour, brand, skus, bases])
  const code = (typedCode ?? knownCode).trim()
  const lines = useMemo(() => skuLinesFor({ colour: colour.name, code, brand, skus, bases }), [colour, code, brand, skus, bases])
  const shown = useMemo(() => linesToShow(lines, search, showing), [lines, search, showing])
  const others = useMemo(() => (colourCodeProblem(code) ? [] : otherColoursWithCode(code, colour.name, brand, skus)), [code, colour, brand, skus])
  const isTaken = useMemo(() => colour.name !== '' && !colourCodeProblem(code) && isCodeTaken(code, colour.name, brand, skus), [code, colour, brand, skus])

  /* a colour that has no code yet, or was given another colour's; a colour with a code keeps its own */
  const needsCode = colour.name !== '' && knownCode === '' && (code === '' || others.length > 0)
  const freeCode = useMemo(() => (needsCode ? nextFreeColourCode({ brand, skus, bases }) : ''), [needsCode, brand, skus, bases])

  const elsewhere = useMemo(() => (needsCode ? codeElsewhere(colour.name, brand, skus) : undefined), [needsCode, colour, brand, skus])

  const table = useMemo(() => tableOf(lines), [lines])
  const toAdd = shown.filter((line) => line.state === 'new' && line.sku !== '')
  const newRows = isAdding ? newSkuRows(toAdd, { master, colour: colour.name, brand }) : []
  const canAdd = colour.name !== '' && !colourCodeProblem(code) && !isTaken && toAdd.length > 0

  const pickColour = (name: string) => { setTypedColour(name); setTypedCode(null) }
  const typeColour = (name: string) => { setTypedColour(name); setTypedCode((typed) => codeAfterNaming(name, typed)) }

  const addSkus = () => {
    setIsAdding(false)
    setTypedCode(null) /* the next colour must not start with this one's code */
    onAdd(newRows, colour.name)
  }

  const saveBase = async (row: MasterRow) => {
    const typed = { ...row, values: { ...row.values, brand, base: String(row.values.base).toUpperCase() } }
    const base = typed.values.base
    /* a whole SKU kept as a base code before this was refused can still be taken off the list */
    const wrong = baseCodeProblem(base) ?? (typed.isActive ? wholeSkuFinder(skus, kept ?? [])(base, brand) : undefined)
    if (wrong) return toast({ body: wrong, uniqueID: 'base-code' })
    if (!(await keep((now) => keptAfterSave(now, typed)))) return
    setEditing(null)
    toast({ body: `Base code ${typed.values.base} ${typed.isActive ? 'kept' : inErp ? 'deleted' : 'taken off the list, until it is added again,'} ${where}.`, uniqueID: 'base-code' })
  }

  const readUpload = async (file: File) => {
    setUploadProblem('')
    try {
      const sheets = await sheetsOfFile(new Uint8Array(await file.arrayBuffer()))
      setUpload({ sheets, plan: uploadPlan(sheets, { pickedBrand: brand, skus }, kept ?? []) })
    } catch (error) {
      console.warn('SKU codes: the uploaded file was not used.', error)
      setUploadProblem(error instanceof Error ? error.message : 'The file could not be read.')
    }
  }

  const saveUpload = async ({ sheets, plan }: { sheets: UploadSheets; plan: UploadPlan }) => {
    if (!(await keep((now) => uploadPlan(sheets, { pickedBrand: brand, skus }, now).rows))) return
    setUpload(null)
    toast({ body: `${(plan.added + plan.changed).toLocaleString('en-IN')} base codes kept ${where}.`, uniqueID: 'base-code' })
  }

  /* a worked-out base code has no row of its own yet: saving the card makes one, which then wins */
  const editBase = (row: MasterRow) => setEditing(isWorkedOut(row) ? { ...row, id: '' } : (kept ?? []).find((r) => r.id === row.id) ?? row)
  const exportList = () => downloadCsv(`SKU codes ${colour.name || brand} ${code} ${indiaToday()}.csv`.replace(/\s+/g, ' '), skuLinesAsCsv(shown, { brand, colour: colour.name, code }))

  return (
    <>
      <section className="erp-master-bar" aria-label="SKU codes tools">
        <MasterHeader
          name="SKU codes for a colour"
          icon={SwatchIcon}
          backLabel={master.name}
          onBack={onBack}
          middle={<Text color="secondary">Type the colour and its code to see every SKU it gives, then add the new ones in one go.</Text>}
          end={<>
            <Button label="Base code template" className="erp-button-codes" icon={<Icon icon={DocumentArrowDownIcon} size="sm" color="inherit" />} onClick={() => downloadCsv('Base codes template.csv', baseCodeTemplate())} />
            <Button label="Upload base codes" className="erp-button-import" icon={<Icon icon={ArrowUpTrayIcon} size="sm" color="inherit" />} isDisabled={!kept || inErp?.isRefused} onClick={() => fileInput.current?.click()} />
            <Button label="Download for Excel" className="erp-button-excel" icon={<Icon icon={ArrowDownTrayIcon} size="sm" color="inherit" />} isDisabled={shown.length === 0} onClick={exportList} />
          </>}
        />
          <input ref={fileInput} type="file" accept=".xlsx,.csv" aria-label="Base codes file" hidden
            onChange={(e) => { const file = e.target.files?.[0]; if (file) void readUpload(file); e.target.value = '' }} />
      </section>

      {uploadProblem && <Banner status="error" title="The file was not used" description={uploadProblem} isDismissable onDismiss={() => setUploadProblem('')} />}

      <div className="erp-sku-codes-boxes">
        <Selector label="Brand" options={brandsOffered(skus)} value={brand} onChange={(v) => { if (v) { setBrand(v); setTypedCode(null) } }} />
        <TextInput label="Colour" placeholder="Such as Sage Green" value={typedColour} onChange={typeColour} hasClear />
        <TextInput label="Colour code" placeholder="Such as 327" inputMode="numeric" value={typedCode ?? knownCode} onChange={setTypedCode}
          status={code !== '' && colourCodeProblem(code) ? { type: 'error', message: colourCodeProblem(code) } : undefined} />
        <Button label={addLabel(toAdd.length)} variant="primary" icon={<Icon icon={PlusIcon} size="sm" color="inherit" />} isDisabled={!canAdd} onClick={() => setIsAdding(true)} />
      </div>
      <ColourHint colour={colour} typed={typedColour} skus={skus} onPick={pickColour} />
      {elsewhere && elsewhere.code !== code && (
        <div className="erp-live-line">
          <Text color="secondary">{`${colour.name} already has SKU ${elsewhere.sku}. If ${elsewhere.code} is its colour code, use that.`}</Text>
          <Button label={`Use ${elsewhere.code}`} variant="secondary" size="sm" onClick={() => setTypedCode(elsewhere.code)} />
        </div>
      )}
      {freeCode && (
        <div className="erp-live-line">
          <Text color="secondary">{`${freeCode} is the next free colour code of ${brand}.`}</Text>
          <Button label={`Use ${freeCode}`} variant="secondary" size="sm" onClick={() => setTypedCode(freeCode)} />
        </div>
      )}

      {code !== knownCode && lines.some((line) => line.state === 'hasOther') && (
        <Banner status="warning" title={`${colour.name} already has the code ${knownCode || 'of its other SKUs'}`}
          description={`The products it has are left out, so nothing is in the master twice. Use ${knownCode || 'that code'} for the ones still missing.`} />
      )}

      {others.length > 0 && (
        <Banner status={isTaken ? 'error' : 'warning'} title={`Code ${code} is already used by ${someOf(others)}`}
          description={isTaken ? `No SKUs can be added under it. ${codeToUse(knownCode || freeCode)}` : 'Two colours with one code are hard to tell apart.'} />
      )}

      <div className="erp-master-tools">
        <TextInput label="Search SKU codes" isLabelHidden placeholder="Search any column" startIcon={MagnifyingGlassIcon} value={search} onChange={setSearch} hasClear width={280} />
        <Text color="secondary">{countsText(lines)}</Text>
        <SegmentedControl label="Which SKUs to show" value={showing} onChange={(v) => setShowing(v as Showing)}>
          <SegmentedControlItem value="all" label="All" />
          <SegmentedControlItem value="new" label="New" />
          <SegmentedControlItem value="have" label="In master" />
          <SegmentedControlItem value="taken" label="Not free" />
        </SegmentedControl>
        <Button label="Add a base code" variant="ghost" icon={<Icon icon={PlusIcon} size="sm" color="inherit" />} isDisabled={!kept || inErp?.isRefused} onClick={() => setEditing('new')} />
      </div>

      <div className="erp-master-table">
        {shown.length === 0 ? (
          <EmptyState icon={<Icon icon={SwatchIcon} size="lg" color="secondary" />} headingLevel={2}
            title={bases.length === 0 ? `No base codes for ${brand} yet` : 'No rows match'}
            description={bases.length === 0 ? 'Upload a sheet of base codes, or add them one by one.' : 'Clear the search or show all.'} />
        ) : (
          <MasterRowsTable master={table} rows={shown.map((line) => line.base)} hiddenColumns={[ROW_STATE_COLUMN]}
            pageResetKey={JSON.stringify([brand, search, showing])} rowEditing={{ canEdit: kept !== null && !inErp?.isRefused, onEdit: editBase }} />
        )}
      </div>

      <MasterForm master={inErp ? BASE_CODES_IN_ERP : BASE_CODES} editing={editing} rows={(kept ?? []).filter((row) => row.isActive && isOfBrand(row, brand))} onSave={(row) => void saveBase(row)} onClose={() => setEditing(null)} />
      {isAdding && <NewSkusDialog rows={newRows} lines={toAdd} colour={colour} code={code} savedWhere={savedWhere} onAdd={addSkus} onClose={() => setIsAdding(false)} />}
      {upload && <UploadDialog plan={upload.plan} onSave={() => void saveUpload(upload)} onClose={() => setUpload(null)} />}
    </>
  )
}

/* ==== WHAT THE SCREEN SHOWS ==== */

/* The base code list with the colour's SKU beside each, in the masters' own table. */
function tableOf(lines: SkuLine[]): Master {
  const lineOf = new Map(lines.map((line) => [line.base.id, line]))
  return { ...BASE_CODES, workedColumns: [
    { key: 'sku', label: 'SKU', value: (row) => lineOf.get(row.id)?.sku ?? '' },
    { key: 'inMaster', label: 'In master', value: (row) => { const line = lineOf.get(row.id); return line ? stateText(line) : '' } },
  ] }
}

function linesToShow(lines: SkuLine[], search: string, showing: Showing): SkuLine[] {
  const isNotFree = (line: SkuLine) => line.state === 'taken' || line.state === 'twice' || line.state === 'hasOther'
  return lines
    .filter((line) => showing === 'all' || (line.sku !== '' && (showing === 'taken' ? isNotFree(line) : line.state === showing)))
    .filter((line) => matchesSearch(`${searchTextOf(BASE_CODES, line.base)} ${line.sku}`, search))
}

function countsText(lines: SkuLine[]): string {
  if (lines.every((line) => line.sku === '')) return `${lines.length.toLocaleString('en-IN')} base codes`
  const count = (...states: SkuLine['state'][]) => lines.filter((line) => states.includes(line.state)).length
  const notFree = count('taken', 'twice', 'hasOther')
  return `${count('new')} new, ${count('have')} in the master${notFree > 0 ? `, ${notFree} not free` : ''}`
}

const addLabel = (count: number) => (count === 0 ? 'Add the new SKUs' : `Add ${count.toLocaleString('en-IN')} new SKU${count === 1 ? '' : 's'}`)

/* Whether the typed colour is new, with known colours to pick from while it is being typed. */
function ColourHint({ colour, typed, skus, onPick }: { colour: { name: string; isNew: boolean }; typed: string; skus: MasterRow[]; onPick: (name: string) => void }) {
  const colours = useMemo(() => valuesInUse(skus, 'colour'), [skus])
  const wanted = searchWords(typed)
  if (!wanted) return null
  if (!colour.isNew) return <Text color="secondary">{colour.name} is in the master. SKUs it already has are left as they are.</Text>
  const offered = colours.filter((name) => searchWords(name).includes(wanted)).slice(0, COLOURS_OFFERED)
  return (
    <div className="erp-live-line">
      <Text color="secondary">{`${colour.name} will be a new colour.`}{offered.length > 0 && ' Or did you mean:'}</Text>
      {offered.map((name) => <Button key={name} label={name} variant="ghost" size="sm" onClick={() => onPick(name)} />)}
    </div>
  )
}

/* ==== THE BASE CODES: THE ERP'S, OR KEPT IN THIS BROWSER ==== */

type ErpBaseCodes = { rows: MasterRow[] | undefined; isRefused: boolean; save: (save: RowSave) => Promise<boolean> }
type BaseCodes = { kept: MasterRow[] | null; keep: (change: (rows: MasterRow[]) => MasterRow[]) => Promise<boolean>; where: string }

/* the old screen lets a base code's letters be corrected, which a `codeKey` box of an ERP row would not */
const BASE_CODES_IN_ERP: Master = { ...BASE_CODES, codeKey: undefined, rowKeyOf: (row) => String(row.values.base ?? '').trim().toLowerCase() }

function useBaseCodes(inErp: ErpBaseCodes | undefined, onNotKept: () => void): BaseCodes {
  const browser = useKeptBaseCodes(!inErp, onNotKept)
  if (!inErp) return { ...browser, where: 'in this browser only' }
  const kept = inErp.rows ?? null
  /* only the rows that differ go to the ERP */
  const keep = (change: (rows: MasterRow[]) => MasterRow[]) => inErp.save({ put: change(kept ?? []).filter((row) => !kept?.includes(row)), remove: [] })
  return { kept, keep, where: IN_ERP }
}

/* null until the kept list is up, so nothing typed before that can replace it. A save changes the list as it is stored by then,
 * so two open tabs add to each other's codes: these are written down nowhere else. */
function useKeptBaseCodes(isUsed: boolean, onNotKept: () => void): Omit<BaseCodes, 'where'> {
  const [kept, setKept] = useState<MasterRow[] | null>(null)
  useEffect(() => {
    if (!isUsed) return
    let isGone = false
    browserMasterCache.read(BASE_CODES.id).then((saved) => { if (!isGone) setKept(saved?.rows ?? []) })
      /* the list stays closed: an empty one saved over it would lose every base code */
      .catch((error: unknown) => console.warn('SKU codes: the base codes kept on this PC could not be read. Open the page again.', error))
    return () => { isGone = true }
  }, [isUsed])
  const keep = (change: (rows: MasterRow[]) => MasterRow[]) => {
    browserMasterCache.update(BASE_CODES.id, (stored) => ({ rows: change(stored?.rows ?? []), loadedAt: new Date().toISOString() }))
      .then((saved) => setKept(saved.rows))
      .catch((error: unknown) => {
        console.warn('SKU codes: the base codes could not be kept on this PC.', error)
        setKept((now) => change(now ?? []))
        onNotKept()
      })
    /* shown at once, as before; a list this PC could not keep says so itself */
    return Promise.resolve(true)
  }
  return { kept, keep }
}
