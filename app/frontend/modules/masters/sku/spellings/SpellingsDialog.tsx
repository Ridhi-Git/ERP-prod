/*
 * The words of the SKU master that are written in two ways (24 Dec), one line each: press the right
 * spelling and every SKU follows it. Which words these are is worked out in spellings.ts.
 */
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog'
import { Layout, LayoutContent } from '@astryxdesign/core/Layout'
import { Button } from '@astryxdesign/core/Button'
import { Text } from '@astryxdesign/core/Text'
import type { MasterRow } from '../../shared/masterShape'
import { spellingGroups } from './spellings'
import type { SpellingGroup } from './spellings'
import { toolLook } from '../../shared/parts/toolLook'

export function SpellingsDialog({ rows, onChoose, onClose }: { rows: MasterRow[]; onChoose: (group: SpellingGroup, spelling: string) => void; onClose: () => void }) {
  const groups = spellingGroups(rows)
  return (
    <Dialog isOpen onOpenChange={(open) => !open && onClose()} width="min(720px, calc(100vw - 32px))" maxHeight="calc(100vh - 64px)">
      <Layout
        header={<DialogHeader title="Spelled in two ways" subtitle="Press the right spelling, and every SKU follows it." onOpenChange={(open) => !open && onClose()} hasDivider />}
        content={
          <LayoutContent>
            {groups.length === 0 && <Text color="secondary">Every word is written one way now.</Text>}
            <ul className="erp-lines">
              {groups.map((group) => (
                <li key={`${group.key} ${group.spellings[0].value}`}>
                  <div className="erp-line-words"><strong>{group.label}</strong></div>
                  <div className="erp-line-buttons">
                    {group.spellings.map(({ value, count }) => (
                      <Button key={value} label={`${value} (${count.toLocaleString('en-IN')})`} tooltip={`Write “${value}” on all of them`} size="sm"
                        className={toolLook('corporate', false)} onClick={() => onChoose(group, value)} />
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          </LayoutContent>
        }
      />
    </Dialog>
  )
}
