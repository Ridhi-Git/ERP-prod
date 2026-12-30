/*
 * The line at the top of a master's page: a back arrow, the page's name and mark, a few words,
 * and the buttons at the right end. After Astryx's "table-filter" page (Ravi, 24 Dec).
 *
 * Errors: nothing here saves or fails.
 */
import type { ReactNode } from 'react'
import type { IconType } from '@astryxdesign/core/Icon'
import { Heading } from '@astryxdesign/core/Heading'
import { Icon } from '@astryxdesign/core/Icon'
import { IconButton } from '@astryxdesign/core/IconButton'
import { ArrowLeftIcon } from '@heroicons/react/24/outline'

export function MasterHeader({ name, icon, backLabel, onBack, middle, end }: {
  name: string
  icon: IconType
  backLabel: string
  onBack: () => void
  middle: ReactNode
  end: ReactNode
}) {
  return (
    <div className="erp-header">
      <div className="erp-header-name">
        <IconButton label={backLabel} tooltip={backLabel} variant="ghost" icon={<Icon icon={ArrowLeftIcon} size="sm" color="inherit" />} onClick={onBack} />
        <span className="erp-header-mark"><Icon icon={icon} size="md" color="inherit" /></span>
        <Heading level={1}>{name}</Heading>
      </div>
      <div className="erp-header-middle">{middle}</div>
      <div className="erp-header-end">{end}</div>
    </div>
  )
}
