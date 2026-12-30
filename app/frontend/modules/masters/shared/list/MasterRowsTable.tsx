/*
 * The table of a master's rows (Ravi, 21 Dec): pages of 50 so a list as big
 * as the 9,106 SKUs stays quick, a click on a heading sorts by that column,
 * and the picture and code stay in view while the wide table scrolls sideways
 * (on a phone only the code, so the rest can be read). A list whose rows open in the
 * side panel is edited from there; one without a panel keeps an Edit button per row (Ravi, 24 Dec).
 * A cell with nothing to say is blank (Ravi, 23 Dec). Which columns there are, and in
 * what order, comes from columnChoice.ts; the code always stays.
 *
 * Errors: nothing here saves or fails; it only shows the rows it is given.
 */
import { useEffect, useRef, useState } from 'react'
import { Table, useTableGroupedRows, useTableSelection, useTableSelectionState, useTableSortable, useTableSortableState, useTablePagination, useTableStickyColumns } from '@astryxdesign/core/Table'
import { SkuPicture } from '../../sku/pictures/SkuPicture'
import type { PixelWidth, ProportionalWidth, TableColumn, TablePlugin, TableSortState } from '@astryxdesign/core/Table'
import { Badge } from '@astryxdesign/core/Badge'
import { Button } from '@astryxdesign/core/Button'
import { Icon } from '@astryxdesign/core/Icon'
import { CheckIcon, PencilSquareIcon } from '@heroicons/react/24/outline'
import type { Master, MasterField, MasterRow } from '../masterShape'
import { rowNameOf } from '../masterShape'
import { compareCellsFor } from '../masterRules'
import type { SortDirection } from '../masterRules'
import { columnChoices, tableColumnChoices, columnTones, groupStarts, ROW_STATE_COLUMN, valueInColumn } from './columnChoice'
import { groupCounts, groupNameOf, rowsInGroups } from './rowGroups'
import { accessoryDetails, accessoryUse, isMissingDetails } from '../accessories/skuAccessories'
import { otherAccessoriesOf } from '../accessories/skuColumns'
import { useIsPhone } from '../../../../../mobile/PhoneTabBar'
import { ListedOnMarks } from '../../sku/shops/WhereItIs'
import { WebLink } from '../parts/WebLink'
import { wordsInList } from '../accessories/pickLists'

export const ROWS_PER_PAGE = 50

/* One column without a width stretches all the others to thousands of pixels, which left the table looking empty
 * when every column was shown (Ravi, 24 Dec), so a column here cannot be written without one. */
type SizedColumn = TableColumn<MasterRow> & { width: PixelWidth | ProportionalWidth }

/* An Edit button per row; off while the list is still being read, as a change made meanwhile would be lost. */
type RowEditing = { canEdit: boolean; onEdit: (row: MasterRow) => void }

/* `pageResetKey` changes whenever the search, the filters or Active / Inactive change, which takes the table back to page 1. */
export function MasterRowsTable({ master, rows, hiddenColumns, pageResetKey, openId, onOpen, rowEditing, sorting, ticking, changedIds = {} }: {
  master: Master
  rows: MasterRow[]
  hiddenColumns: string[]
  pageResetKey: string
  /* the row shown in the panel beside the table, if any */
  openId?: string
  /* left out where rows have no details to open (the SKU codes page) */
  onOpen?: (row: MasterRow) => void
  /* left out where the side panel does the editing */
  rowEditing?: RowEditing
  /* left out, the table keeps the sort itself */
  sorting?: { sort: TableSortState; onSort: (sort: TableSortState) => void }
  /* a tick box per row; the one in the heading ticks the page */
  ticking?: { ids: Set<string>; onTick: (ids: Set<string>) => void }
  /* rows changed on this PC wear a mark */
  changedIds?: Record<string, unknown>
}) {
  const isPhone = useIsPhone()
  const shownColumns = [...tableColumns(master, onOpen), ...(rowEditing ? [editColumn(rowEditing)] : [])].filter((c) => !hiddenColumns.includes(c.key))
  const columns = isPhone ? codeFirst(master, shownColumns) : shownColumns
  const [paging, setPaging] = useState({ resetKey: pageResetKey, page: 1 })
  /* a new sort starts again from page 1, like a new search */
  const [ownSort, setOwnSort] = useState<TableSortState>([])
  const { sort, onSort } = sorting ?? { sort: ownSort, onSort: setOwnSort }
  const { sortedData: inOrder, sortConfig } = useTableSortableState<MasterRow>({
    data: rows,
    comparators: comparatorsFor(master, sort[0]?.direction ?? 'ascending'),
    sort,
    onSortChange: (next) => {
      onSort(next)
      setPaging({ resetKey: pageResetKey, page: 1 })
    },
  })
  const sortedData = rowsInGroups(master, inOrder)
  const sortable = useTableSortable<MasterRow>(sortConfig)
  const groups = columnGroupsPlugin(groupStarts(master, columns.map((c) => c.key)), columnTones(master))
  const sticky = useTableStickyColumns<MasterRow>({
    startKeys: (isPhone ? [master.fields[0].key] : ['picture', master.fields[0].key]).filter((key) => columns.some((c) => c.key === key)),
    endKeys: rowEditing && !isPhone ? ['edit'] : [],
  })

  const pageCount = Math.max(1, Math.ceil(sortedData.length / ROWS_PER_PAGE))
  const page = paging.resetKey === pageResetKey ? Math.min(paging.page, pageCount) : 1
  const pagination = useTablePagination<MasterRow>({
    page,
    onPageChange: (p) => setPaging({ resetKey: pageResetKey, page: p }),
    totalItems: sortedData.length,
    pageSize: ROWS_PER_PAGE,
    position: pageCount > 1 ? 'below' : 'none',
    align: 'end',
    label: `${master.name} pages`,
  })

  const pageRows = rowsOnPage(sortedData, page)
  const [closedGroups, setClosedGroups] = useState(NO_IDS)
  const countOf = groupCounts(master, sortedData)
  const grouped = useTableGroupedRows<MasterRow>({ data: pageRows, renderGroupHeader: (name) => <span className="erp-group-name">{name} <span>({countOf.get(name)})</span></span>, groupBy: (row) => groupNameOf(master, row), getRowKey: (row) => row.id,
    collapsedGroups: closedGroups, onToggleGroup: (name) => setClosedGroups((closed) => new Set(closed.has(name) ? [...closed].filter((other) => other !== name) : [...closed, name])) })
  /* a row under a closed heading is out of sight, so the tick in the table's heading leaves it alone */
  const rowsInSight = pageRows.filter((row) => !closedGroups.has(groupNameOf(master, row)))
  const ids = ticking?.ids ?? NO_IDS
  const { selectionConfig } = useTableSelectionState<MasterRow>({ data: rowsInSight, idKey: 'id', selectedKeys: ids,
    setSelectedKeys: (next) => ticking?.onTick(typeof next === 'function' ? next(ids) : next) })
  const selection = useTableSelection<MasterRow>({ ...selectionConfig, getRowLabel: (row) => rowNameOf(master, row), hasRowHighlight: false })
  useBackToTop(JSON.stringify([page, sort, pageResetKey]))

  return (
    <Table
      data={master.rowGroups ? grouped.data : pageRows}
      idKey={master.rowGroups ? grouped.idKey : 'id'}
      hasHover
      density="balanced"
      columns={columns}
      rowCount={sortedData.length}
      rowIndexStart={(page - 1) * ROWS_PER_PAGE + 1}
      plugins={{ ...(ticking && { selection }), sortable, sticky, pagination, groups, changed: changedRowPlugin(changedIds), ...(onOpen && { opening: openRowPlugin(openId, onOpen) }), ...(master.rowGroups && { headings: grouped.plugin }) }}
    />
  )
}

const NO_IDS = new Set<string>()

/* Another page or sort starts at its first row, not where the last one was scrolled to. */
function useBackToTop(whatIsShown: string) {
  const shownBefore = useRef(whatIsShown)
  useEffect(() => {
    if (shownBefore.current === whatIsShown) return
    shownBefore.current = whatIsShown
    document.querySelector('.erp-master-table .astryx-table-scroll-wrapper')?.scrollTo({ top: 0 })
  }, [whatIsShown])
}

export function rowsOnPage<T>(rows: T[], page: number): T[] {
  return rows.slice((page - 1) * ROWS_PER_PAGE, page * ROWS_PER_PAGE)
}

/* ==== COLUMNS ==== */

/* Each group of columns in its own colour, its name above its first one, with a line down the table where the group starts (index.css). */
function columnGroupsPlugin(starts: Map<string, string>, tones: Map<string, string>): TablePlugin<MasterRow> {
  const marked = (htmlProps: { className?: string }, name: string) => ({ ...htmlProps, className: `${htmlProps.className ?? ''} erp-group-start`, 'data-group': name })
  return {
    transformHeaderCell: (props, column) => {
      const name = starts.get(column.key)
      const htmlProps = { ...props.htmlProps, 'data-tone': tones.get(column.key) }
      return { ...props, htmlProps: name ? marked(htmlProps, name) : htmlProps }
    },
    transformBodyCell: (props, column) => {
      const name = starts.get(column.key)
      return name ? { ...props, htmlProps: marked(props.htmlProps, name) } : props
    },
  }
}

function changedRowPlugin(changedIds: Record<string, unknown>): TablePlugin<MasterRow> {
  return {
    transformBodyRow: (props, row) => ({ ...props, htmlProps: { ...props.htmlProps, 'data-changed': row.id in changedIds || undefined } }),
  }
}

/* A click anywhere on a row opens it, except on a button or tick box of its own. */
function openRowPlugin(openId: string | undefined, onOpen: (row: MasterRow) => void): TablePlugin<MasterRow> {
  return {
    transformBodyRow: (props, row) => ({
      ...props,
      htmlProps: {
        ...props.htmlProps,
        'data-open': row.id === openId || undefined,
        onClick: (event) => { if (!(event.target as Element).closest('button, a, input, label, .astryx-checkbox-input')) onOpen(row) },
      },
    }),
  }
}

/* Pinning a column pins everything before it too, so on a phone the code goes ahead of the picture and only it stays. */
function codeFirst(master: Master, columns: SizedColumn[]): SizedColumn[] {
  const isCode = (c: SizedColumn) => c.key === master.fields[0].key
  return [...columns.filter(isCode), ...columns.filter((c) => !isCode(c))]
}

/* The picture, the code, then the columns in the order columnChoice.ts gives them. */
function tableColumns(master: Master, onOpen?: (row: MasterRow) => void): SizedColumn[] {
  const chosen = tableColumnChoices(master).map((c) => c.key)
  const byKey = new Map([...specialColumns(master), ...fieldColumns(master), codeColumn(master, onOpen), ...workedColumns(master)].map((c) => [c.key, c]))
  const order = ['picture', master.fields[0].key, ...chosen.filter((key) => key !== 'picture')]
  return order.flatMap((key) => byKey.get(key) ?? [])
}

function fieldColumns(master: Master): SizedColumn[] {
  return master.fields.slice(1).filter((f) => !f.isFormOnly).map((f) => ({
    key: f.key,
    header: f.label,
    width: fieldWidth(master, f),
    align: f.kind === 'number' ? ('end' as const) : undefined,
    sortable: true,
    renderCell: (row: MasterRow) => <FieldCell master={master} field={f} row={row} />,
  }))
}

/* The code opens the row's details, so the keyboard can do what a click on the row does. */
function codeColumn(master: Master, onOpen?: (row: MasterRow) => void): SizedColumn {
  const code = master.fields[0]
  return {
    key: code.key,
    header: code.label,
    width: fieldWidth(master, code),
    sortable: true,
    renderCell: (row: MasterRow) => (onOpen
      ? <button type="button" className="erp-code" onClick={() => onOpen(row)}>{cellText(row.values[code.key]) || rowNameOf(master, row) || 'Open'}</button>
      : <strong>{cellText(row.values[code.key])}</strong>),
  }
}

function workedColumns(master: Master): SizedColumn[] {
  return (master.workedColumns ?? []).map((c) => ({
    key: c.key,
    header: c.label,
    width: c.isWide ? roomFor(WIDE_COLUMN_PX) : columnWidth(c.label),
    sortable: true,
    renderCell: (row: MasterRow) => workedCell(c.value(row), c.unit),
  }))
}

/* The columns that draw more than words. */
function specialColumns(master: Master): SizedColumn[] {
  return [
    ...(master.hasPictures ? [{ key: 'picture', header: 'Image', width: { type: 'pixel' as const, value: PICTURE_COLUMN_PX }, renderCell: (row: MasterRow) => <MainPicture row={row} /> }] : []),
    ...(master.hasAccessories ? [{ key: 'accessories', header: 'Accessories', width: roomFor(ACCESSORIES_COLUMN_PX), sortable: true, renderCell: (row: MasterRow) => <AccessoryList master={master} row={row} /> }] : []),
    ...(master.shops ? [{ key: 'presence', header: 'Platforms', width: columnWidth('Platforms'), renderCell: (row: MasterRow) => <ListedOnMarks row={row} shops={master.shops ?? []} /> }] : []),
    {
      key: ROW_STATE_COLUMN,
      header: 'Active / Inactive',
      width: columnWidth('Active / Inactive'),
      renderCell: (row: MasterRow) => <Badge label={row.isActive ? 'Active' : master.deleting ? 'Deleted' : 'Inactive'} variant={row.isActive ? 'success' : 'neutral'} />,
    },
  ]
}

function editColumn({ canEdit, onEdit }: RowEditing): SizedColumn {
  return {
    key: 'edit',
    header: '',
    width: { type: 'pixel', value: EDIT_COLUMN_PX },
    align: 'end' as const,
    renderCell: (row: MasterRow) => (
      <Button label="Edit" variant="ghost" size="sm" icon={<Icon icon={PencilSquareIcon} size="sm" color="inherit" />} isDisabled={!canEdit} onClick={() => onEdit(row)} />
    ),
  }
}

/* Each sortable column sorts on the stored value (or the worked-out one), not on what the cell draws. */
function comparatorsFor(master: Master, direction: SortDirection): Record<string, (a: MasterRow, b: MasterRow) => number> {
  const keys = [master.fields[0].key, ...columnChoices(master).map((c) => c.key)]
  return Object.fromEntries(keys.map((key) => [key, (a: MasterRow, b: MasterRow) =>
    compareCellsFor(direction, valueInColumn(master, key, a), valueInColumn(master, key, b))]))
}

/* the pinned Edit column fits its button whole */
const EDIT_COLUMN_PX = 120
const PICTURE_COLUMN_PX = 88
const ACCESSORIES_COLUMN_PX = 230
const WIDE_COLUMN_PX = 190
/* fits the longest usual code, such as MAKO-CUST-261102-01, on one line */
const CODE_COLUMN_PX = 186
/* Amazon's ten characters on one line */
const ASIN_COLUMN_PX = 124
/* "Since 26 Sept 2026" beneath a bucket, whole */
const LINE_COLUMN_PX = 144
/* spare room is shared by need, so a short column such as Size never takes as much as Sub category */
const roomFor = (minWidth: number): ProportionalWidth => ({ type: 'proportional', value: minWidth, minWidth })

/* Wide enough for the heading's longest word, so a heading may wrap between words but never inside one. */
const MIN_COLUMN_PX = 64
const PX_PER_LETTER = 8
const COLUMN_PADDING_PX = 32
/* a sortable heading also carries the sort arrow */
const SORT_ARROW_PX = 20
function columnWidth(label: string): ProportionalWidth {
  const longestWord = Math.max(...label.split(' ').map((w) => w.length))
  const minWidth = Math.max(MIN_COLUMN_PX, longestWord * PX_PER_LETTER + COLUMN_PADDING_PX + SORT_ARROW_PX)
  return roomFor(minWidth)
}

function fieldWidth(master: Master, field: MasterField): ProportionalWidth {
  if (field.key === master.codeKey) return roomFor(CODE_COLUMN_PX)
  if (field.key === 'asin') return roomFor(ASIN_COLUMN_PX)
  if (master.cellLines?.[field.key]) return roomFor(LINE_COLUMN_PX)
  return field.isWide ? roomFor(WIDE_COLUMN_PX) : columnWidth(field.label)
}

/* ==== CELLS ==== */

function FieldCell({ master, field, row }: { master: Master; field: MasterField; row: MasterRow }) {
  const value = row.values[field.key]
  const note = master.cellNotes?.[field.key]?.(row)
  const lineBeneath = master.cellLines?.[field.key]?.(row)
  if (field.key === 'brand' && value) return <span className="erp-brand" data-brand={String(value)}>{String(value)}</span>
  if (field.kind === 'yesno') return value === true ? <YesTick /> : null
  if (field.format === 'web') return <WebLink typed={String(value ?? '')} />
  if (field.isList) return <span className="erp-word-chips">{wordsInList(value).map((word) => <span key={word}>{word}</span>)}</span>
  return (
    <span className="erp-master-cell">
      {cellText(value, field.unit)}
      {lineBeneath && <span className="erp-cell-line">{lineBeneath}</span>}
      {note && <Badge label={note} variant="error" />}
    </span>
  )
}

/* The main picture, small; a SKU with none shows an empty frame so the rows stay even. */
function MainPicture({ row }: { row: MasterRow }) {
  const main = row.pictures?.[0]
  if (!main) return <span className="erp-thumb erp-thumb-empty" role="img" aria-label="No picture" />
  return <SkuPicture picture={main} size="small" className="erp-thumb" alt={`${String(row.values.sku ?? '')} main picture`} />
}

/* "Yes" read aloud, a tick on screen; "no" stays empty so the yes rows stand out. */
function YesTick() {
  return (
    <span className="erp-yes-tick" role="img" aria-label="Yes">
      <Icon icon={CheckIcon} size="sm" color="inherit" />
    </span>
  )
}

/* One line per zip, hook and so on: "Zip 20 in · 1 pc". Kinds with a column of their own, such as ruffle, are left to it. */
function AccessoryList({ master, row }: { master: Master; row: MasterRow }) {
  const lines = otherAccessoriesOf(master, row)
  if (lines.length === 0) return null
  return (
    <ul className="erp-accessories">
      {lines.map((line) => (
        <li key={line.id}>
          <strong>{line.kind}</strong>{' '}
          {[accessoryDetails(line), accessoryUse(line)].filter(Boolean).join(' · ')}{' '}
          {isMissingDetails(line) && <Badge label="Details missing" variant="warning" />}
        </li>
      ))}
    </ul>
  )
}

/* a figure takes the column's unit; words already carry their own */
const workedCell = (value: string | number, unit?: string): string => cellText(value, typeof value === 'number' ? unit : undefined)

function cellText(value: string | number | boolean | undefined, unit?: string): string {
  if (value === undefined || value === '') return ''
  return unit ? `${value} ${unit}` : String(value)
}
