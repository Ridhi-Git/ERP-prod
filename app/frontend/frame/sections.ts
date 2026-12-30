/*
 * The pages of ERP 2.0: Home, then the six sections Ravi named (18 Dec).
 * Each has its own colour and block-print motif, so staff can tell where
 * they are at a glance; the colours themselves live in index.css as
 * --erp-<id>-soft (the block's ground) and --erp-<id>-ink (icons, lines).
 * Sections stay empty until Ravi names the screens that go in each.
 */
import type { ComponentType, SVGProps } from 'react'
import {
  HomeIcon,
  BuildingOffice2Icon,
  ScissorsIcon,
  TruckIcon,
  ArchiveBoxIcon,
  CircleStackIcon,
  ChartBarIcon,
  Cog6ToothIcon,
} from '@heroicons/react/24/outline'
import { MASTER_GROUPS } from '../modules/masters/masterList'

export type MotifName = 'buta' | 'jaal' | 'paisley' | 'leaf' | 'star' | 'chakra'

type IconType = ComponentType<SVGProps<SVGSVGElement>>

/* One screen in a tab's drop-down menu, and the numbered group it sits in (like the old ERP's
 * "1 PPC planning", "2 Printing"). Ravi will list each section's groups and screens (18 Dec). */
export type MenuScreen = { id: string; name: string; icon: IconType }
export type MenuGroup = { name: string; screens: MenuScreen[] }

export type Page = {
  id: string
  name: string
  about: string
  icon: IconType
  motif: MotifName
  /* the groups of screens in this tab's drop-down menu; empty until Ravi names them */
  menu: MenuGroup[]
  /* the Hairline drawing file in public/hairline/, and what it shows, for screen readers */
  drawing: string
  drawingLabel: string
}

export const HOME: Page = {
  id: 'home', name: 'Home', about: 'Pick a section to open it.', icon: HomeIcon, motif: 'buta', menu: [],
  drawing: '', drawingLabel: '',
}

/* Reached from the account menu, not from a tab. */
export const SETTINGS: Page = {
  id: 'settings', name: 'Settings', about: 'Your own choices for ERP 2.0.', icon: Cog6ToothIcon, motif: 'chakra',
  menu: [], drawing: '', drawingLabel: '',
}

/* The Masters tab's drop-down lists every master, in the groups of the Masters page (19 Dec). */
const MASTERS_MENU: MenuGroup[] = MASTER_GROUPS.map((g) => ({
  name: g.name,
  screens: g.masters.map((m) => ({ id: m.id, name: m.name, icon: m.icon })),
}))

export const SECTIONS: Page[] = [
  { id: 'corporate', name: 'Corporate', about: 'Company-wide work and approvals.', icon: BuildingOffice2Icon,
    motif: 'jaal', menu: [], drawing: 'cabinet', drawingLabel: 'An empty filing cabinet' },
  { id: 'production', name: 'Production', about: 'Cloth, printers, cutting and making.', icon: ScissorsIcon,
    motif: 'buta', menu: [], drawing: 'pegboard', drawingLabel: 'A thread stand with no spools on it' },
  { id: 'shipping', name: 'Shipping', about: 'Orders going out to customers and channels.', icon: TruckIcon,
    motif: 'paisley', menu: [], drawing: 'dock', drawingLabel: 'A loading dock with empty bays' },
  { id: 'store', name: 'Store', about: 'Stock coming in, held and going out.', icon: ArchiveBoxIcon,
    motif: 'leaf', menu: [], drawing: 'rack', drawingLabel: 'A rack of bare shelves' },
  { id: 'masters', name: 'Masters', about: 'SKUs, fabrics, printers and other lists.', icon: CircleStackIcon,
    motif: 'star', menu: MASTERS_MENU, drawing: 'cardindex', drawingLabel: 'A card index of blank record cards' },
  { id: 'mis', name: 'MIS', about: 'Reports for the management team.', icon: ChartBarIcon,
    motif: 'chakra', menu: [], drawing: 'columns', drawingLabel: 'A chart with empty columns' },
]

export const PAGES: Page[] = [HOME, ...SECTIONS]

/* The open page lives in the web address (#production), so a reload or a shared link opens the same page. */
/* The address is #<page> or #<page>/<screen>, e.g. #masters/colour. */
export function pageFromAddress(): Page {
  const id = window.location.hash.slice(1).split('/')[0]
  return [...PAGES, SETTINGS].find((p) => p.id === id) ?? HOME
}

/* The screen inside the page, or '' when the page itself is open. */
export function screenFromAddress(): string {
  return window.location.hash.slice(1).split('/')[1] ?? ''
}

/* A page's own colours, for anything inside it: the tab line, icons and the fabric roll follow the open section. */
export function pageColours(page: Page): Record<string, string> {
  if (page.id === HOME.id || page.id === SETTINGS.id) return {}
  const soft = `var(--erp-${page.id}-soft)`
  const ink = `var(--erp-${page.id}-ink)`
  return {
    '--color-accent': ink,
    '--color-text-accent': ink,
    '--color-icon-accent': ink,
    '--color-accent-muted': soft,
    '--erp-glow': soft,
    '--erp-glow-2': `var(--erp-${page.id}-soft-2)`,
    '--erp-glow-3': 'var(--erp-corporate-soft)',
  }
}
