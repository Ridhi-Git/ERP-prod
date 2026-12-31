/*
 * What a filled Excel sheet would do to a list, shown before anything is saved: the new rows, every box that
 * would change, and the lines that cannot be used with their row numbers.
 *
 * Errors: a file that cannot be read or has no known headings says why, and nothing can be saved from it.
 */
import { useEffect, useMemo, useState } from 'react'
import { Text } from '@astryxdesign/core/Text'
import type { Master, MasterRow } from '../masterShape'
import { counted } from '../parts/counted'
import { IN_ERP } from '../../../../../database/erpHost'
import { changeInWords, importPlan } from './excelImport'
import type { ImportPlan, SheetNote } from './excelImport'
import type { RowSave } from '../changes/rowChanges'
import { AskBox, Lines } from '../../sku/sku-codes/SkuCodesDialogs'
import { namedSheetsOfFile } from './spreadsheetFile'
import type { NamedSheet } from './spreadsheetFile'

type Reading = { sheets?: NamedSheet[]; problem?: string }
type Outcome = { plan?: ImportPlan; problem?: string }

export function ImportDialog({ master, rows, file, savedWhere, isKept, onSave, onClose }: {
  master: Master
  rows: MasterRow[]
  file: File
  savedWhere: string
  /* false on a copy of the page that does not keep this list */
  isKept: boolean
  /* `said` counts what is saved: "2 new and 5 changed" */
  onSave: (save: RowSave, said: string) => void
  onClose: () => void
}) {
  const reading = useSheetsOf(file)
  /* worked out again when the rows change, as another tab may save while the review is open */
  const { plan, problem } = useMemo(() => outcomeOf(master, rows, reading), [master, rows, reading])
  const saving = plan?.count ?? ''
  return (
    <AskBox title={`Import ${file.name}`} goLabel={saving ? `Save ${saving}` : 'Nothing to save'} isGoOff={saving === ''}
      onGo={() => plan && onSave(plan.save, saving)} onClose={onClose}>
      {problem && <p className="erp-form-problem" role="alert">{problem}</p>}
      {!plan && !problem && <Text color="secondary">Reading the file…</Text>}
      {plan && <PlanBody master={master} plan={plan} savedWhere={isKept ? savedWhere : `${savedWhere}, until the page is refreshed`} />}
    </AskBox>
  )
}

function PlanBody({ master, plan, savedWhere }: { master: Master; plan: ImportPlan; savedWhere: string }) {
  return (
    <>
      <Text>{`${plan.count || 'Nothing new'}, ${plan.unchanged.toLocaleString('en-IN')} already the same. Blank cells change nothing.${plan.count ? ` Saved ${savedWhere}${savedWhere === IN_ERP ? '' : '; the live ERP is not changed'}.` : ''}`}</Text>
      {plan.unreadColumns.length > 0 && <p className="erp-form-problem">{`Columns that are not read: ${plan.unreadColumns.join('; ')}.`}</p>}
      <SheetNotes title={`${counted(plan.leftOut.length, 'row')} of the sheet cannot be used. Correct the sheet and import it again.`} notes={plan.leftOut} heading="Why" />
      <SheetNotes title="These cells are not used; the rest of their row is:" notes={plan.notUsed} heading="Cells" />
      {plan.changes.length > 0 && <Lines headings={[master.fields[0].label, 'What is saved']} rows={plan.changes.map((change) => [change.name, changeInWords(change)])} />}
    </>
  )
}

function SheetNotes({ title, notes, heading }: { title: string; notes: SheetNote[]; heading: string }) {
  if (notes.length === 0) return null
  return (
    <>
      <p className="erp-form-problem">{title}</p>
      <Lines headings={['Row', heading]} rows={notes.map(({ where, why }) => [where, why])} />
    </>
  )
}

function useSheetsOf(file: File): Reading {
  const [reading, setReading] = useState<Reading>({})
  useEffect(() => {
    let isClosed = false
    const show = (read: Reading) => { if (!isClosed) setReading(read) }
    file.arrayBuffer().then((bytes) => namedSheetsOfFile(new Uint8Array(bytes))).then((sheets) => show({ sheets }), (error: unknown) => show({ problem: problemOf(error) }))
    return () => { isClosed = true }
  }, [file])
  return reading
}

function outcomeOf(master: Master, rows: MasterRow[], { sheets, problem }: Reading): Outcome {
  if (!sheets) return { problem }
  try {
    return { plan: importPlan(master, sheets, rows) }
  } catch (error) {
    return { problem: problemOf(error) }
  }
}

function problemOf(error: unknown): string {
  console.warn('Import from Excel: the file was not used.', error)
  return error instanceof Error ? error.message : 'The file could not be read.'
}
