/*
 * The panel beside a master's table (Ravi, 24 Dec), after Astryx's own "table-filter" page: click a row
 * and it shows here with its picture large, its other sizes, and its facts in the table's groups. The
 * words come from rowDetails.ts. On a narrow screen it lies over the table instead of beside it.
 *
 * Errors: nothing here saves; a picture that cannot be loaded says so in its frame.
 */
import { useEffect, useRef, useState } from 'react'
import { Badge } from '@astryxdesign/core/Badge'
import { Button } from '@astryxdesign/core/Button'
import { Heading } from '@astryxdesign/core/Heading'
import { Icon } from '@astryxdesign/core/Icon'
import { IconButton } from '@astryxdesign/core/IconButton'
import { MetadataList, MetadataListItem } from '@astryxdesign/core/MetadataList'
import { Text } from '@astryxdesign/core/Text'
import { ArrowUturnLeftIcon, DocumentDuplicateIcon, PencilSquareIcon, PhotoIcon, TrashIcon, XMarkIcon } from '@heroicons/react/24/outline'
import { SkuPicture } from '../../sku/pictures/SkuPicture'
import type { Master, MasterRow } from '../masterShape'
import { masterById } from '../../masterList'
import { rowNameOf } from '../masterShape'
import { VENDORS_ID } from '../../../../../database/masters/liveData'
import type { RowLink } from './rowLinks'
import { VendorContact } from '../../vendors/VendorContact'
import { blankLabels, factGroups, sizesOfDesign } from './rowDetails'
import { ListedOnMarks } from '../../sku/shops/WhereItIs'
import { ToolMark } from '../parts/ToolMark'
import { toolLook } from '../parts/toolLook'
import { WebLink } from '../parts/WebLink'

export function RowPanel({ master, row, rows, isOpenedByUser, canEdit, isChanged, isHidden, links, onOpen, onEdit, onCopy, onDelete, onBringBack, onOpenLink, onClose }: {
  master: Master
  row: MasterRow
  rows: MasterRow[]
  /* false for the row the page itself opens with, which must not take the keyboard away */
  isOpenedByUser: boolean
  canEdit: boolean
  /* changed on this PC since the last read */
  isChanged: boolean
  /* the search or filters leave this row out of the table */
  isHidden: boolean
  links: RowLink[]
  onOpen: (row: MasterRow) => void
  onEdit: (row: MasterRow) => void
  /* left out where a copy makes no sense */
  onCopy?: () => void
  /* only where rows are deleted with a button */
  onDelete?: () => void
  onBringBack?: () => void
  onOpenLink: (link: RowLink) => void
  onClose: () => void
}) {
  const code = rowNameOf(master, row)
  const blanks = blankLabels(master, row)
  const whyNoDelete = master.deleting?.whyNot?.(row)
  const whyNotBack = master.firstBoxProblem?.(row, rows)
  const formatOf = new Map(master.fields.map((field) => [field.key, field.format]))

  /* the panel comes after the whole table, so without this the keyboard would pass 50 rows to reach Edit */
  const panel = useRef<HTMLElement>(null)
  useEffect(() => {
    if (isOpenedByUser && !panel.current?.contains(document.activeElement)) panel.current?.focus({ preventScroll: true })
  }, [isOpenedByUser, row.id])

  const close = () => {
    document.querySelector<HTMLElement>('tr[data-open] .erp-code')?.focus({ preventScroll: true })
    onClose()
  }

  return (
    <aside ref={panel} tabIndex={-1} className="erp-panel" aria-label={`Details of ${code}`} onKeyDown={(e) => { if (e.key === 'Escape') close() }}>
      <div className="erp-panel-top">
        <strong className="erp-panel-code">{code}</strong>
        {onCopy && <IconButton label="Make a copy" tooltip="Start a new one from this" size="sm" variant="ghost" icon={<Icon icon={DocumentDuplicateIcon} size="sm" color="inherit" />} isDisabled={!canEdit} onClick={onCopy} />}
        <Button label="Edit" className={toolLook('shipping', false)} icon={<ToolMark icon={PencilSquareIcon} />} isDisabled={!canEdit} onClick={() => onEdit(row)} />
        {row.isActive && onDelete && <Button label="Delete" tooltip={whyNoDelete} size="sm" variant="secondary" icon={<Icon icon={TrashIcon} size="sm" color="inherit" />} isDisabled={!canEdit || whyNoDelete !== undefined} onClick={onDelete} />}
        {!row.isActive && onBringBack && <Button label="Bring back" tooltip={whyNotBack} size="sm" variant="secondary" icon={<Icon icon={ArrowUturnLeftIcon} size="sm" color="inherit" />} isDisabled={!canEdit || whyNotBack !== undefined} onClick={onBringBack} />}
        <IconButton label="Close details" tooltip="Close details" size="sm" variant="ghost" icon={<Icon icon={XMarkIcon} size="sm" color="inherit" />} onClick={close} />
      </div>
      <div className="erp-panel-body" data-lenis-prevent>
        {(!row.isActive || isChanged || isHidden) && (
          <div className="erp-line-buttons">
            {!row.isActive && <Badge label={master.deleting ? 'Deleted' : 'Inactive'} variant="neutral" />}
            {isChanged && <Badge label="Changed on this PC" variant="teal" />}
            {isHidden && <Badge label="Hidden by the search or filters" variant="yellow" />}
          </div>
        )}
        {master.hasPictures && <RowPictures key={row.id} row={row} code={code} />}
        {master.hasPictures && <PanelTitle row={row} />}
        {master.shops && <ListedOnMarks row={row} shops={master.shops} />}
        {master.hasPictures && <DesignSizes sizes={sizesOfDesign(rows, row)} openId={row.id} onOpen={onOpen} />}
        {master.id === VENDORS_ID && <VendorContact row={row} />}
        {links.length > 0 && (
          <div className="erp-line-buttons">
            {links.map((link) => <Button key={link.label} label={link.label} tooltip={`Show in ${masterById(link.masterId)?.name}`} size="sm" className={toolLook('corporate', false)} onClick={() => onOpenLink(link)} />)}
          </div>
        )}
        {factGroups(master, row).map((group) => (
          <section key={group.name} className="erp-panel-group" data-tone={group.tone}>
            <Heading level={3}>{group.name}</Heading>
            <MetadataList label={{ position: 'start', width: 128 }}>
              {group.facts.map((fact) => <MetadataListItem key={fact.key} label={fact.label}>{formatOf.get(fact.key) === 'web' ? <WebLink typed={fact.text} /> : fact.text}</MetadataListItem>)}
            </MetadataList>
          </section>
        ))}
        {blanks.length > 0 && <p className="erp-panel-blanks"><strong>Not filled in</strong> {blanks.join(', ')}</p>}
      </div>
    </aside>
  )
}

/* The design's name and what it is, under its picture. */
function PanelTitle({ row }: { row: MasterRow }) {
  const { colour, brand, subtype, articleType, size } = row.values
  const about = [brand, subtype || articleType, size].filter(Boolean).join(' · ')
  return (
    <div>
      {colour && <Heading level={2}>{String(colour)}</Heading>}
      {about && <Text color="secondary">{about}</Text>}
    </div>
  )
}

function RowPictures({ row, code }: { row: MasterRow; code: string }) {
  const pictures = row.pictures ?? []
  const [chosen, setChosen] = useState(0)
  const [failed, setFailed] = useState<string[]>([])
  const picture = pictures[chosen]
  if (!picture || failed.includes(picture.id)) {
    return (
      <div className="erp-panel-photo erp-panel-no-photo">
        <Icon icon={PhotoIcon} size="lg" color="secondary" />
        <Text color="secondary">{picture ? 'This picture could not be loaded' : 'No picture yet'}</Text>
      </div>
    )
  }
  return (
    <div>
      <SkuPicture picture={picture} size="large" className="erp-panel-photo" alt={`${code}, picture ${chosen + 1}`}
        onMissing={() => setFailed((ids) => [...ids, picture.id])} />
      {pictures.length > 1 && (
        <div className="erp-panel-thumbs">
          {pictures.map((p, i) => (
            <button key={p.id} type="button" aria-label={`Show picture ${i + 1}`} aria-pressed={i === chosen} onClick={() => setChosen(i)}>
              <SkuPicture picture={p} size="small" alt="" />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

/* Two SKUs of a design may share a size, so each button also says its SKU when pointed at. */
function DesignSizes({ sizes, openId, onOpen }: { sizes: MasterRow[]; openId: string; onOpen: (row: MasterRow) => void }) {
  if (sizes.length < 2) return null
  return (
    <section className="erp-panel-group">
      <Heading level={3}>{`${sizes.length} SKUs of this design`}</Heading>
      <div className="erp-panel-sizes">
        {sizes.map((r) => (
          <button key={r.id} type="button" title={`${r.values.sku ?? ''}${r.isActive ? '' : ' (inactive)'}`} data-inactive={!r.isActive || undefined} aria-pressed={r.id === openId} onClick={() => onOpen(r)}>
            {String(r.values.size || r.values.sku)}{!r.isActive && ' (inactive)'}
          </button>
        ))}
      </div>
    </section>
  )
}
