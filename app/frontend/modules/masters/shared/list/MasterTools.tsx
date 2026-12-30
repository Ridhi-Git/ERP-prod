/*
 * The tools above a master's table (Ravi, 21 Dec: the old Master Database bar, "better and
 * modified"). Every master has the Filters panel and the Columns button. The tick lists
 * on the bar and in that panel, its single ticks and the menus of grouped buttons show only when the
 * master's entry in masterList asks for them.
 *
 * Errors: the SKU actions are greyed out without the ERP and say so; templates download straight away.
 */
import { useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { Icon } from '@astryxdesign/core/Icon'
import { Button } from '@astryxdesign/core/Button'
import { Popover } from '@astryxdesign/core/Popover'
import { CheckboxInput } from '@astryxdesign/core/CheckboxInput'
import { FunnelIcon, ViewColumnsIcon, XMarkIcon } from '@heroicons/react/24/outline'
import { RadioList, RadioListItem } from '@astryxdesign/core/RadioList'
import { MultiSelector } from '@astryxdesign/core/MultiSelector'
import { DropdownMenu, DropdownMenuItem } from '@astryxdesign/core/DropdownMenu'
import type { FilterField, Master, MasterAction, MasterRow } from '../masterShape'
import type { ListWindow } from './MasterTable'
import { erpHost } from '../../../../../database/erpHost'
import type { OldTool, SkuActionId } from '../../../../../database/erpHost'
import { isSkuAction, problemOf } from '../../sku/actions/skuActions'
import { useToast } from '@astryxdesign/core/Toast'
import { ArrowTopRightOnSquareIcon } from '@heroicons/react/24/outline'
import { oldToolsFor } from '../oldTools'
import { ToolMark } from '../parts/ToolMark'
import { toolLook } from '../parts/toolLook'
import { downloadFullTemplateForExcel, downloadTemplateForExcel } from '../excel/excelFile'
import { fieldFilterOptions, panelPicksMade, pickedOptions } from './masterFilters'
import type { MasterFilters, Showing } from './masterFilters'
import { tableColumnChoices, hiddenAfterTick, usualColumnsHidden, usuallyHidden } from './columnChoice'

/* ==== FILTERS PANEL ==== */

export type FilterChoices = {
  filters: MasterFilters
  showing: Showing
  onFilters: (filters: MasterFilters) => void
  onShowing: (showing: Showing) => void
}

/* `found` is what the search leaves, for the tick lists to choose from; `shown` is what every filter leaves, for the single ticks to count. */
export type FilterRows = { found: MasterRow[]; shown: MasterRow[] }

/* One "Filters" button; its panel holds Active / Inactive, then the tick lists and the single ticks, these two with how many rows each would keep. */
export function FiltersButton({ master, rows, picks, clearButton }: {
  master: Master
  rows: FilterRows
  picks: FilterChoices
  clearButton: ReactNode
}) {
  const [isOpen, setIsOpen] = useState(false)
  const picked = panelPicksMade(master, picks)
  return (
    <Popover
      isOpen={isOpen}
      onOpenChange={setIsOpen}
      label={`Filter ${master.name}`}
      width={LISTS_PANEL_WIDTH}
      placement="below"
      alignment="end"
      content={
        <div className="erp-filter-panel">
          <RadioList label="Show" orientation="horizontal" value={picks.showing} onChange={(v) => picks.onShowing(v as Showing)}>
            <RadioListItem value="active" label="Active" />
            <RadioListItem value="inactive" label="Inactive" />
            <RadioListItem value="all" label="All" />
          </RadioList>
          {isOpen && <PanelFields master={master} rows={rows.found} filters={picks.filters} onChange={picks.onFilters} />}
          {isOpen && <FilterTicks master={master} rows={rows.shown} filters={picks.filters} onChange={picks.onFilters} />}
          <div className="erp-filter-foot">{clearButton}</div>
        </div>
      }
    >
      <Button label={picked > 0 ? `Filters (${picked})` : 'Filters'} variant="secondary" className={toolLook('shipping', picked > 0)}
        icon={<ToolMark icon={FunnelIcon} />} />
    </Popover>
  )
}

function FilterTicks({ master, rows, filters, onChange }: { master: Master; rows: MasterRow[]; filters: MasterFilters; onChange: (filters: MasterFilters) => void }) {
  const toggle = (id: string, isOn: boolean) =>
    onChange({ ...filters, ticks: isOn ? [...filters.ticks, id] : filters.ticks.filter((t) => t !== id) })
  return (master.filterTicks ?? []).map((group) => (
    <fieldset key={group.name} className="erp-filter-group">
      <legend>{group.name}</legend>
      {group.ticks.map((t) => (
        <div key={t.id} className="erp-filter-tick">
          <CheckboxInput label={t.label} value={filters.ticks.includes(t.id)} onChange={(isOn) => toggle(t.id, isOn)} />
          <FilterCount count={rows.filter(t.matches).length} />
        </div>
      ))}
    </fieldset>
  ))
}

const FilterCount = ({ count }: { count: number }) => <span className="erp-filter-count">{count.toLocaleString('en-IN')}</span>

/* Back to every active row; it stands at the foot of the Filters panel, and beside the page name once something is picked. */
export function ClearFiltersButton({ isDisabled = false, onClear }: { isDisabled?: boolean; onClear: () => void }) {
  return (
    <Button label="Clear filters" tooltip="Clear the search and every filter" variant="secondary" className={toolLook('mis', false)}
      isDisabled={isDisabled} icon={<ToolMark icon={XMarkIcon} />} onClick={onClear} />
  )
}

/* ==== COLUMNS BUTTON ==== */

/* A tick per column to show or hide it; the code column is not offered, it always stays. */
export function ColumnsButton({ master, hidden, onChange }: { master: Master; hidden: string[]; onChange: (hidden: string[]) => void }) {
  const [isOpen, setIsOpen] = useState(false)
  const hiddenByChoice = usualColumnsHidden(master, hidden)
  return (
    <Popover
      isOpen={isOpen}
      onOpenChange={setIsOpen}
      label={`Columns of ${master.name}`}
      width={FILTER_PANEL_WIDTH}
      placement="below"
      alignment="end"
      content={
        <div className="erp-filter-panel">
          <fieldset className="erp-filter-group">
            <legend>Show these columns</legend>
            {tableColumnChoices(master).map((c) => (
              <CheckboxInput key={c.key} label={c.label} value={!hidden.includes(c.key)}
                onChange={(isShown) => onChange(hiddenAfterTick(hidden, c.key, isShown))} />
            ))}
          </fieldset>
          {usuallyHidden(master).length > 0 && (
            <Button label="Back to the usual columns" variant="ghost" size="sm" onClick={() => onChange(usuallyHidden(master))} />
          )}
          <Button label="Show all columns" variant="ghost" size="sm" isDisabled={hidden.length === 0} onClick={() => onChange([])} />
        </div>
      }
    >
      <Button label={hiddenByChoice > 0 ? `Columns (${hiddenByChoice} hidden)` : 'Columns'} variant="secondary" className={toolLook('masters', hiddenByChoice > 0)}
        icon={<ToolMark icon={ViewColumnsIcon} />} />
    </Popover>
  )
}

/* never wider than a phone screen less its margins */
const FILTER_PANEL_WIDTH = 'min(360px, calc(100vw - 32px))'
const LISTS_PANEL_WIDTH = 'min(440px, calc(100vw - 32px))'

/* ==== FIELD FILTERS ==== */

type FieldFiltersProps = { master: Master; rows: MasterRow[]; filters: MasterFilters; onChange: (filters: MasterFilters) => void }

/* The tick lists on the bar itself; the name of each stands inside it. */
export function FieldFilters({ master, ...rest }: FieldFiltersProps) {
  return (master.filterFields ?? []).map((filter) => <FieldFilter key={filter.key} master={master} filter={filter} isLabelHidden {...rest} />)
}

/* The tick lists inside the Filters panel, two beside each other, each under its name. */
function PanelFields({ master, ...rest }: FieldFiltersProps) {
  if (!master.panelFields) return null
  return (
    <div className="erp-filter-lists">
      {master.panelFields.map((filter) => <FieldFilter key={filter.key} master={master} filter={filter} {...rest} />)}
    </div>
  )
}

/* One list to tick several choices in (Ravi, 24 Dec), each with how many rows it would keep. The choices are worked out
 * only while it is open: 14 lists over 9,400 SKUs made every tick wait half a second. */
function FieldFilter({ master, filter, rows, filters, onChange, isLabelHidden = false }: FieldFiltersProps & { filter: FilterField; isLabelHidden?: boolean }) {
  const field = master.fields.find((f) => f.key === filter.key)
  const label = filter.label ?? field?.label ?? filter.key
  const picked = filters.fields[filter.key] ?? []
  const [isOpen, setIsOpen] = useState(false)
  const choices = useMemo(() => (isOpen ? fieldFilterOptions(master, rows, filters, filter.key) : []), [isOpen, master, rows, filters, filter.key])
  const counts = new Map(choices.map((o) => [o.value, o.count]))
  const isTypedField = field !== undefined && !field.choices
  return (
    <MultiSelector label={label} isLabelHidden={isLabelHidden} placeholder={isLabelHidden ? label : 'Any'}
      options={isOpen ? choices : pickedOptions(master, filters, filter.key)} onOpenChange={setIsOpen} value={picked} onChange={(values) => onChange({ ...filters, fields: { ...filters.fields, [filter.key]: values } })}
      hasSearch={isTypedField} searchPlaceholder={`Search ${label.toLowerCase()}`} hasClear emptyText="Nothing to pick with the search and filters chosen"
      formatValue={(items) => (items.length === 1 ? items[0].label : isLabelHidden ? `${label} (${items.length})` : `${items.length} picked`)}
      renderOption={(option) => <span className="erp-filter-option">{option.label ?? option.value}<FilterCount count={counts.get(option.value) ?? 0} /></span>}
      startIcon={<ToolMark icon={filter.icon} />} controlClassName={toolLook(filter.tone, picked.length > 0)} />
  )
}

/* ==== THE OLD SCREEN ==== */

export function OldScreenMenu({ master }: { master: Master }) {
  const toast = useToast()
  const host = erpHost()
  const choices = oldToolsFor(master.id, host)
  if (choices.length === 0) return null
  const open = (tool: OldTool) => host!.openOld!(tool).catch((error: unknown) => {
    console.warn(`The old screen could not be opened for ${tool}.`, error)
    toast({ body: `Not opened. ${problemOf(error)}`, type: 'error', uniqueID: 'old-screen' })
  })
  return (
    <DropdownMenu button={{ label: 'Old screen', icon: <Icon icon={ArrowTopRightOnSquareIcon} size="sm" color="inherit" /> }}>
      {choices.map(({ tool, label }) => <DropdownMenuItem key={tool} label={label} onClick={() => void open(tool)} />)}
    </DropdownMenu>
  )
}

/* ==== MENUS ==== */

/* `canEdit` is false until the rows are up, when a change could not be kept. */
export function MasterMenus({ master, canEdit, onOpen }: { master: Master; canEdit: boolean; onOpen: (window: ListWindow) => void }) {
  const hasSkuActions = erpHost()?.skuAction !== undefined
  const doing: Record<Exclude<MasterAction['does'], SkuActionId>, () => void> = {
    bulkEdit: () => onOpen('bulkEdit'),
    newSheet: () => onOpen('bulkEditNew'),
    template: () => downloadFullTemplateForExcel(master),
    shortTemplate: () => downloadTemplateForExcel(master, master.shortTemplate ?? [], 'short template'),
  }
  const isOpening = (does: string) => does === 'bulkEdit' || does === 'newSheet'
  /* a SKU action opens its own window, which says itself who may write */
  const item = ({ label, icon, does }: MasterAction) => (isSkuAction(does)
    ? <DropdownMenuItem key={label} icon={icon} label={label} description={hasSkuActions ? undefined : 'Works inside the ERP'} isDisabled={!hasSkuActions} onClick={() => onOpen(does)} />
    : <DropdownMenuItem key={label} icon={icon} label={label} isDisabled={isOpening(does) && !canEdit} onClick={doing[does]} />)
  return (
    <>
      {(master.menus ?? []).map((menu) => (
        <DropdownMenu key={menu.label} button={{ label: menu.label, className: 'erp-button-import', icon: <Icon icon={menu.icon} size="sm" color="inherit" /> }}>
          {menu.actions.map(item)}
        </DropdownMenu>
      ))}
    </>
  )
}
