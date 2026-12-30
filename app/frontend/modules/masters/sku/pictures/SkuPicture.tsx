/*
 * One picture of a SKU: straight from its web link, or from the copies inside the shareable link.
 *
 * Errors: a picture that cannot be shown calls `onMissing`; without one, an empty frame takes its place.
 */
import { useEffect, useState } from 'react'
import type { Picture } from './pictures'
import { findPicture, hasPicturesInside } from './sharedPictures'
import type { PictureSize } from './sharedPictures'

type Props = { picture: Picture; size: PictureSize; alt: string; className?: string; onMissing?: () => void }

export function SkuPicture(props: Props) {
  const isInside = hasPicturesInside && /^https?:/i.test(props.picture.src)
  return isInside ? <PictureInside key={props.picture.src} {...props} /> : <PictureAt {...props} src={props.picture.src} />
}

function PictureAt({ src, size, alt, className, onMissing }: Props & { src: string }) {
  return <img className={className} src={src} alt={alt} loading={size === 'small' ? 'lazy' : undefined} referrerPolicy="no-referrer" onError={onMissing} />
}

function PictureInside(props: Props) {
  const { picture, size, alt, className = '', onMissing } = props
  const [src, setSrc] = useState('')
  useEffect(() => {
    let isGone = false
    void findPicture(picture.src, size).then((found) => {
      if (isGone) return
      if (found) setSrc(found)
      else onMissing?.()
    })
    return () => { isGone = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one look per picture: `onMissing` is new at every drawing
  }, [picture.src, size])
  if (!src) return <span className={`${className} erp-picture-waiting`} role="img" aria-label={alt} />
  return <PictureAt {...props} src={src} />
}
