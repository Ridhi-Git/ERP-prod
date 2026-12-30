/*
 * Lets the open screen keep the page while something typed is not saved: going Back or
 * opening another section then asks that screen first, instead of throwing the work away.
 *
 * Errors: nothing here throws. With no screen holding the page, the address is followed as usual.
 */
type AskToLeave = () => void
let held: { address: string; ask: AskToLeave } | undefined

/* Holds the page at the address it has now, until the returned function is called. */
export function holdPage(ask: AskToLeave): () => void {
  const mine = { address: window.location.href, ask }
  held = mine
  return () => { if (held === mine) held = undefined }
}

/* For the app, when the address has changed. True: a screen holds the page, so its address is put back and it asks the person. */
export function isPageKept(): boolean {
  if (!held) return false
  window.history.pushState(null, '', held.address)
  held.ask()
  return true
}
