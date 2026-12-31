/*
 * Which of the new screens each of the ERP's two page keys opens (Ravi, 30 Dec: they take over 'pmdb' and 'mst', and whoever has
 * those keeps them). Master Database held the SKUs and BOMs; Masters held the other lists. The front page needs either one.
 * This only keeps a person to their pages: what may be changed is checked at every save, and the database rules are the lock.
 */
import type { ErpPage } from '../../database/erpHost.ts'

/* the old Master Database also held the fabric and vendor pages */
const MASTER_DATABASE_SCREENS = ['sku', 'recipe', 'greige-rfd', 'vendors']
export const PAGE_NAME: Record<ErpPage, string> = { pmdb: 'Master Database', mst: 'Masters' }

export const pageOfScreen = (screen: string): ErpPage => (MASTER_DATABASE_SCREENS.includes(screen) ? 'pmdb' : 'mst')

/* The page key this person lacks for the screen, or undefined when the screen may open. */
export function missingPage(held: ErpPage[] | undefined, screen: string): ErpPage | undefined {
  if (!held || screen === '') return undefined
  const needed = pageOfScreen(screen)
  return held.includes(needed) ? undefined : needed
}

/* The screen named in the pages' own address, '#masters/company' → 'company'; '' is the front page. A third part is what a
 * link from elsewhere in the ERP wants searched for, '#masters/sku/DEMO-1'. */
export function screenInAddress(hash: string): string {
  const [page, screen] = hash.replace(/^#/, '').split('/')
  return page === 'masters' ? (screen ?? '') : ''
}

export const findInAddress = (hash: string): string => decodeURIComponent(hash.split('/')[2] ?? '')

export function addressOf(screen: string, find = ''): string {
  if (screen === '') return '#masters'
  return find === '' ? `#masters/${screen}` : `#masters/${screen}/${encodeURIComponent(find)}`
}

/* The same screen as a whole address on the pages' own file. A bare '#…' handed to location.replace is read against the page that
 * is calling, which here is the ERP: the frame then loaded the ERP inside itself (found in the demo, 30 Dec). */
export function ownAddressOf(pagesAddress: string, screen: string, find = ''): string {
  const address = new URL(pagesAddress)
  address.hash = addressOf(screen, find)
  return address.href
}
