import { Heading } from '@astryxdesign/core/Heading'
import { Text } from '@astryxdesign/core/Text'
import { Icon } from '@astryxdesign/core/Icon'
import { EmptyState } from '@astryxdesign/core/EmptyState'
import type { Page } from '../../frame/sections'
import { IconDisc, RevealText, Tile } from '../../shared/blocks/Bento'

/* Settings: Ravi will say what goes here; for now its title block and an empty space. */
export function SettingsPage({ page }: { page: Page }) {
  return (
    <div className="erp-bento erp-bento-settings">
      <Tile area="hero" tone="home" motif={page.motif}>
        <div className="erp-tile-text">
          <IconDisc page={page} />
          <Heading level={1}>
            <RevealText text={page.name} />
          </Heading>
          <Text color="secondary">{page.about}</Text>
        </div>
      </Tile>
      <div className="erp-tile erp-tile-plain" style={{ gridArea: 'drawing' }}>
        <EmptyState
          icon={<Icon icon={page.icon} size="lg" color="secondary" />}
          title="Settings go here"
          description="Each setting you add will show up in this space."
          headingLevel={2}
        />
      </div>
    </div>
  )
}
