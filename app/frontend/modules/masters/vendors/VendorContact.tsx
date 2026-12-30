/*
 * Reach a vendor from the side panel (24 Dec): call, WhatsApp or email, and the details ready to paste
 * on a bill or challan. Nothing is sent from here: each opens the phone's or PC's own app.
 *
 * Errors: a detail that is not filled in has no button; a copy the browser refuses is said so.
 */
import { Button } from '@astryxdesign/core/Button'
import { useToast } from '@astryxdesign/core/Toast'
import type { MasterRow } from '../shared/masterShape'
import { firstEmailIn, mobileIn, numberToCall } from '../shared/card/boxFormats'
import { toolLook } from '../shared/parts/toolLook'

export function VendorContact({ row }: { row: MasterRow }) {
  const toast = useToast()
  const said = (key: string) => String(row.values[key] ?? '').trim()
  const callNumber = numberToCall(said('phone'))
  const mobile = mobileIn(said('phone'))
  const email = firstEmailIn(said('email'))

  const copyDetails = async () => {
    const place = [said('address'), said('city'), said('state'), said('pincode')].filter(Boolean).join(', ')
    const lines = [said('name'), place, said('gstin') && `GSTIN ${said('gstin')}`, said('phone') && `Phone ${said('phone')}`].filter(Boolean)
    try {
      await navigator.clipboard.writeText(lines.join('\n'))
      toast({ body: 'Copied. Paste it where you need it.', uniqueID: 'vendor-copy' })
    } catch (error) {
      console.warn('Vendors: the details could not be copied.', error)
      toast({ body: 'The browser did not allow copying. Select the words and press Ctrl+C.', type: 'error', uniqueID: 'vendor-copy' })
    }
  }

  return (
    <div className="erp-line-buttons">
      {callNumber && <Button label="Call" size="sm" className={toolLook('store', false)} href={`tel:+91${callNumber}`} />}
      {mobile && <Button label="WhatsApp" tooltip="Opens WhatsApp with this number" size="sm" className={toolLook('store', false)} href={`https://wa.me/91${mobile}`} target="_blank" rel="noreferrer" />}
      {email && <Button label="Email" size="sm" className={toolLook('shipping', false)} href={`mailto:${encodeURIComponent(email).replace('%40', '@')}`} />}
      <Button label="Copy details" size="sm" className={toolLook('corporate', false)} onClick={() => void copyDetails()} />
    </div>
  )
}
