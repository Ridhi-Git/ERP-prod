/*
 * The drop-down that opens when a section's tab is clicked, laid out like
 * the old ERP's menus: numbered groups side by side, each listing its
 * screens with an icon (Ravi, 18 Dec). Ravi will name the groups and
 * screens; until then the menu says so and offers the section's own page.
 */
import { Button } from '@astryxdesign/core/Button'
import { Icon } from '@astryxdesign/core/Icon'
import { Text } from '@astryxdesign/core/Text'
import type { Page } from './sections'

type Props = { section: Page; onOpen: (id: string) => void }

export function TabMenu({ section, onOpen }: Props) {
  return (
    <div className="erp-tab-menu">
      <div className="erp-tab-menu-head">
        <span className="erp-tab-menu-icon" style={{ color: `var(--erp-${section.id}-ink)` }}>
          <Icon icon={section.icon} size="md" color="inherit" />
        </span>
        <div className="erp-tab-menu-title">
          <span className="erp-tab-menu-name">{section.name}</span>
          <Text color="secondary" size="sm">{section.about}</Text>
        </div>
        <Button label={`Open ${section.name} page`} variant="secondary" size="sm" onClick={() => onOpen(section.id)} />
      </div>
      {section.menu.length === 0 ? (
        <Text color="secondary">Screens for {section.name} will be listed here.</Text>
      ) : (
        <div className="erp-tab-menu-groups">
          {section.menu.map((group, i) => (
            <div key={group.name} className="erp-tab-menu-group">
              <span className="erp-tab-menu-group-name">
                <span className="erp-tab-menu-number">{i + 1}</span>
                {group.name}
              </span>
              {group.screens.map((screen) => (
                <button key={screen.id} type="button" className="erp-tab-menu-screen" onClick={() => onOpen(`${section.id}/${screen.id}`)}>
                  <span className="erp-tab-menu-screen-icon">
                    <Icon icon={screen.icon} size="sm" color="inherit" />
                  </span>
                  {screen.name}
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
