/*
 * The tab row in the top bar. Home opens straight away; a section's tab
 * opens its drop-down menu instead (TabMenu.tsx), the way the old ERP's
 * menus work (Ravi, 18 Dec: "Click the tab"). The underline stays on the
 * page that is open until a page is picked from a menu.
 */
import { useRef, useState } from 'react'
import type { MouseEvent } from 'react'
import { TabList, Tab } from '@astryxdesign/core/TabList'
import { Popover } from '@astryxdesign/core/Popover'
import { Icon } from '@astryxdesign/core/Icon'
import type { Page } from './sections'
import { PAGES, HOME } from './sections'
import { TabMenu } from './TabMenu'

const MENU_WIDTH = 640
/* Astryx draws each tab as a button with this class (TabList is a row of links, not role="tab"). */
const TAB_BUTTON = '.astryx-tab'

/* A tab's icon always wears its own section's colour, so the row reads as seven colours, not one. */
function TabIcon({ page }: { page: Page }) {
  return (
    <span className="erp-tab-icon" style={{ color: `var(--erp-${page.id}-ink)` }}>
      <Icon icon={page.icon} size="sm" color="inherit" />
    </span>
  )
}

type Props = { currentId: string; onOpen: (id: string) => void }

export function TopTabs({ currentId, onOpen }: Props) {
  const rowRef = useRef<HTMLSpanElement>(null)
  const anchorRef = useRef<HTMLElement>(null)
  const [menuFor, setMenuFor] = useState<Page | null>(null)

  /* Every tab click lands here first, the open page's own tab included, which TabList's onChange would miss. */
  const clickTab = (event: MouseEvent) => {
    const tab = (event.target as HTMLElement).closest<HTMLElement>(TAB_BUTTON)
    const tabs = [...(rowRef.current?.querySelectorAll<HTMLElement>(TAB_BUTTON) ?? [])]
    const page = tab ? PAGES[tabs.indexOf(tab)] : undefined
    if (!tab || !page) return
    if (page.id === HOME.id) {
      onOpen(page.id)
      return
    }
    anchorRef.current = tab
    /* open once this click has finished, or the menu's own "click outside closes me" sees it and shuts at once */
    window.setTimeout(() => setMenuFor(page), 0)
  }

  const openFromMenu = (id: string) => {
    setMenuFor(null)
    onOpen(id)
  }

  return (
    <span ref={rowRef} className="erp-top-tabs" onClickCapture={clickTab}>
      {/* keys only: arrow keys move along the row, Enter clicks the tab, which clickTab handles */}
      <TabList value={currentId} onChange={() => {}} size="lg">
        {PAGES.map((p) => (
          <Tab key={p.id} value={p.id} label={p.name} icon={<TabIcon page={p} />} />
        ))}
      </TabList>
      <Popover
        anchorRef={anchorRef as React.RefObject<HTMLElement>}
        isOpen={menuFor !== null}
        onOpenChange={(isOpen) => !isOpen && setMenuFor(null)}
        label={menuFor ? `${menuFor.name} menu` : 'Section menu'}
        width={MENU_WIDTH}
        padding={4}
        /* the tab row takes focus back after a click; a menu that grabbed focus would close at once */
        hasAutoFocus={false}
        isModal={false}
        content={menuFor ? <TabMenu section={menuFor} onOpen={openFromMenu} /> : null}
      />
    </span>
  )
}
