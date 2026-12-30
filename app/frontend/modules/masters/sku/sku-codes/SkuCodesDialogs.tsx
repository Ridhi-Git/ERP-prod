/*
 * The two boxes SKU codes shows before it changes anything: the SKUs about to be added, with the SKU
 * each is copied from, and what an uploaded sheet of base codes would do.
 *
 * Errors: a long list shows its first SHOWN lines and says so; the counts always cover everything.
 */
import type { ReactNode } from 'react'
import { Text } from '@astryxdesign/core/Text'
import { Button } from '@astryxdesign/core/Button'
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog'
import { Layout, LayoutContent, LayoutFooter, HStack } from '@astryxdesign/core/Layout'
import type { MasterRow } from '../../shared/masterShape'
import type { SkuLine } from './skuCodes'
import { wordsIn } from './skuCodes'
import type { UploadPlan } from './skuCodesExcel'
import { counted } from '../../shared/parts/counted'

const SHOWN = 200

export function NewSkusDialog({ rows, lines, colour, code, savedWhere, onAdd, onClose }: {
  rows: MasterRow[]
  lines: SkuLine[]
  colour: { name: string; isNew: boolean }
  code: string
  savedWhere: string
  onAdd: () => void
  onClose: () => void
}) {
  const bare = lines.filter((line) => !line.copyFrom).length
  return (
    <AskBox title={`Add ${counted(rows.length, 'SKU')} of ${colour.name}?`} goLabel={`Add ${counted(rows.length, 'SKU')}`} onGo={onAdd} onClose={onClose}>
      <Text>{`${colour.isNew ? 'New colour' : 'Colour'} ${colour.name}, code ${code}. Cloth, consumption, packing and accessories are copied from the same product in another colour. Printer is the one this colour already has, if any. ASIN, bucket, pictures and shops start blank, and Printed and Export design start off.`}</Text>
      {bare > 0 && <p className="erp-form-problem">{`${counted(bare, 'SKU')} have no other colour to copy from, so their cloth and packing stay blank.`}</p>}
      <Text color="secondary">{`Saved ${savedWhere}.`}</Text>
      <Lines headings={['New SKU', 'Product', 'Copied from']} rows={rows.map((row, i) => [
        wordsIn(row, 'sku'),
        ['articleType', 'subtype', 'size'].map((key) => wordsIn(row, key)).join(' · '),
        lines[i].copyFrom ? wordsIn(lines[i].copyFrom, 'sku') : 'Nothing',
      ])} />
    </AskBox>
  )
}

export function UploadDialog({ plan, onSave, onClose }: { plan: UploadPlan; onSave: () => void; onClose: () => void }) {
  const saving = plan.added + plan.changed
  return (
    <AskBox title="Check the base codes" goLabel={saving > 0 ? `Keep ${counted(saving, 'base code')}` : 'Nothing to keep'} isGoOff={saving === 0} onGo={onSave} onClose={onClose}>
      <Text>{`${plan.added} new, ${plan.changed} changed, ${plan.unchanged} already the same. Kept in this browser only.`}</Text>
      {plan.leftOut.length > 0 && (
        <>
          <p className="erp-form-problem">{`${counted(plan.leftOut.length, 'row')} of the sheet cannot be used.`}</p>
          <Lines headings={['Row', 'Why']} rows={plan.leftOut.map(({ row, why }) => [String(row), why])} />
        </>
      )}
    </AskBox>
  )
}

export function Lines({ headings, rows }: { headings: string[]; rows: string[][] }) {
  return (
    <div className="erp-platform-grid-wrap">
      <table className="erp-bulk-changes">
        <thead><tr>{headings.map((heading) => <th key={heading} scope="col">{heading}</th>)}</tr></thead>
        <tbody>{rows.slice(0, SHOWN).map((cells) => <tr key={cells[0]}>{cells.map((cell, i) => <td key={headings[i]}>{cell}</td>)}</tr>)}</tbody>
      </table>
      {rows.length > SHOWN && <Text color="secondary">{`Showing the first ${SHOWN} of ${rows.length.toLocaleString('en-IN')}.`}</Text>}
    </div>
  )
}

const BOX_WIDTH = 'min(760px, calc(100vw - 24px))'

export function AskBox({ title, children, goLabel, isGoOff, onGo, onClose }: {
  title: string
  children: ReactNode
  goLabel: string
  isGoOff?: boolean
  onGo: () => void
  onClose: () => void
}) {
  return (
    <Dialog isOpen onOpenChange={(open) => !open && onClose()} purpose="form" width={BOX_WIDTH}>
      <Layout
        header={<DialogHeader title={title} onOpenChange={(open) => !open && onClose()} hasDivider />}
        content={<LayoutContent><div className="erp-bulk-review">{children}</div></LayoutContent>}
        footer={
          <LayoutFooter>
            <HStack gap={2} hAlign="end">
              <Button label="Cancel" variant="secondary" onClick={onClose} />
              <Button label={goLabel} variant="primary" isDisabled={isGoOff} onClick={onGo} />
            </HStack>
          </LayoutFooter>
        }
      />
    </Dialog>
  )
}
