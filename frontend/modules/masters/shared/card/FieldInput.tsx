/*
 * One box of a master, drawn by what it holds: a switch, a list, a date or typed words.
 * The add/edit card and "Change a column" of many rows both use it.
 */
import type { ComponentProps } from 'react'
import { TextInput } from '@astryxdesign/core/TextInput'
import { TextArea } from '@astryxdesign/core/TextArea'
import { Switch } from '@astryxdesign/core/Switch'
import { Selector } from '@astryxdesign/core/Selector'
import { DateInput } from '@astryxdesign/core/DateInput'
import type { MasterField } from '../masterShape'
import { boxLabelOf } from '../masterShape'
import { PickOrType } from './PickOrType'

export type FieldValue = string | number | boolean

/* `note` is a quiet word that never stops a save; `fixedWhy` says why the box cannot be typed over.
 * `offers` are words to pick from; another word can still be typed.
 * A date box keeps words it cannot read to itself: `onUnreadChange` says when it holds some, so they are not dropped on a save. */
export function FieldInput({ field, value, isRequired = false, hasAutoFocus = false, error, note, offers = [], fixedWhy, onChange, onUnreadChange }: {
  field: MasterField
  value: FieldValue | undefined
  isRequired?: boolean
  hasAutoFocus?: boolean
  error?: string
  note?: string
  offers?: string[]
  fixedWhy?: string
  onChange: (value: FieldValue) => void
  onUnreadChange?: (isUnread: boolean) => void
}) {
  const status = error ? { type: 'error' as const, message: error } : note ? { type: 'warning' as const, message: note } : undefined
  if (field.kind === 'yesno') {
    return <Switch label={field.label} value={value === true} onChange={onChange} />
  }
  if (field.kind === 'choice') {
    return (
      <Selector label={field.label} options={optionsOf(field, value)} value={value ? String(value) : null} hasClear isRequired={isRequired}
        status={status} onChange={(v) => onChange(v ?? '')} />
    )
  }
  if (field.kind === 'date') {
    return (
      <DateInput label={field.label} value={asIsoDate(value)} status={status} onChange={(v) => onChange(v ?? '')}
        onEntryErrorChange={(unread) => onUnreadChange?.(unread !== null)} />
    )
  }
  if (field.picks && fixedWhy === undefined) {
    return <PickOrType label={field.label} picks={field.picks} value={String(value ?? '')} offers={offers} isRequired={isRequired} hasAutoFocus={hasAutoFocus} status={status} onChange={onChange} />
  }
  if (field.isLong) {
    return <TextArea label={field.label} value={String(value ?? '')} description={field.hint} status={status} onChange={onChange} />
  }
  const listId = `words-${field.key}`
  return (
    <>
      <TextInput ref={(input) => { if (offers.length > 0) input?.setAttribute('list', listId) }} label={boxLabelOf(field)} value={String(value ?? '')} isRequired={isRequired} hasAutoFocus={hasAutoFocus}
        isReadOnly={fixedWhy !== undefined} description={fixedWhy ?? field.hint} inputMode={field.kind === 'number' ? 'decimal' : undefined} status={status} onChange={onChange} />
      {offers.length > 0 && <datalist id={listId}>{offers.map((word) => <option key={word} value={word} />)}</datalist>}
    </>
  )
}

/* a word the ERP holds that is not in the list, such as another brand, still shows instead of an empty box */
function optionsOf(field: MasterField, value: FieldValue | undefined): string[] {
  const choices = field.choices ?? []
  return value && !choices.includes(String(value)) ? [String(value), ...choices] : choices
}

type IsoDate = NonNullable<ComponentProps<typeof DateInput>['value']>
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

/* Dates are kept as YYYY-MM-DD; anything else shows as an empty date box. */
function asIsoDate(value: FieldValue | undefined): IsoDate | undefined {
  return typeof value === 'string' && ISO_DATE.test(value) ? (value as IsoDate) : undefined
}
