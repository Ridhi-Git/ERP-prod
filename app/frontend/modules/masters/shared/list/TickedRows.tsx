/*
 * What can be done with the ticked rows together (Ravi, 24 Dec: "more actionable"). The strip is
 * there only while something is ticked. The rules of such a change are in manyRows.ts.
 *
 * Errors: a value the box cannot take says so under it, and nothing is changed.
 */
import { useState } from 'react'
import { Button } from '@astryxdesign/core/Button'
import { Icon } from '@astryxdesign/core/Icon'
import { Selector } from '@astryxdesign/core/Selector'
import { Text } from '@astryxdesign/core/Text'
import { ArrowDownTrayIcon, NoSymbolIcon, CheckCircleIcon, PencilSquareIcon, TableCellsIcon } from '@heroicons/react/24/outline'
import type { Master, MasterField, MasterRow } from '../masterShape'
import { boxLabelOf } from '../masterShape'
import { AskDialog } from '../parts/AskDialog'
import { FieldInput } from '../card/FieldInput'
import type { FieldValue } from '../card/FieldInput'
import { boxesForMany, manyRowsProblem, manyRowsText, withBoxOnMany, withStateOnMany } from './manyRows'
import { UNREAD_DATE } from '../card/formRules'
import type { RowSave } from '../changes/rowChanges'

export function TickedRows({ master, ticked, shownCount, canEdit, onTickAll, onUntick, onSave, onBulkEdit, onDownload }: {
  master: Master
  ticked: MasterRow[]
  shownCount: number
  canEdit: boolean
  onTickAll: () => void
  onUntick: () => void
  onSave: (save: RowSave, said: string) => void
  /* left out where a list has no Bulk edit */
  onBulkEdit?: () => void
  onDownload: () => void
}) {
  const [isChanging, setIsChanging] = useState(false)
  if (ticked.length === 0) return null
  /* a list with no box that many rows can share, such as the shops, has no Change a column; one with a Delete button asks there */
  const hasSharedBox = boxesForMany(master, ticked).length > 0
  const willBeActive = ticked.every((row) => !row.isActive)
  const changeState = () => onSave(withStateOnMany(ticked, willBeActive), willBeActive ? 'Made active' : 'Made inactive')
  return (
    <section className="erp-ticked" aria-label="Ticked rows">
      <strong role="status">{ticked.length.toLocaleString('en-IN')} ticked</strong>
      {ticked.length < shownCount && <Button label={`Tick all ${shownCount.toLocaleString('en-IN')}`} variant="ghost" size="sm" onClick={onTickAll} />}
      <Button label="Untick" variant="ghost" size="sm" onClick={onUntick} />
      <span className="erp-ticked-work">
        {hasSharedBox && <Button label="Change a column" variant="primary" size="sm" icon={<Icon icon={PencilSquareIcon} size="sm" color="inherit" />} isDisabled={!canEdit} onClick={() => setIsChanging(true)} />}
        {onBulkEdit && <Button label="Bulk edit these" className="erp-button-import" size="sm" icon={<Icon icon={TableCellsIcon} size="sm" color="inherit" />} isDisabled={!canEdit} onClick={onBulkEdit} />}
        {!master.deleting && !master.hasNoState && <Button label={willBeActive ? 'Make active' : 'Make inactive'} className="erp-button-codes" size="sm"
          icon={<Icon icon={willBeActive ? CheckCircleIcon : NoSymbolIcon} size="sm" color="inherit" />} isDisabled={!canEdit} onClick={changeState} />}
        <Button label="Download these" className="erp-button-excel" size="sm" icon={<Icon icon={ArrowDownTrayIcon} size="sm" color="inherit" />} onClick={onDownload} />
      </span>
      {isChanging && <ChangeColumnDialog master={master} rows={ticked} onClose={() => setIsChanging(false)}
        onSave={(save, said) => { setIsChanging(false); onSave(save, said) }} />}
    </section>
  )
}

function ChangeColumnDialog({ master, rows, onSave, onClose }: { master: Master; rows: MasterRow[]; onSave: (save: RowSave, said: string) => void; onClose: () => void }) {
  const fields = boxesForMany(master, rows)
  const [field, setField] = useState<MasterField | undefined>()
  const [value, setValue] = useState<FieldValue>('')
  const [problem, setProblem] = useState<string | undefined>()
  const [isUnread, setIsUnread] = useState(false) /* the date box holds words it cannot read */
  const wrongNow = field && (isUnread ? UNREAD_DATE : manyRowsProblem(field, value))
  const pick = (label: string | null) => {
    const picked = fields.find((f) => boxLabelOf(f) === label)
    setField(picked)
    setValue(picked?.kind === 'yesno' ? false : '')
    setProblem(undefined)
    setIsUnread(false)
  }
  const go = () => {
    if (!field) return
    if (wrongNow) return setProblem(wrongNow)
    onSave(withBoxOnMany(rows, field, value), `Changed ${boxLabelOf(field)}`)
  }
  const isPointless = !field || (!wrongNow && withBoxOnMany(rows, field, value).put.length === 0)
  return (
    <AskDialog title={`Change ${rows.length.toLocaleString('en-IN')} ${rows.length === 1 ? 'row' : 'rows'}`} isOpen backLabel="Cancel" onBack={onClose}
      goLabel="Change" isGoOff={isPointless} onGo={go}>
      <div className="erp-change-column">
        <Selector label="Column" options={fields.map(boxLabelOf)} value={field ? boxLabelOf(field) : null} hasClear onChange={pick} />
        {field && <FieldInput key={field.key} field={field} value={value} error={problem} onChange={(typed) => { setValue(typed); setProblem(undefined) }}
          onUnreadChange={(unread) => { setIsUnread(unread); setProblem(undefined) }} />}
        {field && !wrongNow && <Text color="secondary">{manyRowsText(rows, field, value)}{value === '' ? ' The box is left blank.' : ''}</Text>}
      </div>
    </AskDialog>
  )
}
