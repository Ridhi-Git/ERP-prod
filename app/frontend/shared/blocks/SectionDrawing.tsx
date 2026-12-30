/*
 * The line drawing on each empty section (Hairline figures, 18 Dec).
 *
 * The drawing engine (public/hairline/kernel.js) is loaded once by index.html.
 * Each drawing is its own file in public/hairline/, fetched only when its tab
 * opens, and it announces itself through window.hairline().
 *
 * Errors: a drawing is decoration, so one that fails to load leaves the
 * section's plain icon in its place and writes one console line saying which.
 */
import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { fileBeside } from '../fileBeside'

type Handle = { set: (value: number) => void; destroy: () => void }
type Figure = {
  name: string
  range: [number, number, number]
  mount: (host: { stage: HTMLElement; svg: SVGSVGElement; read: { textContent: string | null } }, value: number) => Handle
}
type Kernel = {
  inject: (root: Document) => void
  mk: (tag: string, attrs: Record<string, string>, parent: Element) => SVGSVGElement
}

declare global {
  interface Window {
    HL?: Kernel
    hairline?: (figure: Figure) => void
  }
}

const LOAD_LIMIT_MS = 8000
const loaded = new Map<string, Figure>()
const waiting = new Map<string, (figure: Figure) => void>()

/* Every drawing file ends by calling hairline({...}); this hands it to whoever asked for it. */
window.hairline = (figure) => {
  loaded.set(figure.name, figure)
  waiting.get(figure.name)?.(figure)
  waiting.delete(figure.name)
}

function loadFigure(name: string): Promise<Figure> {
  const ready = loaded.get(name)
  if (ready) return Promise.resolve(ready)
  return new Promise((resolve, reject) => {
    waiting.set(name, resolve)
    const script = document.createElement('script')
    script.type = 'module'
    script.src = fileBeside(`hairline/${name}.js`)
    script.onerror = () => reject(new Error(`drawing file ${name}.js did not load`))
    document.head.appendChild(script)
    setTimeout(() => reject(new Error(`drawing ${name} took longer than ${LOAD_LIMIT_MS / 1000}s`)), LOAD_LIMIT_MS)
  })
}

type Props = { name: string; mode: 'light' | 'dark'; label: string; fallback: ReactNode }

export function SectionDrawing({ name, mode, label, fallback }: Props) {
  const stageRef = useRef<HTMLDivElement>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let handle: Handle | null = null
    let gone = false
    const stageAtStart = stageRef.current
    loadFigure(name)
      .then((figure) => {
        const stage = stageRef.current
        const kernel = window.HL
        if (gone || !stage || !kernel) return
        kernel.inject(document)
        const svg = kernel.mk('svg', { viewBox: '0 0 400 320', 'aria-hidden': 'true' }, stage)
        /* The figure's corner read-out (e.g. "drawer 2 · 0") is for designers, so it is kept off the page. */
        handle = figure.mount({ stage, svg, read: { textContent: null } }, figure.range[1])
      })
      .catch((error: Error) => {
        console.warn(`Section drawing left as plain icon: ${error.message}`)
        if (!gone) setFailed(true)
      })
    return () => {
      gone = true
      handle?.destroy()
      /* destroy() empties the drawing but leaves its svg; remove it so the next tab's drawing starts clean. */
      stageAtStart?.replaceChildren()
    }
  }, [name])

  if (failed) return <>{fallback}</>
  return (
    <div
      ref={stageRef}
      data-hairline={name}
      data-hairline-theme={mode}
      role="img"
      aria-label={label}
      style={{ width: 'min(320px, 70vw)', ['--hairline-plate' as string]: 'var(--color-background-card)' }}
    />
  )
}
