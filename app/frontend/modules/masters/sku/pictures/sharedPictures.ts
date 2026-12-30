/*
 * The SKU pictures inside the shareable link (Ravi, 24 Dec: "make the product pictures show on this link").
 * A page on claude.ai may not show pictures from other sites, so small copies lie beside it in packs, made by
 * scripts/shared_pictures.py, and a pack is opened only when one of its pictures is on the screen.
 *
 * Errors: a picture that is not there, or a pack that does not open, gives '' and the screen shows its empty
 * frame; a pack that failed leaves a console line and is tried again the next time.
 */
import { fileBeside } from '../../../../shared/fileBeside.ts'
import { FILE_LIMIT_MS, inTime } from '../../../../shared/inTime.ts'

export const hasPicturesInside = import.meta.env?.VITE_PICTURES_INSIDE === 'yes'

export type PictureSize = 'small' | 'large'
/* how many pictures a pack holds: the same numbers as in scripts/shared_pictures.py */
export const PICTURES_IN_PACK: Record<PictureSize, number> = { small: 200, large: 40 }
type ReadJson = (path: string) => Promise<unknown>

export function pictureFinder(readJson: ReadJson): (link: string, size: PictureSize) => Promise<string> {
  const opened = new Map<string, Promise<unknown>>()
  const open = (path: string): Promise<unknown> => {
    const file = opened.get(path) ?? readJson(path)
    opened.set(path, file)
    return file.catch((error: unknown) => {
      opened.delete(path)
      throw error
    })
  }
  return async (link, size) => {
    try {
      const number = ((await open('pictures/index.json')) as Record<string, number>)[link]
      if (number === undefined) return ''
      const inPack = PICTURES_IN_PACK[size]
      const pack = (await open(`pictures/${size}-${Math.floor(number / inPack)}.json`)) as string[]
      return `data:image/webp;base64,${pack[number % inPack]}`
    } catch (error) {
      console.warn(`The picture ${link} could not be opened.`, error)
      return ''
    }
  }
}

async function readPack(path: string): Promise<unknown> {
  const response = await fetch(fileBeside(path))
  if (!response.ok) throw new Error(`${path} answered ${response.status}`)
  return response.json()
}
export const findPicture = pictureFinder((path) => inTime(readPack(path), FILE_LIMIT_MS))
