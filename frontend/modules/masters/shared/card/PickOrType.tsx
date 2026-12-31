/*
 * A drop-down of our own words that ends in "Others…" (Ravi, 26 Dec: "when selected the user can type what he wants").
 * Others opens a box beneath it for the word. A word that is not on the list, such as one from the old ERP, stands under Others too.
 *
 * Errors: while the word is still to be typed the box holds "Others…" itself, which formRules.ts and skuAccessories.ts refuse to save.
 */
import { useId, useState } from 'react'
import { Selector } from '@astryxdesign/core/Selector'
import { TextInput } from '@astryxdesign/core/TextInput'
import { inSentence } from '../masterShape'
import { OTHERS } from '../accessories/othersWord'

type Status = { type: 'error' | 'warning'; message: string }

/* `offers`: words used before, offered while another one is typed */
export function PickOrType({ label, picks, value, offers = [], isLabelHidden = false, isRequired = false, hasAutoFocus = false, status, onChange }: {
  label: string
  picks: string[]
  value: string
  offers?: string[]
  isLabelHidden?: boolean
  isRequired?: boolean
  hasAutoFocus?: boolean
  status?: Status
  onChange: (value: string) => void
}) {
  /* a word half typed may be on the list for a moment (PP of "PP heavy"), and the box must not close under it */
  const [isTyping, setIsTyping] = useState(false)
  const listId = useId()
  const isOther = isTyping || (value !== '' && !picks.includes(value))
  const pick = (picked: string | null) => {
    setIsTyping(picked === OTHERS)
    /* Others picked again over a word typed before must not wipe that word */
    if (picked === OTHERS && isOther) return
    onChange(picked ?? '')
  }
  const type = (typed: string) => {
    setIsTyping(true)
    onChange(typed === '' ? OTHERS : typed)
  }
  return (
    <div className="erp-pick-or-type">
      <Selector label={label} isLabelHidden={isLabelHidden} options={[...picks, OTHERS]} value={isOther ? OTHERS : value || null} hasClear
        isRequired={isRequired} status={isOther ? undefined : status} onChange={pick} />
      {isOther && (
        <>
          <TextInput ref={(input) => { if (offers.length > 0) input?.setAttribute('list', listId) }} label={`Type the ${inSentence(label)}`} isLabelHidden placeholder="Type it here"
            value={value === OTHERS ? '' : value} hasAutoFocus={hasAutoFocus || isTyping} status={status} onChange={type} />
          {offers.length > 0 && <datalist id={listId}>{offers.map((word) => <option key={word} value={word} />)}</datalist>}
        </>
      )}
    </div>
  )
}
