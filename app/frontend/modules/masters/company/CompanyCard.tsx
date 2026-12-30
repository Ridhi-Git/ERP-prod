/*
 * The company itself, first on the Company details page: its address, contact, tax numbers and web pages, each in a part of its own
 * (Ravi, 26 and 28 Dec). Its shops are the list below.
 *
 * Errors: a change this PC could not keep is said in red by MastersPage, and details that could not be opened are said here and
 * cannot be changed; a detail nobody has filled in says so. Inside the ERP these are the details every purchase order carries,
 * for an admin to change, and the card stays open until the ERP has taken them.
 */
import { useState } from 'react'
import { Button } from '@astryxdesign/core/Button'
import { Heading } from '@astryxdesign/core/Heading'
import { Icon } from '@astryxdesign/core/Icon'
import { Text } from '@astryxdesign/core/Text'
import { useToast } from '@astryxdesign/core/Toast'
import { PencilSquareIcon } from '@heroicons/react/24/outline'
import { COMPANY_PROFILE_ID } from '../../../../database/masters/ownLists'
import { MasterForm } from '../shared/card/MasterForm'
import type { MasterRow } from '../shared/masterShape'
import { blankRow } from '../shared/masterShape'
import type { RowEdit } from '../shared/changes/rowChanges'
import { withEditsOf } from '../shared/changes/rowChanges'
import { browserListNotice } from '../shared/loading/loadNotices'
import type { LoadStatus } from '../shared/loading/useMasterLoader'
import { canOpenBulkEdit } from '../sku/bulk-edit/bulkTables'
import { WebLink } from '../shared/parts/WebLink'
import type { CompanyFact, CompanyPart } from './companyMaster'
import { COMPANY_PROFILE, companyParts, poParts } from './companyMaster'
import { erpHost } from '../../../../database/erpHost'
import { editRefusal, isSavedInErp } from '../../../../database/masters/erpStore'
import { masterInErp } from '../shared/erpMaster'

type Props = { profile: MasterRow | undefined; status: LoadStatus | undefined; onSave: (masterId: string, change: RowEdit) => Promise<boolean> }

export function CompanyCard({ profile = { ...blankRow(COMPANY_PROFILE), id: COMPANY_PROFILE_ID }, status = { isLoading: true }, onSave }: Props) {
  const toast = useToast()
  const [opened, setOpened] = useState<MasterRow | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const isInErp = isSavedInErp(COMPANY_PROFILE_ID)
  const host = erpHost()
  const refusal = host && editRefusal(host.user.rights, COMPANY_PROFILE_ID)
  const master = isInErp ? masterInErp(COMPANY_PROFILE) : COMPANY_PROFILE
  const notice = isInErp ? status.problem : browserListNotice(status)
  const isOpen = canOpenBulkEdit(true, status)
  const save = async (typed: MasterRow) => {
    if (!isInErp) setOpened(null)
    setIsSaving(true)
    /* another tab may have saved other boxes since the card opened */
    const isKept = await onSave(COMPANY_PROFILE_ID, (now) => ({ put: [withEditsOf(opened ?? profile, typed, now[0] ?? profile)], remove: [] }))
    setIsSaving(false)
    if (!isKept) return
    setOpened(null)
    toast({ body: isInErp ? 'Company details saved in the ERP. New purchase orders carry them.' : 'Company details saved on this PC only. The live ERP is not changed.', uniqueID: 'master-save' })
  }

  return (
    <section className="erp-company-card" aria-label="Company">
      <div className="erp-company-top">
        <Heading level={2}>{String(profile.values.name ?? '').trim() || 'Your company'}</Heading>
        <Button label="Edit details" variant="secondary" icon={<Icon icon={PencilSquareIcon} size="sm" color="inherit" />} isDisabled={!isOpen || !!refusal} onClick={() => setOpened(profile)} />
      </div>
      {notice && <Text color="secondary">{notice}</Text>}
      {refusal && <Text color="secondary">{refusal}</Text>}
      {/* blanks are not told until the details are open: they may be on their way, or could not be read */}
      {isOpen && (
        <div className="erp-company-parts">
          {(isInErp ? poParts(profile) : companyParts(profile)).map((part) => <Part key={part.name} {...part} />)}
        </div>
      )}
      <MasterForm master={master} editing={opened} rows={[profile]} isSaving={isSaving} onSave={(row) => void save(row)} onClose={() => setOpened(null)} />
    </section>
  )
}

function Part({ name, facts }: CompanyPart) {
  return (
    <div className="erp-company-part">
      <Heading level={3}>{name}</Heading>
      <dl>
        {facts.map((fact) => (
          <div key={fact.label}>
            <dt>{fact.label}</dt>
            <dd>{fact.text === '' ? <span className="erp-company-blank">Not filled in</span> : <FactWords {...fact} />}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

function FactWords({ text, links }: CompanyFact) {
  if (!links) return <>{text}</>
  return <span className="erp-company-links">{links.map((link) => <span key={link}><WebLink typed={link} /></span>)}</span>
}
