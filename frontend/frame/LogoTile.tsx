/*
 * The logo: a rounded tile with a bold R, in the open section's colour
 * (Ravi, 18 Dec: "Letter tile"). It presses in like a print block each
 * time a page opens. Anyone who asked for less motion sees it still.
 */
import { useEffect, useRef } from 'react'
import gsap from 'gsap'

export function LogoTile({ pageId }: { pageId: string }) {
  const tileRef = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const tile = tileRef.current
    if (!tile || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const press = gsap.fromTo(
      tile,
      { scale: 0.72, rotate: -10 },
      { scale: 1, rotate: 0, duration: 0.55, ease: 'back.out(3)', clearProps: 'transform' },
    )
    return () => {
      press.kill()
    }
  }, [pageId])

  return (
    <span ref={tileRef} className="erp-logo-tile" aria-hidden="true">
      R
    </span>
  )
}
