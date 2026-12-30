/*
 * ERP 2.0 frame for Ridhi Block Print: one top bar holding the logo and name,
 * Home and the six sections as tabs with drop-down menus (a bottom bar on
 * phones), and the account menu with Settings and the light/dark switch.
 * Home and every section are bento grids in the section colours (Bento.tsx); each section
 * stays empty until Ravi names the screens that go in it (18 Dec).
 */
import { useEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { Theme } from '@astryxdesign/core/theme'
import { InternationalizationProvider } from '@astryxdesign/core/i18n'
import { AppShell } from '@astryxdesign/core/AppShell'
import { TopNav, TopNavHeading } from '@astryxdesign/core/TopNav'
import { ToastViewport } from '@astryxdesign/core/Toast'
import { VStack } from '@astryxdesign/core/VStack'
import { PAGE_LOCALE } from './pageLocale'
import { themes, defaultThemeSlug } from '../../src/astryx-themes'
import { PAGES, HOME, SETTINGS, pageFromAddress, screenFromAddress, pageColours } from './sections'
import type { Page } from './sections'
import { PhoneTabBar, useIsPhone } from '../../mobile/PhoneTabBar'
import { lastingMemory } from '../shared/browserMemory'
import { isPageKept } from '../shared/pageHold'
import { PageGuard } from './PageGuard'
import { LogoTile } from './LogoTile'
import { AccountMenu } from './AccountMenu'
import { TopTabs } from './TopTabs'
import { SectionBento } from '../shared/blocks/Bento'
import { HomePage } from '../modules/home/HomePage'
import { SettingsPage } from '../modules/settings/SettingsPage'
import { MastersPage } from '../modules/masters/MastersPage'
import { masterById } from '../modules/masters/masterList'
import { useArrival, useSmoothScroll } from './motion'

type Mode = 'light' | 'dark'
const MODE_KEY = 'erp2-mode'
const PHONE_BAR_ROOM = 80
const MASTERS_ID = 'masters'

/* White is the default; a staff member's choice of dark is remembered on their own PC only. */
function savedMode(): Mode {
  return lastingMemory.getItem(MODE_KEY) === 'dark' ? 'dark' : 'light'
}

/* Which bento the open page shows. */
function PageBody({ page, screen, mode, onOpen }: { page: Page; screen: string; mode: Mode; onOpen: (id: string) => void }) {
  if (page.id === HOME.id) return <HomePage mode={mode} onOpen={onOpen} />
  if (page.id === SETTINGS.id) return <SettingsPage page={page} />
  if (page.id === MASTERS_ID) return <MastersPage screen={screen} onOpen={onOpen} />
  return <SectionBento section={page} mode={mode} />
}

export default function App() {
  const [page, setPage] = useState<Page>(pageFromAddress)
  const [screen, setScreen] = useState(screenFromAddress)
  const [mode, setMode] = useState<Mode>(savedMode)
  const isPhone = useIsPhone()
  const bentoRef = useRef<HTMLDivElement>(null)
  const address = screen ? `${page.id}/${screen}` : page.id
  useArrival(bentoRef, address)
  useSmoothScroll(address)

  useEffect(() => {
    const follow = () => {
      if (isPageKept()) return
      setPage(pageFromAddress())
      setScreen(screenFromAddress())
    }
    window.addEventListener('hashchange', follow)
    return () => window.removeEventListener('hashchange', follow)
  }, [])

  useEffect(() => {
    lastingMemory.setItem(MODE_KEY, mode)
  }, [mode])

  const openPage = (id: string) => {
    window.location.hash = id
  }
  const isDark = mode === 'dark'
  /* a list people work in (one master's table) is plain and as wide as the screen (Ravi, 24 Dec); the other pages keep their colours */
  const isWorkScreen = page.id === MASTERS_ID && masterById(screen) !== undefined

  return (
    <Theme theme={themes[defaultThemeSlug]} mode={mode}>
      <InternationalizationProvider locale={PAGE_LOCALE}>
        {/* display: contents; only hands the open section's colours down to everything inside */}
        <div className={isWorkScreen ? 'erp-palette erp-work' : 'erp-palette'} style={isWorkScreen ? undefined : (pageColours(page) as CSSProperties)}>
          <AppShell
            variant="surface"
            height="fill"
            topNav={
              <TopNav
                label="ERP 2.0"
                heading={<TopNavHeading heading="Ridhi Block Print" subheading="ERP 2.0" logo={<LogoTile pageId={page.id} />} />}
                startContent={!isPhone && <TopTabs currentId={page.id} onOpen={openPage} />}
                endContent={
                  <AccountMenu
                    isDark={isDark}
                    onToggleMode={() => setMode(isDark ? 'light' : 'dark')}
                    onOpenSettings={() => openPage(SETTINGS.id)}
                  />
                }
              />
            }
            contentPadding={isPhone ? 4 : isWorkScreen ? 5 : 8}
          >
            <VStack ref={bentoRef} key={page.id} gap={0} maxWidth={isWorkScreen ? undefined : 1180} width="100%" style={{ marginInline: 'auto' }}>
              <PageGuard address={address}><PageBody page={page} screen={screen} mode={mode} onOpen={openPage} /></PageGuard>
              {/* room for the phone's bottom bar, so it never covers the end of the page */}
              {isPhone && <VStack height={PHONE_BAR_ROOM} />}
            </VStack>
          </AppShell>
          {isPhone && <PhoneTabBar sections={PAGES} currentId={page.id} onOpen={openPage} />}
          <ToastViewport />
        </div>
      </InternationalizationProvider>
    </Theme>
  )
}
