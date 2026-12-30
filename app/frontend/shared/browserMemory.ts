/*
 * Where small choices are remembered: light or dark, hidden columns, the filters of a visit.
 *
 * Errors: some views refuse all memory to a page opened from a file, such as the preview pane of an app
 * (24 Dec: the HTML page opened blank there). The choices then last until the page is closed, with one
 * console line saying so.
 */
export type BrowserMemory = Pick<Storage, 'getItem' | 'setItem'>

export function memoryOr(open: () => BrowserMemory): BrowserMemory {
  try {
    return open()
  } catch (error) {
    console.warn('This view keeps nothing, so choices last until the page is closed.', error)
    return memoryForThisPage()
  }
}

function memoryForThisPage(): BrowserMemory {
  const kept = new Map<string, string>()
  return { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => { kept.set(key, value) } }
}

export const lastingMemory = memoryOr(() => globalThis.localStorage)
export const visitMemory = memoryOr(() => globalThis.sessionStorage)
