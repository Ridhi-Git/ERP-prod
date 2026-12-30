/*
 * The address of a file that lies beside the page, such as the Bulk edit sheet. In the single HTML page
 * (Ravi, 24 Dec: "I want it in an html page") those files are packed inside it, and scripts/build-html-page.mjs lists them here.
 * Its lists come as text, because some views refuse a page every request.
 */
declare global {
  interface Window { filesInPage?: Record<string, string>; listsInPage?: Record<string, string> }
}

export const fileBeside = (path: string): string =>
  globalThis.window?.filesInPage?.[path] ?? `${import.meta.env?.BASE_URL ?? '/'}${path}`
