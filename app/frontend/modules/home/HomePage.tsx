/*
 * Home: the six sections as blocks that open them (Ravi's reference video, 18 Dec).
 */
import { Heading } from '@astryxdesign/core/Heading'
import { Text } from '@astryxdesign/core/Text'
import { HOME, SECTIONS } from '../../frame/sections'
import type { Mode } from '../../shared/blocks/Bento'
import { IconDisc, RevealText, Tile } from '../../shared/blocks/Bento'
import { FabricRoll3D } from '../../shared/blocks/FabricRoll3D'

export function HomePage({ mode, onOpen }: { mode: Mode; onOpen: (id: string) => void }) {
  return (
    <div className="erp-bento erp-bento-home">
      <Tile area="title" tone="home" motif="buta">
        <div className="erp-tile-row">
          <div className="erp-tile-text">
            <Heading level={1}>
              <RevealText text="Ridhi Block Print" />
            </Heading>
            <Text color="secondary">{HOME.about}</Text>
          </div>
          <FabricRoll3D mode={mode} />
        </div>
      </Tile>
      {SECTIONS.map((s) => (
        <Tile key={s.id} area={s.id} tone={s.id} motif={s.motif}>
          <button type="button" className="erp-tile-open" onClick={() => onOpen(s.id)}>
            <IconDisc page={s} />
            <span className="erp-tile-name">{s.name}</span>
            <span className="erp-tile-about">{s.about}</span>
          </button>
        </Tile>
      ))}
    </div>
  )
}
