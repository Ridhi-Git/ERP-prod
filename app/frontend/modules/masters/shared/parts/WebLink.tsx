/*
 * A web address as a link that opens in a new tab.
 *
 * Errors: words that are no web address are shown as plain words and open nothing.
 */
import { webAddressOf } from '../card/boxFormats'

export function WebLink({ typed }: { typed: string }) {
  const address = webAddressOf(typed)
  return address ? <a className="erp-web-link" href={address} target="_blank" rel="noreferrer">{typed.replace(/^https?:\/\//i, '')}</a> : <>{typed}</>
}
