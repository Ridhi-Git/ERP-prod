/*
 * A pretend ERP kept in memory (Ravi, 30 Dec: saving is tried only against a pretend database on this PC, with made-up data).
 * It keeps the promises of the real host (erpHost.ts): a patch is all or none, a removed record goes to a recycle bin, and a
 * compare-and-set writes only where nothing changed. The tests and the local demo page use it; the site itself never does.
 *
 * Errors: `failNext` makes the next write be refused with the given words, as the ERP does.
 */
import type { ErpHost, ErpRights } from './erpHost.ts'

export type FakeErp = ErpHost & {
  tree: Record<string, unknown>
  recycleBin: { path: string; value: unknown }[]
  writes: string[]
  failNext: (message: string) => void
}

type Options = { rights?: Partial<ErpRights>; email?: string; usage?: Record<string, Record<string, number>>; waitMs?: number }

const EVERY_RIGHT: ErpRights = { admin: true, mdbEdit: true, accEdit: true, prodEdit: true }

export function fakeErpHost(start: Record<string, unknown> = {}, { rights, email = 'tester@example.com', usage = {}, waitMs = 0 }: Options = {}): FakeErp {
  const tree = structuredClone(start)
  const recycleBin: FakeErp['recycleBin'] = []
  const writes: string[] = []
  let refusal: string | undefined
  const wait = () => new Promise<void>((done) => setTimeout(done, waitMs))
  const writing = async (what: string) => {
    await wait()
    if (refusal !== undefined) {
      const message = refusal
      refusal = undefined
      throw new Error(message)
    }
    writes.push(what)
  }
  const get = async (path: string): Promise<unknown> => {
    await wait()
    return structuredClone(valueAt(tree, path) ?? null)
  }
  return {
    tree, recycleBin, writes,
    failNext: (message) => { refusal = message },
    user: { email, rights: { ...EVERY_RIGHT, ...rights } },
    get,
    patch: async (updates) => {
      await writing(`patch ${Object.keys(updates).join(' ')}`)
      /* as the ERP does: a whole record set to null is copied to the recycle bin first */
      for (const [path, value] of Object.entries(updates)) if (value === null && path.split('/').length <= 2) recycleBin.push({ path, value: valueAt(tree, path) })
      for (const [path, value] of Object.entries(updates)) setAt(tree, path, structuredClone(value))
    },
    put: async (path, value) => {
      await writing(`put ${path}`)
      setAt(tree, path, structuredClone(value))
    },
    remove: async (path) => {
      await writing(`remove ${path}`)
      recycleBin.push({ path, value: valueAt(tree, path) })
      setAt(tree, path, null)
    },
    cas: async (path, expect, next) => {
      await writing(`cas ${path}`)
      if (JSON.stringify(valueAt(tree, path) ?? null) !== JSON.stringify(expect ?? null)) return 'changed'
      setAt(tree, path, structuredClone(next))
      return ''
    },
    skuUsage: async (sku) => {
      await wait()
      const breakdown = usage[sku] ?? {}
      return { total: Object.values(breakdown).reduce((sum, count) => sum + count, 0), breakdown }
    },
  }
}

const valueAt = (tree: Record<string, unknown>, path: string): unknown =>
  path.split('/').reduce<unknown>((node, key) => (node as Record<string, unknown> | undefined)?.[key], tree)

/* as the database does it: null takes the field away */
function setAt(tree: Record<string, unknown>, path: string, value: unknown): void {
  const keys = path.split('/')
  const last = keys.pop()!
  const parent = keys.reduce<Record<string, unknown>>((node, key) => (node[key] ??= {}) as Record<string, unknown>, tree)
  if (value === null || value === undefined) delete parent[last]
  else parent[last] = value
}
