/*
 * The local demo of the pages inside the ERP (Ravi, 30 Dec): a pretend ERP with made-up records is handed over, and then the
 * site starts as usual. Open /erp-demo.html on this PC; add ?rights=none to see it as a person who may only look.
 *
 * Errors: none; nothing here reaches any live service, and a refresh starts the pretend records again.
 */
import type { ErpHost } from '../../database/erpHost.ts'
import { fakeErpHost } from '../../database/fakeErpHost.ts'
import { demoRecords, demoUsage } from './erpDemoData.ts'

const isLooking = new URLSearchParams(location.search).get('rights') === 'none'
const host = fakeErpHost(demoRecords(), { email: 'demo@example.com', usage: demoUsage, waitMs: 400,
  ...(isLooking && { rights: { admin: false, mdbEdit: false, accEdit: false, prodEdit: false } }) })
/* stands in for the ERP's SKU actions, only to see the window: the real ones are the old screen's own, tested in the ERP */
const skuAction: ErpHost['skuAction'] = async (id, { skus, sheet }) => {
  if (id === 'changeSku' && !sheet) return { notes: ['Type the old and the new SKU.'] }
  return { notes: [`Made-up answer of ${id} for ${skus.length} SKU(s).`], table: { head: ['SKU', 'Picture'], rows: skus.map((sku) => [sku, 'https://example.com/made-up.jpg']) },
    go: { label: 'Write them', run: async () => ({ said: 'Nothing is really written by the demo.' }) } }
}
Object.assign(window, { ridhiErpHost: { ...host, skuAction } })
await import('../../frontend/start/main.tsx')
