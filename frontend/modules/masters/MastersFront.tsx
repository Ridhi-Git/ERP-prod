/*
 * The front page of Masters (Ravi, 24 Dec: "more actionable"): every list as a card, one search
 * over all of them, and under it what needs doing, each line opening its rows. It was cards on mostly
 * empty space before. What counts as a job is decided in masterChecks.ts.
 *
 * Errors: a list this PC has not opened yet, or cannot open, has no jobs here, and says so.
 */
import { useMemo, useState } from 'react'
import type { CSSProperties } from 'react'
import { Heading } from '@astryxdesign/core/Heading'
import { Text } from '@astryxdesign/core/Text'
import { Icon } from '@astryxdesign/core/Icon'
import { Button } from '@astryxdesign/core/Button'
import { ChevronRightIcon, PlusIcon } from '@heroicons/react/24/outline'
import { BlockMotif } from '../../shared/blocks/BlockMotif'
import type { Master, MasterRow } from './shared/masterShape'
import { addButtonLabel, rowNameOf } from './shared/masterShape'
import { allMasters, masterGroups } from './masterList'
import { toDoList } from './shared/masterChecks'
import type { KnownLists, ToDo } from './shared/masterChecks'
import { NO_FILTERS, rowsToShow } from './shared/list/masterFilters'
import type { OpenList } from './MastersPage'
import { changeCountText, changesToTell } from './shared/changes/rowChanges'
import { SearchBox } from './shared/parts/SearchBox'
import { isKeptHereOnly } from '../../../database/masters/sharedCopy'
import { toolLook } from './shared/parts/toolLook'
import type { LoadStatus, MasterLists } from './shared/loading/useMasterLoader'

type Props = { lists: MasterLists; known: KnownLists; statusById: Record<string, LoadStatus>; idsWithoutCopy: string[]; onOpenList: OpenList }

export function MastersFront({ lists, known, statusById, idsWithoutCopy, onOpenList }: Props) {
  const [search, setSearch] = useState('')
  const isSearching = search.trim() !== ''
  return (
    <div className="erp-masters">
      <header className="erp-front-head">
        <Heading level={1}>Masters</Heading>
        <SearchBox className="erp-front-search" label="Search all lists" placeholder="Search all lists: a SKU, fabric, vendor…" search={search} onSearch={setSearch} />
      </header>
      <div className="erp-front-lists">
        {allMasters().map((master) => <ListCard key={master.id} master={master} lists={lists} onOpenList={onOpenList} />)}
      </div>
      {isSearching ? <FoundRows search={search} known={known} onOpenList={onOpenList} /> : <Jobs known={known} onOpenList={onOpenList} />}
      <ListsNotHere lists={lists} statusById={statusById} idsWithoutCopy={idsWithoutCopy} />
    </div>
  )
}

const toneOfGroup = (id: string): string | undefined => masterGroups().find((group) => group.masters.some((master) => master.id === id))?.tone
/* the recipes stand beside the SKUs, so they wear a colour of their own */
const toneOf = (master: Master): string => (master.id === 'recipe' ? 'shipping' : toneOfGroup(master.id) ?? 'masters')

function toneStyle(master: Master): CSSProperties {
  const tone = toneOf(master)
  return { '--tile-soft': `var(--erp-${tone}-soft)`, '--tile-soft-2': `var(--erp-${tone}-soft-2)`, '--tile-ink': `var(--erp-${tone}-ink)` } as CSSProperties
}

/* ==== THE FOUR LISTS ==== */

function ListCard({ master, lists, onOpenList }: { master: Master; lists: MasterLists; onOpenList: OpenList }) {
  const list = lists[master.id]
  const changes = list ? changeCountText(changesToTell(master.id, list.before)) : ''
  return (
    <section className="erp-front-card" style={toneStyle(master)}>
      <BlockMotif name="star" className="erp-tile-motif" />
      <button type="button" className="erp-front-open" onClick={() => onOpenList(master.id)}>
        <span className="erp-icon-disc"><Icon icon={master.icon} size="md" color="inherit" /></span>
        <span className="erp-front-name">{master.name}</span>
        <span className="erp-tile-about">{master.about}</span>
      </button>
      <div className="erp-front-foot">
        {!master.isFromSkus && <Button label={addButtonLabel(master)} size="sm" className={toolLook(toneOf(master), false)} icon={<Icon icon={PlusIcon} size="sm" color="inherit" />}
          onClick={() => onOpenList(master.id, { window: 'new' })} />}
        {changes && <Button label={`My changes: ${changes}`} size="sm" variant="ghost" onClick={() => onOpenList(master.id, { window: 'changes' })} />}
      </div>
    </section>
  )
}

/* ==== TO DO ==== */

function Jobs({ known, onOpenList }: { known: KnownLists; onOpenList: OpenList }) {
  const jobs = useMemo(() => toDoList(known), [known])
  const open = ({ masterId, opens }: ToDo) =>
    onOpenList(masterId, typeof opens === 'string' ? { window: opens } : { view: { filters: { ...NO_FILTERS, ticks: [opens.tickId] } } })
  return (
    <section className="erp-front-jobs" aria-labelledby="to-do">
      <Heading level={2} id="to-do">To do</Heading>
      <div className="erp-job-lists">
        {allMasters().map((master) => ({ master, own: jobs.filter((job) => job.masterId === master.id) })).filter(({ own }) => own.length > 0).map(({ master, own }) => (
          <section key={master.id} className="erp-job-list" style={toneStyle(master)} aria-label={master.name}>
            <h3><Icon icon={master.icon} size="sm" color="inherit" />{master.name}</h3>
            <ul>
              {own.map((job) => (
                <li key={job.say}>
                  <button type="button" onClick={() => open(job)}>
                    <span><strong>{job.count.toLocaleString('en-IN')}</strong> {job.say}</span>
                    <span className="erp-job-go">{job.button}<Icon icon={ChevronRightIcon} size="xsm" color="inherit" /></span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      {jobs.length === 0 && known.rowsOf.sku && <Text color="secondary">Nothing is waiting in the lists on this PC.</Text>}
    </section>
  )
}

/* A list still opening says nothing; one never read here, or whose copy will not open, says what to do. */
function ListsNotHere({ lists, statusById, idsWithoutCopy }: Pick<Props, 'lists' | 'statusById' | 'idsWithoutCopy'>) {
  const missing = allMasters().filter((master) => lists[master.id] === undefined)
  const neverRead = missing.filter((master) => idsWithoutCopy.includes(master.id) && !isKeptHereOnly(master.id))
  const broken = missing.filter((master) => statusById[master.id]?.problem)
  return (
    <>
      {neverRead.length > 0 && <Text color="secondary">{`Not on this PC yet: ${neverRead.map((master) => master.name).join(', ')}. Open it once, and it is searched and checked here too.`}</Text>}
      {broken.map((master) => <Text key={master.id} color="secondary">{`${master.name}: ${statusById[master.id].problem}`}</Text>)}
    </>
  )
}

/* ==== SEARCH IN ALL LISTS ==== */

const FOUND_PER_LIST = 6

function FoundRows({ search, known, onOpenList }: { search: string; known: KnownLists; onOpenList: OpenList }) {
  const found = useMemo(() => allMasters().map((master) => ({ master, rows: rowsToShow(master, known.rowsOf[master.id] ?? [], search, 'all') })).filter(({ rows }) => rows.length > 0), [search, known])
  if (found.length === 0) return <Text color="secondary">Nothing found in the lists on this PC. Try fewer words.</Text>
  return (
    <div className="erp-job-lists">
      {found.map(({ master, rows }) => (
        <section key={master.id} className="erp-job-list" style={toneStyle(master)} aria-label={`Found in ${master.name}`}>
          <h3><Icon icon={master.icon} size="sm" color="inherit" />{master.name}</h3>
          <ul>
            {rows.slice(0, FOUND_PER_LIST).map((row) => (
              <li key={row.id}>
                <button type="button" onClick={() => onOpenList(master.id, { view: { search, showing: 'all', openId: row.id } })}>
                  <span><strong>{rowNameOf(master, row)}</strong> {aboutRow(master, row)}</span>
                  <Icon icon={ChevronRightIcon} size="xsm" color="inherit" />
                </button>
              </li>
            ))}
            {rows.length > FOUND_PER_LIST && (
              <li>
                <button type="button" onClick={() => onOpenList(master.id, { view: { search, showing: 'all' } })}>
                  <span>{`All ${rows.length.toLocaleString('en-IN')} found`}</span>
                  <Icon icon={ChevronRightIcon} size="xsm" color="inherit" />
                </button>
              </li>
            )}
          </ul>
        </section>
      ))}
    </div>
  )
}

/* A few words beside the name, enough to tell two finds apart. */
const ABOUT_KEYS: Record<string, string[]> = { sku: ['colour', 'subtype', 'size'], recipe: ['articleType', 'fabric'], vendors: ['city'], accessories: ['types', 'sizes'], company: ['link'] }
function aboutRow(master: Master, row: MasterRow): string {
  const words = (ABOUT_KEYS[master.id] ?? ['count', 'construction', 'name']).map((key) => String(row.values[key] ?? '').trim()).filter(Boolean)
  return [...words, ...(row.isActive ? [] : ['Inactive'])].join(' · ')
}
