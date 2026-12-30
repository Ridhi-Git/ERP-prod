/*
 * How a phone number, GSTIN and the like must look (24 Dec: any text was taken before). A blank is
 * always allowed: it may not be known yet.
 *
 * Errors: each problem is a sentence with an example, shown under the box.
 */
export type BoxFormat = 'asin' | 'gstin' | 'pan' | 'phone' | 'email' | 'pincode' | 'web'

const FORMATS: Record<BoxFormat, { looks: RegExp; say: string }> = {
  asin: { looks: /^[A-Z0-9]{10}$/i, say: 'An ASIN is 10 letters and numbers, such as B0ABCD1234.' },
  gstin: { looks: /^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z0-9]{3}$/i, say: 'A GSTIN is 15 letters and numbers, such as 08ABCDE1234F1Z5.' },
  pan: { looks: /^[A-Z]{5}\d{4}[A-Z]$/i, say: 'A PAN is 5 letters, 4 numbers and a letter, such as ABCDE1234F.' },
  /* only a + says that other digits are a country code; without this an extra digit passed as one */
  phone: { looks: /^(\+91|\+(?!91)\d{1,3}|91|0)?\d{10}$/, say: 'A phone number has 10 digits. Put a comma between two numbers.' },
  email: { looks: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, say: 'An email looks like name@company.com. Put a comma between two emails.' },
  pincode: { looks: /^[1-9]\d{5}$/, say: 'A pincode has 6 digits, such as 302001.' },
  web: { looks: /^(https?:\/\/)?[a-z0-9-]+(\.[a-z0-9-]+)+([/?#]\S*)?$/i, say: 'A web address looks like www.etsy.com/shop/name.' },
}
/* these boxes may hold several, one after another */
const MAY_HOLD_SEVERAL = new Set<BoxFormat>(['phone', 'email'])

/* marks nobody sees, which come along when a number is copied from WhatsApp or a web page */
const HIDDEN_MARKS = /[\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g

/* The words as they are kept: no hidden marks, and no spaces inside a code such as a GSTIN. */
export function cleanedFor(typed: string, format: BoxFormat): string {
  const seen = typed.replace(HIDDEN_MARKS, '')
  return MAY_HOLD_SEVERAL.has(format) ? seen.trim() : seen.replace(/\s/g, '')
}

export function formatProblem(typed: string, format: BoxFormat): string | undefined {
  const text = cleanedFor(typed, format)
  const parts = MAY_HOLD_SEVERAL.has(format) ? partsOf(text) : [text]
  const cleaned = parts.map((part) => (format === 'phone' ? part.replace(/[\s()-]/g, '') : part)).filter(Boolean)
  return cleaned.every((part) => FORMATS[format].looks.test(part)) ? undefined : FORMATS[format].say
}

const partsOf = (typed: string): string[] => typed.split(/[,;/]/).map((part) => part.trim())

/* The address to open, or undefined for words that are none: a link never runs anything but a web page. */
export function webAddressOf(typed: string): string | undefined {
  const text = cleanedFor(typed, 'web')
  if (!FORMATS.web.looks.test(text)) return undefined
  return /^https?:/i.test(text) ? text : `https://${text}`
}

/* The one the Email button writes to, or undefined when the box is blank. */
export const firstEmailIn = (typed: string): string | undefined => partsOf(typed).find(Boolean)

/* Every number written in the box, as 10 digits. */
const numbersIn = (typed: string): string[] =>
  partsOf(typed).map((part) => part.replace(/\D/g, '').replace(/^(0|91)(?=\d{10}$)/, '')).filter((number) => /^\d{10}$/.test(number))

export const numberToCall = (typed: string): string | undefined => numbersIn(typed)[0]
/* WhatsApp is on a mobile, never on the office landline that may stand first. */
export const mobileIn = (typed: string): string | undefined => numbersIn(typed).find((number) => /^[6-9]/.test(number))
