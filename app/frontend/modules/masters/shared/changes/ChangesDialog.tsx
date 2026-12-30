/*
 * "My changes" (Ravi, 24 Dec: "more actionable"): every row changed on this PC since the last read,
 * box by box, with Undo beside each and the whole list as a file, to type into the live ERP from.
 * "Undo all" is for a wrong change to many rows, which took one press per row before; it asks first.
 */
import { useState } from 'react'
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog'
import { Layout, LayoutContent, LayoutFooter, HStack } from '@astryxdesign/core/Layout'
import { Button } from '@astryxdesign/core/Button'
import { Badge } from '@astryxdesign/core/Badge'
import { Text } from '@astryxdesign/core/Text'
import { AskDialog } from '../parts/AskDialog'
import type { Master } from '../masterShape'
import { changesOf, changeCountText, undoAllText } from './rowChanges'
import type { MasterList, RowChange } from './rowChanges'
import { toolLook } from '../parts/toolLook'

const SHOWN_AT_ONCE = 200 /* a longer list is read in Excel */

export function ChangesDialog({ master, list, onUndo, onDownload, onClose }: {
  master: Master
  list: MasterList
  onUndo: (rowIds: string[]) => void
  onDownload: () => void
  onClose: () => void
}) {
  const changes = changesOf(master, list)
  const [isAsking, setIsAsking] = useState(false)
  const undoAll = () => {
    onUndo(changes.map((change) => change.row.id))
    onClose()
  }
  return (
    <>
    <Dialog isOpen onOpenChange={(open) => !open && onClose()} width="min(760px, calc(100vw - 32px))" maxHeight="calc(100vh - 64px)">
      <Layout
        header={<DialogHeader title="My changes on this PC" subtitle={`${master.name}: ${changeCountText(list.before)}`} onOpenChange={(open) => !open && onClose()} hasDivider />}
        content={
          <LayoutContent>
            <ul className="erp-lines">
              {changes.slice(0, SHOWN_AT_ONCE).map((change) => <ChangeLine key={change.row.id} change={change} onUndo={() => onUndo([change.row.id])} />)}
            </ul>
            {changes.length > SHOWN_AT_ONCE && <Text color="secondary">{`The first ${SHOWN_AT_ONCE} are shown. Download for Excel has all ${changes.length.toLocaleString('en-IN')}, and Undo all takes back every one.`}</Text>}
          </LayoutContent>
        }
        footer={
          <LayoutFooter>
            <HStack gap={2} hAlign="end">
              <Button label="Undo all" variant="secondary" isDisabled={changes.length === 0} onClick={() => setIsAsking(true)} />
              <Button label="Download for Excel" className="erp-button-excel" onClick={onDownload} />
              <Button label="Close" variant="secondary" onClick={onClose} />
            </HStack>
          </LayoutFooter>
        }
      />
    </Dialog>
    <AskDialog title="Undo all your changes?" isOpen={isAsking} backLabel="Keep my changes" onBack={() => setIsAsking(false)} goLabel="Undo all" onGo={undoAll}>
      <p>{undoAllText(master, changes)}</p>
    </AskDialog>
    </>
  )
}

function ChangeLine({ change: { name, isNew, boxes }, onUndo }: { change: RowChange; onUndo: () => void }) {
  return (
    <li>
      <div className="erp-line-words">
        <strong>{name || 'Row without a name'}</strong>
        {isNew ? <span><Badge label="New" variant="teal" /></span> : boxes.map((box) => (
          <span key={box.label}>{box.label}: <s>{box.before || 'blank'}</s> → {box.after || 'blank'}</span>
        ))}
      </div>
      <Button label="Undo" tooltip={isNew ? `Take ${name} out again` : `Put ${name} back as it was`} size="sm" className={toolLook('shipping', false)} onClick={onUndo} />
    </li>
  )
}
