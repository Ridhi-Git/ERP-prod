/*
 * The one door to the ERP (Ravi, 30 Dec: the new Masters pages run inside the current ERP). The ERP page hands the app a host
 * object; the app reaches the ERP through nothing else. Without one (standalone or shared copy) the site keeps everything in the
 * browser, as before.
 *
 * Errors: a host write rejects with a plain sentence when it did not happen, and resolves only when it did.
 */
export type ErpRights = { admin: boolean; mdbEdit: boolean; accEdit: boolean; prodEdit: boolean }

/* the ERP's two page keys the new pages take over: Master Database and Masters */
export type ErpPage = 'pmdb' | 'mst'

export type SkuUsage = { total: number; breakdown: Record<string, number> }

export type ErpRecord = Record<string, unknown>

/* the old Master Database's SKU actions (Ravi, 30 Dec): the ERP does them with its own functions, and keeps the Amazon key */
export type SkuActionId = 'changeSku' | 'asin' | 'pictures' | 'fromBom' | 'consumption' | 'fabricPrinting' | 'customSkus'
/* `skus`: the ones on screen (or ticked). `sheet`: an Old SKU, New SKU sheet. `fix`: also correct what differs. */
export type SkuActionAsk = { skus: string[]; sheet?: string[][]; fix?: boolean }
export type SkuTable = { head: string[]; rows: string[][] }
export type SkuActionDone = { said: string; table?: SkuTable }
/* What an action would do. Nothing is written until `go.run`; no `go` means there is nothing to write, or no right to. */
export type SkuActionAnswer = {
  notes: string[]
  table?: SkuTable
  /* a second list to download, e.g. the SKUs Amazon does not have */
  also?: { label: string; table: SkuTable }
  /* the words of a tick box that asks for `fix` */
  tick?: string
  go?: { label: string; run: () => Promise<SkuActionDone> }
}

/* What the new pages have not rebuilt, still done on the old screens (review, 30 Dec: nothing may be lost with the switch on) */
export type OldTool = 'customSkus' | 'customCodes' | 'fabricPrinting' | 'recipes' | 'fabrics' | 'printers'

export type ErpHost = {
  /* pages: the page keys this person holds on the ERP's Access page; left out means both */
  user: { email: string; rights: ErpRights; pages?: ErpPage[] }
  /* null when nothing is there */
  get: (path: string) => Promise<unknown>
  /* all of them or none; a null value deletes */
  patch: (updates: Record<string, unknown>) => Promise<void>
  put: (path: string, value: unknown) => Promise<void>
  /* the ERP puts a copy in its recycle bin first */
  remove: (path: string) => Promise<void>
  /* writes `next` only where the path still holds `expect` */
  cas: (path: string, expect: unknown, next: unknown) => Promise<'' | 'changed'>
  /* where the old ERP's registers name this SKU; rejects when they cannot be read, as a SKU must not be deleted unseen */
  skuUsage: (sku: string) => Promise<SkuUsage>
  /* the old ERP's own recipe filling: a new SKU takes its blanks, and a saved recipe fills the blanks of its SKUs */
  fillFromRecipe?: (record: ErpRecord) => Promise<ErpRecord>
  fillSkusFromRecipes?: (recipeKeys: string[]) => Promise<number>
  skuAction?: (id: SkuActionId, ask: SkuActionAsk) => Promise<SkuActionAnswer>
  openOld?: (tool: OldTool) => Promise<void>
}

/* said once the ERP has taken a change; then nothing says the live ERP was left alone */
export const IN_ERP = 'in the ERP'

type Page = { ridhiErpHost?: ErpHost; parent?: Page }

/* Asked when needed, never while the page file is still loading: the ERP hands the host over at sign-in. */
export function erpHost(page: Page | undefined = globalThis as Page): ErpHost | undefined {
  if (!page) return undefined
  if (page.ridhiErpHost) return page.ridhiErpHost
  try {
    const around = page.parent?.ridhiErpHost
    return around && withOwnErrors(around)
  } catch (error) {
    /* a page framed by another site may not look at it: that site is not our ERP */
    console.warn('The page around this one could not be asked for the ERP.', error)
    return undefined
  }
}

/*
 * The ERP's errors are made in the ERP's window, so here `instanceof Error` says no and the reason was lost: a refused save read
 * "the ERP gave no reason" (found in the demo, 30 Dec). Each failure is made again as one of this page's errors, same words.
 */
function withOwnErrors(host: ErpHost): ErpHost {
  const own = <Args extends unknown[], Answer>(ask: (...args: Args) => Promise<Answer>) =>
    async (...args: Args): Promise<Answer> => {
      try {
        return await ask(...args)
      } catch (error) {
        const words = (error as { message?: unknown } | null | undefined)?.message
        throw new Error(typeof words === 'string' ? words : '', { cause: error })
      }
    }
  const calls = Object.entries(host).map(([name, value]) => [name, typeof value === 'function' ? own((value as (...args: unknown[]) => Promise<unknown>).bind(host)) : value])
  return Object.fromEntries(calls) as ErpHost
}
