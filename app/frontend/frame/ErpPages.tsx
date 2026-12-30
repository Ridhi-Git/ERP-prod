/*
 * The Masters pages as they stand inside the current ERP (Ravi, 30 Dec: same address, menu and sign-in; only Master Database and
 * Masters are replaced). The ERP keeps its own header and menu, so there is no top bar, account menu or section tabs here.
 *
 * Errors: a screen that stops is caught by PageGuard; a page key the person lacks is said in words with what to ask for.
 */
import { useEffect, useState } from 'react'
import type { CSSProperties } from 'react'
import { AppShell } from '@astryxdesign/core/AppShell'
import { Heading } from '@astryxdesign/core/Heading'
import { InternationalizationProvider } from '@astryxdesign/core/i18n'
import { Text } from '@astryxdesign/core/Text'
import { Theme } from '@astryxdesign/core/theme'
import { ToastViewport } from '@astryxdesign/core/Toast'
import { VStack } from '@astryxdesign/core/VStack'
import { defaultThemeSlug, themes } from '../../src/astryx-themes'
import type { ErpPage } from '../../database/erpHost.ts'
import { masterById } from '../modules/masters/masterList'
import { MastersPage } from '../modules/masters/MastersPage'
import { addressOf, findInAddress, missingPage, PAGE_NAME, screenInAddress } from './erpScreens.ts'
import { PageGuard } from './PageGuard'
import { PAGE_LOCALE } from './pageLocale'
import { pageColours, PAGES } from './sections'

const MASTERS = PAGES.find((page) => page.id === 'masters')!

export function ErpPages({ held }: { held: ErpPage[] | undefined }) {
  const { screen, find } = useAddress()
  /* once the list has taken the search, the address forgets it, so the same link works again (a child's effect runs first) */
  useEffect(() => {
    if (find !== '') window.location.replace(addressOf(screen))
  }, [screen, find])
  const isWorkScreen = masterById(screen) !== undefined
  const lacking = missingPage(held, screen)

  return (
    <Theme theme={themes[defaultThemeSlug]} mode="light">
      <InternationalizationProvider locale={PAGE_LOCALE}>
        <div className={isWorkScreen ? 'erp-palette erp-work' : 'erp-palette'} style={isWorkScreen ? undefined : (pageColours(MASTERS) as CSSProperties)}>
          <AppShell variant="surface" height="fill" contentPadding={isWorkScreen ? 5 : 6}>
            <VStack gap={3} maxWidth={isWorkScreen ? undefined : 1180} width="100%" style={{ marginInline: 'auto' }}>
              <PageGuard address={screen}>
                {lacking ? <NoAccess page={lacking} /> : <MastersPage screen={screen} find={find} onOpen={openAddress} />}
              </PageGuard>
            </VStack>
          </AppShell>
          <ToastViewport />
        </div>
      </InternationalizationProvider>
    </Theme>
  )
}

/* The screens ask for 'masters' or 'masters/<list>'; nothing else of the site is here. */
function openAddress(address: string) {
  window.location.hash = addressOf(screenInAddress(`#${address}`))
}

function useAddress(): { screen: string; find: string } {
  const [hash, setHash] = useState(() => window.location.hash)
  useEffect(() => {
    const follow = () => setHash(window.location.hash)
    window.addEventListener('hashchange', follow)
    return () => window.removeEventListener('hashchange', follow)
  }, [])
  return { screen: screenInAddress(hash), find: findInAddress(hash) }
}

function NoAccess({ page }: { page: ErpPage }) {
  return (
    <VStack gap={2} hAlign="start">
      <Heading level={2}>This screen is part of {PAGE_NAME[page]}</Heading>
      <Text color="secondary">Ask an admin to give you {PAGE_NAME[page]} on the Access page.</Text>
    </VStack>
  )
}
