/*
 * The bento layouts from Ravi's reference video (18 Dec): blocks of
 * different sizes on one grid, each in its section's colour with a faint
 * block-print motif. The blocks here are shared: Home and Settings build their
 * own pages from them (modules/home, modules/settings).
 * A section shows its title block, its drawing and empty blocks that mark
 * room for the screens Ravi will name later. Grid shapes are in index.css.
 */
import { Fragment } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import { Heading } from '@astryxdesign/core/Heading'
import { Text } from '@astryxdesign/core/Text'
import { Icon } from '@astryxdesign/core/Icon'
import { EmptyState } from '@astryxdesign/core/EmptyState'
import type { Page } from '../../frame/sections'
import { BlockMotif } from './BlockMotif'
import { TiltCard } from './TiltCard'
import { FabricRoll3D } from './FabricRoll3D'
import { SectionDrawing } from './SectionDrawing'

export type Mode = 'light' | 'dark'

/* A heading whose words rise into view one by one (motion.ts moves each .erp-word). */
export function RevealText({ text }: { text: string }) {
  return (
    <>
      {text.split(' ').map((word, i) => (
        <Fragment key={i}>
          {i > 0 && ' '}
          <span className="erp-word-mask">
            <span className="erp-word">{word}</span>
          </span>
        </Fragment>
      ))}
    </>
  )
}

/* One bento block: a grid place, a two-colour ground, a turning motif in its corner, and a magnetic pull toward the mouse. */
export function Tile({ area, tone, motif, children }: { area: string; tone: string; motif: Page['motif']; children: ReactNode }) {
  const style = {
    gridArea: area,
    '--tile-soft': `var(--erp-${tone}-soft)`,
    '--tile-soft-2': `var(--erp-${tone}-soft-2)`,
    '--tile-ink': `var(--erp-${tone}-ink)`,
  } as CSSProperties
  return (
    <div className="erp-tile" style={style}>
      <TiltCard className="erp-tile-face">
        <BlockMotif name={motif} className="erp-tile-motif" />
        {children}
      </TiltCard>
    </div>
  )
}

export function IconDisc({ page }: { page: Page }) {
  return (
    <span className="erp-icon-disc">
      <Icon icon={page.icon} size="md" color="inherit" />
    </span>
  )
}

/* Empty blocks: room for the screens Ravi will name; nothing here is clickable yet. */
const SCREEN_SLOTS = ['slot1', 'slot2', 'slot3', 'slot4']

export function SectionBento({ section, mode }: { section: Page; mode: Mode }) {
  return (
    <div className="erp-bento erp-bento-section">
      <Tile area="hero" tone={section.id} motif={section.motif}>
        <div className="erp-tile-row">
          <div className="erp-tile-text">
            <IconDisc page={section} />
            <Heading level={1}>
              <RevealText text={section.name} />
            </Heading>
            <Text color="secondary">{section.about}</Text>
          </div>
          <FabricRoll3D mode={mode} />
        </div>
      </Tile>
      <div className="erp-tile erp-tile-plain" style={{ gridArea: 'drawing' }}>
        <EmptyState
          icon={
            <SectionDrawing
              key={section.drawing}
              name={section.drawing}
              mode={mode}
              label={section.drawingLabel}
              fallback={<Icon icon={section.icon} size="lg" color="secondary" />}
            />
          }
          title={`${section.name} screens go here`}
          description="Each screen you add to this section will show up in this space."
          headingLevel={2}
        />
      </div>
      {SCREEN_SLOTS.map((slot) => (
        <div key={slot} className="erp-tile erp-tile-slot" style={{ gridArea: slot }}>
          <BlockMotif name={section.motif} className="erp-tile-motif" />
          <span className="erp-slot-label">Space for a screen</span>
        </div>
      ))}
    </div>
  )
}
