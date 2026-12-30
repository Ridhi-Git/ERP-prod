/*
 * The one bar above a master's table (Ravi, 24 Dec: "merge these two into one"): the
 * name and the buttons, then the search and every filter. It was a title strip, a tab line
 * and a search strip before, which pushed the table half a screen down.
 *
 * A page may put a card of its own first (the company's details): then the list below it has its own name and buttons.
 *
 * Errors: a failed read says so beside the name, with Reload beside it.
 */
import type { ReactNode } from 'react'
import { Heading } from '@astryxdesign/core/Heading'
import { Text } from '@astryxdesign/core/Text'
import { Icon } from '@astryxdesign/core/Icon'
import { Button } from '@astryxdesign/core/Button'
import { Badge } from '@astryxdesign/core/Badge'
import { IconButton } from '@astryxdesign/core/IconButton'
import { PencilIcon, PlusIcon, ArrowDownTrayIcon, ArrowPathIcon, BeakerIcon, SwatchIcon } from '@heroicons/react/24/outline'
import type { Master } from '../masterShape'
import { addButtonLabel, inSentence } from '../masterShape'
import { MasterHeader } from './MasterHeader'
import { ToolMark } from '../parts/ToolMark'
import { toolLook } from '../parts/toolLook'
import { ExcelMenu } from '../excel/ExcelMenu'
import { MasterMenus, OldScreenMenu, ClearFiltersButton, FieldFilters, FiltersButton, ColumnsButton } from './MasterTools'
import { NO_FILTERS, isAnythingPicked } from './masterFilters'
import type { FilterChoices, FilterRows } from './MasterTools'
import { VENDORS_ID } from '../../../../../database/masters/liveData'
import { isKeptHereOnly, isSharedCopy } from '../../../../../database/masters/sharedCopy'
import { isSavedInErp } from '../../../../../database/masters/erpStore'
import { SearchBox } from '../parts/SearchBox'
import { isLiveMaster } from '../loading/useMasterLoader'
import { browserListNotice, loadNotice, reloadTip } from '../loading/loadNotices'
import type { LoadStatus } from '../loading/useMasterLoader'
import type { ListWindow } from './MasterTable'

/* What the person has picked, and what to do when it changes. */
type Picks = FilterChoices & {
  search: string
  onSearch: (search: string) => void
  hiddenColumns: string[]
  onHiddenColumns: (hidden: string[]) => void
}
type Work = { onAdd: () => void; onOpen: (window: ListWindow) => void; onDownload: () => void; onImport: (file: File) => void; onReload: () => void; onBack: () => void }

/* What stands above the list, and what the list is then called. */
export type ListIntro = { card: ReactNode; listName: string; listNote: string }

/* `canEdit` is false until the rows are up: a new one could be neither checked nor kept. `changes`: what was changed here, in words. */
export function MasterBar({ master, rows, hasRows, picks, work, status, canEdit, changes, intro }: {
  master: Master
  intro?: ListIntro
  hasRows: boolean
  rows: FilterRows
  picks: Picks
  work: Work
  status: LoadStatus
  canEdit: boolean
  changes: string
}) {
  const buttons = <MasterButtons master={master} work={work} canEdit={canEdit} />
  return (
    <section className="erp-master-bar" aria-label={`${master.name} tools`}>
      <MasterHeader
        name={master.name}
        icon={master.icon}
        backLabel="All masters"
        onBack={work.onBack}
        middle={<NameNotes master={master} picks={picks} status={status} hasRows={hasRows} changes={changes} work={work} />}
        end={intro ? undefined : buttons}
      />

      {intro?.card}
      {intro && (
        <div className="erp-list-head">
          <div>
            <Heading level={2}>{intro.listName}</Heading>
            <Text color="secondary">{intro.listNote}</Text>
          </div>
          <div className="erp-header-end">{buttons}</div>
        </div>
      )}

      <div className="erp-master-bar-tools">
        <SearchBox className="erp-master-bar-search" label={`Search ${inSentence(master.name)}`} placeholder={master.searchHint ?? 'Search any column'}
          search={picks.search} onSearch={picks.onSearch} />
        <FieldFilters master={master} rows={rows.found} filters={picks.filters} onChange={picks.onFilters} />
        <FiltersButton master={master} rows={rows} picks={picks}
          clearButton={<ClearFiltersButton isDisabled={!isAnythingPicked(picks)} onClear={() => clearPicks(picks)} />} />
        <ColumnsButton master={master} hidden={picks.hiddenColumns} onChange={picks.onHiddenColumns} />
      </div>
    </section>
  )
}

/* Beside the name: Reload or what the master holds, and the way back to every row once something is picked.
 * A list with nothing to read it from again has no Reload: it would only empty what is kept in this browser. */
function NameNotes({ master, picks, status, hasRows, changes, work }: { master: Master; picks: Picks; hasRows: boolean; status: LoadStatus; changes: string; work: Work }) {
  const canReload = isLiveMaster(master) && !isKeptHereOnly(master.id)
  return (
    <div className="erp-name-notes">
      {canReload ? <LiveSource source={{ isCopy: !isSavedInErp(master.id) && (isSharedCopy || master.id === VENDORS_ID), comesWithPage: isSharedCopy, hasRows }} status={status} onReload={work.onReload} /> : <Text color="secondary">{browserListNotice(status) || master.about}</Text>}
      {changes && <Button label={`My changes: ${changes}`} tooltip="See, undo or download what was changed on this PC" variant="secondary" className={toolLook('store', false)}
        icon={<ToolMark icon={PencilIcon} />} onClick={() => work.onOpen('changes')} />}
      {isAnythingPicked(picks) && <ClearFiltersButton onClear={() => clearPicks(picks)} />}
    </div>
  )
}

/* What can be done with the list, the main button last. */
function MasterButtons({ master, work, canEdit }: { master: Master; work: Work; canEdit: boolean }) {
  return (
    <>
      <MasterMenus master={master} canEdit={canEdit} onOpen={work.onOpen} />
      <OldScreenMenu master={master} />
      {master.hasSkuCodes && (
        <Button label="SKU codes" className="erp-button-codes" tooltip="Make every SKU of a colour from its code" icon={<Icon icon={SwatchIcon} size="sm" color="inherit" />}
          isDisabled={!canEdit} onClick={() => work.onOpen('skuCodes')} />
      )}
      {master.hasRecipeGaps && (
        <Button label="Without a BOM" className="erp-button-codes" tooltip="Products that have SKUs but no BOM yet" icon={<Icon icon={BeakerIcon} size="sm" color="inherit" />}
          isDisabled={!canEdit} onClick={() => work.onOpen('recipeGaps')} />
      )}
      {master.hasExcel && (master.takesExcel
        ? <ExcelMenu canEdit={canEdit} onDownload={work.onDownload} onImport={work.onImport} />
        : <Button label="Download for Excel" className="erp-button-excel" icon={<Icon icon={ArrowDownTrayIcon} size="sm" color="inherit" />} onClick={work.onDownload} />
      )}
      {!master.isFromSkus && <Button label={addButtonLabel(master)} variant="primary" icon={<Icon icon={PlusIcon} size="sm" color="inherit" />}
        isDisabled={!canEdit} onClick={work.onAdd} />}
    </>
  )
}

function clearPicks(picks: Picks): void {
  picks.onSearch('')
  picks.onFilters(NO_FILTERS)
  picks.onShowing('active')
}

/* The button that reads the rows again, with words beside it only when something needs saying
 * (Ravi, 24 Dec: the everyday "Read from Supabase" line came off). */
function LiveSource({ source, status, onReload }: { source: { isCopy: boolean; hasRows: boolean; comesWithPage: boolean }; status: LoadStatus; onReload: () => void }) {
  const notice = loadNotice(status, source)
  return (
    <div className="erp-live-line">
      {status.problem && <Badge label="Not read" variant="error" />}
      <IconButton label="Reload" tooltip={reloadTip(status, source)} variant="ghost" size="sm" isDisabled={status.isLoading}
        icon={<Icon icon={ArrowPathIcon} size="sm" color="inherit" />} onClick={onReload} />
      {notice && <span className="erp-live-source">{notice}</span>}
    </div>
  )
}
