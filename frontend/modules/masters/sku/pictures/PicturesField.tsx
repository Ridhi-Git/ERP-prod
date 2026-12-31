/*
 * The Pictures section of a SKU's form (Ravi, 21 Dec): add from the PC or
 * phone, or paste a web link; up to 6; the first is the main picture.
 * A photo takes a moment to be made smaller, so every change goes on the pictures as they are by then,
 * and `onReading` tells the card not to save meanwhile. The card holds the typed link, so a save adds it
 * and it is never left for the next SKU; `linkProblem` is why the card could not save it.
 * Rules (what is accepted, the limit, the order) live in pictures.ts.
 */
import { erpHost } from '../../../../../database/erpHost'
import { useRef, useState } from 'react'
import { Heading } from '@astryxdesign/core/Heading'
import { Text } from '@astryxdesign/core/Text'
import { Button } from '@astryxdesign/core/Button'
import { TextInput } from '@astryxdesign/core/TextInput'
import { Icon } from '@astryxdesign/core/Icon'
import { ArrowUpTrayIcon, LinkIcon, StarIcon, TrashIcon } from '@heroicons/react/24/outline'
import { SkuPicture } from './SkuPicture'
import type { Picture } from './pictures'
import {
  MAX_PICTURES, pictureFileProblem, pictureFromLink, pictureLinkProblem, picturesLeft,
  withMainPicture, withPictureRemoved, withPicturesAdded,
} from './pictures'

export function PicturesField({ pictures, link, linkProblem, onLinkChange, onChange, onReading }: {
  pictures: Picture[]
  link: string
  linkProblem?: string
  onLinkChange: (link: string) => void
  onChange: (change: (now: Picture[]) => Picture[]) => void
  onReading: (isReading: boolean) => void
}) {
  const fileInput = useRef<HTMLInputElement>(null)
  const [ownProblem, setOwnProblem] = useState<string | undefined>()
  const problem = linkProblem ?? ownProblem
  const isFull = picturesLeft(pictures) === 0

  const addFiles = async (files: File[]) => {
    const refused = files.map(pictureFileProblem).find(Boolean)
    const usable = files.filter((f) => !pictureFileProblem(f))
    onReading(true)
    const read = await Promise.all(usable.map((file) => smallPictureOf(file).catch((error: unknown) => {
      console.warn(`${file.name} could not be read as a picture.`, error)
      return undefined
    })))
    const added = read.filter((src) => src !== undefined).map((src): Picture => ({ id: crypto.randomUUID(), src, from: 'file' }))
    onChange((now) => withPicturesAdded(now, added))
    onReading(false)
    const unread = added.length < usable.length ? 'A picture could not be read. Save it as JPG or PNG and add it again.' : undefined
    setOwnProblem(refused ?? unread ?? tooManyMessage(usable.length, picturesLeft(pictures)))
  }

  const addLink = () => {
    const wrong = pictureLinkProblem(link)
    setOwnProblem(wrong)
    if (wrong) return
    const picture = pictureFromLink(link)
    onChange((now) => withPicturesAdded(now, [picture]))
    onLinkChange('')
  }

  return (
    <section className="erp-pictures" aria-label="Pictures">
      <Heading level={3}>Pictures</Heading>
      <Text color="secondary">{`${pictures.length} of ${MAX_PICTURES}. The first is the main picture, shown in the table.`}</Text>

      {pictures.length > 0 && (
        <ul className="erp-picture-grid">
          {pictures.map((picture, i) => (
            <li key={picture.id} className="erp-picture">
              <SkuPicture picture={picture} size="large" alt={i === 0 ? 'Main picture' : `Picture ${i + 1}`} />
              {i === 0 && <span className="erp-picture-main">Main</span>}
              <div className="erp-picture-buttons">
                {i > 0 && (
                  <Button label="Make main" variant="ghost" size="sm" icon={<Icon icon={StarIcon} size="sm" color="inherit" />}
                    onClick={() => onChange((now) => withMainPicture(now, picture.id))} />
                )}
                <Button label="Remove" variant="ghost" size="sm" icon={<Icon icon={TrashIcon} size="sm" color="inherit" />}
                  onClick={() => onChange((now) => withPictureRemoved(now, picture.id))} />
              </div>
            </li>
          ))}
        </ul>
      )}

      {/* inside the ERP a picture is a web link only, and nothing is uploaded (Ravi, 30 Dec) */}
      {!erpHost() && (
        <>
          <input ref={fileInput} type="file" accept="image/*" multiple hidden
            onChange={(e) => { void addFiles([...(e.target.files ?? [])]); e.target.value = '' }} />
          <Button label="Add from PC or phone" icon={<Icon icon={ArrowUpTrayIcon} size="sm" color="inherit" />}
            isDisabled={isFull} onClick={() => fileInput.current?.click()} />
        </>
      )}
      <div className="erp-picture-link">
        <TextInput label="Or paste a picture link" placeholder="https://…" value={link} onChange={onLinkChange}
          isDisabled={isFull && link === ''} status={problem ? { type: 'error', message: problem } : undefined} />
        <Button label="Add link" icon={<Icon icon={LinkIcon} size="sm" color="inherit" />} isDisabled={isFull} onClick={addLink} />
      </div>
      {isFull && <Text color="secondary">{`All ${MAX_PICTURES} places are used. Remove one to add another.`}</Text>}
    </section>
  )
}

const LONGEST_SIDE_PX = 1200
const JPEG_QUALITY = 0.85

/* A copy small enough to be kept with the row, so it is still there after a refresh (24 Dec: it vanished before). */
async function smallPictureOf(file: File): Promise<string> {
  const picture = await createImageBitmap(file)
  const scale = Math.min(1, LONGEST_SIDE_PX / Math.max(picture.width, picture.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(picture.width * scale)
  canvas.height = Math.round(picture.height * scale)
  const paper = canvas.getContext('2d')
  if (!paper) throw new Error('The browser could not draw the picture.')
  paper.fillStyle = '#fff' /* a see-through PNG would turn black as a JPG */
  paper.fillRect(0, 0, canvas.width, canvas.height)
  paper.drawImage(picture, 0, 0, canvas.width, canvas.height)
  picture.close()
  return canvas.toDataURL('image/jpeg', JPEG_QUALITY)
}

function tooManyMessage(chosen: number, places: number): string | undefined {
  if (chosen <= places) return undefined
  return `Only ${places} more fit, so the first ${places} were added.`
}
