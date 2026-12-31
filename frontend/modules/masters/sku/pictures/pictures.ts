/*
 * A SKU's pictures (Ravi, 21 Dec): up to 6, the first is the main one shown
 * in the table. A picture comes from a file on the PC or phone, or from a web
 * link (for example the Amazon or Shopify image).
 *
 * Errors: a link or file that is not a usable picture is refused with a
 * message saying what to do; nothing is added half-way. A file is
 * kept as a small copy with its row, on this PC only.
 */

export const MAX_PICTURES = 6
/* every photo is made small before it is kept, so this only stops a wrong or huge file; phone photos are often over 5 MB */
export const MAX_PICTURE_MB = 25
const BYTES_PER_MB = 1024 * 1024

export type Picture = { id: string; src: string; from: 'file' | 'link' }

/* Why a typed link cannot be used, or undefined when it can. Only web links: a link
 * that runs code (javascript:) or hides data (data:) is never put on the page. */
export function pictureLinkProblem(link: string): string | undefined {
  const typed = link.trim()
  if (typed === '') return 'Paste the picture link first.'
  if (!/^https?:\/\//i.test(typed)) return 'Use a web link that starts with https://'
  try {
    new URL(typed)
    return undefined
  } catch {
    return 'This link is not complete. Copy it again from the browser.'
  }
}

/* What stops a card being saved while a link still waits in its box. A blank box stops nothing. */
export function waitingLinkProblem(link: string, pictures: Picture[]): string | undefined {
  if (link.trim() === '') return undefined
  if (picturesLeft(pictures) === 0) return `All ${MAX_PICTURES} places are used. Remove a picture, or clear this link.`
  return pictureLinkProblem(link)
}

export const pictureFromLink = (link: string): Picture => ({ id: crypto.randomUUID(), src: link.trim(), from: 'link' })

/* Why a chosen file cannot be used, or undefined when it can. */
export function pictureFileProblem(file: { name: string; type: string; size: number }): string | undefined {
  if (!file.type.startsWith('image/')) return `${file.name} is not a picture. Choose a JPG, PNG or WebP file.`
  if (file.size > MAX_PICTURE_MB * BYTES_PER_MB) return `${file.name} is over ${MAX_PICTURE_MB} MB. Choose a smaller picture.`
  return undefined
}

/* How many more pictures this SKU can take. */
export function picturesLeft(pictures: Picture[]): number {
  return Math.max(0, MAX_PICTURES - pictures.length)
}

/* The list with the new pictures at the end, as many as still fit. Returns a new list. */
export function withPicturesAdded(pictures: Picture[], added: Picture[]): Picture[] {
  return [...pictures, ...added.slice(0, picturesLeft(pictures))]
}

export function withPictureRemoved(pictures: Picture[], id: string): Picture[] {
  return pictures.filter((p) => p.id !== id)
}

/* The chosen picture moves to the front, where it becomes the main one; the others keep their order. */
export function withMainPicture(pictures: Picture[], id: string): Picture[] {
  const chosen = pictures.find((p) => p.id === id)
  if (!chosen) return pictures
  return [chosen, ...pictures.filter((p) => p.id !== id)]
}
