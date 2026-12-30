/*
 * What the Bulk edit review shows: the cells to put right, or, when every one is right,
 * the new SKUs and the changes a save would make. Words that look like a slip are asked
 * about first; they can be put right here or kept. Everything typed is shown as plain words.
 *
 * Errors: long lists show the first SHOWN lines and say so; the counts always cover everything.
 */
import { useEffect, useRef } from 'react'
import type { MouseEvent, ReactNode } from 'react'
import { Text } from '@astryxdesign/core/Text'
import { Button } from '@astryxdesign/core/Button'
import type { BulkChange, BulkDoubtGroup, BulkNewSku, BulkProblem, BulkReview, BulkSheetCode } from './bulkSheet'
import { counted } from '../../shared/parts/counted'
import { IN_ERP } from '../../../../../database/erpHost'

/* One object for each press, so putting the same word right twice is said twice. */
export type WordPut = { say: string }
type WordAnswers = {
  onShowCell: (problem: BulkProblem) => void
  onUseWord: (doubt: BulkDoubtGroup, better: string) => void
}

const SHOWN = 200

export function BulkReviewBody({ review, savedWhere, isOutOfDate, notes, code, isBusy, wordPut, onShowCell, onUseWord }: {
  review: BulkReview
  savedWhere: string
  isOutOfDate: boolean
  notes: string[]
  code: BulkSheetCode
  /* the sheet is being checked again, so what is shown is a moment old */
  isBusy: boolean
  /* what the last “Use” did, or null */
  wordPut: WordPut | null
} & WordAnswers) {
  const doubts = code.doubtsByWord(review.doubts)
  const asking = { doubts, isBusy, onShowCell, onUseWord }
  if (isOutOfDate) return <p className="erp-form-problem">The master’s rows were replaced while this sheet was open, so it cannot be saved. Copy what you typed, close the sheet and open Bulk edit again.</p>
  if (review.problems.length > 0) return (
    <div className="erp-bulk-review">
      {wordPut && <WordPutLine wordPut={wordPut} />}
      <Problems problems={review.problems} onShowCell={onShowCell} />
      {doubts.length > 0 && <Doubts {...asking} />}
    </div>
  )
  const hasNothing = review.changes.length + review.added.length === 0
  return (
    <div className="erp-bulk-review">
      {wordPut && <WordPutLine wordPut={wordPut} />}
      {doubts.length > 0 && <Doubts {...asking} />}
      {hasNothing && <Text>Nothing has changed, so there is nothing to save.</Text>}
      {!hasNothing && savedWhere === IN_ERP && <Text color="secondary">Saved in the ERP, for everybody.</Text>}
      {!hasNothing && savedWhere !== IN_ERP && <Text color="secondary">Saved {savedWhere}. {savedWhere === 'on this PC only' ? 'Reload from Supabase' : 'Reloading the page'} replaces it, new SKUs included.</Text>}
      {[...notes, ...review.leftOut].map((note) => <Text key={note} color="secondary">{note}</Text>)}
      {review.added.length > 0 && <NewSkus added={review.added} />}
      {review.changes.length > 0 && <Changes changes={review.changes} skuCount={review.skuCount} code={code} />}
    </div>
  )
}

function Problems({ problems, onShowCell }: { problems: BulkProblem[]; onShowCell: (problem: BulkProblem) => void }) {
  return (
    <>
      <p className="erp-form-problem">Fix {counted(problems.length, 'cell')} first. Nothing is saved until every one is right.</p>
      <ul className="erp-bulk-problems">
        {problems.slice(0, SHOWN).map((problem) => (
          <li key={`${problem.tableId}-${problem.row}-${problem.column}`}>
            <span>{problem.say}</span>
            <Button label="Show the cell" variant="ghost" size="sm" onClick={() => onShowCell(problem)} />
          </li>
        ))}
      </ul>
      <MoreNote total={problems.length} what="problem" />
    </>
  )
}

/* The pressed button goes with its line, so the keyboard is brought here, which also reads it out to someone who cannot see it.
 * The review stays where it was scrolled to: the next word is there. */
function WordPutLine({ wordPut }: { wordPut: WordPut }) {
  const lineRef = useRef<HTMLParagraphElement>(null)
  useEffect(() => lineRef.current?.focus({ preventScroll: true }), [wordPut])
  return <p ref={lineRef} className="erp-bulk-word-put" role="status" tabIndex={-1}>{wordPut.say}</p>
}

function Doubts({ doubts, ...answers }: { doubts: BulkDoubtGroup[]; isBusy: boolean } & WordAnswers) {
  return (
    <section className="erp-bulk-doubts" aria-label="Words to check">
      <Text weight="semibold">Check {counted(doubts.length, 'word')}. A word that is right can stay.</Text>
      <ul className="erp-bulk-problems">
        {doubts.slice(0, SHOWN).map((doubt) => <DoubtLine key={doubt.key} doubt={doubt} {...answers} />)}
      </ul>
      <MoreNote total={doubts.length} what="word" />
    </section>
  )
}

function DoubtLine({ doubt, isBusy, onShowCell, onUseWord }: { doubt: BulkDoubtGroup; isBusy: boolean } & WordAnswers) {
  const { label, words, say, better, cells } = doubt
  /* the next line moves up under the pointer, and the second press of a double click must not answer that one too */
  const useBetter = (event: MouseEvent) => { if (better && event.detail <= 1) onUseWord(doubt, better) }
  return (
    <li>
      <span><strong>{label}: {words}</strong>{cells.length > 1 && ` in ${counted(cells.length, 'cell')}`}. {say}</span>
      <span className="erp-bulk-doubt-buttons">
        {better && <Button label={`Use ${better}`} variant="secondary" size="sm" isDisabled={isBusy} onClick={useBetter} />}
        <Button label="Show the cell" variant="ghost" size="sm" isDisabled={isBusy} onClick={() => onShowCell(cells[0])} />
      </span>
    </li>
  )
}

function NewSkus({ added }: { added: BulkNewSku[] }) {
  return (
    <>
      <Text weight="semibold">{counted(added.length, 'new SKU')} will be added.</Text>
      <ReviewTable headings={['New SKU', 'Filled in']} rows={added.slice(0, SHOWN).map((sku) => ({
        key: sku.code, cells: [sku.code, sku.changes.map((c) => `${c.label}: ${c.after}`).join(' · ')],
      }))} />
      <MoreNote total={added.length} what="new SKU" />
    </>
  )
}

function Changes({ changes, skuCount, code }: { changes: BulkChange[]; skuCount: number; code: BulkSheetCode }) {
  const cleared = changes.filter((c) => c.after === '').length
  return (
    <>
      <Text weight="semibold">{counted(changes.length, 'change')} in {counted(skuCount, 'SKU')}.</Text>
      <Text>{code.changesByColumn(changes).map((c) => `${c.label} ${c.count.toLocaleString('en-IN')}`).join(', ')}.</Text>
      {cleared > 0 && <p className="erp-form-problem">{counted(cleared, 'cell')} will become blank.</p>}
      <ReviewTable headings={['SKU', 'Column', 'Now', 'Will be']} rows={changes.slice(0, SHOWN).map((c) => ({
        key: `${c.code}-${c.key}`, cells: [c.code, c.label, c.before || <Blank key="before" />, c.after || <Blank key="after" />],
      }))} />
      <MoreNote total={changes.length} what="change" />
    </>
  )
}

function ReviewTable({ headings, rows }: { headings: string[]; rows: { key: string; cells: ReactNode[] }[] }) {
  return (
    <div className="erp-platform-grid-wrap">
      <table className="erp-bulk-changes">
        <thead><tr>{headings.map((heading) => <th key={heading} scope="col">{heading}</th>)}</tr></thead>
        <tbody>
          {rows.map((row) => <tr key={row.key}>{row.cells.map((cell, i) => <td key={headings[i]}>{cell}</td>)}</tr>)}
        </tbody>
      </table>
    </div>
  )
}

const Blank = () => <Text color="secondary">blank</Text>

function MoreNote({ total, what }: { total: number; what: string }) {
  return total > SHOWN ? <Text color="secondary">Showing the first {SHOWN} of {counted(total, what)}.</Text> : null
}
