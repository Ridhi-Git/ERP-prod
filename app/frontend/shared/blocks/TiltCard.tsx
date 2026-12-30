/*
 * A block leans a few degrees toward the mouse, like a card on a
 * desk (Ravi, 18 Dec: gentle 3D). It stays flat on phones, where there is no
 * mouse to follow, and for anyone who asked their computer for less motion.
 * The lean itself is drawn by .erp-tilt in index.css from --tilt-x / --tilt-y.
 */
import { useRef } from 'react'
import type { PointerEvent, ReactNode } from 'react'
import { VStack } from '@astryxdesign/core/VStack'

/* Gentle: enough to feel solid, never enough to make text hard to read. */
const MAX_TILT_DEG = 3
/* How far a block's icon drifts toward the mouse: the "magnetic" pull Ravi picked (18 Dec). */
const MAX_PULL_PX = 8
const MOVED_BY_MOUSE = ['--tilt-x', '--tilt-y', '--pull-x', '--pull-y']

const wantsStill = () =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches || window.matchMedia('(pointer: coarse)').matches

export function TiltCard({ children, className = '' }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLElement>(null)

  const lean = (event: PointerEvent) => {
    const card = ref.current
    if (!card || event.pointerType !== 'mouse' || wantsStill()) return
    const box = card.getBoundingClientRect()
    const across = (event.clientX - box.left) / box.width - 0.5
    const down = (event.clientY - box.top) / box.height - 0.5
    card.style.setProperty('--tilt-x', `${(-down * 2 * MAX_TILT_DEG).toFixed(2)}deg`)
    card.style.setProperty('--tilt-y', `${(across * 2 * MAX_TILT_DEG).toFixed(2)}deg`)
    card.style.setProperty('--pull-x', `${(across * 2 * MAX_PULL_PX).toFixed(1)}px`)
    card.style.setProperty('--pull-y', `${(down * 2 * MAX_PULL_PX).toFixed(1)}px`)
  }

  const settle = () => {
    MOVED_BY_MOUSE.forEach((name) => ref.current?.style.removeProperty(name))
  }

  return (
    <VStack ref={ref} className={`erp-tilt ${className}`} onPointerMove={lean} onPointerLeave={settle}>
      {children}
    </VStack>
  )
}
