/*
 * The window of one SKU action inside the ERP (Ravi, 30 Dec). Every action works the same way: the ERP says what it would do, the
 * person reads it, and only the button writes. The list is then read again.
 *
 * Errors: a read or a write the ERP refuses is said in red with its own words, and the window stays open.
 */
import { useEffect, useRef, useState } from 'react'
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog'
import { Layout, LayoutContent, LayoutFooter, HStack } from '@astryxdesign/core/Layout'
import { Button } from '@astryxdesign/core/Button'
import { CheckboxInput } from '@astryxdesign/core/CheckboxInput'
import { TextInput } from '@astryxdesign/core/TextInput'
import { erpHost } from '../../../../../database/erpHost'
import type { SkuActionAnswer, SkuActionAsk, SkuActionDone, SkuActionId, SkuTable } from '../../../../../database/erpHost'
import { downloadCsv } from '../../shared/excel/excelFile'
import { WebLink } from '../../shared/parts/WebLink'
import { pictureLinkProblem } from '../pictures/pictures'
import { problemOf, rowsMatching, ROWS_SHOWN, RENAME_HEAD, sheetOfFile, sheetOfPair, SKU_ACTION_TITLES, tableAsCsv } from './skuActions'

const WIDTH = 'min(960px, calc(100vw - 24px))'

type Props = { id: SkuActionId; skus: string[]; onClose: () => void; onSaved: () => void }

export function SkuActionDialog({ id, skus, onClose, onSaved }: Props) {
  const { answer, done, problem, isBusy, ask, run } = useSkuAction(id, skus, onSaved)
  const [isFixing, setIsFixing] = useState(false)
  const title = SKU_ACTION_TITLES[id]
  const table = done?.table ?? answer?.table
  const fix = (isOn: boolean) => { setIsFixing(isOn); ask({ fix: isOn }) }
  return (
    <Dialog isOpen onOpenChange={(open) => !open && !isBusy && onClose()} purpose="form" width={WIDTH}>
      <Layout
        header={<DialogHeader title={title} onOpenChange={(open) => !open && !isBusy && onClose()} hasDivider />}
        content={
          <LayoutContent>
            <div className="erp-change-column">
              {id === 'changeSku' && !done && <RenameBoxes isBusy={isBusy} onSheet={(sheet) => ask({ sheet })} onProblem={(error) => ask({ error })} />}
              {answer?.notes.map((note) => <p key={note}>{note}</p>)}
              {answer?.tick && !done && <CheckboxInput label={answer.tick} value={isFixing} onChange={fix} />}
              {problem && <p className="erp-form-problem" role="alert">{problem}</p>}
              <p role="status">{isBusy ? 'Working…' : done?.said}</p>
              {table && <ActionTable table={table} fileName={title} />}
              {answer?.also && <Button label={`Download ${answer.also.label}`} variant="secondary" onClick={() => downloadCsv(`${answer.also!.label}.csv`, tableAsCsv(answer.also!.table))} />}
            </div>
          </LayoutContent>
        }
        footer={
          <LayoutFooter>
            <HStack gap={2} hAlign="end">
              <Button label="Close" variant="secondary" isDisabled={isBusy} onClick={onClose} />
              {answer?.go && !done && <Button label={answer.go.label} variant="primary" isDisabled={isBusy} onClick={run} />}
            </HStack>
          </LayoutFooter>
        }
      />
    </Dialog>
  )
}

type NewAsk = Partial<SkuActionAsk> & { error?: unknown }

/* Change SKU waits for the codes; every other action asks the ERP as the window opens. */
function useSkuAction(id: SkuActionId, skus: string[], onSaved: () => void) {
  const [answer, setAnswer] = useState<SkuActionAnswer>()
  const [done, setDone] = useState<SkuActionDone>()
  const [problem, setProblem] = useState('')
  const [isBusy, setIsBusy] = useState(false)
  const latest = useRef(0)
  const pressed = useRef(false)

  const work = async (job: () => Promise<void>) => {
    setIsBusy(true)
    setProblem('')
    try {
      await job()
    } catch (error) {
      setProblem(problemOf(error))
    }
    setIsBusy(false)
  }
  const ask = ({ error, ...more }: NewAsk) => {
    const turn = ++latest.current
    setAnswer(undefined)
    setDone(undefined)
    if (error !== undefined) return setProblem(problemOf(error))
    void work(async () => {
      const said = await erpHost()!.skuAction!(id, { skus, ...more })
      if (turn === latest.current) setAnswer(said)
    })
  }
  /* a second press while the first is on its way does nothing */
  const run = () => {
    const go = answer?.go
    if (!go || pressed.current) return
    pressed.current = true
    void work(async () => {
      setDone(await go.run())
      onSaved()
    }).then(() => { pressed.current = false })
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- once, as the window opens, with the rows that were on screen then
  useEffect(() => { queueMicrotask(() => ask({})) }, [])
  return { answer, done, problem, isBusy, ask, run }
}

/* one change typed, or many from a file */
function RenameBoxes({ isBusy, onSheet, onProblem }: { isBusy: boolean; onSheet: (sheet: string[][]) => void; onProblem: (error: unknown) => void }) {
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const file = useRef<HTMLInputElement>(null)
  const pick = (chosen: File | undefined) => {
    if (chosen) void sheetOfFile(chosen).then(onSheet, onProblem)
    if (file.current) file.current.value = ''
  }
  return (
    <>
      <TextInput label={RENAME_HEAD[0]} value={from} onChange={setFrom} />
      <TextInput label={RENAME_HEAD[1]} value={to} onChange={setTo} />
      <HStack gap={2}>
        <Button label="Check this change" variant="primary" isDisabled={isBusy || !from.trim() || !to.trim()} onClick={() => onSheet(sheetOfPair(from, to))} />
        <Button label="Change many from a file" variant="secondary" isDisabled={isBusy} onClick={() => file.current?.click()} />
        <Button label="Download the file's shape" variant="ghost" onClick={() => downloadCsv('Change SKU.csv', tableAsCsv({ head: RENAME_HEAD, rows: [] }))} />
      </HStack>
      <input ref={file} type="file" accept=".csv,.xlsx" hidden aria-label="File of old and new SKUs" onChange={(e) => pick(e.target.files?.[0])} />
    </>
  )
}

function ActionTable({ table, fileName }: { table: SkuTable; fileName: string }) {
  const [typed, setTyped] = useState('')
  const found = rowsMatching(table, typed)
  return (
    <>
      <HStack gap={2} vAlign="end">
        <TextInput label="Search these rows" value={typed} onChange={setTyped} />
        <Button label="Download for Excel" className="erp-button-excel" onClick={() => downloadCsv(`${fileName}.csv`, tableAsCsv(table))} />
      </HStack>
      <div className="erp-action-table">
        <table>
          <thead><tr>{table.head.map((head) => <th key={head} scope="col">{head}</th>)}</tr></thead>
          <tbody>
            {found.slice(0, ROWS_SHOWN).map((row, i) => (
              <tr key={i}>{row.map((cell, j) => <td key={j}><Cell words={cell} /></td>)}</tr>
            ))}
          </tbody>
        </table>
      </div>
      {found.length > ROWS_SHOWN && <p>{`Showing ${ROWS_SHOWN} of ${found.length.toLocaleString('en-IN')}. Search, or download them all.`}</p>}
    </>
  )
}

/* only a web link becomes a link; anything else from the ERP stays words */
const Cell = ({ words }: { words: string }) => (pictureLinkProblem(words) ? words : <WebLink typed={words} />)
