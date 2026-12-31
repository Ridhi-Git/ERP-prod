/*
 * Hand block-print motifs drawn as single-colour line art, like the
 * wooden blocks Ridhi prints with: buta (flower), jaal (lattice), paisley,
 * leaf vine, eight-point star and chakra. Each section wears one, faintly,
 * in a corner of its blocks (Ravi, 18 Dec: "subtle").
 * They take the colour of the text around them (currentColor).
 */
import type { ReactNode } from 'react'
import type { MotifName } from '../../frame/sections'

const PETALS = 8

function Buta() {
  return (
    <>
      {Array.from({ length: PETALS }, (_, i) => (
        <ellipse key={i} cx="50" cy="30" rx="7" ry="16" transform={`rotate(${(360 / PETALS) * i} 50 50)`} />
      ))}
      <circle cx="50" cy="50" r="7" />
      <circle cx="50" cy="50" r="2.5" />
    </>
  )
}

function Jaal() {
  const diamonds = []
  for (let x = 0; x <= 100; x += 25) for (let y = 0; y <= 100; y += 25) {
    diamonds.push(<path key={`${x}-${y}`} d={`M${x} ${y - 10} L${x + 10} ${y} L${x} ${y + 10} L${x - 10} ${y} Z`} />)
    diamonds.push(<circle key={`d${x}-${y}`} cx={x + 12.5} cy={y + 12.5} r="1.8" />)
  }
  return <>{diamonds}</>
}

function Paisley() {
  return (
    <>
      <path d="M50 92 C18 84 12 46 34 24 C50 8 80 14 80 40 C80 58 62 64 55 52 C49 42 60 34 67 41" />
      <path d="M48 80 C30 74 26 50 40 36 C50 26 66 30 66 42" />
      <circle cx="40" cy="58" r="2.5" />
      <circle cx="48" cy="66" r="2.5" />
      <circle cx="34" cy="48" r="2.5" />
    </>
  )
}

function Leaf() {
  return (
    <>
      <path d="M10 90 C35 70 55 55 90 10" />
      {[25, 45, 65].map((t) => (
        <g key={t} transform={`translate(${t} ${100 - t * 1.05})`}>
          <path d="M0 0 C-14 -4 -18 -16 -12 -24 C-2 -18 2 -8 0 0 Z" />
          <path d="M0 0 C14 4 18 16 12 24 C2 18 -2 8 0 0 Z" />
        </g>
      ))}
    </>
  )
}

function Star() {
  return (
    <>
      <path d="M50 8 L60 40 L92 50 L60 60 L50 92 L40 60 L8 50 L40 40 Z" />
      <path d="M50 8 L60 40 L92 50 L60 60 L50 92 L40 60 L8 50 L40 40 Z" transform="rotate(45 50 50)" />
      <circle cx="50" cy="50" r="9" />
    </>
  )
}

function Chakra() {
  return (
    <>
      <circle cx="50" cy="50" r="40" />
      <circle cx="50" cy="50" r="28" />
      <circle cx="50" cy="50" r="6" />
      {Array.from({ length: 12 }, (_, i) => (
        <path key={i} d="M50 22 C55 30 55 36 50 44 C45 36 45 30 50 22 Z" transform={`rotate(${30 * i} 50 50)`} />
      ))}
    </>
  )
}

const DRAWN: Record<MotifName, () => ReactNode> = {
  buta: Buta, jaal: Jaal, paisley: Paisley, leaf: Leaf, star: Star, chakra: Chakra,
}

export function BlockMotif({ name, className }: { name: MotifName; className?: string }) {
  const Drawn = DRAWN[name]
  return (
    <svg className={className} viewBox="0 0 100 100" aria-hidden="true" focusable="false">
      <g fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round">
        <Drawn />
      </g>
    </svg>
  )
}
